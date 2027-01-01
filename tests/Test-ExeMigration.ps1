#requires -Version 7.4
# Run only with trusted Windows installers and their SHA256SUMS.txt. Load their original
# installation logic with an isolated root, never the interactive production entry.
param(
    [Parameter(Mandatory)][string]$PreviousSetup,
    [Parameter(Mandatory)][string]$Setup,
    [string]$LegacyWindowsZip,
    [string]$PreviousPortable
)
$ErrorActionPreference = 'Stop'
if (!$IsWindows -or [Threading.Thread]::CurrentThread.ApartmentState -ne 'STA') {
    throw 'Run this test in Windows PowerShell 7.4+ with -STA.'
}
$root = Split-Path -Parent $PSScriptRoot
$version = ([xml][IO.File]::ReadAllText((Join-Path $root 'windows-exe\YanXiaoBei.csproj'))).Project.PropertyGroup.Version
$old = (Get-Item -LiteralPath $PreviousSetup).VersionInfo.ProductVersion
$baselines = @{
    '0.3.0-beta.2' = @{
        Setup = '62F4607832171B3D41491A10E1597A65912127BE70A4FD766526A371B4D8EE3A'
        Portable = 'A81D3236F69990D57B832F516EB18D0FCBF51F1D869DAE9351EE1B70D77712F4'
    }
    '0.3.0-rc.2' = @{
        Setup = '61188DF1F16994D3796D5A532415F20D7AD330BDC2F252CF12AA3ABA32DC3E15'
        Portable = '0E9918B8477D6EDCF50C6F531A84CAF038EDB1AFB46568DACE6C9E2347230698'
    }
    '0.3.0-rc.3' = @{
        Setup = '1DB1D9A19C34AF1FF17AE22793BBC7F26070589A2BBC857B3DDA2F70121A1B98'
        Portable = 'E352F5C67C6D60CF1CECB78C08CF767500CED0B9AD426E0EE71C5579D86F3519'
    }
    '0.3.0' = @{
        Setup = '5457FF8097BA0DE5367253B9066D2A079B516C4A912BECF70BDFFC595C3C85BC'
        Portable = '1BD289549110C9CA109CFBB48E00CB49523E59C7483F9585E7CD7F3ED1B73131'
    }
    '0.3.1' = @{
        Setup = 'F195AD65A050F26382CBABF821657EE4A592FE9B29E8E5BE7FB9AB74319B8101'
        Portable = 'D06D3CCDF32CC4E055ED742FFE47409A2576892DAC83D338BF142F7B0DCC8F08'
    }
    '0.3.2' = @{
        Setup = '1FAE0155EC1E2E15D138596EACCCFEAC45AFE231F4D54F09281AA34B58935D77'
        Portable = 'AFE6A2AFB6F628DCADB7C0531161F7F437B6A8BBC271ED2BB07F86EFA350518A'
    }
}
$legacyBackup = $old -cin '0.3.0-rc.2','0.3.0-rc.3','0.3.0'
if ($old -cnotin $baselines.Keys -and $old -cnotin '0.3.0-beta.3','0.3.0-rc.1') {
    throw 'Expected a supported beta, candidate or stable Windows installer through 0.3.2.'
}
$followExpected = $old -cnotin '0.3.0-beta.2','0.3.0-beta.3'
if ($legacyBackup -and (!$LegacyWindowsZip -or (Get-FileHash -LiteralPath $LegacyWindowsZip -Algorithm SHA256).Hash -cne
    '1BE0E7FEC8457AB448FA69CFD477DCDDEFB49359A18AB1178290ABEE4F629CC8')) {
    throw "The $old migration test needs -LegacyWindowsZip pointing at the published 0.2.12 Windows script ZIP."
}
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
    if ($Expected -cin $baselines.Keys) {
        Assert-Migration ($digest -ceq $baselines[$Expected].Setup) "Unexpected original $Expected installer checksum"
    }
    $assembly = [Reflection.Assembly]::LoadFile($file.FullName)
    $type = $assembly.GetType('YanXiaoBei.Setup.Installation', $true)
    # beta.2 predates the portableHome overload. Always supply the disposable test root.
    $instance = if ($Expected -ceq '0.3.0-beta.2') {
        $type.GetConstructor($members, $null, [type[]]@([string]), $null).Invoke(@($work.PSObject.BaseObject))
    } else {
        $type.GetConstructor($members, $null, [type[]]@([string],[string]), $null).Invoke(@($work.PSObject.BaseObject,$null))
    }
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
    Assert-Migration ($follow -eq $followExpected) 'Original follow preference was lost'
    $action = [Action[string,int]]{ param($text,$progress) }
    $execute = $App.Type.GetMethod('Execute',$members)
    $parameters = $execute.GetParameters()
    $arguments = [object[]]@($Remove,$follow,$true,$false,$action)
    # Reflection requires every argument, including optional C# parameters.
    # An unattended migration must preserve the user's existing language.
    if ($App.Type -eq $current.Type) {
        Assert-Migration ($parameters.Count -eq 6 -and $parameters[5].IsOptional -and
            $parameters[5].ParameterType -eq [Action] -and $parameters[5].Name -ceq 'saveLanguage') 'Unexpected Setup language callback'
        $arguments += [Type]::Missing
    } else {
        Assert-Migration ($parameters.Count -eq 5) 'Unexpected legacy Setup signature'
    }
    $execute.Invoke($App.Instance,$arguments)
}
function New-LegacyLink {
    # Read or write only the disposable Startup folder checked by Open-TestInstaller.
    # The installed app is isolated, so the script is never executed.
    $hostPath = Join-Path ([Environment]::SystemDirectory) 'wscript.exe'
    $arguments = '"' + $legacyEntry + '" watch'
    $description = 'Start BJUT YanXiaoBei when Codex Desktop opens'
    . (Join-Path $root 'windows-companion\Runtime.ps1')
    Set-CompanionFollowLink $watcher $legacyEntry
    Add-Type -Path (Join-Path $PSScriptRoot 'ShortcutProbe.cs')
    [YanXiaoBei.Tests.ShortcutProbe]::Verify($watcher, $hostPath, $arguments, (Split-Path -Parent $legacyEntry), $description)
}
function Assert-TestInstallation($App, [string]$Expected) {
    foreach ($file in $App.Exe,(Join-Path $App.Home 'Uninstall.exe')) {
        Assert-Migration ([Diagnostics.FileVersionInfo]::GetVersionInfo($file).ProductVersion -ceq $Expected) "Wrong version in $file"
    }
    $key = $registry.OpenSubKey($App.RegistryPath)
    try {
        Assert-Migration ($key.GetValue('DisplayVersion') -ceq $Expected -and
            $key.GetValue('InstallLocation') -ceq $App.Home) 'Registration mismatch'
        $record = $key.GetValue('PreviousFollowV1')
        # Older Setup builds stored the script owner. A failed upgrade must put
        # that exact record back, a successful upgrade must retire it.
        if ($legacyBackup -and $Expected -ceq $old) {
            Assert-Migration ($record -is [string[]] -and $record.Count -eq 17 -and $record[0] -ceq $legacyEntry -and
                $record[1] -ceq '0.2.12') 'Wrong previous script follow registration'
            if ($savedRecord) {
                Assert-Migration ([Linq.Enumerable]::SequenceEqual([string[]]$record,[string[]]$savedRecord)) 'Previous follow registration changed'
            }
        } else {
            Assert-Migration ($key.GetValueNames() -notcontains 'PreviousFollowV1') 'Stale script follow registration'
        }
    } finally { $key.Dispose() }
    Assert-Migration ([IO.File]::ReadAllText((Join-Path $App.Home 'VERSION.txt')).Trim() -ceq $Expected) 'Stamp mismatch'
    Assert-Migration ([IO.File]::Exists($App.MenuLink) -and [IO.File]::Exists($App.DesktopLink)) 'Missing shortcut'
    Assert-Migration ([IO.File]::Exists($watcher) -eq $followExpected) 'Unexpected watcher state'
    if ($watcherHash) {
        Assert-Migration ((Get-FileHash -LiteralPath $watcher).Hash -ceq $watcherHash) 'Watcher changed during upgrade'
    }
}
function Assert-TestSettings([switch]$Uninstalled) {
    if ($Uninstalled) {
        Assert-Migration (!(Test-Path -LiteralPath (Join-Path $current.Data 'autostart-enabled.flag'))) 'Uninstall left follow enabled'
    }
    foreach ($name in $settings.Keys) {
        if ($Uninstalled -and $name -eq 'autostart-enabled.flag') { continue }
        $file = Join-Path $current.Data $name
        Assert-Migration ((Get-FileHash -LiteralPath $file).Hash -ceq $hashes[$name]) "Modified setting $name"
    }
}
function Test-PortableUpgrade {
    $archive = Get-Item -LiteralPath $PreviousPortable
    $name = "YanXiaoBei-$old-win-x64"
    Assert-Migration ($old -cin $baselines.Keys -and $archive.Name -ceq "$name.zip" -and
        $archive.DirectoryName -ieq (Get-Item -LiteralPath $PreviousSetup).DirectoryName) "Expected the original $old portable ZIP alongside its Setup"
    $digest = (Get-FileHash -LiteralPath $archive.FullName).Hash
    Assert-Migration ($digest -ceq $baselines[$old].Portable -and
        [IO.File]::ReadAllLines((Join-Path $archive.DirectoryName 'SHA256SUMS.txt')) -contains "$digest  $name.zip") "Unexpected $old portable checksum"
    $folder = Join-Path $work '便携 (2)'
    [IO.Compression.ZipFile]::ExtractToDirectory($archive.FullName,$folder)
    $portable = Join-Path $folder $name
    $exe = Join-Path $portable 'YanXiaoBei.exe'
    $note = Join-Path $portable 'personal.txt'
    [IO.File]::WriteAllText($note,'keep')
    $files = @{}
    foreach ($item in Get-ChildItem -LiteralPath $portable -Recurse -File -Force) {
        $files[[IO.Path]::GetRelativePath($portable,$item.FullName)] = (Get-FileHash -LiteralPath $item.FullName).Hash
    }
    Assert-Migration ($files.Count -eq 13 -and [Diagnostics.FileVersionInfo]::GetVersionInfo($exe).ProductVersion -ceq $old) 'Wrong portable baseline'
    $factory = $current.Type.GetMethod('FromImage',[Reflection.BindingFlags]'Static,NonPublic')
    $instance = $factory.Invoke($null,@($exe.PSObject.BaseObject,$work.PSObject.BaseObject))
    foreach ($field in 'Data','Startup','RegistryPath','Home') {
        $expected = if ($field -eq 'Home') { $portable } else { $current.$field }
        Assert-Migration ($current.Type.GetField($field,$members).GetValue($instance) -ceq $expected) "Unexpected portable $field"
    }
    $update = $current.Type.GetMethod('Update',$members)
    foreach ($fail in $true,$false) {
        $failed = $false
        $confirm = if ($fail) { $reject } else { $accept }
        try { $update.Invoke($instance,@($accept,$confirm)) }
        catch {
            if ($_.Exception.ToString() -notmatch 'Simulated startup failure') { throw }
            $failed = $true
        }
        Assert-Migration ($failed -eq $fail) 'Wrong portable update outcome'
        foreach ($file in $files.Keys) {
            $hash = if ($fail -or $file -eq 'personal.txt') { $files[$file] }
                else { (Get-FileHash -LiteralPath (Join-Path $current.Home $file)).Hash }
            Assert-Migration ((Get-FileHash -LiteralPath (Join-Path $portable $file)).Hash -ceq $hash) "Portable update mismatch for $file"
        }
        Assert-Migration (@(Get-ChildItem -LiteralPath $portable -Recurse -File -Force).Count -eq $files.Count -and
            !(Get-ChildItem -LiteralPath $portable -Force -Filter '.yanxiaobei-*')) 'Portable update left unexpected files'
        Assert-TestInstallation $current $version
        Assert-TestSettings
    }
    Write-Output "PASS original $old portable rollback and upgrade to $version with matching payload, settings, personal file and follow state"
}

try {
    $previous = Open-TestInstaller $PreviousSetup $old
    $current = Open-TestInstaller $Setup $version
    Assert-Migration ($previous.Home -ceq $current.Home -and $previous.Data -ceq $current.Data) 'Per-user directory changed'
    $keys = @($previous.RegistryPath,$current.RegistryPath)
    $null = [IO.Directory]::CreateDirectory($previous.Data)
    # 0.2.12 stores settings in the same folder. Exercise both follow states.
    $watcher = Join-Path $current.Startup 'BJUT-YanXiaoBei-Codex.lnk'
    $watcherHash = $null
    $savedRecord = $null
    $settings = @{
        'badge-position.json' = '{"left":-240.5,"top":112}'
        'ui-settings.json' = '{"quotaVisible":false,"tasksVisible":true,"other":42}'
        'update-preferences.json' = '{"ignoredVersion":"0.2.12"}'
        'autostart-configured.flag' = ''
        'unrelated.txt' = 'keep'
    }
    if ($followExpected) { $settings['autostart-enabled.flag'] = '' }
    $hashes = @{}
    foreach ($name in $settings.Keys) {
        $file = Join-Path $previous.Data $name
        [IO.File]::WriteAllText($file,$settings[$name],[Text.UTF8Encoding]::new($name -eq 'badge-position.json'))
        $hashes[$name] = (Get-FileHash -LiteralPath $file).Hash
    }
    if ($legacyBackup) {
        $legacy = Join-Path $work '旧版 (1)'
        [IO.Compression.ZipFile]::ExtractToDirectory((Resolve-Path -LiteralPath $LegacyWindowsZip).Path,$legacy)
        $legacyEntry = Join-Path $legacy 'bjut-yanxiaobei-windows\windows-companion\Start.vbs'
        $null = [IO.Directory]::CreateDirectory($current.Startup)
        $legacyFiles = @(Get-ChildItem -LiteralPath $legacy -File -Recurse -Force |
            ForEach-Object { Get-FileHash -LiteralPath $_.FullName })
        New-LegacyLink
        $scriptHash = (Get-FileHash -LiteralPath $watcher).Hash
    }
    Invoke-TestInstall $previous
    Assert-TestInstallation $previous $old
    if ($followExpected) { $watcherHash = (Get-FileHash -LiteralPath $watcher).Hash }
    if ($legacyBackup) { Assert-Migration ($watcherHash -cne $scriptHash) "$old did not take over script follow" }
    Assert-TestSettings
    # Each assembly generates its own unique HKCU test key. Carry only the
    # isolated install record across, as happens automatically in production.
    $source = $registry.OpenSubKey($previous.RegistryPath)
    $target = $registry.CreateSubKey($current.RegistryPath)
    try {
        if ($legacyBackup) { $savedRecord = $source.GetValue('PreviousFollowV1') }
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
    if ($followExpected) {
        # Release candidates and 0.3.0 can upgrade in-app. Also test same-version repair.
        $current.Type.GetMethod('Update',$members).Invoke($current.Instance,@($accept,$accept))
        Assert-TestInstallation $current $version
        Assert-TestSettings
    }
    Invoke-TestInstall $current
    Assert-TestInstallation $current $version
    Assert-TestSettings
    if ($PreviousPortable) { Test-PortableUpgrade }
    Invoke-TestInstall $current $true
    Assert-TestSettings -Uninstalled
    Assert-Migration (!(Test-Path -LiteralPath $watcher)) 'Uninstall left a watcher or restored an old startup entry'
    if ($legacyBackup) {
        Assert-Migration (@(Get-ChildItem -LiteralPath $legacy -File -Recurse -Force).Count -eq $legacyFiles.Count) 'Legacy file count changed'
        foreach ($file in $legacyFiles) {
            Assert-Migration ((Get-FileHash -LiteralPath $file.Path).Hash -ceq $file.Hash) "Legacy file changed: $($file.Path)"
        }
        Write-Output "PASS $old follow record preserved on rollback and retired on upgrade, no old startup restored, 0.2.12 files intact"
    }
    Assert-Migration (![IO.File]::Exists($current.Exe) -and ![IO.File]::Exists($current.MenuLink) -and
        ![IO.File]::Exists($current.DesktopLink) -and !$registry.OpenSubKey($current.RegistryPath)) 'Removal incomplete'
    $route = if ($followExpected) { 'in-app upgrade and repair' } else { 'manual upgrade' }
    Write-Output "PASS 0.2.12 settings, original $old install, follow=$followExpected, $version rollback, $route, retained preferences and uninstall"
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
