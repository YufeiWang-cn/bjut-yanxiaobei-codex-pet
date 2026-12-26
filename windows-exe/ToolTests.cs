using System;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;

namespace YanXiaoBei;

// These checks do not contact GitHub, open a browser, touch the real clipboard
// or start the user's desktop client. The HTTP transport is entirely in memory.
internal static class ToolTests
{
    private static void Require(bool expected, string message)
    {
        if (!expected) throw new InvalidOperationException("Updates/diagnostics: " + message);
    }

    private const string FeedHeader = "<feed xmlns=\"http://www.w3.org/2005/Atom\"><id>tag:github.com,2008:" +
        Updates.Releases + "</id>";

    private static string Entry(string version, string summary = "新增版本检查") =>
        $"<entry><link href=\"{Updates.Releases}/tag/v{version}\"/><content type=\"html\">{summary}</content></entry>";

    private static string ApiBody(string version, bool draft = false, bool beta = false) =>
        JsonSerializer.Serialize(new[] { new
        {
            draft, prerelease = beta, tag_name = "v" + version, html_url = Updates.Releases + "/tag/v" + version,
            body = "## 更新内容\n- 新增 [版本检查](https://example.invalid/)\n- 修复显示问题"
        }});

    private sealed class Handler(Func<string, HttpResponseMessage> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            token.ThrowIfCancellationRequested();
            return Task.FromResult(respond(request.RequestUri!.AbsoluteUri));
        }
    }

    private static void TestReleases(string root)
    {
        Updates.Number Parse(string value) => Updates.Number.Parse(value) ?? throw new InvalidDataException(value);
        var local = Parse(Program.Version);
        Require(Parse("0.3.0-beta.2").CompareTo(local) < 0, "beta.2 upgrade");
        Require(Updates.Number.Parse(Program.Version) != null, "executable version");
        foreach (var invalid in new[] { "0.3", "0.3.0.0", "0.3.00", "1.2.3-beta.x", "0.3.0-beta.0", "0.3.0\n", "0.3.0#tag", "0.3.0/../x" })
            Require(Updates.Number.Parse(invalid) == null, "accepted an invalid version");
        Require(Parse("0.2.12").CompareTo(local) < 0 && Parse("0.3.0").CompareTo(local) > 0, "beta precedence");
        Require(Parse("0.3.0-beta.12").CompareTo(Parse("0.3.0-beta.2")) > 0, "numeric beta ordering");

        var feed = FeedHeader + Entry("0.2.12") + Entry("0.3.0-beta.2") + Entry("0.3.0-beta.11",
            "&lt;li&gt;修复周额度&lt;/li&gt;") + Entry("9.0.0").Replace("github.com", "github.com.example.invalid") + "</feed>";
        var newest = Updates.Select(feed, true, local);
        Require(newest?.Version == "0.3.0-beta.11" && newest.Summary == "修复周额度", "feed sort or decoding");
        Require(Updates.Select(feed, true, Parse("0.2.12"))?.Version == "0.2.12", "stable selected a beta");
        Require(Updates.Select(FeedHeader + Entry("0.3.0-beta.3") + Entry("0.3.0") + "</feed>", true, local)?.Version == "0.3.0",
            "final release must replace beta");
        Require(Updates.Select(FeedHeader + Entry("9.0.0/extra") + "</feed>", true, local) == null, "non-tag URL");
        try
        {
            Updates.Select("<!DOCTYPE feed>" + feed, true, local);
            throw new InvalidOperationException("unexpected DTD");
        }
        catch (System.Xml.XmlException) { }
        Require(Updates.Select(ApiBody("1.0.0", true), false, local) == null, "draft exposed");
        Require(Updates.Select(ApiBody("1.0.0").Replace("github.com", "example.invalid"), false, local) == null, "unrelated link");
        Require(Updates.Select(ApiBody("1.0.0").Replace("/tag/v1", "/tag/v2"), false, local) == null, "mismatched tag");
        Require(Updates.Select(ApiBody("1.0.0", beta: true), false, Parse("0.3.0")) == null, "stable selected prerelease");
        var text = Updates.Select(ApiBody("0.3.1"), false, local)?.Summary;
        Require(text == "新增 版本检查\n修复显示问题", "Markdown summary");

        using var success = new HttpClient(new Handler(url =>
        {
            Require(url == Updates.Feed, "valid Atom should not need an API fallback");
            return new(HttpStatusCode.OK) { Content = new StringContent(FeedHeader + Entry("1.0.3") + "</feed>") };
        }));
        Require(Updates.FetchAsync(CancellationToken.None, success).GetAwaiter().GetResult()?.Version == "1.0.3", "Atom request");
        try
        {
            Updates.FetchAsync(new CancellationToken(true), success).GetAwaiter().GetResult();
            throw new InvalidOperationException("cancelled request returned a release");
        }
        catch (OperationCanceledException) { }
        int calls = 0;
        using var fallback = new HttpClient(new Handler(url =>
        {
            calls++;
            Require(url == (calls == 1 ? Updates.Feed : Updates.Api), "unexpected server or request order");
            return new(HttpStatusCode.OK) { Content = new StringContent(calls == 1 ? "<bad/>" : ApiBody("0.3.2")) };
        }));
        var result = Updates.FetchAsync(CancellationToken.None, fallback).GetAwaiter().GetResult();
        Require(calls == 2 && result?.Version == "0.3.2", "API fallback");
        using var delayedFeed = new HttpClient(new Handler(url => new(HttpStatusCode.OK)
        {
            Content = new StringContent(url == Updates.Feed
                ? FeedHeader + Entry("0.2.12") + "</feed>" : ApiBody("0.3.0-beta.12", beta: true))
        }));
        Require(Updates.FetchAsync(CancellationToken.None, delayedFeed).GetAwaiter().GetResult()?.Version == "0.3.0-beta.12",
            "outdated feed concealed a newer preview");
        using var limitedApi = new HttpClient(new Handler(url => url == Updates.Feed
            ? new(HttpStatusCode.OK) { Content = new StringContent(FeedHeader + Entry("0.2.12") + "</feed>") }
            : new(HttpStatusCode.Forbidden)));
        var partial = Updates.FetchAsync(CancellationToken.None, limitedApi).GetAwaiter().GetResult();
        Require(partial?.Version == "0.2.12" && partial.Warning?.Contains("预发布") == true, "partial result lost or unmarked");
        using var throttled = new HttpClient(new Handler(url => new(HttpStatusCode.Forbidden)));
        try
        {
            Updates.FetchAsync(CancellationToken.None, throttled).GetAwaiter().GetResult();
            throw new InvalidOperationException("rate limiting treated as successful update check");
        }
        catch (HttpRequestException ex) { Require(Updates.ErrorMessage(ex).Contains("限制"), "rate limit hint"); }
        Require(Updates.ErrorMessage(new TaskCanceledException("PRIVATE")).Contains("超时"), "timeout hint");
        var pref = Path.Combine(root, "update-preferences.json");
        File.WriteAllText(pref, "{broken");
        Require(!Updates.IsIgnored(pref, "0.3.0"), "broken preference");
        Updates.Ignore(pref, "0.3.0-beta.2");
        Require(Updates.IsIgnored(pref, "0.3.0-beta.2") && !Updates.IsIgnored(pref, "0.3.0"), "ignore exact beta only");
        Updates.Ignore(pref, "0.3.0");
        Require(Updates.IsIgnored(pref, "0.3.0") && !Updates.IsIgnored(pref, "0.3.1"), "ignore exact version only");
        var window = Updates.CreateDialog(newest!);
        try
        {
            var grid = (Grid)window.Content;
            var notes = (TextBox)grid.Children[1];
            Require(notes.IsReadOnly && notes.TextWrapping == TextWrapping.Wrap &&
                notes.VerticalScrollBarVisibility == ScrollBarVisibility.Auto &&
                notes.HorizontalScrollBarVisibility == ScrollBarVisibility.Disabled, "release notes layout");
            var buttons = (WrapPanel)grid.Children[2];
            Require(buttons.Children.Cast<Button>().Select(b => (string)b.Tag).SequenceEqual(["update", "open", "ignore", "later"]),
                "missing release actions");
        }
        finally { window.Close(); }
    }

    private static void TestDiagnostics(string root)
    {
        const long now = 10000;
        const string privateValue = @"PRIVATE C:\Users\PRIVATE\app PRIVATE@example.invalid";
        Diagnostics.Row[] Probe(long heartbeat = now, long quotaTime = now, string? scope = null, bool connected = true)
        {
            var data = JsonSerializer.SerializeToElement(new
            {
                pet = new { fetchedAt = heartbeat, bridgeConnected = connected, sources = new { appServer = true, session = true, desktopLog = true },
                    tasks = new[] { new { id = privateValue, title = privateValue } } },
                diagnostics = new { sources = new { desktopLog = new { available = false, error = privateValue } }, currentLogPath = privateValue },
                quota = new { fetchedAt = quotaTime, secondary = new { usedPercent = 0 }, planLabel = privateValue },
                error = new { scope, message = privateValue }
            });
            return Diagnostics.Bridge(data, now);
        }
        var rows = Probe();
        string report = Diagnostics.Report(rows);
        Require(rows.All(r => !r.Warning) && report.Contains("可用来源 · 服务、会话") && !report.Contains("日志") &&
            report.Contains("已收到近期额度") && !report.Contains("PRIVATE"), "healthy weekly-only redaction");
        Require(Probe(now - 15, now - 150).All(r => !r.Warning), "freshness boundary");
        Require(Probe(now - 16).All(r => r.Warning) && Probe(now + 6).All(r => r.Warning), "stale or future data");
        Require(Probe(connected: false)[0].Warning && Probe(scope: "bridge")[0].Warning, "disconnected bridge");
        Require(Probe(scope: "activity")[1].Warning && Probe(scope: "threads")[1].Warning, "activity errors");
        Require(Probe(quotaTime: now - 151)[2].Warning && Probe(scope: "quota")[2].Warning, "quota errors");
        Require(Diagnostics.ReadBridge(root)[0].Message.Contains("首次心跳"), "missing bridge data");
        var statePath = Path.Combine(root, "bridge-state.json");
        File.WriteAllText(statePath, "{PRIVATE");
        var bad = Diagnostics.ReadBridge(root);
        Require(bad[0].Message.Contains("读取失败") && !Diagnostics.Report(bad).Contains("PRIVATE") &&
            File.ReadAllText(statePath) == "{PRIVATE", "invalid snapshot or unexpected mutation");
        Require(Diagnostics.CheckEnvironment(root, root).Warning, "missing runtime files");
        Require(!Diagnostics.CheckEnvironment(root, Program.RuntimeRoot).Warning, "packaged runtime files");
        Require(!Directory.EnumerateFiles(root, "*.tmp").Any(), "write probe or preference temp file leaked");
        var window = Diagnostics.CreateWindow();
        try
        {
            Require(((Button)window.FindName("Dismiss")).IsCancel && window.FindName("Copy") is Button &&
                window.FindName("Repeat") is Button && window.FindName("Rows") is ItemsControl, "diagnostics window controls");
        }
        finally { window.Close(); }
    }

    public static void Run(string tempRoot)
    {
        var root = Directory.CreateDirectory(Path.Combine(tempRoot, "tools-" + Guid.NewGuid().ToString("N"))).FullName;
        TestReleases(root);
        DownloadTests.Run(root);
        UpdatePrompt.Test();
        TestDiagnostics(root);
    }
}
