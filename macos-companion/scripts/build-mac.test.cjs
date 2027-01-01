'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pkg = require('../package.json');
const { assetName } = require('../lib/releases.cjs');
const { buildOnRunner, writeChecksum, stampBridge, signingOptions } = require('./build-mac.cjs');
const { rehearsalVersion, releasedVersions, requiresRegistration } = require('./test-installed.cjs');

test('published upgrade baselines keep legacy and registered installation paths',()=>{
  assert.deepEqual(releasedVersions,['0.3.0-rc.1','0.3.0-rc.2','0.3.0-rc.3','0.3.0','0.3.1','0.3.2']);
  assert.deepEqual(releasedVersions.filter(requiresRegistration),['0.3.1','0.3.2']);
  assert.equal(requiresRegistration('0.3.0-beta.4'),false);
  assert.equal(requiresRegistration(pkg.version),true);
  assert.throws(()=>requiresRegistration('invalid'),/Invalid upgrade baseline/);
});

test('isolated upgrade fixture follows the checked-out patch or the final preview target',()=>{
  assert.equal(rehearsalVersion('0.3.9'),'0.3.10');
  assert.equal(rehearsalVersion('1.0.2-rc.9'),'1.0.2');
  assert.throws(()=>rehearsalVersion('0.3.1.1'));
  assert.throws(()=>rehearsalVersion('0.3.99999999'));
});

function temp(t) {
  const parent = path.resolve(__dirname, '../.test-output');
  fs.mkdirSync(parent, { recursive: true });
  const dir = fs.mkdtempSync(path.join(parent, 'build-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('DMG and ZIP names for both architectures and SHA256 sidecars agree with the updater', async t => {
  const dir = temp(t);
  for (const arch of ['x64', 'arm64']) {
    for (const ext of ['dmg','zip']) {
      const name = pkg.build.artifactName.replace('${version}', pkg.version).replace('${arch}', arch).replace('${ext}', ext);
      assert.equal(name, assetName(pkg.version, arch).replace(/\.dmg$/, '.' + ext));
      const file = path.join(dir, name);
      fs.writeFileSync(file, 'abc');
      await writeChecksum(file);
      assert.equal(fs.readFileSync(file + '.sha256', 'utf8'),
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  ' + name + '\n');
    }
  }
  await assert.rejects(writeChecksum(path.join(dir, 'missing.dmg')), { code: 'ENOENT' });
  assert(!fs.existsSync(path.join(dir, 'missing.dmg.sha256')));
});

test('only the packaged copy of the bridge is versioned even when hard-linked', t => {
  const dir = temp(t);
  const source = path.join(dir, 'original.js');
  const bridge = path.join(dir, 'runtime', 'quota-bridge.js');
  fs.mkdirSync(path.dirname(bridge));
  fs.copyFileSync(path.resolve(__dirname, '../runtime/quota-bridge.js'), source);
  const original = fs.readFileSync(source, 'utf8');
  fs.linkSync(source, bridge);
  stampBridge(dir);
  assert.equal(fs.readFileSync(source, 'utf8'), original);
  assert(fs.readFileSync(bridge, 'utf8').includes("const BRIDGE_VERSION = '" + pkg.version + "';"));
  fs.writeFileSync(bridge, 'unexpected contents');
  assert.throws(() => stampBridge(dir), /one bridge version/);
});

test('ad-hoc and Developer ID signing settings stay separate', t => {
  const dir = temp(t);
  const preview = signingOptions(dir, {});
  assert.equal(preview.identity, '-');
  assert.equal(preview.notarize, false);
  assert.match(fs.readFileSync(preview.entitlements, 'utf8'), /allow-jit/);
  assert.match(fs.readFileSync(preview.entitlements, 'utf8'), /disable-library-validation/);
  assert.throws(() => signingOptions(dir, { YXB_MAC_NOTARIZE: '1' }), /Developer ID/);
  assert.throws(() => signingOptions(dir, { YXB_MAC_NOTARIZE: 'true' }), /0 or 1/);
  const release = signingOptions(dir, { YXB_MAC_IDENTITY: 'Example', YXB_MAC_NOTARIZE: '1' });
  assert.equal(release.identity, 'Example');
  assert.equal(release.forceCodeSigning, true);
  assert.equal(release.notarize, true);
  assert.doesNotMatch(fs.readFileSync(release.entitlements, 'utf8'), /disable-library-validation/);
});

test('DMG includes the app and Applications link, bundled guide and maintenance entrypoint', () => {
  assert(pkg.build.dmg.contents.some(item => item.type === 'file' && !item.path));
  assert(pkg.build.dmg.contents.some(item => item.type === 'link' && item.path === '/Applications'));
  const resources = Object.fromEntries(pkg.build.extraResources.map(item => [item.to, item.from]));
  assert.equal(resources['START-HERE.html'], 'START-HERE.html');
  assert.equal(resources['maintenance.cjs'], 'lib/maintenance.cjs');
  assert(pkg.build.files.includes('lib/**'));
  assert.notEqual(pkg.build.electronFuses?.runAsNode, false);
  assert.equal(pkg.build.mac.hardenedRuntime, true);
});

test('only a transient dmgbuild eject conflict on CI gets one complete rebuild', async () => {
  const busy = new Error('dmgbuild.core.DMGError: Unable to detach device cleanly: hdiutil: couldn\'t eject "disk2" - Resource busy');
  const other = new Error('codesign: Resource busy');
  for (const [mode, ci, failure, retry] of [
    ['dist', 'true', busy, true], ['dist', 'false', busy, false],
    ['pack', 'true', busy, false], ['dist', 'true', other, false]
  ]) {
    const calls = [];
    const result = buildOnRunner(mode, 'x64', async (goal, arch) => {
      calls.push([goal, arch]);
      if (calls.length === 1) throw failure;
    }, async ms => calls.push(ms), ci);
    if (retry) await result;
    else await assert.rejects(result, error => error === failure);
    assert.deepEqual(calls, retry ? [[mode, 'x64'], 15000, [mode, 'x64']] : [[mode, 'x64']]);
  }
  let attempts = 0;
  await assert.rejects(buildOnRunner('dist', 'arm64', async () => {
    attempts++;
    throw busy;
  }, async () => {}, 'true'), error => error === busy);
  assert.equal(attempts, 2);
});
