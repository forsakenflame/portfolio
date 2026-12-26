/* Ночная Астана: настоящие здания, река и дороги (OpenStreetMap), полёт камеры и огонёк.
   Метры: x — восток, y — вверх, z — юг (север со знаком минус). Центр — 51.115, 71.445.
   Номер p — где мы на маршруте: 0 — начало, 1… — работы, HOW — обзор города, END — вывеска.
   Страница (app.js) только говорит «лети к p», всё движение считается здесь. */
import * as THREE from 'three';
import { LANDMARKS, makePalette } from './landmarks.js?v=5';
import { createComet, createFlame, NOISE } from './comet.js?v=6';
import { buildAkorda, buildPyramid } from './palaces.js?v=5';
import { buildBaiterek } from './baiterek.js?v=3';
import { unpack } from './car-pack.js?v=1';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const V = (x, n, y) => new THREE.Vector3(x, y, -n);
const az2 = (a) => [Math.sin(a * Math.PI / 180), Math.cos(a * Math.PI / 180)];
const breath = () => new Promise((r) => setTimeout(r, 0));

/* ---------- остановки: где стоит сцена, с какой стороны смотрит камера (az: 0 — с севера, 90 — с востока) ---------- */
const ALL = [
  { id: 'z3', at: [3235, 1128], base: 47, az: 230, dist: 178, up: 26, look: 30, accent: 0x7fe3b0 },
  { id: 'law', at: [2167, 3422], base: 26, az: 107, dist: 178, up: 30, look: 27, accent: 0xe0b35a },
  { id: 'astra', at: [-1009, 1474], base: 0, az: 30, dist: 250, up: 78, look: 62, accent: 0x52d6ff },
  { id: 'sat', at: [-1150, -1262], base: 42, az: 345, dist: 178, up: 28, look: 25, accent: 0xff3b46 },
  { id: 'neo', at: [-1021, -3426], base: 34, az: 75, dist: 178, up: 26, look: 25, accent: 0x9b8cff },
];
// в полёт берём только те работы, что есть на странице: убрал раздел из index.html — остановка исчезла, вернул — появилась
const STOPS = ALL.filter((s) => document.getElementById(s.id)), HOW = STOPS.length + 1, END = HOW + 1, ASTRA = STOPS.findIndex((s) => s.id === 'astra');
const ROUTE = STOPS.map((s) => s.at);
const SIGN = { at: [-560, -2700], base: 62, az: 196 };

/* ---------- общий кусок шейдеров: небо, дымка, «где уже пролетел огонёк» ---------- */
const COMMON = `
  uniform float uDawn, uFog, uLit, uTime; uniform vec3 uCam, uEmber; uniform float uEmberI; uniform vec2 uR[${ROUTE.length}];
  float hash(vec2 p){ p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
  vec3 skyCol(vec3 d){
    float h = max(d.y, 0.), e = dot(normalize(d.xz + 1e-5), vec2(.94, .34)) * .5 + .5;
    vec3 zen = mix(vec3(.0028, .0056, .0165), vec3(.024, .052, .135), uDawn);
    vec3 hor = mix(vec3(.0125, .0200, .0480), mix(vec3(.085, .125, .230), vec3(.46, .215, .150), pow(e, 2.)), uDawn);
    vec3 c = mix(hor, zen, pow(smoothstep(0., .5, h), .55));
    c += (1. - uDawn) * (vec3(.030, .0135, .0075) * exp(-h * 11.) + vec3(.050, .019, .008) * exp(-h * 30.));
    return c + uDawn * vec3(.62, .25, .07) * exp(-h * 13.) * pow(e, 4.);
  }
  vec3 fogged(vec3 c, vec3 w){
    vec3 v = w - uCam; float d = length(v), f = 1. - exp(-pow(d * uFog, 1.45));
    return mix(c, skyCol(normalize(vec3(v.x, max(v.y, 0.) * .4, v.z))), f);
  }
  float routeT(vec2 q){
    float best = 1e9, t = 0.;
    for (int i = 0; i < ${ROUTE.length - 1}; i++) { vec2 a = uR[i], b = uR[i + 1] - a; float k = clamp(dot(q - a, b) / dot(b, b), 0., 1.), d = length(q - a - b * k); if (d < best) { best = d; t = float(i) + 1. + k; } }
    return t - .16 + best / 4200.;
  }
  vec3 earth(vec3 w){
    float T = routeT(w.xz), lit = smoothstep(T, T + .22, uLit), n = hash(floor(w.xz / 90.));
    vec3 c = vec3(.0030, .0048, .0098) + vec3(.020, .0095, .0040) * lit * n + uDawn * vec3(.016, .017, .022);
    vec3 e = uEmber - w; float d = dot(e, e); c += vec3(1., .40, .10) * .11 * uEmberI / (1. + d / 2600.);
    return c;
  }`;

export async function createCity(canvas, { calm = false, onFrame, onLost } = {}) {
  const small = Math.min(innerWidth, innerHeight) < 600;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.debug.checkShaderErrors = /[?&]debug/.test(location.search);   // проверка заставляет страницу ждать видеокарту: только для отладки
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, 4, 16000);
  scene.fog = new THREE.FogExp2(0x0c1020, 0.0002);
  const U = {
    uDawn: { value: 0 }, uFog: { value: 1 / 5200 }, uLit: { value: 0 }, uTime: { value: 0 }, uCam: { value: cam.position }, uEmber: { value: new THREE.Vector3() }, uEmberI: { value: 1 },
    uR: { value: ROUTE.map(([x, n]) => new THREE.Vector2(x, -n)) }, uGrid: { value: 0 }, uPx: { value: 1 },
  };
  const shader = (vs, fs, o = {}) => new THREE.ShaderMaterial({ uniforms: { ...U, ...(o.uniforms || {}) }, vertexShader: vs, fragmentShader: COMMON + fs.replace('}//end', '\n#include <colorspace_fragment>\n}'), ...{ ...o, uniforms: { ...U, ...(o.uniforms || {}) } } });

  const buf = await (window.cityBin || fetch(new URL('./data/city.bin?v=1', import.meta.url))).then((r) => { if (!r.ok) throw new Error('city.bin'); return r.arrayBuffer(); });
  const [, nb, nw, nr] = new Uint32Array(buf, 0, 4), D = new Int16Array(buf, 16, nb + nw + nr);

  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.42)'); r.addColorStop(0.5, 'rgba(255,255,255,.09)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();

  /* ---------- небо ---------- */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(12000, 32, 24), shader('varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    `varying vec3 d; void main(){ vec3 v = normalize(d); vec3 c = skyCol(v);
      vec2 g = vec2(atan(v.x, v.z) * 90., v.y * 110.), id = floor(g); float r = hash(id + 7.), s = smoothstep(.16, .0, length(fract(g) - .5 - (vec2(hash(id), hash(id + 3.)) - .5) * .6));
      c += s * step(.965, r) * smoothstep(.06, .35, v.y) * (1. - uDawn) * (.35 + .3 * sin(uTime * 1.3 + r * 900.));
      gl_FragColor = vec4(c, 1.); }//end`, { side: THREE.BackSide, depthWrite: false, depthTest: false }));
  sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

  /* ---------- земля ---------- */
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(26000, 26000).rotateX(-Math.PI / 2), shader('varying vec3 w; void main(){ w = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    `varying vec3 w; uniform float uGrid; void main(){
      vec3 c = earth(w);
      float r = distance(w.xz, uR[${ASTRA}]), m = uGrid * smoothstep(uGrid * 1900., uGrid * 1900. - 260., r);
      vec2 g = w.xz / 50., f = fwidth(g), l = 1. - smoothstep(vec2(0.), f * 1.5, abs(fract(g - .5) - .5)); float a = max(l.x, l.y) * clamp(.25 / max(f.x, f.y), 0., 1.);
      c = mix(c, vec3(.0025, .0070, .0170), m * .85); c += m * (a * vec3(.012, .085, .13) + vec3(.05, .45, .7) * exp(-abs(r - uGrid * 1880.) / 26.) * (1. - uGrid));
      gl_FragColor = vec4(fogged(c, w), 1.); }//end`, { depthWrite: false, depthTest: false }));
  ground.renderOrder = -9; ground.frustumCulled = false; scene.add(ground);

  /* ---------- вода ---------- */
  {
    const S = []; let i = nb; const end = nb + nw;
    while (i < end) {
      const k = D[i++]; let sh;
      for (let r = 0; r < k; r++) { const n = D[i++], pts = []; for (let j = 0; j < n; j++, i += 2) pts.push(new THREE.Vector2(D[i] / 4, D[i + 1] / 4)); if (!r) sh = new THREE.Shape(pts); else sh.holes.push(new THREE.Path(pts)); }
      S.push(sh);
    }
    const water = new THREE.Mesh(new THREE.ShapeGeometry(S, 1).rotateX(-Math.PI / 2), shader('varying vec3 w; void main(){ w = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      `varying vec3 w;
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
      void main(){
        vec3 v = normalize(w - uCam); float dist = length(w - uCam);
        float a = n2(w.xz / 9. + uTime * .25) + n2(w.xz / 23. - uTime * .14) - 1.; a *= exp(-dist / 1600.);
        vec3 r = normalize(vec3(v.x + a * .10, abs(v.y) + a * .05, v.z + a * .08)); float fr = .06 + .94 * pow(1. - clamp(-v.y, 0., 1.), 4.);
        float T = routeT(w.xz), lit = smoothstep(T, T + .22, uLit);
        vec3 c = mix(vec3(.004, .010, .020), skyCol(r) * 1.35, fr);
        c += lit * vec3(.42, .19, .07) * pow(max(n2(vec2(w.x / 5., w.z / 46.) + uTime * .12), 0.), 7.) * .9;
        vec3 e = uEmber - w; float d = dot(e.xz, e.xz); c += vec3(1., .42, .11) * .4 * uEmberI / (1. + d / 3600.) * (.6 + a);
        gl_FragColor = vec4(fogged(c, w), 1.); }//end`, { depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
    water.renderOrder = -8; water.frustumCulled = false; scene.add(water);
  }
  await breath();

  /* ---------- дороги: фонари вдоль полос и поток машин — целиком в шейдере ---------- */
  {
    const pos = [], at = [], idx = []; let i = nb + nw, road = 0; const end = i + nr, W = [0, 11, 17, 26];
    while (i < end) {
      const c = D[i++], n = D[i++], P = []; for (let j = 0; j < n; j++, i += 2) P.push([D[i] / 4, -D[i + 1] / 4]);
      let len = 0; const b0 = pos.length / 3; road++;
      for (let j = 0; j < n; j++) {
        const a = P[Math.max(0, j - 1)], b = P[Math.min(n - 1, j + 1)]; let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        if (j) len += Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]);
        for (const s of [-1, 1]) { pos.push(P[j][0] - dz * s * W[c] / 2, 0, P[j][1] + dx * s * W[c] / 2); at.push(len, s, c, road % 97); }
        if (j) { const k = b0 + j * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(at, 4)); g.setIndex(idx);
    const m = new THREE.Mesh(g, shader('attribute vec4 aR; varying vec4 vR; varying vec3 w; void main(){ vR = aR; w = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      `varying vec4 vR; varying vec3 w; uniform float uGrid;
      void main(){
        float T = routeT(w.xz), lit = smoothstep(T, T + .2, uLit), k = vR.z / 3., s = sign(vR.y), av = abs(vR.y), px = fwidth(vR.x);
        vec3 c = vec3(.0060, .0080, .0135);
        float lamp = exp(-pow((fract(vR.x / 38.) - .5) * 38. / 7., 2.)) * smoothstep(.55, 1., av); lamp = mix(lamp, .16, smoothstep(12., 40., px));
        c += vec3(1., .47, .16) * (.055 + .75 * lamp) * mix(.30, .75 + .6 * k, lit);
        float ln = vR.z < 1.5 ? 0. : floor(av * vR.z), u = (vR.x * s + uTime * (13. + ln * 5. + vR.w * .05)) / mix(120., 62., k), id = floor(u), f = fract(u);
        float on = step(hash(vec2(id, vR.w + ln * 13. + s)), mix(.26, .62, lit)), y = fract(av * max(vR.z - .5, 1.)), car = smoothstep(.0, .05, f) * smoothstep(.17, .07, f) * smoothstep(.05, .35, y) * smoothstep(.98, .65, y);
        car = mix(car * on, .05, smoothstep(14., 60., px));
        c += car * (s > 0. ? vec3(1.7, 1.5, 1.2) : vec3(1.5, .10, .06)) * (.5 + .6 * k);
        float r = distance(w.xz, uR[${ASTRA}]), m = uGrid * smoothstep(uGrid * 1900., uGrid * 1900. - 260., r); c = mix(c, vec3(.02, .10, .16) + car * vec3(.4, 1.1, 1.4), m * .8);
        vec3 e = uEmber - w; c += vec3(1., .42, .11) * .16 * uEmberI / (1. + dot(e, e) / 2600.);
        gl_FragColor = vec4(fogged(c, w), 1.); }//end`, { depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
    m.renderOrder = -7; m.frustumCulled = false; scene.add(m);
  }
  await breath();

  /* ---------- здания: стены и крыши одной сеткой, окна рисует шейдер ---------- */
  const litAt = (x, z) => { let best = 1e9, t = 0; for (let i = 0; i < ROUTE.length - 1; i++) { const [ax, an] = ROUTE[i], bx = ROUTE[i + 1][0] - ax, bz = -(ROUTE[i + 1][1] - an), k = clamp(((x - ax) * bx + (z + an) * bz) / (bx * bx + bz * bz)), d = Math.hypot(x - ax - bx * k, z + an - bz * k); if (d < best) { best = d; t = i + 1 + k; } } return t - 0.16 + best / 4200; };
  {
    const B = []; let i = 0, px = 0, py = 0, walls = 0;
    while (i < nb) { const n = D[i++], h = D[i++] / 4, P = []; for (let j = 0; j < n; j++) { px = (px + D[i++]) << 16 >> 16; py = (py + D[i++]) << 16 >> 16; P.push([px / 4, -py / 4]); } if (Math.hypot(P[0][0] - SIGN.at[0], P[0][1] + SIGN.at[1]) < 120) continue; B.push([h, P]); walls += n; }
    { const [sx, sn] = az2(SIGN.az), at = (a, b) => [SIGN.at[0] + sx * b - sn * a, -(SIGN.at[1] + sn * b + sx * a)], P = [at(-74, -14), at(-74, 14), at(74, 14), at(74, -14)]; B.push([SIGN.base - 2, P]); walls += 4; }   // дом под вывеской — единственный выдуманный
    const nv = walls * 5, pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), aA = new Float32Array(nv * 4), aT = new Float32Array(nv), idx = []; let v = 0, seed = 0, stamp = performance.now();
    for (const [h, P] of B) {
      const n = P.length, s = (seed = (seed * 1.7 + 13.37) % 911); let cx = 0, cz = 0; for (const q of P) { cx += q[0]; cz += q[1]; } cx /= n; cz /= n;
      const T = litAt(cx, cz) + ((s * 7.7) % 1) * 0.05;
      const put = (x, y, z, nx, ny, nz, u, l) => { pos.set([x, y, z], v * 3); nor.set([nx * 127, ny * 127, nz * 127, 0], v * 4); aA.set([u, l, h, s], v * 4); aT[v] = T; return v++; };
      for (let j = 0; j < n; j++) {
        const a = P[j], b = P[(j + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
        const q = put(a[0], 0, a[1], nx, 0, nz, 0, l); put(b[0], 0, b[1], nx, 0, nz, l, l); put(b[0], h, b[1], nx, 0, nz, l, l); put(a[0], h, a[1], nx, 0, nz, 0, l);
        idx.push(q, q + 1, q + 2, q, q + 2, q + 3);
      }
      const q = v; for (const [x, z] of P) put(x, h, z, 0, 1, 0, 0, 0);
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(P.map(([x, z]) => new THREE.Vector2(x, -z)), [])) idx.push(q + a, q + b, q + c);
      if (performance.now() - stamp > 9) { await breath(); stamp = performance.now(); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aA', new THREE.BufferAttribute(aA, 4)); g.setAttribute('aT', new THREE.BufferAttribute(aT, 1)); g.setIndex(idx);
    const m = new THREE.Mesh(g, shader('attribute vec4 aA; attribute float aT; varying vec4 vA; varying vec3 w, vN; varying float vT; void main(){ vA = aA; vT = aT; w = position; vN = normal.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      `varying vec4 vA; varying vec3 w, vN; varying float vT; uniform float uGrid;
      float box(float x, float a, float b, float f){ return smoothstep(a - f, a + f, x) * (1. - smoothstep(b - f, b + f, x)); }
      void main(){
        float lit = smoothstep(vT, vT + .2, uLit), h = vA.z, sd = vA.w, r0 = fract(sd * .371), r1 = fract(sd * .737);
        vec3 N = normalize(vN), base = mix(vec3(.0060, .0095, .0200), vec3(.0150, .0185, .0310), r0), c = base * (.55 + .7 * N.y + .5 * max(dot(N, vec3(-.35, .2, .6)), 0.));
        c += uDawn * (base * 1.6 + vec3(.30, .135, .07) * max(dot(N, vec3(.93, .12, .35)), 0.) * (.35 + r0 * .5));
        if (N.y < .5) {
          c += vec3(.36, .155, .05) * exp(-w.y / 7.) * mix(.16, .62, lit);
          vec2 cell = vec2(mix(2.9, 4.3, r1), 3.3), g = vec2(vA.x, w.y - 1.2) / cell, fw = fwidth(g), id = floor(g), f = fract(g);
          float q = hash(id + sd * vec2(1.3, 2.1)), dens = mix(.13, .30 + .34 * r1, lit) * (1. - .45 * uDawn), on = step(1. - dens, q) * step(w.y, h - 1.3);
          float win = box(f.x, .2, .8, fw.x * .7) * box(f.y, .22, .8, fw.y * .7), far = smoothstep(.45, 1.3, max(fw.x, fw.y));
          float tone = hash(id * 1.7 + sd); vec3 wc = mix(vec3(1., .56, .22), vec3(1., .80, .52), tone); wc = mix(wc, vec3(.62, .80, 1.), step(.88, tone));
          c += mix(on * win * (.35 + 1.0 * hash(id + 4.7 + sd)) * wc, vec3(1., .66, .34) * dens * .30, far) * .95;
          c += (1. - on) * win * (1. - far) * vec3(.008, .012, .022);
          float cr = step(36., h) * step(.55, r0) * lit * (1. - uDawn * .6), ew = fwidth(w.y); c += cr * smoothstep(h - 1.5 - ew, h - .8, w.y) * mix(vec3(1., .62, .28), vec3(.35, .62, 1.), step(.8, r1)) * .9;
        } else c += vec3(.02, .012, .007) * lit;
        float r = distance(w.xz, uR[${ASTRA}]), m = uGrid * smoothstep(uGrid * 1900., uGrid * 1900. - 260., r);
        if (m > .001) {
          float ey = 0., ex = 0.;
          if (N.y < .5) { float fy = fwidth(w.y), fx = fwidth(vA.x), x = min(vA.x, vA.y - vA.x); ey = 1. - smoothstep(fy * .8, fy * 2.2, min(h - w.y, w.y)); ex = 1. - smoothstep(fx * .8, fx * 2.2, x); }
          vec3 k = vec3(.007, .020, .046) + vec3(.02, .06, .11) * (w.y / 120.); float vi = step(.82, r1);
          k += max(ex, ey) * mix(vec3(.06, .55, .85), vec3(.40, .26, 1.), vi) * exp(-distance(w, uCam) / 1700.);
          c = mix(c, k, m) + vec3(.05, .5, .8) * exp(-abs(r - uGrid * 1880.) / 30.) * (1. - uGrid) * step(.01, uGrid);
        }
        vec3 e = uEmber - w; float ed = length(e); c += vec3(1., .40, .10) * (base * 9. + .03) * max(dot(N, e / ed) * .75 + .25, 0.) * uEmberI / (1. + ed * ed / 2300.);
        gl_FragColor = vec4(fogged(c, w), 1.); }//end`, { side: THREE.DoubleSide }));
    m.frustumCulled = false; scene.add(m);
  }
  await breath();

  /* ---------- достопримечательности ---------- */
  const hemi = new THREE.HemisphereLight(0x9aa6c4, 0x6b4526, 1.7), sun = new THREE.DirectionalLight(0xffd9b0, 1.6); sun.position.set(-3, 4, 5); scene.add(hemi, sun);
  {
    const P = makePalette();
    for (const k of ['cyanGlow', 'lineCyan']) P[k].color.set(k === 'cyanGlow' ? 0xffd9a0 : 0x9fc4e8);
    P.cyanGlow.emissive.set(0xffb765); P.gold.emissive.set(0x9a5c10); P.warm.emissive.set(0xff9a40); P.warm.opacity = 0.3; P.stained.emissive.set(0xff9a3a); P.white.color.set(0xd9d4cc); P.white.emissive.set(0x3d2e1e); P.gold.color.set(0xe8ab45); P.white.shininess = 20; P.stoneDark.color.set(0x1a2030); P.stoneDark.emissive.set(0x05070c); P.stone.emissive.set(0x2a2018); P.travertine.emissive.set(0x3a2412);
    for (const [, x, n, rot, build] of LANDMARKS) { const g = build(P); g.position.set(x, 0, -n); g.rotation.y = rot * Math.PI / 180; g.updateMatrixWorld(true); g.traverse((o) => { o.matrixAutoUpdate = false; }); scene.add(g); }
  }
  scene.add(buildBaiterek(shader, small), buildAkorda(shader), buildPyramid(shader));
  const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa53a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5, fog: false })); orb.position.copy(V(-1009, 1474, 88)); orb.scale.setScalar(120); scene.add(orb);
  await breath();

  /* ---------- студийный свет для блестящих предметов ---------- */
  const envFor = () => {
    const s = new THREE.Scene(), p = (w, h, x, y, z, c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    s.background = new THREE.Color(0x0b101c); p(8, 3, 0, 8, 2, 0xffffff, 5); p(3, 8, -8, 2, 3, 0xbcd4ff, 3); p(3, 8, 8, 2, 4, 0xffc890, 4); p(12, 2, 0, -3, 8, 0x6a4a30, 1);
    const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.02).texture; pm.dispose(); return t;
  };
  const env = envFor();

  /* ---------- сцены остановок: площадка на крыше, большой экран с сайтом и предмет, который выходит из экрана ---------- */
  const steel = new THREE.MeshStandardMaterial({ color: 0x39404e, metalness: 0.75, roughness: 0.42, envMap: env }), deck = new THREE.MeshStandardMaterial({ color: 0x12161f, metalness: 0.5, roughness: 0.38, envMap: env });
  const SW = 74, SH = SW * 10 / 16;
  for (const [i, s] of STOPS.entries()) {
    const g = new THREE.Group(), [sx, sn] = az2(s.az); g.position.set(s.at[0], s.base, -s.at[1]); g.rotation.y = Math.atan2(sx, -sn); g.visible = false; scene.add(g);
    s.g = g; s.p = i + 1; s.dir = [sx, sn]; const astra = s.id === 'astra';
    const uT = { a: { value: null }, b: { value: null }, k: { value: 0 }, o: { value: 0 }, u1: { value: 0 } };
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.ShaderMaterial({ uniforms: uT, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 v; uniform sampler2D a, b; uniform float k, o; void main(){
        float e = k * 1.2 - .1, m = smoothstep(e - .06, e + .06, 1. - v.x); vec2 q = vec2(v.x, 1. - v.y); vec3 c = mix(texture2D(b, q).rgb, texture2D(a, q).rgb, m); c += (1. - abs(m * 2. - 1.)) * vec3(.25);
        float on = step(abs(v.y - .5), o * .5); gl_FragColor = vec4(mix(vec3(.004, .006, .010), c * .96, on * smoothstep(.0, .3, o)), 1.);
        #include <colorspace_fragment>
      }` }));
    const S = new THREE.Group(), fr = new THREE.Mesh(new THREE.BoxGeometry(SW + 2.6, SH + 2.6, 1.6), steel); fr.position.z = -0.95; S.add(scr, fr);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(SW * 1.75, SH * 2), new THREE.MeshBasicMaterial({ map: glowTex, color: s.accent, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); halo.position.z = -4; S.add(halo);
    S.position.set(astra ? -56 : -11, astra ? 60 : SH / 2 + 2.2, astra ? 6 : -14); g.add(S);
    if (!astra) {
      const R = 50, d = new THREE.Mesh(new THREE.CylinderGeometry(R, R - 1.5, 2.4, 96), deck); d.position.y = -1.2; g.add(d);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.38, 8, 128).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: s.accent, toneMapped: false, fog: false })); g.add(rim);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(R * 0.98, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: s.accent, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); pool.position.set(0, 0.06, 4); g.add(pool);
      for (const [x, z] of [[-30, -22], [30, -22], [-30, 22], [30, 22]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, s.base, 10), steel); l.position.set(x, -s.base / 2 - 2, z); g.add(l); }
    }
    Object.assign(s, { uT, halo, scr, slide: 0, slideT: 0 });
  }
  // картинку раскрывает браузер в стороне от главного потока, в видеокарту она уходит уже готовой
  const tex = async (u) => {
    try {
      let im; if (window.createImageBitmap) im = await createImageBitmap(await fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.blob(); })); else { im = new Image(); im.src = u; await im.decode(); }
      const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; await turn(); renderer.initTexture(t); return t;
    } catch { return null; }
  };

  /* ---------- подготовка моделей без рывков ----------
     Всё тяжёлое идёт маленькими порциями, по одной на кадр: шейдеры, картинки, сетки. turn() ждёт своей очереди в кадре. */
  const queue = [], turn = () => (raf ? new Promise((ok) => queue.push(ok)) : breath());
  const heat = async (s) => {
    const all = [], seenG = new Set(), seenM = new Set(); s.g.traverse((o) => { if (o.isMesh) all.push(o); });
    const jobs = []; for (const o of all) if (!seenM.has(o.material)) { seenM.add(o.material); await turn(); if (renderer.compileAsync) jobs.push(renderer.compileAsync(o, cam, scene).catch(() => {})); }
    await Promise.all(jobs); if (!raf) return;
    // каждую сетку один раз «рисуем» за кадром: она уезжает в видеокарту сейчас, а не посреди полёта
    const list = all.filter((o) => !seenG.has(o.geometry) && seenG.add(o.geometry)), old = list.map((o) => o.frustumCulled);
    for (const o of list) o.layers.mask = 0; s.heat = true;
    for (let i = 0; i < list.length;) { let n = 0; const now = []; while (i < list.length && (!n || n + list[i].geometry.attributes.position.count < 14000)) { const o = list[i]; n += o.geometry.attributes.position.count; o.layers.mask = 1; o.frustumCulled = false; now.push(i++); } await turn(); for (const k of now) list[k].frustumCulled = old[k]; }
    for (const o of list) o.layers.mask = 1; s.heat = false;
  };
  const base = new URL('./', import.meta.url).href;

  /* предмет не выезжает сквозь экран (сбоку было видно, как он его протыкает), а проявляется на своём месте снизу вверх:
     всё выше среза не рисуется, сам срез светится, вокруг него поднимается кольцо */
  const reveal = (s, root, top, R, x, z) => {
    const uCut = { value: -1e4 }, uCutC = { value: new THREE.Color(s.accent) }, uCutK = { value: 0 }, sprites = [], done = new Set();
    root.traverse((o) => {
      if (o.isSprite) { sprites.push(o); return; } const m = o.material; if (!m || done.has(m)) return; done.add(m);
      const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.onBeforeCompile = (q, rr) => {
        prev.call(m, q, rr); Object.assign(q.uniforms, { uCut, uCutC, uCutK });
        q.vertexShader = 'varying float vCut;\n' + q.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvCut = (modelMatrix * vec4(transformed, 1.)).y;');
        q.fragmentShader = 'varying float vCut; uniform float uCut, uCutK; uniform vec3 uCutC;\n' + q.fragmentShader.replace('void main() {', 'void main() { if (vCut > uCut) discard;').replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb += (uCutC * 1.6 + .5) * uCutK * smoothstep(1.5, 0., uCut - vCut);\n#include <tonemapping_fragment>');
      }; m.customProgramCacheKey = () => key + '|cut'; m.needsUpdate = true;
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.24, 6, 96).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: s.accent, toneMapped: false, transparent: true, depthWrite: false, fog: false })); ring.position.set(x, 1, z); ring.visible = false; for (const o of sprites) o.visible = false; s.g.add(ring);
    return (k) => { const h = mix(-0.5, top, k), on = smooth(0, 0.08, k) * (1 - smooth(0.9, 1, k)); uCut.value = k >= 1 ? 1e4 : s.base + h; uCutK.value = on; ring.visible = on > 0.01; ring.position.y = Math.max(1, h); ring.material.opacity = 0.9 * on; for (const o of sprites) o.visible = k > 0.97; };
  };

  const MAKE = {
    async z3(s) {
      const b = await fetch(base + 'data/tooth.bin?v=1').then((r) => r.arrayBuffer()), H = new Uint32Array(b, 0, 4); let o = 16; const G = [];
      for (const i of [0, 1]) { const q = new Int16Array(b, o, H[i * 2] * 6), g = new THREE.InterleavedBuffer(q, 6), k = new THREE.BufferGeometry(); k.setAttribute('position', new THREE.InterleavedBufferAttribute(g, 3, 0, true)); k.setAttribute('normal', new THREE.InterleavedBufferAttribute(g, 3, 3, true)); G.push(k); o += q.byteLength; }
      for (const i of [0, 1]) { G[i].setIndex(new THREE.BufferAttribute(new Uint16Array(b, o, H[i * 2 + 1]), 1)); o += H[i * 2 + 1] * 2; }
      const t = new THREE.Group(), scan = { value: 0 }, a = { value: 0 }, cut = { value: 9 };
      for (const i of [0, 1]) {
        const m = new THREE.Mesh(G[i], new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: i ? THREE.DoubleSide : THREE.FrontSide, uniforms: { scan, a, cut, part: { value: i } },
          vertexShader: 'varying vec3 n, e; varying float y; void main(){ n = normalMatrix * normal; vec4 q = modelViewMatrix * vec4(position, 1.); e = -q.xyz; y = position.y * 2.048; gl_Position = projectionMatrix * q; }',
          fragmentShader: `varying vec3 n, e; varying float y; uniform float scan, a, part, cut; void main(){ if (y > cut) discard;
            float f = 1. - abs(dot(normalize(n), normalize(e))), k = part < .5 ? .07 + .75 * pow(f, 2.1) : .16 + .7 * pow(f, 1.5), d = y - scan, b = exp(-d * d / .0016), tr = smoothstep(0., .06, d) * smoothstep(.6, 0., d);
            k += b * (part < .5 ? .75 : 1.) + tr * (part < .5 ? .08 : .3); vec3 g = mix(vec3(.30, .86, .57), vec3(.95, 1., .97), clamp(b * .8 + part * .25 + pow(f, 5.) * .5, 0., 1.)); k = min(k, 1.); gl_FragColor = vec4(mix(vec3(.004, .042, .026), g, k), a * (part < .5 ? .80 + .2 * k : k));
            #include <colorspace_fragment>
          }` })); m.scale.setScalar(2.048); if (i) m.scale.z = 1.05; m.renderOrder = 5; t.add(m);
      }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(23, 0.22, 6, 96).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9ff2c6, toneMapped: false, transparent: true, fog: false })); ring.visible = false; s.g.add(ring);
      t.scale.setScalar(20); s.g.add(t);
      s.step = (k, time) => {
        t.visible = k > 0.01; const grow = k < 1, y = 23.5 + Math.sin(time * 0.8) * 0.7; a.value = smooth(0, 0.12, k); t.position.set(25, y, 22); t.rotation.y = mix(-1.1, 0.42, smooth(0, 1, k)) + Math.sin(time * 0.35) * 0.55;
        // пока зуб проявляется, луч идёт вместе со срезом; потом сканирует сверху вниз по кругу, начиная с паузы
        if (grow) s.t0 = time; const q = ((time - (s.t0 || 0)) * 0.26 + 0.8) % 1; scan.value = grow ? mix(-1.12, 1.15, k) : 1.2 - 2.4 * smooth(0, 0.8, q); cut.value = grow ? scan.value : 9;
        ring.position.set(25, Math.max(1, y + scan.value * 20), 22); ring.visible = k > 0.01; ring.material.opacity = grow ? 0.85 * smooth(0, 0.08, k) * (1 - smooth(0.9, 1, k)) : q < 0.8 ? 0.85 * smooth(0, 0.04, q) * (1 - smooth(0.74, 0.8, q)) : 0;
      };
    },
    async law(s) {
      const gold = new THREE.MeshStandardMaterial({ color: 0xe2ac4e, metalness: 1, roughness: 0.2, envMap: env, envMapIntensity: 1.5, side: THREE.DoubleSide, emissive: 0x3a2204 }), t = new THREE.Group(), add = (p, g, x, y, z) => { const m = new THREE.Mesh(g, gold); m.position.set(x, y, z); p.add(m); return m; };
      const L = (pts, n = 48) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
      add(t, L([[0, 0], [9.5, 0], [9.5, 1.1], [8.6, 1.5], [8.2, 2.6], [3.4, 3.8], [2, 5.4], [1.5, 7], [1.15, 12], [1.7, 13], [1.15, 14], [0.95, 32], [1.7, 33.2], [2.1, 34.4], [1.5, 35.8], [0.6, 36.6], [0.9, 38], [0, 39.4]]), 0, 0, 0);
      const beam = new THREE.Group(); beam.position.y = 33.6; t.add(beam);
      add(beam, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-17, 0.4], [-13, 1.7], [-6, 0.2], [0, 0.7], [6, 0.2], [13, 1.7], [17, 0.4]].map(([x, y]) => new THREE.Vector3(x, y, 0))), 80, 0.52, 10), 0, 0, 0);
      const pans = [-17, 17].map((x) => { const p = new THREE.Group(); t.add(p); for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5, A = new THREE.Vector3(0, 0, 0), B = new THREE.Vector3(Math.cos(a) * 7, -17, Math.sin(a) * 7), c = new THREE.CylinderGeometry(0.13, 0.13, A.distanceTo(B), 6), m = add(p, c, B.x / 2, B.y / 2, B.z / 2); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), A.clone().sub(B).normalize()); }
        add(p, L([[0, -20.6], [2.4, -20.4], [5.2, -19.3], [7, -17.2], [7.5, -16.9], [7.2, -16.7], [5.2, -18.7], [2.4, -19.8], [0, -20]]), 0, 0, 0); return { p, x }; });
      s.g.add(t); t.scale.setScalar(1.06); t.position.set(25, 0, 20); const show = reveal(s, t, 43, 28, 25, 20);
      s.step = (k, time) => { t.visible = k > 0.01; show(k); t.rotation.y = mix(0.9, -0.36, smooth(0, 1, k)) + Math.sin(time * 0.3) * 0.12; const r = Math.sin(time * 0.9) * 0.05 + (1 - k) * 0.12; beam.rotation.z = r; for (const { p, x } of pans) p.position.set(x * Math.cos(r), 33.9 + x * Math.sin(r), 0); };
    },
    async sat(s) { await car(s, './car-sat.js?v=2', { body: 'sedan', color: '#d3101f', accent: '#e42b38', plate: 'DEMO AUTO', seats: '#2a2b31', light: '#35bdff' }, -0.95); },
    async neo(s) { await car(s, './car-neo.js?v=2', { body: 'gt', color: '#5f49ea', accent: '#9b8cff', plate: 'NEO MOTORS', seats: '#d8d5e6', mirror: 0 }, -2.2); },
    async astra(s) { s.step = () => {}; },
  };
  // детали машин считает отдельный поток (car-work.js). Нет такой возможности — соберём здесь же, как раньше (null)
  let worker = null, wait = {}; const early = {};
  const carParts = (url, body) => early[url] ||= new Promise((ok) => {
    try {
      if (typeof OffscreenCanvas === 'undefined') throw 0;
      if (!worker) { worker = new Worker(new URL('./car-work.js?v=1', import.meta.url), { type: 'module' }); worker.onerror = () => { for (const k in wait) wait[k](null); wait = {}; worker = null; }; worker.onmessage = ({ data: d }) => { const f = wait[d.id]; delete wait[d.id]; if (f) f(d.parts ? unpack(d.parts) : null); if (!Object.keys(wait).length) { worker.terminate(); worker = null; } }; }
      wait[url] = ok; worker.postMessage({ id: url, url, body, small });
    } catch { ok(null); }
  });
  // машина смотрит носом в −x; стоит на помосте перед экраном и, проявляясь, доворачивается, как на витрине
  async function car(s, url, o, aim) {
    const [{ buildCar }, ready] = await Promise.all([import(url), carParts(url, o.body)]); await turn();
    if (ready) for (const t of [ready.side, ready.front, ready.rear, ready.glass, ready.shadow, ready.w.tyreMap, ready.w.discMap]) if (t) { renderer.initTexture(t); await turn(); }
    const c = await buildCar(renderer, { ...o, ready }), t = new THREE.Group(), K = 10.6; c.group.scale.setScalar(K); c.group.position.y = 0.1; t.add(c.group); t.position.set(15, 0, 22); s.g.add(t);
    let sh = null; t.traverse((q) => { if (q.isMesh && q.geometry.type === 'PlaneGeometry') sh = q.material; }); const dark = sh ? sh.opacity : 0, show = reveal(s, t, 17.5, 30, 15, 22); c.group.visible = false;
    s.step = (k, time) => { c.group.visible = k > 0.01; show(k); if (sh) sh.opacity = dark * smooth(0.1, 0.8, k); t.rotation.y = Math.PI / 2 + aim + Math.sin(time * 0.3) * 0.1 + (1 - smooth(0, 1, k)) * 0.9; };
  }

  /* ---------- вывеска клиента ---------- */
  const sign = (() => {
    const g = new THREE.Group(), [sx, sn] = az2(SIGN.az); g.position.set(SIGN.at[0], SIGN.base, -SIGN.at[1]); g.rotation.y = Math.atan2(sx, -sn); g.visible = false; scene.add(g);
    const c = document.createElement('canvas'); c.width = 2048; c.height = 512; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    // Буквы горят прямо в раскраске вывески: ни частиц, ни новых объектов. В картинке три слоя: красный — свечение, зелёный — буквы, синий — куда от букв тянется огонь
    const on = { value: 0 }, fT = { value: 0 }, top = { value: 0.7 }, cap = { value: 0.5 }, st = { value: 0.003 }, W = 176, m = new THREE.Mesh(new THREE.PlaneGeometry(W, W / 4), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: t }, on, fT, top, cap, st }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: NOISE + `varying vec2 v; uniform sampler2D t; uniform float on, fT, top, cap, st; void main(){
        vec4 q = texture2D(t, v); float core = q.g, halo = q.r;
        float n = n1(vec2(v.x * 58. + sin(v.y * 9. - fT * 1.7) * .5, v.y * 5. - fT * 1.9)) * .66 + n1(vec2(v.x * 130. + 7., v.y * 13. - fT * 4.4)) * .34;   // шум бежит вверх, вытянут в языки
        float up = clamp((v.y - top) / .22, 0., 1.), sway = (n1(vec2(v.x * 22. + 3., v.y * 6. - fT * 1.5)) - .5) * .030 * up, w = .0025 + .006 * up;
        float b = pow((texture2D(t, v + vec2(sway - w, -st)).b + texture2D(t, v + vec2(sway, 0.)).b + texture2D(t, v + vec2(sway + w, st)).b) / 3., .4545), h = b * 1.12 + (n - .5) * 1.7 - .40;
        float fl = smoothstep(0., .42, h) * smoothstep(0., .2, b) * mix(mix(.12, .42, smoothstep(.22, .45, cap)), 1., smoothstep(top - cap * .2, top, v.y)) * on * (1. - core);   // между буквами огонь слабее, чтобы слово читалось
        // буквы раскалены: снизу добела, к верху рыжеют и переходят в пламя
        float big = smoothstep(.22, .45, cap);   // мелкие буквы длинного названия держим светлее, иначе сольются с огнём
        float heat = clamp(mix(.62, .30, big) + (top - v.y) / cap * 1.1 + (n - .5) * mix(.8, 1.5, big), 0., 1.);
        vec3 lit = mix(mix(vec3(1.3, .36, .04), vec3(1.5, .74, .20), smoothstep(0., .45, heat)), vec3(1.6, 1.06, .56), smoothstep(.4, 1., heat));
        vec3 c = mix(vec3(.035, .04, .055), lit, on) * core + vec3(1., .27, .045) * halo * .95 * on * (1. - core);
        vec3 f = mix(mix(vec3(.80, .07, .006), vec3(1.2, .30, .025), smoothstep(.0, .35, h)), vec3(1.4, .68, .14), smoothstep(.35, .85, h));
        gl_FragColor = vec4(mix(c, f, fl), max(max(core, halo * on * .8), fl));
        #include <colorspace_fragment>
      }` }));
    m.position.y = W / 8 + 6; g.add(m);
    // каркас и дом под вывеской
    const tower = new THREE.Mesh(new THREE.BoxGeometry(150, 2.2, 26), deck); tower.position.y = -1; g.add(tower);
    for (let i = -5; i <= 5; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 34, 8), steel); p.position.set(i * 13.4, 16, -2.6); g.add(p); }
    for (const y of [12, 32]) { const p = new THREE.Mesh(new THREE.BoxGeometry(142, 0.8, 0.8), steel); p.position.set(0, y, -2.6); g.add(p); }
    const spill = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff7a2e, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false })); spill.scale.set(330, 170, 1); spill.position.set(0, 26, -8); g.add(spill);
    let flick = 1, text = '';
    const draw = (s, face = '"Alumni Sans"') => {
      text = s; x.globalCompositeOperation = 'source-over'; x.filter = 'none'; x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 512);
      let f = 400; x.font = `800 ${f}px ${face}, "Arial Narrow", sans-serif`; const w = x.measureText(s).width; if (w > 1880) { f *= 1880 / w; x.font = `800 ${f}px ${face}, "Arial Narrow", sans-serif`; }
      x.textAlign = 'center'; x.textBaseline = 'alphabetic'; const y = 420 - Math.max(0, (400 - f) * 0.2); x.globalCompositeOperation = 'lighter';
      // свечение: в красном канале, буквы: в зелёном. Тенью, а не filter: его нет в Safari
      x.save(); x.shadowColor = 'rgb(255,0,0)'; x.fillStyle = 'rgb(255,0,0)'; for (const b of [110, 60, 26]) { x.shadowBlur = b; x.globalAlpha = 0.6; x.fillText(s, 1024, y); } x.restore();
      x.fillStyle = 'rgb(0,255,0)'; x.fillText(s, 1024, y);
      // след букв вверх: чем выше, тем слабее, — по нему шейдер пускает языки пламени
      const up = Math.min(f * 0.42, 150); x.globalCompositeOperation = 'lighten'; for (let i = 32; i >= 0; i--) { x.fillStyle = `rgb(0,0,${Math.round(255 * (1 - i / 33))})`; x.fillText(s, 1024, y - up * i / 32); } top.value = 1 - (y - f * 0.7) / 512; cap.value = f * 0.7 / 512; st.value = up / 32 / 512 / 3; t.needsUpdate = true; flick = 0;
    };
    return { g, draw, get text() { return text; }, step(k, dt, time) { flick = Math.min(1, flick + dt / 0.55); const z = flick < 1 && !calm ? (Math.sin(flick * 47) > -0.2 ? 0.45 + flick * 0.55 : 0.12) : 1; on.value = k * z; fT.value = calm ? time * 0.12 : time; spill.material.opacity = on.value * (calm ? 0.42 : 0.42 + 0.05 * Math.sin(time * 7.3) * Math.sin(time * 3.1)); } };
  })();

  /* ---------- огонёк ---------- */
  const calmFlame = calm ? createFlame(U.uTime) : null, fire = calmFlame ? calmFlame.m : new THREE.Object3D(); if (calm) scene.add(fire);
  // обычно огонёк летит (comet.js); одно неподвижное пламя без шлейфа остаётся для настройки «уменьшить движение»
  const comet = calm ? null : createComet({ scene, U, glowTex, small });

  /* ---------- маршрут камеры ---------- */
  let W = 1, H = 1, path, embers, nodes = [], tall = false, leg = null, view = null; const spin = [];   // spin: как огонёк кружит на остановке — полуоси, качание по высоте, куда смотрит сцена
  const plan = () => {
    tall = W / H < 0.8; const low = H < 480, far = tall ? clamp(0.86 / (W / H), 1, 2.1) : clamp(1.55 / (W / H), 1, 1.5) * (low ? 1.12 : 1);
    const N = [], node = (p, pos, look, sx, sy, fire) => { N[p] = { c: pos.toArray(), l: look.toArray(), sx, sy, e: fire.toArray() }; };
    const X = tall ? 0 : low ? 0.24 : W / H < 1.5 ? 0.21 : 0.19, Y = tall ? 0.21 : 0, rest = (p, a, b, h, dir) => { spin[p] = { a, b, h, dir }; };
    const st = (s, extra = 0) => { const [dx, dn] = s.dir, d = s.dist * far * (tall && s.id === 'astra' ? 1.22 : 1) + extra; return [V(s.at[0] + dx * d, s.at[1] + dn * d, s.base + s.up * (tall ? 1.35 : 1)), V(s.at[0], s.at[1], s.base + s.look)]; };
    // начало: над площадью у Хан Шатыра, взгляд вдоль бульвара на Байтерек, Акорду и реку
    node(0, tall ? V(-1400, 1616, 40) : V(-1262, 1566, 26), V(-700, 1360, tall ? 118 : 116), tall ? 0.03 : 0.17, tall ? clamp(0.15 + (800 - H) * 0.0007, 0.15, 0.235) : -0.1, calm ? (tall ? V(-1130, 1478, 82) : V(-1092, 1467, 76)) : V(-1009, 1474, tall ? 90 : 84)); rest(0, 37, 37, tall ? 6 : 11, [-0.94, 0.34]);
    for (const s of STOPS) { const [a, b] = st(s), [dx, dn] = s.dir, r = [dn, -dx], A = s.id === 'astra', o = calm ? (A ? 40 : tall ? -34 : -50) : 0, f = calm ? (A ? 22 : -14) : 0; node(s.p, a, b, A ? (tall ? 0.17 : 0.245) : X, A && !tall ? 0.02 : Y, V(s.at[0] + dx * f - r[0] * o, s.at[1] + dn * f - r[1] * o, s.base + (A ? (calm ? 26 : 97) : SH + (calm ? 4 : tall ? 9 : 15)))); if (A) rest(s.p, 31, 31, 5, [0, 1]); else rest(s.p, tall ? 32 : 47, 26, tall ? 4 : 7, s.dir); }
    // обзор сверху и вывеска
    node(HOW, V(-420, -4350, 560), V(-560, -1200, 60), 0, 0, V(-560, -3300, 330)); rest(HOW, 70, 70, -14, [0, 1]);
    const [gx, gn] = az2(SIGN.az), d = 300 * (tall ? Math.min(far * 0.98, 1.95) : low ? 1.3 : 1); node(END, V(SIGN.at[0] + gx * d, SIGN.at[1] + gn * d, SIGN.base + 34), V(SIGN.at[0], SIGN.at[1], SIGN.base + (tall ? 36 : 20)), 0, tall ? 0.2 : low ? 0.23 : 0.13, V(SIGN.at[0], SIGN.at[1], SIGN.base + 64)); rest(END, tall ? 66 : 92, 34, 8, [gx, gn]);
    // перелёт — парабола: огонёк вырывается вперёд, взлетает, летит и садится у следующей работы; камера идёт следом и ниже, поэтому дуга видна
    const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k, aim = (n) => [Math.atan2(n.l[0] - n.c[0], n.l[2] - n.c[2]), Math.atan2(n.l[1] - n.c[1], Math.hypot(n.l[0] - n.c[0], n.l[2] - n.c[2]))];
    for (const n of N) n.a = aim(n); nodes = N;
    const hop = (q) => { const p = clamp(q, 0, END), i = Math.min(HOW, Math.floor(p)), A = N[i], B = N[i + 1], hx = B.e[0] - A.e[0], hz = B.e[2] - A.e[2], L = Math.hypot(hx, hz) || 1, near = i >= HOW - 1 && L < 900; return { i, near, u: p - i, A, B, top: near ? 60 : clamp(L * 0.125, 200, 430), hx: hx / L, hz: hz / L, L }; };
    // way: 1 — листаем вперёд, −1 — назад; огонёк всегда впереди камеры
    embers = (p, way) => { const { A, B, u, top } = hop(p), s = mix(smooth(0.2, 1, u), smooth(0, 0.8, u), way * 0.5 + 0.5); return [mix(A.e[0], B.e[0], s), mix(A.e[1], B.e[1], s) + top * 4 * s * (1 - s), mix(A.e[2], B.e[2], s)]; };
    path = (p, F, way) => {
      const { i, near, A, B, u, top, hx, hz, L } = hop(p), s = mix(smooth(0, 0.94, u), smooth(0.06, 1, u), way * 0.5 + 0.5), b = 4 * s * (1 - s), m = (k) => mix(A.c[k], B.c[k], s), side = near ? 0 : Math.min(L * 0.11, 340) * b * (tall && !i ? -1 : 1);
      const x = m(0) - hx * 60 * b + hz * side, y = m(1) + top * 0.52 * b, z = m(2) - hz * 60 * b - hx * side;
      const w = smooth(0.03, 0.24, u) * (1 - smooth(0.78, 0.99, u)) * (i >= HOW ? 0.5 : 0.92), sx = mix(mix(A.sx, B.sx, u), tall ? 0 : 0.1, w), sy = mix(mix(A.sy, B.sy, u), tall ? 0.12 : 0, w);
      const fx = F[0] - x, fy = F[1] - y, fz = F[2] - z, up = Math.atan2(fy, Math.hypot(fx, fz)), half = cam.fov * Math.PI / 360, e = smooth(0, 1, u);
      let yaw = turn(turn(A.a[0], B.a[0], e), Math.atan2(fx, fz), w);
      // огонёк не выпускаем за край кадра: у краёв камера мягко доворачивает за ним
      const wide = Math.tan(half) * W / H * 2, off = clamp(Math.atan2(Math.sin(Math.atan2(fx, fz) - yaw), Math.cos(Math.atan2(fx, fz) - yaw)), -1.35, 1.35), at = 0.5 + sx - Math.tan(off) / wide, r = 0.13;
      const keep = at > 0.73 ? 0.73 + r * (1 - Math.exp((0.73 - at) / r)) : at < 0.27 ? 0.27 - r * (1 - Math.exp((at - 0.27) / r)) : at; if (keep !== at) yaw += off - Math.atan((0.5 + sx - keep) * wide);
      const rest = mix(A.a[1], B.a[1], e); let pitch = mix(rest, Math.max(up * 0.45 - 0.1, up - half * (0.74 - 2 * sy)), w);
      const high = 0.5 - sy - Math.tan(clamp(up - pitch, -1.35, 1.35)) / Math.tan(half) / 2; if (high < 0.16) pitch = up - Math.atan((0.5 - sy - 0.16 + 0.045 * (1 - Math.exp((high - 0.16) / 0.045))) * 2 * Math.tan(half));
      else if (high > 0.68) pitch = up + Math.atan((0.68 + 0.12 * (1 - Math.exp((0.68 - high) / 0.12)) - 0.5 + sy) * 2 * Math.tan(half));
      view = { c: [x, y, z], a: [yaw, pitch], sx, sy };
      return [x, y, z, x + Math.sin(yaw) * Math.cos(pitch) * 200, y + Math.sin(pitch) * 200, z + Math.cos(yaw) * Math.cos(pitch) * 200, sx, sy];
    };
  };
  const full = Math.min(devicePixelRatio || 1, small ? 1.6 : 1.75); // подобранную для слабого устройства чёткость помним до закрытия вкладки: после обновления страницы не подбираем заново
  const KEY = 'ff:dpr', memo = (v) => { try { if (v) sessionStorage.setItem(KEY, v); return +sessionStorage.getItem(KEY) || 0; } catch { return 0; } }, kept = memo();
  let dpr = kept ? Math.min(full, kept) : full, before = 0, settled = full <= 0.85 || !!kept;
  const resize = () => { W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); cam.aspect = W / H; plan(); U.uPx.value = H * dpr / (2 * Math.tan(cam.fov * Math.PI / 360)); };

  /* ---------- прямой перелёт по нажатию в меню ----------
     Из любого места сразу к выбранной остановке, мимо остальных. Огонёк летит дугой, камера привязана к нему и плавно огибает его:
     от того, как смотрела на старте, — за спину огоньку — к тому, как смотрит на финише. */
  const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x)), ROOFS = [[-1337, 1647, 34, 71], [-1161, 1668, 30, 36], [-1297, 1738, 34, 87]], TALL = [[-1194, 774, 95, 335], [-1009, 1474, 55, 112]];
  const arm = (n) => { const dx = n.c[0] - n.e[0], dz = n.c[2] - n.e[2], psi = Math.atan2(dx, dz); return { psi, rho: Math.hypot(dx, dz), dy: n.c[1] - n.e[1], off: wrap(n.a[0] - psi - Math.PI) }; };
  const ride = (u) => {
    const { A, L, top, turn } = leg, B = nodes[leg.j], a = arm(A), b = arm(B), s = smooth(0, 0.96, u), h = 4 * s * (1 - s), m = (k) => mix(A.e[k], B.e[k], s);
    const e = [m(0), m(1) + top * h, m(2)], q = smooth(0, 1, u), psi = a.psi + turn[0] * smooth(0, 0.6, u) + turn[1] * smooth(0.4, 1, u), rho = mix(mix(a.rho, b.rho, q), leg.far, h);
    const x = e[0] + Math.sin(psi) * rho, z = e[2] + Math.cos(psi) * rho; let y = e[1] + mix(mix(a.dy, b.dy, q), -top * 0.42, h), up = 0;
    for (const [ox, on, or, oh] of ROOFS) up = Math.max(up, (oh + 14 - y) * (1 - smooth(or + 14, or + 110, Math.hypot(x - ox, z + on))) * smooth(0, 0.1, u) * (1 - smooth(0.95, 1, u))); y += up;
    const w = smooth(0.02, 0.3, u) * (1 - smooth(0.7, 0.98, u)), sx = mix(mix(A.sx, B.sx, q), tall ? 0 : 0.1, w), sy = mix(mix(A.sy, B.sy, q), tall ? 0.12 : 0, w), half = cam.fov * Math.PI / 360;
    const yaw = psi + Math.PI + mix(a.off, b.off, q) * (1 - w), rise = Math.atan2(e[1] - y, rho), pitch = mix(mix(A.a[1], B.a[1], q), Math.max(rise * 0.45 - 0.1, rise - half * (0.74 - 2 * sy)), w);
    return { e, v: [x, y, z, x + Math.sin(yaw) * Math.cos(pitch) * 200, y + Math.sin(pitch) * 200, z + Math.cos(yaw) * Math.cos(pitch) * 200, sx, sy], view: { c: [x, y, z], a: [yaw, pitch], sx, sy } };
  };
  const phase = [], whirl = [];
  const launch = (from, j, more) => {
    const B = nodes[j], dx = B.e[0] - from.e[0], dz = B.e[2] - from.e[2], L = Math.hypot(dx, dz), a = arm(from).psi, b = arm(B).psi, back = Math.atan2(-dx, -dz);
    leg = { j, u: 0, A: from, L, top: clamp(L * 0.125, 170, 430), far: clamp(L * 0.19, 380, 900), T: clamp(1.5 + L / 9000, 1.6, 2), ...more };
    // с какого бока огибать, чтобы не задеть Байтерек и высотку
    let best = 1e9, pick; for (const o of [0.3, -0.3, 0.6, -0.6, 0, 0.95, -0.95, 1.3, -1.3]) {
      const d = L < 150 ? wrap(b - a) / 2 + (Math.abs(o) > 0.3 ? o : 0) : wrap(back + o - a); leg.turn = [d, wrap(b - a - d)]; let n = Math.abs(leg.turn[0]) * 0.2 + Math.abs(leg.turn[1]) * 0.2 + Math.abs(o) * 0.1;
      for (let u = 0; u <= 1; u += 0.02) { const [x, y, z] = ride(u).v; for (const [ox, on, or, oh] of TALL) if (y < oh && Math.hypot(x - ox, z + on) < or) n += 10; }
      if (n < best) { best = n; pick = leg.turn; }
    }
    leg.turn = pick;
    const src = whirl.findIndex((k, i) => k > 0.9 && i !== j && spin[i]); if (L < 150 && src >= 0 && spin[j]) { const S = spin[src], bear = (q) => Math.atan2(q.dir[0], q.dir[1]); leg.loop = S; leg.top = 60; phase[j] = (phase[src] ?? src) - bear(S) + bear(spin[j]); }
  };

  /* ---------- кадр ---------- */
  let signD = -9, armed = 0, vel = 0, cur = 0, aim = 0, raf = 0, last = 0, time = 0, dead = false, seen = true, slow = 0, frames = 0; const loadd = {};
  const need = (s) => { if (loadd[s.id]) return loadd[s.id]; return (loadd[s.id] = (async () => { const [a, b] = await Promise.all([tex(`${base}img/${s.id}-0.webp?v=2`), tex(`${base}img/${s.id}-1.webp?v=2`)]); s.uT.a.value = a; s.uT.b.value = b || a; s.tex = !!a; await MAKE[s.id](s).catch((e) => { console.warn('city:', s.id, e); s.step = s.step || (() => {}); }); await heat(s); s.ready = true; })()); };
  const E = new THREE.Vector3();
  let base0 = null, heading = 1, resting = true, since = 9, born = null;   // born — когда выстрелили при открытии (null: ещё нет)
  let hopTo = null;                                         // whirl — насколько огонёк сейчас кружит у каждой остановки
  const GUN = V(-1168, 1512, 3), INTRO = 1.9;
  const frame = (dt) => {
    if (Math.abs(vel) > 0.02) heading = mix(heading, Math.sign(vel), 1 - Math.exp(-dt * 5)); const go = leg && ride(leg.u), e = go ? go.e : embers(cur, heading), o = [0, 0, 0], loop = leg && leg.loop; let near = 9;
    if (!calm) for (const [i, q] of spin.entries()) { if (!q) continue; const c = nodes[i].e, by = 1 - smooth(80, 520, Math.hypot(e[0] - c[0], e[2] - c[2])); near = Math.min(near, Math.abs(cur - i));
      const k = whirl[i] = leg ? Math.min(1, (leg.orb[i] || 0) * (1 - smooth(0, 0.35, leg.u)) + (i === leg.j ? by * smooth(0.45, 0.85, leg.u) : 0)) : Math.abs(cur - i) < 1 ? by : 0;
      // подлетает: круг начнётся в ту сторону, куда огонёк уже летит, — без разворота на месте
      if (k < 0.04 && base0 && !loop) { const x = c[0] - base0[0], z = c[2] - base0[2], [dx, dn] = q.dir; if (Math.hypot(x, z) > 30) phase[i] = Math.atan2(-q.a * (x * dn + z * dx), q.b * (x * dx - z * dn)) - 1.15 * (time + 0.8 * (leg ? leg.T * (1 - leg.u) : hopTo ? hopTo.T * (1 - hopTo.t) : 0.4)); }
      if (loop && i !== leg.j) { whirl[i] = 0; continue; } if (!k && !loop) continue;
      // обе остановки у Байтерека: не взлёт свечой и сразу вниз, а виток спирали вокруг башни
      const K = loop ? mix(loop.a / q.a, 1, smooth(0, 1, leg.u)) * (1 + 0.45 * Math.sin(Math.PI * leg.u)) : k; if (loop) whirl[i] = Math.min(1, K);
      const t = time * 1.15 + (phase[i] ?? i) + (loop ? 6.2832 * smooth(0, 1, leg.u) : 0), u = Math.cos(t) * q.a * K, w = Math.sin(t) * q.b * K, [dx, dn] = q.dir; o[0] += dn * u + dx * w; o[2] += dx * u - dn * w; o[1] += Math.sin(t + 0.25) * (loop ? mix(loop.h, q.h, smooth(0, 1, leg.u)) : q.h * k); }
    const g = smooth(0.04, 0.13, near), v = go ? go.v : path(cur, [e[0] + o[0] * g, e[1] + o[1] * g, e[2] + o[2] * g], heading); if (go) view = go.view; base0 = e;
    const drift = calm ? 0 : 1; cam.position.set(v[0] + Math.sin(time * 0.21) * 3 * drift, v[1] + Math.sin(time * 0.33) * 1.2 * drift, v[2] + Math.cos(time * 0.17) * 3 * drift); cam.lookAt(v[3], v[4], v[5]);
    cam.setViewOffset(W, H, -v[6] * W, v[7] * H, W, H); cam.updateMatrixWorld();
    E.set(e[0] + o[0], e[1] + o[1] + (calm ? 0 : Math.sin(time * 1.1) * 1.2), e[2] + o[2]);
    // Байтерек огонёк огибает, а не проходит насквозь
    if (!calm) { const x = E.x + 1009, z = E.z + 1474, q = Math.hypot(x, z) || 1, R = 27 * (1 - smooth(112, 140, E.y)); if (q < R) { E.x = -1009 + x / q * R; E.z = -1474 + z / q * R; } }
    // в перелёте чуть покачивается, чтобы шлейф не прятался за головой; дуга при этом остаётся чистой
    const rush = calm ? 0 : clamp(Math.abs(vel) / 0.6); if (rush > 0.01) { const q = cam.position.distanceTo(E) * 0.022 * rush, a = Math.atan2(v[3] - v[0], v[5] - v[2]) + Math.PI / 2; E.x += Math.sin(a) * Math.cos(time * 3.4) * q; E.z += Math.cos(a) * Math.cos(time * 3.4) * q; E.y += Math.sin(time * 3.4) * q * 0.55; }
    // первый выстрел: с бульвара свечой вверх и на круг у Байтерека
    let hidden = 0; if (!calm && (leg ? leg.first || (leg.j === 0 && leg.u > 0.8) : cur < 0.2)) { const t = born === null ? 0 : clamp((time - born) / INTRO), k = 1 - (1 - t) ** 2.6; if (born === null) hidden = 1; if (t < 1) { const y = mix(GUN.y, E.y, k) + Math.sin(Math.PI * Math.min(1, k * 1.02)) * 34; E.lerpVectors(GUN, E, k); E.y = Math.max(3, y); } }
    U.uEmber.value.copy(E);
    U.uLit.value = calm ? cur + 0.35 : cur + 0.1; U.uDawn.value = smooth(HOW - 0.9, END, cur) * 0.92; U.uTime.value = time;
    const from = (p) => leg ? (p === leg.j ? (leg.d[p] === undefined ? leg.u - 1 : mix(leg.d[p], 0, leg.u)) : leg.d[p] === undefined ? 9 : leg.d[p] + (leg.d[p] < -0.06 ? -leg.u : leg.u)) : cur - p, da = from(ASTRA + 1);
    U.uGrid.value = smooth(-0.28, 0, da) * (1 - smooth(0.12, 0.4, da));
    sky.position.copy(cam.position); scene.fog.color.setRGB(mix(0.03, 0.17, U.uDawn.value), mix(0.03, 0.14, U.uDawn.value), mix(0.055, 0.2, U.uDawn.value), THREE.LinearSRGBColorSpace);
    const dist = E.distanceTo(cam.position), pulse = 1 + 0.06 * Math.sin(time * 7) + 0.04 * Math.sin(time * 13);
    if (calm) { fire.position.copy(E); fire.scale.setScalar(clamp(dist * 0.06, 11, 60) * (tall ? 0.8 : 1) * 0.53); U.uEmberI.value = 1; }
    else {
      // за шаром Байтерека сияние гаснет, а не просвечивает насквозь
      const tx = -1009 - cam.position.x, tz = -1474 - cam.position.z, ex = E.x - cam.position.x, ez = E.z - cam.position.z, el = Math.hypot(ex, ez), dim = el > Math.hypot(tx, tz) && Math.hypot(E.x + 1009, E.z + 1474) < 60 ? 0.3 + 0.7 * smooth(5, 14, Math.abs(tx * ez - tz * ex) / el) : 1;
      comet.move(E, dist, dt, time, { hidden, dim, rush, cam }); since += dt;
      // выстрел, когда срывается с места, и салют, когда прилетел
      const off = leg ? Math.min(leg.u, 1 - leg.u) : Math.abs(cur - Math.round(cur)); if (resting && off > (leg ? 0.01 : 0.055) && !(leg && leg.u > 0.5)) { resting = false; if (since > 0.7) { comet.boom(1); since = 0; } } else if (!resting && off < 0.03 && (leg ? leg.u > 0.5 : Math.abs(vel) < 0.12)) { resting = true; if (since > 0.7) { comet.boom(0.6); since = 0; } }
      if (born === null && armed && time > armed) { born = time; comet.cold(); comet.boom(1); since = 0; }
      U.uEmberI.value = (1 - hidden) * pulse * 1.15 + comet.flash * 4.5;
    }

    for (const s of STOPS) {
      const d = s.d = from(s.p), vis = Math.abs(d) < 0.62; if (Math.abs(d) < 1.15) need(s); s.g.visible = vis || !!s.heat; if (!vis) continue;
      const k = d < 0 ? smooth(-0.36, -0.03, d) : 1 - 0 * d, o = d < 0 ? smooth(-0.55, -0.3, d) : 1; s.uT.o.value = s.tex ? mix(s.uT.o.value, o, 1 - Math.exp(-dt * 6)) : 0; s.halo.material.opacity = 0.3 * s.uT.o.value;
      if (s.ready) { s.kk = s.kk === undefined ? 0 : s.kk; s.kk += clamp(k - s.kk, -dt * 1.3, dt * 1.3); if (s.step) s.step(calm ? 1 : s.kk, calm ? 0 : time); }
      if (Math.abs(d) < 0.3) { s.slideT += dt; if (s.slideT > 4.2) { s.slideT = 0; s.slide = 1 - s.slide; } } s.uT.u1.value = clamp(s.uT.u1.value + (s.slide ? dt : -dt) / 0.9); s.uT.k.value = smooth(0, 1, s.uT.u1.value);
    }
    const ds = signD = from(END); sign.g.visible = leg ? Math.abs(ds) < 0.7 || leg.j === HOW : cur > HOW - 0.4; if (sign.g.visible) sign.step(ds > 0 ? 1 - smooth(0.05, 0.28, ds) : smooth(-0.28, -0.05, ds), dt, time);
    renderer.render(scene, cam); if (onFrame) onFrame(leg ? (leg.u > 0.7 ? leg.j : -9) : cur, dt);
  };
  // перелёт со свайпа: ровно за T секунд, с того места и с той скоростью, что есть сейчас, — без рывка, даже если передумали в воздухе
  const SWIPE = 1.7;
  const swing = (to) => { const d = Math.abs(to - cur), T = clamp(0.75 + 0.95 * d, 0.6, d > 1.3 ? 2 : SWIPE); hopTo = { to, a: cur, v: clamp(vel, -1.2, 1.2) * T, t: 0, T }; };
  const advance = (dt) => {   // плавный разгон и остановка; дальний перелёт из меню — быстрее обычного
    if (calm) cur = aim; else if (leg) {
      leg.u = Math.min(1, leg.u + dt / leg.T); cur = mix(leg.p0, leg.j, smooth(0, 1, leg.u)); vel = 0.6 * Math.sin(Math.PI * leg.u); heading = 1;
      if (leg.u >= 1) { frame(dt); cur = leg.j; vel = 0; leg = null; if (Math.abs(aim - cur) > 0.1) swing(aim); return; }
    } else if (hopTo) {
      const q = hopTo, t = q.t = Math.min(1, q.t + dt / q.T), t2 = t * t, t3 = t2 * t, was = cur; cur = clamp((2 * t3 - 3 * t2 + 1) * q.a + (t3 - 2 * t2 + t) * q.v + (3 * t2 - 2 * t3) * q.to, 0, END); vel = dt ? (cur - was) / dt : vel;
      if (t >= 1) { hopTo = null; vel = 0; }
    } else { const d = aim - cur, top = Math.max(0.52, Math.abs(d) * 1.4); vel = mix(vel, clamp(d * 3.4, -top, top), 1 - Math.exp(-dt * 7)); cur += vel * dt; if (Math.abs(d) < 1e-4 && Math.abs(vel) < 1e-3) { cur = aim; vel = 0; } }
    frame(dt);
  };
  const tick = (now) => {
    raf = 0; if (dead || !seen) return;
    const raw = (now - last) / 1000 || 0.016, dt = Math.min(0.05, raw); last = now; time += dt;
    const go = queue.shift(); advance(dt); if (go) go();
    // слабое устройство: рисуем менее подробно, чтобы полёт оставался плавным. Не помогло — значит, кадры держит само устройство
    // (экономия заряда даёт ровно 30 в секунду): возвращаем чёткость и больше не трогаем
    if (raw < 0.2 && time > 1.2 && !settled) {
      slow += raw;
      if (++frames === 45) {
        const avg = slow / 45; slow = frames = 0;
        if (dpr <= 0.85) { settled = true; if (avg > before * 0.85) { dpr = full; resize(); } memo(dpr); }
        else if (avg > 0.0235) { before = before || avg; dpr = Math.max(0.85, dpr - 0.4); resize(); }
        else if (before) { settled = true; memo(dpr); }
      }
    }
    raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf && !dead && seen) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dead = true; cancelAnimationFrame(raf); if (onLost) onLost(); });
  resize(); sign.draw('ВАШ БИЗНЕС');
  if (renderer.compileAsync) await renderer.compileAsync(scene, cam).catch(() => {});
  if (renderer.getContext().isContextLost()) throw new Error('webgl');

  return {
    // hop: цель — соседняя остановка, летим к ней целиком и не ждём, пока докрутится страница
    fly(p, now, hop) { const to = clamp(p, 0, END); aim = to; if (now) hopTo = null; else if (hop && !leg && !calm) { if (!hopTo || Math.abs(hopTo.to - to) > 0.1) swing(to); } else if (hopTo && Math.abs(hopTo.to - to) > 0.1) hopTo = null; if (now) { leg = null; cur = aim; vel = 0; if (comet) comet.cold(); } },
    // прямой перелёт к остановке j одной дугой; можно позвать и посреди другого перелёта
    jump(j) {
      if (calm || !view || (leg && leg.j === j)) return;
      const d = {}; for (const s of STOPS) if (Math.abs(s.d) < 0.62) d[s.p] = s.d; if (Math.abs(signD) < 0.62) d[END] = signD;
      const s = STOPS.find((q) => q.p === j); if (s) need(s);
      launch({ ...view, e: [...base0] }, j, { p0: cur, first: leg ? leg.first && leg.u < 0.5 : cur < 0.2, orb: [...whirl], d });
      aim = j; resting = true; hopTo = null;
    },
    get flying() { return !!leg; }, get left() { return hopTo ? hopTo.T * (1 - hopTo.t) : 0; },
    // модели и экраны готовим заранее, пока человек читает первый экран: тогда в полёте нет рывков
    async warm() { carParts('./car-sat.js?v=2', 'sedan'); if (STOPS.some((s) => s.id === 'neo')) carParts('./car-neo.js?v=2', 'gt'); for (const s of STOPS) { if (dead) return; await need(s); } },
    start() { armed = time + 0.3; wake(); }, resize, sign: (t, face) => sign.draw(t, face),
    pause(x) { seen = !x; if (x) { cancelAnimationFrame(raf); raf = 0; for (const f of queue.splice(0)) f(); } else wake(); },
    get p() { return cur; },
    // для проверки и снимков: поставить камеру и дождаться моделей
    async shot(p, way = 1) { this.pause(true); await Promise.all(STOPS.filter((s) => Math.abs(p - s.p) < 1.15).map(need)); leg = hopTo = null; cur = aim = p; vel = 0; heading = way; born = time - 9; resting = true; if (comet) comet.cold(); for (const s of STOPS) { s.kk = 1; s.uT.o.value = 1; } for (let i = 0; i < 30; i++) { time += 0.05; frame(0.05); } },
    info: () => ({ dpr, W, H, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }), dbg: { STOPS, cam, U, scene, renderer, step(dt) { time += dt; advance(dt); } },
  };
}
