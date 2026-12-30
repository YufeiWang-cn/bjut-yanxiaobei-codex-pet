using System;
using System.IO;
using System.Threading;

namespace YanXiaoBei;

internal static class DesktopTests
{
    private static void Check(bool success, string name)
    {
        if (!success) throw new InvalidOperationException("Desktop test failed: " + name);
    }

    private static void ExpectBlocked(Action action, string name)
    {
        try { action(); }
        catch (InvalidOperationException) { return; }
        throw new InvalidOperationException("Expected rejection: " + name);
    }

    public static void Run(string tempRoot)
    {
        Check(Desktop.MatchesCodex("ChatGPT", "", "OpenAI.Codex_2p2nqsd0c76g0!App"), "packaged Codex");
        Check(Desktop.MatchesCodex("ChatGPT", @"C:\Apps\OpenAI.Codex_version\ChatGPT.exe", ""), "MSIX path");
        Check(!Desktop.MatchesCodex("ChatGPT", "", "OpenAI.ChatGPT_abc!App"), "ordinary ChatGPT");
        Check(!Desktop.MatchesCodex("Codex", @"C:\AppData\Local\OpenAI\Codex\bin\hash\codex.exe", ""), "headless CLI");
        Check(Desktop.MatchesCodex("Codex", @"C:\Apps\Codex\Codex.exe", ""), "standalone GUI");
        const string id = "00000000-0000-4000-8000-000000000001";
        Check(Desktop.TaskUri(id) == "codex://threads/" + id, "thread navigation");
        foreach (var invalid in new[] { "", id + " ", id + "?extra=1", id.Replace("-", ""), "codex://threads/" + id })
            ExpectBlocked(() => Desktop.TaskUri(invalid), "invalid thread identifier");

        int launches = 0, restores = 0;
        bool Restore(nint hwnd) { restores++; return hwnd == 12; }
        void Launch() => launches++;
        Desktop.RestoreOrLaunch(12, true, Restore, Launch);
        ExpectBlocked(() => Desktop.RestoreOrLaunch(13, true, Restore, Launch), "focus denied");
        ExpectBlocked(() => Desktop.RestoreOrLaunch(0, true, Restore, Launch), "no live window");
        Check(launches == 0 && restores == 2, "existing GUI never cold launched");
        Desktop.RestoreOrLaunch(0, false, Restore, Launch);
        Check(launches == 1 && restores == 2, "cold launch once");

        // All startup operations stay in this temporary tree. No watcher or GUI
        // process may be launched, even if an actual Codex session is present.
        string root = Path.Combine(tempRoot, "desktop-" + Guid.NewGuid().ToString("N"));
        string data = Path.Combine(root, "偏好 (1)");
        string startup = Path.Combine(root, "启动");
        string shortcut = Path.Combine(startup, "BJUT-YanXiaoBei-Codex.lnk");
        using var desktop = new Desktop(data, startup);
        desktop.InitializeFollow();
        Check(desktop.IsFollowing && File.Exists(shortcut), "follow on first launch");
        var first = File.ReadAllBytes(shortcut);
        desktop.InitializeFollow();
        Check(first.AsSpan().SequenceEqual(File.ReadAllBytes(shortcut)), "unchanged startup link retained");
        desktop.Watch();
        desktop.Watch(skipCurrent: true);
        desktop.SetFollow(false);
        Check(!desktop.IsFollowing && !File.Exists(shortcut), "disable follow");
        desktop.InitializeFollow();
        Check(!desktop.IsFollowing && !File.Exists(shortcut), "do not re-enable a disabled preference");
        desktop.SetFollow(true);
        Check(desktop.IsFollowing && File.Exists(shortcut), "explicit enable");
        desktop.SetFollow(false);

        string old = Path.Combine(root, "old-data");
        Directory.CreateDirectory(old);
        File.WriteAllText(Path.Combine(old, "ui-settings.json"), "{}");
        using var previous = new Desktop(old, startup);
        previous.InitializeFollow();
        Check(!previous.IsFollowing && !File.Exists(shortcut), "preserve pre-marker disabled setting");

        SaveTestLink(shortcut, root, legacy: true);
        File.WriteAllBytes(Path.Combine(old, "autostart-enabled.flag"), []);
        var legacy = File.ReadAllBytes(shortcut);
        previous.InitializeFollow();
        Check(previous.IsOtherFollow && previous.IsFollowing &&
            legacy.AsSpan().SequenceEqual(File.ReadAllBytes(shortcut)), "preserve legacy shortcut until opt-in");
        previous.SetFollow(false);
        Check(!previous.IsFollowing && !File.Exists(shortcut), "disable legacy follow");
        previous.SetFollow(true);
        Check(previous.IsFollowing && !previous.IsOtherFollow && File.Exists(shortcut), "activate EXE follow");
        previous.SetFollow(false);

        foreach (var owner in new[] { @"Programs\BJUT-YanXiaoBei", "便携版 (2)" })
        {
            string other = Directory.CreateDirectory(Path.Combine(root, owner)).FullName;
            string image = Path.Combine(other, "YanXiaoBei.exe");
            File.WriteAllText(image, "inert");
            SaveTestLink(shortcut, root, legacy: false, otherExe: image);
            File.WriteAllBytes(Path.Combine(old, "autostart-enabled.flag"), []);
            var otherBytes = File.ReadAllBytes(shortcut);
            previous.InitializeFollow();
            previous.ResumeOwnWatcher();
            Check(previous.IsOtherFollow && previous.IsFollowing &&
                otherBytes.AsSpan().SequenceEqual(File.ReadAllBytes(shortcut)), "leave another EXE in charge " + owner);
            if (owner == "便携版 (2)")
            {
                // A genuine move leaves no executable at the original location.
                File.Delete(image);
                previous.InitializeFollow();
            }
            else
            {
                previous.SetFollow(false);
                Check(!previous.IsFollowing && !File.Exists(shortcut), "explicitly disable previous EXE");
                previous.SetFollow(true);
            }
            Check(previous.IsFollowing && !previous.IsOtherFollow && File.Exists(shortcut) &&
                !otherBytes.AsSpan().SequenceEqual(File.ReadAllBytes(shortcut)), "select current EXE " + owner);
            var selected = File.ReadAllBytes(shortcut);
            previous.InitializeFollow();
            Check(selected.AsSpan().SequenceEqual(File.ReadAllBytes(shortcut)), "keep selected EXE " + owner);
            previous.SetFollow(false);
        }

        SaveTestLink(shortcut, root, legacy: false);
        var foreign = File.ReadAllBytes(shortcut);
        ExpectBlocked(() => desktop.SetFollow(true), "unrelated shortcut replacement");
        ExpectBlocked(() => desktop.SetFollow(false), "unrelated shortcut deletion");
        Check(foreign.AsSpan().SequenceEqual(File.ReadAllBytes(shortcut)), "unrelated shortcut remains intact");
        TestSwitch(previous, shortcut, root, old);
    }

    private static void TestSwitch(Desktop desktop, string shortcut, string root, string data)
    {
        string flag = Path.Combine(data, "autostart-enabled.flag");
        string image = Path.Combine(root, "便携版 (2)", "YanXiaoBei.exe");
        File.WriteAllText(image, "inert");
        File.WriteAllText(flag, "legacy contents");
        Check(desktop.OtherFollowTarget() == null, "foreign shortcut hidden");
        ExpectBlocked(() => desktop.SwitchFollowAsync(image, default).GetAwaiter().GetResult(), "foreign shortcut switch");
        foreach (bool legacy in new[] { true, false })
        {
            SaveTestLink(shortcut, root, legacy, legacy ? null : image);
            string target = desktop.OtherFollowTarget() ?? throw new Exception("No follow target");
            Check(target == (legacy ? Path.Combine(root, @"windows-companion\Start.vbs") : image), "owner target");
            var before = File.ReadAllBytes(shortcut);
            using var cancel = new CancellationTokenSource();
            try
            {
                desktop.SwitchFollowAsync(target, cancel.Token, cancel.Cancel).GetAwaiter().GetResult();
                throw new Exception("Close did not cancel switch");
            }
            catch (OperationCanceledException) { }
            Check(File.ReadAllText(flag) == "legacy contents" && before.AsSpan().SequenceEqual(File.ReadAllBytes(shortcut)),
                "cancel while previous watcher is stopping");
            bool started = false;
            try
            {
                desktop.SwitchFollowAsync(target, default,
                    () =>
                    {
                        Check(!desktop.IsFollowing && desktop.SwitchingFollow, "watcher paused");
                        ExpectBlocked(() => desktop.SetFollow(false), "concurrent toggle");
                        ExpectBlocked(() => desktop.SwitchFollowAsync(target, default), "concurrent switch");
                    },
                    () =>
                    {
                        started = true;
                        Check(desktop.IsFollowing && Setup.ShellLinks.Read(shortcut).Target == Environment.ProcessPath,
                            "new watcher was not selected");
                        throw new IOException("test startup failed");
                    }).GetAwaiter().GetResult();
                throw new Exception("Failed watcher started");
            }
            catch (IOException e) when (e.InnerException?.Message == "test startup failed") { }
            Check(started && !desktop.SwitchingFollow && desktop.OtherFollowTarget() == target &&
                File.ReadAllText(flag) == "legacy contents" && before.AsSpan().SequenceEqual(File.ReadAllBytes(shortcut)),
                "watcher failure rollback");
            desktop.SwitchFollowAsync(target, default).GetAwaiter().GetResult();
            var current = Setup.ShellLinks.Read(shortcut);
            Check(current.Target == Environment.ProcessPath && current.Arguments == "--watch" &&
                desktop.OtherFollowTarget() == null && !desktop.IsOtherFollow && desktop.IsFollowing, "one-click switch");
            Check(Directory.GetFiles(data, ".yanxiaobei-*.tmp").Length == 0 &&
                Directory.GetFiles(Path.GetDirectoryName(shortcut)!, ".yanxiaobei-*.tmp").Length == 0, "switch cleanup");
            ExpectBlocked(() => desktop.SwitchFollowAsync(target, default).GetAwaiter().GetResult(), "already switched");
        }
        SaveTestLink(shortcut, root, false, image);
        string competing = Path.Combine(root, @"Programs\BJUT-YanXiaoBei\YanXiaoBei.exe");
        try
        {
            desktop.SwitchFollowAsync(image, default, () => SaveTestLink(shortcut, root, false, competing))
                .GetAwaiter().GetResult();
            throw new Exception("External change was overwritten");
        }
        catch (IOException e) when (e.InnerException?.Message.Contains("启动项已变化") == true) { }
        Check(desktop.OtherFollowTarget() == competing && desktop.IsFollowing, "concurrent owner retained");
        desktop.SetFollow(false);
    }

    private static void SaveTestLink(string shortcut, string root, bool legacy, string? otherExe = null)
    {
        // WScript.Shell can replace the fixture's Chinese folder with "??"
        // on English Windows. Preserve the legacy link fields via IShellLinkW.
        string host = otherExe ?? Path.Combine(Environment.SystemDirectory, "wscript.exe");
        string args = otherExe == null ? "\"" + Path.Combine(root, @"windows-companion\Start.vbs") + "\" watch" : "--watch";
        string description = legacy || otherExe != null ? "Start BJUT YanXiaoBei when Codex Desktop opens" : "Another application";
        Setup.ShellLinks.Write(shortcut, host, args, description, true,
            otherExe == null ? Path.Combine(root, "windows-companion") : Path.GetDirectoryName(otherExe));
        var saved = Setup.ShellLinks.Read(shortcut);
        Check(string.Equals(saved.Target, host, StringComparison.OrdinalIgnoreCase) &&
            saved.Arguments == args && saved.Description == description, "saved Unicode shortcut fields " + saved);
    }
}
