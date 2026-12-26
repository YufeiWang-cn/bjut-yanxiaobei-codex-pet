param([switch]$Watch)
$ErrorActionPreference = 'Stop'
try {
    if ($Watch) { & (Join-Path $PSScriptRoot 'CodexPetWatcher.ps1') }
    else { & (Join-Path $PSScriptRoot 'CodexQuotaPet.ps1') }
} catch {
    Add-Type -AssemblyName PresentationFramework
    $null = [Windows.MessageBox]::Show($_.Exception.Message + "`n`n请确认压缩包已完整解压。仍无法启动时，在 windows-companion 内运行 Start-Debug.cmd 查看详情，或查阅 docs/INSTALL.md。", '燕小北 · 启动失败')
    exit 1
}
