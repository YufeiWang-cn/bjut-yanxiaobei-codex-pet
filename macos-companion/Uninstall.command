#!/bin/sh
set -eu
dry_run=false
if [ "${1-}" = "--dry-run" ]; then dry_run=true; shift; fi
fail() {
  if $dry_run; then printf '%s\n' "$1" >&2; else
    /usr/bin/osascript - "$1" <<'APPLESCRIPT'
on run argv
  display alert "燕小北卸载失败" message (item 1 of argv) as critical
end run
APPLESCRIPT
  fi
  exit 1
}
[ "$#" -eq 0 ] || fail "不支持的卸载参数。"
script_dir=$(CDPATH= cd -P -- "$(dirname -- "$0")" && pwd)
if [ "$(basename "$script_dir")" = "macos-companion" ]; then
  install_root=$(dirname "$script_dir")
else
  install_root=$script_dir
fi
core="$install_root/macos-companion"
if [ ! -f "$install_root/VERSION.txt" ] || [ ! -f "$core/main.cjs" ] || [ -e "$install_root/.git" ] || [ -L "$install_root/.git" ] || [ -L "$core" ]; then
  fail "没有找到完整的发布目录，或当前目录是源码仓库/链接目录。未执行卸载。"
fi
# Only explicit Mac targets are managed. Never trash the whole shared root.
set -- "$core"
alias="$install_root/Uninstall.command"
if [ -f "$alias" ] && [ ! -L "$alias" ] && cmp -s "$alias" "$0"; then set -- "$@" "$alias"; fi
if $dry_run; then printf '%s\n' "$@"; exit 0; fi
choice=$(/usr/bin/osascript <<'APPLESCRIPT'
tell application "System Events"
  activate
  set resultButton to button returned of (display dialog "请先退出燕小北。\n\n只将 Mac 核心目录移入废纸篓，保留 Windows、原生素材、文档和其他文件。全部清除会同时将设置和缓存移入废纸篓。\n\n已复制到应用程序目录的 .app 请另行移入废纸篓。" with title "卸载燕小北" buttons {"取消", "全部清除", "保留设置"} default button "保留设置" cancel button "取消" with icon caution)
end tell
return resultButton
APPLESCRIPT
) || exit 0
data="${YANXIAOBEI_DATA_DIR:-$HOME/Library/Application Support/BJUT-YanXiaoBei}"
if [ "$choice" = "全部清除" ] && { [ -e "$data" ] || [ -L "$data" ]; }; then
  case "$data" in /*) ;; *) fail "本地数据目录必须是绝对路径。" ;; esac
  [ ! -L "$data" ] && [ -d "$data" ] && [ "$(basename "$data")" = "BJUT-YanXiaoBei" ] || fail "本地数据目录路径异常，未执行卸载。"
  data_parent=$(CDPATH= cd -P -- "$(dirname "$data")" && pwd)
  data="$data_parent/BJUT-YanXiaoBei"
  case "$install_root/" in "$data/"*) fail "数据目录包含安装目录，未执行卸载。" ;; esac
  case "$data/" in "$install_root/"*) fail "数据目录位于安装目录中，未执行卸载。" ;; esac
  [ "$data" != "$HOME" ] && [ "$data_parent" != / ] || fail "本地数据目录路径异常，未执行卸载。"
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
then fail "移入废纸篓失败。若有部分文件已移动，可从废纸篓恢复后重试。"; fi
/usr/bin/osascript -e 'tell application "System Events" to if exists login item "BJUT YanXiaoBei" then delete login item "BJUT YanXiaoBei"' >/dev/null 2>&1 || true
/usr/bin/osascript -e 'display notification "Mac 核心目录已移入废纸篓；其他版本、文档和 Codex 数据未受影响。应用程序目录的 .app 请另行移除。" with title "燕小北卸载完成"' >/dev/null
