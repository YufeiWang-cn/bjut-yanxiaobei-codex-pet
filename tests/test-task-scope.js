'use strict';
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { ActivityLedger, SessionActivityReader, threadScope } = require('../windows-companion/activity-state');
const appRoot = path.resolve(__dirname, '../windows-companion');
const source = fs.readFileSync(path.join(appRoot, 'quota-bridge.js'), 'utf8');
let cases = 0;
function test(name, fn) { fn(); cases++; console.log('PASS: ' + name); }
function bridge(platform = 'win32') {
  const context = vm.createContext({ require: n => n === 'fs' ? {mkdirSync(){},writeFileSync(){}} : require(n),
    __dirname: appRoot, Buffer, Date, setTimeout:()=>1, clearTimeout(){}, process: {env:{},platform,stdout:{write(){}}} });
  vm.runInContext(source, context);
  return code => vm.runInContext(code, context);
}
const root = '00000000-0000-4000-8000-000000000001';
const child = '00000000-0000-4000-8000-000000000002';
const turn = '00000000-0000-4000-8000-000000000003';
function log(run, message, at = Date.now()) { run(`processLogLine(${JSON.stringify(new Date(at).toISOString()+' info '+message)});emitPetState()`); }
function trust(run, id = root) { run(`rememberThreads({data:[{id:'${id}',source:'vscode',updatedAt:Date.now()/1000}]})`); }

// Keep state and time under test control. Neither the real Codex profile nor a
// desktop process is reachable through this fixture.
function monitor(home, cache = {}, platform = 'win32') {
  const output = [], counters = { stats: 0, writes: 0 };
  let time = Date.now();
  class Clock extends Date { static now() { return time; } }
  const io = Object.create(fs);
  io.mkdirSync = () => {};
  io.renameSync = undefined;
  io.readFileSync = () => cache.json || '{}';
  io.writeFileSync = (name, json) => { cache.json = json; counters.writes++; };
  io.statSync = file => {
    if (file.endsWith('.jsonl')) counters.stats++;
    return fs.statSync(file);
  };
  const context = vm.createContext({ require: name => {
    if (name === 'fs') return io;
    if (name.endsWith('platform-paths.js')) return {
      dataDirectory: () => home, codexProfileRoots: () => [home], desktopLogDirectories: () => [home],
    };
    return require(name);
  }, __dirname: appRoot, Buffer, Date: Clock, setTimeout: () => 1, clearTimeout() {},
  process: { env: {}, platform, stdout: { write: msg => output.push(JSON.parse(msg)) } } });
  vm.runInContext(source, context);
  const run = code => vm.runInContext(code, context);
  run('restoreRemovals();readSessionIndexTitles();pollDesktopActivity()');
  const tick = ms => { time += ms; run('pollDesktopActivity()'); };
  return { run, tick, counters, cache, output, now: () => time };
}

for (const state of ['active', 'waiting', 'ready', 'failed']) test('thread/deleted clears '+state+' without affecting another task', () => {
  const run = bridge();
  trust(run); trust(run, child);
  run(`
    const target = '${root}';
    applyRuntimeStatus(target, {type:'active',activeFlags:['waitingOnApproval']}, Date.now()-2000);
    reviewerByThread.set(target,'user'); approvalThreads.set('q',target);
    approvalThreads.set('other','${child}'); markActive('${child}', Date.now());
    if ('${state}'==='active') applyRuntimeStatus(target, {type:'active'}, Date.now());
    if (['ready','failed'].includes('${state}')) ledger.finish(target,'${state}',Date.now());
    emitPetState();
  `);
  assert.equal(run('activity.get(target).state'), state);
  run("handleMessage({method:'thread/deleted',params:{threadId:target}})");
  assert.equal(run('combinedState.pet.counts.total'), 1);
  assert.equal(run('combinedState.pet.tasks[0].id'), child);
  assert.equal(run('approvalThreads.size'), 1);
  assert.equal(run(`[activity,ledger.latest,threadMetadata,observedThreads,sessionReader.scopes,
    previousQuotaTaskStates,manualWaitingThreads,reviewerByThread,runtimeStatusByThread].some(map=>map.has(target))`), false);
  run(`rememberThreads({data:[{id:target,status:{type:'active'}}]});
    rememberSessionTitle({id:target,thread_name:'old title'});
    handleMessage({method:'thread/status/changed',params:{threadId:target,status:{type:'active'}}});
    ledger.start(target,Date.now()+1000,'late','session'); emitPetState()`);
  assert.equal(run('activity.has(target) || threadMetadata.has(target)'), false);
});
test('only successful desktop removal responses count; archived history does not replay after unarchive', () => {
  const run = bridge(), at = Date.now()-10000;
  const start = 'Reasoning summary turn-start config resolved conversationId='+root;
  const response = 'response_routed conversationId='+root+' errorCode=null method=thread/';
  log(run, start, at);
  log(run, 'request conversationId='+root+' method=thread/delete', at+1);
  log(run, response.replace('null','unauthorized')+'delete', at+2);
  run(`handleMessage({method:'thread/closed',params:{threadId:'${root}'}});rememberThreads({data:[],nextCursor:'more'});emitPetState()`);
  assert.equal(run('combinedState.pet.petState'),'running');
  log(run,response+'archive',at+3);
  assert.equal(run('combinedState.pet.petState'),'idle');
  log(run,response+'unarchive',at+4);
  log(run,start,at);
  assert.equal(run('combinedState.pet.petState'),'idle');
  log(run,start,at+5);
  assert.equal(run('combinedState.pet.petState'),'running');
  log(run,response+'delete',at+6);
  assert.equal(run('combinedState.pet.petState'),'idle');
});
test('archived notification hides activity until a new turn after unarchive', () => {
  const run = bridge(), at = Date.now()-10000;
  const start = 'Reasoning summary turn-start config resolved conversationId='+root;
  log(run,start,at);
  run(`handleMessage({method:'thread/archived',params:{threadId:'${root}'}})`);
  assert.equal(run('combinedState.pet.petState'),'idle');
  run(`handleMessage({method:'thread/unarchived',params:{threadId:'${root}'}})`);
  log(run,start,at);
  assert.equal(run('combinedState.pet.petState'),'idle');
  log(run,start,Date.now()+10);
  assert.equal(run('combinedState.pet.petState'),'running');
});

test('provenance rejects child/guardian/review/compact/internal/ephemeral sessions', () => {
  for (const source of [{subagent:{thread_spawn:{parent_thread_id:root}}},{subagent:{other:'guardian'}},'subAgentReview','subAgentCompact','ephemeral','internal','titleGeneration','ambientSuggestion']) {
    assert.equal(threadScope({source}), 'excluded');
  }
  assert.equal(threadScope({source:'vscode',parent_thread_id:root}), 'excluded');
  assert.equal(threadScope({source:'vscode',parentThreadId:root}), 'excluded');
  assert.equal(threadScope({source:'vscode',ephemeral:true}), 'excluded');
  assert.equal(threadScope({name:'Looks like a real task'}), 'unknown');
  assert.equal(threadScope({source:'new-unknown-format'}), 'root');
  assert.equal(threadScope({source:{desktop:{channel:'beta'}},originator:'Codex Desktop'}), 'root');
  assert.equal(threadScope({source:{unknown:true}}), 'unknown');
  for (const source of ['cli','vscode','exec','appServer','codex-desktop-v2']) assert.equal(threadScope({source}), 'root');
});
test('rename/title and background suggestion unknown-conversation events are invisible', () => {
  const run = bridge();
  log(run, 'Received turn/started for unknown conversation conversationId='+child);
  assert.equal(run('combinedState.pet.counts.total'), 0);
  log(run, 'Received turn/completed for unknown conversation conversationId='+child);
  assert.equal(run('combinedState.pet.petState'), 'idle');
});
test('a title alone never promotes an internal event into a user task', () => {
  const run = bridge(); run(`threadMetadata.set('${child}',{title:'Background task'})`);
  log(run, 'Received turn/started for unknown conversation conversationId='+child);
  assert.equal(run('combinedState.pet.tasks.length'), 0);
});
test('late root identification exposes an already-running real turn', () => {
  const run = bridge();
  log(run, 'Received turn/started for unknown conversation conversationId='+root);
  assert.equal(run('combinedState.pet.counts.total'), 0);
  trust(run); run('emitPetState()');
  assert.equal(run('combinedState.pet.counts.running'), 1);
});
test('app-server status exposes a source-less interactive thread', () => {
  const run=bridge();
  run(`rememberThreads({data:[{id:'${root}',name:'Fresh computer task',updatedAt:Date.now()/1000,status:{type:'active',activeFlags:[]}}]});emitPetState()`);
  assert.equal(run('combinedState.pet.petState'),'running');
  assert.equal(run('combinedState.pet.tasks[0].title'),'Fresh computer task');
  assert.equal(run('combinedState.pet.source'),'app-server-status+session-events');
});
test('app-server approval flag waits and idle transition completes', () => {
  const run=bridge();trust(run);
  run(`applyRuntimeStatus('${root}',{type:'active',activeFlags:[]},Date.now());emitPetState()`);
  run(`applyRuntimeStatus('${root}',{type:'active',activeFlags:['waitingOnApproval']},Date.now()+2000);emitPetState()`);
  assert.equal(run(`activity.get('${root}').state`),'waiting');
  run(`activity.get('${root}').waitingSince=Date.now()-1500;emitPetState()`);
  assert.equal(run('combinedState.pet.tasks[0].state'),'waiting');
  run(`applyRuntimeStatus('${root}',{type:'idle'},Date.now()+3000);emitPetState()`);
  assert.equal(run('combinedState.pet.tasks[0].state'),'ready');
});
for (const flag of ['waitingOnUserInput','waitingOnApproval']) test(flag+' starts the next turn after a completed or dismissed reminder', () => {
  for (const clear of [false, true]) {
    const run = bridge();
    trust(run);
    run(`
      const id='${root}', now=Date.now();
      applyRuntimeStatus(id, {type:'active'}, now-5000);
      applyRuntimeStatus(id, {type:'idle'}, now-4000);
      if (${clear}) handleCommand('clear-ready');
      ledger.wait(id,now-3000,'replayed');
      emitPetState();
    `);
    assert.equal(run('combinedState.pet.petState'), clear ? 'idle' : 'review');
    run(`
      const waiting={type:'active',activeFlags:['${flag}']};
      applyRuntimeStatus(id, waiting, now-2000);
      applyRuntimeStatus(id, waiting, now-500);
      emitPetState();
    `);
    assert.equal(run('combinedState.pet.counts.waiting'), 1);
    assert.equal(run('activity.get(id).approvals.size'), 1);
    run("applyRuntimeStatus(id,{type:'active'},now);emitPetState()");
    assert.equal(run('combinedState.pet.petState'), 'running');
  }
});
test('a late list cannot reopen or close a task after a newer status push or terminal event', () => {
  const run = bridge();
  trust(run);
  run(`
    initialized=true;
    const id='${root}';
    const waiting={type:'active',activeFlags:['waitingOnUserInput']};
    function push(status){handleMessage({method:'thread/status/changed',params:{threadId:id,status}})}
    function respond(status){handleMessage({id:nextId-1,result:{data:[{id,status}]}})}
    applyRuntimeStatus(id,{type:'active'},Date.now()-4000);
    readThreads(); push({type:'idle'}); respond(waiting);
  `);
  assert.equal(run('activity.get(id).state'),'ready');
  run(`
    ledger.latest.get(id).lastEventAt=Date.now()-1500;
    readThreads(); push(waiting); respond({type:'idle'});
  `);
  assert.equal(run('activity.get(id).state'),'waiting');
  run("readThreads(); ledger.finish(id,'failed',Date.now()+1); respond(waiting)");
  assert.equal(run('activity.get(id).state'),'failed');
});
for (const platform of ['win32','darwin','linux']) test(platform+' shows only the parent while child/guardian runs or completes', () => {
  const run = bridge(platform); trust(run);
  run(`rememberThreads({data:[{id:'${child}',source:{subagent:{other:'guardian'}},parentThreadId:'${root}',updatedAt:Date.now()/1000}]})`);
  log(run, 'Reasoning summary turn-start config resolved conversationId='+root);
  log(run, 'Received turn/started for unknown conversation conversationId='+child);
  log(run, 'Received turn/completed for unknown conversation conversationId='+child);
  assert.equal(run('combinedState.pet.counts.total'), 1);
  assert.equal(run('combinedState.pet.petState'), 'running');
  assert.equal(run(`observedThreads.has('${child}') && sessionReader.isRoot('${child}')`), false);
});
test('late negative metadata removes provisional child activity and cannot be overwritten by a title', () => {
  const run = bridge(); trust(run, child); log(run, 'Received turn/started for unknown conversation conversationId='+child);
  run(`rememberThreads({data:[{id:'${child}',source:'vscode',parentThreadId:'${root}'}]});emitPetState()`);
  assert.equal(run('combinedState.pet.counts.total'), 0);
  trust(run, child); run('emitPetState()'); assert.equal(run('combinedState.pet.counts.total'), 0);
});
test('opening finished/failed/interrupted history never creates a fresh reminder', () => {
  for (const status of ['completed','failed','interrupted']) {
    const run = bridge(); trust(run);
    log(run, `maybe_resume_success conversationId=${root} latestTurnId=${turn} latestTurnStatus=${status}`);
    run(`ledger.start('${root}',Date.now()-10000,'${turn}','session');emitPetState()`);
    assert.equal(run('combinedState.pet.petState'), 'idle');
  }
});
test('a resume snapshot clears a matching stuck turn without a new completion notification', () => {
  const run = bridge(); trust(run);
  run(`ledger.start('${root}',Date.now()-1000,'${turn}','session')`);
  log(run, `maybe_resume_success conversationId=${root} latestTurnId=${turn} latestTurnStatus=completed`);
  assert.equal(run('combinedState.pet.counts.total'), 0);
});
test('old resume cannot finish a new turn awaiting its session ID', () => {
  const run = bridge(); trust(run); run(`ledger.start('${root}',Date.now())`);
  log(run, `maybe_resume_success conversationId=${root} latestTurnId=${turn} latestTurnStatus=completed`);
  assert.equal(run('combinedState.pet.petState'), 'running');
});
test('genuine completion still notifies and reopened history does not renew its timestamp', () => {
  const run = bridge(); trust(run);
  run(`ledger.start('${root}',Date.now(), '${turn}', 'session');ledger.finish('${root}','ready',Date.now()+1,'${turn}');emitPetState()`);
  const at=run(`activity.get('${root}').lastEventAt`);
  log(run, `maybe_resume_success conversationId=${root} latestTurnId=${turn} latestTurnStatus=completed`, Date.now()+1000);
  assert.equal(run('combinedState.pet.petState'), 'review');
  assert.equal(run(`activity.get('${root}').lastEventAt`), at);
  run(`activity.delete('${root}')`);
  log(run, `maybe_resume_success conversationId=${root} latestTurnId=${turn} latestTurnStatus=completed`, Date.now()+2000);
  assert.equal(run('combinedState.pet.counts.total'), 0);
});
test('replaying pre-launch desktop completion does not display a new notification', () => {
  const run = bridge(); trust(run);
  log(run, 'Received turn/started for unknown conversation conversationId='+root, Date.now()-5000);
  log(run, 'Received turn/completed for unknown conversation conversationId='+root, Date.now()-3000);
  assert.equal(run('combinedState.pet.counts.total'), 0);
});

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'yanxiaobei-scope-test-'));
function fileFor(id){return path.join(temp,'rollout-2026-09-03T10-00-00-'+id+'.jsonl');}
function header(id,extra={}){return JSON.stringify({type:'session_meta',payload:{id,source:'vscode',...extra}})+'\n';}
function event(type,at,turnId=turn){return JSON.stringify({type:'event_msg',timestamp:new Date(at).toISOString(),payload:{type,turn_id:turnId}})+'\n';}
try {
  function fixture() {
    const home = fs.mkdtempSync(path.join(temp, 'profile-'));
    const sessions = path.join(home, 'sessions');
    fs.mkdirSync(sessions);
    const file = path.join(sessions,path.basename(fileFor(root)));
    const at = Date.now()-5000;
    fs.writeFileSync(file, header(root)+event('task_started',at));
    fs.writeFileSync(path.join(home,'main.log'),new Date(at).toISOString()+' info Reasoning summary turn-start config resolved conversationId='+root+'\n');
    fs.writeFileSync(path.join(home,'session_index.jsonl'),JSON.stringify({id:root,thread_name:'deleted-title',updated_at:new Date().toISOString()})+'\n');
    return { home, file, sessions, at };
  }
  for (const platform of ['win32','darwin','linux']) test(platform+' drops deleted rollout and ignores stale log, title, status and rollout across restart', () => {
    const { home, file } = fixture();
    const { run, cache } = monitor(home,{},platform);
    assert.equal(run('combinedState.pet.tasks[0].title'),'deleted-title');
    run(`handleMessage({method:'thread/deleted',params:{threadId:'${root}'}})`);
    assert.equal(run('sessionReader.cursors.size+sessionReader.metadataCache.size'),0);
    assert.ok(!cache.json.includes('deleted-title') && !cache.json.includes(root));
    assert.equal(JSON.parse(cache.json).removedThreads.length,1);
    fs.appendFileSync(file,event('task_started',Date.now()+1,'stale'));
    const restarted = monitor(home,cache,platform);
    restarted.tick(3500);
    assert.equal(restarted.run('combinedState.pet.counts.total'),0);
    assert.equal(restarted.run('threadMetadata.size+ledger.latest.size'),0);
    restarted.tick(12*60*60*1000+10000);
    assert.equal(JSON.parse(cache.json).removedThreads.length,0);
    assert.equal(restarted.run('combinedState.pet.counts.total'),0);
  });
  test('two readable scans detect offline deletion despite a replayed start', () => {
    const { home, file } = fixture();
    const { cache } = monitor(home);
    fs.unlinkSync(file);
    const { run,tick } = monitor(home,cache);
    tick(3000);
    assert.equal(run('combinedState.pet.counts.total'),0);
    assert.equal(JSON.parse(cache.json).removedThreads[0].state,'missing');
    assert.ok(!cache.json.includes(root));
  });
  test('unavailable directories, partial scans and moves preserve a live task; persistent loss clears it', () => {
    const { home, file, sessions } = fixture();
    const { run, tick, now } = monitor(home);
    fs.renameSync(sessions, sessions+'-offline');
    tick(3000); tick(3000); tick(3000);
    assert.equal(run('combinedState.pet.counts.running'),1);
    fs.renameSync(sessions+'-offline', sessions);
    tick(3000);
    fs.renameSync(file,file+'.tmp');
    tick(3000);
    assert.equal(run('combinedState.pet.counts.running'),1);
    const moved = path.join(sessions,'new',path.basename(file));
    fs.mkdirSync(path.dirname(moved));
    fs.renameSync(file+'.tmp',moved);
    tick(3000);
    assert.equal(run('combinedState.pet.counts.running'),1);
    fs.unlinkSync(moved);
    tick(3000); tick(3000);
    assert.equal(run('combinedState.pet.counts.total'),0);
    fs.writeFileSync(moved,header(root)+event('task_started',now()+1000,'new-turn'));
    tick(3000);
    assert.equal(run('combinedState.pet.counts.running'),1);
  });
  test('a discovery sweep reuses the active session stat only within its poll', () => {
    const { home } = fixture();
    const { tick, counters } = monitor(home);
    counters.stats = 0;
    tick(3000);
    assert.equal(counters.stats, 1);
    tick(200);
    assert.equal(counters.stats, 2);
  });
  test('unchanged active task costs one stat per hot poll; idle skips historical tails and preserves heartbeat', () => {
    const { home, file } = fixture();
    const { run,tick,counters,now } = monitor(home);
    counters.stats = counters.writes = 0;
    for (let i=0;i<10;i++) tick(200);
    assert.equal(counters.stats,10);
    assert.equal(counters.writes,0);
    fs.appendFileSync(file,event('task_complete',now()));
    tick(200);
    assert.equal(run('combinedState.pet.counts.ready'),1);
    run("handleCommand('clear-ready')");
    tick(800);
    counters.stats = counters.writes = 0;
    for (let i=0;i<5;i++) tick(500);
    assert.equal(counters.stats,0);
    assert.equal(counters.writes,0);
    tick(2000);
    assert.equal(counters.writes,1);
  });
  test('identical list responses preserve the heartbeat; metadata changes and error recovery publish immediately', () => {
    const { home } = fixture();
    const { run, tick, counters, output } = monitor(home);
    run(`initialized=true;
      function list(name) {
        readThreads();
        handleMessage({id:nextId-1,result:{data:[{id:'${root}',name,status:{type:'active'}}]}});
      }
      list('old')`);
    counters.writes = 0;
    for (let i=0;i<4;i++) { tick(1000); run("list('old')"); }
    assert.equal(counters.writes,0);
    tick(1000); run("list('old')");
    assert.equal(counters.writes,1);
    run("list('new')");
    assert.equal(counters.writes,2);
    run("readThreads();handleMessage({id:nextId-1,error:{message:'unavailable'}});emitPetState()");
    assert.equal(output.at(-1).threadsError,true);
    run("list('new')");
    assert.equal(output.at(-1).threadsError,null);
    assert.equal(run('combinedState.error'),null);
  });
  test('session metadata excludes all child lifecycles before they can modify the parent', () => {
    for(const extra of [{source:{subagent:{other:'guardian'}}},{parent_thread_id:root},{ephemeral:true}]){
      fs.writeFileSync(fileFor(child),header(child,extra)+event('task_started',100)+event('task_complete',200));
      const activity=new Map(),ledger=new ActivityLedger(activity),reader=new SessionActivityReader(temp,ledger);
      ledger.start(root,100,turn); reader.poll([child]);
      assert.equal(activity.size,1);assert.equal(activity.get(root).state,'active');assert.equal(reader.isRoot(child),false);
    }
  });
  test('opening a recently finished session silently baselines its historical lifecycle', () => {
    fs.writeFileSync(fileFor(root),header(root)+event('task_started',Date.now()-100)+event('task_complete',Date.now()-10));
    const activity=new Map(),ledger=new ActivityLedger(activity),reader=new SessionActivityReader(temp,ledger);
    assert.equal(reader.poll([root]),1);assert.equal(activity.size,0);assert.equal(ledger.latest.get(root).state,'ready');
    reader.poll([root]);assert.equal(activity.size,0);
  });
  test('a running session survives baseline and later completion is displayed', () => {
    fs.writeFileSync(fileFor(root),header(root)+event('task_started',100));
    const activity=new Map(),ledger=new ActivityLedger(activity),reader=new SessionActivityReader(temp,ledger);
    reader.poll([root]);assert.equal(activity.get(root).state,'active');
    fs.appendFileSync(fileFor(root),event('task_complete',Date.now()));reader.poll([root]);
    assert.equal(activity.get(root).state,'ready');
  });
  test('quick real turn completed before first session scan retains its live reminder', () => {
    const activity=new Map(),ledger=new ActivityLedger(activity),reader=new SessionActivityReader(temp,ledger);
    const at=Date.now()+10;ledger.start(root,at,turn);
    fs.writeFileSync(fileFor(root),header(root)+event('task_started',at)+event('task_complete',at+1));
    reader.poll([root]);assert.equal(activity.get(root).state,'ready');
  });
  test('recent session discovery finds running roots without desktop logs', () => {
    const recent='00000000-0000-4000-8000-000000000009';
    fs.writeFileSync(fileFor(recent),header(recent,{source:'codex-desktop-v2'})+event('task_started',Date.now(),turn));
    const activity=new Map(),ledger=new ActivityLedger(activity),reader=new SessionActivityReader(temp,ledger);
    const ids=reader.recentIds(Date.now(),60_000);
    assert.ok(ids.includes(recent));reader.poll(new Set(ids));
    assert.equal(reader.isRoot(recent),true);assert.equal(activity.get(recent).state,'active');
  });
  test('thread_source user metadata is accepted across Codex schema versions', () => {
    const alternate='00000000-0000-4000-8000-000000000010';
    fs.writeFileSync(fileFor(alternate),JSON.stringify({type:'session_meta',payload:{id:alternate,thread_source:'user'}})+'\n'+event('task_started',Date.now(),turn));
    const activity=new Map(),ledger=new ActivityLedger(activity),reader=new SessionActivityReader(temp,ledger);
    reader.poll(reader.recentIds(Date.now(),60_000));
    assert.equal(reader.isRoot(alternate),true);assert.equal(activity.get(alternate).state,'active');
  });
  test('partial or mismatched session metadata is never accepted as a root', () => {
    for(const prefix of ['{"type":"session_meta"',header(child),JSON.stringify({type:'session_meta',payload:{id:root}})+'\n']){
      fs.writeFileSync(fileFor(root),prefix+event('task_started',100));
      const activity=new Map(),ledger=new ActivityLedger(activity),reader=new SessionActivityReader(temp,ledger);
      assert.equal(reader.poll([root]),0);assert.equal(activity.size,0);
    }
  });
} finally { fs.rmSync(temp,{recursive:true,force:true}); }
console.log(`Task scope regression: ${cases} cases passed; no account or real task changed.`);
