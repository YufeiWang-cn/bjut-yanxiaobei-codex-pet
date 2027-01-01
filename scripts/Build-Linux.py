#!/usr/bin/env python3
"""Build a self-contained Linux portable archive with an optional user install."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import stat
import subprocess
import tarfile
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'macos-companion'
# Electron v44.1.1 release SHASUMS256.txt. Update both pins with package.json.
PINS = {
    'x64': ('043327f5bf2c492f744a806544d1aabd0dbec8674f10d3043ef0c455291b3a33', 62),
    'arm64': ('b06e4dfbed6689f5b2065666d52a5221e842c266b6902a01f352b7ebd8ce1784', 183),
}


def digest(file):
    sha = hashlib.sha256()
    with file.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            sha.update(chunk)
    return sha.hexdigest()


def runtime(folder, arch, archive):
    name = 'electron-v44.1.1-linux-' + arch + '.zip'
    if archive is None:
        archive = folder.parent / name
        subprocess.run(['curl', '--fail', '--location', '--retry', '3', '--output', str(archive),
                        'https://github.com/electron/electron/releases/download/v44.1.1/' + name], check=True)
    pin, machine = PINS[arch]
    if digest(archive) != pin:
        raise ValueError('Electron checksum mismatch: ' + name)
    with zipfile.ZipFile(archive) as z:
        for item in z.infolist():
            if item.filename == 'resources/default_app.asar':
                continue
            target = Path(z.extract(item, folder))
            target.chmod(0o755 if item.is_dir() or item.external_attr >> 16 & stat.S_IXUSR else 0o644)
    exe = (folder / 'electron').rename(folder / 'yanxiaobei')
    exe.chmod(0o755)
    with exe.open('rb') as f:
        header = f.read(20)
    if header[:6] != b'\x7fELF\x02\x01' or int.from_bytes(header[18:20], 'little') != machine:
        raise ValueError('Invalid ELF architecture')


def bundle(folder, version, arch):
    resources = folder / 'resources'
    app = resources / 'app'
    app.mkdir(parents=True)
    for name in ['main.cjs', 'preload.cjs']:
        shutil.copyfile(SRC / name, app / name)
    (app / 'lib').mkdir()
    for name in ['model.cjs', 'diagnostics.cjs', 'version.cjs', 'settings.cjs', 'host-process.cjs', 'releases.cjs', 'linux.cjs']:
        shutil.copyfile(SRC / 'lib' / name, app / 'lib' / name)
    (app / 'ui').mkdir()
    for name in ['index.html', 'renderer.js', 'locale.js', 'style.css']:
        shutil.copyfile(SRC / 'ui' / name, app / 'ui' / name)
    manifest = json.loads((SRC / 'assets/manifest.json').read_text())
    if len(manifest) != 63:
        raise ValueError('Expected 57 frames and 6 resources')
    for name, sha in manifest.items():
        src = SRC / name
        if not name.startswith(('assets/', 'runtime/')) or '..' in Path(name).parts or digest(src) != sha:
            raise ValueError('Stale or unexpected resource: ' + name)
        dest = (resources if name.startswith('runtime/') else app) / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dest)
    (app / 'package.json').write_text(json.dumps({
        'name': 'bjut-yanxiaobei-linux', 'version': version, 'main': 'main.cjs', 'license': 'MIT'
    }) + '\n')
    shutil.copyfile(ROOT / 'START-HERE.html', resources / 'START-HERE.html')
    for name in ['install.sh', 'uninstall.sh', 'manage.py']:
        shutil.copyfile(SRC / 'linux' / name, folder / name)
        (folder / name).chmod(0o755 if name.endswith('.sh') else 0o644)
    inventory = {str(p.relative_to(folder)): digest(p) for p in sorted(folder.rglob('*')) if p.is_file()}
    (folder / 'yanxiaobei-package.json').write_text(json.dumps({
        'product': 'bjut-yanxiaobei-linux', 'version': version, 'arch': arch, 'files': inventory
    }, indent=2) + '\n')


def normalized(member):
    member.uid = member.gid = member.mtime = 0
    member.uname = member.gname = ''
    return member


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--arch', choices=PINS, required=True)
    parser.add_argument('--out', required=True, type=Path)
    parser.add_argument('--runtime', type=Path, help='Pinned Electron Linux zip for offline builds')
    args = parser.parse_args()
    version = (ROOT / 'VERSION.txt').read_text().strip()
    package = json.loads((SRC / 'package.json').read_text())
    if package['version'] != version or package['devDependencies']['electron'] != '44.1.1':
        raise ValueError('Version or Electron pins are out of sync')
    name = 'bjut-yanxiaobei-linux-' + version + '-' + args.arch
    output = args.out / (name + '.tar.gz')
    checksum = args.out / (output.name + '.sha256')
    if output.exists() or checksum.exists() or output.is_symlink() or checksum.is_symlink():
        raise FileExistsError('Refusing to overwrite an existing build')
    with tempfile.TemporaryDirectory(prefix='yanxiaobei-build-') as tmp:
        folder = Path(tmp) / name
        folder.mkdir()
        runtime(folder, args.arch, args.runtime)
        bundle(folder, version, args.arch)
        archive = Path(tmp) / output.name
        with tarfile.open(archive, 'w:gz', format=tarfile.USTAR_FORMAT, compresslevel=5) as tar:
            tar.add(folder, arcname=name, filter=normalized)
        row = digest(archive) + '  ' + output.name + '\n'
        args.out.mkdir(parents=True, exist_ok=True)
        with output.open('xb') as f, archive.open('rb') as source:
            shutil.copyfileobj(source, f)
        with checksum.open('x') as f:
            f.write(row)
        print(row.strip())


if __name__ == '__main__':
    main()
