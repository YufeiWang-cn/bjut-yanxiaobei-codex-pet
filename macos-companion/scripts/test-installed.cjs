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
const { assetName,checkRelease,downloadDmg,RELEASES } = require('../lib/releases.cjs');
const { Readable } = require('node:stream');
const preview = '0.3.0-beta.4';
const releasedVersions = ['0.3.0-rc.1','0.3.0-rc.2','0.3.0-rc.3'];
const nextVersion = version.includes('-') ? version.split('-')[0] : version.replace(/\d+$/,patch=>String(Number(patch)+1));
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

async function seedSettings(work, ignoredVersion) {
  const data = path.join(work, 'data');
  const settings = path.join(data, 'mac-settings.json');
  const prefs = JSON.stringify({ x: 173, y: 121, launchAtLogin: false, tasksVisible: true, quotaVisible:false,
    notify:true, followCodex:false, codexExecutable:'/test/cli', unknown:{keep:true} });
  await fs.mkdir(data,{recursive:true});
  await fs.writeFile(settings, prefs);
  const ignored=path.join(data,'update-preferences.json');
  await fs.writeFile(ignored,JSON.stringify({ignoredVersion}));
  process.env.YANXIAOBEI_DATA_DIR = data;
  return {data, settings, prefs, ignored};
}

async function exercise(source, work, arch, previous, nextDir) {
  const root = path.join(work, 'Applications');
  const {data,settings,prefs,ignored} = await seedSettings(work,preview);
  const unrelated = path.join(data, 'keep.txt');
  await fs.writeFile(unrelated, 'keep');

  const team = await mac.verify(source, version, arch);
  assert.equal(await fs.readlink(path.join(path.dirname(source), 'Applications')), '/Applications');
  const target = await mac.install(previous, preview, root);
  assert.equal(target, path.join(root, mac.filename));
  const previousTeam = await mac.verify(target, preview, arch);
  if (previousTeam) assert.equal(previousTeam, team);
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
  const existing=await mac.findUpgrade(version,{roots});
  assert.equal(existing.local,preview);
  assert.equal(existing.team,previousTeam);
  const tx = await mac.prepareUpgrade(source, existing, version, { roots });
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

    // Load the beta preferences through the real packaged renderer.
    await mac.swap(tx, async () => {
      const child = await mac.startAndWait(tx, version, ['--smoke-test', '--verify-preferences']);
      await confirmSmoke(child, data);
    });
    assert.equal(await mac.identity(target), tx.nextID);
    assert.equal(await fs.readFile(tx.ready, 'utf8'), version);
  } finally {
    await mac.cleanup(tx);
  }
  assert.deepEqual(await fs.readdir(root), [mac.filename]);
  assert.equal(await fs.readFile(settings, 'utf8'), prefs);
  await confirmMigration(data,version);
  await assert.rejects(mac.findUpgrade(version,{roots}),{code:'EEXIST'});
  console.log('Migrated beta.4 to '+version+' and verified the restored window, panels and settings.');

  await automaticUpdate(target,work,arch,nextDir,data,version,nextVersion);
  await confirmMigration(data,nextVersion);
  assert.equal(await fs.readFile(settings,'utf8'),prefs);
  assert.equal(JSON.parse(await fs.readFile(ignored,'utf8')).ignoredVersion,preview);
  const finalID=await mac.identity(target);
  assert.notEqual(finalID,tx.nextID);

  let login = true;
  const trash = path.join(work, 'Trash.app');
  await mac.uninstall(target, nextVersion, {
    roots, getLogin: () => login, setLogin: value => { login = value; },
    trash: file => {
      assert.equal(file, target);
      assert.equal(login, false);
      return fs.rename(file, trash);
    }
  });
  assert.equal(login, false);
  assert.deepEqual(await fs.readdir(root), []);
  assert.equal(await mac.identity(trash), finalID);
  assert.equal(await fs.readFile(settings, 'utf8'), prefs);
  await mac.clearData(data);
  await assert.rejects(fs.stat(settings), { code: 'ENOENT' });
  await assert.rejects(fs.stat(ignored), { code: 'ENOENT' });
  assert.equal(await fs.readFile(unrelated, 'utf8'), 'keep');
  console.log('Uninstalled to test Trash, verified optional cleanup leaves unrelated files intact.');
}

async function confirmMigration(data,expected){
  const state=JSON.parse(await fs.readFile(path.join(data,'migration-result.json'),'utf8'));
  assert.deepEqual(state,{version:expected,status:'ok',visible:{quota:false,tasks:true},x:173,y:121,
    launchAtLogin:false,followCodex:false,notify:true,hasCLI:true});
}

async function automaticUpdate(target,work,arch,nextDir,data,local,goal){
  const name=assetName(goal,arch);
  const release=RELEASES+'/download/v'+goal+'/';
  const assets=[name,name+'.sha256'].map(name=>({name,state:'uploaded',browser_download_url:release+name}));
  // Only the HTTP transport is simulated. Feed the signed test DMG and its
  // checksum through the real streamed download and mounting implementation.
  const fetcher=async url=>{
    if(url.startsWith('https://api.github.com/'))return Response.json([{tag_name:'v'+goal,prerelease:goal.includes('-'),
      html_url:RELEASES+'/tag/v'+goal,draft:false,assets}]);
    const asset=assets.find(a=>a.browser_download_url===url);
    assert(asset,'Unexpected download URL');
    const file=path.join(nextDir,asset.name);
    return new Response(Readable.toWeb(createReadStream(file)),{headers:{'content-length':String((await fs.stat(file)).size)}});
  };
  const result=await checkRelease(local,fetcher,arch);
  assert.equal(result.status,'update');
  assert.equal(result.latest,goal);
  const folder=await fs.mkdtemp(path.join(work,'download-'));
  const dmg=await downloadDmg({local,version:result.latest,folder,arch,fetcher});
  const roots=[path.dirname(target)];
  const tx=await mac.withDmg(dmg,src=>mac.prepare(src,target,goal,{roots}));
  await fs.unlink(dmg);
  await fs.rmdir(folder);
  for(const name of ['migration-result.json','smoke-result.json'])await fs.unlink(path.join(data,name));
  // A separate parent process lets the production updater wait for exit and
  // swap the actual running installation. Its user Applications is temporary.
  const helper=path.join(target,'Contents','Resources','maintenance.cjs');
  const invoke="require(process.argv[1]).handoff(JSON.parse(process.argv[2]),process.argv[3],process.argv[4],{smoke:true}).catch(e=>{console.error(e);process.exit(1)})";
  execFileSync(mac.binary(target),['-e',invoke,helper,JSON.stringify({stage:tx.stage,target}),local,goal],{
    env:{...process.env,HOME:work,ELECTRON_RUN_AS_NODE:'1'},cwd:work,stdio:'inherit',timeout:160000
  });
  const report=path.join(data,'smoke-result.json');
  for(let i=0;i<1000;i++){
    const done=await fs.stat(report).catch(()=>null);
    if(done?.size&&!(await fs.stat(tx.stage).catch(()=>null)))break;
    await delay(120);
  }
  const summary=JSON.parse(await fs.readFile(report,'utf8'));
  assert(summary.weeklyOnly&&summary.isolated&&summary.tasksRemoved&&summary.layouts.length===4);
  assert.equal(await mac.identity(target),tx.nextID);
  await mac.verify(target,goal,arch);
  if(await fs.stat(tx.stage).catch(()=>null))console.error('Remaining stage entries:',await fs.readdir(tx.stage));
  assert.deepEqual(await fs.readdir(roots[0]),[mac.filename]);
  console.log('Verified '+local+' to '+goal+' via streamed DMG, detached update, relaunch and cleanup.');
}

async function exerciseReleased(work,arch,baselineDir,dist,released) {
  const {data,settings,prefs,ignored} = await seedSettings(work,released);
  const dmg = path.resolve(baselineDir,assetName(released,arch));
  const target = await mac.withDmg(dmg,source=>mac.install(source,released,path.join(work,'Applications')));
  const oldID = await mac.identity(target);
  // Both the baseline renderer and the update helper below run from the published app.
  execFileSync(mac.binary(target),['--smoke-test','--verify-preferences'],{
    env:{...process.env,HOME:work},cwd:work,stdio:'inherit',timeout:60000
  });
  await confirmMigration(data,released);
  await automaticUpdate(target,work,arch,dist,data,released,version);
  await confirmMigration(data,version);
  assert.notEqual(await mac.identity(target),oldID);
  assert.equal(await fs.readFile(settings,'utf8'),prefs);
  assert.equal(JSON.parse(await fs.readFile(ignored,'utf8')).ignoredVersion,released);
}

async function testInstalled(arch,previousDir,nextDir,baselineDir) {
  assert.equal(process.platform, 'darwin');
  assert.equal(process.arch, arch);
  const dmg = path.resolve(__dirname, '../dist', assetName(version, arch));
  await checkHash(dmg);
  await checkHash(dmg.replace(/\.dmg$/,'.zip'));
  await checkHash(path.resolve(nextDir,assetName(nextVersion,arch)));
  const scratch = path.resolve(__dirname, '../.test-output');
  await fs.mkdir(scratch, { recursive: true });
  const work = await fs.mkdtemp(path.join(await fs.realpath(scratch), 'Mac 安装 (CI)-'));
  try {
    const previous=path.resolve(previousDir,arch==='arm64'?'mac-arm64':'mac',mac.filename);
    await mac.withDmg(dmg, source => exercise(source, work, arch,previous,path.resolve(nextDir)));
    for (const released of releasedVersions){
      await exerciseReleased(path.join(work,'published-'+released),arch,baselineDir,path.dirname(dmg),released);
    }
  } finally {
    // The DMG mount is outside this tree even on a failed detach.
    await fs.rm(work, { recursive: true, force: true });
  }
  console.log('PASS macOS ' + arch + ' ' + version);
}

testInstalled(...process.argv.slice(2)).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
