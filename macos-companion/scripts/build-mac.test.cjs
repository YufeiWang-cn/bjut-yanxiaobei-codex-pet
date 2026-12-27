'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pkg = require('../package.json');
const { assetName } = require('../lib/releases.cjs');
const { writeChecksum, stampBridge, signingOptions } = require('./build-mac.cjs');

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
