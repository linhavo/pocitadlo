// The game state and its rules, free of DOM and storage so the UI only draws it.
// A round maps a player's name to a score; a missing name means not entered yet.

const MAX_DIGITS = 4;

// limit: the number of rounds in a tournament, or null for a game without an end.
export function newGame(players, limit = null) {
  return { players, limit, rounds: [{}], round: 0, player: 0, draft: null };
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
    .map((round, index) => ({ index, scores: game.players.map((name) => (filled(round, name) ? round[name] : undefined)) }))
    .filter(({ scores }) => scores.some((score) => score !== undefined));
}

// Everybody with a score, including players who were removed.
export function scorers(game) {
  return [...new Set(game.rounds.flatMap(Object.keys))];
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

// What the game screen shows for each player: the score in the shown round as text, the total and the marks.
export function rows(game) {
  const leading = leaders(game);
  return game.players.map((name, i) => ({
    name,
    text: cellText(game, i),
    total: total(game, name),
    leads: leading.includes(name),
    selected: i === game.player,
  }));
}

// Selects a player in a round, so that typing changes that score.
export function showRound(game, round, player) {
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
// It stays in place when the tournament is over.
export function next(game) {
  const { players, player, round } = game;
  const confirmed = filled(game.rounds[round], players[player]) ? game : write(game, '0');
  const { rounds } = confirmed;

  // A correction in an older round returns to the last one, even when somebody has no score in the older round.
  const last = rounds.length - 1;
  const start = round === last ? player + 1 : 0;
  const open = players.map((_, i) => (start + i) % players.length).find((i) => !filled(rounds[last], players[i]));
  if (open !== undefined) return showRound(confirmed, last, open);
  if (isOver(confirmed)) return showRound(confirmed, round, player);
  return showRound({ ...confirmed, rounds: [...rounds, {}] }, rounds.length, 0);
}

// Whether everybody has a score in the last round of the tournament.
export function isOver({ players, limit, rounds }) {
  return Boolean(limit) && rounds.length >= limit && players.every((name) => filled(rounds.at(-1), name));
}

// Sets the number of rounds, also during a game. Anything but a whole number above 0 means no limit.
export function setLimit(game, limit) {
  return { ...game, limit: Number.isInteger(limit) && limit > 0 ? limit : null };
}

// Changes who plays. Scores of a removed player stay stored, so adding them back restores them.
export function setPlayers(game, players) {
  return { ...game, players, player: 0, draft: null };
}

// Text of one player's score in the shown round; the selected player shows what is being typed.
function cellText(game, index) {
  if (index === game.player && game.draft !== null) return game.draft;
  const round = game.rounds[game.round];
  const name = game.players[index];
  return filled(round, name) ? String(round[name]) : '';
}

// Stores the typed text as the selected player's score; text without a digit clears it.
function write(game, text) {
  const { [game.players[game.player]]: _, ...others } = game.rounds[game.round];
  const round = /\d/.test(text) ? { ...others, [game.players[game.player]]: Number(text) || 0 } : others;
  return { ...game, draft: text, rounds: game.rounds.with(game.round, round) };
}
