[CmdletBinding()]
param([string]$InstallRoot,[switch]$NonInteractive,[switch]$NoRestart)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$title = '燕小北 · 旧版更新修复'
try {
    $zip = Join-Path $PSScriptRoot 'bjut-yanxiaobei-windows.zip'
    $sums = Join-Path $PSScriptRoot 'SHA256SUMS.txt'
    $updater = Join-Path $PSScriptRoot 'Updater.ps1'
    foreach ($file in @($zip,$sums,$updater)) {
        if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw '请完整解压旧版修复包，再双击 Repair.cmd。' }
    }
    if ($NonInteractive -and (-not $InstallRoot -or -not $NoRestart)) { throw '隔离测试需指定目标并禁用重启。' }
    if (-not $InstallRoot) {
        $picker = [Windows.Forms.FolderBrowserDialog]::new()
        $picker.Description = '请选择旧版燕小北的安装根目录，其中应有 VERSION.txt、Update.vbs 和 Uninstall.vbs。'
        $picker.ShowNewFolderButton = $false
        try {
            if ($picker.ShowDialog() -ne [Windows.Forms.DialogResult]::OK) { return }
            $InstallRoot = $picker.SelectedPath
        } finally { $picker.Dispose() }
    }
    $InstallRoot = (Resolve-Path -LiteralPath $InstallRoot).Path
    if ((Split-Path -Leaf $InstallRoot) -eq 'windows-companion') { $InstallRoot = Split-Path -Parent $InstallRoot }
    $marker = Join-Path $InstallRoot 'VERSION.txt'
    if (-not (Test-Path -LiteralPath $marker -PathType Leaf)) { throw '没有找到 VERSION.txt。请选中原来解压得到的 bjut-yanxiaobei-windows 文件夹。' }
    $version = [IO.File]::ReadAllText($marker).Trim()
    if ($version -notin @('0.2.6','0.2.7')) { throw '此工具仅修复 0.2.6 和 0.2.7 的 Windows 独立包。其他版本请参考发布页的升级提示。' }
    if (-not $NonInteractive) {
        $message = "确认将下方目录中的燕小北从 $version 修复到 0.2.12？`n`n$InstallRoot`n`n将替换该目录中的同名程序和文档，保留个人设置。无需退出 Codex。"
        $answer = [Windows.Forms.MessageBox]::Show($message,$title,'YesNo','Question','Button2')
        if ($answer -ne [Windows.Forms.DialogResult]::Yes) { return }
    }
    $url = 'https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.2.12/bjut-yanxiaobei-windows.zip'
    & $updater -InstallRoot $InstallRoot -TargetVersion '0.2.12' -DownloadUrl $url -PackagePath $zip -ChecksumPath $sums -RepairLegacy -NonInteractive -NoRestart:$NoRestart
    if ([IO.File]::ReadAllText($marker).Trim() -ne '0.2.12') { throw '未能确认安装完成，请保留旧目录。' }
    if (-not $NonInteractive) {
        $null = [Windows.Forms.MessageBox]::Show("已修复到 0.2.12。以后可直接在桌宠中检查更新。`n`n如果原来开启了跟随启动，但现在没有跟随，请在桌宠右键菜单中关闭该选项，等待 3 秒再打开。",$title)
    }
} catch {
    if ($NonInteractive) { throw }
    $null = [Windows.Forms.MessageBox]::Show($_.Exception.Message + "`n`n请保留旧安装。需要手动安装时，将修复包内的 bjut-yanxiaobei-windows.zip 完整解压到新文件夹。",$title,'OK','Error')
}
