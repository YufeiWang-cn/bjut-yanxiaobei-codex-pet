'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const releases = 'https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases';
const guides = [
  'README.md', 'windows-exe/README.md', 'macos-companion/README.md',
  'docs/ARCHITECTURE.md', 'docs/BEGINNER.md', 'docs/FAQ.md', 'docs/INSTALL.md',
  'docs/MACOS.md', 'docs/releases/macos.md', 'docs/releases/windows.md', 'docs/releases/native.md'
];

// Publish-facing copy only. Screenshots, migration fixtures, the release runbook
// and earlier changelog entries must retain their original release references.
function renderReleaseDocs(root, from, to) {
  assert.equal(from, '0.3.0-rc.3');
  assert.equal(to, '0.3.0');
  const tag = releases + '/tag/v' + to;
  const link = '[' + to + ' 正式版](' + tag + ')';
  const files = new Map();
  for (const name of guides) {
    const file = path.join(root, name);
    let text = fs.readFileSync(file, 'utf8');
    // Keep references to historical downloads in screenshots and example test commands.
    text = text.replace(/当前开发版本为 \*\*0\.3\.0-rc\.3\*\*，尚未发布。下载链接指向已发布的 \[rc\.2\]\([^)]+\)。 */g, '')
      .replaceAll(from, to)
      .replaceAll('/releases/download/v0.2.12/', '/releases/download/v' + to + '/')
      .replaceAll('repair-0.2.6-0.2.7-to-0.2.12.zip', 'repair-0.2.6-0.2.7-to-' + to + '.zip')
      .replaceAll('0.2.8 至 0.2.11 独立包', '0.2.8 至 0.2.12 独立包')
      .replaceAll('已使用 rc.1 时', '已使用 rc.1 或 rc.2 时')
      .replaceAll('预发布页', '发布页')
      .replaceAll('预发布版', '正式版')
      .replaceAll('Mac 候选版安装后', 'Mac 应用安装后')
      .replaceAll('当前源码 **0.2.12**', '当前源码 **' + to + '**')
      .replaceAll('共享脚本版本 0.2.12。', '共享脚本版本 ' + to + '。')
      .replaceAll('v0.2.12 正式版', 'v' + to + ' 正式版')
      .replaceAll('v0.2.12 发布页', 'v' + to + ' 发布页')
      .replaceAll('/releases/tag/v0.2.12)', '/releases/tag/v' + to + ')')
      .replace(/^.*0\.3\.0-rc\.2.*$/gm, line => {
        if (line.includes('[rc.2 发布说明]') || line.includes('dist/0.3.0-rc.2/')) return line;
        return line.replaceAll('0.3.0-rc.2', to);
      });
    switch (name) {
      case 'README.md':
        text = text.replace(/\[下载正式版 v0\.2\.12\]\([^)]+\)　·　\[试用安装版 [^\]]+\]\([^)]+\)/, '[下载正式版 v' + to + '](' + tag + ')')
          .replace('当前版本 **0.2.12**。已有用户可以继续使用，桌宠不会自动切换到候选版。',
            '当前版本 **' + to + '**。初次安装推荐下方的 Windows Setup 或 Mac DMG。已使用脚本版的用户可原地更新，切换到 EXE 需手动安装。')
          .replace('### 候选版', '### 安装包和便携包')
          .replace(/（\[正式版\]\(([^)]+)\) \/ \[候选版\]\([^)]+\)）/, '（[SHA256SUMS.txt]($1)）')
          .replaceAll('候选版 ' + to + '**', '正式版 ' + to + '**');
        break;
      case 'docs/ARCHITECTURE.md':
        text = text.replace(/，已发布 \[[^\]]+ 候选版\]\([^)]+\)/, '')
          .replace('规范源仍为 0.2.12', '规范源同步为 ' + to)
          .replace('经校验的 0.2.12 Windows 包', '经校验的 ' + to + ' Windows 包');
        break;
      case 'docs/BEGINNER.md':
        text = text.replace(/^燕小北是个人制作.*$/m, '燕小北是个人制作的非官方桌宠。' + link + ' 提供 Windows EXE、Mac 应用、兼容脚本和原生素材。')
          .replace(/^本指南也适用于开发中的.*$/m, '')
          .replace('解压正式版后', '解压脚本、源码或原生素材包后')
          .replace(/0\.2\.12 提供稳定版 ZIP，[^。]+。/, '首次安装优先选 Windows Setup 或 Mac DMG。')
          .replace('稳定版 ZIP 打开后', '脚本、源码或原生素材 ZIP 打开后')
          .replace('正式版 0.2.12 需要从源码构建。', '')
          .replace('怎么升到 0.2.12？', '怎么升到 ' + to + '？')
          .replace('确认 VERSION.txt 为 0.2.12。', '确认 VERSION.txt 为 ' + to + '。脚本版更新后仍使用 Start.vbs，改用 EXE 需手动运行 Setup。');
        break;
      case 'docs/FAQ.md':
        text = text.replace('已发布的 0.2.12 提供源码包。', '')
          .replace('提供 Apple Silicon 和 Intel 两种 DMG 与应用 ZIP', '提供 Apple Silicon 和 Intel 两种 DMG、应用 ZIP 和源码包')
          .replace('[0.2.12 Windows 脚本包]', '[' + to + ' Windows 脚本包]')
          .replace(/^\[.+ 已预发布\].*$/m, '正式版只接收更高的正式版。分支提交和测试构建不会触发更新。')
          .replace('脚本用户也可以继续使用 0.2.12。', '脚本版原地更新到 ' + to + ' 后仍使用脚本启动。')
          .replace('随附的 0.2.12 Windows 包', '随附的 ' + to + ' Windows 包');
        break;
      case 'docs/INSTALL.md':
        text = text.replace(/^\[0\.2\.12 正式版\].*$/m, link + ' 提供 Windows x64、Apple Silicon 和 Intel 的安装包、便携包及校验文件，同时保留 Windows 脚本包和 Mac 源码包。已安装 rc.1 或 rc.2 时可通过“检查更新”升级。')
          .replace('直接修复至 0.2.12', '直接修复至 ' + to)
          .replace('发现兼容的候选版或正式版后', '发现更高正式版后');
        break;
      case 'docs/MACOS.md':
        text = text.replace('构建结果与下载表中已发布的版本可能不同。', '')
          .replace('是源码包，继续使用正式版无需操作。', '是源码包，已安装应用的用户无需下载源码。');
        break;
      case 'docs/releases/macos.md':
        text = text.replace(/的 Mac ZIP 提供源码/, '的 bjut-yanxiaobei-macos.zip 提供源码');
        break;
      case 'docs/releases/windows.md':
        text = text.replace('当前版本 0.2.12', '当前版本 ' + to)
          .replace('0.2.12 会清理', to + ' 会清理')
          .replace('想试用 [', '想改用 EXE，请先从 [')
          .replace(')，请先右键关闭桌宠', ') 下载安装包或便携包。右键关闭桌宠');
        break;
      case 'docs/releases/native.md':
        text = text.replace('单独提供，不会改变本包的版本。', '单独提供。');
        break;
    }
    text = text.replace(/\n{3,}/g, '\n\n');
    assert(!text.includes(from) && !text.includes('尚未发布'), 'Stale release instructions in ' + name);
    for (const [, version] of text.matchAll(/\/releases\/download\/v([^/\s]+)\//g)) {
      assert.equal(version, to, 'Stale asset link in ' + name);
    }
    files.set(file, text);
  }
  const changes = path.join(root, 'CHANGELOG.md');
  const previous = fs.readFileSync(changes, 'utf8');
  assert(previous.startsWith('# 更新记录\n\n## Windows EXE 与 macOS ' + from + '（开发候选版）'));
  const entry = [
    '## ' + to,
    '',
    '- 修复旧版更新提醒。Windows 0.2.6、0.2.7 请点“暂时忽略”，不要点“立即更新”。请从[发布页](' + tag + ')下载修复包，完整解压到旧目录外，保留内层 ZIP，运行 Repair.cmd 并选择旧安装目录。',
    '- 新增 Windows x64 安装包和便携包，以及 Mac Apple Silicon 和 Intel 的 DMG 与应用 ZIP。保留脚本、源码、原生素材和完整项目包。',
    '- Windows 脚本版原地更新后仍使用 Start.vbs。切换到 EXE 需手动安装。安装版接管跟随时备份旧入口，保留设置卸载且旧入口有效时自动恢复。',
    '- Windows EXE 和 Mac 安装版支持校验更新、原地替换与失败回滚。rc.1 和 rc.2 用户可右键选择“检查更新”。正式版只接收更高正式版。',
    ''
  ].join('\n');
  files.set(changes, previous.replace('# 更新记录\n', '# 更新记录\n\n' + entry));
  for (const [file, text] of files) fs.writeFileSync(file, text, 'utf8');
}

module.exports = { renderReleaseDocs };
