# BJUT 燕小北 · macOS 增强版源码包

当前源码 **0.3.1**。本包供自行构建使用。Mac 版本见 `macos-companion/package.json`，根目录 `VERSION.txt` 记录共享脚本版本 0.3.1。双击根目录 **START-HERE.html** 阅读分步指南，Mac 应用版说明见 `macos-companion/START-HERE.html`。

本分支的 0.3.1 尚未发布。下载链接指向 0.3.0 正式版。

**直接使用应用**时可在 [v0.3.0 正式版发布页](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0) 下载对应芯片的 DMG 或完整应用 ZIP。Apple Silicon 选 `arm64`，Intel 选 `x64`，对照 `SHA256SUMS.txt` 校验后安装。无架构后缀的 `bjut-yanxiaobei-macos.zip` 是本源码包。

已安装 beta.4、rc.1、rc.2 或 rc.3 的用户可右键选择“检查更新”，核对目标为 0.3.0 后点“立即更新”。没有提供应用内更新时，退出旧桌宠，保留原应用与设置，打开新 DMG 或完整解压的应用 ZIP 中的 `BJUT YanXiaoBei.app`，核对版本和安装位置后选“升级并启动”。

个人制作，非官方产品。要求 macOS 13+ 和已登录的 Codex。默认使用本地临时签名，Developer ID 签名、Apple 公证、登录项实机验收待完成。遇到系统拦截时先核验来源，不要绕过 Gatekeeper。

## 从源码构建

1. 安装 Node.js 22.12+，完整解压。打开终端，进入 `macos-companion`。
2. 依次运行 `npm ci`、`npm run prepare-assets`、`npm test`。
3. 在苹果菜单 → 关于本机查看芯片。Apple Silicon 运行 `npm run dist:arm64`，Intel 运行 `npm run dist:x64`。仅需 .app 时可改用 `npm run pack:arm64` 或 `npm run pack:x64`。
4. 从 `dist` 打开 DMG，双击完整的 **BJUT YanXiaoBei.app**，选择“安装并启动”安装到 `~/Applications`，或点“选择文件夹…”指定本机可写目录。若存在两份应用或同名应用不匹配，先备份并核对，避免直接覆盖。启动后核实面板、连接设置和登录项，再推出映像。以后更换位置请先退出，移动整个应用，再从新位置打开。跨卷迁移请按 `docs/MACOS.md` 核对位置。
5. 连接失败可右键选择 Codex 应用和 CLI，或运行诊断。不要上传登录文件。

从自行构建的 0.2.12 旧应用切换到新版时，请先关闭旧登录项并退出桌宠，将原应用移到上述两个目录之外备份，再按首次安装步骤操作。保留数据目录以沿用原设置。

任务活动只跟踪 Codex，删除或归档的会话会从列表中移除。仅有周额度的 Pro 账号在 5H 行显示“∞ 无 5H 限制”，7D 行和菜单栏显示剩余周额度。新安装默认跟随 Codex 显示，打包应用首次运行会尝试设置登录项。观察到 Codex 退出后桌宠会退出。

## 更新和卸载

启动时自动检查更新，右键“检查更新”也可主动查询。正式版只接收更高的正式版。已安装的新版应用可通过“立即更新”下载匹配架构的 DMG 和同名 `.dmg.sha256`，下载期间可取消。校验通过后原地替换并重启，保留设置。替换或启动失败时尝试回滚。源码运行和“仅本次运行”只打开发布页。切换到已安装应用时，先退出桌宠，保留设置目录再安装。

- 卸载应用请从菜单选择“卸载燕小北…” → “卸载并保留设置”。确认后关闭登录项，将当前安装的应用移入废纸篓。切回旧版后需核对登录项和跟随显示。另行确认清除时仅移除已知偏好、设置备份与缓存，保留未知文件及 Codex 数据。
- 卸载源码包先退出桌宠，再双击根目录的 `Uninstall.command`。它只处理 Mac 源码包及对应入口，保留其他平台、共享文档和已安装应用。Git 仓库不支持此入口。继续使用应用时请保留共享设置。

安装依赖后，前台运行用 `npm start`，后台运行用 `Start.command`。纯演示用 `npm run demo`，不连接账号。

签名限制、首次连接、右键操作、登录项、更新和卸载见 docs/MACOS.md；隐私见 docs/PRIVACY.md。重置次数只显示，不兑换。代码许可见 LICENSE.md；角色图片不适用 MIT，使用限制见 docs/FAQ.md。
