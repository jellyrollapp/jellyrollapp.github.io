// Shared by Photo Booth and Vintage Portraits: a photographic print as a physical object.
// The "lab" makes the print's face (tone, paper, borders, age, ink). The "table" lights that sheet, with its curl and thickness, on a surface.
// Everything is drawn into the picture itself, so what is saved is what is shown. Uses kit.js, media.js and motion.js.
'use strict';

const OUTLINE = `
uniform vec2 uP; uniform float uInch, uRound, uWear; uniform int uShape, uEdge;
float oval(vec2 q, vec2 h){ float k = length(q / h), g = length(q / (h * h)); return k * (k - 1.) / max(g, 1e-4); }
// Where the paper stops. Knives leave a nearly true line, handling takes the corners first, and deckle shears leave a wave
float outline(vec2 q, vec2 h, float r, float wear, int edge, int shape){
  float d = shape == 1 ? oval(q, h) : box(q, h, r); vec2 s = q / uInch;
  if (edge == 1 && shape == 0) { float along = h.x - abs(q.x) < h.y - abs(q.y) ? s.y : s.x; d += uInch * (.017 + .017 * sin(along * 41. + 2.6 * vnoise(vec2(along * 5., 3.))) + .010 * vnoise(vec2(along * 26., 9.))); }
  vec2 u = abs(q) / h; float corner = shape == 1 ? 0. : smoothstep(1.72, 2., u.x + u.y);
  d += uInch * (.0018 * (vnoise(s * 24.) - .5) + wear * (.007 * (vnoise(s * 21.) - .35) + .016 * smoothstep(.66, .88, vnoise(s * 5.3 + 11.)) + .036 * corner * (.35 + vnoise(s * 11. + 5.))));
  return d;
}
// Rust-coloured damp spots: round, small, soft, more in some places than in others
float foxing(vec2 s, float seed){ float f = 0.; for (int k = 0; k < 2; k++) { vec2 g = s * (k == 0 ? 2.1 : 5.2) + seed + float(k) * 17.; vec2 c = floor(g); for (int i = 0; i < 9; i++) { vec2 o = c + vec2(i % 3 - 1, i / 3 - 1); float h = hash(o + 3.1); if (h > .34) continue; vec2 a = o + vec2(hash(o + 7.7), hash(o + 1.9)); float R = mix(.05, .24, hash(o + 5.3) * hash(o + 8.1)), l = length(g - a) * (1. + .35 * (vnoise(g * 5.) - .5)); f += (1. - smoothstep(R * .2, R, l)) * (.35 + .65 * hash(o + 2.2)) * smoothstep(.35, .62, vnoise(c * .37 + seed)); } } return min(f, 1.); }
float edgeOf(float d, float px){ return clamp(.5 - d / px, 0., 1.); }
vec3 lin(vec3 c){ return pow(max(c, 0.), vec3(2.2)); }
vec3 enc(vec3 c){ c = max(c, 0.); c = mix(c, 1. - exp(-(c - .8) / .2) * .2, step(.8, c)); return pow(min(c, 1.), vec3(1. / 2.2)); }
float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }`;

/* ---------- the lab: the face of the print ---------- */
const LAB = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uRes; uniform sampler2D uNeg, uInk, uGlow; uniform vec4 uFrame[8]; uniform vec3 uLevel[8]; uniform int uCount, uStyle, uPaper, uOvalPic; uniform float uNegH, uBlank;
uniform vec3 uPaperColour, uBorderColour; uniform float uGrain, uFade, uColourFade, uYellow, uDust, uScratch, uMarks, uTooth, uContrast, uSeed;
out vec4 outColour;
${KIT_NOISE}
${OUTLINE}
float soft(float x, float k){ return mix(x, x * x * (3. - 2. * x), k); }
float skinOf(vec3 c){ float y = dot(c, vec3(.299, .587, .114)), cb = (c.b - y) * .564, cr = (c.r - y) * .713; float d = length(vec2((cr - .085) / .075, (cb + .065) / .060)); return (1. - smoothstep(.75, 1.35, d)) * smoothstep(.10, .22, y); }
// v: place in the frame, -1 to 1. Each style is its own film, light and print chemistry
vec3 tone(vec3 s, vec3 blur, vec3 wide, vec2 v, vec2 q, out float haze){
  haze = 0.; vec3 ls = lin(s), lb = lin(blur); float r2 = dot(v * vec2(.80, .72) - vec2(0., .10), v * vec2(.80, .72) - vec2(0., .10)), c = uContrast;
  if (uStyle == 0) { // booth paper: direct positive, hard flash, nothing between the lamp and the sitter
    float g = pow(dot(ls, vec3(.18, .62, .20)), .4545); g += (g - pow(dot(lb, vec3(.18, .62, .20)), .4545)) * .30; g = soft(clamp((g - .5) * (1.10 + c * .7) + .53, 0., 1.), .55); g *= 1. - .20 * smoothstep(.45, 1.4, r2); return lin(vec3(.028, .028, .030) + vec3(.972, .970, .962) * g); }
  if (uStyle == 1) { float g = pow(dot(mix(ls, lb, .18), vec3(.20, .58, .22)), .4545); g = clamp((g - .5) * (.86 + c * .7) + .52, 0., 1.); g = mix(.13, .95, soft(g, .35)); g *= 1. - .16 * smoothstep(.4, 1.4, r2); return lin(mix(vec3(.185, .135, .095), vec3(1., .965, .885), smoothstep(.10, .95, g)) * mix(.62, 1., g)); }
  if (uStyle == 2) { vec3 k = pow(mix(ls, lb, .10), vec3(.4545)); float y = dot(k, vec3(.3, .59, .11)); k = mix(vec3(y), k, .88); k = clamp((k - .5) * (.96 + c * .7) + .535, 0., 1.); k = vec3(soft(k.r, .30), soft(k.g, .22), soft(k.b, .05)); k = k * vec3(.90, .865, .78) + vec3(.075, .070, .105); k = mix(k * vec3(.92, 1.03, 1.06), k * vec3(1.05, 1.0, .90), smoothstep(.15, .75, y)); k *= 1. - .16 * smoothstep(.5, 1.4, r2); return lin(k); }
  if (uStyle == 3) { float g = pow(dot(mix(ls, lb, .28), vec3(.24, .56, .20)), .4545); g += .05 * smoothstep(.55, .95, pow(lum(lb), .4545)); g = soft(clamp((g - .5) * (1.0 + c * .7) + .51, 0., 1.), .40); g *= 1. - .46 * smoothstep(.25, 1.25, r2); return lin(mix(vec3(.080, .055, .045), vec3(1., .975, .925), g)); }
  if (uStyle == 4) { vec3 k = pow(ls, vec3(.4545)); k += (k - pow(lb, vec3(.4545))) * .18; float y = dot(k, vec3(.3, .59, .11)); k = mix(vec3(y), k, .96); k = clamp((k - .5) * (1.04 + c * .7) + .515, 0., 1.); return lin(k * .955 + .022); }
  if (uStyle == 5) { // slow glass plate: blind to red, so skin and lips go deeper, with a large north window and a soft portrait lens
    float g = pow(dot(mix(ls, lb, .34), vec3(.10, .50, .40)), .4545); float glow = pow(lum(lin(wide)), .4545); g = g * .94 + .10 * glow * smoothstep(.35, .9, glow); g = soft(clamp((g - .5) * (1.02 + c * .8) + .535, 0., 1.), .35); g *= 1. - .62 * smoothstep(.20, 1.15, r2); g = .055 + .93 * g; haze = .3; return lin(mix(vec3(.115, .092, .076), vec3(1., .982, .945), smoothstep(.04, 1., g)) * mix(.70, 1., g)); }
  if (uStyle == 6) { // a grey print coloured by hand with thin dyes. The dye follows the forms but not the fine detail
    float g = pow(dot(mix(ls, lb, .24), vec3(.20, .55, .25)), .4545); g = soft(clamp((g - .5) * (.92 + c * .8) + .565, 0., 1.), .28); g *= 1. - .34 * smoothstep(.25, 1.25, r2); vec3 grey = mix(vec3(.130, .108, .095), vec3(1., .985, .950), g);
    float brush = vnoise(q / uInch * vec2(9., 5.) + 3.) * .6 + vnoise(q / uInch * vec2(22., 13.) + 8.) * .4, sk = skinOf(wide) * .6 + skinOf(blur) * .4; float yb = dot(blur, vec3(.3, .59, .11)), yw = dot(wide, vec3(.3, .59, .11)); vec3 hue = blur / max(yb, .06); float vivid = length(hue - 1.);
    vec3 cloth = 1. + (hue - 1.) * .60 / (1. + vivid * .85); vec3 skin = vec3(1.13, .965, .83); float rose = clamp(((blur.r - blur.g) / max(yb, .1) - (wide.r - wide.g) / max(yw, .1)) * 2.2, 0., .5) * sk; skin *= mix(vec3(1), vec3(1.10, .86, .86), rose);
    vec3 wall = mix(vec3(.88, .985, .98), vec3(.95, .99, .90), smoothstep(-.6, .8, v.y)); wall = mix(vec3(1.04, .985, .93), wall, smoothstep(.22, .55, yb)); wall = mix(wall, skin, smoothstep(.10, .45, max(skinOf(wide), skinOf(blur)))); /* highlights and hair beside a face keep warm */ vec3 dye = mix(mix(wall, cloth, smoothstep(.10, .42, vivid)), skin, sk * .92); dye = mix(vec3(1), dye, (.76 + .34 * brush) * (1. - .55 * uColourFade)); return lin(clamp(grey * dye, 0., 1.)); }
  if (uStyle == 7) { // a colour print from a family drawer: the cyan dye has gone first
    vec3 k = pow(mix(ls, lb, .22), vec3(.4545)); float y = dot(k, vec3(.3, .59, .11)); k = mix(vec3(y), k, .74); k = clamp((k - .5) * (.82 + c * .8) + .53, 0., 1.); k = k * vec3(.765, .735, .640) + vec3(.205, .150, .125); k = mix(k, k * vec3(1.02, .965, .93), smoothstep(.2, .7, y)); k *= 1. - .10 * smoothstep(.5, 1.4, r2); return lin(k); }
  if (uStyle == 8) { // albumen on a mount: purple-brown, soft towards the corners, thin where time has reached in
    float far = smoothstep(.25, 1.1, r2); float g = pow(dot(mix(ls, mix(lb, lin(wide), .45 * far), .30 + .65 * far), vec3(.06, .46, .48)), .4545); g = soft(clamp((g - .5) * (.94 + c * .8) + .56, 0., 1.), .30); g = mix(g, 1., .0); g *= 1. - .38 * smoothstep(.45, 1.3, r2); g = .13 + .85 * g; vec3 k = mix(vec3(.225, .125, .098), vec3(.665, .490, .355), smoothstep(.08, .58, g)); k = mix(k, vec3(.985, .925, .790), smoothstep(.45, 1., g)); return lin(k); }
  if (uStyle == 9) { // seventies colour with the flash on the camera
    float flash_ = exp(-r2 * 1.15); vec3 k = pow(ls * mix(.50, 1.22, flash_), vec3(.4545)); k += (k - pow(lb * mix(.50, 1.22, flash_), vec3(.4545))) * .22; float y = dot(k, vec3(.3, .59, .11)); k = mix(vec3(y), k, 1.08); k = clamp((k - .5) * (1.12 + c * .8) + .505, 0., 1.); k = vec3(soft(k.r, .48), soft(k.g, .40), soft(k.b, .22)); k = k * vec3(.965, .905, .765) + vec3(.030, .052, .070); k = mix(k * vec3(.96, 1.04, .98), k * vec3(1.035, .985, .865), smoothstep(.12, .70, y)); return lin(k); }
  // fibre paper, printed by somebody who cared
  float g = pow(dot(ls, vec3(.26, .56, .18)), .4545), gb = pow(dot(lb, vec3(.26, .56, .18)), .4545); g += (g - gb) * .55; g = clamp((g - .5) * (1.13 + c * .8) + .485, 0., 1.); g = soft(g, .72); g *= 1. - .34 * smoothstep(.30, 1.3, r2); return lin(vec3(.012, .012, .014) + vec3(.968, .966, .950) * g);
}
float scratch(vec2 s, float n, float amount){ float o = 0.; for (float i = 0.; i < 7.; i++) { if (i >= 7. * amount - .001) break; float a = i * 7.3 + n; vec2 c = (vec2(hash(vec2(a, 1.)), hash(vec2(a, 2.))) * 2. - 1.) * uP / uInch * .9; float th = 1.2 + 1.4 * (hash(vec2(a, 3.)) - .5) + step(.7, hash(vec2(a, 6.))) * 1.3; vec2 d = vec2(cos(th), sin(th)), p = s - c; float along = dot(p, d), off = dot(p, vec2(-d.y, d.x)) + .035 * sin(along * 1.7 + a), len = .25 + 1.1 * hash(vec2(a, 4.)); o = max(o, (1. - smoothstep(.001, .0052, abs(off))) * (1. - smoothstep(len * .6, len, abs(along))) * (.25 + .75 * smoothstep(.20, .75, vnoise(vec2(along * 6., a))))); } return o; }
void main(){
  vec2 uv = gl_FragCoord.xy / uRes, q = (uv * 2. - 1.) * uP, s = q / uInch; float px = 2. * uP.y / uRes.y; vec2 tx = vec2(uv.x, 1. - uv.y);
  float side = -outline(q, uP, uRound, 0., uEdge, uShape) / uInch;
  // the sheet before anything is printed on it
  float fib = vnoise(s * vec2(70., 34.)) * .5 + vnoise(s * vec2(30., 88.) + 9.) * .5, cloud = fbm(s * 1.15 + uSeed); vec3 age = mix(vec3(1), vec3(.93, .80, .56), clamp(uYellow * (.42 + .75 * (1. - smoothstep(0., .75, side + (cloud - .5) * .55)) + .30 * (cloud - .5)), 0., 1.));
  if (uPaper == 3 || uPaper == 4) { float fox = foxing(s, 40. + uSeed); age *= mix(vec3(1), vec3(.80, .62, .42), fox * .75 * clamp(uYellow * 1.6, 0., 1.)); age *= 1. - .10 * uYellow * smoothstep(.45, .75, fbm(s * 2.3 + 7.)); }
  vec3 sheet = lin(uPaperColour) * .90 * age * (.988 + .024 * fib), col = lin(uBorderColour) * .90 * mix(vec3(1), age, .5 + .5 * lum(uBorderColour)) * (.988 + .024 * fib);
  // which picture is here
  vec4 fr = vec4(0); vec3 lv = vec3(0, 1, 1); float in_ = 0.; vec2 v = vec2(0);
  for (int i = 0; i < uCount; i++) { vec2 p = q - uFrame[i].xy; float d = uOvalPic == 1 ? oval(p, uFrame[i].zw) : box(p, uFrame[i].zw, .012 * uInch); d += uInch * .0035 * uMarks * (vnoise(s * 34.) - .5); float a = edgeOf(d, px * 1.4); if (a > in_) { in_ = a; fr = uFrame[i]; lv = uLevel[i]; v = p / fr.zw; } }
  if (in_ > 0. && uBlank < .5) {
    float inchPx = uNegH / (2. * uP.y) * uInch, lod = max(0., log2(px * uNegH / (2. * uP.y))); vec4 a = textureLod(uNeg, tx, lod), b = textureLod(uNeg, tx, max(lod, log2(inchPx * .035))), w = textureLod(uNeg, tx, max(lod, log2(inchPx * .16)));
    vec3 n = a.rgb / max(a.a, .02), bl = b.rgb / max(b.a, .02), wd = w.rgb / max(w.a, .02);
    n = clamp((n - lv.x) / (lv.y - lv.x), 0., 1.); bl = clamp((bl - lv.x) / (lv.y - lv.x), 0., 1.); wd = clamp((wd - lv.x) / (lv.y - lv.x), 0., 1.); n = pow(n, vec3(lv.z)); bl = pow(bl, vec3(lv.z)); wd = pow(wd, vec3(lv.z));
    float haze; vec3 t = tone(n, bl, wd, v, q, haze);
    vec4 glow = texture(uGlow, tx); t = 1. - (1. - t) * (1. - lin(glow.rgb)); t = mix(t, lin(mix(vec3(.98, .36, .06), vec3(1., .66, .30), 1. - smoothstep(.1, .6, lum(t)))), smoothstep(.60, .95, glow.r * step(.001, glow.a)) * .92);
    float lvl = pow(lum(t), .4545), cell = 310.; vec2 gp = s * cell; float gr = (hash(floor(gp) + uSeed) + hash(floor(gp * .57 + 40.)) + vnoise(gp * .8) + 1.3 * vnoise(gp * .36 + 8.) - 2.15) * .5; bool dyes = uStyle == 2 || uStyle == 4 || uStyle == 7 || uStyle == 9; vec3 gc = dyes ? mix(vec3(gr), vec3(vnoise(gp * .5 + 1.), vnoise(gp * .5 + 51.), vnoise(gp * .5 + 91.)) - .5, .45) : vec3(gr); t *= exp(gc * uGrain * 1.15 * (1. - .65 * abs(2. * lvl - 1.)));
    // fading: shadows thin out towards brown, colour goes one dye at a time
    vec3 e = pow(t, vec3(.4545)); if (dyes) { float y = dot(e, vec3(.3, .59, .11)); e = mix(e, vec3(y) * vec3(1.10, .985, .86) + vec3(.02, .0, .0), uColourFade * .72); } float reach = uFade * (.72 + .55 * smoothstep(.9, 0., side) + .5 * (cloud - .5)); e = mix(e, vec3(.46, .36, .27) + e * .56, clamp(reach, 0., 1.) * .62 * (dyes ? .85 : 1.)); t = lin(e);
    t *= 1. + uMarks * .13 * (fbm(s * vec2(.7, 1.6) + 20. + uSeed) - .5); // developer that did not reach everywhere at once
    col = mix(col, min(t, 1.) * sheet / .90 * .93, in_);
  } else if (in_ > 0.) col = mix(col, sheet, in_);
  // ink goes on last and sinks in a little
  vec4 ink = texture(uInk, tx); if (uBlank < .5) col = mix(col, lin(ink.rgb / max(ink.a, .003)) , ink.a * (.90 + .16 * (fib - .5)));
  // what handling leaves behind
  if (uBlank < .5) {
    vec3 core = vec3(.80, .755, .66) * mix(vec3(1), age, .6); float sc = scratch(s, uSeed + 3., uScratch); col = mix(col, core * .94, sc * .62);
    float specks = 0.; for (int i = 0; i < 2; i++) { vec2 g = s * (5. + 9. * float(i)) + float(i) * 13. + uSeed; vec2 id = floor(g); float has = step(1. - .42 * uDust, hash(id + 4.)); vec2 o = fract(g) - .5 - .55 * (vec2(hash(id), hash(id + 7.)) - .5); float th = hash(id + 2.) * 3.14; o = vec2(cos(th) * o.x + sin(th) * o.y, -sin(th) * o.x + cos(th) * o.y) * vec2(1., 1. + 2.4 * hash(id + 9.)); specks = max(specks, has * (1. - smoothstep(.022, .050, length(o) - .025 * hash(id + 5.)))); } col = mix(col, mix(core, vec3(.10, .085, .07), step(.62, hash(floor(s * 5.)))), specks * .62);
    float hair = 0.; for (float i = 0.; i < 3.; i++) { if (i >= uDust * 3.4 - .5) break; float a = i * 5.1 + uSeed + 60.; vec2 c = (vec2(hash(vec2(a, 1.)), hash(vec2(a, 2.))) * 1.7 - .85) * uP / uInch, p = s - c; float R = .10 + .16 * hash(vec2(a, 3.)), an = atan(p.y, p.x); hair = max(hair, (1. - smoothstep(.0015, .005, abs(length(p * vec2(1., 1.4)) - R))) * smoothstep(.2, .5, sin(an * .5 + a))); } col = mix(col, core, hair * .5);
    float rub = (1. - smoothstep(.0, .055 + .10 * uWear, side + .05 * (vnoise(s * 9.) - .5))) * smoothstep(.30, .72, vnoise(s * 17.) * .6 + vnoise(s * 46.) * .4 + .35 * uWear * (1. - smoothstep(0., .05, side))) ; col = mix(col, core, clamp(rub * uWear * 1.25 * mix(.35 + .65 * uWear, 1., smoothstep(.05, .5, lum(col))), 0., .92));
    if (uWear > .45 && uShape == 0) { vec2 cn = vec2(uP.x, -uP.y) / uInch; float fold = abs(dot(s - cn, normalize(vec2(-1., .82))) - (.34 + .12 * hash(vec2(uSeed, 8.))) - .012 * (vnoise(s * 14.) - .5)); col = mix(col, core, (uWear - .45) * 1.5 * (1. - smoothstep(.002, .012, fold)) * smoothstep(.25, .6, vnoise(s * 22.))); }
    if (uStyle == 10) { float mirr = uFade * (1. - smoothstep(0., .5, side + .25 * (cloud - .5))); col = mix(col, vec3(.40, .44, .52), mirr * .30 * (1. - pow(lum(col), .4545))); } // silver drifts to the surface at the edges of old prints
  }
  outColour = vec4(enc(col), 1.);
}`;

/* ---------- the table: the sheet as an object under a window ---------- */
const TABLE = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uRes; uniform vec3 uCam, uRight, uUp, uFwd; uniform float uFocal;
uniform sampler2D uFace, uBare, uCard, uTop, uBackPic; uniform vec2 uO, uOpen; uniform float uFaceH;
uniform vec3 uPos; uniform vec2 uTurn, uTilt; uniform vec4 uCurl; uniform float uThick, uGloss, uTooth, uShadow, uWarm;
uniform int uSkin, uMount, uTopKind, uBack, uFlat, uCorners, uRoundMount; uniform vec3 uCardColour, uBackColour, uCloth; uniform float uCardWear;
uniform float uDev, uWet, uTick, uFilm, uExpose, uLeak, uLeakAt, uHide, uGrainCam; uniform vec2 uWin; uniform vec4 uPic, uWho; uniform vec2 uAt; uniform vec4 uLive; uniform vec2 uDeep;
out vec4 outColour;
${KIT_NOISE}
${OUTLINE}
uniform vec3 uSun; uniform float uShots[6], uSeen; uniform vec4 uShotAt; // uShotAt: how many, 10 plus the lower edge of the photos when they run across, first edge, step
#define L uSun
vec2 local(vec2 p){ p -= uPos.xy; return vec2(dot(p, uTurn), dot(p, vec2(-uTurn.y, uTurn.x))); }
float rise(vec2 q){ vec2 u = clamp(q / uO, -1.15, 1.15); return uCurl.x * u.y * u.y + uCurl.y * u.x * u.x + uCurl.z * pow(clamp((u.x + u.y) * .5, 0., 1.), 3.) + uCurl.w * pow(clamp((-u.x - u.y * .8) * .55, 0., 1.), 3.) + .10 * (uCurl.x + uCurl.y) * (vnoise(q * 1.7 + 4.) - .5) + dot(q, uTilt); }
vec3 at(vec3 o, vec3 d, float z){ return o + d * ((z - o.z) / d.z); }
float shell(vec2 q){ return uMount == 0 ? outline(q, uO, uRound, uWear, uEdge, uShape) : outline(q, uO, uRoundMount == 1 ? .10 * uInch : .012 * uInch, uCardWear * .30, 0, 0); }
// What the paper mirrors: one tall window with a cross in it, a pale room, and a dark far side
float window_(vec2 r, float rough){ vec2 c = r - uWin; float w = .02 + rough * .9, b = 1. - smoothstep(-w, w, box(c, vec2(.17, .27), .01)); float bars = mix(1., smoothstep(0., .012 + w * .5, abs(c.x + .01)) * smoothstep(0., .012 + w * .5, abs(c.y - .04)), clamp(1. - rough * 5., 0., 1.)); return b * bars / (1. + rough * rough * 26.); }
vec3 mirror(vec3 r, float rough){ return vec3(1., .985, .955) * (5.2 * window_(r.xy, rough) + .34 + .30 * r.y - .20 * r.x) ; }
// The tooth of each paper, as a slope. Glossy is nearly still, matte is fine and random, silk is a pressed honeycomb, old card is laid and lumpy
vec2 bump(vec2 s, int skin, float px){
  float seen = 1. - smoothstep(.004, .016, px / uInch); vec2 e = vec2(.004, 0.);
  #define SL(F) vec2(F(s + e.xy) - F(s - e.xy), F(s + e.yx) - F(s - e.yx))
  if (skin == 1) return vec2(vnoise(s * 26.) - .5, vnoise(s * 26. + 31.) - .5) * .010 + vec2(vnoise(s * 3.) - .5, vnoise(s * 3. + 9.) - .5) * .020;
  if (skin == 2) { vec2 g = s * 19.; g.x += .5 * mod(floor(g.y), 2.); vec2 c = fract(g) - .5; return seen * c * -1. * smoothstep(.62, .18, length(c)) * .34 * (.35 + uTooth); }
  if (skin == 0) return seen * (vec2(vnoise(s * 88.), vnoise(s * 88. + 50.)) - .5) * .16 * (.25 + uTooth) + vec2(vnoise(s * 5.) - .5, vnoise(s * 5. + 9.) - .5) * .018;
  return seen * (vec2(vnoise(s * vec2(52., 22.)), vnoise(s * vec2(24., 58.) + 50.)) - .5) * .24 * (.3 + uTooth) + vec2(vnoise(s * 2.6) - .5, vnoise(s * 2.6 + 9.) - .5) * .055;
}
float person(vec2 v){ vec2 h = (v - uWho.xy) / vec2(uWho.z, uWho.z * 1.28); float head = 1. - smoothstep(.70, 1.65, length(h)); vec2 b = (v - uWho.xy - vec2(0., -uWho.z * 2.75)) / vec2(uWho.z * 2.3, uWho.z * 1.75); return max(head, (1. - smoothstep(.62, 1.35, length(b))) * .86); }
vec2 moved(vec2 q){ // small movements of the picture inside its frame. The paper itself stays as it is
  if (uLive.x == 0. && uLive.y == 0. && uLive.z == 0. && uDeep == vec2(0)) return q;
  vec2 v = (q - uPic.xy) / uPic.zw; if (abs(v.x) > 1. || abs(v.y) > 1.) return q; float hold = smoothstep(0., .22, 1. - max(abs(v.x), abs(v.y))); float chin = uWho.y - uWho.z * 1.35, body = smoothstep(chin + .05, chin - .45, v.y), head = 1. - smoothstep(.75, 1.9, length((v - uWho.xy) / vec2(uWho.z, uWho.z * 1.28)));
  vec2 o = vec2(0); o.y -= uLive.x * (body * .75 + head * .8); o.x += uLive.x * body * (v.x - uWho.x) * -.75; vec2 neck = v - vec2(uWho.x, chin); o += head * uLive.y * vec2(neck.y, -neck.x); o.x += head * uLive.z;
  o -= (person(v) - .38) * uDeep; return q + o * hold * uPic.zw;
}
vec4 faceTex(sampler2D t, vec2 q, float px){ return textureLod(t, vec2(.5 + .5 * q.x / uP.x, .5 - .5 * q.y / uP.y), max(0., log2(max(px, 1e-5) * float(textureSize(t, 0).y) / (2. * uP.y)))); }
vec3 face(vec2 q, float px){
  vec2 m = moved(q); vec3 f = lin(faceTex(uFace, m, px).rgb);
  float dev = uDev; if (uShotAt.x > 0.) { bool across = uShotAt.y > 5.; dev = uShots[int(across && q.y < uShotAt.y - 10. ? uShotAt.x - 1. : clamp(floor(((across ? q.x : -q.y) - uShotAt.z) / uShotAt.w), 0., uShotAt.x - 1.))]; } // words under a sideways strip come up with the last photo

  if (dev < 1.) { vec3 b = lin(faceTex(uBare, q, px).rgb); float slow = fbm(q * 1.35 + 3.) - .5, mid = 4. * dev * (1. - dev), here = dev + mid * (slow * .55 + q.y / uP.y * .08); vec3 r = clamp(f / b, .004, 1.); float deep = pow(lum(r), .4545), a = clamp((here - mix(.04, .56, pow(deep, .7))) / max(.05, 1. - mix(.04, .56, pow(deep, .7))), 0., 1.); a = mix(pow(a, 1.4), a, dev); f = b * pow(r, vec3(a)) * mix(vec3(1), vec3(1.0, .93, .84), mid * .5); }
  vec2 v = (q - uPic.xy) / uPic.zw; float in_ = step(max(abs(v.x), abs(v.y)), 1.);
  if (uFilm > 0. && in_ > 0.) { float t = uTick; vec2 s = q / uInch; float sp = 0.; for (float i = 0.; i < 5.; i++) { vec2 c = (vec2(hash(vec2(t, i)), hash(vec2(t, i + 20.))) * 2. - 1.) * uPic.zw / uInch; vec2 p = s - uPic.xy / uInch - c; float th = 6.28 * hash(vec2(t, i + 40.)); p = vec2(cos(th) * p.x + sin(th) * p.y, -sin(th) * p.x + cos(th) * p.y); float on = step(.45, hash(vec2(t, i + 60.))); sp += on * (1. - smoothstep(.008, .022, length(p * vec2(1., .30 + .7 * hash(vec2(i, t)))) - .006)); } float line = (1. - smoothstep(.002, .007, abs(s.x - uPic.x / uInch - (hash(vec2(floor(t / 9.), 3.)) * 1.5 - .75) * uPic.z / uInch - .01 * sin(s.y * 2. + t)))) * step(.5, hash(vec2(floor(t / 9.), 5.))) * .35;
    float g = (vnoise(s * 95. + hash(vec2(t, 1.)) * 90.) + vnoise(s * 48. + hash(vec2(t, 2.)) * 90.) - 1.); f *= 1. + uFilm * (.10 * (hash(vec2(t, 9.)) - .5) + .05 * sin(q.y * 2.4 + t * .9)); f *= exp(g * uFilm * .55); f = mix(f, vec3(.86, .82, .72), clamp((sp * .75 + line) * uFilm, 0., .8)); }
  if (uLeak > 0.) { float a = dot(q / uP, vec2(.93, .37)), w = a - uLeakAt + .16 * sin(q.y / uP.y * 2.1 + 1.); float band = exp(-w * w * 5.5), hot = exp(-w * w * 30.); f = 1. - (1. - min(f, 1.)) * (1. - clamp(uLeak * (band * vec3(.62, .20, .050) + hot * vec3(.24, .16, .070)), 0., 1.)); }
  return f;
}
// Sun through a tall window with panes, falling across everything. uPane: how strong, and where it has got to
uniform vec3 uPane;
float pane(vec2 p){ if (uPane.x <= 0.) return 1.; p -= uPane.yz; vec2 q = vec2(p.x + p.y * .42, p.y * .92 - p.x * .16); float w = .045, b = 1. - smoothstep(-w, w, box(q, vec2(.72, 1.25), .01)); vec2 g = abs(vec2(q.x, mod(q.y + 1.25, .8333) - .4167)); b *= smoothstep(.015, .015 + w * 1.3, g.x) * smoothstep(.0, w * 1.3, .4167 - g.y - .012); return mix(1. - .74 * uPane.x, 1. + .16 * uPane.x, b); }
// Light arriving on a sheet and what it sends back
vec3 lit(vec3 albedo, vec3 n, vec3 rd, int skin, float gloss, vec3 hit){
  float key = max(dot(n, L), 0.) / L.z, fall = 1. + .10 * dot(hit.xy, vec2(-.5, .6)); vec3 amb = vec3(.30, .305, .32), sun = mix(vec3(.72, .70, .665), vec3(.77, .69, .57), uWarm);
  vec3 o = albedo * (amb * (.75 + .25 * n.z) + sun * key * fall * pane(hit.xy)); float rough = skin == 1 ? .035 : skin == 2 ? .16 : skin == 0 ? .42 : .60; rough = mix(rough, .03, uWet); float cosI = clamp(dot(-rd, n), 0., 1.), fr = (.042 + .5 * pow(1. - cosI, 5.)) * (skin == 1 ? 1. : skin == 2 ? .85 : .55) * gloss; fr = max(fr, uWet * .045); return o * (1. - fr) + mirror(reflect(rd, n), rough) * fr;
}
vec3 world(vec2 slope){ vec2 g = vec2(slope.x * uTurn.x - slope.y * uTurn.y, slope.x * uTurn.y + slope.y * uTurn.x); return normalize(vec3(-g, 1.)); }
vec3 card(vec2 q, float px){ vec2 s = q / uInch; float side = -box(q, uO, .01) / uInch, cloud = fbm(s * .9 + 13.); vec3 c = lin(uCardColour) * .9; c *= .975 + .05 * (vnoise(s * vec2(46., 20.)) * .5 + vnoise(s * vec2(20., 52.)) * .5); c *= mix(vec3(1), vec3(.84, .71, .52), uCardWear * (.35 + .9 * (1. - smoothstep(0., .8, side + (cloud - .5) * .6)))); c *= mix(vec3(1), vec3(.72, .56, .40), uCardWear * foxing(s, 3.) * .75);
  vec4 k = textureLod(uCard, vec2(.5 + .5 * q.x / uO.x, .5 - .5 * q.y / uO.y), max(0., log2(float(textureSize(uCard, 0).y) * px / (2. * uO.y)))); c = mix(c, lin(k.rgb / max(k.a, .003)), k.a * .92); float rub = (1. - smoothstep(0., .045, side + .03 * (vnoise(s * 6.) - .3))) * smoothstep(.25, .95, vnoise(s * 9.) * .45 + vnoise(s * 63.) * .35 + vnoise(s * 131.) * .3 + .1 * uCardWear); return mix(c, mix(lin(uCardColour) * 1.4, vec3(.46, .38, .28), .6), rub * uCardWear * .8); }
float openAt(vec2 q){ return uMount == 2 ? oval(q - uAt, uOpen) : box(q - uAt, uOpen, .01 * uInch); }

/* what the print lies on */
vec3 ground(vec2 p, vec3 rd, out float shine){
  shine = 0.; vec3 c;
  if (uTopKind == 0 || uTopKind == 1) { c = lin(texture(uTop, p * .36 + .13).rgb); c *= uTopKind == 0 ? vec3(.86, .82, .78) : vec3(1.25, 1.18, 1.1); shine = uTopKind == 0 ? .28 : .50; return c * (.93 + .14 * fbm(p * .8 + 5.)); }
  if (uTopKind == 2) { float y = texture(uTop, p * .62 + .1).r; float fold = fbm(p * vec2(.55, .9) + 2.); return lin(uCloth) * pow(y / .66, 3.2) * (.86 + .28 * fold); }
  if (uTopKind == 3) { float f = vnoise(p * vec2(130., 60.)) * .5 + vnoise(p * vec2(52., 150.) + 9.) * .5; return lin(uCloth) * (.955 + .09 * f) * (.97 + .06 * fbm(p * 1.4)); }
  // an album leaf: soft black sugar paper, a little faded and fluffy
  float f = vnoise(p * vec2(150., 85.)) * .5 + vnoise(p * vec2(75., 170.) + 9.) * .5, fl = smoothstep(.86, .95, vnoise(p * vec2(95., 32.) + 20.)) + smoothstep(.88, .96, vnoise(p * vec2(30., 105.) + 3.)); return vec3(.036, .032, .029) * (.74 + .60 * f) * (.85 + .4 * fbm(p * 1.1 + 8.)) + vec3(.020, .018, .015) * fl; }
/* the delivery bay in the side of the booth */
vec3 bay(vec2 p, vec3 rd, float shade){
  vec2 h = uO + vec2(.17, .07); vec2 c = p - vec2(0., .02); float d = box(c, h, .035); float peel = vnoise(p * 34.) - .5; vec3 paint = lin(uCloth) * (.94 + .05 * peel + .10 * fbm(p * .9 + 3.)); vec3 col = paint * (.86 + .13 * p.y - .05 * p.x);
  float wide = .085; float ring = box(c, h + wide, .06); col *= 1. - .45 * exp(-max(box(c - vec2(.02, -.03), h + wide, .06), 0.) * 16.) * step(0., ring);
  float a = 1. - smoothstep(-.003, .003, ring); if (a > 0.) { float t = clamp(-ring / wide, 0., 1.); vec2 g = normalize(vec2(box(c + vec2(.002, 0.), h, .035) - box(c - vec2(.002, 0.), h, .035), box(c + vec2(0., .002), h, .035) - box(c - vec2(0., .002), h, .035)) + 1e-5); float slope = t < .16 ? 1. : t > .86 ? -1. : 0.; float br = vnoise(vec2(c.x * 260., c.y * 3.)) * .5 + vnoise(vec2(c.x * 90., c.y * 1.5)) * .5; vec3 st = vec3(.42, .42, .41) * (.72 + .30 * br + .22 * sin(c.y * 1.9 + 1.1) + .10 * sin(c.x * 5.)); st *= 1. + slope * .75 * dot(g, normalize(vec2(-.55, .8))); 
      for (int i = 0; i < 4; i++) { vec2 sp = c - vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.) * (h + wide * .5); float r = length(sp); if (r < .034) { float th = float(i) * 1.1 + .4; vec2 k = vec2(cos(th) * sp.x + sin(th) * sp.y, -sin(th) * sp.x + cos(th) * sp.y); st = vec3(.50, .50, .485) * (.85 + 12. * dot(sp, vec2(-.55, .8))) * (r < .023 ? 1. : .55) * (abs(k.y) < .004 && r < .023 ? .18 : 1.); } st *= 1. - .4 * exp(-max(r - .034, 0.) * 90.) * step(.034, r); } col = mix(col, st, a); }
  float in_ = 1. - smoothstep(-.003, .003, d); if (in_ > 0.) { float e = -d, br = vnoise(vec2(p.x * 180., p.y * 2.)); vec3 back = vec3(.125, .122, .118) * (.70 + .40 * br) * (.62 + .30 * smoothstep(1.2, -1., p.y / h.y)); back *= mix(.25, 1., smoothstep(0., .11, e)) * mix(.16, 1., smoothstep(.0, .42, h.y - c.y)) ; back += vec3(.10, .098, .092) * exp(-pow((c.x - h.x + .02) * 26., 2.)) * .5; col = mix(col, back * shade, in_); }
  vec2 k = p - vec2(0., h.y + wide + .15); float pl = box(k, vec2(.33, .066), .012); if (pl < .01) { vec4 w = texture(uCard, vec2(.5 + .5 * k.x / .33, .5 - .5 * k.y / .066)); vec3 plate = vec3(.055, .052, .048) * (1. + .4 * k.y / .066); plate = mix(plate, vec3(.80, .76, .66), w.a); plate = mix(vec3(.55, .54, .51), plate, smoothstep(-.004, -.010, pl)); col = mix(col, plate, 1. - smoothstep(0., .004, pl)); }
  return col;
}
void main(){
  vec2 f = (gl_FragCoord.xy - .5 * uRes) / uRes.y * 2.;
  if (uFlat == 1) { // the object by itself, seen square on in even light, as a scanner sees it
    vec2 q = vec2(f.x, f.y) * uO.y * 1.004; float px = 2. * uO.y / uRes.y; float a = edgeOf(shell(q), px); vec3 c; if (uMount == 0) c = face(q, px); else { c = card(q, px); float o = openAt(q); if (uMount == 1) { float pr = outline(q - uAt, uP, uRound, uWear, uEdge, uShape); c *= 1. - .35 * exp(-max(outline(q - uAt - vec2(.006, -.009), uP, uRound, uWear, uEdge, uShape), 0.) / (.012)); c = mix(c, face(q - uAt, px), edgeOf(pr, px)); } else { float bev = .035 * uInch; vec3 in_ = face(q - uAt, px) * (1. - .5 * exp(-max(-openAt(q - vec2(.010, -.014)) - bev, 0.) / .018)); c = mix(c, vec3(.84, .80, .71), edgeOf(o, px)); c = mix(c, in_, edgeOf(o + bev, px)); } }
    vec2 b = bump(q / uInch, uMount == 0 ? uSkin : 3, px); c *= 1. + dot(b, vec2(.6, -.6)) * .5; a *= 1.; outColour = vec4(enc(c * 1.06) * a, a); return; }
  vec3 rd = normalize(uFwd * uFocal + uRight * f.x + uUp * f.y), o = uCam; float px = length(o) / (uFocal * uRes.y) * 2.05;
  vec2 gp = at(o, rd, 0.).xy; bool alone = uBack != 0;
  // find the sheet: a few steps towards its curved surface
  vec3 hit = at(o, rd, uPos.z); vec2 q = local(hit.xy); for (int i = 0; i < 5; i++) { hit = at(o, rd, uPos.z + uThick + rise(q)); q = local(hit.xy); }
  float d = shell(q), a = edgeOf(d, px * 1.15); vec3 low = at(o, rd, uPos.z + rise(q)); vec2 ql = local(low.xy); float wall = edgeOf(shell(ql), px * 1.15) * (1. - a);
  float hid = uHide > 0. && hit.y > uHide ? 0. : 1.; hid = uHide > 0. ? 1. - smoothstep(-px, px, hit.y - uHide) : 1.; a *= hid; wall *= hid;
  // shadow on whatever is below: tight where the paper touches, wide and faint where it lifts
  vec2 lo = L.xy / L.z; vec2 qs = local(gp); float zz = max(uPos.z + rise(clamp(qs, -uO, uO)), 0.) + uThick; qs = local(gp + lo * zz); zz = max(uPos.z + rise(clamp(qs, -uO, uO)), 0.) + uThick; qs = local(gp + lo * zz);
  float ds = uMount == 0 && uShape == 1 ? oval(qs, uO) : box(qs, uO, uRound + .01), pen = .006 + zz * .42, sh = (1. - smoothstep(-pen, pen, ds)) * .80 / (1. + zz * .50); vec2 q0 = local(gp); float dn = uShape == 1 && uMount == 0 ? oval(q0, uO) : box(q0, uO, uRound), am = exp(-max(dn, 0.) / (.016 + zz * .7)) * .66 / (1. + zz * 4.), am2 = exp(-max(dn, 0.) / .20) * .13 / (1. + zz * 2.); if (uHide > 0.) { float cut = 1. - smoothstep(-.03, .02, gp.y - uHide); sh *= cut; am *= cut; am2 *= cut; } float dark = 1. - (1. - sh * uShadow) * (1. - am * uShadow) * (1. - am2 * uShadow);
  vec3 col = vec3(0);
  if (!alone) { float shine; vec3 g; if (uTopKind == 5) g = bay(gp, rd, 1. - dark); else { g = ground(gp, rd, shine); vec3 n = vec3(0, 0, 1); float grey = lum(g); vec3 amb = vec3(.30, .305, .32), sun = mix(vec3(.72, .70, .665), vec3(.77, .69, .57), uWarm); float pool = 1.02 + .16 * dot(gp, vec2(-.42, .5)); g = g * (amb * (1. - .75 * (am + am2) * uShadow) + sun * pool * pane(gp) * (1. - sh * uShadow)); g += shine * .040 * mirror(reflect(rd, normalize(vec3((grey - .1) * .10, (vnoise(gp * 7.) - .5) * .03, 1.))), .22) * (1. - .85 * dark); } col = g; }
  // the sheet
  float grain = 0.; if (a > 0. || wall > 0.) {
    vec2 e = vec2(.012, 0.); vec2 sl = vec2(rise(q + e.xy) - rise(q - e.xy), rise(q + e.yx) - rise(q - e.yx)) / (2. * e.x); vec2 s = q / uInch; vec3 body;
    vec2 gd = vec2(shell(q + vec2(px, 0.)) - shell(q - vec2(px, 0.)), shell(q + vec2(0., px)) - shell(q - vec2(0., px))); gd /= max(length(gd), 1e-5); vec2 lq = vec2(dot(L.xy, uTurn), dot(L.xy, vec2(-uTurn.y, uTurn.x))); float facing = dot(gd, normalize(lq));
    if (uMount == 0) body = lit(face(q, px), world(sl + bump(s, uSkin, px)), rd, uSkin, uGloss, hit);
    else {
      vec3 cn = world(sl + bump(s, 3, px)); vec3 cd = lit(card(q, px), cn, rd, 3, .6, hit);
      if (uMount == 1) { vec2 pq = q - uAt; float pd = outline(pq, uP, uRound, uWear, uEdge, uShape), pa = edgeOf(pd, px * 1.1); float sd = outline(pq + lq * .022, uP, uRound, uWear, uEdge, uShape); cd *= 1. - .42 * uShadow * (1. - smoothstep(-.004, .016, sd)) - .22 * uShadow * exp(-max(pd, 0.) / .016); vec3 fc = lit(face(pq, px), world(sl + bump(pq / uInch, uSkin, px)), rd, uSkin, uGloss, hit); float rim = 1. - smoothstep(0., .0035 + px, -pd); vec2 pg = vec2(outline(pq + vec2(px, 0.), uP, uRound, uWear, uEdge, uShape) - pd, outline(pq + vec2(0., px), uP, uRound, uWear, uEdge, uShape) - pd); fc *= 1. + rim * .30 * dot(pg / max(length(pg), 1e-5), normalize(lq)); body = mix(cd, fc, pa); }
      else { float deep_ = .030, bev = .034 * uInch + .004; float od = openAt(q); vec3 inHit = at(o, rd, hit.z - deep_); vec2 iq = local(inHit.xy); vec2 pq = iq - uAt; vec3 fc = lit(face(pq, px), world(bump(pq / uInch, uSkin, px)), rd, uSkin, uGloss, inHit); float so = openAt(iq + lq * deep_ * 1.35); fc *= 1. - .58 * uShadow * smoothstep(-.018, .010, so + bev * .6) - .20 * uShadow * exp(-max(-od - bev, 0.) / .035); vec2 og = vec2(openAt(q + vec2(.002, 0.)) - openAt(q - vec2(.002, 0.)), openAt(q + vec2(0., .002)) - openAt(q - vec2(0., .002))); og /= max(length(og), 1e-5); vec3 bv = vec3(.80, .765, .68) * (.80 - .34 * dot(og, normalize(lq))) * (.97 + .05 * vnoise(s * 40.)); body = mix(cd, bv, edgeOf(od, px)); body = mix(body, fc, edgeOf(od + bev, px)); float lip = exp(-abs(od) / .003); body *= 1. + lip * .10 * dot(og, normalize(lq)) * -1.; }
    }
    // the cut edge catches light on one side and loses it on the other
    float rim = 1. - smoothstep(0., .004 + uThick * .5 + px * .6, -d); body *= 1. + rim * (.20 * facing + .02);
    if (uCorners == 1) { vec2 c = uO - abs(q); float R = .46 * uInch, tri = (c.x + c.y - R) * .7071, fl = min(min(c.x, c.y) + .035 * uInch, -tri); float ca = clamp(.5 + fl / px, 0., 1.); body *= 1. - .30 * exp(-max(tri, 0.) / .010) * step(-.01, min(c.x, c.y)); vec3 cc = vec3(.62, .55, .42) * (.93 + .12 * vnoise(s * vec2(60., 40.))) * (1. + .22 * exp(-abs(tri) / .006) ) * (.96 + .05 * sin((c.x - c.y) * 9. / uInch)); body = mix(body, lit(cc, world(sl + bump(s, 0, px)), rd, 0, .6, hit), ca); a = max(a, clamp(.5 + min(min(c.x, c.y) + .035 * uInch, -tri) / px, 0., 1.)); }
    vec3 side = (uMount == 0 ? vec3(.66, .63, .57) : vec3(.60, .55, .45) * (.85 + .3 * vnoise(vec2(ql.x * 90., 2.)))) * (.62 + .30 * facing); if (uHide > 0.) { float up = smoothstep(.34, 0., uHide - hit.y); body *= 1. - .62 * up; }
    col = mix(col, side, wall * (1. - a)); col = mix(col, body, a); }
  float whole = max(a, wall); col *= uExpose;
  if (alone) { whole *= uSeen; dark *= uSeen; vec3 c = enc(col); if (uBack == 3) { float k = dark * .66 * step(.001, uShadow); outColour = vec4(c * whole, whole + (1. - whole) * k); return; } vec3 bg = uBackColour; if (uBack == 1) bg = texture(uBackPic, vec2(gl_FragCoord.x / uRes.x, 1. - gl_FragCoord.y / uRes.y)).rgb; bg *= 1. - dark * .62; outColour = vec4(mix(bg, c, whole), 1.); return; }
  float v = dot(f * vec2(.9, .60), f * vec2(.9, .60)); col *= 1. - .30 * smoothstep(.15, 1.6, v);
  vec3 shown = enc(col); float seed = hash(vec2(uTick, 5.)) * 60.; vec2 g2 = gl_FragCoord.xy * 1920. / uRes.y / 1.5; shown += (vnoise(g2 + seed) + vnoise(g2 * .53 + seed * 1.7) - 1.) * .022 * uGrainCam * (1. - .5 * lum(shown));
  outColour = vec4(clamp(shown, 0., 1.), 1.);
}`;

const TOPS = { oak: 0, walnut: 1, linen: 2, paper: 3, album: 4, booth: 5 };
const TOP_NAMES = [['oak', 'Oak table'], ['walnut', 'Dark table'], ['linen', 'Linen'], ['paper', 'Plain paper'], ['album', 'Album page']];
const PAPER_KINDS = ['Matte', 'Glossy', 'Silk texture', 'Aged', 'Antique card']; // the numbers used by both shaders

// Where the darks, lights and middle of a photo sit, so a dim phone picture and a bright one both print well
function levelsOf(c) {
  const s = canvasOf(48, 48), g = s.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, 48, 48); const d = g.getImageData(0, 0, 48, 48).data, y = [];
  for (let i = 0; i < d.length; i += 4) y.push((d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 255); y.sort((a, b) => a - b);
  const lo = y[23] * .75, hi = mix(1, y[y.length - 24], .75), m = clamp((y[y.length >> 1] - lo) / (hi - lo), .08, .92); return [lo, Math.max(hi, lo + .2), clamp(mix(1, Math.log(.46) / Math.log(m), .45), .7, 1.5)];
}
// A likely place for the face: the middle of the skin tones in the upper part. x and y -1 to 1, y upwards
function faceOf(c) {
  const n = 40, s = canvasOf(n, n), g = s.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data; let sx = 0, sy = 0, sw = 0;
  for (let y = 0; y < n * .72; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, r = d[i], q = d[i + 1], b = d[i + 2], cr = (r - (.299 * r + .587 * q + .114 * b)) * .713, cb = (b - (.299 * r + .587 * q + .114 * b)) * .564; if (cr > 6 && cr < 42 && cb > -34 && cb < 0 && r > 50) { const w = Math.exp(-(((x / n - .5) / .28) ** 2) - ((y / n - .38) / .26) ** 2); sx += x * w; sy += y * w; sw += w; } }
  return sw < 12 ? [0, .22] : [clamp(sx / sw / n * 2 - 1, -.6, .6), clamp(1 - sy / sw / n * 2, -.2, .6)];
}

/* spec, in inches: { W, H, frames: [{ x, y, w, h, photo, crop }], round, edge, shape, wear, look: {lab uniforms}, ink(g, k), glow(g, k), key,
   mount: { type, W, H, x, y, ow, oh, colour, wear, round, ink(g, k) }, skin, gloss, thick } */
class PrintMaker {
  constructor(canvas) { this.table = new Plate(canvas, TABLE); this.lab = new Plate(canvasOf(2, 2), LAB); this.limit = Math.min(4096, this.table.gl.getParameter(this.table.gl.MAX_TEXTURE_SIZE)); this.tops = {}; this.table.picture('uBackPic', canvasOf(1, 1)); this.table.picture('uTop', canvasOf(1, 1)); this.table.picture('uCard', canvasOf(1, 1)); }
  units(s) { const m = s.mount?.type ? s.mount : s, u = 2 / Math.max(m.W, m.H); return { u, O: [m.W * u / 2, m.H * u / 2], P: [s.W * u / 2, s.H * u / 2] }; }
  sheet(s) { const { u, P } = this.units(s); return { uP: P, uInch: u, uRound: s.round * u, uWear: s.wear, uShape: s.shape, uEdge: s.edge }; }
  // Put the photos in place, untouched, then print them
  develop(s, long, to) {
    const { u, P } = this.units(s), k = long / Math.max(s.W, s.H), w = Math.round(s.W * k), h = Math.round(s.H * k), lab = this.lab, nk = s.key + '|' + long;
    if (lab.negKey !== nk) { lab.negKey = nk; const c = canvasOf(w, h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; for (const f of s.frames) { const x = Math.round(f.x * k) - 2, y = Math.round(f.y * k) - 2, fw = Math.round(f.w * k) + 4, fh = Math.round(f.h * k) + 4; g.save(); g.beginPath(); g.rect(x, y, fw, fh); g.clip(); const z = Math.max(fw / f.photo.width, fh / f.photo.height) * f.crop.zoom, pw = f.photo.width * z, ph = f.photo.height * z; g.translate(x + (fw - pw) * f.crop.x / 100, y + (fh - ph) * f.crop.y / 100); g.drawImage(f.photo, 0, 0, pw, ph); g.restore(); } lab.picture('uNeg', c, true); lab.negH = h; }
    const ik = nk + s.inkKey; if (lab.inkKey !== ik) { lab.inkKey = ik; for (const [n, fn] of [['uInk', s.ink], ['uGlow', s.glow]]) { const c = fn ? canvasOf(w, h) : canvasOf(1, 1); if (fn) fn(c.getContext('2d'), k); lab.picture(n, c); } }
    lab.size(w, h); lab.draw({ uRes: [w, h], ...this.sheet(s), uCount: s.frames.length, uFrame: s.frames.flatMap(f => [(f.x + f.w / 2 - s.W / 2) * u, (s.H / 2 - f.y - f.h / 2) * u, f.w * u / 2, f.h * u / 2]), uLevel: s.frames.flatMap(f => f.levels), uNegH: lab.negH, uBlank: to === 'bare', ...s.look }); return lab.canvas;
  }
  // Refresh whatever changed. Returns the values the table needs for this print
  prepare(s, long = 2048) {
    long = Math.min(long, this.limit); const t = this.table, key = [s.key, s.inkKey, JSON.stringify(s.look), s.wear, s.edge, s.shape, s.round, long].join('|');
    if (t.faceKey !== key) { t.faceKey = key; t.picture('uFace', this.develop(s, long), true); t.bareKey = ''; }
    if (s.needBare && t.bareKey !== key) { t.bareKey = key; this.lab.negKey = ''; const c = this.develop(s, 512, 'bare'); t.picture('uBare', c, true); this.lab.negKey = ''; this.lab.inkKey = ''; } else if (!t.uBare) t.picture('uBare', canvasOf(1, 1));
    const { u, O } = this.units(s), m = s.mount, ck = m?.type || s.plaque ? [m?.type, m?.W, m?.H, m?.inkKey, long, !!s.plaque].join('|') : ''; if (t.cardKey !== ck) { t.cardKey = ck; let c = canvasOf(1, 1); if (s.plaque) { c = canvasOf(660, 132); s.plaque(c.getContext('2d')); } else if (m?.type) { const k = long / Math.max(m.W, m.H); c = canvasOf(Math.round(m.W * k), Math.round(m.H * k)); m.ink?.(c.getContext('2d'), k); } t.picture('uCard', c, true); }
    const f = s.frames[0], pic = m?.type ? [(m.x + s.W / 2 - m.W / 2) * u, (m.H / 2 - m.y - s.H / 2) * u] : [0, 0]; // where the print sits on its card
    return { ...this.sheet(s), uO: O, uMount: m?.type || 0, uSkin: s.skin, uGloss: s.gloss, uTooth: s.look.uTooth, uThick: m?.type ? .030 : s.thick, uCardColour: rgb(m?.colour || '#d8c9a8'), uCardWear: m?.wear || 0, uRoundMount: +!!m?.round, uOpen: m?.type ? [m.ow * u / 2, m.oh * u / 2] : [1, 1],
      uAt: pic, uPic: [(f.x + f.w / 2 - s.W / 2) * u, (s.H / 2 - f.y - f.h / 2) * u, f.w * u / 2, f.h * u / 2] };
  }
  async top(name) { // the photographed surfaces. Drawn ones need no file
    const file = { oak: 'oak', walnut: 'walnut', linen: 'linen' }[name]; if (!file || this.topName === file) return; this.tops[file] ||= (async () => { const i = new Image(); i.src = (window.SURFACES || {})[file] || `../rooms/surfaces/${file}.jpg`; await i.decode(); return i; })();
    try { const i = await this.tops[file]; if (this.want !== name) return; const gl = this.table.gl; this.table.picture('uTop', i, true); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); this.topName = file; Clock.redraw(); } catch { delete this.tops[file]; toast('That surface didn’t load. Check your connection, or choose Plain paper.'); }
  }
  ready(name) { this.want = name; return this.top(name); } // before a picture is saved, so that it never shows the last surface
  camera(O, w, h, fit, lean = 1, turn = 0) {
    const cam = [0, -1.75 * lean, 7.2], len = Math.hypot(...cam), fwd = cam.map(v => -v / len), r = [-fwd[1], fwd[0], 0], rl = Math.hypot(...r) || 1, right = lean ? r.map(v => -v / rl) : [1, 0, 0], sgn = right[0] < 0 ? -1 : 1, rt = right.map(v => v * sgn), up = [rt[1] * fwd[2] - rt[2] * fwd[1], rt[2] * fwd[0] - rt[0] * fwd[2], rt[0] * fwd[1] - rt[1] * fwd[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], ar = w / h; let ex = 0, ey = 0; const c = Math.abs(Math.cos(turn)), n = Math.abs(Math.sin(turn));
    const bx = O[0] * c + O[1] * n, by = O[0] * n + O[1] * c; for (const x of [-bx, bx]) for (const y of [-by, by]) { const d = [x - cam[0], y - cam[1], -cam[2]], z = dot(d, fwd); ex = Math.max(ex, Math.abs(dot(d, rt) / z)); ey = Math.max(ey, Math.abs(dot(d, up) / z)); }
    return { uCam: cam, uFwd: fwd, uRight: rt, uUp: up, uFocal: fit * Math.min(ar / ex, 1 / ey) };
  }
  backdrop(S, backPic, w, h) { // the values for what is behind the print
    const t = this.table, pic = S.back === 'picture' && backPic, top = S.back in TOPS; if (top) { this.want = S.back; this.top(S.back); }
    if (pic) { const key = [w, h, backPic.id].join(); if (t.backKey !== key) { t.backKey = key; const c = canvasOf(w, h); cover(c.getContext('2d'), backPic.c, w, h); t.picture('uBackPic', c); } }
    return { uTopKind: top ? (TOPS[S.back] > 2 || this.topName === S.back ? TOPS[S.back] : TOPS[this.topName] ?? 3) : 3, uBack: top ? 0 : pic ? 1 : S.back === 'clear' ? 3 : 2, uBackColour: S.back[0] === '#' ? rgb(S.back) : [0, 0, 0] };
  }
  paint(w, h, values) { const base = { uFlat: 0, uPos: [0, 0, 0], uTurn: [1, 0], uTilt: [0, 0], uCurl: [0, 0, 0, 0], uShadow: 1, uWarm: .35, uCorners: 0, uCloth: [.86, .82, .74], uSun: [-.4407, .5342, .7213], uShots: [1, 1, 1, 1, 1, 1], uShotAt: [0, 0, 0, 1], uSeen: 1, uPane: [0, 0, 0], uDev: 1, uWet: 0, uTick: 0, uFilm: 0, uExpose: 1, uLeak: 0, uLeakAt: 0, uHide: 0, uGrainCam: 1, uWin: [-.44, .62], uWho: [0, .2, .3, 0], uLive: [0, 0, 0, 0], uDeep: [0, 0] }; this.table.draw({ ...base, uRes: [w, h], ...values }); }
}

/* ---------- saving pictures ---------- */
async function savePicture(canvas, type, name, said) {
  const blob = await new Promise(r => canvas.toBlob(r, type, .95)); if (!blob) throw new Error('memory'); showPicture(blob, `${name}.${type === 'image/png' ? 'png' : 'jpg'}`, said);
}
// The download starts by itself. Some phones and apps ignore that, so the picture is also shown with its own save link, and it can be held or right-clicked
const picture = { url: '', file: null };
function showPicture(blob, name, said) {
  if (!$('pic')) {
    const t = document.createElement('template'); t.innerHTML = `<dialog id="pic" aria-labelledby="picTitle"><h2 id="picTitle">Your picture is ready</h2><img id="picView" alt="The picture that was saved"><p id="picInfo"></p><a id="picSave" class="main button">Save picture</a><button id="picShare" hidden>Share</button><button id="picClose" class="text">Back to editing</button></dialog>`; document.body.append(t.content);
    $('picClose').onclick = () => $('pic').close(); $('picShare').onclick = () => navigator.share({ files: [picture.file] }).catch(e => { if (e.name !== 'AbortError') toast('Sharing didn’t work. Save the picture instead.'); });
  }
  if (picture.url) URL.revokeObjectURL(picture.url); picture.url = URL.createObjectURL(blob); picture.file = new File([blob], name, { type: blob.type });
  $('picView').src = picture.url; $('picSave').href = picture.url; $('picSave').download = name; $('picShare').hidden = !navigator.canShare?.({ files: [picture.file] });
  $('picInfo').textContent = `${said}. ${matchMedia('(pointer: coarse)').matches ? 'If it isn’t in your downloads, tap Save picture, or press and hold the picture.' : 'It should be in your downloads. If it isn’t, press Save picture, or right-click the picture and save it.'}`;
  if (!$('pic').open) $('pic').showModal(); $('picSave').click();
}
const copyOf = c => { const d = canvasOf(c.width, c.height); d.getContext('2d').drawImage(c, 0, 0); return d; };

/* ---------- lettering ---------- */
// The numbers a camera burns into the corner of a film frame
const SEGMENTS = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', "'": 'f', '-': 'g' };
function burned(g, text, right, base, size) { // right-aligned
  const w = size * .52, gap = size * .27, paths = { a: [[.1, 0], [.9, 0]], b: [[1, .05], [1, .46]], c: [[1, .54], [1, .95]], d: [[.1, 1], [.9, 1]], e: [[0, .54], [0, .95]], f: [[0, .05], [0, .46]], g: [[.1, .5], [.9, .5]] }; const wide = [...text].map(c => c === ' ' ? w * .55 : c === "'" ? w * .3 : c === '.' || c === ':' ? w * .3 : w); let x = right - wide.reduce((s, n) => s + n + gap, -gap);
  g.save(); g.lineCap = 'butt'; for (const [blur, colour, width] of [[size * .45, '#b8300a', .16], [size * .16, '#ff6a1c', .12], [size * .04, '#ffb45e', .085]]) { g.shadowColor = colour; g.shadowBlur = blur; g.strokeStyle = g.fillStyle = colour; g.lineWidth = size * width; let at = x; [...text].forEach((c, i) => { const y0 = base - size; if (c === '.') g.fillRect(at + w * .08, base - size * .10, size * .1, size * .1); else if (c === ':') { g.fillRect(at + w * .08, base - size * .75, size * .1, size * .1); g.fillRect(at + w * .08, base - size * .3, size * .1, size * .1); } else for (const s of SEGMENTS[c] || '') { const [[a, b], [d, e]] = paths[s]; g.beginPath(); g.moveTo(at + a * w, y0 + b * size); g.lineTo(at + d * w, y0 + e * size); g.stroke(); } at += wide[i] + gap; }); } g.restore();
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DATE_FORMS = { "'YY M D": 0, 'DD.MM.YYYY': 1, 'D Month YYYY': 2, 'MON YYYY': 3, YYYY: 4 };
function dateText(iso, form) { const [y, m, d] = (iso || '').split('-').map(Number); if (!y || !m || !d) return ''; const p = n => String(n).padStart(2, '0'); return [`'${p(y % 100)} ${m} ${d}`, `${p(d)}.${p(m)}.${y}`, `${d} ${MONTHS[m - 1]} ${y}`, `${MONTHS[m - 1].slice(0, 3).toUpperCase()} ${y}`, String(y)][DATE_FORMS[form] ?? 1]; }
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const HANDS = { Pencil: '"Reenie Beanie"', Pen: '"Homemade Apple"', Note: 'Caveat' }, HAND_SIZE = { Pencil: 1.25, Pen: .72, Note: 1.05 };
function fitted(g, text, x, y, size, font, max, align = 'center') { g.textAlign = align; g.textBaseline = 'alphabetic'; g.font = `${size}px ${font}`; const w = g.measureText(text).width; if (w > max) g.font = `${size * max / w}px ${font}`; g.fillText(text, x, y); }
function handwritten(g, text, x, y, size, hand, colour, max, align) { g.save(); g.translate(x, y); g.rotate(-.018); g.fillStyle = colour; fitted(g, text, 0, 0, size * HAND_SIZE[hand], HANDS[hand], max, align); g.restore(); }
const paperOf = hex => { const c = rgb(hex), l = c[0] * .3 + c[1] * .59 + c[2] * .11, k = l < .62 ? (.62 - l) / (1 - l) : 0; return c.map(v => v + (1 - v) * k); }; // a photo can only be as bright as its paper, so very dark papers are held back
// Until someone adds a photo, the main buttons ask for one. Saving takes over after that
function askFirst(fresh, take, takeIt) {
  let t = $('takeFirst'); if (!t) { t = button(take, takeIt, undefined, 'main'); t.id = 'takeFirst'; const u = button(take.replace('Take', 'Upload'), () => $('photos').click(), undefined, 'main'); u.id = 'uploadFirst'; $('export').before(t, u); }
  document.body.classList.toggle('fresh', fresh);
}
const field = (label, value, set, props = {}) => { const i = el('input', { type: 'text', value, maxLength: 40, ...props }); i.setAttribute('aria-label', label); i.oninput = () => set(i.value); return row(label, i); };
const more = (title, open, toggle, ...kids) => { const d = el('details', { className: 'more', open }, el('summary', { textContent: title }), ...kids.filter(Boolean)); d.ontoggle = () => toggle(d.open); return d; };

/* ---------- the camera ---------- */
// Asks for the camera only when someone opens it, and lets go of it as soon as they are done
const Cam = {
  can: () => !!navigator.mediaDevices?.getUserMedia, stream: null, run: 0,
  build() {
    const t = document.createElement('template'); t.innerHTML = `<dialog id="cam" aria-label="Camera"><div class="cam-top"><p id="camCount" role="status"></p><button id="camFlip" hidden>Switch camera</button><button id="camClose">Close</button></div>
<div class="cam-view"><div class="cam-frame"><video playsinline muted></video><b id="camNumber" aria-hidden="true"></b><i id="camFlash"></i><canvas id="camShot" hidden></canvas><p id="camSay"></p></div></div>
<div class="cam-shots" id="camShots"></div><div class="cam-bar"><div id="camWait" class="cam-wait" role="group" aria-label="Countdown"></div><button id="camGo" class="main"></button><button id="camUse" hidden></button></div></dialog>`; document.body.append(t.content);
    $('camClose').onclick = () => $('cam').close(); $('cam').addEventListener('close', () => this.stop()); $('camFlip').onclick = () => this.flip(); addEventListener('pagehide', () => this.stop()); document.addEventListener('visibilitychange', () => { if (!$('cam').open) return; if (document.hidden) this.rest(); else this.start(); });
    $('camGo').onclick = () => { if (!this.busy && !this.redo && this.shots.filter(Boolean).length === this.want) this.again(Array.from({ length: this.want }, (_, i) => i)); else this.go(); };
    $('camUse').onclick = () => { if (this.redo) { this.look(this.shots[this.redo[0]]); this.redo = null; return this.render(); } const s = this.shots.filter(Boolean); this.shots = []; $('cam').close(); this.done(s); };
  },
  async open({ shots, ratio, wait, setWait, done, use }) {
    if (!this.can()) return toast('This browser can’t use the camera here. Upload a photo instead.'); if (!$('cam')) this.build(); Object.assign(this, { want: shots, ratio, wait, setWait, done, use, shots: [], redo: null, busy: false, face: this.face || 'user' }); $('cam').querySelector('.cam-frame').style.setProperty('--ar', ratio); Clock.play(false); $('camShot').hidden = true; $('cam').showModal(); this.render(); await this.start();
  },
  async start() {
    const run = ++this.run; this.cut(); $('camSay').textContent = 'Waiting for the camera. Your browser may ask for permission.'; $('camGo').disabled = true;
    try { const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: this.face }, width: { ideal: 1920 }, height: { ideal: 1440 } } }); if (run !== this.run || !$('cam').open) return st.getTracks().forEach(t => t.stop());
      this.stream = st; const v = $('cam').querySelector('video'); v.srcObject = st; await v.play(); st.getVideoTracks()[0].onended = () => { if (this.stream === st) this.fail('The camera was disconnected. Close this and try again, or upload photos.'); }; $('camSay').textContent = ''; this.render(); const all = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); this.cams = all.map(d => d.deviceId); $('camFlip').hidden = all.length < 2;
    } catch (e) { if (run === this.run) this.fail(e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'The camera is blocked. Allow it for this page in your browser’s address bar, then open this again. You can also upload photos.' : e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? 'No camera was found on this device. Upload photos instead.' : e.name === 'NotReadableError' ? 'Another app is using the camera. Close it and try again, or upload photos.' : 'The camera didn’t start. Try again, or upload photos.'); }
  },
  fail(text) { this.cut(); $('camSay').textContent = text; $('camGo').disabled = true; },
  cut() { if (this.stream) { for (const t of this.stream.getTracks()) { t.onended = null; t.stop(); } this.stream = null; } if ($('cam')) $('cam').querySelector('video').srcObject = null; },
  stop() { this.run++; this.busy = false; this.cut(); $('camNumber').textContent = ''; $('camFlash').className = ''; for (const s of this.shots || []) if (s) s.width = 1; this.shots = []; this.redo = null; Clock.redraw(); },
  rest() { this.run++; this.busy = false; this.now = -1; this.cut(); $('camNumber').textContent = ''; $('camFlash').className = ''; if (this.redo || this.shots.filter(Boolean).length < this.want) $('camShot').hidden = true; this.render(); }, // the page went out of sight. Photos already taken are kept
  again(list) { this.redo = list; $('camShot').hidden = true; this.render(); }, // back to the live view. The old photos stay until new ones are taken
  look(s) { const c = $('camShot'); c.width = s.width; c.height = s.height; c.getContext('2d').drawImage(s, 0, 0); c.hidden = false; },
  flip() { if (this.busy) return; this.face = this.face === 'user' ? 'environment' : 'user'; this.start(); },
  pause: ms => new Promise(r => setTimeout(r, ms)),
  async go() { // one press runs the whole sitting
    if (this.busy || !this.stream) return; this.busy = true; const run = this.run, list = this.redo || Array.from({ length: this.want }, (_, i) => i).filter(i => !this.shots[i]); $('camShot').hidden = true;
    for (const i of list) { this.now = i; this.render(); for (let n = this.wait; n > 0; n--) { $('camNumber').textContent = n; $('camNumber').className = ''; void $('camNumber').offsetWidth; $('camNumber').className = 'tick'; await this.pause(1000); if (run !== this.run) return; } $('camNumber').textContent = ''; if (!this.wait && list.length > 1) await this.pause(700); if (run !== this.run) return;
      $('camFlash').className = calm.matches ? 'soft' : 'fire'; await this.pause(90); if (run !== this.run) return; const old = this.shots[i]; this.shots[i] = this.grab(); if (old) old.width = 1; this.look(this.shots[i]); this.render(); await this.pause(1100); if (run !== this.run) return; $('camFlash').className = ''; if (i !== list[list.length - 1]) $('camShot').hidden = true; }
    this.busy = false; this.redo = null; this.now = -1; this.render();
  },
  grab() { const v = $('cam').querySelector('video'), W = v.videoWidth, H = v.videoHeight, a = this.ratio, w = Math.min(W, H * a), h = w / a, c = canvasOf(Math.round(w), Math.round(h)); c.getContext('2d').drawImage(v, (W - w) / 2, (H - h) / 2, w, h, 0, 0, c.width, c.height); return c; }, // never mirrored, and neither is the live view, so the photo is what was on screen
  render() {
    const got = this.shots.filter(Boolean).length, redo = this.redo, full = got === this.want && !redo, many = this.want > 1, one = many && redo?.length === 1; $('camCount').textContent = this.busy ? (many ? `Photo ${this.now + 1}/${this.want}` : 'Look at the camera') : full ? (many ? 'Tap a photo to take it again' : 'Keep it, or take it again') : one ? `Photo ${redo[0] + 1} again` : many ? `${this.want} photos in a row` : 'One photo';
    $('camShots').replaceChildren(...(many ? Array.from({ length: this.want }, (_, i) => { const s = this.shots[i], b = el('button', { disabled: this.busy || !s, onclick: () => this.again([i]) }, s ? mini(s, 96) : el('span', { textContent: i + 1 })); b.setAttribute('aria-label', s ? `Take photo ${i + 1} again` : `Photo ${i + 1}, not taken yet`); if (this.busy ? i === this.now : one && i === redo[0]) b.setAttribute('aria-current', 'true'); return b; }) : []));
    $('camWait').replaceChildren(...[[0, 'No timer'], [3, '3s'], [5, '5s'], [10, '10s']].map(([n, t]) => { const b = button(t, () => { this.wait = n; this.setWait(n); this.render(); }, n === this.wait); b.disabled = this.busy; return b; }));
    $('camGo').textContent = this.busy ? (many ? 'Taking photos' : 'Taking photo') : full ? (many ? 'Take them all again' : 'Retake') : one ? `Take photo ${redo[0] + 1}` : many ? 'Start' : 'Take photo'; $('camGo').disabled = this.busy || !this.stream; $('camGo').classList.toggle('main', !full); $('camUse').hidden = !got || this.busy; $('camUse').className = redo ? '' : 'main'; $('camUse').textContent = redo ? (redo.length > 1 ? 'Keep the old photos' : 'Keep the old photo') : !many ? this.use : full ? this.use : `Use ${got} ${got === 1 ? 'photo' : 'photos'}`; $('camFlip').disabled = this.busy;
  },
};
