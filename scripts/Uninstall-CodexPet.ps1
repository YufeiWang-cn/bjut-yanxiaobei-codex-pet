[CmdletBinding(SupportsShouldProcess, ConfirmImpact='High')]
param([string]$CodexHome, [switch]$RemoveBackups)
$ErrorActionPreference = 'Stop'
if (-not $CodexHome) { $CodexHome = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $env:USERPROFILE '.codex' } }
$root = [IO.Path]::GetFullPath($CodexHome)
$pets = Join-Path $root 'pets'
$target = Join-Path $pets 'bjut-yanxiaobei'
if ((Split-Path -Leaf $target) -ne 'bjut-yanxiaobei') { throw '桌宠路径异常 / Unexpected pet path' }
if (Test-Path -LiteralPath $target) {
    if ((Get-Item -LiteralPath $target -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw '拒绝清理链接目录 / Refusing to follow a linked pet directory' }
    if ($PSCmdlet.ShouldProcess($target, '删除燕小北原生素材 / Remove YanXiaoBei native pet')) { Remove-Item -LiteralPath $target -Recurse -Force }
}
if ($RemoveBackups -and (Test-Path -LiteralPath $pets)) {
    foreach ($backup in Get-ChildItem -LiteralPath $pets -Directory -Filter 'bjut-yanxiaobei.backup-*') {
        if ($backup.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
        if ($backup.Name -notmatch '^bjut-yanxiaobei\.backup-\d{8}-\d{6}-\d{3}$') { continue }
        if ($PSCmdlet.ShouldProcess($backup.FullName, '删除燕小北安装备份 / Remove YanXiaoBei installer backup')) { Remove-Item -LiteralPath $backup.FullName -Recurse -Force }
    }
}
if (-not $WhatIfPreference -and -not (Test-Path -LiteralPath $target)) {
    Write-Output '原生素材已移除。请在 Codex 设置中的 Pets 切换到其他桌宠并刷新列表。已保留账号偏好。'
    Write-Output 'Native pet removed. Switch to another pet in Codex Pets and refresh the list. Account preferences are untouched.'
}
