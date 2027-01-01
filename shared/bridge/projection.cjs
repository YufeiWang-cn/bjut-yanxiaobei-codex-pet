'use strict';

const priorities = { waiting: 0, failed: 1, ready: 2, active: 3 };
const labels = { waiting: '需要确认', failed: '出错', ready: '已完成', active: '执行中' };

// Cache only visible data. A delayed approval, a title change or a source
// transition must still be observable even without a new ledger event.
function createTaskProjection() {
  let rows = new Map();
  let view = null;
  let revision = 0;
  let emitted = -1;
  function collect(activity, reader, metadata, now, previousStates, onFinished) {
    let index = 0;
    let changed = !view;
    for (const [id, item] of activity) {
      if (!reader.isRoot(id)) continue;
      const before = previousStates.get(id);
      if ((before === 'active' || before === 'waiting') && (item.state === 'ready' || item.state === 'failed')) onFinished();
      if (before !== item.state) previousStates.set(id, item.state);
      const state = item.state === 'waiting' && now - (item.waitingSince || item.lastEventAt) < 1200 ? 'active' : item.state;
      const updatedAt = Math.floor(item.lastEventAt / 1000);
      const title = metadata.get(id)?.title;
      const prior = rows.get(id);
      if (!prior || prior.title !== title || prior.state !== state || prior.updatedAt !== updatedAt || prior.index !== index) {
        rows.set(id, { id, title, state, updatedAt, index });
        changed = true;
      }
      index++;
    }
    if (rows.size !== index) {
      for (const id of rows.keys()) {
        if (activity.has(id) && reader.isRoot(id)) continue;
        rows.delete(id);
        previousStates.delete(id);
      }
      changed = true;
    }
    if (!changed) return view;
    revision++;
    const counts = { total: index, active: 0, running: 0, waiting: 0, ready: 0, failed: 0 };
    const tasks = Array.from(rows.values()).sort((a, b) =>
      (priorities[a.state] ?? 9) - (priorities[b.state] ?? 9) || b.updatedAt - a.updatedAt || a.index - b.index
    ).map(({ id, title, state, updatedAt }) => {
      if (state === 'active') counts.running++;
      else if (state === 'waiting') counts.waiting++;
      else if (state === 'ready') counts.ready++;
      else if (state === 'failed') counts.failed++;
      return {
        id, title: title ?? ('任务 ' + String(id).slice(-6)), state,
        label: labels[state] || '进行中', kind: 'codex', kindLabel: 'Codex', updatedAt,
      };
    });
    counts.active = counts.running + counts.waiting;
    const [petState, label] = counts.waiting ? ['waiting', '需要确认'] : counts.failed ? ['failed', '任务出错']
      : counts.ready ? ['review', '任务完成'] : counts.running ? ['running', '思考中'] : ['idle', '空闲中'];
    view = { petState, label, counts, tasks };
    return view;
  }
  return {
    collect,
    invalidate() { emitted = -1; },
    shouldEmit() { return emitted !== revision; },
    emitted() { emitted = revision; },
  };
}

module.exports = { createTaskProjection };
