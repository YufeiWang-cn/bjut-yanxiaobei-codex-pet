# BJUT 燕小北 · macOS 增强版

当前源码 0.3.0-rc.3。当前开发版本为 **0.3.0-rc.3**，尚未发布。下载链接指向已发布的 [rc.2](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0-rc.2)。

[下载 v0.3.0-rc.2 预发布版](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0-rc.2)，可选 DMG 或包含完整应用的 ZIP。需要 macOS 13+ 与已登录的 Codex。运行应用无需另装 Node.js。

应用使用本地临时签名，尚未做 Developer ID 签名和 Apple 公证。下载后请按完整使用指南核对 SHA256。遇到系统拦截请先核实来源，不要绕过 Gatekeeper。登录项需在本机系统设置中确认。

[应用版离线说明](START-HERE.html) · [分步安装指南](../docs/BEGINNER.md) · [完整使用指南](../docs/MACOS.md)

## 安装和首次升级

苹果菜单 → 关于本机查看芯片。Apple Silicon 选 `arm64`，Intel 选 `x64`。**已安装 rc.1 或 rc.2** 的用户可右键选择“检查更新”，确认有更高的兼容发布版本后点“立即更新”，无需卸载或清除设置。

1. 首次安装时双击 DMG 或完整解压 ZIP，将整个 **BJUT YanXiaoBei.app** 拖入 `/Applications` 或 `~/Applications`，保留原名。
2. 从 beta.4 升级或手动更新旧候选版时，先退出旧桌宠，保留原应用和设置目录。双击新 DMG 中的应用，核对位置并点“升级并启动”。若两个目录都有旧版，或应用标识、架构、版本或签名不匹配，请先核对应用并备份，避免直接拖放覆盖。
3. 从自行构建的 0.2.12 应用切换时，请先关闭旧登录项并退出桌宠，将旧应用移到上述两个目录之外备份，再按首次安装步骤操作。仅运行过源码的用户退出桌宠即可。

从安装位置启动，检查位置、面板和连接，核实登录项，再推出磁盘映像。新用户默认跟随 Codex 显示。菜单栏图标可找回桌宠。连接失败时右键选择 Codex 应用和 CLI，或运行诊断。

既有设置保存在 `~/Library/Application Support/BJUT-YanXiaoBei/`。保存时会备份上次有效的 `mac-settings.json`。若主文件和备份都无法恢复，请先退出应用并备份原件，再修复设置。

任务活动优先读取 Codex App Server 运行时状态，只跟踪 Codex。删除或归档的会话会从列表移除。数据桥异常退出后自动重连。仅有周额度的 Pro 账号在 5H 行显示“无 5H 限制”，7D 行和菜单栏显示剩余比例。“重置 ×N”只显示次数。观察到 Codex 退出后桌宠会退出。

## 更新与卸载

- 启动自动检查，也可以右键选择“检查更新”。候选版可接收更高的候选版或正式版，正式版只接收正式版。
- 已安装应用点击“立即更新”后下载对应架构的 DMG 与同名 `.dmg.sha256`，下载期间可取消。校验通过后原地替换并重启，保留设置。替换或启动失败时尝试回滚。源码运行只打开发布页。
- **已安装应用**在菜单中选择“卸载燕小北…” → “卸载并保留设置”，关闭登录项并把当前应用移入废纸篓。切回旧版后请重新核实登录项和跟随显示。另行确认清除数据时只移除已知偏好、设置备份与缓存。未知文件和 Codex 数据保留。
- **独立源码包**先退出桌宠，再双击解压根目录的 `Uninstall.command`。它只移除源码包的 Mac 核心目录和对应入口，保留其他平台、共享文档及已复制的应用。Git 仓库不可使用这个入口。若要继续使用应用，请保留共享设置。

## 源码构建

[v0.2.12 正式版](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.2.12) 的 `bjut-yanxiaobei-macos.zip` 提供源码。构建哪个版本就使用对应版本的源码。在 Mac 安装 Node.js 22.12+ 和 npm 后，在本目录依次执行以下命令。

```sh
npm ci
npm run prepare-assets
npm test
npm run dist:arm64
# Intel 将最后一条改为 npm run dist:x64
```

生成文件在 `dist`。只需要 .app 时可将最后一条换成 `npm run pack:arm64` 或 `npm run pack:x64`。源码前台调试用 `npm start`，离线演示用 `npm run demo`。装好依赖后可 `chmod +x Start.command` 再运行后台启动器。

[隐私](../docs/PRIVACY.md) · [代码许可](assets/LICENSE.md) · [常见问题与角色使用限制](../docs/FAQ.md)

安装包验证覆盖 Apple Silicon 和 Intel 两种芯片。详见[发布验收](../docs/RELEASE.md)。

维护时 runtime/assets 从 windows-companion 规范源同步，不单独修改副本。独立 Mac 包已携带所需资源。
