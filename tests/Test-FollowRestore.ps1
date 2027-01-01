#requires -Version 7.4
# Keep the historical test name. Uninstall must no longer restore a previous
# watcher. A watcher explicitly selected by the user must remain running.
# Only the disposable watcher's mutex and folders are in use. No real pet,
# user Startup folder, install registration or live Codex session is needed.
param([string]$Dotnet = 'dotnet.exe')
$ErrorActionPreference = 'Stop'
if (!$IsWindows) { throw 'This integration test requires Windows.' }
$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root 'windows-exe\setup'
$parent = Join-Path $root '.test-output'
$id = [guid]::NewGuid().ToString('N')
$work = Join-Path $parent "跟随归属 (1) $id"
$folder = Join-Path $work '旧版\windows-companion'
$mutex = "Local\YanXiaoBeiCodexWatcher-Test-$id"
$original = 'Local\YanXiaoBeiCodexWatcher-4E8F21B3'
$null = [IO.Directory]::CreateDirectory($parent)
if ((Get-Item -LiteralPath $parent -Force).LinkType -or (Test-Path -LiteralPath $work)) {
    throw 'Unexpected fixture directory'
}
$null = [IO.Directory]::CreateDirectory($folder)
try {
    # Use the same compiler, .NET Framework target and C# sources as Setup.
    $sdk = & $Dotnet --version
    $homeDir = Split-Path -Parent (Get-Command $Dotnet -CommandType Application | Select-Object -First 1).Source
    $csc = Join-Path $homeDir "sdk\$sdk\Roslyn\bincore\csc.dll"
    $fx = Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319'
    $exe = Join-Path $work 'FollowTest.exe'
    $options = @($csc,'/noconfig','/nostdlib+','/target:exe','/langversion:12','/platform:x64',
        '/nologo','/warnaserror+','/codepage:65001',"/out:$exe")
    foreach ($ref in 'mscorlib','System','System.Core') { $options += "/reference:$fx\$ref.dll" }
    foreach ($name in 'Migration.cs','ShellLinks.cs','UiText.cs') {
        $file = Join-Path $source $name
        $code = [IO.File]::ReadAllText($file)
        if ($name -eq 'Migration.cs') {
            if (!$code.Contains($original)) { throw 'Watcher mutex definition changed' }
            $file = Join-Path $work $name
            [IO.File]::WriteAllText($file,$code.Replace($original,$mutex))
        } elseif ($code.Contains($original)) { throw "Non-isolated mutex in $name" }
        $options += $file
    }

    # Use the original Start.vbs. Its Launch.ps1 is a test-only, self-expiring
    # watcher that never inspects Codex, user data or any other process.
    Copy-Item -LiteralPath (Join-Path $root 'windows-companion\Start.vbs') -Destination $folder
    $watcher = @'
param([switch]$Watch)
$ErrorActionPreference = 'Stop'
$work = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
function Stop-TestWatcher([string]$reason) {
    [IO.File]::WriteAllText((Join-Path $work 'failure'),$reason)
    exit 2
}
if (!$Watch -or $args.Count) { Stop-TestWatcher 'Unexpected watcher arguments' }
if ($env:YANXIAOBEI_DATA_DIR) { Stop-TestWatcher 'Inherited test override' }
if ([Environment]::CurrentDirectory -ine $PSScriptRoot) { Stop-TestWatcher 'Wrong watcher directory' }
$flag = Join-Path $work 'Data\autostart-enabled.flag'
if (![IO.File]::Exists($flag)) { Stop-TestWatcher 'Follow flag missing' }
$created = $false
$gate = [Threading.Mutex]::new($true,'__MUTEX__',[ref]$created)
if (!$created) { Stop-TestWatcher 'Watcher mutex already exists' }
try {
    [IO.File]::WriteAllText((Join-Path $work 'starting'),[string]$PID)
    [IO.File]::Move((Join-Path $work 'starting'),(Join-Path $work 'started'))
    $clock = [Diagnostics.Stopwatch]::StartNew()
    while ([IO.File]::Exists($flag) -and $clock.ElapsedMilliseconds -lt 15000) {
        Start-Sleep -Milliseconds 50
    }
} finally {
    $gate.ReleaseMutex()
    $gate.Dispose()
}
if ([IO.File]::Exists($flag)) { Stop-TestWatcher 'Watcher timeout' }
[IO.File]::WriteAllText((Join-Path $work 'stopped'), [string]$PID)
'@
    [IO.File]::WriteAllText((Join-Path $folder 'Launch.ps1'),$watcher.Replace('__MUTEX__',$mutex))
    $harness = @'
using System;
using System.IO;
using System.Linq;
using System.Threading;
using System.Diagnostics;
namespace YanXiaoBei.Setup;
internal static class FollowFixture
{
    private const string Watcher = @"__MUTEX__";
    private const string Description = "Start BJUT YanXiaoBei when Codex Desktop opens";

    private static void Verify(bool pass, string message)
    {
        if (!pass) throw new InvalidOperationException(message);
    }

    [STAThread]
    private static int Main()
    {
        var root = AppDomain.CurrentDomain.BaseDirectory;
        string PathIn(string name) => Path.Combine(root, name);
        var dir = PathIn(@"旧版\windows-companion");
        var entry = Path.Combine(dir, "Start.vbs");
        var program = PathIn(@"Installed\YanXiaoBei.exe");
        var host = Path.Combine(Environment.SystemDirectory, "wscript.exe");
        var data = PathIn("Data");
        var startup = PathIn("Startup");
        var shortcut = Path.Combine(startup, "BJUT-YanXiaoBei-Codex.lnk");
        var enabled = Path.Combine(data, "autostart-enabled.flag");
        var preferences = Path.Combine(data, "ui-settings.json");
        Migration Begin() => new Migration(data, startup, program, false);
        try
        {
            Verify(!Mutex.TryOpenExisting(Watcher, out _), "Watcher not isolated");
            Directory.CreateDirectory(data);
            Directory.CreateDirectory(startup);
            File.WriteAllText(PathIn(@"旧版\VERSION.txt"), "0.2.12");
            // Supply all legacy fingerprint inputs, so a missing file cannot
            // be the reason an obsolete restoration path did not run.
            foreach (string name in new[] { "CodexPetWatcher.ps1", "CodexDesktop.ps1", "Runtime.ps1",
                "CodexQuotaPet.ps1", "BridgeSupervisor.ps1", "Configure-Autostart.ps1", "MainWindow.xaml",
                "animation-timing.json", "quota-bridge.js", "platform-paths.js", "activity-state.js",
                "update-check.js", "Get-ReleaseJson.ps1" })
                File.WriteAllText(Path.Combine(dir, name), "fixture");
            File.WriteAllText(preferences, "{}");
            File.WriteAllText(enabled, "");
            string args = "\"" + entry + "\" watch";
            ShellLinks.Write(shortcut, host, args, Description, true, dir);
            var before = File.ReadAllBytes(shortcut);
            var failed = Begin();
            failed.Install(true);
            failed.Rollback();
            Verify(File.Exists(enabled) && before.SequenceEqual(File.ReadAllBytes(shortcut)), "Rollback lost script follow");
            var install = Begin();
            install.Install(true);
            install.Commit();
            var link = ShellLinks.Read(shortcut);
            Verify(link.Target.Equals(program, StringComparison.OrdinalIgnoreCase) && link.Arguments == "--watch" &&
                   link.Description == Description && File.Exists(enabled), "Takeover");
            var removal = Begin();
            removal.Uninstall(false);
            removal.Commit();
            Verify(!File.Exists(shortcut) && !File.Exists(enabled) && File.ReadAllText(preferences) == "{}" &&
                   File.Exists(entry) && !File.Exists(PathIn("started")) && !File.Exists(PathIn("failure")) &&
                   !Mutex.TryOpenExisting(Watcher, out _), "Uninstall restored or launched the old watcher");

            // Reinstall, then explicitly switch follow to the script. Only the
            // fixture starts the script, never the installer or uninstaller.
            var reinstall = Begin();
            reinstall.Install(true);
            reinstall.Commit();
            File.Delete(shortcut);
            ShellLinks.Write(shortcut, host, args, Description, true, dir);
            before = File.ReadAllBytes(shortcut);
            link = ShellLinks.Read(shortcut);
            Verify(link.Target.Equals(host, StringComparison.OrdinalIgnoreCase) && link.Arguments == args &&
                   link.Description == Description, "Switched script link");
            var command = new ProcessStartInfo(host, args) {
                WorkingDirectory = dir, UseShellExecute = false, CreateNoWindow = true
            };
            command.EnvironmentVariables.Remove("YANXIAOBEI_DATA_DIR");
            var elapsed = Stopwatch.StartNew();
            using var launcher = Process.Start(command);
            while (!File.Exists(PathIn("started")) && !File.Exists(PathIn("failure")) &&
                   elapsed.ElapsedMilliseconds < 25000) Thread.Sleep(100);
            if (File.Exists(PathIn("failure"))) throw new InvalidOperationException(File.ReadAllText(PathIn("failure")));
            Verify(Mutex.TryOpenExisting(Watcher, out var gate), "Missing explicitly selected watcher");
            gate.Dispose();
            using var observer = Process.GetProcessById(int.Parse(File.ReadAllText(PathIn("started"))));
            Verify(!observer.HasExited && observer.ProcessName.Equals("powershell", StringComparison.OrdinalIgnoreCase),
                   "No live watcher process");
            var switched = Begin();
            switched.Uninstall(false);
            switched.Commit();
            Verify(!observer.HasExited && File.Exists(enabled) && before.SequenceEqual(File.ReadAllBytes(shortcut)) &&
                   File.ReadAllText(preferences) == "{}", "Uninstall interrupted selected script follow");
            File.Delete(enabled);
            // WScript starts PowerShell, so Process.GetProcessById has no
            // child exit code. The marker must be from the same watcher.
            Verify(observer.WaitForExit(6000) && File.ReadAllText(PathIn("stopped")) == observer.Id.ToString() &&
                   !Mutex.TryOpenExisting(Watcher, out _), "Watcher did not stop after disabling follow");
            Verify(!Directory.EnumerateFiles(root, ".yanxiaobei-*", SearchOption.AllDirectories).Any(), "Staging file left");
            Console.WriteLine("PASS rollback, takeover, uninstall without restore and explicit script follow kept alive");
            return 0;
        }
        catch (Exception ex) { Console.Error.WriteLine(ex); return 1; }
        finally { File.Delete(enabled); }
    }
}
'@
    $fixture = Join-Path $work 'Fixture.cs'
    [IO.File]::WriteAllText($fixture,$harness.Replace('__MUTEX__',$mutex))
    & $Dotnet @options $fixture
    if ($LASTEXITCODE) { throw 'Could not compile follow integration test' }
    & $exe
    if ($LASTEXITCODE) { throw 'Follow ownership process test failed' }
    Add-Type -Path (Join-Path $PSScriptRoot 'ShortcutProbe.cs')
    [YanXiaoBei.Tests.ShortcutProbe]::Verify((Join-Path $work 'Startup\BJUT-YanXiaoBei-Codex.lnk'),
        (Join-Path ([Environment]::SystemDirectory) 'wscript.exe'),
        ('"' + (Join-Path $folder 'Start.vbs') + '" watch'), $folder, 'Start BJUT YanXiaoBei when Codex Desktop opens')
    Write-Output 'PASS saved Unicode follow target, arguments, working directory and description'
} finally {
    $actual = Get-Item -LiteralPath $work -Force
    if ($actual.FullName -cne $work -or $actual.Parent.FullName -cne $parent -or $actual.LinkType -or
        (Get-ChildItem -LiteralPath $work -Force -Recurse -Attributes ReparsePoint)) {
        throw 'Unexpected follow fixture path'
    }
    for ($i = 0; ; $i++) {
        try { Remove-Item -LiteralPath $work -Recurse -Force; break }
        catch [IO.IOException] {
            if ($i -ge 20) { throw }
            Start-Sleep -Milliseconds 250
        }
    }
}
