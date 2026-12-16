import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
const js=html.split('<script>')[1].split('</script>')[0];
const extract=(a,b)=>js.slice(js.indexOf(a),js.indexOf(b,js.indexOf(a)+a.length));
function setup(){
 const context=vm.createContext({Date});
 const profile=JSON.parse(js.match(/const profile = (\[.*?\]);\n/)[1]);
 context.profile=profile;
 vm.runInContext("const blocks=new Map(profile.map(b=>['21'+b.lid,b.parameters]));const safeReadCommands=new Set([...blocks.keys(),'010C']);const catalogEntries=[];const storedCodes=()=>[];"+extract("function normalizeElmPayload","function decodeBlock")+extract("const WATCH_KEY=","function watchAlert"),context);
 const run=code=>{const result=vm.runInContext(code,context);return result===undefined?undefined:JSON.parse(JSON.stringify(result));};
 return {run,context};
}
test('one dedicated control, safe initial off, whole client parses',()=>{
 assert.doesNotThrow(()=>new vm.Script(js));
 assert.match(html,/id="watchAllToggle" class="primary" aria-pressed="false">Start LIVE – alle måleparametere/);
 assert.equal(setup().run('watchAllMode'),false);
 const handler=extract("$('watchAllToggle').onclick","$('watchExtraToggle').onclick");
 for(const action of ['watchAllMode=true','watchEnabled=true','watchAllReset()','await connect()','watchAllMode=false;watchEnabled=false'])assert.ok(handler.includes(action),action);
});
test('complete allowlisted manufacturer inventory; never authorizes write services',()=>{
 const {run}=setup();run('watchAllReset()');
 assert.equal(run('watchAllProfile.length'),75);
 assert.ok(run('watchAllProfile.every(c=>/^21[0-9A-F]{2}$/.test(c))'));
 for(const c of ['04','1092','30540700','ATZ','2100','0171','0902','0120'])assert.equal(run('watchAllAllows('+JSON.stringify(c)+')'),false,c);
 assert.equal(run("watchAllAllows('0100')"),true);
});
test('follows only advertised mask continuation and includes previously unknown standard read PIDs',()=>{
 const {run}=setup();run('watchAllReset()');
 assert.equal(run('watchAllChoose()'),'0100');
 run("watchAllRecord('0100','41 00 08 10 00 01',watchAllDecode('0100','41 00 08 10 00 01'),0)");
 assert.equal(run('watchAllChoose()'),'0120');
 assert.ok(run("watchAllAllows('0105')&&watchAllAllows('010C')"));
 assert.equal(run("watchAllAllows('010D')"),false);
 run("watchAllRecord('0120','41 20 20 00 00 00',watchAllDecode('0120','41 20 20 00 00 00'),1)");
 assert.equal(run("watchAllAllows('0123')"),true);
 assert.equal(run("watchAllAllows('0140')"),false);
 assert.equal(run('watchAllMaskState'),'støttemasker ferdig');
 assert.equal(run('watchAllQueue.length'),78);
});
test('failed mask is shown as incomplete and discovery stops without guessing',()=>{
 const {run}=setup();run("watchAllReset();watchAllRecord('0100','NO DATA',null,0)");
 assert.match(run('watchAllMaskState'),/ikke komplett/);
 assert.equal(run('watchAllMaskNext'),-1);
 assert.equal(run("watchAllAllows('010C')"),false);
 assert.ok(run('watchAllChoose()').startsWith('21'));
});
test('all inventory read once per sweep, then repeat responsive blocks, stop retrying unknown and explicitly rejected',()=>{
 const {run}=setup();run("watchAllReset();watchAllRecord('0100','NO DATA',null,0)");
 const first=run("Array.from({length:75},()=>{const c=watchAllChoose();const raw=c==='2101'?'61 01 01 02 03 04 05':c==='2102'?'7F 21 12':'NO DATA';watchAllRecord(c,raw,watchAllDecode(c,raw),0);return c})");
 assert.equal(new Set(first).size,75);
 assert.equal(run("watchAllSummarize().positive"),1);
 assert.equal(run("watchAllSummarize().rejected"),1);
 const second=run("Array.from({length:74},()=>{const c=watchAllChoose();const raw=c==='2101'?'61 01 01 02 03 04 05':'NO DATA';watchAllRecord(c,raw,watchAllDecode(c,raw),1);return c})");
 assert.ok(!second.includes('2102'));
 assert.deepEqual(run('Array.from({length:4},()=>watchAllChoose())'),['2101','2101','2101','2101']);
});
test('supported raw PID retained without invented numeric decode; known exact-byte data decoded',()=>{
 const {run}=setup();
 assert.deepEqual(run("watchAllDecode('0123','41 23 12 34')"),{value:46600,unit:'kPa'});
 assert.deepEqual(run("watchAllDecode('010C','41 0C 0E D8')"),{value:950,unit:'rpm'});
 assert.deepEqual(run("watchAllDecode('018B','41 8B 01 AB')"),{rawHex:'01 AB',unmapped:true});
 assert.equal(run("watchAllDecode('010C','41 0C 11')"),null);
 assert.equal(run("watchAllDecode('018B','NO DATA')"),null);
});
test('shared-byte Mitsubishi flags not faked as physical measurements',()=>{
 const {run}=setup();
 const raw=run("watchAllDecode('2159','61 59 02 05 AA')");
 assert.deepEqual(raw,{rawFlags:'02 05 AA'});
 const flags=run("watchAllDecode('214E','61 4E FF FF FF FF FF FF FF FF')");
 assert.equal(flags.unmapped,true);
});
test('reset on reconnect forgets previous PID mask, preserves read-only mode',()=>{
 const {run}=setup();run("watchAllMode=true;watchAllReset();watchAllRecord('0100','41 00 08 00 00 00',watchAllDecode('0100','41 00 08 00 00 00'),0);watchAllReset()");
 assert.equal(run("watchAllAllows('0105')"),false);
 assert.equal(run('watchAllChoose()'),'0100');
 assert.equal(run('watchAllMode'),true);
});
test('scheduler serializes through existing guards, support gate and separate full-live epoch',()=>{
 const code=extract('async function watchTick()','watchRestore();watchRender();');
 for(const guard of ['document.hidden','watchBusy','bridgePollBusy','scanRunning','mutOilBusy','p252fRunning','pending','!connected()','!canReady','watchAllAllows(command)','allEpoch===watchAllEpoch','watchSave()'])assert.ok(code.includes(guard),guard);
 assert.match(js,/WATCH_LINK_TICK=250/);
 assert.match(js,/setInterval\(\(\)=>void watchTick\(\),WATCH_LINK_TICK\)/);
 assert.match(code,/Date\.now\(\)\+\(watchAllMode\?700:2500\)/);
});

test('actual watchTick with mocked ELM: one button mode reads mask, respects background, then reads only one command at a time',async()=>{
 const {context,run}=setup();
 const sent=[];
 context.sent=sent;
 vm.runInContext("let bridgePollBusyMock=false; let manualDisconnect=false,connecting=false,resuming=false,bridgeStarting=false,scanRunning=false,mutOilBusy=false,p252fRunning=false,pending=null,canReady=true;const document={hidden:false};const connected=()=>true;const $=()=>({disabled:false});const watchRender=()=>{};const watchSave=()=>{};const watchAnalyze=()=>{};const err=e=>String(e);const log=()=>{};const run=async c=>{sent.push(c);const raw=c==='0100'?'41 00 08 00 00 00':'NO DATA';watchLinkObserve(c,raw);return raw};"+extract('async function watchTick()','watchRestore();watchRender();'),context);
 run("watchAllMode=true;watchEnabled=true;watchAllReset();document.hidden=true");
 await vm.runInContext("watchTick()",context);
 assert.equal(sent.length,0);
 run("document.hidden=false;watchNextAt=0");
 await vm.runInContext("watchTick()",context);
 assert.deepEqual(sent,['0100']);
 assert.equal(run("watchAllAllows('0105')"),true);
 assert.equal(run("watchAllAllows('0106')"),false);
 run("watchNextAt=0;watchLinkCooldown=0");
 await vm.runInContext("watchTick()",context);
 assert.equal(sent.length,2);
 assert.match(sent[1],/^21/);
 run("watchEnabled=false;watchNextAt=0");
 await vm.runInContext("watchTick()",context);
 assert.equal(sent.length,2);
});
