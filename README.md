<p align="center">
  <strong>简体中文</strong> · <a href="docs/README.en.md">English</a> ｜ <a href="#选择下载包"><strong>下&NoBreak;载&NoBreak;桌&NoBreak;宠</strong></a> · <a href="docs/BEGINNER.md">安&NoBreak;装&NoBreak;指&NoBreak;南</a> · <a href="#桌面上的燕小北">界&NoBreak;面&NoBreak;展&NoBreak;示</a> · <a href="https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/issues">问&NoBreak;题&NoBreak;反&NoBreak;馈</a>
</p>

<p align="center">
  <a href="docs/images/desktop-banner-zh.png"><img src="docs/images/desktop-banner-zh.png" width="100%" alt="BJUT 燕小北支持 Windows、macOS 和 Linux，另有原生素材包。右侧 Windows 界面显示一项执行中任务、一项已完成任务和剩余额度。"></a>
</p>

# BJUT 燕小北 · Codex Pet

燕小北在桌角显示 Codex 任务进度和剩余额度。右键角色，在[语言 / Language](#切换语言)中切换简体中文和英文，桌宠会记住选择。

[下载正式版 v0.3.3](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) · [运&#8288;行&#8288;诊&#8288;断](#右键菜单与运行诊断) · [安&#8288;装](#安装和迁移) · [更&#8288;新](#检查更新) · [卸&#8288;载](#卸载和切换版本) · [常&#8288;见&#8288;问&#8288;题](docs/FAQ.md)

## 选择下载包

想看本机 Codex 的任务和额度，选**增强版**。只想换角色，选下方的**原生素材包**。两者可独立使用。

### 正式版

当前版本 **0.3.3**。首次安装推荐 Windows Setup 或 Mac DMG。Linux 安装和便携运行共用一个压缩包。[旧版升级步骤](#检查更新)

安装包和便携包均自带运行环境，无需另装 Node.js。Mac 可在“苹果菜单 → 关于本机”查看芯片。[Intel Mac 上的 Codex 支持时间](https://help.openai.com/en/articles/20001756-end-of-intel-mac-support-for-chatgpt-and-codex)

| 系统 | 安装包 | 便携包 | 校验 |
| --- | --- | --- | --- |
| Windows 10 / 11 x64 | [Setup.exe](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-x64-Setup.exe) | [Windows ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-x64.zip) | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt) |
| Windows 11 ARM64 | [Setup.exe](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-arm64-Setup.exe) | [Windows ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-arm64.zip) | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt) |
| macOS 13+ · Apple M 系列 | [arm64 DMG](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.dmg) | [arm64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.zip) | [DMG 校验](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.dmg.sha256) |
| macOS 13+ · Intel | [x64 DMG](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.dmg) | [x64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.zip) | [DMG 校验](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.dmg.sha256) |
| Linux x64 | [x64 TAR.GZ](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-x64.tar.gz) · 运行 `./install.sh` | 同一包 · `./yanxiaobei` | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-x64.tar.gz.sha256) |
| Linux ARM64 | [arm64 TAR.GZ](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-arm64.tar.gz) · 运行 `./install.sh` | 同一包 · `./yanxiaobei` | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-arm64.tar.gz.sha256) |

下载后请按 [SHA256SUMS.txt](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt) 核对文件。Windows EXE 未签名，Mac 应用仅有临时签名，尚无 Developer ID 签名和 Apple 公证。请保持系统安全保护开启。

> **Windows 脚本版 0.2.6 / 0.2.7 用户请点“暂时忽略”，不要点旧弹窗的“立即更新”。** 把[离线修复包](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.3.3.zip)解压到旧目录外，保留内层 ZIP。关闭旧桌宠，运行 `Repair.cmd` 并选中含 `VERSION.txt`、`Update.vbs` 和 `Uninstall.vbs` 的旧版根目录。

### 语言和桌面环境

自 v0.3.3 起，Windows（EXE 和脚本版）、macOS、Linux 增强版都支持中英切换。原生素材包没有独立菜单。

| 平台 | 选择和使用 |
| --- | --- |
| Windows 10 / 11 x64、Windows 11 ARM64 | 按架构选择 Setup 或 ZIP，参阅[安装与迁移](docs/INSTALL.md) |
| macOS 13+ Intel、Apple Silicon | [Mac 指南](docs/MACOS.md)列出客户端和 CLI 的支持范围。 |
| Ubuntu 22.04 / 24.04、Debian x64 与 ARM64 | 需要 X11 或 XWayland。[安装到个人目录](docs/INSTALL.md#linux) |

Windows 更新时保留当前架构。在 Windows 11 ARM64 上从 x64 切换到原生版，请退出桌宠，保留设置并运行 ARM64 Setup。

### 脚本、源码和原生素材

| 下载 | 怎样启动 |
| --- | --- |
| [Windows 脚本包](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-windows.zip) | 安装 Node.js 22+，完整解压后双击 `windows-companion/Start.vbs` |
| [macOS 源码包](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos.zip) | 在 Mac 上按[分步指南](docs/BEGINNER.md)构建应用，需要 Node.js 22.12+ 和 npm |
| [原生素材包](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-native.zip) | 将内层 `bjut-yanxiaobei` 放入 Codex 的 `pets` 目录，在客户端刷新并选择燕小北 |

原生素材默认放在 Windows 的 `%USERPROFILE%\.codex\pets\` 或 Mac 的 `~/.codex/pets/`。设置过 `CODEX_HOME` 时，使用该目录下的 `pets`。需要所有源码可下载[完整项目包](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-codex-pet.zip)。

## 桌面上的燕小北

待确认的任务优先显示。使用兼容的 Codex 桌面端时，**点任务行**回到会话，**双击角色**唤起 Codex。只用 CLI 时请在终端查看会话。桌宠确认会话已删除或归档后，会移除对应任务和提醒。

| 空闲 | 思考中 | 需要确认 | 已完成 | 出错 |
| :---: | :---: | :---: | :---: | :---: |
| ![空闲](docs/animations/idle.gif) | ![思考](docs/animations/running.gif) | ![等待确认](docs/animations/waiting.gif) | ![完成](docs/animations/review.gif) | ![出错](docs/animations/failed.gif) |

macOS 和 Linux 共用同一套任务面板。[Windows 显示模式](docs/PREVIEW.md#windows-独立增强版) · [Mac 和 Linux 任务面板](docs/PREVIEW.md#macos-任务活动)

截图使用示例数据，点击可放大。

拖动角色或额度面板标题可移动桌宠。点任务数旁的三角可[展开任务列表](docs/images/windows-expanded-zh.png)或收起列表。点 **×** 只隐藏额度面板，右键角色可重新打开。

- **5H / 7D** 显示五小时和每周剩余额度及重置倒计时。Pro 100、200、500 按账号实际返回的额度窗口显示。
- **重置 ×N** 仅显示可用次数，不能兑换。`--` 表示暂无数据，`×0` 表示剩余次数为零。
- **任务活动** 仅显示本机近期 Codex 任务，不含其他设备的任务或普通 ChatGPT 聊天。列表不变时，待确认和完成提醒仍会刷新。

### 选择桌面显示模式

- **[只看额度](docs/images/windows-compact-zh.png)**　收起任务列表，保留任务总数、剩余额度和重置时间。
- **[只留角色](docs/images/windows-pet-only-zh.png)**　隐藏两个面板，仍能看到状态动画。右键角色可重新打开面板。
- **只有周额度的 Pro 账号**　5H 行显示“∞ 无 5H 限制”，用量计入 7D。下图为本周剩余 23%。

<p align="center">
  <a href="docs/images/windows-pro-zh.png"><img src="docs/images/windows-pro-zh.png" width="488" alt="Pro 100 只有周额度时没有独立 5H 限制，7D 剩余 23%"></a>
</p>

[查看更多动作、移动动画和原生图集 →](docs/PREVIEW.md)

## 切换语言

在右键菜单的“显示与提醒”下方打开 **语言 / Language**，选择 **简体中文** 或 **English**。勾号标出当前语言。切换立即生效，位置、面板和运行中的任务不变。

Windows 安装与卸载向导顶部、Mac 安装窗口也可切换语言。会话标题、系统消息和单语发布说明保留原文。

| 右键菜单 | 选择语言 |
| :---: | :---: |
| <a href="docs/images/windows-context-zh.png"><img src="docs/images/windows-context-zh.png" width="245" alt="Windows 右键菜单，语言入口位于显示与提醒和使用说明之间"></a> | <a href="docs/images/windows-language-zh.png"><img src="docs/images/windows-language-zh.png" width="205" alt="语言子菜单，简体中文已勾选"></a> |

## 右键菜单与运行诊断

**显示与提醒**　Windows EXE 可隐藏任务标题、选择 80% / 100% / 120% 缩放或开启系统完成通知。Mac 使用对应菜单项。Windows 脚本版的“显示设置”支持隐藏标题和缩放。

任务和额度独立刷新。会话查询超时会自动重试，并保留最近的额度。要手动重连，Windows 选“重新连接数据服务”，Mac 选“重新连接数据桥”，无需退出 Codex。

**运行诊断**　任务一直空闲或额度不刷新时，右键角色打开诊断，检查 Codex、数据桥、任务信号和额度。更新超时请检查 GitHub 连接。Mac 也显示最近的检查结果。处理后点“重新检测”。

<p align="center">
  <a href="docs/images/windows-diagnostics-zh.png"><img src="docs/images/windows-diagnostics-zh.png" width="740" alt="运行诊断窗口中的十项检查，包括 Codex 桌面端、任务、额度和 GitHub"></a>
</p>

[查看诊断窗口](docs/PREVIEW.md#右键菜单与运行诊断) · [隐私说明](docs/PRIVACY.md)

**复制诊断报告**前可先预览。报告不含会话标题、账号、用户路径或具体额度，也不会自动发送。请勿上传登录文件、原始日志或任务缓存。

## 安装和迁移

**Windows EXE 正式版 0.3.3** · [Windows 安装指南](docs/INSTALL.md)

保持 Codex 运行，右键旧桌宠选择“关闭桌宠”。保留原目录和设置。Windows 安装版、脚本版和便携版共用当前用户的设置，同时只能运行一份。

### Windows 第一次安装

点“浏览”选择目录，按需勾选跟随启动和桌面快捷方式，核对路径后点“安装”。

### Windows 从旧版迁移

向导识别旧设置后会显示跟随状态。要由安装版接管，请勾选“由安装版跟随 Codex 启动”。安装后点“立即启动”或从开始菜单打开，核对角色位置和两个面板。

| 首次安装 | 识别旧设置 | 安装完成 |
| :---: | :---: | :---: |
| <a href="docs/images/windows-install-zh.png"><img src="docs/images/windows-install-zh.png" width="298" alt="首次安装可选择路径、跟随 Codex 启动和桌面快捷方式"></a> | <a href="docs/images/windows-migrate-zh.png"><img src="docs/images/windows-migrate-zh.png" width="298" alt="向导检测到旧设置，显示跟随已开启，安装到 D 盘的专用目录"></a> | <a href="docs/images/windows-installed-zh.png"><img src="docs/images/windows-installed-zh.png" width="298" alt="安装完成，可以立即启动燕小北"></a> |

[查看安装向导和首次启动步骤](docs/PREVIEW.md#windows-安装与迁移)

**便携版**　完整解压 ZIP 到新目录，保留 `runtime`，双击 `YanXiaoBei.exe`。Windows 安装、更新和卸载需要 .NET Framework 4.8（x64）或 4.8.1（ARM64）。

**自选安装目录**　用 Setup 选择本机固定盘上的独立空文件夹，路径最长 172 个字符。选盘符根目录时会自动补全，如 `D:\` → `D:\BJUT-YanXiaoBei`。

**移动安装目录**　推荐用 Setup 迁移，设置保留，其他文件留在原处。0.3.0 只能用新版 Setup 迁移，请先保留原目录。0.3.1 起也可关闭跟随，等至少 3 秒再退出桌宠，移动整个目录。从新位置打开 `YanXiaoBei.exe` 后按需恢复跟随。

### Mac 安装与迁移

**macOS 正式版 0.3.3** · [Mac 安装指南](docs/MACOS.md)

- **首次安装**，打开对应芯片的 DMG 或解压 ZIP，把整个 `BJUT YanXiaoBei.app` 拖到 `/Applications` 或 `~/Applications`，再从安装位置打开。可用菜单栏图标找回桌宠。
- **自选安装目录**　打开 DMG 或解压后的应用，点“选择文件夹…”指定安装位置。以后在同一卷内移动整个应用，先退出桌宠，移动后从新位置打开。跨卷迁移请按 [Mac 指南](docs/MACOS.md)核对位置。
- **手动升级**，退出旧桌宠，保留原应用，双击新版 DMG 中的应用，核对位置后选择“升级并启动”。如果自行构建过 0.2.12，请先按 Mac 指南备份旧应用。
- **登录时启动**和**跟随 Codex 显示**可以分别设置。前者控制登录后是否运行，后者控制运行中的桌宠何时可见。

### Linux

需要 Python 3 和可用的 Electron 沙箱。没有桌面客户端时可用已登录的兼容 Codex CLI。按架构校验并解压后，运行 `./yanxiaobei`，或用 `./install.sh --lang zh-CN` [安装到个人目录](docs/INSTALL.md#linux)。

## 检查更新

| 正在使用的版本 | 如何升级到 0.3.3 |
| --- | --- |
| Windows 脚本版 0.2.6、0.2.7 | **点“暂时忽略”，不要点“立即更新”。** 按[旧版修复步骤](docs/BEGINNER.md)运行 `Repair.cmd` |
| Windows 脚本版 0.2.8–0.2.12、0.3.0–0.3.2 | 右键“检查更新”或运行 `Update.vbs`，升级后仍用 `Start.vbs`。要改用 EXE，请保留设置并手动运行 Setup |
| Windows EXE 或已安装的 Mac 应用（0.3.0–0.3.2、0.3.0-rc.1 至 rc.3） | 右键“检查更新”，核对目标为 0.3.3 后点“立即更新”。无需卸载或清除设置 |
| Windows beta.3、已安装的 Mac beta.4 | 先检查正式版更新。若未提供更新，按上方步骤手动升级 |
| Windows beta.1、beta.2 | 右键关闭桌宠，运行新版 Setup 或解压新版便携包到新目录 |
| Linux | “检查更新”会引导至发布页。退出桌宠，下载同架构的新包，校验后解压到新目录，运行 `./install.sh` 或从新目录启动便携版 |

Windows 和 Mac 的更新摘要最多列出五条，优先显示修复、新增和优化。

核对目标版本和摘要再更新。下图的 0.3.4 和 64% 进度仅为示例，实际版本见[正式发布页](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/latest)。

更新时保持 Codex 运行。下载可取消，校验通过后自动重启。便携版仍是便携版。

| 核对版本与摘要 | 下载与校验 |
| :---: | :---: |
| <a href="docs/images/windows-update-zh.png"><img src="docs/images/windows-update-zh.png" width="446" alt="更新提示示例，核对版本和摘要后选择是否立即更新"></a> | <a href="docs/images/windows-download-zh.png"><img src="docs/images/windows-download-zh.png" width="380" alt="下载进度示例，已完成 64%，可取消下载"></a> |

[查看历史版本的检查更新和下载进度](docs/PREVIEW.md#检查更新与下载) · [rc.2 发布说明](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0-rc.2)

**正式版**只接收正式更新，**候选版**还会提示更新到更高的候选版。Windows 便携版目录名可能保留旧版本号，请在“运行诊断”中核对版本。

Windows 和 Mac 若在 2.5 秒内未收到 GitHub 响应，会尝试备用查询。失败时请查看“运行诊断”或打开[发布页](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases)。

## 卸载和切换版本

**Windows 安装版**　右键选择“关闭桌宠”，再到 **设置 → 应用 → 已安装的应用 → 燕小北 → 卸载**。

从 0.3.1 起，卸载只移除登记的安装版、快捷方式和它的跟随入口，不会启动旧桌宠。已指向其他副本的跟随入口保持不变。

核对卸载路径。默认保留设置，仍使用其他副本时请勿勾选“同时清除燕小北个人设置（影响旧版）”。卸载后核对提示，再点“完成”。

| 确认卸载选项 | 已保留个人设置 |
| :---: | :---: |
| <a href="docs/images/windows-uninstall-zh.png"><img src="docs/images/windows-uninstall-zh.png" width="384" alt="卸载时默认不勾选同时清除个人设置"></a> | <a href="docs/images/windows-removed-zh.png"><img src="docs/images/windows-removed-zh.png" width="384" alt="卸载完成，安装版已移除，个人设置已保留"></a> |

[查看卸载选项和旧版行为说明](docs/PREVIEW.md#windows-卸载)

- **Windows 切换副本**　打开脚本版的 `windows-companion/Start.vbs` 或便携版的 `YanXiaoBei.exe`，按需右键开启“跟随 Codex 启动”。试用其他 EXE 不改变跟随入口。0.3.2 起，检测到其他有效入口时，可右键目标 EXE 选择“切换到当前副本跟随”。脚本版和旧版仍可先关闭跟随，等待至少 3 秒再开启。
- **macOS 已安装的应用**　在右键菜单或菜单栏选择“卸载燕小北…”。默认保留设置，切回旧版后请重新核对登录项。
- **Windows 便携版与脚本版**　删除便携目录前先关掉该副本的跟随，等待 3 秒再退出。脚本版运行 `Uninstall.vbs`。
- **Linux**　退出桌宠后运行 `~/.local/share/BJUT-YanXiaoBei/uninstall.sh`，默认保留设置。
- **原生素材包**　在客户端切换到其他角色，再从 `pets` 目录移除 `bjut-yanxiaobei`。

[脚本版、便携版和原生素材的移除方法](docs/BEGINNER.md) · [升级与故障排查](docs/FAQ.md)

---

燕小北由个人制作、维护，与 OpenAI、北京工业大学及角色权利方无官方关联。代码采用 [MIT](LICENSE.md)，角色图片不适用 MIT，使用限制见[常见问题](docs/FAQ.md)。

[更新记录](CHANGELOG.md) · [完整图集](docs/PREVIEW.md) · [安装与使用](docs/INSTALL.md) · [隐私与本地数据](docs/PRIVACY.md)
