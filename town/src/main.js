// The page: starts the town, reads the keyboard and the buttons, and keeps the small panels up to date.
import { Game } from './game.js';

const $ = id => document.getElementById(id);
const canvas = $('view'), note = $('note'), help = $('help'), hint = $('hint'), fps = $('fps'), loading = $('loading');
let game = null, noteUntil = 0, showFps = false;

function say(text) { note.textContent = text; note.hidden = false; noteUntil = performance.now() + 3500; }
function setHelp(on) { help.hidden = !on; }

// The building style: timber-framed European houses; ?style=halls tries the East Asian halls instead.
const STYLE = new URLSearchParams(location.search).get('style') === 'halls' ? 'halls' : 'houses';
const actions = {
  toggleStyle: () => { const u = new URL(location.href); if (STYLE === 'halls') u.searchParams.delete('style'); else u.searchParams.set('style', 'halls'); location.href = u.href; },
  viewDuel: g => g.viewDuel(), viewTown: g => g.viewTown(), viewFollow: g => g.viewFollow(), viewSupper: g => g.viewSupper(),
  viewSquare: g => g.viewQuarter('square'), viewStreet: g => g.viewQuarter('street'), viewFestival: g => g.viewQuarter('festival'),
  toggleWalk: g => g.toggleWalk(), toggleDusk: g => g.toggleDusk(), togglePaint: g => { g.togglePaint(); document.getElementById('b-paint').setAttribute('aria-pressed', g.stage.painting ? 'true' : 'false'); }, toggleSound: g => { g.toggleSound(); document.getElementById('b-sound').setAttribute('aria-pressed', g.sound.muted ? 'false' : 'true'); }, help: () => setHelp(help.hidden),
};
const keys = {
  Digit1: 'viewDuel', Numpad1: 'viewDuel', Digit2: 'viewTown', Numpad2: 'viewTown', Digit3: 'viewFollow', Numpad3: 'viewFollow', Digit4: 'viewSupper', Numpad4: 'viewSupper',
  Digit5: 'viewSquare', Numpad5: 'viewSquare', Digit6: 'viewStreet', Numpad6: 'viewStreet', Digit7: 'viewFestival', Numpad7: 'viewFestival',
  Tab: 'toggleWalk', KeyN: 'toggleDusk', KeyP: 'togglePaint', KeyM: 'toggleSound', KeyH: 'help', F1: 'help',
};

function onKey(e) {
  if (!game || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target instanceof HTMLElement && e.target.closest('#site-menu, .site-menu-panel')) return;   // the page menu handles its own keys
  game.sound.start();
  const k = e.code;
  if (k === 'Escape') { setHelp(false); return; }
  if (keys[k]) { e.preventDefault(); if (!e.repeat) actions[keys[k]](game); return; }
  if (k === 'KeyC') { if (!e.repeat) game.nextCharacter(); return; }
  if (k === 'KeyF') { if (!e.repeat) { showFps = !showFps; fps.hidden = !showFps; } return; }
  if (k === 'Space') { e.preventDefault(); if (!e.repeat) game.togglePause(); return; }
  if (k === 'KeyR') { if (!e.repeat) location.reload(); return; }
  if (k.startsWith('Arrow')) e.preventDefault();
  game.rig.keys.add(k);
}

async function start() {
  try {
    document.getElementById('b-style').textContent = STYLE === 'halls' ? 'Houses' : 'Halls';
    game = await Game.create(canvas, { style: STYLE, painted: new URLSearchParams(location.search).get('tex') !== 'plain', progress: t => { $('loading-text').textContent = t; } });
  } catch (err) {
    console.error(err); $('loading-text').textContent = 'The town could not be started: ' + err.message; return;
  }
  window.town = game;   // for looking round in the console
  game.onNote = say;
  loading.hidden = true; hint.hidden = false;

  addEventListener('keydown', onKey);
  addEventListener('keyup', e => game.rig.keys.delete(e.code));
  addEventListener('blur', () => game.rig.keys.clear());
  addEventListener('resize', () => game.stage.resize());
  canvas.addEventListener('pointerdown', () => { game.sound.start(); if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur(); });
  for (const b of document.querySelectorAll('[data-do]')) b.addEventListener('click', () => { game.sound.start(); actions[b.dataset.do](game); b.blur(); });
  help.addEventListener('click', () => setHelp(false));
  document.addEventListener('visibilitychange', () => { last = performance.now(); });

  let last = performance.now(), shown = '';
  const frame = now => {
    game.frame((now - last) / 1000); last = now;
    if (!note.hidden && now > noteUntil) { if (game.paused) note.textContent = 'Paused'; else note.hidden = true; }
    const h = game.player.active ? 'WASD walk · Shift hurry · drag or Q E look · C character · Tab leave · H help' : 'H help · Tab walk about · 1 duel · 2 town · 3 follow · 4 supper · 5 square · 6 street · 7 festival · N dusk · P paint';
    if (h !== shown) hint.textContent = shown = h;
    if (showFps) fps.textContent = `${game.fps.toFixed(0)} fps · ${game.sim.people.length} folk`;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  say('Late afternoon in the market town');
}
start();
