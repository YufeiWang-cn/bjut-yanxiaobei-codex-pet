param([Collections.Concurrent.ConcurrentQueue[object]]$ReportQueue)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Runtime.ps1')
. (Join-Path $PSScriptRoot 'CodexDesktop.ps1')
Set-CompanionLanguage (Get-CompanionLanguage)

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
        New-DiagnosticRow $script:petText.Service $script:petText.ReadError -Warning
    } elseif ($null -eq $pet) {
        New-DiagnosticRow $script:petText.Service $script:petText.FirstHeartbeat -Warning
    } elseif (-not $fresh) {
        New-DiagnosticRow $script:petText.Service $script:petText.OldHeartbeat -Warning
    } elseif ($snapshot.error.scope -eq 'bridge' -or $pet.bridgeConnected -isnot [bool] -or -not $pet.bridgeConnected) {
        New-DiagnosticRow $script:petText.Service $script:petText.NoService -Warning
    } else {
        New-DiagnosticRow $script:petText.Service $script:petText.Connected
    }
    if (-not $fresh) {
        New-DiagnosticRow $script:petText.Signals $script:petText.Retry -Warning
        New-DiagnosticRow $script:petText.Quota $script:petText.Retry -Warning
        return
    }

    $labels = [ordered]@{ appServer = $script:petText.Server; session = $script:petText.Session; desktopLog = $script:petText.Logs }
    $signals = foreach ($key in $labels.Keys) {
        $available = $snapshot.diagnostics.sources.$key.available
        if ($null -eq $available) { $available = $pet.sources.$key }
        if ($available -is [bool] -and $available) { $labels[$key] }
    }
    if ($snapshot.error.scope -eq 'activity') {
        New-DiagnosticRow $script:petText.Signals $script:petText.SignalFailure -Warning
    } elseif ($snapshot.error.scope -eq 'threads' -or $pet.threadsError -eq $true) {
        New-DiagnosticRow $script:petText.Signals $script:petText.TaskFailure -Warning
    } elseif (-not $signals) {
        New-DiagnosticRow $script:petText.Signals $script:petText.NoSignals -Warning
    } else {
        New-DiagnosticRow $script:petText.Signals ($script:petText.Sources + ($signals -join $script:petText.Separator))
    }

    $quota = $snapshot.quota
    $hasQuota = $false
    foreach ($percent in $quota.primary.usedPercent, $quota.secondary.usedPercent) {
        if (($percent -is [int] -or $percent -is [long] -or $percent -is [double]) -and
            $percent -ge 0 -and $percent -le 100) { $hasQuota = $true }
    }
    if ($snapshot.error.scope -eq 'quota') {
        New-DiagnosticRow $script:petText.Quota $script:petText.QuotaFailure -Warning
    } elseif (-not $hasQuota) {
        New-DiagnosticRow $script:petText.Quota $script:petText.NoQuota -Warning
    } elseif (-not (Test-DiagnosticAge $quota.fetchedAt $now 150)) {
        New-DiagnosticRow $script:petText.Quota $script:petText.QuotaStale -Warning
    } else {
        New-DiagnosticRow $script:petText.Quota ($script:petText.QuotaOk -f [math]::Max([long]0, $now - [long]$quota.fetchedAt))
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
            return New-DiagnosticRow $script:petText.Updater $script:petText.FilesMissing -Warning
        }
    }
    try {
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [Security.Cryptography.SHA256]::Create().Dispose()
    } catch {
        return New-DiagnosticRow $script:petText.Updater $script:petText.Framework -Warning
    }
    try {
        Test-DiagnosticWrite ([IO.Path]::GetTempPath())
    } catch {
        return New-DiagnosticRow $script:petText.Updater $script:petText.Temp -Warning
    }
    try {
        Test-DiagnosticWrite (Split-Path -Parent $app)
        Test-DiagnosticWrite $app
    } catch {
        return New-DiagnosticRow $script:petText.Updater $script:petText.Extract -Warning
    }
    New-DiagnosticRow $script:petText.Updater $script:petText.UpdateOk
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
            return New-DiagnosticRow 'GitHub' $script:petText.Released
        }
        if ($result.message -like '*限制了更新查询*') {
            return New-DiagnosticRow 'GitHub' $script:petText.Limited -Warning
        }
        if ($result.message -like '*超时*') { throw [TimeoutException]::new() }
    } catch [TimeoutException] {
        return New-DiagnosticRow 'GitHub' $script:petText.Timeout -Warning
    } catch {}
    New-DiagnosticRow 'GitHub' $script:petText.GitHubError -Warning
}

function Invoke-CompanionDiagnostics {
    $versionPath = Join-Path (Split-Path -Parent $PSScriptRoot) 'VERSION.txt'
    $checker = Join-Path $PSScriptRoot 'update-check.js'
    try {
        $version = [IO.File]::ReadAllText($versionPath).Trim()
        if ($version -cnotmatch '\A[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}\z') { throw 'Invalid version' }
        New-DiagnosticRow $script:petText.Version "Windows · v$version"
    } catch {
        $version = $null
        New-DiagnosticRow $script:petText.Version $script:petText.NoVersion -Warning
    }
    try {
        $node = Get-CompanionNode
        $nodeVersion = Invoke-DiagnosticNode $node '--version' 3000
        if ($nodeVersion -cnotmatch '\Av([0-9]{1,4})\.[0-9]{1,4}\.[0-9]{1,4}\z') { throw 'Invalid version' }
        if ([int]$Matches[1] -lt 22) {
            $node = $null
            New-DiagnosticRow 'Node.js' ($script:petText.UpgradeNode -f $nodeVersion) -Warning
        } else {
            New-DiagnosticRow 'Node.js' $nodeVersion
        }
    } catch {
        $node = $null
        New-DiagnosticRow 'Node.js' $script:petText.InstallNode -Warning
    }
    try {
        if (@(Get-CodexDesktopProcesses -IncludeHidden).Count) {
            New-DiagnosticRow $script:petText.Desktop $script:petText.RunningApp
        } else {
            New-DiagnosticRow $script:petText.Desktop $script:petText.Stopped -Warning
        }
    } catch {
        New-DiagnosticRow $script:petText.Desktop $script:petText.Access -Warning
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
        New-DiagnosticRow 'GitHub' $script:petText.Skipped -Warning
    }
}

function Get-DiagnosticReport($rows) {
    $lines = foreach ($row in $rows) { $row.Name + '  ' + $row.Message }
    return $lines -join [Environment]::NewLine
}

function New-DiagnosticWindow {
    Add-Type -AssemblyName PresentationFramework,PresentationCore,WindowsBase
    $dialog = [Windows.Markup.XamlReader]::Parse(@'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        Width="600" Height="553" MinWidth="420" MinHeight="330"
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
      <TextBlock Name="Heading" FontWeight="SemiBold" FontSize="19"/>
      <TextBlock Margin="0,6,0,16" Foreground="#BBC9D8" TextWrapping="Wrap"
                 Name="Caption"/>
    </StackPanel>
    <StackPanel DockPanel.Dock="Bottom">
      <TextBlock Name="Status" Margin="0,14" Foreground="#BBC9D8" TextWrapping="Wrap"/>
      <StackPanel Orientation="Horizontal" HorizontalAlignment="Right">
        <Button Name="Repeat"/>
        <Button Name="Copy" Background="#275C67" Foreground="#B4F7EA"/>
        <Button Name="Dismiss" IsCancel="True"/>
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
    $dialog.Title = $script:petText.DiagTitle
    $dialog.FindName('Heading').Text = $script:petText.DiagHeading
    $dialog.FindName('Caption').Text = $script:petText.DiagCaption
    foreach ($name in 'Repeat','Copy','Dismiss') { $dialog.FindName($name).Content = $script:petText[$name] }
    return $dialog
}

# Run even the local probes off the dispatcher. Stream rows as they are ready
# so the network deadline never holds up the seven local results.
function Start-DiagnosticScan($window) {
    $window.FindName('Repeat').IsEnabled = $false
    $window.FindName('Copy').IsEnabled = $false
    $window.FindName('Rows').Items.Clear()
    $window.FindName('Status').Text = $script:petText.Scanning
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
        $window.FindName('Status').Text = $script:petText.ScanFailure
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
        $window.FindName('Status').Text = $script:petText.ScanComplete
        $window.FindName('Copy').IsEnabled = $true
    } catch {
        $window.FindName('Status').Text = $script:petText.Incomplete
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
        $window.FindName('Status').Text = $script:petText.Copied
    } catch {
        $window.FindName('Status').Text = $script:petText.ClipboardBusy
    }
})
$window.FindName('Dismiss').add_Click({ $window.Close() })
$window.add_Closed({
    $timer.Stop()
    if ($window.Tag.Worker) { $null = $window.Tag.Worker.BeginStop($null, $null) }
})
$null = $window.ShowDialog()
