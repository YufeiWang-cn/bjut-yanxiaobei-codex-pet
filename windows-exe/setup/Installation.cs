using System;
using System.IO;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Security.Cryptography;
using System.IO.Compression;
using System.Reflection;
using Microsoft.Win32;

namespace YanXiaoBei.Setup;

internal sealed partial class Installation
{
    internal const string Pet = @"Local\YanXiaoBeiCodexPet-4E8F21B3";
    private const string ProductId = "BJUT-YanXiaoBei-4E8F21B3";
    private const string Marker = ".yanxiaobei-install";
    private const string LinkDescription = "BJUT YanXiaoBei - Codex desktop pet";
    private const string RemoveName = "Uninstall.exe";
    private const string LinkName = "燕小北.lnk";
    internal static readonly string TestKey = @"Software\BJUT.YanXiaoBei.Tests\" + Guid.NewGuid().ToString("N");
    internal readonly string Home, Data, Startup, DesktopLink, MenuLink, Exe, RegistryPath;
    private readonly string parent;
    private readonly bool isolated;
    private static readonly string[] Payload =
    {
        "YanXiaoBei.exe", "VERSION.txt", "LICENSE.md", "START-HERE.html",
        @"runtime\LICENSE", @"runtime\node.exe", @"runtime\quota-bridge.js",
        @"runtime\platform-paths.js", @"runtime\activity-state.js",
        @"runtime\Microsoft.NETCore.App-LICENSE.txt", @"runtime\Microsoft.WindowsDesktop.App-LICENSE.txt",
        @"runtime\THIRD-PARTY-NOTICES.TXT"
    };
    private static readonly string[] Files = Payload.Concat(new[] { RemoveName, Marker }).ToArray();

    internal Installation(string isolatedRoot = null, string portableHome = null)
    {
        isolated = isolatedRoot != null;
        string Folder(Environment.SpecialFolder kind)
        {
            string path = isolated ? Path.Combine(isolatedRoot, kind.ToString()) : Environment.GetFolderPath(kind);
            if (string.IsNullOrEmpty(path) || !Path.IsPathRooted(path)) throw new IOException("找不到当前用户的 Windows 文件夹。");
            return Path.GetFullPath(path);
        }
        var local = Folder(Environment.SpecialFolder.LocalApplicationData);
        parent = Path.Combine(local, "Programs");
        Home = Path.Combine(parent, "BJUT-YanXiaoBei");
        if (portableHome != null)
        {
            Home = Path.GetFullPath(portableHome);
            parent = Home; // Stage beside the files even if the drive root is read-only.
        }
        Data = Path.Combine(local, "BJUT-YanXiaoBei");
        Startup = Folder(Environment.SpecialFolder.Startup);
        DesktopLink = Path.Combine(Folder(Environment.SpecialFolder.DesktopDirectory), LinkName);
        MenuLink = Path.Combine(Folder(Environment.SpecialFolder.Programs), LinkName);
        Exe = Path.Combine(Home, Payload[0]);
        RegistryPath = isolated ? TestKey : @"Software\Microsoft\Windows\CurrentVersion\Uninstall\BJUT-YanXiaoBei";
    }

    private static FileAttributes? Info(string path)
    {
        try { return File.GetAttributes(path); }
        catch (FileNotFoundException) { return null; }
        catch (DirectoryNotFoundException) { return null; }
    }

    private static void SafeFolder(string path)
    {
        for (var dir = new DirectoryInfo(path); dir != null; dir = dir.Parent)
            if (Info(dir.FullName) is FileAttributes a &&
                (a & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != FileAttributes.Directory)
                throw new IOException("目录中存在链接或同名文件，操作已停止。\n" + dir.FullName);
    }

    private static bool Regular(string path)
    {
        if (Info(path) is not FileAttributes flags) return false;
        if ((flags & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != 0)
            throw new IOException("发现同名目录或链接，未覆盖。\n" + path);
        return true;
    }

    internal bool Existing
    {
        get
        {
            SafeFolder(Home);
            string marker = Path.Combine(Home, Marker);
            return Regular(marker) && new FileInfo(marker).Length < 128 && File.ReadAllText(marker) == ProductId;
        }
    }

    internal Migration Preferences() => new Migration(Data, Startup, Exe, isolated);

    private bool OwnLink(string file)
    {
        if (!Regular(file)) return false;
        try
        {
            var link = ShellLinks.Read(file);
            return link.Description == LinkDescription && link.Arguments == "" &&
                string.Equals(link.Target, Exe, StringComparison.OrdinalIgnoreCase);
        }
        catch (Exception) { return false; }
    }

    internal bool DesktopDefault => !Existing ? !File.Exists(DesktopLink) : OwnLink(DesktopLink);

    // Registration and ownership must agree. Neither the registry nor a downloaded
    // archive may select a destination, or supply a list of paths to remove.
    private void Preflight(bool uninstall, bool desktop, bool updating = false)
    {
        bool installed = Existing;
        using var key = Registry.CurrentUser.OpenSubKey(RegistryPath);
        if (key != null && (!string.Equals(key.GetValue("InstallLocation") as string, Home, StringComparison.OrdinalIgnoreCase)
            || (string)key.GetValue("ProductId") != ProductId || key.SubKeyCount != 0))
            throw new IOException("系统里存在其他安装记录，未覆盖。请先核对 Windows 已安装的应用。");
        if (!installed && (uninstall || (Directory.Exists(Home) && Directory.EnumerateFileSystemEntries(Home).Any())))
            throw new IOException("无法确认目录属于燕小北安装版。请先备份并移走目录中其他文件。\n" + Home);
        SafeFolder(Path.Combine(Home, "runtime"));
        foreach (var name in Files) Regular(Path.Combine(Home, name));
        if (!updating)
        {
            foreach (var link in new[] { MenuLink, DesktopLink })
            {
                SafeFolder(Path.GetDirectoryName(link));
                if (Regular(link) && !OwnLink(link) && !uninstall && (link == MenuLink || desktop))
                    throw new IOException("已有同名快捷方式，未覆盖。请先将它改名，或取消创建桌面快捷方式。\n" + link);
            }
        }
        if (!uninstall && installed)
        {
            // A damaged or missing stamp must not bypass downgrade protection.
            // Same-version repair can still restore a missing file.
            var desired = ReleaseVersion.Parse(Build.Version) ?? throw new InvalidDataException("安装程序版本无效。");
            string stamp = Path.Combine(Home, "VERSION.txt");
            if (Regular(stamp) && new FileInfo(stamp).Length > 80) throw new IOException("本地版本文件无效。");
            var versions = new[] {
                Regular(stamp) ? File.ReadAllText(stamp).Trim() : null,
                Regular(Exe) ? System.Diagnostics.FileVersionInfo.GetVersionInfo(Exe).ProductVersion : null,
                key?.GetValue("DisplayVersion") as string
            };
            foreach (string value in versions.Where(v => v != null))
            {
                if (ReleaseVersion.Parse(value) is not { } current)
                    throw new IOException("无法核实原安装版本，请先卸载并保留设置。");
                if (current.CompareTo(desired) > 0)
                    throw new IOException("已安装更新版本。请使用对应的安装包，或先卸载并保留设置。");
            }
        }
    }

    private static string Digest(Stream stream)
    {
        using var hash = SHA256.Create();
        return BitConverter.ToString(hash.ComputeHash(stream)).Replace("-", "");
    }

    private static Stream Resource(string name) =>
        Assembly.GetExecutingAssembly().GetManifestResourceStream(name) ?? throw new InvalidDataException("安装包缺少资源，请重新下载。");

    private static void Prepare(string stage, Action<string,int> progress)
    {
        progress("正在校验内置便携包…", 6);
        using var stream = Resource("payload.zip");
        if (Digest(stream) != Build.PayloadHash) throw new InvalidDataException("安装包校验失败，请重新下载。");
        stream.Position = 0;
        using var archive = new ZipArchive(stream, ZipArchiveMode.Read);
        if (archive.Entries.Count != Payload.Length) throw new InvalidDataException("安装内容不完整。");
        Directory.CreateDirectory(Path.Combine(stage, "runtime"));
        for (int i = 0; i < Payload.Length; i++)
        {
            string name = Payload[i];
            var entry = archive.GetEntry("YanXiaoBei-" + Build.Version + "-win-x64/" + name.Replace('\\','/'));
            if (entry == null || entry.Length <= 0) throw new InvalidDataException("安装包中找不到 " + name);
            progress("正在解压程序和运行环境…", 12 + i * 36 / Payload.Length);
            using var input = entry.Open();
            using var output = new FileStream(Path.Combine(stage, name), FileMode.CreateNew, FileAccess.Write, FileShare.None);
            input.CopyTo(output);
            if (output.Length != entry.Length) throw new InvalidDataException("文件写入不完整。" + name);
        }
        if (File.ReadAllText(Path.Combine(stage, "VERSION.txt")).Trim() != Build.Version)
            throw new InvalidDataException("安装包与程序版本不一致。");
        using (var uninstaller = Resource(RemoveName))
        {
            if (Digest(uninstaller) != Build.RemoveHash) throw new InvalidDataException("卸载程序校验失败。");
            uninstaller.Position = 0;
            using var output = new FileStream(Path.Combine(stage, RemoveName), FileMode.CreateNew, FileAccess.Write, FileShare.None);
            uninstaller.CopyTo(output);
        }
        File.WriteAllText(Path.Combine(stage, Marker), ProductId);
    }

    private void Register(bool uninstall, Stack<Action> undo, Migration migration, bool updating)
    {
        using var prior = Registry.CurrentUser.OpenSubKey(RegistryPath);
        var saved = prior?.GetValueNames().Select(name => (name,
            value: prior.GetValue(name, null, RegistryValueOptions.DoNotExpandEnvironmentNames),
            kind: prior.GetValueKind(name))).ToArray();
        prior?.Dispose();
        undo.Push(() =>
        {
            Registry.CurrentUser.DeleteSubKey(RegistryPath, false);
            if (saved == null) return;
            using var restored = Registry.CurrentUser.CreateSubKey(RegistryPath);
            foreach (var item in saved) restored.SetValue(item.name, item.value, item.kind);
        });
        if (uninstall) { Registry.CurrentUser.DeleteSubKey(RegistryPath, false); return; }
        using var key = Registry.CurrentUser.CreateSubKey(RegistryPath);
        if (!updating && !migration.KeepPrevious)
        {
            if (migration.Previous != null)
                key.SetValue(Migration.PreviousValue, migration.Previous, RegistryValueKind.MultiString);
            else key.DeleteValue(Migration.PreviousValue, false);
        }
        key.SetValue("ProductId", ProductId);
        key.SetValue("DisplayName", "燕小北 · Codex 桌宠");
        key.SetValue("DisplayVersion", Build.Version);
        key.SetValue("Publisher", "YufeiWang-cn");
        key.SetValue("InstallLocation", Home);
        key.SetValue("DisplayIcon", "\"" + Exe + "\",0");
        key.SetValue("UninstallString", "\"" + Path.Combine(Home, RemoveName) + "\"");
        key.SetValue("URLInfoAbout", "https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet");
        key.SetValue("EstimatedSize", (int)(Files.Sum(n => new FileInfo(Path.Combine(Home, n)).Length) / 1024));
        key.SetValue("NoModify", 1);
        key.SetValue("NoRepair", 1);
    }

    private void SetLink(string path, bool wanted, Stack<Action> undo, List<string> temporary)
    {
        if (Regular(path))
        {
            if (!OwnLink(path))
            {
                if (wanted) throw new IOException("无法覆盖同名快捷方式。\n" + path);
                return;
            }
            if (wanted) return;
            string backup = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
            File.Move(path, backup);
            temporary.Add(backup);
            undo.Push(() => File.Move(backup, path));
            return;
        }
        if (!wanted) return;
        Directory.CreateDirectory(Path.GetDirectoryName(path));
        var pending = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        temporary.Add(pending);
        ShellLinks.Write(pending, Exe, "", LinkDescription);
        if (!OwnLink(pending)) throw new IOException("快捷方式校验失败。");
        File.Move(pending, path);
        undo.Push(() => { if (!OwnLink(path)) throw new IOException("快捷方式已变化。"); File.Delete(path); });
    }

    private static void RemoveEmpty(string folder)
    {
        try
        {
            SafeFolder(folder);
            if (Directory.Exists(folder) && !Directory.EnumerateFileSystemEntries(folder).Any()) Directory.Delete(folder, false);
        }
        catch (Exception) { /* Keep locked or personal contents. */ }
    }

    internal string FollowResult { get; private set; }

    internal void Execute(bool uninstall, bool follow, bool desktop, bool clear, Action<string,int> progress)
    {
        Migration migration;
        using (var guard = new Mutex(true, isolated ? null : Pet, out var owner))
        {
            if (!owner) throw new IOException("请右键正在运行的燕小北，选择“关闭桌宠”后重试。无需关闭 Codex。");
            try { migration = Change(uninstall, follow, desktop, clear, progress); }
            finally { guard.ReleaseMutex(); }
        }
        // The named mutex must be closed, not just released, before launching the old pet.
        if (uninstall && migration.Previous != null) progress("正在恢复旧版跟随启动…", 95);
        FollowResult = uninstall ? migration.ResumePrevious() : migration.FollowResult;
        progress("已完成", 100);
    }

    private Migration Change(bool uninstall, bool follow, bool desktop, bool clear, Action<string,int> progress,
        Action prepared = null, Action startNew = null)
    {
        bool updating = prepared != null;
        bool portable = updating && parent == Home;
        if (!portable) Preflight(uninstall, desktop, updating);
        var migration = Preferences();
        var undo = new Stack<Action>();
        var temporary = new List<string>();
        var stage = Path.Combine(parent, ".yanxiaobei-" + Guid.NewGuid().ToString("N"));
        bool keepBackup = false;
        Directory.CreateDirectory(stage);
        try
        {
            if (!uninstall)
            {
                Prepare(stage, progress);
                if (System.Diagnostics.FileVersionInfo.GetVersionInfo(Path.Combine(stage, Payload[0])).ProductVersion != Build.Version)
                    throw new InvalidDataException("内置桌宠与安装包的版本不一致。");
            }
            if (updating)
            {
                prepared();
                migration.PauseForUpdate();
            }
            progress("正在核对个人设置和跟随入口…", 52);
            if (uninstall)
            {
                using var key = Registry.CurrentUser.OpenSubKey(RegistryPath);
                var previous = key?.GetValue(Migration.PreviousValue, null, RegistryValueOptions.DoNotExpandEnvironmentNames);
                migration.Uninstall(clear, previous == null ? null : previous as string[] ?? Array.Empty<string>());
            }
            else if (!updating) migration.Install(follow);
            SafeFolder(Home);
            if (!uninstall) Directory.CreateDirectory(Path.Combine(Home, "runtime"));
            progress(uninstall ? "正在移除程序文件…" : "正在安装程序文件…", 68);
            // Move only known program files. Keep sibling folders, notes and other user files in place.
            foreach (string name in portable ? Payload : Files)
            {
                string dest = Path.Combine(Home, name);
                SafeFolder(Path.GetDirectoryName(dest));
                if (Regular(dest))
                {
                    var backup = Path.Combine(stage, Guid.NewGuid().ToString("N"));
                    try { MoveWithRetry(dest, backup); }
                    catch (IOException e) { throw new IOException("文件被占用，请关闭相关程序后重试。\n" + name, e); }
                    temporary.Add(backup);
                    undo.Push(() => MoveWithRetry(backup, dest));
                }
                if (!uninstall)
                {
                    var incoming = Path.Combine(stage, name);
                    File.Move(incoming, dest);
                    undo.Push(() => MoveWithRetry(dest, incoming));
                }
            }
            progress("正在更新快捷方式和系统应用列表…", 80);
            if (!updating)
            {
                SetLink(MenuLink, !uninstall, undo, temporary);
                SetLink(DesktopLink, !uninstall && desktop, undo, temporary);
            }
            if (!portable) Register(uninstall, undo, migration, updating);
            progress("正在确认更改…", 90);
            startNew?.Invoke();
            migration.Commit();
        }
        catch (Exception original)
        {
            var errors = new List<Exception>();
            while (undo.Count > 0)
            {
                try { undo.Pop()(); } catch (Exception ex) { errors.Add(ex); }
            }
            try { migration.Rollback(); } catch (Exception ex) { errors.Add(ex); }
            if (errors.Count != 0)
            {
                keepBackup = true;
                throw new RestoreFailure("恢复未完成，请保留以下备份和设置目录中的临时文件。\n" + stage + "\n" + original.Message, original);
            }
            RemoveEmpty(Path.Combine(Home, "runtime"));
            RemoveEmpty(Home);
            throw;
        }
        finally
        {
            if (!keepBackup)
            {
                foreach (string path in temporary.Concat(Files.Select(n => Path.Combine(stage, n))))
                {
                    try { SafeFolder(Path.GetDirectoryName(path)); if (Regular(path)) File.Delete(path); }
                    catch (Exception) { /* A locked backup stays outside the application. */ }
                }
                RemoveEmpty(Path.Combine(stage, "runtime"));
                RemoveEmpty(stage);
            }
        }
        if (uninstall) { RemoveEmpty(Path.Combine(Home, "runtime")); RemoveEmpty(Home); }
        return migration;
    }
}
