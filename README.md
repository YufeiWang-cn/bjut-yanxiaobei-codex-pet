<div align="center">

# BJUT 燕小北 · Codex Pet

**个人制作、个人维护**，让燕小北陪你写代码，把任务和额度留在桌面一角。

原生素材版 · Windows 增强版 · macOS 增强版

稳定版当前版本 **0.2.12**。[下载稳定版](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.2.12) · [零基础安装步骤](docs/BEGINNER.md)。解压后双击 **START-HERE.html** 即可离线阅读安装指南。

**macOS 候选版 0.3.0-rc.2** · [应用安装、更新与卸载说明](docs/MACOS.md)。Apple Silicon 和 Intel 各有独立的 DMG。已安装 beta.4 的用户请退出旧桌宠，打开新版 DMG 内的应用，按提示选择“升级并启动”。

**Windows EXE 候选版 0.3.0-rc.2** · [安装、迁移、更新与卸载说明](windows-exe/README.md)。从脚本版或 beta 版迁移时，请关闭旧桌宠，运行新版 Setup 或将便携 ZIP 解压到新目录。从 rc.2 起，卸载安装版时若保留设置且跟随仍开启，可自动恢复先前备份的旧版跟随入口。

[0.3.0-rc.1 预发布版](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0-rc.1) 已提供 Windows 和 Mac 安装包。本分支的 **0.3.0-rc.2** 尚未发布。脚本版和 beta 版需手动迁移一次。候选版可更新到更高的候选版或正式版，正式版只接收正式版。

0.2.7 在 0.2.6 跨电脑任务探测修复的基础上，将 Codex App Server 查询扩展到顶层 `cli`、`vscode`、`exec` 与 `appServer` 任务；本地会话与桌面日志继续作为兼容回退，子任务、内部与临时会话仍会排除。

0.2.9 修复部分 Pro 账号的周额度出现在 5H 行的问题。Windows 与 Mac 按实际时长显示额度和重置时间。切换套餐后，旧窗口的百分比和倒计时会随新数据清除。

0.2.10 为 Pro 100、Pro 200 和 Pro 500 增加了[专属额度提示](docs/PREVIEW.md)。确认只有周额度时，5H 行显示“∞ 无 5H 限制 · 计入周额度”。剩余比例和重置时间请看 7D。若 Codex 提供五小时额度，5H 行会自动恢复进度条和倒计时。

0.2.12 修复了会话删除或归档后仍留在任务活动中的问题。右键选择“运行诊断”可以检查任务、额度和更新环境，复制脱敏报告。Windows 更新器增加下载重试和启动确认，重启未确认时会保留旧文件备份。

**Windows 0.2.6 / 0.2.7 用户请先点“暂时忽略”**，下载[旧版离线修复包](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.2.12/bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.2.12.zip)，解压到旧目录外，双击 `Repair.cmd` 并选择原安装根目录。升级后请确认 `VERSION.txt` 为 0.2.12。详见[更新排错](docs/FAQ.md)。

[安装指南](docs/INSTALL.md) · [Mac 专用指南](docs/MACOS.md) · [效果展示](docs/PREVIEW.md) · [常见问题](docs/FAQ.md)

![燕小北桌宠，示例数据](docs/images/hero.png)

</div>

本项目不是 OpenAI、北京工业大学或角色权利方的官方产品。代码采用 [MIT](LICENSE.md)；角色图片不适用 MIT，相关使用限制见 [常见问题](docs/FAQ.md)。

## 选哪个版本？

| | 原生素材版 | Windows 增强版 | macOS 增强版 |
| --- | --- | --- | --- |
| 目录 | `codex-native/bjut-yanxiaobei` | `windows-exe` / `windows-companion` | `macos-companion` |
| 运行方式 | Codex 自带桌宠加载素材 | WPF 独立窗口（EXE 或脚本） | Electron 独立透明窗口 |
| 任务状态 / 折叠列表 | 由官方宿主提供 | 自带 | 自带 |
| 五小时 / 每周额度 | 不额外添加 | 剩余比例、倒计时 | 剩余比例、倒计时 |
| 可重置次数 | 不额外添加 | 接口提供时显示 | 接口提供时显示 |
| 日常入口 | 宿主桌宠设置 | YanXiaoBei.exe 或 Start.vbs | 安装后的 BJUT YanXiaoBei.app |
| 环境 | 支持 v2 本地宠物的宿主 | Windows、Codex，x64 EXE 内置 Node.js，脚本需另装 Node.js 22+ | macOS 13+、Codex，源码构建需 Node.js 22.12+ |
| 验证 | 格式已验证，Mac 宿主待实测 | 界面、安装、迁移与更新回归 | 双架构构建与安装测试，登录项和签名公证待实机验证 |

三种版本互不依赖。只想留一只宠物，可隐藏 Codex 原生桌宠，再运行对应系统的增强版。Windows 文件不能直接在 Mac 运行，Mac 请按下方 C 部分安装。

> 已发布的 0.2.12 提供 Mac **源码运行包与 .app 构建流程**，更新提示会打开 GitHub 发布页。Windows 独立包可原目录自动更新。暂未提供 Linux 增强版。

## 快速开始

### A. 原生素材版

1. 完整解压，把内层 `codex-native/bjut-yanxiaobei` 复制到 Codex 数据目录的 `pets` 下。
2. Windows 默认目标为 `%USERPROFILE%\.codex\pets\bjut-yanxiaobei`；Mac 为 `~/.codex/pets/bjut-yanxiaobei`。设置过 `CODEX_HOME` 时使用该目录。
3. 在支持自定义桌宠的客户端刷新宠物列表，选择 BJUT 燕小北并显示。菜单随客户端版本变化。[官方桌宠说明](https://learn.chatgpt.com/docs/pets)

Windows 也可运行 `scripts/Install-CodexPet.ps1`；首次不覆盖同名目录，明确加 `-Force` 才会备份后更新。[安装和卸载](docs/INSTALL.md)

### B. Windows 增强版

**使用本分支构建的候选版**时，Windows x64 可双击 `YanXiaoBei-0.3.0-rc.2-win-x64-Setup.exe`。免安装试用可解压同版便携 ZIP，双击 `YanXiaoBei.exe`。两种方式都内置 Node.js。请先核对来源和 SHA256 校验值，当前 EXE 未签名。

**使用 0.2.12 脚本包**时，请按以下步骤操作。

1. 安装并登录 Codex，确认能够执行任务。
2. 安装 [Node.js 22+](https://nodejs.org/en/download)，启用 PATH；默认入口使用 Windows PowerShell 5.1。
3. 完整解压，进入 `windows-companion`，双击 **Start.vbs**。
4. 右键可分别隐藏额度气泡、任务队列，运行诊断或关闭桌宠。

无需 `npm install`、API Key 或原生版。正常入口不留下终端；排错用 `Start-Debug.cmd`，该入口故意保留终端。[详细指南](docs/INSTALL.md)

### C. macOS 增强版（首次安装）

要求 **macOS 13+**、已登录的 Codex。在苹果菜单 → 关于本机查看芯片。Apple Silicon 选 `arm64`，Intel 选 `x64`。

- **首次安装候选版**。以本分支构建为例，双击 `bjut-yanxiaobei-macos-0.3.0-rc.2-<arch>.dmg`，把整个 `BJUT YanXiaoBei.app` 拖到 `/Applications` 或 `~/Applications`，从安装位置双击启动。日常运行不需要 Node.js 或终端。
- **使用 0.2.12 源码包或本分支源码时**，先安装 Node.js 22.12+ 和 npm。完整解压，在终端输入 `cd `（含空格），把 `macos-companion` 文件夹拖入终端，按回车后执行下列命令。

```sh
npm ci
npm run prepare-assets
npm test

# Apple Silicon（M 系列）
npm run pack:arm64

# Intel Mac 改用下面这一条，不用两条都运行
# npm run pack:x64
```

在生成的 `dist` 子目录中找到 **BJUT YanXiaoBei.app**，复制完整应用到你的“应用程序”文件夹，双击启动。之后不用打开终端，也不依赖系统 Node.js。

首次连接不成功时，右键 → **选择 Codex 应用… / 选择 Codex CLI…**。不要上传登录文件。源码直接运行、签名限制、自启动、更新卸载和排错均见 [Mac 完整指南](docs/MACOS.md)。

## 日常操作

| 操作 | 增强版行为 |
| --- | --- |
| 拖动角色或面板顶部 | 移动窗口，限制在工作区；垂直拖动不虚构左右跑动 |
| 双击角色 | Windows 恢复已有窗口；Mac 激活已有应用，不主动导航到首页 |
| 点击任务摘要 / 收起箭头 | 展开或收回任务队列 |
| 点击任务行 | 打开对应本机 Codex 任务；列表保留 `Codex` 来源标识 |
| 气泡右上角 × | 仅隐藏额度气泡 |
| 右键 | 显隐面板、刷新、清除提醒、关闭桌宠 |
| Mac 菜单栏图标 | 找回桌宠和位置；提供相同菜单 |
| “重置 ×N” | **只显示，不兑换**；未知为 `--`，明确零次才显示 `×0` |

Windows 新安装首次启动后默认启用“跟随 Codex 启动”观察器，右键可关闭并保持这一选择。Mac 新安装默认跟随显示；打包 .app 首次运行会尝试启用登录项，源码运行不会。两个系统都可从右键打开离线“使用说明”。Mac 的“跟随 Codex 显示/隐藏”只在桌宠已运行时生效，与登录自动运行不是同一机制。

## 动画与效果

| 思考 | 需要确认 | 完成 | 出错 |
| --- | --- | --- | --- |
| ![思考](docs/animations/running.gif) | ![确认](docs/animations/waiting.gif) | ![完成](docs/animations/review.gif) | ![出错](docs/animations/failed.gif) |

两种增强版复用 57 张帧图和同一时序，出错循环为 **3.6 秒**；同状态刷新不重启动画。Mac 开启系统“减少动态效果”时使用静帧。原生版由宿主控制速度。

[完整效果展示](docs/PREVIEW.md) 使用虚构任务与额度。

## 注意事项

- 使用本机 app-server、Codex 会话生命周期和桌面日志，不是稳定的第三方插件接口；客户端更新可能影响兼容性。任务活动只显示 Codex，不读取普通 ChatGPT 聊天状态。部分 Codex 客户端的进程或日志目录仍可能包含 `ChatGPT` 名称，这是安装兼容处理，不是 Chat 状态检测。
- “已结束仍思考”的修复已共用到 Mac：正常完成不依赖系统完成通知；主动停止不算成功；心跳过期显示离线。
- 多任务优先级：需要确认 → 出错 → 完成 → 执行中 → 空闲。活动列表不是 Codex 侧栏全部任务。
- 两端缺少桌面日志时尝试近期本机顶层任务会话；审批、其他设备及没有本地状态记录的活动不保证覆盖。
- 数据以官方客户端为准；项目不购买、兑换额度，不代替用户确认审批。
- Mac 默认构建未进行 Developer ID 签名/公证，不应关闭 Gatekeeper 等全局安全功能绕过问题。
- 不上传 `.codex`、`auth.json`、原始日志、真实任务缓存或合同个人信息。[隐私说明](docs/PRIVACY.md)

## 项目结构

```text
bjut-yanxiaobei-codex-pet/
├── codex-native/bjut-yanxiaobei/  # 原生 v2 素材
├── windows-exe/                 # Windows EXE、安装程序与更新助手
├── windows-companion/           # Windows 脚本、共享状态/时序/帧图源
├── macos-companion/             # Electron 程序、锁文件、测试、启动器
│   ├── runtime/                 # 共享数据桥校验副本
│   └── assets/                  # 同步的时序、帧图与许可
├── docs/                        # 使用、效果、隐私、架构和分包说明
├── scripts/                     # 安装、测试、素材和 ZIP 打包
├── tests/                       # Windows 与共享逻辑测试
└── .github/workflows/           # Mac 双架构构建与测试，不自动发布
```
