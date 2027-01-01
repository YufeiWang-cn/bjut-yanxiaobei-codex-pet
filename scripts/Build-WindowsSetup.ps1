#requires -Version 7.4
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Archive,
    [Parameter(Mandatory)][string]$Icon,
    [Parameter(Mandatory)][string]$Work,
    [string]$Dotnet = 'dotnet.exe',
    [string]$SignTool,
    [string]$SignThumbprint,
    [string]$TimestampUrl
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$project = Join-Path $root 'windows-exe\YanXiaoBei.csproj'
. (Join-Path $PSScriptRoot 'WindowsExeVersion.ps1')
$signing = Get-WindowsSigningOptions $PSBoundParameters
$build = Get-WindowsExeVersion $project
$version = $build.Version
$setupDir = Join-Path $root 'windows-exe\setup'
$setup = Join-Path $Work "YanXiaoBei-$version-win-x64-Setup.exe"
$remove = Join-Path $Work 'Uninstall.exe'
$meta = Join-Path $Work 'Build.cs'
$manifest = Join-Path $Work 'Setup.manifest'
. (Join-Path $PSScriptRoot 'Build-Output.ps1')
$workspace = (Resolve-Path -LiteralPath $Work).ProviderPath
Assert-YxbBuildPath $workspace
$releaseRoot = Join-Path $root 'dist'
if ($workspace -eq $releaseRoot -or $workspace.StartsWith("$releaseRoot\",[StringComparison]::OrdinalIgnoreCase)) {
    throw 'Do not compile the installer in dist.'
}
foreach ($output in $setup, $remove, $meta, $manifest) {
    if (Test-Path -LiteralPath $output) { throw "Setup output already exists: $output" }
}
$sdk = & $Dotnet --version
# Resolve the executable directly. The redirected SDK listing can lose non-ASCII paths.
$sdkHome = Split-Path -Parent (Get-Command $Dotnet -CommandType Application | Select-Object -First 1).Source
$csc = Join-Path $sdkHome "sdk\$sdk\Roslyn\bincore\csc.dll"
if (!(Test-Path -LiteralPath $csc)) { throw 'Cannot find the selected .NET SDK. Use -Dotnet with its full path.' }
$fx = Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319'
@'
<?xml version="1.0" encoding="utf-8"?>
<assembly manifestVersion="1.0" xmlns="urn:schemas-microsoft-com:asm.v1">
  <assemblyIdentity name="BJUT.YanXiaoBei.Setup" version="1.0.0.0" processorArchitecture="amd64" type="win32"/>
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3"><security><requestedPrivileges>
    <requestedExecutionLevel level="asInvoker" uiAccess="false"/>
  </requestedPrivileges></security></trustInfo>
  <application xmlns="urn:schemas-microsoft-com:asm.v3"><windowsSettings>
    <dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true</dpiAware>
  </windowsSettings></application>
</assembly>
'@ | Set-Content -LiteralPath $manifest -Encoding utf8NoBOM
$refs = @('mscorlib','System','System.Core','System.Xml','System.Xaml','System.IO.Compression',
    'WPF\PresentationFramework','WPF\WindowsBase','WPF\PresentationCore')
$common = @($csc,'/noconfig','/nostdlib+','/target:winexe','/langversion:12','/platform:x64','/optimize+',
    '/nologo','/warnaserror+','/deterministic+','/codepage:65001',"/win32icon:$Icon","/win32manifest:$manifest",
    "/resource:$(Join-Path $root 'windows-companion\frames\idle\00.png'),pet.png")
$common += $refs | ForEach-Object { '/reference:' + (Join-Path $fx "$_.dll") }
$common += Get-ChildItem -LiteralPath $setupDir -File -Filter '*.cs' | Sort-Object Name | ForEach-Object FullName
$common += $meta
$hash = (Get-FileHash -LiteralPath $Archive).Hash
foreach ($uninstall in @($true,$false)) {
    $removeHash = if ($uninstall) { '' } else { (Get-FileHash -LiteralPath $remove).Hash }
    $label = if ($uninstall) { '卸载程序' } else { '安装程序' }
    @"
using System.Reflection;
[assembly: AssemblyVersion("$($build.FileVersion)")]
[assembly: AssemblyFileVersion("$($build.FileVersion)")]
[assembly: AssemblyInformationalVersion("$version")]
[assembly: AssemblyTitle("燕小北 · $label")]
[assembly: AssemblyProduct("燕小北 · Codex 桌宠")]
[assembly: AssemblyCompany("YufeiWang-cn")]
namespace YanXiaoBei.Setup;
internal static class Build
{
    internal const string Version = "$version";
    internal const string PayloadHash = "$hash";
    internal const string RemoveHash = "$removeHash";
}
"@ | Set-Content -LiteralPath $meta -Encoding utf8NoBOM
    if ($uninstall) { $options = @('/define:REMOVE',"/out:$remove") }
    else {
        $options = @("/out:$setup","/resource:$Archive,payload.zip","/resource:$remove,Uninstall.exe")
        foreach ($name in @('SetupTests.cs','SetupMigrationTests.cs','SetupLifecycleTests.cs','SetupUpdateTests.cs','SetupPathTests.cs')) {
            $options += Join-Path $root "tests\$name"
        }
    }
    & $Dotnet @common @options
    if ($LASTEXITCODE -ne 0) { throw "Error compiling $label" }
    # Sign before hashing and embedding the uninstaller in Setup.
    if ($signing.Count) {
        $image = if ($uninstall) { $remove } else { $setup }
        Set-WindowsReleaseSignature $image $signing
    }
}
& (Join-Path $root 'tests\Test-WindowsSetup.ps1') -Setup $setup -ExtractDirectory (Join-Path $Work 'extract')
