# 安装与使用

**简体中文** · [English](INSTALL.en.md)

[English guide](BEGINNER.md#english) · [中文界面](PREVIEW.md#切换语言) · [English screenshots](README.en.md#switch-languages)

从 v0.3.3 起，增强版可切换语言。右键燕小北，选择“语言 / Language” → “简体中文”或“English”。默认使用简体中文，切换立即生效，下次启动会记住选择。原生素材包没有独立菜单。

Starting with v0.3.3, right-click the pet → **语言 / Language** → English or 简体中文. Changes apply immediately and are saved for next time. The native artwork pack has no separate menu.

[返回首页](../README.md)

从 0.3.2 起，Windows EXE 可从“显示与提醒”调整缩放、隐藏标题或开启系统完成通知。跟随切换失败时请核对原入口，必要时重新打开旧副本或重新登录 Windows。原版快捷方式恢复后，之前已退出的观察进程不会被强行启动。

第一次安装请先看 [零基础安装步骤](BEGINNER.md)，或双击解压根目录的 START-HERE.html。下面是补充细节，不要求普通用户先理解 PATH、CLI 或 PowerShell。

## 先选版本

切换语言时，位置、面板和当前任务都会保留。会话标题、仅有一种语言的发布说明和系统消息会保留原文。

Windows 10 / 11 的 Intel 或 AMD 电脑选 x64。Windows 11 ARM64 选文件名中带 win-arm64 的 Setup 或 ZIP。安装、更新和卸载在 x64 上需要 .NET Framework 4.8，在 ARM64 上需要 4.8.1。原有 x64 版检查更新时仍会选择 x64。若要在 Windows 11 ARM64 上改用原生版，请退出桌宠并手动运行 ARM64 Setup，保留个人设置。

只想更换 Codex 自带桌宠的外观，可以选原生素材包。要查看额度和任务，按系统选 Windows、macOS 或 [Linux](#linux) 增强版即可。

[0.3.3 正式版](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) 提供 Windows、macOS 和 Linux 的 x64、ARM64 安装包、便携包及校验文件，同时保留 Windows 脚本包和 Mac 源码包。正在使用 Windows EXE 或已安装的 Mac 应用（0.3.0、0.3.1、0.3.2、0.3.0-rc.1 至 rc.3）时，右键“检查更新”，核实目标为 0.3.3 后点“立即更新”。无需先卸载。

[查看安装和卸载界面](PREVIEW.md) · [Mac 安装、升级与构建](MACOS.md)。下面的 PowerShell 和 VBS 命令仅用于 Windows。

## 原生素材版

### 手动安装

默认目录结构：

```text
Windows: %USERPROFILE%\.codex\pets\bjut-yanxiaobei\
macOS:   ~/.codex/pets/bjut-yanxiaobei/

bjut-yanxiaobei/
├── pet.json
└── spritesheet.webp
```

如果设置了 `CODEX_HOME`，改用它下面的 `pets/bjut-yanxiaobei/`。复制的是内层素材文件夹，不是整个仓库；不要额外套一层同名目录。

本仓库在 Windows 验证了素材格式和安装脚本。macOS 的路径说明仅适用于支持同一 v2 本地宠物格式的客户端，未在本次发布中实机验证。

复制后在支持该功能的桌面客户端里打开设置中的 Pets，刷新列表并选择 BJUT 燕小北；用 `/pet` 或对应菜单唤醒 / 隐藏。菜单名称可能随客户端版本变化。[官方桌宠说明](https://learn.chatgpt.com/docs/pets)

本包包含透明 WebP 图集，规格为 1536 × 2288、8 × 11、`spriteVersionNumber: 2`。不要裁成别的尺寸再安装，也不要直接把它当作网页自定义宠物上传包。

### Windows 安装脚本（完整仓库包）

在仓库根目录打开 PowerShell：

```powershell
# 首次安装
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Install-CodexPet.ps1

# 已有同名版本：先备份再覆盖两个素材文件
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Install-CodexPet.ps1 -Force

# 只查看将要执行的操作
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Install-CodexPet.ps1 -WhatIf
```

可通过 `-CodexHome '你的 Codex 数据目录'` 指定目录。脚本不修改客户端程序或其他桌宠。

### 卸载

先在客户端里切换到其他宠物或隐藏桌宠，再运行 `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Uninstall-CodexPet.ps1 -Confirm:$false` 并刷新列表。加 `-RemoveBackups` 可一并删除本项目安装器产生的备份；加 `-WhatIf` 可先预览。不会删除 Codex 自己的偏好、账号或其他宠物。

## Windows EXE

Windows 11 ARM64 下载 [ARM64 Setup](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-arm64-Setup.exe) 或 [ARM64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-arm64.zip)。Windows x64 下载 [Setup](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-x64-Setup.exe) 或 [便携 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-x64.zip)。当前 EXE 尚未签名，请核对来源并对照 [SHA256SUMS.txt](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt) 校验。两种架构均内置 .NET 10 和 Node.js。更新和卸载还会用 Windows PowerShell 5.1 清理临时文件。

1. 保持 Codex 运行，右键关闭旧桌宠。脚本版自动更新仅替换脚本，切换到 EXE 时需要手动安装一次。
2. 以 x64 为例。**安装版**运行 `YanXiaoBei-0.3.3-win-x64-Setup.exe`，核对跟随和快捷方式选项。**便携版**将同版 ZIP 完整解压到独立目录，双击 `YanXiaoBei.exe`。这两种方式任选一种。
3. 位置、面板开关和跟随选择沿用同一用户的 `%LOCALAPPDATA%\BJUT-YanXiaoBei`。不必删除旧程序或清除设置。升级后请从右键菜单核实跟随选择和诊断中的版本号。
4. 以后从右键选择“检查更新”，发现更高正式版后点“立即更新”。安装版和便携版都使用同一份 Setup 和 `SHA256SUMS.txt`，只更新各自的程序文件。不要用 `Update.vbs` 更新 EXE。
5. 卸载安装版时，关闭桌宠后从 Windows“设置 → 应用 → 已安装的应用”中选择燕小北。默认保留个人设置。移走便携版前，若它正在跟随，请先取消跟随，等待至少 3 秒再关闭桌宠。

从 rc.3 起，试用其他 EXE 时会保留原来有效的跟随入口。若要切换，0.3.2 起可右键目标 EXE 桌宠，选择“切换到当前副本跟随”。该项只在检测到其他有效跟随入口时显示。脚本版和旧版仍可先关闭跟随，等待至少 3 秒再开启。原路径在本地固定盘且旧 EXE 已确定移走时，启动新副本可修复失效入口。

**从 0.3.1 起**，卸载只移除登记的安装版及其快捷方式，并关闭该安装版的跟随启动。即使保留设置，卸载也不会恢复或启动旧版。已手动切换到脚本版或便携版的跟随入口保持不变。想切回旧版时，请手动打开原程序并按需开启跟随。旧版卸载行为见[常见问题](FAQ.md)。

### Windows 安装版换目录

- **推荐用 Setup 迁移**。先右键关闭桌宠。用 0.3.1 或更新的 Setup 重装，默认沿用上次登记的位置。点“浏览”选择本机固定盘上的独立空目录，或填入新目录的绝对路径（最长 172 个字符）。选中或输入盘符根目录（如 `D:\` 或 `D:/`）时，向导会将安装位置补全为 `D:\BJUT-YanXiaoBei`。只写 `D:` 属于相对路径，不能使用。若已指定 `D:\Apps\燕小北` 等文件夹，向导会保留该路径。核对跟随和快捷方式选项，再开始安装。仅迁移已知程序，保留个人设置，其他文件留在原处。0.3.0 安装版只能从原位置用新版 Setup 迁移。
- **手动移动 0.3.1 及以上安装版**。先取消“跟随 Codex 启动”，等待至少 3 秒再退出桌宠。移动整个目录，保留 `.yanxiaobei-install`、`Uninstall.exe` 及所有子目录。双击新位置的 `YanXiaoBei.exe`，核对开始菜单和桌面快捷方式，按需恢复跟随。自动更新和卸载均核验实际路径。尚未启动时也可直接运行新目录中的 `Uninstall.exe`。
- **已经移动或复制**。完整移动后直接从新位置启动即可，无需重装。程序只在安装标记一致且原路径已不存在时自动修复登记。两份并存请先核对位置，避免手动覆盖。便携版无需安装。
- **原安装目录或标记丢失**。确认原安装确实丢失后，用新版 Setup 选择空目录并确认重新安装。原处剩余文件不会自动清理。登记重建后，即使找回旧副本，也不能再由它接管新安装。

## Windows 脚本版

### 运行条件

- Windows 桌面环境，支持 WPF；Windows 10 / 11 为预期目标，具体版本应自行验证。
- 已安装、已登录且可正常工作的 Codex 桌面客户端。
- [Node.js](https://nodejs.org/en/download) 22 或更新版本，包含在 PATH 中；测试使用 Node.js 24.19.0。
- Windows PowerShell 5.1（默认启动器使用它），或 PowerShell 7 手动启动。
- 可用的 Codex 可执行文件。程序优先寻找桌面客户端的本地 CLI，也支持环境变量 `CODEX_EXE` 或 PATH 中的 `codex`。

不捆绑 Node.js、Codex、账号或访问令牌。没有第三方 npm 包，不需要运行 `npm install`。

### 安装与启动

1. 解压完整项目或 Windows 版发布包到长期保留的目录，例如你自己的应用文件夹。
2. 在 Codex 中登录并确认能执行任务。若运行旧私人版燕小北，先右键关闭旧版；两者使用同一个单实例锁，避免重复运行。
3. 进入 `windows-companion`，双击 `Start.vbs`。它以隐藏方式启动 PowerShell，不应留下终端窗口。
4. 若连接失败，查看提示；用 `Start-Debug.cmd` 启动会保留调试窗口，便于阅读错误。**只有调试入口会故意留下终端。**

任务活动面板会在每一行显示 `Codex`，只表示本机 Codex 任务；普通 ChatGPT 聊天不读取、不展示。没有 Codex 活动时显示空闲。0.2.5 起，即使常用桌面日志缺失，也会从最近本机会话中寻找正在运行的顶层 Codex 任务。

若设备禁用了 Windows Script Host / VBScript，可在你自己打开的 PowerShell 中运行（终端关闭会影响这种手动启动方式）：

```powershell
# 位于仓库根目录
powershell -NoProfile -ExecutionPolicy Bypass -STA -File .\windows-companion\Launch.ps1

# 已安装 PowerShell 7 时
pwsh -NoProfile -ExecutionPolicy Bypass -STA -File .\windows-companion\Launch.ps1
```

执行策略参数只用于本次进程，不修改系统永久策略。受组织策略限制时应按管理员要求操作，不建议为了桌宠关闭系统安全功能。

### 跟随启动：新安装首次启动默认开启

仅下载或解压 ZIP 不会执行任何程序。新用户第一次双击 `Start.vbs` 并成功找到 Node.js 后，桌宠会为当前用户创建 Windows 登录启动项；下次登录时运行轻量观察器，看到 Codex 桌面窗口才启动燕小北。不是让桌宠代你启动 Codex，也不修改 Codex 客户端文件。Codex 全部窗口和 GUI 进程退出后，桌宠会在约 1 秒内自动关闭；此行为与“跟随 Codex 启动”是否勾选无关。已有本地设置的老用户不会被强制重新开启。

右键桌宠 → 取消勾选“跟随 Codex 启动”即可关闭，登录启动项与观察器会停止；再次勾选可恢复。手动关闭桌宠后，观察器不会立刻把它重新打开；下一次检测到新一轮 Codex 启动才会触发。右键“使用说明”可随时打开随包附带的离线指南。

也可从仓库根目录执行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\windows-companion\Configure-Autostart.ps1 -Enable
powershell -NoProfile -ExecutionPolicy Bypass -File .\windows-companion\Configure-Autostart.ps1 -Disable
```

脚本版启用后不要随意移动文件夹。需要移动时先关闭跟随启动，移动后从新位置启动并重新启用。默认启动项名称为 `BJUT-YanXiaoBei-Codex.lnk`。原有私人版的启动项不会被本项目删除；迁移时请自行停用旧版，避免旧路径重新启动旧程序。

### 数据位置与更新

默认运行数据写入 `%LOCALAPPDATA%\BJUT-YanXiaoBei\`：

| 文件 | 用途 |
| --- | --- |
| `bridge-state.json` | 原子更新的额度、任务状态及来源诊断缓存，可能含任务标题 / ID、本机路径和错误摘要 |
| `badge-position.json` | 桌宠位置 |
| `ui-settings.json` | 气泡与任务面板显示偏好 |
| `autostart-enabled.flag` | 是否主动开启跟随启动 |
| `autostart-configured.flag` | 记住已做过跟随开关选择，避免关闭后被下次启动重置 |
| `update-preferences.json` | 被忽略的 GitHub Release 版本号 |

使用 Windows 0.2.8 至 0.2.12、0.3.0、0.3.1、0.3.2 脚本独立包时，右键“检查更新”并点击“立即更新”，也可以双击根目录的 `Update.vbs`。从 0.2.11 起，桌宠在后台下载并校验版本、SHA256 和启动文件，准备就绪才退出。下载或校验失败时，旧桌宠继续运行。根目录的 `Update.vbs` 仍会单独询问是否更新。

从 0.2.12 发起的更新会显示各阶段进度。网络短暂中断时会自动重试。已拿到官方校验文件但 ZIP 下载失败时，可以选择同版本的本地 Windows ZIP。校验未通过请重新下载。更新程序会等待新版窗口启动确认，超时会提示旧文件备份位置。若没有看到桌宠，请打开 Codex，再双击 `windows-companion/Start.vbs`。保留备份直到确认运行正常。

遇到持续离线或任务不刷新时，右键“运行诊断”，根据提示检查环境后点“重新检测”。Windows 会请求 GitHub 的公开发布列表。只在主动点击“复制诊断报告”时写入剪贴板。

**Windows 0.2.6 / 0.2.7 独立包用户请点“暂时忽略”，不要点“立即更新”。** 下载[旧版离线修复包](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.3.3.zip)并完整解压到旧目录之外。保留内层 ZIP。关闭旧桌宠，双击 `Repair.cmd`，选择含有旧版 `VERSION.txt`、`Update.vbs`、`Uninstall.vbs` 的根目录并核对路径。确认后直接修复至 0.3.3。即使核心目录已缺失，仍可通过两个原版入口和版本号识别。自行修改过的同名程序和文档请提前备份。详见[更新排错](FAQ.md)。

0.2.9 起，只有独立的 Windows 安装目录可以原地安装 Windows 更新。若从 Git 仓库或完整多平台源码包运行，桌宠仍会检查更新，点击“立即更新”会提示并打开发布页。请通过 Git 更新源码，或把 Windows ZIP 解压到独立目录。

0.2.8 起不再删除整个核心目录，而是备份后逐文件原子替换，最后写入版本号；短暂占用会重试，替换或清理失败会回滚。更新前暂停当前安装的跟随观察器和后台进程，完成后恢复原有跟随行为，不改变跟随开关。若回滚也失败，错误提示会提供保留的备份位置，请保留备份、关闭占用文件的程序后手动恢复或重新下载。不要在更新进行中移动安装目录或修改核心文件。

若无法原地修复，请保留旧目录，将修复包内的 `bjut-yanxiaobei-windows.zip` 或[发布页](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases)的 Windows 独立包解压到新文件夹。若旧桌宠仍在运行，先关闭旧版的“跟随 Codex 启动”并退出旧桌宠，再运行新文件夹的 `windows-companion/Start.vbs`。需要跟随时，在新版右键重新开启。保留原有用户数据，无需清除设置或退出 Codex。

增强版每次启动会联网检查 GitHub Release，启动检查失败会静默重试一次。也可以右键燕小北，选择“检查更新”。从 0.3.1 起，正式版优先查询最新一条正式发布，2.5 秒仍未收到结果时会提前尝试备用查询。候选版仍查询发布列表。检查更新无需 GitHub 令牌。

Windows 查询和更新下载使用系统代理，也支持 `HTTPS_PROXY`。未开代理时尝试直连。Mac 使用系统代理。Mac 应用安装后可校验并替换应用，源码版只打开发布页。

发现更高版本后，桌宠优先展示发布说明里以“新增”“修复”“优化”等开头的条目。0.3.3 起，更新摘要会去重并保留最多五条。Windows 的长说明可换行、滚动阅读并点击“立即更新”。“忽略此版本”记录本次提示的版本号，直到下一个更高版本才再提示。“暂时忽略”不写入偏好，下次启动仍会提醒。分支提交不会触发更新。原生素材版无法修改 Codex 宿主的右键菜单。

可选环境变量：`NODE_EXE` 指定 Node 可执行文件，`CODEX_EXE` 指定 Codex 可执行文件，`CODEX_HOME` 指定 Codex 数据目录，`YANXIAOBEI_DATA_DIR` 指定助手运行数据目录。平时不需要设置。

### 卸载

1. 双击 Windows 发布包根目录的 `Uninstall.vbs`。无需命令行；卸载入口不放入右键菜单，以避免误触。
2. 选择“是”会保留 `%LOCALAPPDATA%\BJUT-YanXiaoBei` 中的位置、面板、更新忽略和缓存，只移除核心文件与跟随启动项；选择“否”会连本地设置和缓存一起清除；取消则不做任何删除。
3. 若安装目录中有用户自己放入的无关文件，卸载程序会保留这些文件并留下外层目录；如还安装了原生素材版，请按上面的原生卸载步骤另行移除。
4. 混合源码包卸载只移除 Windows 核心和入口，保留其他平台目录与共享文档；Git 仓库或链接目录拒绝卸载。被占用的空目录会保留并提示，文件无法删除则明确报错且不清除设置；关闭占用程序后可重新执行。卸载不会回滚已删除的核心文件。

以上操作不需要删除 `.codex` 目录，不应触碰其中的登录信息、任务或其他宠物。

## Linux

下载 [x64 TAR.GZ](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-x64.tar.gz)（[校验](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-x64.tar.gz.sha256)） 或 [arm64 TAR.GZ](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-arm64.tar.gz)（[校验](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-arm64.tar.gz.sha256)）。安装与便携运行共用同一个包。

目标系统为 Ubuntu 22.04、24.04 和 Debian，架构为 x64、ARM64。需要 Python 3、X11 或 XWayland 图形会话、允许用户命名空间的 Electron 沙箱环境及能正常登录的 Codex CLI。无图形界面的服务器不能显示桌宠。不要为了启动桌宠关闭沙箱。

[ChatGPT Linux 桌面版支持列表](https://learn.chatgpt.com/docs/linux/linux-app)包含 Ubuntu 24.04、Debian 13 等。Ubuntu 22.04 或没有兼容桌面客户端时可使用已登录的 CLI。在终端运行 `uname -m`，x86_64 选 x64，aarch64 选 arm64。

- 对照同一构建的 .sha256 校验 .tar.gz，完整解压到新目录。打开该目录下的终端，便携运行用 `./yanxiaobei`，安装到当前用户目录用 `./install.sh --lang zh-CN`，英文用 `./install.sh --lang en`。
- 在右键或托盘菜单中选择“选择 Codex CLI…”指定路径。安装版可勾选“登录时启动”。“跟随 Codex 显示”会观察桌面客户端或独立 CLI 进程。双击打开和跳转到具体会话需要桌面客户端支持。
- 右键“检查更新”，有新版时点“前往更新”打开发布页。先退出桌宠，校验同架构新包，解压到新目录，再运行 `./install.sh`。便携版改从新目录启动。
- 退出后运行 `~/.local/share/BJUT-YanXiaoBei/uninstall.sh` 卸载安装版。保留 `$XDG_CONFIG_HOME/BJUT-YanXiaoBei/linux.json`，默认在 `~/.config/BJUT-YanXiaoBei/linux.json`。便携版只需移除自己解压的目录。
