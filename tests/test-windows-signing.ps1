#requires -Version 7.4
$ErrorActionPreference = 'Stop'
$scripts = Join-Path (Split-Path -Parent $PSScriptRoot) 'scripts'
. (Join-Path $scripts 'WindowsExeVersion.ps1')

function Assert-Rejected([scriptblock]$Action, [string]$Message) {
    try { & $Action }
    catch {
        if ($_.Exception.Message -like "$Message*") { return }
        throw
    }
    throw "Expected rejection: $Message"
}

if ((Get-WindowsSigningOptions @{ NoRestore=$true }).Count) { throw 'Signing should be opt-in.' }
$thumb = 'a' * 40
$sample = @{ SignTool='signtool.exe'; SignThumbprint=$thumb; TimestampUrl='https://timestamp.invalid/' }
foreach ($key in $sample.Keys) {
    $incomplete = $sample.Clone()
    $incomplete.Remove($key)
    Assert-Rejected { Get-WindowsSigningOptions $incomplete } 'Signing requires'
    $incomplete[$key] = ' '
    Assert-Rejected { Get-WindowsSigningOptions $incomplete } 'Signing requires'
}
$invalid = $sample.Clone()
foreach ($url in @('http://timestamp.invalid/', 'https://user@timestamp.invalid/', 'https://timestamp.invalid/#x', 'local')) {
    $invalid.TimestampUrl = $url
    Assert-Rejected { Get-WindowsSigningOptions $invalid } 'TimestampUrl must'
}
Assert-Rejected { Get-WindowsSigningOptions $sample } 'SignTool must be the full local path'

# Both entry points must reject bad input before downloading, compiling or signing.
$invalid = $sample.Clone()
$invalid.SignThumbprint = 'z' * 40
if ($IsWindows -and [Runtime.InteropServices.RuntimeInformation]::OSArchitecture -eq 'X64') {
    Assert-Rejected { & (Join-Path $scripts 'Build-WindowsExe.ps1') @invalid -NodeArchive missing -Dotnet missing } 'SignThumbprint must'
    Assert-Rejected { & (Join-Path $scripts 'Build-WindowsSetup.ps1') @invalid -Archive missing -Work missing -Icon missing -Dotnet missing } 'SignThumbprint must'
}

# Exercise the wrapper with test doubles only. Never invoke a real tool or open a certificate store.
& {
    $sample.SignTool = 'Invoke-TestSignTool'
    $path = 'test archive\YanXiaoBei.exe'
    $calls = [Collections.Generic.List[string]]::new()
    function Invoke-TestSignTool {
        $calls.Add(($args -join ' '))
        $script:LASTEXITCODE = if ($args[0] -eq $fail) { 2 } else { 0 }
    }
    function Get-AuthenticodeSignature([string]$LiteralPath) {
        if ($LiteralPath -ne $path) { throw 'Unexpected signature target.' }
        $signature
    }
    $signature = @{ Status='Valid'; SignatureType='Authenticode'; SignerCertificate=@{Thumbprint=$thumb}; TimeStamperCertificate=@{Present=$true} }
    $fail = $null
    Set-WindowsReleaseSignature $path $sample
    if ($calls.Count -ne 2 -or $calls[0] -cne "sign /s My /sha1 $thumb /fd SHA256 /tr https://timestamp.invalid/ /td SHA256 $path" -or
        $calls[1] -cne "verify /pa /all /tw $path") { throw 'Unexpected SignTool arguments.' }
    $fail = 'sign'
    Assert-Rejected { Set-WindowsReleaseSignature $path $sample } 'Authenticode signing failed'
    $fail = 'verify'
    Assert-Rejected { Set-WindowsReleaseSignature $path $sample } 'Authenticode verification failed'
    $fail = $null
    foreach ($key in @('Status','SignatureType','SignerCertificate','TimeStamperCertificate')) {
        $previous = $signature[$key]
        $signature[$key] = $null
        Assert-Rejected { Set-WindowsReleaseSignature $path $sample } 'Unexpected Authenticode'
        $signature[$key] = $previous
    }
    $signature.SignerCertificate.Thumbprint = 'b' * 40
    Assert-Rejected { Set-WindowsReleaseSignature $path $sample } 'Unexpected Authenticode'
}
Write-Output 'PASS: Windows signing options and simulated verification failures (no keys used).'
