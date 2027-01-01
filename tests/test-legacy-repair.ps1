param([Parameter(Mandatory=$true)][string]$ReleaseDirectory, [string]$LegacyDirectory)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression,System.IO.Compression.FileSystem
$repo = Split-Path -Parent $PSScriptRoot
$release = (Resolve-Path -LiteralPath $ReleaseDirectory).Path
$version = [IO.File]::ReadAllText((Join-Path $repo 'VERSION.txt')).Trim()
. (Join-Path $repo 'scripts\Build-Output.ps1')
$parent = Join-Path $repo '.test-output'
Assert-YxbBuildPath $parent
$id = [Guid]::NewGuid().ToString('N')
$work = Join-Path $parent ".yxb-build-$id"
$null = New-Item -ItemType Directory -Path $work
$sample = Join-Path $work '旧版修复 (1)'
$name = "bjut-yanxiaobei-repair-0.2.6-0.2.7-to-$version"
$kit = Join-Path $sample $name
$entry = Join-Path $kit 'Repair-Legacy.ps1'
$windows = 'bjut-yanxiaobei-windows.zip'
$sums = Get-Content -LiteralPath (Join-Path $release 'SHA256SUMS.txt')
foreach ($file in @("$name.zip",$windows)) {
    $sha = (Get-FileHash -LiteralPath (Join-Path $release $file)).Hash
    if ($sums -notcontains "$sha  $file") { throw "Release checksum mismatch for $file" }
}
[IO.Compression.ZipFile]::ExtractToDirectory((Join-Path $release "$name.zip"),$sample)
$inner = Join-Path $kit $windows
if ((Get-FileHash -LiteralPath $inner).Hash -ne (Get-FileHash -LiteralPath (Join-Path $release $windows)).Hash) { throw 'Wrong nested Windows ZIP' }

function Get-TestSnapshot([string]$folder) {
    @(Get-ChildItem -LiteralPath $folder -Recurse -Force | Sort-Object FullName | ForEach-Object {
        $_.FullName
        if (-not $_.PSIsContainer) { (Get-FileHash -LiteralPath $_.FullName).Hash }
    }) -join '|'
}

if ($LegacyDirectory) {
    $oldHashes = @{
        '0.2.6'='71043F2F6BC1E307F078BB7FD923D9438FA3449F1EA5A1079783B1F82A8CE6F9'
        '0.2.7'='E52B6D929CDB8177F28F52138B88E92F7DBC5AC0886DB2337BB715CC76AD2735'
    }
    $expectedRoot = Join-Path $sample 'expected'
    [IO.Compression.ZipFile]::ExtractToDirectory($inner,$expectedRoot)
    $expected = Join-Path $expectedRoot 'bjut-yanxiaobei-windows'
    foreach ($old in $oldHashes.Keys) {
        $archive = (Resolve-Path -LiteralPath (Join-Path $LegacyDirectory "windows-$old.zip")).Path
        if ((Get-FileHash -LiteralPath $archive).Hash -ne $oldHashes[$old]) { throw "Unexpected original ZIP for $old" }
        $folder = Join-Path $sample $old
        [IO.Compression.ZipFile]::ExtractToDirectory($archive,$folder)
        $intact = Join-Path $folder 'bjut-yanxiaobei-windows'
        $damaged = Join-Path $folder 'missing-core'
        $null = New-Item -ItemType Directory -Path $damaged
        foreach ($marker in @('VERSION.txt','Update.vbs','Uninstall.vbs')) {
            Copy-Item -LiteralPath (Join-Path $intact $marker) -Destination $damaged
        }
        foreach ($target in @($intact,$damaged)) {
            $note = Join-Path $target 'personal.txt'
            if ($target -eq $intact) { $note = Join-Path $target 'windows-companion\personal.txt' }
            [IO.File]::WriteAllText($note,'keep')
            & $entry -InstallRoot $target -NonInteractive -NoRestart
            if ([IO.File]::ReadAllText($note) -ne 'keep') { throw "Lost personal file in $target" }
            foreach ($item in Get-ChildItem -LiteralPath $expected -Recurse -File -Force) {
                $relative = $item.FullName.Substring($expected.Length+1)
                if ((Get-FileHash -LiteralPath (Join-Path $target $relative)).Hash -ne (Get-FileHash -LiteralPath $item.FullName).Hash) {
                    throw "Wrong file after repair of $target - $relative"
                }
            }
            "PASS: $target upgraded to $version with matching files and personal note"
        }
    }
} else { 'SKIP: pass -LegacyDirectory with both original Windows ZIPs for full recovery tests' }

# Reconstruct the two original launcher markers without requiring a network download.
$markers = @{}
foreach ($file in @('Update.vbs','Uninstall.vbs')) {
    $lines = Get-Content -LiteralPath (Join-Path $repo "windows-companion\$file") |
        Where-Object { $_ -notmatch '^(?:shell\.CurrentDirectory|Rem |Set processEnv|processEnv\.)' }
    $markers[$file] = ($lines -join [Environment]::NewLine).Replace(', processEnv','')
}
# Tampering must be last. Only change the extracted test copy of the kit.
foreach ($case in @('wrong-root','wrong-version','modified','git','multi','tampered')) {
    $target = Join-Path $sample $case
    $null = New-Item -ItemType Directory -Path $target
    foreach ($file in $markers.Keys) { [IO.File]::WriteAllText((Join-Path $target $file),$markers[$file]) }
    $marker = Join-Path $target 'VERSION.txt'
    if ($case -ne 'wrong-root') { [IO.File]::WriteAllText($marker,'0.2.6') }
    $reason = '源码或多平台'
    switch ($case) {
        'wrong-root'    { $reason = 'VERSION\.txt' }
        'wrong-version' { [IO.File]::WriteAllText($marker,'0.2.9'); $reason = '0\.2\.6' }
        'modified'      { [IO.File]::WriteAllText((Join-Path $target 'Update.vbs'),'modified'); $reason = '与原版不符' }
        'git'           { [IO.File]::WriteAllText((Join-Path $target '.git'),'fixture') }
        'multi'         { $null = New-Item -ItemType Directory -Path (Join-Path $target 'macos-companion') }
        'tampered'      {
            [IO.File]::AppendAllText($inner,'tamper')
            [IO.File]::WriteAllText((Join-Path $kit 'SHA256SUMS.txt'),((Get-FileHash -LiteralPath $inner).Hash + "  $windows"))
            $reason = 'SHA256|修复包.*不一致'
        }
    }
    $before = Get-TestSnapshot $target
    $failure = ''
    try { & $entry -InstallRoot $target -NonInteractive -NoRestart }
    catch { $failure = $_.Exception.Message }
    if ($failure -notmatch $reason -or (Get-TestSnapshot $target) -ne $before) { throw "Unexpected result for $case - $failure" }
    "PASS: rejected $case without changing target"
}
Remove-YxbBuildWork $parent $work $id
