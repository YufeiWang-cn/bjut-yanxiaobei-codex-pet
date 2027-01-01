# BJUT 燕小北 · macOS 增强版

当前源码 0.3.3。

在菜单中选择“隐藏任务标题”或“桌宠缩放”。默认显示标题，缩放为 100%，另可选 80% 或 120%。隐藏后面板显示任务编号，新的完成通知不显示标题。开启“跟随 Codex 显示”后，桌宠会立即按所选应用的运行状态显示或隐藏。

[v0.3.3 正式版下载](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3)，可选 DMG 或包含完整应用的 ZIP。需要 macOS 13+ 与已登录的 Codex。运行应用无需另装 Node.js。

应用使用本地临时签名，尚未做 Developer ID 签名和 Apple 公证。下载后请按完整使用指南核对 SHA256。遇到系统拦截请先核实来源，不要绕过 Gatekeeper。登录项需在本机系统设置中确认。

[应用版离线说明](START-HERE.html) · [分步安装指南](../docs/BEGINNER.md) · [完整使用指南](../docs/MACOS.md)

## 安装和首次升级

[English](#english)

安装窗口可选“English”或“简体中文”。右键角色，选择“语言 / Language” → “简体中文”或“English”。默认使用简体中文。切换立即生效并记住选择，保留位置、面板和当前任务。会话标题、只有一种语言的发布原文和系统返回的消息会保留原文。 没有所选桌面应用时，可跟随独立 CLI 运行。该 CLI 退出后桌宠隐藏，等待下一次启动。

燕小北需要 macOS 13+。宿主的版本要求请单独核对。[ChatGPT 桌面版](https://help.openai.com/en/articles/9275200-downloading-the-chatgpt-macos-app)目前要求 macOS 14+。[OpenAI 公告](https://help.openai.com/en/articles/20001756-end-of-intel-mac-support-for-chatgpt-and-codex)列出的 Intel Mac 桌面版及 Codex CLI 支持截止日期为 2027 年 1 月 15 日。没有兼容桌面应用时，可用“选择 Codex CLI…”指定本机可用且已登录的程序。跟随桌面应用和跳转会话仍取决于客户端及其协议支持。

苹果菜单 → 关于本机查看芯片。Apple Silicon 选 `arm64`，Intel 选 `x64`。**已安装 0.3.0、0.3.1、0.3.2、beta.4、rc.1、rc.2 或 rc.3** 的用户可右键选择“检查更新”，核对目标为 0.3.3 后点“立即更新”，无需卸载或清除设置。

1. 首次安装时，双击 DMG 或完整解压 ZIP，打开 **BJUT YanXiaoBei.app**。选择“安装并启动”会安装到 `~/Applications`。从 0.3.1 起，也可点“选择文件夹…”指定本机可写目录。选中普通文件夹或可写卷的根目录时，安装程序会在其中直接放置一个 `BJUT YanXiaoBei.app` 应用包。不能安装到系统根目录 `/`。要试用可选“仅本次运行”。
2. 预发布版未提供“立即更新”或更新失败时，先退出旧桌宠，保留原应用和设置目录。双击新 DMG 或解压目录中的应用，核对位置和版本，选择“升级并启动”。若两个目录都有旧版，或应用标识、架构、版本或签名不匹配，请先核对应用并备份，避免直接拖放覆盖。
3. 从自行构建的 0.2.12 应用切换时，请先关闭旧登录项并退出桌宠，将旧应用移到`/Applications` 和 `~/Applications`之外备份，再按首次安装步骤操作。仅运行过源码或选择了“仅本次运行”的用户，退出旧桌宠后即可按首次安装步骤操作。

从安装位置启动，检查位置、面板和连接，核实登录项，再推出磁盘映像。新用户默认跟随 Codex 显示。菜单栏图标可找回桌宠。连接失败时右键选择 Codex 应用和 CLI，或运行诊断。

从 0.3.1 起，退出桌宠后可在访达中移动整个应用，保留原名。同一卷内移动后，从新位置打开即可识别。跨卷迁移时请先核实原应用已移走，再从新位置打开并确认“使用当前位置”。保留原应用或尚未确认新位置的副本只可临时运行。移动后请重新核对登录项。

既有设置保存在 `~/Library/Application Support/BJUT-YanXiaoBei/`。保存时会备份上次有效的 `mac-settings.json`。若主文件和备份都无法恢复，请先退出应用并备份原件，再修复设置。

任务活动优先读取 Codex App Server 运行时状态，只跟踪 Codex。删除或归档的会话会从列表移除。会话查询超时会自动重试，额度栏保留最近的结果。数据桥异常退出后自动重连。仅有周额度的 Pro 账号在 5H 行显示“无 5H 限制”，7D 行和菜单栏显示剩余比例。“重置 ×N”只显示次数。观察到 Codex 退出后桌宠会退出。

## 更新与卸载

- 启动自动检查，也可以右键选择“检查更新”。候选版可接收更高的候选版或正式版，正式版只接收正式版。从 0.3.1 起，正式版优先查询最新正式发布，超过 2.5 秒仍无响应会提前查询发布列表。
- 已安装应用点击“立即更新”后下载对应架构的 DMG 与同名 `.dmg.sha256`，下载期间可取消。校验通过后原地替换并重启，保留设置。替换或启动失败时尝试回滚。源码运行和“仅本次运行”只打开发布页。
- **已安装应用**在菜单中选择“卸载燕小北…” → “卸载并保留设置”，关闭登录项并把当前应用移入废纸篓，同时清除安装位置登记。切回旧版后请重新核实登录项和跟随显示。另行确认清除数据时只移除已知偏好、设置备份与缓存。未知文件和 Codex 数据保留。
- **独立源码包**先退出桌宠，再双击解压根目录的 `Uninstall.command`。它只移除源码包的 Mac 核心目录和对应入口，保留其他平台、共享文档及已复制的应用。Git 仓库不可使用这个入口。若要继续使用应用，请保留共享设置。

## 源码构建

[v0.3.3 正式版](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) 的 `bjut-yanxiaobei-macos.zip` 提供源码。构建哪个版本就使用对应版本的源码。在 Mac 安装 Node.js 22.12+ 和 npm 后，在本目录依次执行以下命令。

```sh
npm ci
npm run prepare-assets
npm test
npm run dist:arm64
# Intel 将最后一条改为 npm run dist:x64
```

生成文件在 `dist`。只需要 .app 时可将最后一条换成 `npm run pack:arm64` 或 `npm run pack:x64`。源码前台调试用 `npm start`，离线演示用 `npm run demo`。装好依赖后可 `chmod +x Start.command` 再运行后台启动器。

[隐私](../docs/PRIVACY.md) · [代码许可](assets/LICENSE.md) · [常见问题与角色使用限制](../docs/FAQ.md)

Apple Silicon 和 Intel 两种芯片分别验证从 beta.4、rc.1 至 rc.3、0.3.0、0.3.1 和 0.3.2 升级的流程。0.3.1 和 0.3.2 还要核对升级前后的安装路径与应用登记。详见[发布验收](../docs/RELEASE.md)。

在完整仓库维护数据桥时，修改 `shared/bridge/` 下的源文件，在仓库根目录先运行 `node scripts/Sync-Bridge.cjs` 生成 `windows-companion/quota-bridge.js`，再运行 `node macos-companion/scripts/prepare-assets.cjs` 同步 Mac 运行文件和资源清单。独立 Mac 源码包已带齐所需资源，请勿直接改写 `runtime` 或 `assets` 中的同步副本。

## English

[Installation](../docs/MACOS.md#english) · [FAQ](../docs/FAQ.en.md) · [Architecture](../docs/ARCHITECTURE.en.md) · [Release checks](../docs/RELEASE.en.md)

Right-click the pet → 语言 / Language → English. Your selection is saved. To switch back, choose 简体中文. Open the menu bar icon to show the pet if it is hidden. Choose the installed Codex.app or ChatGPT.app and a trusted CLI executable. If no desktop client is selected, following an independent CLI shows the pet while that CLI runs and hides it on exit. The installed app can launch at login. Local settings are in mac-settings.json under ~/Library/Application Support/BJUT-YanXiaoBei. Quit before moving the complete app and reopen it in its new location to confirm the registration. Do not disable Gatekeeper.

The pet targets macOS 13 or later. Check About This Mac and choose arm64 for Apple silicon or x64 for Intel. Check [current ChatGPT requirements](https://help.openai.com/en/articles/9275200-downloading-the-chatgpt-macos-app) separately. If no compatible desktop app is available, choose a working signed-in Codex CLI. Desktop links and app following require a compatible client. [Intel support dates](https://help.openai.com/en/articles/20001756-end-of-intel-mac-support-for-chatgpt-and-codex) apply to the host and CLI.

Open the DMG or extract the app ZIP. Open BJUT YanXiaoBei.app, select English in the installer, then install into ~/Applications or another writable local folder. The installed copy can start at login, download the verified DMG for its architecture and restart. A one-time or source run opens GitHub for manual upgrades. Use the installed app’s Uninstall action to move it to Trash. Keep settings to reuse them. Uninstall.command is for the source package.

Drag the pet to move it. Right-click to show or hide quota and tasks, change scale, hide task titles or quit. Select a task to request its original conversation in a compatible desktop client. The 5H and 7D bars show remaining quota. For a weekly-only plan the 5H row says there is no separate five-hour limit. No quota data means the service has not provided a usable figure.

Use Run diagnostics to check the data service, task signals, quota and updates. If data is missing, verify your Codex sign-in, CLI and permissions first. Retry after reconnecting. Check the network and proxy for a GitHub timeout. Review any copied report before sharing. Enable completion notifications only if you want them and allow them in system settings.
