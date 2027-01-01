'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const {setTimeout: delay} = require('node:timers/promises');
const {PassThrough} = require('node:stream');
const {translate}=require('../ui/locale.js');
const {UserError, actionError} = require('./diagnostics.cjs');

const project = 'YufeiWang-cn/bjut-yanxiaobei-codex-pet';
const RELEASES = 'https://github.com/'+project+'/releases';
const apiRoot = 'https://api.github.com/repos/'+project+'/releases';
const api = apiRoot+'?per_page=30';
const latest = apiRoot+'/latest';
const feed = RELEASES+'.atom';
const tag = RELEASES+'/tag/v';
const cdn = new Set(['release-assets.githubusercontent.com','objects.githubusercontent.com']);
const metadataLimit = 1024 * 1024;
const dmgLimit = 384 * 1024 * 1024;

const {parse,compare,eligible}=require('./version.cjs');
function assetName(version,arch=process.arch,platform='darwin') {
  if(platform==='linux'){
    if(!parse(version)||!['arm64','x64'].includes(arch))throw new UserError('版本号或 Linux 架构无效。请核对安装包。');
    return 'bjut-yanxiaobei-linux-'+version+'-'+arch+'.tar.gz';
  }
  if (!parse(version) || !['arm64','x64'].includes(arch)) throw new UserError('版本号或 Mac 芯片架构无效。请核对安装包。');
  return 'bjut-yanxiaobei-macos-'+version+'-'+arch+'.dmg';
}
const assetURL = (version,name)=>RELEASES+'/download/v'+version+'/'+name;

// The same runtime file ships in source ZIPs and in the installed app's
// Resources directory. Load it only when a release has passed channel/asset checks.
function notes(body, atom, language) {
  const root = process.versions.electron && require('electron').app.isPackaged
    ? process.resourcesPath : path.join(__dirname, '..');
  const summary=require(path.join(root,'runtime','update-check.js')).summarizeReleaseNotes(body,atom,language);
  return summary==='此版本没有填写更新说明。'?translate(language,summary):summary;
}

// Electron's manual redirects are surfaced before a new request is sent.
// Do not forward cookies, credentials or arbitrary headers to a CDN.
function electronFetcher(net) {
  return (url,{method,signal,headers})=>new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const req = net.request({url,method,redirect:'manual',credentials:'omit',useSessionCookies:false,cache:'no-store'});
    for (const [key,value] of Object.entries(headers)) req.setHeader(key,value);
    const stop = ()=>{ reject(signal.reason); req.abort(); };
    signal.addEventListener('abort',stop,{once:true});
    req.once('close',()=>signal.removeEventListener('abort',stop));
    req.on('error',reject);
    req.once('login',(_info,respond)=>respond());
    req.once('redirect',(status,_method,location)=>{
      resolve({status,headers:new Headers({location})});
      req.abort();
    });
    req.once('response',res=>{
      const body = new PassThrough();
      // Some Electron versions document only the event-based response API.
      // Subscribe to end/error before data, including for aborted HEAD/HTTP errors.
      body.on('error',()=>{});
      res.on('error',error=>body.destroy(error));
      res.once('aborted',()=>body.destroy(new Temporary('下载中断，请检查网络后重试。')));
      res.once('end',()=>body.end());
      res.on('data',chunk=>{
        if (!body.write(chunk) && res.pause) {
          res.pause();
          body.once('drain',()=>res.resume());
        }
      });
      try {
        const fields = new Headers();
        for (const [key,values] of Object.entries(res.headers)) {
          for (const item of [].concat(values)) fields.append(key,item);
        }
        resolve({status:res.statusCode,headers:fields,body});
      } catch (error) { reject(error); req.abort(); }
    });
    req.end();
  });
}

class Temporary extends UserError { retryable = true; }
class Limited extends UserError { limited = true; }
function checkStatus(status) {
  if (status===403 || status===429) throw new Limited('GitHub 暂时限制了更新查询，请稍后重试。');
  if (status===404) throw new UserError('未找到当前架构的更新文件，请在发布页核对。');
  if (status>=500 || status===408) throw new Temporary('GitHub 暂时无法响应，请稍后重试。');
  if (status!==200) throw new UserError('GitHub 返回的更新文件不完整，请稍后重试。');
}
function redirect(location) {
  let url;
  try { url = new URL(location); } catch {}
  if (!url || url.protocol!=='https:' || !cdn.has(url.hostname) || url.port || url.username || url.password || url.hash)
    throw new UserError('下载地址异常，已停止更新。');
  return url.href;
}

async function transfer(fetcher,url,{signal,timeout=5000,method='GET',write,limit=metadataLimit,accept='application/octet-stream'}={}) {
  signal?.throwIfAborted();
  const controller = new AbortController();
  const cancel = ()=>controller.abort(signal.reason);
  signal?.addEventListener('abort',cancel,{once:true});
  const timedOut = ()=>controller.abort(new Temporary('连接 GitHub 超时，请检查网络和系统代理。'));
  const deadline = setTimeout(timedOut,timeout);
  const idle = setTimeout(timedOut,30000);
  const operation = async()=>{
    const headers = {'User-Agent':process.platform==='linux'?'BJUT-YanXiaoBei-Linux':'BJUT-YanXiaoBei-macOS','Accept':accept};
    let res;
    for (let n=0;;n++) {
      res = await fetcher(url,{signal:controller.signal,headers,method,redirect:'manual',credentials:'omit',cache:'no-store'});
      controller.signal.throwIfAborted();
      if (res.redirected || (res.url && res.url!==url)) throw new UserError('检测到未经核对的下载地址，已停止更新。');
      if (![301,302,303,307,308].includes(res.status)) break;
      if (n>=2 || url===api || url===latest || url===feed) throw new UserError('GitHub 跳转异常，请稍后重试。');
      url = redirect(res.headers.get('location'));
    }
    checkStatus(res.status);
    const raw = res.headers.get('content-length'), encoded = res.headers.get('content-encoding');
    const size = raw==null || (encoded && encoded!=='identity') ? null : Number(raw);
    if (res.headers.get('content-range') || (size!==null && (!Number.isSafeInteger(size) || size<=0 || size>limit)))
      throw new UserError('更新文件大小异常，已停止下载。');
    if (method==='HEAD') return;
    let total = 0;
    const chunks = [];
    for await (const chunk of res.body) {
      controller.signal.throwIfAborted();
      idle.refresh();
      total += chunk.byteLength;
      if (total>limit || (size!==null && total>size)) throw new UserError('更新文件超出预期大小，已停止下载。');
      if (write) await write(chunk,total,size);
      else chunks.push(chunk);
    }
    if (!total || (size!==null && size!==total)) throw new Temporary('下载中断，请检查网络后重试。');
    if (!write) return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
  };
  try {
    const stopped = new Promise((_,reject)=>controller.signal.addEventListener('abort',()=>reject(controller.signal.reason),{once:true}));
    return await Promise.race([operation(),stopped]);
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof UserError) throw error;
    if (['EACCES','EPERM','EROFS','ENOSPC'].includes(error?.code)) throw new UserError(actionError(error));
    throw new Temporary('无法获取 GitHub 更新，请检查网络或系统代理。');
  } finally {
    clearTimeout(deadline);
    clearTimeout(idle);
    signal?.removeEventListener('abort',cancel);
    controller.abort();
  }
}

function fromAPI(items,local,arch,single,{platform,language}) {
  if (!Array.isArray(items)) throw new UserError('发布列表格式错误。');
  let best;
  for (const item of items) {
    if (!item || item.draft!==false || typeof item.tag_name!=='string' || !item.tag_name.startsWith('v') ||
        !Array.isArray(item.assets) || (item.prerelease!==false && !local.includes('-'))) continue;
    const version = item.tag_name.slice(1);
    if (!eligible(version,local) || item.html_url!==tag+version || (best && compare(version,best.latest)<=0)) continue;
    const file = assetName(version,arch,platform);
    const strict = single || platform==='linux';
    if (![file,file+'.sha256'].every(name=>{
      const found = item.assets.filter(a=>a?.name===name);
      return found.length===1 && (found[0].state==='uploaded' || (!strict && !found[0].state)) &&
        (found[0].browser_download_url===assetURL(version,name) || (!strict && !found[0].browser_download_url));
    })) continue;
    best = {latest:version,link:tag+version,summary:notes(item.body,false,language)};
  }
  if (!best) return {status:'no-release',link:RELEASES,summary:translate(language,platform==='linux'?'暂未找到适用于此 Linux 的发布包。':'暂未找到适用于此 Mac 的发布包。')};
  const diff = compare(best.latest,local);
  return {...best,status:diff>0?'update':diff<0?'ahead':'current'};
}

async function checksum(fetcher,version,name,signal,timeout=15000) {
  const text = await transfer(fetcher,assetURL(version,name+'.sha256'),{signal,timeout,limit:4096});
  const match = /^([a-fA-F0-9]{64}) [ *]([^\r\n]+)(?:\r?\n)?$/.exec(text);
  if (!match || match[2]!==name) throw new UserError('校验文件无效，已停止更新。请核对发布页。');
  return match[1].toLowerCase();
}

async function checkAPI(local,fetcher,arch,signal,options) {
  const deadline = performance.now()+8000;
  const load = async url=>{
    const body = await transfer(fetcher,url,{signal,timeout:Math.max(1,deadline-performance.now()),accept:'application/vnd.github+json'});
    const data = JSON.parse(body);
    return fromAPI(url===latest?[data]:data,local,arch,url===latest,options);
  };
  if (local.includes('-')) return load(api);

  // Only a verified current or newer build can finish the check early.
  const usable = result=>result?.status==='current' || result?.status==='update';
  const single = load(latest).catch(error=>({error}));
  let timer;
  const slow = new Promise(resolve=>{ timer = setTimeout(resolve,2500); });
  const first = await Promise.race([single,slow]);
  clearTimeout(timer);
  if (usable(first)) return first;
  if (first?.error instanceof Limited) throw first.error;
  if (first) return load(api);

  const list = load(api).catch(error=>({error}));
  const winner = await Promise.race([single,list]);
  // The endpoints can refresh a few milliseconds apart. Only wait for a
  // peer that's already running, and only before reporting "up to date".
  if (winner.status==='current') {
    let grace;
    try {
      const responses=await Promise.race([Promise.all([single,list]),
        new Promise(resolve=>{grace=setTimeout(resolve,200);})]);
      return responses?.find(value=>value.status==='update') || winner;
    } finally { clearTimeout(grace); }
  }
  if (usable(winner)) return winner;
  const [one,all] = await Promise.all([single,list]);
  if (usable(one)) return one;
  if (one.error instanceof Limited && all.error) throw one.error;
  if (all.error) throw all.error;
  return all;
}

async function checkRelease(local,fetcher,arch=process.arch,{platform='darwin',language='zh-CN'}={}) {
  assetName(local,arch,platform);
  const controller = new AbortController();
  const {signal} = controller;
  let atom,xml,failure;
  // Prefetch on an unusually slow connection. An API result always takes priority.
  const readFeed = ()=>atom ??= transfer(fetcher,feed,{signal,accept:'application/atom+xml',timeout:5000}).catch(error=>error);
  const timer = setTimeout(readFeed,4000);
  try {
    return await checkAPI(local,fetcher,arch,signal,{platform,language});
  } catch (error) {
    failure = error instanceof UserError ? error : new UserError('发布列表格式错误。');
    xml = await readFeed();
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
  // Atom contains no attachment or prerelease metadata. Only offer a higher
  // version to a preview installation after probing both fixed release URLs.
  if (xml instanceof Limited) throw xml;
  if (typeof xml!=='string') throw failure;
  try {
    if (!xml.includes('<id>tag:github.com,2008:'+RELEASES+'</id>') || !/<feed\b[^>]*xmlns="http:\/\/www\.w3\.org\/2005\/Atom"/.test(xml))
      throw failure;
    let best;
    for (const entry of xml.match(/<entry\b[^>]*>[\s\S]*?<\/entry>/g)||[]) {
      const link = /<link\b[^>]*\bhref="([^"]+)"/.exec(entry)?.[1];
      if (!link?.startsWith(tag)) continue;
      const version = link.slice(tag.length);
      if (!eligible(version,local) || (best && compare(version,best.latest)<=0)) continue;
      const body = /<content\b[^>]*>([\s\S]*?)<\/content>/.exec(entry)?.[1];
      best = {latest:version,link:tag+version,summary:notes(body,true,language)};
    }
    if (best && local.includes('-') && compare(best.latest,local)>0) {
      const name = assetName(best.latest,arch,platform);
      try {
        await checksum(fetcher,best.latest,name,undefined,4500);
        await transfer(fetcher,assetURL(best.latest,name),{method:'HEAD',limit:dmgLimit,timeout:4500});
        return {...best,status:'update'};
      } catch (error) {
        if (error instanceof Limited) failure=error;
      }
    }
    return {status:'partial',link:RELEASES,latest:best?.latest,retryable:failure instanceof Temporary,limited:failure instanceof Limited,
      summary:translate(language,failure.message)+' '+translate(language,platform==='linux'?'未能核实完整的 Linux 发布列表。':'未能核实完整的 Mac 发布列表。')};
  } catch { throw failure; }
}

async function downloadDmg({local,version,arch=process.arch,folder,fetcher,signal,onProgress=()=>{}}) {
  const name = assetName(version,arch);
  if (!parse(local) || !eligible(version,local) || compare(version,local)<=0)
    throw new UserError('目标版本不适用，已停止更新。');
  if (typeof folder!=='string' || !path.isAbsolute(folder)) throw new UserError('更新目录无效。');
  const target = path.join(folder,name);
  const partial = path.join(folder,crypto.randomUUID()+'.part');
  let owned = false, linked = false;
  try {
    signal?.throwIfAborted();
    const stat = await fs.lstat(folder);
    if (!stat.isDirectory() || stat.isSymbolicLink() || (await fs.readdir(folder)).length)
      throw new UserError('更新目录不为空或不可用，已停止更新。');
    onProgress(0);
    const expected = await checksum(fetcher,version,name,signal);
    for (let attempt=0;;attempt++) {
      signal?.throwIfAborted();
      const file = await fs.open(partial,'wx',0o600);
      owned = true;
      const digest = crypto.createHash('sha256');
      let progress = 0;
      try {
        await transfer(fetcher,assetURL(version,name),{
          signal,timeout:600000,limit:dmgLimit,
          async write(chunk,total,size) {
            await file.writeFile(chunk);
            digest.update(chunk);
            const percent = size ? Math.floor(99*total/size) : 0;
            if (percent>progress) onProgress(progress=percent);
          },
        });
        if (digest.digest('hex')!==expected) throw new UserError('安装包 SHA256 校验失败，已停止更新。请重新下载。');
        break;
      } catch (error) {
        if (attempt || !(error instanceof Temporary) || signal?.aborted) throw error;
      } finally { await file.close(); }
      await fs.unlink(partial);
      owned = false;
      onProgress(0);
      await delay(500,undefined,{signal});
    }
    signal?.throwIfAborted();
    // An exclusive hard link commits the complete image without replacing an
    // unexpected existing file in the private working directory.
    await fs.link(partial,target);
    linked = true;
    signal?.throwIfAborted();
    onProgress(100);
    return target;
  } catch (error) {
    if (linked) await fs.unlink(target).catch(()=>{});
    if (signal?.aborted) throw new UserError('已取消下载。');
    if (error instanceof UserError) throw error;
    throw new UserError(actionError(error,'不能保存更新，请检查临时目录或磁盘空间。'));
  } finally {
    if (owned) await fs.unlink(partial).catch(()=>{});
  }
}

module.exports={checkRelease,downloadDmg,compare,assetName,RELEASES,electronFetcher};
