import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../game.js';

const type = (game, keys) => keys.reduce(g.press, game);
const enter = (game, ...scores) => scores.reduce((s, keys) => g.next(type(s, keys)), game);

test('adds rounds with negative and skipped scores, and opens a new round when all have one', () => {
  const game = enter(g.newGame(['A', 'B']), ['1', '2'], ['sign', '4'], ['5'], []);
  assert.equal(g.total(game, 'A'), 17);
  assert.equal(g.total(game, 'B'), -4);
  assert.deepEqual([game.round, game.player], [2, 0]);
});

test('entering out of order moves to a player without a score', () => {
  const game = g.next(type(g.showRound(g.newGame(['A', 'B', 'C']), 0, 1), ['7']));
  assert.equal(game.player, 2);
  assert.equal(enter(game, ['1']).player, 0);
});

test('correcting an old round replaces the score and returns to the open round', () => {
  const played = enter(g.newGame(['A', 'B']), ['1'], ['2'], ['3']);
  const game = g.next(type(g.showRound(played, 0, 0), ['9']));
  assert.equal(g.total(game, 'A'), 12);
  assert.deepEqual([game.round, game.player], [1, 1]);
});

test('ranks by total, and equal totals share a place', () => {
  const game = enter(g.newGame(['A', 'B', 'C', 'D']), ['5'], ['9'], ['sign', '2'], ['9']);
  assert.deepEqual(g.standings(game).map(({ name, place }) => name + place), ['B1', 'D1', 'A3', 'C4']);
});

test('correcting an old round skips the blank of a player who joined later', () => {
  const joined = g.setPlayers(enter(g.newGame(['A', 'B']), ['1'], ['2']), ['A', 'B', 'C']);
  const game = g.next(type(g.showRound(joined, 0, 0), ['9']));
  assert.deepEqual([game.round, game.player], [1, 0]);
});

test('a tournament is over after its last round, and a higher limit continues it', () => {
  const playing = enter(g.setLimit(g.newGame(['A', 'B']), 2), ['1'], ['2'], ['3']);
  assert.equal(g.isOver(playing), false);
  const over = enter(playing, ['4']);
  assert.deepEqual([g.isOver(over), over.rounds.length], [true, 2]);
  assert.equal(g.next(g.setLimit(over, 3)).round, 2);
});
