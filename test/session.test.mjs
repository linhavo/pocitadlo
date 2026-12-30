import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../game.js';
import * as s from '../session.js';

const withPlayers = (...names) => names.reduce(s.addPlayer, s.EMPTY);
const score = (session, key) => ({ ...session, game: g.next(g.press(session.game, key)) });

test('a new game saves the finished one with its end time and keeps the players', () => {
  const session = s.newGame(s.finish(score(withPlayers('A', 'B'), '5'), 100), 200);
  assert.deepEqual(session.games, [{ finished: 100, players: ['A', 'B'], rounds: [{ A: 5 }] }]);
  assert.deepEqual(session.game, g.newGame(['A', 'B']));
});

test('replacing all players saves the scores of the old ones', () => {
  const replaced = s.addPlayer(s.removePlayer(score(withPlayers('A'), '5'), 'A'), 'X');
  const session = s.play(replaced, 200);
  assert.deepEqual(session.games.map(({ players }) => players), [['A']]);
  assert.deepEqual(session.game, g.newGame(['X']));
});

test('a damaged current game does not take the finished games with it', () => {
  const finished = { finished: 1, players: ['A'], rounds: [{ A: 5 }] };
  const session = s.restore({ game: { players: null }, games: [finished, null], known: 'x' });
  assert.deepEqual(session, { ...s.EMPTY, games: [finished] });
});
