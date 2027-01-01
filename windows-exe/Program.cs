using System.IO;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Windows;

namespace YanXiaoBei;

internal static class Program
{
    internal static readonly string Version = typeof(Program).Assembly
        .GetCustomAttribute<AssemblyInformationalVersionAttribute>()!.InformationalVersion;
    internal static string Root => AppContext.BaseDirectory;
    internal static string RuntimeRoot => Path.Combine(Root, "runtime");
    internal static string NodeExe => Path.Combine(RuntimeRoot, "node.exe");

    internal static Stream Resource(string name) =>
        typeof(Program).Assembly.GetManifestResourceStream(name)
        ?? throw new InvalidDataException(UiText.Format("缺少内置资源 {0}", name));

    private const string PetMutex = @"Local\YanXiaoBeiCodexPet-4E8F21B3";

    [STAThread]
    private static int Main(string[] args)
    {
        bool test = args is ["--self-test"] or ["--verify-live"];
        bool watcher = args is ["--watch"] or ["--watch-next"];
        bool restarting = args is ["--after-update"];
        bool followed = args is ["--follow"] || restarting;
        try
        {
            if (test) return SelfTest.Run(args[0] == "--verify-live");
            if (args.Length != 0 && !watcher && !followed) return 2;
            string root = Environment.GetEnvironmentVariable("YANXIAOBEI_DATA_DIR") is { Length: > 0 } custom
                ? Path.GetFullPath(custom)
                : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BJUT-YanXiaoBei");
            using var desktop = new Desktop(root);
            UiText.English = Preferences.IsEnglish(root);
            if (watcher)
            {
                desktop.Watch(args[0] == "--watch-next");
                return 0;
            }

            // Share the stable edition's single-instance guard before touching any preferences.
            using var instance = new Mutex(true, PetMutex, out bool created);
            if (!created)
            {
                if (!followed)
                    MessageBox.Show(UiText.Get("燕小北已经在运行。若要切换版本，请先右键当前角色选择“关闭桌宠”，再打开这个 EXE。"), UiText.Get("燕小北"));
                return 0;
            }
            try
            {
                var ready = Environment.GetEnvironmentVariable("YANXIAOBEI_START_READY");
                Environment.SetEnvironmentVariable("YANXIAOBEI_START_READY", null);
                if (restarting && (ready == null || !Regex.IsMatch(ready, @"^Local\\YanXiaoBei-Started-[0-9a-f]{32}\z"))) return 2;
                Bridge.ValidateRuntime();
                if (!followed && string.IsNullOrEmpty(Environment.GetEnvironmentVariable("YANXIAOBEI_DATA_DIR")))
                {
                    try { Setup.InstallIdentity.OnLaunch(Root); }
                    catch (Exception ex)
                    {
                        MessageBox.Show(UiText.Get("安装位置未能同步，桌宠可以继续运行。\n") + ex.Message, UiText.Get("燕小北 · 安装位置"));
                    }
                }
                using var pet = new PetWindow(root, desktop);
                Directory.CreateDirectory(root);
                if (!restarting)
                {
                    try { desktop.InitializeFollow(); }
                    catch (Exception ex) { MessageBox.Show(ex.Message, UiText.Get("跟随 Codex 启动")); }
                }
                if (!followed && !desktop.IsRunning())
                {
                    MessageBox.Show(UiText.Get("请先打开 Codex 桌面客户端并登录。") + (desktop.IsFollowing
                        ? UiText.Get("已开启跟随，打开 Codex 后会启动当前设置的桌宠。") : UiText.Get("然后重新双击 YanXiaoBei.exe。")), UiText.Get("燕小北"));
                    return 0;
                }
                pet.Run(() =>
                {
                    Confirm(ready);
                    if (restarting) desktop.ResumeOwnWatcher();
                    if (string.IsNullOrEmpty(Environment.GetEnvironmentVariable("YANXIAOBEI_DATA_DIR")))
                        _ = Task.Run(RuntimeCache.PruneOldCopies);
                }, checkForUpdates: !restarting);
            }
            finally { instance.ReleaseMutex(); }
            return 0;
        }
        catch (Exception ex)
        {
            if (test) Console.Error.WriteLine(ex);
            else if (!watcher && !restarting)
                MessageBox.Show(UiText.Get("启动失败，请确认已完整解压 Windows EXE 包。\n") + ex.Message,
                    UiText.Get("燕小北"), MessageBoxButton.OK, MessageBoxImage.Error);
            return 1;
        }
    }

    private static void Confirm(string? name)
    {
        if (name == null || !Regex.IsMatch(name, @"^Local\\YanXiaoBei-Started-[0-9a-f]{32}\z")) return;
        try { using var ready = EventWaitHandle.OpenExisting(name); ready.Set(); }
        catch (WaitHandleCannotBeOpenedException) { }
        catch (UnauthorizedAccessException) { }
    }
}
