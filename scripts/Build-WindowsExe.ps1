#requires -Version 7.4
[CmdletBinding()]
param(
    [ValidateSet('x64','arm64')][string]$Arch = 'x64',
    [string]$Dotnet = 'dotnet.exe',
    [string]$NodeArchive,
    [switch]$NoRestore,
    [switch]$SkipArchive,
    [string]$SignTool,
    [string]$SignThumbprint,
    [string]$TimestampUrl,
    [string]$OutputDirectory
)
$ErrorActionPreference = 'Stop'
$Arch = $Arch.ToLowerInvariant()
$nativeBuild = [Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString() -ieq $Arch
if (!$IsWindows -or [Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString() -notin 'X64','Arm64') {
    throw 'Build on Windows x64 or ARM64.'
}
$root = Split-Path -Parent $PSScriptRoot
$project = Join-Path $root 'windows-exe\YanXiaoBei.csproj'
. (Join-Path $PSScriptRoot 'WindowsExeVersion.ps1')
$signing = Get-WindowsSigningOptions $PSBoundParameters
$build = Get-WindowsExeVersion $project
$version = $build.Version
$name = "YanXiaoBei-$version-win-$Arch"
. (Join-Path $PSScriptRoot 'Build-Output.ps1')
$kind = if ($SkipArchive) { 'unpacked' } else { 'windows' }
if ($Arch -eq 'arm64') { $kind += '-arm64' }
Invoke-YxbBuild $root $version $kind $OutputDirectory {
    param($work, $staging, $final)
    $publish = Join-Path $work $name
    $node = "node-v22.24.0-win-$Arch"
    $nodeHash = if ($Arch -eq 'arm64') { '05f458a6f16a9f035b1ee8e007416892b081fc3e3ce89f8f60feba99a8efae61' } else { '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366' }
    if (!$NodeArchive) {
        $NodeArchive = Join-Path $work "$node.zip"
        Invoke-WebRequest "https://nodejs.org/dist/v22.24.0/$node.zip" -OutFile $NodeArchive -MaximumRetryCount 2 -TimeoutSec 300
    }
    if ((Get-FileHash -LiteralPath $NodeArchive).Hash -ne $nodeHash) { throw 'Node archive checksum mismatch.' }

    # ICO supports PNG payloads. Embed the existing idle sprite unchanged.
    $icon = Join-Path $work 'pet.ico'
    $png = [IO.File]::ReadAllBytes((Join-Path $root 'windows-companion\frames\idle\00.png'))
    $writer = [IO.BinaryWriter]::new([IO.File]::Create($icon))
    try {
        $writer.Write([byte[]]@(0,0,1,0,1,0,192,208,0,0,1,0,32,0))
        $writer.Write([int]$png.Length)
        $writer.Write([int]22)
        $writer.Write($png)
    } finally { $writer.Dispose() }

    $options = @('publish', $project, '-c', 'Release', '-r', "win-$Arch", '--self-contained', 'true',
        '-p:UseSharedCompilation=false', "-p:PetIcon=$icon", "-p:FileVersion=$($build.FileVersion)", '--nologo', '-o', $publish)
    $options += @('--artifacts-path', $work)
    if ($NoRestore) {
        # Read the previous restore, but keep the compiler's bin and obj in this build's workspace.
        $restored = Join-Path $root 'windows-exe\obj'
        $assetFile = Join-Path $restored 'project.assets.json'
        $options += @('--no-restore', "-p:MSBuildProjectExtensionsPath=$restored")
    } else {
        $assetFile = Join-Path $work 'obj\YanXiaoBei\project.assets.json'
    }
    & $Dotnet @options
    if ($LASTEXITCODE -ne 0) { throw 'EXE publish failed.' }

    $runtime = Join-Path $publish 'runtime'
    $archive = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $NodeArchive).Path)
    try {
        foreach ($file in @('node.exe','LICENSE')) {
            [IO.Compression.ZipFileExtensions]::ExtractToFile($archive.GetEntry("$node/$file"), (Join-Path $runtime $file))
        }
    } finally { $archive.Dispose() }

    # Preserve the legacy and macOS sources. Only stamp the EXE's private payload.
    $js = Join-Path $runtime 'quota-bridge.js'
    $baseVersion = [IO.File]::ReadAllText((Join-Path $root 'VERSION.txt')).Trim()
    $marker = "const BRIDGE_VERSION = '$baseVersion';"
    $source = [IO.File]::ReadAllText($js)
    if (!$source.Contains($marker)) { throw 'Unexpected data bridge version.' }
    [IO.File]::WriteAllText($js, $source.Replace($marker, "const BRIDGE_VERSION = '$version';"))
    [IO.File]::WriteAllText((Join-Path $publish 'VERSION.txt'), $version + [Environment]::NewLine)

    $assets = Get-Content -Raw -LiteralPath $assetFile | ConvertFrom-Json -AsHashtable
    foreach ($component in @('Microsoft.NETCore.App','Microsoft.WindowsDesktop.App')) {
        $package = "$component.Runtime.win-$Arch".ToLowerInvariant()
        $target = $assets.project.frameworks.Values | ForEach-Object { $_.downloadDependencies } |
            Where-Object name -eq $package | Select-Object -First 1
        if (!$target -or $target.version -notmatch '\d+\.\d+\.\d+') { throw "Cannot locate $package notices." }
        $ver = $Matches[0]
        $folder = $assets.packageFolders.Keys | ForEach-Object { Join-Path $_ "$package\$ver" } |
            Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
        $license = if ($component -eq 'Microsoft.NETCore.App') { 'LICENSE.TXT' } else { 'LICENSE' }
        Copy-Item -LiteralPath (Join-Path $folder $license) -Destination (Join-Path $runtime "$component-LICENSE.txt")
        if ($component -eq 'Microsoft.NETCore.App') {
            Copy-Item -LiteralPath (Join-Path $folder 'THIRD-PARTY-NOTICES.TXT') -Destination $runtime
        }
    }
    $expected = @('YanXiaoBei.exe','VERSION.txt','LICENSE.md','START-HERE.html','runtime/LICENSE',
        'runtime/node.exe','runtime/quota-bridge.js','runtime/platform-paths.js','runtime/activity-state.js',
        'runtime/Microsoft.NETCore.App-LICENSE.txt','runtime/Microsoft.WindowsDesktop.App-LICENSE.txt',
        'runtime/THIRD-PARTY-NOTICES.TXT')
    $actual = Get-ChildItem -LiteralPath $publish -Recurse -Force -File |
        ForEach-Object { [IO.Path]::GetRelativePath($publish, $_.FullName).Replace('\','/') }
    $diff = Compare-Object $expected $actual
    if ($diff) { throw "Unexpected package layout: $($diff.InputObject -join ', ')" }
    if ($signing.Count) { Set-WindowsReleaseSignature (Join-Path $publish 'YanXiaoBei.exe') $signing }
    Assert-YxbMachine (Join-Path $publish 'YanXiaoBei.exe') $Arch
    Assert-YxbMachine (Join-Path $runtime 'node.exe') $Arch
    if ($nativeBuild) {
        & (Join-Path $root 'tests\Test-WindowsExe.ps1') -Folder $publish -ExtractDirectory (Join-Path $work 'extract')
    } else { Write-Warning "Cross-build for $Arch. Run native app and Setup tests on a matching runner." }
    if ($SkipArchive) {
        Write-Output (Join-Path $final $name)
        [IO.Directory]::Move($publish, (Join-Path $staging $name))
        return
    }

    $zip = Join-Path $staging "$name.zip"
    $installer = Join-Path $staging "$name-Setup.exe"
    [IO.Compression.ZipFile]::CreateFromDirectory($publish, $zip, [IO.Compression.CompressionLevel]::Optimal, $true)
    & (Join-Path $root 'scripts\Build-WindowsSetup.ps1') -Arch $Arch -Archive $zip -Icon $icon -Work $work -Dotnet $Dotnet @signing
    [IO.Compression.ZipFile]::ExtractToDirectory($zip, $staging)
    foreach ($file in $expected) {
        if ((Get-FileHash -LiteralPath (Join-Path $publish $file)).Hash -ne
            (Get-FileHash -LiteralPath (Join-Path $staging "$name\$file")).Hash) { throw "Zip mismatch: $file" }
    }
    [IO.File]::Move((Join-Path $work "$name-Setup.exe"), $installer)
    $sum = (Get-FileHash -LiteralPath $zip).Hash
    $installerSum = (Get-FileHash -LiteralPath $installer).Hash
    $manifest = Join-Path $staging 'SHA256SUMS.txt'
    [IO.File]::WriteAllLines($manifest, [string[]]@("$sum  $name.zip","$installerSum  $name-Setup.exe"))
    Write-Output "PASS: $name.zip ($sum)"
    Write-Output "PASS: $name-Setup.exe ($installerSum)"
    Write-Output "Windows output: $final"
}
