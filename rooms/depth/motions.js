// Depth Motion, the movements. Each one says where every card is and where the camera is for one moment, and nothing else.
// p counts rounds: 0 at the start, 1 after one full round. At every whole number the picture is the same as at the start, so loops always join.
// c: { n photos, W(i) and H(i) card sizes, w and h the largest of them, ax and ay how far the video shape reaches past a square, loop }
'use strict';

/* knobs: [label, lowest, highest, start, unit]. % and ° reach the movement as 1 and radians */
const PCT = (label, start = 100, lo = 40, hi = 200) => [label, lo, hi, start, '%'], DEG = (label, start, lo, hi) => [label, lo, hi, start, '°'], NUM = (label, start, lo, hi, step = 1) => [label, lo, hi, start, '', step], PICK = (label, list) => [label, list];
const knobValue = (def, v) => typeof def[1] === 'object' ? v : def[4] === '%' ? v / 100 : def[4] === '°' ? v * RAD : v;

/* ---------- pieces shared by several movements ---------- */
const spread = i => ((i * .61803399) % 1 + 1) % 1, spread2 = i => ((i * .75487767 + .37) % 1 + 1) % 1, spread3 = i => ((i * .56984029 + .71) % 1 + 1) % 1; // evenly scattered numbers from 0 to 1
const repeats = (n, least) => n * Math.max(1, Math.ceil(least / n)); // whole sets of photos, at least this many cards
const appear = (v, edge = .12) => smooth(clamp(v / edge, 0, 1)) * smooth(clamp((1 - v) / edge, 0, 1)); // a card on a path that has two ends
const glide = x => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); }, burst = x => { x = clamp(x, 0, 1); return x >= 1 ? 1 : (1 - 2 ** (-9 * x)) / (1 - 2 ** -9); };
// Out, hold and home again within a round. Without a loop it goes out and stays. late: 0 to 1, this card's place in the queue
function outAndBack(p, c, { late = 0, queue = 0, out = glide, stay = .24 } = {}) {
  const f = mod(p, 1), part = (1 - stay) / 2; if (!c.loop) { if (p >= c.rounds - 1e-6 && p > 0) return 1; return out(clamp((f - late * queue * .5) / (.82 - queue * .5), 0, 1)); }
  const run = part * (1 - queue); return f < .5 ? out((f - late * queue * part) / run) : glide((1 - f - late * queue * part) / run);
}
const set = (o, x, y, z, yaw = 0, pitch = 0, roll = 0) => { o.x = x; o.y = y; o.z = z; o.m = turned(yaw, pitch, roll); return o; };
const balls = (i, N, spin = 0) => { const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996323 + spin; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
const wave = (p, n, seed = 0) => Math.sin(TAU * (n * p + seed)); // n whole swings a round
const FIT = 5.9; // from here a 40° lens shows about 4.3 units across the short side
const FAR = [0, .01, 60, 70]; // no fading with distance

/* ---------- the library ---------- */
const KINDS = ['Classic', 'Stacks', 'Cinematic', 'Playful'];
const MOTIONS = {
  /* --- Classic --- */
  'Circular Carousel': { kind: 0, about: 'A ring of photos turning around you. The one in front steps forward.', steps: true, pace: 1.25, look: 'daylight',
    knobs: { radius: PCT('Ring size'), space: PCT('Spacing', 112, 100, 220), pop: PCT('Front photo steps out', 28, 0, 80), tip: DEG('Ring tilt', 8, -30, 40) },
    count: n => repeats(n, 9), size: (c, k, N) => Math.max(N * c.w * k.space / TAU, 1.5) * k.radius,
    pose(o, i, N, p, k, c) { const R = this.size(c, k, N), a = TAU * (i / N - p), near = ((Math.cos(a) + 1) / 2) ** Math.max(6, N * .8); set(o, Math.sin(a) * (R + near * k.pop), 0, Math.cos(a) * (R + near * k.pop), a); o.s = 1 + near * k.pop * .5; o.y = (c.H(i) * o.s - c.h) / 2; },
    camera(p, k, c, N) { const R = this.size(c, k, N); return { at: [0, 0, R * .35], pitch: k.tip, dist: R * .65 + 3.0, focus: 2.9 }; }, floor: c => -c.h * .5 - .02, reach: (c, k, N) => MOTIONS['Circular Carousel'].size(c, k, N) + 1.6 },
  'Vertical Carousel': { kind: 0, about: 'A tall wheel. Photos roll up over the front and away behind.', steps: true, pace: 1.2, look: 'clay',
    knobs: { radius: PCT('Wheel size'), space: PCT('Spacing', 108, 100, 200), turn: DEG('Seen from the side', 24, -70, 70), pop: PCT('Front photo steps out', 20, 0, 80) },
    count: n => repeats(n, 9), size: (c, k, N) => Math.max(N * c.h * k.space / TAU, 1.5) * k.radius,
    pose(o, i, N, p, k, c) { const R = this.size(c, k, N), a = TAU * (p - i / N), near = ((Math.cos(a) + 1) / 2) ** Math.max(6, N * .8), r = R + near * k.pop; set(o, 0, Math.sin(a) * r, Math.cos(a) * r, 0, -a); o.s = 1 + near * k.pop * .5; },
    camera(p, k, c, N) { const R = this.size(c, k, N); return { at: [0, 0, R * .45], yaw: k.turn, pitch: .05, dist: R * .55 + 3.5, focus: 3.3 }; } },
  'Horizontal Carousel': { kind: 0, about: 'Photos on a spindle, like a desk card file. They lift, stand up and fall forward.', steps: true, pace: 1.1, look: 'daylight',
    knobs: { radius: PCT('Spindle size', 80, 20, 200), space: PCT('Cards on the spindle', 100, 60, 180), turn: DEG('Seen from the side', 30, -70, 70), curl: PCT('Paper bend', 25, 0, 100) },
    count: (n, k) => repeats(n, Math.round(18 * k.space)),
    pose(o, i, N, p, k, c) { const a = mod(i / N - p, 1) * TAU, r = .9 * k.radius + c.h / 2; set(o, 0, Math.sin(a) * r, Math.cos(a) * r, 0, Math.PI / 2 - a); o.bend = -k.curl * .7 * Math.sin(a * 2); o.by = 1; o.bx = 0; },
    camera: (p, k, c) => ({ at: [0, .9 * k.radius + c.h * .42, 0], yaw: k.turn, pitch: .24, dist: 3.9, focus: 3.6 }) },
  '3D Sphere': { kind: 0, about: 'Photos cover a globe that turns slowly.', secs: 10, look: 'midnight',
    knobs: { many: NUM('Photos on the globe', 54, 20, 110), radius: PCT('Globe size'), tip: DEG('Globe tilt', 16, -50, 50), face: PICK('Photos face', ['Outward', 'The camera']) },
    count: (n, k) => Math.max(n, k.many), size: (c, k, N) => Math.sqrt(N * c.w * c.h * 1.22 / (2 * TAU)) * k.radius,
    pose(o, i, N, p, k, c) { const R = this.size(c, k, N), d = through(turned(0, k.tip), balls(i, N, TAU * p)); o.x = d[0] * R; o.y = d[1] * R; o.z = d[2] * R; o.m = k.face === 'Outward' ? compose(turned(0, k.tip), facing(balls(i, N, TAU * p))) : facing(V3.mix(d, [0, 0, 1], .85)); },
    camera(p, k, c, N) { const R = Math.sqrt(N * c.w * c.h * 1.22 / (2 * TAU)); return { at: [0, 0, 0], dist: R * 2.72 + .5, focus: R * 1.8 + .5 }; } },
  'Floating Sphere': { kind: 0, about: 'A loose cloud of photos that breathes and drifts as it turns.', secs: 12, look: 'mist',
    knobs: { many: NUM('Photos in the cloud', 26, 10, 60), radius: PCT('Cloud size'), loose: PCT('Uneven depth', 60, 0, 100), amp: PCT('Drift', 60, 0, 150) },
    count: (n, k) => Math.max(n, k.many),
    pose(o, i, N, p, k) { const R = (1.35 + Math.sqrt(N) * .17) * k.radius * (1 + (spread2(i) - .5) * k.loose), d = through(turned(0, .22 * wave(p, 1)), balls(i, N, TAU * p)), f = 1 + i % 2; set(o, d[0] * R + k.amp * .10 * wave(p, f, spread(i)), d[1] * R + k.amp * .16 * wave(p, 1 + (i + 1) % 2, spread3(i)), d[2] * R, d[0] * .55 + k.amp * .12 * wave(p, 1, spread2(i)), -d[1] * .4, k.amp * .10 * wave(p, 1, spread(i + 9))); o.s = .86 + .34 * spread3(i); },
    camera: (p, k, c, N) => { const R = 1.35 + Math.sqrt(N) * .17; return { at: [0, 0, 0], dist: R * 2.95 + .6, focus: R * 1.9 + .6 }; } },
  Spiral: { both: true, kind: 0, about: 'Photos climb a spiral staircase in the air.', secs: 12, look: 'apricot',
    knobs: { many: NUM('Photos on the spiral', 22, 10, 50), tight: NUM('Turns', 2.2, 1, 5, .1), radius: PCT('Width'), tall: PCT('Height'), flare: PCT('Opens towards the top', 30, -60, 100) },
    count: (n, k) => Math.max(n, k.many),
    pose(o, i, N, p, k, c) { const v = mod(i / N + p, 1), a = TAU * k.tight * v, R = 1.75 * k.radius * (1 + k.flare * (v - .5)); set(o, Math.sin(a) * R, (v - .5) * 5.4 * c.ay * k.tall, Math.cos(a) * R, a, .10); o.a = appear(v, .10); o.s = .60 + .4 * o.a; o.s *= 1.12; },
    camera: () => ({ at: [0, 0, 0], pitch: .20, dist: FIT + .3, focus: FIT - 1.6 }) },
  'Double Helix': { both: true, kind: 0, about: 'Two strands wind around each other, one rising and one sinking.', secs: 12, look: 'midnight',
    knobs: { many: NUM('Photos on each strand', 13, 7, 28), tight: NUM('Twists', 1.5, .5, 4, .1), radius: PCT('Width'), lean: DEG('Lean', 24, -90, 90), tall: PCT('Length', 115) },
    count: (n, k) => Math.max(n + n % 2, k.many * 2),
    pose(o, i, N, p, k, c) { const two = i % 2, M = N / 2, v = mod((i >> 1) / M + (two ? -p : p), 1), a = TAU * (k.tight * v + p) + two * Math.PI, R = 1.15 * k.radius, tip = turned(0, 0, k.lean), q = through(tip, [Math.sin(a) * R, (v - .5) * 6 * Math.max(c.ay, c.ax * .8) * k.tall, Math.cos(a) * R]); [o.x, o.y, o.z] = q; o.m = compose(tip, turned(Math.sin(a) * .9, 0, -k.lean * .75)); o.a = appear(v, .08); o.s = .90; },
    camera: () => ({ at: [0, 0, 0], yaw: .15, pitch: .08, dist: FIT + .5, focus: FIT - .7 }) },
  'Radial Orbit': { kind: 0, about: 'One large photo in the middle, with the rest in orbit around it.', secs: 11, look: 'plum',
    knobs: { radius: PCT('Orbit size'), oval: PCT('Oval', 100, 50, 160), tip: DEG('Orbit tilt', 20, -60, 60), lean: DEG('Orbit lean', -14, -60, 60), hero: PCT('Middle photo size', 165, 60, 240) },
    count: n => 1 + repeats(Math.max(1, n - 1), 8), photo: (i, n) => i === 0 ? 0 : n < 2 ? 0 : 1 + (i - 1) % (n - 1),
    pose(o, i, N, p, k) { if (!i) { set(o, 0, .04 * wave(p, 1), 0, .30 * wave(p, 1), .06 * wave(p, 1, .25)); o.s = k.hero; return; } const a = TAU * ((i - 1) / (N - 1) + p), R = Math.max(2.05, (N - 1) * .24) * k.radius, q = through(turned(0, k.tip, k.lean), [Math.sin(a) * R, 0, Math.cos(a) * R * k.oval]); set(o, q[0], q[1], q[2], Math.sin(a) * .5, 0, k.lean * .25); o.s = .66; },
    camera: (p, k, c, N) => { const R = Math.max(2.05, (N - 1) * .24); return { at: [0, 0, 0], dist: 4.2 + R * .75, pitch: .06, focus: 4.2 + R * .6 }; } },

  /* --- Stacks --- */
  'Floating Stack': { kind: 1, about: 'A stack that breathes open in depth, then settles.', secs: 8, look: 'daylight',
    knobs: { space: PCT('Space between', 100, 30, 220), amp: PCT('How far it closes', 75, 0, 100), rise: PCT('Steps upward', 40, -100, 100), turn: DEG('Seen from the side', 38, -80, 80), drift: PCT('Drift', 40, 0, 150) },
    count: n => clamp(repeats(n, 7), 7, 30),
    pose(o, i, N, p, k) { const open = 1 - k.amp * (1 + Math.cos(TAU * p)) / 2 * .92, d = i - (N - 1) / 2, g = .62 * Math.min(1, 9 / N) * k.space * open; set(o, k.drift * .10 * wave(p, 1, i / N), -d * g * k.rise + k.drift * .10 * wave(p, 1, i / N * 1.5), -d * g, k.drift * .09 * wave(p, 1, spread(i)), 0, k.drift * .05 * wave(p, 1, spread2(i))); },
    camera: (p, k) => ({ at: [0, 0, 0], yaw: k.turn, pitch: .20, dist: FIT - 1.1, focus: FIT - 2.4 }), floor: c => -c.h * .5 - .75 },
  'Infinite Stack': { kind: 1, about: 'The front photo lifts over the top and tucks in behind. It never ends.', steps: true, ease: 'Step', pace: 1.1, look: 'clay',
    knobs: { space: PCT('Space between', 100, 40, 260), rise: PCT('Steps upward', 60, 0, 160), turn: DEG('Seen from the side', 16, -60, 60), toss: PCT('Turn as it lifts', 50, 0, 150), curl: PCT('Paper bend', 40, 0, 100) },
    count: n => repeats(n, 7),
    pose(o, i, N, p, k, c) { const e = mod(i - p * N + 1e-7, N), g = .30 * k.space, deep = Math.min(N - 1, 8); if (e <= N - 1) { const low = (c.H(i) - c.h) / 2; set(o, 0, e * g * .55 * k.rise + low, -e * g); o.a = 1 - smooth(clamp((e - 7) / 1.2, 0, 1)); return; }
      const l = N - e, arc = Math.sin(Math.PI * l), q = smooth(l); set(o, k.toss * .35 * arc, q * deep * g * .55 * k.rise + arc * (c.h * 1.15 + .1) + (c.H(i) - c.h) / 2, .30 * Math.sin(Math.PI * Math.min(1, l * 1.6)) * (1 - q) - q * deep * g - (l > .5 ? .25 * arc : 0), k.toss * .5 * arc, -k.toss * .55 * arc, -k.toss * .4 * arc); o.bend = k.curl * .8 * arc; o.bx = 0; o.by = 1; o.a = N - 1 > 8 ? 1 - smooth(clamp((l - .8) / .2, 0, 1)) : 1 - smooth(clamp((q * deep - 7) / 1.2, 0, 1)); },
    camera: (p, k, c) => ({ at: [0, c.h * .30, -.5], yaw: k.turn, pitch: .14, dist: 4.1, focus: 3.6 }), floor: c => -c.h * .5 - .03 },
  'Falling Photographs': { kind: 1, about: 'Large prints drop like leaves, gliding from side to side.', secs: 11, look: 'mist',
    knobs: { many: NUM('Photos in the air', 11, 5, 30), glide: PCT('Side to side', 100, 0, 200), tumble: PCT('Tumble', 60, 0, 150), deep: PCT('Depth'), curl: PCT('Paper bend', 45, 0, 100) },
    count: (n, k) => Math.max(n, k.many),
    pose(o, i, N, p, k, c) { const v = mod(i / N + p + (spread(i) - .5) * .6 / N, 1), s = TAU * (v * 2 + spread2(i)), lane = (mod(i * 3, 7) / 6 - .5) * 2.6 * c.ax, z = -1.9 * spread3(i) * k.deep + .7, H = (4.4 * c.ay + 2.6) * (1 + (.7 - z) * .17); set(o, lane + Math.sin(s) * .55 * k.glide, (.5 - v) * H + Math.cos(s * 2) * .10 * k.glide, z, k.tumble * (.5 * Math.sin(s + 1) + .2), k.tumble * (-.55 * Math.cos(s) - .1), -Math.cos(s) * .42 * k.tumble); o.bend = k.curl * .6 * Math.cos(s); o.bx = .8; o.by = .6; o.s = 1.38; },
    camera: p => ({ at: [0, 0, 0], yaw: .06 * wave(p, 1), dist: FIT, focus: FIT - .2 }) },
  'Floating Gallery': { kind: 1, about: 'Photos hang in open space, each drifting on its own small path.', secs: 12, look: 'daylight',
    knobs: { many: NUM('Photos in the air', 14, 6, 40), space: PCT('Spread'), deep: PCT('Depth'), amp: PCT('Drift', 100, 0, 200), sway: PCT('Camera sway', 60, 0, 150) },
    count: (n, k) => Math.max(n, k.many),
    pose(o, i, N, p, k, c) { const z = (.9 - 4.2 * spread3(i + 2)) * k.deep, wide = 1 + (.9 - z) * .15; set(o, (spread(i) - .5) * 4.1 * c.ax * k.space * wide + k.amp * .20 * wave(p, 1 + i % 2, spread(i * 5)), (spread2(i) - .5) * 4.1 * c.ay * k.space * wide + k.amp * .22 * wave(p, 1 + (i >> 1) % 2, spread2(i * 3)), z + k.amp * .25 * wave(p, 1, spread3(i * 7)), k.amp * .32 * wave(p, 1, spread(i * 3)), k.amp * .18 * wave(p, 1, spread2(i * 5)), k.amp * .10 * wave(p, 1 + i % 2, spread3(i))); o.s = 1.08 + .34 * spread(i * 11); },
    camera: (p, k) => ({ at: [0, 0, -1], yaw: .26 * k.sway * wave(p, 1), pitch: .12 * k.sway * wave(p, 1, .25), dist: FIT + .8, focus: FIT }) },
  'Expanding Fan': { kind: 1, about: 'A hand of photos spreads open from one corner, then closes.', secs: 7, look: 'apricot', out: true,
    knobs: { wide: DEG('How far it opens', 116, 30, 300), arm: PCT('Fan size'), deep: PCT('Depth', 100, 0, 250), queue: PCT('One after another', 45, 0, 100), tip: DEG('Seen from above', 16, -40, 60) },
    count: n => clamp(repeats(n, 7), 7, 30),
    pose(o, i, N, p, k, c) { const q = outAndBack(p, c, { late: Math.abs(i - (N - 1) / 2) / N * 2, queue: k.queue * .6 }), a = (i - (N - 1) / 2) / (N - 1) * k.wide * q, R = (1.05 + c.h * .5) * k.arm; set(o, Math.sin(a) * R, Math.cos(a) * R - R * .70, i * .035 - Math.abs(a) * .55 * k.deep * q, a * .34 * k.deep, -.06, -a); o.s = 1.05; },
    camera: (p, k) => ({ at: [0, 0, 0], yaw: .10 * wave(p, 1), pitch: k.tip, dist: 4.5, focus: 4.3 }) },
  'Exploded Stack': { kind: 1, about: 'A pile lying flat separates into floating layers, seen from a corner.', secs: 8, look: 'daylight', out: true,
    knobs: { space: PCT('Separation', 100, 20, 200), slip: PCT('Sideways slip', 60, 0, 200), spin: DEG('Twist', 26, -180, 180), queue: PCT('One after another', 60, 0, 100), high: DEG('Seen from above', 31, 8, 75) },
    count: n => clamp(repeats(n, 7), 7, 30),
    pose(o, i, N, p, k, c) { const q = outAndBack(p, c, { late: 1 - i / N, queue: k.queue * .7 }), g = 3.5 * c.ay ** .5 / N * k.space; set(o, rand(i + 3) * .30 * k.slip * q, (i - (N - 1) / 2) * g * q - 1.5 * (1 - q) + i * .022 * (1 - q), rand(i + 8) * .30 * k.slip * q); o.m = compose(turned(rand(i) * .06 + (i / N - .5) * k.spin * q * 2), turned(0, -Math.PI / 2 + .06 * rand(i + 5) * q)); o.s = 1.5; },
    camera: (p, k) => ({ at: [0, -.1, 0], yaw: .72 + .16 * wave(p, 1), pitch: k.high, dist: FIT + .3, focus: FIT - .4 }), floor: c => -1.75 * Math.max(1, c.ay ** .5), reach: () => 3.6 },
  'Photo Rain': { kind: 1, about: 'Dozens of small prints stream down at different depths and speeds.', secs: 9, look: 'midnight',
    knobs: { many: NUM('How many', 64, 20, 130), deep: PCT('Depth'), tumble: PCT('Tumble', 50, 0, 150), slant: DEG('Slant', 8, -35, 35), varied: PCT('Mixed sizes', 60, 0, 100) },
    count: (n, k) => Math.max(n, k.many),
    pose(o, i, N, p, k, c) { const d = spread3(i), z = 1.6 - 8.5 * d * k.deep, fast = d < .3 ? 3 : d < .65 ? 2 : 1, half = (FIT - z) * .364, v = mod(spread2(i) + p * fast, 1), y = (.5 - v) * (half * c.ay * 2 + 2.4), turn = Math.round(rand(i) * 1.4), s = TAU * (v + spread(i)); set(o, (spread(i) - .5) * (half * c.ax * 2 + 1.4) - y * Math.tan(k.slant), y, z, k.tumble * .9 * Math.sin(s), k.tumble * .6 * Math.cos(s), -k.slant * .7 + k.tumble * (TAU * v * turn * .5 + .5 * rand(i))); o.a = appear(v, .03); o.s = .62 * (1 + (spread(i * 7) - .5) * k.varied); },
    camera: () => ({ at: [0, 0, 0], pitch: .04, dist: FIT, focus: FIT + .8 }), fog: () => [0, .3, 11, 17] },
  'Photo Explosion': { kind: 1, about: 'Everything bursts out from one point, some of it straight at you.', secs: 6, look: 'tomato', out: true,
    knobs: { many: NUM('How many', 34, 10, 80), far: PCT('How far'), spin: PCT('Spin', 80, 0, 200), queue: PCT('Ragged timing', 35, 0, 100) },
    count: (n, k) => Math.max(n, k.many),
    pose(o, i, N, p, k, c) { const q = outAndBack(p, c, { late: spread(i), queue: k.queue * .5, out: burst, stay: .12 }), f = mod(p, 1), slow = c.loop ? Math.sin(Math.PI * f) : f, d = balls(i, N, i * .3), r = (.22 + 3.0 * (.55 + .75 * spread2(i)) * k.far) * q + slow * .28 * q; set(o, d[0] * r * c.ax ** .6, d[1] * r * c.ay ** .6, d[2] * r * 1.15, k.spin * (d[0] * .8 * q + (1 - q) * rand(i) * 4), k.spin * (-d[1] * .6 * q + (1 - q) * rand(i + 4) * 3), k.spin * ((1 - q) * rand(i + 9) * 4 + rand(i + 2) * .3)); o.s = .10 + .82 * q; },
    camera: p => ({ at: [0, 0, 0], yaw: .18 * wave(p, 1), dist: FIT + .7, focus: FIT }), fog: () => [.6, 1.5, 30, 40] },

  /* --- Cinematic --- */
  'Camera Flythrough': { kind: 2, about: 'The camera flies down a corridor with photos on both walls.', secs: 12, look: 'gallery', travels: true,
    knobs: { wide: PCT('Corridor width'), space: PCT('Spacing'), turn: DEG('Photos turn to you', 30, 0, 80), look_: PCT('Look around', 60, 0, 200), uneven: PCT('Uneven hanging', 50, 0, 150) },
    count: n => repeats(n + n % 2 * n, 18),
    pose(o, i, N, p, k, c) { const side = i % 2 ? 1 : -1, d = Math.max(1.25, c.w * 1.15) * k.space, D = N / 2 * d, z = -mod((i >> 1) * d + (i % 2) * d * .5 - p * D, D) + 3.3; set(o, side * (1.15 * k.wide + .15 * spread(i) * k.uneven), (c.ay > 1.3 ? ((i >> 1) % 2 ? .62 : -.42) * c.h : 0) + rand(i + 2) * .22 * k.uneven, z, -side * (Math.PI / 2 - k.turn)); o.s = 1.12; },
    camera: (p, k) => ({ at: [0, 0, 0], yaw: .16 * k.look_ * wave(p, 2), pitch: .03 + .03 * k.look_ * wave(p, 1), roll: .03 * k.look_ * wave(p, 2, .2), dist: 3.1, fov: 62, focus: 3.6 }), fog: () => [.35, 1.0, 10, 14.5], floor: c => -c.h * (c.ay > 1.3 ? 1.02 : .5) - .35, reach: () => 6.5, sun: [.25, .9, .5] },
  'Depth Tunnel': { kind: 2, about: 'Photos line a tunnel that rushes past on every side.', secs: 10, look: 'midnight', travels: true,
    knobs: { sides: NUM('Photos in each ring', 6, 4, 10), radius: PCT('Tunnel width'), space: PCT('Space between rings'), turn: DEG('Photos turn to you', 38, 0, 80), spin: PICK('Tunnel turns', ['Once', 'No', 'Twice']) },
    count: (n, k) => Math.max(k.sides * 11, Math.ceil(n / k.sides) * k.sides),
    pose(o, i, N, p, k, c) { const M = k.sides, ring = Math.floor(i / M), rings = N / M, d = 1.45 * k.space, D = rings * d, R = Math.max(1.5, M * c.w / TAU * 1.12) * k.radius, a = TAU * ((i % M) / M + (ring % 2) / M / 2 + p * { No: 0, Once: 1, Twice: 2 }[k.spin]), x = Math.sin(a), y = Math.cos(a), t = Math.PI / 2 - k.turn; o.x = x * R; o.y = y * R; o.z = -mod(ring * d - p * D, D) + 3.3; o.m = facing([-x * Math.sin(t), -y * Math.sin(t), Math.cos(t)]); },
    camera: p => ({ at: [.12 * wave(p, 1), .10 * wave(p, 1, .25), 0], dist: 3.2, fov: 66, focus: 3.8 }), fog: () => [.4, 1.2, 9, 14] },
  'Infinite Zoom': { kind: 2, about: 'Every photo has another in its middle. Fall through them for ever.', steps: true, pace: 1.35, look: 'midnight', travels: true,
    knobs: { ratio: PCT('Size step', 210, 150, 340), twist: DEG('Twist', 9, -60, 60), sway: PCT('Camera sway', 60, 0, 200), lift: PCT('Lift between photos', 100, 20, 300) },
    count: n => repeats(n, 7),
    pose(o, i, N, p, k) { const e = mod(i - p * N + 1e-7, N) , s = k.ratio ** (2.9 - e); set(o, 0, 0, -.9 * k.lift * s * .22 + .15, 0, 0, k.twist * e); o.s = s; o.a = smooth(clamp(e / .55, 0, 1)) * smooth(clamp((6.2 - e) / .9, 0, 1)); },
    camera: (p, k) => ({ at: [0, 0, 0], yaw: .13 * k.sway * wave(p, 1), pitch: .09 * k.sway * wave(p, 1, .25), dist: 4.6, focus: 4.6 }), reach: () => 3 },
  'Parallax Gallery': { kind: 2, about: 'Three layers of photos slide past each other as the camera moves sideways.', secs: 10, look: 'mist',
    knobs: { deep: PCT('Distance between layers'), move: PCT('Camera travel'), space: PCT('Spread'), tilt: PCT('Uneven angles', 40, 0, 150) },
    count: n => Math.max(n, 24),
    pose(o, i, N, p, k, c) { const layer = i % 3, z = [.95, -.9, -3][layer] * k.deep, j = Math.floor(i / 3), M = Math.ceil((N - layer) / 3), half = (FIT - z) * .364, along = (j + .5) / M - .5, wide = c.ax > c.ay, A = half * 2.15 * Math.max(c.ax, c.ay), B = half * 1.15 * Math.min(1, 1), side = (mod(j * [.6180, .3820, .7236][layer] + layer * .29, 1) - .5) * 1.7 * B, u = along * A * k.space, v = side * k.space; set(o, wide ? u : v, wide ? v : u, z, 0, 0, rand(i + 1) * .16 * k.tilt); o.s = [.92, 1.25, 1.6][layer]; },
    camera: (p, k) => ({ at: [.75 * k.move * wave(p, 1), .30 * k.move * wave(p, 1, .25), 0], dist: FIT, focus: FIT + .6 }) },
  'Cinematic Reveal': { kind: 2, about: 'A dark wall. The photos come forward into the light one by one.', secs: 9, look: 'cinema', out: true,
    knobs: { from: PCT('How far they come', 100, 0, 220), queue: PCT('One after another', 85, 0, 100), curve: PCT('Curved wall', 60, 0, 150), push: PCT('Camera moves in', 60, -100, 150) },
    count: n => Math.max(n, 9), grid: (N, c) => Math.max(1, Math.round(Math.sqrt(N * c.ax / c.ay * c.h / c.w))),
    pose(o, i, N, p, k, c) { const cols = this.grid(N, c), rows = Math.ceil(N / cols), y = Math.floor(i / cols), last = y === rows - 1 ? N - cols * (rows - 1) : cols, u = i % cols - (last - 1) / 2, v = (rows - 1) / 2 - y, late = Math.hypot(u, v) / (Math.hypot(cols / 2, rows / 2) || 1), q = outAndBack(p, c, { late: clamp(late * .8 + spread(i) * .2, 0, 1), queue: k.queue * .8, stay: .3 }), a = u * .20 * k.curve; set(o, u * c.w * 1.12, v * c.h * 1.12, -4 * k.from * (1 - q) + Math.abs(a) * u * Math.sign(a) * .5 * c.w, -a, (1 - q) * .5); o.lit = q ** 1.4; o.a = smooth(clamp(q * 5, 0, 1)); },
    camera(p, k, c, N) { const cols = this.grid(N, c), rows = Math.ceil(N / cols), need = Math.min(1.12 * Math.max(cols * c.w * 1.1 / c.ax, rows * c.h * 1.1 / c.ay), Math.max(cols * c.w * 1.1 / c.ax, rows * c.h * 1.1 / c.ay)) / .728; return { at: [0, 0, 0], yaw: .07 * wave(p, 1), dist: Math.max(4, need * (1.10 - .16 * k.push * (c.loop ? (1 - Math.cos(TAU * p)) / 2 : smooth(clamp(p / c.rounds, 0, 1))))), focus: 0 }; }, reach: (c, k, N) => Math.max(3, Math.sqrt(N) * .8 + 1) },
  'Orbit Camera': { kind: 2, about: 'Photos stand still on the floor while the camera walks all the way around them.', secs: 13, look: 'daylight',
    knobs: { many: NUM('Photos standing', 13, 5, 30), space: PCT('Spacing'), high: DEG('Camera height', 17, 2, 60), dolly: PCT('Nearer and further', 30, 0, 100), varied: PCT('Mixed heights', 60, 0, 100) },
    count: (n, k) => Math.max(n, k.many),
    pose(o, i, N, p, k, c) { const r = .80 * Math.sqrt(i + .35) * k.space, a = i * 2.39996, s = .85 + k.varied * .55 * (spread(i * 3) - .35); set(o, Math.sin(a) * r, (c.H(i) * s - c.h) * .5, Math.cos(a) * r, a + rand(i) * .5); o.s = s; },
    camera: (p, k, c, N) => { const R = .8 * Math.sqrt(N) * k.space; return { at: [0, .05, 0], yaw: TAU * p, pitch: k.high, dist: (R * 1.45 + 1.9) * (1 - .22 * k.dolly * wave(p, 2)), focus: R * .8 + 1.8 }; }, floor: c => -c.h * .5 - .005, reach: (c, k, N) => .8 * Math.sqrt(N) * k.space + 1.4 },
  'Dolly In, Dolly Out': { kind: 2, about: 'From a wall of photos, the camera glides in to one and back out.', secs: 9, look: 'gallery',
    knobs: { near: PCT('How close', 100, 40, 200), curve: PCT('Curved wall', 80, 0, 200), slide: PCT('Comes in from the side', 60, -200, 200), squeeze: PCT('Lens stretch', 40, 0, 100) },
    count: n => Math.max(n + (n + 1) % 2, 15), grid: (N, c) => Math.max(1, 2 * Math.round((Math.sqrt(N * c.ax / c.ay) - 1) / 2) + 1), photo: (i, n) => i % n,
    pose(o, i, N, p, k, c) { const cols = this.grid(N, c), j = i, ringed = this.order(N, cols), [u, v] = ringed[j], a = u * .22 * k.curve; set(o, Math.sin(a) * 3.8 * (k.curve > .02 ? 1 / (.22 * k.curve * 3.8) * c.w * 1.14 : 0) + (k.curve > .02 ? 0 : u * c.w * 1.14), v * c.h * 1.12 + (u % 2 ? .16 : 0), (1 - Math.cos(a)) * 2.6, -a); },
    order(N, cols) { const key = N + '.' + cols; if (this.key === key) return this.kept; const rows = Math.ceil(N / cols) | 1, all = []; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) all.push([x - (cols - 1) / 2, (rows - 1) / 2 - y]); all.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); this.key = key; return this.kept = all; },
    camera(p, k, c, N) { const q = c.loop ? (1 - Math.cos(TAU * p)) / 2 : smooth(clamp(p / c.rounds, 0, 1)), cols = this.grid(N, c), rows = N / cols, wide = Math.max(cols * c.w * 1.0 / c.ax, rows * c.h * 1.05 / c.ay) / .728, far = Math.max(wide, 5), near = 2.5 / k.near, fov = mix(40, 40 + 24 * k.squeeze, q); return { at: V3.by([k.slide * .9, .1, 0], 1 - q), yaw: .34 * k.slide * (1 - q), pitch: .04 * (1 - q), dist: Math.exp(mix(Math.log(far), Math.log(near), q)) * Math.tan(.349) / Math.tan(fov * RAD / 2), fov, focus: 0 }; }, reach: (c, k, N) => Math.sqrt(N) * .8 + 1.5 },
  'Sideways Flythrough': { kind: 2, about: 'The camera tracks sideways through a crowd of floating photos.', secs: 11, look: 'apricot', travels: true,
    knobs: { many: NUM('Photos in the crowd', 30, 12, 70), deep: PCT('Depth'), turn: DEG('Photos turn', 24, -70, 70), tall: PCT('Spread up and down'), look_: PCT('Look ahead', 50, -100, 150) },
    count: (n, k) => Math.max(n, k.many),
    pose(o, i, N, p, k, c) { const z = 1.5 - 5.8 * spread2(i) * k.deep, X = 8.5 * c.ax + 5, half = (FIT - z) * .364 * c.ay; set(o, mod(i / N * X + (spread(i) - .5) * .4 - p * X, X) - X / 2, (spread3(i) - .5) * 2 * half * .95 * k.tall, z, -k.turn + rand(i) * .2, 0, rand(i + 3) * .07); o.a = appear((o.x + X / 2) / X, .04); o.s = 1.25; },
    camera: (p, k) => ({ at: [0, 0, -.6], yaw: -.35 * k.look_, pitch: .03, dist: FIT + .3, focus: FIT + .4 }), fog: () => [.5, 1.4, 14, 20] },

  /* --- Playful --- */
  'Spiral Tunnel': { kind: 3, about: 'One long spiral of photos screws past you into the distance.', secs: 12, look: 'plum', travels: true,
    knobs: { step: DEG('Angle between photos', 42, 15, 120), radius: PCT('Spiral width'), space: PCT('Spacing'), turn: DEG('Photos turn to you', 58, 0, 90), spin: PICK('Extra spin', ['No', 'With it', 'Against it']) },
    count: n => Math.max(n, 38),
    pose(o, i, N, p, k) { const e = mod(i - p * N, N), a = i * TAU / N * Math.round(k.step * N / TAU) + TAU * p * { No: 0, 'With it': 1, 'Against it': -1 }[k.spin], R = 1.32 * k.radius, x = Math.sin(a), y = Math.cos(a), t = Math.PI / 2 - k.turn; o.x = x * R; o.y = y * R; o.z = 3.4 - e * .40 * k.space; o.m = facing([-x * Math.sin(t), -y * Math.sin(t), Math.cos(t)]); o.s = .84; o.a = smooth(clamp((N - 1 - e) / 3, 0, 1)); },
    camera: p => ({ at: [.1 * wave(p, 1), .1 * wave(p, 1, .25), 0], roll: 0, dist: 3.3, fov: 60, focus: 3.6 }), fog: () => [.45, 1.3, 9, 15] },
  'Orbit Rings': { both: true, kind: 3, about: 'Three rings at three angles, turning at their own speeds.', secs: 14, look: 'midnight',
    knobs: { radius: PCT('Ring size'), gap: PCT('Space between rings'), tilt: DEG('Ring angles', 34, 0, 80), many: NUM('Photos in the outer ring', 15, 8, 26) },
    count: (n, k) => { const m = k.many; return Math.max(n, Math.round(m * .45) + Math.round(m * .72) + m); },
    pose(o, i, N, p, k) { const m = [.45 / 2.17, .72 / 2.17].map(f => Math.round(N * f)), r = i < m[0] ? 0 : i < m[0] + m[1] ? 1 : 2, j = i - [0, m[0], m[0] + m[1]][r], M = [m[0], m[1], N - m[0] - m[1]][r], a = TAU * (j / M + p * [2, -1, 1][r]), R = (1.25 + r * .92 * k.gap) * k.radius, tip = turned(0, k.tilt * [.9, -.75, .35][r], k.tilt * [.4, .7, -.8][r]), q = through(tip, [Math.sin(a) * R, 0, Math.cos(a) * R]); [o.x, o.y, o.z] = q; o.m = compose(tip, turned(a)); o.s = [.70, .80, .92][r]; },
    camera: (p, k) => ({ at: [0, 0, 0], pitch: .12, yaw: .12 * wave(p, 1), dist: FIT + 1.7 + (k.gap - 1), focus: FIT - .4 }) },
  'Wave Motion': { kind: 3, about: 'A ribbon of photos rides a rolling wave.', secs: 10, look: 'mist',
    knobs: { amp: PCT('Wave height', 100, 0, 220), freq: NUM('Waves in view', 1.4, .5, 4, .1), way: PICK('Waves go', ['Both', 'Up and down', 'In and out']), rows: NUM('Ribbons', 3, 1, 5), space: PCT('Spacing', 106, 90, 200) },
    count: (n, k, c) => Math.max(n, Math.ceil((4.4 * c.ax + 5) / (c.w * k.space)) * k.rows),
    pose(o, i, N, p, k, c) { const r = i % k.rows, M = Math.ceil(N / k.rows), X = M * c.w * k.space, x = mod((Math.floor(i / k.rows) + r * .5) / M * X + (r % 2 ? -p : p) * X, X) - X / 2, w = TAU * k.freq / (4.4 * c.ax), t = x * w - TAU * p * 2 + r * .9, up = k.way !== 'In and out' ? .34 * k.amp : 0, deep = k.way !== 'Up and down' ? 1.05 * k.amp : .30 * k.amp, d = k.way === 'Both' ? t + 1.57 : t; set(o, x, (r - (k.rows - 1) / 2) * -c.h * 1.06 + Math.sin(t) * up, Math.sin(d) * deep - .3, clamp(-Math.atan(Math.cos(d) * deep * w) * .8, -1, 1), 0, Math.atan(Math.cos(t) * up * w) * .7); o.a = appear((x + X / 2) / X, .05); },
    camera: (p, k) => ({ at: [0, 0, 0], yaw: .20, pitch: .10, dist: FIT - .2 + (k.rows > 3 ? (k.rows - 3) * .9 : 0), focus: FIT - .4 }) },
  Pendulum: { kind: 3, about: 'Photos swing on threads, each a moment behind the one in front.', secs: 10, look: 'clay',
    knobs: { swing: DEG('How far they swing', 36, 5, 80), freq: NUM('Swings a round', 3, 1, 8), late: PCT('One after another', 100, 0, 300), space: PCT('Spacing in depth'), thread: PCT('Thread length', 100, 50, 160), turn: DEG('Seen from the side', 22, -60, 60) },
    count: n => clamp(repeats(n, 7), 7, 30),
    pose(o, i, N, p, k, c) { const d = i - (N - 1) / 2, g = .72 * Math.min(1, 9 / N) * k.space, a = k.swing * Math.sin(TAU * (k.freq * p - i / N * k.late)), L = 2.1 * k.thread * c.ay ** .5, z = -d * g, top = L * .72 + c.h * .2, hold = [0, top, z], r = L + c.H(i) * o.s / 2; set(o, Math.sin(a) * r, top - Math.cos(a) * r, z, 0, 0, a); o.rods = [[hold, [Math.sin(a) * (L + .03), top - Math.cos(a) * (L + .03), z]]]; },
    rods: (N, k, c) => { const g = .72 * Math.min(1, 9 / N) * k.space, L = 2.1 * k.thread * c.ay ** .5, y = L * .72 + c.h * .2, z = (N - 1) / 2 * g + .2; return [[[0, y, -z], [0, y, z], .035]]; },
    camera: (p, k) => ({ at: [0, -.35, 0], yaw: k.turn, pitch: .10, dist: FIT + .5, focus: FIT - 1.4 }), floor: (c, k) => { const L = 2.1 * k.thread * c.ay ** .5; return L * .72 + c.h * .2 - L - c.h * 1.05 - .15; } },
  'Rotating Cube': { kind: 3, about: 'Photos cover the six sides of a cube that rolls and turns.', secs: 11, look: 'daylight',
    knobs: { grid: PICK('Photos on each side', ['Fit them all', 'One', 'Four', 'Nine']), gap: PCT('Space at the edges', 6, 0, 80), roll: PCT('Tumble', 80, 0, 130), breathe: PCT('Opens and closes', 25, 0, 120) },
    count: (n, k) => 6 * ({ One: 1, Four: 2, Nine: 3 }[k.grid] || (n <= 6 ? 1 : n <= 24 ? 2 : 3)) ** 2,
    pose(o, i, N, p, k, c) { const g = Math.sqrt(N / 6), f = i % 6, j = Math.floor(i / 6), big = Math.max(c.w, c.h), s = 1.9 / (g * big), cell = 1.9 / g, open = 1 + k.gap + k.breathe * .5 * (1 - Math.cos(TAU * p * 2)) / 2, side = f < 4 ? turned(f * Math.PI / 2) : turned(0, f === 4 ? -Math.PI / 2 : Math.PI / 2), whole = compose(turned(0, .42 + k.roll * .95 * wave(p, 1)), turned(TAU * p + .6)), q = through(whole, through(side, [((j % g) - (g - 1) / 2) * cell * (1 + k.gap * .5), (Math.floor(j / g) - (g - 1) / 2) * cell * (1 + k.gap * .5), .95 * open])); [o.x, o.y, o.z] = q; o.m = compose(whole, side); o.s = s * .985; },
    camera: () => ({ at: [0, 0, 0], dist: FIT - .5, focus: FIT - 1.8 }), floor: () => -2.05 },
  'Photo Matrix': { kind: 3, about: 'A block of photos in rows and layers, with a ripple running through it.', secs: 9, look: 'gallery',
    knobs: { cols: NUM('Across', 5, 2, 8), rows: NUM('Down', 5, 2, 8), deep: NUM('Layers', 3, 1, 5), space: PCT('Spacing', 122, 100, 220), amp: PCT('Ripple', 100, 0, 250), freq: NUM('Ripples', 1, 1, 4) },
    count: (n, k) => k.cols * k.rows * k.deep, photo: (i, n) => (i + (n % 5 ? 0 : Math.floor(i / 5))) % n,
    pose(o, i, N, p, k, c) { const x = i % k.cols - (k.cols - 1) / 2, y = Math.floor(i / k.cols) % k.rows - (k.rows - 1) / 2, z = Math.floor(i / k.cols / k.rows), t = TAU * (k.freq * p * 1 - (Math.hypot(x, y) + z * .8) / 5); set(o, x * c.w * k.space, y * c.h * k.space, -z * 1.5 * k.space + k.amp * .42 * Math.sin(t), k.amp * .42 * Math.cos(t), k.amp * .16 * Math.sin(t + 1)); o.s = 1; },
    camera: (p, k, c) => { const need = Math.max(k.cols * c.w / c.ax, k.rows * c.h / c.ay) * k.space / .728; return { at: [0, 0, -.8], yaw: .55 + .16 * wave(p, 1), pitch: .22 + .06 * wave(p, 1, .25), dist: Math.max(4.6, need * .82 + 1), focus: Math.max(4, need * .82) }; }, fog: () => [.4, 1.1, 18, 26], reach: () => 5 },
  Accordion: { kind: 3, about: 'A folding strip of photos opens and closes, hinge by hinge.', secs: 8, look: 'apricot', out: true,
    knobs: { open: DEG('Fold when open', 24, 0, 70), shut: DEG('Fold when closed', 82, 40, 88), queue: PCT('One after another', 70, 0, 100), turn: DEG('Seen from the side', 20, -60, 60), high: DEG('Seen from above', 14, -20, 50) },
    count: n => repeats(n, 6),
    before(N, p, k, c) { const at = [], a = []; let x = 0, z = 0; for (let i = 0; i < N; i++) { const q = outAndBack(p, c, { late: i / Math.max(1, N - 1), queue: k.queue * .7 }), t = mix(k.shut, k.open, q) * (i % 2 ? -1 : 1), w = c.W(i) * 1.012, dx = Math.cos(t) * w, dz = -Math.sin(t) * w; at.push([x + dx / 2, z + dz / 2]); a.push(t); x += dx; z += dz; } const mid = at.reduce((s, v) => s + v[1], 0) / N; this.now = { at, a, x, mid }; },
    pose(o, i, N, p, k, c) { const t = this.now; set(o, t.at[i][0] - t.x / 2, (c.H(i) - c.h) / 2, t.at[i][1] - t.mid, t.a[i]); o.hinged = true; },
    camera(p, k, c, N) { let full = 0; for (let i = 0; i < N; i++) full += c.W(i) * Math.cos(k.open); const room = 3.7 * c.ax, seen = Math.min(full, room), long = Math.max(0, full - seen) / 2, x = long * (c.loop ? -Math.cos(TAU * p) : mix(-1, 1, clamp(p / c.rounds, 0, 1))) * clamp(this.now ? this.now.x / full : 1, 0, 1); return { at: [x, 0, 0], yaw: k.turn, pitch: k.high, dist: Math.max(3.5, seen / c.ax / .728 * .72 + .5), focus: Math.max(3.2, seen / c.ax / .728 * .7) }; }, floor: c => -c.h * .5 - .004, reach: () => 5 },
  'Magazine Flip': { kind: 3, about: 'Your photos become a magazine in mid-air, its pages turning by themselves.', steps: true, ease: 'Step', pace: 1.7, look: 'daylight', pages: true,
    knobs: { curl: PCT('Page curl', 80, 0, 150), space: PCT('Space between pages', 60, 10, 300), turn: DEG('Seen from the side', 14, -60, 60), high: DEG('Seen from above', 24, -20, 65), drift: PCT('Float', 50, 0, 150) },
    count: n => { const need = n % 2 ? n : n / 2; return repeats(need, 9); }, photo: (i, n) => i * 2 % n, back: (i, n) => (i * 2 + 1) % n,
    pose(o, i, N, p, k, c) { const K = N >> 1, e = mod(i - p * N + K + 1e-7, N) - K, g = .035 * k.space, flip = clamp(-e, 0, 1), deep = e >= 0 ? e : e < -1 ? -e - 1 : 0, l = glide(flip) * .4 + smooth(flip) * .6, a = l * Math.PI, W = c.w * 1.18; o.x = Math.cos(a) * W / 2; o.y = 0; o.z = -deep * g + Math.sin(a) * W / 2; o.m = turned(-a); o.bend = -k.curl * .95 * Math.sin(Math.min(1, flip * 1.05) * Math.PI) + .10 * k.curl * (1 - 2 * l); o.bx = 1; o.by = 0; o.s = 1.18; o.a = 1 - smooth(clamp((deep - (K - 2.2)) / 1, 0, 1)); o.y = k.drift * .05 * wave(p, 2); o.page = true; },
    camera: (p, k) => ({ at: [0, 0, 0], yaw: k.turn + .06 * k.drift * wave(p, 1), pitch: k.high + .04 * k.drift * wave(p, 1, .25), dist: 4.0, focus: 3.9 }), floor: c => -c.h * .59 - .5 },
};
const MOTION_NAMES = Object.keys(MOTIONS);
for (const m of Object.values(MOTIONS)) m.start = Object.fromEntries(Object.entries(m.knobs).map(([k, d]) => [k, typeof d[1] === 'object' ? d[1][0] : d[3]]));

/* ---------- how the round is spent: speed, easing and direction ---------- */
const EASES = { Steady: 'One even pace.', Breathe: 'Slows and quickens within each round.', Step: 'Rests on each photo, then moves on.', Snap: 'Quick moves that settle into place.' };
const easesFor = m => m.steps ? ['Steady', 'Breathe', 'Step', 'Snap'] : m.out ? ['Steady', 'Snap'] : ['Steady', 'Breathe'];
const settle = f => { const x = clamp(f / .62, 0, 1); return x < .55 ? smooth(x / .55) * 1.06 : 1 + .06 * Math.cos((x - .55) / .45 * Math.PI * 1.5) * (1 - (x - .55) / .45); };
function roundsAt(u, o, steps) { // u: how far through the video, 0 to 1. o: { rounds, ease, way, gain, brake }
  if (o.way === 'Backward') u = 1 - u; else if (o.way === 'There and back') u = (1 - Math.cos(TAU * u)) / 2;
  const a = o.gain * .5, b = o.brake * .5, top = 1 / (1 - (a + b) / 2); u = clamp(u, 0, 1); // speeds up over a, slows down over b
  if (a + b > .001) u = top * (u < a ? u * u / (2 * a) : u < 1 - b ? u - a / 2 : 1 - a / 2 - b + (1 - b < 1 ? b / 2 - (1 - u) ** 2 / (2 * b) : 0));
  const x = u * o.rounds; if (o.ease === 'Steady') return x;
  if (o.ease === 'Breathe') { const k = Math.floor(x + 1e-9), f = x - k; return k + f - Math.sin(TAU * f) / TAU * .82; }
  if (!steps) return x; const y = x * steps, k = Math.floor(y + 1e-7), f = clamp(y - k, 0, 1); return (k + (o.ease === 'Step' ? glide((f - .34) / .66) : settle(f))) / steps;
}

/* ---------- arriving and leaving ---------- */
const JOINS = { None: 'No start or end.', Fade: 'The whole picture fades.', Zoom: 'Grows from far away.', 'From the centre': 'Photos spread out from one point.', Explode: 'Photos fly in from all around.', Stack: 'Photos deal out of one pile.', Rotate: 'Each photo turns into place.', Depth: 'Photos rise out of the distance.', 'Through the camera': 'Photos pass right by you.', 'One by one': 'Photos appear in order.' };
function join(o, kind, q, i, N, see) { // q: 0 away, 1 in place. see: the camera's right, up, back and target
  if (kind === 'None' || kind === 'Fade' || q >= 1) return; const late = i / Math.max(1, N), each = clamp(q * 1.6 - late * .6, 0, 1), e = glide(each), out = 1 - e, go = (v, k) => { o.x += v[0] * k; o.y += v[1] * k; o.z += v[2] * k; }, pull = k => { const c = see.at; o.x = mix(c[0], o.x, k); o.y = mix(c[1], o.y, k); o.z = mix(c[2], o.z, k); };
  if (kind === 'Zoom') { const k = glide(q); pull(k); o.s *= Math.max(.001, k); o.a *= clamp(q * 4, 0, 1); }
  else if (kind === 'From the centre') { pull(e); o.s *= .15 + .85 * e; o.a *= clamp(each * 5, 0, 1); }
  else if (kind === 'Explode') { const d = balls(i % 40, 40); go(V3.add(V3.by(see.r, d[0]), V3.add(V3.by(see.u, d[1]), V3.by(see.n, d[2] * .6))), 7 * (1 - burst(each))); o.m = compose(o.m, turned(out * 3 * rand(i), out * 2 * rand(i + 5))); o.a *= clamp(each * 5, 0, 1); }
  else if (kind === 'Stack') { pull(e); o.x += see.n[0] * out * (N - i) * .02; o.y += see.n[1] * out * (N - i) * .02; o.z += see.n[2] * out * (N - i) * .02; const f = [see.r, see.u, see.n]; o.m = o.m.map((v, a) => V3.unit(V3.mix(f[a], v, e))); const r = V3.unit(o.m[0]), n = V3.unit(V3.cross(r, o.m[1])); o.m = [r, V3.cross(n, r), n]; o.a *= clamp(q * 6, 0, 1); }
  else if (kind === 'Rotate') { o.m = compose(o.m, turned(out * Math.PI)); o.s *= .7 + .3 * e; o.a *= clamp(each * 3, 0, 1); }
  else if (kind === 'Depth') { go(see.n, -9 * out); o.a *= smooth(each); o.lit *= e; }
  else if (kind === 'Through the camera') { go(see.n, (see.dist + 1) * out); go(see.r, (i % 2 ? 1 : -1) * out * 1.4); o.a *= clamp(each * 4, 0, 1); }
  else if (kind === 'One by one') { const x = clamp(q * (N + 3) / 3 - i / 3, 0, 1); o.s *= .8 + .2 * glide(x); o.a *= smooth(x); }
}
