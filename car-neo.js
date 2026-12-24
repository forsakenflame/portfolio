/* Модель машины из сайта neomotors (car3d.js), здесь — только сборка: рисует её город (city.js). Собирает portfolio-tools/cars.py */
import * as THREE from './vendor/three.module.min.js';
import { mergeVertices, mergeGeometries } from './vendor/BufferGeometryUtils.js';

const board = (w, h) => { if (typeof document === 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const gauss = (x, s) => Math.exp(-(x * x) / (s * s));
const outCubic = (t) => 1 - Math.pow(1 - t, 3);
const inOut = (t) => t * t * (3 - 2 * t);
// плавная кривая через точки [x, y]
const curve = (pts) => (x) => {
  const n = pts.length;
  if (x <= pts[0][0]) return pts[0][1];
  if (x >= pts[n - 1][0]) return pts[n - 1][1];
  let i = 0; while (x > pts[i + 1][0]) i++;
  const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = x1 - x0, t = (x - x0) / h;
  const sl = (a, b) => (b[1] - a[1]) / (b[0] - a[0]);
  const m0 = i ? (sl(pts[i - 1], pts[i]) + sl(pts[i], pts[i + 1])) / 2 : sl(pts[0], pts[1]);
  const m1 = i < n - 2 ? (sl(pts[i], pts[i + 1]) + sl(pts[i + 1], pts[i + 2])) / 2 : sl(pts[n - 2], pts[n - 1]);
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * m1;
};

/* ---------- кузов: скруглённый ящик, выгнутый по кривым ---------- */
function shell(L, H, W, R, seg, deform) {
  let g = new THREE.BoxGeometry(L, H, W, ...seg);
  const p = g.attributes.position, box = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / L * 2, t = p.getY(i) / H + 0.5, r = p.getZ(i) / W * 2;
    box.set([u, t, r], i * 3);
    p.setXYZ(i, ...deform(...round(u, t, r, L, H, W, R)));
  }
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g.setAttribute('box', new THREE.BufferAttribute(box, 3));
  g = mergeVertices(g, 1e-5); g.computeVertexNormals();
  return g;
}
const _v = new THREE.Vector3(), _q = new THREE.Vector3();
function round(u, t, r, L, H, W, R) {
  _v.set(u * L / 2, (t - 0.5) * H, r * W / 2);
  _q.set(clamp(_v.x, R - L / 2, L / 2 - R), clamp(_v.y, R - H / 2, H / 2 - R), clamp(_v.z, R - W / 2, W / 2 - R));
  _v.sub(_q); if (_v.lengthSq() > 1e-12) _v.setLength(R); _v.add(_q);
  return [_v.x / L * 2, _v.y / H + 0.5, _v.z / W * 2];
}

/* ---------- кузова ---------- */
const C = (...n) => { const a = []; for (let i = 0; i < n.length; i += 2) a.push([n[i], n[i + 1]]); return a; };
// lo/hi — нижний и верхний край выреза: [метры от середины вдоль бампера, высота]
const LOW = C(0, 0.935, 0.12, 0.985, 0.3, 0.965, 0.62, 0.968, 1, 1), UP = C(0, 1, 0.35, 0.968, 0.7, 0.95, 1, 0.915);
const SPECS = {};
// сдвинуть рисунок носа или кормы по высоте: одна «семья» на разных кузовах
const lift = (F, k, d) => { const p = (a) => a.map(([s, y]) => [s, y < 0.11 ? y : y * k + d]); return { ...F, plate: F.plate * k + d, black: F.black.map(p), holes: F.holes.map((h) => ({ ...h, lo: p(h.lo), hi: p(h.hi) })), lights: F.lights.map((l) => ({ ...l, p: p(l.p) })), trims: (F.trims || []).map((l) => ({ ...l, p: p(l.p) })), seams: F.seams.map(p), dots: p(F.dots) }; };
// гран-туризмо: длинный низкий капот, крыша каплей, свет тонкой линией с «клыками» вниз
SPECS.gt = {
  HL: 2.48, HW: 0.98, fend: 0.026, WF: -1.53, WR: 1.5, WY: 0.372, ARCH: 0.396, clad: 0, sill: 0.075, flare: 0.04, hips: 0.036, hood: 0.014, hoodW: 0.7, sweepF: 0.36, sweepP: 2.6, sweepR: 0.27, grip: 0.045, sillTrim: 0, endBlack: 0.36, gloss: 1, deck: 0, tint: 0.3, breather: 1,
  sculpt: [[0.35, 0.19, -0.036], [0.76, 0.08, 0.008]], blade: [0.385, 0.345, 0.062, 0.03], bladeTrim: 1,
  bot: C(-2.48, 0.2, -1.95, 0.195, -1, 0.165, 1, 0.165, 1.95, 0.25, 2.48, 0.31), top: C(-2.48, 0.7, -2.28, 0.775, -1.85, 0.875, -1.25, 0.94, 0, 0.955, 1.2, 1.0, 2, 1.03, 2.48, 0.995),
  crease: C(-2.48, 0.6, -1.7, 0.71, 0, 0.75, 1.2, 0.815, 2, 0.875, 2.48, 0.875), half: C(-2.48, 0.85, -2.1, 0.935, -1.5, 0.96, 0, 0.94, 1.5, 0.98, 2.05, 0.945, 2.48, 0.85),
  nose: C(0, 0.1, 0.2, 0.03, 0.4, 0.015, 0.62, 0.02, 0.8, 0, 0.9, 0.03, 1, 0.13), tail: C(0, 0.17, 0.25, 0.07, 0.5, 0.05, 0.74, 0.03, 0.93, 0, 1, 0.03), low: LOW, up: UP,
  roof: C(-1.28, 1.2, -0.5, 1.385, 0.05, 1.435, 0.6, 1.425, 1.3, 1.33, 2.35, 1.07), cab: { x0b: -1.42, x0t: -0.4, x1b: 2.36, x1t: 1.42, zb: 0.86, zt: 0.6, pr: 1.12, tp: 0.15 },
  win: { a: 0.03, d: 0.24, kick: 0.1, eave: 0.085, belt: 0.045, trim: 'gloss' }, doors: [-0.92, 0.3, 1.32], mirror: [-0.79, 1.05, 0.955], mirrorMat: 'gloss', lidar: -0.33, wing: [2.29, 1.02, 0.6, 0.075], wingMat: 'gloss', pano: 0.98, seat: [-0.02, 0.74, 0.83, 0.9], bowAt: [0.25, 0.95], rw: [0.1, 0.95], fins: [0.14, 0.34, 0.54],
  wheel: { n: 10, rim: 0.306, face: [C(0.2, -0.01, 0.5, -0.034, 1, -0.082, 1, -0.03, 0.5, -0.006, 0.2, 0.01)], back: [C(0.18, -0.014, 0.5, -0.036, 1, -0.086, 1, 0.022, 0.5, 0.006, 0.18, 0.014)] },
  F: { plate: 0.44,
    black: [C(0, 0.1, 1.44, 0.1, 1.44, 0.245, 1.0, 0.245, 0.74, 0.235, 0, 0.235), C(0, 0.632, 0.63, 0.637, 0.65, 0.68, 0, 0.673)],
    holes: [
      { type: 'lamp', lo: C(0.62, 0.605, 0.85, 0.615, 1.04, 0.645), hi: C(0.62, 0.652, 0.85, 0.668, 1.08, 0.692), eyes: [[0.1, 0.45, 0.0145], [0.27, 0.45, 0.0165], [0.45, 0.45, 0.0165], [0.63, 0.45, 0.0145]], depth: 0.045 },
      { type: 'grille', lo: C(0, 0.25, 0.66, 0.257), hi: C(0, 0.352, 0.5, 0.352, 0.72, 0.325), gems: [18, 4, 0.009], depth: 0.06, edge: 'gloss', edgeR: 0.005 },
      { type: 'vent', lo: C(0.83, 0.285, 0.99, 0.305), hi: C(0.88, 0.535, 1.0, 0.55), bars: 5, depth: 0.055, edge: 'gloss', edgeR: 0.004 }],
    lights: [{ p: C(0, 0.655, 0.4, 0.659, 0.8, 0.673, 1.1, 0.705), r: 0.0085 }, { p: C(0.845, 0.3, 0.892, 0.528), r: 0.0055 }],
    trims: [{ p: C(0, 0.226, 0.5, 0.226, 0.95, 0.252), m: 'copper', r: 0.006, off: 0.014 }], seams: [C(0, 0.697, 0.5, 0.705, 0.85, 0.742), C(0, 0.56, 0.5, 0.565, 0.6, 0.6)], dots: C(0.34, 0.515, 0.72, 0.46) },
  B: { plate: 0.59,
    black: [C(0, 0.1, 1.44, 0.1, 1.44, 0.36, 0.95, 0.4, 0.62, 0.45, 0, 0.45)],
    holes: [{ type: 'tail', lo: C(0, 0.83, 0.6, 0.83, 0.9, 0.815, 1.28, 0.83), hi: C(0, 0.866, 0.6, 0.87, 0.9, 0.884, 1.3, 0.87), leds: [90, 0.2, 0.62], depth: 0.028 }],
    lights: [{ p: C(0.8, 0.42, 1.05, 0.415), r: 0.005 }, { p: C(0, 0.873, 0.6, 0.877, 0.9, 0.891, 1.3, 0.876), r: 0.005 }], trims: [{ p: C(0, 0.325, 0.5, 0.325, 0.85, 0.355), m: 'copper', r: 0.006 }], seams: [C(0, 0.49, 0.6, 0.5, 0.68, 0.57, 0.67, 0.82), C(0, 0.7, 0.3, 0.7, 0.33, 0.49)], dots: C(0.4, 0.475, 0.74, 0.47) },
};
// лицо кроссоверов: световая линия во всю ширину, под ней вертикальные фары
const SPLIT = { plate: 0.5,
  black: [C(0, 0.1, 1.44, 0.1, 1.44, 0.41, 1.0, 0.4, 0.78, 0.37, 0, 0.37), C(0, 0.808, 0.5, 0.811, 0.88, 0.828, 1.2, 0.864, 1.23, 0.905, 0.88, 0.871, 0.5, 0.854, 0, 0.851)],
  holes: [
    { type: 'lamp', lo: C(0.8, 0.53, 0.98, 0.555), hi: C(0.86, 0.735, 1.03, 0.758), eyes: [[0.46, 0.8, 0.024], [0.46, 0.5, 0.024], [0.46, 0.2, 0.024]], depth: 0.055, n: 10, edge: 'gloss', edgeR: 0.006 },
    { type: 'grille', lo: C(0, 0.38, 0.68, 0.392), hi: C(0, 0.545, 0.5, 0.548, 0.68, 0.5), gems: [16, 6, 0.011], depth: 0.055, edge: 'gloss', edgeR: 0.005 }],
  lights: [{ p: C(0, 0.83, 0.5, 0.833, 0.88, 0.85, 1.2, 0.885), r: 0.009 }, { p: C(0.785, 0.535, 0.845, 0.742), r: 0.007 }],
  trims: [{ p: C(0, 0.352, 0.5, 0.352, 0.76, 0.382), m: 'copper', r: 0.007, off: 0.01 }], seams: [C(0, 0.892, 0.6, 0.896, 0.95, 0.925), C(0, 0.6, 0.5, 0.602, 0.7, 0.64)], dots: C(0.36, 0.64, 0.72, 0.66) };
const BAR = { plate: 0.74,
  black: [C(0, 0.1, 1.44, 0.1, 1.44, 0.5, 0.95, 0.54, 0.7, 0.58, 0, 0.58)],
  holes: [{ type: 'tail', lo: C(0, 0.955, 0.6, 0.955, 0.9, 0.935, 1.25, 0.95), hi: C(0, 0.995, 0.6, 1.0, 0.9, 1.015, 1.27, 1.005), leds: [70, 0.2, 0.62], depth: 0.03 }],
  lights: [{ p: C(0, 1.003, 0.6, 1.008, 0.9, 1.023, 1.27, 1.012), r: 0.0055 }, { p: C(0.88, 0.565, 1.1, 0.575), r: 0.005 }], trims: [{ p: C(0, 0.45, 0.4, 0.45, 0.6, 0.49), m: 'copper', r: 0.007 }], seams: [C(0, 0.62, 0.62, 0.63, 0.7, 0.7, 0.69, 0.945), C(0, 0.86, 0.3, 0.86, 0.33, 0.63)], dots: C(0.35, 0.55, 0.72, 0.56) };
// кроссовер-купе
SPECS.suv = { ...SPECS.gt, HL: 2.37, HW: 0.98, fend: 0.026, WF: -1.44, WR: 1.42, WY: 0.402, ARCH: 0.436, clad: 0.042, sill: 0.12, hood: 0.02, sweepF: 0.32, sweepP: 2.8, sweepR: 0.22, endBlack: 0.46, breather: 0,
  sculpt: [[0.34, 0.19, -0.04], [0.73, 0.085, 0.009]], blade: [0.49, 0.5, 0.024, 0.04],
  bot: C(-2.37, 0.31, -1.9, 0.3, -1, 0.235, 1, 0.235, 1.9, 0.34, 2.37, 0.41), top: C(-2.37, 0.89, -2.18, 0.955, -1.6, 1.05, -1.1, 1.085, 0, 1.09, 1.2, 1.13, 2, 1.165, 2.37, 1.14),
  crease: C(-2.37, 0.77, -1.6, 0.855, 0, 0.875, 1.2, 0.93, 2, 0.985, 2.37, 0.985), half: C(-2.37, 0.87, -2.05, 0.94, -1.44, 0.965, 0, 0.94, 1.42, 0.975, 1.95, 0.945, 2.37, 0.865),
  nose: C(0, 0.12, 0.2, 0.035, 0.4, 0.01, 0.72, 0, 0.88, 0.02, 1, 0.1), tail: C(0, 0.17, 0.25, 0.05, 0.5, 0.01, 0.74, 0.02, 0.92, 0, 1, 0.05),
  roof: C(-1.25, 1.44, -0.45, 1.67, 0.1, 1.725, 0.8, 1.715, 1.5, 1.645, 2.25, 1.51), cab: { x0b: -1.3, x0t: -0.45, x1b: 2.26, x1t: 1.86, zb: 0.885, zt: 0.665, pr: 1.4 },
  win: { a: 0.05, d: 0.22, kick: 0.12, eave: 0.105, belt: 0.05, trim: 'gloss' }, doors: [-0.86, 0.29, 1.31], mirror: [-0.72, 1.2, 0.96], lidar: -0.33, wing: [1.88, 1.59, 0.58, 0.15], pano: 0.8, seat: [-0.03, 0.95, 0.97, 0.95], rw: [0.16, 0.93], fins: [0.18, 0.4],
  wheel: { n: 5, rim: 0.302, face: [C(0.16, -0.03, 0.55, -0.042, 1, -0.15, 1, -0.1, 0.55, -0.008, 0.55, 0.008, 1, 0.1, 1, 0.15, 0.55, 0.042, 0.16, 0.03)], web: C(0.22, -0.01, 1, -0.03, 1, 0.03, 0.22, 0.01) }, F: SPLIT, B: BAR };
// хэтчбек
SPECS.hatch = { ...SPECS.gt, HL: 2.13, HW: 0.94, WF: -1.3, WR: 1.32, WY: 0.362, ARCH: 0.388, sweepF: 0.34, sweepR: 0.2, fend: 0.026, hips: 0.03, breather: 0, blade: [0.39, 0.36, 0.055, 0.03],
  bot: C(-2.13, 0.25, -1.75, 0.235, -0.9, 0.185, 1, 0.185, 1.75, 0.27, 2.13, 0.35), top: C(-2.13, 0.79, -1.95, 0.86, -1.5, 0.945, -1.05, 0.99, 0, 1.005, 1.1, 1.04, 1.8, 1.075, 2.13, 1.06),
  crease: C(-2.13, 0.67, -1.45, 0.77, 0, 0.8, 1.1, 0.86, 1.8, 0.92, 2.13, 0.92), half: C(-2.13, 0.79, -1.8, 0.885, -1.3, 0.92, 0, 0.9, 1.32, 0.935, 1.75, 0.91, 2.13, 0.83),
  tail: C(0, 0.14, 0.25, 0.05, 0.5, 0.01, 0.74, 0.01, 0.93, 0, 1, 0.03),
  roof: C(-1.1, 1.32, -0.4, 1.485, 0.15, 1.535, 0.8, 1.525, 1.4, 1.465, 2.05, 1.37), cab: { x0b: -1.2, x0t: -0.34, x1b: 2.02, x1t: 1.62, zb: 0.84, zt: 0.625 },
  win: { a: 0.05, d: 0.27, kick: 0.12, eave: 0.095, belt: 0.045, trim: 'gloss' }, doors: [-0.78, 0.26, 1.16], mirror: [-0.62, 1.11, 0.925], lidar: 0, fin: 1.25, wing: [1.64, 1.415, 0.55, 0.14], pano: 0.75, seat: [0.0, 0.82, 0.88, 0.86], rw: [0.16, 0.92], fins: [0.2, 0.42],
  wheel: { n: 5, rim: 0.3, face: [C(0.16, -0.036, 0.6, -0.052, 1, -0.13, 1, -0.02, 0.62, -0.002, 0.16, 0.026)], back: [C(0.16, -0.04, 1, -0.135, 1, 0.07, 0.16, 0.036)] }, F: lift(SPECS.gt.F, 1, 0.075), B: lift(BAR, 1, -0.085) };
// минивэн
SPECS.van = { ...SPECS.suv, HL: 2.5, HW: 0.975, fend: 0.012, WF: -1.6, WR: 1.52, WY: 0.385, ARCH: 0.414, clad: 0.0, sill: 0.09, flare: 0.026, hips: 0.012, sweepF: 0.36, sweepR: 0.13, fins: null, blade: [0.4, 0.4, 0.05, 0.05], rails: 0,
  bot: C(-2.5, 0.28, -2.05, 0.26, -1, 0.205, 1, 0.205, 2, 0.3, 2.5, 0.38), top: C(-2.5, 0.89, -2.3, 0.96, -1.95, 1.045, -1.5, 1.085, 0, 1.095, 1.2, 1.105, 2.1, 1.115, 2.5, 1.1),
  crease: C(-2.5, 0.77, -1.9, 0.85, 0, 0.88, 1.2, 0.89, 2.1, 0.91, 2.5, 0.91), half: C(-2.5, 0.85, -2.15, 0.93, -1.6, 0.96, 0, 0.95, 1.5, 0.965, 2.1, 0.95, 2.5, 0.89),
  tail: C(0, 0.12, 0.25, 0.04, 0.5, 0, 0.8, 0, 1, 0.03),
  roof: C(-1.75, 1.47, -0.95, 1.81, -0.3, 1.905, 0.5, 1.935, 1.6, 1.92, 2.4, 1.87), cab: { x0b: -1.85, x0t: -0.75, x1b: 2.44, x1t: 2.28, zb: 0.895, zt: 0.755, tp: 0.05, bow: 0.07 },
  win: { a: 0.06, d: 0.13, kick: 0.02, eave: 0.15, belt: 0.05, trim: 'chrome' }, doors: [-1.02, 0.12, 1.3], mirror: [-1.12, 1.23, 0.98], lidar: -0.62, fin: 1.9, wing: [2.26, 1.85, 0.62, 0.1], pano: 1.1, seat: [-0.42, 1.0, 1.0, 1.15], rw: [0.3, 0.9], bowAt: null,
  wheel: { n: 12, rim: 0.3, face: [C(0.2, -0.012, 1, -0.034, 1, 0.016, 0.2, 0.012)], back: [C(0.2, -0.016, 1, -0.04, 1, 0.026, 0.2, 0.016)] }, F: SPLIT, B: lift(BAR, 1, -0.05) };

const TC = 0.7;                                    // ряд сетки, по которому идёт острая линия борта
function shape(S) {
  const c = {}; for (const k of ['bot', 'top', 'crease', 'half', 'nose', 'tail', 'roof', 'low', 'up']) c[k] = curve(S[k]);
  const { HL, HW, WF, WR, WY } = S, H = 0.8, R = S.R || 0.1, A = S.ARCH;
  const yAt = (x, t) => t < TC ? mix(c.bot(x), c.crease(x), t / TC) : mix(c.crease(x), c.top(x), (t - TC) / (1 - TC));
  const tAt = (x, y) => { const k = c.crease(x); return y < k ? TC * (y - c.bot(x)) / (k - c.bot(x)) : TC + (1 - TC) * (y - k) / (c.top(x) - k); };
  const prof = (t) => t < TC ? c.low(t / TC) : c.up((t - TC) / (1 - TC));
  const doors = (x) => smooth(WF + A - 0.05, WF + A + 0.4, x) * smooth(WR - A + 0.05, WR - A - 0.4, x);
  const relief = (x, t) => { let z = 0; for (const [t0, w, d] of S.sculpt || []) z += d * gauss(t - t0, w) * doors(x); return z + (S.hips || 0) * gauss(x - WR, 0.55) * gauss(t - 0.84, 0.2); };
  const flare = (x, y, t) => relief(x, t) + S.flare * Math.max(gauss(Math.hypot(x - WF, y - WY) - A - 0.03, 0.13), gauss(Math.hypot(x - WR, y - WY) - A - 0.03, 0.15)) * smooth(1, 0.72, t);
  const deform = (u, t, r) => {
    let x = u * HL; const a = Math.abs(r);
    const wf = smooth(-0.5, -1, u), wr = smooth(0.6, 1, u);
    let y = yAt(x, t);
    const over = smooth(0.9, 1, t);
    y -= over * 0.05 * r * r * r * r;
    y += over * (S.fend || 0) * smooth(0.55, 0.92, a) * (gauss(x - WF, 0.36) + 0.8 * gauss(x - WR, 0.4));   // «мышцы» над колёсами
    const hood = over * smooth(-0.3, -0.55, u);
    y += hood * S.hood * (smooth(0.86, 0.72, a) - smooth(0.62, 0.45, a) * 0.55);     // рёбра капота
    const z = r * (c.half(x) * prof(t) + flare(x, y, t));
    x += wf * (S.sweepF * Math.pow(a, S.sweepP || 2.5) + c.nose(t)) - wr * (S.sweepR * Math.pow(a, 2.7) + c.tail(t));
    return [x, y, z];
  };
  const at = (u, t, r) => deform(...round(u, t, r, 2 * HL, H, 2 * HW, R));
  // точка на передней (e = −1) или задней (e = 1) части: s — метры от середины вдоль поверхности, y — высота
  const raw = (e, s, y) => {
    const a = Math.abs(s), u = e * (1 - Math.max(0, a - HW) / HL), r = clamp(s / HW, -1, 1);
    const t = clamp(tAt(u * HL, y), 0.02, 0.995); return at(u, t, r);
  };
  const skin = (e, s, y, off = 0) => {
    const p = new THREE.Vector3(...raw(e, s, y)), d = 0.006;
    const a = new THREE.Vector3(...raw(e, s + d, y)).sub(new THREE.Vector3(...raw(e, s - d, y))), b = new THREE.Vector3(...raw(e, s, y + d)).sub(new THREE.Vector3(...raw(e, s, y - d)));
    const n = a.cross(b).normalize(); if (n.x * e + n.z * Math.sign(s) * 0.6 + (y > c.crease(e * HL) ? n.y * 0.8 : 0) < 0) n.negate();
    return { p: p.addScaledVector(n, off), n };
  };
  const sideZ = (px, y) => { // учитываем, что к носу и корме борт загибается внутрь
    let x = px, t = 0;
    for (let i = 0; i < 12; i++) { t = clamp(tAt(x, y), 0, 1); const u = x / HL; x = mix(x, px - smooth(-0.5, -1, u) * (S.sweepF + c.nose(t)) + smooth(0.6, 1, u) * (S.sweepR + c.tail(t)), 0.6); }
    return c.half(x) * prof(t) + flare(x, y, t);
  };
  // кабина
  const K = S.cab, x0 = (t) => mix(K.x0b, K.x0t, Math.pow(t, K.pf || 1.13)), x1 = (t) => mix(K.x1b, K.x1t, Math.pow(t, K.pr || 1.6)), hz = (t) => mix(K.zb, K.zt, Math.pow(t, 1.4));
  const base = (x) => c.top(x) - 0.09;
  const cabin = (u, t, r) => {
    const a = Math.abs(r); let x = mix(x0(t), x1(t), (u + 1) / 2);
    const wf = smooth(-0.35, -1, u), wr = smooth(0.45, 1, u);
    const y = mix(base(x), c.roof(x) - 0.05 * r * r, t);
    const z = r * hz(t) * (1 - (K.tp || 0.13) * wr) * (1 - 0.03 * wf);
    x += wf * 0.24 * a * a - wr * (K.bow ?? 0.2) * a * a;
    return [x, y, z];
  };
  const cabT = (x, y) => clamp((y - base(x)) / (c.roof(x) - 0.05 - base(x)));
  const cabinZ = (px, y) => {
    let x = px, t = 0, wf = 0, wr = 0;
    for (let i = 0; i < 6; i++) { t = cabT(x, y); const u = 2 * (x - x0(t)) / (x1(t) - x0(t)) - 1; wf = smooth(-0.35, -1, u); wr = smooth(0.45, 1, u); x = px - wf * 0.24 + wr * (K.bow ?? 0.2); }
    return hz(t) * (1 - (K.tp || 0.13) * wr) * (1 - 0.03 * wf);
  };
  const screenX = (y, z) => x0(cabT(K.x0b + 0.2, y)) + 0.24 * (z / 0.86) ** 2;
  // контур боковых стёкол: пояс, задняя стойка, крыша, передняя стойка — и скругление углов
  const W = S.win, belt = (x) => c.top(x) + (W.belt || 0.05), eave = (x) => c.roof(x) - (W.eave || 0.115);
  let ring = [];
  { const N = 14, fr = (y) => x0(cabT(-0.6, y)) + 0.24 + W.a, re = (y) => x1(cabT(1.4, y)) - (K.bow ?? 0.2) - W.d - (W.kick || 0) * smooth(1, 0, cabT(1.4, y));
    const xa = (() => { let x = K.x0b; for (let i = 0; i < 9; i++) x = fr(belt(x)); return x; })(), xb = (() => { let x = K.x1b; for (let i = 0; i < 9; i++) x = re(belt(x)); return x; })();
    const xc = (() => { let x = K.x1t; for (let i = 0; i < 12; i++) x = mix(x, re(eave(x)), 0.6); return x; })(), xd = (() => { let x = K.x0t; for (let i = 0; i < 12; i++) x = mix(x, fr(eave(x)), 0.6); return x; })();
    for (let i = 0; i <= N; i++) { const x = mix(xa, xb, i / N); ring.push([x, belt(x)]); }
    for (let i = 1; i < 6; i++) { const y = mix(belt(xb), eave(xc), i / 6); ring.push([mix(xb, xc, i / 6) + 0.03 * Math.sin(Math.PI * i / 6), y]); }
    for (let i = 0; i <= N; i++) { const x = mix(xc, xd, i / N); ring.push([x, eave(x)]); }
    for (let i = 1; i < 8; i++) { const y = mix(eave(xd), belt(xa), i / 8); ring.push([fr(y), y]); }
    for (let k = 0; k < 2; k++) { const n = []; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; n.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]); }); ring = n; } }
  return { ...c, S, HL, HW, H, R, deform, skin, sideZ, cabin, cabinZ, screenX, ring, base, yAt, x0, x1 };
}
let SMALL = false; // на телефоне машина мельче — и сетка легче
export const light = (x) => { SMALL = x; };
const bodyGeo = (G) => shell(2 * G.HL, G.H, 2 * G.HW, G.R, SMALL ? [120, 36, 38] : [210, 60, 60], G.deform);
const cabinGeo = (G) => shell(3.4, 0.64, 1.72, 0.085, SMALL ? [76, 21, 32] : [100, 28, 42], G.cabin);

/* ---------- «раскраска» кузова: красный — чёрный пластик, зелёный — вырез под фары и решётки, синий — швы; красный + синий — серебристая отделка ---------- */
function canvasMap(w, h, x0, x1, y0, y1, draw) {
  const c = board(w, h);
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter';
  g.setTransform(w / (x1 - x0), 0, 0, -h / (y1 - y0), -x0 * w / (x1 - x0), y1 * h / (y1 - y0));
  g.lineCap = g.lineJoin = 'round';
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace;
  return t;
}
const BLACK = '#f00', HOLE = '#0f0', SEAM = '#00f', TRIM = '#00f', LIP = '#003';
const poly = (g, pts, fill) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fillStyle = fill; g.fill(); };
const line = (g, pts, w = 0.008, c = SEAM) => { g.beginPath(); if (typeof pts === 'function') pts(g); else spline(pts, 40).forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
// ломаная [[s, y]…] → гладкая функция 0…1
const along = (pts) => { if (pts.length === 2) return (k) => [mix(pts[0][0], pts[1][0], k), mix(pts[0][1], pts[1][1], k)]; const c = new THREE.CatmullRomCurve3(pts.map(([a, b]) => new THREE.Vector3(a, b, 0)), false, 'centripetal'); return (k) => { const p = c.getPoint(clamp(k)); return [p.x, p.y]; }; };
const spline = (pts, n) => { const f = along(pts); return Array.from({ length: n + 1 }, (_, i) => f(i / n)); };

// где проходит шов двери на высоте y (rear — задний, он огибает арку) — ручка ставится перед ним и никогда его не пересекает
const bez = (a, b, c, d, t) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;
function seamX(S, y, rear) {
  const [, d2, d3] = S.doors, e = S.WR - S.ARCH;
  const P = rear ? [[d3, 1.25], [d3, 1.02], [S.WR - S.ARCH * 0.86, 0.95], [e - S.clad - 0.05, 0.72]] : [[d2 + 0.03, 1.25], [d2 + 0.03, 1], [d2 + 0.01, 0.65], [d2 - 0.01, 0.25]];
  let a = 0, b = 1; for (let i = 0; i < 24; i++) { const t = (a + b) / 2; if (bez(P[0][1], P[1][1], P[2][1], P[3][1], t) > y) a = t; else b = t; }
  return bez(P[0][0], P[1][0], P[2][0], P[3][0], a);
}
const GRIP = 0.105;                                           // половина длины ручки
const grips = (S, G) => [false, true].map((rear) => { let x = S.doors[rear ? 2 : 1] - 0.2, y; for (let i = 0; i < 4; i++) { y = G.crease(x) + S.grip; x = Math.min(seamX(S, y - 0.035, rear), seamX(S, y + 0.03, rear)) - 0.05 - GRIP; } return [x, y]; });
const sideMap = (S, G) => canvasMap(2048, 512, -2.6, 2.6, 0, 1.3, (g) => {
  const { WF, WR, WY } = S, A = S.ARCH, k = S.clad;         // k — ширина чёрной накладки арки
  g.fillStyle = BLACK; g.beginPath();
  for (const x of [WF, WR]) { g.moveTo(x + A + k, WY); g.arc(x, WY, A + k, 0, 7); g.closePath(); }
  const sill = (x) => G.bot(x) + S.sill;
  g.moveTo(-2.6, 0); for (let x = -2.6; x <= 2.6; x += 0.05) g.lineTo(x, sill(x)); g.lineTo(2.6, 0); g.closePath(); g.fill('nonzero');
  const [d1, d2, d3] = S.doors, lo = (x) => sill(x) + 0.004;
  line(g, (c) => { c.moveTo(d1 + 0.02, 1.25); c.bezierCurveTo(d1, 1, d1 - 0.03, 0.75, d1 + 0.02, lo(d1)); });
  line(g, (c) => { c.moveTo(d2 + 0.03, 1.25); c.bezierCurveTo(d2 + 0.03, 1, d2 + 0.01, 0.65, d2 - 0.01, lo(d2)); });
  line(g, (c) => { c.moveTo(d3, 1.25); c.bezierCurveTo(d3, 1.02, WR - A * 0.86, 0.95, WR - A - k - 0.05, 0.72); c.bezierCurveTo(WR - A - k - 0.09, 0.62, WR - A - k - 0.1, 0.5, WR - A - k - 0.1, lo(0.8)); });
  if (S.blade) { const [y0, y1, h0, h1] = S.blade, a = WF + A + 0.03, b = WR - A - 0.03, up = (x) => mix(y0, y1, (x - a) / (b - a)), pt = []; for (let i = 0; i <= 20; i++) { const x = mix(a, b, i / 20); pt.push([x, up(x)]); } for (let i = 20; i >= 0; i--) { const x = mix(a, b, i / 20); pt.push([x, up(x) - mix(h0, h1, i / 20)]); } poly(g, pt, BLACK); if (S.bladeTrim) line(g, [[a, y0], [b, y1]], 0.011, TRIM); }
  if (S.sillTrim) line(g, [[d1 + 0.05, sill(d1) - 0.06], [WR - A - k - 0.1, sill(0.8) - 0.06]], 0.013, TRIM);
  if (k > 0.03) for (const x of [WF, WR]) line(g, (c) => { c.arc(x, WY, A + k * 0.4, 0, 7); }, 0.008, LIP);
  line(g, (c) => { c.roundRect(S.flap || WR + 0.36, G.crease(1.9) + 0.03, 0.15, 0.12, 0.03); }, 0.006);
  line(g, [[-2.3, G.crease(-2.1) + 0.02], [WF - A * 0.72, WY + A * 0.72]], 0.006);                 // стык бампера и крыла
  line(g, [[WR + A * 0.74, WY + A * 0.7], [2.3, G.crease(2.2) - 0.08]], 0.006);
});
const endMap = (F) => canvasMap(1536, 1280, 0, 1.44, 0.1, 1.3, (g) => {
  for (const p of F.black || []) poly(g, p, BLACK);
  for (const h of F.holes) poly(g, [...spline(h.lo, 30), ...spline(h.hi, 30).reverse()], HOLE);
  for (const p of F.seams || []) line(g, p, 0.007);
  for (const [s, y] of F.dots || []) line(g, (c) => { c.arc(s, y, 0.011, 0, 7); }, 0.004);
});
const glassMap = (S, G) => canvasMap(2048, 512, -1.6, 2.4, 0.9, 1.95, (g) => {
  poly(g, G.ring, BLACK);
  const [, d2, d3] = S.doors;
  line(g, (c) => { c.moveTo(d2 + 0.04, 0.85); c.lineTo(d2 - 0.03, 1.95); }, 0.08);
  line(g, (c) => { c.moveTo(d3 + 0.02, 0.85); c.lineTo(d3 - 0.1, 1.95); }, 0.045);
});

/* ---------- материал краски с раскраской в шейдере ---------- */
function paint(uni, kind, maps, S) {
  // body — кузов, cabin — крыша и стёкла снаружи, inner — они же изнутри (видно сквозь стекло)
  const m = new THREE.MeshPhysicalMaterial({ transparent: kind !== 'body', alphaToCoverage: kind === 'body', premultipliedAlpha: kind === 'body', color: 0xffffff, roughness: 0.4, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.025, side: kind === 'body' ? THREE.DoubleSide : kind === 'inner' ? THREE.BackSide : THREE.FrontSide });
  m.customProgramCacheKey = () => 'c3n-' + S.id + kind;
  const f = (x) => x.toFixed(4), w = `vec2(${f(S.WF)}, ${f(S.WY)})`, w2 = `vec2(${f(S.WR)}, ${f(S.WY)})`, K = S.cab;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni, maps);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 box; varying vec3 vP, vB, vN0;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vB = box; vN0 = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vP, vB, vN0;
        uniform vec3 uPaint, uRoof; uniform float uMatte, uMetal; float hash(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        vec3 candy(vec3 c, vec3 v, vec3 n){ float f = 1. - abs(dot(normalize(v), normalize(n))); float sat = max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b); return mix(c, c * mix(vec3(1.22), vec3(.8, .6, .8), smoothstep(.05, .85, f)), (1. - uMatte) * smoothstep(.02, .3, sat)); }
        uniform sampler2D tA, tF, tR;
        float edge(float d){ return clamp(d / (fwidth(d) + 1e-6) + .5, 0., 1.); }
        float band(float d){ float w = fwidth(d) + 1e-5; return 1. - smoothstep(-w, w, d); }`)
      .replace('#include <color_fragment>', kind === 'body' ? `
        vec3 n0 = normalize(vN0); float az = abs(vP.z);
        float cut = 1.;
        if (az > .52) cut = edge(min(distance(vP.xy, ${w}), distance(vP.xy, ${w2})) - ${f(S.ARCH)});
        // под кабиной кузов открыт: сквозь стёкла виден салон
        if (n0.y > .5 && az < ${f(K.zb - 0.085)} && vP.x > ${f(K.x0b + 0.17)} + .3 * az * az && vP.x < ${f(K.x1b - 0.22)} - .25 * az * az) discard;
        vec3 k = texture2D(tA, vec2((vP.x + 2.6) / 5.2, vP.y / 1.3)).rgb;
        k.b *= smoothstep(.35, .6, abs(n0.z));
        float sA = abs(vB.z) * ${f(S.HW)}, sF = sA + (1. + vB.x) * ${f(S.HL)}, sR = sA + (1. - vB.x) * ${f(S.HL)};
        vec3 kf = texture2D(tF, vec2(sF / 1.44, (vP.y - .1) / 1.2)).rgb;
        vec3 kr = texture2D(tR, vec2(sR / 1.44, (vP.y - .1) / 1.2)).rgb;
        kf *= 1. - smoothstep(.62, .85, n0.y);
        kr *= 1. - smoothstep(.62, .85, n0.y);
        float inF = step(vP.x, ${f(S.WF - S.ARCH - S.clad - 0.02)}) * step(sF, 1.43), inR = step(${f(S.WR + S.ARCH + S.clad + 0.02)}, vP.x) * step(sR, 1.43);
        vec3 kEnd = kf * inF + kr * inR;
        k = vec3(max(k.r * (1. - max(inF, inR) * step(${f(S.endBlack || 0.5)}, vP.y)), kEnd.r), 0., max(k.b * (1. - .0 * inF), kEnd.b));
        cut = min(cut, 1. - smoothstep(.35, .65, kEnd.g));
        float up = smoothstep(.6, .8, n0.y);
        float hood = band(abs(az - (${f(S.hoodW)} + .05 * smoothstep(-2.1, -1.2, vP.x))) - .004) * step(vP.x, ${f(K.x0b + 0.2)}) * step(${f(-S.HL + 0.24)}, vP.x) * up;
        ${S.deck ? `hood = max(hood, band(abs(az - .66) - .004) * step(${f(K.x1b - 0.05)}, vP.x) * up);` : ''}
        k.b = max(k.b, hood);
        k.r = max(k.r, smoothstep(-.35, -.6, n0.y) * step(vP.y, .6));
        if (!gl_FrontFacing) k = vec3(1., 0., 0.);
        if (cut < .02) discard;
        diffuseColor.a = cut;
        float dark = k.r, seam = k.b * (1. - k.r), trim = k.b * k.r;
        // светлая нижняя кромка шва: панели выглядят отдельными деталями
        float lip = max(inF, inR) > 0. ? 0. : texture2D(tA, vec2((vP.x - .007 + 2.6) / 5.2, (vP.y + .007) / 1.3)).b * smoothstep(.35, .6, abs(n0.z)) * (1. - k.r) * (1. - seam);
        diffuseColor.rgb = mix(candy(uPaint, vViewPosition, vNormal) * (1. + .5 * lip + (1. - uMatte) * .5 * (hash(floor(vP * 420.)) - .5) * smoothstep(.006, .0015, fwidth(vP.x) + fwidth(vP.y))), mix(vec3(.014, .015, .017), vec3(.62, .64, .67), trim), dark);
        diffuseColor.rgb *= 1. - .88 * seam;
        float glossy = ${S.gloss ? '1.' : '0.'} * max(inF, inR) * step(.4, vP.y);
        float kRough = mix(mix(.3, .62, uMatte), mix(.6, .16, glossy), dark);
        float kMetal = mix(uMetal, .85 * trim, dark);
        kRough = mix(kRough, .3, trim);
        float kCoat = mix(1. - uMatte, glossy, dark) * (1. - seam);`
      : `
        vec3 n0 = normalize(vN0);
        vec3 sideK = texture2D(tA, vec2((vP.x + 1.6) / 4., (vP.y - .9) / 1.05)).rgb;
        float az = abs(vB.z), e = 1e-3;
        float isSide = step(1. - e, az), isF = step(vB.x, -1. + e), isR = step(1. - e, vB.x), isT = step(1. - e, vB.y);
        float gS = isSide * sideK.r;
        float gF = isF * band(az - .93) * band(vB.y - .93);
        float gR = isR * band(az - .86) * band(vB.y - ${f(S.rw ? S.rw[1] : 0.88)}) * band(${f(S.rw ? S.rw[0] : 0.3)} - vB.y);
        float gT = isT * band(az - .72) * band(vB.x - ${f(S.pano || 0.62)}) * band(-.80 - vB.x);
        float glass = max(max(gS, gF), max(gR, gT));
        float post = gS * sideK.b;
        float rim = isT * band(abs(az - .84) - .006) + isT * band(abs(vB.x - ${f((S.pano || 0.62) - 0.62)}) - .006) * gT;
        vec3 base = mix(candy(uPaint, vViewPosition, vNormal), uRoof, uRoof.r < 0. ? 0. : 1.);
        diffuseColor.rgb = mix(base, vec3(.004, .005, .007), glass);
        diffuseColor.rgb *= 1. - .85 * min(rim, 1.) * (1. - glass);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.004), max(post, min(rim, 1.) * gT));
        diffuseColor.a = 1. - glass * (1. - post) * GLASS_T;
        float kRough = mix(mix(.3, .62, uMatte), mix(.04, .3, post), glass);
        float kMetal = mix(uMetal, 0., glass);
        float kCoat = mix(1. - uMatte, (.55 - .4 * post) * (1. - .75 * step(vB.x, -.9)), glass);
        INNER`.replace('GLASS_T', kind === 'inner' ? '.6' : '(' + (S.tint ?? .5).toFixed(3) + ' - .1 * gT)').replace('INNER', kind === 'inner' ? 'diffuseColor.rgb = mix(vec3(.05, .05, .052), vec3(.004), glass); kRough = .9; kMetal = 0.; kCoat = 0.;' : ''))
      // блик на стекле остаётся ярким, хотя само стекло прозрачное
      .replace('#include <opaque_fragment>', (kind === 'cabin' ? 'diffuseColor.a = min(1., diffuseColor.a + (vB.x < -.999 ? .08 : .3) * dot(totalSpecular + clearcoatSpecularDirect + clearcoatSpecularIndirect, vec3(.333)));\n' : '') + '#include <opaque_fragment>')
      // изнанка и днище кузова не блестят
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + (kind === 'body' ? 'if (!gl_FrontFacing || (n0.y < -.2 && vP.y < .5)) { reflectedLight.indirectSpecular *= .06; reflectedLight.directSpecular *= .06; clearcoatSpecularIndirect *= 0.; clearcoatSpecularDirect *= 0.; }' : ''))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kMetal;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat = clamp(kCoat, 0., 1.);');
  };
  return m;
}

/* ---------- колесо ---------- */
const flat = (g) => { const c = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(c.attributes)) if (k !== 'position' && k !== 'normal') c.deleteAttribute(k); return c; };
const merge = (list) => list.length ? mergeGeometries(list.map(flat)) : null;
const put = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); return g; };
const rbox = (L, H, W, R, d) => shell(L, H, W, R, [12, 8, 12], d || ((u, t, r) => [u * L / 2, (t - 0.5) * H, r * W / 2]));
const tex = (w, h, draw) => { const c = board(w, h); draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
function wheelParts(S) {
  const st = S.wheel, RIM = st.rim || 0.268, q = RIM / 0.268;
  const lathe = (pts, n = 72) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n); g.rotateX(Math.PI / 2); return g; };
  const tyre = lathe([[RIM + 0.002, -0.12], [RIM + 0.02, -0.13], [0.35, -0.128], [0.368, -0.108], [0.375, -0.07], [0.3765, 0], [0.375, 0.07], [0.368, 0.108], [0.35, 0.128], [RIM + 0.02, 0.13], [RIM + 0.012, 0.122], [RIM + 0.004, 0.11]], 112);
  const tyreMap = tex(2048, 256, (g, w, h) => {
    const Y = (v) => (1 - v) * h;
    g.fillStyle = '#191a1c'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#040405'; g.lineWidth = 6;
    for (const v of [0.4, 0.45, 0.5, 0.55]) { g.beginPath(); g.moveTo(0, Y(v)); g.lineTo(w, Y(v)); g.stroke(); }
    const n = st.block ? 44 : 84; g.lineWidth = st.block ? 13 : 6;
    for (let i = 0; i < n; i++) { const x = i * w / n; g.beginPath(); g.moveTo(x, Y(0.71)); g.lineTo(x + 9, Y(0.55)); g.moveTo(x, Y(0.45)); g.lineTo(x + 9, Y(0.29)); g.stroke(); }
    g.strokeStyle = '#303235'; g.lineWidth = 3; for (const v of [0.77, 0.9]) { g.beginPath(); g.moveTo(0, Y(v)); g.lineTo(w, Y(v)); g.stroke(); }
    g.fillStyle = '#4a4d52'; for (const k of [0, 0.5]) for (let i = 0; i < 11; i++) if (i !== 4) g.fillRect((k + 0.06 + i * 0.016) * w, Y(0.865), 0.01 * w, 0.05 * h);
  });
  const rim = lathe([[RIM, -0.1], [RIM - 0.006, -0.02], [RIM - 0.012, 0.07], [RIM - 0.01, 0.1], [RIM - 0.002, 0.116], [RIM + 0.008, 0.119], [RIM + 0.014, 0.112], [RIM + 0.012, 0.1]]);
  const dish = lathe([[0.0, -0.03], [RIM - 0.006, -0.03]]);
  const disc = lathe([[0.06, -0.012], [0.19 * q, -0.012], [0.19 * q, 0.012], [0.06, 0.012]]);
  const discMap = tex(1024, 128, (g, w, h) => { // перфорация тормозного диска
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#15171a';
    for (let i = 0; i < 30; i++) for (let j = 0; j < 3; j++) { g.beginPath(); g.ellipse((i + j * 0.33) * w / 30, h * (0.06 + 0.09 * j), 6 + j, 4, 0, 0, 7); g.fill(); }
  });
  const lift = (g, z, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getY(i)); p.setZ(i, p.getZ(i) + z + k * smooth(0.06, RIM, r)); } g.computeVertexNormals(); return g; };
  const bev = { bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.006, bevelSegments: 2 };
  const N = st.n, ring = (g, a = 0, n = N) => merge(Array.from({ length: n }, (_, i) => g.clone().rotateZ(i * Math.PI * 2 / n + 0.3 + a)));
  const pts = (list, o = 0) => { const sh = new THREE.Shape(); list.forEach(([r, y], i) => { const v = [Math.min(r, 1) * (RIM - 0.002), y + (o ? Math.sign(y) * o : 0)]; i ? sh.lineTo(...v) : sh.moveTo(...v); }); sh.closePath(); return sh; };
  const ex = (l, o, depth, z, k) => lift(new THREE.ExtrudeGeometry(pts(l, o), { depth, ...bev }), z, k);
  // st.face — полированные спицы, st.back — тёмная основа (точки: доля радиуса, половина ширины)
  const spokes = merge(st.face.map((l) => ring(ex(l, 0, 0.014, 0.068, 0.028))));
  const back = merge([...(st.back || st.face).map((l) => ring(ex(l, 0.006, 0.032, 0.026, 0.026))), ...(st.web ? [ring(ex(st.web, 0, 0.02, 0.036, 0.03), Math.PI / N)] : [])]);
  const hub = lathe([[0, 0.104], [0.026, 0.104], [0.032, 0.098], [0.034, 0.09], [0.06, 0.088], [0.066, 0.06], [0.066, -0.02]], 40);
  const cap = merge([put(new THREE.TorusGeometry(0.027, 0.0032, 8, 40), 0, 0, 0.105)]);
  const nuts = merge([0, 1, 2, 3, 4].map((i) => { const a = i * Math.PI * 0.4 + 0.3 + Math.PI / 5; return put(new THREE.CylinderGeometry(0.0075, 0.0075, 0.014, 6), Math.cos(a) * 0.048, Math.sin(a) * 0.048, 0.09, Math.PI / 2); }));
  const cs = new THREE.Shape(); cs.absarc(0, 0, 0.228 * q, -0.55, 0.55, false); cs.absarc(0, 0, 0.13 * q, 0.55, -0.55, true); cs.closePath();
  const cal = new THREE.ExtrudeGeometry(cs, { depth: 0.034, curveSegments: 16, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 });
  return { cap, tyre, tyreMap, rim, dish, disc, discMap, spokes, back, hub, nuts, cal };
}

/* ---------- детали: каждая группа — один материал ---------- */
const tube = (pts, rad, n = 60, closed = false, seg = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => p.isVector3 ? p : new THREE.Vector3(...p)), closed, 'centripetal'), n, rad, seg, closed);
const quadGrid = (n, m, f) => { // сетка точек f(i/n, j/m) → поверхность
  const pos = [], idx = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const p = f(i / n, j / m); pos.push(p.x, p.y, p.z); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
};
// перёд и корма: вырезы, фары, решётки, световые нити — всё стоит на поверхности кузова
function endParts(G, F, e, B) {
  const add = (k, g) => { (B[k] ||= []).push(g); };
  for (const sd of [-1, 1]) {
    const P = (s, y, off) => G.skin(e, sd * s, y, off).p;
    const path = (pts, off, n = 28) => spline(pts, n).map(([s, y]) => P(s, y, off));
    for (const h of F.holes) {
      const lo = along(h.lo), hi = along(h.hi), dep = h.depth || 0.05, n = h.n || 24;
      const at = (k, v, off) => { const a = lo(k), b = hi(k); return P(mix(a[0], b[0], v), mix(a[1], b[1], v), off); };
      const back = h.type === 'lamp' ? 'bezel' : h.type === 'tail' ? 'tailBack' : 'black';
      add(back, quadGrid(n, 6, (k, v) => at(k, v, -dep)));
      for (const v of [0, 1]) add(back, quadGrid(n, 2, (k, j) => at(k, v, -dep * j + 0.002)));
      for (const k of h.lo[0][0] < 0.01 ? [1] : [0, 1]) add(back, quadGrid(6, 2, (v, j) => at(k, v, -dep * j + 0.002)));
      if (h.type === 'lamp' || h.type === 'tail') add(h.type === 'lamp' ? 'lens' : 'redLens', quadGrid(n, 8, (k, v) => at(k, v, 0.002 + 0.006 * Math.sin(Math.PI * v))));
      if (h.edge) for (const v of [0, 1]) add(h.edge, tube(Array.from({ length: n + 1 }, (_, i) => at(i / n, v, 0.002)), h.edgeR || 0.005, n, false, 6));
      // прожекторы: линза в кольце
      for (const [k, v, r] of h.eyes || []) {
        const p = at(k, v, -dep * 0.62), nn = G.skin(e, sd * mix(lo(k)[0], hi(k)[0], v), mix(lo(k)[1], hi(k)[1], v)).n;
        const d = nn.clone().lerp(new THREE.Vector3(e, 0, 0), 0.55).normalize(), qn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d), M = new THREE.Matrix4().compose(p, qn, new THREE.Vector3(1, 1, 1));
        const a = new THREE.SphereGeometry(r, 24, 16, 0, 7, 0, 1.25); a.rotateX(Math.PI / 2); a.applyMatrix4(M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -r * 0.35))); add('eye', a);
        const c = new THREE.CylinderGeometry(r * 1.32, r * 1.08, r * 1.1, 28, 1, true); c.rotateX(Math.PI / 2); c.applyMatrix4(M); add('chrome', c);
        const c2 = new THREE.TorusGeometry(r * 1.3, r * 0.1, 8, 32); c2.applyMatrix4(M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, r * 0.52))); add('white', c2);
        (B.glow ||= []).push([...p.clone().addScaledVector(d, dep + 0.03).toArray(), r * 10, nn.x, nn.z]);
        const bk = new THREE.CircleGeometry(r * 1.2, 24); bk.applyMatrix4(M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -r * 0.3))); add('gloss', bk);
      }
      // ламели, соты или «пиксели» в решётке
      const bars = h.bars || 0; for (let i = 1; i <= bars; i++) add(h.barMat || 'gloss', tube(Array.from({ length: n + 1 }, (_, j) => at(j / n, i / (bars + 1), -dep * 0.35)), h.barR || 0.006, n, false, 6));
      for (let i = 0; i < (h.ribs || 0); i++) { const k = (i + 0.5) / h.ribs; add(h.barMat || 'gloss', tube([0.02, 0.5, 0.98].map((v) => at(k + (h.lean || 0) * (v - 0.5), v, -dep * 0.4)), h.barR || 0.006, 6, false, 6)); }
      if (h.wings) { const { rows, cols, size, tilt = 0.5, mat = 'fin' } = h.wings; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const st = 1 / cols, k0 = (i + (j % 2 ? 0.5 : 0)) * st + 0.006, k1 = k0 + st * 0.9; if (k1 > 1.02) continue;
        const v = (j + 0.5) / rows, th = size * (1 - 0.35 * k0), q = (k, d, o) => at(clamp(k, 0, 0.995), clamp(v + tilt * (k - (k0 + k1) / 2) + d, 0.01, 0.99), o);
        const mid = (p) => 1 - Math.abs(p - 0.35) / (p < 0.35 ? 0.35 : 0.65);
        add(mat, quadGrid(8, 2, (p, r) => q(mix(k0, k1, p), (r - 0.5) * th * (0.25 + 0.75 * mid(p)), -dep * 0.55 + dep * 0.75 * mid(p) * (1 - Math.abs(r - 0.5) * 1.6)))); } }
      if (h.gems) { const [nx, ny, size] = h.gems; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const k = (i + (j % 2 ? 0.75 : 0.25)) / nx, v = (j + 0.5) / ny; const g = new THREE.OctahedronGeometry(size * (1 - 0.45 * k)); g.scale(0.5, 0.62, 1.25); const p = at(k, v, -dep * 0.25); g.translate(p.x, p.y, p.z); add('chrome', g); } }
      // светодиодные сегменты внутри фонаря
      if (h.leds) { const [nl, v0, v1] = h.leds; for (let i = 0; i < nl; i++) { const k = (i + 0.5) / nl, w = 0.36 / nl; add('red', quadGrid(1, 1, (a, b) => at(k + (a - 0.5) * 2 * w, mix(v0, v1, b), -dep * 0.45))); } }
    }
    for (const l of F.lights || []) add(l.m || (e < 0 ? 'white' : 'red'), tube(path(l.p, l.off ?? 0.001, l.n || 34), l.r || 0.007, l.n || 34, false, 8));
    for (const l of F.trims || []) { const pt = path(l.p, l.off ?? 0, l.n || 30); add(l.m || 'chrome', l.w ? quadGrid(pt.length - 1, 1, (k, v) => { const [s, y] = along(l.p)(k); return P(s, y + (v - 0.5) * l.w, l.off ?? 0.003); }) : tube(pt, l.r || 0.007, l.n || 30, false, 8)); }
  }
}
function detail(S, G) {
  const B = {}, add = (k, g) => { (B[k] ||= []).push(g); };
  endParts(G, S.F, -1, B); endParts(G, S.B, 1, B);
  const { WF, WR, WY } = S, A = S.ARCH, [d1, d2, d3] = S.doors;
  for (const s of [-1, 1]) {
    if (S.win.trim !== 'none') add(S.win.trim || 'chrome', tube(G.ring.filter((_, i) => i % 2 === 0).map(([x, y]) => [x, y, s * (G.cabinZ(x, y) + 0.001)]), 0.0085, 170, true, 6));
    // ручки: скоба в цвет кузова над тёмной выемкой для пальцев
    for (const [x, y] of grips(S, G)) {
      const bar = (L, H, out, bulge) => quadGrid(30, 8, (p, q) => { const u = p * 2 - 1, v = q * 2 - 1, k = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 10)), px = x + u * L * s, py = y + v * H * k; return new THREE.Vector3(px, py, s * (G.sideZ(px, py) + out + bulge * (1 - v * v) * k)); });
      add('black', bar(GRIP + 0.006, 0.0195, 0.0012, 0)); add('painted', bar(GRIP, 0.0145, 0.0022, 0.0035)); add('chrome', bar(GRIP - 0.012, 0.0014, 0.0062, 0));
    }
    if (S.breather) { const x0 = WF + A + 0.075, V = (k, v) => { const px = x0 + 0.035 * v + k * (0.15 - 0.1 * v), py = mix(0.5, 0.68, v); return [px, py]; }; add('black', quadGrid(6, 10, (k, v) => { const [px, py] = V(k, v); return new THREE.Vector3(px, py, s * (G.sideZ(px, py) + 0.0015)); })); add('chrome', tube([0, 0.25, 0.5, 0.75, 1].map((v) => { const [px, py] = V(0, v); return [px, py, s * (G.sideZ(px, py) + 0.004)]; }), 0.0055, 16, false, 6)); for (const v of [0.2, 0.4, 0.6]) add('gloss', tube([0.05, 0.5, 0.92].map((k) => { const [px, py] = V(k, v); return [px, py, s * (G.sideZ(px, py) + 0.004)]; }), 0.004, 8, false, 6)); }
    // кромки арок: на внедорожниках — пластик, на легковых — тонкая тень
    for (const x of [WF, WR]) { const pt = []; for (let i = 0; i <= 26; i++) { const a = mix(-0.12, Math.PI + 0.12, i / 26), px = x + Math.cos(a) * (A + 0.004), py = WY + Math.sin(a) * (A + 0.004); pt.push([px, py, s * (G.sideZ(px, Math.max(py, G.bot(px) + 0.02)) - 0.004)]); } add('black', tube(pt, S.clad > 0.03 ? 0.015 : 0.007, 48, false, 6)); }
    // зеркало: корпус, чёрное основание, стекло, повторитель
    const f = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p), M = S.mirror, mz = M[2];
    const cap = (a, b, c) => { const g = new THREE.SphereGeometry(1, 28, 20), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i), 0.75) * a, f(p.getY(i), 0.7) * b, f(p.getZ(i), 0.7) * c); g.computeVertexNormals(); return g; };
    add(S.mirrorMat || 'painted', put(cap(0.085, 0.056, 0.108), M[0], M[1], s * mz, 0, s * 0.16));
    add('black', put(cap(0.088, 0.046, 0.106), M[0] + 0.003, M[1] - 0.028, s * (mz - 0.002), 0, s * 0.16));
    add('mirror', put(cap(0.006, 0.042, 0.088), M[0] + 0.086, M[1] - 0.01, s * (mz + 0.01), 0, s * 0.16));
    add('amber', put(rbox(0.012, 0.009, 0.1, 0.004), M[0] - 0.077, M[1] - 0.022, s * (mz + 0.03), 0, s * 0.42));
    add('black', put(rbox(0.07, 0.024, 0.17, 0.01), M[0], M[1] - 0.075, s * (mz - 0.075), s * -0.25));
    if (S.rails) { const [a, b, z, h, m] = S.rails, pt = []; for (let i = 0; i <= 14; i++) { const x = mix(a, b, i / 14); pt.push([x, G.roof(x) - 0.1 + h * Math.min(1, Math.sin(i / 14 * Math.PI) * 5), s * z]); } add(m || 'chrome', tube(pt, 0.014)); for (const k of [0.33, 0.67]) add('black', put(rbox(0.07, 0.045, 0.028, 0.01), mix(a, b, k), G.roof(mix(a, b, k)) - 0.03, s * z)); }
    if (S.step) add('black', put(rbox(WR - WF - 2 * A - 0.16, 0.05, 0.12, 0.02), (WF + WR) / 2, G.bot(0) + 0.05, s * (G.half(0) + 0.0)));
    if (S.step) add('chrome', put(rbox(WR - WF - 2 * A - 0.26, 0.006, 0.05, 0.002), (WF + WR) / 2, G.bot(0) + 0.076, s * (G.half(0) + 0.02)));
    // нижние стойки рычагов и брызговики — чтобы под машиной не было пусто
    add('black', put(rbox(0.03, 0.17, 0.2, 0.01), WR + A + 0.0, 0.33, s * (G.half(WR) - 0.12)));
  }
  // щётки, антенна, козырёк, лидар
  const yb = G.top(S.cab.x0b + 0.1) + 0.03;
  for (const [z0, z1] of [[0.62, -0.02], [-0.06, -0.66]]) {
    const at = (k) => { const z = mix(z0, z1, k), y = yb + 0.045 * k; return [G.screenX(y, z) - 0.014, y + 0.012, z]; };
    add('black', tube([0, 0.25, 0.5, 0.75, 1].map(at), 0.0065, 24));
    const m = at(0.5), a = at(0); add('black', tube([[a[0] - 0.05, a[1] - 0.03, mix(z0, z1, 0.12)], [m[0] - 0.02, m[1] + 0.004, m[2]]], 0.009, 8));
  }
  if (S.lidar) add('gloss', quadGrid(28, 28, (p, q) => { const u = p * 2 - 1, v = q * 2 - 1, x = S.lidar + 0.03 + u * 0.15 + 0.05 * v * v, z = v * 0.17, h = 0.05 * Math.pow(Math.max(0, 1 - v * v), 0.6) * smooth(-1, -0.55, u) * smooth(1, -0.5, u); return new THREE.Vector3(x, G.roof(x) - 0.05 * (z / 0.6) ** 2 - 0.004 + h, z); }));
  if (S.fin) add('gloss', put(shell(0.2, 0.075, 0.05, 0.012, [14, 8, 6], (u, t, r) => [u * 0.1 + 0.05 * t, t * 0.075 * smooth(-1.3, 0.7, u), r * 0.024 * (1 - 0.7 * t)]), S.fin, G.roof(S.fin) - 0.008, 0));
  if (S.wing) { const [x, y, w, d] = S.wing; add(S.wingMat || 'painted', put(shell(0.3, 0.036, 1.3, 0.016, [16, 6, 40], (u, t, r) => [u * d - 0.18 * r * r, (t - 0.5) * 0.036 * (1.1 - 0.4 * u) - 0.05 * r * r * (S.deck ? 0.3 : 1) + (S.deck ? 0.03 * u : -0.018 * u), r * w]), x, y, 0)); add('red', put(rbox(0.012, 0.012, 0.34, 0.005), x + d + 0.002, y + (S.deck ? 0.028 : -0.018), 0)); }
  if (S.rack) { const [a, b, z] = S.rack; for (let i = 0; i < 6; i++) { const x = mix(a, b, i / 5); add('black', tube([[x, G.roof(x) + 0.05, -z], [x, G.roof(x) + 0.055, z]], 0.013, 6)); } for (const s of [-1, 1]) for (const h of [0.05, 0.12]) add('black', tube([0, 0.25, 0.5, 0.75, 1].map((k) => [mix(a, b, k), G.roof(mix(a, b, k)) + h, s * z]), 0.012, 20));
    for (const x of [a, b]) add('black', tube([[x, G.roof(x) + 0.12, -z], [x, G.roof(x) + 0.12, z]], 0.012, 6)); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const x = mix(a, b, i / 4); add('black', tube([[x, G.roof(x) - 0.03, s * z], [x, G.roof(x) + 0.12, s * z]], 0.01, 4)); }
    for (let i = -2; i <= 2; i++) { add('gloss', put(rbox(0.05, 0.07, 0.16, 0.012), a - 0.02, G.roof(a) + 0.09, i * 0.2)); add('white', put(rbox(0.006, 0.04, 0.13, 0.002), a - 0.047, G.roof(a) + 0.09, i * 0.2)); } }
  if (S.spare) { const [x, y] = S.spare, t = new THREE.CylinderGeometry(0.36, 0.36, 0.2, 48); t.rotateZ(Math.PI / 2); add('black', put(t, x + 0.08, y, 0)); const c = new THREE.CylinderGeometry(0.3, 0.33, 0.03, 48); c.rotateZ(-Math.PI / 2); add('painted', put(c, x + 0.19, y, 0)); add('chrome', put(new THREE.TorusGeometry(0.335, 0.012, 8, 60), x + 0.18, y, 0, 0, Math.PI / 2)); }
  for (const [y, z] of S.pipes || []) for (const s of [-1, 1]) { const c = new THREE.CylinderGeometry(0.044, 0.044, 0.16, 28, 1, true); c.scale(1, 1, 1.5); c.rotateZ(Math.PI / 2); const x = G.skin(1, z, y).p.x - 0.09; add('chrome', put(c, x, y, s * z)); const k = new THREE.CircleGeometry(0.043, 24); k.scale(1.5, 1, 1); k.rotateY(Math.PI / 2); add('black', put(k, x + 0.045, y, s * z)); }
  for (const z of S.fins || []) for (const s of [-1, 1]) add('black', put(rbox(0.2, 0.12, 0.012, 0.004), G.skin(1, z, G.bot(2.2) + 0.06).p.x - 0.09, G.bot(2.2) + 0.03, s * z, 0, 0, 0.25));
  // номера с названием салона
  const plate = []; for (const e of [-1, 1]) { const y = e < 0 ? S.F.plate : S.B.plate, k = G.skin(e, 0.001, y), x = k.p.x + e * 0.016, a = Math.atan2(k.n.y, Math.abs(k.n.x)) * 0.6; add('black', put(rbox(0.014, 0.128, 0.545, 0.006), x, y, 0, 0, 0, e * a)); const pg = new THREE.PlaneGeometry(0.52, 0.108); pg.rotateY(e * Math.PI / 2); plate.push(put(pg, x + e * 0.0085, y, 0, 0, 0, e * a)); }
  // салон: кресла с валиками и швами, руль, панель, экран, ремни
  const I = S.seat, Y = (y) => I[1] + (y - 0.98) * I[2];
  // кресло-ковш: подушка с валиками, спинка, сросшаяся с подголовником, кант
  const sw = (t) => 1 - 0.1 * smooth(0.3, 0.68, t) - 0.42 * smooth(0.7, 0.8, t), sx = (t) => -0.02 + 0.2 * t - 0.05 * smooth(0.75, 1, t);
  const seat = (x, z, w, HB = 0.76 * I[2]) => {
    const y0 = Y(0.93);
    add('seats', put(shell(0.52, 0.15, w, 0.05, [14, 6, 18], (u, t, r) => [u * 0.26, (t - 0.5) * 0.15 + smooth(0.5, 1, t) * (0.045 * smooth(0.5, 0.85, Math.abs(r)) + 0.02 * smooth(0, -1, u)), r * w / 2]), x - 0.2, Y(0.98), z));
    add('seats', put(shell(0.13, HB, w, 0.045, [5, 34, 20], (u, t, r) => [sx(t) + u * 0.06 - (u < 0 ? 0.055 * smooth(0.45, 0.85, Math.abs(r)) * smooth(0.8, 0.6, t) : 0), t * HB, r * w / 2 * sw(t)]), x + 0.02, y0, z));
    add('inset', put(quadGrid(18, 8, (p, q) => { const t = 0.12 + 0.52 * p, r = (q * 2 - 1) * 0.42; return new THREE.Vector3(sx(t) - 0.0655 + 0.004 * Math.cos(p * Math.PI * 14), t * HB, r * w / 2 * sw(t)); }), x + 0.02, y0, z));
    for (const k of [-1, 1]) add('stitch', tube([0.08, 0.25, 0.45, 0.62, 0.7].map((t) => [x + 0.02 + sx(t) - 0.118, y0 + t * HB, z + k * w * 0.42 * sw(t)]), 0.0045, 20, false, 5));
  };
  for (const z of [-0.36, 0.36]) { seat(I[0], z, 0.5); seat(I[0] + (I[3] || 1), z, 0.52, Math.min(0.76 * I[2], G.roof(I[0] + (I[3] || 1) + 0.25) - 0.1 - Y(0.93))); }
  const dx = I[0] - 0.74, ui = [];
  add('black', put(rbox(0.36, 0.13, 1.46, 0.06, (u, t, r) => [u * 0.18 + 0.05 * r * r, (t - 0.5) * 0.13, r * 0.73]), dx, Y(1.06), 0)); add('black', put(rbox(0.95, 0.2, 0.21, 0.05), dx + 0.5, Y(0.97), 0)); add('chrome', put(rbox(0.4, 0.006, 0.17, 0.002), dx + 0.62, Y(0.97) + 0.101, 0));
  // мягкая подсветка по панели и дверям
  add('ambient', tube([-0.7, -0.35, 0, 0.35, 0.7].map((z) => [dx + 0.185 + 0.1 * z * z, Y(1.045), z]), 0.004, 30, false, 5));
  for (const s of [-1, 1]) { const z = (G.half(0) - 0.19) * s; add('black', put(rbox(WR - WF - 0.9, 0.3, 0.03, 0.012), 0.1, G.top(0) - 0.24, z)); add('ambient', tube([[dx + 0.3, G.top(0) - 0.13, z - s * 0.02], [0.2, G.top(0) - 0.13, z - s * 0.02], [1.0, G.top(1) - 0.13, z - s * 0.02]], 0.004, 24, false, 5)); }
  { const w = put(new THREE.TorusGeometry(0.16, 0.014, 10, 44), 0, 0, 0, 0, Math.PI / 2); w.scale(1, 0.88, 1.04); add('black', put(w, dx + 0.28, Y(1.15), 0.36, 0, 0, -0.18)); add('black', put(rbox(0.03, 0.05, 0.29, 0.014), dx + 0.28, Y(1.15), 0.36, 0, 0, -0.18)); add('chrome', put(new THREE.TorusGeometry(0.024, 0.004, 6, 24), dx + 0.297, Y(1.15), 0.36, 0, Math.PI / 2)); }
  // широкий изогнутый экран: корпус и светящаяся картинка
  { const at = (k, v, o) => { const z = mix(0.6, -0.56, k); return new THREE.Vector3(dx + 0.12 + 0.1 * z * z + o - 0.03 * v, Y(1.1) + 0.125 * v, z); };
    add('gloss', quadGrid(20, 1, (k, v) => at(k, v, -0.008))); const g = quadGrid(20, 1, (k, v) => at(k, 0.05 + 0.9 * v, 0.003)), uv = []; for (let i = 0; i <= 20; i++) for (let j = 0; j <= 1; j++) uv.push(i / 20, j); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ui.push(g); }
  add('black', put(rbox(0.03, 0.06, 0.22, 0.012), G.x0(0.86) + 0.12, mix(G.base(-0.4), G.roof(-0.4), 0.82), 0));     // салонное зеркало
  let knot = null; if (S.bow) { const K = {}; bow((k, g) => { (K[k] ||= []).push(g); }, G, S.bow); knot = K; }
  const out = { plates: mergeGeometries(plate), ui: ui[0], glow: B.glow }; delete B.glow; for (const k in B) out[k] = merge(B[k]); if (knot) { out.bow = merge(knot.bow); out.sash = merge(knot.sash); } return out;
}
// бант на крыше: четыре петли, узел и ленты
function bow(add, G, [x, k]) {
  const y = G.roof(x) + 0.02, w = 0.12 * k;
  const loop = (a, up, len) => quadGrid(40, 4, (p, q) => { const t = p * Math.PI * 2, r = len * Math.sin(p * Math.PI) ** 0.8, h = up * Math.sin(p * Math.PI) + 0.13 * k * Math.sin(t) * -1, v = (q - 0.5) * w * (0.55 + 0.75 * Math.sin(p * Math.PI)); return new THREE.Vector3(x + Math.cos(a) * r - Math.sin(a) * v, y + 0.035 * k + h, Math.sin(a) * r + Math.cos(a) * v); });
  for (const a of [0.5, 2.64, 3.64, 5.78]) add('bow', loop(a, 0.16 * k, 0.5 * k)); for (const a of [1.57, 4.71]) add('bow', loop(a, 0.3 * k, 0.42 * k));
  add('bow', put(new THREE.SphereGeometry(0.085 * k, 24, 16), x, y + 0.06 * k, 0));
  for (const s of [-1, 1]) { // ленты через борт
    const pt = []; for (let i = 0; i <= 20; i++) { const yy = mix(G.roof(x) - 0.1, G.bot(x) + 0.12, i / 20); pt.push([yy, yy > G.top(x) + 0.0 ? G.cabinZ(x, yy) : G.sideZ(x, yy)]); }
    const path = [[G.roof(x) + 0.004, 0], [G.roof(x) + 0.002, 0.3], [G.roof(x) - 0.03, 0.56], ...pt];
    const c = new THREE.CatmullRomCurve3(path.map(([a, z]) => new THREE.Vector3(0, a, s * z)), false, 'centripetal');
    add('sash', quadGrid(60, 2, (p, q) => { const o = c.getPoint(p); return new THREE.Vector3(x + (q - 0.5) * 0.16 * k, o.y + (p < 0.3 ? 0.008 : 0), o.z + s * 0.012); }));
  }
}
const plateMap = (text) => tex(1024, 212, (g, w, h) => {
  g.fillStyle = '#f4f5f3'; g.fillRect(0, 0, w, h); g.strokeStyle = '#111'; g.lineWidth = 8; g.beginPath(); g.roundRect(14, 14, w - 28, h - 28, 22); g.stroke();
  g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; let f = 118; do { g.font = `700 ${f}px Arial, sans-serif`; f -= 4; } while (g.measureText(text).width > w - 90); g.fillText(text, w / 2, h / 2 + 6);
});

const uiMap = (accent) => tex(1024, 112, (g, w, h) => {
  g.fillStyle = '#05070c'; g.fillRect(0, 0, w, h); const r = g.createLinearGradient(0, 0, w, 0); r.addColorStop(0, accent); r.addColorStop(1, '#2fd3b0');
  g.fillStyle = '#fff'; g.font = '700 46px Arial, sans-serif'; g.fillText('0', 96, 66); g.font = '600 15px Arial, sans-serif'; g.fillText('км/ч', 90, 88);
  g.lineWidth = 5; g.strokeStyle = r; g.beginPath(); g.arc(108, 58, 46, 2.4, 6.9); g.stroke(); g.fillStyle = r; g.fillRect(210, 78, 150, 7); g.fillStyle = '#9fb0c4'; g.fillText('86 %', 210, 64);
  g.fillStyle = '#0d1420'; g.beginPath(); g.roundRect(420, 8, 590, 96, 12); g.fill(); g.strokeStyle = '#26344a'; g.lineWidth = 3; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(430 + i * 66, 10); g.lineTo(400 + i * 74, 102); g.stroke(); }
  g.strokeStyle = r; g.lineWidth = 6; g.beginPath(); g.moveTo(450, 90); g.lineTo(600, 60); g.lineTo(720, 74); g.lineTo(900, 26); g.stroke();
});

/* ---------- студийный свет: отражается в лаке ---------- */
function studio(renderer) {
  const s = new THREE.Scene();
  const add = (w, h, c, i, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m);
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 p; void main(){ float y = normalize(p).y;
      vec3 c = mix(vec3(.2,.19,.18), vec3(.035,.036,.04), smoothstep(-.7, -.02, y));
      c = mix(c, vec3(.42,.435,.46), smoothstep(-.02, .1, y));
      c = mix(c, vec3(.30,.315,.34), smoothstep(.12, 1., y));
      gl_FragColor = vec4(c, 1.); }`,
  }));
  s.add(dome);
  add(9, 1.1, '#ffffff', 6, [0, 9, 2.2]); add(9, 1.1, '#ffffff', 6, [0, 9, -2.2]);
  add(9, 1.3, '#ffffff', 4, [0, 4.6, 9]);
  add(12, 1.5, '#ffffff', 2.4, [0, 4.6, -9]);
  add(1.0, 5, '#f7faff', 0.2, [-10, 4, 6]); add(1.0, 5, '#f7faff', 0.7, [-10, 4, -3]);
  add(1.1, 5, '#ffffff', 1.4, [10, 4, 6]);
  add(15, 0.7, '#d9d2ff', 1.5, [0, -1.7, 9]); add(15, 0.7, '#d9d2ff', 1.1, [0, -1.7, -9]);   // отсвет от пола: рисует нижнюю грань дверей
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.01).texture;
  pm.dispose();
  return t;
}
function shadowMap() {
  const c = board(512, 256);
  const g = c.getContext('2d');
  const blob = (x, y, w, h, blur, a) => { g.shadowColor = `rgba(0,0,0,${a})`; g.shadowBlur = blur; g.shadowOffsetX = 2000; g.fillStyle = '#000'; g.beginPath(); g.roundRect(x - 2000, y, w, h, 26); g.fill(); };
  blob(70, 72, 372, 112, 46, 0.5); blob(92, 88, 328, 80, 16, 0.55);
  return new THREE.CanvasTexture(c);
}

// сборка по кусочкам: между ними страница успевает отвечать на прокрутку и нажатия
const cache = {};
const breath = () => new Promise((ok) => setTimeout(ok, 0));
export async function parts(id) {
  if (cache[id]) return cache[id];
  return (cache[id] = (async () => {
    const S = { id, ...SPECS[id] }, G = shape(S), P = { S, G };
    P.body = bodyGeo(G); await breath(); P.cabin = cabinGeo(G); await breath(); P.w = wheelParts(S); await breath(); P.t = detail(S, G); await breath();
    P.side = sideMap(S, G); P.front = endMap(S.F); P.rear = endMap(S.B); P.glass = glassMap(S, G); P.shadow = shadowMap(); await breath();
    return P;
  })());
}

/* Создать машину в элементе host. Возвращает (Promise) управление или ошибку (тогда остаётся SVG). */
export async function buildCar(renderer, { body = 'suv', color = '#4a4f55', roof = null, film = 'gloss', yaw = 0.6, accent = '#0f8f86', bowColor = '#c4121f', finColor = '#a9aeb4', seats = '#a08d78', plate = '', rimColor = '#c3c8ce', bow: withBow = false, ready = null, view = 6.2, exposure = 1.12, metal = 0.62, mirror = 0.5, shadow = 1, drag: canDrag = true, onLost } = {}) {
  if (withBow) SPECS[body + '+'] = { ...SPECS[body], bow: SPECS[body].bowAt, rack: 0, rails: 0 };
  const P = ready ? { ...ready, S: { id: body, ...SPECS[body] } } : await parts(body + (withBow ? '+' : '')), S = P.S, { WF, WR, WY } = S, ARCH = S.ARCH;
  if (ready) P.G = shape(S);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(16, 2, 1, 60);
  const env = studio(renderer); await breath();
  const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(-4, 7, 6); scene.add(key);

  const uni = { uPaint: { value: new THREE.Color(color) }, uRoof: { value: roof ? new THREE.Color(roof) : new THREE.Color().setRGB(-1, 0, 0, THREE.LinearSRGBColorSpace) }, uMatte: { value: film === 'matte' ? 1 : 0 }, uMetal: { value: metal } };
  const std = (o) => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o }), T = P.t;
  const dark = std({ color: 0x0c0d0f, roughness: 0.85 });
  const rubber = std({ color: 0xffffff, map: P.w.tyreMap, roughness: 0.78 });
  const alloy = std({ color: rimColor, roughness: 0.22, metalness: 1 });
  const chrome = std({ color: 0xd3d7db, roughness: 0.16, metalness: 1 });
  const steel = std({ color: 0x9da2a8, map: P.w.discMap, roughness: 0.42, metalness: 1 });
  const pocket = std({ color: 0x1d2023, roughness: 0.35, metalness: 0.7 });
  const cal = std({ color: accent, roughness: 0.4 });

  const car = new THREE.Group(); scene.add(car);
  const tilt = new THREE.Group(); car.add(tilt);           // кузов на подвеске: чуть клюёт носом
  const mBody = paint(uni, 'body', { tA: { value: P.side }, tF: { value: P.front }, tR: { value: P.rear } }, S);
  const mCab = paint(uni, 'cabin', { tA: { value: P.glass } }, S);
  const mIn = paint(uni, 'inner', { tA: { value: P.glass } }, S);
  const inner = new THREE.Mesh(P.cabin, mIn), cabin = new THREE.Mesh(P.cabin, mCab); inner.renderOrder = 1; cabin.renderOrder = 2;
  tilt.add(new THREE.Mesh(P.body, mBody), inner, cabin);

  // тёмные ниши колёс и днище
  const floor = new THREE.Mesh(new THREE.BoxGeometry(WR - WF + 0.7, 0.44, 1.06), dark); floor.position.set(0, P.G.bot(0) + 0.3, 0); tilt.add(floor);
  const niche = new THREE.MeshBasicMaterial({ color: 0x060708, side: THREE.DoubleSide });
  for (const x of [WF, WR]) {
    const lowA = Math.asin(clamp((WY - P.G.bot(x < 0 ? x + ARCH : x - ARCH) + 0.02) / ARCH, 0.1, 0.95)) + 0.22;
    const g = new THREE.CylinderGeometry(ARCH + 0.004, ARCH + 0.004, 2 * (P.G.half(x) - (x < 0 ? 0.075 : 0.05)), 48, 1, true, Math.PI / 2 - lowA, Math.PI + 2 * lowA);
    g.rotateX(Math.PI / 2);
    const c = new THREE.Mesh(g, niche); c.position.set(x, WY, 0); tilt.add(c);
  }
  const mPaint = new THREE.MeshPhysicalMaterial({ roughness: 0.38, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03 });
  const white = std({ color: 0xffffff, emissive: 0xeaf2ff, emissiveIntensity: 1.6, roughness: 0.4 }), red = std({ color: 0x7a0a10, emissive: 0xff1420, emissiveIntensity: 1.3, roughness: 0.35 });
  const eye = std({ color: 0xcfe0f2, emissive: 0xdfeaff, emissiveIntensity: 0.5, roughness: 0.03, metalness: 0.35 });
  const glassy = (c, o) => new THREE.MeshPhysicalMaterial({ color: c, transparent: true, opacity: o, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false, side: THREE.DoubleSide });
  const mats = { chrome, black: std({ color: 0x0f1012, roughness: 0.6 }), gloss: std({ color: 0x08090a, roughness: 0.12 }), painted: mPaint, bezel: std({ color: 0x15171a, roughness: 0.22, metalness: 0.7 }), tailBack: std({ color: 0x24060a, roughness: 0.3, metalness: 0.4 }),
    seats: std({ color: seats, roughness: 0.75 }), stitch: std({ color: accent, roughness: 0.7 }), mirror: std({ color: 0xdfe5ea, roughness: 0.05, metalness: 1 }), amber: std({ color: 0xff9a2e, roughness: 0.3, emissive: 0x7a3a00 }),
    white, red, eye, screen: std({ color: 0x0a1620, roughness: 0.2, emissive: 0x3a7f92, emissiveIntensity: 0.1 }), plates: std({ map: plateMap(plate), roughness: 0.5 }), lens: glassy(0xe8f0f8, 0.13), redLens: glassy(0xb00812, 0.34),
    ambient: std({ color: accent, emissive: accent, emissiveIntensity: 1.1, roughness: 0.6 }), inset: std({ color: new THREE.Color(seats).multiplyScalar(0.72), roughness: 0.9 }), ui: new THREE.MeshBasicMaterial({ map: uiMap(accent), side: THREE.DoubleSide }),
    copper: std({ color: accent, roughness: 0.25, metalness: 0.9 }), bow: new THREE.MeshPhysicalMaterial({ color: bowColor, roughness: 0.42, sheen: 1, sheenColor: new THREE.Color(bowColor).lerp(new THREE.Color(0xffffff), 0.35), sheenRoughness: 0.35, side: THREE.DoubleSide }) };
  mats.sash = mats.bow; mats.fin = std({ color: finColor, roughness: 0.24, metalness: 1 });
  // бант — отдельной деталью: «завязывается», когда машина остановилась
  const bowG = new THREE.Group(); let sashM = null; const uSash = { value: withBow ? 0 : 1 };
  if (withBow) { const [bx] = S.bow, by = P.G.roof(bx); bowG.position.set(bx, by, 0); const m = new THREE.Mesh(T.bow, mats.bow); m.position.set(-bx, -by, 0); bowG.add(m); tilt.add(bowG);
    const sm = mats.bow.clone(); sm.customProgramCacheKey = () => 'sash'; sm.onBeforeCompile = (q) => { q.uniforms.uS = uSash; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH; uniform float uS;').replace('#include <clipping_planes_fragment>', `if (vH < mix(${(by + 0.05).toFixed(3)}, .2, uS)) discard;`); };
    sashM = new THREE.Mesh(T.sash, sm); tilt.add(sashM); }
  const tie = (k) => { if (!withBow) return; uSash.value = inOut(clamp(k / 0.55)); const q = clamp((k - 0.4) / 0.6), e = q ? 1 + 2.0 * Math.pow(q - 1, 3) + 1.0 * Math.pow(q - 1, 2) : 0; bowG.visible = q > 0.001; bowG.scale.set(Math.max(e, 0.001), Math.max(e * (0.6 + 0.4 * q), 0.001), Math.max(e, 0.001)); bowG.rotation.y = (1 - q) * -0.9; };
  tie(withBow ? 1 : 0);
  // фары: свет разбегается от середины к краям, вокруг линз — мягкое свечение
  const uRun = { value: 2 };
  for (const m of [white, red]) { m.customProgramCacheKey = () => 'run'; m.onBeforeCompile = (q) => { q.uniforms.uRun = uRun; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying float vZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvZ = abs(position.z);'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vZ; uniform float uRun;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= .06 + .94 * smoothstep(uRun, uRun - .16, vZ);'); }; }
  const halo = new THREE.SpriteMaterial({ map: tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(0.12, 'rgba(226,238,255,.5)'); r.addColorStop(0.4, 'rgba(190,215,255,.12)'); r.addColorStop(1, 'rgba(180,210,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const halos = (T.glow || []).map(([x, y, z, r, nx, nz]) => { const h = new THREE.Sprite(halo); h.position.set(x, y, z); h.scale.setScalar(r); h.renderOrder = 5; h.userData = { n: Math.atan2(nx, nz), r }; tilt.add(h); return h; });
  for (const k in T) if (T[k] && k !== 'glow' && k !== 'bow' && k !== 'sash') { const m = new THREE.Mesh(T[k], mats[k]); if (k === 'lens' || k === 'redLens') m.renderOrder = 3; tilt.add(m); }
  // колёса
  const spins = [], steers = [], dish = std({ color: 0x0b0c0e, roughness: 0.9 });
  for (const x of [WF, WR]) for (const s of [-1, 1]) {
    const st = new THREE.Group(), sp = new THREE.Group(); st.position.set(x, WY, s * (P.G.half(x) - 0.115));
    st.scale.set(WY / 0.375, WY / 0.375, s * 1.02);
    sp.add(new THREE.Mesh(P.w.tyre, rubber), new THREE.Mesh(P.w.rim, alloy), new THREE.Mesh(P.w.dish, dish), new THREE.Mesh(P.w.disc, steel), new THREE.Mesh(P.w.hub, pocket), new THREE.Mesh(P.w.back, pocket), new THREE.Mesh(P.w.spokes, alloy), new THREE.Mesh(P.w.nuts, chrome), new THREE.Mesh(P.w.cap, cal));
    const cl = new THREE.Mesh(P.w.cal, cal); cl.position.z = -0.012; st.add(sp, cl);
    car.add(st); spins.push(sp); if (x === WF) steers.push(st);
  }
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(6.3, 3.15), new THREE.MeshBasicMaterial({ map: P.shadow, transparent: true, opacity: shadow, depthWrite: false, toneMapped: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.002; car.add(sh);

  // глянцевый пол: машина рисуется вверх ногами в отдельную картинку, пол её показывает и гасит с расстоянием (на телефоне не нужно)
  const pool = mirror && !SMALL ? new THREE.WebGLRenderTarget(4, 4, { samples: 4, type: THREE.HalfFloatType }) : null; let floorM = null;
  if (pool) {
    floorM = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: pool.texture }, px: { value: new THREE.Vector2() }, a: { value: mirror } },
      vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 p; uniform sampler2D t; uniform vec2 px; uniform float a;
        void main(){ vec2 u = gl_FragCoord.xy / px; float d = length(max(abs(p) - vec2(${(S.HL - 0.15).toFixed(2)}, ${(S.HW - 0.12).toFixed(2)}), 0.));
          vec4 c = vec4(0.); float b = .0012 + .006 * d; for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) c += texture2D(t, u + vec2(float(i), float(j)) * b * .5); c /= 25.;
          gl_FragColor = vec4(c.a > .001 ? c.rgb / c.a : vec3(0.), c.a * a * exp(-1.7 * d) * smoothstep(0., .1, u.y)); #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`.replace('; #include', ';\n#include') }));
    floorM.rotation.x = -Math.PI / 2; floorM.position.y = 0.003; floorM.renderOrder = -1; car.add(floorM);
  }
  await breath();
  
  { const m = uni.uMatte.value; mPaint.color.copy(uni.uPaint.value); mPaint.roughness = mix(0.38, 0.62, m); mPaint.metalness = 0.2; mPaint.clearcoat = 1 - m; }
  scene.remove(car);
  car.traverse((o) => { if (o.isMesh && 'envMap' in o.material && !o.material.isMeshBasicMaterial) { o.material.envMap = env; o.material.fog = false; } });
  return { group: car, wheels: spins, wheelR: WY, white, red };
}
