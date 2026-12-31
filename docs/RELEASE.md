# 发布验收

正式版更新说明请将这一条放在所有变更之前，保留开头的“修复”二字。旧版会筛选变更摘要。

- 修复旧版更新提醒。Windows 0.2.6、0.2.7 请点“暂时忽略”，不要点“立即更新”。请从发布页下载修复包并运行 Repair.cmd。

## 兼容旧版

面向 0.3.2 的修复包名为 `bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.3.2.zip`。下载后完整解压到旧桌宠目录外，保留内层 ZIP。退出旧桌宠，运行 `Repair.cmd`，选择包含 `VERSION.txt`、`Update.vbs` 和 `Uninstall.vbs` 的旧目录。该名称只适用于目标 0.3.2。

0.2.8 至 0.2.12、0.3.0 和 0.3.1 的 Windows 脚本包通过原菜单更新后仍运行脚本版。切换 EXE 时退出旧桌宠，手动运行 Setup，核对迁移和跟随选项。从 0.3.1 起，卸载只移除登记的安装版及其快捷方式。默认保留个人设置，关闭安装版跟随，不自动启动旧版。要切回旧版，请手动打开原程序并按需开启跟随。旧 Mac 的源码下载和完整应用分别提供。自行构建过的用户先关闭登录项并备份旧应用与设置，按 [Mac 指南](MACOS.md) 操作。

## 核对源码和演练版本

Windows EXE、Mac 应用和兼容脚本均为 `0.3.2`。在项目根目录执行以下只读检查。开发期间，下载链接指向上一正式版。发布时核对 CHANGELOG.md 的首个版本条目，确认已移除“开发中”，下载链接和离线指南均指向本次正式版。

```sh
node scripts/Set-ReleaseVersion.cjs 0.3.2
node scripts/Audit-Source.cjs
node --test tests/test-release-version.cjs tests/test-source-audit.cjs tests/test-release-assets.cjs
```

需要演练发布时，在不含 `.git` 的独立源码副本中执行以下命令。第一条把开发说明和下载链接切换到正式版本。若已完成切换，命令会再次检查版本。历史记录和旧版测试样本仍指向原版本。第二条用于在另一个正式版副本中模拟下一补丁升级，生成的测试版本不得发布。

```sh
node scripts/Set-ReleaseVersion.cjs 0.3.2 --release
node scripts/Set-ReleaseVersion.cjs 0.3.3 --next-patch # 只在正式版副本中执行
```

正式打包前核对 EXE、Mac 应用、兼容脚本、离线修复工具、共享资源清单及离线指南。版本工具只更新隔离副本，不创建标签、不修改 CI 配置、不发布附件。变更发布版本时请另行核对工作流、基线哈希和验收命令。禁止将纯数字测试标签上传 GitHub。旧客户端读取发布订阅时无法判断纯数字标签是否为预发布。仅在发布说明和所有附件就绪后才可对外发布。

## 构建和迁移

- Windows 工作流读取 VERSION.txt，检查分支、构建 x64 安装包和便携包，核对 0.3.1 原始安装包及便携包的 SHA-256。验证原地更新、回滚、设置、卸载与兼容脚本升级。开发分支只上传 Actions 测试产物，不创建标签或发布。

- Windows 在源码根目录使用 Node.js 22.12 以上和 .NET 10 SDK。用默认脚本宿主运行 `powershell.exe -NoProfile -STA -File scripts/Test.ps1`。用 PowerShell 7.4 以上另跑 `tests/test-pet-window-restore.ps1`、`tests/test-exe-parity.ps1`、`tests/Test-FollowRestore.ps1`、`tests/test-windows-signing.ps1`。用 `scripts/Build-WindowsExe.ps1` 生成安装包、便携包和独立校验清单。正式版另在空目录用 `scripts/Package.ps1 -OutputDirectory <legacy>` 打包兼容文件。两种构建必须分目录保存。
- `tests/Test-ExeMigration.ps1` 分别传入 beta.3、rc.1、rc.2、rc.3 和 0.3.0、0.3.1 原版 `-PreviousSetup` 及新 `-Setup`。测试 rc.2、rc.3、0.3.0 和 0.3.1 时另传 `-PreviousPortable` 指向同版本原始便携 ZIP，仅 rc.2、rc.3、0.3.0 用 `-LegacyWindowsZip` 指向原版 0.2.12 脚本包，验证升级回滚、设置和跟随入口，另测自选目录、移动、更新和卸载。确认卸载不会恢复或启动旧版，已主动切换到其他副本的跟随入口和进程保持不变。`tests/Test-ExeHandoff.ps1 -Baseline <解压后的程序目录>` 验证跨进程更新，候选版加 `-ToStable` 验证转正式版，正式版默认模拟下一补丁版。
- Windows 如需签名，给 EXE 构建脚本同时传入 `-SignTool`（Windows SDK 中 signtool.exe 的绝对路径）、`-SignThumbprint`（当前用户代码签名证书指纹）、`-TimestampUrl`（HTTPS RFC 3161 服务）。签名后复验主程序、卸载器、安装器与时间戳，再生成最终校验清单。默认未签名。
- macOS 工作流在 develop/v*、release/v* 和 main 推送后，分别在 Apple Silicon 和 Intel 上重新构建 0.3.2。每种架构验证 beta.4 迁移、已发布 rc.1 至 rc.3、0.3.0 和 0.3.1 升级、自选目录及移动后升级、隔离的 0.3.3 模拟更新。每组保存 DMG、应用 ZIP 和两个 `.sha256`。检查 ZIP 启动、DMG 挂载、旧版迁移、更新回滚与卸载。常规 CI 使用临时签名。需要 Developer ID 与公证的发布须另行配置 `YXB_MAC_IDENTITY`、`YXB_MAC_NOTARIZE` 和相应凭据，重新构建、检查公证和首次打开。

## 汇总同一提交的附件

每个输入目录只使用同一提交、对应版本和架构的输出。输出目录须为新目录。候选版使用对应完整版本号，省略 `--legacy`。

```powershell
node scripts/Assemble-Release.cjs --version 0.3.2 --windows win --arm64 arm64 --x64 x64 --legacy legacy --out staged
node scripts/Assemble-Release.cjs --version 0.3.2 --verify staged
pwsh -NoProfile -File scripts/Audit-Release.ps1 -ReleaseDirectory staged -NodeExecutable node
powershell.exe -NoProfile -STA -File tests/test-legacy-repair.ps1 -ReleaseDirectory staged -LegacyDirectory originals
pwsh -NoProfile -STA -File tests/Test-LegacyUpgrade.ps1 -ReleaseDirectory staged -LegacyDirectory originals -NodeExecutable node
```

`originals` 放置经核对的原版 `windows-0.2.6.zip`、`windows-0.2.7.zip`、`windows-0.2.12.zip`、`windows-0.3.0.zip` 和 `windows-0.3.1.zip`。旧版测试使用隔离目录和本地附件，另需在发布后核验真实联网提示及重启。

| 附件 | 候选版 | 正式版 |
| --- | ---: | ---: |
| Windows x64 安装包、便携 ZIP | 2 | 2 |
| Mac 双架构 DMG、应用 ZIP | 4 | 4 |
| 两个 DMG 的独立校验文件 | 2 | 2 |
| 固定名称的 Windows、Mac、原生素材、仓库源码及旧版修复 ZIP | 0 | 5 |
| 汇总 SHA256SUMS.txt | 1 | 1 |
| 合计 | 9 | 14 |

正式上线前检查附件名与哈希，在干净用户环境下复核下载后首次打开、登录跟随、位置和面板、额度与任务活动。演练过程只生成本地文件和 Actions 构建产物，不创建版本标签或 Release。
