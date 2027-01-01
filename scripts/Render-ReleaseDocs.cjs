'use strict';
const fs = require('node:fs');
const path = require('node:path');
const guides = [
  'README.md', 'windows-exe/README.md', 'macos-companion/README.md',
  'windows-exe/START-HERE.html', 'macos-companion/START-HERE.html',
  'docs/ARCHITECTURE.md', 'docs/BEGINNER.md', 'docs/FAQ.md', 'docs/INSTALL.md',
  'docs/ARCHITECTURE.en.md', 'docs/INSTALL.en.md', 'docs/FAQ.en.md',
  'docs/MACOS.md', 'docs/README.en.md', 'docs/releases/macos.md', 'docs/releases/windows.md', 'docs/releases/native.md'
];

// Update only the current source, downloads and upgrade examples. Historical
// changelog entries, screenshots, migration fixtures and feature dates stay put.
function renderReleaseDocs(root, from, to) {
  const changeFile = path.join(root, 'CHANGELOG.md');
  const log = fs.readFileSync(changeFile, 'utf8');
  const published = log.match(/^## (\d+\.\d+\.\d+)\s*$/m)?.[1];
  if (!published) throw Error('Missing published version');
  const patch = from !== to;
  const header = '## ' + from + (patch ? '' : '（开发中）');
  const title = '## ' + to;
  const next = patch ? title + '\n\n- 仅供隔离升级演练，禁止发布。\n\n' + header : title;
  if (log.match(/^## (.+)$/m)?.[0] !== header) throw Error('Unexpected changelog heading');
  for (const name of guides) {
    const file = path.join(root, name);
    let text = fs.readFileSync(file, 'utf8')
      .replace(/^本分支的 [\d.]+ 尚未发布。下载链接指向 [\d.]+ 正式版。\r?\n\r?\n/m, '')
      .replace(/（开发中）。下载链接指向 \*\*[\d.]+ 正式版\*\*。/, '。')
      .replace(/^\*\*(Windows EXE|macOS) 开发版 /gm, '**$1 正式版 ')
      .replace(/https:\/\/github\.com\/YufeiWang-cn\/bjut-yanxiaobei-codex-pet\/releases\/latest\/download\//g,
        'https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v' + published + '/');
    // Match complete tag URLs, never a prefix of e.g. v0.3.0-rc.2.
    for (const prefix of ['/releases/tag/v', '/releases/download/v', '/blob/v']) {
      const suffix = prefix.endsWith('tag/v') ? ')' : '/';
      text = text.replaceAll(prefix + published + suffix, prefix + to + suffix);
    }
    for (const prefix of ['下载正式版 v', 'Windows x64 正式版 ', '如何升级到 ', 'Windows 旧版怎么升到 ',
      '核对目标是 ', '目标为 ', '可直接检查 ', '脚本版原地更新到 ', '随附的 ', '确认 VERSION.txt 为 ',
      '确认后直接修复至 ', '下载并校验 ', '[v', '[', '纯数字版本号的 ']) {
      text = text.replaceAll(prefix + published, prefix + to);
    }
    for (const version of new Set([published, from])) {
      for (const prefix of ['YanXiaoBei-', 'bjut-yanxiaobei-macos-', 'bjut-yanxiaobei-linux-', 'bjut-yanxiaobei-repair-0.2.6-0.2.7-to-']) {
        for (const suffix of ['-win-x64', '-win-arm64', '-arm64', '-x64', '.zip']) {
          text = text.replaceAll(prefix + version + suffix, prefix + to + suffix);
        }
      }
    }
    if (patch) {
      for (const prefix of ['当前源码 **', '当前源码 ', '当前版本 **', '当前版本 ', '共享脚本版本 ',
        'Windows EXE 正式版 ', 'macOS 正式版 ', 'Windows EXE · ', 'macOS 使用说明 · ', 'macOS · ',
        'WINDOWS x64 / ARM64　 /　', '应用版本为 ', '规范源同步为 ', '经校验的 ', '下面以 ', 'dist/', '.test-output/build/', 'The current source version is ']) {
        text = text.replaceAll(prefix + from, prefix + to);
      }
    }
    fs.writeFileSync(file, text);
  }
  const englishFile = path.join(root, 'docs/CHANGELOG.en.md');
  const english = fs.readFileSync(englishFile, 'utf8');
  const englishHeader = '## ' + from + (patch ? '' : ' (in development)');
  if (english.match(/^## (.+)$/m)?.[0] !== englishHeader) throw Error('Unexpected English changelog heading');
  const englishNext = patch ? title + '\n\n- For isolated upgrade tests only. Never publish.\n\n' + englishHeader : title;
  fs.writeFileSync(englishFile, english.replace(englishHeader, englishNext));
  fs.writeFileSync(changeFile, log.replace(header, next));
}

module.exports = { renderReleaseDocs };
