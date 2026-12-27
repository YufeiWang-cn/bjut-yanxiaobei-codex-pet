'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {preferences}=require('./model.cjs');

// Previews, source and installed builds all use the same file. Read lazily so
// that demos and cancelled installs never initialize the real user's settings.
function read(file,io){
  try{
    const stat=io.lstatSync(file);
    if(!stat.isFile()||stat.size>1024*1024)return {status:'blocked'};
    const text=io.readFileSync(file,'utf8');
    const data=JSON.parse(text.replace(/^\uFEFF/,''));
    if(!data||typeof data!=='object'||Array.isArray(data))return {status:'invalid'};
    return {status:'ok',data,text};
  }catch(error){
    return {status:error.code==='ENOENT'?'missing':error instanceof SyntaxError?'invalid':'blocked'};
  }
}
function atomic(file,text,io){
  const next=path.join(path.dirname(file),'.yanxiaobei-'+randomUUID()+'.tmp');
  let created=false;
  try{
    const fd=io.openSync(next,'wx',0o600);
    created=true;
    try{io.writeFileSync(fd,text);io.fsyncSync(fd);}finally{io.closeSync(fd);}
    io.renameSync(next,file);
    created=false;
  }finally{if(created)io.unlinkSync(next);}
}
function settingsStore(file,io=fs){
  const backup=file+'.bak';
  let source;
  function load(login=false){
    const current=read(file,io);
    const previous=current.status==='ok'?null:read(backup,io);
    const status=current.status==='ok'?'ok':previous.status==='ok'?'recovered':
      current.status==='missing'&&previous.status==='missing'?'new':'blocked';
    source=current;
    const raw=current.data||previous?.data||{};
    const value=preferences(raw);
    if(status!=='new'&&typeof raw.launchAtLogin!=='boolean')value.launchAtLogin=!!login;
    return {status,value};
  }
  function save(value){
    const current=read(file,io);
    const previous=read(backup,io);
    if(current.status==='blocked'||previous.status==='blocked'||
      (source&&(current.text!==source.text||current.status!==source.status))||
      (current.status!=='ok'&&previous.status!=='ok'&&(current.status!=='missing'||previous.status!=='missing')))
      throw new Error('Settings changed or unavailable');
    const data={...(current.data||previous.data),...preferences(value)};
    const text=JSON.stringify(data,null,2)+'\n';
    if(current.text===text)return;
    if(current.status==='ok')atomic(backup,current.text,io);
    if(current.status==='invalid'){
      // An existing damaged copy is never overwritten.
      io.copyFileSync(file,file+'.invalid',fs.constants.COPYFILE_EXCL);
    }
    atomic(file,text,io);
    source={status:'ok',data,text};
  }
  return {load,save};
}
module.exports={settingsStore};
