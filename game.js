// The game state and its rules, free of DOM and storage so the UI only draws it.
// A round maps a player's name to a score; a missing name means not entered yet.

const MAX_DIGITS = 4;

// limit: the number of rounds, target: the total that ends the game. Null means no such end.
// colors maps a player's name to the color they play with in this game; a missing name means no color.
export function newGame(players, limit = null, target = null, colors = {}) {
  return { players, limit, target, colors, rounds: [{}], round: 0, player: 0, draft: null };
}

const filled = (round, name) => Object.hasOwn(round, name);
const isFull = ({ players }, round) => players.every((name) => filled(round, name));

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

// The current players, then the removed ones who have a score.
export function everyone(game) {
  return [...new Set([...game.players, ...scorers(game)])];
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
  // An unfinished round does not move the crown, because some players still miss its score.
  const { rounds } = game;
  const leading = leaders({ ...game, rounds: isFull(game, rounds.at(-1)) ? rounds : rounds.slice(0, -1) });
  return game.players.map((name, i) => ({
    name,
    text: cellText(game, i),
    total: total(game, name),
    leads: leading.includes(name),
    selected: i === game.player,
  }));
}

// Selects a player in a round, so that typing changes that score.
// original: the rounds before a correction of an older round, so that it can be cancelled.
export function showRound(game, round, player) {
  const original = round < game.rounds.length - 1 ? game.original ?? game.rounds : undefined;
  return { ...game, round, player, draft: null, original };
}

// Whether an older round is open for correction.
export function isCorrecting({ round, rounds }) {
  return round < rounds.length - 1;
}

// Puts the corrected scores back and returns to the current round.
export function cancelCorrection(game) {
  return showCurrent({ ...game, rounds: game.original ?? game.rounds });
}

// Selects the first player without a score in the current round, or the first player when there is none.
function showCurrent(game) {
  const last = game.rounds.length - 1;
  return showRound(game, last, Math.max(0, game.players.findIndex((name) => !filled(game.rounds[last], name))));
}

// Applies a keypad key: a digit, 'sign' or 'back'. The first digit replaces an existing score.
export function press(game, key) {
  const text = cellText(game, game.player);
  if (key === 'sign') return write(game, text.startsWith('-') ? text.slice(1) : `-${text}`);
  if (key === 'back' && text === '') return game;
  if (key === 'back') return write(game, text.slice(0, -1));
  const typed = game.draft ?? '';
  if (typed.replace('-', '').length >= MAX_DIGITS) return game;
  return write(game, typed + key);
}

// Confirms the score, 0 when nothing is typed, and moves to the next player without one.
// It stays in the last round when the game is over.
export function next(game) {
  const { players, player, round } = game;
  const confirmed = filled(game.rounds[round], players[player]) ? game : write(game, '0');
  const { rounds } = confirmed;

  // A correction in an older round returns to the last one, even when somebody has no score in the older round.
  const last = rounds.length - 1;
  const start = round === last ? player + 1 : 0;
  const open = players.map((_, i) => (start + i) % players.length).find((i) => !filled(rounds[last], players[i]));
  if (open !== undefined) return showRound(confirmed, last, open);
  if (isOver(confirmed)) return showRound(confirmed, last, player);
  return showRound({ ...confirmed, rounds: [...rounds, {}] }, rounds.length, 0);
}

// Whether the last round is full and reached the number of rounds or the target.
export function isOver(game) {
  const { players, limit, target, rounds } = game;
  if (!isFull(game, rounds.at(-1))) return false;
  const reachedLimit = Boolean(limit) && rounds.length >= limit;
  const reachedTarget = Boolean(target) && players.some((name) => total(game, name) >= target);
  return reachedLimit || reachedTarget;
}

// Anything but a whole number above 0 means no such end. Both can change during a game.
const positive = (number) => (Number.isInteger(number) && number > 0 ? number : null);
export const setLimit = (game, limit) => ({ ...game, limit: positive(limit) });
export const setTarget = (game, target) => ({ ...game, target: positive(target) });

// Changes who plays. Scores of a removed player stay stored, so adding them back restores them.
export function setPlayers(game, players) {
  return showCurrent({ ...game, players });
}

// Undefined when the player has no color. Games saved by older versions have no colors at all.
export function colorOf({ colors = {} }, name) {
  return Object.hasOwn(colors, name) ? colors[name] : undefined;
}

// Sets the color of a player; an empty color removes it.
export function setColor(game, name, color) {
  const { [name]: _, ...others } = game.colors ?? {};
  return { ...game, colors: color ? { ...others, [name]: color } : others };
}

// The offered colors that the fewest players have, so a color repeats only after all the others are taken.
export function colorsLeft(offered, taken) {
  const uses = (color) => taken.filter((other) => other === color).length;
  const fewest = Math.min(...offered.map(uses));
  return offered.filter((color) => uses(color) === fewest);
}

// Renames a player together with their scores and color.
export function renamePlayer(game, from, to) {
  const rename = (name) => (name === from ? to : name);
  const renameKeys = (byName) => Object.fromEntries(Object.entries(byName).map(([name, value]) => [rename(name), value]));
  return { ...game, players: game.players.map(rename), rounds: game.rounds.map(renameKeys), colors: renameKeys(game.colors ?? {}) };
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
