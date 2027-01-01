'use strict';

const { spawn } = require('child_process');
const { createHash } = require('crypto');
const fs = require('fs');
const path = require('path');
const { ActivityLedger, SessionActivityReader, SessionIndexReader } = require(path.join(__dirname, '../../windows-companion/', 'activity-state.js'));
const { dataDirectory, codexProfileRoots, macCodexCandidates, desktopLogDirectories } = require(path.join(__dirname, '../../windows-companion/', 'platform-paths.js'));

const { codexBucket, normalizeQuota, normalizeQuotaUpdate } = require('./quota.cjs');
const { createLogReader, latestLog } = require('./desktop-log.cjs');
const { createTaskProjection } = require('./projection.cjs');
const { timeoutCode, bridgeError, commandReader } = require('./protocol.cjs');

let nextId = 10;
let initialized = false;
let shuttingDown = false;
let appServer = null;
let initializeBy = 0;
let lastManualRefreshAt = -Infinity;
let lastReconnectAt = -Infinity;
let lastPollAt = 0;
let idleSince = Date.now();
let quotaInFlight = false;
let quotaRefreshQueued = false;
let quotaEventRevision = 0;
let initialQuotaRetryAvailable = true;
let lastQuotaRequestAt = 0;
let quotaAfterTurnTimer = null;
let threadsInFlight = false;
let threadsError = null;
const projection = createTaskProjection();
let currentLogPath = null;
let lastLogDiscoveryAt = 0;
let cachedLogDirectories = [];
let logDirectoriesExpireAt = 0;
let lastRecentSessionSweepAt = 0;
let activityTimer = null;
let appServerRestartTimer = null;
let appServerRestartAttempts = 0;
let resolvedCodexExecutable = null;

const pending = new Map();
const consecutiveTimeouts = { quota: 0, threads: 0 };
const activity = new Map();
const previousQuotaTaskStates = new Map();
const ledger = new ActivityLedger(activity, acceptThreadEvent);
// Recent desktop approval-response logs omit conversationId. Keep the owning
// task by request ID so only the matching waiting state is released.
const approvalThreads = new Map();
// A permission tool call is not proof that a person must click: auto_review
// routes it to a reviewer agent. The desktop records the effective reviewer
// for each turn before its session tool calls arrive.
const reviewerByThread = new Map();
const manualWaitingThreads = new Set();
const runtimeStatusByThread = new Map();
const interruptedRuntimeTasks = new WeakSet();
const observedThreads = new Set();
const monitorStartedAt = Date.now();
const threadMetadata = new Map();
const BRIDGE_VERSION = fs.readFileSync(path.resolve(__dirname, '../../VERSION.txt'), 'utf8').trim();
const READY_TTL_MS = 10 * 60 * 1000;
const ACTIVE_STALE_MS = 12 * 60 * 60 * 1000;
const MAX_REMOVED_THREADS = 256;
const removedThreads = new Map();
const LOG_SCAN_BYTES = 4 * 1024 * 1024;
const ACTIVE_POLL_MS = 200;
const IDLE_POLL_MS = 500;
const LONG_IDLE_POLL_MS = 1000;
const LONG_IDLE_AFTER_MS = 60_000;
const WAKE_GAP_MS = 15_000;
const INITIALIZE_TIMEOUT_MS = 12_000;
const REQUEST_TIMEOUT_MS = 15_000;
// thread/list can rebuild local session metadata. A healthy server can answer
// quota reads in parallel while this single request is still in progress.
const THREAD_LIST_TIMEOUT_MS = 90_000;
const requestTimeout = kind => kind === 'threads' ? THREAD_LIST_TIMEOUT_MS : REQUEST_TIMEOUT_MS;
const RECENT_SESSION_SCAN_MS = 3000;
const LOG_DISCOVERY_MS = 1000;
const LOG_DIRECTORY_CACHE_MS = 30 * 1000;
const dataRoot = dataDirectory();
const stateFile = path.join(dataRoot, 'bridge-state.json');
const combinedState = { pet: null, quota: null, error: null, diagnostics: null, updatedAt: 0 };
const profileRoots = codexProfileRoots();
const sourceHealth = {
  appServer: { available: false, lastSuccessAt: 0, lastErrorAt: 0, error: null },
  session: { available: false, lastSuccessAt: 0, lastErrorAt: 0, error: null },
  desktopLog: { available: false, lastSuccessAt: 0, lastErrorAt: 0, error: null },
};
const sessionReader = new SessionActivityReader(profileRoots.map(root => path.join(root, 'sessions')), ledger, fs,
  (id, event) => event.promptType === 'input' || manualWaitingThreads.has(id) || reviewerByThread.get(id) === 'user',
  (id, at) => changeThreadVisibility(id, 'missing', at));
const sessionIndexReader = new SessionIndexReader(profileRoots, rememberSessionTitle, fs);
let sessionSourceAvailable = false;
let lastHeartbeatAt = 0;

// Never restore prior tasks from the UI cache. Restore only bounded, title-free
// watermarks so replaying a log after a restart cannot undo a deletion.
function threadKey(id) {
  return createHash('sha256').update(id).digest('hex');
}
function restoreRemovals() {
  try {
    const previous = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    if (Array.isArray(previous.pet?.tasks) && monitorStartedAt - previous.updatedAt < ACTIVE_STALE_MS) {
      for (const { id } of previous.pet.tasks) {
        if (typeof id === 'string') sessionReader.watchPrevious(id, previous.rolloutParents?.[threadKey(id)]);
      }
    }
    const records = previous.removedThreads;
    if (!Array.isArray(records)) return;
    for (const { key, state, at } of records.slice(-MAX_REMOVED_THREADS)) {
      if (!/^[a-f0-9]{64}$/.test(key) || !['deleted', 'archived', 'missing', 'restored'].includes(state)) continue;
      if (Number.isFinite(at) && at <= monitorStartedAt && monitorStartedAt - at < ACTIVE_STALE_MS) {
        removedThreads.set(key, { key, state, at });
      }
    }
  } catch { /* No prior cache or an incomplete snapshot. */ }
}
function threadRemoval(id) {
  if (!removedThreads.size || !id || typeof id !== 'string') return;
  return removedThreads.get(threadKey(id));
}
function threadHidden(id) {
  const record = threadRemoval(id);
  return !!record && record.state !== 'restored';
}
function acceptThreadEvent(id, at, source) {
  const record = threadRemoval(id);
  if (!record) return true;
  if (at <= record.at) return false;
  if (record.state === 'restored') return true;
  // A genuinely new turn can follow a file move or an unarchive by another
  // desktop process. Mere status/list responses can be stale and cannot revive it.
  if (record.state === 'deleted' || source !== 'session') return false;
  changeThreadVisibility(id, 'restored', at - 1);
  return true;
}
function changeThreadVisibility(id, state, at = Date.now()) {
  if (!id || typeof id !== 'string') return;
  const key = threadKey(id);
  const prior = removedThreads.get(key);
  if (prior && (at < prior.at || prior.state === 'deleted' || (at === prior.at && state === prior.state))) return;
  removedThreads.delete(key);
  removedThreads.set(key, { key, state, at });
  if (removedThreads.size > MAX_REMOVED_THREADS) removedThreads.delete(removedThreads.keys().next().value);
  projection.invalidate();
  if (state === 'restored') return;
  forgetApprovals(id);
  for (const cache of [activity, ledger.latest, threadMetadata, observedThreads, runtimeStatusByThread,
    previousQuotaTaskStates, reviewerByThread, manualWaitingThreads]) cache.delete(id);
  sessionReader.forget(id);
}

function findCodexExecutable() {
  if (process.env.CODEX_EXE && fs.existsSync(process.env.CODEX_EXE)) return process.env.CODEX_EXE;
  if (process.platform === 'darwin') {
    for (const candidate of macCodexCandidates()) {
      try { fs.accessSync(candidate, fs.constants.X_OK); return candidate; } catch {}
    }
  }
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    const binRoot = path.join(process.env.LOCALAPPDATA, 'OpenAI', 'Codex', 'bin');
    try {
      const candidates = fs.readdirSync(binRoot, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => path.join(binRoot, entry.name, 'codex.exe'))
        .filter((candidate) => fs.existsSync(candidate))
        .map((candidate) => ({ candidate, mtime: fs.statSync(candidate).mtimeMs }))
        .sort((a, b) => b.mtime - a.mtime);
      if (candidates.length) return candidates[0].candidate;
    } catch {}
  }
  return 'codex';
}

function sourceSucceeded(name, available = true) {
  const item = sourceHealth[name];
  if (!item) return;
  item.available = available;
  if (available) item.lastSuccessAt = Date.now();
  item.error = null;
}
function sourceFailed(name, error) {
  const item = sourceHealth[name];
  if (!item) return;
  item.available = false;
  item.lastErrorAt = Date.now();
  item.error = String(error?.message || error || 'unknown').slice(0, 240);
}
function diagnosticsSnapshot() {
  return {
    bridgeVersion: BRIDGE_VERSION,
    platform: process.platform,
    codexExecutable: resolvedCodexExecutable,
    profileRoots: [...profileRoots],
    currentLogPath,
    sources: JSON.parse(JSON.stringify(sourceHealth)),
    polling: {
      activeMs: ACTIVE_POLL_MS,
      idleMs: IDLE_POLL_MS,
      longIdleMs: LONG_IDLE_POLL_MS,
      requestTimeoutMs: REQUEST_TIMEOUT_MS,
      threadListTimeoutMs: THREAD_LIST_TIMEOUT_MS,
      recentSessionScanMs: RECENT_SESSION_SCAN_MS,
      session: { ...sessionReader.lastPoll },
      sessionIndex: { ...sessionIndexReader.lastPoll },
    },
  };
}
function writeCombinedState() {
  fs.mkdirSync(dataRoot, { recursive: true });
  for (const [key, record] of removedThreads) {
    if (combinedState.updatedAt - record.at >= ACTIVE_STALE_MS) removedThreads.delete(key);
  }
  combinedState.removedThreads = [...removedThreads.values()];
  combinedState.rolloutParents = {};
  for (const { id } of combinedState.pet?.tasks || []) {
    const parents = sessionReader.verifiedParents(id);
    if (parents.length) combinedState.rolloutParents[threadKey(id)] = parents;
  }
  combinedState.diagnostics = diagnosticsSnapshot();
  const json = JSON.stringify(combinedState);
  // The UI must never observe a half-written JSON document. Tests and very old
  // embedded runtimes may provide only writeFileSync, so keep a direct fallback.
  if (typeof fs.renameSync !== 'function') { fs.writeFileSync(stateFile, json, 'utf8'); return; }
  const temporary = stateFile + '.tmp-' + String(process.pid || 'bridge');
  try {
    fs.writeFileSync(temporary, json, 'utf8');
    fs.renameSync(temporary, stateFile);
  } catch (error) {
    try { if (typeof fs.unlinkSync === 'function') fs.unlinkSync(temporary); } catch {}
    fs.writeFileSync(stateFile, json, 'utf8');
  }
}
function persist(payload) {
  if (payload.type === 'pet-state') {
    combinedState.pet = payload;
    if (combinedState.error?.scope === 'activity') combinedState.error = null;
  }
  else if (payload.type === 'snapshot') {
    combinedState.quota = payload;
    if (combinedState.error?.scope === 'quota') combinedState.error = null;
  }
  else if (payload.type === 'error') {
    if (payload.scope === 'activity' && combinedState.error?.scope === payload.scope && combinedState.error.message === payload.message) return;
    // Keep an outstanding quota or activity error in the shared snapshot.
    // Thread health is independent and also available via pet.threadsError.
    if (payload.scope !== 'threads' || !combinedState.error || combinedState.error.scope === 'threads')
      combinedState.error = payload;
  }
  combinedState.updatedAt = Date.now();
  try { writeCombinedState(); } catch {}
  if (process.parentPort) process.parentPort.postMessage(payload);
  else process.stdout.write(JSON.stringify(payload) + '\n');
}

function send(message) {
  if (appServer && appServer.stdin && appServer.stdin.writable) {
    appServer.stdin.write(JSON.stringify(message) + '\n');
  }
}
function request(method, params, kind) {
  if (!initialized) return;
  const id = nextId++;
  pending.set(id, {
    kind, sentAt: Date.now(), quotaRevision: quotaEventRevision,
    changedStatuses: kind === 'threads' ? new Set() : null,
  });
  send({ id, method, ...(params === undefined ? {} : { params }) });
  return id;
}
function readRateLimits(queueIfBusy = false) {
  if (!initialized) return;
  if (quotaInFlight) { if (queueIfBusy) quotaRefreshQueued = true; return; }
  quotaInFlight = true;
  lastQuotaRequestAt = Date.now();
  request('account/rateLimits/read', undefined, 'quota');
}
function readThreads() {
  if (!initialized || threadsInFlight) return;
  threadsInFlight = true;
  request('thread/list', {
    limit: 100,
    archived: false,
    // Explicitly include every documented top-level producer. Child sources
    // are still rejected by threadScope/session metadata before display.
    sourceKinds: ['cli', 'vscode', 'exec', 'appServer'],
    sortKey: 'updated_at',
    sortDirection: 'desc',
  }, 'threads');
}

function scheduleQuotaAfterTurn() {
  if (shuttingDown || quotaAfterTurnTimer) return;
  const delay = Math.max(1200, 5000 - (Date.now() - lastQuotaRequestAt));
  quotaAfterTurnTimer = setTimeout(() => {
    quotaAfterTurnTimer = null;
    readRateLimits(true);
  }, delay);
}

function extractConversationId(line) {
  const match = line.match(/(?:conversationId|threadId)=([0-9a-f-]{20,})/i);
  return match ? match[1] : null;
}
function lineTimestamp(line) {
  const value = Date.parse(line.slice(0, 24));
  return Number.isFinite(value) ? value : Date.now();
}
function markActive(threadId, timestamp) {
  ledger.start(threadId, timestamp);
}
function markWaiting(threadId, timestamp) {
  ledger.wait(threadId, timestamp);
}
function markReady(threadId, timestamp, turnId) {
  ledger.finish(threadId, 'ready', timestamp, turnId);
}
function markFailed(threadId, timestamp, turnId) {
  ledger.finish(threadId, 'failed', timestamp, turnId);
}
function forgetApprovals(threadId) {
  if (!threadId) return;
  for (const [requestId, owner] of approvalThreads) {
    if (owner === threadId) approvalThreads.delete(requestId);
  }
}

function cleanTitle(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, 80);
}
function rememberThreads(result, query) {
  if (!result || !Array.isArray(result.data)) return;
  for (const thread of result.data) {
    if (!thread || !thread.id || threadHidden(thread.id)) continue;
    let scope = sessionReader.classify(thread.id, thread);
    // thread/list defaults to interactive cli/vscode sources. Some Codex
    // versions omit the source field from the returned summary, so trust the
    // filtered app-server result after the explicit child/ephemeral checks.
    if (scope === 'unknown') scope = sessionReader.classify(thread.id, {...thread, source:'appServer'});
    // macOS desktop log paths vary by client. Recent local root sessions provide
    // lifecycle-only fallback; sub-agent sessions are not separate tray tasks.
    if (process.platform === 'darwin' && Number.isFinite(thread.updatedAt)
        && Date.now() - thread.updatedAt * 1000 < ACTIVE_STALE_MS
        && scope === 'root') observedThreads.add(thread.id);
    const existing = threadMetadata.get(thread.id);
    const title = cleanTitle(thread.name)
      || (existing && existing.title)
      || cleanTitle(thread.preview);
    threadMetadata.set(thread.id, {
      title: title || ('任务 ' + String(thread.id).slice(-6)),
      updatedAt: Number.isFinite(thread.updatedAt) ? thread.updatedAt * 1000 : 0,
      kind: 'codex',
    });
    // A list may have been collected before a live status change or completion.
    // Keep useful titles, but never let that older snapshot undo the newer event.
    if (query && (query.changedStatuses.has(thread.id) ||
        ledger.latest.get(thread.id)?.lastEventAt > query.sentAt)) continue;
    applyRuntimeStatus(thread.id, thread.status, Date.now());
  }
}
function rememberSessionTitle(entry) {
  if (!entry?.id || !cleanTitle(entry.thread_name) || threadHidden(entry.id)) return;
  const updatedAt = Date.parse(entry.updated_at || '') || 0;
  const previous = threadMetadata.get(entry.id);
  if (!previous || updatedAt >= previous.updatedAt) {
    threadMetadata.set(entry.id, { title: cleanTitle(entry.thread_name), updatedAt, kind: previous?.kind || 'codex' });
  }
}
function readSessionIndexTitles() {
  try { sessionIndexReader.poll(); }
  catch (error) { sourceFailed('session', error); }
}

function applyRuntimeStatus(threadId, status, timestamp = Date.now()) {
  if (!threadId || !status || threadHidden(threadId) || sessionReader.scopes.get(threadId) === 'excluded') return;
  const type = String(status.type || status).toLowerCase();
  const flags = Array.isArray(status.activeFlags) ? status.activeFlags.map(String) : [];
  const waiting = flags.some(flag => /waitingOnApproval|waitingOnUserInput/i.test(flag));
  const previous = runtimeStatusByThread.get(threadId);
  const current = type + ':' + flags.sort().join(',');
  const live = activity.get(threadId);
  if (previous === current && type === 'active' && live && !live.terminal
      && waiting === live.approvals.has('app-server-status')) {
    // Keep an unchanged runtime heartbeat from changing the visible event time.
    live.lastRuntimeAt = timestamp;
    return;
  }
  runtimeStatusByThread.set(threadId, current);
  if (type === 'active') {
    observedThreads.add(threadId);
    if (!sessionReader.isRoot(threadId)) sessionReader.classify(threadId, {source:'appServer'});
    if (waiting) {
      // Another turn can reach its first question before its start log is visible.
      // Only a live active status has this authority, not a replayed approval log.
      if (ledger.latest.get(threadId)?.terminal) markActive(threadId, timestamp);
      manualWaitingThreads.add(threadId);
      ledger.wait(threadId, timestamp, 'app-server-status');
    }
    else {
      manualWaitingThreads.delete(threadId);
      const item = ledger.latest.get(threadId);
      if (item && !item.terminal) ledger.progress(threadId, timestamp, item.state === 'waiting', 'app-server-status');
      else markActive(threadId, timestamp);
    }
  } else {
    manualWaitingThreads.delete(threadId);
    if (type === 'systemerror') markFailed(threadId, timestamp);
    // The first idle after reconnect completes only the exact task previously
    // seen active by the service, never a newer local turn in the same thread.
    else if (previous?.startsWith('active:') || (type === 'idle' && interruptedRuntimeTasks.has(live))) {
      markReady(threadId, timestamp);
    }
  }
}

function processLogLine(line) {
  if (!line) return;
  let threadId = extractConversationId(line);
  const timestamp = lineTimestamp(line);
  if (Date.now() - timestamp >= ACTIVE_STALE_MS) return;
  if (threadId && /\bresponse_routed\b/.test(line) && /\berrorCode=null\b/.test(line)) {
    const method = line.match(/\bmethod=thread\/(delete|archive|unarchive)(?=\s|$)/)?.[1];
    if (method) {
      changeThreadVisibility(threadId, { delete: 'deleted', archive: 'archived', unarchive: 'restored' }[method], timestamp);
      return;
    }
  }
  if (threadId && !acceptThreadEvent(threadId, timestamp)) return;
  const turnId = line.match(/(?:turnId|latestTurnId)=([0-9a-f-]{20,})/i)?.[1] || null;
  if (threadId && line.includes('Reasoning summary turn-start config resolved')) {
    const reviewer = line.match(/\bresolvedApprovalsReviewer=(user|auto_review)\b/i)?.[1]?.toLowerCase();
    if (reviewer) reviewerByThread.set(threadId, reviewer);
    else reviewerByThread.delete(threadId);
  } else if (threadId && line.includes('maybe_resume_success') && !reviewerByThread.has(threadId)) {
    const reviewer = line.match(/\bderivedApprovalsReviewer=(user|auto_review)\b/i)?.[1]?.toLowerCase();
    if (reviewer) reviewerByThread.set(threadId, reviewer);
  }
  const approvalMethod = /item\/(?:commandExecution|fileChange|permissions)\/requestApproval|item\/tool\/requestUserInput/i.test(line);
  const responseLine = line.includes('Sending server response') || line.includes('serverRequest/resolved');
  const requestId = line.match(/(?:serverRequestId|requestId)=([^\s]+)/i)?.[1]
    || (responseLine ? line.match(/\bid=([^\s]+)/i)?.[1] : null);
  if (!threadId && responseLine && requestId) threadId = approvalThreads.get(requestId) || null;

  const isStart = line.includes('Reasoning summary turn-start config resolved')
    || line.includes('Received turn/started for unknown conversation');
  const isComplete = line.includes('[desktop-notifications] show turn-complete')
    || line.includes('Received turn/completed for unknown conversation');
  const isFailure = line.includes('[desktop-notifications] show turn-failed')
    || line.includes('[desktop-notifications] show turn-error');
  const userInput = /\bmethod=(?:item\/tool\/requestUserInput|request_user_input)\b/i.test(line);
  const userFacing = line.includes('reveal requested');
  const autoReviewed = reviewerByThread.get(threadId) === 'auto_review';
  const isWaiting = !responseLine && (userInput || (approvalMethod && (!autoReviewed || userFacing)));
  const isResolved = responseLine && ((requestId && approvalThreads.has(requestId)) ||
    (approvalMethod && (!autoReviewed || userFacing)));
  const isStopped = line.includes('method=turn/interrupt') && line.includes('errorCode=null');
  const isProgress = line.includes('Reasoning summary item completed')
    || line.includes('Reasoning summary part added');
  if (threadId && (isStart || isComplete || isFailure || isWaiting || isStopped || line.includes('maybe_resume_success'))) {
    observedThreads.add(threadId);
  }

  // This desktop event is emitted for a real Codex turn. Trust it immediately
  // so activity still works when a client build delays thread/list or stores
  // sessions in a location the companion cannot scan. Later child metadata can
  // still revoke the provisional root classification.
  if (threadId && line.includes('Reasoning summary turn-start config resolved')
      && sessionReader.scopes.get(threadId) !== 'excluded') {
    sessionReader.classify(threadId, { source: 'desktop' });
    const existing = threadMetadata.get(threadId);
    if (!existing) threadMetadata.set(threadId, {
      title: 'Codex 任务 ' + String(threadId).slice(-6), updatedAt: timestamp, kind: 'codex',
    });
  }

  if (sessionReader.scopes.get(threadId) === 'excluded') return;
  if (isStart) ledger.start(threadId, timestamp, turnId);
  else if (isStopped) { ledger.finish(threadId, 'stopped', timestamp, turnId); forgetApprovals(threadId); }
  else if (isFailure) { ledger.finish(threadId, 'failed', timestamp, turnId, timestamp < monitorStartedAt); forgetApprovals(threadId); }
  else if (isComplete) {
    // Untagged notifications must not complete a newer, session-identified turn.
    if (turnId || !ledger.latest.get(threadId)?.confirmed) ledger.finish(threadId, 'ready', timestamp, turnId, timestamp < monitorStartedAt);
    forgetApprovals(threadId);
  }
  else if (line.includes('maybe_resume_success') && turnId && /latestTurnStatus=(completed|interrupted|failed)\b/.test(line)) {
    // A resumed thread can expose a terminal status even after an app crash
    // prevented its final session event from being flushed.
    const status = line.match(/latestTurnStatus=(\w+)/)[1];
    ledger.reconcile(threadId, status === 'completed' ? 'ready' : status === 'failed' ? 'failed' : 'stopped', timestamp, turnId);
    forgetApprovals(threadId);
  }
  else if (isWaiting) {
    if (threadId && requestId) approvalThreads.set(requestId, threadId);
    ledger.wait(threadId, timestamp, requestId);
  }
  else if (isResolved || isProgress) {
    ledger.progress(threadId, timestamp, isResolved, requestId);
    if (isResolved && requestId) approvalThreads.delete(requestId);
  }
}

function logDirectories(now = Date.now()) {
  if (!cachedLogDirectories.length || now >= logDirectoriesExpireAt) {
    cachedLogDirectories = desktopLogDirectories();
    logDirectoriesExpireAt = now + LOG_DIRECTORY_CACHE_MS;
  }
  return cachedLogDirectories;
}
const logReader = createLogReader(fs, LOG_SCAN_BYTES, processLogLine);
function latestDesktopLog() {
  return latestLog(fs, logDirectories());
}

function pruneActivity() {
  const now = Date.now();
  for (const [threadId, item] of activity) {
    if ((item.state === 'ready' || item.state === 'failed') && now - item.lastEventAt > READY_TTL_MS) activity.delete(threadId);
    else if (!item.terminal && now - Math.max(item.lastEventAt, item.lastRuntimeAt || 0) > ACTIVE_STALE_MS) activity.delete(threadId);
  }
}
function emitPetState() {
  pruneActivity();
  const now = Date.now();
  const view = projection.collect(activity, sessionReader, threadMetadata, now, previousQuotaTaskStates, scheduleQuotaAfterTurn);
  const source = runtimeStatusByThread.size ? 'app-server-status+session-events' : sessionSourceAvailable ? 'session-events+desktop-log' : currentLogPath ? 'desktop-log' : 'unavailable';
  const last = combinedState.pet;
  if (!projection.shouldEmit() && last && last.source === source && last.threadsError === threadsError &&
      last.bridgeConnected === initialized && last.sources.session === sessionSourceAvailable &&
      last.sources.desktopLog === !!currentLogPath && now >= lastHeartbeatAt && now - lastHeartbeatAt < 5000) return;
  const payload = {
    type: 'pet-state', bridgeVersion: BRIDGE_VERSION, bridgeConnected: initialized, threadsError, ...view,
    source, sources: { appServer: initialized, session: sessionSourceAvailable, desktopLog: !!currentLogPath },
    fetchedAt: Math.floor(now / 1000),
  };
  projection.emitted();
  lastHeartbeatAt = now;
  persist(payload);
}
function pollDesktopActivity() {
  const now = Date.now();
  let activityError = null;
  try {
    let filePath = currentLogPath;
    if (now - lastLogDiscoveryAt >= LOG_DISCOVERY_MS) {
      const discovered = latestDesktopLog();
      lastLogDiscoveryAt = now;
      if (discovered) filePath = discovered;
      else if (filePath && !fs.existsSync(filePath)) filePath = null;
    }
    if (filePath) {
      logReader.read(filePath, filePath !== currentLogPath);
      currentLogPath = filePath;
      sourceSucceeded('desktopLog');
    } else {
      currentLogPath = null;
      sourceHealth.desktopLog.available = false;
    }
  } catch (error) {
    currentLogPath = null;
    sourceFailed('desktopLog', error);
    activityError = error;
  }
  try {
    // Keep the 200 ms hot path for live tasks, including unclassified ones.
    // Idle and historical sessions only need the regular discovery sweep.
    const sessionIds = new Set(activity.keys());
    let sweepStats;
    if (now - lastRecentSessionSweepAt >= RECENT_SESSION_SCAN_MS) {
      sweepStats = new Map();
      for (const id of sessionReader.recentIds(now, ACTIVE_STALE_MS, 64, sweepStats)) {
        if (threadRemoval(id)?.state !== 'deleted') sessionIds.add(id);
      }
      for (const id of observedThreads) sessionIds.add(id);
      for (const id of ledger.latest.keys()) sessionIds.add(id);
      lastRecentSessionSweepAt = now;
    }
    const available = sessionReader.poll(sessionIds, now, sweepStats);
    if (available > 0 || sessionReader.files.size > 0) {
      sessionSourceAvailable = true;
      sourceSucceeded('session');
    } else if (!sessionReader.files.size) {
      sessionSourceAvailable = false;
      sourceHealth.session.available = false;
    }
  } catch (error) {
    sourceFailed('session', error);
    activityError = activityError || error;
  }
  emitPetState();
  if (activityError && !currentLogPath && !sessionSourceAvailable) {
    persist(bridgeError('activity', '无法读取 Codex 活动记录: ' + activityError.message));
  }
}

function handleMessage(message) {
  if (message.id === 1) {
    if (initialized || !initializeBy) return;
    if (!message.result) { disconnect('Codex 数据服务初始化失败，正在自动重连', false, 'BRIDGE_START_FAILED'); return; }
    initializeBy = 0;
    initialized = true;
    sourceSucceeded('appServer');
    if (combinedState.error?.scope === 'bridge') combinedState.error = null;
    if (message.result.codexHome) {
      const root = path.resolve(message.result.codexHome);
      if (!profileRoots.includes(root)) profileRoots.push(root);
      sessionReader.addRoot(path.join(root, 'sessions'));
      sessionIndexReader.addRoot(root);
    }
    send({ method: 'initialized' });
    readRateLimits();
    readThreads();
    emitPetState();
    return;
  }
  if (message.id != null) {
    const query = pending.get(message.id);
    if (!query) return; // A superseded or timed-out response.
    const { kind } = query;
    pending.delete(message.id);
    consecutiveTimeouts[kind] = 0;
    appServerRestartAttempts = 0;
    if (kind === 'quota') {
      quotaInFlight = false;
      const stale = query.quotaRevision !== quotaEventRevision;
      // One catch-up read per connection if a partial push beat the initial
      // response. Never let a superseded error hide a newer notification.
      if (stale && initialQuotaRetryAvailable) quotaRefreshQueued = true;
      initialQuotaRetryAvailable = false;
      if (quotaRefreshQueued) {
        quotaRefreshQueued = false;
        const owner = appServer;
        setTimeout(() => { if (owner === appServer && !shuttingDown) readRateLimits(); }, 0);
      }
      if (stale) return;
    }
    if (kind === 'threads') threadsInFlight = false;
    if (message.error) {
      if (kind === 'threads') {
        threadsError = true;
        sourceFailed('appServer', message.error.message || 'thread/list failed');
      }
      persist(bridgeError(kind, message.error.message || 'Codex 返回了未知错误'));
      return;
    }
    if (kind === 'quota') {
      if (codexBucket(message.result)) persist(normalizeQuota(message.result));
      else persist(bridgeError('quota', '本次查询未返回 Codex 额度'));
    }
    if (kind === 'threads' && message.result) {
      if (threadsError) { threadsError = null; projection.invalidate(); }
      sourceSucceeded('appServer');
      rememberThreads(message.result, query);
      readSessionIndexTitles();
      if (combinedState.error?.scope === 'threads') combinedState.error = null;
      emitPetState();
    }
    return;
  }
  if (message.method === 'account/rateLimits/updated') {
    const snapshot = normalizeQuotaUpdate(message.params, combinedState.quota);
    if (snapshot) { quotaEventRevision += 1; persist(snapshot); }
    else readRateLimits();
  }
  const visibility = { 'thread/deleted': 'deleted', 'thread/archived': 'archived', 'thread/unarchived': 'restored' }[message.method];
  if (visibility && message.params?.threadId) {
    changeThreadVisibility(message.params.threadId, visibility);
    emitPetState();
    if (visibility === 'restored') readThreads();
    return;
  }
  if (message.method === 'thread/name/updated' || message.method === 'thread/started') readThreads();
  if (message.method === 'thread/status/changed') {
    const threadId = message.params?.threadId;
    if (threadHidden(threadId)) return;
    if (threadId && (threadMetadata.has(threadId) || sessionReader.isRoot(threadId))) {
      for (const query of pending.values()) query.changedStatuses?.add(threadId);
      applyRuntimeStatus(threadId, message.params.status, Date.now());
      emitPetState();
    } else readThreads();
  }
}

function resetAppServerConnection() {
  initializeBy = 0;
  initialized = false;
  quotaInFlight = false;
  quotaRefreshQueued = false;
  initialQuotaRetryAvailable = true;
  threadsInFlight = false;
  pending.clear();
  consecutiveTimeouts.quota = consecutiveTimeouts.threads = 0;
  for (const [id, status] of runtimeStatusByThread) {
    const item = activity.get(id);
    if (item && !item.terminal && status.startsWith('active:')) interruptedRuntimeTasks.add(item);
  }
  runtimeStatusByThread.clear();
  if (quotaAfterTurnTimer) clearTimeout(quotaAfterTurnTimer);
  quotaAfterTurnTimer = null;
}
// Check deadlines on the existing activity tick. No extra timers per request,
// and a missing response cannot permanently occupy a refresh slot.
function checkRequests(now) {
  if (initializeBy && now >= initializeBy) {
    disconnect('Codex 数据服务初始化超时，正在自动重连', false, 'BRIDGE_INIT_TIMEOUT');
    return;
  }
  for (const [id, query] of pending) {
    if (now - query.sentAt < requestTimeout(query.kind)) continue;
    pending.delete(id);
    const { kind } = query;
    const label = kind === 'quota' ? '额度查询' : '会话列表';
    if (++consecutiveTimeouts[kind] > 1) {
      disconnect('Codex ' + label + '持续超时，正在自动重连', false, timeoutCode(kind));
      return;
    }
    if (kind === 'threads') {
      threadsInFlight = false;
      threadsError = true;
      sourceFailed('appServer', 'thread/list timeout');
      readThreads();
    } else {
      quotaRefreshQueued = quotaInFlight = false;
      readRateLimits();
      if (query.quotaRevision !== quotaEventRevision) continue;
    }
    persist(bridgeError(kind, 'Codex ' + label + '超时，正在重试', timeoutCode(kind)));
  }
}
function disconnect(reason, immediate = false, code) {
  if (shuttingDown) return;
  // Only release the private child created by this bridge. Detach first:
  // buffered output, pipe errors and exit can all arrive after a replacement.
  const child = appServer;
  appServer = null;
  resetAppServerConnection();
  if (child) {
    try { child.stdin.end(); } catch {}
    try { if (child.exitCode == null && child.signalCode == null) child.kill(); } catch {}
  }
  sourceFailed('appServer', reason);
  projection.invalidate();
  emitPetState();
  if (immediate) {
    if (appServerRestartTimer) clearTimeout(appServerRestartTimer);
    appServerRestartTimer = null;
    startAppServer();
  } else {
    persist(bridgeError('bridge', reason, code));
    scheduleAppServerRestart();
  }
}
function scheduleAppServerRestart() {
  if (shuttingDown || appServerRestartTimer) return;
  const delay = Math.min(30_000, 1000 * (2 ** Math.min(appServerRestartAttempts, 5)));
  appServerRestartAttempts++;
  appServerRestartTimer = setTimeout(() => {
    appServerRestartTimer = null;
    if (!shuttingDown) startAppServer();
  }, delay);
}
function startAppServer() {
  if (shuttingDown || appServer) return;
  resetAppServerConnection();
  resolvedCodexExecutable = findCodexExecutable();
  try {
    appServer = spawn(resolvedCodexExecutable, ['app-server', '--stdio'], {
      stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
    });
  } catch (error) {
    disconnect(error.message, false, 'BRIDGE_START_FAILED');
    return;
  }
  const child = appServer;
  let buffer = '';
  initializeBy = Date.now() + INITIALIZE_TIMEOUT_MS;
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    if (shuttingDown || child !== appServer) return;
    buffer += chunk;
    let newline;
    while (child === appServer && (newline = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line) continue;
      try { handleMessage(JSON.parse(line)); } catch {}
    }
  });
  child.stderr.setEncoding('utf8');
  // Drain diagnostics without copying account or conversation details into the UI.
  child.stderr.on('data', () => {});
  const failed = error => { if (child === appServer) disconnect(error.message, false, initialized ? 'BRIDGE_DISCONNECTED' : 'BRIDGE_START_FAILED'); };
  for (const stream of [child, child.stdin, child.stdout, child.stderr]) stream.on('error', failed);
  child.on('exit', (code) => {
    if (child === appServer) disconnect('Codex 数据服务已退出，燕小北正在自动重连 (' + (code ?? 'unknown') + ')');
  });
  send({
    id: 1, method: 'initialize',
    params: {
      clientInfo: { name: 'bjut-yanxiaobei-codex-pet', title: 'BJUT YanXiaoBei Codex Pet', version: BRIDGE_VERSION },
      capabilities: { experimentalApi: true, requestAttestation: false, optOutNotificationMethods: [] },
    },
  });
}

function handleCommand(command) {
  if (command === 'shutdown') { shutdown(); return; }
  if (shuttingDown) return;
  const now = Date.now();
  if (command === 'reconnect') {
    if (now >= lastReconnectAt && now - lastReconnectAt < 2000) return;
    lastReconnectAt = now;
    disconnect('正在重新连接 Codex 数据服务', true);
    return;
  }
  if (command === 'refresh') {
    if (now >= lastManualRefreshAt && now - lastManualRefreshAt < 1000) return;
    lastManualRefreshAt = now;
    readRateLimits(true);
    readThreads();
    pollDesktopActivity();
  }
  if (command === 'clear-ready') {
    for (const [threadId, item] of activity) {
      if (item.state === 'ready' || item.state === 'failed') activity.delete(threadId);
    }
    projection.invalidate();
    emitPetState();
  }
}

function pollDelay(now) {
  for (const item of activity.values()) {
    if (!item.terminal) { idleSince = now; return ACTIVE_POLL_MS; }
  }
  const idleDelay = now - idleSince >= LONG_IDLE_AFTER_MS ? LONG_IDLE_POLL_MS : IDLE_POLL_MS;
  return Math.min(idleDelay, Math.max(ACTIVE_POLL_MS, lastHeartbeatAt + 5000 - now));
}
function pollTick() {
  const now = Date.now();
  if (lastPollAt && (now < lastPollAt || now - lastPollAt > WAKE_GAP_MS)) {
    // Sleep or a backwards clock jump can leave stale requests, log discovery
    // timers and quota timestamps. Read local activity again immediately.
    idleSince = now;
    lastRecentSessionSweepAt = lastLogDiscoveryAt = logDirectoriesExpireAt = 0;
    sessionReader.scannedAt = sessionReader.recentCacheAt = 0;
    projection.invalidate();
    readSessionIndexTitles();
    // The periodic quota or thread timer may already have fired on resume.
    const stale = [...pending.values()].some(q => now - q.sentAt >= requestTimeout(q.kind) || q.sentAt > now);
    if (!initialized || stale) disconnect('唤醒后重新连接 Codex 数据服务', true);
    else { readRateLimits(); readThreads(); }
  } else checkRequests(now);
  lastPollAt = now;
  pollDesktopActivity();
}

let quotaTimer, threadTimer;
function scheduleActivityPoll() {
  if (shuttingDown) return;
  activityTimer = setTimeout(() => {
    activityTimer = null;
    pollTick();
    scheduleActivityPoll();
  }, pollDelay(Date.now()));
}
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(quotaTimer);
  if (quotaAfterTurnTimer) clearTimeout(quotaAfterTurnTimer);
  if (activityTimer) clearTimeout(activityTimer);
  if (appServerRestartTimer) clearTimeout(appServerRestartTimer);
  clearInterval(threadTimer);
  try { if (appServer && appServer.stdin) appServer.stdin.end(); } catch {}
  setTimeout(() => {
    try { if (appServer) appServer.kill(); } catch {}
    process.exit(0);
  }, 150);
}

function start() {
  const readCommand = commandReader(handleCommand);
  if (process.parentPort) process.parentPort.on('message', event => handleCommand(event.data));
  else {
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', readCommand);
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  if (!process.parentPort) process.stdin.on('end', shutdown);
  process.on('exit', () => { try { if (appServer) appServer.kill(); } catch {} });

  restoreRemovals();
  readSessionIndexTitles();
  lastPollAt = Date.now();
  pollDesktopActivity();
  startAppServer();
  quotaTimer = setInterval(() => {
    let active = false;
    for (const item of activity.values()) {
      if (item.state === 'active' || item.state === 'waiting') { active = true; break; }
    }
    if (Date.now() - lastQuotaRequestAt >= (active ? 20_000 : 60_000)) readRateLimits();
  }, 5000);

  scheduleActivityPoll();
  threadTimer = setInterval(() => {
    readSessionIndexTitles();
    readThreads();
    emitPetState();
  }, 20_000);
}

if (typeof module !== 'undefined') {
  module.exports = { start };
  if (require.main === module || process.parentPort) start();
}
