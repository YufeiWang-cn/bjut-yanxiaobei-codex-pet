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
                ?? throw new InvalidDataException("未找到界面控件 " + name);
        return (T)item;
    }

    internal PetWindow(string root, Desktop desktop)
    {
        dataRoot = root;
        this.desktop = desktop;
        using var xaml = Program.Resource("MainWindow.xaml");
        window = (Window)XamlReader.Load(xaml);
        pet = Control<Image>("PetImage");
        LoadFrames();
        RestoreLayout();
        updates = new Updates(window, root, Status);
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
            desktop.MonitorSession(window, value => { locked = value; PauseIfHidden(); });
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
        if (++ticks == 60) { ticks = 0; UpdateCountdowns(); }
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
        if (ReadJson("ui-settings.json") is JsonElement ui)
        {
            quotaVisible = !ui.TryGetProperty("quotaVisible", out var q) || q.ValueKind != JsonValueKind.False;
            tasksVisible = ui.TryGetProperty("tasksVisible", out var tasks) && tasks.ValueKind == JsonValueKind.True;
        }
        LayoutPanels(false);
    }

    private bool Save(string name, object value)
    {
        string path = Path.Combine(dataRoot, name), temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            File.WriteAllBytes(temp, JsonSerializer.SerializeToUtf8Bytes(value));
            File.Move(temp, path, true);
            return true;
        }
        catch (Exception ex) when (ex is UnauthorizedAccessException or IOException)
        {
            Status("无法保存偏好，请检查目录写入权限");
            try { File.Delete(temp); } catch (Exception err) when (err is IOException or UnauthorizedAccessException) { }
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
        toggle.ToolTip = tasksVisible ? "收起任务活动" : "展开任务活动";
        window.Width = quotaVisible || tasksVisible ? 344 : 128;
        window.Height = tasksVisible ? 344 : 180;
        if (!persist) return;
        Place(window.Left, window.Top, false);
        if (quotaVisible) { window.UpdateLayout(); RefreshQuotaDisplay(); }
        SavePanels();
    }

    private void SavePanels() => preferencesDirty = !Save("ui-settings.json", new { quotaVisible, tasksVisible });

    private void ToggleTasks() { tasksVisible = !tasksVisible; LayoutPanels(true); }
    private void ToggleQuota() { quotaVisible = !quotaVisible; LayoutPanels(true); }
    private void Status(string message) => Control<TextBlock>("StatusText").Text = message;
    private void SendBridge(string command) => bridge.Send(command);
    private void Refresh()
    {
        if (bridge.Offline) { CheckActivityFreshness(true); return; }
        SendBridge("refresh");
        if (panelErrorScope == null) Status("正在刷新…");
    }

    private void OpenCodex(string? id = null)
    {
        try { desktop.Open(id); }
        catch (Exception ex) { MessageBox.Show(window, "无法打开 Codex：" + ex.Message, "燕小北 · 打开 Codex"); }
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
            var item = new MenuItem { Header = title };
            if (clicked != null) item.Click += (_, _) => clicked();
            menu.Items.Add(item);
            return item;
        }
        Add("打开 Codex", () => OpenCodex());
        var quota = Add("", ToggleQuota);
        var tasks = Add("", ToggleTasks);
        var follow = Add("跟随 Codex 启动");
        follow.IsCheckable = true;
        follow.Click += (_, _) =>
        {
            try { desktop.SetFollow(follow.IsChecked); }
            catch (Exception ex) { MessageBox.Show(window, ex.Message, "自启动设置失败"); }
            follow.IsChecked = desktop.IsFollowing;
        };
        menu.Items.Add(new Separator());
        Add("刷新额度与状态", Refresh);
        Add("清除完成 / 错误提醒", () => SendBridge("clear-ready"));
        Add("使用说明", () =>
        {
            try
            {
                using var guide = System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(
                    Path.Combine(Program.Root, "START-HERE.html")) { UseShellExecute = true });
            }
            catch (Exception) { MessageBox.Show(window, "请完整解压并打开 START-HERE.html。", "使用说明"); }
        });
        Add("运行诊断", () => Diagnostics.Show(window, dataRoot));
        Add("检查更新", updates.Check);
        menu.Items.Add(new Separator());
        Add("关闭桌宠", window.Close);
        menu.Opened += (_, _) =>
        {
            quota.Header = quotaVisible ? "隐藏额度气泡" : "显示额度气泡";
            tasks.Header = tasksVisible ? "隐藏任务队列" : "显示任务队列";
            follow.IsChecked = desktop.IsFollowing;
            follow.ToolTip = desktop.IsLegacyFollow
                ? "沿用旧版跟随，关闭后等待 3 秒再开启可改为 EXE。" : null;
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
        Play(baseState);
        SavePosition();
    }

    public void Dispose()
    {
        if (disposed) return;
        disposed = true;
        lifecycle.Stop();
        animation.Stop();
        updates.Dispose();
        bridge.Dispose();
    }
}
