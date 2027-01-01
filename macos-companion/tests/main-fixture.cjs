'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');

// Load the production main-process handlers with all OS and network edges stubbed.
function fixtureMain({showMessageBox,checkRelease,argv=[],net,maintenance}={}){
  const packets=[],tips=[],copies=[],commands=[],opened=[],writes=[],timers=new Set();
  const notifications=[],visibility=[];
  const electron={
    net,Notification:class {
      static isSupported(){return true;}
      constructor(options){this.options=options;}
      show(){notifications.push(this.options);}
    },
    app:{isPackaged:!!maintenance,setPath(){},requestSingleInstanceLock:()=>false,quit(){}},protocol:{registerSchemesAsPrivileged(){}},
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
  const context=vm.createContext({__dirname:root,process:{argv,
      platform:maintenance?'darwin':undefined,resourcesPath:root,
      env:maintenance?{YANXIAOBEI_DATA_DIR:maintenance.defaultData}:{},versions:{node:'22.19.0'}},
    require:name=>{
      if(name==='electron')return electron;
      if(maintenance&&name===path.join(root,'maintenance.cjs'))return maintenance;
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

module.exports={fixtureMain};
