'use strict';

const failures = {
  threads: 'THREAD_LIST_FAILED', quota: 'QUOTA_FAILED',
  activity: 'ACTIVITY_FAILED', bridge: 'BRIDGE_DISCONNECTED',
};

function timeoutCode(scope) {
  return scope === 'threads' ? 'THREAD_LIST_TIMEOUT' : 'QUOTA_TIMEOUT';
}

function bridgeError(scope, message, code = failures[scope]) {
  // All current errors are covered by polling, a manual retry or reconnection.
  return { type: 'error', scope, message, code, retryable: true };
}

function commandReader(handle) {
  let carry = '';
  let discard = false;
  return chunk => {
    const commands = (carry + chunk).split('\n');
    carry = commands.pop();
    for (const command of commands) {
      if (!discard && command.length <= 64) handle(command.trim().toLowerCase());
      discard = false;
    }
    if (discard || carry.length > 64) { carry = ''; discard = true; }
  };
}

module.exports = { timeoutCode, bridgeError, commandReader };
