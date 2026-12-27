# BJUT 燕小北 · macOS 增强版

当前源码 0.3.0-beta.4。个人制作的开发预览，尚未发布。需要 macOS 13+ 与已登录的 Codex。默认使用本地临时签名，Developer ID 签名、Apple 公证和 Mac 实机验收待完成。遇到系统拦截请先核实来源，不要绕过 Gatekeeper。

[应用版离线说明](START-HERE.html) · [分步安装指南](../docs/BEGINNER.md) · [完整使用指南](../docs/MACOS.md)

## 安装和首次升级

苹果菜单 → 关于本机查看芯片。Apple Silicon 选 `arm64`，Intel 选 `x64`。首次从旧版升级需手动安装，先关闭旧登录项、退出桌宠并备份旧应用，保留原来的设置目录。

1. 双击 `bjut-yanxiaobei-macos-0.3.0-beta.4-<arch>.dmg`，将完整的 **BJUT YanXiaoBei.app** 拖入 `/Applications` 或 `~/Applications`。
2. 推出磁盘映像，从安装目录双击启动。若直接在磁盘映像等临时位置运行，可按提示复制到个人应用程序目录，已有同名应用时不会覆盖。
3. 新安装默认跟随 Codex 显示，首次运行打包应用会尝试启用登录项。菜单栏图标可找回桌宠。连接失败时右键选择 Codex 应用和 CLI，或运行诊断。

任务活动优先读取 Codex App Server 运行时状态，只跟踪 Codex。删除或归档的会话会从列表移除。数据桥异常退出后自动重连。仅有周额度的 Pro 账号在 5H 行显示“无 5H 限制”，7D 行和菜单栏显示剩余比例。“重置 ×N”只显示次数。观察到 Codex 退出后桌宠会退出。

## 更新与卸载

- 启动自动检查，也可以右键 → “检查更新”。测试版可接收更新的测试版和正式版，正式版只接收正式版。
- 已安装应用点击“立即更新”后下载对应架构的 DMG 与同名 `.dmg.sha256`，下载期间可取消。校验通过后原地替换并重启，保留设置。替换或启动失败时尝试回滚。源码运行只打开发布页。
- **已安装应用**在菜单中选择“卸载燕小北…”，关闭登录项并把当前应用移入废纸篓。默认保留设置，再确认清除数据时只移除已知偏好与缓存。未知文件和 Codex 数据保留。
- **独立源码包**先退出桌宠，再双击解压根目录的 `Uninstall.command`。它只移除源码包的 Mac 核心目录和对应入口，保留其他平台、共享文档及已复制的应用。Git 仓库不可使用这个入口。若要继续使用应用，请保留共享设置。

## 源码构建

已发布的 0.2.12 仍为源码包。在 Mac 安装 Node.js 22.12+ 和 npm 后，在本目录依次执行以下命令。

```sh
npm ci
npm run prepare-assets
npm test
npm run dist:arm64
# Intel 将最后一条改为 npm run dist:x64
```

生成文件在 `dist`。只需要 .app 时可将最后一条换成 `npm run pack:arm64` 或 `npm run pack:x64`。源码前台调试用 `npm start`，离线演示用 `npm run demo`。装好依赖后可 `chmod +x Start.command` 再运行后台启动器。

[隐私](../docs/PRIVACY.md) · [代码许可](assets/LICENSE.md) · [常见问题与角色使用限制](../docs/FAQ.md)

维护时 runtime/assets 从 windows-companion 规范源同步，不单独修改副本。独立 Mac 包已携带所需资源。
