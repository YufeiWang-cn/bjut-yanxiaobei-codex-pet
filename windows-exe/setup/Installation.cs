using System;
using System.IO;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Security.Cryptography;
using System.IO.Compression;
using System.Reflection;
using Microsoft.Win32;
using static YanXiaoBei.Setup.InstallIdentity;

namespace YanXiaoBei.Setup;

internal sealed partial class Installation
{
    internal const string Pet = @"Local\YanXiaoBeiCodexPet-4E8F21B3";
    internal const string FolderName = "BJUT-YanXiaoBei";
    private const string LinkDescription = InstallIdentity.Description;
    private const string RemoveName = "Uninstall.exe";
    private const string LinkName = "燕小北.lnk";
    internal static readonly string TestKey = @"Software\BJUT.YanXiaoBei.Tests\" + Guid.NewGuid().ToString("N");
    internal readonly string Home, Data, Startup, DesktopLink, MenuLink, Exe, RegistryPath;
    private readonly string parent;
    private readonly bool isolated, recovery;
    private readonly string testRoot, defaultHome, priorHome;
    private readonly Installation source;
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
        : this(isolatedRoot, portableHome, null, null, null) { }

    private Installation(string isolatedRoot, string portableHome, string destination, string registered, Installation original,
        bool recovery = false)
    {
        isolated = isolatedRoot != null;
        testRoot = isolatedRoot;
        this.recovery = recovery;
        source = original;
        string Folder(Environment.SpecialFolder kind)
        {
            string path = isolated ? Path.Combine(isolatedRoot, kind.ToString()) : Environment.GetFolderPath(kind);
            if (string.IsNullOrEmpty(path) || !Path.IsPathRooted(path)) throw new IOException(UiText.Get("找不到当前用户的 Windows 文件夹。"));
            return Path.GetFullPath(path);
        }
        var local = Folder(Environment.SpecialFolder.LocalApplicationData);
        defaultHome = Path.Combine(local, "Programs", FolderName);
        Home = destination ?? defaultHome;
        parent = Path.GetDirectoryName(Home);
        priorHome = Same(Home, registered) ? null : registered;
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
        RegistryPath = isolated ? TestKey : InstallIdentity.Key;
    }

    internal bool Existing
    {
        get
        {
            SafeFolder(Home);
            return ReadId(Home) != null;
        }
    }

    private string PriorExe => priorHome == null ? null : Path.Combine(priorHome, Payload[0]);
    internal Migration Preferences() => new Migration(Data, Startup, Exe, isolated, PriorExe);

    private bool OwnLink(string file)
    {
        if (!Regular(file)) return false;
        try
        {
            var link = ShellLinks.Read(file);
            return link.Description == LinkDescription && link.Arguments == "" &&
                (Same(link.Target, Exe) || Same(link.Target, PriorExe));
        }
        catch (Exception) { return false; }
    }

    internal bool DesktopDefault => UsableShortcut(DesktopLink) && (OwnLink(DesktopLink) || (!Existing && !File.Exists(DesktopLink)));

    // Both ends of a move are checked again after staging the new payload.
    private void Preflight(bool uninstall, bool desktop, bool updating = false, string staging = null)
    {
        ValidateDirectory(Home);
        bool installed = Existing;
        using var key = Registry.CurrentUser.OpenSubKey(RegistryPath);
        string registered = Location(key);
        if (recovery)
        {
            if (installed || uninstall || updating || !Same(registered, priorHome ?? Home) || ReadId(registered) != null ||
                ReleaseVersion.Parse(key.GetValue("DisplayVersion") as string) is not { } prior ||
                ReleaseVersion.Parse(Build.Version) is not { } target || prior.CompareTo(target) > 0)
                throw new IOException(UiText.Get("不能重建安装记录。请核对原安装位置和版本。"));
        }
        else if (source != null)
        {
            if (installed || uninstall || updating || !Same(registered, source.Home) || !source.Existing)
                throw new IOException(UiText.Get("原安装目录或目标已变化。请重新打开安装程序。"));
            source.Preflight(false, desktop);
        }
        else if (installed)
        {
            if (!Same(registered, priorHome ?? Home)) throw new IOException(UiText.Get("安装记录已变化，请重新打开安装程序。"));
            Verify(Home, registered, key, defaultHome);
        }
        else if (key != null)
            throw new IOException(UiText.Get("未找到原安装。若已移动，请选择移动后的完整安装目录，或从新位置启动桌宠。"));
        if (!installed && (uninstall || (Directory.Exists(Home) && Directory.EnumerateFileSystemEntries(Home).Any(p => !Same(p, staging)))))
            throw new IOException(UiText.Get("无法确认目录属于燕小北安装版。请先备份并移走目录中其他文件。\n") + Home);
        SafeFolder(Path.Combine(Home, "runtime"));
        foreach (var name in Files) Regular(Path.Combine(Home, name));
        if (!updating)
        {
            foreach (var link in new[] { MenuLink, DesktopLink })
            {
                if (link == DesktopLink && (!desktop || uninstall) && !UsableShortcut(link)) continue;
                SafeFolder(Path.GetDirectoryName(link));
                if (Regular(link) && !OwnLink(link) && !uninstall && (link == MenuLink || desktop))
                    throw new IOException(UiText.Get("已有同名快捷方式，未覆盖。请先将它改名，或取消创建桌面快捷方式。\n") + link);
            }
        }
        if (!uninstall && installed)
        {
            // A damaged or missing stamp must not bypass downgrade protection.
            // Same-version repair can still restore a missing file.
            var desired = ReleaseVersion.Parse(Build.Version) ?? throw new InvalidDataException(UiText.Get("安装程序版本无效。"));
            string stamp = Path.Combine(Home, "VERSION.txt");
            if (Regular(stamp) && new FileInfo(stamp).Length > 80) throw new IOException(UiText.Get("本地版本文件无效。"));
            var versions = new[] {
                Regular(stamp) ? File.ReadAllText(stamp).Trim() : null,
                Regular(Exe) ? System.Diagnostics.FileVersionInfo.GetVersionInfo(Exe).ProductVersion : null,
                key?.GetValue("DisplayVersion") as string
            };
            foreach (string value in versions.Where(v => v != null))
            {
                if (ReleaseVersion.Parse(value) is not { } current)
                    throw new IOException(UiText.Get("无法核实原安装版本，请先卸载并保留设置。"));
                if (current.CompareTo(desired) > 0)
                    throw new IOException(UiText.Get("已安装更新版本。请使用对应的安装包，或先卸载并保留设置。"));
            }
        }
    }

    private static string Digest(Stream stream)
    {
        using var hash = SHA256.Create();
        return BitConverter.ToString(hash.ComputeHash(stream)).Replace("-", "");
    }

    private static Stream Resource(string name) =>
        Assembly.GetExecutingAssembly().GetManifestResourceStream(name) ?? throw new InvalidDataException(UiText.Get("安装包缺少资源，请重新下载。"));

    private void Prepare(string stage, Action<string,int> progress)
    {
        progress(UiText.Get("正在校验内置便携包…"), 6);
        using var stream = Resource("payload.zip");
        if (Digest(stream) != Build.PayloadHash) throw new InvalidDataException(UiText.Get("安装包校验失败，请重新下载。"));
        stream.Position = 0;
        using var archive = new ZipArchive(stream, ZipArchiveMode.Read);
        if (archive.Entries.Count != Payload.Length) throw new InvalidDataException(UiText.Get("安装内容不完整。"));
        Directory.CreateDirectory(Path.Combine(stage, "runtime"));
        for (int i = 0; i < Payload.Length; i++)
        {
            string name = Payload[i];
            var entry = archive.GetEntry("YanXiaoBei-" + Build.Version + "-win-" + Build.Arch + "/" + name.Replace('\\','/'));
            if (entry == null || entry.Length <= 0) throw new InvalidDataException(UiText.Get("安装包中找不到 ") + name);
            progress(UiText.Get("正在解压程序和运行环境…"), 12 + i * 36 / Payload.Length);
            using var input = entry.Open();
            using var output = new FileStream(Path.Combine(stage, name), FileMode.CreateNew, FileAccess.Write, FileShare.None);
            input.CopyTo(output);
            if (output.Length != entry.Length) throw new InvalidDataException(UiText.Get("文件写入不完整。") + name);
        }
        if (File.ReadAllText(Path.Combine(stage, "VERSION.txt")).Trim() != Build.Version)
            throw new InvalidDataException(UiText.Get("安装包与程序版本不一致。"));
        using (var uninstaller = Resource(RemoveName))
        {
            if (Digest(uninstaller) != Build.RemoveHash) throw new InvalidDataException(UiText.Get("卸载程序校验失败。"));
            uninstaller.Position = 0;
            using var output = new FileStream(Path.Combine(stage, RemoveName), FileMode.CreateNew, FileAccess.Write, FileShare.None);
            uninstaller.CopyTo(output);
        }
        string id = ReadId(source?.Home ?? Home);
        if (string.IsNullOrEmpty(id)) id = Guid.NewGuid().ToString("N");
        File.WriteAllText(Path.Combine(stage, Marker), Product + "\n" + id);
    }

    private void Register(bool uninstall, Stack<Action> undo)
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
        key.DeleteValue(Migration.PreviousValue, false);
        key.SetValue("ProductId", Product);
        key.SetValue("InstallationId", ReadId(Home) ?? throw new IOException(UiText.Get("安装标记不完整。")));
        key.SetValue("DisplayName", UiText.Get("燕小北 · Codex 桌宠"));
        key.SetValue("DisplayVersion", Build.Version);
        key.SetValue("Publisher", "YufeiWang-cn");
        WritePaths(key, Home);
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
                if (wanted) throw new IOException(UiText.Get("无法覆盖同名快捷方式。\n") + path);
                return;
            }
            if (wanted && Same(ShellLinks.Read(path).Target, Exe)) return;
            string backup = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
            File.Move(path, backup);
            temporary.Add(backup);
            undo.Push(() => File.Move(backup, path));
        }
        if (!wanted) return;
        Directory.CreateDirectory(Path.GetDirectoryName(path));
        var pending = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        temporary.Add(pending);
        ShellLinks.Write(pending, Exe, "", LinkDescription);
        if (!OwnLink(pending)) throw new IOException(UiText.Get("快捷方式校验失败。"));
        File.Move(pending, path);
        undo.Push(() => { if (!OwnLink(path)) throw new IOException(UiText.Get("快捷方式已变化。")); File.Delete(path); });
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

    private static List<string> RemoveTemporary(IEnumerable<string> files, Action<string,int> progress)
    {
        // A watcher can release its mutex before Windows unmaps its image.
        // Only retry this transaction's busy files. Never discover other backups
        // by scanning Home, or delete a changed file during the grace period.
        var pending = files.ToList();
        var skipped = new List<string>();
        var seen = new Dictionary<string, (long, DateTime, DateTime)>();
        var clock = System.Diagnostics.Stopwatch.StartNew();
        for (int attempt = 0; ; attempt++)
        {
            pending.RemoveAll(path =>
            {
                try
                {
                    SafeFolder(Path.GetDirectoryName(path));
                    if (!Regular(path)) return true;
                    var item = new FileInfo(path);
                    var stamp = (item.Length, item.CreationTimeUtc, item.LastWriteTimeUtc);
                    if (seen.TryGetValue(path, out var previous) && stamp != previous)
                    {
                        skipped.Add(path);
                        return true;
                    }
                    seen[path] = stamp;
                    File.Delete(path);
                }
                catch (Exception e) when ((e is IOException || e is UnauthorizedAccessException) &&
                                          (e.HResult & 0xffff) is 5 or 32 or 33 or 1224) { return false; }
                catch (Exception) { skipped.Add(path); }
                return true;
            });
            if (pending.Count == 0) return skipped;
            long remaining = 12000 - clock.ElapsedMilliseconds;
            if (remaining <= 0)
            {
                skipped.AddRange(pending);
                return skipped;
            }
            if (attempt == 0 && progress != null)
            {
                // Cleanup runs after commit. A closing wizard must not turn a
                // successful replacement into a failure or prevent cleanup.
                try { progress(UiText.Get("正在等待 Windows 释放旧文件…"), 96); }
                catch (Exception) { }
            }
            Thread.Sleep((int)Math.Min(remaining, Math.Min(500, 100 + attempt * 50)));
        }
    }

    internal void Execute(bool uninstall, bool follow, bool desktop, bool clear, Action<string,int> progress, Action saveLanguage = null)
    {
        using (var guard = new Mutex(true, isolated ? null : Pet, out var owner))
        {
            if (!owner) throw new IOException(UiText.Get("请右键正在运行的燕小北，选择“关闭桌宠”后重试。无需关闭 Codex。"));
            try
            {
                Change(uninstall, follow, desktop, clear, progress);
                // Keep the single-instance lock until the requested language has been written.
                if (!clear) saveLanguage?.Invoke();
            }
            finally { guard.ReleaseMutex(); }
        }
        progress(UiText.Get("已完成"), 100);
    }

    private void Change(bool uninstall, bool follow, bool desktop, bool clear, Action<string,int> progress,
        Action prepared = null, Action startNew = null)
    {
        bool updating = prepared != null;
        bool portable = updating && parent == Home;
        if (!portable) Preflight(uninstall, desktop, updating);
        var migration = Preferences();
        var undo = new Stack<Action>();
        var temporary = new List<string>();
        // The user may select a writable folder whose parent is read-only.
        bool hadHome = Directory.Exists(Home), hadRuntime = Directory.Exists(Path.Combine(Home, "runtime"));
        var stage = Path.Combine(hadHome ? Home : parent, ".yanxiaobei-" + Guid.NewGuid().ToString("N").Substring(0, 20));
        var oldBackup = source == null ? null : Path.Combine(source.Home, ".yanxiaobei-" + Guid.NewGuid().ToString("N"));
        bool keepBackup = false, committed = false;
        List<string> leftovers = null;
        Directory.CreateDirectory(stage);
        try
        {
            if (!uninstall)
            {
                Prepare(stage, progress);
                if (System.Diagnostics.FileVersionInfo.GetVersionInfo(Path.Combine(stage, Payload[0])).ProductVersion != Build.Version)
                    throw new InvalidDataException(UiText.Get("内置桌宠与安装包的版本不一致。"));
            }
            if (updating)
            {
                prepared();
                if (!portable) Preflight(false, false, true);
                migration.PauseForUpdate();
            }
            else if (!uninstall) Preflight(false, desktop, staging: stage);
            progress(UiText.Get("正在核对个人设置和跟随入口…"), 52);
            if (uninstall) migration.Uninstall(clear);
            else if (!updating) migration.Install(follow);
            SafeFolder(Home);
            if (!uninstall) Directory.CreateDirectory(Path.Combine(Home, "runtime"));
            progress(uninstall ? UiText.Get("正在移除程序文件…") : UiText.Get("正在安装程序文件…"), 68);
            source?.StageOriginal(oldBackup, undo, temporary);
            // Move only known program files. Keep sibling folders, notes and other user files in place.
            foreach (string name in portable ? Payload : Files)
            {
                string dest = Path.Combine(Home, name);
                SafeFolder(Path.GetDirectoryName(dest));
                if (Regular(dest))
                {
                    if (source != null) throw new IOException(UiText.Get("迁移目标目录已变化，请重新选择空文件夹。"));
                    var backup = Path.Combine(stage, Guid.NewGuid().ToString("N"));
                    try { MoveWithRetry(dest, backup); }
                    catch (IOException e) { throw new IOException(UiText.Get("文件被占用，请关闭相关程序后重试。\n") + name, e); }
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
            progress(UiText.Get("正在更新快捷方式和系统应用列表…"), 80);
            if (!updating)
            {
                SetLink(MenuLink, !uninstall, undo, temporary);
                if ((!uninstall && desktop) || UsableShortcut(DesktopLink))
                    SetLink(DesktopLink, !uninstall && desktop, undo, temporary);
            }
            else if (priorHome != null)
            {
                foreach (string path in new[] { MenuLink, DesktopLink })
                {
                    if (path == DesktopLink && !UsableShortcut(path)) continue;
                    SafeFolder(Path.GetDirectoryName(path));
                    if (OwnLink(path)) SetLink(path, true, undo, temporary);
                }
            }
            if (!portable) Register(uninstall, undo);
            progress(UiText.Get("正在确认更改…"), 90);
            startNew?.Invoke();
            migration.Commit();
            committed = true;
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
                throw new RestoreFailure(UiText.Get("恢复未完成，请保留以下备份和设置目录中的临时文件。\n") +
                    stage + (oldBackup == null ? "" : "\n" + oldBackup) + "\n" + original.Message, original);
            }
            if (!hadRuntime) RemoveEmpty(Path.Combine(Home, "runtime"));
            if (!hadHome) RemoveEmpty(Home);
            throw;
        }
        finally
        {
            if (!keepBackup)
            {
                leftovers = RemoveTemporary(temporary.Concat(Files.Select(n => Path.Combine(stage, n))),
                    committed ? progress : null);
                RemoveEmpty(Path.Combine(stage, "runtime"));
                RemoveEmpty(stage);
                if (oldBackup != null) RemoveEmpty(oldBackup);
            }
        }
        if (uninstall) { RemoveEmpty(Path.Combine(Home, "runtime")); RemoveEmpty(Home); }
        if (source != null) { RemoveEmpty(Path.Combine(source.Home, "runtime")); RemoveEmpty(source.Home); }
        if (!isolated && leftovers?.Count > 0)
        {
            try
            {
                System.Windows.MessageBox.Show(UiText.Get("操作已完成。以下临时文件仍被占用或已发生变化，已保留。请在关闭相关程序后核对。\n\n") +
                    string.Join("\n", leftovers), UiText.Get("燕小北 · 临时文件"), System.Windows.MessageBoxButton.OK,
                    System.Windows.MessageBoxImage.Information);
            }
            catch (Exception) { /* A notification failure cannot undo a committed install. */ }
        }
    }
}
