import {createGame, scoreRoll, choose, undoSkip, editRoll, finishRound, pending, viewPlayers, MAX_ERRORS} from './game.js';
import {gameStorage, readSettings, writeSettings, GAME_KEY} from './storage.js';
import {screenAwake, installUpdates} from './refresh.js';

const $ = id => document.getElementById(id);
const show = (id,visible) => { $(id).hidden = !visible; };
const text = (id,value) => { $(id).textContent = value; };
const click = (id,fn) => $(id).addEventListener('click',fn);
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dot = id => `<i class="dot p${id}" aria-hidden="true"></i>`;
const identity = p => `<span class="identity">${dot(p.id)}<span>${esc(p.name)}</span></span>`;
const storage = gameStorage();
const settings = readSettings();
let saved = storage.load(), game = null, guessing = null, confirmAction = null;
const form = $('newGame');

function updateStorageStatus() {
  text('storageWarning',storage.warning);
  show('storageWarning',!!storage.warning);
}
function save(replace = false) {
  const success = storage.save(game,replace);
  updateStorageStatus();
  return success;
}

function ask(title,description,label,action,danger = false) {
  text('confirmTitle',title);
  text('confirmText',description);
  text('confirmBtn',label);
  $('confirmBtn').className = danger ? 'danger' : 'primary';
  confirmAction = action;
  $('confirmDialog').showModal();
}
click('confirmBtn', () => {
  const action = confirmAction;
  confirmAction = null;
  $('confirmDialog').close();
  action?.();
});
for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}
$('confirmDialog').addEventListener('close',()=>{ if (!$('confirmDialog').open) confirmAction=null; });
click('rulesBtn',()=>$('rules').showModal());

// Keep all four input elements so a change of count never erases a name.
$('playerInputs').innerHTML = [0,1,2,3].map(id =>
  `<label>${dot(id)}<input id="player_${id}" aria-label="Naam speler ${id+1}" placeholder="Speler ${id+1}" maxlength="24" autocomplete="off"></label>`
).join('');
function countChanged() {
  const count = Number(form.elements.count.value);
  for (let i=0; i<4; i++) $('player_'+i).parentElement.hidden = i >= count;
}
form.addEventListener('change',countChanged);
function useRoster(source) {
  form.elements.count.value = String(source.players.length);
  form.elements.difficulty.value = source.difficulty;
  for (const p of source.players) $('player_'+p.id).value = p.name;
}
function showSetup() {
  game = null;
  show('game',false);
  show('setup',true);
  show('savedCard',!!saved);
  if (saved) {
    useRoster(saved);
    const ended = saved.phase === 'ended';
    text('savedLabel',ended ? 'Uitgespeeld' : 'Opgeslagen spel');
    text('savedTitle',`Ronde ${saved.round} · ${saved.difficulty === 'easy'?'Makkelijk':'Moeilijk'}`);
    text('savedNames',saved.players.map(p=>p.name).join(' · '));
    text('resumeBtn',ended?'Bekijk uitslag':'Hervatten');
  }
  countChanged();
  updateStorageStatus();
  window.scrollTo(0,0);
}
function openGame(next,replace = false) {
  game = next;
  if (replace) save(true);
  saved = null;
  show('setup',false);
  show('game',true);
  renderGame(true);
}
form.addEventListener('submit', event => {
  event.preventDefault();
  if (game) return;
  const names = Array.from({length:Number(form.elements.count.value)},(_,i)=>$('player_'+i).value);
  const start = () => openGame(createGame(names,form.elements.difficulty.value),true);
  if (saved || storage.damaged) {
    ask('Nieuw spel starten?', 'Je vervangt het opgeslagen spel en de bijbehorende rondehistorie.', 'Nieuw spel', start, true);
  } else start();
});
click('resumeBtn',()=>{ if (saved) openGame(saved); });
click('resetBtn',()=>ask('Spel stoppen?', 'Je wist deze partij en alle gespeelde rondes. Sluit de app als je later wilt verder spelen.', 'Spel wissen',()=>{
  useRoster(game);
  if (!storage.clear()) saved = storage.load();
  showSetup();
},true));
click('againBtn',()=>{
  if (game?.phase === 'ended') openGame(createGame(game.players.map(p=>p.name),game.difficulty),true);
});
click('winnerResetBtn',()=>{
  saved = game;
  showSetup();
});

// Both entry screens use the same keypad. Digits remain strings, including 0.
function padMarkup(kind) {
  return `<div class="digits" role="status" aria-live="polite" aria-atomic="true" aria-label="${kind==='roll'?'Worp':'Gok'}"></div>
  <div class="keys">${['1','2','3','4','5','6','7','8','9','clear','0','back'].map(key=>{
    if (key==='clear') return '<button type="button" class="quiet" data-key="clear">Wis</button>';
    if (key==='back') return '<button type="button" class="quiet" data-key="back" aria-label="Laatste cijfer wissen"><svg><use href="#backspace"/></svg></button>';
    return `<button type="button" data-key="${key}">${key}</button>`;
  }).join('')}</div>`;
}
const currentPad = () => {
  if ($('guessDialog').open && guessing !== null) return 'guess';
  if (!document.querySelector('dialog[open]') && game?.phase === 'roll') return 'roll';
  return null;
};
function digits(kind) {
  return kind==='roll' ? game.rollDraft : game.drafts[guessing] || '';
}
function drawPad(kind) {
  const value = digits(kind);
  const line = $(kind+'Pad').querySelector('.digits');
  line.innerHTML = [0,1,2,3].map(i=>`<span class="slot${i===value.length?' next':''}">${value[i] || ''}</span>`).join('');
  line.setAttribute('aria-label',(kind==='roll'?'Worp ':'Gok ')+(value.split('').join(' ') || 'leeg'));
  $(kind==='roll'?'scoreBtn':'submitGuess').disabled = value.length !== 4;
}
function typeKey(kind,key) {
  if (!kind || currentPad() !== kind) return;
  const previous = digits(kind);
  let value = previous;
  if (key === 'clear') value = '';
  else if (key === 'back') value = previous.slice(0,-1);
  else if (/^[0-9]$/.test(key) && previous.length<4) value += key;
  else if (/^[0-9]{4}$/.test(key)) value = key;
  if (value === previous) return;
  if (kind === 'roll') game.rollDraft = value;
  else game.drafts[guessing] = value;
  drawPad(kind);
  save();
}
function keyboardEntry(kind,key) {
  typeKey(kind,key);
  if (digits(kind).length === 4) $(kind==='roll'?'scoreBtn':'submitGuess').focus();
}
for (const kind of ['roll','guess']) {
  const pad = $(kind+'Pad');
  pad.innerHTML = padMarkup(kind);
  pad.addEventListener('click',event=>{
    const button = event.target.closest('[data-key]');
    if (button) typeKey(kind,button.dataset.key);
  });
}
document.addEventListener('keydown',event=>{
  const kind = currentPad();
  if (!kind || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
  if (/^[0-9]$/.test(event.key) || ['Backspace','Delete'].includes(event.key)) {
    event.preventDefault();
    keyboardEntry(kind,event.key==='Backspace'?'back':event.key==='Delete'?'clear':event.key);
  } else if (event.key === 'Enter' && !event.repeat && !event.target.closest('button')) {
    event.preventDefault();
    $(kind==='roll'?'scoreBtn':'submitGuess').click();
  }
});
document.addEventListener('paste',event=>{
  const kind = currentPad();
  if (!kind) return;
  const value = event.clipboardData?.getData('text')?.trim() || '';
  if (/^[0-9]{4}$/.test(value)) { event.preventDefault(); keyboardEntry(kind,value); }
});

function changed(move = false) {
  save();
  renderGame(move);
}
click('scoreBtn',()=>{ if (game && scoreRoll(game,game.rollDraft)) changed(true); });
click('editRoll',()=>{ if (game && editRoll(game)) changed(true); });
function renderResults() {
  const players = viewPlayers(game);
  const waiting = pending(game).length;
  text('rollLabel','Worp van '+game.players[game.throwerIndex].name);
  text('currentRoll',game.currentRoll);
  show('editRoll',!Object.keys(game.roundGuesses).length);
  $('resultsBody').innerHTML = players.map(p=>`<tr>
    <th scope="row">${identity(p)}</th><td class="exact">${p.exact}</td><td class="near">${p.misplaced}</td>
    <td class="${p.wrong===MAX_ERRORS?'wrong':''}">${p.wrong}/${MAX_ERRORS}</td></tr>`).join('');
  text('progress', waiting ? `${players.length-waiting} van ${players.length} klaar` : 'Iedereen klaar');
  $('guessPlayers').innerHTML = players.map(p=>{
    const action = (name,label,style) => `<button class="${style}" data-action="${name}" data-id="${p.id}" aria-label="${label} voor ${esc(p.name)}">${label}</button>`;
    const choices = {
      open: action('skip','Overslaan','quiet')+action('guess',game.drafts[p.id]?'Verder':'Raden','secondary'),
      locked: 'Gok vastgelegd',
      skipped: 'Overgeslagen'+(waiting?action('undo','Herstel','quiet'):''),
      correct:'<span class="exact">✓ Goed geraden</span>',
      wrong:`<span class="wrong">${p.wrong===MAX_ERRORS?'Uitgeschakeld':'Fout geraden'}</span>`
    };
    return `<div class="player">${identity(p)}<div class="choice">${choices[p.outcome]}</div></div>`;
  }).join('');
  text('finishRoundBtn', waiting === players.length ? 'Iedereen overslaan' : 'Ronde afronden');
}
$('guessPlayers').addEventListener('click',event=>{
  const button = event.target.closest('[data-action]');
  if (!button || game?.phase!=='guesses') return;
  const id = Number(button.dataset.id);
  if (button.dataset.action === 'undo') {
    if (undoSkip(game,id)) changed();
    return;
  }
  if (!pending(game).some(p=>p.id===id)) return;
  if (button.dataset.action === 'skip') {
    if (choose(game,id,null)) changed();
    return;
  }
  guessing = id;
  text('guessName',game.players[id].name+' · jouw gok');
  drawPad('guess');
  $('guessDialog').showModal();
});
function wipeGuess() {
  guessing = null;
  const line = $('guessPad').querySelector('.digits');
  line.replaceChildren();
  line.setAttribute('aria-label','Gok');
}
$('guessDialog').addEventListener('close',()=>{
  if (!$('guessDialog').open) {
    wipeGuess();
    if (game?.phase==='guesses') renderResults();
  }
});
click('submitGuess',()=>{
  if (guessing === null || !choose(game,guessing,digits('guess'))) return;
  wipeGuess();
  $('guessDialog').close();
  changed();
});
click('finishRoundBtn',()=>{
  if (game?.phase !== 'guesses') return;
  const waiting = pending(game);
  if (waiting.length) {
    const names = waiting.map(p=>p.name).join(', ');
    const question = waiting.length === 1 ? 'Slaat deze speler de gok over?' : 'Slaan deze spelers hun gok over?';
    ask('Ronde afronden?', names+'. '+question+' Er komt geen fout bij.', 'Overslaan', ()=>{
      if (finishRound(game,true)) changed(true);
    });
  } else if (finishRound(game)) changed(true);
});

function renderHistory() {
  show('historyCard',!!game.history.length);
  $('history').innerHTML = [...game.history].reverse().map(h=>{
    const rows = game.players.filter(p=>h.results[p.id]).map(p=>{
      const result = h.results[p.id], choice = h.guesses[p.id];
      const outcome = choice.skipped?'Overgeslagen':choice.correct?'Goed geraden':'Fout geraden';
      return `<div class="row">${identity(p)}<span class="score"><b class="exact">✓ ${result.exact}</b> · <b class="near">? ${result.misplaced}</b> · ${outcome}</span></div>`;
    }).join('');
    return `<details><summary>Ronde ${h.round} <b>${h.roll}</b></summary>${rows}</details>`;
  }).join('');
}

function renderGame(move) {
  const ended = game.phase==='ended', rolling = game.phase==='roll';
  show('playing',!ended);
  show('winnerCard',ended);
  show('rollCard',rolling);
  show('resultsCard',game.phase==='guesses');
  text('roundTitle',`Ronde ${game.round} · ${game.difficulty==='easy'?'Makkelijk':'Moeilijk'}`);
  if (ended) {
    const winners = game.winnerIds.map(id=>game.players[id].name);
    show('cup',!!winners.length);
    text('endRound','Ronde '+game.round);
    text('winnerTitle',winners.length>1?'Samen gewonnen!':winners.length?'Gewonnen!':'Spel voorbij');
    text('winnerText',winners.length>1?winners.join(' & ')+' hebben hun eigen code geraden.':
      winners.length?winners[0]+' heeft de eigen code geraden.':'Iedereen heeft drie fouten. Dit keer is er geen winnaar.');
  } else if (rolling) {
    text('throwerText',game.players[game.throwerIndex].name+' is aan de beurt');
    drawPad('roll');
  } else renderResults();
  if (move) {
    renderHistory();
    $(ended?'winnerTitle':rolling?'throwerText':'currentRoll').focus({preventScroll:true});
    window.scrollTo(0,0);
  }
}

const awake = screenAwake(navigator.wakeLock, s=>text('wakeStatus',s));
const syncAwake = () => awake.set(settings.keepAwake && document.visibilityState==='visible');
function applySettings() {
  $('pincodeThemeSelect').value = settings.theme;
  $('pincodeKeepAwake').checked = settings.keepAwake;
  document.documentElement.dataset.theme = settings.theme;
  const colors = {midnight:'#101e33',light:'#edf3f7',forest:'#10251f',purple:'#21172f'};
  document.querySelector('meta[name="theme-color"]').setAttribute('content',colors[settings.theme]);
  syncAwake();
}
function updateSettings() {
  settings.theme = $('pincodeThemeSelect').value;
  settings.keepAwake = $('pincodeKeepAwake').checked;
  applySettings();
  text('settingsWarning','Deze voorkeuren gelden alleen in dit scherm.');
  show('settingsWarning',!writeSettings(()=>localStorage,settings));
}
$('pincodeThemeSelect').addEventListener('change',updateSettings);
$('pincodeKeepAwake').addEventListener('change',updateSettings);
click('settingsBtn',()=>{
  show('testing',!!game);
  $('settings').showModal();
});

// Test codes are absent from the normal game markup, including collapsed panels.
function hideSecrets() {
  $('secretList').replaceChildren();
  $('secretDialog').close();
}
click('showSecrets',()=>{
  if (!game) return;
  $('settings').close();
  $('secretList').innerHTML = game.players.map(p=>
    `<div class="player">${identity(p)}<strong class="code">${p.secret}</strong></div>`
  ).join('');
  $('secretDialog').showModal();
});
$('secretDialog').addEventListener('close',()=>{ if (!$('secretDialog').open) $('secretList').replaceChildren(); });
function conceal() {
  if ($('secretDialog').open) hideSecrets();
  if ($('guessDialog').open) {
    wipeGuess();
    $('guessDialog').close();
  }
}
document.addEventListener('visibilitychange',()=>{
  if (document.visibilityState !== 'visible') conceal();
  syncAwake();
});
window.addEventListener('pagehide',conceal);
document.addEventListener('pointerdown',()=>{ if (settings.keepAwake) syncAwake(); },{passive:true});
window.addEventListener('storage',event=>{
  if (event.key!==GAME_KEY && event.key!==null) return;
  if (game) {
    text('storageWarning','Een ander tabblad heeft het spel gewijzigd. Speel daar verder om de nieuwste voortgang te bewaren.');
    show('storageWarning',true);
  } else {
    $('confirmDialog').close();
    saved = storage.load();
    showSetup();
  }
});

applySettings();
showSetup();
show('startup',false);

let noticeTimer;
function message(value) {
  text('updateNotice',value);
  show('updateNotice',true);
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(()=>show('updateNotice',false),6000);
}
const update = installUpdates(navigator.serviceWorker,{
  button:$('refreshAppBtn'), message,
  ready:()=>text('installStatus','Offline beschikbaar'),
  canReload:()=>!storage.warning && (!game || save()),
  reload:()=>window.location.reload()
});
click('refreshAppBtn',async()=>{
  message('Controleren op updates…');
  const check = await update;
  await check();
});
