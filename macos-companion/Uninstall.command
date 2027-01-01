#!/bin/sh
set -eu
dry_run=false
if [ "${1-}" = "--dry-run" ]; then dry_run=true; shift; fi
data="${YANXIAOBEI_DATA_DIR:-$HOME/Library/Application Support/BJUT-YanXiaoBei}"
language=zh-CN
if [ ! -L "$data" ] && [ ! -L "$data/mac-settings.json" ] && [ -f "$data/mac-settings.json" ] && [ "$(/usr/bin/plutil -extract language raw -o - "$data/mac-settings.json" 2>/dev/null || true)" = en ]; then language=en; fi
fail() {
  title="燕小北卸载失败"
  if [ "$language" = en ]; then title="Uninstall failed"; shift; fi
  if $dry_run; then printf '%s\n' "$1" >&2; else
    /usr/bin/osascript - "$1" "$title" <<'APPLESCRIPT'
on run argv
  display alert (item 2 of argv) message (item 1 of argv) as critical
end run
APPLESCRIPT
  fi
  exit 1
}
[ "$#" -eq 0 ] || fail "不支持的卸载参数。" "Unsupported uninstall argument."
script_dir=$(CDPATH= cd -P -- "$(dirname -- "$0")" && pwd)
if [ "$(basename "$script_dir")" = "macos-companion" ]; then
  install_root=$(dirname "$script_dir")
else
  install_root=$script_dir
fi
core="$install_root/macos-companion"
if [ ! -f "$install_root/VERSION.txt" ] || [ ! -f "$core/main.cjs" ] || [ -e "$install_root/.git" ] || [ -L "$install_root/.git" ] || [ -L "$core" ]; then
  fail "没有找到完整的发布目录，或当前目录是源码仓库/链接目录。未执行卸载。" "Package incomplete or located inside a source repository or linked folder. Uninstall stopped."
fi
# Only explicit Mac targets are managed. Never trash the whole shared root.
set -- "$core"
alias="$install_root/Uninstall.command"
if [ -f "$alias" ] && [ ! -L "$alias" ] && cmp -s "$alias" "$0"; then set -- "$@" "$alias"; fi
if $dry_run; then printf '%s\n' "$@"; exit 0; fi
choice=$(/usr/bin/osascript - "$language" <<'APPLESCRIPT'
on run argv
  if (item 1 of argv) is "en" then
    set promptText to "Quit YanXiaoBei first.\n\nOnly the Mac companion folder will move to Trash. Windows files, assets and documents will stay in place. Choose Remove settings to also trash local preferences and the cache.\n\nRemove any installed .app separately."
    set heading to "Uninstall YanXiaoBei"
    set optionsList to {"Cancel", "Remove settings", "Keep settings"}
  else
    set promptText to "请先退出燕小北。\n\n只将 Mac 核心目录移入废纸篓，保留 Windows、原生素材、文档和其他文件。全部清除会同时将设置和缓存移入废纸篓。\n\n已复制到应用程序目录的 .app 请另行移入废纸篓。"
    set heading to "卸载燕小北"
    set optionsList to {"取消", "全部清除", "保留设置"}
  end if
  tell application "System Events"
    activate
    set resultButton to button returned of (display dialog promptText with title heading buttons optionsList default button 3 cancel button 1 with icon caution)
  end tell
  if resultButton is (item 2 of optionsList) then return "clear"
  return "keep"
end run
APPLESCRIPT
) || exit 0
if [ "$choice" = "clear" ] && { [ -e "$data" ] || [ -L "$data" ]; }; then
  case "$data" in /*) ;; *) fail "本地数据目录必须是绝对路径。" "The local data directory must be an absolute path." ;; esac
  [ ! -L "$data" ] && [ -d "$data" ] && [ "$(basename "$data")" = "BJUT-YanXiaoBei" ] || fail "本地数据目录路径异常，未执行卸载。" "Unexpected location for local data. Uninstall stopped."
  data_parent=$(CDPATH= cd -P -- "$(dirname "$data")" && pwd)
  data="$data_parent/BJUT-YanXiaoBei"
  case "$install_root/" in "$data/"*) fail "数据目录包含安装目录，未执行卸载。" "The data folder contains the app. Uninstall stopped." ;; esac
  case "$data/" in "$install_root/"*) fail "数据目录位于安装目录中，未执行卸载。" "The data folder is inside the app. Uninstall stopped." ;; esac
  [ "$data" != "$HOME" ] && [ "$data_parent" != / ] || fail "本地数据目录路径异常，未执行卸载。" "Unexpected location for local data. Uninstall stopped."
  set -- "$@" "$data"
fi
cd /tmp
if ! /usr/bin/osascript - "$@" <<'APPLESCRIPT'
on run argv
  tell application "Finder"
    repeat with targetPath in argv
      delete POSIX file (contents of targetPath)
    end repeat
  end tell
end run
APPLESCRIPT
then fail "移入废纸篓失败。若有部分文件已移动，可从废纸篓恢复后重试。" "Unable to move files to Trash. Restore moved files from Trash before retrying."; fi
/usr/bin/osascript -e 'tell application "System Events" to if exists login item "BJUT YanXiaoBei" then delete login item "BJUT YanXiaoBei"' >/dev/null 2>&1 || true
if [ "$language" = en ]; then
  /usr/bin/osascript -e 'display notification "Mac companion moved to Trash. Your documents, other versions and Codex data are unchanged. Remove the installed .app separately." with title "YanXiaoBei removed"' >/dev/null
else
  /usr/bin/osascript -e 'display notification "Mac 核心目录已移入废纸篓；其他版本、文档和 Codex 数据未受影响。应用程序目录的 .app 请另行移除。" with title "燕小北卸载完成"' >/dev/null
fi
