[CmdletBinding()]
param([string]$InstallRoot,[switch]$NonInteractive,[switch]$NoRestart,[ValidateSet('zh-CN','en')][string]$Language)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
# This script may be copied to a temporary directory. Read only the saved
# language, without loading or running any script from the source folder.
$script:maintenanceEnglish = $false
try {
    $prefRoot = if ($env:YANXIAOBEI_DATA_DIR) { $env:YANXIAOBEI_DATA_DIR }
        else { Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'BJUT-YanXiaoBei' }
    $prefFile = Join-Path $prefRoot 'ui-settings.json'
    if ([IO.File]::Exists($prefFile)) {
        $prefs = [IO.File]::ReadAllText($prefFile) | ConvertFrom-Json
        $script:maintenanceEnglish = ($prefs.language -is [string] -and $prefs.language -ceq 'en')
    }
} catch {}
function Get-RepairText([string]$Chinese, [string]$English) {
    if ($script:maintenanceEnglish) { return $English }
    return $Chinese
}
if ($Language) { $script:maintenanceEnglish = $Language -ceq 'en' }
$url = 'https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-windows.zip'
$targetRelease = ([uri]$url).Segments[-2].Trim('v','/')
$title = (Get-RepairText '燕小北 · 旧版更新修复' 'YanXiaoBei · Legacy repair')
try {
    $zip = Join-Path $PSScriptRoot 'bjut-yanxiaobei-windows.zip'
    $sums = Join-Path $PSScriptRoot 'SHA256SUMS.txt'
    $updater = Join-Path $PSScriptRoot 'Updater.ps1'
    foreach ($file in @($zip,$sums,$updater)) {
        if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw (Get-RepairText '请完整解压旧版修复包，再双击 Repair.cmd。' 'Extract the complete legacy repair package and double-click Repair.cmd.') }
    }
    if ($NonInteractive -and (-not $InstallRoot -or -not $NoRestart)) { throw (Get-RepairText '隔离测试需指定目标并禁用重启。' 'Isolated tests require an installation folder and restart disabled.') }
    if (-not $InstallRoot) {
        $picker = [Windows.Forms.FolderBrowserDialog]::new()
        $picker.Description = (Get-RepairText '请选择旧版燕小北的安装根目录，其中应有 VERSION.txt、Update.vbs 和 Uninstall.vbs。' 'Select the old installation folder containing VERSION.txt, Update.vbs and Uninstall.vbs.')
        $picker.ShowNewFolderButton = $false
        try {
            if ($picker.ShowDialog() -ne [Windows.Forms.DialogResult]::OK) { return }
            $InstallRoot = $picker.SelectedPath
        } finally { $picker.Dispose() }
    }
    $InstallRoot = (Resolve-Path -LiteralPath $InstallRoot).Path
    if ((Split-Path -Leaf $InstallRoot) -eq 'windows-companion') { $InstallRoot = Split-Path -Parent $InstallRoot }
    $marker = Join-Path $InstallRoot 'VERSION.txt'
    if (-not (Test-Path -LiteralPath $marker -PathType Leaf)) { throw (Get-RepairText '没有找到 VERSION.txt。请选中原来解压得到的 bjut-yanxiaobei-windows 文件夹。' 'VERSION.txt is missing. Select the original extracted bjut-yanxiaobei-windows folder.') }
    $version = [IO.File]::ReadAllText($marker).Trim()
    if ($version -notin @('0.2.6','0.2.7')) { throw (Get-RepairText '此工具仅修复 0.2.6 和 0.2.7 的 Windows 独立包。其他版本请参考发布页的升级提示。' 'Only Windows standalone versions 0.2.6 and 0.2.7 can be repaired here. See GitHub Releases for other versions.') }
    if (-not $NonInteractive) {
        $message = (Get-RepairText "确认将下方目录中的燕小北从 $version 修复到 0.3.3？`n`n$InstallRoot`n`n将替换该目录中的同名程序和文档，保留个人设置。无需退出 Codex。" "Repair YanXiaoBei from $version to $targetRelease in this folder?`n`n$InstallRoot`n`nThis replaces matching program files and documents and keeps your settings. Leave Codex open.")
        $answer = [Windows.Forms.MessageBox]::Show($message,$title,'YesNo','Question','Button2')
        if ($answer -ne [Windows.Forms.DialogResult]::Yes) { return }
    }
    & $updater -Language $Language -InstallRoot $InstallRoot -TargetVersion '0.3.3' -DownloadUrl $url -PackagePath $zip -ChecksumPath $sums -RepairLegacy -NonInteractive -NoRestart:$NoRestart
    if ([IO.File]::ReadAllText($marker).Trim() -ne '0.3.3') { throw (Get-RepairText '未能确认安装完成，请保留旧目录。' 'Cannot confirm installation. Keep your old folder.') }
    if (-not $NonInteractive) {
        $null = [Windows.Forms.MessageBox]::Show((Get-RepairText "已修复到 0.3.3。以后可直接在桌宠中检查更新。`n`n如果原来开启了跟随启动，但现在没有跟随，请在桌宠右键菜单中关闭该选项，等待 3 秒再打开。" "Repaired to $targetRelease. You can now check for updates from the pet.`n`nIf Start with Codex was on but stopped working, switch it off in the pet menu, wait 3 seconds, then switch it back on."),$title)
    }
} catch {
    if ($NonInteractive) { throw }
    $null = [Windows.Forms.MessageBox]::Show($_.Exception.Message + (Get-RepairText "`n`n请保留旧安装。需要手动安装时，将修复包内的 bjut-yanxiaobei-windows.zip 完整解压到新文件夹。" "`n`nKeep the old installation. For a manual installation, extract bjut-yanxiaobei-windows.zip from the repair package to a new folder."),$title,'OK','Error')
}
