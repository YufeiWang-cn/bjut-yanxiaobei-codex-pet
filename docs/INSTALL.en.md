# Installation and use

[简体中文](INSTALL.md) · **English**

[Home](README.en.md) · [Setup guide](BEGINNER.md#english) · [Language menu](PREVIEW.en.md#switch-languages) · [中文界面](PREVIEW.md#切换语言)

Since v0.3.3, right-click the enhanced pet and choose **语言 / Language → English** or **简体中文**. Simplified Chinese is the default. Changes take effect immediately and persist across launches. Native artwork has no separate menu.

From 0.3.2, use **Display** on Windows EXE to set scale, hide titles or enable system completion notifications. If switching startup fails, check the original entry. Reopen the previous copy or sign in to Windows again if needed. Restoring a shortcut does not force a stopped watcher to restart.

For your first installation, follow the setup guide or double-click `START-HERE.html` in the extracted folder. The details below are optional. No prior knowledge of PATH, CLI tools or PowerShell is necessary.

## Choose an edition

Switching languages preserves position, panels and active tasks. Session titles, single-language release notes and system messages keep their original wording.

Use x64 on Intel or AMD computers running Windows 10 or 11. On Windows 11 ARM64 choose Setup or ZIP with `win-arm64` in its name. Installation, updates and removal need .NET Framework 4.8 on x64 or 4.8.1 on ARM64. Existing x64 copies keep updating as x64. To move to native ARM64, quit the pet and run ARM64 Setup manually, keeping your preferences.

Choose native artwork to change the appearance of the Codex pet. For quota and task activity use the enhanced app for Windows, macOS or [Linux](#linux).

The [stable release](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) includes x64 and ARM64 downloads and checksums for all three platforms, plus Windows scripts and Mac source. On Windows EXE or an installed Mac app running 0.3.0–0.3.2 or 0.3.0-rc.1 through rc.3, choose **Check for updates**, confirm the target version and select **Update now**. No prior uninstall is required.

[Installation and removal screens](PREVIEW.en.md) · [Mac installation, upgrades and builds](MACOS.md#english). The PowerShell and VBS commands below apply to Windows only.

## Native artwork

### Manual installation

Use this folder layout by default.

```text
Windows: %USERPROFILE%\.codex\pets\bjut-yanxiaobei\
macOS:   ~/.codex/pets/bjut-yanxiaobei/

bjut-yanxiaobei/
├── pet.json
└── spritesheet.webp
```

If `CODEX_HOME` is set, use `pets/bjut-yanxiaobei/` underneath it. Copy only the inner artwork folder. Avoid an extra nested directory with the same name.

The artwork format and installation script were verified on Windows. The Mac path assumes a host supporting the same local v2 format. It has not been verified on physical Mac hardware for this release.

Refresh **Pets** in the supported desktop client's settings. Select **BJUT 燕小北** and use `/pet` or the menu to show or hide it. Labels may vary with client version. See [Pets](https://learn.chatgpt.com/docs/pets).

Keep the transparent WebP atlas at 1536 × 2288, 8 × 11 cells, `spriteVersionNumber: 2`. Avoid cropping it or uploading the local pack as a web custom pet.

### Windows installer script in the full repository archive

Open PowerShell at the repository root.

```powershell
# First install
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Install-CodexPet.ps1

# Back up an existing copy before overwriting the two artwork files
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Install-CodexPet.ps1 -Force

# Preview changes
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Install-CodexPet.ps1 -WhatIf
```

Use `-CodexHome 'your Codex data directory'` for a custom path. The script leaves the client and other pets alone.

### Remove the artwork

Switch to another pet or hide it first. Run `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Uninstall-CodexPet.ps1 -Confirm:$false` and refresh the list. Add `-RemoveBackups` to remove backups made by this installer, or `-WhatIf` for a preview. Codex preferences, account and other pets stay intact.

## Windows EXE

On Windows 11 ARM64 choose [ARM64 Setup](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-arm64-Setup.exe) or [ARM64 ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-arm64.zip). On x64 choose [Setup](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-x64-Setup.exe) or the [portable ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/YanXiaoBei-0.3.3-win-x64.zip). These executables are unsigned. Confirm the source and verify against [SHA256SUMS.txt](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/SHA256SUMS.txt). Both architectures bundle .NET 10 and Node.js. Updates and removal also use Windows PowerShell 5.1 for temporary file cleanup.

1. Leave Codex open and close the old pet from its menu. Script updates keep the script edition. Moving to EXE requires one manual installation.
2. On x64, run `YanXiaoBei-0.3.3-win-x64-Setup.exe` and review startup and shortcut options. For portable use, extract the full matching ZIP into its own folder and double-click `YanXiaoBei.exe`. Choose one method.
3. Position, panel settings and startup choice share `%LOCALAPPDATA%\BJUT-YanXiaoBei` for the current user. Keep old programs and preferences. After upgrading, verify startup in the menu and version in diagnostics.
4. Choose **Check for updates → Update now** when a newer stable build appears. Installed and portable copies use the same Setup and `SHA256SUMS.txt`. Each updates its own files. `Update.vbs` is for scripts only.
5. Quit the installed app and select YanXiaoBei in **Settings → Apps → Installed apps** to remove it. Preferences stay by default. Before removing a portable copy that starts with Codex, disable startup, wait at least three seconds and quit.

From rc.3, trying another EXE preserves a valid startup entry. From 0.3.2, right-click the target EXE pet and choose **Start this copy with Codex** when another valid entry exists. For scripts and older versions, disable startup, wait at least three seconds and enable it again on the desired copy. If the previous EXE has definitely moved from a local fixed drive, starting the new copy can repair the stale entry.

**From 0.3.1**, uninstall removes the registered app and shortcuts and disables its startup. It leaves other script or portable startup entries alone. Keeping settings never restores or launches an older pet. To return to an older copy, open it manually and enable startup if desired. See [FAQ](FAQ.en.md) for historical behavior.

### Change the Windows installation folder

- **Move with Setup** — Close the pet. Setup 0.3.1 or later defaults to the last registered location. Use **Browse** to choose an empty dedicated folder on a local fixed drive, or enter an absolute path of up to 172 characters. Choosing or entering `D:\` or `D:/` fills in `D:\BJUT-YanXiaoBei`. The relative path `D:` is invalid. An explicit folder such as `D:\Apps\燕小北` stays as entered. Check startup and shortcuts, then install. Setup moves known files and keeps settings. Other files stay behind. For 0.3.0, use newer Setup with the original copy still in place.
- **Move 0.3.1 or later manually** — Turn off startup with Codex, wait at least three seconds and quit. Move the entire folder including `.yanxiaobei-install`, `Uninstall.exe` and subdirectories. Open `YanXiaoBei.exe` at the new location, check Start menu and desktop shortcuts and restore startup if needed. Updates and uninstall verify the actual path. You can run `Uninstall.exe` in the new folder even before the first launch.
- **Already moved or copied** — Start the complete moved copy without reinstalling. Registration repairs itself only when the marker matches and the original path is gone. Check both locations before overwriting anything if two copies remain. Portable copies need no installation.
- **Missing installation or marker** — Confirm the original is gone, choose an empty folder in the latest Setup and confirm reinstallation. Leftovers remain. Once registration is rebuilt, a recovered old copy cannot take over.

## Windows script edition

### Requirements

- A WPF-capable Windows desktop. Targets are Windows 10 and 11. Check your particular build.
- A working, signed-in Codex desktop client.
- [Node.js](https://nodejs.org/en/download) 22 or later on PATH. Tests used 24.19.0.
- Windows PowerShell 5.1 for the default launcher or PowerShell 7 for manual startup.
- A working Codex executable. The pet prefers the desktop client's local CLI and also supports `CODEX_EXE` or `codex` on PATH.

Scripts bundle no Node.js, Codex, account or access token. No third-party npm packages or `npm install` are needed.

### Install and launch

1. Extract the full project or Windows archive into a permanent folder.
2. Sign in to Codex and confirm a task works. Close older private YanXiaoBei copies from their menu. They share the single-instance lock.
3. In `windows-companion` double-click `Start.vbs`. It launches PowerShell without leaving a terminal.
4. If connection fails, read the message. **`Start-Debug.cmd` intentionally keeps its terminal open** for errors.

Each `Codex` row represents a local Codex task. Ordinary ChatGPT chats are excluded. Without Codex activity the pet idles. From 0.2.5 it looks for running top-level tasks in recent local sessions even if the usual desktop logs are missing.

If Windows Script Host or VBScript is disabled, use an open PowerShell window and leave it open during a manual run.

```powershell
# From the repository root
powershell -NoProfile -ExecutionPolicy Bypass -STA -File .\windows-companion\Launch.ps1

# With PowerShell 7 installed
pwsh -NoProfile -ExecutionPolicy Bypass -STA -File .\windows-companion\Launch.ps1
```

The execution-policy option applies to this process only. Follow organizational policy and keep system protections enabled.

### Start with Codex on first launch

Downloading and extracting the ZIP runs nothing. On first launching `Start.vbs` in a new profile with Node.js available, the pet creates a Windows login entry for the current user. At the next sign-in a lightweight watcher waits for a Codex desktop window before launching the pet. It leaves Codex startup and client files alone. After all Codex windows and GUI processes exit, the pet closes within about one second regardless of the startup switch. Existing startup choices are respected.

Uncheck startup with Codex from the context menu to stop the watcher and login entry. Recheck to restore them. After you close the pet manually, the watcher waits for a new Codex session. The guide entry opens offline help.

You can also use these commands at the repository root.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\windows-companion\Configure-Autostart.ps1 -Enable
powershell -NoProfile -ExecutionPolicy Bypass -File .\windows-companion\Configure-Autostart.ps1 -Disable
```

Before moving a script folder, disable startup. Launch from the new path and enable it again. The default shortcut is `BJUT-YanXiaoBei-Codex.lnk`. Disable previous private startup entries yourself during migration because the installer preserves them.

### Data and updates

Runtime files default to `%LOCALAPPDATA%\BJUT-YanXiaoBei\`.

| File | Purpose |
| --- | --- |
| `bridge-state.json` | Atomically updated quota, task state and diagnostics. May include titles, IDs, local paths and error summaries |
| `badge-position.json` | Position |
| `ui-settings.json` | Quota and task panel preferences |
| `autostart-enabled.flag` | Enabled startup with Codex |
| `autostart-configured.flag` | Records the user's startup decision so an opt-out persists |
| `update-preferences.json` | Ignored GitHub release version |

On standalone Windows scripts 0.2.8–0.2.12 and 0.3.0–0.3.2, choose **Check for updates → Update now** or double-click `Update.vbs` at the root. From 0.2.11, background checks verify the version, SHA-256 and launch files before the pet quits. A failed download or verification leaves it running. `Update.vbs` still asks separately.

From 0.2.12, updates show stage progress and retry brief interruptions. If the official checksum is available and ZIP download fails, choose the same version's local Windows ZIP. Download again if verification fails. The updater waits for the new window to confirm startup and gives the backup location on timeout. If the pet is missing, open Codex and double-click `windows-companion/Start.vbs`. Keep the backup until everything works.

For persistent offline status or stale tasks, choose **Run diagnostics** and then **Check again** after addressing the findings. Windows requests the public GitHub release list. Only **Copy report** writes to the clipboard.

**Windows standalone 0.2.6 / 0.2.7 users should choose “暂时忽略” (skip for now) and avoid “立即更新” (update now).** Extract the [offline repair kit](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.3.3.zip) outside the old folder. Keep the inner ZIP intact. Quit the old pet and double-click `Repair.cmd`. Choose the root containing `VERSION.txt`, `Update.vbs` and `Uninstall.vbs`. Verify the path, then confirm repair to the stable version. The original two launchers and version identify the installation even with a missing core. First back up customized programs and documents with matching names. See [Update troubleshooting](FAQ.en.md).

From 0.2.9, only standalone Windows installations support in-place updates. Git checkouts and full multi-platform archives still check for updates. **Update now** explains the limitation and opens Releases. Update through Git or extract a standalone Windows ZIP into its own folder.

From 0.2.8, the updater backs up and atomically replaces individual files, writing the version last. It retries brief locks and rolls back replacement or cleanup failures. It pauses this installation's watcher and background processes and restores previous startup behavior. If rollback also fails, keep the backup named by the error. Close programs holding files, then restore manually or download again. Leave the folder and core files untouched during the update.

If in-place repair fails, keep the original directory. Extract `bjut-yanxiaobei-windows.zip` from the kit or the standalone Windows download from [Releases](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases) into a new folder. Disable startup in the old pet if possible and quit it. Run `windows-companion/Start.vbs` from the new folder, restoring startup if needed. Keep user data and leave Codex open.

The enhanced app checks GitHub Releases on startup and silently retries once on failure. You can also choose **Check for updates**. From 0.3.1 stable builds query the latest stable release first and try a fallback after 2.5 seconds. Candidates still query the release list. No GitHub token is needed.

Windows queries and downloads support the system proxy and `HTTPS_PROXY` or direct access when no proxy is set. Mac uses the system proxy. Installed Mac apps verify and replace the app. Mac source runs open the release page.

Update summaries prioritize additions, fixes and improvements. Since 0.3.3 they show up to five distinct items. Windows wraps long notes and lets you scroll before selecting **Update now**. Ignoring this version records its number until a newer one appears. Skipping for now saves nothing, so the prompt may return on the next launch. Branch commits never trigger updates. Native artwork cannot change the Codex context menu.

Optional overrides are `NODE_EXE` for Node.js, `CODEX_EXE` for Codex, `CODEX_HOME` for its data and `YANXIAOBEI_DATA_DIR` for the pet's runtime data. Defaults normally suffice.

### Uninstall scripts

1. Double-click `Uninstall.vbs` at the Windows archive root. The menu omits uninstall to prevent accidental removal.
2. **Yes** keeps position, panels, skipped updates and caches in `%LOCALAPPDATA%\BJUT-YanXiaoBei` and removes core files and startup. **No** also clears local preferences and caches. **Cancel** changes nothing.
3. User files and the containing folder stay in place. Remove native artwork separately using the steps above.
4. Mixed source packages retain other platforms and shared docs. Git checkouts and linked directories reject uninstall. Busy empty folders remain with a notice. A locked file produces an error and preserves preferences. Close the locking program and retry. Already removed core files stay removed.

Leave `.codex`, login data, tasks and other pets untouched.

## Linux

Choose [x64 TAR.GZ](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-x64.tar.gz) ([checksum](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-x64.tar.gz.sha256)) or [ARM64 TAR.GZ](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-arm64.tar.gz) ([checksum](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-linux-0.3.3-arm64.tar.gz.sha256)). The same archive supports installation and portable use.

Targets are Ubuntu 22.04, Ubuntu 24.04 and Debian on x64 and ARM64. Use Python 3, an X11 or XWayland graphical session, an Electron sandbox that supports user namespaces and a working signed-in Codex CLI. Headless servers cannot display the pet. Keep sandboxing enabled.

The [Linux desktop support list](https://learn.chatgpt.com/docs/linux/linux-app) includes Ubuntu 24.04 and Debian 13. On Ubuntu 22.04 or without a compatible desktop client, use a signed-in CLI. Check `uname -m`. Choose x64 for `x86_64` or arm64 for `aarch64`.

- Verify the TAR.GZ against its matching `.sha256` and extract it into a fresh folder. Open a terminal there. Run `./yanxiaobei` for portable use, `./install.sh --lang en` for English installation or `./install.sh --lang zh-CN` for Chinese.
- Select your CLI through **Choose Codex CLI…** in the context or tray menu. Installed copies support login startup. Visibility can follow the desktop client or standalone CLI process. Double-click and thread navigation require compatible desktop support.
- Choose **Check for updates** and open the release page when a new version appears. Quit, verify the same architecture's new archive and extract into a fresh folder. Run `./install.sh` again, or launch the portable copy from that folder.
- Quit and run `~/.local/share/BJUT-YanXiaoBei/uninstall.sh` to remove the installed copy. Settings stay in `$XDG_CONFIG_HOME/BJUT-YanXiaoBei/linux.json`, normally `~/.config/BJUT-YanXiaoBei/linux.json`. For portable use, remove only the extracted folder.
