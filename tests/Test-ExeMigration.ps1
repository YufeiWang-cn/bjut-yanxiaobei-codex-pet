#requires -Version 7.4
# Run only with trusted, locally built Windows installers. Load their original
# installation logic with an isolated root, never the interactive production entry.
param(
    [Parameter(Mandatory)][string]$PreviousSetup,
    [Parameter(Mandatory)][string]$Setup
)
$ErrorActionPreference = 'Stop'
if (!$IsWindows -or [Threading.Thread]::CurrentThread.ApartmentState -ne 'STA') {
    throw 'Run this test in Windows PowerShell 7.4+ with -STA.'
}
$root = Split-Path -Parent $PSScriptRoot
$version = ([xml][IO.File]::ReadAllText((Join-Path $root 'windows-exe\YanXiaoBei.csproj'))).Project.PropertyGroup.Version
$old = '0.3.0-beta.3'
$testParent = Join-Path $root '.test-output'
$null = [IO.Directory]::CreateDirectory($testParent)
$work = Join-Path $testParent ('跨版本 (1) ' + [guid]::NewGuid().ToString('N'))
$keyRoot = 'Software\BJUT.YanXiaoBei.Tests'
$registry = [Microsoft.Win32.Registry]::CurrentUser
$existing = $registry.OpenSubKey($keyRoot)
$hadParent = $null -ne $existing
if ($hadParent) { $existing.Dispose() }
$keys = @()
$members = [Reflection.BindingFlags]'NonPublic,Instance'

function Assert-Migration([bool]$Condition, [string]$Message) {
    if (!$Condition) { throw $Message }
}
function Open-TestInstaller([string]$Path, [string]$Expected) {
    $file = Get-Item -LiteralPath $Path
    Assert-Migration ($file.Name -ceq "YanXiaoBei-$Expected-win-x64-Setup.exe" -and
        $file.VersionInfo.ProductVersion -ceq $Expected) 'Unexpected installer name or version'
    $digest = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash
    $lines = [IO.File]::ReadAllLines((Join-Path $file.DirectoryName 'SHA256SUMS.txt'))
    Assert-Migration ($lines -contains "$digest  $($file.Name)") 'Unexpected installer digest'
    $assembly = [Reflection.Assembly]::LoadFile($file.FullName)
    $type = $assembly.GetType('YanXiaoBei.Setup.Installation', $true)
    $instance = $type.GetConstructor($members, $null, [type[]]@([string],[string]), $null).Invoke(@($work.PSObject.BaseObject,$null))
    $data = @{Instance=$instance; Type=$type}
    foreach ($name in 'Home','Data','Startup','MenuLink','DesktopLink','RegistryPath','Exe') {
        $value = $type.GetField($name,$members).GetValue($instance)
        if ($name -eq 'RegistryPath') {
            Assert-Migration ($value -cmatch '^Software\\BJUT\.YanXiaoBei\.Tests\\[a-f0-9]{32}$') 'Non-test registry key'
        } else {
            Assert-Migration ([IO.Path]::GetFullPath($value).StartsWith("$work\",[StringComparison]::OrdinalIgnoreCase)) 'Non-test folder'
        }
        $data[$name] = $value
    }
    return [pscustomobject]$data
}
function Invoke-TestInstall($App, [bool]$Remove = $false) {
    $prefs = $App.Type.GetMethod('Preferences',$members).Invoke($App.Instance, @())
    $follow = $prefs.GetType().GetProperty('FollowDefault',$members).GetValue($prefs)
    Assert-Migration (!$follow) 'Explicit follow-off preference was lost'
    $action = [Action[string,int]]{ param($text,$progress) }
    $App.Type.GetMethod('Execute',$members).Invoke($App.Instance,@($Remove,$follow,$true,$false,$action))
}
function Assert-TestInstallation($App, [string]$Expected) {
    foreach ($file in $App.Exe,(Join-Path $App.Home 'Uninstall.exe')) {
        Assert-Migration ([Diagnostics.FileVersionInfo]::GetVersionInfo($file).ProductVersion -ceq $Expected) "Wrong version in $file"
    }
    $key = $registry.OpenSubKey($App.RegistryPath)
    try {
        Assert-Migration ($key.GetValue('DisplayVersion') -ceq $Expected -and
            $key.GetValue('InstallLocation') -ceq $App.Home) 'Registration mismatch'
    } finally { $key.Dispose() }
    Assert-Migration ([IO.File]::ReadAllText((Join-Path $App.Home 'VERSION.txt')).Trim() -ceq $Expected) 'Stamp mismatch'
    Assert-Migration ([IO.File]::Exists($App.MenuLink) -and [IO.File]::Exists($App.DesktopLink)) 'Missing shortcut'
    Assert-Migration (![IO.File]::Exists((Join-Path $App.Startup 'BJUT-YanXiaoBei-Codex.lnk'))) 'Unexpected watcher'
}
function Assert-TestSettings {
    foreach ($name in $settings.Keys) {
        $file = Join-Path $current.Data $name
        Assert-Migration ((Get-FileHash -LiteralPath $file).Hash -ceq $hashes[$name]) "Modified setting $name"
    }
}

try {
    $previous = Open-TestInstaller $PreviousSetup $old
    $current = Open-TestInstaller $Setup $version
    Assert-Migration ($previous.Home -ceq $current.Home -and $previous.Data -ceq $current.Data) 'Per-user directory changed'
    $keys = @($previous.RegistryPath,$current.RegistryPath)
    $null = [IO.Directory]::CreateDirectory($previous.Data)
    # 0.2.12 stores settings in the same folder. Include BOM, negative position,
    # disabled startup, ignored version and an unknown field from the old version.
    $settings = @{
        'badge-position.json' = '{"left":-240.5,"top":112}'
        'ui-settings.json' = '{"quotaVisible":false,"tasksVisible":true,"other":42}'
        'update-preferences.json' = '{"ignoredVersion":"0.2.12"}'
        'autostart-configured.flag' = ''
        'unrelated.txt' = 'keep'
    }
    $hashes = @{}
    foreach ($name in $settings.Keys) {
        $file = Join-Path $previous.Data $name
        [IO.File]::WriteAllText($file,$settings[$name],[Text.UTF8Encoding]::new($name -eq 'badge-position.json'))
        $hashes[$name] = (Get-FileHash -LiteralPath $file).Hash
    }
    Invoke-TestInstall $previous
    Assert-TestInstallation $previous $old
    Assert-TestSettings
    # Each assembly generates its own unique HKCU test key. Carry only the
    # isolated install record across, as happens automatically in production.
    $source = $registry.OpenSubKey($previous.RegistryPath)
    $target = $registry.CreateSubKey($current.RegistryPath)
    try {
        foreach ($name in $source.GetValueNames()) { $target.SetValue($name,$source.GetValue($name),$source.GetValueKind($name)) }
    } finally { $target.Dispose(); $source.Dispose() }
    $oldExeHash = (Get-FileHash -LiteralPath $current.Exe).Hash
    $accept = [Action]{}
    $reject = [Action]{throw 'Simulated startup failure'}
    $failed = $false
    try { $current.Type.GetMethod('Update',$members).Invoke($current.Instance,@($accept,$reject)) }
    catch {
        if ($_.Exception.ToString() -notmatch 'Simulated startup failure') { throw }
        $failed = $true
    }
    Assert-Migration ($failed -and (Get-FileHash -LiteralPath $current.Exe).Hash -ceq $oldExeHash) 'Rollback failed'
    Assert-TestInstallation $current $old
    Assert-TestSettings
    Invoke-TestInstall $current
    Assert-TestInstallation $current $version
    Assert-TestSettings
    Invoke-TestInstall $current $true
    Assert-TestSettings
    Assert-Migration (![IO.File]::Exists($current.Exe) -and ![IO.File]::Exists($current.MenuLink) -and
        ![IO.File]::Exists($current.DesktopLink) -and !$registry.OpenSubKey($current.RegistryPath)) 'Removal incomplete'
    Write-Output "PASS 0.2.12 settings, original $old install, $version rollback, manual upgrade, retained preferences and uninstall"
} finally {
    foreach ($key in $keys) { $registry.DeleteSubKey($key,$false) }
    $testKey = $registry.OpenSubKey($keyRoot)
    if ($testKey) {
        $empty = !$testKey.SubKeyCount -and !$testKey.ValueCount
        $testKey.Dispose()
        if ($empty -and !$hadParent) { $registry.DeleteSubKey($keyRoot,$false) }
    }
    if ([IO.Directory]::Exists($work)) {
        $actual = Get-Item -LiteralPath $work -Force
        if ($actual.FullName -cne $work -or $actual.Parent.FullName -cne $testParent -or $actual.LinkType -or
            (Get-ChildItem -LiteralPath $work -Force -Recurse -Attributes ReparsePoint)) { throw 'Unexpected migration fixture path' }
        Remove-Item -LiteralPath $work -Recurse -Force
    }
}
