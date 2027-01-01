# Windows and legacy builds stage on the output volume. Only Assemble-Release
# promotes a complete cross-platform release into the repository's dist.
function Assert-YxbBuildPath([string]$Path) {
    for ($cursor = [IO.DirectoryInfo]::new($Path); $cursor; $cursor = $cursor.Parent) {
        if ($cursor.Name -eq '.git' -or ($cursor.Attributes -ne -1 -and
            ($cursor.Attributes -band [IO.FileAttributes]::ReparsePoint))) {
            throw "Unsafe build directory: $cursor"
        }
    }
}

function Remove-YxbBuildWork([string]$Parent, [string]$Work, [string]$Id,
    [ValidateSet('.yxb-build-', 'upgrade-')][string]$Prefix = '.yxb-build-') {
    if ($Id -cnotmatch '^[a-f0-9]{32}$' -or $Work -cne (Join-Path $Parent "$Prefix$Id")) {
        throw 'Unexpected build workspace'
    }
    # The last process in a handoff may release loaded DLLs just after reporting success.
    for ($attempt = 0; ; $attempt++) {
        Assert-YxbBuildPath $Work
        if ((Resolve-Path -LiteralPath $Work).ProviderPath -ine $Work -or
            (Get-ChildItem -LiteralPath $Work -Recurse -Force -Attributes ReparsePoint)) {
            throw "Unexpected workspace contents: $Work"
        }
        try {
            Remove-Item -LiteralPath $Work -Recurse -Force -ErrorAction Stop
            return
        } catch {
            if ($attempt -ge 5) { throw }
            Start-Sleep -Milliseconds 250
        }
    }
}

function Invoke-YxbBuild {
    param(
        [string]$Repository, [string]$Version,
        [ValidateSet('windows','windows-arm64','legacy','unpacked','unpacked-arm64')][string]$Kind,
        [string]$Destination, [scriptblock]$BuildAction
    )
    if (!$Destination) { $Destination = Join-Path $Repository ".test-output/build/$Version/$Kind" }
    $final = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination)
    $final = [IO.DirectoryInfo]::new($final).FullName.TrimEnd('\','/')
    $repo = [IO.DirectoryInfo]::new($Repository).FullName.TrimEnd('\','/')
    $inside = $repo + [IO.Path]::DirectorySeparatorChar
    $scratch = (Join-Path $repo '.test-output') + [IO.Path]::DirectorySeparatorChar
    if ($final -eq $repo -or ($final.StartsWith($inside,[StringComparison]::OrdinalIgnoreCase) -and
        !$final.StartsWith($scratch,[StringComparison]::OrdinalIgnoreCase))) {
        throw 'Use a new folder under .test-output or outside the source tree. Reserve dist for complete releases.'
    }
    if (Test-Path -LiteralPath $final) { throw "Output already exists. Choose a new -OutputDirectory: $final" }
    $parent = [IO.Path]::GetDirectoryName($final)
    if (!$parent) { throw "Invalid output directory: $final" }
    Assert-YxbBuildPath $final
    $null = [IO.Directory]::CreateDirectory($parent)
    $id = [Guid]::NewGuid().ToString('N')
    $work = Join-Path $parent ".yxb-build-$id"
    $null = New-Item -ItemType Directory -Path $work -ErrorAction Stop
    try {
        $staging = Join-Path $work 'output'
        $null = [IO.Directory]::CreateDirectory($staging)
        & $BuildAction $work $staging $final
        Assert-YxbBuildPath $staging
        if (!(Get-ChildItem -LiteralPath $staging -Force) -or
            (Get-ChildItem -LiteralPath $staging -Recurse -Force -Attributes ReparsePoint)) {
            throw 'Invalid build output'
        }
        # Directory.Move also rejects a destination created during this build.
        [IO.Directory]::Move($staging, $final)
    } catch {
        $log = Join-Path $parent "$Kind-failed-$id.log"
        $writer = [IO.StreamWriter]::new([IO.File]::Open($log,[IO.FileMode]::CreateNew))
        try { $writer.WriteLine($_.Exception.Message); $writer.WriteLine($_.ScriptStackTrace) }
        finally { $writer.Dispose() }
        Write-Warning "Build failed. Details: $log"
        throw
    } finally {
        Remove-YxbBuildWork $parent $work $id
    }
}

function Assert-YxbMachine([string]$File, [string]$Arch) {
    $stream = [IO.BinaryReader]::new([IO.File]::OpenRead($File))
    try {
        if ($stream.ReadUInt16() -ne 0x5a4d) { throw "Invalid executable: $File" }
        $stream.BaseStream.Position = 60
        $stream.BaseStream.Position = $stream.ReadUInt32()
        $machine = if ($Arch -eq 'arm64') { 0xaa64 } else { 0x8664 }
        if ($stream.ReadUInt32() -ne 0x4550 -or $stream.ReadUInt16() -ne $machine) {
            throw "Expected a $Arch executable: $File"
        }
    } finally { $stream.Dispose() }
}
