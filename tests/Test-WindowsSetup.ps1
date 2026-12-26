#requires -Version 7.4
param([Parameter(Mandatory)][string]$Setup)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$version = ([xml][IO.File]::ReadAllText((Join-Path $root 'windows-exe\YanXiaoBei.csproj'))).Project.PropertyGroup.Version
$path = (Resolve-Path -LiteralPath $Setup).Path
if ([Diagnostics.FileVersionInfo]::GetVersionInfo($path).ProductVersion -cne $version) { throw 'Setup version mismatch.' }
$info = [Diagnostics.ProcessStartInfo]::new($path)
$info.ArgumentList.Add('--self-test')
$info.WorkingDirectory = $root
$info.UseShellExecute = $false
$info.CreateNoWindow = $true
$info.RedirectStandardOutput = $info.RedirectStandardError = $true
$info.Environment['DOTNET_BUNDLE_EXTRACT_BASE_DIR'] = Join-Path $root '.test-output\extract'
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
