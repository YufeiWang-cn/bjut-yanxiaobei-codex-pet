[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][string]$InstallRoot,
    [string]$TargetVersion,
    [string]$DownloadUrl,
    [int]$ParentProcessId = 0,
    [switch]$TestExtractOnly,
    [switch]$NonInteractive,
    [switch]$NoRestart,
    [string]$PackagePath,
    [string]$ChecksumPath
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms,System.IO.Compression,System.IO.Compression.FileSystem

function Show-Info([string]$text, [string]$title='燕小北更新程序') {
    if ($NonInteractive) { Write-Output $text; return }
    [Windows.Forms.MessageBox]::Show($text, $title, [Windows.Forms.MessageBoxButtons]::OK, [Windows.Forms.MessageBoxIcon]::Information) | Out-Null
}
function Get-TrustedRoot([string]$value) {
    $root = [IO.Path]::GetFullPath($value).TrimEnd('\','/')
    if (-not (Test-Path -LiteralPath (Join-Path $root 'VERSION.txt') -PathType Leaf) -or
        -not (Test-Path -LiteralPath (Join-Path $root 'windows-companion\CodexQuotaPet.ps1') -PathType Leaf)) {
        throw '安装目录不是完整的燕小北 Windows 版本。请完整解压后再更新。'
    }
    return $root
}
function Receive-File([string]$url, [string]$destination, [int]$seconds=45) {
    if ($url -notmatch '^https://github\.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v\d+\.\d+\.\d+/(?:bjut-yanxiaobei-windows\.zip|SHA256SUMS\.txt)$') {
        throw '下载地址未通过安全检查。'
    }
    Add-Type -AssemblyName System.Net.Http
    $handler = [Net.Http.HttpClientHandler]::new()
    $handler.UseProxy = $true
    $handler.Proxy = [Net.WebRequest]::DefaultWebProxy
    if ($null -ne $handler.Proxy) { $handler.Proxy.Credentials = [Net.CredentialCache]::DefaultCredentials }
    foreach ($name in @('HTTPS_PROXY','https_proxy','ALL_PROXY','all_proxy')) {
        $candidate = [Environment]::GetEnvironmentVariable($name)
        if ($candidate) { try { $handler.Proxy = [Net.WebProxy]::new([Uri]$candidate); break } catch {} }
    }
    $client = [Net.Http.HttpClient]::new($handler)
    $client.Timeout = [TimeSpan]::FromSeconds($seconds)
    $client.DefaultRequestHeaders.UserAgent.ParseAdd('BJUT-YanXiaoBei-Updater/0.2.10')
    try {
        $response = $client.GetAsync($url).GetAwaiter().GetResult()
        if (-not $response.IsSuccessStatusCode) { throw ('下载失败：HTTP ' + [int]$response.StatusCode) }
        $bytes = $response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
        [IO.File]::WriteAllBytes($destination, $bytes)
    } finally { $client.Dispose(); $handler.Dispose() }
}
function Expand-TrustedArchive([string]$archivePath, [string]$destination, [string]$expectedVersion) {
    $archive = [IO.Compression.ZipFile]::OpenRead($archivePath)
    try {
        foreach ($entry in $archive.Entries) {
            $target = [IO.Path]::GetFullPath((Join-Path $destination $entry.FullName))
            if (-not $target.StartsWith(([IO.Path]::GetFullPath($destination).TrimEnd('\') + '\'), [StringComparison]::OrdinalIgnoreCase)) {
                throw '更新包包含越界路径，已停止安装。'
            }
        }
    } finally { $archive.Dispose() }
    [IO.Compression.ZipFile]::ExtractToDirectory($archivePath, $destination)
    $roots = @(Get-ChildItem -LiteralPath $destination -Directory)
    if ($roots.Count -ne 1 -or $roots[0].Name -ne 'bjut-yanxiaobei-windows') { throw '更新包目录结构无效。' }
    $root = $roots[0].FullName
    $version = (Get-Content -Raw -LiteralPath (Join-Path $root 'VERSION.txt')).Trim()
    if ($version -ne $expectedVersion) { throw "更新包版本不一致：期望 $expectedVersion，实际 $version。" }
    if (-not (Test-Path -LiteralPath (Join-Path $root 'windows-companion\CodexQuotaPet.ps1') -PathType Leaf)) { throw '更新包缺少桌宠核心文件。' }
    return $root
}
function Stop-InstalledPet([string]$root, [int]$parentId) {
    if ($parentId -gt 0) { try { Wait-Process -Id $parentId -Timeout 10 -ErrorAction SilentlyContinue } catch {} }
    $snapshot = @(Get-CimInstance Win32_Process -ErrorAction Stop)
    $scripts = @('CodexQuotaPet.ps1','Launch.ps1','CodexPetWatcher.ps1','quota-bridge.js')
    $patterns = @($scripts | ForEach-Object {
        $prefix = if ($_ -like '*.ps1') { '-File\s+' } else { '' }
        '(?i)(?:^|\s)' + $prefix + '"?' + [Regex]::Escape((Join-Path $root ('windows-companion\' + $_))) + '"?(?=\s|$)'
    })
    $owned = @($snapshot | Where-Object {
        $candidate = $_
        $candidate.ProcessId -ne $PID -and $candidate.Name -match '^(powershell|pwsh|node)\.exe$' -and
        @($patterns | Where-Object { $candidate.CommandLine -match $_ }).Count -gt 0
    })
    $resumeWatcher = @($owned | Where-Object { $_.CommandLine -match 'CodexPetWatcher\.ps1|\s-Watch(?:\s|$)' }).Count -gt 0
    # Stop watchers first, then take a fresh snapshot to include a pet/bridge
    # launched just before watcher shutdown.
    foreach ($process in @($owned | Where-Object { $_.CommandLine -match 'CodexPetWatcher\.ps1|\s-Watch(?:\s|$)' })) {
        if (Get-Process -Id $process.ProcessId -ErrorAction SilentlyContinue) {
            Stop-Process -Id $process.ProcessId -Force -ErrorAction Stop
            Wait-Process -Id $process.ProcessId -Timeout 5 -ErrorAction SilentlyContinue
        }
    }
    $snapshot = @(Get-CimInstance Win32_Process -ErrorAction Stop)
    $owned = @($snapshot | Where-Object {
        $candidate = $_
        $candidate.ProcessId -ne $PID -and $candidate.Name -match '^(powershell|pwsh|node)\.exe$' -and
        @($patterns | Where-Object { $candidate.CommandLine -match $_ }).Count -gt 0
    })
    # Only the bridge's descendants belong to its private app-server tree.
    # The UI may have opened an external application: never stop those children.
    $ids = [Collections.Generic.HashSet[int]]::new()
    $bridgeIds = [Collections.Generic.HashSet[int]]::new()
    foreach ($process in $owned) { $null = $ids.Add([int]$process.ProcessId) }
    foreach ($process in @($owned | Where-Object { $_.Name -eq 'node.exe' })) { $null = $bridgeIds.Add([int]$process.ProcessId) }
    do {
        $added = $false
        foreach ($process in $snapshot) {
            if ($process.ProcessId -ne $PID -and $bridgeIds.Contains([int]$process.ParentProcessId)) {
                if ($bridgeIds.Add([int]$process.ProcessId)) { $null = $ids.Add([int]$process.ProcessId); $added = $true }
            }
        }
    } while ($added)
    # Stop launchers/watchers first so none can start a new pet during copying.
    foreach ($id in $ids) {
        $process = Get-Process -Id $id -ErrorAction SilentlyContinue
        if ($process) { $process | Stop-Process -Force -ErrorAction Stop }
    }
    foreach ($id in $ids) {
        if (Get-Process -Id $id -ErrorAction SilentlyContinue) { Wait-Process -Id $id -Timeout 5 -ErrorAction Stop }
    }
    return $resumeWatcher
}
function Invoke-UpdateFileOperation([scriptblock]$operation) {
    for ($attempt = 0; $attempt -lt 5; $attempt++) {
        try { & $operation; return } catch {
            if ($attempt -eq 4) { throw }
            Start-Sleep -Milliseconds (200 * ($attempt + 1))
        }
    }
}
function Set-UpdateFile([string]$source, [string]$target) {
    $null = New-Item -ItemType Directory -Path (Split-Path -Parent $target) -Force
    # Same-volume atomic file replacement: a failed replacement does not leave
    # the installed file truncated. Directory handles do not need releasing.
    $pending = Join-Path (Split-Path -Parent $target) ('.yanxiaobei-update-' + [Guid]::NewGuid().ToString('N'))
    try {
        Copy-Item -LiteralPath $source -Destination $pending -Force
        Invoke-UpdateFileOperation {
            if (Test-Path -LiteralPath $target -PathType Leaf) { [IO.File]::Replace($pending, $target, [NullString]::Value) }
            else { [IO.File]::Move($pending, $target) }
        }
    } catch {
        throw "无法替换文件 $target。$($_.Exception.Message)"
    } finally { if (Test-Path -LiteralPath $pending) { Remove-Item -LiteralPath $pending -Force } }
}
function Get-ManagedUpdateFiles([string]$root) {
    $files = @{}
    foreach ($name in @('windows-companion','docs','README.md','CHANGELOG.md','LICENSE.md','VERSION.txt','START-HERE.html','Update.vbs','Uninstall.vbs')) {
        $path = Join-Path $root $name
        if (-not (Test-Path -LiteralPath $path)) { continue }
        $items = @(Get-Item -LiteralPath $path -Force)
        if ($items[0].PSIsContainer) { $items += @(Get-ChildItem -LiteralPath $path -Recurse -Force) }
        foreach ($item in $items) {
            if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "更新目录不能包含链接：$($item.FullName)" }
            if (-not $item.PSIsContainer) { $files[$item.FullName.Substring($root.Length + 1)] = $item.FullName }
        }
    }
    return $files
}
function Install-UpdateFiles([string]$root, [string]$newRoot, [string]$backup) {
    $oldFiles = Get-ManagedUpdateFiles $root
    $newFiles = Get-ManagedUpdateFiles $newRoot
    foreach ($relative in $oldFiles.Keys) {
        $saved = Join-Path $backup $relative
        $null = New-Item -ItemType Directory -Path (Split-Path -Parent $saved) -Force
        Copy-Item -LiteralPath $oldFiles[$relative] -Destination $saved -Force
    }
    $changed = [Collections.Generic.List[string]]::new()
    try {
        # Commit the version marker last, after replacing files and pruning old files.
        foreach ($relative in @($newFiles.Keys | Where-Object { $_ -ne 'VERSION.txt' } | Sort-Object)) {
            $changed.Add($relative)
            Set-UpdateFile $newFiles[$relative] (Join-Path $root $relative)
        }
        foreach ($relative in @($oldFiles.Keys | Where-Object { -not $newFiles.ContainsKey($_) } | Sort-Object)) {
            $target = Join-Path $root $relative
            $changed.Add($relative)
            Invoke-UpdateFileOperation { Remove-Item -LiteralPath $target -Force }
        }
        $changed.Add('VERSION.txt')
        Set-UpdateFile $newFiles['VERSION.txt'] (Join-Path $root 'VERSION.txt')
    } catch {
        $failure = $_.Exception.Message
        $rollbackErrors = [Collections.Generic.List[string]]::new()
        for ($index = $changed.Count - 1; $index -ge 0; $index--) {
            $relative = $changed[$index]; $target = Join-Path $root $relative
            try {
                if ($oldFiles.ContainsKey($relative)) {
                    $saved = Join-Path $backup $relative
                    # A locked atomic replacement normally leaves the old file
                    # unchanged. Do not require writing that untouched file.
                    if ((Test-Path -LiteralPath $target -PathType Leaf) -and
                        (Get-FileHash -LiteralPath $target).Hash -eq (Get-FileHash -LiteralPath $saved).Hash) { continue }
                    Set-UpdateFile $saved $target
                } elseif (Test-Path -LiteralPath $target -PathType Leaf) {
                    Invoke-UpdateFileOperation { Remove-Item -LiteralPath $target -Force }
                }
            } catch { $rollbackErrors.Add($relative) }
        }
        if ($rollbackErrors.Count) {
            $script:preserveTemporary = $true
            throw "更新失败，部分文件未能恢复；请保留备份并重新下载完整发布包。备份：$backup。未恢复文件：$($rollbackErrors -join ', ')。原因：$failure"
        }
        throw "更新失败，已恢复原版本，设置未改变。请关闭占用安装文件的程序后重试。原因：$failure"
    }
}
function Start-InstalledPet([string]$root, [bool]$watcher) {
    $starter = Join-Path $root 'windows-companion\Start.vbs'
    if (-not (Test-Path -LiteralPath $starter)) { return }
    $modes = @('')
    if ($watcher) { $modes += ' watch' }
    foreach ($mode in $modes) {
        $info = [Diagnostics.ProcessStartInfo]::new()
        $info.FileName = Join-Path $env:SystemRoot 'System32\wscript.exe'
        $info.Arguments = '"' + $starter + '"' + $mode
        $info.WorkingDirectory = [IO.Path]::GetTempPath()
        $info.UseShellExecute = $false
        $info.CreateNoWindow = $true
        $info.WindowStyle = [Diagnostics.ProcessWindowStyle]::Hidden
        $info.EnvironmentVariables.Remove('PSModulePath')
        $process = [Diagnostics.Process]::Start($info)
        $process.Dispose()
    }
}

$temporary = Join-Path ([IO.Path]::GetTempPath()) ('YanXiaoBei-Update-' + [Guid]::NewGuid().ToString('N'))
$originalLocation = Get-Location
$originalDirectory = [Environment]::CurrentDirectory
$preserveTemporary = $false
$petStopped = $false
$resumeWatcher = $false
$updateMutex = $null
$ownsUpdateMutex = $false
try {
    $InstallRoot = Get-TrustedRoot $InstallRoot
    $hasher = [Security.Cryptography.SHA256]::Create()
    try { $rootHash = [BitConverter]::ToString($hasher.ComputeHash([Text.Encoding]::UTF8.GetBytes($InstallRoot.ToLowerInvariant()))).Replace('-', '') }
    finally { $hasher.Dispose() }
    $updateMutex = [Threading.Mutex]::new($false, ('Local\YanXiaoBeiUpdate-' + $rootHash))
    try { $ownsUpdateMutex = $updateMutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $ownsUpdateMutex = $true }
    if (-not $ownsUpdateMutex) { throw '这个安装目录已有更新程序正在运行，请等待它完成后再重试。' }
    # Both PowerShell's location and the native cwd can hold directory handles.
    Set-Location -LiteralPath ([IO.Path]::GetTempPath())
    [Environment]::CurrentDirectory = [IO.Path]::GetTempPath()
    if (-not $TargetVersion -or -not $DownloadUrl) {
        $runtime = Join-Path $InstallRoot 'windows-companion\Runtime.ps1'; . $runtime
        $node = Get-CompanionNode
        $info = [Diagnostics.ProcessStartInfo]::new($node, '"' + (Join-Path $InstallRoot 'windows-companion\update-check.js') + '"')
        $info.UseShellExecute=$false; $info.CreateNoWindow=$true; $info.RedirectStandardOutput=$true; $info.StandardOutputEncoding=[Text.Encoding]::UTF8
        $process=[Diagnostics.Process]::Start($info)
        try {
            $json=$process.StandardOutput.ReadToEnd(); $process.WaitForExit()
            if ($process.ExitCode -ne 0) { throw ('更新检查进程失败，退出码：' + $process.ExitCode) }
        } finally { $process.Dispose() }
        $result=$json|ConvertFrom-Json
        switch ($result.status) {
            'error' { throw ('检查更新失败：' + [string]$result.message) }
            'no-release' { Show-Info '暂时没有可用的正式发布版本。'; return }
            'current' { Show-Info '当前已经是最新版本。'; return }
            'ahead' { Show-Info '本地版本高于当前发布版本，无需更新。'; return }
            'update' { }
            default { throw '更新检查返回了无效状态，请稍后重试。' }
        }
        $TargetVersion=[string]$result.latest; $DownloadUrl=[string]$result.downloads.windows
    }
    if ($TargetVersion -notmatch '^\d+\.\d+\.\d+$') { throw '目标版本号无效。' }
    $expected = "https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v$TargetVersion/bjut-yanxiaobei-windows.zip"
    if ($DownloadUrl -ne $expected) { throw '更新下载地址与目标版本不匹配。' }
    if (-not $TestExtractOnly) {
        foreach ($marker in @('.git','macos-companion','codex-native')) {
            if (Test-Path -LiteralPath (Join-Path $InstallRoot $marker)) {
                throw '检测到源码或多平台目录。请通过 Git 更新源码，或将 Windows 发布包解压到独立目录。'
            }
        }
    }
    if (-not $TestExtractOnly -and -not $NonInteractive) {
        $answer=[Windows.Forms.MessageBox]::Show("将燕小北更新到 v$TargetVersion。`n`n程序会保留设置和缓存，在当前目录覆盖核心文件。是否继续？",'燕小北更新程序',[Windows.Forms.MessageBoxButtons]::YesNo,[Windows.Forms.MessageBoxIcon]::Question)
        if ($answer -ne [Windows.Forms.DialogResult]::Yes) { return }
    }
    $null=New-Item -ItemType Directory -Path $temporary -Force
    $zip=Join-Path $temporary 'bjut-yanxiaobei-windows.zip'; $sums=Join-Path $temporary 'SHA256SUMS.txt'
    if ($PackagePath -or $ChecksumPath) {
        if ((-not $TestExtractOnly -and -not $NonInteractive) -or -not $PackagePath -or -not $ChecksumPath) { throw '本地更新包参数仅供隔离验证使用。' }
        Copy-Item -LiteralPath $PackagePath -Destination $zip
        Copy-Item -LiteralPath $ChecksumPath -Destination $sums
    } else {
        Receive-File $DownloadUrl $zip
        $sumUrl="https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v$TargetVersion/SHA256SUMS.txt"
        Receive-File $sumUrl $sums
    }
    $expectedHash=(Get-Content -LiteralPath $sums | Where-Object {$_ -match '\s+bjut-yanxiaobei-windows\.zip$'} | Select-Object -First 1) -replace '\s+.*$',''
    if ($expectedHash -notmatch '^[0-9A-Fa-f]{64}$' -or (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $expectedHash) { throw '更新包 SHA256 校验失败。' }
    $stage=Join-Path $temporary 'stage'; $null=New-Item -ItemType Directory -Path $stage
    $newRoot=Expand-TrustedArchive $zip $stage $TargetVersion
    if ($TestExtractOnly) { Write-Output 'PASS: update archive validated'; return }
    $resumeWatcher = Stop-InstalledPet $InstallRoot $ParentProcessId
    $petStopped = $true
    Install-UpdateFiles $InstallRoot $newRoot (Join-Path $temporary 'backup')
    if (-not $NoRestart) { Start-InstalledPet $InstallRoot $resumeWatcher }
    $petStopped = $false
    if ($NonInteractive) { Write-Output "PASS: updated in place to v$TargetVersion" } else { Show-Info "更新完成，当前版本为 v$TargetVersion。" }
} catch {
    if ($petStopped -and -not $NoRestart -and -not $preserveTemporary) {
        try { Start-InstalledPet $InstallRoot $resumeWatcher } catch {}
    }
    if ($NonInteractive) { throw }
    [Windows.Forms.MessageBox]::Show($_.Exception.Message,'燕小北更新失败',[Windows.Forms.MessageBoxButtons]::OK,[Windows.Forms.MessageBoxIcon]::Error) | Out-Null
} finally {
    if ($updateMutex) {
        if ($ownsUpdateMutex) { $updateMutex.ReleaseMutex() }
        $updateMutex.Dispose()
    }
    Set-Location -LiteralPath $originalLocation.Path
    [Environment]::CurrentDirectory = $originalDirectory
    if (-not $preserveTemporary -and (Test-Path -LiteralPath $temporary)) { Remove-Item -LiteralPath $temporary -Recurse -Force -ErrorAction SilentlyContinue }
    if ($PSCommandPath -like ([IO.Path]::GetTempPath() + 'YanXiaoBei-Updater-*')) { Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue }
}
