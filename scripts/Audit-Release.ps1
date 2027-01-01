param([Parameter(Mandatory=$true)][string]$ReleaseDirectory, [string]$NodeExecutable)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$repo = Split-Path -Parent $PSScriptRoot
$release = (Resolve-Path -LiteralPath $ReleaseDirectory).Path
$version = (Get-Content -Raw -LiteralPath (Join-Path $repo 'VERSION.txt')).Trim()
function Public-File($file) {
    $relative = $file.FullName.Substring($repo.Length+1).Replace('\','/')
    return -not ($relative -match '(^|/)(windows-exe/(bin|obj|\.vs)|\.git|\.codex|\.test-output|node_modules|dist|logs|sessions|__pycache__|\.release-backups)(/|$)' -or
        $file.Name -match '^(auth\.json|bridge-state\.json|badge-position\.json|ui-settings\.json|mac-installation\.json|\.yanxiaobei-install|mac-settings\.json(?:\.bak|\.invalid)?|update-preferences\.json|autostart-.*\.flag|\.env.*)$' -or
        $file.Name -match '(\.(log|zip|dmg|db|sqlite|lnk|p12|pfx|pem|key|pyc)|\.(db|sqlite)-[^.]+)$|^(Thumbs\.db|Desktop\.ini|\.DS_Store)$')
}
$specs = @(
    @{Name='bjut-yanxiaobei-codex-pet'; Dirs=@('shared','codex-native','windows-companion','windows-exe','macos-companion','.github','docs','scripts','tests'); Files=@('README.md','CHANGELOG.md','LICENSE.md','.gitignore','.gitattributes','VERSION.txt','START-HERE.html'); Template=$null},
    @{Name='bjut-yanxiaobei-native'; Dirs=@('codex-native','docs'); Files=@('LICENSE.md','CHANGELOG.md','scripts/Install-CodexPet.ps1','scripts/Uninstall-CodexPet.ps1','scripts/Uninstall-CodexPet.command','VERSION.txt','START-HERE.html'); Template='native'},
    @{Name='bjut-yanxiaobei-windows'; Dirs=@('windows-companion','docs'); Files=@('LICENSE.md','CHANGELOG.md','VERSION.txt','START-HERE.html'); Template='windows'},
    @{Name='bjut-yanxiaobei-macos'; Dirs=@('macos-companion','docs'); Files=@('LICENSE.md','CHANGELOG.md','VERSION.txt','START-HERE.html'); Template='macos'}
)
$checksums = @(Get-Content -LiteralPath (Join-Path $release 'SHA256SUMS.txt'))
$legacyCount = $specs.Count + 1
# Package.ps1 produces only five ZIPs and a manifest. The combined directory
# must pass a complete app, sidecar, archive and filename audit as well.
$releaseFiles = @(Get-ChildItem -LiteralPath $release -File -Force)
if ($releaseFiles.Count -ne $legacyCount + 1 -or $checksums.Count -ne $legacyCount) {
    $appVersion = ([xml][IO.File]::ReadAllText((Join-Path $repo 'windows-exe/YanXiaoBei.csproj'))).Project.PropertyGroup.Version
    $mac = [IO.File]::ReadAllText((Join-Path $repo 'macos-companion/package.json')) | ConvertFrom-Json
    if (!$appVersion -or $appVersion -cne $mac.version) { throw 'Application versions differ' }
    if (!$NodeExecutable) {
        . (Join-Path $repo 'windows-companion/Runtime.ps1')
        $NodeExecutable = Get-CompanionNode
    }
    & $NodeExecutable (Join-Path $repo 'scripts/Assemble-Release.cjs') --version $appVersion --verify $release
    if ($LASTEXITCODE -ne 0) { throw 'Combined release verification failed' }
    if ($appVersion -cmatch '-rc\.') { return }
    if ($version -cne $appVersion) { throw 'Stable scripts and desktop versions differ' }
    # Keep the original ZIP-by-ZIP source comparison and nested repair checks.
    $checksums = @($checksums | Where-Object { $_ -cmatch '  bjut-yanxiaobei-(codex-pet|native|windows|macos|repair-0\.2\.6-0\.2\.7-to-[0-9.]+)\.zip$' })
}
foreach ($spec in $specs) {
    $expected = @{}
    foreach ($name in $spec.Files) { $expected[$name] = Join-Path $repo $name }
    foreach ($dir in $spec.Dirs) {
        foreach ($file in Get-ChildItem -LiteralPath (Join-Path $repo $dir) -File -Recurse -Force) {
            if (-not (Public-File $file)) { continue }
            $relative = $file.FullName.Substring($repo.Length+1).Replace('\','/')
            if ($spec.Template -and $relative -like 'docs/releases/*') { continue }
            $expected[$relative] = $file.FullName
        }
    }
    if ($spec.Template) { $expected['README.md'] = Join-Path $repo ('docs/releases/' + $spec.Template + '.md') }
    if ($spec.Template -eq 'windows') {
        $expected['Update.vbs'] = Join-Path $repo 'windows-companion\Update.vbs'
        $expected['Uninstall.vbs'] = Join-Path $repo 'windows-companion\Uninstall.vbs'
    }
    if ($spec.Template -eq 'macos') { $expected['Uninstall.command'] = Join-Path $repo 'macos-companion\Uninstall.command' }
    $archive = Join-Path $release ($spec.Name + '.zip')
    $sha = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash
    if (-not ($checksums -contains ($sha + '  ' + $spec.Name + '.zip'))) { throw "SHA256SUMS mismatch: $archive" }
    $zip = [IO.Compression.ZipFile]::OpenRead($archive)
    $seen = @{}
    try {
        foreach ($entry in $zip.Entries) {
            $prefix = $spec.Name + '/'
            if (-not $entry.FullName.StartsWith($prefix) -or $entry.FullName.Contains('../')) { throw "Unsafe ZIP path: $($entry.FullName)" }
            $relative = $entry.FullName.Substring($prefix.Length)
            if ($seen.ContainsKey($relative) -or -not $expected.ContainsKey($relative)) { throw "Duplicate or unexpected entry: $relative" }
            $seen[$relative] = $true
            $stream=$entry.Open(); $hash=[Security.Cryptography.SHA256]::Create()
            try { $actual=[BitConverter]::ToString($hash.ComputeHash($stream)).Replace('-','') } finally { $stream.Dispose();$hash.Dispose() }
            if ($actual -ne (Get-FileHash -LiteralPath $expected[$relative]).Hash) { throw "Stale archive entry: $relative" }
        }
        foreach ($name in $expected.Keys) { if (-not $seen.ContainsKey($name)) { throw "Missing archive entry: $name" } }
        Write-Output "PASS v${version}: $($spec.Name), $($seen.Count) entries, full source match and SHA256 verified"
    } finally { $zip.Dispose() }
}
$name = "bjut-yanxiaobei-repair-0.2.6-0.2.7-to-$version"
$archive = Join-Path $release "$name.zip"
$sha = (Get-FileHash -LiteralPath $archive).Hash
if ($checksums.Count -ne $legacyCount -or $checksums -notcontains "$sha  $name.zip") { throw 'Repair ZIP or checksum list mismatch' }
$files = @{
    'Repair.cmd' = Join-Path $repo 'scripts\Repair.cmd'
    'Repair-Legacy.ps1' = Join-Path $repo 'scripts\Repair-Legacy.ps1'
    'README.txt' = Join-Path $repo 'docs\releases\repair.txt'
    'bjut-yanxiaobei-windows.zip' = Join-Path $release 'bjut-yanxiaobei-windows.zip'
}
$windowsHash = (Get-FileHash -LiteralPath $files['bjut-yanxiaobei-windows.zip']).Hash
$updater = [IO.File]::ReadAllText((Join-Path $repo 'windows-companion\Updater.ps1')).Replace('__LEGACY_WINDOWS_SHA256__',$windowsHash)
if (!$updater.Contains($windowsHash)) { throw 'Missing Windows digest in external updater' }
$zip = [IO.Compression.ZipFile]::OpenRead($archive)
try {
    if ($zip.Entries.Count -ne 6) { throw 'Unexpected repair ZIP entry count' }
    foreach ($file in (@($files.Keys) + @('Updater.ps1','SHA256SUMS.txt'))) {
        $entry = $zip.GetEntry("$name/$file")
        if (!$entry) { throw "Missing repair ZIP entry: $file" }
        $stream = $entry.Open()
        try {
            if ($files.ContainsKey($file)) {
                $hash = [Security.Cryptography.SHA256]::Create()
                try { $actual = [BitConverter]::ToString($hash.ComputeHash($stream)).Replace('-','') } finally { $hash.Dispose() }
                if ($actual -ne (Get-FileHash -LiteralPath $files[$file]).Hash) { throw "Mismatched repair file: $file" }
            } else {
                $reader = [IO.StreamReader]::new($stream)
                try { $text = $reader.ReadToEnd() } finally { $reader.Dispose() }
                if ($file -eq 'Updater.ps1' -and $text -cne $updater) { throw 'Stale repair updater' }
                if ($file -eq 'SHA256SUMS.txt' -and $text.Trim() -cne "$windowsHash  bjut-yanxiaobei-windows.zip") { throw 'Wrong nested checksum' }
            }
        } finally { $stream.Dispose() }
    }
    Write-Output "PASS: $name, 6 entries including exact Windows ZIP and pinned SHA256"
} finally { $zip.Dispose() }
Write-Output 'Read-only audit complete. This checks release files, not running processes or Mac hardware.'
