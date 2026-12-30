// Spatial Studio, the depth worker. It runs away from the page, so nothing freezes while it thinks.
// photo in -> how far away everything is -> the photo cut into layers -> what was hidden behind each layer, painted in.
// Nothing is uploaded: both models run here, on this device.
'use strict';
const say = (step, part) => postMessage({ step, part });
let ort_ = null, models = {};

/* ---------- the two models ---------- */
async function fetchPart(url, step, from, to) { // kept on the device after the first time
  let shelf = null; try { shelf = /^https?:/.test(url) && self.caches ? await caches.open('jellyroll-spatial-1') : null; const have = shelf && await shelf.match(url); if (have) return new Uint8Array(await have.arrayBuffer()); } catch {}
  const r = await fetch(url); if (!r.ok) throw new Error('download'); const total = +r.headers.get('content-length') || 0, zipped = r.headers.get('content-encoding'), read = r.body?.getReader?.(); if (!read) return new Uint8Array(await r.arrayBuffer());
  const parts = []; let got = 0; for (;;) { const { done, value } = await read.read(); if (done) break; parts.push(value); got += value.length; if (total && !zipped) say(step, from + (to - from) * Math.min(1, got / total)); }
  const all = new Uint8Array(got); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } try { await shelf?.put(url, new Response(all)); } catch {} return all;
}
async function start(where) {
  if (!ort_) { if (!self.ort) importScripts(where.lib); ort_ = self.ort; ort_.env.wasm.numThreads = 1; ort_.env.logLevel = 'error'; ort_.env.wasm.wasmPaths = where.mjs ? { mjs: where.mjs, wasm: where.wasm } : where.base; }
  const need = async (name, a, b) => { if (!models[name]) models[name] = await ort_.InferenceSession.create(await fetchPart(where[name], 'download', a, b), { executionProviders: ['wasm'] }); return models[name]; };
  await need('depth', 0, .92); await need('subject', .92, 1);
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
// Each missing patch looks for the most similar patch in what is known, and copies it. Coarse first, then finer.
// Gives back, for every missing pixel of a small picture, how far away its replacement is
function borrow(rgb, hole, w, h, seed) {
  let turn = seed | 1; const rnd = () => { turn ^= turn << 13; turn ^= turn >>> 17; turn ^= turn << 5; return (turn >>> 0) / 4294967296; };
  const sizes = []; for (let k = 1; Math.max(w, h) / k > 40 && sizes.length < 4; k *= 2) sizes.push([Math.max(12, Math.round(w / k)), Math.max(12, Math.round(h / k))]); if (!sizes.length) sizes.push([w, h]); let nx, ny, pw, ph; const R = 3;
  for (let l = sizes.length - 1; l >= 0; l--) {
    const [W, H] = sizes[l], c = resize(rgb, w, h, W, H, 3), m = resize(hole, w, h, W, H), bad = new Uint8Array(W * H), miss = [], src = []; for (let i = 0; i < W * H; i++) bad[i] = m[i] > .02;
    const near = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (bad[y * W + x]) { miss.push(y * W + x); for (let j = Math.max(0, y - R); j <= Math.min(H - 1, y + R); j++) for (let i = Math.max(0, x - R); i <= Math.min(W - 1, x + R); i++) near[j * W + i] = 1; }
    for (let y = R; y < H - R; y++) for (let x = R; x < W - R; x++) if (!near[y * W + x]) src.push(y * W + x); if (src.length < 30) return null;
    const X = new Int32Array(W * H), Y = new Int32Array(W * H), D = new Float32Array(W * H), ok = (x, y) => x >= R && y >= R && x < W - R && y < H - R && !near[y * W + x];
    for (const i of miss) { const x = i % W, y = i / W | 0; let sx = -1, sy = -1; if (nx) { const u = Math.min(pw - 1, x * pw / W | 0), v = Math.min(ph - 1, y * ph / H | 0), q = v * pw + u; if (nx[q] >= 0) { sx = Math.round((nx[q] - u) * W / pw + x); sy = Math.round((ny[q] - v) * H / ph + y); } } if (!ok(sx, sy)) { const s = src[rnd() * src.length | 0]; sx = s % W; sy = s / W | 0; } X[i] = sx; Y[i] = sy; }
    const cost = (x, y, sx, sy, best) => { let s = 0; for (let j = -R; j <= R; j++) { const v = y + j; if (v < 0 || v >= H) continue; for (let i = -R; i <= R; i++) { const u = x + i; if (u < 0 || u >= W) continue; const p = (v * W + u) * 3, q = ((sy + j) * W + sx + i) * 3, a = c[p] - c[q], b = c[p + 1] - c[q + 1], d = c[p + 2] - c[q + 2]; s += (a * a + b * b + d * d) * (bad[v * W + u] ? 1 : 2.5); } if (s > best) return s; } return s; };
    const rounds = l === 0 ? 2 : 4;
    for (let n = 0; n < rounds; n++) {
      if (nx || n) paint(); for (const i of miss) D[i] = cost(i % W, i / W | 0, X[i], Y[i], 1e9);
      for (let pass = 0; pass < 3; pass++) { const back = pass & 1, d = back ? 1 : -1; for (let k = 0; k < miss.length; k++) { const i = miss[back ? miss.length - 1 - k : k], x = i % W, y = i / W | 0, go = (sx, sy) => { if (!ok(sx, sy)) return; const e = cost(x, y, sx, sy, D[i]); if (e < D[i]) { D[i] = e; X[i] = sx; Y[i] = sy; } };
        if (x + d >= 0 && x + d < W && bad[i + d]) go(X[i + d] - d, Y[i + d]); if (y + d >= 0 && y + d < H && bad[i + d * W]) go(X[i + d * W], Y[i + d * W] - d); for (let r = Math.max(W, H); r >= 1; r >>= 1) go(Math.round(X[i] + (rnd() * 2 - 1) * r), Math.round(Y[i] + (rnd() * 2 - 1) * r)); } }
      paint();
    }
    function paint() { const sum = new Float32Array(miss.length * 3); miss.forEach((i, k) => { const x = i % W, y = i / W | 0; let w_ = 0; for (let j = -1; j <= 1; j++) for (let e = -1; e <= 1; e++) { const u = x + e, v = y + j; if (u < 0 || v < 0 || u >= W || v >= H) continue; const q = v * W + u; if (!bad[q]) continue; const sx = X[q] - e, sy = Y[q] - j; if (sx < 0 || sy < 0 || sx >= W || sy >= H || bad[sy * W + sx]) continue; const g = e || j ? .5 : 1, s = (sy * W + sx) * 3; for (let ch = 0; ch < 3; ch++) sum[k * 3 + ch] += c[s + ch] * g; w_ += g; } if (w_) for (let ch = 0; ch < 3; ch++) sum[k * 3 + ch] /= w_; else for (let ch = 0; ch < 3; ch++) sum[k * 3 + ch] = c[i * 3 + ch]; }); miss.forEach((i, k) => { for (let ch = 0; ch < 3; ch++) c[i * 3 + ch] = sum[k * 3 + ch]; }); }
    nx = new Int32Array(W * H).fill(-1); ny = new Int32Array(W * H).fill(-1); for (const i of miss) { nx[i] = X[i]; ny[i] = Y[i]; } pw = W; ph = H;
  }
  return { nx, ny, w: pw, h: ph };
}

/* ---------- where to cut ---------- */
// A good cut follows real edges: places where something near stands in front of something far. A floor that runs away smoothly is not cut
function cuts(D, S, w, h) {
  const hi = spread(D, w, h, 3, true), lo = spread(D, w, h, 3, false), n = w * h, list = []; let sN = 0; for (let i = 0; i < n; i++) sN += S[i] > .5;
  for (let t = .07; t < .94; t += .025) { let area = 0, both = 0, len = 0, sharp = 0, jump = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, on = D[i] >= t; if (on) { area++; if (S[i] > .5) both++; } if (on !== D[i + 1] >= t || on !== D[i + w] >= t) { const j = hi[i] - lo[i]; len++; jump += Math.min(.5, j); if (j > .10) sharp++; } }
    const f = area / n; if (!len || f < .012 || f > .95) continue; const fit = sN > n * .02 && sN < n * .85 ? both / Math.max(1, area + sN - both) : 0; list.push({ t, f, sharp: sharp / len, score: sharp / len * (.4 + jump / len * 1.8) * Math.min(1, len / (w * .5)) * Math.min(1, f / .05) + fit * .45, fit }); }
  list.sort((a, b) => b.score - a.score); const best = list[0]; if (!best || best.score < .22 || best.sharp < .22) return []; const second = list.find(c => Math.abs(c.t - best.t) > .16 && c.score - c.fit * .45 > .30 && c.sharp > .5 && Math.abs(c.f - best.f) > .04 && !(best.fit > .75 && c.fit > .6)); // never cut a person in two
  return [best, second].filter(Boolean).sort((a, b) => a.t - b.t);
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
    try { if (quick) throw new Error('quick'); say('download', 0); await start(where); say('depth', 0); const d = await ask(models.depth, in518, 518); say('subject', 0); const s = await ask(models.subject, in320, 320);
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
    if (hid) { say('hidden', k / Math.max(1, at.length)); const q = Math.min(1, 288 / Math.max(w, h)), qw = Math.round(w * q), qh = Math.round(h * q), hole = new Float32Array(n); for (let i = 0; i < n; i++) hole[i] = 1 - solid[i]; src = borrow(resize(smooth, w, h, qw, qh, 3), resize(hole, w, h, qw, qh), qw, qh, 77 + k); }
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
      if (src && hid[a] > .04) { const p = (x + .5) * src.w / W - .5, q = (y + .5) * src.h / H - .5, p0 = Math.floor(p), q0 = Math.floor(q); let R = 0, G = 0, Bl = 0, s = 0; for (let j = 0; j < 2; j++) for (let e = 0; e < 2; e++) { const X = p0 + e, Y = q0 + j; if (X < 0 || Y < 0 || X >= src.w || Y >= src.h) continue; const z = Y * src.w + X; if (src.nx[z] < 0) continue; const f = (e ? p - p0 : 1 - p + p0) * (j ? q - q0 : 1 - q + q0), tx = Math.round(x + (src.nx[z] - X) * W / src.w), ty = Math.round(y + (src.ny[z] - Y) * H / src.h); if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue; const t = (ty * W + tx) * 4; R += full[t] * f; G += full[t + 1] * f; Bl += full[t + 2] * f; s += f; } if (s > .01) { const m = .88; r += (R / s - r) * m; gn += (G / s - gn) * m; bl += (Bl / s - bl) * m; } }
      const keep = k * k; o[i] = r + (full[i] - r) * keep; o[i + 1] = gn + (full[i + 1] - gn) * keep; o[i + 2] = bl + (full[i + 2] - bl) * keep; o[i + 3] = alpha * 255; } }
  return o;
}
onmessage = async e => { const { id, job } = e.data; try { const r = await build(job); postMessage({ id, done: r }, [...r.layers.flatMap(l => [l.colour.buffer, l.depth.buffer]), r.view.buffer, r.subject.buffer, r.depth.buffer]); } catch (x) { console.error(x); postMessage({ id, error: String(x.message || x) }); } };
