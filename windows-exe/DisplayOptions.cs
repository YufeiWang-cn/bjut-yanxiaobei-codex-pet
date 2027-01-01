using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Threading;

namespace YanXiaoBei;

internal sealed partial class PetWindow
{
    private HwndSource? displaySource;
    private readonly DispatcherTimer displayTimer = new(DispatcherPriority.Background)
        { Interval = TimeSpan.FromMilliseconds(350) };
    private int scalePercent = 100;
    private bool notifyCompletion, refreshAfterResume, pendingDisplayPosition;
    private CompletionNotice? notification;

    private void SizeForDisplay(double scale)
    {
        // WPF reports the HWND's actual size in DIPs after pixel rounding.
        // Round once in device pixels, including at 125% and 150% display DPI.
        var dpi = System.Windows.Media.VisualTreeHelper.GetDpi(window);
        window.Width = Math.Ceiling((quotaVisible || tasksVisible ? 344 : 128) * scale * dpi.DpiScaleX) / dpi.DpiScaleX;
        window.Height = Math.Ceiling((tasksVisible ? 344 : 180) * scale * dpi.DpiScaleY) / dpi.DpiScaleY;
    }

    private void AddDisplayOptions(MenuItem group)
    {
        MenuItem Toggle(string label, bool initial, Action<bool> change)
        {
            var item = language.Command(label);
            item.IsCheckable = true;
            item.IsChecked = initial;
            item.Click += (_, _) => { change(item.IsChecked); SavePanels(); };
            group.Items.Add(item);
            return item;
        }
        Toggle("隐藏任务标题", hideTaskTitles, MaskTitles);
        Toggle("系统完成通知", notifyCompletion, enabled =>
        {
            notifyCompletion = enabled;
            onCompletion = enabled ? Notify : null;
            if (!enabled) notification?.Dispose();
        });
        if (notifyCompletion) onCompletion = Notify;
        var zoom = language.Command("桌宠缩放");
        group.Items.Add(zoom);
        foreach (int value in new[] { 80, 100, 120 })
        {
            var choice = new MenuItem { Header = $"{value}%", IsCheckable = true, IsChecked = value == scalePercent };
            choice.Click += (_, _) =>
            {
                foreach (MenuItem item in zoom.Items) item.IsChecked = item == choice;
                if (scalePercent == value) return;
                scalePercent = value;
                LayoutPanels(true);
                SavePosition();
            };
            zoom.Items.Add(choice);
        }
        displayTimer.Tick += (_, _) =>
        {
            displayTimer.Stop();
            if (disposed || locked) return;
            SizeForDisplay(scalePercent / 100d);
            RepositionAfterDisplayChange();
            if (refreshAfterResume)
            {
                refreshAfterResume = false;
                UpdateCountdowns();
                CheckActivityFreshness(bridge.Offline);
                if (!bridge.Offline) SendBridge("refresh");
            }
        };
    }

    private void RepositionAfterDisplayChange()
    {
        // A monitor can disappear while the mouse is captured. Defer the move
        // until release, even if no more mouse or display messages arrive.
        pendingDisplayPosition = dragSource != null;
        if (!pendingDisplayPosition) Place(window.Left, window.Top, false);
    }

    private void Notify(int ready, int failed)
    {
        if (locked || disposed || !notifyCompletion || displaySource == null) return;
        notification ??= new CompletionNotice(displaySource.Handle);
        notification.Show(ready, failed);
    }

    private void SessionChanged(bool value)
    {
        locked = value;
        PauseIfHidden();
        lifecycle.Interval = TimeSpan.FromMilliseconds(locked ? 2000 : 500);
        if (locked) notification?.Dispose();
        else ScheduleDisplayCheck(true);
    }

    private void ScheduleDisplayCheck(bool refresh)
    {
        if (disposed) return;
        refreshAfterResume |= refresh;
        displayTimer.Stop();
        displayTimer.Start();
    }

    private nint DisplayMessage(nint hwnd, int message, nint wParam, nint lParam, ref bool handled)
    {
        // Defer until WPF has applied the new DPI/work area. Coalesce dock and wake events.
        if (message is 0x007e or 0x02e0 || (message == 0x001a && wParam == 0x002f))
            ScheduleDisplayCheck(false);
        else if (message == 0x0218 && wParam is 7 or 18)
            ScheduleDisplayCheck(true);
        return 0;
    }
}

// An opt-in shell notification, never containing titles, paths or task IDs.
// The temporary icon is removed even if Focus Assist suppresses the balloon.
internal sealed class CompletionNotice : IDisposable
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct IconData
    {
        internal uint Size;
        internal nint Window;
        internal uint Id, Flags, Callback;
        internal nint Icon;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] internal string Tip;
        internal uint State, StateMask;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] internal string Text;
        internal uint Version;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)] internal string Title;
        internal uint Style;
        internal Guid Guid;
        internal nint Balloon;
    }
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    private static extern bool Shell_NotifyIcon(uint operation, ref IconData data);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern nint LoadIcon(nint instance, nint name);
    private IconData data;
    private bool registered;
    internal const int CallbackMessage = 0x8045; // WM_APP + 69
    private readonly DispatcherTimer timer = new() { Interval = TimeSpan.FromSeconds(15) };
    internal CompletionNotice(nint hwnd)
    {
        data = new IconData { Size = (uint)Marshal.SizeOf<IconData>(), Window = hwnd, Id = 1, Callback = CallbackMessage,
            Icon = LoadIcon(0, 32512), Tip = UiText.Get("燕小北"), Title = UiText.Get("燕小北 · 任务活动"), Text = "" };
        timer.Tick += (_, _) => Dispose();
    }
    internal void Show(int ready, int failed)
    {
        timer.Stop();
        data.Tip = UiText.Get("燕小北");
        data.Title = UiText.Get("燕小北 · 任务活动");
        data.Style = (failed > 0 ? 2u : 1u) | 0x10 | 0x80; // silent, respect quiet time
        data.Text = failed > 0 ? UiText.Format("已完成 {0} 项，出错 {1} 项。", ready, failed) : UiText.Format("已完成 {0} 项任务。", ready);
        data.Flags = 16; // NIF_INFO
        if (!registered || !Shell_NotifyIcon(1, ref data))
        {
            // Explorer may accept NIM_ADD without showing the first balloon.
            // Register the icon first, then submit content via NIM_MODIFY.
            data.Flags = 1 | 2 | 4; // NIF_MESSAGE, NIF_ICON, NIF_TIP
            registered = Shell_NotifyIcon(0, ref data);
            if (!registered) return;
            data.Version = 4;
            Shell_NotifyIcon(4, ref data); // NIM_SETVERSION
            data.Version = 0;
            data.Flags = 16;
            if (!Shell_NotifyIcon(1, ref data)) { Dispose(); return; }
        }
        timer.Start();
    }
    public void Dispose()
    {
        timer.Stop();
        if (registered) Shell_NotifyIcon(2, ref data);
        registered = false;
    }
}
