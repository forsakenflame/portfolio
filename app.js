/* Связывает страницу с полётом: положение прокрутки → точка маршрута, меню, форма, запасной вид без 3D. */
const PHONE = '77474842590';                               // WhatsApp для заявок
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (t) => t * t * (3 - 2 * t);
const stops = $$('[data-p]', $('main')).map((el) => ({ el, p: +el.dataset.p, panel: $('.panel', el) }));
let city = null, marks = [], shown = -1, vh = innerHeight;

/* ---------- прокрутка → маршрут ----------
   Пока раздел «стоит» на экране, камера почти висит на месте; между разделами — перелёт. */
const measure = () => {
  vh = innerHeight; const y = scrollY;
  marks = stops.map(({ el, p }) => { const r = el.getBoundingClientRect(), top = r.top + y; return { p, a: top, b: Math.max(top, top + r.height - vh) }; });
  const h = marks.find((m) => m.p === 6); h.a -= vh * 0.45; h.b = Math.max(h.a + 1, h.b - vh * 0.1);
};
const where = () => {
  const y = scrollY, D = 0.045; let i = 0; while (i < marks.length - 1 && y >= marks[i + 1].a) i++;
  const m = marks[i], n = marks[i + 1], edge = (k) => (k.p === 0 ? 0 : k.p - D);
  if (y <= m.b || !n) return clamp(m.p + (m.b > m.a ? (y - m.a) / (m.b - m.a) * 2 - 1 : 0) * D, m.p === 0 ? 0 : -1, 7);
  const t = smooth(clamp((y - m.b) / (n.a - m.b))); return m.p + D + (edge(n) - m.p - D) * t;
};
const links = $$('.route a');
const show = (p) => {
  const i = stops.findIndex((s) => Math.abs(s.p - p) < (s.p === 6 ? 0.9 : 0.36));
  const near = i < 0 ? -1 : stops.reduce((b, s, j) => (Math.abs(s.p - p) < Math.abs(stops[b].p - p) ? j : b), i);
  if (near === shown) return; shown = near;
  stops.forEach((s, j) => { if (s.panel) { s.el.classList.toggle('is-on', j === near); s.panel.inert = j !== near; } });
  if (near >= 0) links.forEach((a) => { const on = +a.dataset.p === stops[near].p; a.classList.toggle('is-on', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
};
const onScroll = () => { if (city) city.fly(where()); };

/* ---------- плавный переход к разделу ---------- */
let glide = 0;
const go = (id, focus) => {
  const el = document.getElementById(id); if (!el) return;
  const t = id === 'works' ? $('#z3') : el, m = marks[stops.findIndex((s) => s.el === t)];
  const to = !root.classList.contains('is-3d') || !m ? t.getBoundingClientRect().top + scrollY - (t.id === 'start' ? 0 : 70) : m.p === 6 ? t.getBoundingClientRect().top + scrollY : m.p === 0 ? 0 : (m.a + m.b) / 2;
  cancelAnimationFrame(glide); const from = scrollY, d = to - from, t0 = performance.now(), ms = calm ? 0 : clamp(700 + Math.abs(d) * 0.18, 900, 1900);
  const step = (now) => { const k = ms ? clamp((now - t0) / ms) : 1, e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; scrollTo(0, from + d * e); if (k < 1) glide = requestAnimationFrame(step); else if (focus) { t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: true }); } };
  glide = requestAnimationFrame(step);
};
for (const e of ['wheel', 'touchstart']) addEventListener(e, () => cancelAnimationFrame(glide), { passive: true });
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
  const t = (name() || 'ВАШЕ ДЕЛО').toLocaleUpperCase('ru'), k = KZ.test(t); if (k) await loadKz();
  if (city && t === (name() || 'ВАШЕ ДЕЛО').toLocaleUpperCase('ru')) city.sign(t, k ? KZ_FACE : undefined);
};
biz.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(paint, 90); });
$('#form').addEventListener('submit', (e) => {
  e.preventDefault(); const n = name();
  const text = `Здравствуйте! Посмотрел(а) ваше портфолио, хочу обсудить сайт${n ? ` для «${n}»` : ''}.`;
  open(`https://wa.me/${PHONE}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
});

/* ---------- запуск 3D; без него страница остаётся обычной, с картинками сайтов ---------- */
const plain = () => { city = null; $('.lead').textContent = 'Делаю сайты для бизнеса в Астане. Ниже мои работы, каждую можно открыть.'; root.classList.remove('is-3d', 'is-ready'); root.classList.add('no-3d'); stops.forEach((s) => { if (s.panel) { s.el.classList.add('is-on'); s.panel.inert = false; } }); };
history.scrollRestoration = 'manual';
(async () => {
  try {
    const t = document.createElement('canvas').getContext('webgl2'); if (!t) throw new Error('webgl'); t.getExtension('WEBGL_lose_context')?.loseContext();
    root.classList.add('is-3d'); measure(); show(where());
    const font = document.fonts ? Promise.race([document.fonts.load('800 100px "Alumni Sans"', 'ВАШЕ ДЕЛО'), new Promise((r) => setTimeout(r, 3000))]).catch(() => {}) : 0;
    const { createCity } = await import('./city.js?v=5');
    city = await createCity($('#city'), { calm, onFrame: show, onLost: plain });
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
