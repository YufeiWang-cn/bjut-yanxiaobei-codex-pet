'use strict';
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {externalProcess}=require('./host-process.cjs');
const xdg=(name,fallback)=>path.isAbsolute(process.env[name]||'')?process.env[name]:path.join(os.homedir(),fallback);
const config=xdg('XDG_CONFIG_HOME','.config');
const dataRoot=path.join(config,'BJUT-YanXiaoBei');
const installedPath=path.join(xdg('XDG_DATA_HOME','.local/share'),'BJUT-YanXiaoBei','yanxiaobei');
function executable(file){
  if(!file||!path.isAbsolute(file))return false;
  try{fs.accessSync(file,fs.constants.X_OK);return fs.statSync(file).isFile();}catch{return false;}
}
function desktop(prefs){
  return [prefs.codexApp,process.env.CODEX_APP_PATH,'/usr/bin/chatgpt','/opt/ChatGPT/chatgpt',
    '/opt/ChatGPT/ChatGPT','/usr/bin/codex-desktop','/opt/Codex/Codex'].find(executable);
}
function cli(prefs){
  let bundled;
  try{
    const app=desktop(prefs);
    if(app)bundled=path.join(path.dirname(fs.realpathSync(app)),'resources','codex');
  }catch{ /* host may move while discovering CLI */ }
  return [prefs.codexExecutable,process.env.CODEX_EXE,path.join(os.homedir(),'.local/bin/codex'),
    ...(process.env.PATH||'').split(':').filter(path.isAbsolute).map(dir=>path.join(dir,'codex')),
    bundled].find(executable);
}
// ps reports the process name only. Never read shell arguments or prompt text.
// Ignore our own app-server even when the CLI is wrapped in a Node launcher.
function isRunning(listing,ownPid,host){
  const names=new Set(['codex','Codex','chatgpt','ChatGPT','codex-desktop']);
  if(host)names.add(path.basename(host).slice(0,15));
  return externalProcess(listing,ownPid,file=>names.has(file));
}
function launch(file){
  return new Promise((resolve,reject)=>{
    const child=spawn(file,[],{detached:true,stdio:'ignore'});
    child.once('error',reject);
    child.once('spawn',()=>{child.unref();resolve();});
  });
}
// The same paths and ownership check are used by linux/manage.py. Portable
// copies do not take over a login entry belonging to another installation.
const loginPath=path.join(config,'autostart','bjut-yanxiaobei.desktop');
function loginText(file){
  if(/[\r\n\x00]/.test(file))throw Error('Invalid desktop entry path');
  const quoted=file.replace(/["$\x60\\]/g,ch=>'\\'+ch).replace(/\\/g,'\\\\').replace(/%/g,'%%');
  return '[Desktop Entry]\nType=Application\nName=YanXiaoBei\nName[zh_CN]=燕小北\nExec="'+quoted+'" --follow-login\nTerminal=false\n';
}
function loginEnabled(file=process.execPath){
  try{return fs.lstatSync(loginPath).isFile()&&fs.readFileSync(loginPath,'utf8')===loginText(file);}catch{return false;}
}
function toggleLogin(file=process.execPath){
  if(loginEnabled(file)){fs.unlinkSync(loginPath);return false;}
  fs.mkdirSync(path.dirname(loginPath),{recursive:true});
  fs.writeFileSync(loginPath,loginText(file),{flag:'wx',mode:0o600});
  return true;
}
module.exports={dataRoot,installedPath,executable,desktop,cli,isRunning,launch,loginText,loginEnabled,toggleLogin};
