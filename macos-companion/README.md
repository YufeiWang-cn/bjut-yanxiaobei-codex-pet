# BJUT 燕小北 · macOS 增强版

当前源码 0.2.12。想直接安装 Mac 应用，可在 [v0.3.0-rc.2 预发布页](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0-rc.2) 选择 Apple Silicon 或 Intel 的 DMG 或应用 ZIP，按 [Mac 指南](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/blob/main/docs/MACOS.md) 校验和安装。已安装 rc.1 可右键选择“检查更新”。正式版不会自动改用候选版。以下说明适用于 0.2.12 源码包。

零基础用户先看 [分步安装指南](../docs/BEGINNER.md)，或双击包根目录 START-HERE.html。任务活动优先读取 Codex App Server 运行时状态，只检测本机 Codex；普通 ChatGPT 聊天不读取、不展示。数据桥异常退出后自动重连，会话索引增量读取，动画帧预加载并避免无变化重绘。旧 .app 需重新构建才能更新。新安装默认跟随 Codex 显示；无论该开关是否开启，观察到 Codex 退出后桌宠都会退出。打包 .app 首次运行尝试登录启动。删除或归档的会话会从任务活动中移除。右键可打开“使用说明”、运行诊断和检查更新；卸载使用发布包根目录的 `Uninstall.command`。

0.2.10 为仅有周额度的 Pro 账号增加“无 5H 限制”提示。请在 7D 行查看剩余比例和重置时间，也可在菜单栏查看剩余比例。

个人制作，非官方产品。独立桌宠、额度、重置次数、折叠任务和状态动作。

卸载前先退出桌宠；入口只移动 Mac 核心目录，不移动整个解压根目录，保留其他平台与共享文件。清除数据也移入废纸篓；已复制到“应用程序”目录的 .app 请另行移除。源码 Git 仓库拒绝卸载。

要求 macOS 13+；当前为实验性源码版，跨平台逻辑与界面已测试，Mac 实机与签名/公证待验收。

在本目录执行：

```sh
npm ci
npm run prepare-assets
npm test
npm run pack:arm64
# Intel 改为 npm run pack:x64
```

把 dist 中的完整 BJUT YanXiaoBei.app 复制到应用程序目录，之后双击，不需常驻终端。未签名分发限制请先阅读指南。

源码前台运行 `npm start`；离线演示 `npm run demo`；装好依赖后可 `chmod +x Start.command` 再运行启动器、关闭终端。

连接失败从右键选择 Codex 应用和 CLI。“重置 ×N”只是显示，不兑换。

[完整使用指南](../docs/MACOS.md) · [隐私](../docs/PRIVACY.md) · [代码许可](assets/LICENSE.md) · [常见问题与角色使用限制](../docs/FAQ.md)

维护时 runtime/assets 从 windows-companion 规范源同步，不单独修改副本。独立 Mac 包已携带所需资源。
