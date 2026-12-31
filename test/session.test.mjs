import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../game.js';
import * as s from '../session.js';

const withPlayers = (...names) => names.reduce(s.addPlayer, s.EMPTY);
const score = (session, key) => ({ ...session, game: g.next(g.press(session.game, key)) });

test('a new game saves the finished one with its end time and keeps the players', () => {
  const played = score(withPlayers('A', 'B'), '5');
  const session = s.newGame(s.finish({ ...played, game: g.setColor(played.game, 'A', 'red') }, 100), 200);
  assert.deepEqual(session.games, [{ finished: 100, players: ['A', 'B'], rounds: [{ A: 5 }], colors: { A: 'red' } }]);
  assert.deepEqual(session.game, g.newGame(['A', 'B'], null, null, { A: 'red' }));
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

test('renaming a player keeps the scores and refuses the name of a removed player', () => {
  const session = s.renamePlayer(score(withPlayers('Ana', 'B'), '5'), 'Ana', 'Anna');
  assert.deepEqual([session.game.players, session.game.rounds, session.known], [['Anna', 'B'], [{ Anna: 5 }], ['B', 'Anna']]);
  const removed = s.removePlayer(session, 'Anna');
  assert.equal(s.renamePlayer(removed, 'B', 'anna'), removed);
});
