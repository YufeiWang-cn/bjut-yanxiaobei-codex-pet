using System;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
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
        UninstallFollow(tempRoot);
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
        Check(File.Exists(enabled) && !File.Exists(old), "takeover of stale script shortcut");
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
        Check(!File.Exists(link) && !File.Exists(enabled) && File.Exists(configured) && !New().FollowDefault,
            "keeping preferences must not enable an old watcher");
        Unchanged();

        string portable = Path.Combine(root, @"便携版\YanXiaoBei.exe");
        ShellLinks.Write(link, portable, "--watch", description, true);
        File.WriteAllBytes(enabled, Array.Empty<byte>());
        var other = New();
        other.Uninstall(false);
        other.Commit();
        VerifyLink(portable);
        Check(File.Exists(enabled) && New().FollowDefault, "removed the active portable follow setting");
        var migrate = New();
        migrate.Install(true);
        migrate.Commit();
        VerifyLink(app);
        Check(File.Exists(enabled) && !File.Exists(portable), "takeover of stale portable shortcut");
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

    // The order and Base64 SHA-256 values match the historical 0.3.0 registry format.
    private static readonly string[] ScriptFiles =
    {
        "Start.vbs", "Launch.ps1", "CodexPetWatcher.ps1", "CodexDesktop.ps1",
        "Runtime.ps1", "CodexQuotaPet.ps1", "BridgeSupervisor.ps1", "Configure-Autostart.ps1",
        "MainWindow.xaml", "animation-timing.json", "quota-bridge.js", "platform-paths.js", "activity-state.js",
        "update-check.js", "Get-ReleaseJson.ps1"
    };

    internal static string ScriptFixture(string folder, string version = "0.2.12")
    {
        var scripts = Directory.CreateDirectory(Path.Combine(folder, "windows-companion")).FullName;
        File.WriteAllText(Path.Combine(folder, "VERSION.txt"), version);
        foreach (var name in ScriptFiles)
        {
            if (version == "0.2.6" && name == "BridgeSupervisor.ps1") continue;
            File.WriteAllText(Path.Combine(scripts, name), "inert " + name);
        }
        return Path.Combine(scripts, "Start.vbs");
    }

    internal static string[] LegacyRecord(string entry)
    {
        var folder = Path.GetDirectoryName(entry);
        string version = File.ReadAllText(Path.Combine(Path.GetDirectoryName(folder), "VERSION.txt"));
        using var sha = SHA256.Create();
        return new[] { entry, version }.Concat(ScriptFiles.Select(name =>
            Convert.ToBase64String(sha.ComputeHash(File.ReadAllBytes(Path.Combine(folder, name)))))).ToArray();
    }

    private static void UninstallFollow(string root)
    {
        const string description = "Start BJUT YanXiaoBei when Codex Desktop opens";
        string host = Path.Combine(Environment.SystemDirectory, "wscript.exe");
        foreach (var mode in new[] { "normal", "old", "clear", "disabled", "removed", "missing", "changed",
            "version", "timing", "other", "foreign", "no-flag", "rollback", "manual", "script", "script-clear", "other-disabled" })
        {
            string dir = Path.Combine(root, "旧版 跟随 (2)", mode);
            var app = new Installation(dir);
            Directory.CreateDirectory(app.Data);
            Directory.CreateDirectory(app.Startup);
            string entry = ScriptFixture(Path.Combine(dir, "旧桌宠"), mode == "old" ? "0.2.6" : "0.2.12");
            string link = Path.Combine(app.Startup, "BJUT-YanXiaoBei-Codex.lnk");
            string enabled = Path.Combine(app.Data, "autostart-enabled.flag");
            string configured = Path.Combine(app.Data, "autostart-configured.flag");
            string args = "\"" + entry + "\" watch";
            ShellLinks.Write(link, host, args, description, true);
            if (mode != "no-flag") File.WriteAllText(enabled, "");
            var takeover = app.Preferences();
            takeover.Install(true);
            takeover.Commit();
            Check(ShellLinks.Read(link).Target == app.Exe && File.Exists(enabled), "takeover " + mode);
            var installed = File.ReadAllBytes(link);
            if (mode == "missing") File.Delete(entry);
            if (mode == "timing") File.Delete(Path.Combine(Path.GetDirectoryName(entry), "animation-timing.json"));
            if (mode == "changed") File.AppendAllText(Path.Combine(Path.GetDirectoryName(entry), "Launch.ps1"), "changed");
            if (mode == "version") File.WriteAllText(Path.Combine(dir, "旧桌宠", "VERSION.txt"), "0.2.11");
            if (mode is "disabled" or "other-disabled") File.Delete(enabled);
            bool script = mode is "script" or "script-clear";
            bool other = script || mode is "other" or "manual" or "other-disabled";
            bool clear = mode is "clear" or "manual" or "script-clear";
            if (other || mode is "foreign" or "removed") File.Delete(link);
            if (script) ShellLinks.Write(link, host, args, description, true);
            else if (other || mode == "foreign")
                ShellLinks.Write(link, Path.Combine(dir, mode == "foreign" ? "Unrelated.exe" : @"其他\YanXiaoBei.exe"),
                    "--watch", description, true);
            byte[] switched = other || mode == "foreign" ? File.ReadAllBytes(link) : null;
            var remove = app.Preferences();
            remove.Uninstall(clear);
            if (mode == "rollback")
            {
                Check(!File.Exists(link) && !File.Exists(enabled), "staged removal restarted an old watcher");
                remove.Rollback();
                Check(File.ReadAllBytes(link).SequenceEqual(installed) && File.Exists(enabled), "undo installed link");
            }
            else
            {
                remove.Commit();
                if (switched != null) Check(switched.SequenceEqual(File.ReadAllBytes(link)), "changed another shortcut " + mode);
                else Check(!File.Exists(link), "revived a previous watcher " + mode);
                Check(File.Exists(enabled) == (other && mode != "other-disabled"), "wrong follow state " + mode);
                Check(File.Exists(configured) == (!clear || other), "wrong configured flag " + mode);
            }
            Check(File.Exists(entry) == (mode != "missing"), "changed an old script " + mode);
            Check(!Directory.EnumerateFiles(dir, "*.tmp", SearchOption.AllDirectories).Any(), "leftover " + mode);
        }
        Console.WriteLine("PASS uninstall follow: 17 script takeover, opt-out, manual switch and rollback cases");
    }
}
