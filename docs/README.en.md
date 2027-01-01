<p align="center">
  <a href="../README.md">简体中文</a> · <strong>English</strong> ｜ <a href="#downloads"><strong>Download</strong></a> · <a href="BEGINNER.md#english">Setup</a> · <a href="#tasks-and-quota">Preview</a> · <a href="https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/issues">Feedback</a>
</p>

<p align="center">
  <a href="images/desktop-banner-en.png"><img src="images/desktop-banner-en.png" width="100%" alt="BJUT YanXiaoBei for Windows, macOS and Linux, with a separate native artwork pack. The Windows panel shows one running task, one completed task and remaining quota."></a>
</p>

# BJUT YanXiaoBei · Codex Pet

Track Codex tasks and remaining quota on your desktop. Right-click the pet and choose [语言 / Language](#switch-languages) to switch between English and Simplified Chinese. The app remembers your choice.

[Stable release](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) · [Diagnostics](#troubleshooting) · [Installation](#installation) · [Updates](#updates) · [Removal](#removal) · [FAQ](FAQ.en.md)

## Downloads

Choose the **enhanced app** for tasks and quota from Codex on this computer, or the [native artwork pack](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-native.zip) for the character alone. You can use either independently.

Download [v0.3.3](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) for your operating system and processor. For a first install, use Windows Setup or the Mac DMG. Each Linux archive supports both installation and portable use.

| Platform | Installer | Portable | Verification |
| --- | --- | --- | --- |
| Windows 10 / 11 x64 | [Setup.exe](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-x64-Setup.exe) | [Windows ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-x64.zip) | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt) |
| Windows 11 ARM64 | [Setup.exe](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-arm64-Setup.exe) | [Windows ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-arm64.zip) | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt) |
| macOS 13+ · Apple silicon | [arm64 DMG](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.dmg) | [arm64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.zip) | [DMG checksum](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.dmg.sha256) |
| macOS 13+ · Intel | [x64 DMG](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.dmg) | [x64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.zip) | [DMG checksum](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.dmg.sha256) |
| Linux x64 | [x64 TAR.GZ](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-x64.tar.gz) · run `./install.sh` | Same archive · `./yanxiaobei` | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-x64.tar.gz.sha256) |
| Linux ARM64 | [arm64 TAR.GZ](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-arm64.tar.gz) · run `./install.sh` | Same archive · `./yanxiaobei` | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-arm64.tar.gz.sha256) |

Check your download against [SHA256SUMS.txt](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt). Windows binaries are unsigned. The Mac app uses an ad hoc signature and has not been notarized by Apple. Keep system protections enabled.

Other downloads include the [Windows script edition](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-windows.zip) (Node.js 22+), [macOS source](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos.zip) (Node.js 22.12+ and npm) and the [full source archive](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-codex-pet.zip).

Prebuilt apps include their runtime. For native artwork, copy the inner `bjut-yanxiaobei` folder to `%USERPROFILE%\.codex\pets` on Windows or `~/.codex/pets` on Mac. If you set `CODEX_HOME`, use its `pets` folder. Refresh the pet list in Codex and select YanXiaoBei.

[Upgrading from an older version?](#updates) On Windows script versions 0.2.6 and 0.2.7, choose **暂时忽略** (Not now) and use the offline repair kit. Do not select **立即更新** (Update now).

## Tasks and quota

Tasks awaiting approval come first. In a compatible Codex desktop client, select a task to open its conversation or double-click the pet to bring Codex to the front. CLI users can open conversations in the terminal. The pet removes tasks and alerts when Codex confirms deletion or archiving.

| Idle | Thinking | Waiting for approval | Done | Error |
| :---: | :---: | :---: | :---: | :---: |
| ![Idle](animations/idle.gif) | ![Thinking](animations/running.gif) | ![Waiting for approval](animations/waiting.gif) | ![Done](animations/review.gif) | ![Error](animations/failed.gif) |

macOS and Linux share the same task panel. [Windows layouts](images/windows-panel-en.png) · [Mac and Linux panel](images/macos-electron-en.png)

Screenshots use sample data. Select an image to enlarge it.

Drag the pet or the quota panel header to move it. Select the triangle next to the task count to [expand the task list](images/windows-expanded-en.png) or collapse it. **×** hides the quota panel. Right-click the pet to show it again.

- **5H / 7D** show remaining quota and time to reset. Pro 100, 200 and 500 use the limits reported for your account.
- **Reset ×N** shows available resets. It cannot redeem one. `--` means unknown. `×0` means none remain.
- **Task activity** shows recent Codex tasks on this computer. It excludes other devices and ordinary ChatGPT chats. Approval and completion alerts refresh even when the list stays the same.

### Choose what stays on the desktop

- **[Quota only](images/windows-compact-en.png).** Collapse the task list to keep the task count, quota and reset times in view.
- **[Pet only](images/windows-pet-only-en.png).** Hide both panels to keep just the animated character. Right-click the pet to show either panel again.
- **Weekly-only Pro plans.** The 5H row explains that usage counts toward the weekly limit. In this example, 23% of the weekly quota remains.

<p align="center">
  <a href="images/windows-pro-en.png"><img src="images/windows-pro-en.png" width="488" alt="Pro 100 with a weekly limit only, no separate 5H limit and 23% left for 7D"></a>
</p>

[More animations and the sprite atlas](PREVIEW.en.md#animations)

## Switch languages

Right-click the pet and choose **语言 / Language** → **English** or **简体中文**. The check mark shows the current language. Switching takes effect immediately and preserves your position, panels and running tasks.

| Right-click menu | Language selection |
| :---: | :---: |
| <a href="images/windows-context-en.png"><img src="images/windows-context-en.png" width="320" alt="Windows context menu with the language option between Display and User guide"></a> | <a href="images/windows-language-en.png"><img src="images/windows-language-en.png" width="205" alt="Language submenu with English selected"></a> |

Since v0.3.3, the Windows EXE and script editions, macOS and Linux support both languages. The Windows setup and removal wizards have a language switch at the top. The Mac installer also lets you switch languages. The native artwork pack has no menu. Session titles, system messages and single-language release notes keep their original wording.

## Troubleshooting

If tasks stay idle or quota stops refreshing, right-click the pet and select **Run diagnostics**. Check your Codex sign-in, data service, task activity and quota. For update timeouts, check GitHub access. Mac diagnostics also show the last update check. After a fix, select **Check again**.

In the Windows EXE, use **Display** to hide titles, set the scale to 80%, 100% or 120%, or enable completion notifications. The script edition supports title privacy and scaling. On Mac, use the matching menu items.

Tasks and quota refresh independently. If a task query times out, the app retries and keeps the last quota reading. Use **Reconnect data service** (the data bridge on Mac) to retry without quitting Codex.

<p align="center">
  <a href="images/windows-diagnostics-en.png"><img src="images/windows-diagnostics-en.png" width="740" alt="Ten diagnostic checks including the Codex desktop app, tasks, quota and GitHub"></a>
</p>

**Copy report** excludes conversation titles, account identifiers, personal paths and quota values. Review it before sharing. The app never sends it automatically. Keep login files, raw logs and task caches private. [Privacy and local data](PRIVACY.md#english)

## Installation

Keep Codex running and signed in. Choose **Close pet** on the old copy and keep its folder and settings. Windows copies share settings and only one can run at a time. [Setup guide](BEGINNER.md#english)

Windows setup, updates and removal need .NET Framework 4.8 on x64 or 4.8.1 on ARM64. For portable use, extract the ZIP into a new folder, keep `runtime` and open `YanXiaoBei.exe`. For scripts, run `windows-companion/Start.vbs`.

### First Windows installation

Select **Browse** to choose a folder. Choose whether to start with Codex and create a desktop shortcut, then select **Install**.

### Bring your Windows settings over

When Setup finds previous settings, it shows whether startup with Codex is enabled. Select **Start this copy with Codex** to use the installed app for automatic startup. After installation, select **Launch now** or open the app from the Start menu. Check the position and both panels.

| First installation | Existing settings | Installation complete |
| :---: | :---: | :---: |
| <a href="images/windows-install-en.png"><img src="images/windows-install-en.png" width="298" alt="First installation with options for location, startup with Codex and a desktop shortcut"></a> | <a href="images/windows-migrate-en.png"><img src="images/windows-migrate-en.png" width="298" alt="Setup detects existing settings and startup with Codex, with a dedicated folder selected on drive D"></a> | <a href="images/windows-installed-en.png"><img src="images/windows-installed-en.png" width="298" alt="Installation complete with the option to launch YanXiaoBei now"></a> |

### Moving a Windows installation

Use Setup to choose an empty folder on a local fixed drive (up to 172 characters). Selecting `D:\` fills in `D:\BJUT-YanXiaoBei`. Rerun Setup to move the app, keeping settings and leaving unrelated files in place. For 0.3.0, use Setup only and leave the old folder in place until the move.

From 0.3.1, you can also turn off startup with Codex, wait at least three seconds, close the pet and move the entire folder. Open `YanXiaoBei.exe` at its new location and restore startup if needed.

### macOS and Linux

- **macOS 13+** — Check your chip in About This Mac. Open the matching DMG or ZIP. Drag `BJUT YanXiaoBei.app` to `/Applications` or `~/Applications`, or choose a writable folder in the installer. Launch at login and visibility while Codex runs are separate settings. The menu bar icon brings the pet back. [Intel Mac support dates](https://help.openai.com/en/articles/20001756-end-of-intel-mac-support-for-chatgpt-and-codex)
- **Moving or upgrading on Mac** — Quit the app, move the whole app on the same volume and reopen it. For another volume, follow the [Mac migration guide](MACOS.md#english). To upgrade manually, quit the old app, keep it in place and use the upgrade option in the new DMG. Back up home-built 0.2.12 apps first.
- **Ubuntu 22.04 / 24.04 and Debian (x64 or ARM64)** — Use X11 or XWayland, Python 3 and a session that permits Electron’s sandbox. Without a desktop client, use a compatible signed-in Codex CLI. Verify and extract the archive. Run `./yanxiaobei` or install for your account with `./install.sh --lang en`.

## Updates

> **Windows script users on 0.2.6 or 0.2.7** — Select **暂时忽略** (Not now). Do not click **立即更新** (Update now). Extract the [offline repair kit](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.3.3.zip) outside the old folder. Keep the inner ZIP intact. Close the pet, run `Repair.cmd en` for English and select the old folder containing `VERSION.txt`, `Update.vbs` and `Uninstall.vbs`.

| Current edition | How to upgrade |
| --- | --- |
| Windows scripts 0.2.8–0.2.12 or 0.3.0–0.3.2 | Choose **检查更新** (Check for updates) or run `Update.vbs`. Keep using `Start.vbs` after the update. To switch to EXE, keep your settings and run Setup. |
| Windows EXE or installed Mac app, 0.3.0–0.3.2 or 0.3.0-rc.1 to rc.3 | Choose **检查更新** (Check for updates), confirm the version and select **立即更新** (Update now). Keep the app and its settings in place. |
| Windows beta.3 or installed Mac beta.4 | Check for updates first. Upgrade manually if none is offered. |
| Windows beta.1 or beta.2 | Close the pet and run Setup or extract the new portable ZIP into a fresh folder. |
| Linux | Check the release page, quit the pet, verify the matching archive and extract it into a fresh folder. Run `./install.sh` or launch the new portable copy. |

Windows updates keep the current architecture. To switch from x64 to native ARM64 on Windows 11 on Arm, quit the pet, keep your settings and run ARM64 Setup.

Windows and Mac show up to five distinct highlights, starting with fixes, additions and improvements. Stable builds offer newer stable releases only. Release candidates can also offer later candidates. If a portable folder still shows an old version, check **Run diagnostics**.

Review the version and summary before updating. Version 0.3.4 and 64% progress are examples. See the [latest stable release](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/latest) for the available version.

Keep Codex running. You can cancel the download. After verification, the pet restarts automatically. Portable copies stay portable.

| Review the update | Download and verify |
| :---: | :---: |
| <a href="images/windows-update-en.png"><img src="images/windows-update-en.png" width="446" alt="Example update prompt showing the version, summary and Update now button"></a> | <a href="images/windows-download-en.png"><img src="images/windows-download-en.png" width="380" alt="Example download at 64% with a cancel button"></a> |

Windows and Mac try a second query if GitHub has not responded after 2.5 seconds. For failures, check diagnostics or visit [Releases](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases). [Update walkthrough](PREVIEW.en.md#checking-for-updates-and-downloading) · [rc.2 release notes](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0-rc.2)

## Removal

**Windows** — Close the pet and go to **Settings → Apps → Installed apps → YanXiaoBei → Uninstall**. To remove a portable copy, turn off startup with Codex, wait three seconds and quit before deleting its folder. For scripts, run `Uninstall.vbs`.

Check the uninstall path. Settings are kept by default. Leave **Also delete settings shared with older copies** unchecked if you use another copy. Review the result and select **Finish**.

| Review uninstall options | Settings retained |
| :---: | :---: |
| <a href="images/windows-uninstall-en.png"><img src="images/windows-uninstall-en.png" width="384" alt="Uninstall with the option to delete shared settings left unchecked"></a> | <a href="images/windows-removed-en.png"><img src="images/windows-removed-en.png" width="384" alt="Uninstall complete, the installed app was removed and settings were kept"></a> |

### Switching copies

Since 0.3.1, uninstalling a Windows app removes only the registered copy, its shortcuts and its own startup entry. It leaves other startup entries alone and never restarts the old pet.

Opening another copy preserves the current startup entry. From 0.3.2, right-click the target EXE and select **Start this copy with Codex** when another copy owns startup. For scripts and older builds, turn startup off, wait at least three seconds and turn it on again on the desired copy.

- **macOS** — Use the uninstall action from the pet or the menu bar. Settings are kept by default. Check your login items after switching back to an older copy.
- **Linux** — Quit the pet and run `~/.local/share/BJUT-YanXiaoBei/uninstall.sh`. Personal settings are kept by default.
- **Native artwork** — Switch pets in the host, then remove only `bjut-yanxiaobei` from its pets folder.

[Getting started](BEGINNER.md#english) · [Installation guide](INSTALL.en.md) · [Removal screens and history](PREVIEW.en.md#windows-removal) · [FAQ](FAQ.en.md) · [Changelog](CHANGELOG.en.md)

[Architecture](ARCHITECTURE.en.md) · [Release checklist](RELEASE.en.md)

---

YanXiaoBei is an independent project with no official affiliation with OpenAI, Beijing University of Technology or the character’s rights holders. The [MIT license](../LICENSE.md) covers the code. The character artwork is excluded.
