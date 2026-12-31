// The page: starts the battle, reads the keyboard, the buttons and the clan pickers, and keeps the name labels in place.
import * as THREE from '../../town/vendor/three.module.js';
import { Game, CLANS } from './game.js';

const $ = id => document.getElementById(id);
const canvas = $('view'), note = $('note'), help = $('help'), hint = $('hint'), fps = $('fps'), loading = $('loading'), labels = $('labels');
let game = null, noteUntil = 0, showFps = false, names = null;   // names: null = only on the roster

function say(text) { note.textContent = text; note.hidden = false; noteUntil = performance.now() + 3000; }
const press = (id, on) => $(id).setAttribute('aria-pressed', on ? 'true' : 'false');

const actions = {
  play: g => { g.togglePlay(); press('b-play', g.playing); },
  roster: g => { g.setMode(g.mode === 'roster' ? 'battle' : 'roster'); press('b-roster', g.mode === 'roster'); say(g.mode === 'roster' ? 'The roster: all 35 units, each showing its walk and attack in turn' : 'The battle'); },
  board: g => { if (g.mode === 'roster') g.viewRoster(); else g.viewBoard(); },
  close: g => g.viewClose(),
  names: () => { names = !(names ?? game.mode === 'roster'); press('b-names', names); },
  dusk: g => g.toggleDusk(), sound: g => g.toggleSound(), help: () => { help.hidden = !help.hidden; },
};
const keys = { KeyP: 'play', Enter: 'play', KeyT: 'roster', Digit1: 'board', Digit2: 'close', KeyL: 'names', KeyN: 'dusk', KeyM: 'sound', KeyH: 'help', F1: 'help' };

function onKey(e) {
  if (!game || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target instanceof HTMLElement && e.target.closest('#site-menu, .site-menu-panel, select')) return;
  game.sound.start();
  const k = e.code;
  if (k === 'Escape') { help.hidden = true; return; }
  if (keys[k]) { e.preventDefault(); if (!e.repeat) actions[keys[k]](game); return; }
  if (k === 'KeyF') { if (!e.repeat) { showFps = !showFps; fps.hidden = !showFps; } return; }
  if (k === 'Space') { e.preventDefault(); if (!e.repeat) game.togglePause(); return; }
  if (k === 'KeyR') { if (!e.repeat) location.reload(); return; }
  if (k.startsWith('Arrow')) e.preventDefault();
  game.rig.keys.add(k);
}

const pool = [], v = new THREE.Vector3();
function placeLabels() {
  const on = names ?? game.mode === 'roster', list = on ? game.shown() : [], r = canvas.getBoundingClientRect();
  while (pool.length < list.length) { const d = document.createElement('div'); d.className = 'label'; labels.append(d); pool.push(d); }
  pool.forEach((d, i) => {
    const u = list[i]; if (!u) { d.hidden = true; return; }
    v.set(u.pos.x, u.horse ? 2.5 : 2.05 * u.scale + (u.def.kit === 'pike' ? 0.1 : 0), u.pos.z).project(game.camera);
    d.hidden = v.z > 1; if (d.textContent !== u.name) d.textContent = u.name;
    d.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2 * r.width).toFixed(1)}px, ${((1 - v.y) / 2 * r.height).toFixed(1)}px)`;
  });
}

async function start() {
  const pick = [$('clan-left'), $('clan-right')];
  pick.forEach((s, i) => { for (const c of CLANS) s.add(new Option(c.name, c.id)); s.value = i === 0 ? 'ly' : 'red'; });
  try {
    game = await Game.create(canvas, { left: pick[0].value, right: pick[1].value, progress: t => { $('loading-text').textContent = t; } });
  } catch (err) { console.error(err); $('loading-text').textContent = 'The battle could not be started: ' + err.message; return; }
  window.battle = game;   // for looking round in the console
  game.onNote = say;
  loading.hidden = true; hint.hidden = false;
  // on screen the left-hand squad is the one at +x (side 0)
  pick.forEach((s, i) => s.addEventListener('change', () => { game.sound.start(); game.setClan(i, s.value); s.blur(); }));

  addEventListener('keydown', onKey);
  addEventListener('keyup', e => game.rig.keys.delete(e.code));
  addEventListener('blur', () => game.rig.keys.clear());
  addEventListener('resize', () => game.stage.resize());
  canvas.addEventListener('pointerdown', () => { game.sound.start(); if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur(); });
  for (const b of document.querySelectorAll('[data-do]')) b.addEventListener('click', () => { game.sound.start(); actions[b.dataset.do](game); b.blur(); });
  help.addEventListener('click', () => { help.hidden = true; });

  let last = performance.now();
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
  const frame = now => {
    game.frame((now - last) / 1000); last = now;
    placeLabels();
    if (!note.hidden && now > noteUntil) { if (game.paused) note.textContent = 'Paused'; else note.hidden = true; }
    if (showFps) fps.textContent = `${game.fps.toFixed(0)} fps`;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  say('Ly Dragon against Red Dragon');
}
start();
