'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { createTaskProjection } = require('../shared/bridge/projection.cjs');
const { commandReader, bridgeError } = require('../shared/bridge/protocol.cjs');
const { createLogReader, latestLog } = require('../shared/bridge/desktop-log.cjs');

test('projection reuses unchanged rows but publishes waiting, title, tie order, terminal and visibility changes', () => {
  const view = createTaskProjection();
  const events = new Map(['b','a'].map(id => [id, { state: 'active', lastEventAt: 5100 }]));
  const titles = new Map();
  const prior = new Map();
  let completed = 0;
  let visible = true;
  const collect = now => view.collect(events, { isRoot: () => visible }, titles, now, prior, () => completed++);
  const first = collect(5100);
  assert.deepEqual(first.tasks.map(t => t.id), ['b','a']);
  view.emitted();
  assert.equal(collect(5200), first);
  assert.equal(view.shouldEmit(), false);
  events.get('a').state = 'waiting';
  assert.equal(collect(6299), first);
  assert.equal(collect(6300).tasks[0].label, '需要确认');
  assert.equal(view.shouldEmit(), true);
  titles.set('a', { title: '新标题' });
  assert.equal(collect(6400).tasks[0].title, '新标题');
  events.get('a').state = 'active';
  const b = events.get('b');
  events.delete('b');
  events.set('b', b);
  assert.deepEqual(collect(6600).tasks.map(t => t.id), ['a','b']);
  events.get('a').state = 'ready';
  assert.equal(collect(6700).counts.ready, 1);
  collect(6800);
  assert.equal(completed, 1);
  visible = false;
  assert.equal(collect(6900).tasks.length, 0);
  assert.equal(prior.size, 0);
  visible = true;
  assert.equal(collect(7000).tasks.length, 2);
  assert.equal(completed, 1);
  view.emitted();
  view.invalidate();
  assert.equal(view.shouldEmit(), true);
});

test('desktop log reader tolerates short reads, split UTF-8, rotation and truncation', () => {
  let data = Buffer.from('开始\r\n完成\n半');
  let inode = 1;
  let offset = 0;
  const lines = [];
  const reader = createLogReader({
    statSync() { return { size: data.length, ino: inode }; },
    openSync() { return 7; }, closeSync() {},
    readSync(fd, buffer, start, length, at) {
      assert.equal(offset, at);
      assert.ok(length <= 32);
      const n = data.copy(buffer, start, at, at + Math.min(length, 2));
      offset += n;
      return n;
    },
  }, 32, line => lines.push(line));
  function drain() { for (let i=0; i<100 && offset < data.length; i++) reader.read('main.log'); assert.equal(offset, data.length); }
  drain();
  data = Buffer.from('新任务\n'.repeat(2));
  inode++;
  offset = 0;
  drain();
  data = Buffer.from('x\n');
  offset = 0;
  drain();
  data = Buffer.from('x\n' + 'y\n'.repeat(30));
  drain();
  assert.deepEqual(lines, ['开始','完成','新任务','新任务','x', ...Array(30).fill('y')]);
});

test('a rotated log does not hide a preferred log, unrelated logs skip stat', () => {
  const hits = [];
  const log = latestLog({
    readdirSync() { return ['main.log','codex-desktop-a-t0-b.log','codex-desktop-a-t1-c.log']; },
    statSync(file) {
      hits.push(path.basename(file));
      if (path.basename(file) === 'main.log') throw Error('moved');
      return { mtimeMs: 42 };
    },
  }, ['logs']);
  assert.deepEqual(hits, ['main.log','codex-desktop-a-t0-b.log']);
  assert.equal(path.basename(log), 'codex-desktop-a-t0-b.log');
});

test('commands tolerate split pipes and recover after an oversized fragment', () => {
  const commands = [];
  const accept = commandReader(line => commands.push(line));
  accept('ref');
  accept('resh\r\nclear-rea');
  accept('dy\n' + 'x'.repeat(100));
  accept('shutdown\nreconnect\n');
  assert.deepEqual(commands, ['refresh','clear-ready','reconnect']);
  for (const [scope, code] of Object.entries({ quota:'QUOTA_FAILED', threads:'THREAD_LIST_FAILED',
    activity:'ACTIVITY_FAILED', bridge:'BRIDGE_DISCONNECTED' })) {
    assert.deepEqual(bridgeError(scope, 'message'), { type:'error', scope, code, message:'message', retryable:true });
  }
});
