// The page: starts the battle, reads the keyboard, the buttons and the clan pickers, and keeps the name labels in place.
import * as THREE from '../../town/vendor/three.module.js';
import { Game, CLANS } from './game.js';

const $ = id => document.getElementById(id);
const canvas = $('view'), note = $('note'), help = $('help'), hint = $('hint'), fps = $('fps'), loading = $('loading'), labels = $('labels');
const panel = $('squads'), ghost = $('ghost');
let game = null, noteUntil = 0, showFps = false, names = null;   // names: null = only on the roster
let drag = null;   // { unit, from: 'board' | 'panel', moved, x, y, tile }

function say(text) { note.textContent = text; note.hidden = false; noteUntil = performance.now() + 3000; }
const press = (id, on) => $(id).setAttribute('aria-pressed', on ? 'true' : 'false');

const actions = {
  start: g => g.start(), pause: g => g.pause(), stop: g => g.stop(),
  startPause: g => { if (g.fight === 'running') g.pause(); else g.start(); },
  roster: g => { if (drag) dragEnd(null, true); g.setMode(g.mode === 'roster' ? 'battle' : 'roster'); press('b-roster', g.mode === 'roster'); say(g.mode === 'roster' ? 'The roster: all 35 units, each showing its walk and attack in turn' : 'The battle'); },
  board: g => { if (g.mode === 'roster') g.viewRoster(); else g.viewBoard(); },
  close: g => g.viewClose(),
  names: () => { names = !(names ?? game.mode === 'roster'); press('b-names', names); },
  dusk: g => g.toggleDusk(), sound: g => g.toggleSound(), help: () => { help.hidden = !help.hidden; },
};
const keys = { KeyP: 'startPause', Enter: 'startPause', Space: 'startPause', KeyX: 'stop', KeyT: 'roster', Digit1: 'board', Digit2: 'close', KeyL: 'names', KeyN: 'dusk', KeyM: 'sound', KeyH: 'help', F1: 'help' };

function onKey(e) {
  if (!game || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target instanceof HTMLElement && e.target.closest('#site-menu, .site-menu-panel, select, #squads')) return;
  game.sound.start();
  const k = e.code;
  if (k === 'Escape') { help.hidden = true; return; }
  if (keys[k]) { e.preventDefault(); if (!e.repeat) actions[keys[k]](game); return; }
  if (k === 'KeyF') { if (!e.repeat) { showFps = !showFps; fps.hidden = !showFps; } return; }
  if (k === 'KeyR') { if (!e.repeat) location.reload(); return; }
  if (k.startsWith('Arrow')) e.preventDefault();
  game.rig.keys.add(k);
}

// ---------- the squads panel ----------
const ROLE = u => u.name.replace(/^\S+ Dragon /, '');
/** Draws the panel from the game: who is on the board, who is not, and what the fight is doing. */
function drawPanel() {
  const g = game, battle = g.mode === 'battle';
  panel.hidden = !battle;
  press('b-start', g.fight === 'running'); press('b-pause', g.fight === 'paused'); press('b-stop', g.fight === 'stopped');
  for (const id of ['b-start', 'b-pause', 'b-stop']) $(id).disabled = !battle;
  $('b-pause').disabled = !battle || g.fight !== 'running';
  if (!battle) return;
  for (const side of [0, 1]) {
    const clan = CLANS.find(c => c.id === g.clan[side]), units = g.clanUnits(side), on = units.filter(u => u.cell).length;
    $('squads-name-' + side).textContent = `${side === 0 ? 'Left' : 'Right'} · ${clan.name} · ${on} of 7`;
    const box = $('chips-' + side);
    while (box.children.length < units.length) { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; box.append(b); }
    units.forEach((u, i) => {
      const b = box.children[i]; b.unit = u; b.textContent = ROLE(u); b.classList.toggle('on', !!u.cell); b.disabled = !g.canArrange;
      b.setAttribute('aria-pressed', u.cell ? 'true' : 'false'); b.title = g.canArrange ? (u.cell ? `${u.name}: on the board. Click to take it off, or drag it to a tile` : `${u.name}: off the board. Click or drag it onto a tile`) : 'Stop the fight to change the squads';
    });
  }
  $('squads-tip').textContent = g.canArrange ? 'Drag a unit onto a tile of its board, or off the board to take it out.' : 'Stop the fight to change the squads.';
}
function clickChip(u) {
  if (!game.canArrange) return;
  if (u.cell) game.remove(u); else { const t = game.freeTile(u); if (t) game.place(u, t.col, t.row); else say('That board is full'); }
}
/** The tile a drag is over, if the dragged unit may stand there. */
function dropTile(x, y, unit = drag.unit) {
  if (document.elementFromPoint(x, y) !== canvas) return { tile: null, ok: false, off: true };
  const tile = game.tileAt(game.groundAt(x, y));
  return { tile, ok: !!tile && tile.side === unit.side, off: !tile };
}
function dragMove(e) {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
  if (!game.canArrange) { dragEnd(e, true); return; }
  drag.moved = true; e.preventDefault();
  const d = dropTile(e.clientX, e.clientY); game.markTile(d.tile, d.ok);
  ghost.hidden = false; ghost.textContent = drag.unit.name + (d.ok ? (game.unitOn(d.tile.side, d.tile.col, d.tile.row) && game.unitOn(d.tile.side, d.tile.col, d.tile.row) !== drag.unit ? ' · swap' : '') : d.tile ? ' · not its board' : drag.from === 'board' ? ' · take off the board' : '');
  ghost.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 12}px)`;
  if (drag.from === 'board') { const p = game.groundAt(e.clientX, e.clientY); if (p && document.elementFromPoint(e.clientX, e.clientY) === canvas) drag.unit.carry(p); }
}
function dragEnd(e, cancel = false) {
  if (!drag || (e && e.pointerId !== drag.id)) return;
  const d = drag, u = d.unit; drag = null; ghost.hidden = true; game.markTile(null); canvas.style.cursor = '';
  removeEventListener('pointermove', dragMove, true); removeEventListener('pointerup', dragEnd, true); removeEventListener('pointercancel', dragCancel, true);
  if (!d.moved) { if (d.from === 'panel' && !cancel) clickChip(u); return; }
  const back = () => { if (u.cell) game.stand(u); };
  if (cancel || !game.canArrange) { back(); return; }
  const t = dropTile(e.clientX, e.clientY, u);
  if (t.ok) game.place(u, t.tile.col, t.tile.row);
  else if (t.off && d.from === 'board') { game.remove(u); say(`${u.name} leaves the board`); }
  else { back(); if (t.tile) say('A unit can only stand on its own side'); }
}
function dragCancel(e) { dragEnd(e, true); }
function dragStart(e, unit, from) {
  drag = { unit, from, id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  addEventListener('pointermove', dragMove, true); addEventListener('pointerup', dragEnd, true); addEventListener('pointercancel', dragCancel, true);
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

function foldPanel(open) { $('squads-body').hidden = !open; $('squads-fold').setAttribute('aria-expanded', open ? 'true' : 'false'); }

async function start() {
  const pick = [$('clan-left'), $('clan-right')];
  pick.forEach((s, i) => { for (const c of CLANS) s.add(new Option(c.name, c.id)); s.value = i === 0 ? 'ly' : 'red'; });
  try {
    game = await Game.create(canvas, { left: pick[0].value, right: pick[1].value, progress: t => { $('loading-text').textContent = t; } });
  } catch (err) { console.error(err); $('loading-text').textContent = 'The battle could not be started: ' + err.message; return; }
  window.battle = game;   // for looking round in the console
  game.onNote = say; game.onChange = drawPanel; drawPanel();
  loading.hidden = true; hint.hidden = false;
  // on screen the left-hand squad is the one at +x (side 0)
  pick.forEach((s, i) => s.addEventListener('change', () => { game.sound.start(); game.setClan(i, s.value); s.blur(); }));

  addEventListener('keydown', onKey);
  addEventListener('keyup', e => game.rig.keys.delete(e.code));
  addEventListener('blur', () => game.rig.keys.clear());
  addEventListener('resize', () => game.stage.resize());
  // a press on a unit picks it up (while the fight is stopped); anywhere else the press moves the camera as before
  addEventListener('pointerdown', e => {
    if (e.target !== canvas || drag || e.button > 0 || !game.canArrange || !e.isPrimary) return;
    const u = game.unitAtScreen(e.clientX, e.clientY); if (!u) return;
    e.stopPropagation(); game.sound.start(); canvas.style.cursor = 'grabbing'; dragStart(e, u, 'board');
  }, true);
  canvas.addEventListener('pointermove', e => { if (!drag && e.pointerType === 'mouse' && !e.buttons) canvas.style.cursor = game.canArrange && game.unitAtScreen(e.clientX, e.clientY) ? 'pointer' : ''; });
  panel.addEventListener('pointerdown', e => { const b = e.target.closest('.chip'); if (!b || drag || e.button > 0) return; game.sound.start(); if (!game.canArrange) { say('Stop the fight to change the squads'); return; } e.preventDefault(); dragStart(e, b.unit, 'panel'); });
  panel.addEventListener('keydown', e => { const b = e.target.closest('.chip'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); clickChip(b.unit); } });
  $('squads-fold').addEventListener('click', () => foldPanel($('squads-body').hidden));
  canvas.addEventListener('pointerdown', () => { game.sound.start(); if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur(); });
  for (const b of document.querySelectorAll('[data-do]')) b.addEventListener('click', () => { game.sound.start(); actions[b.dataset.do](game); b.blur(); });
  help.addEventListener('click', () => { help.hidden = true; });

  let last = performance.now();
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
  const frame = now => {
    game.frame((now - last) / 1000); last = now;
    placeLabels();
    if (!note.hidden && now > noteUntil) { if (game.fight === 'paused') note.textContent = 'Paused'; else note.hidden = true; }
    if (showFps) fps.textContent = `${game.fps.toFixed(0)} fps`;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  say('Arrange the squads, then press Start');
}
start();
