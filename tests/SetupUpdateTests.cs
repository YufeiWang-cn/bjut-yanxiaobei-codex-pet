using System;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using Microsoft.Win32;

namespace YanXiaoBei.Setup;

internal static class SetupUpdateTests
{
    private static void Check(bool ok, string detail)
    {
        if (!ok) throw new InvalidOperationException("Update regression: " + detail);
    }

    private static void Refuse(Action attempt)
    {
        try { attempt(); }
        catch (IOException error) when (error is not RestoreFailure) { return; }
        throw new InvalidOperationException("Unsafe update was not refused.");
    }

    internal static void Run(string temp)
    {
        var current = ReleaseVersion.Parse(Build.Version)!.Value;
        Check(Installation.Older("0.3.0-beta.2") && Installation.Older("0.3.0-beta.3") &&
            Installation.Older("0.3.0-beta.30") && Installation.Older("0.3.0") == current.Stable && !Installation.Older(Build.Version) &&
            !Installation.Older("0.3.0-rc.01") && !Installation.Older("0.3.0-beta.1/path"), "version bounds");
        foreach (var other in new[] { "0.3.0-rc.1", "0.3.0-rc.2", "0.3.0-rc.3", "0.3.0", "0.3.1-beta.1",
                     "0.3.1-rc.1", "0.3.1", "0.3.2-beta.1", "0.3.2", "0.2.12" })
        {
            var prior = ReleaseVersion.Parse(other)!.Value;
            bool channel = current.Stable || other.Contains("-beta.") ||
                (other.Contains("-rc.") && Build.Version.Contains("-rc."));
            bool expected = prior.CompareTo(current) < 0 && channel;
            Check(Installation.Older(other) == expected, "channel or order " + other);
        }
        var root = Path.Combine(temp, "更新 回归 (1)");
        var installed = new Installation(root);
        installed.Execute(false, true, true, false, (_, _) => { });
        var portable = new Installation(root, Path.Combine(root, "便携版"));
        Directory.CreateDirectory(Path.Combine(portable.Home, "runtime"));
        foreach (var file in Directory.EnumerateFiles(installed.Home, "*", SearchOption.AllDirectories))
        {
            if (Path.GetFileName(file) is ".yanxiaobei-install" or "Uninstall.exe") continue;
            File.Copy(file, Path.Combine(portable.Home, file.Substring(installed.Home.Length + 1)));
        }
        var link = Path.Combine(installed.Startup, "BJUT-YanXiaoBei-Codex.lnk");
        // A real portable EXE, version file and runtime are now present.
        File.Delete(link);
        ShellLinks.Write(link, portable.Exe, "--watch", "Start BJUT YanXiaoBei when Codex Desktop opens", true);
        installed.Execute(false, true, true, false, (_, _) => { });
        using (var key = Registry.CurrentUser.OpenSubKey(installed.RegistryPath, true))
        {
            Check(key.GetValue(Migration.PreviousValue) == null && ShellLinks.Read(link).Target == installed.Exe,
                "portable takeover kept a startup backup");
        }
        using var sha = SHA256.Create();
        var historical = new[] { portable.Exe, Build.Version }.Concat(new[] { "YanXiaoBei.exe", @"runtime\node.exe",
            @"runtime\quota-bridge.js", @"runtime\platform-paths.js", @"runtime\activity-state.js" }
            .Select(name => Convert.ToBase64String(sha.ComputeHash(File.ReadAllBytes(Path.Combine(portable.Home, name)))))).ToArray();
        using (var key = Registry.CurrentUser.OpenSubKey(installed.RegistryPath, true))
            key.SetValue(Migration.PreviousValue, historical, RegistryValueKind.MultiString);
        var preferences = Path.Combine(installed.Data, "ui-settings.json");
        var enabled = Path.Combine(installed.Data, "autostart-enabled.flag");
        File.WriteAllText(preferences, "{\"tasksVisible\":true,\"unknown\":6}");
        string[] retained = { link, installed.MenuLink, installed.DesktopLink, preferences, enabled };
        var original = retained.Select(File.ReadAllBytes).ToArray();
        void Retained()
        {
            for (int i = 0; i < original.Length; i++)
                Check(File.ReadAllBytes(retained[i]).SequenceEqual(original[i]), "preference or link changed");
        }
        foreach (var mode in new[] { installed, portable })
        {
            var app = Installation.FromImage(mode.Exe, root);
            string user = Path.Combine(app.Home, "个人文件.txt");
            File.WriteAllText(user, "keep");
            string readme = Path.Combine(app.Home, "START-HERE.html");
            string baseline = File.ReadAllText(readme);
            File.WriteAllText(readme, "old");
            bool isPortable = mode == portable;
            var stageRoot = isPortable ? app.Home : Path.GetDirectoryName(app.Home);
            void Verify(string expected)
            {
                Check(File.ReadAllText(user) == "keep" && File.ReadAllText(readme) == expected, "rollback contents");
                Check(!Directory.EnumerateDirectories(stageRoot, ".yanxiaobei-*").Any() &&
                    !Directory.EnumerateDirectories(app.Home, ".yanxiaobei-*").Any(), "staging files left");
                Check(app.Existing != isPortable && File.Exists(Path.Combine(app.Home, "Uninstall.exe")) != isPortable, "mode changed");
                using var key = Registry.CurrentUser.OpenSubKey(app.RegistryPath);
                Check((string)key.GetValue("InstallLocation") == installed.Home, "portable registration");
                if (!isPortable && expected == "old")
                    Check(historical.SequenceEqual((string[])key.GetValue(Migration.PreviousValue)), "update rollback lost prior registration");
                else Check(key.GetValue(Migration.PreviousValue) == null, "update retained a portable startup backup");
                Retained();
            }

            if (isPortable)
            {
                string mixed = Path.Combine(app.Home, "windows-companion");
                Directory.CreateDirectory(mixed);
                Refuse(() => Installation.FromImage(app.Exe, root));
                Directory.Delete(mixed, false);
            }
            Refuse(() => app.Update(() => throw new IOException("cancel"), () => throw new InvalidOperationException()));
            Verify("old");
            bool prepared = false, restarted = false;
            Refuse(() => app.Update(() => prepared = true, () =>
            {
                Check(prepared && File.ReadAllText(readme) == baseline, "restart before replacement");
                restarted = true;
                throw new IOException("simulated failed launch");
            }));
            Check(restarted, "restart callback missed");
            Verify("old");
            if (isPortable)
            {
                using var locked = File.Open(Path.Combine(app.Home, "runtime", "node.exe"), FileMode.Open, FileAccess.Read, FileShare.Read);
                Refuse(() => app.Update(() => { }, () => throw new InvalidOperationException("locked file replaced")));
            }
            Verify("old");
            prepared = restarted = false;
            app.Update(() => prepared = true, () => restarted = prepared);
            Check(restarted, "update not confirmed");
            Verify(baseline);
            Console.WriteLine("PASS " + (isPortable ? "portable" : "installed") +
                " replacement, cancel, restart failure rollback, preference and shortcut preservation, staging cleanup");
        }
        using (var key = Registry.CurrentUser.OpenSubKey(installed.RegistryPath, true))
            key.SetValue(Migration.PreviousValue, historical, RegistryValueKind.MultiString);
        installed.Execute(true, false, false, false, (_, _) => { });
        using var removed = Registry.CurrentUser.OpenSubKey(installed.RegistryPath);
        Check(removed == null && !File.Exists(link) && !File.Exists(enabled) && File.Exists(portable.Exe) &&
            File.ReadAllText(Path.Combine(portable.Home, "个人文件.txt")) == "keep" &&
            File.ReadAllBytes(preferences).SequenceEqual(original[3]), "portable restored or modified after updates");
        Console.WriteLine("PASS removal retired the installed watcher and left the portable copy untouched");
    }
}
