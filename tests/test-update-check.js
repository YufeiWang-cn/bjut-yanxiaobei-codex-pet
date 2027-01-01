'use strict';
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const http=require('node:http');
const path=require('node:path');
const {execFile}=require('node:child_process');
const {selectRelease,selectAtomRelease,releaseDownload,summarizeReleaseNotes,compare,asciiJSON,fetchReleases,fetchReleasesWithFetch,fetchWindowsFast,fetchWindowsReleases,resolveWindowsProxy,checkWithFetch,checkWindows,ATOM,API,LATEST,STABLE,RELEASES,REQUEST_DEADLINE_MS,WINDOWS_DEADLINE_MS,MANUAL_DEADLINE_MS}=require('../windows-companion/update-check');
if(process.argv.includes('--emit-fixture')) {
  process.stdout.write(JSON.stringify({status:'current',summary:'燕小北中文更新说明 — 等待确认'})+'\n');
  process.exit(0);
}
const release=(tag,body='修复审批\n- 改进卸载')=>({tag_name:'v'+tag,body,draft:false,html_url:'https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v'+tag,assets:[{name:'bjut-yanxiaobei-windows.zip'}]});
const scriptRelease=tag=>({...release(tag),prerelease:false,assets:['bjut-yanxiaobei-windows.zip','SHA256SUMS.txt']
  .map(name=>({name,state:'uploaded',browser_download_url:RELEASES+'/download/v'+tag+'/'+name}))});
const atom=(tags=['0.2.5'])=>`<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">
<id>tag:github.com,2008:https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases</id>
${tags.map(tag=>`<entry><link rel="alternate" type="text/html" href="https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/tag/v${tag}"/><content type="html">&lt;h2&gt;燕小北 v${tag}&lt;/h2&gt;&lt;p&gt;修复代理 &amp;amp; 更新检查&lt;/p&gt;</content></entry>`).join('\n')}
</feed>`;
for (const {markdown, html, expected} of require('../macos-companion/tests/release-summary.json')) {
  const encoded = html.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const xml = atom().replace(/(<content type="html">).*?(<\/content>)/, (_,open,close)=>open+encoded+close);
  assert.deepEqual(selectAtomRelease(xml,'0.2.4').summary.split('\n'),expected);
  assert.deepEqual(selectRelease([release('0.2.5',markdown)],'0.2.4').summary.split('\n'),expected);
}
const longChange = '修复'+'长'.repeat(86);
assert.equal(summarizeReleaseNotes('',false,'en'),'No release notes were provided.');
assert.equal(summarizeReleaseNotes('## English\n- Add ARM64 packages\n- Fix login',false,'en'),'Add ARM64 packages\nFix login');
const bilingual='## 更新内容\n- 支持新平台\n## English\n- New platforms';
assert.equal(summarizeReleaseNotes(bilingual,false,'zh-CN'),'支持新平台');
assert.equal(summarizeReleaseNotes(bilingual,false,'en'),'New platforms');
assert.equal(summarizeReleaseNotes(longChange+'🐦新提示'),longChange+'…');
assert.equal(compare('0.2.10','0.2.9'),1);
assert.equal(compare('0.2.3','0.2.3'),0);
assert.equal(selectRelease([release('0.2.4'),release('0.2.10')],'0.2.3').latest,'0.2.10');
assert.equal(selectRelease([release('0.2.3')],'0.2.3').status,'current');
assert.equal(selectRelease([release('0.2.3')],'0.2.4').status,'ahead');
assert.equal(releaseDownload('0.2.6','windows'),'https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/download/v0.2.6/bjut-yanxiaobei-windows.zip');
assert.equal(selectRelease([release('0.2.6')],'0.2.5').downloads.windows,releaseDownload('0.2.6','windows'));
assert.equal(selectRelease([],'0.2.4').status,'no-release');
assert.equal(selectRelease([{...release('9.0.0'),draft:true},release('0.2.4')],'0.2.3').latest,'0.2.4');
assert.equal(selectRelease([{...release('9.0.0'),prerelease:true},release('0.2.4')],'0.2.3').latest,'0.2.4');
assert.equal(selectRelease([{...release('9.0.0'),assets:[]},release('0.2.4')],'0.2.3').latest,'0.2.4');
assert.equal(selectRelease([{...release('9.0.0'),html_url:'https://evil.example/bad'},release('0.2.4')],'0.2.3').latest,'0.2.4');
assert.match(selectRelease([release('0.2.4')],'0.2.3').summary,/修复审批/);
const detailed=selectRelease([release('0.2.5','# 燕小北 v0.2.5\n## 更新内容\n- 新增右键使用说明\n- 修复自动审批误报等待\n- 优化额度刷新\n## 下载\n请从附件选择平台压缩包')],'0.2.4').summary;
assert.match(detailed,/新增右键使用说明/);assert.match(detailed,/修复自动审批误报等待/);
assert.match(detailed,/优化额度刷新/);assert.doesNotMatch(detailed,/附件选择/);
assert.ok(summarizeReleaseNotes('修复'+'长'.repeat(300)).length<=91);
assert.match(asciiJSON({summary:'燕小北'}),/^\{"summary":"\\u[0-9a-f]{4}/);
assert.deepEqual(JSON.parse(asciiJSON({summary:'燕小北'})),{summary:'燕小北'});
assert.equal(REQUEST_DEADLINE_MS,5000);
assert.equal(selectAtomRelease(atom(['0.2.9','0.2.10']),'0.2.4').latest,'0.2.10');
// EXE previews must never be offered to the script or macOS updaters, even without a prerelease flag.
const targetVersion=require('node:fs').readFileSync(path.resolve(__dirname,'../VERSION.txt'),'utf8').trim();
const previews=[targetVersion+'-rc.1','0.3.0-rc.3','0.3.0-beta.3','0.3.0-beta.2','0.3.0-beta.1'];
const previewReleases=previews.map(tag=>release(tag));
assert.equal(selectRelease([...previewReleases,scriptRelease(targetVersion)],'0.3.0').latest,targetVersion);
assert.equal(selectAtomRelease(atom([...previews,targetVersion]),'0.3.0').latest,targetVersion);
assert.equal(selectAtomRelease(atom([...previews,'0.2.12']),'0.2.11').latest,'0.2.12');
assert.equal(selectRelease([...previewReleases,release('0.2.12')],'0.2.12').status,'current');
assert.equal(selectAtomRelease(atom(previews),'0.2.12').status,'no-release');
assert.equal(selectRelease(previewReleases,'0.2.12').status,'no-release');
assert.equal(selectAtomRelease(atom(['0.2.3']),'0.2.4').status,'ahead');
assert.equal(selectAtomRelease(atom([]),'0.2.4').status,'no-release');
assert.match(selectAtomRelease(atom(),'0.2.4').summary,/修复代理 & 更新检查/);
const atomNotes=atom().replace('&lt;p&gt;修复代理 &amp;amp; 更新检查&lt;/p&gt;',
  '&lt;ul&gt;&lt;li&gt;新增使用说明&lt;/li&gt;&lt;li&gt;修复自动审批误报&lt;/li&gt;&lt;li&gt;优化更新弹窗&lt;/li&gt;&lt;/ul&gt;');
assert.match(selectAtomRelease(atomNotes,'0.2.4').summary,/新增使用说明/);
assert.match(selectAtomRelease(atomNotes,'0.2.4').summary,/修复自动审批误报/);
assert.throws(()=>selectAtomRelease(atom().replace('YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases</id>','evil.example/releases</id>'),'0.2.4'),/格式/);
assert.equal(selectAtomRelease(atom().replace('/tag/v0.2.5','/tag/v0.2.5?redirect=evil'),'0.2.4').status,'no-release');
(async()=>{
  let destroyed=false;
  const stalled=()=>{
    const req=new EventEmitter();
    req.destroy=()=>{destroyed=true;};
    return req;
  };
  const started=Date.now();
  await assert.rejects(fetchReleases(stalled,35),/超时/);
  assert.ok(destroyed && Date.now()-started<500,'Hard deadline must include connection setup');
  const rejected=(_url,_options,respond)=>{
    const req=new EventEmitter();req.destroy=()=>{};
    process.nextTick(()=>respond({statusCode:403,resume(){}}));
    return req;
  };
  await assert.rejects(fetchReleases(rejected,100),/限制/);
  const payload=[release('0.2.5','代理连接成功')];
  const urls=[];
  const fetched=await checkWithFetch('0.2.4',async url=>{
    urls.push(url);
    return new Response(atom(),{status:200});
  });
  assert.equal(fetched.latest,'0.2.5');
  assert.deepEqual(urls,[ATOM],'A valid release feed must not spend GitHub REST API quota');
  const fallbackUrls=[];
  const fallback=await checkWithFetch('0.2.4',async url=>{
    fallbackUrls.push(url);
    return url===ATOM ? new Response('rate limited',{status:403}) : new Response(JSON.stringify(payload),{status:200});
  });
  assert.equal(fallback.latest,'0.2.5');
  assert.deepEqual(fallbackUrls,[ATOM,API]);
  await assert.rejects(fetchReleasesWithFetch(async()=>new Response('blocked',{status:403})),/限制/);
  await assert.rejects(fetchReleasesWithFetch((_url,{signal})=>new Promise((_resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(new Error('aborted')));
  }),25),/超时/);
  const base64=Buffer.from(JSON.stringify(payload)).toString('base64');
  const run=(_exe,_args,_opts,callback)=>callback(null,base64+'\n');
  assert.equal((await fetchWindowsReleases(run))[0].tag_name,'v0.2.5');
  const stable=scriptRelease('0.2.5');
  const psOutput=value=>Buffer.from(JSON.stringify(value)).toString('base64');
  const psCalls=[];
  const fromPowerShell=(_file,args,options,callback)=>{
    const url=args[args.indexOf('-Url')+1];
    psCalls.push({url,timeout:options.timeout});
    if (url===LATEST) return callback(null,'ERROR|HTTP|403');
    if (url===STABLE) return callback(null,'REDIRECT|'+stable.html_url);
    if (url===ATOM) return callback(null,'ATOM|'+Buffer.from(atom(['0.2.6','0.2.5'])).toString('base64'));
    callback(new Error('Unexpected PowerShell source'));
  };
  assert.equal((await checkWindows('0.2.4',fromPowerShell,true)).latest,'0.2.5');
  assert.deepEqual(psCalls.map(call=>call.url),[LATEST,STABLE,ATOM]);
  assert.ok(psCalls[0].timeout>WINDOWS_DEADLINE_MS && psCalls[0].timeout<=MANUAL_DEADLINE_MS);
  assert.ok(MANUAL_DEADLINE_MS<15000 && WINDOWS_DEADLINE_MS<10000);
  assert.equal((await checkWindows('0.2.5',(_file,_args,options,callback)=>{
    assert.ok(options.timeout<=WINDOWS_DEADLINE_MS);
    callback(null,psOutput(stable));
  })).status,'current');
  const registry='ProxyEnable    REG_DWORD    0x1\r\nProxyServer    REG_SZ    http://127.0.0.1:7890\r\n';
  const fastCalls=[];
  const transfer=(body,status=200)=>body+'\nYANXIAOBEI_HTTP_STATUS:'+status;
  const fastRun=(file,args,_options,callback)=>{
    fastCalls.push({file,args});
    if(file==='reg.exe') return callback(null,registry);
    if(file==='curl.exe') return callback(null,transfer(JSON.stringify(stable)));
    callback(new Error('Unexpected process: '+file));
  };
  assert.equal((await fetchWindowsFast(fastRun,{}))[0].tag_name,'v0.2.5');
  assert.deepEqual(fastCalls.map(call=>call.file),['reg.exe','curl.exe']);
  assert.equal(fastCalls[1].args.at(-1),LATEST);
  assert.equal(fastCalls[1].args[fastCalls[1].args.indexOf('--proxy')+1],'http://127.0.0.1:7890/');
  const direct=await resolveWindowsProxy((_file,_args,_options,callback)=>callback(null,'ProxyEnable REG_DWORD 0x0'),{});
  assert.equal(direct.kind,'direct');
  await assert.rejects(resolveWindowsProxy((_file,_args,_options,callback)=>callback(null,
    'ProxyEnable REG_DWORD 0x0\nAutoConfigURL REG_SZ http://proxy.example/proxy.pac'),{}),/系统代理解析/);
  const old=scriptRelease('0.2.4');
  // A stale /latest response must not tell the user their copy is ahead.
  const cachedCalls=[];
  const staleLatest=(file,args,options,callback)=>{
    if (file==='reg.exe') return callback(null,registry);
    const url=args.at(-1);
    cachedCalls.push(url);
    callback(null,transfer(JSON.stringify(url===LATEST?old:[old,stable])));
  };
  assert.deepEqual(await fetchWindowsFast(staleLatest,{},2000,1000,'0.2.5'),[old,stable]);
  assert.deepEqual(cachedCalls,[LATEST,API]);
  const invalid=[
    {...stable,prerelease:true}, {...stable,draft:true},scriptRelease('0.2.6-beta.1'),
    {...stable,html_url:old.html_url}, {...stable,assets:stable.assets.slice(0,1)},
    {...stable,assets:stable.assets.concat(stable.assets[1])},
    {...stable,assets:[{...stable.assets[0],state:'open'},stable.assets[1]]},
    {...stable,assets:[{...stable.assets[0],browser_download_url:'https://example.invalid/'},stable.assets[1]]}
  ];
  for (const bad of [null,...invalid]) {
    const calls=[];
    const listFallback=(file,args,_options,callback)=>{
      if(file==='reg.exe') return callback(null,registry);
      const url=args.at(-1); calls.push(url);
      if(url===LATEST) return callback(null,transfer(JSON.stringify(bad),bad?200:404));
      callback(null,transfer(JSON.stringify([...invalid,old])));
    };
    assert.deepEqual(await fetchWindowsFast(listFallback,{}),[old]);
    assert.deepEqual(calls,[LATEST,API]);
  }
  let cancelled=false;
  const fallbackCalls=[];
  const fromFeed=(target,status=302,stall=false)=>(file,args,options,callback)=>{
    if(file==='reg.exe') return callback(null,registry);
    const url=args.at(-1);fallbackCalls.push(url);
    if(url===LATEST) {
      if(!stall) return callback(null,transfer('',403));
      options.signal.addEventListener('abort',()=>{cancelled=true;callback(new Error('aborted'));},{once:true});
      return;
    }
    if(url===STABLE) {
      assert.ok(args.includes('--head') && !args.includes('--location'));
      return callback(null,transfer('',status+' '+target));
    }
    if(url===ATOM) return callback(null,transfer(atom(['0.2.6','0.2.5'])));
    callback(new Error('Unexpected source'));
  };
  const winner=await fetchWindowsFast(fromFeed(stable.html_url,302,true),{},2000,10);
  assert.equal(selectAtomRelease(winner.body,'0.2.4',winner.target).latest,'0.2.5');
  assert.ok(cancelled,'A slow primary request was not aborted');
  assert.deepEqual(fallbackCalls,[LATEST,STABLE,ATOM]);
  for(const [target,status] of [[stable.html_url,301],[old.html_url,302],[stable.html_url+'?bad',302],
    ['https://example.invalid/releases/tag/v0.2.5',302],[stable.html_url+'-rc.3',302]]) {
    await assert.rejects(fetchWindowsFast(fromFeed(target,status),{}),/限制/);
  }
  for (const local of ['0.2.5','0.2.6']) {
    // Neither an equal nor a stale feed may be used to claim a failed check succeeded.
    await assert.rejects(checkWindows(local,fromPowerShell),/限制/);
  }
  const noAssets=(_file,args,options,callback)=>{
    if(_file==='reg.exe') return callback(null,registry);
    if(args.at(-1)===LATEST) return callback(null,transfer(JSON.stringify({...stable,assets:[]})));
    if(args.at(-1)===API) return callback(null,transfer('',503));
    fromFeed(stable.html_url)(_file,args,options,callback);
  };
  await assert.rejects(fetchWindowsFast(noAssets,{}),/503/);
  const aborted=[];
  const hanging=(file,args,options,callback)=>{
    if(file==='reg.exe') return callback(null,registry);
    options.signal.addEventListener('abort',()=>aborted.push(args.at(-1)),{once:true});
  };
  await assert.rejects(fetchWindowsFast(hanging,{},80,5),/超时/);
  assert.deepEqual(aborted,[LATEST,STABLE,ATOM]);
  // The backup starts first, but the latest API then explicitly reports an incomplete release.
  let latestReply;
  const lateConflict=(file,args,options,callback)=>{
    if(file==='reg.exe') return callback(null,registry);
    if(args.at(-1)===LATEST) {latestReply=callback;return;}
    if(args.at(-1)===STABLE) {
      latestReply(null,transfer(JSON.stringify({...stable,assets:[]})));
      return callback(null,transfer('','302 '+stable.html_url));
    }
    if(args.at(-1)===ATOM) return setImmediate(()=>callback(null,transfer(atom())));
    if(args.at(-1)===API) return setTimeout(()=>callback(null,transfer('',503)),20);
    callback(new Error('Unexpected request'));
  };
  await assert.rejects(fetchWindowsFast(lateConflict,{},1000,5),/503/);
  const cancelledBackup=[];
  const recover=(file,args,options,callback)=>{
    if(file==='reg.exe') return callback(null,registry);
    const url=args.at(-1);
    if(url===LATEST) {latestReply=callback;return;}
    if(url===ATOM) latestReply(null,transfer(JSON.stringify(stable)));
    options.signal.addEventListener('abort',()=>cancelledBackup.push(url),{once:true});
  };
  assert.deepEqual(await fetchWindowsFast(recover,{},1000,5),[stable]);
  assert.deepEqual(cancelledBackup,[STABLE,ATOM]);
  const proxyFallback=(file,args,_options,callback)=>{
    if(file==='reg.exe') return callback(null,'AutoConfigURL REG_SZ http://proxy.invalid/proxy.pac');
    assert.equal(file,'powershell.exe');
    return callback(null,psOutput(stable));
  };
  assert.deepEqual(await fetchWindowsFast(proxyFallback,{}),[stable]);
  const noCurl=(file,args,_options,callback)=>{
    if(file==='reg.exe') return callback(null,registry);
    if(file==='curl.exe') return callback(new Error('missing curl'));
    assert.equal(file,'powershell.exe');
    callback(null,psOutput(stable));
  };
  assert.deepEqual(await fetchWindowsFast(noCurl,{}),[stable]);
  await assert.rejects(fetchWindowsReleases((_exe,_args,_opts,callback)=>callback(null,'ERROR|HTTP|403\n')),/限制/);
  await assert.rejects(fetchWindowsReleases((_exe,_args,_opts,callback)=>callback(null,'ERROR|TIMEOUT\n')),/超时/);
  if(process.platform==='win32') {
    let proxied=false;
    const server=http.createServer((request,response)=>{
      proxied=request.url==='http://updates.example.invalid/releases';
      response.setHeader('Content-Type','application/json; charset=utf-8');
      response.end(JSON.stringify(payload));
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    try {
      const script=path.resolve(__dirname,'../windows-companion/Get-ReleaseJson.ps1');
      const proxy=`http://127.0.0.1:${server.address().port}`;
      const result=await new Promise((resolve,reject)=>execFile('powershell.exe',[
        '-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',script,
        '-Url','http://updates.example.invalid/releases'
      ],{windowsHide:true,timeout:6000,env:{...process.env,HTTPS_PROXY:proxy,NO_PROXY:''}},
      (error,stdout)=>error?reject(error):resolve(stdout.trim())));
      assert.ok(proxied,'Windows HTTP client must use the configured proxy');
      assert.deepEqual(JSON.parse(Buffer.from(result,'base64').toString('utf8')),payload);
    } finally {server.close();}
  }
  console.log('PASS: release feed, fast proxy/direct checks, API/PowerShell fallback, deadlines and errors');
})().catch(error=>{console.error(error);process.exitCode=1;});
