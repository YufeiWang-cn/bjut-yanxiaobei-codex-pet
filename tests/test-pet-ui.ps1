param([string]$AppRoot = (Join-Path $PSScriptRoot '..\windows-companion'))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework,PresentationCore,WindowsBase,System.Windows.Forms
$AppRoot = (Resolve-Path -LiteralPath $AppRoot).Path
. (Join-Path $appRoot 'Runtime.ps1')
$outputRoot = Join-Path $PSScriptRoot '..\.test-output'
$null = New-Item -ItemType Directory -Path $outputRoot -Force
$dataRoot = $outputRoot
$tokens=$null; $parseErrors=$null
$ast=[System.Management.Automation.Language.Parser]::ParseFile((Join-Path $AppRoot 'CodexQuotaPet.ps1'),[ref]$tokens,[ref]$parseErrors)
if($parseErrors.Count){throw ($parseErrors | Out-String)}
$functions=@('Brush','Get-TaskVisual','Update-TaskList','Apply-PetSnapshot','Test-PetSnapshotFresh','Set-ActivityOffline','Format-TaskCount','Update-TaskSummary','Set-WindowPositionClamped','Set-TaskTrayExpanded','Update-PetLayout','Set-QuotaVisible','Save-UiSettings','Get-CodexThreadUri','Initialize-PetMenu','Update-PetLanguage','Initialize-PanelActions','Is-ButtonOrigin')
$functions+=@('RemainingColor','Format-Countdown','Set-QuotaBar','Update-Countdowns','Apply-Snapshot')
$functions+=@('Read-UiSettings','Request-BridgeUpdate','Get-BridgeErrorHint','Update-BridgePanel')
foreach($name in $functions){
    $definition=$ast.Find({param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq $name},$true)
    if(!$definition){throw "Missing function: $name"}
    . ([scriptblock]::Create($definition.Extent.Text))
}
function Assert($condition,[string]$message){if(!$condition){throw $message}}
[xml]$xaml=Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $AppRoot 'MainWindow.xaml')
$window=[Windows.Markup.XamlReader]::Load([System.Xml.XmlNodeReader]::new($xaml))
$realWindow=$window
foreach($name in @('FiveHourMeter','ProWeeklyNote','FiveHourValue','FiveHourReset','FiveHourBar','WeeklyValue','WeeklyReset','WeeklyBar','ResetCreditValue','TaskListPanel','TaskTrayCount','TaskTrayEmpty','TaskTray','TaskToggleButton','TaskSummary','StateLabel','StateDot','PetCaption','PetImage','QuotaBubble','RefreshButton','ClearReadyButton','TaskTrayCollapseButton','CloseButton','StatusText')){
    Set-Variable -Name $name -Value $window.FindName($name)
}
function Set-PetState([string]$name){$script:testPetState=$name}
function Open-Codex([string]$threadId=''){$script:openedThread=$threadId; $script:openCount++}
$settingsPath=Join-Path $outputRoot 'test-ui-settings.json'
function Save-Position { $script:testPositionSaved = $true }
function Send-BridgeCommand([string]$command) { $script:sentCommand = $command }
$script:uiOptions=@{}
$script:scalePercent=100
$script:hideTaskTitles=$false
[IO.File]::WriteAllText($settingsPath,'{"quotaVisible":true,"tasksVisible":false,"notifyCompletion":true,"futurePref":17}')
Read-UiSettings
Assert (!$script:hideTaskTitles -and $script:scalePercent -eq 100) 'Legacy profile changed defaults'
$script:isQuotaVisible=$true
$script:isTaskTrayExpanded=$false
$script:testArea=[pscustomobject]@{Left=0;Top=0;Right=1536;Bottom=832}
function Get-WorkAreaInDip([bool]$followCursor){return $script:testArea}
$caseCount=0
foreach($area in @(
    @{Left=0;Top=0;Right=1536;Bottom=832},
    @{Left=-1920;Top=-120;Right=0;Bottom=920},
    @{Left=1920;Top=0;Right=3840;Bottom=1040}
)){
    $script:testArea=[pscustomobject]$area
    foreach($height in @(180,344)){
        foreach($point in @(@(-100000,-100000),@(100000,100000),@(-100000,100000),@(100000,-100000),@(800,200))){
            $window=[pscustomobject]@{Left=0;Top=0;Width=344;Height=$height;ActualWidth=344;ActualHeight=$height}
            Set-WindowPositionClamped $point[0] $point[1] $false
            Assert ($window.Left -ge $area.Left -and $window.Top -ge $area.Top) 'Top/left escaped work area'
            Assert ($window.Left+344 -le $area.Right -and $window.Top+$height -le $area.Bottom) 'Bottom/right escaped work area'
            $caseCount++
        }
    }
}
$window=$realWindow
$collapsedWindowHeight=180.0; $expandedWindowHeight=344.0
$script:testArea=[pscustomobject]@{Left=0;Top=0;Right=1536;Bottom=832}
$window.Left=1200; $window.Top=650
Set-TaskTrayExpanded $true
Assert ($window.Height -eq 344 -and $taskTray.Visibility -eq 'Visible') 'Expansion failed'
Assert ($window.Top + $window.Height -le 832) 'Expanded tray escaped bottom edge'
Set-TaskTrayExpanded $false
Assert ($window.Height -eq 180 -and $taskTray.Visibility -eq 'Collapsed') 'Collapse failed'
Set-QuotaVisible $false
Assert ($window.Width -eq 128 -and $quotaBubble.Visibility -eq 'Collapsed') 'Pet-only layout failed'
Set-TaskTrayExpanded $true
Assert ($window.Width -eq 344 -and $quotaBubble.Visibility -eq 'Collapsed' -and $taskTray.Visibility -eq 'Visible') 'Queue must work without quota bubble'
Initialize-PanelActions
Set-QuotaVisible $true
$closeButton.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Button]::ClickEvent))
Assert (!$script:isQuotaVisible -and $script:isTaskTrayExpanded) 'Bubble close changed task visibility'
$saved=Get-Content -Raw -Encoding UTF8 -LiteralPath $settingsPath | ConvertFrom-Json
Assert (!$saved.quotaVisible -and $saved.tasksVisible) 'Visibility preferences not persisted'
Update-PetLanguage 'zh-CN'
Initialize-PetMenu
Assert (@($window.ContextMenu.Items | Where-Object { $_ -is [Windows.Controls.MenuItem] -and $_.Header -eq '使用说明' }).Count -eq 1) 'Usage guide menu item missing'
$menuLabels=@($window.ContextMenu.Items | Where-Object { $_ -is [Windows.Controls.MenuItem] } | ForEach-Object Header)
Assert ($menuLabels -notcontains '卸载燕小北…') 'Uninstall action must not be exposed in the pet menu'
Assert ($menuLabels -contains '跟随 Codex 启动') 'Follow Codex menu label is incorrect'
$middle=@('刷新额度与状态','重新连接数据服务','清除完成 / 错误提醒','显示设置','语言 / Language','使用说明','运行诊断','检查更新')
Assert ($menuLabels -contains '运行诊断') 'Diagnostics action missing'
for($i=0;$i -lt $middle.Count-1;$i++){
    Assert ([Array]::IndexOf($menuLabels,$middle[$i]) -lt [Array]::IndexOf($menuLabels,$middle[$i+1])) 'Middle menu order is incorrect'
}
$window.ContextMenu.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.ContextMenu]::OpenedEvent))
Assert ($quotaMenuItem.Header -eq '显示额度气泡') 'Hidden quota menu label incorrect'
$reconnectMenu=$window.ContextMenu.Items | Where-Object Header -EQ '重新连接数据服务'
$displayMenu=$window.ContextMenu.Items | Where-Object Header -EQ '显示设置'
$privacyMenu=$displayMenu.Items | Where-Object Header -EQ '隐藏任务标题'
$zoomMenu=$displayMenu.Items | Where-Object Header -EQ '桌宠缩放'
Assert ($privacyMenu.IsCheckable -and !$privacyMenu.IsChecked -and $zoomMenu.Items.Count -eq 3) 'Missing display preferences'
$reconnectMenu.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.MenuItem]::ClickEvent))
Assert ($script:sentCommand -eq 'reconnect' -and $statusText.Text -match '重新连接') 'Manual reconnect did not reach data bridge'
$script:statusUntilUtc=[DateTimeOffset]::MinValue
$quotaMenuItem.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.MenuItem]::ClickEvent))
Assert $script:isQuotaVisible 'Context menu did not restore quota'
$taskMenuItem.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.MenuItem]::ClickEvent))
Assert (!$script:isTaskTrayExpanded) 'Context menu did not hide queue'
$threadId='00000000-0000-4000-8000-000000000001'
Assert ((Get-CodexThreadUri $threadId) -eq ('codex://threads/'+$threadId)) 'Incorrect official deep link'
foreach($badId in @('', 'x;calc.exe', '../settings', 'codex://settings', 'bad-id')){
    $rejected=$false
    try { $null=Get-CodexThreadUri $badId } catch { $rejected=$true }
    Assert $rejected 'Unsafe task ID accepted'
}
$dragAssignment=$ast.Find({param($node) $node -is [System.Management.Automation.Language.AssignmentStatementAst] -and $node.Left.Extent.Text -eq '$beginDrag'},$true)
. ([scriptblock]::Create($dragAssignment.Extent.Text))
$clickArgs=[pscustomobject]@{ChangedButton=[Windows.Input.MouseButton]::Left;ClickCount=2;OriginalSource=$petImage;Handled=$false}
& $beginDrag $petImage $clickArgs
Assert ($script:openCount -eq 1 -and $clickArgs.Handled) 'Double-click did not open Codex'
$items=@(
    [pscustomobject]@{id=$threadId;title='等待你的确认';state='waiting';label='需要确认';kind='codex';kindLabel='Codex';updatedAt=1},
    [pscustomobject]@{id='failed';title='出现错误的任务';state='failed';label='出错';kind='codex';kindLabel='Codex';updatedAt=1},
    [pscustomobject]@{id='ready';title='桌宠界面检查已完成';state='ready';label='已完成';kind='codex';kindLabel='Codex';updatedAt=1},
    [pscustomobject]@{id='active';title='很长的中文任务名称会显示省略号且不挤压状态';state='active';label='执行中';kind='codex';kindLabel='Codex';updatedAt=1}
)
Update-TaskList $items
Assert ($taskListPanel.Children.Count -eq 4) 'Task count incorrect'
$firstRow=$taskListPanel.Children[0]
Assert ($firstRow.Content.Children[1].Text -eq 'Codex · 等待你的确认') 'Codex task kind is not visible'
$firstRow.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Button]::ClickEvent))
Assert ($script:openedThread -eq $threadId) 'Task row did not navigate to its own thread'
$items[0].updatedAt=2
Update-TaskList $items
Assert ([object]::ReferenceEquals($firstRow,$taskListPanel.Children[0])) 'Unchanged list was rebuilt'
$privacyMenu.IsChecked=$true
$privacyMenu.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.MenuItem]::ClickEvent))
foreach($index in 0..3) {
    $row=$taskListPanel.Children[$index]
    $label='任务 '+($index+1)
    Assert ($row.Content.Children[1].Text -eq ('Codex · '+$label)) 'Hidden task title visible or misnumbered'
    Assert ($row.ToolTip.Contains($label) -and !$row.ToolTip.Contains($items[$index].title)) 'Hidden title leaked to tooltip'
    $accessible=[Windows.Automation.AutomationProperties]::GetName($row)
    Assert ($accessible.Contains($label) -and !$accessible.Contains($items[$index].title)) 'Hidden title leaked to accessibility'
}
$script:openedThread=$null
$taskListPanel.Children[0].RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Button]::ClickEvent))
Assert ($script:openedThread -eq $threadId) 'Hidden tasks lost thread navigation'
$saved=Get-Content -Raw -Encoding UTF8 -LiteralPath $settingsPath | ConvertFrom-Json
Assert ($saved.hideTaskTitles -and $saved.notifyCompletion -and $saved.futurePref -eq 17) 'Other settings lost when hiding titles'
$privacyMenu.IsChecked=$false
$privacyMenu.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.MenuItem]::ClickEvent))
$firstRow=$taskListPanel.Children[0]
Assert ($firstRow.Content.Children[1].Text -eq 'Codex · 等待你的确认') 'Original title not restored'
$items[0].state='active'; $items[0].label='执行中'
Update-TaskList $items
Assert (![object]::ReferenceEquals($firstRow,$taskListPanel.Children[0])) 'Changed state was not refreshed'
Update-TaskList @()
Assert ($taskListPanel.Children.Count -eq 0 -and $taskTrayEmpty.Visibility -eq 'Visible') 'Empty state failed'
$items[0].state='waiting'; $items[0].label='需要确认'
$snapshot=[pscustomobject]@{petState='waiting';label='需要确认';counts=[pscustomobject]@{total=4;active=2;running=1;waiting=1;ready=1;failed=1};tasks=$items}
Apply-PetSnapshot $snapshot
Assert ($script:testPetState -eq 'waiting' -and $taskSummary.ToolTip -match '任务 4' -and $window.FindName('TaskTotalValue').Text -eq '4') 'State summary failed'
Assert (Test-PetSnapshotFresh ([pscustomobject]@{fetchedAt=100}) $false 110) 'Fresh heartbeat rejected'
Assert (!(Test-PetSnapshotFresh ([pscustomobject]@{fetchedAt=100}) $false 116)) 'Stale heartbeat accepted'
Assert (!(Test-PetSnapshotFresh ([pscustomobject]@{fetchedAt=100}) $true 100)) 'Exited bridge still treated as live'
Assert (!(Test-PetSnapshotFresh $null $false 100)) 'Missing snapshot treated as live'
Set-ActivityOffline
Assert ($script:testPetState -eq 'idle' -and $petCaption.Text -eq '状态离线') 'Disconnected animation still thinking'
Assert ($window.FindName('TaskRunningValue').Text -eq '--' -and $taskListPanel.Children.Count -eq 0) 'Stale task counts/list still shown'
$script:isDragging=$true; $script:testPetState='running-left'
Set-ActivityOffline
Assert ($script:testPetState -eq 'running-left' -and $script:basePetState -eq 'idle') 'Offline check interrupted drag'
$script:isDragging=$false
Apply-PetSnapshot $snapshot
Assert ($script:testPetState -eq 'waiting' -and $window.FindName('TaskTotalValue').Text -eq '4' -and $taskListPanel.Children.Count -eq 4) 'Reconnection failed to restore current tasks'
Assert ($taskTrayEmpty.Text -eq '暂时没有活动任务') 'Offline placeholder survived reconnection'
Apply-PetSnapshot ([pscustomobject]@{petState='idle';label='空闲中';counts=[pscustomobject]@{total=0;active=0;running=0;waiting=0;ready=0;failed=0};tasks=@()})
Assert ($taskListPanel.Children.Count -eq 0 -and $taskTrayCount.Text -eq '0 项' -and $taskTrayEmpty.Visibility -eq 'Visible') 'Deleted session left a clickable row'
foreach ($key in @('TaskTotalValue','TaskRunningValue','TaskWaitingValue','TaskReadyValue')) {
    Assert ($window.FindName($key).Text -eq '0') "Deleted session counted in $key"
}
Apply-PetSnapshot $snapshot
Set-TaskTrayExpanded $true
foreach($name in @('FiveHourMeter','ProWeeklyNote','FiveHourValue','FiveHourReset','FiveHourBar','WeeklyValue','WeeklyReset','WeeklyBar','ResetCreditValue')){
    Set-Variable -Name $name -Value $window.FindName($name)
}
$quotaState=@{FiveHourResetAt=$null;WeeklyResetAt=$null;ResetCreditExpiresAt=$null}
$soon=[DateTimeOffset]::UtcNow.AddHours(3).ToUnixTimeSeconds()
$later=[DateTimeOffset]::UtcNow.AddDays(5).ToUnixTimeSeconds()
Apply-Snapshot @{primary=@{windowDurationMins=10080;usedPercent=1}}
Assert ($fiveHourValue.Text -eq '--% 剩余') 'Legacy unclassified cache flashed in 5H'
Apply-Snapshot @{windowLayout='5h-7d';planType='plus';primary=@{usedPercent=0;resetsAt=$soon};secondary=@{usedPercent=100;resetsAt=$later}}
Assert ($fiveHourValue.Text -eq '100% 剩余' -and $weeklyValue.Text -eq '0% 剩余') 'Full / exhausted windows were treated as unknown'
Assert ($fiveHourBar.Width -gt 0 -and $weeklyBar.Width -eq 0 -and $null -ne $fiveHourReset.ToolTip) 'Quota controls not populated'
Assert ($statusText.Text -clike 'PLUS 额度*') 'Plus status changed'
$moment=[DateTimeOffset]::FromUnixTimeMilliseconds([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())
$panelState=@{quota=@{windowLayout='5h-7d';planType='plus';fetchedAtMs=$moment.ToUnixTimeMilliseconds()}}
$threadsError=@{scope='threads';message='Codex 会话列表超时，正在重试'}
$panelState.error=$threadsError
Update-BridgePanel $panelState
Assert ($statusText.Text -clike 'PLUS 额度*' -and !$script:hadBridgeError -and !$statusText.ToolTip) 'Thread timeout replaced quota'
Assert ($taskTrayCount.ToolTip -match '会话列表更新较慢' -and $taskTrayEmpty.Text -eq $taskTrayCount.ToolTip) 'Thread hint missing from tasks'
$reconnect=@{scope='bridge';code='THREAD_LIST_TIMEOUT';retryable=$true;message='network PRIVATE'}
$panelState.error=$reconnect
Update-BridgePanel $panelState
Assert ($statusText.Text -clike 'PLUS 额度*' -and !$statusText.ToolTip -and $taskTrayCount.ToolTip -eq '会话列表更新较慢，正在重试') 'Coded thread reconnect affected quota'
$panelState.error=@{scope='threads';code='THREAD_LIST_FAILED';message='timeout PRIVATE'}
Update-BridgePanel $panelState
Assert ($taskTrayCount.ToolTip -match '任务读取失败' -and !$statusText.ToolTip) 'Thread failure parsed from message'
$panelState.error=@{scope='bridge';code='BRIDGE_INIT_TIMEOUT';message='会话列表持续超时 network PRIVATE'}
Update-BridgePanel $panelState
Assert ($statusText.Text -eq '数据服务中断，正在自动重连…' -and !$taskTrayCount.ToolTip) 'Legacy words overrode bridge code'
$panelState.error=@{scope='quota';code='QUOTA_TIMEOUT';message='connection timeout PRIVATE'}
Update-BridgePanel $panelState
Assert ($statusText.Text -eq '额度查询超时，请稍后刷新') 'Coded quota timeout parsed from message'
$panelState.error=@{scope='quota';message='Codex 额度查询超时，正在重试 PRIVATE'}
Update-BridgePanel $panelState
Assert ($statusText.Text -match '额度查询超时' -and $statusText.ToolTip -notmatch '网络|代理|PRIVATE') 'Generic timeout blamed network'
$panelState.error=@{scope='bridge';code='BRIDGE_DISCONNECTED';message='read ECONNRESET PRIVATE'}
Update-BridgePanel $panelState
Assert ($statusText.Text -eq '数据服务中断，正在自动重连…') 'Local pipe failure mistaken for a network failure'
$panelState.error=@{scope='quota';message='ECONNRESET PRIVATE'}
Update-BridgePanel $panelState
Assert ($statusText.Text -match '网络' -and $statusText.ToolTip -notmatch 'PRIVATE') 'Network error not safely surfaced'
$oldRetry=@{scope='bridge';message='Codex 会话列表持续超时，正在自动重连'}
foreach ($errorInfo in $threadsError,$oldRetry,$reconnect,$null) {
    $panelState.error=$errorInfo
    Update-BridgePanel $panelState
    Update-Countdowns $moment
    Assert ($script:hadBridgeError -and $statusText.Text -match '网络') 'Thread retry or heartbeat cleared unresolved quota error'
}
$panelState.error=$threadsError
$panelState.quota.fetchedAtMs++
Update-BridgePanel $panelState
Assert ($statusText.Text -clike 'PLUS 额度*' -and !$script:hadBridgeError -and !$statusText.ToolTip) 'New quota did not recover independently'
$panelState.error=$null
Update-BridgePanel $panelState
Assert (!$taskTrayCount.ToolTip -and $taskTrayEmpty.Text -eq '暂时没有活动任务') 'Thread hint survived recovery'
Apply-Snapshot @{windowLayout='5h-7d';planType='plus';fetchedAtMs=$moment.ToUnixTimeMilliseconds()}
Update-Countdowns ($moment.AddSeconds(23))
Assert ($statusText.Text -match '23 秒前更新') 'Quota timer did not advance'
Update-Countdowns ($moment.AddSeconds(151))
Assert ($statusText.Text -match '已过期') 'Stale quota not identified'
Update-Countdowns ($moment.AddSeconds(3599))
Assert ($statusText.Text -match '已过期 · 59 分钟前') 'Stale quota before hour boundary'
Update-Countdowns ($moment.AddSeconds(3600))
Assert ($statusText.Text -ceq ('已过期 · PLUS · {0:MM-dd HH:mm}' -f $moment.ToLocalTime())) 'Expiry marker lost at the hour boundary'
Update-Countdowns ($moment.AddSeconds(-6))
Assert ($statusText.Text -match '请核对系统时间') 'Future quota incorrectly marked fresh'
$script:hadBridgeError=$true
$statusText.Text='数据服务中断'
Request-BridgeUpdate 'reconnect'
Update-Countdowns ($moment.AddSeconds(200))
Set-QuotaVisible $false
Set-QuotaVisible $true
Assert ($statusText.Text -eq '数据服务中断') 'Error overwritten by reconnect, timer or reopening'
$script:hadBridgeError=$false
Request-BridgeUpdate 'refresh'
Update-Countdowns $moment
Assert ($statusText.Text -eq '正在刷新…') 'Temporary status overwritten by timer'
$script:statusUntilUtc=[DateTimeOffset]::MinValue
Assert ($fiveHourMeter.Visibility -eq 'Visible' -and $proWeeklyNote.Visibility -eq 'Collapsed') 'Pro badge shown for Plus'
$proSample=@{windowLayout='5h-7d';planType='prolite';planLabel='Pro 100';proWeeklyOnly=$true;primary=$null;secondary=@{windowDurationMins=10080;usedPercent=77;resetsAt=$later}}
Apply-Snapshot $proSample
Update-Countdowns
Set-QuotaVisible $false
Set-QuotaVisible $true
Update-Countdowns
Assert ($statusText.Text -clike 'Pro 100 额度*') 'Internal Pro plan ID leaked into status'
Assert ($fiveHourMeter.Visibility -eq 'Hidden' -and $proWeeklyNote.Visibility -eq 'Visible') 'Weekly Pro note lost after timer or reopening'
Assert ($proWeeklyNote.ToolTip -match '7D') 'Weekly Pro needs an explanation'
Assert ($fiveHourValue.Text -eq '--% 剩余' -and $fiveHourBar.Width -eq 0 -and $fiveHourReset.Text -eq '时间未知' -and $null -eq $fiveHourReset.ToolTip) 'Old 5H quota survived plan change'
Assert ($weeklyValue.Text -eq '23% 剩余' -and $weeklyBar.Width -gt 0 -and $weeklyReset.Text -match '天' -and $weeklyReset.ToolTip -match '每周') 'Weekly-only quota or reset missing'
function Select-TestLanguage([string]$language) {
    $submenu = @($window.ContextMenu.Items | Where-Object Header -eq '语言 / Language')
    Assert ($submenu.Count -eq 1 -and $submenu[0].Items.Count -eq 2) 'Language menu missing'
    $entry = @($submenu[0].Items | Where-Object Tag -eq $language)[0]
    $entry.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.MenuItem]::ClickEvent))
    Assert ($script:petLanguage -ceq $language) 'Language menu selection failed'
}
$settingsParent = Join-Path $outputRoot ('ps-settings-' + [guid]::NewGuid().ToString('N'))
$null = [IO.Directory]::CreateDirectory($settingsParent)
$originalSettings = $settingsPath
$settingsPath = Join-Path $settingsParent 'ui-settings.json'
try {
    Assert ((Get-CompanionLanguage $settingsParent) -eq 'zh-CN') 'Missing locale should default to Chinese'
    foreach ($pair in $script:petStrings.GetEnumerator()) {
        Assert ($pair.Value.Count -eq 2 -and $pair.Value[0] -and $pair.Value[1]) "Missing translation for $($pair.Key)"
        Assert ($pair.Value[1] -notmatch '[\u4e00-\u9fff]') "Chinese text in English catalogue at $($pair.Key)"
        $left = [regex]::Matches($pair.Value[0],'\{\d[^}]*\}') | ForEach-Object Value
        $right = [regex]::Matches($pair.Value[1],'\{\d[^}]*\}') | ForEach-Object Value
        Assert (($left -join '|') -ceq ($right -join '|')) "Formatting mismatch for $($pair.Key)"
    }
    [IO.File]::WriteAllText($settingsPath,'{"language":"en-US"}')
    Assert ((Get-CompanionLanguage $settingsParent) -eq 'zh-CN') 'Unknown locale should default to Chinese'
    [IO.File]::WriteAllText($settingsPath,'{"language":["en"]}')
    Assert ((Get-CompanionLanguage $settingsParent) -eq 'zh-CN') 'Invalid locale type was accepted'
    Apply-PetSnapshot $snapshot
    $commandBefore = $script:sentCommand
    $oldScale = $script:scalePercent
    $root = $window.Content
    Select-TestLanguage 'en'
    $saved = [IO.File]::ReadAllText($settingsPath) | ConvertFrom-Json
    Assert ((Get-CompanionLanguage $settingsParent) -ceq 'en' -and $saved.notifyCompletion -and $saved.futurePref -eq 17) 'Language preference lost or changed EXE preferences'
    Assert ($saved.scalePercent -eq $oldScale -and $saved.tasksVisible -eq $script:isTaskTrayExpanded -and $saved.quotaVisible -eq $script:isQuotaVisible) 'Language switch changed layout'
    Assert ($script:sentCommand -eq $commandBefore -and $script:testPetState -eq 'waiting' -and $petCaption.Text -ceq 'Waiting') 'Language switch mutated bridge or task state'
    Assert ($taskSummary.ToolTip -match 'Tasks 4' -and $taskListPanel.Children.Count -eq 4) 'Running task list was lost'
    Assert ($taskListPanel.Children[0].ToolTip -match '等待你的确认' -and $taskListPanel.Children[0].ToolTip -match 'Click to open') 'Translated user title or untranslated tooltip'
    Assert ($taskListPanel.Children[0].Content.Children[2].Child.Text -ceq 'Waiting') 'English task state missing'
    Assert ($weeklyValue.Text -eq '23% left' -and $weeklyReset.ToolTip -like 'Weekly*' -and $window.FindName('ProUnlimitedLabel').Text -ceq 'No 5H limit') 'Language switch reset quota or missed Pro translation'
    Assert ($window.Title -match 'YanXiaoBei' -and $window.FindName('ProductTitle').Text -ceq 'YanXiaoBei' -and $window.FindName('ActivityTitle').Text -ceq 'Task activity') 'WPF labels not translated'
    Assert ($window.ContextMenu.Items.Header -contains 'Run diagnostics' -and $window.ContextMenu.Items.Header -contains 'Check for updates') 'English context menu incomplete'
    foreach ($percent in 80,100,120) {
        $script:scalePercent = $percent
        Update-PetLayout
        Update-TaskSummary 9999 9999 9999 9999 9999
        $root.Measure([Windows.Size]::new($window.Width,$window.Height))
        $root.Arrange([Windows.Rect]::new(0,0,$window.Width,$window.Height))
        $root.UpdateLayout()
        foreach ($name in 'Total','Running','Waiting','Ready') {
            $cell = $window.FindName('Task' + $name + 'Cell')
            $max = $cell.ActualWidth
            $cell.Measure([Windows.Size]::new([double]::PositiveInfinity,24))
            Assert ($max -gt 0 -and $cell.DesiredSize.Width -le $max+1) "English text clipped at $percent% in $name"
        }
    }
    $script:scalePercent = $oldScale
    Update-PetLayout
    $script:lastPetVisualKey = $null
    Apply-PetSnapshot $snapshot
    Set-ActivityOffline
    Update-BridgePanel @{error=@{scope='quota';code='QUOTA_TIMEOUT'}}
    Assert ($statusText.Text -like '*timed out*' -and $petCaption.Text -eq 'Offline') 'English error presentation missing'
    Select-TestLanguage 'zh-CN'
    Assert ($statusText.Text -match '额度查询超时' -and $petCaption.Text -eq '状态离线') 'Switch lost quota issue or showed stale tasks'
    Assert ((Get-CompanionLanguage $settingsParent) -ceq 'zh-CN') 'Chinese preference not persisted'
    Apply-PetSnapshot $snapshot
    $script:hadBridgeError=$false
    $script:quotaErrorHint=$null
    $statusText.ToolTip=$null
    'PASS: script language menu, settings round trip, 80/100/120% English layout, Pro and offline state'
} finally {
    if ([IO.File]::Exists($settingsPath)) { [IO.File]::Delete($settingsPath) }
    [IO.Directory]::Delete($settingsParent)
    $settingsPath=$originalSettings
}
Apply-Snapshot @{windowLayout='5h-7d';planType='pro';primary=@{usedPercent=62;resetsAt=$soon};secondary=$null}
Assert ($fiveHourMeter.Visibility -eq 'Visible' -and $proWeeklyNote.Visibility -eq 'Collapsed' -and $fiveHourBar.Width -gt 0 -and $fiveHourReset.ToolTip -match '5 小时') 'Real 5H window did not restore meter'
Assert ($fiveHourValue.Text -eq '38% 剩余' -and $weeklyValue.Text -eq '--% 剩余' -and $weeklyBar.Width -eq 0 -and $null -eq $weeklyReset.ToolTip) 'Old weekly quota survived a 5H-only read'
Apply-Snapshot @{windowLayout='5h-7d';primary=@{usedPercent=$null}}
Assert ($fiveHourValue.Text -eq '--% 剩余' -and $fiveHourBar.Width -eq 0) 'Unknown usage became 100%'
Apply-Snapshot @{windowLayout='5h-7d';planType='pro';primary=$null;secondary=$null}
Assert ($proWeeklyNote.Visibility -eq 'Collapsed' -and $fiveHourMeter.Visibility -eq 'Visible') 'Missing data implied Pro had no 5H limit'
'PASS: WPF quota snapshots, old cache, plan transition, absent windows, reset tooltips and 0/100 percent'
$stale=[DateTimeOffset]::UtcNow.AddHours(-2)
Apply-Snapshot @{windowLayout='5h-7d';planType='promax';planLabel='Pro 500';fetchedAt=$stale.ToUnixTimeSeconds()}
Assert ($statusText.Text -ceq ('已过期 · Pro 500 · {0:MM-dd HH:mm}' -f $stale.ToLocalTime())) 'Long status does not show expiry and local update time'
$window.FindName('FiveHourValue').Text='100% 剩余'
$window.FindName('FiveHourReset').Text='4小时59分'
$window.FindName('WeeklyValue').Text='100% 剩余'
$window.FindName('WeeklyReset').Text='6天23小时'
$reset=$window.FindName('ResetCreditValue'); $reset.Text='重置 ×999'
$bitmap=[Windows.Media.Imaging.BitmapImage]::new([uri](Join-Path $AppRoot 'frames\waiting\00.png'))
$petImage.Source=$bitmap
$root=$window.Content
$root.Measure([Windows.Size]::new(344,344))
$root.Arrange([Windows.Rect]::new(0,0,344,344))
$root.UpdateLayout()
$face=[Windows.Media.Typeface]::new($statusText.FontFamily,$statusText.FontStyle,$statusText.FontWeight,$statusText.FontStretch)
$measured=[Windows.Media.FormattedText]::new($statusText.Text,[Globalization.CultureInfo]::CurrentCulture,$statusText.FlowDirection,$face,$statusText.FontSize,$statusText.Foreground)
Assert ($measured.Width -le $statusText.ActualWidth) 'Pro tier and update time clipped beside reset count'
$center=$reset.TranslatePoint([Windows.Point]::new($reset.ActualWidth/2,$reset.ActualHeight/2),$reset.Parent)
Assert ([math]::Abs($center.X-$reset.Parent.ActualWidth/2) -le 1) 'Reset badge not horizontally centered'
Assert ([math]::Abs($center.Y-$reset.Parent.ActualHeight/2) -le 1) 'Reset badge not vertically centered'
foreach($textName in @('FiveHourValue','FiveHourReset','WeeklyValue','WeeklyReset','StateLabel','ResetCreditValue')){
    $control=$window.FindName($textName)
    Assert ($control.ActualHeight -ge $control.FontSize*1.3) ('Text row is too short: '+$textName)
    $point=$control.TranslatePoint([Windows.Point]::new(0,0),$quotaBubble)
    Assert ($point.Y+$control.ActualHeight -le $quotaBubble.ActualHeight) ('Text below bubble: '+$textName)
}
foreach($pair in @(@('FiveHourValue','FiveHourReset'),@('WeeklyValue','WeeklyReset'))){
    $left=$window.FindName($pair[0]); $right=$window.FindName($pair[1])
    $edge=$left.TranslatePoint([Windows.Point]::new($left.ActualWidth,0),$quotaBubble)
    $start=$right.TranslatePoint([Windows.Point]::new(0,0),$quotaBubble)
    Assert ($edge.X -le $start.X+1) 'Quota percentage overlaps countdown'
}
$render=[Windows.Media.Imaging.RenderTargetBitmap]::new(344,344,96,96,[Windows.Media.PixelFormats]::Pbgra32)
$render.Render($root)
$encoder=[Windows.Media.Imaging.PngBitmapEncoder]::new()
$encoder.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($render))
$stream=[IO.File]::Create((Join-Path $outputRoot 'pet-ui-regression.png'))
try{$encoder.Save($stream)}finally{$stream.Dispose()}
$proSample.fetchedAt=[DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$proSample.resetCredits=@{availableCount=2}
Set-TaskTrayExpanded $false
$root.Measure([Windows.Size]::new(344,180))
$root.Arrange([Windows.Rect]::new(0,0,344,180))
Apply-Snapshot $proSample
$root.UpdateLayout()
$noteText=@($proWeeklyNote.Child.Children | Where-Object {$_ -is [Windows.Controls.TextBlock]})
Assert ($noteText[0].Text -eq '无 5H 限制' -and $noteText[1].Text -eq '计入周额度') 'Pro row copy unclear'
foreach($label in $noteText){
    Assert ($label.ActualWidth -ge $label.DesiredSize.Width -and $label.ActualHeight -ge $label.FontSize*1.3) 'Clipped Pro label'
}
Assert ($proWeeklyNote.ActualWidth -ge 180 -and $weeklyBar.Width -gt 0) 'Quota note or weekly bar did not fit'
foreach ($percent in @(80,120,100)) {
    $choice=$zoomMenu.Items | Where-Object Tag -EQ $percent
    $choice.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.MenuItem]::ClickEvent))
    $factor=$percent / 100.0
    Assert ($window.Width -eq [math]::Ceiling(344*$factor) -and $window.Height -eq [math]::Ceiling(180*$factor)) 'Collapsed scale incorrect'
    Assert ($choice.IsChecked -and @($zoomMenu.Items|Where-Object IsChecked).Count -eq 1) 'Zoom selection not exclusive'
    Set-TaskTrayExpanded $true
    Assert ($window.Height -eq [math]::Ceiling(344*$factor)) 'Expanded scale incorrect'
    Assert ($window.Left+$window.Width -le $script:testArea.Right -and $window.Top+$window.Height -le $script:testArea.Bottom) 'Zoom escaped work area'
    $root.Measure([Windows.Size]::new($window.Width,$window.Height))
    $root.Arrange([Windows.Rect]::new(0,0,$window.Width,$window.Height))
    $root.UpdateLayout()
    Assert ($root.LayoutTransform.Value.M11 -eq $factor -and $proWeeklyNote.ActualWidth -ge 180) 'Scaled content clipped'
    Set-TaskTrayExpanded $false
    Set-QuotaVisible $false
    Assert ($window.Width -eq [math]::Ceiling(128*$factor)) 'Pet-only scale incorrect'
    Set-QuotaVisible $true
    $saved=Get-Content -Raw -Encoding UTF8 -LiteralPath $settingsPath|ConvertFrom-Json
    Assert ($saved.scalePercent -eq $percent -and $saved.notifyCompletion -and $script:testPositionSaved) 'Scale or position not persisted'
}
$root.Measure([Windows.Size]::new(344,180))
$root.Arrange([Windows.Rect]::new(0,0,344,180))
$root.UpdateLayout()
[IO.File]::WriteAllText($settingsPath,'{"scalePercent":120,"hideTaskTitles":true,"tasksVisible":true,"quotaVisible":false}')
Read-UiSettings
Assert ($script:scalePercent -eq 120 -and $script:hideTaskTitles -and $script:isTaskTrayExpanded -and !$script:isQuotaVisible) 'EXE display options not restored'
'PASS: title privacy, reconnect command, quota age, transient and error states, EXE preferences and zoom bounds'
$preview=[Windows.Media.Imaging.RenderTargetBitmap]::new(688,360,192,192,[Windows.Media.PixelFormats]::Pbgra32)
$preview.Render($root)
$encoder=[Windows.Media.Imaging.PngBitmapEncoder]::new()
$encoder.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($preview))
$stream=[IO.File]::Create((Join-Path $outputRoot 'pet-ui-pro.png'))
try{$encoder.Save($stream)}finally{$stream.Dispose()}
'PASS: Pro weekly-only layout, countdown refresh, reopen, meter restoration and pet-ui-pro.png'
"PASS: $caseCount boundary cases; independent visibility and persistence; context menu; close only quota; double-click; per-row navigation; ID validation; four states; stable rows; font bounds and reset centering; rendered pet-ui-regression.png"
