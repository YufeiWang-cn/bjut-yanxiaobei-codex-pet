# 燕小北 Windows EXE · 0.3.0-beta.2

Windows x64 开发预览。应用内置 .NET 10 和 Node.js，安装和卸载向导使用 Windows 的 .NET Framework 4.8。两个下载文件都可独立使用，无需同时下载。当前测试版未签名，请先核对来源并对照同批次的 SHA256SUMS.txt 校验文件。

## 安装和首次启动

1. 保持 Codex 桌面端运行并登录。如果正在使用旧版燕小北，右键角色选择“关闭桌宠”。无需删除旧目录。
2. 双击 `YanXiaoBei-0.3.0-beta.2-win-x64-Setup.exe`。安装位置固定为 `%LOCALAPPDATA%\Programs\BJUT-YanXiaoBei`，只对当前用户生效，无需管理员权限。
3. 核对跟随选项和桌面快捷方式，点击“安装”。已安装时可点“重新安装”修复缺失的程序文件。
4. 选“立即启动”或从开始菜单打开“燕小北”。若只点“完成”且开启了跟随，下一次打开 Codex 时会自动启动。

想免安装试用，可将 `YanXiaoBei-0.3.0-beta.2-win-x64.zip` 完整解压到独立目录，保留 `runtime` 文件夹，双击 `YanXiaoBei.exe`。便携版没有系统卸载记录。请勿将两种程序混放。

## 从脚本版或 beta.1 迁移

- 旧版、便携版和安装版共用当前用户的 `%LOCALAPPDATA%\BJUT-YanXiaoBei`。不用选择旧目录。安装时原样保留窗口位置、额度气泡和任务面板开关、已忽略的更新版本与本地状态缓存。后续修改偏好会影响共用它的其他版本。Codex 账号文件和会话不参与迁移。
- 新用户默认跟随 Codex 启动。已有用户默认沿用原来的选择。保持勾选会让安装版接管原来的跟随入口，取消勾选会关闭共用的跟随开关。遇到同名的其他应用快捷方式，请先改名或取消对应选项。
- 安装和卸载会等待本项目的跟随程序正常退出。提示文件被占用时，先关闭桌宠，再点“重试”。常规失败会恢复原程序、注册记录、快捷方式和设置。如果原跟随程序已退出，回滚后可手动启动原版一次，或下次登录恢复。若提示回滚不完整，请保留提示的备份目录。
- 同一时间只能运行一个燕小北。桌宠右键菜单中的“运行诊断”会检查本机运行环境、任务、额度和 GitHub，报告不包含会话标题、账号、路径或原始错误。

## 更新、卸载和切回

右键“检查更新”会检查测试版和正式版，发现更高版本后可打开 GitHub 发布页。安装版请下载新 Setup，关闭桌宠再运行。便携版请解压到新目录。此版不自动覆盖安装，不要用旧版 Update.vbs 更新 EXE。

卸载前请关闭桌宠。在 Windows“设置 → 应用 → 已安装的应用”中搜索“燕小北”并选择卸载，或运行安装目录里的 `Uninstall.exe`。默认保留个人设置，重装可恢复原偏好。只有勾选清除设置并再次确认，才会清理本项目的共享偏好和缓存。已经切回其他版本的跟随入口会保留。安装目录中的个人文件不会随程序删除。

想切回旧版，卸载时保留设置，再启动原版，按需重新启用“跟随 Codex 启动”。便携版移除前先取消跟随，等待约 3 秒再关闭桌宠并移走解压目录。更多操作见 [离线使用说明](START-HERE.html)。

## 构建和验证

在 Windows x64 的项目根目录执行，使用 PowerShell 7.4 或以上版本、.NET 10 SDK 和 Windows 的 .NET Framework 4.8。首次构建需要获取 .NET 运行时包和官方 Node.js 22.24.0 Windows x64 压缩包。可通过 `-Dotnet` 指定 SDK 可执行文件，或用 `-NodeArchive` 指向已下载的原始 ZIP。脚本会校验压缩包和内置可执行文件。

```powershell
pwsh -NoProfile -File scripts/Build-WindowsExe.ps1
pwsh -NoProfile -STA -File tests/test-exe-parity.ps1
$folder = 'dist/0.3.0-beta.2/YanXiaoBei-0.3.0-beta.2-win-x64'
pwsh -NoProfile -File tests/Test-WindowsSetup.ps1 -Setup "$folder-Setup.exe"
pwsh -NoProfile -File tests/Test-WindowsExe.ps1 -Folder $folder
```

- 构建时使用 [项目文件](YanXiaoBei.csproj) 的版本号，只改写发布副本中的数据桥版本。原始 XAML、57 帧素材、动画时间表和数据桥均取自 `windows-companion`。
- 离线自检使用临时目录，验证窗口生命周期、设置恢复、跟随快捷方式、任务、额度、诊断、更新和子进程恢复。通过后生成 ZIP，重新解压并逐文件核对内容，编译安装程序并运行隔离装卸测试，最后写入两个产物的 SHA256 校验值。已有同名产物时会停止。日常开发可追加 `-SkipArchive`，只输出到 `.test-output`。
- 界面对比测试在同一 WPF 环境下按四种 DPI 渲染新旧面板，比较像素并测量重复状态的处理时间和当前线程分配量。结果仅反映该项操作。
- Codex 正在运行且已登录时，可给最后一条命令追加 `-Live`。此检查读取当前账号的任务和额度，并查询 GitHub。它使用隔离目录和透明测试窗口，不写入原桌宠设置。
- 旧版回归仍使用 `powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File scripts/Test.ps1`，需提供 Node.js 22 或以上版本。macOS 实机测试另行执行。
