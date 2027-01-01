const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert/strict');
const appRoot = path.join(__dirname, '..', 'windows-companion');
const source = fs.readFileSync(path.join(appRoot, 'quota-bridge.js'), 'utf8');
assert.doesNotMatch(source,/useStateDbOnly\s*:\s*true/,'Thread discovery must allow app-server to repair metadata from session logs');
for (const kind of ['cli','vscode','exec','appServer']) assert.match(source,new RegExp("sourceKinds:[^\\n]+\\b"+kind+"\\b"),'Missing top-level source '+kind);
const scheduled=[];
const context = vm.createContext({
  require: name => name === 'fs' ? {mkdirSync() {}, writeFileSync() {}} : require(name),
  __dirname: appRoot, Buffer, Date,
  setTimeout: callback => {scheduled.push(callback);return scheduled.length;},
  clearTimeout() {},
  process: {env: {}, platform: 'win32', stdout: {write() {}}},
});
vm.runInContext(source, context);
const evaluate = code => vm.runInContext(code, context);
evaluate(`
  const now = Date.now();
  currentLogPath = 'fixture.log';
  ['active','waiting','ready','failed'].forEach(id=>sessionReader.classify(id,{source:'vscode'}));
  markActive('active', now);
  markWaiting('waiting', now);
  activity.get('waiting').waitingSince=now-1300;
  markReady('ready', now);
  markFailed('failed', now);
  rememberThreads({data:[{id:'active',name:'桌宠制作',updatedAt:now/1000}]});
  emitPetState();
`);
let pet = JSON.parse(evaluate('JSON.stringify(combinedState.pet)'));
assert.equal(pet.petState, 'waiting');
assert.deepEqual(pet.tasks.map(t => t.state), ['waiting','failed','ready','active']);
assert.deepEqual(pet.counts, {total:4,active:2,running:1,waiting:1,ready:1,failed:1});
assert.equal(pet.tasks[3].title, '桌宠制作');
const diagnostics=JSON.parse(evaluate('JSON.stringify(combinedState.diagnostics)'));
assert.equal(diagnostics.bridgeVersion,fs.readFileSync(path.join(appRoot,'../VERSION.txt'),'utf8').trim());
assert.equal(diagnostics.polling.activeMs,200);
assert.equal(diagnostics.polling.idleMs,500);
assert.deepEqual(pet.sources,{appServer:false,session:false,desktopLog:true});
evaluate("activity.delete('waiting'); emitPetState()");
assert.equal(evaluate('combinedState.pet.petState'), 'failed');
evaluate("activity.delete('failed'); emitPetState()");
assert.equal(evaluate('combinedState.pet.petState'), 'review');
evaluate("activity.delete('ready'); emitPetState()");
assert.equal(evaluate('combinedState.pet.petState'), 'running');
evaluate("activity.delete('active'); markReady('old',Date.now()-READY_TTL_MS-100); emitPetState()");
assert.equal(evaluate('combinedState.pet.petState'), 'idle');
assert.equal(evaluate('combinedState.pet.tasks.length'), 0);
const chat='00000000-0000-4000-8000-000000000090';
evaluate(`
  processLogLine(new Date(Date.now()+10).toISOString()+' info [electron-message-handler] chatgpt_conversation_refetch_completed conversationId=${chat} statusBefore=idle statusAfter=streaming');
  emitPetState();
`);
pet=JSON.parse(evaluate('JSON.stringify(combinedState.pet)'));
assert.equal(pet.petState,'idle','Ordinary ChatGPT log activity must not change the pet state');
assert.equal(pet.tasks.length,0,'Ordinary ChatGPT activity must not appear in the Codex task list');
const codexConversation='00000000-0000-4000-8000-000000000091';
evaluate(`
  sessionReader.classify('${codexConversation}',{source:'vscode'});
  rememberThreads({data:[{id:'${codexConversation}',name:'Codex 对话',source:'chatgpt',updatedAt:Date.now()/1000}]});
  markActive('${codexConversation}',Date.now());
  processLogLine(new Date().toISOString()+' info chatgpt_conversation_refetch_completed conversationId=${codexConversation} statusBefore=idle statusAfter=streaming');
  emitPetState();
`);
pet=JSON.parse(evaluate('JSON.stringify(combinedState.pet)'));
assert.equal(pet.tasks.length,1,'A Codex conversation must not create a second Chat activity');
assert.equal(pet.tasks[0].kind,'codex','App-server membership must win over chatgpt transport event names');
assert.equal(pet.tasks[0].kindLabel,'Codex');
evaluate(`activity.delete('${codexConversation}');emitPetState()`);
const quota=JSON.parse(evaluate(`JSON.stringify(normalizeQuota({rateLimits:{primary:{usedPercent:23}},rateLimitResetCredits:{availableCount:2,credits:[]}}))`));
assert.equal(quota.primary.usedPercent,23);
assert.equal(quota.resetCredits.availableCount,2);
assert.equal(evaluate('normalizeQuota({rateLimits:{}}).resetCredits'), null, 'Missing reset information must not mean zero');
const { normalizeQuota: readQuota, normalizeQuotaUpdate: pushQuota } = require('../shared/bridge/quota.cjs');
const five = { windowDurationMins:300, usedPercent:0, resetsAt:100 };
const week = { windowDurationMins:10080, usedPercent:77, resetsAt:200 };
const weeklyOnly = { limitId:'codex', planType:'prolite', primary:week, secondary:null };
const plus = readQuota({rateLimits:{planType:'plus',primary:five,secondary:week},rateLimitResetCredits:{availableCount:3}});
assert.equal(plus.primary.usedPercent,0);
assert.equal(plus.secondary.resetsAt,200);
assert.equal(plus.planLabel,null);
assert.equal(plus.proWeeklyOnly,false);
for (const planType of ['prolite','pro','promax']) {
  for (const usedPercent of [0,77,100]) {
    const weekly = {...week,usedPercent};
    for (const bucket of [{primary:weekly},{primary:null,secondary:weekly}]) {
      const q = readQuota({rateLimits:{planType,...bucket}});
      assert.equal(q.proWeeklyOnly,true);
      assert.equal(q.secondary.usedPercent,usedPercent);
      assert.equal(q.primary,null);
    }
  }
}
for (const bucket of [
  {planType:'plus',primary:week}, {planType:'self_serve_business_prolite',primary:week},
  {primary:week}, {planType:'pro'}, {planType:'pro',secondary:{usedPercent:42}},
  ...[null,NaN,-1,101].map(usedPercent=>({...weeklyOnly,primary:{...week,usedPercent}})),
  ...[five,week,{},{windowDurationMins:1440},'invalid'].map(secondary=>({...weeklyOnly,secondary})),
]) assert.equal(readQuota({rateLimits:bucket}).proWeeklyOnly,false);
assert.equal(pushQuota({rateLimits:weeklyOnly},null).proWeeklyOnly,false,'A push cannot establish a weekly-only plan');
const confirmed=readQuota({rateLimits:weeklyOnly});
for (const bucket of [{planType:'plus'},{planType:'promax'},{primary:null},{secondary:five},{secondary:week},{secondary:{windowDurationMins:60}}]) {
  assert.equal(pushQuota({rateLimits:bucket},confirmed).proWeeklyOnly,false);
}
for (const [planType,label] of [['prolite','Pro 100'],['pro','Pro 200'],['promax','Pro 500'],['self_serve_business_prolite',null],['unknown',null]]) {
  const q = readQuota({rateLimits:{planType,primary:week}});
  assert.equal(q.planType,planType);
  assert.equal(q.planLabel,label);
  const partial = pushQuota({rateLimits:{planType:null,primary:{usedPercent:42}}},q);
  assert.equal(partial.planLabel,label);
  assert.equal(partial.secondary.usedPercent,42);
  assert.equal(pushQuota({rateLimits:{planType:'plus',primary:five}},partial).planLabel,null);
}
for (const result of [{rateLimits:weeklyOnly},{rateLimitsByLimitId:{codex:weeklyOnly},rateLimits:{primary:five}}]) {
  const q = readQuota(result);
  assert.equal(q.windowLayout,'5h-7d');
  assert.equal(q.proWeeklyOnly,true);
  assert.equal(q.primary,null);
  assert.equal(q.secondary.usedPercent,77);
  assert.equal(q.secondary.resetsAt,200);
  const changed = pushQuota({rateLimits:{primary:{usedPercent:100},secondary:null}},q);
  assert.equal(changed.proWeeklyOnly,true);
  assert.equal(changed.primary,null);
  assert.equal(changed.secondary.usedPercent,100);
  assert.equal(changed.secondary.resetsAt,200);
  assert.equal(pushQuota({rateLimits:{primary:null}},changed).secondary,null);
}
const pro = pushQuota({rateLimits:{planType:'pro',primary:week}},plus);
assert.equal(pro.planLabel,'Pro 200');
assert.equal(pushQuota({rateLimits:{planType:'promax',primary:week}},pro).planLabel,'Pro 500');
assert.equal(pro.primary,null);
assert.equal(pro.secondary.usedPercent,77);
assert.equal(pro.resetCredits,null);
const noPlan = pushQuota({rateLimits:{planType:null,primary:{usedPercent:66}}},plus);
const switchAfterNull = pushQuota({rateLimits:{planType:'pro',primary:{windowDurationMins:10080,usedPercent:88},secondary:null}},noPlan);
assert.equal(switchAfterNull.secondary.resetsAt,null);
assert.equal(switchAfterNull.resetCredits,null);
assert.equal(switchAfterNull.primary,null);
const swapped = readQuota({rateLimits:{primary:week,secondary:five}});
assert.equal(swapped.primary.resetsAt,100);
assert.equal(swapped.secondary.resetsAt,200);
const partial = pushQuota({rateLimitsByLimitId:{codex:{secondary:{usedPercent:46}}}},swapped);
assert.equal(partial.primary.usedPercent,46);
assert.equal(partial.secondary.usedPercent,77);
const moved = pushQuota({rateLimits:{primary:{windowDurationMins:10080,usedPercent:88}}},plus);
assert.equal(moved.secondary.resetsAt,200);
assert.equal(moved.secondary.usedPercent,88);
assert.equal(moved.primary,null);
assert.equal(readQuota({rateLimits:{primary:{...week,windowDurationMins:1440}}}).primary,null);
assert.equal(readQuota({rateLimits:{primary:{windowDurationMins:300,usedPercent:null}}}).primary.usedPercent,null);
assert.equal(readQuota({rateLimits:{secondary:five}}).primary.usedPercent,0);
assert.equal(readQuota({rateLimits:{limitId:'unrelated',primary:week}}).secondary,null);
assert.equal(pushQuota({rateLimits:{limitId:'unrelated',primary:five}},pro),null);
assert.equal(pushQuota({rateLimits:{primary:{usedPercent:1}}},plus).secondary.usedPercent,77);
assert.equal(pushQuota({rateLimits:{secondary:null}},plus).secondary,null);
console.log('PASS: duration mapping, weekly-only Pro, Plus, reversed / missing windows, plan switch, partial push and unrelated limits');
evaluate(`
  combinedState.quota=normalizeQuota({rateLimits:{primary:{usedPercent:25,resetsAt:100},secondary:{usedPercent:40,resetsAt:200}},rateLimitResetCredits:{availableCount:2,credits:[]}});
  handleMessage({method:'account/rateLimits/updated',params:{rateLimits:{limitId:'codex',primary:{usedPercent:31}}}});
`);
const push=JSON.parse(evaluate('JSON.stringify(combinedState.quota)'));
assert.equal(push.primary.usedPercent,31,'Quota notification should update immediately');
assert.equal(push.primary.resetsAt,100,'Partial notifications must preserve prior window fields');
assert.equal(push.secondary.usedPercent,40,'Partial notifications must preserve the other window');
assert.equal(push.resetCredits.availableCount,2,'Partial notifications must preserve reset credits');
evaluate(`
  initialized=true;
  appServer={stdin:{writable:true,write(){}}};
  readRateLimits();
  const pendingQuotaId=nextId-1;
  handleMessage({method:'account/rateLimits/updated',params:{rateLimits:{limitId:'codex',primary:{usedPercent:32}}}});
  readRateLimits(true);
  handleMessage({id:pendingQuotaId,result:{rateLimits:{primary:{usedPercent:30}}}});
`);
assert.equal(evaluate('combinedState.quota.primary.usedPercent'),32,'Older in-flight reads must not overwrite a newer notification');
assert.equal(evaluate('quotaRefreshQueued'),false,'One manual refresh is queued for the next turn');
assert.ok(scheduled.length>0,'Queued refresh must be scheduled after in-flight request');
evaluate(`
  resetAppServerConnection();
  initialized=true;
  readRateLimits();
  const racingReadId=nextId-1;
  handleMessage({method:'account/rateLimits/updated',params:{rateLimits:{planType:'pro',primary:{windowDurationMins:10080,usedPercent:81}}}});
`);
const beforeRace = scheduled.length;
evaluate("handleMessage({id:racingReadId,error:{message:'outdated'}})");
assert.equal(evaluate('combinedState.error'),null);
assert.equal(evaluate('combinedState.quota.secondary.usedPercent'),81);
assert.equal(evaluate('combinedState.quota.proWeeklyOnly'),false);
assert.equal(scheduled.length,beforeRace+1,'Catch up once when a push beats the initial read');
scheduled.at(-1)();
evaluate("handleMessage({id:nextId-1,result:{rateLimits:{planType:'pro',primary:{windowDurationMins:10080,usedPercent:81},secondary:null}}})");
assert.equal(evaluate('combinedState.quota.primary'),null);
assert.equal(evaluate('combinedState.quota.proWeeklyOnly'),true);
const beforeTurn = scheduled.length;
evaluate(`
  const eventTime=Date.now();
  sessionReader.classify('quota-task',{source:'vscode'});
  markActive('quota-task',eventTime);emitPetState();
  markReady('quota-task',eventTime+1000);emitPetState();
`);
assert.ok(scheduled.length>beforeTurn,'A completed task should schedule a prompt quota refresh');
console.log('PASS: Codex-only activity, source labels, names, four-state priority, completion expiry, quota and reset count');

// All process, timer, profile and file I/O in this fixture is in memory.
function simulatedBridge(platform) {
  const { EventEmitter } = require('node:events');
  const children = [], timers = new Map(), output = [];
  let time = Date.now(), timerId = 0;
  class Clock extends Date { static now() { return time; } }
  function spawn(executable, args) {
    assert.equal(executable, 'codex');
    assert.deepEqual([...args], ['app-server', '--stdio']);
    const child = new EventEmitter();
    children.push(child);
    child.sent = [];
    child.kill = () => { child.killed = true; };
    child.stdin = Object.assign(new EventEmitter(), {
      writable: true,
      end() { this.writable = false; },
      write(line) { child.sent.push(JSON.parse(line)); },
    });
    for (const key of ['stdout', 'stderr']) {
      child[key] = new EventEmitter();
      child[key].setEncoding = () => {};
    }
    child.reply = packet => child.stdout.emit('data', JSON.stringify(packet) + '\n');
    child.init = () => child.reply({ id: 1, result: {} });
    child.requests = method => child.sent.filter(item => item.method === method);
    return child;
  }
  const fixture = vm.createContext({
    require(name) {
      if (name === 'fs') return { mkdirSync() {}, writeFileSync() {}, existsSync() { return false; } };
      if (name === 'child_process') return { spawn };
      if (name.endsWith('platform-paths.js')) return {
        dataDirectory: () => '.', codexProfileRoots: () => [], desktopLogDirectories: () => [],
        macCodexCandidates: () => [],
      };
      return require(name);
    },
    __dirname: appRoot, Buffer, Date: Clock,
    setTimeout(callback, ms) { timers.set(++timerId, { callback, at: time + ms }); return timerId; },
    clearTimeout(id) { timers.delete(id); },
    process: { env: {}, platform, stdout: { write(line) { output.push(JSON.parse(line)); } } },
  });
  const run = code => vm.runInContext(code, fixture);
  run(source);
  run("lastPollAt=Date.now();pollDesktopActivity();startAppServer()");
  const advance = ms => {
    time += ms;
    for (const [id, timer] of timers) {
      if (timer.at > time) continue;
      timers.delete(id);
      timer.callback();
    }
  };
  const tick = ms => { advance(ms); run('pollTick()'); };
  function runIdleScheduler(ms) {
    // Exercise the real rescheduling loop with virtual time, without starting
    // the CLI or giving the fixture access to any user profile.
    run('scheduleActivityPoll()');
    const until = time + ms;
    let polls = 0;
    while (time < until) {
      const next = timers.get(run('activityTimer'));
      assert.ok(next && next.at > time && next.at <= until, 'missing or stalled activity timer');
      advance(next.at - time);
      polls++;
    }
    return polls;
  }
  return { children, run, tick, output, runIdleScheduler };
}

const quotaRead = 'account/rateLimits/read';
const threadRead = 'thread/list';
// Simulate elapsed time without accidentally exercising the sleep/wake path.
function pollFor(tick, ms) {
  while (ms > 10000) { tick(10000); ms -= 10000; }
  tick(ms);
}
for (const platform of ['win32', 'darwin']) {
  {
    const { children, run, tick } = simulatedBridge(platform);
    const old = children[0];
    old.stdout.emit('data', '{"truncated":');
    tick(11999);
    assert.ok(!old.killed);
    tick(1);
    assert.ok(old.killed);
    assert.match(run('combinedState.error.message'), /初始化超时/);
    assert.equal(run('combinedState.error.code'), 'BRIDGE_INIT_TIMEOUT');
    tick(1000);
    const child = children[1];
    old.init();
    old.emit('exit', 1);
    old.stdin.emit('error', new Error('old pipe'));
    assert.equal(run('initialized'), false);
    child.init();
    assert.equal(run('combinedState.pet.bridgeConnected'), true);
    assert.equal(run('combinedState.error'), null);
    assert.equal(child.requests(quotaRead).length, 1);
    assert.equal(child.requests(threadRead).length, 1);
  }
  {
    const { children, run, tick, output } = simulatedBridge(platform);
    const child = children[0];
    child.init();
    const replyQuota = usedPercent => child.reply({ id: child.requests(quotaRead).at(-1).id,
      result: { rateLimits: { primary: { usedPercent } } } });
    replyQuota(12);
    assert.equal(run('diagnosticsSnapshot().polling.threadListTimeoutMs'), 90000);
    for (const used of [15, 17]) {
      pollFor(tick, 20000);
      run("handleCommand('refresh')");
      replyQuota(used);
      assert.equal(run('combinedState.quota.primary.usedPercent'), used);
    }
    pollFor(tick, 15500);
    assert.equal(child.requests(threadRead).length, 1, 'one slow local listing, no duplicate work');
    assert.equal(child.requests(quotaRead).length, 3);
    assert.ok(!child.killed);
    assert.ok(!output.some(p => p.type === 'error'));
    child.reply({ id: child.requests(threadRead)[0].id, result: { data: [{ id:'slow', name:'slow title' }] } });
    assert.equal(run("threadMetadata.get('slow').title"), 'slow title');
    assert.equal(run('pending.size'), 0);
    assert.equal(run('combinedState.error'), null);
    run('readThreads()');
    tick(45000); // resume with a pending list still within its own deadline
    assert.ok(!child.killed);
    assert.equal(child.requests(threadRead).length, 2);
    replyQuota(21);
    assert.equal(run('combinedState.quota.primary.usedPercent'), 21);
    tick(45000);
    assert.ok(child.killed, 'an actually stale list is discarded on wake');
  }
  {
    const { children, run, tick } = simulatedBridge(platform);
    const child = children[0];
    child.init();
    child.reply({ id: child.requests(quotaRead)[0].id, error: { message:'ECONNRESET' } });
    pollFor(tick, 90000);
    assert.equal(run('combinedState.pet.threadsError'), true);
    assert.equal(run('combinedState.error.scope'), 'quota');
    child.reply({id:child.requests(threadRead).at(-1).id, result:{data:[]}});
    assert.equal(run('combinedState.error.message'), 'ECONNRESET');
    assert.equal(run('combinedState.error.code'), 'QUOTA_FAILED');
    assert.equal(run('combinedState.pet.threadsError'), null);
    run('readRateLimits()');
    child.reply({id:child.requests(quotaRead).at(-1).id,result:{rateLimits:{primary:{usedPercent:55}}}});
    assert.equal(run('combinedState.error'), null);
  }
  {
    // A slow list timed out while quota reads stayed healthy. A retry took
    // another 86 seconds. Both replies can contain a since-deleted session.
    const { children, run, tick, output } = simulatedBridge(platform);
    const child = children[0];
    child.init();
    const removed = { id: 'removed', source: 'vscode', status: { type: 'active' } };
    const replyWeekly = usedPercent => child.reply({ id: child.requests(quotaRead).at(-1).id,
      result: { rateLimits: { ...weeklyOnly, primary: { ...week, usedPercent } } } });
    replyWeekly(10);
    run("sessionReader.classify('removed',{source:'vscode'});markActive('removed',Date.now());emitPetState()");
    assert.equal(run("combinedState.pet.tasks[0].id"), 'removed');
    pollFor(tick, 90000);
    assert.equal(child.requests(threadRead).length, 2);
    assert.equal(run('combinedState.error.scope'), 'threads');
    child.reply({ method: 'thread/deleted', params: { threadId: removed.id } });
    assert.equal(run('combinedState.pet.tasks.length'), 0);
    child.reply({ id: child.requests(threadRead)[0].id, result: { data: [removed] } });
    for (const used of [11, 12, 13, 14]) {
      pollFor(tick, 20000);
      run("handleCommand('refresh')");
      replyWeekly(used);
      assert.equal(run('combinedState.quota.secondary.usedPercent'), used);
      assert.equal(run('combinedState.quota.proWeeklyOnly'), true);
      assert.equal(run('combinedState.pet.threadsError'), true);
      assert.equal(run('combinedState.error.scope'), 'threads');
      assert.equal(run('combinedState.pet.tasks.length'), 0);
    }
    pollFor(tick, 6000);
    assert.equal(child.requests(threadRead).length, 2, 'refresh must share the outstanding retry');
    child.reply({ id: child.requests(threadRead)[1].id, result: { data: [
      removed, { id: 'current', source: 'vscode', status: { type: 'active' } },
    ] } });
    assert.equal(run("combinedState.pet.tasks.map(t => t.id).join(',')"), 'current');
    assert.equal(run('combinedState.pet.threadsError'), null);
    assert.equal(run('combinedState.error'), null);
    assert.equal(run('combinedState.quota.secondary.usedPercent'), 14);
    assert.equal(run('pending.size'), 0);
    assert.equal(children.length, 1);
    assert.ok(!child.killed);
    assert.deepEqual(output.filter(p => p.type === 'error').map(p => p.scope), ['threads']);
  }
  for (const stalled of [quotaRead, threadRead]) {
    const { children, run, tick, output } = simulatedBridge(platform);
    const child = children[0];
    child.init();
    const quota = usedPercent => ({ rateLimits: { primary: { usedPercent } } });
    const good = stalled === quotaRead ? threadRead : quotaRead;
    child.reply({ id: child.requests(good)[0].id, result: good === threadRead ? { data: [] } : quota(29) });
    run("handleCommand('refresh');handleCommand('refresh')");
    child.reply({ id: child.requests(good).at(-1).id, result: good === threadRead ? { data: [] } : quota(29) });
    const deadline = stalled === quotaRead ? 15000 : 90000;
    pollFor(tick, deadline - 1);
    assert.equal(child.requests(stalled).length, 1);
    tick(1);
    assert.equal(child.requests(stalled).length, 2);
    assert.ok(output.some(p => p.type === 'error' && p.scope === (stalled === quotaRead ? 'quota' : 'threads')));
    const expectedCode = stalled === quotaRead ? 'QUOTA_TIMEOUT' : 'THREAD_LIST_TIMEOUT';
    assert.equal(run('combinedState.error.code'), expectedCode);
    assert.equal(run('combinedState.error.retryable'), true);
    child.reply({ id: child.requests(stalled)[0].id, result: stalled === quotaRead ? quota(90) : { data: [{ id: 'expired', status: { type:'active' } }] } });
    assert.equal(run('pending.size'), 1);
    assert.equal(run("activity.has('expired')"), false);
    assert.equal(run('combinedState.quota?.primary.usedPercent'), stalled === quotaRead ? undefined : 29);
    child.reply({ id: child.requests(stalled)[1].id, result: stalled === quotaRead ? quota(42) : { data: [] } });
    assert.equal(run('pending.size'), 0);
    assert.equal(run('combinedState.error'), null);
    assert.equal(run('combinedState.quota.primary.usedPercent'), stalled === quotaRead ? 42 : 29);
    tick(1000);
    run("for(let i=0;i<20;i++) handleCommand('refresh')");
    assert.equal(child.requests(stalled).length, 3);
    child.reply({ id: child.requests(good).at(-1).id, result: good === threadRead ? { data: [] } : quota(29) });
    pollFor(tick, deadline);
    assert.equal(child.requests(stalled).length, 4);
    pollFor(tick, deadline);
    assert.equal(run('pending.size'), 0);
    assert.equal(run('combinedState.pet.bridgeConnected'), false);
    assert.ok(child.killed);
    assert.equal(run('combinedState.error.scope'), 'bridge');
    assert.equal(run('combinedState.error.code'), expectedCode);
    tick(1000);
    const replacement = children[1];
    replacement.init();
    assert.equal(run('combinedState.pet.bridgeConnected'), true);
    child.reply({ method:'account/rateLimits/updated',params:quota(99) });
    child.emit('exit', 1);
    assert.equal(run('combinedState.quota.primary.usedPercent'), stalled === quotaRead ? 42 : 29);
    assert.equal(run('appServerRestartTimer'), null);
  }
  {
    const { children, run, tick } = simulatedBridge(platform);
    children[0].init();
    run("sessionReader.classify('live',{source:'vscode'});markActive('live',Date.now());emitPetState()");
    assert.equal(run('pollDelay(Date.now())'), 200);
    run("for (let i=0;i<30;i++) handleCommand('reconnect')");
    assert.equal(children.length, 2);
    assert.ok(children[0].killed);
    assert.equal(run('combinedState.pet.counts.running'), 1);
    const child = children[1];
    child.init();
    child.reply({id:child.requests(quotaRead)[0].id,result:{rateLimits:{primary:{usedPercent:77}}}});
    child.reply({id:child.requests(threadRead)[0].id,result:{data:[]}});
    tick(90000);
    assert.equal(children.length, 2, 'A healthy server only needs a fresh read on wake');
    assert.equal(child.requests(quotaRead).length, 2);
    assert.equal(child.requests(threadRead).length, 2);
    tick(90000);
    assert.ok(child.killed, 'A stale in-flight request after wake must not block a refresh');
    assert.equal(run('combinedState.quota.primary.usedPercent'), 77);
    assert.equal(children.length, 3);
    children[2].stdin.emit('error',new Error('pipe closed'));
    run("handleCommand('reconnect')");
    tick(1000);
    assert.equal(children.length, 4, 'Manual reconnection cancels a pending restart');
    assert.equal(run('appServerRestartTimer'), null);
  }
  {
    const { children, run, tick } = simulatedBridge(platform);
    children[0].init();
    run(`
      const ids=['ended','new-turn','local'];
      ids.forEach(id=>sessionReader.classify(id,{source:'vscode'}));
      applyRuntimeStatus(ids[0],{type:'active'});
      ledger.start(ids[1],Date.now()-4000,'prior-id','session');
      applyRuntimeStatus(ids[1],{type:'active'});
      markActive(ids[2],Date.now());
      handleCommand('reconnect');
    `);
    tick(500);
    run("ledger.start('new-turn',Date.now(),'new-id','session')");
    const child = children[1];
    child.init();
    child.reply({id:child.requests(threadRead)[0].id,result:{
      data:['ended','new-turn','local'].map(id=>({id,status:{type:'idle'}})),
    }});
    assert.equal(run("activity.get('ended').state"),'ready');
    assert.equal(run("activity.get('new-turn').state"),'active');
    assert.equal(run("activity.get('local').state"),'active');
  }
  {
    const { children, run, tick, output, runIdleScheduler } = simulatedBridge(platform);
    const child = children[0];
    child.init();
    child.reply({id:child.requests(quotaRead)[0].id,result:{rateLimits:{primary:{usedPercent:77}}}});
    child.reply({id:child.requests(threadRead)[0].id,result:{data:[]}});
    output.length = 0;
    for (let i=0;i<120;i++) {
      assert.equal(run('pollDelay(Date.now())'), 500);
      tick(500);
    }
    assert.equal(output.filter(p => p.type === 'pet-state').length, 12);
    assert.equal(run('pollDelay(Date.now())'), 1000);
    // After 120 polls in the first minute, require just 540 in the next nine.
    assert.equal(runIdleScheduler(9 * 60_000), 540);
    const beats = output.filter(p => p.type === 'pet-state');
    assert.equal(beats.length, 120);
    for (let i=1;i<beats.length;i++) assert.equal(beats[i].fetchedAt-beats[i-1].fetchedAt, 5);
    assert.equal(children.length, 1, 'long idle must not restart a healthy bridge');
    assert.equal(child.requests(quotaRead).length, 1, 'activity polls must not force quota reads');
    run("sessionReader.classify('question',{source:'vscode'});applyRuntimeStatus('question',{type:'active',activeFlags:['waitingOnApproval']})");
    assert.equal(run('pollDelay(Date.now())'), 200);
    run("applyRuntimeStatus('question',{type:'idle'})");
    assert.equal(run('pollDelay(Date.now())'), 500);
  }
}
console.log('PASS: isolated bridge timeouts, old replies, reconnection, merged refreshes, wake and idle polling');
