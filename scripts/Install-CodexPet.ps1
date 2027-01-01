[CmdletBinding(SupportsShouldProcess)]
param([string]$CodexHome, [switch]$Force)
$ErrorActionPreference = 'Stop'
if (-not $CodexHome) {
    $CodexHome = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $env:USERPROFILE '.codex' }
}
$source = Join-Path $PSScriptRoot '..\codex-native\bjut-yanxiaobei'
$target = Join-Path $CodexHome 'pets\bjut-yanxiaobei'
foreach ($file in @('pet.json', 'spritesheet.webp')) {
    if (-not (Test-Path -LiteralPath (Join-Path $source $file) -PathType Leaf)) { throw "缺少素材文件 / Missing source: $file" }
}
if ((Test-Path -LiteralPath $target) -and -not $Force) {
    throw "目标目录已存在。可加 -Force 先备份再更新。 Target already exists: $target. Use -Force to back up and update."
}
if ($PSCmdlet.ShouldProcess($target, '安装燕小北原生素材 / Install BJUT YanXiaoBei native pet')) {
    if (Test-Path -LiteralPath $target) {
        $backup = $target + '.backup-' + [DateTime]::Now.ToString('yyyyMMdd-HHmmss-fff')
        Copy-Item -LiteralPath $target -Destination $backup -Recurse
        Write-Output "已备份 / Backup: $backup"
    }
    $null = New-Item -ItemType Directory -Path $target -Force
    foreach ($file in @('pet.json', 'spritesheet.webp')) {
        Copy-Item -LiteralPath (Join-Path $source $file) -Destination (Join-Path $target $file) -Force
    }
    Write-Output "已安装 / Installed: $target"
    Write-Output '请在 Codex 设置中的 Pets 刷新列表，选择 BJUT 燕小北。'
    Write-Output 'Refresh custom pets in Codex Settings > Pets, then select BJUT YanXiaoBei.'
}
