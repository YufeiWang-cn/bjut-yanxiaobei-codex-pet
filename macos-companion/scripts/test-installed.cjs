'use strict';
// Native macOS integration test. Only use the mounted app and a fresh test root.
// The login item and Trash are simulated so the host user's settings are untouched.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { version } = require('../package.json');
const { assetName } = require('../lib/releases.cjs');
const mac = require('../lib/maintenance.cjs');

async function checkHash(dmg) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(dmg)) hash.update(chunk);
  assert.equal(await fs.readFile(dmg + '.sha256', 'utf8'), hash.digest('hex') + '  ' + path.basename(dmg) + '\n');
}

async function confirmSmoke(child, data) {
  // startAndWait returns an unref'ed process. Poll even if it exited before we got its handle.
  for (let i = 0; i < 600 && child.exitCode === null && child.signalCode === null; i++) await delay(100);
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGKILL');
    for (let i = 0; i < 50 && child.signalCode === null && child.exitCode === null; i++) await delay(100);
  }
  assert.equal(child.exitCode, 0, 'Updated application exited abnormally: ' + child.signalCode);
  const report = JSON.parse(await fs.readFile(path.join(data, 'smoke-result.json'), 'utf8'));
  assert(report.tasksRemoved && report.weeklyOnly && report.offline && report.isolated);
  assert.equal(report.layouts.length, 4);
}

async function exercise(source, work, arch) {
  const root = path.join(work, 'Applications');
  const data = path.join(work, 'data');
  const settings = path.join(data, 'mac-settings.json');
  const prefs = JSON.stringify({ x: 173, y: 121, launchAtLogin: false, tasksVisible: true });
  const unrelated = path.join(data, 'keep.txt');
  await fs.mkdir(data);
  await fs.writeFile(settings, prefs);
  await fs.writeFile(unrelated, 'keep');
  process.env.YANXIAOBEI_DATA_DIR = data;

  const team = await mac.verify(source, version, arch);
  assert.equal(await fs.readlink(path.join(path.dirname(source), 'Applications')), '/Applications');
  const target = await mac.install(source, version, root);
  assert.equal(target, path.join(root, mac.filename));
  assert.equal(await mac.verify(target, version, arch), team);
  const oldID = await mac.identity(target);
  await assert.rejects(mac.install(source, version, root), { code: 'EEXIST' });
  assert.equal(await mac.identity(target), oldID);

  // The standalone updater must still run once app.asar is no longer available.
  const helper = path.join(target, 'Contents', 'Resources', 'maintenance.cjs');
  const result = execFileSync(mac.binary(target), ['-e', 'process.stdout.write(require(process.argv[1]).current)', helper], {
    cwd: work, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, timeout: 20000, encoding: 'utf8'
  });
  assert.equal(result, target);
  console.log('Mounted, verified, installed, rejected a duplicate and loaded the bundled updater.');

  const roots = [root];
  const tx = await mac.prepare(source, target, version, { roots });
  tx.oldID = await mac.identity(target);
  assert.equal(tx.team, team);
  assert.notEqual(tx.nextID, tx.oldID);
  try {
    await assert.rejects(mac.swap(tx, async () => {
      assert.equal(await mac.identity(target), tx.nextID);
      throw new Error('Simulated launch failure');
    }), /Simulated launch failure/);
    assert.equal(await mac.identity(target), oldID);
    assert.equal(await mac.identity(tx.next), tx.nextID);
    assert.equal(await fs.readFile(settings, 'utf8'), prefs);
    console.log('Restored the original installation after simulated launch failure.');

    // Same version, different app directory. Exercise the real packaged launch and ready handshake.
    await mac.swap(tx, async () => {
      const child = await mac.startAndWait(tx, version, ['--smoke-test', '--demo']);
      await confirmSmoke(child, data);
    });
    assert.equal(await mac.identity(target), tx.nextID);
    assert.equal(await fs.readFile(tx.ready, 'utf8'), version);
  } finally {
    await mac.cleanup(tx);
  }
  assert.deepEqual(await fs.readdir(root), [mac.filename]);
  assert.equal(await fs.readFile(settings, 'utf8'), prefs);
  console.log('Updated, acknowledged, completed renderer smoke test and preserved settings.');

  let login = true;
  const trash = path.join(work, 'Trash.app');
  await mac.uninstall(target, version, {
    roots, getLogin: () => login, setLogin: value => { login = value; },
    trash: file => {
      assert.equal(file, target);
      assert.equal(login, false);
      return fs.rename(file, trash);
    }
  });
  assert.equal(login, false);
  assert.deepEqual(await fs.readdir(root), []);
  assert.equal(await mac.identity(trash), tx.nextID);
  assert.equal(await fs.readFile(settings, 'utf8'), prefs);
  await mac.clearData(data);
  await assert.rejects(fs.stat(settings), { code: 'ENOENT' });
  assert.equal(await fs.readFile(unrelated, 'utf8'), 'keep');
  console.log('Uninstalled to test Trash, verified optional cleanup leaves unrelated files intact.');
}

async function testInstalled(arch) {
  assert.equal(process.platform, 'darwin');
  assert.equal(process.arch, arch);
  const dmg = path.resolve(__dirname, '../dist', assetName(version, arch));
  await checkHash(dmg);
  const scratch = path.resolve(__dirname, '../.test-output');
  await fs.mkdir(scratch, { recursive: true });
  const work = await fs.mkdtemp(path.join(await fs.realpath(scratch), 'Mac 安装 (CI)-'));
  try {
    await mac.withDmg(dmg, source => exercise(source, work, arch));
  } finally {
    // The DMG mount is outside this tree even on a failed detach.
    await fs.rm(work, { recursive: true, force: true });
  }
  console.log('PASS macOS ' + arch + ' ' + version);
}

testInstalled(process.argv[2]).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
