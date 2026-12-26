using System;
using System.IO;
using System.Threading;
using System.Diagnostics;
using System.Reflection;
using System.Windows;

namespace YanXiaoBei.Setup;

internal static class SetupProgram
{
    private const string SetupMutex = @"Local\YanXiaoBeiSetup-4E8F21B3";

    [STAThread]
    private static int Main(string[] args)
    {
        bool test = args.Length == 1 && args[0] == "--self-test";
        try
        {
#if REMOVE
            // Run outside Home so Windows can release the original Uninstall.exe.
            if (args.Length == 0 || test) return Handoff(test);
            if (args.Length != 1 || (args[0] != "--remove" && args[0] != "--check-ui")) return 2;
            if (args[0] == "--check-ui") { TestWindows(true); return 0; }
            bool remove = true;
#else
            if (test) { SetupTests.Run(); return 0; }
            if (args.Length != 0) return 2;
            bool remove = false;
#endif
            using var gate = new Mutex(true, SetupMutex, out bool owner);
            if (!owner) throw new IOException("燕小北安装或卸载程序已打开，请先完成当前操作。");
            try { return Run(remove); }
            finally { gate.ReleaseMutex(); }
        }
        catch (Exception ex)
        {
            if (test || args.Length == 1 && args[0] == "--check-ui") Console.Error.WriteLine(ex);
            else MessageBox.Show(ex.Message, "燕小北", MessageBoxButton.OK, MessageBoxImage.Error);
            return 1;
        }
    }

    private static int Run(bool remove)
    {
        var app = new Installation();
        var preferences = app.Preferences();
        bool existing = app.Existing;
        if (remove && !existing) throw new IOException("未找到本用户的燕小北安装记录。没有修改任何文件。");
        bool installed = false, autoFollow = false;
        string summary = preferences.Summary;
        if (!remove && preferences.FollowDefault)
            summary += " 保持勾选会将跟随入口切换到安装版。";
        var wizard = new Wizard(remove, existing, Build.Version, app.Home, summary,
            preferences.FollowDefault, !remove && app.DesktopDefault,
            (follow, desktop, clear, progress) =>
            {
                app.Execute(remove, follow, desktop, clear, progress);
                installed = !remove;
                autoFollow = follow;
            });
        wizard.ShowDialog();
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
                MessageBox.Show("安装已完成。请从开始菜单打开燕小北。\n" + ex.Message, "燕小北");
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
            try { window.TestLayout(); }
            finally { window.Close(); }
        }
    }

#if REMOVE
    private static int Handoff(bool test)
    {
        string directory = Path.Combine(Path.GetTempPath(), "BJUT-YanXiaoBei-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(directory);
        string temporary = Path.Combine(directory, "Uninstall.exe");
        string source = Assembly.GetExecutingAssembly().Location;
        File.Copy(source, temporary, false);
        var info = new ProcessStartInfo(temporary, test ? "--check-ui" : "--remove")
            { UseShellExecute = false, WorkingDirectory = directory };
        using var child = Process.Start(info);
        if (!test) return 0;
        if (!child.WaitForExit(60000)) throw new TimeoutException("Uninstaller test timeout");
        File.Delete(temporary);
        Directory.Delete(directory, false);
        return child.ExitCode;
    }
#endif
}
