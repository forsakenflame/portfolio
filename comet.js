/* Огонёк: живое пламя (createFlame), за ним в полёте — шлейф, искры и вспышка. На остановке он спокойно горит.
   Где он сейчас, решает city.js, здесь — только вид.
   move(E, dist, dt, time, …) — каждый кадр; boom(сила) — выстрел или салют в текущей точке; cold() — забыть шлейф (камеру переставили). */
import * as THREE from 'three';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
export const NOISE = 'float h1(vec2 p){ p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); } float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }';

/* ---------- пламя: целиком считает видеокарта. Капля, которую рвёт бегущий вверх шум: края прозрачные, языки отрываются и гаснут, внутри бело-жёлтый жар, у основания — голубой отсвет ----------
   dir — куда смотрит остриё на экране, len — вытянуто ветром, wild — 1 в полёте, bend — изгиб, когда огонёк повернул, а кончик ещё не успел */
export function createFlame(uTime) {
  const u = { uTime, a: { value: 1 }, dir: { value: new THREE.Vector2(0, 1) }, len: { value: 1 }, wild: { value: 0 }, bend: { value: 0 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3, 4.2).translate(0, 1.1, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u,
    vertexShader: `varying vec2 v; uniform vec2 dir; uniform float len; void main(){ v = position.xy; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); float s = length(modelMatrix[0].xyz);
      vec2 q = position.xy * s; q.y *= q.y > 0. ? len : 1.; gl_Position = projectionMatrix * (c + vec4(vec2(dir.y, -dir.x) * q.x + dir * q.y, 0., 0.)); }`,
    fragmentShader: NOISE + `varying vec2 v; uniform float uTime, a, wild, bend;
      float fb(vec2 p){ return n1(p) * .54 + n1(p * 2.07 + 17.3) * .29 + n1(p * 4.3 + 5.1) * .17; }
      void main(){
        float t = uTime * mix(1., 1.8, wild), y = (v.y + .66) / 2.75, up = clamp((y - .12) / .88, 0., 1.);
        vec2 p = v; p.x += bend * up * up * 1.5;
        // воздух качает пламя: крупно и медленно, потом мелко и быстро; у основания почти не трогает
        p.x += (fb(vec2(p.x * .7 + 3., v.y * .6 - t * 1.4)) - .5) * 1.25 * up + (n1(vec2(p.x * 2.6, v.y * 1.9 - t * 3.7)) - .5) * .30 * sqrt(up);
        float w = .60 * pow(max(0., 1. - (y - .24) / .80), .66), d = (y < .24 ? .60 - length(vec2(p.x, (y - .24) * 2.75)) : w - abs(p.x)) / .60;
        // языки: шум вытянут вверх и бежит быстрее самого пламени, кверху рвёт его на лоскуты
        float n = fb(vec2(p.x * 2.5, v.y * 1.05 - t * 2.2)), k = n1(vec2(p.x * 7.5 + 4., v.y * 2.6 - t * 4.6));
        float h = d + (n - .5) * mix(.32, 2.1, up) + (k - .5) * .34 * up - up * up * .55;
        if (y > .24) h = min(h, d + .55);
        float heat = clamp(h * mix(1.14, 1.0, up) + (n - .5) * .30, 0., 1.), body = smoothstep(0., .34, h);
        vec3 c = vec3(1.55 * pow(heat, .85), 1.30 * pow(heat, 2.1), 1.0 * pow(heat, 4.6)) * mix(1., 1.12, wild);
        float base = smoothstep(.16, .0, y) * smoothstep(-.02, .10, d) * (1. - smoothstep(.10, .42, d)) * (1. - wild); c = mix(c, vec3(.10, .15, .34), base * .55);   // у самого основания огонь прозрачнее и холоднее
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * body, body * mix(.55, .92, heat)) * a;
      }` })); m.frustumCulled = false; m.renderOrder = 11;
  return { m, u };
}

export function createComet({ scene, U, glowTex, small }) {
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const sprite = (color, order, depthTest) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, depthTest, fog: false, ...add })); s.renderOrder = order; s.frustumCulled = false; scene.add(s); return s; };
  const halo = sprite(0xff6a1c, 8, false), glow = sprite(0xffa040, 9, false), head = createFlame(U.uTime), flash = sprite(0xffc27a, 12, false);

  scene.add(head.m);

  /* ---------- шлейф: лента по следу, всегда лицом к камере ---------- */
  const M = small ? 40 : 64, LIFE = 1.7, hist = [], sum = new Float64Array(M + 1);
  const rp = new Float32Array(M * 6), rd = new Float32Array(M * 6), rs = new Float32Array(M * 4), ri = [];
  for (let i = 0; i < M; i++) { rs.set([-1, i / (M - 1), 1, i / (M - 1)], i * 4); if (i) { const k = i * 2; ri.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('aD', new THREE.BufferAttribute(rd, 3)); rg.setAttribute('aS', new THREE.BufferAttribute(rs, 2)); rg.setIndex(ri);
  const uT = { uTime: U.uTime, uS: { value: 8 }, uL: { value: 1 }, uA: { value: 1 }, uStep: { value: 1 } };
  const tail = new THREE.Mesh(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, uniforms: uT,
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
        float hh = clamp(heat * .92 + needle * .42, 0., 1.), al = smoothstep(0., .26, hh) * uA * smoothstep(14., 90., z);
        gl_FragColor = vec4(1.55 * pow(hh, .85), 1.30 * pow(hh, 2.1), pow(hh, 4.6), 1.);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * al, al * mix(.45, .9, hh));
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

  const P = new THREE.Vector3(1e6, 0, 0), D = new THREE.Vector3(); let S = 8, bt = 9, bk = 0, wake = 0, go = 0; const tip = new THREE.Vector2(0, 1), lag = new THREE.Vector2(0, 1), V3 = new THREE.Vector3();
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
      // повороты скругляем: каждая точка следа — среднее соседей примерно на полторы головы в обе стороны; у самой головы след не сдвигается
      const n = Math.min(M >> 2, Math.round(S * 1.5 * (M - 1) / (L || 1))); if (n > 0) for (let pass = 0; pass < 2; pass++) for (let c = 0; c < 3; c++) {
        sum[0] = 0; for (let i = 0; i < M; i++) sum[i + 1] = sum[i] + rp[i * 6 + c]; const end = rp[(M - 1) * 6 + c];
        for (let i = 1; i < M; i++) { const w = Math.min(i, n), b = i + w, over = Math.max(0, b - M + 1); rp[i * 6 + c] = rp[i * 6 + 3 + c] = (sum[Math.min(M, b + 1)] - sum[i - w] + over * end) / (2 * w + 1); }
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
      if (cam && dt > 0) { let k = 1; while (k < M - 1 && k / (M - 1) * L < S * mix(1.6, 2.3, go)) k++; V3.set(rp[k * 6], rp[k * 6 + 1], rp[k * 6 + 2]).project(cam); const bx = V3.x, by = V3.y; V3.copy(E).project(cam); const tx = (bx - V3.x) * cam.aspect, ty = by - V3.y, tl = Math.hypot(tx, ty) || 1, w = speed / (S * 11) * clamp(tl / 0.02) * mix(0.4, 1, go), x = tx / tl * w, y = mix(1, 0.2, go) / (1 + w * 0.6) + ty / tl * w, l = Math.hypot(x, y) || 1, f = 1 - Math.exp(-dt * mix(7, 32, go)); tip.x = mix(tip.x, x / l, f); tip.y = mix(tip.y, y / l, f); const q = Math.hypot(tip.x, tip.y); if (q > 0.05) head.u.dir.value.set(tip.x / q, tip.y / q); lag.lerp(tip, 1 - Math.exp(-dt * 4)); head.u.bend.value = clamp(tip.x * lag.y - tip.y * lag.x, -0.8, 0.8) * mix(1, 0.3, go); }
      halo.position.copy(E); glow.position.copy(E); head.m.position.copy(E); head.m.scale.setScalar(S * mix(0.92, 0.84, go) * (1 + (beat - 1) * 0.4)); head.u.len.value = mix(1, 1.35, go); head.u.wild.value = go; head.u.a.value = on; head.m.visible = on > 0.01;
      halo.scale.setScalar(S * 11 * beat); halo.material.opacity = mix(0.30, 0.42, go) * on * dim; glow.scale.setScalar(S * 4.2 * beat); glow.material.opacity = mix(0.34, 0.5, go) * on * dim;
      bt += dt; const f = bk * Math.exp(-bt * 8); flash.visible = f > 0.01; flash.material.opacity = Math.min(1, f * 1.2); flash.scale.setScalar(S * (9 + 26 * (1 - Math.exp(-bt * 9)))); wave.visible = bt < 0.85; uB.t.value = bt; uB.k.value = bk; wave.scale.setScalar(S * 26 * (0.55 + 0.45 * bk));
    },
  };
}
