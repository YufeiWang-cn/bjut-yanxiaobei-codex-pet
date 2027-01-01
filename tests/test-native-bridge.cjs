'use strict';
// A real local app-server handshake. No copied login, account data or simulated quota.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process');
const readline=require('node:readline');
const assert=require('node:assert/strict');
const cli=process.env.CODEX_EXE||(process.platform==='linux'&&require('../macos-companion/lib/linux.cjs').cli({}));
assert.ok(cli,'Provide a native Codex CLI in CODEX_EXE or PATH');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'yanxiaobei-cli-'));
const profile=path.join(temp,'.codex');
fs.mkdirSync(profile,{mode:0o700});
const bridge=spawn(process.execPath,[path.resolve(__dirname,'../macos-companion/runtime/quota-bridge.js')],{
  env:{PATH:process.env.PATH,...(process.platform==='win32'?{SystemRoot:process.env.SystemRoot,USERPROFILE:temp,LOCALAPPDATA:temp,APPDATA:temp,TEMP:temp,TMP:temp}:{}),HOME:temp,CODEX_HOME:profile,CODEX_EXE:cli,YANXIAOBEI_DATA_DIR:temp},
  cwd:temp,stdio:['pipe','pipe','inherit']
});
let connected=false;
const timeout=setTimeout(()=>bridge.stdin.end(),30000);
const kill=setTimeout(()=>bridge.kill(),35000);
readline.createInterface({input:bridge.stdout}).on('line',line=>{
  const message=JSON.parse(line);
  if(!connected&&message.type==='pet-state'&&message.bridgeConnected&&message.sources.appServer){
    connected=true;
    bridge.stdin.end();
  }
});
bridge.once('close',code=>{
  clearTimeout(kill);clearTimeout(timeout);
  fs.rmSync(temp,{recursive:true,force:true});
  assert.equal(code,0);
  assert.ok(connected,'No successful Codex app-server initialization');
  console.log('PASS native Codex handshake, empty profile, clean exit');
});
