using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Windows;
using static YanXiaoBei.Setup.InstallIdentity;

namespace YanXiaoBei.Setup;

internal sealed class RestoreFailure : IOException
{
    internal RestoreFailure(string message, Exception cause) : base(message, cause) { }
}

internal sealed partial class Installation
{
    private static void MoveWithRetry(string from, string to)
    {
        for (int attempt = 0; ; attempt++)
        {
            try { File.Move(from, to); return; }
            catch (IOException ex) when (attempt < 8 && (ex.HResult & 0xffff) is 32 or 33)
            { Thread.Sleep(100 + attempt * 50); }
        }
    }

#if !REMOVE
    internal static bool Older(string version) =>
        ReleaseVersion.Parse(version) is { } previous &&
        ReleaseVersion.Parse(Build.Version) is { } desired &&
        previous.CanUpgradeTo(desired);

    // The target comes from a live process, never from a path in a release or manifest.
    internal static Installation FromImage(string image, string testRoot = null)
    {
        string folder = Path.GetDirectoryName(image);
        var app = new Installation(testRoot, folder);
        SafeFolder(folder);
        if (Info(Path.Combine(folder, Marker)) != null)
            app = FromDirectory(folder, testRoot);
        else
        {
            using var key = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(app.RegistryPath);
            if (InstallIdentity.Same(folder, app.defaultHome) ||
                InstallIdentity.Same(folder, key?.GetValue("InstallLocation") as string))
                throw new IOException(UiText.Get("安装标记缺失。请用新版安装程序选择独立空目录，确认重装并保留设置。"));
        }
        if (!string.Equals(image, app.Exe, StringComparison.OrdinalIgnoreCase))
            throw new IOException(UiText.Get("请从完整解压的燕小北目录内启动原版 YanXiaoBei.exe。"));
        app.ValidateTarget();
        return app;
    }

    private void ValidateTarget()
    {
        SafeFolder(Path.Combine(Home, "runtime"));
        if (Directory.GetParent(Home) == null || Home.StartsWith(@"\\", StringComparison.Ordinal))
            throw new IOException(UiText.Get("请先将桌宠放入本机独立目录。"));
        if (parent == Home)
        {
            foreach (string conflict in new[] { Marker, RemoveName, ".git", "windows-companion", "macos-companion", "codex-native" })
                if (Info(Path.Combine(Home, conflict)) != null)
                    throw new IOException(UiText.Get("目录中混有其他版本的文件，已停止自动更新。请手动解压到独立目录。"));
        }
        else if (!Existing) throw new IOException(UiText.Get("未找到原安装标记，请下载完整安装程序修复。"));

        foreach (var name in Payload)
            if (!Regular(Path.Combine(Home, name))) throw new IOException(UiText.Get("缺少程序文件，请手动修复。\n") + name);
        var stamp = Path.Combine(Home, "VERSION.txt");
        var metadata = FileVersionInfo.GetVersionInfo(Exe);
        bool sameVersionFixture = isolated && metadata.ProductVersion == Build.Version;
        if (new FileInfo(stamp).Length > 80 || metadata.ProductName != "BJUT 燕小北" ||
            metadata.OriginalFilename != "YanXiaoBei.dll" || metadata.ProductVersion != File.ReadAllText(stamp).Trim() ||
            (!sameVersionFixture && !Older(metadata.ProductVersion)))
            throw new IOException(UiText.Get("无法确认当前桌宠版本，或目标版本没有更高。请核对发布页。"));
    }

    internal void Update(Action ready, Action restart)
    {
        ValidateTarget();
        Change(false, false, false, false, (_, _) => { }, () =>
        {
            ready();
            ValidateTarget();
        }, restart);
    }
#endif
}

#if !REMOVE
internal static class Upgrade
{
    internal static int Run(string pid, string setupMutex)
    {
        bool replacing = false, apply = false;
        Installation app = null;
        Mutex guard = null;
        var output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true };
        try
        {
            using var gate = new Mutex(true, setupMutex, out bool owner);
            if (!owner) throw new IOException(UiText.Get("安装或卸载程序已打开，请完成后重试。"));
            string folder = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
            string id = TempCleanup.Check(folder, "Update.exe");
            using var parent = Process.GetProcessById(int.Parse(pid));
            using var current = Process.GetCurrentProcess();
            if (parent.SessionId != current.SessionId || parent.StartTime > current.StartTime ||
                !string.IsNullOrEmpty(Environment.GetEnvironmentVariable("YANXIAOBEI_DATA_DIR")))
                throw new IOException(UiText.Get("请使用当前用户的默认设置目录启动桌宠后更新。"));
            app = Installation.FromImage(parent.MainModule.FileName);
            TempCleanup.Schedule(folder, "Update.exe");
            app.Update(() =>
            {
                if (parent.HasExited) throw new OperationCanceledException();
                output.WriteLine("READY " + id);
                using var input = new StreamReader(Console.OpenStandardInput(), Encoding.UTF8);
                var ack = input.ReadLineAsync();
                if (!ack.Wait(30000) || ack.Result != "APPLY " + id) throw new OperationCanceledException();
                apply = true;
                if (!parent.WaitForExit(30000)) throw new IOException(UiText.Get("旧桌宠仍在运行，没有替换程序。"));
                guard = new Mutex(true, Installation.Pet, out bool acquired);
                if (!acquired) throw new IOException(UiText.Get("另一个桌宠已经启动，未替换程序。"));
                replacing = true;
            }, () =>
            {
                guard.Dispose();
                guard = null;
                Restart(app.Exe);
            });
            return 0;
        }
        catch (Exception ex)
        {
            guard?.Dispose();
            guard = null;
            if (!apply)
            {
                try { output.WriteLine("ERROR " + ex.Message.Replace('\r',' ').Replace('\n',' ')); }
                catch (IOException) { }
                return 1;
            }
            string message = ex.Message;
            if (replacing && ex is not RestoreFailure)
            {
                try { Restart(app.Exe); message += UiText.Get("\n\n已恢复并重新启动原版。"); }
                catch { message += UiText.Get("\n\n请从原目录启动桌宠，或下载完整安装包修复。"); }
            }
            MessageBox.Show(message, UiText.Get("燕小北更新未完成"), MessageBoxButton.OK, MessageBoxImage.Warning);
            return 1;
        }
        finally
        {
            guard?.Dispose();
            try { output.Dispose(); } catch (IOException) { }
        }
    }

    internal static void Restart(string exe)
    {
        string signal = @"Local\YanXiaoBei-Started-" + Guid.NewGuid().ToString("N");
        using var ready = new EventWaitHandle(false, EventResetMode.ManualReset, signal, out bool created);
        if (!created) throw new IOException(UiText.Get("无法创建启动确认。"));
        var info = new ProcessStartInfo(exe, "--after-update")
            { UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(exe) };
        info.EnvironmentVariables["YANXIAOBEI_START_READY"] = signal;
        using var child = Process.Start(info);
        var clock = Stopwatch.StartNew();
        while (!ready.WaitOne(120))
        {
            if (child.HasExited) throw new IOException(UiText.Get("桌宠未能启动。"));
            if (clock.ElapsedMilliseconds < 45000) continue;
            // Only our own just-launched, unconfirmed child may be stopped.
            if (ready.WaitOne(0)) return;
            if (!child.HasExited) { child.Kill(); child.WaitForExit(5000); }
            throw new IOException(UiText.Get("等待桌宠窗口启动超时。"));
        }
    }
}
#endif
