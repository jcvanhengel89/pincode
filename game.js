// The board game has two kinds of input. A roll gives everyone a hint.
// A personal guess spends an attempt only if it is wrong.
export const MAX_ERRORS = 3;
const isCode = value => typeof value === 'string' && /^[0-9]{4}$/.test(value);
const isDraft = value => typeof value === 'string' && /^[0-9]{0,4}$/.test(value);

function randomIndex(size) {
  const byte = new Uint8Array(1);
  const ceiling = 256 - 256 % size;
  do crypto.getRandomValues(byte); while (byte[0] >= ceiling);
  return byte[0] % size;
}

export function generateCode(difficulty, pick = randomIndex) {
  const digits = [...'0123456789'];
  return Array.from({length: 4}, () => {
    const index = pick(digits.length);
    return difficulty === 'easy' ? digits.splice(index, 1)[0] : digits[index];
  }).join('');
}

export function compareCodes(secret, roll) {
  const remaining = Array(10).fill(0);
  let exact = 0, misplaced = 0;
  for (let i = 0; i < 4; i++) {
    if (secret[i] === roll[i]) exact++;
    else remaining[secret[i]]++;
  }
  for (let i = 0; i < 4; i++) {
    if (secret[i] !== roll[i] && remaining[roll[i]] > 0) {
      remaining[roll[i]]--;
      misplaced++;
    }
  }
  return {exact, misplaced};
}

function check(valid) {
  if (!valid) throw new Error('Het opgeslagen spel is onvolledig of beschadigd.');
}

function initial(players, difficulty) {
  check(['easy','hard'].includes(difficulty) && players.length >= 1 && players.length <= 4);
  return {
    version: 1, difficulty, players, round: 1, throwerIndex: 0, phase: 'roll',
    currentRoll: null, currentResults: null, rollDraft: '', drafts: {},
    roundGuesses: {}, history: []
  };
}

export function createGame(names, difficulty) {
  return initial(names.map((name, id) => ({
    id, name: name.trim().slice(0,24) || 'Speler ' + (id + 1),
    secret: generateCode(difficulty), wrong: 0, eliminated: false
  })), difficulty);
}

export function scoreRoll(game, roll) {
  if (game.phase !== 'roll' || !isCode(roll)) return false;
  game.currentRoll = roll;
  game.rollDraft = '';
  game.currentResults = {};
  for (const p of game.players) {
    if (!p.eliminated) game.currentResults[p.id] = compareCodes(p.secret, roll);
  }
  game.phase = 'guesses';
  return true;
}

export function editRoll(game) {
  if (game.phase !== 'guesses' || Object.keys(game.roundGuesses).length) return false;
  game.rollDraft = game.currentRoll;
  game.currentRoll = game.currentResults = null;
  game.phase = 'roll';
  return true;
}

export function pending(game) {
  if (game.phase !== 'guesses') return [];
  return game.players.filter(p => !p.eliminated && !game.roundGuesses[p.id]);
}

function record(game, id, answer) {
  const p = game.players[id];
  if (game.phase !== 'guesses' || !p || p.eliminated || game.roundGuesses[id]) return false;
  game.roundGuesses[id] = answer;
  if (!answer.skipped) {
    delete game.drafts[id];
    if (!answer.correct) p.eliminated = ++p.wrong >= MAX_ERRORS;
  }
  return true;
}

export function choose(game, id, guess) {
  if (!Number.isInteger(id) || !game.players[id] || !(guess === null || isCode(guess))) return false;
  // After submitting, only keep the verdict, not the digits a player entered.
  return record(game, id, {skipped: guess === null, correct: guess === game.players[id].secret});
}

export function undoSkip(game, id) {
  if (!pending(game).length || !game.roundGuesses[id]?.skipped) return false;
  delete game.roundGuesses[id];
  return true;
}

// The list stays stable when a player uses their last attempt. Reveal all
// verdicts together so later players have no advantage over earlier ones.
export function viewPlayers(game) {
  if (game.phase !== 'guesses') return [];
  const reveal = !pending(game).length;
  return game.players.filter(p => game.currentResults[p.id]).map(p => {
    const answer = game.roundGuesses[p.id];
    const outcome = !answer ? 'open' : answer.skipped ? 'skipped' :
      !reveal ? 'locked' : answer.correct ? 'correct' : 'wrong';
    const concealedError = !reveal && answer && !answer.correct && !answer.skipped;
    return {id: p.id, name: p.name, ...game.currentResults[p.id], outcome,
      wrong: p.wrong - (concealedError ? 1 : 0)};
  });
}

export function finishRound(game, skipRemaining = false) {
  if (game.phase !== 'guesses') return false;
  const waiting = pending(game);
  if (waiting.length && !skipRemaining) return false;
  for (const p of waiting) choose(game, p.id, null);
  const {round, currentRoll: roll, currentResults: results, roundGuesses: guesses} = game;
  game.history.push({round, roll, results, guesses});
  game.drafts = {};
  const winners = game.players.filter(p => guesses[p.id]?.correct);
  if (winners.length || game.players.every(p => p.eliminated)) {
    game.phase = 'ended';
    game.endReason = winners.length ? 'winners' : 'all_eliminated';
    game.winnerIds = winners.map(p => p.id);
  } else {
    do game.throwerIndex = (game.throwerIndex + 1) % game.players.length;
    while (game.players[game.throwerIndex].eliminated);
    game.phase = 'roll';
    game.round++;
    game.currentRoll = game.currentResults = null;
    game.roundGuesses = {};
  }
  return true;
}

// Replay v1 rounds rather than trusting stale hint tables and turn counters.
// Older saves contain each guess as text. New saves keep only the verdict.
export function restoreGame(saved) {
  check(saved?.version === 1 && Array.isArray(saved.players) && Array.isArray(saved.history));
  const players = saved.players.map((p,id) => {
    check(p?.id === id && typeof p.name === 'string' && p.name.trim() && p.name.length <= 24);
    check(isCode(p.secret) && (saved.difficulty === 'hard' || new Set(p.secret).size === 4));
    return {id, name:p.name, secret:p.secret, wrong:0, eliminated:false};
  });
  const game = initial(players, saved.difficulty);
  function replay(roll, guesses) {
    check(scoreRoll(game,roll) && guesses && typeof guesses === 'object' && !Array.isArray(guesses));
    for (const [key, a] of Object.entries(guesses)) {
      check(/^[0-3]$/.test(key) && typeof a?.skipped === 'boolean' && typeof a.correct === 'boolean');
      check(!(a.skipped && a.correct));
      if ('guess' in a) {
        check(a.skipped ? a.guess === null : isCode(a.guess) && a.correct === (a.guess === players[key]?.secret));
      }
      check(record(game, Number(key), {skipped:a.skipped, correct:a.correct}));
    }
  }
  for (const h of saved.history) {
    check(h?.round === game.round);
    replay(h.roll,h.guesses);
    check(finishRound(game));
  }
  const phase = saved.phase === 'results' ? 'guesses' : saved.phase;
  if (phase === 'guesses') replay(saved.currentRoll, saved.roundGuesses || {});
  check(game.phase === phase && saved.round === game.round && saved.throwerIndex === game.throwerIndex);
  check(players.every((p,i) => p.wrong === saved.players[i].wrong && p.eliminated === saved.players[i].eliminated));
  if (phase === 'roll' && isDraft(saved.rollDraft)) game.rollDraft = saved.rollDraft;
  if (phase !== 'ended') for (const p of players) {
    const draft = saved.drafts?.[p.id];
    if (isDraft(draft) && !p.eliminated && (!game.roundGuesses[p.id] || game.roundGuesses[p.id].skipped)) {
      game.drafts[p.id] = draft;
    }
  }
  return game;
}
