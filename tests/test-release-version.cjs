'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { audit, localTargets } = require('../scripts/Audit-Source.cjs');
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
  const english = read('docs/CHANGELOG.en.md');
  for (const version of [stable, next]) {
    if (version === next) prepare(copy, next, '--next-patch');
    const staged = inspect(copy);
    assert.deepEqual(staged.errors, []);
    assert.deepEqual([staged.version, staged.windowsVersion, staged.macVersion], Array(3).fill(version));
    assert.match(read('windows-companion/Updater.ps1'), /\$expectedVersion -ge \[version\]'0\.2\.12'/);
    assert(read('scripts/Repair-Legacy.ps1').includes('/releases/download/v' + version + '/bjut-yanxiaobei-windows.zip'));
    assert(read('CHANGELOG.md').endsWith(history.slice(history.indexOf('## '))));
    assert(read('docs/CHANGELOG.en.md').endsWith(english.slice(english.indexOf('## '))));
    assert(read('docs/FAQ.en.md').includes('/releases/download/v' + version + '/bjut-yanxiaobei-repair-'));
    assert(read('docs/ARCHITECTURE.en.md').includes('The current source version is ' + version + '.'));
    assert.match(read('README.md'), /\/releases\/tag\/v0\.3\.0-rc\.2\)/);
    assert.match(read('windows-exe/README.md'), /dist\/0\.3\.0-rc\.1\//);
    assert(read('windows-exe/START-HERE.html').includes('YanXiaoBei-' + version + '-win-x64-Setup.exe'));
    assert(read('windows-exe/START-HERE.html').includes('YanXiaoBei-' + version + '-win-arm64-Setup.exe'));
    for (const guide of ['START-HERE.html', 'windows-exe/START-HERE.html', 'macos-companion/START-HERE.html']) {
      assert(read(guide).includes('href="#english"') && read(guide).includes('id="english"'), guide);
    }
    for (const file of ['README.md', 'docs/README.en.md', 'START-HERE.html', 'docs/INSTALL.md', 'docs/INSTALL.en.md', 'docs/MACOS.md']) {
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

test('both READMEs show the same localized scenes, in the right sections, with full-size links', () => {
  const sections = [
    ['', '', ['desktop-banner']],
    ['桌面上的燕小北', 'Tasks and quota', ['windows-pro']],
    ['切换语言', 'Switch languages', ['windows-context', 'windows-language']],
    ['右键菜单与运行诊断', 'Troubleshooting', ['windows-diagnostics']],
    ['安装和迁移', 'Installation', ['windows-install', 'windows-migrate', 'windows-installed']],
    ['检查更新', 'Updates', ['windows-update', 'windows-download']],
    ['卸载和切换版本', 'Removal', ['windows-uninstall', 'windows-removed']],
  ];
  for (const [file, language, translation] of [
    ['README.md', 'zh', 'docs/README.en.md'],
    ['docs/README.en.md', 'en', '../README.md'],
  ]) {
    const page = fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
    const prefix = language === 'zh' ? 'docs/' : '';
    const zh = language === 'zh';
    const [nav, banner, heading] = page.split('\n\n');
    assert(nav.startsWith('<p align="center">') && nav.endsWith('</p>'), file);
    const languages = zh
      ? '<strong>简体中文</strong> · <a href="' + translation + '">English</a>'
      : '<a href="' + translation + '">简体中文</a> · <strong>English</strong>';
    assert(nav.includes(languages + ' ｜ '), file);
    // Word joiners keep each Chinese action together on narrow screens.
    const actions = [...nav.replaceAll('&NoBreak;', '').matchAll(/<a href="([^"]+)">(.+?)<\/a>/g)].slice(1).map(m => m.slice(1));
    assert.deepEqual(actions, [
      zh ? ['#选择下载包', '<strong>下载桌宠</strong>'] : ['#downloads', '<strong>Download</strong>'],
      zh ? ['docs/BEGINNER.md', '安装指南'] : ['BEGINNER.md#english', 'Setup'],
      zh ? ['#桌面上的燕小北', '界面展示'] : ['#tasks-and-quota', 'Preview'],
      ['https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/issues', zh ? '问题反馈' : 'Feedback'],
    ], file);
    const cover = prefix + 'images/desktop-banner-' + language + '.png';
    assert(banner.includes('<img src="' + cover + '" width="100%"') && heading.startsWith('# BJUT '), file);
    const png = fs.readFileSync(path.resolve(root, path.dirname(file), cover));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [2080, 1052], cover);
    assert(!page.includes(language === 'zh' ? '-en.png' : '-zh.png'), file);
    assert.doesNotMatch(page, /images\/hero(?:-en)?\.png|旧版封面|Earlier cover art/i, file);
    const blocks = page.split(/^## /m);
    const expected = [];
    for (const [chinese, english, scenes] of sections) {
      const title = language === 'zh' ? chinese : english;
      const section = title ? blocks.find(block => block.startsWith(title + '\n')) : blocks[0];
      assert(section, file + ' missing ' + title);
      const visible = section.replace(/<!--[\s\S]*?-->|<details\b[^>]*>[\s\S]*?<\/details>/gi, '');
      if (scenes.length > 1) {
        const row = visible.split('\n').find(line => line.startsWith('| ') && line.includes('<img '));
        assert.equal(row?.match(/<img /g)?.length, scenes.length, file + ' expected a single row in ' + title);
      }
      const pictures = [...visible.matchAll(/<a href="([^"]+)"><img src="([^"]+)"[^>]*alt="([^"]+)"><\/a>/g)];
      const sources = scenes.map(scene => prefix + 'images/' + scene + '-' + language + '.png');
      assert.deepEqual(pictures.map(([, , src]) => src), sources, file + ' ' + title);
      for (const [, href, src, alt] of pictures) {
        assert.equal(href, src, file);
        assert.equal(/[\u4e00-\u9fff]/.test(alt), language === 'zh', alt);
        assert(fs.existsSync(path.resolve(root, path.dirname(file), src)), src);
      }
      if (chinese === '桌面上的燕小北') {
        const gifs = ['idle', 'running', 'waiting', 'review', 'failed'].map(name => prefix + 'animations/' + name + '.gif');
        assert.deepEqual([...visible.matchAll(/!\[[^\]]+\]\(([^)]+\.gif)\)/g)].map(m => m[1]), gifs);
        for (const gif of gifs) assert(fs.existsSync(path.resolve(root, path.dirname(file), gif)), gif);
        expected.push(...gifs);
      }
      expected.push(...sources);
    }
    const shown = [...page.matchAll(/<img\b[^>]*\bsrc="([^"]+)"|!\[[^\]]*\]\(([^)]+)\)/g)].map(m => m[1] || m[2]);
    assert.deepEqual(shown, expected, file + ' has unmatched or duplicated images');
  }
});

test('the Windows package guide and gallery resolve to current localized assets', () => {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const [chinese, english] = read('docs/releases/windows.md').split(/^## English\s*$/m);
  for (const [guide, language, file] of [[chinese, 'zh', 'README.md'], [english, 'en', 'docs/README.en.md']]) {
    const asset = 'docs/images/desktop-banner-' + language + '.png';
    assert(guide.includes('/blob/main/' + asset + ')'), asset);
    assert(guide.includes('`' + asset + '`'), 'offline path in packaged README: ' + asset);
    assert(fs.existsSync(path.join(root, asset)), asset);
    const page = read(file);
    for (const layout of ['compact', 'expanded', 'pet-only']) {
      assert(page.includes('images/windows-' + layout + '-' + language + '.png)'), layout);
    }
  }

  const links = new Set();
  const guides = fs.readdirSync(path.join(root, 'docs'), { recursive: true })
    .filter(name => name.endsWith('.md')).map(name => path.join('docs', name));
  for (const file of ['README.md', ...guides]) {
    for (const target of localTargets(read(file))) {
      links.add(path.resolve(root, path.dirname(file), target.split('#')[0]));
    }
  }
  const images = path.join(root, 'docs/images');
  for (const name of fs.readdirSync(images).filter(name => name.endsWith('.png'))) {
    assert(links.has(path.join(images, name)), 'unused gallery image: ' + name);
  }
});

test('English guides keep the same sections, commands, release history and preview scenes', () => {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
  const overview = read('docs/README.en.md');
  for (const name of ['FAQ','INSTALL','ARCHITECTURE','PREVIEW','RELEASE','CHANGELOG']) {
    const source = name === 'CHANGELOG' ? 'CHANGELOG.md' : 'docs/' + name + '.md';
    const target = 'docs/' + name + '.en.md';
    const zh = read(source), en = read(target);
    assert(zh.includes('](' + path.posix.relative(path.posix.dirname(source),target) + ')'), source);
    assert(en.includes('](' + path.posix.relative('docs',source) + ')'), target);
    assert(overview.includes('](' + name + '.en.md'), 'Missing English overview link for ' + target);
    if (name === 'CHANGELOG') {
      const entries = text => text.split(/^## /m).slice(1).map(block => ({
        version:block.match(/\d+\.\d+\.\d+(?:-(?:beta|rc)\.\d+)?/)[0],
        changes:block.split(/^### English$/m)[0].match(/^- /gm)?.length ?? 0,
      }));
      assert.deepEqual(entries(en),entries(zh),target);
    } else {
      const sections = text => Array.from(text.matchAll(/^(##+)\s/gm), m => m[1]);
      assert.deepEqual(sections(en),sections(zh),target);
    }
    const commands = text => Array.from(text.matchAll(/```(?:sh|bash|powershell)\n([^]*?)```/g),
      m => m[1].split('\n').map(line => line.replace(/ *#.*/, '')).filter(Boolean));
    assert.deepEqual(commands(en),commands(zh),target);
  }
  const gallery = read('docs/PREVIEW.en.md');
  assert.doesNotMatch(gallery, /-zh\.png/);
  const inline = text => Array.from(text.matchAll(/<img\b[^>]*\bsrc="([^"]+)"|!\[[^\]]*\]\(([^)]+)\)/g),
    m => m[1] || m[2]);
  const shown = new Set(inline(gallery));
  for (const image of inline(read('docs/PREVIEW.md'))) {
    const current = image.replace('-zh.png','-en.png')
      .replace(/windows-(install|installed|update|download|uninstall)\.png$/, 'windows-$1-en.png')
      .replace('windows-restored.png','windows-removed-en.png');
    assert(shown.has(current), 'Missing English preview: ' + current);
  }
  assert(shown.has('images/windows-migrate-en.png'));
});
