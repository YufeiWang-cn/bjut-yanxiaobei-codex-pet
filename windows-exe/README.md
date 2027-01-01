# 燕小北 Windows EXE · 0.3.3

[Windows x64 正式版 0.3.3](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) 提供 [Setup 安装包](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-x64-Setup.exe)、[便携 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-x64.zip) 和 [校验清单](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt)。Windows 11 ARM64 可下载 [ARM64 Setup](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-arm64-Setup.exe) 或 [ARM64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-arm64.zip)。已使用 0.3.0、0.3.1、0.3.2、rc.1、rc.2 或 rc.3 时，可从右键菜单选择“检查更新”，核对版本后点“立即更新”。[查看安装、诊断和卸载图解](../docs/PREVIEW.md)。

右键“显示与提醒”可隐藏任务标题、选择 80%、100% 或 120% 缩放，也可开启静默的系统完成通知。默认显示标题，缩放 100%，通知关闭。系统通知只包含新完成或出错的任务数量。显示器或工作区变化后，桌宠会重新核对位置。

会话列表暂时读不到时，任务区会提示重试，额度栏仍保留最近的结果。刷新异常时，先用“运行诊断”查看运行方式、跟随归属和最近的额度数据，再按需选择“重新连接数据服务”。桌宠只重启自己的连接，保留面板、位置及 Codex 中的任务。

应用内置 .NET 10 和 Node.js。安装、更新和卸载使用系统 .NET Framework，更新和卸载时还会调用系统自带的 Windows PowerShell 5.1 清理临时文件。安装版与便携版任选其一。当前 EXE 未签名，手动下载时请核对来源，并对照同一版本的 `SHA256SUMS.txt` 校验文件。

[English](#english)

安装与卸载向导顶部可点“English”或“简体中文”。右键角色，选择“语言 / Language” → “简体中文”或“English”。默认使用简体中文。切换立即生效并记住选择，保留位置、面板和当前任务。会话标题、只有一种语言的发布原文和系统返回的消息会保留原文。 自动更新沿用当前架构和设置。

Windows 10 / 11 的 Intel 或 AMD 电脑选 x64。Windows 11 ARM64 选文件名中带 win-arm64 的 Setup 或 ZIP。安装、更新和卸载在 x64 上需要 .NET Framework 4.8，在 ARM64 上需要 4.8.1。原有 x64 版检查更新时仍会选择 x64。若要在 Windows 11 ARM64 上改用原生版，请退出桌宠并手动运行 ARM64 Setup，保留个人设置。

## 安装和首次启动

1. 保持 Codex 桌面端运行并登录。如果正在使用旧版燕小北，右键角色选择“关闭桌宠”。无需删除旧目录。
2. 确认架构后打开对应安装包。以下以 x64 为例。双击正式版 `YanXiaoBei-0.3.3-win-x64-Setup.exe`。首次安装默认使用 `%LOCALAPPDATA%\Programs\BJUT-YanXiaoBei`，重装默认使用上次登记的位置。也可输入完整路径或点“浏览”选择文件夹。选中或输入盘符根目录（如 `D:\`）时，向导会自动补全为 `D:\BJUT-YanXiaoBei`。选具体文件夹时直接使用该文件夹。程序只对当前用户生效，无需管理员权限。
3. 核对跟随选项和桌面快捷方式，点击“安装”。已安装时可点“重新安装”修复缺失的程序文件。
4. 选“立即启动”或从开始菜单打开“燕小北”。若只点“完成”且开启了跟随，下一次打开 Codex 时会自动启动。

想免安装试用，可将 `YanXiaoBei-0.3.3-win-x64.zip` 完整解压到独立目录，保留 `runtime` 文件夹，双击 `YanXiaoBei.exe`。便携版没有系统卸载记录。请勿将两种程序混放。

### 更换安装目录

- **推荐用 Setup 迁移**。先关闭桌宠。用新版 Setup 选择本机固定盘上的独立空目录，或输入尚未创建的目录。安装位置须为绝对路径，最长 172 个字符。核对跟随和快捷方式选项，再开始安装。程序迁移后保留原设置，其他文件留在原处。0.3.0 安装版只能从原位置用新版 Setup 迁移。
- **手动移动 0.3.1 及以上安装版**。先取消“跟随 Codex 启动”，等待至少 3 秒再退出桌宠。移动整个安装目录，确保 `.yanxiaobei-install`、`Uninstall.exe` 和 `runtime` 都随之移动。双击新目录的 `YanXiaoBei.exe`，核对开始菜单及桌面快捷方式，按需恢复跟随。自动更新和卸载会核验实际路径。若尚未在新位置启动，也可直接从新目录运行 `Uninstall.exe`。
- **已经移动或复制**。完整移动后直接从新位置启动即可，无需重装。原路径仍有安装副本时，其他副本不会接管登记。不要分批复制或手动合并两份程序。
- **原安装目录或标记丢失**。确认原安装确实丢失后，运行新版 Setup，选择空目录并确认重新安装。程序会重建安装登记，原处剩余的文件不会自动清理。旧副本即使找回，也无法再接管这次安装。

## 从 Windows 脚本版或 beta 版迁移

**从脚本版切换到 EXE 请手动安装一次。** beta.1 和 beta.2 只能打开发布页。beta.3 可直接检查正式版更新。Windows 脚本版原地更新后仍使用 `Start.vbs`。0.2.6、0.2.7 请点“暂时忽略”，不要点“立即更新”，按[旧版修复步骤](../docs/BEGINNER.md)操作。

1. 保持 Codex 运行，右键旧桌宠选择“关闭桌宠”。无需卸载或清除设置。
2. 按上节操作。旧安装版直接运行新版 Setup。便携版将新版 ZIP 完整解压到独立目录，保留原目录以便回退。脚本用户任选其一。
3. 启动新版，检查窗口位置、额度气泡和任务面板，再从右键菜单核实“跟随 Codex 启动”。在“运行诊断”中核对版本。

- 脚本版、便携版和安装版共用当前用户的 `%LOCALAPPDATA%\BJUT-YanXiaoBei`。不用选择旧目录。安装时原样保留窗口位置、额度气泡和任务面板开关、已忽略的更新版本与本地状态缓存。后续修改偏好会影响共用它的其他版本。Codex 账号文件和会话不参与迁移。
- 新用户默认跟随 Codex 启动。已有用户默认沿用原来的选择。保持勾选会让安装版接管原来的跟随入口，取消勾选会关闭共用的跟随开关。遇到同名的其他应用快捷方式，请先改名或取消对应选项。
- 试用其他 EXE 时会保留原来有效的跟随入口。若要切换，0.3.2 起可右键目标 EXE 桌宠，选择“切换到当前副本跟随”。该项只在检测到其他有效跟随入口时显示。脚本版和旧版仍可先关闭跟随，等待至少 3 秒再开启。
- 安装版从 0.3.1 起不再为卸载保存旧跟随入口。安装或迁移失败时，程序仍会尝试回滚程序文件、系统登记、快捷方式和设置。若提示回滚不完整，请保留提示的备份目录。
- 同一时间只能运行一个燕小北。桌宠右键菜单中的“运行诊断”会检查本机运行环境、任务、额度和 GitHub，报告不包含会话标题、账号、路径或原始错误。

## 在桌宠内更新

1. 桌宠启动后会自动检查 GitHub，也可右键选择“检查更新”。候选版会检查更高的候选版和正式版，跳过 beta 版。正式版只接收更高的正式版。分支提交和 Actions 测试包不会触发更新。
2. 发现新版时，先核对版本和更新摘要。0.3.3 起，摘要会去重并优先展示最多五条变更。点击“立即更新”才开始下载，下载期间可以取消。选择“忽略此版本”后，仍可通过右键手动检查。
3. 保持 Codex 运行。安装版和便携版都会使用同一份新版 Setup 和 `SHA256SUMS.txt` 核对 SHA256。校验通过后，更新程序会在原目录逐个替换程序文件，保留设置和其他文件，然后重新启动桌宠。便携版只使用安装包中的程序文件，不会增加系统安装记录。

从 0.3.1 起，正式版先用 GitHub API 核对最新正式发布的附件，2.5 秒内没有结果时提前查询发布列表。手动检查与正在执行的检查共用请求，完成后再点会重新联网。候选版直接查询列表，保留候选版之间的更新。API 不可用时，候选版会尝试从发布订阅读取版本，再核对校验清单中的 Setup 文件名和安装包响应头。订阅不标明预发布状态，正式版此时只提供手动核对入口。如提示发布列表不完整，请稍后重试或打开发布页。新版窗口未能启动时，更新程序会尝试恢复并重启原版。

下载中断或校验失败时，当前桌宠继续运行。程序文件替换失败时会尝试回滚。若提示回滚不完整，请保留提示的备份目录。也可打开 [GitHub 发布页](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases) 手动更新。下载后先关闭桌宠，安装版运行新版 Setup，便携版解压到新目录。请勿用脚本版 `Update.vbs` 更新 EXE。

## 卸载和切回

卸载前请关闭桌宠。在 Windows“设置 → 应用 → 已安装的应用”中搜索“燕小北”并选择卸载，或运行安装目录里的 `Uninstall.exe`。默认保留位置、面板开关等个人设置。只有勾选清除设置并再次确认，才会清理本项目的共享偏好和缓存。安装目录中的个人文件不会随程序删除。

卸载程序会从临时副本运行，退出后自动清理该副本和本次创建的空目录。若系统策略限制 Windows PowerShell，更新或卸载可能无法完成，请根据提示处理。

**从 0.3.1 起**，卸载只移除登记的安装版及其快捷方式，关闭该安装版的跟随启动。即使保留设置，也不会恢复旧入口或启动旧桌宠。已经切换到其他副本的跟随入口及跟随状态保持不变。

**手动切回**。打开脚本版的 `windows-companion/Start.vbs` 或便携版的 `YanXiaoBei.exe`，右键开启“跟随 Codex 启动”。如果仍有其他副本负责跟随，请按上文“切换到当前副本跟随”的步骤操作。

移走便携版前，若它正在跟随，请先取消跟随，等待至少 3 秒再关闭桌宠。更多操作见 [离线使用说明](START-HERE.html)。

## English

[Installation](../docs/INSTALL.en.md#windows-exe) · [FAQ](../docs/FAQ.en.md) · [Architecture](../docs/ARCHITECTURE.en.md) · [Release checks](../docs/RELEASE.en.md)

Right-click the pet → 语言 / Language → English. Your selection is saved. To switch back, choose 简体中文. Use the language button in Setup or Uninstall. Check the selected path and shortcut options. To move an installed copy, close the pet and run Setup again with the new destination. Keep the installation separate from your source repository. Use a matching package and verify it against SHA256SUMS.txt. The app is unsigned.

Use x64 on Windows 10 or 11 with an Intel or AMD processor. For Windows 11 on Arm choose the ARM64 package. Setup, updates and removal need .NET Framework 4.8 on x64 or 4.8.1 on ARM64. Open the signed-in Codex desktop client and close any existing pet first.

- For an installed copy, open Setup.exe. Use the language button, pick a separate writable folder on a local fixed drive and choose whether to start with Codex. Selecting a drive root adds BJUT-YanXiaoBei. Setup can move the registered installation later.
- For a portable copy, extract the full ZIP into its own folder, keep the runtime directory and open YanXiaoBei.exe. Keep it separate from installed copies. Opening another copy alone does not transfer startup ownership. To switch, disable Start with Codex, wait three seconds and enable it in the preferred copy.
- Use Check for updates. Installed and portable copies keep their format and CPU architecture. Windows script versions 0.2.6 and 0.2.7 must select 暂时忽略 (Not now). Do not click 立即更新 (Update now). Extract the matching repair tool outside the old folder. Keep the inner ZIP intact, close the pet and run Repair.cmd. Kits with language selection accept `Repair.cmd en`. Select the old folder containing VERSION.txt, Update.vbs and Uninstall.vbs, confirm the path and check VERSION.txt afterwards.
- To remove an installed copy, close the pet and use Settings → Apps → Installed apps → YanXiaoBei or Uninstall.exe. Keep settings if another copy needs them. To remove the script package, run Uninstall.vbs. Before removing a portable copy, disable its startup option, wait three seconds, close it and delete only its own folder.

Drag the pet to move it. Right-click to show or hide quota and tasks, change scale, hide task titles or quit. Select a task to request its original conversation in a compatible desktop client. The 5H and 7D bars show remaining quota. For a weekly-only plan the 5H row says there is no separate five-hour limit. No quota data means the service has not provided a usable figure.

Use Run diagnostics to check the data service, task signals, quota and updates. If data is missing, verify your Codex sign-in, CLI and permissions first. Retry after reconnecting. Check the network and proxy for a GitHub timeout. Review any copied report before sharing. Enable completion notifications only if you want them and allow them in system settings. The Windows script edition has no system notification switch.

## 构建和验证

在项目根目录执行以下命令。默认目标是 Windows x64，使用 PowerShell 7.4 或以上版本、.NET 10 SDK 和 Windows 的 .NET Framework 4.8。首次构建需要获取 .NET 运行时包和官方 Node.js 22.24.0 Windows x64 压缩包。可通过 `-Dotnet` 指定 SDK 可执行文件，或用 `-NodeArchive` 指向已下载的原始 ZIP。脚本会校验压缩包和内置可执行文件。

### Windows x64

默认构建在 `.test-output/build/<版本>/windows` 中生成安装包、便携 ZIP、校验清单和解包目录。只测试解包版时，给构建命令加 `-SkipArchive`，输出到同级的 `unpacked`，跳过安装包和 ZIP。下列验证命令使用完整构建结果。

```powershell
pwsh -NoProfile -STA -File scripts/Build-WindowsExe.ps1
pwsh -NoProfile -STA -File tests/test-exe-parity.ps1
pwsh -NoProfile -File tests/Test-FollowRestore.ps1
$folder = '.test-output/build/0.3.3/windows/YanXiaoBei-0.3.3-win-x64'
pwsh -NoProfile -File tests/Test-WindowsSetup.ps1 -Setup "$folder-Setup.exe"
pwsh -NoProfile -File tests/Test-ExeHandoff.ps1 -Baseline $folder
pwsh -NoProfile -File tests/Test-WindowsExe.ps1 -Folder $folder
```

### Windows ARM64

在 Windows 11 ARM64 上使用 .NET Framework 4.8.1。安装向导和卸载工具通过 NuGet 获取固定版本的 4.8.1 引用程序集，脚本先校验下载包的 SHA-256。微软提供了 [Windows 与 .NET Framework 版本对照](https://learn.microsoft.com/en-us/dotnet/framework/install/on-windows-and-server)。主程序和私有 Node.js 使用 ARM64 原生构建。

```powershell
$version = (Get-Content VERSION.txt -Raw).Trim()
$arm = ".test-output/build/$version/windows-arm64/YanXiaoBei-$version-win-arm64"
pwsh -NoProfile -STA -File scripts/Build-WindowsExe.ps1 -Arch arm64
pwsh -NoProfile -File tests/Test-WindowsExe.ps1 -Folder $arm
pwsh -NoProfile -File tests/Test-WindowsSetup.ps1 -Setup "$arm-Setup.exe"
pwsh -NoProfile -STA -File tests/Test-ExeHandoff.ps1 -Arch arm64 -Baseline $arm
```

两种架构的构建共用版本号、数据协议和 `ui-settings.json`。自动更新按桌宠进程的架构选择同架构安装包，在 ARM 设备上运行的 x64 副本继续使用 x64。使用 `-NodeArchive` 时须选择与目标架构对应的官方压缩包。跨架构编译会检查 PE 文件及包内容，须在对应机器上另行运行应用和安装自测。既有 0.3.1 和 0.3.2 的 Windows EXE 仅提供 x64，以下历史迁移测试使用 x64 包。

### Windows x64 迁移与验收

重复构建时可加 `-OutputDirectory .test-output/windows-run-2`，同时把 `$folder` 的前缀换成相应路径。指定的是最终输出目录，必须尚不存在，且位于仓库的 `.test-output` 下或仓库外。兼容包由 `scripts/Package.ps1` 单独生成，默认写入 `.test-output/build/<版本>/legacy`。两种构建都不会写入仓库的 `dist`。

`Test-FollowRestore.ps1` 在独立目录验证跟随入口的切换与回滚，检查卸载不会启动旧版，也不会停止已手动切换到脚本版的跟随进程。测试不替换当前用户的启动项。

建议先用 0.3.2 正式版安装包和便携包验证迁移。如果保留了 beta.3、rc.1、rc.2、rc.3、0.3.0 和 0.3.1 的原包，也可逐版验证。请将每一版的 `SHA256SUMS.txt` 放在同版 Setup 旁，按实际位置修改示例路径。

```powershell
$baseline = '0.3.2'
$previous = "dist/$baseline/YanXiaoBei-$baseline-win-x64"
pwsh -NoProfile -STA -File tests/Test-ExeMigration.ps1 -PreviousSetup "$previous-Setup.exe" -PreviousPortable "$previous.zip" -Setup "$folder-Setup.exe"
```

如有 0.3.1 原包，将上面的 `$baseline` 改为 `0.3.1` 后重跑。更早版本的迁移验证还需要对应的原包。

```powershell
$previous = 'dist/0.3.0-beta.3/YanXiaoBei-0.3.0-beta.3-win-x64-Setup.exe'
pwsh -NoProfile -STA -File tests/Test-ExeMigration.ps1 -PreviousSetup $previous -Setup "$folder-Setup.exe"
$previous = 'dist/0.3.0-rc.1/YanXiaoBei-0.3.0-rc.1-win-x64-Setup.exe'
pwsh -NoProfile -STA -File tests/Test-ExeMigration.ps1 -PreviousSetup $previous -Setup "$folder-Setup.exe"
foreach ($rc in '0.3.0-rc.2','0.3.0-rc.3','0.3.0') {
    $previous = "dist/$rc/YanXiaoBei-$rc-win-x64"
    pwsh -NoProfile -STA -File tests/Test-ExeMigration.ps1 -PreviousSetup "$previous-Setup.exe" -PreviousPortable "$previous.zip" -Setup "$folder-Setup.exe" -LegacyWindowsZip 'dist/0.2.12/bjut-yanxiaobei-windows.zip'
}
```

迁移测试使用独立目录和临时注册表项，验证旧设置、覆盖安装、回滚和卸载。beta.3 覆盖关闭跟随后的手动升级，rc.1 覆盖原先开启跟随但没有入口备份的情况。rc.2、rc.3 和 0.3.0 用例先接管 0.2.12 的旧跟随入口，再检查跨版本更新和卸载后不会恢复或启动旧版。跨进程测试使用隔离程序与模拟下载。完整步骤见[发布验收](../docs/RELEASE.md)。

- 构建时使用 [项目文件](YanXiaoBei.csproj) 的版本号，只改写发布副本中的数据桥版本。原始 XAML、57 帧素材和动画时间表取自 `windows-companion`。修改 `shared/bridge/` 后，在仓库根目录依次运行 `node scripts/Sync-Bridge.cjs` 和 `node macos-companion/scripts/prepare-assets.cjs`，同步 Windows 与 Mac 使用的数据桥。
- 如需提供应用内更新，请在本项目的 GitHub Release 中使用 `v<版本号>` 标签，上传同一提交生成的 `YanXiaoBei-<版本号>-win-x64-Setup.exe`、`YanXiaoBei-<版本号>-win-arm64-Setup.exe` 和汇总的 `SHA256SUMS.txt`，保留原文件名。建议同时上传便携 ZIP 供手动下载。beta 和 rc 请勾选预发布。
- 离线自检使用临时目录，验证窗口生命周期、语言切换、长英文布局、设置恢复、跟随快捷方式、任务、额度、诊断和子进程恢复。模拟下载测试覆盖重定向、大小限制、校验失败、取消和重试。构建脚本随后生成 ZIP，编译安装程序并在隔离环境中测试安装和卸载，重新解压 ZIP 逐文件核对内容，最后写入两个产物的 SHA256 校验值。构建通过后才将完整目录移到目标位置。构建过程中出错，可在目标目录的上级查看 `windows-failed-*.log`。
- 界面对比测试在同一 WPF 环境下按四种 DPI 渲染新旧面板，比较像素并测量重复状态的处理时间和当前线程分配量。结果仅反映该项操作。
- 跨进程测试使用独立的设置和跟随入口。脚本在临时目录编译两份使用独立单实例锁的测试程序，模拟 GitHub 提供的安装包和校验清单，验证启动失败回滚、成功升级、首次渲染及临时文件清理。测试包只在本机使用。
- Codex 正在运行且已登录时，可给 `Test-WindowsExe.ps1` 追加 `-Live`。此检查读取当前账号的任务和额度，并查询 GitHub。它使用隔离目录和透明测试窗口，不写入原桌宠设置。
- 旧版回归仍使用 `powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File scripts/Test.ps1`，需提供 Node.js 22 或以上版本。macOS 实机测试另行执行。

### Build and test on Windows

Run the commands above from the project root using PowerShell 7.4 or newer and the .NET 10 SDK. For x64, run `scripts/Build-WindowsExe.ps1` with its default options. For ARM64, use `-Arch arm64` on Windows 11 on Arm with .NET Framework 4.8.1. Supply a matching official Node.js archive with `-NodeArchive` to reuse a local download. Use a new directory under `.test-output` for each build.

Each native build tests the pet, language switching, Setup and Uninstall in an isolated profile. Run `tests/Test-ExeHandoff.ps1` with the same `-Arch` and the extracted program folder as `-Baseline` to test update, restart and rollback. Cross-compilation alone cannot verify the native desktop interactions. Test previous x64 releases in the x64 job. Keep the two architectures' `SHA256SUMS.txt` files separate until release assembly.
