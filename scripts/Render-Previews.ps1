param(
    [string]$OutputDirectory,
    [ValidateSet('zh-CN','en')][string]$Language = 'zh-CN'
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework,PresentationCore,WindowsBase
$repoRoot = Split-Path -Parent $PSScriptRoot
$appRoot = Join-Path $repoRoot 'windows-companion'
. (Join-Path $appRoot 'Runtime.ps1')
$script:scalePercent = 100
$english = $Language -eq 'en'
if ($english) { $Language = 'en' }
$locale = if ($english) { 'en' } else { 'zh' }
if (-not $OutputDirectory) { $OutputDirectory = Join-Path $repoRoot '.test-output\preview' }
$null = New-Item -ItemType Directory -Path $OutputDirectory -Force
$tokens = $null; $parseErrors = $null
$ast = [Management.Automation.Language.Parser]::ParseFile((Join-Path $appRoot 'CodexQuotaPet.ps1'), [ref]$tokens, [ref]$parseErrors)
if ($parseErrors.Count) { throw ($parseErrors | Out-String) }
foreach ($name in @('Brush','Get-TaskVisual','Update-TaskList','Apply-PetSnapshot','Format-TaskCount','Update-TaskSummary','Update-PetLayout','Set-TaskTrayExpanded','Set-QuotaVisible','Set-QuotaBar','RemainingColor','Update-PetLanguage')) {
    $definition = $ast.Find({ param($node) $node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq $name }, $true)
    if (-not $definition) { throw "Missing preview function: $name" }
    . ([scriptblock]::Create($definition.Extent.Text))
}
function Set-WindowPositionClamped { }
function Save-UiSettings { }
function Set-PetState([string]$name) {
    $script:petImage.Source = [Windows.Media.Imaging.BitmapImage]::new([uri](Join-Path $appRoot ('frames\' + $name + '\00.png')))
}
function Render-Element($element, [double]$width, [double]$height, [string]$name) {
    $element.Measure([Windows.Size]::new($width, $height))
    $element.Arrange([Windows.Rect]::new(0, 0, $width, $height))
    $element.UpdateLayout()
    $bitmap = [Windows.Media.Imaging.RenderTargetBitmap]::new([int]($width*2), [int]($height*2), 192, 192, [Windows.Media.PixelFormats]::Pbgra32)
    $bitmap.Render($element)
    # Pbgra32 stores alpha in the high byte. A visible panel or pet has opaque pixels.
    $pixels = [int[]]::new($bitmap.PixelWidth * $bitmap.PixelHeight)
    $bitmap.CopyPixels($pixels, $bitmap.PixelWidth * 4, 0)
    if ([Linq.Enumerable]::Min($pixels) -ge 0) { throw "Empty preview: $name" }
    $encoder = [Windows.Media.Imaging.PngBitmapEncoder]::new()
    $encoder.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
    $stream = [IO.File]::Create((Join-Path $OutputDirectory $name))
    try { $encoder.Save($stream) } finally { $stream.Dispose() }
}

[xml]$xaml = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $appRoot 'MainWindow.xaml')
$window = [Windows.Markup.XamlReader]::Load([Xml.XmlNodeReader]::new($xaml))
foreach ($name in @('TaskListPanel','TaskTrayCount','TaskTrayEmpty','TaskTray','TaskToggleButton','TaskSummary','StateLabel','StateDot','PetCaption','PetImage','QuotaBubble',
    'StatusText','ProWeeklyNote','RefreshButton','CloseButton','ClearReadyButton','TaskTrayCollapseButton',
    'FiveHourValue','WeeklyValue','FiveHourReset','WeeklyReset','ResetCreditValue')) {
    Set-Variable -Name $name -Value $window.FindName($name)
}
$collapsedWindowHeight = 180.0; $expandedWindowHeight = 344.0
$script:isQuotaVisible = $true
$script:isTaskTrayExpanded = $true
$script:isDragging = $false
Update-PetLanguage $Language
$titles = if ($english) { 'Confirm edits', 'Check the build', 'Edit the README', 'Refine controls' }
    else { '确认修改', '检查构建结果', 'README 整理完成', '完善桌宠交互' }
$items = @(
    [pscustomobject]@{ id='00000000-0000-4000-8000-000000000001'; title=$titles[0]; state='waiting'; label='需要确认'; updatedAt=1 },
    [pscustomobject]@{ id='00000000-0000-4000-8000-000000000002'; title=$titles[1]; state='failed'; label='出错'; updatedAt=1 },
    [pscustomobject]@{ id='00000000-0000-4000-8000-000000000003'; title=$titles[2]; state='ready'; label='已完成'; updatedAt=1 },
    [pscustomobject]@{ id='00000000-0000-4000-8000-000000000004'; title=$titles[3]; state='active'; label='执行中'; updatedAt=1 }
)
Apply-PetSnapshot ([pscustomobject]@{
    petState='waiting'; label='需要确认'
    counts=[pscustomobject]@{ total=4; active=2; running=1; waiting=1; ready=1; failed=1 }
    tasks=$items
})
Set-TaskTrayExpanded $true
$root = $window.Content
$root.Measure([Windows.Size]::new(344,344)); $root.Arrange([Windows.Rect]::new(0,0,344,344)); $root.UpdateLayout()
Set-QuotaBar ($window.FindName('FiveHourValue')) ($window.FindName('FiveHourBar')) 82
Set-QuotaBar ($window.FindName('WeeklyValue')) ($window.FindName('WeeklyBar')) 64
$fiveHourReset.Text = if ($english) { '3h 42m' } else { '3小时42分' }
$weeklyReset.Text = if ($english) { '4d 12h' } else { '4天12小时' }
$resetCreditValue.Text = $script:petText.Credits -f 2
$statusText.Text = if ($english) { 'Sample data' } else { '示例数据' }
Render-Element $root 344 344 "windows-expanded-$locale.png"

Set-TaskTrayExpanded $false
Render-Element $root 344 180 "windows-compact-$locale.png"
$window.FindName('FiveHourMeter').Visibility = 'Hidden'
$proWeeklyNote.Visibility = 'Visible'
$statusText.Text = if ($english) { 'Pro 100 · Sample data' } else { 'Pro 100 额度 · 示例数据' }
Render-Element $root 344 180 "windows-pro-$locale.png"
Set-QuotaVisible $false
Render-Element $root 128 180 "windows-pet-only-$locale.png"
Write-Output "Rendered 4 $Language previews using fictional data: $OutputDirectory"
