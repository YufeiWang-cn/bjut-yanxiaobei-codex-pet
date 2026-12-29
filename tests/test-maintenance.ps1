$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression,System.IO.Compression.FileSystem
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class MaintenanceDirectoryLock {
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    public static extern SafeFileHandle CreateFile(string path, uint access, uint share, IntPtr security, uint mode, uint flags, IntPtr template);
}
'@
$repoRoot=Split-Path -Parent $PSScriptRoot
$testRoot=Join-Path $repoRoot ('.test-output\maintenance-'+[Guid]::NewGuid().ToString('N'))
$entryPending=$false
function Assert($condition,$message){if(-not $condition){throw $message}}
function New-FakeInstall([string]$root,[string]$version){
    $null=New-Item -ItemType Directory -Path (Join-Path $root 'windows-companion') -Force
    [IO.File]::WriteAllText((Join-Path $root 'VERSION.txt'),$version)
    [IO.File]::WriteAllText((Join-Path $root 'windows-companion\CodexQuotaPet.ps1'),'# fixture')
    foreach ($file in @('Start.vbs','Launch.ps1','MainWindow.xaml','Runtime.ps1','quota-bridge.js','Update.vbs','Updater.ps1')) {
        [IO.File]::WriteAllText((Join-Path $root ('windows-companion\'+$file)),'fixture')
    }
    [IO.File]::WriteAllText((Join-Path $root 'README.md'),'fixture')
}
try{
    $install=Join-Path $testRoot 'bjut-yanxiaobei-windows';New-FakeInstall $install '0.2.5'
    [IO.File]::WriteAllText((Join-Path $install 'windows-companion\obsolete-core.txt'),'old')
    [IO.File]::WriteAllText((Join-Path $install 'personal-note.txt'),'keep')
    $installData=Join-Path $testRoot 'update-data\BJUT-YanXiaoBei';$null=New-Item -ItemType Directory -Path $installData -Force
    [IO.File]::WriteAllText((Join-Path $installData 'ui-settings.json'),'{}')
    $source=Join-Path $testRoot 'source\bjut-yanxiaobei-windows';New-FakeInstall $source '0.2.6'
    [IO.File]::WriteAllText((Join-Path $source 'windows-companion\new-core.txt'),'new')
    $zip=Join-Path $testRoot 'bjut-yanxiaobei-windows.zip';[IO.Compression.ZipFile]::CreateFromDirectory((Split-Path -Parent $source),$zip)
    $sum=Join-Path $testRoot 'SHA256SUMS.txt';[IO.File]::WriteAllText($sum,((Get-FileHash $zip -Algorithm SHA256).Hash+'  bjut-yanxiaobei-windows.zip'))
    $url='https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.2.6/bjut-yanxiaobei-windows.zip'
    $output=& (Join-Path $repoRoot 'windows-companion\Updater.ps1') -InstallRoot $install -TargetVersion 0.2.6 -DownloadUrl $url -TestExtractOnly -PackagePath $zip -ChecksumPath $sum
    Assert ($output -match 'PASS') 'Updater did not validate a clean release archive'
    foreach($marker in @('.git','macos-companion','codex-native')){
        $mixed=Join-Path $testRoot ('mixed-'+$marker)
        New-FakeInstall $mixed '0.2.5'
        if($marker -eq '.git'){[IO.File]::WriteAllText((Join-Path $mixed $marker),'gitdir: fixture')}
        else{$null=New-Item -ItemType Directory -Path (Join-Path $mixed $marker)}
        $rejected=$false
        try{& (Join-Path $repoRoot 'windows-companion\Updater.ps1') -InstallRoot $mixed -TargetVersion 0.2.6 -DownloadUrl $url -NonInteractive -NoRestart -PackagePath $zip -ChecksumPath $sum | Out-Null}
        catch{$rejected=$_.Exception.Message -match '源码或多平台'}
        Assert $rejected ('Updater allowed a shared installation: '+$marker)
        Assert ((Get-Content -Raw -LiteralPath (Join-Path $mixed 'VERSION.txt')) -eq '0.2.5') 'Protected install changed'
    }
    'PASS: source and multi-platform installations cannot be overwritten with a Windows-only archive'
    # Hold a real directory handle without FILE_SHARE_DELETE, just as another
    # terminal/explorer may do. The updater must not try to delete this directory.
    $directoryLock=[MaintenanceDirectoryLock]::CreateFile((Join-Path $install 'windows-companion'),0,3,[IntPtr]::Zero,3,0x02000000,[IntPtr]::Zero)
    Assert (-not $directoryLock.IsInvalid) 'Could not hold the install directory open'
    $previousLocation=Get-Location; $previousDirectory=[Environment]::CurrentDirectory
    try{
        Set-Location -LiteralPath (Join-Path $install 'windows-companion')
        [Environment]::CurrentDirectory=Join-Path $install 'windows-companion'
        $output=& (Join-Path $repoRoot 'windows-companion\Updater.ps1') -InstallRoot $install -TargetVersion 0.2.6 -DownloadUrl $url -NonInteractive -NoRestart -PackagePath $zip -ChecksumPath $sum
        Assert ((Get-Location).Path -eq (Join-Path $install 'windows-companion')) 'Updater changed caller location'
        Assert ([Environment]::CurrentDirectory -eq (Join-Path $install 'windows-companion')) 'Updater changed caller native cwd'
    }finally{
        Set-Location -LiteralPath $previousLocation.Path; [Environment]::CurrentDirectory=$previousDirectory
        $directoryLock.Dispose()
    }
    Assert ($output -match 'PASS') 'Updater did not finish an in-place update'
    Assert ((Get-Content -Raw -LiteralPath (Join-Path $install 'VERSION.txt')).Trim() -eq '0.2.6') 'Updater did not replace the installed version'
    Assert (Test-Path -LiteralPath (Join-Path $install 'windows-companion\new-core.txt')) 'Updater did not install new core files'
    Assert (-not(Test-Path -LiteralPath (Join-Path $install 'windows-companion\obsolete-core.txt'))) 'Updater left obsolete core files'
    Assert (Test-Path -LiteralPath (Join-Path $installData 'ui-settings.json')) 'Updater changed user data outside the install directory'
    Assert ((Get-Content -Raw -LiteralPath (Join-Path $install 'personal-note.txt')) -eq 'keep') 'Updater changed an unmanaged root file'

    # A file lock must fail safely after earlier replacements, not publish a
    # newer version marker or leave a mixture of old and new core files.
    foreach($mode in @('replace','prune')){
        $lockedInstall=Join-Path $testRoot ('locked-'+$mode+'\bjut-yanxiaobei-windows');New-FakeInstall $lockedInstall '0.2.5'
        $lockedFile=Join-Path $lockedInstall 'windows-companion\z-locked.txt'
        [IO.File]::WriteAllText($lockedFile,'locked-old')
        [IO.File]::WriteAllText((Join-Path $lockedInstall 'windows-companion\a-obsolete.txt'),'obsolete-old')
        $lockedSource=Join-Path $testRoot ('source-'+$mode+'\bjut-yanxiaobei-windows');New-FakeInstall $lockedSource '0.2.6'
        [IO.File]::WriteAllText((Join-Path $lockedSource 'README.md'),'changed-readme')
        [IO.File]::WriteAllText((Join-Path $lockedSource 'windows-companion\CodexQuotaPet.ps1'),'# changed core')
        [IO.File]::WriteAllText((Join-Path $lockedSource 'windows-companion\new-core.txt'),'new')
        if($mode -eq 'replace'){[IO.File]::WriteAllText((Join-Path $lockedSource 'windows-companion\z-locked.txt'),'locked-new')}
        $lockedZip=Join-Path $testRoot ($mode+'.zip');[IO.Compression.ZipFile]::CreateFromDirectory((Split-Path -Parent $lockedSource),$lockedZip)
        $lockedSum=Join-Path $testRoot ($mode+'-sums.txt');[IO.File]::WriteAllText($lockedSum,((Get-FileHash $lockedZip -Algorithm SHA256).Hash+'  bjut-yanxiaobei-windows.zip'))
        $before=@{};foreach($file in Get-ChildItem -LiteralPath $lockedInstall -File -Recurse){$before[$file.FullName]=(Get-FileHash -LiteralPath $file.FullName).Hash}
        $lock=[IO.File]::Open($lockedFile,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
        $failed=$false
        try{
            & (Join-Path $repoRoot 'windows-companion\Updater.ps1') -InstallRoot $lockedInstall -TargetVersion 0.2.6 -DownloadUrl $url -NonInteractive -NoRestart -PackagePath $lockedZip -ChecksumPath $lockedSum | Out-Null
        }catch{$failed=$true;Assert ($_.Exception.Message -match '已恢复原版本') 'Updater did not report successful rollback'}finally{$lock.Dispose()}
        Assert $failed "Updater ignored a locked file during $mode"
        foreach($file in $before.Keys){Assert ((Get-FileHash -LiteralPath $file).Hash -eq $before[$file]) "Rollback changed $file"}
        Assert (@(Get-ChildItem -LiteralPath $lockedInstall -File -Recurse).Count -eq $before.Count) 'Rollback left newly installed files'
        # Releasing the lock must allow retrying the very same installation.
        & (Join-Path $repoRoot 'windows-companion\Updater.ps1') -InstallRoot $lockedInstall -TargetVersion 0.2.6 -DownloadUrl $url -NonInteractive -NoRestart -PackagePath $lockedZip -ChecksumPath $lockedSum | Out-Null
        Assert ((Get-Content -Raw -LiteralPath (Join-Path $lockedInstall 'VERSION.txt')).Trim() -eq '0.2.6') 'Retry after releasing a lock failed'
    }

    # Real installed-path launcher, watcher and bridge processes must be stopped;
    # a process with the same script name in another directory must survive.
    $running=Join-Path $testRoot 'running (1)\bjut-yanxiaobei-windows';New-FakeInstall $running '0.2.5'
    $other=Join-Path $testRoot 'other\bjut-yanxiaobei-windows';New-FakeInstall $other '0.2.5'
    $hostExe=(Get-Process -Id $PID).Path
    $helpers=@();$unrelated=$null;$bridgeChild=$null
    try{
        foreach($name in @('Launch.ps1','CodexPetWatcher.ps1')){
            $script=Join-Path $running ('windows-companion\'+$name)
            [IO.File]::WriteAllText($script,'param([switch]$Watch); while($true){Start-Sleep -Seconds 1}')
            $helpers+=Start-Process -FilePath $hostExe -ArgumentList ('-NoProfile -File "'+$script+'" -Watch') -WorkingDirectory (Split-Path -Parent $script) -WindowStyle Hidden -PassThru
        }
        $otherScript=Join-Path $other 'windows-companion\Launch.ps1'
        [IO.File]::WriteAllText($otherScript,'while($true){Start-Sleep -Seconds 1}')
        $unrelated=Start-Process -FilePath $hostExe -ArgumentList ('-NoProfile -File "'+$otherScript+'"') -WindowStyle Hidden -PassThru
        . (Join-Path $repoRoot 'windows-companion\Runtime.ps1')
        $bridgeScript=Join-Path $running 'windows-companion\quota-bridge.js'
        $childMarker=Join-Path $testRoot 'bridge-child.pid'
        [IO.File]::WriteAllText($bridgeScript,'const child=require("child_process").spawn(process.execPath,["-e","setInterval(()=>{},1000)"],{stdio:"ignore"});require("fs").writeFileSync(process.argv[2],String(child.pid));setInterval(()=>{},1000)')
        $helpers+=Start-Process -FilePath (Get-CompanionNode) -ArgumentList ('"'+$bridgeScript+'" "'+$childMarker+'"') -WorkingDirectory (Split-Path -Parent $bridgeScript) -WindowStyle Hidden -PassThru
        $deadline=[DateTime]::UtcNow.AddSeconds(5)
        while(-not(Test-Path -LiteralPath $childMarker) -and [DateTime]::UtcNow -lt $deadline){Start-Sleep -Milliseconds 50}
        Assert (Test-Path -LiteralPath $childMarker) 'Fixture bridge did not start its child process'
        $bridgeChild=Get-Process -Id ([int](Get-Content -Raw -LiteralPath $childMarker))
        & (Join-Path $repoRoot 'windows-companion\Updater.ps1') -InstallRoot $running -TargetVersion 0.2.6 -DownloadUrl $url -NonInteractive -NoRestart -PackagePath $zip -ChecksumPath $sum | Out-Null
        foreach($helper in $helpers){Assert ($helper.WaitForExit(1000)) 'Updater left an installed helper process alive'}
        Assert ($bridgeChild.WaitForExit(1000)) 'Updater left a bridge-owned child process alive'
        Assert (-not $unrelated.HasExited) 'Updater stopped another installation'
    }finally{
        foreach($helper in @($helpers)+@($unrelated)+@($bridgeChild)){if($helper){if(-not $helper.HasExited){$helper.Kill();$helper.WaitForExit()};$helper.Dispose()}}
    }

    # Invalid checksums and path traversal must fail before any installed file
    # or helper process is touched, even in noninteractive mode.
    $invalidInstall=Join-Path $testRoot 'invalid\bjut-yanxiaobei-windows';New-FakeInstall $invalidInstall '0.2.5'
    $invalidSum=Join-Path $testRoot 'invalid-sums.txt';[IO.File]::WriteAllText($invalidSum,(('0'*64)+'  bjut-yanxiaobei-windows.zip'))
    $failed=$false
    try{& (Join-Path $repoRoot 'windows-companion\Updater.ps1') -InstallRoot $invalidInstall -TargetVersion 0.2.6 -DownloadUrl $url -NonInteractive -NoRestart -PackagePath $zip -ChecksumPath $invalidSum | Out-Null}catch{$failed=$true}
    Assert $failed 'Updater accepted an invalid checksum'
    $incomplete=Join-Path $testRoot 'missing-start.zip'
    Copy-Item -LiteralPath $zip -Destination $incomplete
    $archive=[IO.Compression.ZipFile]::Open($incomplete,[IO.Compression.ZipArchiveMode]::Update)
    try {
        $startEntry=$archive.Entries | Where-Object { $_.FullName.Replace('\','/') -eq 'bjut-yanxiaobei-windows/windows-companion/Start.vbs' }
        $startEntry.Delete()
    } finally { $archive.Dispose() }
    [IO.File]::WriteAllText($invalidSum,((Get-FileHash $incomplete).Hash+'  bjut-yanxiaobei-windows.zip'))
    $failed=$false
    try{& (Join-Path $repoRoot 'windows-companion\Updater.ps1') -InstallRoot $invalidInstall -TargetVersion 0.2.6 -DownloadUrl $url -NonInteractive -NoRestart -PackagePath $incomplete -ChecksumPath $invalidSum | Out-Null}
    catch{$failed=$_.Exception.Message -match 'Start\.vbs'}
    Assert $failed 'Missing Windows launcher was not rejected before installation'
    $unsafeZip=Join-Path $testRoot 'unsafe.zip';$archive=[IO.Compression.ZipFile]::Open($unsafeZip,[IO.Compression.ZipArchiveMode]::Create)
    try{$null=$archive.CreateEntry('../escaped-update.txt')}finally{$archive.Dispose()}
    [IO.File]::WriteAllText($invalidSum,((Get-FileHash $unsafeZip -Algorithm SHA256).Hash+'  bjut-yanxiaobei-windows.zip'))
    $failed=$false
    try{& (Join-Path $repoRoot 'windows-companion\Updater.ps1') -InstallRoot $invalidInstall -TargetVersion 0.2.6 -DownloadUrl $url -NonInteractive -NoRestart -PackagePath $unsafeZip -ChecksumPath $invalidSum | Out-Null}catch{$failed=$true;Assert ($_.Exception.Message -match '越界路径') 'Updater did not reject ZIP traversal explicitly'}
    Assert $failed 'Updater accepted an unsafe archive'
    Assert ((Get-Content -Raw -LiteralPath (Join-Path $invalidInstall 'VERSION.txt')) -eq '0.2.5') 'Invalid package changed the installed version'

    # Exercise the real root-level VBS entry: it must detach cwd and run a
    # temporary updater even when its original core script gets replaced.
    $entryInstall=Join-Path $testRoot 'entry (1)\bjut-yanxiaobei-windows';New-FakeInstall $entryInstall '0.2.5'
    $entryUpdater=[IO.File]::ReadAllText((Join-Path $repoRoot 'windows-companion\Updater.ps1'))
    # The VBS host detaches. Publish a result only after the fixture updater's
    # own finally has run, so teardown cannot race file replacement or cleanup.
    $start=$entryUpdater.IndexOf('$ErrorActionPreference = ''Stop''',[StringComparison]::Ordinal)
    Assert ($start -ge 0) 'Missing updater entry point'
    $entryUpdater=$entryUpdater.Insert($start,"try {`r`n")+@'

} catch {
    [IO.File]::WriteAllText((Join-Path $InstallRoot 'entry-error.txt'), ($_ | Out-String))
    throw
} finally {
    [IO.File]::WriteAllText((Join-Path $InstallRoot 'entry-done.txt'), '')
}
'@
    [IO.File]::WriteAllText((Join-Path $entryInstall 'windows-companion\Updater.ps1'),$entryUpdater,[Text.UTF8Encoding]::new($true))
    Copy-Item -LiteralPath (Join-Path $repoRoot 'windows-companion\Update.vbs') -Destination (Join-Path $entryInstall 'Update.vbs')
    $entryArguments='//nologo "'+(Join-Path $entryInstall 'Update.vbs')+'" "0.2.6" "'+$url+'" "0" "-NonInteractive" "-NoRestart" "-PackagePath" "'+$zip+'" "-ChecksumPath" "'+$sum+'"'
    $entry=Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\cscript.exe') -ArgumentList $entryArguments -WorkingDirectory (Join-Path $entryInstall 'windows-companion') -WindowStyle Hidden -PassThru
    $entryPending=$true
    try{
        Assert ($entry.WaitForExit(5000)) 'VBS update entry did not exit'
        Assert ($entry.ExitCode -eq 0) 'VBS update entry failed'
        $done=Join-Path $entryInstall 'entry-done.txt'
        $deadline=[DateTime]::UtcNow.AddSeconds(60)
        while(!(Test-Path -LiteralPath $done) -and [DateTime]::UtcNow -lt $deadline){Start-Sleep -Milliseconds 100}
        Assert (Test-Path -LiteralPath $done) "Timed out waiting for VBS updater. Fixture retained at $testRoot"
        $entryPending=$false
        $entryError=Join-Path $entryInstall 'entry-error.txt'
        if(Test-Path -LiteralPath $entryError){throw ('VBS temporary updater error: '+(Get-Content -Raw -LiteralPath $entryError))}
        Assert ((Get-Content -Raw -LiteralPath (Join-Path $entryInstall 'VERSION.txt')).Trim() -eq '0.2.6') 'VBS temporary updater failed to install'
        Assert ([IO.File]::ReadAllText((Join-Path $entryInstall 'windows-companion\new-core.txt')) -ceq 'new') 'VBS updater did not install the new core'
    }finally{if(-not $entry.HasExited){$entry.Kill();$entry.WaitForExit()};$entry.Dispose()}

    $keep=Join-Path $testRoot 'keep\bjut-yanxiaobei-windows';New-FakeInstall $keep '0.2.5'
    $keepData=Join-Path $testRoot 'keep\BJUT-YanXiaoBei';$null=New-Item -ItemType Directory -Path $keepData -Force
    [IO.File]::WriteAllText((Join-Path $keepData 'ui-settings.json'),'{}')
    & (Join-Path $repoRoot 'windows-companion\Uninstaller.ps1') -InstallRoot $keep -Mode Keep -NonInteractive -DataDirectory $keepData -StartupDirectory (Join-Path $testRoot 'startup') | Out-Null
    Assert (Test-Path -LiteralPath $keepData) 'Keep-data uninstall deleted preferences'
    Assert (-not(Test-Path -LiteralPath (Join-Path $keep 'windows-companion'))) 'Keep-data uninstall left core files'

    $clear=Join-Path $testRoot 'clear\bjut-yanxiaobei-windows';New-FakeInstall $clear '0.2.5'
    $clearData=Join-Path $testRoot 'clear\BJUT-YanXiaoBei';$null=New-Item -ItemType Directory -Path $clearData -Force
    & (Join-Path $repoRoot 'windows-companion\Uninstaller.ps1') -InstallRoot $clear -Mode Clear -NonInteractive -DataDirectory $clearData -StartupDirectory (Join-Path $testRoot 'startup') | Out-Null
    Assert (-not(Test-Path -LiteralPath $clearData)) 'Clear-data uninstall left preferences'
    Assert (-not(Test-Path -LiteralPath (Join-Path $clear 'windows-companion'))) 'Clear-data uninstall left core files'
    'PASS: locked directories, cwd restore, atomic replacement/prune rollback, retry, helper/child process isolation, checksum/path safety and keep/clear uninstall'
}finally{if(!$entryPending -and (Test-Path -LiteralPath $testRoot)){Remove-Item -LiteralPath $testRoot -Recurse -Force}}
