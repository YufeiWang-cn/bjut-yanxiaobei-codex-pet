# 效果展示

**简体中文** · [English](PREVIEW.en.md)

[返回首页](../README.md) · [安装与迁移](INSTALL.md) · [常见问题](FAQ.md)

<a name="language"></a>

## 切换语言

Windows EXE、Windows 脚本版、macOS 和 Linux 增强版支持简体中文和英文。右键角色，选择 **语言 / Language**，再选择想用的语言。切换立即生效并记住选择，保留面板、任务和位置。原生素材包没有独立菜单。

[English screenshots](README.en.md#switch-languages) · [中文使用指南](BEGINNER.md)

<p align="center">
  <a href="images/windows-context-zh.png"><img src="images/windows-context-zh.png" width="304" alt="Windows 右键菜单，语言入口位于显示与提醒和使用说明之间"></a>
</p>

勾号表示当前语言。

<p align="center">
  <a href="images/windows-language-zh.png"><img src="images/windows-language-zh.png" width="210" alt="语言子菜单，简体中文已勾选"></a>
</p>

## Windows 独立增强版

<p align="center">
  <a href="images/windows-panel-zh.png"><img src="images/windows-panel-zh.png" width="488" alt="Windows 任务面板，显示一项执行中、一项已完成和两行剩余额度"></a>
</p>

Windows 面板和菜单由实际 WPF 控件离屏渲染，任务、额度和重置次数均为演示数据。点击图片可查看原图。

| 紧凑模式 | 展开任务活动 | 纯桌宠 |
| --- | --- | --- |
| ![紧凑模式](images/windows-compact-zh.png) | ![任务活动](images/windows-expanded-zh.png) | ![纯桌宠](images/windows-pet-only-zh.png) |

两块面板可分别收起；完整窗口逻辑尺寸为 344 × 344，紧凑模式为 344 × 180，纯桌宠模式为 128 × 180。上表以 3 倍像素密度渲染，实际屏幕大小取决于 Windows 缩放设置。

### Pro 仅有周额度时

![Pro 100 单周额度提示卡，示例数据](images/windows-pro-zh.png)

从 0.2.10 起，Windows 和 macOS 在确认 Pro 账号只有周额度时显示这条提示。∞ 只对应 5H，用量仍计入 7D。周额度用完后，7D 会显示 0% 剩余。

## macOS 任务活动

<a href="images/macos-electron-zh.png"><img src="images/macos-electron-zh.png" width="410" alt="Mac 界面示例，两项 Codex 任务并行执行"></a>

这里用 Mac 应用的界面代码在本地浏览器中渲染示例任务。菜单栏图标可找回桌宠。登录启动控制登录系统时是否运行，跟随 Codex 显示控制它何时可见。[Mac 安装与使用](MACOS.md)

## 右键菜单与运行诊断

<p align="center">
  <a href="images/windows-diagnostics-zh.png"><img src="images/windows-diagnostics-zh.png" width="640" alt="运行诊断列出各项检查结果，底部可以重新检测"></a>
</p>

- **一直空闲**时，先确认 Codex 正在运行，再核对数据桥和任务信号。可在 Codex 开一个新任务，点“重新检测”观察变化。
- **额度为空**时，检查登录及额度数据是否可用。**更新失败**时，检查 GitHub 连接和更新环境。
- **反馈问题**时，先预览报告内容，再点“复制诊断报告”。报告不会自动发出。[隐私与本地数据](PRIVACY.md)

## Windows 安装与迁移

| 安装前 | 安装完成 |
| :---: | :---: |
| ![安装向导检测到旧设置，预填跟随开关](images/windows-install.png) | ![安装完成后选择立即启动](images/windows-installed.png) |

上图来自 0.3.0-rc.2。示例中的旧版已开启跟随。勾选“由安装版跟随 Codex 启动”会把入口切到安装版。安装后检查位置和面板开关。只想试用也可以解压便携包。[分步说明](INSTALL.md)

## 检查更新与下载

| rc.1 检测到 rc.2 | 下载进度 |
| :---: | :---: |
| ![确认目标版本和更新摘要](images/windows-update.png) | ![正在下载，可在此阶段取消](images/windows-download.png) |

从 0.3.3 起，Windows 和 Mac 会优先显示修复、新增和优化内容，最多列出五条去重后的摘要。图中展示的是 Windows EXE 的更新流程，摘要来自 [rc.2 发布说明](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0-rc.2)，进度为示例。确认版本后点“立即更新”，下载并校验成功后桌宠会自动重启。正式版只提示后续正式版更新。

0.3.2 新增的显示选项、数据重连和跟随切换请看[操作说明](FAQ.md)。截图沿用原版界面。

图中的安装向导来自旧版本。从 0.3.1 起，Windows 安装向导提供“浏览”按钮和路径输入框，Mac 可选“选择文件夹…”。换位置前请先查看 [Windows 安装指南](INSTALL.md) 或 [Mac 指南](MACOS.md)。

> Windows 0.2.6 和 0.2.7 请点“暂时忽略”，不要点“立即更新”。升级到正式版请按[旧版修复步骤](BEGINNER.md)操作。

## Windows 卸载

从 0.3.1 起，卸载只移除登记的安装版及其快捷方式，并关闭该安装版的跟随启动。默认保留位置和面板等设置，不会自动启动旧桌宠。若已主动切换到其他副本，该副本的跟随不受影响。切回旧版的方法见[常见问题](FAQ.md)。

<details>
<summary>查看 0.3.0-rc.2 的旧版卸载截图（图中的自动恢复仅适用于旧版）</summary>

| rc.2 卸载选项 | rc.2 卸载完成 |
| :---: | :---: |
| ![rc.2 卸载时默认保留个人设置](images/windows-uninstall.png) | ![rc.2 在满足条件时恢复旧版跟随入口](images/windows-restored.png) |

</details>

以上 Windows 图由项目中的 WPF 控件离屏渲染，安装与卸载图展示向导内容区域。任务、额度、用户目录和诊断状态均为示例。

## 动画动作

| 空闲 | 思考中 | 等待确认 |
| --- | --- | --- |
| ![空闲](animations/idle.gif) | ![思考](animations/running.gif) | ![确认](animations/waiting.gif) |

| 完成 | 出错 | 挥手 |
| --- | --- | --- |
| ![完成](animations/review.gif) | ![出错](animations/failed.gif) | ![挥手](animations/waving.gif) |

| 向左移动 | 向右移动 | 跳跃 |
| --- | --- | --- |
| ![向左](animations/running-left.gif) | ![向右](animations/running-right.gif) | ![跳跃](animations/jumping.gif) |

上面的 GIF 与增强版实际播放共用时序配置。出错动作采用轻微垂头，循环为 3.6 秒；其他动作保持原节奏。挥手、跳跃包含在素材中，不代表增强版的每一个动作都绑定了单独的操作入口。

原生版由官方宿主控制时序，可对照查看 [原生出错动作预览](animations/native/failed.gif)。原生版同样使用小幅度动作，但不是 3.6 秒循环。

## 原生 v2 图集总览

![9 组标准动作与 16 个视线方向](images/sprite-atlas.png)

本图为检查用联系表，不能替代安装用的 `spritesheet.webp`。安装文件位于 `codex-native/bjut-yanxiaobei/`。

## 生成基础预览

在 Windows 仓库根目录运行 `.\scripts\Render-Previews.ps1 -OutputDirectory .test-output/preview`，用示例数据离屏渲染紧凑、展开、仅角色和 Pro 周额度四种布局。加 `-Language en` 可生成英文预览。默认输出到 `.test-output/preview`，不会覆盖文档配图。宣传图、菜单、诊断、安装、更新、卸载和 Mac 界面图单独制作。

维护者重建动图时，可在安装 Pillow 的 Python 环境运行 `python scripts/Render-Animations.py`；它会生成增强版与原生版两套时序预览。
