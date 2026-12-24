/* Отдельный поток: собирает детали машин, чтобы страница в это время не замирала. */
import { pack } from './car-pack.js?v=1';
onmessage = async ({ data: { id, url, body, small } }) => {
  try { const m = await import(url); m.light(small); const [parts, send] = pack(await m.parts(body)); postMessage({ id, parts }, send); }
  catch (e) { postMessage({ id, error: String(e) }); }
};
