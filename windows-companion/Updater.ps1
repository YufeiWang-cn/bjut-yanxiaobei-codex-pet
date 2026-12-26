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
    [string]$ChecksumPath,
    [string]$ReadyEvent,
    [switch]$RepairLegacy
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms,System.IO.Compression,System.IO.Compression.FileSystem

function Show-Info([string]$text, [string]$title='燕小北更新程序') {
    if ($NonInteractive) { Write-Output $text; return }
    [Windows.Forms.MessageBox]::Show($text, $title, [Windows.Forms.MessageBoxButtons]::OK, [Windows.Forms.MessageBoxIcon]::Information) | Out-Null
}
function Get-UpdateHash([string]$path) {
    $stream = [IO.File]::OpenRead($path)
    try {
        $sha = [Security.Cryptography.SHA256]::Create()
        try { return [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','') }
        finally { $sha.Dispose() }
    } finally { $stream.Dispose() }
}
# The installer blocks on file and network I/O. Keep its progress window on a
# separate STA thread, with no timer running in the pet outside an update.
function Set-UpdateStage([string]$message) {
    if ($NonInteractive -or $TestExtractOnly) { return }
    $script:progressState.Message = $message
    if ($script:progressUi) { return }
    try {
        $script:progressHost = [runspacefactory]::CreateRunspace()
        $script:progressHost.ApartmentState = 'STA'
        $script:progressHost.Open()
        $script:progressUi = [PowerShell]::Create()
        $script:progressUi.Runspace = $script:progressHost
        $null = $script:progressUi.AddScript({
            param($state)
            $form = [Windows.Forms.Form]::new()
            try {
                $form.Text = '燕小北更新程序'
                $form.StartPosition = 'CenterScreen'
                $form.FormBorderStyle = 'FixedDialog'
                $form.ControlBox = $false
                $form.ClientSize = [Drawing.Size]::new(390,85)
                $label = [Windows.Forms.Label]::new()
                $label.Dock = 'Fill'
                $label.TextAlign = 'MiddleCenter'
                $label.Text = $state.Message
                $bar = [Windows.Forms.ProgressBar]::new()
                $bar.Dock = 'Bottom'
                $bar.Style = 'Marquee'
                $form.Controls.AddRange(@($label,$bar))
                if (-not $state.Done) { $form.Show() }
                while (-not $state.Done -and -not $form.IsDisposed) {
                    if ($label.Text -ne $state.Message) { $label.Text = $state.Message }
                    [Windows.Forms.Application]::DoEvents()
                    [Threading.Thread]::Sleep(100)
                }
            } finally { $form.Dispose() }
        }).AddArgument($script:progressState)
        $script:progressTask = $script:progressUi.BeginInvoke()
    } catch { Close-UpdateProgress }
}
function Close-UpdateProgress {
    $script:progressState.Done = $true
    if ($script:progressUi) {
        # A stalled window must not block rollback or the completion prompt.
        if ($script:progressTask -and -not $script:progressTask.AsyncWaitHandle.WaitOne(2000)) { return }
        try {
            if ($script:progressTask) { $null = $script:progressUi.EndInvoke($script:progressTask) }
        } catch {} finally { $script:progressUi.Dispose(); $script:progressUi = $null; $script:progressTask = $null }
    }
    if ($script:progressHost) { $script:progressHost.Dispose(); $script:progressHost = $null }
}
function Get-TrustedRoot([string]$value) {
    $root = [IO.Path]::GetFullPath($value).TrimEnd('\','/')
    foreach ($dataPath in @($env:CODEX_HOME,$env:YANXIAOBEI_DATA_DIR,(Join-Path $HOME '.codex'),(Join-Path $env:LOCALAPPDATA 'BJUT-YanXiaoBei'))) {
        if (-not $dataPath) { continue }
        $data = [IO.Path]::GetFullPath($dataPath).TrimEnd('\','/') + '\'
        foreach ($managed in @('windows-companion','docs')) {
            $core = (Join-Path $root $managed) + '\'
            if ($data.StartsWith($core,[StringComparison]::OrdinalIgnoreCase) -or
                $core.StartsWith($data,[StringComparison]::OrdinalIgnoreCase)) {
                throw '数据目录与安装文件重叠。为保留个人设置和会话，请将 Windows 包完整解压到独立目录。'
            }
        }
    }
    if ($RepairLegacy) {
        Assert-LegacyInstall $root
        return $root
    }
    if (-not (Test-Path -LiteralPath (Join-Path $root 'VERSION.txt') -PathType Leaf) -or
        -not (Test-Path -LiteralPath (Join-Path $root 'windows-companion\CodexQuotaPet.ps1') -PathType Leaf)) {
        throw '安装目录不是完整的燕小北 Windows 版本。请完整解压后再更新。'
    }
    return $root
}
function Assert-LegacyInstall([string]$root) {
    # A failed 0.2.6/7 directory removal may have erased every file in windows-companion.
    # Identify those releases by BOTH unchanged root launchers, never by folder name alone.
    if (-not $NonInteractive -or -not $PackagePath -or -not $ChecksumPath -or $TargetVersion -ne '0.2.12' -or $ReadyEvent) {
        throw '旧版修复仅支持本项目已核验的 0.2.12 Windows 发布包。'
    }
    $dir = Get-Item -LiteralPath $root -Force
    if (-not $dir.PSIsContainer -or -not $dir.Parent -or $root -in @($HOME,[Environment]::GetFolderPath('Desktop'),(Join-Path $HOME 'Downloads'),[Environment]::GetFolderPath('MyDocuments'),$env:LOCALAPPDATA,$env:APPDATA,$env:SystemRoot)) {
        throw '请选择单独的燕小北 Windows 安装目录。'
    }
    foreach ($path in @($PSScriptRoot,$PackagePath,$ChecksumPath,$env:CODEX_HOME,$env:YANXIAOBEI_DATA_DIR,(Join-Path $HOME '.codex'),(Join-Path $env:LOCALAPPDATA 'BJUT-YanXiaoBei'))) {
        if (-not $path) { continue }
        $other = [IO.Path]::GetFullPath($path).TrimEnd('\','/') + '\'
        if ($other.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase) -or ($root+'\').StartsWith($other,[StringComparison]::OrdinalIgnoreCase)) {
            throw '修复包、数据目录与旧安装目录必须相互独立。'
        }
    }
    for ($parent = $dir; $null -ne $parent; $parent = $parent.Parent) {
        if ($parent.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw '修复目标不能位于链接目录内。' }
    }
    foreach ($name in @('VERSION.txt','Update.vbs','Uninstall.vbs')) {
        $file = Get-Item -LiteralPath (Join-Path $root $name) -Force
        if ($file.PSIsContainer -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $file.Length -gt 8192) { throw "无法验证旧版文件 $name" }
    }
    if ([IO.File]::ReadAllText((Join-Path $root 'VERSION.txt')).Trim() -notin @('0.2.6','0.2.7')) { throw '此修复仅适用于 0.2.6 和 0.2.7。' }
    $known = @{
        'Update.vbs'='2201A1C7A2CE933C9F4CF9CB63E54F1D5F25B12E68A5E3918735CB74FD9651E1'
        'Uninstall.vbs'='DB2CBE5A496E7D14364E57EDED0F7D475A310C71A269874F04B1F7945A0AF277'
    }
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        foreach ($name in $known.Keys) {
            $text = [IO.File]::ReadAllText((Join-Path $root $name)).Replace("`r`n","`n").TrimEnd()
            $hash = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($text))).Replace('-','')
            if ($hash -ne $known[$name]) { throw "旧版入口 $name 与原版不符，已停止修复。" }
        }
    } finally { $sha.Dispose() }
}
function Invoke-UpdateDownload($client, [string]$url, [string]$destination) {
    for ($attempt=1; $attempt -le 3; $attempt++) {
        $response = $null
        $status = 0
        try {
            $response = $client.GetAsync($url).GetAwaiter().GetResult()
            $status = [int]$response.StatusCode
            if ($response.IsSuccessStatusCode) {
                $bytes = $response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
            }
        } catch {
            $status = 0
        } finally { if ($response) { $response.Dispose() } }
        if ($status -eq 200) {
            try { [IO.File]::WriteAllBytes($destination, $bytes) }
            catch { throw '无法写入临时目录。请检查磁盘空间和写入权限。' }
            return
        }
        if ($attempt -eq 3 -or ($status -notin @(0,408,429) -and $status -lt 500)) {
            if ($status -eq 404) { throw 'GitHub 尚未提供这个版本的完整文件，请稍后再检查更新。' }
            if ($status -in @(403,429)) { throw "GitHub 暂时限制了下载（HTTP $status），请稍后再试。" }
            if ($status) { throw "GitHub 下载失败（HTTP $status），请稍后重试或从发布页手动下载。" }
            throw '连接 GitHub 失败或超时。请检查网络与代理设置，或从发布页手动下载。'
        }
        Set-UpdateStage "下载暂时中断，正在重试（$attempt/2）…"
        Start-Sleep -Milliseconds (600 * $attempt)
    }
}
function Set-UpdateProxy($handler, [uri]$url) {
    # Keep this standalone copy consistent with Get-ReleaseJson.ps1.
    foreach ($entry in ([string]$env:NO_PROXY -split ',')) {
        $pattern = $entry.Trim().ToLowerInvariant()
        if ($pattern -eq '*' -or $pattern -eq $url.Host -or
            ($pattern.StartsWith('.') -and $url.Host.EndsWith($pattern))) {
            $handler.UseProxy = $false
            return
        }
    }
    $candidate = if ($env:HTTPS_PROXY) { $env:HTTPS_PROXY } else { $env:ALL_PROXY }
    if ($candidate) {
        if ($candidate -notmatch '^[a-z0-9]+://') { $candidate = 'http://' + $candidate }
        try {
            $uri = [Uri]$candidate
            if (-not $uri.IsAbsoluteUri -or $uri.Scheme -notin @('http','https')) { throw 'proxy' }
            $handler.Proxy = [Net.WebProxy]::new($uri)
        } catch { throw '下载代理地址不可用。请检查 HTTPS_PROXY 或使用 Windows 系统代理。' }
    } else {
        $handler.Proxy = [Net.WebRequest]::GetSystemWebProxy()
        $handler.Proxy.Credentials = [Net.CredentialCache]::DefaultCredentials
    }
}
function Receive-File([string]$url, [string]$destination, [int]$seconds=30) {
    if ($url -notmatch '^https://github\.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v\d+\.\d+\.\d+/(?:bjut-yanxiaobei-windows\.zip|SHA256SUMS\.txt)$') {
        throw '下载地址未通过安全检查。'
    }
    Add-Type -AssemblyName System.Net.Http
    $handler = [Net.Http.HttpClientHandler]::new()
    $client = $null
    try {
        Set-UpdateProxy $handler $url
        $client = [Net.Http.HttpClient]::new($handler)
        $client.Timeout = [TimeSpan]::FromSeconds($seconds)
        $client.MaxResponseContentBufferSize = if ($url.EndsWith('.zip')) { 128MB } else { 1MB }
        $client.DefaultRequestHeaders.UserAgent.ParseAdd('BJUT-YanXiaoBei-Updater/0.2.12')
        Invoke-UpdateDownload $client $url $destination
    } finally { if ($client) { $client.Dispose() } else { $handler.Dispose() } }
}
function Receive-WindowsPackage([string]$url, [string]$destination) {
    try { Receive-File $url $destination }
    catch {
        if ($NonInteractive -or $TestExtractOnly) { throw }
        Close-UpdateProgress
        $reason = $_.Exception.Message
        $prompt = "$reason`n`n已从 GitHub 取得校验文件。要选择已经下载的 v$TargetVersion Windows ZIP 吗？选「否」可继续使用原版本。"
        $choice = [Windows.Forms.MessageBox]::Show($prompt,'燕小北 · 下载中断','YesNo','Question','Button2')
        if ($choice -ne 'Yes') { return $false }
        $picker = [Windows.Forms.OpenFileDialog]::new()
        try {
            $picker.Title = "选择 v$TargetVersion 的 bjut-yanxiaobei-windows.zip"
            $picker.Filter = 'Windows ZIP (*.zip)|*.zip'
            if ($picker.ShowDialog() -ne 'OK') { return $false }
            [IO.File]::Copy($picker.FileName, $destination, $true)
        } finally { $picker.Dispose() }
        $script:progressState = [hashtable]::Synchronized(@{ Done=$false; Message='' })
    }
    return $true
}
function Expand-TrustedArchive([string]$archivePath, [string]$destination, [string]$expectedVersion) {
    $archive = [IO.Compression.ZipFile]::OpenRead($archivePath)
    try {
        $totalSize = 0L
        foreach ($entry in $archive.Entries) {
            $totalSize += $entry.Length
            if ($totalSize -gt 512MB -or $archive.Entries.Count -gt 4096) { throw '更新包超出允许的大小，已停止安装。' }
            $target = [IO.Path]::GetFullPath((Join-Path $destination $entry.FullName))
            if ($entry.FullName -match '(^[\\/]|:|(^|[\\/])\.\.([\\/]|$))' -or
                -not $target.StartsWith(([IO.Path]::GetFullPath($destination).TrimEnd('\') + '\'), [StringComparison]::OrdinalIgnoreCase)) {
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
    $required = @('CodexQuotaPet.ps1','Start.vbs','Launch.ps1','MainWindow.xaml','Runtime.ps1','quota-bridge.js','Update.vbs','Updater.ps1')
    if ([version]$expectedVersion -ge [version]'0.2.12') {
        $required += @('activity-state.js','CodexDesktop.ps1','BridgeSupervisor.ps1','animation-timing.json',
            'Configure-Autostart.ps1','CodexPetWatcher.ps1','Diagnostics.ps1','update-check.js','Get-ReleaseJson.ps1','platform-paths.js')
    }
    foreach ($file in $required) {
        $entryPath = Join-Path $root ('windows-companion\' + $file)
        if (-not (Test-Path -LiteralPath $entryPath -PathType Leaf) -or (Get-Item -LiteralPath $entryPath).Length -eq 0) {
            throw "更新包缺少必要文件 $file，已停止安装。"
        }
    }
    return $root
}
function Get-UpdateProcesses {
    try {
        $session = [Diagnostics.Process]::GetCurrentProcess().SessionId
        Get-CimInstance Win32_Process -Filter "SessionId=$session" -Property ProcessId,ParentProcessId,Name,CommandLine,CreationDate -ErrorAction Stop
    } catch { throw '无法检查当前会话的桌宠进程。请确认 Windows 管理服务可用，或将完整安装包解压到新目录。' }
}
function Stop-UpdateProcess($candidate) {
    $running = Get-Process -Id $candidate.ProcessId -ErrorAction SilentlyContinue
    if (-not $running) { return }
    try {
        # A process that exited between discovery and shutdown may already have
        # had its PID reused. Only act on the same cached process instance.
        if ($running.HasExited) { return }
        if ($candidate.CreationDate -and
            [Math]::Abs(($running.StartTime.ToUniversalTime() - $candidate.CreationDate.ToUniversalTime()).TotalMilliseconds) -gt 1) { return }
        $running.Kill()
        if (-not $running.WaitForExit(5000)) { throw '等待桌宠进程退出超时，请关闭桌宠后重试。' }
    } catch {
        if (-not $running.HasExited) { throw '桌宠进程未能退出。请关闭桌宠后重试，无需关闭 Codex。' }
    } finally { $running.Dispose() }
}
function Get-OwnedPetProcesses($snapshot, [string]$root) {
    $core = [regex]::Escape((Join-Path $root 'windows-companion') + '\')
    $hostPattern = '^\s*(?:"[^"]+"|\S+)\s+'
    $bridgePattern = $hostPattern + '"?' + $core + 'quota-bridge\.js"?(?=\s|$)'
    $scriptPattern = $hostPattern + '(?:-(?:NoProfile|NonInteractive|STA|NoLogo|WindowStyle\s+Hidden|ExecutionPolicy\s+Bypass)\s+)*' +
        '-File\s+"?' + $core + '(?:CodexQuotaPet|Launch|CodexPetWatcher)\.ps1"?(?=\s|$)'
    foreach ($candidate in $snapshot) {
        if ($candidate.ProcessId -eq $PID) { continue }
        if (($candidate.Name -eq 'node.exe' -and $candidate.CommandLine -match $bridgePattern) -or
            ($candidate.Name -match '^(powershell|pwsh)\.exe$' -and $candidate.CommandLine -match $scriptPattern)) { $candidate }
    }
}
function Stop-InstalledPet([string]$root, [int]$parentId, [ref]$restartWatcher) {
    if ($parentId -gt 0) { try { Wait-Process -Id $parentId -Timeout 10 -ErrorAction SilentlyContinue } catch {} }
    $snapshot = @(Get-UpdateProcesses)
    $owned = @(Get-OwnedPetProcesses $snapshot $root)
    $watchers = @($owned | Where-Object { $_.CommandLine -match 'CodexPetWatcher\.ps1|\s-Watch(?:\s|$)' })
    $restartWatcher.Value = $watchers.Count -gt 0
    if ($owned.Count) { $script:petStopped = $true }
    # Stop watchers first, then take a fresh snapshot to include a pet/bridge
    # launched just before watcher shutdown.
    foreach ($process in $watchers) { Stop-UpdateProcess $process }
    if ($watchers.Count) {
        $snapshot = @(Get-UpdateProcesses)
        $owned = @(Get-OwnedPetProcesses $snapshot $root)
    }
    # Only the bridge's descendants belong to its private app-server tree.
    # The UI may have opened an external application: never stop those children.
    $ids = [Collections.Generic.HashSet[int]]::new()
    $bridgeStarts = @{}
    foreach ($process in $owned) { $null = $ids.Add([int]$process.ProcessId) }
    foreach ($process in @($owned | Where-Object { $_.Name -eq 'node.exe' })) { $bridgeStarts[[int]$process.ProcessId] = $process.CreationDate }
    do {
        $added = $false
        foreach ($process in $snapshot) {
            $parentStart = $bridgeStarts[[int]$process.ParentProcessId]
            if ($process.ProcessId -ne $PID -and $parentStart -and $process.CreationDate -ge $parentStart -and
                $ids.Add([int]$process.ProcessId)) {
                $bridgeStarts[[int]$process.ProcessId] = $process.CreationDate
                $added = $true
            }
        }
    } while ($added)
    # Stop launchers/watchers first so none can start a new pet during copying.
    foreach ($process in $snapshot) {
        if ($ids.Contains([int]$process.ProcessId)) { Stop-UpdateProcess $process }
    }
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
        if ($items[0].Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "更新目录不能包含链接：$path" }
        if ($items[0].PSIsContainer -ne ($name -in @('windows-companion','docs'))) { throw "安装文件类型不符：$path" }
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
    if ($RepairLegacy) {
        # A rescue operation only replaces known package paths. Never prune user files.
        foreach ($key in @($oldFiles.Keys)) { if (-not $newFiles.ContainsKey($key)) { $oldFiles.Remove($key) } }
    }
    foreach ($relative in $oldFiles.Keys) {
        $saved = Join-Path $backup $relative
        $null = [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($saved))
        [IO.File]::Copy($oldFiles[$relative], $saved)
    }
    $changed = [Collections.Generic.List[string]]::new()
    try {
        # Commit the version marker last, after replacing files and pruning old files.
        foreach ($relative in @($newFiles.Keys | Where-Object { $_ -ne 'VERSION.txt' } | Sort-Object)) {
            if ($oldFiles.ContainsKey($relative) -and
                (Get-UpdateHash $oldFiles[$relative]) -eq (Get-UpdateHash $newFiles[$relative])) { continue }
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
                        (Get-UpdateHash $target) -eq (Get-UpdateHash $saved)) { continue }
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
function Start-InstalledPet([string]$root, [bool]$watcher, [switch]$VerifyStartup) {
    $starter = Join-Path $root 'windows-companion\Start.vbs'
    if (-not (Test-Path -LiteralPath $starter -PathType Leaf)) { throw '找不到 Start.vbs，无法重新启动桌宠。' }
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
        $ready = $null
        try {
            if ($VerifyStartup -and -not $mode) {
                $name = 'Local\YanXiaoBei-Started-' + [Guid]::NewGuid().ToString('N')
                $ready = [Threading.EventWaitHandle]::new($false, [Threading.EventResetMode]::ManualReset, $name)
                $info.EnvironmentVariables['YANXIAOBEI_START_READY'] = $name
            }
            $process = [Diagnostics.Process]::Start($info)
            $process.Dispose()
            # Start the watcher only after the pet has acquired its instance
            # mutex, otherwise its own launch could win without our event.
            if ($ready) { $confirmed = $ready.WaitOne(20000) }
        } finally { if ($ready) { $ready.Dispose() } }
    }
    if ($VerifyStartup -and -not $confirmed) { throw '20 秒内未收到新版窗口的启动确认。' }
}

$temporary = Join-Path ([IO.Path]::GetTempPath()) ('YanXiaoBei-Update-' + [Guid]::NewGuid().ToString('N'))
$originalLocation = Get-Location
$originalDirectory = [Environment]::CurrentDirectory
$preserveTemporary = $false
$petStopped = $false
$resumeWatcher = $false
$updateMutex = $null
$ownsUpdateMutex = $false
$script:progressState = [hashtable]::Synchronized(@{ Done=$false; Message='' })
$script:progressUi = $null
$script:progressHost = $null
$script:progressTask = $null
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
            $read = $process.StandardOutput.ReadToEndAsync()
            if (-not $process.WaitForExit(15000)) { $process.Kill(); throw '检查更新超时。请检查网络或代理设置后重试。' }
            if (-not $read.Wait(1000)) { throw '无法读取检查结果，请稍后重新检查更新。' }
            $json = $read.GetAwaiter().GetResult()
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
        $installed = [IO.File]::ReadAllText((Join-Path $InstallRoot 'VERSION.txt')).Trim()
        if ($installed -notmatch '^\d+\.\d+\.\d+$' -or [version]$TargetVersion -le [version]$installed) {
            throw '目标版本必须高于已安装版本。请重新检查更新。'
        }
        foreach ($marker in @('.git','macos-companion','codex-native')) {
            if (Test-Path -LiteralPath (Join-Path $InstallRoot $marker)) {
                throw '检测到源码或多平台目录。请通过 Git 更新源码，或将 Windows 发布包解压到独立目录。'
            }
        }
    }
    if ($ReadyEvent -and ($ReadyEvent -cnotmatch '^Local\\YanXiaoBei-Ready-[0-9a-f]{32}$' -or $ParentProcessId -le 0)) { throw '更新交接参数无效。' }
    if (-not $TestExtractOnly -and -not $NonInteractive -and -not $ReadyEvent) {
        $answer=[Windows.Forms.MessageBox]::Show("将燕小北更新到 v$TargetVersion。`n`n程序会保留设置和缓存，在当前目录覆盖核心文件。是否继续？",'燕小北更新程序',[Windows.Forms.MessageBoxButtons]::YesNo,[Windows.Forms.MessageBoxIcon]::Question)
        if ($answer -ne [Windows.Forms.DialogResult]::Yes) { return }
    }
    $null=New-Item -ItemType Directory -Path $temporary -Force
    $zip=Join-Path $temporary 'bjut-yanxiaobei-windows.zip'; $sums=Join-Path $temporary 'SHA256SUMS.txt'
    if ($PackagePath -or $ChecksumPath) {
        if ((-not $TestExtractOnly -and -not $NonInteractive) -or -not $PackagePath -or -not $ChecksumPath) { throw '本地更新包只用于离线修复或隔离验证。' }
        Copy-Item -LiteralPath $PackagePath -Destination $zip
        Copy-Item -LiteralPath $ChecksumPath -Destination $sums
    } else {
        Set-UpdateStage "正在获取 v$TargetVersion 的校验文件…"
        $sumUrl="https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v$TargetVersion/SHA256SUMS.txt"
        Receive-File $sumUrl $sums 12
        Set-UpdateStage "正在下载 v$TargetVersion Windows 更新包…"
        if (-not (Receive-WindowsPackage $DownloadUrl $zip)) { return }
    }
    Set-UpdateStage '正在校验 SHA256、版本和启动文件…'
    $lines = @([IO.File]::ReadAllLines($sums) | Where-Object { $_ -match '\s+bjut-yanxiaobei-windows\.zip$' })
    if ($lines.Count -ne 1 -or $lines[0] -notmatch '^([0-9A-Fa-f]{64})\s+bjut-yanxiaobei-windows\.zip$') {
        throw 'SHA256 校验文件缺失或格式无效。请重新下载同一版本的完整文件。'
    }
    $expectedHash = $Matches[1]
    if ((Get-UpdateHash $zip) -ne $expectedHash) { throw '更新包 SHA256 校验失败，未安装。请重新下载同一版本的 Windows ZIP。' }
    if ($RepairLegacy -and $expectedHash -ne '__LEGACY_WINDOWS_SHA256__') {
        throw '修复包与 0.2.12 Windows 发布包不一致，请重新下载完整修复包。'
    }
    $stage=Join-Path $temporary 'stage'; $null=New-Item -ItemType Directory -Path $stage
    $newRoot=Expand-TrustedArchive $zip $stage $TargetVersion
    if ($TestExtractOnly) { Write-Output 'PASS: update archive validated'; return }
    $null = Get-ManagedUpdateFiles $InstallRoot
    Set-UpdateStage '校验已通过，正在等待旧版桌宠退出…'
    if ($ReadyEvent) {
        # Do not close a healthy pet if process discovery is unavailable.
        $null = Get-UpdateProcesses
        try { $signal = [Threading.EventWaitHandle]::OpenExisting($ReadyEvent) }
        catch [Threading.WaitHandleCannotBeOpenedException] { return }
        try { $null = $signal.Set() } finally { $signal.Dispose() }
    }
    $petStopped = [bool]$ReadyEvent
    Stop-InstalledPet $InstallRoot $ParentProcessId ([ref]$resumeWatcher)
    $petStopped = $true
    Set-UpdateStage '正在备份旧文件并安装新版…'
    $backup = Join-Path $temporary 'backup'
    Install-UpdateFiles $InstallRoot $newRoot $backup
    $petStopped = $false
    if (-not $NoRestart) {
        Set-UpdateStage '正在等待新版桌宠启动…'
        try { Start-InstalledPet $InstallRoot $resumeWatcher -VerifyStartup }
        catch {
            $preserveTemporary = $true
            throw "已安装 v$TargetVersion，但未确认启动。$($_.Exception.Message)`n`n若未看到桌宠，请打开 Codex，再双击 windows-companion\Start.vbs。旧文件备份保留在`n$backup"
        }
    }
    Close-UpdateProgress
    if ($NonInteractive) { Write-Output "PASS: updated in place to v$TargetVersion" } else { Show-Info "更新完成，当前版本为 v$TargetVersion。" }
} catch {
    Close-UpdateProgress
    if ($petStopped -and -not $NoRestart -and -not $preserveTemporary -and -not $RepairLegacy) {
        try { Start-InstalledPet $InstallRoot $resumeWatcher } catch {}
    }
    if ($NonInteractive) { throw }
    [Windows.Forms.MessageBox]::Show($_.Exception.Message,'燕小北更新失败',[Windows.Forms.MessageBoxButtons]::OK,[Windows.Forms.MessageBoxIcon]::Error) | Out-Null
} finally {
    Close-UpdateProgress
    if ($updateMutex) {
        if ($ownsUpdateMutex) { $updateMutex.ReleaseMutex() }
        $updateMutex.Dispose()
    }
    Set-Location -LiteralPath $originalLocation.Path
    [Environment]::CurrentDirectory = $originalDirectory
    if (-not $preserveTemporary -and (Test-Path -LiteralPath $temporary)) { Remove-Item -LiteralPath $temporary -Recurse -Force -ErrorAction SilentlyContinue }
    if ($PSCommandPath -like ([IO.Path]::GetTempPath() + 'YanXiaoBei-Updater-*')) { Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue }
}
