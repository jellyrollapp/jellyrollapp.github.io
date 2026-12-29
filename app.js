// Jellyroll: settings, interface, prints, preview and export. Made for @jellyfees.
'use strict';

const $ = id => document.getElementById(id);
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const luma = hex => { const [r, g, b] = rgb(hex); return r * .3 + g * .59 + b * .11; };
const clone = x => JSON.parse(JSON.stringify(x));
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };

/* ---------- presets ---------- */
const FILM_KEYS = ['strength', 'exposure', 'contrast', 'colour', 'warmth', 'tint', 'fade', 'flash', 'vignette', 'soft', 'glow', 'grain', 'chemistry'];
const film = (...v) => Object.fromEntries(FILM_KEYS.map((k, i) => [k, v[i]]));
const FILMS = {
  'As shot': film(100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0),
  Summer: film(100, 12, 8, 6, 14, -3, 30, 6, 18, 30, 24, 12, 8),
  Fridge: film(100, 4, -8, -14, -16, -10, 34, 0, 28, 38, 22, 14, 20),
  Disco: film(100, 6, 26, 16, 4, 10, 6, 62, 58, 14, 26, 14, 4),
  Attic: film(100, 6, -18, -34, 40, 6, 52, 0, 40, 48, 26, 22, 66),
  Dream: film(100, 16, -14, -6, 10, 16, 30, 6, 12, 58, 78, 10, 10),
  Slate: film(100, 2, 22, -100, 0, 0, 16, 8, 46, 24, 18, 26, 6),
};
const SHAPES = { // print height per width, picture box [left, top, right, bottom]
  Square: { h: 1.215, pic: [.056, .066, .944, .800] }, Mini: { h: 1.59, pic: [.074, .070, .926, .800] },
  Wide: { h: .80, pic: [.042, .070, .958, .800] }, Slim: { h: 1.40, pic: [.052, .046, .948, .860] }, Tiny: { h: 1.30, pic: [.10, .10, .90, .80] },
};
const frame = (paper, texture, dust, yellow, wear, torn, corners) => ({ paper, texture, dust, yellow, wear, torn, corners });
const FRAMES = {
  Fresh: frame('#f8f7f4', 16, 0, 0, 0, 0, 14), Album: frame('#f4f2ec', 26, 5, 6, 3, 0, 14), Shoebox: frame('#f0eadb', 50, 40, 52, 34, 2, 18),
  Wallet: frame('#efebe0', 100, 80, 34, 92, 8, 34), Ripped: frame('#f3efe5', 100, 34, 18, 30, 78, 8),
  Ink: frame('#1a191c', 60, 34, 0, 26, 0, 22), Jelly: frame('#e96a8c', 50, 12, 0, 6, 0, 30), Mint: frame('#bfe3d2', 50, 12, 0, 6, 0, 30),
};
const HANDS = ['Reenie Beanie', 'Caveat', 'Nothing You Could Do', 'Covered By Your Grace', 'Gochi Hand', 'Homemade Apple', 'Rock Salt', 'Permanent Marker'];
const FONTS = { Light: '300 1px Figtree', Bold: '700 1px Figtree', Chunky: '400 1px "Bagel Fat One"', Serif: '400 1px "DM Serif Display"', Italic: 'italic 400 1px "DM Serif Display"', Tall: '400 1px Anton', Pencil: '400 1px "Reenie Beanie"', Note: '400 1px Caveat', Marker: '400 1px "Permanent Marker"', Letter: '400 1px "Homemade Apple"' };
const INKS = ['#20232e', '#27409e', '#a81c2a', '#1f6343', '#ffffff'];
const COLOURS = ['#141216', '#ffffff', '#d5124a', '#ffd23f', '#3457e0', '#a6dc2f'];
const lines = (g, W, H, step, col, w, vert) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let y = step; y < H; y += step) { g.moveTo(0, y); g.lineTo(W, y); } if (vert) for (let x = step; x < W; x += step) { g.moveTo(x, 0); g.lineTo(x, H); } g.stroke(); };
const sweep = (g, W, H, ...cols) => { const q = g.createLinearGradient(0, 0, W * .3, H); cols.forEach((c, i) => q.addColorStop(i / (cols.length - 1), c)); g.fillStyle = q; g.fillRect(0, 0, W, H); };
const BACKS = {
  Paper: ['#ffffff'], Fog: ['#e9e7ec'], Custard: ['#f6e3a1'], Raspberry: ['#cf1f4c'], Midnight: ['#15131c'], Lime: ['#c5ec4b'],
  Sky: ['#cfe3f2', (g, W, H) => sweep(g, W, H, '#a9cdea', '#e6eff3', '#fbe9dc')], Dusk: ['#6b4a7c', (g, W, H) => sweep(g, W, H, '#28305e', '#8a4f7d', '#ef9a72')], Blush: ['#f7ced6', (g, W, H) => sweep(g, W, H, '#ffe3e4', '#f4b3c4')],
  Exercise: ['#fbfaf4', (g, W, H) => { lines(g, W, H, 58, '#a9c4e2', 2.5); g.fillStyle = '#e58a94'; g.fillRect(120, 0, 3, H); }],
  Graph: ['#f7f8f6', (g, W, H) => lines(g, W, H, 54, '#c9d6d2', 2, true)],
  Picnic: ['#ffffff', (g, W, H) => { g.fillStyle = '#d5124a73'; for (let x = 0; x < W; x += 144) g.fillRect(x, 0, 72, H); for (let y = 0; y < H; y += 144) g.fillRect(0, y, W, 72); }],
  Diner: ['#f4efe6', (g, W) => { g.fillStyle = '#1d1a22'; for (let y = 0; y < 20; y++) for (let x = 0; x < 11; x++) if ((x + y) % 2) g.fillRect(x * W / 10, y * W / 10, W / 10, W / 10); }],
  Awning: ['#fdf6e8', (g, W, H) => { g.fillStyle = '#e5673a'; for (let x = 0; x < W; x += 216) g.fillRect(x, 0, 108, H); }],
  Cardboard: ['#c49a6c', (g, W, H) => { for (let i = 0; i < 5200; i++) { g.fillStyle = i % 2 ? '#7a553020' : '#fff3da26'; g.fillRect(Math.abs(rand(i)) * W, Math.abs(rand(i + .5)) * H, 6 + 26 * Math.abs(rand(i + .2)), 1.6); } }],
  'Green screen': ['#00b140'],
};
const SIZES = { 'Reels 9:16': 16 / 9, 'Post 4:5': 5 / 4, Square: 1 }, QUALITY = { '1080p': 1080, '1440p': 1440, '4K': 2160 };

/* ---------- settings ---------- */
const stackBase = { size: 58, space: 42, angle: 118, persp: 24, behind: 5, mess: 16, thick: 50, shadow: 55, x: -6, y: -18, endless: true, leave: 'Over', flight: .56, bounce: 0, bend: 60, tumble: 30, gloss: 70, tilt: 62, shake: 80, exit: 'Left', move: '', pattern: 'Swing', speed: 2.2 };
const DEFAULTS = {
  rev: 2, mode: 'deck', film: { ...FILMS.Summer }, filmName: 'Summer', shape: 'Square', ...FRAMES.Album, frameName: 'Album',
  hand: 'Reenie Beanie', ink: '#20232e', inkSize: 100, inkTilt: -2, inkX: 0, inkY: 0,
  showText: true, text: 'The good bits', font: 'Italic', style: 'Plain', align: 'Centre', layer: 'In front', caps: false, textColour: 'auto', textSize: 58, textTilt: 0, letter: 0, line: 105, textX: 50, textY: 10,
  back: 'Paper', backColour: '#ffffff', dial: true, dialStyle: 'Dots', counter: true, finger: true, dialColour: 'auto', dialLen: 38, dialX: 6, dialY: 46,
  sound: true, clicks: 70, paperVol: 75, output: 'Reels 9:16', quality: '1080p', fps: '60 fps', blur: 50, safe: false,
  deck: { ...stackBase, move: 'Sunday drive' },
  wheel: { arch: 'Arch', size: 58, space: 22, curve: 58, turn: 74, lean: 0, gap: 20, inView: 12, distance: 34, wheelY: -24, printY: -26, x: 0, mess: 0, thick: 80, shadow: 45, persp: 30, endless: true, flight: .62, bounce: 0, wave: 60, bend: 40, tumble: 12, gloss: 65, tilt: 60, move: 'Library', pattern: 'Beat', speed: 1.05 },
  clip: { ...stackBase, mess: 6, leave: 'Under', flight: .42, tumble: 20, shake: 25, tilt: 40, move: 'Thumb through', pattern: 'Loop', speed: 12 },
  clipStart: 0, clipLen: 2.5, clipRate: 12, clipCrop: { zoom: 1, x: 50, y: 50 }, clipCaption: 'watch this',
};
const S = clone(DEFAULTS);
try {
  const old = JSON.parse(localStorage.getItem('jellyroll2')) || {};
  // the first starting look was pink with a big chunky headline: whatever was left as it came moves to the new one
  if (old.rev !== 2) { if (old.back === 'Blush') delete old.back, delete old.backColour; if (old.font === 'Chunky' && old.textSize === 100) delete old.font, delete old.textSize; old.rev = 2; }
  for (const k in DEFAULTS) if (typeof old[k] === typeof DEFAULTS[k] && old[k] !== null) S[k] = typeof DEFAULTS[k] === 'object' ? { ...DEFAULTS[k], ...old[k] } : old[k];
  // a look or paper picked by name follows that name, so improvements to it reach people who picked it before
  if (FILMS[S.filmName]) S.film = { ...FILMS[S.filmName], strength: S.film.strength };
  if (FRAMES[S.frameName]) Object.assign(S, FRAMES[S.frameName]);
} catch {}
let saveTimer;
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { localStorage.setItem('jellyroll2', JSON.stringify(S)); } catch {} }, 300); };
const L = () => S[S.mode]; // settings of the current layout

let toastTimer;
function toast(text) { $('toast').textContent = text; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 4200); }

let R;
try { R = new Renderer($('view')); } catch (e) { $('hint').textContent = 'This browser can’t show 3D. Try Chrome or Safari.'; throw e; }

/* ---------- prints ---------- */
const MAX = 60;
let photos = [], samples = true, frames = [], clipSample = true, clipFile = null, clipDur = 2.5, sel = 0, serial = 1;
const list = () => S.mode === 'clip' ? frames : photos;
const shot = (src, text = '', date = '') => ({ id: serial, src, text, date, crop: { zoom: 1, x: 50, y: 50 }, film: null, seed: (serial++ * .618) % 1 * 40, tex: null, stale: true });
const stale = l => l.forEach(s => { s.stale = true; });
const redo = () => { stale(photos); stale(frames); };
const free = l => l.forEach(s => { R.drop(s.tex); s.tex = null; s.stale = true; });

const inkCanvas = canvasOf(900, 900);
function develop(s, width = 680) {
  const shape = SHAPES[S.shape], [l, t, r, b] = shape.pic, W = inkCanvas.width = 900, H = inkCanvas.height = Math.round(900 * shape.h), g = inkCanvas.getContext('2d');
  const text = S.mode === 'clip' ? S.clipCaption : s.text;
  if (text) {
    const pw = (r - l) * W * .96; let px = (S.hand === 'Reenie Beanie' ? 128 : S.hand === 'Rock Salt' || S.hand === 'Homemade Apple' ? 60 : 88) * S.inkSize / 100 * clamp((1 - b) * H / 215, .5, 1.3);
    g.font = `${px}px "${S.hand}", cursive`;
    const m = g.measureText(text).width; if (m > pw) { px *= pw / m; g.font = `${px}px "${S.hand}", cursive`; }
    g.translate(W / 2 + S.inkX / 100 * W, (b + (1 - b) * .47) * H - S.inkY / 100 * H); g.rotate(S.inkTilt * RAD + rand(s.seed) * .012);
    g.fillStyle = S.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 0);
  }
  const src = s.src, pa = (r - l) / ((b - t) * shape.h), sa = src.width / src.height, c = S.mode === 'clip' ? S.clipCrop : s.crop;
  const cw = Math.min(1, pa / sa) / c.zoom, ch = Math.min(1, sa / pa) / c.zoom, f = s.film || S.film;
  s.tex = R.develop({ photo: src, ink: inkCanvas, crop: [(1 - cw) * c.x / 100, (1 - ch) * c.y / 100, cw, ch], rect: shape.pic, size: [1, shape.h], paper: rgb(S.paper), film: FILM_KEYS.map(k => f[k] / 100), frame: ['texture', 'dust', 'yellow', 'wear', 'torn', 'corners'].map(k => S[k] / 100), seed: s.seed, width }, s.tex);
  s.stale = false; s.width = width;
}

/* ---------- flat layers: backdrop, words, dial, finger ---------- */
let backTex = null, backImage = null, backKey = '', backTone = 1;
const outH = () => Math.round(1080 * SIZES[S.output]);
function backdrop() {
  const key = [S.back, S.backColour, S.output, backImage && backImage.id].join();
  if (key === backKey) return;
  backKey = key;
  const H = outH(), c = canvasOf(1080, H), g = c.getContext('2d');
  if (S.back === 'image' && backImage) { const k = Math.max(1080 / backImage.width, H / backImage.height); g.drawImage(backImage, (1080 - backImage.width * k) / 2, (H - backImage.height * k) / 2, backImage.width * k, backImage.height * k); }
  else { const b = BACKS[S.back]; g.fillStyle = b ? b[0] : S.backColour; g.fillRect(0, 0, 1080, H); b?.[1]?.(g, 1080, H); }
  const tiny = canvasOf(8, 8), tg = tiny.getContext('2d'); tg.drawImage(c, 0, 0, 8, 8);
  const d = tg.getImageData(0, 0, 8, 8).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; backTone = sum / 64 / 255;
  backTex = R.texture(c, backTex); wordKey = dialKey = '';
}
const auto = c => c === 'auto' ? (backTone > .5 ? '#141216' : '#ffffff') : c;

let wordTex = null, wordKey = '', wordBox = null;
function words() {
  if (!S.showText || !S.text.trim()) { wordBox = null; wordKey = ''; return null; }
  const key = ['text', 'font', 'style', 'align', 'caps', 'textColour', 'textSize', 'textTilt', 'letter', 'line', 'textX', 'textY', 'output'].map(k => S[k]).join('|') + backKey;
  if (key !== wordKey) {
    wordKey = key;
    const H = outH(), c = canvasOf(1080, H), g = c.getContext('2d'), px = S.textSize, rows = (S.caps ? S.text.toUpperCase() : S.text).split('\n'), col = auto(S.textColour);
    g.font = FONTS[S.font].replace('1px', px + 'px'); if ('letterSpacing' in g) g.letterSpacing = px * S.letter / 100 + 'px';
    g.textBaseline = 'middle'; g.lineJoin = 'round';
    const widths = rows.map(r => g.measureText(r).width), bw = Math.max(...widths), lh = px * S.line / 100, bh = lh * rows.length;
    g.translate(S.textX / 100 * 1080, S.textY / 100 * H); g.rotate(S.textTilt * RAD);
    rows.forEach((r, i) => {
      const x = S.align === 'Left' ? -bw / 2 : S.align === 'Right' ? bw / 2 - widths[i] : -widths[i] / 2, y = -bh / 2 + lh * (i + .5);
      if (S.style === 'Label') { g.fillStyle = col; g.beginPath(); g.roundRect(x - px * .28, y - px * .62, widths[i] + px * .56, px * 1.24, px * .16); g.fill(); g.fillStyle = luma(col) > .55 ? '#141216' : '#ffffff'; g.fillText(r, x, y + px * .04); }
      else if (S.style === 'Outline') { g.strokeStyle = col; g.lineWidth = Math.max(2, px * .025); g.strokeText(r, x, y); }
      else { g.fillStyle = col; g.fillText(r, x, y); }
    });
    wordBox = { w: bw + 24, h: bh + 12 }; wordTex = R.texture(c, wordTex);
  }
  return { tex: wordTex, box: [0, 0, 1, 1] };
}

let dialTex = null, dialKey = '', fingerTex = null;
const dialCanvas = canvasOf(210, 900);
function dial(p, n) {
  if (!S.dial) return null;
  const at = S.mode !== 'deck' || L().endless ? mod(p, n) : clamp(p, 0, n - 1), H = outH(), h = Math.round(S.dialLen / 100 * H), key = [at.toFixed(2), n, h, S.dialStyle, S.counter, S.dialColour, S.dialX > 50].join() + backKey;
  if (key !== dialKey) {
    dialKey = key; dialCanvas.height = h + 60;
    const g = dialCanvas.getContext('2d'), right = S.dialX > 50, col = auto(S.dialColour), W = 210, X = v => right ? W - v : v;
    g.fillStyle = g.strokeStyle = col; g.lineCap = 'round';
    const count = clamp(n, 2, 40), y = i => 30 + h * i / Math.max(1, count - 1), here = (at / Math.max(1, n - 1)) * (count - 1), hy = 30 + h * clamp(at / Math.max(1, n - 1), 0, 1);
    if (S.dialStyle === 'Ladder') { g.globalAlpha = .55; g.lineWidth = 3; g.beginPath(); g.moveTo(X(8), 30); g.lineTo(X(8), 30 + h); g.moveTo(X(48), 30); g.lineTo(X(48), 30 + h); g.stroke(); }
    for (let i = 0; i < count; i++) {
      const near = Math.exp(-((i - here) ** 2) / 1.6);
      g.globalAlpha = .5 + .5 * near;
      if (S.dialStyle === 'Dots') { g.beginPath(); g.arc(X(22), y(i), 4 + 7 * near, 0, 7); g.fill(); }
      else { g.lineWidth = 3; const len = S.dialStyle === 'Ladder' ? 40 : 18 + 30 * near; g.beginPath(); g.moveTo(X(8), y(i)); g.lineTo(X(8 + len), y(i)); g.stroke(); }
    }
    g.globalAlpha = 1; g.lineWidth = 9;
    if (S.dialStyle !== 'Dots') { g.beginPath(); g.moveTo(X(8), hy); g.lineTo(X(72), hy); g.stroke(); }
    if (S.counter) { g.font = '600 34px Figtree, sans-serif'; g.textAlign = right ? 'right' : 'left'; g.textBaseline = 'middle'; g.fillText(String(mod(Math.round(at), n) + 1).padStart(2, '0'), X(90), hy + 2); }
    dialTex = R.texture(dialCanvas, dialTex);
  }
  const w = 210 / 1080, x = S.dialX / 100 - (S.dialX > 50 ? w - .015 : .015), hh = (h + 60) / H, y0 = S.dialY / 100 - hh / 2;
  return { tex: dialTex, box: [x, y0, x + w, y0 + hh] };
}
function fingerMark(f) {
  if (!S.finger || !f) return null;
  if (!fingerTex) { const c = canvasOf(160, 160), g = c.getContext('2d'); g.fillStyle = '#ffffff80'; g.strokeStyle = '#2a173066'; g.lineWidth = 4; g.beginPath(); g.arc(80, 80, 66, 0, 7); g.fill(); g.stroke(); fingerTex = R.texture(c); }
  const rx = .058, ry = rx / SIZES[S.output]; return { tex: fingerTex, box: [f[0] - rx, f[1] - ry, f[0] + rx, f[1] + ry] };
}

/* ---------- scene ---------- */
function sceneOf(sim, width) {
  const l = list(), n = l.length, c = L(), shape = SHAPES[S.shape], w = c.size / 100 * 1.8;
  const prints = sim.poses(c, { mode: S.mode, n, ratio: shape.h });
  for (const q of prints) { const s = l[mod(q.k, n)]; if (s.stale || (width && s.width !== width)) develop(s, width || s.width); q.tex = s.tex; q.seed = s.seed; }
  const wd = words(), front = S.layer === 'In front';
  return { back: backTex, under: wd && !front ? [wd] : [], over: wd && front ? [wd] : [], prints, cam: mix(22, 3.2, Math.sqrt(c.persp / 100)), half: [.9, .9 * SIZES[S.output]], size: [w, w * shape.h], rect: shape.pic, paper: rgb(S.paper), thick: w * c.thick / 100 * .020, shadow: c.shadow / 100, gloss: c.gloss / 100 * 1.25 };
}
const info = () => ({ mode: S.mode, n: list().length });

/* ---------- dial position: drag, keys, auto, takes ---------- */
const sim = new Sim(0);
let pos = 0, vel = 0, target = 0, settling = false, playing = false, playT = 0, playBase = 0, dragging = null, finger = null, take = null, recording = null, exporting = false;
const limit = p => L().endless ? p : clamp(p, -.45, list().length - .55);
const plan = () => PATTERNS[L().pattern].make(Math.max(2, list().length), L().speed);
function setPlaying(on) {
  if (on) { playT = 0; playBase = 0; pos = plan().at(0); sim.reset(pos); settling = false; $('hint').classList.add('gone'); }
  else if (playing) { target = Math.round(pos); settling = true; vel = 0; }
  playing = on; $('play').textContent = on ? 'Pause' : 'Play'; $('play').setAttribute('aria-pressed', on);
}
function restart(p = 0) { pos = target = p; vel = 0; settling = false; sim.reset(p); if (playing) setPlaying(true); }

function clearTake() { take = null; $('take').hidden = true; }
function toggleRecord() {
  if (recording) {
    const r = recording; recording = null; $('clock').hidden = true; $('rec').textContent = 'Record my drag'; $('rec').setAttribute('aria-pressed', false);
    if (r.t < .7) return toast('That take was too short. Record for at least a second.');
    take = r; $('take').hidden = false; $('take').firstElementChild.textContent = `Take saved, ${r.t.toFixed(1)} seconds`;
  } else { clearTake(); recording = { t: 0, keys: [[0, pos, finger]] }; $('clock').hidden = false; $('rec').textContent = 'Stop'; $('rec').setAttribute('aria-pressed', true); }
}
function takeAt(t) {
  const k = take.keys; let lo = 0, hi = k.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (k[m][0] <= t) lo = m; else hi = m; }
  const [t0, p0, f] = k[lo], [t1, p1] = k[hi], x = t1 > t0 ? clamp((t - t0) / (t1 - t0), 0, 1) : 1;
  return [mix(p0, p1, x), f];
}

let audio = null;
function wakeAudio() {
  if (!audio) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; audio = new AC(); }
  if (audio.state === 'suspended') audio.resume();
}
const volume = kind => (kind === 'click' ? S.clicks : S.paperVol) / 100;
function hear(events) {
  if (!S.sound || !audio || audio.state !== 'running') return;
  const busy = events.length > 4 ? .5 : 1;
  for (const e of events.slice(0, 6)) playSound(audio, audio.destination, e.kind, audio.currentTime + .005, volume(e.kind) * .5 * busy);
}

/* ---------- preview loop ---------- */
let last = 0, slow = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = clamp((now - last) / 1000, .001, .05); last = now;
  if (exporting) return;
  Proofs.tick(dt);
  if (!$('home').hidden || !list().length) return;
  if (playing) {
    const pl = plan(), n = list().length; playT += dt;
    if (playT >= pl.len) { playT -= pl.len; if (pl.loops) playBase += Math.round(pl.at(pl.len)); else if (L().endless && Math.round(pl.at(pl.len)) % n === n - 1) playBase += Math.round(pl.at(pl.len)) + 1; }
    pos = limit(playBase + pl.at(playT));
  } else if (!dragging && settling) {
    vel += ((target - pos) * 70 - vel * 14) * dt; pos += vel * dt;
    if (Math.abs(target - pos) < .001 && Math.abs(vel) < .01) { pos = target; settling = false; vel = 0; }
  }
  if (recording) {
    recording.t += dt; recording.keys.push([recording.t, pos, finger && [...finger]]); $('clock').textContent = `Recording ${recording.t.toFixed(1)}s`;
    if (recording.t >= 60) toggleRecord();
  }
  backdrop();
  const box = $('stage').getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2), w = Math.max(2, Math.round(box.width * k));
  R.resize(w, Math.round(w * SIZES[S.output]));
  slow = mix(slow, dt, .06);
  const from = sim.p, N = sim.moving && S.blur > 0 ? (slow > .03 ? 3 : 7) : 1, moments = [], open = 1 - S.blur / 100;
  if (N > 1) { const h = dt * open; if (h > 0) sim.step(h, mix(from, pos, open), L(), info()); for (let i = 1; i <= N; i++) { sim.step(dt * (1 - open) / N, mix(from, pos, open + (1 - open) * i / N), L(), info()); moments.push(sceneOf(sim)); } }
  else { sim.step(dt, pos, L(), info()); moments.push(sceneOf(sim)); }
  if (sim.events.length) { hear(sim.events); sim.events = []; }
  R.frame(moments, [dial(pos, list().length), fingerMark(finger)].filter(Boolean));
  const cur = String(mod(sim.cur, list().length) + 1);
  if ($('view').getAttribute('aria-valuenow') !== cur) { $('view').setAttribute('aria-valuenow', cur); markStrip(); }
  placeTextbox();
  const next = list().find(s => s.stale); if (next && !sim.moving) develop(next); // finish the rest while idle
}

/* ---------- gestures ---------- */
const view = $('view');
const at = e => { const b = view.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
view.addEventListener('pointerdown', e => {
  if (exporting || dragging) return;
  wakeAudio(); setPlaying(false); settling = false; view.setPointerCapture(e.pointerId);
  finger = at(e); dragging = { id: e.pointerId, at: finger, t: e.timeStamp, v: 0 }; $('hint').classList.add('gone');
});
view.addEventListener('pointermove', e => {
  if (!dragging || e.pointerId !== dragging.id) return;
  const q = at(e), n = list().length, gain = S.mode === 'wheel' ? 9 : Math.max(16, n / (S.dialLen / 100) * .8);
  const d = (S.mode === 'wheel' ? dragging.at[0] - q[0] : q[1] - dragging.at[1]) * gain, dt = Math.max(1, e.timeStamp - dragging.t) / 1000;
  pos = limit(pos + d); dragging.v = mix(dragging.v, d / dt, .4); dragging.at = finger = q; dragging.t = e.timeStamp;
});
const release = e => {
  if (!dragging || e.pointerId !== dragging.id) return;
  vel = e.timeStamp - dragging.t > 80 ? 0 : clamp(dragging.v, -40, 40); target = Math.round(limit(pos + vel * .2)); settling = true; dragging = finger = null;
};
view.addEventListener('pointerup', release); view.addEventListener('pointercancel', release);
function step(n) { if (exporting) return; if (playing) setPlaying(false); wakeAudio(); target = Math.round(limit((settling ? target : Math.round(pos)) + n)); settling = true; $('hint').classList.add('gone'); }
view.addEventListener('keydown', e => { const n = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (n) { e.preventDefault(); step(n); } });
let wheelSum = 0;
view.addEventListener('wheel', e => { e.preventDefault(); wheelSum += e.deltaY; if (Math.abs(wheelSum) > 40) { step(Math.sign(wheelSum)); wheelSum = 0; } }, { passive: false });

const tb = $('textbox'); let tbDrag = null;
function placeTextbox() {
  const show = tab === 'Words' && open.Words === 'Text' && panelShown() && wordBox && !exporting; tb.hidden = !show; if (!show) return;
  const k = view.clientWidth / 1080; tb.style.width = wordBox.w * k + 'px'; tb.style.height = wordBox.h * k + 'px';
  tb.style.left = S.textX + '%'; tb.style.top = S.textY + '%'; tb.style.transform = `translate(-50%,-50%) rotate(${S.textTilt}deg)`;
}
tb.addEventListener('pointerdown', e => { e.preventDefault(); tb.setPointerCapture(e.pointerId); tbDrag = { size: e.target.tagName === 'B', at: at(e), x: S.textX, y: S.textY, s: S.textSize }; });
tb.addEventListener('pointermove', e => {
  if (!tbDrag) return; const q = at(e), dist = p => Math.hypot(p[0] - tbDrag.x / 100, (p[1] - tbDrag.y / 100) * SIZES[S.output]);
  if (tbDrag.size) S.textSize = Math.round(clamp(tbDrag.s * dist(q) / Math.max(.02, dist(tbDrag.at)), 20, 400));
  else { S.textX = Math.round(clamp(tbDrag.x + (q[0] - tbDrag.at[0]) * 100, 0, 100)); S.textY = Math.round(clamp(tbDrag.y + (q[1] - tbDrag.at[1]) * 100, 0, 100)); if (Math.abs(S.textX - 50) < 2) S.textX = 50; }
});
const tbUp = () => { if (tbDrag) { tbDrag = null; save(); renderPanel(); } };
tb.addEventListener('pointerup', tbUp); tb.addEventListener('pointercancel', tbUp);

/* ---------- importing ---------- */
function shrink(src, w, h, max = 1400) { const k = Math.min(1, max / Math.max(w, h)), c = canvasOf(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c; }
async function readImage(file, max) { const url = URL.createObjectURL(file), img = new Image(); try { img.src = url; await img.decode(); return shrink(img, img.naturalWidth, img.naturalHeight, max); } finally { URL.revokeObjectURL(url); } }
async function addPhotos(files) {
  const room = samples ? MAX : MAX - photos.length; if (!room) return toast(`You can use up to ${MAX} photos. Remove one to add another.`);
  toast('Developing your photos…'); const added = [], bad = [];
  for (const f of files.slice(0, room)) { try { const src = await readImage(f), date = await photoDate(f); added.push(shot(src, date ? dateText(date, 0) : '', date)); } catch { bad.push(f); } }
  if (added.length) { if (samples) { free(photos); photos = []; samples = false; } photos.push(...added); sel = photos.length - added.length; clearTake(); if (S.mode === 'clip') setMode('deck'); closeHome(); restart(); renderPanel(); }
  if (bad.length) toast(bad.some(f => /hei[cf]$/i.test(f.name)) ? `Couldn’t open ${bad.length} HEIC ${bad.length === 1 ? 'photo' : 'photos'}. Open Jellyroll in Safari, or save as JPG first.` : `Couldn’t open ${bad.length === 1 ? bad[0].name : bad.length + ' photos'}. Try JPG or PNG.`);
  else toast(files.length > room ? `Added ${added.length}. The limit is ${MAX} photos.` : `Added ${added.length} ${added.length === 1 ? 'photo' : 'photos'}`);
}
const happens = (t, name, ms) => new Promise((ok, no) => { const x = setTimeout(() => no(new Error('timeout')), ms); t.addEventListener(name, () => { clearTimeout(x); ok(); }, { once: true }); t.addEventListener('error', () => { clearTimeout(x); no(new Error('media')); }, { once: true }); });
let cutting = 0;
async function cutClip() {
  const run = ++cutting, n = clamp(Math.round(S.clipLen * S.clipRate), 2, 75), made = [];
  if (clipSample) { for (let i = 0; i < n; i++) made.push(shot(paintScene('sea', 0, (S.clipStart + i / S.clipRate) / 2.5))); }
  else {
    toast('Cutting your clip into prints…');
    const v = document.createElement('video'), url = URL.createObjectURL(clipFile); v.muted = v.playsInline = true; v.preload = 'auto';
    try {
      const ready = happens(v, 'loadeddata', 15000); v.src = url; await ready;
      if (!Number.isFinite(v.duration)) { const s = happens(v, 'seeked', 8000); v.currentTime = 1e7; await s; clipDur = v.currentTime; } else clipDur = v.duration;
      for (let i = 0; i < n; i++) {
        const t = Math.min(S.clipStart + (i + .5) / S.clipRate, clipDur - .02); if (i && S.clipStart + i / S.clipRate > clipDur) break;
        const s = happens(v, 'seeked', 8000); v.currentTime = Math.max(.001, t); await s;
        if (run !== cutting) return; made.push(shot(shrink(v, v.videoWidth, v.videoHeight, 900)));
      }
    } catch (e) { console.warn(e); return toast('Couldn’t read that clip. Try an MP4.'); }
    finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
    toast(`Made ${made.length} prints from your clip`);
  }
  made.forEach((s, i) => { s.seed = 3 + (i % 5) * 1.7; });
  free(frames); frames = made; if (S.mode === 'clip') { clearTake(); restart(); renderPanel(); }
}
async function useClip(file) { clipFile = file; clipSample = false; S.clipStart = 0; S.clipLen = 2.5; closeHome(); if (S.mode !== 'clip') setMode('clip'); await cutClip(); }
const picker = (id, fn) => $(id).addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) fn(f); });
picker('photos', addPhotos); picker('clip', f => useClip(f[0]));
picker('backfile', async ([f]) => { try { backImage = await readImage(f, 2400); backImage.id = serial++; S.back = 'image'; renderPanel(); } catch { toast('Couldn’t open that image. Try JPG or PNG.'); } });
let dropTimer; // the cover goes away by itself once dragover stops arriving
addEventListener('dragover', e => { e.preventDefault(); if (exporting || !e.dataTransfer.types.includes('Files')) return; $('drop').classList.add('on'); clearTimeout(dropTimer); dropTimer = setTimeout(() => $('drop').classList.remove('on'), 250); });
addEventListener('drop', e => { e.preventDefault(); if (exporting) return; const f = [...e.dataTransfer.files], v = f.find(x => x.type.startsWith('video/')); if (v) useClip(v); else if (f.length) { if (S.mode === 'clip') setMode('deck'); addPhotos(f); } });

const DATE_STYLES = ['4 july', '4 july 2026', 'july 2026', '04.07.26'];
function dateText(iso, style) {
  if (!iso) return ''; const [y, m, d] = iso.split('-'), month = new Date(2000, m - 1, 1).toLocaleString('en', { month: 'long' }).toLowerCase();
  return [`${+d} ${month}`, `${+d} ${month} ${y}`, `${month} ${y}`, `${d}.${m}.${y.slice(2)}`][style];
}

/* ---------- export: every frame is drawn on its own, so nothing stutters ---------- */
let result = null, cancelled = false;
const breathe = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
async function videoConfig(w, h, fps) {
  if (!window.VideoEncoder) return null;
  const bitrate = Math.round(w * h * fps * .13);
  for (const codec of ['avc1.640034', 'avc1.640033', 'avc1.64002a', 'avc1.4d002a', 'avc1.42002a']) for (const hardwareAcceleration of ['no-preference', 'prefer-software']) {
    const cfg = { codec, width: w, height: h, bitrate, framerate: fps, hardwareAcceleration, avc: { format: 'avc' }, latencyMode: 'quality' };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch {}
  }
  return null;
}
async function startExport() {
  if (exporting) return; if (recording) toggleRecord();
  wakeAudio(); setPlaying(false); settling = false; dragging = finger = null;
  const W = QUALITY[S.quality], H = Math.round(W * SIZES[S.output] / 2) * 2, fps = parseInt(S.fps), cfg = await videoConfig(W, H, fps);
  if (!cfg) return toast(window.VideoEncoder ? `This device can’t make ${S.quality} video at ${S.fps}. Choose a lower sharpness in Export.` : 'This browser can’t export video. Try a current Chrome, Edge or Safari.');
  exporting = true; cancelled = false; let failed = null;
  $('outTitle').textContent = 'Developing your video'; $('working').hidden = false; $('ready').hidden = true; $('stageNote').textContent = 'Drawing every frame.'; $('out').showModal();
  const bar = $('working').querySelector('progress'); bar.value = 0; $('proof').width = 270; $('proof').height = Math.round(270 * SIZES[S.output]);
  const mp4 = new Mp4(W, H), enc = new VideoEncoder({ output: (c, m) => { mp4.add(mp4.video, c); if (m?.decoderConfig?.description) mp4.avcC = new Uint8Array(ArrayBuffer.isView(m.decoderConfig.description) ? m.decoderConfig.description.buffer.slice(m.decoderConfig.description.byteOffset, m.decoderConfig.description.byteOffset + m.decoderConfig.description.byteLength) : m.decoderConfig.description); }, error: e => { failed = e; } });
  let silent = false;
  try {
    enc.configure(cfg);
    const pl = plan(), len = clamp(take ? take.t : pl.len, 1, 90), total = Math.round(len * fps), place = t => take ? takeAt(t) : [limit(pl.at(t)), null];
    const film = new Sim(place(0)[0]), width = W > 1080 ? 1100 : 760, blurOn = S.blur > 0, open = 1 - S.blur / 100, sounds = [];
    if (!take && pl.loops && L().endless) { for (let t = -1.5; t < -1e-6; t += 1 / 60) film.step(1 / 60, pl.at(pl.len + t) - pl.at(pl.len), L(), info()); film.events = []; } // start mid-motion so the loop is seamless
    const t0 = film.t, began = performance.now(); R.resize(W, H); backdrop();
    for (let i = 0; i < total; i++) {
      if (cancelled || failed) break;
      const a = i / fps, dt = 1 / fps, moments = [], N = !blurOn || !film.moving ? 1 : film.air.size ? 10 : 5;
      if (N > 1) { if (open > 0) film.step(dt * open, place(a + dt * open)[0], L(), info()); for (let j = 1; j <= N; j++) { film.step(dt * (1 - open) / N, place(a + dt * (open + (1 - open) * j / N))[0], L(), info()); moments.push(sceneOf(film, width)); } }
      else { film.step(dt, place(a + dt)[0], L(), info()); moments.push(sceneOf(film, width)); }
      const [p, f] = place(a + dt); R.frame(moments, [dial(p, list().length), fingerMark(f)].filter(Boolean));
      const vf = new VideoFrame(view, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
      enc.encode(vf, { keyFrame: i % (fps * 2) === 0 }); vf.close();
      for (const e of film.events) sounds.push({ t: e.t - t0, kind: e.kind }); film.events = [];
      bar.value = i / total * .95;
      if (i % 6 === 0) $('proof').getContext('2d').drawImage(view, 0, 0, $('proof').width, $('proof').height);
      if (i % 20 === 19) { const left = Math.ceil((performance.now() - began) / 1000 / (i + 1) * (total - i)); $('stageNote').textContent = `Drawing every frame. About ${left} ${left === 1 ? 'second' : 'seconds'} left.`; }
      await breathe(); while (enc.encodeQueueSize > 4 && !failed) await new Promise(r => setTimeout(r, 4));
    }
    if (failed) throw failed;
    if (!cancelled) {
      await enc.flush(); if (failed) throw failed;
      if (S.sound) silent = !(await addSound(mp4, sounds, len));
      showResult(mp4.blob(len), len, W, H, silent);
    }
  } catch (e) { console.error(e); failed = e; }
  if (enc.state !== 'closed') enc.close();
  exporting = false; last = performance.now(); redoWidths(); sim.reset(Math.round(pos)); target = pos = Math.round(pos);
  if (failed || cancelled) { $('out').close(); toast(failed ? 'The video didn’t finish. Try 1080p or 30 fps in Export.' : 'Video cancelled'); }
}
const redoWidths = () => { for (const s of list()) if (s.width > 760) s.stale = true, s.width = 0; };
async function addSound(mp4, sounds, len) {
  const rate = 48000, cfg = { codec: 'mp4a.40.2', sampleRate: rate, numberOfChannels: 2, bitrate: 160000 };
  try {
    if (!window.AudioEncoder || !(await AudioEncoder.isConfigSupported(cfg)).supported) return false;
    const ctx = new OfflineAudioContext(2, Math.ceil(len * rate), rate), out = ctx.createDynamicsCompressor(); out.connect(ctx.destination);
    const seen = {}; for (const e of sounds) { if (e.t >= len - .02 || e.t - (seen[e.kind] ?? -1) < .022) continue; seen[e.kind] = e.t; playSound(ctx, out, e.kind, Math.max(0, e.t), volume(e.kind) * .8); }
    const buf = await ctx.startRendering(); let err = null;
    const enc = new AudioEncoder({ output: (c, m) => { mp4.add(mp4.audio, c); const d = m?.decoderConfig?.description; if (d) mp4.asc = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d); }, error: e => { err = e; } });
    enc.configure(cfg);
    for (let i = 0; i < buf.length; i += 4800) { const n = Math.min(4800, buf.length - i), d = new Float32Array(n * 2); d.set(buf.getChannelData(0).subarray(i, i + n), 0); d.set(buf.getChannelData(1).subarray(i, i + n), n); const a = new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / rate * 1e6), data: d }); enc.encode(a); a.close(); }
    await enc.flush(); enc.close(); mp4.rate = rate; if (err || !mp4.asc) { mp4.audio = []; return false; } return true;
  } catch (e) { console.warn(e); mp4.audio = []; return false; }
}
function showResult(blob, len, W, H, silent) {
  if (result) URL.revokeObjectURL(result.url);
  result = { url: URL.createObjectURL(blob), file: new File([blob], 'jellyroll.mp4', { type: 'video/mp4' }) };
  $('outTitle').textContent = 'Your video is ready'; $('working').hidden = true; $('ready').hidden = false;
  const v = $('ready').querySelector('video'); v.src = result.url; v.play().catch(() => {});
  $('info').textContent = `${len.toFixed(1)} seconds, ${W} × ${H}, ${(blob.size / 1e6).toFixed(1)} MB` + (silent ? '. No sound: this browser can’t write it into a video.' : '');
  $('save').href = result.url; $('save').download = 'jellyroll.mp4'; $('share').hidden = !navigator.canShare?.({ files: [result.file] });
}
$('cancel').onclick = () => { cancelled = true; };
$('out').addEventListener('cancel', e => { if (exporting) { e.preventDefault(); cancelled = true; } });
$('out').addEventListener('close', () => $('ready').querySelector('video').pause());
$('close').onclick = () => $('out').close();
$('share').onclick = () => navigator.share({ files: [result.file] }).catch(e => { if (e.name !== 'AbortError') toast('Sharing didn’t work. Save the video instead.'); });
$('credit').onclick = async () => { const b = $('credit'), t = b.textContent; try { await navigator.clipboard.writeText('Made with Jellyroll by @jellyfees'); b.textContent = 'Copied'; } catch { b.textContent = 'Couldn’t copy'; } b.disabled = true; setTimeout(() => { b.textContent = t; b.disabled = false; }, 1600); };

/* ---------- controls ---------- */
// What people read on the buttons, where it differs from the stored setting
const LABELS = {
  shape: { Square: 'Classic', Mini: 'Card', Wide: 'Landscape', Slim: 'Tall', Tiny: 'Stamp' }, arch: { Arch: 'Hill', Smile: 'Valley' },
  leave: { Over: 'Towards you', Under: 'Underneath' }, style: { Plain: 'Solid', Outline: 'Hollow', Label: 'Tag' }, layer: { 'In front': 'Above the prints', 'Behind prints': 'Below the prints' },
  dialStyle: { Ruler: 'Ticks', Ladder: 'Rails', Dots: 'Beads' }, output: { 'Reels 9:16': 'Reels and Stories', 'Post 4:5': 'Feed post', Square: 'Square post' },
  pattern: { Swing: 'Sway', Loop: 'Round and round', 'There and back': 'To and fro', Beat: 'Step', Pairs: 'Twos', Once: 'One pass', 'Deal in': 'Pile up', 'Speed up': 'Build', 'Slow down': 'Wind down', Rewind: 'Snap home', Freeze: 'Halfway rest', Scratch: 'Jitter', Roulette: 'Lucky dip' },
};
// where: an object, or 'L' for the current layout
const box = where => where === 'L' ? L() : where || S;
const row = (label, ...kids) => { const r = el('div', { className: 'row' }); if (label) { r.setAttribute('role', 'group'); r.setAttribute('aria-label', label); r.append(el('span', { className: 'label', textContent: label })); } r.append(...kids.filter(Boolean)); return r; };
const button = (text, onclick, on, cls = '') => { const b = el('button', { textContent: text, onclick, className: cls }); if (on !== undefined) b.setAttribute('aria-pressed', on); return b; };
const note = textContent => el('p', { className: 'note', textContent });
// A set of controls; a first argument that is text becomes its heading
const group = (...kids) => { const title = typeof kids[0] === 'string' && kids.shift(), g = el('div', { className: 'group' }, title && el('h3', { textContent: title }), ...kids); if (title) { g.setAttribute('role', 'group'); g.setAttribute('aria-label', title); } return g; };
const pick = (label, key, names, after, where, icon) => row(label, ...names.map(n => { const b = button(LABELS[key]?.[n] || n, () => { box(where)[key] = n; after?.(); save(); renderPanel(); }, box(where)[key] === n); if (icon) b.prepend(icon(n)); return b; }));
function slide(label, key, min, max, after, where, step = 1, unit = '') {
  const o = box(where), i = el('input', { type: 'range', min, max, step }), show = el('output'), text = () => {
    show.textContent = (step < 1 ? (+o[key]).toFixed(step < .1 ? 2 : 1) : o[key]) + unit;
    const pc = v => clamp((v - min) / (max - min), 0, 1) * 100, zero = pc(min < 0 ? 0 : min), now = pc(o[key]); // the track fills from zero, not always from the left
    i.style.setProperty('--from', Math.min(zero, now) + '%'); i.style.setProperty('--to', Math.max(zero, now) + '%');
  };
  i.value = o[key]; text(); i.oninput = () => { o[key] = +i.value; text(); after?.(); save(); };
  return el('label', { className: 'range' }, el('span', { className: 'name', textContent: label }), i, show);
}
const check = (label, key, after, where) => { const o = box(where), i = el('input', { type: 'checkbox', checked: o[key] }); i.onchange = () => { o[key] = i.checked; after?.(); save(); }; return el('label', { className: 'check' }, i, label); };
function colours(label, key, list, after, withAuto) {
  const set = c => { S[key] = c; after?.(); save(); renderPanel(); }, own = el('input', { type: 'color', className: 'dot', value: S[key][0] === '#' ? S[key] : '#888888' });
  own.setAttribute('aria-label', 'Pick any colour'); own.oninput = () => { S[key] = own.value; after?.(); save(); };
  return row(label, ...list.map(c => { const b = button('', () => set(c), S[key] === c, 'dot'); b.style.setProperty('--c', c); b.setAttribute('aria-label', c); return b; }), own, withAuto && button('Automatic', () => set('auto'), S[key] === 'auto'));
}
const reset = (label, fn) => button(label, () => { fn(); save(); renderPanel(); }, undefined, 'text');
const resetKeys = (...keys) => () => keys.forEach(k => { S[k] = clone(DEFAULTS[k]); });
const resetLayout = (...keys) => () => keys.forEach(k => { if (k in L()) L()[k] = DEFAULTS[S.mode][k]; });
function crop(o, after) { return group('Framing', slide('Closer', 'zoom', 1, 5, after, o, .05, '×'), slide('Across', 'x', 0, 100, after, o), slide('Height', 'y', 0, 100, after, o)); }
const mini = s => { const c = canvasOf(120, 120), k = Math.min(s.src.width, s.src.height); c.getContext('2d').drawImage(s.src, (s.src.width - k) / 2, (s.src.height - k) / 2, k, k, 0, 0, 120, 120); return c; };
function thumbs() {
  const w = el('div', { className: 'thumbs' });
  photos.forEach((s, i) => { s.thumb ||= mini(s);
    const b = button('', () => { sel = i; goTo(i); renderPanel(); }, i === sel); b.append(s.thumb, el('i', { textContent: i + 1 })); b.setAttribute('aria-label', `Photo ${i + 1}`); w.append(b); });
  return w;
}
function goTo(i) { if (playing) setPlaying(false); const n = list().length; let d = mod(i - Math.round(pos), n); if (L().endless && d > n / 2) d -= n; target = L().endless ? Math.round(pos) + d : i; settling = true; }
let filmScope = 'all', dateStyle = 0;

/* ---------- pictures inside the controls ---------- */
const FIELDS = { deck: '#c9bde8', wheel: '#cfdf82', clip: '#a9c7e0' }, MAT = '#d9d0c0'; // the same colours as --field and --mat in style.css
const PROOF_VIEW = { deck: { size: 42, x: 4, y: -10, behind: 4 }, wheel: { size: 38, x: 0, wheelY: -14, printY: -30 }, clip: { size: 42, x: 4, y: -10, behind: 4 } };
let proofSet = { key: '', shots: [] }, inked = 0; // inked: goes up when the pens have loaded
const lookKey = s => JSON.stringify([s && [s.id, s.crop, s.text, s.film], S.mode === 'clip' && [S.clipCrop, S.clipCaption], S.shape, S.paper, S.texture, S.dust, S.yellow, S.wear, S.torn, S.corners, S.film, S.hand, S.ink, S.inkSize, S.inkTilt, S.inkX, S.inkY, inked]);
const proofKey = () => S.mode + list().slice(0, 8).map(lookKey).join();
function proofShots(key) {
  if (proofSet.key !== key) { Proofs.drop(proofSet.shots); proofSet = { key, shots: Proofs.develop(list().slice(0, 8)) }; }
  return proofSet.shots;
}
// One print, straight on, with some settings swapped
function stillOf(name, s, over) {
  if (!s) return '';
  return Proofs.picture(name, lookKey(s), 168, 168, canvas => {
    const [p] = Proofs.develop([over.film ? { ...s, film: null } : s], over), h = SHAPES[S.shape].h, paper = S.paper;
    if (over.paper) S.paper = over.paper;
    Proofs.scene(canvas, [{ k: 0, tex: p.tex, seed: p.seed, pos: [0, 0, 0], rot: [.04, -.05, .03], bend: [0, 0, 1], lift: .1, order: 0, alpha: 1 }], { size: Math.min(84, 84 / h), persp: 24, thick: 50, shadow: 50, gloss: 12 }, S.mode, MAT);
    S.paper = paper; Proofs.drop([p]);
  });
}
const swatches = {};
function swatch(name) {
  if (swatches[name]) return swatches[name];
  const c = swatches[name] = canvasOf(120, 120), g = c.getContext('2d'), [colour, paint] = BACKS[name]; g.scale(.16, .16); g.fillStyle = colour; g.fillRect(0, 0, 750, 750); paint?.(g, 750, 750); return c;
}
const tiles = (label, names, picture, make) => { const r = row(label, ...names.map(n => { const b = make(n); b.prepend(picture(n)); return b; })); r.classList.add('tiles'); return r; };
// A small outline of a print or a video shape
function outline(ratio, pic) {
  const h = Math.min(18, 18 / ratio), w = h * ratio, x = (22 - w) / 2, y = (22 - h) / 2;
  return svg(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1"/>` + (pic ? `<rect class="solid" x="${x + pic[0] * w}" y="${y + pic[1] * h}" width="${(pic[2] - pic[0]) * w}" height="${(pic[3] - pic[1]) * h}"/>` : ''), '0 0 22 22');
}
// The shape of a rhythm: time runs across, prints go up
function curve(name) {
  const p = PATTERNS[name].make(6, 3), at = Array.from({ length: 41 }, (_, i) => p.at(p.len * i / 40 * .999)), top = Math.max(...at), low = Math.min(...at);
  return svg(`<path d="M${at.map((v, i) => `${(1 + i * .7).toFixed(1)} ${(16 - 13 * (v - low) / (top - low)).toFixed(1)}`).join('L')}"/>`, '0 0 30 18');
}
// What the video will be, before it is made
function docket() {
  const W = QUALITY[S.quality], H = Math.round(W * SIZES[S.output] / 2) * 2, len = clamp(take ? take.t : plan().len, 1, 90), item = (k, v) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }));
  return el('div', { className: 'docket' }, el('dl', {}, item('Size', `${W} × ${H}`), item('Length', `${len.toFixed(1)} s`), item('Movement', take ? 'Your take' : L().move || LABELS.pattern[L().pattern] || L().pattern), item('Sound', S.sound ? 'On' : 'Off')), button('Make video', startExport, undefined, 'main'), note('Saved as an MP4, made on this device.'));
}

const PARTS = {
  Photos() {
    sel = clamp(sel, 0, photos.length - 1); const s = photos[sel], touch = () => { s.stale = true; };
    const swap = d => { const j = sel + d; [photos[sel], photos[j]] = [photos[j], photos[sel]]; sel = j; goTo(j); renderPanel(); };
    return [row('', button(samples ? 'Choose pictures' : 'Add more', () => $('photos').click(), undefined, 'main')), note(samples ? 'Jellyroll drew these to get you started. Add your own and they make way. Nothing you add leaves this device.' : `${photos.length} of ${MAX} pictures. Nothing leaves this device.`), thumbs(),
      row(`Picture ${sel + 1}`, Object.assign(button('Move earlier', () => swap(-1)), { disabled: sel === 0 }), Object.assign(button('Move later', () => swap(1)), { disabled: sel === photos.length - 1 }), button('Remove', () => { free([s]); photos.splice(sel, 1); if (!photos.length) loadSamples(); clearTake(); restart(); renderPanel(); })),
      crop(s.crop, touch), reset('Undo framing', () => { s.crop = { zoom: 1, x: 50, y: 50 }; touch(); })];
  },
  Clip() {
    let timer; const recut = () => { clearTimeout(timer); timer = setTimeout(cutClip, 350); }, redoClip = () => stale(frames);
    return [row('', button(clipSample ? 'Choose a clip' : 'Swap clip', () => $('clip').click(), undefined, 'main')), note(clipSample ? 'This one is a stand-in. Short clips look best: prop the phone up and film one simple action.' : 'Your clip never leaves this device.'),
      group(slide('Begin at', 'clipStart', 0, Math.max(.1, +(clipDur - .3).toFixed(1)), recut, S, .1, 's'), slide('Keep', 'clipLen', .3, Math.max(.5, Math.min(6, +clipDur.toFixed(1))), recut, S, .1, 's')),
      row('Prints from each second', ...[8, 10, 12, 15, 20, 30].map(n => button(String(n), () => { S.clipRate = n; save(); cutClip(); renderPanel(); }, S.clipRate === n))), note(`That makes ${frames.length} prints.`), crop(S.clipCrop, redoClip), reset('Undo framing', () => { S.clipCrop = { zoom: 1, x: 50, y: 50 }; redoClip(); })];
  },
  Auto() {
    const c = L(), again = () => { clearTake(); wakeAudio(); setPlaying(true); renderPanel(); }, grid = el('div', { className: 'moves' }), d = DEFAULTS[S.mode], key = proofKey(), shots = () => proofShots(key);
    for (const [name, about, pattern, speed, change] of MOVES[S.mode]) {
      const treat = { pattern, speed }; for (const k of ['flight', 'bounce', 'bend', 'tumble', 'shake', 'mess', 'leave', 'wave']) if (k in d) treat[k] = d[k]; Object.assign(treat, change);
      const b = button('', () => { Object.assign(c, treat, { move: name }); save(); again(); }, c.move === name), look = { ...c, ...treat, ...PROOF_VIEW[S.mode] }, mode = S.mode, back = FIELDS[mode];
      const pic = Proofs.picture(`${mode}/${name}`, key + JSON.stringify(look), 200, 200, canvas => { const l = shots(); if (!l.length) return; const { sim } = Proofs.start(look, mode, l.length); Proofs.motion(canvas, l, sim, look, mode, back); });
      const live = { canvas: pic, c: look, mode, back, shots, wait: 0 }, on = () => { if (!calm.matches) Proofs.live.add(live); }, off = () => Proofs.live.delete(live);
      b.addEventListener('pointerenter', e => e.pointerType === 'mouse' && on()); b.addEventListener('pointerleave', off); b.addEventListener('focus', () => b.matches(':focus-visible') && on()); b.addEventListener('blur', off);
      b.append(pic, el('span', { textContent: name }), el('small', { textContent: about })); grid.append(b);
    }
    const own = () => { c.move = ''; };
    return [grid, row('Or pick a rhythm', ...Object.keys(PATTERNS).map(p => { const b = button(LABELS.pattern[p] || p, () => { c.pattern = p; own(); save(); again(); }, c.pattern === p); b.prepend(curve(p)); return b; })), note(PATTERNS[c.pattern].about),
      group(slide('Pace', 'speed', .4, S.mode === 'clip' ? 30 : 14, () => { own(); if (playing) setPlaying(true); }, c, .1, '/s'), 'bounce' in c && S.mode !== 'clip' && slide('Leap', 'bounce', 0, 100, own, c)),
      note(take ? 'Your recorded drag will be used for the video.' : `This move makes a ${clamp(plan().len, 1, 90).toFixed(1)} second video. Press Make video when you like it.`)];
  },
  Film() {
    const one = S.mode !== 'clip' && filmScope === 'one', s = photos[sel]; if (one && !s.film) s.film = { ...S.film };
    const f = one ? s.film : S.film, touch = () => { if (one) s.stale = true; else redo(); }, mine = () => { if (!one) S.filmName = ''; touch(); };
    const names = { exposure: 'Brightness', contrast: 'Punch', colour: 'Richness', warmth: 'Cool to warm', tint: 'Green to pink', fade: 'Washed out', flash: 'Camera flash', vignette: 'Dark edges', soft: 'Blur', glow: 'Bloom', grain: 'Speckle', chemistry: 'Developer marks' };
    return [S.mode !== 'clip' && row('Change', button('Every picture', () => { filmScope = 'all'; photos.forEach(x => { x.film = null; x.stale = true; }); renderPanel(); }, !one), button(`Just picture ${sel + 1}`, () => { filmScope = 'one'; goTo(sel); renderPanel(); }, one)),
      tiles('Recipe', Object.keys(FILMS), n => stillOf('film/' + n, one ? s : list()[0], { film: FILMS[n] }), n => button(n, () => { Object.assign(f, FILMS[n]); if (!one) S.filmName = n; touch(); save(); renderPanel(); }, one ? FILM_KEYS.every(k => f[k] === FILMS[n][k]) : S.filmName === n)),
      group(slide('Amount', 'strength', 0, 100, touch, f)), ...[['Light', 'exposure', 'contrast', 'fade', 'flash'], ['Colour', 'colour', 'warmth', 'tint'], ['Lens', 'vignette', 'soft', 'glow'], ['Film', 'grain', 'chemistry']].map(([title, ...keys]) => group(title, ...keys.map(k => slide(names[k], k, ['exposure', 'contrast', 'colour', 'warmth', 'tint'].includes(k) ? -100 : 0, 100, mine, f)))), reset('Undo look', () => { Object.assign(f, FILMS.Summer); if (!one) S.filmName = 'Summer'; touch(); })];
  },
  Frame() {
    const mine = () => { S.frameName = ''; redo(); };
    return [pick('Shape', 'shape', Object.keys(SHAPES), redo, S, n => outline(1 / SHAPES[n].h, SHAPES[n].pic)), tiles('Paper', Object.keys(FRAMES), n => stillOf('paper/' + n, list()[0], FRAMES[n]), n => button(n, () => { Object.assign(S, FRAMES[n], { frameName: n }); if (n === 'Ink' && luma(S.ink) < .5) S.ink = '#ffffff'; else if (n !== 'Ink' && S.ink === '#ffffff') S.ink = '#20232e'; redo(); save(); renderPanel(); }, S.frameName === n)),
      colours('Border colour', 'paper', ['#f7f5ef', '#eee6d2', '#1a191c', '#e96a8c', '#bfe3d2', '#a9c7ea'], mine),
      group('Wear and tear', ...[['Fibres', 'texture'], ['Specks and marks', 'dust'], ['Age', 'yellow'], ['Handling', 'wear'], ['Rough edges', 'torn'], ['Roundness', 'corners']].map(([n, k]) => slide(n, k, 0, 100, mine))), reset('Undo paper', () => { Object.assign(S, FRAMES.Album, { frameName: 'Album', shape: 'Square' }); redo(); })];
  },
  Caption() {
    const out = [], clip = S.mode === 'clip', s = photos[sel];
    if (clip) { const t = el('input', { type: 'text', value: S.clipCaption, placeholder: 'Caption on every print', maxLength: 40 }); t.setAttribute('aria-label', 'Caption on every print'); t.oninput = () => { S.clipCaption = t.value; stale(frames); save(); }; out.push(row('', t)); }
    else {
      const t = el('input', { type: 'text', value: s.text, placeholder: 'Write a caption', maxLength: 40 }), d = el('input', { type: 'date', value: s.date }); t.setAttribute('aria-label', `Caption for photo ${sel + 1}`); d.setAttribute('aria-label', `Date of photo ${sel + 1}`);
      t.oninput = () => { s.text = t.value; s.stale = true; }; d.onchange = () => { s.date = d.value; s.text = dateText(d.value, dateStyle); s.stale = true; renderPanel(); };
      const every = fn => () => { photos.forEach((x, i) => { x.text = fn(x, i); x.stale = true; }); renderPanel(); };
      out.push(thumbs(), row(`Picture ${sel + 1}`, t, d), row('Write dates as', ...DATE_STYLES.map((n, i) => button(n, () => { dateStyle = i; if (s.date) { s.text = dateText(s.date, i); s.stale = true; } else toast('Set a date for this photo first.'); renderPanel(); }, dateStyle === i))),
        row('Fill every print with', button('Its date', () => { if (!photos.some(x => x.date)) return toast('These photos have no dates saved in them. Set them one by one.'); every(x => dateText(x.date, dateStyle))(); }), button('These words', every(() => s.text)), button('Month names', every((x, i) => dateText(`2026-${String(i % 12 + 1).padStart(2, '0')}-01`, 2).split(' ')[0])), button('Counting', every((x, i) => `no. ${i + 1}`)), button('Nothing', every(() => ''))));
    }
    const hands = row('Pen', ...HANDS.map(h => { const b = button(h, () => { S.hand = h; redo(); save(); renderPanel(); }, S.hand === h); b.style.fontFamily = `"${h}"`; b.style.fontWeight = 400; return b; }));
    hands.classList.add('pens'); out.push(hands, colours('Pen colour', 'ink', INKS, redo), group('Size and position', slide('Size', 'inkSize', 50, 200, redo), slide('Slant', 'inkTilt', -25, 25, redo, S, 1, '°'), slide('Across', 'inkX', -40, 40, redo), slide('Height', 'inkY', -8, 80, redo)), reset('Undo pen', () => { resetKeys('hand', 'ink', 'inkSize', 'inkTilt', 'inkX', 'inkY')(); redo(); }));
    return out;
  },
  Text() {
    const t = el('textarea', { value: S.text, rows: 2, placeholder: 'Your headline', maxLength: 160 }); t.setAttribute('aria-label', 'Your headline'); t.oninput = () => { S.text = t.value; save(); };
    return [check('Add a headline', 'showText'), row('', t), note('Move the headline by hand on the preview, or stretch it from its corner.'), row('Try one', ...['The good bits', 'Our summer', 'Twelve months', 'Places we went', 'Us, lately', 'Thank you, 2026'].map(x => button(x, () => { S.text = x; S.showText = true; save(); renderPanel(); }))),
      row('Lettering', ...Object.keys(FONTS).map(n => { const b = button(n, () => { S.font = n; save(); renderPanel(); }, S.font === n); b.style.font = FONTS[n].replace('1px', '16px'); return b; })), pick('Fill', 'style', ['Plain', 'Outline', 'Label']), pick('Line up', 'align', ['Left', 'Centre', 'Right']), pick('Place it', 'layer', ['In front', 'Behind prints']), check('ALL CAPS', 'caps'), colours('Colour', 'textColour', COLOURS, null, true),
      group('Size and position', slide('Size', 'textSize', 30, 360), slide('Slant', 'textTilt', -90, 90, null, S, 1, '°'), slide('Letters apart', 'letter', -5, 80), slide('Lines apart', 'line', 80, 180), slide('Across', 'textX', 0, 100), slide('Height', 'textY', 0, 100)), reset('Undo headline', resetKeys('showText', 'text', 'font', 'style', 'align', 'layer', 'caps', 'textColour', 'textSize', 'textTilt', 'letter', 'line', 'textX', 'textY'))];
  },
  Layout() {
    const w = (n, k, a, b, u) => slide(n, k, a, b, null, L(), 1, u), restartAll = () => restart();
    if (S.mode === 'wheel') return [pick('Shape', 'arch', ['Arch', 'Smile'], null, 'L'), group('The fan', w('How many', 'inView', 2, 15), w('Prints apart', 'space', 2, 100), w('Bow', 'curve', 0, 100), w('Swivel', 'turn', 0, 90, '°'), w('Tip', 'lean', -45, 45, '°'), w('Opening', 'gap', 0, 100), w('Untidiness', 'mess', 0, 100)), group('In the frame', w('Scale', 'size', 35, 85), w('Step back', 'distance', 0, 100), w('Fan height', 'wheelY', -110, 110), w('Picked print', 'printY', -90, 60), w('Across', 'x', -50, 50), w('Depth', 'persp', 0, 100)), group('The card', w('Card weight', 'thick', 5, 100), w('Shade', 'shadow', 0, 100)), check('Start over after the last print', 'endless', restartAll, L()), reset('Undo arrangement', resetLayout('arch', 'size', 'space', 'curve', 'turn', 'lean', 'gap', 'inView', 'distance', 'wheelY', 'printY', 'x', 'persp', 'mess', 'thick', 'shadow', 'endless'))];
    return [group('The pile', w('Pile depth', 'behind', 1, 12), w('Prints apart', 'space', 0, 100), w('Direction', 'angle', 0, 180, '°'), w('Untidiness', 'mess', 0, 100)), group('In the frame', w('Scale', 'size', 35, 95), w('Across', 'x', -50, 50), w('Height', 'y', -70, 70), w('Depth', 'persp', 0, 100)), group('The card', w('Card weight', 'thick', 5, 100), w('Shade', 'shadow', 0, 100)), check('Start over after the last print', 'endless', restartAll, L()), reset('Undo arrangement', resetLayout('size', 'space', 'angle', 'persp', 'behind', 'mess', 'thick', 'shadow', 'x', 'y', 'endless'))];
  },
  Motion() {
    const w = (n, k, a = 0, b = 100, s = 1, u = '') => slide(n, k, a, b, null, L(), s, u), deck = S.mode !== 'wheel';
    return [deck && pick('Thrown prints go', 'leave', ['Over', 'Under'], null, 'L'), deck && note('Choose Underneath to keep the top picture in view the whole time.'), deck && pick('Throw to the', 'exit', ['Right', 'Left'], null, 'L'),
      group('In the air', w('Air time', 'flight', .16, 1.6, .02, 's'), S.mode !== 'clip' && w('Leap', 'bounce'), !deck && w('Ripple', 'wave'), w('Floppiness', 'bend'), w('Somersault', 'tumble'), deck && w('Jolt', 'shake')), group('In the light', w('Shine', 'gloss'), w('Rocking', 'tilt')), note('Rocking sways the prints, so light slides over the glossy picture.'), reset('Undo movement', resetLayout('leave', 'exit', 'flight', 'bounce', 'wave', 'bend', 'tumble', 'shake', 'gloss', 'tilt'))];
  },
  Backdrop: () => [tiles('Ready-made', Object.keys(BACKS), swatch, n => button(n, () => { S.back = n; S.backColour = BACKS[n][0]; save(); renderPanel(); }, S.back === n)), row('Your own', button(backImage ? 'Change image' : 'Use an image', () => $('backfile').click(), S.back === 'image')), colours('Colour', 'backColour', ['#ffffff', '#e9e7ec', '#f6e3a1', '#cf1f4c', '#15131c', '#3457e0'], () => { S.back = 'plain'; }), reset('Undo background', resetKeys('back', 'backColour'))],
  Dial: () => [check('Show the strip', 'dial'), pick('Drawn as', 'dialStyle', ['Ruler', 'Ladder', 'Dots']), check('Show the number', 'counter'), check('Show my touch in recordings', 'finger'), colours('Colour', 'dialColour', COLOURS, null, true), group('Size and position', slide('Length', 'dialLen', 24, 84), slide('Across', 'dialX', 6, 97), slide('Height', 'dialY', 20, 80)), reset('Undo strip', resetKeys('dial', 'dialStyle', 'counter', 'finger', 'dialColour', 'dialLen', 'dialX', 'dialY'))],
  Sound: () => [check('Play sounds, and keep them in the video', 'sound', wakeAudio), group('Loudness', slide('Ticks', 'clicks', 0, 100), slide('Rustle', 'paperVol', 0, 100)), reset('Undo sound', resetKeys('sound', 'clicks', 'paperVol'))],
  Output: () => [docket(), pick('Made for', 'output', Object.keys(SIZES), sizeStage, S, n => outline(1 / SIZES[n])), pick('Sharpness', 'quality', Object.keys(QUALITY)), pick('Smoothness', 'fps', ['60 fps', '30 fps']), group(slide('Movement blur', 'blur', 0, 100)), check('Preview where Instagram’s buttons sit', 'safe', () => { $('safe').hidden = !S.safe; }), note('1080p is plenty for Instagram. 30 fps finishes sooner on older phones.'),
    reset('Start fresh', () => { Object.assign(S, clone(DEFAULTS)); filmScope = 'all'; photos.forEach(x => { x.film = null; }); redo(); sizeStage(); $('safe').hidden = true; setMode('deck'); })],
};
// Each tool holds one or more parts. Tools with several show a switch at the top.
const TABS = {
  Moves: [['Moves', 'Auto']], Pictures: [['Pictures', 'Photos']], Clip: [['Clip', 'Clip']], Arrange: [['Arrange', 'Layout']], Motion: [['Movement', 'Motion'], ['Sound', 'Sound']], Look: [['Print paper', 'Frame'], ['Colour and film', 'Film']],
  Words: [['On the prints', 'Caption'], ['Headline', 'Text']], Backdrop: [['Background', 'Backdrop'], ['Counter strip', 'Dial']], Export: [['Export', 'Output']],
};
const ICONS = {
  Moves: '<rect x="3" y="8" width="11" height="13" rx="1"/><path d="M10 4.500c5-2 10 1 10.500 7M20.500 11.500l2-2.500M20.500 11.500l-3-1.500"/>', Pictures: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 16l5-5 5 5 3-3 5 4"/><circle cx="15.500" cy="8.500" r="1.500"/>', Clip: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M10 8.500v7l5.500-3.500z"/>',
  Arrange: '<rect x="3" y="9" width="10" height="12" rx="1"/><path d="M7 9V6h10v12h-4M11 6V3h10v12h-4"/>', Motion: '<path d="M2 8c3-4 6-4 9 0s6 4 11 0M2 16c3-4 6-4 9 0s6 4 11 0"/>', Look: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M7 6h10v9H7z"/>',
  Words: '<path d="M4 7V4h16v3M12 4v16M8.500 20h7"/>', Backdrop: '<path d="M3 3h18v18H3zM3 12L12 3M3 21L21 3M12 21l9-9"/>', Export: '<path d="M12 3v12M7 10.500l5 5 5-5M4 20h16"/>',
};
const svg = (inside, box = '0 0 24 24') => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="${box}" aria-hidden="true">${inside}</svg>`; return t.content.firstChild; }; // only ever given drawings written in this file
const open = { Motion: 'Motion', Look: 'Frame', Words: 'Caption', Backdrop: 'Backdrop' };
const calm = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 759px)');
const panelShown = () => !narrow.matches || document.body.classList.contains('sheet');
function sheet(on) { document.body.classList.toggle('sheet', on); }
function contents(name) {
  if (TABS[name].length === 1) return PARTS[TABS[name][0][1]]();
  return [el('div', { className: 'switch' }, ...TABS[name].map(([title, part]) => button(title, () => { open[name] = part; $('panel').scrollTop = 0; renderPanel(); }, open[name] === part))), ...PARTS[open[name]]()];
}
let tab = 'Moves';
const tabNames = () => Object.keys(TABS).filter(t => t !== (S.mode === 'clip' ? 'Pictures' : 'Clip'));
function renderPanel() {
  if (!tabNames().includes(tab)) tab = tabNames()[0];
  const panel = $('panel'), same = panel.dataset.tab === tab, top = panel.scrollTop, fields = () => [...panel.querySelectorAll('button,input,textarea')], held = fields().indexOf(document.activeElement);
  for (const l of Proofs.live) if (!l.home) Proofs.live.delete(l);
  const done = button('Done', () => { sheet(false); $('tabs').querySelector('[aria-selected=true]').focus(); }, undefined, 'done');
  panel.replaceChildren(el('div', { className: 'head' }, el('h2', { textContent: tab }), done), ...contents(tab).filter(Boolean)); panel.dataset.tab = tab; panel.scrollTop = same ? top : 0; panel.setAttribute('aria-label', tab);
  if (same && held >= 0) fields()[held]?.focus({ preventScroll: true }); // keep the keyboard where it was
  const nav = $('tabs').scrollLeft, focus = document.activeElement?.parentElement === $('tabs');
  $('tabs').replaceChildren(...tabNames().map(n => { const b = el('button', { tabIndex: n === tab ? 0 : -1, onclick: () => { sheet(!(n === tab && document.body.classList.contains('sheet'))); tab = n; renderPanel(); } }, svg(ICONS[n]), el('span', { textContent: n })); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', n === tab); return b; }));
  $('tabs').scrollLeft = nav; if (focus) $('tabs').querySelector('[aria-selected=true]').focus();
  renderStrip();
}
$('tabs').addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const n = tabNames(); tab = n[mod(n.indexOf(tab) + d, n.length)]; renderPanel(); } });

/* ---------- the film strip: every print, with the current one marked ---------- */
let stripOf = [], stripHeld = -1e4; // held: when someone last touched the strip, so it doesn't slide away under a finger
for (const type of ['pointerdown', 'pointermove', 'wheel', 'touchmove']) $('negs').addEventListener(type, () => { stripHeld = performance.now(); }, { passive: true });
function renderStrip() {
  const l = list(), clip = S.mode === 'clip', negs = $('negs');
  if (l.length !== stripOf.length || l.some((s, i) => s !== stripOf[i]) || negs.dataset.kind !== S.mode + samples + clipSample) {
    stripOf = [...l]; negs.dataset.kind = S.mode + samples + clipSample;
    const add = button('', () => $(clip ? 'clip' : 'photos').click(), undefined, 'add'); add.append(svg('<path d="M12 4v16M4 12h16"/>'), el('span', { textContent: clip ? (clipSample ? 'Choose a clip' : 'Swap clip') : samples ? 'Your photos' : 'Add more' }));
    negs.replaceChildren(add, ...l.map((s, i) => { s.neg ||= mini(s); const b = button('', () => { if (!clip) sel = i; goTo(i); if (!clip) renderPanel(); }); b.append(s.neg, el('i', { textContent: i + 1 })); b.setAttribute('aria-label', `Go to print ${i + 1}`); return b; }));
  }
  markStrip();
}
function markStrip() {
  const negs = $('negs'), now = negs.children[mod(sim.cur, list().length || 1) + 1]; if (!now || now.ariaCurrent === 'true') return;
  negs.querySelector('[aria-current]')?.removeAttribute('aria-current'); now.setAttribute('aria-current', 'true');
  if (performance.now() - stripHeld > 1500) { negs.scrollTop = now.offsetTop - (negs.clientHeight - now.offsetHeight) / 2; negs.scrollLeft = now.offsetLeft - (negs.clientWidth - now.offsetWidth) / 2; }
}

function sizeStage() { $('stage').style.setProperty('--ar', 1 / SIZES[S.output]); document.querySelector('main').style.setProperty('--ar', 1 / SIZES[S.output]); }
function setMode(m) {
  const other = m === 'clip' ? photos : frames; if ((m === 'clip') !== (S.mode === 'clip')) free(other);
  if (S.mode !== m) shutter();
  S.mode = m; document.body.dataset.mode = m; save(); clearTake(); if (m === 'clip' && !frames.length) cutClip();
  for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.mode === m);
  $('hint').textContent = m === 'wheel' ? 'Slide sideways' : 'Pull down'; view.setAttribute('aria-valuemax', list().length || 1); restart(); renderPanel();
}
// A blink of the shutter when the format changes
function shutter() { if (calm.matches) return; $('stage').classList.remove('blink'); void $('stage').offsetWidth; $('stage').classList.add('blink'); }
const FORMATS = {
  deck: { icon: '<rect x="3" y="9" width="11" height="12" rx="1"/><path d="M7 9V6h11v12h-4M11 6V3h10v12h-3"/>', about: 'A stack you throw through, one print at a time.', view: { size: 42, x: -4, y: -14 } },
  wheel: { icon: '<rect x="8" y="3" width="8" height="10" rx="1"/><path d="M2 20l3-9 3 1M22 20l-3-9-3 1M8 20v-4M12 20v-4M16 20v-4"/>', about: 'A wheel of prints. Spin it and one jumps out.', view: { size: 38, wheelY: -16, printY: -28 } },
  clip: { icon: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M10 8.500v7l5.500-3.500z"/>', about: 'A few seconds of video, cut into a paper flipbook.', view: { size: 42, x: -4, y: -14, speed: 9 } },
};
for (const [m, n] of [['deck', 'Pile'], ['wheel', 'Fan'], ['clip', 'Clip']]) { const b = button(n, () => { if (!exporting) setMode(m); }); b.dataset.mode = m; b.prepend(svg(FORMATS[m].icon)); $('modes').append(b); }
$('play').onclick = () => { wakeAudio(); setPlaying(!playing); };
$('rec').onclick = () => { wakeAudio(); toggleRecord(); };
$('export').onclick = startExport;
$('take').lastElementChild.onclick = () => { clearTake(); renderPanel(); };
$('full').onclick = () => { const on = document.body.classList.toggle('full'); $('full').lastElementChild.textContent = on ? 'Show controls' : 'Hide controls'; $('full').setAttribute('aria-pressed', on); };
addEventListener('keydown', e => { if (e.key !== 'Escape' || $('out').open) return; if (document.body.classList.contains('full')) $('full').click(); else sheet(false); });

/* ---------- front page ---------- */
let homeSet = {}, homeClip = null;
function openHome() {
  if (exporting) return; if (recording) toggleRecord(); setPlaying(false); $('home').hidden = false; $('app').inert = true; $('home').scrollTop = 0;
  homeClip ||= Array.from({ length: 12 }, (_, i) => shot(paintScene('sea', 0, i / 12)));
  $('formats').replaceChildren(...Object.entries(FORMATS).map(([mode, f]) => {
    const from = mode === 'clip' ? homeClip : photos.slice(0, 10), key = mode + from.map(lookKey).join(), c = { ...DEFAULTS[mode], ...f.view }, back = FIELDS[mode], name = [...$('modes').children].find(b => b.dataset.mode === mode).textContent;
    const canvas = Proofs.picture('home/' + mode, key, 520, 520, to => {
      Proofs.drop(homeSet[mode] || []); const l = homeSet[mode] = Proofs.develop(from, { mode }, 320), first = Proofs.start(c, mode, l.length);
      Proofs.motion(to, l, first.sim, c, mode, back);
    });
    if (!calm.matches) Proofs.live.add({ home: true, canvas, c, mode, back, shots: () => homeSet[mode], wait: 0 });
    const b = button('', () => { setMode(mode); closeHome(); }); b.append(canvas, el('span', { textContent: name }), el('small', { textContent: f.about })); return b;
  }));
}
function closeHome() {
  if ($('home').hidden) return;
  $('home').hidden = true; $('app').inert = false; for (const l of Proofs.live) if (l.home) Proofs.live.delete(l);
  wakeAudio(); if (!calm.matches) { setPlaying(true); $('hint').classList.remove('gone'); }
}
$('brand').onclick = () => { openHome(); $('homeAdd').focus({ preventScroll: true }); };
$('homeAdd').onclick = () => $('photos').click();
$('homePlay').onclick = () => { closeHome(); view.focus({ preventScroll: true }); };


function loadSamples() {
  samples = true; free(photos);
  photos = [['sea', 0, '3 january'], ['city', 1, 'late again'], ['blooms', 2, 'mum’s garden'], ['peaks', 3, 'day two'], ['dunes', 4, '19 may'], ['sea', 1, 'one more swim'], ['night', 5, 'worth the cold'], ['blooms', 7, 'for you'], ['peaks', 8, 'the long way'], ['city', 9, 'home']].map(([k, s, t], i) => shot(paintScene(k, s, .25 + .08 * i), t));
}
loadSamples(); sizeStage(); $('safe').hidden = !S.safe; setMode(S.mode);
if (!$('home').hidden) openHome(); // index.html hides it only for someone who chose Pile, Fan or Clip on another page
else if (!calm.matches) { setPlaying(true); $('hint').classList.remove('gone'); }
requestAnimationFrame(loop);
Promise.all([...HANDS.map(h => `40px "${h}"`), ...Object.values(FONTS).map(f => f.replace('1px', '40px')), '600 40px Figtree'].map(f => document.fonts.load(f))).then(() => { redo(); wordKey = dialKey = ''; inked++; renderPanel(); if (!$('home').hidden) openHome(); }).catch(() => {});
