'use strict';
const https = require('node:https');
const {execFile} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const API = 'https://api.github.com/repos/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases?per_page=30';
const RELEASES = 'https://github.com/YufeiWang-cn/bjut-yanxiaobei-codex-pet/releases';
const ATOM = RELEASES + '.atom';
const LATEST = API.split('?')[0] + '/latest';
const STABLE = RELEASES + '/latest';
const REQUEST_DEADLINE_MS = 5000;
const WINDOWS_DEADLINE_MS = 8000;
const MANUAL_DEADLINE_MS = 12000;
const BACKUP_DELAY_MS = 2500;
const WINDOWS_PROXY_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings';
function releaseDownload(remote, platform) {
  if (!version(remote) || !/^(?:windows|macos|native)$/.test(platform)) throw new Error('下载版本或平台无效');
  return `${RELEASES}/download/v${remote}/bjut-yanxiaobei-${platform}.zip`;
}
function version(value) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(value || '').trim());
  return match ? match.slice(1).map(Number) : null;
}
function compare(a, b) {
  const x = version(a), y = version(b);
  if (!x || !y) return null;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
  return 0;
}
// Keep the CLI wire format ASCII so Windows PowerShell 5.1 can parse it even
// when launched with a legacy console code page. The in-process Mac API keeps Unicode.
function asciiJSON(value) {
  return JSON.stringify(value).replace(/[\u007f-\uffff]/g,
    char => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'));
}
// Shared by the script updater and the Mac application. Only return bounded
// plain text. An Atom content element has one extra layer of XML escaping.
// An English section is optional. Do not mix the two lists or translate user text.
function releaseSection(body, language) {
  const headings = [...body.matchAll(/^ {0,3}(#{1,6})[ \t]+([^\n]+)|<h([1-6])\b[^>]*>(.*?)<\/h\3>/gim)];
  const title = h => (h[2] || h[4] || '').replace(/<[^>]*>/g, '').trim();
  const level = h => h[1]?.length ?? Number(h[3]);
  const start = headings.find(h => /^(?:English(?: Release Notes)?|EN)$/i.test(title(h)));
  if (!start) return body;
  const before = body.slice(0,start.index).trim();
  const end = headings.find(h => h.index > start.index && level(h) <= level(start));
  const english = body.slice(start.index + start[0].length, end?.index).trim();
  return language === 'en' && english ? english : before || english || body;
}
function summarizeReleaseNotes(value, atom = false, language = process.env.YANXIAOBEI_LANGUAGE) {
  const input = typeof value === 'string' ? value : '';
  const content = releaseSection((atom ? decodeEntities(input) : input).slice(0, 16384), language)
    .replace(/<\/?(?:p|li|h[1-6]|ul|div|br)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/\[([^\]\n]+)\]\([^)]*\)/g, '$1');
  const lines = new Set(), changes = [];
  for (const raw of decodeEntities(content).split('\n')) {
    let line = raw.replace(/[*~`]/g, '').replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ')
      .replace(/^[ #>•-]+/, '').replace(/^\d+[.)、](?!\d)\s*/, '').trim();
    if (!line || /^https?:\/\/|^(?:更新内容|更新日志|下载|安装|附件|校验|changelog|assets)\s*[:：]?$/i.test(line)) continue;
    if (line.length > 90) line = line.slice(0, /[\uD800-\uDBFF]/.test(line[88]) ? 88 : 89) + '…';
    if (lines.has(line)) continue;
    lines.add(line);
    if (/^(?:修复|新增|优化|改进|增加|支持|调整|解决|feat|fix|perf|improve|add\b)/i.test(line))
      changes.push(line);
    if (changes.length === 5) break;
  }
  return (changes.length ? changes : [...lines].slice(0, 5)).join('\n') || (language==='en'?'No release notes were provided.':'此版本没有填写更新说明。');
}
function selectRelease(items, local) {
  if (!Array.isArray(items)) throw new Error('发布列表格式错误');
  const releases = items.filter(r => r && !r.draft && !r.prerelease && version(r.tag_name) &&
    Array.isArray(r.assets) && r.assets.some(a => /^bjut-yanxiaobei-(?:native|windows|macos)\.zip$/.test(a.name || '')) &&
    /^https:\/\/github\.com\/YufeiWang-cn\/bjut-yanxiaobei-codex-pet\/releases\/tag\/v?\d+\.\d+\.\d+$/.test(r.html_url || ''));
  releases.sort((a, b) => compare(b.tag_name, a.tag_name));
  const latest = releases[0];
  if (!latest) return {status:'no-release',local,link:RELEASES};
  const remote = latest.tag_name.replace(/^v/, '');
  const difference = compare(remote, local);
  return {status:difference > 0 ? 'update' : difference < 0 ? 'ahead' : 'current',local,latest:remote,
    link:latest.html_url,
    summary:summarizeReleaseNotes(latest.body),
    downloads:{windows:releaseDownload(remote,'windows'),macos:releaseDownload(remote,'macos'),native:releaseDownload(remote,'native')}};
}
function decodeEntities(value) {
  return value.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos|nbsp);/gi,(entity,name) => {
    if (name[0] === '#') {
      const number=name[1].toLowerCase()==='x' ? parseInt(name.slice(2),16) : Number(name.slice(1));
      return number > 0 && number <= 0x10ffff && !(number >= 0xd800 && number <= 0xdfff)
        ? String.fromCodePoint(number) : '';
    }
    return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '}[name.toLowerCase()];
  });
}
function selectAtomRelease(xml, local, stableLink) {
  if (typeof xml !== 'string' || xml.length > 512*1024 ||
      !/<feed\b[^>]*xmlns="http:\/\/www\.w3\.org\/2005\/Atom"/.test(xml) ||
      !xml.includes('<id>tag:github.com,2008:'+RELEASES+'</id>')) throw new Error('发布订阅格式错误');
  const candidates=[];
  for (const entry of xml.match(/<entry\b[^>]*>[\s\S]*?<\/entry>/g) || []) {
    const links=entry.match(/<link\b[^>]*\/?\s*>/g) || [];
    const link=links.map(tag=>/\bhref="([^"]+)"/.exec(tag)?.[1]).find(url=>
      /^https:\/\/github\.com\/YufeiWang-cn\/bjut-yanxiaobei-codex-pet\/releases\/tag\/v?\d+\.\d+\.\d+$/.test(url || ''));
    if (!link || (stableLink && link !== stableLink)) continue;
    const tag=link.slice(link.lastIndexOf('/')+1);
    const content=/<content\b[^>]*type="html"[^>]*>([\s\S]*?)<\/content>/.exec(entry)?.[1] || '';
    candidates.push({tag,link,summary:summarizeReleaseNotes(content,true)});
  }
  candidates.sort((a,b)=>compare(b.tag,a.tag));
  if (!candidates.length) return {status:'no-release',local,link:RELEASES};
  const latest=candidates[0],remote=latest.tag.replace(/^v/,'');
  const difference=compare(remote,local);
  return {status:difference > 0 ? 'update' : difference < 0 ? 'ahead' : 'current',
    local,latest:remote,link:latest.link,summary:latest.summary,
    downloads:{windows:releaseDownload(remote,'windows'),macos:releaseDownload(remote,'macos'),native:releaseDownload(remote,'native')}};
}
function fetchReleases(get = https.get, deadlineMs = REQUEST_DEADLINE_MS) {
  return new Promise((resolve,reject) => {
    let req, finished = false;
    const settle = (error, value) => {
      if (finished) return;
      finished = true;
      clearTimeout(deadline);
      if (error) reject(error); else resolve(value);
    };
    // A socket timeout alone does not cover DNS resolution or connection setup.
    const deadline = setTimeout(() => {
      if (req) req.destroy();
      settle(new Error('连接 GitHub 超时；请检查网络或代理设置'));
    }, deadlineMs);
    try {
      req = get(API,{headers:{'User-Agent':'BJUT-YanXiaoBei-update-check','Accept':'application/vnd.github+json'},timeout:deadlineMs},res => {
        if (res.statusCode !== 200) {
          res.resume();
          settle(new Error(res.statusCode === 403 || res.statusCode === 429
            ? 'GitHub 暂时限制了更新查询，请稍后重试' : 'GitHub 返回 HTTP '+res.statusCode));
          return;
        }
        let body='';
        res.setEncoding('utf8');
        res.on('data',part=>{
          body+=part;
          if(body.length>512*1024) { req.destroy(); settle(new Error('发布列表响应过大')); }
        });
        res.on('end',()=>{try{settle(null,JSON.parse(body));}catch{settle(new Error('发布列表无效'));}});
        res.on('error',()=>settle(new Error('读取 GitHub 响应失败')));
      });
      req.on('timeout',()=>{req.destroy();settle(new Error('连接 GitHub 超时；请检查网络或代理设置'));});
      req.on('error',()=>settle(new Error('无法连接 GitHub；请检查网络或代理设置')));
    } catch { settle(new Error('无法发起 GitHub 更新查询')); }
  });
}
async function check(local, get) { if (!version(local)) throw new Error('本地版本号无效');return selectRelease(await fetchReleases(get),local); }
async function fetchBodyWithFetch(fetcher, url, deadlineMs, accept) {
  const controller = new AbortController();
  let timer, expired=false;
  const timedOut = new Promise((_,reject) => {
    timer = setTimeout(() => {expired=true;controller.abort();reject(new Error('连接 GitHub 超时；请检查系统代理是否可用'));},deadlineMs);
  });
  const request = async () => {
    const response = await fetcher(url,{headers:{'User-Agent':'BJUT-YanXiaoBei-update-check','Accept':accept},signal:controller.signal,cache:'no-store'});
    if (!response.ok) throw new Error(response.status === 403 || response.status === 429
      ? 'GitHub 暂时限制了更新查询，请稍后重试' : 'GitHub 返回 HTTP '+response.status);
    if (Number(response.headers.get('content-length')) > 512*1024) throw new Error('发布列表响应过大');
    const reader = response.body.getReader();
    const chunks=[];let size=0;
    for (;;) {
      const {done,value}=await reader.read();
      if (done) break;
      size+=value.length;
      if (size > 512*1024) {controller.abort();throw new Error('发布列表响应过大');}
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks).toString('utf8');
  };
  try {return await Promise.race([request(),timedOut]);}
  catch (error) {
    if (expired) throw new Error('连接 GitHub 超时；请检查系统代理是否可用');
    if (/^(GitHub |发布列表)/.test(error.message)) throw error;
    throw new Error('无法连接 GitHub；请检查系统代理或网络设置');
  }
  finally {clearTimeout(timer);}
}
async function fetchReleasesWithFetch(fetcher, deadlineMs = REQUEST_DEADLINE_MS) {
  try {return JSON.parse(await fetchBodyWithFetch(fetcher,API,deadlineMs,'application/vnd.github+json'));}
  catch (error) {
    if (error instanceof SyntaxError) throw new Error('发布列表无效');
    throw error;
  }
}
async function checkWithFetch(local,fetcher) {
  if (!version(local)) throw new Error('本地版本号无效');
  const started=Date.now();
  try {return selectAtomRelease(await fetchBodyWithFetch(fetcher,ATOM,3500,'application/atom+xml'),local);}
  catch (atomError) {
    const remaining=REQUEST_DEADLINE_MS-(Date.now()-started);
    if (remaining < 250) throw atomError;
    return selectRelease(await fetchReleasesWithFetch(fetcher,remaining),local);
  }
}
function execute(run, file, args, options) {
  return new Promise((resolve,reject) => run(file,args,options,(error,stdout) =>
    error ? reject(error) : resolve(String(stdout || ''))));
}
function fixedProxy(value) {
  const selected=value.includes(';') ? value.split(';').map(part=>part.trim()).find(part=>/^https=/i.test(part))?.slice(6) : value;
  if (!selected) return null;
  const candidate=/^[a-z][a-z0-9+.-]*:\/\//i.test(selected) ? selected : 'http://'+selected;
  try {
    const parsed=new URL(candidate);
    if (!['http:','https:','socks5:','socks5h:'].includes(parsed.protocol) ||
        !parsed.hostname || !parsed.port || parsed.username || parsed.password ||
        parsed.pathname !== '/' || parsed.search || parsed.hash) return null;
    return parsed.href;
  } catch {return null;}
}
async function resolveWindowsProxy(run = execFile, env = process.env) {
  if (env.HTTPS_PROXY || env.https_proxy || env.ALL_PROXY || env.all_proxy) return {kind:'environment'};
  const output=await execute(run,'reg.exe',['query',WINDOWS_PROXY_KEY],
    {windowsHide:true,timeout:900,maxBuffer:32*1024,encoding:'utf8'});
  const enabled=/^\s*ProxyEnable\s+REG_DWORD\s+0x1\s*$/mi.test(output);
  const pac=/^\s*AutoConfigURL\s+REG_\w+\s+\S+/mi.test(output) ||
    /^\s*AutoDetect\s+REG_DWORD\s+0x1\s*$/mi.test(output);
  if (pac) throw new Error('需要系统代理解析');
  if (!enabled) return {kind:'direct'};
  const address=/^\s*ProxyServer\s+REG_\w+\s+([^\r\n]+)$/mi.exec(output)?.[1]?.trim();
  const proxy=address && fixedProxy(address);
  if (!proxy) throw new Error('需要系统代理解析');
  return {kind:'fixed',proxy};
}
function httpError(status) {
  const error=new Error(status===403 || status===429
    ? 'GitHub 暂时限制了更新查询，请稍后重试' : 'GitHub 返回 HTTP '+status);
  error.status=status;
  return error;
}
function timeoutError() { return Object.assign(new Error('连接 GitHub 超时；请检查系统代理是否可用'),{code:'ETIMEDOUT'}); }
function networkError() { return Object.assign(new Error('无法连接 GitHub；请检查系统代理或网络设置'),{code:'ENETWORK'}); }
function parseBody(url,body) {
  if (url===ATOM || url===STABLE) return body;
  try {return JSON.parse(body);}
  catch {throw new Error('发布列表无效');}
}
async function curlBody(run, url, proxy, timeoutMs, signal) {
  const marker='\nYANXIAOBEI_HTTP_STATUS:';
  const args=['-q','--silent','--show-error','--compressed','--max-time',String(timeoutMs/1000),
    '--connect-timeout',String(Math.min(timeoutMs/1000,9)),'--max-filesize','524288','--proto','=https',
    '--header','User-Agent: BJUT-YanXiaoBei-update-check',
    '--header','Accept: '+(url===ATOM?'application/atom+xml':url===STABLE?'text/html':'application/vnd.github+json'),
    '--write-out',marker+'%{http_code}'+(url===STABLE?' %{redirect_url}':'')];
  // Read only the redirect target, never follow it or fetch a page from it.
  if (url===STABLE) args.push('--head','--output','NUL');
  if (proxy.kind==='fixed') args.push('--proxy',proxy.proxy);
  if (proxy.kind==='direct') args.push('--noproxy','*');
  args.push('--url',url);
  let output;
  try {
    output=await execute(run,'curl.exe',args,
      {windowsHide:true,timeout:timeoutMs,maxBuffer:700*1024,encoding:'utf8',signal});
  } catch (error) {
    // execFile errors include the command line. Never surface proxy settings in the UI.
    if (error.killed || error.code===28 || error.code==='ETIMEDOUT') throw timeoutError();
    throw networkError();
  }
  const split=output.lastIndexOf(marker);
  if (split<0) throw new Error('GitHub 响应格式错误');
  const trailer=output.slice(split+marker.length);
  if (!/^\d{3}(?: |$)/.test(trailer)) throw new Error('GitHub 响应格式错误');
  const status=Number(trailer.slice(0,3));
  if (url===STABLE && status===302 && trailer[3]===' ') return trailer.slice(4);
  if (status!==200 || url===STABLE) throw httpError(status);
  if (Buffer.byteLength(output.slice(0,split))>524288) throw new Error('发布列表响应过大');
  return parseBody(url,output.slice(0,split));
}
function fetchWindowsReleases(run = execFile, deadlineMs = WINDOWS_DEADLINE_MS, url = LATEST, signal) {
  return new Promise((resolve,reject) => {
    run('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'Get-ReleaseJson.ps1'),
      '-Url',url,'-TimeoutMilliseconds',String(Math.max(100,deadlineMs-750))],
      {windowsHide:true,timeout:deadlineMs,maxBuffer:1024*1024,encoding:'utf8',signal},(error,stdout) => {
        if (error) {
          reject(error.killed || error.code==='ETIMEDOUT' ? timeoutError() : networkError());
          return;
        }
        const output=String(stdout || '').trim();
        if (output.startsWith('ERROR|HTTP|')) {reject(httpError(Number(output.slice(11))));return;}
        if (output.startsWith('ERROR|TIMEOUT')) {reject(timeoutError());return;}
        if (output.startsWith('ERROR|')) {reject(networkError());return;}
        try {
          if (url===STABLE) {
            if (!output.startsWith('REDIRECT|')) throw new Error('发布地址无效');
            resolve(output.slice(9));
          } else {
            const encoded=output.startsWith('ATOM|')?output.slice(5):output;
            const bytes=Buffer.from(encoded,'base64');
            if (bytes.length>524288) throw new Error('发布列表响应过大');
            resolve(parseBody(url,bytes.toString('utf8')));
          }
        } catch (error) { reject(error); }
      });
  });
}
function windowsRelease(item) {
  if (!item || item.draft!==false || item.prerelease!==false || !/^v\d+\.\d+\.\d+$/.test(item.tag_name) ||
      item.html_url!==RELEASES+'/tag/'+item.tag_name || !Array.isArray(item.assets)) return false;
  return ['bjut-yanxiaobei-windows.zip','SHA256SUMS.txt'].every(name=>{
    const files=item.assets.filter(asset=>asset?.name===name);
    return files.length===1 && files[0].state==='uploaded' &&
      files[0].browser_download_url===RELEASES+'/download/'+item.tag_name+'/'+name;
  });
}
async function queryWindows(request, deadlineMs, delayMs, local) {
  const controller=new AbortController();
  const end=Date.now()+deadlineMs;
  let requireList=false;
  const get=async url=>{
    const remaining=end-Date.now();
    if (remaining<=0 || controller.signal.aborted) throw timeoutError();
    return request(url,remaining,controller.signal);
  };
  async function api() {
    // The latest stable release is much smaller than the full release history.
    // A latest release without the script assets still needs the old list search.
    let latest;
    try {latest=await get(LATEST);}
    catch (error) {
      if (error.code || (error.status && error.status!==404)) throw error;
    }
    if (windowsRelease(latest) && compare(latest.tag_name,local)>=0) return [latest];
    // Missing or malformed release data is not a network outage. Atom does
    // not include assets and must not override explicit incompatibility.
    requireList=true;
    const list=await get(API);
    if (!Array.isArray(list)) throw new Error('发布列表格式错误');
    return list.filter(windowsRelease);
  }
  async function feed() {
    // A numeric tag in Atom alone does not establish that the release is stable.
    if (requireList) throw new Error('需要核实正式发布附件');
    const [target,body]=await Promise.all([get(STABLE),get(ATOM)]);
    if (requireList || !/^https:\/\/github\.com\/YufeiWang-cn\/bjut-yanxiaobei-codex-pet\/releases\/tag\/v\d+\.\d+\.\d+$/.test(target) ||
        selectAtomRelease(body,local,target).status!=='update') throw new Error('无法核实 GitHub 正式发布版本');
    return {body,target};
  }
  let timer, deadline, startBackup;
  const expired=new Promise((_,reject)=>{
    deadline=setTimeout(()=>reject(timeoutError()),Math.max(1,deadlineMs));
  });
  const backup=new Promise(resolve=>{
    startBackup=resolve;
    timer=setTimeout(resolve,delayMs);
  }).then(feed);
  const primary=api().catch(error=>{startBackup();throw error;});
  try {return await Promise.race([Promise.any([primary,backup]),expired]);}
  catch (error) {
    if (!(error instanceof AggregateError)) throw error;
    const errors=error.errors;
    throw errors.find(e=>e.status===403 || e.status===429) ||
      errors.find(e=>e.code==='ETIMEDOUT') || errors[0];
  } finally {
    clearTimeout(timer);
    clearTimeout(deadline);
    controller.abort();
  }
}
async function fetchWindowsFast(run = execFile, env = process.env, deadlineMs = WINDOWS_DEADLINE_MS, delayMs = BACKUP_DELAY_MS, local='0.0.0') {
  const started=Date.now();
  let proxy;
  try {proxy=await resolveWindowsProxy(run,env);}
  catch { /* Windows HTTP handles PAC or a slow registry lookup. */ }
  const request=async (url,remaining,signal)=>{
    if (!proxy) return fetchWindowsReleases(run,remaining,url,signal);
    const start=Date.now();
    try {return await curlBody(run,url,proxy,remaining,signal);}
    catch (error) {
      const left=remaining-(Date.now()-start);
      if (signal.aborted || left<1700 || error.code!=='ENETWORK') throw error;
      return fetchWindowsReleases(run,left,url,signal);
    }
  };
  return queryWindows(request,deadlineMs-(Date.now()-started),delayMs,local);
}
async function checkWindows(local, run, manual = false) {
  if (!version(local)) throw new Error('本地版本号无效');
  const budget=manual?MANUAL_DEADLINE_MS:WINDOWS_DEADLINE_MS;
  const releases=run ? await queryWindows((url,ms,signal)=>fetchWindowsReleases(run,ms,url,signal),budget,BACKUP_DELAY_MS,local)
    : await fetchWindowsFast(execFile,process.env,budget,BACKUP_DELAY_MS,local);
  return Array.isArray(releases) ? selectRelease(releases,local) : selectAtomRelease(releases.body,local,releases.target);
}
if (require.main === module) {
  const local = fs.readFileSync(path.resolve(__dirname,'..','VERSION.txt'),'utf8').trim();
  (process.platform === 'win32' ? checkWindows(local,undefined,process.argv.includes('--manual')) : check(local)).then(result=>process.stdout.write(asciiJSON(result)+'\n'),error=>{
    process.stdout.write(asciiJSON({status:'error',local,message:error.message})+'\n');
  });
}
module.exports={version,compare,asciiJSON,releaseDownload,summarizeReleaseNotes,selectRelease,selectAtomRelease,fetchReleases,fetchReleasesWithFetch,fetchWindowsFast,fetchWindowsReleases,resolveWindowsProxy,check,checkWithFetch,checkWindows,API,ATOM,LATEST,STABLE,RELEASES,REQUEST_DEADLINE_MS,WINDOWS_DEADLINE_MS,MANUAL_DEADLINE_MS};
