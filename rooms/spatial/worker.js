// Spatial Studio, the depth worker. It runs away from the page, so nothing freezes while it thinks.
// photo in -> how far away everything is -> the photo cut into layers -> what was hidden behind each layer, painted in.
// Nothing is uploaded: both models run here, on this device.
'use strict';
const say = (step, part) => postMessage({ step, part });
let ort_ = null, models = {};

/* ---------- the two models ---------- */
async function fetchPart(url, tell) { // kept on the device after the first time
  let shelf = null; try { shelf = /^https?:/.test(url) && self.caches ? await caches.open('jellyroll-spatial-1') : null; const have = shelf && await shelf.match(url); if (have) return new Uint8Array(await have.arrayBuffer()); } catch {}
  const r = await fetch(url); if (!r.ok) throw new Error('download'); const read = r.body?.getReader?.(); if (!read) return new Uint8Array(await r.arrayBuffer());
  const parts = []; let got = 0; for (;;) { const { done, value } = await read.read(); if (done) break; parts.push(value); got += value.length; tell(got); }
  const all = new Uint8Array(got); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } try { await shelf?.put(url, new Response(all)); } catch {} return all;
}
// The true sizes, unpacked. A site sends its files packed and then only says how big the package is, so the bar counts against these
const PARTS_ = [['depth', 28520598], ['wasm', 14848852], ['subject', 2334763]];
async function start(where) {
  if (models.depth && models.subject) return; if (!ort_) { if (!self.ort) importScripts(where.lib); ort_ = self.ort; ort_.env.wasm.numThreads = 1; ort_.env.logLevel = 'error'; ort_.env.wasm.wasmPaths = where.mjs ? { mjs: where.mjs, wasm: where.wasm } : where.base; }
  const all = PARTS_.reduce((s, p) => s + p[1], 0), got = {}, file = {}; let last = -1; await Promise.all(PARTS_.map(async ([name, size]) => { got[name] = 0; const tell = n => { got[name] = Math.min(size, n); const v = Object.values(got).reduce((s, n) => s + n, 0) / all; if (v - last > .004) say('download', last = v); }; file[name] = await fetchPart(name === 'wasm' ? where.wasm || where.base + 'ort-wasm-simd-threaded.wasm' : where[name], tell); tell(size); }));
  say('start', 0); ort_.env.wasm.wasmBinary = file.wasm; for (const name of ['depth', 'subject']) models[name] ||= await ort_.InferenceSession.create(file[name], { executionProviders: ['wasm'] });
}
const MEAN = [.485, .456, .406], STD = [.229, .224, .225];
async function ask(model, rgba, n) { const x = new Float32Array(3 * n * n); for (let i = 0; i < n * n; i++) for (let c = 0; c < 3; c++) x[c * n * n + i] = (rgba[i * 4 + c] / 255 - MEAN[c]) / STD[c]; const t = new ort_.Tensor('float32', x, [1, 3, n, n]), out = await model.run({ [model.inputNames[0]]: t }), d = Float32Array.from(out[model.outputNames[0]].data); for (const k in out) out[k].dispose?.(); t.dispose?.(); return d; }

/* ---------- small picture tools. A map is a Float32Array with a width and height ---------- */
function resize(a, w, h, W, H, C = 1) {
  const o = new Float32Array(W * H * C); for (let y = 0; y < H; y++) { const v = Math.max(0, Math.min(h - 1, (y + .5) * h / H - .5)), y0 = v | 0, y1 = Math.min(h - 1, y0 + 1), fy = v - y0; for (let x = 0; x < W; x++) { const u = Math.max(0, Math.min(w - 1, (x + .5) * w / W - .5)), x0 = u | 0, x1 = Math.min(w - 1, x0 + 1), fx = u - x0; for (let c = 0; c < C; c++) { const p = (a[(y0 * w + x0) * C + c] * (1 - fx) + a[(y0 * w + x1) * C + c] * fx) * (1 - fy) + (a[(y1 * w + x0) * C + c] * (1 - fx) + a[(y1 * w + x1) * C + c] * fx) * fy; o[(y * W + x) * C + c] = p; } } } return o;
}
function blur(a, w, h, r) { // box blur, both ways
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let s = 0, n = 0; for (let x = 0; x < Math.min(r, w); x++) { s += a[y * w + x]; n++; } for (let x = 0; x < w; x++) { if (x + r < w) { s += a[y * w + x + r]; n++; } if (x - r - 1 >= 0) { s -= a[y * w + x - r - 1]; n--; } t[y * w + x] = s / n; } }
  for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let y = 0; y < Math.min(r, h); y++) { s += t[y * w + x]; n++; } for (let y = 0; y < h; y++) { if (y + r < h) { s += t[(y + r) * w + x]; n++; } if (y - r - 1 >= 0) { s -= t[(y - r - 1) * w + x]; n--; } o[y * w + x] = s / n; } } return o;
}
// No step inside one layer may be steeper than this, or a cheek would fold over the hair beside it when the camera goes round
function ease(d, w, h, most) {
  const side = k => { const a = Float32Array.from(d, v => v * k), m = most, q = most * 1.4; // the highest surface under it (k = 1), or the lowest above it (k = -1)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let v = a[i]; if (x) v = Math.min(v, a[i - 1] + m); if (y) { v = Math.min(v, a[i - w] + m); if (x) v = Math.min(v, a[i - w - 1] + q); if (x < w - 1) v = Math.min(v, a[i - w + 1] + q); } a[i] = v; }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let v = a[i]; if (x < w - 1) v = Math.min(v, a[i + 1] + m); if (y < h - 1) { v = Math.min(v, a[i + w] + m); if (x) v = Math.min(v, a[i + w - 1] + q); if (x < w - 1) v = Math.min(v, a[i + w + 1] + q); } a[i] = v; } return a; };
  const a = side(1), b = side(-1); return a.map((v, i) => (v - b[i]) / 2);
}
function spread(a, w, h, r, most) { // the largest (or smallest) value nearby
  const pick = most ? Math.max : Math.min, t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = a[y * w + x]; for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) v = pick(v, a[y * w + i]); t[y * w + x] = v; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = t[y * w + x]; for (let i = Math.max(0, y - r); i <= Math.min(h - 1, y + r); i++) v = pick(v, t[i * w + x]); o[y * w + x] = v; } return o;
}
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function percentile(a, q, where) { const H = new Uint32Array(1024); let n = 0; for (let i = 0; i < a.length; i++) if (!where || where[i] > .5) { H[Math.max(0, Math.min(1023, a[i] * 1023 | 0))]++; n++; } let s = 0; for (let i = 0; i < 1024; i++) { s += H[i]; if (s >= n * q) return i / 1023; } return 1; }
// Fill unknown pixels from the known ones around them, smoothly, by shrinking the picture and growing it back
function pour(a, known, w, h, C) {
  const levels = [{ a: Float32Array.from(a), k: Float32Array.from(known), w, h }]; for (let i = 0; i < w * h; i++) for (let c = 0; c < C; c++) levels[0].a[i * C + c] *= known[i];
  while (levels.at(-1).w > 1 || levels.at(-1).h > 1) { const L = levels.at(-1), W = Math.max(1, L.w + 1 >> 1), H = Math.max(1, L.h + 1 >> 1), b = new Float32Array(W * H * C), k = new Float32Array(W * H);
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) { const i = y * L.w + x, j = (y >> 1) * W + (x >> 1); k[j] += L.k[i]; for (let c = 0; c < C; c++) b[j * C + c] += L.a[i * C + c]; }
    for (let j = 0; j < W * H; j++) { const s = k[j]; if (s > 1) { for (let c = 0; c < C; c++) b[j * C + c] /= s; k[j] = 1; } } levels.push({ a: b, k, w: W, h: H }); }
  for (let n = levels.length - 2; n >= 0; n--) { const L = levels[n], U = levels[n + 1], g = resize(U.a, U.w, U.h, L.w, L.h, C), gk = resize(U.k, U.w, U.h, L.w, L.h); for (let i = 0; i < L.w * L.h; i++) { const m = 1 - Math.min(1, L.k[i]); if (m <= 0) continue; const s = Math.max(gk[i], 1e-5); for (let c = 0; c < C; c++) L.a[i * C + c] += g[i * C + c] / s * m; L.k[i] = 1; } }
  return levels[0].a;
}
// Edges of a rough mask, moved onto the edges in the photograph. Gives back two maps, so the same rule can be used on the full-size photo
function guide(mask, grey, w, h, r, eps) {
  const n = w * h, mul = (a, b) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = a[i] * b[i]; return o; }, mI = blur(grey, w, h, r), mP = blur(mask, w, h, r), II = blur(mul(grey, grey), w, h, r), IP = blur(mul(grey, mask), w, h, r), a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) { a[i] = (IP[i] - mI[i] * mP[i]) / (II[i] - mI[i] * mI[i] + eps); b[i] = mP[i] - a[i] * mI[i]; } return [blur(a, w, h, r), blur(b, w, h, r)];
}

/* ---------- painting in what was hidden ---------- */
// The cheapest cut through a net of pixels (Boykov and Kolmogorov). t: what each pixel pays to change (+) or to stay (-)
function cutNet(n, t, eA, eB, cA, cB) {
  const m = eA.length, head = new Int32Array(n).fill(-1), next = new Int32Array(m * 2), to = new Int32Array(m * 2), cap = new Float32Array(m * 2);
  for (let e = 0; e < m; e++) { const a = e * 2, b = a + 1; to[a] = eB[e]; to[b] = eA[e]; cap[a] = cA[e]; cap[b] = cB[e]; next[a] = head[eA[e]]; head[eA[e]] = a; next[b] = head[eB[e]]; head[eB[e]] = b; }
  const NONE = -1, ROOT = -2, LOST = -3, par = new Int32Array(n).fill(NONE), side = new Uint8Array(n), stamp = new Int32Array(n), dist = new Int32Array(n), queued = new Uint8Array(n); let q = [], qi = 0, time = 0; const lost = [];
  const wake = i => { if (!queued[i]) { queued[i] = 1; q.push(i); } }; for (let i = 0; i < n; i++) if (t[i]) { side[i] = t[i] > 0 ? 1 : 2; par[i] = ROOT; dist[i] = 1; wake(i); }
  for (;;) {
    let link = -1, i = -1; while (qi < q.length) { i = q[qi]; if (par[i] === NONE) { queued[i] = 0; qi++; continue; } const s = side[i] === 1;
      for (let a = head[i]; a >= 0; a = next[a]) { if ((s ? cap[a] : cap[a ^ 1]) <= 1e-7) continue; const j = to[a]; if (par[j] === NONE) { side[j] = side[i]; par[j] = a ^ 1; stamp[j] = stamp[i]; dist[j] = dist[i] + 1; wake(j); } else if (side[j] !== side[i]) { link = s ? a : a ^ 1; break; } else if (stamp[j] <= stamp[i] && dist[j] > dist[i]) { par[j] = a ^ 1; stamp[j] = stamp[i]; dist[j] = dist[i] + 1; } }
      if (link >= 0) break; queued[i] = 0; qi++; if (qi > 60000) { q = q.slice(qi); qi = 0; } }
    if (link < 0) break; time++; let f = cap[link], j;
    for (j = to[link ^ 1]; par[j] !== ROOT; j = to[par[j]]) f = Math.min(f, cap[par[j] ^ 1]); f = Math.min(f, t[j]); for (j = to[link]; par[j] !== ROOT; j = to[par[j]]) f = Math.min(f, cap[par[j]]); f = Math.min(f, -t[j]);
    cap[link] -= f; cap[link ^ 1] += f;
    for (j = to[link ^ 1]; par[j] !== ROOT;) { const a = par[j]; cap[a] += f; cap[a ^ 1] -= f; const up = to[a]; if (cap[a ^ 1] <= 1e-7) { par[j] = LOST; lost.push(j); } j = up; } t[j] -= f; if (t[j] <= 1e-7) { t[j] = 0; par[j] = LOST; lost.push(j); }
    for (j = to[link]; par[j] !== ROOT;) { const a = par[j]; cap[a ^ 1] += f; cap[a] -= f; const up = to[a]; if (cap[a] <= 1e-7) { par[j] = LOST; lost.push(j); } j = up; } t[j] += f; if (t[j] >= -1e-7) { t[j] = 0; par[j] = LOST; lost.push(j); }
    while (lost.length) { const o = lost.pop(), s = side[o] === 1; let best = -1, far = 1e9;
      for (let a = head[o]; a >= 0; a = next[a]) { if ((s ? cap[a ^ 1] : cap[a]) <= 1e-7) continue; let k = to[a]; if (side[k] !== side[o] || par[k] === NONE || par[k] === LOST) continue; let d = 0; for (;;) { if (stamp[k] === time) { d += dist[k]; break; } d++; if (par[k] === ROOT) { stamp[k] = time; dist[k] = 1; break; } if (par[k] < 0) { d = 1e9; break; } k = to[par[k]]; } if (d >= 1e9) continue; if (d < far) { far = d; best = a; } for (k = to[a]; stamp[k] !== time; k = to[par[k]]) { stamp[k] = time; dist[k] = d--; } }
      if (best >= 0) { par[o] = best; stamp[o] = time; dist[o] = far + 1; continue; }
      par[o] = NONE; for (let a = head[o]; a >= 0; a = next[a]) { const k = to[a]; if (side[k] !== side[o] || par[k] === NONE) continue; if ((s ? cap[a ^ 1] : cap[a]) > 1e-7) wake(k); if (par[k] >= 0 && to[par[k]] === o) { par[k] = LOST; lost.push(k); } } }
  }
  const change = new Uint8Array(n); for (let i = 0; i < n; i++) change[i] = par[i] !== NONE && side[i] === 1 ? 0 : 1; return change;
}
// Fills a hole with whole pieces of the photo. First it asks how the photo repeats: how far away do its patches find their like? Those steps are the only ones used, so a piece stays in one piece.
// Then every hidden pixel picks a step, so that the joins run where they show least, and last the light is evened out across the joins
function mend(c, hole, W, H, seed) {
  let turn = seed | 1; const rnd = () => { turn ^= turn << 13; turn ^= turn >>> 17; turn ^= turn << 5; return (turn >>> 0) / 4294967296; }, n = W * H, bad = new Uint8Array(n); let x0 = W, x1 = 0, y0 = H, y1 = 0, many = 0; for (let i = 0; i < n; i++) if (hole[i] > .02) { bad[i] = 1; many++; const x = i % W, y = i / W | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } if (!many || many > n * .95) return null;
  /* how the photo repeats */ const R = 3, sum = new Int32Array((W + 1) * (H + 1)); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) sum[(y + 1) * (W + 1) + x + 1] = bad[y * W + x] + sum[y * (W + 1) + x + 1] + sum[(y + 1) * (W + 1) + x] - sum[y * (W + 1) + x];
  const whole = (x, y) => x >= R && y >= R && x < W - R && y < H - R && !(sum[(y + R + 1) * (W + 1) + x + R + 1] - sum[(y - R) * (W + 1) + x + R + 1] - sum[(y + R + 1) * (W + 1) + x - R] + sum[(y - R) * (W + 1) + x - R]), src = []; for (let i = 0; i < n; i++) if (whole(i % W, i / W | 0)) src.push(i); if (src.length < 60) return null;
  const least = Math.max(W, H) / 14, X = new Int32Array(n), Y = new Int32Array(n), D = new Float32Array(n).fill(1e9), here = new Uint8Array(n); for (const i of src) here[i] = 1;
  const cost = (x, y, sx, sy, best) => { let s = 0; for (let j = -R; j <= R; j++) { let p = ((y + j) * W + x - R) * 3, q = ((sy + j) * W + sx - R) * 3; for (let i = -R; i <= R; i++, p += 3, q += 3) { const a = c[p] - c[q], b = c[p + 1] - c[q + 1], d = c[p + 2] - c[q + 2]; s += a * a + b * b + d * d; } if (s > best) return s; } return s; };
  for (const i of src) { const x = i % W, y = i / W | 0; for (let k = 0; k < 6; k++) { const s = src[rnd() * src.length | 0], sx = s % W, sy = s / W | 0; if (Math.hypot(sx - x, sy - y) < least) continue; const e = cost(x, y, sx, sy, D[i]); if (e < D[i]) { D[i] = e; X[i] = sx; Y[i] = sy; } } }
  for (let pass = 0; pass < 4; pass++) { const back = pass & 1, d = back ? 1 : -1; for (let k = 0; k < src.length; k++) { const i = src[back ? src.length - 1 - k : k], x = i % W, y = i / W | 0, go = (sx, sy) => { if (sx < R || sy < R || sx >= W - R || sy >= H - R || !here[sy * W + sx] || Math.hypot(sx - x, sy - y) < least) return; const e = cost(x, y, sx, sy, D[i]); if (e < D[i]) { D[i] = e; X[i] = sx; Y[i] = sy; } }; if (here[i + d] && D[i + d] < 1e9) go(X[i + d] - d, Y[i + d]); if (here[i + d * W] && D[i + d * W] < 1e9) go(X[i + d * W], Y[i + d * W] - d); if (D[i] < 1e9) for (let r = Math.max(W, H) >> 1; r >= 1; r >>= 1) go(Math.round(X[i] + (rnd() * 2 - 1) * r), Math.round(Y[i] + (rnd() * 2 - 1) * r)); } }
  const hw = W * 2 + 1, hh = H * 2 + 1; let hist = new Float32Array(hw * hh); const reach = Math.max(x1 - x0, y1 - y0) * .75 + 12; for (const i of src) if (D[i] < 1e9) { const x = i % W, y = i / W | 0, off = Math.max(0, x0 - x, x - x1, y0 - y, y - y1); if (off > reach) continue; let flat = 0; const p = i * 3; for (let q = 0; q < 3; q++) flat += Math.abs(c[p + q] - c[p + 3 + q]) + Math.abs(c[p + q] - c[p + W * 3 + q]); const w = .1 + Math.min(1, flat * 6); hist[(Y[i] - y + H) * hw + X[i] - x + W] += w; hist[(y - Y[i] + H) * hw + x - X[i] + W] += w; }
  hist = blur(blur(hist, hw, hh, 1), hw, hh, 1); const peaks = []; for (let y = 1; y < hh - 1; y++) for (let x = 1; x < hw - 1; x++) { const v = hist[y * hw + x]; if (v > 0 && v >= hist[y * hw + x - 1] && v > hist[y * hw + x + 1] && v >= hist[(y - 1) * hw + x] && v > hist[(y + 1) * hw + x]) peaks.push([v, x - W, y - H]); } peaks.sort((a, b) => b[0] - a[0]);
  const steps = [], add = (x, y) => { x = Math.round(x); y = Math.round(y); if (Math.abs(x) >= W || Math.abs(y) >= H || steps.some(s => Math.abs(s[0] - x) < 3 && Math.abs(s[1] - y) < 3)) return; steps.push([x, y]); }; for (const [, x, y] of peaks) { if (steps.length >= 60) break; add(x, y); } for (const [x, y] of steps.slice(0, 16)) for (const k of [2, 3]) add(x * k, y * k); for (const k of [.3, .5, .7]) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) add(a * k * W, b * k * H);
  /* every hidden pixel picks a step. A thin ring of what is known takes part, so that the pieces fit what is around them */
  const at = new Int32Array(n).fill(-1), px = [], G = many > 1500 ? 2 : 1; for (let y = 0; y < H; y += G) for (let x = 0; x < W; x += G) { let on = bad[y * W + x]; for (let j = -3; j <= 3 && !on; j++) for (let i = -3; i <= 3 && !on; i++) if (x + i >= 0 && x + i < W && y + j >= 0 && y + j < H && bad[(y + j) * W + x + i]) on = 1; if (on) { at[y * W + x] = px.length; px.push(y * W + x); } }
  const N = px.length, BIG = 1e4, col = (i, s, q) => { const x = i % W + s[0], y = (i / W | 0) + s[1]; return x < 0 || y < 0 || x >= W || y >= H ? .5 : c[(y * W + x) * 3 + q]; }, good = (i, s) => { const x = i % W + s[0], y = (i / W | 0) + s[1]; return x >= 0 && y >= 0 && x < W && y < H && !bad[y * W + x]; };
  const rim = Float32Array.from(bad), wide = Math.max(3, Math.round(Math.max(W, H) / 18)), close = blur(blur(rim, W, H, wide), W, H, wide); // right beside the subject there may be loose hairs of its own, better not copied
  const pay = steps.map(s => { const d = new Float32Array(N), away = .012 * Math.abs(s[1]) / H + .004 * Math.abs(s[0]) / W; for (let k = 0; k < N; k++) { const i = px[k]; if (!good(i, s)) { d[k] = BIG; continue; } let e = 0; for (let q = 0; q < 3; q++) e += Math.abs(c[i * 3 + q] - col(i, s, q)); d[k] = (bad[i] ? .012 * e + .35 * close[i + s[1] * W + s[0]] : 3 * e) + away; } return d; });
  const label = new Int32Array(N); for (let k = 0; k < N; k++) { let b = 1e9; for (let l = 0; l < steps.length; l++) if (pay[l][k] < b) { b = pay[l][k]; label[k] = l; } }
  const eA = [], eB = []; for (let k = 0; k < N; k++) { const i = px[k], x = i % W; if (x + G < W && at[i + G] >= 0) { eA.push(k); eB.push(at[i + G]); } if (i + W * G < n && at[i + W * G] >= 0) { eA.push(k); eB.push(at[i + W * G]); } }
  const pal = steps.map(s => { const o = new Float32Array(N * 3); for (let k = 0; k < N; k++) for (let q = 0; q < 3; q++) o[k * 3 + q] = col(px[k], s, q); return o; }), E = eA.length, join_ = (a, b, l, m) => { if (l === m) return 0; const P = pal[l], Q = pal[m]; let s = 0, g = 0; for (let q = 0; q < 3; q++) { const u = P[a * 3 + q] - Q[a * 3 + q], v = P[b * 3 + q] - Q[b * 3 + q]; s += Math.abs(u) + Math.abs(v); g += Math.abs(u - v); } return s + g * 1.5 + .02; };
  const slot = new Int32Array(N);
  for (let round = 0; round < 2; round++) for (let l = 0; l < steps.length; l++) { const who = []; for (let k = 0; k < N; k++) { slot[k] = -1; if (label[k] !== l && pay[l][k] < BIG) { slot[k] = who.length; who.push(k); } } if (who.length < 6) continue; const t = new Float32Array(who.length), a_ = [], b_ = [], ca = [], cb = []; who.forEach((k, i) => { t[i] = pay[l][k] - pay[label[k]][k]; });
    for (let e = 0; e < E; e++) { const a = eA[e], b = eB[e], p = slot[a], q = slot[b]; if (p < 0 && q < 0) continue; const la = label[a], lb = label[b], A = join_(a, b, la, lb); if (p < 0) t[q] += join_(a, b, la, l) - A; else if (q < 0) t[p] += join_(a, b, l, lb) - A; else { const B = join_(a, b, la, l), C = join_(a, b, l, lb), over = B + C - A; t[p] += C - A; t[q] -= C; if (over > 0) { a_.push(p); b_.push(q); ca.push(over); cb.push(0); } } }
    const ch = cutNet(who.length, t, a_, b_, ca, cb); who.forEach((k, i) => { if (ch[i]) label[k] = l; }); }
  /* even out the light */
  const fix = new Float32Array(n * 3), step = new Int32Array(n).fill(-1); for (let i = 0; i < n; i++) if (bad[i]) { const x = i % W, y = i / W | 0; let k = -1, far = 1e9; for (const u of [x - x % G, x - x % G + G]) for (const v of [y - y % G, y - y % G + G]) { if (u >= W || v >= H) continue; const m = at[v * W + u], d = Math.abs(u - x) + Math.abs(v - y); if (m >= 0 && d < far && good(i, steps[label[m]])) { far = d; k = label[m]; } } if (k < 0) for (let l = 0; l < steps.length; l++) if (good(i, steps[l])) { k = l; break; } step[i] = k; }
  const inner = [], near = [1, -1, W, -W], now = Float32Array.from(c), want = new Float32Array(n * 3), cnt = new Uint8Array(n); for (let i = 0; i < n; i++) if (bad[i] && step[i] >= 0) { inner.push(i); for (let q = 0; q < 3; q++) now[i * 3 + q] = col(i, steps[step[i]], q); } const base = Float32Array.from(now);
  for (const i of inner) { const x = i % W, s = steps[step[i]]; for (const d of near) { const j = i + d; if (j < 0 || j >= n || d === 1 && x === W - 1 || d === -1 && !x) continue; cnt[i]++; const o = bad[j] && step[j] >= 0 && step[j] !== step[i] ? steps[step[j]] : null; for (let q = 0; q < 3; q++) { const own = good(j, s) ? col(i, s, q) - col(j, s, q) : null, its = o && good(i, o) ? col(i, o, q) - col(j, o, q) : null; want[i * 3 + q] += own === null ? its ?? 0 : its === null ? own : (own + its) / 2; } } }
  for (let r = 0; r < 220; r++) for (let z = 0; z < inner.length; z++) { const i = inner[r & 1 ? inner.length - 1 - z : z], x = i % W; for (let q = 0; q < 3; q++) { let s = want[i * 3 + q]; if (x < W - 1) s += now[(i + 1) * 3 + q]; if (x) s += now[(i - 1) * 3 + q]; if (i + W < n) s += now[(i + W) * 3 + q]; if (i >= W) s += now[(i - W) * 3 + q]; now[i * 3 + q] += (s / cnt[i] - now[i * 3 + q]) * 1.85; } }
  for (const i of inner) for (let q = 0; q < 3; q++) fix[i * 3 + q] = now[i * 3 + q] - base[i * 3 + q];
  /* where in the photo each step was seen, to measure it again at full size */ const seen = steps.map(() => []), used = new Set(step); used.delete(-1); for (const l of used) { const [u, v] = steps[l], all = []; for (const i of src) if (D[i] < 1e9) { const p = X[i] - i % W, q = Y[i] - (i / W | 0); if (Math.abs(p - u) < 2 && Math.abs(q - v) < 2) all.push([i, 1]); else if (Math.abs(p + u) < 2 && Math.abs(q + v) < 2) all.push([Y[i] * W + X[i], 1]); } for (let k = 0; k < all.length; k += Math.max(1, all.length / 24)) seen[l].push(all[k | 0][0]); }
  return { step, steps, seen, fix, w: W, h: H, now, used: used.size };
}
// The same steps, measured again on the full-size photo, so that lines meet exactly
function exact(r, full, W, H) {
  const kx = W / r.w, ky = H / r.h, R = Math.ceil(Math.max(kx, ky) * .5) + 1, arm = Math.ceil(Math.max(kx, ky) * 3); r.far = r.steps.map(([a, b], l) => {
    const x0 = Math.round(a * kx), y0 = Math.round(b * ky), at = r.seen[l].map(i => [Math.round((i % r.w + .5) * kx), Math.round(((i / r.w | 0) + .5) * ky)]).filter(([x, y]) => x - arm >= 0 && y - arm >= 0 && x + arm < W && y + arm < H && x + x0 - arm - R >= 0 && y + y0 - arm - R >= 0 && x + x0 + arm + R < W && y + y0 + arm + R < H); if (at.length < 4) return [x0, y0];
    let best = [x0, y0], low = Infinity; const hop = Math.max(1, arm / 3 | 0); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { let e = 0; for (const [x, y] of at) for (let v = -arm; v <= arm; v += hop) for (let u = -arm; u <= arm; u += hop) { const p = ((y + v) * W + x + u) * 4, q = ((y + v + y0 + j) * W + x + u + x0 + i) * 4; e += Math.min(60, Math.abs(full[p] - full[q]) + Math.abs(full[p + 1] - full[q + 1]) + Math.abs(full[p + 2] - full[q + 2])); } e *= 1 + .002 * Math.hypot(i, j); if (e < low) { low = e; best = [x0 + i, y0 + j]; } } return best; }); return r;
}

/* ---------- where to cut ---------- */
// A good cut follows real edges: places where something near stands in front of something far. A floor that runs away smoothly is not cut
function cuts(D, S, w, h) {
  const hi = spread(D, w, h, 3, true), lo = spread(D, w, h, 3, false), n = w * h, list = []; let sN = 0; for (let i = 0; i < n; i++) sN += S[i] > .5;
  for (let t = .07; t < .94; t += .025) { let area = 0, both = 0, len = 0, sharp = 0, jump = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, on = D[i] >= t; if (on) { area++; if (S[i] > .5) both++; } if (on !== D[i + 1] >= t || on !== D[i + w] >= t) { const j = hi[i] - lo[i]; len++; jump += Math.min(.5, j); if (j > .10) sharp++; } }
    const f = area / n; if (!len || f < .012 || f > .95) continue; const fit = sN > n * .02 && sN < n * .85 ? both / Math.max(1, area + sN - both) : 0; list.push({ t, f, sharp: sharp / len, score: sharp / len * (.4 + jump / len * 1.8) * Math.min(1, len / (w * .5)) * Math.min(1, f / .05) + fit * .45, fit }); }
  list.sort((a, b) => b.score - a.score); const best = list[0]; if (!best || best.score < .22 || best.sharp < .22) return []; const second = list.find(c => Math.abs(c.t - best.t) > .16 && c.score - c.fit * .45 > .30 && c.sharp > .5 && Math.abs(c.f - best.f) > .04 && !(best.fit > .75 && c.fit > .5)); // never cut a person in two
  const both = [best, second].filter(Boolean).sort((a, b) => a.t - b.t); return both.length > 1 && 1 - both[0].f < .28 ? both.slice(1) : both; // too little is seen of the furthest part to make up the rest of it, so it stays with the middle
}
// Somebody standing on the ground is as near as the ground at their feet, so no distance parts the two. Then the outline of the subject is the cut
const ROUND = .13; // how deep a subject may be, of the whole scene
function standing(D, S, w, h) {
  const n = w * h; let s = 0, doubt = 0; for (let i = 0; i < n; i++) { s += S[i] > .5; doubt += S[i] > .15 && S[i] < .85; } if (s < n * .02 || s > n * .6 || doubt > s * .35) return null;
  for (let t = .07; t < .94; t += .025) { let a = 0, b = 0; for (let i = 0; i < n; i++) if (D[i] >= t) { a++; b += S[i] > .5; } if (b / (a + s - b) > .62) return null; } // a distance does fit
  return { t: percentile(D, .06, S), fit: 1 };
}

/* ---------- the whole job ---------- */
async function build({ full, W, H, small, w, h, in518, in320, maps, where, forceOne, quick }) {
  let D, S, guess = false;
  if (maps) { D = resize(maps.depth, maps.w, maps.h, w, h); S = resize(maps.subject, maps.w, maps.h, w, h); }
  else {
    try { if (quick) throw new Error('quick'); await start(where); say('depth', 0); const d = await ask(models.depth, in518, 518); say('subject', 0); const s = await ask(models.subject, in320, 320);
      let lo = Infinity, hi = -Infinity; for (const v of d) { if (v < lo) lo = v; if (v > hi) hi = v; } const span = Math.max(hi - lo, 1e-6); for (let i = 0; i < d.length; i++) d[i] = (d[i] - lo) / span; const a = percentile(d, .01), b = Math.max(a + .05, percentile(d, .995)); for (let i = 0; i < d.length; i++) d[i] = Math.max(0, Math.min(1, (d[i] - a) / (b - a)));
      D = resize(d, 518, 518, w, h); S = resize(s, 320, 320, w, h); }
    catch (e) { if (!quick) console.warn(e); guess = String(e.message || e); models = {}; D = new Float32Array(w * h); S = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w - .5, v = y / h - .52; D[y * w + x] = Math.min(1, .15 + .45 * step(.35, 1, y / h) + .55 * Math.exp(-(u * u * 9 + v * v * 6))); } }
  }
  say('layers', 0); const n = w * h, grey = new Float32Array(n), rgb = new Float32Array(n * 3); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) rgb[i * 3 + c] = small[i * 4 + c] / 255; grey[i] = rgb[i * 3] * .3 + rgb[i * 3 + 1] * .55 + rgb[i * 3 + 2] * .15; }
  const alone = !guess && !forceOne && standing(D, S, w, h), at = guess || forceOne ? [] : alone ? [alone] : cuts(D, S, w, h), px = Math.max(1, Math.round(Math.max(w, h) / 256)), masks = at.map(({ t }) => { const m = new Float32Array(n); for (let i = 0; i < n; i++) m[i] = alone ? step(.35, .65, S[i]) : step(t - .035, t + .035, D[i]); const g = guide(m, grey, w, h, px * 2, 6e-4), a = new Float32Array(n); for (let i = 0; i < n; i++) { const v = step(.12, .88, g[0][i] * grey[i] + g[1][i]); a[i] = v; } return { m, g, a }; });
  const layers = [], wide = resizeByte(full, W, H); let below = null; // the colours painted in behind the next layer
  for (let k = 0; k <= at.length; k++) {
    const mine = masks[k - 1], over = masks[k], known = new Float32Array(n).fill(1), solid = new Float32Array(n).fill(1);
    if (mine) { const e = spread(mine.a, w, h, px, false); for (let i = 0; i < n; i++) { known[i] = e[i] > .92 ? 1 : 0; solid[i] = mine.a[i] > .93 ? 1 : 0; } }
    let hid = null; if (over) { const m = new Float32Array(n); for (let i = 0; i < n; i++) m[i] = Math.max(over.a[i], over.m[i]); hid = spread(m, w, h, px * 3, true); for (let i = 0; i < n; i++) if (hid[i] > .04) { known[i] = 0; solid[i] = 0; } }
    let any = 0; for (let i = 0; i < n; i++) any += solid[i]; if (any < 20) { solid.fill(1); known.fill(1); }
    const depth = ease(pour(D, known, w, h, 1), w, h, 2.2 / Math.max(w, h)), smooth = pour(rgb, solid, w, h, 3); let src = null;
    if (hid) { say('hidden', k / Math.max(1, at.length)); const q = Math.min(1, 320 / Math.max(w, h)), qw = Math.round(w * q), qh = Math.round(h * q), hole = new Float32Array(n); for (let i = 0; i < n; i++) hole[i] = 1 - solid[i]; src = mend(resize(smooth, w, h, qw, qh, 3), resize(hole, w, h, qw, qh), qw, qh, 77 + k); if (src) exact(src, full, W, H); }
    // Near its outline, anything that has the colour of what is behind it is background seen between hairs or leaves, so it is let through
    let rim = null; if (mine && below) { const r = Math.max(3, Math.round(Math.max(w, h) / 19)), a = blur(blur(mine.a, w, h, r), w, h, r >> 1); const e = spread(mine.a, w, h, px * 2, false), sum = blur(e, w, h, r * 2), far = new Float32Array(n); // where the thing itself has much the same colour as what is behind it, that says nothing, so it stays whole
      for (let c = 0; c < 3; c++) { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = rgb[i * 3 + c] * e[i]; const own = blur(t, w, h, r * 2); for (let i = 0; i < n; i++) if (sum[i] > .002) far[i] = Math.max(far[i], Math.abs(own[i] / sum[i] - below[i * 3 + c])); }
      rim = { below, band: a.map((v, i) => (1 - step(.72, .93, v)) * step(.16, .30, far[i])) }; }
    layers.push({ colour: compose(full, wide, W, H, smooth, solid, src, mine, hid, w, h, rim), depth, cut: k ? at[k - 1].t : 0 }); below = smooth; say('layers', (k + 1) / (at.length + 1));
  }
  const front = masks[0]?.a, who = new Float32Array(n); let seen = 0; for (let i = 0; i < n; i++) { who[i] = front ? Math.min(front[i], .15 + S[i]) : S[i]; seen += who[i] > .5; } const sure = seen > n * .015, where_ = sure ? who : front || null;
  const mw = 96, mh = Math.max(8, Math.round(96 * h / w)), subject = resize(blur(where_ || new Float32Array(n), w, h, Math.max(1, w / 192 | 0)), w, h, mw, mh);
  const middle = where_ ? percentile(D, .5, where_) : percentile(D, .62), back = front ? percentile(D, .5, front.map(v => 1 - v)) : percentile(D, .12); let near = percentile(D, .97);
  const view = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) { view[i * 4] = view[i * 4 + 1] = view[i * 4 + 2] = D[i] * 255; view[i * 4 + 3] = 255; }
  let edge = where_ ? percentile(D, .06, where_) : middle;
  const fits = at.map(c => c.fit), top = Math.max(0, ...fits), keep = top > .5 ? fits.indexOf(top) + 1 : 1; // the layer that is the subject, for when the background is changed
  // One person is one thing: with all of the measured depth between head and feet, a tilt would shrink the legs and swell the head. So the subject gets a gentle relief of its own
  if (sure && layers[keep]) { const k = Math.min(1, ROUND / Math.max(.01, percentile(D, .95, who) - percentile(D, .05, who))), mild = v => middle + (v - middle) * k; layers[keep].depth = layers[keep].depth.map(mild); edge = mild(edge); if (keep === layers.length - 1) near = Math.max(middle, mild(near)); }
  return { keep, layers, w, h, W, H, subject, mw, mh, middle, back, near, edge, hasSubject: !!where_, cuts: at, guess, view, depth: D };
}
const resizeByte = (full, W, H) => ({ grey: i => (full[i * 4] * .3 + full[i * 4 + 1] * .55 + full[i * 4 + 2] * .15) / 255 });
// One layer at full size: the photo where it is known, borrowed texture where it was hidden, and a clean cut edge
function compose(full, wide, W, H, smooth, solid, src, mine, hid, w, h, rim) {
  const o = new Uint8ClampedArray(W * H * 4), sx = w / W, sy = h / H;
  for (let y = 0; y < H; y++) { const v = Math.max(0, Math.min(h - 1.001, (y + .5) * sy - .5)), y0 = v | 0, y1 = Math.min(h - 1, y0 + 1), fy = v - y0;
    for (let x = 0; x < W; x++) { const u = Math.max(0, Math.min(w - 1.001, (x + .5) * sx - .5)), x0 = u | 0, x1 = Math.min(w - 1, x0 + 1), fx = u - x0, i = (y * W + x) * 4, a = y0 * w + x0, b = y0 * w + x1, c = y1 * w + x0, d = y1 * w + x1, wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
      let alpha = 1; if (mine) { if (mine.a[a] + mine.a[b] + mine.a[c] + mine.a[d] < .001) { o[i] = smooth[a * 3] * 255; o[i + 1] = smooth[a * 3 + 1] * 255; o[i + 2] = smooth[a * 3 + 2] * 255; continue; } const g = mine.g, A = g[0][a] * wa + g[0][b] * wb + g[0][c] * wc + g[0][d] * wd, B = g[1][a] * wa + g[1][b] * wb + g[1][c] * wc + g[1][d] * wd; alpha = step(.12, .88, A * wide.grey(y * W + x) + B);
        if (rim && alpha > 0) { const n = rim.band[a] * wa + rim.band[b] * wb + rim.band[c] * wc + rim.band[d] * wd; if (n > .01) { let far = 0; for (let q = 0; q < 3; q++) far = Math.max(far, Math.abs(full[i + q] / 255 - (rim.below[a * 3 + q] * wa + rim.below[b * 3 + q] * wb + rim.below[c * 3 + q] * wc + rim.below[d * 3 + q] * wd))); alpha *= 1 - n * (1 - step(.05, .16, far)); } } }
      const k = solid[a] * wa + solid[b] * wb + solid[c] * wc + solid[d] * wd; if (k > .999) { o[i] = full[i]; o[i + 1] = full[i + 1]; o[i + 2] = full[i + 2]; o[i + 3] = alpha * 255; continue; }
      let r = (smooth[a * 3] * wa + smooth[b * 3] * wb + smooth[c * 3] * wc + smooth[d * 3] * wd) * 255, gn = (smooth[a * 3 + 1] * wa + smooth[b * 3 + 1] * wb + smooth[c * 3 + 1] * wc + smooth[d * 3 + 1] * wd) * 255, bl = (smooth[a * 3 + 2] * wa + smooth[b * 3 + 2] * wb + smooth[c * 3 + 2] * wc + smooth[d * 3 + 2] * wd) * 255;
      if (src && hid[a] > .04) { // one whole piece of the photo here, two mixed only right on a join
        const p = Math.max(0, Math.min(src.w - 1.001, (x + .5) * src.w / W - .5)), q = Math.max(0, Math.min(src.h - 1.001, (y + .5) * src.h / H - .5)), p0 = p | 0, q0 = q | 0, fp = p - p0, fq = q - q0, z = [q0 * src.w + p0, q0 * src.w + p0 + 1, (q0 + 1) * src.w + p0, (q0 + 1) * src.w + p0 + 1], g = [(1 - fp) * (1 - fq), fp * (1 - fq), (1 - fp) * fq, fp * fq]; let l1 = -1, g1 = 0, l2 = -1, g2 = 0;
        for (let e = 0; e < 4; e++) { const l = src.step[z[e]]; if (l < 0 || l === l1 || l === l2) continue; let s = 0; for (let f = e; f < 4; f++) if (src.step[z[f]] === l) s += g[f]; if (s > g1) { l2 = l1; g2 = g1; l1 = l; g1 = s; } else if (s > g2) { l2 = l; g2 = s; } }
        const take = l => { const [a_, b_] = src.far[l], t = (Math.max(0, Math.min(H - 1, y + b_)) * W + Math.max(0, Math.min(W - 1, x + a_))) * 4; let s = 0, R = 0, G = 0, B = 0; for (let e = 0; e < 4; e++) if (src.step[z[e]] === l && g[e] > 0) { const f = z[e] * 3; s += g[e]; R += src.fix[f] * g[e]; G += src.fix[f + 1] * g[e]; B += src.fix[f + 2] * g[e]; } s = 255 / Math.max(s, 1e-4); return [full[t] + R * s, full[t + 1] + G * s, full[t + 2] + B * s]; };
        if (l1 >= 0) { const A = take(l1), part = l2 >= 0 ? .5 - .5 * Math.min(1, (g1 - g2) * 2.5) : 0; if (part > .01) { const B = take(l2); for (let e = 0; e < 3; e++) A[e] += (B[e] - A[e]) * part; } [r, gn, bl] = A; }
      }
      const keep = k * k; o[i] = r + (full[i] - r) * keep; o[i + 1] = gn + (full[i + 1] - gn) * keep; o[i + 2] = bl + (full[i + 2] - bl) * keep; o[i + 3] = alpha * 255; } }
  return o;
}
onmessage = async e => { const { id, job } = e.data; try { const r = await build(job); postMessage({ id, done: r }, [...r.layers.flatMap(l => [l.colour.buffer, l.depth.buffer]), r.view.buffer, r.subject.buffer, r.depth.buffer]); } catch (x) { console.error(x); postMessage({ id, error: String(x.message || x) }); } };
