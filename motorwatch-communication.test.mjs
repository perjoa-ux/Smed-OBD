import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
const js=html.split('<script>')[1].split('</script>')[0];
const extract=(a,b)=>js.slice(js.indexOf(a),js.indexOf(b,js.indexOf(a)+a.length));

function setup(){
 const profile=JSON.parse(js.match(/const profile = (\[.*?\]);\n/)[1]);
 const sent=[], events=[];
 let now=0;
 class Clock extends Date {static now(){return now;} constructor(...args){super(...(args.length?args:[now]));}}
 const c=vm.createContext({Date:Clock,performance:{now:()=>now},profile,sent,events});
 vm.runInContext(`const blocks=new Map(profile.map(b=>['21'+b.lid,b.parameters]));
 const safeReadCommands=new Set([...blocks.keys(),'010C','0105','03']);
 const catalogEntries=[];
 const storedCodes=(raw,svc)=>new RegExp('^'+svc+' 00').test(raw)?[]:null;
 let manualDisconnect=false,connecting=false,resuming=false,bridgeStarting=false,scanRunning=false,mutOilBusy=false,p252fRunning=false,pending=null,canReady=true,connectedState=true;
 const document={hidden:false};const connected=()=>connectedState;
 const el={disabled:false,textContent:''};const $=()=>el;
 const watchRender=()=>{};const watchSave=()=>{};const watchAnalyze=()=>{};const err=e=>String(e);
 const resumeKdiag=()=>{events.push('resume')};const log=(level,line)=>events.push([level,line]);
 let reply='41 0C 0F A0',hold=null;
 const run=async c=>{sent.push(c);const raw=hold?await hold:reply;watchLinkObserve(c,raw);return raw};`
 +extract('function normalizeElmPayload','function decodeBlock')
 +extract('const WATCH_KEY=','function watchAlert')
 +extract('async function watchTick()','watchRestore();watchRender();'),c);
 const run=code=>vm.runInContext(code,c);
 const tick=async at=>{now=at;await run('watchTick()')};
 return {run,tick,sent,events,setTime:t=>{now=t}};
}
test('response validation refuses ELM chatter, unrelated pid, truncated reply and accepts ECU negative response',()=>{
 const {run}=setup();
 for(const raw of ['NO DATA','OK','SEARCHING...','STOPPED','41 0C 11','41 05 0A','ELM327 v1.5','7F 21 12'])assert.equal(run('watchLinkResponse("010C",'+JSON.stringify(raw)+')'),false,raw);
 for(const raw of ['41 0C 0F A0 >','7F 01 12','7F0112'])assert.equal(run('watchLinkResponse("010C",'+JSON.stringify(raw)+')'),true,raw);
 assert.equal(run('watchLinkResponse("2110","61 10 00 01")'),true);
 assert.equal(run('watchLinkResponse("0100","41 00 00")'),false);
 assert.equal(run('watchLinkResponse("ATE0","OK")'),false);
});
test('healthy ordinary responses do not trigger ping; slower base interval gets ping after 1500 ms without starving next read',async()=>{
 const {run,tick,sent}=setup();
 await tick(0);assert.deepEqual(sent,['010C']);
 await tick(1499);assert.equal(sent.length,1);
 await tick(1500);assert.deepEqual(sent,['010C','010C']);
 assert.equal(run('watchLinkFaults'),0);
 await tick(2500);assert.equal(sent[2],'0105');
 assert.equal(run('watchNextAt'),5000);
});
test('full live ping preserves support-mask discovery cursor and is not counted as a discovered sensor',async()=>{
 const {run,tick,sent}=setup();
 run('watchAllMode=true;watchAllReset();reply="41 00 08 00 00 01"');
 await tick(0);
 assert.equal(run('watchAllMaskNext'),1);
 run('watchNextAt=9999;reply="41 0C 0F A0"');
 await tick(1500);
 assert.deepEqual(sent,['0100','010C']);
 assert.equal(run('watchAllMaskNext'),1);
 assert.equal(run('watchAllResults.size'),0);
 assert.equal(run('watchHistory.at(-1).keepAlive'),true);
});
test('no signal at 3000 ms is logged once, and recovery is confirmed only on a matching response',async()=>{
 const {run,tick,sent}=setup();
 await tick(0);
 run('reply="NO DATA"');
 await tick(1500);
 assert.equal(run('watchLinkLast'),0);
 await tick(2499);assert.equal(run('watchLinkFaults'),0);
 await tick(3000);assert.equal(run('watchLinkFaults'),1);
 assert.equal(run('watchLinkWarned'),true);
 assert.equal(sent.at(-1),'010C');
 await tick(3250);assert.equal(run('watchLinkFaults'),1);
 run('reply="41 0C 0F A0"');
 await tick(4500);
 assert.equal(run('watchLinkWarned'),false);
 assert.equal(run('watchLinkLast'),4500);
 assert.equal(run('watchLinkEvents.some(x=>x.kind==="ECU-response-restored")'),true);
 assert.ok(run('watchLinkMaxGap')>=4500);
});
test('pending command never receives competing ping; gap still detected while command is pending',async()=>{
 const {run,tick,sent}=setup();
 await tick(0);
 run('pending={command:"2110"}');
 await tick(1500);await tick(3000);
 assert.equal(sent.length,1);assert.equal(run('watchLinkFaults'),1);
 run('pending=null;reply="41 0C 0F A0"');
 await tick(3250);
 assert.equal(sent.length,2);assert.equal(sent[1],'010C');
 assert.equal(run('watchLinkWarned'),false);
});
test('even slow HTTP poll allows local reads; bridge ECU lock blocks local commands',async()=>{
 const {run,tick,sent}=setup();
 run('bridgePollBusy=true;bridgeCommandBusy=false;bridgeStarting=true');
 await tick(0);assert.equal(sent.length,1);
 run('bridgeCommandBusy=true');
 await tick(1500);assert.equal(sent.length,1);
 run('bridgeCommandBusy=false');
 await tick(1750);assert.equal(sent.length,2);
});
test('paused, manual disconnect, background and service states cannot send a keepalive',async()=>{
 for(const flag of ['watchEnabled=false','document.hidden=true','manualDisconnect=true','scanRunning=true','mutOilBusy=true','p252fRunning=true']){
   const {run,tick,sent}=setup();await tick(0);run(flag);await tick(6000);
   assert.equal(sent.length,1,flag);assert.equal(run('watchLinkSince'),null,flag);
 }
});
test('disconnected/CAN-not-ready state requests throttled recovery, not direct ECU command',async()=>{
 const {run,tick,sent,events}=setup();
 run('canReady=false');
 await tick(0);await tick(250);await tick(2999);await tick(3000);
 assert.equal(sent.length,0);assert.equal(events.filter(x=>x==='resume').length,2);
});
test('actual send timeout invalidates only its own BLE stream before allowing another command; late write error cannot clear newer pending',async()=>{
 const calls=[];let timer,writeReject;
 const c=vm.createContext({TextEncoder,calls,setTimeout:(fn,ms)=>{timer=fn;calls.push(['timeout',ms]);return 1},clearTimeout:()=>{},writePromise:new Promise((_,rej)=>writeReject=rej)});
 vm.runInContext(`let pending=null,buffer='',canReady=true,scanRunning=false,scanCommand=null,liveTransportFault=false;
 const tx0={writeValueWithoutResponse:()=>writePromise};let tx=tx0;
 let rx={removeEventListener:()=>calls.push('removed')};
 let dev={gatt:{disconnect:()=>calls.push('disconnect')}};
 const connected=()=>!!tx; const $=()=>({textContent:''});const receive=()=>{};
 const recordTrace=()=>{};const WATCH_LINK_LIMIT=3000,watchLinkSince=null;
 const watchLinkEvent=kind=>calls.push(kind);const log=()=>{};const err=e=>String(e);`
 +extract('async function send(cmd','const sleep='),c);
 const promise=vm.runInContext('send("010C",{live:true})',c);
 const failed=assert.rejects(promise,/3000 ms/);
 assert.deepEqual(calls[0],['timeout',3000]);
 timer();await failed;
 assert.ok(calls.includes('disconnect'));assert.equal(vm.runInContext('canReady',c),false);
 assert.equal(vm.runInContext('pending',c),null);assert.equal(vm.runInContext('liveTransportFault',c),true);
 vm.runInContext('pending={command:"new"}',c);writeReject(Error('late BLE rejection'));await new Promise(r=>setImmediate(r));
 assert.equal(vm.runInContext('pending.command',c),'new');
});
test('real bridge poll releases ECU lock before result upload and awaits busy transport',()=>{
 const poll=extract('async function poll(epoch)','async function startBridge()');
 assert.ok(poll.includes('while((watchBusy||pending'));
 assert.ok(poll.includes('finally{bridgeCommandBusy=false}await api'));
 assert.ok(poll.includes('epoch!==bridgeEpoch'));
 assert.ok(poll.includes("run(command,{live:watchEnabled})"));
});

test('unplanned disconnect continues gap clock until real ECU response returns',async()=>{
 const {run,tick,sent}=setup();await tick(0);
 run('connectedState=false;canReady=false');
 await tick(3000);assert.equal(run('watchLinkFaults'),1);
 assert.equal(run('watchLinkLast'),0);assert.equal(sent.length,1);
 run('connectedState=true;canReady=true;reply="41 0C 0F A0"');
 await tick(4000);assert.equal(run('watchLinkLast'),4000);
 assert.equal(run('watchLinkWarned'),false);
});
