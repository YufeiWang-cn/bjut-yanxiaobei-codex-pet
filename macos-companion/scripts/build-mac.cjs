'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { createHash } = require('node:crypto');
const { assetName } = require('../lib/releases.cjs');
const pkg = require('../package.json');

const root = path.resolve(__dirname, '..');
const output = path.join(root, pkg.build.directories.output);
const archNames = { arm64: 'arm64', x64: 'x86_64' };

async function writeChecksum(file) {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  fs.writeFileSync(file + '.sha256', hash.digest('hex') + '  ' + path.basename(file) + '\n');
}

function stampBridge(resources) {
  const file = path.join(resources, 'runtime', 'quota-bridge.js');
  const source = fs.readFileSync(file, 'utf8');
  const marker = /^const BRIDGE_VERSION = '[^']+';$/gm;
  assert.equal(source.match(marker)?.length, 1, 'Expected one bridge version');
  // Replace the copy by rename, even when electron-builder hard-links resources on CI.
  const next = file + '.new';
  fs.writeFileSync(next, source.replace(marker, "const BRIDGE_VERSION = '" + pkg.version + "';"), { flag: 'wx' });
  fs.renameSync(next, file);
}

function makeIcon(work) {
  const source = path.join(root, 'assets', 'frames', 'idle', '00.png');
  const dir = path.join(work, 'icon.iconset');
  const icon = path.join(work, 'icon.icns');
  fs.mkdirSync(dir);
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const px = String(size * scale);
      const file = 'icon_' + size + 'x' + size + (scale === 2 ? '@2x' : '') + '.png';
      execFileSync('/usr/bin/sips', ['-z', px, px, source, '--out', path.join(dir, file)]);
    }
  }
  execFileSync('/usr/bin/iconutil', ['-c', 'icns', '-o', icon, dir]);
  return icon;
}

function signingOptions(work, env) {
  const identity = env.YXB_MAC_IDENTITY?.trim() || '-';
  const adhoc = identity === '-';
  assert(['0','1',undefined].includes(env.YXB_MAC_NOTARIZE), 'YXB_MAC_NOTARIZE must be 0 or 1');
  const notarize = env.YXB_MAC_NOTARIZE === '1';
  assert(!notarize || !adhoc, 'Apple notarization requires a Developer ID signing identity');
  // The ad-hoc app and Electron frameworks have no Team ID for library validation.
  const entitlements = path.join(work, 'entitlements.plist');
  fs.writeFileSync(entitlements, [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<plist version="1.0"><dict>',
    '<key>com.apple.security.cs.allow-jit</key><true/>',
    adhoc ? '<key>com.apple.security.cs.disable-library-validation</key><true/>' : '',
    '</dict></plist>'
  ].join('\n'));
  return {
    identity, notarize, entitlements, entitlementsInherit: entitlements,
    ...(adhoc ? { timestamp: 'none', preAutoEntitlements: false } : { type: 'distribution', forceCodeSigning: true })
  };
}

function verifyBundle(bundle, arch, sign) {
  const contents = path.join(bundle, 'Contents');
  const plist = path.join(contents, 'Info.plist');
  const read = key => execFileSync('/usr/bin/plutil', ['-extract', key, 'raw', '-o', '-', plist], { encoding: 'utf8' }).trim();
  assert.equal(read('CFBundleShortVersionString'), pkg.version);
  assert.equal(read('CFBundleIdentifier'), pkg.build.appId);
  assert.equal(read('CFBundleExecutable'), pkg.build.productName);
  const exe = path.join(contents, 'MacOS', pkg.build.productName);
  assert.equal(execFileSync('/usr/bin/lipo', ['-archs', exe], { encoding: 'utf8' }).trim(), archNames[arch]);
  execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle]);
  const details = spawnSync('/usr/bin/codesign', ['-dv', '--verbose=4', bundle], { encoding: 'utf8' });
  assert.equal(details.status, 0, details.stderr);
  if (sign.identity === '-') {
    assert.match(details.stderr, /^Signature=adhoc$/m);
  } else {
    assert.match(details.stderr, /^Authority=Developer ID Application:/m);
    assert.match(details.stderr, /^TeamIdentifier=[A-Z0-9]{10}$/m);
    if (sign.notarize) execFileSync('/usr/bin/xcrun', ['stapler','validate',bundle], { timeout: 120000 });
  }
  const resources = path.join(contents, 'Resources');
  const bridge = fs.readFileSync(path.join(resources, 'runtime', 'quota-bridge.js'), 'utf8');
  assert(bridge.includes("const BRIDGE_VERSION = '" + pkg.version + "';"), 'Bundled bridge version mismatch');
  assert(fs.readFileSync(path.join(resources, 'version.cjs')).equals(fs.readFileSync(path.join(root, 'lib/version.cjs'))));
  for (const { from, to } of pkg.build.extraResources) {
    if (to !== 'runtime') assert(fs.readFileSync(path.join(resources, to)).equals(fs.readFileSync(path.join(root, from))), to);
  }
  assert(fs.statSync(path.join(resources, 'app.asar')).size > 0);
  assert(fs.statSync(path.join(resources, read('CFBundleIconFile'))).size > 0);
  return exe;
}

function smoke(exe, work) {
  const data = path.join(work, 'smoke');
  console.log('Checking packaged startup with isolated settings');
  execFileSync(exe, ['--demo', '--smoke-test'], {
    env: { ...process.env, YANXIAOBEI_DATA_DIR: data, ELECTRON_ENABLE_LOGGING: '1' },
    cwd: work, stdio: 'inherit', timeout: 60000
  });
  const result = JSON.parse(fs.readFileSync(path.join(data, 'smoke-result.json'), 'utf8'));
  assert(result.weeklyOnly && result.isolated && result.tasksRemoved && result.layouts.length === 4);
}

async function buildMac(mode, arch) {
  assert.equal(process.platform, 'darwin', 'Build the macOS app on a Mac');
  assert(['pack', 'dist'].includes(mode), 'Expected pack or dist');
  const dmg = path.join(output, assetName(pkg.version, arch));
  const zip = dmg.replace(/\.dmg$/, '.zip');
  const { build, Platform, Arch } = require('electron-builder');
  const scratch = path.join(root, '.test-output');
  fs.mkdirSync(scratch, { recursive: true });
  const work = fs.mkdtempSync(path.join(scratch, 'build-'));
  try {
    let bundle;
    const sign = signingOptions(work, process.env);
    const targets = mode === 'pack' ? ['dir'] : ['dmg', 'zip'];
    if (mode === 'dist') for (const file of [dmg,zip]) fs.rmSync(file + '.sha256', { force: true });
    const files = await build({
      projectDir: root, publish: 'never', targets: Platform.MAC.createTarget(targets, Arch[arch]),
      config: {
        mac: { ...sign, icon: makeIcon(work), bundleShortVersion: pkg.version },
        afterPack: async ({ appOutDir }) => {
          bundle = path.join(appOutDir, pkg.build.productName + '.app');
          const resources = path.join(bundle, 'Contents', 'Resources');
          stampBridge(resources);
          // Also needed by maintenance.cjs after app.asar is moved out of the way.
          fs.copyFileSync(path.join(root, 'lib/version.cjs'), path.join(resources, 'version.cjs'));
        }
      }
    });
    const exe = verifyBundle(bundle, arch, sign);
    if (process.env.CI === 'true' && arch === process.arch) smoke(exe, work);
    if (mode === 'dist') {
      assert(files.includes(dmg), 'Missing new artifact ' + dmg);
      assert(files.includes(zip), 'Missing new artifact ' + zip);
      execFileSync('/usr/bin/hdiutil', ['verify', dmg], { stdio: 'inherit' });
      const unpacked = path.join(work, 'ZIP 解压验证');
      execFileSync('/usr/bin/ditto', ['-x', '-k', zip, unpacked], { timeout: 180000 });
      const portable = verifyBundle(path.join(unpacked, pkg.build.productName + '.app'), arch, sign);
      if (process.env.CI === 'true' && arch === process.arch) smoke(portable, unpacked);
      await writeChecksum(dmg);
      await writeChecksum(zip);
      console.log('Verified ' + dmg + ' and ' + zip + ' and generated SHA256 checksums.');
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

// dmgbuild can lose a race with Finder while detaching its own temporary disk.
// Retry the whole build once on an ephemeral runner. Never force-eject a device.
async function buildOnRunner(mode, arch, run = buildMac, wait = delay, ci = process.env.CI) {
  try {
    await run(mode, arch);
  } catch (error) {
    if (ci !== 'true' || mode !== 'dist' ||
        !/dmgbuild\.core\.DMGError: Unable to detach device cleanly: hdiutil: couldn't eject "[^"\r\n]+" - Resource busy/.test(error.message)) throw error;
    console.warn('Temporary DMG still busy on runner. Waiting before one full rebuild.');
    await wait(15000);
    await run(mode, arch);
  }
}

if (require.main === module) buildOnRunner(...process.argv.slice(2, 4)).catch(error => {
  console.error(error);
  process.exit(1);
});
module.exports = { buildOnRunner, writeChecksum, stampBridge, signingOptions };
