$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root 'windows-companion'
. (Join-Path $source 'Runtime.ps1')
$node = Get-CompanionNode
$output = Join-Path $root '.test-output'
$fixture = Join-Path $output ('诊断 (local) ' + [Guid]::NewGuid().ToString('N'))
$app = Join-Path $fixture 'windows-companion'
$state = Join-Path $fixture 'bridge-state.json'
$checker = Join-Path $app 'update-check.js'
$version = Join-Path $fixture 'VERSION.txt'
$oldData = $env:YANXIAOBEI_DATA_DIR
$oldNode = $env:NODE_EXE
$oldTemp = $env:TEMP
$oldTmp = $env:TMP
$window = $null
function Assert($condition, [string]$message) { if (-not $condition) { throw $message } }

try {
    $null = [IO.Directory]::CreateDirectory($app)
    $env:YANXIAOBEI_DATA_DIR = $env:TEMP = $env:TMP = $fixture
    $env:NODE_EXE = $node
    foreach ($name in 'Runtime.ps1','Diagnostics.ps1') {
        Copy-Item -LiteralPath (Join-Path $source $name) -Destination $app
    }
    foreach ($name in 'Updater.ps1','Get-ReleaseJson.ps1','CodexQuotaPet.ps1') {
        [IO.File]::WriteAllText((Join-Path $app $name), '')
    }
    [IO.File]::WriteAllText((Join-Path $app 'CodexDesktop.ps1'), 'function Get-CodexDesktopProcesses([switch]$IncludeHidden) { Write-Error "PRIVATE" -ErrorAction SilentlyContinue; if ($IncludeHidden) { "PRIVATE" } }')
    [IO.File]::WriteAllText($version, '1.2.3')
    # No real network, bridge, accounts, clipboard or visible windows in this test.
    [IO.File]::WriteAllText($checker, 'setTimeout(() => console.log(JSON.stringify({status:"update",latest:"PRIVATE",summary:"PRIVATE"})), 700)')
    . (Join-Path $app 'Diagnostics.ps1')
    $now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    $sensitive = 'PRIVATE C:\Users\PRIVATE\app PRIVATE@example.invalid'
    $data = @{
        pet = @{ fetchedAt = $now; bridgeConnected = $true; tasks = @(@{id=$sensitive; title=$sensitive})
            sources = @{ appServer = $true; session = $true; desktopLog = $true } }
        diagnostics = @{ sources = @{ desktopLog = @{ available=$false; error=$sensitive } }
            codexExecutable=$sensitive; profileRoots=@($sensitive); currentLogPath=$sensitive }
        quota = @{ fetchedAt = $now; secondary = @{ usedPercent = 0 }; planLabel = $sensitive }
        error = @{scope='unknown'; message=$sensitive}
    }
    $json = ConvertTo-Json $data -Depth 8
    [IO.File]::WriteAllText($state, $json)
    $window = New-DiagnosticWindow
    Assert ($window.FindName('Dismiss').IsCancel) 'Cannot dismiss diagnostics'
    $window.Tag = [pscustomobject]@{
        Timer=[Windows.Threading.DispatcherTimer]::new(); Worker=$null; Pending=$null; Queue=$null
    }
    foreach ($round in 1,2) {
        Start-DiagnosticScan $window
        Assert ($window.Tag.Worker -and -not $window.FindName('Repeat').IsEnabled -and -not $window.FindName('Copy').IsEnabled) 'Probe did not start or duplicate scans are possible'
        $clock = [Diagnostics.Stopwatch]::StartNew()
        $rows = $window.FindName('Rows').Items
        $sawLocal = $false
        while ($window.Tag.Worker -and $clock.ElapsedMilliseconds -lt 20000) {
            Update-DiagnosticScan $window
            if ($rows.Count -eq 7) { $sawLocal = $true }
            Start-Sleep -Milliseconds 40
        }
        Assert ($rows.Count -eq 8 -and $window.FindName('Repeat').IsEnabled -and $window.FindName('Copy').IsEnabled) 'Report is incomplete or refresh is blocked'
        $report = Get-DiagnosticReport $window.FindName('Rows').Items
        Assert ($report -notmatch 'PRIVATE|@|C:\\|1\.2\.3\.4|[\\/]' -and $report.Split([char]10).Count -eq 8) 'Report disclosed private input or extra rows'
        Assert ($report -match 'Node.js  v[0-9]+\.' -and $report -match '正在运行' -and $report -match '更新组件可用') 'Runtime or update probe failed'
        if ($round -eq 1) {
            Assert $sawLocal 'GitHub blocked the local results'
            $template = $window.FindName('Rows').ItemTemplate.LoadContent()
            $template.DataContext = $rows[0]
            $window.Dispatcher.Invoke([Action]{}, [Windows.Threading.DispatcherPriority]::Background)
            Assert ($template.Children[0].Text -eq '燕小北版本' -and $template.Children[1].Text -match 'v1.2.3') 'WPF failed to bind worker result'
            Assert ($report -match 'Windows · v1.2.3' -and $report -match '可用来源 · 服务、会话' -and $report -notmatch '日志' -and $report -match '已收到近期额度' -and $report -match '可以读取项目发布列表') 'Healthy bridge, weekly-only quota or release status misreported'
            Assert ([IO.File]::ReadAllText($state) -ceq $json) 'Diagnostics changed bridge data'
            [IO.File]::WriteAllText($state, '{PRIVATE')
            [IO.File]::WriteAllText($checker, 'console.log(JSON.stringify({status:"error",message:"PRIVATE"}))')
        } else {
            Assert ($report -match '状态文件读取失败' -and $report -match '无法读取发布列表' -and $report -notmatch '已收到近期额度|可以读取项目发布列表') 'Retry reused old results or silently accepted bad input'
        }
    }
    Assert (-not (Get-ChildItem -LiteralPath $fixture -Filter '.yanxiaobei-*.tmp' -Recurse -Force)) 'Write probe leaked a file'
    foreach ($age in -6,16) {
        $data.pet.fetchedAt = $now - $age
        $report = Get-DiagnosticReport (Get-BridgeDiagnostics $data $now)
        Assert ($report -match '心跳已过期' -and $report -notmatch '可用来源|已收到近期额度') 'Expired activity accepted'
    }
    $data.pet.fetchedAt = $now - 15
    $data.pet.bridgeConnected = $false
    $data.quota.fetchedAt = $now - 151
    $data.pet.sources = @{}
    $report = Get-DiagnosticReport (Get-BridgeDiagnostics $data $now)
    Assert ($report -match '服务未连接' -and $report -match '尚未检测到信号' -and $report -match '数据已过期') 'Disconnected bridge or stale quota not flagged'
    $data.error.scope = 'quota'
    $report = Get-DiagnosticReport (Get-BridgeDiagnostics $data $now)
    Assert ($report -match '确认 Codex 已登录' -and $report -notmatch 'PRIVATE') 'Quota error was exposed or misclassified'
    $data.pet.threadsError = $true
    $report = Get-DiagnosticReport (Get-BridgeDiagnostics $data $now)
    Assert ($report -match '确认 Codex 已登录' -and $report -match '未能返回会话列表') 'Thread diagnostic lost during quota failure'
    $data.pet.threadsError = $null
    $data.error.scope = 'activity'
    $report = Get-DiagnosticReport (Get-BridgeDiagnostics $data $now)
    Assert ($report -match '活动记录读取失败' -and $report -notmatch 'PRIVATE') 'Activity error was exposed or misclassified'
    $data.error.scope = 'threads'
    $data.quota.secondary.usedPercent = 'PRIVATE'
    $report = Get-DiagnosticReport (Get-BridgeDiagnostics $data $now)
    Assert ($report -match '未能返回会话列表' -and $report -match '尚未收到额度' -and $report -notmatch 'PRIVATE') 'Thread or malformed quota errors missed'
    [IO.File]::WriteAllText($version, '1.2.3.4 PRIVATE')
    $report = Get-DiagnosticReport (Invoke-CompanionDiagnostics)
    Assert ($report -match '无法读取版本号' -and $report -match 'GitHub  未检测' -and $report -notmatch 'PRIVATE') 'Untrusted version was copied or checked online'
    Assert ((Get-UpdateDiagnostics $fixture).Message -match '更新文件缺失') 'Missing components passed update check'
    $timedOut = $false
    try { $null = Invoke-DiagnosticNode $node '-e "setTimeout(()=>{},5000)"' 150 } catch [TimeoutException] { $timedOut = $true }
    Assert $timedOut 'Hung Node process was not stopped'
    [IO.File]::WriteAllText((Join-Path $fixture 'ui-settings.json'),'{"language":"en"}')
    . (Join-Path $app 'Diagnostics.ps1')
    $english = New-DiagnosticWindow
    try {
        Assert ($english.Title -eq 'YanXiaoBei · Diagnostics' -and $english.FindName('Copy').Content -eq 'Copy report') 'English diagnostics window not loaded'
        $englishRows = @(Invoke-CompanionDiagnostics)
        $report = Get-DiagnosticReport $englishRows
        Assert ($englishRows.Count -eq 8 -and $report -match 'Task signals' -and $report -notmatch 'PRIVATE|[\u4e00-\u9fff]') 'English report leaked private data or contained untranslated text'
    } finally { $english.Close() }
    Set-CompanionLanguage 'zh-CN'
    function Invoke-DiagnosticNode { throw [TimeoutException]::new('PRIVATE') }
    Assert ((Get-ReleaseDiagnostics $node $checker).Message -match '连接超时') 'GitHub deadline reported as success'
    'PASS: isolated async diagnostics, repeat scan, write probes, privacy, stale and missing signals, weekly quota, GitHub errors and hard timeout'
} finally {
    if ($window) {
        $window.Tag.Timer.Stop()
        if ($window.Tag.Worker) { $window.Tag.Worker.Dispose() }
        $window.Close()
    }
    $env:YANXIAOBEI_DATA_DIR = $oldData
    $env:NODE_EXE = $oldNode
    $env:TEMP = $oldTemp
    $env:TMP = $oldTmp
    if ([IO.Directory]::Exists($fixture)) {
        $resolved = (Resolve-Path -LiteralPath $fixture).ProviderPath
        if ((Split-Path -Parent $resolved) -eq (Resolve-Path -LiteralPath $output).ProviderPath -and $resolved -eq $fixture) {
            Remove-Item -LiteralPath $resolved -Recurse -Force
        }
    }
}
