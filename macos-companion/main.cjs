'use strict';
const {app,BrowserWindow,Menu,Tray,nativeImage,ipcMain,protocol,screen,utilityProcess,dialog,shell,Notification,net,clipboard,powerMonitor}=require('electron');
const fs=require('fs'),path=require('path'),os=require('os');
const {execFile}=require('child_process');
const {preferences,sizeFor,clampBounds,threadURI,dragState,safeSnapshot,quotaTooltip,samePetView,fresh}=require('./lib/model.cjs');
const {translate}=require('./ui/locale.js');
const {UserError,actionError,bridgeError,updateError,diagnosticReport}=require('./lib/diagnostics.cjs');
const {checkRelease,downloadDmg,electronFetcher,RELEASES,assetName}=require('./lib/releases.cjs');
// electron-builder excludes extraResources from app.asar. Both the main
// process and the detached updater must use the same signed file on disk.
const linuxHost=process.platform==='linux'?require('./lib/linux.cjs'):null;
// Wayland does not allow clients to position top-level windows.
if(linuxHost&&process.env.DISPLAY)app.commandLine.appendSwitch('ozone-platform','x11');
const maintenance=linuxHost?null:require(app.isPackaged?path.join(process.resourcesPath,'maintenance.cjs'):'./lib/maintenance.cjs');
const local=require('./package.json').version;
const smoke=process.argv.includes('--smoke-test'),demo=smoke||process.argv.includes('--demo');
const root=__dirname;
const runtime=app.isPackaged?path.join(process.resourcesPath,'runtime'):path.join(root,'runtime');
const {macCliRunning}=require('./lib/host-process.cjs');
let followingMacCli=false,openedAtLogin=false;
const dataRoot=process.env.YANXIAOBEI_DATA_DIR || linuxHost?.dataRoot || path.join(os.homedir(),'Library','Application Support','BJUT-YanXiaoBei');
app.setPath('userData',dataRoot);
protocol.registerSchemesAsPrivileged([{scheme:'pet',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
let win,tray,bridge,heartbeat,watcher,demoTimer,bridgeRestartTimer,drag=null,quitting=false,watching=false,codexWasRunning=null,watchError=false;
let state={pet:null,quota:null,error:null},prefs=preferences(),toast=null;
let quotaError=null;
const entry='pet://app/index.html';
const settingsFile=path.join(dataRoot,linuxHost?'linux.json':'mac-settings.json');
const settings=require('./lib/settings.cjs').settingsStore(settingsFile,fs);
const updatePreferencesFile=path.join(dataRoot,'update-preferences.json');
let updateCheckPromise=null,manualUpdateRequested=false,refreshTimer=null,autoUpdateAttempts=0,bridgeRestartAttempts=0;
let updateRetryTimer=null,retryPending=false,wakeTimer=null,refreshManual=false,lastRefreshAt=0,lastSnapshotAt=0;
let updateStatus=null,diagnosticsOpen=false,lastPacket=null,lastTooltip='',lastSettings='',restartPromise=null;
let downloadController=null,uninstalling=false;
const packagedMac=!!app.isPackaged&&!demo&&process.platform==='darwin';
function t(source,values){return translate(prefs.language,source,values);}
let installLanguage=null;
function launchLanguage(){return installLanguage?['--pet-language='+installLanguage]:[];}
// Button positions describe the operation, never the translated display text.
// Do not persist anything if the visitor simply cancels the installation.
async function installPrompt(choices,describe,cancelId){
  while(true){
    const labels=choices.map(key=>t(key));
    labels.push(prefs.language==='en'?'简体中文':'English');
    const {response}=await dialog.showMessageBox({...describe(),buttons:labels,defaultId:0,cancelId});
    if(response!==choices.length)return response;
    installLanguage=prefs.language=prefs.language==='en'?'zh-CN':'en';
  }
}
let activeInstallation=null;
const installedBundle=()=>packagedMac&&!!activeInstallation;
async function offerInstall(){
  if(!packagedMac)return false;
  const {current,personal}=maintenance;
  const updating=process.argv.some(arg=>arg.startsWith('--yanxiaobei-updated='));
  let existing,location;
  try{
    location=await maintenance.locate(current,local,{data:dataRoot});
    if(location.active){activeInstallation=location.active;return false;}
    if(updating)throw new Error('Unrecognized update target');
    if(!location.canAdopt)existing=await maintenance.findUpgrade(local,{data:dataRoot});
  }
  catch(error){
    if(updating)throw error;
    const response=await installPrompt(['退出','仅本次运行'],()=>({type:'warning',message:t('无法安全替换现有应用'),
      detail:t(actionError(error,'请核对已安装的燕小北、版本、架构和签名。要迁移应用，请先退出并移动原应用，再从新位置打开。已有文件未改动。'))}),0);
    if(response===1)return false;
    app.quit();return true;
  }
  const buttons=existing?['升级并启动']:['安装并启动','选择文件夹…'];
  if(location.canAdopt)buttons.push('使用当前位置');
  buttons.push('仅本次运行','退出');
  const response=await installPrompt(buttons,()=>({type:'question',
    message:existing?t('升级燕小北 {from} → {to}？',{from:existing.local,to:local}):t('将燕小北安装到个人应用程序目录？'),
    detail:existing?existing.target+'\n\n'+t('将保留个人设置，确认新版启动后清理旧版。'):
      t('默认安装到 {folder}，也可选择可写文件夹。保留已有设置，不会覆盖同名应用。',{folder:personal})+
      (location.canAdopt?'\n\n'+t('旧位置已失效。如已移动原应用，选择“使用当前位置”登记并管理此副本：')+'\n'+current:''),
  }),buttons.length-1);
  const choice=buttons[response];
  if(choice==='仅本次运行')return false;
  if(choice && choice!=='退出'){
    try{
      if(choice==='使用当前位置'){
        const {active}=await maintenance.locate(current,local,{data:dataRoot,adopt:location.canAdopt});
        if(!active)throw new Error('Installation changed');
        activeInstallation=active;
        return false;
      }else if(existing){
        const tx=await maintenance.prepareUpgrade(current,existing,local);
        try{
          await maintenance.swap(tx,async()=>{
            app.releaseSingleInstanceLock();
            await maintenance.startAndWait(tx,local,launchLanguage());
          });
        }finally{
          await maintenance.cleanup(tx).catch(()=>dialog.showErrorBox(t('请检查升级备份'),t('请先保留并核对 {folder} 下的备份。',{folder:tx.stage})));
        }
      }else{
        let root=personal;
        if(choice==='选择文件夹…'){
          const pick=await dialog.showOpenDialog({title:t('选择燕小北安装文件夹'),buttonLabel:t('安装并启动'),
            properties:['openDirectory','createDirectory']});
          if(pick.canceled||pick.filePaths.length!==1){app.quit();return true;}
          [root]=pick.filePaths;
        }
        const target=await maintenance.install(current,local,root,{data:dataRoot,prior:location.prior});
        app.releaseSingleInstanceLock();
        await execute('/usr/bin/open',['-n',target,...(installLanguage?['--args',...launchLanguage()]:[])]);
      }
    }catch(error){
      dialog.showErrorBox(t('燕小北安装未完成'),t(error.code==='EEXIST'?'安装目录已有同名应用，请先检查或备份原版。':
        actionError(error,'请检查版本、架构、签名和安装目录权限，确认旧桌宠已退出。')));
    }
  }
  app.quit();return true;
}
async function uninstallApp(){
  if(!installedBundle()||quitting||uninstalling)return;
  if(updateCheckPromise)return notice('请等更新操作结束后再卸载');
  uninstalling=true;
  try{
    const buttons=['卸载并保留设置','取消'];
    if(dataRoot===maintenance.defaultData)buttons.push('同时清除设置…');
    const {response}=await dialog.showMessageBox(win,{type:'warning',message:t('将燕小北移到废纸篓？'),
      detail:maintenance.current+'\n\n'+t('会关闭燕小北登录项。不会退出 Codex 或删除会话。'),buttons:buttons.map(text=>t(text)),defaultId:0,cancelId:1});
    if(quitting||response===1)return;
    if(response===2){
      const confirm=await dialog.showMessageBox(win,{type:'warning',message:t('确定清除本机燕小北设置？'),
        detail:t('位置、面板偏好、连接设置和已知缓存将永久删除。源码版也共用这些设置。'),
        buttons:[t('取消'),t('卸载并清除设置')],defaultId:0,cancelId:0});
      if(quitting||confirm.response!==1)return;
    }
    savePosition();
    await stopBridge();
    try{
      const {registrationError}=await maintenance.uninstall(maintenance.current,local,{
        data:dataRoot,active:activeInstallation,
        getLogin:()=>app.getLoginItemSettings().openAtLogin,
        setLogin:openAtLogin=>app.setLoginItemSettings({openAtLogin}),
        trash:file=>shell.trashItem(file)
      });
      if(registrationError)dialog.showErrorBox(t('燕小北已卸载'),t('应用已移入废纸篓，但未能清理安装位置记录。请核对设置目录权限。'));
    }catch(error){
      if(!quitting)startBridge();
      dialog.showErrorBox(t('燕小北卸载未完成'),t(actionError(error,'请检查应用和登录项权限，或退出后在 Finder 手动移到废纸篓。')));
      return;
    }
    quitting=true;
    if(response===2&&dataRoot===maintenance.defaultData){
      try{await maintenance.clearData();}
      catch{dialog.showErrorBox(t('燕小北已卸载'),t('部分个人设置未清除，请检查配置目录权限。'));}
    }
    app.quit();
  }finally{uninstalling=false;}
}
async function applyUpdate(result){
  if(!installedBundle()||quitting||uninstalling||downloadController)return;
  const controller=downloadController=new AbortController();
  let folder,file,tx,handedOff=false;
  try{
    await maintenance.bound(maintenance.current,local,dataRoot,activeInstallation);
    updateStatus='downloading';rebuildMenus();
    folder=await fs.promises.mkdtemp(path.join(os.tmpdir(),'yanxiaobei-update-'));
    file=await downloadDmg({local,version:result.latest,folder,fetcher:electronFetcher(net),signal:controller.signal,
      onProgress:percent=>{
        if(quitting)return;
        if(percent%5===0)notice('正在下载更新 {percent}% · 可在菜单取消',undefined,{percent});
        win.setProgressBar(percent/100);
      }});
    controller.signal.throwIfAborted();
    updateStatus='installing';rebuildMenus();notice('正在校验应用，完成后将自动重启…');
    await maintenance.withDmg(file,async source=>{
      tx=await maintenance.prepareUpgrade(source,{target:maintenance.current,oldID:activeInstallation.id,
        team:activeInstallation.team,local,data:dataRoot,prior:activeInstallation},result.latest);
    });
    controller.signal.throwIfAborted();
    await maintenance.handoff(tx,local,result.latest,{language:prefs.language});
    handedOff=true;
  }catch(error){
    updateStatus=controller.signal.aborted?'cancelled':'install-failed';
    if(!quitting){
      if(controller.signal.aborted)notice('已取消下载');
      else{
        const {response}=await dialog.showMessageBox(win,{type:'warning',title:t('更新未完成'),
          message:t(actionError(error,'无法安装更新，请核对应用签名、架构和安装目录权限。')),
          detail:t('当前版本仍可使用。也可以从 GitHub 下载完整应用。'),buttons:[t('打开发布页'),t('关闭')],defaultId:1,cancelId:1});
        if(response===0)await shell.openExternal(result.link);
      }
    }
  }finally{
    if(tx&&!handedOff)await maintenance.cleanup(tx).catch(()=>{});
    if(file)await fs.promises.unlink(file).catch(()=>{});
    if(folder)await fs.promises.rmdir(folder).catch(()=>{});
    downloadController=null;
    if(!quitting){win.setProgressBar(-1);rebuildMenus();}
  }
  if(handedOff)app.quit();
}
function retryUpdateAfterRecovery(){
  if(!retryPending||quitting||demo||uninstalling||updateCheckPromise||net?.isOnline?.()===false)return;
  return checkUpdates(false);
}
function scheduleUpdateRetry(){
  if(autoUpdateAttempts>=2||quitting||demo)return;
  retryPending=true;
  if(!updateRetryTimer)updateRetryTimer=setTimeout(()=>{
    updateRetryTimer=null;
    retryUpdateAfterRecovery();
  },8000);
}
function checkUpdates(manual=false) {
  if(quitting||uninstalling||(updateCheckPromise&&updateStatus!=='checking'))return updateCheckPromise;
  if(!manual&&updateCheckPromise)return updateCheckPromise;
  // A manual check can take over a missed or in-flight startup check. Only
  // retire that recovery opportunity after a definitive result or rate limit.
  const startup=!manual||retryPending||updateStatus===null;
  retryPending=false;
  if(updateRetryTimer){clearTimeout(updateRetryTimer);updateRetryTimer=null;}
  if(manual){manualUpdateRequested=true;notice('正在检查 GitHub 更新…');}
  else {
    if(net?.isOnline?.()===false){
      updateStatus='offline';
      retryPending=true;
      return;
    }
    autoUpdateAttempts++;
  }
  if(!updateCheckPromise)updateCheckPromise=performUpdateCheck(startup)
    .catch(error=>notice(actionError(error,'更新操作未完成，请稍后重新检查。')))
    .finally(()=>{updateCheckPromise=null;});
  return updateCheckPromise;
}
async function performUpdateCheck(startup) {
  updateStatus='checking';
  let result;
  try {
    result=await checkRelease(local,electronFetcher(net),process.arch,{platform:process.platform,language:prefs.language});
    updateStatus=result.limited?'limited':result.status;
  } catch(error) {
    updateStatus=error?.limited?'limited':'failed';
    const manual=manualUpdateRequested;manualUpdateRequested=false;
    if(quitting)return;
    if(manual){
      const message=updateError(error);
      notice(message);
      const {response}=await dialog.showMessageBox(win,{type:'warning',title:t('检查更新失败'),
        message:t(message),detail:t('可以打开 GitHub 发布页手动查看。'),
        buttons:[t('打开发布页'),t('关闭')],defaultId:1,cancelId:1,noLink:true});
      if(response===0)await shell.openExternal(RELEASES);
    }
    if(startup&&!error?.limited&&(error?.retryable||!(error instanceof UserError)))scheduleUpdateRetry();
    return;
  }
  const manual=manualUpdateRequested;manualUpdateRequested=false;
  if(quitting)return;
  if(result.status==='partial'){
    if(manual){
      const {response}=await dialog.showMessageBox(win,{type:'warning',message:t(result.summary),
        buttons:[t('打开发布页'),t('关闭')],defaultId:1,cancelId:1});
      if(response===0)await shell.openExternal(RELEASES);
    }
    if(startup&&result.retryable&&!result.limited)scheduleUpdateRetry();
    return;
  }
  if(result.status!=='update') {
    if(manual){
      notice(result.latest?'没有更高的新版本':'GitHub 暂无可检查的发布包');
      await dialog.showMessageBox(win,{type:'info',message:result.latest
        ?t('当前版本 {local}，GitHub 最新发布版本 {latest}。没有更高的新版本。',{local,latest:result.latest})
        :t('当前版本 {local}，GitHub 暂无可检查的发布包。',{local})});
    }
    return;
  }
  let ignored='';try{ignored=JSON.parse(fs.readFileSync(updatePreferencesFile,'utf8')).ignoredVersion;}catch{}
  if(!manual&&ignored===result.latest)return;
  if(manual)notice('已发现新版本 {version}',undefined,{version:result.latest});
  const automatic=installedBundle();
  const hint=process.platform==='linux'?
    t('请下载 {archive}，校验后解压到新目录并运行 install.sh。保留原设置。',{archive:assetName(result.latest,process.arch,'linux')}):automatic?'将下载并校验对应架构的 DMG，完成后自动重启并保留个人设置。':
    app.isPackaged?'请在发布页下载对应架构的 DMG，打开后选择安装位置。':
    '请选择 bjut-yanxiaobei-macos.zip，完整解压并重新安装依赖。也可以使用 DMG 或重新构建应用。';
  const buttons=automatic?['立即更新','打开发布页','忽略此版本','暂时忽略']:['前往更新','忽略此版本','暂时忽略'];
  const {response}=await dialog.showMessageBox(win,{type:'info',title:t('燕小北发现新版本'),
    message:t('当前版本 {local} → 最新版本 {latest}',{local,latest:result.latest}),
    detail:t('更新内容：')+'\n'+result.summary+'\n\n'+t(hint),
    buttons:buttons.map(text=>t(text)),defaultId:0,cancelId:buttons.length-1,noLink:true});
  if(quitting)return;
  if(automatic&&response===0)return applyUpdate(result);
  if(response===buttons.length-3)await shell.openExternal(result.link);
  if(!demo&&response===buttons.length-2)fs.writeFileSync(updatePreferencesFile,JSON.stringify({ignoredVersion:result.latest})+'\n',{mode:0o600});
}
async function showDiagnostics() {
  if(diagnosticsOpen||quitting)return;
  diagnosticsOpen=true;
  try {
    while(!quitting){
      let writable=true;
      try{fs.accessSync(dataRoot,fs.constants.W_OK);}catch{writable=false;}
      let login=linuxHost?.loginEnabled();
      if(installedBundle())try{
        const info=app.getLoginItemSettings();
        login=info.status==='requires-approval'?'approval':info.openAtLogin;
      }catch{}
      const report=diagnosticReport({version:local,node:process.versions.node,language:prefs.language,platform:process.platform,
        installed:linuxHost?linuxHost.installedPath===process.execPath:installedBundle(),follow:prefs.followCodex,login,
        packaged:app.isPackaged,demo,appFound:!demo&&!!(linuxHost?linuxHost.desktop(prefs):codexApp()),
        cliFound:!demo&&!!(linuxHost?linuxHost.cli(prefs):macCli()),running:watchError?null:codexWasRunning,writable,
        alive:!!bridge,...state,update:updateStatus});
      const {response}=await dialog.showMessageBox({type:'info',title:t('燕小北 · 运行诊断'),message:t('燕小北 · 运行诊断'),
        detail:report+'\n\n'+t('仅在本机检测，不上传数据。报告不含路径、账号、任务内容和原始错误。'),
        buttons:[t('复制诊断报告'),t('重新检测'),t('关闭')],defaultId:2,cancelId:2,noLink:true});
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
    fs.mkdirSync(dataRoot,{recursive:true});settings.save(prefs);lastSettings=text;
  }catch(error){notice(actionError(error,'设置未保存，请检查本地配置目录的写入权限。'));}
}
function taskTitle(task){
  const n=String(task.id).slice(-6);
  if(task.title==='任务 '+n)return t('任务 {n}',{n});
  if(task.title==='Codex 任务 '+n)return t('Codex 任务 {n}',{n});
  return demo&&task.title==='检查桌宠状态与界面'?t(task.title):task.title;
}
function packet() {
  const now=Date.now();
  const pet=safeSnapshot(state.pet,now,demo||!!bridge);
  if((prefs.hideTaskTitles||prefs.language==='en')&&pet.tasks?.length)pet.tasks=pet.tasks.map((task,index)=>({...task,title:prefs.hideTaskTitles?t('任务 {n}',{n:index+1}):taskTitle(task)}));
  if(toast&&(toast.until<=now||toast.taskId&&!pet.counts))toast=null;
  return {pet,quota:state.quota,error:state.error?{...state.error,message:t(state.error.message)}:null,
    preferences:{language:prefs.language,quotaVisible:prefs.quotaVisible,tasksVisible:prefs.tasksVisible,scale:prefs.scale},toast,demo,dragState:drag?.animation};
}
function broadcast() {
  const current=packet();
  if(lastPacket&&lastPacket.toast===current.toast&&lastPacket.error?.scope===current.error?.scope&&lastPacket.error?.message===current.error?.message&&lastPacket.quota===current.quota&&
     lastPacket.dragState===current.dragState&&lastPacket.preferences.language===prefs.language&&lastPacket.preferences.quotaVisible===prefs.quotaVisible&&
     lastPacket.preferences.tasksVisible===prefs.tasksVisible&&lastPacket.preferences.scale===prefs.scale&&
     samePetView(lastPacket.pet,current.pet))return;
  lastPacket=current;
  if(win&&!win.isDestroyed())win.webContents.send('pet:state',current);
  const tooltip=t('燕小北')+' · '+t(current.pet.label)+quotaTooltip(state.quota,prefs.language);
  if(tray&&tooltip!==lastTooltip){tray.setToolTip(tooltip);lastTooltip=tooltip;}
}
// Keep the source out of IPC. A language change redraws an existing notice
// without extending its deadline or retriggering a system notification.
const noticeSource=new WeakMap();
function translatedNotice(source,taskId,until) {
  const item={text:String(t(source.text,source.values)).slice(0,160),until,taskId};
  noticeSource.set(item,source);
  return item;
}
function notice(text,taskId,values) {
  toast=translatedNotice({text,values},taskId,Date.now()+7000);
  broadcast();
}
function setLanguage(language) {
  if(!['en','zh-CN'].includes(language)||prefs.language===language)return;
  prefs.language=language;
  if(toast&&noticeSource.has(toast))toast=translatedNotice(noticeSource.get(toast),toast.taskId,toast.until);
  save();broadcast();rebuildMenus();
}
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
function macCli(){
  const env={...process.env};
  if(prefs.codexExecutable)env.CODEX_EXE=prefs.codexExecutable;
  if(prefs.codexApp)env.CODEX_APP_PATH=prefs.codexApp;
  const {macCodexCandidates}=require(path.join(runtime,'platform-paths.js'));
  const candidates=macCodexCandidates(env,os.homedir());
  for(const dir of (env.PATH||'').split(path.delimiter)){
    if(path.isAbsolute(dir))candidates.push(path.join(dir,'codex'));
  }
  return candidates.find(file=>{
    if(!path.isAbsolute(file)||!fs.existsSync(file))return false;
    try{fs.accessSync(file,fs.constants.X_OK);return fs.statSync(file).isFile();}catch{return false;}
  });
}
async function openCodex() {
  if(demo) return notice('演示模式：不会打开真实 Codex');
  if(linuxHost){
    const host=linuxHost.desktop(prefs);
    if(!host)throw new UserError('未找到桌面应用，请通过终端启动 Codex CLI');
    return linuxHost.launch(host);
  }
  const target=codexApp();
  if(!target)throw new UserError(macCli()?'未找到桌面应用，请通过终端启动 Codex CLI':'未找到 Codex，请从菜单选择 CLI 或桌面程序');
  // Activate the existing app, never navigate to a new task/home URL.
  try{await execute('/usr/bin/open',['-a',target]);}
  catch{throw new UserError('无法打开 Codex，请从菜单重新选择应用。');}
}
async function openTask(id) {
  if(!packet().pet.tasks?.some(task=>task.id===id)) throw new UserError('任务已不在当前活动列表中，请刷新后再试。');
  const uri=threadURI(id);
  if(demo) return notice('演示模式：不会打开真实任务');
  if(!(linuxHost?linuxHost.desktop(prefs):codexApp()))throw new UserError('任务跳转需要 Codex 桌面端，请在终端查看会话。');
  await shell.openExternal(uri);
}
async function openGuide() {
  const guide=app.isPackaged?path.join(process.resourcesPath,'START-HERE.html'):path.join(root,'..','START-HERE.html');
  if(!fs.existsSync(guide))throw new UserError('使用说明缺失，请完整解压或重新安装燕小北。');
  const error=await shell.openPath(guide);if(error)throw new UserError('请用浏览器打开安装包中的 START-HERE.html。');
}
async function choose(kind) {
  if(demo) return notice('演示模式不会改变本机配置');
  const chosen=await dialog.showOpenDialog(win,{title:t(kind==='app'?(linuxHost?'选择 Codex 桌面程序':'选择 Codex.app'):'选择 Codex CLI 可执行文件'),
    properties:kind==='app'&&!linuxHost?['openFile','openDirectory']:['openFile']});
  if(chosen.canceled) return;
  const selected=chosen.filePaths[0];
  if(linuxHost){
    if(!linuxHost.executable(selected))throw new UserError('请选择可执行文件');
    prefs[kind==='app'?'codexApp':'codexExecutable']=selected;
  }else if(kind==='app') { if(!selected.endsWith('.app')) throw new UserError('请选择 .app 应用包');prefs.codexApp=selected; }
  else { fs.accessSync(selected,fs.constants.X_OK); if(!fs.statSync(selected).isFile()) throw new UserError('请选择可执行文件');prefs.codexExecutable=selected; }
  notice('路径已更新，正在重新连接');save();await restartBridge();
}
async function loginToggle() {
  if(linuxHost){
    prefs.launchAtLogin=linuxHost.toggleLogin();save();rebuildMenus();
    return notice(prefs.launchAtLogin?'已设置登录时启动；请重登录验证':'登录启动已关闭');
  }
  if(!installedBundle()) return notice('请先安装燕小北');
  await maintenance.bound(maintenance.current,local,dataRoot,activeInstallation);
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
  if(prefs.followCodex){
    // The watcher remembers the last process state even while follow is off.
    // Reapply visibility now without losing the running -> exited transition.
    if(codexWasRunning===false&&!watchError)win.hide();
    checkCodex();
  }else win.showInactive();
  rebuildMenus();
}
function toggleTaskTitles(){
  prefs.hideTaskTitles=!prefs.hideTaskTitles;
  if(toast?.taskId)toast=null;
  save();broadcast();
  rebuildMenus();
}
function rebuildMenus() {
  const template=[
    {label:'BJUT 燕小北 · 个人制作',enabled:false},
    {label:'语言 / Language',submenu:[['zh-CN','简体中文'],['en','English']].map(([language,label])=>({
      type:'radio',label,checked:prefs.language===language,click:()=>setLanguage(language)}))},
    {label:'显示桌宠 / 找回位置',click:()=>{win.show();layout();}},
    {label:'打开 Codex（保留原页面）',click:menuClick(openCodex)},
    {type:'separator'},
    {label:'显示额度气泡',type:'checkbox',checked:prefs.quotaVisible,click:()=>{prefs.quotaVisible=!prefs.quotaVisible;layout();}},
    {label:'显示任务队列',type:'checkbox',checked:prefs.tasksVisible,click:()=>{prefs.tasksVisible=!prefs.tasksVisible;layout();}},
    {label:'隐藏任务标题',type:'checkbox',checked:prefs.hideTaskTitles,click:()=>toggleTaskTitles()},
    {label:'桌宠缩放',submenu:[80,100,120].map(scale=>({label:scale+'%',type:'radio',checked:prefs.scale===scale,
      click:()=>{if(prefs.scale!==scale){prefs.scale=scale;layout();}}}))},
    {label:'跟随 Codex 显示',type:'checkbox',checked:prefs.followCodex,enabled:!demo,click:toggleFollowCodex},
    linuxHost?{label:'登录时启动',type:'checkbox',checked:linuxHost.loginEnabled(),enabled:!demo&&linuxHost.installedPath===process.execPath,click:menuClick(loginToggle)}:
    {label:'登录时启动（安装的 .app）',type:'checkbox',checked:installedBundle()&&app.getLoginItemSettings().openAtLogin,enabled:installedBundle(),click:menuClick(loginToggle)},
    {label:'系统完成通知',type:'checkbox',checked:prefs.notify,enabled:!demo,click:()=>{prefs.notify=!prefs.notify;save();}},
    {type:'separator'},
    {label:'刷新额度与状态',click:()=>command('refresh')},
    {label:'清除完成 / 错误提醒',click:()=>command('clear-ready')},
    {label:'运行诊断',click:menuClick(showDiagnostics)},
    {label:'使用说明',click:menuClick(openGuide)},
    downloadController?{label:updateStatus==='downloading'?'取消下载更新':'正在准备更新…',enabled:updateStatus==='downloading',click:()=>downloadController?.abort()}:
      {label:'检查更新',click:menuClick(()=>checkUpdates(true))},
    {label:'重新连接数据桥',enabled:!demo,click:menuClick(restartBridge)},
    {label:'选择 Codex 应用…',enabled:!demo,click:menuClick(()=>choose('app'))},
    {label:'选择 Codex CLI…',enabled:!demo,click:menuClick(()=>choose('cli'))},
    {label:'打开本地配置目录',enabled:!demo,click:menuClick(async()=>{const error=await shell.openPath(dataRoot);if(error)throw new UserError('无法打开配置目录，请检查目录权限。');})},
    {type:'separator'},
    ...(installedBundle()?[{label:'卸载燕小北…',enabled:!downloadController,click:menuClick(uninstallApp)}]:[]),
    {label:'关闭桌宠',click:()=>app.quit()},
  ];
  for(const item of template)if(item.label)item.label=t(item.label);
  const menu=Menu.buildFromTemplate(template); tray?.setContextMenu(menu);
  Menu.setApplicationMenu(Menu.buildFromTemplate([{label:t('燕小北'),submenu:template}]));
  return menu;
}
function finishRefresh(){
  if(!refreshTimer)return false;
  clearTimeout(refreshTimer);refreshTimer=null;
  const manual=refreshManual;
  refreshManual=false;
  return manual;
}
function suspendRefresh(){
  clearTimeout(wakeTimer);wakeTimer=null;
  finishRefresh();
  lastRefreshAt=0;
  toast=null;
}
function resumeRefresh(){
  if(demo||quitting||uninstalling||wakeTimer)return;
  const resumed=Date.now();
  wakeTimer=setTimeout(()=>{
    wakeTimer=null;
    if(quitting||uninstalling)return;
    checkCodex();
    retryUpdateAfterRecovery();
    if(!bridge){
      if(!restartPromise&&!bridgeRestartTimer)startBridge();
    }else if(!refreshTimer&&lastSnapshotAt<resumed&&Date.now()-lastRefreshAt>=1000)command('refresh',false);
  },750);
}
function command(value,manual=true) {
  if(demo) { if(value==='clear-ready') {state.pet={...state.pet,petState:'idle',label:'空闲中',counts:{total:0,running:0,active:0,waiting:0,ready:0,failed:0},tasks:[]};broadcast();}return; }
  if(!bridge)return notice('数据桥未连接，请从菜单重新连接');
  if(value==='refresh'){
    if(refreshTimer){
      if(manual&&!refreshManual){refreshManual=true;notice('正在刷新额度与状态…');}
      return;
    }
    // The bridge ignores a second read within 1s. Don't arm a timer for a
    // reply that won't arrive if the first response has already completed.
    const now=Date.now();
    if(lastRefreshAt&&now>=lastRefreshAt&&now-lastRefreshAt<1000){
      if(manual)notice(state.error?.message||(lastSnapshotAt>=lastRefreshAt?'额度已更新':'请稍后再刷新'));
      return;
    }
    lastRefreshAt=now;
    refreshManual=manual;
    refreshTimer=setTimeout(()=>{
      const show=refreshManual;
      refreshManual=false;
      refreshTimer=null;
      if(!manual&&!fresh(state.pet)&&!quitting&&!uninstalling){restartBridge();return;}
      state.error=quotaError={scope:'quota',message:bridgeError('quota','','QUOTA_TIMEOUT')};
      if(show)notice(state.error.message);else broadcast();
    },12000);
    if(manual)notice('正在刷新额度与状态…');
  }
  try{bridge.postMessage(value);}
  catch{
    finishRefresh();
    if(manual)notice('无法发送请求，请从菜单重新连接数据桥');
    else restartBridge();
  }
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
       (state.error?.scope==='threads'&&payload.bridgeConnected&&!payload.threadsError))state.error=quotaError;
    if(completed) {
      if(prefs.hideTaskTitles)notice('任务已完成',completed.id);
      else notice('已完成 · {title}',completed.id,{title:taskTitle(completed)});
      if(prefs.notify&&Notification.isSupported())new Notification({title:t('燕小北 · 任务完成'),
        body:prefs.hideTaskTitles?t('请在 Codex 查看结果'):String(taskTitle(completed)).slice(0,100),silent:true}).show();
    }
  } else if(payload.type==='snapshot') {
    lastSnapshotAt=Date.now();
    state.quota=payload;quotaError=null;
    if(state.error?.scope==='quota'||state.error?.scope==='threads')state.error=null;
    if(finishRefresh())notice('额度已更新');
  }
  else if(payload.type==='error') {
    let scope=['activity','threads','quota','bridge'].includes(payload.scope)?payload.scope:'bridge';
    const code=typeof payload.code==='string'?payload.code:'';
    // The second timeout can restart the bridge. Only legacy payloads need a text fallback.
    if(code==='THREAD_LIST_TIMEOUT'||code==='THREAD_LIST_FAILED'||
      (!code&&scope==='bridge'&&typeof payload.message==='string'&&payload.message.includes('会话列表持续超时')))scope='threads';
    // Thread health is reported separately in pet.threadsError. A slow list
    // must not replace the quota status or clear a pending refresh.
    if(scope==='threads'&&state.pet)state.pet={...state.pet,threadsError:true};
    if(scope==='threads'&&(state.quota||state.error))return broadcast();
    state.error={scope,message:bridgeError(scope,payload.message,code)};
    if(scope==='quota')quotaError=state.error;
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
  if(linuxHost)env.CODEX_EXE=linuxHost.cli(prefs)||'';
  env.PATH=[path.join(os.homedir(),'.local','bin'),'/opt/homebrew/bin','/usr/local/bin',env.PATH||'/usr/bin:/bin'].join(path.delimiter);
  let child;
  try{
    child=utilityProcess.fork(path.join(runtime,'quota-bridge.js'),[],{env,cwd:runtime,stdio:'ignore',serviceName:t('燕小北数据桥')});
  }catch{
    state.error={scope:'bridge',message:'数据桥启动失败，正在重试。请检查安装包是否完整'};
    broadcast();scheduleBridgeRestart();return;
  }
  bridge=child;state.error=quotaError;state.pet=null;
  child.on('message',payload=>{if(bridge===child)receive(payload);});
  child.on('exit',()=>{if(bridge===child){bridge=null;state.error={scope:'bridge',message:'数据桥已退出，正在自动重连'};if(finishRefresh())notice(state.error.message);broadcast();scheduleBridgeRestart();}});
}
async function stopBridge() {
  finishRefresh();
  lastRefreshAt=0;
  if(bridgeRestartTimer){clearTimeout(bridgeRestartTimer);bridgeRestartTimer=null;}
  const child=bridge;bridge=null;if(!child)return;
  if(!quitting)broadcast();
  await new Promise(resolve=>{const timer=setTimeout(()=>{child.kill();resolve();},1800); child.once('exit',()=>{clearTimeout(timer);resolve();});try{child.postMessage('shutdown');}catch{clearTimeout(timer);resolve();}});
}
function restartBridge() {
  if(!restartPromise)restartPromise=stopBridge().then(()=>{if(!quitting)startBridge();}).finally(()=>{restartPromise=null;});
  return restartPromise;
}
// Terminal sessions can be short-lived. Keep the pet available for the next
// session while preserving the original macOS desktop exit behavior.
async function followSession(host){
  const cli=host?null:linuxHost?linuxHost.cli(prefs):macCli();
  if(!host&&!cli){
    if(codexWasRunning!=='missing'){
      win.showInactive();notice('未找到 Codex，请从菜单选择 CLI 或桌面程序');codexWasRunning='missing';
    }
    return;
  }
  const flags=linuxHost?['-u']:['-xww','-U'];
  const listing=await execute('/bin/ps',[...flags,String(process.getuid()),'-o','pid=,ppid=,comm=']);
  if(quitting)return;
  const running=linuxHost?linuxHost.isRunning(listing,process.pid,host):macCliRunning(listing,process.pid,cli);
  if(prefs.followCodex&&(running!==codexWasRunning||watchError)){
    const login=linuxHost?process.argv.includes('--follow-login'):openedAtLogin;
    if(running)win.showInactive();
    else if(codexWasRunning===true||login)win.hide();
    else if(!host&&(codexWasRunning===null||codexWasRunning==='missing'))notice('已找到 Codex CLI，可在终端启动。任务跳转需要桌面端。');
  }
  codexWasRunning=running;watchError=false;
}
async function checkCodex() {
  if(demo||watching||quitting)return;
  watching=true;
  try {
    if(linuxHost){await followSession(linuxHost.desktop(prefs));return;}
    const target=codexApp();
    if(!target){
      if(!followingMacCli){codexWasRunning=null;followingMacCli=true;}
      await followSession(null);
      return;
    }
    // A CLI session ending while a desktop host is being installed is not a
    // desktop quit event. Start tracking the newly found app independently.
    if(followingMacCli){followingMacCli=false;codexWasRunning=null;}
    const listing=await execute('/bin/ps',['-axo','comm=']);
    if(quitting)return;
    const recovered=watchError;
    watchError=false;
    const running=listing.split('\n').some(line=>line.trim().startsWith(target+'/Contents/MacOS/'));
    if(running!==codexWasRunning||recovered) {
      if(running&&prefs.followCodex)win.showInactive();
      else if(!running&&codexWasRunning===true){if(!uninstalling)app.quit();return;}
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
  ipcMain.on('pet:online',event=>{trusted(event);retryUpdateAfterRecovery();});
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
  report.scaledLayouts=[];
  const many=Array.from({length:6},(_,i)=>({...original.tasks[0],id:'00000000-0000-4000-8000-00000000000'+i}));
  state.pet={...original,fetchedAt:Date.now()/1000,tasks:many,counts:{...original.counts,total:6,running:6}};
  for(const scale of [80,120,100])for(const [q,t] of [[true,false],[false,true],[false,false],[true,true]]){
    state.pet.fetchedAt=Date.now()/1000;
    prefs.scale=scale;prefs.quotaVisible=q;prefs.tasksVisible=t;layout();
    // macOS may coalesce resize events. Wait for the renderer to report the
    // requested size and visibility before measuring the actual panel edges.
    const {width,height}=sizeFor(prefs);
    const result=await win.webContents.executeJavaScript(`(async()=>{
      const quota=document.querySelector('#quota'),tasks=document.querySelector('#tasks');
      for(let i=0;i<60;i++){
        const w=document.querySelector('#pet-body').getBoundingClientRect().width;
        if(Math.abs(w-128*${scale}/100)<.1&&Math.abs(innerWidth-${width})<=1&&Math.abs(innerHeight-${height})<=1&&quota.hidden===${!q}&&tasks.hidden===${!t})break;
        await new Promise(r=>setTimeout(r,50));
      }
      const boxes=[quota,tasks,document.querySelector('#pet-body')].filter(el=>!el.hidden).map(el=>{
        const {top,left,right,bottom}=el.getBoundingClientRect();return {id:el.id,top,left,right,bottom};
      });
      const target=document.querySelector(!quota.hidden?'#refresh':!tasks.hidden?'#clear':'#pet-body');
      const {x,y,width,height}=target.getBoundingClientRect();
      const hit=target.contains(document.elementFromPoint(x+width/2,y+height/2));
      return {boxes,hit,w:innerWidth,h:innerHeight,q:!quota.hidden,t:!tasks.hidden,rows:document.querySelectorAll('.task').length};
    })()`);
    const body=result.boxes.find(box=>box.id==='pet-body');
    if(!result.hit||!body||Math.abs(body.right-body.left-128*scale/100)>.1||
       Math.abs(result.w-width)>1||Math.abs(result.h-height)>1||result.q!==q||result.t!==t||(t&&result.rows!==6)||
      !result.boxes.every(b=>b.left>=0&&b.top>=0&&b.bottom<=result.h&&b.right<=result.w&&b.right>b.left))
      throw new Error('Panel clipping: '+q+','+t+' '+JSON.stringify(result));
    if(scale===100)report.layouts.push([q,t]);else report.scaledLayouts.push([scale,q,t]);
  }
  // Exercise the real renderer and its translated labels at every supported
  // scale. User titles are ellipsized by design, with the full text on hover.
  report.englishLayouts=[];
  const longTitle='Review project settings and preserve the original task title '.repeat(5);
  state.pet={...original,label:'需要确认',petState:'waiting',fetchedAt:Date.now()/1000,
    tasks:[{...many[0],title:longTitle,label:'需要确认',state:'waiting'}],
    counts:{total:499,running:120,waiting:130,ready:140,failed:109}};
  state.quota={...dualQuota,primary:null,proWeeklyOnly:true,resetCredits:{availableCount:999}};
  state.error={scope:'quota',message:'额度查询过于频繁，请稍后重试'};
  toast=null;
  setLanguage('en');
  for(const scale of [80,120,100]){
    prefs.scale=scale;layout();
    const {width,height}=sizeFor(prefs);
    const result=await win.webContents.executeJavaScript(`(async()=>{
      for(let i=0;i<60;i++){
        if(document.documentElement.lang==='en'&&Math.abs(innerWidth-${width})<=1&&Math.abs(innerHeight-${height})<=1)break;
        await new Promise(resolve=>setTimeout(resolve,50));
      }
      const ids=['summary','state-label','caption','pro-weekly-note','quota-status','reset','week-value','week-time'];
      const clipped=ids.filter(id=>{
        const el=document.getElementById(id);
        const box=el.getBoundingClientRect();
        return !box.width||box.right>innerWidth+1||box.bottom>innerHeight+1||el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1;
      });
      const row=document.querySelector('.task');
      const text=document.querySelector('#shell').innerText;
      return {clipped,english:document.documentElement.lang==='en'&&text.includes('Needs approval')&&
        text.includes('No 5H cap')&&text.includes('50% left')&&!/[一-龥]/.test(text),
        intact:row?.title===${JSON.stringify(longTitle+' · Needs approval')}};
    })()`);
    if(!result.english||!result.intact||result.clipped.length)throw new Error('English layout '+scale+'% '+JSON.stringify(result));
    report.englishLayouts.push(scale);
  }
  state.quota=dualQuota;state.error=null;
  setLanguage('zh-CN');
  state.pet={...original,fetchedAt:Date.now()/1000};toast=null;broadcast();
  await new Promise(resolve=>setTimeout(resolve,100));
  const shot=await win.webContents.capturePage();
  fs.writeFileSync(path.join(dataRoot,'macos-ui-preview.png'),shot.toPNG());
  fs.writeFileSync(path.join(dataRoot,'smoke-result.json'),JSON.stringify(report,null,2));
  console.log('Electron smoke PASS: '+JSON.stringify(report));
  app.quit();
}
if(!app.requestSingleInstanceLock()){app.quit();}
else {
  if(smoke)console.log('Smoke: loaded '+(app.isPackaged?'packaged':'source')+' entry and updater');
  app.on('second-instance',()=>{win?.show();win?.focus();});
  app.whenReady().then(async()=>{
    if(process.platform!=='darwin'&&!linuxHost&&!demo) {dialog.showErrorBox(t('macOS 版本'),t('Windows 请使用 windows-companion；开发预览可使用 --demo。'));app.quit();return;}
    fs.mkdirSync(dataRoot,{recursive:true});
    if(packagedMac)prefs.language=settings.load().value.language;
    if(await offerInstall())return;
    let settingsStatus='demo';
    const checkSettings=smoke&&process.argv.includes('--verify-preferences')&&!!process.env.YANXIAOBEI_DATA_DIR;
    if(!linuxHost&&checkSettings&&app.isPackaged&&process.argv.includes('--verify-installation')){
      await maintenance.bound(maintenance.current,local,dataRoot);
    }
    if(!demo||checkSettings){
      let previousLogin=false;
      if(!demo)try{
        if(linuxHost)previousLogin=linuxHost.loginEnabled();
        else{
          const info=app.getLoginItemSettings();
          previousLogin=!!info.openAtLogin;openedAtLogin=!!info.wasOpenedAtLogin;
        }
      }catch{}
      const loaded=settings.load(previousLogin);
      settingsStatus=loaded.status;prefs=loaded.value;
      if(linuxHost&&!demo)prefs.launchAtLogin=previousLogin;
      const picked=installLanguage||process.argv.find(arg=>/^--pet-language=(en|zh-CN)$/.test(arg))?.split('=')[1];
      if(!demo&&picked)prefs.language=picked;
      if(settingsStatus==='new'&&installedBundle()){
        try{app.setLoginItemSettings({openAtLogin:true});prefs.launchAtLogin=!!app.getLoginItemSettings().openAtLogin;}
        catch{prefs.launchAtLogin=false;}
      }
      if(settingsStatus==='new'||(!demo&&picked&&settingsStatus!=='blocked'))save();
      else lastSettings=JSON.stringify(prefs,null,2)+'\n';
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
      skipTaskbar:true,alwaysOnTop:true,title:linuxHost?t('燕小北')+' · Linux':t('BJUT 燕小北 · macOS'),webPreferences:{preload:path.join(root,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true,backgroundThrottling:false}});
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
    const stageName=process.argv.find(arg=>arg.startsWith('--yanxiaobei-updated='))?.split('=')[1];
    if(checkSettings||stageName){
      const ready=await win.webContents.executeJavaScript(`(async()=>{
        for(let i=0;i<80;i++){
          if(document.documentElement.dataset.ready==='true'&&document.querySelector('#sprite')?.naturalWidth===192&&window.pet)return true;
          await new Promise(resolve=>setTimeout(resolve,100));
        }
        return false;
      })()`);
      if(!ready)throw new Error('Renderer startup failed');
    }
    if(checkSettings){
      const visible=await win.webContents.executeJavaScript("({quota:!document.querySelector('#quota').hidden,tasks:!document.querySelector('#tasks').hidden})");
      const {x,y}=win.getBounds();
      fs.writeFileSync(path.join(dataRoot,'migration-result.json'),JSON.stringify({
        version:local,status:settingsStatus,visible,x,y,launchAtLogin:prefs.launchAtLogin,
        followCodex:prefs.followCodex,notify:prefs.notify,hasCLI:!!prefs.codexExecutable
      }));
      prefs=preferences();layout();
    }
    if(smoke)console.log('Smoke: renderer loaded');
    if(!smoke)win.showInactive();
    if(!demo){
      powerMonitor.on('suspend',suspendRefresh);
      powerMonitor.on('resume',resumeRefresh);
    }
    if(demo){demoState();demoTimer=setInterval(demoState,4000);}else startBridge();
    if(settingsStatus==='blocked')notice('无法读取个人设置，已保留原文件。请检查配置目录后重新启动。');
    if(settingsStatus==='recovered')notice('已从上一次有效备份读取设置，原文件已保留。');
    if(!linuxHost&&stageName&&(installedBundle()||smoke&&app.isPackaged)){
      if(!smoke)await maintenance.bound(maintenance.current,local,dataRoot,activeInstallation);
      await maintenance.acknowledge(maintenance.current,stageName,local,[path.dirname(maintenance.current)]);
      if(!smoke)notice('燕小北已更新到 {version}',undefined,{version:local});
    }else if(!demo&&!smoke)setTimeout(()=>{if(!updateStatus)checkUpdates(false);},1500);
    heartbeat=setInterval(broadcast,1000);watcher=setInterval(checkCodex,1000);checkCodex();
    if(smoke) await smokeTest();
  }).catch(error=>{if(smoke||process.argv.some(arg=>arg.startsWith('--yanxiaobei-updated='))){console.error(error);app.exit(1);}else {dialog.showErrorBox(t('燕小北启动失败'),t(actionError(error,'请重新安装完整应用或检查源码依赖。')));app.quit();}});
  app.on('activate',()=>win?.show());
  app.on('window-all-closed',()=>app.quit());
  app.on('before-quit',event=>{
    if(quitting)return;
    quitting=true;event.preventDefault();clearInterval(heartbeat);clearInterval(watcher);clearInterval(demoTimer);clearTimeout(bridgeRestartTimer);
    clearTimeout(updateRetryTimer);clearTimeout(wakeTimer);
    try{savePosition();}catch{}
    downloadController?.abort();
    Promise.allSettled([stopBridge(),downloadController?updateCheckPromise:null]).then(()=>app.quit());
  });
}
