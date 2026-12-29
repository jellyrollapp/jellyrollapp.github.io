// Photo Booth: photos taken or chosen, printed as a strip of photographic paper.
// strip() describes the print in inches, sceneAt(t) where it is at each moment. prints.js turns both into a picture.
'use strict';

const STYLES = ['Classic Booth', 'Vintage Booth', 'Colour Booth', 'Retro Studio', 'Minimal Booth'];
const STYLE_NOTES = ['Hard flash, black and white, glossy white paper.', 'Warm, faded and handled for years.', 'Soft colour with pale highlights, on glossy paper.', 'Cream silk-textured paper with wider borders.', 'Clean matte paper, thin borders and no wear.'];
const STYLE_START = [
  { paper: '#f7f6f2', edge: '#f7f6f2', finish: 1, border: .15, gap: .09, round: false, tooth: 30, grain: 24, fade: 0, yellow: 4, wear: 4, dust: 0, scratch: 0, marks: 20, contrast: 50, shadow: 80, curl: 55 },
  { paper: '#f0e6cf', edge: '#f0e6cf', finish: 0, border: .17, gap: .11, round: false, tooth: 55, grain: 46, fade: 42, yellow: 55, wear: 46, dust: 26, scratch: 22, marks: 55, contrast: 46, shadow: 85, curl: 75 },
  { paper: '#f6f2ea', edge: '#f6f2ea', finish: 1, border: .15, gap: .09, round: false, tooth: 30, grain: 28, fade: 14, yellow: 14, wear: 8, dust: 4, scratch: 0, marks: 25, contrast: 50, shadow: 80, curl: 60 },
  { paper: '#f4ead6', edge: '#f4ead6', finish: 2, border: .26, gap: .17, round: true, tooth: 75, grain: 26, fade: 6, yellow: 16, wear: 10, dust: 4, scratch: 0, marks: 20, contrast: 52, shadow: 85, curl: 45 },
  { paper: '#ffffff', edge: '#ffffff', finish: 0, border: .10, gap: .06, round: false, tooth: 15, grain: 4, fade: 0, yellow: 0, wear: 0, dust: 0, scratch: 0, marks: 0, contrast: 50, shadow: 55, curl: 20 }];
const RATIOS = { 'Portrait 4:5': 4 / 5, Square: 1, 'Landscape 5:4': 5 / 4 }, MAX = 12, WIDE = 2;
const MOTIONS = { None: 'A still picture.', 'Print Ejection': 'The strip feeds out of the booth.', 'Photo Development': 'The photos come up on blank paper.', 'Print Drop': 'The strip drops and settles.', 'Memory Loop': 'A slow tilt under the window.' };
const START = { style: 0, ...STYLE_START[0], vertical: true, count: 4, ratio: 'Square', bottom: false, turn: -5, date: false, day: '', form: 'DD.MM.YYYY', place: 'border', time: '', note: '', hand: 'Pencil', imprint: '', motion: 'None', length: 6, hold: 1.6, loop: true, back: 'oak', size: 'Reels 9:16', print: 88, res: '1080p', fps: 30, wait: 3 };
const [S, save] = settings('jellyroll-photobooth-1', START);
if (!STYLES[S.style]) S.style = 0; if (!RATIOS[S.ratio]) S.ratio = START.ratio; if (!SIZES[S.size]) S.size = START.size; if (!MOTIONS[S.motion]) S.motion = 'None'; if (!HANDS[S.hand]) S.hand = START.hand; if (!(S.form in DATE_FORMS)) S.form = START.form; S.count = clamp(Math.round(S.count), 2, 6); if (S.back === 'picture' || !(S.back in TOPS || S.back === 'clear' || /^#[0-9a-f]{6}$/i.test(S.back))) S.back = START.back;
shell({ here: 'Photo Booth', strip: true, about: 'Your printed photo strip', drop: 'Your photos go on the strip.' });
let maker, plate, list = [], sample = true, sel = 0, serial = 1, backPic = null, swapAt = -1, openMore = false, fonts = 0;
const shotOf = c => ({ id: serial++, c, mini: mini(c), levels: levelsOf(c), crop: { zoom: 1, x: 50, y: 40 } });

/* ---------- the strip ---------- */
const lookOf = (o = S, style = S.style) => ({ uStyle: style, uPaper: o.finish, uOvalPic: 0, uPaperColour: paperOf(o.paper), uBorderColour: rgb(o.edge), uGrain: o.grain / 100, uFade: o.fade / 100, uColourFade: o.fade / 100, uYellow: o.yellow / 100, uDust: o.dust / 100, uScratch: o.scratch / 100, uMarks: o.marks / 100, uTooth: o.tooth / 100, uContrast: (o.contrast - 50) / 50, uSeed: 3 });
function strip(o = S, style = S.style, words = true) {
  const n = o.count, b = o.border, g = o.gap, a = RATIOS[o.ratio], when = words && S.date && [dateText(S.day, S.form), S.time].filter(Boolean).join('  '), onEdge = when && S.place === 'border', note = words && S.note.trim(), imprint = words && S.imprint.trim();
  const fw = o.vertical ? WIDE - 2 * b : (WIDE - 2 * b) * a, fh = fw / a, need = (note ? .40 : 0) + (onEdge || imprint ? .19 : 0), foot = Math.max(o.bottom ? b + .5 : b, need ? need + b * .55 : 0);
  const W = o.vertical ? WIDE : 2 * b + n * fw + (n - 1) * g, H = o.vertical ? b + n * fh + (n - 1) * g + foot : b + fh + foot;
  const frames = Array.from({ length: n }, (_, i) => { const p = list[i % list.length]; return { x: b + (o.vertical ? 0 : i * (fw + g)), y: b + (o.vertical ? i * (fh + g) : 0), w: fw, h: fh, photo: p.c, crop: p.crop, levels: p.levels }; });
  const dark = lumOf(o.edge) < .4, pen = dark ? '#efe9dc' : S.hand === 'Pencil' ? '#4b4744' : '#23305a', small = dark ? '#cfc8ba' : '#5a544d';
  const ink = need ? (c, k) => { let y = H - foot + b * .15; if (note) { handwritten(c, note, W / 2 * k, (y + .31) * k, .30 * k, S.hand, pen, (W - .3) * k); y += .40; } if (onEdge || imprint) { c.fillStyle = small; const size = .095 * k, base = (y + .115) * k, face = '600 1px "Saira Semi Condensed"'; c.letterSpacing = `${.012 * k}px`; const put = (t, x, al, max) => { c.textAlign = al; c.font = `600 ${size}px "Saira Semi Condensed", sans-serif`; const w = c.measureText(t).width; if (w > max) c.font = `600 ${size * max / w}px "Saira Semi Condensed", sans-serif`; c.fillText(t, x, base); }; if (onEdge && imprint) { put(imprint, b * k, 'left', (W * .52 - b) * k); put(when, (W - b) * k, 'right', (W * .44 - b) * k); } else put(imprint || when, W / 2 * k, 'center', (W - 2 * b) * k); } } : null;
  const glow = when && !onEdge ? (c, k) => { const f = frames[n - 1]; burned(c, when.replace(/[A-Za-z]+/g, m => String(MONTHS.findIndex(x => x.toLowerCase().startsWith(m.toLowerCase().slice(0, 3))) + 1).padStart(2, '0')), (f.x + f.w - .09) * k, (f.y + f.h - .09) * k, .105 * k); } : null;
  return { W, H, frames, round: o.round ? .10 : .012, edge: 0, shape: 0, wear: o.wear / 100, look: lookOf(o, style), skin: o.finish, gloss: 1, thick: .006, ink, glow, plaque: (S.back === 'booth' || S.motion === 'Print Ejection') && plaque, key: [frames.map(f => [f.x, f.y, f.w, f.h, f.crop.zoom, f.crop.x, f.crop.y].map(v => +v.toFixed(3))).join(';'), list.map(p => p.id), n].join('|'), inkKey: [note, S.hand, when, S.place, imprint, dark, fonts, words].join('~') };
}
const lumOf = hex => { const [r, g, b] = rgb(hex); return r * .3 + g * .59 + b * .11; };
function plaque(c) { c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 84px "Saira Semi Condensed", sans-serif'; c.letterSpacing = '26px'; c.fillText('PHOTOS', 343, 70); }

/* ---------- time ---------- */
const moving = () => S.motion !== 'None', ends = () => S.loop && S.motion !== 'Memory Loop' ? .8 : 0;
const length = () => !moving() ? 1 : S.motion === 'Memory Loop' ? S.length : Math.max(S.length, S.hold + ends() + 1.8);
const settle = (t, f, k) => t < 0 ? 0 : Math.exp(-t * k) * Math.sin(t * f);
function sceneAt(t, O) {
  const L = length(), m = S.motion, curl = S.curl / 100, booth = S.back === 'booth' || (m === 'Print Ejection' && S.back in TOPS), rest = booth ? 0 : -S.turn * Math.PI / 180, long = O[1] >= O[0], bend = .17 * curl, corner = .10 * curl;
  let pos = [0, 0, booth ? .09 : 0], turn = rest, tilt = [0, 0], c = long ? [bend, .012 * curl, corner, corner * .6] : [.012 * curl, bend, corner, corner * .6], out = {}; if (booth) c = c.map(v => v * .55);
  const end = L - ends(), leave = ends() ? smooth(clamp((t - end) / .75, 0, 1)) * clamp((t - end) / .75, 0, 1) : 0;
  if (m === 'Print Ejection') { // rollers push it out in short pulls, then let go
    const slot = O[1] + .075, start = 2 * O[1] + .16, from = .35, go = L - S.hold - ends() - from - .35, p = clamp((t - from) / go, 0, 1), pulls = 2 * S.count, stepped = (Math.floor(p * pulls) + smooth(clamp((p * pulls % 1) / .82, 0, 1))) / pulls, fed = p >= 1 ? 1 : mix(p, stepped, .75), after = t - from - go, fall = clamp(after / .16, 0, 1);
    pos[1] = start * (1 - fed) * .985 + start * .015 * (1 - fall * fall) - .042 + (after > .16 ? Math.abs(settle(after - .16, 26, 9)) * .022 : 0); const buzz = p > 0 && p < 1 ? .0016 * Math.sin(t * 190) : 0; pos[0] += buzz; const free = fed * (after < 0 ? 1 : 1); tilt = [settle(after - .1, 13, 3.2) * .035 + buzz * 2, 0]; c = [c[0] * free, c[1], c[2] * free, c[3] * free]; turn = settle(after - .1, 11, 3) * .012; out.uHide = slot; if (leave) { pos[1] -= leave * (2 * O[1] + 1.6); pos[2] += .55 * Math.min(1, leave * 5); turn += leave * .16; }
  } else if (m === 'Print Drop') {
    const from = .25, T = .78, p = clamp((t - from) / T, 0, 1), after = t - from - T, air = 1 - p; pos[1] = air * air * 2.9 + (after < 0 ? 0 : -.05 * (1 - Math.exp(-after * 7))) + .05; pos[0] = -.55 * air * air; pos[2] = 2.1 * (1 - p * p) + (after > 0 ? Math.abs(settle(after, 15, 7)) * .10 : 0); turn = rest + .85 * air + (after > 0 ? .05 * Math.exp(-after * 6) - .0 : .05); tilt = [.38 * air * Math.cos(t * 5), .30 * air * Math.sin(t * 6 + 1)]; const flex = after > 0 ? 1 + settle(after, 24, 5) * .9 : 1 + .8 * air; c = c.map(v => v * flex); if (p <= 0) pos[1] = 9;
    if (leave) { pos[2] += leave * 1.5; pos[1] -= leave * 4.4; turn -= leave * .5; tilt[1] += leave * .12; }
  } else if (m === 'Photo Development') { const p = clamp((t - .6) / (L - S.hold - ends() - .6), 0, 1); out.uDev = p ** 1.15; out.uWet = .85 * (1 - smooth(clamp((t - (L - S.hold - ends()) + .8) / 1.6, 0, 1))); out.uExpose = (smooth(clamp(t / .5, 0, 1)) * (ends() ? 1 - smooth(clamp((t - L + ends()) / .7, 0, 1)) : 1)) ** 2.2; out.uWin = [-.44 + .10 * wob(t, L, .15, 2), .62]; }
  else if (m === 'Memory Loop') { const a = 2 * Math.PI * t / L; tilt = [.075 * Math.sin(a), .055 * Math.cos(a)]; turn = rest + .028 * Math.sin(a + .7); pos[2] = .06 + .02 * Math.sin(a); out.uWin = [-.40 + .13 * Math.sin(a), .56 + .07 * Math.cos(a)]; out.push = 1 + .012 * Math.sin(a); }
  pos[2] += Math.abs(tilt[0]) * O[0] + Math.abs(tilt[1]) * O[1]; return { pos, turn, tilt, c, out, booth };
}
function draw(t) {
  const { width: w, height: h } = plate.canvas, s = strip(); s.needBare = S.motion === 'Photo Development'; const v = maker.prepare(s, Math.max(w, h) > 2600 ? 4096 : 2048), O = v.uO, now = sceneAt(t, O), { push = 1, ...out } = now.out, back = maker.backdrop(S, backPic, w, h);
  if (now.booth) Object.assign(back, { uTopKind: TOPS.booth, uBack: 0 });
  const room = now.booth ? [O[0] + .32, O[1] + .40] : O; maker.paint(w, h, { ...v, ...back, ...maker.camera(room, w, h, push * (now.booth ? Math.max(S.print, 60) / 88 * .98 : S.print / 100), now.booth ? .35 : 1, now.booth ? 0 : S.turn * Math.PI / 180), uPos: now.pos, uTurn: [Math.cos(now.turn), Math.sin(now.turn)], uTilt: now.tilt, uCurl: now.c, uShadow: S.back === GREEN && !now.booth ? 0 : S.shadow / 100 * 1.15, uCloth: rgb(now.booth ? '#8f261e' : S.back === 'linen' ? '#cdbfa6' : '#e4ded2'), uTick: moving() ? Math.floor(t * 24 + 1e-4) % 997 : 1, ...out });
}

/* ---------- photos ---------- */
async function add(files) {
  const room = MAX - (sample ? 0 : list.length); if (!room) return toast(`You can keep up to ${MAX} photos here. Remove one to add another.`);
  toast(files.length > 1 ? 'Opening your photos' : 'Opening your photo'); const good = await readPhotos(files.slice(0, room), 2304); if (!good.length) return; if (/^Opening/.test($('toast').textContent)) $('toast').classList.remove('on'); put(good); if (files.length > room) toast(`You can keep up to ${MAX} photos here, so the first ${room} were added.`);
}
function put(canvases) { if (sample) { drop(list); list = []; sample = false; } sel = list.length; list.push(...canvases.map(shotOf)); changed(true); }
const drop = shots => shots.forEach(p => { p.c.width = p.c.height = 1; });
async function swap(files) { const [c] = await readPhotos(files.slice(0, 1), 2304); if (c && list[swapAt]) { drop([list[swapAt]]); list[swapAt] = shotOf(c); sample = false; sel = swapAt; changed(); } }
function remove(i) { drop(list.splice(i, 1)); sel = clamp(sel, 0, list.length - 1); if (!list.length) return samples(); changed(); }
function shiftTo(from, to) { if (to < 0 || to >= list.length) return; list.splice(to, 0, ...list.splice(from, 1)); sel = to; changed(); }
function changed(restart) { if (restart) again(); Tools.render(); Clock.redraw(); }
const again = () => { Clock.t = 0; Clock.play(moving() && !calm.matches); };
const sampleShots = async () => (await Promise.all([['booth-1', 'sea', 0], ['booth-2', 'peaks', 3], ['booth-3', 'blooms', 2], ['booth-4', 'dunes', 4]].map(a => samplePhoto(...a)))).map(shotOf);
async function samples() { const old = list; list = await sampleShots(); drop(old); sample = true; sel = 0; changed(); }
const camera = only => Cam.open({ shots: only >= 0 ? 1 : S.count, ratio: RATIOS[S.ratio], wait: S.wait, setWait: n => { S.wait = n; save(); }, use: only >= 0 ? 'Use this photo' : 'Print my strip', done: shots => { if (!shots.length) return; if (only >= 0 && list[only]) { drop([list[only]]); list[only] = shotOf(shots[0]); sample = false; sel = only; changed(); return; } drop(list); list = shots.map(shotOf); sample = false; sel = 0; changed(true); } });
function negs() {
  const top = [$('negs').scrollTop, $('negs').scrollLeft];
  $('negs').replaceChildren(...list.map((p, i) => { const c = canvasOf(120, 120); c.getContext('2d').drawImage(p.mini, 0, 0); const b = el('button', { onclick: () => { sel = i; Tools.open('Photos'); }, draggable: true, className: i >= S.count ? 'spare' : '' }, c, el('i', { textContent: i + 1 })); b.setAttribute('aria-label', `Photo ${i + 1}${i >= S.count ? ', not on the strip' : ''}`); if (i === sel) b.setAttribute('aria-current', 'true');
    b.ondragstart = e => { e.dataTransfer.setData('text/frame', i); e.dataTransfer.effectAllowed = 'move'; b.classList.add('drag'); }; b.ondragend = () => b.classList.remove('drag'); b.ondragover = e => { if (e.dataTransfer.types.includes('text/frame')) e.preventDefault(); }; b.ondrop = e => { if (!e.dataTransfer.types.includes('text/frame')) return; e.preventDefault(); shiftTo(+e.dataTransfer.getData('text/frame'), i); }; return b; }),
    (() => { const b = button('', () => $('photos').click(), undefined, 'add'); b.append(svg('<path d="M12 4v16M4 12h16"/>'), el('span', { textContent: sample ? 'Your photos' : 'Add more' })); return b; })());
  [$('negs').scrollTop, $('negs').scrollLeft] = top; bar();
}
function bar() { document.body.classList.toggle('still', !moving()); $('export').textContent = moving() ? 'Make video' : 'Save picture'; }

/* ---------- pictures for the choices ---------- */
const stills = {};
function styleTile(i) {
  const s = strip({ ...START, ...STYLE_START[i], count: 3, ratio: 'Square', vertical: true }, i, false), key = s.key; if (stills[i]?.key !== key) {
    const c = canvasOf(180, 180), g = c.getContext('2d'), p = maker.develop(s, 460); g.fillStyle = '#b9ab95'; g.fillRect(0, 0, 180, 180); g.save(); g.translate(90, 104); g.rotate(-.07); g.shadowColor = '#0007'; g.shadowBlur = 9; g.shadowOffsetY = 4; const w = 104, h = w * p.height / p.width; g.drawImage(p, -w / 2, -h * .30, w, h); g.restore(); stills[i] = { key, c }; }
  return copyOf(stills[i].c);
}

/* ---------- panel ---------- */
const touch = () => { save(); Clock.redraw(); }, pct = (label, key) => slider(label, () => S[key], v => { S[key] = v; touch(); }, 0, 100), inch = (label, key, max) => slider(label, () => S[key], v => { S[key] = v; touch(); }, 0, max, .01, v => v.toFixed(2) + '″');
const check = (label, key) => { const i = el('input', { type: 'checkbox', checked: S[key], onchange: () => { S[key] = i.checked; if (key === 'date' && i.checked && !S.day) S.day = today(); touch(); Tools.render(); } }); return el('label', { className: 'check' }, i, label); };
const words = (label, key, props) => field(label, S[key], v => { S[key] = v; touch(); }, props);
function pickMotion(m) { S.motion = m; if (m === 'Memory Loop') S.length = 6; touch(); Tools.render(); again(); }
const PARTS = {
  Photos: () => { const p = list[sel]; return [row('', button('Take photos', () => camera(-1), undefined, 'main'), button('Upload photos', () => $('photos').click(), undefined, sample ? 'main' : ''), !sample && button('Remove all', samples)), note(sample ? 'These sample faces were made by a computer. Take or upload your own. Photos stay on this device.' : list.length > S.count ? `The strip has room for ${S.count}, so photos after ${S.count} are left off.` : list.length < S.count ? `The strip has ${S.count} frames, so your photos repeat.` : 'Your photos stay on this device.'),
    group(`Photo ${sel + 1}`, row('', button('Move earlier', () => shiftTo(sel, sel - 1)), button('Move later', () => shiftTo(sel, sel + 1)), button('Replace', () => { swapAt = sel; $('swap').click(); }), button('Retake', () => camera(sel)), button('Remove', () => remove(sel)))), framing(p.crop, () => Clock.redraw()), row('', button('Undo framing', () => { Object.assign(p.crop, { zoom: 1, x: 50, y: 40 }); changed(); }))]; },
  Strip: () => [pickOf('Photos on the strip', [2, 3, 4, 5, 6].map(n => [n, String(n)]), S.count, v => { S.count = v; touch(); }), pickOf('Direction', [[true, 'Down'], [false, 'Across']], S.vertical, v => { S.vertical = v; touch(); }), pickOf('Photo shape', Object.keys(RATIOS).map(k => [k, k]), S.ratio, v => { S.ratio = v; touch(); }),
    group('Borders', inch('Around the edge', 'border', .5), inch('Between photos', 'gap', .5), check('Wider at the bottom', 'bottom')), colourRow(S.edge, ['#ffffff', '#f7f6f2', '#f4ead6', '#1b1816', '#c9bde8', '#e9b23c', '#f0593a'], v => { S.edge = v; touch(); }), pickOf('Corners', [[false, 'Cut square'], [true, 'Rounded']], S.round, v => { S.round = v; touch(); })],
  Style: () => [tilesOf('Print style', STYLES, STYLES[S.style], n => styleTile(STYLES.indexOf(n)), n => { S.style = STYLES.indexOf(n); Object.assign(S, STYLE_START[S.style]); touch(); }), note(STYLE_NOTES[S.style]), pickOf('Paper surface', [[1, 'Glossy'], [0, 'Matte'], [2, 'Silk']], S.finish, v => { S.finish = v; touch(); }), (() => { const r = colourRow(S.paper, ['#ffffff', '#f7f6f2', '#f4ead6', '#f0e6cf', '#e6d3ae'], v => { const same = S.edge === S.paper; S.paper = v; if (same) S.edge = v; touch(); }); r.firstChild.textContent = 'Paper colour'; return r; })(),
    more('Fine details', openMore, v => { openMore = v; }, pct('Contrast', 'contrast'), pct('Grain', 'grain'), pct('Fading', 'fade'), pct('Yellowing', 'yellow'), pct('Worn edges', 'wear'), pct('Dust', 'dust'), pct('Scratches', 'scratch'), pct('Uneven print', 'marks'), pct('Paper texture', 'tooth'), pct('Paper curl', 'curl')), row('', button('Undo changes', () => { Object.assign(S, STYLE_START[S.style]); touch(); Tools.render(); }))],
  Words: () => [words('Handwritten note', 'note', { placeholder: 'Nothing written' }), S.note && pickOf('Written in', Object.keys(HANDS).map(k => [k, k]), S.hand, v => { S.hand = v; touch(); }), words('Booth or studio name', 'imprint', { placeholder: 'Printed small at the bottom' }), check('Add a date', 'date'),
    S.date && row('Date', (() => { const i = el('input', { type: 'date', value: S.day, oninput: () => { S.day = i.value; touch(); } }); i.setAttribute('aria-label', 'Date on the strip'); return i; })()), S.date && pickOf('Written as', Object.keys(DATE_FORMS).map(k => [k, dateText(S.day || today(), k)]), S.form, v => { S.form = v; touch(); }), S.date && words('Time', 'time', { placeholder: 'Leave empty for none', maxLength: 8 }), S.date && pickOf('Where', [['border', 'On the border'], ['photo', 'In the last photo']], S.place, v => { S.place = v; touch(); }), S.date && S.place === 'photo' && note('Burned into the film in orange numbers, the way a camera does it.'), note('Only what you type here is printed.')],
  Motion: () => [el('div', { className: 'choices' }, ...Object.keys(MOTIONS).map(n => { const b = button('', () => pickMotion(n), n === S.motion); b.append(el('span', { textContent: n }), el('small', { textContent: MOTIONS[n] })); return b; })), moving() && group('Timing', slider('Whole video', length, v => { S.length = v; touch(); }, 3, 20, .5, seconds), S.motion !== 'Memory Loop' && slider('Hold at the end', () => S.hold, v => { S.hold = v; touch(); }, .5, 8, .1, seconds)), moving() && S.motion !== 'Memory Loop' && pickOf('When it ends', [[true, 'Loop'], [false, 'Play once']], S.loop, v => { S.loop = v; touch(); }), S.motion === 'Print Ejection' && S.back in TOPS && note('This one always happens in the booth. The background you chose is used for the still picture and the other movements.'), !moving() && note('Choose a movement to make a video. The still picture can be saved either way.')],
  Scene: () => [...backdropParts(S, [...TOP_NAMES, ['booth', 'In the booth'], ['clear', 'See-through']], backPic, touch), pickOf('Picture shape', Object.keys(SIZES).map(k => [k, SIZE_NAMES[k]]), S.size, v => { S.size = v; touch(); }, shapeIcon), group('Placing', slider('Size', () => S.print, v => { S.print = v; touch(); }, 40, 150), slider('Turn', () => S.turn, v => { S.turn = v; touch(); }, -30, 30, 1, v => v + '°'), pct('Shadow', 'shadow')), row('', button('Start over', () => { Object.assign(S, clone(START)); touch(); Tools.render(); again(); }))],
  Export: () => exportParts(),
};
function exportParts() {
  const [w, h] = sizeOf(S.size, S.res === '4K' ? 2160 : 1080), clear = S.back === 'clear' , s = strip(), k = printScale(s);
  return [pickOf('Quality', [['1080p', '1080p'], ['4K', '4K']], S.res, v => { S.res = v; save(); }),
    group('Picture', note(`The strip where it lies, ${w} × ${h}.`), row('', button('Save as PNG', () => still('image/png'), undefined, moving() ? '' : 'main'), !clear && button('Save as JPG', () => still('image/jpeg')))),
    group('Just the strip', note(`Flat and cut out, ready to print at ${s.W.toFixed(1)} × ${s.H.toFixed(1)} inches (${Math.round(s.W * k)} × ${Math.round(s.H * k)} pixels).`), row('', button('Cut-out PNG', () => flat('image/png')), button('JPG on white', () => flat('image/jpeg')))),
    group('Video', ...(!moving() ? [note('Pick a movement first.'), row('', button('Choose a movement', () => Tools.open('Motion')))] : [pickOf('Frames a second', [24, 30, 60].map(n => [n, String(n)]), S.fps, v => { S.fps = v; save(); }), el('div', { className: 'docket' }, el('dl', {}, ...[['Size', `${w} × ${h}`], ['Length', seconds(length())], ['File', clear && !(S.motion === 'Print Ejection' && S.back in TOPS) ? 'WebM, see-through' : 'MP4'], ['Movement', S.motion]].map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b })))), button('Make video', make, undefined, 'main')), clear && note('MP4 can’t be see-through, so this saves as WebM. It needs Chrome or Edge to make. For other apps, use the green screen.'), S.res === '4K' && note('4K takes about four times as long and may not work on a phone.')]))];
}
const printScale = s => Math.min(600, maker.limit / Math.max(s.W, s.H));
async function still(type) {
  if (Video.busy) return; const [w, h] = sizeOf(S.size, S.res === '4K' ? 2160 : 1080), keep = S.motion;
  try { await maker.ready(S.back); S.motion = keep === 'Print Ejection' || keep === 'None' ? keep : 'None'; plate.size(w, h); draw(S.motion === 'None' ? 0 : length() - ends() - .05); const c = copyOf(plate.canvas); await savePicture(c, type, 'jellyroll-photo-strip', `Saved your picture, ${w} × ${h}`); } catch (e) { console.error(e); toast('Couldn’t save the picture. Try 1080p. Your device may be low on memory.'); } finally { S.motion = keep; Clock.redraw(); }
}
async function flat(type) {
  if (Video.busy) return; const s = strip(), k = printScale(s), w = Math.round(s.W * k), h = Math.round(s.H * k);
  try { const v = maker.prepare(s, 4096); plate.size(w, h); maker.paint(w, h, { ...v, uFlat: 1 }); const c = canvasOf(w, h), g = c.getContext('2d'); if (type !== 'image/png') { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); } g.drawImage(plate.canvas, 0, 0); await savePicture(c, type, 'jellyroll-strip-to-print', `Saved your strip, ${w} × ${h}`); } catch (e) { console.error(e); toast('Couldn’t save the strip. Your device may be low on memory.'); } finally { Clock.redraw(); }
}
async function make() { await maker.ready(S.back); const [w, h] = sizeOf(S.size, S.res === '4K' ? 2160 : 1080); Video.make({ w, h, fps: S.fps, length: length(), alpha: S.back === 'clear', plate, draw, name: 'jellyroll-photo-booth' }); }
const ICONS = { Photos: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>', Strip: '<path d="M8 2h8v20H8zM10 4h4v4h-4zM10 10h4v4h-4zM10 16h4v4h-4z"/>', Style: '<path d="M4 4h16v16H4zM4 15l5-5 5 5 2-2 4 4"/>', Words: '<path d="M4 20l1-4L16 5l3 3L8 19zM13 8l3 3"/>', Motion: '<path d="M4 12h13M12 6l6 6-6 6M4 6h4M4 18h4"/>', Scene: '<path d="M3 9h18M5 9v11M19 9v11M7 9l2-5h6l2 5"/>', Export: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>' };

(async () => { try {
  maker = new PrintMaker($('view')); plate = maker.table; Tools.after = negs; list = await sampleShots();
  Tools.start(PARTS, ICONS); videoDialog(); $('export').onclick = () => moving() ? make() : still('image/png');
  picker('photos', add); picker('swap', swap); picker('backfile', async f => { const [c] = await readPhotos(f.slice(0, 1), 2560); if (c) { backPic = { c, id: ++serial }; S.back = 'picture'; Clock.redraw(); Tools.render(); } }); dropZone(add);
  Clock.start({ length, loops: () => S.loop || S.motion === 'Memory Loop', rest: () => moving() ? length() - ends() - .1 : 0, frame: t => { fitStage(S.size, plate); draw(t); } }); if (!moving()) again();
  Promise.all(['600 40px "Saira Semi Condensed"', ...Object.values(HANDS).map(h => '40px ' + h)].map(f => document.fonts.load(f))).then(() => { fonts = 1; plate.cardKey = ''; Clock.redraw(); }).catch(() => {});
} catch (e) { console.error(e); noGraphics(); } })();
