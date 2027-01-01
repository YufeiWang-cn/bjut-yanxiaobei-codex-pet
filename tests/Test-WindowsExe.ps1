#requires -Version 7.4
param([Parameter(Mandatory)][string]$Folder, [switch]$Live, [string]$ExtractDirectory)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$folder = (Resolve-Path -LiteralPath $Folder).Path
$exe = Join-Path $folder 'YanXiaoBei.exe'
$version = [IO.File]::ReadAllText((Join-Path $folder 'VERSION.txt')).Trim()
. (Join-Path $root 'scripts\WindowsExeVersion.ps1')
$build = Get-WindowsExeVersion (Join-Path $root 'windows-exe\YanXiaoBei.csproj')
$metadata = [Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
if ($version -cne $build.Version -or $metadata.ProductVersion -cne $version -or
    $metadata.FileVersion -cne $build.FileVersion) { throw 'Version metadata mismatch' }
$runtime = Join-Path $folder 'runtime'
$nodeDigest = if ([Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString() -eq 'Arm64') {
    '9F698FB1CE34F5441DDA74F36BC1CC3A8CCC0B602117DB17FC6C96544D6ED0AC'
} else { 'F691BE7921D1E32D13307F3ED4EF16958D2EA36B69586C5A51043CBD220CA825' }
if ((Get-FileHash -LiteralPath (Join-Path $runtime 'node.exe')).Hash -ne $nodeDigest) { throw 'Unexpected bundled Node' }
foreach ($scriptName in @('quota-bridge.js','platform-paths.js','activity-state.js')) {
    $source = [IO.File]::ReadAllText((Join-Path $root "windows-companion\$scriptName"))
    if ($scriptName -eq 'quota-bridge.js') {
        $base = [IO.File]::ReadAllText((Join-Path $root 'VERSION.txt')).Trim()
        $source = $source.Replace("const BRIDGE_VERSION = '$base';","const BRIDGE_VERSION = '$version';")
    }
    if ($source -cne [IO.File]::ReadAllText((Join-Path $runtime $scriptName))) { throw "Bridge drift: $scriptName" }
}
$start = [Diagnostics.ProcessStartInfo]::new($exe)
$start.WorkingDirectory = $root
$start.ArgumentList.Add($(if ($Live) { '--verify-live' } else { '--self-test' }))
$start.CreateNoWindow = $true
$start.WindowStyle = [Diagnostics.ProcessWindowStyle]::Hidden
$start.UseShellExecute = $false
$start.RedirectStandardOutput = $true
$start.RedirectStandardError = $true
$start.StandardOutputEncoding = $start.StandardErrorEncoding = [Text.Encoding]::UTF8
foreach ($key in @('DOTNET_ROOT','DOTNET_ROOT_X64','DOTNET_ROOT_ARM64','NODE_EXE','NODE_PATH','NODE_OPTIONS','YANXIAOBEI_DATA_DIR')) {
    $null = $start.Environment.Remove($key)
}
$start.Environment['PATH'] = "$env:SystemRoot\System32;$env:SystemRoot"
if (!$ExtractDirectory) { $ExtractDirectory = Join-Path $root '.test-output\extract' }
$start.Environment['DOTNET_BUNDLE_EXTRACT_BASE_DIR'] = $ExtractDirectory
$process = [Diagnostics.Process]::Start($start)
try {
    $out = $process.StandardOutput.ReadToEndAsync()
    $err = $process.StandardError.ReadToEndAsync()
    if (!$process.WaitForExit(120000)) { $process.Kill($true); throw 'EXE self-test timeout' }
    $report = $out.GetAwaiter().GetResult()
    $errorText = $err.GetAwaiter().GetResult()
    Write-Output $report
    if ($process.ExitCode -ne 0 -or $report -notmatch 'PASS all') {
        throw "Self-test failed ($($process.ExitCode)): $errorText"
    }
} finally { $process.Dispose() }
