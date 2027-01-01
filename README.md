# BJUT 燕小北 · Codex Pet

**简体中文** · [English](docs/README.en.md)　｜　[下载正式版 v0.3.3](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) · [安装指南](docs/BEGINNER.md) · [常见问题](docs/FAQ.md)

写代码时看一眼桌角，就知道哪个任务在跑、哪个在等你确认，还剩多少额度。

**从 v0.3.3 起，增强版支持简体中文和英文。** 右键角色 → [语言 / Language](#切换语言) → **简体中文** 或 **English**。切换立即生效，下次启动会记住选择。原生素材包没有独立菜单。

<p align="center">
  <a href="docs/images/hero.png"><img src="docs/images/hero.png" alt="燕小北在桌面显示 Codex 的待确认任务、执行中任务和两行剩余额度"></a>
</p>

[选择下载包](#选择下载包) · [桌面效果](#桌面上的燕小北) · [切换语言](#切换语言) · [运行诊断](#右键菜单与运行诊断) · [安装](#安装和迁移) · [更新](#检查更新) · [卸载](#卸载和切换版本)

## 选择下载包

**只想换角色**，用下表中的原生素材包。**想看任务和额度**，先确认这台电脑能正常使用 Codex，再按系统选一种增强版。两种桌宠可以独立使用。

### 正式版

当前版本 **0.3.3**。首次安装推荐 Windows Setup 或 Mac DMG。Linux 安装和便携运行共用一个压缩包。已在使用旧版的用户请先看[升级步骤](#检查更新)。

安装包和便携包都自带运行环境，无需另外安装 Node.js。Mac 可在苹果菜单 → 关于本机查看芯片。[Intel Mac 上的 Codex 支持时间](https://help.openai.com/en/articles/20001756-end-of-intel-mac-support-for-chatgpt-and-codex)由宿主决定。

| 系统 | 安装包 | 便携包 | 校验 |
| --- | --- | --- | --- |
| Windows 10 / 11 x64 | [Setup.exe](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-x64-Setup.exe) | [Windows ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-x64.zip) | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt) |
| Windows 11 ARM64 | [Setup.exe](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-arm64-Setup.exe) | [Windows ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-arm64.zip) | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt) |
| macOS 13+ · Apple M 系列 | [arm64 DMG](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.dmg) | [arm64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.zip) | [DMG 校验](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.dmg.sha256) |
| macOS 13+ · Intel | [x64 DMG](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.dmg) | [x64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.zip) | [DMG 校验](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.dmg.sha256) |
| Linux x64 | [x64 TAR.GZ](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-x64.tar.gz) · 运行 `./install.sh` | 同一包 · `./yanxiaobei` | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-x64.tar.gz.sha256) |
| Linux ARM64 | [arm64 TAR.GZ](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-arm64.tar.gz) · 运行 `./install.sh` | 同一包 · `./yanxiaobei` | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-arm64.tar.gz.sha256) |

Windows EXE 尚未签名，Mac 应用使用临时签名，尚未完成 Developer ID 签名和 Apple 公证。下载后核对来源及对应版本的校验清单（[SHA256SUMS.txt](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt)）。遇到系统拦截，请保留系统安全保护。

> **Windows 0.2.6 / 0.2.7 用户请点“暂时忽略”，不要点旧弹窗的“立即更新”。** 升到正式版请把[离线修复包](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.3.3.zip)解压到旧目录外，保留内层 ZIP。关闭旧桌宠，运行 `Repair.cmd` 并选中含 `VERSION.txt`、`Update.vbs` 和 `Uninstall.vbs` 的旧版根目录。要切换到 EXE，请保留设置并手动运行 Setup。脚本版原地更新后仍使用 Start.vbs。

### 语言和桌面环境

Windows EXE、Windows 脚本版、macOS 和 Linux 增强版都能切换语言。会话标题、系统消息和只有一种语言的发布说明保留原文。Windows 安装与卸载向导、Mac 安装窗口也可以切换语言。

| 平台 | 选择和使用 |
| --- | --- |
| Windows 10 / 11 x64、Windows 11 ARM64 | 根据系统架构选择 Setup 或 ZIP，参阅[安装与迁移](docs/INSTALL.md)。 |
| macOS 13+ Intel、Apple Silicon | 按芯片选择 x64 或 arm64。客户端和 CLI 的支持范围见 [Mac 指南](docs/MACOS.md)。 |
| Ubuntu 22.04 / 24.04、Debian x64 与 ARM64 | 在 X11 或 XWayland 下使用已登录的 CLI，解压后运行 `./yanxiaobei` 或 [安装到个人目录](docs/INSTALL.md#linux)。 |

Windows 的更新沿用当前程序架构。在 Windows 11 ARM64 上从 x64 换到原生版，请先退出桌宠，保留个人设置，手动运行 ARM64 Setup。

### 脚本、源码和原生素材

| 下载 | 怎样启动 |
| --- | --- |
| [Windows 脚本包](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-windows.zip) | 安装 Node.js 22+，完整解压后双击 `windows-companion/Start.vbs` |
| [macOS 源码包](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos.zip) | 在 Mac 上按[分步指南](docs/BEGINNER.md)构建应用，需要 Node.js 22.12+ 和 npm |
| [原生素材包](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-native.zip) | 将内层 `bjut-yanxiaobei` 放入 Codex 的 `pets` 目录，在客户端刷新并选择燕小北 |

原生素材默认放在 Windows 的 `%USERPROFILE%\.codex\pets\` 或 Mac 的 `~/.codex/pets/`。设置过 `CODEX_HOME` 时，使用该目录下的 `pets`。需要所有源码可下载[完整项目包](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-codex-pet.zip)。

## 桌面上的燕小北

同时跑着几个任务时，燕小北会先提醒你处理需要确认的那一个。使用兼容的 Codex 桌面端时，**点任务行**回到对应会话，**双击角色**唤起 Codex。只使用 CLI 时，请在终端查看会话。删除或归档会话后，桌宠会在确认变化后移除对应的任务和提醒。

| 空闲 | 思考中 | 需要确认 | 已完成 | 出错 |
| :---: | :---: | :---: | :---: | :---: |
| ![空闲](docs/animations/idle.gif) | ![思考](docs/animations/running.gif) | ![等待确认](docs/animations/waiting.gif) | ![完成](docs/animations/review.gif) | ![出错](docs/animations/failed.gif) |

<p align="center">
  <a href="docs/images/windows-panel-zh.png"><img src="docs/images/windows-panel-zh.png" width="488" alt="燕小北正在思考，Windows ARM64 任务执行中，README 任务已完成，5H 剩余 72%，7D 剩余 56%"></a>
</p>

<p align="center">Windows EXE · 任务与额度为示例 · 点击截图可查看原图</p>

[Windows 显示模式](docs/PREVIEW.md#windows-独立增强版) · [Mac 任务面板](docs/PREVIEW.md#macos-任务活动)

本页使用实际界面离屏渲染，任务、额度、路径和检测结果均为示例。

点任务摘要右侧的小三角可展开或收起列表。拖动角色或额度气泡标题就能换位置。点额度气泡右上角的 **×** 只会隐藏气泡，右键可以再打开。想让桌面更清爽，可以把两块面板都隐藏。

- **5H / 7D** 分别显示五小时和每周剩余比例、距离重置还有多久。Pro 100、200、500 以接口实际返回的额度窗口为准。看到“∞ 无 5H 限制”时，用量仍计入 7D。
- **重置 ×N** 只显示可用次数，不执行兑换。`--` 表示暂时没有数据，`×0` 表示已知剩余次数为零。
- 任务活动展示本机检测到的近期 Codex 任务，不覆盖全部历史会话或其他设备。普通 ChatGPT 聊天不会出现在这里。0.3.3 起，任务列表未变化时会复用上次的排序和统计结果，等待确认和完成提醒仍会按时刷新。

**需要确认时**，任务列表会把等待你操作的会话放在前面。点“审核改动”就能回到相应会话，另一项测试可以继续运行。

<p align="center">
  <a href="docs/images/windows-expanded-zh.png"><img src="docs/images/windows-expanded-zh.png" width="488" alt="任务活动中，审核改动需要确认，运行测试仍在执行"></a>
</p>

**macOS 和 Linux** 共用同一套任务面板。下面用两项并行任务演示如何查看当前进度。

<p align="center">
  <a href="docs/images/macos-electron-zh.png"><img src="docs/images/macos-electron-zh.png" width="500" alt="macOS 和 Linux 共用面板，两项任务同时执行，5H 剩余 77%，7D 剩余 50%"></a>
</p>

### 选择桌面显示模式

**只看额度**　收起任务列表，保留任务总数、剩余额度和重置时间。

<p align="center">
  <a href="docs/images/windows-compact-zh.png"><img src="docs/images/windows-compact-zh.png" width="488" alt="收起任务列表后，额度气泡仍显示 5H 和 7D 的剩余比例及重置倒计时"></a>
</p>

**只有周额度的 Pro 账号**　5H 行会说明用量计入周额度。下图中的 23% 是本周剩余量。

<p align="center">
  <a href="docs/images/windows-pro-zh.png"><img src="docs/images/windows-pro-zh.png" width="488" alt="Pro 100 只有周额度时没有独立 5H 限制，7D 剩余 23%"></a>
</p>

**只留角色**　把两个面板都隐藏，仍能看到状态动画。右键角色可重新打开面板。

<p align="center">
  <a href="docs/images/windows-pet-only-zh.png"><img src="docs/images/windows-pet-only-zh.png" width="172" alt="隐藏两个面板后，桌面只保留正在思考的燕小北"></a>
</p>

[查看更多动作、移动动画和原生图集 →](docs/PREVIEW.md)

## 切换语言

右键燕小北，在“显示与提醒”下方打开 **语言 / Language**。

<p align="center">
  <a href="docs/images/windows-context-zh.png"><img src="docs/images/windows-context-zh.png" width="304" alt="Windows 右键菜单，语言入口位于显示与提醒和使用说明之间"></a>
</p>

选择 **简体中文** 或 **English**，勾号表示当前语言。切换后无需重启，窗口位置、面板开关和正在处理的任务都会保留。

<p align="center">
  <a href="docs/images/windows-language-zh.png"><img src="docs/images/windows-language-zh.png" width="210" alt="语言子菜单，简体中文已勾选"></a>
</p>

## 右键菜单与运行诊断

**显示与提醒**　右键 Windows EXE 的角色，打开“显示与提醒”，可以隐藏任务标题、选择 80% / 100% / 120% 缩放或开启系统完成通知。Mac 的对应开关位于菜单中。Windows 脚本版的“显示设置”提供隐藏标题和缩放。默认外观不变。

额度与会话列表分别刷新。会话查询超时时，桌宠会在任务区提示并自动重试，额度栏保留最近一次查询结果。0.3.3 起，即使 Codex 返回的提示文字变化，桌宠也能按错误类型区分会话和额度问题。需要立即恢复时，Windows 选择“重新连接数据服务”，Mac 选择“重新连接数据桥”。这项操作不会退出 Codex。

一直显示空闲、额度不刷新或找不到新版本时，右键燕小北 → **运行诊断**。先看 Codex 桌面端和数据桥，再看任务信号、额度数据和 GitHub。处理后点“重新检测”。Mac 会显示上一次检查更新的结果。

<p align="center">
  <a href="docs/images/windows-diagnostics-zh.png"><img src="docs/images/windows-diagnostics-zh.png" width="740" alt="运行诊断窗口中的十项检查，包括 Codex 桌面端、任务、额度和 GitHub"></a>
</p>

[查看运行诊断窗口](docs/PREVIEW.md#右键菜单与运行诊断)

需要反馈时可以先预览，再点 **复制诊断报告**。报告不含会话标题、账号、用户路径或具体额度，桌宠不会替你发送。请勿上传登录文件、原始日志或任务缓存。[查看隐私说明](docs/PRIVACY.md)

## 安装和迁移

**Windows EXE 正式版 0.3.3** · [Windows 安装指南](docs/INSTALL.md)

1. 让 Codex 保持运行，右键旧版燕小北选择“关闭桌宠”。保留原目录和个人设置。
2. 运行 Setup。向导会识别原来的跟随选择。希望安装版接管时，保持勾选“由安装版跟随 Codex 启动”，点击“安装”。
3. 点“立即启动”，检查角色位置、额度气泡和任务队列。安装版与脚本版、便携版共用当前 Windows 用户的偏好。

### Windows 第一次安装

在安装向导顶部可以切换语言。点“浏览”选择安装目录，按需勾选跟随启动和桌面快捷方式。

<p align="center">
  <a href="docs/images/windows-install-zh.png"><img src="docs/images/windows-install-zh.png" width="502" alt="首次安装可选择路径、跟随 Codex 启动和桌面快捷方式"></a>
</p>

### Windows 从旧版迁移

如果向导识别到了旧设置，会显示原有的跟随状态。下图中跟随已经开启，保留勾选会让安装版接管启动。

<p align="center">
  <a href="docs/images/windows-migrate-zh.png"><img src="docs/images/windows-migrate-zh.png" width="502" alt="向导检测到旧设置，显示跟随已开启，安装到 D 盘的专用目录"></a>
</p>

**安装完成**　点“立即启动”，或稍后从开始菜单打开。

<p align="center">
  <a href="docs/images/windows-installed-zh.png"><img src="docs/images/windows-installed-zh.png" width="502" alt="安装完成，可以立即启动燕小北"></a>
</p>

[查看安装向导和首次启动步骤](docs/PREVIEW.md#windows-安装与迁移)

只想试用可以把便携 ZIP 完整解压到新目录，保留 `runtime`，双击 `YanXiaoBei.exe`。Windows 安装、更新和卸载在 x64 上需要 .NET Framework 4.8，在 ARM64 上需要 4.8.1，同一时间只能运行一个增强版。

**自选安装目录**　可在 Setup 中浏览或输入本机固定盘上的安装路径（最长 172 个字符）。选 `D:\` 时，向导会自动填入 `D:\BJUT-YanXiaoBei`。选独立空文件夹时直接使用该文件夹。更换位置推荐用 Setup 迁移，保留个人设置，其他文件留在原处。0.3.0 安装版请保留在原位置，只用新版 Setup 迁移。0.3.1 及以上安装版如需手动移动，请先关闭跟随，等待至少 3 秒再退出桌宠，移动整个安装目录。从新位置打开 `YanXiaoBei.exe` 后按需恢复跟随。

### Mac 安装与迁移

**macOS 正式版 0.3.3** · [Mac 安装指南](docs/MACOS.md)

- **首次安装**，打开对应芯片的 DMG 或解压 ZIP，把整个 `BJUT YanXiaoBei.app` 拖到 `/Applications` 或 `~/Applications`，再从安装位置打开。可用菜单栏图标找回桌宠。
- **自选安装目录**　打开 DMG 或解压后的应用，点“选择文件夹…”指定安装位置。以后在同一卷内移动整个应用，先退出桌宠，移动后从新位置打开。跨卷迁移请按 [Mac 指南](docs/MACOS.md)核对位置。
- **手动升级**，退出旧桌宠，保留原应用，双击新版 DMG 中的应用，核对位置后选择“升级并启动”。如果自行构建过 0.2.12，请先按 Mac 指南备份旧应用。
- **登录时启动**和**跟随 Codex 显示**可以分别设置。前者控制登录后是否运行，后者控制运行中的桌宠何时可见。

### Linux

**Linux** · [安装与使用](docs/INSTALL.md#linux)

在 X11 或 XWayland 会话中使用，需有 Python 3 并允许 Electron 启用沙箱。没有可用的桌面客户端时可使用已登录的兼容 Codex CLI。核验对应架构的校验文件，解压后运行 `./yanxiaobei`，或用 `./install.sh --lang zh-CN` 安装到个人目录。

## 检查更新

| 正在使用的版本 | 如何升级到 0.3.3 |
| --- | --- |
| Windows 脚本版 0.2.6、0.2.7 | **点“暂时忽略”，不要点“立即更新”。** 按[旧版修复步骤](docs/BEGINNER.md)运行 `Repair.cmd` |
| Windows 脚本独立包 0.2.8 至 0.2.12、0.3.0、0.3.1、0.3.2 | 右键“检查更新”或运行 `Update.vbs`，升级后仍是脚本版。要改用 EXE，按上方步骤手动安装 |
| Windows EXE 或已安装的 Mac 应用（0.3.0、0.3.1、0.3.2、0.3.0-rc.1 至 rc.3） | 右键“检查更新”，核对目标为 0.3.3 后点“立即更新”。无需卸载或清除设置 |
| Windows beta.3、已安装的 Mac beta.4 | 先检查正式版更新。若未提供更新，按上方步骤手动升级 |
| Windows beta.1、beta.2 | 右键关闭桌宠，运行新版 Setup 或解压新版便携包到新目录 |
| Linux | “检查更新”会引导至发布页。退出桌宠，下载同架构的新包，校验后解压到新目录，运行 `./install.sh` 或从新目录启动便携版 |

升级后，右键角色选择 **语言 / Language** 即可切换界面语言。从 0.3.3 起，Windows 和 Mac 会去掉重复条目，优先列出修复、新增和优化内容，最多显示五条。

**更新提示**　先核对新版本号和更新内容，再决定是否立即更新。下图中的 0.3.4 和 64% 下载进度仅用于演示。实际可用版本请以[正式发布页](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/latest)为准。

<p align="center">
  <a href="docs/images/windows-update-zh.png"><img src="docs/images/windows-update-zh.png" width="590" alt="更新提示示例，核对版本和摘要后选择是否立即更新"></a>
</p>

**下载与校验**　保持 Codex 运行。下载期间可以取消，校验通过后桌宠会自动重启。便携版更新后仍是便携版。

<p align="center">
  <a href="docs/images/windows-download-zh.png"><img src="docs/images/windows-download-zh.png" width="538" alt="下载进度示例，已完成 64%，可取消下载"></a>
</p>

[查看历史版本的检查更新和下载进度](docs/PREVIEW.md#检查更新与下载) · [rc.2 发布说明](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0-rc.2)

**候选版**会检查更高的候选版和正式版，**正式版**只接收更高的正式版。Windows 便携版原地更新后，文件夹名称可能保留旧版本号，请在“运行诊断”中核实实际版本。

从 0.3.1 起，Windows 和 Mac 会优先检查 GitHub 的最新正式版。如果 2.5 秒仍未收到结果，就会尝试备用查询。检查失败时请用“运行诊断”查看原因，或打开[发布页](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases)手动核对。

## 卸载和切换版本

Windows 安装版先右键“关闭桌宠”，再到 **设置 → 应用 → 已安装的应用 → 燕小北 → 卸载**。默认保留位置和面板等个人设置。若还在使用其他版本，请勿勾选“同时清除燕小北个人设置（影响旧版）”。

**从 0.3.1 起，卸载只移除登记的安装版和它的快捷方式，关闭该安装版的跟随启动。** 卸载不会恢复旧入口或启动旧桌宠。已切换到脚本版或便携版的跟随入口保持不变。

**核对卸载位置**　向导顶部可以切换语言。要保留设置，请让下图中的清除选项保持未勾选。

<p align="center">
  <a href="docs/images/windows-uninstall-zh.png"><img src="docs/images/windows-uninstall-zh.png" width="502" alt="卸载时默认不勾选同时清除个人设置"></a>
</p>

**卸载完成**　确认提示中的个人设置处理结果，再点“完成”。

<p align="center">
  <a href="docs/images/windows-removed-zh.png"><img src="docs/images/windows-removed-zh.png" width="502" alt="卸载完成，安装版已移除，个人设置已保留"></a>
</p>

[查看卸载选项和旧版行为说明](docs/PREVIEW.md#windows-卸载)

- **Windows 切换副本**　打开脚本版的 `windows-companion/Start.vbs` 或便携版的 `YanXiaoBei.exe`，按需右键开启“跟随 Codex 启动”。试用其他 EXE 会保留原有有效入口。若要切换，0.3.2 起可右键目标 EXE 桌宠，选择“切换到当前副本跟随”。该项只在检测到其他有效跟随入口时显示。脚本版和旧版仍可先关闭跟随，等待至少 3 秒再开启。
- **macOS 已安装的应用**　在右键菜单或菜单栏选择“卸载燕小北…”。默认保留设置，切回旧版后请重新核对登录项。
- **Windows 便携版与脚本版**　删除便携目录前先关掉该副本的跟随，等待 3 秒再退出。脚本版运行 `Uninstall.vbs`。
- **Linux**　退出桌宠后运行 `~/.local/share/BJUT-YanXiaoBei/uninstall.sh`，默认保留设置。
- **原生素材包**　在客户端切换到其他角色，再从 `pets` 目录移除 `bjut-yanxiaobei`。

[脚本版、便携版和原生素材的移除方法](docs/BEGINNER.md) · [升级与故障排查](docs/FAQ.md)

---

燕小北由个人制作、维护，与 OpenAI、北京工业大学及角色权利方无官方关联。代码采用 [MIT](LICENSE.md)，角色图片不适用 MIT，使用限制见[常见问题](docs/FAQ.md)。

[更新记录](CHANGELOG.md) · [完整图集](docs/PREVIEW.md) · [安装与使用](docs/INSTALL.md) · [隐私与本地数据](docs/PRIVACY.md)
