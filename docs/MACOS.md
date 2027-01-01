# macOS 安装与使用

[返回首页](../README.md) · [常见问题](FAQ.md) · [隐私](PRIVACY.md)

当前源码 0.3.3。首次安装推荐下载与你的芯片匹配的正式版 DMG。已安装 0.3.0、0.3.1、0.3.2、beta.4、rc.1、rc.2 或 rc.3 时，可直接在桌宠中检查更新。

开发分支的测试包不会推送给正式版用户。本地构建的文件名见[源码构建](#3-从源码构建)。

[v0.3.3 正式版](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) 的 `bjut-yanxiaobei-macos.zip` 是源码包，已安装应用的用户无需下载源码。首次运行源码可看 [零基础安装步骤](BEGINNER.md) 的 C 部分。正式版不会自动切换到候选版。

## 1. 确认系统与芯片

[English](#english)

安装窗口可选“English”或“简体中文”。右键角色，选择“语言 / Language” → “简体中文”或“English”。默认使用简体中文。切换立即生效并记住选择，保留位置、面板和当前任务。会话标题、只有一种语言的发布原文和系统返回的消息会保留原文。 没有所选桌面应用时，可跟随独立 CLI 运行。该 CLI 退出后桌宠隐藏，等待下一次启动。

燕小北需要 macOS 13+。宿主的版本要求请单独核对。[ChatGPT 桌面版](https://help.openai.com/en/articles/9275200-downloading-the-chatgpt-macos-app)目前要求 macOS 14+。[OpenAI 公告](https://help.openai.com/en/articles/20001756-end-of-intel-mac-support-for-chatgpt-and-codex)列出的 Intel Mac 桌面版及 Codex CLI 支持截止日期为 2027 年 1 月 15 日。没有兼容桌面应用时，可用“选择 Codex CLI…”指定本机可用且已登录的程序。跟随桌面应用和跳转会话仍取决于客户端及其协议支持。

- 需要 **macOS 13 Ventura 或更新版本** 和已登录的 Codex。Electron 44 的系统要求见 [官方说明](https://www.electronjs.org/docs/latest/breaking-changes/#removed-macos-12-support)。
- 点苹果菜单 → 关于本机。显示 Apple M 系列芯片时选 `arm64`，显示 Intel 处理器时选 `x64`。
- 完整的 `.app` 自带 Electron，日常运行不需要 Node.js、终端或 API Key。

## 2. 下载、安装或升级

按芯片选择一行。首次安装推荐 DMG。ZIP 也包含完整的应用，适合需要解压后复制的用户。

| 芯片 | 安装包 | 便携包 | DMG 校验文件 |
| --- | --- | --- | --- |
| Apple Silicon | [arm64 DMG](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.dmg) | [arm64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.zip) | [arm64 校验](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.dmg.sha256) |
| Intel | [x64 DMG](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.dmg) | [x64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.zip) | [x64 校验](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.dmg.sha256) |

### 核对下载文件

将 DMG 与同名的 `.dmg.sha256` 放在同一目录，在该目录运行与芯片对应的一条命令。看到 `OK` 后再安装。若校验失败，请重新下载两份文件。

```sh
# Apple Silicon
shasum -a 256 -c bjut-yanxiaobei-macos-0.3.3-arm64.dmg.sha256
# Intel
shasum -a 256 -c bjut-yanxiaobei-macos-0.3.3-x64.dmg.sha256
```

使用 ZIP 时，在终端输入 `shasum -a 256 `（末尾留一个空格），将 ZIP 拖入终端后回车。与 [SHA256SUMS.txt](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt) 中同名文件的校验值逐位比对，字母大小写不影响结果。

### 签名与系统安全

默认构建使用本地临时签名，尚未做 Developer ID 签名和 Apple 公证。SHA256 用来核对下载内容，无法证明发布者身份。系统拦截时请核对来源和架构，选择自行审阅源码后在 Mac 上构建，或等候经签名、公证的版本。请勿关闭 Gatekeeper 或删除隔离属性来绕过检查。

### 首次安装

1. 双击 DMG 或完整解压 ZIP。将整个 **BJUT YanXiaoBei.app** 拖入 `/Applications` 或 `~/Applications`，保留原名。
2. 从安装位置打开应用。系统目录不可写时，也可以直接打开映像或解压目录中的应用，选择“安装并启动”，安装到个人应用程序目录。
3. 确认桌宠或菜单栏图标出现，检查位置、面板开关和 Codex 连接。使用已安装的应用后即可推出磁盘映像。

如果只想试用，在映像或解压目录中打开应用并选择“仅本次运行”。退出试用后再推出映像。登录时启动、应用内更新和菜单卸载需要使用已安装的应用。0.3.1 起支持自选安装位置，见下方说明。

### 从旧版升级

| 正在使用 | 操作 |
| --- | --- |
| 已安装 0.3.0、0.3.1、0.3.2、rc.1、rc.2 或 rc.3 | 右键选择“检查更新”，核对目标是 0.3.3 正式版，点“立即更新”。等待校验、替换和重启，无需先卸载。 |
| 已安装 beta.4 | 可直接检查 0.3.3 正式版，无需经过候选版。没有“立即更新”按钮或更新失败时，按下方步骤手动升级。 |
| 自行构建的 0.2.12 应用 | 先关闭旧登录项并退出桌宠，将原应用完整移到上述两个目录之外备份，再按首次安装步骤操作。 |
| 仅运行过源码或选择了“仅本次运行” | 更新提示只打开发布页。退出旧桌宠，保留设置目录，再按首次安装步骤操作。 |

**手动升级已安装的应用**

1. 退出旧桌宠，保留原应用和设置目录。下载并校验 0.3.3 的 DMG 或应用 ZIP。
2. 双击映像或解压目录里的 `BJUT YanXiaoBei.app`。确认提示的旧版本、安装路径和目标版本，选择“升级并启动”。
3. 新版启动后核对位置、面板和连接设置，再到系统设置中核实登录项。

手动升级时，程序会核对现有应用登记以及标准安装位置中的应用标识、芯片架构、签名和版本。存在多份安装、同名应用不匹配或没有写权限时，请先备份并核实安装位置，避免直接拖放覆盖。

### 自选目录与移动应用

- 从 0.3.1 起，在 DMG 或解压目录中打开应用，点“安装并启动”会安装到 `~/Applications`，点“选择文件夹…”可以选其他本机可写目录。只想试用可选“仅本次运行”。
- 安装后，所选目录中只会新增一个 `BJUT YanXiaoBei.app` 应用包。例如，选择可写卷的根目录 `/Volumes/资料盘`，应用就位于 `/Volumes/资料盘/BJUT YanXiaoBei.app`。无需另建同名文件夹。不能安装到系统根目录 `/`。请避开链接、废纸篓、只读挂载盘、系统临时转移目录和其他应用包内部。
- 要更换位置，先关闭旧登录项并退出桌宠。在访达里移动完整的 `BJUT YanXiaoBei.app`，保留原名。同卷移动后，在新位置打开应用即可自动识别，再核对登录项。
- 跨卷移动或文件身份变化时，请核对新位置并确认原位置已无旧副本，再选择“使用当前位置”。原安装仍在或尚未确认新位置的副本只能临时运行。应用内更新和卸载仅操作核验通过的当前安装。

## 3. 从源码构建

下面以 0.3.3 源码为例。双架构更新验证步骤见[发布验收](RELEASE.md)。

本版构建的磁盘映像分别为 `bjut-yanxiaobei-macos-0.3.3-arm64.dmg` 和 `bjut-yanxiaobei-macos-0.3.3-x64.dmg`。解压版的文件名以 `.zip` 结尾。

若在完整仓库中改过 `shared/bridge/`，请先回到仓库根目录，运行 `node scripts/Sync-Bridge.cjs` 生成 Windows 数据桥，再运行 `node macos-companion/scripts/prepare-assets.cjs` 同步到 Mac。独立 Mac 源码包可跳过这一步。

在 Mac 安装 [Node.js 22.12+ 和 npm](https://nodejs.org/en/download)。首次需要访问 npm 仓库和 Electron 下载服务。完整解压，在终端输入 `cd `（带空格），将 `macos-companion` 文件夹拖入终端并回车。依次运行以下命令。

```sh
npm ci
npm run prepare-assets
npm test
```

测试通过后按需选一条命令。资源同步复用 57 张原图、动画时序、数据桥和许可，独立 Mac 源码包已带齐这些资源。

| 需要的文件 | Apple Silicon | Intel |
| --- | --- | --- |
| 仅生成 .app | `npm run pack:arm64` | `npm run pack:x64` |
| 构建 DMG 和 ZIP | `npm run dist:arm64` | `npm run dist:x64` |

在 `macos-companion/dist` 中找到对应文件，按第 2 节复制整个应用。本地构建会生成 `.dmg.sha256` 和 `.zip.sha256` 两个校验文件。发布页单独提供 `.dmg.sha256`，应用 ZIP 的校验值收录在 `SHA256SUMS.txt` 中。构建不会自动发布到 GitHub。

维护者本机可用 `YXB_MAC_IDENTITY` 指定 Developer ID Application 签名身份。启用公证需另设 `YXB_MAC_NOTARIZE=1` 并按 electron-builder 要求提供本机公证凭据。构建会核对团队标识，启用公证时还会检查应用的公证票据。仓库不包含证书或密钥，此流程尚未经真实证书验证。

## 4. 不打包时的源码入口

```sh
# 前台真实连接：关闭终端可能使它退出
npm start

# 纯演示，不读取真实账号、不打开真实任务、不改自启动
npm run demo

# 安装依赖后，脱离终端后台运行
chmod +x Start.command
./Start.command
```

`Start.command` 显示启动提示后可关闭终端。Finder 双击它会短暂打开终端；**完全不出现终端请使用 .app**。它不会自动安装依赖或修改系统安全策略。启动日志写入本地数据目录的 `launcher.log`。

已有旧版运行时先从菜单栏退出。程序有单实例保护，不会每双击一次多开一只。

## 5. 首次连接与配置路径

先确认 Codex 已登录并能执行任务。连接失败时按以下顺序排查。

1. 右键 / 菜单栏 → **选择 Codex 应用…**，选择实际使用的 `Codex.app` 或兼容宿主应用包。
2. **选择 Codex CLI…**，选能执行 app-server 的文件。请勿选择整个 .app、Windows EXE 或陌生脚本。
3. 如果终端能运行 codex，用 `command -v codex` 查看位置。在文件选择器中用“前往文件夹”输入所在目录。
4. 选择路径后会重新连接，也可手动选择 **重新连接数据桥**。

Finder 启动不会完整继承终端 PATH，程序会尝试常见 Homebrew / 用户 CLI 目录。不同客户端内部路径不保证自动识别。

在菜单中选择“隐藏任务标题”或“桌宠缩放”。默认显示标题，缩放为 100%，另可选 80% 或 120%。隐藏后面板显示任务编号，新的完成通知不显示标题。开启“跟随 Codex 显示”后，桌宠会立即按所选应用的运行状态显示或隐藏。

**运行诊断**。可查看安装状态、登录与跟随设置和最近的心跳、额度时间。右键角色或点菜单栏，选择“运行诊断”。可核对 Codex 桌面端、数据桥、任务信号、额度数据、配置目录写入权限和上次更新检查结果。修复连接后点“重新检测”，需要反馈时可点“复制诊断报告”。如需最新的 GitHub 检查结果，请先用“检查更新”。

**沿用设置**。从“打开本地配置目录”可找到源码与应用共用的用户设置。升级会保留位置、开关和连接路径。保存时保留未知字段，同时将上次有效设置备份为 `mac-settings.json.bak`。读取主文件失败时，会尝试读备份并保留损坏的原件。两份都无法恢复时暂停写入，请退出桌宠，备份现有文件后再修复。 同目录的 `mac-installation.json` 用来识别安装位置，记录本机路径、文件系统身份、版本和签名团队。

高级配置文件如下，**退出桌宠后再编辑并先备份**。

`~/Library/Application Support/BJUT-YanXiaoBei/mac-settings.json`

```json
{
  "quotaVisible": true,
  "tasksVisible": false,
  "followCodex": true,
  "launchAtLogin": true,
  "notify": false,
  "codexApp": "/Applications/Codex.app",
  "codexExecutable": "/opt/homebrew/bin/codex",
  "codexHome": "/Users/your-name/.codex",
  "logRoot": "/Users/your-name/Library/Logs/Codex"
}
```

示例路径不是对你电脑安装位置的保证，替换为核实过的真实路径。`codexHome` / `logRoot` 可留空走默认探测。配置中不展开 `~`，请填完整绝对路径。

环境变量对应为 `CODEX_APP_PATH`、`CODEX_EXE`、`CODEX_HOME`、`CODEX_LOG_DIR`；非空设置项优先。用 `YANXIAOBEI_DATA_DIR` 可改数据目录，不要指向公开仓库。

燕小北不读取普通 ChatGPT 聊天状态，也不会为了聊天探测申请 macOS“辅助功能”权限。必要目录读取遭拒时只为 Codex 任务和额度所需位置处理权限，不要关闭全局安全功能。

## 6. 日常操作

<a href="images/macos-electron-zh.png"><img src="images/macos-electron-zh.png" width="410" alt="Mac 任务活动、额度和重置时间示例"></a>

图中使用 Mac 界面代码和示例数据渲染。更多示例见[界面图解](PREVIEW.md)。

任务活动只跟踪 Codex，已删除或归档的会话会从列表移除。只有周额度的 Pro 账号在 5H 行显示“无 5H 限制”，7D 行和菜单栏显示剩余周额度。右键选择“使用说明”可离线阅读应用版指南，源码中对应 `macos-companion/START-HERE.html`。

| 操作 | 行为与限制 |
| --- | --- |
| 拖动角色或两块面板顶部 | 限制到显示器工作区；显示器移除/尺寸变化时重新校正 |
| 双击角色 | 激活已有 Codex 应用，不发送首页/新任务链接；多窗口前台选择由 macOS 决定 |
| 点击任务行 | 打开 codex 任务协议；需客户端支持，且该任务本机可访问 |
| 任务摘要 / 收起箭头 | 展开/收回任务；它可以与额度气泡分别隐藏 |
| 额度 × | 只隐藏额度气泡 |
| 右键 / 菜单栏 | 显隐、刷新、清除提醒、运行诊断、路径配置、重连、退出 |
| 显示桌宠 / 找回位置 | 显示并把窗口限制回可见工作区 |
| 系统完成通知 | 默认关闭，主动开启后受系统通知权限控制；拒绝仍有桌宠文字/面板提醒 |
| 关闭桌宠 | 退出本项目窗口和数据桥，不关闭 Codex |

逻辑尺寸：纯桌宠 132×182、额度 410×190、仅任务 410×256、两面板 410×382。长标题截断，悬停查看；任务可滚动。工作区过小可能需调高显示分辨率。

窗口置顶、全屏与多桌面行为受 macOS 限制，不保证覆盖所有全屏应用。菜单栏可找回，Dock 不常驻额外图标。

## 7. 自启动的两个不同开关

- **跟随 Codex 显示**：新安装默认开启；桌宠运行时每 1 秒观察所选应用。开启时，Codex 未运行则隐藏桌宠并等待；关闭时不再自动隐藏。无论开关是否开启，观察到 Codex 从运行变为退出后，桌宠进程都会结束。它不帮你启动 Codex。
- **登录时启动**：新安装的打包 .app 首次运行会尝试启用，菜单可再关闭或重开；源码/演示禁用。先将 .app 放在固定位置。现代 macOS 登录项 API 对签名/公证有要求，临时签名的构建需实机验证，见 [Electron app 文档](https://www.electronjs.org/docs/latest/api/app#appsetloginitemsettingssettings-macos-windows)。
- 本地构建可由你在系统“登录项”手动添加可信的已安装 .app，再退出登录验证。菜单勾选不等于验收通过。
- 想登录后等待 Codex 再显示，需要两项都有效；现有用户的已保存选择会保留。源码包不是可直接登录自启的 .app。
- 需要手动移动安装目录时，先关闭旧登录项，完成后再按需开启。不要把源码调试入口加入登录项。

## 8. 数据和状态边界

两种增强版共用逐轮状态逻辑，完成、中止、旧轮迟到、等待审批和提醒过期走同一规则。活动心跳超过 15 秒未更新则显示离线，不继续伪装思考；恢复连接后再同步。减少动态效果只停帧动画，不改文字状态。

Mac 只识别 Codex 桌面日志，并从 app-server 返回的近期本机根任务发现会话记录；普通 ChatGPT 聊天不会进入任务列表。无日志降级主要保障 Codex 任务的开始、结束和中止，审批、错误、远程任务或本地文件缺失可能不完整。列表不等于 Codex 侧栏总数。

额度变动通知到达后立即更新；运行中的任务最多每 20 秒、空闲时最多每 60 秒查询一次，任务结束后还会合并补查一次。元数据每 20 秒、状态每秒检查；手动刷新会立即提示进度，失败保留上次额度并显示错误/时间，不代表更新成功。重置未知为 `--`，明确零次为 `×0`；绝不兑换。

## 9. 检查更新

启动时自动检查 GitHub Release，也可右键选择 **检查更新**。查询使用 macOS 系统代理。从 0.3.1 起，正式版先核对最新正式发布，2.5 秒后仍无结果时会提前查询发布列表。候选版直接查询列表，只接收更高的候选版或正式版。正式版只接收更高的正式版。分支提交和 CI 产物不会触发更新。

0.3.3 起，更新窗口最多列出五条去重后的摘要。桌宠会核对对应芯片架构的安装包和校验文件。GitHub API 响应慢或不可用时，程序会尝试读取发布订阅。订阅无法确认是否为正式版，因此正式版仅凭订阅会提示手动核对。候选版还会检查校验文件和 DMG 响应头。

- **已安装的新版应用**。点击“立即更新”后读取同一版本、同一架构的 `.dmg.sha256` 并下载 DMG，下载期间可在菜单选择“取消下载更新”。校验通过后原地替换并重启，保留用户数据。新版界面就绪后才清理旧应用。替换或重启失败会尝试回滚。
- **源码运行、“仅本次运行”或 0.2.12 应用**。更新提示只打开 [发布页](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases)，不会覆盖源码。首次安装新版请按第 2 或第 3 节操作。
- **更新失败**。先确认安装位置可写、芯片架构匹配且发布附件齐全。右键 → “运行诊断”查看最近一次检查结果。需要最新结果时先手动检查，再运行诊断。

## 10. 卸载与个人设置

- **已安装的新版应用**。右键角色或点菜单栏，选择“卸载燕小北…” → “卸载并保留设置”。应用会关闭登录项，只将当前安装的 `BJUT YanXiaoBei.app` 移到废纸篓，同时清除安装登记。切回旧版时，打开备份的应用并重新核实“登录时启动”和“跟随 Codex 显示”。macOS 不会自动重建旧登录项。
- **清除个人设置**。使用默认数据目录时，可选“同时清除设置…”并再次确认“卸载并清除设置”。这会永久移除已知偏好、设置备份和缓存，也会影响同一用户的源码版。未知文件会保留。
- **独立源码包**。先退出桌宠，再双击解压根目录的 `Uninstall.command`。它只处理 `macos-companion` 及随包提供的对应入口，保留共享文档、其他平台和根目录个人文件。已复制到应用程序目录的 `.app` 需另行处理。Git 仓库及 worktree 拒绝通过该入口卸载，可用 `Uninstall.command --dry-run` 预览目标。
- 源码和应用沿用同一用户数据目录。只清理旧源码时请选择保留设置。两种卸载均无需删除 Codex、`.codex`、账号或任务。

## 11. 排错

| 问题 | 检查 |
| --- | --- |
| 找不到 node/npm | Node 是否安装、版本与 PATH；重新开终端 |
| 下载失败 | 网络、HTTPS 下载源、磁盘空间；保留锁文件 |
| 无法启动 | macOS ≥13、架构匹配、完整复制 .app、系统安全提示 |
| 连接失败 | 登录、CLI 路径、app-server 支持；菜单重新连接 |
| 任务跳转失败 | codex 协议注册、客户端版本、任务是否本机可访问 |
| 桌宠不见 | 菜单栏找回；跟随显示是否隐藏了窗口 |
| 仍有终端 | npm start 是前台；日常改用 .app 或后台启动器 |
| 通知/自启动无效 | 系统权限、签名、安装位置；必须实际验证 |

反馈提供系统、芯片、Codex 版本、复现步骤和脱敏错误，不要上传原始会话、任务缓存、私人路径或令牌。维护检查方法见 [架构说明](ARCHITECTURE.md) 的“测试与预览”部分。

## English

<a href="images/macos-electron-en.png"><img src="images/macos-electron-en.png" width="410" alt="Mac task activity, remaining quota and reset timers with sample data"></a>

Right-click the pet → 语言 / Language → English. Your selection is saved. To switch back, choose 简体中文. Open the menu bar icon to show the pet if it is hidden. Choose the installed Codex.app or ChatGPT.app and a trusted CLI executable. If no desktop client is selected, following an independent CLI shows the pet while that CLI runs and hides it on exit. The installed app can launch at login. Local settings are in mac-settings.json under ~/Library/Application Support/BJUT-YanXiaoBei. Quit before moving the complete app and reopen it in its new location to confirm the registration. Do not disable Gatekeeper.

The pet targets macOS 13 or later. Check About This Mac and choose arm64 for Apple silicon or x64 for Intel. Check [current ChatGPT requirements](https://help.openai.com/en/articles/9275200-downloading-the-chatgpt-macos-app) separately. If no compatible desktop app is available, choose a working signed-in Codex CLI. Desktop links and app following require a compatible client. [Intel support dates](https://help.openai.com/en/articles/20001756-end-of-intel-mac-support-for-chatgpt-and-codex) apply to the host and CLI.

Open the DMG or extract the app ZIP. Open BJUT YanXiaoBei.app, select English in the installer, then install into ~/Applications or another writable local folder. The installed copy can start at login, download the verified DMG for its architecture and restart. A one-time or source run opens GitHub for manual upgrades. Use the installed app’s Uninstall action to move it to Trash. Keep settings to reuse them. Uninstall.command is for the source package.

Drag the pet to move it. Right-click to show or hide quota and tasks, change scale, hide task titles or quit. Select a task to request its original conversation in a compatible desktop client. The 5H and 7D bars show remaining quota. For a weekly-only plan the 5H row says there is no separate five-hour limit. No quota data means the service has not provided a usable figure.

Use Run diagnostics to check the data service, task signals, quota and updates. If data is missing, verify your Codex sign-in, CLI and permissions first. Retry after reconnecting. Check the network and proxy for a GitHub timeout. Review any copied report before sharing. Enable completion notifications only if you want them and allow them in system settings.

[Home](README.en.md) · [FAQ](FAQ.en.md) · [Privacy](PRIVACY.md#english) · [Releases](RELEASE.en.md) · [简体中文](#macos-安装与使用)

### 1. Check your Mac and host

Choose the matching CPU in **About This Mac**. A complete app includes Electron and needs no separate Node.js, terminal or API key. See [Electron 44 requirements](https://www.electronjs.org/docs/latest/breaking-changes/#removed-macos-12-support). The pet requires macOS 13 or later. Check your host separately. The ChatGPT desktop app requires macOS 14 or later and OpenAI lists January 15, 2027 for Intel Mac desktop and CLI support. Use a compatible signed-in CLI if needed.

Choose English or Simplified Chinese during installation or from **语言 / Language**. Simplified Chinese is the default. Switching preserves position, panels and tasks. Session titles, system messages and notes supplied in one language retain their original wording.

### 2. Download, install or upgrade

| Processor | Recommended | App ZIP | DMG verification |
| --- | --- | --- | --- |
| Apple Silicon | [arm64 DMG](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.dmg) | [arm64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.zip) | [arm64 checksum](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.dmg.sha256) |
| Intel | [x64 DMG](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.dmg) | [x64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.zip) | [x64 checksum](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.dmg.sha256) |

Keep the DMG and its matching checksum together. Run the command for your processor. Expect `OK`. Download both files again if verification fails.

```sh
# Apple Silicon
shasum -a 256 -c bjut-yanxiaobei-macos-0.3.3-arm64.dmg.sha256
# Intel
shasum -a 256 -c bjut-yanxiaobei-macos-0.3.3-x64.dmg.sha256
```

For a ZIP type `shasum -a 256 ` with a trailing space, drag the ZIP into Terminal and press Return. Compare the entire result with its entry in [SHA256SUMS.txt](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt), ignoring case. Checksums show file integrity only. The default build uses ad hoc signing without Developer ID or Apple notarization. If macOS blocks launch, check the source and processor, review and build the source locally or wait for a signed, notarized release. Keep Gatekeeper and quarantine protections enabled.

1. Open the DMG or extract the entire ZIP. Drag **BJUT YanXiaoBei.app** to `/Applications` or `~/Applications` with its original name.
2. Open it at the installed location. Alternatively, open the app inside the image or extracted folder and choose **Install and open** for `~/Applications`, **Choose folder…** for another writable location or the one-time run option to try it.
3. Check the pet or menu bar icon, position, panels and connection. Eject the image after launching the installed app or quitting a trial. Login startup, in-app replacement and menu removal require an installed copy.

| Previous installation | Upgrade path |
| --- | --- |
| 0.3.0–0.3.2 or rc.1–rc.3 | Check for updates, verify the stable target and choose **Update now**. Wait for verification, replacement and restart without uninstalling |
| Installed beta.4 | Check directly for stable. If no update button appears or replacement fails, upgrade manually |
| Self-built 0.2.12 | Disable the old login entry and quit. Back up the entire old app outside both Applications folders and install afresh |
| Source or one-time run | Updates open Releases. Quit, retain preferences and install as above |

For a manual upgrade quit and keep the original app and preferences in place. Verify the new download. Open the new bundle inside the image or extracted folder. Check the existing version, path and target before selecting **Upgrade and open**. Verify position, panels, connection and login item after launch. The installer checks registration, app identity, CPU, signing and version at standard locations. If multiple copies, mismatched names or permissions prevent the upgrade, back up and resolve the conflict first.

From 0.3.1 the chosen directory receives a single `BJUT YanXiaoBei.app`. For example, choosing `/Volumes/Data` gives `/Volumes/Data/BJUT YanXiaoBei.app`. Avoid the filesystem root, links, Trash, read-only media, temporary app translocation locations and other bundles. To move, disable the login item, quit and move the intact app in Finder without renaming it. Reopen after a same-volume move and check login. For a different volume or file identity, confirm the old copy is gone and choose **Use current location**. A copy with an existing original or unconfirmed new location can run temporarily only. Updates and removal require a verified current app.

### 3. Build from source

The [stable release](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) includes `bjut-yanxiaobei-macos.zip` for local builds. Installed users can skip source downloads. See [Release checks](RELEASE.en.md) for both architectures.

In a full repository after modifying `shared/bridge/`, run `node scripts/Sync-Bridge.cjs` and `node macos-companion/scripts/prepare-assets.cjs` from the root. Skip that step in the standalone Mac archive. Install [Node.js 22.12+ and npm](https://nodejs.org/en/download). Initial setup contacts npm and Electron download services. Extract the archive. In Terminal type `cd `, drag in the `macos-companion` folder and press Return.

```sh
npm ci
npm run prepare-assets
npm test
```

| Output | Apple Silicon | Intel |
| --- | --- | --- |
| App only | `npm run pack:arm64` | `npm run pack:x64` |
| DMG and ZIP | `npm run dist:arm64` | `npm run dist:x64` |

Find the app under `macos-companion/dist`. Follow section 2. Local builds produce separate `.dmg.sha256` and `.zip.sha256` files. Published ZIP checksums are in `SHA256SUMS.txt`. Building does not publish to GitHub.

Maintainers can specify a Developer ID Application identity in `YXB_MAC_IDENTITY`. Set `YXB_MAC_NOTARIZE=1` and configure local notarization credentials as required by electron-builder for notarization. The build checks team identity and, when enabled, the notarization ticket. The repository includes no certificates or keys. Verification with a real certificate remains pending.

### 4. Run from source

```sh
# Foreground, live connection. Keep Terminal open.
npm start

# Demo without account access, opening real tasks or changing startup.
npm run demo

# Background launch after installing dependencies.
chmod +x Start.command
./Start.command
```

Quit an existing instance via the menu bar first. `Start.command` briefly opens Terminal. Close it after the startup message. The launcher leaves dependencies and system protections alone and writes `launcher.log` under local data. Use the packaged app for a terminal-free launch.

### 5. Connect and configure paths

1. Confirm Codex can run tasks while signed in. Choose the actual Codex.app or compatible app in the menu.
2. Choose a trusted CLI executable supporting app-server. Avoid app folders, Windows EXEs and unfamiliar scripts.
3. Locate the CLI with `command -v codex`. Use **Go to Folder** in the file picker. Finder may have a different PATH. Detection includes common Homebrew and user paths, but client layouts vary.
4. Selecting a path reconnects automatically. You can also reconnect the data bridge manually.

Diagnostics show installation, login, following, heartbeat, quota time, host, bridge, tasks, folder permissions and the latest update result. Run a fresh update check first if required. Select **Check again** after repairs and review copied reports.

Source and app share preferences. Open the local configuration folder from the menu. Quit and back up `~/Library/Application Support/BJUT-YanXiaoBei/mac-settings.json` before editing. The following paths are examples.

```json
{
  "quotaVisible": true,
  "tasksVisible": false,
  "followCodex": true,
  "launchAtLogin": true,
  "notify": false,
  "codexApp": "/Applications/Codex.app",
  "codexExecutable": "/opt/homebrew/bin/codex",
  "codexHome": "/Users/your-name/.codex",
  "logRoot": "/Users/your-name/Library/Logs/Codex"
}
```

Use verified absolute paths. Settings do not expand `~`. Leave `codexHome` and `logRoot` blank for detection. Nonempty settings override `CODEX_APP_PATH`, `CODEX_EXE`, `CODEX_HOME` and `CODEX_LOG_DIR`. Keep `YANXIAOBEI_DATA_DIR` outside public repositories.

Upgrades preserve position, switches, paths and unknown fields. `mac-settings.json.bak` retains the last valid settings. A failed read attempts backup recovery and preserves the damaged file. If both fail, writes pause. Quit and back up both files before repairs. `mac-installation.json` records the path, filesystem identity, version and signing team. Only grant access needed for Codex tasks and quota. Ordinary ChatGPT activity is excluded and needs no accessibility permission.

### 6. Everyday controls

The [preview](PREVIEW.en.md) uses sample data. Drag the pet or a panel header. Monitor changes clamp the window to the work area. Double-click activates the selected app. macOS chooses the window. Task rows need a compatible local protocol handler. Expand or collapse from the task summary. The quota × hides only that panel. The tray and context menus control visibility, refresh, alert clearing, diagnostics, paths, reconnection and exit. Closing the pet stops its bridge and leaves Codex running.

Choose 80%, 100% (default) or 120% scale. Hiding titles replaces them with numbers and hides titles in new notifications. Notifications default off and require OS permission. In-app alerts remain available. On weekly-only Pro plans, check the 7D row and menu bar. Open the guide entry for offline help, also available at `macos-companion/START-HERE.html` in source.

Logical sizes are 132 × 182 for the pet, 410 × 190 with quota, 410 × 256 with tasks and 410 × 382 with both. Hover over truncated titles and scroll tasks. Small work areas may require higher resolution. Fullscreen and Spaces behavior depends on macOS. Recover the window through the menu bar. No extra permanent Dock icon is needed.

### 7. Two independent startup options

- Visibility follows the selected app once per second by default. When enabled the pet waits hidden for Codex. Disabling it stops automatic hiding. Observing the selected desktop app exit ends the pet even with following disabled. The pet never starts Codex for you. CLI-only following hides the pet when the independent CLI exits.
- Packaged apps try to enable launch at login on first use. Source and demo runs disable it. Keep the app in a permanent location and test the actual login item after signing in again. A checked menu item alone is inconclusive. See the [Electron login-item documentation](https://www.electronjs.org/docs/latest/api/app#appsetloginitemsettingssettings-macos-windows).
- To wait for Codex after login, enable both. Existing choices persist. Add a trusted installed app manually in Login Items if needed. Avoid adding source launchers. Disable the old item before moving and restore it afterwards.

### 8. Data and status limitations

Shared lifecycle handling covers completion, aborts, late events, approvals and alert expiry. After 15 seconds without activity heartbeats the pet shows offline and stops thinking until reconnection. Reduce Motion stops frame animation while text stays current.

Only Codex desktop events and recently discovered local top-level sessions are included. Deleted and archived tasks disappear. Without logs, sessions primarily identify starts, completions and aborts. Approvals, failures, remote tasks and missing local files may be incomplete. Counts can differ from the sidebar.

Quota pushes apply immediately. Polling runs every 20 seconds during activity or 60 seconds when idle, with a combined check on task completion. Metadata refreshes every 20 seconds and status every second. Manual refresh shows progress. Failure keeps the previous reading with an error and timestamp. Reset `--` is unknown and `×0` is zero. Neither redeems a reset.

### 9. Updates

Startup and manual checks use the system proxy. From 0.3.1 stable builds query the latest stable release and try the list after 2.5 seconds. Candidates query the list directly and accept newer candidates or stable releases. Stable clients accept newer stable releases only. Branch commits and CI artifacts remain separate.

From 0.3.3 summaries include up to five distinct highlights. The app verifies processor-specific assets. Slow or unavailable APIs trigger a feed fallback. Stable builds ask for manual review on feed-only evidence. Candidates may check the checksum and DMG headers. Installed apps download the matching `.dmg.sha256` and DMG after confirmation. Cancel from the menu while downloading. After verification the app replaces itself and restarts, retaining user data and the previous app until the new UI is ready. Failure triggers a rollback attempt.

Source, one-time and 0.2.12 runs open [Releases](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases). For failures check write access, architecture, complete release assets and diagnostics.

### 10. Removal and preferences

Choose uninstall from the pet or menu bar and keep settings by default. Removal disables login startup, moves only the current installed app to Trash and clears registration. After returning to a backup, recheck both switches. macOS does not automatically restore the earlier login item.

With the default data folder, separate confirmation permanently removes known preferences, backups and caches shared with source runs. Unknown files remain. Keep settings when removing just an older source copy.

For the standalone source archive quit and double-click `Uninstall.command` at the root. It targets `macos-companion` and matching launchers, keeping shared docs, other platforms and personal files. Handle installed apps separately. Git repositories and worktrees reject this action. Preview with `Uninstall.command --dry-run`. Leave Codex, `.codex`, accounts and tasks alone.

### 11. Troubleshooting

| Symptom | Check |
| --- | --- |
| Missing node or npm | Version and PATH in a fresh terminal |
| Failed downloads | Network, HTTPS source and disk space. Keep the lockfile |
| Launch fails | macOS 13+, CPU, full app copy and system messages |
| Connection fails | Sign-in, CLI path, app-server support and reconnection |
| Task link fails | Protocol registration, client version and local access |
| Missing pet | Menu bar recovery and visibility settings |
| Terminal remains open | Use the app or background launcher instead of `npm start` |
| No notifications or startup | Permissions, signing, location and actual login tests |

Report the OS, processor, Codex version, reproduction steps and redacted errors. Omit raw sessions, caches, personal paths and tokens. See [Tests and previews](ARCHITECTURE.en.md#tests-and-previews).
