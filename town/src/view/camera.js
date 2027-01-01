// The view: a high three-quarter camera with a long lens that pans, zooms and turns, follows a person, or swings
// round the walker in walk-about mode. Port of CameraRig.cs, with pointer and touch input.
import * as THREE from '../../vendor/three.module.js';
import { V3, Q, clamp, lerpU, invLerp, lerpAngle } from '../core/umath.js';

export const MIN_DIST = 9, MAX_DIST = 420;

export class CameraRig {
  constructor(camera, element) {
    this.cam = camera; this.el = element;
    this.focus = new V3(0, 1, 2); this.yaw = 28; this.dist = 150;
    this.sFocus = this.focus.clone(); this.sYaw = this.yaw; this.sDist = this.dist; this.snap = true; this.tilt = this.sTilt = 0;
    /** () => V3: something to keep in the middle of the view (a passer-by, the walker), or null */
    this.tracking = null; this.walkMode = false;
    this.keys = new Set(); this.pointers = new Map(); this.dragAnchor = null; this.pinch = 0;
    /** Called when the viewer pans by hand (so a follow can stop). */
    this.onManual = null;
    this.bind();
  }
  /** An oblique view of about 45 degrees, a little steeper from far away, so roofs never hide the square. */
  /** How steeply the camera looks down; `tilt` lowers it for a scene that wants house fronts and faces. */
  pitch(d) { return lerpU(42, 50, invLerp(14, 260, d)) + this.sTilt; }
  jumpTo(f, d, y, tilt = 0) { this.tilt = tilt; if (Math.hypot(f.x - this.sFocus.x, f.z - this.sFocus.z) > 70) this.snap = true; this.focus = f.clone(); this.dist = d; if (y !== undefined) this.yaw = y; this.tracking = null; }
  forward() { return Q.euler(this.pitch(this.sDist), this.sYaw, 0).rot(V3.forward); }
  /** Directions on the ground as the viewer sees them: `ahead` is up the screen, `right` is right. */
  groundAxes() { const a = V3.heading(this.sYaw), up = new V3(0, 1, 0); return { ahead: a, right: a.cross(up) }; }

  groundUnder(px, py) {
    const r = this.el.getBoundingClientRect(), v = new THREE.Vector3((px - r.left) / r.width * 2 - 1, -((py - r.top) / r.height) * 2 + 1, 0.5).unproject(this.cam);
    const o = this.cam.position, dx = v.x - o.x, dy = v.y - o.y, dz = v.z - o.z, t = Math.abs(dy) < 1e-6 ? 0 : Math.max(0, (1 - o.y) / dy);
    return new V3(o.x + dx * t, 1, o.z + dz * t);
  }

  bind() {
    const el = this.el;
    el.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.pow(0.86, -Math.sign(e.deltaY) * Math.min(3, Math.abs(e.deltaY) / 100 || 1))); }, { passive: false });
    el.addEventListener('pointerdown', e => {
      el.setPointerCapture(e.pointerId); this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) { this.dragAnchor = this.walkMode ? null : this.groundUnder(e.clientX, e.clientY); if (!this.walkMode) this.manual(); }
      else { this.dragAnchor = null; this.pinch = this.pinchSpan(); }
    });
    el.addEventListener('pointermove', e => {
      const p = this.pointers.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x; p.x = e.clientX; p.y = e.clientY;
      if (this.pointers.size >= 2) { const s = this.pinchSpan(); if (this.pinch > 0 && s > 0) this.zoom(this.pinch / s); this.pinch = s; return; }
      if (this.walkMode) { this.yaw -= dx * 0.25; return; }   // dragging swings the view round the walker
      if (this.dragAnchor) {   // keep the grabbed cobble under the cursor
        const d = this.dragAnchor.sub(this.groundUnder(e.clientX, e.clientY)).flat();
        if (d.sqrMagnitude < 400 * 400) { this.focus = this.focus.add(d); this.sFocus = this.sFocus.add(d); this.place(); }
      }
    });
    const up = e => { this.pointers.delete(e.pointerId); this.dragAnchor = null; this.pinch = 0; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  pinchSpan() { const p = [...this.pointers.values()]; return p.length < 2 ? 0 : Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); }
  zoom(f) { this.dist = clamp(this.dist * f, MIN_DIST, this.walkMode ? 70 : MAX_DIST); }
  manual() { this.tracking = null; if (this.onManual) this.onManual(); }

  tick(dt) {
    const K = this.keys, turn = (K.has('KeyQ') ? 1 : 0) - (K.has('KeyE') ? 1 : 0);
    this.yaw += turn * 70 * dt;
    if (!this.walkMode) {
      const kx = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0), ky = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0);
      if (kx || ky) { const { ahead, right } = this.groundAxes(); this.focus = this.focus.add(right.mul(kx).add(ahead.mul(ky)).normalized.mul(this.dist * 0.55 * dt)); this.manual(); }
    }
    if (this.tracking) { const t = this.tracking(); this.focus = new V3(t.x, t.y + 1, t.z); }
    this.focus.x = clamp(this.focus.x, -190, 190); this.focus.z = clamp(this.focus.z, -190, 190); this.focus.y = clamp(this.focus.y, 0, 3);
    const k = this.snap ? 1 : 1 - Math.exp(-dt * 7);
    this.sFocus = V3.lerp(this.sFocus, this.focus, this.snap ? 1 : 1 - Math.exp(-dt * (this.dragAnchor ? 30 : 6)));
    this.sYaw = lerpAngle(this.sYaw, this.yaw, k); this.sDist = lerpU(this.sDist, this.dist, k); this.sTilt = lerpU(this.sTilt, this.tilt, k); this.snap = false;
    this.place();
  }
  place() {
    const f = this.forward(), p = this.sFocus.sub(f.mul(this.sDist)), c = this.cam;
    c.position.set(p.x, p.y, p.z); c.up.set(0, 1, 0); c.lookAt(this.sFocus.x, this.sFocus.y, this.sFocus.z);
    c.near = Math.max(0.5, this.sDist * 0.08); c.far = this.sDist + 700; c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
}
