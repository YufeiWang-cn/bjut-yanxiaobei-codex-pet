'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('fs'),path=require('path'),vm=require('vm'),crypto=require('crypto');
const root=path.resolve(__dirname,'..');
const model=require('../lib/model.cjs');
const {actionError,bridgeError,updateError,diagnosticReport}=require('../lib/diagnostics.cjs');
const paths=require('../runtime/platform-paths.js');
test('settings preserve explicit false, discard unknown and invalid values',()=>{
  const p=model.preferences({quotaVisible:false,tasksVisible:true,x:-1.4,y:NaN,codexApp:'a\0b',extra:'unsafe'});
  assert.equal(p.quotaVisible,false);assert.equal(p.tasksVisible,true);assert.equal(p.x,-1);assert.equal(p.y,null);assert.equal(p.codexApp,'');assert.equal(p.extra,undefined);
  assert.equal(model.preferences().followCodex,true);assert.equal(model.preferences().launchAtLogin,true);
  assert.equal(model.preferences({followCodex:false,launchAtLogin:false}).followCodex,false);
  assert.equal(model.preferences({followCodex:false,launchAtLogin:false}).launchAtLogin,false);
  assert.equal(model.preferences().notify,false);
});
test('four panel visibility combinations have bounded explicit sizes',()=>{
  assert.deepEqual(model.sizeFor({quotaVisible:false,tasksVisible:false}),{width:132,height:182});
  assert.deepEqual(model.sizeFor({quotaVisible:true,tasksVisible:false}),{width:410,height:190});
  assert.deepEqual(model.sizeFor({quotaVisible:false,tasksVisible:true}),{width:410,height:256});
  assert.deepEqual(model.sizeFor({quotaVisible:true,tasksVisible:true}),{width:410,height:382});
});
test('scale covers the transformed shell without truncating the last pixel at any panel layout',()=>{
  for(const quotaVisible of [false,true])for(const tasksVisible of [false,true]){
    const base=model.sizeFor({quotaVisible,tasksVisible});
    for(const scale of [80,100,120]){
      const size=model.sizeFor({quotaVisible,tasksVisible,scale});
      for(const field of ['width','height']){
        assert.equal(size[field],Math.ceil(base[field]*scale/100));
      }
      const position=model.clampBounds({...size,x:992,y:710},{x:0,y:0,width:1024,height:768});
      assert.equal(position.x+size.width,1024);assert.equal(position.y+size.height,768);
    }
  }
});
test('all edges, negative-coordinate monitor and removed display clamp safely',()=>{
  for(const area of [{x:0,y:24,width:1440,height:840},{x:-1920,y:-800,width:1920,height:1080},{x:0,y:0,width:200,height:120}])
    for(const x of [-5000,-10,0,100,9999])for(const y of [-5000,0,500,9999]){
      const b=model.clampBounds({x,y,width:410,height:382},area);
      assert.ok(b.x>=area.x&&b.y>=area.y&&b.x+b.width<=area.x+area.width&&b.y+b.height<=area.y+area.height);
    }
});
test('vertical dragging never invents left or right animation',()=>{
  assert.equal(model.dragState(0,-30),null);assert.equal(model.dragState(0,30),null);assert.equal(model.dragState(5,30),null);
  assert.equal(model.dragState(-15,2),'running-left');assert.equal(model.dragState(15,2),'running-right');
});
test('UUID deep links reject arbitrary URLs, shell strings and malformed IDs',()=>{
  assert.equal(model.threadURI('00000000-0000-4000-8000-000000000001'),'codex://threads/00000000-0000-4000-8000-000000000001');
  for(const value of ['https://example.com','bad;open','../../foo','',null,{},'00000000-0000-4000-8000-000000000001?x=1'])assert.throws(()=>model.threadURI(value));
});
test('missing quota is unknown, distinct from exhausted and full quota',()=>{
  assert.equal(model.remaining(null),null);assert.equal(model.remaining({usedPercent:0}),100);
  assert.equal(model.remaining({usedPercent:100}),0);assert.equal(model.remaining({usedPercent:103}),0);assert.equal(model.remaining({usedPercent:-2}),100);
});
test('quota panel shows Pro labels, preserves other plans and hides labels in demo mode',()=>{
  const renderer=fs.readFileSync(path.join(root,'ui','renderer.js'),'utf8');
  const controls={},panel={petLocale:require('../ui/locale.js'),$:id=>controls[id]??={}};
  vm.runInNewContext(renderer.slice(renderer.indexOf('function t(source,values)'),renderer.indexOf('function renderTasks(')),panel);
  for(const [planType,planLabel,expected] of [['prolite','Pro 100','Pro 100'],['pro','Pro 200','Pro 200'],['promax','Pro 500','Pro 500'],['plus',null,'PLUS']]){
    const weeklyOnly=planLabel!==null;
    panel.lastPacket={quota:{planType,planLabel,proWeeklyOnly:weeklyOnly,fetchedAt:Date.now()/1000,secondary:{usedPercent:77}}};
    panel.quota();
    assert.equal(controls['quota-status'].textContent,expected+' · 刚刚更新');
    assert.equal(controls['pro-weekly-note'].hidden,!weeklyOnly);
    assert.equal(controls['five-meter'].hidden,weeklyOnly);
    assert.equal(controls['five-value'].textContent,'-- 剩余');
    assert.equal(controls['week-value'].textContent,'23% 剩余');
    panel.lastPacket.preferences={language:'en'};
    panel.quota();
    assert.equal(controls['quota-status'].textContent,expected+' · Just updated');
    assert.equal(controls['week-value'].textContent,'23% left');
    panel.lastPacket.preferences.language='zh-CN';
    panel.lastPacket.quota.primary={usedPercent:100};
    panel.quota();
    assert.equal(controls['pro-weekly-note'].hidden,true);
    assert.equal(controls['five-meter'].hidden,false);
    assert.equal(controls['five-value'].textContent,'0% 剩余');
    panel.lastPacket.demo=true;
    panel.quota();
    assert.equal(controls['quota-status'].textContent,'演示 · 刚刚更新');
  }
});
test('menu bar displays each supplied quota period, including weekly-only plans',()=>{
  assert.equal(model.quotaTooltip(null),'');
  assert.equal(model.quotaTooltip({proWeeklyOnly:true,primary:null,secondary:{usedPercent:100}}),' · 无 5H 限制 · 7D 剩余 0%');
  assert.equal(model.quotaTooltip({primary:null,secondary:{usedPercent:77}}),' · 7D 剩余 23%');
  assert.equal(model.quotaTooltip({primary:{usedPercent:100},secondary:{usedPercent:0}}),' · 5H 剩余 0% · 7D 剩余 100%');
});
test('heartbeat expiry and bridge exit clear thinking without inventing completion',()=>{
  const now=100000,pet={fetchedAt:99,petState:'running',label:'思考中',counts:{running:1},tasks:[{}]};
  assert.equal(model.safeSnapshot(pet,now,true).petState,'running');
  for(const [stamp,alive] of [[now+16000,true],[now,false],[0,true]]){
    const p=model.safeSnapshot(pet,stamp,alive);assert.equal(p.label,'状态离线');assert.equal(p.counts,null);assert.deepEqual(p.tasks,[]);assert.equal(p.petState,'idle');
  }
});
test('restored fresh snapshots resume all supported task states',()=>{
  for(const name of ['idle','running','waiting','failed','review'])assert.equal(model.safeSnapshot({fetchedAt:100,petState:name},100000,true).petState,name);
  assert.equal(model.safeSnapshot({fetchedAt:100,petState:'../../bad'},100000,true).petState,'idle');
});
test('diagnostics only use fixed labels, verified version numbers and fresh source availability',()=>{
  const secret='/Users/private/secret@example.com';
  const input={version:'1.2.3',node:'22.19.0',packaged:true,writable:true,alive:true,appFound:true,running:true,
    pet:{fetchedAt:99,bridgeConnected:true,sources:{session:true,desktopLog:true,other:secret},tasks:[{id:secret,title:secret}]},
    quota:{fetchedAt:98,planLabel:secret,secondary:{usedPercent:22}},error:{message:secret},update:'update'};
  const report=diagnosticReport(input,100000);
  const installed=diagnosticReport({...input,installed:true,login:'approval',follow:false},100000);
  assert.match(installed,/已登记安装版/);
  assert.match(installed,/跟随显示　关闭.*登录启动　等待授权/);
  assert.match(installed,/最近心跳　1 秒前.*额度刷新　2 秒前/);
  assert.doesNotMatch(diagnosticReport({...input,login:secret,follow:secret,installed:true},100000),/secret|22%/);
  assert.match(report,/1\.2\.3/);assert.match(report,/数据服务、会话记录、桌面日志/);assert.match(report,/近期已收到/);
  assert.match(report,/有新版本/);assert.match(report,/校验 DMG/);
  assert.match(diagnosticReport({...input,version:'0.3.0-beta.4',update:'partial'},100000),/0\.3\.0-beta\.4.*\n[^]*发布列表不完整/);
  assert.doesNotMatch(report,/secret|22%/);
  const stale=diagnosticReport({...input,version:'1.2.3\n'+secret,node:secret,update:secret},119000);
  assert.doesNotMatch(stale,/secret|已连接|近期已收到|桌面日志/);
  assert.match(stale,/上次数据/);
  for(const scope of ['quota','bridge','activity','threads',secret]){
    for(const text of ['ENOENT','401','429','EACCES','timeout','网络异常','']){
      const error=new Error(text+' '+secret);
      for(const message of [bridgeError(scope,error.message),actionError(error),updateError(error)]){
        assert.doesNotMatch(message,/secret/);assert.match(message,/[\u4e00-\u9fff]/);
      }
    }
  }
  assert.match(bridgeError('bridge','ENOENT'),/CLI/);
  assert.match(bridgeError('quota','401'),/登录/);
  assert.match(updateError(new Error('GitHub 返回 HTTP 429')),/稍后/);
});

// Load the production main-process handlers with all OS and network edges stubbed.
function fixtureMain({showMessageBox,checkRelease,argv=[],net}={}){
  const packets=[],tips=[],copies=[],commands=[],opened=[],writes=[],timers=new Set();
  const notifications=[],visibility=[];
  const electron={
    net,Notification:class {
      static isSupported(){return true;}
      constructor(options){this.options=options;}
      show(){notifications.push(this.options);}
    },
    app:{setPath(){},requestSingleInstanceLock:()=>false,quit(){}},protocol:{registerSchemesAsPrivileged(){}},
    dialog:{showMessageBox},clipboard:{writeText:text=>copies.push(text)},shell:{openExternal:url=>opened.push(url)},
  };
  const files=new Map();
  const fileSystem={constants:{W_OK:2},accessSync(){},existsSync:()=>true,mkdirSync(){},
    writeFileSync(file,text){files.set(file,text);writes.push(text);},
    readFileSync(file){return files.get(file);},
    lstatSync(file){
      if(files.has(file))return {isFile:()=>true,size:files.get(file).length};
      throw Object.assign(new Error('missing'),{code:'ENOENT'});
    },
    openSync:file=>file,closeSync(){},fsyncSync(){},
    renameSync(from,to){files.set(to,files.get(from));files.delete(from);}
  };
  const context=vm.createContext({__dirname:root,process:{argv,env:{},versions:{node:'22.19.0'}},
    require:name=>{
      if(name==='electron')return electron;
      if(name==='fs')return fileSystem;
      if(name==='os')return {homedir:()=>'/Users/private'};
      if(name==='child_process')return {};
      if(name==='./lib/releases.cjs')return {checkRelease,assetName:require('../lib/releases.cjs').assetName,RELEASES:'release-page',electronFetcher:()=>()=>{}};
      return name.startsWith('./')?require(path.join(root,name)):require(name);
    },setTimeout:fn=>{timers.add(fn);return fn;},clearTimeout:fn=>timers.delete(fn),
    mockWindow:{hide:()=>visibility.push(false),showInactive:()=>visibility.push(true),isDestroyed:()=>false,webContents:{send:(_channel,value)=>packets.push(value)}},
    mockTray:{setToolTip:value=>tips.push(value)},mockBridge:{postMessage:value=>commands.push(value)}});
  vm.runInContext(fs.readFileSync(path.join(root,'main.cjs'),'utf8'),context);
  vm.runInContext('win=mockWindow;tray=mockTray;bridge=mockBridge;',context);
  return {context,packets,tips,copies,commands,opened,writes,timers,notifications,visibility};
}
test('unchanged bridge heartbeats skip IPC while deletion clears the completion toast and invalidates old links',async()=>{
  const {context,packets,tips,opened,writes}=fixtureMain();
  const task={id:'00000000-0000-4000-8000-000000000001',title:'任务一',label:'执行中',state:'active'};
  const pet={type:'pet-state',fetchedAt:Date.now()/1000,petState:'running',label:'思考中',tasks:[task],counts:{total:1,running:1}};
  context.receive(pet);
  for(let i=0;i<100;i++)context.receive({...pet,tasks:[{...task,updatedAt:i}],fetchedAt:Date.now()/1000});
  assert.equal(packets.length,1);assert.equal(tips.length,1);
  context.save();context.save();assert.equal(writes.length,1);
  const ready={...task,state:'ready',label:'已完成'};
  context.receive({...pet,tasks:[ready]});assert.match(packets.at(-1).toast.text,/任务一/);
  const other={...ready,id:'00000000-0000-4000-8000-000000000002'};
  context.receive({...pet,tasks:[other]});
  assert.equal(packets.at(-1).toast,null);assert.equal(packets.at(-1).pet.tasks[0].id,other.id);
  await assert.rejects(context.openTask(task.id),/不在/);
  await context.openTask(other.id);assert.deepEqual(opened,[model.threadURI(other.id)]);
  context.receive({...pet,tasks:[],counts:{total:0,running:0},label:'空闲中',petState:'idle'});
  assert.equal(packets.at(-1).pet.tasks.length,0);assert.equal(packets.at(-1).pet.counts.total,0);
  await assert.rejects(context.openTask(other.id),/不在/);
  context.receive({type:'error',scope:'threads',message:'private'});
  const idle={...packets.at(-1).pet,bridgeConnected:true};
  context.receive({...idle,threadsError:true});assert.match(context.packet().error.message,/任务同步/);
  context.receive({...idle,threadsError:null});assert.equal(context.packet().error,null);
  context.receive({...pet,fetchedAt:pet.fetchedAt-17});assert.equal(packets.at(-1).pet.label,'状态离线');
  await assert.rejects(context.openTask(task.id),/不在/);
});
test('diagnostics recheck locally, copy only on explicit request and leave the clipboard alone on close',async()=>{
  const dialogs=[];
  const {context,copies,commands,writes}=fixtureMain({showMessageBox:async options=>{
    dialogs.push(options);assert.equal(options.cancelId,2);
    if(dialogs.length===1){
      context.receive({type:'pet-state',bridgeConnected:true,fetchedAt:Date.now()/1000,tasks:[],counts:{total:0}});
      return {response:1};
    }
    return {response:dialogs.length===2?0:2};
  }});
  await Promise.all([context.showDiagnostics(),context.showDiagnostics()]);
  assert.equal(dialogs.length,2);assert.equal(copies.length,1);assert.match(copies[0],/已连接/);
  assert.match(dialogs[0].detail,/未收到心跳/);assert.ok(dialogs[1].detail.startsWith(copies[0]));
  await context.showDiagnostics();assert.equal(copies.length,1);assert.equal(dialogs.length,3);
  assert.equal(commands.length+writes.length,0);
});
test('slow thread lists leave quota status, pending refresh and unresolved errors intact',()=>{
  const {context,timers}=fixtureMain();
  const quota={type:'snapshot',secondary:{usedPercent:11},fetchedAt:Date.now()/1000};
  const slow={type:'error',scope:'threads',message:'Codex 会话列表超时，正在重试'};
  const heartbeat={type:'pet-state',fetchedAt:Date.now()/1000,tasks:[],bridgeConnected:true};
  context.receive(slow);
  context.receive(quota);
  assert.equal(context.packet().error,null);
  context.command('refresh');
  context.receive(slow);
  context.receive({...heartbeat,threadsError:true});
  assert.equal(context.packet().error,null);
  assert.equal(context.packet().quota,quota);
  assert.equal(timers.size,1);
  assert.match(diagnosticReport({alive:true,pet:context.packet().pet,quota}),/会话列表暂不可用[\s\S]*近期已收到/);
  assert.equal(model.samePetView(heartbeat,{...heartbeat,threadsError:true}),false);
  context.receive({type:'error',scope:'quota',message:'Codex 额度查询超时，正在重试 PRIVATE'});
  assert.match(context.packet().error.message,/额度查询超时/);
  assert.doesNotMatch(context.packet().error.message,/网络|代理|PRIVATE/);
  context.receive({type:'error',scope:'quota',message:'ECONNRESET PRIVATE'});
  context.receive(slow);
  context.receive({type:'error',scope:'bridge',message:'Codex 会话列表持续超时，正在自动重连'});
  context.receive({...heartbeat,threadsError:null});
  assert.match(context.packet().error.message,/网络/);
  assert.doesNotMatch(context.packet().error.message,/PRIVATE/);
  for(const scope of ['activity','bridge']){
    context.receive({type:'error',scope,message:'PRIVATE'});
    context.receive(slow);
    context.receive({...heartbeat,threadsError:null});
    assert.match(context.packet().error.message,/网络/);
  }
  context.receive({...quota});
  assert.equal(context.packet().error,null);
});
test('error codes override translated messages without displacing quota or ending a pending refresh',()=>{
  const {context,timers}=fixtureMain();
  const quota={type:'snapshot',secondary:{usedPercent:11},fetchedAt:Date.now()/1000};
  const heartbeat={type:'pet-state',fetchedAt:Date.now()/1000,tasks:[],bridgeConnected:true};
  const reconnect={type:'error',scope:'bridge',code:'THREAD_LIST_TIMEOUT',retryable:true,message:'network PRIVATE'};
  context.receive(quota);
  context.command('refresh');
  for(const payload of [reconnect,{type:'error',scope:'threads',code:'THREAD_LIST_FAILED'}]){
    context.receive(heartbeat);
    context.receive(payload);
    const packet=context.packet();
    assert.equal(packet.pet.threadsError,true);
    assert.equal(packet.error,null);
    assert.equal(packet.quota,quota);
    assert.equal(timers.size,1);
  }
  context.receive({type:'error',scope:'quota',code:'QUOTA_TIMEOUT',message:'connection timeout PRIVATE'});
  assert.equal(context.packet().error.message,'额度查询超时，请稍后刷新');
  assert.equal(timers.size,0);
  context.receive(reconnect);
  assert.equal(context.packet().error.scope,'quota');
  context.receive({type:'error',scope:'bridge',code:'BRIDGE_INIT_TIMEOUT',message:'会话列表持续超时 EACCES PRIVATE'});
  assert.equal(context.packet().error.message,'Codex 数据服务未连接，正在自动重连');
  context.receive(heartbeat);
  assert.equal(context.packet().error.scope,'quota');
  context.receive(quota);
  assert.equal(context.packet().error,null);
});
test('manual refresh coalesces fast clicks, times out and keeps old data until recovery',()=>{
  const {context,commands,timers}=fixtureMain();
  vm.runInContext('let tick=11000;Date.now=()=>tick;',context);
  const snapshot={type:'snapshot',secondary:{usedPercent:11}};
  context.receive(snapshot);
  context.command('refresh');context.command('refresh');
  assert.deepEqual(commands,['refresh']);assert.equal(timers.size,1);
  [...timers][0]();assert.match(context.packet().error.message,/超时/);
  assert.doesNotMatch(context.packet().error.message,/网络|代理/);
  vm.runInContext('tick+=12000',context);
  assert.equal(context.packet().quota,snapshot);
  context.command('refresh');context.receive({type:'error',scope:'quota',message:'401 private'});
  assert.match(context.packet().toast.text,/登录/);assert.doesNotMatch(context.packet().error.message,/private/);
  vm.runInContext('tick+=1000',context);
  context.command('refresh');context.receive({...snapshot});
  assert.equal(context.packet().error,null);assert.equal(context.packet().toast.text,'额度已更新');
  context.command('refresh');assert.equal(commands.length,3);
  assert.equal(vm.runInContext('refreshTimer',context),null);
});
test('demo layout and calls do not overwrite saved preferences or contact the bridge',()=>{
  for(const flag of ['--demo','--smoke-test']){
    const {context,commands,writes}=fixtureMain({argv:[flag]});
    context.demoState();context.save();context.command('refresh');context.command('clear-ready');context.save();
    assert.equal(context.packet().pet.tasks.length,0);assert.equal(writes.length+commands.length,0);
  }
});
test('automatic and manual update checks share one request and keep the macOS source workflow',async()=>{
  const dialogs=[];let requests=0;
  const {context,opened}=fixtureMain({showMessageBox:async(_win,options)=>{dialogs.push(options);return {response:0};},
    checkRelease:async()=>{requests++;return {status:'update',latest:'1.2.3',summary:'测试更新',link:'release-page'};}});
  await Promise.all([context.checkUpdates(false),context.checkUpdates(true)]);
  assert.equal(requests,1);assert.equal(dialogs.length,1);assert.match(dialogs[0].detail,/bjut-yanxiaobei-macos\.zip/);
  assert.match(dialogs[0].detail,/重新构建/);assert.deepEqual(opened,['release-page']);
});
test('a successful manual check cancels a stale scheduled retry, failures keep raw data out of dialogs',async()=>{
  const dialogs=[];let requests=0;
  const {context,timers}=fixtureMain({showMessageBox:async(_win,options)=>{dialogs.push(options);return {response:1};},
    checkRelease:async()=>{if(++requests<=2)throw new Error('timeout private');return {status:'current',latest:'1.2.3'};}});
  await context.checkUpdates(false);assert.equal(timers.size,1);assert.equal(dialogs.length,0);
  const stale=[...timers][0];
  await context.checkUpdates(true);
  assert.match(dialogs[0].message,/超时/);assert.doesNotMatch(dialogs[0].message,/private/);
  await context.checkUpdates(true);
  assert.equal(timers.size,0);stale();assert.equal(requests,3);
});
test('re-enabling follow while Codex is absent hides immediately without losing the quit transition',async()=>{
  const {context,visibility}=fixtureMain();
  vm.runInContext(`rebuildMenus=()=>{};codexApp=()=>'/Applications/Codex.app';execute=async()=>'';
    globalThis.quitCount=0;app.quit=()=>quitCount++;`,context);
  await context.checkCodex();
  context.toggleFollowCodex();
  context.toggleFollowCodex();
  assert.deepEqual(visibility,[false,true,false]);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(context.quitCount,0);
  vm.runInContext("execute=async()=>'/Applications/Codex.app/Contents/MacOS/Codex'",context);
  await context.checkCodex();
  assert.deepEqual(visibility,[false,true,false,true]);
  context.toggleFollowCodex();
  vm.runInContext("execute=async()=>''",context);
  await context.checkCodex();
  assert.equal(context.quitCount,1);
});
test('hidden titles stay out of task IPC, visible completion toast and system notifications without disabling navigation',async()=>{
  const {context,notifications,packets,opened}=fixtureMain();
  vm.runInContext('prefs.notify=true;rebuildMenus=()=>{};',context);
  const task={id:'00000000-0000-4000-8000-000000000001',title:'private-title',state:'active'};
  const current={type:'pet-state',fetchedAt:Date.now()/1000,petState:'running',tasks:[task],counts:{total:1}};
  const ready={...current,tasks:[{...task,state:'ready'}]};
  context.receive(current);context.receive(ready);
  assert.equal(notifications[0].body,task.title);
  assert.match(packets.at(-1).toast.text,/private-title/);
  packets.length=0;context.toggleTaskTitles();
  assert.equal(context.packet().toast,null);
  context.receive(current);context.receive(ready);
  assert.equal(context.packet().pet.tasks[0].title,'任务 1');
  assert.doesNotMatch(JSON.stringify(packets),/private-title/);
  assert.equal(notifications.length,2);
  assert.doesNotMatch(JSON.stringify(notifications[1]),/private-title/);
  await context.openTask(task.id);
  assert.deepEqual(opened,[model.threadURI(task.id)]);
  context.toggleTaskTitles();
  assert.equal(context.packet().pet.tasks[0].title,task.title);
});
test('wake coalesces duplicate events with both earlier and later manual refreshes, restarting only a stalled bridge',()=>{
  const {context,timers,commands}=fixtureMain();
  vm.runInContext('let tick=Date.now();Date.now=()=>tick;',context);
  vm.runInContext('checkCodex=()=>{};globalThis.restarts=0;restartBridge=()=>restarts++;',context);
  const fire=()=>{const fn=[...timers][0];timers.delete(fn);fn();};
  context.resumeRefresh();context.resumeRefresh();
  assert.equal(timers.size,1);
  context.command('refresh');context.receive({type:'snapshot'});fire();
  assert.deepEqual(commands,['refresh']);
  vm.runInContext('tick+=1000',context);
  context.suspendRefresh();context.resumeRefresh();fire();
  assert.equal(context.packet().toast,null);
  context.command('refresh');context.receive({type:'snapshot'});
  assert.equal(context.packet().toast.text,'额度已更新');
  assert.deepEqual(commands,['refresh','refresh']);
  vm.runInContext('tick+=1000',context);
  context.suspendRefresh();context.resumeRefresh();fire();fire();
  assert.equal(context.restarts,1);
  context.receive({type:'pet-state',tasks:[],fetchedAt:Date.now()/1000});
  context.suspendRefresh();context.resumeRefresh();fire();fire();
  assert.equal(context.restarts,1);
  assert.equal(timers.size,0);
  context.suspendRefresh();context.resumeRefresh();context.receive({type:'snapshot'});fire();
  assert.equal(commands.length,4);
  assert.equal(timers.size,0);
});
test('network recovery coalesces missed checks, retries temporary failures once and never retries a rate limit',async()=>{
  for(const limited of [false,true]){
    let online=false,calls=0;
    const {context,timers}=fixtureMain({net:{isOnline:()=>online},checkRelease:async()=>{
      calls++;
      return {status:'partial',retryable:!limited,limited};
    }});
    await context.checkUpdates(false);
    await context.retryUpdateAfterRecovery();
    assert.equal(calls,0);
    online=true;
    await Promise.all([context.retryUpdateAfterRecovery(),context.retryUpdateAfterRecovery()]);
    assert.equal(calls,1);
    assert.equal(timers.size,limited?0:1);
    await context.retryUpdateAfterRecovery();
    await context.retryUpdateAfterRecovery();
    assert.equal(calls,limited?1:2);
    assert.equal(timers.size,0);
  }
});
test('a manual check during an offline startup preserves a missed check only for transient failures',async()=>{
  for(const first of ['failure','partial','limited','current']){
    let online=false,calls=0;
    const {context,timers}=fixtureMain({net:{isOnline:()=>online},showMessageBox:async()=>({response:1}),
      checkRelease:async()=>{
        calls++;
        if(!online){
          if(first==='failure')throw Object.assign(new Error('offline'),{retryable:true});
          if(first!=='current')return {status:'partial',summary:'不完整',retryable:first==='partial',limited:first==='limited'};
        }
        return {status:'current',latest:'0.3.2'};
      }});
    await context.checkUpdates(false);
    await context.checkUpdates(true);
    assert.equal(calls,1);
    const retry=first==='failure'||first==='partial';
    assert.equal(timers.size,retry?1:0);
    await context.retryUpdateAfterRecovery();
    assert.equal(calls,1);
    online=true;
    await context.retryUpdateAfterRecovery();
    await context.retryUpdateAfterRecovery();
    assert.equal(calls,retry?2:1);
    assert.equal(timers.size,0);
  }
});
test('renderer removes deleted rows even when folded and skips writes to unchanged or hidden quota controls',()=>{
  const renderer=fs.readFileSync(path.join(root,'ui','renderer.js'),'utf8');
  let writes=0;
  const controls={},element=()=>({children:[],dataset:{},style:{},classList:{toggle(){}},addEventListener(){},
    replaceChildren(){this.children=[];},append(...children){this.children.push(...children);}});
  const panel={petLocale:require('../ui/locale.js'),$:id=>controls[id]??=new Proxy(element(),{set(target,key,value){writes++;target[key]=value;return true;}}),
    document:{createElement:element},taskKey:'',foldedScroll:0,lastPacket:null,dragging:false,animate(){},colors:{}};
  vm.runInNewContext(renderer.slice(renderer.indexOf('function t(source,values)'),renderer.indexOf('for(const [id,action]')),panel);
  const task={id:'test',title:'任务一',state:'active',label:'执行中'};
  const update=(tasks,tasksVisible=true,quotaVisible=true)=>panel.update({preferences:{quotaVisible,tasksVisible},
    pet:{petState:'running',tasks,counts:{total:tasks.length}},quota:{fetchedAt:Date.now()/1000,primary:{usedPercent:50}}});
  update([task]);assert.equal(controls['task-list'].children.length,1);
  controls['task-list'].scrollTop=34;update([task],false);update([task]);
  assert.equal(controls['task-list'].scrollTop,34);
  writes=0;panel.quota();assert.equal(writes,0);
  update([]);assert.equal(controls['task-list'].children.length,0);assert.equal(controls['task-count'].textContent,'0 项');
  update([task]);update([task],false,false);assert.equal(controls['task-list'].children.length,0);
  writes=0;panel.quota();assert.equal(writes,0);
  update([],false,false);update([]);assert.equal(controls.empty.hidden,false);assert.equal(controls.total.textContent,'0');
  assert.equal(controls['task-list'].scrollTop,0);
  const normal=controls['quota-status'].textContent;
  panel.update({...panel.lastPacket,pet:{...panel.lastPacket.pet,threadsError:true}});
  assert.match(controls['task-count'].title,/会话列表/);
  assert.equal(controls.empty.textContent,controls['task-count'].title);
  assert.equal(controls['quota-status'].textContent,normal);
  update([]);
  assert.equal(controls['task-count'].title,'');
  assert.equal(controls.empty.textContent,'暂时没有活动任务');
});
test('macOS data paths and explicit overrides; Windows default unchanged',()=>{
  assert.equal(paths.dataDirectory('darwin',{},'/Users/test'),path.join('/Users/test','Library','Application Support','BJUT-YanXiaoBei'));
  assert.equal(paths.dataDirectory('darwin',{YANXIAOBEI_DATA_DIR:'chosen'},'/Users/test'),'chosen');
  assert.equal(paths.dataDirectory('win32',{LOCALAPPDATA:'local'},'home'),path.join('local','BJUT-YanXiaoBei'));
  assert.equal(paths.macCodexCandidates({CODEX_EXE:'chosen',CODEX_APP_PATH:'/Custom/Codex.app'},'/Users/test')[0],'chosen');
  assert.ok(paths.macCodexCandidates({CODEX_APP_PATH:'/Custom/Codex.app'},'/Users/test').includes(path.join('/Custom/Codex.app','Contents','Resources','codex')));
});
test('Mac log fallback and override include flat and dated paths',()=>{
  const list=paths.desktopLogDirectories('darwin',{CODEX_LOG_DIR:'logs'},'/Users/test',new Date(2026,8,3).getTime());
  assert.deepEqual(list,['logs',path.join('logs','2026','09','03'),path.join('logs','2026','09','02')]);
  assert.ok(paths.desktopLogDirectories('darwin',{},'/Users/test').some(p=>p.includes(path.join('Library','Logs','Codex'))));
  const windows=paths.desktopLogDirectories('win32',{LOCALAPPDATA:'C:/Local',APPDATA:'C:/Roaming'},'C:/Users/test');
  assert.ok(windows.some(p=>p.includes(path.join('OpenAI','Codex','Logs'))));
  assert.ok(windows.some(p=>p.includes(path.join('Roaming','Codex','Logs'))));
});
test('all 63 bundled resources match their checksums and shared source',()=>{
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'assets/manifest.json')));
  assert.equal(Object.keys(manifest).length,63);
  for(const [name,hash] of Object.entries(manifest))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex'),hash,name);
  for(const name of ['quota-bridge.js','activity-state.js','platform-paths.js']){
    const canonical=path.join(root,'../windows-companion',name);
    if(fs.existsSync(canonical))assert.ok(fs.readFileSync(canonical).equals(fs.readFileSync(path.join(root,'runtime',name))),name);
  }
  const timing=JSON.parse(fs.readFileSync(path.join(root,'assets/animation-timing.json')));
  assert.equal(timing.companion.failed.reduce((a,b)=>a+b,0),3600);
});
test('utility-process payload transport; App Server roots are accepted, no subagents',()=>{
  const runtime=path.join(root,'runtime'),out=[];
  const context=vm.createContext({__dirname:runtime,Buffer,Date,require:name=>name==='fs'?{mkdirSync(){},writeFileSync(){}}:require(name),
    process:{platform:'darwin',env:{},parentPort:{postMessage:data=>out.push(data)}}});
  vm.runInContext(fs.readFileSync(path.join(runtime,'quota-bridge.js'),'utf8'),context);
  vm.runInContext(`rememberThreads({data:[{id:'recent',source:'vscode',updatedAt:Date.now()/1000},{id:'old',source:'vscode',updatedAt:1},{id:'unknown',updatedAt:Date.now()/1000},{id:'agent',updatedAt:Date.now()/1000,source:{subAgent:{}}}]});persist({type:'snapshot',primary:null});`,context);
  assert.equal(out[0].type,'snapshot');assert.equal(vm.runInContext('observedThreads.has("recent")',context),true);
  assert.equal(vm.runInContext('observedThreads.has("unknown")',context),true);
  assert.equal(vm.runInContext('observedThreads.has("old")||observedThreads.has("agent")',context),false);
  const {context:main,packets}=fixtureMain();
  const active={id:'00000000-0000-4000-8000-000000000001',name:'删除测试',source:'vscode',status:'active',updatedAt:Date.now()/1000};
  context.rememberThreads({data:[active]});context.emitPetState();
  main.receive(out.at(-1));assert.equal(packets.at(-1).pet.counts.running,1);
  context.handleMessage({method:'thread/deleted',params:{threadId:active.id}});
  main.receive(out.at(-1));assert.equal(packets.at(-1).pet.counts.total,0);
  context.rememberThreads({data:[active]});context.emitPetState();
  main.receive(out.at(-1));assert.equal(packets.at(-1).pet.tasks.length,0);
});

test('live language changes keep state, notification deadlines, hidden titles and the same bridge',()=>{
  const {context,packets,writes,tips,commands,notifications}=fixtureMain();
  vm.runInContext('prefs.notify=true;prefs.tasksVisible=true;prefs.scale=120;prefs.x=-119;rebuildMenus=()=>{};',context);
  const title='任务 {n} · '+'Research summary '.repeat(5);
  const task={id:'00000000-0000-4000-8000-000000000001',title,state:'active'};
  const current={type:'pet-state',fetchedAt:Date.now()/1000,petState:'running',label:'思考中',tasks:[task],counts:{total:1}};
  const ready={...current,tasks:[{...task,state:'ready'}]};
  context.receive(current);context.receive(ready);
  const deadline=context.packet().toast.until;
  context.setLanguage('en');
  const packet=packets.at(-1);
  assert.equal(packet.preferences.language,'en');
  assert.equal(packet.preferences.scale,120);
  assert.equal(packet.preferences.tasksVisible,true);
  assert.equal(packet.pet.tasks[0].title,title);
  assert.equal(packet.toast.text,'Done · '+title);
  assert.equal(packet.toast.until,deadline);
  assert.equal(notifications.length,1);
  assert.match(tips.at(-1),/YanXiaoBei/);
  assert.equal(JSON.parse(writes.at(-1)).language,'en');
  assert.equal(JSON.parse(writes.at(-1)).x,-119);
  const priorPackets=packets.length;
  context.setLanguage('en');context.setLanguage('invalid');
  assert.equal(packets.length,priorPackets);
  context.toggleTaskTitles();
  context.receive(current);context.receive(ready);
  assert.equal(context.packet().pet.tasks[0].title,'Task 1');
  assert.equal(notifications.at(-1).title,'YanXiaoBei · Task complete');
  assert.doesNotMatch(JSON.stringify(notifications.at(-1)),/任务|Research/);
  context.setLanguage('zh-CN');
  assert.equal(context.packet().pet.tasks[0].title,'任务 1');
  assert.equal(context.packet().toast.text,'任务已完成');
  context.setLanguage('en');
  vm.runInContext("state.error={scope:'quota',message:'未获取额度，请检查 Codex 登录后刷新'};broadcast();",context);
  assert.doesNotMatch(packets.at(-1).error.message,/\p{Script=Han}/u);
  const count=packets.length;
  context.broadcast();
  assert.equal(packets.length,count);
  assert.equal(commands.length,0);
  assert.ok(vm.runInContext('bridge===mockBridge',context));
});
test('Linux update opens only the verified tag and explains the matching archive in English',async()=>{
  const dialogs=[],requested=[];
  const link='https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v0.4.0';
  const {context,opened}=fixtureMain({
    showMessageBox:async(_owner,options)=>{dialogs.push(options);return {response:0};},
    checkRelease:async(_local,_fetcher,arch,options)=>{
      requested.push([arch,options.platform,options.language]);
      return {status:'update',latest:'0.4.0',link,summary:'Fix screen layout'};
    }
  });
  vm.runInContext("prefs.language='en';process.platform='linux';process.arch='arm64';",context);
  await context.checkUpdates(true);
  assert.deepEqual(requested,[['arm64','linux','en']]);
  assert.deepEqual(opened,[link]);
  assert.match(dialogs[0].detail,/bjut-yanxiaobei-linux-0\.4\.0-arm64\.tar\.gz.*install\.sh/);
  assert.doesNotMatch(JSON.stringify(dialogs),/\p{Script=Han}|DMG/u);
});
test('English diagnostics distinguish Linux CLI and app availability from macOS updates',()=>{
  const {diagnosticReport}=require('../lib/diagnostics.cjs');
  const options={language:'en',version:'0.3.3',node:'22.16.0',installed:true,follow:false,login:false,
    appFound:false,cliFound:true,error:{message:'do-not-copy'},update:'limited'};
  const linux=diagnosticReport({...options,platform:'linux'});
  assert.match(linux,/Codex CLI\s+Found/);
  assert.match(linux,/install\.sh/);
  assert.doesNotMatch(linux,/macOS|DMG|do-not-copy|\p{Script=Han}/u);
  const mac=diagnosticReport(options);
  assert.match(mac,/macOS/);
  assert.match(mac,/DMG/);
  assert.doesNotMatch(mac,/Linux|install\.sh|\p{Script=Han}/u);
});

test('CLI watcher excludes its own helper tree and accepts absolute macOS names with spaces',()=>{
  const {macCliRunning}=require('../lib/host-process.cjs');
  const {isRunning}=require('../lib/linux.cjs');
  const self=' 41 1 /Applications/BJUT YanXiaoBei.app/Contents/MacOS/YanXiaoBei\n'+
    ' 42 41 helper\n 43 42 /opt/bin/node\n 44 43 /opt/Codex CLI/bin/codex\n 45 45 codex\n';
  assert.equal(macCliRunning(self,41),false);
  assert.equal(macCliRunning(self+' 51 24 /Users/Example/.local/bin/codex\n',41),true);
  assert.equal(macCliRunning(self+' 51 24 /Users/Example/.local/bin/codex-helper\n',41),false);
  assert.equal(macCliRunning(self+' 51 24 /opt/My Tools/custom-cli\n',41,'/opt/My Tools/custom-cli'),true);
  assert.equal(isRunning('41 1 yanxiaobei\n42 41 node\n43 42 codex',41),false);
  assert.equal(isRunning('41 1 yanxiaobei\n42 23 codex',41),true);
});
test('macOS CLI-only mode follows a standalone process without quitting or opening missing desktop links',async()=>{
  const {context,visibility,opened}=fixtureMain();
  vm.runInContext(`
    rebuildMenus=()=>{};prefs.language='en';
    process.getuid=()=>501;process.pid=41;
    fs.existsSync=file=>file==='/usr/local/bin/codex';
    fs.statSync=()=>({isFile:()=>true});
    globalThis.quitCount=0;app.quit=()=>quitCount++;
    globalThis.listing='41 1 yanxiaobei\\n42 41 node\\n43 42 /usr/local/bin/codex';
    globalThis.calls=[];
    execute=async(file,args)=>{calls.push([file,...args]);return listing;};
  `,context);
  assert.equal(context.codexApp(),null);
  assert.equal(context.macCli(),'/usr/local/bin/codex');
  await context.checkCodex();
  assert.match(context.packet().toast.text,/terminal/);
  assert.deepEqual([...context.calls[0]],['/bin/ps','-xww','-U','501','-o','pid=,ppid=,comm=']);
  assert.deepEqual(visibility,[]);
  context.listing+='\n45 11 /opt/Home Brew/bin/codex';
  await context.checkCodex();
  await context.checkCodex();
  assert.deepEqual(visibility,[true]);
  const task={id:'00000000-0000-4000-8000-000000000001',title:'Review',state:'active'};
  context.receive({type:'pet-state',fetchedAt:Date.now()/1000,petState:'running',tasks:[task],counts:{total:1}});
  await assert.rejects(context.openTask(task.id),/桌面端/);
  await assert.rejects(context.openCodex(),/终端/);
  assert.deepEqual(opened,[]);
  context.listing='';
  await context.checkCodex();
  assert.deepEqual(visibility,[true,false]);
  assert.equal(context.quitCount,0);
  vm.runInContext("fs.existsSync=file=>file==='/Applications/ChatGPT.app';",context);
  assert.equal(context.codexApp(),'/Applications/ChatGPT.app');
  context.listing='/Applications/ChatGPT.app/Contents/MacOS/ChatGPT';
  await context.checkCodex();
  await context.openTask(task.id);
  assert.deepEqual(opened,[model.threadURI(task.id)]);
  assert.deepEqual(visibility,[true,false,true]);
  context.listing='';
  await context.checkCodex();
  assert.equal(context.quitCount,1);
});
test('macOS CLI-only login waits quietly but recovers if the executable is removed',async()=>{
  const {context,visibility}=fixtureMain();
  vm.runInContext(`
    prefs.language='en';openedAtLogin=true;
    process.getuid=()=>501;process.pid=41;
    prefs.codexExecutable='/opt/My Tools/my-tool';
    fs.existsSync=file=>file===prefs.codexExecutable;
    fs.statSync=()=>({isFile:()=>true});
    execute=async()=>'';
  `,context);
  await context.checkCodex();
  assert.deepEqual(visibility,[false]);
  vm.runInContext("fs.existsSync=()=>false;",context);
  await context.checkCodex();
  assert.deepEqual(visibility,[false,true]);
  assert.match(context.packet().toast.text,/Choose Codex CLI/);
});
