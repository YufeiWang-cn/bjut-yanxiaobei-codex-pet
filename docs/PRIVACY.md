# 隐私与本地数据

[English privacy details](#english) · [English guide](BEGINNER.md#english)

[返回首页](../README.md)

## 分享诊断信息前

从 0.3.2 起，“隐藏任务标题”会用编号代替桌宠中的会话名，保留跳转。该开关只影响展示，原始会话和桌宠本地状态仍可能包含标题。Mac 开启隐藏后，新发出的系统通知也会隐去标题。Windows EXE 的系统通知只显示任务计数。两端通知默认关闭，已送达的旧通知不会从系统历史中清除。

[界面图解](PREVIEW.md) 使用示例任务、额度、用户目录和诊断状态。反馈问题时，请先预览“运行诊断”中的报告，再决定是否复制。分享桌面截图前，请遮住任务名称、个人路径和其他窗口。无需提供账号文件、任务缓存、注册表导出或完整日志。

## 读取什么

本项目由个人制作和维护。Windows、Mac 与 Linux 增强版共用本地数据桥，原生版不包含它。从 0.3.3 起，数据桥把错误类型和能否重试的信息随错误提示传给本机桌宠，供界面区分会话、额度和连接问题。此过程无需额外联网。

原生素材版仅提供 `pet.json` 和透明图集，不包含读取账号数据的脚本。

独立增强版在本机读取 Codex 额度、可用重置次数（若接口提供）、任务元数据及桌面日志中的状态事件。任务标题可能来自 app-server 的名称 / 预览字段或本机 `session_index.jsonl`。桌面日志本身可能包含敏感信息，程序会读取有限范围以解析状态，不应把原始日志公开上传。

程序借助 Codex 自己的已登录环境工作。它不要求把访问令牌复制进项目，也不提供登录信息上传功能。

0.1.2 起还读取 `CODEX_HOME/sessions`（默认 `.codex/sessions`）下的 Codex 任务会话文件：首次取最多 4 MiB 尾部，后续增量读取，提取开始、完成、中止等生命周期字段。0.2.2 另读取最多 256 KiB 头部中的会话元数据，确认主任务来源并排除子 agent、内部临时会话；0.2.3 读取结构化工具调用的名称、明确的权限/用户输入请求标记和请求 ID，用于显示及解除“等待批准”。0.2.6 优先读取 App Server 的任务 `status`、`activeFlags` 和状态通知，并采用它返回的真实 `codexHome`；会话与桌面日志作为回退。发布版不读取普通 ChatGPT 聊天的窗口控件、窗口标题或 `idle / streaming` 生命周期，也不申请用于 Chat 探测的辅助功能权限。程序只缓存 Codex 来源分类和生命周期状态，不保存完整头部、工具参数或输出。读取的字节范围可能同时包含对话和工具输出，但这些内容不另存、不发送；已完成历史在首次读取时保持静默。会话记录与原始桌面日志都不要上传到 GitHub。

## 保存在哪里

Windows 的语言选择保存在 ui-settings.json。Mac 使用 mac-settings.json。Linux 使用 $XDG_CONFIG_HOME/BJUT-YanXiaoBei/linux.json，未设置 XDG_CONFIG_HOME 时使用 ~/.config/BJUT-YanXiaoBei/linux.json。此项只决定本机界面语言，无需把任务标题发送给翻译服务。Linux 卸载默认保留个人设置。

0.2.12 起，删除或归档的会话会从活动列表中移除。为防止重启后旧日志恢复任务，`bridge-state.json` 中的 `removedThreads` 最多保留 256 条标记，包含会话 ID 的 SHA256 摘要、时间和状态，不含会话标题或 ID 原文。标记在运行或下次启动时清理，保留窗口为 12 小时。对已核实本地文件的可见任务，`rolloutParents` 记录会话 ID 和父目录路径的摘要，供重启后确认文件是否已移走。任务移除后该条映射随之清理。桌宠不会删除 Codex 自己的会话文件。

Mac 默认为 `~/Library/Application Support/BJUT-YanXiaoBei/`：`mac-settings.json` 保存显示开关、应用/CLI 路径与位置，`mac-settings.json.bak` 保存上次有效设置，读取失败时可能另存损坏的原件。`bridge-state.json` 保存状态，源码后台启动器可能写 `launcher.log`，Electron 还可能生成本地缓存。不要将这些文件上传仓库。重置前请备份设置，无需删除 Codex 账号目录。

从 0.3.1 起，Mac 的 `mac-installation.json` 保存当前安装的绝对路径、文件系统身份、版本和签名团队。Windows 安装版在安装目录保存 `.yanxiaobei-install` 标记，与当前用户的系统卸载记录一起用于核对安装身份和实际位置。移动应用时请保留这些记录。卸载会清除相应的安装登记，个人设置默认保留。安装路径可能包含用户名，请勿公开上传。

增强版启动和手动检查更新时会访问 GitHub，读取版本、说明和附件信息。分支提交不会触发更新。网络请求可能向 GitHub 暴露 IP 等常规网络信息，不附带任务、额度或登录信息。忽略的版本号仅保存在本机。

- 从 0.3.1 起，正式版优先请求 GitHub 的最新正式发布，候选版查询发布列表。响应缓慢或缺少必要信息时，可能同时请求该项目的发布列表或 Atom 订阅。Windows 脚本版还可能发出 HEAD 请求，读取项目最新正式版的跳转目标，用于与订阅交叉核对。
- Windows 脚本版确认后会下载 Windows ZIP 与 `SHA256SUMS.txt`。Windows EXE 优先用 GitHub API 核实附件。接口不可用时，候选版可能读取 `SHA256SUMS.txt` 并请求 Setup 的响应头。只有确认更新后才下载 Setup 内容，安装版和便携版分别更新各自目录。
- Mac 应用优先从 GitHub API 查询当前架构的附件。仅有 Atom 订阅时，正式版提示手动核对，候选版可能读取 `.dmg.sha256` 并请求 DMG 的响应头来核实附件。只有在安装版中选择“立即更新”后才会下载 DMG 内容并校验。源码运行只提供发布页链接。
- Windows EXE 和 Mac 应用卸载时默认保留设置。确认清除后会影响同一用户下共用该目录的其他版本。原始 Codex 账号和任务不参与设置迁移。

Windows 或 Mac 没有兼容桌面日志时，会主动检查近期本机顶层会话记录（排除识别出的 sub-agent），因此范围可能包含近期本机 CLI 活动；不是仅当前可见窗口。仍只保存生命周期和标题，不保存完整对话。在 Mac 共享屏幕时，建议提前隐藏任务标题并检查通知中心。

Windows 默认保存到 `%LOCALAPPDATA%\BJUT-YanXiaoBei`，包括任务标题与 ID、额度状态、位置和界面偏好。`bridge-state.json` 还保存数据来源是否可用、最近错误、实际 Codex 可执行文件与配置根目录等本地诊断；不保存完整对话、推理或工具输出，但其中的任务标题、ID 和本机路径仍可能敏感。此目录不是加密保险箱，请按本机账号权限保护。使用 `YANXIAOBEI_DATA_DIR` 更改路径时，不要指向公开仓库或共享目录。

Windows EXE 安装时可选择是否跟随 Codex 启动。试用另一份 EXE 时，程序会核对当前跟随快捷方式及原目标是否仍在，保留原有有效入口。从 0.3.1 起，安装版不再为卸载保存旧入口路径或旧程序的校验值。重装或更新安装版成功后，会删除旧版留在卸载记录中的跟随备份。安装和迁移失败时仍可用本次操作的临时备份回滚。卸载关闭该安装版的跟随启动，不会恢复或启动旧版。已切换到其他副本的跟随入口保持不变。

Windows 脚本版新安装首次运行后创建当前用户的跟随启动快捷方式，并在此目录保存启用标记与开关选择；右键关闭会移除快捷方式，不改动其他应用的启动项。Mac 打包版首次运行会尝试为当前用户注册登录项，系统可能要求授权；两端都可从菜单关闭，不上传这些偏好。

## 是否发送到第三方

Mac 源码首次 npm 安装和 Electron 构建需要从软件分发服务下载依赖；这是软件安装流量，不会将任务缓存发送到这些服务。应用界面不加载远程网页。Electron 采用沙盒和受限 IPC。源码包不含 node_modules、打包缓存、签名证书或密钥。

本项目没有自己的遥测服务或云端数据库，也不把状态主动发送给项目维护者。Node 数据桥通过本地进程管道调用 Codex；Codex 获取账号额度等操作仍可能按其自身机制连接 OpenAI 服务，因此这不等于整个过程完全离线。

额度标签只读取信息，不兑换重置、购买点数或发送新任务。点击任务行通过本机注册的 `codex://` 协议打开对应任务。

## 反馈问题前

可先右键选择“运行诊断”。Windows 会在本机检查运行环境和目录写入能力，并请求 GitHub 公开发布列表。Mac 读取最近一次更新检查结果。诊断报告只使用预先限定的版本和状态字段，不含会话标题、ID、用户路径、额度数值或原始错误日志。点击“复制诊断报告”才会写入系统剪贴板，程序不会自动发送报告。

- 只提交复现步骤、Windows 或 macOS / 芯片架构 / Node / PowerShell（Windows）/ Codex 版本和脱敏错误；不提供私人配置路径。
- 不要上传 `.codex`、`auth.json`、`.env`、会话记录、数据库或原始桌面日志。
- 不要上传 `bridge-state.json`；它可能含真实任务标题和 ID。
- 截图前隐藏个人任务和账号信息。本仓库的展示图使用虚构数据。

## English

YanXiaoBei reads local task metadata, session status and account quota through Codex. Titles and IDs may appear in the local state files. Hiding titles changes what is displayed. It does not erase the underlying data. Language changes are local. Update checks and some diagnostics contact GitHub. Review a copied report before sharing. Do not send login files, session logs, full paths or unredacted screenshots. Other copies under the same account may share preferences and cached data. Keep settings during removal if you still need them.

[Home](README.en.md) · [Screenshots](PREVIEW.en.md) · [FAQ](FAQ.en.md) · [简体中文](#隐私与本地数据)

### Before sharing diagnostics

Since 0.3.2 you can replace conversation titles with numbers while retaining links. The original sessions and local state can still contain the titles. On Mac this also hides titles in new notifications. Windows EXE notifications show counts only. Both default off. Old system notifications remain in history. Check Notification Center before sharing your screen.

Documentation screenshots use sample tasks, quota, paths and diagnostics. Review the report in **Run diagnostics** before copying. Conceal names, account details, paths and other windows in screenshots. Leave out account files, caches, registry exports and complete logs.

### What the app reads

This independent project uses one local bridge across Windows, Mac and Linux. From 0.3.3, the bridge sends error categories and retry information to the local UI to distinguish task, quota and connection failures. This requires no extra network request. Native artwork contains only `pet.json` and the transparent atlas.

The enhanced app reads Codex quota, available reset counts where supplied, task metadata and status events from a limited range of desktop logs. Titles may come from app-server names or previews or a local `session_index.jsonl`. The app uses your existing signed-in Codex environment. It requires no copied access token and offers no login upload.

- From 0.1.2, the bridge reads recent session files in `CODEX_HOME/sessions`, normally `.codex/sessions`. It initially reads at most 4 MiB from the tail, then processes new data for starts, completions and aborts.
- From 0.2.2, up to 256 KiB of header metadata helps confirm top-level tasks and exclude subagents and temporary internal sessions. From 0.2.3, structured tool names, permission and input request markers and IDs support approval status.
- Since 0.2.6, app-server `status`, `activeFlags`, notifications and returned `codexHome` take priority. Sessions and logs supply fallback. Without compatible logs, Windows and Mac can still discover recent local top-level CLI activity beyond the visible window. The release excludes ordinary ChatGPT window controls, titles and chat lifecycle and requests no accessibility access for detecting chats.
- Read ranges can include conversation text and tool output. The bridge extracts classification and lifecycle information without persisting or sending complete headers, tool arguments, reasoning, conversation text or output. Previously completed history initializes silently.

### Local storage

Windows stores language in `ui-settings.json` and Mac in `mac-settings.json`. Linux uses `$XDG_CONFIG_HOME/BJUT-YanXiaoBei/linux.json`, normally `~/.config/BJUT-YanXiaoBei/linux.json`, retained by default on uninstall. Language selection stays local. Titles never go to a translation service.

Since 0.2.12 confirmed deletion or archiving removes rows. To prevent replay after restart, `removedThreads` in `bridge-state.json` keeps at most 256 records containing a SHA-256 digest of the conversation ID, time and state, without the original ID or title. Markers expire after twelve hours during operation or on next startup. For visible tasks with verified local files, `rolloutParents` retains digests of IDs and parent paths to detect moved files after a restart. Task removal clears the mapping. The pet leaves Codex session files alone.

- **Mac** — `~/Library/Application Support/BJUT-YanXiaoBei/` contains `mac-settings.json` for display, app paths, CLI and position. `mac-settings.json.bak` retains the last valid settings. Damaged originals may be saved separately. `bridge-state.json` holds state. The source launcher may create `launcher.log` and Electron may cache locally. Back up preferences before resetting. Keep these files private and leave the Codex account folder intact.
- **Windows** — `%LOCALAPPDATA%\BJUT-YanXiaoBei` stores task titles and IDs, quota state, position and preferences. `bridge-state.json` also holds source health, recent errors, actual executable and configuration root. Protect this ordinary local directory through your account permissions. Keep `YANXIAOBEI_DATA_DIR` outside public repositories and shared folders.
- **Installation records** — From 0.3.1, Mac `mac-installation.json` contains the absolute path, filesystem identity, version and signing team. Windows uses `.yanxiaobei-install` alongside the per-user uninstall record. Preserve these records when moving the app. Paths can contain your username. Removal clears registration and retains preferences unless you explicitly clear them, affecting other copies that share them. Account and task files are outside migration.
- **Startup** — Windows Setup offers startup with Codex. Trying another EXE preserves a valid shortcut. From 0.3.1 successful reinstall or update clears legacy shortcut backups and no longer retains old path and binary digests for uninstall. Temporary backups still allow rollback after failure. Uninstall disables startup for the removed copy only and leaves other copies stopped or configured as chosen. Windows scripts create a per-user shortcut on first launch and retain startup flags. Turning it off removes that shortcut only. A packaged Mac app attempts login registration on first run and may need approval. Both switches remain local and can be disabled from the menu.

### Network activity

Startup and manual checks request GitHub version, release notes and asset metadata. GitHub may receive ordinary connection details such as IP addresses. These requests omit tasks, quota and sign-in data. Branch commits never trigger client updates. Ignored versions stay local.

- From 0.3.1 stable builds request the latest stable release first. Candidates query the list. Slow or incomplete results may also trigger a release-list or Atom request. Windows scripts may check a redirect with HEAD against the feed.
- After confirmation Windows scripts download the Windows ZIP and `SHA256SUMS.txt`. Windows EXE first verifies assets through the API. During an API failure candidates can read the manifest and check Setup headers. Setup content downloads only after confirmation. Installed and portable copies update their own folders.
- Mac queries architecture-specific assets via the API. With Atom alone, stable builds request manual review. Candidates may read `.dmg.sha256` and request DMG headers. Only confirmed installed-app updates download and verify DMG contents. Source mode links to Releases.

Mac source installation and packaging download npm and Electron dependencies from distribution services. They send no task cache. Electron displays local pages with sandboxing and restricted IPC. Source releases exclude `node_modules`, build caches, signing certificates and keys.

The project has no telemetry service or cloud database and sends no state to the maintainer. The Node bridge uses local process pipes. Codex may still contact OpenAI for quota or other account operations. Quota labels are read-only. They never buy credits, redeem resets or submit tasks. Selecting a task opens the registered local `codex://` protocol.

### Reporting an issue

Windows diagnostics check the local runtime and writable folders and request the public GitHub release list. Mac shows the latest update result. Reports contain selected version and status fields, excluding titles, IDs, personal paths, quota numbers and raw errors. Only **Copy report** writes to the clipboard. Nothing sends automatically.

- Share reproduction steps, OS, CPU architecture, Node, PowerShell on Windows, Codex version and redacted errors.
- Keep `.codex`, `auth.json`, `.env`, sessions, databases, raw logs and `bridge-state.json` private.
- Hide personal tasks and account details before sharing screenshots.
