// Clan Battle 3D: puts the field, the two squads and the roster together, runs the turns and draws a frame.
import * as THREE from '../../town/vendor/three.module.js';
import { V3, Q } from '../../town/src/core/umath.js';
import { Stage } from '../../town/src/render/stage.js';
import { CameraRig } from '../../town/src/view/camera.js';
import { loadCharacterAssets } from '../../town/src/people/assets.js';
import { Crowd } from '../../town/src/people/crowd.js';
import { Particles } from '../../town/src/fx/particles.js';
import { createSound } from '../../town/src/fx/sound.js';
import { buildBoard, cellAt, CELL, FRONT, ROSTER_Z, ROSTER_DX, ROSTER_DZ } from './board.js';
import { UNITS, CLANS, ROLES } from './roster.js';
import { Unit } from './unit.js';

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
    this.time = 0; this.paused = false; this.fps = 60; this.onNote = null;
    this.stage = new Stage(canvas); this.scene = this.stage.scene; this.camera = this.stage.camera;
    this.rig = new CameraRig(this.camera, canvas);
    this.rig.pitch = d => 15 + 27 * Math.min(1, Math.max(0, (d - 10) / 80));   // lower than the town's view: there are no roofs to see over
    this.sound = createSound({ nearHeight: 15, farHeight: 120 }); this.sound.setBed('crowd', 0, 0, 0);
    say('Marking out the field');
    this.board = buildBoard(); this.scene.add(this.board.group);
    for (const l of this.board.lamps) this.stage.lamps.push(l);
    say('Mustering the clans');
    this.assets = await loadCharacterAssets(ASSETS);
    this.crowd = new Crowd(96); this.scene.add(this.crowd.group);
    this.fx = new Particles({}); this.scene.add(this.fx.group);
    // every unit exists twice, once for each side, so any clan can face any clan (itself included)
    this.units = [0, 1].map(side => UNITS.map(d => new Unit(this, d, side)));
    this.clan = [options.left || 'ly', options.right || 'red'];
    this.mode = 'battle'; this.playing = true; this.turn = 0; this.gap = 1.2; this.active = null; this.rosterClock = 0; this.rosterNext = 0;
    this.rosterOrder = UNITS.map((_, i) => i).sort((a, b) => ((a * 17) % 35) - ((b * 17) % 35));
    this.muster();
    this.viewBoard();
    return this;
  }

  // ---------- who stands where ----------
  squad(side) { return this.units[side].filter(u => u.def.clan === this.clan[side]); }
  /** Stand the chosen clans on the board, or the whole roster on the parade ground. */
  muster() {
    for (const set of this.units) for (const u of set) u.hide();
    this.active = null; this.gap = 1.2;
    if (this.mode === 'roster') {
      this.units[0].forEach((u, i) => { const clan = Math.floor(i / 7), role = i % 7; u.show(new V3(0, 0, ROSTER_Z).add(ROSTER_RIGHT.mul((role - 3) * ROSTER_DX)).add(ROSTER_AHEAD.mul((2 - clan) * ROSTER_DZ)), ROSTER_YAW); u.cell = null; });
    } else {
      for (const side of [0, 1]) {
        this.board.banners[side].setColor(CLANS.find(c => c.id === this.clan[side]).banner);
        for (const u of this.squad(side)) { const [col, row] = FORMATION[u.def.slotRole], c = cellAt(side, col, row); u.cell = { col, row }; u.show(new V3(c.x, 0, c.z), side === 0 ? -90 : 90); }
      }
    }
  }
  setClan(side, id) { this.clan[side] = id; if (this.mode === 'battle') this.muster(); }
  setMode(mode) { this.mode = mode; this.muster(); if (mode === 'roster') this.viewRoster(); else this.viewBoard(); }
  /** Everything on the field: [{ unit, x, y, z }] for the name labels. */
  shown() { return (this.mode === 'roster' ? this.units[0] : [...this.squad(0), ...this.squad(1)]).filter(u => u.shown); }

  // ---------- the turns ----------
  nextTurn() {
    const n = this.turn++, side = n % 2, role = TURN_ORDER[Math.floor(n / 2) % 7];
    const me = this.squad(side).find(u => u.def.slotRole === role), foes = this.squad(1 - side);
    if (!me || !foes.length) return;
    let target;
    if (me.kit.ranged) target = foes[(n * 7 + 3) % foes.length];
    else target = foes.slice().sort((a, b) => (Math.abs(a.cell.row - me.cell.row) * 10 + a.cell.col) - (Math.abs(b.cell.row - me.cell.row) * 10 + b.cell.col))[0];   // the first one in its own row
    const sx = side === 0 ? 1 : -1, point = target.hitPoint(new V3(sx * 20, 0, target.home.z));
    const order = { target, point, onHit: (p, by) => this.impact(p, by, target), done: () => { this.active = null; this.gap = 0.5; } };
    if (!me.kit.ranged) {
      order.stand = new V3(target.home.x + sx * me.reach, 0, target.home.z);
      const blocked = this.squad(side).some(u => u !== me && u.cell.row === me.cell.row && u.cell.col < me.cell.col);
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
  viewBoard() { this.rig.jumpTo(new V3(0, 1, 0.4), 50, 0); }
  viewRoster() { this.rig.jumpTo(new V3(0, 1, ROSTER_Z).add(ROSTER_AHEAD.mul(1.5)), 66, ROSTER_YAW + 180); }
  viewClose() { const u = this.active || this.shown()[0]; if (u) { this.rig.jumpTo(new V3(u.pos.x, 1, u.pos.z), 14); this.rig.tracking = () => u.pos; } }
  togglePlay() { this.playing = !this.playing; this.note(this.playing ? 'The battle goes on' : 'Holding: units stand until Play'); }
  toggleDusk() { this.stage.toggleDusk(); this.note(this.stage.duskTarget > 0.5 ? 'Dusk falls' : 'Late afternoon'); }
  toggleSound() { this.sound.start(); this.sound.setMuted(!this.sound.muted); this.note(this.sound.muted ? 'Sound off' : 'Sound on'); }
  togglePause() { this.paused = !this.paused; this.note(this.paused ? 'Paused' : 'Running'); }

  // ---------- frame ----------
  frame(real) {
    real = Math.min(real, 0.1); this.fps += (1 / Math.max(1e-4, real) - this.fps) * 0.05;
    const dt = this.paused ? 0 : Math.min(real, 0.05), rig = this.rig, stage = this.stage;
    if (dt > 0) {
      this.time += dt;
      if (this.mode === 'roster') this.rosterDemo(dt);
      else if (this.playing && !this.active) { this.gap -= dt; if (this.gap <= 0) this.nextTurn(); }
      for (const set of this.units) for (const u of set) u.tick(dt);
    }
    rig.tick(Math.min(real, 0.05));
    const focus = rig.sFocus, buffer = stage.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.fx.tick(dt, focus, stage.dusk, buffer.y / (2 * Math.tan(this.camera.fov * Math.PI / 360)));
    this.crowd.update();
    stage.update(dt, this.time, focus, rig.sDist);
    this.sound.setDusk(stage.dusk); this.sound.setListener(focus.x, focus.z, this.camera.position.y, rig.sYaw * Math.PI / 180); this.sound.update(real);
    stage.render();
  }
}
export { CLANS, ROLES };
