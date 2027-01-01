using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows;
using System.Windows.Interop;
using Microsoft.Win32.SafeHandles;

namespace YanXiaoBei;

internal sealed class Desktop : IDisposable
{
    private const string WatcherMutex = @"Local\YanXiaoBeiCodexWatcher-4E8F21B3";
    private const string ExeWatcherMutex = @"Local\YanXiaoBeiCodexWatcher-4E8F21B3-EXE";
    private const string PetMutex = @"Local\YanXiaoBeiCodexPet-4E8F21B3";
    private const string Description = "Start BJUT YanXiaoBei when Codex Desktop opens";
    private readonly string data, enabledPath, configuredPath, shortcutPath;
    private readonly bool isolated;
    private readonly int sessionId;
    private SafeProcessHandle? verified;
    private uint verifiedId;
    private nint preferred, lastForeground;
    private bool foregroundCodex;
    private HwndSource? source;
    private Action<bool>? onSession;
    private static string Executable => Environment.ProcessPath ?? throw new InvalidOperationException(UiText.Get("未找到桌宠程序。"));

    public Desktop(string dataRoot, string? startupOverride = null)
    {
        data = Path.TrimEndingDirectorySeparator(Path.GetFullPath(dataRoot));
        string defaults = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BJUT-YanXiaoBei");
        isolated = startupOverride != null || !data.Equals(defaults, StringComparison.OrdinalIgnoreCase);
        string startup = startupOverride ?? (isolated ? Path.Combine(data, "test-startup")
            : Environment.GetFolderPath(Environment.SpecialFolder.Startup));
        enabledPath = Path.Combine(data, "autostart-enabled.flag");
        configuredPath = Path.Combine(data, "autostart-configured.flag");
        shortcutPath = Path.Combine(startup, "BJUT-YanXiaoBei-Codex.lnk");
        using var self = Process.GetCurrentProcess();
        sessionId = self.SessionId;
    }

    internal static bool MatchesCodex(string name, string path, string appId)
    {
        if (name.Equals("ChatGPT", StringComparison.OrdinalIgnoreCase))
        {
            if (appId.Length != 0) return IsCodexAppId(appId);
            path = path.Replace('/', '\\');
            const string prefix = @"\OpenAI.Codex_";
            int i = path.IndexOf(prefix, StringComparison.OrdinalIgnoreCase);
            return i >= 0 && path.IndexOf('\\', i + prefix.Length) > i + prefix.Length;
        }
        return name.Equals("Codex", StringComparison.OrdinalIgnoreCase)
            && !path.Replace('/', '\\').Contains(@"\OpenAI\Codex\bin\", StringComparison.OrdinalIgnoreCase);
    }

    private static bool IsCodexAppId(string id) =>
        id.StartsWith("OpenAI.Codex_", StringComparison.OrdinalIgnoreCase) && id.Contains('!');

    // Confirm an actual Electron window, not a headless Codex CLI, notification or tool popup.
    private static uint MainWindowProcess(nint hwnd)
    {
        if (hwnd == 0 || Native.GetWindow(hwnd, 4) != 0 ||
            (Native.GetWindowLong(hwnd, -20) & 0x80) != 0 || Native.GetWindowTextLength(hwnd) <= 0) return 0;
        var name = new StringBuilder(80);
        if (Native.GetClassName(hwnd, name, name.Capacity) == 0 || name.ToString() != "Chrome_WidgetWin_1") return 0;
        Native.GetWindowThreadProcessId(hwnd, out uint pid);
        return pid;
    }

    // Poll the retained OS handle. Checking a PID alone is unsafe after a restart.
    private bool Alive => verified is { IsInvalid: false, IsClosed: false } && Native.WaitForSingleObject(verified, 0) == 258;
    private bool Verify(nint hwnd)
    {
        uint pid = MainWindowProcess(hwnd);
        if (pid == 0) return false;
        return VerifyProcess(pid);
    }

    private bool VerifyProcess(uint pid)
    {
        if (pid == verifiedId && Alive) return true;
        if (!Native.ProcessIdToSessionId(pid, out uint sid) || sid != sessionId) return false;
        var process = Native.OpenProcess(0x00101000, false, pid); // SYNCHRONIZE | PROCESS_QUERY_LIMITED_INFORMATION
        bool keep = false;
        try
        {
            if (process.IsInvalid) return false;
            var text = new StringBuilder(1024);
            uint size = (uint)text.Capacity;
            if (!Native.QueryFullProcessImageName(process, 0, text, ref size)) return false;
            string path = text.ToString();
            string name = Path.GetFileNameWithoutExtension(path);
            string id = "";
            if (name.Equals("ChatGPT", StringComparison.OrdinalIgnoreCase))
            {
                text.Clear();
                size = (uint)text.Capacity;
                if (Native.GetApplicationUserModelId(process, ref size, text) == 0) id = text.ToString();
            }
            if (!MatchesCodex(name, path, id) || Native.WaitForSingleObject(process, 0) != 258) return false;
            verified?.Dispose();
            verified = process;
            verifiedId = pid;
            keep = true;
            return true;
        }
        finally { if (!keep) process.Dispose(); }
    }

    private nint Find(bool visibleOnly)
    {
        if (preferred != 0 && (!visibleOnly || Native.IsWindowVisible(preferred)) && Verify(preferred))
            return preferred;
        nint found = 0;
        Native.EnumWindows((hwnd, _) =>
        {
            if ((!visibleOnly || Native.IsWindowVisible(hwnd)) && Verify(hwnd))
            {
                found = hwnd;
                return false;
            }
            return true;
        }, 0);
        return found;
    }

    private bool HasDesktopProcess()
    {
        // The GUI can temporarily have no titled window while hiding, starting or
        // updating. A cold launch in that state could navigate away from a task.
        // Restrict this fallback to same-session packaged apps and standalone GUI
        // candidates. The watcher still requires a visible window for auto-start.
        foreach (var name in new[] { "ChatGPT", "Codex" })
        {
            var candidates = Process.GetProcessesByName(name);
            try
            {
                foreach (var candidate in candidates)
                    if (VerifyProcess((uint)candidate.Id)) return true;
            }
            finally { foreach (var candidate in candidates) candidate.Dispose(); }
        }
        return false;
    }

    public bool IsRunning() => Alive || Find(false) != 0 || HasDesktopProcess();

    public bool IsForeground()
    {
        var hwnd = Native.GetForegroundWindow();
        if (hwnd == lastForeground && (!foregroundCodex || Alive)) return foregroundCodex;
        lastForeground = hwnd;
        foregroundCodex = Verify(hwnd);
        if (foregroundCodex) preferred = hwnd;
        return foregroundCodex;
    }

    internal static string TaskUri(string id)
    {
        if (id.Length != 36 || !Guid.TryParseExact(id, "D", out _))
            throw new InvalidOperationException(UiText.Get("该任务没有有效的本机会话 ID，无法跳转。"));
        return "codex://threads/" + Uri.EscapeDataString(id);
    }

    public void Open(string? threadId = null)
    {
        if (!string.IsNullOrWhiteSpace(threadId))
        {
            using var launched = Process.Start(new ProcessStartInfo(TaskUri(threadId)) { UseShellExecute = true });
            return;
        }
        // Double-click restores the last real window. Never route to a task or create a blank chat.
        var hwnd = Find(false);
        RestoreOrLaunch(hwnd, hwnd != 0 || Alive || HasDesktopProcess(), Restore, StartCodex);
    }

    internal static void RestoreOrLaunch(nint hwnd, bool running, Func<nint, bool> restore, Action launch)
    {
        if (hwnd != 0)
        {
            if (!restore(hwnd))
                throw new InvalidOperationException(UiText.Get("找到了原窗口，但 Windows 未允许切到前台。请点击任务栏中的 Codex，桌宠没有切换页面。"));
            return;
        }
        if (running) throw new InvalidOperationException(UiText.Get("Codex 仍在运行，但未找到可恢复的主窗口。请从任务栏打开 Codex。"));
        launch();
    }

    private bool Restore(nint hwnd)
    {
        if (!Verify(hwnd)) return false;
        if (Native.IsIconic(hwnd)) Native.ShowWindow(hwnd, 9);
        else if (!Native.IsWindowVisible(hwnd)) Native.ShowWindow(hwnd, 5);
        return Native.SetForegroundWindow(hwnd);
    }

    private static void StartCodex()
    {
        // Resolve the installed app ID on cold launch only, without invoking Get-StartApps.
        var shellType = Type.GetTypeFromProgID("Shell.Application", true)!;
        dynamic shell = Activator.CreateInstance(shellType)!;
        try
        {
            dynamic folder = shell.NameSpace("shell:AppsFolder");
            foreach (dynamic item in folder.Items())
            {
                string appId = item.Path ?? "";
                if (!IsCodexAppId(appId) || appId.IndexOfAny(['\\', '/', '"', ' ']) >= 0) continue;
                var start = new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe"))
                    { UseShellExecute = false };
                start.ArgumentList.Add(@"shell:AppsFolder\" + appId);
                using var launched = Process.Start(start);
                return;
            }
        }
        finally { Marshal.FinalReleaseComObject((object)shell); }
        throw new InvalidOperationException(UiText.Get("未找到 Codex 的启动入口，请从任务栏打开 Codex。"));
    }

    public void MonitorSession(Window window, Action<bool> onLocked)
    {
        if (source != null) return;
        var hwnd = new WindowInteropHelper(window).EnsureHandle();
        var current = HwndSource.FromHwnd(hwnd);
        if (current == null || !Native.WTSRegisterSessionNotification(hwnd, 0)) return;
        current.AddHook(OnMessage);
        onSession = onLocked;
        source = current;
    }

    private nint OnMessage(nint hwnd, int msg, nint wParam, nint lParam, ref bool handled)
    {
        const int WmWtsSessionChange = 0x02B1;
        if (msg == WmWtsSessionChange && (wParam == 7 || wParam == 8))
            onSession?.Invoke(wParam == 7);
        return 0;
    }

    public void Dispose()
    {
        if (source is { IsDisposed: false })
        {
            Native.WTSUnRegisterSessionNotification(source.Handle);
            source.RemoveHook(OnMessage);
        }
        source = null;
        onSession = null;
        verified?.Dispose();
        verified = null;
    }

    public bool IsFollowing => File.Exists(enabledPath);
    public bool IsOtherFollow { get; private set; }
    public bool LegacyWatcherActive => !isolated && MutexExists(WatcherMutex) && !MutexExists(ExeWatcherMutex);
    private int switching;
    internal bool SwitchingFollow => Volatile.Read(ref switching) != 0;

    private static bool MutexExists(string name)
    {
        if (!Mutex.TryOpenExisting(name, out var mutex)) return false;
        mutex.Dispose();
        return true;
    }

    private enum LinkKind { Absent, Current, PreviousExe, MissingExe, Legacy, Foreign }

    // A portable folder may have been moved. Only repair an absent local
    // target. A detached drive or an access error is not evidence of a move.
    private static bool MissingLocalExe(string path)
    {
        if (path.Length < 4 || path[1] != ':' || path[2] != '\\' || !char.IsAsciiLetter(path[0]))
            return false;
        try
        {
            var drive = new DriveInfo(path[..3]);
            if (drive.DriveType != DriveType.Fixed || !drive.IsReady) return false;
            try { File.GetAttributes(path); }
            catch (Exception ex) when (ex is FileNotFoundException or DirectoryNotFoundException) { return true; }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException) { }
        return false;
    }

    private LinkKind ShortcutKind() => ShortcutKind(shortcutPath, out _);

    private static LinkKind ShortcutKind(string file, out string path)
    {
        path = "";
        if (!File.Exists(file)) return LinkKind.Absent;
        if ((File.GetAttributes(file) & FileAttributes.ReparsePoint) != 0) return LinkKind.Foreign;
        var (target, args, description) = Setup.ShellLinks.Read(file);
        if (description != Description) return LinkKind.Foreign;
        if (args == "--watch" && Path.IsPathFullyQualified(target))
        {
            path = target;
            if (Setup.InstallIdentity.Same(path, Executable)) return LinkKind.Current;
            if (Setup.InstallIdentity.Same(Path.GetFileName(path), "YanXiaoBei.exe"))
                return MissingLocalExe(path) ? LinkKind.MissingExe : LinkKind.PreviousExe;
        }
        if (Setup.InstallIdentity.Same(target, Path.Combine(Environment.SystemDirectory, "wscript.exe")) &&
            args.StartsWith('"') && args.EndsWith("\\windows-companion\\Start.vbs\" watch", StringComparison.OrdinalIgnoreCase) &&
            args.IndexOf('"', 1) == args.Length - 7 && Path.IsPathFullyQualified(args[1..^7]))
        {
            path = args[1..^7];
            return LinkKind.Legacy;
        }
        return LinkKind.Foreign;
    }

    // Re-read the owner when the menu opens. A portable copy can move after startup.
    internal string? OtherFollowTarget()
    {
        IsOtherFollow = false;
        if (!IsFollowing) return null;
        var kind = ShortcutKind(shortcutPath, out var path);
        IsOtherFollow = kind is LinkKind.PreviousExe or LinkKind.Legacy;
        return IsOtherFollow ? path : null;
    }

    private void SaveShortcut(LinkKind expected, string? backup = null, string? previous = null)
    {
        var folder = Path.GetDirectoryName(shortcutPath)!;
        Directory.CreateDirectory(folder);
        var pending = Path.Combine(folder, ".yanxiaobei-" + Guid.NewGuid().ToString("N") + ".tmp");
        try
        {
            Setup.ShellLinks.Write(pending, Executable, "--watch", Description, true);
            if (ShortcutKind(pending, out _) != LinkKind.Current)
                throw new IOException(UiText.Get("无法验证新的跟随入口。"));
            if (ShortcutKind(shortcutPath, out var target) != expected ||
                (previous != null && !Setup.InstallIdentity.Same(target, previous)))
                throw new IOException(UiText.Get("启动项已变化，请重新操作。"));
            if (backup != null) File.Replace(pending, shortcutPath, backup);
            else File.Move(pending, shortcutPath, expected != LinkKind.Absent);
        }
        finally { File.Delete(pending); }
    }

    public void InitializeFollow()
    {
        bool enabled = IsFollowing;
        if (!enabled && (File.Exists(configuredPath) ||
            (Directory.Exists(data) && Directory.EnumerateFileSystemEntries(data).Any()))) return;
        var kind = ShortcutKind();
        if (kind is LinkKind.Legacy or LinkKind.PreviousExe || LegacyWatcherActive)
        {
            // Opening a different copy must leave the existing owner in place.
            IsOtherFollow = true;
            return;
        }
        SetFollow(true, kind);
    }

    public void SetFollow(bool enabled)
    {
        if (SwitchingFollow) throw new InvalidOperationException(UiText.Get("正在切换跟随入口，请稍候。"));
        SetFollow(enabled, ShortcutKind());
    }

    // Shell links require an STA. Never wait for another copy's polling loop on the UI thread.
    internal Task SwitchFollowAsync(string previous, CancellationToken token,
        Action? pausedForTest = null, Action? startingForTest = null)
    {
        if (!isolated && (pausedForTest != null || startingForTest != null))
            throw new InvalidOperationException(UiText.Get("测试需要独立的设置和启动目录。"));
        if (Interlocked.CompareExchange(ref switching, 1, 0) != 0)
            throw new InvalidOperationException(UiText.Get("正在切换跟随入口，请稍候。"));
        var done = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        try
        {
            var worker = new Thread(() =>
            {
                Exception? error = null;
                try
                {
                    using var guard = new Mutex(true, isolated ? null : Setup.InstallIdentity.SetupMutex, out bool owner);
                    if (!owner) throw new InvalidOperationException(UiText.Get("安装程序正在运行，请完成安装后重试。"));
                    try { SwitchOwner(previous, token, pausedForTest, startingForTest); }
                    finally { guard.ReleaseMutex(); }
                }
                catch (Exception ex) { error = ex; }
                finally { Volatile.Write(ref switching, 0); }
                if (error == null) done.SetResult();
                else done.SetException(error);
            }) { Name = "燕小北跟随切换", IsBackground = true };
            worker.SetApartmentState(ApartmentState.STA);
            worker.Start();
        }
        catch { Volatile.Write(ref switching, 0); throw; }
        return done.Task;
    }

    private void SwitchOwner(string previous, CancellationToken token, Action? pausedForTest, Action? startingForTest)
    {
        var folder = Path.GetDirectoryName(shortcutPath)!;
        Setup.InstallIdentity.SafeFolder(folder);
        Setup.InstallIdentity.SafeFolder(data);
        var kind = ShortcutKind(shortcutPath, out var owner);
        if (kind is not (LinkKind.PreviousExe or LinkKind.Legacy) || !Setup.InstallIdentity.Same(previous, owner)
            || !Setup.InstallIdentity.Regular(enabledPath))
            throw new InvalidOperationException(UiText.Get("跟随入口已变化，请重新打开右键菜单。"));

        string temp = ".yanxiaobei-" + Guid.NewGuid().ToString("N") + ".tmp";
        string flag = Path.Combine(data, temp), backup = Path.Combine(folder, temp);
        token.ThrowIfCancellationRequested();
        // Keep the original marker byte-for-byte. The old script and EXE both stop
        // themselves after seeing it absent. Never launch a target read from a link.
        File.Move(enabledPath, flag);
        try
        {
            if (isolated) pausedForTest?.Invoke();
            else
            {
                var clock = Stopwatch.StartNew();
                while (MutexExists(WatcherMutex))
                {
                    if (clock.ElapsedMilliseconds >= 8000)
                        throw new IOException(UiText.Get("原跟随程序尚未退出，请稍后重试。"));
                    if (token.WaitHandle.WaitOne(100)) token.ThrowIfCancellationRequested();
                }
            }
            token.ThrowIfCancellationRequested();
            if (IsFollowing) throw new IOException(UiText.Get("跟随设置已被修改，请重新核对。"));
            SaveShortcut(kind, backup, previous);
            File.Move(flag, enabledPath);
            token.ThrowIfCancellationRequested();
            if (isolated) startingForTest?.Invoke();
            else StartCheckedWatcher(token);
            IsOtherFollow = false;
        }
        catch (Exception error)
        {
            try
            {
                if (Setup.InstallIdentity.Regular(backup))
                {
                    if (ShortcutKind() != LinkKind.Current)
                        throw new IOException(UiText.Get("启动目录已变化。"));
                    File.Replace(backup, shortcutPath, null);
                }
            }
            catch (Exception restore)
            {
                throw new IOException(UiText.Format("未能恢复原跟随入口。请保留备份并核对启动目录。\n{0}", backup), restore);
            }
            finally
            {
                if (Setup.InstallIdentity.Regular(flag))
                {
                    if (IsFollowing) throw new IOException(UiText.Format("跟随设置已变化，原开关已备份至\n{0}", flag));
                    File.Move(flag, enabledPath);
                }
            }
            if (error is OperationCanceledException) throw;
            throw new IOException(UiText.Format("{0}\n未切换跟随入口。请核对原副本，必要时重新登录 Windows。", error.Message), error);
        }
        try { File.Delete(backup); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { /* Retain a locked backup. */ }
    }

    private void SetFollow(bool enabled, LinkKind kind)
    {
        if (kind == LinkKind.Foreign)
            throw new InvalidOperationException(UiText.Get("启动目录中已有同名的其他快捷方式，未覆盖或删除。"));
        if (enabled && !isolated && (kind != LinkKind.Current ? MutexExists(WatcherMutex) : LegacyWatcherActive))
            throw new InvalidOperationException(UiText.Get("原跟随程序仍在运行。请先关闭跟随，等待 3 秒再开启。"));
        Directory.CreateDirectory(data);
        if (!enabled)
        {
            if (kind != LinkKind.Absent) File.Delete(shortcutPath);
            File.WriteAllBytes(configuredPath, []);
            File.Delete(enabledPath);
            IsOtherFollow = false;
            return;
        }
        if (kind != LinkKind.Current) SaveShortcut(kind);
        if (!File.Exists(configuredPath)) File.WriteAllBytes(configuredPath, []);
        if (!IsFollowing) File.WriteAllBytes(enabledPath, []);
        IsOtherFollow = false;
        if (!isolated && !MutexExists(WatcherMutex)) StartPet(true);
    }

    private static ProcessStartInfo PetStartInfo(bool watch)
    {
        var start = new ProcessStartInfo(Executable)
        {
            UseShellExecute = false,
            WorkingDirectory = Path.GetDirectoryName(Executable)!,
            CreateNoWindow = true
        };
        start.ArgumentList.Add(watch ? "--watch" : "--follow");
        return start;
    }

    private static void StartPet(bool watch)
    {
        using var launched = Process.Start(PetStartInfo(watch));
    }

    // A watcher that loses the mutex race exits before READY. A late starter sees
    // EOF on rollback and exits without following the now-restored shortcut.
    private const string FollowHandoff = "YANXIAOBEI_FOLLOW_HANDOFF";
    private static void StartCheckedWatcher(CancellationToken token)
    {
        var start = PetStartInfo(true);
        start.Environment[FollowHandoff] = "1";
        start.RedirectStandardInput = start.RedirectStandardOutput = true;
        using var child = Process.Start(start) ?? throw new IOException(UiText.Get("无法启动新的跟随程序。"));
        using var input = child.StandardInput;
        using var output = child.StandardOutput;
        var ready = output.ReadLineAsync();
        if (!ready.Wait(8000, token) || ready.Result != "READY" || child.HasExited)
            throw new IOException(UiText.Get("新的跟随程序没有就绪。"));
        token.ThrowIfCancellationRequested();
        input.WriteLine("FOLLOW");
        input.Flush();
    }

    public void ResumeOwnWatcher()
    {
        try
        {
            if (!IsFollowing) return;
            var kind = ShortcutKind();
            IsOtherFollow = kind is LinkKind.Legacy or LinkKind.PreviousExe;
            if (!isolated && kind == LinkKind.Current && !MutexExists(WatcherMutex)) StartPet(true);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or Win32Exception or COMException)
        {
            MessageBox.Show(UiText.Get("桌宠已启动，但未能恢复跟随。请在右键菜单中重新开启跟随。"), UiText.Get("燕小北"));
        }
    }

    public void Watch(bool skipCurrent = false)
    {
        if (isolated || !IsFollowing) return;
        using var watch = new Mutex(true, WatcherMutex, out bool owner);
        if (!owner) return;
        using var exe = new Mutex(false, ExeWatcherMutex);
        try
        {
            if (Environment.GetEnvironmentVariable(FollowHandoff) == "1")
            {
                Environment.SetEnvironmentVariable(FollowHandoff, null);
                if (ShortcutKind() != LinkKind.Current) return;
                Console.WriteLine("READY");
                Console.Out.Flush();
                if (Console.ReadLine() != "FOLLOW" || ShortcutKind() != LinkKind.Current) return;
            }
            while (IsFollowing)
            {
                try
                {
                    // Once the GUI is identified, wait on its process handle instead
                    // of enumerating all processes every two seconds. Closing the pet
                    // by hand never restarts it until the GUI has actually exited.
                    if (Find(true) != 0)
                    {
                        if (!skipCurrent && !MutexExists(PetMutex)) StartPet(false);
                        skipCurrent = false;
                        while (IsFollowing && Alive && Native.WaitForSingleObject(verified!, 2000) == 258) { }
                        continue;
                    }
                    skipCurrent = false;
                }
                catch (Exception ex) when (ex is Win32Exception or InvalidOperationException or IOException) { }
                Thread.Sleep(2000);
            }
        }
        finally { watch.ReleaseMutex(); }
    }


    private static class Native
    {
        [DllImport("kernel32.dll")] internal static extern SafeProcessHandle OpenProcess(uint access, bool inherit, uint pid);
        [DllImport("kernel32.dll")] internal static extern uint WaitForSingleObject(SafeProcessHandle process, uint milliseconds);
        [DllImport("kernel32.dll")] internal static extern bool ProcessIdToSessionId(uint pid, out uint sid);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
        internal static extern bool QueryFullProcessImageName(SafeProcessHandle process, uint flags, StringBuilder name, ref uint size);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
        internal static extern int GetApplicationUserModelId(SafeProcessHandle process, ref uint size, StringBuilder id);
        internal delegate bool EnumCallback(nint hwnd, nint parameter);
        [DllImport("user32.dll")] internal static extern bool EnumWindows(EnumCallback callback, nint parameter);
        [DllImport("user32.dll")] internal static extern nint GetForegroundWindow();
        [DllImport("user32.dll")] internal static extern uint GetWindowThreadProcessId(nint hwnd, out uint pid);
        [DllImport("user32.dll")] internal static extern nint GetWindow(nint hwnd, uint command);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] internal static extern int GetWindowLong(nint hwnd, int index);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] internal static extern int GetClassName(nint hwnd, StringBuilder name, int count);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] internal static extern int GetWindowTextLength(nint hwnd);
        [DllImport("user32.dll")] internal static extern bool IsWindowVisible(nint hwnd);
        [DllImport("user32.dll")] internal static extern bool IsIconic(nint hwnd);
        [DllImport("user32.dll")] internal static extern bool ShowWindow(nint hwnd, int command);
        [DllImport("user32.dll")] internal static extern bool SetForegroundWindow(nint hwnd);
        [DllImport("wtsapi32.dll")] internal static extern bool WTSRegisterSessionNotification(nint hwnd, uint flags);
        [DllImport("wtsapi32.dll")] internal static extern bool WTSUnRegisterSessionNotification(nint hwnd);
    }
}
