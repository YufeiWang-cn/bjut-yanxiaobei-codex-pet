param([switch]$SmokeTest, [switch]$ExpandedTest)

$ErrorActionPreference = 'Stop'
$script:startupReadyName = $env:YANXIAOBEI_START_READY
$env:YANXIAOBEI_START_READY = $null
Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase
Add-Type -AssemblyName System.Windows.Forms

$createdNew = $false
$mutexName = if ($SmokeTest) { 'Local\YanXiaoBeiCodexPet-Test-' + $PID } else { 'Local\YanXiaoBeiCodexPet-4E8F21B3' }
$singleInstance = [Threading.Mutex]::new($true, $mutexName, [ref]$createdNew)
if (-not $createdNew) { exit 0 }

$appRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $appRoot 'CodexDesktop.ps1')
. (Join-Path $appRoot 'Runtime.ps1')
$dataRoot = Get-CompanionDataRoot
$xamlPath = Join-Path $appRoot 'MainWindow.xaml'
$bridgePath = Join-Path $appRoot 'quota-bridge.js'
$stateFile = Join-Path $dataRoot 'bridge-state.json'
$frameRoot = Join-Path $appRoot 'frames'

[xml]$xaml = Get-Content -Raw -Encoding UTF8 -LiteralPath $xamlPath
$reader = New-Object System.Xml.XmlNodeReader $xaml
$window = [Windows.Markup.XamlReader]::Load($reader)

function Control([string]$name) { $window.FindName($name) }

$fiveHourMeter = Control 'FiveHourMeter'
$proWeeklyNote = Control 'ProWeeklyNote'
$fiveHourValue = Control 'FiveHourValue'
$fiveHourBar = Control 'FiveHourBar'
$fiveHourReset = Control 'FiveHourReset'
$weeklyValue = Control 'WeeklyValue'
$weeklyBar = Control 'WeeklyBar'
$weeklyReset = Control 'WeeklyReset'
$resetCreditValue = Control 'ResetCreditValue'
$statusText = Control 'StatusText'
$stateDot = Control 'StateDot'
$stateLabel = Control 'StateLabel'
$taskSummary = Control 'TaskSummary'
$taskToggleButton = Control 'TaskToggleButton'
$taskTray = Control 'TaskTray'
$taskTrayCount = Control 'TaskTrayCount'
$taskTrayEmpty = Control 'TaskTrayEmpty'
$taskTrayCollapseButton = Control 'TaskTrayCollapseButton'
$taskListPanel = Control 'TaskListPanel'
$petCaption = Control 'PetCaption'
$petImage = Control 'PetImage'
$headerDragArea = Control 'HeaderDragArea'
$refreshButton = Control 'RefreshButton'
$clearReadyButton = Control 'ClearReadyButton'
$closeButton = Control 'CloseButton'
$quotaBubble = Control 'QuotaBubble'
$positionPath = Join-Path $dataRoot 'badge-position.json'
$settingsPath = Join-Path $dataRoot 'ui-settings.json'

$requiredStates = @('idle', 'running-right', 'running-left', 'waving', 'jumping', 'failed', 'waiting', 'running', 'review')
$frameSets = @{}
foreach ($name in $requiredStates) {
    $folder = Join-Path $frameRoot $name
    if (Test-Path -LiteralPath $folder) {
        $frameSets[$name] = @(Get-ChildItem -LiteralPath $folder -Filter '*.png' | Sort-Object Name | ForEach-Object FullName)
    }
}

function Read-AnimationTiming([string]$path, $frames) {
    $petTimingProfile = Get-Content -Raw -Encoding UTF8 -LiteralPath $path | ConvertFrom-Json
    if ($petTimingProfile.schemaVersion -ne 1) { throw 'Unsupported animation timing schema' }
    $durationsByState = @{}
    foreach ($state in $frames.Keys) {
        foreach ($profileName in @('companion', 'native')) {
            $durations = @($petTimingProfile.$profileName.$state)
            if ($durations.Count -ne $frames[$state].Count) { throw "Animation frame/timing mismatch: $profileName/$state" }
            foreach ($duration in $durations) {
                if ($null -eq $duration -or [double]$duration -ne [int]$duration -or [int]$duration -lt 40 -or [int]$duration -gt 5000) {
                    throw "Invalid frame duration: $profileName/$state"
                }
            }
        }
        $durationsByState[$state] = @($petTimingProfile.companion.$state | ForEach-Object { [int]$_ })
    }
    return $durationsByState
}
$frameDurations = Read-AnimationTiming (Join-Path $appRoot 'animation-timing.json') $frameSets

if ($SmokeTest) {
    $missing = @($requiredStates | Where-Object { -not $frameSets.ContainsKey($_) -or $frameSets[$_].Count -eq 0 })
    if ($missing.Count -gt 0) { throw ('缺少动画帧: ' + ($missing -join ', ')) }
    'Yan Xiaobei Codex Pet smoke test passed'
    try { $singleInstance.ReleaseMutex() } catch {}
    $singleInstance.Dispose()
    exit 0
}

$null = New-Item -ItemType Directory -Path $dataRoot -Force
$nodeExecutable = Get-CompanionNode
try {
    & (Join-Path $appRoot 'Configure-Autostart.ps1') -InitializeDefault
} catch {
    $null = [Windows.MessageBox]::Show('燕小北已启动，但自动跟随设置失败：' + $_.Exception.Message, '跟随 Codex 启动')
}
$bitmapCache = @{}
function Get-Bitmap([string]$path) {
    if (-not $bitmapCache.ContainsKey($path)) {
        $bitmap = [Windows.Media.Imaging.BitmapImage]::new()
        $bitmap.BeginInit()
        $bitmap.CacheOption = [Windows.Media.Imaging.BitmapCacheOption]::OnLoad
        $bitmap.UriSource = [Uri]::new($path, [UriKind]::Absolute)
        $bitmap.EndInit()
        $bitmap.Freeze()
        $bitmapCache[$path] = $bitmap
    }
    return $bitmapCache[$path]
}
# Decode every small animation frame once during startup. State transitions then
# only swap frozen in-memory bitmaps and never stall on the first loop.
foreach ($stateName in $requiredStates) {
    if ($frameSets.ContainsKey($stateName)) {
        foreach ($framePath in @($frameSets[$stateName])) { $null = Get-Bitmap $framePath }
    }
}

$script:basePetState = 'idle'
$script:displayPetState = 'idle'
$script:frameIndex = 0
$script:isDragging = $false
$script:dragCapture = $null

$animationTimer = [Windows.Threading.DispatcherTimer]::new()
function Render-PetFrame {
    $files = $frameSets[$script:displayPetState]
    if ($null -eq $files -or $files.Count -eq 0) { return }
    if ($script:frameIndex -ge $files.Count) { $script:frameIndex = 0 }
    $petImage.Source = Get-Bitmap $files[$script:frameIndex]
    $durations = $frameDurations[$script:displayPetState]
    $duration = if ($null -ne $durations -and $script:frameIndex -lt $durations.Count) {
        [int]$durations[$script:frameIndex]
    } else { 220 }
    $animationTimer.Interval = [TimeSpan]::FromMilliseconds($duration)
}
function Set-PetState([string]$name) {
    if (-not $frameSets.ContainsKey($name)) { $name = 'idle' }
    if ($script:displayPetState -eq $name -and $null -ne $petImage.Source) { return }
    $script:displayPetState = $name
    $script:frameIndex = 0
    Render-PetFrame
}
$animationTimer.add_Tick({
    $files = $frameSets[$script:displayPetState]
    if ($null -ne $files -and $files.Count -gt 0) {
        $script:frameIndex = ($script:frameIndex + 1) % $files.Count
        Render-PetFrame
    }
})
Set-PetState 'idle'
$animationTimer.Start()
function Update-AnimationVisibility {
    $paused = (-not $window.IsVisible -or $window.WindowState -eq 'Minimized' -or
        ($script:sessionMonitor -and [YanXiaoBei.WindowActivation]::SessionLocked))
    if ($paused -and $animationTimer.IsEnabled) { $animationTimer.Stop() }
    elseif (-not $paused -and -not $animationTimer.IsEnabled) { $animationTimer.Start() }
}

try {
    if (Test-Path -LiteralPath $positionPath) {
        $savedPosition = Get-Content -Raw -LiteralPath $positionPath | ConvertFrom-Json
        $window.Left = [double]$savedPosition.left
        $window.Top = [double]$savedPosition.top
    } else {
        $workArea = [Windows.SystemParameters]::WorkArea
        $window.Left = $workArea.Right - $window.Width - 18
        $window.Top = $workArea.Bottom - $window.Height - 36
    }
} catch {
    $workArea = [Windows.SystemParameters]::WorkArea
    $window.Left = $workArea.Right - $window.Width - 18
    $window.Top = $workArea.Bottom - $window.Height - 36
}

function Save-Position {
    try {
        @{ left = [math]::Round($window.Left, 1); top = [math]::Round($window.Top, 1) } |
            ConvertTo-Json -Compress | Set-Content -LiteralPath $positionPath -Encoding utf8
    } catch {}
}

function Get-ScreenPointInDip([int]$x, [int]$y) {
    $point = [Windows.Point]::new([double]$x, [double]$y)
    $source = [Windows.PresentationSource]::FromVisual($window)
    if ($null -ne $source -and $null -ne $source.CompositionTarget) {
        return $source.CompositionTarget.TransformFromDevice.Transform($point)
    }
    return $point
}
function Get-WorkAreaInDip([bool]$followCursor) {
    if ($followCursor) {
        $cursor = [System.Windows.Forms.Cursor]::Position
        $screen = [System.Windows.Forms.Screen]::FromPoint($cursor)
    } else {
        $helper = [System.Windows.Interop.WindowInteropHelper]::new($window)
        if ($helper.Handle -ne [IntPtr]::Zero) {
            $screen = [System.Windows.Forms.Screen]::FromHandle($helper.Handle)
        } else {
            $screen = [System.Windows.Forms.Screen]::PrimaryScreen
        }
    }
    $topLeft = Get-ScreenPointInDip $screen.WorkingArea.Left $screen.WorkingArea.Top
    $bottomRight = Get-ScreenPointInDip $screen.WorkingArea.Right $screen.WorkingArea.Bottom
    return [pscustomobject]@{
        Left = $topLeft.X; Top = $topLeft.Y
        Right = $bottomRight.X; Bottom = $bottomRight.Y
    }
}
function Set-WindowPositionClamped([double]$left, [double]$top, [bool]$followCursor) {
    $area = Get-WorkAreaInDip $followCursor
    # Explicit target dimensions also work during the resize/layout transition.
    $width = $window.Width
    $height = $window.Height
    $gap = 4.0
    $minimumLeft = $area.Left + $gap
    $minimumTop = $area.Top + $gap
    $maximumLeft = [math]::Max($minimumLeft, $area.Right - $width - $gap)
    $maximumTop = [math]::Max($minimumTop, $area.Bottom - $height - $gap)
    $window.Left = [math]::Round([math]::Max($minimumLeft, [math]::Min($maximumLeft, $left)))
    $window.Top = [math]::Round([math]::Max($minimumTop, [math]::Min($maximumTop, $top)))
}

$script:isTaskTrayExpanded = $false
$script:isQuotaVisible = $true
$script:hideTaskTitles = $false
$script:scalePercent = 100
$script:uiOptions = @{}
$collapsedWindowHeight = 180.0
$expandedWindowHeight = 344.0
function Save-UiSettings {
    if ($script:restoringSettings) { return }
    try {
        # Keep settings owned by the EXE (e.g. notification preferences) on a round trip.
        $script:uiOptions.quotaVisible = $script:isQuotaVisible
        $script:uiOptions.tasksVisible = $script:isTaskTrayExpanded
        $script:uiOptions.hideTaskTitles = $script:hideTaskTitles
        $script:uiOptions.scalePercent = $script:scalePercent
        $json = ConvertTo-Json -InputObject $script:uiOptions -Compress -Depth 16
        [IO.File]::WriteAllText($settingsPath, $json, [Text.UTF8Encoding]::new($false))
    } catch {}
}
function Read-UiSettings {
    if (-not (Test-Path -LiteralPath $settingsPath -PathType Leaf)) { return }
    try {
        $savedUi = Get-Content -Raw -Encoding UTF8 -LiteralPath $settingsPath | ConvertFrom-Json
        if ($savedUi -isnot [pscustomobject]) { return }
        foreach ($property in $savedUi.PSObject.Properties) { $script:uiOptions[$property.Name] = $property.Value }
        $script:isQuotaVisible = $savedUi.quotaVisible -ne $false
        $script:isTaskTrayExpanded = $savedUi.tasksVisible -eq $true
        $script:hideTaskTitles = $savedUi.hideTaskTitles -is [bool] -and $savedUi.hideTaskTitles
        if ($savedUi.scalePercent -is [int] -or $savedUi.scalePercent -is [long]) {
            if ($savedUi.scalePercent -in @(80,100,120)) { $script:scalePercent = [int]$savedUi.scalePercent }
        }
    } catch {}
}
# Load privacy settings before the bridge can render the first task list.
Read-UiSettings
function Update-PetLayout {
    $scale = $script:scalePercent / 100.0
    $window.Content.LayoutTransform = if ($script:scalePercent -eq 100) { [Windows.Media.Transform]::Identity }
        else { [Windows.Media.ScaleTransform]::new($scale, $scale) }
    $width = if ($script:isQuotaVisible -or $script:isTaskTrayExpanded) { 344 } else { 128 }
    $height = if ($script:isTaskTrayExpanded) { $expandedWindowHeight } else { $collapsedWindowHeight }
    $window.Width = [math]::Ceiling($width * $scale)
    $window.Height = [math]::Ceiling($height * $scale)
    $window.UpdateLayout()
    Set-WindowPositionClamped $window.Left $window.Top $false
}
function Set-QuotaVisible([bool]$visible) {
    $script:isQuotaVisible = $visible
    $quotaBubble.Visibility = if ($visible) { [Windows.Visibility]::Visible } else { [Windows.Visibility]::Collapsed }
    Update-PetLayout
    if ($visible -and $null -ne $script:lastQuotaSnapshot) { Apply-Snapshot $script:lastQuotaSnapshot }
    Save-UiSettings
}
function Set-TaskTrayExpanded([bool]$expanded) {
    $script:isTaskTrayExpanded = $expanded
    if ($expanded) {
        $taskTray.Visibility = [Windows.Visibility]::Visible
        $taskToggleButton.Content = '▴'
        $taskToggleButton.ToolTip = '收起任务活动'
    } else {
        $taskTray.Visibility = [Windows.Visibility]::Collapsed
        $taskToggleButton.Content = '▾'
        $taskToggleButton.ToolTip = '展开任务活动'
    }
    Update-PetLayout
    Save-UiSettings
}

function Get-CodexThreadUri([string]$threadId) {
    # Never pass task titles or arbitrary log contents to the Windows shell.
    if ($threadId -notmatch '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') {
        throw '该任务没有有效的本机会话 ID，无法跳转。'
    }
    return 'codex://threads/' + [Uri]::EscapeDataString($threadId)
}
function Start-CodexUri([string]$uri) {
    $info = [Diagnostics.ProcessStartInfo]::new()
    $info.FileName = $uri
    $info.UseShellExecute = $true
    $null = [Diagnostics.Process]::Start($info)
}
function Open-Codex([string]$threadId = '') {
    try {
        if (-not [string]::IsNullOrWhiteSpace($threadId)) {
            Start-CodexUri (Get-CodexThreadUri $threadId)
            return
        }
        # Double-click only restores the existing window; task rows alone route.
        Show-CodexDesktop
    } catch {
        [Windows.MessageBox]::Show($window, ('无法打开 Codex：' + $_.Exception.Message), '燕小北 · 打开 Codex') | Out-Null
    }
}

$quotaState = [ordered]@{
    FiveHourResetAt = $null
    WeeklyResetAt = $null
    ResetCreditExpiresAt = $null
}

$script:brushCache = @{}
function Brush([string]$color) {
    if ($null -eq $script:brushCache) { $script:brushCache = @{} }
    if (-not $script:brushCache.ContainsKey($color)) {
        $brush = [Windows.Media.BrushConverter]::new().ConvertFromString($color)
        if ($brush.CanFreeze) { $brush.Freeze() }
        $script:brushCache[$color] = $brush
    }
    return $script:brushCache[$color]
}
function Get-TaskVisual([string]$state) {
    switch ($state) {
        'waiting' { return @{ Dot = '#FFFFD166'; Badge = '#30FFD166'; Text = '#FFFFDA80' } }
        'failed'  { return @{ Dot = '#FFFF6B6B'; Badge = '#30FF6B6B'; Text = '#FFFF9292' } }
        'ready'   { return @{ Dot = '#FF9B8CFF'; Badge = '#309B8CFF'; Text = '#FFC4BCFF' } }
        default   { return @{ Dot = '#FF62D6F1'; Badge = '#3062D6F1'; Text = '#FFA8EDF5' } }
    }
}
function Update-TaskList($tasks) {
    $items = @($tasks | Where-Object { $null -ne $_ })
    $script:currentTasks = $items
    $listKey = ConvertTo-Json -InputObject @($items | Select-Object id,title,state,label,kindLabel) -Compress
    if ($listKey -ceq $script:lastTaskListKey) { return }
    $script:lastTaskListKey = $listKey
    $taskListPanel.Children.Clear()
    $taskTrayCount.Text = ('{0} 项' -f $items.Count)
    $taskTrayEmpty.Visibility = if ($items.Count -eq 0) { [Windows.Visibility]::Visible } else { [Windows.Visibility]::Collapsed }

    foreach ($task in $items) {
        $visual = Get-TaskVisual ([string]$task.state)
        $row = [Windows.Controls.Button]::new()
        $row.Style = $window.FindResource('TaskButton')
        $row.Margin = [Windows.Thickness]::new(0, 0, 0, 4)
        $row.Tag = [string]$task.id
        $kindLabel = if ([string]$task.kindLabel) { [string]$task.kindLabel } else { 'Codex' }
        $displayTitle = if ($script:hideTaskTitles) { '任务 ' + ($taskListPanel.Children.Count + 1) } else { [string]$task.title }
        $row.ToolTip = $kindLabel + ' · ' + $displayTitle + "`n点击在 Codex 中打开此任务"
        [Windows.Automation.AutomationProperties]::SetName($row, ($kindLabel + '，' + $displayTitle + '，' + [string]$task.label))
        $row.add_Click({ param($sender, $eventArgs) Open-Codex ([string]$sender.Tag); $eventArgs.Handled = $true })

        $grid = [Windows.Controls.Grid]::new()
        $columnDot = [Windows.Controls.ColumnDefinition]::new()
        $columnDot.Width = [Windows.GridLength]::new(14)
        $columnTitle = [Windows.Controls.ColumnDefinition]::new()
        $columnTitle.Width = [Windows.GridLength]::new(1, [Windows.GridUnitType]::Star)
        $columnBadge = [Windows.Controls.ColumnDefinition]::new()
        $columnBadge.Width = [Windows.GridLength]::new(62)
        $null = $grid.ColumnDefinitions.Add($columnDot)
        $null = $grid.ColumnDefinitions.Add($columnTitle)
        $null = $grid.ColumnDefinitions.Add($columnBadge)

        $dot = [Windows.Shapes.Ellipse]::new()
        $dot.Width = 7; $dot.Height = 7
        $dot.Fill = Brush $visual.Dot
        $dot.HorizontalAlignment = [Windows.HorizontalAlignment]::Left
        $dot.VerticalAlignment = [Windows.VerticalAlignment]::Center
        $null = $grid.Children.Add($dot)

        $title = [Windows.Controls.TextBlock]::new()
        $title.Text = $kindLabel + ' · ' + $displayTitle
        $title.FontFamily = [Windows.Media.FontFamily]::new('Microsoft YaHei UI')
        $title.FontSize = 10
        $title.Foreground = Brush '#FFF0F3F8'
        $title.VerticalAlignment = [Windows.VerticalAlignment]::Center
        $title.TextTrimming = [Windows.TextTrimming]::CharacterEllipsis
        $title.Margin = [Windows.Thickness]::new(0, 0, 5, 0)
        [Windows.Controls.Grid]::SetColumn($title, 1)
        $null = $grid.Children.Add($title)

        $badge = [Windows.Controls.Border]::new()
        $badge.Width = 60; $badge.Height = 22
        $badge.CornerRadius = [Windows.CornerRadius]::new(7)
        $badge.Background = Brush $visual.Badge
        $badge.HorizontalAlignment = [Windows.HorizontalAlignment]::Right
        $badge.VerticalAlignment = [Windows.VerticalAlignment]::Center
        [Windows.Controls.Grid]::SetColumn($badge, 2)

        $badgeText = [Windows.Controls.TextBlock]::new()
        $badgeText.Text = [string]$task.label
        $badgeText.FontFamily = [Windows.Media.FontFamily]::new('Microsoft YaHei UI')
        $badgeText.FontSize = 10
        $badgeText.FontWeight = [Windows.FontWeights]::SemiBold
        $badgeText.Foreground = Brush $visual.Text
        $badgeText.HorizontalAlignment = [Windows.HorizontalAlignment]::Center
        $badgeText.VerticalAlignment = [Windows.VerticalAlignment]::Center
        $badgeText.TextAlignment = [Windows.TextAlignment]::Center
        $badge.Child = $badgeText
        $null = $grid.Children.Add($badge)

        $row.Content = $grid
        $null = $taskListPanel.Children.Add($row)
    }
}
function RemainingColor([double]$remaining) {
    if ($remaining -le 20) { return '#FFFF6B6B' }
    if ($remaining -le 45) { return '#FFFFD166' }
    return '#FF66D9A7'
}
function Format-Countdown($epoch) {
    if ($null -eq $epoch) { return '时间未知' }
    $target = [DateTimeOffset]::FromUnixTimeSeconds([int64]$epoch).ToLocalTime()
    $span = $target - [DateTimeOffset]::Now
    if ($span.TotalSeconds -le 0) { return '即将重置' }
    if ($span.TotalDays -ge 1) { return ('{0}天{1}小时' -f [math]::Floor($span.TotalDays), $span.Hours) }
    return ('{0}小时{1}分' -f [math]::Floor($span.TotalHours), $span.Minutes)
}
function Set-QuotaBar($valueControl, $barControl, $remaining) {
    if ($null -eq $remaining) {
        $valueControl.Text = '--% 剩余'
        $barControl.Width = 0
        return
    }
    $remaining = [math]::Max(0.0, [math]::Min(100.0, [double]$remaining))
    $valueControl.Text = ('{0:0}% 剩余' -f $remaining)
    $trackWidth = [double]$barControl.Parent.ActualWidth
    if ($trackWidth -le 0) { $trackWidth = 165 }
    $barControl.Width = $trackWidth * $remaining / 100
    $barControl.Background = Brush (RemainingColor $remaining)
}
function Update-Countdowns([DateTimeOffset]$now = [DateTimeOffset]::UtcNow) {
    $fiveHourReset.Text = Format-Countdown $quotaState.FiveHourResetAt
    $weeklyReset.Text = Format-Countdown $quotaState.WeeklyResetAt
    if ($null -ne $quotaState.FiveHourResetAt) {
        $target = [DateTimeOffset]::FromUnixTimeSeconds([int64]$quotaState.FiveHourResetAt).ToLocalTime()
        $fiveHourReset.ToolTip = ('5 小时额度于 {0:yyyy-MM-dd HH:mm} 重置' -f $target)
    } else { $fiveHourReset.ToolTip = $null }
    if ($null -ne $quotaState.WeeklyResetAt) {
        $target = [DateTimeOffset]::FromUnixTimeSeconds([int64]$quotaState.WeeklyResetAt).ToLocalTime()
        $weeklyReset.ToolTip = ('每周额度于 {0:yyyy-MM-dd HH:mm} 重置' -f $target)
    } else { $weeklyReset.ToolTip = $null }
    if ($null -ne $quotaState.ResetCreditExpiresAt) {
        $expiry = [DateTimeOffset]::FromUnixTimeSeconds([int64]$quotaState.ResetCreditExpiresAt).ToLocalTime()
        $resetCreditValue.ToolTip = ('最近一张 {0:yyyy-MM-dd HH:mm} 到期' -f $expiry)
    }
    $data = $script:lastQuotaSnapshot
    if ($null -eq $data -or $script:hadBridgeError -or $script:installProcess -or
        ($script:updateManual -and $script:updateProcess) -or $now -lt $script:statusUntilUtc) { return }
    $planName = if ($data.planLabel) { $data.planLabel }
        elseif ([string]::IsNullOrWhiteSpace([string]$data.planType)) { 'CODEX' }
        else { $data.planType.ToString().ToUpper() }
    $updatedAt = $null
    try {
        if ($data.fetchedAtMs) { $updatedAt = [DateTimeOffset]::FromUnixTimeMilliseconds([int64]$data.fetchedAtMs) }
        elseif ($data.fetchedAt) { $updatedAt = [DateTimeOffset]::FromUnixTimeSeconds([int64]$data.fetchedAt) }
    } catch {}
    $age = if ($null -ne $updatedAt) { [math]::Truncate(($now - $updatedAt).TotalSeconds) } else { $null }
    if ($null -ne $age -and $age -ge 3600) {
        $statusText.Text = '已过期 · {0} · {1:MM-dd HH:mm}' -f $planName, $updatedAt.ToLocalTime()
        return
    }
    $when = if ($null -eq $age) { '更新时间未知' }
        elseif ($age -lt -5) { '请核对系统时间' }
        elseif ($age -lt 10) { '刚刚更新' }
        elseif ($age -lt 60) { ('{0} 秒前更新' -f $age) }
        elseif ($age -le 150) { ('{0} 分钟前更新' -f [math]::Floor($age / 60)) }
        else { ('已过期 · {0} 分钟前' -f [math]::Floor($age / 60)) }
    $statusText.Text = ('{0} 额度 · {1}' -f $planName, $when)
}
function Apply-Snapshot($data) {
    # Older bridges stored the server's positional slots, which can be weekly
    # first. Wait for the first normalized snapshot instead of showing stale labels.
    if ($data.windowLayout -ne '5h-7d') { return }
    $script:lastQuotaSnapshot = $data
    # Keep the meter measured while hidden, so restoring a real limit uses its full width.
    $weeklyOnly = $data.proWeeklyOnly -eq $true -and $null -eq $data.primary
    $fiveHourMeter.Visibility = if ($weeklyOnly) { 'Hidden' } else { 'Visible' }
    $proWeeklyNote.Visibility = if ($weeklyOnly) { 'Visible' } else { 'Collapsed' }
    $quotaState.FiveHourResetAt = $data.primary.resetsAt
    $quotaState.WeeklyResetAt = $data.secondary.resetsAt
    $fiveRemaining = if ($null -ne $data.primary.usedPercent) { 100 - [double]$data.primary.usedPercent }
    $weekRemaining = if ($null -ne $data.secondary.usedPercent) { 100 - [double]$data.secondary.usedPercent }
    Set-QuotaBar $fiveHourValue $fiveHourBar $fiveRemaining
    Set-QuotaBar $weeklyValue $weeklyBar $weekRemaining
    if ($null -ne $data.resetCredits) {
        $resetCreditValue.Text = ('重置 ×{0}' -f [int]$data.resetCredits.availableCount)
        $resetCreditValue.ToolTip = '可用重置次数（只读显示，不会执行重置）'
        $quotaState.ResetCreditExpiresAt = $data.resetCredits.expiresAt
    } else {
        $resetCreditValue.Text = '重置 --'
        $resetCreditValue.ToolTip = '当前账号接口未提供可重置次数'
        $quotaState.ResetCreditExpiresAt = $null
    }
    Update-Countdowns
}

function Format-TaskCount([int]$count) {
    if ($count -gt 99) { return '99+' }
    return ([math]::Max(0, $count)).ToString([Globalization.CultureInfo]::InvariantCulture)
}
function Update-TaskSummary([int]$total, [int]$running, [int]$waiting, [int]$ready, [int]$failed) {
    # Keep labels stable and each count in its own column; do not ellipsize the
    # whole row. Exact counts remain available in the tooltip and accessibility.
    $values = @{ TaskTotalValue = $total; TaskRunningValue = $running; TaskWaitingValue = $waiting; TaskReadyValue = $ready }
    foreach ($name in $values.Keys) { $window.FindName($name).Text = Format-TaskCount $values[$name] }
    $summary = '任务 {0} · 进行 {1} · 待确认 {2} · 完成 {3} · 出错 {4}' -f $total, $running, $waiting, $ready, $failed
    $taskSummary.ToolTip = $summary
    [Windows.Automation.AutomationProperties]::SetName($taskSummary, $summary)
}
$script:lastPetVisualKey = $null
$script:activityOffline = $false
function Apply-PetSnapshot($data) {
    $script:activityOffline = $false
    $visualKey = ConvertTo-Json -Compress -Depth 6 -InputObject ([ordered]@{
        petState = $data.petState; label = $data.label; counts = $data.counts
        tasks = @($data.tasks | Select-Object id,title,state,label,kindLabel)
    })
    if ($visualKey -ceq $script:lastPetVisualKey) { return }
    $script:lastPetVisualKey = $visualKey
    $taskTrayEmpty.Text = '暂时没有活动任务'
    $script:basePetState = [string]$data.petState
    if (-not $script:isDragging) { Set-PetState $script:basePetState }
    $counts = $data.counts
    $stateLabel.Text = ' · ' + [string]$data.label
    $petCaption.Text = [string]$data.label
    $running = if ($null -ne $counts.PSObject.Properties['running']) { [int]$counts.running } else { [math]::Max(0, [int]$counts.active - [int]$counts.waiting) }
    $total = if ($null -ne $counts.PSObject.Properties['total']) { [int]$counts.total } else { $running + [int]$counts.waiting + [int]$counts.ready + [int]$counts.failed }
    Update-TaskSummary $total $running $counts.waiting $counts.ready $counts.failed
    Update-TaskList $data.tasks
    switch ($data.petState) {
        'running' { $stateDot.Fill = Brush '#FF62D6F1'; $stateLabel.Foreground = Brush '#FF8FE7F6' }
        'waiting' { $stateDot.Fill = Brush '#FFFFD166'; $stateLabel.Foreground = Brush '#FFFFDA80' }
        'failed'  { $stateDot.Fill = Brush '#FFFF6B6B'; $stateLabel.Foreground = Brush '#FFFF9292' }
        'review'  { $stateDot.Fill = Brush '#FF9B8CFF'; $stateLabel.Foreground = Brush '#FFB9AEFF' }
        default   { $stateDot.Fill = Brush '#FF72DDB4'; $stateLabel.Foreground = Brush '#FFA1E8CC' }
    }
}

function Test-PetSnapshotFresh($pet, [bool]$bridgeExited, [double]$nowSeconds) {
    if ($bridgeExited -or $null -eq $pet -or $null -eq $pet.fetchedAt) { return $false }
    $age = $nowSeconds - [double]$pet.fetchedAt
    return ($age -ge -5 -and $age -le 15)
}
function Set-ActivityOffline {
    if ($script:activityOffline) { return }
    $script:activityOffline = $true
    $script:lastPetVisualKey = $null
    $script:basePetState = 'idle'
    if (-not $script:isDragging) { Set-PetState 'idle' }
    $stateLabel.Text = ' · 状态暂不可用'
    $petCaption.Text = '状态离线'
    $stateDot.Fill = Brush '#FF94A3B8'
    $stateLabel.Foreground = Brush '#FFCBD5E1'
    Update-TaskList @()
    $taskTrayEmpty.Text = '状态暂不可用，恢复连接后更新'
    $taskTrayCount.Text = '-- 项'
    $taskTrayCount.ToolTip = $null
    foreach ($name in @('TaskTotalValue','TaskRunningValue','TaskWaitingValue','TaskReadyValue')) {
        $window.FindName($name).Text = '--'
    }
    $taskSummary.ToolTip = '状态暂不可用；不代表任务已停止'
    [Windows.Automation.AutomationProperties]::SetName($taskSummary, '状态暂不可用')
}

$startInfo = [System.Diagnostics.ProcessStartInfo]::new()
$startInfo.FileName = $nodeExecutable
$startInfo.Arguments = '"' + $bridgePath + '"'
$startInfo.WorkingDirectory = $appRoot
$startInfo.UseShellExecute = $false
$startInfo.EnvironmentVariables['YANXIAOBEI_DATA_DIR'] = $dataRoot
$startInfo.CreateNoWindow = $true
$startInfo.RedirectStandardOutput = $false
$startInfo.RedirectStandardError = $false
$startInfo.RedirectStandardInput = $true

. (Join-Path $appRoot 'BridgeSupervisor.ps1')
$script:bridgeSupervisor = New-BridgeSupervisor
$script:startBridge = {
    $process = [System.Diagnostics.Process]::new()
    $process.StartInfo = $startInfo
    try { $null = $process.Start(); return $process } catch { $process.Dispose(); throw }
}
$script:bridgeSnapshotFloorUtc = [datetime]::UtcNow
$null = Update-BridgeSupervisor $script:bridgeSupervisor $script:startBridge
$script:bridge = $script:bridgeSupervisor.Process

function Get-BridgeErrorHint($errorInfo) {
    $detail = [string]$errorInfo.message
    $code = [string]$errorInfo.code
    if ($errorInfo.scope -eq 'threads') {
        if ($code -ceq 'THREAD_LIST_TIMEOUT' -or (!$code -and $detail -match '(?i)timeout|timed? ?out|超时')) { return '会话列表更新较慢，正在重试' }
        return '任务读取失败，请右键运行诊断'
    }
    if ($errorInfo.scope -eq 'bridge' -and $code -cin 'BRIDGE_INIT_TIMEOUT','QUOTA_TIMEOUT') { return '数据服务中断，正在自动重连…' }
    if ($code -ceq 'QUOTA_TIMEOUT') { return '额度查询超时，请稍后刷新' }
    if ($detail -match '(?i)\b(401|unauthorized|unauthenticated)\b|登录|sign in') { return '请在 Codex 重新登录后刷新额度' }
    if ($detail -match '(?i)\b(429|rate limit)\b|频繁') { return '请求过于频繁，请稍后刷新' }
    if ($detail -match '(?i)ENOENT|not found|找不到') { return '未找到 Codex，请右键运行诊断' }
    if ($detail -match '(?i)EACCES|EPERM|permission|拒绝访问') { return '读取受限，请右键运行诊断' }
    if ($errorInfo.scope -eq 'activity') { return '任务读取失败，请右键运行诊断' }
    if ($errorInfo.scope -eq 'bridge' -and $code -cin 'BRIDGE_DISCONNECTED','BRIDGE_START_FAILED') { return '数据服务中断，正在自动重连…' }
    if ($detail -match '(?i)ECONN|ENOTFOUND|EAI_AGAIN|ENETUNREACH|EHOSTUNREACH|network|proxy|connection timed? ?out|网络|代理') { return '请检查网络或代理后刷新' }
    if ($errorInfo.scope -eq 'bridge') { return '数据服务中断，正在自动重连…' }
    if ($detail -match '(?i)timeout|timed? ?out|超时') { return '额度查询超时，请稍后刷新' }
    return '额度暂不可用，请刷新或运行诊断'
}

function Update-BridgePanel($data) {
    if ($data.quota.windowLayout -eq '5h-7d') {
        $quotaKey = ConvertTo-Json -InputObject $data.quota -Compress -Depth 8
        if ($quotaKey -ne $script:lastQuotaSnapshotKey) {
            $script:statusUntilUtc = [DateTimeOffset]::MinValue
            Apply-Snapshot $data.quota
            $script:lastQuotaSnapshotKey = $quotaKey
            $script:quotaErrorHint = $null
        }
    }
    # A repeated timeout reconnects the bridge. Only legacy payloads need a text fallback.
    $code = [string]$data.error.code
    $threadIssue = $data.error.scope -eq 'threads' -or $code -cin 'THREAD_LIST_TIMEOUT','THREAD_LIST_FAILED' -or
        (!$code -and $data.error.scope -eq 'bridge' -and $data.error.message -match '会话列表持续超时')
    if (!$script:activityOffline) {
        $taskHint = if ($threadIssue) { Get-BridgeErrorHint @{scope='threads';code=$code;message=$data.error.message} }
            elseif ($data.pet.threadsError -eq $true) { '会话列表暂不可用，正在重试' }
        if ($taskTrayCount.ToolTip -ne $taskHint) { $taskTrayCount.ToolTip = $taskHint }
        $empty = if ($taskHint) { $taskHint } else { '暂时没有活动任务' }
        if ($taskTrayEmpty.Text -ne $empty) { $taskTrayEmpty.Text = $empty }
    }
    # A heartbeat or thread/list retry does not resolve a failed quota read.
    $hint = if (!$threadIssue -and $null -ne $data.error) { Get-BridgeErrorHint $data.error }
    if (!$threadIssue -and $data.error.scope -eq 'quota') { $script:quotaErrorHint = $hint }
    if (!$hint) { $hint = $script:quotaErrorHint }
    if ($hint) {
        $statusText.Text = $hint
        $statusText.ToolTip = $hint
        $script:hadBridgeError = $true
    } elseif ($script:hadBridgeError) {
        $statusText.ToolTip = $null
        $script:hadBridgeError = $false
        $script:statusUntilUtc = [DateTimeOffset]::MinValue
        if ($script:lastQuotaSnapshot) { Update-Countdowns }
        else { $statusText.Text = '数据桥已恢复，等待额度更新…' }
    }
}

$uiTimer = [Windows.Threading.DispatcherTimer]::new()
$uiTimer.Interval = [TimeSpan]::FromMilliseconds(250)
$script:lastStateFileWriteUtc = [datetime]::MinValue
$script:lastPetSnapshot = $null
$script:lastQuotaSnapshotKey = $null
$script:lastForegroundProbeUtc = [datetime]::MinValue
$uiTimer.add_Tick({
    $nowUtc = [datetime]::UtcNow
    if (Update-BridgeSupervisor $script:bridgeSupervisor $script:startBridge $nowUtc) {
        $script:bridgeSnapshotFloorUtc = $nowUtc
        $script:lastStateFileWriteUtc = [datetime]::MinValue
        $script:lastPetSnapshot = $null
        $script:lastQuotaSnapshotKey = $null
    }
    $script:bridge = $script:bridgeSupervisor.Process
    $bridgeExited = $null -eq $script:bridge -or $script:bridge.HasExited
    if (($nowUtc - $script:lastForegroundProbeUtc).TotalMilliseconds -ge 500) {
        Update-AnimationVisibility
        if ($animationTimer.IsEnabled) { Remember-CodexForegroundWindow }
        $script:lastForegroundProbeUtc = $nowUtc
    }
    try {
        $stateFileInfo = [IO.FileInfo]::new($stateFile)
        if ($stateFileInfo.Exists -and $stateFileInfo.LastWriteTimeUtc -ne $script:lastStateFileWriteUtc) {
                $data = [IO.File]::ReadAllText($stateFile) | ConvertFrom-Json
                # Cached activity from before this process started is not live.
                $script:lastPetSnapshot = if ($stateFileInfo.LastWriteTimeUtc -ge $script:bridgeSnapshotFloorUtc) { $data.pet } else { $null }
                $nowSeconds = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
                if (Test-PetSnapshotFresh $script:lastPetSnapshot $bridgeExited $nowSeconds) {
                    Apply-PetSnapshot $script:lastPetSnapshot
                }
                if ($data.error.scope -eq 'activity') { $script:lastPetSnapshot = $null }
                Update-BridgePanel $data
                $script:lastStateFileWriteUtc = $stateFileInfo.LastWriteTimeUtc
        }
    } catch {
        # A concurrent state replacement can race the read. Keep the last
        # timestamp so the next tick retries, and always enforce freshness.
    }
    if (-not (Test-PetSnapshotFresh $script:lastPetSnapshot $bridgeExited ([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()))) {
        Set-ActivityOffline
    }
    if ($bridgeExited) {
        $statusText.Text = '数据桥离线，正在自动重连…'
        $statusText.ToolTip = '若持续离线，请右键桌宠选择“运行诊断”，检查 Node.js 和 Codex。'
        $script:hadBridgeError = $true
    }
    if ($script:installProcess) { $statusText.Text = '正在下载并校验更新…' }
})
$uiTimer.Start()

$countdownTimer = [Windows.Threading.DispatcherTimer]::new()
$countdownTimer.Interval = [TimeSpan]::FromSeconds(5)
$countdownTimer.add_Tick({ Update-Countdowns })
$countdownTimer.Start()

# A companion launched by the watcher belongs to the current Codex desktop
# lifetime. Give package updates/restarts a short grace period, then exit when
# every real Codex GUI process is gone.
$script:codexMissingPolls = 0
$codexLifecycleTimer = [Windows.Threading.DispatcherTimer]::new()
$codexLifecycleTimer.Interval = [TimeSpan]::FromMilliseconds(500)
$codexLifecycleTimer.add_Tick({
    try {
        $running = Test-CodexDesktopRunning
        $decision = Get-PetCloseDecision $script:codexMissingPolls $running 2
        $script:codexMissingPolls = $decision.MissingPolls
        if ($decision.Close) { $window.Close() }
    } catch {}
})
$codexLifecycleTimer.Start()

function Send-BridgeCommand([string]$command) {
    if ($null -ne $script:bridge -and -not $script:bridge.HasExited) {
        try { $script:bridge.StandardInput.WriteLine($command); $script:bridge.StandardInput.Flush() } catch { }
    }
}
function Request-BridgeUpdate([string]$command) {
    Send-BridgeCommand $command
    if ($script:hadBridgeError -or $script:installProcess -or ($script:updateManual -and $script:updateProcess)) { return }
    $script:statusUntilUtc = [DateTimeOffset]::UtcNow.AddSeconds(8)
    $statusText.Text = if ($command -eq 'reconnect') { '正在重新连接数据服务…' } else { '正在刷新…' }
}
function Initialize-PanelActions {
    $refreshButton.add_Click({ Request-BridgeUpdate 'refresh' })
    $clearReadyButton.add_Click({ Send-BridgeCommand 'clear-ready' })
    $taskToggleButton.add_Click({ Set-TaskTrayExpanded (-not $script:isTaskTrayExpanded) })
    $taskTrayCollapseButton.add_Click({ Set-TaskTrayExpanded $false })
    $closeButton.add_Click({ Set-QuotaVisible $false })
}
Initialize-PanelActions

function Set-FollowCodex([bool]$enabled) {
    try {
        & (Join-Path $appRoot 'Configure-Autostart.ps1') -Enable:$enabled -Disable:(!$enabled)
    } catch {
        $null = [Windows.MessageBox]::Show($_.Exception.Message, '自启动设置失败')
    }
    $script:followMenuItem.IsChecked = Test-Path -LiteralPath (Join-Path $dataRoot 'autostart-enabled.flag')
}

function Open-UsageGuide {
    $guide = Join-Path (Split-Path -Parent $appRoot) 'START-HERE.html'
    if (-not (Test-Path -LiteralPath $guide -PathType Leaf)) {
        $null = [Windows.MessageBox]::Show('请完整解压下载包，保留根目录的 START-HERE.html 使用说明。', '使用说明')
        return
    }
    $info = [Diagnostics.ProcessStartInfo]::new($guide)
    $info.UseShellExecute = $true
    $null = [Diagnostics.Process]::Start($info)
}
function Open-PetDiagnostics {
    try {
        if ($script:diagnosticsProcess) {
            if (-not $script:diagnosticsProcess.HasExited) { return }
            $script:diagnosticsProcess.Dispose()
            $script:diagnosticsProcess = $null
        }
        $entry = Join-Path $appRoot 'Diagnostics.ps1'
        if (-not [IO.File]::Exists($entry)) { throw '缺少 Diagnostics.ps1，请完整解压 Windows 发布包。' }
        $info = [Diagnostics.ProcessStartInfo]::new()
        $info.FileName = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
        $info.Arguments = '-NoProfile -ExecutionPolicy Bypass -STA -File "' + $entry + '"'
        $info.WorkingDirectory = [IO.Path]::GetTempPath()
        $info.UseShellExecute = $false
        $info.CreateNoWindow = $true
        $info.WindowStyle = [Diagnostics.ProcessWindowStyle]::Hidden
        $info.EnvironmentVariables.Remove('PSModulePath')
        $info.EnvironmentVariables['YANXIAOBEI_DATA_DIR'] = $dataRoot
        $script:diagnosticsProcess = [Diagnostics.Process]::Start($info)
    } catch { $null = [Windows.MessageBox]::Show($_.Exception.Message, '燕小北 · 无法运行诊断') }
}

$updatePreferencePath = Join-Path $dataRoot 'update-preferences.json'
$script:updateProcess = $null
$script:installProcess = $null
$script:installReady = $null
$script:updateManual = $false
$script:autoUpdateAttempts = 0
$updateTimer = [Windows.Threading.DispatcherTimer]::new()
$updateTimer.Interval = [TimeSpan]::FromMilliseconds(250)
$autoUpdateTimer = [Windows.Threading.DispatcherTimer]::new()
function Schedule-AutoUpdateCheck([int]$milliseconds) {
    $autoUpdateTimer.Stop()
    $autoUpdateTimer.Interval = [TimeSpan]::FromMilliseconds($milliseconds)
    $autoUpdateTimer.Start()
}
$autoUpdateTimer.add_Tick({
    $autoUpdateTimer.Stop()
    $script:autoUpdateAttempts += 1
    Start-UpdateCheck $false
})
function Open-ReleasePage([string]$url) {
    if ($url -notmatch '^https://github\.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases(?:/tag/v\d+\.\d+\.\d+)?$') {
        throw 'Unexpected release URL'
    }
    $browser = [Diagnostics.ProcessStartInfo]::new($url)
    $browser.UseShellExecute = $true
    $null = [Diagnostics.Process]::Start($browser)
}
function Start-UpdateProgram($result) {
    $version = [string]$result.latest
    $url = [string]$result.downloads.windows
    if ($version -notmatch '^\d+\.\d+\.\d+$' -or
        $url -ne "https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v$version/bjut-yanxiaobei-windows.zip") {
        throw '更新包地址无效，请使用 GitHub 发布页手动下载。'
    }
    $installRoot = Split-Path -Parent $appRoot
    foreach ($marker in @('.git','macos-companion','codex-native')) {
        if (Test-Path -LiteralPath (Join-Path $installRoot $marker)) {
            $null = [Windows.MessageBox]::Show('当前从源码或多平台目录运行。请通过 Git 更新源码，或把 Windows 发布包解压到独立目录。将打开发布页。', '燕小北更新')
            Open-ReleasePage "https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v$version"
            return
        }
    }
    if ($script:installProcess) { return }
    # Keep the pet running until the detached installer has verified the entire package.
    $id = [Guid]::NewGuid().ToString('N')
    $temp = [IO.Path]::GetTempPath()
    $copy = Join-Path $temp ("YanXiaoBei-Updater-$id.ps1")
    $eventName = "Local\YanXiaoBei-Ready-$id"
    [IO.File]::Copy((Join-Path $appRoot 'Updater.ps1'), $copy)
    try {
        $script:installReady = [Threading.EventWaitHandle]::new($false, [Threading.EventResetMode]::ManualReset, $eventName)
        $info = [Diagnostics.ProcessStartInfo]::new()
        $info.FileName = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
        $info.Arguments = '-NoProfile -ExecutionPolicy Bypass -STA -File "' + $copy + '" -InstallRoot "' + $installRoot +
            '" -TargetVersion "' + $version + '" -DownloadUrl "' + $url + '" -ParentProcessId ' + $PID + ' -ReadyEvent "' + $eventName + '"'
        $info.WorkingDirectory = $temp
        $info.UseShellExecute = $false
        $info.CreateNoWindow = $true
        $info.WindowStyle = [Diagnostics.ProcessWindowStyle]::Hidden
        $info.EnvironmentVariables.Remove('PSModulePath')
        $script:installProcess = [Diagnostics.Process]::Start($info)
    } catch {
        if ($script:installReady) { $script:installReady.Dispose(); $script:installReady = $null }
        Remove-Item -LiteralPath $copy -ErrorAction SilentlyContinue
        throw
    }
    $statusText.Text = '正在下载并校验更新…'
    $updateTimer.Start()
}
function Update-InstallHandoff {
    if ($script:installReady.WaitOne(0)) {
        $updateTimer.Stop()
        $window.Close()
    } elseif ($script:installProcess.HasExited) {
        $updateTimer.Stop()
        $exitCode = $script:installProcess.ExitCode
        $script:installProcess.Dispose()
        $script:installReady.Dispose()
        $script:installProcess = $null
        $script:installReady = $null
        $statusText.Text = '更新未安装，原版本继续运行'
        if ($exitCode -ne 0) {
            $null = [Windows.MessageBox]::Show("更新程序异常退出（$exitCode）。请在安装包根目录运行 Update.vbs。", '燕小北更新失败')
        }
    }
}
function New-ReleaseUpdateDialog($result) {
    $dialog = [Windows.Window]::new()
    $dialog.Title = '燕小北发现新版本'
    $dialog.Width = [math]::Min(560, [Windows.SystemParameters]::WorkArea.Width - 32)
    $dialog.Height = [math]::Min(400, [Windows.SystemParameters]::WorkArea.Height - 32)
    $dialog.MinWidth = [math]::Min(390, $dialog.Width)
    $dialog.MinHeight = [math]::Min(285, $dialog.Height)
    $dialog.WindowStartupLocation = [Windows.WindowStartupLocation]::CenterOwner
    if ($window.IsVisible) { $dialog.Owner = $window }
    $dialog.FontFamily = [Windows.Media.FontFamily]::new('Microsoft YaHei UI')
    $dialog.Background = [Windows.Media.Brushes]::White
    $dialog.Tag = 'later'
    $grid = [Windows.Controls.Grid]::new()
    $grid.Margin = [Windows.Thickness]::new(18)
    $grid.Background = [Windows.Media.Brushes]::White
    foreach ($height in @([Windows.GridLength]::Auto, [Windows.GridLength]::new(1, [Windows.GridUnitType]::Star), [Windows.GridLength]::Auto)) {
        $row = [Windows.Controls.RowDefinition]::new(); $row.Height = $height
        $null = $grid.RowDefinitions.Add($row)
    }
    $heading = [Windows.Controls.TextBlock]::new()
    $heading.Text = "当前版本 $($result.local)  →  新版本 $($result.latest)`n更新内容："
    $heading.TextWrapping = [Windows.TextWrapping]::Wrap
    $heading.FontSize = 14
    $heading.Margin = [Windows.Thickness]::new(0, 0, 0, 10)
    [Windows.Controls.Grid]::SetRow($heading, 0); $null = $grid.Children.Add($heading)
    $notes = [Windows.Controls.TextBox]::new()
    $notes.Name = 'ReleaseNotes'
    $notes.Text = [string]$result.summary
    $notes.IsReadOnly = $true
    $notes.TextWrapping = [Windows.TextWrapping]::Wrap
    $notes.VerticalScrollBarVisibility = [Windows.Controls.ScrollBarVisibility]::Auto
    $notes.HorizontalScrollBarVisibility = [Windows.Controls.ScrollBarVisibility]::Disabled
    $notes.Padding = [Windows.Thickness]::new(10)
    $notes.FontSize = 12
    [Windows.Controls.Grid]::SetRow($notes, 1); $null = $grid.Children.Add($notes)
    $buttons = [Windows.Controls.StackPanel]::new()
    $buttons.Orientation = [Windows.Controls.Orientation]::Horizontal
    $buttons.HorizontalAlignment = [Windows.HorizontalAlignment]::Right
    $buttons.Margin = [Windows.Thickness]::new(0, 12, 0, 0)
    foreach ($spec in @(
        @{ Text = '立即更新'; Value = 'install' },
        @{ Text = '忽略此版本'; Value = 'ignore' },
        @{ Text = '暂时忽略'; Value = 'later' }
    )) {
        $button = [Windows.Controls.Button]::new()
        $button.Content = $spec.Text
        $button.Tag = $spec.Value
        $button.MinWidth = 106
        $button.Padding = [Windows.Thickness]::new(8, 6, 8, 6)
        $button.Margin = [Windows.Thickness]::new(6, 0, 0, 0)
        $button.add_Click({ param($sender, $eventArgs) $dialog.Tag = $sender.Tag; $dialog.Close() }.GetNewClosure())
        $null = $buttons.Children.Add($button)
    }
    [Windows.Controls.Grid]::SetRow($buttons, 2); $null = $grid.Children.Add($buttons)
    $dialog.Content = $grid
    return $dialog
}
function Show-ReleaseUpdateDialog($result) {
    $dialog = New-ReleaseUpdateDialog $result
    $null = $dialog.ShowDialog()
    return [string]$dialog.Tag
}
function Start-UpdateCheck([bool]$manual) {
    if ($manual) { $autoUpdateTimer.Stop() }
    if ($script:installProcess) { $statusText.Text = '正在下载并校验更新…'; return }
    if ($null -ne $script:updateProcess) {
        if ($manual) { $script:updateManual = $true; $statusText.Text = '正在检查 GitHub 更新…' }
        return
    }
    $info = [Diagnostics.ProcessStartInfo]::new()
    $info.FileName = $nodeExecutable
    $info.Arguments = '"' + (Join-Path $appRoot 'update-check.js') + '"'
    if ($manual) { $info.Arguments += ' --manual' }
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardOutput = $true
    # Start.vbs uses Windows PowerShell 5.1; its inherited code page may not be UTF-8.
    # Node always writes UTF-8 JSON, including Chinese GitHub release notes.
    $info.StandardOutputEncoding = [Text.Encoding]::UTF8
    try {
        $script:updateProcess = [Diagnostics.Process]::Start($info)
        $script:updateOutput = $script:updateProcess.StandardOutput.ReadToEndAsync()
        $script:updateDeadline = [datetime]::UtcNow.AddSeconds(15)
        $script:updateManual = $manual
        if ($manual) { $statusText.Text = '正在检查 GitHub 更新…' }
        $updateTimer.Start()
    } catch {
        if ($manual) { $null = [Windows.MessageBox]::Show('无法启动更新检查。请右键运行诊断，确认 Node.js 和安装文件可用。', '检查更新失败') }
        elseif ($script:autoUpdateAttempts -lt 2) { Schedule-AutoUpdateCheck 8000 }
    }
}
$updateTimer.add_Tick({
    if ($script:installProcess) { Update-InstallHandoff; return }
    if ($null -eq $script:updateProcess) { return }
    $timedOut = -not ($script:updateProcess.HasExited -and $script:updateOutput.IsCompleted)
    if ($timedOut -and [datetime]::UtcNow -lt $script:updateDeadline) { return }
    $updateTimer.Stop()
    $process = $script:updateProcess
    $script:updateProcess = $null
    try {
        if ($timedOut) {
            if (-not $process.HasExited) { $process.Kill() }
            throw '检查更新超时，请检查网络和代理后重试。'
        }
        if ($process.ExitCode -ne 0) { throw '检查更新未完成，请右键运行诊断并检查 Node.js。' }
        $result = $script:updateOutput.GetAwaiter().GetResult() | ConvertFrom-Json
        if ($result.status -notin @('error','update','current','ahead','no-release')) { throw '更新信息格式无效，请稍后重试。' }
        if ($result.status -eq 'error') {
            if ($script:updateManual) {
                $statusText.Text = '检查更新失败'
                $choice = [Windows.MessageBox]::Show("$($result.message)`n`n是否打开 GitHub 发布页手动查看？", '检查更新失败', [Windows.MessageBoxButton]::YesNo, [Windows.MessageBoxImage]::Warning)
                if ($choice -eq [Windows.MessageBoxResult]::Yes) { Open-ReleasePage 'https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases' }
            }
            if (-not $script:updateManual -and $script:autoUpdateAttempts -lt 2) { Schedule-AutoUpdateCheck 8000 }
            return
        }
        if ($script:updateManual) { $statusText.Text = '检查更新完成' }
        if ($result.status -ne 'update') {
            if ($script:updateManual) {
                $message = if ($result.latest) { "当前版本 $($result.local)；GitHub 最新已发布版本 $($result.latest)。没有更高的新版本。" }
                    else { "当前版本 $($result.local)；GitHub 暂无可检查的发布包。" }
                $null = [Windows.MessageBox]::Show($message, '检查更新')
            }
            return
        }
        $ignored = ''
        try { $ignored = (Get-Content -Raw -Encoding UTF8 -LiteralPath $updatePreferencePath | ConvertFrom-Json).ignoredVersion } catch {}
        if (-not $script:updateManual -and $ignored -eq $result.latest) { return }
        $choice = Show-ReleaseUpdateDialog $result
        if ($choice -eq 'install') {
            try { Start-UpdateProgram $result }
            catch { $null = [Windows.MessageBox]::Show($_.Exception.Message, '无法启动更新程序') }
        }
        elseif ($choice -eq 'ignore') {
            [IO.File]::WriteAllText($updatePreferencePath, ('{"ignoredVersion":"' + $result.latest + '"}'), [Text.UTF8Encoding]::new($false))
        }
    } catch {
        if ($script:updateManual) { $statusText.Text = '检查更新失败'; $null = [Windows.MessageBox]::Show($_.Exception.Message, '检查更新失败') }
        elseif ($script:autoUpdateAttempts -lt 2) { Schedule-AutoUpdateCheck 8000 }
    }
    finally { $script:updateManual = $false; $script:updateOutput = $null; $process.Dispose() }
})

function Initialize-PetMenu {
    $menu = [Windows.Controls.ContextMenu]::new()
    $menu.FontFamily = [Windows.Media.FontFamily]::new('Microsoft YaHei UI')
    $menu.FontSize = 12
    $menu.MinWidth = 185
    $script:quotaMenuItem = [Windows.Controls.MenuItem]::new()
    $script:taskMenuItem = [Windows.Controls.MenuItem]::new()
    $script:followMenuItem = [Windows.Controls.MenuItem]::new()
    $script:followMenuItem.Header = '跟随 Codex 启动'
    $script:followMenuItem.IsCheckable = $true
    $script:followMenuItem.add_Click({ Set-FollowCodex $script:followMenuItem.IsChecked })
    $openItem = [Windows.Controls.MenuItem]::new(); $openItem.Header = '打开 Codex'
    $openItem.add_Click({ Open-Codex })
    $script:quotaMenuItem.add_Click({ Set-QuotaVisible (-not $script:isQuotaVisible) })
    $script:taskMenuItem.add_Click({ Set-TaskTrayExpanded (-not $script:isTaskTrayExpanded) })
    $refreshItem = [Windows.Controls.MenuItem]::new(); $refreshItem.Header = '刷新额度与状态'
    $refreshItem.add_Click({ Request-BridgeUpdate 'refresh' })
    $reconnectItem = [Windows.Controls.MenuItem]::new(); $reconnectItem.Header = '重新连接数据服务'
    $reconnectItem.add_Click({ Request-BridgeUpdate 'reconnect' })
    $displayItem = [Windows.Controls.MenuItem]::new(); $displayItem.Header = '显示设置'
    $privacy = [Windows.Controls.MenuItem]::new()
    $privacy.Header = '隐藏任务标题'
    $privacy.IsCheckable = $true
    $privacy.IsChecked = $script:hideTaskTitles
    $privacy.add_Click({
        param($sender, $eventArgs)
        $script:hideTaskTitles = [bool]$sender.IsChecked
        if (-not $script:activityOffline) {
            $script:lastTaskListKey = $null
            Update-TaskList $script:currentTasks
        }
        Save-UiSettings
    })
    $null = $displayItem.Items.Add($privacy)
    $zoom = [Windows.Controls.MenuItem]::new(); $zoom.Header = '桌宠缩放'
    foreach ($percent in @(80,100,120)) {
        $choice = [Windows.Controls.MenuItem]::new()
        $choice.Header = "$percent%"
        $choice.Tag = $percent
        $choice.IsCheckable = $true
        $choice.IsChecked = $percent -eq $script:scalePercent
        $choice.add_Click({
            param($sender, $eventArgs)
            foreach ($sibling in $sender.Parent.Items) { $sibling.IsChecked = $sibling -eq $sender }
            if ($script:scalePercent -eq $sender.Tag) { return }
            $script:scalePercent = [int]$sender.Tag
            Update-PetLayout
            if ($script:isQuotaVisible -and $script:lastQuotaSnapshot) { Apply-Snapshot $script:lastQuotaSnapshot }
            Save-Position
            Save-UiSettings
        })
        $null = $zoom.Items.Add($choice)
    }
    $null = $displayItem.Items.Add($zoom)
    $updateItem = [Windows.Controls.MenuItem]::new(); $updateItem.Header = '检查更新'
    $updateItem.add_Click({ Start-UpdateCheck $true })
    $helpItem = [Windows.Controls.MenuItem]::new(); $helpItem.Header = '使用说明'
    $helpItem.add_Click({ Open-UsageGuide })
    $diagnosticsItem = [Windows.Controls.MenuItem]::new(); $diagnosticsItem.Header = '运行诊断'
    $diagnosticsItem.add_Click({ Open-PetDiagnostics })
    $clearItem = [Windows.Controls.MenuItem]::new(); $clearItem.Header = '清除完成 / 错误提醒'
    $clearItem.add_Click({ Send-BridgeCommand 'clear-ready' })
    $exitItem = [Windows.Controls.MenuItem]::new(); $exitItem.Header = '关闭桌宠'
    $exitItem.add_Click({ $window.Close() })
    foreach ($item in @($openItem, $script:quotaMenuItem, $script:taskMenuItem, $script:followMenuItem, [Windows.Controls.Separator]::new(), $refreshItem, $reconnectItem, $clearItem, $displayItem, $helpItem, $diagnosticsItem, $updateItem, [Windows.Controls.Separator]::new(), $exitItem)) {
        $null = $menu.Items.Add($item)
    }
    $menu.add_Opened({
        $script:quotaMenuItem.Header = if ($script:isQuotaVisible) { '隐藏额度气泡' } else { '显示额度气泡' }
        $script:taskMenuItem.Header = if ($script:isTaskTrayExpanded) { '隐藏任务队列' } else { '显示任务队列' }
        $script:followMenuItem.IsChecked = Test-Path -LiteralPath (Join-Path $dataRoot 'autostart-enabled.flag')
    })
    $window.ContextMenu = $menu
}
Initialize-PetMenu

function Is-ButtonOrigin($origin, $boundary) {
    $node = $origin
    while ($null -ne $node -and $node -ne $boundary) {
        if ($node -is [Windows.Controls.Button]) { return $true }
        try { $node = [Windows.Media.VisualTreeHelper]::GetParent($node) } catch { break }
    }
    return $false
}
$beginDrag = {
    param($sender, $eventArgs)
    if ($eventArgs.ChangedButton -ne [Windows.Input.MouseButton]::Left) { return }
    if (Is-ButtonOrigin $eventArgs.OriginalSource $sender) { return }
    if ($sender -eq $petImage -and $eventArgs.ClickCount -eq 2) {
        Open-Codex
        $eventArgs.Handled = $true
        return
    }
    $cursor = [System.Windows.Forms.Cursor]::Position
    $dragPoint = Get-ScreenPointInDip $cursor.X $cursor.Y
    $script:dragStartX = $dragPoint.X
    $script:dragStartY = $dragPoint.Y
    $script:windowStartLeft = $window.Left
    $script:windowStartTop = $window.Top
    $script:isDragging = $true
    $script:dragCapture = $sender
    $null = $sender.CaptureMouse()
    $eventArgs.Handled = $true
}
$moveDrag = {
    param($sender, $eventArgs)
    if (-not $script:isDragging) { return }
    $cursor = [System.Windows.Forms.Cursor]::Position
    $dragPoint = Get-ScreenPointInDip $cursor.X $cursor.Y
    $dx = $dragPoint.X - $script:dragStartX
    $dy = $dragPoint.Y - $script:dragStartY
    Set-WindowPositionClamped ($script:windowStartLeft + $dx) ($script:windowStartTop + $dy) $true
    $absX = [math]::Abs($dx)
    $absY = [math]::Abs($dy)
    if ($absX -ge 8 -and $absX -ge ($absY * 0.80)) {
        if ($dx -gt 0) { Set-PetState 'running-right' } else { Set-PetState 'running-left' }
    } else {
        Set-PetState $script:basePetState
    }
    $eventArgs.Handled = $true
}
$endDrag = {
    param($sender, $eventArgs)
    if (-not $script:isDragging) { return }
    $script:isDragging = $false
    if ($null -ne $script:dragCapture) { $script:dragCapture.ReleaseMouseCapture() }
    $script:dragCapture = $null
    Set-PetState $script:basePetState
    Save-Position
    $eventArgs.Handled = $true
}
foreach ($surface in @($petImage, $headerDragArea)) {
    $surface.add_MouseLeftButtonDown($beginDrag)
    $surface.add_MouseMove($moveDrag)
    $surface.add_MouseLeftButtonUp($endDrag)
}

$window.add_Loaded({
    $window.UpdateLayout()
    try {
        $script:restoringSettings = $true
        Set-QuotaVisible $script:isQuotaVisible
        Set-TaskTrayExpanded $script:isTaskTrayExpanded
    } catch {} finally { $script:restoringSettings = $false }
    if ($ExpandedTest) { Set-QuotaVisible $true; Set-TaskTrayExpanded $true }
    Set-WindowPositionClamped $window.Left $window.Top $false
    Schedule-AutoUpdateCheck 1500
})

function Confirm-PetStartup {
    if ($script:startupReadyName -cnotmatch '^Local\\YanXiaoBei-Started-[0-9a-f]{32}$') { return }
    try {
        $ready = [Threading.EventWaitHandle]::OpenExisting($script:startupReadyName)
        try { $null = $ready.Set() } finally { $ready.Dispose() }
    } catch {} finally { $script:startupReadyName = $null }
}
$window.add_ContentRendered({
    Confirm-PetStartup
    if (-not $script:sessionMonitor) {
        try {
            Initialize-CodexWindowApi
            [YanXiaoBei.WindowActivation]::MonitorSession($true)
            $script:sessionMonitor = $true
        } catch {}
    }
})

$window.add_Closed({
    $script:bridgeSupervisor.Stopping = $true
    Save-Position
    Save-UiSettings
    $uiTimer.Stop()
    $updateTimer.Stop()
    $autoUpdateTimer.Stop()
    if ($script:installReady) { $script:installReady.Dispose() }
    if ($script:installProcess) { $script:installProcess.Dispose() }
    if ($null -ne $script:updateProcess) { try { if (-not $script:updateProcess.HasExited) { $script:updateProcess.Kill() } } catch {}; $script:updateProcess.Dispose() }
    $countdownTimer.Stop()
    $codexLifecycleTimer.Stop()
    $animationTimer.Stop()
    if ($script:sessionMonitor) { [YanXiaoBei.WindowActivation]::MonitorSession($false) }
    if ($script:verifiedDesktop) { $script:verifiedDesktop.Dispose() }
    if ($script:diagnosticsProcess) { $script:diagnosticsProcess.Dispose() }
    Stop-BridgeSupervisor $script:bridgeSupervisor
    try { $singleInstance.ReleaseMutex() } catch {}
    $singleInstance.Dispose()
})

$null = $window.ShowDialog()
