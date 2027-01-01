// The renderer, the light (afternoon and dusk), and the final screen pass: ink outlines from depth, paper grain and
// a gentle grade. Port of DayNight.cs, InkEffect.cs and Ink.shader.
import { LIGHT } from './palette.js';
import * as THREE from '../../vendor/three.module.js';
import { shared } from './materials.js';
import { Q, V3, smooth, moveTowards, lerpU } from '../core/umath.js';

const mix = (a, b, t) => new THREE.Color(lerpU(a[0], b[0], t), lerpU(a[1], b[1], t), lerpU(a[2], b[2], t));
const MAX_LAMPS = 16, NIGHT_LAMPS = 26;   // lights at once: at dusk, and at the night festival
const NIGHT_SKY = new THREE.Color(0.11, 0.135, 0.17), NIGHT_LAMP = new THREE.Color(1, 0.5, 0.2);   // linear

/** A tiling noise texture (r: fine grain, g: blotches, b: fibres) for the paper and the wobble of the ink line. */
function paperTexture(size = 256) {
  const d = new Uint8Array(size * size * 4), rnd = (() => { let s = 7; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
  const grid = (n) => { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = rnd(); return (x, y) => {
    const fx = x * n, fy = y * n, x0 = Math.floor(fx) % n, y0 = Math.floor(fy) % n, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n; let tx = fx - Math.floor(fx), ty = fy - Math.floor(fy);
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    return (g[y0 * n + x0] * (1 - tx) + g[y0 * n + x1] * tx) * (1 - ty) + (g[y1 * n + x0] * (1 - tx) + g[y1 * n + x1] * tx) * ty; }; };
  const a = grid(64), b = grid(16), c = grid(6), f = grid(128);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, o = (y * size + x) * 4;
    d[o] = 255 * (a(u, v) * 0.5 + f(u, v) * 0.3 + b(u, v) * 0.2); d[o + 1] = 255 * (b(u, v) * 0.6 + c(u, v) * 0.4); d[o + 2] = 255 * f(u * 0.25, v); d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

/** LIGHT.grade as a small texture: one row for day, one for night. */
function gradeTexture() {
  const d = new Uint8Array(64 * 2 * 4);
  LIGHT.grade.forEach((rows, y) => { for (let x = 0; x < 64; x++) for (let k = 0; k < 3; k++) {
    const t = x / 63 * (rows[k].length - 1), i = Math.min(rows[k].length - 2, Math.floor(t)), v = rows[k][i] + (rows[k][i + 1] - rows[k][i]) * (t - i); d[(y * 64 + x) * 4 + k] = Math.round(Math.min(1, Math.max(0, v)) * 255); d[(y * 64 + x) * 4 + 3] = 255;
  } });
  const t = new THREE.DataTexture(d, 64, 2); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export class Stage {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.info.autoReset = false;   // so the counts cover the town, not just the ink pass
    r.outputColorSpace = THREE.LinearSRGBColorSpace;   // the ink pass does the conversion to sRGB itself
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(20, 1, 1, 1000);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); this.scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 1);
    sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = LIGHT.shadowBlur;
    this.scene.add(sun, sun.target);
    this.lampLights = [];
    for (let i = 0; i < NIGHT_LAMPS; i++) { const l = new THREE.PointLight(0xffb060, 0, 10, 1.6); l.visible = false; this.scene.add(l); this.lampLights.push(l); }
    /** Lamps of the town: [{ x, y, z, color, range, hearth? }] */
    this.lamps = [];
    /** Past dusk: 1 is deep blue night, when the lamps do most of the work (the festival). */
    this.painting = true; this.v3 = true;   // v3: brush dabs, fold lines and the paintings' colours (Market Town's own look)
    this.night = 0; this.nightTarget = 0;
    this.dusk = 0; this.duskTarget = 0;

    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.target.texture.minFilter = this.target.texture.magFilter = THREE.LinearFilter;
    const paper = paperTexture();
    // the halo round lamps, bulbs and lit windows: what is bright and warm, shrunk, blurred small and wide
    const small = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.halo = [small(), small(), small(), small()];
    this.blur = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { tSrc: { value: null }, uStep: { value: new THREE.Vector2() }, uPick: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        precision highp float; uniform sampler2D tSrc; uniform vec2 uStep; uniform float uPick; varying vec2 vUv;
        vec3 pick(vec2 o) { vec3 c = min(texture2D(tSrc, vUv + o * uStep).rgb, vec3(4.0)); return c * smoothstep(0.7, 1.3, c.r) * step(c.b * 1.5, c.r); }
        void main() {
          vec3 c = vec3(0.0);
          if (uPick > 0.5) c = (pick(vec2(-1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0))) * 0.25;
          else for (int i = -6; i <= 6; i++) { float f = float(i); c += texture2D(tSrc, vUv + uStep * f).rgb * exp(-f * f / 14.0) / 6.55; }
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    // ambient occlusion at half size from depth alone: where both neighbours across a point stand nearer than it, it sits
    // in a corner. Opposite samples cancel on any flat slope, so open ground and roofs stay clean.
    this.ao = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.corner = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { tDepth: { value: this.target.depthTexture }, uNear: { value: 1 }, uFar: { value: 1000 }, uFocal: { value: 5 }, uAspect: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        precision highp float; uniform highp sampler2D tDepth; uniform float uNear, uFar, uFocal, uAspect; varying vec2 vUv;
        float eyeDepth(vec2 uv) { float z = textureLod(tDepth, uv, 0.0).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
        void main() {
          vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);   // sixteen turns, averaged out again by the 4x4 blur in the ink pass
          float z = eyeDepth(vUv), turn = mod(cell.x * 5.0 + cell.y * 7.0 + floor(cell.y * 0.5) * 2.0, 16.0) / 16.0, sum = 0.0;
          for (int i = 0; i < 10; i++) {
            float fi = float(i), a = fi * 2.39996 + turn * 6.28318, R = 0.18 + 1.5 * (fi + 0.5) / 10.0;
            vec2 o = vec2(cos(a), sin(a)) * R * uFocal / (2.0 * z); o.x /= uAspect;
            float n1 = z - eyeDepth(vUv + o), n2 = z - eyeDepth(vUv - o), c = (n1 + n2) * 0.5;
            sum += smoothstep(0.03, 0.5, c / R) * (1.0 - smoothstep(1.5, 4.0, max(abs(n1), abs(n2)) / R));
          }
          gl_FragColor = vec4(vec3(sum / 10.0), 1.0);
        }`,
    });
    this.ink = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { tColor: { value: this.target.texture }, tDepth: { value: this.target.depthTexture }, tPaper: { value: paper }, uPx: { value: new THREE.Vector2() }, uPx2: { value: new THREE.Vector2() }, uAspect: { value: 1 },
        uNear: { value: 1 }, uFar: { value: 1000 }, uDusk: shared.uDusk, uNight: { value: 0 }, uPaint: { value: 1 }, uV3: { value: 1 }, tAo: { value: this.ao.texture }, tGrade: { value: gradeTexture() }, uStrength: { value: 1 }, uEdge: { value: 0.012 }, uFocal: { value: 5 }, uOcc: { value: 0 }, tHalo: { value: this.halo[0].texture }, tHalo2: { value: this.halo[2].texture }, uHalo: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        precision highp float;
        uniform sampler2D tColor; uniform highp sampler2D tDepth; uniform sampler2D tPaper;
        uniform vec2 uPx, uPx2; uniform float uAspect, uNear, uFar, uDusk, uNight, uPaint, uV3, uStrength, uEdge, uFocal, uOcc, uHalo; uniform sampler2D tHalo, tHalo2, tAo, tGrade; varying vec2 vUv;
        float eyeDepth(vec2 uv) { float z = textureLod(tDepth, uv, 0.0).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
        float luma(vec2 uv) { return dot(min(texture2D(tColor, uv).rgb, vec3(1.0)), vec3(0.3, 0.59, 0.11)); }
        float occlusion(vec2 uv) {   // averages one 4x4 block of the half-size map
          vec2 h = uPx2 * 2.0; return (texture2D(tAo, uv + h * vec2(-1.0, -1.0)).r + texture2D(tAo, uv + h * vec2(1.0, -1.0)).r + texture2D(tAo, uv + h * vec2(-1.0, 1.0)).r + texture2D(tAo, uv + h).r) * 0.25;
        }
        // a brush: of the four small squares that meet at the point, take the evenest one's colour, so surfaces gather
        // into dabs and their edges stay sharp
        vec3 brush(vec2 uv) {
          vec3 best = vec3(0.0); float sum = 0.0;
          for (int q = 0; q < 4; q++) {
            vec2 s = vec2(q == 0 || q == 3 ? 1.0 : -1.0, q < 2 ? 1.0 : -1.0); vec3 m = vec3(0.0), v = vec3(0.0);
            for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) { vec3 c = min(textureLod(tColor, uv + vec2(float(i), float(j)) * s * uPx2 * 0.75, 0.0).rgb, vec3(4.0)); m += c; v += c * c; }
            m /= 9.0; v = abs(v / 9.0 - m * m); float w = 1.0 / (1e-5 + pow(v.r + v.g + v.b, 1.5) * 4000.0 + 0.002); best += m * w; sum += w;
          }
          return best / sum;
        }
        vec3 grade(vec3 c) {   // the v3 paintings' own range of tones (LIGHT.grade in palette.js)
          vec3 x = clamp(c, 0.0, 1.0) * (63.0 / 64.0) + 0.5 / 64.0;
          vec3 d = vec3(texture2D(tGrade, vec2(x.r, 0.25)).r, texture2D(tGrade, vec2(x.g, 0.25)).g, texture2D(tGrade, vec2(x.b, 0.25)).b);
          vec3 n = vec3(texture2D(tGrade, vec2(x.r, 0.75)).r, texture2D(tGrade, vec2(x.g, 0.75)).g, texture2D(tGrade, vec2(x.b, 0.75)).b);
          return mix(d, n, uNight);
        }
        void main() {
          vec2 aspect = vec2(uAspect, 1.0);
          if (uPaint < 0.5) { gl_FragColor = vec4(pow(clamp(texture2D(tColor, vUv).rgb, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0); return; }
          // a slightly unsteady hand: the line wanders by a fraction of a pixel
          vec2 wob = texture2D(tPaper, vUv * aspect * 3.1).gb - 0.5;
          vec2 uv = vUv + wob * uPx * 1.4;
          vec3 col = mix(texture2D(tColor, vUv).rgb, brush(vUv), uV3 * ${LIGHT.brush.toFixed(3)});
          col *= mix(vec3(1.0), vec3(0.34, 0.27, 0.23), clamp(occlusion(vUv) * 1.9, 0.0, 1.0) * uOcc);
          // outline where depth breaks (silhouettes, roof edges, people against the ground)
          float d0 = eyeDepth(uv);
          float d1 = eyeDepth(uv + uPx), d2 = eyeDepth(uv - uPx), d3 = eyeDepth(uv + uPx * vec2(1.0, -1.0)), d4 = eyeDepth(uv - uPx * vec2(1.0, -1.0));
          float edgeD = smoothstep(0.9, 2.2, (abs(d1 - d2) + abs(d3 - d4)) / (d0 * uEdge + 0.02));
          // a finer one along folds, where a surface turns (eaves, steps, the corner of a box)
          float fold = smoothstep(0.0006, 0.002, (abs(d1 + d2 - 2.0 * d0) + abs(d3 + d4 - 2.0 * d0)) / d0);
          // and a lighter line where tone changes sharply (timber on plaster, stripes on awnings)
          float edgeC = smoothstep(0.16, 0.42, abs(luma(uv + vec2(uPx.x, 0.0)) - luma(uv - vec2(uPx.x, 0.0))) + abs(luma(uv + vec2(0.0, uPx.y)) - luma(uv - vec2(0.0, uPx.y))));
          float ink = clamp(edgeD * ${LIGHT.line.toFixed(3)} + edgeC * ${LIGHT.toneLine.toFixed(3)} + fold * uV3 * ${LIGHT.foldLine.toFixed(3)}, 0.0, 1.0) * (0.75 + wob.x * 0.5) * uStrength;
          vec3 inkCol = mix(vec3(${LIGHT.inkDay.map(v => v.toFixed(3)).join(', ')}), vec3(${LIGHT.inkDusk.map(v => v.toFixed(3)).join(', ')}), uDusk);
          if (uHalo > 0.0) col += (texture2D(tHalo, vUv).rgb * 0.3 + texture2D(tHalo2, vUv).rgb * 0.5) * vec3(1.0, 0.66, 0.36) * uHalo;
          // to display colour, then the paint work happens on what the eye sees
          col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
          // watercolour: pigment pools a little in the darks and the paper shows through the lights
          float grain = texture2D(tPaper, vUv * aspect * 2.2).r;
          float lum = dot(col, vec3(0.3, 0.59, 0.11));
          col *= 0.93 + 0.11 * grain + (0.5 - lum) * (grain - 0.5) * 0.16;
          col = mix(col, col * vec3(1.03, 1.0, 0.94) + vec3(0.012, 0.008, 0.0), 0.6);
          // gentle S-curve and held-back saturation: rich but controlled
          col = clamp(col, 0.0, 1.0);
          col = col * col * (3.0 - 2.0 * col) * 0.35 + col * 0.65;
          col = mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))), col, ${LIGHT.saturation.toFixed(3)});
          col = mix(col, grade(col), uV3 * ${LIGHT.gradeAmount.toFixed(3)});
          // no pigment in the paintings is as loud as a screen's: strong colours are held back, quiet ones left alone
          { float hi = max(col.r, max(col.g, col.b)), lo = min(col.r, min(col.g, col.b)), s = (hi - lo) / (hi + 0.001); col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))), smoothstep(0.45, 0.95, s) * uV3 * ${LIGHT.hush.toFixed(3)}); }
          col = mix(col, inkCol, ink);
          // the scroll darkens softly toward its edges
          col *= 1.0 - smoothstep(0.42, 0.95, length((vUv - 0.5) * vec2(1.0, 1.08))) * 0.12;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.ink); this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene(); this.quadScene.add(this.quad); this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.resize();
    this.apply(0);
  }

  resize() {
    const c = this.renderer.domElement, w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    const pr = this.renderer.getPixelRatio(), W = Math.max(2, Math.floor(w * pr)), H = Math.max(2, Math.floor(h * pr));
    this.target.setSize(W, H); this.halo.forEach((t, i) => t.setSize(Math.max(2, W >> (i < 2 ? 2 : 4)), Math.max(2, H >> (i < 2 ? 2 : 4))));
    const k = Math.max(LIGHT.lineWidth, H / 1000 * LIGHT.lineWidth); this.ink.uniforms.uPx.value.set(k / W, k / H); this.ink.uniforms.uPx2.value.set(1 / W, 1 / H); this.ao.setSize(Math.max(2, W >> 1), Math.max(2, H >> 1)); this.corner.uniforms.uAspect.value = W / H; this.ink.uniforms.uAspect.value = W / H;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  /** The painted finish of the screen pass (ink line, brush, paper, corners, halos, v3 colours), on or off. */
  togglePaint() { this.painting = !this.painting; }
  toggleDusk() { this.duskTarget = this.duskTarget > 0.5 ? 0 : 1; }

  /** @param focus {x,z} where the camera looks; dist: how far the camera is (sizes the shadow map) */
  update(dt, time, focus, dist) {
    this.dusk = moveTowards(this.dusk, this.duskTarget, dt / 2.5); this.night = moveTowards(this.night, this.nightTarget, dt / 2.5);
    shared.uTime.value = time;
    this.apply(time, focus, dist);
  }

  apply(time, focus = { x: 0, z: 0 }, dist = 150) {
    const d = smooth(this.dusk); shared.uDusk.value = d;
    const elev = lerpU(LIGHT.sunHeight[0], LIGHT.sunHeight[1], d), azim = lerpU(236, 262, d), toSun = Q.euler(elev, azim, 0).rot(V3.forward).neg();
    const sunCol = mix(LIGHT.sun[0], LIGHT.sun[1], d), sky = mix(LIGHT.sky[0], LIGHT.sky[1], d), ground = mix(LIGHT.bounce[0], LIGHT.bounce[1], d), fog = mix(LIGHT.haze[0], LIGHT.haze[1], d);
    // the Unity colours are display values; the light is worked out in linear light here
    this.sun.color.copy(sunCol).convertSRGBToLinear(); this.sun.intensity = lerpU(2.6, 2.0, d);
    this.hemi.color.copy(sky).convertSRGBToLinear(); this.hemi.groundColor.copy(ground).convertSRGBToLinear(); this.hemi.intensity = 6.6;
    const n = smooth(this.night); if (n > 0) { this.hemi.color.lerp(NIGHT_SKY, n); this.hemi.groundColor.lerp(NIGHT_SKY, n * 0.6); this.hemi.intensity *= 1 - 0.3 * n; this.sun.intensity *= 1 - 0.9 * n; }
    this.scene.background = fog.clone().convertSRGBToLinear();
    // the shadow map covers what the camera sees: tight when zoomed in, the whole town when far
    const half = Math.min(260, Math.max(16, dist * 0.42)), cam = this.sun.shadow.camera;
    this.sun.target.position.set(focus.x, 0, focus.z); this.sun.position.set(focus.x + toSun.x * 300, toSun.y * 300, focus.z + toSun.z * 300);
    if (cam.right !== half) { cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half; cam.near = Math.max(20, 250 - half * 1.25); cam.far = 350 + half * 1.25;   // kept shallow: the shadow bias grows with the depth it covers, and lifts shadows off people's feet
      cam.updateProjectionMatrix(); }
    this.sun.shadow.intensity = lerpU(LIGHT.shadow[0], LIGHT.shadow[1], d);

    // the lamps nearest to where the camera looks win the limited lights
    const on = d > 0.01, L = this.lamps;
    if (on) L.sort((a, b) => ((a.x - focus.x) ** 2 + (a.z - focus.z) ** 2) / (a.range * a.range) - ((b.x - focus.x) ** 2 + (b.z - focus.z) ** 2) / (b.range * b.range));
    const most = n > 0.01 ? NIGHT_LAMPS : MAX_LAMPS;
    for (let i = 0; i < NIGHT_LAMPS; i++) {
      const l = this.lampLights[i], s = on && i < most ? L[i] : null;
      l.visible = !!s; if (!s) continue;
      s.phase ??= i * 1.618;
      const flicker = 0.86 + 0.14 * (0.5 + 0.5 * Math.sin(time * (s.hearth ? 9 : 3.7) + s.phase * 7) * Math.sin(time * 2.3 + s.phase));
      l.position.set(s.x, s.y, s.z); l.color.set(s.color); if (n > 0) l.color.lerp(NIGHT_LAMP, n * 0.7); l.distance = s.range * (1.6 - 0.25 * n); l.intensity = d * flicker * 14 * (1 - 0.52 * n) * (s.power || 1);
    }
  }

  render() {
    const r = this.renderer, u = this.ink.uniforms;
    u.uNear.value = this.camera.near; u.uFar.value = this.camera.far; u.uFocal.value = 1 / Math.tan(this.camera.fov * Math.PI / 360); u.uOcc.value = lerpU(LIGHT.occlusion[0], LIGHT.occlusion[1], smooth(this.dusk));
    r.info.reset(); r.setRenderTarget(this.target); r.render(this.scene, this.camera);
    u.uNight.value = smooth(this.night); u.uPaint.value = this.painting ? 1 : 0; u.uV3.value = this.v3 ? 1 : 0;
    if (this.painting) { const c = this.corner.uniforms; c.uNear.value = u.uNear.value; c.uFar.value = u.uFar.value; c.uFocal.value = u.uFocal.value; this.quad.material = this.corner; r.setRenderTarget(this.ao); r.render(this.quadScene, this.quadCamera); this.quad.material = this.ink; }
    const glow = (this.painting ? 1 : 0) * smooth(this.dusk) * (0.45 + 0.55 * smooth(this.night)); u.uHalo.value = glow;
    if (glow > 0.01) {
      const b = this.blur, v = b.uniforms, H = this.halo, go = (src, to, x, y, pick = 0) => { v.tSrc.value = src.texture; v.uStep.value.set(x, y); v.uPick.value = pick; r.setRenderTarget(to); r.render(this.quadScene, this.quadCamera); };
      this.quad.material = b;
      go(this.target, H[0], 1 / this.target.width, 1 / this.target.height, 1);
      go(H[0], H[1], 1 / H[0].width, 0); go(H[1], H[0], 0, 1 / H[0].height);
      go(H[0], H[3], 1 / H[3].width, 0); go(H[3], H[2], 0, 1 / H[3].height);
      this.quad.material = this.ink;
    }
    r.setRenderTarget(null); r.render(this.quadScene, this.quadCamera);
  }
}
