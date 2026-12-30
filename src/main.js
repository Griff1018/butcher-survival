import * as T from 'three';
import { loadHer, V } from './rig.js';
import { Motion, ATTACKS, stride } from './motion.js';
import { World, Gore, HALF } from './world.js';
import { ready } from './physics.js';
import { Post } from './post.js';
import { wake, play } from './sound.js';

const $ = i => document.getElementById(i), clamp = T.MathUtils.clamp, lerp = T.MathUtils.lerp, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const canvas = $('c'), gl = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance' }); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.toneMapping = T.NoToneMapping; gl.outputColorSpace = T.LinearSRGBColorSpace; gl.info.autoReset = false;
await ready();
const scene = new T.Scene(), cam = new T.PerspectiveCamera(80, 1, .05, 90), post = new Post(gl), world = new World(scene), gore = new Gore(scene);
const [her, data] = await Promise.all([loadHer(), fetch('assets/her.json').then(r => r.json())]), motion = new Motion(her, data.turns);

// ---- 手感：全部数字在这里
const FEEL = { run: 11.5, accel: 120, brake: 95, turn: 26, dash: 34, dashTime: .15, dashCost: 1, dashMax: 3, dashBack: 1.5, reach: 2.7, cone: 1.35, stop: .04, stopHeavy: .085, fov: 74 };
const P = { x: V(0, 0, 8), v: V(), face: Math.PI, yaw: Math.PI, pitch: .1, dash: null, dashes: 3, attack: null, queue: 0, combo: 0, comboT: 0, n: 0, stop: 0, shake: 0, kick: 0, rush: 0, hit: 0, gore: .22, step: 0, wasV: V(), acc: V(), wasYaw: 0, look: V() };
const keys = new Set(), way = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
let playing = false;
const press = k => { if (k === 'dash') dash(); if (k === 'slash') P.queue = .16; };
addEventListener('keydown', e => { if (e.code === 'Space') e.preventDefault(); if (e.repeat) return; keys.add(e.code); if (playing && (e.code === 'Space' || e.code === 'ShiftLeft')) press('dash'); }); addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
const start = () => { wake(); canvas.requestPointerLock?.()?.catch?.(() => { }); playing = true; $('gate').hidden = true; };
$('gate').addEventListener('click', start); canvas.addEventListener('mousedown', e => { if (!document.pointerLockElement) return start(); if (e.button === 0) { press('slash'); P.held = true; } }); addEventListener('mouseup', () => P.held = false); addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && playing) { playing = false; keys.clear(); P.held = false; $('gate').hidden = false; } });
addEventListener('mousemove', e => { if (!document.pointerLockElement) return; P.yaw -= e.movementX * .0023; P.pitch = clamp(P.pitch + e.movementY * .0021, -.7, .95); });

const wish = () => { let x = 0, z = 0; for (const k in way) if (keys.has(k)) { x += way[k][0]; z += way[k][1]; } if (!x && !z) return null; const l = Math.hypot(x, z), s = Math.sin(P.yaw), c = Math.cos(P.yaw); return V((s * z - c * x) / l, 0, (c * z + s * x) / l); };
function dash() { if (P.dashes < FEEL.dashCost || P.dash) return; P.dashes -= FEEL.dashCost; const d = wish() || V(Math.sin(P.yaw), 0, Math.cos(P.yaw)); P.attack = null; P.dash = { t: 0, d, n: ++P.n }; P.shake = Math.max(P.shake, .25); play('dash'); }
function near() { let b = null, s = 6; for (const m of world.meat) { const dx = m.x - P.x.x, dz = m.z - P.x.z, d = Math.hypot(dx, dz), a = Math.abs(wrap(Math.atan2(dx, dz) - P.yaw)); if (d < s && a < 1.0) { s = d; b = { m, d, a: Math.atan2(dx, dz) }; } } return b; }
function slash() {
  const id = P.comboT > 0 ? P.combo : 0, A = ATTACKS[id], t = near(), w = wish(); P.combo = (id + 1) % ATTACKS.length; P.attack = { id, t: 0, n: ++P.n, done: false }; P.queue = 0; P.aim = t ? t.a : P.yaw; P.trail = [];
  const go = t && t.d < 6 ? clamp((t.d - 1.25) / .1, 0, A.push * 1.6) : A.push * (w ? 1 : .55), a = P.aim, keep = Math.max(0, P.v.x * Math.sin(a) + P.v.z * Math.cos(a)); const f = t && t.d < 6 ? go : Math.max(go, keep); P.v.set(Math.sin(a) * f, 0, Math.cos(a) * f); play('swing', A.heavy);
}
const tmp = V(), arc = V();
function strike(A) {
  const f = P.aim; let any = false, split = false; arc.copy(motion.tip).applyMatrix4(her.root.matrixWorld);
  for (const m of world.meat) { const dx = m.x - P.x.x, dz = m.z - P.x.z, d = Math.hypot(dx, dz); if (d > FEEL.reach + .3 || d > .7 && Math.abs(wrap(Math.atan2(dx, dz) - f)) > (A.spin ? 3.2 : FEEL.cone)) continue; any = true; const side = [-1, 1, 0, 1, 0][ATTACKS.indexOf(A)], dir = V(Math.sin(f) - side * -Math.cos(f) * 1.1, 0, Math.cos(f) + side * -Math.sin(f) * 1.1).normalize(), at = tmp.set(P.x.x + dx * .72, 1.15 + Math.random() * .5, P.x.z + dz * .72), br = world.cut(m, at, dir, A.heavy ? 5 : 2.8); split ||= br; gore.spray(tmp, V(dir.x, .35, dir.z), br ? 150 : A.heavy ? 80 : 42, br ? 8.5 : 7, .62); gore.spray(tmp, V(-Math.sin(f) * .6, .3, -Math.cos(f) * .6), 14, 4, .6); }
  if (any) { P.stop = split || A.heavy ? FEEL.stopHeavy : FEEL.stop; P.shake = Math.max(P.shake, split || A.heavy ? 1 : .55); P.kick = split || A.heavy ? 1 : .5; P.hit = 1; P.gore = Math.min(1, P.gore + .02); play('flesh', A.heavy); if (split) play('split'); }
}

// ---- 刀光：刀尖真正走过的路，再往外延伸
const TR = 56, tg = new T.BufferGeometry(), ta = new T.BufferAttribute(new Float32Array(TR * 6), 3), tb = new T.BufferAttribute(new Float32Array(TR * 4), 2); tg.setAttribute('position', ta); tg.setAttribute('uv', tb); tg.setIndex(Array.from({ length: TR - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
const trail = new T.Mesh(tg, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float k;void main(){float a=pow(u.x,1.6),e=smoothstep(.0,.55,u.y)*smoothstep(1.,.93,u.y);float core=smoothstep(.80,.95,u.y)*smoothstep(1.,.965,u.y);gl_FragColor=vec4((vec3(.85,.06,.03)*e*.55+vec3(3.4,2.5,2.1)*core)*a*k,1.);}' })); trail.frustumCulled = false; trail.renderOrder = 5; scene.add(trail);
P.trail = []; let clock = 0;
function ribbon() {
  const L = P.trail; while (L.length && clock - L[0].t > .11) L.shift(); trail.visible = L.length > 2; if (!trail.visible) return; const A = ta.array, B = tb.array, q = V();
  const cr = (k, u, i) => { const p = j => L[clamp(j, 0, L.length - 1)][k], a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2), u2 = u * u, u3 = u2 * u; return q.set(0, 0, 0).addScaledVector(a, -.5 * u3 + u2 - .5 * u).addScaledVector(b, 1.5 * u3 - 2.5 * u2 + 1).addScaledVector(c, -1.5 * u3 + 2 * u2 + .5 * u).addScaledVector(d, .5 * u3 - .5 * u2); };
  for (let i = 0; i < TR; i++) { const f = i / (TR - 1) * (L.length - 1), j = Math.min(L.length - 2, Math.floor(f)); cr('a', f - j, j).toArray(A, i * 6); cr('b', f - j, j).toArray(A, i * 6 + 3); const age = 1 - (clock - lerp(L[j].t, L[j + 1].t, f - j)) / .11; B.set([age, 0, age, 1], i * 4); } ta.needsUpdate = tb.needsUpdate = true;
}

function simulate(real) {
  let dt = real; if (P.stop > 0) { P.stop -= real; dt = real * .06; } clock += dt; const h = 3, e = her.root;
  P.queue -= real; if (P.held && P.queue <= 0) P.queue = .05; P.comboT -= dt; P.dashes = Math.min(FEEL.dashMax, P.dashes + dt * FEEL.dashBack);
  if (P.queue > 0 && !P.dash && (!P.attack || P.attack.t > ATTACKS[P.attack.id].chain)) slash();
  const w = playing || P.demo ? P.demo?.wish || wish() : null;
  if (P.dash) { const D = P.dash; D.t += dt; const s = FEEL.dash * (1 - .45 * clamp(D.t / FEEL.dashTime, 0, 1)); if (D.t < FEEL.dashTime) P.v.copy(D.d).multiplyScalar(s); else if (D.t > .2) P.dash = null; else P.v.multiplyScalar(Math.exp(-dt * 6)); }
  else { const busy = P.attack && P.attack.t < ATTACKS[P.attack.id].chain, max = FEEL.run, tx = w ? w.x * max : 0, tz = w ? w.z * max : 0, a = (w ? FEEL.accel : FEEL.brake) * (busy ? .32 : 1) * dt, dx = tx - P.v.x, dz = tz - P.v.z, l = Math.hypot(dx, dz); if (l > a) { P.v.x += dx / l * a; P.v.z += dz / l * a; } else { P.v.x = tx; P.v.z = tz; } }
  P.x.addScaledVector(P.v, dt); for (const s of world.solid) { const dx = P.x.x - s.x, dz = P.x.z - s.z, d = Math.hypot(dx, dz), r = s.r + .35; if (d < r) { P.x.x = s.x + dx / d * r; P.x.z = s.z + dz / d * r; } } world.phys.block(P.x); P.x.x = clamp(P.x.x, -HALF + .6, HALF - .6); P.x.z = clamp(P.x.z, -HALF + .6, HALF - .6);
  // 面向：砍的时候对着目标，跑的时候对着跑的方向
  const sp = Math.hypot(P.v.x, P.v.z), mv = Math.atan2(P.v.x, P.v.z), want = P.attack ? P.aim : P.dash ? (Math.abs(wrap(Math.atan2(P.dash.d.x, P.dash.d.z) - P.yaw)) < .9 ? Math.atan2(P.dash.d.x, P.dash.d.z) : P.yaw) : sp > 1.5 ? mv : P.face; P.face += wrap(want - P.face) * (1 - Math.exp(-dt * (P.attack ? 60 : FEEL.turn)));
  const A = P.attack && ATTACKS[P.attack.id], c = Math.cos(P.face), s = Math.sin(P.face), local = v => V(v.x * c - v.z * s, 0, v.x * s + v.z * c); if (dt > 1e-5) { tmp.copy(P.v).sub(P.wasV).divideScalar(dt); P.acc.lerp(local(tmp), 1 - Math.exp(-dt * 22)); } P.wasV.copy(P.v);
  // 动作每帧走三小步，刀尖的弧线才圆
  for (let k = 0; k < h; k++) { const d = dt / h; if (P.attack) { const t0 = P.attack.t; P.attack.t += d; if (!P.attack.done && P.attack.t >= A.hit) { P.attack.done = true; strike(A); } if (P.attack.t >= A.dur) { P.attack = null; P.comboT = .35; } else if (P.attack.t > A.chain) P.comboT = .35; }
    motion.update(d, { speed: sp, dir: wrap(mv - P.face) * (sp > .6 ? 1 : 0), acc: P.acc, attack: P.attack, dash: P.dash && { t: P.dash.t, n: P.dash.n, dir: wrap(Math.atan2(P.dash.d.x, P.dash.d.z) - P.face) }, look: P.pitch - .1 });
    e.position.copy(P.x); e.rotation.y = P.face + motion.spin; e.updateMatrixWorld(true); if (P.attack && P.attack.t < A.hit + .1) { const a = motion.heel.clone().applyMatrix4(e.matrixWorld), b = motion.tip.clone().applyMatrix4(e.matrixWorld); P.trail.push({ t: clock - dt + d * (k + 1), a, b: b.add(b.clone().sub(a).multiplyScalar(1.5)) }); } }
  const yaw = e.rotation.y, spin = wrap(yaw - P.wasYaw); P.wasYaw = yaw; const cy = Math.cos(yaw), sy = Math.sin(yaw), L = v => V(v.x * cy - v.z * sy, 0, v.x * sy + v.z * cy), wind = L(P.v).multiplyScalar(-1), acc = L(tmp.copy(P.v).sub(P.lastV || P.v).divideScalar(Math.max(dt, 1e-4))).multiplyScalar(-.35).clampLength(0, 26); P.lastV = P.v.clone();
  her.gore.value = P.gore; if (dt > 1e-5) her.update(dt, { wind, accel: acc, spin });
  // 脚步
  if (sp > 3 && !P.dash) { P.step += dt * stride(sp).hz * 2; if (P.step > 1) { P.step -= 1; play('step', sp / 11); P.shake = Math.max(P.shake, .06); } }
  world.update(dt, P.x, cam.position); gore.update(dt); ribbon(); P.hit *= Math.exp(-real * 9); P.rush += (((P.dash && P.dash.t < .16) ? 1 : clamp((sp - 9) / 40, 0, .1)) - P.rush) * (1 - Math.exp(-real * 22));
  // 镜头：紧跟，速度越快越往后拉、视野越开
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw); P.look.x += (P.x.x - P.look.x) * (1 - Math.exp(-real * 38)); P.look.z += (P.x.z - P.look.z) * (1 - Math.exp(-real * 38)); const dist = 2.45 + .35 * clamp(sp / 12, 0, 1.6), cp = Math.cos(P.pitch), o = V(P.look.x - fz * .5, 1.52, P.look.z + fx * .5), back = V(-fx * cp, Math.sin(P.pitch), -fz * cp); let d = dist; for (const s of world.solid) { const ox = s.x - o.x, oz = s.z - o.z, t = ox * back.x + oz * back.z; if (t > 0 && t < d) { const q = Math.hypot(ox - back.x * t, oz - back.z * t); if (q < s.r) d = Math.max(.9, t - Math.sqrt(s.r * s.r - q * q)); } }
  cam.position.copy(o).addScaledVector(back, d); cam.position.x = clamp(cam.position.x, -HALF + .2, HALF - .2); cam.position.z = clamp(cam.position.z, -HALF + .2, HALF - .2); cam.position.y = Math.max(.18, cam.position.y); cam.lookAt(o.x + fx * 6 * cp, o.y - Math.sin(P.pitch) * 6, o.z + fz * 6 * cp);
  P.shake *= Math.exp(-real * 11); P.kick *= Math.exp(-real * 10); const t = performance.now() * .001, k = P.shake * .045; cam.position.x += Math.sin(t * 91) * k; cam.position.y += Math.sin(t * 77 + 1) * k; const rl = A && P.attack ? A.roll * Math.exp(-P.attack.t * 9) * .35 : 0; P.roll = lerp(P.roll || 0, rl - L(P.v).x * 0 - (P.v.x * fz - P.v.z * fx) * .0028, 1 - Math.exp(-real * 14)); cam.rotateZ(P.roll); const fov = FEEL.fov + clamp(sp, 0, 34) * .55 - P.kick * 7; cam.fov = lerp(cam.fov, fov, 1 - Math.exp(-real * 16)); cam.updateProjectionMatrix();
}
const pips = [...document.querySelectorAll('#dash i')]; const hud = () => pips.forEach((p, i) => p.style.setProperty('--f', clamp(P.dashes - i, 0, 1).toFixed(3)));
const bodies = [{ mesh: her.mesh, was: new T.Matrix4() }]; let quality = .8, slow = 0;
function size() { const r = Math.min(devicePixelRatio, 1.25, 1280 / innerWidth) * quality; gl.setPixelRatio(r); gl.setSize(innerWidth, innerHeight, false); const s = gl.getDrawingBufferSize(new T.Vector2()); post.size(s.x, s.y); post.first = true; cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); } addEventListener('resize', size);
const draw = dt => { gl.info.reset(); post.render(scene, cam, bodies, dt, { rush: P.rush, hit: P.hit }); hud(); };
let last = 0, fps = 60; function frame(t) { if (!G.hold) { const dt = clamp((t - last) / 1000, .001, .034); if (last) fps = lerp(fps, 1000 / Math.max(1, t - last), .05); simulate(dt); draw(dt); /* 跟不上 55 帧就降一点分辨率 */ if (playing && fps < 55 && quality > .6) { if (++slow > 60) { quality -= .1; slow = 0; size(); } } else slow = Math.max(0, slow - 1); } last = t; requestAnimationFrame(frame); }
scene.add(her.root); P.wasYaw = P.face; P.look.copy(P.x);
const G = window.G = { P, her, motion, world, cam, gl, post, scene, FEEL, hold: false, press, dash, get fps() { return fps; }, get quality() { return quality; }, step(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) simulate(dt); draw(dt); }, draw, simulate };
simulate(1 / 60); her.settle(); size(); world.reflect(gl); for (let i = 0; i < 40; i++) simulate(1 / 60); $('load').hidden = true; $('gate').hidden = false; requestAnimationFrame(frame);
