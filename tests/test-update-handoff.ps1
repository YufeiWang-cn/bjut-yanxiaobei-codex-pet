param([string]$Fixture)
$ErrorActionPreference='Stop'
$repo=Split-Path -Parent $PSScriptRoot
. (Join-Path $repo 'windows-companion\Runtime.ps1')
function Assert($condition,[string]$message){if(-not $condition){throw $message}}
if ($Fixture) {
    # Run the actual WPF button and its detached installer from a disposable instance.
    Add-Type -AssemblyName PresentationFramework,PresentationCore,WindowsBase
    $appRoot=Join-Path $Fixture 'windows-companion'
    $tokens=$null; $errors=$null
    $ast=[Management.Automation.Language.Parser]::ParseFile((Join-Path $repo 'windows-companion\CodexQuotaPet.ps1'),[ref]$tokens,[ref]$errors)
    foreach($name in @('Start-UpdateProgram','New-ReleaseUpdateDialog','Update-InstallHandoff')){
        $def=$ast.Find({param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq $name},$true)
        . ([scriptblock]::Create($def.Extent.Text))
    }
    $window=[Windows.Window]::new()
    $statusText=[Windows.Controls.TextBlock]::new()
    $updateTimer=[Windows.Threading.DispatcherTimer]::new()
    $result=[pscustomobject]@{local='0.2.11';latest='0.2.12';summary='升级测试';downloads=@{windows='https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.2.12/bjut-yanxiaobei-windows.zip'}}
    $dialog=New-ReleaseUpdateDialog $result
    $buttons=@($dialog.Content.Children|Where-Object {$_ -is [Windows.Controls.StackPanel]})[0].Children
    $button=$buttons | Where-Object Tag -eq 'install'
    $button.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Button]::ClickEvent))
    Assert ($dialog.Tag -eq 'install') 'WPF install click not dispatched'
    $script:closed=$false
    $window.add_Closed({$script:closed=$true})
    Start-UpdateProgram $result
    Assert (-not $script:closed) 'UI exited before package verification'
    $first=$script:installProcess.Id
    Start-UpdateProgram $result
    Assert ($script:installProcess.Id -eq $first) 'Duplicate installer'
    $until=[DateTime]::UtcNow.AddSeconds(60)
    while($script:installProcess -and !$script:closed -and [DateTime]::UtcNow -lt $until){
        Update-InstallHandoff
        Start-Sleep -Milliseconds 50
    }
    Assert ($script:closed -or !$script:installProcess) 'Timed out waiting for handoff'
    if ($script:closed) {
        Assert (Test-Path -LiteralPath (Join-Path $Fixture 'downloaded')) 'Closed window before download'
        [IO.File]::WriteAllText((Join-Path $Fixture 'ui-result'),'closed')
        $script:installProcess.Dispose()
        $script:installReady.Dispose()
    } else {
        Assert ($statusText.Text -match '原版本继续运行') 'Missing installer failure status'
        [IO.File]::WriteAllText((Join-Path $Fixture 'ui-result'),'kept')
    }
    return
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$dir=Join-Path $repo ('.test-output\handoff-'+[guid]::NewGuid().ToString('N'))
$utf8=[Text.UTF8Encoding]::new($true)
$source=Join-Path $dir 'release\bjut-yanxiaobei-windows'
$core=Join-Path $source 'windows-companion'
$null=New-Item -ItemType Directory -Path $core -Force
[IO.File]::WriteAllText((Join-Path $source 'VERSION.txt'),'0.2.12')
foreach($name in @('CodexQuotaPet.ps1','MainWindow.xaml','Runtime.ps1','quota-bridge.js','Update.vbs','Updater.ps1',
    'activity-state.js','CodexDesktop.ps1','BridgeSupervisor.ps1','animation-timing.json','Configure-Autostart.ps1',
    'CodexPetWatcher.ps1','Diagnostics.ps1','update-check.js','Get-ReleaseJson.ps1','platform-paths.js')){
    [IO.File]::WriteAllText((Join-Path $core $name),'fixture')
}
Copy-Item -LiteralPath (Join-Path $repo 'windows-companion\Start.vbs') -Destination $core
$tokens=$null; $errors=$null
$ast=[Management.Automation.Language.Parser]::ParseFile((Join-Path $repo 'windows-companion\CodexQuotaPet.ps1'),[ref]$tokens,[ref]$errors)
$confirmation=$ast.Find({param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Confirm-PetStartup'},$true)
$launch=@'
param([switch]$Watch)
$root=Split-Path -Parent $PSScriptRoot
$mode=if($Watch){'watch'}else{'pet'}
[IO.File]::WriteAllText((Join-Path $root ($mode+'.started')),[IO.File]::ReadAllText((Join-Path $root 'VERSION.txt')))
$script:startupReadyName=$env:YANXIAOBEI_START_READY
'@
[IO.File]::WriteAllText((Join-Path $core 'Launch.ps1'),($launch+[Environment]::NewLine+$confirmation.Extent.Text+[Environment]::NewLine+'if (!(Test-Path -LiteralPath (Join-Path $root "no-signal"))) { Confirm-PetStartup }'),$utf8)
$zip=Join-Path $dir 'fixture.zip'
[IO.Compression.ZipFile]::CreateFromDirectory((Split-Path -Parent $source),$zip)
$sha=(Get-FileHash -LiteralPath $zip).Hash
$original=[IO.File]::ReadAllText((Join-Path $repo 'windows-companion\Updater.ps1'))
# Keep the actual installer, signal, file replacement and startup. Stub network and modal dialogs only.
$local=@'
function Receive-File([string]$url,[string]$destination,[int]$seconds=45) {
    if([Environment]::CurrentDirectory.TrimEnd('\') -ne [IO.Path]::GetTempPath().TrimEnd('\')) {throw 'Wrong working directory'}
    if ($url.EndsWith('.zip')) {
        if (Test-Path -LiteralPath (Join-Path $InstallRoot 'local-fallback')) { throw 'fixture ZIP failure' }
        Copy-Item -LiteralPath (Join-Path $InstallRoot 'fixture.zip') -Destination $destination
    } else {
        if (Test-Path -LiteralPath (Join-Path $InstallRoot 'network-error')) { throw 'fixture download failure' }
        Copy-Item -LiteralPath (Join-Path $InstallRoot 'fixture.txt') -Destination $destination
        [IO.File]::WriteAllText((Join-Path $InstallRoot 'downloaded'),'ok')
    }
}
'@
$scriptText=$original.Replace('function Receive-File(', 'function Original-ReceiveFile(').Replace('function Expand-TrustedArchive(',($local+"`r`nfunction Expand-TrustedArchive("))
$scriptText=$scriptText.Replace("else { Show-Info (Get-UpdateText `"更新完成，当前版本为 v`$TargetVersion。`" `"Update completed. Current version v`$TargetVersion.`") }",'else { [IO.File]::WriteAllText((Join-Path $InstallRoot ''done''),''ok'') }')
$scriptText=$scriptText.Replace('if ($NonInteractive -or $TestExtractOnly) { return }','return')
$scriptText=$scriptText.Replace('$temporary = Join-Path ([IO.Path]::GetTempPath())', '$temporary = Join-Path $InstallRoot')
$scriptText=$scriptText.Replace('$choice = [Windows.Forms.MessageBox]::Show($prompt,(Get-UpdateText ''燕小北 · 下载中断'' ''YanXiaoBei · Download interrupted''),''YesNo'',''Question'',''Button2'')','$choice = ''Yes''')
$scriptText=$scriptText.Replace('if ($picker.ShowDialog() -ne ''OK'') { return $false }','$picker.FileName = Join-Path $InstallRoot ''fixture.zip''')
$scriptText=$scriptText.Replace("[Windows.Forms.MessageBox]::Show(`$_.Exception.Message,(Get-UpdateText '燕小北更新失败' 'YanXiaoBei update failed'),[Windows.Forms.MessageBoxButtons]::OK,[Windows.Forms.MessageBoxIcon]::Error) | Out-Null",'[IO.File]::WriteAllText((Join-Path $InstallRoot ''error.txt''),$_.Exception.Message)')
foreach($case in @('network-error','checksum','discovery-error','success','local-fallback','no-signal')){
    $install=Join-Path $dir ($case+' 下载 (1)')
    $old=Join-Path $install 'windows-companion'
    $null=New-Item -ItemType Directory -Path $old -Force
    [IO.File]::WriteAllText((Join-Path $install 'VERSION.txt'),'0.2.11')
    [IO.File]::WriteAllText((Join-Path $old 'CodexQuotaPet.ps1'),'# old')
    $installer = $scriptText
    if ($case -eq 'discovery-error') {
        $installer = $installer.Replace('function Get-UpdateProcesses {','function Get-UpdateProcesses { throw ''process discovery failed'';')
    }
    [IO.File]::WriteAllText((Join-Path $old 'Updater.ps1'),$installer,$utf8)
    Copy-Item -LiteralPath $zip -Destination $install
    if ($case -in @('network-error','local-fallback','no-signal')) { [IO.File]::WriteAllText((Join-Path $install $case),'test') }
    $hash=if($case -eq 'checksum'){'0'*64}else{$sha}
    [IO.File]::WriteAllText((Join-Path $install 'fixture.txt'),($hash+'  bjut-yanxiaobei-windows.zip'))
    $hostPath=(Get-Process -Id $PID).Path
    $args='-NoProfile -ExecutionPolicy Bypass -STA -File "'+$PSCommandPath+'" -Fixture "'+$install+'"'
    $ui=Start-Process -FilePath $hostPath -ArgumentList $args -WorkingDirectory $old -WindowStyle Hidden -PassThru
    try {
        Assert ($ui.WaitForExit(90000) -and $ui.ExitCode -eq 0) ('WPF handoff process failed in '+$case)
    } finally { if(!$ui.HasExited){$ui.Kill();$ui.WaitForExit()}; $ui.Dispose() }
    $result=[IO.File]::ReadAllText((Join-Path $install 'ui-result'))
    $errorPath=Join-Path $install 'error.txt'
    $pet=Join-Path $install 'pet.started'
    if ($case -in @('success','local-fallback','no-signal')) {
        Assert ($result -eq 'closed') 'Verified package did not release pet'
        $until=[DateTime]::UtcNow.AddSeconds(60)
        $done=Join-Path $install 'done'
        while (!(Test-Path -LiteralPath $done) -and !(Test-Path -LiteralPath $errorPath) -and [DateTime]::UtcNow -lt $until){Start-Sleep -Milliseconds 100}
        if ($case -eq 'no-signal') {
            $failure = [IO.File]::ReadAllText($errorPath)
            Assert ($failure -match '未确认启动' -and !(Test-Path -LiteralPath $done)) 'False success without a startup signal'
            $backup = ($failure -split '\n')[-1].Trim()
            Assert ($backup.StartsWith($install+'\') -and [IO.File]::ReadAllText((Join-Path $backup 'VERSION.txt')) -eq '0.2.11') 'Lost startup backup'
        } else {
            if(Test-Path -LiteralPath $errorPath){throw [IO.File]::ReadAllText($errorPath)}
            Assert (Test-Path -LiteralPath $done) 'Startup not acknowledged'
        }
        # A late launch can legitimately arrive after the updater has already
        # kept the backup. Check that outcome separately from the launch marker.
        while (!(Test-Path -LiteralPath $pet) -and [DateTime]::UtcNow -lt $until) { Start-Sleep -Milliseconds 100 }
        Assert ([IO.File]::ReadAllText($pet) -eq '0.2.12') 'Updated launcher did not restart'
        Assert (!(Test-Path -LiteralPath (Join-Path $install 'watch.started'))) 'Follow mode changed'
    } else {
        Assert ($result -eq 'kept') 'Failed update closed the pet'
        Assert ([IO.File]::ReadAllText((Join-Path $install 'VERSION.txt')) -eq '0.2.11') 'Failed update touched install'
        $pattern=if($case -eq 'checksum'){'SHA256'}elseif ($case -eq 'discovery-error'){'process discovery failed'}else{'fixture download failure'}
        Assert ([IO.File]::ReadAllText($errorPath) -match $pattern) 'Wrong update failure'
    }
    'PASS: WPF install button and detached updater '+$case
}
