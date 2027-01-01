// Everything the app remembers and how it changes: the current game, known names and finished games.
// Every function takes a session and returns a new one. A game with scores is never dropped, only moved to games.
import * as g from './game.js';

// known: names offered for the next game. games: finished games, newest first. finished: when the current game was last ended.
// unusedColors: colors left out of the draw, because the game on the table does not have them.
export const EMPTY = { game: g.newGame([]), known: [], games: [], finished: null, unusedColors: [] };

const list = (value) => (Array.isArray(value) ? value : []);
const isRound = (value) => value !== null && typeof value === 'object';
const isGame = (value) => Array.isArray(value?.players) && Array.isArray(value.rounds) && value.rounds.length > 0 && value.rounds.every(isRound);
const hasPosition = ({ players, rounds, round, player }) => round in rounds && (player in players || players.length === 0);

// Builds a usable session from stored data. A damaged part starts empty and the rest is kept.
export function restore(saved) {
  const game = isGame(saved?.game) ? saved.game : EMPTY.game;
  return {
    ...EMPTY,
    ...saved,
    game: hasPosition(game) ? game : g.showRound(game, game.rounds.length - 1, 0),
    known: list(saved?.known),
    games: list(saved?.games).filter(isGame),
    unusedColors: list(saved?.unusedColors),
  };
}

// Upper and lower case do not make a different name.
const find = (names, name) => names.find((other) => other.toLocaleLowerCase('cs') === name.toLocaleLowerCase('cs'));
const hasPlayed = ({ game, games }, name) => [game, ...games].some((played) => g.scorers(played).includes(name));

// Returns the same session when the name is empty or already plays.
export function addPlayer(session, typed) {
  const { game, known } = session;
  const name = find(known, typed) ?? typed;
  if (!name || find(game.players, name)) return session;
  return { ...session, known: [...new Set([...known, name])], game: g.setPlayers(game, [...game.players, name]) };
}

// A name without any score is forgotten, so a typo is not offered again.
export function removePlayer(session, name) {
  const { game, known } = session;
  return {
    ...session,
    known: hasPlayed(session, name) ? known : known.filter((other) => other !== name),
    game: g.setPlayers(game, game.players.filter((player) => player !== name)),
  };
}

// Returns the same session when the new name is empty or belongs to somebody else in the game.
export function renamePlayer(session, from, to) {
  const { game, games, known } = session;
  const others = g.everyone(game).filter((name) => name !== from);
  if (!to || to === from || find(others, to)) return session;
  const inFinished = games.some((finished) => g.everyone(finished).includes(from));
  const kept = known.filter((name) => name !== from || inFinished);
  return { ...session, known: [...new Set([...kept, to])], game: g.renamePlayer(game, from, to) };
}

// Moves a player one place up in the seating order.
export function movePlayerUp(session, name) {
  const { game } = session;
  const others = game.players.filter((player) => player !== name);
  const place = Math.max(0, game.players.indexOf(name) - 1);
  return { ...session, game: g.setPlayers(game, others.toSpliced(place, 0, name)) };
}

// Continues the current game, or starts a new one when none of its players has a score.
export function play(session, now) {
  return g.hasScores(session.game) ? session : startOver(session, now);
}

export function finish(session, now) {
  return { ...session, finished: now };
}

// Saves the finished game and starts another with the same players, their colors and the same end.
export function newGame(session, now) {
  return startOver(session, session.finished ?? now);
}

function startOver(session, finished) {
  const { game, games } = session;
  const next = { ...session, game: g.newGame(game.players, game.limit, game.target, game.colors), finished: null };
  // When all players were replaced, the old game is saved under the names that scored in it.
  const players = g.hasScores(game) ? game.players : g.scorers(game);
  if (players.length === 0) return next;
  return { ...next, games: [{ finished, players, rounds: game.rounds, colors: game.colors ?? {} }, ...games] };
}
