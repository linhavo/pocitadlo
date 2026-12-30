import * as g from './game.js';

const STORE = 'skore';
const $ = (id) => document.getElementById(id);

// screen: the id of the visible <main>. known: every name ever used, offered again on the players screen.
let state = load();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (saved?.game) return saved;
  } catch { /* Unreadable data starts a fresh game. */ }
  return { game: g.newGame([]), known: [], screen: 'setup' };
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

const SCREENS = { setup: renderSetup, game: renderGame, history: renderHistory, results: renderResults };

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
  $('history-table').replaceChildren(roundsTable());
}

// One row per round and one column per player. A tap on a score opens it in the game for correction.
function roundsTable() {
  const { game } = state;
  const heading = (scope, text) => el('th', { scope, textContent: text });
  const rows = g.history(game).map(({ index, scores }) => el('tr', {}, heading('row', `${index + 1}.`),
    ...scores.map((score, player) => {
      const edit = el('button', { type: 'button', textContent: minus(score ?? '·') });
      edit.setAttribute('aria-label', `${index + 1}. kolo, ${game.players[player]}: ${score ?? 'bez skóre'}`);
      edit.onclick = () => play(g.showRound(game, index, player));
      return el('td', {}, edit);
    })));
  return el('table', {},
    el('thead', {}, el('tr', {}, heading('col', 'Kolo'), ...game.players.map((name) => heading('col', name)))),
    el('tbody', {}, ...rows),
    el('tfoot', {}, el('tr', {}, heading('row', 'Σ'),
      ...game.players.map((name) => el('td', { textContent: minus(g.total(game, name)) })))));
}

function renderResults() {
  $('results-table').replaceChildren(roundsTable());
  $('standings').replaceChildren(...g.standings(state.game).map(({ name, total, place }) =>
    el('li', { className: place === 1 ? 'row leads' : 'row' },
      el('span', { className: 'place', textContent: place === 1 ? '👑' : `${place}.` }),
      el('span', { className: 'name', textContent: name }),
      el('span', { className: 'total', textContent: minus(total) }))));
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
$('again').onclick = () => play(g.newGame(state.game.players));
$('menu').onclick = () => update({ screen: 'setup' });
$('rounds').onclick = () => update({ screen: 'history' });
$('finish').onclick = () => update({ screen: 'results' });
$('keypad').onclick = (event) => {
  const key = event.target.closest('button')?.dataset.key;
  if (!key) return;
  update({ game: key === 'next' ? g.next(state.game) : g.press(state.game, key) });
};
document.addEventListener('visibilitychange', keepAwake);

render();
keepAwake();
try { await navigator.serviceWorker?.register('sw.js'); } catch { /* An embedded page may refuse it; the app then needs a connection to open. */ }
