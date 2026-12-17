import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { createLiveReadings } from './live-readings.mjs';
import { pathToFileURL } from 'node:url';

const id = '4261c931-9309-4d14-abd5-72f0861c74e2';
const device = 'test-device-token-for-loopback-only';
const agent = 'test-agent-token-for-loopback-only';
const t0 = 1770000000000;
const rpm = {command:'010C',hex:'410C0EDA',at:t0};
const profile = {command:'2117',hex:'61177A64640000',at:t0};
const payload = (rows, options={})=>({id,startedAt:t0,seq:1,rows,...options});
test('retains one timed value per group and separates proprietary raw',()=>{
  let time=t0;
  const live=createLiveReadings({allowProfile:c=>c==='2117',now:()=>time});
  assert.equal(live.ingest(payload([rpm,profile])).status,200);
  assert.equal(live.snapshot().count,2);
  assert.equal(live.snapshot().readings[1].format,'unverified_mitsubishi_raw');
  time+=3000;
  assert.equal(live.ingest(payload([{...rpm,hex:'410C0EDB',at:time}],{seq:2})).status,200);
  assert.deepEqual(live.snapshot().readings.map(r=>[r.hex,r.age_seconds]),[['410C0EDB',0],['61177A64640000',3]]);
});
test('blocks replay, stop-before-delayed-post, expired readings and unsupported data',()=>{
  let time=t0;
  const live=createLiveReadings({allowProfile:()=>false,now:()=>time});
  for(const row of [profile,{...rpm,hex:'7F0112'},{...rpm,hex:'410D00'},
    {...rpm,hex:'RAW'},{...rpm,at:t0-16000},{...rpm,command:'0902',hex:'490201'}])
    assert.equal(live.ingest(payload([row])).status,400);
  assert.equal(live.ingest(payload([rpm])).status,200);
  assert.equal(live.ingest(payload([rpm])).status,409);
  time+=15001;
  assert.deepEqual(live.snapshot().readings,[]);
  assert.equal(live.ingest(payload([],{stop:true,seq:2})).status,200);
  assert.equal(live.ingest(payload([{...rpm,at:time}],{seq:3})).status,409);
  const id2='4261c931-9309-4d14-abd5-72f0861c74e3';
  assert.equal(live.ingest(payload([],{stop:true,id:id2,startedAt:time})).status,200);
  assert.equal(live.ingest(payload([{...rpm,at:time}],{id:id2,startedAt:time})).status,409);
});
test('91 simulated PID groups in one session, newest value per group, no individual Chat polls',()=>{
  let time=t0;
  const live=createLiveReadings({allowProfile:()=>true,now:()=>time});
  const rows=Array.from({length:94},(_,i)=>i+1).filter(i=>i%32).map(i=>{
    const pid=i.toString(16).padStart(2,'0').toUpperCase();return {command:'01'+pid,hex:'41'+pid+'00'};
  }).slice(0,91);
  for(let i=0;i<rows.length;i+=10){
    assert.equal(live.ingest(payload(rows.slice(i,i+10).map(r=>({...r,at:time})),{seq:i+1})).status,200);
    time+=8000;
  }
  assert.equal(live.snapshot().count,91);
  time+=180000;
  assert.equal(live.snapshot().status,'unavailable');
});
test('loopback device → existing HTTP bridge → authorized MCP; no commands queued', {timeout:15000}, async t=>{
  const socket=createServer().listen(0,'127.0.0.1');await once(socket,'listening');
  const {port}=socket.address();await new Promise(resolve=>socket.close(resolve));
  const limited='local-test-only-'.repeat(3);
  const child=spawn(process.execPath,['bridge/server.mjs'],{env:{...process.env,PORT:String(port),
    SMED_SITES_LIVE_TOKEN:limited,SMED_DEVICE_TOKEN:device,SMED_AGENT_TOKEN:agent,GITHUB_TOKEN:'',SMED_GITHUB_TOKEN:''}});
  t.after(()=>child.kill());
  const url='http://127.0.0.1:'+port;
  const req=(path,token,data)=>fetch(url+path,{method:'POST',headers:{'content-type':'application/json',
    ...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(data)});
  let ready=false;
  for(let i=0;i<40;i++){try{if((await fetch(url+'/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,50));}
  assert.ok(ready);
  const jsonrpc=(method,name)=>({jsonrpc:'2.0',id:1,method,...(name?{params:{name,arguments:{}}}:{})});
  const call=async name=>JSON.parse((await (await req('/mcp',agent,jsonrpc('tools/call',name))).json()).result.content[0].text);
  assert.equal((await req('/mcp',undefined,jsonrpc('tools/list'))).status,401);
  assert.equal((await req('/mcp',device,jsonrpc('tools/list'))).status,401);
  assert.equal((await req('/mcp',limited,jsonrpc('tools/call','smed_ecu_command'))).status,403);
  assert.equal((await req('/mcp',limited,jsonrpc('tools/call','smed_command_result'))).status,403);
  const listing=(await (await req('/mcp',agent,jsonrpc('tools/list'))).json()).result.tools;
  assert.ok(listing.find(x=>x.name==='smed_live_readings').annotations.readOnlyHint);
  const time=Date.now();
  const body=payload([{...rpm,at:time},{...profile,at:time}],{startedAt:time});
  assert.equal((await req('/device/live',agent,body)).status,401);
  assert.equal((await req('/device/live',device,body)).status,200);
  assert.equal((await call('smed_live_readings')).count,2);
  if (process.env.SMED_TEST_SITE_WORKER) {
    const worker=(await import(pathToFileURL(process.env.SMED_TEST_SITE_WORKER).href)).default;
    const original=globalThis.fetch;
    let outbound=0;
    t.mock.method(globalThis,'fetch',(target,init)=>{
      if(target!=='https://smed-obd-i2kp.onrender.com/mcp') return original(target,init);
      outbound++;
      return original(url+'/mcp',init);
    });
    const site=async (request,authorized=true)=>(await (await worker.fetch(new Request('http://local.test/mcp',{
      method:'POST',body:JSON.stringify(request),headers:authorized?{'oai-authenticated-user-id':'synthetic-owner'}:{},
    }),{SMED_SITES_LIVE_TOKEN:limited})).json());
    assert.ok((await site(jsonrpc('tools/list'))).result.tools.find(x=>x.name==='smed_live_readings').annotations.readOnlyHint);
    assert.equal((await site(jsonrpc('tools/call','smed_live_readings'),false)).result.isError,true);
    assert.equal(outbound,0);
    assert.equal(JSON.parse((await site(jsonrpc('tools/call','smed_live_readings'))).result.content[0].text).count,2);
    assert.equal(outbound,1);
    const simulated=JSON.parse((await site(jsonrpc('tools/call','smed_live_test'))).result.content[0].text);
    assert.equal(simulated.count,91);
    assert.equal(simulated.status,'simulated');
    assert.equal((await call('smed_live_readings')).count,2);
  }
  assert.equal((await call('smed_bridge_status')).pending,0);
  assert.equal((await req('/device/live',device,{...body,stop:true,rows:[],seq:2})).status,200);
  assert.equal((await call('smed_live_readings')).status,'unavailable');
});
