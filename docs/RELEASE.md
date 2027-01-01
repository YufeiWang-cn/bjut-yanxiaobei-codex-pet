# 发布验收

**简体中文** · [English](RELEASE.en.md)

[下载最新正式版](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/latest) · [Windows 构建和验证](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/blob/main/windows-exe/README.md#构建和验证)

> 如果你下载的是 v0.3.3 的原生素材包、Windows 脚本包或 Mac 源码包，包内旧版指南链接可能打不开。请使用上面的在线构建说明。

正式版更新说明请将这一条放在所有变更之前，保留开头的“修复”二字。旧版会筛选变更摘要。后续条目建议以“修复”“新增”“优化”等动词开头。0.3.3 起，Windows 和 Mac 的弹窗优先展示这类条目，去重后最多列出五条，每条最多 90 个字符。

- 修复旧版更新提醒。Windows 0.2.6、0.2.7 请点“暂时忽略”，不要点“立即更新”。请从发布页下载修复包并运行 Repair.cmd。

中英双语发布时，在上述中文首条及正文后另起 `## English Release Notes`。也可使用 `## English` 或 `## EN`。英文段的第一条同步写明 0.2.6 / 0.2.7 的修复方法，后续变更优先以 `Fix`、`Improve` 等动词起句。英文摘要读取该标题到下一个同级或更高层级标题之间的内容。缺少英文段时保留作者原文。发布演练应同时核对 GitHub API 和 Atom 中的首条提醒。

## 兼容旧版

本次构建请核对 `bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.3.3.zip`，检查内层 ZIP 与同一批 Windows 脚本包的校验值一致。测试时将修复包完整解压到旧桌宠目录外，保留内层 ZIP。退出旧桌宠，运行 `Repair.cmd`，选择包含 `VERSION.txt`、`Update.vbs` 和 `Uninstall.vbs` 的旧目录。

0.2.8 至 0.2.12、0.3.0、0.3.1 和 0.3.2 的 Windows 脚本包通过原菜单更新后仍运行脚本版。切换 EXE 时退出旧桌宠，手动运行 Setup，核对迁移和跟随选项。从 0.3.1 起，卸载只移除登记的安装版及其快捷方式。默认保留个人设置，关闭安装版跟随，不自动启动旧版。要切回旧版，请手动打开原程序并按需开启跟随。旧 Mac 的源码下载和完整应用分别提供。自行构建过的用户先关闭登录项并备份旧应用与设置，按 [Mac 指南](MACOS.md) 操作。

## 核对源码和演练版本

Windows EXE、Mac 应用、Linux 桌面包和兼容脚本均为 `0.3.3`。改动 `shared/bridge/` 时，在项目根目录先运行 `node scripts/Sync-Bridge.cjs`，再运行 `node macos-companion/scripts/prepare-assets.cjs`。修改入门指南后运行 `node scripts/Render-StartHere.cjs` 重新生成离线指南。随后执行以下只读检查。开发期间，下载链接指向上一正式版。发布时核对 CHANGELOG.md 的首个版本条目，确认已移除“开发中”，下载链接和离线指南均指向本次正式版。

```sh
node scripts/Set-ReleaseVersion.cjs 0.3.3
node scripts/Audit-Source.cjs
node --test tests/test-release-version.cjs tests/test-source-audit.cjs tests/test-release-assets.cjs
```

需要演练发布时，在不含 `.git` 的独立源码副本中执行以下命令。第一条把开发说明和下载链接切换到正式版本。若已完成切换，命令会再次检查版本。历史记录和旧版测试样本仍指向原版本。第二条用于在另一个正式版副本中模拟下一补丁升级，生成的测试版本不得发布。

```sh
node scripts/Set-ReleaseVersion.cjs 0.3.3 --release
node scripts/Set-ReleaseVersion.cjs 0.3.4 --next-patch # 只在正式版副本中执行
```

正式打包前核对 EXE、Mac 应用、兼容脚本、离线修复工具、共享资源清单及离线指南。版本工具只更新隔离副本，不创建标签、不修改 CI 配置、不发布附件。变更发布版本时请另行核对工作流、基线哈希和验收命令。禁止将纯数字测试标签上传 GitHub。旧客户端读取发布订阅时无法判断纯数字标签是否为预发布。仅在发布说明和所有附件就绪后才可对外发布。

## 构建和迁移

- Windows 工作流读取 VERSION.txt，检查分支，分别在 x64 和 [Windows 11 ARM64](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) 运行器上构建并验证安装包、便携包及校验清单。两个任务都运行双语界面、设置保留、安装与卸载、跨进程升级和回滚测试。历史 x64 包及兼容脚本由 x64 任务验证，核对 0.3.1 和 0.3.2 原始安装包及便携包的 SHA-256。验证旧版安装与便携迁移、兼容脚本升级。开发分支只上传 Actions 测试产物，不创建标签或发布。

- Windows 在源码根目录使用 Node.js 22.12 以上和 .NET 10 SDK。用默认脚本宿主运行 `powershell.exe -NoProfile -STA -File scripts/Test.ps1`。用 PowerShell 7.4 以上另跑 `tests/test-pet-window-restore.ps1`、`tests/test-exe-parity.ps1`、`tests/Test-FollowRestore.ps1`、`tests/test-windows-signing.ps1`。
- `tests/Test-ExeMigration.ps1` 分别传入 beta.3、rc.1、rc.2、rc.3、0.3.0、0.3.1 和 0.3.2 原版 `-PreviousSetup` 及新 `-Setup`。测试 rc.2、rc.3、0.3.0、0.3.1 和 0.3.2 时另传 `-PreviousPortable` 指向同版本原始便携 ZIP，仅 rc.2、rc.3、0.3.0 用 `-LegacyWindowsZip` 指向原版 0.2.12 脚本包，验证升级回滚、设置和跟随入口，另测自选目录、移动、更新和卸载。确认卸载不会恢复或启动旧版，已主动切换到其他副本的跟随入口和进程保持不变。`tests/Test-ExeHandoff.ps1 -Baseline <解压后的程序目录>` 验证跨进程更新，候选版加 `-ToStable` 验证转正式版，正式版默认模拟下一补丁版。
- Windows 如需签名，给 EXE 构建脚本同时传入 `-SignTool`（Windows SDK 中 signtool.exe 的绝对路径）、`-SignThumbprint`（当前用户代码签名证书指纹）、`-TimestampUrl`（HTTPS RFC 3161 服务）。签名后复验主程序、卸载器、安装器与时间戳，再生成最终校验清单。默认未签名。
- macOS 工作流在 `develop/v*`、`release/v*` 和 `main` 推送后，分别在 Apple Silicon 和 Intel 上重新构建 0.3.3。每种架构验证 beta.4 迁移、已发布 rc.1 至 rc.3、0.3.0、0.3.1 和 0.3.2 的升级、自选目录及移动后升级、隔离的 0.3.4 模拟更新。下载原版 DMG 后，逐一核对工作流中该架构的 SHA-256。对 0.3.1 和 0.3.2，升级前核对实际应用与安装登记，自动重启后确认位置未变、登记已指向新应用。每组保存 DMG、应用 ZIP 和两个 `.sha256`。检查 ZIP 启动、DMG 挂载、旧版迁移、更新回滚与卸载。常规 CI 使用临时签名。需要 Developer ID 与公证的发布须另行配置 `YXB_MAC_IDENTITY`、`YXB_MAC_NOTARIZE` 和相应凭据，重新构建、检查公证和首次打开。

### Windows 本地构建

在项目根目录执行。前两条命令分别生成 x64 和 ARM64 的 Windows 安装包、便携包、解包目录和独立校验清单。每种架构都要在对应 Windows 上验证，跨架构构建只验证文件，详见 [Windows 构建指南](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/blob/main/windows-exe/README.md#构建和验证)。第三条生成兼容包、源码包、旧版修复包和对应的校验清单。

```powershell
pwsh -NoProfile -STA -File scripts/Build-WindowsExe.ps1
pwsh -NoProfile -STA -File scripts/Build-WindowsExe.ps1 -Arch arm64
pwsh -NoProfile -File scripts/Package.ps1
```

三种构建默认分别写入 `.test-output/build/<版本>/windows`、`.test-output/build/<版本>/windows-arm64` 和 `.test-output/build/<版本>/legacy`。指定 `-OutputDirectory` 时，传入仓库 `.test-output` 下或仓库外尚不存在的最终目录，如 `-OutputDirectory .test-output/windows-run-2`。不同构建请分目录保存。构建过程中出错，可在目标目录的上级查看 `windows-failed-*.log`、`windows-arm64-failed-*.log` 或 `legacy-failed-*.log`。分享日志前遮住个人路径。

只验证解包版时，给对应架构的构建命令加 `-SkipArchive`。ARM64 默认写入 `.test-output/build/<版本>/unpacked-arm64`，x64 默认写入 `.test-output/build/<版本>/unpacked`，不会生成安装包或 ZIP，不能用于发布汇总。

## Linux x64 和 ARM64 构建 / Linux builds

在 Linux 上用 Python 3 和 curl 构建。程序复用 Electron 界面和共享数据桥，运行时版本与官方 ZIP 校验值固定在 `scripts/Build-Linux.py`。离线构建可用 `--runtime` 指定对应的官方运行时 ZIP。安装和卸载在普通用户下执行。两种架构的产物各自包含便携程序、安装与卸载脚本，校验文件与包同目录。

Build on Linux with Python 3 and curl. For offline builds pass the matching official Electron ZIP via `--runtime`. Test each archive on its native CPU as a regular user with Node.js available. The archive supports both portable use and per-user installation. CI uses an empty Codex profile for the real CLI handshake and separate offline rendering tests.

```bash
version=$(cat VERSION.txt)
for arch in x64 arm64; do
  python3 scripts/Build-Linux.py --arch "$arch" --out ".test-output/build/$version/linux-$arch"
done
```

从 0.3.3 正式版起，汇总时请同时传入 `--windows-arm64`、`--linux-x64` 和 `--linux-arm64`。正式版缺少整组平台文件也会校验失败。旧版发布目录仍按原有架构校验。验证时会检查 Linux 包内架构、启动和维护入口、版本与独立校验文件，以及 Windows ARM64 安装包的 PE 架构和嵌入 ZIP。

## 汇总同一提交的附件

每个输入目录只使用同一提交、对应版本和架构的输出。以下示例在项目根目录运行，将 Mac 双架构产物分别放入 `$build/arm64` 与 `$build/x64`，每个目录均保留 DMG 和 ZIP 的独立校验文件。输出目录须为新目录。演练使用 `$build/staged`。正式发版时，先确认 `dist` 存在，再将 `$out` 设为 `"dist/$version"`，由汇总脚本校验后一次写入。候选版使用对应完整版本号，省略 `--legacy`。

```powershell
$version = '0.3.3'
$build = ".test-output/build/$version"
$out = "$build/staged"
$originals = '.test-output/originals'
node scripts/Assemble-Release.cjs --version $version --windows "$build/windows" --arm64 "$build/arm64" --x64 "$build/x64" --windows-arm64 "$build/windows-arm64" --linux-x64 "$build/linux-x64" --linux-arm64 "$build/linux-arm64" --legacy "$build/legacy" --out $out
node scripts/Assemble-Release.cjs --version $version --verify $out
pwsh -NoProfile -File scripts/Audit-Release.ps1 -ReleaseDirectory $out -NodeExecutable node
powershell.exe -NoProfile -STA -File tests/test-legacy-repair.ps1 -ReleaseDirectory $out -LegacyDirectory $originals
pwsh -NoProfile -STA -File tests/Test-LegacyUpgrade.ps1 -ReleaseDirectory $out -LegacyDirectory $originals -NodeExecutable node
```

`.test-output/originals` 放置经核对的原版 `windows-0.2.6.zip`、`windows-0.2.7.zip`、`windows-0.2.12.zip`、`windows-0.3.0.zip`、`windows-0.3.1.zip` 和 `windows-0.3.2.zip`。旧版测试使用隔离目录和本地附件，另需在发布后核验真实联网提示及重启。

| 附件 | 候选版 | 正式版 |
| --- | ---: | ---: |
| Windows x64 安装包、便携 ZIP | 2 | 2 |
| Mac 双架构 DMG、应用 ZIP | 4 | 4 |
| 两个 DMG 的独立校验文件 | 2 | 2 |
| 固定名称的 Windows、Mac、原生素材、仓库源码及旧版修复 ZIP | 0 | 5 |
| 汇总 SHA256SUMS.txt | 1 | 1 |
| Windows ARM64 安装包、便携 ZIP | 2 | 2 |
| Linux x64 与 ARM64 便携安装包和独立校验文件 | 4 | 4 |
| 合计 | 15 | 20 |

正式上线前检查附件名与哈希，在干净用户环境下复核下载后首次打开、登录跟随、位置和面板、额度与任务活动。演练过程只生成本地文件和 Actions 构建产物，不创建版本标签或 Release。
