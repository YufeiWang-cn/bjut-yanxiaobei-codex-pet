'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs/promises');
const {EventEmitter} = require('node:events');
const {createHash} = require('node:crypto');
const {checkRelease,downloadDmg,compare,assetName,RELEASES,electronFetcher} = require('../lib/releases.cjs');
const {UserError} = require('../lib/diagnostics.cjs');

const local='0.3.0-beta.4', version='0.3.0-beta.12', arch='arm64';
const name=assetName(version,arch), url=RELEASES+'/download/v'+version+'/'+name;
const body=Buffer.alloc(80000,7);
const digest=createHash('sha256').update(body).digest('hex');
const sum=digest+'  '+name+'\n';
const cdn='https://release-assets.githubusercontent.com/download?sig=example';
const redirect=location=>new Response(null,{status:302,headers:{location}});
const image=()=>new Response(body,{headers:{'content-length':String(body.length)}});
const entry=(v,chip='arm64')=>{
  const file=assetName(v,chip);
  return {draft:false,prerelease:v.includes('-'),tag_name:'v'+v,html_url:RELEASES+'/tag/v'+v,
    body:'- 新增 [功能](https://example.invalid/)\n- 修复错误\n- 修复错误',
    assets:[file,file+'.sha256'].map(name=>({name,state:'uploaded',browser_download_url:RELEASES+'/download/v'+v+'/'+name}))};
};
const feed=v=>'<feed xmlns="http://www.w3.org/2005/Atom"><id>tag:github.com,2008:'+RELEASES+'</id>'+
  '<entry><link rel="alternate" href="'+RELEASES+'/tag/v'+v+'"/><content type="html">&lt;li&gt;修复周额度&lt;/li&gt;</content></entry></feed>';
const denied=()=>new Response(null,{status:403});
const latest='https://api.github.com/repos/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases/latest';
const listAPI=latest.replace('/latest','?per_page=30');

async function fixture(t) {
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'燕小北 更新 (1)-'));
  t.after(()=>fs.rm(folder,{recursive:true,force:true}));
  const calls=[], progress=[];
  function run(transport,options={}) {
    calls.length=progress.length=0;
    const fetcher=(address,params)=>{
      calls.push(address);
      assert.equal(params.credentials,'omit');
      assert.equal(params.redirect,'manual');
      return transport(address,params);
    };
    return downloadDmg({local,version,arch,folder,fetcher,onProgress:n=>progress.push(n),...options});
  }
  async function reject(handler,error,options) {
    await assert.rejects(run(handler,options),error);
    assert.deepEqual(await fs.readdir(folder),[]);
    assert.ok(!progress.includes(100));
  }
  return {run,reject,calls,progress,folder};
}

test('Mac release versions use numeric beta order and exact bundle names',()=>{
  assert.equal(compare(local,version),-1);
  assert.equal(compare(version,'0.3.0'),-1);
  assert.equal(compare('0.4.0-beta.1','0.3.1'),1);
  assert.equal(compare(version,version),0);
  assert.equal(assetName(version,'x64'),'bjut-yanxiaobei-macos-0.3.0-beta.12-x64.dmg');
  for(const invalid of ['v0.3.0','01.1.1','0.3.0-beta.0','0.3.0\n','0.3.0/../bad','1.2.3-beta.1#','0.3.0-beta.01',{},'1.2.3-beta.999999999']){
    assert.equal(compare(invalid,local),null);
    assert.throws(()=>assetName(invalid,arch),UserError);
  }
  assert.throws(()=>assetName(local,'arm'),UserError);
});

test('RC ordering, channels and numeric revisions apply to API, Atom and downloads',async t=>{
  const rc='0.3.0-rc.1', next='0.3.0-rc.10', stable='0.3.0';
  const order=[local,version,rc,'0.3.0-rc.2',next,stable,'0.4.0-beta.1'];
  for(const [i,a] of order.entries())for(const [j,b] of order.entries())assert.equal(compare(a,b),Math.sign(i-j));
  for(const suffix of ['rc.0','rc.01','rc.-1','rc1','RC.1','rc.123456789','rc.1\n'])assert.equal(compare('0.3.0-'+suffix,rc),null);
  const query=(local,versions)=>checkRelease(local,async()=>Response.json(versions.map(v=>entry(v))),arch);
  assert.equal((await query(local,[rc,version])).latest,rc);
  assert.equal((await query(rc,[next,'0.3.0-rc.2','0.4.0-beta.1'])).latest,next);
  assert.equal((await query(rc,[next,stable])).latest,stable);
  assert.equal((await query(rc,[rc])).status,'current');
  assert.equal((await query(stable,['0.4.0-rc.1'])).status,'no-release');
  const file=assetName(next,arch);
  const fetcher=address=>address.startsWith('https://api.')?denied():
    address.endsWith('.atom')?new Response(feed(next)):
    address.endsWith('.sha256')?new Response(digest+'  '+file+'\n'):image();
  assert.equal((await checkRelease(rc,fetcher,arch)).latest,next);
  const {reject,run,folder}=await fixture(t);
  for(const [source,target] of [[rc,rc],[rc,local],[rc,'0.4.0-beta.1'],[stable,'0.4.0-rc.1']]){
    await reject(assert.fail,UserError,{local:source,version:target});
  }
  assert.equal(await run(fetcher,{local:rc,version:next}),path.join(folder,file));
});

test('published candidates and stable installations select the correct build for both architectures',async()=>{
  const previous = ['0.3.0-rc.1','0.3.0-rc.2'], current = require('../package.json').version;
  const universal = v => {
    const release = entry(v);
    release.assets.push(...entry(v,'x64').assets);
    return release;
  };
  const rows = [...previous.map(universal),universal(current),universal('0.2.12')];
  for(const chip of ['arm64','x64']){
    const query = (local,items=rows) => checkRelease(local,async()=>Response.json(items),chip);
    for (const installed of previous){
      const found = await query(installed);
      assert.equal(found.status,'update');
      assert.equal(found.latest,current);
    }
    assert.equal((await query(current)).status,'current');
    const stable=await query('0.2.12');
    assert.equal(stable.latest,current.includes('-')?'0.2.12':current);
    assert.equal(stable.status,current.includes('-')?'current':'update');
    const staged=[...previous.map(universal),universal('0.3.0-rc.3'),universal('0.2.12')];
    assert.equal((await query('0.2.12',staged)).latest,'0.2.12');
    const published=[...staged,universal('0.3.0')];
    for (const installed of [...previous,'0.3.0-rc.3','0.2.12']){
      const found=await query(installed,published);
      assert.equal(found.latest,'0.3.0');
      assert.equal(found.status,'update');
    }
    const withPreview=[...published,universal('0.4.0-rc.1')];
    assert.equal((await query('0.3.0',[...withPreview,{...universal('0.3.1'),prerelease:true}])).status,'current');
    assert.equal((await query('0.3.0',[...withPreview,universal('0.3.1')])).latest,'0.3.1');
    const now=[...published,universal('0.3.1')];
    for (const installed of [...previous,'0.3.0-rc.3','0.3.0']) {
      const release=await query(installed,now);
      assert.equal(release.status,'update');
      assert.equal(release.latest,'0.3.1');
    }
    assert.equal((await query('0.3.1',now)).status,'current');
    const future=[...now,universal('0.4.0-rc.1')];
    assert.equal((await query('0.3.1',future)).status,'current');
    assert.equal((await query('0.3.0-rc.3',future)).latest,'0.4.0-rc.1');
  }
});

test('one verified release suffices for stable Macs, previews always use the list',async()=>{
  for (const chip of ['arm64','x64']) {
    for (const [installed,expected,address] of [
      ['0.3.0','current',latest],['0.2.12','update',latest],['0.3.0-rc.3','update',listAPI]
    ]) {
      const calls=[];
      const result=await checkRelease(installed,(url,options)=>{
        calls.push([url,options.credentials,options.redirect]);
        const row=entry('0.3.0',chip);
        return Response.json(url===latest?row:[row]);
      },chip);
      assert.equal(result.status,expected);
      assert.equal(result.latest,'0.3.0');
      assert.deepEqual(calls,[[address,'omit','manual']]);
    }
  }
});

test('an unsuitable /latest or failed request falls back to the full list without following redirects',async()=>{
  const good=entry('0.3.2'), other=entry('0.3.2','x64');
  for (const bad of [entry('0.2.12'),entry('1.0.0-rc.1'),other,{...good,draft:true},{...good,prerelease:true},
    {...good,html_url:'https://example.invalid'},{...good,assets:good.assets.slice(0,1)},
    {...good,assets:[...good.assets,good.assets[0]]},
    {...good,assets:good.assets.map(a=>({...a,state:'new'}))},
    {...good,assets:good.assets.map(a=>({...a,browser_download_url:'https://example.invalid'}))},
    {...good,assets:good.assets.map(({name})=>({name}))},[good],redirect(cdn),new Response('bad JSON'),new Response(null,{status:503})]) {
    const calls=[];
    const found=await checkRelease('0.3.0',address=>{
      calls.push(address);
      if (address===latest) return bad instanceof Response?bad:Response.json(bad);
      return Response.json([entry('0.3.1')]);
    },arch);
    assert.deepEqual(calls,[latest,listAPI]);
    assert.equal(found.latest,'0.3.1');
  }
});

test('a stalled request starts the list after 2.5s, then cancels the slower API and speculative feed',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const turn=()=>new Promise(resolve=>setImmediate(resolve));
  for (const winner of [latest,listAPI]) {
    const pending=new Map();
    const result=checkRelease('0.3.0',(address,{signal})=>new Promise(resolve=>{
      pending.set(address,{resolve,signal});
    }),arch);
    t.mock.timers.tick(2499);
    await turn();
    assert.deepEqual([...pending.keys()],[latest]);
    t.mock.timers.tick(1);
    await turn();
    assert.deepEqual([...pending.keys()],[latest,listAPI]);
    t.mock.timers.tick(1500);
    await turn();
    assert.deepEqual([...pending.keys()],[latest,listAPI,RELEASES+'.atom']);
    const row=entry('0.3.1');
    pending.get(winner).resolve(Response.json(winner===latest?row:[row]));
    assert.equal((await result).latest,'0.3.1');
    for (const request of pending.values()) assert.equal(request.signal.aborted,true);
  }
});

test('a concurrent current response waits up to 200ms for a newer verified build from the other API',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const turn=()=>new Promise(resolve=>setImmediate(resolve));
  for(const first of [latest,listAPI]){
    for(const answer of ['update','preview','timeout']){
      const callbacks=new Map();
      const found=checkRelease('0.3.1',(address,{signal})=>new Promise(resolve=>{
        callbacks.set(address,{resolve:row=>resolve(Response.json(address===latest?row:[row])),signal});
      }),arch);
      t.mock.timers.tick(2500);await turn();
      assert.equal(callbacks.size,2);
      const other=callbacks.get(first===latest?listAPI:latest);
      callbacks.get(first).resolve(entry('0.3.1'));await turn();
      t.mock.timers.tick(199);await turn();
      assert.equal(other.signal.aborted,false);
      if(answer==='timeout')t.mock.timers.tick(1);
      else other.resolve(entry(answer==='update'?'0.3.2':'0.3.2-rc.1'));
      const result=await found;
      assert.equal(result.latest,answer==='update'?'0.3.2':'0.3.1');
      assert.equal(other.signal.aborted,true);
    }
  }
});

test('only transient API failures qualify for a background recheck, including incomplete Atom results',async()=>{
  for(const status of [403,429,503]){
    const fetcher=address=>address.endsWith('.atom')?new Response(feed('0.3.2')):new Response(null,{status});
    const result=await checkRelease('0.3.1',fetcher,arch);
    assert.equal(result.status,'partial');
    assert.equal(result.retryable,status===503);
    assert.equal(result.limited,status!==503);
  }
  await assert.rejects(checkRelease('0.3.1',url=>new Response(null,{status:url.endsWith('.atom')?429:503}),arch),
    error=>error.limited===true&&!error.retryable);
});

test('a prefetched Atom result cannot override a verified API result or confirm a stable update',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  for (const status of ['partial','current']) {
    const calls=[], handles={};
    const result=checkRelease('0.3.0',address=>{
      calls.push(address);
      if (address===RELEASES+'.atom') return new Response(feed('0.3.9'));
      return new Promise(resolve=>{handles[address]=resolve;});
    },arch);
    t.mock.timers.tick(2500);
    await new Promise(resolve=>setImmediate(resolve));
    t.mock.timers.tick(1500);
    await new Promise(resolve=>setImmediate(resolve));
    handles[latest](denied());
    handles[listAPI](status==='current'?Response.json([entry('0.3.0')]):denied());
    assert.equal((await result).status,status);
    assert.deepEqual(calls,[latest,listAPI,RELEASES+'.atom']);
  }
});

test('release selection filters architecture, incomplete assets, drafts, unrelated projects and preview channels',async()=>{
  const unfinished=entry('2.3.4'); unfinished.assets[1].state='new';
  const missing=entry('3.0.0'); missing.assets.pop();
  const duplicate=entry('3.1.0'); duplicate.assets.push(duplicate.assets[0]);
  const wrong=entry('3.2.0'); wrong.assets[1].browser_download_url='https://other.invalid';
  const list=[entry('0.3.0-beta.5'),entry(version),entry('1.0.0','x64'),entry('0.2.12'),{...entry('1.0.1'),draft:true},
    {...entry('2.0.0'),html_url:RELEASES.replace('github.com','other.invalid')+'/tag/v2.0.0'},missing,unfinished,duplicate,wrong];
  const query=(local,arch,rows=list)=>checkRelease(local,async address=>{
    if (address===latest) return new Response(null,{status:404});
    assert.equal(address,listAPI);
    return Response.json(rows);
  },arch);
  assert.deepEqual(await query(local,'arm64'),{latest:version,summary:'新增 功能\n修复错误',link:RELEASES+'/tag/v'+version,status:'update'});
  assert.equal((await query(local,'x64')).latest,'1.0.0');
  assert.equal((await query('0.2.12','arm64')).status,'current');
  assert.equal((await query('0.3.0','arm64')).status,'ahead');
  assert.equal((await query(local,arch,[entry('0.3.0')])).latest,'0.3.0');
  assert.equal((await query(local,arch,[missing,unfinished,duplicate,wrong])).status,'no-release');
  assert.equal((await query('0.2.12',arch,[entry(version),{...entry('1.0.0'),prerelease:true}])).status,'no-release');
});

test('Windows and macOS show the same five changes and the complete repair warning via API and Atom',async()=>{
  for (const {markdown,html,expected} of require('./release-summary.json')) {
    const encoded = html.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    const xml = feed(version).replace(/(<content type="html">).*?(<\/content>)/, (_,open,close)=>open+encoded+close);
    const stableResult = await checkRelease('0.3.1',async address=>{
      assert.equal(address,latest);
      return Response.json({...entry('0.3.2'),body:markdown});
    },arch);
    const previewResult = await checkRelease(local,async address=>{
      assert.equal(address,listAPI);
      return Response.json([{...entry(version),body:markdown}]);
    },arch);
    const atomResult = await checkRelease(local,async address=>{
      if(address===latest || address===listAPI)return denied();
      if(address===RELEASES+'.atom')return new Response(xml);
      if(address===url+'.sha256')return new Response(sum);
      assert.equal(address,url);
      return image();
    },arch);
    for(const result of [stableResult,previewResult,atomResult]){
      assert.equal(result.status,'update');
      assert.deepEqual(result.summary.split('\n'),expected);
    }
  }
});

test('rate-limited API uses Atom only after confirming the matching checksum and DMG',async()=>{
  const calls=[];
  const fallback=(v,probe)=>(address,params)=>{
    calls.push([address,params.method]);
    if(address.startsWith('https://api.github.com/'))return denied();
    if(address===RELEASES+'.atom')return new Response(feed(v));
    return probe(address,params);
  };
  const result=await checkRelease(local,fallback(version,address=>address===url+'.sha256'?new Response(sum):image()),arch);
  assert.equal(result.status,'update');
  assert.equal(result.summary,'修复周额度');
  assert.deepEqual(calls.slice(2),[[url+'.sha256','GET'],[url,'HEAD']]);
  for(const response of [await checkRelease(local,fallback(local),arch),
    await checkRelease('0.3.0',fallback(version),arch),
    await checkRelease(local,fallback(version,denied),arch),
    await checkRelease(local,fallback(version,()=>new Response(sum.replace(name,'other'))),arch)]){
    assert.equal(response.status,'partial');
    assert.match(response.summary,/暂时限制/);
  }
  calls.length=0;
  const stable=await checkRelease('0.3.0',fallback('0.3.1'),arch);
  assert.equal(stable.status,'partial');
  assert.equal(stable.latest,'0.3.1');
  assert.equal(calls.length,2,'a stable app cannot confirm the release channel through Atom');
  assert.deepEqual(calls,[[latest,'GET'],[RELEASES+'.atom','GET']]);
  await assert.rejects(checkRelease(local,denied,arch),/限制/);
  await assert.rejects(checkRelease(local,()=>{ throw new Error('PRIVATE_USER'); },arch),error=>error instanceof UserError && !error.message.includes('PRIVATE_USER'));
});

test('verified Mac download follows only GitHub asset hosts and reports progress after verification',async t=>{
  const {run,calls,folder,progress}=await fixture(t);
  const target=await run(address=>address===url+'.sha256'?new Response(sum):address===url?redirect(cdn):image());
  assert.equal(target,path.join(folder,name));
  assert.deepEqual(await fs.readdir(folder),[name]);
  assert.deepEqual(await fs.readFile(target),body);
  assert.deepEqual(calls,[url+'.sha256',url,cdn]);
  assert.equal(progress[0],0);
  assert.ok(progress.includes(99));
  assert.equal(progress.at(-1),100);
  await assert.rejects(run(()=>new Response('wrong')),/目录/);
  assert.deepEqual(await fs.readFile(target),body);
});

test('rejects invalid manifest, digest, redirect, missing and oversized images without partial files',async t=>{
  const {reject,calls}=await fixture(t);
  for(const bad of [sum+sum, sum.slice(1),sum.replace(name,'other.dmg'),sum.replace(name,'dir/'+name),'x'.repeat(4100)]){
    await reject(()=>new Response(bad),UserError);
    assert.deepEqual(calls,[url+'.sha256']);
  }
  for(const bad of ['http://release-assets.githubusercontent.com/package',cdn.replace('.com/', '.com.invalid/'),
    'https://other@objects.githubusercontent.com/asset','https://objects.githubusercontent.com:5000/package','/another']){
    await reject(()=>redirect(bad),/下载地址/);
    assert.deepEqual(calls,[url+'.sha256']);
  }
  for(const bad of [()=>new Response(body.subarray(0,40)),()=>new Response(null,{status:404}),
    ()=>new Response(body,{headers:{'content-length':'500000000'}}),()=>new Response(body,{status:206}),
    ()=>redirect(cdn)]){
    await reject(address=>address===url+'.sha256'?new Response(sum):bad(),UserError);
  }
  for(const input of [{version:local},{version:'0.3.0/../bad'},{local:'0.2.12'}]){
    await reject(()=>new Response(sum),UserError,input);
    assert.equal(calls.length,0);
  }
});

test('Mac downloads clean up cancellation and retry a truncated stream from the release URL',async t=>{
  const {run,reject,calls,progress}=await fixture(t);
  const stop=new AbortController();
  await reject(address=>address===url+'.sha256'?new Response(sum):image(),/取消/,
    {signal:stop.signal,onProgress:n=>{if(n>0)stop.abort();}});
  await reject(()=>new Response(sum),/取消/,{signal:stop.signal});
  assert.equal(calls.length,0);
  let first=true;
  const target=await run(address=>{
    if(address===url+'.sha256')return new Response(sum);
    if(first){first=false;return new Response('cut',{headers:{'content-length':'300'}});}
    return new Response(body);
  });
  assert.deepEqual(await fs.readFile(target),body);
  assert.deepEqual(calls,[url+'.sha256',url,url]);
  assert.ok(progress.at(-1)===100);
});

test('Electron request adapter handles redirect events and preserves the system network stack',async t=>{
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'mac-electron-'));
  t.after(()=>fs.rm(folder,{recursive:true,force:true}));
  const addresses=[];
  const fetcher=electronFetcher({request(options){
    const req=new EventEmitter();
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'manual');
    addresses.push(options.url);
    req.setHeader=()=>{};
    req.abort=()=>req.emit('close');
    req.end=()=>{
      if(options.url===url)return req.emit('redirect',302,'GET',cdn,{});
      const data=options.url===cdn?body:Buffer.from(sum);
      const message=new EventEmitter();
      message.statusCode=200;
      message.headers={'content-length':[String(data.length)]};
      req.emit('response',message);
      message.emit('data',data);
      message.emit('end');
    };
    return req;
  }});
  await downloadDmg({folder,fetcher,version,local,arch});
  assert.deepEqual(addresses,[url+'.sha256',url,cdn]);
});

test('cancellation interrupts a stalled transfer and never overwrites a concurrent target',async t=>{
  const {reject,run,folder}=await fixture(t);
  const stop = new AbortController();
  await reject(address=>{
    if (address===url+'.sha256') return new Response(sum);
    setImmediate(()=>stop.abort());
    return new Promise(()=>{});
  },/取消/,{signal:stop.signal});
  const target=path.join(folder,name);
  await assert.rejects(run(async address=>{
    if(address===url+'.sha256')return new Response(sum);
    await fs.writeFile(target,'private');
    return image();
  }),UserError);
  assert.deepEqual(await fs.readdir(folder),[name]);
  assert.equal(await fs.readFile(target,'utf8'),'private');
});

test('Linux requires both official uploaded files for this architecture and honors the release channel and language',async()=>{
  const platform='linux';
  const published=(v,chip)=>{
    const file=assetName(v,chip,platform);
    assert.equal(file,'bjut-yanxiaobei-linux-'+v+'-'+chip+'.tar.gz');
    return {...entry(v,chip),body:'- 修复界面\n\n## English\n- Fix panel layout',
      assets:[file,file+'.sha256'].map(name=>({name,state:'uploaded',browser_download_url:RELEASES+'/download/v'+v+'/'+name}))};
  };
  assert.throws(()=>assetName('0.4.0','ia32',platform));
  for(const chip of ['x64','arm64']){
    const row=published('0.4.0',chip),other=published('0.4.1',chip==='arm64'?'x64':'arm64');
    const query=(item,language='en')=>checkRelease('0.3.3',async url=>{
      assert.ok([latest,listAPI].includes(url));
      return Response.json(url===latest?item:[item]);
    },chip,{platform,language});
    const result=await query(row);
    assert.equal(result.status,'update');
    assert.equal(result.link,row.html_url);
    assert.equal(result.summary,'Fix panel layout');
    assert.equal((await query(row,'zh-CN')).summary,'修复界面');
    for(const unsuitable of [other,entry('0.4.2',chip),published('0.5.0-rc.1',chip),
      {...row,assets:row.assets.slice(0,1)}, {...row,assets:[...row.assets,row.assets[0]]},
      {...row,assets:[row.assets[0],{...row.assets[1],state:'uploading'}]},
      {...row,assets:[row.assets[0],{...row.assets[1],browser_download_url:'https://example.invalid/'}]}]){
      const absent=await query(unsuitable);
      assert.equal(absent.status,'no-release');
      assert.match(absent.summary,/Linux/);
      assert.doesNotMatch(absent.summary,/\p{Script=Han}/u);
    }
    const partial=await checkRelease('0.3.3',async url=>url.endsWith('.atom')?new Response(feed('0.4.0')):denied(),chip,{platform,language:'en'});
    assert.equal(partial.status,'partial');
    assert.match(partial.summary,/Linux/);
    assert.doesNotMatch(partial.summary,/\p{Script=Han}/u);
  }
});
