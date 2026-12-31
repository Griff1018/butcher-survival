// 嘴：一张露齿的真人照片沿牙缝剪成上下两片，夹着一张真人口腔，浮在半空。闭着时什么都砍不动，只有张开要咬人时喉咙露出来，霰弹才打得进去。
import * as T from 'three';
import { surface } from './world.js';
import { limb, weld } from './gun.js';
const POOL = 5 /* 多的一张给「腹部巨口」（extra.js） */, W = 2.3, H = W * 452 / 678, SEAM = 236 / 452, bend = x => -.42 * (x / (W / 2)) ** 2; // SEAM：照片里上下牙之间那条缝的高度；bend：两边往后弯，不是一张平板
export const OPEN = .4; // 张到多大才算露出喉咙
// 恐怖滤镜：照片太干净，进场景会跳出来。压暗、抽掉肤色、加重反差；皮肤发灰长血丝，嘴唇发黑，牙发黄结垢，血从牙龈往下淌。
// uHurt 越高血越多；uHole 是枪打出来的洞（照片坐标和半径）；uRip 是挨打时整片肉的抖动
const NOISE = `uniform float uGlow, uHurt, uSeed, uUp; uniform vec3 uHole[8];
float h2(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p) { return n2(p) * .5 + n2(p * 2.1 + 7.) * .3 + n2(p * 4.3 + 3.) * .2; }`;
const FILTER = `{ vec2 q = vMapUv; vec3 c = diffuseColor.rgb; float l = dot(c, vec3(.3, .6, .1)), rd = (c.r - c.g) / (c.r + .02), tooth = 1. - smoothstep(.24, .44, rd), lip = smoothstep(.55, .74, rd), n = fb(q * vec2(9., 6.) + uSeed), m = fb(q * vec2(34., 22.) + uSeed * 3.);
  vec3 skin = vec3(.40, .37, .33) * pow(l, 1.25) * (.45 + .9 * n), lips = vec3(.30, .038, .042) * (pow(l, .9) * 2.4) * (.35 + 1.1 * n), teeth = mix(vec3(.17, .085, .03), vec3(.60, .50, .31), smoothstep(.12, .75, l) * smoothstep(.22, .62, m * .6 + n * .5)) * pow(l, .7);
  c = mix(mix(skin, lips, lip), teeth, tooth);
  float v = abs(fb(q * vec2(13., 10.) + uSeed + 1.6 * n) - .5); c = mix(c, vec3(.10, .008, .02), (1. - smoothstep(.0, .022, v)) * .75 * (1. - tooth));
  float y = uUp > .5 ? q.y - .478 : q.y - .16, run = n2(vec2(q.x * 46. + uSeed, 1.)) * .6 + n2(vec2(q.x * 17., uSeed)) * .4, len = (uUp > .5 ? .30 : .33) * (1. - run * (1.05 - .75 * uHurt)); float blood = smoothstep(.0, .03, y - (uUp > .5 ? .24 : .27) + len) * (1. - smoothstep(.24, .34, y)) * smoothstep(.62 - .42 * uHurt, .70 - .36 * uHurt, run + .25 * m);
  blood = max(blood, uHurt * smoothstep(.56, .66, n + .18 * uHurt)); float torn = 9.; for (int i = 0; i < 8; i++) if (uHole[i].z > 0.) { vec2 d = (q - uHole[i].xy) * vec2(1.5, 1.); torn = min(torn, length(d) - uHole[i].z * (.62 + .75 * n2(vec2(atan(d.y, d.x) * 2.6 + float(i) * 5., uSeed)))); }
  if (torn < 0.) discard; float rim = 1. - smoothstep(.0, .035, torn); blood = max(blood, 1. - smoothstep(.02, .085, torn + .05 * m)); c = mix(c, vec3(.17, .004, .006) * (.45 + 1.1 * m), clamp(blood, 0., 1.) * .93); c = mix(c, vec3(.05, .001, .002), rim * .8);
  c *= mix(.22, 1., smoothstep(.0, .26, q.x) * smoothstep(1., .74, q.x)) * (.86 + .28 * h2(gl_FragCoord.xy)); wet = clamp(blood + lip * .35, 0., 1.); diffuseColor.rgb = c; }`;
const horror = (m, U, up) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { uUp: { value: up } }); s.vertexShader = 'uniform float uRip, uPh;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  transformed.z += uRip * (.13 * sin(position.x * 7. + position.y * 5. - uPh) + .05 * sin(position.x * 17. - uPh * 1.7)); transformed.y += uRip * .06 * sin(position.x * 9. + uPh);`); s.fragmentShader = NOISE + "\n" + s.fragmentShader.replace('void main() {', 'void main() { float wet = 0.;').replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n' + FILTER).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(.72, .2, wet);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * uGlow;'); }; m.customProgramCacheKey = () => 'maw-horror'; return m; };
export class Maws {
  constructor(scene) {
    const load = f => { const t = new T.TextureLoader().load('assets/organ/' + f); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }, tex = { up: load('maw_up.png'), lo: load('maw_lo.png'), in: load('maw_in.jpg') };
    const flap = (() => { const g = new T.PlaneGeometry(W, H, 24, 10).translate(0, (SEAM - .5) * H, 0), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, bend(x) + .13 * Math.exp(-(((Math.abs(y) - .43) / .17) ** 2)) - .16 * (y / .7) ** 2); } g.computeVertexNormals(); return g; })(); // 唇鼓出来，牙陷在里面
    const back = (() => { const g = new T.SphereGeometry(1, 30, 20), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + .07 * Math.sin(x * 9 + y * 4) * Math.sin(z * 8 - y * 5) + .04 * Math.sin(x * 21 + z * 17); P.setXYZ(i, x * .92 * k, y * .56 * k, Math.min(z, .15) * .62 * k - .52); } const L = [g]; for (let i = 0; i < 9; i++) { const x = (i - 4) * .17, d = .55 + .35 * Math.abs(Math.sin(i * 4.1)); L.push(limb([[x, -.34, -.55], [x * 1.1 + .05 * Math.sin(i * 3), -.5 - d * .4, -.62], [x * .9, -.5 - d, -.55 + .1 * Math.sin(i * 7)]], t => .036 * (1 - .85 * t), 12, 7, .12)); } return weld(L); })(); // 后面是一团肉，拖着几条筋
    this.free = []; this.all = []; this.dead = []; const flesh = surface('flesh');
    for (let i = 0; i < POOL; i++) {
      const G = new T.Group(), U = { uGlow: { value: .3 }, uHurt: { value: 0 }, uSeed: { value: 1 }, uRip: { value: 0 }, uPh: { value: 0 }, uHole: { value: Array.from({ length: 8 }, () => new T.Vector3()) } }, skin = (t, u) => horror(new T.MeshStandardMaterial({ map: t, roughness: .6, metalness: 0, alphaTest: .5, side: T.DoubleSide }), U, u), mesh = (g, m, par) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; par.add(o); return o; };
      G.visible = false; scene.add(G); const up = new T.Group(), lo = new T.Group(), mu = skin(tex.up, 1), ml = skin(tex.lo, 0), mi = new T.MeshStandardMaterial({ map: tex.in, emissiveMap: tex.in, emissive: 0xff7a6a, emissiveIntensity: .25, color: 0x5a2420, roughness: .3 }); G.add(up, lo);
      mesh(flap, mu, up); mesh(flap, ml, lo).position.z = -.012; const hole = mesh(new T.PlaneGeometry(1.62, 1.16), mi, G); hole.position.z = -.27; hole.castShadow = false; mesh(back, flesh, G); const lump = G.children.at(-1), d = { G, up, lo, hole, lump, mi, U, k: 0, kv: 0, dx: 0, dz: 0, chat: 0, n: 0 }; this.all.push(d); this.free.push(d);
    }
  }
  take() { const d = this.free.pop(); if (d) { d.G.visible = d.hole.visible = d.lump.visible = true; d.rise = d.k = d.kv = d.chat = d.n = 0; d.U.uHurt.value = d.U.uRip.value = 0; d.U.uSeed.value = Math.random() * 40; for (const h of d.U.uHole.value) h.set(0, 0, 0); } return d || null; }
  give(d) { d.G.visible = false; if (!this.free.includes(d)) this.free.push(d); }
  // 闭着挨打：牙磕得咯咯响，整张嘴往后一顿，不出血。打不动，但看得出打到了
  clack(d, dir, f = 1) { d.kv = Math.max(d.kv, 3.2 * f); d.dx = dir.x; d.dz = dir.z; d.chat = .28; d.U.uRip.value = Math.max(d.U.uRip.value, .3 * f); }
  // 张着被打进喉咙：肉片像布一样抖开，照片上留下撕开的洞，血再也擦不掉
  wound(d, dir, left, shot) { d.kv = shot ? 8.5 : 1.5; d.dx = dir.x; d.dz = dir.z; d.U.uRip.value = shot ? 1.25 : .35; d.U.uHurt.value = Math.max(d.U.uHurt.value, Math.min(1, .35 + .65 * (1 - left))); if (shot) for (let i = 0; i < 4; i++) d.U.uHole.value[d.n++ % 8].set(.16 + .68 * Math.random(), i % 2 ? .60 + .22 * Math.random() : .18 + .20 * Math.random(), .045 + .05 * Math.random()); }
  // 死：上下两片扯开，各自翻着掉到地上
  burst(e, dir) { const d = e.maw, r = k => (Math.random() - .5) * k; d.t = 0; d.U.uHurt.value = 1; d.U.uRip.value = 1.4; d.hole.visible = d.lump.visible = false; d.fly = [d.up, d.lo].map((o, i) => ({ o, v: new T.Vector3(r(2), i ? 1.2 : 5.2, -3.2), w: new T.Vector3(i ? 3 + r(2) : -6 + r(2), r(4), (i ? -1 : 1) * (2.5 + r(2))) })); this.dead.push(d); }
  update(dt) {
    for (const d of this.all) { const U = d.U; U.uPh.value += dt * 34; U.uRip.value *= Math.exp(-dt * 5.5); d.kv += (-150 * d.k - 13 * d.kv) * dt; d.k += d.kv * dt; d.chat = Math.max(0, d.chat - dt); }
    this.dead = this.dead.filter(d => { d.t += dt; for (const p of d.fly) { p.v.y -= 17 * dt; p.o.position.addScaledVector(p.v, dt); const low = .12 - d.G.position.y / d.G.scale.y; if (p.o.position.y < low) { p.o.position.y = low; p.v.multiplyScalar(.2); p.v.y = 0; p.w.multiplyScalar(.1); p.o.rotation.x += (-1.5 - p.o.rotation.x) * Math.min(1, dt * 14); } p.o.rotation.x += p.w.x * dt; p.o.rotation.y += p.w.y * dt; p.o.rotation.z += p.w.z * dt; } if (d.t > 2.4) d.G.position.y -= dt * .5; if (d.t < 3) return true; this.give(d); return false; });
  }
  clear() { for (const d of this.dead) this.give(d); this.dead = []; }
  // e.gape：0 闭紧，1 张到最大。平时嘴角抽动、磨牙；蓄力时越张越大；咬到就合上；被弹反时卡着合不拢
  pose(e, dt) {
    const d = e.maw, t = e.age, bite = e.st === 'leap', to = e.jam > 0 ? .95 + .05 * Math.sin(t * 40) : e.st === 'wind' ? Math.min(1, .12 + 1.25 * Math.max(0, e.t) / e.wind) : bite && !e.done ? 1 : e.st === 'run' ? .05 + .05 * Math.max(0, Math.sin(t * 7.3) * Math.sin(t * 1.9)) : 0; e.jam = Math.max(0, (e.jam || 0) - dt);
    e.gape = (e.gape || 0) + (to - (e.gape || 0)) * (1 - Math.exp(-dt * (to < (e.gape || 0) ? 38 : 13))); d.rise = Math.min(1, d.rise + dt * 2.2); const g = e.gape, j = e.jit * .05, r = () => (Math.random() - .5) * j;
    const cl = d.chat > 0 ? .055 * Math.abs(Math.sin(t * 58)) * d.chat / .28 : 0; d.G.position.set(e.x.x + r() + d.dx * d.k, (1.36 + .07 * Math.sin(t * 1.7) + .05 * g) * e.s - 2.6 * (1 - d.rise) ** 3, e.x.z + r() + d.dz * d.k); d.G.rotation.set(-.10 * g + (bite ? .22 : 0) - .55 * d.k, e.face, .05 * Math.sin(t * 1.1)); d.G.scale.setScalar(e.s);
    d.up.position.set(0, .40 * g + cl, -.05 * g); d.up.rotation.set(-.2 * g, 0, .02 * Math.sin(t * 5.1) * (1 - g)); d.lo.position.set(0, -.46 * g - cl, -.05 * g); d.lo.rotation.set(.22 * g, 0, -.03 * Math.sin(t * 4.3) * (1 - g)); d.hole.scale.set(1, Math.max(.02, g), 1); d.hole.visible = g > .08;
    const f = e.flash * e.flash; d.U.uGlow.value = .3 + 1.1 * f; d.mi.emissiveIntensity = .12 + .22 * g + 1.4 * f;
  }
}
