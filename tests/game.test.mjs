import test from 'node:test';
import assert from 'node:assert/strict';
import {generateCode, compareCodes, createGame, scoreRoll, choose, undoSkip, editRoll, finishRound, restoreGame, pending, viewPlayers} from '../game.js';
const codes=['0123','4512','1058','9876'];
function game(count=2){
 const s=createGame(codes.slice(0,count).map((_,i)=>'Speler '+(i+1)),'easy');
 s.players.forEach((p,i)=>p.secret=codes[i]);
 return s;
}
const load=s=>restoreGame(JSON.parse(JSON.stringify(s)));
test('de code kan met nul beginnen en alleen moeilijk laat herhaling toe',()=>{
 for(let i=0;i<1000;i++){
  const easy=generateCode('easy');
  assert.match(easy,/^\d{4}$/);assert.equal(new Set(easy).size,4);
  assert.match(generateCode('hard'),/^\d{4}$/);
 }
 assert.equal(generateCode('hard',()=>0),'0000');
 assert.equal(generateCode('easy',()=>0),'0123');
});
test('de hints tellen een dubbel cijfer nooit tweemaal mee',()=>{
 for(const [code,roll,exact,misplaced] of [['0012','0000',2,0],['0012','1200',0,4],['1111','1100',2,0],['0001','2010',1,2],['0123','0123',4,0],['0123','4567',0,0]]){
  assert.deepEqual(compareCodes(code,roll),{exact,misplaced});
 }
});
test('alle worpen voor vier representatieve codes komen overeen met onafhankelijk tellen',()=>{
 for(const secret of ['0123','8899','0555','6666'])for(let n=0;n<10000;n++){
  const roll=String(n).padStart(4,'0'), digits=[...secret];
  const exact=digits.filter((d,i)=>d===roll[i]).length;
  let common=0;
  for(const d of roll){const i=digits.indexOf(d);if(i!==-1){digits.splice(i,1);common++;}}
  const result=compareCodes(secret,roll);
  assert.equal(result.exact,exact);
  assert.equal(result.misplaced,common-exact);
 }
});
test('bij gedeelde winst blijft de uitslag verborgen tot alle keuzes vaststaan',()=>{
 const s=game(3);scoreRoll(s,'0022');
 assert.equal(viewPlayers(s).length,3);
 choose(s,0,codes[0]);choose(s,1,codes[1]);
 assert.equal(viewPlayers(s)[0].outcome,'locked');
 assert.ok(viewPlayers(s).every(row=>!('secret' in row)));
 assert.equal(pending(s).length,1);
 assert.equal(choose(s,1,'9876'),false);
 assert.equal(finishRound(s),false);
 choose(s,2,null);
 assert.equal(viewPlayers(s)[0].outcome,'correct');
 assert.ok(finishRound(s));assert.deepEqual(s.winnerIds,[0,1]);
 assert.equal(s.phase,'ended');assert.equal(finishRound(s),false);
 assert.deepEqual(load(s),s);
});
test('derde fout telt precies eenmaal en uitgevallen speler wordt overgeslagen als gooier',()=>{
 let s=game(3);
 for(let i=0;i<3;i++){
  scoreRoll(s,'0000');choose(s,0,'9999');
  assert.equal(viewPlayers(s)[0].wrong,i);
  choose(s,1,null);choose(s,2,null);
  assert.equal(viewPlayers(s)[0].wrong,i+1);
  assert.equal(viewPlayers(s)[0].outcome,'wrong');
  finishRound(s);s=load(s);
 }
 assert.equal(s.throwerIndex,1);assert.equal(s.round,4);
 scoreRoll(s,'0000');assert.equal(choose(s,0,'0123'),false);
 assert.deepEqual(viewPlayers(s).map(x=>x.id),[1,2]);
 assert.equal(s.history[2].results[0].exact,1);
});
test('solo eindigt na drie fouten zonder winnaar, nooit na overslaan',()=>{
 const s=game(1);
 scoreRoll(s,'1001');choose(s,0,null);finishRound(s);
 for(let i=0;i<3;i++){scoreRoll(s,'0000');choose(s,0,'4444');finishRound(s);}
 assert.equal(s.endReason,'all_eliminated');assert.deepEqual(s.winnerIds,[]);
 assert.deepEqual(load(s),s);
});
test('worp corrigeren kan alleen voor een eerste keuze, geen extra ronde of hint in historie',()=>{
 const s=game();assert.equal(scoreRoll(s,'3x50'),false);
 s.rollDraft='000';assert.equal(load(s).rollDraft,'000');
 scoreRoll(s,'0000');assert.ok(editRoll(s));
 assert.equal(s.rollDraft,'0000');assert.equal(s.currentResults,null);
 scoreRoll(s,'0330');choose(s,0,null);
 assert.equal(editRoll(s),false);assert.equal(scoreRoll(s,'1234'),false);
 assert.ok(undoSkip(s,0));assert.equal(pending(s).length,2);
 choose(s,0,'0123');assert.equal(undoSkip(s,0),false);
 choose(s,1,null);finishRound(s);
 assert.equal(s.history.length,1);assert.equal(s.history[0].roll,'0330');
});
test('eigen conceptgok overleeft de andere speler en herladen, laatste keuze staat vast',()=>{
 const s=game();scoreRoll(s,'4056');s.drafts[1]='005';
 choose(s,0,'9999');assert.equal(load(s).drafts[1],'005');
 assert.equal(choose(s,1,'005'),false);choose(s,1,null);
 assert.equal(undoSkip(s,1),false);
 assert.equal(choose(s,1,'0051'),false);
 finishRound(s);assert.deepEqual(s.drafts,{});
});
test('hervatten van een bestaand spel met vroege v1-gegevens, tijdens een ronde en na winst',()=>{
 const old={version:1,difficulty:'easy',round:2,throwerIndex:1,phase:'guesses',currentRoll:'0123',
 currentResults:{0:{exact:4,misplaced:0},1:{exact:0,misplaced:2}},
 roundGuesses:{0:{guess:'0123',correct:true,skipped:false}},
 history:[{round:1,roll:'0000',results:{0:{exact:1,misplaced:0},1:{exact:0,misplaced:0}},
 guesses:{0:{guess:null,correct:false,skipped:true},1:{guess:'9876',correct:false,skipped:false}}}],
 players:[{id:0,name:'A',secret:'0123',wrong:0,eliminated:false},{id:1,name:'B',secret:'4512',wrong:1,eliminated:false}]};
 const s=load(old);
 assert.equal(s.players[1].wrong,1);assert.equal(s.currentRoll,'0123');
 assert.equal(s.throwerIndex,1);assert.equal(pending(s).length,1);
 choose(s,1,'4512');finishRound(s);
 assert.deepEqual(load(s).winnerIds,[0,1]);assert.equal(s.history.length,2);
});
test('beschadigde opgeslagen spellen worden afgewezen',()=>{
 for(const change of [s=>s.players=[],s=>s.players[0].secret='abc',s=>s.players[0].secret='9988',s=>s.round=7,s=>s.phase='bad',s=>s.history=[{}],s=>s.players[0].wrong=2,s=>s.difficulty='unknown']){
  const s=game();change(s);assert.throws(()=>load(s));
 }
});
test('keuzes en gokken zijn beschermd tegen een dubbele tik',()=>{
 const s=game();assert.equal(choose(s,0,'1234'),false);
 scoreRoll(s,'0000');choose(s,0,'0001');
 assert.equal(choose(s,0,'0001'),false);assert.equal(choose(s,0,null),false);
 assert.equal(s.players[0].wrong,1);assert.equal(finishRound(s,true),true);
 assert.equal(finishRound(s,true),false);assert.equal(s.round,2);
});
