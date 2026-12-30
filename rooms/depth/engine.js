// Depth Motion, the 3D engine: photo cards as solid objects, their light and shadow, the floor, and the finishing pass.
// It draws whatever list of cards it is given for one moment. It knows nothing about motions, controls or time.
// World units: a card covers about one square unit. x right, y up, z towards the viewer.
'use strict';

/* ---------- a little 3D arithmetic ---------- */
const TAU = Math.PI * 2;
const V3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], by: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit: a => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; }, mix: (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)],
};
// An orientation is three directions: the card's right, its up, and the way it faces.
// yaw turns it to the right, pitch tips it to look down, roll turns it anticlockwise.
function turned(yaw = 0, pitch = 0, roll = 0) {
  const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), d = Math.sin(pitch), e = Math.cos(roll), f = Math.sin(roll);
  return [[a * e + b * d * f, c * f, -b * e + a * d * f], [-a * f + b * d * e, c * e, b * f + a * d * e], [b * c, -d, a * c]];
}
const through = (m, v) => [0, 1, 2].map(i => m[0][i] * v[0] + m[1][i] * v[1] + m[2][i] * v[2]); // v, as seen after turning by m
const compose = (a, b) => b.map(v => through(a, v)); // first b, then a
function facing(n) { n = V3.unit(n); const r = Math.abs(n[1]) > .999 ? [1, 0, 0] : V3.unit(V3.cross([0, 1, 0], n)); return [r, V3.cross(n, r), n]; } // faces n and stays as upright as it can
const mat4 = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const viewFrom = (r, u, n, e) => new Float32Array([r[0], u[0], n[0], 0, r[1], u[1], n[1], 0, r[2], u[2], n[2], 0, -V3.dot(r, e), -V3.dot(u, e), -V3.dot(n, e), 1]);

/* ---------- shaders ---------- */
const CARD_NEAR = .06, CARD_FAR = 80;
// Every card is the same mesh, sized, rounded and curled here
const CARD_SHAPE = `#version 300 es
precision highp float;
layout(location=0) in vec4 aS; layout(location=1) in vec3 aK;
layout(location=3) in vec4 iA; layout(location=4) in vec4 iB; layout(location=5) in vec4 iC;
layout(location=6) in vec4 iSize; layout(location=7) in vec4 iBend; layout(location=8) in vec4 iTex; layout(location=9) in vec4 iMat;
void place(out vec3 pos, out vec3 nor, out vec2 uv){
  vec2 half_ = iSize.xy * .5; float r = min(iSize.w, min(half_.x, half_.y));
  vec2 q = (aS.xy * (half_ - r) + r * aS.zw) * aK.x; float z = aK.y * iSize.z * .5;
  vec3 n = aK.z < .5 ? vec3(0,0,1) : aK.z < 1.5 ? vec3(0,0,-1) : vec3(normalize(aS.zw + 1e-5), 0);
  uv = q / iSize.xy + .5;
  if (abs(iBend.x) > .002) {
    vec2 d = iBend.yz; float u = dot(q, d), c = iBend.x / dot(abs(d), half_), a = c * u, along = sin(a) / c - sin(a) * z, nd = dot(n.xy, d), nz = n.z;
    q += d * (along - u); z = (1. - cos(a)) / c + cos(a) * z; n.xy += d * (nd * cos(a) - nz * sin(a) - nd); n.z = nd * sin(a) + nz * cos(a);
  }
  vec4 p = vec4(q, z, 1); pos = vec3(dot(iA, p), dot(iB, p), dot(iC, p)); nor = vec3(dot(iA.xyz, n), dot(iB.xyz, n), dot(iC.xyz, n));
}`;
const CARD_VERTEX = CARD_SHAPE + `
uniform mat4 uSee; uniform float uFlip;
out vec3 vPos; out vec3 vNor; out vec2 vUv; flat out vec4 vTex; flat out vec4 vMat; flat out vec4 vSize; flat out float vAlpha, vPart;
void main(){ place(vPos, vNor, vUv); vTex = iTex; vMat = iMat; vSize = iSize; vAlpha = iBend.w; vPart = aK.z; vec3 p = vPos; if (uFlip > -99.) p.y = 2. * uFlip - p.y; gl_Position = uSee * vec4(p, 1); }`;
const SHADE_VERTEX = CARD_SHAPE + `
uniform mat4 uSee; flat out float vAlpha; void main(){ vec3 p, n; vec2 u; place(p, n, u); vAlpha = iBend.w; gl_Position = uSee * vec4(p, 1); }`;
const SHADE_FRAGMENT = `#version 300 es
precision highp float; flat in float vAlpha;
void main(){ float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (vAlpha < d + .02) discard; }`; // a card that is fading loses its shadow grain by grain, and the soft lookup smooths that out
const SHADOW_GLSL = `
uniform highp sampler2DShadow uShade; uniform mat4 uSun; uniform float uSoft;
float shadowAt(vec3 p, float wide){
  vec3 s = (uSun * vec4(p, 1)).xyz * .5 + .5; if (s.z > 1. || any(lessThan(s.xy, vec2(0))) || any(greaterThan(s.xy, vec2(1)))) return 1.;
  float sum = 0., turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); for (int i = 0; i < 22; i++) { float a = float(i) * 2.39996 + turn, r = sqrt((float(i) + .5) / 22.) * uSoft * wide; sum += texture(uShade, vec3(s.xy + vec2(cos(a), sin(a)) * r, s.z)); }
  vec2 e = smoothstep(vec2(.5), vec2(.42), abs(s.xy - .5)); return mix(1., sum / 22., e.x * e.y);
}`;
const CARD_FRAGMENT = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec3 vPos; in vec3 vNor; in vec2 vUv; flat in vec4 vTex; flat in vec4 vMat; flat in vec4 vSize; flat in float vAlpha, vPart; out vec4 o;
uniform sampler2DArray uFaces, uBacks; uniform vec3 uEye, uFwd, uSunDir, uSunUp, uSunRight, uKey, uAmb, uRim; uniform vec4 uFog; uniform vec3 uEdge[10]; uniform float uGlow, uShadow, uFlip, uFlat, uPx; uniform bool uPlainBack;
${SHADOW_GLSL}
${KIT_NOISE}
float softbox(vec3 r, vec3 c, vec3 ax, vec3 ay, vec2 b, float blur){ float t = dot(r, c); if (t < .05) return 0.; vec3 p = r / t; vec2 q = abs(vec2(dot(p, ax), dot(p, ay))) - b; return smoothstep(blur, -blur, q.x) * smoothstep(blur, -blur, q.y); }
void main(){
  if (uFlip > -99. && vPos.y < uFlip) discard;
  float depth = dot(vPos - uEye, uFwd), a = vAlpha * smoothstep(uFog.w, uFog.z, depth); if (uFlip < -99.) a *= smoothstep(uFog.x, uFog.y, depth); if (a < .004) discard;
  int kind = int(vMat.z + .5); bool acrylic = kind == 9; vec3 n = normalize(vNor), v = normalize(uEye - vPos), base; float gloss = vMat.x;
  if (vPart > 1.5) { base = uEdge[kind]; if (acrylic) { gloss = .9; a *= .9; } }
  else {
    bool front = vPart < .5, photo = front || vTex.y >= 0.; vec2 uv = front ? vec2(vUv.x, 1. - vUv.y) : vec2(1. - vUv.x, 1. - vUv.y);
    vec4 c; if (photo) c = texture(uFaces, vec3(uv, front ? vTex.x : vTex.y)); else if (acrylic) c = texture(uFaces, vec3(vUv.x, 1. - vUv.y, vTex.x)); else c = texture(uBacks, vec3(uv, vTex.x));
    if (kind == 5 && !front && !photo) { float holes = texture(uFaces, vec3(vUv.x, 1. - vUv.y, vTex.x)).a; c *= holes; }
    if (c.a < .02) discard; base = c.rgb / c.a; a *= c.a; if (acrylic) a *= .80; if (!photo && !acrylic) gloss *= .25;
    base = pow(base, vec3(2.2));
    vec2 g = vUv * vSize.xy * 150. + vMat.w * 17.; float fine = clamp(1.6 - uPx * depth * 150. * .7, 0., 1.); // paper tooth, gone before it could shimmer
    if (vMat.y > .01 && fine > 0.) { float h0 = vnoise(g), hx = vnoise(g + vec2(.6, 0)), hy = vnoise(g + vec2(0, .6)); vec3 tx = normalize(cross(vec3(0,1,0), n) + 1e-4), ty = cross(n, tx); n = normalize(n + (tx * (h0 - hx) + ty * (h0 - hy)) * vMat.y * .55 * fine); base *= 1. + (h0 - .5) * .10 * vMat.y * fine; }
    vec2 e = (.5 - abs(vUv - .5)) * vSize.xy; float rimmed = smoothstep(.022, 0., min(e.x, e.y)); base *= 1. - .10 * rimmed * (1. - uFlat); // the cut edge catches a little less light
  }
  float nv = max(dot(n, v), 0.), nl = dot(n, uSunDir), sh = 1.;
  if (uShadow > .01) { sh = shadowAt(vPos + normalize(vNor) * .035, 1.); sh = mix(1., sh, uShadow); }
  float wrap = max(0., nl * .72 + .28), room = .80 + .20 * n.y;
  vec3 light = uAmb * room * mix(1., .62 + .38 * sh, uShadow) + uKey * wrap * sh; light = mix(light, vec3(1), uFlat);
  if (acrylic && vPart < 1.5) light = mix(light, vec3(1), .35);
  vec3 r = reflect(-v, n); float blur = mix(.55, .035, gloss), fres = pow(1. - nv, 5.);
  float box = softbox(r, uSunDir, uSunRight, uSunUp, vec2(.62, .40), blur) + .55 * softbox(r, normalize(vec3(.93, .10, .36)), normalize(vec3(-.36, 0, .93)), vec3(0,1,0), vec2(.16, .9), blur) + .10 * smoothstep(-.2, .9, r.y);
  vec3 spec = vec3(box * gloss * (.17 + .83 * fres) * uGlow) * mix(1., .45 + .55 * sh, uShadow);
  vec3 col = base * light + spec * (uKey + uAmb) * .9; float back = max(0., dot(n, -uSunDir) * .5 + .5); col += uRim * (pow(1. - nv, 2.6) * back * (vPart > 1.5 ? .4 * smoothstep(.5, 3., vSize.z / max(uPx * depth, 1e-5)) : 1.));
  col *= vTex.z; col = mix(col, vec3(.90) + .10 * (1. - exp(-(col - .90) / .10)), step(vec3(.90), col) * (1. - uFlat)); col = pow(max(col, 0.), vec3(1. / 2.2));
  if (vTex.w > .5 && vPart < 1.5) { vec2 e = (.5 - abs(vUv - .5)) * vSize.xy; float w = max(.03, uPx * depth * 3.); col = mix(vec3(.94, .35, .23), col, smoothstep(w * .8, w, min(e.x, e.y))); }
  o = vec4(col, 1) * a;
}`;
const FULL_VERTEX = '#version 300 es\nout vec2 vAt; void main(){ vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; vAt = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }';
const RAY_GLSL = `uniform vec3 uEye, uFwd, uRight, uUp; uniform vec2 uTan; vec3 rayAt(vec2 at){ vec2 p = at * 2. - 1.; return normalize(uFwd + uRight * p.x * uTan.x + uUp * p.y * uTan.y); }`;
// The floor adds only a shadow and a reflection, so it works over any background, see-through ones too
const FLOOR_FRAGMENT = `#version 300 es
precision highp float; in vec2 vAt; out vec4 o; ${RAY_GLSL}
uniform sampler2D uMirror; uniform highp sampler2D uUnder; uniform mat4 uUp_; uniform float uFloor, uShadow, uShine, uReach; uniform vec3 uTarget; uniform vec2 uStep; ${SHADOW_GLSL}
void main(){
  vec3 r = rayAt(vAt); if (r.y > -.002) { o = vec4(0); return; } float t = (uFloor - uEye.y) / r.y; if (t < 0.) { o = vec4(0); return; } vec3 p = uEye + r * t; float far = length(p.xz - uTarget.xz);
  float fade = smoothstep(uReach * 1.9, uReach * .8, far), touch_ = 0., turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec2 b = (uUp_ * vec4(p, 1)).xy * .5 + .5; // under the cards, darker the closer they are to touching
  for (int i = 0; i < 20; i++) { float a = float(i) * 2.39996 + turn, q = pow((float(i) + .5) / 20., .75); float h = texture(uUnder, b + vec2(cos(a), sin(a)) * q * .20 / uReach).r * 2. * uReach; touch_ += exp(-h * 3.2) * (1.4 - q); }
  touch_ = min(touch_ / 9., 1.); float dark = 1. - (1. - (1. - (.7 * shadowAt(p, 1.3) + .3 * shadowAt(p, 3.5))) * .55 * fade) * (1. - touch_ * .60 * fade); dark *= uShadow; vec4 m = vec4(0);
  if (uShine > .01) { float w = 0.; for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996, q = sqrt((float(i) + .5) / 12.); m += texture(uMirror, vAt + vec2(cos(a), sin(a)) * q * uStep); w += 1.; } m *= uShine * fade * (.30 + .70 * pow(1. - abs(r.y), 3.)) / w; }
  o = vec4(m.rgb, 1. - (1. - m.a) * (1. - dark));
}`;
const FINISH_FRAGMENT = `#version 300 es
precision highp float; in vec2 vAt; out vec4 o; ${RAY_GLSL}
uniform sampler2D uScene, uDepth, uBackPic; uniform vec2 uRes; uniform vec3 uA, uB, uTarget; uniform int uBack; uniform float uAngle, uFloor, uReach, uLamp, uBackSeen, uTex;
uniform float uOcc, uBlurAt, uBlur, uGrain, uDust, uLeak, uFlick, uVig, uTick, uTurn, uSeen; ${KIT_NOISE}
float zAt(vec2 q){ float d = texture(uDepth, q).r; if (d > .99999) return 999.; d = d * 2. - 1.; return 2. * ${CARD_NEAR} * ${CARD_FAR.toFixed(1)} / (${CARD_FAR.toFixed(1)} + ${CARD_NEAR} - d * (${CARD_FAR.toFixed(1)} - ${CARD_NEAR})); }
float circle(float z){ return z > 900. ? 0. : min(abs(1. / uBlurAt - 1. / z) * uBlur * uRes.y, uRes.y * .032); }
vec4 behind(){
  vec2 p = (vAt - .5) * vec2(uRes.x / uRes.y, 1); if (uBack == 0) return vec4(0); if (uBack == 1) return vec4(uA, 1);
  if (uBack == 2) { vec2 d = vec2(sin(uAngle), -cos(uAngle)); float reach = abs(d.x) * uRes.x / uRes.y + abs(d.y); return vec4(mix(uA, uB, smoothstep(-.5, .5, dot(p, d) / reach)), 1); }
  if (uBack == 3) return vec4(texture(uBackPic, vec2(vAt.x, 1. - vAt.y)).rgb, 1);
  vec3 r = rayAt(vAt), wall = uA, ground = uB, c; // a studio: a wall that curves into the floor, with a lamp on both
  float glow = exp(-dot(p - vec2(0., .06), p - vec2(0., .06)) * 2.6); wall = mix(wall * mix(1., .60, uLamp), mix(wall, vec3(1), .10 * uLamp), glow);
  if (uFloor > -90.) { float t = r.y < -.001 ? (uFloor - uEye.y) / r.y : 1e3; vec2 q = (uEye + r * t).xz - uTarget.xz; float pool = exp(-dot(q, q) / (uReach * uReach) * 1.1); ground = mix(ground * mix(1., .82, uLamp), mix(ground, vec3(1), .10 * uLamp), pool); vec3 far_ = mix(uA * mix(1., .74, uLamp), wall, .55); c = mix(mix(ground, far_, smoothstep(-.42, -.06, r.y)), wall, smoothstep(-.10, .16, r.y)); }
  else c = wall;
  if (uTex > .01) { vec2 q = p * 5.; float w = fbm(q * 1.4), f = fbm(q * 22.) + .5 * vnoise(q * 110.); c *= 1. + uTex * ((w - .5) * .10 + (f - .72) * .13); }
  return vec4(c, 1);
}
void main(){
  vec4 c = texture(uScene, vAt); float z = zAt(vAt);
  if (uBlur > .0001) { float mine = circle(z), sum = 1.; vec2 px = 1. / uRes; float R = max(uRes.y * .032, 1.); vec4 t = c;
    for (int i = 1; i < 56; i++) { float a = float(i) * 2.39996, r = sqrt(float(i) / 56.) * R; vec2 q = vAt + vec2(cos(a), sin(a)) * r * px; float zq = zAt(q), cq = circle(zq); if (zq > z) cq = min(cq, mine * 2.); float w = smoothstep(r - 1.2, r + 1.2, max(cq, zq > z ? 0. : cq)); w = zq > 900. ? smoothstep(r - 1.2, r + 1.2, mine) : w; t += mix(t / sum, texture(uScene, q), w); sum += 1.; } c = t / sum; }
  if (uOcc > .01 && z < 900.) { float hid = 0., taps = 20., R = .30 / z / uTan.y * uRes.y * .5; float j = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); for (int i = 0; i < 20; i++) { float a = float(i) * 2.39996 + j, r = sqrt((float(i) + .5) / taps) * R; float d = z - zAt(vAt + vec2(cos(a), sin(a)) * r / uRes); hid += smoothstep(.02, .10, d) * smoothstep(.9, .25, d); } c.rgb *= 1. - uOcc * hid / taps * .8; }
  c *= uSeen; float on = uBackSeen > .5 && uBack > 0 && uBack != 5 ? 1. : c.a; // effects never touch a see-through or green background
  vec4 b = uBackSeen < .5 ? vec4(0) : uBack == 5 ? vec4(uA, 1) : behind(); vec3 rgb_ = c.rgb + b.rgb * (1. - c.a); float alpha = c.a + b.a * (1. - c.a); vec2 p = (vAt - .5) * vec2(uRes.x / uRes.y, 1);
  vec3 f = rgb_;
  if (uLeak > .01) { float x = sin(uTurn) * .5, y = cos(uTurn) * .35; vec2 e = p - vec2((uRes.x / uRes.y) * (.52 + .10 * x), .28 + .3 * y), g = p + vec2((uRes.x / uRes.y) * (.56 - .08 * y), .30 + .2 * x); float s = exp(-dot(e, e) * 5.) * (.75 + .25 * sin(uTurn * 2. + 1.)) + .6 * exp(-dot(g, g) * 7.) * (.7 + .3 * cos(uTurn * 2.)); vec3 l = vec3(1., .42, .14) * s + vec3(1., .12, .25) * s * s * .6; f = 1. - (1. - f) * (1. - clamp(l * uLeak * .85, 0., 1.)); }
  if (uFlick > .01) f *= 1. + uFlick * (.045 * sin(uTurn * 11.) + .035 * sin(uTurn * 23. + 1.) + .03 * sin(uTurn * 41. + 2.));
  if (uVig > .01) f *= 1. - uVig * .75 * smoothstep(.35, 1.05, length((vAt - .5) * vec2(1.25, 1.25)) * 1.25);
  if (uGrain > .01) { vec2 g = vAt * uRes / uRes.y * 900.; float n = vnoise(g + uTick * 7.13) + .6 * hash(floor(g * 1.3) + uTick * 3.7) - .8, l = dot(f, vec3(.3, .59, .11)); f += n * uGrain * .17 * (1. - .55 * l); }
  if (uDust > .01) { for (int i = 0; i < 7; i++) { float k = float(i) + floor(uTick / 2.) * 9.7, on_ = step(1. - uDust * .75, hash(vec2(k, 4.1))); vec2 at = vec2(hash(vec2(k, 1.3)) - .5, hash(vec2(k, 2.7)) - .5) * vec2(uRes.x / uRes.y, 1), q = p - at; float a = hash(vec2(k, 8.8)) * 6.28, m; if (i < 5) m = smoothstep(.0032, .001, length(q * vec2(1., 1. + hash(vec2(k, 5.))))); else { q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)); q.y += sin(q.x * 60. + k) * .006; m = smoothstep(.0014, .0006, abs(q.y)) * smoothstep(.05, .045, abs(q.x)); } f = mix(f, i % 3 == 0 ? vec3(.06) : vec3(.97), m * on_ * .65); } }
  f = clamp(f, 0., 1.); if (uBack != 5 && uBackSeen > .5 && uBack > 0) f += (hash(gl_FragCoord.xy + uTick) - .5) / 255.;
  if (on < .999) f = uBack == 5 && uBackSeen > .5 ? rgb_ + (f - rgb_) * on : mix(vec3(0), min(f, vec3(alpha)), step(.001, alpha));
  o = vec4(f, alpha);
}`;
const COPY_FRAGMENT = '#version 300 es\nprecision highp float; in vec2 vAt; out vec4 o; uniform sampler2D uScene; uniform float uShare; void main(){ o = texture(uScene, vAt) * uShare; }';

/* ---------- the stage ---------- */
const EDGE_COLOURS = [[.93, .92, .89], [.93, .92, .88], [.90, .89, .85], [.88, .85, .78], [.95, .95, .94], [.05, .05, .06], [.04, .04, .045], [.90, .89, .87], [.86, .82, .73], [.80, .90, .90]].flat();
const CARD_FLOATS = 28;
class DepthStage {
  constructor(canvas, { samples = 4, quiet = false } = {}) {
    this.canvas = canvas; this.wantSamples = samples;
    const gl = this.gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no WebGL2');
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; if (!quiet) toast('Your device ran out of graphics memory. Trying again with less.'); });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.build(); this.onrestore?.(); });
    this.build();
  }
  build() {
    const gl = this.gl; this.half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.samples = Math.min(this.wantSamples, gl.getParameter(gl.MAX_SAMPLES)); this.limit = gl.getParameter(gl.MAX_TEXTURE_SIZE); this.w = this.h = 0; this.targets = null; this.arrays = {}; this.pic = null;
    this.cardP = this.program(CARD_VERTEX, CARD_FRAGMENT); this.shadeP = this.program(SHADE_VERTEX, SHADE_FRAGMENT); this.floorP = this.program(FULL_VERTEX, FLOOR_FRAGMENT); this.finishP = this.program(FULL_VERTEX, FINISH_FRAGMENT); this.copyP = this.program(FULL_VERTEX, COPY_FRAGMENT);
    this.mesh(); this.empty = gl.createVertexArray();
    const S = this.shadeSize = 2048; this.shade = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shade); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, S, S);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.shadeF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadeF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shade, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    this.under = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.under); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 768, 768); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.underF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.underF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.under, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    this.backPicture(null);
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); gl.deleteShader(s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < (gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0); i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = { at: gl.getUniformLocation(p, a.name), type: a.type }; } return { p, u };
  }
  use(prog, values) {
    const gl = this.gl; gl.useProgram(prog.p); let unit = 0;
    for (const k in values) { const u = prog.u[k], v = values[k]; if (!u) continue;
      switch (u.type) { case gl.FLOAT: gl.uniform1f(u.at, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(u.at, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.at, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.at, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.at, false, v); break; case gl.INT: case gl.BOOL: gl.uniform1i(u.at, v); break;
        default: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(u.type === gl.SAMPLER_2D_ARRAY ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, v); gl.uniform1i(u.at, unit++); } }
  }
  mesh() { // an outline of rounded corners and divided sides, filled with rings so it can curl, twice, plus the edge between
    const gl = this.gl, ring = [], CORNER = 6, SIDE = 8, RINGS = 6, dirs = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    dirs.forEach(([x, y], c) => { for (let i = 0; i <= CORNER; i++) { const a = (c + i / CORNER) * Math.PI / 2; ring.push([x, y, Math.cos(a), Math.sin(a)]); } const n = dirs[(c + 1) % 4], a = (c + 1) * Math.PI / 2; for (let i = 1; i < SIDE; i++) ring.push([mix(x, n[0], i / SIDE), mix(y, n[1], i / SIDE), Math.cos(a), Math.sin(a)]); });
    const P = ring.length, v = [], ix = [];
    for (const part of [0, 1]) { const at = v.length / 7, z = part ? -1 : 1; v.push(1, 1, 0, 0, 0, z, part); for (let k = 1; k <= RINGS; k++) for (const p of ring) v.push(...p, k / RINGS, z, part);
      for (let i = 0; i < P; i++) { const j = (i + 1) % P, tri = (a, b, c) => part ? ix.push(a, c, b) : ix.push(a, b, c); tri(at, at + 1 + i, at + 1 + j); for (let k = 0; k < RINGS - 1; k++) { const a = at + 1 + k * P; tri(a + i, a + P + i, a + P + j); tri(a + i, a + P + j, a + j); } } }
    const at = v.length / 7; for (const p of ring) { v.push(...p, 1, 1, 2); v.push(...p, 1, -1, 2); } for (let i = 0; i < P; i++) { const a = at + i * 2, b = at + (i + 1) % P * 2; ix.push(a, a + 1, b, b, a + 1, b + 1); }
    this.count = ix.length; this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    this.inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); for (let i = 0; i < 7; i++) { gl.enableVertexAttribArray(3 + i); gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, CARD_FLOATS * 4, i * 16); gl.vertexAttribDivisor(3 + i, 1); }
    gl.bindVertexArray(null);
  }
  /* pictures: one layer per photo, for fronts and for backs */
  layers(name, size, n) {
    const gl = this.gl, old = this.arrays[name]; if (old && old.size === size && old.n === n) return false; if (old) gl.deleteTexture(old.tex);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(size)) + 1, gl.RGBA8, size, size, n);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (this.aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    if (gl.getError() === gl.OUT_OF_MEMORY) throw new Error('memory'); this.arrays[name] = { tex, size, n }; return true;
  }
  layer(name, i, source) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.arrays[name].tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, source.width, source.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, source); }
  mips(name) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.arrays[name].tex); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
  backPicture(source) { const gl = this.gl; if (this.pic) gl.deleteTexture(this.pic); this.pic = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.pic); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source || canvasOf(1, 1)); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
  size(w, h) { if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; } }
  fit() { // the hidden pictures each frame is built in
    const gl = this.gl, w = this.canvas.width, h = this.canvas.height; if (this.targets && this.w === w && this.h === h) return; this.free(); this.w = w; this.h = h;
    const tex = (kind, W = w, H = h, filter = gl.LINEAR) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, kind, W, H); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
    const buffer = (kind, W, H, n) => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, kind, W, H); return b; };
    const frame = (colour, depth, rb) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); for (const [at, x] of [[gl.COLOR_ATTACHMENT0, colour], [gl.DEPTH_ATTACHMENT, depth]]) if (x) rb || x instanceof WebGLRenderbuffer ? gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, x) : gl.framebufferTexture2D(gl.FRAMEBUFFER, at, gl.TEXTURE_2D, x, 0); return f; };
    const mw = Math.max(2, w >> 1), mh = Math.max(2, h >> 1), T = this.targets = { mw, mh, tex: [], rb: [], fb: [] };
    T.msC = buffer(gl.RGBA8, w, h, this.samples); T.msD = buffer(gl.DEPTH_COMPONENT24, w, h, this.samples); T.ms = frame(T.msC, T.msD, true);
    T.colour = tex(gl.RGBA8); T.depth = tex(gl.DEPTH_COMPONENT24, w, h, gl.NEAREST); T.flat = frame(T.colour, T.depth);
    T.mirror = tex(gl.RGBA8, mw, mh); T.mirrorD = buffer(gl.DEPTH_COMPONENT24, mw, mh, 0); T.mirrorF = frame(T.mirror, T.mirrorD); T.make = { tex, frame };
    if (gl.getError() === gl.OUT_OF_MEMORY) throw new Error('memory');
    T.tex.push(T.colour, T.depth, T.mirror); T.rb.push(T.msC, T.msD, T.mirrorD); T.fb.push(T.ms, T.flat, T.mirrorF);
  }
  sumTarget() { const T = this.targets, gl = this.gl; if (!T.sum) { T.sum = T.make.tex(gl.RGBA16F); T.sumF = T.make.frame(T.sum); T.tex.push(T.sum); T.fb.push(T.sumF); } return T; }
  free() { const gl = this.gl, T = this.targets; if (!T) return; T.tex.forEach(x => gl.deleteTexture(x)); T.rb.forEach(x => gl.deleteRenderbuffer(x)); T.fb.forEach(x => gl.deleteFramebuffer(x)); this.targets = null; }
  dispose() { this.free(); const gl = this.gl; for (const k in this.arrays) gl.deleteTexture(this.arrays[k].tex); gl.getExtension('WEBGL_lose_context')?.loseContext(); }

  /* ---------- one picture ---------- */
  pack(cards, eye) { // furthest first, so see-through cards blend properly
    const n = cards.length; if (!this.data || this.data.length < n * CARD_FLOATS) this.data = new Float32Array(Math.max(64, n) * CARD_FLOATS * 1.5 | 0); const d = this.data;
    for (const c of cards) c.far = (c.x - eye[0]) ** 2 + (c.y - eye[1]) ** 2 + (c.z - eye[2]) ** 2; cards.sort((a, b) => b.far - a.far);
    cards.forEach((c, i) => { const [r, u, f] = c.m, o = i * CARD_FLOATS, s = c.s; d.set([r[0], u[0], f[0], c.x, r[1], u[1], f[1], c.y, r[2], u[2], f[2], c.z, c.w * s, c.h * s, c.thick * s, c.round * s, c.bend, c.bx, c.by, c.a, c.f, c.b, c.lit, c.mark, c.gloss, c.tooth, c.kind, c.seed], o); });
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, n * CARD_FLOATS), gl.DYNAMIC_DRAW); return n;
  }
  see(cam) { // the camera: where it is, which way it looks, how wide
    const n = V3.unit(V3.sub(cam.eye, cam.at)); let [r, u] = facing(n); if (cam.roll) { const c = Math.cos(cam.roll), s = Math.sin(cam.roll); [r, u] = [V3.add(V3.by(r, c), V3.by(u, s)), V3.sub(V3.by(u, c), V3.by(r, s))]; }
    const ar = this.canvas.width / this.canvas.height, t = Math.tan(cam.fov / 2), tan = ar < 1 ? [t, t / ar] : [t * ar, t], N = CARD_NEAR, F = CARD_FAR; // the lens is measured across the shorter side, so every video shape shows the same scene
    const proj = new Float32Array([1 / tan[0], 0, 0, 0, 0, 1 / tan[1], 0, 0, 0, 0, -(F + N) / (F - N), -1, 0, 0, -2 * F * N / (F - N), 0]); return { r, u, n, tan, m: mat4(proj, viewFrom(r, u, n, cam.eye)), eye: cam.eye, fwd: V3.by(n, -1) };
  }
  // moments: one list of cards and camera, or several across the shutter for motion blur. look: light, background, effects
  render(moments, L) {
    if (this.lost) return; this.fit(); const gl = this.gl, T = this.targets, w = this.w, h = this.h, mid = moments[moments.length >> 1], sun = V3.unit(L.sun), [sr, su] = facing(sun), many = moments.length > 1 && this.half; if (!many) moments = [mid];
    const reach = L.reach, c = L.target, S = this.shadeSize, sunSee = mat4(new Float32Array([1 / reach, 0, 0, 0, 0, 1 / reach, 0, 0, 0, 0, -1 / (reach * 2), 0, 0, 0, 0, 1]), viewFrom(sr, su, sun, c)), floor = L.floor ?? -100, hasFloor = floor > -90, below = mat4(new Float32Array([1 / reach, 0, 0, 0, 0, 1 / reach, 0, 0, 0, 0, -1 / reach, 0, 0, 0, -1, 1]), viewFrom([1, 0, 0], [0, 0, 1], [0, -1, 0], [c[0], floor, c[2]]));
    gl.disable(gl.DITHER); gl.enable(gl.CULL_FACE); gl.depthFunc(gl.LEQUAL);
    const shadows = L.shadow > .01, cards = { uFaces: this.arrays.faces.tex, uBacks: this.arrays.backs.tex, uSunDir: sun, uSunUp: su, uSunRight: sr, uKey: L.key, uAmb: L.amb, uRim: L.rim, uFog: L.fog, uGlow: L.glow, uShadow: L.shadow, uFlat: L.flat, uShade: this.shade, uSun: sunSee, uSoft: L.soft / reach / 2 * .30 };
    let last; if (many) { this.sumTarget(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.sumF); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    moments.forEach((m, k) => {
      const v = last = this.see(m.cam), n = this.pack(m.cards, v.eye), px = v.tan[1] * 2 / h; gl.bindVertexArray(this.vao);
      const drawCards = () => gl.drawElementsInstanced(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0, n);
      if (shadows) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadeF); gl.viewport(0, 0, S, S); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 4); this.use(this.shadeP, { uSee: sunSee }); drawCards(); gl.disable(gl.POLYGON_OFFSET_FILL);
        if (hasFloor) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.underF); gl.viewport(0, 0, 768, 768); gl.clear(gl.DEPTH_BUFFER_BIT); this.use(this.shadeP, { uSee: below }); drawCards(); } gl.enable(gl.CULL_FACE); }
      const pass = (see, flip) => { gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.use(this.cardP, { ...cards, uSee: see, uFlip: flip, uEye: v.eye, uFwd: v.fwd, uPx: px }); gl.uniform3fv(this.cardP.u.uEdge.at, EDGE_COLOURS); drawCards(); };
      gl.clearColor(0, 0, 0, 0);
      if (hasFloor && L.shine > .01) { gl.bindFramebuffer(gl.FRAMEBUFFER, T.mirrorF); gl.viewport(0, 0, T.mw, T.mh); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.frontFace(gl.CW); pass(v.m, floor); gl.frontFace(gl.CCW); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms); gl.viewport(0, 0, w, h); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (hasFloor && (shadows || L.shine > .01)) { gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.empty); this.use(this.floorP, { uEye: v.eye, uFwd: v.fwd, uRight: v.r, uUp: v.u, uTan: v.tan, uMirror: T.mirror, uUnder: this.under, uUp_: below, uFloor: floor, uShadow: shadows ? L.shadow : 0, uShine: L.shine, uReach: reach, uTarget: c, uStep: [.007 * h / w, .007], uShade: this.shade, uSun: sunSee, uSoft: L.soft / reach / 2 * .30 }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(this.vao); }
      pass(v.m, -100);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.flat); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); if (k === moments.length >> 1) gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      if (many) { gl.bindFramebuffer(gl.FRAMEBUFFER, T.sumF); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(this.empty); this.use(this.copyP, { uScene: T.colour, uShare: 1 / moments.length }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    });
    const v = many ? this.see(mid.cam) : last; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.empty);
    this.use(this.finishP, { uEye: v.eye, uFwd: v.fwd, uRight: v.r, uUp: v.u, uTan: v.tan, uScene: many ? T.sum : T.colour, uDepth: T.depth, uBackPic: this.pic, uRes: [w, h], uFloor: floor, uReach: reach, uTarget: c, ...L.finish }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
  }
}
