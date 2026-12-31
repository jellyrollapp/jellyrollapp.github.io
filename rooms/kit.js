// Shared by the Darkroom and Film Roll pages: controls, uploads, preview clock and video export.
// Uses media.js (Mp4, canvasOf, paintScene) and motion.js (clamp, mix, smooth, mod, rand). Nothing here touches Pile, Fan or Clip.
'use strict';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const svg = (inside, box = '0 0 24 24') => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="${box}" aria-hidden="true">${inside}</svg>`; return t.content.firstChild; }; // only ever given drawings written in these files
const clone = x => JSON.parse(JSON.stringify(x));
// Slow wobble that ends exactly where it began, so a loop has no jump. f in turns a second, L the length
const wob = (t, L, f, seed = 0) => Math.sin(2 * Math.PI * (Math.max(1, Math.round(f * L)) * t / L + rand(seed)));
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const calm = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 759px)');
let toastTimer;
function toast(text) { $('toast').textContent = text; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 5000); }

/* ---------- the page around each mode ---------- */
// The same parts, ids and styles as the main editor, so both pages look and behave like it
function shell({ here, strip, about, drop }) {
  const rooms = [['Darkroom', 'darkroom'], ['Film Roll', 'film-roll'], ['Photo Booth', 'photo-booth'], ['Vintage Portraits', 'vintage-portraits'], ['Depth Motion', 'depth-motion'], ['Spatial Studio', 'spatial-studio']].map(([n, at]) => n === here ? `<a href="./" aria-current="page">${n}</a>` : `<a href="../${at}/">${n}</a>`).join('');
  const t = document.createElement('template');
  t.innerHTML = `<div id="app">
<header><a id="brand" href="../" aria-label="Jellyroll, back to the front page" translate="no"><img class="full-name" src="../brand/wordmark.svg" alt=""><img class="short-name" src="../brand/mark.svg" alt=""></a>
  <nav id="modes" aria-label="Format"><a href="../" data-mode="deck">Pile</a><a href="../" data-mode="wheel">Fan</a><a href="../" data-mode="clip">Clip</a>${rooms}</nav>
  <a href="https://www.instagram.com/jellyfees/" target="_blank" rel="noopener" translate="no">@jellyfees</a></header>
${strip ? '<aside id="strip" aria-label="Your frames"><div class="sprockets" aria-hidden="true"></div><div id="negs"></div><div class="sprockets" aria-hidden="true"></div></aside>' : ''}
<main><h1 class="hide">${here}</h1><div id="stage"><canvas id="view" role="img" aria-label="${about}"></canvas></div></main>
<div id="deckbar"><label id="line"><span class="hide">Position in the animation</span><input id="scrub" type="range" min="0" max="1000" step="1" value="0"><output id="time"></output></label>
  <div id="transport" role="group" aria-label="Playback"><button id="play" aria-pressed="false">Play</button><button id="replay">Replay</button><button id="export" class="main">Make video</button></div></div>
<nav id="tabs" role="tablist" aria-label="Tools"></nav><section id="panel" role="tabpanel"></section></div>
<input id="photos" type="file" accept="image/*,.heic,.heif" ${strip ? 'multiple' : ''} hidden><input id="swap" type="file" accept="image/*,.heic,.heif" hidden><input id="backfile" type="file" accept="image/*" hidden>
<div id="drop" aria-hidden="true"><p>Drop here</p><span>${drop}</span></div><p id="toast" role="status" aria-live="polite"></p>
<dialog id="out" aria-labelledby="outTitle"><h2 id="outTitle"></h2>
  <div id="working"><canvas id="proof" width="270" height="480" aria-hidden="true"></canvas><p id="stageNote"></p><progress max="1" value="0" aria-label="Video progress"></progress><button id="cancel">Cancel</button></div>
  <div id="ready" hidden><video playsinline controls loop></video><p id="info"></p><p id="saveNote" role="status"></p><a id="save" class="main button">Save video</a><button id="share" hidden>Share</button><button id="saveAs" hidden>Choose where to save</button><button id="close" class="text">Back to editing</button></div></dialog>`;
  document.body.prepend(t.content);
  // Pile, Fan and Clip open in the main editor on that format. It reads the format from its own saved settings.
  for (const a of $('modes').querySelectorAll('[data-mode]')) a.onclick = () => { try { const o = JSON.parse(localStorage.getItem('jellyroll2')) || {}; o.mode = a.dataset.mode; localStorage.setItem('jellyroll2', JSON.stringify(o)); sessionStorage.setItem('jellyroll-open', '1'); } catch {} };
  $('modes').querySelector('[aria-current]').scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  $('view').addEventListener('click', () => Clock.play(!Clock.playing));
}
function noGraphics() { document.querySelector('main').replaceChildren(el('p', { className: 'fail', textContent: 'This needs WebGL 2, which this browser or device doesn’t have. Try a current Chrome, Edge, Firefox or Safari.' })); for (const b of $('transport').children) b.disabled = true; }

/* ---------- settings, kept per page ---------- */
function settings(key, defaults) {
  const s = clone(defaults);
  try { const old = JSON.parse(localStorage.getItem(key)) || {}; for (const k in defaults) if (typeof old[k] === typeof defaults[k] && old[k] !== null) s[k] = old[k]; } catch {}
  let timer; const save = () => { clearTimeout(timer); timer = setTimeout(() => { try { localStorage.setItem(key, JSON.stringify(s)); } catch {} }, 300); };
  return [s, save];
}

/* ---------- WebGL ---------- */
const KIT_NOISE = `
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return vnoise(p)*.5 + vnoise(p*2.03+7.1)*.27 + vnoise(p*4.1+3.7)*.15 + vnoise(p*8.3+1.9)*.08; }
float box(vec2 p, vec2 b, float r){ vec2 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }`;
// One full-screen drawing on its own canvas. Colours leave the shader premultiplied, so transparency survives
class Plate {
  constructor(canvas, fragment) {
    const gl = this.gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
    if (!gl) throw new Error('no WebGL2');
    this.canvas = canvas; this.u = {}; this.units = 0;
    const p = this.p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 0., 1.); }'], [gl.FRAGMENT_SHADER, fragment]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p); gl.bindVertexArray(gl.createVertexArray());
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p, i), n = a.name.replace('[0]', ''); this.u[n] = { at: gl.getUniformLocation(p, a.name), type: a.type, size: a.size }; }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; toast('Your device ran out of graphics memory. Reload the page, and try fewer or smaller photos.'); });
  }
  set(name, v) {
    const gl = this.gl, u = this.u[name]; if (!u) return;
    const a = typeof v === 'number' || typeof v === 'boolean' ? [+v] : v;
    if (u.type === gl.FLOAT) gl.uniform1fv(u.at, a); else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.at, a); else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.at, a); else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.at, a); else gl.uniform1iv(u.at, a);
  }
  // A flat picture, uploaded again each time it is called
  picture(name, source, mip = false) {
    const gl = this.gl, t = this[name] ||= { tex: gl.createTexture(), unit: this.units++ };
    gl.activeTexture(gl.TEXTURE0 + t.unit); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); this.wrap(gl.TEXTURE_2D, mip); if (mip) gl.generateMipmap(gl.TEXTURE_2D); this.set(name, t.unit);
  }
  // A stack of same-sized pictures
  stack(name, w, h, n) {
    const gl = this.gl, t = this[name] ||= { unit: this.units++ };
    gl.activeTexture(gl.TEXTURE0 + t.unit); if (t.tex) gl.deleteTexture(t.tex);
    t.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t.tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h, n); this.wrap(gl.TEXTURE_2D_ARRAY, true); this.set(name, t.unit);
    if (gl.getError() === gl.OUT_OF_MEMORY) throw new Error('memory');
  }
  layer(name, i, source) { const gl = this.gl, t = this[name]; gl.activeTexture(gl.TEXTURE0 + t.unit); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, source.width, source.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, source); }
  mips(name) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + this[name].unit); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
  wrap(kind, mip) { const gl = this.gl; gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(kind, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(kind, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
  size(w, h) { if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; } }
  draw(values) { const gl = this.gl; gl.viewport(0, 0, this.canvas.width, this.canvas.height); for (const k in values) this.set(k, values[k]); gl.drawArrays(gl.TRIANGLES, 0, 3); }
}

/* ---------- pictures in ---------- */
async function readPhoto(file, max) {
  if (file.size > 80e6) throw new Error('big');
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url; await img.decode(); if (!img.naturalWidth) throw new Error('empty');
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = canvasOf(Math.max(1, Math.round(img.naturalWidth * k)), Math.max(1, Math.round(img.naturalHeight * k)));
    const g = c.getContext('2d'); if (!g) throw new Error('memory'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); return c;
  } finally { URL.revokeObjectURL(url); img.src = ''; }
}
// The sample photographs. If one can't load, a drawn picture stands in
async function samplePhoto(name, scene, seed) {
  try { const img = new Image(); img.src = (window.SAMPLES || {})[name] || `../rooms/samples/${name}.jpg`; await img.decode(); const c = canvasOf(img.naturalWidth, img.naturalHeight), g = c.getContext('2d'); g.drawImage(img, 0, 0); g.getImageData(0, 0, 1, 1); return c; } catch { return paintScene(scene, seed, .5); }
}
async function readPhotos(files, max) {
  const good = [], bad = [];
  for (const f of files) try { good.push(await readPhoto(f, max)); } catch (e) { bad.push([f, e.message]); }
  if (bad.length) {
    const [f, why] = bad[0], many = bad.length > 1;
    toast(why === 'big' ? `${many ? 'Some photos are' : f.name + ' is'} over 80 MB. Save a smaller copy and try again.` : /hei[cf]$/i.test(f.name) ? 'HEIC photos only open in Safari. Open Jellyroll there, or save them as JPG first.' : !f.type.startsWith('image/') ? `${f.name} isn’t a photo. Choose a JPG, PNG or WebP.` : `Couldn’t open ${many ? bad.length + ' photos' : f.name}. The file may be damaged. Try a JPG or PNG.`);
  }
  return good;
}
// Draw the part of a photo that a frame shows. zoom 1 to 5, x and y 0 to 100
function framed(src, crop, w, h, to = canvasOf(w, h)) {
  if (to.width !== w || to.height !== h) { to.width = w; to.height = h; }
  const k = Math.max(w / src.width, h / src.height) * crop.zoom, g = to.getContext('2d'); g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, w, h);
  g.drawImage(src, (w - src.width * k) * crop.x / 100, (h - src.height * k) * crop.y / 100, src.width * k, src.height * k); return to;
}
const mini = (src, size = 120) => framed(src, { zoom: 1, x: 50, y: 50 }, size, size);
const picker = (id, fn) => $(id).addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) fn(f); });
function dropZone(fn) {
  let timer;
  addEventListener('dragover', e => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); if (Video.busy) return; $('drop').classList.add('on'); clearTimeout(timer); timer = setTimeout(() => $('drop').classList.remove('on'), 250); });
  addEventListener('drop', e => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); $('drop').classList.remove('on'); if (!Video.busy && e.dataTransfer.files.length) fn([...e.dataTransfer.files]); });
}

/* ---------- controls ---------- */
const row = (label, ...kids) => { const r = el('div', { className: 'row' }); if (label) { r.setAttribute('role', 'group'); r.setAttribute('aria-label', label); r.append(el('span', { className: 'label', textContent: label })); } r.append(...kids.filter(Boolean)); return r; };
const button = (text, onclick, on, cls = '') => { const b = el('button', { textContent: text, onclick, className: cls }); if (on !== undefined) b.setAttribute('aria-pressed', on); return b; };
const note = textContent => el('p', { className: 'note', textContent });
const group = (title, ...kids) => { const g = el('div', { className: 'group' }, title && el('h3', { textContent: title }), ...kids); if (title) { g.setAttribute('role', 'group'); g.setAttribute('aria-label', title); } return g; };
const pickOf = (label, options, value, set, icon) => row(label, ...options.map(([v, text]) => { const b = button(text, () => { set(v); Tools.render(); }, v === value); if (icon) b.prepend(icon(v)); return b; }));
const tilesOf = (label, names, value, picture, set) => { const r = row(label, ...names.map(n => { const b = button(n, () => { set(n); Tools.render(); }, n === value); b.prepend(picture(n)); return b; })); r.classList.add('tiles'); return r; };
function slider(label, get, set, min, max, step = 1, show = v => v) {
  const i = el('input', { type: 'range', min, max, step }), out = el('output'), text = () => { const v = +i.value; out.textContent = show(v); i.setAttribute('aria-valuetext', show(v)); i.style.setProperty('--from', '0%'); i.style.setProperty('--to', (v - min) / (max - min) * 100 + '%'); };
  i.value = get(); text(); i.oninput = () => { set(+i.value); text(); }; return el('label', { className: 'range' }, el('span', { className: 'name', textContent: label }), i, out);
}
const seconds = v => (+v).toFixed(1) + 's';
const framing = (crop, after) => group('Framing', slider('Closer', () => crop.zoom, v => { crop.zoom = v; after(); }, 1, 5, .05, v => v.toFixed(2) + '×'), slider('Across', () => crop.x, v => { crop.x = v; after(); }, 0, 100), slider('Height', () => crop.y, v => { crop.y = v; after(); }, 0, 100));

// The tool rail and its panel, laid out by the same styles as the main editor
const Tools = {
  tab: '', parts: {}, icons: {},
  start(parts, icons) {
    this.parts = parts; this.icons = icons; this.tab = Object.keys(parts)[0];
    $('tabs').addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const n = Object.keys(parts); this.open(n[mod(n.indexOf(this.tab) + d, n.length)]); $('tabs').querySelector('[aria-selected=true]').focus(); } });
    addEventListener('keydown', e => { if (e.key === 'Escape' && !$('out').open) this.sheet(false); });
    this.render();
  },
  sheet(on) { document.body.classList.toggle('sheet', on); },
  open(name) { this.tab = name; this.render(); },
  render() {
    const panel = $('panel'), same = panel.dataset.tab === this.tab, top = panel.scrollTop, fields = () => [...panel.querySelectorAll('button,input')], held = fields().indexOf(document.activeElement);
    const done = button('Done', () => { this.sheet(false); $('tabs').querySelector('[aria-selected=true]').focus(); }, undefined, 'done');
    panel.replaceChildren(el('div', { className: 'head' }, el('h2', { textContent: this.tab }), done), ...this.parts[this.tab]().filter(Boolean)); panel.dataset.tab = this.tab; panel.scrollTop = same ? top : 0; panel.setAttribute('aria-label', this.tab);
    if (same && held >= 0) fields()[held]?.focus({ preventScroll: true });
    const nav = $('tabs').scrollLeft;
    $('tabs').replaceChildren(...Object.keys(this.parts).map(n => { const b = el('button', { tabIndex: n === this.tab ? 0 : -1, onclick: () => { this.sheet(!(n === this.tab && document.body.classList.contains('sheet'))); this.open(n); } }, svg(this.icons[n]), el('span', { textContent: n })); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', n === this.tab); return b; }));
    if (this.after) this.after();
    $('tabs').scrollLeft = nav;
  },
};

/* ---------- backgrounds ---------- */
const GREEN = '#00b140', SIZES = { 'Reels 9:16': [9, 16], 'Post 4:5': [4, 5], Square: [1, 1], 'Wide 16:9': [16, 9] }, SIZE_NAMES = { 'Reels 9:16': 'Reels and Stories', 'Post 4:5': 'Feed post', Square: 'Square post', 'Wide 16:9': 'Widescreen' };
const sizeOf = (name, short) => { const [a, b] = SIZES[name], k = short / Math.min(a, b); return [Math.round(a * k / 2) * 2, Math.round(b * k / 2) * 2]; };
const shapeIcon = name => { const [a, b] = SIZES[name], k = 18 / Math.max(a, b), w = a * k, h = b * k; return svg(`<rect x="${(22 - w) / 2}" y="${(22 - h) / 2}" width="${w}" height="${h}" rx="1"/>`, '0 0 22 22'); };
const cover = (g, img, w, h) => { const k = Math.max(w / img.width, h / img.height); g.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k); };
// The choices under Backdrop. extra: [[value, text]] for the page's own scenes
function backdropParts(S, extra, hasPicture, changed, green = 'One flat green (#00b140) with no shadow or texture on it, so a video app can remove it cleanly.') {
  const set = v => { S.back = v; changed(); Tools.render(); }, chosen = S.back === GREEN ? GREEN : S.back[0] === '#' ? 'colour' : S.back;
  return [pickOf('Behind it', [...extra, [GREEN, 'Green screen'], ['colour', 'Colour'], ['picture', 'Your picture']], chosen, v => { if (v === 'picture' && !hasPicture) return $('backfile').click(); S.back = v === 'colour' ? '#f4efe6' : v; changed(); }),
    chosen === 'colour' && colourRow(S.back, ['#ffffff', '#f4efe6', '#1b1816', '#f0593a', '#e9b23c', '#c9bde8', '#cfdf82', '#a9c7e0'], v => { S.back = v; changed(); }),
    chosen === 'picture' && row('', button('Change picture', () => $('backfile').click())),
    chosen === GREEN && note(green)];
}
function colourRow(value, list, set) {
  const own = el('input', { type: 'color', className: 'dot', value: value[0] === '#' ? value : '#888888' }); own.setAttribute('aria-label', 'Pick any colour'); own.oninput = () => set(own.value);
  return row('Colour', ...list.map(c => { const b = button('', () => { set(c); Tools.render(); }, c === value, 'dot'); b.style.setProperty('--c', c); b.setAttribute('aria-label', c); return b; }), own);
}

/* ---------- preview clock: play, pause, replay, scrub ---------- */
// room: { length(), frame(t), loops() }
const Clock = {
  sharp: 1, slow: 0, // a slow device gets a softer preview. Videos are always drawn at full size
  t: 0, playing: false, last: 0, dirty: true, id: 0,
  start(room) {
    this.room = room; const s = $('scrub');
    $('play').onclick = () => this.play(!this.playing); $('replay').onclick = () => { this.t = 0; this.play(true); };
    s.oninput = () => { this.play(false); this.t = s.value / 1000 * room.length(); this.dirty = true; };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.wake(); });
    new ResizeObserver(() => { this.dirty = true; this.wake(); }).observe($('stage'));
    this.t = calm.matches ? room.rest() : 0; this.play(!calm.matches);
  },
  play(on) { if (on !== this.playing) this.slow = 0; if (on && this.t >= this.room.length() - .01) this.t = 0; this.playing = on; $('play').textContent = on ? 'Pause' : 'Play'; $('play').setAttribute('aria-pressed', on); this.redraw(); },
  redraw() { this.dirty = true; this.wake(); },
  wake() { if (!this.id && !document.hidden && this.room) { this.last = performance.now(); this.id = requestAnimationFrame(n => this.tick(n)); } }, // the loop stops by itself when nothing moves
  tick(now) {
    this.id = 0; if (Video.busy) return;
    const len = this.room.length(), gap = now - this.last;
    if (this.playing) { this.slow = clamp(this.slow + (gap > 45 && gap < 1000 ? 1 : -1), 0, 10); if (this.slow === 10 && this.sharp > .45) { this.sharp *= .8; this.slow = 0; } this.t += clamp((now - this.last) / 1000, 0, .1) * (this.rate || 1); if (this.t >= len) { if (this.room.loops()) this.t %= len; else { this.t = len; this.play(false); } } this.dirty = true; }
    this.last = now; this.t = Math.min(this.t, len);
    if (this.dirty) { this.dirty = false; this.room.frame(this.t); $('scrub').value = this.t / len * 1000; $('scrub').style.setProperty('--from', '0%'); $('scrub').style.setProperty('--to', this.t / len * 100 + '%'); $('scrub').setAttribute('aria-valuetext', `${this.t.toFixed(1)} of ${len.toFixed(1)} seconds`); $('time').textContent = `${this.t.toFixed(1)} / ${len.toFixed(1)}s`; }
    if (this.playing && !document.hidden) this.id = requestAnimationFrame(n => this.tick(n));
  },
};

/* ---------- transparent video: a small WebM writer ---------- */
// Colour and see-through-ness are two separate streams. WebM keeps the second one beside each frame, and marks the track as having alpha.
class WebM {
  constructor(w, h, codec, fps) { Object.assign(this, { w, h, codec, fps, colour: [], alpha: [] }); }
  add(list, chunk) { const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); list.push({ d, t: Math.round(chunk.timestamp / 1000), key: chunk.type === 'key' }); }
  blob(length) {
    const size = p => p.reduce((s, x) => s + (Array.isArray(x) ? size(x) : x.length), 0);
    const big = n => { const b = [0x01]; for (let i = 6; i >= 0; i--) b.push(Math.floor(n / 2 ** (8 * i)) % 256); return Uint8Array.from(b); };
    const e = (id, ...body) => { const h = []; for (let i = id; i > 0; i = Math.floor(i / 256)) h.unshift(i % 256); return [Uint8Array.from(h), big(size(body)), ...body]; };
    const num = n => { const b = []; do { b.unshift(n % 256); n = Math.floor(n / 256); } while (n > 0); return Uint8Array.from(b); }, str = s => new TextEncoder().encode(s);
    const float = x => { const v = new DataView(new ArrayBuffer(8)); v.setFloat64(0, x); return new Uint8Array(v.buffer); };
    const head = e(0x1A45DFA3, e(0x4286, num(1)), e(0x42F7, num(1)), e(0x42F2, num(4)), e(0x42F3, num(8)), e(0x4282, str('webm')), e(0x4287, num(4)), e(0x4285, num(2)));
    const info = e(0x1549A966, e(0x2AD7B1, num(1e6)), e(0x4489, float(length * 1000)), e(0x4D80, str('Jellyroll')), e(0x5741, str('Jellyroll')));
    const tracks = e(0x1654AE6B, e(0xAE, e(0xD7, num(1)), e(0x73C5, num(1)), e(0x83, num(1)), e(0x9C, num(0)), e(0x86, str(this.codec)), e(0x23E383, num(Math.round(1e9 / this.fps))), ...(this.alpha.length ? [e(0x55EE, num(1))] : []), e(0xE0, e(0xB0, num(this.w)), e(0xBA, num(this.h)), ...(this.alpha.length ? [e(0x53C0, num(1))] : []))));
    const clusters = [], cues = []; let at = size(info) + size(tracks), group = null, start = 0;
    const close = () => { if (group) { const c = e(0x1F43B675, e(0xE7, num(start)), ...group); cues.push(e(0xBB, e(0xB3, num(start)), e(0xB7, e(0xF7, num(1)), e(0xF1, num(at))))); at += size(c); clusters.push(c); } };
    this.colour.forEach((f, i) => {
      if (f.key || !group) { close(); group = []; start = f.t; }
      const r = f.t - start, prev = i ? this.colour[i - 1].t - f.t : 0, a = this.alpha[i];
      group.push(e(0xA0, e(0xA1, Uint8Array.of(0x81, r >> 8 & 255, r & 255, 0), f.d), a ? e(0x75A1, e(0xA6, e(0xEE, num(1)), e(0xA5, a.d))) : new Uint8Array(0), !f.key && e(0xFB, Uint8Array.of(prev >> 8 & 255, prev & 255)) || new Uint8Array(0)));
    });
    close();
    const body = [info, tracks, clusters, e(0x1C53BB6B, ...cues)];
    return new Blob([...head.flat(Infinity), Uint8Array.of(0x18, 0x53, 0x80, 0x67), big(size(body)), ...body.flat(Infinity)], { type: 'video/webm' });
  }
}

/* ---------- video out: every frame is drawn for its own moment, so speed never changes the result ---------- */
const Video = {
  busy: false, cancelled: false, result: null,
  async h264(w, h, fps) {
    if (!window.VideoEncoder) return null;
    for (const codec of ['avc1.640034', 'avc1.640033', 'avc1.64002a', 'avc1.4d002a', 'avc1.42002a']) for (const hardwareAcceleration of ['no-preference', 'prefer-software']) {
      const cfg = { codec, width: w, height: h, bitrate: Math.round(w * h * fps * (fps < 40 ? .17 : .12)), framerate: fps, hardwareAcceleration, avc: { format: 'avc' }, latencyMode: 'quality' };
      try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch {}
    }
    return null;
  },
  async vpx(w, h, fps) {
    if (!window.VideoEncoder) return null;
    for (const [codec, name] of [['vp09.00.51.08', 'V_VP9'], ['vp09.00.41.08', 'V_VP9'], ['vp8', 'V_VP8']]) {
      const cfg = { codec, width: w, height: h, bitrate: Math.round(w * h * fps * .14), framerate: fps, latencyMode: 'quality' };
      try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return { cfg, name }; } catch {}
    }
    return null;
  },
  // o: { w, h, fps, length, alpha, plate, draw(t), name }. webm: true makes a WebM without transparency
  async make(o) {
    if (this.busy) return; this.busy = true; this.cancelled = false; Clock.play(false);
    const { w, h, fps, length, plate } = o, web = o.alpha || o.webm, total = Math.max(1, Math.round(length * fps)), bar = $('working').querySelector('progress'), proof = $('proof');
    let error = null, encoders = [];
    try {
      const fit = web ? await this.vpx(w, h, fps) : await this.h264(w, h, fps);
      if (!fit) { toast(!window.VideoEncoder ? 'This browser can’t make videos. Use a current Chrome or Edge, or Safari 16.4 or later.' : o.alpha ? 'This browser can’t make see-through video. Use Chrome or Edge on a computer, or choose the green screen instead.' : `This device can’t make a ${w} × ${h} video at ${fps} fps. Choose a smaller size or fewer frames.`); return; }
      if (Math.max(w, h) > plate.gl.getParameter(plate.gl.MAX_RENDERBUFFER_SIZE)) { toast('This device can’t draw a picture that large. Choose 1080p.'); return; }
      $('outTitle').textContent = 'Developing your video'; $('working').hidden = false; $('ready').hidden = true; $('stageNote').textContent = 'Drawing every frame.'; bar.value = 0; $('out').showModal();
      const k = 270 / Math.max(w, h) * 1.6; proof.width = Math.round(w * k); proof.height = Math.round(h * k);
      const file = web ? new WebM(w, h, fit.name, fps) : new Mp4(w, h), fail = e => { error = e; };
      const encoder = (cfg, output) => { const e = new VideoEncoder({ output, error: fail }); encoders.push(e); e.configure(cfg); return e; };
      const colour = web ? encoder(fit.cfg, c => file.add(file.colour, c)) : encoder(fit, (c, m) => { file.add(file.video, c); const d = m?.decoderConfig?.description; if (d) file.avcC = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d); });
      const alpha = o.alpha && encoder({ ...fit.cfg, bitrate: Math.round(fit.cfg.bitrate / 2) }, c => file.add(file.alpha, c));
      const px = o.alpha && new Uint8Array(w * h * 4), flat = o.alpha && new Uint8Array(w * h * 4), grey = o.alpha && new Uint8Array(w * h + 2 * Math.ceil(w / 2) * Math.ceil(h / 2)).fill(128);
      const began = performance.now(); plate.size(w, h);
      for (let i = 0; i < total && !this.cancelled && !error; i++) {
        if (plate.lost) throw new Error('graphics memory');
        o.draw(i / fps, fps); const time = { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }, key = { keyFrame: i % (fps * 2) === 0 };
        if (o.alpha) {
          plate.gl.readPixels(0, 0, w, h, plate.gl.RGBA, plate.gl.UNSIGNED_BYTE, px);
          for (let y = 0; y < h; y++) for (let x = 0, a = (h - 1 - y) * w * 4, b = y * w * 4, c = y * w; x < w; x++, a += 4, b += 4, c++) { const v = px[a + 3], k = v ? 255 / v : 0; flat[b] = px[a] * k; flat[b + 1] = px[a + 1] * k; flat[b + 2] = px[a + 2] * k; flat[b + 3] = 255; grey[c] = v; }
          const f = new VideoFrame(flat, { format: 'RGBX', codedWidth: w, codedHeight: h, ...time }), g = new VideoFrame(grey, { format: 'I420', codedWidth: w, codedHeight: h, ...time });
          colour.encode(f, key); alpha.encode(g, key); f.close(); g.close();
        } else { const f = new VideoFrame(plate.canvas, { ...time, alpha: 'discard' }); colour.encode(f, key); f.close(); }
        if (i % 5 === 0) { const g = proof.getContext('2d'); g.clearRect(0, 0, proof.width, proof.height); g.drawImage(plate.canvas, 0, 0, proof.width, proof.height); }
        bar.value = (i + 1) / total * .97;
        if (i % 15 === 14) { const left = Math.ceil((performance.now() - began) / 1000 / (i + 1) * (total - i)); $('stageNote').textContent = `Drawing every frame. About ${left} ${left === 1 ? 'second' : 'seconds'} left.`; }
        await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
        while (encoders.some(e => e.encodeQueueSize > 4) && !error) await new Promise(r => setTimeout(r, 4));
      }
      if (error) throw error;
      if (!this.cancelled) {
        for (const e of encoders) await e.flush(); if (error) throw error;
        if (o.alpha && file.alpha.length !== file.colour.length) throw new Error('alpha frames are missing');
        this.show(file.blob(total / fps), `${o.name}.${web ? 'webm' : 'mp4'}`, `${(total / fps).toFixed(1)} seconds, ${w} × ${h}, ${fps} fps`, o.alpha ? 'The background is see-through. Chrome, Edge, Firefox and most editing apps on a computer can use it. Instagram and iPhones can’t.' : '');
      } else { $('out').close(); toast('Video cancelled'); }
    } catch (e) { console.error(e); if ($('out').open) $('out').close(); toast(/memory/i.test(e.message) ? 'Your device ran out of memory. Try 1080p or fewer photos.' : 'The video didn’t finish. Try 1080p at 30 fps.'); }
    finally { for (const e of encoders) if (e.state !== 'closed') e.close(); this.busy = false; Clock.redraw(); }
  },
  show(blob, name, facts, extra) {
    if (this.result) URL.revokeObjectURL(this.result.url);
    this.result = { url: URL.createObjectURL(blob), file: new File([blob], name, { type: blob.type }) };
    $('outTitle').textContent = 'Your video is ready'; $('working').hidden = true; $('ready').hidden = false;
    const v = $('ready').querySelector('video'); v.src = this.result.url; v.muted = true; v.play().catch(() => {});
    $('info').textContent = `${facts}, ${(blob.size / 1e6).toFixed(1)} MB. ${extra}`;
    Saving.offer(this.result.file, this.result.url, { save: $('save'), share: $('share'), pick: $('saveAs'), note: $('saveNote') }, 'video');
  },
};
function videoDialog() {
  $('cancel').onclick = () => { Video.cancelled = true; }; $('close').onclick = () => $('out').close();
  $('out').addEventListener('cancel', e => { if (Video.busy) { e.preventDefault(); Video.cancelled = true; } });
  $('out').addEventListener('close', () => { const v = $('ready').querySelector('video'); v.pause(); });
  addEventListener('beforeunload', e => { if (Video.busy) e.preventDefault(); });
}
// A finished picture is shown with every way to save it, and it can be held or right-clicked too
const picture = { url: '', file: null };
function showPicture(blob, name, said) {
  if (!$('pic')) {
    const t = document.createElement('template'); t.innerHTML = `<dialog id="pic" aria-labelledby="picTitle"><h2 id="picTitle">Your picture is ready</h2><img id="picView" alt="The picture that was saved"><p id="picInfo"></p><p id="picNote" role="status"></p><a id="picSave" class="main button">Save picture</a><button id="picShare" hidden>Share</button><button id="picSaveAs" hidden>Choose where to save</button><button id="picClose" class="text">Back to editing</button></dialog>`; document.body.append(t.content);
    $('picClose').onclick = () => $('pic').close();
  }
  if (picture.url) URL.revokeObjectURL(picture.url); picture.url = URL.createObjectURL(blob); picture.file = new File([blob], name, { type: blob.type });
  $('picView').src = picture.url; $('picInfo').textContent = said; if (!$('pic').open) $('pic').showModal();
  Saving.offer(picture.file, picture.url, { save: $('picSave'), share: $('picShare'), pick: $('picSaveAs'), note: $('picNote') }, 'picture');
}
// Size the preview canvas to what the screen shows, never larger than needed
function fitStage(sizeName, plate, limit = 1100) {
  const [a, b] = SIZES[sizeName]; for (const e of [$('stage'), document.querySelector('main')]) e.style.setProperty('--ar', a / b);
  const r = $('stage').getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2) * (Clock.playing ? Clock.sharp : 1), w = clamp(Math.round(r.width * k), 2, limit); plate.size(w, Math.round(w * b / a));
}
