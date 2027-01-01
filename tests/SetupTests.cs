using System;
using System.IO;
using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
using System.Threading;
using Microsoft.Win32;

namespace YanXiaoBei.Setup;

internal static class SetupTests
{
    internal static void Run()
    {
        const string parent = @"Software\BJUT.YanXiaoBei.Tests";
        bool hadParent;
        using (var key = Registry.CurrentUser.OpenSubKey(parent)) hadParent = key != null;
        string root = Path.Combine(Path.GetTempPath(), "YanXiaoBei-test-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(root);
        try
        {
            TestLanguagePreference(root);
            SetupProgram.TestWindows(false);
            SetupProgram.TestWindows(true);
            TestButtons(false);
            TestButtons(true);
            Console.WriteLine("PASS WPF install, repair and uninstall wizard layouts");
            SetupMigrationTests.Run(root);
            SetupLifecycleTests.Run(root);
            SetupUpdateTests.Run(root);
            SetupPathTests.Run(root);
            Console.WriteLine("PASS setup " + Build.Version);
        }
        finally
        {
            Registry.CurrentUser.DeleteSubKey(Installation.TestKey, false);
            bool empty;
            using (var key = Registry.CurrentUser.OpenSubKey(parent))
                empty = key != null && key.SubKeyCount == 0 && key.ValueCount == 0;
            if (empty && !hadParent) Registry.CurrentUser.DeleteSubKey(parent, false);
            // Do not follow junctions out of the unique test directory.
            RemoveTestFolder(new DirectoryInfo(root));
        }
    }

    private static void TestLanguagePreference(string root)
    {
        var folder = Directory.CreateDirectory(Path.Combine(root, "ui-language")).FullName;
        var path = Path.Combine(folder, "ui-settings.json");
        if (SetupLanguage.IsEnglish(folder) || File.Exists(path)) throw new InvalidOperationException("Language default");
        const string previous = """{"quotaVisible":false,"scalePercent":120,"extra":{"label":"保留","items":[1,true,null,1234567890123456789]}}""";
        File.WriteAllText(path, previous, new System.Text.UTF8Encoding(true));
        try
        {
            foreach (bool english in new[] { true, false })
            {
                UiText.English = english;
                if (!SetupLanguage.TrySave(folder) || SetupLanguage.IsEnglish(folder) != english)
                    throw new InvalidOperationException("Language did not persist.");
                string result = File.ReadAllText(path);
                if (!result.Contains("\"quotaVisible\":false") || !result.Contains("\"scalePercent\":120") ||
                    !result.Contains("1234567890123456789") || !result.Contains("\"extra\"") || !result.Contains("\"items\""))
                    throw new InvalidOperationException("Existing preferences lost on language change.");
            }
            File.WriteAllText(path, "{invalid");
            if (SetupLanguage.TrySave(folder) || File.ReadAllText(path) != "{invalid")
                throw new InvalidOperationException("Corrupt preferences must not be overwritten.");
        }
        finally { UiText.English = false; }
    }

    private static void TestButtons(bool remove)
    {
        int calls = 0;
        bool completed = false;
        var dialog = new Wizard(remove, false, Build.Version, @"C:\示例目录", "已检测到个人设置。", true, false,
            (follow, desktop, clear, report) =>
            {
                if (Thread.CurrentThread.GetApartmentState() != ApartmentState.STA || clear || desktop || follow == remove)
                    throw new InvalidOperationException("setup options");
                report("test", 55);
                if (++calls == 1) throw new IOException("test retry");
            }) { Opacity = 0, ShowActivated = false, ShowInTaskbar = false, IsHitTestVisible = false };
        var view = (Grid)dialog.Content;
        var directory = (TextBox)view.FindName("Directory");
        var primary = (Button)view.FindName("Primary");
        var secondary = (Button)view.FindName("Secondary");
        static void Click(Button b) => b.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        var watch = Stopwatch.StartNew();
        var timer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(50) };
        bool started = false, retried = false, expanded = false;
        timer.Tick += (_, _) =>
        {
            if (watch.Elapsed.TotalSeconds > 12) { dialog.Close(); return; }
            if (!started)
            {
                started = true;
                if (!remove) directory.Text = @"D:\";
                bool untouched = remove || directory.Text == @"D:\";
                Click(primary);
                expanded = untouched && dialog.InstallDirectory == (remove ? @"C:\示例目录" : @"D:\BJUT-YanXiaoBei")
                    && directory.Text == dialog.InstallDirectory;
                dialog.Close(); // Closing must be cancelled while the operation runs.
            }
            else if (!retried && (string)primary.Content == "重试")
            {
                retried = true;
                if (!remove) directory.Text = "e:/";
                Click(primary);
                expanded &= dialog.InstallDirectory == (remove ? @"C:\示例目录" : @"e:\BJUT-YanXiaoBei")
                    && directory.Text == dialog.InstallDirectory;
            }
            else if ((string)secondary.Content == "完成")
            {
                completed = true;
                Click(remove ? secondary : primary);
            }
        };
        timer.Start();
        try { dialog.ShowDialog(); }
        finally { timer.Stop(); }
        if (!expanded) throw new InvalidOperationException("Unexpected path on submit or retry.");
        if (calls != 2 || !completed || !retried || dialog.Launch == remove)
            throw new InvalidOperationException("setup button lifecycle");
        Console.WriteLine("PASS wizard " + (remove ? "remove" : "install") + " busy guard, retry and finish");
    }

    private static void RemoveTestFolder(DirectoryInfo dir)
    {
        if ((dir.Attributes & FileAttributes.ReparsePoint) != 0) throw new IOException("unexpected test junction");
        foreach (var child in dir.GetDirectories()) RemoveTestFolder(child);
        foreach (var file in dir.GetFiles()) file.Delete();
        dir.Delete(false);
    }

    internal static void VerifyPrograms(Installation app)
    {
        foreach (string exe in new[] { app.Exe, Path.Combine(app.Home, "Uninstall.exe") })
        {
            var info = new ProcessStartInfo(exe, "--self-test")
            {
                UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = app.Home,
                RedirectStandardOutput = true, RedirectStandardError = true
            };
            info.EnvironmentVariables["PATH"] = Environment.SystemDirectory + ";" + Environment.GetFolderPath(Environment.SpecialFolder.Windows);
            foreach (var name in new[] { "DOTNET_ROOT","NODE_EXE","NODE_OPTIONS","NODE_PATH","YANXIAOBEI_DATA_DIR" })
                info.EnvironmentVariables.Remove(name);
            using var child = Process.Start(info);
            var errors = child.StandardError.ReadToEndAsync();
            var output = child.StandardOutput.ReadToEndAsync();
            if (!child.WaitForExit(150000)) throw new TimeoutException("Timed out " + Path.GetFileName(exe));
            if (child.ExitCode != 0 || (exe == app.Exe && !output.Result.Contains("PASS all")))
                throw new InvalidOperationException("Failed " + Path.GetFileName(exe) + " " + errors.Result);
            Console.WriteLine("PASS installed " + Path.GetFileName(exe) + " self-test");
        }
    }
}
