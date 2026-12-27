# BJUT 燕小北 · macOS 增强版源码包

当前源码 **0.3.0-rc.3**。本包供自行构建使用。Mac 版本见 `macos-companion/package.json`，根目录 `VERSION.txt` 记录共享脚本版本 0.2.12。双击根目录 **START-HERE.html** 阅读分步指南，Mac 应用版说明见 `macos-companion/START-HERE.html`。

**直接使用应用**时请先核对版本。当前开发版本为 **0.3.0-rc.3**，尚未发布。下载链接指向已发布的 [rc.2](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0-rc.2)。 可在 [v0.3.0-rc.2 预发布页](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0-rc.2) 下载对应芯片的 DMG 或完整应用 ZIP，对照 `SHA256SUMS.txt` 校验后安装。ZIP 需要完整解压。已安装 rc.1 或 rc.2，可在兼容版本发布后右键选“检查更新” → “立即更新”。[v0.2.12 正式版](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.2.12) 的 Mac ZIP 提供源码，正式版不会自动切换到候选版。

个人制作，非官方产品。要求 macOS 13+ 和已登录的 Codex。默认使用本地临时签名，Developer ID 签名、Apple 公证、登录项实机验收待完成。遇到系统拦截时先核验来源，不要绕过 Gatekeeper。

1. 安装 Node.js 22.12+，完整解压。打开终端，进入 `macos-companion`。
2. 依次运行 `npm ci`、`npm run prepare-assets`、`npm test`。
3. 在苹果菜单 → 关于本机查看芯片。Apple Silicon 运行 `npm run dist:arm64`，Intel 运行 `npm run dist:x64`。仅需 .app 时可改用 `npm run pack:arm64` 或 `npm run pack:x64`。
4. 首次安装时从 `dist` 打开 DMG，将完整的 **BJUT YanXiaoBei.app** 拖入 `/Applications` 或 `~/Applications`。若已有 beta.4，旧版无法自动发现候选版，请先退出桌宠，再双击新 DMG 里的应用，核对目标后选择“升级并启动”。若存在两份应用或同名应用不匹配，先备份并核对，避免直接覆盖。启动后核实面板和连接设置，再推出映像。
5. 连接失败可右键选择 Codex 应用和 CLI，或运行诊断。不要上传登录文件。

从自行构建的 0.2.12 旧应用切换到新版时，请先关闭旧登录项并退出桌宠，将原应用移到上述两个目录之外备份，再按首次安装步骤操作。保留数据目录以沿用原设置。

任务活动只跟踪 Codex，删除或归档的会话会从列表中移除。仅有周额度的 Pro 账号在 5H 行显示“∞ 无 5H 限制”，7D 行和菜单栏显示剩余周额度。新安装默认跟随 Codex 显示，打包应用首次运行会尝试设置登录项。观察到 Codex 退出后桌宠会退出。

启动时自动检查更新，右键“检查更新”也可主动查询。候选版可接收更高的候选版和正式版，正式版只接收正式版。已安装的新版应用可通过“立即更新”下载匹配架构的 DMG 和同名 `.dmg.sha256`，下载期间可取消。校验通过后原地替换并重启，保留设置。替换或启动失败时尝试回滚。源码运行只打开发布页。

- 卸载应用请从菜单选择“卸载燕小北…” → “卸载并保留设置”。确认后关闭登录项，将当前安装的应用移入废纸篓。切回旧版后需核对登录项和跟随显示。另行确认清除时仅移除已知偏好、设置备份与缓存，保留未知文件及 Codex 数据。
- 卸载源码包先退出桌宠，再双击根目录的 `Uninstall.command`。它只处理 Mac 源码包及对应入口，保留其他平台、共享文档和已安装应用。Git 仓库不支持此入口。继续使用应用时请保留共享设置。

安装依赖后，前台运行用 `npm start`，后台运行用 `Start.command`。纯演示用 `npm run demo`，不连接账号。

签名限制、首次连接、右键操作、登录项、更新和卸载见 docs/MACOS.md；隐私见 docs/PRIVACY.md。重置次数只显示，不兑换。代码许可见 LICENSE.md；角色图片不适用 MIT，使用限制见 docs/FAQ.md。
