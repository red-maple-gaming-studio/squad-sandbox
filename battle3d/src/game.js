// Clan Battle 3D: puts the field, the two squads and the roster together, runs the turns and draws a frame.
import * as THREE from '../../town/vendor/three.module.js';
import { V3, Q, smooth, lerpU } from '../../town/src/core/umath.js';
import { Stage } from '../../town/src/render/stage.js';
import { CameraRig } from '../../town/src/view/camera.js';
import { loadCharacterAssets } from '../../town/src/people/assets.js';
import { Crowd } from '../../town/src/people/crowd.js';
import { Particles } from '../../town/src/fx/particles.js';
import { createSound } from '../../town/src/fx/sound.js';
import { buildBoard, cellAt, CELL, FRONT, ROSTER_Z, ROSTER_DX, ROSTER_DZ } from './board.js';
import { UNITS, CLANS, ROLES } from './roster.js';
import { Unit } from './unit.js';

// The view is close to a flat, isometric one: a very long lens from far away, looking down at a fixed angle, so the
// tiles stay square-on and no sky shows. The camera rig keeps working in the town's distances; LENS is how many
// times further away (and narrower) the real camera is.
const LENS = 3.4, PITCH = 38;
const tint = (a, b, t) => new THREE.Color(lerpU(a[0], b[0], t), lerpU(a[1], b[1], t), lerpU(a[2], b[2], t)).convertSRGBToLinear();
/** The town's stage with the yard's own light: a low warm sun with a cool fill by day, lamplight on deep blue at dusk. */
class YardStage extends Stage {
  apply(time, focus = { x: 0, z: 0 }, dist = 150) {
    super.apply(time, focus, dist);
    const d = smooth(this.dusk), toSun = Q.euler(lerpU(25, 16, d), lerpU(232, 250, d), 0).rot(V3.forward).neg();
    this.sun.position.set(focus.x + toSun.x * 300, toSun.y * 300, focus.z + toSun.z * 300);
    this.sun.color.copy(tint([1.42, 1.1, 0.72], [0.36, 0.46, 0.8], d)); this.sun.intensity = lerpU(3.0, 1.5, d);
    this.sun.shadow.radius = 4; this.sun.shadow.intensity = lerpU(0.8, 0.6, d);
    this.hemi.color.copy(tint([0.42, 0.52, 0.74], [0.14, 0.2, 0.5], d)); this.hemi.groundColor.copy(tint([0.46, 0.37, 0.3], [0.08, 0.09, 0.24], d)); this.hemi.intensity = lerpU(6.2, 6.0, d);
    this.scene.background = tint([0.78, 0.68, 0.52], [0.05, 0.06, 0.15], d);
    for (const l of this.lampLights) if (l.visible) { l.intensity *= 0.85; l.distance *= 0.9; l.decay = 1.8; }
  }
}

const ASSETS = new URL('../../town/assets/', import.meta.url).href;
// where each of a clan's seven stands in its 3x3: [column (0 = front), row]
const FORMATION = { fighter: [0, 0], rider: [0, 1], axeman: [0, 2], bowman: [1, 0], medic: [1, 1], pikeman: [1, 2], novice: [2, 1] };
// the parade faces the low sun, and the viewer stands with the sun behind them
const ROSTER_YAW = 25, ROSTER_AHEAD = V3.heading(ROSTER_YAW), ROSTER_RIGHT = V3.heading(ROSTER_YAW + 180).cross(new V3(0, 1, 0));
const TURN_ORDER = ['fighter', 'bowman', 'rider', 'novice', 'axeman', 'medic', 'pikeman'];

export class Game {
  static async create(canvas, options = {}) { const g = new Game(); await g.init(canvas, options); return g; }

  async init(canvas, options) {
    const say = options.progress || (() => {});
    this.time = 0; this.fps = 60; this.onNote = null;
    this.stage = new YardStage(canvas); this.stage.v3 = false; this.scene = this.stage.scene; this.camera = this.stage.camera;
    this.rig = new CameraRig(this.camera, canvas);
    this.camera.fov = 2 * Math.atan(Math.tan(10 * Math.PI / 180) / LENS) * 180 / Math.PI; this.stage.ink.uniforms.uEdge.value = 0.012 / LENS;
    this.rig.pitch = () => PITCH;
    this.rig.place = function () {
      const f = this.forward(), D = this.sDist * LENS, p = this.sFocus.sub(f.mul(D)), c = this.cam;
      c.position.set(p.x, p.y, p.z); c.up.set(0, 1, 0); c.lookAt(this.sFocus.x, this.sFocus.y, this.sFocus.z);
      c.near = Math.max(1, D - 90 - this.sDist); c.far = D + 260 + this.sDist * 2; c.updateProjectionMatrix(); c.updateMatrixWorld();
    };
    this.sound = createSound({ nearHeight: 15, farHeight: 120 }); this.sound.setBed('crowd', 0, 0, 0); this.sound.setMuted(true);   // the page opens silent; the Sound button (M) turns it on
    say('Marking out the field');
    this.board = buildBoard(); this.scene.add(this.board.group);
    for (const l of this.board.lamps) this.stage.lamps.push(l);
    say('Mustering the clans');
    this.assets = await loadCharacterAssets(ASSETS);
    this.crowd = new Crowd(220); this.scene.add(this.crowd.group);   // room for extra copies of a unit, made when one is put on a board more than once
    this.fx = new Particles({}); this.scene.add(this.fx.group);
    // every unit exists once for each side to begin with (entries 0..34, in roster order); copies are added after them
    this.units = [0, 1].map(side => UNITS.map(d => new Unit(this, d, side)));
    // a few soldiers of the yard stand along the walls and watch
    const guard = (from, i) => { const d = UNITS.find(u => u.id === from); return { ...d, id: 'guard-' + i, name: 'Yard guard', cloth: { ...d.cloth, body: [0.5, 0.46, 0.4], arms: [0.62, 0.56, 0.46] } }; };
    this.watchers = [['frost-pikeman', 2.85, 7.75, 180], ['jade-pikeman', -2.85, 7.75, 180], ['red-fighter', 13.3, -3.1, -90], ['jade-bowman', 13.35, 3.3, -90], ['ly-axeman', -13.3, 2.9, 90], ['frost-fighter', -13.35, -3.4, 90]]
      .map(([from, x, z, yaw], i) => { const u = new Unit(this, guard(from, i), 0); u.show(new V3(x, 0, z), yaw); return u; });
    this.clan = [options.left || 'ly', options.right || 'red'];
    this.mode = 'battle'; this.fight = 'stopped'; this.turn = 0; this.onChange = null;   // fight: 'stopped' | 'running' | 'paused'
    this.mark = new THREE.Mesh(new THREE.PlaneGeometry(CELL - 0.14, CELL - 0.14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6fd06a, transparent: true, opacity: 0.5, depthWrite: false }));
    this.mark.visible = false; this.mark.renderOrder = 5; this.scene.add(this.mark); this.gap = 1.2; this.active = null; this.rosterClock = 0; this.rosterNext = 0;
    this.rosterOrder = UNITS.map((_, i) => i).sort((a, b) => ((a * 17) % 35) - ((b * 17) % 35));
    this.resetSide(0); this.resetSide(1);
    this.muster();
    this.viewBoard();
    return this;
  }

  // ---------- who stands where ----------
  /** The units that stand on a side's board: any clan, up to nine. */
  squad(side) { return this.units[side].filter(u => u.cell); }
  /** The clan most of a side's units belong to (its banner flies that colour). */
  bannerClan(side) { const n = {}; let best = this.clan[side], top = 0; for (const u of this.squad(side)) { const c = u.def.clan, k = n[c] = (n[c] || 0) + 1; if (k > top || (k === top && c === this.clan[side])) { top = k; best = c; } } return best; }
  flyBanners() { for (const side of [0, 1]) this.board.banners[side].setColor(CLANS.find(c => c.id === this.bannerClan(side)).banner); }
  /** A side filled with one clan's seven, each on the tile its role starts on. */
  resetSide(side) { this.units[side].forEach((u, i) => { const f = FORMATION[u.def.slotRole]; u.cell = i < 35 && u.def.clan === this.clan[side] ? { col: f[0], row: f[1] } : null; }); }
  /** Take everyone off a side's board. */
  clearSide(side) { if (!this.canArrange) return; for (const u of this.squad(side)) { u.cell = null; u.hide(); } this.changed(); }
  /** How many of roster unit `index` stand on a side's board. */
  count(side, index) { const d = UNITS[index]; let n = 0; for (const u of this.units[side]) if (u.def === d && u.cell) n++; return n; }
  /** One of roster unit `index` for a side that is not on the board yet: a spare one, or a new copy. Null when no more can be made. */
  spare(side, index) {
    const d = UNITS[index], free = this.units[side].find(u => u.def === d && !u.cell); if (free) return free;
    if (this.crowd.people + (d.mount ? 2 : 1) > this.crowd.capacity) return null;
    const u = new Unit(this, d, side); this.units[side].push(u); return u;
  }
  stand(u) { const c = cellAt(u.side, u.cell.col, u.cell.row); u.show(new V3(c.x, 0, c.z), u.side === 0 ? -90 : 90); }
  changed() { if (this.mode === 'battle') this.flyBanners(); if (this.onChange) this.onChange(); }
  /** Stand the chosen clans on the board, or the whole roster on the parade ground. */
  muster() {
    for (const set of this.units) for (const u of set) u.hide();
    this.active = null; this.gap = 1.2;
    if (this.mode === 'roster') {
      this.units[0].slice(0, 35).forEach((u, i) => { const clan = Math.floor(i / 7), role = i % 7; u.show(new V3(0, 0, ROSTER_Z).add(ROSTER_RIGHT.mul((role - 3) * ROSTER_DX)).add(ROSTER_AHEAD.mul((2 - clan) * ROSTER_DZ)), ROSTER_YAW); });
    } else {
      for (const side of [0, 1]) {
        for (const u of this.squad(side)) this.stand(u);
      }
      this.flyBanners();
    }
  }
  setClan(side, id) { this.clan[side] = id; this.resetSide(side); this.fight = 'stopped'; this.turn = 0; if (this.mode === 'battle') this.muster(); this.changed(); }

  // ---------- arranging the squads (only while the fight is stopped) ----------
  get canArrange() { return this.mode === 'battle' && this.fight === 'stopped'; }
  /** Where the pointer's ray meets the ground. */
  groundAt(px, py) {
    const r = this.stage.renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3((px - r.left) / r.width * 2 - 1, -((py - r.top) / r.height) * 2 + 1, 0.5).unproject(this.camera);
    const o = this.camera.position, dy = v.y - o.y; if (dy > -1e-6) return null;
    const t = -o.y / dy; return new V3(o.x + (v.x - o.x) * t, 0, o.z + (v.z - o.z) * t);
  }
  /** The tile under a point on the ground: { side, col, row } or null. */
  tileAt(p) {
    if (!p) return null;
    const side = p.x > 0 ? 0 : 1, col = Math.round((Math.abs(p.x) - FRONT) / CELL), row = Math.round(p.z / CELL) + 1;
    return col >= 0 && col <= 2 && row >= 0 && row <= 2 ? { side, col, row } : null;
  }
  unitOn(side, col, row) { return this.squad(side).find(u => u.cell.col === col && u.cell.row === row) || null; }
  /** The unit drawn under a point of the screen, if any. */
  unitAtScreen(px, py) {
    const r = this.stage.renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3(), at = (x, y, z) => { v.set(x, y, z).project(this.camera); return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top]; };
    let best = null, bestD = 1e9;
    for (const u of this.shown()) {
      const top = u.horse ? 2.3 : 1.8 * u.scale, [x0, y0] = at(u.pos.x, 0, u.pos.z), [x1, y1] = at(u.pos.x, top, u.pos.z), h = Math.max(14, y0 - y1), w = h * (u.horse ? 0.6 : 0.3);
      if (px < Math.min(x0, x1) - w || px > Math.max(x0, x1) + w || py < y1 - h * 0.1 || py > y0 + h * 0.1) continue;
      const d = Math.hypot(px - (x0 + x1) / 2, py - (y0 + y1) / 2) - u.pos.z * 0.01; if (d < bestD) { bestD = d; best = u; }
    }
    return best;
  }
  /** Put a unit on a tile of its own side. Whoever stands there swaps to the tile it came from, or leaves the board. */
  place(u, col, row) {
    if (!this.canArrange) return false;
    const other = this.unitOn(u.side, col, row), from = u.cell;
    if (other && other !== u) { other.cell = from; if (from) this.stand(other); else other.hide(); }
    u.cell = { col, row }; this.stand(u); this.changed(); return true;
  }
  /** Take a unit off the board. */
  remove(u) { if (!this.canArrange || !u.cell) return false; u.cell = null; u.hide(); this.changed(); return true; }
  /** The first empty tile of a side, its role's own tile if that is free. */
  freeTile(u) {
    const f = FORMATION[u.def.slotRole], list = [[f[0], f[1]]];
    for (let col = 0; col < 3; col++) for (let row = 0; row < 3; row++) list.push([col, row]);
    const t = list.find(([c, r]) => !this.unitOn(u.side, c, r)); return t ? { col: t[0], row: t[1] } : null;
  }
  /** Light a tile up while something is dragged over it (null to put it out). */
  markTile(tile, ok = true) {
    this.mark.visible = !!tile; if (!tile) return;
    const c = cellAt(tile.side, tile.col, tile.row); this.mark.position.set(c.x, 0.075, c.z); this.mark.material.color.set(ok ? 0x6fd06a : 0xd05a4a);
  }

  // ---------- start, pause, stop ----------
  start() {
    if (this.mode !== 'battle') return;
    if (this.fight === 'stopped') {
      if (!this.squad(0).length || !this.squad(1).length) { this.note('Each side needs at least one unit on its board'); return; }
      this.turn = 0; this.gap = 0.6; this.active = null; this.note('The fight begins');
    } else if (this.fight === 'paused') this.note('The fight goes on');
    this.fight = 'running'; this.changed();
  }
  pause() { if (this.fight !== 'running') return; this.fight = 'paused'; this.note('Paused'); this.changed(); }
  /** End the fight: everyone back on their tile, ready to be arranged again. */
  stop() {
    if (this.mode !== 'battle') return;
    const was = this.fight; this.fight = 'stopped'; this.turn = 0; this.active = null;
    if (was !== 'stopped') { for (const side of [0, 1]) for (const u of this.squad(side)) this.stand(u); this.note('Stopped: drag units to arrange the squads'); }
    this.changed();
  }
  setMode(mode) { this.fight = 'stopped'; this.turn = 0; this.mode = mode; this.markTile(null); this.muster(); this.changed(); if (mode === 'roster') this.viewRoster(); else this.viewBoard(); }
  /** Everything on the field: [{ unit, x, y, z }] for the name labels. */
  shown() { return (this.mode === 'roster' ? this.units[0].slice(0, 35) : [...this.squad(0), ...this.squad(1)]).filter(u => u.shown); }

  // ---------- the turns ----------
  nextTurn() {
    // the sides take turns; within a side its units act in order of role, then clan
    const n = this.turn++, side = n % 2, foes = this.squad(1 - side);
    const mine = this.squad(side).sort((a, b) => TURN_ORDER.indexOf(a.def.slotRole) - TURN_ORDER.indexOf(b.def.slotRole) || UNITS.indexOf(a.def) - UNITS.indexOf(b.def));
    if (!foes.length || !mine.length) { this.stop(); return; }
    const me = mine[Math.floor(n / 2) % mine.length];
    let target;
    if (me.kit.ranged) target = foes[(n * 7 + 3) % foes.length];
    else target = foes.slice().sort((a, b) => (Math.abs(a.cell.row - me.cell.row) * 10 + a.cell.col) - (Math.abs(b.cell.row - me.cell.row) * 10 + b.cell.col))[0];   // the first one in its own row
    const sx = side === 0 ? 1 : -1, point = target.hitPoint(new V3(sx * 20, 0, target.home.z));
    const order = { target, point, onHit: (p, by) => this.impact(p, by, target), done: () => { this.active = null; this.gap = 0.5; } };
    if (!me.kit.ranged) {
      order.stand = new V3(target.home.x + sx * me.reach, 0, target.home.z);
      const blocked = mine.some(u => u !== me && u.cell.row === me.cell.row && u.cell.col < me.cell.col);
      if (blocked) {
        const dir = target.cell.row > me.cell.row ? 1 : target.cell.row < me.cell.row ? -1 : me.cell.row === 2 ? -1 : 1, zc = me.home.z + dir * CELL / 2;
        order.via = [new V3(me.home.x, 0, zc), new V3(sx * (FRONT - CELL / 2 - 0.3), 0, zc)];
      }
    }
    this.active = me; me.attack(order);
    this.note(`${me.name} → ${target.name}`);
  }
  rosterDemo(dt) {
    this.rosterClock -= dt; if (this.rosterClock > 0) return;
    this.rosterClock = 0.75;
    for (let tries = 0; tries < 35; tries++) {
      const u = this.units[0][this.rosterOrder[this.rosterNext++ % 35]]; if (u.busy) continue;
      const fwd = ROSTER_AHEAD, stand = u.home.add(fwd.mul(1.0));
      const point = (u.kit.ranged ? u.home.add(fwd.mul(4.2)) : stand.add(fwd.mul(u.reach - 0.27))).add(new V3(0, u.kit.ground ? 0.5 : 1.2, 0));
      u.attack({ point, stand: u.kit.ranged ? null : stand, onHit: (p, by) => this.impact(p, by, null) });
      return;
    }
  }
  /** What a blow or a shot does where it lands. */
  impact(p, by, target) {
    const k = by.def.kit, fx = this.fx;
    if (k === 'staff') { this.glow(p, by.held.props.orb || [2, 2, 2], 34, 2.4); this.sfx('hammerArmor', p, 0.35, 1.6); }
    else if (k === 'throw') { fx.flecks(p, 14, [0.6, 0.8, 0.5]); fx.dustPuff(p, 0.5, 6); this.sfx('mugDown', p, 0.6, 0.8); }
    else if (k === 'bow') { fx.flecks(p, 6, [0.85, 0.8, 0.7]); this.sfx('shieldWood', p, 0.5, 1.4); }
    else if (k === 'smash') { const g = new V3(p.x, 0.05, p.z); fx.dustPuff(g, 1.1, 16); fx.chips(g, 8); }
    else { if (target && (target.held.left === 'shield' || target.horse)) fx.sparks(p, 12); else fx.flecks(p, 8, [0.8, 0.74, 0.62]); fx.dustPuff(new V3(p.x, 0.1, p.z), 0.5, 4); }
  }
  /** Bright motes: a spell's trail (n small) or its burst (n large). */
  glow(p, col, n, speed = 0.5) {
    const pool = this.fx.sparkPool, m = Math.max(col[0], col[1], col[2]) || 1;
    for (let i = 0; i < n; i++) pool.emit(p.x, p.y, p.z, (Math.random() - 0.5) * speed * 2, (Math.random() - 0.2) * speed * 1.6, (Math.random() - 0.5) * speed * 2, 0.04 + Math.random() * 0.06, 0.25 + Math.random() * 0.5, col[0] / m, col[1] / m, col[2] / m, 1);
  }

  sfx(name, pos, gain = 1, pitch = 1) { if (this.sound.started) this.sound.play(name, { x: pos.x, z: pos.z, gain, pitch }); }
  note(text) { if (this.onNote) this.onNote(text); }

  // ---------- views and switches ----------
  viewBoard() { this.rig.jumpTo(new V3(this.boardShift || 0, 1, 0.6), 54, 0); }
  viewRoster() { this.rig.jumpTo(new V3(0, 1, ROSTER_Z).add(ROSTER_AHEAD.mul(1.5)), 54, ROSTER_YAW + 180); }
  viewClose() { const u = this.active || this.shown()[0]; if (u) { this.rig.jumpTo(new V3(u.pos.x, 1, u.pos.z), 14); this.rig.tracking = () => u.pos; } }
  toggleDusk() { this.stage.toggleDusk(); this.note(this.stage.duskTarget > 0.5 ? 'Dusk falls' : 'Late afternoon'); }
  toggleSound() { this.sound.start(); this.sound.setMuted(!this.sound.muted); this.note(this.sound.muted ? 'Sound off' : 'Sound on'); }

  // ---------- frame ----------
  frame(real) {
    real = Math.min(real, 0.1); this.fps += (1 / Math.max(1e-4, real) - this.fps) * 0.05;
    const dt = this.fight === 'paused' ? 0 : Math.min(real, 0.05), rig = this.rig, stage = this.stage;
    if (dt > 0) {
      this.time += dt;
      if (this.mode === 'roster') this.rosterDemo(dt);
      else if (this.fight === 'running' && !this.active) { this.gap -= dt; if (this.gap <= 0) this.nextTurn(); }
      for (const set of this.units) for (const u of set) u.tick(dt);
      for (const u of this.watchers) u.tick(dt);
    }
    rig.tick(Math.min(real, 0.05));
    const focus = rig.sFocus, buffer = stage.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.fx.tick(dt, focus, stage.dusk, buffer.y / (2 * Math.tan(this.camera.fov * Math.PI / 360)));
    this.crowd.update();
    stage.update(dt, this.time, focus, rig.sDist);
    this.sound.setDusk(stage.dusk); this.sound.setListener(focus.x, focus.z, this.camera.position.y / LENS, rig.sYaw * Math.PI / 180); this.sound.update(real);
    stage.render();
  }
}
export { CLANS, ROLES };
