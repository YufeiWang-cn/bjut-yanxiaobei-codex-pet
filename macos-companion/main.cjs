'use strict';
const {app,BrowserWindow,Menu,Tray,nativeImage,ipcMain,protocol,screen,utilityProcess,dialog,shell,Notification,net,clipboard}=require('electron');
const fs=require('fs'),path=require('path'),os=require('os');
const {execFile}=require('child_process');
const {preferences,sizeFor,clampBounds,threadURI,dragState,safeSnapshot,quotaTooltip,samePetView}=require('./lib/model.cjs');
const {UserError,actionError,bridgeError,updateError,diagnosticReport}=require('./lib/diagnostics.cjs');
const {checkWithFetch:checkRelease,RELEASES}=require(app.isPackaged?path.join(process.resourcesPath,'runtime','update-check.js'):path.join(__dirname,'runtime','update-check.js'));
const smoke=process.argv.includes('--smoke-test'),demo=smoke||process.argv.includes('--demo');
const root=__dirname;
const dataRoot=process.env.YANXIAOBEI_DATA_DIR || path.join(os.homedir(),'Library','Application Support','BJUT-YanXiaoBei');
app.setPath('userData',dataRoot);
protocol.registerSchemesAsPrivileged([{scheme:'pet',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
let win,tray,bridge,heartbeat,watcher,demoTimer,bridgeRestartTimer,drag=null,quitting=false,watching=false,codexWasRunning=null,watchError=false;
let state={pet:null,quota:null,error:null},prefs=preferences(),toast=null;
const entry='pet://app/index.html';
const settingsFile=path.join(dataRoot,'mac-settings.json');
const updatePreferencesFile=path.join(dataRoot,'update-preferences.json');
let updateCheckPromise=null,manualUpdateRequested=false,refreshTimer=null,autoUpdateAttempts=0,bridgeRestartAttempts=0;
let updateStatus=null,diagnosticsOpen=false,lastPacket=null,lastTooltip='',lastSettings='',restartPromise=null;
function checkUpdates(manual=false) {
  if(quitting||(updateCheckPromise&&updateStatus!=='checking'))return updateCheckPromise;
  if(manual){manualUpdateRequested=true;notice('正在检查 GitHub 更新…');}
  else autoUpdateAttempts++;
  if(!updateCheckPromise)updateCheckPromise=performUpdateCheck()
    .catch(error=>notice(actionError(error,'更新操作未完成，请稍后重新检查。')))
    .finally(()=>{updateCheckPromise=null;});
  return updateCheckPromise;
}
async function performUpdateCheck() {
  updateStatus='checking';
  const local=require('./package.json').version;
  let result;
  try {
    result=await checkRelease(local,(url,options)=>net.fetch(url,options));
    updateStatus=result.status;
  } catch(error) {
    updateStatus='failed';
    const manual=manualUpdateRequested;manualUpdateRequested=false;
    if(quitting)return;
    if(manual){
      const message=updateError(error);
      notice(message);
      const {response}=await dialog.showMessageBox(win,{type:'warning',title:'检查更新失败',
        message,detail:'可以打开 GitHub 发布页手动查看。',
        buttons:['打开发布页','关闭'],defaultId:1,cancelId:1,noLink:true});
      if(response===0)await shell.openExternal(RELEASES);
    } else if(autoUpdateAttempts<2)setTimeout(()=>{if(updateStatus==='failed')checkUpdates(false);},8000);
    return;
  }
  const manual=manualUpdateRequested;manualUpdateRequested=false;
  if(quitting)return;
  if(result.status!=='update') {
    if(manual){
      notice(result.latest?'没有更高的新版本':'GitHub 暂无可检查的发布包');
      await dialog.showMessageBox(win,{type:'info',message:result.latest
        ?`当前版本 ${local}，GitHub 最新发布版本 ${result.latest}。没有更高的新版本。`
        :`当前版本 ${local}，GitHub 暂无可检查的发布包。`});
    }
    return;
  }
  let ignored='';try{ignored=JSON.parse(fs.readFileSync(updatePreferencesFile,'utf8')).ignoredVersion;}catch{}
  if(!manual&&ignored===result.latest)return;
  if(manual)notice('已发现新版本 '+result.latest);
  const {response}=await dialog.showMessageBox(win,{type:'info',title:'燕小北发现新版本',
    message:`当前版本 ${local} → 最新版本 ${result.latest}`,
    detail:`更新内容：\n${result.summary}\n\n请选择 bjut-yanxiaobei-macos.zip，完整解压并重新安装依赖。使用 .app 时请重新构建。`,
    buttons:['前往更新','忽略此版本','暂时忽略'],defaultId:0,cancelId:2,noLink:true});
  if(response===0)await shell.openExternal(result.link);
  if(response===1)fs.writeFileSync(updatePreferencesFile,JSON.stringify({ignoredVersion:result.latest})+'\n',{mode:0o600});
}
async function showDiagnostics() {
  if(diagnosticsOpen||quitting)return;
  diagnosticsOpen=true;
  try {
    while(!quitting){
      let writable=true;
      try{fs.accessSync(dataRoot,fs.constants.W_OK);}catch{writable=false;}
      const report=diagnosticReport({version:require('./package.json').version,node:process.versions.node,
        packaged:app.isPackaged,demo,appFound:!demo&&!!codexApp(),running:watchError?null:codexWasRunning,writable,
        alive:!!bridge,...state,update:updateStatus});
      const {response}=await dialog.showMessageBox({type:'info',title:'燕小北 · 运行诊断',message:'燕小北 · 运行诊断',
        detail:report+'\n\n仅在本机检测，不上传数据。报告不含路径、账号、任务内容和原始错误。',
        buttons:['复制诊断报告','重新检测','关闭'],defaultId:2,cancelId:2,noLink:true});
      if(response===1)continue;
      if(response===0){
        try{clipboard.writeText(report);notice('已复制诊断报告');}
        catch{notice('复制失败，请检查剪贴板权限后重试');}
      }
      break;
    }
  }finally{diagnosticsOpen=false;}
}
function save() {
  if(demo)return;
  const text=JSON.stringify(prefs,null,2)+'\n';
  if(text===lastSettings)return;
  try{
    fs.mkdirSync(dataRoot,{recursive:true});fs.writeFileSync(settingsFile,text,{mode:0o600});lastSettings=text;
  }catch(error){notice(actionError(error,'设置未保存，请检查本地配置目录的写入权限。'));}
}
function packet() {
  const now=Date.now();
  const pet=safeSnapshot(state.pet,now,demo||!!bridge);
  if(toast&&(toast.until<=now||toast.taskId&&!pet.counts))toast=null;
  return {pet,quota:state.quota,error:state.error,
    preferences:{quotaVisible:prefs.quotaVisible,tasksVisible:prefs.tasksVisible},toast,demo,dragState:drag?.animation};
}
function broadcast() {
  const current=packet();
  if(lastPacket&&lastPacket.toast===current.toast&&lastPacket.error===current.error&&lastPacket.quota===current.quota&&
     lastPacket.dragState===current.dragState&&lastPacket.preferences.quotaVisible===prefs.quotaVisible&&
     lastPacket.preferences.tasksVisible===prefs.tasksVisible&&samePetView(lastPacket.pet,current.pet))return;
  lastPacket=current;
  if(win&&!win.isDestroyed())win.webContents.send('pet:state',current);
  const tooltip='燕小北 · '+current.pet.label+quotaTooltip(state.quota);
  if(tray&&tooltip!==lastTooltip){tray.setToolTip(tooltip);lastTooltip=tooltip;}
}
function notice(text,taskId) { toast={text:String(text).slice(0,160),until:Date.now()+7000,taskId}; broadcast(); }
function boundsFor(size) {
  const old=win?win.getBounds():{x:prefs.x,y:prefs.y,...size};
  const display=Number.isFinite(old.x)&&Number.isFinite(old.y)?screen.getDisplayMatching({...old,...size}):screen.getPrimaryDisplay();
  const area=display.workArea;
  return clampBounds({x:old.x??area.x+area.width-size.width-24,y:old.y??area.y+area.height-size.height-32,...size},area);
}
function layout() { win.setBounds(boundsFor(sizeFor(prefs)),false); savePosition(); broadcast(); rebuildMenus(); }
function savePosition() { if(!win||win.isDestroyed())return; const {x,y}=win.getBounds(); prefs.x=x;prefs.y=y;save(); }
function trusted(event) { if(event.sender!==win?.webContents || event.senderFrame?.url!==entry) throw new Error('Untrusted IPC sender'); }
function execute(file,args) { return new Promise((resolve,reject)=>execFile(file,args,{timeout:5000,maxBuffer:1024*1024,windowsHide:true},(error,stdout)=>error?reject(error):resolve(stdout))); }
function codexApp() {
  const candidates=[prefs.codexApp,process.env.CODEX_APP_PATH,'/Applications/Codex.app',path.join(os.homedir(),'Applications','Codex.app'),'/Applications/ChatGPT.app',path.join(os.homedir(),'Applications','ChatGPT.app')];
  return candidates.find(p=>p&&p.endsWith('.app')&&fs.existsSync(p)) || null;
}
async function openCodex() {
  if(demo) return notice('演示模式：不会打开真实 Codex');
  const target=codexApp(); if(!target) throw new UserError('未找到 Codex.app，请从右键菜单选择你的 Codex 应用。');
  // Activate the existing app, never navigate to a new task/home URL.
  try{await execute('/usr/bin/open',['-a',target]);}
  catch{throw new UserError('无法打开 Codex，请从菜单重新选择应用。');}
}
async function openTask(id) {
  if(!packet().pet.tasks?.some(task=>task.id===id)) throw new UserError('任务已不在当前活动列表中，请刷新后再试。');
  const uri=threadURI(id);
  if(demo) return notice('演示模式：不会打开真实任务');
  await shell.openExternal(uri);
}
async function openGuide() {
  const guide=app.isPackaged?path.join(process.resourcesPath,'START-HERE.html'):path.join(root,'..','START-HERE.html');
  if(!fs.existsSync(guide))throw new UserError('使用说明缺失，请完整解压或重新安装燕小北。');
  const error=await shell.openPath(guide);if(error)throw new UserError('请用浏览器打开安装包中的 START-HERE.html。');
}
async function choose(kind) {
  if(demo) return notice('演示模式不会改变本机配置');
  const chosen=await dialog.showOpenDialog(win,{title:kind==='app'?'选择 Codex.app':'选择 Codex CLI 可执行文件',
    properties:kind==='app'?['openFile','openDirectory']:['openFile']});
  if(chosen.canceled) return;
  const selected=chosen.filePaths[0];
  if(kind==='app') { if(!selected.endsWith('.app')) throw new UserError('请选择 .app 应用包');prefs.codexApp=selected; }
  else { fs.accessSync(selected,fs.constants.X_OK); if(!fs.statSync(selected).isFile()) throw new UserError('请选择可执行文件');prefs.codexExecutable=selected; }
  notice('路径已更新，正在重新连接');save();await restartBridge();
}
async function loginToggle() {
  if(!app.isPackaged||demo) return notice('请先在 Mac 打包安装 .app；源码/演示模式不设置登录项');
  const enabled=app.getLoginItemSettings().openAtLogin;
  app.setLoginItemSettings({openAtLogin:!enabled});
  const result=app.getLoginItemSettings();
  prefs.launchAtLogin=!!result.openAtLogin;
  notice(result.status==='requires-approval'?'请在 macOS 登录项设置中确认授权':result.openAtLogin?'已设置登录时启动；请重登录验证':'登录启动已关闭');
  save();rebuildMenus();
}
function menuClick(action) { return ()=>Promise.resolve().then(action).catch(error=>notice(actionError(error))); }
function toggleFollowCodex() {
  prefs.followCodex=!prefs.followCodex;save();
  if(prefs.followCodex)checkCodex();else win.showInactive();
  rebuildMenus();
}
function rebuildMenus() {
  const template=[
    {label:'BJUT 燕小北 · 个人制作',enabled:false},
    {label:'显示桌宠 / 找回位置',click:()=>{win.show();layout();}},
    {label:'打开 Codex（保留原页面）',click:menuClick(openCodex)},
    {type:'separator'},
    {label:'显示额度气泡',type:'checkbox',checked:prefs.quotaVisible,click:()=>{prefs.quotaVisible=!prefs.quotaVisible;layout();}},
    {label:'显示任务队列',type:'checkbox',checked:prefs.tasksVisible,click:()=>{prefs.tasksVisible=!prefs.tasksVisible;layout();}},
    {label:'跟随 Codex 显示',type:'checkbox',checked:prefs.followCodex,enabled:!demo,click:toggleFollowCodex},
    {label:'登录时启动（安装的 .app）',type:'checkbox',checked:!demo&&app.isPackaged&&app.getLoginItemSettings().openAtLogin,enabled:!demo&&app.isPackaged,click:menuClick(loginToggle)},
    {label:'系统完成通知',type:'checkbox',checked:prefs.notify,enabled:!demo,click:()=>{prefs.notify=!prefs.notify;save();}},
    {type:'separator'},
    {label:'刷新额度与状态',click:()=>command('refresh')},
    {label:'清除完成 / 错误提醒',click:()=>command('clear-ready')},
    {label:'运行诊断',click:menuClick(showDiagnostics)},
    {label:'使用说明',click:menuClick(openGuide)},
    {label:'检查更新',click:menuClick(()=>checkUpdates(true))},
    {label:'重新连接数据桥',enabled:!demo,click:menuClick(restartBridge)},
    {label:'选择 Codex 应用…',enabled:!demo,click:menuClick(()=>choose('app'))},
    {label:'选择 Codex CLI…',enabled:!demo,click:menuClick(()=>choose('cli'))},
    {label:'打开本地配置目录',enabled:!demo,click:menuClick(async()=>{const error=await shell.openPath(dataRoot);if(error)throw new UserError('无法打开配置目录，请检查目录权限。');})},
    {type:'separator'},
    {label:'关闭桌宠',click:()=>app.quit()},
  ];
  const menu=Menu.buildFromTemplate(template); tray?.setContextMenu(menu);
  Menu.setApplicationMenu(Menu.buildFromTemplate([{label:'燕小北',submenu:template}]));
  return menu;
}
function finishRefresh(){
  if(!refreshTimer)return false;
  clearTimeout(refreshTimer);refreshTimer=null;
  return true;
}
function command(value) {
  if(demo) { if(value==='clear-ready') {state.pet={...state.pet,petState:'idle',label:'空闲中',counts:{total:0,running:0,active:0,waiting:0,ready:0,failed:0},tasks:[]};broadcast();}return; }
  if(!bridge)return notice('数据桥未连接，请从菜单重新连接');
  if(value==='refresh'){
    if(refreshTimer)return;
    refreshTimer=setTimeout(()=>{
      refreshTimer=null;
      state.error={scope:'quota',message:bridgeError('quota','超时')};notice(state.error.message);
    },12000);
    notice('正在刷新额度与状态…');
  }
  try{bridge.postMessage(value);}
  catch{finishRefresh();notice('无法发送请求，请从菜单重新连接数据桥');}
}
function receive(payload) {
  if(!payload||typeof payload!=='object')return;
  bridgeRestartAttempts=0;
  if(payload.type==='pet-state') {
    const rows=payload.tasks||[];
    if(toast?.taskId&&!rows.some(task=>task.id===toast.taskId))toast=null;
    let completed;
    if(rows.some(task=>task.state==='ready')){
      const previous=new Map((state.pet?.tasks||[]).map(task=>[task.id,task.state]));
      completed=rows.find(task=>task.state==='ready'&&previous.get(task.id)&&previous.get(task.id)!=='ready');
    }
    state.pet=payload;
    if(state.error?.scope==='activity'||
       (state.error?.scope==='bridge'&&payload.bridgeConnected)||
       (state.error?.scope==='threads'&&payload.bridgeConnected&&!payload.threadsError))state.error=null;
    if(completed) {
      notice('已完成 · '+completed.title,completed.id);
      if(prefs.notify&&Notification.isSupported())new Notification({title:'燕小北 · 任务完成',body:String(completed.title).slice(0,100),silent:true}).show();
    }
  } else if(payload.type==='snapshot') {
    state.quota=payload;if(state.error?.scope==='quota')state.error=null;
    if(finishRefresh())notice('额度已更新');
  }
  else if(payload.type==='error') {
    const scope=['activity','threads','quota','bridge'].includes(payload.scope)?payload.scope:'bridge';
    state.error={scope,message:bridgeError(scope,payload.message)};
    if((scope==='quota'||scope==='bridge')&&finishRefresh())notice(state.error.message);
  }else return;
  broadcast();
}
function scheduleBridgeRestart() {
  if(demo||quitting||bridgeRestartTimer)return;
  const delay=Math.min(30000,1000*(2**Math.min(bridgeRestartAttempts++,5)));
  bridgeRestartTimer=setTimeout(()=>{bridgeRestartTimer=null;if(!bridge&&!quitting)startBridge();},delay);
}
function startBridge() {
  const env={...process.env,YANXIAOBEI_DATA_DIR:dataRoot};
  for(const [setting,key] of [['codexExecutable','CODEX_EXE'],['codexApp','CODEX_APP_PATH'],['codexHome','CODEX_HOME'],['logRoot','CODEX_LOG_DIR']]) if(prefs[setting])env[key]=prefs[setting];
  env.PATH=[path.join(os.homedir(),'.local','bin'),'/opt/homebrew/bin','/usr/local/bin',env.PATH||'/usr/bin:/bin'].join(path.delimiter);
  const runtime=app.isPackaged?path.join(process.resourcesPath,'runtime'):path.join(root,'runtime');
  let child;
  try{
    child=utilityProcess.fork(path.join(runtime,'quota-bridge.js'),[],{env,cwd:runtime,stdio:'ignore',serviceName:'燕小北数据桥'});
  }catch{
    state.error={scope:'bridge',message:'数据桥启动失败，正在重试。请检查安装包是否完整'};
    broadcast();scheduleBridgeRestart();return;
  }
  bridge=child; state.error=null;state.pet=null;
  child.on('message',payload=>{if(bridge===child)receive(payload);});
  child.on('exit',()=>{if(bridge===child){bridge=null;state.error={scope:'bridge',message:'数据桥已退出，正在自动重连'};if(finishRefresh())notice(state.error.message);broadcast();scheduleBridgeRestart();}});
}
async function stopBridge() {
  finishRefresh();
  if(bridgeRestartTimer){clearTimeout(bridgeRestartTimer);bridgeRestartTimer=null;}
  const child=bridge;bridge=null;if(!child)return;
  if(!quitting)broadcast();
  await new Promise(resolve=>{const timer=setTimeout(()=>{child.kill();resolve();},1800); child.once('exit',()=>{clearTimeout(timer);resolve();});try{child.postMessage('shutdown');}catch{clearTimeout(timer);resolve();}});
}
function restartBridge() {
  if(!restartPromise)restartPromise=stopBridge().then(()=>{if(!quitting)startBridge();}).finally(()=>{restartPromise=null;});
  return restartPromise;
}
async function checkCodex() {
  if(demo||watching||quitting)return;
  watching=true;
  try {
    const target=codexApp();
    if(!target){
      if(codexWasRunning!=='missing'){win.showInactive();notice('未找到 Codex.app；请从菜单选择 Codex 应用');codexWasRunning='missing';}
      return;
    }
    const listing=await execute('/bin/ps',['-axo','comm=']);
    watchError=false;
    const running=listing.split('\n').some(line=>line.trim().startsWith(target+'/Contents/MacOS/'));
    if(running!==codexWasRunning) {
      if(running&&prefs.followCodex)win.showInactive();
      else if(codexWasRunning===true){quitting=true;await stopBridge();app.quit();return;}
      else if(prefs.followCodex)win.hide();
      codexWasRunning=running;
    }
  } catch {
    if(!watchError)notice('无法检查 Codex 运行状态，可从菜单栏找回桌宠');
    watchError=true;
  }finally{watching=false;}
}
function demoState() {
  const name=process.argv.find(a=>a.startsWith('--demo-state='))?.split('=')[1]||'running';
  const names={running:['思考中','active'],waiting:['需要确认','waiting'],failed:['任务出错','failed'],review:['任务完成','ready'],idle:['空闲中',null]};
  const [label,taskState]=names[name]||names.running;
  const tasks=taskState?[{id:'00000000-0000-4000-8000-000000000001',title:'检查桌宠状态与界面',state:taskState,label,updatedAt:Date.now()/1000}]:[];
  state.pet={petState:names[name]?name:'running',label,fetchedAt:Date.now()/1000,tasks,counts:{total:tasks.length,running:taskState==='active'?1:0,waiting:taskState==='waiting'?1:0,ready:taskState==='ready'?1:0,failed:taskState==='failed'?1:0}};
  state.quota={fetchedAt:Date.now()/1000,planType:'示例',primary:{usedPercent:23,resetsAt:Date.now()/1000+15000},secondary:{usedPercent:50,resetsAt:Date.now()/1000+530000},resetCredits:{availableCount:2}};
  broadcast();
}
function installIPC() {
  ipcMain.handle('pet:get',event=>{trusted(event);return packet();});
  ipcMain.handle('pet:task',async(event,id)=>{trusted(event);try{await openTask(id);return {ok:true};}catch(error){notice(actionError(error,'任务打开失败，请检查 Codex 是否支持任务跳转。'));return {ok:false};}});
  ipcMain.handle('pet:action',async(event,name)=>{
    trusted(event);
    try {
      if(name==='menu') rebuildMenus().popup({window:win});
      else if(name==='open') await openCodex();
      else if(name==='toggle-quota'){prefs.quotaVisible=!prefs.quotaVisible;layout();}
      else if(name==='toggle-tasks'){prefs.tasksVisible=!prefs.tasksVisible;layout();}
      else if(name==='refresh'||name==='clear-ready')command(name);
      else if(name==='quit')app.quit();
      else throw new Error('Unsupported action');
      return {ok:true};
    }catch(error){notice(actionError(error));return {ok:false};}
  });
  ipcMain.on('pet:drag',(event,phase)=>{
    trusted(event);
    if(phase==='start'){const point=screen.getCursorScreenPoint();drag={point,bounds:win.getBounds(),last:point};}
    else if(phase==='move'&&drag){const p=screen.getCursorScreenPoint();
      if(p.x===drag.last.x&&p.y===drag.last.y)return;
      const area=screen.getDisplayNearestPoint(p).workArea;
      win.setBounds(clampBounds({...drag.bounds,x:drag.bounds.x+p.x-drag.point.x,y:drag.bounds.y+p.y-drag.point.y},area),false);
      const animation=dragState(p.x-drag.last.x,p.y-drag.last.y);drag.last=p;
      if(animation!==drag.animation){drag.animation=animation;broadcast();}
    } else if(phase==='end'){drag=null;savePosition();broadcast();}
  });
}
async function smokeTest() {
  clearInterval(demoTimer);
  await new Promise(resolve=>setTimeout(resolve,900));
  const report=await win.webContents.executeJavaScript(`(async()=>{
    const title=document.querySelector('#state-label').textContent;
    const img=document.querySelector('#sprite');
    if(!img.complete||img.naturalWidth!==192)throw new Error('Sprite failed to load');
    await window.pet.action('toggle-tasks');
    await new Promise(r=>setTimeout(r,150));
    if(document.querySelectorAll('.task').length!==1)throw new Error('Task tray failed');
    const denied=await window.pet.openTask('bad;open');if(denied.ok)throw new Error('Invalid task ID accepted');
    return {title,rows:document.querySelectorAll('.task').length,spriteWidth:img.naturalWidth,isolated:typeof require==='undefined'};
  })()`);
  if(!report.isolated)throw new Error('Renderer Node integration enabled');
  const original=state.pet;
  await win.webContents.executeJavaScript("window.pet.action('clear-ready')");
  await new Promise(resolve=>setTimeout(resolve,80));
  report.tasksRemoved=await win.webContents.executeJavaScript(`(async()=>{
    const old=await window.pet.openTask('00000000-0000-4000-8000-000000000001');
    return !old.ok&&document.querySelectorAll('.task').length===0&&!document.querySelector('#empty').hidden
      &&document.querySelector('#total').textContent==='0'&&document.querySelector('#task-count').textContent==='0 项';
  })()`);
  if(!report.tasksRemoved)throw new Error('A removed task or its link survived');
  toast=null;
  report.states=[];
  for(const [name,label] of [['failed','任务出错'],['waiting','需要确认'],['review','任务完成'],['idle','空闲中'],['running','思考中']]) {
    state.pet={...original,petState:name,label,fetchedAt:Date.now()/1000};broadcast();
    await new Promise(resolve=>setTimeout(resolve,80));
    const rendered=await win.webContents.executeJavaScript(`({label:document.querySelector('#caption').textContent,src:document.querySelector('#sprite').src})`);
    if(rendered.label!==label||!rendered.src.includes('/'+name+'/'))throw new Error('State rendering failed: '+name);
    report.states.push(name);
  }
  state.pet={...original,fetchedAt:Date.now()/1000-20};broadcast();
  await new Promise(resolve=>setTimeout(resolve,80));
  report.offline=await win.webContents.executeJavaScript(`document.querySelector('#caption').textContent==='状态离线'&&document.querySelector('#running').textContent==='--'`);
  if(!report.offline)throw new Error('Stale thinking survived');
  state.pet={...original,fetchedAt:Date.now()/1000};broadcast();
  const dualQuota=state.quota;
  state.quota={...dualQuota,primary:null,proWeeklyOnly:true};
  broadcast();
  await new Promise(resolve=>setTimeout(resolve,100));
  report.weeklyOnly=await win.webContents.executeJavaScript(`(()=>{
    const note=document.getElementById('pro-weekly-note'),meter=document.getElementById('five-meter');
    return note.clientWidth>0&&note.scrollWidth<=note.clientWidth&&note.scrollHeight<=note.clientHeight&&meter.hidden
      &&note.textContent.includes('无 5H 限制')&&note.textContent.includes('计入周额度')&&document.getElementById('week-value').textContent==='50% 剩余';
  })()`);
  if(!report.weeklyOnly)throw new Error('Pro weekly-only note hidden or clipped');
  state.quota=dualQuota;broadcast();
  await new Promise(resolve=>setTimeout(resolve,100));
  const restored=await win.webContents.executeJavaScript(`document.getElementById('pro-weekly-note').hidden&&!document.getElementById('five-meter').hidden&&document.getElementById('five-value').textContent==='77% 剩余'`);
  if(!restored)throw new Error('5H meter did not return');
  report.layouts=[];
  for(const [q,t] of [[true,false],[false,true],[false,false],[true,true]]){
    prefs.quotaVisible=q;prefs.tasksVisible=t;layout();
    await new Promise(resolve=>setTimeout(resolve,80));
    const fit=await win.webContents.executeJavaScript(`['quota','tasks','pet-body'].filter(id=>!document.getElementById(id).hidden&&document.getElementById(id).getClientRects().length).every(id=>{const b=document.getElementById(id).getBoundingClientRect();return b.bottom<=innerHeight&&b.right<=innerWidth;})`);
    if(!fit)throw new Error('Panel clipping: '+q+','+t);report.layouts.push([q,t]);
  }
  toast=null;broadcast();
  await new Promise(resolve=>setTimeout(resolve,100));
  const shot=await win.webContents.capturePage();
  fs.writeFileSync(path.join(dataRoot,'macos-ui-preview.png'),shot.toPNG());
  fs.writeFileSync(path.join(dataRoot,'smoke-result.json'),JSON.stringify(report,null,2));
  console.log('Electron smoke PASS: '+JSON.stringify(report));
  app.quit();
}
if(!app.requestSingleInstanceLock()){app.quit();}
else {
  app.on('second-instance',()=>{win?.show();win?.focus();});
  app.whenReady().then(async()=>{
    if(process.platform!=='darwin'&&!demo) {dialog.showErrorBox('macOS 版本','Windows 请使用 windows-companion；开发预览可使用 --demo。');app.quit();return;}
    fs.mkdirSync(dataRoot,{recursive:true});
    let previousSettings=null;
    if(!demo)try{previousSettings=JSON.parse(fs.readFileSync(settingsFile,'utf8'));}catch{}
    if(demo)prefs=preferences();
    else if(previousSettings){
      let previousLogin=false;
      try{previousLogin=!!app.getLoginItemSettings().openAtLogin;}catch{}
      prefs=preferences({...previousSettings,launchAtLogin:typeof previousSettings.launchAtLogin==='boolean'
        ?previousSettings.launchAtLogin:previousLogin});
    } else {
      prefs=preferences();
      if(app.isPackaged){
        try{app.setLoginItemSettings({openAtLogin:true});prefs.launchAtLogin=!!app.getLoginItemSettings().openAtLogin;}
        catch{prefs.launchAtLogin=false;}
      }
      save();
    }
    protocol.handle('pet',request=>{
      const url=new URL(request.url);if(url.host!=='app')return new Response('Not found',{status:404});
      const relative=decodeURIComponent(url.pathname).replace(/^\/+/,''),mapped=relative.startsWith('assets/')?relative:'ui/'+(relative||'index.html');
      const file=path.resolve(root,mapped);const allowed=[path.join(root,'assets')+path.sep,path.join(root,'ui')+path.sep];
      if(!allowed.some(prefix=>file.startsWith(prefix)))return new Response('Forbidden',{status:403});
      try {const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.png':'image/png'}[path.extname(file)];
        if(!mime)return new Response('Not found',{status:404});return new Response(fs.readFileSync(file),{headers:{'content-type':mime+'; charset=utf-8'}});
      }catch{return new Response('Not found',{status:404});}
    });
    win=new BrowserWindow({...boundsFor(sizeFor(prefs)),show:false,frame:false,transparent:true,hasShadow:false,resizable:false,
      skipTaskbar:true,alwaysOnTop:true,title:'BJUT 燕小北 · macOS',webPreferences:{preload:path.join(root,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true,backgroundThrottling:false}});
    win.setAlwaysOnTop(true,'floating');win.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true});
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    win.webContents.on('will-navigate',event=>event.preventDefault());
    win.webContents.session.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
    win.webContents.session.setPermissionCheckHandler(()=>false);
    const icon=nativeImage.createFromPath(path.join(root,'assets','frames','idle','00.png')).resize({width:18,height:20});
    tray=new Tray(icon);rebuildMenus();tray.on('click',()=>{win.show();layout();});
    app.dock?.hide();installIPC();
    screen.on('display-metrics-changed',()=>layout());screen.on('display-removed',()=>layout());
    await win.loadURL(entry);
    if(!smoke)win.showInactive();
    if(demo){demoState();demoTimer=setInterval(demoState,4000);}else startBridge();
    if(!demo&&!smoke)setTimeout(()=>{if(!updateStatus)checkUpdates(false);},1500);
    heartbeat=setInterval(broadcast,1000);watcher=setInterval(checkCodex,1000);checkCodex();
    if(smoke) await smokeTest();
  }).catch(error=>{if(smoke){console.error(error);app.exit(1);}else {dialog.showErrorBox('燕小北启动失败',actionError(error,'请完整解压源码包并安装依赖。如使用 .app，请重新构建并复制完整应用。'));app.quit();}});
  app.on('activate',()=>win?.show());
  app.on('window-all-closed',()=>app.quit());
  app.on('before-quit',event=>{
    if(quitting)return;
    quitting=true;event.preventDefault();clearInterval(heartbeat);clearInterval(watcher);clearInterval(demoTimer);clearTimeout(bridgeRestartTimer);
    try{savePosition();}catch{}
    stopBridge().finally(()=>app.quit());
  });
}
