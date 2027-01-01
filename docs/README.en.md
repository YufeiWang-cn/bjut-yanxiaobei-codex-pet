# BJUT YanXiaoBei · Codex Pet

[简体中文](../README.md) · **English**　|　[Stable release](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) · [Getting started](BEGINNER.md#english) · [Troubleshooting](#troubleshooting)

See which Codex tasks are running, which need your approval and how much quota you have left, all from a corner of your desktop.

**Since v0.3.3, the enhanced editions support English and Simplified Chinese.** Right-click the pet → [语言 / Language](#switch-languages) → **English** or **简体中文**. The change takes effect immediately and is saved for your next launch. The native artwork pack has no language menu.

<p align="center">
  <a href="images/hero-en.png"><img src="images/hero-en.png" alt="YanXiaoBei with one Codex task awaiting approval, one running, 82% left for 5H and 64% left for 7D"></a>
</p>

[Downloads](#downloads) · [Tasks and quota](#tasks-and-quota) · [Switch languages](#switch-languages) · [Diagnostics](#troubleshooting) · [Installation](#installation) · [Updates](#updates) · [Removal](#removal)

## Downloads

The **enhanced app** reads activity and quota from Codex on this computer. Choose an installer for daily use or extract the entire portable ZIP to a new folder. Both include their runtime. To use the character alone in a compatible Codex client, choose the [native artwork pack](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-native.zip).

Download [v0.3.3](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) for your operating system and processor. Each Linux archive includes both the installer and the portable app.

| Platform | Installer | Portable | Verification |
| --- | --- | --- | --- |
| Windows 10 / 11 x64 | [Setup.exe](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-x64-Setup.exe) | [Windows ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-x64.zip) | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt) |
| Windows 11 ARM64 | [Setup.exe](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-arm64-Setup.exe) | [Windows ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-arm64.zip) | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt) |
| macOS 13+ · Apple silicon | [arm64 DMG](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.dmg) | [arm64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.zip) | [DMG checksum](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-arm64.dmg.sha256) |
| macOS 13+ · Intel | [x64 DMG](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.dmg) | [x64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.zip) | [DMG checksum](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos-0.3.3-x64.dmg.sha256) |
| Linux x64 | [x64 TAR.GZ](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-x64.tar.gz) · run `./install.sh` | Same archive · `./yanxiaobei` | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-x64.tar.gz.sha256) |
| Linux ARM64 | [arm64 TAR.GZ](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-arm64.tar.gz) · run `./install.sh` | Same archive · `./yanxiaobei` | [SHA256](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-arm64.tar.gz.sha256) |

Verify your download against [SHA256SUMS.txt](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt). The Windows binaries are unsigned. The macOS app has an ad hoc signature and has not been notarized by Apple. Keep your system protections enabled.

Other downloads include the [Windows script edition](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-windows.zip), [macOS source](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-macos.zip) and [full source archive](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-codex-pet.zip).

The prebuilt apps include Node.js. The Windows script edition needs Node.js 22 or later. Building the Mac app from source requires Node.js 22.12 or later and npm. For the native artwork, place the inner `bjut-yanxiaobei` folder in `%USERPROFILE%\.codex\pets` on Windows or `~/.codex/pets` on macOS, or under `pets` in your custom `CODEX_HOME`. Refresh the pet list in Codex and select YanXiaoBei.

**Upgrading an older version?** [Find your upgrade path](#updates). On Windows script versions 0.2.6 and 0.2.7, choose **暂时忽略** (Not now) and use the offline repair kit. Avoid **立即更新** (Update now) on those versions.

## Tasks and quota

Drag the pet to move it. Right-click to show or hide either panel, adjust the scale or hide task titles. Select a task to open its conversation in a compatible desktop client. A task waiting for your approval takes priority over a running task. Deleted or archived sessions disappear once Codex confirms the change.

| Idle | Thinking | Waiting for approval | Done | Error |
| :---: | :---: | :---: | :---: | :---: |
| ![Idle](animations/idle.gif) | ![Thinking](animations/running.gif) | ![Waiting for approval](animations/waiting.gif) | ![Done](animations/review.gif) | ![Error](animations/failed.gif) |

<p align="center">
  <a href="images/windows-panel-en.png"><img src="images/windows-panel-en.png" width="488" alt="YanXiaoBei is thinking. Windows ARM64 is running and README is done. The five-hour quota has 72% left and the weekly quota has 56% left."></a>
</p>

<p align="center">Windows EXE with sample tasks and quota. Select a screenshot to view it at full size.</p>

The panels, wizards, diagnostics and update screens on this page were rendered off screen using the actual interface with sample data. Select the triangle next to the task count to collapse or expand the list. Drag the character or the quota panel header to move it. **×** hides the panel. With a compatible desktop client, double-click the character to bring Codex to the front. If you only use the CLI, open the conversation in your terminal.

- **5H and 7D** show remaining quota and time to reset. For a weekly-only plan, usage still counts toward the weekly limit even though there is no separate five-hour limit.
- **Reset ×N** shows how many resets are available. It cannot redeem one. `--` means the value is unknown. `×0` means none remain.
- The task panel shows recent local Codex activity. Ordinary ChatGPT conversations and tasks on other devices are outside its scope.

Pro 100, 200 and 500 show the quota windows returned for your account. Since 0.3.3, the app reuses task sorting and counts while the list is unchanged. Approval and completion alerts still refresh.

**When a task needs approval**, it appears above running tasks. Select **Review changes** to return to that conversation while the tests keep running.

<p align="center">
  <a href="images/windows-expanded-en.png"><img src="images/windows-expanded-en.png" width="488" alt="Review changes is waiting for approval while Run tests is running"></a>
</p>

**macOS and Linux** share the same task panel. Here it shows the package check and the user guide update running together.

<p align="center">
  <a href="images/macos-electron-en.png"><img src="images/macos-electron-en.png" width="500" alt="The macOS and Linux panel with two tasks running, 77% left for 5H and 50% for 7D"></a>
</p>

### Choose what stays on the desktop

**Quota only.** Collapse the task list to keep the task count, quota and reset times in view.

<p align="center">
  <a href="images/windows-compact-en.png"><img src="images/windows-compact-en.png" width="488" alt="With the task list collapsed, the quota panel still shows 5H and 7D percentages and reset times"></a>
</p>

**Weekly-only Pro plans.** The 5H row explains that usage counts toward the weekly limit. In this example, 23% of the weekly quota remains.

<p align="center">
  <a href="images/windows-pro-en.png"><img src="images/windows-pro-en.png" width="488" alt="Pro 100 with a weekly limit only, no separate 5H limit and 23% left for 7D"></a>
</p>

**Pet only.** Hide both panels to keep just the animated character. Right-click the pet to show either panel again.

<p align="center">
  <a href="images/windows-pet-only-en.png"><img src="images/windows-pet-only-en.png" width="172" alt="YanXiaoBei thinking with both panels hidden"></a>
</p>

[More animations and the sprite atlas (Chinese captions)](PREVIEW.md#动画动作)

## Switch languages

Right-click the pet and open **语言 / Language**. The menu label stays in both languages so you can always find it.

<p align="center">
  <a href="images/windows-context-en.png"><img src="images/windows-context-en.png" width="424" alt="Windows context menu with the language option between Display and User guide"></a>
</p>

Select **English** or **简体中文**. The check mark shows your current choice.

<p align="center">
  <a href="images/windows-language-en.png"><img src="images/windows-language-en.png" width="210" alt="Language submenu with English selected"></a>
</p>

The Windows EXE and script editions, macOS and Linux remember your choice. The Windows installation and removal wizards and the Mac installer have their own language buttons. Switching keeps your window position, open panels and running tasks. Session titles, system messages and release notes available in just one language stay in their original language.

## Troubleshooting

If tasks stay idle or quota stops refreshing, choose **Run diagnostics**. Check your Codex sign-in, data service and task activity, then reconnect and refresh. Check GitHub access for update timeouts. Review the report before sharing. Keep login files, raw logs and task caches private.

In the Windows EXE, open **Display** to hide titles, select 80%, 100% or 120% scale, or enable completion notifications. The script edition offers title privacy and scaling. On Mac, use the corresponding menu items.

Tasks and quota refresh independently. If the task list times out, the pet retries while keeping your last quota reading. Choose **Reconnect data service** to retry without quitting Codex. On Mac, reconnect the data bridge. Diagnostics also shows the most recent Mac update check.

<p align="center">
  <a href="images/windows-diagnostics-en.png"><img src="images/windows-diagnostics-en.png" width="740" alt="Ten diagnostic checks including the Codex desktop app, tasks, quota and GitHub"></a>
</p>

After making changes, select **Check again**. **Copy report** excludes conversation titles, account identifiers, personal paths and quota values. Review the report before sharing. The app does not send it for you. [Privacy and local data](PRIVACY.md#english)

## Installation

Sign in to Codex first. Close the old pet and keep its settings before installing another copy. Read the [step-by-step guide](BEGINNER.md#english) for platform requirements.

- **Windows 10 or 11 x64 and Windows 11 ARM64** — Match the package to your processor. Setup, updates and removal need .NET Framework 4.8 on x64 or 4.8.1 on ARM64. Choose a dedicated folder on a fixed drive. Selecting a drive root adds `BJUT-YanXiaoBei`. Rerun Setup to move an installation. For portable use, extract the ZIP, keep the `runtime` folder and open `YanXiaoBei.exe`. The script edition needs Node.js 22 or later and starts from `windows-companion/Start.vbs`.

### First Windows installation

Keep Codex running and close the old pet with **Close pet**. Use the button at the top of Setup to change languages. Select **Browse** to choose a folder, then choose whether to start with Codex and create a desktop shortcut.

<p align="center">
  <a href="images/windows-install-en.png"><img src="images/windows-install-en.png" width="502" alt="First installation with options for location, startup with Codex and a desktop shortcut"></a>
</p>

### Bring your Windows settings over

If Setup detects your existing settings, it shows whether startup with Codex is enabled. In this example it is on. Leave **Start this copy with Codex** checked to hand startup over to the installed app.

<p align="center">
  <a href="images/windows-migrate-en.png"><img src="images/windows-migrate-en.png" width="502" alt="Setup detects existing settings and startup with Codex, with a dedicated folder selected on drive D"></a>
</p>

**Installation complete.** Select **Launch now**, or open the app later from the Start menu. Check the position and both panels after launch.

<p align="center">
  <a href="images/windows-installed-en.png"><img src="images/windows-installed-en.png" width="502" alt="Installation complete with the option to launch YanXiaoBei now"></a>
</p>

### Moving a Windows installation

Setup accepts a dedicated folder on a local fixed drive, up to 172 characters. Pick a drive root like `D:\` to use `D:\BJUT-YanXiaoBei`. Rerun Setup to move the app and leave unrelated files in place. For 0.3.0, use Setup and keep the original folder in place until the move. For 0.3.1 or later, you can also turn off startup with Codex, wait three seconds, close the pet and move the entire folder. Open `YanXiaoBei.exe` at its new location and turn startup back on. Only one enhanced copy can run at a time. Windows copies share your settings.

### macOS and Linux

- **macOS 13 or later** — In About This Mac, check whether you have Apple silicon or Intel. Open the matching DMG or app ZIP and install the whole app in a writable folder. Launch at login and visibility while Codex runs are separate settings. Check the [host and CLI support dates for Intel Macs](https://help.openai.com/en/articles/20001756-end-of-intel-mac-support-for-chatgpt-and-codex).
- **Ubuntu 22.04, Ubuntu 24.04 and Debian on x64 or ARM64** — Use X11 or XWayland, Python 3 and a session that permits Electron’s sandbox. If the desktop client is unavailable, use a compatible signed-in Codex CLI. Verify the archive with its matching checksum, extract it, then run `./yanxiaobei` or install for your account with `./install.sh --lang en`.

On Mac, drag the entire app to `/Applications` or `~/Applications`, or use the folder chooser in the installer. To move it on the same volume, quit, move the whole app and reopen it there. For another volume, follow the [Mac migration guide](MACOS.md#english). For a manual upgrade, quit the old app and use the upgrade option in the new DMG. Back up home-built 0.2.12 apps first. The menu bar icon brings the pet back.

## Updates

> **Windows script users on 0.2.6 or 0.2.7** — Select **暂时忽略** (Not now). Do not click **立即更新** (Update now). Extract the [offline repair kit](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.3.3.zip) outside the old folder. Keep the inner ZIP intact. Close the pet, run `Repair.cmd en` for English and select the old folder containing `VERSION.txt`, `Update.vbs` and `Uninstall.vbs`.

On Windows 0.3.0–0.3.2, script editions 0.2.8–0.2.12 and installed Mac apps, choose **检查更新** (Check for updates). Confirm the target and select **立即更新** (Update now). Keep your settings. Once the app restarts, right-click the pet and choose **语言 / Language** → **English**. To switch from scripts to EXE or from x64 to native ARM64 on Windows 11 on Arm, quit the pet and run the matching Setup manually.

For Linux, check the release page, quit the pet, verify and extract the matching archive in a fresh directory, then run `./install.sh` again or launch the new portable copy.

Windows EXE and installed Mac release candidates rc.1–rc.3 can also check for the stable release. For Windows beta.3 and installed Mac beta.4, try checking first and upgrade manually if there is no offer. Windows beta.1 and beta.2 need a fresh Setup or a newly extracted portable ZIP. Windows updates keep your current architecture. To open the script updater directly, run `Update.vbs`. Updating in place keeps the script edition and its `Start.vbs` launcher.

Windows and Mac show up to five distinct highlights, starting with fixes, additions and improvements. Stable builds offer newer stable releases only. Release candidates can also offer later candidates. If a portable folder still has the old version in its name, use **Run diagnostics** to confirm the installed version.

**Update prompt.** Review the new version and summary before choosing **Update now**. Version 0.3.4 and the 64% download progress below are examples. Check the [latest stable release](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/latest) for the available version.

<p align="center">
  <a href="images/windows-update-en.png"><img src="images/windows-update-en.png" width="590" alt="Example update prompt showing the version, summary and Update now button"></a>
</p>

**Download and verification.** Keep Codex running. You can cancel during the download. After verification, the pet restarts automatically. A portable copy stays portable.

<p align="center">
  <a href="images/windows-download-en.png"><img src="images/windows-download-en.png" width="538" alt="Example download at 64% with a cancel button"></a>
</p>

Since 0.3.1, Windows and Mac try a second query if GitHub has not responded after 2.5 seconds. For failures, check diagnostics or visit [Releases](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases). [Earlier update flow (in Chinese)](PREVIEW.md#检查更新与下载) · [rc.2 release notes](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0-rc.2)

## Removal

- **Windows** — Close the pet and uninstall it through Settings → Apps. Keep personal settings if you still use another copy. Since 0.3.1, uninstalling the registered copy leaves other copies in place and does not restart an old pet. For portable use, turn off **Start with Codex**, wait three seconds and quit before removing the portable folder. For scripts, run `Uninstall.vbs`.

**Check the removal location.** The language switch is at the top of the uninstaller. Leave **Also delete settings shared with older copies** unchecked to keep your preferences.

<p align="center">
  <a href="images/windows-uninstall-en.png"><img src="images/windows-uninstall-en.png" width="502" alt="Uninstall with the option to delete shared settings left unchecked"></a>
</p>

**Uninstall complete.** Check the message about your personal settings before you select **Finish**.

<p align="center">
  <a href="images/windows-removed-en.png"><img src="images/windows-removed-en.png" width="502" alt="Uninstall complete, the installed app was removed and settings were kept"></a>
</p>

### Switching copies

Uninstalling the registered Windows app removes its shortcuts and turns off its own startup entry. An entry that already points to a different copy stays in place. Launching another copy leaves the existing entry alone. From 0.3.2, right-click the target EXE and select **Start this copy with Codex** if a different copy owns startup. For scripts and older builds, turn startup off, wait at least three seconds and turn it on again from the desired copy.

- **macOS** — Use the uninstall action from the pet or the menu bar. You can keep your settings. Check your login items after switching back to an older copy.
- **Linux** — Quit the pet and run `~/.local/share/BJUT-YanXiaoBei/uninstall.sh`. Personal settings are kept by default.
- **Native artwork** — Switch pets in the host, then remove only `bjut-yanxiaobei` from its pets folder.

[Getting started](BEGINNER.md#english) · [Installation guide (in Chinese)](INSTALL.md) · [Earlier uninstall behavior (in Chinese)](PREVIEW.md#windows-卸载) · [FAQ (in Chinese)](FAQ.md) · [Changelog (in Chinese)](../CHANGELOG.md)

---

YanXiaoBei is an independent project with no official affiliation with OpenAI, Beijing University of Technology or the character’s rights holders. The [MIT license](../LICENSE.md) covers the code. The character artwork is excluded.
