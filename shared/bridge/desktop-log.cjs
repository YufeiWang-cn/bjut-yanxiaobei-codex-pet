'use strict';

const path = require('path');
const { StringDecoder } = require('string_decoder');

function latestLog(io, directories) {
  let preferred = null;
  let fallback = null;
  for (const directory of directories) {
    let entries;
    try { entries = io.readdirSync(directory); } catch { continue; }
    for (const name of entries) {
      if (!/^(?:codex-desktop-.*|main)\.log$/i.test(name)) continue;
      const primary = /^(?:codex-desktop-.*-t0-.*|main)\.log$/i.test(name);
      if (preferred && !primary) continue;
      const filePath = path.join(directory, name);
      try {
        const mtime = io.statSync(filePath).mtimeMs;
        if (primary && (!preferred || preferred.mtime < mtime)) preferred = { filePath, mtime };
        if (!primary && (!fallback || fallback.mtime < mtime)) fallback = { filePath, mtime };
      } catch {} // A rotated file must not hide the rest of the directory.
    }
  }
  return preferred?.filePath || fallback?.filePath || null;
}

// Bound each poll and advance by bytes actually read. Keep UTF-8 fragments
// and incomplete lines between reads, never between files or truncations.
function createLogReader(io, limit, consume) {
  let offset = 0;
  let decoder;
  let carry;
  let discard;
  let inode;
  function read(file, reset = false) {
    const stat = io.statSync(file);
    if (reset || !decoder || stat.size < offset || inode !== stat.ino) {
      inode = stat.ino;
      offset = Math.max(0, stat.size - limit);
      decoder = new StringDecoder('utf8');
      carry = '';
      discard = offset > 0;
    }
    const length = Math.min(limit, stat.size - offset);
    if (!length) return;
    const buffer = Buffer.allocUnsafe(length);
    const fd = io.openSync(file, 'r');
    let bytes;
    try { bytes = io.readSync(fd, buffer, 0, length, offset); } finally { io.closeSync(fd); }
    offset += bytes;
    const lines = (carry + decoder.write(buffer.subarray(0, bytes))).split(/\r?\n/);
    carry = lines.pop();
    for (const line of lines) {
      if (!discard) consume(line);
      discard = false;
    }
    if (discard || carry.length > limit) { discard = true; carry = ''; }
  }
  return { read };
}

module.exports = { latestLog, createLogReader };
