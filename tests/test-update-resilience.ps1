$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Net.Http,System.Windows.Forms
$repo = Split-Path -Parent $PSScriptRoot
. (Join-Path $repo 'windows-companion\Runtime.ps1')
$dir = Join-Path $repo ('.test-output\resilience-' + [guid]::NewGuid().ToString('N'))
$null = [IO.Directory]::CreateDirectory($dir)
function Assert($condition,[string]$message) { if (-not $condition) { throw $message } }
function Read-FunctionSource($file,$names) {
    $tokens=$null; $errors=$null
    $ast=[Management.Automation.Language.Parser]::ParseFile((Join-Path $repo "windows-companion\$file"),[ref]$tokens,[ref]$errors)
    Assert (!$errors.Count) "Parse error in $file"
    foreach($name in $names) {
        $definition=$ast.Find({param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq $name},$true)
        Assert ($null -ne $definition) "Missing $name"
        $definition.Extent.Text
    }
}
$src = Read-FunctionSource 'Updater.ps1' @('Get-UpdateText','Get-UpdateHash','Invoke-UpdateDownload','Receive-File','Set-UpdateProxy','Set-UpdateStage','Close-UpdateProgress')
foreach($functionSource in $src) {
    # Exercise the actual message loop offscreen, without stealing focus.
    $text=$functionSource.Replace('$form.StartPosition = ''CenterScreen''','$form.ShowInTaskbar=$false; $form.Opacity=0; $form.add_Shown({$state.Opened=$true})')
    . ([scriptblock]::Create($text))
}
$script:progressState = [hashtable]::Synchronized(@{ Done=$false; Message=''; Opened=$false })
try {
    Set-UpdateStage '测试一'
    $deadline = [datetime]::UtcNow.AddSeconds(5)
    while (!$progressState.Opened -and !$progressTask.IsCompleted -and [datetime]::UtcNow -lt $deadline) { Start-Sleep -Milliseconds 50 }
    Assert ($progressState.Opened -and !$progressUi.HadErrors) 'Progress loop failed'
    Set-UpdateStage '测试二'
    Assert ($progressState.Message -eq '测试二') 'Progress stage did not change'
} finally { Close-UpdateProgress }
Assert ($null -eq $progressUi -and $null -eq $progressHost) 'Progress host leaked'
$NonInteractive = $true
function Get-FileHash { throw 'Unavailable in this host' }
$file = Join-Path $dir 'sample.txt'
[IO.File]::WriteAllText($file,'abc')
Assert ((Get-UpdateHash $file) -eq 'BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD') 'Incorrect SHA256'
Assert (-not ([IO.File]::ReadAllText((Join-Path $repo 'windows-companion\Updater.ps1')) -match '\bGet-FileHash\b')) 'Updater still assumes a PowerShell hash cmdlet'
$blocked=$false
try { Receive-File 'https://example.invalid/fixture.zip' $file } catch { $blocked=$_.Exception.Message -match '安全检查' }
Assert $blocked 'Untrusted URL accepted'
$proxy = $env:HTTPS_PROXY; $bypass = $env:NO_PROXY
try {
    $env:HTTPS_PROXY = '127.0.0.1:8080'; $env:NO_PROXY = 'example.invalid,github.com'
    $handler = [Net.Http.HttpClientHandler]::new()
    Set-UpdateProxy $handler 'https://github.com/'
    Assert (!$handler.UseProxy) 'NO_PROXY ignored'
    $handler.Dispose()
    $handler = [Net.Http.HttpClientHandler]::new()
    Set-UpdateProxy $handler 'https://api.github.com/'
    Assert ($handler.UseProxy -and $handler.Proxy.Address.AbsoluteUri -eq 'http://127.0.0.1:8080/') 'Bad proxy default'
} finally {
    $handler.Dispose()
    $env:HTTPS_PROXY = $proxy; $env:NO_PROXY = $bypass
}
$client=[pscustomobject]@{Calls=0; Codes=@()}
$client | Add-Member ScriptMethod GetAsync {
    param($url)
    $code=$this.Codes[$this.Calls++]
    if (!$code) { throw 'simulated network error' }
    $response=[Net.Http.HttpResponseMessage]::new([Net.HttpStatusCode]$code)
    $response.Content=[Net.Http.StringContent]::new('downloaded')
    return [Threading.Tasks.Task]::FromResult($response)
}
foreach ($case in @(
    @{ Codes=@(0,503,200); Error=''; Attempts=3 },
    @{ Codes=@(429,200); Error=''; Attempts=2 },
    @{ Codes=@(500,500,500); Error='HTTP 500'; Attempts=3 },
    @{ Codes=@(404); Error='尚未提供'; Attempts=1 },
    @{ Codes=@(403); Error='限制'; Attempts=1 }
)) {
    [IO.File]::WriteAllText($file,'original')
    $client.Calls=0; $client.Codes=$case.Codes
    $reason=''
    try { Invoke-UpdateDownload $client 'https://example.invalid/download' $file }
    catch { $reason=$_.Exception.Message }
    Assert ($client.Calls -eq $case.Attempts) "Wrong retry count for $($case.Codes) $reason"
    if ($case.Error) {
        Assert ($reason -match $case.Error -and [IO.File]::ReadAllText($file) -eq 'original') "Unexpected failed transfer $reason"
    } else {
        Assert (!$reason -and [IO.File]::ReadAllText($file) -eq 'downloaded') "Retry failed $reason"
    }
}
'PASS: progress thread, .NET SHA256, URL validation, transient retries, bounded retries and permanent errors'
foreach ($text in (Read-FunctionSource 'Updater.ps1' @('Get-TrustedRoot','Get-OwnedPetProcesses'))) {
    . ([scriptblock]::Create($text))
}
$prior = $env:YANXIAOBEI_DATA_DIR
try {
    $env:YANXIAOBEI_DATA_DIR = Join-Path $dir 'windows-companion\custom-data'
    $blocked = $false
    try { Get-TrustedRoot $dir } catch { $blocked = $_.Exception.Message -match '数据目录与安装文件重叠' }
    Assert $blocked 'Update did not protect nested user data'
} finally { $env:YANXIAOBEI_DATA_DIR=$prior }
$bridgePath = Join-Path $dir 'windows-companion\quota-bridge.js'
$launcher = Join-Path $dir 'windows-companion\Launch.ps1'
$snapshot = @(
    @{Name='node.exe';ProcessId=-1;CommandLine='"C:\Program Files\nodejs\node.exe" "'+$bridgePath+'"'},
    @{Name='powershell.exe';ProcessId=-2;CommandLine='powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -File "'+$launcher+'" -Watch'},
    @{Name='node.exe';ProcessId=-3;CommandLine='node.exe other.js "'+$bridgePath+'"'},
    @{Name='pwsh.exe';ProcessId=-4;CommandLine='pwsh.exe -File other.ps1 -File "'+$launcher+'"'}
)
$owned = @(Get-OwnedPetProcesses $snapshot $dir)
Assert ($owned.Count -eq 2 -and $owned[0].ProcessId -eq -1 -and $owned[1].ProcessId -eq -2) 'Mistook a script argument for an installed process'
'PASS: nested user data and unrelated processes protected'

. (Join-Path $repo 'windows-companion\CodexDesktop.ps1')
$script:probes=0
function Get-CodexDesktopProcesses([switch]$IncludeHidden) {
    $script:probes++
    if ($script:probes -gt 1) { return }
    $mock=[pscustomobject]@{HasExited=$false;Disposed=$false}
    $mock | Add-Member ScriptMethod Dispose { $this.Disposed=$true }
    $mock
}
for ($i=0;$i -lt 100;$i++) { Assert (Test-CodexDesktopRunning) 'Lost verified desktop' }
Assert ($script:probes -eq 1) 'Stable process was repeatedly enumerated'
$first=$script:verifiedDesktop
$first.HasExited=$true
Assert (!(Test-CodexDesktopRunning) -and $script:probes -eq 2 -and $first.Disposed) 'Exited GUI handle was retained'
foreach ($text in (Read-FunctionSource 'CodexQuotaPet.ps1' @('Get-BridgeErrorHint','Update-AnimationVisibility'))) {
    . ([scriptblock]::Create($text))
}
Assert ((Get-BridgeErrorHint @{message='Unauthorized 401 secret'}) -match '登录') 'Missing login guidance'
Assert ((Get-BridgeErrorHint @{message='EACCES private file'}) -notmatch 'private') 'Leaked bridge error'
Assert ((Get-BridgeErrorHint @{message='connection timeout'}) -match '网络') 'Missing connection guidance'
$window=[pscustomobject]@{IsVisible=$false;WindowState='Normal'}
$animationTimer=[pscustomobject]@{IsEnabled=$true}
$animationTimer | Add-Member ScriptMethod Stop { $this.IsEnabled=$false }
$animationTimer | Add-Member ScriptMethod Start { $this.IsEnabled=$true }
Update-AnimationVisibility
Assert (!$animationTimer.IsEnabled) 'Hidden animation still running'
$window.IsVisible=$true
Update-AnimationVisibility
Assert $animationTimer.IsEnabled 'Visible animation did not resume'
Initialize-CodexWindowApi
$script:sessionMonitor=$true
[YanXiaoBei.WindowActivation]::SessionLocked=$true
Update-AnimationVisibility
Assert (!$animationTimer.IsEnabled) 'Locked session still rendering'
[YanXiaoBei.WindowActivation]::SessionLocked=$false
Update-AnimationVisibility
Assert $animationTimer.IsEnabled 'Unlocked session did not resume'
'PASS: 100 stable lifecycle checks, 1 process discovery, immediate exit detection, lock/unlock, hidden window and actionable errors'
