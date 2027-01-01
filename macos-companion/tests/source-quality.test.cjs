'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),repo=path.dirname(root);
test('Mac app metadata and guides agree while shared scripts keep their own version',()=>{
  const version=fs.readFileSync(path.join(repo,'VERSION.txt'),'utf8').trim();
  const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'))),lock=JSON.parse(fs.readFileSync(path.join(root,'package-lock.json')));
  const {compare,assetName}=require('../lib/releases.cjs');
  assert.equal(compare(pkg.version,pkg.version),0);
  assert.equal(lock.version,pkg.version);assert.equal(lock.packages[''].version,pkg.version);
  const guide=fs.readFileSync(path.join(repo,'docs/MACOS.md'),'utf8');
  assert.ok(guide.includes('当前源码 '+pkg.version+'。'));
  for(const arch of ['arm64','x64']) assert.ok(guide.includes(assetName(pkg.version,arch)));
  assert.ok(fs.readFileSync(path.join(root,'START-HERE.html'),'utf8').includes('macOS 使用说明 · '+pkg.version+'</title>'));
  const bridge=fs.readFileSync(path.join(root,'runtime/quota-bridge.js'),'utf8');
  assert.ok(bridge.includes("const BRIDGE_VERSION = '"+version+"'"));
  assert.ok(bridge.includes('version: BRIDGE_VERSION'));
  const native=path.join(repo,'codex-native/bjut-yanxiaobei/pet.json');
  if(fs.existsSync(native))assert.equal(JSON.parse(fs.readFileSync(native)).spriteVersionNumber,2);
});
test('offline beginner page is present, script-free and generated from the same guide',()=>{
  const html=fs.readFileSync(path.join(repo,'START-HERE.html'),'utf8');
  assert.ok(html.includes('v'+fs.readFileSync(path.join(repo,'VERSION.txt'),'utf8').trim()));assert.ok(!/<script\b/i.test(html));
  for(const entry of ['Start.vbs','pack:arm64','pack:x64','node --version'])assert.ok(html.includes(entry));
  const renderer=path.join(repo,'scripts/Render-StartHere.cjs');
  if(fs.existsSync(renderer))assert.equal(html,require(renderer).render(fs.readFileSync(path.join(repo,'docs/BEGINNER.md'),'utf8'),fs.readFileSync(path.join(repo,'VERSION.txt'),'utf8').trim()));
});
function files(dir){return fs.existsSync(dir)?fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>['node_modules','dist','.test-output','.git'].includes(e.name)?[]:e.isDirectory()?files(path.join(dir,e.name)):[path.join(dir,e.name)]):[];}
test('documentation links resolve and personal attribution is consistent',()=>{
  const markdown=[...files(path.join(repo,'docs')),...files(path.join(repo,'licenses')),...files(root),...['README.md','LICENSE.md','CHANGELOG.md'].map(n=>path.join(repo,n))].filter(p=>p.endsWith('.md')&&fs.existsSync(p));
  for(const file of markdown){
    const text=fs.readFileSync(file,'utf8');assert.doesNotMatch(text,/社区制作|社区项目|Mac 只能尝试|目前没有 Mac 增强版/);
    const targets=[...text.matchAll(/\]\(([^)\s]+)(?:\s+[^)]*)?\)/g),...text.matchAll(/<img[^>]+src="([^"]+)"/g)].map(m=>m[1]);
    for(const target of targets){if(/^(?:https?:|mailto:|#)/.test(target))continue;assert.ok(fs.existsSync(path.resolve(path.dirname(file),decodeURIComponent(target.split('#')[0]))),file+' -> '+target);}
  }
});
test('Mac entrypoints use LF and the required Electron OS/runtime floor',()=>{
  for(const script of ['Start.command','Uninstall.command'])assert.ok(!fs.readFileSync(path.join(root,script),'utf8').includes('\r'));
  const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'))),lock=JSON.parse(fs.readFileSync(path.join(root,'package-lock.json')));
  assert.equal(pkg.engines.node,'>=22.12.0');assert.equal(pkg.build.mac.minimumSystemVersion,'13.0');assert.equal(pkg.build.mac.identity,'-');
  assert.equal(pkg.devDependencies.electron,lock.packages['node_modules/electron'].version);
  assert.equal(pkg.devDependencies['electron-builder'],lock.packages['node_modules/electron-builder'].version);
  assert.equal(pkg.engines.node,lock.packages[''].engines.node);
  assert.ok(pkg.build.extraResources.some(item=>item.to==='runtime'));assert.ok(pkg.build.files.includes('assets/**'));
  for(const item of pkg.build.extraResources)assert.ok(fs.existsSync(path.join(root,item.from)),item.from);
});
test('Mac menu preserves existing controls and restricts uninstall to installed apps',()=>{
  const main=fs.readFileSync(path.join(root,'main.cjs'),'utf8');
  const rebuild=main.slice(main.indexOf('function rebuildMenus()'),main.indexOf('\n}',main.indexOf('function rebuildMenus()'))+2);
  const simulate=(installed,updateStatus,language="zh-CN")=>{
    const noop=()=>{};
    const context={linuxHost:null,
      Menu:{buildFromTemplate:items=>items,setApplicationMenu:noop},tray:null,app:{getLoginItemSettings:()=>({})},
      prefs:{language},t:source=>require('../ui/locale.js').translate(language,source),demo:false,installedBundle:()=>installed,updateStatus,downloadController:updateStatus?new AbortController():null,
      menuClick:fn=>fn,openCodex:noop,toggleFollowCodex:noop,loginToggle:noop,showDiagnostics:noop,
      openGuide:noop,restartBridge:noop,uninstallApp:()=>{context.uninstalled=true;},
    };
    const menu=require('node:vm').runInNewContext(rebuild+'\nrebuildMenus()',context);
    return {get:label=>menu.find(item=>item.label===label),menu,context};
  };
  const source=simulate(false),installed=simulate(true);
  const english=simulate(true,null,'en');
  assert.ok(english.get('Uninstall YanXiaoBei…'));
  assert.ok(english.get('语言 / Language').submenu.find(item=>item.label==='English').checked);
  for(const item of english.menu)if(item.submenu?.[0]?.label!=='简体中文')assert.doesNotMatch(item.label||'',/\p{Script=Han}/u);
  for(const {menu} of [source,installed]){
    const order=['刷新额度与状态','清除完成 / 错误提醒','使用说明','检查更新'].map(label=>menu.findIndex(item=>item.label===label));
    assert.ok(order.every((index,i)=>index>=0&&(!i||order[i-1]<index)));
  }
  assert.equal(source.get('卸载燕小北…'),undefined);
  assert.equal(installed.menu.filter(item=>item.label==='卸载燕小北…').length,1);
  assert.equal(installed.get('卸载燕小北…').enabled,true);
  installed.get('卸载燕小北…').click();
  assert.ok(installed.context.uninstalled);
  const transfer=simulate(true,'downloading');
  assert.equal(transfer.get('卸载燕小北…').enabled,false);
  transfer.get('取消下载更新').click();
  assert.ok(transfer.context.downloadController.signal.aborted);
  const preparing=simulate(true,'preparing');
  assert.equal(preparing.get('卸载燕小北…').enabled,false);
  assert.equal(preparing.get('正在准备更新…').enabled,false);
  assert.ok(main.includes('if(demo||watching||quitting)return;'));
  assert.doesNotMatch(main,/function toggleFollowCodex\(\)\s*\{[^}]*codexWasRunning=null/s);
});
test('renderer isolation, CSP and restricted navigation stay enabled',()=>{
  const main=fs.readFileSync(path.join(root,'main.cjs'),'utf8'),html=fs.readFileSync(path.join(root,'ui/index.html'),'utf8'),renderer=fs.readFileSync(path.join(root,'ui/renderer.js'),'utf8');
  for(const flag of ['contextIsolation:true','sandbox:true','nodeIntegration:false','webSecurity:true'])assert.ok(main.includes(flag));
  assert.ok(main.includes("setWindowOpenHandler(()=>({action:'deny'}))"));assert.ok(main.includes('senderFrame?.url!==entry'));
  assert.ok(html.includes("default-src 'none'"));assert.ok(!renderer.includes('innerHTML'));assert.ok(!html.includes('unsafe-inline'));
  assert.match(renderer,/task\.kindLabel\|\|'Codex'/,'Task rows must display the Codex source label');
});

test('guides distinguish installed Mac uninstall from script removal and keep README omissions',()=>{
  for(const name of ['docs/BEGINNER.md','docs/MACOS.md','START-HERE.html']){
    assert.doesNotMatch(fs.readFileSync(path.join(repo,name),'utf8'),/开发与发布/);
  }
  assert.doesNotMatch(fs.readFileSync(path.join(repo,'docs/FAQ.md'),'utf8'),/Uninstall\.vbs` 或使用右键菜单/);
  const guide=fs.readFileSync(path.join(repo,'docs/MACOS.md'),'utf8');
  assert.doesNotMatch(guide,/每 2 秒|取消勾选后不再跟随生命周期/);
  assert.match(guide,/已安装.*卸载燕小北…/);
  assert.ok(guide.includes('Uninstall.command'));
});

test('Mac uninstall dry-run only targets Mac files and rejects Git repositories',()=>{
  const cp=require('child_process'),os=require('os');
  let shell='/bin/sh';
  if(process.platform==='win32'){
    const execPath=cp.execFileSync('git',['--exec-path'],{encoding:'utf8'}).trim();
    shell=path.resolve(execPath,'../../../bin/bash.exe');
    assert.ok(fs.existsSync(shell),'Git Bash is required for shell regression tests');
  }
  const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'yanxiaobei-uninstall-'));
  try{
    fs.mkdirSync(path.join(fixture,'macos-companion'));fs.mkdirSync(path.join(fixture,'windows-companion'));
    fs.writeFileSync(path.join(fixture,'VERSION.txt'),'0.2.8');fs.writeFileSync(path.join(fixture,'macos-companion/main.cjs'),'fixture');
    fs.writeFileSync(path.join(fixture,'notes.txt'),'preserve');
    const script=fs.readFileSync(path.join(root,'Uninstall.command'));
    fs.writeFileSync(path.join(fixture,'macos-companion/Uninstall.command'),script);
    const alias=path.join(fixture,'Uninstall.command');fs.writeFileSync(alias,script);
    const run=()=>cp.spawnSync(shell,[alias.replace(/\\/g,'/'),'--dry-run'],{encoding:'utf8'});
    let result=run();assert.equal(result.status,0,result.stderr);
    let lines=result.stdout.trim().split('\n');assert.equal(lines.length,2);
    assert.ok(lines[0].endsWith('/macos-companion'));assert.ok(lines[1].endsWith('/Uninstall.command'));
    fs.writeFileSync(alias,'# unrelated root file');
    result=cp.spawnSync(shell,[path.join(fixture,'macos-companion/Uninstall.command').replace(/\\/g,'/'),'--dry-run'],{encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim().split('\n').length,1);
    fs.writeFileSync(alias,script);
    fs.writeFileSync(path.join(fixture,'.git'),'gitdir: fixture');assert.notEqual(run().status,0);
    fs.unlinkSync(path.join(fixture,'.git'));fs.mkdirSync(path.join(fixture,'.git'));assert.notEqual(run().status,0);
    assert.equal(fs.readFileSync(path.join(fixture,'notes.txt'),'utf8'),'preserve');
    assert.ok(fs.existsSync(path.join(fixture,'windows-companion')));
  }finally{fs.rmSync(fixture,{recursive:true,force:true});}
});

test('English catalogue covers authored UI copy and preserves every placeholder',()=>{
  const {translate,english}=require('../ui/locale.js');
  const placeholders=text=>[...text.matchAll(/\{\w+\}/g)].map(m=>m[0]).sort();
  for(const [key,value] of Object.entries(english)){
    assert.equal(translate('zh-CN',key),key);
    assert.deepEqual(placeholders(value),placeholders(key),key);
    assert.doesNotMatch(value,/\p{Script=Han}/u,key);
  }
  // These are language names, generated title prefixes or protocol checks.
  const markers=new Set(['简体中文','语言 / Language','任务 ','Codex 任务 ','会话列表持续超时']);
  for(const file of ['main.cjs','lib/model.cjs','lib/releases.cjs','lib/diagnostics.cjs','ui/renderer.js','ui/index.html']){
    const source=fs.readFileSync(path.join(root,file),'utf8').replace(/async function smokeTest[\s\S]+?\n\}\r?\n/,'');
    const strings=file.endsWith('.html')?[...source.matchAll(/>([^<>]+)</g),...source.matchAll(/(?:aria-label|title|alt)="([^"]+)"/g)]:
      source.matchAll(/'([^'\n]+)'/g);
    for(const [,key] of strings)if(/\p{Script=Han}/u.test(key)&&!markers.has(key)){
      assert.ok(Object.hasOwn(english,key),file+' '+key);
    }
  }
});
