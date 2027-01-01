[CmdletBinding(SupportsShouldProcess, ConfirmImpact='High')]
param([string]$DataDirectory, [string]$StartupDirectory)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Runtime.ps1')
if (-not $DataDirectory) { $DataDirectory = Get-CompanionDataRoot }
Set-CompanionLanguage (Get-CompanionLanguage $DataDirectory)
$data = [IO.Path]::GetFullPath($DataDirectory).TrimEnd('\', '/')
if ((Split-Path -Leaf $data) -ne 'BJUT-YanXiaoBei') { throw $script:petText.InvalidDataPath }
$startup = if ($StartupDirectory) { [IO.Path]::GetFullPath($StartupDirectory) } else { [Environment]::GetFolderPath('Startup') }
$shortcut = Join-Path $startup 'BJUT-YanXiaoBei-Codex.lnk'
if (Test-Path -LiteralPath $shortcut) {
    if ((Get-CompanionLinkOwner $shortcut (Join-Path $PSScriptRoot 'Start.vbs')) -ne 'Current') {
        throw $script:petText.OtherShortcut
    }
    if ($PSCmdlet.ShouldProcess($shortcut, $script:petText.RemoveShortcut)) { Remove-Item -LiteralPath $shortcut -Force }
}
if (Test-Path -LiteralPath $data) {
    if ((Get-Item -LiteralPath $data -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw $script:petText.LinkedData }
    if ($PSCmdlet.ShouldProcess($data, $script:petText.RemoveSettings)) { Remove-Item -LiteralPath $data -Recurse -Force }
}
if (-not $WhatIfPreference) { Write-Output $script:petText.RemoveSummary }
