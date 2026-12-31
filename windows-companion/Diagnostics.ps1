param([Collections.Concurrent.ConcurrentQueue[object]]$ReportQueue)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Runtime.ps1')
. (Join-Path $PSScriptRoot 'CodexDesktop.ps1')

# Only fixed labels, advice and validated software versions may reach either
# the window or the clipboard. Never serialize a snapshot or exception.
function New-DiagnosticRow([string]$name, [string]$message, [switch]$Warning) {
    [pscustomobject]@{
        Name = $name
        Message = $message
        Color = if ($Warning) { '#FFCF79' } else { '#82E4D2' }
    }
}

function Test-DiagnosticAge($timestamp, [long]$now, [int]$limit) {
    if ($timestamp -isnot [int] -and $timestamp -isnot [long]) { return $false }
    return $timestamp -ge ($now - $limit) -and $timestamp -le ($now + 5)
}

function Get-BridgeDiagnostics($snapshot, [long]$now, [switch]$Unreadable) {
    $pet = $snapshot.pet
    $fresh = Test-DiagnosticAge $pet.fetchedAt $now 15
    if ($Unreadable) {
        New-DiagnosticRow '数据桥' '状态文件读取失败。请重新检测，仍失败时重启桌宠。' -Warning
    } elseif ($null -eq $pet) {
        New-DiagnosticRow '数据桥' '等待首次心跳。请先启动桌宠，稍后再检测。' -Warning
    } elseif (-not $fresh) {
        New-DiagnosticRow '数据桥' '心跳已过期或时间异常。请检查系统时间并重启桌宠。' -Warning
    } elseif ($snapshot.error.scope -eq 'bridge' -or $pet.bridgeConnected -isnot [bool] -or -not $pet.bridgeConnected) {
        New-DiagnosticRow '数据桥' '心跳正常，Codex 服务未连接。请打开 Codex 或选择“重新连接数据服务”。' -Warning
    } else {
        New-DiagnosticRow '数据桥' '心跳正常，已连接 Codex 服务。'
    }
    if (-not $fresh) {
        New-DiagnosticRow '任务信号' '等待数据桥恢复后重新检测。' -Warning
        New-DiagnosticRow '额度数据' '等待数据桥恢复后重新检测。' -Warning
        return
    }

    $labels = [ordered]@{ appServer = '服务'; session = '会话'; desktopLog = '日志' }
    $signals = foreach ($key in $labels.Keys) {
        $available = $snapshot.diagnostics.sources.$key.available
        if ($null -eq $available) { $available = $pet.sources.$key }
        if ($available -is [bool] -and $available) { $labels[$key] }
    }
    if ($snapshot.error.scope -eq 'activity') {
        New-DiagnosticRow '任务信号' '活动记录读取失败。请检查当前用户对 Codex 数据的读取权限。' -Warning
    } elseif ($snapshot.error.scope -eq 'threads' -or $pet.threadsError -eq $true) {
        New-DiagnosticRow '任务信号' '服务未能返回会话列表。请在 Codex 中打开任务后重新检测。' -Warning
    } elseif (-not $signals) {
        New-DiagnosticRow '任务信号' '尚未检测到信号。请在 Codex 中发起任务后重新检测。' -Warning
    } else {
        New-DiagnosticRow '任务信号' ('可用来源 · ' + ($signals -join '、'))
    }

    $quota = $snapshot.quota
    $hasQuota = $false
    foreach ($percent in $quota.primary.usedPercent, $quota.secondary.usedPercent) {
        if (($percent -is [int] -or $percent -is [long] -or $percent -is [double]) -and
            $percent -ge 0 -and $percent -le 100) { $hasQuota = $true }
    }
    if ($snapshot.error.scope -eq 'quota') {
        New-DiagnosticRow '额度数据' '读取失败。请确认 Codex 已登录，再刷新额度。' -Warning
    } elseif (-not $hasQuota) {
        New-DiagnosticRow '额度数据' '尚未收到额度。请确认 Codex 已登录，再刷新额度。' -Warning
    } elseif (-not (Test-DiagnosticAge $quota.fetchedAt $now 150)) {
        New-DiagnosticRow '额度数据' '数据已过期。请在桌宠菜单中刷新额度。' -Warning
    } else {
        New-DiagnosticRow '额度数据' ('已收到近期额度数据，距今 {0} 秒。' -f [math]::Max([long]0, $now - [long]$quota.fetchedAt))
    }
}

function Test-DiagnosticWrite([string]$folder) {
    $probe = Join-Path $folder ('.yanxiaobei-' + [Guid]::NewGuid().ToString('N') + '.tmp')
    $file = [IO.FileStream]::new($probe, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write,
        [IO.FileShare]::None, 4096, [IO.FileOptions]::DeleteOnClose)
    $file.Dispose()
}

function Get-UpdateDiagnostics([string]$app) {
    foreach ($name in 'Updater.ps1','CodexQuotaPet.ps1','Get-ReleaseJson.ps1','update-check.js') {
        if (-not [IO.File]::Exists((Join-Path $app $name))) {
            return New-DiagnosticRow '更新环境' '更新文件缺失。请重新下载并完整解压 Windows 包。' -Warning
        }
    }
    try {
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [Security.Cryptography.SHA256]::Create().Dispose()
    } catch {
        return New-DiagnosticRow '更新环境' '解压或校验组件不可用。请检查 Windows 的 .NET Framework。' -Warning
    }
    try {
        Test-DiagnosticWrite ([IO.Path]::GetTempPath())
    } catch {
        return New-DiagnosticRow '更新环境' '临时目录不可写。请检查临时目录权限和磁盘空间。' -Warning
    }
    try {
        Test-DiagnosticWrite (Split-Path -Parent $app)
        Test-DiagnosticWrite $app
    } catch {
        return New-DiagnosticRow '更新环境' '安装目录不可写。请将完整安装包解压到个人可写目录。' -Warning
    }
    New-DiagnosticRow '更新环境' '更新组件可用，安装目录和临时目录可写。'
}

function Invoke-DiagnosticNode([string]$node, [string]$arguments, [int]$timeoutMs) {
    $info = [Diagnostics.ProcessStartInfo]::new($node, $arguments)
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $process = [Diagnostics.Process]::Start($info)
    try {
        $output = $process.StandardOutput.ReadToEndAsync()
        $null = $process.StandardError.ReadToEndAsync()
        if (-not $process.WaitForExit($timeoutMs)) {
            $process.Kill()
            throw [TimeoutException]::new()
        }
        if ($process.ExitCode -ne 0 -or -not $output.Wait(500)) { throw 'Probe failed' }
        return $output.Result.Trim()
    } finally { $process.Dispose() }
}

function Get-ReleaseDiagnostics($node, [string]$checker) {
    try {
        $json = Invoke-DiagnosticNode $node ('"' + $checker + '"') 10000
        $result = ConvertFrom-Json -InputObject $json
        if ($result.status -is [string] -and $result.status -in 'update','current','ahead','no-release') {
            return New-DiagnosticRow 'GitHub' '可以读取项目发布列表。'
        }
        if ($result.message -like '*限制了更新查询*') {
            return New-DiagnosticRow 'GitHub' '查询频率受限。请稍后重试。' -Warning
        }
        if ($result.message -like '*超时*') { throw [TimeoutException]::new() }
    } catch [TimeoutException] {
        return New-DiagnosticRow 'GitHub' '连接超时。请检查网络和系统代理。' -Warning
    } catch {}
    New-DiagnosticRow 'GitHub' '无法读取发布列表。请检查网络和系统代理后重试。' -Warning
}

function Invoke-CompanionDiagnostics {
    $versionPath = Join-Path (Split-Path -Parent $PSScriptRoot) 'VERSION.txt'
    $checker = Join-Path $PSScriptRoot 'update-check.js'
    try {
        $version = [IO.File]::ReadAllText($versionPath).Trim()
        if ($version -cnotmatch '\A[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}\z') { throw 'Invalid version' }
        New-DiagnosticRow '燕小北版本' "Windows · v$version"
    } catch {
        $version = $null
        New-DiagnosticRow '燕小北版本' '无法读取版本号。请完整解压安装包。' -Warning
    }
    try {
        $node = Get-CompanionNode
        $nodeVersion = Invoke-DiagnosticNode $node '--version' 3000
        if ($nodeVersion -cnotmatch '\Av([0-9]{1,4})\.[0-9]{1,4}\.[0-9]{1,4}\z') { throw 'Invalid version' }
        if ([int]$Matches[1] -lt 22) {
            $node = $null
            New-DiagnosticRow 'Node.js' "$nodeVersion，请升级到 Node.js 22 或更高版本。" -Warning
        } else {
            New-DiagnosticRow 'Node.js' $nodeVersion
        }
    } catch {
        $node = $null
        New-DiagnosticRow 'Node.js' '无法运行。请安装 Node.js 22 或更高版本并添加到 PATH。' -Warning
    }
    try {
        if (@(Get-CodexDesktopProcesses -IncludeHidden).Count) {
            New-DiagnosticRow 'Codex 桌面端' '正在运行。'
        } else {
            New-DiagnosticRow 'Codex 桌面端' '未检测到。请在当前 Windows 用户下启动 Codex。' -Warning
        }
    } catch {
        New-DiagnosticRow 'Codex 桌面端' '无法检查进程。请确认桌宠和 Codex 使用相同权限。' -Warning
    }
    $snapshot = $null
    $unreadable = $false
    try {
        $path = Join-Path (Get-CompanionDataRoot) 'bridge-state.json'
        if ([IO.File]::Exists($path)) {
            $snapshot = ConvertFrom-Json -InputObject ([IO.File]::ReadAllText($path))
        }
    } catch { $unreadable = $true }
    Get-BridgeDiagnostics $snapshot ([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) -Unreadable:$unreadable
    Get-UpdateDiagnostics $PSScriptRoot
    if ($node -and $version -and [IO.File]::Exists($checker)) {
        Get-ReleaseDiagnostics $node $checker
    } else {
        New-DiagnosticRow 'GitHub' '未检测。请先修复 Node.js 或安装文件。' -Warning
    }
}

function Get-DiagnosticReport($rows) {
    $lines = foreach ($row in $rows) { $row.Name + '  ' + $row.Message }
    return $lines -join [Environment]::NewLine
}

function New-DiagnosticWindow {
    Add-Type -AssemblyName PresentationFramework,PresentationCore,WindowsBase
    [Windows.Markup.XamlReader]::Parse(@'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        Title="燕小北 · 运行诊断" Width="600" Height="553" MinWidth="420" MinHeight="330"
        WindowStartupLocation="CenterScreen" Background="#142435" Foreground="#F7F9FC"
        FontFamily="Microsoft YaHei UI" FontSize="13" UseLayoutRounding="True">
  <Window.Resources>
    <Style TargetType="Button">
      <Setter Property="Padding" Value="14,8"/>
      <Setter Property="Margin" Value="8,0,0,0"/>
      <Setter Property="Foreground" Value="#F7F9FC"/>
      <Setter Property="Background" Value="#324557"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border CornerRadius="7" Background="{TemplateBinding Background}" Padding="{TemplateBinding Padding}">
              <ContentPresenter HorizontalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True"><Setter Property="Opacity" Value=".83"/></Trigger>
              <Trigger Property="IsEnabled" Value="False"><Setter Property="Opacity" Value=".46"/></Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
  </Window.Resources>
  <DockPanel Margin="22">
    <StackPanel DockPanel.Dock="Top">
      <TextBlock Text="运行诊断" FontWeight="SemiBold" FontSize="19"/>
      <TextBlock Margin="0,6,0,16" Foreground="#BBC9D8" TextWrapping="Wrap"
                 Text="检测时会查询 GitHub 公开发布列表。诊断结果仅在本机显示，复制后可自行分享。"/>
    </StackPanel>
    <StackPanel DockPanel.Dock="Bottom">
      <TextBlock Name="Status" Margin="0,14" Foreground="#BBC9D8" TextWrapping="Wrap"/>
      <StackPanel Orientation="Horizontal" HorizontalAlignment="Right">
        <Button Name="Repeat" Content="重新检测"/>
        <Button Name="Copy" Content="复制诊断报告" Background="#275C67" Foreground="#B4F7EA"/>
        <Button Name="Dismiss" Content="关闭" IsCancel="True"/>
      </StackPanel>
    </StackPanel>
    <Border Background="#1B3045" CornerRadius="11" Padding="12,4">
      <ScrollViewer VerticalScrollBarVisibility="Auto" HorizontalScrollBarVisibility="Disabled">
        <ItemsControl Name="Rows">
          <ItemsControl.ItemTemplate>
            <DataTemplate>
              <Grid Margin="3,11">
                <Grid.ColumnDefinitions><ColumnDefinition Width="108"/><ColumnDefinition Width="*"/></Grid.ColumnDefinitions>
                <TextBlock Text="{Binding Name}" FontWeight="SemiBold" Foreground="#F7F9FC"/>
                <TextBlock Grid.Column="1" Text="{Binding Message}" TextWrapping="Wrap" Foreground="{Binding Color}"/>
              </Grid>
            </DataTemplate>
          </ItemsControl.ItemTemplate>
        </ItemsControl>
      </ScrollViewer>
    </Border>
  </DockPanel>
</Window>
'@)
}

# Run even the local probes off the dispatcher. Stream rows as they are ready
# so the network deadline never holds up the seven local results.
function Start-DiagnosticScan($window) {
    $window.FindName('Repeat').IsEnabled = $false
    $window.FindName('Copy').IsEnabled = $false
    $window.FindName('Rows').Items.Clear()
    $window.FindName('Status').Text = '正在检测本机环境和 GitHub…'
    $scan = $window.Tag
    $scan.Queue = [Collections.Concurrent.ConcurrentQueue[object]]::new()
    $scan.Worker = [PowerShell]::Create()
    try {
        $null = $scan.Worker.AddCommand($PSCommandPath).AddParameter('ReportQueue', $scan.Queue)
        $scan.Pending = $scan.Worker.BeginInvoke()
        $scan.Timer.Start()
    } catch {
        $scan.Worker.Dispose()
        $scan.Worker = $null
        $window.FindName('Status').Text = '无法启动检测。请重新打开诊断窗口。'
        $window.FindName('Repeat').IsEnabled = $true
    }
}

function Update-DiagnosticScan($window) {
    $scan = $window.Tag
    $done = $scan.Pending.IsCompleted
    $rows = $window.FindName('Rows').Items
    $item = $null
    while ($scan.Queue.TryDequeue([ref]$item)) { $null = $rows.Add($item) }
    if (-not $done) { return }
    $scan.Timer.Stop()
    try {
        $null = $scan.Worker.EndInvoke($scan.Pending)
        if ($rows.Count -ne 8) { throw 'Incomplete report' }
        $window.FindName('Status').Text = '检测完成。报告仅包含上方结果。'
        $window.FindName('Copy').IsEnabled = $true
    } catch {
        $window.FindName('Status').Text = '检测未完成，请重新检测。'
    } finally {
        $scan.Worker.Dispose()
        $scan.Worker = $null
        $window.FindName('Repeat').IsEnabled = $true
    }
}

if ($MyInvocation.InvocationName -eq '.') { return }
if ($null -ne $ReportQueue) {
    Invoke-CompanionDiagnostics | ForEach-Object { $ReportQueue.Enqueue($_) }
    return
}

$window = New-DiagnosticWindow
$timer = [Windows.Threading.DispatcherTimer]::new()
$timer.Interval = [TimeSpan]::FromMilliseconds(150)
$window.Tag = [pscustomobject]@{ Timer = $timer; Worker = $null; Pending = $null; Queue = $null }
$timer.add_Tick({ Update-DiagnosticScan $window })
$window.add_ContentRendered({ Start-DiagnosticScan $window })
$window.FindName('Repeat').add_Click({ Start-DiagnosticScan $window })
$window.FindName('Copy').add_Click({
    try {
        [Windows.Clipboard]::SetText((Get-DiagnosticReport $window.FindName('Rows').Items))
        $window.FindName('Status').Text = '已复制诊断报告。'
    } catch {
        $window.FindName('Status').Text = '剪贴板被占用，请稍后重新复制。'
    }
})
$window.FindName('Dismiss').add_Click({ $window.Close() })
$window.add_Closed({
    $timer.Stop()
    if ($window.Tag.Worker) { $null = $window.Tag.Worker.BeginStop($null, $null) }
})
$null = $window.ShowDialog()
