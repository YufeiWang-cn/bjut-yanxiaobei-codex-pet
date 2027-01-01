#!/usr/bin/env python3
"""Exercise the actual archive as a non-root desktop user with no real preferences."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile


def run(cmd, ok=True):
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=90)
    if (result.returncode == 0) != ok:
        raise RuntimeError([cmd, result.returncode, result.stdout, result.stderr])
    return result.stdout + result.stderr


with tempfile.TemporaryDirectory(prefix='燕小北 Linux 100% ') as temp:
    home = Path(temp)
    os.environ.update(HOME=temp, XDG_CONFIG_HOME=str(home / 'config'), XDG_DATA_HOME=str(home / 'data'))
    archive = Path(sys.argv[1]).resolve()
    run(['tar', 'xzf', archive, '-C', home])
    source = home / archive.name.removesuffix('.tar.gz')
    config = home / 'config/BJUT-YanXiaoBei/linux.json'
    target = home / 'data/BJUT-YanXiaoBei'
    menu = home / 'data/applications/bjut-yanxiaobei.desktop'
    login = home / 'config/autostart/bjut-yanxiaobei.desktop'
    install = [source / 'install.sh', '--lang', 'en']
    remove = [target / 'uninstall.sh']
    assert os.access(source / 'yanxiaobei', os.X_OK)
    run([source / 'uninstall.sh'], False)
    assert 'Installed' in run(install)
    assert json.loads(config.read_text())['language'] == 'en'
    assert '100%%' in menu.read_text() and not login.exists()
    assert os.access(target / 'yanxiaobei', os.X_OK)
    config.parent.mkdir(parents=True, exist_ok=True)
    prefs = json.dumps(dict(language='en', scale=120, followCodex=True, x=-640, y=8, notify=True))
    config.write_text(prefs)
    code = "const host=require(process.argv[1]);host.toggleLogin(host.installedPath);"
    run(['node', '-e', code, target / 'resources/app/lib/linux.cjs'])
    original = login.read_bytes()
    assert '--follow-login' in login.read_text()
    # Exercise an older valid manifest, then upgrade to the real package.
    index = target / 'yanxiaobei-package.json'
    older = json.loads(index.read_text())
    older['version'] = '0.0.1'
    index.write_text(json.dumps(older))
    assert '已安装' in run([install[0], '--lang', 'zh-CN'])
    assert index.read_bytes() == (source / index.name).read_bytes()
    assert config.read_text() == prefs and login.read_bytes() == original
    extra = target / 'unrelated.txt'
    extra.write_text('preserve')
    run(install, False)
    run(remove, False)
    assert extra.read_text() == 'preserve'
    extra.unlink()
    extra.symlink_to(config)
    run(remove, False)
    extra.unlink()
    menu.write_text('foreign entry')
    run(remove, False)
    assert menu.read_text() == 'foreign entry'
    menu.write_text(login.read_text().replace(' --follow-login', ''))
    assert 'Uninstalled' in run(remove)
    assert not any(p.exists() for p in (target, menu, login))
    assert config.read_text() == prefs and not list(target.parent.glob('.yanxiaobei-*'))
    print('PASS Linux installation, upgrade, preferences, autostart, ownership, removal')
