using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using Microsoft.Win32;

namespace YanXiaoBei.Setup;

// Exercise the actual embedded payload, shell links and per-user registration.
// This uses only the harness's private installation tree and temporary HKCU key.
internal static class SetupLifecycleTests
{
    private static void Check(bool success, string detail)
    {
        if (!success) throw new InvalidOperationException("Setup lifecycle regression: " + detail);
    }

    private static void ExpectFailure(Action operation, string detail)
    {
        try { operation(); }
        catch (Exception ex) when (ex is IOException or InvalidOperationException or UnauthorizedAccessException or AggregateException)
        {
            return;
        }
        throw new InvalidOperationException("Expected setup to refuse " + detail);
    }

    internal static void Run(string tempRoot)
    {
        var root = Directory.CreateDirectory(Path.Combine(tempRoot, "安装 测试 (1) " + Guid.NewGuid().ToString("N").Substring(0, 8))).FullName;
        Installation Open()
        {
            var candidate = new Installation(root);
            foreach (var path in new[] { candidate.Home, candidate.Data, candidate.Startup, candidate.DesktopLink, candidate.MenuLink, candidate.Exe })
            {
                string absolute = Path.GetFullPath(path);
                Check(absolute.StartsWith(root + "\\", StringComparison.OrdinalIgnoreCase), "non-isolated path");
                for (var dir = new DirectoryInfo(absolute); dir != null; dir = dir.Parent)
                    Check(!dir.Exists || (dir.Attributes & FileAttributes.ReparsePoint) == 0, "linked fixture directory");
            }
            Check(candidate.RegistryPath.StartsWith(@"Software\BJUT.YanXiaoBei.Tests\", StringComparison.OrdinalIgnoreCase),
                "non-isolated registry path");
            return candidate;
        }
        var app = Open();
        string runtime = Path.Combine(app.Home, "runtime");
        string uninstaller = Path.Combine(app.Home, "Uninstall.exe");
        string version = Path.Combine(app.Home, "VERSION.txt");
        string script = Path.Combine(runtime, "activity-state.js");
        string node = Path.Combine(runtime, "node.exe");
        string link = Path.Combine(app.Startup, "BJUT-YanXiaoBei-Codex.lnk");
        string enabled = Path.Combine(app.Data, "autostart-enabled.flag");
        string configured = Path.Combine(app.Data, "autostart-configured.flag");
        string position = Path.Combine(app.Data, "badge-position.json");
        string panels = Path.Combine(app.Data, "ui-settings.json");
        string updates = Path.Combine(app.Data, "update-preferences.json");
        string cache = Path.Combine(app.Data, "bridge-state.json");
        string note = Path.Combine(app.Data, "private.txt");
        string localNote = Path.Combine(app.Home, "个人文件.txt");
        string nestedNote = Path.Combine(runtime, "notes.txt");

        void VerifyRegistration(bool expected)
        {
            using var key = Registry.CurrentUser.OpenSubKey(app.RegistryPath, false);
            Check((key != null) == expected, "registration lifecycle");
            if (!expected) return;
            Check((string)key.GetValue("InstallLocation") == app.Home, "registered install directory");
            Check((string)key.GetValue("DisplayVersion") == File.ReadAllText(version).Trim(), "registered version");
            string command = (string)key.GetValue("UninstallString");
            Check(command != null && command.StartsWith("\"" + uninstaller + "\"", StringComparison.OrdinalIgnoreCase),
                "quoted uninstaller path");
        }

        void VerifyInstalled(bool desktop, bool follow)
        {
            Check(new[] { app.Exe, uninstaller, version, node, script }.All(p => new FileInfo(p).Length > 0),
                "missing or empty program file");
            Check(ShellLinks.Read(app.MenuLink).Target == app.Exe, "Start menu target");
            Check(File.Exists(app.DesktopLink) == desktop && (!desktop || ShellLinks.Read(app.DesktopLink).Target == app.Exe),
                "desktop target");
            Check(File.Exists(link) == follow && File.Exists(enabled) == follow && File.Exists(configured), "follow setting");
            if (follow)
            {
                var fields = ShellLinks.Read(link);
                Check(fields.Target == app.Exe && fields.Arguments == "--watch", "installed watcher target");
            }
            VerifyRegistration(true);
        }

        void VerifyRemoved()
        {
            Check(!Open().Existing && new[] { app.Exe, uninstaller, node, script, version, app.MenuLink, link }
                .All(p => !File.Exists(p)), "program or startup entry remained");
            VerifyRegistration(false);
        }

        Directory.CreateDirectory(app.Data);
        Directory.CreateDirectory(app.Startup);
        File.WriteAllText(position, "{\"left\":301.5,\"top\":91}", new UTF8Encoding(true));
        File.WriteAllText(panels, "{\"quotaVisible\":false,\"tasksVisible\":true,\"unknown\":9}");
        File.WriteAllText(updates, "{\"ignoredVersion\":\"0.2.12\"}");
        File.WriteAllText(cache, "{\"pet\":null}");
        File.WriteAllText(note, "retained data");
        File.WriteAllBytes(enabled, Array.Empty<byte>());
        File.WriteAllBytes(configured, Array.Empty<byte>());
        var prefs = new[] { position, panels, updates, cache };
        var original = prefs.Select(File.ReadAllBytes).ToArray();
        void VerifyPreferences()
        {
            Check(File.ReadAllText(note) == "retained data", "unrelated user data changed");
            for (int i = 0; i < prefs.Length; i++)
                Check(File.ReadAllBytes(prefs[i]).SequenceEqual(original[i]), "preference rewritten " + i);
        }
        string entry = SetupMigrationTests.ScriptFixture(Path.Combine(root, "原版"), "0.3.0");
        var historical = SetupMigrationTests.LegacyRecord(entry);
        object Previous()
        {
            using var key = Registry.CurrentUser.OpenSubKey(app.RegistryPath);
            return key?.GetValue(Migration.PreviousValue);
        }
        void SeedHistoricalRecord()
        {
            using var key = Registry.CurrentUser.OpenSubKey(app.RegistryPath, true);
            key.SetValue("PreviousFollowV1", historical, RegistryValueKind.MultiString);
            Check(historical.Length == 17 && historical.SequenceEqual((string[])Previous()), "incomplete 0.3.0 follow record");
        }
        ShellLinks.Write(link, Path.Combine(Environment.SystemDirectory, "wscript.exe"),
            "\"" + entry + "\" watch",
            "Start BJUT YanXiaoBei when Codex Desktop opens", true);

        void Ignore(string message, int percent) { }
        Check(!app.Existing, "fresh installation");
        VerifyRegistration(false);
        app.Execute(false, true, true, false, Ignore);
        Check(Previous() == null, "saved a previous script on fresh install");
        VerifyInstalled(true, true);
        VerifyPreferences();
        Check(Open().Existing, "installed version detection");
        SetupTests.VerifyPrograms(app);
        var current = ReleaseVersion.Parse(Build.Version)!.Value;
        foreach (var newer in new[] { "0.3.1", "0.3.2-beta.1", "0.3.2-rc.1", "0.3.2", "999.0.0" })
        {
            if (ReleaseVersion.Parse(newer)!.Value.CompareTo(current) <= 0) continue;
            File.WriteAllText(version, newer);
            ExpectFailure(() => Open().Execute(false, false, false, false, Ignore), "downgrade from " + newer);
            Check(File.ReadAllText(version) == newer, "changed version on rejected downgrade");
            VerifyPreferences();
        }
        File.WriteAllText(version, Build.Version + Environment.NewLine);
        VerifyInstalled(true, true);
        File.WriteAllText(localNote, "personal");
        File.WriteAllText(nestedNote, "also personal");
        void VerifyNotes() => Check(File.ReadAllText(localNote) == "personal" &&
            File.ReadAllText(nestedNote) == "also personal", "unlisted files lost");

        var baseline = File.ReadAllBytes(script);
        File.Delete(script);
        var menuBytes = File.ReadAllBytes(app.MenuLink);
        var desktopBytes = File.ReadAllBytes(app.DesktopLink);
        var watcherBytes = File.ReadAllBytes(link);
        SeedHistoricalRecord();
        bool injected = false;
        ExpectFailure(() => Open().Execute(false, false, false, false, (_, progress) =>
        {
            if (progress != 90) return;
            VerifyInstalled(false, false);
            Check(Previous() == null, "repair kept legacy registration");
            injected = true;
            throw new InvalidOperationException("intentional failure after registration");
        }), "late failure");
        Check(injected && !File.Exists(script), "repair did not roll back to original state");
        Check(historical.SequenceEqual((string[])Previous()), "repair rollback lost original registration");
        Check(File.Exists(enabled) && File.ReadAllBytes(link).SequenceEqual(watcherBytes) &&
            File.ReadAllBytes(app.MenuLink).SequenceEqual(menuBytes) &&
            File.ReadAllBytes(app.DesktopLink).SequenceEqual(desktopBytes), "original shortcuts not restored");
        VerifyRegistration(true);
        VerifyPreferences();
        VerifyNotes();

        // Simulate a watcher whose image remains busy past the original 2.2 s
        // retry window. Lock the actual old application after it was staged.
        var historicalFolder = Directory.CreateDirectory(Path.Combine(app.Home, ".yanxiaobei-0123456789abcdef0123"));
        string unrelated = Path.Combine(historicalFolder.FullName, Guid.NewGuid().ToString("N"));
        File.WriteAllText(unrelated, "unrelated");
        string staged = null;
        FileStream busy = null;
        Thread release = null;
        bool waited = false;
        try
        {
            Open().Execute(false, true, true, false, (_, progress) =>
            {
                if (progress == 90)
                {
                    staged = Directory.EnumerateDirectories(app.Home, ".yanxiaobei-*")
                        .Single(dir => dir != historicalFolder.FullName);
                    string image = Directory.EnumerateFiles(staged)
                        .Single(file => System.Diagnostics.FileVersionInfo.GetVersionInfo(file).OriginalFilename == "YanXiaoBei.dll");
                    busy = File.Open(image, FileMode.Open, FileAccess.Read, FileShare.Read);
                }
                if (progress == 96)
                {
                    waited = true;
                    release = new Thread(() => { Thread.Sleep(3100); busy.Dispose(); }) { IsBackground = true };
                    release.Start();
                }
            });
        }
        finally
        {
            release?.Join();
            busy?.Dispose();
        }
        Check(waited && staged != null && !Directory.Exists(staged), "busy old EXE backup or stage remained after repair");
        Check(File.ReadAllText(unrelated) == "unrelated", "cleanup touched an unrelated backup folder");
        File.Delete(unrelated);
        historicalFolder.Delete(false);
        Console.WriteLine("PASS delayed release of old EXE after repair, unrelated backup retained");
        Check(Previous() == null, "successful repair kept obsolete follow record");
        VerifyInstalled(true, true);
        Check(File.ReadAllBytes(script).SequenceEqual(baseline), "repair restored wrong file");
        VerifyPreferences();
        VerifyNotes();
        using (File.Open(node, FileMode.Open, FileAccess.Read, FileShare.Read))
            ExpectFailure(() => Open().Execute(true, false, false, true, Ignore), "uninstall while locked");
        VerifyInstalled(true, true);
        VerifyPreferences();
        VerifyNotes();

        SeedHistoricalRecord();
        bool removing = false;
        ExpectFailure(() => Open().Execute(true, false, false, true, (_, progress) =>
        {
            if (progress != 90) return;
            VerifyRegistration(false);
            Check(!File.Exists(app.Exe) && !File.Exists(link) && !File.Exists(app.MenuLink) &&
                !File.Exists(app.DesktopLink) && prefs.All(p => !File.Exists(p)), "removal staging incomplete");
            removing = true;
            throw new InvalidOperationException("intentional failure after unregistration");
        }), "late uninstall failure");
        Check(removing, "uninstall did not reach rollback point");
        Check(historical.SequenceEqual((string[])Previous()), "uninstall rollback lost original registration");
        VerifyInstalled(true, true);
        VerifyPreferences();
        VerifyNotes();

        bool followRemoved = false;
        ExpectFailure(() => Open().Execute(true, false, false, false, (_, progress) =>
        {
            if (progress != 90) return;
            VerifyRegistration(false);
            VerifyPreferences();
            followRemoved = !File.Exists(link) && !File.Exists(enabled) && File.Exists(configured);
            throw new IOException("rollback after keeping settings");
        }), "rollback after removing installed watcher");
        Check(followRemoved, "staged removal reactivated a script");
        VerifyInstalled(true, true);
        Check(historical.SequenceEqual((string[])Previous()) && File.ReadAllBytes(link).SequenceEqual(watcherBytes),
            "uninstall rollback lost historical record or installed shortcut");
        File.Delete(app.DesktopLink);
        ShellLinks.Write(app.DesktopLink, Path.Combine(root, "Other.exe"), "", "Other application");
        var foreign = File.ReadAllBytes(app.DesktopLink);
        var removal = Open();
        int lastStep = 0;
        removal.Execute(true, false, false, false, (_, step) =>
        {
            if (step == 100)
                Check(lastStep == 90 && !File.Exists(link) && !File.Exists(enabled), "unexpected watcher during uninstall");
            lastStep = step;
        });
        Check(lastStep == 100, "missing uninstall completion");
        Check(historical.SequenceEqual(SetupMigrationTests.LegacyRecord(entry)), "uninstall altered the previous script");
        VerifyRemoved();
        VerifyPreferences();
        VerifyNotes();
        Check(!File.Exists(enabled) && File.Exists(configured) && !Open().Preferences().FollowDefault,
            "keeping settings reactivated follow");
        Check(File.ReadAllBytes(app.DesktopLink).SequenceEqual(foreign), "removed unrelated desktop shortcut");

        // Remove only the test's own sentinels. An unmanaged nonempty Home is
        // deliberately not an upgrade candidate after uninstall.
        File.Delete(app.DesktopLink);
        File.Delete(localNote);
        File.Delete(nestedNote);
        if (Directory.Exists(runtime) && !Directory.EnumerateFileSystemEntries(runtime).Any()) Directory.Delete(runtime, false);
        if (Directory.Exists(app.Home) && !Directory.EnumerateFileSystemEntries(app.Home).Any()) Directory.Delete(app.Home, false);
        Open().Execute(false, false, false, false, Ignore);
        VerifyInstalled(false, false);
        VerifyPreferences();
        Open().Execute(true, false, false, true, Ignore);
        VerifyRemoved();
        Check(prefs.All(p => !File.Exists(p)) && !File.Exists(enabled) && !File.Exists(configured) &&
            File.ReadAllText(note) == "retained data", "explicit clear scope");

        Directory.CreateDirectory(app.Home);
        File.WriteAllText(app.Exe, "foreign application");
        ExpectFailure(() => Open().Execute(false, true, true, false, Ignore), "foreign destination");
        Check(File.ReadAllText(app.Exe) == "foreign application" && !File.Exists(uninstaller) &&
            !File.Exists(app.DesktopLink) && !File.Exists(app.MenuLink) && !File.Exists(link), "changed foreign destination");
        VerifyRegistration(false);
        Console.WriteLine("PASS installed payload, registration and shortcuts, migration, late install/uninstall rollback, repair, lock recovery, keep/clear, foreign files");
    }
}
