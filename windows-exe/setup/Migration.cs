using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;

namespace YanXiaoBei.Setup;

// All Windows versions share this per-user directory. Never parse/reserialize
// preferences during migration. Preserve unknown fields, encoding and timestamps.
internal sealed partial class Migration
{
    private const string Description = "Start BJUT YanXiaoBei when Codex Desktop opens";
    private const string Watcher = @"Local\YanXiaoBeiCodexWatcher-4E8F21B3";
    private static readonly string[] Settings =
        { "badge-position.json", "ui-settings.json", "update-preferences.json", "bridge-state.json" };

    private readonly string data, startup, shortcut, enabled, configured, exe, priorExe;
    private readonly bool isolated;
    private readonly Dictionary<string, string> backups = new();
    private readonly Dictionary<string, byte[]> created = new();
    private bool removeEmptyData, createdData;

    internal bool FollowDefault { get; }
    internal string Summary { get; }

    internal Migration(string dataDir, string startupDir, string exePath, bool isolated, string priorExe = null)
    {
        data = Path.GetFullPath(dataDir);
        startup = Path.GetFullPath(startupDir);
        exe = Path.GetFullPath(exePath);
        this.priorExe = priorExe;
        this.isolated = isolated;
        shortcut = Path.Combine(startup, "BJUT-YanXiaoBei-Codex.lnk");
        enabled = Path.Combine(data, "autostart-enabled.flag");
        configured = Path.Combine(data, "autostart-configured.flag");

        CheckDirectory(data);
        // Before autostart-configured.flag existed, any nonempty data directory
        // without the enabled marker represented a user who had disabled follow.
        bool existing = Directory.Exists(data) && Directory.EnumerateFileSystemEntries(data).Any();
        FollowDefault = PlainFile(enabled) || !existing;
        Summary = !existing ? "未检测到旧设置。" :
            FollowDefault ? "已检测到个人设置，原来已开启跟随。" : "已检测到个人设置，原来已关闭跟随。";
    }

    private static FileAttributes? Attributes(string path)
    {
        try { return File.GetAttributes(path); }
        catch (FileNotFoundException) { return null; }
        catch (DirectoryNotFoundException) { return null; }
    }

    private static void CheckDirectory(string path)
    {
        var current = new DirectoryInfo(path);
        if (current.Parent == null) throw new IOException("设置或启动目录不能是磁盘根目录。");
        for (; current != null; current = current.Parent)
        {
            var a = Attributes(current.FullName);
            if (a.HasValue && (a.Value & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != FileAttributes.Directory)
                throw new IOException("设置或启动目录包含链接或同名文件，已停止操作。");
        }
    }

    private static bool PlainFile(string path)
    {
        var a = Attributes(path);
        if (!a.HasValue) return false;
        if ((a.Value & (FileAttributes.ReparsePoint | FileAttributes.Directory)) != 0)
            throw new IOException("检测到链接或同名目录，未改动该项。" + Path.GetFileName(path));
        return true;
    }

    private enum Link { Absent, Installed, OtherPet, Foreign }
    private Link Inspect(string path) => Inspect(path, out _);

    private Link Inspect(string path, out string entry)
    {
        entry = null;
        if (!PlainFile(path)) return Link.Absent;
        try
        {
            var (target, args, description) = ShellLinks.Read(path);
            if (description != Description) return Link.Foreign;
            if (args == "--watch" && Path.IsPathRooted(target) &&
                string.Equals(Path.GetFileName(target), "YanXiaoBei.exe", StringComparison.OrdinalIgnoreCase))
            {
                entry = target;
                return string.Equals(target, exe, StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(target, priorExe, StringComparison.OrdinalIgnoreCase) ? Link.Installed : Link.OtherPet;
            }
            if (string.Equals(target, Path.Combine(Environment.SystemDirectory, "wscript.exe"), StringComparison.OrdinalIgnoreCase)
                && args.StartsWith("\"", StringComparison.Ordinal)
                && args.EndsWith("\\windows-companion\\Start.vbs\" watch", StringComparison.OrdinalIgnoreCase)
                && args.IndexOf('"', 1) == args.Length - 7 && Path.IsPathRooted(args.Substring(1, args.Length - 8)))
            {
                entry = args.Substring(1, args.Length - 8);
                return Link.OtherPet;
            }
        }
        catch (Exception ex) when (ex is COMException or IOException or ArgumentException) { }
        return Link.Foreign;
    }

    private static string TempFor(string path) =>
        Path.Combine(Path.GetDirectoryName(path), ".yanxiaobei-" + Guid.NewGuid().ToString("N") + ".tmp");

    // Same-directory renames avoid reading account/cache contents and preserve
    // file security/metadata on rollback. No recursive data directory removal.
    private void Stage(string path)
    {
        if (!PlainFile(path)) return;
        if ((File.GetAttributes(path) & FileAttributes.ReadOnly) != 0)
            throw new IOException("请先取消该文件的只读属性。" + Path.GetFileName(path));
        string pending = TempFor(path);
        File.Move(path, pending);
        backups.Add(path, pending);
    }

    private void StageLink(Link expected)
    {
        Stage(shortcut);
        if (!backups.TryGetValue(shortcut, out string pending) || Inspect(pending) != expected)
            throw new IOException("跟随启动入口已变化，请重新操作。");
    }

    private void Restore(string path)
    {
        if (!backups.TryGetValue(path, out string pending)) return;
        CheckDirectory(Path.GetDirectoryName(path));
        if (!PlainFile(pending)) throw new IOException("原设置备份不可用。" + Path.GetFileName(path));
        File.Move(pending, path);
        backups.Remove(path);
    }

    private void AddMarker(string path)
    {
        using (new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None)) { }
        created.Add(path, Array.Empty<byte>());
    }

    private void AddShortcut(string previous = null)
    {
        Directory.CreateDirectory(startup);
        string pending = TempFor(shortcut);
        try
        {
            var start = WatchCommand(previous ?? exe);
            ShellLinks.Write(pending, start.FileName, start.Arguments, Description, true, start.WorkingDirectory);
            if (Inspect(pending, out var target) != (previous == null ? Link.Installed : Link.OtherPet) ||
                !string.Equals(target, previous ?? exe, StringComparison.OrdinalIgnoreCase))
                throw new IOException("无法验证新的跟随启动入口。");
            var bytes = File.ReadAllBytes(pending);
            File.Move(pending, shortcut);
            created.Add(shortcut, bytes);
        }
        finally { File.Delete(pending); }
    }

    private void PauseWatcher()
    {
        // Both script and portable watchers check this flag every two seconds.
        // Never stop processes by name. Do not start a watcher until after commit.
        Stage(enabled);
        if (!isolated) WaitForWatcher(Watcher, 12000);
    }

    internal static void WaitForWatcher(string name, int timeoutMilliseconds)
    {
        var clock = Stopwatch.StartNew();
        while (Mutex.TryOpenExisting(name, out var watcher))
        {
            watcher.Dispose();
            if (clock.ElapsedMilliseconds >= timeoutMilliseconds)
                throw new IOException("原跟随程序尚未退出。请在旧版关闭“跟随 Codex 启动”，稍后重试。");
            Thread.Sleep(125);
        }
    }

    internal void PauseForUpdate()
    {
        CheckDirectory(startup);
        if (Inspect(shortcut, out string target) != Link.Installed) return;
        PauseWatcher();
        if (!string.Equals(target, exe, StringComparison.OrdinalIgnoreCase))
        {
            StageLink(Link.Installed);
            AddShortcut();
        }
        Restore(enabled);
    }

    internal void Install(bool follow)
    {
        CheckDirectory(data);
        CheckDirectory(startup);
        foreach (var name in Settings) PlainFile(Path.Combine(data, name));
        bool chosen = PlainFile(configured);
        Link link = Inspect(shortcut, out string target);
        bool redirect = link == Link.Installed && !string.Equals(target, exe, StringComparison.OrdinalIgnoreCase);
        if (link == Link.Foreign && follow)
            throw new IOException("启动目录已有同名的其他快捷方式，未覆盖。请取消勾选跟随或先移走冲突项。");
        createdData = !Directory.Exists(data);
        Directory.CreateDirectory(data);
        PauseWatcher();
        if (link == Link.OtherPet || (link == Link.Installed && !follow) || redirect) StageLink(link);
        // A disabled watcher is a preference, not a reason to discard the
        // install's prior owner. Only a new takeover supersedes that backup.
        KeepPrevious = !(follow && link == Link.OtherPet && backups.ContainsKey(enabled));
        if (follow && link == Link.OtherPet && backups.ContainsKey(enabled))
        {
            Inspect(backups[shortcut], out var entry);
            Previous = Capture(entry);
            if (Previous == null)
                FollowResult = "未能核实旧版跟随入口，无法备份。卸载后如需切回，请在旧版中关闭跟随，等待 3 秒再开启。";
        }
        if (follow && (link != Link.Installed || redirect)) AddShortcut();
        if (!chosen) AddMarker(configured);
        if (follow)
        {
            if (backups.ContainsKey(enabled)) Restore(enabled);
            else AddMarker(enabled);
        }
    }

    internal void Uninstall(bool clear, string[] previous = null)
    {
        CheckDirectory(data);
        CheckDirectory(startup);
        Link link = Inspect(shortcut);
        // The user may already have switched follow back to a portable/script
        // installation. Its shortcut and live follow setting belong to that copy.
        if (link != Link.OtherPet)
        {
            PauseWatcher();
            if (link == Link.Installed)
            {
                StageLink(link);
                if (!clear && backups.ContainsKey(enabled))
                {
                    if (previous == null)
                        FollowResult = "无旧版跟随记录。如需切回旧版，请在旧版关闭跟随，等待 3 秒再开启。";
                    else if (Matches(previous))
                    {
                        AddShortcut(previous[0]);
                        Previous = previous;
                    }
                    else FollowResult = "旧版文件已变化或无法核实。请在旧版中关闭跟随，等待 3 秒再开启。";
                }
            }
            if (clear) Stage(configured);
            else Restore(enabled);
        }
        if (!clear) return;
        foreach (var name in Settings) Stage(Path.Combine(data, name));
        removeEmptyData = true;
    }

    private void RemoveEmptyData()
    {
        CheckDirectory(data);
        if (Directory.Exists(data) && !Directory.EnumerateFileSystemEntries(data).Any()) Directory.Delete(data, false);
    }

    internal void Rollback()
    {
        var failures = new List<Exception>();
        void Attempt(Action restore)
        {
            try { restore(); }
            catch (Exception ex) { failures.Add(ex); }
        }
        foreach (var pair in created)
        {
            Attempt(() =>
            {
                CheckDirectory(Path.GetDirectoryName(pair.Key));
                if (!PlainFile(pair.Key)) return;
                if (new FileInfo(pair.Key).Length != pair.Value.Length || !File.ReadAllBytes(pair.Key).SequenceEqual(pair.Value))
                    throw new IOException("文件在安装过程中已变化，未覆盖。" + Path.GetFileName(pair.Key));
                File.Delete(pair.Key);
            });
        }
        created.Clear();
        foreach (string path in backups.Keys.ToArray()) Attempt(() => Restore(path));
        if (createdData) Attempt(RemoveEmptyData);
        if (failures.Count > 0) throw new AggregateException("部分设置未能恢复，请保留设置目录和启动目录中的临时备份。", failures);
    }

    internal void Commit()
    {
        foreach (string file in backups.Values)
        {
            try
            {
                CheckDirectory(Path.GetDirectoryName(file));
                if (PlainFile(file)) File.Delete(file);
            }
            catch (Exception) { /* A locked backup must not undo the committed install. */ }
        }
        backups.Clear();
        created.Clear();
        if (removeEmptyData)
        {
            try { RemoveEmptyData(); }
            catch (Exception) { /* Leave a nonempty or locked directory intact. */ }
        }
    }
}
