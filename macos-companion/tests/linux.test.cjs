'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const host=require('../lib/linux.cjs');
const {dataDirectory}=require('../runtime/platform-paths.js');

test('Linux follows the external desktop or CLI, excluding the full app-server tree',()=>{
  const listing=' 10 1 yanxiaobei\n 11 10 utility\n 12 11 node\n 13 12 codex\n';
  assert.equal(host.isRunning(listing,10),false);
  for(const name of ['Codex','codex','ChatGPT','chatgpt','codex-desktop','Custom App'])
    assert.equal(host.isRunning(listing+' 20 1 '+name,10,'/opt/Custom App'),true);
  assert.equal(host.isRunning(listing+' 20 1 mycodex\n 21 1 codex-helper',10),false);
  assert.equal(host.isRunning(' 12 13 node\n 13 12 codex\n',10),false);
});
test('Linux uses an absolute XDG config with HOME fallback, and literal desktop paths',()=>{
  const home=path.resolve('example');
  assert.equal(dataDirectory('linux',{XDG_CONFIG_HOME:'relative'},home),path.join(home,'.config','BJUT-YanXiaoBei'));
  assert.equal(dataDirectory('linux',{XDG_CONFIG_HOME:home},home),path.join(home,'BJUT-YanXiaoBei'));
  assert.equal(host.cli({codexExecutable:process.execPath}),process.execPath);
  assert.equal(host.desktop({codexApp:process.execPath}),process.execPath);
  assert.match(host.loginText('/home/test user/100%/yanxiaobei'),/Exec="\/home\/test user\/100%%\/yanxiaobei" --follow-login/);
  assert.throws(()=>host.loginText('/tmp/path\nHidden=true'));
});
