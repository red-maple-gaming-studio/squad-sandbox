// Puts the town together: the stage, the world, the people and the staged scenes, and runs one frame at a time.
import * as THREE from '../vendor/three.module.js';
import { V3 } from './core/umath.js';
import { Stage } from './render/stage.js';
import { shared } from './render/materials.js';
import { CameraRig } from './view/camera.js';
import { Player } from './view/player.js';
import { loadCharacterAssets } from './people/assets.js';
import { Crowd } from './people/crowd.js';
import { CrowdSim } from './people/sim.js';
import { Particles } from './fx/particles.js';
import { createSound } from './fx/sound.js';
import { Ambient } from './fx/ambient.js';
import { buildWorld } from './world/index.js';
import { loadPainted } from './world/textures.js';
import { Duel } from './scenes/duel.js';
import { Supper } from './scenes/supper.js';
import { Caravan } from './scenes/caravan.js';
import { Mounted } from './scenes/mounted.js';
import { Quarters } from './scenes/quarters.js';

export const SEED = 20261231;
const ASSETS = new URL('../assets/', import.meta.url).href;

const SCENES = { duel: Duel, supper: Supper, caravan: Caravan, ambient: Ambient, mounted: Mounted };

export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{people?: boolean, scenes?: string[], painted?: boolean, progress?: (text: string) => void}} [options]
   *   painted: false keeps the plain code-made textures (?tex=plain);
   *   people: false leaves the townsfolk out (the staged scenes still appear); scenes: which of duel, supper, caravan, ambient to run
   */
  static async create(canvas, options = {}) {
    const g = new Game(); await g.init(canvas, options); return g;
  }

  async init(canvas, options) {
    const say = options.progress || (() => {}), want = options.scenes || ['duel', 'supper', 'caravan', 'ambient', 'mounted'];
    this.time = 0; this.paused = false; this.fps = 60; this.onNote = null;
    this.stage = new Stage(canvas); this.scene = this.stage.scene; this.camera = this.stage.camera;
    this.rig = new CameraRig(this.camera, canvas);
    this.sound = createSound(); this.sound.setMuted(true);   // the page opens silent; the Sound button (M) turns it on

    say('Laying out the town');
    if (options.painted !== false) await loadPainted(ASSETS + 'paint/');
    this.world = buildWorld(SEED, { style: options.style });
    this.plan = this.world.plan; this.scene.add(this.world.group);
    for (const l of this.world.lamps || []) this.stage.lamps.push(l);

    say('Waking the townsfolk');
    this.assets = await loadCharacterAssets(ASSETS);
    this.crowd = new Crowd(128); this.scene.add(this.crowd.group);
    this.sim = new CrowdSim(this);
    if (options.people !== false) this.sim.populate();
    this.fx = new Particles({ chimneys: this.world.smoke || [], steam: this.world.steam || [], hearths: this.world.hearths || [] }); this.scene.add(this.fx.group);

    say('Setting the scenes');
    for (const k of want) this[k] = new SCENES[k](this);
    this.quarters = new Quarters(this);
    this.player = new Player(this);
    this.following = null;
    this.rig.onManual = () => { this.following = null; };
    this.rig.jumpTo(new V3(2, 1, 4), 105, 28);   // opens close on the market; 2 shows the whole town
    this.placeSound();
    return this;
  }

  /** Play a sound at a place in the town. pos: {x, z}. Silent until the viewer has clicked once. */
  sfx(name, pos, gain = 1, pitch = 1) { if (this.sound.started) this.sound.play(name, { x: pos.x, z: pos.z, gain, pitch }); }
  note(text) { if (this.onNote) this.onNote(text); }

  placeSound() {
    const s = this.sound, plan = this.plan, sq = plan.square.centre;
    s.setBed('crowd', sq.x, sq.z, 1);
    const cz = plan.bridge ? plan.bridge.z : 0; s.setBed('water', plan.canalX(cz), cz, 1);
    const smith = (plan.workshops || []).find(w => w.kind === 'smith'); if (smith) s.setBed('forge', smith.work.x, smith.work.z, 1);
    if (plan.inn) s.setBed('inn', plan.inn.table.x, plan.inn.table.z, 1);
  }

  // ---------- views ----------
  leaveWalk() { if (this.player.active) this.player.toggle(); this.following = null; }
  /** One of the quarters laid out after the paintovers: 'square', 'street' or 'festival'. The festival brings its own night. */
  viewQuarter(id) {
    const q = this.plan.quarters.find(s => s.id === id); this.leaveWalk();
    if (q.night && this.duskBefore === undefined) this.duskBefore = this.stage.duskTarget;
    this.rig.jumpTo(new V3(q.x, 1, q.z), q.view || this.quarters.view, q.turn + 180, q.tilt || 0);
    if (q.night) { this.stage.duskTarget = 1; this.stage.nightTarget = 1; } else this.endNight();
    this.note(q.name);
  }
  /** Leaving the festival gives back the hour it found. */
  endNight() { this.stage.nightTarget = 0; if (this.duskBefore !== undefined) { this.stage.duskTarget = this.duskBefore; this.duskBefore = undefined; } }
  viewDuel() { this.endNight(); this.leaveWalk(); const d = this.plan.duelSpot; this.rig.jumpTo(new V3(d.x, 1, d.z), 30); this.note('The duel'); }
  viewTown() { this.endNight(); this.leaveWalk(); this.rig.jumpTo(new V3(8, 1, 22), 330, 28); this.note('The whole town'); }
  viewSupper() { this.endNight(); this.leaveWalk(); const t = this.plan.inn.table; this.rig.jumpTo(new V3(t.x, 1, t.z), 16, 285); this.note('The supper table'); }
  viewFollow() {
    this.endNight(); this.leaveWalk();
    const w = this.sim.wanderers, start = w.indexOf(this.following);
    for (let i = 1; i <= w.length; i++) {
      const p = w[(start + i + w.length) % w.length];
      if (p.moving && Math.hypot(p.x, p.z) < 70) { this.following = p; this.rig.tracking = () => p.actor.position; this.rig.dist = Math.min(this.rig.dist, 34); this.note('Following a ' + p.name); return; }
    }
    this.note('Nobody is walking by just now');
  }
  toggleWalk() { this.following = null; this.player.toggle(); this.note(this.player.active ? `Walking as: ${this.player.choiceName}   (C changes character)` : 'Back to the high view'); }
  nextCharacter() { this.player.next(); if (!this.player.active) { this.following = null; this.player.toggle(); } this.note('Walking as: ' + this.player.choiceName); }
  toggleDusk() { this.stage.toggleDusk(); this.stage.nightTarget = 0; this.duskBefore = undefined; this.note(this.stage.duskTarget > 0.5 ? 'Dusk falls' : 'Late afternoon'); }
  togglePaint() { this.stage.togglePaint(); this.note(this.stage.painting ? 'Painted finish on' : 'Painted finish off'); }
  toggleSound() { this.sound.start(); this.sound.setMuted(!this.sound.muted); this.note(this.sound.muted ? 'Sound off' : 'Sound on'); }
  togglePause() { this.paused = !this.paused; this.note(this.paused ? 'Paused' : 'Running'); }

  // ---------- frame ----------
  /** @param {number} real seconds since the last frame */
  frame(real) {
    real = Math.min(real, 0.1); this.fps += (1 / Math.max(1e-4, real) - this.fps) * 0.05;
    const dt = this.paused ? 0 : Math.min(real, 0.05), rig = this.rig, stage = this.stage;
    if (dt > 0) {
      this.time += dt;
      this.sim.tick(dt);
      this.caravan?.tick(dt);
      this.duel?.tick(dt); this.supper?.tick(dt); this.mounted?.tick(dt);
      this.player.tick(dt);
      this.ambient?.tick(dt);
      this.quarters.tick(dt);
      this.world.update?.(dt, this.time);
    }
    rig.tick(Math.min(real, 0.05));
    this.quarters.look(rig.sFocus, rig.sDist);
    const focus = rig.sFocus, buffer = stage.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.fx.tick(dt, focus, stage.dusk, buffer.y / (2 * Math.tan(this.camera.fov * Math.PI / 360)));
    this.crowd.update();
    // while walking about or following someone, whatever stands between the camera and them opens up
    const cut = (this.player.active || this.following) && rig.sDist < 75 ? rig.sDist * 0.16 * Math.min(1, (75 - rig.sDist) / 15) : 0;
    shared.uCut.value.set(focus.x, focus.y, focus.z, cut);
    stage.update(dt, this.time, focus, rig.sDist);
    this.sound.setDusk(stage.dusk); this.sound.setListener(focus.x, focus.z, this.camera.position.y, rig.sYaw * Math.PI / 180); this.sound.update(real);
    stage.render();
  }
}
