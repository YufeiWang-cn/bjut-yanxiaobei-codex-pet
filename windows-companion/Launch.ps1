param([switch]$Watch)
$ErrorActionPreference = 'Stop'
try {
    if ($Watch) { & (Join-Path $PSScriptRoot 'CodexPetWatcher.ps1') }
    else { & (Join-Path $PSScriptRoot 'CodexQuotaPet.ps1') }
} catch {
    Add-Type -AssemblyName PresentationFramework
    $cause = $_.Exception.Message
    try {
        . (Join-Path $PSScriptRoot 'Runtime.ps1')
        Set-CompanionLanguage (Get-CompanionLanguage)
        $message = $script:petText.LaunchHelp
        $title = $script:petText.LaunchFailed
    } catch {
        $message = '请完整解压 Windows 发布包。 Extract the full Windows package.'
        $title = '燕小北 · Startup failed'
    }
    $null = [Windows.MessageBox]::Show($cause + "`n`n" + $message, $title)
    exit 1
}
