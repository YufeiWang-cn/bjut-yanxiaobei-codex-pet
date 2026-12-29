'use strict';
// Assemble only existing build products. No git, network or signing side effects.
// --version X.Y.Z[-rc.N] --windows DIR --arm64 DIR --x64 DIR [--legacy DIR] --out NEW_DIR
// --version X.Y.Z[-rc.N] --verify DIR
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { createHash } = require('node:crypto');
const { crc32, inflateRawSync } = require('node:zlib');
const { parse } = require('../macos-companion/lib/version.cjs');

const sums = 'SHA256SUMS.txt';
const architectures = ['arm64', 'x64'];
const scriptZip = 'bjut-yanxiaobei-windows.zip';
const mib = 1024 * 1024;
function check(ok, message) { if (!ok) throw new Error(message); }

function names(version) {
  check(parse(version) && !version.includes('-beta.'), 'Expected X.Y.Z or X.Y.Z-rc.N');
  const win = 'YanXiaoBei-' + version + '-win-x64';
  const windows = [win + '-Setup.exe', win + '.zip'];
  const mac = architectures.map(arch => 'bjut-yanxiaobei-macos-' + version + '-' + arch);
  const legacy = version.includes('-') ? [] : [
    'bjut-yanxiaobei-codex-pet.zip', 'bjut-yanxiaobei-native.zip', scriptZip,
    'bjut-yanxiaobei-macos.zip', 'bjut-yanxiaobei-repair-0.2.6-0.2.7-to-' + version + '.zip'
  ];
  const payloads = [...windows, ...mac.flatMap(base => [base + '.dmg', base + '.zip']), ...legacy];
  return { windows, mac, legacy, payloads, all: [...payloads, ...mac.map(b => b + '.dmg.sha256'), sums] };
}

function file(dir, name, limit = 384 * mib) {
  const full = path.join(dir, name);
  const s = fs.lstatSync(full);
  check(s.isFile() && s.size > 0 && s.size <= limit, 'Not a valid release file: ' + full);
  return full;
}

async function hash(filename) {
  const digest = createHash('sha256');
  for await (const chunk of fs.createReadStream(filename)) digest.update(chunk);
  return digest.digest('hex').toUpperCase();
}

function manifest(dir, expected, filename = sums) {
  const data = fs.readFileSync(file(dir, filename, filename === sums ? 65536 : 4096), 'utf8');
  const rows = new Map();
  for (const line of data.replace(/\r?\n$/, '').split(/\r?\n/)) {
    const m = /^([\da-fA-F]{64})  ([\w.-]+)$/.exec(line);
    check(m && expected.includes(m[2]) && !rows.has(m[2]), 'Unexpected or duplicate entry in ' + path.join(dir, filename));
    rows.set(m[2], m[1].toUpperCase());
  }
  for (const name of expected) check(rows.has(name), 'Missing checksum: ' + name);
  return rows;
}

// Read only selected members of the project's ZIP32 archives, without extracting
// files or running any packaged code. Full source comparisons live in Audit-Release.ps1.
function inspectZip(filename, inspect) {
  const fd = fs.openSync(filename, 'r');
  const size = fs.fstatSync(fd).size;
  const invalid = 'Invalid build ZIP: ' + path.basename(filename);
  function read(offset, length) {
    check(offset >= 0 && offset + length <= size, invalid);
    const bytes = Buffer.alloc(length);
    check(fs.readSync(fd, bytes, 0, length, offset) === length, invalid);
    return bytes;
  }
  try {
    const end = read(size - 22, 22);
    const count = end.readUInt16LE(10), length = end.readUInt32LE(12), start = end.readUInt32LE(16);
    check(end.readUInt32LE(0) === 0x06054b50 && start + length === size - 22 && length <= 8 * mib, invalid);
    const index = read(start, length), entries = new Map();
    let i = 0;
    for (let k = 0; k < count; k++) {
      check(i + 46 <= length && index.readUInt32LE(i) === 0x02014b50, invalid);
      const n = index.readUInt16LE(i + 28);
      const name = index.toString('utf8', i + 46, i + 46 + n);
      check(name && !entries.has(name) && !name.startsWith('/') && !name.includes('\\') &&
        !name.split('/').includes('..'), invalid);
      entries.set(name, i);
      i += 46 + n + index.readUInt16LE(i + 30) + index.readUInt16LE(i + 32);
    }
    check(i === length, invalid);
    function get(name, limit = mib) {
      const p = entries.get(name);
      check(p !== undefined, 'Missing ZIP entry: ' + name);
      const offset = index.readUInt32LE(p + 42), local = read(offset, 30);
      const method = index.readUInt16LE(p + 10), compressed = index.readUInt32LE(p + 20);
      const raw = index.readUInt32LE(p + 24), n = local.readUInt16LE(26);
      const at = offset + 30 + n + local.readUInt16LE(28);
      check(local.readUInt32LE(0) === 0x04034b50 && read(offset + 30, n).toString() === name &&
        [0, 8].includes(method) && local.readUInt16LE(8) === method && raw <= limit &&
        compressed <= limit + 65536 && at + compressed <= start, invalid);
      const data = read(at, compressed);
      const bytes = method === 0 ? data : inflateRawSync(data, { maxOutputLength: limit });
      check(bytes.length === raw && crc32(bytes) === index.readUInt32LE(p + 16), invalid);
      return bytes;
    }
    inspect(get, entries);
  } finally { fs.closeSync(fd); }
}

function slice(filename, offset, length) {
  const fd = fs.openSync(filename, 'r');
  try {
    const bytes = Buffer.alloc(length);
    check(offset >= 0 && fs.readSync(fd, bytes, 0, length, offset) === length, 'Truncated file: ' + filename);
    return bytes;
  } finally { fs.closeSync(fd); }
}

function inspectPackages(dir, version, plan, hashes) {
  const [setup, portable] = plan.windows;
  const stamp = "const BRIDGE_VERSION = '" + version + "';";
  const root = portable.slice(0, -4) + '/';
  const exe = fs.readFileSync(file(dir, setup, 256 * mib));
  // The installer contains the exact ZIP as a length-prefixed managed resource.
  const archive = path.join(dir, portable);
  const start = exe.indexOf(slice(archive, 0, 128)), size = fs.statSync(archive).size;
  check(exe.toString('ascii', 0, 2) === 'MZ' && start >= 4 && exe.readUInt32LE(start - 4) === size &&
    exe.includes(Buffer.from(hashes.get(portable), 'utf16le')) &&
    createHash('sha256').update(exe.subarray(start, start + size)).digest('hex').toUpperCase() === hashes.get(portable),
    'Setup was not built from this portable ZIP');
  inspectZip(archive, (get, entries) => {
    check(entries.has(root + 'YanXiaoBei.exe') && entries.has(root + 'runtime/node.exe') &&
      get(root + 'VERSION.txt').toString().trim() === version &&
      get(root + 'runtime/quota-bridge.js').includes(stamp), 'Wrong Windows application version');
  });
  for (const [i, base] of plan.mac.entries()) {
    const arch = architectures[i];
    const image = path.join(dir, base + '.dmg');
    check(slice(image, fs.statSync(image).size - 512, 4).toString() === 'koly', 'Invalid DMG trailer: ' + arch);
    inspectZip(path.join(dir, base + '.zip'), get => {
      const prefix = 'BJUT YanXiaoBei.app/Contents/';
      const plist = get(prefix + 'Info.plist').toString();
      const bin = get(prefix + 'MacOS/BJUT YanXiaoBei', 8 * mib);
      check(bin.readUInt32LE(0) === 0xfeedfacf && bin.readUInt32LE(4) === (arch === 'arm64' ? 0x0100000c : 0x01000007),
        'Wrong Mac ZIP architecture: ' + arch);
      check(/<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)<\/string>/.exec(plist)?.[1] === version &&
        get(prefix + 'Resources/runtime/quota-bridge.js').includes(stamp), 'Wrong Mac ZIP version: ' + arch);
    });
  }
  if (!plan.legacy.length) return;
  for (const zip of plan.legacy.slice(0, -1)) {
    inspectZip(file(dir, zip, 128 * mib), get => {
      const prefix = zip.slice(0, -4) + '/';
      check(get(prefix + 'VERSION.txt').toString().trim() === version, 'Stale package version: ' + zip);
      if (zip === scriptZip) check(get(prefix + 'windows-companion/quota-bridge.js').includes(stamp), 'Stale Windows script bridge');
    });
  }
  const repair = plan.legacy.at(-1), digest = hashes.get(scriptZip);
  inspectZip(path.join(dir, repair), (get, entries) => {
    const prefix = repair.slice(0, -4) + '/';
    const launcher = get(prefix + 'Repair-Legacy.ps1'), updater = get(prefix + 'Updater.ps1');
    check(entries.size === 6 && get(prefix + 'Repair.cmd').length && get(prefix + 'README.txt').toString().split(/\r?\n/, 1)[0].endsWith('离线修复至 ' + version) &&
      launcher.includes("-TargetVersion '" + version + "'") &&
      launcher.includes('/releases/download/v' + version + '/' + scriptZip) &&
      updater.includes("$TargetVersion -ne '" + version + "'"), 'Wrong repair target');
    check(get(prefix + sums).toString().trim() === digest + '  ' + scriptZip &&
      updater.includes("$expectedHash -ne '" + digest + "'") &&
      createHash('sha256').update(get(prefix + scriptZip, 128 * mib)).digest('hex').toUpperCase() === digest,
      'Repair payload does not match Windows script ZIP');
  });
}

async function verify(version, dir) {
  const plan = names(version);
  const files = fs.readdirSync(dir);
  check(files.length === plan.all.length && plan.all.every(f => files.includes(f)),
    'Expected exactly ' + plan.all.length + ' release files for ' + version);
  const hashes = manifest(dir, plan.payloads);
  for (const [name, expected] of hashes) {
    check(await hash(file(dir, name)) === expected, 'SHA256 mismatch: ' + name);
  }
  for (const base of plan.mac) {
    const dmg = base + '.dmg';
    check(manifest(dir, [dmg], dmg + '.sha256').get(dmg) === hashes.get(dmg), 'DMG checksum mismatch: ' + dmg);
  }
  inspectPackages(dir, version, plan, hashes);
  return plan.all.length;
}

async function assemble({ version, windows, arm64, x64, legacy, out }) {
  const plan = names(version);
  check(windows && arm64 && x64 && out, 'Required: --windows DIR --arm64 DIR --x64 DIR --out NEW_DIR');
  check(Boolean(legacy) === Boolean(plan.legacy.length), 'Use --legacy DIR for stable releases only');
  check(!fs.existsSync(out), 'Output already exists: ' + out);
  const hashes = manifest(windows, plan.windows);
  if (legacy) for (const [name, sha] of manifest(legacy, plan.legacy)) hashes.set(name, sha);
  // A staging directory on the same volume keeps incomplete output out of the release directory.
  const temp = fs.mkdtempSync(path.join(path.dirname(path.resolve(out)), '.assemble-'));
  try {
    function copy(dir, name) {
      fs.copyFileSync(file(dir, name), path.join(temp, name), fs.constants.COPYFILE_EXCL);
    }
    for (const name of plan.windows) copy(windows, name);
    for (const name of plan.legacy) copy(legacy, name);
    for (const [i, dir] of [arm64, x64].entries()) {
      const base = plan.mac[i], dmg = base + '.dmg', zip = base + '.zip';
      for (const name of [dmg, dmg + '.sha256', zip]) copy(dir, name);
      hashes.set(dmg, manifest(dir, [dmg], dmg + '.sha256').get(dmg));
      const zipSums = fs.existsSync(path.join(dir, zip + '.sha256'))
        ? manifest(dir, [zip], zip + '.sha256') : manifest(dir, plan.payloads);
      hashes.set(zip, zipSums.get(zip));
    }
    const lines = plan.payloads.map(name => hashes.get(name) + '  ' + name + '\n');
    fs.writeFileSync(path.join(temp, sums), lines.join(''), { flag: 'wx' });
    const count = await verify(version, temp);
    check(!fs.existsSync(out), 'Output already exists: ' + out);
    fs.renameSync(temp, out);
    return count;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

if (require.main === module) {
  const options = Object.fromEntries(['version', 'windows', 'arm64', 'x64', 'legacy', 'out', 'verify']
    .map(name => [name, { type: 'string' }]));
  (async () => {
    const { values } = parseArgs({ options });
    if (values.verify) check(Object.keys(values).length === 2, 'Use --version VERSION --verify DIR');
    const count = values.verify ? await verify(values.version, values.verify) : await assemble(values);
    console.log('PASS ' + values.version + ': ' + count + ' release files and all checksums verified.');
  })().catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { verify, assemble, names };
