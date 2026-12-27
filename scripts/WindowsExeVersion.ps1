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

# The installer builder is also used directly. Validate before any download
# or build in either entry point and never fall back to an unsigned package.
function Get-WindowsSigningOptions([System.Collections.IDictionary]$Parameters) {
    $keys = @('SignTool','SignThumbprint','TimestampUrl')
    if (!($keys | Where-Object { $Parameters.Keys -contains $_ })) { return @{} }
    foreach ($key in $keys) {
        if ([string]::IsNullOrWhiteSpace($Parameters[$key])) {
            throw 'Signing requires -SignTool, -SignThumbprint and -TimestampUrl together.'
        }
    }
    if ($Parameters.SignThumbprint -cnotmatch '\A[0-9A-Fa-f]{40}\z') {
        throw 'SignThumbprint must be a 40-digit hexadecimal certificate thumbprint.'
    }
    $uri = $null
    if (![uri]::TryCreate($Parameters.TimestampUrl, [UriKind]::Absolute, [ref]$uri) -or
        $uri.Scheme -ne 'https' -or !$uri.Host -or $uri.UserInfo -or $uri.Fragment) {
        throw 'TimestampUrl must be an absolute HTTPS URL without credentials or a fragment.'
    }
    $tool = $Parameters.SignTool
    if ($tool -notmatch '^[A-Za-z]:[\\/]' -or [IO.Path]::GetFileName($tool) -ne 'signtool.exe' -or
        !(Test-Path -LiteralPath $tool -PathType Leaf)) {
        throw 'SignTool must be the full local path to the Windows SDK signtool.exe.'
    }
    $signature = Get-AuthenticodeSignature -LiteralPath $tool -ErrorAction Stop
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch '(?:^|,\s*)O=Microsoft Corporation(?:,|$)') {
        throw 'SignTool must have a valid Microsoft signature.'
    }
    @{ SignTool=$tool; SignThumbprint=$Parameters.SignThumbprint.ToUpperInvariant(); TimestampUrl=$uri.AbsoluteUri }
}

function Set-WindowsReleaseSignature([string]$Path, [hashtable]$Options) {
    $tool = $Options.SignTool
    & $tool sign /s My /sha1 $Options.SignThumbprint /fd SHA256 /tr $Options.TimestampUrl /td SHA256 $Path
    if ($LASTEXITCODE -ne 0) { throw "Authenticode signing failed: $Path" }
    & $tool verify /pa /all /tw $Path
    if ($LASTEXITCODE -ne 0) { throw "Authenticode verification failed: $Path" }
    $signature = Get-AuthenticodeSignature -LiteralPath $Path -ErrorAction Stop
    if ($signature.Status -ne 'Valid' -or $signature.SignatureType -ne 'Authenticode' -or
        $signature.SignerCertificate.Thumbprint -ne $Options.SignThumbprint -or !$signature.TimeStamperCertificate) {
        throw "Unexpected Authenticode signature or missing timestamp: $Path"
    }
}
