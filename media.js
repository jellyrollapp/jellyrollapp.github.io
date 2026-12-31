// Jellyroll media: sample scenes, photo dates, sounds and the MP4 writer.
'use strict';

const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

/* ---------- sample photos, painted in code ---------- */
function paintScene(kind, seed = 0, t = 0) {
  const W = 900, H = 1100, c = canvasOf(W, H), g = c.getContext('2d'), r = i => Math.abs(rand(i + seed * 97));
  const fill = (y0, y1, stops) => { const q = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([a, col]) => q.addColorStop(a, col)); g.fillStyle = q; g.fillRect(0, y0, W, y1 - y0); };
  const glow = (x, y, R, col, a = 1) => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, col); q.addColorStop(1, 'transparent'); g.globalAlpha = a; g.fillStyle = q; g.fillRect(x - R, y - R, 2 * R, 2 * R); g.globalAlpha = 1; };
  const ridge = (y, amp, col, s, rough = 1) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 6) g.lineTo(x, y + amp * (Math.sin(x * .006 + s) * .55 + Math.sin(x * .017 + s * 2.3) * .28 + Math.sin(x * .05 + s * 5) * .09 * rough + rand(x + s) * .03 * rough)); g.lineTo(W, H); g.fill(); };
  if (kind === 'sea') {
    const sun = 430 + t * 170, warm = clamp(t, 0, 1);
    fill(0, 620, [[0, `rgb(${40 + 50 * (1 - warm)},${70 + 60 * (1 - warm)},${125 + 40 * (1 - warm)})`], [.55, '#e2937a'], [1, '#ffd08a']]);
    for (let i = 0; i < 16; i++) { g.globalAlpha = .10; g.fillStyle = i % 2 ? '#ffd9c0' : '#8b5a78'; g.beginPath(); g.ellipse(r(i) * W, 120 + r(i + 40) * 380, 160 + r(i + 9) * 240, 8 + r(i + 70) * 18, 0, 0, 7); g.fill(); }
    g.globalAlpha = 1; const sx = 300 + r(3) * 320; glow(sx, sun, 420, '#ffcf80', .75); g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(sx, sun, 50, 0, 7); g.fill();
    fill(620, H, [[0, '#c98672'], [.2, '#6a6480'], [1, '#16283f']]);
    for (let i = 0; i < 420; i++) { const y = 622 + r(i) ** 1.7 * 470, k = (y - 610) / 480, spread = 30 + k * 200, near = r(i + 500) < .6; g.globalAlpha = near ? .55 : .20; g.fillStyle = near ? '#ffd79a' : '#b9a7b5'; const x = near ? sx + (rand(i + 90) * spread) + Math.sin(t * 9 + i) * 10 : r(i + 200) * W; g.fillRect(x, y, 14 + 70 * k * r(i + 4), 1.5 + 4 * k); }
    g.globalAlpha = 1;
    if (seed % 2 === 0) { const bx = 180 + t * 420 + r(8) * 80; g.fillStyle = '#1b1a28'; g.beginPath(); g.moveTo(bx, 640); g.lineTo(bx + 96, 640); g.lineTo(bx + 78, 662); g.lineTo(bx + 14, 662); g.fill(); g.beginPath(); g.moveTo(bx + 46, 632); g.lineTo(bx + 46, 510); g.lineTo(bx + 94, 628); g.fill(); g.globalAlpha = .8; g.beginPath(); g.moveTo(bx + 40, 632); g.lineTo(bx + 40, 535); g.lineTo(bx + 8, 628); g.fill(); g.globalAlpha = 1; }
  } else if (kind === 'peaks') {
    fill(0, H, [[0, '#6f9cc7'], [.5, '#d7e2e6'], [1, '#e9d9c4']]); glow(700, 250, 400, '#fff6dd', .8);
    [['#a9bdcb', 480, 150], ['#7f9bab', 590, 130], ['#557684', 700, 120], ['#33535a', 810, 90]].forEach(([col, y, a], i) => { ridge(y, a, col, seed + i * 3.1); const q = g.createLinearGradient(0, y, 0, y + 260); q.addColorStop(0, 'transparent'); q.addColorStop(1, '#e8ecea99'); g.fillStyle = q; g.fillRect(0, y, W, 260); });
    for (let i = 0; i < 90; i++) { const x = i / 90 * W + rand(i) * 12, s = 60 + r(i) * 110, y = 950 + rand(i + 5) * 40; g.fillStyle = i % 3 ? '#182f2c' : '#22403a'; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(x, y - s + k * s * .2); g.lineTo(x + s * (.10 + k * .06), y - s * .55 + k * s * .24); g.lineTo(x - s * (.10 + k * .06), y - s * .55 + k * s * .24); g.fill(); } }
    ridge(985, 20, '#172b28', seed);
  } else if (kind === 'city') {
    fill(0, H, [[0, '#0c1230'], [.6, '#3b2a5c'], [1, '#c26a5a']]);
    for (let l = 0; l < 3; l++) for (let i = 0; i < 13; i++) { const w = 60 + r(i + l * 20) * 80, h = 260 + r(i + l * 33) * 420 - l * 60, x = i * 74 - 30, y = H - h - 60 + l * 60; g.fillStyle = ['#2b2549', '#1c1a38', '#0f1024'][l]; g.fillRect(x, y, w, h + 200); for (let wy = y + 14; wy < H; wy += 22) for (let wx = x + 9; wx < x + w - 10; wx += 17) if (r(wx * 3 + wy * 7 + l) > .62) { g.fillStyle = r(wx + wy) > .25 ? '#ffd38a' : '#a9d4ff'; g.globalAlpha = .35 + .6 * r(wx * wy); g.fillRect(wx, wy, 8, 11); g.globalAlpha = 1; } }
    for (let i = 0; i < 26; i++) glow(r(i + 7) * W, 780 + r(i + 77) * 320, 24 + r(i) * 56, ['#ffb45a', '#ff5f6d', '#7fd1ff', '#ffe2a0'][i % 4], .55);
  } else if (kind === 'dunes') {
    fill(0, 640, [[0, '#4c8fc0'], [1, '#f4dcb8']]); glow(200, 300, 330, '#fff4d8', .8);
    [['#e3ab6e', 560, 90], ['#d08c4c', 690, 120], ['#b56f37', 850, 130]].forEach(([col, y, a], i) => { ridge(y, a, col, seed * 2 + i * 2.2, 0); g.globalAlpha = .13; for (let k = 0; k < 24; k++) { g.strokeStyle = k % 2 ? '#fff0cf' : '#7a4520'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= W; x += 12) g.lineTo(x, y + 60 + k * 15 + a * .6 * Math.sin(x * .006 + seed * 2 + i * 2.2) + 5 * Math.sin(x * .04 + k)); g.stroke(); } g.globalAlpha = 1; });
  } else if (kind === 'night') {
    fill(0, H, [[0, '#050b1c'], [.7, '#10344a'], [1, '#1d4d52']]);
    for (let i = 0; i < 260; i++) { g.globalAlpha = .3 + .7 * r(i + 3); g.fillStyle = '#e9f3ff'; g.beginPath(); g.arc(r(i) * W, r(i + 300) * 780, .7 + 1.9 * r(i + 9) ** 3, 0, 7); g.fill(); }
    for (let x = 0; x < W; x += 5) { const y = 330 + 90 * Math.sin(x * .007 + seed) + 40 * Math.sin(x * .019), h = 250 + 120 * Math.sin(x * .03 + seed), q = g.createLinearGradient(0, y - h, 0, y + 40); q.addColorStop(0, 'transparent'); q.addColorStop(.65, '#5affb0'); q.addColorStop(1, 'transparent'); g.globalAlpha = .24 + .16 * Math.sin(x * .09); g.fillStyle = q; g.fillRect(x, y - h, 6, h + 40); }
    g.globalAlpha = 1; ridge(830, 90, '#071420', seed); g.fillStyle = '#ffce7a'; g.fillRect(420, 905, 16, 14); glow(428, 912, 90, '#ffb95a', .7);
  } else { // blooms
    fill(0, H, [[0, '#86b7a0'], [.5, '#4d8a5e'], [1, '#1f4d33']]);
    for (let i = 0; i < 40; i++) glow(r(i) * W, r(i + 60) * H, 50 + r(i + 5) * 90, ['#d8f0b8', '#ffe9a8', '#ffc7d6'][i % 3], .28);
    const cols = [['#f05a7a', '#c22a52'], ['#ffb03a', '#e07a16'], ['#f7f1e6', '#d9c8b8'], ['#e889c8', '#b04a92']];
    for (let i = 0; i < 17; i++) { const z = i / 17, s = 34 + z * 96, x = r(i + 11) * W, y = 260 + z * 640 + rand(i) * 90, [a, b] = cols[(i + seed) % 4]; g.strokeStyle = '#2d6a3c'; g.lineWidth = 3 + z * 6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + rand(i) * 60, y + 200, x + rand(i + 2) * 80, H + 40); g.stroke(); for (let k = 0; k < 14; k++) { g.save(); g.translate(x, y); g.rotate(k * Math.PI / 7 + i); const q = g.createLinearGradient(0, 0, 0, -s); q.addColorStop(0, b); q.addColorStop(1, a); g.fillStyle = q; g.beginPath(); g.ellipse(0, -s * .58, s * .17, s * .48, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#5a3516'; g.beginPath(); g.arc(x, y, s * .24, 0, 7); g.fill(); g.fillStyle = '#e8b13a'; for (let k = 0; k < 22; k++) g.fillRect(x + rand(k + i) * s * .19, y + rand(k * 3 + i) * s * .19, 3, 3); }
  }
  return c;
}

/* ---------- dates written into photos by the camera ---------- */
async function photoDate(file) {
  try {
    const text = new TextDecoder('latin1').decode(await file.slice(0, 200000).arrayBuffer());
    const m = text.match(/((?:19|20)\d\d):(0[1-9]|1[0-2]):([0-3]\d) \d\d:\d\d:\d\d/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  } catch {}
  return '';
}

/* ---------- sounds ---------- */
let noiseBuf = null;
function noise(ctx) {
  if (!noiseBuf || noiseBuf.sampleRate !== ctx.sampleRate) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  return noiseBuf;
}
function playSound(ctx, out, kind, t, vol) {
  if (vol <= 0) return;
  const burst = (f0, f1, q, len, gain, attack = .002) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise(ctx); f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain * vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * .6, len + .02);
  };
  const thud = (f, len, gain) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .5, t + len); g.gain.setValueAtTime(gain * vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len); };
  if (kind === 'click') { burst(3600, 2400, 5, .022, .9, .001); thud(1150, .012, .16); }
  else if (kind === 'paper') { burst(1300, 4200, .8, .13, .34, .02); burst(5200, 2600, 1.5, .05, .20); }
  else { burst(900, 350, .8, .07, .5); thud(150, .08, .30); }
}

/* ---------- a small MP4 writer: H.264 video and optional AAC audio ---------- */
class Mp4 {
  constructor(w, h) { this.w = w; this.h = h; this.video = []; this.audio = []; this.avcC = this.asc = null; this.rate = 48000; }
  add(list, chunk) { const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); list.push({ data, ts: chunk.timestamp, key: chunk.type === 'key' }); }
  blob(seconds) {
    const u8 = (...a) => Uint8Array.from(a), str = s => Uint8Array.from(s, c => c.charCodeAt(0));
    const u16 = (...a) => { const b = new DataView(new ArrayBuffer(a.length * 2)); a.forEach((x, i) => b.setUint16(i * 2, x)); return new Uint8Array(b.buffer); };
    const u32 = (...a) => { const b = new DataView(new ArrayBuffer(a.length * 4)); a.forEach((x, i) => b.setUint32(i * 4, x)); return new Uint8Array(b.buffer); };
    const join = parts => { const n = parts.reduce((s, p) => s + p.length, 0), o = new Uint8Array(n); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o; };
    const box = (type, ...parts) => { const body = join(parts); return join([u32(body.length + 8), str(type), body]); };
    const full = (type, flags, ...parts) => box(type, u32(flags), ...parts);
    const matrix = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000), MS = 1000, dur = Math.round(seconds * MS);
    const VT = 90000, tracks = [{ id: 1, list: this.video, scale: VT, video: true }];
    if (this.audio.length && this.asc) tracks.push({ id: 2, list: this.audio, scale: this.rate });
    const ftyp = box('ftyp', str('isom'), u32(512), str('isomiso2avc1mp41'));
    const all = tracks.flatMap(t => t.list).sort((a, b) => a.ts - b.ts), size = all.reduce((s, x) => s + x.data.length, 0);
    let at = ftyp.length + 8; for (const s of all) { s.at = at; at += s.data.length; }
    const trak = t => {
      const L = t.list, end = Math.round(seconds * t.scale), time = L.map((s, i) => t.video ? Math.round((s.ts - L[0].ts) * t.scale / 1e6) : i * 1024);
      const deltas = L.map((_, i) => t.video ? Math.max(1, (i + 1 < L.length ? time[i + 1] : Math.max(end, time[i] + 1)) - time[i]) : 1024), runs = [];
      for (const d of deltas) { if (runs.length && runs.at(-1)[1] === d) runs.at(-1)[0]++; else runs.push([1, d]); }
      const mediaDur = deltas.reduce((a, b) => a + b, 0);
      let entry;
      if (t.video) entry = box('avc1', u8(0, 0, 0, 0, 0, 0), u16(1), new Uint8Array(16), u16(this.w, this.h), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff), box('avcC', this.avcC));
      else {
        const dsi = [5, this.asc.length, ...this.asc], dc = [4, 13 + dsi.length, 0x40, 0x15, 0, 0, 0, 0, 2, 0, 0, 0, 1, 0xf4, 0, ...dsi];
        entry = box('mp4a', u8(0, 0, 0, 0, 0, 0), u16(1), new Uint8Array(8), u16(2, 16, 0, 0), u32(this.rate * 65536), full('esds', 0, u8(3, 3 + dc.length + 3, 0, 2, 0, ...dc, 6, 1, 2)));
      }
      const keys = L.flatMap((s, i) => s.key ? [i + 1] : []);
      const stbl = box('stbl', full('stsd', 0, u32(1), entry), full('stts', 0, u32(runs.length, ...runs.flat())), ...(t.video ? [full('stss', 0, u32(keys.length, ...keys))] : []),
        full('stsc', 0, u32(1, 1, 1, 1)), full('stsz', 0, u32(0, L.length, ...L.map(s => s.data.length))), full('stco', 0, u32(L.length, ...L.map(s => s.at))));
      return box('trak', full('tkhd', 3, u32(0, 0, t.id, 0, dur, 0, 0), u16(0, 0, t.video ? 0 : 0x100, 0), matrix, u32(t.video ? this.w * 65536 : 0, t.video ? this.h * 65536 : 0)),
        box('mdia', full('mdhd', 0, u32(0, 0, t.scale, mediaDur), u16(0x55c4, 0)), full('hdlr', 0, u32(0), str(t.video ? 'vide' : 'soun'), u32(0, 0, 0), str('Jellyroll\0')),
          box('minf', t.video ? full('vmhd', 1, u16(0, 0, 0, 0)) : full('smhd', 0, u32(0)), box('dinf', full('dref', 0, u32(1), full('url ', 1))), stbl)));
    };
    const moov = box('moov', full('mvhd', 0, u32(0, 0, MS, dur, 0x10000), u16(0x100, 0), u32(0, 0), matrix, new Uint8Array(24), u32(3)), ...tracks.map(trak));
    return new Blob([ftyp, u32(size + 8), str('mdat'), ...all.map(s => s.data), moov], { type: 'video/mp4' });
  }
}

/* ---------- getting a finished file onto the device ---------- */
// The download starts by itself as soon as a file is ready. Every other way to save it stays beside it, because browsers can block or ignore a download without telling the page.
const Saving = (() => {
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  // Browsers inside other apps can't download files, and some leave the page when asked to
  const inApp = /Instagram|FBAN|FBAV|FB_IAB|Messenger|musical_ly|BytedanceWebview|TikTok|Snapchat|Pinterest\/|LinkedInApp|Twitter for|; wv\)/i.test(ua) || ios && !/Safari\//.test(ua);
  const framed = window !== window.top, picks = !!window.showSaveFilePicker && !framed;
  return {
    ios, inApp, framed,
    // ui: the save link, share and pick buttons and the line of text. what: 'video' or 'picture'
    offer(file, url, ui, what) {
      const { save, share, pick, note } = ui, shares = !!navigator.canShare?.({ files: [file] }), auto = !ios && !inApp, first = shares && !auto, say = t => { note.textContent = t; };
      save.href = url; save.download = file.name; save.hidden = inApp; save.textContent = auto ? 'Download again' : ios ? 'Save to Files' : `Save ${what}`;
      save.onclick = e => { if (e.isTrusted) say('Downloading. Look in your browser’s downloads list.'); };
      share.hidden = !shares; share.textContent = first ? ios ? 'Save to Photos or share' : 'Save or share' : 'Share';
      share.classList.toggle('main', first); save.classList.toggle('main', !first); share.style.order = first ? -1 : '';
      share.onclick = () => navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') say(inApp ? `Sharing didn’t work here. Open this page in ${ios ? 'Safari' : 'Chrome'} to save your ${what}.` : `Sharing didn’t work. Save the ${what} instead.`); });
      pick.hidden = !picks || inApp;
      pick.onclick = async () => {
        try {
          const kind = file.type || 'application/octet-stream', handle = await window.showSaveFilePicker({ suggestedName: file.name, types: [{ accept: { [kind]: [file.name.slice(file.name.lastIndexOf('.'))] } }] });
          say('Saving…'); const out = await handle.createWritable(); await out.write(file); await out.close(); say(`Saved as ${handle.name}.`);
        } catch (e) { if (e.name !== 'AbortError') { console.error(e); say('Couldn’t save there. Try another folder.'); } }
      };
      const app = ios ? 'Safari' : 'Chrome';
      say(inApp ? shares ? `This app’s browser can’t download files. Use the button below, or open this page in ${app}.` : `This app’s browser can’t download files. Open this page in ${app} from the app’s menu, then make the ${what} again.`
        : ios ? shares ? 'To keep it in Photos, press the button and choose Save.' : `Press Save to Files to keep your ${what}.`
        : `Your ${what} is downloading. If it isn’t in your downloads, press Download again${picks ? ' or Choose where to save' : ''}.${framed ? ' If nothing downloads, open this page in its own tab.' : ''}`);
      if (auto) save.click();
    },
  };
})();
