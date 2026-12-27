# BJUT 燕小北 · macOS 增强版源码包

当前源码 **0.3.0-beta.4**。本包提供 Mac 源码，开发预览尚未发布。Mac 版本见 `macos-companion/package.json`，根目录 `VERSION.txt` 记录共享脚本版本 0.2.12。双击根目录 **START-HERE.html** 阅读分步指南，Mac 应用版说明见 `macos-companion/START-HERE.html`。

个人制作，非官方产品。要求 macOS 13+ 和已登录的 Codex。默认使用本地临时签名，Developer ID 签名、Apple 公证、Mac 实机验收待完成。遇到系统拦截时先核验来源，不要绕过 Gatekeeper。

1. 安装 Node.js 22.12+，完整解压。打开终端，进入 `macos-companion`。
2. 依次运行 `npm ci`、`npm run prepare-assets`、`npm test`。
3. 在苹果菜单 → 关于本机查看芯片。Apple Silicon 运行 `npm run dist:arm64`，Intel 运行 `npm run dist:x64`。仅需 .app 时可改用 `npm run pack:arm64` 或 `npm run pack:x64`。
4. 首次从旧版升级需手动安装。先关闭旧登录项并退出桌宠，备份旧应用，保留个人设置。在 `dist` 中双击对应架构的 DMG，将整个 **BJUT YanXiaoBei.app** 拖入 `/Applications` 或 `~/Applications`。推出磁盘映像后从安装目录启动。直接运行映像中的应用时，可按提示复制到个人目录，已有同名应用时不会覆盖。
5. 连接失败可右键选择 Codex 应用和 CLI，或运行诊断。不要上传登录文件。

任务活动只跟踪 Codex，删除或归档的会话会从列表中移除。仅有周额度的 Pro 账号在 5H 行显示“∞ 无 5H 限制”，7D 行和菜单栏显示剩余周额度。新安装默认跟随 Codex 显示，打包应用首次运行会尝试设置登录项。观察到 Codex 退出后桌宠会退出。

启动自动检查更新，右键“检查更新”也可主动查询。测试版可接收更高的测试版和正式版，正式版只接收正式版。已安装的 beta.4 点击“立即更新”后会下载匹配架构的 DMG 和同名 `.dmg.sha256`，下载期间可取消。校验通过后原地替换并重启，保留设置。替换或启动失败时尝试回滚。源码运行只打开发布页。

- 卸载应用请从菜单选择“卸载燕小北…”。确认后关闭登录项，将当前安装的应用移入废纸篓。默认保留个人设置，另行确认清除时仅移除已知偏好与缓存，保留未知文件及 Codex 数据。
- 卸载源码包先退出桌宠，再双击根目录的 `Uninstall.command`。它只处理 Mac 源码包及对应入口，保留其他平台、共享文档和已安装应用。Git 仓库不支持此入口。继续使用应用时请保留共享设置。

源码试用可 npm start（前台终端）或装好依赖后运行 Start.command（后台）；纯演示 npm run demo 不连接账号。

签名限制、首次连接、右键操作、登录项、更新和卸载见 docs/MACOS.md；隐私见 docs/PRIVACY.md。重置次数只显示，不兑换。代码许可见 LICENSE.md；角色图片不适用 MIT，使用限制见 docs/FAQ.md。
