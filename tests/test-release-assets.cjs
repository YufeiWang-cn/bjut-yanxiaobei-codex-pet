'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { crc32, deflateRawSync, gzipSync } = require('node:zlib');
const { verify, assemble, names } = require('../scripts/Assemble-Release.cjs');

const stable = fs.readFileSync(path.resolve(__dirname, '../VERSION.txt'), 'utf8').trim();
const sums = 'SHA256SUMS.txt';
const sha = bytes => createHash('sha256').update(bytes).digest('hex').toUpperCase();
const read = (dir, name) => fs.readFileSync(path.join(dir, name));
function put(dir, name, data) { fs.writeFileSync(path.join(dir, name), data); }
function setSums(dir, files, manifest = sums) {
  put(dir, manifest, files.map(name => sha(read(dir, name)) + '  ' + name + '\n').join(''));
}

// Tiny fixtures cover both stored and deflated members without a ZIP dependency.
function zip(files) {
  const members = [], records = [];
  let offset = 0;
  for (const [file, value] of Object.entries(files)) {
    const name = Buffer.from(file), raw = Buffer.from(value);
    const method = raw.length > 10 ? 8 : 0;
    const data = method ? deflateRawSync(raw) : raw;
    const header = Buffer.alloc(30), index = Buffer.alloc(46);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(method, 8);
    header.writeUInt32LE(crc32(raw), 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(raw.length, 22);
    header.writeUInt16LE(name.length, 26);
    index.writeUInt32LE(0x02014b50);
    header.copy(index, 6, 4);
    index.writeUInt32LE(offset, 42);
    records.push(index, name);
    members.push(header, name, data);
    offset += header.length + name.length + data.length;
  }
  const end = Buffer.alloc(22), directory = Buffer.concat(records);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(records.length / 2, 8);
  end.writeUInt16LE(records.length / 2, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...members, directory, end]);
}

// Minimal USTAR members with executable modes and the same paths used by the Linux build.
function linuxArchive(root, version, arch, bridge) {
  const elf = Buffer.alloc(64);
  elf.writeUInt32LE(0x464c457f);
  elf.set([2, 1, 1], 4);
  elf.writeUInt16LE(arch === 'arm64' ? 183 : 62, 18);
  const blocks = [];
  for (const [member, content] of Object.entries({
    'yanxiaobei': elf,
    'resources/app/package.json': JSON.stringify({ name: 'bjut-yanxiaobei-linux', version }),
    'resources/runtime/quota-bridge.js': bridge,
    'install.sh': '#!/bin/sh\n', 'uninstall.sh': '#!/bin/sh\n', 'manage.py': 'pass\n'
  })) {
    const data = Buffer.from(content);
    const header = Buffer.alloc(512);
    header.write(root + '/' + member);
    header.write('0000755\0' + '0000000\0' + '0000000\0', 100);
    header.write(data.length.toString(8).padStart(11, '0'), 124);
    header.write('00000000000', 136);
    header.fill(32, 148, 156);
    header.write('0', 156);
    header.write('ustar\0' + '00', 257);
    const checksum = header.reduce((sum, byte) => sum + byte, 0);
    header.write(checksum.toString(8).padStart(6, '0') + '\0 ', 148);
    blocks.push(header, data, Buffer.alloc((512 - data.length % 512) % 512));
  }
  return gzipSync(Buffer.concat([...blocks, Buffer.alloc(1024)]));
}

function example(t, version = '0.3.0-rc.3', broken = {}) {
  const parent = path.resolve(__dirname, '../.test-output');
  fs.mkdirSync(parent, { recursive: true });
  const dir = fs.mkdtempSync(path.join(parent, '汇总测试 (1) '));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const files = { version, out: path.join(dir, 'release') };
  const make = key => { files[key] = path.join(dir, key); fs.mkdirSync(files[key]); };
  const bridge = "const BRIDGE_VERSION = '" + version + "';";
  for (const arch of version === stable ? ['x64', 'arm64'] : ['x64']) {
    const key = arch === 'arm64' ? 'windows-arm64' : 'windows';
    make(key);
    const win = 'YanXiaoBei-' + version + '-win-' + arch;
    const portable = zip({
      [win + '/VERSION.txt']: broken.portable || version,
      [win + '/runtime/quota-bridge.js']: bridge,
      [win + '/runtime/node.exe']: 'node',
      [win + '/YanXiaoBei.exe']: 'app'
    });
    const length = Buffer.alloc(4);
    length.writeUInt32LE(portable.length);
    const pe = Buffer.alloc(70);
    pe.write('MZ');
    pe.writeUInt32LE(64, 60);
    pe.write('PE', 64);
    pe.writeUInt16LE(arch === 'arm64' ? 0xaa64 : 0x8664, 68);
    const installer = Buffer.concat([pe, Buffer.from(sha(broken.setup || portable), 'utf16le'), length, portable]);
    if (broken.payload) installer[installer.length - 1] ^= 1;
    put(files[key], win + '.zip', portable);
    put(files[key], win + '-Setup.exe', installer);
    setSums(files[key], [win + '.zip', win + '-Setup.exe']);
  }
  if (version === stable) {
    for (const arch of ['x64', 'arm64']) {
      const key = 'linux-' + arch, root = 'bjut-yanxiaobei-linux-' + version + '-' + arch;
      const name = root + '.tar.gz';
      make(key);
      put(files[key], name, linuxArchive(root, version, broken.linuxArch || arch, bridge));
      setSums(files[key], [name], name + '.sha256');
    }
  }
  for (const arch of ['x64', 'arm64']) {
    make(arch);
    const dir = files[arch], name = 'bjut-yanxiaobei-macos-' + version + '-' + arch;
    const binary = Buffer.alloc(8);
    binary.writeUInt32LE(0xfeedfacf);
    binary.writeUInt32LE((broken.arch || arch) === 'arm64' ? 0x0100000c : 0x01000007, 4);
    const prefix = 'BJUT YanXiaoBei.app/Contents/';
    put(dir, name + '.zip', zip({
      [prefix + 'MacOS/BJUT YanXiaoBei']: binary,
      [prefix + 'Resources/runtime/quota-bridge.js']: bridge,
      [prefix + 'Info.plist']: '<key>CFBundleShortVersionString</key>\n<string>' + (broken.mac || version) + '</string>'
    }));
    const dmg = Buffer.alloc(512);
    dmg.write((broken.dmg || 'koly') + arch);
    put(dir, name + '.dmg', dmg);
    for (const ext of ['.zip', '.dmg']) setSums(dir, [name + ext], name + ext + '.sha256');
  }
  if (!version.includes('-')) {
    make('legacy');
    const names = ['native', 'macos', 'windows', 'codex-pet'].map(k => 'bjut-yanxiaobei-' + k);
    for (const base of names) {
      const entries = { [base + '/VERSION.txt']: broken.legacy || version };
      if (base.endsWith('-windows')) entries[base + '/windows-companion/quota-bridge.js'] = bridge;
      put(files.legacy, base + '.zip', zip(entries));
    }
    const script = 'bjut-yanxiaobei-windows.zip';
    const original = read(files.legacy, script);
    const repair = 'bjut-yanxiaobei-repair-0.2.6-0.2.7-to-' + version;
    const kit = {
      [repair + '/Repair.cmd']: 'start',
      [repair + '/README.txt']: '离线修复至 ' + (broken.guide || version),
      [repair + '/Repair-Legacy.ps1']: '/releases/download/v' + (broken.url || version) + '/' + script +
        "\n-TargetVersion '" + (broken.target || version) + "'",
      [repair + '/Updater.ps1']: "$TargetVersion -ne '" + (broken.updater || version) +
        "'\n$expectedHash -ne '" + (broken.pin || sha(original)) + "'",
      [repair + '/SHA256SUMS.txt']: sha(original) + '  ' + script,
      [repair + '/' + script]: broken.inner || original
    };
    put(files.legacy, repair + '.zip', zip(kit));
    setSums(files.legacy, [...names, repair].map(n => n + '.zip'));
  }
  return files;
}

for (const [version, count, sidecars] of [['0.3.0-rc.3', 9, 2], ['0.3.2', 14, 2], [stable, 20, 4]]) {
  test(version + ' produces the exact release, verifies all hashes and leaves original builds intact', async t => {
    const opts = example(t, version);
    const original = read(opts.windows, sums);
    assert.equal(await assemble(opts), count);
    assert.deepEqual(read(opts.windows, sums), original);
    const names = fs.readdirSync(opts.out);
    assert.equal(names.length, count);
    assert.equal(names.filter(n => n.endsWith('.sha256')).length, sidecars);
    const manifest = read(opts.out, sums).toString().trimEnd().split('\n');
    assert.equal(manifest.length, count - sidecars - 1);
    for (const row of manifest) {
      const [, digest, name] = /^([0-9A-F]{64})  ([\w.-]+)$/.exec(row);
      assert.equal(sha(read(opts.out, name)), digest);
    }
    assert.equal(await verify(version, opts.out), count);
    await assert.rejects(assemble(opts), /already exists/);
    await assert.rejects(verify('0.4.0', opts.out));
    put(opts.out, 'extra.txt', 'x');
    await assert.rejects(verify(version, opts.out), /exactly/);
  });
}

test('bad input cannot leave a partial release or overwrite source files', async t => {
  const opts = example(t);
  await assert.rejects(assemble({ ...opts, version: '../' + stable }), /Expected/);
  await assert.rejects(assemble({ ...opts, version: stable }), /legacy/);
  await assert.rejects(assemble({ ...opts, legacy: opts.windows }), /legacy/);
  await assert.rejects(assemble({ ...opts, out: opts.windows }), /already exists/);
  const win = read(opts.windows, sums);
  put(opts.windows, sums, win.toString().repeat(2));
  await assert.rejects(assemble(opts), /duplicate/);
  put(opts.windows, sums, win);
  const dmg = fs.readdirSync(opts.x64).find(f => f.endsWith('.dmg'));
  put(opts.x64, dmg, 'changed');
  await assert.rejects(assemble(opts), /SHA256 mismatch/);
  assert(!fs.existsSync(opts.out));
  assert(!fs.readdirSync(path.dirname(opts.out)).some(f => f.startsWith('.assemble-')));
});

test('reject changes to Mac ZIPs, sidecar contents and the final manifest', async t => {
  const opts = example(t);
  const name = fs.readdirSync(opts.arm64).find(f => f.endsWith('.zip'));
  const original = read(opts.arm64, name);
  put(opts.arm64, name, 'stale');
  await assert.rejects(assemble(opts), /SHA256 mismatch/);
  put(opts.arm64, name, original);
  await assemble(opts);
  const sidecar = name.replace('.zip', '.dmg.sha256');
  const content = read(opts.out, sidecar);
  put(opts.out, sidecar, content.toString().replace('arm64', 'x64'));
  await assert.rejects(verify(opts.version, opts.out), /Unexpected/);
  put(opts.out, sidecar, '\uFEFF' + content.toString());
  await assert.rejects(verify(opts.version, opts.out), /Unexpected/);
  put(opts.out, sidecar, content);
  const rows = read(opts.out, sums).toString().split('\n');
  put(opts.out, sums, rows.slice(1).join('\n'));
  await assert.rejects(verify(opts.version, opts.out), /Missing checksum/);
});

for (const [issue, expected] of [
  ['setup', /Setup was not built/], ['portable', /Windows application/],
  ['payload', /Setup was not built/], ['dmg', /Invalid DMG trailer/],
  ['linuxArch', /Wrong Linux architecture/], ['arch', /Mac ZIP architecture/], ['mac', /Mac ZIP version/],
  ['legacy', /Stale package/], ['target', /Wrong repair target/],
  ['guide', /Wrong repair target/], ['url', /Wrong repair target/], ['updater', /Wrong repair target/],
  ['pin', /Repair payload/], ['inner', /Repair payload/]
]) {
  test('a fresh outer checksum cannot hide mismatched ' + issue, async t => {
    const opts = example(t, stable, { [issue]: ['arch', 'linuxArch'].includes(issue) ? 'x64' : '0.2.12' });
    await assert.rejects(assemble(opts), expected);
    assert(!fs.existsSync(opts.out));
  });
}

test('a current stable release cannot lose a complete platform group',async t=>{
  const opts = example(t, stable);
  await assert.rejects(assemble({ ...opts, 'windows-arm64': undefined }), /exactly 20/);
  await assert.rejects(assemble({ ...opts, 'linux-x64': undefined, 'linux-arm64': undefined }), /exactly 20/);
  assert(!fs.existsSync(opts.out));
  for (const extra of [{arm:true},{linux:true},{}]) {
    const dir=fs.mkdtempSync(path.join(path.dirname(opts.windows),'partial-'));
    for (const name of names(stable,extra).all) put(dir,name,'');
    await assert.rejects(verify(stable,dir), /exactly 20/);
  }
});

test('Windows ARM64 and Linux artifacts are distinct and never replace the stable compatibility set',async t=>{
  const plan=names(stable,{arm:true,linux:true});
  assert.equal(new Set(plan.all).size,20);
  assert.equal(plan.payloads.length,15);
  assert.deepEqual(plan.legacy,names(stable).legacy);
  assert.equal(names('0.3.3-rc.1',{arm:true,linux:true}).all.length,15);
  const options=example(t,stable);
  await assert.rejects(assemble({...options,'linux-arm64':undefined}),/both Linux/);
  const arm=path.join(path.dirname(options.windows),'win-arm');
  fs.mkdirSync(arm);
  for(const name of plan.armWindows)put(arm,name,read(options.windows,name.replace('-arm64','-x64')));
  setSums(arm,plan.armWindows);
  await assert.rejects(assemble({...options,'windows-arm64':arm}),/Wrong Windows ARM64/);
  assert(!fs.existsSync(options.out));
});
