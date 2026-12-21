import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('alle bediening staat op één pagina, zonder tweede download van het document',()=>{
 assert.doesNotMatch(html,/document\.write|document\.open|fetch\(/);
 assert.match(html,/type="module" src=".\/app.js"/);
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);
 for (const id of ['startBtn','resumeBtn','rollPad','guessPad','resultsBody','currentRoll','history','settings','refreshAppBtn','pincodeKeepAwake','pincodeThemeSelect','confirmDialog','secretDialog','storageWarning'])assert.ok(ids.includes(id),id);
 assert.doesNotMatch(html,/type="password"|autocomplete="one-time-code"/);
});
test('bestaande thema’s en installatieopties blijven beschikbaar',()=>{
 for (const theme of ['midnight','light','forest','purple'])assert.ok(html.includes('value="'+theme+'"'));
 assert.match(html,/rel="manifest"/);assert.match(html,/rel="apple-touch-icon"/);
});

// A small adapter binds the real entry module to the IDs in index.html.
// Each boot emulates a fresh page with the same local game storage.
async function launch(disk) {
 const nodes = new Map(), dialogs = new Set();
 const create = id => {
  const handlers = {};
  const element = {
   id, dataset:{}, value:'', innerHTML:'', hidden:false, textContent:'', open:false,
   parentElement:{},setAttribute(key,value){this[key]=value;},
   addEventListener(type,fn){(handlers[type]??=[]).push(fn);},
   fire(type,data={}){for (const fn of handlers[type]||[])fn({target:this,preventDefault(){},...data});},
   showModal(){this.open=true;dialogs.add(this);},close(){this.open=false;dialogs.delete(this);this.fire('close');},
   focus(){document.activeElement=this;},click(){if(!this.disabled)this.fire('click');},
   querySelector(){return this.line??=create(id+'Line');},
   replaceChildren(){this.innerHTML='';},closest(){return null;}
  };
  return element;
 };
 for(const [,id] of html.matchAll(/\bid="([^"]+)"/g))nodes.set(id,create(id));
 for(let i=0;i<4;i++)nodes.set('player_'+i,create('player_'+i));
 const el=id=>nodes.get(id);
 el('newGame').elements={count:{value:'2'},difficulty:{value:'easy'}};
 const dom=Object.assign(create('doc'),{
  documentElement:create('root'),getElementById:el,visibilityState:'visible',querySelectorAll:()=>[],
  querySelector:q=>q==='dialog[open]'?[...dialogs][0]:create('meta')
 });
 globalThis.document=dom;
 globalThis.localStorage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)};
 globalThis.window=Object.assign(create('window'),{scrollTo(){}});
 await import('../app.js?boot='+Math.random());
 const typed=(id,keys)=>{for(const key of keys)el(id).fire('click',{target:{closest:()=>({dataset:{key}})}});};
 const act=(id,action)=>el('guessPlayers').fire('click',{target:{closest:()=>({dataset:{id,action}})}});
 return {dom,el,typed,act,read:()=>JSON.parse(disk.get('pincode_pwa_v1'))};
}

test('volledig potje met hervatten, eigen concepten, twee winnaars en revanche',async()=>{
 const disk=new Map();
 const a=await launch(disk);
 a.el('player_0').value='A & B';a.el('player_1').value='C';
 a.el('newGame').fire('submit');
 assert.equal(a.el('game').hidden,false);assert.equal(a.el('secretList').innerHTML,'');
 const players=a.read().players;
 a.typed('rollPad','0024');a.el('scoreBtn').click();
 assert.equal(a.el('currentRoll').textContent,'0024');
 assert.match(a.el('resultsBody').innerHTML,/A &amp; B/);
 a.act(1,'guess');a.typed('guessPad',players[1].secret.slice(0,2));a.el('guessDialog').close();
 a.act(0,'guess');a.typed('guessPad',players[0].secret);a.el('submitGuess').click();
 assert.match(a.el('guessPlayers').innerHTML,/Gok vastgelegd/);
 assert.doesNotMatch(a.el('guessPlayers').innerHTML,/Goed geraden/);
 const b=await launch(disk);
 assert.equal(b.el('savedCard').hidden,false);
 b.el('newGame').fire('submit');assert.ok(b.el('confirmDialog').open);b.el('confirmDialog').close();
 b.el('resumeBtn').click();assert.equal(b.read().round,1);
 b.act(1,'guess');b.typed('guessPad',players[1].secret.slice(2));b.el('submitGuess').click();
 b.el('finishRoundBtn').click();assert.equal(b.el('winnerTitle').textContent,'Samen gewonnen!');
 b.el('againBtn').click();assert.equal(b.read().history.length,0);
 assert.equal(b.read().players[0].name,'A & B');
 b.el('resetBtn').click();b.el('confirmBtn').click();
 assert.equal(b.el('setup').hidden,false);assert.ok(!disk.has('pincode_pwa_v1'));
});

test('testcodes en open gok verdwijnen bij verlaten van de app',async()=>{
 const a=await launch(new Map());
 a.el('newGame').fire('submit');a.el('settingsBtn').click();a.el('showSecrets').click();
 assert.ok(a.el('secretList').innerHTML.includes(a.read().players[0].secret));
 a.dom.visibilityState='hidden';a.dom.fire('visibilitychange');
 assert.equal(a.el('secretList').innerHTML,'');assert.equal(a.el('secretDialog').open,false);
 a.dom.visibilityState='visible';a.typed('rollPad','0123');a.el('scoreBtn').click();
 a.act(0,'guess');a.typed('guessPad','0003');
 a.dom.visibilityState='hidden';a.dom.fire('visibilitychange');
 assert.equal(a.el('guessDialog').open,false);
 assert.equal(a.el('guessPad').line.innerHTML,'');
});

test('na vier getypte cijfers gaat Enter naar bevestigen, ook vanuit een dialoog',async()=>{
 const a=await launch(new Map());a.el('newGame').fire('submit');
 for (const key of '0234') a.dom.fire('keydown',{key});
 assert.equal(a.dom.activeElement?.id,'scoreBtn');
 a.el('scoreBtn').click();a.act(0,'guess');
 for (const key of '0012') a.dom.fire('keydown',{key});
 assert.equal(a.dom.activeElement?.id,'submitGuess');
});
