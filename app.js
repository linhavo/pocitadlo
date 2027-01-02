import * as g from './game.js';
import * as s from './session.js';
import { createDrum, drop } from './drum.js';
import { resultsImage } from './image.js';

// The key keeps the app's first name, because renaming it would lose saved games.
const STORE = 'skore';
const $ = (id) => document.getElementById(id);

// The colors a player can have. The keys are stored with the games.
const COLORS = {
  red: ['červená', '#d93636'],
  blue: ['modrá', '#2f6fde'],
  green: ['zelená', '#2f9e4f'],
  yellow: ['žlutá', '#f2c21a'],
  orange: ['oranžová', '#f07f1b'],
  purple: ['fialová', '#8e4fc9'],
  black: ['černá', '#1c1c1c'],
  white: ['bílá', '#ffffff'],
};

const SCREENS = { setup: renderSetup, draw: renderDraw, game: renderGame, history: renderHistory, results: renderResults, games: renderGames };

// The session plus screen, the id of the visible <main>. notSaved: whether the last save failed.
let state = load() ?? { ...s.EMPTY, screen: 'setup' };
let notSaved = false;
// The states before the latest steps in the game. A reload forgets them.
let undoable = [];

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

// Does a step in the game that Undo can take back.
function step(change) {
  const before = state;
  update(change);
  if (JSON.stringify(state) === JSON.stringify(before)) return;
  undoable.push(before);
  $('undo').disabled = false;
}

function undo() {
  if (undoable.length > 0) update(undoable.pop());
}

// Changes who plays or when the game ends. Older steps would bring the previous players back, so they are forgotten.
function setUp(change) {
  undoable = [];
  update(change);
}

// Takes over what another tab stored, so this tab never saves an older state over it.
function sync() {
  keepAwake();
  // After a failed save, this tab holds the only copy of the newest scores.
  const stored = notSaved ? null : load();
  if (!stored || JSON.stringify(stored) === JSON.stringify(state)) return;
  state = stored;
  undoable = [];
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
  if (shown !== null && shown !== state.screen) shownAt = performance.now();
  shown = state.screen;
  syncHistory();
}

// The second tap of a double tap would press a button of the screen that has just appeared.
const DOUBLE_TAP_MS = 400;
let shown = null;
let shownAt = -Infinity;
function ignoreDoubleTap(event) {
  // A click without a pointer (detail 0) comes from a keyboard.
  const byPointer = event.type === 'pointerdown' || event.detail > 0;
  if (!byPointer || performance.now() - shownAt > DOUBLE_TAP_MS) return;
  event.preventDefault();
  event.stopPropagation();
}

// How many times Back can be pressed before it leaves the app.
function depth({ screen, game, gamesFrom }) {
  if (screen === 'games') return gamesFrom === 'results' ? 3 : 1;
  if (screen === 'draw') return 1;
  if (screen === 'game') return g.isCorrecting(game) ? 2 : 1;
  return screen === 'setup' ? 0 : 2;
}

// Keeps as many entries in the browser history as the screen is deep, so that the Back button of the phone works.
let leaving = false;
function syncHistory() {
  // The browser goes back with a delay and popstate then calls this again.
  if (leaving) return;
  const entries = history.state?.depth ?? 0;
  const wanted = depth(state);
  for (let i = entries + 1; i <= wanted; i += 1) history.pushState({ depth: i }, '');
  if (entries <= wanted) return;
  leaving = true;
  history.go(wanted - entries);
}

function goBack() {
  const { screen, game, gamesFrom } = state;
  if (screen === 'games') return update({ screen: gamesFrom ?? 'setup' });
  if (screen === 'draw') return update({ screen: 'setup' });
  if (screen !== 'game') return play();
  if (g.isCorrecting(game)) return cancel();
  return update({ screen: 'setup' });
}

function onPopState() {
  const own = leaving;
  leaving = false;
  if (!own && depth(state) > (history.state?.depth ?? 0)) goBack();
  else syncHistory();
}

function renderSetup() {
  const { game, known } = state;
  $('players').replaceChildren(...game.players.map((name, i) => {
    const field = el('input', { value: name, maxLength: 20, autocomplete: 'off', autocapitalize: 'words', enterKeyHint: 'done' });
    field.setAttribute('aria-label', `Přejmenovat: ${name}`);
    field.onchange = () => rename(name, field.value.trim());
    field.onkeydown = (event) => { if (event.key === 'Enter') field.blur(); };
    const up = iconButton('↑', `Posunout výš: ${name}`, () => setUp(s.movePlayerUp(state, name)));
    const remove = iconButton('✕', `Odebrat: ${name}`, () => setUp(s.removePlayer(state, name)));
    return el('li', {}, colorPicker(name), field, ...(i > 0 ? [up] : []), remove);
  }));
  $('known').replaceChildren(...known.filter((name) => !game.players.includes(name)).map((name) =>
    el('button', { type: 'button', textContent: `+ ${name}`, onclick: () => addPlayer(name) })));
  // Rewrites a field only when it differs, so that typing is not disturbed.
  for (const end of ['limit', 'target']) {
    if (Number($(end).value) !== (game[end] ?? 0)) $(end).value = game[end] ?? '';
  }
  // The draw is for a new game, because a game with scores already has its colors.
  $('draw-colors').hidden = game.players.length === 0 || g.hasScores(game);
  $('start').disabled = game.players.length === 0 && $('name').value.trim() === '';
  $('start').textContent = g.hasScores(game) ? 'Pokračovat ve hře' : 'Hrát';
}

// The draw on the screen. colors: what each player got so far, run: marks one run of the draw, null before it starts.
const NO_DRAW = { colors: {}, run: null };
let draw = NO_DRAW;
const drum = createDrum($('drum'));

const offeredColors = () => Object.keys(COLORS).filter((color) => !state.unusedColors.includes(color));
const undrawn = () => state.game.players.filter((name) => !Object.hasOwn(draw.colors, name));
const colorsToDraw = () => g.colorsLeft(offeredColors(), Object.values(draw.colors));
const fillDrum = () => drum.fill(colorsToDraw().map((color) => COLORS[color][1]));

function renderDraw() {
  const offered = offeredColors();
  const started = draw.run !== null;
  $('offered').replaceChildren(...Object.entries(COLORS).map(([key, [label, css]]) => {
    const toggle = el('button', { type: 'button', ariaLabel: label, ariaPressed: String(offered.includes(key)), disabled: started });
    toggle.style.setProperty('--color', css);
    toggle.onclick = () => toggleColor(key);
    return toggle;
  }));
  if (!started) fillDrum();
  $('drawing').replaceChildren(...state.game.players.map((name) => {
    const color = COLORS[draw.colors[name]];
    const slot = el('span', { className: color ? 'slot ball' : 'slot' });
    if (color) slot.style.setProperty('--color', color[1]);
    return el('li', {}, slot, el('span', { className: 'name', textContent: name }), el('span', { textContent: color?.[0] ?? '' }));
  }));
  $('draw-all').disabled = offered.length === 0 || (started && undrawn().length > 0);
  $('draw-all').textContent = drawLabel();
}

function drawLabel() {
  const [name] = undrawn();
  if (name === undefined) return 'Hrát';
  return draw.run ? `Losuje: ${name}` : 'Losovat';
}

function toggleColor(color) {
  const { unusedColors } = state;
  const others = unusedColors.filter((other) => other !== color);
  const place = Object.keys(COLORS).indexOf(color);
  update({ unusedColors: others.length < unusedColors.length ? others : [...others, color] });
  // The buttons are new elements, so a keyboard user would lose their place.
  $('offered').children[place].focus();
}

// How long the balls tumble before the first one falls and between the others, and how long a fall takes.
const MIX_MS = 2500;
const MIX_AGAIN_MS = 600;
const DROP_MS = 1100;

// Mixes the balls and drops one to each player in turn. Stops when the player leaves the screen.
async function drawAll() {
  const run = {};
  draw = { colors: {}, run };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms) => new Promise((done) => setTimeout(done, calm ? 0 : ms));
  const isOpen = () => draw.run === run && state.screen === 'draw';
  renderDraw();
  if (!calm) drum.mix();
  await wait(MIX_MS);
  while (isOpen() && undrawn().length > 0) {
    await dropBall(undrawn()[0], calm ? 0 : DROP_MS, isOpen);
    if (isOpen() && undrawn().length > 0) await wait(MIX_AGAIN_MS);
  }
  // Another run may already use the drum.
  if (draw.run === run) drum.stop();
  // The game gets the colors all at once, so leaving in the middle keeps the previous ones.
  if (isOpen()) setUp({ game: { ...state.game, colors: { ...state.game.colors, ...draw.colors } } });
}

// Draws a color for the player and shows its ball fall to their name.
async function dropBall(name, duration, isOpen) {
  const colors = colorsToDraw();
  const color = colors[Math.floor(Math.random() * colors.length)];
  // All colors are taken, so they go back for the other players.
  if (drum.isEmpty()) fillDrum();
  const row = $('drawing').children[state.game.players.indexOf(name)];
  row.scrollIntoView({ block: 'nearest' });
  const ball = drum.release(COLORS[color][1]);
  await drop(ball, $('drum'), row.querySelector('.slot'), duration);
  ball.remove();
  if (!isOpen()) return;
  draw = { ...draw, colors: { ...draw.colors, [name]: color } };
  $('drawn').textContent = `${name}: ${COLORS[color][0]}`;
  const { scrollTop } = $('drawing');
  renderDraw();
  $('drawing').scrollTop = scrollTop;
}

// Words that only a screen reader gets.
const spoken = (textContent) => el('span', { className: 'spoken', textContent });

function colorPicker(name) {
  const color = g.colorOf(state.game, name) ?? '';
  const options = Object.entries(COLORS).map(([key, [label]]) => el('option', { value: key, textContent: label }));
  const picker = el('select', { className: color ? 'color' : 'color none' }, el('option', { value: '', textContent: 'bez barvy' }), ...options);
  picker.value = color;
  picker.style.setProperty('--color', COLORS[color]?.[1] ?? 'var(--bg)');
  picker.setAttribute('aria-label', `Barva: ${name}`);
  picker.onchange = () => setUp({ game: g.setColor(state.game, name, picker.value) });
  return picker;
}

// The color of a player as a dot; nothing when they have none.
function colorDot(game, name) {
  const color = COLORS[g.colorOf(game, name)];
  if (!color) return [];
  const dot = el('span', { className: 'dot', role: 'img', ariaLabel: color[0] });
  dot.style.setProperty('--color', color[1]);
  return [dot];
}

function iconButton(textContent, label, onclick) {
  const button = el('button', { type: 'button', textContent, onclick });
  button.setAttribute('aria-label', label);
  return button;
}

function roundTitle(game) {
  const { round, limit } = game;
  const number = round + 1;
  if (g.isCorrecting(game)) return `Oprava: ${number}. kolo`;
  return number <= limit ? `Kolo ${number}/${limit}` : `${number}. kolo`;
}

function renderGame() {
  const { game } = state;
  $('round').textContent = roundTitle(game);
  const correcting = g.isCorrecting(game);
  document.querySelector('#game header').className = correcting ? 'correcting' : '';
  for (const id of ['rounds', 'menu', 'finish']) $(id).hidden = correcting;
  $('cancel').hidden = !correcting;
  // Rewrites the label only when it differs, because a change under the finger can make a phone drop the tap.
  const label = correcting ? 'Uložit' : 'Další';
  const next = document.querySelector('[data-key=next]');
  if (next.textContent !== label) next.textContent = label;
  $('rounds').disabled = !g.hasScores(game);
  $('finish').disabled = !g.hasScores(game);
  $('undo').disabled = undoable.length === 0;
  const focused = [...$('scores').children].findIndex((item) => item.contains(document.activeElement));
  $('scores').replaceChildren(...g.rows(game).map(({ name, text, total, leads, selected }, i) => {
    const row = el('button', { type: 'button', className: leads ? 'row leads' : 'row' },
      ...colorDot(game, name),
      el('span', { className: 'name', textContent: leads ? `👑 ${name}` : name }),
      spoken('toto kolo'),
      el('span', { className: 'cell', textContent: minus(text) || '·' }),
      spoken('celkem'),
      el('span', { className: 'total', textContent: minus(total) }));
    if (selected) row.setAttribute('aria-current', 'true');
    row.onclick = () => step({ game: g.showRound(game, game.round, i) });
    return el('li', {}, row);
  }));
  // The rows are new elements, so a keyboard user would lose their place.
  $('scores').children[focused]?.firstChild.focus();
  $('scores').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
}

function renderHistory() {
  $('history-table').replaceChildren(roundsTable(state.game, editButton));
}

// Opens a score of the current game for correction.
function editButton(text, round, player) {
  const edit = el('button', { type: 'button', textContent: text });
  edit.setAttribute('aria-label', `${round + 1}. kolo, ${state.game.players[player]}: ${text}`);
  edit.onclick = () => step({ game: g.showRound(state.game, round, player), screen: 'game' });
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

const placeText = (place) => (place === 1 ? '👑' : `${place}.`);

function standingRows(game) {
  return g.standings(game).map(({ name, total, place }) =>
    el('li', { className: place === 1 ? 'row leads' : 'row' },
      el('span', { className: 'place', textContent: placeText(place) }),
      ...colorDot(game, name),
      el('span', { className: 'name', textContent: name }),
      el('span', { className: 'total', textContent: minus(total) })));
}

function renderGames() {
  $('games-list').replaceChildren(...state.games.map((game) => el('details', {},
    el('summary', {},
      el('span', { className: 'name' }, `👑 ${g.leaders(game).join(', ')}`,
        el('small', { textContent: g.standings(game).map(({ name, total }) => `${name} ${minus(total)}`).join(' · ') })),
      el('time', { textContent: finishedText(game) })),
    el('ol', {}, ...standingRows(game)),
    el('div', { className: 'scroll' }, roundsTable({ ...game, players: g.everyone(game) }, (text) => text)),
    el('button', { type: 'button', className: 'share', textContent: 'Sdílet obrázek', onclick: () => shareResults(game) }))));
}

const finishedText = ({ finished }) => new Date(finished).toLocaleString('cs', { dateStyle: 'medium', timeStyle: 'short' });

// Opens the share menu of the phone with a picture of the results. A browser that cannot share files downloads it.
async function shareResults(game) {
  const rows = g.standings(game).map(({ name, total, place }) => (
    { place: placeText(place), name, total: minus(total), color: COLORS[g.colorOf(game, name)]?.[1], leads: place === 1 }));
  const picture = await resultsImage('Výsledky', finishedText(game), rows);
  const file = new File([picture], 'pocitadlo-vysledky.png', { type: picture.type });
  if (!navigator.canShare?.({ files: [file] })) return download(file);
  try {
    await navigator.share({ files: [file] });
  } catch (error) {
    // AbortError means that the user closed the share menu.
    if (error.name !== 'AbortError') download(file);
  }
}

function download(file) {
  const href = URL.createObjectURL(file);
  el('a', { href, download: file.name }).click();
  // The browser still reads the file after the click.
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}

// Adds a player; tells why when the name already plays. Returns whether the name was added.
function addPlayer(name) {
  const changed = s.addPlayer(state, name);
  const added = changed !== state;
  setUp(changed);
  $('name-taken').textContent = name && !added ? `${name} už hraje.` : '';
  $('players').lastElementChild?.scrollIntoView({ block: 'nearest' });
  return added;
}

function rename(from, to) {
  const changed = s.renamePlayer(state, from, to);
  const refused = changed === state && to && to !== from;
  setUp(changed);
  $('name-taken').textContent = refused ? `Jméno ${to} už ve hře je.` : '';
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

// A name that is typed but not added yet plays too.
function addTyped() {
  const typed = $('name').value.trim();
  // Adding forgets the undo steps, so without a name Undo can still take back Nová hra.
  if (typed) addPlayer(typed);
  $('name').value = '';
  $('name-taken').textContent = '';
}

const play = () => update({ ...s.play(state, Date.now()), screen: 'game' });
const cancel = () => step({ game: g.cancelCorrection(state.game) });

$('add').onsubmit = (event) => {
  event.preventDefault();
  if (addPlayer($('name').value.trim())) $('name').value = '';
  $('name').focus();
};
$('name').oninput = () => {
  $('name-taken').textContent = '';
  renderSetup();
};
$('limit').oninput = () => setUp({ game: g.setLimit(state.game, Number($('limit').value)) });
$('target').oninput = () => setUp({ game: g.setTarget(state.game, Number($('target').value)) });
$('start').onclick = () => {
  addTyped();
  if (state.game.players.length > 0) play();
};
$('draw-colors').onclick = () => {
  addTyped();
  draw = NO_DRAW;
  drum.stop();
  $('drawn').textContent = '';
  update({ screen: 'draw' });
};
$('draw-all').onclick = () => (undrawn().length > 0 ? drawAll() : play());
$('draw-back').onclick = goBack;
$('share').onclick = () => shareResults({ ...state.game, finished: state.finished ?? Date.now() });
for (const back of document.querySelectorAll('.back')) back.onclick = play;
$('again').onclick = () => {
  // The finished game is saved first, so new colors and players apply only to the next game.
  step({ ...s.newGame(state, Date.now()), screen: 'setup' });
  // Asks the browser not to clear the saved games when it runs low on space.
  navigator.storage?.persist?.().catch(() => {});
};
// gamesFrom: the screen that opened the finished games, so that Zpět returns there.
for (const past of document.querySelectorAll('.past')) past.onclick = () => update({ screen: 'games', gamesFrom: state.screen });
$('games-back').onclick = goBack;
$('menu').onclick = () => update({ screen: 'setup' });
$('rounds').onclick = () => update({ screen: 'history' });
const finish = () => update({ ...s.finish(state, Date.now()), screen: 'results' });
$('finish').onclick = finish;
$('cancel').onclick = cancel;
$('undo').onclick = undo;
function pressKey(key) {
  if (key) step({ game: key === 'next' ? g.next(state.game) : g.press(state.game, key) });
}
const keyOf = (event) => event.target.closest('button')?.dataset.key;
// Keys react when a finger lands, because a click waits for it to lift and gets lost when two quick taps overlap.
let endsOnLift = false;
$('keypad').onpointerdown = (event) => {
  if (event.button !== 0) return;
  const key = keyOf(event);
  pressKey(key);
  endsOnLift = key === 'next' && g.isOver(state.game);
};
// The results wait for the finger to lift, or it would tap the button that appears under it.
// A click is not enough, because a phone sends none when the finger slides.
function onLift() {
  if (endsOnLift) finish();
  endsOnLift = false;
}
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, onLift);
$('keypad').onclick = (event) => {
  // A click without a pointer (detail 0) comes from a keyboard.
  if (event.detail !== 0) return;
  const key = keyOf(event);
  pressKey(key);
  if (key === 'next' && g.isOver(state.game)) finish();
};
// The keys of a physical keyboard. Enter on a focused button presses that button instead.
const KEYBOARD = { Backspace: 'back', '-': 'sign', Enter: 'next' };
document.addEventListener('keydown', (event) => {
  if (state.screen !== 'game' || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'Enter' && (event.repeat || event.target.closest('button'))) return;
  const key = /^\d$/.test(event.key) ? event.key : KEYBOARD[event.key];
  pressKey(key);
  if (key === 'next' && g.isOver(state.game)) finish();
});
for (const type of ['pointerdown', 'click']) window.addEventListener(type, ignoreDoubleTap, { capture: true });
window.addEventListener('popstate', onPopState);
// The storage event covers a tab that is open, visibilitychange one that slept through the event.
window.addEventListener('storage', sync);
document.addEventListener('visibilitychange', sync);

render();
try { await navigator.serviceWorker?.register('sw.js'); } catch { /* An embedded page may refuse it; the app then needs a connection to open. */ }
