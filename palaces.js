/* Акорда и Пирамида (Дворец мира и согласия): свои модели по фото настоящих, контуры — OpenStreetMap (ODbL).
   Каждая — одна сетка и один шейдер. Местные оси: x — вдоль фасада, z — вперёд (к Байтереку), y — вверх, метры.
   aK = (вид, координата вдоль стены, длина стены, стиль). */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function kit() {
  const pos = [], nor = [], kind = [], idx = [];
  const vert = (p, n, k, u = 0, L = 0, s = 0) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); kind.push(k, u, L, s); return pos.length / 3 - 1; };
  const e1 = V(0, 0, 0), e2 = V(0, 0, 0);
  const K = {
    // четырёхугольник против часовой стрелки, если смотреть снаружи; u растёт от a к b
    quad(a, b, c, d, k = 0, u0 = 0, u1 = 0, L = 0, s = 0, n0, n1) { const n = e1.subVectors(b, a).cross(e2.subVectors(d, a)).normalize().clone(), i = vert(a, n0 || n, k, u0, L, s); vert(b, n1 || n, k, u1, L, s); vert(c, n1 || n, k, u1, L, s); vert(d, n0 || n, k, u0, L, s); idx.push(i, i + 1, i + 2, i, i + 2, i + 3); },
    wall(ax, az, bx, bz, y0, y1, k = 0, s = 0) { const L = Math.hypot(bx - ax, bz - az); K.quad(V(ax, y0, az), V(bx, y0, bz), V(bx, y1, bz), V(ax, y1, az), k, 0, L, L, s); },
    box(x0, x1, z0, z1, y0, y1, k = 0, s = 0, top = 0) { K.wall(x0, z1, x1, z1, y0, y1, k, s); K.wall(x1, z1, x1, z0, y0, y1, k, s); K.wall(x1, z0, x0, z0, y0, y1, k, s); K.wall(x0, z0, x0, z1, y0, y1, k, s); K.quad(V(x0, y1, z1), V(x1, y1, z1), V(x1, y1, z0), V(x0, y1, z0), top); if (y0 > 0.5) K.quad(V(x0, y0, z0), V(x1, y0, z0), V(x1, y0, z1), V(x0, y0, z1), top); },
    // тело вращения вокруг (cx, cz); a0…a1 — дуга, 0 — вперёд; гладкое по кругу
    lathe(P, cx, cz, k = 0, seg = 32, s = 0, a0 = 0, a1 = TAU) {
      for (let i = 0; i < P.length - 1; i++) {
        const [r0, y0] = P[i], [r1, y1] = P[i + 1], q = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / q, ny = (r0 - r1) / q, L = Math.max(r0, r1) * (a1 - a0);
        for (let j = 0; j < seg; j++) { const a = a0 + (a1 - a0) * j / seg, b = a0 + (a1 - a0) * (j + 1) / seg, at = (r, y, t) => V(cx + Math.sin(t) * r, y, cz + Math.cos(t) * r); K.quad(at(r0, y0, a), at(r0, y0, b), at(r1, y1, b), at(r1, y1, a), k, j / seg * L, (j + 1) / seg * L, L, s, V(Math.sin(a) * nr, ny, Math.cos(a) * nr), V(Math.sin(b) * nr, ny, Math.cos(b) * nr)); }
      }
    },
    vert, idx,
    mesh(shader, fs) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(kind, 4)); g.setIndex(idx);
      return new THREE.Mesh(g, shader('attribute vec4 aK; varying vec4 vK; varying vec3 w, l, vN, vM; void main(){ vK = aK; l = position; vN = normal; vM = mat3(modelMatrix) * normal; vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }', HEAD + fs, { side: THREE.DoubleSide }));
    },
  };
  return K;
}
// общее: сглаженные линии и прямоугольники, свет огонька и рассвета
const HEAD = `varying vec4 vK; varying vec3 w, l, vN, vM;
  const vec3 WARM = vec3(1., .82, .57);
  float bx(float x, float a, float b){ float f = fwidth(x) * .75 + 1e-4; return smoothstep(a - f, a + f, x) * (1. - smoothstep(b - f, b + f, x)); }
  float ln(float d, float t){ float f = fwidth(d) + 1e-4; return (1. - smoothstep(t, t + f, d)) * clamp(t * 2.5 / f, 0., 1.); }
  vec3 extra(vec3 M, vec3 alb){ vec3 e = uEmber - w; float ed = length(e); return alb * (vec3(1., .44, .13) * max(dot(M, e / ed) * .7 + .3, 0.) * uEmberI * 1.1 / (1. + ed * ed / 1500.) + uDawn * (vec3(.10, .085, .095) + vec3(.42, .21, .12) * max(dot(M, vec3(.93, .12, .35)), 0.))); }
`;
const place = (m, x, n) => { m.position.set(x, 0, -n); m.rotation.y = Math.atan2(-0.9715, -0.2371); m.updateMatrixWorld(true); m.matrixAutoUpdate = false; return m; };

/* ================= Акорда =================
   Виды: 0 камень, 1 фасад, 2 купол, 3 золото, 4 ёлка, 5 площадь, 6 флаг, 7 светлый свод */
export function buildAkorda(shader) {
  const K = kit(), H = Math.PI / 2;
  const WX = [26.5, 51.5], WZ = [-28.5, 32.4], CZ = [-17, 24.3], BOW = 23.2, R = 15.3;
  // площадь перед входом, ступени и терраса
  K.quad(V(-64, 0.15, 86), V(64, 0.15, 86), V(64, 0.15, -44), V(-64, 0.15, -44), 5);
  K.box(-56, 56, -33, 37, 0, 0.9); K.lathe([[24, 0], [24, 0.5], [22, 0.5], [22, 1], [20, 1], [20, 1.5], [0, 1.5]], 0, BOW, 0, 40, 0, -H, H);
  // крылья
  for (const s of [-1, 1]) {
    const x0 = Math.min(s * WX[0], s * WX[1]), x1 = Math.max(s * WX[0], s * WX[1]), ledge = (y0, y1, o) => K.box(x0 - o, x1 + o, WZ[0] - o, WZ[1] + o, y0, y1);
    K.box(x0, x1, WZ[0], WZ[1], 0.9, 29.6, 1, 0); ledge(0.9, 1.9, 0.35); ledge(10.6, 11.5, 0.45); ledge(22.6, 23.4, 0.4); ledge(23.4, 24.3, 0.7); ledge(28.2, 28.9, 0.6); ledge(28.9, 29.7, 1.3);
    K.box(x0 + 0.2, x1 - 0.2, WZ[0] + 0.2, WZ[1] - 0.2, 29.7, 32.6, 1, 5); K.box(x0, x1, WZ[0], WZ[1], 32.6, 33.1);
    // пилястры на переднем и боковом фасадах
    const n = 7, p = 25 / n; for (let i = 1; i < n; i++) for (const z of [WZ[1]]) { K.box(x0 + i * p - 0.42, x0 + i * p + 0.42, z - 0.1, z + 0.3, 11.5, 22.6); K.box(x0 + i * p - 0.5, x0 + i * p + 0.5, z - 0.1, z + 0.35, 1.9, 10.6); }
    const X = s > 0 ? x1 : x0, m = 17, q = (WZ[1] - WZ[0]) / m; for (let i = 1; i < m; i++) { const z = WZ[0] + i * q; K.box(Math.min(X, X + s * 0.3), Math.max(X, X + s * 0.3), z - 0.42, z + 0.42, 11.5, 22.6); }
  }
  // средний корпус и ниши между портиком и крыльями
  K.box(-WX[0], WX[0], CZ[0], CZ[1], 0.9, 33, 1, 2); K.box(-WX[0], WX[0], CZ[0] - 0.4, CZ[1] + 0.4, 10.7, 11.4); K.box(-WX[0], WX[0], CZ[0] - 0.5, CZ[1] + 0.5, 22.6, 24.3); K.box(-WX[0], WX[0], CZ[0] - 0.8, CZ[1] + 0.8, 28.3, 29.5); K.box(-WX[0], WX[0], CZ[0] - 0.4, CZ[1] + 0.4, 32.8, 33.5);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * (16.4 + i * 3.35); K.box(x - 0.5, x + 0.5, CZ[1] - 0.1, CZ[1] + 0.5, 1.5, 22.6); }
  K.box(-36.5, 36.5, -14, 18.5, 29.7, 35.8); K.box(-37, 37, -14.5, 19, 35.8, 36.4);
  // полукруглый портик: стекло, колонны, антаблемент, барабан с гербом
  K.lathe([[12, 1.5], [12, 22.8]], 0, BOW, 1, 36, 4, -H, H);
  for (let i = 0; i < 8; i++) { const a = (i - 3.5) * 0.415, x = Math.sin(a) * 14.6, z = BOW + Math.cos(a) * 14.6; K.lathe([[1.15, 1.5], [1.15, 2.1], [0.92, 2.5], [0.8, 21.2], [1.0, 21.5], [1.25, 22.2], [1.25, 22.7]], x, z, 0, 12); }
  K.lathe([[0, 22.6], [15.5, 22.6], [15.5, 23.5], [16, 23.6], [16, 24.3], [R, 24.4]], 0, BOW, 7, 44, 0, -H, H); K.lathe([[R, 24.4], [R, 28.2]], 0, BOW, 1, 44, 3, -H, H); K.lathe([[R, 28.2], [15.9, 28.4], [16.5, 29.1], [16.5, 29.6], [R, 29.8]], 0, BOW, 0, 44, 0, -H, H);
  K.lathe([[R, 29.8], [R, 33.7]], 0, BOW, 1, 44, 3, -H, H); K.lathe([[R, 33.7], [16, 34], [16.2, 34.8], [0, 35.2]], 0, BOW, 0, 44, 0, -H, H);
  K.lathe([[1.5, -0.25], [1.5, 0.25], [1.2, 0.4], [0, 0.45]], 0, 0, 3, 20);   // герб, на место встаёт в конце
  // основание купола, купол, фонарь и шпиль
  const D = 3.6; K.lathe([[16.4, 34.6], [16.4, 36.6], [16, 36.8], [15.4, 37.7], [13.6, 38.5]], 0, D, 7, 56);
  K.lathe(Array.from({ length: 23 }, (_, i) => { const t = i / 22 * 1.36; return [13 * Math.cos(t), 38.4 + 12.9 * Math.sin(t)]; }), 0, D, 2, 72);
  K.lathe([[2.7, 50.8], [2.45, 51.4], [2.45, 53.3], [2.95, 53.8], [2.95, 55.1], [1.2, 55.2]], 0, D, 7, 24);
  { const B = [[1.45, 55], [1.35, 59.5], [1.0, 60.6], [0.8, 64], [0.09, 80]]; for (let i = 0; i < B.length - 1; i++) for (let j = 0; j < 4; j++) { const c = (r, y, a) => V(Math.sin(a) * r * 1.3, y, D + Math.cos(a) * r * 1.3), a = j * H + H / 2, b = a + H; K.quad(c(B[i][0], B[i][1], a), c(B[i][0], B[i][1], b), c(B[i + 1][0], B[i + 1][1], b), c(B[i + 1][0], B[i + 1][1], a), 3); } }
  // флаг и ели
  K.box(-3.05, -2.95, 37.2, 37.3, 35, 43.5); K.quad(V(-2.95, 41.2, 37.25), V(0.7, 41, 37.6), V(0.7, 43, 37.6), V(-2.95, 43.3, 37.25), 6);
  for (let i = 0; i < 26; i++) { const x = (i - 12.5) * 4.3, r = 1.5 + ((i * 7) % 5) * 0.13, h = 6 + ((i * 11) % 7) * 0.5; if (Math.abs(x) < 9) continue; K.lathe([[r, 0.8], [r * 0.62, h * 0.5], [0, h]], x, 46 + ((i * 5) % 3) * 0.7, 4, 7); }

  const m = K.mesh(shader, `
    void main(){
      vec3 N = normalize(vN), M = normalize(vM), V = normalize(uCam - w); if (dot(M, V) < 0.) { M = -M; N = -N; }
      float h = l.y, k = vK.x, wall = 1. - abs(N.y); vec3 c, stone = vec3(.80, .755, .67);
      // подсветка: прожекторы у земли и линии света на карнизах
      float f = .13 + .62 * exp(-max(h - 1., 0.) / 10.) + .30 * step(11.4, h) * exp(-max(h - 11.4, 0.) / 5.) + .62 * step(24.2, h) * exp(-max(h - 24.2, 0.) / 3.6) + .42 * step(29.6, h) * exp(-max(h - 29.6, 0.) / 4.);
      f *= mix(.16, 1., wall) * (.62 + .38 * max(N.z, 0.) + .16 * N.x); if (N.y < -.5) f = .85;
      vec3 light = WARM * f * 1.25 + vec3(.028, .034, .052);
      if (k < .5) c = stone * light;
      else if (k < 1.5) {
        float u = vK.y, L = vK.z, s = vK.w, n = max(floor(L / 3.57 + .5), 1.), p = L / n, id = floor(u / p), x = (u / p - id - .5) * p, ax = abs(x);
        if (s > 4.5) { float g = bx(abs(fract(u * 1.6) - .5), .0, .24) * bx(h, 30.1, 32.1) * step(1.5, abs(fract(u / 8.3) - .5) * 16.6); c = stone * light * (1. - .72 * g); }
        else {
          float corner = s < .5 ? 1. - step(p, u) * step(u, L - p) : 0., win = 0., row = 0.;
          if (s < .5) { win = bx(ax, -1., .98) * (bx(h, 25.2, 27.7) + (1. - corner) * (bx(h, 12.5, 15.) + bx(h, 17.9, 21.) + bx(h, 2.7, 9.8))); }
          else if (s < 2.5) win = bx(ax, -1., p * .5 - .55) * (bx(h, 1.9, 10.4) + bx(h, 11.7, 22.4)) + bx(ax, -1., 1.) * (bx(h, 25.2, 27.7) + bx(h, 30.3, 32.3));
          else if (s < 3.5) win = bx(ax, -1., .85) * bx(h, 25.1, 27.7) + bx(h, 30.5, 32.9) * bx(abs(u - L * .5), 2.2, 13.5);
          else win = bx(h, 1.6, 10.6) + bx(h, 11.8, 22.5);
          row = floor(h / 4.6); float big = step(1.5, s), r = hash(vec2(id + s * 17. + floor(L), row)), g = hash(vec2(id * 3.1 + 9., row + floor(L)));
          float mull = max(ln(abs(fract(u / 1.2) - .5) * 1.2, .06), ln(abs(fract(h / 1.9) - .5) * 1.9, .06));
          vec3 lit = mix(vec3(1., .66, .32), vec3(1., .84, .58), g) * (.38 + .55 * r), dark = vec3(.018, .045, .062) + skyCol(reflect(-V, M)) * .5;
          vec3 gl = mix(dark, lit, step(mix(.52, .30, big), r)); if (s > 3.5) gl = vec3(1., .72, .40) * (.50 + .35 * hash(vec2(floor(u / 1.2), floor(h / 1.9)))) * (.75 + .25 * exp(-max(h - 12., 0.) / 6.));
          gl *= 1. - .6 * mull;
          float rust = corner * ln(abs(fract(h / .95) - .5) * .95 - .02, .03) * step(h, 28.) ;
          c = mix(stone * light * (1. - .28 * rust) * (1. - .16 * step(p * .5 - .62, ax) * (1. - big) * step(h, 22.6)), gl, clamp(win, 0., 1.));
        }
      } else if (k < 2.5) {
        // купол: бирюзово-синяя плитка, 12 золотых рёбер и лента орнамента
        float a = atan(l.x, l.z - 3.6) / 6.2832 * 12., t = clamp((h - 38.4) / 12.9, 0., 1.), rr = 13. * sqrt(max(1. - t * t, 0.)), arc = (fract(a) - .5) * rr * .5236;
        float rib = bx(abs(arc), -1., mix(.52, .26, t)), el = asin(t) * 13.; vec2 d = vec2(a * 6., el / 1.12); d = vec2(d.x + d.y, d.x - d.y) * .5; vec2 id = floor(d); float seam = max(ln(abs(fract(d.x) - .5) * 1. - .47, .02), 0.);
        float dots = bx(abs(fract(a * 4.) - .5) * rr * .131 + abs(el - 2.6), -1., .62), hh = hash(id);
        vec3 r = reflect(-V, M); float up = .35 + .95 * exp(-t * 2.3), fr = pow(1. - max(dot(M, V), 0.), 3.);
        vec3 tile = vec3(.045, .27, .62) * (.72 + .45 * hh) * up * 1.05 + vec3(.25, .45, .7) * fr * .22 + vec3(.8, .9, 1.) * pow(max(dot(r, normalize(vec3(-.8, .45, .1))), 0.), 24.) * .30;
        vec3 au = vec3(1., .66, .24) * (up * .85 + .15) ; c = mix(tile * (1. - .3 * seam), au, clamp(max(rib, dots), 0., 1.));
      } else if (k < 3.5) { vec3 r = reflect(-V, M); c = vec3(1., .63, .22) * (.30 + .75 * exp(-max(h - 55., 0.) / 13.) * (.55 + .45 * abs(N.x)) + .8 * pow(max(dot(r, normalize(vec3(-.7, .3, .4))), 0.), 6.));
        if (h < 34.) { vec2 q = vec2(l.x, h - 31.7); float d = length(q), ray = .5 + .5 * sin(atan(q.y, q.x) * 16.); c = mix(vec3(.10, .32, .55), vec3(1., .66, .24), max(max(bx(d, 1.22, 1.9), bx(d, -1., .42)), bx(d, .5, 1.1) * step(.5, ray))) * .75; } }
      else if (k < 4.5) c = vec3(.012, .030, .018) + vec3(.09, .10, .045) * exp(-h / 2.6) + vec3(.05, .045, .02) * max(-N.z, 0.);
      else if (k < 5.5) {
        // площадь: плиты, орнаментальная дорожка и фонари
        vec2 q = l.xz; float slab = max(ln(abs(fract(q.x / 4.) - .5) * 4. - .0, .08), ln(abs(fract(q.y / 4.) - .5) * 4., .08)), walk = bx(abs(q.x), -1., 9.), dia = ln(abs(abs(fract(q.y / 12.) - .5) * 12. + abs(q.x) - 5.), .28) * walk;
        vec2 g = vec2(abs(q.x) - 14., mod(q.y - 38., 12.) - 6.); float lamp = step(37., q.y) * exp(-dot(g, g) / 9.), wash = exp(-max(length(max(abs(q - vec2(0., 4.)) - vec2(54., 34.), 0.)), 0.) / 7.);
        c = mix(vec3(.026, .024, .025), vec3(.052, .040, .036), walk) * (1. - .35 * slab) + vec3(.10, .075, .05) * dia + WARM * (.10 * wash + .55 * lamp); float edge = smoothstep(64., 52., abs(q.x)) * smoothstep(86., 74., q.y) * smoothstep(-44., -34., q.y); c = mix(earth(w), c + extra(M, vec3(.07, .06, .055)), edge);
      } else if (k < 6.5) { float d = length(l.xy - vec2(-1.1, 42.15)); c = mix(vec3(.02, .40, .48), vec3(1., .78, .20), 1. - smoothstep(.50, .62, d)); } else c = vec3(.84, .80, .73) * (WARM * (.30 + .75 * exp(-abs(h - 34.6) / 3.) + .6 * exp(-abs(h - 53.) / 2.) + .5 * step(h, 25.) ) * (N.y < -.5 ? .9 : 1.) + vec3(.03));
      if (k < 4.5) c += extra(M, k < 1.5 ? stone : k < 2.5 ? vec3(.1, .35, .6) : vec3(.6, .4, .2));
      gl_FragColor = vec4(fogged(c, w), 1.); }//end`);
  // герб — диск на барабане: сделан лежачим у начала координат, ставим его лицом вперёд
  { const p = m.geometry.attributes.position, q = m.geometry.attributes.normal, k = m.geometry.attributes.aK; for (let i = 0; i < p.count; i++) if (k.getX(i) === 3 && p.getY(i) < 0.5) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = q.getX(i), b = q.getY(i), c = q.getZ(i); p.setXYZ(i, x, 31.7 - z, BOW + R + 0.25 + y); q.setXYZ(i, a, -c, b); } }
  return place(m, 104, 1202);
}

/* ================= Пирамида =================
   Пять рядов больших треугольников: два верхних — витраж, ниже — светлый гранит со стальными поясами. */
export function buildPyramid(shader) {
  const K = kit(), HB = 30.8, HH = 62, Y = 14;
  // холм: скруглённый квадрат, полого сходит к земле
  const sq = (r, a) => { const s = Math.sin(a), c = Math.cos(a), e = 5; const m = Math.pow(Math.pow(Math.abs(s), e) + Math.pow(Math.abs(c), e), -1 / e); return [s * m * r, c * m * r]; };
  const PR = [[84, 0], [78, 1.2], [70, 4.2], [60, 8.6], [51, 12.2], [44, 13.7], [38, 14], [0.01, 14]], S = 48;
  for (let i = 0; i < PR.length - 1; i++) for (let j = 0; j < S; j++) { const a = j / S * TAU, b = (j + 1) / S * TAU, at = (q, t) => { const [x, z] = sq(q[0], t); return V(x, q[1], z); }; K.quad(at(PR[i], a), at(PR[i], b), at(PR[i + 1], b), at(PR[i + 1], a), 1); }
  // лестница с каскадом к входу и портал — на оси Акорды; с обратной стороны такой же вход
  for (const s of [1, -1]) {
    const T = PR.slice(0, 6).reverse(), hw = 9; for (let i = 0; i < T.length - 1; i++) { const [r0, y0] = T[i + 1], [r1, y1] = T[i], z = (r) => s * r; const P = [V(-hw * s, y0 + 0.35, z(r0)), V(hw * s, y0 + 0.35, z(r0)), V(hw * s, y1 + 0.35, z(r1)), V(-hw * s, y1 + 0.35, z(r1))]; K.quad(...P, 2, -hw, hw, 0, s); }
    const z = (v) => s * v, b = (x0, x1, a, c, y0, y1, k) => K.box(x0, x1, Math.min(z(a), z(c)), Math.max(z(a), z(c)), y0, y1, k, 0, 4); b(-9.5, 9.5, 29, 40, Y - 0.2, Y + 4.6, 3); b(-10.3, 10.3, 28.8, 41, Y + 4.6, Y + 5.6, 4);
  }
  K.box(-HB - 0.7, HB + 0.7, -HB - 0.7, HB + 0.7, Y - 0.2, Y + 0.7, 4, 0, 4);
  // четыре грани; aK.y — вдоль основания, высота берётся из l.y
  for (let j = 0; j < 4; j++) { const a = j * Math.PI / 2, rot = (x, y, z) => V(x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)), A = rot(-HB, Y + 0.4, HB), B = rot(HB, Y + 0.4, HB), C = V(0, Y + HH, 0), n = B.clone().sub(A).cross(C.clone().sub(A)).normalize(), i = K.vert(A, n, 0, -HB, 0, j); K.vert(B, n, 0, HB, 0, j); K.vert(C, n, 0, 0, 0, j); K.idx.push(i, i + 1, i + 2); }
  // прожекторы у подножия
  for (let j = 0; j < 4; j++) for (let i = -2; i <= 2; i++) { const a = j * Math.PI / 2, x = i * 13, z = 35.5, X = x * Math.cos(a) + z * Math.sin(a), Z = -x * Math.sin(a) + z * Math.cos(a); if (j % 2 === 0 && i === 0) continue; K.box(X - 0.35, X + 0.35, Z - 0.35, Z + 0.35, Y, Y + 1.1, 5, 0, 5); }

  const m = K.mesh(shader, `
    // голубь: два крыла и тело — светлое пятно на витраже
    float dove(vec2 p){ p.y += abs(p.x) * -.55; float wing = 1. - smoothstep(.0, .12, abs(p.y) - .10 * (1. - smoothstep(.0, .5, abs(p.x)))); return wing * step(abs(p.x), .5); }
    void main(){
      vec3 N = normalize(vN), M = normalize(vM), V = normalize(uCam - w); if (dot(M, V) < 0.) M = -M;
      float k = vK.x, h = l.y - ${Y.toFixed(1)}; vec3 c, alb = vec3(.70, .66, .60);
      if (k < .5) {
        float v = (${HH.toFixed(1)} - h) / 12.4, s = vK.y / 12.32; float a = s + v * .5, b = v * .5 - s;
        float dh = abs(fract(v + .5) - .5) * 13.85, da = abs(fract(a + .5) - .5) * 11.2, db = abs(fract(b + .5) - .5) * 11.2, rib = max(max(ln(dh, .42), ln(da, .42)), ln(db, .42)); if (v > 4.97) rib = max(rib, .8);
        vec2 id = floor(vec2(a, b)); float upr = step(fract(a) + fract(b), 1.);
        vec2 ta = vec2(a, b) * 11., ti = floor(ta); float tu = step(fract(ta.x) + fract(ta.y), 1.), th = hash(ti + tu * 31. + vK.w * 7.), px = max(fwidth(ta.x), fwidth(ta.y));
        float tl = max(max(ln(abs(fract(ta.x + .5) - .5), .035), ln(abs(fract(ta.y + .5) - .5), .035)), ln(abs(fract(ta.x + ta.y + .5) - .5), .035));
        // прожекторы снизу: у каждого своё пятно, выше свет слабеет
        float spot = .72 + .28 * cos(vK.y / 13. * 6.2832), up = 1. / (1. + pow(h / 24., 2.)), face = .78 + .22 * N.z + .14 * N.x;
        vec3 light = (WARM * up * mix(spot, 1., smoothstep(4., 26., h)) * 1.12 + WARM * .17) * face + vec3(.022, .028, .044);
        c = alb * (.86 + .24 * th * (1. - smoothstep(.4, 1., px))) * light * (1. - .30 * tl);
        // ромбы-окна в нижнем ряду
        float s0 = abs(s), q = min(min(s0, abs(s0 - .5)), min(abs(s0 - 1.5), abs(s0 - 2.))), dm = q * 12.32 / .95 + abs(h - 5.2) / 2.1, f = fwidth(dm); c = mix(c, vec3(.035, .15, .62) * (.7 + .45 * hash(vec2(floor(s * 2. + .5), vK.w))), 1. - smoothstep(1. - f, 1. + f, dm));
        // витраж: внутри горит свет, у вершины золото, ниже синева и голуби
        float glass = 1. - smoothstep(1.98, 2.02, v);
        if (glass > .001) {
          vec2 gp = vec2(s * 5.2, v * 4.6), gi = floor(gp), gf = fract(gp) - .5; float g1 = hash(gi + vK.w * 5.), fly = dove((gf + (vec2(g1, hash(gi + 4.)) - .5) * .35) * mix(1.15, 1.7, hash(gi + 2.))) * step(.36, g1);
          vec3 blue = mix(vec3(.03, .16, .62), vec3(.12, .46, 1.), hash(ti + 3.) * .6 + .25 * sin(s * 5. + v * 3.) + .2), gold = vec3(1., .62, .16); float up2 = smoothstep(1.15, .15, v + .25 * sin(s * 9.));
          vec3 g = mix(blue, gold, up2) * (.62 + .35 * th) + vec3(.75, .88, 1.) * fly * .55 * (1. - up2 * .5); g *= (.85 + .25 * sin(uTime * .5 + s * 2. + v)) ; c = mix(c, g * (1. - .45 * tl), glass);
        }
        c = mix(c, vec3(.80, .79, .77) * (light * 1.15 + .05) + vec3(.02, .06, .16) * glass, rib);
      } else if (k < 1.5) { float r = max(abs(l.x), abs(l.z)); c = vec3(.011, .024, .013) * (1. + .12 * sin(l.x * .21) * sin(l.z * .17)) + WARM * vec3(.8, 1., .6) * (.16 * exp(-max(r - 31., 0.) / 7.) + .012); float e = smoothstep(84., 66., length(l.xz) * .5 + r * .5); c = mix(earth(w), c + extra(M, vec3(.10, .12, .07)), e); }
      else if (k < 2.5) {
        // каскад: ступени, по центру вода, вдоль бортов огни
        float x = abs(vK.y), st = ln(abs(fract(l.y / .62) - .5) * .62, .07), wat = bx(x, -1., 2.2), side = bx(x, 8.2, 9.); c = vec3(.075, .068, .062) * (1. - .5 * st) + vec3(.05, .20, .42) * wat * (.55 + .45 * sin(l.y * 9. + uTime * 5.)) + WARM * side * .22 + WARM * .55 * exp(-pow((x - 7.4) / .5, 2.)) * smoothstep(.72, 1., cos(l.z * 1.05)); }
      else if (k < 3.5) { float f = step(.6, abs(N.z)); c = alb * WARM * .20 + f * bx(abs(l.x), -1., 7.6) * bx(h, .2, 3.7) * vec3(1., .72, .40) * (.75 - .55 * ln(abs(fract(l.x / 2.2) - .5) * 2.2, .1)); }
      else if (k < 4.5) c = alb * (WARM * mix(.30, .13, step(.5, N.y)) + .02); else c = vec3(1.6, 1.15, .65);
      if (k < .5 || (k > 1.5 && k < 4.5)) c += extra(M, k < .5 || k > 2.5 ? alb : vec3(.10, .12, .07));
      gl_FragColor = vec4(fogged(c, w), 1.); }//end`);
  return place(m, 1285, 911);
}
