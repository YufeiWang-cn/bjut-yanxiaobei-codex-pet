using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Xml;
using System.Xml.Linq;

namespace YanXiaoBei;

// The EXE channel only consumes the dedicated Setup asset, never a script ZIP.
internal sealed class Updates : IDisposable
{
    internal const string Releases = "https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases";
    internal const string Feed = Releases + ".atom";
    internal const string Api = "https://api.github.com/repos/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases?per_page=30";
    private const string Prefix = Releases + "/tag/v";
    private static readonly HttpClient Client = new(new HttpClientHandler
    {
        AllowAutoRedirect = false,
        AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate,
        UseCookies = false
    }) { MaxResponseContentBufferSize = 1024 * 1024 };

    private readonly Window owner;
    private readonly Action<string> status;
    private readonly string preferences;
    private readonly CancellationTokenSource lifetime = new();
    private bool checking, manual, started;

    internal Updates(Window window, string dataRoot, Action<string> status)
    {
        owner = window;
        this.status = status;
        preferences = Path.Combine(dataRoot, "update-preferences.json");
    }

    private static bool HasSetup(JsonElement release, string version)
    {
        if (!release.TryGetProperty("assets", out var assets) || assets.ValueKind != JsonValueKind.Array) return false;
        var setup = UpdateDownload.SetupName(version);
        bool installer = false, manifest = false;
        foreach (var item in assets.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object || !item.TryGetProperty("name", out var name) ||
                name.ValueKind != JsonValueKind.String) continue;
            string? file = name.GetString();
            if (file != setup && file != "SHA256SUMS.txt") continue;
            if (!item.TryGetProperty("state", out var state) || state.ValueKind != JsonValueKind.String ||
                !state.ValueEquals("uploaded") || !item.TryGetProperty("browser_download_url", out var url) ||
                url.ValueKind != JsonValueKind.String ||
                !url.ValueEquals($"{Releases}/download/v{version}/{file}")) return false;
            if (file == setup)
            {
                if (installer) return false;
                installer = true;
            }
            else
            {
                if (manifest) return false;
                manifest = true;
            }
        }
        return installer && manifest;
    }

    internal sealed record Release(ReleaseVersion Number, string Version, string Summary)
    {
        public string Link => Prefix + Version;
        public string? Warning { get; init; }
    }

    private static string Summarize(string body)
    {
        // Bound both parsing work and display length. Never render remote markup.
        string content = body[..Math.Min(body.Length, 16_384)];
        content = Regex.Replace(content, @"</?(?:p|li|h[1-6]|ul|div|br)\b[^>]*>", "\n", RegexOptions.IgnoreCase);
        content = Regex.Replace(content, @"<[^>]*>", "");
        content = Regex.Replace(content, @"\[([^\]\n]+)\]\([^)]+\)", "$1");
        var lines = new List<string>();
        var changes = new List<string>();
        foreach (var raw in WebUtility.HtmlDecode(content).Split('\n'))
        {
            var line = Regex.Replace(raw.Replace("*", "").Replace("~", "").Replace("\u0060", ""), @"[\p{C}\s]+", " ")
                .Trim(' ', '#', '>', '•', '-');
            line = Regex.Replace(line, @"^\d+[.)、]\s*", "");
            if (line.Length == 0 || line.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ||
                line.TrimEnd(':', '：') is "更新内容" or "更新日志" or "安装" or "下载" or "附件" or "校验") continue;
            if (line.Length > 90) line = line[..(char.IsHighSurrogate(line[88]) ? 88 : 89)] + "…";
            if (lines.Contains(line)) continue;
            lines.Add(line);
            if (Regex.IsMatch(line, "^(修复|新增|优化|改进|增加|支持|调整|解决|feat|fix|perf|improve)", RegexOptions.IgnoreCase))
                changes.Add(line);
            if (changes.Count == 5) break;
        }
        var selected = changes.Count > 0 ? changes : lines;
        return selected.Count == 0 ? "此版本没有填写更新说明。" :
            string.Join("\n", selected.GetRange(0, Math.Min(selected.Count, 5)));
    }

    internal static Release? Select(string body, bool atom, ReleaseVersion local, bool requireProjectRelease = false)
    {
        Release? best = null;
        bool projectRelease = false;
        void Consider(string? link, string? notes, JsonElement item = default)
        {
            if (link == null || !link.StartsWith(Prefix, StringComparison.Ordinal)) return;
            string version = link[Prefix.Length..];
            if (ReleaseVersion.Parse(version) is not { } parsed) return;
            projectRelease = true;
            if (!local.Accepts(parsed)) return;
            if (!atom && !HasSetup(item, version)) return;
            if (best == null || parsed.CompareTo(best.Number) > 0)
                best = new Release(parsed, version, notes ?? "");
        }
        if (atom)
        {
            XNamespace ns = "http://www.w3.org/2005/Atom";
            using var xml = XmlReader.Create(new StringReader(body), new XmlReaderSettings
            {
                DtdProcessing = DtdProcessing.Prohibit,
                XmlResolver = null,
                MaxCharactersInDocument = 512 * 1024
            });
            var feed = XElement.Load(xml);
            if (feed.Name != ns + "feed" || (string?)feed.Element(ns + "id") != "tag:github.com,2008:" + Releases)
                throw new InvalidDataException();
            foreach (var entry in feed.Elements(ns + "entry"))
                foreach (var link in entry.Elements(ns + "link"))
                    Consider((string?)link.Attribute("href"), entry.Element(ns + "content")?.Value);
        }
        else
        {
            using var json = JsonDocument.Parse(body);
            if (json.RootElement.ValueKind != JsonValueKind.Array) throw new InvalidDataException();
            foreach (var item in json.RootElement.EnumerateArray())
            {
                if (item.ValueKind != JsonValueKind.Object ||
                    !item.TryGetProperty("draft", out var draft) || draft.ValueKind != JsonValueKind.False ||
                    !item.TryGetProperty("tag_name", out var tag) || tag.ValueKind != JsonValueKind.String ||
                    !item.TryGetProperty("html_url", out var url) || url.ValueKind != JsonValueKind.String ||
                    url.GetString() != Releases + "/tag/" + tag.GetString()) continue;
                if (!item.TryGetProperty("prerelease", out var pre) ||
                    pre.ValueKind is not (JsonValueKind.True or JsonValueKind.False) ||
                    (pre.GetBoolean() && local.Stable)) continue;
                Consider(url.GetString(), item.TryGetProperty("body", out var notes) &&
                    notes.ValueKind == JsonValueKind.String ? notes.GetString() : null, item);
            }
        }
        if (requireProjectRelease && !projectRelease) throw new InvalidDataException("GitHub release feed empty");
        return best == null ? null : best with { Summary = Summarize(best.Summary) };
    }

    internal static async Task<Release?> FetchAsync(CancellationToken token, HttpClient? client = null,
        bool requireProjectRelease = false)
    {
        var local = ReleaseVersion.Parse(Program.Version) ?? throw new InvalidDataException();
        async Task<Release?> Load(bool atom)
        {
            using var budget = CancellationTokenSource.CreateLinkedTokenSource(token);
            budget.CancelAfter(TimeSpan.FromMilliseconds(atom ? 3500 : 4000));
            using var request = new HttpRequestMessage(HttpMethod.Get, atom ? Feed : Api);
            request.Headers.UserAgent.ParseAdd("BJUT-YanXiaoBei/" + Program.Version);
            request.Headers.Accept.ParseAdd(atom ? "application/atom+xml" : "application/vnd.github+json");
            using var response = await (client ?? Client).SendAsync(request, budget.Token).ConfigureAwait(false);
            response.EnsureSuccessStatusCode();
            return Select(await response.Content.ReadAsStringAsync(budget.Token).ConfigureAwait(false),
                atom, local, requireProjectRelease);
        }
        try { return await Load(false).ConfigureAwait(false); }
        catch (Exception primary) when (!token.IsCancellationRequested &&
            primary is HttpRequestException or OperationCanceledException or JsonException or InvalidDataException)
        {
            // Atom omits both assets and prerelease flags. Only a preview user
            // can be offered an upgrade, and only after checking both assets.
            Release? feed = null;
            try
            {
                feed = await Load(true).ConfigureAwait(false);
                if (feed != null && !local.Stable && local.CanUpgradeTo(feed.Number))
                {
                    await UpdateDownload.ProbeAsync(feed.Version, token, client).ConfigureAwait(false);
                    return feed;
                }
            }
            catch (Exception fallback) when (!token.IsCancellationRequested &&
                fallback is HttpRequestException or OperationCanceledException or XmlException or IOException or
                InvalidDataException or System.Text.DecoderFallbackException) { }
            token.ThrowIfCancellationRequested();
            if (feed == null) throw;
            return feed with { Warning = ErrorMessage(primary) + " 未能核实完整的发布列表及安装包。" };
        }
    }

    internal static string ErrorMessage(Exception error) => error switch
    {
        HttpRequestException { StatusCode: HttpStatusCode.Forbidden or HttpStatusCode.TooManyRequests } =>
            "GitHub 暂时限制了更新查询，请稍后重试。",
        OperationCanceledException => "连接 GitHub 超时，请检查网络和系统代理。",
        InvalidDataException or JsonException => "更新信息格式无效，请稍后重试。",
        _ => "无法读取 GitHub 发布列表，请检查网络和系统代理后重试。"
    };

    internal static bool IsIgnored(string path, string version)
    {
        try
        {
            if (!File.Exists(path) || new FileInfo(path).Length > 4 * 1024 * 1024) return false;
            using var json = JsonDocument.Parse(File.ReadAllText(path));
            return json.RootElement.ValueKind == JsonValueKind.Object &&
                json.RootElement.TryGetProperty("ignoredVersion", out var value) &&
                value.ValueKind == JsonValueKind.String && version == value.GetString();
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException) { return false; }
    }

    internal static void Ignore(string path, string version)
    {
        if (ReleaseVersion.Parse(version) == null) throw new InvalidDataException();
        Preferences.Save(path, new { ignoredVersion = version });
    }

    public void Start()
    {
        if (started || lifetime.IsCancellationRequested) return;
        started = true;
        _ = ScheduleAsync(1500, retry: false);
    }

    private async Task ScheduleAsync(int delay, bool retry)
    {
        try { await Task.Delay(delay, lifetime.Token); }
        catch (OperationCanceledException) { return; }
        if (!manual && !checking && !lifetime.IsCancellationRequested) await RunAsync(retry);
    }

    public void Check()
    {
        if (lifetime.IsCancellationRequested) return;
        manual = true;
        status("正在检查 GitHub 更新…");
        if (!checking) _ = RunAsync(retry: false);
    }

    private async Task RunAsync(bool retry)
    {
        checking = true;
        var token = lifetime.Token;
        try
        {
            // Proxy discovery may block before the first await. Keep it off the dispatcher.
            var result = await Task.Run(() => FetchAsync(token), token);
            if (token.IsCancellationRequested) return;
            if (result?.Warning != null)
            {
                if (manual)
                {
                    status("仅获取到部分更新信息");
                    if (MessageBox.Show(owner, $"当前版本 {Program.Version}，订阅源中可见的最高版本为 {result.Version}。\n" +
                        result.Warning + "\n\n是否打开 GitHub 发布页手动查看？", "检查更新",
                        MessageBoxButton.YesNo, MessageBoxImage.Information) == MessageBoxResult.Yes) OpenRelease(null);
                }
                return;
            }
            if (manual) status("检查更新完成");
            if (result == null || !ReleaseVersion.Parse(Program.Version)!.Value.CanUpgradeTo(result.Number))
            {
                if (manual)
                    MessageBox.Show(owner, result == null ? "GitHub 暂无匹配的 Windows x64 安装包和校验文件。" :
                        $"当前版本 {Program.Version}，GitHub 最新发布版本 {result.Version}。没有更高的新版本。", "检查更新");
                return;
            }
            if (!manual && IsIgnored(preferences, result.Version)) return;
            Offer(result);
        }
        catch (Exception ex) when (!token.IsCancellationRequested)
        {
            if (manual)
            {
                status("检查更新失败");
                if (MessageBox.Show(owner, ErrorMessage(ex) + "\n\n是否打开 GitHub 发布页手动查看？", "检查更新失败",
                    MessageBoxButton.YesNo, MessageBoxImage.Warning) == MessageBoxResult.Yes) OpenRelease(null);
            }
            else if (!retry) _ = ScheduleAsync(8000, retry: true);
        }
        catch (Exception) when (token.IsCancellationRequested) { }
        finally { checking = false; }
    }

    internal void Offer(Release result)
    {
        var dialog = CreateDialog(result);
        if (owner.IsVisible) dialog.Owner = owner;
        dialog.ShowDialog();
        if (lifetime.IsCancellationRequested) return;
        switch (dialog.Tag)
        {
            case "update":
                UpdatePrompt.Run(owner, result, status, () => OpenRelease(result));
                break;
            case "open":
                OpenRelease(result);
                break;
            case "ignore":
                try { Ignore(preferences, result.Version); }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
                {
                    MessageBox.Show(owner, "无法保存忽略的版本，请检查桌宠设置目录的写入权限。", "燕小北更新");
                }
                break;
        }
    }

    private void OpenRelease(Release? release)
    {
        if (release != null && ReleaseVersion.Parse(release.Version) == null) return;
        string link = release?.Link ?? Releases;
        try
        {
            using var browser = System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(link) { UseShellExecute = true });
        }
        catch { MessageBox.Show(owner, "无法启动浏览器，请手动访问\n" + link, "燕小北更新"); }
    }

    internal static Window CreateDialog(Release release)
    {
        double width = Math.Min(560, SystemParameters.WorkArea.Width - 32);
        double height = Math.Min(400, SystemParameters.WorkArea.Height - 32);
        var dialog = new Window
        {
            Width = width, Height = height, MinWidth = Math.Min(390, width), MinHeight = Math.Min(285, height),
            Title = "燕小北发现新版本", Tag = "later", WindowStartupLocation = WindowStartupLocation.CenterOwner,
            Background = Brushes.White, FontFamily = new FontFamily("Microsoft YaHei UI")
        };
        var grid = new Grid { Margin = new Thickness(18), Background = Brushes.White };
        grid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        grid.RowDefinitions.Add(new RowDefinition());
        grid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        grid.Children.Add(new TextBlock
        {
            Text = $"当前版本 {Program.Version}  →  新版本 {release.Version}\n更新内容",
            TextWrapping = TextWrapping.Wrap, FontSize = 14, Margin = new Thickness(0, 0, 0, 10)
        });
        var notes = new TextBox
        {
            Name = "ReleaseNotes", IsReadOnly = true, Text = release.Summary, FontSize = 12,
            TextWrapping = TextWrapping.Wrap, VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
            HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, Padding = new Thickness(10)
        };
        Grid.SetRow(notes, 1);
        grid.Children.Add(notes);
        var buttons = new WrapPanel { HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(0, 12, 0, 0) };
        foreach (var (label, action) in new[] { ("立即更新", "update"), ("打开发布页", "open"), ("忽略此版本", "ignore"), ("暂时忽略", "later") })
        {
            var button = new Button
            {
                Content = label, Tag = action, MinWidth = 106,
                Padding = new Thickness(8, 6, 8, 6), Margin = new Thickness(6, 0, 0, 0)
            };
            button.Click += (_, _) => { dialog.Tag = action; dialog.Close(); };
            buttons.Children.Add(button);
        }
        Grid.SetRow(buttons, 2);
        grid.Children.Add(buttons);
        dialog.Content = grid;
        return dialog;
    }

    public void Dispose()
    {
        if (lifetime.IsCancellationRequested) return;
        lifetime.Cancel();
        lifetime.Dispose();
    }
}
