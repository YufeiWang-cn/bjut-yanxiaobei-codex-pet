# 燕小北 Windows EXE · 0.3.0-beta.1

这是 Windows x64 便携测试版。已有 Windows 增强版的用户可以保留原目录，随时切回。原生素材、Windows 脚本版和实验性 macOS 版仍以根目录的 `VERSION.txt` 为准。

## 试用

1. 将 `YanXiaoBei-0.3.0-beta.1-win-x64.zip` 完整解压到独立、固定的目录。程序未签名，请核对来源并使用同一批次的 `SHA256SUMS.txt` 校验压缩包。
2. 打开 Codex 桌面端并登录。若已有燕小北，右键角色选择“关闭桌宠”。新旧版共享单实例限制。
3. 双击 `YanXiaoBei.exe`，保留旁边的 `runtime` 目录。便携包自带 .NET 和 Node.js，使用时无需安装开发工具。更多操作见包内的 [START-HERE.html](START-HERE.html)。
4. 右键“运行诊断”可检查桌面端、任务、额度、运行环境和 GitHub。报告只显示状态和操作建议，不包含会话标题、账号、路径或原始错误。

## 偏好、更新与切回

位置、额度气泡和任务面板开关共用 `%LOCALAPPDATA%\BJUT-YanXiaoBei`。在一个版本里改动这些设置，切回另一个版本也会生效。

全新用户默认跟随 Codex 启动。已有的旧版跟随入口会保留，因此下一次启动 Codex 时可能仍会看到脚本版。要让 EXE 接管，请在 EXE 中取消勾选“跟随 Codex 启动”，等待约 3 秒再勾选。想换回脚本版时，先在 EXE 取消跟随，等待约 3 秒，关闭桌宠，再启动原版并按需开启跟随。

EXE 会检查 GitHub 上的测试版和正式版，支持忽略版本或手动检查。发现更高版本后，从对应发布页下载 EXE 便携包，解压到新目录。请勿运行原版的 `Update.vbs` 来更新 EXE。此版没有安装向导或自动替换程序。移动或删除正在跟随的 EXE 前，先取消跟随并关闭桌宠，保留个人设置目录。

## 构建和验证

在 Windows x64 的项目根目录执行，使用 PowerShell 7.4 或以上版本和 .NET 10 SDK。首次构建需要获取 .NET 运行时包和官方 Node.js 22.24.0 Windows x64 压缩包。可通过 `-Dotnet` 指定 SDK 可执行文件，或用 `-NodeArchive` 指向已下载的原始 ZIP。脚本会校验压缩包和内置可执行文件。

```powershell
pwsh -NoProfile -File scripts/Build-WindowsExe.ps1
pwsh -NoProfile -STA -File tests/test-exe-parity.ps1
$folder = 'dist/0.3.0-beta.1/YanXiaoBei-0.3.0-beta.1-win-x64'
pwsh -NoProfile -File tests/Test-WindowsExe.ps1 -Folder $folder
```

- 构建时使用 [项目文件](YanXiaoBei.csproj) 的版本号，只改写发布副本中的数据桥版本。原始 XAML、57 帧素材、动画时间表和数据桥均取自 `windows-companion`。
- 离线自检使用临时目录，验证窗口生命周期、设置恢复、跟随快捷方式、任务、额度、诊断、更新和子进程恢复。通过后生成 ZIP，重新解压并逐文件核对内容，在 `dist/0.3.0-beta.1/` 写入校验文件。已有同名产物时会停止。日常开发可追加 `-SkipArchive`，只输出到 `.test-output`。
- 界面对比测试在同一 WPF 环境下按四种 DPI 渲染新旧面板，比较像素并测量重复状态的处理时间和当前线程分配量。结果仅反映该项操作。
- Codex 正在运行且已登录时，可给最后一条命令追加 `-Live`。此检查读取当前账号的任务和额度，并查询 GitHub。它使用隔离目录和透明测试窗口，不写入原桌宠设置。
- 旧版回归仍使用 `powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File scripts/Test.ps1`，需提供 Node.js 22 或以上版本。macOS 实机测试另行执行。
