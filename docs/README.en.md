# BJUT YanXiaoBei · Codex Pet

[简体中文](../README.md) · **English**　|　[Stable release](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.2) · [Getting started](BEGINNER.md#english) · [Troubleshooting](#troubleshooting)

See which Codex tasks are running, which need your approval and how much quota you have left, all from a corner of your desktop.

**The v0.3.3 development build supports English and Simplified Chinese.** Right-click the pet → [语言 / Language](#switch-languages) → **English** or **简体中文**. The change takes effect immediately and is saved for your next launch. The v0.3.2 release and the native artwork pack have no language menu.

<p align="center">
  <a href="images/windows-panel-en.png"><img src="images/windows-panel-en.png" width="488" alt="YanXiaoBei is thinking. Windows ARM64 is running and README is done. The five-hour quota has 72% left and the weekly quota has 56% left."></a>
</p>

<p align="center">Windows EXE development build with sample tasks and quota. Select a screenshot to view it at full size.</p>

[Downloads](#downloads) · [Switch languages](#switch-languages) · [Tasks and quota](#tasks-and-quota) · [Installation](#installation) · [Updates](#updates) · [Removal](#removal)

## Downloads

The **enhanced app** reads activity and quota from Codex on this computer. Choose an installer for daily use or extract the entire portable ZIP to a new folder. Both include their runtime. To use the character alone in a compatible Codex client, choose the [native artwork pack](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.2/bjut-yanxiaobei-native.zip).

The links below point to [v0.3.2](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.2), the current stable release. Language switching, Windows ARM64 packages and Linux builds are in development on this branch. Stable installations do not receive development builds through automatic updates.

| Platform | Installer | Portable | Verification |
| --- | --- | --- | --- |
| Windows x64 | [Setup.exe](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.2/YanXiaoBei-0.3.2-win-x64-Setup.exe) | [Windows ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.2/YanXiaoBei-0.3.2-win-x64.zip) | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.2/SHA256SUMS.txt) |
| macOS 13+ · Apple silicon | [arm64 DMG](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.2/bjut-yanxiaobei-macos-0.3.2-arm64.dmg) | [arm64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.2/bjut-yanxiaobei-macos-0.3.2-arm64.zip) | [DMG checksum](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.2/bjut-yanxiaobei-macos-0.3.2-arm64.dmg.sha256) |
| macOS 13+ · Intel | [x64 DMG](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.2/bjut-yanxiaobei-macos-0.3.2-x64.dmg) | [x64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.2/bjut-yanxiaobei-macos-0.3.2-x64.zip) | [DMG checksum](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.2/bjut-yanxiaobei-macos-0.3.2-x64.dmg.sha256) |

Verify your download against [SHA256SUMS.txt](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.2/SHA256SUMS.txt). The Windows binaries are unsigned. The macOS app has an ad hoc signature and has not been notarized by Apple. Keep your system protections enabled.

Other downloads include the [Windows script edition](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.2/bjut-yanxiaobei-windows.zip), [macOS source](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.2/bjut-yanxiaobei-macos.zip) and [full source archive](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.2/bjut-yanxiaobei-codex-pet.zip).

## Switch languages

In the v0.3.3 development build, right-click the pet and open **语言 / Language**. The menu label stays in both languages so you can always find it.

<p align="center">
  <a href="images/windows-context-en.png"><img src="images/windows-context-en.png" width="424" alt="Windows context menu with the language option between Display and User guide"></a>
</p>

Select **English** or **简体中文**. The check mark shows your current choice.

<p align="center">
  <a href="images/windows-language-en.png"><img src="images/windows-language-en.png" width="210" alt="Language submenu with English selected"></a>
</p>

The Windows EXE and script editions, macOS and Linux remember your choice. Switching keeps your window position, open panels and running tasks. Session titles, system messages and release notes available in just one language stay in their original language.

## Tasks and quota

Drag the pet to move it. Right-click to show or hide either panel, adjust the scale or hide task titles. Select a task to open its conversation in a compatible desktop client. A task waiting for your approval takes priority over a running task. Deleted or archived sessions disappear once Codex confirms the change.

| Idle | Thinking | Waiting for approval | Done | Error |
| :---: | :---: | :---: | :---: | :---: |
| ![Idle](animations/idle.gif) | ![Thinking](animations/running.gif) | ![Waiting for approval](animations/waiting.gif) | ![Done](animations/review.gif) | ![Error](animations/failed.gif) |

- **5H and 7D** show remaining quota and time to reset. For a weekly-only plan, usage still counts toward the weekly limit even though there is no separate five-hour limit.
- **Reset ×N** shows how many resets are available. It cannot redeem one. A dash means the value is unknown.
- The task panel shows recent local Codex activity. Ordinary ChatGPT conversations and tasks on other devices are outside its scope.

## Installation

Sign in to Codex first. Close the old pet and keep its settings before installing another copy. Read the [step-by-step guide](BEGINNER.md#english) for platform requirements.

- **Windows 10 or 11 x64 and Windows 11 ARM64** — Match the package to your processor. Setup, updates and removal need .NET Framework 4.8 on x64 or 4.8.1 on ARM64. Choose a dedicated folder on a fixed drive. Selecting a drive root adds `BJUT-YanXiaoBei`. Rerun Setup to move an installation. For portable use, extract the ZIP, keep the `runtime` folder and open `YanXiaoBei.exe`. The script edition needs Node.js 22 or later and starts from `windows-companion/Start.vbs`.
- **macOS 13 or later** — In About This Mac, check whether you have Apple silicon or Intel. Open the matching DMG or app ZIP and install the whole app in a writable folder. Launch at login and visibility while Codex runs are separate settings. Check the [host and CLI support dates for Intel Macs](https://help.openai.com/en/articles/20001756-end-of-intel-mac-support-for-chatgpt-and-codex).
- **Ubuntu 22.04, Ubuntu 24.04 and Debian on x64 or ARM64** — Use X11 or XWayland, Python 3 and a session that permits Electron’s sandbox. If the desktop client is unavailable, use a compatible signed-in Codex CLI. Verify the archive with its matching checksum, extract it, then run `./yanxiaobei` or install for your account with `./install.sh --lang en`.
- **Windows 7 SP1, 32-bit or 64-bit** — Use a remote desktop session to a supported host. Run both Codex and the pet under the same account there. This build cannot run locally on Windows 7.

## Updates

> **Windows script users on 0.2.6 or 0.2.7** — Select **暂时忽略** (Not now). Do not click **立即更新** (Update now). Extract the [offline repair kit](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.2/bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.3.2.zip) outside the old folder. Keep the inner ZIP intact. Close the pet, run `Repair.cmd` and select the old folder containing `VERSION.txt`, `Update.vbs` and `Uninstall.vbs`.

For newer Windows editions and installed Mac apps, choose **Check for updates** and confirm the target version. A script update keeps the script edition. To switch to EXE, keep your settings and run Setup. For Linux, check the release page, quit the pet, verify and extract the matching archive in a fresh directory, then run `./install.sh` again or launch the new portable copy.

## Removal

- **Windows** — Close the pet and uninstall it through Settings → Apps. Keep personal settings if you still use another copy. Since 0.3.1, uninstalling the registered copy leaves other copies in place and does not restart an old pet. For portable use, turn off **Start with Codex**, wait three seconds and quit before removing the portable folder. For scripts, run `Uninstall.vbs`.
- **macOS** — Choose the installed app’s uninstall action. You can keep your settings.
- **Linux** — Quit the pet and run `~/.local/share/BJUT-YanXiaoBei/uninstall.sh`. Personal settings are kept by default.
- **Native artwork** — Switch pets in the host, then remove only `bjut-yanxiaobei` from its pets folder.

## Troubleshooting

If tasks stay idle or quota stops refreshing, choose **Run diagnostics**. Check your Codex sign-in, data service and task activity, then reconnect and refresh. Check GitHub access for update timeouts. Review the report before sharing. Keep login files, raw logs and task caches private.

YanXiaoBei is an independent project with no official affiliation with OpenAI, Beijing University of Technology or the character’s rights holders. The [MIT license](../LICENSE.md) covers the code. The character artwork is excluded.
