#requires -Version 7.4
param([Parameter(Mandatory)][string]$Setup, [string]$ExtractDirectory)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
. (Join-Path $root 'scripts\WindowsExeVersion.ps1')
$build = Get-WindowsExeVersion (Join-Path $root 'windows-exe\YanXiaoBei.csproj')
$version = $build.Version
$path = (Resolve-Path -LiteralPath $Setup).Path
$metadata = [Diagnostics.FileVersionInfo]::GetVersionInfo($path)
if ($metadata.ProductVersion -cne $version -or $metadata.FileVersion -cne $build.FileVersion) { throw 'Setup version mismatch.' }
$info = [Diagnostics.ProcessStartInfo]::new($path)
$info.ArgumentList.Add('--self-test')
$info.WorkingDirectory = $root
$info.UseShellExecute = $false
$info.CreateNoWindow = $true
$info.RedirectStandardOutput = $info.RedirectStandardError = $true
if (!$ExtractDirectory) { $ExtractDirectory = Join-Path $root '.test-output\extract' }
$info.Environment['DOTNET_BUNDLE_EXTRACT_BASE_DIR'] = $ExtractDirectory
$process = [Diagnostics.Process]::Start($info)
try {
    $report = $process.StandardOutput.ReadToEndAsync()
    $errors = $process.StandardError.ReadToEndAsync()
    if (!$process.WaitForExit(360000)) { $process.Kill($true); throw 'Setup self-test timeout.' }
    Write-Output $report.Result
    if ($process.ExitCode -ne 0 -or !$report.Result.Contains("PASS setup $version")) {
        throw "Setup self-test failed ($($process.ExitCode)): $($errors.Result)"
    }
} finally { $process.Dispose() }
