// Everything the app remembers and how it changes: the current game, known names and finished games.
// Every function takes a session and returns a new one. A game with scores is never dropped, only moved to games.
import * as g from './game.js';

// known: every name ever used. games: finished games, newest first. finished: when the current game was last ended.
export const EMPTY = { game: g.newGame([]), known: [], games: [], finished: null };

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
  };
}

export function addPlayer(session, name) {
  const { game, known } = session;
  if (!name || game.players.includes(name)) return session;
  return { ...session, known: [...new Set([...known, name])], game: g.setPlayers(game, [...game.players, name]) };
}

export function removePlayer(session, name) {
  const { game } = session;
  return { ...session, game: g.setPlayers(game, game.players.filter((player) => player !== name)) };
}

// Continues the current game, or starts a new one when none of its players has a score.
export function play(session, now) {
  return g.hasScores(session.game) ? session : startOver(session, now);
}

export function finish(session, now) {
  return { ...session, finished: now };
}

// Saves the finished game and starts another with the same players and number of rounds.
export function newGame(session, now) {
  return startOver(session, session.finished ?? now);
}

function startOver(session, finished) {
  const { game, games } = session;
  const next = { ...session, game: g.newGame(game.players, game.limit), finished: null };
  // When all players were replaced, the old game is saved under the names that scored in it.
  const players = g.hasScores(game) ? game.players : g.scorers(game);
  if (players.length === 0) return next;
  return { ...next, games: [{ finished, players, rounds: game.rounds }, ...games] };
}
