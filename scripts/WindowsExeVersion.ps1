#requires -Version 7.4
# ProductVersion carries the exact release string. Windows PE file versions
# require four numeric fields and must also sort beta < rc < stable.
function Get-WindowsExeVersion([string]$Project) {
    $version = [string]([xml][IO.File]::ReadAllText($Project)).Project.PropertyGroup.Version
    if ($version -cnotmatch '\A((?:0|[1-9][0-9]{0,4})\.(?:0|[1-9][0-9]{0,4})\.(?:0|[1-9][0-9]{0,4}))(?:-(beta|rc)\.([1-9][0-9]{0,4}))?\z') {
        throw 'Expected X.Y.Z, X.Y.Z-beta.N or X.Y.Z-rc.N.'
    }
    $baseVersion, $stage, $number = $Matches[1], $Matches[2], [int]$Matches[3]
    if (($baseVersion.Split('.') | Where-Object { [int]$_ -gt 65534 }) -or $number -gt 29999) {
        throw 'Version exceeds the Windows file version range.'
    }
    $sequence = switch ($stage) { 'beta' { $number } 'rc' { 30000 + $number } default { 60000 } }
    [pscustomobject]@{Version=$version; FileVersion="$baseVersion.$sequence"}
}
