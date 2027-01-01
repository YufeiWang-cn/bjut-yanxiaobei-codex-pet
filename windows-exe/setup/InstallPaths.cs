using System;
using System.IO;
using Microsoft.Win32;
using static YanXiaoBei.Setup.InstallIdentity;

namespace YanXiaoBei.Setup;

internal sealed partial class Installation
{
    private string ValidateDirectory(string path)
    {
        path = Destination(path, Data, Startup, MenuLink, DesktopLink);
        if (isolated && !Contains(Path.GetFullPath(testRoot), path))
            throw new IOException(UiText.Get("测试目录越界。"));
        return path;
    }

    // The wizard cannot silently recreate a missing installation. A physical
    // move must still match its ID, an explicit reinstall gets a fresh ID.
    internal bool NeedsRecovery
    {
        get
        {
            using var key = Registry.CurrentUser.OpenSubKey(RegistryPath);
            return Same(Home, Location(key)) && !Existing;
        }
    }

    internal static Installation Discover(string testRoot = null)
    {
        var app = new Installation(testRoot);
        using var key = Registry.CurrentUser.OpenSubKey(app.RegistryPath);
        string home = Location(key);
        if (home == null) return app;
        return new Installation(testRoot, null, app.ValidateDirectory(home), home, null);
    }

    internal Installation SelectDirectory(string input, bool confirmRecovery = false)
    {
        string path = ValidateDirectory(input);
        using var key = Registry.CurrentUser.OpenSubKey(RegistryPath);
        string registered = Location(key);
        if (registered == null) return new Installation(testRoot, null, path, null, null);
        if (!Same(Home, registered)) throw new IOException(UiText.Get("安装记录已变化，请重新打开安装程序。"));
        if (!Same(Home, path) && (Contains(path, Home) || Contains(Home, path)))
            throw new IOException(UiText.Get("请选择原安装目录以外的独立文件夹。"));
        if (!Existing)
        {
            if (Info(Home) == null && ReadId(path) != null) return FromDirectory(path, testRoot);
            if (!confirmRecovery)
                throw new IOException(UiText.Get("原安装目录或标记缺失。请重新打开安装程序，核对位置并确认重装。"));
            return new Installation(testRoot, null, path, registered, null, recovery: true);
        }
        if (confirmRecovery) throw new IOException(UiText.Get("原安装已恢复，请重新打开安装程序。"));
        if (Same(Home, path)) return this;
        return new Installation(testRoot, null, path, registered, this);
    }

    // Unlike the wizard, Uninstall and Update always start from a live image.
    internal static Installation FromDirectory(string directory, string testRoot = null)
    {
        var app = new Installation(testRoot);
        string home = app.ValidateDirectory(directory);
        using var key = Registry.CurrentUser.OpenSubKey(app.RegistryPath);
        string old = Location(key);
        Verify(home, old, key, app.defaultHome);
        return new Installation(testRoot, null, home, old, null);
    }

    // Never rename across volumes. On rollback each file returns to its own
    // volume, while unknown files and directories stay untouched throughout.
    private void StageOriginal(string backup, System.Collections.Generic.Stack<Action> undo,
        System.Collections.Generic.List<string> temporary)
    {
        SafeFolder(backup);
        Directory.CreateDirectory(backup);
        foreach (var name in Files)
        {
            string path = Path.Combine(Home, name);
            SafeFolder(Path.GetDirectoryName(path));
            if (!Regular(path)) continue;
            string saved = Path.Combine(backup, Guid.NewGuid().ToString("N"));
            MoveWithRetry(path, saved);
            temporary.Add(saved);
            undo.Push(() => MoveWithRetry(saved, path));
        }
    }
}
