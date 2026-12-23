param(
    [Parameter(Mandatory=$true)][string]$Destination,
    [Parameter(Mandatory=$true)][string]$WindowsSha256
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression,System.IO.Compression.FileSystem
$root = Split-Path -Parent $PSScriptRoot
$version = [IO.File]::ReadAllText((Join-Path $root 'VERSION.txt')).Trim()
$name = "bjut-yanxiaobei-repair-0.2.6-0.2.7-to-$version"
$windows = Join-Path $Destination 'bjut-yanxiaobei-windows.zip'
$archive = Join-Path $Destination ($name + '.zip')
if ((Get-FileHash -LiteralPath $windows).Hash -ne $WindowsSha256) { throw 'Windows ZIP changed during packaging' }
if (Test-Path -LiteralPath $archive) { throw "Archive already exists: $archive" }

# Pin the final Windows ZIP in the external repair copy only. The Windows ZIP
# itself contains the ordinary updater and cannot embed its own digest.
$updater = [IO.File]::ReadAllText((Join-Path $root 'windows-companion\Updater.ps1'))
$marker = '__LEGACY_WINDOWS_SHA256__'
if ([regex]::Matches($updater,$marker).Count -ne 1) { throw 'Missing or duplicate repair checksum marker' }
$updater = $updater.Replace($marker,$WindowsSha256)
$files = [ordered]@{
    'Repair.cmd' = Join-Path $PSScriptRoot 'Repair.cmd'
    'Repair-Legacy.ps1' = Join-Path $PSScriptRoot 'Repair-Legacy.ps1'
    'README.txt' = Join-Path $root 'docs\releases\repair.txt'
    'bjut-yanxiaobei-windows.zip' = $windows
}
$zip = [IO.Compression.ZipFile]::Open($archive,[IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($entry in $files.Keys) {
        $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$files[$entry],"$name/$entry")
    }
    foreach ($entry in @('Updater.ps1','SHA256SUMS.txt')) {
        $stream = $zip.CreateEntry("$name/$entry").Open()
        $writer = [IO.StreamWriter]::new($stream,[Text.UTF8Encoding]::new($entry -eq 'Updater.ps1'))
        try {
            if ($entry -eq 'Updater.ps1') { $writer.Write($updater) }
            else { $writer.WriteLine($WindowsSha256 + '  bjut-yanxiaobei-windows.zip') }
        } finally { $writer.Dispose() }
    }
} finally { $zip.Dispose() }
Get-FileHash -LiteralPath $archive -Algorithm SHA256
