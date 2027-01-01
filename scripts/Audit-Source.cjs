'use strict';
// Read-only by default. Optional --report writes a per-file inventory outside releases.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { TextDecoder } = require('node:util');
const excludedDirs = new Set(['.git', '.codex', '.test-output', 'node_modules', 'dist', 'logs', 'sessions', '__pycache__', '.release-backups']);
const topDirs = new Set(['shared', 'codex-native', 'windows-companion', 'windows-exe', 'macos-companion', '.github', 'docs', 'scripts', 'tests']);
const topFiles = new Set(['README.md', 'CHANGELOG.md', 'LICENSE.md', '.gitignore', '.gitattributes', 'VERSION.txt', 'START-HERE.html']);
// Platform ZIPs include convenience copies at the archive root; accept only byte-identical copies.
const aliases = new Map([
  ['Uninstall.command','macos-companion/Uninstall.command'],
  ['Uninstall.vbs','windows-companion/Uninstall.vbs'],
  ['Update.vbs','windows-companion/Update.vbs'],
]);
const binaryExtensions = new Set(['.png', '.gif', '.webp']);
const textExtensions = new Set(['.md', '.txt', '.json', '.js', '.cjs', '.ps1', '.xaml', '.html', '.css', '.vbs', '.cmd', '.command', '.sh', '.yml', '.yaml', '.py', '.cs', '.csproj']);
const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');
function privateFile(name) {
  return /^(?:auth\.json|bridge-state\.json|badge-position\.json|ui-settings\.json|mac-installation\.json|\.yanxiaobei-install|mac-settings\.json(?:\.bak|\.invalid)?|update-preferences\.json|autostart-.*\.flag|\.env.*)$/i.test(name) ||
    /(?:\.(?:log|zip|dmg|db|sqlite|lnk|p12|pfx|pem|key|pyc)|\.(?:db|sqlite)-[^.]+)$/i.test(name) || /^(?:Thumbs\.db|Desktop\.ini|\.DS_Store)$/i.test(name);
}
function secretLike(text) {
  return /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,})\b/.test(text) ||
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(text);
}
function localTargets(text) {
  // Do not interpret code samples as links.
  const prose = text.replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, '').replace(/`[^`\n]+`/g, '');
  return [...prose.matchAll(/\]\(([^)\s]+)(?:\s+[^)]*)?\)/g), ...prose.matchAll(/\b(?:src|href)=["']([^"']+)["']/g)]
    .map(m => m[1]).filter(target => !/^(?:[a-z][a-z\d+.-]*:|#|\/\/)/i.test(target));
}
function audit(root, { syntax = true, complete = true } = {}) {
  root = path.resolve(root);
  const files = [], excluded = [], errors = [], texts = new Map();
  const fail = (file, issue) => errors.push({ file, issue });
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a,b)=>a.name.localeCompare(b.name))) {
      const absolute = path.join(dir, entry.name), relative = path.relative(root, absolute).split(path.sep).join('/');
      // A linked worktree has a gitdir pointer file in place of the usual .git directory.
      if (relative === '.git' && entry.isFile()) { excluded.push(relative); continue; }
      if (entry.isDirectory() && /^windows-exe\/(?:obj|bin|\.vs)$/.test(relative)) { excluded.push(relative + '/'); continue; }
      if (entry.isSymbolicLink()) { fail(relative, 'symlink/reparse point is not publishable'); continue; }
      if (entry.isDirectory()) {
        if (excludedDirs.has(entry.name.toLowerCase())) { excluded.push(relative + '/'); continue; }
        if (dir === root && !topDirs.has(entry.name)) fail(relative, 'unlisted top-level directory would be omitted from release');
        walk(absolute); continue;
      }
      if (!entry.isFile()) { fail(relative, 'unsupported filesystem entry'); continue; }
      if (privateFile(entry.name)) { excluded.push(relative); continue; }
      if (dir === root && !topFiles.has(entry.name) && (complete || !aliases.has(entry.name))) fail(relative, 'unlisted top-level file would be omitted from release');
      const data = fs.readFileSync(absolute), ext = path.extname(entry.name).toLowerCase();
      const item = { path: relative, bytes: data.length, sha256: sha256(data), checks: ['read', 'sha256'] }; files.push(item);
      if (binaryExtensions.has(ext)) {
        const valid = ext === '.png' ? data.length > 24 && data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) :
          ext === '.gif' ? /^GIF8[79]a$/.test(data.subarray(0,6).toString('ascii')) : data.subarray(0,4).toString() === 'RIFF' && data.subarray(8,12).toString() === 'WEBP';
        if (!valid) fail(relative, 'invalid image signature'); else item.checks.push('image-signature');
        continue;
      }
      if (!textExtensions.has(ext) && !['.gitignore','.gitattributes','.npmrc'].includes(entry.name)) { fail(relative, 'unrecognized public file type'); continue; }
      let text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(data); } catch { fail(relative, 'invalid UTF-8'); continue; }
      texts.set(relative, text); item.checks.push('utf8', 'credential-pattern-scan');
      if (text.includes('\0')) fail(relative, 'NUL byte in text');
      if (secretLike(text)) fail(relative, 'possible credential/private key (value redacted)');
      if (ext === '.json') {
        try { JSON.parse(text); item.checks.push('json-parse'); } catch { fail(relative, 'invalid JSON'); }
      }
      if (syntax && ['.js','.cjs'].includes(ext)) {
        const check = spawnSync(process.execPath, ['--check', absolute], { encoding: 'utf8', windowsHide: true });
        if (check.status !== 0) fail(relative, 'JavaScript syntax check failed'); else item.checks.push('node-check');
      }
      if (['.md','.html'].includes(ext)) {
        for (const target of localTargets(text)) {
          let dest;
          try {
            // main.cjs serves pet://app/assets/* from the app's assets, not ui/assets.
            const base = relative === 'macos-companion/ui/index.html' && target.startsWith('assets/') ? path.dirname(path.dirname(absolute)) : path.dirname(absolute);
            dest = path.resolve(base, decodeURIComponent(target.split(/[?#]/)[0]));
          } catch { fail(relative, 'invalid local URL'); continue; }
          if (!fs.existsSync(dest)) fail(relative, 'broken local link: ' + target);
        }
        item.checks.push('local-links');
      }
    }
  }
  walk(root);
  if (complete) {
    for (const name of [...topFiles, ...topDirs]) if (!fs.existsSync(path.join(root,name))) fail(name, 'required source entry missing');
  } else {
    for (const [name, source] of aliases) {
      const copy=files.find(file=>file.path===name);
      if (copy && copy.sha256!==files.find(file=>file.path===source)?.sha256) fail(name,'launcher differs from '+source);
    }
  }
  function json(relative) {
    try { return JSON.parse(texts.get(relative)); } catch { fail(relative,'required metadata missing/invalid'); return null; }
  }
  const version = texts.get('VERSION.txt')?.trim();
  if (!/^\d+\.\d+\.\d+$/.test(version || '')) fail('VERSION.txt','invalid version');
  const changelog = texts.get('CHANGELOG.md') || '';
  const development = changelog.match(/^## (.+)$/m)?.[1] === version+'（开发中）';
  const published = development ? changelog.match(/^## (\d+\.\d+\.\d+)(?:\s|$)/m)?.[1] : version;
  const stableHeading = development ? /^## (\d+\.\d+\.\d+)（开发中）$/m : /^## (\d+\.\d+\.\d+)(?:\s|$)/m;
  // Native apps must agree. VERSION.txt belongs to the stable scripts.
  const windowsVersion = texts.get('windows-exe/YanXiaoBei.csproj')?.match(/<Version>(\d+\.\d+\.\d+(?:-rc\.[1-9]\d*)?)<\/Version>/)?.[1];
  let macVersion;
  if (complete) {
    try {
      const expected = require('./Sync-Bridge.cjs').renderBridge(name => texts.get(name));
      if (texts.get('windows-companion/quota-bridge.js')?.replace(/\r\n/g, '\n') !== expected)
        fail('windows-companion/quota-bridge.js', 'shared bridge changed, run node scripts/Sync-Bridge.cjs');
    } catch { fail('shared/bridge', 'missing or malformed bridge module'); }
    if (!windowsVersion) fail('windows-exe/YanXiaoBei.csproj', 'missing EXE version');
    else for (const [file, marker] of Object.entries({
      'windows-exe/START-HERE.html': /<title>燕小北 Windows EXE · ([^<]+)<\/title>/,
      'windows-exe/README.md': /^# 燕小北 Windows EXE · (\S+)/m,
      'README.md': windowsVersion.includes('-') ? /^\*\*Windows EXE 候选版 ([^*]+)\*\*/m : development ? /^\*\*Windows EXE 开发版 ([^*]+)\*\*/m : /^\*\*Windows EXE 正式版 ([^*]+)\*\*/m,
      'CHANGELOG.md': windowsVersion.includes('-') ? /^## Windows EXE 与 macOS ([\w.-]+)/m : stableHeading,
    })) {
      if (texts.get(file)?.match(marker)?.[1] !== windowsVersion) fail(file, 'EXE version differs from project');
    }
    if (windowsVersion && !windowsVersion.includes('-') && version !== windowsVersion) fail('VERSION.txt', 'stable EXE and script versions differ');
    for (const file of ['scripts/Sync-Bridge.cjs','scripts/Build-Output.ps1','tests/test-build-output.ps1','scripts/Assemble-Release.cjs','scripts/Set-ReleaseVersion.cjs','scripts/Render-ReleaseDocs.cjs',
      'tests/test-release-version.cjs','tests/test-release-assets.cjs','tests/Test-LegacyUpgrade.ps1',
      'tests/test-windows-signing.ps1','docs/RELEASE.md',
      '.github/workflows/windows-build.yml','.github/workflows/macos-build.yml','.github/workflows/linux-build.yml']) {
      if (!texts.has(file)) fail(file, 'missing release tool, documentation or test');
    }
    for (const file of ['scripts/Build-WindowsSetup.ps1', 'scripts/WindowsExeVersion.ps1', 'tests/Test-WindowsSetup.ps1', 'tests/Test-ExeMigration.ps1',
      'windows-exe/ViewLanguage.cs', 'windows-exe/setup/UiText.cs', 'windows-exe/setup/SetupLanguage.cs',
      'windows-exe/setup/Installation.cs', 'windows-exe/setup/InstallIdentity.cs', 'windows-exe/setup/InstallPaths.cs',
      'tests/SetupPathTests.cs', 'windows-exe/setup/Migration.cs', 'windows-exe/setup/SetupProgram.cs',
      'windows-exe/setup/ShellLinks.cs', 'windows-exe/setup/Wizard.cs', 'windows-exe/setup/TempCleanup.cs',
      'windows-exe/setup/Upgrade.cs', 'windows-exe/setup/ReleaseVersion.cs', 'windows-exe/Preferences.cs', 'windows-exe/UpdateTransfer.cs', 'windows-exe/UpdateDownload.cs',
      'windows-exe/UpdatePrompt.cs', 'windows-exe/DownloadTests.cs', 'tests/SetupUpdateTests.cs',
      'windows-exe/DisplayOptions.cs', 'windows-exe/RuntimeCache.cs', 'tests/ShortcutProbe.cs',
      'tests/Test-FollowRestore.ps1', 'tests/UpdateFixture.cs', 'tests/Test-ExeHandoff.ps1']) {
      if (!texts.has(file)) fail(file, 'missing Windows installer source');
    }
    // Historical versions in upgrade instructions must not satisfy the current release checks.
    const markers = {
      'README.md': '当前版本 **'+version+'**'+(development ? '（开发中）' : '。'),
      'windows-exe/README.md': "$folder = '.test-output/build/"+version+"/windows/YanXiaoBei-"+version+"-win-x64'",
      'docs/MACOS.md': '本版构建的磁盘映像分别为 `bjut-yanxiaobei-macos-'+version+'-arm64.dmg` 和 `bjut-yanxiaobei-macos-'+version+'-x64.dmg`',
      'windows-companion/Updater.ps1': "'BJUT-YanXiaoBei-Updater/"+version+"'",
      'scripts/Repair-Legacy.ps1': "-TargetVersion '"+version+"'",
      'docs/releases/repair.txt': '离线修复至 '+version,
    };
    for (const platform of ['windows','native']) markers['docs/releases/'+platform+'.md']='当前源码 **'+version+'**';
    for (const [file, marker] of Object.entries(markers)) {
      if (!texts.get(file)?.includes(marker)) fail(file, 'current version differs from VERSION.txt');
    }
    const repairName = 'bjut-yanxiaobei-repair-0.2.6-0.2.7-to-'+published+'.zip';
    const releases = 'https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/';
    const repairLink = releases+'download/v'+published+'/'+repairName;
    const downloads = new Set();
    try {
      for (const asset of require('./Assemble-Release.cjs').releasePlan(published).all) {
        downloads.add('download/v'+published+'/'+asset);
        if (development) downloads.add('latest/download/'+asset);
      }
    } catch { fail('CHANGELOG.md','invalid published version for download links'); }
    for (const [file, text] of texts) {
      if (!/\.(md|html)$/.test(file) || file === 'CHANGELOG.md') continue;
      // Historical links must match the Chinese release record, including old repair kits.
      if (file === 'docs/CHANGELOG.en.md') {
        const links = value => Array.from(value.matchAll(/\]\((https:\/\/[^)]+)\)/g), match => match[1]).sort();
        if (JSON.stringify(links(text)) !== JSON.stringify(links(texts.get('CHANGELOG.md') || ''))) {
          fail(file,'historical links differ from CHANGELOG.md');
        }
        continue;
      }
      for (const [,url] of text.matchAll(/(https:\/\/[^\s)"<>]+\/releases\/(?:latest\/)?download\/[^\s)"<>]+)/g)) {
        if (!url.startsWith(releases) || !downloads.has(url.slice(releases.length))) fail(file,'download link differs from published assets');
      }
    }
    for (const file of ['README.md','docs/INSTALL.md','docs/INSTALL.en.md','docs/BEGINNER.md','docs/FAQ.md','docs/FAQ.en.md']) {
      if (!texts.get(file)?.includes(repairLink) && !(development && texts.get(file)?.includes(releases+'latest/download/'+repairName))) fail(file,'legacy repair download link is stale');
    }
    if (!texts.get('windows-companion/Updater.ps1')?.includes("$TargetVersion -ne '"+version+"'")) fail('windows-companion/Updater.ps1','legacy repair target is stale');
    const latest = texts.get('CHANGELOG.md')?.match(/^## (\d+\.\d+\.\d+)\b/m)?.[1];
    if (latest !== version) fail('CHANGELOG.md', 'latest release differs from VERSION.txt');
    const versions = file => Array.from((texts.get(file) || '').matchAll(/^## [^\r\n]*?(\d+\.\d+\.\d+(?:-(?:beta|rc)\.\d+)?)/gm), match => match[1]);
    if (versions('docs/CHANGELOG.en.md').join() !== versions('CHANGELOG.md').join()) {
      fail('docs/CHANGELOG.en.md','release history differs from CHANGELOG.md');
    }
  }
  if (complete && texts.has('docs/BEGINNER.md') && texts.has('START-HERE.html')) {
    const { render } = require('./Render-StartHere.cjs');
    if (texts.get('START-HERE.html') !== render(texts.get('docs/BEGINNER.md'),version)) fail('START-HERE.html','offline guide is stale; regenerate from BEGINNER.md');
  }
  if (fs.existsSync(path.join(root,'macos-companion'))) {
    const pkg=json('macos-companion/package.json'), lock=json('macos-companion/package-lock.json');
    macVersion=pkg?.version;
    if (!/^(?:0|[1-9]\d{0,7})(?:\.(?:0|[1-9]\d{0,7})){2}(?:-rc\.[1-9]\d{0,7})?$/.test(macVersion || '')) fail('macos-companion/package.json','invalid Mac version');
    if (complete && windowsVersion!==macVersion) fail('macos-companion/package.json','Windows and macOS app versions differ');
    if (lock?.version !== macVersion || lock?.packages?.['']?.version !== macVersion) fail('macos-companion/package-lock.json','version differs from Mac package');
    const repository = complete || texts.has('docs/releases/macos.md');
    const macReadme = repository ? 'docs/releases/macos.md' : 'README.md';
    const macMarkers = {
      'docs/MACOS.md': /^当前源码 ([\w.-]+)。/m,
      'macos-companion/README.md': /^当前源码 ([\w.-]+)。/m,
      'macos-companion/START-HERE.html': /<title>燕小北 · macOS 使用说明 · ([^<]+)<\/title>/,
      'CHANGELOG.md': macVersion?.includes('-') ? /^## Windows EXE 与 macOS ([\w.-]+)/m : stableHeading,
      [macReadme]: /^当前源码 \*\*([^*]+)\*\*/m,
    };
    if (repository) macMarkers['README.md'] = macVersion?.includes('-') ? /^\*\*macOS 候选版 ([^*]+)\*\*/m : development ? /^\*\*macOS 开发版 ([^*]+)\*\*/m : /^\*\*macOS 正式版 ([^*]+)\*\*/m;
    for (const [file, marker] of Object.entries(macMarkers)) {
      if (texts.get(file)?.match(marker)?.[1] !== macVersion) fail(file, 'Mac version differs from package.json');
    }
    if (!texts.get(macReadme)?.includes('共享脚本版本 '+version+'。')) fail(macReadme,'shared script version differs from VERSION.txt');
    for (const file of ['ui/locale.js','lib/linux.cjs','lib/host-process.cjs','lib/releases.cjs','lib/version.cjs','lib/settings.cjs','lib/maintenance.cjs','scripts/build-mac.cjs','scripts/build-mac.test.cjs','scripts/test-installed.cjs','tests/maintenance.test.cjs','tests/releases.test.cjs','tests/settings.test.cjs']) {
      if (!texts.has('macos-companion/'+file)) fail('macos-companion/'+file,'missing Mac application source');
    }
    const manifest=json('macos-companion/assets/manifest.json');
    if (manifest && Object.keys(manifest).length !== 63) fail('macos-companion/assets/manifest.json','expected 63 shared resources');
    for (const [relative, expected] of Object.entries(manifest || {})) {
      if (!/^(?:runtime\/(?:quota-bridge|activity-state|platform-paths|update-check)\.js|assets\/(?:LICENSE\.md|animation-timing\.json|frames\/[a-z-]+\/\d{2}\.png))$/.test(relative)) { fail(relative,'unexpected shared resource'); continue; }
      const bundled = files.find(f=>f.path === 'macos-companion/'+relative);
      if (bundled?.sha256 !== expected) fail(relative,'bundled resource hash mismatch');
      const canonical = relative.startsWith('runtime/') ? 'windows-companion/'+relative.slice(8) : relative==='assets/LICENSE.md' ? 'LICENSE.md' : 'windows-companion/'+relative.slice(7);
      if (complete || fs.existsSync(path.join(root,canonical))) {
        if (files.find(f=>f.path===canonical)?.sha256 !== expected) fail(relative,'canonical resource hash mismatch');
      }
    }
    if (complete) for (const file of ['scripts/Build-Linux.py','macos-companion/linux/manage.py','macos-companion/linux/install.sh','macos-companion/linux/uninstall.sh','tests/test-linux.py','tests/test-native-bridge.cjs','.github/workflows/linux-build.yml']) {
      if (!texts.has(file)) fail(file,'missing Linux package source');
    }
    const declared = new Set(Object.keys(manifest || {}).map(f=>'macos-companion/'+f));
    for (const file of files) if (/^macos-companion\/(?:runtime|assets)\//.test(file.path) && file.path !== 'macos-companion/assets/manifest.json' && !declared.has(file.path)) fail(file.path,'untracked/stale bundled resource');
  }
  for (const runtime of ['windows-companion/quota-bridge.js','macos-companion/runtime/quota-bridge.js']) {
    if (texts.has(runtime)) {
      const bridge=texts.get(runtime);
      const declaresVersion=bridge.includes("const BRIDGE_VERSION = '"+version+"'");
      const usesVersion=bridge.includes('version: BRIDGE_VERSION') && bridge.includes('bridgeVersion: BRIDGE_VERSION');
      if (!declaresVersion || !usesVersion) fail(runtime,'bridge version mismatch');
    }
  }
  if (texts.has('codex-native/bjut-yanxiaobei/pet.json') && json('codex-native/bjut-yanxiaobei/pet.json')?.spriteVersionNumber !== 2) fail('codex-native/bjut-yanxiaobei/pet.json','expected v2 sprite format');
  return { version, windowsVersion, macVersion, fileCount: files.length, excluded, errors, files, note: 'Static checks and per-file hashes; not a security certification or Mac hardware test.' };
}
if (require.main === module) {
  try {
    const args=process.argv.slice(2); let root=path.resolve(__dirname,'..'), reportPath, complete=true;
    while (args.length) { const flag=args.shift(); if(flag==='--root' && args[0]) root=args.shift(); else if(flag==='--report' && args[0]) reportPath=args.shift(); else if(flag==='--packaged') complete=false; else throw new Error('Usage: node Audit-Source.cjs [--root directory] [--packaged] [--report file.json]'); }
    const result=audit(root,{complete});
    if(reportPath) { fs.mkdirSync(path.dirname(path.resolve(reportPath)),{recursive:true}); fs.writeFileSync(reportPath,JSON.stringify(result,null,2)+'\n'); }
    for(const error of result.errors) console.error('FAIL '+error.file+': '+error.issue);
    if (result.windowsVersion) console.log('Windows EXE v'+result.windowsVersion);
    if (result.macVersion) console.log('macOS v'+result.macVersion);
    console.log(`${result.errors.length ? 'FAIL' : 'PASS'} v${result.version}: ${result.fileCount} public files read/hashed; ${result.excluded.length} generated/private paths excluded; ${result.errors.length} errors.`);
    process.exitCode=result.errors.length?1:0;
  } catch(error) { console.error(error.message); process.exitCode=1; }
}
module.exports={audit,privateFile,secretLike,localTargets};
