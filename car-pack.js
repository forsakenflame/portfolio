/* Детали машины считает отдельный поток, а сюда они приходят готовыми массивами: главный поток в это время спокойно рисует полёт.
   pack — в потоке: сетки и картинки → то, что можно передать; unpack — на странице: обратно в three.js. */
import * as THREE from './vendor/three.module.min.js';
import { mergeVertices } from './vendor/BufferGeometryUtils.js';

const geo = (g, send) => {
  if (!g.index) g = mergeVertices(g, 1e-4);                    // одинаковые точки склеиваем: видеокарте в разы меньше работы
  const at = {}; for (const [k, a] of Object.entries(g.attributes)) { at[k] = [a.array, a.itemSize]; send.push(a.array.buffer); }
  const n = g.attributes.position.count, index = n < 65536 ? new Uint16Array(g.index.array) : new Uint32Array(g.index.array); send.push(index.buffer);
  return { kind: 'geo', at, index };
};
const pic = (t, send) => {                                     // картинку переворачиваем заранее: готовые снимки видеокарта сама не переворачивает
  const { width: w, height: h } = t.image, c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.setTransform(1, 0, 0, -1, 0, h); g.drawImage(t.image, 0, 0);
  const image = c.transferToImageBitmap(); send.push(image);
  return { kind: 'pic', image, space: t.colorSpace, aniso: t.anisotropy, wrap: [t.wrapS, t.wrapT], repeat: t.repeat.toArray(), offset: t.offset.toArray() };
};
const walk = (v, f) => Array.isArray(v) || !v || typeof v !== 'object' || v.kind || v.isTexture || v.isBufferGeometry ? f(v) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, f)]));

export const pack = ({ body, cabin, w, t, side, front, rear, glass, shadow }) => {
  const send = [], data = walk({ body, cabin, w, t, side, front, rear, glass, shadow }, (v) => v?.isBufferGeometry ? geo(v, send) : v?.isTexture ? pic(v, send) : v);
  return [data, [...new Set(send)]];
};
export const unpack = (data) => walk(data, (v) => {
  if (v?.kind === 'geo') { const g = new THREE.BufferGeometry(); for (const k in v.at) g.setAttribute(k, new THREE.BufferAttribute(...v.at[k])); g.setIndex(new THREE.BufferAttribute(v.index, 1)); return g; }
  if (v?.kind === 'pic') { const t = new THREE.Texture(v.image); t.flipY = false; t.colorSpace = v.space; t.anisotropy = v.aniso; [t.wrapS, t.wrapT] = v.wrap; t.repeat.fromArray(v.repeat); t.offset.fromArray(v.offset); t.needsUpdate = true; return t; }
  return v;
});
