'use strict';
// A bare version verifies the checkout. Mutations are for disposable copies only.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { audit } = require('./Audit-Source.cjs');
const { renderReleaseDocs } = require('./Render-ReleaseDocs.cjs');

function prepare(root, target, mode) {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const write = (file, value) => fs.writeFileSync(path.join(root, file), value);
  const mac = 'macos-companion/';
  const project = 'windows-exe/YanXiaoBei.csproj';
  const from = read('VERSION.txt').trim();
  const next = from.replace(/\d+$/, value => String(Number(value) + 1));
  if ((mode && !['--release', '--next-patch'].includes(mode)) ||
      target !== (mode === '--next-patch' ? next : from)) {
    throw Error('Expected the current version or its immediate successor with --next-patch');
  }
  function check(expected) {
    const report = audit(root, { syntax: false });
    if (report.errors.length) throw Error(JSON.stringify(report.errors));
    if (report.version !== expected || report.macVersion !== expected) throw Error('Expected synchronized app and script versions');
  }
  check(from);
  if (!mode) return;
  const development = read('CHANGELOG.md').includes('## ' + from + '（开发中）');
  if (mode === '--release' && !development) return;
  if (mode === '--next-patch' && development) throw Error('Run --release before testing the next patch');
  if (fs.existsSync(path.join(root, '.git'))) throw Error('Use a disposable source copy without .git');

  if (target !== from) {
    function replace(file, before, after, count) {
      const old = read(file);
      if (old.split(before).length !== count + 1) throw Error('Unexpected version markers in ' + file);
      write(file, old.replaceAll(before, after));
    }
    replace(project, '<Version>' + from + '</Version>', '<Version>' + target + '</Version>', 1);
    for (const name of ['package.json', 'package-lock.json']) {
      const file = mac + name;
      const pkg = JSON.parse(read(file));
      pkg.version = target;
      if (name === 'package-lock.json') pkg.packages[''].version = target;
      write(file, JSON.stringify(pkg, null, 2) + '\n');
    }
    replace('VERSION.txt', from, target, 1);
    replace('windows-companion/quota-bridge.js', "const BRIDGE_VERSION = '" + from + "'",
      "const BRIDGE_VERSION = '" + target + "'", 1);
    // Keep the 0.2.12 layout threshold independent of the current repair target.
    for (const prefix of ["$TargetVersion -ne '", 'BJUT-YanXiaoBei-Updater/', '本项目已核验的 ', '修复包与 ']) {
      replace('windows-companion/Updater.ps1', prefix + from, prefix + target, 1);
    }
    replace('scripts/Repair-Legacy.ps1', from, target, 5);
    replace('docs/releases/repair.txt', from, target, 2);
  }
  renderReleaseDocs(root, from, target);
  for (const script of [mac + 'scripts/prepare-assets.cjs', 'scripts/Render-StartHere.cjs']) {
    execFileSync(process.execPath, [path.join(root, script)], {cwd: root, stdio: 'inherit'});
  }
  check(target);
}

if (require.main === module) {
  if (![3, 4].includes(process.argv.length)) throw Error('Usage: node scripts/Set-ReleaseVersion.cjs VERSION [--release|--next-patch]');
  prepare(path.resolve(__dirname, '..'), process.argv[2], process.argv[3]);
  console.log('Verified Windows, macOS and script versions at ' + process.argv[2]);
}
module.exports = { prepare };
