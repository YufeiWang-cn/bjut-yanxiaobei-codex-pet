[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$InstallRoot,[int]$ParentProcessId=0,[ValidateSet('Ask','Keep','Clear')][string]$Mode='Ask',[switch]$NonInteractive,[string]$DataDirectory,[string]$StartupDirectory)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
# This script may be copied to a temporary directory. Read only the saved
# language, without loading or running any script from the source folder.
$script:maintenanceEnglish = $false
try {
    $prefRoot = if ($DataDirectory) { $DataDirectory }
        elseif ($env:YANXIAOBEI_DATA_DIR) { $env:YANXIAOBEI_DATA_DIR }
        else { Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'BJUT-YanXiaoBei' }
    $prefFile = Join-Path $prefRoot 'ui-settings.json'
    if ([IO.File]::Exists($prefFile)) {
        $prefs = [IO.File]::ReadAllText($prefFile) | ConvertFrom-Json
        $script:maintenanceEnglish = ($prefs.language -is [string] -and $prefs.language -ceq 'en')
    }
} catch {}
function Get-UninstallText([string]$Chinese, [string]$English) {
    if ($script:maintenanceEnglish) { return $English }
    return $Chinese
}

function Remove-SafeTree([string]$target) {
    # Files first; externally held empty directories may remain harmlessly.
    foreach ($file in @(Get-ChildItem -LiteralPath $target -Recurse -Force -File)) {
        for ($attempt=0; $attempt -lt 5; $attempt++) {
            try { Remove-Item -LiteralPath $file.FullName -Force; break }
            catch { if($attempt -eq 4){throw}; Start-Sleep -Milliseconds (200*($attempt+1)) }
        }
    }
    $directories=@(Get-ChildItem -LiteralPath $target -Recurse -Force -Directory | Sort-Object { $_.FullName.Length } -Descending)
    foreach($directory in @($directories)+@(Get-Item -LiteralPath $target -Force)) {
        if(@(Get-ChildItem -LiteralPath $directory.FullName -Force).Count -eq 0){
            try { Remove-Item -LiteralPath $directory.FullName -Force }
            catch { $script:remainingDirectories=$true }
        }elseif(@(Get-ChildItem -LiteralPath $directory.FullName -Recurse -Force -File).Count -gt 0){
            throw ((Get-UninstallText '目录中仍有文件，未删除：' 'The folder still contains files. Left in place. ')+$directory.FullName)
        }else{$script:remainingDirectories=$true}
    }
}
function Assert-UnlinkedTree([string]$target) {
    if (-not(Test-Path -LiteralPath $target)) { return }
    foreach($item in @(Get-Item -LiteralPath $target -Force)+@(Get-ChildItem -LiteralPath $target -Recurse -Force)){
        if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw ((Get-UninstallText '拒绝删除链接目录或文件：' 'Cannot delete a linked file or folder. ')+$item.FullName)}
    }
}
function Stop-InstalledPet([string]$root, [int]$parentId) {
    if ($parentId -gt 0) { try { Wait-Process -Id $parentId -Timeout 10 -ErrorAction SilentlyContinue } catch {} }
    $snapshot = @(Get-CimInstance Win32_Process -ErrorAction Stop)
    $scripts = @('CodexQuotaPet.ps1','Launch.ps1','CodexPetWatcher.ps1','quota-bridge.js')
    $patterns = @($scripts | ForEach-Object {
        $prefix = if ($_ -like '*.ps1') { '-File\s+' } else { '' }
        '(?i)(?:^|\s)' + $prefix + '"?' + [Regex]::Escape((Join-Path $root ('windows-companion\' + $_))) + '"?(?=\s|$)'
    })
    $owned = @($snapshot | Where-Object {
        $candidate = $_
        $candidate.ProcessId -ne $PID -and $candidate.Name -match '^(powershell|pwsh|node)\.exe$' -and
        @($patterns | Where-Object { $candidate.CommandLine -match $_ }).Count -gt 0
    })
    $resumeWatcher = @($owned | Where-Object { $_.CommandLine -match 'CodexPetWatcher\.ps1|\s-Watch(?:\s|$)' }).Count -gt 0
    # Stop watchers first, then take a fresh snapshot to include a pet/bridge
    # launched just before watcher shutdown.
    foreach ($process in @($owned | Where-Object { $_.CommandLine -match 'CodexPetWatcher\.ps1|\s-Watch(?:\s|$)' })) {
        if (Get-Process -Id $process.ProcessId -ErrorAction SilentlyContinue) {
            Stop-Process -Id $process.ProcessId -Force -ErrorAction Stop
            Wait-Process -Id $process.ProcessId -Timeout 5 -ErrorAction SilentlyContinue
        }
    }
    $snapshot = @(Get-CimInstance Win32_Process -ErrorAction Stop)
    $owned = @($snapshot | Where-Object {
        $candidate = $_
        $candidate.ProcessId -ne $PID -and $candidate.Name -match '^(powershell|pwsh|node)\.exe$' -and
        @($patterns | Where-Object { $candidate.CommandLine -match $_ }).Count -gt 0
    })
    # Only the bridge's descendants belong to its private app-server tree.
    # The UI may have opened an external application: never stop those children.
    $ids = [Collections.Generic.HashSet[int]]::new()
    $bridgeIds = [Collections.Generic.HashSet[int]]::new()
    foreach ($process in $owned) { $null = $ids.Add([int]$process.ProcessId) }
    foreach ($process in @($owned | Where-Object { $_.Name -eq 'node.exe' })) { $null = $bridgeIds.Add([int]$process.ProcessId) }
    do {
        $added = $false
        foreach ($process in $snapshot) {
            if ($process.ProcessId -ne $PID -and $bridgeIds.Contains([int]$process.ParentProcessId)) {
                if ($bridgeIds.Add([int]$process.ProcessId)) { $null = $ids.Add([int]$process.ProcessId); $added = $true }
            }
        }
    } while ($added)
    # Stop launchers/watchers first so none can start a new pet during copying.
    foreach ($id in $ids) {
        $process = Get-Process -Id $id -ErrorAction SilentlyContinue
        if ($process) { $process | Stop-Process -Force -ErrorAction Stop }
    }
    foreach ($id in $ids) {
        if (Get-Process -Id $id -ErrorAction SilentlyContinue) { Wait-Process -Id $id -Timeout 5 -ErrorAction Stop }
    }
    return $resumeWatcher
}

$oldLocation=Get-Location
$oldNativeDirectory=[Environment]::CurrentDirectory
$updateMutex=$null; $ownsUpdateMutex=$false; $script:remainingDirectories=$false
try {
    $InstallRoot=[IO.Path]::GetFullPath($InstallRoot).TrimEnd('\','/')
    if (-not (Test-Path -LiteralPath (Join-Path $InstallRoot 'VERSION.txt') -PathType Leaf) -or
        -not (Test-Path -LiteralPath (Join-Path $InstallRoot 'windows-companion\CodexQuotaPet.ps1') -PathType Leaf)) { throw (Get-UninstallText '安装目录不是完整的燕小北 Windows 版本。' 'This is not a complete YanXiaoBei Windows installation.') }
    if(Test-Path -LiteralPath (Join-Path $InstallRoot '.git')){throw (Get-UninstallText '源码仓库不能使用发布包卸载程序。' 'The uninstaller cannot remove a source repository.')}
    if((Get-Item -LiteralPath $InstallRoot -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw (Get-UninstallText '安装目录是链接目录，未执行卸载。' 'The installation folder is a link. Uninstall cancelled.')}
    if ($Mode -eq 'Ask') {
        if($NonInteractive){throw (Get-UninstallText '非交互卸载必须明确指定 Keep 或 Clear。' 'Non-interactive uninstall requires Keep or Clear.')}
        $answer=[Windows.Forms.MessageBox]::Show((Get-UninstallText "是否保留燕小北的设置和缓存？" "Keep your YanXiaoBei settings and cache?")+[Environment]::NewLine+(Get-UninstallText "是：保留习惯和数据，只删除核心文件。否：同时删除设置和缓存。取消：不卸载。" "Yes removes only program files. No also deletes settings and cache. Cancel stops the uninstall."),(Get-UninstallText '卸载燕小北' 'Uninstall YanXiaoBei'),[Windows.Forms.MessageBoxButtons]::YesNoCancel,[Windows.Forms.MessageBoxIcon]::Question)
        if ($answer -eq [Windows.Forms.DialogResult]::Cancel) { return }
        $Mode=if($answer -eq [Windows.Forms.DialogResult]::Yes){'Keep'}else{'Clear'}
    }
    $hasher=[Security.Cryptography.SHA256]::Create()
    try{$rootHash=[BitConverter]::ToString($hasher.ComputeHash([Text.Encoding]::UTF8.GetBytes($InstallRoot.ToLowerInvariant()))).Replace('-','')}finally{$hasher.Dispose()}
    $updateMutex=[Threading.Mutex]::new($false,('Local\YanXiaoBeiUpdate-'+$rootHash))
    try{$ownsUpdateMutex=$updateMutex.WaitOne(0)}catch [Threading.AbandonedMutexException]{$ownsUpdateMutex=$true}
    if(-not $ownsUpdateMutex){throw (Get-UninstallText '这个安装目录已有更新或卸载程序正在运行。' 'An update or uninstall is already running in this folder.')}
    Set-Location -LiteralPath ([IO.Path]::GetTempPath())
    [Environment]::CurrentDirectory=[IO.Path]::GetTempPath()
    $shared=(Test-Path -LiteralPath (Join-Path $InstallRoot 'macos-companion')) -or (Test-Path -LiteralPath (Join-Path $InstallRoot 'codex-native'))
    $trees=@(Join-Path $InstallRoot 'windows-companion')
    if(-not $shared -and (Test-Path -LiteralPath (Join-Path $InstallRoot 'docs'))){$trees+=Join-Path $InstallRoot 'docs'}
    foreach($target in $trees){Assert-UnlinkedTree $target}
    $data=if($DataDirectory){[IO.Path]::GetFullPath($DataDirectory)}elseif($env:YANXIAOBEI_DATA_DIR){[IO.Path]::GetFullPath($env:YANXIAOBEI_DATA_DIR)}else{Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'BJUT-YanXiaoBei'}
    $data=$data.TrimEnd('\','/')
    if(Test-Path -LiteralPath $data){
        if((Split-Path -Leaf $data)-ne'BJUT-YanXiaoBei' -or $InstallRoot.StartsWith($data+'\',[StringComparison]::OrdinalIgnoreCase) -or $data.StartsWith($InstallRoot+'\',[StringComparison]::OrdinalIgnoreCase) -or $data -eq $InstallRoot){throw (Get-UninstallText '本地数据目录路径异常，未执行卸载。' 'The data folder is invalid. Uninstall cancelled.')}
        Assert-UnlinkedTree $data
    }
    $hadWatcher=Stop-InstalledPet $InstallRoot $ParentProcessId
    $startup=if($StartupDirectory){[IO.Path]::GetFullPath($StartupDirectory)}else{[Environment]::GetFolderPath('Startup')}
    $shortcut=Join-Path $startup 'BJUT-YanXiaoBei-Codex.lnk'
    $ownedFollow=$false
    if(Test-Path -LiteralPath $shortcut){
        # Uninstall.vbs starts a temporary copy. Only load the runtime from the
        # validated original application tree, before removing any files.
        $runtime=Join-Path $InstallRoot 'windows-companion\Runtime.ps1'
        $startPath=Join-Path $InstallRoot 'windows-companion\Start.vbs'
        if([IO.File]::Exists($runtime) -and !([IO.File]::GetAttributes($runtime) -band [IO.FileAttributes]::ReparsePoint)){
            . $runtime
            if((Get-CompanionLinkOwner $shortcut $startPath) -eq 'Current'){
                Remove-Item -LiteralPath $shortcut -Force
                $ownedFollow=$true
            }
        }
    }elseif($hadWatcher){$ownedFollow=$true}
    foreach($target in $trees){Remove-SafeTree $target}
    $files=@('Update.vbs','Uninstall.vbs')
    if(-not $shared){$files+=@('README.md','CHANGELOG.md','LICENSE.md','START-HERE.html','VERSION.txt')}
    foreach($file in $files){$target=Join-Path $InstallRoot $file;if(Test-Path -LiteralPath $target -PathType Leaf){Remove-Item -LiteralPath $target -Force}}
    if($Mode -eq 'Keep' -and $ownedFollow -and (Test-Path -LiteralPath $data)){
        $flag=Join-Path $data 'autostart-enabled.flag'
        if(Test-Path -LiteralPath $flag){Remove-Item -LiteralPath $flag -Force}
        $null=New-Item -ItemType File -Path (Join-Path $data 'autostart-configured.flag') -Force
    }
    # Do not destroy settings if removal of a core file has failed.
    if($Mode -eq 'Clear' -and (Test-Path -LiteralPath $data)){Remove-SafeTree $data}
    if(Test-Path -LiteralPath $InstallRoot){
        if(@(Get-ChildItem -LiteralPath $InstallRoot -Force).Count -eq 0){try{Remove-Item -LiteralPath $InstallRoot -Force}catch{$script:remainingDirectories=$true}}
    }
    $detail=if($Mode -eq 'Keep'){(Get-UninstallText '核心文件已删除；设置和缓存已保留。' 'Program files removed. Settings and cache kept.')}else{(Get-UninstallText '核心文件、设置和缓存均已删除。' 'Program files, settings and cache removed.')}
    if($script:remainingDirectories){$detail+=(Get-UninstallText ' 部分空目录被其他程序占用，可关闭相关程序后手动删除。' ' Some empty folders are in use. Close the apps using them and delete those folders manually.')}
    if($shared){$detail+=(Get-UninstallText ' 同目录的其他版本和共享文档已保留。' ' Other versions and shared documents in this folder were kept.')}
    if($NonInteractive){Write-Output $detail}else{[Windows.Forms.MessageBox]::Show($detail,(Get-UninstallText '燕小北卸载完成' 'YanXiaoBei uninstalled'),[Windows.Forms.MessageBoxButtons]::OK,[Windows.Forms.MessageBoxIcon]::Information)|Out-Null}
}catch{
    if($NonInteractive){throw}
    [Windows.Forms.MessageBox]::Show($_.Exception.Message,(Get-UninstallText '燕小北卸载程序' 'YanXiaoBei uninstaller'),[Windows.Forms.MessageBoxButtons]::OK,[Windows.Forms.MessageBoxIcon]::Error)|Out-Null
}
finally{
    if($ownsUpdateMutex){try{$updateMutex.ReleaseMutex()}catch{}}
    if($updateMutex){$updateMutex.Dispose()}
    if(Test-Path -LiteralPath $oldLocation.Path){Set-Location -LiteralPath $oldLocation.Path}
    if(Test-Path -LiteralPath $oldNativeDirectory){[Environment]::CurrentDirectory=$oldNativeDirectory}
    if($PSCommandPath -like([IO.Path]::GetTempPath()+'YanXiaoBei-Uninstaller-*')){Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue}
}
