#requires -Version 7.4
# Windows: pwsh -NoProfile -STA -File tests/test-exe-parity.ps1
# Both renderers run offscreen under the same WPF runtime, without the data bridge.
$ErrorActionPreference = 'Stop'
if (!$IsWindows -or [Threading.Thread]::CurrentThread.ApartmentState -ne 'STA') {
    throw 'Requires Windows and pwsh 7.4+ -STA'
}
Add-Type -AssemblyName PresentationFramework,PresentationCore,WindowsBase
$repo = Split-Path -Parent $PSScriptRoot
$legacy = Join-Path $repo 'windows-companion'
$source = "using System.Linq;`n" + [IO.File]::ReadAllText((Join-Path $repo 'windows-exe/Panel.cs'))

$source += [IO.File]::ReadAllText((Join-Path $repo 'windows-exe/setup/UiText.cs')).Replace('namespace YanXiaoBei;', '')

# Compile the production panel in memory. Stub only the host actions that must
# not run in this test. The pet image is held at the same frame on both sides.
$hostCode = @'
internal sealed partial class PetWindow
{
    private readonly Window window;
    internal PetWindow(Window view) => window = view;
    private T Control<T>(string name) where T : FrameworkElement => (T)window.FindName(name);
    private void SetPetState(string state) { }
    private void OpenCodex(string id) => throw new InvalidOperationException("Unexpected navigation");
    internal void Feed(string json)
    {
        using var doc = JsonDocument.Parse(json);
        ApplyBridgeState(doc.RootElement);
    }
}
public sealed class PanelProbe
{
    private readonly PetWindow panel;
    public PanelProbe(Window view) => panel = new PetWindow(view);
    public void Apply(string json) => panel.Feed(json);
}
'@
$references = @(Get-ChildItem (Join-Path $PSHOME 'ref') -Filter *.dll |
    Where-Object Name -ne 'WindowsBase.dll' | ForEach-Object FullName)
$references += 'PresentationFramework.dll','PresentationCore.dll','WindowsBase.dll','System.Xaml.dll','UIAutomationTypes.dll' |
    ForEach-Object { Join-Path $PSHOME $_ }
$globalUsings = "#nullable enable`nglobal using System;`nglobal using System.Collections.Generic;`n"
Add-Type -TypeDefinition ($globalUsings + $source + "`n" + $hostCode) -ReferencedAssemblies $references -CompilerOptions '/optimize'

. (Join-Path $legacy 'Runtime.ps1')
# Import the original rendering functions without executing its startup code.
$tokens = $errors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile(
    (Join-Path $legacy 'CodexQuotaPet.ps1'), [ref]$tokens, [ref]$errors)
if ($errors.Count) { throw ($errors | Out-String) }
foreach ($name in 'Brush','Get-TaskVisual','Update-TaskList','Apply-PetSnapshot','Format-TaskCount',
                  'Update-TaskSummary','RemainingColor','Format-Countdown','Set-QuotaBar','Update-Countdowns','Apply-Snapshot') {
    $def = $ast.Find({param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq $name}, $true)
    if (!$def) { throw "Missing rendering function $name" }
    . ([scriptblock]::Create($def.Extent.Text))
}
function Set-PetState([string]$name) {}
function New-PanelView {
    $view = [Windows.Markup.XamlReader]::Parse([IO.File]::ReadAllText((Join-Path $legacy 'MainWindow.xaml')))
    $view.Height = 344
    $view.FindName('TaskTray').Visibility = 'Visible'
    $view.FindName('PetImage').Source = [Windows.Media.Imaging.BitmapImage]::new([uri](Join-Path $legacy 'frames/running/00.png'))
    $view.Content.Measure([Windows.Size]::new(344,344))
    $view.Content.Arrange([Windows.Rect]::new(0,0,344,344))
    $view.Content.UpdateLayout()
    return $view
}
function Get-PanelDigest([Windows.Window]$view, [int]$dpi) {
    $view.Content.UpdateLayout()
    $side = [int](344 * $dpi / 96)
    $image = [Windows.Media.Imaging.RenderTargetBitmap]::new($side,$side,$dpi,$dpi,[Windows.Media.PixelFormats]::Pbgra32)
    $image.Render($view.Content)
    $pixels = [byte[]]::new($side * $side * 4)
    $image.CopyPixels($pixels, $side * 4, 0)
    # Inspect a pixel within the quota bubble to catch blank renders.
    $inside = 4 * ([int](20 * $dpi / 96) * $side + [int](140 * $dpi / 96)) + 3
    if (!$pixels[$inside]) { throw "Blank quota bubble at $dpi DPI" }
    return [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($pixels))
}

$window = New-PanelView
$native = New-PanelView
$probe = [YanXiaoBei.PanelProbe]::new($native)
foreach ($name in 'TaskListPanel','TaskTrayCount','TaskTrayEmpty','TaskSummary','StateLabel','StateDot','PetCaption',
                  'StatusText','FiveHourMeter','FiveHourValue','FiveHourReset','FiveHourBar','ProWeeklyNote',
                  'WeeklyBar','WeeklyValue','WeeklyReset','ResetCreditValue') {
    Set-Variable -Name $name -Value $window.FindName($name)
}
$quotaState = @{ FiveHourResetAt = $null; WeeklyResetAt = $null; ResetCreditExpiresAt = $null }
function Invoke-LegacyPanel([string]$json) {
    $data = ConvertFrom-Json -InputObject $json
    Apply-PetSnapshot $data.pet
    $key = ConvertTo-Json -InputObject $data.quota -Compress -Depth 8
    if ($key -ne $script:lastQuotaKey) {
        Apply-Snapshot $data.quota
        $script:lastQuotaKey = $key
    }
}
$now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$pet = @{
    fetchedAt = $now; petState = 'waiting'; label = '需要确认'
    counts = @{ total=4; active=2; running=1; waiting=1; ready=1; failed=1 }
    tasks = @(
        @{ id='11111111-2222-3333-4444-555555555555'; title='正在测试界面'; state='waiting'; label='需要确认'; kindLabel='Codex' }
        @{ id='22222222-2222-3333-4444-555555555555'; title='出现错误的任务'; state='failed'; label='出错'; kindLabel='Codex' }
        @{ id='33333333-2222-3333-4444-555555555555'; title='桌宠界面检查已完成'; state='ready'; label='已完成'; kindLabel='Codex' }
        @{ id='44444444-2222-3333-4444-555555555555'; title='很长的中文任务名称会显示省略号且不挤压状态'; state='active'; label='执行中'; kindLabel='Codex' }
    )
}
$plus = @{ windowLayout='5h-7d'; planType='plus'; fetchedAt=$now-9999
    primary=@{usedPercent=0; resetsAt=$now+9876}; secondary=@{usedPercent=100; resetsAt=$now+987654} }
$pro = @{ windowLayout='5h-7d'; planType='prolite'; planLabel='Pro 100'; proWeeklyOnly=$true; fetchedAt=$now-9999
    primary=$null; secondary=@{usedPercent=77; resetsAt=$now+987654}; resetCredits=@{availableCount=0} }
$missing = @{ windowLayout='5h-7d'; planType='pro'; planLabel='Pro 200'; proWeeklyOnly=$false
    primary=$null; secondary=$null }
foreach ($quota in $plus,$pro,$missing) {
    $pet.fetchedAt = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    $json = ConvertTo-Json -Compress -Depth 9 -InputObject @{ pet=$pet; quota=$quota }
    Invoke-LegacyPanel $json
    $probe.Apply($json)
    if ($taskListPanel.Children.Count -ne 4 -or $native.FindName('TaskListPanel').Children.Count -ne 4) {
        throw 'Missing task rows in panel fixture'
    }
    foreach ($dpi in 96,120,144,192) {
        if ((Get-PanelDigest $window $dpi) -ne (Get-PanelDigest $native $dpi)) {
            throw "Panel pixel mismatch at $dpi DPI for $($quota.planType)"
        }
    }
}
'PASS: 12 identical WPF panel renders (Plus, Pro weekly, missing usage at 96/120/144/192 DPI)'

# Informational only: same warm JSON payload for both paths. This measures the
# unchanged snapshot path and includes the PowerShell harness, not total app CPU.
$pet.fetchedAt = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$json = ConvertTo-Json -Compress -Depth 9 -InputObject @{ pet=$pet; quota=$pro }
for ($i=0; $i -lt 6; $i++) { Invoke-LegacyPanel $json; $probe.Apply($json) }
$results = foreach ($pass in 1..3) {
    $pet.fetchedAt = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    $json = ConvertTo-Json -Compress -Depth 9 -InputObject @{ pet=$pet; quota=$pro }
    $start = [GC]::GetAllocatedBytesForCurrentThread()
    $old = Measure-Command { for ($i=0; $i -lt 100; $i++) { Invoke-LegacyPanel $json } }
    $oldBytes = [GC]::GetAllocatedBytesForCurrentThread() - $start
    $start = [GC]::GetAllocatedBytesForCurrentThread()
    $new = Measure-Command { for ($i=0; $i -lt 100; $i++) { $probe.Apply($json) } }
    $newBytes = [GC]::GetAllocatedBytesForCurrentThread() - $start
    if ([DateTimeOffset]::UtcNow.ToUnixTimeSeconds() -gt $pet.fetchedAt + 15) { throw 'Fixture expired during benchmark' }
    [pscustomobject]@{ OldMs=$old.TotalMilliseconds; NewMs=$new.TotalMilliseconds; OldBytes=$oldBytes; NewBytes=$newBytes }
}
'100 unchanged snapshots, median of 3 batches (UI-thread allocation)'
'PowerShell {0:N1} ms, {1:N0} bytes | C# {2:N1} ms, {3:N0} bytes' -f
    ($results.OldMs | Sort-Object)[1], ($results.OldBytes | Sort-Object)[1],
    ($results.NewMs | Sort-Object)[1], ($results.NewBytes | Sort-Object)[1]
