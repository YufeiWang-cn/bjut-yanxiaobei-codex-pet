'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {settingsStore}=require('../lib/settings.cjs');
const previous={x:-217,y:129,tasksVisible:true,quotaVisible:false,launchAtLogin:false,
  followCodex:false,notify:false,codexApp:'/Applications/Codex.app',codexExecutable:'/用户/cli',
  codexHome:'/用户/资料',logRoot:'/用户/日志',extension:{future:true}};

function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'设置 (RC)-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'mac-settings.json');
  const write=(text,suffix='')=>fs.writeFileSync(file+suffix,text);
  const read=(suffix='')=>fs.readFileSync(file+suffix,'utf8');
  return {file,dir,read,write,store:settingsStore(file)};
}

test('migrates a BOM-prefixed preview on demand, retaining disabled controls, paths and opaque fields',t=>{
  const {file,dir,read,write,store}=fixture(t);
  const text='\uFEFF'+JSON.stringify(previous);
  write(text);
  const {value,status}=store.load(true);
  assert.equal(status,'ok');
  const {extension,...known}=previous;
  Object.assign(known,{scale:100,hideTaskTitles:false,language:'zh-CN'});
  assert.deepEqual(value,known);
  assert.equal(read(),text);
  assert.deepEqual(fs.readdirSync(dir),['mac-settings.json']);
  value.x=3;
  store.save(value);
  assert.equal(read('.bak'),text);
  assert.deepEqual(JSON.parse(read()),{...previous,x:3,scale:100,hideTaskTitles:false,language:'zh-CN'});
  const saved=read();
  store.save(value);
  assert.equal(read('.bak'),text);
  assert.equal(read(),saved);
  assert.deepEqual(settingsStore(file).load(false).value,value);
});
test('never resets an existing login preference when upgrading, but enables it on a fresh install',t=>{
  const {store,write}=fixture(t);
  assert.equal(store.load(false).value.launchAtLogin,true);
  write('{"notify":true}');
  assert.equal(store.load(false).value.launchAtLogin,false);
  assert.equal(store.load(true).value.launchAtLogin,true);
  write('{"launchAtLogin":false}');
  assert.equal(store.load(true).value.launchAtLogin,false);
});
test('privacy and scale survive relaunch while unsupported values fall back to normal display',t=>{
  const {store,file,write,read}=fixture(t);
  write(JSON.stringify({...previous,hideTaskTitles:'false',scale:150}));
  const {value}=store.load();
  assert.equal(value.scale,100);
  assert.equal(value.hideTaskTitles,false);
  store.save({...value,scale:80,hideTaskTitles:true});
  const restored=settingsStore(file).load().value;
  assert.equal(restored.scale,80);
  assert.equal(restored.hideTaskTitles,true);
  assert.deepEqual(JSON.parse(read()).extension,previous.extension);
});
test('corrupt primary uses the last valid settings and keeps the original bytes',t=>{
  const {read,write,store}=fixture(t);
  write('broken');
  write(JSON.stringify(previous),'.bak');
  const {value,status}=store.load(true);
  assert.equal(status,'recovered');
  assert.equal(value.x,previous.x);
  assert.equal(read(),'broken');
  store.save({...value,notify:true});
  assert.equal(read('.invalid'),'broken');
  assert.deepEqual(JSON.parse(read('.bak')),previous);
  assert.deepEqual(JSON.parse(read()),{...previous,notify:true,scale:100,hideTaskTitles:false,language:'zh-CN'});
});
test('unreadable preferences and changes made after loading cannot be overwritten',t=>{
  const {store,read,write}=fixture(t);
  for(const raw of ['{','null','[{}]','true']){
    write(raw);
    assert.equal(store.load().status,'blocked');
    assert.throws(()=>store.save({x:1}));
    assert.equal(read(),raw);
  }
  write('{}');store.load();write('{"new":true}');
  assert.throws(()=>store.save({x:12}));
  assert.equal(read(),'{"new":true}');
});
test('failed atomic write preserves the previous file and removes only its own scratch file',t=>{
  const {file,dir,read,write}=fixture(t);
  write(JSON.stringify(previous));
  const store=settingsStore(file,{...fs,renameSync:(src,dst)=>{
    if(dst===file)throw new Error('test rename');
    fs.renameSync(src,dst);
  }});
  const {value}=store.load();
  assert.throws(()=>store.save({...value,x:234}),/test rename/);
  assert.deepEqual(JSON.parse(read()),previous);
  assert.equal(read('.bak'),read());
  assert.equal(fs.readdirSync(dir).filter(name=>name.endsWith('.tmp')).length,0);
});

test('manual language choice round-trips independently of login items, scale and extensions',t=>{
  const {file,read,write,store}=fixture(t);
  write(JSON.stringify({...previous,language:'unsupported',scale:80}));
  const {value}=store.load();
  assert.equal(value.language,'zh-CN');
  store.save({...value,language:'en'});
  assert.deepEqual(settingsStore(file).load().value,{...value,language:'en'});
  assert.deepEqual(JSON.parse(read()).extension,previous.extension);
  store.save(value);
  assert.deepEqual(settingsStore(file).load().value,value);
  assert.equal(JSON.parse(read('.bak')).language,'en');
});
