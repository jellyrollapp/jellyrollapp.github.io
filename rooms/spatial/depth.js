// Spatial Studio, from a photo to a photo with depth. Talks to the worker, keeps the page free, and can be stopped at any time.
'use strict';

const HERE_ = (document.currentScript?.src || '').replace(/[^/]*$/, '');
const Depth = {
  worker: null, id: 0, busy: false,
  where() { const f = window.SPATIAL_FILES, b = HERE_ + 'brain/'; return f || { lib: b + 'ort.wasm.min.js', base: b, depth: b + 'depth.onnx', subject: b + 'subject.onnx' }; },
  stop() { this.worker?.terminate(); this.worker = null; this.busy = false; this.id++; },
  // c: the photo. maps: ready-made depth for a sample. quick: no model, a simple guess. Resolves to the layers, or null when it was stopped
  async run(c, { maps, quick, tell = () => {} } = {}) {
    if (this.busy) this.stop(); const id = ++this.id, W = c.width, H = c.height, s = Math.min(1, 640 / Math.max(W, H)), w = Math.max(8, Math.round(W * s)), h = Math.max(8, Math.round(H * s)); this.busy = true;
    const px = (a, b) => { const k = canvasOf(a, b), g = k.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, a, b); const d = g.getImageData(0, 0, a, b).data; k.width = k.height = 1; return d; }, job = { full: px(W, H), W, H, small: px(w, h), w, h, maps, quick, where: this.where() }; if (!maps && !quick) { job.in518 = px(518, 518); job.in320 = px(320, 320); }
    return new Promise((yes, no) => {
      try { this.worker ||= new Worker(window.SPATIAL_FILES?.worker || HERE_ + 'worker.js?v=1'); } catch (e) { this.busy = false; return no(e); } const k = this.worker, halt = setInterval(() => { if (id !== this.id) { clearInterval(halt); yes(null); } }, 200), end = () => { clearInterval(halt); this.busy = false; };
      k.onerror = e => { if (id !== this.id) return; end(); this.stop(); no(new Error(e.message || 'worker')); };
      k.onmessage = ({ data: m }) => { if (id !== this.id) return; if (m.step) return tell(m.step, m.part); if (m.id !== id) return; end(); m.error ? no(new Error(m.error)) : yes(m.done); };
      k.postMessage({ id, job }, [job.full.buffer]);
    });
  },
  // Depth worked out beforehand, packed into a small picture: red and green hold the distance, blue the subject
  async maps(url) { const im = new Image(); im.src = url; await im.decode(); const w = im.naturalWidth, h = im.naturalHeight, k = canvasOf(w, h), g = k.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' }); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, w, h).data, depth = new Float32Array(w * h), subject = new Float32Array(w * h); for (let i = 0; i < w * h; i++) { depth[i] = (d[i * 4] * 256 + d[i * 4 + 1]) / 65535; subject[i] = d[i * 4 + 2] / 255; } return { depth, subject, w, h }; },
};
// A soft copy of the photo: shiny charms mirror it, and it stands behind the photo when that turns right round
function moodOf(c) { const n = 96, a = canvasOf(n, n), g = a.getContext('2d'), b = canvasOf(24, 24), q = b.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, 24, 24); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, n, n); const d = canvasOf(n, n), e = d.getContext('2d'); for (let i = 0; i < 16; i++) { e.globalAlpha = 1 / (i + 1); e.drawImage(a, Math.cos(i * 2.4) * 5 - 5, Math.sin(i * 2.4) * 5 - 5, n + 10, n + 10); } return d; }
// Before the depth is ready the photo is a single flat layer, so decorating can start at once
function flatPhoto(c) { const W = c.width, H = c.height, px = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data; return { layers: [{ colour: new Uint8ClampedArray(px), depth: new Float32Array(4).fill(.5) }], w: 2, h: 2, W, H, subject: new Float32Array(96 * 96), mw: 96, mh: 96, middle: .5, back: .12, near: .85, edge: .35, hasSubject: false, flat: true }; }
