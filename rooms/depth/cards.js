// Depth Motion, the photo cards: ten ways a photo can be printed, and what is written on the back.
// Each style is drawn flat here, once per photo, and handed to the engine as a picture. Thickness, shine and corners are real geometry and light.
'use strict';

/* pads: border on the left, top, right and bottom, against the picture's shorter side. thick and round are against the card's shorter side */
const CARD_STYLES = {
  'Clean card': { kind: 0, about: 'The photo to the edge, on smooth card with soft corners.', pads: [0, 0, 0, 0], thick: .014, round: .045, gloss: 30, tooth: 0 },
  'White print': { kind: 1, about: 'A lab print with an even white border.', pads: [.055, .055, .055, .055], thick: .009, round: .004, gloss: 48, tooth: 6, edge: '#fbfaf6' },
  'Instant print': { kind: 2, about: 'A sealed instant print with room to write underneath.', pads: [.075, .085, .075, .27], thick: .018, round: .016, gloss: 62, tooth: 0, edge: '#f6f4ed' },
  'Matte paper': { kind: 3, about: 'Heavy cotton paper. No shine, and a tooth you can see up close.', pads: [.09, .09, .09, .09], thick: .016, round: 0, gloss: 4, tooth: 80, edge: '#f3eee2' },
  'Glossy print': { kind: 4, about: 'Wet-looking gloss that catches the studio lights.', pads: [.018, .018, .018, .018], thick: .009, round: .004, gloss: 100, tooth: 0, edge: '#ffffff' },
  'Film frame': { kind: 5, about: 'One frame of 35mm film, holes and all.', film: true, thick: .005, round: .012, gloss: 72, tooth: 0, edge: '#120f0e' },
  'Contact sheet': { kind: 6, about: 'Cut from a contact sheet, with its frame number and pencil ring.', pads: [.07, .13, .07, .14], thick: .009, round: 0, gloss: 42, tooth: 5, edge: '#0c0b0b' },
  Borderless: { kind: 7, about: 'Only the photo. Square corners, thin as paper.', pads: [0, 0, 0, 0], thick: .003, round: 0, gloss: 12, tooth: 0 },
  'Mounted block': { kind: 8, about: 'Mounted on a thick board, the way a gallery hangs it.', pads: [0, 0, 0, 0], thick: .095, round: 0, gloss: 8, tooth: 18 },
  'Clear acrylic': { kind: 9, about: 'Printed on clear acrylic. You can see through to what is behind.', pads: [0, 0, 0, 0], thick: .034, round: .03, gloss: 92, tooth: 0 },
};
const STYLE_NAMES = Object.keys(CARD_STYLES);
const CUTS = { 'As taken': 0, Square: 1, 'Portrait 3:4': 3 / 4, 'Tall 9:16': 9 / 16, 'Landscape 3:2': 3 / 2 };
const BACKS = { 'Same photo': 'The photo is printed on both sides.', Paper: 'Plain photo paper with a faint maker’s mark.', Note: 'Lines for the note you write for each photo.', Numbered: 'A stamped photo number.', Kraft: 'Brown card.' };
const PENS = { Pencil: ['"Reenie Beanie"', 1.25], Pen: ['"Homemade Apple"', .70], Note: ['Caveat', 1.05] };

// The size of a finished card, about one square unit in area, and where the picture sits on it
function cardShape(photo, name, cut) {
  const st = CARD_STYLES[name], a = clamp(CUTS[cut] || photo.c.width / photo.c.height, .5, 2), pw = a >= 1 ? a : 1, ph = a >= 1 ? 1 : 1 / a; let pads = st.pads;
  if (st.film) pads = a >= 1 ? [.05, .19, .05, .19] : [.19, .05, .19, .05]; // the holes run along the film, beside the long edge
  const W = pw + pads[0] + pads[2], H = ph + pads[1] + pads[3], k = 1 / Math.sqrt(W * H); return { w: W * k, h: H * k, W, H, x: pads[0], y: pads[1], pw, ph, across: a >= 1 };
}
const penned = (g, text, x, y, size, pen, max, align = 'center') => { const [font, k] = PENS[pen] || PENS.Pen; g.textAlign = align; g.textBaseline = 'alphabetic'; g.font = `${size * k}px ${font}`; const w = g.measureText(text).width; if (w > max) g.font = `${size * k * max / w}px ${font}`; g.fillText(text, x, y); };

// The front. The layer is square, so everything is drawn stretched to fill it and comes back to its true shape on the card
function paintFront(to, photo, name, o, number) {
  const st = CARD_STYLES[name], s = cardShape(photo, name, o.cut), g = to.getContext('2d'), L = to.width, U = 1000; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, L, L); g.imageSmoothingQuality = 'high'; g.setTransform(L / (s.W * U), 0, 0, L / (s.H * U), 0, 0);
  const W = s.W * U, H = s.H * U, x = s.x * U, y = s.y * U, w = s.pw * U, h = s.ph * U, edge = o.edge || st.edge || '#f4f1ea';
  g.fillStyle = edge; g.fillRect(0, 0, W, H);
  if (name === 'Matte paper' || name === 'White print') { g.globalAlpha = .035; for (let i = 0; i < 260; i++) { g.fillStyle = i % 2 ? '#5a4630' : '#ffffff'; g.fillRect((rand(i) * .5 + .5) * W, (rand(i + 400) * .5 + .5) * H, 1 + 5 * Math.abs(rand(i + 7)), 1.4); } g.globalAlpha = 1; }
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = st.film || name === 'Contact sheet' ? '#1a1614' : edge; g.fillRect(x, y, w, h);
  const c = photo.c, crop = photo.crop, k = (o.fit === 'Whole photo' ? Math.min(w / c.width, h / c.height) : Math.max(w / c.width, h / c.height)) * crop.zoom, dw = c.width * k, dh = c.height * k; if (photo.spin) { g.translate(x + w / 2, y + h / 2); g.rotate(photo.spin * RAD); g.translate(-x - w / 2, -y - h / 2); }
  g.drawImage(c, x + (w - dw) * crop.x / 100, y + (h - dh) * crop.y / 100, dw, dh); g.restore();
  const line = (a, wide) => { g.strokeStyle = a; g.lineWidth = wide; g.strokeRect(x + wide / 2, y + wide / 2, w - wide, h - wide); };
  if (name === 'White print' || name === 'Matte paper') line('#00000014', 3);
  if (name === 'Instant print') { for (const [a, b, x0, y0, x1, y1] of [[x, y, 0, 0, 0, 16], [x, y, 0, 0, 12, 0]]) { const q = g.createLinearGradient(a + x0, b + y0, a + x1, b + y1); q.addColorStop(0, '#0007'); q.addColorStop(1, '#0000'); g.fillStyle = q; g.fillRect(x, y, w, h); } g.strokeStyle = '#0000001c'; g.lineWidth = 3; g.strokeRect(x - 1, y - 1, w + 2, h + 2); }
  if (photo.words && (name === 'Instant print' || name === 'Contact sheet')) { g.fillStyle = name === 'Instant print' ? '#2b2a3a' : '#f2ead8'; g.save(); const y0 = name === 'Instant print' ? y + h + 168 : H - 42; g.translate(W / 2, y0); g.rotate(-.014); penned(g, photo.words, 0, 0, name === 'Instant print' ? 116 : 74, o.pen, W * .84); g.restore(); }
  if (name === 'Contact sheet') { g.fillStyle = '#e9b86a'; g.font = '600 62px "Saira Semi Condensed", "Arial Narrow", sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(String(number), x + 10, 68); g.textAlign = 'right'; g.fillText('JELLYROLL 400', W - x - 10, 68); g.beginPath(); g.moveTo(x + 100, 44); g.lineTo(x + 138, 68); g.lineTo(x + 100, 92); g.fill();
    if (o.ring && number % 3 === 1) { g.strokeStyle = '#e8482a'; g.globalAlpha = .88; g.lineWidth = 15; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 70; i++) { const a = i / 70 * TAU * 1.06 - 1.9, r = 1 + .025 * Math.sin(a * 2 + number) + i * .0006; g.lineTo(W / 2 + Math.cos(a) * w * .47 * r, y + h / 2 + Math.sin(a) * h * .46 * r); } g.stroke(); g.globalAlpha = 1; } }
  if (st.film) { // printing along the edge, then the holes, which are really cut out
    const long = s.across ? W : H, side = 190; g.save(); if (!s.across) { g.translate(W, 0); g.rotate(Math.PI / 2); } g.fillStyle = '#e8a24a'; g.textBaseline = 'middle'; g.font = '600 38px "Saira Semi Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'left'; g.fillText(`${number}`, 70, 24); g.fillText('JELLYROLL 400', long * .36, 24); g.fillText(`${number}A`, long * .80, 24); g.beginPath(); g.moveTo(long * .84 + 34, 12); g.lineTo(long * .84 + 58, 24); g.lineTo(long * .84 + 34, 36); g.fill();
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; const n = Math.max(5, Math.round(long / 190)), across = s.across ? H : W; for (let i = 0; i < n; i++) for (const v of [58, across - side + 34]) { g.beginPath(); g.roundRect((i + .5) / n * long - 41, v, 82, 98, 20); g.fill(); } g.restore(); }
  return to;
}
// The back, seen when a card turns round
function paintBack(to, photo, name, o, number) {
  const s = cardShape(photo, name, o.cut), g = to.getContext('2d'), L = to.width, U = 1000, W = s.W * U, H = s.H * U; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, L, L); g.setTransform(L / W, 0, 0, L / H, 0, 0);
  const dark = name === 'Film frame', kraft = o.back === 'Kraft'; g.fillStyle = dark ? '#241a15' : kraft ? '#c39a6c' : name === 'Mounted block' ? '#d8cdb6' : '#f4f0e6'; g.fillRect(0, 0, W, H);
  if (kraft) for (let i = 0; i < 900; i++) { g.globalAlpha = .10; g.fillStyle = i % 3 ? '#6b4a28' : '#f0d4ab'; g.save(); g.translate((rand(i) * .5 + .5) * W, (rand(i + 1300) * .5 + .5) * H); g.rotate(rand(i + 3) * 3); g.fillRect(0, 0, 8 + 26 * Math.abs(rand(i + 5)), 2.4); g.restore(); } g.globalAlpha = 1;
  if (!dark && !kraft && name !== 'Mounted block') { g.save(); g.globalAlpha = .10; g.fillStyle = '#6a625a'; g.font = '700 46px "Instrument Sans", sans-serif'; g.textAlign = 'center'; g.translate(W / 2, H / 2); g.rotate(-.42); for (let r = -9; r <= 9; r++) for (let c = -3; c <= 3; c++) g.fillText('Jellyroll paper', c * 520 + (r % 2) * 260, r * 200); g.restore(); }
  if (dark) return to; const ink = '#2f3142', m = 110;
  if (o.back === 'Note' && !photo.note) { g.strokeStyle = '#8a7f7038'; g.lineWidth = 4; for (let y = H * .32; y < H * .8; y += 120) { g.beginPath(); g.moveTo(m, y); g.lineTo(W - m, y); g.stroke(); } }
  if (photo.note) { g.fillStyle = ink; const [font, k] = PENS[o.pen] || PENS.Pen; let size = 128, lines; for (;;) { g.font = `${size * k}px ${font}`; lines = ['']; for (const word of photo.note.split(/\s+/)) { const t = (lines.at(-1) + ' ' + word).trim(); if (g.measureText(t).width > W - m * 2 && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = t; } if (lines.length * size * 1.2 < H * .62 || size < 50) break; size *= .9; } lines.forEach((t, i) => penned(g, t, W / 2 + rand(i) * 8, H * .46 + (i - (lines.length - 1) / 2) * size * 1.22 + size * .3, size, o.pen, W - m * 1.4)); }
  if (photo.date) { g.fillStyle = '#6b4c4c'; penned(g, photo.date, W - m, H - 90, 84, o.pen, W * .6, 'right'); }
  if (o.back === 'Numbered') { g.save(); g.translate(m, H - 84); g.fillStyle = '#b5492f'; g.globalAlpha = .82; g.font = '600 118px "Saira Semi Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText('No. ' + String(number).padStart(3, '0'), 0, 0); g.restore(); }
  return to;
}
