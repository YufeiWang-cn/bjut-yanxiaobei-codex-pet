using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Threading;

namespace YanXiaoBei;

internal sealed partial class PetWindow : IDisposable
{
    private readonly Window window;
    private readonly string dataRoot;
    private readonly Desktop desktop;
    private readonly Updates updates;
    private readonly Bridge bridge;
    private readonly DispatcherTimer lifecycle = new(DispatcherPriority.Background) { Interval = TimeSpan.FromMilliseconds(500) };
    private readonly Dictionary<string, FrameworkElement> controls = new();
    private UIElement? dragSource;
    private Point dragOrigin, windowOrigin;
    private bool quotaVisible = true, tasksVisible, disposed, preferencesDirty;
    private int missing, ticks;
    private (double Left, double Top)? savedPosition;

    private T Control<T>(string name) where T : FrameworkElement
    {
        if (!controls.TryGetValue(name, out var item))
            controls[name] = item = window.FindName(name) as FrameworkElement
                ?? throw new InvalidDataException(UiText.Get("未找到界面控件 ") + name);
        return (T)item;
    }

    internal PetWindow(string root, Desktop desktop)
    {
        dataRoot = root;
        this.desktop = desktop;
        using var xaml = Program.Resource("MainWindow.xaml");
        window = (Window)XamlReader.Load(xaml);
        language = new ViewLanguage(window);
        pet = Control<Image>("PetImage");
        LoadFrames();
        RestoreLayout();
        updates = new Updates(window, root, Status, () => desktop.SwitchingFollow);
        bridge = new Bridge(root, window.Dispatcher, state => ApplyBridgeState(state), CheckActivityFreshness);
        BindActions();
        window.Loaded += (_, _) => Place(window.Left, window.Top, false);
        window.IsVisibleChanged += (_, _) => PauseIfHidden();
        window.StateChanged += (_, _) => PauseIfHidden();
        window.Closed += (_, _) =>
        {
            SavePosition();
            if (preferencesDirty) SavePanels();
            Dispose();
        };
        lifecycle.Tick += OnTick;
    }

    internal void Run(Action ready, bool checkForUpdates = true)
    {
        var cached = ReadJson("bridge-state.json");
        if (cached.HasValue) ApplyBridgeState(cached.Value, allowActivity: false);
        window.ContentRendered += OnRendered;
        void OnRendered(object? sender, EventArgs e)
        {
            window.ContentRendered -= OnRendered;
            RefreshQuotaDisplay();
            ready();
            desktop.MonitorSession(window, SessionChanged);
            displaySource = HwndSource.FromHwnd(new WindowInteropHelper(window).Handle);
            displaySource?.AddHook(DisplayMessage);
            if (checkForUpdates) updates.Start();
        }
        bridge.Start();
        lifecycle.Start();
        window.ShowDialog();
    }

    private void OnTick(object? sender, EventArgs e)
    {
        try
        {
            if (!locked && animation.IsEnabled) desktop.IsForeground();
            missing = desktop.IsRunning() ? 0 : missing + 1;
        }
        catch (Exception ex) when (ex is System.ComponentModel.Win32Exception or InvalidOperationException)
        {
            // A process can disappear between enumeration and validation.
            missing = 0;
        }
        if (missing >= 2) { window.Close(); return; }
        CheckActivityFreshness(bridge.Offline);
        if (++ticks == 20) { ticks = 0; UpdateCountdowns(); }
    }

    private JsonElement? ReadJson(string name)
    {
        try
        {
            string file = Path.Combine(dataRoot, name);
            if (File.Exists(file) && new FileInfo(file).Length <= 4 * 1024 * 1024)
            {
                JsonElement value = JsonSerializer.Deserialize<JsonElement>(File.ReadAllText(file));
                if (value.ValueKind == JsonValueKind.Object) return value;
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException) { }
        return null;
    }

    private void RestoreLayout()
    {
        var area = SystemParameters.WorkArea;
        window.Left = area.Right - window.Width - 18;
        window.Top = area.Bottom - window.Height - 36;
        if (ReadJson("badge-position.json") is JsonElement pos &&
            pos.TryGetProperty("left", out var x) && x.ValueKind == JsonValueKind.Number &&
            pos.TryGetProperty("top", out var y) && y.ValueKind == JsonValueKind.Number &&
            x.TryGetDouble(out var left) && y.TryGetDouble(out var top) && Math.Abs(left) < 1e6 && Math.Abs(top) < 1e6)
        {
            window.Left = left;
            window.Top = top;
            savedPosition = (left, top);
        }
        UiText.English = false;
        if (ReadJson("ui-settings.json") is JsonElement ui)
        {
            UiText.English = PanelString(ui, "language") == "en";
            quotaVisible = !ui.TryGetProperty("quotaVisible", out var q) || q.ValueKind != JsonValueKind.False;
            tasksVisible = ui.TryGetProperty("tasksVisible", out var tasks) && tasks.ValueKind == JsonValueKind.True;
            hideTaskTitles = PanelField(ui, "hideTaskTitles").ValueKind == JsonValueKind.True;
            notifyCompletion = PanelField(ui, "notifyCompletion").ValueKind == JsonValueKind.True;
            scalePercent = PanelNumber(ui, "scalePercent") switch { 80 => 80, 120 => 120, _ => 100 };
        }
        language.Apply();
        LayoutPanels(false);
    }

    private bool Save(string name, object value)
    {
        try
        {
            Preferences.Save(Path.Combine(dataRoot, name), value);
            return true;
        }
        catch (Exception ex) when (ex is UnauthorizedAccessException or IOException)
        {
            Status(UiText.Get("无法保存偏好，请检查目录写入权限"));
            return false;
        }
    }

    private void SavePosition()
    {
        double left = Math.Round(window.Left, 1), top = Math.Round(window.Top, 1);
        if (double.IsFinite(left) && double.IsFinite(top) && savedPosition != (left, top) &&
            Save("badge-position.json", new { left, top })) savedPosition = (left, top);
    }

    private void LayoutPanels(bool persist)
    {
        Control<Border>("QuotaBubble").Visibility = quotaVisible ? Visibility.Visible : Visibility.Collapsed;
        Control<Border>("TaskTray").Visibility = tasksVisible ? Visibility.Visible : Visibility.Collapsed;
        var toggle = Control<Button>("TaskToggleButton");
        toggle.Content = tasksVisible ? "▴" : "▾";
        toggle.ToolTip = tasksVisible ? UiText.Get("收起任务活动") : UiText.Get("展开任务活动");
        double scale = scalePercent / 100d;
        Control<Grid>("RootSurface").LayoutTransform = scalePercent == 100
            ? Transform.Identity : new ScaleTransform(scale, scale);
        SizeForDisplay(scale);
        if (!persist) return;
        Place(window.Left, window.Top, false);
        if (quotaVisible) { window.UpdateLayout(); RefreshQuotaDisplay(); }
        SavePanels();
    }

    private void SavePanels() => preferencesDirty = !Save("ui-settings.json",
        new { language = UiText.Language, quotaVisible, tasksVisible, hideTaskTitles, notifyCompletion, scalePercent });

    private void ToggleTasks() { tasksVisible = !tasksVisible; LayoutPanels(true); }
    private void ToggleQuota() { quotaVisible = !quotaVisible; LayoutPanels(true); }
    private void Status(string message)
    {
        transientUntil = Environment.TickCount64 + 8000;
        Control<TextBlock>("StatusText").Text = message;
    }
    private void SendBridge(string command) => bridge.Send(command);
    private void Refresh()
    {
        if (bridge.Offline) { CheckActivityFreshness(true); return; }
        SendBridge("refresh");
        if (panelErrorScope == null) Status(UiText.Get("正在刷新…"));
    }

    private void OpenCodex(string? id = null)
    {
        try { desktop.Open(id); }
        catch (Exception ex) { MessageBox.Show(window, UiText.Get("无法打开 Codex：") + ex.Message, UiText.Get("燕小北 · 打开 Codex")); }
    }

    private void BindActions()
    {
        Control<Button>("RefreshButton").Click += (_, _) => Refresh();
        Control<Button>("ClearReadyButton").Click += (_, _) => SendBridge("clear-ready");
        Control<Button>("CloseButton").Click += (_, _) => ToggleQuota();
        Control<Button>("TaskToggleButton").Click += (_, _) => ToggleTasks();
        Control<Button>("TaskTrayCollapseButton").Click += (_, _) => ToggleTasks();
        var menu = new ContextMenu { FontFamily = new FontFamily("Microsoft YaHei UI"), FontSize = 12, MinWidth = 185 };
        MenuItem Add(string title, Action? clicked = null)
        {
            var item = language.Command(title);
            if (clicked != null) item.Click += (_, _) => clicked();
            menu.Items.Add(item);
            return item;
        }
        Add("打开 Codex", () => OpenCodex());
        var quota = Add("", ToggleQuota);
        var tasks = Add("", ToggleTasks);
        var follow = Add("跟随 Codex 启动");
        follow.IsCheckable = true;
        var switchFollow = Add("切换到当前副本跟随");
        switchFollow.Visibility = Visibility.Collapsed;
        follow.Click += (_, _) =>
        {
            try { desktop.SetFollow(follow.IsChecked); }
            catch (Exception ex) { MessageBox.Show(window, ex.Message, UiText.Get("自启动设置失败")); }
            follow.IsChecked = desktop.IsFollowing;
        };
        menu.Items.Add(new Separator());
        Add("刷新额度与状态", Refresh);
        Add("重新连接数据服务", () =>
        {
            if (bridge.Offline) { CheckActivityFreshness(true); return; }
            SendBridge("reconnect");
            if (panelErrorScope == null) Status(UiText.Get("正在重新连接数据服务…"));
        });
        Add("清除完成 / 错误提醒", () => SendBridge("clear-ready"));
        AddDisplayOptions(Add("显示与提醒"));
        AddLanguage(Add("语言 / Language"));
        Add("使用说明", () =>
        {
            try
            {
                using var guide = System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(
                    Path.Combine(Program.Root, "START-HERE.html")) { UseShellExecute = true });
            }
            catch (Exception) { MessageBox.Show(window, UiText.Get("请完整解压并打开 START-HERE.html。"), UiText.Get("使用说明")); }
        });
        Add("运行诊断", () => Diagnostics.Show(window, dataRoot, desktop));
        var checkUpdate = Add("检查更新", updates.Check);
        BindFollowSwitch(follow, switchFollow, checkUpdate, menu);
        menu.Items.Add(new Separator());
        Add("关闭桌宠", window.Close);
        menu.Opened += (_, _) =>
        {
            quota.Header = quotaVisible ? UiText.Get("隐藏额度气泡") : UiText.Get("显示额度气泡");
            tasks.Header = tasksVisible ? UiText.Get("隐藏任务队列") : UiText.Get("显示任务队列");
        };
        window.ContextMenu = menu;
        foreach (var surface in new UIElement[] { pet, Control<Grid>("HeaderDragArea") })
        {
            surface.MouseLeftButtonDown += StartDrag;
            surface.MouseMove += MoveDrag;
            surface.MouseLeftButtonUp += (_, e) => { if (dragSource != null) { EndDrag(); e.Handled = true; } };
            surface.LostMouseCapture += (sender, _) => { if (sender == dragSource) EndDrag(); };
        }
    }

    private void BindFollowSwitch(MenuItem follow, MenuItem change, MenuItem update, ContextMenu menu)
    {
        CancellationTokenSource? active = null;
        string? target = null;
        bool closeRequested = false;
        void Sync()
        {
            follow.IsEnabled = update.IsEnabled = active == null;
            change.IsEnabled = active == null && !updates.IsChecking;
            change.Header = active == null ? UiText.Get("切换到当前副本跟随") : UiText.Get("正在切换跟随入口…");
            if (active != null) return;
            follow.IsChecked = desktop.IsFollowing;
            target = null;
            try
            {
                target = desktop.OtherFollowTarget();
                follow.ToolTip = target != null ? UiText.Get("当前跟随入口\n") + target : null;
            }
            catch (Exception) { follow.ToolTip = UiText.Get("无法读取跟随入口，请运行诊断。"); }
            change.Visibility = target == null ? Visibility.Collapsed : Visibility.Visible;
            change.ToolTip = updates.IsChecking ? UiText.Get("请在检查更新结束后重试。") : UiText.Get("切换后将跟随启动\n") + Environment.ProcessPath;
        }
        menu.Opened += (_, _) => Sync();
        window.Closing += (_, e) =>
        {
            if (active == null) return;
            e.Cancel = closeRequested = true;
            active.Cancel();
        };
        change.Click += async (_, _) =>
        {
            if (target == null || active != null || updates.IsChecking) return;
            using var cancel = new CancellationTokenSource();
            active = cancel;
            Sync();
            Status(UiText.Get("正在切换跟随入口…"));
            try
            {
                await desktop.SwitchFollowAsync(target, cancel.Token);
                Status(UiText.Get("已切换到当前副本跟随"));
            }
            catch (OperationCanceledException) when (closeRequested) { }
            catch (Exception ex)
            {
                Status(UiText.Get("切换跟随入口失败"));
                if (!closeRequested) MessageBox.Show(window, ex.Message, UiText.Get("燕小北 · 切换跟随入口"));
            }
            finally
            {
                active = null;
                if (closeRequested) window.Close();
                else if (menu.IsOpen) Sync();
            }
        };
    }

    [StructLayout(LayoutKind.Sequential)] private struct Pixel { internal int X, Y; }
    [StructLayout(LayoutKind.Sequential)] private struct Bounds { internal int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)] private struct Monitor { internal int Size; internal Bounds Area, Work; internal uint Flags; }
    [DllImport("user32.dll")] private static extern bool GetCursorPos(out Pixel point);
    [DllImport("user32.dll")] private static extern nint MonitorFromPoint(Pixel point, uint flags);
    [DllImport("user32.dll")] private static extern nint MonitorFromWindow(nint hwnd, uint flags);
    [DllImport("user32.dll", EntryPoint = "GetMonitorInfoW")] private static extern bool GetMonitorInfo(nint monitor, ref Monitor info);

    private Matrix ScreenTransform => PresentationSource.FromVisual(window)?.CompositionTarget?.TransformFromDevice ?? Matrix.Identity;

    private void Place(double x, double y, bool cursor)
    {
        nint screen = cursor && GetCursorPos(out var point) ? MonitorFromPoint(point, 2)
            : MonitorFromWindow(new WindowInteropHelper(window).Handle, 2);
        var info = new Monitor { Size = Marshal.SizeOf<Monitor>() };
        var area = SystemParameters.WorkArea;
        if (screen != 0 && GetMonitorInfo(screen, ref info))
        {
            Matrix transform = ScreenTransform;
            area = new Rect(transform.Transform(new Point(info.Work.Left, info.Work.Top)),
                transform.Transform(new Point(info.Work.Right, info.Work.Bottom)));
        }
        window.Left = Math.Round(Math.Clamp(x, area.Left + 4, Math.Max(area.Left + 4, area.Right - window.Width - 4)));
        window.Top = Math.Round(Math.Clamp(y, area.Top + 4, Math.Max(area.Top + 4, area.Bottom - window.Height - 4)));
    }

    private void StartDrag(object sender, MouseButtonEventArgs e)
    {
        for (var node = e.OriginalSource as DependencyObject; node != null && node != sender;
             node = node is Visual ? VisualTreeHelper.GetParent(node) : LogicalTreeHelper.GetParent(node))
            if (node is Button) return;
        if (sender == pet && e.ClickCount == 2) { OpenCodex(); e.Handled = true; return; }
        if (!GetCursorPos(out var p) || sender is not UIElement source || !source.CaptureMouse()) return;
        dragSource = source;
        dragOrigin = ScreenTransform.Transform(new Point(p.X, p.Y));
        windowOrigin = new Point(window.Left, window.Top);
        e.Handled = true;
    }

    private void MoveDrag(object sender, MouseEventArgs e)
    {
        if (dragSource == null || !GetCursorPos(out var p)) return;
        if (e.LeftButton != MouseButtonState.Pressed) { EndDrag(); return; }
        var delta = ScreenTransform.Transform(new Point(p.X, p.Y)) - dragOrigin;
        Place(windowOrigin.X + delta.X, windowOrigin.Y + delta.Y, true);
        Play(DragAnimation(delta, baseState));
        e.Handled = true;
    }

    private static string DragAnimation(Vector delta, string fallback) =>
        Math.Abs(delta.X) >= 8 && Math.Abs(delta.X) >= Math.Abs(delta.Y) * 0.8
            ? (delta.X > 0 ? "running-right" : "running-left") : fallback;

    private void EndDrag()
    {
        var capture = dragSource;
        dragSource = null;
        capture?.ReleaseMouseCapture();
        if (!disposed && (pendingDisplayPosition || displayTimer.IsEnabled))
            RepositionAfterDisplayChange();
        Play(baseState);
        SavePosition();
    }

    public void Dispose()
    {
        if (disposed) return;
        disposed = true;
        if (displaySource is { IsDisposed: false }) displaySource.RemoveHook(DisplayMessage);
        displayTimer.Stop();
        notification?.Dispose();
        lifecycle.Stop();
        animation.Stop();
        updates.Dispose();
        bridge.Dispose();
    }
}
