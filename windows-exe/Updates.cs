using System.IO;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Text.RegularExpressions;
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
    private const string ApiRoot = "https://api.github.com/repos/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases";
    internal const string Latest = ApiRoot + "/latest";
    internal const string Api = ApiRoot + "?per_page=30";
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
    private readonly Func<bool>? switching;
    internal bool IsChecking => checking;
    private readonly StartupCheck startup = new();
    private CancellationTokenSource? reconnect;

    // Manual checks can replace the initial lookup without consuming its
    // recovery attempt. A definitive response closes that opportunity.
    internal sealed class StartupCheck
    {
        internal bool Initial { get; private set; } = true;
        internal bool Pending { get; private set; }

        internal void Complete(bool retry, bool temporary)
        {
            Pending = !retry && temporary && (Initial || Pending);
            Initial = false;
        }
    }

    internal Updates(Window window, string dataRoot, Action<string> status, Func<bool>? switching = null)
    {
        owner = window;
        this.status = status;
        this.switching = switching;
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
        internal string? WarningKey { get; init; }
        public string? Warning => WarningKey == null ? null : UiText.Get(WarningKey) + UiText.Get(" 未能核实完整的发布列表及安装包。");
        internal bool TemporaryFailure { get; init; }
    }

    // The API returns Markdown and Atom returns escaped HTML. Select only an
    // author-provided English section. Never translate or invent release text.
    private static string SelectNotes(string source)
    {
        const RegexOptions options = RegexOptions.IgnoreCase | RegexOptions.CultureInvariant;
        string headings = Regex.Replace(source, @"<h([1-6])\b[^>]*>(.*?)</h\1>",
            m => "\n" + new string('#', m.Groups[1].Value[0] - '0') + " " +
                Regex.Replace(m.Groups[2].Value, "<[^>]*>", "") + "\n", options | RegexOptions.Singleline);
        var header = Regex.Match(headings, @"^[ \t]*(#{1,6})[ \t]+(?:EN|English(?: Release Notes)?)[ \t#]*\r?$",
            options | RegexOptions.Multiline);
        if (!header.Success) return source;
        var before = headings[..header.Index].Trim();
        if (!UiText.English) return before.Length > 0 ? before : source;
        var after = headings[(header.Index + header.Length)..];
        var next = Regex.Match(after, @"^[ \t]*#{1," + header.Groups[1].Length + @"}[ \t]+", RegexOptions.Multiline);
        var english = (next.Success ? after[..next.Index] : after).Trim();
        return english.Length > 0 ? english : source;
    }

    private static string Summarize(string body)
    {
        // Bound both parsing work and display length. Never render remote markup.
        string content = SelectNotes(body[..Math.Min(body.Length, 16_384)]);
        content = Regex.Replace(content, @"</?(?:p|li|h[1-6]|ul|div|br)\b[^>]*>", "\n", RegexOptions.IgnoreCase);
        content = Regex.Replace(content, @"<[^>]*>", "");
        content = Regex.Replace(content, @"\[([^\]\n]+)\]\([^)]+\)", "$1");
        var seen = new HashSet<string>(StringComparer.Ordinal);
        var lines = new List<string>(5);
        var changes = new List<string>(5);
        foreach (var raw in WebUtility.HtmlDecode(content).Split('\n'))
        {
            var line = Regex.Replace(raw.Replace("*", "").Replace("~", "").Replace("\u0060", ""), @"[\p{Cc}\p{Cf}\s]+", " ")
                .TrimStart(' ', '#', '>', '•', '-').TrimEnd();
            line = Regex.Replace(line, @"^\d+[.)、](?!\d)\s*", "");
            if (line.Length == 0 || Regex.IsMatch(line,
                @"^https?://|^(?:更新内容|更新日志|下载|安装|附件|校验|changelog|assets)\s*[:：]?$",
                RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)) continue;
            if (line.Length > 90) line = line[..(char.IsHighSurrogate(line[88]) ? 88 : 89)] + "…";
            if (!seen.Add(line)) continue;
            if (lines.Count < 5) lines.Add(line);
            if (Regex.IsMatch(line, "^(修复|新增|优化|改进|增加|支持|调整|解决|feat|fix|perf|improve|add\\b)",
                RegexOptions.IgnoreCase | RegexOptions.CultureInvariant))
                changes.Add(line);
            if (changes.Count == 5) break;
        }
        var selected = changes.Count > 0 ? changes : lines;
        return selected.Count == 0 ? UiText.Get("此版本没有填写更新说明。") : string.Join("\n", selected);
    }

    internal static Release? Select(string body, bool atom, ReleaseVersion local, bool requireProjectRelease = false,
        bool latest = false)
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
            void ConsiderApi(JsonElement item)
            {
                if (item.ValueKind != JsonValueKind.Object ||
                    !item.TryGetProperty("draft", out var draft) || draft.ValueKind != JsonValueKind.False ||
                    !item.TryGetProperty("tag_name", out var tag) || tag.ValueKind != JsonValueKind.String ||
                    !item.TryGetProperty("html_url", out var url) || url.ValueKind != JsonValueKind.String ||
                    url.GetString() != Releases + "/tag/" + tag.GetString()) return;
                if (!item.TryGetProperty("prerelease", out var pre) ||
                    pre.ValueKind is not (JsonValueKind.True or JsonValueKind.False) ||
                    (pre.GetBoolean() && local.Stable)) return;
                Consider(url.GetString(), item.TryGetProperty("body", out var notes) &&
                    notes.ValueKind == JsonValueKind.String ? notes.GetString() : null, item);
            }
            if (latest) ConsiderApi(json.RootElement);
            else if (json.RootElement.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in json.RootElement.EnumerateArray()) ConsiderApi(item);
            }
            else throw new InvalidDataException();
        }
        if (requireProjectRelease && !projectRelease) throw new InvalidDataException("GitHub release feed empty");
        return best == null ? null : best with { Summary = Summarize(best.Summary) };
    }

    private static async Task<Release?> LoadAsync(string url, ReleaseVersion local, HttpClient client,
        bool requireProjectRelease, CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.UserAgent.ParseAdd("BJUT-YanXiaoBei/" + Program.Version);
        request.Headers.Accept.ParseAdd(url == Feed ? "application/atom+xml" : "application/vnd.github+json");
        using var response = await client.SendAsync(request, token).ConfigureAwait(false);
        response.EnsureSuccessStatusCode();
        var body = await response.Content.ReadAsStringAsync(token).ConfigureAwait(false);
        token.ThrowIfCancellationRequested();
        return Select(body, url == Feed, local, requireProjectRelease, latest: url == Latest);
    }

    private static bool QueryError(Exception ex) =>
        ex is HttpRequestException or OperationCanceledException or JsonException or InvalidDataException or IOException;

    internal static async Task<Release?> FetchApiAsync(ReleaseVersion local, HttpClient client, CancellationToken token,
        bool requireProjectRelease = false, int listDelayMs = 2500, int apiTimeoutMs = 8000)
    {
        using var budget = CancellationTokenSource.CreateLinkedTokenSource(token);
        budget.CancelAfter(apiTimeoutMs);
        if (!local.Stable)
            return await LoadAsync(Api, local, client, requireProjectRelease, budget.Token).ConfigureAwait(false);

        // A single published release is usually enough. If that request stalls, start the list
        // without waiting for a timeout. Neither path may bypass channel or attachment checks.
        async Task<(Release? Release, Exception? Error)> Query(string url)
        {
            try
            {
                var release = await LoadAsync(url, local, client, requireProjectRelease, budget.Token).ConfigureAwait(false);
                return (release, null);
            }
            catch (Exception ex) when (QueryError(ex)) { return (null, ex); }
        }

        try
        {
            var latest = Query(Latest);
            if (!latest.IsCompleted)
                await Task.WhenAny(latest, Task.Delay(listDelayMs, budget.Token)).ConfigureAwait(false);
            budget.Token.ThrowIfCancellationRequested();
            if (latest.IsCompleted)
            {
                var first = await latest.ConfigureAwait(false);
                if (first.Release is { } release && release.Number.CompareTo(local) >= 0) return release;
                if (first.Error is HttpRequestException { StatusCode: HttpStatusCode.Forbidden or HttpStatusCode.TooManyRequests })
                    throw first.Error;
                return await LoadAsync(Api, local, client, requireProjectRelease, budget.Token).ConfigureAwait(false);
            }
            var list = Query(Api);
            var winner = await Task.WhenAny(latest, list).ConfigureAwait(false);
            var result = await winner.ConfigureAwait(false);
            token.ThrowIfCancellationRequested();
            var pending = winner == list ? latest : list;
            // GitHub's two endpoints may refresh at different times. Only wait for an
            // already running peer, never start an extra request to confirm equality.
            if (result.Release is { } match && match.Number.CompareTo(local) >= 0)
            {
                if (!pending.IsCompleted && match.Number.CompareTo(local) == 0)
                    await Task.WhenAny(pending, Task.Delay(200, budget.Token)).ConfigureAwait(false);
                token.ThrowIfCancellationRequested();
                if (!pending.IsCompleted) return match;
                var second = await pending.ConfigureAwait(false);
                return second.Release is { } next && next.Number.CompareTo(match.Number) > 0 ? next : match;
            }
            var other = await pending.ConfigureAwait(false);
            token.ThrowIfCancellationRequested();
            if (other.Release is { } alternative && alternative.Number.CompareTo(local) >= 0) return alternative;
            var full = winner == list ? result : other;
            if (full.Error != null) throw full.Error;
            return full.Release;
        }
        finally { budget.Cancel(); }
    }

    internal static async Task<Release?> FetchAsync(CancellationToken token, HttpClient? client = null,
        bool requireProjectRelease = false, int feedDelayMs = 4000)
    {
        var local = ReleaseVersion.Parse(Program.Version) ?? throw new InvalidDataException();
        using var fallbackBudget = CancellationTokenSource.CreateLinkedTokenSource(token);
        async Task<Release?> ReadFeed()
        {
            fallbackBudget.CancelAfter(TimeSpan.FromSeconds(5));
            try
            {
                return await LoadAsync(Feed, local, client ?? Client, requireProjectRelease, fallbackBudget.Token)
                    .ConfigureAwait(false);
            }
            catch (Exception ex) when (QueryError(ex) || ex is XmlException) { return null; }
        }

        var api = FetchApiAsync(local, client ?? Client, token, requireProjectRelease);
        Task<Release?>? fallback = null;
        try
        {
            // Overlap only a slow API call. A quick but stale feed can never win this race.
            if (!api.IsCompleted)
                await Task.WhenAny(api, Task.Delay(feedDelayMs, fallbackBudget.Token)).ConfigureAwait(false);
            if (!api.IsCompleted && !token.IsCancellationRequested) fallback = ReadFeed();
            return await api.ConfigureAwait(false);
        }
        catch (Exception primary) when (!token.IsCancellationRequested && QueryError(primary))
        {
            // Atom omits both assets and prerelease flags. Only a preview user
            // can be offered an upgrade, and only after checking both assets.
            var feed = await (fallback ?? ReadFeed()).ConfigureAwait(false);
            token.ThrowIfCancellationRequested();
            if (feed == null) throw;
            try
            {
                if (!local.Stable && local.CanUpgradeTo(feed.Number))
                {
                    await UpdateDownload.ProbeAsync(feed.Version, token, client).ConfigureAwait(false);
                    return feed;
                }
            }
            catch (Exception failedProbe) when (!token.IsCancellationRequested &&
                failedProbe is HttpRequestException or OperationCanceledException or IOException or
                InvalidDataException or System.Text.DecoderFallbackException) { }
            token.ThrowIfCancellationRequested();
            return feed with { WarningKey = ErrorKey(primary),
                TemporaryFailure = MayRetry(primary) };
        }
        finally { fallbackBudget.Cancel(); }
    }

    internal static bool MayRetry(Exception error) => error switch
    {
        HttpRequestException http => http.StatusCode == null || (int)http.StatusCode >= 500 ||
            http.StatusCode == HttpStatusCode.RequestTimeout,
        OperationCanceledException or IOException => true,
        _ => false
    };

    internal static string ErrorMessage(Exception error) => UiText.Get(ErrorKey(error));

    internal static string ErrorKey(Exception error) => error switch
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
        _ = ScheduleAsync(1500, retry: false, lifetime.Token);
    }

    private async Task ScheduleAsync(int delay, bool retry, CancellationToken token)
    {
        try
        {
            await Task.Delay(delay, token);
            while (switching?.Invoke() == true) await Task.Delay(500, token);
        }
        catch (OperationCanceledException) { return; }
        if (checking || token.IsCancellationRequested || (!retry && !startup.Initial)) return;
        if (retry)
        {
            if (!startup.Pending || reconnect == null) return;
            // If still offline keep a bounded listener for a later reconnect,
            // without repeatedly sending requests during a long disconnection.
            bool online = true;
            try { online = System.Net.NetworkInformation.NetworkInterface.GetIsNetworkAvailable(); }
            catch (System.Net.NetworkInformation.NetworkInformationException) { }
            if (!online)
            {
                try { await Task.Delay(TimeSpan.FromMinutes(30), token); }
                catch (OperationCanceledException) { return; }
                if (token.IsCancellationRequested) return;
                startup.Complete(retry: true, temporary: false);
                StopWaiting();
                return;
            }
        }
        await RunAsync(retry);
    }

    // At most one extra automatic check, even across several network events.
    private void RetryWhenOnline()
    {
        if (!startup.Pending || reconnect != null || lifetime.IsCancellationRequested) return;
        reconnect = new CancellationTokenSource();
        try { System.Net.NetworkInformation.NetworkChange.NetworkAvailabilityChanged += NetworkChanged; }
        catch (System.Net.NetworkInformation.NetworkInformationException) { }
        _ = ScheduleAsync(8000, retry: true, reconnect.Token);
    }

    private void NetworkChanged(object? sender, System.Net.NetworkInformation.NetworkAvailabilityEventArgs e)
    {
        if (e.IsAvailable && !owner.Dispatcher.HasShutdownStarted)
            owner.Dispatcher.InvokeAsync(() => { if (reconnect != null) _ = ScheduleAsync(1200, retry: true, reconnect.Token); });
    }

    private void StopWaiting()
    {
        if (reconnect == null) return;
        reconnect.Cancel();
        reconnect.Dispose();
        reconnect = null;
        System.Net.NetworkInformation.NetworkChange.NetworkAvailabilityChanged -= NetworkChanged;
    }

    public void Check()
    {
        if (lifetime.IsCancellationRequested) return;
        manual = true;
        status(UiText.Get("正在检查 GitHub 更新…"));
        if (!checking) _ = RunAsync(retry: false);
    }

    private async Task RunAsync(bool retry)
    {
        checking = true;
        StopWaiting();
        bool temporary = false;
        var token = lifetime.Token;
        try
        {
            // Proxy discovery may block before the first await. Keep it off the dispatcher.
            var result = await Task.Run(() => FetchAsync(token), token);
            if (token.IsCancellationRequested) return;
            if (result?.Warning != null)
            {
                temporary = result.TemporaryFailure;
                if (manual)
                {
                    status(UiText.Get("仅获取到部分更新信息"));
                    if (MessageBox.Show(owner, UiText.Format("当前版本 {0}，订阅源中可见的最高版本为 {1}。\n", Program.Version, result.Version) +
                        result.Warning + UiText.Get("\n\n是否打开 GitHub 发布页手动查看？"), UiText.Get("检查更新"),
                        MessageBoxButton.YesNo, MessageBoxImage.Information) == MessageBoxResult.Yes) OpenRelease(null);
                }
                return;
            }
            if (manual) status(UiText.Get("检查更新完成"));
            if (result == null || !ReleaseVersion.Parse(Program.Version)!.Value.CanUpgradeTo(result.Number))
            {
                if (manual)
                    MessageBox.Show(owner, result == null ? UiText.Format("GitHub 暂无匹配的 Windows {0} 安装包和校验文件。", UpdateDownload.Arch) :
                        UiText.Format("当前版本 {0}，GitHub 最新发布版本 {1}。没有更高的新版本。", Program.Version, result.Version), UiText.Get("检查更新"));
                return;
            }
            if (!manual && IsIgnored(preferences, result.Version)) return;
            Offer(result);
        }
        catch (Exception ex) when (!token.IsCancellationRequested)
        {
            temporary = MayRetry(ex);
            if (manual)
            {
                status(UiText.Get("检查更新失败"));
                if (MessageBox.Show(owner, ErrorMessage(ex) + UiText.Get("\n\n是否打开 GitHub 发布页手动查看？"), UiText.Get("检查更新失败"),
                    MessageBoxButton.YesNo, MessageBoxImage.Warning) == MessageBoxResult.Yes) OpenRelease(null);
            }
        }
        catch (Exception) when (token.IsCancellationRequested) { }
        finally
        {
            checking = manual = false;
            startup.Complete(retry, temporary);
            if (!token.IsCancellationRequested) RetryWhenOnline();
        }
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
                    MessageBox.Show(owner, UiText.Get("无法保存忽略的版本，请检查桌宠设置目录的写入权限。"), UiText.Get("燕小北更新"));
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
        catch { MessageBox.Show(owner, UiText.Get("无法启动浏览器，请手动访问\n") + link, UiText.Get("燕小北更新")); }
    }

    internal static Window CreateDialog(Release release)
    {
        double width = Math.Min(560, SystemParameters.WorkArea.Width - 32);
        double height = Math.Min(400, SystemParameters.WorkArea.Height - 32);
        var dialog = new Window
        {
            Width = width, Height = height, MinWidth = Math.Min(390, width), MinHeight = Math.Min(285, height),
            Title = UiText.Get("燕小北发现新版本"), Tag = "later", WindowStartupLocation = WindowStartupLocation.CenterOwner,
            Background = Brushes.White, FontFamily = new FontFamily("Microsoft YaHei UI")
        };
        var grid = new Grid { Margin = new Thickness(18), Background = Brushes.White };
        grid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        grid.RowDefinitions.Add(new RowDefinition());
        grid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        grid.Children.Add(new TextBlock
        {
            Text = UiText.Format("当前版本 {0}  →  新版本 {1}\n更新内容", Program.Version, release.Version),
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
        foreach (var (label, action) in new[] { (UiText.Get("立即更新"), "update"), (UiText.Get("打开发布页"), "open"), (UiText.Get("忽略此版本"), "ignore"), (UiText.Get("暂时忽略"), "later") })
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
        StopWaiting();
        lifetime.Cancel();
        lifetime.Dispose();
    }
}
