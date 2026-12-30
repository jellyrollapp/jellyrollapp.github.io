// Spatial Studio, one moment of the scene, worked out from the time alone. The preview and the video both use it, so a video never depends on how fast the device is.
// Holds the settings, the light, and the sum of camera move + your camera + the life of the charms.
'use strict';

Object.assign(SIZES, { 'Photo 3:2': [3, 2], 'Photo 2:3': [2, 3], Custom: [1080, 1350] }); Object.assign(SIZE_NAMES, { 'Photo 3:2': 'Photo, wide', 'Photo 2:3': 'Photo, tall', Custom: 'Your own size' });
const RES = { '720p': 720, '1080p': 1080, '1440p': 1440, '4K': 2160 };
const STUDIOS = { dark: ['#2a2623', '#161412', 1, 0], light: ['#f6f3ee', '#e6e0d7', .6, 0], neutral: ['#b9b4ac', '#a7a199', .6, 0] };
// sun: where the main light comes from. key: its strength. amb: the room's. rim: light from behind
const LIGHTS = {
  'Soft daylight': { about: 'A big window up on the left.', sun: [-.45, .75, .85], key: [.62, .60, .57], amb: [.50, .50, .52], rim: [.12, .12, .14], soft: 1.3 }, 'Golden hour': { about: 'Low orange sun from the right.', sun: [.95, .42, .75], key: [.86, .62, .38], amb: [.42, .41, .50], rim: [.50, .26, .10], soft: .8 },
  'Studio flash': { about: 'One crisp light. Shadows have clear edges.', sun: [.25, .80, 1.0], key: [.86, .86, .88], amb: [.32, .32, .35], rim: [.10, .10, .12], soft: .45 }, 'Pink and blue': { about: 'Two coloured lamps, one from each side.', sun: [-.80, .45, .70], key: [.86, .42, .74], amb: [.36, .42, .62], rim: [.20, .55, 1.0], soft: 1.1 },
  Moonlight: { about: 'Cool, quiet and low.', sun: [.40, .90, .55], key: [.42, .50, .70], amb: [.30, .34, .48], rim: [.24, .30, .50], soft: 1.2 }, 'Edge light': { about: 'Light from behind draws an outline.', sun: [.50, .80, .70], key: [.40, .40, .46], amb: [.44, .43, .48], rim: [.95, .80, 1.05], soft: 1.2 },
};
const START = {
  frame: { zoom: 1, x: 50, y: 50, spin: 0, fit: 'fill' }, deep: 100, apart: 20, back: 0, scale: 100,
  move: 'Gentle Parallax', knobs: {}, amount: 100, length: 6, rounds: 1, way: 'Forward', ease: 'Steady', loop: true,
  cam: { yaw: 0, pitch: 0, dist: 100, lens: 100, persp: 100, x: 0, y: 0, roll: 0 }, air: 35, sway: 35, twinkle: 30, glow: 0,
  bg: 'photo', a: '#ffd9e6', b: '#b9a5f0', angle: 0, light: 'Soft daylight', bright: 100, room: 100, rim: 100, turn: 0, high: 0, shadow: 60, soft: 100, relief: 10,
  blur: 0, focus: 0, focusAt: 50, occ: 0, grain: 0, leak: 0, vig: 0, warm: 0, colour: 0, contrast: 0, fade: 0, shape: 'Reels 9:16', own: [1080, 1350], res: '1080p', fps: 30, file: 'mp4', still: 'png', name: 'jellyroll-spatial-studio',
};
const [S, save] = settings('jellyroll-spatial-1', START), isColour = v => /^#[0-9a-f]{6}$/i.test(v);
function tidy() { // anything damaged, or saved by an older version, falls back to the start
  const one = (k, list) => { if (!(S[k] in list)) S[k] = START[k]; }; one('move', JOURNEYS); one('ease', PACES); one('light', LIGHTS); one('shape', SIZES); one('res', RES); for (const k in START) if (typeof START[k] === 'number' && !Number.isFinite(S[k])) S[k] = START[k]; for (const g of ['cam', 'frame']) for (const k in START[g]) if (typeof S[g][k] !== typeof START[g][k] || typeof START[g][k] === 'number' && !Number.isFinite(S[g][k])) S[g][k] = START[g][k];
  if (!['Forward', 'Backward', 'There and back'].includes(S.way)) S.way = 'Forward'; if (![24, 30, 60].includes(S.fps)) S.fps = 30; if (!(S.bg in STUDIOS) && !['photo', 'colour', 'gradient', 'clear', 'green'].includes(S.bg)) S.bg = 'photo'; for (const k of ['a', 'b']) if (!isColour(S[k])) S[k] = START[k]; if (!Array.isArray(S.own) || !S.own.every(n => n >= 64 && n <= 4096)) S.own = [...START.own]; SIZES.Custom = S.own;
}
tidy();

/* ---------- the photo in the picture ---------- */
const DEEP = .55, LENS = 1 / Math.tan(20 * RAD); // how strong depth is at 100, and how far the camera stands
let photo = null, charms = [], stage = null, tileStage = null; // photo: { id, c, W, H, map: what the worker made, sample }
let span = 1; // a tall or wide picture is looked at from further away. Close up, its ends would stretch as in a wide-angle photo
const far = () => LENS * span / (S.cam.persp / 100);
function frameOf(shape = SIZES[S.shape], f = S.frame, p = photo) { // where the photo lies in the picture: its middle, its size, and how far it must be continued beyond its edges
  const [a, b] = shape, ar = a / b, fw = 2 * Math.max(1, ar), fh = 2 * Math.max(1, 1 / ar), k = Math[f.fit === 'whole' ? 'min' : 'max'](fw / p.W, fh / p.H) * f.zoom * S.scale / 100, sx = p.W * k, sy = p.H * k, gap = (size, full) => size > full ? 1 - full / size : 0, cx = .5 + (f.x / 100 - .5) * (f.fit === 'whole' ? 1 : gap(sx, fw)), cy = .5 + (f.y / 100 - .5) * (f.fit === 'whole' ? 1 : gap(sy, fh));
  const out = Math.max(.8, (fw / sx - 1) / 2 + Math.abs(cx - .5) + .45, (fh / sy - 1) / 2 + Math.abs(cy - .5) + .45); return { fw, fh, cx, cy, sx, sy, spin: [Math.cos(f.spin * RAD), Math.sin(f.spin * RAD)], out: Math.min(3, out), unit: Math.min(sx, sy) };
}
const toWorld = (F, u, v) => { const x = (u - F.cx) * F.sx, y = -(v - F.cy) * F.sy, [c, s] = F.spin; return [x * c - y * s, x * s + y * c]; }, toPhoto = (F, x, y) => { const [c, s] = F.spin, p = x * c + y * s, q = -x * s + y * c; return [F.cx + p / F.sx, F.cy - q / F.sy]; };
const reachOf = (d, deep, mid) => 1 / Math.max(.10, 1 + deep * (d - mid));
// The four places a charm can stand, as real distances in this photo
function places(m = photo.map) { const back = Math.min(m.back, m.edge - .06), near = Math.max(m.near, m.middle + .05); return { Behind: mix(back, m.edge, .55), Around: m.middle, 'In front': Math.min(1.12, near + .10), 'Close up': 1.62 }; }

/* ---------- light, background and effects ---------- */
function lookOf(t, F, o = {}) {
  const l = LIGHTS[S.light], st = STUDIOS[S.bg], key = S.bright / 100, amb = S.room / 100, rim = S.rim / 100, s0 = V3.unit(l.sun), a = Math.atan2(s0[0], s0[2]) + S.turn * RAD, e = clamp(Math.asin(s0[1]) + S.high * RAD, .05, 1.45), sun = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], m = photo.map, lens = far();
  const alone = m.layers.length < 2, keep = S.bg === 'photo' || o.plain || alone && !o.panel, uBack = S.bg === 'clear' ? 0 : S.bg === 'green' ? 5 : S.bg === 'gradient' ? 2 : S.bg === 'picture' ? 3 : S.bg === 'colour' ? 1 : st ? 4 : o.panel || S.bg === 'photo' ? 3 : 1, [ca, cb] = S.bg === 'green' ? [rgb(GREEN), rgb(GREEN)] : st ? [rgb(st[0]), rgb(st[1])] : S.bg === 'photo' ? [[0, 0, 0], [0, 0, 0]] : [rgb(S.a), rgb(S.b)], fx = o.plain ? 0 : 1;
  return { sun, key: V3.by(l.key, key), amb: V3.by(l.amb, amb), rim: V3.by(l.rim, rim), soft: l.soft * S.soft / 100, shadow: S.shadow / 100 * fx, relief: S.relief / 100 * 2.2 * fx, reach: 2.6 * Math.max(1, F.fw / 2, F.fh / 2) * .8, deep: DEEP * S.deep / 100 * (m.flat ? 0 : 1), middle: m.middle, back: S.back / 100 * .6, apart: S.apart / 100 * .45, far: lens, out: F.out, photo: [F.cx, F.cy, F.sx, F.sy], spin: F.spin, photoBack: keep || !!o.panel, keep: m.keep, onlyBase: false, moodBack: S.bg === 'photo',
    finish: { uGrade: [S.warm, S.colour, S.contrast, S.fade].map(v => v / 100 * fx), uBack, uA: ca, uB: cb, uAngle: S.angle * RAD, uLamp: st ? st[2] : 0, uTex: 0, uBackSeen: 1, uSeen: 1, uOcc: S.occ / 100 * fx, uBlur: 0, uBlurAt: lens, uGrain: S.grain / 100 * fx, uDust: 0, uLeak: S.leak / 100 * fx, uFlick: 0, uVig: S.vig / 100 * fx, uTick: Math.floor(t * 24 + 1e-4) % 997, uTurn: TAU * t / S.length } };
}

/* ---------- one moment ---------- */
const whole = n => Math.max(1, Math.round(n)), KIND = Object.fromEntries(STUFF.map((n, i) => [n, i]));
// how: 'still' shows the scene from the front with nothing moving. That is the picture you decorate
function place(at, k = {}) { // the camera, from a move's words and your own settings
  const c = S.cam, F0 = far(), near = clamp((at.hold ?? 0) + (at.near ?? 0), -1.5, at.through ? 1.2 : .86), dist = F0 * (c.dist / 100) * (1 - near), hold = at.hold ? 1 / (1 - at.hold) : 1, fov = 2 * Math.atan(clamp(1 / F0 * hold * (at.wide || 1) / (c.lens / 100), .03, 2.2)), yaw = (at.yaw || 0) / span + c.yaw * RAD, pitch = clamp((at.pitch || 0) / span + c.pitch * RAD, -1.35, 1.35), [r, u, n] = turned(yaw, -pitch, 0), look = at.look || [0, 0], x = (at.x || 0) + c.x / 100, y = (at.y || 0) + c.y / 100, eye = V3.add(V3.by(n, dist), V3.add(V3.by(r, x), V3.by(u, y))), aim = [look[0] + c.x / 100, look[1] + c.y / 100, 0];
  return { eye, at: at.through ? V3.sub(eye, [-(aim[0] - eye[0]) * .15, -(aim[1] - eye[1]) * .15, 4]) : aim, fov, roll: (at.roll || 0) + c.roll * RAD };
}
function moment(t, at, share, how, o, F) {
  const m = photo.map, mv = JOURNEYS[o.move], L = o.length, still = how === 'still', deep = DEEP * S.deep / 100 * (m.flat ? 0 : 1) * (at.deep ?? 1), open = at.open || 0, air = still ? 0 : S.air / 100 * (mv.air || 1), swing = still ? 0 : S.sway / 100, list = [], flares = [], lamps = [], flip = at.flip, shrink = flip === undefined ? 1 : Math.sqrt(Math.abs(Math.cos(flip))), u = mod(t / L * whole(o.rounds), 1);
  const lens = far(), eye0 = [0, 0, lens], stand = (uu, v, d, dy = 0, dx = 0) => { const f = smooth(clamp((d - (m.edge - .10)) / .10, 0, 1)), D = d + f * (m.keep || 1) * (S.apart / 100 * .45 + open * .55) - (1 - f) * (S.back / 100 * .6 + open * .35), k = reachOf(D, deep, m.middle), [x, y] = toWorld(F, uu, v); return [V3.add(eye0, V3.by([x + dx - 0, y + dy, -lens], k)), k]; };
  for (const c of charms) {
    if (c.hide) continue; const C = CHARMS[c.name]; if (!C) continue; const seed = c.seed, fl = air * (c.air ?? 1), sw = swing * (c.sway ?? 1), n1 = whole(L / (3.6 + seed * 1.6)), n2 = whole(L / (4.4 + seed * 2.2)), a = TAU * (t / L * n1 + seed), b = TAU * (t / L * n2 + seed * 3.7);
    let dy = fl * .055 * Math.sin(a) * F.unit * .5, dx = fl * .022 * Math.sin(b) * F.unit * .5, pop = 1; if (!still && mv.wave) dy += .10 * Math.sin(TAU * (u * 2) - c.u * 7) * (o.wave ?? 1); if (!still && mv.hop) { const h = Math.abs(Math.sin(TAU * u + (seed - .5) * .9)); dy += .16 * h * h; pop = 1 + .08 * (h - .5); }
    const [p, k] = stand(c.u, c.v, c.d, dy, dx), size = c.size * F.unit * k * (C.size || 1) * shrink, stuff = c.stuff || C.stuff, hue = c.hue || C.hue, own = HUES[hue] || (isColour(hue) ? hue : HUES[C.hue]), col = rgb(own), glow = Math.max(c.glow ?? S.glow / 100, stuff === 'Light' ? .55 : 0), tw = still ? 0 : S.twinkle / 100 * (c.twinkle ?? 1);
    const base = compose(turned(.30 + (c.yaw || 0) * RAD + sw * .55 * Math.sin(b), .12 + (c.pitch || 0) * RAD + sw * .16 * Math.sin(a + 1), 0), turned(0, 0, 0)), spin = turned(0, 0, -((c.rot || 0) * RAD) + sw * .10 * Math.sin(a + .7) + S.frame.spin * RAD), kind = KIND[stuff];
    list.push({ id: c.id, name: c.name, stuff, x: p[0], y: p[1], z: p[2], m: compose(spin, base), s: size * pop, rgb: col, alpha: (c.alpha ?? 1), kind, mode: hue === 'Rainbow' ? 1 : hue === 'Clear' ? 2 : 0, seed, gloss: c.gloss ?? .8, part: KIND[C.solid || (SEE_THROUGH.has(stuff) || stuff === 'Light' || stuff === 'Chrome' ? stuff : 'Glossy')], bend: clamp(size * 1.6, .15, 1), glow, lit: at.dark ? smooth(clamp((c.d - at.dawn + .28) / .34, 0, 1)) ** 2.2 : 1, r: size * .55, k });
    if (glow > .01) { const e = glow * (still ? 1 : .86 + .14 * Math.sin(a * 2)); flares.push({ at: [p[0], p[1], p[2] - size * .1], size: size * 1.15, rgb: col.map(v => mix(v, 1, .15)), a: e * .8 * (c.alpha ?? 1) }); lamps.push({ at: [p[0], p[1], p[2] + .05, e * size * 3.2], rgb: col }); }
    if (tw > .01) for (let i = 0; i < 2; i++) { const nn = whole(L / (2.2 + ((seed * 7 + i * .37) % 1) * 2.4)), g = Math.max(0, Math.sin(TAU * (t / L * nn + seed * 5 + i * .43))) ** 14, w = TAU * ((seed * 11 + i * .5) % 1); if (g > .02) flares.push({ at: [p[0] + Math.cos(w) * size * .36, p[1] + Math.sin(w) * size * .36, p[2] + size * .35], size: size * (.30 + .30 * g), rgb: [1, .98, .93], a: g * Math.min(1, tw * 1.5) * (c.alpha ?? 1), star: true, turn: .3 * g }); }
  }
  lamps.sort((a, b) => b.at[3] - a.at[3]); let copies = [{}], eye = place({ ...at, through: o.move === 'Zoom Through' }); const half = [F.fw / 2, F.fh / 2];
  if (at.spin !== undefined || flip !== undefined) { // the photo as a card that turns right round. It flattens as it comes edge-on, so no gap can show
    const a = at.spin ?? flip, c = Math.cos(a), s = .80, flat = Math.abs(c) ** .8, turn = c < 0 ? a - Math.PI : a, world = at.spin !== undefined ? { yaw: turn } : { pitch: turn }; copies = [{ world: worldOf({ s, ...world }), charmWorld: at.spin !== undefined ? worldOf({ s, yaw: a }) : worldOf({ s, ...world }), panel: [half[0], half[1], .07, .006], deep: flat }]; }
  else if (at.tunnel !== undefined) copies = [2, 1, 0].map(n => { const q = at.tunnel - n; return { world: worldOf({ z: q * at.step * span }), panel: [half[0], half[1], .25, 0], hole: .95 * clamp(q / .94, 0, 1) ** 1.5, light: n > 1, size: 1 - smooth(clamp((q - .5) / .4, 0, 1)) }; }); // the charms of a photo that is passing shrink away, so none is left hanging when it is gone
  else if (at.nest !== undefined) { const r = .2; copies = [0, 1].map(n => { const s = r ** (n - at.nest), a = n ? smooth(clamp((s - r * 1.05) / (r * 1.7), 0, 1)) : 1, g = 1 + .25 * s * s; return { world: worldOf({ s }), panel: n ? [half[0] * g, half[1] * g, .16, .05 + .10 * (1 - s)] : undefined, alpha: a, deep: n ? 1 : 1 / s, charms: a > .5 || !n }; }); }
  return { cam: eye, charms: list, lamps, flares, copies, deep: at.deep ?? 1, open, dawn: at.dark ? [at.dawn, 1] : [0, 0], share, focus: at.focus };
}
// Everything the engine needs for time t. fps is given when a video is being made
function scene(t, { how = 'full', fps = 0, o = S, shape } = {}) {
  const F = frameOf(shape); span = Math.max(F.fw, F.fh) / 2; if (how === 'photo' || how === 'still') { const m = moment(0, {}, 1, 'still', o, F); m.cam = { eye: [0, 0, far()], at: [0, 0, 0], fov: 2 * Math.atan(1 / far()), roll: 0 }; if (how === 'photo') Object.assign(m, { charms: [], lamps: [], flares: [] }); const L = lookOf(0, F, { plain: how === 'photo' }); if (how === 'photo') Object.assign(L.finish, { uBack: 1 }); return { moments: [m], L, F }; }
  const k = {}, own = S.knobs[o.move] || {}; for (const n in MOVE_KNOBS) k[n] = (own[n] ?? 100) / 100 * (o.amount ?? 100) / 100; const mv = JOURNEYS[o.move], fast = Clock.playing && !fps, open = o.blur / 100, n = open > .01 ? fps ? 10 : fast ? (Clock.sharp > .7 ? 4 : 1) : 8 : 1, wide = open * .9 / (fps || 30), moments = [];
  for (let i = 0; i < n; i++) { const q = t + ((i + .5) / n - .5) * wide, T = o.loop ? mod(q, o.length) : clamp(q, 0, o.length); const parts = journey(T, o).sort((a, b) => a[1] - b[1]); for (const [v, w] of parts) moments.push(moment(T, mv.at(v, k), w / n, 'full', o, F)); }
  const mid = moments[moments.length >> 1], L = lookOf(t, F, { panel: mv.panel }), fade = o.move === 'Zoom Through' ? L.fade = [.55 * span, 1.35 * span] : 0, focus = Math.max(S.focus, mid.focus !== undefined ? 45 : 0) / 100, m = photo.map, eye = mid.cam.eye;
  if (focus > .01) { const f = mid.focus !== undefined ? mid.focus : S.focusAt / 100, d = mix(Math.min(1.3, m.near + .10), m.back, f), z = far() * (1 - reachOf(d, L.deep, m.middle)); L.finish.uBlur = focus ** 1.5 * .30 / Math.tan(mid.cam.fov / 2) * .36 * LENS; L.finish.uBlurAt = Math.max(.25, eye[2] - z); }
  return { moments, L, F };
}
