using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;

namespace YanXiaoBei;

internal static class SelfTest
{
    internal static void Require(bool ok, string detail)
    {
        if (!ok) throw new InvalidOperationException(detail);
    }

    internal static int Run(bool live)
    {
        var clock = Stopwatch.StartNew();
        var temp = Directory.CreateTempSubdirectory("YanXiaoBei-");
        try
        {
            string root = temp.FullName;
            Bridge.ValidateRuntime();
            using var desktop = new Desktop(root);
            // Legacy PowerShell saved BOM-prefixed JSON. Ensure the real WPF
            // restore and save path retains extension fields across a restart.
            string position = Path.Combine(root, "badge-position.json");
            string panels = Path.Combine(root, "ui-settings.json");
            var bom = new System.Text.UTF8Encoding(true);
            File.WriteAllText(position, "{\"left\":127.5,\"top\":99.5,\"monitor\":\"extended\"}", bom);
            File.WriteAllText(panels, "{\"tasksVisible\":false,\"quotaVisible\":true,\"other\":99}", bom);
            (double left, double top) expected;
            using (var pet = new PetWindow(root, desktop))
            {
                expected = pet.TestWindow();
                Console.WriteLine($"PASS v{Program.Version} WPF resources, animation, menu, panel, controls ({clock.ElapsedMilliseconds} ms)");
            }
            using (var restored = new PetWindow(root, desktop)) restored.TestRestored(expected);
            using (var pos = JsonDocument.Parse(File.ReadAllText(position)))
            using (var ui = JsonDocument.Parse(File.ReadAllText(panels)))
                Require(pos.RootElement.GetProperty("monitor").GetString() == "extended" &&
                    ui.RootElement.GetProperty("other").GetInt32() == 99, "legacy settings extension fields");
            UiText.English = false;
            DesktopTests.Run(root);
            ToolTests.Run(root);
            Console.WriteLine("PASS preferences, navigation, follow, diagnostics, update channels");
            TestBridge(root, live);
            if (!live) TestSilentChild(root);
            else
            {
                Require(desktop.IsRunning(), "Desktop not detected");
                string path = Directory.CreateDirectory(Path.Combine(root, "live")).FullName;
                using (var liveDesktop = new Desktop(path))
                using (var app = new PetWindow(path, liveDesktop))
                    app.TestLiveWindow();
                var release = Updates.FetchAsync(CancellationToken.None, requireProjectRelease: true).GetAwaiter().GetResult();
                if (release == null) Console.WriteLine("PASS live desktop, GitHub project releases found, no matching Windows Setup");
                else if (release.Warning != null) Console.WriteLine("WARN partial GitHub result: " + release.Warning);
                else Console.WriteLine($"PASS live desktop, GitHub {release.Version}, newer={release.Number.CompareTo(ReleaseVersion.Parse(Program.Version)!.Value) > 0}");
            }
            Console.WriteLine($"PASS all ({clock.ElapsedMilliseconds} ms)");
            return 0;
        }
        finally { temp.Delete(true); }
    }

    private static void TestSilentChild(string root)
    {
        var frame = new DispatcherFrame();
        int pid = 0;
        using (var bridge = new Bridge(root, Dispatcher.CurrentDispatcher, message =>
        {
            pid = message.GetProperty("testPid").GetInt32();
            frame.Continue = false;
        }, _ => frame.Continue = false))
        {
            var timeout = new DispatcherTimer { Interval = TimeSpan.FromSeconds(15) };
            timeout.Tick += (_, _) => frame.Continue = false;
            bridge.Start(() =>
            {
                var info = Bridge.StartInfo(root);
                info.ArgumentList.Clear();
                info.ArgumentList.Add("-e");
                info.ArgumentList.Add("console.log(JSON.stringify({testPid:process.pid}));setInterval(()=>{},1000)");
                return info;
            });
            timeout.Start();
            try { Dispatcher.PushFrame(frame); }
            finally { timeout.Stop(); }
        }
        Require(pid > 0, "silent child did not start");
        try { using var child = Process.GetProcessById(pid); Require(child.HasExited, "unresponsive child leaked"); }
        catch (ArgumentException) { }
        Console.WriteLine("PASS unresponsive private child terminated on close");
    }

    private static void TestBridge(string root, bool live)
    {
        Require(Bridge.RetrySeconds(0) == 1 && Bridge.RetrySeconds(2) == 4 && Bridge.RetrySeconds(50) == 30, "backoff");
        var dispatcher = Dispatcher.CurrentDispatcher;
        var frame = new DispatcherFrame();
        int starts = 0, beats = 0, snapshots = 0, disconnects = 0;
        bool cleared = false;
        int childPid = 0;
        var timeout = new DispatcherTimer { Interval = TimeSpan.FromSeconds(live ? 50 : 30) };
        timeout.Tick += (_, _) => frame.Continue = false;
        Bridge? bridge = null;
        void OnMessage(JsonElement message)
        {
            if (!message.TryGetProperty("type", out var type)) return;
            if (type.ValueEquals("pet-state") &&
                message.TryGetProperty("bridgeConnected", out var ok) && ok.ValueKind == JsonValueKind.True)
            {
                beats++;
                if (!live && message.TryGetProperty("cleared", out var flag)) cleared = flag.GetBoolean();
            }
            if (type.ValueEquals("snapshot") && message.GetProperty("windowLayout").ValueEquals("5h-7d"))
            {
                snapshots++;
                if (snapshots == 1) { bridge!.Send("refresh"); if (!live) bridge.Send("clear-ready"); }
            }
            if (message.TryGetProperty("testPid", out var id)) childPid = id.GetInt32();
            if (snapshots >= 2 && beats >= 2 && (live || cleared)) frame.Continue = false;
        }

        ProcessStartInfo Factory()
        {
            var info = Bridge.StartInfo(root);
            if (live) return info;
            // Keep the test offline. The first process terminates to exercise restart.
            info.ArgumentList.Clear();
            info.ArgumentList.Add("-e");
            info.ArgumentList.Add(++starts == 1 ? "process.exit(3)" : """
                const event = data => console.log(JSON.stringify({...data,testPid:process.pid}));
                const pet = cleared => event({type:'pet-state',bridgeConnected:true,cleared});
                const quota = () => event({type:'snapshot',windowLayout:'5h-7d'});
                require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
                  if(line==='refresh')quota();
                  if(line==='clear-ready')pet(true);
                });
                console.log('not json');
                pet(false);quota();
                """);
            return info;
        }

        using (bridge = new Bridge(root, dispatcher, OnMessage, _ => disconnects++))
        {
            timeout.Start();
            bridge.Start(Factory);
            try { Dispatcher.PushFrame(frame); }
            finally { timeout.Stop(); }
        }
        Require(beats >= 2 && snapshots >= 2, $"Missing bridge response: heartbeats={beats}, quota={snapshots}");
        if (!live)
        {
            Require(cleared && starts == 2 && disconnects == 1 && childPid > 0, "supervisor/commands");
            try { using var child = Process.GetProcessById(childPid); Require(child.HasExited, "child leak"); }
            catch (ArgumentException) { }
        }
        else
        {
            using var state = JsonDocument.Parse(File.ReadAllText(Path.Combine(root, "bridge-state.json")));
            Require(state.RootElement.GetProperty("pet").GetProperty("bridgeVersion").GetString() == Program.Version, "bridge build version");
        }
        Console.WriteLine($"PASS private Node, {(live ? "real bridge" : "restart, malformed input, refresh, clear-ready and shutdown")}, heartbeats={beats}, quota={snapshots}");
    }
}

internal sealed partial class PetWindow
{
    internal void TestLiveWindow()
    {
        // Exercise the real render/dispatch path with no prior cache or user settings.
        window.Opacity = 0;
        window.ShowActivated = false;
        window.IsHitTestVisible = false;
        bool ready = false, delivered = false;
        var watchdog = Stopwatch.StartNew();
        var timer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(150) };
        timer.Tick += (_, _) =>
        {
            delivered = ready && !bridge.Offline && IsActivityFresh() && shownCounts.HasValue &&
                lastQuota is QuotaView q && (q.FiveHours.Remaining.HasValue || q.Week.Remaining.HasValue);
            if (delivered || watchdog.Elapsed.TotalSeconds > 30) window.Close();
        };
        timer.Start();
        try { Run(() => ready = true, checkForUpdates: false); }
        finally { timer.Stop(); }
        SelfTest.Require(delivered && disposed, "Live WPF pipeline failed to render or close");
        Console.WriteLine("PASS cold WPF startup, live task and quota delivery, normal close");
    }

    internal (double left, double top) TestWindow()
    {
        SelfTest.Require(sequences.Count == 9 && sequences.Values.Sum(s => s.Images.Length) == 57, "animation count");
        foreach (var (name, seq) in sequences)
        {
            SetPetState(name);
            for (int i = 0; i < seq.Images.Length; ++i)
            {
                RenderFrame(i);
                SelfTest.Require(pet.Source == seq.Images[i] && seq.Images[i].IsFrozen &&
                    animation.Interval.TotalMilliseconds == seq.Durations[i], "timing " + name);
            }
        }
        SetPetState("idle");
        var commands = window.ContextMenu.Items.OfType<MenuItem>().ToArray();
        SelfTest.Require(window.ContextMenu.Items.Count == 16 && window.Topmost && !window.ShowInTaskbar &&
            commands.Single(m => Equals(m.Header, "切换到当前副本跟随")).Visibility == Visibility.Collapsed &&
            new[] { "打开 Codex", "跟随 Codex 启动", "刷新额度与状态", "清除完成 / 错误提醒", "使用说明",
                "重新连接数据服务", "显示与提醒", "语言 / Language", "运行诊断", "检查更新", "关闭桌宠" }
                .All(name => commands.Count(m => Equals(m.Header, name)) == 1), "window chrome and commands");
        SelfTest.Require(DragAnimation(new(9, 0), "idle") == "running-right" &&
            DragAnimation(new(-12, 0), "idle") == "running-left" &&
            DragAnimation(new(10, 30), "waiting") == "waiting", "drag direction");
        // Exercise the real HWND lifecycle without stealing focus or showing test data.
        window.ShowActivated = false;
        window.Opacity = 0;
        window.IsHitTestVisible = false;
        window.Show();
        try
        {
            desktop.MonitorSession(window, value => { locked = value; PauseIfHidden(); });
            SelfTest.Require(animation.IsEnabled, "visible animation");
            locked = true; PauseIfHidden();
            SelfTest.Require(!animation.IsEnabled, "lock pause");
            locked = false; PauseIfHidden();
            TestPanel();
            var display = commands.Single(m => Equals(m.Header, "显示与提醒"));
            SelfTest.Require(!notifyCompletion && !hideTaskTitles && scalePercent == 100, "unchanged display defaults");
            var languages = commands.Single(m => Equals(m.Header, "语言 / Language"));
            ((MenuItem)languages.Items[1]).RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
            SelfTest.Require(Equals(display.Header, "Display"), "English display menu");
            foreach (MenuItem choice in ((MenuItem)display.Items[2]).Items)
            {
                choice.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
                var dpi = System.Windows.Media.VisualTreeHelper.GetDpi(window);
                UpdateTaskSummary(new Counts(303, 101, 101, 101, 0));
                window.UpdateLayout();
                foreach (string name in new[] { "TaskTotalCell", "TaskRunningCell", "TaskWaitingCell", "TaskReadyCell",
                    "ProUnlimitedLabel", "ProWeeklyLabel", "ProductTitle", "StateLabel", "WeeklyValue", "WeeklyReset" })
                {
                    var label = Control<TextBlock>(name);
                    double available = label.ActualWidth;
                    string text = label.Text;
                    SelfTest.Require(label.IsVisible && text.Length > 0 && !System.Text.RegularExpressions.Regex.IsMatch(text, @"[\u4e00-\u9fff]"),
                        "untranslated English control " + name);
                    // Measure a matching invisible block at unconstrained width. Compare against
                    // the visible allocation, including WPF's rounding to the device pixel.
                    var sample = new TextBlock { FontSize = label.FontSize, FontFamily = label.FontFamily,
                        FontWeight = label.FontWeight, Text = text };
                    sample.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
                    SelfTest.Require(sample.DesiredSize.Width <= available + 1.5,
                        $"English text clipped at {scalePercent}%: {name} '{text}' needs {sample.DesiredSize.Width}, got {available}");
                }

                SelfTest.Require(Equals(choice.Header, $"{scalePercent}%") &&
                    Math.Round(window.Width * dpi.DpiScaleX) == Math.Ceiling(344 * (scalePercent / 100d) * dpi.DpiScaleX) &&
                    Math.Round(window.Height * dpi.DpiScaleY) == Math.Ceiling(180 * (scalePercent / 100d) * dpi.DpiScaleY),
                    $"scaled window bounds {choice.Header} -> {scalePercent}% {window.Width}x{window.Height}, quota={quotaVisible} tasks={tasksVisible}");
            }
            ((MenuItem)languages.Items[0]).RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
            ((MenuItem)((MenuItem)display.Items[2]).Items[1]).RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
            SelfTest.Require(window.Width == 344 && window.Height == 180, "restore default scale");
            void Click(string name) => Control<Button>(name).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            Click("TaskToggleButton");
            SelfTest.Require(tasksVisible && window.Height == 344, "expand");
            Click("TaskTrayCollapseButton");
            Click("CloseButton");
            SelfTest.Require(!quotaVisible && !tasksVisible && window.Width == 128 && window.Height == 180, "collapse");
            using (File.Open(Path.Combine(dataRoot, "ui-settings.json"), FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                ToggleTasks();
                SelfTest.Require(preferencesDirty, "locked preference file must be retried on close");
            }
            SelfTest.Require(window.Width == 344 && window.Height == 344, "tasks only");
            // End a drag on either side of the display debounce interval.
            // No mouse capture, real display change or user settings required.
            foreach (bool timerFired in new[] { false, true })
            {
                window.Left = SystemParameters.VirtualScreenLeft - 4096;
                double lost = window.Left;
                dragSource = pet;
                if (timerFired) RepositionAfterDisplayChange();
                else ScheduleDisplayCheck(false);
                SelfTest.Require(window.Left == lost && pendingDisplayPosition == timerFired, "defer position during drag");
                EndDrag();
                displayTimer.Stop();
                SelfTest.Require(!pendingDisplayPosition && window.Left > lost &&
                    savedPosition == (Math.Round(window.Left, 1), Math.Round(window.Top, 1)),
                    "reclaim off-screen pet before saving after drag");
            }
            ((MenuItem)languages.Items[1]).RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
            window.Left = 114; window.Top = 93;
            SavePosition();
            var actual = (Math.Round(window.Left, 1), Math.Round(window.Top, 1));
            SelfTest.Require(Math.Abs(actual.Item1 - 114) <= 1 && Math.Abs(actual.Item2 - 93) <= 1, $"placement {actual}");
            window.Hide();
            SelfTest.Require(!animation.IsEnabled, "hidden pause");
            return actual;
        }
        finally { window.Close(); }
    }

    internal void TestRestored((double left, double top) expected)
    {
        SelfTest.Require(UiText.English && window.ContextMenu.Items.OfType<MenuItem>().Any(item => Equals(item.Header, "Close pet")),
            "language not restored on startup");
        SelfTest.Require(!quotaVisible && tasksVisible && (window.Left, window.Top) == expected,
            $"restored UI: quota={quotaVisible} tasks={tasksVisible} at {window.Left},{window.Top} expected {expected}");
        SelfTest.Require(Control<Border>("QuotaBubble").Visibility == Visibility.Collapsed &&
            Control<Border>("TaskTray").Visibility == Visibility.Visible, "restored visibility");
    }
}
