'use strict';
// Assemble only existing build products. No git, network or signing side effects.
// --version X.Y.Z[-rc.N] --windows DIR --arm64 DIR --x64 DIR [--legacy DIR] --out NEW_DIR
// For v0.3.3 and later, also supply: --windows-arm64 DIR and/or both --linux-arm64 DIR --linux-x64 DIR
// --version X.Y.Z[-rc.N] --verify DIR
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { createHash } = require('node:crypto');
const { crc32, inflateRawSync } = require('node:zlib');
const { parse, compare } = require('../macos-companion/lib/version.cjs');

const sums = 'SHA256SUMS.txt';
const architectures = ['arm64', 'x64'];
const scriptZip = 'bjut-yanxiaobei-windows.zip';
const mib = 1024 * 1024;
function check(ok, message) { if (!ok) throw new Error(message); }

function names(version, extra = {}) {
  check(parse(version) && !version.includes('-beta.'), 'Expected X.Y.Z or X.Y.Z-rc.N');
  const win = 'YanXiaoBei-' + version + '-win-x64';
  const windows = [win + '-Setup.exe', win + '.zip'];
  const mac = architectures.map(arch => 'bjut-yanxiaobei-macos-' + version + '-' + arch);
  const legacy = version.includes('-') ? [] : [
    'bjut-yanxiaobei-codex-pet.zip', 'bjut-yanxiaobei-native.zip', scriptZip,
    'bjut-yanxiaobei-macos.zip', 'bjut-yanxiaobei-repair-0.2.6-0.2.7-to-' + version + '.zip'
  ];
  const armWindows = extra.arm ? windows.map(name=>name.replace("win-x64","win-arm64")) : [];
  const linux = extra.linux ? architectures.map(arch=>"bjut-yanxiaobei-linux-"+version+"-"+arch+".tar.gz") : [];
  const payloads = [...windows, ...armWindows, ...linux, ...mac.flatMap(base => [base + '.dmg', base + '.zip']), ...legacy];
  return { windows, armWindows, linux, mac, legacy, payloads, all: [...payloads, ...linux.map(b=>b+".sha256"), ...mac.map(b => b + '.dmg.sha256'), sums] };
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

function inspectWindows(dir, version, stamp, hashes, [setup, portable]) {
  const root = portable.slice(0, -4) + '/';
  const exe = fs.readFileSync(file(dir, setup, 256 * mib));
  if (portable.endsWith('-arm64.zip')) {
    const pe = exe.length >= 64 ? exe.readUInt32LE(60) : 0;
    check(pe>=64 && pe+6<=exe.length && exe.readUInt32LE(pe)===0x4550 && exe.readUInt16LE(pe+4)===0xaa64, 'Wrong Windows ARM64 installer');
  }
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
}

// Read the generated USTAR subset in a stream, without extracting untrusted names.
async function inspectLinux(filename, version, arch) {
  const {createGunzip}=require('node:zlib');
  const root=path.basename(filename,'.tar.gz')+'/';
  const keep=new Map([['yanxiaobei',20],['resources/app/package.json',4096],
    ['resources/runtime/quota-bridge.js',mib],['install.sh',1024],['uninstall.sh',1024],['manage.py',65536]]);
  const found=new Map(),seen=new Set();
  const stream=fs.createReadStream(filename), gzip=createGunzip();
  stream.on('error',error=>gzip.destroy(error));
  stream.pipe(gzip);
  let buffer=Buffer.alloc(0), skip=0, left=0, name='', total=0, ended=false;
  try {
    for await(const chunk of gzip){
      total+=chunk.length;
      check(total<=768*mib,'Oversized Linux archive');
      buffer=buffer.length?Buffer.concat([buffer,chunk]):chunk;
      while(buffer.length){
        if(skip){
          const n=Math.min(buffer.length,skip);
          if(left){
            const take=Math.min(left,n);
            found.get(name).push(buffer.subarray(0,take));
            left-=take;
          }
          skip-=n;buffer=buffer.subarray(n);continue;
        }
        if(buffer.length<512)break;
        const header=buffer.subarray(0,512);buffer=buffer.subarray(512);
        if(!header.some(Boolean)){ended=true;continue;}
        const key=header.toString('utf8',0,100).split('\0')[0];
        const size=parseInt(header.toString('ascii',124,136),8);
        const mode=parseInt(header.toString('ascii',100,108),8);
        const type=header[156];
        check(!ended&&key.startsWith(root)&&!seen.has(key)&&!key.includes('\\')&&!key.split('/').includes('..')&&
          (type===48||type===53)&&Number.isSafeInteger(size)&&size>=0,'Invalid Linux archive member: '+key);
        seen.add(key);
        name=key.slice(root.length);
        skip=Math.ceil(size/512)*512;
        if(!keep.has(name))continue;
        check(type===48&&size>0&&(name==='yanxiaobei'||size<=keep.get(name)),'Invalid Linux file: '+name);
        if(name==='yanxiaobei'||name.endsWith('.sh'))check(mode&0o100,'Not executable: '+name);
        found.set(name,[]);
        left=Math.min(keep.get(name),size);
      }
    }
  } finally {stream.destroy();}
  check(ended&&!skip&&!buffer.length&&found.size===keep.size,'Incomplete Linux package');
  const elf=Buffer.concat(found.get('yanxiaobei'));
  check(elf.length===20&&elf.readUInt32LE(0)===0x464c457f&&elf[4]===2&&elf[5]===1&&
    elf.readUInt16LE(18)===(arch==='arm64'?183:62),'Wrong Linux architecture: '+arch);
  const pkg=JSON.parse(Buffer.concat(found.get('resources/app/package.json')));
  check(pkg.name==='bjut-yanxiaobei-linux'&&pkg.version===version&&
    Buffer.concat(found.get('resources/runtime/quota-bridge.js')).includes("const BRIDGE_VERSION = '"+version+"';"),
    'Wrong Linux package version');
}

function inspectPackages(dir, version, plan, hashes) {
  const stamp = "const BRIDGE_VERSION = '" + version + "';";
  inspectWindows(dir,version,stamp,hashes,plan.windows);
  if(plan.armWindows.length)inspectWindows(dir,version,stamp,hashes,plan.armWindows);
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

// Historical builds may predate native Windows ARM64 and Linux artifacts.
function releasePlan(version, files = []) {
  const full = compare(version, '0.3.3') >= 0;
  return names(version, {
    arm: full || files.some(n => n.includes('-win-arm64')),
    linux: full || files.some(n => n.startsWith('bjut-yanxiaobei-linux-'))
  });
}

async function verify(version, dir) {
  const files = fs.readdirSync(dir);
  const plan = releasePlan(version, files);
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
  for (const [i, name] of plan.linux.entries()) {
    check(manifest(dir,[name],name+'.sha256').get(name)===hashes.get(name),'Linux checksum mismatch');
    await inspectLinux(file(dir,name),version,architectures[i]);
  }
  inspectPackages(dir, version, plan, hashes);
  return plan.all.length;
}

async function assemble({ version, windows, arm64, x64, legacy, out, 'windows-arm64': winArm, 'linux-x64': linuxX64, 'linux-arm64': linuxArm }) {
  check(!!linuxX64===!!linuxArm,'Supply both Linux architectures');
  const plan = names(version,{arm:!!winArm,linux:!!linuxArm});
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
    if(winArm)for(const [name,sha] of manifest(winArm,plan.armWindows)){
      hashes.set(name,sha);copy(winArm,name);
    }
    for (const [i,name] of plan.linux.entries()) {
      const dir = [linuxArm,linuxX64][i];
      copy(dir,name);copy(dir,name+'.sha256');
      hashes.set(name,manifest(dir,[name],name+'.sha256').get(name));
    }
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
  const options = Object.fromEntries(['version', 'windows', 'windows-arm64', 'linux-arm64', 'linux-x64', 'arm64', 'x64', 'legacy', 'out', 'verify']
    .map(name => [name, { type: 'string' }]));
  (async () => {
    const { values } = parseArgs({ options });
    if (values.verify) check(Object.keys(values).length === 2, 'Use --version VERSION --verify DIR');
    const count = values.verify ? await verify(values.version, values.verify) : await assemble(values);
    console.log('PASS ' + values.version + ': ' + count + ' release files and all checksums verified.');
  })().catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { verify, assemble, names, releasePlan, inspectLinux };
