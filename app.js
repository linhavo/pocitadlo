import * as g from './game.js';
import * as s from './session.js';

// The key keeps the app's first name, because renaming it would lose saved games.
const STORE = 'skore';
const $ = (id) => document.getElementById(id);

const SCREENS = { setup: renderSetup, game: renderGame, history: renderHistory, results: renderResults, games: renderGames };

// The session plus screen, the id of the visible <main>. notSaved: whether the last save failed.
let state = load() ?? { ...s.EMPTY, screen: 'setup' };
let notSaved = false;

// Reads the stored state; null when there is none or it cannot be read.
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (!saved) return null;
    const session = s.restore(saved);
    const usable = Object.hasOwn(SCREENS, saved.screen) && session.game.players.length > 0;
    return { ...session, screen: usable ? saved.screen : 'setup' };
  } catch {
    return null;
  }
}

function update(change) {
  state = { ...state, ...change };
  try {
    localStorage.setItem(STORE, JSON.stringify(state));
    notSaved = false;
  } catch {
    notSaved = true;
  }
  render();
}

// Takes over what another tab stored, so this tab never saves an older state over it.
function sync() {
  keepAwake();
  // After a failed save, this tab holds the only copy of the newest scores.
  const stored = notSaved ? null : load();
  if (!stored || JSON.stringify(stored) === JSON.stringify(state)) return;
  state = stored;
  render();
}

// Shows a real minus sign, which is as wide as a digit.
const minus = (score) => String(score).replace('-', '−');

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function render() {
  for (const main of document.querySelectorAll('main')) main.hidden = main.id !== state.screen;
  $('not-saved').hidden = !notSaved;
  for (const past of document.querySelectorAll('.past')) past.hidden = state.games.length === 0;
  SCREENS[state.screen]();
  keepAwake();
}

function renderSetup() {
  const { game, known } = state;
  $('players').replaceChildren(...game.players.map((name) => {
    const remove = el('button', { type: 'button', className: 'remove', textContent: '✕' });
    remove.setAttribute('aria-label', `Odebrat: ${name}`);
    remove.onclick = () => update(s.removePlayer(state, name));
    return el('li', {}, el('span', { className: 'name', textContent: name }), remove);
  }));
  $('known').replaceChildren(...known.filter((name) => !game.players.includes(name)).map((name) =>
    el('button', { type: 'button', textContent: `+ ${name}`, onclick: () => addPlayer(name) })));
  // Rewrites the field only when it differs, so that typing is not disturbed.
  if (Number($('limit').value) !== (game.limit ?? 0)) $('limit').value = game.limit ?? '';
  $('start').disabled = game.players.length === 0;
  $('start').textContent = g.hasScores(game) ? 'Pokračovat ve hře' : 'Hrát';
}

function roundTitle({ round, limit }) {
  const number = round + 1;
  return number <= limit ? `Kolo ${number}/${limit}` : `${number}. kolo`;
}

function renderGame() {
  const { game } = state;
  $('round').textContent = roundTitle(game);
  $('rounds').disabled = !g.hasScores(game);
  $('finish').disabled = !g.hasScores(game);
  $('scores').replaceChildren(...g.rows(game).map(({ name, text, total, leads, selected }, i) => {
    const row = el('button', { type: 'button', className: leads ? 'row leads' : 'row' },
      el('span', { className: 'name', textContent: leads ? `👑 ${name}` : name }),
      el('span', { className: 'cell', textContent: minus(text) || '·' }),
      el('span', { className: 'total', textContent: minus(total) }));
    if (selected) row.setAttribute('aria-current', 'true');
    row.onclick = () => update({ game: g.showRound(game, game.round, i) });
    return el('li', {}, row);
  }));
  $('scores').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
}

function renderHistory() {
  $('history-table').replaceChildren(roundsTable(state.game, editButton));
}

// Opens a score of the current game for correction.
function editButton(text, round, player) {
  const edit = el('button', { type: 'button', textContent: text });
  edit.setAttribute('aria-label', `${round + 1}. kolo, ${state.game.players[player]}: ${text}`);
  edit.onclick = () => update({ game: g.showRound(state.game, round, player), screen: 'game' });
  return edit;
}

// One row per round and one column per player. drawScore turns a score's text into the cell content.
function roundsTable(game, drawScore) {
  const heading = (scope, text) => el('th', { scope, textContent: text });
  const rows = g.history(game).map(({ index, scores }) => el('tr', {}, heading('row', `${index + 1}.`),
    ...scores.map((score, player) => el('td', {}, drawScore(minus(score ?? '·'), index, player)))));
  return el('table', {},
    el('thead', {}, el('tr', {}, heading('col', 'Kolo'), ...game.players.map((name) => heading('col', name)))),
    el('tbody', {}, ...rows),
    el('tfoot', {}, el('tr', {}, heading('row', 'Σ'),
      ...game.players.map((name) => el('td', { textContent: minus(g.total(game, name)) })))));
}

function renderResults() {
  $('results-table').replaceChildren(roundsTable(state.game, editButton));
  $('standings').replaceChildren(...standingRows(state.game));
}

function standingRows(game) {
  return g.standings(game).map(({ name, total, place }) =>
    el('li', { className: place === 1 ? 'row leads' : 'row' },
      el('span', { className: 'place', textContent: place === 1 ? '👑' : `${place}.` }),
      el('span', { className: 'name', textContent: name }),
      el('span', { className: 'total', textContent: minus(total) })));
}

function renderGames() {
  $('games-list').replaceChildren(...state.games.map((game) => el('details', {},
    el('summary', {},
      el('span', { className: 'name', textContent: `👑 ${g.leaders(game).join(', ')}` }),
      el('time', { textContent: new Date(game.finished).toLocaleDateString('cs') })),
    el('ol', {}, ...standingRows(game)),
    el('div', { className: 'scroll' }, roundsTable(game, (text) => text)))));
}

function addPlayer(name) {
  update(s.addPlayer(state, name));
  $('players').lastElementChild?.scrollIntoView({ block: 'nearest' });
}

// Keeps the screen on only while the game screen is visible. The browser itself drops the lock in the background.
let lock = null;
function keepAwake() {
  if (state.screen === 'game' && document.visibilityState === 'visible') {
    // A refusal, for example on a low battery, is tried again on the next tap.
    lock ??= navigator.wakeLock?.request('screen').catch(() => { lock = null; });
    return;
  }
  lock?.then((held) => held?.release());
  lock = null;
}

const play = () => update({ ...s.play(state, Date.now()), screen: 'game' });

$('add').onsubmit = (event) => {
  event.preventDefault();
  addPlayer($('name').value.trim());
  $('name').value = '';
  $('name').focus();
};
$('limit').oninput = () => update({ game: g.setLimit(state.game, Number($('limit').value)) });
$('start').onclick = play;
for (const back of document.querySelectorAll('.back')) back.onclick = play;
$('again').onclick = () => {
  update({ ...s.newGame(state, Date.now()), screen: 'game' });
  // Asks the browser not to clear the saved games when it runs low on space.
  navigator.storage?.persist?.().catch(() => {});
};
// gamesFrom: the screen that opened the finished games, so that Zpět returns there.
for (const past of document.querySelectorAll('.past')) past.onclick = () => update({ screen: 'games', gamesFrom: state.screen });
$('games-back').onclick = () => update({ screen: state.gamesFrom ?? 'setup' });
$('menu').onclick = () => update({ screen: 'setup' });
$('rounds').onclick = () => update({ screen: 'history' });
const finish = () => update({ ...s.finish(state, Date.now()), screen: 'results' });
$('finish').onclick = finish;
function pressKey(event) {
  const key = event.target.closest('button')?.dataset.key;
  if (!key) return;
  update({ game: key === 'next' ? g.next(state.game) : g.press(state.game, key) });
}
// Keys react when a finger lands, because a click waits for it to lift and gets lost when two quick taps overlap.
$('keypad').onpointerdown = (event) => { if (event.button === 0) pressKey(event); };
$('keypad').onclick = (event) => {
  // A click without a pointer (detail 0) comes from a keyboard.
  if (event.detail === 0) pressKey(event);
  // The results wait for the finger to lift, or it would tap the button that appears under it.
  if (event.target.dataset.key === 'next' && g.isOver(state.game)) finish();
};
// The storage event covers a tab that is open, visibilitychange one that slept through the event.
window.addEventListener('storage', sync);
document.addEventListener('visibilitychange', sync);

render();
try { await navigator.serviceWorker?.register('sw.js'); } catch { /* An embedded page may refuse it; the app then needs a connection to open. */ }
