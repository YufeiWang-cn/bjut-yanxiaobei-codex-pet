using System;
using System.IO;
using System.Linq;
using Microsoft.Win32;

namespace YanXiaoBei.Setup;

internal static class SetupPathTests
{
    private static void Check(bool success, string detail)
    {
        if (!success) throw new InvalidOperationException("Path regression: " + detail);
    }

    private static void Refuse(Action operation)
    {
        try { operation(); }
        catch (IOException e) when (e is not RestoreFailure) { return; }
        throw new InvalidOperationException("Unexpected path accepted");
    }

    internal static void Run(string temp)
    {
        string root = Path.Combine(temp, "路径 (1)");
        var first = Installation.Discover(root);
        string folder = Path.Combine(root, "用户 安装");
        string second = Path.Combine(root, "迁移 1");
        string moved = Path.Combine(root, "移动 (2)");
        string link = Path.Combine(first.Startup, "BJUT-YanXiaoBei-Codex.lnk");
        string pref = Path.Combine(first.Data, "ui-settings.json");
        void Ignore(string message, int percent) { }
        void Install(Installation target) => target.Execute(false, true, true, false, Ignore);
        object Read(string name)
        {
            using var key = Registry.CurrentUser.OpenSubKey(first.RegistryPath);
            return key?.GetValue(name);
        }
        void Verify(string path)
        {
            Check((string)Read("InstallLocation") == path && Installation.Discover(root).Home == path, "remembered path");
            Check((string)Read("UninstallString") == "\"" + Path.Combine(path, "Uninstall.exe") + "\"" &&
                (string)Read("DisplayIcon") == "\"" + Path.Combine(path, "YanXiaoBei.exe") + "\",0", "system entries");
            Check(File.ReadAllText(pref) == "kept" && File.Exists(Path.Combine(path, "runtime", "node.exe")), "files or settings");
            foreach (string file in new[] { first.MenuLink, first.DesktopLink, link })
                Check(ShellLinks.Read(file).Target == Path.Combine(path, "YanXiaoBei.exe"), "shortcut " + file);
        }

        foreach (string path in new[] { "", ".", "C:", @"C:\", @"\\host\share", @"C:relative", folder + ":stream",
                 folder + @"\..\tmp", folder + @"\NUL.txt", folder + ".", folder + " ", first.Data, first.Startup,
                 Path.Combine(first.Data, "child"), Path.GetDirectoryName(first.MenuLink), folder + new string('a',180) })
            Refuse(() => first.SelectDirectory(path));
        Directory.CreateDirectory(first.Startup);
        Directory.CreateDirectory(first.Data);
        File.WriteAllText(pref, "kept");
        File.WriteAllText(Path.Combine(first.Data, "autostart-enabled.flag"), "");
        string legacy = SetupMigrationTests.ScriptFixture(Path.Combine(root, "旧版"));
        ShellLinks.Write(link, Path.Combine(Environment.SystemDirectory, "wscript.exe"), "\"" + legacy + "\" watch",
            "Start BJUT YanXiaoBei when Codex Desktop opens", true);
        Directory.CreateDirectory(folder);
        var app = first.SelectDirectory(folder + "\\");
        Install(app);
        Verify(folder);
        Check(!Directory.Exists(first.Home), "created default install");
        string id = (string)Read("InstallationId");
        var saved = (string[])Read(Migration.PreviousValue);
        Check(saved[0] == legacy && id.Length == 32, "original follow or installation ID");
        string note = Path.Combine(folder, "个人文件.txt");
        File.WriteAllText(note, "keep");
        Refuse(() => app.SelectDirectory(Path.Combine(folder, "sub")));
        Refuse(() => app.SelectDirectory(root));
        Directory.CreateDirectory(second);
        string collision = Path.Combine(second, "YanXiaoBei.exe");
        File.WriteAllText(collision, "other");
        var migration = app.SelectDirectory(second);
        Refuse(() => Install(migration));
        Check(File.ReadAllText(collision) == "other", "collision");
        File.Delete(collision);
        bool injected = false;
        Refuse(() => migration.Execute(false, true, true, false, (_, p) =>
        {
            if (p != 90) return;
            Verify(second);
            injected = true;
            throw new IOException("injected migration failure");
        }));
        Check(injected && Directory.Exists(second) && !Directory.EnumerateFileSystemEntries(second).Any(), "late failure rollback");
        Verify(folder);
        Check(!Directory.EnumerateDirectories(folder, ".yanxiaobei-*").Any(), "stale staging folder");
        Install(migration);
        Verify(second);
        Check(File.ReadAllText(note) == "keep" && !File.Exists(app.Exe), "original files");
        Check((string)Read("InstallationId") == id && saved.SequenceEqual((string[])Read(Migration.PreviousValue)), "move continuity");
        Console.WriteLine("PASS custom install, path guards, migration rollback, shortcuts and old follow backup");

        string marker = Path.Combine(moved, InstallIdentity.Marker);
        Directory.CreateDirectory(moved);
        File.Copy(Path.Combine(second, InstallIdentity.Marker), marker);
        Refuse(() => Installation.FromDirectory(moved, root));
        Refuse(() => Installation.FromImage(Path.Combine(moved, "YanXiaoBei.exe"), root));
        File.Delete(marker);
        Directory.Delete(moved, false);
        Directory.Move(second, moved);
        string correct = File.ReadAllText(marker);
        File.WriteAllText(marker, InstallIdentity.Product + "\n" + Guid.NewGuid().ToString("N"));
        bool Launch() => InstallIdentity.Rebind(moved, first.RegistryPath, first.Home, first.MenuLink, first.DesktopLink, link);
        Refuse(() => Launch());
        Refuse(() => Installation.FromDirectory(moved, root));
        File.WriteAllText(marker, correct);
        string image = Path.Combine(moved, "YanXiaoBei.exe");
        var update = Installation.FromImage(image, root);
        Refuse(() => update.Update(() => { }, () => throw new IOException("failed restart")));
        Check((string)Read("InstallLocation") == second && File.Exists(image) && ShellLinks.Read(link).Target == migration.Exe,
            "moved update rollback");
        update.Update(() => { }, () => { });
        Verify(moved);
        Check(!Directory.Exists(second) && !Launch(), "update created stale tree or unnecessary repair");
        Directory.Move(moved, second);
        InstallIdentity.Rebind(second, first.RegistryPath, first.Home, first.MenuLink, first.DesktopLink, link);
        Verify(second);
        Directory.Move(second, moved);
        Check(Launch() && !Launch(), "launch repair is not idempotent");
        Verify(moved);
        Directory.Move(moved, second);
        Check(Installation.Discover(root).SelectDirectory(second).Home == second, "recover in wizard");
        Installation.FromDirectory(second, root).Execute(true, false, false, false, Ignore);
        Check(Read("InstallLocation") == null && !Directory.Exists(second) && !Directory.Exists(moved) &&
            !File.Exists(first.MenuLink) && !File.Exists(first.DesktopLink) && File.ReadAllText(pref) == "kept" &&
            ShellLinks.Read(link).Arguments == "\"" + legacy + "\" watch", "remove from moved location");
        Console.WriteLine("PASS moved install launch, live update, rollback, removal, copy rejection and previous follow restore");

        // A disabled watcher must not erase the script backup, even when the
        // user picks a different install directory before enabling it again.
        Install(first);
        saved = (string[])Read(Migration.PreviousValue);
        Check(saved[0] == legacy, "second script backup");
        File.Delete(link);
        File.Delete(Path.Combine(first.Data, "autostart-enabled.flag"));
        var off = Installation.Discover(root).SelectDirectory(second);
        off.Execute(false, false, false, false, Ignore);
        Check(!File.Exists(link) && !File.Exists(first.DesktopLink) &&
            saved.SequenceEqual((string[])Read(Migration.PreviousValue)), "disabled move lost previous owner");
        Directory.CreateDirectory(first.DesktopLink);
        Check(!Installation.Discover(root).DesktopDefault, "foreign desktop item");
        Directory.Move(second, moved);
        Check(Launch(), "unrelated desktop item blocked relocation");
        var originalId = Read("InstallationId");
        File.Delete(marker);
        var damaged = Installation.Discover(root);
        Check(damaged.NeedsRecovery, "missing marker detection");
        Refuse(() => damaged.SelectDirectory(second));
        Refuse(() => Install(damaged.SelectDirectory(moved, true)));
        Refuse(() => Installation.FromDirectory(moved, root));
        Refuse(() => Installation.FromImage(image, root));
        var restoredApp = damaged.SelectDirectory(second, true);
        restoredApp.Execute(false, true, false, false, Ignore);
        Check(File.Exists(image) && File.Exists(restoredApp.Exe) && Directory.Exists(first.DesktopLink) &&
            !originalId.Equals(Read("InstallationId")) && saved.SequenceEqual((string[])Read(Migration.PreviousValue)),
            "recovery changed original files, ID or previous backup");
        string orphan = Path.Combine(root, "遗留副本");
        Directory.Move(second, orphan);
        var missing = Installation.Discover(root);
        Check(missing.NeedsRecovery, "missing directory detection");
        Refuse(() => missing.SelectDirectory(second));
        var recreated = missing.SelectDirectory(second, true);
        recreated.Execute(false, true, false, false, Ignore);
        Check(saved.SequenceEqual((string[])Read(Migration.PreviousValue)), "recovery lost previous owner");
        Refuse(() => Installation.FromDirectory(orphan, root));
        // The uninstaller starts a new process. It must rediscover the tree
        // from the running uninstaller, without the wizard's recovery flag.
        var uninstall = Installation.FromDirectory(second, root);
        Check(!uninstall.NeedsRecovery && uninstall.Existing, "recreated install was not recognized");
        uninstall.Execute(true, false, false, false, Ignore);
        Check(ShellLinks.Read(link).Arguments == "\"" + legacy + "\" watch" && Directory.Exists(first.DesktopLink) &&
            File.Exists(image) && File.ReadAllText(pref) == "kept" && !Directory.Exists(second), "unrelated files after recovery");
        Refuse(() => Installation.FromDirectory(orphan, root));
        Console.WriteLine("PASS disabled follow migration, explicit missing-directory and marker recovery, safe desktop conflict");
    }
}
