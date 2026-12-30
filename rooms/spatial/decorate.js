// Spatial Studio, decorating: adding charms, moving them by hand, arranging many at once, and going back a step.
// A charm keeps its place on the photo and its real distance, so what you put behind someone stays behind them.
'use strict';

let picked = 0, serial = 1, stay = false, brush = 'Star', hueNow = '', stuffNow = '', placeNow = 'In front';
const one = () => charms.find(c => c.id === picked), PLACE_NAMES = ['Behind', 'Around', 'In front', 'Close up'], MOST = 120;
// Which of the four places a distance belongs to
const placeOf = d => { const p = places(); return PLACE_NAMES.reduce((a, b) => Math.abs(p[b] - d) < Math.abs(p[a] - d) ? b : a); };

/* ---------- one step back, one step forward ---------- */
const Past = {
  list: [], at: -1, timer: 0,
  take() { return JSON.stringify({ charms, frame: S.frame }); },
  reset() { this.list = [this.take()]; this.at = 0; },
  mark(soon) { clearTimeout(this.timer); if (soon) { this.timer = setTimeout(() => this.mark(), 350); return; } this.timer = 0; const now = this.take(); if (now === this.list[this.at]) return; this.list.splice(this.at + 1); this.list.push(now); if (this.list.length > 80) this.list.shift(); this.at = this.list.length - 1; this.show(); keepCharms(); },
  go(d) { if (this.timer) this.mark(); const n = this.at + d; if (!this.list[n]) return; this.at = n; const o = JSON.parse(this.list[n]); charms = o.charms; S.frame = o.frame; if (!one()) picked = 0; save(); keepCharms(); Tools.render(); Clock.redraw(); },
  can(d) { return !!this.list[this.at + d] || d < 0 && !!this.timer; }, show() { for (const [id, d] of [['undo', -1], ['redo', 1]]) if ($(id)) $(id).disabled = !this.can(d); },
};
const edited = soon => { Past.mark(soon); Clock.redraw(); };

/* ---------- one charm ---------- */
const newCharm = (name, u, v, d, size, x = {}) => ({ id: serial++, name, u, v, d, size, rot: 0, seed: (Math.sin(serial * 91.7) * 9973 % 1 + 1) % 1, ...x });
const inFrame = (x, y, F = frameOf()) => toPhoto(F, x * F.fw / 2, y * F.fh / 2); // x and y from -1 to 1 across the picture
function addCharm(name, u, v) {
  if (charms.length >= MOST) return toast(`A scene holds up to ${MOST} decorations. Take one away first.`); const F = frameOf(); if (u === undefined) { const n = charms.length, a = n * 2.4, r = Math.min(.62, .12 + .11 * Math.sqrt(n)); [u, v] = inFrame(Math.cos(a) * r, Math.sin(a) * r, F); }
  const c = newCharm(name, u, v, places()[placeNow], .20 * Math.min(1.6, 2 / F.unit), { rot: Math.round((Math.sin(serial * 12.9) * 16)), ...(hueNow ? { hue: hueNow } : {}), ...(stuffNow ? { stuff: stuffNow } : {}) }); charms.push(c); picked = c.id; brush = name; edited(); return c;
}
function removeCharm() { if (!one()) return; charms = charms.filter(c => c.id !== picked); picked = 0; edited(); Tools.render(); }
function twinCharm() { const c = one(); if (!c) return; if (charms.length >= MOST) return toast(`A scene holds up to ${MOST} decorations. Take one away first.`); const F = frameOf(), d = { ...c, id: serial++, u: c.u + .09 * F.unit / F.sx, v: c.v + .06 * F.unit / F.sy, seed: (c.seed + .37) % 1, auto: false }; charms.push(d); picked = d.id; edited(); Tools.render(); }
// Depth is real, so bringing a charm forward moves it nearer, just past the next one
function shiftCharm(dir) { const c = one(); if (!c) return; const next = charms.filter(q => q !== c && (q.d - c.d) * dir > .001).sort((a, b) => (a.d - b.d) * dir)[0], step = next && Math.abs(next.d - c.d) < .25 ? Math.abs(next.d - c.d) + .03 : .10; c.d = clamp(c.d + dir * step, 0, 1.9); c.auto = false; edited(); Tools.render(); }
const setCharm = (k, v, soon = true) => { const c = one(); if (!c) return; if (v === '' || v === undefined) delete c[k]; else c[k] = v; c.auto = false; edited(soon); };

/* ---------- arranging many ---------- */
const dice = seed => { let a = seed >>> 0 || 1; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const ARRANGE = { Scatter: 'Loosely, all over', Symmetrical: 'The same on both sides', Corners: 'Clusters in the corners', Border: 'A frame round the edge', 'Around the subject': 'A ring that goes behind and in front', Celestial: 'A small sky above', 'Minimal sparkle': 'A few small twinkles' };
const Auto = { style: 'Scatter', from: 'All', many: 12, size: 100, vary: 50, seed: 7 };
const subjectAt = (u, v) => { const m = photo.map, x = clamp(Math.floor(u * m.mw), 0, m.mw - 1), y = clamp(Math.floor(v * m.mh), 0, m.mh - 1); return u < 0 || v < 0 || u > 1 || v > 1 ? 0 : m.subject[y * m.mw + x]; };
function subjectBox(F) { // where the subject is in the picture, from -1 to 1
  const m = photo.map; let a = 9, b = -9, c = 9, d = -9, n = 0; if (m.hasSubject) for (let y = 0; y < m.mh; y += 2) for (let x = 0; x < m.mw; x += 2) if (m.subject[y * m.mw + x] > .5) { const [p, q] = toWorld(F, (x + .5) / m.mw, (y + .5) / m.mh), X = p / F.fw * 2, Y = q / F.fh * 2; if (Math.abs(X) > 1.05 || Math.abs(Y) > 1.05) continue; n++; a = Math.min(a, X); b = Math.max(b, X); c = Math.min(c, Y); d = Math.max(d, Y); } return n > 6 ? { x: (a + b) / 2, y: (c + d) / 2, w: (b - a) / 2, h: (d - c) / 2 } : { x: 0, y: 0, w: .45, h: .5 };
}
function arrange() {
  const F = frameOf(), r = dice(Auto.seed * 7919 + 13), P = places(), box = subjectBox(F), n = Auto.many, quiet = Auto.style === 'Minimal sparkle', sky = Auto.style === 'Celestial', spread = Auto.vary / 100, fresh = [], unit = (quiet ? .085 : .15) * Auto.size / 100 * Math.min(1.6, 2 / F.unit) * Math.min(1.25, Math.sqrt(14 / Math.max(8, n)) + .25);
  const pool = quiet ? ['Sparkle', 'Twinkle', 'Sparkle', 'Chrome star', 'Digital sparkle'].filter(q => CHARMS[q]) : sky ? CHARM_NAMES.filter(q => CHARMS[q].in === 0) : Auto.from === 'One' ? [brush] : Auto.from === 'All' ? CHARM_NAMES : CHARM_NAMES.filter(q => CHARMS[q].in === LIBRARY.indexOf(Auto.from)), deck = []; const draw_ = () => { if (!deck.length) { const p = [...pool]; while (p.length) deck.push(p.splice(Math.floor(r() * p.length), 1)[0]); } return deck.pop(); };
  const put = (x, y, where, k = 1, extra = {}) => { const [u, v] = inFrame(x, y, F), size = unit * k * mix(1, .55 + r() * 1.0, spread) * (where === 'Behind' ? 1.15 : where === 'Close up' ? 1.25 : 1); fresh.push(newCharm(extra.name || draw_(), u, v, P[where] + (r() - .5) * .07, size, { rot: Math.round((r() - .5) * 44), auto: true, ...(hueNow ? { hue: hueNow } : {}), ...(stuffNow ? { stuff: stuffNow } : {}), ...extra })); };
  const face = (x, y) => Math.abs(x - box.x) < box.w * .75 && y > box.y - box.h * .2; // where a face would be
  const clear = (x, y) => { const [u, v] = inFrame(x, y, F); return subjectAt(u, v) < .35; }, tall = F.fh / F.fw, apart = (x, y, list, min) => list.every(q => Math.hypot((q[0] - x), (q[1] - y) * tall) > min);
  // Tries many spots and keeps the one with the most room. Nothing in front of the subject unless there is no other room
  const roomy = (test, list, tries = 40) => { let best = null, top = -1; for (let i = 0; i < tries; i++) { const p = test(); if (!p) continue; const gap = list.length ? Math.min(...list.map(q => Math.hypot(q[0] - p[0], (q[1] - p[1]) * tall))) : 1, s = Math.min(gap, .9) * (clear(...p) ? 1 : face(...p) ? .04 : .35); if (s > top) { top = s; best = p; } } best = best || [r() * 2 - 1, r() * 2 - 1]; list.push(best); return best; };
  const where = (x, y) => { const q = r(); return clear(x, y) ? q < .42 ? 'Behind' : q < .62 ? 'Around' : q < .94 ? 'In front' : 'Close up' : q < .30 ? 'Behind' : 'In front'; }, seen = [];
  if (Auto.style === 'Scatter' || quiet) for (let i = 0; i < n; i++) { const [x, y] = roomy(() => [(r() * 2 - 1) * .92, (r() * 2 - 1) * .94], seen); put(x, y, where(x, y)); }
  else if (Auto.style === 'Symmetrical') for (let i = 0; i < Math.ceil(n / 2); i++) { const [x, y] = roomy(() => [.12 + r() * .80, (r() * 2 - 1) * .92], seen), w = where(x, y), at = fresh.length; put(x, y, w); const a = fresh[at], [u, v] = inFrame(-x, y, F); if (fresh.length < n) fresh.push({ ...a, id: serial++, u, v, rot: -a.rot, yaw: -34 }); }
  else if (Auto.style === 'Corners') { const spots = [[-1, 1], [1, -1], [1, 1], [-1, -1]]; for (let i = 0; i < n; i++) { const [sx, sy] = spots[i % 4], [x, y] = roomy(() => { const a = r() * Math.PI / 2, q = Math.sqrt(r()) * .55; return [sx * (.93 - Math.cos(a) * q), sy * (.95 - Math.sin(a) * q / tall * 1.1)]; }, seen, 24); put(x, y, i % 3 === 2 && clear(x, y) ? 'Behind' : i % 5 === 4 ? 'Close up' : 'In front', 1.1); } }
  else if (Auto.style === 'Border') { const W = F.fw, H = F.fh, L = 2 * (W + H); for (let i = 0; i < n; i++) { let q = ((i + (r() - .5) * .3 * spread) / n * L + L) % L, x, y; if (q < W) { x = q / W * 2 - 1; y = 1; } else if (q < W + H) { x = 1; y = 1 - (q - W) / H * 2; } else if (q < 2 * W + H) { x = 1 - (q - W - H) / W * 2; y = -1; } else { x = -1; y = (q - 2 * W - H) / H * 2 - 1; } put(x * .88, y * (1 - .12 * W / H), i % 4 === 1 && clear(x * .88, y * .9) ? 'Behind' : 'In front'); } }
  else if (Auto.style === 'Around the subject') for (let i = 0; i < n; i++) { const a = (i + (r() - .5) * .5) / n * TAU, k = 1.06 + r() * .20, x = clamp(box.x + Math.cos(a) * Math.max(.3, box.w) * k, -.92, .92), y = clamp(box.y + Math.sin(a) * Math.max(.3, box.h) * k * .96, -.93, .93), up = Math.sin(a); put(x, y, up > .25 ? 'Behind' : up < -.45 ? 'In front' : i % 2 ? 'Around' : 'In front'); }
  else for (let i = 0; i < n; i++) { const [x, y] = roomy(() => { const a = Math.PI * r(), q = .45 + r() * .55; return [Math.cos(a) * q * .92, .10 + Math.sin(a) * q * .84]; }, seen); put(x, y, r() < .6 ? 'Behind' : 'In front', i < 2 ? 1.5 : .9); }
  charms = [...charms.filter(c => !c.auto), ...fresh].slice(0, MOST); picked = 0; edited(); Tools.render();
}
const clearCharms = () => { if (!charms.length) return; charms = []; picked = 0; edited(); Tools.render(); toast('Cleared. Undo brings them back.'); };

/* ---------- by hand, on the picture ---------- */
let seenNow = null; // what the preview last showed: { moment, F }
const editing = () => Tools.tab === 'Decorate' && !Clock.playing && view_ !== 'Original' && !Video.busy && !!photo;
function screenOf(c, v = stage.see(seenNow.cam)) { const d = V3.sub([c.x, c.y, c.z], v.eye), z = Math.max(.05, V3.dot(d, v.fwd)); return { x: .5 + V3.dot(d, v.r) / z / v.tan[0] / 2, y: .5 - V3.dot(d, v.u) / z / v.tan[1] / 2, r: c.r / z / v.tan[1] / 2, z }; } // r is a share of the picture's height
function under(x, y) { if (!seenNow) return null; const v = stage.see(seenNow.cam), ar = stage.canvas.width / stage.canvas.height; let best = null, near = 1e9; for (const c of seenNow.charms) { const s = screenOf(c, v), d = Math.hypot((x - s.x) * ar, y - s.y); if (d > Math.max(s.r * .95, .022) || s.z >= near && d > s.r * .3) continue; const score = s.z + d / Math.max(s.r, .01) * .4; if (score < near) { near = score; best = c; } } return best && charms.find(c => c.id === best.id); }
const Box = { // the frame round the chosen charm, with its handles
  el: null,
  make() { const h = (cls, label, mark) => { const b = el('button', { className: 'h ' + cls, type: 'button' }); b.dataset.do = cls; b.setAttribute('aria-label', label); b.title = label; if (mark) b.append(svg(mark)); return b; }; this.el = el('div', { id: 'pick', hidden: true }, h('size', 'Drag to change the size', '<path d="M8 16L16 8M10 7h7v7M7 10v7h7"/>'), h('turn', 'Drag to turn', '<path d="M18 9a7 7 0 1 0 1 5M19 4v5h-5"/>'), h('gone', 'Remove', '<path d="M6 6l12 12M18 6L6 18"/>'), h('twin', 'Duplicate', '<path d="M8 8h12v12H8zM4 16V4h12"/>')); $('stage').append(this.el);
    this.el.querySelector('.gone').onclick = removeCharm; this.el.querySelector('.twin').onclick = twinCharm;
    for (const k of ['size', 'turn']) { const b = this.el.querySelector('.' + k); let from = null; b.onpointerdown = e => { e.stopPropagation(); b.setPointerCapture(e.pointerId); const c = one(), r = this.el.getBoundingClientRect(), mx = r.left + r.width / 2, my = r.top + r.height / 2; if (c) from = { mx, my, d: Math.hypot(e.clientX - mx, e.clientY - my), a: Math.atan2(e.clientY - my, e.clientX - mx), size: c.size, rot: c.rot || 0 }; }; b.onpointermove = e => { const c = one(); if (!from || !c) return; if (k === 'size') c.size = clamp(from.size * Math.hypot(e.clientX - from.mx, e.clientY - from.my) / Math.max(8, from.d), .02, 1.6); else { let a = from.rot + (Math.atan2(e.clientY - from.my, e.clientX - from.mx) - from.a) / RAD; a = mod(a + 180, 360) - 180; if (e.shiftKey) a = Math.round(a / 15) * 15; c.rot = Math.round(a); } c.auto = false; edited(true); refresh(); }; b.onpointerup = b.onpointercancel = () => { from = null; Tools.render(); };
      b.onkeydown = e => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key], c = one(); if (!d || !c) return; e.preventDefault(); e.stopPropagation(); if (k === 'size') c.size = clamp(c.size * (1 + d * .05), .02, 1.6); else c.rot = mod((c.rot || 0) + d * 5 + 180, 360) - 180; c.auto = false; edited(true); refresh(); }; } },
  show() { const c = editing() && seenNow?.charms.find(q => q.id === picked); this.el.hidden = !c; if (!c) return; const s = screenOf(c), h = $('stage').clientHeight, r = Math.max(22, s.r * h * 1.08), q = one(); this.el.style.cssText = `left:${s.x * 100}%;top:${s.y * 100}%;width:${r * 2}px;height:${r * 2}px;transform:translate(-50%,-50%) rotate(${q.rot || 0}deg)`; this.el.style.setProperty('--back', `${-(q.rot || 0)}deg`); },
};
const nudge = (dx, dy) => { const c = one(); if (!c) return; const F = frameOf(), k = .02; const [x, y] = toWorld(F, c.u, c.v), [u, v] = toPhoto(F, x + dx * k, y + dy * k); c.u = u; c.v = v; c.auto = false; edited(true); refresh(); };
let refreshId = 0; const refresh = () => { if (!refreshId) refreshId = requestAnimationFrame(() => { refreshId = 0; for (const i of $('panel').querySelectorAll('input[data-k]')) { const c = one(); if (c && document.activeElement !== i && i.live) i.live(); } }); };

/* ---------- pictures for the library: every tile is the real charm under the real light ---------- */
const Shelf = {
  done: new Map(), queue: [], id: 0, key: '', stamp: 0,
  tile(name, hue, stuff) { const key = [name, hue || '', stuff || ''].join('|'), c = canvasOf(112, 112), have = this.done.get(key); if (have) c.getContext('2d').drawImage(have, 0, 0); else { this.queue.push([key, name, hue, stuff, c]); this.wake(); } return c; },
  wake() { if (!this.id) this.id = setTimeout(() => this.work(), 30); },
  work() { this.id = 0; if (document.hidden || Video.busy) return void (this.queue.length && (this.id = setTimeout(() => this.work(), 600))); const began = performance.now(); this.queue = this.queue.filter(q => q[4].isConnected); while (this.queue.length && performance.now() - began < 40) { const [key, name, hue, stuff, c] = this.queue.shift(); let have = this.done.get(key); if (!have) { have = canvasOf(112, 112); try { this.draw(have, name, hue, stuff); } catch (e) { console.error(e); return; } if (this.done.size > 400) this.done.clear(); this.done.set(key, have); } c.getContext('2d').drawImage(have, 0, 0); } if (this.queue.length) this.id = setTimeout(() => this.work(), 16); },
  draw(to, name, hue, stuff) {
    const T = small_(); if (T.lost) return; const C = CHARMS[name], st = stuff || C.stuff, h = hue || C.hue, dark = st === 'Light', g = [.93, .89, .83], d = [.17, .15, .20], l = LIGHTS['Soft daylight']; T.size(112, 112); T.photo(plain(dark));
    const s = 1.02 / Math.max(.42, charmMesh(name).far) * .5 * 1.55, kind = KIND[st]; T.render([{ cam: { eye: [0, 0, LENS], at: [0, 0, 0], fov: 40 * RAD }, charms: [{ name, stuff: st, x: 0, y: 0, z: .3, m: turned(.38, .16, 0), s, rgb: rgb(HUES[h] || h), alpha: 1, kind, mode: h === 'Rainbow' ? 1 : h === 'Clear' ? 2 : 0, seed: .3, gloss: .8, part: KIND[C.solid || (SEE_THROUGH.has(st) || st === 'Light' || st === 'Chrome' ? st : 'Glossy')], bend: .55, glow: 0, lit: 1 }], lamps: [], flares: dark ? [{ at: [0, 0, .1], size: 1, rgb: rgb(HUES[h] || h), a: .5 }] : [], copies: [{ light: true }] }],
      { sun: l.sun, key: l.key, amb: l.amb, rim: l.rim, soft: 1.2, shadow: .55, reach: 1.7, deep: 0, middle: 0, back: 0, apart: 0, relief: 0, far: LENS, out: .5, photo: [.5, .5, 2, 2], spin: [1, 0], photoBack: true, finish: PLAIN_FINISH }); to.getContext('2d').drawImage(T.canvas, 0, 0);
  },
};
const PLAIN_FINISH = { uGrade: [0, 0, 0, 0], uBack: 1, uA: [1, 1, 1], uB: [1, 1, 1], uAngle: 0, uLamp: 0, uTex: 0, uBackSeen: 1, uSeen: 1, uOcc: 0, uBlur: 0, uBlurAt: 3, uGrain: 0, uDust: 0, uLeak: 0, uFlick: 0, uVig: 0, uTick: 0, uTurn: 0 }, plains = {};
function plain(dark) { return plains[dark] ||= (() => { const c = canvasOf(16, 16), g = c.getContext('2d'); g.fillStyle = dark ? '#2c2734' : '#efe6d9'; g.fillRect(0, 0, 16, 16); const m = canvasOf(64, 64), q = m.getContext('2d'), a = q.createLinearGradient(0, 0, 64, 64); a.addColorStop(0, '#ffe9d6'); a.addColorStop(.5, '#d9c7e8'); a.addColorStop(1, '#6f8fb8'); q.fillStyle = a; q.fillRect(0, 0, 64, 64); return { id: dark ? 'night' : 'day', W: 16, H: 16, w: 2, h: 2, layers: [{ colour: new Uint8ClampedArray(g.getImageData(0, 0, 16, 16).data), depth: new Float32Array(4) }], mood: m }; })(); }
let shelfStage = null; const small_ = () => shelfStage ||= new SpatialStage(canvasOf(112, 112), { samples: 4, quiet: true });

/* ---------- kept on this device between visits ---------- */
const keepCharms = () => { try { localStorage.setItem('jellyroll-spatial-charms-1', JSON.stringify({ charms, sample: photo?.sample || '' })); } catch {} };
const isCharm = c => c && CHARMS[c.name] && ['u', 'v', 'd', 'size', 'seed'].every(k => Number.isFinite(c[k])) && (!c.stuff || STUFF.includes(c.stuff)) && (!c.hue || c.hue in HUES || isColour(c.hue));
