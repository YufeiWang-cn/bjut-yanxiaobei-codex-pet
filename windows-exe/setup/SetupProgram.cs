using System;
using System.IO;
using System.Threading;
using System.Diagnostics;
using System.Reflection;
using System.Windows;

namespace YanXiaoBei.Setup;

internal static class SetupProgram
{
    private const string SetupMutex = InstallIdentity.SetupMutex;

    [STAThread]
    private static int Main(string[] args)
    {
        bool test = args.Length == 1 && args[0] == "--self-test";
        string removalHome = null;
        try
        {
            if (args.Length == 2 && args[0] == "--update" && Environment.GetEnvironmentVariable("YANXIAOBEI_LANGUAGE") is string language)
                UiText.English = language == "en";
            else if (!test && !(args.Length == 1 && args[0] == "--check-ui"))
            {
                string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                if (Path.IsPathRooted(local)) UiText.English = SetupLanguage.IsEnglish(Path.Combine(local, Installation.FolderName));
            }
#if REMOVE
            // Run outside Home so Windows can release the original Uninstall.exe.
            if (args.Length == 0 || test) return Handoff(test);
            if (args.Length != 1 || (args[0] != "--remove" && args[0] != "--check-ui")) return 2;
            try { removalHome = PrepareRemoval(args[0] == "--check-ui"); }
            catch (Exception ex) { Console.Error.WriteLine(ex.Message); return 1; }
            if (args[0] == "--check-ui") { TestWindows(true); return 0; }
            bool remove = true;
#else
            if (test) { SetupTests.Run(); return 0; }
            if (args.Length == 2 && args[0] == "--update")
                return Upgrade.Run(args[1], SetupMutex);
            if (args.Length != 0) return 2;
            bool remove = false;
#endif
            using var gate = new Mutex(true, SetupMutex, out bool owner);
            if (!owner) throw new IOException(UiText.Get("燕小北安装或卸载程序已打开，请先完成当前操作。"));
            try { return Run(remove, removalHome); }
            finally { gate.ReleaseMutex(); }
        }
        catch (Exception ex)
        {
            if (test || args.Length == 1 && args[0] == "--check-ui") Console.Error.WriteLine(ex);
            else MessageBox.Show(ex.Message, UiText.Get("燕小北"), MessageBoxButton.OK, MessageBoxImage.Error);
            return 1;
        }
    }

    private static int Run(bool remove, string removalHome)
    {
        var app = remove ? Installation.FromDirectory(removalHome) : Installation.Discover();
        var preferences = app.Preferences();
        bool existing = app.Existing;
        if (remove && !existing) throw new IOException(UiText.Get("未找到本用户的燕小北安装记录。没有修改任何文件。"));
        bool installed = false, autoFollow = false, languageSaved = true;
        bool initialEnglish = UiText.English;
        bool needsRecovery = !remove && app.NeedsRecovery;
        string summary = preferences.Summary;
        if (needsRecovery)
            summary = "安装文件缺失。可选新空目录重装，原文件会保留。";
        else if (!remove && preferences.FollowDefault)
            summary += " 保持勾选会将跟随入口切换到安装版。";
        if (remove)
            summary = "仅移除本安装版及其跟随入口，不启动旧版。其他副本的跟随入口保持不变。";
        Wizard wizard = null;
        wizard = new Wizard(remove, existing, Build.Version, app.Home, summary,
            preferences.FollowDefault, !remove && app.DesktopDefault,
            (follow, desktop, clear, progress) =>
            {
                var target = remove ? app : app.SelectDirectory(wizard.InstallDirectory, wizard.ConfirmRecovery);
                target.Execute(remove, follow, desktop, clear, progress, initialEnglish != UiText.English && !clear
                    ? () => { languageSaved = SetupLanguage.TrySave(target.Data); } : null);
                app = target;
                installed = !remove;
                autoFollow = follow;
            }, needsRecovery);
        wizard.ShowDialog();
        if (!languageSaved) MessageBox.Show(UiText.Get("已完成操作，但无法保存语言。请从桌宠右键菜单重新选择。"), UiText.Get("燕小北"));
        if (installed && (wizard.Launch || autoFollow))
        {
            try
            {
                // Starting the foreground pet also activates its watcher. Choosing
                // Finish must not reopen an already running Codex session's pet.
                var info = new ProcessStartInfo(app.Exe, wizard.Launch ? "" : "--watch-next")
                    { WorkingDirectory = app.Home, UseShellExecute = false };
                info.EnvironmentVariables.Remove("YANXIAOBEI_DATA_DIR");
                using var launched = Process.Start(info);
            }
            catch (Exception ex)
            {
                MessageBox.Show(UiText.Get("安装已完成。请从开始菜单打开燕小北。\n") + ex.Message, UiText.Get("燕小北"));
            }
        }
        return 0;
    }

    internal static void TestWindows(bool remove)
    {
        foreach (bool existing in new[] { false, true })
        {
            if (remove && !existing) continue;
            var window = new Wizard(remove, existing, Build.Version,
                @"C:\Users\中文路径 (1)\AppData\Local\Programs\BJUT-YanXiaoBei",
                "已检测到个人设置，原来已开启跟随。 保持勾选会将跟随入口切换到安装版。",
                true, false, (_, _, _, _) => throw new InvalidOperationException("unexpected operation"));
            try
            {
                window.TestLayout();
                window.TestLanguage(true);
                window.TestLayout();
                window.TestLanguage(false);
            }
            finally { window.Close(); }
        }
    }

#if REMOVE
    private const string ImageName = "Uninstall.exe";
    private const string HandoffEvent = @"Local\YanXiaoBei-Uninstall-";

    private static string PrepareRemoval(bool test)
    {
        string directory = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
        string id = TempCleanup.Check(directory, ImageName);
        using var ready = EventWaitHandle.OpenExisting(HandoffEvent + id);
        using var parent = Process.GetProcessById(int.Parse(Environment.GetEnvironmentVariable("YXB_REMOVE_PARENT")));
        string image = parent.MainModule.FileName;
        using var current = Process.GetCurrentProcess();
        if (parent.SessionId != current.SessionId || !InstallIdentity.Same(Path.GetFileName(image), ImageName))
            throw new IOException(UiText.Get("请直接打开原安装目录中的卸载程序。"));
        using (var original = File.OpenRead(image))
        using (var copy = File.OpenRead(Assembly.GetExecutingAssembly().Location))
        using (var sha = System.Security.Cryptography.SHA256.Create())
            if (!System.Linq.Enumerable.SequenceEqual(sha.ComputeHash(original), sha.ComputeHash(copy)))
                throw new IOException(UiText.Get("卸载工具版本不一致，请从原安装目录重试。"));
        TempCleanup.Schedule(directory, ImageName);
        ready.Set();
        if (!test && !parent.WaitForExit(10000)) throw new IOException(UiText.Get("原卸载程序尚未退出，请稍后重试。"));
        return Path.GetDirectoryName(image);
    }

    private static int Handoff(bool test)
    {
        string id = Guid.NewGuid().ToString("N");
        string directory = Path.Combine(Path.GetTempPath(), TempCleanup.Prefix + id);
        string temporary = Path.Combine(directory, ImageName);
        using var ready = new EventWaitHandle(false, EventResetMode.ManualReset, HandoffEvent + id, out bool created);
        if (!created || Directory.Exists(directory)) throw new IOException(UiText.Get("卸载临时目录已在使用中。"));
        Directory.CreateDirectory(directory);
        bool copied = false;
        try
        {
            TempCleanup.Check(directory, ImageName);
            using (var input = File.OpenRead(Assembly.GetExecutingAssembly().Location))
            using (var output = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                copied = true;
                input.CopyTo(output);
            }
            var info = new ProcessStartInfo(temporary, test ? "--check-ui" : "--remove")
                { UseShellExecute = false, WorkingDirectory = directory };
            using var parent = Process.GetCurrentProcess();
            info.EnvironmentVariables["YXB_REMOVE_PARENT"] = parent.Id.ToString();
            using var child = Process.Start(info);
            var elapsed = Stopwatch.StartNew();
            while (!ready.WaitOne(100))
            {
                if (child.HasExited && !ready.WaitOne(0))
                    throw new IOException(UiText.Get("无法准备卸载和临时文件清理，请检查 Windows PowerShell 和临时目录后重试。"));
                if (elapsed.ElapsedMilliseconds > 60000 && !ready.WaitOne(0))
                    throw new TimeoutException(UiText.Get("启动卸载程序超时，请稍后重试。"));
            }
            if (!test) return 0;
            if (!child.WaitForExit(60000)) throw new TimeoutException("Uninstaller test timeout");
            // Test the production cleanup, without letting this parent hide failures.
            for (int i = 0; i < 100 && Directory.Exists(directory); i++) Thread.Sleep(100);
            if (Directory.Exists(directory)) throw new IOException("Uninstaller left temporary files");
            return child.ExitCode;
        }
        finally
        {
            // If launch or preparation failed, no cleanup worker took responsibility.
            if (!ready.WaitOne(0) && Directory.Exists(directory))
            {
                TempCleanup.Check(directory, ImageName);
                if (copied && File.Exists(temporary) && (File.GetAttributes(temporary) & FileAttributes.ReparsePoint) == 0)
                    File.Delete(temporary);
                Directory.Delete(directory, false);
            }
        }
    }
#endif
}
