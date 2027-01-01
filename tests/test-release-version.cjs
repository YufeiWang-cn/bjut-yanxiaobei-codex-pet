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
  const change = (file, before, after) => {
    const source = read(file);
    const changed = source.replaceAll(before, after);
    assert.notEqual(changed, source, file);
    fs.writeFileSync(path.join(copy, file), changed);
  };
  const moduleName = 'shared/bridge/quota.cjs';
  const original = read(moduleName);
  fs.writeFileSync(path.join(copy, moduleName), original + '// drift\n');
  assert(inspect(copy).errors.some(e => e.file === 'windows-companion/quota-bridge.js' && e.issue.includes('shared bridge')));
  fs.writeFileSync(path.join(copy, moduleName), original);
  const stable = source.version;
  const next = stable.replace(/\d+$/, value => String(Number(value) + 1));
  for (const [file, sample] of [
    ['windows-exe/README.md', '.test-output/build/' + stable + '/windows/YanXiaoBei-' + stable + '-win-x64'],
    ['docs/MACOS.md', '本版构建的磁盘映像分别为 `bjut-yanxiaobei-macos-' + stable + '-arm64.dmg`'],
  ]) {
    const wrong = sample.replace('-' + stable + '-', '-0.0.0-');
    change(file, sample, wrong);
    assert(inspect(copy).errors.some(e => e.file === file && e.issue.includes('VERSION.txt')), file);
    change(file, wrong, sample);
  }
  assert.throws(() => prepare(copy, next), /Expected/);
  assert.throws(() => prepare(copy, stable + '-rc.1'), /Expected/);
  prepare(copy, stable);
  assert.deepEqual(inspect(copy).files, source.files);
  const oldLog = read('CHANGELOG.md');
  if (oldLog.includes('## ' + stable + '（开发中）')) {
    assert.throws(() => prepare(copy, next, '--next-patch'), /--release/);
    const old = oldLog.match(/^## (\d+\.\d+\.\d+)\s*$/m)[1];
    const prefix = '/releases/download/v' + old + '/';
    change('README.md', prefix, '/releases/latest/download/');
    assert.deepEqual(inspect(copy).errors, []);
    change('README.md', '-win-x64-Setup.exe', '-win-x64-Wrong.exe');
    assert(inspect(copy).errors.some(e => e.file === 'README.md' && e.issue.includes('assets')));
    change('README.md', '-win-x64-Wrong.exe', '-win-x64-Setup.exe');
    change('README.md', '/releases/latest/download/', '/releases/download/v' + stable + '/');
    assert(inspect(copy).errors.some(e => e.file === 'README.md'));
    change('README.md', '/releases/download/v' + stable + '/', prefix);
    fs.writeFileSync(path.join(copy, '.git'), 'worktree');
    assert.throws(() => prepare(copy, stable, '--release'), /disposable/);
    fs.unlinkSync(path.join(copy, '.git'));
  }
  prepare(copy, stable, '--release');
  assert.equal(read('CHANGELOG.md'), oldLog.replace('## ' + stable + '（开发中）', '## ' + stable));
  const history = read('CHANGELOG.md');
  for (const version of [stable, next]) {
    if (version === next) prepare(copy, next, '--next-patch');
    const staged = inspect(copy);
    assert.deepEqual(staged.errors, []);
    assert.deepEqual([staged.version, staged.windowsVersion, staged.macVersion], Array(3).fill(version));
    assert.match(read('windows-companion/Updater.ps1'), /\$expectedVersion -ge \[version\]'0\.2\.12'/);
    assert(read('scripts/Repair-Legacy.ps1').includes('/releases/download/v' + version + '/bjut-yanxiaobei-windows.zip'));
    assert(read('CHANGELOG.md').endsWith(history.slice(history.indexOf('## '))));
    assert.match(read('README.md'), /\/releases\/tag\/v0\.3\.0-rc\.2\)/);
    assert.match(read('windows-exe/README.md'), /dist\/0\.3\.0-rc\.1\//);
    assert(read('windows-exe/START-HERE.html').includes('YanXiaoBei-' + version + '-win-x64-Setup.exe'));
    assert(read('windows-exe/START-HERE.html').includes('YanXiaoBei-' + version + '-win-arm64-Setup.exe'));
    for (const guide of ['START-HERE.html', 'windows-exe/START-HERE.html', 'macos-companion/START-HERE.html']) {
      assert(read(guide).includes('href="#english"') && read(guide).includes('id="english"'), guide);
    }
    for (const file of ['README.md', 'docs/README.en.md', 'START-HERE.html', 'docs/INSTALL.md', 'docs/MACOS.md']) {
      const current = read(file);
      assert.doesNotMatch(current, /尚未发布|（开发中）|下载链接指向|development build|开发版|blob\/develop\/v/);
      assert(current.includes('/releases/download/v' + version + '/'), file);
      assert(current.includes('bjut-yanxiaobei-macos-' + version + '-arm64.dmg') ||
        current.includes('YanXiaoBei-' + version + '-win-x64-Setup.exe'), file);
    }
    const plan = require('../scripts/Assemble-Release.cjs').releasePlan(version);
    for (const file of ['README.md', 'docs/README.en.md']) {
      const current = read(file);
      for (const asset of [...plan.windows, ...plan.armWindows, ...plan.linux, ...plan.linux.map(f => f+'.sha256')]) {
        assert(current.includes('/releases/download/v' + version + '/' + asset + ')'), file + ': ' + asset);
      }
    }
    prepare(copy, version, '--release');
    assert.deepEqual(inspect(copy).files, staged.files);
  }
  change('README.md', '正式版 ' + next + '**', '候选版 ' + next + '**');
  assert.equal(inspect(copy).errors.filter(e => e.file === 'README.md').length, 2);
});

test('each README links to its translation and opens the three matching Windows screenshots', () => {
  for (const [file, language, translation] of [
    ['README.md', 'zh', 'docs/README.en.md'],
    ['docs/README.en.md', 'en', '../README.md'],
  ]) {
    const page = fs.readFileSync(path.join(root, file), 'utf8');
    assert(page.includes('](' + translation + ')'), file);
    const screenshots = [...page.matchAll(/<a href="([^"]+)"><img src="([^"]*windows-(?:panel|context|language)-(?:zh|en)\.png)"[^>]*alt="([^"]+)"/g)];
    const expected = ['context', 'language', 'panel'].map(name => 'windows-' + name + '-' + language + '.png');
    const actual = screenshots.map(([, href, src]) => {
      assert.equal(href, src, file);
      assert(fs.existsSync(path.resolve(root, path.dirname(file), src)), src);
      return path.basename(src);
    });
    assert.deepEqual(actual.sort(), expected, file);
    assert(!page.includes(language === 'zh' ? '-en.png' : '-zh.png'), file);
  }
});
