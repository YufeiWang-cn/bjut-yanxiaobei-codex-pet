# BJUT 燕小北 · macOS 增强版源码包

当前源码 **0.2.12**。第一次安装请先双击本包根目录 **START-HERE.html**；它会用浏览器打开逐步说明，无需开发工具。也可查看 docs/BEGINNER.md。版本号见 VERSION.txt。

想直接安装 Mac 应用，可在 [v0.3.0-rc.2 预发布页](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0-rc.2) 选择 Apple Silicon 或 Intel 的 DMG 或应用 ZIP，按 [Mac 指南](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/blob/main/docs/MACOS.md) 校验和安装。已安装 rc.1 可右键选择“检查更新”。正式版不会自动改用候选版。以下说明适用于 0.2.12 源码包。

0.2.12，个人制作，非官方产品。优先读取 Codex App Server 运行时状态并增强新环境路径兼容，覆盖顶层 `cli`、`vscode`、`exec` 与 `appServer` 任务；数据桥支持自动重连和来源诊断，会话索引增量读取，动画帧预加载并避免无变化重绘。任务活动只跟踪 Codex，普通 ChatGPT 聊天不读取、不展示，折叠任务面板保留 `Codex` 来源标识；短暂自动审批保持进行中，明确排除子任务。无论是否开启跟随显示，观察到 Codex 退出后桌宠都会退出。

删除或归档的会话会从任务活动中移除。右键菜单可打开离线“使用说明”、运行诊断和主动检查更新；启动也会检查 GitHub Release，失败时会静默重试一次。新安装默认跟随 Codex 显示，首次运行打包 .app 时尝试设置登录项；源码包不能直接登录自启，未签名 .app 是否成功仍需系统验证。更新查询跟随系统代理，只打开发布页，不自动覆盖源码。为避免误触，卸载不放入桌宠菜单；请双击发布包根目录的 `Uninstall.command`，可选择保留或清除数据。

要求 macOS 13+；本包是源码，不是签名/公证的 DMG 或现成 .app。代码与跨平台界面已测试，Mac 实机待验收。

桌宠按实际时长显示额度。确认 Pro 账号只有周额度时，5H 行显示“∞ 无 5H 限制”，7D 行和菜单栏显示剩余周额度。已安装的 .app 需要重新构建。

卸载前先退出桌宠；仅将 Mac 核心目录移入废纸篓，不移动整个解压根目录，保留其他平台、共享文档和个人文件。全部清除的数据也可从废纸篓恢复；已复制到“应用程序”目录的 .app 请另行移除。Git 源码仓库不可使用发布包卸载入口。

1. 安装 Node.js 22.12+，完整解压。
2. 终端进入 macos-companion，依次运行 npm ci、npm run prepare-assets、npm test。
3. Apple Silicon 运行 npm run pack:arm64，Intel 运行 npm run pack:x64。
4. 将 dist 中的完整 BJUT YanXiaoBei.app 复制到应用程序目录，之后双击，无需常驻终端。
5. 连接失败可从右键选择 Codex 应用和 CLI；不要上传登录文件。

源码试用可 npm start（前台终端）或装好依赖后运行 Start.command（后台）；纯演示 npm run demo 不连接账号。

签名限制、首次连接、右键操作、登录项、更新和卸载见 docs/MACOS.md；隐私见 docs/PRIVACY.md。重置次数只显示，不兑换。代码许可见 LICENSE.md；角色图片不适用 MIT，使用限制见 docs/FAQ.md。
