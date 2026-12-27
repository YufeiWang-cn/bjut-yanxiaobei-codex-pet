using System;
using System.IO;
using System.Runtime.InteropServices;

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
    }

    private static void SaveTestLink(string shortcut, string root, bool legacy, string? otherExe = null)
    {
        // Only exercise the original link format, without invoking the launcher.
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell", true)!)!;
        try
        {
            dynamic link = shell.CreateShortcut(shortcut);
            try
            {
                link.TargetPath = otherExe ?? Path.Combine(Environment.SystemDirectory, "wscript.exe");
                link.Arguments = otherExe == null ? "\"" + Path.Combine(root, @"windows-companion\Start.vbs") + "\" watch" : "--watch";
                link.Description = legacy || otherExe != null ? "Start BJUT YanXiaoBei when Codex Desktop opens" : "Another application";
                link.Save();
            }
            finally { Marshal.FinalReleaseComObject((object)link); }
        }
        finally { Marshal.FinalReleaseComObject((object)shell); }
    }
}
