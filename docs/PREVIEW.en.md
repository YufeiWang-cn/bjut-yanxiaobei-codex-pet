# Screenshots and animations

[简体中文](PREVIEW.md) · **English**

[Home](README.en.md) · [Installation and migration](INSTALL.en.md) · [FAQ](FAQ.en.md)

<a name="language"></a>

## Switch languages

Windows EXE, Windows scripts, macOS and Linux support Simplified Chinese and English. Right-click the pet, choose **语言 / Language** and select your language. The choice takes effect immediately and persists. Position, panels and tasks stay in place. Native artwork has no separate menu.

[English overview](README.en.md#switch-languages) · [Setup guide](BEGINNER.md#english)

<p align="center">
  <a href="images/windows-context-en.png"><img src="images/windows-context-en.png" width="304" alt="Windows context menu with the language option below display settings"></a>
</p>

The check mark indicates the current language.

<p align="center">
  <a href="images/windows-language-en.png"><img src="images/windows-language-en.png" width="210" alt="Language submenu with English selected"></a>
</p>

## Windows standalone app

<p align="center">
  <a href="images/windows-panel-en.png"><img src="images/windows-panel-en.png" width="488" alt="One running task, one completed task and two quota periods"></a>
</p>

The Windows panels and menus use the actual WPF controls rendered offscreen with sample tasks, quota and reset counts. Select an image for full size.

| Compact | Expanded activity | Pet only |
| --- | --- | --- |
| ![Compact](images/windows-compact-en.png) | ![Tasks](images/windows-expanded-en.png) | ![Pet only](images/windows-pet-only-en.png) |

Collapse either panel independently. Logical dimensions are 344 × 344 for the full layout, 344 × 180 for compact and 128 × 180 for the pet alone. These previews render at three times the pixel density. Windows scaling determines the on-screen size.

### Weekly-only Pro quota

![Pro 100 with a weekly allowance, sample data](images/windows-pro-en.png)

From 0.2.10 Windows and Mac show this note when Codex confirms a weekly-only Pro plan. ∞ applies only to 5H. Usage still counts toward 7D, which shows 0% left when exhausted.

## macOS task activity

<a href="images/macos-electron-en.png"><img src="images/macos-electron-en.png" width="410" alt="Mac panel showing two simultaneous Codex tasks"></a>

The Mac UI ran in a local browser with sample tasks. The menu bar icon brings the pet back. Login startup controls when the app launches, while following Codex controls visibility. See [Mac setup](MACOS.md#english).

## Context menu and diagnostics

<p align="center">
  <a href="images/windows-diagnostics-en.png"><img src="images/windows-diagnostics-en.png" width="640" alt="Diagnostic results and the Check again action"></a>
</p>

- **Always idle** — Confirm Codex is running, then inspect the bridge and task signals. Start a Codex task and choose **Check again**.
- **Missing quota** — Check sign-in and data availability. For **update failures**, check GitHub access and the update environment.
- **Reporting a problem** — Review the report before selecting **Copy report**. The app never sends it automatically. See [Privacy and local data](PRIVACY.md#english).

## Windows installation and migration

| Choose a location | Existing settings | Ready to launch |
| :---: | :---: | :---: |
| ![Windows Setup](images/windows-install-en.png) | ![Existing startup preference](images/windows-migrate-en.png) | ![Launch after installation](images/windows-installed-en.png) |

When Setup detects startup enabled in an older copy, **Start this copy with Codex** transfers that entry. Check position and panel visibility after installation. To try the app without installing, extract the portable archive. See [Installation](INSTALL.en.md).

The [original rc.2 installer screens](PREVIEW.md#windows-安装与迁移) predate the language switch. Since 0.3.1, Windows offers **Browse** and a path field. Mac offers **Choose folder…**. Before moving, see [Windows setup](INSTALL.en.md) or the [Mac guide](MACOS.md#english).

## Checking for updates and downloading

| Review the target and highlights | Download progress |
| :---: | :---: |
| ![Confirm the update version](images/windows-update-en.png) | ![Download with cancellation available](images/windows-download-en.png) |

From 0.3.3, Windows and Mac show up to five distinct highlights, prioritizing fixes, additions and improvements. These Windows EXE previews use a sample target and progress. Verify the version and choose **Update now**. After download and verification the pet restarts. Stable builds offer newer stable releases only.

The [historical rc.1 to rc.2 flow](PREVIEW.md#检查更新与下载) uses the [rc.2 release notes](https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.3.0-rc.2). See [FAQ](FAQ.en.md) for the display, reconnection and startup options added in 0.3.2.

> Windows 0.2.6 and 0.2.7 users should choose “暂时忽略” (skip for now) and avoid “立即更新” (update now). Follow the [repair steps](BEGINNER.md#english) to upgrade.

## Windows removal

From 0.3.1, uninstall removes the registered app and its shortcuts and disables its own startup. Position and panels stay by default. Older pets stay closed and other startup choices remain intact. See [FAQ](FAQ.en.md) to switch back.

| Uninstall options | Removal complete |
| :---: | :---: |
| ![Keep settings by default](images/windows-uninstall-en.png) | ![Confirm removal](images/windows-removed-en.png) |

<details>
<summary>How removal worked in 0.3.0-rc.2</summary>

The [archived rc.2 screens](PREVIEW.md#windows-卸载) show settings retained by default and conditional restoration of an older startup entry. Those images predate the English interface. Current uninstallers leave the older copy stopped.

</details>

Windows previews render WPF controls offscreen. Installer and uninstaller images show the wizard content. Task, quota, user folder and diagnostic values are examples.

## Animations

| Idle | Thinking | Waiting for confirmation |
| --- | --- | --- |
| ![Idle](animations/idle.gif) | ![Thinking](animations/running.gif) | ![Waiting](animations/waiting.gif) |

| Complete | Error | Wave |
| --- | --- | --- |
| ![Complete](animations/review.gif) | ![Error](animations/failed.gif) | ![Wave](animations/waving.gif) |

| Move left | Move right | Jump |
| --- | --- | --- |
| ![Left](animations/running-left.gif) | ![Right](animations/running-right.gif) | ![Jump](animations/jumping.gif) |

The GIFs share timing with the enhanced app. The error animation bows gently every 3.6 seconds. Other actions retain their original timing. Wave and jump are included in the artwork. Some actions have no separate menu control.

The native host sets its own timing. Compare the [native error animation](animations/native/failed.gif), which uses the same subtle movement with a different period.

## Native v2 atlas

![Nine standard actions and sixteen gaze directions](images/sprite-atlas.png)

This contact sheet is for inspection. Install `spritesheet.webp` from `codex-native/bjut-yanxiaobei/`.

## Generate basic previews

From the repository root on Windows run `.\scripts\Render-Previews.ps1 -OutputDirectory .test-output/preview -Language en` for English compact, expanded, pet-only and weekly Pro previews. Omit `-Language en` for Chinese. Default output goes to `.test-output/preview`, leaving documentation images intact. Banners, menus, diagnostics, installation, updates, removal and Mac previews are produced separately.

To rebuild the enhanced and native timing previews, run `python scripts/Render-Animations.py` in a Python environment with Pillow.
