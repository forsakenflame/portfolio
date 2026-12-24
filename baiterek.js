/* Байтерек: своя модель по пропорциям настоящего (105 м, шар 22 м, смотровой пояс, 16 «лепестков» и копий).
   Одна сетка и один шейдер: белая сталь, стеклянный ствол, золотой шар, ночная подсветка снизу и из короны.
   Вид детали — aK.x: 0 сталь, 1 ствол, 2 шар, 3 окошко, 4 холм, 5 светящееся. */
import * as THREE from 'three';

const TAU = Math.PI * 2, N = 16, LIFT = 1.5, BALL = 86.5;
const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// силуэт: высота → радиус, снято с фотографии
const SHAPE = [[0, 7.1], [12.4, 6.56], [20.8, 6.2], [30.7, 5.66], [40.5, 5.37], [45.3, 5.42], [50, 5.6], [55, 6.15], [60, 7.24], [64.8, 8.4], [69, 9.6], [73.8, 11.1], [78.7, 13.1], [83.6, 15.7], [88.5, 18.6], [90.5, 19.7]];
const radius = (h) => {
  let i = 0; while (i < SHAPE.length - 2 && h > SHAPE[i + 1][0]) i++;
  const p = (j) => SHAPE[clamp(j, 0, SHAPE.length - 1)], [h0, r0] = p(i), [h1, r1] = p(i + 1), d = h1 - h0, t = clamp((h - h0) / d);
  const m0 = (r1 - p(i - 1)[1]) / (h1 - p(i - 1)[0]) * d, m1 = (p(i + 2)[1] - r0) / (p(i + 2)[0] - h0) * d;
  return (2 * t ** 3 - 3 * t * t + 1) * r0 + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * r1 + (t ** 3 - t * t) * m1;
};
const at = (r, a, h) => new THREE.Vector3(Math.sin(a) * r, h, Math.cos(a) * r);

export function buildBaiterek(shader, small) {
  const pos = [], nor = [], kind = [], idx = [];
  const vert = (p, n, k, u = 0, v = 0, s = 0) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); kind.push(k, u, v, s); return pos.length / 3 - 1; };
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const quad = (a, b, c, d, k, s = 0) => { const n = e1.subVectors(b, a).cross(e2.subVectors(d, a)).normalize().clone(), i = vert(a, n, k, 0, 0, s); vert(b, n, k, 1, 0, s); vert(c, n, k, 1, 1, s); vert(d, n, k, 0, 1, s); idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const tube = (P, r0, r1 = r0, sides = 5, k = 0) => {
    const t = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), n = new THREE.Vector3(), base = pos.length / 3;
    P.forEach((p, i) => {
      t.subVectors(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]).normalize(); x.set(0, 1, 0); if (Math.abs(t.y) > 0.9) x.set(p.x, 0, p.z).normalize(); if (x.lengthSq() < 0.5) x.set(1, 0, 0);
      x.cross(t).normalize(); y.crossVectors(t, x); const r = mix(r0, r1, i / (P.length - 1));
      for (let j = 0; j < sides; j++) { const a = j / sides * TAU; n.copy(x).multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); vert(p.clone().addScaledVector(n, r), n, k); }
      if (i) for (let j = 0; j < sides; j++) { const a = base + (i - 1) * sides + j, b = base + (i - 1) * sides + (j + 1) % sides; idx.push(a, b, b + sides, a, b + sides, a + sides); }
    });
  };
  const hoop = (r, h, w, k = 0, seg = 64, sides = 4) => tube(Array.from({ length: seg + 1 }, (_, i) => at(r, i / seg * TAU, h)), w, w, sides, k);
  const lathe = (P, k, seg = 48) => { for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < seg; j++) { const a = j / seg * TAU, b = (j + 1) / seg * TAU; quad(at(P[i][0], a, P[i][1]), at(P[i][0], b, P[i][1]), at(P[i + 1][0], b, P[i + 1][1]), at(P[i + 1][0], a, P[i + 1][1]), k); } };

  const step = TAU / N, half = step / 2;
  /* «лепестки»: складчатые белые плиты, у земли расходятся щелями, посередине сходятся в сплошную стену */
  const wide = (h) => h < 26 ? mix(0.30, 1, ease(0, 26, h)) : h > 54 ? mix(1, 0.12, clamp((h - 54) / 8)) : 1;
  const fold = (h) => mix(1.0, 0.62, ease(0, 40, h));
  const HS = [0, 4, 8, 12, 16, 20, 24, 28, 33, 38, 43, 48, 51, 54, 56, 58, 60, 62];
  const facet = (k, side, h, t) => { const a = k * step, r = radius(h), w = half * wide(h); return at(r, a, h).lerp(at(r - fold(h), a + side * w, h), t); };
  for (let k = 0; k < N; k++) for (const s of [-1, 1]) {
    for (let i = 0; i < HS.length - 1; i++) { const a = facet(k, s, HS[i], 0), b = facet(k, s, HS[i], 1), c = facet(k, s, HS[i + 1], 1), d = facet(k, s, HS[i + 1], 0); if (s > 0) quad(a, b, c, d, 0); else quad(b, a, d, c, 0); }
    // окошки: чем выше, тем шире, пока стена не станет решёткой
    for (let q = 0; q < 11; q++) {
      const h = 35.6 + q * 1.95, w = mix(0.13, 0.36, q / 10), hh = mix(0.45, 0.78, q / 10), out = facet(k, s, h, 0.5).setY(0).normalize().multiplyScalar(0.07);
      const p = [[h - hh, 0.5 - w], [h - hh, 0.5 + w], [h + hh, 0.5 + w], [h + hh, 0.5 - w]].map(([y, t]) => facet(k, s, y, t).add(out)); if (s < 0) p.reverse(); quad(...p, 3, (k * 7 + q * 3 + (s > 0 ? 5 : 0)) % 17 / 17);
    }
  }
  /* корона: у каждого копья три пояса (два снаружи, один внутри), они сходятся в остриё */
  const TOP = 90.5, turn = (h) => ease(57, 92, h) * 0.4 + clamp((h - 57) / (TOP - 57)) * 0.6;
  const outer = (k, s, h) => at(radius(h), k * step + s * half * turn(h) * (h >= TOP ? 1 : 0.985), h);
  const inner = (k, h) => { const f = clamp((TOP - h) / 12); return at(radius(h) - mix(0, 2.1, f), k * step + half, h); };
  const RUNGS = [57, 60.5, 64, 67.5, 71, 74.5, 78, 81.3, 84.4, 87.2], span = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
  for (let k = 0; k < N; k++) {
    for (const s of [-1, 1]) tube(span(52, TOP, 13).map((h) => outer(k, s, h)), 0.27, 0.13);
    tube(span(55, TOP, 12).map((h) => inner(k, h)), 0.2, 0.1);
    for (let i = 0; i < RUNGS.length; i++) {
      const h = RUNGS[i], g = RUNGS[i + 1], a = outer(k, 1, h), b = outer(k + 1, -1, h), c = inner(k, h), w = 0.12;
      tube([a, b], w, w, 4); if (h > 60) { tube([a, c], w * 0.8, w * 0.8, 3); tube([b, c], w * 0.8, w * 0.8, 3); }
      if (g) { const a2 = outer(k, 1, g), b2 = outer(k + 1, -1, g), c2 = inner(k, g); tube(i % 2 ? [a, b2] : [b, a2], w * 0.8, w * 0.8, 3); if (h > 60) { tube(i % 2 ? [c, a2] : [a, c2], w * 0.7, w * 0.7, 3); tube(i % 2 ? [c, b2] : [b, c2], w * 0.7, w * 0.7, 3); } }
    }
    const tip = outer(k, 1, TOP); const way = tip.clone().sub(outer(k, 1, TOP - 3)).normalize(); tube([tip.clone().addScaledVector(way, -0.4), tip.clone().addScaledVector(way, 1.5)], 0.17, 0.02, 5);
    tube([inner(k, 80), at(10.6, k * step + half, 80)], 0.16, 0.16, 4);
  }
  for (const h of [57, 60.5, 64, 67.5, 71]) hoop(radius(h) + 0.02, h, 0.15);
  /* круговая галерея под шаром */
  lathe([[7.9, 79.6], [10.6, 79.6], [10.6, 80.1], [7.9, 80.1], [7.9, 79.6]], 0, 64); hoop(10.6, 81.3, 0.09); hoop(10.6, 80.7, 0.06); hoop(9.2, 79.5, 0.13, 5);
  /* ствол, входной барабан, холм */
  lathe([[3.6, 0], [3.6, 60], [3.75, 70], [3.75, 79]], 1, 24);
  lathe([[6.0, 0], [6.0, 3.1]], 1, 32); lathe([[6.2, 3.1], [6.2, 4.3], [3.4, 4.5]], 0, 32); hoop(6.15, 3.05, 0.1, 5);
  lathe([[46, -LIFT], [46, -LIFT + 0.7], [31, -LIFT + 0.75], [24, -0.25], [0.1, 0]], 4, 64); hoop(45.6, -LIFT + 0.75, 0.05, 5, 96);
  /* шар и шпиль */
  { const g = new THREE.SphereGeometry(11, small ? 56 : 80, small ? 36 : 52), p = g.attributes.position, b = pos.length / 3; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i); vert(v.clone().setY(v.y + BALL), v.divideScalar(11), 2); } for (const i of g.index.array) idx.push(i + b); g.dispose(); }
  tube([at(0.5, 0, BALL + 10.9).setX(0).setZ(0), new THREE.Vector3(0, BALL + 13, 0), new THREE.Vector3(0, 105 - LIFT, 0)], 0.42, 0.07, 6); hoop(0.9, BALL + 11, 0.16, 0, 16);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(kind, 4)); g.setIndex(idx);
  const mesh = new THREE.Mesh(g, shader('attribute vec4 aK; varying vec4 vK; varying vec3 w, l, vN; void main(){ vK = aK; l = position; vN = normal; vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
    `varying vec4 vK; varying vec3 w, l, vN;
    const vec3 WARM = vec3(1., .80, .52), GOLD = vec3(1., .60, .20);
    float line(float x, float t){ float f = fwidth(x); return (1. - smoothstep(t, t + f * 1.3, abs(fract(x - .5) - .5))) * clamp(t * 5. / f, 0., 1.); }
    // что отражается в золоте: небо, огни города у горизонта и подсвеченная корона снизу
    vec3 mirror(vec3 r){ float a = atan(r.x, r.z); vec3 c = skyCol(normalize(vec3(r.x, abs(r.y) + .02, r.z))) * 2.2;
      c += vec3(1., .62, .30) * exp(-abs(r.y + .06) * 11.) * (.35 + .65 * hash(vec2(floor(a * 26.), 3.)));
      return c + vec3(1., .72, .38) * smoothstep(.1, -.75, r.y) * (.45 + .55 * abs(sin(a * 8.))) * .75; }
    void main(){
      vec3 N = normalize(vN), V = normalize(uCam - w); if (vK.x != 2. && dot(N, V) < 0.) N = -N;
      float h = l.y, k = vK.x; vec3 R = normalize(vec3(l.x, 0., l.z) + 1e-4), c;
      // прожекторы на холме стоят чуть сбоку: грани складок светятся по-разному
      vec3 side = vec3(R.z, 0., -R.x), L1 = normalize(R * 11. + side * 14. - vec3(0., h * .55, 0.)), L2 = vec3(0., 79., 0.) - l; float d2 = length(L2); L2 /= d2;
      float up = (.07 + .93 * pow(max(dot(N, L1), 0.), 1.3)) / (1. + pow(max(h, 0.) / 40., 2.)), crown = (.4 + .6 * abs(dot(N, L2))) / (1. + pow(d2 / 12.5, 3.));
      vec3 light = WARM * up * 1.9 + vec3(1., .70, .36) * crown * 1.35 + vec3(.030, .036, .055) + uDawn * vec3(.34, .19, .13) * (.35 + .65 * max(dot(N, vec3(.93, .12, .35)), 0.));
      if (k < .5) c = vec3(.80, .79, .76) * light;
      else if (k < 1.5) {
        float a = atan(l.x, l.z), fl = line(h / 3.3, .05), v = line(a * 24. / 6.2831, .07), cell = hash(vec2(floor(a * 24. / 6.2831), floor(h / 3.3)));
        c = vec3(.012, .022, .045) + vec3(.9, .62, .34) * (fl * .10 + v * .04) + step(.72, cell) * vec3(1., .66, .34) * .16 + light * vec3(.05, .07, .11);
        c += (1. - smoothstep(2.6, 3.2, h)) * vec3(1., .74, .42) * (.75 - .5 * v); c += vec3(1., .6, .26) * .5 * smoothstep(66., 79., h);
      } else if (k < 2.5) {
        float a = atan(l.x, l.z) * 36. / 6.2831, y = l.y - ${BALL.toFixed(1)}, b = acos(clamp(y / 11., -1., 1.)) * 18. / 3.14159;
        vec2 id = vec2(floor(a), floor(b)); float seam = max(line(a, .025), line(b, .025)), band = smoothstep(-4.75, -4.65, y) * smoothstep(-.35, -.45, y);
        vec3 n = normalize(N + (vec3(hash(id), hash(id + 5.), hash(id + 9.)) - .5) * .085), r = reflect(-V, n); float fr = pow(1. - max(dot(n, V), 0.), 3.);
        vec3 gold = mix(vec3(.92, .60, .22), vec3(1., .84, .56), fr); float hn = hash(id * 1.31 + 2.); c = gold * (mirror(r) * (.75 + .5 * hn) + vec3(.050, .034, .016) * (.4 + 1.2 * hn));
        // два мягких блика, как от прожекторов площади: панели ловят их по одной
        c += gold * (pow(max(dot(r, normalize(vec3(-.75, .12, .65))), 0.), 14.) * 1.1 + pow(max(dot(r, normalize(vec3(.8, .3, .5))), 0.), 30.) * .7) * (.5 + .9 * hn);
        float under = smoothstep(4., -11., y); c += vec3(1., .50, .13) * under * under * .40 * (.7 + .6 * hash(id + 11.));
        // смотровой пояс: за тёмным стеклом тёплый зал
        float t = clamp((y + 4.7) / 4.3, 0., 1.), post = max(line(a, .035), 1. - smoothstep(.02, .05, min(t, 1. - t))), room = hash(vec2(floor(a), 1.)), man = smoothstep(.16, .08, abs(fract(a + .31) - .5) - .03 * step(t, .3)) * step(t, .42) * step(.62, room);
        vec3 deck = vec3(1., .60, .25) * (.10 + .52 * pow(t, 1.6) * (.6 + .5 * room) + .5 * exp(-pow((t - .86) / .05, 2.))) * (1. - man * .8); deck = mix(deck, vec3(.05, .032, .015), post) + mirror(reflect(-V, N)) * .12;
        c = mix(c * (1. - seam * .55), deck, band);
      } else if (k < 3.5) c = mix(vec3(.010, .013, .022), vec3(1., .64, .30) * .55, step(.45, vK.w) * (.35 + .65 * vK.w)) + light * .05;
      else if (k < 4.5) { float r = length(l.xz), t = smoothstep(24.5, 24., r) + smoothstep(31., 31.4, r); float a = atan(l.x, l.z) * 16. / 6.2831, spot = exp(-pow((fract(a) - .5) * r * .39 / 2.2, 2.)) * exp(-pow((r - 17.) / 3.2, 2.)); c = mix(vec3(.012, .026, .013), vec3(.030, .027, .026) * (1. - .5 * line(r / 2.6, .03)), step(24.2, r)) + WARM * (.05 * exp(-pow((r - 10.) / 6., 2.)) + .75 * spot * spot); }
      else c = vec3(1.5, .98, .50);
      vec3 e = uEmber - w; float ed = length(e); c += vec3(1., .44, .13) * (k > 1.5 && k < 2.5 ? .9 : .55) * max(dot(N, e / ed) * .7 + .3, 0.) * uEmberI / (1. + ed * ed / 420.);
      gl_FragColor = vec4(fogged(c, w), 1.); }//end`, { side: THREE.DoubleSide }));
  mesh.position.set(-1009, LIFT, -1474); mesh.updateMatrixWorld(true); mesh.matrixAutoUpdate = false;
  return mesh;
}
