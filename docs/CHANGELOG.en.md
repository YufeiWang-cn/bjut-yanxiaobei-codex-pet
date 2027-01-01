# Changelog

[简体中文](../CHANGELOG.md) · **English**

## 0.3.3

- Windows 0.2.6 and 0.2.7 users should choose “暂时忽略” (skip for now) and avoid “立即更新” (update now). Extract the [repair kit](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.3.3/bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.3.3.zip) outside the old folder. Keep the inner ZIP intact, close the pet, run Repair.cmd and select the old installation.
- Added **语言 / Language** to Windows EXE, scripts, macOS and Linux. Switch between Simplified Chinese and English while preserving display preferences, active tasks and live quota.
- Added Windows ARM64 builds with architecture-specific setup, portable archives and updates. The legacy repair tool also offers English.
- Added Linux x64 and ARM64 desktop builds, portable startup, per-user installation, removal and manual upgrade instructions. Documented host requirements by platform.
- Windows EXE, scripts and macOS now distinguish list, quota and data-service errors by category. List timeouts preserve current quota. Older error messages still work.
- Unified update summaries across clients, preserving upgrade instructions and reducing duplicates.
- Separated quota parsing, task presentation, log reading and message handling in the shared bridge while retaining package layout. Preserve whole events across log rotation and fragmented writes.
- Reuse sorting and totals for unchanged activity and file metadata within a discovery and read cycle. Confirmation delays, completion alerts and scheduled refreshes remain active.
- Isolated Windows builds and compatibility archives from release folders by default. Windows and macOS upgrades now test the original 0.3.2 release.

## 0.3.2

- Windows 0.2.6 and 0.2.7 users should choose “暂时忽略” (skip for now) and avoid “立即更新” (update now). Extract the [repair kit](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/latest) outside the old folder. Keep the inner ZIP intact, close the pet, run Repair.cmd and select the old installation.
- Fixed stalled refreshes and stale completion status when a new turn awaits confirmation. Retry timeouts and reconnect the pet's own service after repeated failures.
- Separate list and quota deadlines and messages avoid frequent reconnections and misleading proxy errors on slow lists.
- Fixed Windows quota timestamps stuck at “Just updated”. Added manual reconnection, stale indicators and diagnostics.
- Windows scripts can retain Chinese startup paths across system languages. Removal preserves other copies' entries.
- Fixed missed Mac updates during parallel checks and a visible pet after re-enabling follow mode. Retry after network recovery.
- Added **Start this copy with Codex** and optional system completion notifications to Windows EXE. Trying a second copy preserves existing startup.
- Added title hiding and 80%, 100% and 120% scale options with existing defaults.
- Improved idle polling, repeated refresh and wake recovery. Windows EXE handles monitor changes and selectively removes duplicate old runtime caches.
- Fixed offscreen Windows positions when a second monitor disconnects during dragging.
- Register the temporary Windows icon before sending a count-only completion notification.
- Wait longer for locked files during overwrite installation and report leftover backup paths.
- Expanded Windows build and migration tests. Both Mac architectures now test upgrades from 0.3.1.

## 0.3.1

- Windows 0.2.6 and 0.2.7 users should choose “暂时忽略” (skip for now) and avoid “立即更新” (update now). Extract the [repair kit](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/latest) outside the old folder. Keep the inner ZIP intact, close the pet, run Repair.cmd and select the old installation.
- Windows EXE, scripts and Mac query the latest stable release first and try a fallback after 2.5 seconds, retaining channel and download checks.
- Windows installs and reinstalls accept a custom folder. A drive root gains `BJUT-YanXiaoBei` automatically. Moves preserve settings and leave unrelated files in place.
- Windows uninstall removes the registered app, shortcuts and its startup. It keeps position and panel choices by default, drops old startup backups and leaves older apps stopped. Startup switched to other copies remains intact.
- Retry temporary backup cleanup after migration, updates and removal if old Windows files are briefly locked.
- Move an installed 0.3.1 Windows folder after disabling startup, waiting at least three seconds and quitting. Reopen at the new path and restore startup as desired. Identity checks repair registration and shortcuts. Update and removal also check location.
- Mac supports custom installation folders and checks identity after moving the whole app. Confirm moves across volumes. Updates and removal target only the confirmed app.

## 0.3.0

- Windows 0.2.6 and 0.2.7 users should choose “暂时忽略” (skip for now) and avoid “立即更新” (update now). Extract the [repair kit](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0) outside the old folder. Keep the inner ZIP intact, close the pet, run Repair.cmd and select the old installation.
- Added Windows x64 Setup and portable ZIP plus Apple Silicon and Intel DMGs and app ZIPs. Retained scripts, source, native artwork and full project archives.
- In-place Windows script updates retain Start.vbs. Switching to EXE requires manual setup. This installer backed up startup entries and restored valid ones when uninstalling with settings retained.
- Windows EXE and installed Mac apps support verified in-place updates and rollback. rc.1–rc.3 users can check from the menu. Stable builds accept only newer stable releases.
- Fixed a missing system session event reference in PowerShell 7 window restoration.
- Trying another Windows EXE preserves startup. To switch, disable startup on the target, wait at least three seconds and re-enable it.

## Windows EXE and macOS 0.3.0-rc.3 (prerelease)

- Windows preserves other valid startup entries while trying a portable build. Failed backup prompts manual recovery.
- Verified separate candidate and stable update rules. Incomplete stable feeds offer manual review.
- Added rc.2 installer migration and dual-architecture Mac upgrade tests for upgrades, rollback, preferences and removal.
- Verified installers, portable and script archives, both Mac architectures and the repair kit as a set.
- The stable release remained 0.2.12. Stable users received no rc.3 prompt.

## Windows EXE and macOS 0.3.0-rc.2 (prerelease)

- When taking over enabled script or portable startup, Windows Setup stored the previous path and key launch-file SHA-256 values in the user's uninstall record. Reinstallation and in-app updates kept the backup.
- Uninstall retained settings by default. If the installed copy still owned startup, it verified and restored the previous entry and tried to restart its watcher. Disabled startup, cleared settings and invalid copies skipped recovery. Manually switched entries stayed unchanged.
- rc.1 and earlier installers stored no backup. Reopen the old app and enable startup manually if needed.
- The [rc.2 prerelease](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0-rc.2) included Windows x64, Apple Silicon and Intel installers, portable downloads and checksums. Stable remained 0.2.12.
- Tested Windows portable rc.1 to rc.2 updates and 0.2.12 to rc.2 installation and removal. Position and panels survived. Keeping settings restored the older pet while Codex was running.
- [Mac builds and upgrade tests](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/actions/runs/52066201024) passed on both architectures. Developer signing, notarization and physical-device login checks were outstanding.

## Windows EXE and macOS 0.3.0-rc.1 (prerelease)

- Aligned app versions and channels. Candidates accept newer candidates or stable releases. Stable clients accept newer stable releases only. Shared scripts and stable remained 0.2.12.
- Old updaters cannot read `-rc.1`. On Windows close the old pet and run Setup or extract the portable archive separately. Position, panels and startup choices survive.
- Quit the Mac app and open the new app inside its DMG. One matching old app enables **Upgrade and open**. Cleanup waits for the new UI. Failed startup triggers a rollback attempt.
- Mac preserves unknown fields, backs up the last valid settings and attempts recovery before overwriting damaged files with defaults.
- [GitHub Releases](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0-rc.1) provided Windows x64, Apple Silicon and Intel installers, portable packages and checksums.

## macOS 0.3.0-beta.4 (developer preview)

- Added Apple Silicon and Intel DMG builds. Drag the whole app into system or personal Applications. Opening the DMG app can copy it to the personal folder. Name conflicts stop installation.
- Reused panels, position and preferences. First upgrades require manual installation. Source mode still opens Releases.
- Installed builds check on startup and on request. Test builds accept newer test and stable versions. Stable builds accept stable releases only.
- **Update now** downloads the matching DMG and SHA-256 file with cancellation available. Verification precedes replacement and restart. Failure triggers rollback.
- Added uninstall from the menu to disable login startup and move the installed app to Trash. Keep preferences by default or confirm deletion of known settings and caches.
- beta.4 was verified on the development branch only. No separate DMG was published. Windows EXE was beta.3 and stable was 0.2.12.

## Windows EXE 0.3.0-beta.3 (developer preview)

- Installed and portable apps check for updates automatically or from the menu. Downloads start only on confirmation and can be canceled.
- Download Setup and checksums from one GitHub release. Failed downloads or SHA-256 checks keep the pet running and offer manual updates.
- Replace files individually and restart in place. Preserve settings and unrelated files. Roll back failed replacements or launches. Portable copies stay portable.
- Fixed temporary uninstaller copies left after exit. Preferences stay by default.
- beta.1 and beta.2 require one manual upgrade. Scripts, native artwork and macOS remained 0.2.12.

## Windows EXE 0.3.0-beta.2 (developer preview)

- Added Windows x64 Setup with Start menu entry, optional desktop shortcut and removal through Installed apps. Retained the portable ZIP.
- Inherited position, panels, skipped updates and startup from scripts and beta.1. Setup can transfer startup while preserving old folders.
- Added repair by reinstallation and uninstall with settings kept by default. Clearing shared settings requires confirmation. Other files survive.
- Added file verification, busy-file messages, rollback and tests for setup, removal, migration, conflicting settings and channels.

## Windows EXE 0.3.0-beta.1 (developer preview)

- Added Windows x64 portable builds with bundled .NET and Node.js. Kept WPF, nine actions, activity and quota.
- Push state directly from the bridge. Refresh changed rows only. Pause animation on lock or hide.
- Preserve Windows preferences and previous startup. Run diagnostics and release checks in the background.
- Test builds open Releases for manual download and extraction. Scripts, native artwork and macOS remained 0.2.12.

## 0.2.12 — 2026-12-26

- Removed deleted and archived Codex conversations from activity, refreshed counts and animations together and prevented stale logs from restoring them.
- Windows updates use .NET SHA-256, retries, stage progress and first-window confirmation. With official checksums, a local ZIP can replace an interrupted download. Unconfirmed startup reports the backup location.
- Added **Run diagnostics** for task signals, quota, environment and updates with optional redacted copying. Improved startup, connection and sign-in messages.
- Reduced repeated process enumeration, state I/O and redraws. Windows pauses animation on lock and resumes on unlock. Artwork, panels and quota display remain intact.
- The [0.2.6 / 0.2.7 offline kit](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.2.12/bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.2.12.zip) repairs directly to 0.2.12. Skip the old prompt, extract outside the old folder and run `Repair.cmd` to select its root.

## 0.2.11 — 2026-12-23

- Windows keeps running until update verification succeeds. Interrupted downloads, failed checks and missing launch files leave the old instance active. `Update.vbs` asks separately.
- Added the [0.2.6 / 0.2.7 offline kit](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.2.11/bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.2.11.zip). Skip the old prompt, extract outside the old folder and run `Repair.cmd` to repair to 0.2.11. Settings survive. Original launchers and version identify a missing core.
- Improved package checks and duplicate-update prevention. Tested busy folders, failed checks, launchers and repair. Synchronized platform guides, offline help and checksums for five ZIPs.

## 0.2.10 — 2026-12-23

- Windows and Mac added a cyan-to-purple card for weekly-only Pro 100, 200 and 500. The 5H row explains that usage counts against 7D. The 7D row keeps percentage and countdown. Mac menu bar reflects the note.
- Show the card only after a complete query confirms one weekly window. Missing data shows `--`. A reported five-hour limit restores its meter and timer.
- Added tests for plan changes, exhausted weeks, incremental updates, polling, visibility and restoring both windows. Updated previews, FAQ, offline help and platform guides.

## 0.2.9 — 2026-12-23

- Show Pro 100, 200 or 500 from Codex identifiers on Windows and Mac. Shorter Windows timestamps prevent clipping after an hour.
- Fixed weekly quota on the 5H row. Match percentage and reset time by duration for single, dual and reversed windows.
- Clear stale bars, timers, tooltips and reset counts on plan changes. Missing fields show `--` while real 0% and 100% remain visible.
- Fixed races between notifications and queries and stale error text. Windows ignores unclassified old caches. Mac menu bar reflects available periods.
- Use release-page links in Git and multi-platform source trees. Keep in-place updates for standalone Windows archives.
- Added query, merge, plan-change and UI tests. This version also includes the 0.2.8 updater, removal and recovery improvements.

## 0.2.8 — 2026-10-07

- Distinguish failed checks, no release and newer local versions from up-to-date results in the no-argument updater.
- Isolate Windows uninstall working directories, module environments and install processes. Reject Git and linked paths. Mixed archives keep other platforms and docs. Mac moves selected files and optional settings to Trash, preserving the outer folder.
- Retry failed Windows bridge startup and unexpected exits with backoff. Stop on pet closure. Old activity stays offline. Updated docs, offline help and failure tests.
- Fixed busy `windows-companion` folders during in-place updates by working in a temporary location and replacing files atomically.
- Pause only this installation's pet, watcher, bridge and private bridge children. Restore startup after updating. Leave other installations and Codex running.
- Back up core files, retry brief locks, write version last and roll back failed replacements or cleanup. Report incomplete rollback backups. Keep preferences, caches and unrelated files.
- Prevent parallel updates to one folder. Test real Windows directory handles, file locks, obsolete-file rollback, retry after unlock, VBS entry points and separate installations. Updated versions, installation, FAQ and offline help.
- Rebuild Windows PowerShell module paths for VBS children launched under PowerShell 7 without changing system environment variables.
- Installed updaters run their original logic. Affected 0.2.6 and 0.2.7 users should extract a new folder, disable old startup, quit and launch the new copy.

## 0.2.7 — 2026-09-27

- Expanded app-server queries to top-level `cli`, `vscode`, `exec` and `appServer` sources. Session metadata still excludes subagents, guardians, internal and temporary tasks.
- Added exponential reconnect backoff, per-source failure isolation, atomic state and local diagnostics for CLI, configuration and errors. Other fallback sources continue after one fails.
- Read the title index incrementally, check state about every 200 ms active or 500 ms idle and cache log directory discovery.
- Windows predecodes and freezes frames and brushes and polls state every 250 ms. Both platforms skip unchanged redraws. Mac recovers after bridge crashes.
- Synchronized runtime assets, version audits and release notes. Added index, diagnostic, polling and source coverage tests.

## 0.2.6 — 2026-09-22

- Fixed idle-only behavior on some new computers by prioritizing app-server `status` and `thread/status/changed` over local session and log fallback.
- Restricted `thread/list` to interactive `cli` and `vscode` sources. Supported absent `source`, `thread_source`, custom `CODEX_HOME` and actual server data paths. Excluded children, internal and temporary sessions.
- Discovered Microsoft Store and MSIX log directories and avoided other users' session folders under isolation.
- Added Windows `Update.vbs` to verify the fixed GitHub URL, version and SHA-256 before closing old processes and replacing core files in place. Preferences and caches survive.
- Added `Uninstall.vbs` to remove core and startup with optional data cleanup.
- Added **Update now** and root update and uninstall launchers. Kept uninstall out of the pet menu to prevent accidental removal.
- Retry startup check failures silently once. Skip for now applies to one run. Ignoring a version lasts until a higher release.
- Windows and Mac close within about one second of full Codex exit regardless of startup or visibility settings.
- Shortened and aligned menu items for refresh, clearing alerts, help and update checks.
- Added a root Mac uninstall tool with optional settings removal and core relocation to Trash, separate from the pet menu.
- Tested isolated new-profile detection, app-server state, package validation, removal with or without settings and Codex exit.

## 0.2.5 — 2026-09-22

- Recognize newer top-level source names and provisionally identify real desktop turns. Later child metadata can revoke a match.
- Discover active top-level tasks in recent local sessions even without desktop logs or an available list. Completed history stays quiet.
- Expanded Windows log locations and fall back to current desktop logs when standard t0 logs are absent.
- Limited activity to Codex. Ordinary ChatGPT lacks a stable lifecycle interface. Page-specific controls and incomplete logs risk disappearing rows or stale alerts.
- Removed Windows probes, Mac accessibility authorization and ordinary Chat log transitions. Stopped reading Chat controls, titles and lifecycle. `ChatGPT.exe` and log paths remain solely for newer Codex clients.
- Kept `kind: codex` and UI source labels. Added tests that ordinary chat logs cannot change activity. Synchronized both platforms, docs and packages.

## 0.2.4 — 2026-09-20

- New Windows users get a startup watcher. Packaged Mac builds attempt login registration and follow visibility by default. Existing opt-outs persist and the menu can toggle either choice.
- Added offline help on Windows and Mac. Fixed hidden Mac pets after disabling follow mode.
- Prioritize additions, fixes and improvements from Releases. Windows wraps and scrolls long notes. Mac includes a short summary and full release link.
- Use the actual reviewer each turn. `auto_review` stays active. Only visible approvals or questions requiring a reply wait, then resume after response.
- Apply quota pushes on both platforms, poll more often during work and check after completion. Preserve manual requests and distinguish quota timestamps from heartbeats.
- Reduced Windows helper processes for fixed proxies and direct access. Keep the original route for PAC, automatic proxies and failures under the same deadline.
- Addressed the shared-proxy GitHub anonymous limit of 60 REST queries per hour by preferring the official Atom feed and falling back to the API without a token.
- Retained proxy and direct connections, safe release links and short notes. Added Atom, rate-limit and platform tests.
- Windows follows system proxies, PAC and `HTTPS_PROXY`. Mac uses Electron's system proxy. Direct access remains available. Unavailable proxies time out without blocking startup.
- Added local proxy, Chinese release, error and timeout tests. Checks alone never install or download an update.
- Added an approximately five-second overall deadline and immediate manual progress. Manual requests during startup checks receive the result.
- Offer manual release access when GitHub is unreachable or rate limited. Mac checks take about five seconds. Windows allows about 7.5 seconds including proxy and child process startup.
- Fixed Chinese note parsing in Windows PowerShell 5.1 through ASCII-safe JSON and explicit UTF-8 reads.
- Report no higher version when local code is newer than GitHub.
- Added startup and menu checks on both platforms with release links, skip-version and skip-for-now choices.
- Added native and Windows uninstall scripts plus Mac menu and helper removal. Cleanup targets project settings and startup, preserving Codex accounts and other pets.
- Map approvals and resolutions without task IDs to their tasks. Brief automatic approvals no longer flash.
- Synchronized tests, documentation and four release archives.

## 0.2.3 — 2026-09-06

- Recognize explicit `request_permissions` and user-input requests in structured Codex sessions to restore waiting status.
- Keep automatically reviewed elevated commands running. Wait only for visible desktop approval or explicit user input to prevent flicker.
- Match responses missing `conversationId` by request ID. Approval or denial clears only the matching request.
- Unrelated tool output leaves approvals pending. Matching results resume work and completion restores idle.
- Synchronized shared runtime, assets and tests on Windows and Mac. Regenerated four archives and SHA-256 checksums.

## 0.2.2 — 2026-09-03

- Show only confirmed primary tasks. Temporary title generation, background suggestions and subagents including guardian, review and compact neither count nor trigger actions.
- Shared source filtering across both platforms. A title alone cannot validate a task. Unknown sources stay hidden.
- Opening or restoring history reconciles state quietly. Completed history establishes a baseline.
- Preserved sustained thinking, approvals, final alerts and independent concurrent tasks. Added source and history tests.
- Added `bridgeVersion` to identify the running bridge.
- Synchronized docs, Mac runtime and four archives. Preserved approved FAQ, preview and folder edits while removing stale references and copies.
- Added file-level source and archive audits. Exclude dependencies, test output, backups and local state. Retain tests in the full source archive.

## 0.2.1 — 2026-09-03

- Added a first-time guide from download through troubleshooting and double-clickable offline `START-HERE.html`.
- All four archives include `VERSION.txt`, offline help and complete instructions. Strengthened checks for versions, canonical resources and archives.
- Distinguish published releases, older private copies and running processes. Updated files still require a restart.
- Clarified the experimental Mac source workflow and outstanding installation, signing, notarization and device checks.
- Preserved character pixels, animation timing and task behavior.

## 0.2.0 — 2026-09-03

- Identified the project as individually created and maintained and distinguished native, Windows and Mac editions.
- Added Mac Electron with transparent window, quota and reset counts, folding tasks, links, menu bar, drag bounds, visibility, path selection and opt-in login and notifications.
- Reused 0.1.2 lifecycle fixes and 3.6-second error animation. Added platform paths and recent root-session fallback for missing desktop logs.
- Added Apple Silicon and Intel build entries, lockfile, manual Mac workflow and source launcher.
- Added Mac unit tests and actual Electron demo rendering. Windows regressions passed. Physical Mac testing, signing, notarization, login and live connection remained pending.
- Updated README, installation, FAQ, privacy, architecture, previews and release guides. Added a Mac source archive only.

## 0.1.2 — 2026-09-03

- Fixed completed tasks stuck thinking by reading incremental per-turn lifecycle events without relying on system completion notifications.
- Handled aborts, late events, duplicates, log rotation and restart recovery without replaying cleared alerts.
- Track each approval ID separately. Thinking progress leaves pending approvals intact.
- Expire error alerts after ten minutes.
- Added activity heartbeats. Bridge exit or stale snapshots show offline with unknown counts. Reconnection rebuilds state.
- Added 25 lifecycle and UI recovery checks. Real history replay confirmed zero running tasks after completion.
- Native Mac artwork needed a compatible v2 host and device checks. The enhanced app was Windows-only until 0.2.0 introduced Mac source.

## 0.1.1 — 2026-09-03

- Replaced deep bowing with a slight head dip and eyelid movement on failure.
- Extended the Windows enhanced error loop from 1.9 to 3.6 seconds with pauses. Other eight actions stayed unchanged.
- Unified actual and GIF timing in `animation-timing.json`. Stored fixed native timing previews separately.
- Added tests for timing, unchanged state, transitions and frame counts.
- Synchronized native atlas, standalone frames, previews and packages.

## 0.1.0 — 2026-09-03

The first standardized release tree was based on earlier local builds.

- Separated native Codex artwork from the Windows enhanced app under `bjut-yanxiaobei-codex-pet`.
- Retained the native v2 atlas, actions and character.
- Matched standalone PNGs to the approved atlas, replacing green edges from intermediate frames without regenerating the character.
- Preserved quota, reset counts, tasks, animations, screen bounds, context menu and restoration of existing Codex windows.
- Added launchers without hard-coded local runtime paths and moved state to per-user local app data.
- Made startup with Codex opt-in with enable and uninstall scripts.
- Show unknown when reset count is absent instead of assuming zero.
- Added installation, FAQ, privacy, architecture, release notes and fictional-data previews.
- Added isolated install and startup checks while preserving layout, state, window restoration and task navigation tests.

Code and documentation without character artwork use MIT. See the [FAQ](FAQ.en.md) for artwork restrictions. The initial release lacked signed Windows and signed or notarized Mac installers, automatic updates, an enhanced Linux app and a stable official plugin integration.
