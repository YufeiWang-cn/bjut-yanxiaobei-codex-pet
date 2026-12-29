'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { audit } = require('../scripts/Audit-Source.cjs');
const { prepare } = require('../scripts/Set-ReleaseVersion.cjs');
const root = path.resolve(__dirname, '..');
const inspect = dir => audit(dir, { syntax: false });

test('stable rehearsal updates every channel together, preserves layout and history, and is repeatable', t => {
  const source = inspect(root);
  assert.deepEqual(source.errors, []);
  const temp = path.join(root, '.test-output');
  fs.mkdirSync(temp, {recursive: true});
  const copy = fs.mkdtempSync(path.join(temp, 'release-'));
  t.after(() => fs.rmSync(copy, { recursive: true, force: true }));
  for (const { path: file } of source.files) {
    fs.mkdirSync(path.dirname(path.join(copy, file)), {recursive: true});
    fs.copyFileSync(path.join(root, file), path.join(copy, file));
  }
  const read = file => fs.readFileSync(path.join(copy, file), 'utf8');
  assert.throws(() => prepare(copy, '0.3.1'), /Expected/);
  assert.throws(() => prepare(copy, '0.3.0-rc.3'), /Expected/);
  assert.equal(read('VERSION.txt').trim(), source.version);
  prepare(copy, '0.3.0');
  const staged = inspect(copy);
  assert.deepEqual(staged.errors, []);
  assert.deepEqual([staged.version, staged.windowsVersion, staged.macVersion], Array(3).fill('0.3.0'));
  assert.match(read('windows-companion/Updater.ps1'), /\$expectedVersion -ge \[version\]'0\.2\.12'/);
  assert.match(read('scripts/Repair-Legacy.ps1'), /releases\/download\/v0\.3\.0\/bjut-yanxiaobei-windows\.zip/);
  assert.match(read('CHANGELOG.md'), /^## Windows EXE 与 macOS 0\.3\.0-rc\.3/m);
  for (const file of ['README.md', 'START-HERE.html', 'docs/INSTALL.md', 'docs/MACOS.md']) {
    assert.doesNotMatch(read(file), /\/releases\/download\/v(?:0\.2\.12|0\.3\.0-rc\.\d+)\//);
  }
  prepare(copy, '0.3.0');
  assert.deepEqual(inspect(copy).files, staged.files);
  const title = path.join(copy, 'README.md');
  fs.writeFileSync(title, read('README.md').replaceAll('正式版 0.3.0**', '候选版 0.3.0**'));
  assert.equal(inspect(copy).errors.filter(e => e.file === 'README.md').length, 2);
});
