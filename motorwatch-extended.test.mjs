import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
const js=html.split('<script>')[1].split('</script>')[0];
const extract=(a,b)=>js.slice(js.indexOf(a),js.indexOf(b,js.indexOf(a)+a.length));
const setup=()=>{
  const context=vm.createContext({});
  vm.runInContext(extract('function normalizeElmPayload','function decodeBlock')+extract("const WATCH_KEY=","function watchDecode(command"),context);
  return code=>JSON.parse(JSON.stringify(vm.runInContext(code,context)));
};
test('whole client parses; extended panel and default off are present',()=>{
  assert.doesNotThrow(()=>new vm.Script(js));
  assert.match(html,/id="watchExtraToggle" aria-pressed="false"/);
  const run=setup();
  assert.equal(run('watchExtraEnabled'),false);
});
test('oil temperature and torque decode from exact-length positive replies',()=>{
  const run=setup();
  assert.deepEqual(run("watchDecodeExtra('015C','41 5C 78 >')"),{value:80,unit:'°C'});
  assert.deepEqual(run("watchDecodeExtra('0161','41 61 96')"),{value:25,unit:'%'});
  assert.deepEqual(run("watchDecodeExtra('0162','41 62 7D')"),{value:0,unit:'%'});
  assert.deepEqual(run("watchDecodeExtra('0163','41 63 01 90')"),{value:400,unit:'Nm'});
});
test('no fabricated decoded value for NO DATA, malformed and ambiguous replies',()=>{
  const run=setup();
  for(const raw of ['NO DATA','7F 01 12','41 5C','41 5C 78 FF','41 5C 78\n41 5C 79','41 62 78']) {
    assert.equal(run("watchDecodeExtra('015C',"+JSON.stringify(raw)+")"),null);
  }
});
test('PID masks gate optional reads across pages; false and unknown differ',()=>{
  const run=setup();
  assert.equal(run("watchOptionalSupported('015C')"),null);
  assert.equal(run("watchChooseExtra()"),'0140');
  run("watchSupport['0140']=[0,0,0,0x11];true");
  assert.equal(run("watchOptionalSupported('015C')"),true);
  assert.equal(run("watchChooseExtra()"),'0160');
  run("watchSupport['0160']=[0x80,0,0x80,0];true");
  assert.equal(run("watchOptionalSupported('0161')"),true);
  assert.equal(run("watchOptionalSupported('0162')"),false);
  assert.equal(run("watchOptionalSupported('0171')"),true);
  const sent=run("Array.from({length:50},()=>watchChooseExtra())");
  assert.ok(sent.includes('015C')&&sent.includes('0171'));
  assert.ok(!sent.includes('0162')&&!sent.includes('0163'));
});
test('no extended page probe without positive continuation bit; no unknown PID probing',()=>{
  const run=setup();
  run("watchSupport['0140']=[0,0,0,0];true");
  const sent=run("Array.from({length:50},()=>watchChooseExtra())");
  assert.ok(!sent.includes('0160')&&!sent.includes('015C')&&!sent.includes('0171'));
  assert.equal(run("watchOptionalSupported('0171')"),false);
  run("watchSupport['0140']=null;true");
  assert.equal(run("watchOptionalSupported('0171')"),null);
  assert.ok(run("Array.from({length:50},()=>watchChooseExtra())").every(c=>c.startsWith('21')));
});
test('VGT actual and requested only when their flags are present; multiframe support',()=>{
  const run=setup();
  assert.deepEqual(run("watchDecodeExtra('0171','41 71 01 64 FF FF FF 00')").data,{'VGT A målposisjon':{value:39.22,unit:'%'}});
  assert.deepEqual(run("watchDecodeExtra('0171','008\\n0: 41 71 03 64 80 FF\\n1: FF 00')").data,{'VGT A målposisjon':{value:39.22,unit:'%'},'VGT A faktisk posisjon':{value:50.2,unit:'%'}});
  assert.deepEqual(run("watchDecodeExtra('0171','41 71 00 FF FF FF FF 00')").data,{});
  assert.equal(run("watchDecodeExtra('0171','41 71 C3 64 80 FF FF 00')"),null);
});
test('oil-pressure flag block is raw only, no fabricated bar or switch state',()=>{
  const run=setup();
  assert.deepEqual(run("watchDecodeExtra('2159','61 59 02 05 AA')"),{rawFlags:'02 05 AA'});
  assert.equal(run("watchDecodeExtra('2159','NO DATA')"),null);
});
test('base schedule remains default; extension alternates and sends read-only commands',()=>{
  const run=setup();
  assert.deepEqual(run("Array.from({length:18},()=>watchSelectCommand())"),run("watchSchedule"));
  run("watchExtraEnabled=true;watchResetExtraSupport();true");
  assert.equal(run("watchSelectCommand()"),'010C');
  assert.equal(run("watchSelectCommand()"),'0140');
  assert.ok(run("[...watchExtraSchedule,...watchBitmapCommands].every(c=>/^(01|21)[0-9A-F]{2}$/.test(c))"));
  assert.ok(run("watchExtraSchedule.includes('21B9')&&watchExtraSchedule.includes('211E')"));
});
test('reset clears session support and stale optional display',()=>{
  const run=setup();
  run("watchSupport['0140']=[0,0,0,17];watchLatest['015C']={decoded:{value:100}};watchResetExtraSupport();true");
  assert.equal(run("watchOptionalSupported('015C')"),null);
  assert.equal(run("Boolean(watchLatest['015C'])"),false);
});
test('motorwatch preserves service, pending-read and background guards',()=>{
 const tick=extract('async function watchTick()','watchRestore();watchRender();');
 for(const guard of ['document.hidden','scanRunning','mutOilBusy','p252fRunning','pending','!connected()','!canReady','bridgePollBusy'])
   assert.ok(tick.includes(guard),guard);
 assert.match(tick,/watchOptionalSupported\(command\)!==true\)return/);
 assert.match(tick,/extraEpoch===watchExtraEpoch/);
});
