# BJUT 燕小北 · Codex 原生素材版

[English guide](#english)

当前源码 **0.3.3**。第一次安装请先双击本包根目录 **START-HERE.html**；它会用浏览器打开逐步说明，无需开发工具。也可查看 docs/BEGINNER.md。版本号见 VERSION.txt。

这是个人制作、由 Codex 桌宠宿主加载的 v2 素材包，不包含独立额度窗口，也不是官方出品。

## 安装

1. 完整解压。
2. 把 `codex-native/bjut-yanxiaobei` 文件夹复制到 `%USERPROFILE%\.codex\pets\`。使用自定义 `CODEX_HOME` 时放在其 `pets` 目录下。
3. 在支持自定义 v2 桌宠的客户端中打开设置 → Pets → Refresh，选择 BJUT 燕小北，并唤醒桌宠。

也可在解压目录打开 PowerShell：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Install-CodexPet.ps1
```

已有同名版本时，脚本默认拒绝覆盖；加 `-Force` 会先备份再更新。其他系统的兼容性、安装与卸载见 `docs/INSTALL.md`。

卸载前在 Codex 内切换其他宠物。Windows 运行 `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Uninstall-CodexPet.ps1 -Confirm:$false`，要清除旧备份可添加 `-RemoveBackups`；Mac 在终端运行 `sh scripts/Uninstall-CodexPet.command`。原生版只有素材，不能修改 Codex 宿主右键菜单。

需要五小时 / 每周额度、任务活动和独立窗口，请按操作系统下载 Windows 或 macOS 独立增强版；本包不需要 Node.js。

在 Mac 上手动复制到 `~/.codex/pets/`，需要支持 v2 格式的宿主。本素材包仍待 Mac 宿主实测。若需额度与任务面板，请查看 `docs/MACOS.md`。Windows EXE 与 Mac 应用已在 [0.3.3 发布页](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) 单独提供。

代码许可见 `LICENSE.md`；角色图片不适用 MIT，使用限制见 `docs/FAQ.md`。

## English

Copy the extracted codex-native/bjut-yanxiaobei folder into the pets folder under CODEX_HOME, normally `~/.codex/pets`. Refresh Pets in the compatible host and select BJUT YanXiaoBei. To remove it, switch pets first and delete only that folder. The host controls its language and menus.

For detailed instructions in this archive, open `docs/INSTALL.en.md`, `docs/FAQ.en.md` or `docs/CHANGELOG.en.md`. See the [English overview](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/blob/main/docs/README.en.md) for all downloads and previews. The MIT license covers the code. Character artwork is excluded.
