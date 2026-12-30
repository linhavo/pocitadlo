import * as g from './game.js';

const STORE = 'skore';
const $ = (id) => document.getElementById(id);

// screen: the id of the visible <main>. known: every name ever used, offered again on the players screen.
// games: finished games, newest first. finished: when the current game was last ended.
const EMPTY = { game: g.newGame([]), known: [], games: [], finished: null, screen: 'setup' };
let state = load();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (saved?.game) return { ...EMPTY, ...saved };
  } catch { /* Unreadable data starts a fresh game. */ }
  return EMPTY;
}

function update(change) {
  state = { ...state, ...change };
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* Without storage the game lasts until the page closes. */ }
  render();
}

// Shows a real minus sign, which is as wide as a digit.
const minus = (score) => String(score).replace('-', '−');

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const SCREENS = { setup: renderSetup, game: renderGame, history: renderHistory, results: renderResults, games: renderGames };

function render() {
  for (const main of document.querySelectorAll('main')) main.hidden = main.id !== state.screen;
  SCREENS[state.screen]();
}

function renderSetup() {
  const { game, known } = state;
  $('players').replaceChildren(...game.players.map((name) => {
    const remove = el('button', { type: 'button', className: 'remove', textContent: '✕' });
    remove.setAttribute('aria-label', `Odebrat: ${name}`);
    remove.onclick = () => setPlayers(game.players.filter((p) => p !== name));
    return el('li', {}, el('span', { className: 'name', textContent: name }), remove);
  }));
  $('known').replaceChildren(...known.filter((name) => !game.players.includes(name)).map((name) =>
    el('button', { type: 'button', textContent: `+ ${name}`, onclick: () => addPlayer(name) })));
  $('past').hidden = state.games.length === 0;
  $('start').disabled = game.players.length === 0;
  $('start').textContent = g.hasScores(game) ? 'Pokračovat ve hře' : 'Hrát';
}

function renderGame() {
  const { game } = state;
  const leading = g.leaders(game);
  $('round').textContent = `${game.round + 1}. kolo`;
  $('rounds').disabled = !g.hasScores(game);
  $('finish').disabled = !g.hasScores(game);
  $('scores').replaceChildren(...game.players.map((name, i) => {
    const leads = leading.includes(name);
    const row = el('button', { type: 'button', className: leads ? 'row leads' : 'row' },
      el('span', { className: 'name', textContent: leads ? `👑 ${name}` : name }),
      el('span', { className: 'cell', textContent: minus(g.cellText(game, i)) || '·' }),
      el('span', { className: 'total', textContent: minus(g.total(game, name)) }));
    if (i === game.player) row.setAttribute('aria-current', 'true');
    row.onclick = () => update({ game: g.select(game, i) });
    return el('li', {}, row);
  }));
  $('scores').children[game.player].scrollIntoView({ block: 'nearest' });
}

function renderHistory() {
  $('history-table').replaceChildren(roundsTable(state.game, editButton));
}

// Opens a score of the current game for correction.
function editButton(text, round, player) {
  const edit = el('button', { type: 'button', textContent: text });
  edit.setAttribute('aria-label', `${round + 1}. kolo, ${state.game.players[player]}: ${text}`);
  edit.onclick = () => play(g.showRound(state.game, round, player));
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

function setPlayers(players) {
  update({ game: g.setPlayers(state.game, players) });
}

function addPlayer(name) {
  if (!name || state.game.players.includes(name)) return;
  state.known = [...new Set([...state.known, name])];
  setPlayers([...state.game.players, name]);
  $('players').lastElementChild.scrollIntoView({ block: 'nearest' });
}

// Keeps the screen on during a game. Browsers drop the lock when the app goes to the background.
async function keepAwake() {
  if (state.screen !== 'game' || document.visibilityState !== 'visible') return;
  try { await navigator.wakeLock?.request('screen'); } catch { /* Low battery refuses the lock. */ }
}

$('add').onsubmit = (event) => {
  event.preventDefault();
  addPlayer($('name').value.trim());
  $('name').value = '';
  $('name').focus();
};
function play(game) {
  update({ game, screen: 'game' });
  keepAwake();
}
// Without scores the game starts at round 1, also when all players of an older game were replaced.
$('start').onclick = () => play(g.hasScores(state.game) ? state.game : g.newGame(state.game.players));
for (const back of document.querySelectorAll('.back')) back.onclick = () => play(state.game);
$('again').onclick = () => {
  const { players, rounds } = state.game;
  state.games = [{ finished: state.finished, players, rounds }, ...state.games];
  play(g.newGame(players));
  // Asks the browser not to clear the saved games when it runs low on space.
  navigator.storage?.persist?.().catch(() => {});
};
$('past').onclick = () => update({ screen: 'games' });
$('games-back').onclick = () => update({ screen: 'setup' });
$('menu').onclick = () => update({ screen: 'setup' });
$('rounds').onclick = () => update({ screen: 'history' });
$('finish').onclick = () => update({ screen: 'results', finished: Date.now() });
$('keypad').onclick = (event) => {
  const key = event.target.closest('button')?.dataset.key;
  if (!key) return;
  update({ game: key === 'next' ? g.next(state.game) : g.press(state.game, key) });
};
document.addEventListener('visibilitychange', keepAwake);

render();
keepAwake();
try { await navigator.serviceWorker?.register('sw.js'); } catch { /* An embedded page may refuse it; the app then needs a connection to open. */ }
