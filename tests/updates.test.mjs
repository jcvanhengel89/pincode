import test from 'node:test';
import assert from 'node:assert/strict';
import {screenAwake, installUpdates} from '../refresh.js';

test('een vertraagd schermverzoek kan schermvergrendeling niet uit laten staan',async()=>{
 let resolve, total=0, released=0, status='';
 const awake=screenAwake({request:()=>{total++;return new Promise(done=>resolve=done);}},s=>status=s);
 const activating=awake.set(true);
 await awake.set(true);
 await awake.set(false);
 resolve({release:async()=>released++});
 await activating;
 assert.equal(total,1);assert.equal(released,1);assert.match(status,/Uitgeschakeld/);
});

test('de updateknop herlaadt geen spel met een opslagfout en installeert niet vanzelf',async()=>{
 let clicks=0,changes=0,reloads=0,listener,ok=false;
 const waiting={postMessage:()=>changes++};
 const registration={waiting,addEventListener(){},update:async()=>clicks++};
 const service={ready:Promise.resolve(registration),register:async()=>registration,
  addEventListener:(type,fn)=>{if(type==='controllerchange')listener=fn;}};
 const ui={button:{dataset:{},setAttribute(){}},message:()=>{},ready:()=>{},canReload:()=>ok,reload:()=>reloads++};
 const update=await installUpdates(service,ui);
 listener();assert.equal(reloads,0);
 await update();assert.equal(changes,0);
 ok=true;
 await update();assert.equal(changes,1);
 ok=false;listener();assert.equal(reloads,0);
});

test('een ontbrekende serviceworker blokkeert geen spel of instellingen',async()=>{
 let status='';
 const update=await installUpdates(null,{message:s=>status=s,ready(){},button:{dataset:{}}});
 await update();assert.ok(status);
 const awake=screenAwake(null,s=>status=s);await awake.set(true);
 assert.match(status,/niet ondersteund/i);
});
