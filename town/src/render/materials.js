// The town's surface materials. Every mesh in the town gets its material here, so the painted look, the dusk glow
// and the cloth sway are decided in one place.
import * as THREE from '../../vendor/three.module.js';
import { TOWN } from './palette.js';

/** Values every material reads: time in seconds, and dusk from 0 (afternoon) to 1 (dusk). */
export const shared = {
  uTime: { value: 0 }, uDusk: { value: 0 }, uWind: { value: new THREE.Vector2(0.8, 0.35) },
  // the cutaway: what stands between the camera and the thing being watched opens up. xyz = the point watched, w = radius (0 = off)
  uCut: { value: new THREE.Vector4(0, 0, 0, 0) },
};

/**
 * A matt, painted surface lit by the sun and the sky, with shadows.
 * @param {object} o
 * @param {THREE.Texture} [o.map]        colour texture
 * @param {number|string} [o.color]      tint (multiplies the texture and the vertex colours)
 * @param {boolean} [o.vertexColors]     use the geometry's `color` attribute (default true)
 * @param {number} [o.side]              THREE.FrontSide (default) or THREE.DoubleSide for thin cloth and leaves
 * @param {number} [o.alphaTest]         cut-out threshold for textures with holes
 * @param {number|string} [o.glow]       colour that lights up at dusk (windows, lamps, the forge); none by default
 * @param {number} [o.glowDay]           how much of the glow also shows in the afternoon, 0..1 (default 0)
 * @param {boolean} [o.leads]          the texture is a painted leaded window: the light shows through the dark glass, not the pale leads
 * @param {number} [o.sway]              cloth and leaves: how far, in metres, the surface moves in the wind. The
 *                                       geometry needs a float attribute `swayWeight` (0 = pinned, 1 = free).
 */
export function surface(o = {}) {
  const m = new THREE.MeshLambertMaterial({
    map: o.map || null, color: new THREE.Color(o.color ?? 0xffffff), vertexColors: o.vertexColors ?? true,
    side: o.side ?? THREE.FrontSide, alphaTest: o.alphaTest ?? 0,
  });
  const glow = o.glow != null ? new THREE.Color(o.glow) : null, sway = o.sway || 0;
  m.userData.glow = glow; m.userData.sway = sway;
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = shared.uTime; sh.uniforms.uDusk = shared.uDusk; sh.uniforms.uWind = shared.uWind; sh.uniforms.uCut = shared.uCut;
    sh.uniforms.uGlow = { value: glow || new THREE.Color(0) }; sh.uniforms.uGlowDay = { value: o.glowDay || 0 }; sh.uniforms.uSway = { value: sway };
    if (sway) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uSway; uniform vec2 uWind; attribute float swayWeight;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec4 wp = modelMatrix * vec4(position, 1.0);
            float ph = wp.x * 0.9 + wp.z * 1.3 + wp.y * 0.6;
            float s = sin(uTime * 2.1 + ph) * 0.6 + sin(uTime * 3.7 + ph * 1.7) * 0.4;
            transformed.xz += uWind * (s * uSway * swayWeight);
            transformed.y += cos(uTime * 2.6 + ph) * uSway * 0.25 * swayWeight; }`);
    }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCutPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n vCutPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uDusk; uniform vec3 uGlow; uniform float uGlowDay; uniform vec4 uCut; varying vec3 vCutPos;')
      // roofs and walls in front of what is being watched are dithered away, so a house never hides the walker
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (uCut.w > 0.0 && vCutPos.y > 1.5) {
          vec3 toCam = cameraPosition - uCut.xyz; float len = length(toCam); vec3 dir = toCam / len;
          vec3 rel = vCutPos - uCut.xyz; float along = dot(rel, dir);
          if (along > uCut.w * 0.6 && along < len) {
            float r = length(rel - dir * along) / (uCut.w * (1.0 + along / len));
            float keep = smoothstep(0.75, 1.0, r) + (1.0 - smoothstep(1.5, 2.6, vCutPos.y));
            if (keep < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
          }
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 totalEmissiveRadiance += uGlow * mix(uGlowDay, 1.0, uDusk) * ${o.leads ? 'mix(0.1, 0.86, smoothstep(0.42, 0.14, dot(sampledDiffuseColor.rgb, vec3(0.35, 0.6, 0.05))))' : 'mix(0.06, 1.0, smoothstep(0.03, 0.3, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))))'};`);
    paint(sh);
  };
  m.customProgramCacheKey = () => `surface:${sway ? 1 : 0}${o.leads ? 'l' : ''}`;
  return m;
}

/** The painted look shared by every lit material: soft banded light and a warm wash in the shadows. */
export function paint(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
    { float l = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
      float band = smoothstep(0.0, 1.0, l * 1.15);
      outgoingLight = mix(outgoingLight * vec3(0.97, 0.96, 1.0), outgoingLight * vec3(1.02, 1.0, 0.97), band); }
    #include <opaque_fragment>`);
}

const rgb = c => `pow(vec3(${c.map(v => v.toFixed(3)).join(', ')}), vec3(2.2))`;
/**
 * The open ground, painted in one piece: olive grass, sand, packed earth and sunk cobbles run into each other with
 * ragged, grassy edges instead of meeting along polygon sides.
 * @param {THREE.Texture} splat  r: signed distance into trodden ground (0.5 = its edge, full range 8 m), g: how cobbled,
 *                               b: worn earth round houses, a: scuffed ochre (the duel ground)
 * @param {number} half          half the width in metres of the square the splat covers, centred on the town's origin
 * @param {{grass, dirt, cobble}} tex
 */
export function groundSurface(splat, half, tex) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tSplat: { value: splat }, tGrass: { value: tex.grass }, tDirt: { value: tex.dirt }, tCobble: { value: tex.cobble } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D tSplat, tGrass, tDirt, tCobble; varying vec3 vWp;
        float gh(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
        float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }
        float gf(vec2 p) { return gn(p) * 0.55 + gn(p * 2.3 + 7.1) * 0.28 + gn(p * 5.1 + 3.7) * 0.17; }
        float gl(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 p = vWp.xz; vec4 s = texture2D(tSplat, p / ${(half * 2).toFixed(1)} + 0.5);
          float big = gf(p * 0.045), mid = gf(p * 0.16 + 11.0), fine = gf(p * 0.9 + 5.0), tuft = gn(p * vec2(5.5, 3.2));
          // grass: olive, going dry in patches and deeper in others
          float bl = gl(texture2D(tGrass, p * 0.14).rgb) / 0.145;
          vec3 grass = mix(${rgb(TOWN.grass)}, ${rgb(TOWN.grassDry)}, smoothstep(0.5, 0.72, big) * 0.55 + smoothstep(0.58, 0.75, mid) * 0.35);
          grass = mix(grass, ${rgb(TOWN.grassDeep)}, smoothstep(0.52, 0.3, mid) * 0.55) * mix(1.0, bl, 0.34);
          // trodden ground: sand, paler where it is driest, ochre where it is scuffed
          float dt = gl(texture2D(tDirt, p * 0.11).rgb) / 0.2;
          vec3 sand = mix(${rgb(TOWN.sand)}, ${rgb(TOWN.sandPale)}, smoothstep(0.45, 0.66, mid) * 0.8);
          sand = mix(sand, ${rgb(TOWN.ochre)}, clamp(smoothstep(0.56, 0.62, gf(p * 0.23 + 31.0)) * 0.5 + smoothstep(0.35, 0.6, s.a + (fine - 0.5) * 0.5) * 0.6, 0.0, 0.8));
          sand *= mix(1.0, dt, 0.16);
          // cobbles half sunk in it, showing in some places and trodden over in others
          float cb = gl(texture2D(tCobble, p * 0.44).rgb) / 0.3, show = smoothstep(0.38, 0.62, s.g * 0.72 + (mid - 0.5) * 1.3);
          sand = mix(sand, ${rgb(TOWN.cobble)} * clamp(cb, 0.6, 1.2), show * (0.5 + 0.3 * s.g));
          float edge = (s.r - 0.5) * 8.0 + (gf(p * 0.42 + 3.0) - 0.5) * 2.6 + (tuft - 0.5) * 0.5;
          float worn = smoothstep(0.3, 0.75, s.b + (gf(p * 0.5) - 0.5) * 0.9);
          vec3 earth = mix(${rgb(TOWN.earth)}, sand, 0.28) * mix(1.0, dt, 0.3);
          vec3 g = mix(grass, mix(grass, ${rgb(TOWN.ochre)}, 0.5), smoothstep(-2.4, -0.2, edge) * 0.7);   // thin dry turf along the edge
          g = mix(g, earth, worn * 0.85);
          float in1 = smoothstep(-0.25, 0.25, edge);
          g = mix(g, mix(sand, earth, worn * 0.4), in1);
          diffuseColor.rgb *= g; }`);
    paint(sh);
  };
  m.customProgramCacheKey = () => 'ground';
  return m;
}

/** Canal water: the geometry needs uv along the flow (u across, v along). */
export function waterSurface() {
  const m = new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(...TOWN.water, THREE.SRGBColorSpace), transparent: true, opacity: 0.95 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = shared.uTime; sh.uniforms.uDusk = shared.uDusk;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; uniform float uDusk; varying vec3 vWp;
        float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 p = vWp.xz * 0.55; float t = uTime * 0.35;
          float n = wn(p * vec2(1.0, 2.2) + vec2(t, t * 0.6)) * 0.6 + wn(p * 3.1 - vec2(t * 1.4, 0.0)) * 0.4;
          float glint = smoothstep(0.76, 0.84, n) * 0.5;
          diffuseColor.rgb = mix(diffuseColor.rgb * 0.86, diffuseColor.rgb * 1.14, n) + glint * mix(vec3(0.35, 0.32, 0.25), vec3(0.3, 0.2, 0.1), uDusk); }`);
    paint(sh);
  };
  return m;
}
