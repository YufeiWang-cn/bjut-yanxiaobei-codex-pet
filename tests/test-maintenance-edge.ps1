$ErrorActionPreference='Stop'
$repoRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $repoRoot 'windows-companion\Runtime.ps1')
$node=Get-CompanionNode
$testRoot=Join-Path $repoRoot ('.test-output\maintenance-edge-'+[Guid]::NewGuid().ToString('N'))
function Assert($condition,$message){if(-not $condition){throw $message}}
function New-Fixture([string]$name){
    $root=Join-Path $testRoot $name
    $null=New-Item -ItemType Directory -Path (Join-Path $root 'windows-companion') -Force
    [IO.File]::WriteAllText((Join-Path $root 'VERSION.txt'),'0.2.8')
    [IO.File]::WriteAllText((Join-Path $root 'windows-companion\CodexQuotaPet.ps1'),'# fixture')
    Copy-Item -LiteralPath (Join-Path $repoRoot 'windows-companion\Runtime.ps1') -Destination (Join-Path $root 'windows-companion')
    return $root
}
$oldDataOverride=$env:YANXIAOBEI_DATA_DIR
$uninstaller=Join-Path $repoRoot 'windows-companion\Uninstaller.ps1'
$oldLocation=Get-Location; $oldNative=[Environment]::CurrentDirectory
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class UninstallDirectoryLock {
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern SafeFileHandle CreateFile(string path,uint access,uint share,IntPtr security,uint mode,uint flags,IntPtr template);
}
'@
try{
    $env:YANXIAOBEI_DATA_DIR=Join-Path $testRoot 'fixture\BJUT-YanXiaoBei'
    $query=New-Fixture 'query'
    $runtime='function Get-CompanionNode { return '''+$node.Replace("'","''")+''' }'
    [IO.File]::WriteAllText((Join-Path $query 'windows-companion\Runtime.ps1'),$runtime,[Text.UTF8Encoding]::new($true))
    foreach($case in @(
        @{Status='error';Fail=$true;Text='检查更新失败';Message='fixture network failure'},
        @{Status='current';Fail=$false;Text='最新版本'},
        @{Status='ahead';Fail=$false;Text='高于'},
        @{Status='no-release';Fail=$false;Text='没有可用'},
        @{Status='invalid';Fail=$true;Text='无效状态'}
    )){
        $result=@{status=$case.Status;message=$case.Message}|ConvertTo-Json -Compress
        [IO.File]::WriteAllText((Join-Path $query 'windows-companion\update-check.js'),('console.log('+($result|ConvertTo-Json -Compress)+')'))
        $failed=$false; $output=''
        try{$output=& (Join-Path $repoRoot 'windows-companion\Updater.ps1') -InstallRoot $query -NonInteractive -NoRestart}catch{$failed=$true;$output=$_.Exception.Message}
        Assert ($failed -eq $case.Fail) ('Wrong updater outcome: '+$case.Status)
        Assert (($output -join '') -match $case.Text) ('Wrong updater message: '+$case.Status)
    }
    foreach($javascript in @('console.log("not json")','process.exit(7)')){
        [IO.File]::WriteAllText((Join-Path $query 'windows-companion\update-check.js'),$javascript)
        $failed=$false
        try{& (Join-Path $repoRoot 'windows-companion\Updater.ps1') -InstallRoot $query -NonInteractive -NoRestart|Out-Null}catch{$failed=$true}
        Assert $failed 'Invalid checker output was reported as current'
    }
    # The detached updater and uninstaller must honor the same preference even
    # without the full application UI. Never consult the real user profile.
    $englishData=Join-Path $testRoot 'english-data\BJUT-YanXiaoBei'
    $null=[IO.Directory]::CreateDirectory($englishData)
    $pref=Join-Path $englishData 'ui-settings.json'
    [IO.File]::WriteAllText($pref,'{"language":"en","futurePref":3}')
    $english=New-Fixture 'English'
    $env:YANXIAOBEI_DATA_DIR=$englishData
    [IO.File]::WriteAllText((Join-Path $english 'windows-companion\update-check.js'),'console.log(JSON.stringify({status:process.env.YANXIAOBEI_LANGUAGE === "en" ? "current" : "error"}))')
    $output=& (Join-Path $repoRoot 'windows-companion\Updater.ps1') -InstallRoot $english -NonInteractive -NoRestart
    Assert ($output -match 'up to date') 'Detached updater did not apply English'
    $env:YANXIAOBEI_DATA_DIR=Join-Path $testRoot 'fixture\BJUT-YanXiaoBei'
    $output=& $uninstaller -InstallRoot $english -Mode Keep -NonInteractive -DataDirectory $englishData -StartupDirectory (Join-Path $testRoot 'startup')
    Assert ($output -match 'Settings and cache kept' -and [IO.File]::ReadAllText($pref) -ceq '{"language":"en","futurePref":3}') 'Uninstaller did not use English or preserve the profile'
    $reason=''
    try { & (Join-Path $repoRoot 'scripts\Repair-Legacy.ps1') -InstallRoot $english -Language en -NonInteractive -NoRestart }
    catch { $reason=$_.Exception.Message }
    Assert ($reason -match 'Extract the complete legacy repair package|VERSION.txt is missing') 'English legacy repair guidance missing'
    $cwd=New-Fixture 'cwd (1)'
    Set-Location -LiteralPath (Join-Path $cwd 'windows-companion');[Environment]::CurrentDirectory=(Get-Location).Path
    & $uninstaller -InstallRoot $cwd -Mode Keep -NonInteractive -StartupDirectory (Join-Path $testRoot 'startup')|Out-Null
    Assert (-not(Test-Path -LiteralPath $cwd)) 'Uninstaller retained its own cwd'
    Set-Location -LiteralPath $oldLocation.Path;[Environment]::CurrentDirectory=$oldNative
    $held=New-Fixture 'held-directory'
    $directoryHandle=[UninstallDirectoryLock]::CreateFile((Join-Path $held 'windows-companion'),0,3,[IntPtr]::Zero,3,0x02000000,[IntPtr]::Zero)
    try{
        Assert (-not $directoryHandle.IsInvalid) 'Cannot hold directory handle'
        $message=& $uninstaller -InstallRoot $held -Mode Keep -NonInteractive -StartupDirectory (Join-Path $testRoot 'startup')
        if(Test-Path -LiteralPath (Join-Path $held 'windows-companion')){Assert (($message -join '') -match '空目录') 'Remaining held directory was not reported'}
        if(Test-Path -LiteralPath $held){Assert (@(Get-ChildItem -LiteralPath $held -Recurse -Force -File).Count -eq 0) 'Held directory prevented core file removal'}
    }finally{$directoryHandle.Dispose()}
    # Real temporary VBS uninstaller from a locked-down inherited cwd.
    $entryRoot=New-Fixture 'vbs-entry 旧版 Ω (1)'
    Copy-Item -LiteralPath $uninstaller -Destination (Join-Path $entryRoot 'windows-companion\Uninstaller.ps1')
    Copy-Item -LiteralPath (Join-Path $repoRoot 'windows-companion\Uninstall.vbs') -Destination (Join-Path $entryRoot 'Uninstall.vbs')
    $vbsStartup=Join-Path $testRoot '启动 (1) Ω'
    $vbsData=Join-Path $testRoot 'vbs-data\BJUT-YanXiaoBei'
    $vbsShortcut=Join-Path $vbsStartup 'BJUT-YanXiaoBei-Codex.lnk'
    Copy-Item -LiteralPath (Join-Path $repoRoot 'windows-companion\Configure-Autostart.ps1') -Destination (Join-Path $entryRoot 'windows-companion')
    Copy-Item -LiteralPath (Join-Path $repoRoot 'windows-companion\Start.vbs') -Destination (Join-Path $entryRoot 'windows-companion')
    & (Join-Path $entryRoot 'windows-companion\Configure-Autostart.ps1') -Enable -NoStart -DataDirectory $vbsData -StartupDirectory $vbsStartup
    Assert (Test-Path -LiteralPath $vbsShortcut) 'VBS fixture has no startup link'
    $args='//nologo "'+(Join-Path $entryRoot 'Uninstall.vbs')+'" "-Mode" "Keep" "-NonInteractive" "-StartupDirectory" "'+$vbsStartup+'" "-DataDirectory" "'+$vbsData+'"'
    $entry=Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\cscript.exe') -ArgumentList $args -WorkingDirectory (Join-Path $entryRoot 'windows-companion') -WindowStyle Hidden -PassThru
    try{
        Assert ($entry.WaitForExit(5000) -and $entry.ExitCode -eq 0) 'VBS uninstall entry failed'
        $deadline=[datetime]::UtcNow.AddSeconds(10)
        while((Test-Path -LiteralPath $entryRoot) -and [datetime]::UtcNow -lt $deadline){Start-Sleep -Milliseconds 100}
        Assert (-not(Test-Path -LiteralPath $entryRoot)) 'VBS temporary uninstaller failed'
        Assert (!(Test-Path -LiteralPath $vbsShortcut) -and !(Test-Path -LiteralPath (Join-Path $vbsData 'autostart-enabled.flag'))) 'VBS temporary uninstaller left Unicode follow enabled'
    }finally{if(-not $entry.HasExited){$entry.Kill();$entry.WaitForExit()};$entry.Dispose()}
    foreach($gitKind in @('file','directory')){
        $root=New-Fixture ('git-'+$gitKind)
        if($gitKind -eq 'file'){[IO.File]::WriteAllText((Join-Path $root '.git'),'gitdir: fixture')}else{$null=New-Item -ItemType Directory -Path (Join-Path $root '.git')}
        $failed=$false
        try{& $uninstaller -InstallRoot $root -Mode Keep -NonInteractive|Out-Null}catch{$failed=$true}
        Assert $failed 'Source repository uninstall was accepted'
        Assert (Test-Path -LiteralPath (Join-Path $root 'VERSION.txt')) 'Rejected uninstall changed files'
    }
    $shared=New-Fixture 'shared'
    foreach($dir in @('macos-companion','codex-native','docs')){$null=New-Item -ItemType Directory -Path (Join-Path $shared $dir)}
    [IO.File]::WriteAllText((Join-Path $shared 'README.md'),'shared guide')
    [IO.File]::WriteAllText((Join-Path $shared 'notes.txt'),'personal')
    & $uninstaller -InstallRoot $shared -Mode Keep -NonInteractive -StartupDirectory (Join-Path $testRoot 'startup')|Out-Null
    foreach($item in @('macos-companion','codex-native','docs','README.md','VERSION.txt','notes.txt')){Assert (Test-Path -LiteralPath (Join-Path $shared $item)) ('Shared file deleted: '+$item)}
    $owned=New-Fixture 'owned';$other=New-Fixture 'other'
    $ownedData=Join-Path $testRoot 'owned-data\BJUT-YanXiaoBei';$null=New-Item -ItemType Directory -Path $ownedData -Force
    [IO.File]::WriteAllText((Join-Path $ownedData 'autostart-enabled.flag'),'')
    $startup=Join-Path $testRoot 'startup';$null=New-Item -ItemType Directory -Path $startup -Force
    $shortcut=Join-Path $startup 'BJUT-YanXiaoBei-Codex.lnk'
    Initialize-CompanionShellLink
    $wscript=Join-Path ([Environment]::SystemDirectory) 'wscript.exe'
    foreach($case in @('no-runtime','foreign-target','foreign-arguments')){
        $unrelated=New-Fixture $case
        $target=$wscript
        $arguments='"'+(Join-Path $unrelated 'windows-companion\Start.vbs')+'" watch'
        if($case -eq 'no-runtime'){Remove-Item -LiteralPath (Join-Path $unrelated 'windows-companion\Runtime.ps1')}
        if($case -eq 'foreign-target'){$target=Join-Path ([Environment]::SystemDirectory) 'notepad.exe'}
        if($case -eq 'foreign-arguments'){$arguments+=' --extra'}
        [YanXiaoBei.Script.ShellLink]::Write($shortcut,$target,$arguments,$unrelated,'Start BJUT YanXiaoBei when Codex Desktop opens')
        $beforeHash=(Get-FileHash -LiteralPath $shortcut).Hash
        & $uninstaller -InstallRoot $unrelated -Mode Keep -NonInteractive -DataDirectory $ownedData -StartupDirectory $startup|Out-Null
        Assert ((Get-FileHash -LiteralPath $shortcut).Hash -eq $beforeHash) "Unverified startup link touched for $case"
        Assert (Test-Path -LiteralPath (Join-Path $ownedData 'autostart-enabled.flag')) "Unverified follow disabled for $case"
    }
    [YanXiaoBei.Script.ShellLink]::Write($shortcut,$wscript,('"'+(Join-Path $other 'windows-companion\Start.vbs')+'" watch'),$other,'')
    $shortcutHash=(Get-FileHash -LiteralPath $shortcut).Hash
    $ownedScript=Join-Path $owned 'windows-companion\CodexPetWatcher.ps1'
    $otherScript=Join-Path $other 'windows-companion\Launch.ps1'
    foreach($script in @($ownedScript,$otherScript)){[IO.File]::WriteAllText($script,'while($true){Start-Sleep -Seconds 1}')}
    $hostExe=(Get-Process -Id $PID).Path
    $helpers=@()
    try{
        foreach($script in @($ownedScript,$otherScript)){$helpers+=Start-Process -FilePath $hostExe -ArgumentList ('-NoProfile -File "'+$script+'"') -WindowStyle Hidden -PassThru}
        & $uninstaller -InstallRoot $owned -Mode Keep -NonInteractive -DataDirectory $ownedData -StartupDirectory $startup|Out-Null
        Assert ($helpers[0].WaitForExit(2000)) 'Owned watcher survived uninstall'
        Assert (-not $helpers[1].HasExited) 'Uninstall stopped another installation'
        Assert ((Get-FileHash -LiteralPath $shortcut).Hash -eq $shortcutHash) 'Uninstall deleted another install shortcut'
        Assert (Test-Path -LiteralPath (Join-Path $ownedData 'autostart-enabled.flag')) 'Uninstall disabled another follow registration'
    }finally{foreach($helper in $helpers){if(-not $helper.HasExited){$helper.Kill();$helper.WaitForExit()};$helper.Dispose()}}
    $ownFollow=New-Fixture 'own-follow'
    [YanXiaoBei.Script.ShellLink]::Write($shortcut,$wscript,('"'+(Join-Path $ownFollow 'windows-companion\Start.vbs')+'" watch'),$ownFollow,'')
    & $uninstaller -InstallRoot $ownFollow -Mode Keep -NonInteractive -DataDirectory $ownedData -StartupDirectory $startup|Out-Null
    Assert (-not(Test-Path -LiteralPath $shortcut)) 'Owned shortcut survived uninstall'
    Assert (-not(Test-Path -LiteralPath (Join-Path $ownedData 'autostart-enabled.flag'))) 'Owned follow flag survived uninstall'
    Assert (Test-Path -LiteralPath (Join-Path $ownedData 'autostart-configured.flag')) 'Reinstall would overwrite disabled follow preference'
    $locked=New-Fixture 'locked'
    $data=Join-Path $testRoot 'data\BJUT-YanXiaoBei';$null=New-Item -ItemType Directory -Path $data -Force
    [IO.File]::WriteAllText((Join-Path $data 'ui-settings.json'),'{}')
    $handle=[IO.File]::Open((Join-Path $locked 'windows-companion\CodexQuotaPet.ps1'),[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
    try{
        $failed=$false
        try{& $uninstaller -InstallRoot $locked -Mode Clear -NonInteractive -DataDirectory $data -StartupDirectory (Join-Path $testRoot 'startup')|Out-Null}catch{$failed=$true}
        Assert $failed 'Locked file failure was swallowed'
        Assert (Test-Path -LiteralPath (Join-Path $data 'ui-settings.json')) 'Failed uninstall cleared settings'
    }finally{$handle.Dispose()}
    & $uninstaller -InstallRoot $locked -Mode Clear -NonInteractive -DataDirectory $data -StartupDirectory (Join-Path $testRoot 'startup')|Out-Null
    Assert (-not(Test-Path -LiteralPath $data)) 'Retry failed to clear settings'
    'PASS: checker error/current/ahead/no-release/invalid JSON/exit status, uninstall cwd, Git guards, mixed package and locked-file retry'
}finally{
    $env:YANXIAOBEI_DATA_DIR=$oldDataOverride
    Set-Location -LiteralPath $oldLocation.Path;[Environment]::CurrentDirectory=$oldNative
    if(Test-Path -LiteralPath $testRoot){Remove-Item -LiteralPath $testRoot -Recurse -Force}
}
