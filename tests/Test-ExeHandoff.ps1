#requires -Version 7.4
# End-to-end process test. Only disposable source copies are instrumented. No
# process in this test shares the desktop pet's mutex, shortcuts or profile.
param([ValidateSet('x64','arm64')][string]$Arch='x64', [string]$Dotnet = 'dotnet.exe', [Parameter(Mandatory)][string]$Baseline, [switch]$ToStable)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$base = (Resolve-Path -LiteralPath $Baseline).Path
$version = [IO.File]::ReadAllText((Join-Path $base VERSION.txt)).Trim()
if ($version -cmatch '^(\d+\.\d+\.\d+)-(beta|rc)\.([1-9]\d*)$') {
    $target = if ($ToStable) { $Matches[1] } else { $Matches[1] + '-' + $Matches[2] + '.' + ([int]$Matches[3]+1) }
} elseif ($version -cmatch '^(\d+\.\d+)\.(\d+)$') {
    $target = $Matches[1] + '.' + ([int]$Matches[2]+1)
} else { throw 'Expected a beta, RC or stable baseline' }
$id = [guid]::NewGuid().ToString('N')
. (Join-Path $root 'scripts\Build-Output.ps1')
$parent = Join-Path $root '.test-output'
Assert-YxbBuildPath $parent
$work = Join-Path $parent "upgrade-$id"
$src = Join-Path $work 'windows-exe'
$project = Join-Path $src 'YanXiaoBei.csproj'
$assets = Join-Path $work 'assets'
$portable = Join-Path $work '便携 桌宠 (1)'
$next = Join-Path $work "YanXiaoBei-$target-win-$Arch"
$null = New-Item -ItemType Directory -Path $work,$src,$assets,(Join-Path $work 'tests'),(Join-Path $work 'scripts')
Copy-Item -Path (Join-Path $root 'windows-exe\*.cs'),(Join-Path $root 'windows-exe\*.csproj'),(Join-Path $root 'windows-exe\START-HERE.html') -Destination $src
Copy-Item -LiteralPath (Join-Path $root 'windows-exe\setup') -Recurse -Destination $src
Copy-Item -LiteralPath (Join-Path $root 'tests\UpdateFixture.cs') -Destination $src
Copy-Item -LiteralPath (Join-Path $root 'windows-companion') -Recurse -Destination $work
Copy-Item -LiteralPath (Join-Path $root 'LICENSE.md') -Destination $work
Copy-Item -Path (Join-Path $root 'tests\Setup*.cs') -Destination (Join-Path $work 'tests')
Copy-Item -LiteralPath (Join-Path $root 'scripts\Build-WindowsSetup.ps1') -Destination (Join-Path $work 'scripts')
Copy-Item -LiteralPath (Join-Path $root 'scripts\Build-Output.ps1') -Destination (Join-Path $work 'scripts')
Copy-Item -LiteralPath (Join-Path $root 'scripts\WindowsExeVersion.ps1') -Destination (Join-Path $work 'scripts')
. (Join-Path $root 'scripts\WindowsExeVersion.ps1')
Copy-Item -LiteralPath $base -Recurse -Destination $portable
Copy-Item -LiteralPath $base -Recurse -Destination $next
function Edit-FixtureSource([string]$relative,[string]$old,[string]$replacement) {
    $file = Join-Path $work $relative
    $code = [IO.File]::ReadAllText($file)
    if (!$code.Contains($old)) { throw "Missing fixture hook in $relative" }
    [IO.File]::WriteAllText($file,$code.Replace($old,$replacement))
}
foreach ($unit in 'Program','Desktop','setup\Installation','setup\InstallIdentity','setup\Migration') {
    Edit-FixtureSource "windows-exe\$unit.cs" '4E8F21B3' $id
}
Edit-FixtureSource 'windows-exe\Program.cs' 'if (test) return SelfTest.Run' 'if (args is ["--fixture"]) return UpdateFixture.Go(); if (args is ["--fixture-follow"]) return UpdateFixture.Follow(false); if (watcher) return UpdateFixture.Follow(true); if (test) return SelfTest.Run'
# Only the explicitly selected temporary profile can run the process handoff.
# Keep the actual anonymous pipes and mutex code, stop before any Codex probing.
Edit-FixtureSource 'windows-exe\UpdateFixture.cs' '__FOLLOW_ID__' $id
Edit-FixtureSource 'windows-exe\Desktop.cs' 'isolated = startupOverride != null || !data.Equals(defaults, StringComparison.OrdinalIgnoreCase);' 'isolated = !UpdateFixture.IsFollowSandbox(data, startupOverride);'
Edit-FixtureSource 'windows-exe\Desktop.cs' 'Console.WriteLine("READY");' 'if (UpdateFixture.RejectWatcher()) return; Console.WriteLine("READY");'
Edit-FixtureSource 'windows-exe\Desktop.cs' 'while (IsFollowing)' 'if (UpdateFixture.ObserveWatcher()) return; while (IsFollowing)'
Edit-FixtureSource 'windows-exe\UpdatePrompt.cs' 'StartAsync(version, meter, stop.Token)' 'StartAsync(version, meter, stop.Token, UpdateFixture.Client)'
Edit-FixtureSource 'windows-exe\UpdatePrompt.cs' 'status(UiText.Get("更新未完成"));' 'if (prompt.failure != null) throw new Exception(prompt.failure);'
Edit-FixtureSource 'windows-exe\UpdatePrompt.cs' '{ Owner = owner }' '{ Owner = owner, Opacity = 0, ShowInTaskbar = false, ShowActivated = false }'
Edit-FixtureSource 'windows-exe\Updates.cs' 'var dialog = CreateDialog(result);' 'var dialog = CreateDialog(result); dialog.Opacity = 0; dialog.ShowActivated = false; dialog.ShowInTaskbar = false;'
Edit-FixtureSource 'windows-exe\Program.cs' 'using var desktop = new Desktop(root);' 'root = Path.Combine(UpdateFixture.Root, "prefs"); using var desktop = new Desktop(root);'
Edit-FixtureSource 'windows-exe\Program.cs' 'using var pet = new PetWindow(root, desktop);' 'using var pet = new PetWindow(root, desktop); pet.FixtureStart();'
Edit-FixtureSource 'windows-exe\PetWindow.cs' 'bridge.Start();' 'if (string.IsNullOrEmpty(Environment.GetEnvironmentVariable("YXB_FIXTURE"))) bridge.Start();'
Edit-FixtureSource 'windows-exe\setup\Upgrade.cs' 'Installation.FromImage(parent.MainModule.FileName)' 'Installation.FromImage(parent.MainModule.FileName, Environment.GetEnvironmentVariable("YXB_FIXTURE"))'
Edit-FixtureSource 'windows-exe\setup\Upgrade.cs' 'MessageBox.Show(message, UiText.Get("燕小北更新未完成"), MessageBoxButton.OK, MessageBoxImage.Warning);' 'File.WriteAllText(Path.Combine(Environment.GetEnvironmentVariable("YXB_FIXTURE"), "rollback"), message);'
# Remove only the final self-test invocation from this disposable script.
Edit-FixtureSource 'scripts\Build-WindowsSetup.ps1' '& (Join-Path $root ''tests\Test-WindowsSetup.ps1'') -Setup $setup -ExtractDirectory (Join-Path $Work ''extract'')' 'Write-Output $setup'

$icon = Join-Path $work 'pet.ico'
$png = [IO.File]::ReadAllBytes((Join-Path $work 'windows-companion\frames\idle\00.png'))
$writer = [IO.BinaryWriter]::new([IO.File]::Create($icon))
try {
    $writer.Write([byte[]]@(0,0,1,0,1,0,192,208,0,0,1,0,32,0))
    $writer.Write([int]$png.Length)
    $writer.Write([int]22)
    $writer.Write($png)
} finally { $writer.Dispose() }

# restore -r adds to the project's default RID, which requests x64 packs even on ARM64.
$rid = 'win-' + $Arch.ToLowerInvariant()
$options = @('restore',$project,"-p:RuntimeIdentifier=$rid",'-p:NuGetAudit=false')
if ($env:NUGET_PACKAGES) { $options += @('--source',$env:NUGET_PACKAGES) }
& $Dotnet @options
if ($LASTEXITCODE) { throw 'Fixture restore failed' }
$restored = Get-Content -LiteralPath (Join-Path $src 'obj\project.assets.json') -Raw | ConvertFrom-Json -AsHashtable
if ($restored.project.runtimes.Count -ne 1 -or !$restored.project.runtimes.Contains($rid)) {
    throw "Fixture must restore only $rid"
}
function Publish-Fixture([string]$folder,[string]$v) {
    $metadata = Get-WindowsExeVersion $project
    & $Dotnet publish $project -c Release -r $rid --self-contained true -p:UseSharedCompilation=false "-p:FileVersion=$($metadata.FileVersion)" --no-restore -o $folder
    if ($LASTEXITCODE) { throw 'Fixture build failed' }
    $app = Join-Path $folder 'YanXiaoBei.exe'
    Assert-YxbMachine $app $Arch
    if ([Diagnostics.FileVersionInfo]::GetVersionInfo($app).ProductVersion -cne $v) { throw 'Fixture version mismatch' }
    $bridge = Join-Path $folder 'runtime\quota-bridge.js'
    Copy-Item -LiteralPath (Join-Path $base 'runtime\quota-bridge.js') -Destination $bridge -Force
    [IO.File]::WriteAllText($bridge, [IO.File]::ReadAllText($bridge).Replace("BRIDGE_VERSION = '$version'", "BRIDGE_VERSION = '$v'"))
    [IO.File]::WriteAllText((Join-Path $folder VERSION.txt),$v)
}
Publish-Fixture $portable $version
Edit-FixtureSource 'windows-exe\YanXiaoBei.csproj' "<Version>$version</Version>" "<Version>$target</Version>"
Edit-FixtureSource 'windows-exe\Program.cs' 'Bridge.ValidateRuntime();' 'if (File.Exists(Path.Combine(UpdateFixture.Root, "reject-new"))) return 1; Bridge.ValidateRuntime();'
Publish-Fixture $next $target
$archive = "$next.zip"
[IO.Compression.ZipFile]::CreateFromDirectory($next, $archive, [IO.Compression.CompressionLevel]::Fastest, $true)
& (Join-Path $work 'scripts\Build-WindowsSetup.ps1') -Arch $Arch -Dotnet $Dotnet -Archive $archive -Icon $icon -Work $assets
$asset = "YanXiaoBei-$target-win-$Arch-Setup.exe"
[IO.File]::WriteAllText((Join-Path $assets 'SHA256SUMS.txt'),(Get-FileHash -LiteralPath (Join-Path $assets $asset)).Hash + '  ' + $asset)
$null = New-Item -ItemType Directory -Path (Join-Path $work 'prefs'),(Join-Path $work 'temp')
$preferences = Join-Path $work 'prefs\ui-settings.json'
[IO.File]::WriteAllText($preferences,'{"tasksVisible":true,"quotaVisible":false,"extra":7}')
$prefHash = (Get-FileHash -LiteralPath $preferences).Hash
$follow = [Diagnostics.ProcessStartInfo]::new((Join-Path $portable 'YanXiaoBei.exe'),'--fixture-follow')
$follow.WorkingDirectory = $portable
$follow.UseShellExecute = $false
$follow.CreateNoWindow = $true
$follow.Environment['YXB_FIXTURE'] = $work
$follow.Environment['TEMP'] = $follow.Environment['TMP'] = Join-Path $work 'temp'
$follow.Environment['DOTNET_BUNDLE_EXTRACT_BASE_DIR'] = Join-Path $work 'extract'
$follow.Environment['YANXIAOBEI_DATA_DIR'] = Join-Path $work 'switch-data'
$null = $follow.Environment.Remove('YANXIAOBEI_FOLLOW_HANDOFF')
$child = [Diagnostics.Process]::Start($follow)
try {
    if (!$child.WaitForExit(60000)) { throw 'Fixture follow timeout' }
    if ($child.ExitCode -ne 0) { throw [IO.File]::ReadAllText((Join-Path $work 'follow-failed')) }
    if (!(Test-Path -LiteralPath (Join-Path $work 'follow-passed')) -or
        $prefHash -cne (Get-FileHash -LiteralPath $preferences).Hash) { throw 'Follow switch verification failed' }
    Write-Output 'PASS isolated watcher rejection rollback, READY/FOLLOW process handoff and shutdown'
} finally { $child.Dispose() }
$note = Join-Path $portable 'note.txt'
[IO.File]::WriteAllText($note,'personal')
foreach ($fail in $true,$false) {
    $expect = if ($fail) { $version } else { $target }
    $reject = Join-Path $work 'reject-new'
    if ($fail) { [IO.File]::WriteAllText($reject,'test') }
    else { foreach ($file in 'reject-new','rollback','rendered','closed','transferred') { Remove-Item -LiteralPath (Join-Path $work $file) } }
    $info = [Diagnostics.ProcessStartInfo]::new((Join-Path $portable 'YanXiaoBei.exe'),'--fixture')
    $info.WorkingDirectory = $portable
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.Environment['YXB_FIXTURE'] = $work
    $info.Environment['YXB_TARGET'] = $target
    $info.Environment['TEMP'] = $info.Environment['TMP'] = Join-Path $work 'temp'
    $info.Environment['DOTNET_BUNDLE_EXTRACT_BASE_DIR'] = Join-Path $work 'extract'
    $null = $info.Environment.Remove('YANXIAOBEI_DATA_DIR')
    $child = [Diagnostics.Process]::Start($info)
    try {
        if (!$child.WaitForExit(120000)) { throw 'Fixture handoff timeout' }
        if ($child.ExitCode -ne 0) { throw [IO.File]::ReadAllText((Join-Path $work 'failed')) }
    } finally { $child.Dispose() }
    $watch = [Diagnostics.Stopwatch]::StartNew()
    do {
        Start-Sleep -Milliseconds 250
        $temps = @(Get-ChildItem -LiteralPath (Join-Path $work 'temp') -Filter 'BJUT-YanXiaoBei-*')
        $stages = @(Get-ChildItem -LiteralPath $portable -Filter '.yanxiaobei-*' -Force)
        if ($watch.Elapsed.TotalSeconds -gt 90) { throw "Fixture failed to restart or clean up. Check $work" }
    } while ($temps.Count -or $stages.Count -or !(Test-Path -LiteralPath (Join-Path $work 'closed')))
    foreach ($file in 'rendered','closed','便携 桌宠 (1)\VERSION.txt') {
        if ([IO.File]::ReadAllText((Join-Path $work $file)).Trim() -cne $expect) { throw "Wrong version in $file" }
    }
    if ((Test-Path -LiteralPath (Join-Path $work 'rollback')) -ne $fail -or
        (Get-FileHash -LiteralPath $preferences).Hash -cne $prefHash -or [IO.File]::ReadAllText($note) -cne 'personal') { throw 'Fixture state mismatch' }
    Write-Output "PASS WPF update button, progress and process handoff $version to $target, rejectNew=$fail, rendered=$expect, preferences and cleanup"
}
# Keep failed handoffs for diagnosis; release the large fixture only on success.
Remove-YxbBuildWork $parent $work $id -Prefix 'upgrade-'
