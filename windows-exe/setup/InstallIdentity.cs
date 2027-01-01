#nullable disable
using System;
using System.IO;
using System.Diagnostics;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace YanXiaoBei.Setup;

// Shared by the foreground EXE, Setup and Uninstall. A copied marker alone
// cannot transfer ownership while the registered directory is still present.
internal static class InstallIdentity
{
    internal const string Product = "BJUT-YanXiaoBei-4E8F21B3";
    internal const string Marker = ".yanxiaobei-install";
    internal const string Key = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\BJUT-YanXiaoBei";
    internal const string Description = "BJUT YanXiaoBei - Codex desktop pet";
    internal const string SetupMutex = @"Local\YanXiaoBeiSetup-4E8F21B3";

    internal static bool Same(string a, string b) => string.Equals(a, b, StringComparison.OrdinalIgnoreCase);
    internal static bool Contains(string parent, string path) =>
        Same(parent, path) || path.StartsWith(parent + "\\", StringComparison.OrdinalIgnoreCase);

    internal static FileAttributes? Info(string path)
    {
        try { return File.GetAttributes(path); }
        catch (FileNotFoundException) { return null; }
        catch (DirectoryNotFoundException) { return null; }
    }

    internal static void SafeFolder(string path)
    {
        for (var dir = new DirectoryInfo(path); dir != null; dir = dir.Parent)
            if (Info(dir.FullName) is FileAttributes a &&
                (a & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != FileAttributes.Directory)
                throw new IOException(UiText.Get("目录中存在链接或同名文件，操作已停止。\n") + dir.FullName);
    }

    internal static bool Regular(string path)
    {
        if (Info(path) is not FileAttributes flags) return false;
        if ((flags & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != 0)
            throw new IOException(UiText.Get("发现同名目录或链接，未覆盖。\n") + path);
        return true;
    }

    internal static string LocalDirectory(string input)
    {
        string path = input?.Replace('/', '\\').TrimEnd('\\');
        if (string.IsNullOrEmpty(path) || !Regex.IsMatch(path, @"\A[A-Za-z]:\\") || path.Length < 4 ||
            path.Substring(3).IndexOf(':') >= 0 || path.IndexOfAny(Path.GetInvalidPathChars()) >= 0)
            throw new IOException(UiText.Get("请指定本机磁盘上的独立文件夹，例如 D:\\应用\\燕小北。"));
        foreach (var name in path.Substring(3).Split('\\'))
            if (name.Length == 0 || name.TrimEnd(' ', '.') != name || name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 ||
                Regex.IsMatch(name, @"^(CON|PRN|AUX|NUL|COM[0-9¹²³]|LPT[0-9¹²³]) *(\.|$)", RegexOptions.IgnoreCase))
                throw new IOException(UiText.Get("安装路径中有无效的文件夹名称。请重新选择目录。"));
        var disk = new DriveInfo(path.Substring(0, 3));
        if (!disk.IsReady) throw new IOException(UiText.Get("安装磁盘不可用。请先重新连接磁盘并确认盘符。\n") + disk.Name);
        if (!Same(path, Path.GetFullPath(path)) || disk.DriveType != DriveType.Fixed)
            throw new IOException(UiText.Get("请选择本机固定磁盘上的完整路径。"));
        SafeFolder(path);
        return path;
    }

    internal static string Destination(string input, string data, string startup, string menu, string desktop)
    {
        string path = LocalDirectory(input);
        if (path.Length > 172)
            throw new IOException(UiText.Get("安装路径过长。请使用更短的路径，为更新和回滚留出空间。"));
        if (Contains(path, data) || Contains(data, path) || Contains(path, startup) || Contains(startup, path) ||
            Contains(path, desktop) || Contains(path, menu) ||
            Contains(Environment.GetFolderPath(Environment.SpecialFolder.Windows), path))
            throw new IOException(UiText.Get("请为燕小北选择独立文件夹，避开系统、设置和启动目录。"));
        return path;
    }

    // Empty string denotes the original, fixed-location marker through 0.3.0.
    internal static string ReadId(string home)
    {
        string file = Path.Combine(home, Marker);
        if (!Regular(file) || new FileInfo(file).Length >= 128) return null;
        string text = File.ReadAllText(file);
        if (text == Product) return "";
        if (!text.StartsWith(Product + "\n", StringComparison.Ordinal)) return null;
        string id = text.Substring(Product.Length + 1);
        return Guid.TryParseExact(id, "N", out var guid) && guid.ToString("N") == id ? id : null;
    }

    internal static string Location(RegistryKey key)
    {
        if (key == null) return null;
        if (key.GetValue("ProductId") as string != Product || key.SubKeyCount != 0 ||
            key.GetValue("InstallLocation", null, RegistryValueOptions.DoNotExpandEnvironmentNames) is not string path)
            throw new IOException(UiText.Get("系统的燕小北安装记录不完整，已停止操作。"));
        return LocalDirectory(path);
    }

    internal static void Verify(string home, string registered, RegistryKey key, string defaultHome)
    {
        string id = ReadId(home);
        object expected = key?.GetValue("InstallationId");
        if (registered == null || id == null ||
            (id == "" ? expected != null || !Same(registered, defaultHome) || !Same(home, registered) : id != expected as string))
            throw new IOException(UiText.Get("安装标记与当前用户的安装记录不符。请核对安装目录，未改动文件。"));
        if (Same(home, registered)) return;
        if (Info(registered) != null)
            throw new IOException(UiText.Get("原安装目录仍在使用，无法接管另一份副本。请从原目录启动，或使用安装程序迁移。"));
        string exe = Path.Combine(home, "YanXiaoBei.exe");
        string remove = Path.Combine(home, "Uninstall.exe");
        string stamp = Path.Combine(home, "VERSION.txt");
        string version = key.GetValue("DisplayVersion") as string;
        if (!Regular(exe) || !Regular(remove) || !Regular(stamp) || new FileInfo(stamp).Length > 80 ||
            ReleaseVersion.Parse(version) == null || File.ReadAllText(stamp).Trim() != version ||
            FileVersionInfo.GetVersionInfo(exe) is not { ProductName: "BJUT 燕小北", OriginalFilename: "YanXiaoBei.dll" } app ||
            app.ProductVersion != version || FileVersionInfo.GetVersionInfo(remove) is not { ProductName: "燕小北 · Codex 桌宠" } tool ||
            tool.ProductVersion != version)
            throw new IOException(UiText.Get("请将安装目录完整移动到新位置，并核对程序和卸载工具版本。"));
    }

    internal static void WritePaths(RegistryKey key, string home)
    {
        key.SetValue("DisplayIcon", "\"" + Path.Combine(home, "YanXiaoBei.exe") + "\",0");
        key.SetValue("UninstallString", "\"" + Path.Combine(home, "Uninstall.exe") + "\"");
        key.SetValue("InstallLocation", home);
    }

    // Unknown or redirected desktop items are not part of this installation.
    // Opting in to creating a shortcut still requires a fully validated path.
    internal static bool UsableShortcut(string file)
    {
        try
        {
            SafeFolder(Path.GetDirectoryName(file));
            return Info(file) == null || Regular(file);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { return false; }
    }

    // Run only when the user has physically moved an installed tree. Leave
    // absent/foreign shortcuts and a deliberately selected portable owner alone.
    internal static bool Rebind(string home, string registryPath, string defaultHome, string menu, string desktop, string startup)
    {
        using var key = Registry.CurrentUser.OpenSubKey(registryPath, true);
        string old = Location(key);
        if (old == null || Same(old, home)) return false;
        string local = Path.GetDirectoryName(Path.GetDirectoryName(defaultHome));
        home = Destination(home, Path.Combine(local, "BJUT-YanXiaoBei"), Path.GetDirectoryName(startup), menu, desktop);
        Verify(home, old, key, defaultHome);
        string exe = Path.Combine(home, "YanXiaoBei.exe");
        var undo = new Stack<Action>();
        var backups = new List<string>();
        void Redirect(string file, string description, string args)
        {
            SafeFolder(Path.GetDirectoryName(file));
            if (!Regular(file)) return;
            (string Target, string Arguments, string Description) link;
            try { link = ShellLinks.Read(file); }
            catch (System.Runtime.InteropServices.COMException) { return; }
            if (link.Description != description || link.Arguments != args ||
                !Same(link.Target, Path.Combine(old, "YanXiaoBei.exe"))) return;
            string temp = file + "." + Guid.NewGuid().ToString("N");
            string backup = temp + ".old";
            try
            {
                ShellLinks.Write(temp, exe, args, description, args.Length > 0);
                if (!Same(ShellLinks.Read(temp).Target, exe) || ShellLinks.Read(file) != link)
                    throw new IOException(UiText.Get("快捷方式已变化，请重新打开桌宠。"));
                File.Replace(temp, file, backup);
                backups.Add(backup);
                undo.Push(() => File.Replace(backup, file, null));
            }
            finally { if (Regular(temp)) File.Delete(temp); }
        }
        try
        {
            Redirect(menu, Description, "");
            if (UsableShortcut(desktop)) Redirect(desktop, Description, "");
            Redirect(startup, "Start BJUT YanXiaoBei when Codex Desktop opens", "--watch");
            undo.Push(() => WritePaths(key, old));
            WritePaths(key, home);
        }
        catch (Exception original)
        {
            bool failed = false;
            while (undo.Count > 0) { try { undo.Pop()(); } catch (Exception) { failed = true; } }
            if (failed) throw new IOException(UiText.Get("恢复安装登记或快捷方式时遇到问题。请保留备份并用安装程序修复。\n") +
                string.Join("\n", backups), original);
            throw;
        }
        foreach (string file in backups) { try { File.Delete(file); } catch (IOException) { } }
        return true;
    }

#if NET
    internal static void OnLaunch(string directory)
    {
        if (!File.Exists(Path.Combine(directory, Marker))) return;
        using var gate = new System.Threading.Mutex(true, SetupMutex, out bool owner);
        if (!owner) return;
        try
        {
            string Folder(Environment.SpecialFolder kind) => Environment.GetFolderPath(kind);
            Rebind(directory.TrimEnd('\\'), Key,
                Path.Combine(Folder(Environment.SpecialFolder.LocalApplicationData), "Programs", "BJUT-YanXiaoBei"),
                Path.Combine(Folder(Environment.SpecialFolder.Programs), "燕小北.lnk"),
                Path.Combine(Folder(Environment.SpecialFolder.DesktopDirectory), "燕小北.lnk"),
                Path.Combine(Folder(Environment.SpecialFolder.Startup), "BJUT-YanXiaoBei-Codex.lnk"));
        }
        finally { gate.ReleaseMutex(); }
    }
#endif
}
