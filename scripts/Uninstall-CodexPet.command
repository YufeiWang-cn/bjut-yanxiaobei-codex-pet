#!/bin/sh
set -eu
codex_root="${CODEX_HOME:-$HOME/.codex}"
target="$codex_root/pets/bjut-yanxiaobei"
if [ -L "$target" ]; then printf '%s\n' '拒绝清理符号链接。 Cannot remove a symbolic link.'; exit 1; fi
printf '将删除原生燕小北素材 / Remove YanXiaoBei artwork\n%s\n按回车继续，Ctrl+C 取消。 Press Enter to continue or Ctrl+C to cancel.\n' "$target"
read -r answer
if [ -d "$target" ]; then rm -R "$target"; fi
printf '%s\n' '原生素材已移除。请在 Codex 设置中切换其他桌宠并刷新列表。已保留备份、账号和其他桌宠。'
printf '%s\n' 'Native artwork removed. Switch pets and refresh the list in Codex. Backups, account settings and other pets were kept.'
