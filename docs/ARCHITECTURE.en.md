# Architecture and maintenance

[简体中文](ARCHITECTURE.md) · **English**

[Home](README.en.md) · [Release checks](RELEASE.en.md)

## Maintain the data bridge

In `shared/bridge/`, `main.cjs` connects to Codex, schedules polls and persists state. `quota.cjs` parses quota periods, `projection.cjs` builds task lists and counts, `desktop-log.cjs` tails logs and `protocol.cjs` handles fragmented commands and errors. Session detection and path discovery live in `windows-companion/activity-state.js` and `platform-paths.js`.

After editing a module, generate the single-file bridge, sync runtime files and artwork to the shared macOS/Linux Electron directory, then audit the generated copies. The original source stays intact. Older updaters keep their file lists.

```sh
node scripts/Sync-Bridge.cjs
node macos-companion/scripts/prepare-assets.cjs
node scripts/Audit-Source.cjs
```

The task cache reuses lists only when visible data matches. Title, time, order, state, source or connection changes trigger a fresh send decision. Pending confirmation still takes effect after 1.2 seconds. Heartbeats run every five seconds even without changes. Session file metadata is shared only within the same scan and poll. Log offsets advance by bytes read. UTF-8 characters can span chunks. Rotation or truncation discards a partial final line from the old file.

Errors retain `type`, `scope` and `message` and add `code` and `retryable`. The first timeout retries its own request. Repeated timeouts preserve their original category through reconnection. Clients still recognize old messages without codes. List failures preserve existing quota.

## Three delivery models

```text
YanXiaoBei
├── v2 WebP atlas + pet.json → Codex host handles animation, state and interaction
├── PNG frames → macOS / Linux Electron window (local IPC + utilityProcess)
└── PNG frames → Windows WPF window (EXE or PowerShell)
                  ↑ local JSON state and stdin commands
                Node.js data bridge
                  ├── Codex app-server for quota, reset counts and task metadata
                  ├── local session_index.jsonl for additional titles
                  ├── desktop logs for task discovery, approvals and lifecycle
                  └── local session JSONL for top-level turn discovery and validation
```

## What Linux and macOS share

Both use the window, renderer, task state, locale catalog and release queries in `macos-companion`. Only the background bridge connects to Codex. The renderer receives display data. Verify the pet's system requirements and host support independently.

- `lib/host-process.cjs` uses the current user's process IDs, parent IDs and names to exclude the pet's own bridge and descendants. Linux locates its host and manages per-user login entries in `lib/linux.cjs`. Mac preserves desktop exit behavior and reuses session following in CLI-only mode.
- `ui/locale.js` translates UI strings. Language changes keep the bridge alive and session titles intact. Release highlights prefer the publisher's matching language section.
- `scripts/Build-Linux.py` packages only selected program files, resources in the manifest and a verified runtime. `linux/manage.py` handles installation, upgrades and removal. Portable copies cannot take over an installed login entry. Quit the installed app and upgrade with a matching architecture package to keep XDG settings.
- `lib/maintenance.cjs` handles Mac apps, signing, DMGs and rollback exclusively. Linux installation stays independent.

## File responsibilities

Windows EXE reuses the script edition's XAML, animations, generated bridge and settings. Bundled Node.js runs the bridge. `setup` installs, updates, rolls back and uninstalls. On Mac, `main.cjs` owns the transparent window, menu bar, dragging, app activation and bridge process. `preload.cjs` exposes an allowlist of IPC calls. `ui/renderer.js` handles text, folding and animation. `lib/model.cjs` isolates layout, bounds, thread links and offline detection for testing.

`platform-paths.js` centralizes paths. The Mac `scripts/prepare-assets.cjs` synchronizes four runtime modules, 57 frames, timing and license and produces a SHA-256 manifest. Edit the canonical source and verify synchronization before release.

| Windows script file | Responsibility |
| --- | --- |
| `MainWindow.xaml` | Transparent window, quota bubble and activity panel |
| `animation-timing.json` | Single source for standalone and standard native preview timing |
| `CodexQuotaPet.ps1` | Animation, drag bounds, visibility, context menu and bridge lifecycle |
| `CodexDesktop.ps1` | Distinguish desktop from CLI, restore windows and cold-start the client |
| `quota-bridge.js` | Local app-server via stdio JSON-RPC, quota and combined activity |
| `activity-state.js` | Per-turn records, late event handling and incremental session tails |
| `Runtime.ps1` | Data and Node paths, script localization |
| `Diagnostics.ps1` | On-demand process for environment checks and fixed-field reports |
| `Updater.ps1` | Verify and install in temporary storage, coordinate exit, restart and recovery |
| `Start.vbs` / `Launch.ps1` | Terminal-free startup and errors |
| `CodexPetWatcher.ps1` | Observe the Codex desktop lifecycle and respect manual pet closure |
| `Configure-Autostart.ps1` | First-run per-user login entry and persistent startup choices |

Runtime JSON lives outside the source tree. Closing the window stops the bridge. The watcher runs only with startup enabled.

### Windows languages and CPU architecture

- `windows-exe/setup/UiText.cs` supplies bilingual strings compiled into the app, installer and uninstaller. Shared XAML stays in Simplified Chinese. `ViewLanguage.cs` captures labels and tips before the first task. Switching language redraws existing tasks, quota and diagnostics while retaining panels, scale, session and startup settings.
- `language` in `ui-settings.json` accepts `zh-CN` or `en`. Missing or unknown values default to Simplified Chinese. `Preferences.cs` merges settings. `SetupLanguage.cs` writes only an explicit language change after successful installation or removal with settings retained. Language support alone leaves upgrade, migration and failed installation settings untouched.
- Installers and portable archives are architecture specific. `UpdateDownload.Arch` reads the process architecture. `Build.Arch` records the installer target. They select update filenames, checksums and payload folders. Emulated x64 still gets x64 Setup.
- `windows-exe/PanelTests.cs`, `SelfTest.cs` and `ToolTests.cs` check switching, long English labels, panel state, redaction, release notes and diagnostics. `tests/SetupTests.cs` and wizard checks cover installation, reinstallation, removal, retries, persistence and old settings.

## State and refresh rates

From 0.2.9 the bridge maps `windowDurationMins` of 300 to 5H (`primary`) and 10080 to 7D (`secondary`). It excludes other specified periods. Only missing durations on older clients fall back to original slots. Windows checks `windowLayout` to avoid displaying old unclassified quota on startup.

Full responses replace both periods. Incremental notifications retain omitted fields and clear explicit nulls. The bridge remembers original order to match later duration-less updates. Plan changes clear old data. A push overtaking the first query after connection triggers at most one follow-up query. Other quota pools stay separate.

Only a full response confirming a Pro account with exactly one valid 10080-minute window and a valid usage percentage sets `proWeeklyOnly`. Incremental notifications for that plan can preserve the flag. A second window, plan change or invalid usage restores ordinary rows until the next complete query.

State priority is `waiting > failed > ready > active > idle`. Corresponding animations are `waiting`, `failed`, `review`, `running` and `idle`. Horizontal dragging temporarily overrides the action with movement. Release restores the underlying state. Vertical dragging has no directional override.

| Data or behavior | Default rule |
| --- | --- |
| Codex quota | Immediately apply app-server pushes. Poll every 20 seconds during activity or 60 seconds when idle, coalesce a check on completion and accept manual refresh |
| App-server tasks | Read `thread/list.status` after initialization and consume `thread/status/changed`. `activeFlags.waitingOnApproval` signals human confirmation. Request top-level `cli`, `vscode`, `exec` and `appServer` sources and exclude subtasks by metadata |
| Task metadata and titles | 20 seconds |
| Desktop log tails | 200 ms active, 500 ms idle, 1 second after 60 idle seconds. Read appended bytes, check the directory every second, cache candidates for 30 seconds and limit startup backfill |
| Observed session files | Same adaptive intervals. Up to 4 MiB per file per poll, starting at the tail. Index recent directories every 3 seconds. Steady-state polling visits observed tasks |
| Heartbeat and offline detection | Heartbeat every 5 seconds. Offline after more than 15 seconds without activity snapshots or on bridge exit |
| Windows UI state file | Check every 250 ms. Replace atomically through a temporary file in the same folder. Redraw only on meaningful task changes. Heartbeats leave quota timestamps alone |
| Mac UI | utilityProcess messages and a freshness check every second |
| Countdown | Windows every 30 seconds, Mac every second, with no extra quota requests |
| Startup watcher | 2 seconds |
| Completion and failure alerts | 10 minutes |
| Running and waiting without updates | 12-hour fallback |

Unchanged state preserves animation progress. Unchanged titles and states avoid list rebuilds. Short labels and separate count columns limit crowding. Counts over 99 show `99+` with the exact total in a tooltip.

From 0.2.12 Windows reuses a known Codex process handle until exit. The watcher lists candidates once per cycle. Animation pauses while locked, hidden or minimized and resumes on unlock or restore. Mac coalesces unchanged messages and reduces writes to hidden quota controls.

After `thread/deleted`, `thread/archived` or a successful desktop-log confirmation, the bridge removes activity, approvals and final alerts and recomputes counts. A known local file missing in two consecutive scans with a readable parent also triggers cleanup. `thread/closed`, pagination gaps and read errors alone prove nothing. Expiring local markers prevent stale activity returning on restart.

Standalone apps predecode small frames at startup. `session_index.jsonl` uses an incremental cursor. Desktop log directories and current files have separate caches. Unexpected bridge exits use exponential backoff. `diagnostics` in `bridge-state.json` reports source health, actual Codex executable, configuration root and polling statistics to diagnose path and permission differences. It omits conversation text, reasoning and tool output.

Since 0.1.2, `task_complete` ends the corresponding turn even without a desktop notification. `turn_aborted` clears running and waiting without a success or error alert. Task, turn ID and start time prevent stale endings, duplicates and backfill from stopping newer turns or replaying dismissed alerts. Thinking progress leaves approvals pending. Each identified approval needs a matching resolution. Error and completion alerts expire after ten minutes.

On restart, discover tasks, including restored ones, in current desktop logs and inspect sessions modified in the past twelve hours. Classify from at most 256 KiB of each header. Exclude temporary internal sessions, children with parent markers and guardian, review or compact sub-sessions. Top-level source names may evolve. Initial completed history and opening an old task initialize silently. Active top-level tasks stay visible and subsequent endings are tracked.

From 0.2.5 only Codex contributes activity. Ordinary ChatGPT lacks a stable third-party lifecycle interface. Accessibility trees describe the visible page and logs may omit transitions. Windows probes, Mac accessibility authorization and Chat log conversion were removed to avoid disappearing rows, stale tasks and double counts. Some Codex clients use `ChatGPT.exe` or related log folders. Path support remains but only confirmed Codex tasks enter the ledger with `kind: codex` and `kindLabel: Codex`.

Lifecycle tracking retains event fields and pending request IDs without copying conversations, reasoning or tool output. Structured sessions match permissions and input requests with results. Desktop approval responses lacking task IDs use request IDs. Ordinary `require_escalated` calls and `request_permissions` reviewed by `auto_review` do not independently imply human waiting. The bridge reads each turn's reviewer and ignores generic approval events under automatic review. Explicit user approvals and questions still wait for a response. Missing reviewer logs trigger legacy heuristics. If local sessions are missing, formats change or events fall outside the tail, known top-level tasks rely on logs and the twelve-hour fallback. Remote activity and lost crash events may be inaccurate. Brief silence never completes a long task. Bridge exit or stale heartbeat shows offline status, unknown counts and stops thinking without marking completion. Check `bridgeVersion` in the activity snapshot for the running build.

## Compatibility boundaries

Windows and Mac first use app-server runtime state, then recent local top-level Codex sessions and desktop logs. Candidate roots include `CODEX_HOME`, the home directory and `codexHome` from initialization. Windows also checks trusted MSIX log directories. Child metadata takes priority for exclusion, completed history initializes silently and ordinary ChatGPT chats remain out of scope.

Electron uses a custom local protocol, CSP, a sandboxed renderer, context isolation and a restricted preload. Pages have no direct Node, arbitrary shell or file access. IPC checks the caller and blocks navigation and new windows. Task links require a valid UUID from the current list. Mac activates an existing app via `open -a` without navigating home. macOS chooses the foreground window. Verify system permissions and login items on real hardware. See the [Mac guide](MACOS.md#english).

Native artwork needs no bridge. The enhanced app leaves Codex code and windows intact. App-server structures, log formats, CLI locations and Windows application IDs can vary by version.

Windows restores existing windows by handle. Only selecting a task row opens a validated UUID deep link. The pet sends no tasks, grants no approvals and never buys or redeems quota.

## Tests and previews

`BridgeSupervisor.ps1` supervises the Windows bridge on the existing 250 ms UI timer. Startup failure or exit uses delays of 1, 2, 4, 8, 16 and 30 seconds, reset after 15 stable seconds. Window shutdown disables restarts before cleanup. Restarted activity requires a freshly written snapshot while previous quota may remain. App-server reconnection and bridge process restart are independent.

The Windows uninstaller runs outside the installation folder with a per-path mutex, removes files individually and refuses linked directories and Git repositories. Mixed archives preserve other platforms and shared guides. Locked empty folders may remain with a notice. A file failure preserves user settings. Close the locking program and retry because uninstall has no transactional rollback. Mac source `Uninstall.command` uses explicit core targets, preserving the outer folder. Removed settings can be recovered from Trash. Remove copied apps separately.

Windows EXE checks only the standard .NET temporary extraction location, at most two old folders per launch untouched for seven days or more. Five runtime libraries must match current names, sizes and SHA-256 values. Current copies, unknown files, busy files, directory links and custom cache roots are skipped. The installation tree is never recursively cleaned.

The shared bridge checks request deadlines during activity polling. Initialization allows 12 seconds, quota 15 and `thread/list` 90 because it may scan local sessions. A pending list request prevents duplicates while quota and local tasks continue. Each category retries its first timeout independently. Repeated timeouts reconnect only the app-server started by the bridge. Late replies to expired requests or old connections are discarded. Manual refreshes coalesce within one second. On wake each pending request uses its own deadline.

`pet.threadsError` isolates list errors from quota status. Diagnostic fields `polling.requestTimeoutMs` and `polling.threadListTimeoutMs` record quota and list deadlines respectively.

Windows scripts and EXEs read and write startup shortcuts through `IShellLinkW` to preserve Chinese paths across system languages. Scripts load the interface on demand. Check the target and working folder after writing. Removal affects only the entry pointing at the current script.

See [Release checks](RELEASE.en.md) for stable builds and cross-platform verification. The current source version is 0.3.3.

Windows EXE and Mac share version numbering from `0.3.0-rc.1`. They read `windows-exe/YanXiaoBei.csproj` and `macos-companion/package.json`. Stable scripts, native artwork and the canonical bridge match the source version. Application packaging adjusts only the build copy's bridge version.

Within a major, minor and patch tuple, beta precedes rc and then stable. Stage numbers compare numerically. Candidates accept newer candidates or stable releases. Stable clients accept newer stable releases only. Windows beta.3 and Mac beta.4 can detect numeric 0.3.0 but cannot parse suffixes like `-rc.1`. Branch pushes and Actions artifacts never trigger client updates.

The [changelog](CHANGELOG.en.md) records tested migration paths. [Previews](PREVIEW.en.md) identify sample data and platform differences. Changes to setup, update or removal require reviewing the beginner guide, platform instructions, offline help and package documentation.

### Release queries

Stable builds first query GitHub `releases/latest` and verify repository, version, channel and assets. Missing assets or an older response trigger the release list. Prereleases query the list directly. Remaining requests are canceled after a result. A new manual check always queries the network.

| Client | Slow primary request | Decision |
| --- | --- | --- |
| Windows EXE and Mac | Start the list after 2.5 seconds, sharing an 8-second API budget. Read Atom after 4 seconds without a result | Prefer verified API results. Only consider Atom after API failure. Atom alone cannot confirm a stable app update |
| Windows scripts | After 2.5 seconds or network failure, read the stable redirect and Atom concurrently. Budget 8 seconds at startup or 12 for a standalone manual check | Require a stable tag from this repository and the same higher version in Atom. Fallback cannot establish an up-to-date result. Explicitly missing API assets trigger the list |

Windows EXE and Mac reserve one retry for temporary startup network errors. A temporary manual failure preserves that retry until connectivity returns. A definitive result or GitHub rate limit stops retries. Windows EXE monitors continuous offline status for at most about 30 minutes and stops monitoring on exit.

### Installation and recovery

- EXE startup distinguishes its own shortcut, other copies, old scripts and unrelated links. It preserves valid entries and may repair a missing target on a fixed drive.
- Windows installation keeps `%LOCALAPPDATA%\BJUT-YanXiaoBei` preferences and migrates startup according to the user's choice. Portable and installed copies share settings, write on demand and retain unknown fields. Both query GitHub for matching Setup and `SHA256SUMS.txt`. Candidate fallback checks manifest names and Setup response headers. Portable copies create no installation registration.
- Since 0.3.1 Setup no longer stores previous startup paths or binary hashes for uninstall. Successful installs, reinstalls and in-app updates clear `PreviousFollowV1`. Temporary backups still restore files, registration, shortcuts and settings after installation or migration failure.
- Uninstall targets the registered app and shortcuts. It disables startup only if that entry belongs to the installation. Other startup entries and their state survive. Older copies stay stopped. Position and panels stay by default.
- Mac keeps preferences under `~/Library/Application Support/BJUT-YanXiaoBei/`. `mac-settings.json` preserves explicit false values and unknown fields. Writes back up the last valid file to `mac-settings.json.bak`. If neither can be recovered, writes pause.
- From a temporary location Mac offers the personal Applications folder or a custom folder. A single compatible older app can be upgraded after checking identity, architecture, signature and version. Conflicts prevent overwriting.
- Mac matches the current architecture's DMG and `.dmg.sha256` from one release. If the API fails, it tries Atom. Candidates can read checksums and probe the DMG with HEAD. User confirmation precedes download and verification. Replacement swaps the whole app. The old copy stays until the new UI is ready. Restart failure triggers a rollback attempt. Source mode opens Releases.
- The packaged uninstall action disables login startup and moves the installed app to Trash. Separate confirmation removes known settings and caches only. Unknown files and Codex data survive.
- Both CPU architectures run isolated installation and upgrade tests in CI. Simulated login items and Trash cannot prove real authorization. Check actual login items, system permissions, signing, notarization and cross-version updates via GitHub Releases before distribution.

Windows scripts launch **Update now** from a system temporary folder. The original window remains until SHA-256, folder boundaries, version and launch files pass validation. A unique local event requests shutdown and the updater waits for exit. Earlier failures keep the window running. Starting `Update.vbs` separately still requires confirmation.

Since 0.2.12 the updater downloads the official checksums first and then the Windows ZIP. Network errors, HTTP 408, 429 and 5xx retry up to twice. An interactive ZIP failure allows local selection against the checksum already retrieved. .NET computes SHA-256 by streaming. After backup, identical files are skipped. A unique local event passed to the new process confirms its first rendered window. If 20 seconds pass without confirmation the user is told to keep the backup. A process launch alone is insufficient. Neither Codex connectivity nor successful quota lookup is required.

Since 0.2.11 `scripts/Package.ps1` builds the Windows ZIP before calling `scripts/Package-LegacyRepair.ps1`. Only the repair kit's separate updater copy embeds the ZIP digest, avoiding a circular checksum. Compatibility `SHA256SUMS.txt` covers five ZIPs. From 0.3.3 `scripts/Assemble-Release.cjs` combines both architectures of Windows, Mac and Linux with those ZIPs. The stable manifest covers 15 payloads. Four separate checksums and the combined manifest bring the release to 20 files. Check with `scripts/Audit-Release.ps1 -ReleaseDirectory dist/0.3.3` and `tests/test-legacy-repair.ps1 -ReleaseDirectory dist/0.3.3`. For original upgrades point `-LegacyDirectory` at `windows-0.2.6.zip` and `windows-0.2.7.zip`.

Repair verifies the original version and both root VBS files and refuses Git, mixed source and linked directories. The verified Windows package can restore a missing core. Repair skips obsolete-file cleanup. Normal online updates still require core files.

Without arguments the Windows updater distinguishes available updates, current, local newer, no release and query failure. Network, child process and invalid responses never produce a false current result.

The updater runs in a temporary working folder with a mutex named after the installation path hash. After validating address, SHA-256, version and extraction boundaries, it pauses only the matching watcher, pet, bridge and private bridge children. It preserves the core folder, backs up managed files, atomically replaces them via same-volume temporary files, cleans obsolete files separately and writes `VERSION.txt` last. Operations try up to five times with delays of 200, 400, 600 and 800 ms. Failures restore changed files in reverse. Failed rollback retains and reports the backup. Personal data and unrelated root files stay outside replacement. The original watcher resumes after success or complete rollback. Power loss, forced termination and hardware failures fall outside automatic recovery.

### Location checks and moves

From 0.3.1 Setup defaults to the last registered Windows path or accepts a dedicated empty or new folder on a local fixed drive. A complete drive root like `D:\` gains `BJUT-YanXiaoBei`. The final path must be absolute, below the root and at most 172 characters. Moves transfer known programs only, preserve preferences, update selected shortcuts and leave unrelated files. Setup writes `.yanxiaobei-install`. Disable startup, wait at least three seconds, quit, move everything and reopen. Only a matching identity with a missing original path allows registration and shortcut repair. Restore startup if needed. Updates and removal verify the actual path. Portable copies and duplicates with existing originals cannot take over. When the original folder or marker is missing, confirm reinstallation in an empty folder. Registration recovery leaves leftovers alone and excludes recovered old copies.

Mac stores path, filesystem identity, version and signing team in `mac-installation.json` beside user preferences, leaving the bundle intact. Same-volume moves check filesystem identity. Cross-volume or identity changes require confirmation once the original is gone. In-app updates and removal target only the verified current app. Uninstall clears registration and respects the user's preference choice.

### Isolated tests

`scripts/Test.ps1` launches isolated PowerShell processes for layout, 128 text widths, 30 boundary cases, window restore decisions, task navigation, watcher and packaging logic. Node unit tests use memory and mock filesystems without a real app-server. Install and startup tests use simulated directories under `.test-output/`.

Maintenance tests use real Windows directory handles and locks to cover busy working folders, full rollback after atomic replacement or cleanup failures, retry after unlock and isolation of identically named scripts from separate installations. The updater restricts itself to the current Windows session, checks process start times and script entry points and refuses core folders overlapping user data. Tests touch isolated samples only.

`scripts/Render-Previews.ps1` renders the same XAML and layout functions with invented titles, quota and IDs. It neither captures the desktop nor opens a real window.

`scripts/Sync-Frames.py` exports the 57 enhanced PNGs losslessly from the approved v2 atlas, avoiding intermediate green edges. Python and Pillow are maintenance dependencies only.

`scripts/Render-Animations.py` uses those frames and `animation-timing.json` for GIFs. `docs/animations/` uses enhanced timing and `docs/animations/native/` uses standard native timing. Only regeneration requires Python and Pillow.

Version 0.1.1 changed only the `failed` row. The remaining ten rows are pixel-identical. The enhanced error loop lasts 3.6 seconds with all other timing unchanged. Native artwork reduces motion amplitude while leaving frame rate to the host.
