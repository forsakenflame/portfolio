/* Достопримечательности Астаны: модели из проекта Astra (static/js/landmarks.js), здесь — только те, что видны в полёте.
   Контуры — © участники OpenStreetMap (ODbL). Байтерек — отдельно, в baiterek.js. Собирает portfolio-tools/landmarks.py */
import * as THREE from 'three';
const PI = Math.PI;
const DATA = {"khanBase":[[94.9,5.4],[93.4,-0.9],[84.4,-15.1],[71.3,-27.3],[54,-39.6],[36.8,-47.1],[19.2,-51.2],[-2.2,-52.6],[-21.3,-51.5],[-37,-47.4],[-50.5,-41.5],[-63.3,-34.8],[-76.8,-22.9],[-88.4,-6.5],[-96.2,12.9],[-99.2,34.1],[-96.2,55.7],[-88,75.4],[-74.9,92.5],[-57.7,105.5],[-37.8,113.7],[-16.8,116.7],[1.9,115.2],[21.8,111.1],[50.3,96.6],[64.5,84.7],[78.8,67.2],[87,52.3],[91.9,41.9],[95.6,28.9],[96.7,14.7]],"parts":{"abu":[[8,0,[[8.2,76.7],[-5.3,24.6],[30.3,15.6],[43.8,67.4],[77.2,58.8],[60.3,-5.2],[100.4,-15.6],[82.4,-85.3],[20.6,-69.2],[14.2,-94.9],[-0.4,-93.1],[-15,-90.1],[-29.3,-86],[-43.1,-80],[-35.6,-50.6],[-97.8,-34.6],[-92.2,-13.8],[-63,-20.5],[-34.9,87.5]]],[52,0,[[-64.1,95.3],[-34.9,87.5],[-51.7,22.3],[-81.4,29.4]]],[5,0,[[-105.3,-64],[-97.8,-34.6],[-35.6,-50.6],[-43.1,-80]]],[103,0,[[80.2,-10.4],[96.7,54],[116.9,48.8],[100.4,-15.6]]],[107,0,[[80.2,-10.4],[60.3,-5.2],[77.2,58.8],[96.7,54]]],[41,0,[[-92.2,-13.8],[-81.4,29.4],[-51.7,22.3],[-63,-20.5]]],[382,0,[[4.9,63.7],[40.5,54.4],[33.7,28.7],[-1.9,37.6]]],[99,0,[[16.5,-85.3],[78.3,-100.9],[75.7,-110.6],[14.2,-94.9]]],[92,0,[[18.3,-78.9],[20.6,-69.2],[82.4,-85.3],[79.8,-94.6]]],[77,0,[[-1.9,37.6],[33.7,28.7],[30.3,15.6],[-5.3,24.6]]],[169,0,[[4.9,63.7],[8.2,76.7],[43.8,67.4],[40.5,54.4]]],[110,0,[[18.3,-78.9],[79.8,-94.6],[78.3,-100.9],[16.5,-85.3]]],[5,0,[[-67.5,-91.6],[-66,-86.4],[-57.7,-88.6],[-58.9,-93.8]]]]}};
function makePalette() {
  const T = THREE;
  const NAVY = new T.Color(0x182a4a);
  const tone = (hex, k) => new T.Color(hex).lerp(NAVY, k);
  const P = (o) => {
    const m = Object.assign({ side: T.DoubleSide }, o);
    const k = m.tone === undefined ? 0.4 : m.tone;
    const glow = m.glow === true;
    delete m.tone;
    delete m.glow;
    if (m.color !== undefined) m.color = tone(m.color, k);
    if (m.emissive !== undefined) m.emissive = glow ? tone(m.emissive, k).multiplyScalar(0.8) : tone(m.emissive, 0.2).multiplyScalar(0.6);
    return new T.MeshPhongMaterial(m);
  };
  return {
    stone:      P({ color: 0xaebdd3, emissive: 0x0a1424, shininess: 18 }),
    stoneDark:  P({ color: 0x16243d, emissive: 0x060b14, shininess: 10 }),
    travertine: P({ color: 0xb9b2a6, emissive: 0x15110a, shininess: 25 }),
    earth:      P({ color: 0x12342d, emissive: 0x04100c, shininess: 4 }),
    white:      P({ color: 0xc9d6ea, emissive: 0x0e1a30, shininess: 45, specular: 0x6f84a8 }),
    gold:       P({ color: 0xc9a24f, emissive: 0x3a2806, shininess: 110, specular: 0xd9c08a }),
    domeBlue:   P({ color: 0x2e6fc4, emissive: 0x0a2448, shininess: 80, specular: 0x8fb4e6 }),
    pearl:      P({ color: 0xb8cdee, emissive: 0x142e58, shininess: 90, specular: 0xcfe0ff }),
    glass:      P({ color: 0x6fb8e6, emissive: 0x0a2f4a, transparent: true, opacity: 0.36, shininess: 100, depthWrite: false }),
    glassDeep:  P({ color: 0x3b8fd8, emissive: 0x082b50, transparent: true, opacity: 0.55, shininess: 100, depthWrite: false }),
    tent:       P({ color: 0xb4d6f0, emissive: 0x154a72, transparent: true, opacity: 0.3, shininess: 80, depthWrite: false }),
    warm:       P({ color: 0xffd7a0, emissive: 0xcf8a3d, transparent: true, opacity: 0.09, depthWrite: false }),
    facet:      P({ color: 0x5fb8e8, emissive: 0x0a3050, transparent: true, opacity: 0.42, shininess: 110, flatShading: true, depthWrite: false }),
    stained:    P({ color: 0xe0a050, emissive: 0xb86d1f, transparent: true, opacity: 0.7, shininess: 70, depthWrite: false }),
    violetGlow: P({ color: 0xb68bff, emissive: 0x7a4bd6, tone: 0.3, glow: true }),
    cyanGlow:   P({ color: 0x52d6ff, emissive: 0x52d6ff, tone: 0.25, glow: true }),
    holoFill:   P({ color: 0x6fd0ff, emissive: 0x0a3050, transparent: true, opacity: 0.15, shininess: 60, depthWrite: false, tone: 0.3 }),
    holoGold:   P({ color: 0xc9a24f, emissive: 0x3a2806, transparent: true, opacity: 0.22, shininess: 60, depthWrite: false }),
    mask:       P({ colorWrite: false }),
    lineCyan:   new T.LineBasicMaterial({ color: 0x52d6ff, transparent: true, opacity: 0.4 }),
    lineWhite:  new T.LineBasicMaterial({ color: 0xb8d4f0, transparent: true, opacity: 0.38 }),
    lineGold:   new T.LineBasicMaterial({ color: 0xc9a24f, transparent: true, opacity: 0.6 }),
    lineHolo:   new T.LineBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.55 }),
    lineAmber:  new T.LineBasicMaterial({ color: 0xffb35c, transparent: true, opacity: 0.75 }),
    amberGlow:  P({ color: 0xffa24d, emissive: 0xffa24d, tone: 0.2, glow: true }),
  };
}

function mk(g, geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x || 0, y || 0, z || 0);
  g.add(m);
  return m;
}
const cyl = (g, mat, rt, rb, h, x, y, z, seg) => mk(g, new THREE.CylinderGeometry(rt, rb, h, seg || 40), mat, x, y + h / 2, z);
const box = (g, mat, w, h, d, x, y, z) => mk(g, new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z);
const dome = (g, mat, r, x, y, z, sy) => {
  const m = mk(g, new THREE.SphereGeometry(r, 48, 24, 0, PI * 2, 0, PI / 2), mat, x, y, z);
  m.scale.y = sy || 1;
  return m;
};
const ring = (g, mat, r, tube, x, y, z) => {
  const m = mk(g, new THREE.TorusGeometry(r, tube, 8, 96), mat, x, y, z);
  m.rotation.x = PI / 2;
  return m;
};
function line(g, mat, pts) {
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
  g.add(l);
  return l;
}
const finish = (g) => g;
const outline = (g, mat, pts, y) =>
  line(g, mat, pts.concat([pts[0]]).map(([x, v]) => new THREE.Vector3(x, y, -v)));
function resample(ring, n) {
  const pts = ring.concat([ring[0]]), len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = len[len.length - 1], out = [];
  for (let k = 0, j = 1; k < n; k++) {
    const d = (k / n) * total;
    while (len[j] < d) j++;
    const t = (d - len[j - 1]) / (len[j] - len[j - 1] || 1);
    out.push([pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * t, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * t]);
  }
  return out;
}
function footprint(g, mat, pts, h, y) {
  const T = THREE, s = new T.Shape();
  pts.forEach(([x, v], i) => (i ? s.lineTo(x, v) : s.moveTo(x, v)));
  const geo = new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false });
  geo.rotateX(-PI / 2);
  return mk(g, geo, mat, 0, y || 0, 0);
}
function partsOf(key) { return (DATA.parts && DATA.parts[key]) || []; }
function addParts(g, mat, parts, minH, cap) {
  parts.forEach(([h, h0, ring]) => {
    const top = Math.min(Math.max(h, minH || 0), cap || 1e9);
    if (top - h0 > 0.5) footprint(g, mat, ring, top - h0, h0);
  });
}
function centroid(ring) {
  let x = 0, y = 0;
  ring.forEach((q) => { x += q[0]; y += q[1]; });
  return [x / ring.length, y / ring.length];
}
function scaleRing(ring, k) {
  const [cx, cy] = centroid(ring);
  return ring.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
}
function buildKhanShatyr(P) {
  const T = THREE, g = new T.Group();
  const base = resample(DATA.khanBase || [[100, 0], [0, 100], [-100, 0], [0, -100]], 96), N = base.length, M = 40, H = 150;
  let bx = 0, by = 0;
  base.forEach(([x, y]) => { bx += x; by += y; });
  bx /= N; by /= N;
  const ax = -20.5, ay = 46;                                   // вершина
  const at = (i, t, shrink) => {                               // точка мембраны: от основания к вершине, бока слегка вогнуты
    const s = Math.pow(1 - t, 1.12) * (shrink || 1), cx = bx + (ax - bx) * t, cy = by + (ay - by) * t;
    return [cx + (base[i][0] - bx) * s, H * t, -(cy + (base[i][1] - by) * s)];
  };
  function membrane(mat, shrink, hScale) {
    const pos = [], idx = [];
    for (let j = 0; j <= M; j++) for (let i = 0; i < N; i++) {
      const p = at(i, (j / M) * 0.985, shrink);
      pos.push(p[0], p[1] * (hScale || 1), p[2]);
    }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
      const a = j * N + i, b = j * N + ((i + 1) % N), c = a + N, d = b + N;
      idx.push(a, b, d, a, d, c);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return mk(g, geo, mat, 0, 0, 0);
  }
  membrane(P.tent);
  membrane(P.warm, 0.95, 0.97);                                // тёплый свет изнутри
  for (let i = 0; i < N; i += 4) {                             // тросы-меридианы от основания к игле
    const pts = [];
    for (let j = 0; j <= M; j += 2) { const p = at(i, (j / M) * 0.985); pts.push(new T.Vector3(p[0], p[1], p[2])); }
    line(g, P.lineWhite, pts);
  }
  [0.12, 0.27, 0.43, 0.6, 0.76].forEach((t) => {               // кольцевые тросы
    const pts = [];
    for (let i = 0; i <= N; i++) { const p = at(i % N, t); pts.push(new T.Vector3(p[0], p[1], p[2])); }
    line(g, P.lineCyan, pts);
  });
  footprint(g, P.glass, base, 9);                              // остеклённый пояс по периметру
  outline(g, P.lineCyan, base, 0.4);
  // наклонная игла продолжает ось шатра
  const dir = new T.Vector3(ax - bx, H, -(ay - by)).normalize();
  const mast = mk(g, new T.CylinderGeometry(0.25, 1.4, 34, 10), P.white, 0, 0, 0);
  mast.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
  mast.position.set(ax + dir.x * 13, H * 0.985 + dir.y * 13 - 4, -ay + dir.z * 13);
  mk(g, new T.SphereGeometry(1.1, 16, 12), P.cyanGlow, ax + dir.x * 30, H * 0.985 + dir.y * 30 - 4, -ay + dir.z * 30);
  return finish(g);
}
function buildMosque(P) {
  const T = THREE, g = new T.Group();
  const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  box(g, P.stone, 140, 3, 140, 0, 0, 0);
  box(g, P.white, 76, 24, 76, 0, 3, 0);
  box(g, P.gold, 77.2, 1.1, 77.2, 0, 26.2, 0);

  [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([sx, sz]) => {   // порталы с остеклением
    const side = sx !== 0;
    box(g, P.white, side ? 6 : 26, 20, side ? 26 : 6, sx * 41, 3, sz * 41);
    box(g, P.glassDeep, side ? 0.6 : 18, 15, side ? 18 : 0.6, sx * 44.2, 3, sz * 44.2);
    box(g, P.gold, side ? 0.8 : 20, 0.8, side ? 20 : 0.8, sx * 44.4, 18.4, sz * 44.4);
  });

  cyl(g, P.white, 15.5, 15.5, 9, 0, 27, 0, 48);              // барабан
  dome(g, P.pearl, 15.5, 0, 36, 0, 0.97);                    // главный купол, вершина ≈ 51 м
  ring(g, P.gold, 15.6, 0.45, 0, 36.2, 0);
  for (let i = 0; i < 16; i++) {                             // рёбра купола
    const a = (i / 16) * PI * 2, pts = [];
    for (let k = 0; k <= 10; k++) {
      const t = (k / 10) * (PI / 2);
      pts.push(new T.Vector3(Math.cos(a) * 15.5 * Math.cos(t), 36 + 15 * Math.sin(t), Math.sin(a) * 15.5 * Math.cos(t)));
    }
    line(g, P.lineGold, pts);
  }
  cyl(g, P.gold, 0.45, 0.45, 6.5, 0, 50.8, 0, 12);
  mk(g, new T.TorusGeometry(1.5, 0.3, 8, 24, PI * 1.5), P.gold, 0, 57, 0);

  for (let i = 0; i < 8; i++) {                              // 8 малых куполов вокруг
    const a = (i / 8) * PI * 2, x = Math.cos(a) * 16.8, z = Math.sin(a) * 16.8;
    cyl(g, P.white, 3.4, 3.4, 4, x, 27, z, 16);
    dome(g, P.pearl, 3.4, x, 31, z, 1);
    cyl(g, P.gold, 0.2, 0.2, 2.4, x, 34.3, z, 8);
  }
  corners.forEach(([sx, sz]) => {                            // угловые купола зала
    cyl(g, P.white, 7, 7, 3, sx * 27, 27, sz * 27, 32);
    dome(g, P.pearl, 7, sx * 27, 30, sz * 27, 0.95);
    cyl(g, P.gold, 0.3, 0.3, 3.5, sx * 27, 36.4, sz * 27, 8);
  });

  corners.forEach(([sx, sz]) => {                            // четыре минарета ≈ 77 м
    const x = sx * 52, z = sz * 52;
    cyl(g, P.stone, 5.2, 5.6, 3, x, 3, z, 24);
    cyl(g, P.white, 3.2, 3.7, 40, x, 6, z, 24);
    cyl(g, P.stone, 4.8, 4.2, 1.4, x, 46, z, 24);
    cyl(g, P.white, 2.4, 2.8, 14, x, 47.4, z, 24);
    cyl(g, P.stone, 3.4, 3, 1, x, 61.4, z, 24);
    mk(g, new T.ConeGeometry(2.6, 9, 24), P.domeBlue, x, 66.9, z);
    cyl(g, P.gold, 0.3, 0.3, 4.2, x, 71.4, z, 8);
    ring(g, P.cyanGlow, 3.45, 0.12, x, 28, z);
    ring(g, P.cyanGlow, 2.7, 0.1, x, 55, z);
  });
  return finish(g);
}
function buildNurAlem(P) {
  const T = THREE, g = new T.Group();
  cyl(g, P.stoneDark, 36, 40, 3, 0, 0, 0, 64);
  cyl(g, P.white, 21, 27, 23, 0, 3, 0, 48);
  ring(g, P.cyanGlow, 27.3, 0.3, 0, 4.2, 0);

  const ico = new T.IcosahedronGeometry(40, 2);              // граненое стекло
  mk(g, ico, P.facet, 0, 60, 0);
  const wire = new T.LineSegments(new T.WireframeGeometry(ico), P.lineCyan);
  wire.position.set(0, 60, 0);
  g.add(wire);
  mk(g, new T.SphereGeometry(15, 32, 24), P.violetGlow, 0, 60, 0);   // светящееся «ядро»
  ring(g, P.cyanGlow, 40.3, 0.35, 0, 60, 0);
  const orbit = ring(g, P.violetGlow, 47, 0.25, 0, 60, 0);
  orbit.rotation.z = 0.45;
  return finish(g);
}
function buildPalace(P) {
  const T = THREE, g = new T.Group();
  const BASE = 43.84, H = 62, BODY = 50, BLOCK = 15;       // BASE — радиус описанной окружности (сторона 62 м)
  const rTop = BASE * (1 - BODY / H);

  mk(g, new T.CylinderGeometry(50, 78, BLOCK, 4), P.earth, 0, BLOCK / 2, 0).rotation.y = PI / 4;
  const body = mk(g, new T.CylinderGeometry(rTop, BASE, BODY, 4), P.travertine, 0, BLOCK + BODY / 2, 0);
  body.rotation.y = PI / 4;
  mk(g, new T.ConeGeometry(rTop, H - BODY, 4), P.stained, 0, BLOCK + BODY + (H - BODY) / 2, 0).rotation.y = PI / 4;   // витражный шпиль

  [12, 24, 36, 46].forEach((h) => {                          // золотые пояса
    const r = BASE * (1 - h / H) + 0.25;
    mk(g, new T.CylinderGeometry(r, r, 0.7, 4), P.gold, 0, BLOCK + h, 0).rotation.y = PI / 4;
  });
  const edges = new T.LineSegments(new T.EdgesGeometry(body.geometry), P.lineCyan);
  edges.rotation.y = PI / 4;
  edges.position.y = BLOCK + BODY / 2;
  g.add(edges);
  return finish(g);
}
function buildAkorda(P) {
  const T = THREE, g = new T.Group();
  box(g, P.stone, 70, 3, 190, 0, 0, 0);
  box(g, P.white, 46, 30, 70, 0, 3, 0);                      // центральный корпус
  box(g, P.gold, 47, 1.1, 71, 0, 32.4, 0);
  [-1, 1].forEach((s) => {
    box(g, P.white, 38, 20, 46, 2, 3, s * 58);               // крылья
    box(g, P.gold, 39, 1, 47, 2, 22.4, s * 58);
    box(g, P.glassDeep, 0.6, 9, 34, -17.4, 8, s * 58);
    for (let i = -3; i <= 3; i++) cyl(g, P.white, 0.7, 0.7, 15, -19.5, 3, s * 58 + i * 5.4, 12);
    box(g, P.white, 5, 1, 46, -19.5, 18, s * 58);
  });
  box(g, P.glassDeep, 0.6, 16, 56, -23.4, 8, 0);
  for (let i = -6; i <= 6; i++) cyl(g, P.white, 0.9, 0.9, 25, -27, 3, i * 5.2, 12);   // колоннада
  box(g, P.white, 7, 1.2, 70, -25, 28, 0);

  cyl(g, P.white, 17, 17, 11, 0, 33, 0, 48);                 // барабан
  ring(g, P.gold, 17.2, 0.6, 0, 44, 0);
  dome(g, P.domeBlue, 17, 0, 44, 0, 1.05);                   // синий купол
  for (let i = 0; i < 16; i++) {                             // золотые рёбра
    const a = (i / 16) * PI * 2, pts = [];
    for (let k = 0; k <= 12; k++) {
      const t = (k / 12) * (PI / 2);
      pts.push(new T.Vector3(Math.cos(a) * 17 * Math.cos(t), 44 + 17 * 1.05 * Math.sin(t), Math.sin(a) * 17 * Math.cos(t)));
    }
    line(g, P.lineGold, pts);
  }
  cyl(g, P.gold, 2.6, 3.2, 5, 0, 61.7, 0, 24);               // фонарь
  cyl(g, P.gold, 0.9, 0.5, 13, 0, 66.7, 0, 10);              // шпиль до ≈ 80 м
  mk(g, new T.SphereGeometry(2, 20, 14), P.gold, 0, 74, 0);  // «солнце»
  ring(g, P.gold, 3.6, 0.2, 0, 74, 0);
  return finish(g);
}
function buildAbuDhabi(P) {
  const g = new THREE.Group(), parts = partsOf("abu");
  addParts(g, P.white, parts.filter((p) => p[0] < 300), 6);
  const main = parts.find((p) => p[0] >= 300);
  if (main) {
    footprint(g, P.white, main[2], 311);
    footprint(g, P.glass, scaleRing(main[2], 0.7), 14, 311);           // стеклянная корона
    const [cx, cy] = centroid(main[2]);
    mk(g, new THREE.CylinderGeometry(0.4, 2.2, 56, 10), P.white, cx, 325 + 28, -cy);
    mk(g, new THREE.SphereGeometry(1.4, 16, 12), P.cyanGlow, cx, 382, -cy);
    [100, 200, 300].forEach((h) => outline(g, P.lineCyan, main[2], h));
  }
  parts.filter((p) => p[0] > 70 && p[0] < 300).forEach(([h, , r]) => outline(g, P.lineCyan, r, h - 0.5));
  return finish(g);
}
function buildArch(P) {
  const T = THREE, g = new T.Group(), rot = -0.163;
  const inner = new T.Group();
  inner.rotation.y = rot;
  g.add(inner);
  [[-11, -9], [11, -9], [-11, 9], [11, 9]].forEach(([x, z]) => box(inner, P.white, 7, 46, 7, x, 0, z));
  box(inner, P.white, 30, 12, 25, 0, 46, 0);                            // аттик
  box(inner, P.gold, 31, 1.2, 26, 0, 45, 0);
  box(inner, P.gold, 31, 1.2, 26, 0, 57.5, 0);
  mk(inner, new T.ConeGeometry(3.5, 6, 8), P.gold, 0, 61, 0);
  [-9, 9].forEach((z) => {                                              // своды арок
    const arc = mk(inner, new T.TorusGeometry(7.5, 1.2, 8, 24, PI), P.white, 0, 38, z);
    arc.rotation.y = 0;
  });
  [-11, 11].forEach((x) => {
    const arc = mk(inner, new T.TorusGeometry(5.5, 1.2, 8, 24, PI), P.white, x, 40, 0);
    arc.rotation.y = PI / 2;
  });
  return finish(g);
}

// [название, x восток, y север, поворот°, сборка] — метры от центра карты
export const LANDMARKS = [
  ['khan', -2873, 1904, 0, buildKhanShatyr], ['mosque', 1900, 1153, -15, buildMosque],
  ['nur', -2013, -2847, 0, buildNurAlem], ['palace', 1290, 898, -15, buildPalace], ['akorda', 103, 1194, -15, buildAkorda],
  ['adp', -1194, 774, 0, buildAbuDhabi], ['arch', -1042, -1183, 0, buildArch],
];
export { makePalette };
