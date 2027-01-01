#requires -Version 7.4
# Exercise staging and failure paths without downloading Node or compiling an EXE.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
. (Join-Path $root 'scripts\Build-Output.ps1')
$testParent = Join-Path $root '.test-output'
Assert-YxbBuildPath $testParent
$testId = [Guid]::NewGuid().ToString('N')
$fixture = Join-Path $testParent ".yxb-build-$testId"
$null = New-Item -ItemType Directory -Path $fixture

function Assert-BuildFailure([scriptblock]$Action, [string]$Message) {
    try { & $Action 3>$null }
    catch {
        if ($_.Exception.Message -notlike "*$Message*") { throw }
        return
    }
    throw "Expected build to fail: $Message"
}

try {
    $source = Join-Path $fixture 'repo'
    $dist = Join-Path $source 'dist'
    $outside = Join-Path $fixture '外部 (1)'
    $null = [IO.Directory]::CreateDirectory($dist)
    $keep = Join-Path $dist 'published.zip'
    [IO.File]::WriteAllText($keep, 'previous')
    $produce = {
        param($work, $staging)
        [IO.File]::WriteAllText((Join-Path $work 'private.tmp'), 'not for release')
        [IO.File]::WriteAllText((Join-Path $staging 'result.txt'), 'complete')
    }
    foreach ($kind in 'windows','unpacked','legacy') {
        Invoke-YxbBuild $source '1.0.0' $kind '' $produce
        $result = Join-Path $source ".test-output/build/1.0.0/$kind"
        if ([IO.File]::ReadAllText((Join-Path $result 'result.txt')) -ne 'complete' -or
            @(Get-ChildItem -LiteralPath $result -Force).Count -ne 1) { throw 'Unexpected output' }
    }
    Invoke-YxbBuild $source '1.0.0' windows $outside $produce
    $unexpected = { throw 'action should not run' }
    Assert-BuildFailure { Invoke-YxbBuild $source '1.0.0' windows $outside $unexpected } 'already exists'
    foreach ($path in 'dist/new','.test-output/../dist/new','other') {
        Assert-BuildFailure { Invoke-YxbBuild $source '1.0.0' windows (Join-Path $source $path) $unexpected } 'Reserve dist'
    }
    Assert-BuildFailure { Invoke-YxbBuild $source '1.0.0' windows (Join-Path $fixture '.git') $unexpected } 'Unsafe build directory'
    Assert-BuildFailure { Remove-YxbBuildWork $fixture $outside $testId } 'Unexpected build workspace'

    $failed = Join-Path $fixture 'failed'
    Assert-BuildFailure {
        Invoke-YxbBuild $source '1.0.0' legacy $failed {
            param($work, $staging)
            & $produce $work $staging
            throw 'failure after staging'
        }
    } 'failure after staging'
    $log = @(Get-ChildItem -LiteralPath $fixture -Filter 'legacy-failed-*.log')
    if ((Test-Path -LiteralPath $failed) -or $log.Count -ne 1 -or
        [IO.File]::ReadAllText($log[0].FullName) -notmatch 'failure after staging') { throw 'Incorrect failed build state' }

    $race = Join-Path $fixture 'race'
    Assert-BuildFailure {
        Invoke-YxbBuild $source '1.0.0' windows $race {
            param($work, $staging, $final)
            & $produce $work $staging
            $null = [IO.Directory]::CreateDirectory($final)
            [IO.File]::WriteAllText((Join-Path $final 'result.txt'), 'other writer')
        }
    } 'Move'
    if ([IO.File]::ReadAllText((Join-Path $race 'result.txt')) -ne 'other writer') { throw 'Concurrent output replaced' }

    $packageScript = Join-Path $root 'scripts\Package.ps1'
    Assert-BuildFailure { & $packageScript -OutputDirectory $outside -NodeExecutable missing } 'already exists'

    $setupScript = Join-Path $root 'scripts\Build-WindowsSetup.ps1'
    $oldSetup = Join-Path $outside 'Uninstall.exe'
    [IO.File]::WriteAllText($oldSetup, 'keep')
    Assert-BuildFailure { & $setupScript -Work $outside -Archive $keep -Icon $keep -Dotnet missing } 'Setup output already exists'
    if ([IO.File]::ReadAllText($oldSetup) -ne 'keep') { throw 'Existing installer component overwritten' }

    $buildScript = Join-Path $root 'scripts\Build-WindowsExe.ps1'
    Assert-BuildFailure { & $buildScript -NodeArchive $keep -OutputDirectory $outside } 'already exists'
    Assert-BuildFailure { & $buildScript -NodeArchive $keep -OutputDirectory $failed -SkipArchive } 'Node archive checksum mismatch'
    if ((Test-Path -LiteralPath $failed) -or [IO.File]::ReadAllText($keep) -ne 'previous' -or
        [IO.File]::ReadAllText((Join-Path $outside 'result.txt')) -ne 'complete' -or
        (Get-ChildItem -LiteralPath $fixture -Recurse -Force -Directory -Filter '.yxb-build-*')) {
        throw 'Pre-existing files changed or work directory left behind'
    }
} finally {
    Remove-YxbBuildWork $testParent $fixture $testId
}
Write-Output 'PASS: isolated builds, collision and failure handling, cleanup and preservation of prior artifacts'
