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

    private static string ApiBody(string version, bool draft = false, bool beta = false, string? notes = null) =>
        JsonSerializer.Serialize(new[] { new
        {
            draft, prerelease = beta, tag_name = "v" + version, html_url = Updates.Releases + "/tag/v" + version,
            assets = new[] { UpdateDownload.SetupName(version), "SHA256SUMS.txt" }.Select(name => new {
                name, state = "uploaded", browser_download_url = $"{Updates.Releases}/download/v{version}/{name}" }),
            body = notes ?? "## 更新内容\n- 新增 [版本检查](https://example.invalid/)\n- 修复显示问题"
        }});

    private sealed class Handler(Func<string, HttpResponseMessage> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            token.ThrowIfCancellationRequested();
            return Task.FromResult(respond(request.RequestUri!.AbsoluteUri));
        }
    }

    private sealed class PendingLatest : HttpMessageHandler
    {
        internal CancellationToken Pending { get; private set; }
        internal int Calls { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            if (++Calls == 1)
            {
                Require(request.RequestUri!.AbsoluteUri == Updates.Latest, "slow request was not latest");
                Pending = token;
                await Task.Delay(Timeout.Infinite, token).ConfigureAwait(false);
            }
            Require(Calls == 2 && request.RequestUri!.AbsoluteUri == Updates.Api && !Pending.IsCancellationRequested,
                "list should start before a slow latest times out");
            return new(HttpStatusCode.OK) { Content = new StringContent(ApiBody("0.3.2")) };
        }
    }

    private sealed class Overlap(bool delayFeed) : HttpMessageHandler
    {
        private readonly TaskCompletionSource releaseApi = new(TaskCreationOptions.RunContinuationsAsynchronously);
        internal CancellationToken FeedToken { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            if (request.RequestUri!.AbsoluteUri == Updates.Feed)
            {
                FeedToken = token;
                releaseApi.SetResult();
                if (delayFeed) await Task.Delay(Timeout.Infinite, token).ConfigureAwait(false);
                return new(HttpStatusCode.OK) { Content = new StringContent(FeedHeader + Entry("9.0.0") + "</feed>") };
            }
            await releaseApi.Task.WaitAsync(token).ConfigureAwait(false);
            var body = ApiBody("1.0.3");
            return new(HttpStatusCode.OK)
                { Content = new StringContent(request.RequestUri!.AbsoluteUri == Updates.Latest ? body[1..^1] : body) };
        }
    }

    // Both endpoints are already in flight before either reply is released.
    private sealed class TwoApis(string? latest, string? list) : HttpMessageHandler
    {
        private readonly TaskCompletionSource<HttpResponseMessage> first = new();
        internal CancellationToken LatestToken { get; private set; }
        internal CancellationToken ListToken { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            static HttpResponseMessage Reply(string value) =>
                new(HttpStatusCode.OK) { Content = new StringContent(value) };
            if (request.RequestUri!.AbsoluteUri == Updates.Latest)
            {
                LatestToken = token;
                return first.Task.WaitAsync(token);
            }
            Require(request.RequestUri!.AbsoluteUri == Updates.Api && !LatestToken.IsCancellationRequested,
                "expected simultaneous release checks");
            ListToken = token;
            if (latest != null) first.SetResult(Reply(ApiBody(latest)[1..^1]));
            return list != null ? Task.FromResult(Reply(ApiBody(list))) :
                new TaskCompletionSource<HttpResponseMessage>().Task.WaitAsync(token);
        }
    }

    private static void TestSharedBudget(ReleaseVersion stable)
    {
        foreach (var (latest, list, expected) in new (string?, string?, string)[]
        {
            ("0.3.0", "0.3.2", "0.3.2"), ("0.3.2", "0.3.0", "0.3.2"),
            ("0.3.1", "0.3.2", "0.3.2"), ("0.3.2", "0.3.1", "0.3.2"),
            ("0.3.2", null, "0.3.2"), (null, "0.3.0", "0.3.0")
        })
        {
            var pair = new TwoApis(latest, list);
            using var client = new HttpClient(pair);
            var result = Updates.FetchApiAsync(stable, client, default, listDelayMs: 0)
                .WaitAsync(TimeSpan.FromSeconds(4)).GetAwaiter().GetResult();
            Require(result?.Version == expected, "competing API responses selected the wrong version");
            if (latest == null) Require(pair.LatestToken.IsCancellationRequested, "latest not cancelled");
            if (list == null) Require(pair.ListToken.IsCancellationRequested, "list not cancelled");
        }
        var hanging = new TwoApis(null, null);
        using var stalled = new HttpClient(hanging);
        try
        {
            Updates.FetchApiAsync(stable, stalled, default, listDelayMs: 0, apiTimeoutMs: 100).GetAwaiter().GetResult();
            throw new InvalidOperationException("timeout returned a release");
        }
        catch (OperationCanceledException)
        {
            Require(hanging.LatestToken.IsCancellationRequested && hanging.ListToken.IsCancellationRequested,
                "API deadline did not cancel both requests");
        }
    }

    private static void TestReleaseQueries(ReleaseVersion stable, ReleaseVersion candidate)
    {
        static HttpResponseMessage Json(string body) => new(HttpStatusCode.OK) { Content = new StringContent(body) };
        TestSharedBudget(stable);
        int checks = 0;
        using var current = new HttpClient(new Handler(url =>
        {
            Require(++checks == 1 && url == Updates.Latest, "current release must need only one request");
            return Json(ApiBody("0.3.0")[1..^1]);
        }));
        Require(Updates.FetchApiAsync(stable, current, default).GetAwaiter().GetResult()?.Version == "0.3.0",
            "current stable version did not match");
        using var preview = new HttpClient(new Handler(url =>
        {
            Require(url == Updates.Api, "preview must use the complete list");
            return Json(ApiBody("0.3.0-rc.12", beta: true));
        }));
        Require(Updates.FetchApiAsync(candidate, preview, default).GetAwaiter().GetResult()?.Version == "0.3.0-rc.12",
            "preview channel lost");
        foreach (var invalid in new[]
        {
            ApiBody("0.2.12"), ApiBody("0.4.0", draft: true), ApiBody("0.4.0", beta: true),
            ApiBody("0.4.0-rc.2"), ApiBody("0.4.0").Replace("uploaded", "pending"),
            ApiBody("0.4.0").Replace("/download/v0.4.0/", "/download/v0.4.1/"),
            ApiBody("0.4.0").Replace("SHA256SUMS.txt", "missing.txt")
        })
        {
            int calls = 0;
            using var client = new HttpClient(new Handler(url =>
            {
                Require(url == (++calls == 1 ? Updates.Latest : Updates.Api), "incorrect fallback order");
                return Json(calls == 1 ? invalid[1..^1] : ApiBody("0.3.1"));
            }));
            Require(Updates.FetchApiAsync(stable, client, default).GetAwaiter().GetResult()?.Version == "0.3.1" &&
                calls == 2, "stale or invalid latest result did not use list");
        }
        var pending = new PendingLatest();
        using var slow = new HttpClient(pending);
        Require(Updates.FetchApiAsync(stable, slow, default, listDelayMs: 10).GetAwaiter().GetResult()?.Version == "0.3.2" &&
            pending.Pending.IsCancellationRequested, "slower latest request not cancelled");
        using var cancel = new CancellationTokenSource();
        var waiting = new PendingLatest();
        using var interrupted = new HttpClient(waiting);
        var check = Updates.FetchApiAsync(stable, interrupted, cancel.Token);
        cancel.Cancel();
        try
        {
            check.GetAwaiter().GetResult();
            throw new InvalidOperationException("cancelled latest request succeeded");
        }
        catch (OperationCanceledException)
        {
            Require(waiting.Calls == 1 && waiting.Pending.IsCancellationRequested, "fallback after cancellation");
        }
        foreach (bool delayFeed in new[] { false, true })
        {
            var overlap = new Overlap(delayFeed);
            using var client = new HttpClient(overlap);
            var result = Updates.FetchAsync(default, client, feedDelayMs: 10).GetAwaiter().GetResult();
            Require(result is { Version: "1.0.3", Warning: null } && overlap.FeedToken.CanBeCanceled,
                "unverified feed superseded a valid API response");
            if (delayFeed) Require(overlap.FeedToken.IsCancellationRequested, "slow fallback left running");
        }
    }

    private static void TestReleases(string root)
    {
        ReleaseVersion Parse(string value) => ReleaseVersion.Parse(value) ?? throw new InvalidDataException(value);
        var local = Parse(Program.Version);
        const string bilingualNotes = "## 中文\n修复更新\n## English Release Notes\nAdd language selection\n### Details\nFix startup\n## 下载\n新增安装包";
        Require(Updates.Select(ApiBody("0.3.1", notes: bilingualNotes), false, local)?.Summary == "修复更新", "Chinese release section");
        try
        {
            UiText.English = true;
            Require(Updates.Select(ApiBody("0.3.1", notes: bilingualNotes), false, local)?.Summary == "Add language selection\nFix startup" &&
                Updates.Select(ApiBody("0.3.1", notes: "修复更新"), false, local)?.Summary == "修复更新", "English release section and fallback");
            string atom = FeedHeader + Entry("0.3.1", "&lt;h2&gt;EN&lt;/h2&gt;&lt;li&gt;Fix startup&lt;/li&gt;&lt;h2&gt;下载&lt;/h2&gt;新增安装包") + "</feed>";
            Require(Updates.Select(atom, true, local)?.Summary == "Fix startup", "English Atom release notes");
            var englishWindow = Updates.CreateDialog(new Updates.Release(local, Program.Version, new string('A', 500)));
            try
            {
                var layout = (Grid)englishWindow.Content;
                var buttons = (WrapPanel)layout.Children[2];
                foreach (var size in new[] { new Size(390, 285), new Size(560, 400) })
                {
                    layout.Measure(size);
                    layout.Arrange(new Rect(size));
                    layout.UpdateLayout();
                    Require(buttons.Children.Cast<Button>().All(button => button.ActualWidth >= 100 &&
                        button.TranslatePoint(new Point(button.ActualWidth, button.ActualHeight), layout) is var edge &&
                        edge.X <= layout.ActualWidth + 1 && edge.Y <= layout.ActualHeight + 1), "English update actions clipped");
                    Require(((TextBox)layout.Children[1]).ActualHeight >= 40, "English release notes clipped");
                }
            }
            finally { englishWindow.Close(); }
            UpdatePrompt.Test();
            var diagnostics = Diagnostics.CreateWindow();
            Require(diagnostics.Title == "YanXiaoBei · Diagnostics" && Equals(((Button)diagnostics.FindName("Repeat")).Content, "Check again"),
                "English diagnostics");
            diagnostics.Close();
            var follow = Diagnostics.Follow(true, false);
            UiText.English = false;
            Require(follow.Message.Contains("当前副本"), "relocalize existing diagnostics");
            UiText.English = true;
            Require(Updates.ErrorMessage(new OperationCanceledException()).Contains("GitHub") &&
                Diagnostics.Follow(true, false).Message == "On · This copy starts with Codex", "English diagnostics and errors");
        }
        finally { UiText.English = false; }

        var beta = Parse("0.3.0-beta.3");
        var candidate = Parse("0.3.0-rc.1");
        Require(beta.CanUpgradeTo(local), "beta.3 upgrade");
        bool acceptsRc = !Program.Version.Contains("-beta.", StringComparison.Ordinal);
        Require(candidate.CanUpgradeTo(local) == acceptsRc && !local.CanUpgradeTo(candidate),
            "rc.1 upgrade and downgrade prevention");
        var rc2 = Parse("0.3.0-rc.2");
        Require(rc2.CanUpgradeTo(local) == acceptsRc && !local.CanUpgradeTo(rc2),
            "rc.2 upgrade and downgrade prevention");
        var active = ApiBody(Program.Version, beta: !local.Stable);
        Require(Updates.Select(active, false, rc2)?.Version == (acceptsRc ? Program.Version : null),
            "published rc.2 received a release from the wrong channel");
        var stable = Parse("0.3.0");
        Require(stable.CanUpgradeTo(local) == local.Stable && !local.CanUpgradeTo(stable) &&
            Updates.Select(active[1..^1], false, stable, latest: true)?.Version == (local.Stable ? Program.Version : null),
            "published 0.3.0 must only discover stable installers without allowing downgrade");
        Require(rc2.CanUpgradeTo(stable) && stable.CanUpgradeTo(Parse("0.3.1")) &&
            !stable.CanUpgradeTo(Parse("0.3.1-rc.1")), "stable upgrade channel");
        Require(Updates.Select(ApiBody("0.3.1"), false, stable)?.Version == "0.3.1" &&
            Updates.Select(ApiBody("0.3.1", beta: true), false, stable) == null, "stable release flags");
        foreach (var invalid in new[] { "0.3", "0.3.0.0", "0.3.00", "1.2.3-beta.x", "0.3.0-beta.0", "0.3.0\n",
            "0.3.0-rc.0", "0.3.0-rc.02", "0.3.0-RC.1", "0.3.0-rc.1+test", "0.3.0#tag", "0.3.0/../x" })
            Require(ReleaseVersion.Parse(invalid) == null, "accepted an invalid version");
        Require(Parse("0.2.12").CompareTo(local) < 0 && candidate.CanUpgradeTo(Parse("0.3.0")), "RC precedence");
        Require(Parse("0.3.0-beta.12").CompareTo(Parse("0.3.0-beta.2")) > 0, "numeric beta ordering");
        Require(Parse("0.3.0-beta.99999").CanUpgradeTo(candidate) && candidate.CanUpgradeTo(Parse("0.3.0-rc.2")) &&
            Parse("0.3.0-rc.2").CanUpgradeTo(Parse("0.3.0-rc.11")), "beta and candidate ordering");
        Require(!candidate.CanUpgradeTo(candidate) && !candidate.CanUpgradeTo(Parse("1.0.0-beta.8")) &&
            !Parse("0.2.12").CanUpgradeTo(candidate), "forbidden channels or same-version upgrade");

        var feed = FeedHeader + Entry("0.2.12") + Entry("0.3.0-beta.2") + Entry("0.3.0-beta.11",
            "&lt;li&gt;修复周额度&lt;/li&gt;") + Entry("9.0.0").Replace("github.com", "github.com.example.invalid") + "</feed>";
        var newest = Updates.Select(feed, true, beta);
        Require(newest?.Version == "0.3.0-beta.11" && newest.Summary == "修复周额度", "feed sort or decoding");
        Require(Updates.Select(feed, true, candidate)?.Version == "0.2.12", "RC selected a beta");
        Require(Updates.Select(ApiBody("0.3.0-rc.1", beta: true), false, beta)?.Version == "0.3.0-rc.1",
            "compatible release candidate missing");
        var rcFeed = FeedHeader + Entry("0.3.0-rc.1") + Entry("0.3.0-rc.2") + Entry("0.2.12") + "</feed>";
        Require(Updates.Select(rcFeed, true, candidate)?.Version == "0.3.0-rc.2" &&
            Updates.Select(ApiBody("0.3.0-rc.2", beta: true), false, candidate)?.Version == "0.3.0-rc.2",
            "rc.1 did not discover rc.2");
        Require(Updates.Select(rcFeed, true, Parse("0.2.12"))?.Version == "0.2.12", "stable selected a candidate");
        Require(Updates.Select(ApiBody("0.3.0-rc.2"), false, Parse("0.2.12")) == null, "stable selected unflagged RC");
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
        try
        {
            Updates.Select("[]", false, local, requireProjectRelease: true);
            throw new InvalidOperationException("empty live list accepted");
        }
        catch (InvalidDataException) { }
        Require(Updates.Select(ApiBody("0.2.12").Replace("\"assets\"", "\"legacy\""), false, local,
            requireProjectRelease: true) == null, "legacy-only release exposed as a Windows Setup");
        Require(Updates.Select(ApiBody("1.0.0").Replace("github.com", "example.invalid"), false, local) == null, "unrelated link");
        Require(Updates.Select(ApiBody("1.0.0").Replace("/tag/v1", "/tag/v2"), false, local) == null, "mismatched tag");
        Require(Updates.Select(ApiBody("1.0.0", beta: true), false, Parse("0.3.0")) == null, "stable selected prerelease");
        foreach (var body in new[] {
            ApiBody("1.0.0").Replace("uploaded", "pending"),
            ApiBody("1.0.0").Replace("SHA256SUMS.txt", "sums.txt"),
            ApiBody("1.0.0").Replace($"win-{UpdateDownload.Arch}-Setup.exe", "macos.dmg"),
            ApiBody("1.0.0").Replace("/download/v1", "/download/v2"),
            ApiBody("1.0.0").Replace("\"assets\"", "\"other\"")
        }) Require(Updates.Select(body, false, local) == null, "unavailable or mismatched assets");
        var text = Updates.Select(ApiBody("0.3.1"), false, local)?.Summary;
        Require(text == "新增 版本检查\n修复显示问题", "Markdown summary");

        // Keep the installed self-test independent from the source tree's release-summary.json.
        const string repair = "修复旧版更新提醒。Windows 0.2.6、0.2.7 请点“暂时忽略”，不要点“立即更新”。请从发布页下载修复包并运行 Repair.cmd。";
        string changes = "## 更新内容\n- " + repair + "\n- **新增** [通知](https://example.invalid/)\n" +
            "- 修复刷新 & 重连\n- 修复刷新 & 重连\n- 优化动画\n- 支持 `Pro` 用户\n- 新增第六项";
        string html = "<h2>更新内容</h2><ul><li>" + repair + "</li><li>新增 通知</li><li>修复刷新 &amp; 重连</li>" +
            "<li>修复刷新 &amp; 重连</li><li>优化动画</li><li>支持 Pro 用户</li><li>新增第六项</li></ul>";
        const string expectedNotes = repair + "\n新增 通知\n修复刷新 & 重连\n优化动画\n支持 Pro 用户";
        Require(Updates.Select(ApiBody("0.3.2", notes: changes), false, stable)?.Summary == expectedNotes &&
            Updates.Select(FeedHeader + Entry("0.3.2", WebUtility.HtmlEncode(html)) + "</feed>", true, stable)?.Summary ==
                expectedNotes, "five changes and complete legacy repair warning via API and Atom");
        var longChange = "修复" + new string('长', 86);
        Require(Updates.Select(ApiBody("0.3.2", notes: longChange + "🐦新提示"), false, stable)?.Summary ==
            longChange + "…", "truncation preserves valid UTF-16");

        TestReleaseQueries(stable, candidate);
        int requests = 0;
        using var success = new HttpClient(new Handler(url =>
        {
            Require(++requests == 1 && url == (local.Stable ? Updates.Latest : Updates.Api),
                "valid release should need only one request");
            var body = ApiBody("1.0.3");
            return new(HttpStatusCode.OK) { Content = new StringContent(local.Stable ? body[1..^1] : body) };
        }));
        Require(Updates.FetchAsync(CancellationToken.None, success).GetAwaiter().GetResult()?.Version == "1.0.3", "API request");
        try
        {
            Updates.FetchAsync(new CancellationToken(true), success).GetAwaiter().GetResult();
            throw new InvalidOperationException("cancelled request returned a release");
        }
        catch (OperationCanceledException) { }
        int calls = 0, latestCalls = 0;
        using var fallback = new HttpClient(new Handler(url =>
        {
            if (url == Updates.Latest)
            {
                Require(local.Stable && ++latestCalls == 1 && calls == 0, "unexpected retry of latest");
                return new(HttpStatusCode.OK) { Content = new StringContent("<bad/>") };
            }
            calls++;
            var file = UpdateDownload.SetupName("9.0.0");
            var prefix = Updates.Releases + "/download/v9.0.0/";
            Require(url == (calls switch { 1 => Updates.Api, 2 => Updates.Feed, 3 => prefix + "SHA256SUMS.txt",
                4 => prefix + file, _ => "" }), "unexpected server or request order");
            return new(HttpStatusCode.OK) { Content = new StringContent(calls switch {
                1 => "<bad/>", 2 => FeedHeader + Entry("9.0.0") + "</feed>",
                3 => new string('a',64) + "  " + file, _ => "header only" }) };
        }));
        var result = Updates.FetchAsync(CancellationToken.None, fallback).GetAwaiter().GetResult();
        if (local.Stable)
            Require(latestCalls == 1 && calls == 2 && result?.Version == "9.0.0" && result.Warning?.Contains("发布列表") == true,
                "stable Atom fallback must warn and avoid probing unclassified assets");
        else
            Require(calls == 4 && result?.Version == "9.0.0" && result.Warning == null, "preview Atom fallback");
        using var delayedFeed = new HttpClient(new Handler(url => new(HttpStatusCode.OK)
        {
            Content = new StringContent(url == Updates.Feed
                ? FeedHeader + Entry("0.2.12") + "</feed>" : ApiBody("0.3.0-rc.12", beta: true))
        }));
        var delayed = Updates.FetchAsync(CancellationToken.None, delayedFeed).GetAwaiter().GetResult();
        if (local.Stable)
            Require(delayed == null, "stable installation offered a preview");
        else
            Require(delayed?.Version == "0.3.0-rc.12", "outdated feed concealed a newer preview");
        foreach (var statusCode in new[] { HttpStatusCode.Forbidden, HttpStatusCode.TooManyRequests })
        {
            int apiAttempts = 0;
            using var limitedApi = new HttpClient(new Handler(url =>
            {
                if (url == Updates.Feed)
                    return new(HttpStatusCode.OK) { Content = new StringContent(FeedHeader + Entry("0.2.12") + "</feed>") };
                Require(++apiAttempts == 1, "retried a rate-limited GitHub API");
                return new(statusCode);
            }));
            var partial = Updates.FetchAsync(CancellationToken.None, limitedApi).GetAwaiter().GetResult();
            Require(partial?.Version == "0.2.12" && partial.Warning?.Contains("发布列表") == true &&
                partial.Warning.Contains("限制"), "partial result lost or unmarked");
        }
        using var missingAsset = new HttpClient(new Handler(url => url == Updates.Feed
            ? new(HttpStatusCode.OK) { Content = new StringContent(FeedHeader + Entry("9.0.0") + "</feed>") }
            : new(HttpStatusCode.NotFound)));
        Require(Updates.FetchAsync(CancellationToken.None, missingAsset).GetAwaiter().GetResult()?.Warning != null,
            "unverified Atom update offered");
        using var throttled = new HttpClient(new Handler(url => new(HttpStatusCode.Forbidden)));
        try
        {
            Updates.FetchAsync(CancellationToken.None, throttled).GetAwaiter().GetResult();
            throw new InvalidOperationException("rate limiting treated as successful update check");
        }
        catch (HttpRequestException ex) { Require(Updates.ErrorMessage(ex).Contains("限制"), "rate limit hint"); }
        Require(Updates.ErrorMessage(new TaskCanceledException("PRIVATE")).Contains("超时"), "timeout hint");
        Require(Updates.MayRetry(new TaskCanceledException()) && Updates.MayRetry(new HttpRequestException()) &&
            Updates.MayRetry(new HttpRequestException(null, null, HttpStatusCode.ServiceUnavailable)) &&
            !Updates.MayRetry(new HttpRequestException(null, null, HttpStatusCode.Forbidden)) &&
            !Updates.MayRetry(new HttpRequestException(null, null, HttpStatusCode.TooManyRequests)), "retry policy");
        var startup = new Updates.StartupCheck();
        startup.Complete(retry: false, temporary: true);
        Require(!startup.Initial && startup.Pending, "startup failure must allow recovery");
        startup.Complete(retry: false, temporary: true);
        Require(startup.Pending, "offline manual check must preserve startup recovery");
        startup.Complete(retry: true, temporary: true);
        Require(!startup.Pending, "only one automatic retry");
        startup.Complete(retry: false, temporary: true);
        Require(!startup.Pending, "later manual queries cannot reopen a spent retry");
        var answered = new Updates.StartupCheck();
        answered.Complete(retry: false, temporary: true);
        answered.Complete(retry: false, temporary: false);
        Require(!answered.Initial && !answered.Pending, "success or rate limit cancels pending recovery");
        var pref = Path.Combine(root, "update-preferences.json");
        File.WriteAllText(pref, "{broken");
        Require(!Updates.IsIgnored(pref, "0.3.0"), "broken preference");
        Updates.Ignore(pref, "0.3.0-beta.2");
        Require(Updates.IsIgnored(pref, "0.3.0-beta.2") && !Updates.IsIgnored(pref, "0.3.0"), "ignore exact beta only");
        Updates.Ignore(pref, "0.3.0");
        Require(Updates.IsIgnored(pref, "0.3.0") && !Updates.IsIgnored(pref, "0.3.1"), "ignore exact version only");
        File.WriteAllText(pref, "{\"ignoredVersion\":\"0.2.12\",\"other\":{\"number\":42}}");
        Updates.Ignore(pref, "0.3.0-rc.2");
        using (var saved = JsonDocument.Parse(File.ReadAllText(pref)))
            Require(Updates.IsIgnored(pref, "0.3.0-rc.2") && !Updates.IsIgnored(pref, "0.3.0") &&
                saved.RootElement.GetProperty("other").GetProperty("number").GetInt32() == 42,
                "ignore migration discarded unrelated settings");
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
        Require(Probe(now - 15, now - 150)[2].Message.Contains("150 秒") &&
            Diagnostics.Installation(root).Message.Contains("便携版") &&
            Diagnostics.Follow(true, true).Message.Contains("其他副本") &&
            Diagnostics.Follow(false, true).Message == "已关闭", "report mode, age and follow owner");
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
        RuntimeCache.Test(root);
    }
}
