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
vm.runInContext(source.split("process.stdin.setEncoding('utf8');")[0], context);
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
const readQuota = evaluate('normalizeQuota');
const pushQuota = evaluate('normalizeQuotaUpdate');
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
