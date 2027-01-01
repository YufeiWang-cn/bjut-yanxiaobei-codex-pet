'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {
  filename, installed, identity, prepare, install, swap, cleanup, acknowledge, validRoot,
  uninstall, clearData, withDmg, findUpgrade, prepareUpgrade, handoff,locate,bound
} = require('../lib/maintenance.cjs');

const oldVersion = '0.3.0-beta.4';
const {version} = require('../package.json');
const missing = file => assert.rejects(fs.lstat(file), {code:'ENOENT'});
const read = bundle => fs.readFile(path.join(bundle,'version'),'utf8');
async function bundleAt(dir,value) {
  await fs.mkdir(dir);
  await fs.writeFile(path.join(dir,'version'),value);
}

// All installations, user data and simulated mounts live under a fresh temporary
// directory. Never invoke macOS helpers, the real Trash or login item APIs.
async function fixture(t) {
  const temp = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()),'yanxiaobei-maintenance-'));
  t.after(() => fs.rm(temp,{recursive:true,force:true}));
  const root = path.join(temp,'应用程序 (test)');
  const roots = [root];
  const target = path.join(root,filename);
  const source = path.join(temp,filename);
  await fs.mkdir(root);
  await bundleAt(target,oldVersion);
  await bundleAt(source,version);
  const check = async (dir,expected) => {
    assert.equal(await read(dir),expected);
    return 'TESTTEAM01';
  };
  const options = {roots,check,copy:(src,dst) => fs.cp(src,dst,{recursive:true})};
  async function stage() {
    const tx = await prepare(source,target,version,options);
    tx.oldID = await identity(target);
    return tx;
  }
  return {temp,root,roots,target,source,options,stage};
}

async function selectedFixture(t){
  const base=await fixture(t);
  const {temp,source,options}=base;
  const data=path.join(temp,'data'), selected=path.join(temp,'自选 (1)'), moved=path.join(temp,'迁移 (2)');
  for(const dir of [data,selected,moved])await fs.mkdir(dir);
  const custom={data,check:options.check,copy:options.copy,readVersion:read};
  const registered=await install(source,version,selected,custom);
  const active=await bound(registered,version,data);
  return {...base,...custom,custom,selected,moved,registered,active};
}

test('system root and existing app bundles are never installation parents',()=>{
  // Only run the pure path check on the real root, even if a guard regresses.
  const root=path.parse(path.resolve('.')).root;
  assert.equal(validRoot(root),false);
  assert.equal(validRoot(path.join(root,'Applications')),true);
  assert.equal(validRoot(path.join(root,'Applications',filename)),false);
});

test('a writable volume or a chosen subfolder gets just one app bundle directly inside it',async t=>{
  const {temp,source,options}=await fixture(t);
  // Simulate a mount point under the fixture. Never install on a real volume root.
  const volume=path.join(temp,'Volumes','资料盘');
  for(const selected of [volume,path.join(volume,'BJUT YanXiaoBei')]){
    const data=await fs.mkdtemp(path.join(temp,'data-'));
    await fs.mkdir(selected,{recursive:true});
    const target=await install(source,version,selected,{data,check:options.check,copy:options.copy});
    assert.equal(target,path.join(selected,'BJUT YanXiaoBei.app'));
    assert.deepEqual(await fs.readdir(selected),['BJUT YanXiaoBei.app']);
    assert.equal(await read(target),version);
    assert.equal((await bound(target,version,data)).target,target);
  }
});

test('a registered bundle follows a Finder move, protects copies and retains its location across rollback and upgrade',async t=>{
  const {registered,active,custom,data,moved,source,selected}=await selectedFixture(t);
  const target=path.join(moved,filename);
  await fs.rename(registered,target);
  const next=await locate(target,version,custom);
  assert.deepEqual(next.active,{...active,target});
  await assert.rejects(bound(registered,version,data,active));
  // A new occupant of the original path is not a migration.
  await bundleAt(registered,version);
  assert(!(await locate(registered,version,{...custom,adopt:true})).active);
  await assert.rejects(uninstall(registered,version,{...custom,active,trash:assert.fail}));
  const goal='4.0.0';
  const existing=await findUpgrade(goal,custom);
  assert.equal(existing.target,target);
  await fs.writeFile(path.join(source,'version'),goal);
  const tx=await prepareUpgrade(source,existing,goal,custom);
  await assert.rejects(swap(tx,async()=>{
    assert.equal((await bound(target,goal,data)).id,tx.nextID);
    throw new Error('test restart failed');
  }),/test restart failed/);
  await bound(target,version,data,next.active);
  await swap(tx,async()=>assert.equal((await bound(target,goal,data)).id,tx.nextID));
  await cleanup(tx);
  assert.deepEqual(await fs.readdir(selected),[filename]);
  const updated=await bound(target,goal,data);
  assert.equal(updated.team,active.team);
  let login=true;
  const actions={...custom,active:updated,getLogin:()=>login,setLogin:v=>{login=v;}};
  await assert.rejects(uninstall(target,goal,{...actions,trash:async()=>{throw new Error('busy');}}),/busy/);
  await bound(target,goal,data,updated);
  assert.equal(login,true);
  await uninstall(target,goal,{...actions,trash:file=>fs.rename(file,path.join(moved,'Trash'))});
  assert.equal(login,false);
  await missing(path.join(data,'mac-installation.json'));
  assert.equal(await read(registered),version);
  assert.equal(await read(source),goal);
});

test('portable and cross-volume copies only become active by explicit choice after the old copy is gone',async t=>{
  const {registered,active,custom,data,moved,source}=await selectedFixture(t);
  const copy=path.join(moved,filename);
  await bundleAt(copy,version);
  for (const other of [source,copy]) {
    assert.deepEqual(await locate(other,version,{...custom,adopt:true}),{prior:active});
  }
  await fs.rename(registered,registered+'.gone');
  const pending=await locate(copy,version,custom);
  assert.equal(pending.canAdopt,await identity(copy));
  assert.equal(pending.active,undefined);
  for(const team of [null,'TESTTEAM02']) {
    await assert.rejects(locate(copy,version,{...custom,adopt:pending.canAdopt,check:async()=>team}));
  }
  assert.equal((await locate(copy,oldVersion,{...custom,adopt:true})).active,undefined);
  const {active:now}=await locate(copy,version,{...custom,adopt:pending.canAdopt});
  assert.equal(now.target,copy);
  await bound(copy,version,data,now);
  await fs.rename(copy,copy+'.gone');
  await bundleAt(copy,version);
  await assert.rejects(bound(copy,version,data,now));
  const conflict=await locate(copy,version,{...custom,adopt:pending.canAdopt});
  assert(!conflict.active);
  assert.equal(conflict.canAdopt,await identity(copy));
});

test('destination and registration checks reject symlinks, app internals, Trash, malformed and stale records',async t=>{
  const {temp,registered,active,custom,data,source}=await selectedFixture(t);
  const record=path.join(data,'mac-installation.json');
  const type=process.platform==='win32'?'junction':'dir';
  const alias=path.join(temp,'alias');
  await fs.symlink(path.dirname(registered),alias,type);
  await assert.rejects(install(source,version,alias,custom));
  for(const part of ['.Trash','AppTranslocation','another.app','.yanxiaobei-ABC123']){
    const root=path.join(temp,part);
    await fs.mkdir(root);
    await assert.rejects(install(source,version,root,custom));
    assert.deepEqual(await fs.readdir(root),[]);
  }
  await fs.writeFile(record,'{}');
  await assert.rejects(locate(registered,version,custom));
  await fs.writeFile(record,JSON.stringify({...active,target:path.join(alias,filename)}));
  await assert.rejects(findUpgrade('4.0.0',custom));
  await fs.unlink(record);
  await fs.symlink(source,record,type);
  await assert.rejects(locate(registered,version,custom));
  assert.equal(await read(source),version);
  assert.equal(await read(registered),version);
});

test('default installation is recognized once and a portable app cannot register itself',async t=>{
  const {temp,source,target,options}=await fixture(t);
  const data=path.join(temp,'data');
  await fs.mkdir(data);
  assert(!(await locate(source,version,{data,...options,adopt:true})).active);
  const {active}=await locate(target,oldVersion,{data,...options});
  assert.equal(active.target,target);
  assert.deepEqual(await bound(target,oldVersion,data),active);
  await locate(target,oldVersion,{data,...options,check:assert.fail});
  await assert.rejects(findUpgrade(version,{data,...options,readVersion:read,check:async()=>null}));
});

test('native install dialog routes default, custom, cancellation, portable, and confirmed adoption separately',async()=>{
  const main=await fs.readFile(path.join(__dirname,'..','main.cjs'),'utf8');
  const source=main.slice(main.indexOf('function t(source,values)'),main.indexOf('async function uninstallApp()'));
  async function run(choice,{canceled=false,canAdopt,active,english=false}={}){
    const calls=[];
    const ctx={
      translate:require('../ui/locale.js').translate,prefs:{language:'zh-CN'},local:version,dataRoot:'preferences',packagedMac:true,process:{argv:[]},
      app:{quit:()=>calls.push('quit'),releaseSingleInstanceLock:()=>calls.push('release')},
      dialog:{
        showMessageBox:async({buttons,message,detail})=>{
          if(english&&buttons.includes('English'))return {response:buttons.indexOf('English')};
          if(english)assert.doesNotMatch(message+detail,/\p{Script=Han}/u);
          assert.equal(buttons.includes(english?'Use current location':'使用当前位置'),!!canAdopt);
          assert.ok(buttons.includes(choice));
          return {response:buttons.indexOf(choice)};
        },
        showOpenDialog:async opts=>{
          assert.deepEqual([...opts.properties],['openDirectory','createDirectory']);
          if(english){assert.equal(opts.buttonLabel,'Install and open');assert.doesNotMatch(opts.title,/\p{Script=Han}/u);}
          calls.push('pick');return {canceled,filePaths:canceled?[]:['selected']};
        },
        showErrorBox:assert.fail
      },
      maintenance:{
        current:'bundle',personal:'default',findUpgrade:async()=>null,
        locate:async(_target,_version,{adopt})=>{
          if(adopt){assert.equal(adopt,canAdopt);calls.push('adopt');return {active:{}};}
          return {active,canAdopt};
        },
        install:async(_target,_version,root)=>{calls.push(root);return 'target';}
      },
      execute:async(command,args)=>{assert.equal(command,'/usr/bin/open');assert.deepEqual([...args],['-n','target',...(english?['--args','--pet-language=en']:[])]);calls.push('open');}
    };
    const managed=await require('node:vm').runInNewContext(source+'\nofferInstall().then(installedBundle)',ctx);
    return {calls,managed};
  }
  assert.deepEqual(await run('Install and open',{english:true}),{calls:['default','release','open','quit'],managed:false});
  assert.deepEqual(await run('Quit',{english:true}),{calls:['quit'],managed:false});
  assert.deepEqual(await run('Choose folder…',{english:true}),{calls:['pick','selected','release','open','quit'],managed:false});
  assert.deepEqual(await run('Use current location',{english:true,canAdopt:'confirmed-file-id'}),{calls:['adopt'],managed:true});
  assert.deepEqual(await run('安装并启动'),{calls:['default','release','open','quit'],managed:false});
  assert.deepEqual(await run('选择文件夹…'),{calls:['pick','selected','release','open','quit'],managed:false});
  assert.deepEqual(await run('选择文件夹…',{canceled:true}),{calls:['pick','quit'],managed:false});
  assert.deepEqual(await run('仅本次运行'),{calls:[],managed:false});
  assert.deepEqual(await run('退出'),{calls:['quit'],managed:false});
  assert.deepEqual(await run('使用当前位置',{canAdopt:'confirmed-file-id'}),{calls:['adopt'],managed:true});
  assert.deepEqual(await run('already open',{active:{}}),{calls:[],managed:true});
});

test('manual upgrade only accepts one verified, strictly older installation with a compatible team',async t=>{
  const {temp,target,source,options}=await fixture(t);
  const inspect={...options,readVersion:read};
  const existing=await findUpgrade(version,inspect);
  assert.equal(existing.target,target);
  assert.equal(existing.local,oldVersion);
  await assert.rejects(findUpgrade(oldVersion,inspect),{code:'EEXIST'});
  await assert.rejects(findUpgrade(version,{...inspect,roots:[...options.roots,temp]}),{code:'EEXIST'});
  await assert.rejects(prepareUpgrade(source,existing,version,{...options,check:async()=>null}),/Invalid/);
  await assert.rejects(prepareUpgrade(source,existing,version,{...options,check:async()=>'TESTTEAM02'}),/Invalid/);
  assert.equal(await read(target),oldVersion);
  const tx=await prepareUpgrade(source,existing,version,options);
  await assert.rejects(handoff(tx,version,oldVersion),/Invalid/);
  await assert.rejects(handoff(tx,version,version),/Invalid/);
  await cleanup(tx);
  await fs.rename(target,target+'.saved');
  await bundleAt(target,oldVersion);
  await assert.rejects(prepareUpgrade(source,existing,version,options),/Invalid/);
});

test('a stable installation can only migrate to a verified newer stable bundle',async t=>{
  const {target,source,options}=await fixture(t);
  const inspect={...options,readVersion:read};
  await fs.writeFile(path.join(target,'version'),'0.2.12');
  for(const candidate of ['0.3.0-beta.4','0.3.0-rc.3']){
    await assert.rejects(findUpgrade(candidate,inspect),{code:'EEXIST'});
  }
  await assert.rejects(findUpgrade('0.3.0',{...inspect,check:async()=>{throw new Error('Unsigned');}}),/Unsigned/);
  const stable=await findUpgrade('0.3.0',inspect);
  assert.equal(stable.local,'0.2.12');
  assert.equal(stable.team,'TESTTEAM01');
  await fs.writeFile(path.join(source,'version'),'0.3.0');
  const tx=await prepareUpgrade(source,stable,'0.3.0',options);
  await swap(tx,async()=>assert.equal(await read(target),'0.3.0'));
  await cleanup(tx);
  assert.equal((await findUpgrade('0.3.1',inspect)).local,'0.3.0');
  await assert.rejects(findUpgrade('0.4.0-rc.1',inspect),{code:'EEXIST'});
});

test('a verified ad-hoc build may adopt a Developer ID, but a signed build must retain its team',async t=>{
  const {target,source,options}=await fixture(t);
  const adHoc=await findUpgrade(version,{...options,readVersion:read,check:async()=>null});
  const tx=await prepareUpgrade(source,adHoc,version,options);
  assert.equal(tx.team,'TESTTEAM01');
  await swap(tx,async()=>assert.equal(await read(target),version));
  await cleanup(tx);
  const newer='9.0.0';
  await fs.writeFile(path.join(source,'version'),newer);
  const signed=await findUpgrade(newer,{...options,readVersion:read});
  assert.equal(signed.team,'TESTTEAM01');
  for(const issuer of ['TESTTEAM02',null]){
    await assert.rejects(prepareUpgrade(source,signed,newer,{...options,check:async()=>issuer}),/Invalid/);
    assert.equal(await read(target),version);
  }
});

test('verified bundle replaces only the installed app and must acknowledge once', async t => {
  const {root,roots,target,source,stage} = await fixture(t);
  const tx = await stage();
  assert.equal(tx.team,'TESTTEAM01');
  assert.equal(await read(target),oldVersion);
  const name = path.basename(tx.stage);
  await assert.rejects(acknowledge(target,name,version,roots));
  let launches = 0;
  await swap(tx,async () => {
    launches++;
    assert.equal(await identity(target),tx.nextID);
    assert.equal(await read(target),version);
    assert.equal(await read(tx.backup),oldVersion);
    await acknowledge(target,name,version,roots);
    await assert.rejects(acknowledge(target,name,version,roots),{code:'EEXIST'});
    assert.equal(await fs.readFile(tx.ready,'utf8'),version);
  });
  assert.equal(launches,1);
  await missing(tx.backup);
  await cleanup(tx);
  assert.deepEqual(await fs.readdir(root),[filename]);
  assert.equal(await read(target),version);
  assert.equal(await read(source),version);
});

test('failed restart restores the original bundle before staging cleanup', async t => {
  const {stage,target} = await fixture(t);
  const tx = await stage();
  await assert.rejects(swap(tx,async () => {
    assert.equal(await read(target),version);
    throw new Error('test restart failed');
  }),/test restart failed/);
  assert.equal(await identity(target),tx.oldID);
  assert.equal(await identity(tx.next),tx.nextID);
  await missing(tx.backup);
  await cleanup(tx);
  await missing(tx.stage);
  assert.equal(await read(target),oldVersion);
});

test('external replacement during launch keeps the new occupant and original backup', async t => {
  const {temp,target,stage} = await fixture(t);
  const tx = await stage();
  const moved = path.join(temp,'moved.app');
  await assert.rejects(swap(tx,async () => {
    await fs.rename(target,moved);
    await bundleAt(target,'external');
    throw new Error('restart interrupted');
  }));
  await assert.rejects(cleanup(tx));
  assert.equal(await read(target),'external');
  assert.equal(await read(moved),version);
  assert.equal(await identity(tx.backup),tx.oldID);
  assert.equal(await read(tx.backup),oldVersion);
});

test('external changes to backup after launch leave the working upgrade in place', async t => {
  const {temp,target,stage} = await fixture(t);
  const tx = await stage();
  const saved = path.join(temp,'original.app');
  await swap(tx,async () => {
    await fs.rename(tx.backup,saved);
    await bundleAt(tx.backup,'external');
  });
  await assert.rejects(cleanup(tx));
  assert.equal(await read(target),version);
  assert.equal(await read(tx.backup),'external');
  assert.equal(await read(saved),oldVersion);
});

test('refuses stale identities and pre-existing transaction markers before swapping', async t => {
  const {stage,target} = await fixture(t);
  const tx = await stage();
  const noLaunch = async () => assert.fail('unexpected launch');
  for (const key of ['oldID','nextID']) {
    await assert.rejects(swap({...tx,[key]:'obsolete'},noLaunch),/Invalid/);
    assert.equal(await read(target),oldVersion);
  }
  await fs.writeFile(tx.ready,'stale');
  await assert.rejects(swap(tx,noLaunch),{code:'EEXIST'});
  assert.equal(await fs.readFile(tx.ready,'utf8'),'stale');
  await bundleAt(tx.backup,'unrelated backup');
  await assert.rejects(swap(tx,noLaunch),{code:'EEXIST'});
  await assert.rejects(cleanup(tx));
  assert.equal(await read(tx.backup),'unrelated backup');
  assert.equal(await read(target),oldVersion);
  assert.equal(await read(tx.next),version);
});

test('installation and acknowledgement reject paths outside the allowed root', async t => {
  const {root,roots,target,source,options} = await fixture(t);
  assert.ok(installed(target,roots));
  for (const wrong of [source,path.join(root,'sub',filename),path.join(root,'Other.app')]) {
    assert.ok(!installed(wrong,roots));
    await assert.rejects(prepare(source,wrong,version,options));
    await assert.rejects(uninstall(wrong,version,{...options,trash:assert.fail}),/Invalid/);
  }
  for (const name of ['..','../.yanxiaobei-ABC123','.yanxiaobei-AB','foreign']) {
    await assert.rejects(acknowledge(target,name,version,roots),/Invalid/);
  }
  // Existing targets fail before any system copy or signature tool is needed.
  await assert.rejects(install(source,version,root),{code:'EEXIST'});
  assert.deepEqual(await fs.readdir(root),[filename]);
  assert.equal(await read(target),oldVersion);
});

test('a failed verification cleans the staged bundle but not unrelated files', async t => {
  const {root,target,source,options,stage} = await fixture(t);
  await assert.rejects(prepare(source,target,version,{
    ...options,check:async () => { throw new Error('test verification failed'); }
  }),/test verification failed/);
  assert.deepEqual(await fs.readdir(root),[filename]);
  const tx = await stage();
  const userFile = path.join(tx.stage,'notes.txt');
  await fs.writeFile(userFile,'keep');
  await assert.rejects(cleanup(tx),err => ['ENOTEMPTY','EEXIST'].includes(err.code));
  assert.equal(await fs.readFile(userFile,'utf8'),'keep');
  assert.equal(await read(target),oldVersion);
  await missing(tx.next);
});

test('uninstall disables login and only moves the checked copy to a mock Trash', async t => {
  const {temp,source,target,options} = await fixture(t);
  const trash = path.join(temp,'mock-trash');
  const changes = [];
  await uninstall(target,oldVersion,{
    ...options,getLogin:() => true,setLogin:value => changes.push(value),
    trash:async dir => {
      assert.deepEqual(changes,[false]);
      assert.equal(dir,target);
      await fs.rename(dir,trash);
    }
  });
  assert.deepEqual(changes,[false]);
  await missing(target);
  assert.equal(await read(trash),oldVersion);
  assert.equal(await read(source),version);
});

test('uninstall failure restores the original login choice and leaves the app intact', async t => {
  const {target,options,temp} = await fixture(t);
  for (const login of [true,false]) {
    const changes = [];
    await assert.rejects(uninstall(target,oldVersion,{
      ...options,getLogin:() => login,setLogin:value => changes.push(value),
      trash:async () => { throw new Error('test trash failed'); }
    }),/test trash failed/);
    assert.deepEqual(changes,login ? [false,true] : [false]);
    assert.equal(await read(target),oldVersion);
  }
  const changes = [];
  await assert.rejects(uninstall(target,oldVersion,{
    ...options,getLogin:() => true,setLogin:value => changes.push(value),
    check:async dir => {
      await fs.rename(dir,path.join(temp,'moved.app'));
      await bundleAt(dir,'external');
    },
    trash:async () => assert.fail('must not trash an external replacement')
  }),/Invalid/);
  assert.deepEqual(changes,[false,true]);
  assert.equal(await read(target),'external');
});

test('data cleanup deletes only known regular files, preserving directories and symlinks', async t => {
  const {temp} = await fixture(t);
  const data = path.join(temp,'settings');
  await fs.mkdir(data);
    const known = ['mac-settings.json','bridge-state.json','update-preferences.json','launcher.log','mac-settings.json.bak','mac-settings.json.invalid'];
  for (const file of [...known,'notes.txt']) await fs.writeFile(path.join(data,file),'keep');
  await clearData(data);
  assert.deepEqual(await fs.readdir(data),['notes.txt']);
  const other = path.join(temp,'unrelated');
  await bundleAt(other,'external');
  const linkType = process.platform==='win32' ? 'junction' : 'dir';
  const alias = path.join(data,known[0]);
  await fs.symlink(other,alias,linkType);
  await bundleAt(path.join(data,known[1]),'folder');
  await clearData(data);
  await assert.rejects(clearData(alias),/Invalid/);
  assert.ok((await fs.lstat(alias)).isSymbolicLink());
  assert.equal(await read(other),'external');
  assert.equal(await read(path.join(data,known[1])),'folder');
  assert.equal(await fs.readFile(path.join(data,'notes.txt'),'utf8'),'keep');
});

test('DMG action failure still detaches the read-only mount, retrying a busy volume', async t => {
  const {temp} = await fixture(t);
  const file = path.join(temp,'test.dmg');
  const calls = [];
  let mount;
  await assert.rejects(withDmg(file,async source => {
    assert.equal(source,path.join(mount,filename));
    throw new Error('test invalid bundle');
  },async (tool,args) => {
    assert.equal(tool,'/usr/bin/hdiutil');
    calls.push(args[0]);
    if (args[0]==='attach') {
      mount = args.at(-2);
      assert.equal(path.dirname(mount),temp);
      assert.deepEqual(args,['attach','-nobrowse','-noautoopen','-readonly','-mountpoint',mount,file]);
    } else {
      assert.deepEqual(args,['detach',mount]);
      if (calls.length===2) throw new Error('test busy volume');
    }
  }),/test invalid bundle/);
  assert.deepEqual(calls,['attach','detach','detach']);
  await missing(mount);
});

test('persistent DMG detach failure is surfaced without erasing the mount', async t => {
  const {temp} = await fixture(t);
  let marker,attempts = 0;
  await assert.rejects(withDmg(path.join(temp,'test.dmg'),async source => {
    marker = path.join(path.dirname(source),'keep.txt');
    assert.equal(path.dirname(path.dirname(marker)),temp);
    await fs.writeFile(marker,'keep');
  },async (_tool,args) => {
    if (args[0]==='detach') {
      attempts++;
      throw new Error('test detach failed');
    }
  }),/test detach failed/);
  assert.equal(attempts,3);
  assert.equal(await fs.readFile(marker,'utf8'),'keep');
});

test('DMG attach failure never recursively removes a populated mount point', async t => {
  const {temp} = await fixture(t);
  let file;
  await assert.rejects(withDmg(path.join(temp,'test.dmg'),assert.fail,async (_tool,args) => {
    assert.equal(args[0],'attach');
    file = path.join(args.at(-2),'keep.txt');
    assert.equal(path.dirname(path.dirname(file)),temp);
    await fs.writeFile(file,'keep');
    throw new Error('test attach error');
  }),/test attach error/);
  assert.equal(await fs.readFile(file,'utf8'),'keep');
});

test('localized macOS uninstall prompts retain the same keep, cancel and clear actions',async()=>{
  const main=await fs.readFile(path.join(__dirname,'..','main.cjs'),'utf8');
  const source=main.slice(main.indexOf('async function uninstallApp()'),main.indexOf('async function applyUpdate('));
  for(const language of ['zh-CN','en']){
    for(const [answers,expected] of [
      [[1],[]], [[2,0],[]],
      [[0],['save','stop','trash','quit']],
      [[2,1],['save','stop','trash','clear','quit']]
    ]){
      const calls=[],translate=require('../ui/locale.js').translate;
      const ctx={
        local:'0.3.3',dataRoot:'profile',activeInstallation:{},win:{},quitting:false,uninstalling:false,
        installedBundle:()=>true,updateCheckPromise:null,t:key=>translate(language,key),
        savePosition:()=>calls.push('save'),stopBridge:async()=>calls.push('stop'),
        app:{quit:()=>calls.push('quit')},
        dialog:{showMessageBox:async(_owner,options)=>{
          const copy=[options.message,options.detail,...options.buttons].join(' ');
          if(language==='en')assert.doesNotMatch(copy,/\p{Script=Han}/u);
          else assert.match(copy,/设置/);
          assert.equal(options.buttons[options.cancelId],translate(language,'取消'));
          assert.equal(options.buttons[options.defaultId],translate(language,options.buttons.length===3?'卸载并保留设置':'取消'));
          return {response:answers.shift()};
        },showErrorBox:assert.fail},
        maintenance:{defaultData:'profile',current:'test.app',uninstall:async()=>{calls.push('trash');return {};},clearData:async()=>calls.push('clear')},
      };
      await require('node:vm').runInNewContext(source+'\nuninstallApp()',ctx);
      assert.deepEqual(calls,expected);
      assert.equal(answers.length,0);
      assert.equal(ctx.uninstalling,false);
    }
  }
});
