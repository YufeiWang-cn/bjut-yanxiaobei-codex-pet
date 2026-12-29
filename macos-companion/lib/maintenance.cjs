'use strict';
// This file is also the standalone updater in Contents/Resources. Keep it
// independent of app.asar: the running app exits before its bundle is moved.
// Electron also patches fs in ELECTRON_RUN_AS_NODE mode. A recursive walk
// must treat app.asar as one file, never as a mounted read-only directory.
const fs = (process.versions.electron ? require('original-fs') : require('node:fs')).promises;
const path = require('node:path');
const os = require('node:os');
const {execFile,spawn} = require('node:child_process');
const {promisify} = require('node:util');
const {setTimeout: delay} = require('node:timers/promises');
const run = promisify(execFile);
const {upgrade}=require('./version.cjs');
const name = 'BJUT YanXiaoBei';
const filename = name+'.app';
const personal = path.join(os.homedir(),'Applications');
const defaultData = path.join(os.homedir(),'Library','Application Support','BJUT-YanXiaoBei');
const stagePattern = /^\.yanxiaobei-[a-zA-Z0-9]{6}$/;
const binary = bundle=>path.join(bundle,'Contents','MacOS',name);
const current = path.resolve(process.execPath,'../../..');
function ensure(ok) { if (!ok) throw new Error('Invalid application or transaction'); }
function installed(bundle, roots=['/Applications',personal]) {
  return roots.some(root=>path.join(root,filename)===bundle);
}
async function directory(dir) {
  const stat = await fs.lstat(dir);
  ensure(stat.isDirectory() && !stat.isSymbolicLink());
  return stat;
}
async function absent(file) {
  try { await fs.lstat(file); }
  catch (error) { if(error.code==='ENOENT')return; throw error; }
  throw Object.assign(new Error('Destination exists'),{code:'EEXIST'});
}
async function identity(bundle) {
  const stat=await directory(bundle);
  return stat.dev+':'+stat.ino;
}
async function bundleVersion(bundle){
  await directory(bundle);
  await directory(path.join(bundle,'Contents'));
  const plist=path.join(bundle,'Contents','Info.plist');
  ensure((await fs.lstat(plist)).isFile());
  const {stdout}=await run('/usr/bin/plutil',['-extract','CFBundleShortVersionString','raw','-o','-',plist],{timeout:10000});
  return stdout.trim();
}
async function findUpgrade(version,{roots=[personal,'/Applications'],readVersion=bundleVersion,check=verify}={}){
  let found=null;
  for(const root of roots){
    const target=path.join(root,filename);
    const stat=await fs.lstat(target).catch(error=>{if(error.code!=='ENOENT')throw error;});
    if(!stat)continue;
    await directory(root);
    const oldID=await identity(target);
    const local=await readVersion(target);
    if(found||!upgrade(local,version))throw Object.assign(new Error('Ambiguous or incompatible installation'),{code:'EEXIST'});
    const team=await check(target,local);
    found={target,oldID,local,team};
  }
  return found;
}
async function prepareUpgrade(source,existing,version,options={}){
  ensure(upgrade(existing.local,version));
  ensure(await identity(existing.target)===existing.oldID);
  const tx=await prepare(source,existing.target,version,options);
  try{
    ensure(!existing.team||tx.team===existing.team);
    tx.oldID=existing.oldID;
    return tx;
  }catch(error){await cleanup(tx);throw error;}
}
async function verify(bundle,version,arch=process.arch) {
  await directory(bundle);
  await directory(path.join(bundle,'Contents'));
  await directory(path.join(bundle,'Contents','MacOS'));
  const exe=binary(bundle);
  const plist=path.join(bundle,'Contents','Info.plist');
  for(const file of [plist,exe]) ensure((await fs.lstat(file)).isFile());
  for(const [key,value] of Object.entries({CFBundleIdentifier:'personal.bjut.yanxiaobei',
    CFBundleExecutable:name,CFBundleShortVersionString:version})) {
    const {stdout}=await run('/usr/bin/plutil',['-extract',key,'raw','-o','-',plist],{timeout:10000});
    ensure(stdout.trim()===value);
  }
  // Ship thin binaries. Read the Mach-O CPU type without requiring Xcode tools.
  const header=Buffer.alloc(8);
  const file=await fs.open(exe,'r');
  try{ await file.read(header,0,8,0); }finally{ await file.close(); }
  ensure(header.readUInt32LE(0)===0xfeedfacf &&
    header.readUInt32LE(4)===({arm64:0x100000c,x64:0x1000007})[arch]);
  await run('/usr/bin/codesign',['--verify','--deep','--strict',bundle],{timeout:90000});
  const {stderr}=await run('/usr/bin/codesign',['-dv','--verbose=4',bundle],{timeout:10000});
  const team=stderr.match(/^TeamIdentifier=([A-Z0-9]{10})$/m)?.[1];
  ensure(team || /^Signature=adhoc$/m.test(stderr));
  return team || null;
}
async function withDmg(file, action, command=run) {
  const mount=await fs.mkdtemp(path.join(path.dirname(file),'mount-'));
  let attached=false;
  try {
    await command('/usr/bin/hdiutil',['attach','-nobrowse','-noautoopen','-readonly','-mountpoint',mount,file],{timeout:120000});
    attached=true;
    return await action(path.join(mount,filename));
  } finally {
    if(attached) {
      for(let attempt=0;;attempt++) {
        try{await command('/usr/bin/hdiutil',['detach',mount],{timeout:30000});break;}
        catch(error){if(attempt>=2)throw error;await delay(600);}
      }
    }
    // Never recursively delete a mount point, even when attach fails.
    await fs.rmdir(mount).catch(()=>{});
  }
}
function transaction(target,stage,roots) {
  ensure(installed(target,roots) && path.dirname(stage)===path.dirname(target) &&
    stagePattern.test(path.basename(stage)) && path.resolve(stage)===stage);
  return {target,stage,next:path.join(stage,filename),backup:path.join(stage,'Previous.app'),ready:path.join(stage,'ready')};
}
async function validateStage(tx) {
  const stat=await directory(tx.stage);
  if(process.platform==='darwin')ensure(stat.uid===process.getuid() && !(stat.mode & 0o077));
}
async function cleanup(tx) {
  await validateStage(tx);
  await absent(tx.backup); // Never destroy the only recoverable copy.
  await fs.rm(tx.next,{recursive:true,force:true});
  await fs.unlink(tx.ready).catch(error=>{if(error.code!=='ENOENT')throw error;});
  await fs.rmdir(tx.stage);
}
async function prepare(source,target,version,{roots,check=verify,copy=async(src,dst)=>
  run('/usr/bin/ditto',[src,dst],{timeout:180000})}={}) {
  ensure(installed(target,roots));
  const parent=path.dirname(target);
  await directory(parent);
  await directory(source);
  const stage=await fs.mkdtemp(path.join(parent,'.yanxiaobei-'));
  const tx=transaction(target,stage,roots);
  try{
    await validateStage(tx);
    await copy(source,tx.next);
    tx.team=await check(tx.next,version);
    tx.nextID=await identity(tx.next);
    return tx;
  }catch(error){await cleanup(tx).catch(()=>{});throw error;}
}
async function install(source,version,root=personal) {
  await fs.mkdir(root,{recursive:true});
  const target=path.join(root,filename);
  await absent(target);
  const tx=await prepare(source,target,version,{roots:[root]});
  try {
    await absent(target);
    await fs.rename(tx.next,target);
    return target;
  }finally{await cleanup(tx);}
}
async function clearData(data=defaultData) {
  await directory(data);
  for(const leaf of ['mac-settings.json','mac-settings.json.bak','mac-settings.json.invalid','bridge-state.json','update-preferences.json','launcher.log']){
    const file=path.join(data,leaf);
    const stat=await fs.lstat(file).catch(error=>{if(error.code!=='ENOENT')throw error;});
    if(stat?.isFile())await fs.unlink(file);
  }
}
async function uninstall(target,version,{getLogin,setLogin,trash,roots,check=verify}) {
  ensure(installed(target,roots));
  await directory(path.dirname(target));
  const id=await identity(target);
  await check(target,version);
  const restore=getLogin();
  setLogin(false);
  try {
    ensure((await identity(target))===id);
    await trash(target);
  }catch(error){if(restore)setLogin(true);throw error;}
}
async function swap(tx,launch) {
  await validateStage(tx);
  await absent(tx.backup);
  await absent(tx.ready);
  ensure(await identity(tx.target)===tx.oldID && await identity(tx.next)===tx.nextID);
  await fs.rename(tx.target,tx.backup);
  let replaced=false;
  try {
    await absent(tx.target);
    await fs.rename(tx.next,tx.target);
    replaced=true;
    await launch(tx);
  }catch(error){
    if(replaced){
      ensure(await identity(tx.target)===tx.nextID);
      await absent(tx.next);
      await fs.rename(tx.target,tx.next);
    }
    await absent(tx.target);
    await fs.rename(tx.backup,tx.target);
    throw error;
  }
  // Never roll a healthy new version back because of a cleanup error.
  if(await identity(tx.backup)===tx.oldID){
    try{await fs.rm(tx.backup,{recursive:true,force:true,maxRetries:3,retryDelay:200});}
    catch(error){tx.cleanupError=error;}
  }
}
function launchApp(target,args=[]) {
  const env={...process.env};
  delete env.ELECTRON_RUN_AS_NODE;
  const child=spawn(binary(target),args,{env,cwd:os.tmpdir(),detached:true,stdio:'ignore'});
  child.unref();
  return child;
}
async function acknowledge(target,stageName,version,roots) {
  ensure(stagePattern.test(stageName));
  const tx=transaction(target,path.join(path.dirname(target),stageName),roots);
  await validateStage(tx);
  await directory(tx.backup);
  await fs.writeFile(tx.ready,version,{flag:'wx',mode:0o600});
}
async function startAndWait(tx,version,args=[]) {
  const child=launchApp(tx.target,['--yanxiaobei-updated='+path.basename(tx.stage),...args]);
  let failed=false;
  child.once('error',()=>{failed=true;});
  for(let i=0;i<300;i++){
    await delay(150);
    const result=await fs.readFile(tx.ready,'utf8').catch(()=>null);
    if(result===version)return child;
    if(failed||child.exitCode!==null||child.signalCode!==null)break;
  }
  if(!failed&&child.exitCode===null&&child.signalCode===null){
    child.kill('SIGTERM');
    for(let i=0;i<30&&child.exitCode===null&&child.signalCode===null;i++)await delay(100);
    if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');
  }
  throw new Error('Updated app did not start');
}
// Both sides must agree before the old process quits. A failed spawn or an
// interrupted handshake must never replace a running installation.
async function handoff(tx,local,version,{smoke=false}={}) {
  ensure(upgrade(local,version));
  ensure(current===tx.target && installed(current));
  const child=spawn(process.execPath,[path.join(current,'Contents','Resources','maintenance.cjs'),
    path.basename(tx.stage),local,version,String(process.pid),...(smoke?['--smoke-test']:[])],{
    detached:true,stdio:['pipe','pipe','ignore'],cwd:os.tmpdir(),
    env:{...process.env,ELECTRON_RUN_AS_NODE:'1'}
  });
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(fail,150000);
    function fail(){clearTimeout(timer);child.kill();reject(new Error('Updater unavailable'));}
    child.once('error',fail);
    child.once('exit',fail);
    child.stdin.once('error',fail);
    child.stdout.once('data',data=>{
      if(data.toString()!=='READY')return fail();
      child.stdin.end('GO',()=>{
        clearTimeout(timer);
        child.off('exit',fail);
        child.stdout.destroy();
        child.unref();
        resolve();
      });
    });
  });
}
async function helper() {
  const [stageName,local,version,pid,mode]=process.argv.slice(2);
  const test=mode==='--smoke-test';
  const args=test?['--smoke-test','--verify-preferences']:[];
  ensure(process.platform==='darwin' && process.ppid===Number(pid) && stagePattern.test(stageName) && upgrade(local,version));
  const tx=transaction(current,path.join(path.dirname(current),stageName));
  await directory(path.dirname(current));
  await validateStage(tx);
  tx.oldID=await identity(current);
  tx.nextID=await identity(tx.next);
  const team=await verify(current,local);
  const nextTeam=await verify(tx.next,version);
  ensure(!team || team===nextTeam);
  process.stdout.write('READY');
  let signal='';
  for await(const chunk of process.stdin)signal+=chunk;
  ensure(signal==='GO');
  try {
    for(let i=0;process.ppid===Number(pid);i++){
      ensure(i<300);
      await delay(100);
    }
    await swap(tx,()=>startAndWait(tx,version,args));
  }catch{
    if(test)throw new Error('Smoke handoff failed');
    const restored=await identity(current).catch(()=>null)===tx.oldID;
    if(restored && process.ppid!==Number(pid))launchApp(current).on('error',()=>{});
    const message=restored?'更新失败，已保留原版。请从 GitHub 发布页手动安装。':
      '更新未完整完成，请检查应用程序目录中的备份 '+stageName+'，再手动安装。';
    await run('/usr/bin/osascript',['-e','display alert "燕小北更新" message "'+message+'"']).catch(()=>{});
  }finally{
    await cleanup(tx).catch(async error=>{
      if(test)console.error('Cleanup failed:',tx.cleanupError?.code||error.code);
      if(!test)await run('/usr/bin/osascript',['-e','display alert "燕小北更新" message "已保留升级目录 '+stageName+'，请确认应用正常后再清理。"']).catch(()=>{});
    });
  }
}
module.exports={current,personal,defaultData,filename,binary,installed,verify,withDmg,prepare,install,findUpgrade,prepareUpgrade,
  clearData,uninstall,swap,cleanup,acknowledge,startAndWait,handoff,identity};
if(require.main===module)helper().catch(()=>{process.exitCode=1;});
