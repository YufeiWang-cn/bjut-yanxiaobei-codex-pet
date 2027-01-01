# Frequently asked questions

[简体中文](FAQ.md) · **English**

[Home](README.en.md) · [Diagnostics, update and removal screens](PREVIEW.en.md) · [Setup guide](BEGINNER.md#english)

If you are new to YanXiaoBei, start with the setup guide. To read it without a Markdown viewer, double-click `START-HERE.html` in the extracted folder.

### How do I change languages?

Right-click the pet and choose **语言 / Language → English** or **简体中文**. Simplified Chinese is the default. The change is immediate and saved. Your position, panels and tasks stay in place. Conversation titles, system messages and release notes available in one language keep their original wording. Windows and Mac also offer a choice during installation. If the menu is missing, check which version is running. Windows scripts and EXEs share the current user's `ui-settings.json`. The host sets the language for native artwork.

### Why is the pet missing or idle on Linux?

Start it in a graphical session with X11 or XWayland. Use the tray icon to bring it back and check visibility while Codex runs in the context menu. Confirm your local Codex CLI works and is signed in, then select its path with **Choose Codex CLI…**. The CLI supplies tasks and quota. Opening a conversation requires a compatible desktop client. See [Linux setup and removal](INSTALL.en.md#linux).

### Do I need both editions?

No. The host loads the native skin. The enhanced app includes its own frames and runs in a separate window. Its quota bubble belongs to that window.

### Why does the native pet have no quota panel?

`pet.json` and the sprite sheet define appearance only. For quota and task activity, choose the enhanced app for Windows, macOS or Linux.

### Does it work on Mac?

YanXiaoBei requires macOS 13 or later. Check your host separately. The [ChatGPT desktop app](https://help.openai.com/en/articles/9275200-downloading-the-chatgpt-macos-app) requires macOS 14 or later. [OpenAI's Intel Mac notice](https://help.openai.com/en/articles/20001756-end-of-intel-mac-support-for-chatgpt-and-codex) lists January 15, 2027 for the desktop apps and Codex CLI. If no compatible desktop app is available, choose a working, signed-in local CLI. Following an app and opening threads still depend on client and protocol support.

The [stable release](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.3) includes Apple Silicon and Intel DMGs, application ZIPs and source code. Developer ID signing, Apple notarization and physical-device login-item checks remain outstanding. A v2-compatible host can load the native artwork directly. See the [Mac guide](MACOS.md#english).

### Will deleted or archived conversations stay in Task activity?

Since 0.2.12, Windows and Mac remove the row, pending approval or completion alert and recalculate totals after confirmation. Switching conversations, closing a window, one failed read or pagination alone never triggers removal. When only local session files are available, allow a few seconds for two consecutive absence checks. Recognition can be delayed if there is neither a usable client event nor a local file.

### How do I investigate missing tasks, stale quota or failed updates?

Right-click the pet and choose **Run diagnostics**. Confirm that Codex is running and signed in. Follow the prompts and select **Check again**. Windows checks access to the GitHub release list. Mac shows the latest check result. If you need help, use **Copy report**, review it and share it yourself. Keep raw logs and `bridge-state.json` private.

### Why does refresh seem unresponsive?

Since 0.3.2, quota requests wait up to 15 seconds and the conversation list up to 90 seconds. Loading many conversations can take time. Quota and local activity continue to refresh.

From 0.3.3, Windows and Mac use the error category returned by the bridge to choose what to retry. Even repeated list timeouts and reconnection preserve the last quota. If only tasks show a retry notice, give automatic recovery time before changing proxy settings.

The pet retries after a timeout and reconnects after repeated timeouts. On Windows choose **Reconnect data service**. On Mac reconnect the data bridge. Leave Codex open. If this fails, inspect the latest quota timestamp, task signals and connection in diagnostics. Refresh cannot force an upstream quota change.

### Why does the pet keep thinking after I finish?

Version 0.2.4 uses each turn's reviewer to distinguish automatic Codex reviews from human requests. Automatic permission reviews stay in progress. Approvals shown to you and questions requiring your answer trigger confirmation after a brief delay of about 1.2 seconds. Approval, rejection or an answer resumes the running state. Completion and interruption have separate final states. Missing reviewer events, logs or changed client formats can affect detection. Quit and reopen the enhanced app after updating. If the issue persists, report the client version, approval time and automatic-review setting. Omit raw logs and session records.

### Why does double-clicking Start.vbs do nothing?

Extract everything. Check Node.js with `node --version` and check for an older or newer running copy. Only one instance can run. Use `Start-Debug.cmd` to see errors. If VBScript is disabled, use the [PowerShell entry point](INSTALL.en.md#windows-script-edition).

### Why does the updater report an unterminated string?

Early 0.2.4 scripts on Windows PowerShell 5.1 sometimes decoded Chinese release notes incorrectly, breaking JSON parsing. Turn off startup with Codex in the old copy, quit it and keep its folder. Extract the [Windows script ZIP](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-windows.zip) into a new folder. Double-click `windows-companion/Start.vbs` and re-enable startup if desired.

### Why does GitHub time out during an update check?

The website and the release query can use different addresses and proxy settings. Try **Check for updates** later. Reinstallation is unnecessary. A download percentage means the version check finished. Remaining time depends on file size and speed.

From 0.3.1, stable builds query the latest stable release first and try a fallback after 2.5 seconds without a result. Windows scripts cross-check the stable redirect against the release feed. Windows EXE and Mac verify platform assets and request manual confirmation if only the feed is available. Candidates also check headers for the checksum and installer. Builds up to 0.3.0 still use the old method.

Shared networks may hit GitHub anonymous request limits even when the website works. Windows scripts support the system proxy and `HTTPS_PROXY`. The Mac app uses the system proxy through Electron. If you only have a browser extension, check whether your proxy software offers a system proxy. Check manually from the menu or visit [Releases](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases). YanXiaoBei never asks for a GitHub token. The artwork pack has no updater.

From 0.3.3, the update window shows up to five distinct highlights, prioritizing fixes, additions and improvements. Read the release notes for all changes and older upgrade steps.

### Why can't I find a release candidate?

Stable builds only offer newer stable releases. Branch commits and test builds do not trigger updates.

From rc.1, rc.2 or rc.3, choose **Check for updates**, confirm compatibility, then **Update now**. After restart check the version in diagnostics. A portable Windows folder may still have the old version in its name.

Windows beta.3 and installed Mac beta.4 can detect a numeric stable release. Neither understands candidate version numbers. Upgrade Windows beta.1 and beta.2 manually.

- **Windows** — Close the old pet from its menu. Run Setup or extract the portable ZIP into a new folder. In-place script updates still start as scripts. See [Installation](INSTALL.en.md).
- **Mac** — Quit the old app and double-click the app inside the new DMG. If it finds one compatible installation, check the location and choose **Upgrade and open**. Back up conflicting copies before deciding which to keep. See the [Mac guide](MACOS.md#english).

### Does trying another EXE change which copy starts at login?

From rc.3, opening another EXE keeps a valid startup entry. From 0.3.2, right-click the desired EXE and select **Start this copy with Codex**. The option appears only when another valid entry exists. For scripts and older versions, disable startup, wait at least three seconds and enable it in the desired copy.

### Can I drag the program to another folder?

**Installed Windows app** — Prefer Setup 0.3.1 or later. Choose an empty, dedicated folder on a local fixed drive or enter an absolute path of up to 172 characters. Selecting `D:\` fills in `D:\BJUT-YanXiaoBei`. A specific folder gets no extra level. Settings survive and unrelated files stay behind. For 0.3.0 use newer Setup with the old app still in place.

- **Moving 0.3.1 or later manually** — Disable startup, wait at least three seconds and quit. Move the entire folder, including `.yanxiaobei-install` and `Uninstall.exe`. Start `YanXiaoBei.exe` at the new location and restore startup if needed. No reinstall is necessary. A second copy cannot take over automatically.
- **Missing folder or marker** — First rule out a previous move. Use current Setup, choose an empty folder and confirm reinstallation. Leftover files stay in place. After registration is rebuilt, a recovered old copy cannot take over. See [Installation](INSTALL.en.md).

**Mac** — Since 0.3.1, use **Choose folder…** to select a writable local folder. Quit, move the entire app in Finder and reopen it. Moves on one volume are detected automatically. Across volumes, confirm the old location is empty and choose **Use current location**. Unconfirmed copies can run temporarily. See the [Mac guide](MACOS.md#english).

### Will uninstalling the Windows app launch an older pet?

**Since 0.3.1, uninstalling never starts an older copy.** It removes the registered app and its shortcuts and disables that copy's startup. Position and panel preferences stay by default. A script or portable copy you chose for startup keeps that setting.

- **An older pet reappeared** — The 0.3.0, rc.2 and rc.3 uninstallers may restore a valid old startup entry when keeping settings. Disable startup in the pet that appears, wait at least three seconds and quit.
- **Switching back** — Launch `windows-companion/Start.vbs` or the portable `YanXiaoBei.exe` manually. Enable startup with Codex if desired.

### Why do my settings look different after an upgrade?

Check that the newly installed copy is running and verify its version in diagnostics. Defaults are `%LOCALAPPDATA%\BJUT-YanXiaoBei` on Windows and `~/Library/Application Support/BJUT-YanXiaoBei/` on Mac. If you used `YANXIAOBEI_DATA_DIR`, confirm both copies use the same path. Settings do not sync across users or systems. Keep configuration files out of public repositories.

Mac tries `mac-settings.json.bak` if the main file fails. If both fail it pauses writes. Quit, back up the originals and check the contents and permissions.

### Why can't the updater remove windows-companion?

The 0.2.6 and 0.2.7 updaters remove the entire core folder. An inherited working directory, bridge, watcher or terminal can keep it busy. From 0.2.8 the updater pauses its own background processes, keeps the folder, replaces files atomically and rolls back on failure. Release genuine file locks before retrying. It leaves unrelated programs running.

The installed version performs the update. Check `VERSION.txt` at the installation root before retrying. Even when updating to a new release, 0.2.6 and 0.2.7 run the old updater.

- **Windows standalone 0.2.6 / 0.2.7** — Select **暂时忽略** (skip for now). Avoid **立即更新** (update now). Download the [offline repair kit](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.3.3.zip). Extract it outside the old folder, leaving the inner ZIP intact. Quit the old pet and run `Repair.cmd`. Choose the root containing `VERSION.txt`, `Update.vbs` and `Uninstall.vbs`. Confirm the path to apply the bundled Windows archive. Missing old core files are supported. Back up local changes to programs and documents with the same names first.
- **No kit or unrecognized old folder** — Extract the Windows ZIP from the kit or a separate download into a fresh folder. If possible, disable startup on the old pet and quit it. Double-click `windows-companion/Start.vbs` in the new folder. Settings and caches live outside the installation. Keep them and leave Codex open.
- **Windows standalone scripts 0.2.8–0.2.12, 0.3.0, 0.3.1 and 0.3.2** — Choose **Check for updates → Update now** or double-click `Update.vbs` next to `VERSION.txt`. From 0.2.11 the pet waits for package verification before quitting.

Updates initiated from 0.2.12 and new offline repair kits verify with .NET. Older updaters missing `Get-FileHash` can use repair or a fresh folder as above. After a download interruption, local ZIP selection requires a previously retrieved GitHub checksum file. If verification fails, download again and keep the checksum unchanged.

An unconfirmed launch means the files were installed but the new window did not acknowledge startup. Look for an existing instance. Open Codex and double-click `windows-companion/Start.vbs`. Try `Start-Debug.cmd` if needed. For incomplete rollback or unconfirmed startup, copy the temporary backup named in the message to a safe location before cleaning temporary files. See [Installation](INSTALL.en.md).

If the old pet no longer starts after an updater error, start the new copy, disable startup with Codex and wait at least three seconds for the old watcher to exit. Re-enable startup to register the new folder. Avoid stopping all PowerShell or Node processes.

### Why didn't the download start automatically or show new features?

Downloading a ZIP or DMG does not run it. Windows Setup offers a startup option. Windows scripts try to register login startup on first running `Start.vbs`. A fresh Mac installation does so on first running the packaged `.app`. Existing choices survive. Mac source archives lack a login-ready app and macOS may reject ad hoc signed login items. Update details come from published GitHub release notes, emphasizing additions, fixes and improvements. Unpublished local work stays invisible. Use the guide entry in the context menu for offline help.

### Why is there a Command Prompt or PowerShell window?

`Start.vbs` hides the terminal for everyday use. `Start-Debug.cmd` keeps error output visible. A manual terminal launch remains attached to that terminal.

### Why does the pet stay offline or show no quota?

Verify your sign-in and run a task in Codex, then refresh from the menu. The enhanced app relies on local Codex app-server and desktop logs. Set `CODEX_EXE` if it cannot find the CLI. Client version, installation, account API and log format all matter. API key sign-in may lack ChatGPT subscription quota. YanXiaoBei never invents quota or asks you to upload `auth.json`.

### Which Pro tier is PROLITE?

Earlier builds capitalized the raw plan identifier. From 0.2.9 Windows and Mac use the [Codex plan mapping](https://github.com/openai/codex/blob/main/codex-rs/tui/src/subscription.rs).

| Old label | Current label |
| --- | --- |
| `PROLITE` | Pro 100 |
| `PRO` | Pro 200 |
| `PROMAX` | Pro 500 |

Your account supplies the plan identifier. Codex supplies remaining quota and reset times. See [OpenAI's Pro tier guide](https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers).

### Does ∞ on the Pro 5H row mean unlimited use?

It means there is no separate five-hour cap. Usage still counts toward the weekly allowance. The 7D row shows the remaining percentage and reset countdown. Once 7D runs out, 5H grants no additional quota.

Since 0.2.10, the note appears for confirmed weekly-only Pro 100, 200 or 500 accounts. Version 0.2.9 displayed `--`. Insufficient data still shows `--`. A reported five-hour limit restores its percentage and countdown.

After changing plans or installing a new version, quit completely, reopen and refresh quota and status from the menu. If Codex shows both periods but the pet misses one, report the pet version, OS and missing period. Keep login files and state caches private.

### Why didn't quota change immediately?

Windows and Mac share a reader. Quota notifications appear immediately. The pet also checks about every 20 seconds during work, every 60 seconds while idle and after a task finishes. You can refresh manually. Changes depend on the upstream data. On failure it keeps the old value and shows an error. Activity heartbeats never advance the quota timestamp. Restart the pet after updating files so the new code runs. Native artwork has no quota panel.

### How do Reset -- and Reset ×0 differ?

`--` means the API supplied no usable count. `×0` means it explicitly reported zero resets. This label is informational. Clicking cannot redeem a reset. The countdown indicates when the quota window refreshes.

### Why isn't the pet thinking while a task runs?

Building on 0.2.6 app-server signals, 0.2.7 expanded `thread/list` to top-level `cli`, `vscode`, `exec` and `appServer` tasks. Local sessions and desktop logs provide fallback. The bridge uses the server's `codexHome` and supports `thread_source` and Microsoft Store/MSIX log paths. Tests cover an isolated new profile with an active task and no old cache or desktop logs. Explicit subagents, guardians, internal and temporary sessions stay excluded. The bridge reconnects after unexpected exits. For persistent idle states, inspect `diagnostics` inside `bridge-state.json` locally for sources, CLI path and recent errors. Never upload that file. Old clients lacking runtime state, lifecycle events and logs cannot supply a reliable signal.

Priority runs from confirmation to error, completion, running and idle. Expand activity to inspect other tasks. Clear completion or error alerts manually if needed. A single running task continues thinking when the pointer leaves. Remote or unsynced activity and changed client formats may cause discrepancies.

### What do the update buttons do?

On Windows scripts, **Update now** downloads the Windows ZIP for the release, verifies the fixed repository, version and `SHA256SUMS.txt`, closes the old pet and replaces core files in place. Settings and caches survive. Skipping for now closes the prompt without saving a preference, so it can return next launch. Skipping this version remembers the current release until a newer one appears. A failed startup network check retries silently once.

Windows EXE and installed Mac apps follow the same policy. Candidates accept newer candidates or stable releases. Stable builds accept only stable releases. Windows installed and portable copies verify the matching Setup against `SHA256SUMS.txt`. Mac verifies the architecture-specific DMG against its `.dmg.sha256`. Both replace in place and restart after verification, attempting rollback on failure. Mac source runs and old 0.2.12 apps still open the release page.

### What does clearing data during uninstall remove?

For a current installed Mac app, choose the uninstall action. Confirmation disables login startup and moves the current app to Trash. Settings stay by default. A separate confirmation removes known preferences, backups and caches. For self-built 0.2.12 apps, disable login startup, quit and move the app in Finder. `Uninstall.command` in the extracted folder is for source packages only. Keep shared settings when removing one of several copies.

For installed Windows EXEs, use **Installed apps**. Settings stay by default. Selecting deletion and confirming again removes shared preferences and caches for other editions too. Before removing a portable copy that starts with Codex, turn startup off, wait at least three seconds and quit.

For Windows scripts, double-click `Uninstall.vbs` at the root. The context menu has no uninstall action. Keeping data removes the core and its startup entry and retains position, panels, caches and update preferences under `%LOCALAPPDATA%\BJUT-YanXiaoBei`. Clearing data removes those too. Mixed source archives retain other platform folders and shared docs. Git checkouts reject uninstall. A file lock yields an error and keeps preferences. Some core files may already be gone. Close the locking program and retry. Remove busy empty folders later. Both choices preserve `.codex`, accounts, tasks and other pets.

### Does Task activity include Chat?

Only Codex activity is tracked. Ordinary ChatGPT chats have no stable lifecycle interface for third parties. Window controls show the current page and local logs may omit starts or ends. Version 0.2.5 removed window probes, Mac accessibility permissions and Chat log detection to avoid disappearing rows, stale tasks and double-counting Codex conversations. The host determines the native pet's state.

### Why do task counts differ from the Codex sidebar?

The list shows recently observed Codex activity. Rows carry a `Codex` source label. Completion and error alerts remain for about ten minutes. Unchanged running or waiting records expire after about twelve hours. Other devices, remote tasks without local records, CLI sessions and multiple accounts may have incomplete coverage. Ordinary ChatGPT chats are excluded.

### Why does the error animation run at a different speed?

The enhanced app reads `animation-timing.json`. The error loop lasts 3.6 seconds. Refreshing the same state preserves the current frame. The native host controls its own timing. Both use the same gentle motion, but the sprite sheet cannot set the host's frame rate. The home page shows enhanced timing. Native GIFs live under `docs/animations/native/`.

### Will double-clicking take me back to the home screen?

Mac activates the selected app through macOS and leaves navigation alone. The OS chooses which window to restore. The following window-handle behavior is specific to Windows.

Windows restores an existing Codex window without using a new-task link. If the process has no restorable window or Windows denies focus, the pet reports an error without creating a task. It tries to launch Codex only when fully closed. With multiple windows it prefers the one remembered by the current pet process.

### What can affect task links and system notifications?

Mac and Windows EXE from 0.3.2 offer optional completion notifications, off by default. Under **Display**, Windows EXE can show counts of newly completed or failed tasks. On Mac use the menu. Hiding titles makes alerts generic. Focus mode and notification permissions affect delivery. Windows scripts use in-pet alerts.

For missing Windows banners, check **Settings → System → Notifications** or **Notifications & actions**, the master switch, sender permission and Focus assist. Wait for a running task to finish. Old completions are never replayed. The pet leaves notification and do-not-disturb settings unchanged.

Selecting a task uses `codex://threads/<taskID>` and requires a task the local client can open. Animation, text and the task list still work with system notifications disabled. See [Deep links](https://learn.chatgpt.com/docs/reference/commands#deep-links).

### How do I keep just the pet or recover a hidden panel?

On Mac hide panels individually from the menu. Use the menu bar icon to bring the pet back. Sizes in logical points are 132 × 182 for the pet, 410 × 190 with quota, 410 × 256 with tasks and 410 × 382 with both.

On Windows hide both panels from the context menu for a 128 × 180 layout. Restore either from the same menu. The regular layout is 344 × 180 or 344 × 344 with expanded tasks. Scaling determines actual pixels. The window stays inside the work area.

### Why do I see Terminal on Mac, and how do I start at login?

`npm start` is for foreground debugging. Use the built `.app` for everyday use. `Start.command` briefly opens Terminal. Close it after launch. Visibility following Codex works only while the pet runs. Configure login startup separately. Ad hoc signatures may prevent login startup. See the [Mac guide](MACOS.md#english).

### Is this an official product?

No. An individual develops and maintains it. Native compatibility does not imply endorsement by the host developer or character rights holders.

### May I alter, commercialize or redistribute the artwork?

No. See [License scope](../LICENSE.md).
