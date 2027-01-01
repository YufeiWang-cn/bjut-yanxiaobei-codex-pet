#requires -Version 5.1
# Runs only on a fresh, disposable GitHub-hosted Windows machine.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or
    $env:RUNNER_OS -ne 'Windows' -or $env:GITHUB_REPOSITORY -ne 'YufeiWang-cn/bjut-yanxiaobei-codex-pet' -or
    $env:GITHUB_REF -cne 'refs/heads/test/live-v032-to-v033' -or $env:YANXIAOBEI_DATA_DIR) {
    throw 'Only the disposable Windows integration runner may perform this test.'
}
$work = Join-Path $env:RUNNER_TEMP 'Live033'
$env:CODEX_HOME = Join-Path $work 'empty'
$env:TEMP = $env:TMP = Join-Path $work 'temp'
$install = Join-Path $env:LOCALAPPDATA 'Programs\BJUT-YanXiaoBei'
$data = Join-Path $env:LOCALAPPDATA 'BJUT-YanXiaoBei'
$link = Join-Path ([Environment]::GetFolderPath('Startup')) 'BJUT-YanXiaoBei-Codex.lnk'
$reg = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\BJUT-YanXiaoBei'
$exe = Join-Path $install 'YanXiaoBei.exe'
$marker = Join-Path $install '.yanxiaobei-install'
if (Get-Process -Name YanXiaoBei,Codex -ErrorAction SilentlyContinue) { throw 'Occupied desktop' }
foreach ($path in @($work,$install,$data,$link,$reg)) {
    if (Test-Path -LiteralPath $path) { throw 'Expected an empty profile' }
}
$null = New-Item -ItemType Directory -Path $work,$env:CODEX_HOME,$env:TEMP
Add-Type -AssemblyName System.IO.Compression,System.IO.Compression.FileSystem,PresentationFramework,PresentationCore,WindowsBase,UIAutomationClient,UIAutomationTypes
function Get-PublishedFile($version,$filename,$hash) {
    $target = Join-Path $work $filename
    $base = "https://github.com/$env:GITHUB_REPOSITORY/releases/download/v$version"
    curl.exe -fsSL --retry 3 --max-time 180 -o $target "$base/$filename"
    if ($LASTEXITCODE -or (Get-FileHash -LiteralPath $target).Hash -cne $hash) { throw "Bad file $filename" }
    Write-Host "PASS pinned GitHub asset $filename"
    return $target
}
function Wait-Until($label,[int]$seconds,[scriptblock]$check) {
    $clock = [Diagnostics.Stopwatch]::StartNew()
    do {
        $value = & $check
        if ($value) { Write-Host "PASS $label"; return $value }
        Start-Sleep -Milliseconds 700
    } while ($clock.Elapsed.TotalSeconds -lt $seconds)
    Get-Process -Name Codex,YanXiaoBei,*Setup* -ErrorAction SilentlyContinue |
        Select-Object ProcessName,Id,MainWindowTitle | Out-Host
    throw "Timeout: $label"
}
function Get-Pets {
    Get-CimInstance Win32_Process -Filter "Name='YanXiaoBei.exe'" | Where-Object { $_.ExecutablePath -eq $exe }
}
function Start-Fixture {
    $proc = Start-Process -FilePath $fixture -PassThru -WindowStyle Hidden
    $null = Wait-Until 'host window lifetime fixture started' 15 {
        $proc.Refresh()
        if ($proc.HasExited) { throw "Fixture failed $($proc.ExitCode)" }
        return $proc.MainWindowHandle -ne [IntPtr]::Zero
    }
    return $proc
}
function Stop-Fixture($proc) {
    if ($proc.HasExited -or !$proc.CloseMainWindow() -or !$proc.WaitForExit(10000)) { throw 'Host did not exit' }
    $null = Wait-Until 'host exit closed the pet and kept only its watcher' 30 {
        $all = @(Get-Pets)
        return $all.Count -eq 1 -and $all[0].CommandLine -match '--watch\b'
    }
}
function Test-Install($version) {
    $entry = Get-ItemProperty -LiteralPath $reg
    if ($entry.DisplayVersion -ne $version -or $entry.InstallLocation -ne $install -or
        (Get-Content "$install\VERSION.txt" -Raw).Trim() -ne $version -or
        !(Test-Path -LiteralPath $marker)) { throw "Bad registration $version" }
    foreach ($file in @($exe,"$install\Uninstall.exe")) {
        if ((Get-Item -LiteralPath $file).VersionInfo.ProductVersion -ne $version) { throw "Wrong version $file" }
    }
    $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
    if ($shortcut.TargetPath -ne $exe -or $shortcut.Arguments -ne '--watch' -or
        !(Test-Path "$data\autostart-enabled.flag") -or !(Test-Path "$data\autostart-configured.flag")) {
        throw 'Missing startup registration'
    }
    Write-Host "PASS $version installation identity, version, uninstall entry, startup link and flags"
}
function Test-Preferences {
    $ui = Get-Content "$data\ui-settings.json" -Raw | ConvertFrom-Json
    $pos = Get-Content "$data\badge-position.json" -Raw | ConvertFrom-Json
    $prefs = Get-Content "$data\update-preferences.json" -Raw | ConvertFrom-Json
    if (!$ui.quotaVisible -or !$ui.tasksVisible -or !$ui.hideTaskTitles -or $ui.notifyCompletion -ne $false -or
        $ui.scalePercent -ne 120 -or $pos.left -ne 40 -or $pos.top -ne 36 -or
        $prefs.ignoredVersion -ne '0.3.1' -or (Get-FileHash -LiteralPath $marker).Hash -ne $identity) {
        throw 'Preferences or installation ID changed'
    }
    Write-Host 'PASS position, panels, scale, privacy, notification, ignored release and installation ID'
}
$fixture = Join-Path $work 'Codex.exe'
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe "/out:$fixture" "$PSScriptRoot\WindowFixture033.cs"
if ($LASTEXITCODE) { throw 'Fixture compile failed' }
$old = Get-PublishedFile '0.3.2' 'YanXiaoBei-0.3.2-win-x64-Setup.exe' '1FAE0155EC1E2E15D138596EACCCFEAC45AFE231F4D54F09281AA34B58935D77'
$zip = Get-PublishedFile '0.3.3' 'YanXiaoBei-0.3.3-win-x64.zip' '5AB7A552E7282C307B60B0D04416430022239E595C723DA5274ED904B0016073'
[IO.Compression.ZipFile]::ExtractToDirectory($zip,$work)
$reference = Join-Path $work 'YanXiaoBei-0.3.3-win-x64'
# Use the original setup engine without driving its wizard. The app itself must fetch the new installer.
$type = [Reflection.Assembly]::LoadFile($old).GetType('YanXiaoBei.Setup.Installation',$true)
$flags = [Reflection.BindingFlags]'Instance,NonPublic'
$app = $type.GetConstructor($flags,$null,[type[]]@([string],[string]),$null).Invoke([object[]]@($null,$null))
if ($type.GetField('Home',$flags).GetValue($app) -ne $install -or $type.GetField('Data',$flags).GetValue($app) -ne $data) {
    throw 'Unexpected installation root'
}
$type.GetMethod('Execute',$flags).Invoke($app,[object[]]@($false,$true,$false,$false,[Action[string,int]]{ param($text,$n) }))
Test-Install '0.3.2'
$identity = (Get-FileHash -LiteralPath $marker).Hash
[IO.File]::WriteAllText("$data\ui-settings.json",'{"quotaVisible":true,"tasksVisible":true,"hideTaskTitles":true,"notifyCompletion":false,"scalePercent":120}')
[IO.File]::WriteAllText("$data\badge-position.json",'{"left":40,"top":36}')
[IO.File]::WriteAllText("$data\update-preferences.json",'{"ignoredVersion":"0.3.1"}')
Test-Preferences
# Have the published watcher start the app as it does at logon. Forcing SW_HIDE
# on the WPF entry point may prevent ContentRendered from scheduling updates.
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
$watcher = Start-Process -FilePath $shortcut.TargetPath -ArgumentList $shortcut.Arguments -WorkingDirectory $install -WindowStyle Hidden -PassThru
$window = Start-Fixture
$pet = Wait-Until 'original watcher launched --follow' 40 {
    $items = @(Get-Pets | Where-Object { $_.CommandLine -match '--follow\b' })
    if ($items.Count -eq 1) { return Get-Process -Id $items[0].ProcessId }
}
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class PetWindows {
    private delegate bool Callback(IntPtr window, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback callback, IntPtr param);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out int pid);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder value, int capacity);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    public static IntPtr Find(int target, string name, bool trace) {
        IntPtr found = IntPtr.Zero;
        EnumWindows(delegate(IntPtr h, IntPtr data) {
            int id;
            GetWindowThreadProcessId(h, out id);
            if (id == target) {
                StringBuilder title = new StringBuilder(160);
                GetWindowText(h, title, title.Capacity);
                if (trace) Console.WriteLine("Owner {0} visible={1} title=[{2}]",id,IsWindowVisible(h),title);
                if (title.ToString() == name && IsWindowVisible(h)) found=h;
            }
            return true;
        },IntPtr.Zero);
        return found;
    }
}
"@
$uiRoot = [System.Windows.Automation.AutomationElement]::RootElement
$children = [System.Windows.Automation.TreeScope]::Children
$descendants = [System.Windows.Automation.TreeScope]::Descendants
function Find-Name([string]$name) {
    return [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty,$name)
}
$tick = [Diagnostics.Stopwatch]::StartNew()
$dialog = Wait-Until 'unmodified app auto-detected the release' 70 {
    if ($pet.HasExited) { throw "Original app exited $($pet.ExitCode)" }
    $trace = $tick.Elapsed.TotalSeconds -gt 12
    $handle = [PetWindows]::Find($pet.Id,'燕小北发现新版本',$trace)
    if ($handle -ne [IntPtr]::Zero) {
        return [System.Windows.Automation.AutomationElement]::FromHandle($handle)
    }
    if ($trace) {
        $tick.Restart()
        curl.exe -sSL -o NUL --connect-timeout 4 --max-time 8 -w "Latest HTTP %{http_code}" "https://api.github.com/repos/$env:GITHUB_REPOSITORY/releases/latest" | Out-Host
    }
}
$button = Wait-Until 'update enabled for 0.3.2 to 0.3.3' 15 {
    $labels = $dialog.FindAll($descendants,[System.Windows.Automation.Condition]::TrueCondition) |
        ForEach-Object { $_.Current.Name }
    $action = $dialog.FindFirst($descendants,(Find-Name '立即更新'))
    if ($action -and $action.Current.IsEnabled -and ($labels -match '0\.3\.2\s+→\s+新版本 0\.3\.3')) { return $action }
}
$button.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
Write-Host 'Invoked the original update button on this disposable runner'
$null = Wait-Until 'original pet exited after in-app download' 240 {
    if ($uiRoot.FindFirst($children,(Find-Name '燕小北更新未完成'))) { throw 'Original updater reported an error' }
    return $pet.HasExited
}
$next = Wait-Until 'new PID restarted via the updater with --after-update' 100 {
    $all = @(Get-Pets)
    $active = @($all | Where-Object { $_.CommandLine -match '--after-update\b' -and $_.ProcessId -ne $pet.Id })
    if ($all.Count -eq 2 -and $active.Count -eq 1 -and ($all.CommandLine -match '--watch\b')) { return $active[0].ProcessId }
}
Start-Sleep -Seconds 6
Test-Install '0.3.3'
Test-Preferences
$files = @(Get-ChildItem -LiteralPath $reference -Recurse -File)
if ($files.Count -ne 12) { throw 'Unexpected published payload' }
foreach ($item in $files) {
    $equivalent = Join-Path $install $item.FullName.Substring($reference.Length+1)
    if ((Get-FileHash -LiteralPath $item.FullName).Hash -ne (Get-FileHash -LiteralPath $equivalent).Hash) {
        throw "Payload mismatch $($item.Name)"
    }
}
Write-Host 'PASS all 12 installed payload files match the published 0.3.3 ZIP'
Stop-Fixture $window
$window = Start-Fixture
$null = Wait-Until 'exactly one new --follow after reopening host' 40 {
    $all = @(Get-Pets)
    return $all.Count -eq 2 -and ($all.CommandLine -match '--watch\b') -and
        ($all | Where-Object { $_.CommandLine -match '--follow\b' -and $_.ProcessId -ne $next })
}
Start-Sleep -Seconds 6
if (@(Get-Pets).Count -ne 2) { throw 'Follow process count changed' }
Stop-Fixture $window
Test-Preferences
Write-Host 'PASS end-to-end live Windows upgrade and follow (host window fixture only)'
