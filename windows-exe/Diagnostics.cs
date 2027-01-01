using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Markup;

namespace YanXiaoBei;

internal static class Diagnostics
{
    internal sealed record Row(string Label, string Advice, bool Warning = false)
    {
        // Resolve labels at render/copy time so a language change never repeats a scan.
        private readonly Func<string>? format;
        internal Row(string label, Func<string> format, bool warning = false) : this(label, "", warning) => this.format = format;
        public string Name => UiText.Get(Label);
        public string Message => format?.Invoke() ?? UiText.Get(Advice);
        public string Color => Warning ? "#FFCF79" : "#82E4D2";
    }

    internal static string Report(IEnumerable<Row> rows) =>
        string.Join(Environment.NewLine, rows.Select(row => row.Name + "  " + row.Message));

    private static JsonElement Field(JsonElement parent, string key) =>
        parent.ValueKind == JsonValueKind.Object && parent.TryGetProperty(key, out var item) ? item : default;

    private static bool Recent(JsonElement obj, long now, int limit)
    {
        var time = Field(obj, "fetchedAt");
        return time.ValueKind == JsonValueKind.Number && time.TryGetInt64(out long stamp) &&
            stamp >= now - limit && stamp <= now + 5;
    }

    // Only fixed labels and advice can leave this method. Do not copy raw data,
    // paths, server error messages, task identifiers or user information.
    internal static Row[] Bridge(JsonElement state, long now, bool unreadable = false)
    {
        var pet = Field(state, "pet");
        var quota = Field(state, "quota");
        var scope = Field(Field(state, "error"), "scope");
        bool IsError(string key) => scope.ValueKind == JsonValueKind.String && scope.ValueEquals(key);
        bool connected = Field(pet, "bridgeConnected").ValueKind == JsonValueKind.True && !IsError("bridge");
        if (unreadable || !Recent(pet, now, 15))
        {
            string message = unreadable ? "状态文件读取失败。请重新检测，仍失败时重启桌宠。" :
                pet.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined ? "等待首次心跳。请先启动桌宠，稍后再检测。" :
                "心跳已过期或时间异常。请检查系统时间并重启桌宠。";
            return [
                new("数据桥", message, true),
                new("任务信号", "等待数据桥恢复后重新检测。", true),
                new("额度数据", "等待数据桥恢复后重新检测。", true)
            ];
        }
        var signals = new List<string>();
        var diagnostics = Field(Field(state, "diagnostics"), "sources");
        foreach (var (key, label) in new[] { ("appServer", "服务"), ("session", "会话"), ("desktopLog", "日志") })
        {
            var flag = Field(Field(diagnostics, key), "available");
            if (flag.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined) flag = Field(Field(pet, "sources"), key);
            if (flag.ValueKind == JsonValueKind.True) signals.Add(label);
        }
        Row activity = IsError("activity") ? new("任务信号", "活动记录读取失败。请检查当前用户对 Codex 数据的读取权限。", true) :
            IsError("threads") ? new("任务信号", "服务未能返回会话列表。请在 Codex 中打开任务后重新检测。", true) :
            signals.Count == 0 ? new("任务信号", "尚未检测到信号。请在 Codex 中发起任务后重新检测。", true) :
            new("任务信号", () => UiText.Get("可用来源 · ") + string.Join(UiText.Get("、"), signals.Select(UiText.Get)));
        bool HasUsage(string key)
        {
            var usage = Field(Field(quota, key), "usedPercent");
            return usage.ValueKind == JsonValueKind.Number && usage.TryGetDouble(out double value) && value is >= 0 and <= 100;
        }
        var fetched = Field(quota, "fetchedAt");
        long age = fetched.ValueKind == JsonValueKind.Number && fetched.TryGetInt64(out long stamp) ? Math.Max(0, now - stamp) : 0;
        Row usage = IsError("quota") ? new("额度数据", "读取失败。请确认 Codex 已登录，再刷新额度。", true) :
            !HasUsage("primary") && !HasUsage("secondary") ? new("额度数据", "尚未收到额度。请确认 Codex 已登录，再刷新额度。", true) :
            !Recent(quota, now, 150) ? new("额度数据", "数据已过期。请在桌宠菜单中刷新额度。", true) :
            new("额度数据", () => UiText.Format("已收到近期额度数据，距今 {0} 秒。", age));
        return [
            connected ? new("数据桥", "心跳正常，已连接 Codex 服务。") :
                new("数据桥", "心跳正常，Codex 服务未连接。请打开 Codex 或选择“重新连接数据服务”。", true),
            activity, usage
        ];
    }

    internal static Row[] ReadBridge(string root)
    {
        long now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        try
        {
            var path = Path.Combine(root, "bridge-state.json");
            if (!File.Exists(path)) return Bridge(default, now);
            using var stream = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            if (stream.Length > 4 * 1024 * 1024) return Bridge(default, now, true);
            using var json = JsonDocument.Parse(stream);
            return Bridge(json.RootElement, now);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        {
            return Bridge(default, now, true);
        }
    }

    private static async Task<Row> NodeAsync(CancellationToken token)
    {
        try
        {
            var info = new ProcessStartInfo(Program.NodeExe, "--version")
            {
                UseShellExecute = false, CreateNoWindow = true,
                RedirectStandardOutput = true, RedirectStandardError = true
            };
            info.Environment.Remove("NODE_OPTIONS");
            info.Environment.Remove("NODE_PATH");
            using var process = Process.Start(info) ?? throw new IOException();
            using var deadline = CancellationTokenSource.CreateLinkedTokenSource(token);
            deadline.CancelAfter(3000);
            try
            {
                var response = process.StandardOutput.ReadToEndAsync(deadline.Token);
                _ = process.StandardError.ReadToEndAsync(deadline.Token);
                await process.WaitForExitAsync(deadline.Token).ConfigureAwait(false);
                var value = (await response.ConfigureAwait(false)).Trim();
                if (process.ExitCode == 0 && value.StartsWith('v') &&
                    ReleaseVersion.Parse(value[1..]) is { Major: >= 22, Stable: true })
                    return new("Node.js", () => value + UiText.Get(" · 内置运行环境"));
            }
            catch (OperationCanceledException)
            {
                if (!process.HasExited) process.Kill();
                token.ThrowIfCancellationRequested();
                return new("Node.js", "内置运行环境响应超时。请重新检测。", true);
            }
        }
        catch (Exception) when (!token.IsCancellationRequested) { }
        return new("Node.js", "内置运行环境不可用。请重新解压完整的 Windows EXE 包。", true);
    }

    private static Row CheckDesktop(string dataRoot)
    {
        try
        {
            using var desktop = new Desktop(dataRoot);
            return desktop.IsRunning() ? new("Codex 桌面端", "正在运行。") :
                new("Codex 桌面端", "未检测到。请在当前 Windows 用户下启动 Codex。", true);
        }
        catch { return new("Codex 桌面端", "无法检查进程。请确认桌宠和 Codex 使用相同权限。", true); }
    }

    private static void ProbeWrite(string folder)
    {
        string path = Path.Combine(folder, ".yanxiaobei-" + Guid.NewGuid().ToString("N") + ".tmp");
        using var stream = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None, 4096, FileOptions.DeleteOnClose);
    }

    internal static Row CheckEnvironment(string dataRoot, string runtime)
    {
        foreach (string file in new[] { "quota-bridge.js", "activity-state.js", "platform-paths.js" })
            if (!File.Exists(Path.Combine(runtime, file)))
                return new("更新环境", "运行文件缺失。请重新下载并完整解压 Windows EXE 包。", true);
        try { ProbeWrite(Path.GetTempPath()); }
        catch { return new("更新环境", "临时目录不可写。请检查临时目录权限和磁盘空间。", true); }
        try { ProbeWrite(dataRoot); }
        catch { return new("更新环境", "设置目录不可写。请检查目录权限和磁盘空间。", true); }
        return new("更新环境", "设置和临时目录可写。可前往发布页下载新版。");
    }

    private static async Task<Row> GitHubAsync(CancellationToken token)
    {
        try
        {
            var latest = await Updates.FetchAsync(token).ConfigureAwait(false);
            if (latest?.Warning != null) return new("GitHub", () => UiText.Get("订阅源可用。") + latest.Warning, true);
            return latest == null ? new("GitHub", "可以读取发布列表，暂无匹配的版本。") :
                new("GitHub", "可以读取项目发布列表。");
        }
        catch (Exception ex) when (!token.IsCancellationRequested)
        {
            return new("GitHub", Updates.ErrorKey(ex), true);
        }
    }

    internal static Row Installation(string folder)
    {
        try
        {
            string home = Path.TrimEndingDirectorySeparator(folder);
            if (!Setup.InstallIdentity.Regular(Path.Combine(home, Setup.InstallIdentity.Marker)))
                return new("运行方式", "便携版 · 更新当前解压副本");
            using var key = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(Setup.InstallIdentity.Key);
            string location = Setup.InstallIdentity.Location(key);
            if (Setup.InstallIdentity.Same(location, home))
            {
                Setup.InstallIdentity.Verify(home, location, key,
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "BJUT-YanXiaoBei"));
                return new("运行方式", "安装版 · 安装位置登记一致");
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or System.Security.SecurityException) { }
        return new("运行方式", "安装标记与登记不符，请从实际安装目录启动或运行 Setup 修复。", true);
    }

    internal static Row Follow(bool enabled, bool other) => new("跟随启动",
        !enabled ? "已关闭" : other ? "已开启 · 由其他副本跟随" : "已开启 · 当前副本");

    private static async Task ScanAsync(string dataRoot, Desktop desktop, Action<Row> append, CancellationToken token)
    {
        append(new("燕小北版本", "Windows · v" + Program.Version));
        // No network access is needed for local rows. Both probes
        // run off the dispatcher, with independent deadlines and cancellation.
        var online = Task.Run(() => GitHubAsync(token), token);
        var node = Task.Run(() => NodeAsync(token), token);
        append(await Task.Run(() => Installation(Program.Root), token));
        append(desktop.SwitchingFollow ? new("跟随启动", "正在切换副本") :
            Follow(desktop.IsFollowing, desktop.IsOtherFollow));
        append(await node);
        append(await Task.Run(() => CheckDesktop(dataRoot), token));
        foreach (var row in await Task.Run(() => ReadBridge(dataRoot), token)) append(row);
        append(await Task.Run(() => CheckEnvironment(dataRoot, Program.RuntimeRoot), token));
        append(await online);
    }

    internal static Window CreateWindow()
    {
        var dialog = (Window)XamlReader.Parse("""
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        Title="燕小北 · 运行诊断" Width="600" Height="553" MinWidth="420" MinHeight="330"
        WindowStartupLocation="CenterScreen" Background="#142435" Foreground="#F7F9FC"
        FontFamily="Microsoft YaHei UI" FontSize="13" UseLayoutRounding="True">
  <Window.Resources>
    <Style TargetType="Button">
      <Setter Property="Padding" Value="14,8"/>
      <Setter Property="Margin" Value="8,0,0,0"/>
      <Setter Property="Foreground" Value="#F7F9FC"/>
      <Setter Property="Background" Value="#324557"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border CornerRadius="7" Background="{TemplateBinding Background}" Padding="{TemplateBinding Padding}">
              <ContentPresenter HorizontalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True"><Setter Property="Opacity" Value=".83"/></Trigger>
              <Trigger Property="IsEnabled" Value="False"><Setter Property="Opacity" Value=".46"/></Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
  </Window.Resources>
  <DockPanel Margin="22">
    <StackPanel DockPanel.Dock="Top">
      <TextBlock Text="运行诊断" FontWeight="SemiBold" FontSize="19"/>
      <TextBlock Margin="0,6,0,16" Foreground="#BBC9D8" TextWrapping="Wrap"
                 Text="检测时会查询 GitHub 公开发布列表。诊断结果仅在本机显示，复制后可自行分享。"/>
    </StackPanel>
    <StackPanel DockPanel.Dock="Bottom">
      <TextBlock Name="Status" Margin="0,14" Foreground="#BBC9D8" TextWrapping="Wrap"/>
      <WrapPanel HorizontalAlignment="Right">
        <Button Name="Repeat" Content="重新检测"/>
        <Button Name="Copy" Content="复制诊断报告" Background="#275C67" Foreground="#B4F7EA"/>
        <Button Name="Dismiss" Content="关闭" IsCancel="True"/>
      </WrapPanel>
    </StackPanel>
    <Border Background="#1B3045" CornerRadius="11" Padding="12,4">
      <ScrollViewer VerticalScrollBarVisibility="Auto" HorizontalScrollBarVisibility="Disabled">
        <ItemsControl Name="Rows">
          <ItemsControl.ItemTemplate>
            <DataTemplate>
              <Grid Margin="3,11">
                <Grid.ColumnDefinitions><ColumnDefinition Width="108"/><ColumnDefinition Width="*"/></Grid.ColumnDefinitions>
                <TextBlock Text="{Binding Name}" TextWrapping="Wrap" FontWeight="SemiBold" Foreground="#F7F9FC"/>
                <TextBlock Grid.Column="1" Text="{Binding Message}" TextWrapping="Wrap" Foreground="{Binding Color}"/>
              </Grid>
            </DataTemplate>
          </ItemsControl.ItemTemplate>
        </ItemsControl>
      </ScrollViewer>
    </Border>
  </DockPanel>
</Window>
""");
        var language = new ViewLanguage(dialog);
        dialog.Tag = language;
        if (UiText.English) language.Apply();
        return dialog;
    }

    internal static void RefreshLanguage(Window window)
    {
        foreach (Window dialog in window.OwnedWindows)
        {
            if (dialog.Tag is not ViewLanguage language) continue;
            language.Apply();
            var status = (TextBlock)dialog.FindName("Status");
            if (status.Tag is string key) status.Text = UiText.Get(key);
            ((ItemsControl)dialog.FindName("Rows")).Items.Refresh();
        }
    }

    public static void Show(Window window, string dataRoot, Desktop desktop)
    {
        foreach (Window open in window.OwnedWindows)
            if (open.Tag is ViewLanguage) { open.Activate(); return; }
        var dialog = CreateWindow();
        dialog.Owner = window;
        var status = (TextBlock)dialog.FindName("Status");
        void SetStatus(string key) { status.Tag = key; status.Text = UiText.Get(key); }
        var copy = (Button)dialog.FindName("Copy");
        var repeat = (Button)dialog.FindName("Repeat");
        var dismiss = (Button)dialog.FindName("Dismiss");
        var rows = ((ItemsControl)dialog.FindName("Rows")).Items;
        var lifetime = new CancellationTokenSource();
        var token = lifetime.Token;
        async void Scan(object? sender, EventArgs e)
        {
            if (!repeat.IsEnabled || token.IsCancellationRequested) return;
            repeat.IsEnabled = copy.IsEnabled = false;
            rows.Clear();
            SetStatus("正在检测本机环境和 GitHub…");
            try
            {
                await ScanAsync(dataRoot, desktop, row => { if (!token.IsCancellationRequested) rows.Add(row); }, token);
                if (token.IsCancellationRequested) return;
                SetStatus("检测完成。报告仅包含上方结果。");
                copy.IsEnabled = true;
            }
            catch (Exception) { if (!token.IsCancellationRequested) SetStatus("检测未完成，请重新检测。"); }
            finally { if (!token.IsCancellationRequested) repeat.IsEnabled = true; }
        }
        copy.Click += (_, _) =>
        {
            try
            {
                Clipboard.SetText(Report(rows.Cast<Row>()));
                SetStatus("已复制诊断报告。");
            }
            catch { SetStatus("剪贴板被占用，请稍后重新复制。"); }
        };
        copy.IsEnabled = false;
        repeat.Click += Scan;
        dismiss.Click += (_, _) => dialog.Close();
        dialog.Closed += (_, _) => { lifetime.Cancel(); lifetime.Dispose(); };
        dialog.ContentRendered += Scan;
        dialog.Show();
    }
}
