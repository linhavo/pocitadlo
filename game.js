// The game state and its rules, free of DOM and storage so the UI only draws it.
// A round maps a player's name to a score; a missing name means not entered yet.

const MAX_DIGITS = 4;

export function newGame(players) {
  return { players, rounds: [{}], round: 0, player: 0, draft: null };
}

const filled = (round, name) => Object.hasOwn(round, name);

export function total(game, name) {
  return game.rounds.reduce((sum, round) => sum + (filled(round, name) ? round[name] : 0), 0);
}

export function hasScores(game) {
  return history(game).length > 0;
}

// Rounds with at least one score, each as its index and the players' scores in seating order.
export function history(game) {
  return game.rounds
    .map((round, index) => ({ index, scores: game.players.map((name) => round[name]) }))
    .filter(({ scores }) => scores.some((score) => score !== undefined));
}

// Players from the highest total to the lowest. Equal totals share a place, so the next place is skipped.
export function standings(game) {
  const totals = game.players.map((name) => ({ name, total: total(game, name) }));
  return totals
    .map((entry) => ({ ...entry, place: 1 + totals.filter((other) => other.total > entry.total).length }))
    .sort((a, b) => a.place - b.place);
}

// Players in first place; empty until somebody has a score.
export function leaders(game) {
  if (!hasScores(game)) return [];
  return standings(game).filter((entry) => entry.place === 1).map((entry) => entry.name);
}

// Text of one player's score in the shown round; the selected player shows what is being typed.
export function cellText(game, index) {
  if (index === game.player && game.draft !== null) return game.draft;
  const round = game.rounds[game.round];
  const name = game.players[index];
  return filled(round, name) ? String(round[name]) : '';
}

export function select(game, index) {
  return { ...game, player: index, draft: null };
}

export function showRound(game, round, player = 0) {
  return { ...game, round, player, draft: null };
}

// Applies a keypad key: a digit, 'sign' or 'back'. The first digit replaces an existing score.
export function press(game, key) {
  const text = cellText(game, game.player);
  if (key === 'sign') return write(game, text.startsWith('-') ? text.slice(1) : `-${text}`);
  if (key === 'back') return write(game, text.slice(0, -1));
  const typed = game.draft ?? '';
  if (typed.replace('-', '').length >= MAX_DIGITS) return game;
  return write(game, typed + key);
}

// Confirms the score, 0 when nothing is typed, and moves to the next player without one.
export function next(game) {
  const { players, player, round } = game;
  const confirmed = filled(game.rounds[round], players[player]) ? game : write(game, '0');
  const { rounds } = confirmed;

  const after = players.map((_, i) => (player + 1 + i) % players.length);
  const here = after.find((i) => !filled(rounds[round], players[i]));
  if (here !== undefined) return select(confirmed, here);

  const last = rounds.length - 1;
  const open = players.findIndex((name) => !filled(rounds[last], name));
  if (open !== -1) return select({ ...confirmed, round: last }, open);

  return showRound({ ...confirmed, rounds: [...rounds, {}] }, rounds.length);
}

// Changes who plays. Scores of a removed player stay stored, so adding them back restores them.
export function setPlayers(game, players) {
  return { ...game, players, player: 0, draft: null };
}

// Stores the typed text as the selected player's score; text without a digit clears it.
function write(game, text) {
  const round = { ...game.rounds[game.round] };
  const name = game.players[game.player];
  if (/\d/.test(text)) round[name] = Number(text) || 0;
  else delete round[name];
  return { ...game, draft: text, rounds: game.rounds.with(game.round, round) };
}
