// Darkroom: a close look at a sheet of photographic paper coming up under the developer.
// One function, sceneAt(t), describes every moment. The preview and the video both draw from it.
'use strict';

const STYLES = ['Silver Gelatin', 'Warm Chemistry', 'Vintage Colour', 'Faded Memory', 'Experimental'];
const STYLE_NOTES = ['Rich blacks and clean whites.', 'Brown tones on aged cream paper.', 'Muted colour with soft contrast.', 'Pale, yellowed and a little worn.', 'Light leaks, stains and odd chemistry.'];
// What each style starts from. Moving a slider afterwards is up to the person
const STYLE_START = [{ grain: 30, chem: 40, emerge: 50 }, { grain: 35, chem: 45, emerge: 55 }, { grain: 25, chem: 35, emerge: 45 }, { grain: 55, chem: 50, emerge: 60 }, { grain: 45, chem: 80, emerge: 85 }];
const PAPERS = { 'Portrait 4:5': 4 / 5, 'Portrait 2:3': 2 / 3, Square: 1, 'Landscape 3:2': 3 / 2, 'As shot': 0 };
const EDGE = .075; // white border

const SHADER = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uRes, uP, uTurn; uniform vec3 uCam, uRight, uUp, uFwd; uniform float uFocal;
uniform vec3 uPC; uniform float uDev, uLight, uStill, uTexH, uExpose, uTick;
uniform int uStyle, uBack; uniform vec3 uBackColour; uniform sampler2D uPhoto, uBackPic;
uniform float uEmerge, uChem, uGrain, uAmp, uShadow, uSwirl; uniform vec4 uWave[18]; uniform vec2 uSlosh;
out vec4 outColour;
${KIT_NOISE}
vec3 lin(vec3 c){ return pow(max(c, 0.), vec3(2.2)); }
vec3 enc(vec3 c){ c = max(c, 0.); c = mix(c, 1. - exp(-(c - .8) / .2) * .2, step(.8, c)); return pow(min(c, 1.), vec3(1. / 2.2)); }
float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
vec3 lamp(){ return mix(vec3(.80, .036, .012), vec3(1.04, 1.01, .95), uLight); }

/* the finished print, as reflected light. q is a place on the paper */
vec3 paperBase(vec2 q){
  vec3 b = uStyle == 0 ? vec3(.90, .90, .88) : uStyle == 1 ? vec3(.90, .81, .64) : uStyle == 2 ? vec3(.91, .88, .81) : uStyle == 3 ? vec3(.86, .76, .56) : vec3(.90, .84, .75);
  float fibre = vnoise(q * vec2(210., 90.)) * .5 + vnoise(q * vec2(80., 260.) + 9.) * .5; b *= .985 + .03 * fibre;
  float side = -box(q, uP, .0);
  if (uStyle == 3) { float age = fbm(q * 2.3 + 4.); b *= mix(vec3(.80, .66, .42), vec3(1), smoothstep(-.02, .34, side + (age - .5) * .25)); b *= 1. - .10 * smoothstep(.55, .75, fbm(q * 5. + 20.)) * vec3(.4, .8, 1.3); }
  if (uStyle == 1) b *= mix(vec3(.90, .83, .70), vec3(1), smoothstep(0., .22, side + (fbm(q * 3.) - .5) * .12));
  return b;
}
vec3 finish(vec2 q, vec3 src, vec3 base){
  float l = lum(src), g = pow(l, 1. / 2.2);
  if (uStyle == 0) { float s = mix(g, g*g*(3.-2.*g), .62); return base * mix(vec3(.004, .004, .005), vec3(1), pow(s, 2.2)); }
  if (uStyle == 1) { float s = mix(g, g*g*(3.-2.*g), .30); vec3 c = mix(vec3(.17, .095, .055), vec3(.62, .43, .27), smoothstep(0., .55, s)); c = mix(c, vec3(1), smoothstep(.45, 1.02, s)); return base * lin(c); }
  if (uStyle == 2) { vec3 c = pow(src, vec3(1. / 2.2)); float k = dot(c, vec3(.3, .59, .11)); c = mix(vec3(k), c, .62); c = .5 + (c - .5) * .84; c = c * .84 + vec3(.115, .115, .125); c = mix(c * vec3(.93, 1.03, 1.05), c * vec3(1.06, 1.0, .88), smoothstep(.2, .8, k)); return base * lin(c); }
  if (uStyle == 3) { vec3 c = pow(src, vec3(1. / 2.2)); float k = dot(c, vec3(.3, .59, .11)); c = mix(vec3(k), c, .30); c = (c - .5) * 1.15 + .5; c = c * vec3(.68, .66, .60) + vec3(.27, .225, .195); float fade = fbm(q * 1.7 + 31.); c = mix(c, vec3(.93, .87, .76), .16 * smoothstep(.45, .72, fade) + .22 * smoothstep(.75, 1.15, length(q / uP))); return base * lin(c); }
  float pour = fbm(q * 1.5 + fbm(q * 2.4 + 5.) * 1.6 + 11.), s = mix(g, g*g*(3.-2.*g), .7);
  s = mix(s, 1. - abs(2. * s - 1.) , .50 * smoothstep(.58, .66, pour)); // part of the sheet turns itself inside out, as it does when light gets in
  vec3 c = mix(vec3(.05, .09, .14), vec3(.42, .27, .32), smoothstep(0., .45, s)); c = mix(c, vec3(.95, .70, .50), smoothstep(.35, .78, s)); c = mix(c, vec3(1.0, .96, .88), smoothstep(.72, 1., s));
  c = mix(c, pow(src, vec3(1. / 2.2)), .28); c = mix(c, c * vec3(1.05, .80, .55), .55 * (1. - smoothstep(.0, .025, abs(pour - .62))));
  float a = q.x / uP.x, b = q.y / uP.y, leak = exp(-pow((a - .98 + .22 * sin(b * 2.3 + 1.)) * 3.2, 2.)) * (.55 + .45 * sin(b * 3. + .5)) + .8 * exp(-pow((b + 1.05 + .3 * a) * 3.6, 2.));
  c = 1. - (1. - c) * (1. - clamp(leak, 0., 1.) * vec3(.95, .42, .12) * .85);
  return base * lin(c);
}
float edgeOf(float d, float px){ return clamp(.5 - d / px, 0., 1.); }
vec4 printAt(vec2 q, float px){
  vec3 base = paperBase(q); vec2 half_ = uP - ${EDGE.toFixed(3)}; float side = box(q, half_, .004), inside = edgeOf(side + (vnoise(q * 60.) - .5) * .0012, px);
  vec3 col = base;
  if (inside > 0. && uDev > 0.) {
    vec2 uv = vec2(.5 + .5 * q.x / half_.x, .5 - .5 * q.y / half_.y); float lod = log2(max(1., px * uTexH / (2. * half_.y))) ;
    vec3 src = lin(textureLod(uPhoto, uv, lod).rgb), near = lin(textureLod(uPhoto, uv, max(lod, log2(uTexH / 110.))).rgb);
    float cell = 620.; vec2 gp = q * cell; float gr = (hash(floor(gp)) + hash(floor(gp * .61 + 40.)) + vnoise(gp * .9) + vnoise(gp * .45 + 8.) - 2.) * .5;
    float lv = pow(lum(src), .4545), amount = uGrain * (.32 * (1. - abs(2. * lv - 1.) * .7)); src *= exp(gr * amount * 1.9);
    vec3 fin = min(finish(q, src, base), base * .998), dens = -log(max(fin, .0025) / base); float tone = pow(clamp(lum(fin) / lum(base), 0., 1.), .4545);
    float mid = 4. * uDev * (1. - uDev), slow = fbm(q * 1.35 + 3.) - .5, fine = fbm(q * 5.5 + 60. + slow * 3.) - .5;
    float here = uDev + mid * uEmerge * (slow * .8 + fine * uChem * .30 + q.y / uP.y * .10);
    float edge = clamp((lum(near) - lum(src)) * 2.2, -.5, .5) * mid * (1. - uDev) * (.3 + .5 * uEmerge);   // outlines are stronger while the developer is still working
    float wait = mix(.05, .10 + .58 * mix(.75, 1.05, uEmerge), pow(tone, .7)), a = clamp((here - wait) / max(.05, 1. - wait), 0., 1.);
    a = uDev >= 1. ? 1. : a; vec3 rate = uStyle == 2 || uStyle == 4 ? vec3(1.7, 2.4, 3.2) : vec3(2.2);
    a = mix(pow(a, 1.45), a, uDev); vec3 done = (1. - exp(-rate * a)) / (1. - exp(-rate));
    vec3 now = base * exp(-dens * done * (1. + edge * 1.4));
    now *= 1. - .10 * uChem * mid * smoothstep(.52, .60, fbm(q * 3.2 + vec2(slow * 5., uSwirl * .15))) ;
    col = mix(base, now, inside);
  }
  if (uStyle == 3) { // folds, scratches and dust that a kept print collects
    float bend = abs(dot(q, normalize(vec2(.93, .37))) - .42 * uP.x + (vnoise(q * 9.) - .5) * .02), show = smoothstep(.0, .5, uDev) ; col = mix(col, vec3(.86, .80, .66), show * .5 * (1. - smoothstep(0., .006, bend)) * smoothstep(.25, .6, vnoise(q * 14.)));
    float sc = vnoise(vec2(q.x * 130. + q.y * 3., q.y * 1.4)); col = mix(col, vec3(.88, .82, .70), show * .35 * smoothstep(.955, .985, sc));
    vec2 dp = q * 17.; vec2 id = floor(dp); float dust = step(.93, hash(id)) * (1. - smoothstep(.02, .06, length(fract(dp) - .5 + .3 * (hash(id + 3.) - .5)))); col = mix(col, vec3(.90, .84, .72), show * .7 * dust);
  }
  return vec4(col, edgeOf(box(q, uP, .008), px));
}

/* the liquid. Many small waves crossing, as they do in a tray that has just been rocked */
void waves(vec2 p, out vec2 slope, out vec3 curve){
  slope = uSlosh; curve = vec3(0);
  p += .05 * vec2(vnoise(p * 1.3 + 2.), vnoise(p * 1.3 + 9.));
  for (int i = 0; i < 18; i++) { vec2 k = uWave[i].xy; float a = dot(p, k) + uWave[i].z, c = cos(a) * uWave[i].w, m = -sin(a) * uWave[i].w; slope += k * c; curve += vec3(k.x * k.x, k.y * k.y, k.x * k.y) * m; }
  slope *= uAmp; curve *= uAmp;
}
vec3 at(vec3 o, vec3 d, float z){ return o + d * ((z - o.z) / d.z); }
const float LIQ = .24;
// The sheet never lies quite flat: the edges lift, one corner more than the rest
float sheetZ(vec2 q){ vec2 u = q / uP; return .035 + .040 * u.x * u.x * u.x * u.x + .034 * u.y * u.y * u.y * u.y + .055 * pow(clamp((u.x + u.y) * .5, 0., 1.), 3.) + .030 * pow(clamp((-u.x + u.y * .4) * .7, 0., 1.), 3.) + .012 * (vnoise(q * 1.6 + 4.) - .5); }
const vec3 LAMP = vec3(-1.9, 2.4, 4.4);
float pool(vec3 p){ vec3 l = LAMP - p; float d2 = dot(l, l); float red = 25. / d2 * l.z / sqrt(d2); return mix(.10 + 1.05 * red * red, .90 + .14 * red, uLight); }
// What the surface mirrors: a dark room, the safelight on its shelf, and strip lights once they are switched on
vec3 room(vec3 r){
  vec2 c = r.xy / max(r.z, .08) * 5.6; vec3 o = vec3(0);
  vec2 a = c - vec2(-.80, 3.35); float ca = .966, sa = .259; a = vec2(ca * a.x + sa * a.y, -sa * a.x + ca * a.y);
  float lampBox = 1. - smoothstep(-.10, .20, box(a, vec2(.50, .15), .12)); o += vec3(1.0, .11, .035) * (lampBox * lampBox * (10. + 34. * exp(-dot(a * vec2(1., 1.7), a * vec2(1., 1.7)) * 5.)) + 7.5 * exp(-length(a * vec2(1., 1.3)) * 1.15)) * (1. - uLight * .8);
  vec2 e = c - vec2(1.25, 1.05); o += vec3(1.0, .13, .04) * 7. * (1. - smoothstep(0., .06, box(e, vec2(.20, .12), .06))) * (1. - uLight);      // the light by the door
  for (int i = 0; i < 2; i++) { vec2 t = c - vec2(-1.3 + float(i) * 4.6, 3.02 + .9 * float(i)); t = vec2(.94 * t.x + .34 * t.y, -.34 * t.x + .94 * t.y); o += uLight * vec3(1., .985, .94) * (22. * (1. - smoothstep(0., .05, box(t, vec2(2.0, .07), .06))) + 1.1 * exp(-abs(t.y) * .8)); }
  o += mix(vec3(.30, .030, .010), vec3(.14, .14, .135), uLight) * (.55 + .45 * vnoise(c * .35 + 3.)); // the ceiling
  return o;
}
void main(){
  vec2 f = (gl_FragCoord.xy - .5 * uRes) / uRes.y * 2.;
  if (uStill > .5) { vec2 q = f * uP.y * vec2(uRes.y / uRes.x * uP.x / uP.y, 1.); vec4 c = printAt(clamp(q, -uP, uP), 2. * uP.y / uRes.y); outColour = vec4(enc(c.rgb * 1.04), 1); return; }
  vec3 rd = normalize(uFwd * uFocal + uRight * f.x + uUp * f.y), o = uCam; float px = 2. * length(o) / (uFocal * uRes.y) * 1.05;
  bool alone = uBack != 0;
  vec3 pl = at(o, rd, LIQ); vec2 sl; vec3 cu; waves(pl.xy, sl, cu); vec3 n = normalize(vec3(-sl, 1.)), rr = refract(rd, normalize(vec3(-sl * 2.4, 1.)), .752);
  // follow the bent ray down to the sheet
  vec3 hit = at(pl, rr, .05); vec2 q = vec2(0), rel; for (int i = 0; i < 3; i++) { rel = hit.xy - uPC.xy; q = vec2(dot(rel, uTurn), dot(rel, vec2(-uTurn.y, uTurn.x))); hit = at(pl, rr, min(sheetZ(q) + uPC.z, LIQ - .02)); }
  float focus = abs(hit.y - uP.y * .12) * .62 + .0, blur = px * (1. + focus * focus * 9. * uRes.y / 1920.);   // a close lens keeps only a band sharp
  vec4 sheet = printAt(q, blur);
  vec2 e = vec2(.03, 0.); vec3 pn = normalize(vec3(sheetZ(q - e.xy) - sheetZ(q + e.xy), sheetZ(q - e.yx) - sheetZ(q + e.yx), .06));
  vec3 toL = normalize(LAMP - hit); float tilt = dot(pn, toL) / toL.z;
  vec2 s2; vec3 c2; waves(hit.xy + toL.xy / toL.z * (LIQ - hit.z), s2, c2); float d = (LIQ - hit.z) * .25 * 8., focusing = 1. / max(abs((1. + d * c2.x) * (1. + d * c2.y) - d * d * c2.z * c2.z), .35);
  float light = pool(hit), net = mix(1., clamp(focusing, .55, 2.4), mix(.55, .45, uLight) * (.5 + .5 * uChem));
  vec3 lit = sheet.rgb * light * lamp() * mix(1., tilt, 1.5) * net;
  float inEdge = -box(q, uP, .008); lit *= 1. + .35 * smoothstep(.012, .0, inEdge) * step(0., inEdge);
  // the tray's floor: old white plastic, scratched and stained
  vec3 pf = at(pl, rr, 0.), fl; { float wear = fbm(pf.xy * 2.4 + 6.), stain = smoothstep(.50, .74, fbm(pf.xy * 1.3 + 40.)), a = pf.x * .8 + pf.y * .6, b = -pf.x * .6 + pf.y * .8, scr = smoothstep(.93, .985, vnoise(vec2(a * 70., b * 1.6))) + .7 * smoothstep(.95, .99, vnoise(vec2(b * 90. + 7., a * 1.1)));
    fl = vec3(.44, .42, .37) * (.80 + .38 * wear) * mix(vec3(1), vec3(.72, .58, .42), stain * .7) * (1. - .22 * scr) * (.985 + .03 * hash(floor(pf.xy * 420.)));
    vec3 l2 = normalize(LAMP - pf); vec2 drop_ = pf.xy + l2.xy / l2.z * .09 - uPC.xy; vec2 qs = vec2(dot(drop_, uTurn), dot(drop_, vec2(-uTurn.y, uTurn.x))); float high = sheetZ(clamp(qs, -uP, uP)); float sh = smoothstep(-.03 - high * .5, .05 + high * 1.3, box(qs, uP, .02));
    vec2 qc = pf.xy - uPC.xy; qc = vec2(dot(qc, uTurn), dot(qc, vec2(-uTurn.y, uTurn.x))); sh *= mix(.45, 1., smoothstep(0., .06, box(qc, uP, .01)));
    fl *= pool(pf) * lamp() * mix(1., clamp(focusing, .6, 2.), .4) * mix(.20, 1., sh); }
  vec3 col = mix(fl, lit, sheet.a);
  // developer: a faint tea colour that thickens where it has been stirred
  float swirl = fbm(pl.xy * 1.2 + vec2(fbm(pl.xy * 1.6 + uSwirl * .3), -uSwirl * .16) * 1.7); col *= mix(vec3(1), mix(vec3(.86, .74, .60), vec3(.97, .94, .86), uLight), (.35 + .65 * smoothstep(.40, .72, swirl)) * (.35 + .5 * uChem));
  // the surface itself
  vec3 rf = reflect(rd, n); float cosI = max(dot(-rd, n), 0.), fr = .0204 + .9796 * pow(1. - cosI, 5.); vec3 mir = room(rf) * fr; float glare = max(mir.r, max(mir.g, mir.b));
  // small bubbles gather in loose groups and ride the surface
  float bub = 0.; vec3 bcol = vec3(0); for (int i = 0; i < 2; i++) { float sc = 9. + 8. * float(i); vec2 bp = (pl.xy + vec2(.03, .02) * uSwirl * .12 + sl * .3) * sc + float(i) * 17.; vec2 id = floor(bp); float crowd = smoothstep(.60, .78, fbm(id / sc * 1.3 + 70.)) * smoothstep(.55, 1., max(abs(id.x - float(i) * 17.) / sc / uP.x, abs(id.y - float(i) * 17.) / sc / uP.y)); float has = step(1. - .55 * crowd * uChem, hash(id + 12.)), rad = (.10 + .22 * hash(id + 2.)); vec2 bo = (fract(bp) - .5 - .45 * (vec2(hash(id), hash(id + 5.)) - .5)) / rad; float r = length(bo), in_ = has * (1. - smoothstep(.90, 1.08, r));
    if (in_ > 0.) { vec3 bn = normalize(vec3(bo, sqrt(max(.02, 1. - r * r)))); vec3 br = reflect(rd, bn); float rim = pow(clamp(r, 0., 1.), 5.); vec3 spec = room(br) * .05 + lamp() * .9 * (1. - smoothstep(.05, .20, length(bo - vec2(-.42, .48)))) + lamp() * .25 * (1. - smoothstep(.05, .28, length(bo - vec2(.40, -.46)))); bcol = mix(bcol, spec + lamp() * rim * .16, in_); bub = max(bub, in_ * (.25 + .35 * rim)); } }
  float cover = alone ? sheet.a : 1.;
  col = col * (1. - bub) + mir * (1. - .5 * bub) + bcol * step(.001, bub);
  col *= uExpose;
  // through a camera: highlights spill, the corners fall off, the shadows are never quite clean
  float over = max(col.r - .62, 0.); col.g += over * mix(.15, .0, uLight); col.b += over * mix(.03, .0, uLight);
  if (!alone) { float v = dot(f * vec2(.9, .62), f * vec2(.9, .62)); col *= 1. - .42 * smoothstep(.12, 1.5, v); }
  vec3 shown = enc(col); float seed = hash(vec2(uTick, 5.)) * 60.; vec2 gp = gl_FragCoord.xy * 1920. / uRes.y / 1.6; float gr = vnoise(gp + seed) + vnoise(gp * .53 + seed * 1.7) - 1.; shown += gr * .050 * (1. - .55 * dot(shown, vec3(.4, .4, .2))) * (.35 + uGrain * .9) * vec3(1., .8, .8) * smoothstep(0., .12, uExpose);
  if (alone) { vec3 bg = uBackColour; if (uBack == 1) bg = texture(uBackPic, vec2(gl_FragCoord.x / uRes.x, 1. - gl_FragCoord.y / uRes.y)).rgb;
    if (uShadow > 0.) { vec2 qs = q + vec2(.05, -.0) * 0. + vec2(-.045, .07); bg *= 1. - .42 * (1. - smoothstep(-.03, .14, box(qs, uP, .02))); }
    shown = mix(bg, clamp(shown, 0., 1.), cover); }
  outColour = vec4(clamp(shown, 0., 1.), 1);
}`;

const START = { style: 0, speed: 1, length: 12, hold: 2.5, emerge: 50, chem: 40, grain: 30, move: 50, lights: true, loop: true, back: 'room', size: 'Reels 9:16', paper: 'Portrait 2:3', print: 108, res: '1080p', fps: 30, border: true };
const [S, save] = settings('jellyroll-darkroom-2', START);
if (!STYLES[S.style]) S.style = 0; if (!SIZES[S.size]) S.size = START.size; if (!(S.paper in PAPERS)) S.paper = START.paper; if (S.back === 'picture' || !/^(room|#[0-9a-f]{6})$/i.test(S.back)) S.back = 'room';
shell({ here: 'Darkroom', about: 'A photo developing under liquid', drop: 'Your photo goes into the tray.' });
let plate, photo = null, sample = true, backPic = null, stamp = 0;
const crop = { zoom: 1, x: 50, y: 50 }, stills = {};

const aspect = () => PAPERS[S.paper] || clamp(photo.width / photo.height, .5, 2);
const half = () => { const a = aspect(), k = Math.sqrt(a); return [k, 1 / k]; };
let printed = '';
function print() { // the framed photo, as a texture
  const key = [stamp, crop.zoom, crop.x, crop.y, S.paper].join(); if (key === printed) return; printed = key;
  const [x, y] = half(), a = (x - EDGE) / (y - EDGE), long = Math.min(3000, Math.max(1200, Math.max(photo.width, photo.height)), plate.gl.getParameter(plate.gl.MAX_TEXTURE_SIZE)), w = Math.round(a > 1 ? long : long * a), h = Math.round(w / a);
  plate.picture('uPhoto', framed(photo, crop, w, h), true); plate.texH = h;
}

/* ---------- time ---------- */
const plan0 = () => { const wait = .9, lights = S.lights ? .9 : 0, out = S.loop ? 1 : 0; return { wait, lights, out, fixed: wait + lights + out }; };
const length = () => Math.max(S.length, S.hold + plan0().fixed + 1.5);
function plan() { const p = plan0(), L = length(); return { ...p, L, from: p.wait, to: L - S.hold - p.out - p.lights }; }
// Tube lights stutter once before they catch
const strike = u => u < 0 ? 0 : u < .05 ? .45 : u < .17 ? .03 : u < .22 ? .6 : u < .30 ? .25 : mix(.55, 1, smooth(clamp((u - .30) / .5, 0, 1)));

// The sheet is already under the developer when the video opens. Everything after that is the picture arriving
function sceneAt(t) {
  const p = plan(), L = p.L, move = S.move / 100, dev = clamp((t - p.from) / (p.to - p.from) * S.speed, 0, 1) ** 1.3, end = L - p.out;
  const light = S.lights ? strike(t - p.to) * (p.out ? 1 - smooth(clamp((t - end) / .12, 0, 1)) : 1) : 0; // lights off, dark, and the next sheet goes in
  const expose = smooth(clamp((t + .02) / .8, 0, 1)) * (p.out ? 1 - smooth(clamp((t - end) / .55, 0, 1)) : 1);
  const calm = 1 - smooth(clamp((t - p.to + .8) / 2.4, 0, 1)), rock = (.62 + .38 * wob(t, L, .42, 3)) * (.14 + .86 * calm), sway = move * (.12 + .88 * calm), a = .022 + .020 * sway * wob(t, L, .23, 3), waves = [];
  for (let i = 0; i < 18; i++) { // speed follows the real rule for shallow water, a little slowed
    const k = 1.7 * 1.215 ** i, dir = rand(i * 3 + 2) * Math.PI, hz = Math.sqrt(98 * k * Math.tanh(k * .19)) / (2 * Math.PI) * .29, n = Math.max(1, Math.round(hz * L)), sign = i % 2 ? 1 : -1;
    waves.push(Math.cos(dir) * k, Math.sin(dir) * k, 2 * Math.PI * (sign * n * t / L + rand(i + 20)), .034 * k ** -1.40 * (k > 22 ? .7 : 1));
  }
  return { uDev: dev, uLight: light, uExpose: expose, uPC: [.045 * sway * wob(t, L, .27, 1), .040 * sway * wob(t, L, .34, 2), .010 * sway * wob(t, L, .42, 4)], uTurn: [Math.cos(a), Math.sin(a)], uWave: waves, uAmp: rock * (.35 + 1.0 * move), uSlosh: [.010 * wob(t, L, .42, 6), .016 * wob(t, L, .42, 7)], uSwirl: 6 * Math.sin(2 * Math.PI * t / L), uTick: Math.floor(t * 24 + 1e-4) % 997,
    push: 1 + .05 * smooth(clamp(t / end, 0, 1)) };
}
function camera(w, h, push) { // a macro lens leaning over the sheet
  const cam = [.08, -2.35, 6.5], len = Math.hypot(...cam), fwd = cam.map(v => -v / len), r = [-fwd[1], fwd[0], 0], rl = Math.hypot(...r), right = r.map(v => -v / rl), up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]], [px, py] = half(), ar = w / h; let ex = 0, ey = 0;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; for (const x of [-px, px]) for (const y of [-py, py]) { const d = [x - cam[0], y - cam[1], -cam[2]], z = dot(d, fwd); ex = Math.max(ex, Math.abs(dot(d, right) / z)); ey = Math.max(ey, Math.abs(dot(d, up) / z)); }
  return { uCam: cam, uFwd: fwd, uRight: right, uUp: up, uFocal: push * S.print / 100 * Math.min(ar / ex, 1 / ey) };
}
const looks = (style = S.style, o = S) => ({ uStyle: style, uEmerge: o.emerge / 100, uChem: o.chem / 100, uGrain: o.grain / 100 });
function draw(t) {
  print(); const { width: w, height: h } = plate.canvas, { push, ...now } = sceneAt(t), [px, py] = half(), pic = S.back === 'picture' && backPic;
  if (pic) { const key = [w, h, backPic.id].join(); if (plate.backKey !== key) { plate.backKey = key; const c = canvasOf(w, h); cover(c.getContext('2d'), backPic.c, w, h); plate.picture('uBackPic', c); } } else if (!plate.uBackPic) plate.picture('uBackPic', canvasOf(1, 1));
  plate.draw({ uRes: [w, h], uP: [px, py], uTexH: plate.texH, uStill: 0, uBack: S.back === 'room' ? 0 : pic ? 1 : 2, uBackColour: S.back[0] === '#' ? rgb(S.back) : [0, 0, 0], uShadow: S.back === GREEN ? 0 : 1, ...looks(), ...camera(w, h, push), ...now });
}
// The finished print, flat and in white light
function still(w, h, style, border, o = S) { print(); const [px, py] = half(); plate.size(w, h); if (!plate.uBackPic) plate.picture('uBackPic', canvasOf(1, 1)); plate.draw({ uRes: [w, h], uP: [px, py], uTexH: plate.texH, uDev: 1, uStill: 1, ...looks(style, o), uSwirl: 0 }); }
function styleTile(i) {
  const key = printed + i; if (stills[i]?.key === key) return stills[i].c;
  const [x, y] = half(), k = 200 / Math.max(x, y), c = canvasOf(200, 200), g = c.getContext('2d'); still(Math.round(x * k), Math.round(y * k), i, true, STYLE_START[i]);
  g.fillStyle = '#d9d0c0'; g.fillRect(0, 0, 200, 200); g.drawImage(plate.canvas, 100 - x * k / 2 + 6, 100 - y * k / 2 + 6, x * k - 12, y * k - 12); stills[i] = { key, c }; Clock.redraw(); return c;
}
const copyOf = c => { const d = canvasOf(c.width, c.height); d.getContext('2d').drawImage(c, 0, 0); return d; };

/* ---------- photo ---------- */
async function use(files) {
  if (!files.length) return; toast('Opening your photo'); const [c] = await readPhotos(files.slice(0, 1), Math.min(4096, plate.gl.getParameter(plate.gl.MAX_TEXTURE_SIZE))); if (!c) return;
  $('toast').classList.remove('on'); place(c, false); if (files.length > 1) toast('Darkroom develops one photo at a time, so only the first was used.');
}
function place(c, isSample) { if (photo) photo.width = photo.height = 1; photo = c; sample = isSample; stamp++; Object.assign(crop, { zoom: 1, x: 50, y: 50 }); print(); Tools.render(); Clock.t = 0; Clock.play(true); }
const loadSample = async () => place(await samplePhoto('dome', 'peaks', 3), true);
async function saveStill(type) {
  if (Video.busy) return; const [x, y] = half(), max = Math.min(3000, Math.max(1600, photo.width, photo.height), plate.gl.getParameter(plate.gl.MAX_RENDERBUFFER_SIZE)), k = max / Math.max(x, y), e = S.border ? 0 : EDGE + .004;
  try {
    const w = Math.round((x - e) * k), h = Math.round((y - e) * k), keep = canvasOf(w, h); still(Math.round(x * k), Math.round(y * k), S.style, true); if (plate.canvas.width !== Math.round(x * k)) throw new Error('memory');
    keep.getContext('2d').drawImage(plate.canvas, (w - plate.canvas.width) / 2, (h - plate.canvas.height) / 2); Clock.redraw();
    const blob = await new Promise(r => keep.toBlob(r, type, .94)); if (!blob) throw new Error('memory'); showPicture(blob, `jellyroll-print.${type === 'image/png' ? 'png' : 'jpg'}`, `Your print, ${w} × ${h}`);
  } catch (e) { console.error(e); Clock.redraw(); toast('Couldn’t save the print. Your device may be low on memory.'); }
}

/* ---------- panel ---------- */
const touch = () => { save(); Clock.redraw(); }, pct = (label, key) => slider(label, () => S[key], v => { S[key] = v; touch(); }, 0, 100);
const reset = keys => { for (const k of keys) S[k] = START[k]; touch(); Tools.render(); };
const check = (label, key) => { const i = el('input', { type: 'checkbox', checked: S[key], onchange: () => { S[key] = i.checked; touch(); Tools.render(); } }); return el('label', { className: 'check' }, i, label); };
const PARTS = {
  Photo: () => [(() => { const k = 640 / Math.max(photo.width, photo.height); const c = framed(photo, { zoom: 1, x: 50, y: 50 }, Math.round(photo.width * k), Math.round(photo.height * k)); c.className = 'photo'; return c; })(),
    row('', button(sample ? 'Choose a photo' : 'Replace photo', () => $('photos').click(), undefined, 'main'), !sample && button('Remove photo', loadSample)),
    note(sample ? 'This is a sample. Choose a photo or drop one anywhere on the page. It stays on this device.' : 'Your photo stays on this device.'),
    pickOf('Paper', Object.keys(PAPERS).map(k => [k, k]), S.paper, v => { S.paper = v; touch(); }), framing(crop, () => Clock.redraw())],
  Style: () => [tilesOf('Developing style', STYLES, STYLES[S.style], n => copyOf(styleTile(STYLES.indexOf(n))), n => { S.style = STYLES.indexOf(n); Object.assign(S, STYLE_START[S.style]); touch(); Clock.t = 0; Clock.play(true); }), note(STYLE_NOTES[S.style]),
    group('Chemistry', pct('Uneven start', 'emerge'), pct('Chemical texture', 'chem'), pct('Grain', 'grain'), pct('Paper movement', 'move')), row('', button('Undo changes', () => { Object.assign(S, STYLE_START[S.style], { move: START.move }); touch(); Tools.render(); }))],
  Timing: () => { const p = plan(); return [group('Length', slider('Whole video', () => S.length, v => { S.length = v; touch(); }, 5, 30, .5, seconds), slider('Developing speed', () => S.speed, v => { S.speed = v; touch(); }, 1, 3, .1, v => v.toFixed(1) + '×'), slider('Hold at the end', () => S.hold, v => { S.hold = v; touch(); }, .5, 10, .5, seconds)),
    note(p.L > S.length + .01 ? `With this hold, the shortest it can be is ${p.L.toFixed(1)} seconds.` : 'A faster speed brings the picture up sooner and leaves it in the tray for longer.'), check('Turn the lights on at the end', 'lights'),
    pickOf('When it ends', [[true, 'Loop'], [false, 'Play once']], S.loop, v => { S.loop = v; touch(); }), note(S.loop ? 'The lights go out at the end and come back on a blank sheet, so the loop has no jump.' : 'Stops on the finished photo.'), row('', button('Undo changes', () => reset(['length', 'speed', 'hold', 'lights', 'loop'])))]; },
  Scene: () => [...backdropParts(S, [['room', 'Darkroom']], backPic, touch), pickOf('Video shape', Object.keys(SIZES).map(k => [k, SIZE_NAMES[k]]), S.size, v => { S.size = v; touch(); }, shapeIcon), group('Print', slider('Print size', () => S.print, v => { S.print = v; touch(); }, 60, 160)), row('', button('Start over', () => { Object.assign(S, clone(START)); Object.assign(crop, { zoom: 1, x: 50, y: 50 }); touch(); Tools.render(); }))],
  Export: () => { const [w, h] = sizeOf(S.size, 1080); return [pickOf('Frames a second', [24, 30, 60].map(n => [n, String(n)]), S.fps, v => { S.fps = v; save(); }),
    el('div', { className: 'docket' }, el('dl', {}, ...[['Size', `${w} × ${h}`], ['Length', seconds(plan().L)], ['File', 'MP4'], ['Behind it', S.back === GREEN ? 'Green screen' : S.back === 'room' ? 'Darkroom' : S.back[0] === '#' ? 'Colour' : 'Your picture']].map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b })))), button('Make video', make, undefined, 'main')),
    group('Finished print', note('Save only the photo as it looks at the end, without the tray.'), check('Keep the white border', 'border'), row('', button('Save as PNG', () => saveStill('image/png')), button('Save as JPG', () => saveStill('image/jpeg'))))]; },
};
const ICONS = { Photo: '<path d="M4 4h16v16H4zM4 15l5-5 5 5 2-2 4 4"/>', Style: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7 15h10"/>', Timing: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>', Scene: '<path d="M3 8h18l-2 11H5zM6 8l2-4h8l2 4"/>', Export: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>' };
function make() { const [w, h] = sizeOf(S.size, 1080); Video.make({ w, h, fps: S.fps, length: length(), plate, draw, name: 'jellyroll-darkroom' }); }

(async () => { try {
  plate = new Plate($('view'), SHADER); photo = await samplePhoto('dome', 'peaks', 3); print();
  Tools.start(PARTS, ICONS); videoDialog(); $('export').onclick = make;
  picker('photos', use); picker('backfile', async f => { const [c] = await readPhotos(f.slice(0, 1), 2560); if (c) { backPic = { c, id: ++stamp }; printed = ''; S.back = 'picture'; Clock.redraw(); Tools.render(); } }); dropZone(use);
  Clock.start({ length, loops: () => S.loop, rest: () => plan().L - plan().out - .1, frame: t => { fitStage(S.size, plate); draw(t); } });
} catch (e) { console.error(e); noGraphics(); } })();
