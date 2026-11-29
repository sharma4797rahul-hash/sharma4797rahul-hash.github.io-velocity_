import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const MODEL_URL = './assets/porsche-911-gt3-rs_2023.glb';
const $ = s => document.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sstep = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const mobile = matchMedia('(max-width:768px)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
const lowPower = (mobile && (navigator.hardwareConcurrency || 4) <= 4) || (navigator.deviceMemory && navigator.deviceMemory <= 2);

function fail(msg) {
  $('#loader').classList.add('done');
  $('#errtext').textContent = msg;
  $('#error').hidden = false;
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('#scene'), antialias: !lowPower, powerPreference: 'high-performance' });
} catch (e) { fail('WebGL is not available in this browser.'); throw e; }

let pixelRatio = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2);
renderer.setPixelRatio(pixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const BG = 0x07080a;
const scene = new THREE.Scene();
scene.background = new THREE.Color(BG);
scene.fog = new THREE.FogExp2(BG, mobile ? 0.0034 : 0.0028);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.38;

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 3000);

/* ---------- lights ---------- */
scene.add(new THREE.HemisphereLight(0x8d9bb0, 0x050506, 0.32));
const key = new THREE.DirectionalLight(0xffeedd, 3.0);
const sm = lowPower ? 1024 : mobile ? 1024 : 2048;
key.castShadow = true;
key.shadow.mapSize.set(sm, sm);
Object.assign(key.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 160 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.04;
scene.add(key, key.target);
const rim = new THREE.DirectionalLight(0x9fb4d6, 1.3);
scene.add(rim, rim.target);

/* ---------- procedural asphalt / grain ---------- */
function grainCanvas(lines) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'), img = g.createImageData(512, 512);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 20 + Math.random() * 20 + (Math.random() < 0.025 ? 28 : 0);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  if (lines) {
    const e = 1.5 / 14; g.fillStyle = 'rgba(205,205,198,.85)';
    g.fillRect(512 * (e + 0.012), 0, 512 * 0.012, 512);
    g.fillRect(512 * (1 - e - 0.024), 0, 512 * 0.012, 512);
    for (let y = 0; y < 512; y += 128) g.fillRect(512 * 0.4975, y, 512 * 0.005, 64);
  }
  return c;
}
function tex(canvas, rx = 1, ry = 1, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = lowPower ? 2 : 8; return t;
}
const roadTex = tex(grainCanvas(true));
const asphalt = new THREE.MeshStandardMaterial({ map: roadTex, bumpMap: roadTex, bumpScale: 0.7, roughness: 0.86, metalness: 0.0, side: THREE.DoubleSide });
const concrete = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.8, metalness: 0.2, side: THREE.DoubleSide });
const steel = new THREE.MeshStandardMaterial({ color: 0x30343a, roughness: 0.42, metalness: 0.85, side: THREE.DoubleSide });
const rail = new THREE.MeshStandardMaterial({ color: 0x8b8f94, roughness: 0.34, metalness: 0.92, side: THREE.DoubleSide });

/* ---------- track path: one continuous closed curve ---------- */
const W = 11, TH = 1.4, HALF = 7;           // road width, thickness, half-width incl. shoulders
const pts = [];
const add = (...a) => { for (let i = 0; i < a.length; i += 3) pts.push(V(a[i], a[i + 1], a[i + 2])); };
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };

// start straight + ascent + wide right curve
add(-90, 0, 0, -45, 0, 0, 0, 0, 0, 50, 0, 0, 100, 3, 2, 150, 12, 10, 200, 26, 26, 245, 38, 52, 272, 42, 92, 280, 44, 130, 280, 44, 160);
const M = {};
M.loopA = V(280, 44, 160);
{ // vertical loop (teardrop, lateral drift so exit clears entry)
  const R = 30, drift = 34, off = 16, n = 72, O = M.loopA;
  for (let k = 1; k <= n; k++) {
    const th = (k / n) * Math.PI * 2, s = smooth(k / n);
    pts.push(V(O.x - off * s, O.y + R * (1 - Math.cos(th)), O.z + R * Math.sin(th) + drift * th / (Math.PI * 2)));
  }
  M.loopB = pts[pts.length - 1].clone();
}
add(M.loopB.x, M.loopB.y, M.loopB.z + 22);
{ // corkscrew: helix + 360 deg roll
  const O = pts[pts.length - 1].clone(), L = 170, drop = 22, r = 13, n = 60;
  M.corkA = O.clone();
  for (let k = 1; k <= n; k++) {
    const t = k / n, ph = Math.PI * 2 * smooth(t);
    pts.push(V(O.x - r * (1 - Math.cos(ph)), O.y - drop * smooth(t) + r * Math.sin(ph), O.z + L * t));
  }
  M.corkB = pts[pts.length - 1].clone();
}
// banked right turn (+z -> -x), S-section, right turn (-x -> -z), hill leg, right turn (-z -> +x)
add(261.6, 21, 403.1, 254.6, 19.5, 420, 243.5, 18, 434.5, 229, 16.5, 445.6, 212.1, 15, 452.6, 194, 14, 455);
add(155, 13, 463, 120, 12, 482, 85, 10, 470, 55, 8, 438, 20, 6, 425, -15, 5, 440, -50, 4, 462, -95, 3.5, 468);
add(-110.5, 3.4, 466, -125, 3.3, 460, -137.4, 3.2, 450.4, -147, 3.1, 438, -153, 3, 423.5, -155, 3, 408);
add(-155, 3, 360, -158, 7, 320, -166, 13, 280, -170, 15, 250, -160, 12, 215, -140, 8, 185, -132, 5, 155, -140, 3, 125, -150, 1.5, 95, -150, 0, 60);
add(-148, 0, 44.5, -142, 0, 30, -132.4, 0, 17.6, -120, 0, 8, -105.5, 0, 2);

const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
curve.arcLengthDivisions = 8000;
const L = curve.getLength();
const N = Math.round(L);
const ds = L / N;
const P = [], T = [];
for (let i = 0; i < N; i++) { const u = i / N; P.push(curve.getPointAt(u)); T.push(curve.getTangentAt(u).normalize()); }

const nearest = p => { let b = 0, bd = 1e12; for (let i = 0; i < N; i++) { const d = P[i].distanceToSquared(p); if (d < bd) { bd = d; b = i; } } return b; };
const iL0 = nearest(M.loopA), iL1 = nearest(M.loopB), iC0 = nearest(M.corkA), iC1 = nearest(M.corkB);
const inR = (i, a, b, m = 0) => i >= a - m && i <= b + m;

/* frames: rotation-minimising transport + closure fix + banking + corkscrew roll */
const Fn = [], Fr = [];
{
  const n = V(0, 1, 0); n.addScaledVector(T[0], -n.dot(T[0])).normalize();
  const base = [];
  for (let i = 0; i < N; i++) { if (i > 0) n.addScaledVector(T[i], -n.dot(T[i])).normalize(); base.push(n.clone()); }
  const e = n.clone().addScaledVector(T[0], -n.dot(T[0])).normalize();
  const r0 = V().crossVectors(T[0], base[0]);
  const delta = Math.atan2(e.dot(r0), e.dot(base[0]));
  const raw = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = T[(i - 1 + N) % N], b = T[(i + 1) % N];
    const k = (a.z * b.x - a.x * b.z) / (2 * ds);
    const masked = inR(i, iL0, iL1, 12) || inR(i, iC0, iC1, 12);
    raw[i] = masked ? 0 : clamp(-k * 26, -0.5, 0.5);
  }
  let bank = raw;
  for (let pass = 0; pass < 3; pass++) {
    const out = new Float32Array(N);
    for (let i = 0; i < N; i++) { let s = 0; for (let j = -10; j <= 10; j++) s += bank[(i + j + N) % N]; out[i] = s / 21; }
    bank = out;
  }
  for (let i = 0; i < N; i++) {
    let roll = -delta * i / N + bank[i];
    if (inR(i, iC0, iC1)) roll += Math.PI * 2 * smooth((i - iC0) / (iC1 - iC0));
    const right = V().crossVectors(T[i], base[i]);
    const up = base[i].clone().multiplyScalar(Math.cos(roll)).addScaledVector(right, Math.sin(roll)).normalize();
    Fn.push(up); Fr.push(V().crossVectors(T[i], up).normalize());
  }
}

/* ---------- track geometry ---------- */
function ribbon(profile, mat, vS, shadow = true) {
  const m = profile.length, pos = new Float32Array((N + 1) * m * 3), uv = new Float32Array((N + 1) * m * 2), idx = [];
  const t = V();
  for (let i = 0; i <= N; i++) {
    const k = i % N;
    for (let j = 0; j < m; j++) {
      t.copy(P[k]).addScaledVector(Fr[k], profile[j][0]).addScaledVector(Fn[k], profile[j][1]);
      const o = i * m + j; pos[o * 3] = t.x; pos[o * 3 + 1] = t.y; pos[o * 3 + 2] = t.z;
      uv[o * 2] = j / (m - 1); uv[o * 2 + 1] = i * ds / vS;
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, c = a + m; idx.push(a, c, a + 1, a + 1, c, c + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat); mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false;
  scene.add(mesh); return mesh;
}
roadTex.repeat.set(1, 1);
ribbon([[-HALF, 0], [HALF, 0]], asphalt, 24);                                         // asphalt + shoulders
ribbon([[-HALF, 0.01], [-HALF, -TH], [HALF, -TH], [HALF, 0.01]], concrete, 20);        // road slab body
ribbon([[-HALF - 0.05, 0.45], [-HALF - 0.05, 0.78]], rail, 10);                        // guard rails (lower)
ribbon([[-HALF - 0.05, 0.92], [-HALF - 0.05, 1.2]], rail, 10);                         // (upper)
ribbon([[HALF + 0.05, 0.45], [HALF + 0.05, 0.78]], rail, 10);
ribbon([[HALF + 0.05, 0.92], [HALF + 0.05, 1.2]], rail, 10);

{ // barrier posts, support pillars + cross beams (instanced)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V(1, 1, 1), p = V();
  const postIdx = []; for (let i = 0; i < N; i += 5) postIdx.push(i);
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 1.25, 0.16), steel, postIdx.length * 2);
  let c = 0;
  postIdx.forEach(i => [-1, 1].forEach(sd => {
    m4.makeBasis(V().copy(Fr[i]).negate(), Fn[i], T[i]); q.setFromRotationMatrix(m4);
    p.copy(P[i]).addScaledVector(Fr[i], sd * (HALF + 0.05)).addScaledVector(Fn[i], 0.6);
    posts.setMatrixAt(c++, m4.compose(p, q, sc));
  }));
  posts.castShadow = true; scene.add(posts);

  const spots = [];
  for (let i = 8; i < N; i += 20) {
    if (inR(i, iL0, iL1, 8) || inR(i, iC0, iC1, 8)) continue;
    const top = P[i].y - Fn[i].y * TH - 0.1; if (top > 3.5 && Fn[i].y > 0.5) spots.push([i, top]);
  }
  const cyl = new THREE.CylinderGeometry(0.65, 0.85, 1, 14); cyl.translate(0, 0.5, 0);
  const pil = new THREE.InstancedMesh(cyl, steel, spots.length);
  const beam = new THREE.InstancedMesh(new THREE.BoxGeometry(HALF * 2 + 1, 0.7, 1.4), steel, spots.length);
  spots.forEach(([i, top], k) => {
    pil.setMatrixAt(k, m4.compose(V(P[i].x, 0, P[i].z), new THREE.Quaternion(), V(1, top, 1)));
    m4.makeBasis(Fr[i], Fn[i], T[i]); q.setFromRotationMatrix(m4);
    beam.setMatrixAt(k, m4.compose(p.copy(P[i]).addScaledVector(Fn[i], -(TH + 0.35)), q, sc));
  });
  pil.castShadow = beam.castShadow = true; pil.receiveShadow = beam.receiveShadow = true;
  scene.add(pil, beam);
}

{ // ground
  const gt = tex(grainCanvas(false), 220, 220);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000),
    new THREE.MeshStandardMaterial({ map: gt, color: 0x2a2b2d, roughness: 0.95, metalness: 0 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(50, -0.03, 250); ground.receiveShadow = true; scene.add(ground);
}

/* ---------- sampling the circuit ---------- */
const fr = { p: V(), t: V(), n: V(), r: V() };
function frameAt(s) {
  const f = (((s % L) + L) % L) / ds, i0 = Math.floor(f) % N, i1 = (i0 + 1) % N, a = f - Math.floor(f);
  fr.p.lerpVectors(P[i0], P[i1], a);
  fr.t.lerpVectors(T[i0], T[i1], a).normalize();
  fr.n.lerpVectors(Fn[i0], Fn[i1], a);
  fr.r.crossVectors(fr.t, fr.n).normalize();
  fr.n.crossVectors(fr.r, fr.t).normalize();
  return fr;
}

/* ---------- the Porsche (loaded strictly from the supplied GLB) ---------- */
const car = new THREE.Group(), inner = new THREE.Group();
car.add(inner); scene.add(car); car.visible = false;
let carLoaded = false;
const lfill = $('#lfill'), ltext = $('#ltext');

new GLTFLoader().load(MODEL_URL, gltf => {
  const model = gltf.scene; inner.add(model); scene.updateMatrixWorld(true);
  const tires = [];
  model.traverse(o => { if (/^tire/i.test(o.name)) { const b = new THREE.Box3().setFromObject(o); tires.push({ c: b.getCenter(V()), h: b.max.y - b.min.y, minY: b.min.y }); } });
  let info = {};
  if (tires.length >= 4) {
    const sp = a => Math.max(...tires.map(t => t.c[a])) - Math.min(...tires.map(t => t.c[a]));
    const ax = sp('z') >= sp('x') ? 'z' : 'x';
    const sorted = tires.slice().sort((a, b) => a.c[ax] - b.c[ax]), half = sorted.length / 2;
    const lo = sorted.slice(0, half), hi = sorted.slice(half);
    const avg = (arr, f) => arr.reduce((s, t) => s + f(t), 0) / arr.length;
    const loH = avg(lo, t => t.h), hiH = avg(hi, t => t.h);
    const dir = loH < hiH ? -1 : 1;                           // front axle = smaller tyres (GT3 RS rear is larger)
    const wheelbase = Math.abs(avg(hi, t => t.c[ax]) - avg(lo, t => t.c[ax]));
    const k = 2.457 / wheelbase;                              // real GT3 RS wheelbase in metres
    const cx = avg(tires, t => t.c.x), cz = avg(tires, t => t.c.z), minY = Math.min(...tires.map(t => t.minY));
    model.scale.setScalar(k); model.position.set(-cx * k, -minY * k, -cz * k);
    inner.rotation.y = ax === 'z' ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? -Math.PI / 2 : Math.PI / 2);
    info = { axis: ax, forwardSign: dir, wheelbaseUnits: wheelbase, scale: k, rotY: inner.rotation.y, tires: tires.length };
  } else {                                                    // fallback: bounding box (no placeholder car is ever created)
    const b = new THREE.Box3().setFromObject(model), s = b.getSize(V()), c = b.getCenter(V());
    const k = 4.57 / Math.max(s.x, s.z);
    model.scale.setScalar(k); model.position.set(-c.x * k, -b.min.y * k, -c.z * k);
    info = { fallback: 'bounding-box', scale: k };
  }
  model.traverse(o => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { if (m && m.isMeshStandardMaterial) m.envMapIntensity = 1.2; }); }
  });
  carLoaded = true; car.visible = true;
  console.info('[VELOCITY] Porsche GLB loaded from', MODEL_URL, info);
  $('#modelstatus').textContent = 'Model: porsche-911-gt3-rs_2023.glb ✓';
  $('#loader').classList.add('done');
}, xhr => {
  if (xhr.lengthComputable) { const p = xhr.loaded / xhr.total; lfill.style.width = (p * 100).toFixed(0) + '%'; ltext.textContent = 'Loading Porsche 911 GT3 RS… ' + (p * 100).toFixed(0) + '%'; }
}, err => {
  console.error('[VELOCITY] GLB failed to load', err);
  fail('Could not load ' + MODEL_URL + '. Make sure the file exists at that path and that the site is served over http(s) (GitHub Pages or a local server) — opening index.html directly from disk blocks model loading. No substitute car is shown.');
});

/* ---------- scroll journey, cameras ---------- */
const B = [0, 0.14, 0.34, 0.54, 0.70, 0.88, 1];
const sideOf = ['left', 'right', 'left', 'right', 'left', 'left'];     // where the text sits
const names = ['Hero', 'The Ascent', 'The Loop', 'The Corkscrew', 'The Descent', 'Showcase'];
const sLoopA = iL0 * ds, sLoopB = iL1 * ds, sCB = iC1 * ds;
const KEYS = [[0, 0], [0.12, 40], [0.34, sLoopA - 40], [0.54, sLoopB + 25], [0.70, sCB + 40], [0.88, L - 420], [1, L]];
function targetS(p) {
  for (let i = 0; i < KEYS.length - 1; i++) if (p <= KEYS[i + 1][0]) { const a = KEYS[i], b = KEYS[i + 1]; return a[1] + (b[1] - a[1]) * clamp((p - a[0]) / (b[0] - a[0])); }
  return L;
}

const wUp = V(0, 1, 0), tmp = V(), tmp2 = V();
const pt = (f, ...c) => { const o = f.p.clone(); c.forEach(([v, k]) => o.addScaledVector(v, k)); return o; };
const SHOTS = [
  f => [pt(f, [f.t, -9], [f.n, 2.7]), pt(f, [f.t, 7], [f.n, 0.9]), 1],                                   // 0 rear follow
  f => [pt(f, [f.r, 8.5], [f.n, 1.0], [f.t, -1.5]), pt(f, [f.t, 1.5], [f.n, 0.7]), 0.6],               // 1 low side tracking
  f => [pt(f, [f.t, 7.5], [f.r, 5], [f.n, 1.5]), pt(f, [f.n, 0.6]), 0.5],                               // 2 front three-quarter
  f => [pt(f, [f.r, 62], [f.n, 20], [f.t, -26]), pt(f), 0],                                              // 3 wide establishing
  f => { const th = V(f.t.x, 0, f.t.z).normalize(); return [pt(f, [wUp, 55], [th, -16]), pt(f, [f.t, 9]), 0]; }, // 4 aerial
  f => [pt(f, [f.t, 2.8], [f.r, 3.3], [f.n, 0.7]), pt(f, [f.t, 1.2], [f.n, 0.45]), 0.5]                   // 5 close-up
];
const SK = [[0, 2], [0.12, 0], [0.22, 1], [0.30, 4], [0.36, 0], [0.44, 3], [0.54, 0], [0.60, 1], [0.70, 1], [0.78, 4], [0.88, 0], [0.95, 2], [1, 5]];

let vw = 1, vh = 1, dm = 1;
function resize() {
  vw = innerWidth; vh = innerHeight;
  renderer.setPixelRatio(pixelRatio); renderer.setSize(vw, vh, false);
  camera.aspect = vw / vh; camera.fov = vw / vh < 0.85 ? 56 : 38; dm = vw / vh < 0.85 ? 1.5 : 1;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

let motion = !matchMedia('(prefers-reduced-motion:reduce)').matches;
const mbtn = $('#motion');
const setMotion = on => { motion = on; mbtn.textContent = 'Motion: ' + (on ? 'On' : 'Off'); mbtn.setAttribute('aria-pressed', on); };
setMotion(motion); mbtn.onclick = () => setMotion(!motion);
$('#restart').onclick = () => scrollTo({ top: 0, behavior: 'smooth' });

const mouse = { x: 0, y: 0 }, mS = { x: 0, y: 0 };
addEventListener('pointermove', e => { mouse.x = e.clientX / vw * 2 - 1; mouse.y = e.clientY / vh * 2 - 1; });

const panels = [...document.querySelectorAll('.panel')];
const pfill = $('#pfill'), ppct = $('#ppct'), plabel = $('#plabel');

let pS = 0, sCar = 0, vCar = 0, vo = { x: 0, y: 0 }, first = true, last = performance.now(), acc = 0, nfr = 0;
const camPos = V(), camLook = V(), camUp = V(0, 1, 0), par = V();
const m4 = new THREE.Matrix4();

function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) { last = now; return; }
  const dt = Math.min(0.05, (now - last) / 1000); last = now; if (dt <= 0) return;

  acc += dt; if (++nfr === 90) {                       // adaptive resolution
    const avg = acc / nfr; acc = 0; nfr = 0;
    if (avg > 0.028 && pixelRatio > 0.8) { pixelRatio = Math.max(0.8, pixelRatio - 0.2); resize(); }
  }

  const maxS = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  const pRaw = clamp(scrollY / maxS);
  pS += (pRaw - pS) * (1 - Math.exp(-dt * 6));
  const p = first ? pRaw : pS;

  // car: critically damped follow with velocity limit (smooth accel / decel)
  const tS = targetS(p);
  if (first) sCar = tS;
  const a = 9 * (tS - sCar) - 6 * vCar;
  vCar = clamp(vCar + a * dt, -200, 200); sCar += vCar * dt;
  const f = frameAt(sCar);
  m4.makeBasis(tmp.copy(f.r).negate(), f.n, f.t);
  car.quaternion.setFromRotationMatrix(m4);
  car.position.copy(f.p).addScaledVector(f.n, 0.03);

  key.position.copy(f.p).add(tmp.set(26, 46, 18)); key.target.position.copy(f.p);
  rim.position.copy(f.p).add(tmp.set(-30, 18, -34)); rim.target.position.copy(f.p);

  // shot blend
  let k = 0; while (k < SK.length - 2 && p > SK[k + 1][0]) k++;
  const w = sstep((p - SK[k][0]) / (SK[k + 1][0] - SK[k][0]));
  const A = SHOTS[SK[k][1]](f), Bs = SHOTS[SK[k + 1][1]](f);
  const dPos = A[0].lerp(Bs[0], w), dLook = A[1].lerp(Bs[1], w), upW = A[2] + (Bs[2] - A[2]) * w;
  dPos.sub(f.p).multiplyScalar(dm).add(f.p);

  mS.x += (mouse.x - mS.x) * (1 - Math.exp(-dt * 3)); mS.y += (mouse.y - mS.y) * (1 - Math.exp(-dt * 3));
  if (motion) {
    tmp.set(1, 0, 0).applyQuaternion(camera.quaternion); tmp2.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const sc = 0.55 + dPos.distanceTo(f.p) * 0.04;
    par.copy(tmp).multiplyScalar(mS.x * sc).addScaledVector(tmp2, -mS.y * sc * 0.6);
    dPos.add(par);
  }
  const kc = 1 - Math.exp(-dt * (first ? 100 : 5));
  camPos.lerp(dPos, kc); camLook.lerp(dLook, kc);
  camUp.lerp(tmp.copy(wUp).lerp(f.n, upW), 1 - Math.exp(-dt * 4)).normalize();
  camera.position.copy(camPos); camera.up.copy(camUp); camera.lookAt(camLook);

  // text side -> shift the 3D scene so the car sits in the empty half
  let sec = 0; while (sec < 5 && p >= B[sec + 1]) sec++;
  const narrow = vw / vh < 0.85;
  const tx = narrow ? 0 : (sideOf[sec] === 'left' ? 0.2 : -0.2) * vw;
  const ty = narrow ? 0.17 * vh : 0;
  vo.x += (tx - vo.x) * (1 - Math.exp(-dt * 3)); vo.y += (ty - vo.y) * (1 - Math.exp(-dt * 3));
  camera.setViewOffset(vw, vh, -vo.x, -vo.y, vw, vh);

  // panel fades
  panels.forEach((el, i) => {
    const l = (p - B[i]) / (B[i + 1] - B[i]);
    const fin = i === 0 ? 1 : sstep(l / 0.22), fout = i === 5 ? 1 : sstep((1 - l) / 0.2);
    const o = clamp(Math.min(fin, fout), 0, 1);
    el.style.opacity = o.toFixed(3); el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
    el.style.transform = `translate3d(0,${((1 - o) * 18).toFixed(1)}px,0)`;
    el.style.pointerEvents = 'none';
    if (i === 5) el.querySelector('.cta').style.pointerEvents = o > 0.5 ? 'auto' : 'none';
  });
  pfill.style.width = (p * 100).toFixed(1) + '%';
  ppct.textContent = String(Math.round(p * 100)).padStart(3, '0');
  plabel.textContent = '0' + (sec + 1) + ' / ' + names[sec];

  renderer.render(scene, camera);
  first = false;
}
requestAnimationFrame(frame);
setTimeout(() => { if (!carLoaded && $('#error').hidden) ltext.textContent = 'Still loading the 14 MB model — hang tight…'; }, 12000);
