'use strict';
// Run only in a disposable copy. No Git ref, signing credential or network access is needed.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { audit } = require('./Audit-Source.cjs');
const { renderReleaseDocs } = require('./Render-ReleaseDocs.cjs');

function prepare(root, target) {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const write = (file, value) => fs.writeFileSync(path.join(root, file), value);
  const mac = 'macos-companion/';
  const project = 'windows-exe/YanXiaoBei.csproj';
  const from = JSON.parse(read(mac + 'package.json')).version;
  const scripts = read('VERSION.txt').trim();
  if (target !== '0.3.0' || (from !== target && from !== '0.3.0-rc.3')) {
    throw Error('Expected the 0.3.0 release candidate and target 0.3.0');
  }
  function check() {
    const report = audit(root, { syntax: false });
    if (report.errors.length) throw Error(JSON.stringify(report.errors));
  }
  check();
  if (from === target) return;
  if (scripts !== '0.2.12') throw Error('Unexpected shared script baseline');
  function replace(file, before, after, count) {
    const old = read(file);
    const found = old.split(before).length - 1;
    if (!found || (count && found !== count)) throw Error('Unexpected version markers in ' + file);
    write(file, old.replaceAll(before, after));
  }
  replace(project, '<Version>' + from + '</Version>', '<Version>' + target + '</Version>', 1);
  for (const [file, count] of [['package.json', 1], ['package-lock.json', 2]]) {
    replace(mac + file, '"version": "' + from + '"', '"version": "' + target + '"', count);
  }
  for (const dir of ['windows-exe/', mac]) replace(dir + 'START-HERE.html', from, target);
  replace('VERSION.txt', scripts, target, 1);
  replace('windows-companion/quota-bridge.js', "const BRIDGE_VERSION = '" + scripts + "'",
    "const BRIDGE_VERSION = '" + target + "'", 1);
  // Keep the 0.2.12 file layout threshold independent of the current repair target.
  for (const prefix of ["$TargetVersion -ne '", 'BJUT-YanXiaoBei-Updater/', '本项目已核验的 ', '修复包与 ']) {
    replace('windows-companion/Updater.ps1', prefix + scripts, prefix + target, 1);
  }
  for (const file of ['scripts/Repair-Legacy.ps1', 'docs/releases/repair.txt']) replace(file, scripts, target);
  renderReleaseDocs(root, from, target);
  for (const script of [mac + 'scripts/prepare-assets.cjs', 'scripts/Render-StartHere.cjs']) {
    execFileSync(process.execPath, [path.join(root, script)], {cwd: root, stdio: 'inherit'});
  }
  check();
}

if (require.main === module) {
  if (process.argv.length !== 3) throw Error('Usage: node scripts/Set-ReleaseVersion.cjs 0.3.0');
  prepare(path.resolve(__dirname, '..'), process.argv[2]);
  console.log('Verified Windows, macOS and script versions at ' + process.argv[2]);
}
module.exports = { prepare };
