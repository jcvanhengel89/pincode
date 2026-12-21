import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../game.js';
import {gameStorage, readSettings, writeSettings} from '../storage.js';

function setup(value = null) {
  let disk = value, full = false;
  const store = {getItem:()=>disk,setItem:(_,s)=>{if(full)throw Error();disk=s;},removeItem:()=>disk=null};
  return {store,current:()=>disk,setFull:f=>full=f};
}
const create=()=>createGame(['A','B'],'easy');

test('geblokkeerde opslag onderbreekt het spel en de instellingen niet',()=>{
  const denied=()=>{throw Error('blocked');};
  const copy=gameStorage(denied);
  assert.equal(copy.load(),null);
  assert.equal(copy.save(create()),false);
  assert.match(copy.warning,/dit scherm/);
  assert.deepEqual(readSettings(denied),{theme:'midnight',keepAwake:true});
  assert.equal(writeSettings(denied,{theme:'forest',keepAwake:false}),false);
});
test('een tijdelijke schrijffout kan veilig opnieuw, een oude versie kan niet een ander spel wissen',()=>{
  const sim=setup(),a=gameStorage(()=>sim.store),b=gameStorage(()=>sim.store);
  assert.equal(a.load(),null);assert.equal(b.load(),null);
  const s=create();sim.setFull(true);assert.equal(a.save(s),false);
  sim.setFull(false);assert.equal(a.save(s),true);assert.equal(a.warning,'');
  assert.equal(b.save(create()),false);assert.match(b.warning,/ander tabblad/);
  assert.equal(b.clear(),false);assert.deepEqual(JSON.parse(sim.current()),s);
  assert.equal(a.clear(),true);assert.equal(sim.current(),null);
});
test('een onleesbare partij blijft staan totdat de gebruiker vervanging bevestigt',()=>{
  const sim=setup('{"incomplete":true}'),a=gameStorage(()=>sim.store);
  assert.equal(a.load(),null);assert.ok(a.damaged);
  assert.equal(a.save(create()),false);
  assert.equal(sim.current(),'{"incomplete":true}');
  assert.equal(a.save(create(),true),true);
  assert.equal(a.warning,'');assert.equal(a.damaged,false);
});
test('bij een fout na een eerder opgeslagen spel kan een nieuwe partij dat spel niet ongemerkt vervangen',()=>{
  const old=create(),sim=setup(JSON.stringify(old)),a=gameStorage(()=>sim.store);
  assert.deepEqual(a.load(),old);sim.setFull(true);
  assert.equal(a.save(create(),true),false);assert.deepEqual(JSON.parse(sim.current()),old);
});
test('bestaande instellingen blijven bruikbaar, alleen bekende opties worden overgenomen',()=>{
  const sim=setup(JSON.stringify({theme:'purple',keepAwake:false,junk:1}));
  assert.deepEqual(readSettings(()=>sim.store),{theme:'purple',keepAwake:false});
  assert.ok(writeSettings(()=>sim.store,{theme:'light',keepAwake:true}));
  assert.deepEqual(readSettings(()=>sim.store),{theme:'light',keepAwake:true});
});
