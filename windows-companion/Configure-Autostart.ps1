param(
    [switch]$Enable,
    [switch]$Disable,
    [switch]$InitializeDefault,
    [string]$DataDirectory,
    [string]$StartupDirectory,
    [switch]$NoStart
)
$ErrorActionPreference = 'Stop'
if (([int][bool]$Enable + [int][bool]$Disable + [int][bool]$InitializeDefault) -ne 1) { throw 'Specify exactly one of -Enable, -Disable or -InitializeDefault.' }
. (Join-Path $PSScriptRoot 'Runtime.ps1')
if (-not $DataDirectory) { $DataDirectory = Get-CompanionDataRoot }
Set-CompanionLanguage (Get-CompanionLanguage $DataDirectory)
if (-not $StartupDirectory) { $StartupDirectory = [Environment]::GetFolderPath('Startup') }
$flag = Join-Path $DataDirectory 'autostart-enabled.flag'
$choice = Join-Path $DataDirectory 'autostart-configured.flag'
$shortcutPath = Join-Path $StartupDirectory 'BJUT-YanXiaoBei-Codex.lnk'
$entry = Join-Path $PSScriptRoot 'Start.vbs'
if ($InitializeDefault) {
    # Existing installations may have deliberately disabled follow before this
    # marker existed. Only an empty/new data directory gets the new default.
    if (Test-Path -LiteralPath $DataDirectory) {
        if (Test-Path -LiteralPath $choice) { return }
        if (Get-ChildItem -LiteralPath $DataDirectory -Force | Select-Object -First 1) { return }
    }
    if ((Get-CompanionLinkOwner $shortcutPath $entry) -in 'OtherPet','Foreign') { return }
    $Enable = $true
}
if ($Disable) {
    $owner = Get-CompanionLinkOwner $shortcutPath $entry
    if ($owner -eq 'Foreign') { throw $script:petText.ForeignLink }
    $null = New-Item -ItemType Directory -Path $DataDirectory -Force
    $null = New-Item -ItemType File -Path $choice -Force
    if ($owner -ne 'Absent') { Remove-Item -LiteralPath $shortcutPath }
    if (Test-Path -LiteralPath $flag) { Remove-Item -LiteralPath $flag }
    return
}
$null = New-Item -ItemType Directory -Path $DataDirectory -Force
$null = New-Item -ItemType Directory -Path $StartupDirectory -Force
Set-CompanionFollowLink $shortcutPath $entry -AllowSwitch:(!$InitializeDefault)
$null = New-Item -ItemType File -Path $flag -Force
$null = New-Item -ItemType File -Path $choice -Force
if (-not $NoStart) {
    $info = [Diagnostics.ProcessStartInfo]::new()
    $info.FileName = (Get-Process -Id $PID).Path
    $info.Arguments = '-NoProfile -ExecutionPolicy Bypass -STA -File "' + (Join-Path $PSScriptRoot 'Launch.ps1') + '" -Watch'
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.EnvironmentVariables['YANXIAOBEI_DATA_DIR'] = $DataDirectory
    $started = [Diagnostics.Process]::Start($info)
    $started.Dispose()
}
