import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync('index.html','utf8');
const script=html.slice(html.indexOf('let chatLive = null;'),html.indexOf('async function watchTick(){'));
test('Bluefy requires explicit sharing, sends only valid new rows, stops on background',async()=>{
  const calls=[], elements={}, events={};
  const el=id=>elements[id]??=(id==='session'?{value:'test-device-token-for-loopback-only'}:{});
  const context=vm.createContext({
    $:el, crypto:{randomUUID:()=> '4261c931-9309-4d14-abd5-72f0861c74e2'},
    AbortSignal, fetch:async (url,options)=>{calls.push({url,...options});return {ok:true,status:200};},
    watchEnabled:true,watchAllMode:true,canReady:true,connected:()=>true,
    watchAllMaskCommands:['0100'],watchPayload:(cmd,raw)=>raw==='NO DATA'?null:raw,
    document:{hidden:false,addEventListener:(id,fn)=>events[id]=fn},
    window:{addEventListener:(id,fn)=>events[id]=fn},setInterval:()=>{},
  });
  vm.runInContext(script,context);
  const run=s=>vm.runInContext(s,context);
  run("chatLiveCapture('010C',[0x41,0x0C,0x0E,0xDA],Date.now())");
  await run('chatLiveFlush()');
  assert.equal(calls.length,0);
  el('watchChatShare').onclick();
  run("chatLiveCapture('0100',[0x41,0,0xff],Date.now());chatLiveCapture('0105','NO DATA',Date.now());chatLiveCapture('010C',[0x41,0x0C,0x0E,0xDA],Date.now());chatLiveCapture('2117',[0x61,0x17,0x7A],Date.now())");
  await run('chatLiveFlush()');
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,'/device/live');
  assert.deepEqual(JSON.parse(calls[0].body).rows.map(r=>[r.command,r.hex]),[['010C','410C0EDA'],['2117','61177A']]);
  assert.match(el('watchChatStatus').textContent,/Viser ikke at Chat har lest/);
  context.document.hidden=true;
  events.visibilitychange();
  assert.equal(JSON.parse(calls[1].body).stop,true);
  assert.equal(calls[1].keepalive,true);
  await run('chatLiveFlush()');
  assert.equal(calls.length,2);
});
test('inline JS parses and actual Full LIVE path calls capture, not extra ECU commands',()=>{
  const [,code]=html.match(/<script>([\s\S]*)<\/script>/);
  new vm.Script(code);
  assert.match(code,/watchAllRecord\(command,raw,decoded,at\);chatLiveCapture\(command,raw,at\)/);
  assert.doesNotMatch(script,/\brun\(|\/device\/next|\/device\/result/);
});
