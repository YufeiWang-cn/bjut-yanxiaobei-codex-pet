# BJUT 燕小北 · Windows 独立增强版

[English guide](#english)

当前源码 **0.3.3**。第一次安装请先双击本包根目录 **START-HERE.html**；它会用浏览器打开逐步说明，无需开发工具。也可查看 docs/BEGINNER.md。版本号见 VERSION.txt。

本包为 Windows 脚本版。`Update.vbs` 只更新脚本版。想改用 EXE，请先从 [0.3.3 正式版](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) 下载安装包或便携包。右键关闭桌宠，保留旧目录和设置，运行 Setup 或将便携版 ZIP 解压到新目录。从 rc.3 起，试用其他 EXE 会保留原来有效的跟随入口。从 0.3.1 起，卸载安装版时默认保留个人设置，关闭该安装版的跟随，不会自动切回脚本版。已切换到其他副本的跟随入口保持不变。要改回脚本版，请手动启动 `windows-companion/Start.vbs` 并按需开启跟随。

一个带额度气泡和任务活动面板的独立桌宠。无需安装原生素材版；需要 Windows、已登录的 Codex 桌面客户端和 Node.js。

当前版本 0.3.3 优先使用 Codex App Server 的运行时状态，覆盖顶层 `cli`、`vscode`、`exec` 与 `appServer` 任务，兼容全新用户目录、MSIX 安装、不同会话字段与 App Server 返回的数据路径。数据桥支持自动重连、来源诊断和原子状态缓存。会话查询超时时，任务区会提示重试，额度栏保留最近的结果。会话索引增量读取，动画帧预加载并避免无变化重绘。任务活动只跟踪 Codex，普通 ChatGPT 聊天不读取、不展示；任务行保留 `Codex` 来源标识。更新可从右键“检查更新”点击“立即更新”，也可双击根目录 `Update.vbs`；卸载只通过根目录 `Uninstall.vbs` 进入，可选择保留或清除设置。Codex 退出后桌宠会在约 1 秒内自动关闭。详见 docs/INSTALL.md。

从 0.2.11 开始，点击“立即更新”后，桌宠会先在后台下载新版，校验通过才退出。下载失败或安装包不完整时，当前版本继续运行。

桌宠会清理已删除或归档的会话，右键“运行诊断”可检查任务和额度来源。检查更新时先查询最新正式版，2.5 秒没有结果就提前尝试备用查询。发起更新时，下载会自动重试，安装后会等待新版桌宠启动确认。若提示未确认启动，请保留备份，打开 Codex 后再双击 `windows-companion/Start.vbs`。

仍在使用 Windows 0.2.6 / 0.2.7 时，请在旧版弹窗点“暂时忽略”，不要点“立即更新”。从 [v0.3.3 发布页](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) 下载文件名含 `repair` 的修复包。将它解压到旧安装目录之外，保留内层 ZIP，双击 `Repair.cmd`，选择包含 `VERSION.txt`、`Update.vbs` 和 `Uninstall.vbs` 的旧目录。若已解压本 Windows 包到新目录，也可关闭旧版跟随并退出旧桌宠，再启动本包。详见 docs/FAQ.md。

## 快速开始

右键角色，选择“语言 / Language” → “简体中文”或“English”。默认使用简体中文。切换立即生效并记住选择，保留位置、面板和当前任务。会话标题、只有一种语言的发布原文和系统返回的消息会保留原文。

确认 Pro 账号只有周额度时，5H 行显示“∞ 无 5H 限制”，剩余周额度和重置时间请看 7D。原目录更新成功后桌宠会自动重启。

1. 安装 Node.js 22 或更新版本并启用 PATH。
2. 完整解压本包；保留 `windows-companion` 内所有文件。
3. 双击 `windows-companion/Start.vbs`。默认入口不会留下终端窗口。
4. 首次启动后默认开启跟随 Codex 启动；Codex 退出后桌宠自动关闭。右键可关闭或重新开启跟随，也能隐藏面板、检查更新或打开“使用说明”；卸载请双击根目录工具。

启动错误可用 `Start-Debug.cmd` 查看。它是调试入口，会故意保留终端。默认启动器使用 Windows PowerShell 5.1；PowerShell 7 手动入口、禁用 VBScript 的设备、更新及卸载见 `docs/INSTALL.md`。

双击燕小北恢复已有 Codex 窗口；点击具体活动跳到对应任务。“重置 ×N”只是次数显示，不会消耗重置。数据由本机 app-server 和日志提供，客户端更新可能影响兼容性，数据以官方客户端为准。

[查看中文宣传图](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/blob/main/docs/images/desktop-banner-zh.png) · 离线打开 `docs/images/desktop-banner-zh.png`。任务和额度为示例数据。

新安装首次启动会注册当前用户的 Windows 跟随观察器；右键可关闭或重新开启，手动关闭后不会被下次启动重置。移动目录或卸载前先关闭该选项。

完整使用说明见 `docs/INSTALL.md`，排错见 `docs/FAQ.md`，隐私见 `docs/PRIVACY.md`。本包不含开发测试和原生图集；开发请使用完整源码仓库。

个人制作，非官方产品。代码许可见 `LICENSE.md`；角色图片不适用 MIT，使用限制见 `docs/FAQ.md`。

## English

Right-click the pet → 语言 / Language → English. Your selection is saved. To switch back, choose 简体中文. Open Codex, install Node.js 22 or later, extract everything and start windows-companion/Start.vbs. Use Update.vbs for script updates or Uninstall.vbs to remove this copy. Keep settings when switching to the Windows EXE. See START-HERE.html for diagnostics, safe upgrades from 0.2.6 or 0.2.7 and removal.

[View the English preview](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/blob/main/docs/images/desktop-banner-en.png) or open `docs/images/desktop-banner-en.png` offline. Tasks and quota use sample data.

For detailed instructions in this archive, open `docs/INSTALL.en.md`, `docs/FAQ.en.md` or `docs/CHANGELOG.en.md`. See the [English overview](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/blob/main/docs/README.en.md) for all downloads and previews. The MIT license covers the code. Character artwork is excluded.
