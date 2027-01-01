'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Keep the installed file list compatible with legacy updaters. Only the
// explicitly listed local CommonJS imports are inlined. Never execute input.
function renderBridge(read) {
  const version = read('VERSION.txt').trim();
  if (!/^\d+\.\d+\.\d+(?:-[a-z]+\.\d+)?$/.test(version)) throw Error('Invalid bridge version');
  const source = name => read('shared/bridge/' + name + '.cjs').replace(/\r\n/g, '\n').trimEnd();
  let body = source('main').replace("fs.readFileSync(path.resolve(__dirname, '../../VERSION.txt'), 'utf8').trim()", "'" + version + "'");
  body = body.replaceAll("path.join(__dirname, '../../windows-companion/', ", 'path.join(__dirname, ');
  for (const name of ['quota', 'desktop-log', 'projection', 'protocol']) {
    const target = "require('./" + name + ".cjs')";
    if (body.split(target).length !== 2) throw Error('Expected one bridge import for ' + name);
    const code = source(name).split('\n').map(line => line && '  ' + line).join('\n');
    body = body.replace(target, () => '(() => {\n  const module = { exports: {} };\n' + code + '\n  return module.exports;\n})()');
  }
  return '// Generated from shared/bridge by scripts/Sync-Bridge.cjs. Edit the sources there.\n' + body + '\n';
}

function syncBridge(root, check = false) {
  const read = name => fs.readFileSync(path.join(root, name), 'utf8');
  const output = 'windows-companion/quota-bridge.js';
  const content = renderBridge(read);
  if (check) {
    if (read(output).replace(/\r\n/g, '\n') !== content) throw Error('Bridge is stale. Run node scripts/Sync-Bridge.cjs');
  } else fs.writeFileSync(path.join(root, output), content);
}

module.exports = { renderBridge, syncBridge };
if (require.main === module) syncBridge(path.resolve(__dirname, '..'), process.argv.includes('--check'));
