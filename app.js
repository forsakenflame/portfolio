/* Связывает страницу с полётом: положение прокрутки → точка маршрута, меню, форма, запасной вид без 3D. */
const PHONE = '77474842590';                               // WhatsApp для заявок
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (t) => t * t * (3 - 2 * t);
const stops = $$('[data-p]', $('main')).map((el, p) => ({ el, p, panel: $('.panel', el) }));   // номер остановки — её порядок на странице
const HOW = stops.findIndex((s) => s.el.id === 'how'), END = stops.length - 1;
let city = null, marks = [], shown = -1, vh = innerHeight;

/* ---------- прокрутка → маршрут ----------
   Пока раздел «стоит» на экране, камера почти висит на месте; между разделами — перелёт. */
const measure = () => {
  vh = innerHeight; const y = scrollY;
  marks = stops.map(({ el, p }) => { const r = el.getBoundingClientRect(), top = r.top + y; return { p, a: top, b: Math.max(top, top + r.height - vh) }; });
  const h = marks.find((m) => m.p === HOW); h.a -= vh * 0.45; h.b = Math.max(h.a + vh * 0.48, h.b - vh * 0.1);
};
const where = (y = scrollY) => {
  const D = 0.045; let i = 0; while (i < marks.length - 1 && y >= marks[i + 1].a) i++;
  const m = marks[i], n = marks[i + 1], edge = (k) => (k.p === 0 ? 0 : k.p - D);
  if (y <= m.b || !n) return clamp(m.p + (m.b > m.a ? (y - m.a) / (m.b - m.a) * 2 - 1 : 0) * D, m.p === 0 ? 0 : -1, END);
  const t = smooth(clamp((y - m.b) / (n.a - m.b))); return m.p + D + (edge(n) - m.p - D) * t;
};
const links = $$('.route a'), stopOf = (a) => stops.findIndex((s) => s.el.id === a.hash.slice(1));
const show = (p) => {
  const i = stops.findIndex((s) => Math.abs(s.p - p) < (s.p === HOW ? 0.9 : 0.36));
  const near = i < 0 ? -1 : stops.reduce((b, s, j) => (Math.abs(s.p - p) < Math.abs(stops[b].p - p) ? j : b), i);
  if (near === shown) return; shown = near;
  stops.forEach((s, j) => { if (s.panel) { s.el.classList.toggle('is-on', j === near); s.panel.inert = j !== near; } });
  if (near >= 0) mark(stops[near].p);
};
const mark = (p) => links.forEach((a) => { const on = stopOf(a) === p; a.classList.toggle('is-on', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
// палец на экране ведёт огонёк сам; отпустил или крутнул колесо — огонёк летит до соседней остановки целиком
const onScroll = () => { land(); if (!city || (gliding && goal >= 0)) return; const n = finger || calm || leap ? null : ahead(); if (n) city.fly(where(n.y), false, true); else city.fly(where()); };
/* каждый свайп — целый перелёт: если прокрутка замерла на полпути, страница сама мягко доезжает до раздела, и огонёк садится */
let idle = 0, lastY = scrollY, way = 1, finger = false;
// где страница садится у раздела k, если прилетели сверху (dir 1) или снизу (−1)
const seat = (k, dir) => { const r = (k.b - k.a) * 0.18; return dir > 0 ? (k.p === HOW ? k.a + vh * 0.45 : k.p === END ? k.b : k.a + r) : k.p === HOW ? k.b : k.p === 0 ? k.b - Math.min(k.b, vh * 0.3) : k.b - r; };
// куда ведёт этот свайп: null — мы у раздела, лететь некуда
const ahead = () => {
  const y = scrollY; let i = 0; while (i < marks.length - 1 && y >= marks[i + 1].a) i++;
  const m = marks[i], n = marks[i + 1]; if (!n || y <= m.b + 2 || y >= n.a - 2) return null;
  const t = (y - m.b) / (n.a - m.b), on = way > 0 ? t > 0.04 : t > 0.96;
  return { y: seat(on ? n : m, on ? 1 : -1) };
};
const settle = () => {
  if (!city || calm || finger || gliding || leap || root.classList.contains('is-menu')) return;
  const n = ahead(); if (!n) return; city.fly(where(n.y), false, true); glideTo(n.y, null, clamp(city.left * 1000 - 120, 420, 1300));   // страница садится вместе с огоньком
};
const land = () => { const y = scrollY; if (Math.abs(y - lastY) > 0.5) way = Math.sign(y - lastY); lastY = y; clearTimeout(idle); idle = setTimeout(settle, 80); };
/* один свайп — один перелёт. Инерция тачпада и телефона тянет страницу ещё секунду-две, и текст отставал бы от огонька,
   поэтому такой жест ведём сами. Внутри длинного раздела «Как появится», у верхнего края и в подвале прокрутка обычная */
let goal = -1;                                             // к какому разделу сейчас едет страница
const at = () => { const y = scrollY + 2; let i = 0; while (i < marks.length - 1 && y >= marks[i + 1].a) i++; return i; };
// сколько текста карточки «Как появится» ещё не видно в эту сторону
const card = $('.how__in'), room = (dir) => { if (marks[at()].p !== HOW) return 0; const q = card.getBoundingClientRect(); return dir > 0 ? q.bottom - vh : (q.bottom > vh * 0.5 ? 8 - q.top : 0); };
const ours = (dir, touch) => {
  if (!city || calm || root.classList.contains('is-menu')) return false; if (gliding && goal >= 0) return !!marks[goal + dir] || !marks[goal];
  const y = scrollY, i = at(), m = marks[i]; if (!marks[i + dir] && y >= m.a - 2 && y <= m.b + 2) return false;
  if (i === marks.length - 1 && y > m.b + 4) return false;
  return touch ? room(dir) < 8 : true;
};
const hopBy = (dir, from = -1) => {
  const i = at(), m = marks[i], base = gliding && goal >= 0 ? goal : from >= 0 ? from : dir < 0 && scrollY > m.b + 2 ? i + 1 : i, k = marks[base + dir]; if (!k) return;
  const y = seat(k, dir); way = dir; city.fly(where(y), false, true); glideTo(y, null, clamp(city.left * 1000 - 120, 500, 1900)); goal = base + dir;
};
let wT = 0, wStep = 0, wAvg = 0, wDir = 0, wOwn = false;
addEventListener('wheel', (e) => {
  if (e.ctrlKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  const now = performance.now(), d = Math.abs(e.deltaY) * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? vh : 1), dir = Math.sign(e.deltaY), gap = now - wT, since = now - wStep;
  // новый жест: была пауза, сменили сторону, толкнули сильнее поверх затухающей инерции или долго крутят колесо
  const fresh = gap > 160 || dir !== wDir || (since > 350 && d > 14 && d > wAvg * 1.7) || (since > 1500 && d >= 40 && d > wAvg * 0.9);
  wAvg = gap > 160 ? d : wAvg * 0.7 + d * 0.3; wT = now; wDir = dir;
  if (fresh) wOwn = ours(dir) && e.cancelable; if (!wOwn) { stopGlide(); return; }
  e.preventDefault(); if (!fresh || leap) return; wStep = now; const left = gliding ? 0 : room(dir);
  if (left > 8) glideTo(scrollY + dir * Math.min(left + 24, vh * 0.75), null, 700); else hopBy(dir);   // длинную карточку сначала долистываем
}, { passive: false });
let tY = 0, tX = 0, tAt = 0, tScroll = 0, tMode = 0, tFrom = 0;       // tMode: 0 — ещё не решили, 1 — ведём сами, −1 — обычная прокрутка
addEventListener('touchstart', (e) => { finger = true; if (e.touches.length > 1) { if (tMode !== 1) tMode = -1; return; } tY = e.touches[0].clientY; tX = e.touches[0].clientX; tMode = 0; tAt = performance.now(); tFrom = gliding && goal >= 0 ? goal : at(); }, { passive: true });
addEventListener('touchmove', (e) => {
  const q = e.touches[0], d = tY - q.clientY;
  if (!tMode) { if (!d && q.clientX === tX) return; tMode = e.touches.length === 1 && e.cancelable && Math.abs(d) >= Math.abs(q.clientX - tX) && ours(Math.sign(d), true) ? 1 : -1; stopGlide(); tScroll = scrollY; }
  if (tMode === 1) { if (e.cancelable) e.preventDefault(); scrollTo(0, tScroll + d); }
}, { passive: false });
for (const n of ['touchend', 'touchcancel']) addEventListener(n, (e) => {
  finger = e.touches.length > 0; if (finger) return; const own = tMode === 1; tMode = 0; if (!own) { land(); return; }
  const d = tY - e.changedTouches[0].clientY, dir = Math.sign(d); if (leap) return;
  if (Math.abs(d) > 40 || (Math.abs(d) > 14 && performance.now() - tAt < 260)) hopBy(dir, tFrom); else { city.fly(where(tScroll), false, true); glideTo(tScroll, null, 420); }
}, { passive: true });

/* ---------- плавный переход к разделу ---------- */
let glide = 0, gliding = false;
const stopGlide = () => { cancelAnimationFrame(glide); gliding = false; goal = -1; };
const glideTo = (to, done, time) => {
  stopGlide(); const from = scrollY, d = to - from, t0 = performance.now(), ms = calm ? 0 : time || clamp(700 + Math.abs(d) * 0.18, 900, 1900); let put = from; gliding = true;
  const step = (now) => {
    if (Math.abs(scrollY - put) > 6) { gliding = false; land(); return; }   // человек сам взялся за прокрутку: не спорим
    const k = ms ? clamp((now - t0) / ms) : 1, e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; scrollTo(0, from + d * e); put = scrollY; if (k < 1) glide = requestAnimationFrame(step); else { gliding = false; goal = -1; if (done) done(); }
  };
  glide = requestAnimationFrame(step);
};
/* нажали в меню: огонёк летит одной дугой прямо к выбранному месту, страница под ним переставляется, пока текст погашен */
let leap = 0;
const jump = (p, to, done) => {
  stopGlide(); clearTimeout(leap); city.jump(p); if (stops.some((s) => s.p === p && s.panel)) mark(p); root.classList.add('is-jump');
  leap = setTimeout(() => { leap = 0; scrollTo(0, to); lastY = scrollY; if (done) done(); }, 330);
};
const go = (id, focus) => {
  const el = document.getElementById(id); if (!el) return;
  const t = id === 'works' ? $('#z3') : el, m = marks[stops.findIndex((s) => s.el === t)];
  const to = !root.classList.contains('is-3d') || !m ? t.getBoundingClientRect().top + scrollY - (t.id === 'start' ? 0 : 70) : m.p === HOW ? t.getBoundingClientRect().top + scrollY : m.p === 0 ? 0 : (m.a + m.b) / 2;
  const done = focus && (() => { t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: true }); });
  if (city && m && !calm && (city.flying || Math.abs(city.p - m.p) > 0.3)) jump(m.p, to, done); else glideTo(to, done);
};
addEventListener('keydown', (e) => { if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End| )$/.test(e.key)) stopGlide(); });
document.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'); if (!a) return; e.preventDefault(); menu(false); go(a.hash.slice(1), e.detail === 0); });

/* ---------- меню на телефоне ---------- */
const sheet = $('#sheet'), burger = $('.burger'), main = $('main');
const menu = (on) => {
  if (on === !sheet.hidden) return;
  burger.setAttribute('aria-expanded', on); burger.setAttribute('aria-label', on ? 'Закрыть меню' : 'Открыть меню'); root.classList.toggle('is-menu', on); main.inert = on;
  if (on) { sheet.hidden = false; void sheet.offsetWidth; sheet.classList.add('is-on'); } else { sheet.classList.remove('is-on'); setTimeout(() => { if (!sheet.classList.contains('is-on')) sheet.hidden = true; }, calm ? 0 : 280); }
};
burger.addEventListener('click', () => menu(sheet.hidden));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheet.hidden) { menu(false); burger.focus(); } });
matchMedia('(min-width: 861px)').addEventListener('change', (e) => { if (e.matches) menu(false); });

/* ---------- вывеска и заявка ---------- */
const biz = $('#biz'); let typing = 0;
const name = () => biz.value.replace(/\s+/g, ' ').trim();
// в Alumni Sans нет букв Ә Ғ Қ Ң Ө Ұ Ү Һ: для казахских названий вывеска берёт Fira Sans Extra Condensed (грузим, только когда понадобился)
const KZ = /[әғқңөұүһ]/i, KZ_FACE = '"Fira Sans Extra Condensed"'; let kz = null;
const loadKz = () => kz || (kz = new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Fira+Sans+Extra+Condensed:wght@800&display=swap'; l.onload = () => document.fonts.load(`800 100px ${KZ_FACE}`, 'АӘҒҚҢӨҰҮҺ').then(ok, ok); l.onerror = ok; document.head.append(l); }));
const paint = async () => {
  const t = (name() || 'ВАШ БИЗНЕС').toLocaleUpperCase('ru'), k = KZ.test(t); if (k) await loadKz();
  if (city && t === (name() || 'ВАШ БИЗНЕС').toLocaleUpperCase('ru')) city.sign(t, k ? KZ_FACE : undefined);
};
biz.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(paint, 90); });
$('#form').addEventListener('submit', (e) => {
  e.preventDefault(); const n = name();
  const text = `Здравствуйте! Посмотрел(а) ваше портфолио, хочу обсудить сайт${n ? ` для «${n}»` : ''}.`;
  open(`https://wa.me/${PHONE}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
});

/* ---------- запуск 3D; без него страница остаётся обычной, с картинками сайтов ---------- */
const plain = () => { city = null; $('.lead').textContent = 'Делаю сайты для бизнеса в Астане. Ниже мои работы, каждую можно открыть.'; root.classList.remove('is-3d', 'is-ready', 'is-jump'); root.classList.add('no-3d'); stops.forEach((s) => { if (s.panel) { s.el.classList.add('is-on'); s.panel.inert = false; } }); };
history.scrollRestoration = 'manual';
(async () => {
  try {
    const t = document.createElement('canvas').getContext('webgl2'); if (!t) throw new Error('webgl'); t.getExtension('WEBGL_lose_context')?.loseContext();
    root.classList.add('is-3d'); measure(); show(where());
    const font = document.fonts ? Promise.race([document.fonts.load('800 100px "Alumni Sans"', 'ВАШ БИЗНЕС'), new Promise((r) => setTimeout(r, 3000))]).catch(() => {}) : 0;
    const { createCity } = await import('./city.js?v=14');
    city = await createCity($('#city'), { calm, onFrame: (p) => { show(p); if (p >= 0 && !leap) root.classList.remove('is-jump'); }, onLost: plain });
    window.__city = city; measure(); city.fly(where(), true); city.start(); if (font) font.then(paint);
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('is-ready')));
    if (!navigator.connection?.saveData) setTimeout(() => city && city.warm(), 1200);
    addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', () => city && city.pause(document.hidden));
    let w = innerWidth, h = innerHeight;
    new ResizeObserver(() => { measure(); onScroll(); }).observe(document.body);
    // адресная строка телефона меняет только высоту: сцену из-за неё не пересобираем
    addEventListener('resize', () => { const big = innerWidth !== w || Math.abs(innerHeight - h) > 140; measure(); if (big && city) { w = innerWidth; h = innerHeight; city.resize(); } onScroll(); });
  } catch (e) { console.warn('3D выключено:', e.message); plain(); }
})();
