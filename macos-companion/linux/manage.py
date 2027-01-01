"""User-level Linux install, upgrade and removal. Never replace a foreign tree."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import shutil
import sys
import tempfile

SOURCE = Path(__file__).resolve().parent
NAME = 'BJUT-YanXiaoBei'
MANIFEST = 'yanxiaobei-package.json'
ENTRY = 'bjut-yanxiaobei.desktop'


def xdg(key, fallback):
    location = Path(os.environ.get(key, ''))
    return location if location.is_absolute() else Path.home() / fallback


DATA = xdg('XDG_DATA_HOME', '.local/share')
CONFIG = xdg('XDG_CONFIG_HOME', '.config')
DEST = DATA / NAME
MENU = DATA / 'applications' / ENTRY
LOGIN = CONFIG / 'autostart' / ENTRY
PREFS = CONFIG / NAME / 'linux.json'


def language():
    try:
        return 'en' if json.loads(PREFS.read_text()).get('language') == 'en' else 'zh-CN'
    except (OSError, ValueError, AttributeError):
        return 'zh-CN'


def tr(zh, en):
    return en if LANG == 'en' else zh


def fail(zh, en):
    raise ValueError(tr(zh, en))


def entry(login=False):
    path = str(DEST / 'yanxiaobei')
    if any(c in path for c in '\n\r'):
        fail('不支持包含换行的路径。', 'Paths containing line breaks are unsupported.')
    escaped = ''.join('\\' + c if c in '"$`\\' else c for c in path)
    quoted = escaped.replace('\\', '\\\\').replace('%', '%%')
    option = ' --follow-login' if login else ''
    return ('[Desktop Entry]\nType=Application\nName=YanXiaoBei\nName[zh_CN]=燕小北\n'
            'Exec="' + quoted + '"' + option + '\nTerminal=false\n')


def owned(file, expected):
    if file.is_symlink() or file.exists() and (not file.is_file() or file.read_text() != expected):
        fail('快捷方式不属于本安装，已停止。', 'Unrecognized desktop entry. Left unchanged.')
    return file.exists()


def inventory(folder):
    index = folder / MANIFEST
    if folder.is_symlink() or not folder.is_dir() or index.is_symlink() or not index.is_file():
        fail('安装目录无效或未识别，已停止。', 'Unrecognized installation folder. Left unchanged.')
    meta = json.loads(index.read_text())
    arch = {'x86_64': 'x64', 'aarch64': 'arm64'}.get(platform.machine())
    if not arch or meta['product'] != 'bjut-yanxiaobei-linux' or meta['arch'] != arch:
        fail('安装包与本机架构不符。', 'The package does not match this computer.')
    expected = meta['files']
    files = set()
    allowed_dirs = {str(d) for item in expected for d in Path(item).parents}
    for path in folder.rglob('*'):
        name = str(path.relative_to(folder))
        if path.is_symlink() or (path.is_dir() and name not in allowed_dirs):
            fail('发现未知目录或链接，已停止。', 'Unexpected folder or link. Left unchanged.')
        if path.is_dir() or path == index:
            continue
        if not path.is_file() or name not in expected:
            fail('目录包含其他文件，请先移出。', 'Move unrelated files out of this folder first.')
        sha = hashlib.sha256()
        with path.open('rb') as f:
            for chunk in iter(lambda: f.read(1024 * 1024), b''):
                sha.update(chunk)
        if expected[name] != sha.hexdigest():
            fail('文件校验失败，请检查安装目录。', 'A file has changed. Check the installation folder.')
        files.add(name)
    if files != set(expected) or not {'yanxiaobei', 'install.sh', 'uninstall.sh', 'manage.py'} <= files:
        fail('安装文件不完整。', 'The package is incomplete.')
    return meta['version']


def check_idle():
    for process in Path('/proc').glob('[0-9]*/exe'):
        try:
            target = Path(os.readlink(process))
        except OSError:
            continue
        if target == DEST.resolve() / 'yanxiaobei':
            fail('请先从菜单退出燕小北。', 'Quit YanXiaoBei from its menu first.')


def perform(action):
    if os.geteuid() == 0:
        fail('请使用普通桌面用户运行。', 'Run as your regular desktop user.')
    if DEST.is_symlink() or DEST.resolve() == SOURCE and action == 'install':
        fail('请从新解压的目录运行安装程序。', 'Run the installer from a freshly unpacked folder.')
    if action == 'uninstall' and SOURCE != DEST.resolve():
        fail('请从安装目录运行卸载程序。', 'Run uninstall.sh from the installed copy.')
    check_idle()
    old = inventory(DEST) if DEST.exists() else None
    menu = owned(MENU, entry())
    login = owned(LOGIN, entry(True))
    if action == 'install':
        version = inventory(SOURCE)
        if old and tuple(map(int, old.split('.'))) > tuple(map(int, version.split('.'))):
            fail('不能覆盖更高版本。', 'A newer version is already installed.')
        MENU.parent.mkdir(parents=True, exist_ok=True)
    # Keep both versions on the same volume. A failed operation puts the old
    # files and desktop entries back, or reports their recovery folder.
    stage = Path(tempfile.mkdtemp(prefix='.yanxiaobei-', dir=DATA))
    prior, new = stage / 'prior', stage / 'new'
    placed = created = initialized = False
    try:
        if action == 'install':
            shutil.copytree(SOURCE, new, symlinks=True)
            inventory(new)
        if old:
            DEST.rename(prior)
        if action == 'install':
            new.rename(DEST)
            placed = True
            if not menu:
                with MENU.open('x') as out:
                    created = True
                    out.write(entry())
            # Never change an existing user's language or bypass recovery from backup.
            if not any(os.path.lexists(p) for p in (PREFS, PREFS.with_suffix('.json.bak'))):
                PREFS.parent.mkdir(parents=True, exist_ok=True)
                with PREFS.open('x') as out:
                    initialized = True
                    json.dump({'language': LANG}, out)
        else:
            if menu:
                MENU.rename(stage / 'menu')
            if login:
                LOGIN.unlink()
    except Exception:
        if initialized:
            PREFS.unlink()
        if created:
            MENU.unlink()
        if placed:
            DEST.rename(new)
        if prior.exists():
            prior.rename(DEST)
        if (stage / 'menu').exists():
            (stage / 'menu').rename(MENU)
        raise
    else:
        if prior.exists():
            inventory(prior)
            shutil.rmtree(prior)
        (stage / 'menu').unlink(missing_ok=True)
        if action == 'install':
            print(tr('已安装，启动路径', 'Installed. Launch with'), DEST / 'yanxiaobei')
        else:
            print(tr('已卸载，保留设置', 'Uninstalled. Settings retained at'), PREFS)
    finally:
        if new.exists():
            shutil.rmtree(new)
        if not any(stage.iterdir()):
            stage.rmdir()
        else:
            print(tr('请检查保留的备份', 'Check the backup at'), stage, file=sys.stderr)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='燕小北 · 安装与卸载 / YanXiaoBei setup')
    parser.add_argument('action', choices=['install', 'uninstall'])
    parser.add_argument('--lang', choices=['zh-CN', 'en'], default=language())
    args = parser.parse_args()
    LANG = args.lang
    try:
        perform(args.action)
    except ValueError as exc:
        sys.exit(str(exc) if type(exc) is ValueError else tr('无效的安装清单。', 'Invalid package manifest.'))
    except (KeyError, OSError, TypeError, AttributeError) as exc:
        sys.exit(tr('操作失败，请检查安装文件和权限。', 'Check the package and directory permissions.') + ' ' + type(exc).__name__)
