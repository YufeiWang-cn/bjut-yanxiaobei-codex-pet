'use strict';

// The server's primary slot may be weekly. Keep wire order in memory for
// partial notifications without exposing it in the UI cache or IPC messages.
const quotaSources = new WeakMap();
const quotaSlots = ['primary', 'secondary'];
function codexBucket(result) {
  const bucket = result?.rateLimitsByLimitId?.codex ?? result?.rateLimits;
  return bucket && (!bucket.limitId || bucket.limitId === 'codex') ? bucket : null;
}
function quotaSlot(window, fallback) {
  if (window.windowDurationMins == null) return fallback; // Legacy clients.
  switch (Number(window.windowDurationMins)) {
    case 300: return 'primary';
    case 10080: return 'secondary';
    default: return null;
  }
}
function quotaWindows(bucket, previous) {
  const old = quotaSources.get(previous) || previous || {};
  const sources = {};
  const windows = { primary: null, secondary: null };
  let windowCount = 0;
  // Match by duration before merging, so a reordered window cannot inherit
  // the other window's percentage or reset time.
  for (const key of quotaSlots) {
    const next = bucket[key];
    // Count before discarding unknown or duplicate periods. A missing 5H
    // display slot alone does not establish a weekly-only subscription.
    if ((next === undefined ? old[key] : next) != null) windowCount++;
    if (next === undefined) { sources[key] = old[key] || null; continue; }
    if (!next || typeof next !== 'object') { sources[key] = null; continue; }
    const target = quotaSlot(next, null);
    const base = next.windowDurationMins == null ? old[key] : target && previous?.[target];
    sources[key] = { ...base, ...next };
    if (next.windowDurationMins == null && base?.windowDurationMins != null) {
      sources[key].windowDurationMins = base.windowDurationMins;
    }
  }
  // An explicit duration wins over a positional guess. On a partial update
  // prefer the changed slot if both slots now point at the same duration.
  const owners = {};
  for (const key of quotaSlots) {
    const window = sources[key];
    if (!window) continue;
    const target = quotaSlot(window, key);
    if (!target) continue;
    const owner = owners[target];
    if (owner) {
      const preferNew = (window.windowDurationMins != null) !== (sources[owner].windowDurationMins != null)
        ? window.windowDurationMins != null : bucket[owner] === undefined && bucket[key] !== undefined;
      if (!preferNew) { sources[key] = null; continue; }
      sources[owner] = null;
    }
    owners[target] = key;
    windows[target] = {
      ...window,
      usedPercent: Number.isFinite(window.usedPercent) ? window.usedPercent : null,
      resetsAt: Number.isSafeInteger(window.resetsAt) && window.resetsAt > 0 && window.resetsAt <= 253402300799
        ? window.resetsAt : null,
    };
  }
  return { sources, windows, windowCount };
}
// Match Codex's public subscription labels without changing the plan ID used for resets.
function proPlanLabel(planType) {
  switch (String(planType || '').trim().toLowerCase()) {
    case 'prolite': return 'Pro 100';
    case 'pro': return 'Pro 200';
    case 'promax': return 'Pro 500';
    default: return null;
  }
}
function normalizeQuota(result, previous = null, isUpdate = false) {
  const bucket = codexBucket(result) || {};
  if (bucket.planType && previous?.planType && bucket.planType !== previous.planType) previous = null;
  // Partial pushes may omit the plan. Keep the ID and label in sync until a real switch.
  const planType = bucket.planType || previous?.planType || null;
  const planLabel = proPlanLabel(planType);
  const { sources, windows, windowCount } = quotaWindows(bucket, previous);
  const week = windows.secondary;
  // Only a complete read can establish this mode. Partial events can retain
  // it while the same plan still has exactly one valid, explicit week.
  const proWeeklyOnly = planLabel !== null && (!isUpdate || previous?.proWeeklyOnly === true)
    && windowCount === 1 && [10080, '10080'].includes(week?.windowDurationMins)
    && Number.isFinite(week.usedPercent) && week.usedPercent >= 0 && week.usedPercent <= 100;
  const resetSummary = result.rateLimitResetCredits || null;
  const credits = Array.isArray(resetSummary && resetSummary.credits) ? resetSummary.credits : [];
  const availableCredits = credits.filter((credit) => credit.status === 'available');
  const expirations = availableCredits.map((credit) => credit.expiresAt).filter(Number.isFinite);
  const snapshot = {
    type: 'snapshot',
    windowLayout: '5h-7d',
    fetchedAt: Math.floor(Date.now() / 1000),
    fetchedAtMs: Date.now(),
    planType,
    planLabel,
    proWeeklyOnly,
    ...windows,
    resetCredits: resetSummary ? {
      availableCount: resetSummary && Number.isFinite(resetSummary.availableCount)
        ? resetSummary.availableCount : availableCredits.length,
      expiresAt: expirations.length ? Math.min(...expirations) : null,
      titles: availableCredits.map((credit) => credit.title).filter(Boolean),
    } : result.rateLimitResetCredits === undefined ? previous?.resetCredits || null : null,
  };
  quotaSources.set(snapshot, sources);
  return snapshot;
}
function normalizeQuotaUpdate(params, previous) {
  return codexBucket(params) ? normalizeQuota(params, previous, true) : null;
}

module.exports = { codexBucket, normalizeQuota, normalizeQuotaUpdate };
