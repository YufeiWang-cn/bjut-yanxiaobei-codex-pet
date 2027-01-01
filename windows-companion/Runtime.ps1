function Get-CompanionDataRoot {
    if ($env:YANXIAOBEI_DATA_DIR) { return [IO.Path]::GetFullPath($env:YANXIAOBEI_DATA_DIR) }
    return Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'BJUT-YanXiaoBei'
}

# Detached maintenance scripts run alone from a temporary directory.
# The WPF client, watcher, launcher and diagnostics share this catalogue.
function Get-CompanionLanguage([string]$dataPath) {
    try {
        if (-not $dataPath) { $dataPath = Get-CompanionDataRoot }
        $file = Join-Path $dataPath 'ui-settings.json'
        if ([IO.File]::Exists($file)) {
            $saved = [IO.File]::ReadAllText($file) | ConvertFrom-Json
            if ($saved.language -is [string] -and $saved.language -ceq 'en') { return 'en' }
        }
    } catch {}
    return 'zh-CN'
}

$script:petStrings = @{
    WinTitle = @('BJUT 燕小北 · Codex 助手', 'BJUT YanXiaoBei · Codex assistant')
    Name = @('燕小北', 'YanXiaoBei')
    Idle = @('空闲中', 'Idle')
    Thinking = @('思考中', 'Thinking')
    Waiting = @('需要确认', 'Waiting')
    Completed = @('任务完成', 'Complete')
    TaskFailed = @('任务出错', 'Error')
    Running = @('执行中', 'Running')
    Done = @('已完成', 'Done')
    Failed = @('出错', 'Error')
    RefreshTip = @('立即刷新', 'Refresh now')
    CloseTip = @('隐藏额度气泡（右键桌宠可恢复）', 'Hide quota. Right-click the pet to show it again.')
    PendingTasks = @('等待任务数据…', 'Waiting for tasks…')
    TotalColumn = @('任务', 'All')
    RunColumn = @('进行', 'Run')
    WaitColumn = @('等待', 'Wait')
    DoneColumn = @('完成', 'Done')
    WaitingData = @('等待数据', 'Waiting')
    ProTip = @('Pro 没有单独的 5 小时限制。剩余额度和重置时间请看 7D。', 'No separate 5-hour limit. See 7D for weekly quota and reset time.')
    Unlimited = @('无 5H 限制', 'No 5H limit')
    WeeklyOnly = @('计入周额度', 'Weekly only')
    WaitingQuota = @('等待额度数据…', 'Waiting for quota…')
    PetTip = @('双击打开 Codex · 右键显示菜单 · 拖动可移动', 'Double-click to open Codex. Right-click for the menu. Drag to move.')
    Activity = @('任务活动', 'Task activity')
    ClearTip = @('清除完成和错误提醒', 'Clear completed tasks and errors')
    UnsupportedTiming = @('动画时间表格式暂不受支持。', 'Unsupported animation timing schema.')
    FrameMismatch = @('动画帧与时间表不一致，{0}/{1}', 'Animation frame and timing mismatch in {0}/{1}.')
    FrameDuration = @('动画帧持续时间无效，{0}/{1}', 'Invalid frame duration in {0}/{1}.')
    MissingFrames = @('缺少动画帧: ', 'Missing animation frames: ')
    FollowFailed = @('燕小北已启动，但自动跟随设置失败：', 'YanXiaoBei started but could not set up launch with Codex. ')
    Follow = @('跟随 Codex 启动', 'Start with Codex')
    Collapse = @('收起任务活动', 'Collapse tasks')
    Expand = @('展开任务活动', 'Expand tasks')
    InvalidThread = @('该任务没有有效的本机会话 ID，无法跳转。', 'This task has no valid local session ID.')
    OpenFailed = @('无法打开 Codex：', 'Could not open Codex. ')
    OpenTitle = @('燕小北 · 打开 Codex', 'YanXiaoBei · Open Codex')
    TaskCount = @('{0} 项', '{0}')
    HiddenTask = @('任务 ', 'Task ')
    OpenTask = @('点击在 Codex 中打开此任务', 'Click to open this task in Codex')
    UnknownTime = @('时间未知', 'Unknown')
    ResetSoon = @('即将重置', 'Resets soon')
    Days = @('{0}天{1}小时', '{0}d {1}h')
    Hours = @('{0}小时{1}分', '{0}h {1}m')
    RemainingUnknown = @('--% 剩余', '--% left')
    Remaining = @('{0:0}% 剩余', '{0:0}% left')
    ResetFiveHour = @('5 小时额度于 {0:yyyy-MM-dd HH:mm} 重置', '5-hour quota resets at {0:yyyy-MM-dd HH:mm}')
    ResetWeekly = @('每周额度于 {0:yyyy-MM-dd HH:mm} 重置', 'Weekly quota resets at {0:yyyy-MM-dd HH:mm}')
    CreditExpires = @('最近一张 {0:yyyy-MM-dd HH:mm} 到期', 'Next reset credit expires at {0:yyyy-MM-dd HH:mm}')
    Stale = @('已过期 · {0} · {1:MM-dd HH:mm}', '{0} · stale {1:MM-dd HH:mm}')
    UnknownAge = @('更新时间未知', 'unknown age')
    Clock = @('请核对系统时间', 'check clock')
    Now = @('刚刚更新', 'just now')
    SecondsAgo = @('{0} 秒前更新', '{0}s ago')
    MinutesAgo = @('{0} 分钟前更新', '{0}m ago')
    StaleMinutes = @('已过期 · {0} 分钟前', 'stale {0}m ago')
    QuotaAge = @('{0} 额度 · {1}', '{0} · {1}')
    Credits = @('重置 ×{0}', 'Reset ×{0}')
    CreditsTip = @('可用重置次数（只读显示，不会执行重置）', 'Available reset credits. Read-only, no reset will be performed.')
    CreditsUnknown = @('重置 --', 'Reset --')
    NoCredits = @('当前账号接口未提供可重置次数', 'This account did not report reset credits.')
    Summary = @('任务 {0} · 进行 {1} · 待确认 {2} · 完成 {3} · 出错 {4}', 'Tasks {0} · Running {1} · Waiting {2} · Done {3} · Errors {4}')
    Empty = @('暂时没有活动任务', 'No active tasks')
    OfflineState = @(' · 状态暂不可用', ' · Offline')
    OfflineCaption = @('状态离线', 'Offline')
    OfflineDetail = @('状态暂不可用，恢复连接后更新', 'Offline. Tasks will refresh on reconnect.')
    OfflineCount = @('-- 项', '--')
    OfflineTip = @('状态暂不可用；不代表任务已停止', 'Status unavailable. Tasks may still be running.')
    Unavailable = @('状态暂不可用', 'Status unavailable')
    SlowList = @('会话列表更新较慢，正在重试', 'Task list delayed. Retrying…')
    TaskReadFailed = @('任务读取失败，请右键运行诊断', 'Task error. Run diagnostics.')
    Reconnecting = @('数据服务中断，正在自动重连…', 'Reconnecting to Codex…')
    QuotaTimeout = @('额度查询超时，请稍后刷新', 'Quota timed out. Retry later.')
    SignIn = @('请在 Codex 重新登录后刷新额度', 'Sign in to Codex and refresh.')
    RateLimit = @('请求过于频繁，请稍后刷新', 'Rate limited. Retry later.')
    NoCodex = @('未找到 Codex，请右键运行诊断', 'No Codex. Run diagnostics.')
    Denied = @('读取受限，请右键运行诊断', 'Access denied. Check setup.')
    Network = @('请检查网络或代理后刷新', 'Check the network or proxy.')
    QuotaIssue = @('额度暂不可用，请刷新或运行诊断', 'No quota. Try refreshing.')
    NoList = @('会话列表暂不可用，正在重试', 'Tasks unavailable. Retrying…')
    Restored = @('数据桥已恢复，等待额度更新…', 'Connected. Getting quota…')
    BridgeOffline = @('数据桥离线，正在自动重连…', 'Offline. Reconnecting…')
    OfflineHelp = @('若持续离线，请右键桌宠选择“运行诊断”，检查 Node.js 和 Codex。', 'Still offline? Right-click the pet and run diagnostics to check Node.js and Codex.')
    Downloading = @('正在下载并校验更新…', 'Downloading and verifying…')
    ReconnectPending = @('正在重新连接数据服务…', 'Reconnecting…')
    Refreshing = @('正在刷新…', 'Refreshing…')
    AutostartFailed = @('自启动设置失败', 'Could not change startup settings')
    GuideMissing = @('请完整解压下载包，保留根目录的 START-HERE.html 使用说明。', 'Extract the full download and keep START-HERE.html in the root folder.')
    Guide = @('使用说明', 'User guide')
    DiagMissing = @('缺少 Diagnostics.ps1，请完整解压 Windows 发布包。', 'Diagnostics.ps1 is missing. Extract the full Windows package.')
    DiagFailed = @('燕小北 · 无法运行诊断', 'YanXiaoBei · Could not run diagnostics')
    InvalidUpdate = @('更新包地址无效，请使用 GitHub 发布页手动下载。', 'Invalid update URL. Download the package from GitHub Releases.')
    ManualUpdate = @('当前从源码或多平台目录运行。请通过 Git 更新源码，或把 Windows 发布包解压到独立目录。将打开发布页。', 'This copy is in a source or multi-platform folder. Update it with Git or extract the Windows package to a separate folder. GitHub Releases will open.')
    UpdateTitle = @('燕小北更新', 'Update YanXiaoBei')
    NotInstalled = @('更新未安装，原版本继续运行', 'Update skipped.')
    UpdateExited = @('更新程序异常退出（{0}）。请在安装包根目录运行 Update.vbs。', 'The updater exited unexpectedly ({0}). Run Update.vbs from the package root.')
    UpdateFailed = @('燕小北更新失败', 'YanXiaoBei update failed')
    NewVersion = @('燕小北发现新版本', 'YanXiaoBei update available')
    UpdateHeading = @("当前版本 {0}  →  新版本 {1}`n更新内容：", "Current {0}  →  New {1}`nChanges")
    Install = @('立即更新', 'Update now')
    Ignore = @('忽略此版本', 'Skip version')
    Later = @('暂时忽略', 'Not now')
    Checking = @('正在检查 GitHub 更新…', 'Checking GitHub…')
    CheckStartFailed = @('无法启动更新检查。请右键运行诊断，确认 Node.js 和安装文件可用。', 'Could not check for updates. Right-click to run diagnostics and verify Node.js and the installed files.')
    CheckFailed = @('检查更新失败', 'Update check failed')
    CheckTimeout = @('检查更新超时，请检查网络和代理后重试。', 'The update check timed out. Check your network and proxy, then try again.')
    CheckNode = @('检查更新未完成，请右键运行诊断并检查 Node.js。', 'Update check incomplete. Right-click to run diagnostics and check Node.js.')
    InvalidFeed = @('更新信息格式无效，请稍后重试。', 'Invalid update data. Try again later.')
    ManualCheck = @('是否打开 GitHub 发布页手动查看？', 'Open GitHub Releases to check manually?')
    Checked = @('检查更新完成', 'Update check finished')
    Current = @('当前版本 {0}；GitHub 最新已发布版本 {1}。没有更高的新版本。', 'Installed {0}. Latest on GitHub {1}. No newer version is available.')
    NoReleases = @('当前版本 {0}；GitHub 暂无可检查的发布包。', 'Installed {0}. No release is available on GitHub yet.')
    Check = @('检查更新', 'Check for updates')
    CannotUpdate = @('无法启动更新程序', 'Could not launch the updater')
    Open = @('打开 Codex', 'Open Codex')
    Refresh = @('刷新额度与状态', 'Refresh quota and tasks')
    Reconnect = @('重新连接数据服务', 'Reconnect data service')
    Display = @('显示设置', 'Display')
    Privacy = @('隐藏任务标题', 'Hide task titles')
    Zoom = @('桌宠缩放', 'Pet size')
    Diagnostics = @('运行诊断', 'Run diagnostics')
    Clear = @('清除完成 / 错误提醒', 'Clear completed tasks and errors')
    Quit = @('关闭桌宠', 'Close pet')
    HideQuota = @('隐藏额度气泡', 'Hide quota')
    ShowQuota = @('显示额度气泡', 'Show quota')
    HideTasks = @('隐藏任务队列', 'Hide tasks')
    ShowTasks = @('显示任务队列', 'Show tasks')
    NodeMissing = @('未找到 Node.js。请安装 Node.js 22 或更高版本并勾选添加到 PATH，或把 NODE_EXE 指向 node.exe，然后重新启动桌宠。', 'Node.js was not found. Install Node.js 22 or later, add it to PATH or set NODE_EXE to node.exe, then restart the pet.')
    ShortcutVerification = @('跟随启动入口校验失败。', 'Could not verify the startup shortcut.')
    ShortcutExists = @('同名启动入口已存在，未覆盖。', 'A shortcut with this name exists. It was not replaced.')
    ForeignLink = @('同名启动入口不属于燕小北，未更改。', 'This startup shortcut belongs to another app and was left untouched.')
    NoLaunch = @('未找到 Codex 的启动入口，请从任务栏打开 Codex。', 'Could not find Codex. Open it from the taskbar.')
    NoFocus = @('找到了原窗口，但 Windows 未允许切到前台。请点击任务栏中的 Codex；桌宠没有切换页面。', 'Windows blocked focus on the existing window. Select Codex on the taskbar. The current page did not change.')
    NoWindow = @('Codex 仍在运行，但没有找到可恢复的主窗口。请从任务栏打开；桌宠没有新建聊天或切换任务。', 'Codex is running, but no window can be restored. Open it from the taskbar. No chat was created or switched.')
    LaunchHelp = @('请确认压缩包已完整解压。仍无法启动时，在 windows-companion 内运行 Start-Debug.cmd 查看详情，或查阅 docs/INSTALL.md。', 'Extract the complete archive. If startup still fails, run Start-Debug.cmd in windows-companion or see START-HERE.html.')
    LaunchFailed = @('燕小北 · 启动失败', 'YanXiaoBei · Startup failed')
    Exited = @('数据桥已退出，正在等待重连', 'Data service exited. Waiting to reconnect.')
    BridgeLaunch = @('未能启动数据桥进程', 'Unable to start the data service.')
    NoNotes = @('此版本没有填写更新说明。', 'No release notes are available.')
    Service = @('数据桥', 'Data service')
    ReadError = @('状态文件读取失败。请重新检测，仍失败时重启桌宠。', 'Could not read the status file. Retry, then restart the pet if needed.')
    FirstHeartbeat = @('等待首次心跳。请先启动桌宠，稍后再检测。', 'Waiting for the first heartbeat. Start the pet, then try again.')
    OldHeartbeat = @('心跳已过期或时间异常。请检查系统时间并重启桌宠。', 'Heartbeat expired or invalid. Check the system clock and restart the pet.')
    NoService = @('心跳正常，Codex 服务未连接。请打开 Codex 或选择“重新连接数据服务”。', 'Heartbeat OK. Start Codex or select Reconnect data service.')
    Connected = @('心跳正常，已连接 Codex 服务。', 'Heartbeat OK. Connected to Codex.')
    Signals = @('任务信号', 'Task signals')
    Quota = @('额度数据', 'Quota')
    Retry = @('等待数据桥恢复后重新检测。', 'Try again once the data service reconnects.')
    Server = @('服务', 'server')
    Session = @('会话', 'session')
    Logs = @('日志', 'logs')
    SignalFailure = @('活动记录读取失败。请检查当前用户对 Codex 数据的读取权限。', 'Could not read activity. Check access to Codex data.')
    TaskFailure = @('服务未能返回会话列表。请在 Codex 中打开任务后重新检测。', 'No thread list returned. Open a task in Codex and retry.')
    NoSignals = @('尚未检测到信号。请在 Codex 中发起任务后重新检测。', 'No signals yet. Start a task in Codex and retry.')
    Sources = @('可用来源 · ', 'Sources · ')
    Separator = @('、', ', ')
    QuotaFailure = @('读取失败。请确认 Codex 已登录，再刷新额度。', 'Could not read quota. Sign in to Codex and refresh.')
    NoQuota = @('尚未收到额度。请确认 Codex 已登录，再刷新额度。', 'No quota received yet. Sign in to Codex and refresh.')
    QuotaStale = @('数据已过期。请在桌宠菜单中刷新额度。', 'Quota data is stale. Refresh from the pet menu.')
    QuotaOk = @('已收到近期额度数据，距今 {0} 秒。', 'Quota received {0}s ago.')
    Updater = @('更新环境', 'Updater')
    FilesMissing = @('更新文件缺失。请重新下载并完整解压 Windows 包。', 'Missing update files. Download and extract the complete Windows package.')
    Framework = @('解压或校验组件不可用。请检查 Windows 的 .NET Framework。', 'Archive or verification tools are unavailable. Check .NET Framework.')
    Temp = @('临时目录不可写。请检查临时目录权限和磁盘空间。', 'Cannot write to the temp folder. Check permissions and free space.')
    Extract = @('安装目录不可写。请将完整安装包解压到个人可写目录。', 'Cannot write to the install folder. Extract to a writable folder.')
    UpdateOk = @('更新组件可用，安装目录和临时目录可写。', 'Updater ready. Install and temp folders are writable.')
    Released = @('可以读取项目发布列表。', 'GitHub Releases is accessible.')
    Limited = @('查询频率受限。请稍后重试。', 'Rate limit reached. Try again later.')
    Timeout = @('连接超时。请检查网络和系统代理。', 'Connection timed out. Check your network and system proxy.')
    GitHubError = @('无法读取发布列表。请检查网络和系统代理后重试。', 'Cannot read releases. Check your network and system proxy.')
    Version = @('燕小北版本', 'Version')
    NoVersion = @('无法读取版本号。请完整解压安装包。', 'Version unavailable. Extract the full package.')
    UpgradeNode = @('{0}，请升级到 Node.js 22 或更高版本。', '{0}. Upgrade to Node.js 22 or later.')
    InstallNode = @('无法运行。请安装 Node.js 22 或更高版本并添加到 PATH。', 'Cannot run Node.js. Install version 22 or later and add it to PATH.')
    Desktop = @('Codex 桌面端', 'Codex app')
    RunningApp = @('正在运行。', 'Running.')
    Stopped = @('未检测到。请在当前 Windows 用户下启动 Codex。', 'Not detected. Launch Codex as the current Windows user.')
    Access = @('无法检查进程。请确认桌宠和 Codex 使用相同权限。', 'Cannot check processes. Run the pet and Codex with the same permissions.')
    Skipped = @('未检测。请先修复 Node.js 或安装文件。', 'Not checked. Repair Node.js or the installation first.')
    Scanning = @('正在检测本机环境和 GitHub…', 'Checking this computer and GitHub…')
    ScanFailure = @('无法启动检测。请重新打开诊断窗口。', 'Could not start. Reopen diagnostics.')
    ScanComplete = @('检测完成。报告仅包含上方结果。', 'Done. The report contains only the results shown above.')
    Incomplete = @('检测未完成，请重新检测。', 'Checks incomplete. Please retry.')
    DiagTitle = @('燕小北 · 运行诊断', 'YanXiaoBei · Diagnostics')
    DiagHeading = @('运行诊断', 'Diagnostics')
    DiagCaption = @('检测时会查询 GitHub 公开发布列表。诊断结果仅在本机显示，复制后可自行分享。', 'Checks the public GitHub release list. Results stay on this computer unless you copy and share them.')
    Repeat = @('重新检测', 'Retry')
    Copied = @('已复制诊断报告。', 'Report copied.')
    ClipboardBusy = @('剪贴板被占用，请稍后重新复制。', 'Clipboard busy. Try copying again later.')
    InvalidDataPath = @('数据目录必须以 BJUT-YanXiaoBei 结尾。', 'The data directory must end with BJUT-YanXiaoBei.')
    OtherShortcut = @('启动快捷方式不属于当前副本，未作更改。', 'The startup shortcut belongs to another copy. It was left untouched.')
    RemoveShortcut = @('移除燕小北启动快捷方式', 'Remove the YanXiaoBei startup shortcut')
    LinkedData = @('数据目录是链接目录，已停止清理。', 'Cannot remove a linked data directory.')
    RemoveSettings = @('移除燕小北设置、任务及额度缓存', 'Remove YanXiaoBei settings and cached task and quota data')
    RemoveSummary = @('已按你的选择处理燕小北设置和启动入口。请先关闭桌宠，再删除解压的应用文件夹。保留 Codex 数据和其他桌宠。', 'Applied your choices for settings and startup. Close the pet before deleting the extracted app folder. Codex data and other pets are untouched.')
    Copy = @('复制诊断报告', 'Copy report')
    Dismiss = @('关闭', 'Close')
    Comma = @('，', ', ')
    CheckLimited = @('GitHub 暂时限制了更新查询，请稍后重试。', 'GitHub rate limit reached. Try again later.')
}

function Set-CompanionLanguage([string]$language) {
    $script:petLanguage = if ($language -ceq 'en') { 'en' } else { 'zh-CN' }
    $index = [int]($script:petLanguage -ceq 'en')
    $script:petText = @{}
    foreach ($key in $script:petStrings.Keys) {
        $script:petText[$key] = $script:petStrings[$key][$index]
    }
}

Set-CompanionLanguage 'zh-CN'

function Get-CompanionNode {
    if ($env:NODE_EXE -and (Test-Path -LiteralPath $env:NODE_EXE -PathType Leaf)) { return $env:NODE_EXE }
    $command = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($command) { return $command.Source }
    throw $script:petText.NodeMissing
}

# WScript.Shell can lose characters outside the system ANSI code page even
# when the link filename itself is Unicode. Load the wide COM interface only
# when changing or inspecting a startup shortcut, not on normal pet startup.
function Initialize-CompanionShellLink {
    if ('YanXiaoBei.Script.ShellLink' -as [type]) { return }
    Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;

namespace YanXiaoBei.Script
{
    public sealed class ShellLink
    {
        [ComImport, Guid("00021401-0000-0000-C000-000000000046")]
        private class Link { }

        [ComImport, Guid("000214F9-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface IShellLinkW
        {
            void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder path, int length, IntPtr findData, int flags);
            void GetIDList(out IntPtr pidl);
            void SetIDList(IntPtr pidl);
            void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder description, int length);
            void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string description);
            void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder path, int length);
            void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string path);
            void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder arguments, int length);
            void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string arguments);
            void GetHotkey(out short key);
            void SetHotkey(short key);
            void GetShowCmd(out int cmd);
            void SetShowCmd(int cmd);
            void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder path, int length, out int index);
            void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string path, int index);
            void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string path, int reserved);
            void Resolve(IntPtr hwnd, int flags);
            void SetPath([MarshalAs(UnmanagedType.LPWStr)] string path);
        }

        public string Target, Arguments, WorkingDirectory, Description;
        public int WindowStyle;
        public static ShellLink Read(string path)
        {
            if ((File.GetAttributes(path) & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != 0)
                throw new IOException("Unexpected startup entry.");
            var link = (IShellLinkW)new Link();
            try
            {
                ((IPersistFile)link).Load(path, 0);
                var value = new ShellLink();
                var text = new StringBuilder(32768);
                link.GetPath(text, text.Capacity, IntPtr.Zero, 4);
                value.Target = text.ToString();
                link.GetArguments(text.Clear(), text.Capacity);
                value.Arguments = text.ToString();
                link.GetWorkingDirectory(text.Clear(), text.Capacity);
                value.WorkingDirectory = text.ToString();
                link.GetDescription(text.Clear(), text.Capacity);
                value.Description = text.ToString();
                link.GetShowCmd(out value.WindowStyle);
                return value;
            }
            finally { Marshal.FinalReleaseComObject(link); }
        }

        public static void Write(string path, string target, string arguments, string directory, string description)
        {
            var link = (IShellLinkW)new Link();
            try
            {
                link.SetPath(target);
                link.SetArguments(arguments);
                link.SetWorkingDirectory(directory);
                link.SetDescription(description);
                link.SetShowCmd(7);
                ((IPersistFile)link).Save(path, true);
            }
            finally { Marshal.FinalReleaseComObject(link); }
        }
    }
}
'@
}

function Get-CompanionLinkOwner([string]$Path, [string]$Entry) {
    if (-not (Test-Path -LiteralPath $Path)) { return 'Absent' }
    Initialize-CompanionShellLink
    try { $link = [YanXiaoBei.Script.ShellLink]::Read($Path) } catch { return 'Foreign' }
    $marked = $link.Description -ceq 'Start BJUT YanXiaoBei when Codex Desktop opens'
    if ($link.Target -ieq (Join-Path ([Environment]::SystemDirectory) 'wscript.exe')) {
        # Old shortcuts may lack a description. In that case accept only the
        # exact local script plus its single watch argument, never another copy.
        if (($marked -or !$link.Description) -and $link.Arguments -ieq ('"' + $Entry + '" watch')) { return 'Current' }
        if ($marked -and $link.Arguments -match '^"(?:[a-z]:\\|\\\\)[^"]+\\windows-companion\\Start\.vbs" watch$') { return 'OtherPet' }
    }
    if ($marked -and $link.Arguments -ceq '--watch' -and $link.Target -match '^(?:[a-z]:\\|\\\\).*\\YanXiaoBei\.exe$') { return 'OtherPet' }
    return 'Foreign'
}

function Set-CompanionFollowLink([string]$Path, [string]$Entry, [switch]$AllowSwitch) {
    Initialize-CompanionShellLink
    $folder = Split-Path -Parent $Entry
    $temporary = Join-Path (Split-Path -Parent $Path) ('.yanxiaobei-' + [guid]::NewGuid().ToString('N') + '.tmp')
    try {
        [YanXiaoBei.Script.ShellLink]::Write($temporary, (Join-Path ([Environment]::SystemDirectory) 'wscript.exe'),
            ('"' + $Entry + '" watch'), $folder, 'Start BJUT YanXiaoBei when Codex Desktop opens')
        $saved = [YanXiaoBei.Script.ShellLink]::Read($temporary)
        if ((Get-CompanionLinkOwner $temporary $Entry) -ne 'Current' -or
            $saved.WorkingDirectory -ine $folder -or $saved.WindowStyle -ne 7) { throw $script:petText.ShortcutVerification }
        $owner = Get-CompanionLinkOwner $Path $Entry
        if ($owner -eq 'Absent') { [IO.File]::Move($temporary, $Path) }
        elseif ($owner -eq 'Current' -or ($AllowSwitch -and $owner -eq 'OtherPet')) {
            [IO.File]::Replace($temporary, $Path, [NullString]::Value)
        } else { throw $script:petText.ShortcutExists }
    } finally {
        if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) }
    }
}
