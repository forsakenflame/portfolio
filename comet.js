/* Огонёк: язычок пламени из логотипа (createFlame), за ним в полёте — шлейф, искры и вспышка. На остановке он спокойно горит.
   Где он сейчас, решает city.js, здесь — только вид.
   move(E, dist, dt, time, …) — каждый кадр; boom(сила) — выстрел или салют в текущей точке; cold() — забыть шлейф (камеру переставили). */
import * as THREE from 'three';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
export const NOISE = 'float h1(vec2 p){ p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); } float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }';

/* ---------- пламя: та же форма, что в логотипе. Рисуем её один раз и считаем для каждой точки расстояние до края — шейдер по нему красит и колышет ---------- */
const flameTex = () => {
  const w = 64, h = 96, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  g.setTransform(1.275, 0, 0, 1.275, 32 - 32 * 1.275, 79 - 54 * 1.275); g.fill(new Path2D('M33 8c2 10 15 16 15 30a16 16 0 0 1-32 0c0-8 5-11 7-18 4 2 5 6 5 9 4-5 6-12 5-21Z'));
  const px = g.getImageData(0, 0, w, h).data, INF = 1e9;
  const edt = (inside) => {                                    // расстояние до ближайшей закрашенной (или пустой) точки, в два прохода
    const f = new Float64Array(w * h); for (let i = 0; i < w * h; i++) f[i] = (px[i * 4 + 3] > 127) === inside ? 0 : INF;
    const line = (n, at) => { const d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1); let k = 0; z[0] = -INF; z[1] = INF; const q = (i) => f[at(i)]; for (let i = 1; i < n; i++) { let s; do { const r = v[k]; s = ((q(i) + i * i) - (q(r) + r * r)) / (2 * i - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = i; z[k] = s; z[k + 1] = INF; } k = 0; for (let i = 0; i < n; i++) { while (z[k + 1] < i) k++; d[i] = (i - v[k]) ** 2 + q(v[k]); } for (let i = 0; i < n; i++) f[at(i)] = d[i]; };
    for (let x = 0; x < w; x++) line(h, (i) => i * w + x); for (let y = 0; y < h; y++) line(w, (i) => y * w + i); return f;
  };
  const a = edt(false), b = edt(true), out = new Uint8Array(w * h * 4), far = a.map((_, i) => Math.sqrt(a[i]) - Math.sqrt(b[i])), soft = (x, y) => { let q = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X >= 0 && X < w && Y >= 0 && Y < h) { q += far[Y * w + X]; n++; } } return q / n; }; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = soft(x, y); out.fill(clamp(128 + d * 5.2, 0, 255), ((h - 1 - y) * w + x) * 4, ((h - 1 - y) * w + x) * 4 + 4); }
  const t = new THREE.DataTexture(out, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
};
export function createFlame(uTime) {
  const u = { uTime, map: { value: flameTex() }, a: { value: 1 }, dir: { value: new THREE.Vector2(0, 1) }, len: { value: 1 }, wild: { value: 0 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.5).translate(0, 0.21, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u,
    vertexShader: `varying vec2 v; uniform vec2 dir; uniform float len; void main(){ v = uv; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); float s = length(modelMatrix[0].xyz);
      vec2 q = position.xy * s; q.y *= q.y > 0. ? len : 1.; q.x *= mix(1., .86, clamp(len - 1., 0., 1.)); gl_Position = projectionMatrix * (c + vec4(vec2(dir.y, -dir.x) * q.x + dir * q.y, 0., 0.)); }`,
    fragmentShader: NOISE + `varying vec2 v; uniform sampler2D map; uniform float uTime, a, wild;
      float sd(vec2 p){ return (texture2D(map, p).r - .502) * 1.93; }
      void main(){
        float up = clamp((v.y - .2) / .75, 0., 1.), t = uTime * mix(1., 2.1, wild);
        // кончик колышется, низ стоит на месте
        vec2 p = v; p.x += (sin(t * 5.2 - v.y * 6.5) * .035 + sin(t * 8.7 - v.y * 11.) * .018 + (n1(vec2(v.x * 4., v.y * 5. - t * 3.2)) - .5) * .11) * up * up * 1.25; p.y += (n1(vec2(v.x * 5. + 9., t * 2.6)) - .5) * .07 * up;
        // внутри бегут вверх языки пламени и чуть «съедают» край: в полёте сильнее, на остановке почти ровный силуэт логотипа
        float n = n1(vec2(v.x * 7., v.y * 6. - t * 3.6)) * .62 + n1(vec2(v.x * 15., v.y * 12. - t * 6.5)) * .38, bite = (n - .5) * mix(.16, .42, wild) * smoothstep(.1, .75, up);
        float d = sd(p) + bite * .8; vec2 o = vec2(.5, .30), q = o + (p - o - vec2(0., -.035)) / .62; float e = q.x < .02 || q.x > .98 || q.y > .98 || q.y < .02 ? -1. : sd(q); e += (n - .5) * .34;
        float w = fwidth(sd(p)) + .012, body = smoothstep(-w - .02, w + mix(.10, .20, wild), d), hot = smoothstep(-.42, .30, e), heart = smoothstep(-.02, .62, e);
        vec3 c = mix(vec3(.85, .060, .004), vec3(1., .20, .016), smoothstep(.0, .16, d)); c = mix(c, vec3(1., .47, .075), hot * (.72 + .5 * n)); c = mix(c, vec3(1.3, 1.12, .80), heart);
        float rim = exp(-max(-d, 0.) * 7.) * (1. - body) * smoothstep(-.98, -.6, d);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * body + vec3(1., .36, .08) * rim * .5, body) * a;
      }` })); m.frustumCulled = false; m.renderOrder = 11;
  return { m, u };
}

export function createComet({ scene, U, glowTex, small }) {
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const sprite = (color, order, depthTest) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, depthTest, fog: false, ...add })); s.renderOrder = order; s.frustumCulled = false; scene.add(s); return s; };
  const halo = sprite(0xff6a1c, 8, false), glow = sprite(0xffa040, 9, false), head = createFlame(U.uTime), flash = sprite(0xffc27a, 12, false);

  scene.add(head.m);

  /* ---------- шлейф: лента по следу, всегда лицом к камере ---------- */
  const M = small ? 40 : 64, LIFE = 1.7, hist = [];
  const rp = new Float32Array(M * 6), rd = new Float32Array(M * 6), rs = new Float32Array(M * 4), ri = [];
  for (let i = 0; i < M; i++) { rs.set([-1, i / (M - 1), 1, i / (M - 1)], i * 4); if (i) { const k = i * 2; ri.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('aD', new THREE.BufferAttribute(rd, 3)); rg.setAttribute('aS', new THREE.BufferAttribute(rs, 2)); rg.setIndex(ri);
  const uT = { uTime: U.uTime, uS: { value: 8 }, uL: { value: 1 }, uA: { value: 1 }, uStep: { value: 1 } };
  const tail = new THREE.Mesh(rg, new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: uT,
    vertexShader: `attribute vec3 aD; attribute vec2 aS; varying vec2 v; varying float z; uniform float uS, uTime, uStep;
      void main(){ v = aS; vec4 q = modelViewMatrix * vec4(position, 1.); vec3 d = mat3(modelViewMatrix) * aD, s = cross(d, q.xyz); float l = length(s); s = l > 1e-4 ? s / l : vec3(0.);
        float w = uS * (.16 + .34 * smoothstep(0., .34, v.y)) * smoothstep(0., .05, v.y) * pow(1. - v.y, .8) * smoothstep(.35, 1.5, length(aD) / uStep);
        z = -q.z; q.xyz += s * aS.x * w; gl_Position = projectionMatrix * q; }`,
    fragmentShader: NOISE + `varying vec2 v; varying float z; uniform float uTime, uL, uA;
      void main(){ float x = v.x, u = v.y, a = u * uL;
        float n = n1(vec2(a * .9 - uTime * 7., x * 1.6 + 5.)) * .62 + n1(vec2(a * 2.3 - uTime * 13., x * 3.4)) * .38;
        x += (n1(vec2(a * .55 - uTime * 4., 2.)) - .5) * 1.1 * smoothstep(.05, .8, u);
        float e = abs(x), body = smoothstep(1., .1, e + (n - .35) * 1.15 * smoothstep(.0, .5, u)), needle = exp(-e * e * mix(26., 60., u)) * pow(1. - u, 1.6);
        float heat = body * pow(1. - u, 1.25) * (.55 + .75 * n) * smoothstep(0., .06, u); needle *= smoothstep(0., .06, u);
        vec3 c = vec3(1., .16, .02) * smoothstep(.0, .35, heat) * .75 + vec3(1., .42, .07) * smoothstep(.22, .75, heat) + vec3(1., .85, .5) * smoothstep(.62, 1.05, heat);
        c += vec3(1.5, 1.05, .62) * needle;
        gl_FragColor = vec4(c * uA * smoothstep(14., 90., z), 1.);
        #include <colorspace_fragment>
      }` })); tail.frustumCulled = false; tail.renderOrder = 10; scene.add(tail);

  /* ---------- ударная волна и лучи вспышки ---------- */
  const uB = { t: { value: 9 }, k: { value: 0 } };
  const wave = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ ...add, depthTest: false, uniforms: uB, vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); float s = length(modelMatrix[0].xyz); gl_Position = projectionMatrix * (c + vec4(position.xy * s, 0., 0.)); }',
    fragmentShader: NOISE + `varying vec2 v; uniform float t, k; void main(){ float r = length(v), a = atan(v.y, v.x), q = 1. - exp(-t * 4.2), R = .96 * q, fade = pow(max(1. - t / .85, 0.), 2.);
        float d = r - R, ring = (exp(-d * d * 26000.) * .8 + step(d, 0.) * exp(d * 26.) * .16) * (.55 + .45 * sin(a * 5. + 1.7) * sin(a * 3. - t * 2.));
        float ray = pow(.5 + .5 * sin(a * 13. + 2.2 * sin(a * 3.)), 14.) * (.35 + .65 * pow(sin(a * 2. + .8), 2.)) * smoothstep(.62 * R, 0., r) * exp(-t * 9.) * 1.5;
        gl_FragColor = vec4((vec3(1., .50, .20) * ring * .8 + vec3(1., .70, .36) * ray) * fade * k * smoothstep(1., .9, r), 1.);
        #include <colorspace_fragment>
      }` })); wave.frustumCulled = false; wave.renderOrder = 12; wave.visible = false; scene.add(wave);

  /* ---------- искры ---------- */
  const NT = small ? 170 : 380, tp = new Float32Array(NT * 3).fill(-9999), tl = new Float32Array(NT * 2), tv = new Float32Array(NT * 3), rate = new Float32Array(NT), tg = new THREE.BufferGeometry(); let next = 0, owed = 0;
  for (let i = 0; i < NT; i++) tl[i * 2 + 1] = Math.random();
  tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('l', new THREE.BufferAttribute(tl, 2));
  const sparks = new THREE.Points(tg, new THREE.ShaderMaterial({ ...add, uniforms: { uPx: U.uPx, uTime: U.uTime, uS: uT.uS },
    vertexShader: 'attribute vec2 l; varying float a, near; uniform float uPx, uTime, uS; void main(){ a = l.x * (.7 + .3 * sin(uTime * (18. + l.y * 22.) + l.y * 90.)); vec4 q = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * q; near = smoothstep(30., 130., -q.z); gl_PointSize = l.x > 0. ? clamp(uPx * uS * (.05 + .15 * l.y * l.y) * (.5 + l.x) / -q.z, 1.6, 15.) : 0.; }',
    fragmentShader: 'varying float a, near; void main(){ float d = length(gl_PointCoord - .5) * 2.; float g = near * exp(-d * d * 5.) * smoothstep(1., .7, d); gl_FragColor = vec4(mix(vec3(1., .22, .03), vec3(1.5, 1.05, .55), a * a) * g * min(a * 1.7, 1.3), 1.);\n#include <colorspace_fragment>\n}' })); sparks.frustumCulled = false; sparks.renderOrder = 9; scene.add(sparks);
  const R = () => Math.random() - 0.5;
  const spark = (x, y, z, vx, vy, vz, life) => { const i = next; next = (next + 1) % NT; tp.set([x, y, z], i * 3); tv.set([vx, vy, vz], i * 3); tl[i * 2] = 1; rate[i] = 1 / life; };

  const P = new THREE.Vector3(1e6, 0, 0), D = new THREE.Vector3(); let S = 8, bt = 9, bk = 0, wake = 0, go = 0; const tip = new THREE.Vector2(0, 1), V3 = new THREE.Vector3();
  return {
    get flash() { return bk * Math.exp(-bt * 5.5); },
    cold() { hist.length = 0; owed = 0; tl.forEach((_, i) => { if (!(i % 2)) tl[i] = 0; }); wake = 0; },
    boom(k = 1) {
      bt = 0; bk = k; wave.position.copy(P); flash.position.copy(P); const n = Math.round((small ? 46 : 110) * k);
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, u = R() * 2, q = Math.sqrt(1 - u * u), v = S * (1.5 + 6.5 * Math.random() ** 1.6) * (0.7 + 0.3 * k); spark(P.x, P.y, P.z, Math.cos(a) * q * v, u * v + S * 1.2, Math.sin(a) * q * v, 0.6 + Math.random() * 1.3); }
    },
    move(E, dist, dt, time, { hidden = 0, dim = 1, rush = 0, cam } = {}) {
      go = mix(go, rush, 1 - Math.exp(-dt * (rush > go ? 9 : 2.6)));   // 1 — летит, 0 — спокойно горит
      S = clamp(dist * (0.036 + 0.016 * rush), 5.5, 42); uT.uS.value = S; const jump = P.distanceTo(E), first = !hist.length; const speed = first ? 0 : jump / Math.max(dt, 1e-3); D.subVectors(E, P); P.copy(E);
      hist.unshift({ x: E.x, y: E.y, z: E.z, t: time }); while (hist.length > 2 && time - hist[hist.length - 1].t > LIFE) hist.pop();
      // след: не длиннее своей жизни и не длиннее доли расстояния до камеры, иначе он пролетал бы сквозь зрителя
      let total = 0; const cap = mix(S * 2.1, Math.max(60, dist * 0.7), go), acc = [0]; for (let i = 1; i < hist.length; i++) { const a = hist[i - 1], b = hist[i]; total += Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); acc.push(total); }
      const L = Math.min(total, cap); let j = 1;
      for (let i = 0; i < M; i++) {
        const s = i / (M - 1) * L; while (j < hist.length - 1 && acc[j] < s) j++;
        const a = hist[j - 1], b = hist[j] || a, t = hist.length > 1 ? clamp((s - acc[j - 1]) / (acc[j] - acc[j - 1] || 1)) : 0, o = i * 6, age = time - mix(a.t, b.t, t);
        rp[o] = rp[o + 3] = mix(a.x, b.x, t); rp[o + 1] = rp[o + 4] = mix(a.y, b.y, t) + age * age * S * 0.22; rp[o + 2] = rp[o + 5] = mix(a.z, b.z, t);
      }
      for (let i = 0; i < M; i++) { const a = Math.max(0, i - 1) * 6, b = Math.min(M - 1, i + 1) * 6, o = i * 6; for (let c = 0; c < 3; c++) rd[o + c] = rd[o + 3 + c] = rp[a + c] - rp[b + c]; }
      rg.attributes.position.needsUpdate = rg.attributes.aD.needsUpdate = true; uT.uL.value = L / S; uT.uStep.value = L / (M - 1) || 1; uT.uA.value = (1 - hidden) * clamp(L / (S * 2)) * mix(0.26, 1, go); tail.visible = L > 0.5;

      // искры сыплются со шлейфа, чем быстрее полёт — тем гуще
      if (hidden < 0.5 && dt > 0) { owed = Math.min(owed + dt * mix(6, clamp(26 + speed * 0.5, 0, small ? 90 : 210), go), 14); while (owed >= 1) { owed--; const h = hist[Math.min(hist.length - 1, Math.floor(Math.random() ** 2 * hist.length * 0.5))], k = Math.min(0.16, 40 / (speed + 1)) / Math.max(dt, 1e-3); spark(h.x + R() * S * 0.3, h.y + R() * S * 0.3, h.z + R() * S * 0.3, D.x * k + R() * S * 1.5, D.y * k + (Math.random() - 0.35) * S * 1.4 + (1 - go) * S * 1.5, D.z * k + R() * S * 1.5, 0.5 + Math.random() * 1.1); } }
      const drag = Math.exp(-dt * 1.7), g = S * 1.5 * dt;
      for (let i = 0; i < NT; i++) if (tl[i * 2] > 0) { tl[i * 2] = Math.max(0, tl[i * 2] - dt * rate[i]); const o = i * 3; tv[o] *= drag; tv[o + 1] = tv[o + 1] * drag - g; tv[o + 2] *= drag; tp[o] += tv[o] * dt; tp[o + 1] += tv[o + 1] * dt; tp[o + 2] += tv[o + 2] * dt; }
      tg.attributes.position.needsUpdate = tg.attributes.l.needsUpdate = true;

      const beat = 1 + 0.05 * Math.sin(time * 23) + 0.05 * Math.sin(time * 37), on = 1 - hidden;
      // остриё смотрит вверх, а на скорости — назад, как у факела на ветру
      if (cam && dt > 0) { let k = 1; while (k < M - 1 && k / (M - 1) * L < S * 1.6) k++; V3.set(rp[k * 6], rp[k * 6 + 1], rp[k * 6 + 2]).project(cam); const bx = V3.x, by = V3.y; V3.copy(E).project(cam); const tx = (bx - V3.x) * cam.aspect, ty = by - V3.y, tl = Math.hypot(tx, ty) || 1, w = speed / (S * 11) * clamp(tl / 0.02) * mix(0.4, 1, go), x = tx / tl * w, y = 1 / (1 + w * 0.6) + ty / tl * w, l = Math.hypot(x, y) || 1, f = 1 - Math.exp(-dt * mix(7, 32, go)); tip.x = mix(tip.x, x / l, f); tip.y = mix(tip.y, y / l, f); const q = Math.hypot(tip.x, tip.y); if (q > 0.05) head.u.dir.value.set(tip.x / q, tip.y / q); }
      halo.position.copy(E); glow.position.copy(E); head.m.position.copy(E); head.m.scale.setScalar(S * mix(1.75, 1.6, go) * (1 + (beat - 1) * 0.5)); head.u.len.value = mix(1, 1.45, go); head.u.wild.value = go; head.u.a.value = on; head.m.visible = on > 0.01;
      halo.scale.setScalar(S * 11 * beat); halo.material.opacity = mix(0.30, 0.42, go) * on * dim; glow.scale.setScalar(S * 4.2 * beat); glow.material.opacity = mix(0.34, 0.5, go) * on * dim;
      bt += dt; const f = bk * Math.exp(-bt * 8); flash.visible = f > 0.01; flash.material.opacity = Math.min(1, f * 1.2); flash.scale.setScalar(S * (9 + 26 * (1 - Math.exp(-bt * 9)))); wave.visible = bt < 0.85; uB.t.value = bt; uB.k.value = bk; wave.scale.setScalar(S * 26 * (0.55 + 0.45 * bk));
    },
  };
}
