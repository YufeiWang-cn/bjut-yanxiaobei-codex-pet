using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;

namespace YanXiaoBei.Setup;

// Called from the installer test harness. All shell links point to inert
// fixture paths; neither a real Startup folder nor a real watcher is used.
internal static class SetupMigrationTests
{
    private static void Check(bool success, string detail)
    {
        if (!success) throw new InvalidOperationException("Migration regression: " + detail);
    }

    private static void Blocked(Action action)
    {
        try { action(); }
        catch (IOException) { return; }
        throw new InvalidOperationException("Migration operation unexpectedly accepted");
    }

    internal static void Run(string tempRoot)
    {
        PreviousFollow(tempRoot);
        const string description = "Start BJUT YanXiaoBei when Codex Desktop opens";
        var root = Directory.CreateDirectory(Path.Combine(tempRoot, "迁移 (1) " + Guid.NewGuid().ToString("N"))).FullName;
        var app = Path.Combine(root, @"程序\YanXiaoBei.exe");
        var data = Path.Combine(root, "偏好");
        var startup = Path.Combine(root, "启动");
        var link = Path.Combine(startup, "BJUT-YanXiaoBei-Codex.lnk");
        var enabled = Path.Combine(data, "autostart-enabled.flag");
        var configured = Path.Combine(data, "autostart-configured.flag");
        var position = Path.Combine(data, "badge-position.json");
        var panels = Path.Combine(data, "ui-settings.json");
        var updates = Path.Combine(data, "update-preferences.json");
        var state = Path.Combine(data, "bridge-state.json");
        var unknown = Path.Combine(data, "notes.txt");
        Migration New() => new Migration(data, startup, app, true);
        void VerifyLink(string target)
        {
            var fields = ShellLinks.Read(link);
            Check(fields.Target == target && fields.Arguments == "--watch" &&
                fields.Description == description, "follow link target/arguments");
        }
        var fresh = New();
        Check(fresh.FollowDefault && !Directory.Exists(data), "fresh preview must not write");
        fresh.Install(true);
        VerifyLink(app);
        Check(File.Exists(enabled) && File.Exists(configured), "new enabled settings");
        fresh.Rollback();
        Check(!Directory.Exists(data) && !File.Exists(link), "undo fresh install");
        Directory.CreateDirectory(data);
        File.WriteAllText(position, "{\"left\":115.5,\"top\":-60.3}", new UTF8Encoding(true));
        File.WriteAllText(panels, "{\"quotaVisible\":false,\"tasksVisible\":true,\"unknown\":42}");
        File.WriteAllText(updates, "{\"ignoredVersion\":\"0.2.12\"}");
        File.WriteAllText(state, "{incomplete old cache");
        File.WriteAllText(unknown, "private file");
        var shared = new[] { position, panels, updates, state, unknown };
        var original = shared.Select(File.ReadAllBytes).ToArray();
        void Unchanged()
        {
            for (int i = 0; i < shared.Length; i++)
                Check(original[i].SequenceEqual(File.ReadAllBytes(shared[i])), "setting modified " + i);
        }

        var disabled = New();
        Check(!disabled.FollowDefault, "pre-marker disabled setting");
        disabled.Install(false);
        disabled.Commit();
        Check(File.Exists(configured) && !File.Exists(enabled) && !File.Exists(link) && !New().FollowDefault, "keep disabled");
        Unchanged();

        string old = Path.Combine(root, @"旧的安装 (1)\windows-companion\Start.vbs");
        ShellLinks.Write(link, Path.Combine(Environment.SystemDirectory, "wscript.exe"), "\"" + old + "\" watch", description, true);
        byte[] previous = File.ReadAllBytes(link);
        File.WriteAllBytes(enabled, Array.Empty<byte>());
        var legacy = New();
        Check(legacy.FollowDefault, "legacy follow preference");
        legacy.Install(true);
        VerifyLink(app);
        Check(legacy.Previous == null && legacy.FollowResult?.Contains("无法备份") == true, "missing script backup notice");
        legacy.Rollback();
        Check(previous.SequenceEqual(File.ReadAllBytes(link)) && New().FollowDefault, "restore exact script shortcut");
        legacy = New();
        legacy.Install(false);
        Check(!File.Exists(link) && !File.Exists(enabled), "explicit disable during migration");
        legacy.Rollback();
        Check(previous.SequenceEqual(File.ReadAllBytes(link)) && File.Exists(enabled), "restore disabled migration");
        legacy = New();
        legacy.Install(true);
        legacy.Commit();
        VerifyLink(app);
        var installedLink = File.ReadAllBytes(link);
        var reinstall = New();
        reinstall.Install(true);
        reinstall.Commit();
        Check(File.ReadAllBytes(link).SequenceEqual(installedLink), "unmodified installed shortcut");
        var keep = New();
        keep.Uninstall(false);
        keep.Commit();
        Check(!File.Exists(link) && New().FollowDefault, "keep preferences without active shortcut");
        Unchanged();

        string portable = Path.Combine(root, @"便携版\YanXiaoBei.exe");
        ShellLinks.Write(link, portable, "--watch", description, true);
        var other = New();
        other.Uninstall(false);
        other.Commit();
        VerifyLink(portable);
        var migrate = New();
        migrate.Install(true);
        migrate.Commit();
        VerifyLink(app);
        Check(migrate.Previous == null && migrate.FollowResult?.Contains("无法备份") == true, "missing portable backup notice");
        Unchanged();

        var cancel = New();
        cancel.Uninstall(true);
        Check(!File.Exists(link) && shared.Take(4).All(p => !File.Exists(p)), "clear staged");
        cancel.Rollback();
        VerifyLink(app);
        Check(File.Exists(enabled) && File.Exists(configured), "restore flags");
        Unchanged();

        var locked = New();
        using (File.Open(panels, FileMode.Open, FileAccess.Read, FileShare.Read))
            Blocked(() => locked.Uninstall(true));
        locked.Rollback();
        VerifyLink(app);
        Unchanged();

        File.Delete(link);
        ShellLinks.Write(link, Path.Combine(root, "Other.exe"), "--watch", description, true);
        var foreign = File.ReadAllBytes(link);
        var conflict = New();
        Blocked(() => conflict.Install(true));
        conflict.Rollback();
        Check(File.Exists(enabled) && File.ReadAllBytes(link).SequenceEqual(foreign), "unrelated shortcut overwrite");
        var clear = New();
        clear.Uninstall(true);
        clear.Commit();
        Check(File.ReadAllBytes(link).SequenceEqual(foreign) && !File.Exists(enabled) && !File.Exists(configured) &&
            shared.Take(4).All(p => !File.Exists(p)) && File.ReadAllText(unknown) == "private file", "clear only project files");
        Check(!Directory.EnumerateFiles(data, "*.tmp").Any() && !Directory.EnumerateFiles(startup, "*.tmp").Any(), "temporary file leak");
        Directory.CreateDirectory(panels);
        Blocked(() => New().Install(false));
        Check(Directory.Exists(panels), "conflicting directory removed");
        var watcher = @"Local\YanXiaoBei-MigrationTest-" + Guid.NewGuid().ToString("N");
        using (var held = new Mutex(false, watcher))
        {
            Blocked(() => Migration.WaitForWatcher(watcher, 75));
            var closer = new Thread(() => { Thread.Sleep(120); held.Dispose(); });
            closer.Start();
            Migration.WaitForWatcher(watcher, 5000);
            closer.Join();
        }
        Console.WriteLine("PASS migration: fresh/disabled, script and portable links, rollback, reinstall, keep/clear, conflicts, busy settings, watcher timeout/exit");
    }

    internal static string ScriptFixture(string folder, string version = "0.2.12")
    {
        var scripts = Directory.CreateDirectory(Path.Combine(folder, "windows-companion")).FullName;
        File.WriteAllText(Path.Combine(folder, "VERSION.txt"), version);
        foreach (var name in new[] { "Start.vbs", "Launch.ps1", "CodexPetWatcher.ps1", "CodexDesktop.ps1",
            "Runtime.ps1", "CodexQuotaPet.ps1", "Configure-Autostart.ps1", "MainWindow.xaml",
            "quota-bridge.js", "platform-paths.js", "activity-state.js", "update-check.js",
            "animation-timing.json", "Get-ReleaseJson.ps1" })
            File.WriteAllText(Path.Combine(scripts, name), "inert " + name);
        if (version == "0.2.12") File.WriteAllText(Path.Combine(scripts, "BridgeSupervisor.ps1"), "inert");
        return Path.Combine(scripts, "Start.vbs");
    }

    private static void PreviousFollow(string root)
    {
        const string description = "Start BJUT YanXiaoBei when Codex Desktop opens";
        string host = Path.Combine(Environment.SystemDirectory, "wscript.exe");
        foreach (var mode in new[] { "normal", "old", "clear", "disabled", "removed", "corrupt", "missing",
            "changed", "version", "timing", "other", "foreign", "no-backup", "no-flag", "rollback", "recheck", "manual" })
        {
            string dir = Path.Combine(root, "旧版 跟随 (2)", mode);
            var app = new Installation(dir);
            Directory.CreateDirectory(app.Data);
            Directory.CreateDirectory(app.Startup);
            string entry = ScriptFixture(Path.Combine(dir, "旧桌宠"), mode == "old" ? "0.2.6" : "0.2.12");
            string link = Path.Combine(app.Startup, "BJUT-YanXiaoBei-Codex.lnk");
            string enabled = Path.Combine(app.Data, "autostart-enabled.flag");
            string args = "\"" + entry + "\" watch";
            ShellLinks.Write(link, host, args, description, true);
            if (mode != "no-flag") File.WriteAllText(enabled, "");
            var takeover = app.Preferences();
            takeover.Install(true);
            takeover.Commit();
            string[] record = takeover.Previous;
            Check((record != null) == (mode != "no-flag"), "capture " + mode);
            Check(takeover.FollowResult == null, "unexpected failed backup notice " + mode);
            var installed = File.ReadAllBytes(link);
            if (mode == "corrupt") record[0] += "\" --follow";
            if (mode == "missing") File.Delete(entry);
            if (mode == "timing") File.Delete(Path.Combine(Path.GetDirectoryName(entry), "animation-timing.json"));
            if (mode == "changed") File.AppendAllText(Path.Combine(Path.GetDirectoryName(entry), "Launch.ps1"), "changed");
            if (mode == "version") File.WriteAllText(Path.Combine(dir, "旧桌宠", "VERSION.txt"), "0.2.11");
            if (mode == "disabled") File.Delete(enabled);
            if (mode == "no-backup") record = null;
            string replacement = Path.Combine(dir, mode == "foreign" ? "Unrelated.exe" : @"其他\YanXiaoBei.exe");
            if (mode is "other" or "foreign" or "removed" or "manual") File.Delete(link);
            if (mode is "other" or "foreign" or "manual")
                ShellLinks.Write(link, replacement, "--watch", description, true);
            var remove = app.Preferences();
            remove.Uninstall(mode is "clear" or "manual", record);
            if (mode == "rollback")
            {
                Check(ShellLinks.Read(link).Arguments == args, "restored before rollback");
                remove.Rollback();
                Check(File.ReadAllBytes(link).SequenceEqual(installed) && File.Exists(enabled), "undo restored link");
                continue;
            }
            remove.Commit();
            if (mode is "normal" or "old" or "recheck")
            {
                var previous = ShellLinks.Read(link);
                Check(string.Equals(previous.Target, host, StringComparison.OrdinalIgnoreCase), "script host " + mode);
                Check(previous.Arguments == args && previous.Description == description &&
                      File.Exists(enabled), "restore script " + mode);
                if (mode == "recheck")
                {
                    File.Delete(link);
                    Check(remove.ResumePrevious().Contains("变更"), "stale watcher start");
                }
            }
            else if (mode is "other" or "foreign" or "manual")
                Check(ShellLinks.Read(link).Target == replacement && File.Exists(enabled), "respect switch " + mode);
            else
            {
                Check(!File.Exists(link) && remove.Previous == null, "must not restore " + mode);
                if (mode is "disabled" or "clear") Check(!File.Exists(enabled), "follow re-enabled " + mode);
                if (mode == "no-backup") Check(remove.FollowResult?.Contains("无旧版") == true, "missing manual fallback");
                if (mode is "missing" or "changed" or "corrupt" or "version" or "timing")
                    Check(remove.FollowResult?.Contains("核实") == true, "missing explanation " + mode);
            }
            Check(!Directory.EnumerateFiles(dir, "*.tmp", SearchOption.AllDirectories).Any(), "leftover " + mode);
        }
        Console.WriteLine("PASS previous follow: 17 script takeover, validation, opt-out, manual switch and rollback cases");
    }
}
