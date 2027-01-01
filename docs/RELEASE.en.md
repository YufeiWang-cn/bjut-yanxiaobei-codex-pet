# Release acceptance checklist

[简体中文](RELEASE.md) · **English**

[Download the latest stable release](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/latest) · [Build and test on Windows](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/blob/main/windows-exe/README.md#build-and-test-on-windows)

> If you have the original v0.3.3 native artwork, Windows script or Mac source ZIP, the bundled guide may point to a missing file. Use the online Windows build instructions above.

Place this line before any other stable release changes. Keep the Chinese prefix “修复” because older clients filter highlights. Start later entries with “修复”, “新增” or “优化” where appropriate. From 0.3.3, Windows and Mac prioritize these entries, remove duplicates and display up to five items of at most 90 characters each.

- 修复旧版更新提醒。Windows 0.2.6、0.2.7 请点“暂时忽略”，不要点“立即更新”。请从发布页下载修复包并运行 Repair.cmd。

After the Chinese warning and notes, add `## English Release Notes`. The parser also accepts `## English` and `## EN`. Start the English section with the equivalent warning.

- Fix for older updaters. Windows 0.2.6 and 0.2.7 users should choose “暂时忽略” (skip for now), avoid “立即更新” (update now) and run Repair.cmd from the repair kit on the release page.

Use verbs such as “Fix” and “Improve” for subsequent highlights. The English summary ends at the next heading of equal or higher rank. Without an English section the original text remains. During rehearsal verify the first warning through the GitHub API and Atom.

## Older versions

Inspect `bjut-yanxiaobei-repair-0.2.6-0.2.7-to-0.3.3.zip`. Its inner ZIP must have the same digest as the Windows script archive from this build. Extract the kit outside the old folder. Keep the inner ZIP intact, quit the old pet, run `Repair.cmd` and select the folder containing `VERSION.txt`, `Update.vbs` and `Uninstall.vbs`.

Menu updates from Windows scripts 0.2.8–0.2.12 and 0.3.0–0.3.2 keep the script edition. To migrate to EXE, quit, run Setup and inspect settings and startup. From 0.3.1, uninstall removes the registered app and shortcuts, keeps preferences by default and disables that copy's startup. Returning to an older version requires opening it manually and enabling startup if needed. Mac source and built apps ship separately. For local builds disable login startup and back up the old app and preferences first. See the [Mac guide](MACOS.md#english).

## Check source and rehearse a release

The following examples use the 0.3.3 release and a simulated 0.3.4 patch. Use matching versions for Windows EXE, Mac, Linux and compatibility scripts. After editing `shared/bridge/`, run `node scripts/Sync-Bridge.cjs` followed by `node macos-companion/scripts/prepare-assets.cjs` at the repository root. After editing the beginner guide regenerate offline help with `node scripts/Render-StartHere.cjs`. Run the read-only checks below. Development links point to the previous stable release. For release, check the first heading in both changelogs, remove development markers and confirm current downloads and offline guides.

```sh
node scripts/Set-ReleaseVersion.cjs 0.3.3
node scripts/Audit-Source.cjs
node --test tests/test-release-version.cjs tests/test-source-audit.cjs tests/test-release-assets.cjs
```

Use isolated source copies without `.git`. The first command switches development notes and links to stable, or verifies a completed switch. History and migration fixtures retain their original versions. In a separate stable copy the second command simulates the next patch. Never publish its output.

```sh
node scripts/Set-ReleaseVersion.cjs 0.3.3 --release
node scripts/Set-ReleaseVersion.cjs 0.3.4 --next-patch # Only in a separate stable copy
```

Before packaging, check the EXE, Mac app, scripts, offline repair kit, shared manifest and offline guides. The version tool updates only the isolated copy. It creates no tag, CI changes or public uploads. Review workflows, baseline hashes and acceptance commands separately whenever the version changes. Older clients cannot distinguish numeric test tags from stable versions in release feeds. Keep numeric test tags off GitHub. Publish only once the notes and all assets are ready.

## Builds and migration

- The Windows workflow reads `VERSION.txt`, checks the branch and builds and verifies installers, portable archives and checksums on x64 and [Windows 11 ARM64](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) runners. Both jobs test localization, settings retention, installation, removal, cross-process upgrades and rollback. The x64 job checks original 0.3.1 and 0.3.2 installer and portable SHA-256 values, historical migrations and script updates. Development branches upload test artifacts only.
- On Windows use Node.js 22.12 or later and the .NET 10 SDK. Run `powershell.exe -NoProfile -STA -File scripts/Test.ps1` at the root. Use PowerShell 7.4 or later for `tests/test-pet-window-restore.ps1`, `tests/test-exe-parity.ps1`, `tests/Test-FollowRestore.ps1` and `tests/test-windows-signing.ps1`.
- Run `tests/Test-ExeMigration.ps1` with the original `-PreviousSetup` for beta.3, rc.1–rc.3 and 0.3.0–0.3.2 and the new `-Setup`. For rc.2, rc.3 and 0.3.0–0.3.2 also supply the original matching portable ZIP through `-PreviousPortable`. Only for rc.2, rc.3 and 0.3.0, supply the original 0.2.12 script ZIP as `-LegacyWindowsZip`. Check rollback, settings, startup, custom folders, moves, updates and removal. Uninstall must leave the old copy stopped and preserve any deliberately switched startup entry and process. Run `tests/Test-ExeHandoff.ps1 -Baseline <extracted-app-folder>` for cross-process updates. Candidates use `-ToStable` to test promotion. Stable builds simulate the next patch by default.
- Optional Windows signing requires all three arguments to the EXE builder. Pass the Windows SDK's absolute signtool.exe path as `-SignTool`, the current user's code-signing certificate thumbprint as `-SignThumbprint` and an HTTPS RFC 3161 service as `-TimestampUrl`. Recheck the app, uninstaller, installer and timestamps before generating final checksums. Builds are unsigned by default.
- On pushes to `develop/v*`, `release/v*` and `main`, macOS rebuilds on Apple Silicon and Intel. Each architecture tests beta.4 migration, upgrades from published rc.1–rc.3 and 0.3.0–0.3.2, custom locations, upgrades after a move and isolated next-patch updates. Match each original DMG against the workflow's architecture-specific SHA-256. For 0.3.1 and 0.3.2 verify the app and registration before upgrading. After automatic restart verify that the path is unchanged and registration points to the new app. Retain the DMG, app ZIP and two `.sha256` files per architecture. Check ZIP launch, DMG mounting, migration, rollback and uninstall. Regular CI uses ad hoc signing. For Developer ID and notarization configure `YXB_MAC_IDENTITY`, `YXB_MAC_NOTARIZE` and required credentials separately. Rebuild, verify notarization and test first launch.

### Local Windows builds

Run at the repository root. The first two commands create installers, portable ZIPs, unpacked folders and individual checksums for x64 and ARM64. Test each on matching hardware. Cross-builds verify files only. See the [Windows build guide](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/blob/main/windows-exe/README.md#build-and-test-on-windows). The third command creates compatibility, source and repair archives with checksums.

```powershell
pwsh -NoProfile -STA -File scripts/Build-WindowsExe.ps1
pwsh -NoProfile -STA -File scripts/Build-WindowsExe.ps1 -Arch arm64
pwsh -NoProfile -File scripts/Package.ps1
```

Default locations under `.test-output/build/<version>/` are `windows`, `windows-arm64` and `legacy`. For `-OutputDirectory` choose a new final folder under the repository's `.test-output` or outside the repository, such as `-OutputDirectory .test-output/windows-run-2`. Keep builds separate. On failure look in the parent folder for `windows-failed-*.log`, `windows-arm64-failed-*.log` or `legacy-failed-*.log`. Redact personal paths before sharing.

For unpacked-only verification add `-SkipArchive` to the matching architecture's command. Outputs go to `unpacked-arm64` or `unpacked` below the version folder. These runs produce no installer or ZIP for release assembly.

## Linux x64 and ARM64 builds

Build on Linux with Python 3 and curl. Linux reuses the Electron UI and shared bridge. `scripts/Build-Linux.py` pins the runtime and official archive digest. Pass the matching official Electron ZIP via `--runtime` for offline builds. Test each archive on its native CPU as a regular user with Node.js available. Each archive supports portable use and includes per-user install and removal scripts. Keep the adjacent checksum. CI uses an empty Codex profile for a real CLI handshake and separate offline rendering tests.

```bash
version=$(cat VERSION.txt)
for arch in x64 arm64; do
  python3 scripts/Build-Linux.py --arch "$arch" --out ".test-output/build/$version/linux-$arch"
done
```

From stable 0.3.3 supply `--windows-arm64`, `--linux-x64` and `--linux-arm64` together. A missing platform group fails stable validation. Earlier releases keep their original architecture checks. Verification covers Linux architecture, launch and maintenance entries, version and separate checksum, plus Windows ARM64 installer PE architecture and embedded ZIP.

## Assemble assets from one commit

Use outputs from a single commit with the corresponding version and architecture. From the repository root, place Mac results in `$build/arm64` and `$build/x64`, each with separate DMG and ZIP checksums. Choose a new output directory. Rehearse in `$build/staged`. For a real release ensure `dist` exists and set `$out` to `"dist/$version"`. Assembly verifies inputs before writing the output together. For a candidate use the full version and omit `--legacy`.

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

Place verified original `windows-<version>.zip` archives for 0.2.6, 0.2.7, 0.2.12 and 0.3.0–0.3.2 under `.test-output/originals`. Legacy tests use isolated folders and local files. After publication check live online prompts and restart separately.

| Asset | Candidate | Stable |
| --- | ---: | ---: |
| Windows x64 installer and portable ZIP | 2 | 2 |
| Mac DMGs and app ZIPs for both architectures | 4 | 4 |
| Separate checksums for both DMGs | 2 | 2 |
| Fixed-name Windows, Mac, native artwork and repository ZIPs plus the legacy repair ZIP | 0 | 5 |
| Combined SHA256SUMS.txt | 1 | 1 |
| Windows ARM64 installer and portable ZIP | 2 | 2 |
| Linux x64 and ARM64 archives and individual checksums | 4 | 4 |
| Total | 15 | 20 |

Before release check asset names and hashes. Use a clean user profile to verify first launch after download, login startup, visibility, position, panels, quota and task activity. Rehearsals produce local files and Actions artifacts only. Leave tags and Releases untouched.
