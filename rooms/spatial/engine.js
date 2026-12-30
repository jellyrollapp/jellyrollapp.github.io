// Spatial Studio, the 3D engine. A photo becomes layers with real depth, and the charms stand among them.
// Everything is drawn by one camera, so nearer things move more, hide what is behind them and cast shadows on it.
// The base class from Depth Motion brings the camera, the finishing pass and memory handling. That file is not changed.
// World units: the shorter side of the picture is 2 wide, at the distance of the subject. x right, y up, z towards the viewer.
'use strict';

const CHARM_FLOATS = 24, GRID = 224;
// A point of the photo is pushed along its own line of sight, so from the first camera the scene looks exactly like the photo
const PLACE_GLSL = `
uniform sampler2D uDepths; uniform vec4 uPhoto; uniform vec2 uSpin; uniform vec4 uDeep; uniform float uFar, uOut; uniform mat4 uWorld;
float reach(float d){ return 1. / max(.10, 1. + uDeep.x * (d - uDeep.y)); }
vec3 stand(vec2 uv, float d){ vec2 p = (uv - uPhoto.xy) * uPhoto.zw * vec2(1, -1); p = vec2(p.x * uSpin.x - p.y * uSpin.y, p.x * uSpin.y + p.y * uSpin.x); vec3 c = vec3(0, 0, uFar); return c + (vec3(p, 0) - c) * reach(d); }
float deepAt(vec2 uv){ return clamp(texture(uDepths, uv).r * uDeep.w + uDeep.z, -.4, 2.); }`;
// Most of the mesh lies on the photo itself, its last rows carry the edges on
const LAYER_VERTEX = `#version 300 es
precision highp float; layout(location=0) in vec2 aAt; uniform mat4 uSee; ${PLACE_GLSL}
out vec2 vUv; out vec3 vPos, vNor; out vec2 vFlat; out float vD;
void main(){ vUv = clamp((aAt - .08) / .84, 0., 1.) + (clamp((aAt - .92) / .08, 0., 1.) - clamp((.08 - aAt) / .08, 0., 1.)) * uOut; vD = deepAt(vUv); vec3 p = stand(vUv, vD); vec2 e = vec2(.006, 0); vec3 a = stand(vUv + e.xy, deepAt(vUv + e.xy)) - stand(vUv - e.xy, deepAt(vUv - e.xy)), b = stand(vUv + e.yx, deepAt(vUv + e.yx)) - stand(vUv - e.yx, deepAt(vUv - e.yx));
  vNor = mat3(uWorld) * normalize(cross(b, a)); vFlat = (vUv - uPhoto.xy) * uPhoto.zw * vec2(1, -1); vFlat = vec2(vFlat.x * uSpin.x - vFlat.y * uSpin.y, vFlat.x * uSpin.y + vFlat.y * uSpin.x); vPos = (uWorld * vec4(p, 1)).xyz; gl_Position = uSee * vec4(vPos, 1); }`;
const LAMPS = 8;
const LAYER_FRAGMENT = `#version 300 es
precision highp float; in vec2 vUv; in vec3 vPos, vNor; in vec2 vFlat; in float vD; out vec4 o;
uniform sampler2D uColour; uniform vec3 uEye, uFwd, uSunDir, uKey; uniform vec4 uPanel; uniform vec2 uNear; uniform float uHole, uAlpha, uShadow, uBase, uRelief, uOut, uSoftEdge; uniform vec2 uDawn; uniform vec4 uLampAt[${LAMPS}]; uniform vec3 uLampCol[${LAMPS}]; uniform int uLamps;
${SHADOW_GLSL}
float frame(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main(){
  vec2 out_ = max(abs(vUv - .5) - .5, 0.); float past = max(out_.x, out_.y); vec4 c = past > .0005 ? textureLod(uColour, vUv, min(5., past * 26.)) : texture(uColour, vUv);
  float a = uBase > .5 ? 1. : c.a; a *= uAlpha * smoothstep(uNear.x, uNear.y, dot(vPos - uEye, uFwd));
  if (uPanel.w > 0.) a *= smoothstep(uPanel.w, -uPanel.w, frame(vFlat, uPanel.xy, uPanel.z)); if (uHole > .001) a *= smoothstep(-.015, .03, frame(vFlat, uPanel.xy * uHole, uPanel.z * uHole));
  if (a < .012) discard; vec3 col = c.rgb, n = normalize(vNor);
  if (uShadow > .01) { float sh = shadowAt(vPos + uSunDir * .05, 1.); col *= mix(vec3(1), mix(vec3(.40, .38, .46), vec3(1), sh), uShadow); }
  if (uRelief > .01) { float l = dot(n, uSunDir) - uSunDir.z; col *= 1. + clamp(l, -.55, .5) * uRelief; col += uKey * .10 * uRelief * max(l, 0.); }
  for (int i = 0; i < uLamps; i++) { vec3 d = uLampAt[i].xyz - vPos; float f = uLampAt[i].w / (.05 + dot(d, d) * 7.); col = 1. - (1. - col) * (1. - clamp(uLampCol[i] * f * .055, 0., .8)); }
  if (uDawn.y > .001) { float lit = smoothstep(uDawn.x - .28, uDawn.x + .06, vD); col *= mix(1., .015 + lit, uDawn.y); }
  o = vec4(clamp(col, 0., 1.), 1) * a;
}`;
const CHARM_SHAPE = `#version 300 es
precision highp float; layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aCol;
layout(location=3) in vec4 iA; layout(location=4) in vec4 iB; layout(location=5) in vec4 iC; layout(location=6) in vec4 iCol; layout(location=7) in vec4 iMat; layout(location=8) in vec4 iMore; uniform mat4 uSee, uWorld;`;
const CHARM_VERTEX = CHARM_SHAPE + `
out vec3 vPos, vNor, vOwn; out vec4 vCol; flat out vec4 vTint, vMat, vMore;
void main(){ vec4 p = vec4(aPos, 1); vPos = (uWorld * vec4(dot(iA, p), dot(iB, p), dot(iC, p), 1)).xyz; vNor = mat3(uWorld) * vec3(dot(iA.xyz, aNor), dot(iB.xyz, aNor), dot(iC.xyz, aNor)); vOwn = aPos; vCol = aCol; vTint = iCol; vMat = iMat; vMore = iMore; gl_Position = uSee * vec4(vPos, 1); }`;
const CHARM_SHADE_VERTEX = CHARM_SHAPE + `void main(){ vec4 p = vec4(aPos, 1); gl_Position = uSee * uWorld * vec4(dot(iA, p), dot(iB, p), dot(iC, p), 1); }`;
const CHARM_SHADE_FRAGMENT = '#version 300 es\nprecision highp float; void main(){}';
// The materials. The photo itself is what shiny charms mirror and what clear charms bend
const CHARM_FRAGMENT = `#version 300 es
precision highp float; in vec3 vPos, vNor, vOwn; in vec4 vCol; flat in vec4 vTint, vMat, vMore; out vec4 o;
uniform sampler2D uMood, uScene; uniform vec3 uEye, uFwd, uSunDir, uSunUp, uSunRight, uKey, uAmb, uRim; uniform vec2 uRes; uniform float uShadow, uGlow, uPxDepth; uniform bool uBehind; uniform vec2 uDawn;
${SHADOW_GLSL}
float softbox(vec3 r, vec3 c, vec3 ax, vec3 ay, vec2 b, float blur){ float t = dot(r, c); if (t < .05) return 0.; vec3 p = r / t; vec2 q = abs(vec2(dot(p, ax), dot(p, ay))) - b; return smoothstep(blur, -blur, q.x) * smoothstep(blur, -blur, q.y); }
vec3 bow(float t){ return .5 + .5 * cos(6.2832 * (t + vec3(0., .33, .67))); }
vec3 sweet(float t){ return mix(vec3(1), pow(bow(t), vec3(.8)), .72); }
vec3 room(vec3 r, float rough){ vec3 mood = pow(textureLod(uMood, vec2(.5 + .44 * r.x, .5 - .44 * r.y), rough * 3.).rgb, vec3(2.2)); float up = smoothstep(-.7, .9, r.y); vec3 c = mix(mood * .85, vec3(mix(.10, .92, up)), .46); float k = mix(.05, .5, rough);
  c += (uKey + uAmb) * (1.5 - rough) * softbox(r, uSunDir, uSunRight, uSunUp, vec2(.55, .38), k) + .7 * softbox(r, normalize(vec3(.93, .10, .36)), normalize(vec3(-.36, 0, .93)), vec3(0, 1, 0), vec2(.14, .9), k) + uRim * softbox(r, normalize(vec3(-.8, .3, -.5)), normalize(vec3(.53, 0, -.85)), vec3(0, 1, 0), vec2(.35, .9), k); return c; }
void main(){
  vec3 n = normalize(vNor), v = normalize(uEye - vPos), r = reflect(-v, n), base = mix(vCol.rgb, vTint.rgb, vCol.a); bool own = vCol.a < .5; int kind = int((own ? vMore.x : vMat.x) + .5); float gloss = vMat.w, alpha = vTint.a;
  base = pow(base, vec3(2.2)); float nv = clamp(dot(n, v), 0., 1.), nl = dot(n, uSunDir), fres = pow(1. - nv, 5.), sh = 1.; if (uShadow > .01) sh = mix(1., shadowAt(vPos + n * .03 + uSunDir * .02, .6), uShadow);
  if (!own && vMat.y > .5 && vMat.y < 1.5) base = pow(bow(dot(vOwn, vec3(.62, .55, .3)) * .85 + .12 + vMat.z * .1), vec3(1.25)) * .9 + .03; // rainbow
  if (!own && vMat.y > 1.5) base *= mix(vec3(1), pow(sweet(nv * 1.3 + vOwn.y * .5 + vMat.z), vec3(1.6)), .75); // clear, with a film of colour
  float wrap = max(0., nl * .7 + .3) * sh; vec3 light = uAmb * (.82 + .18 * n.y) + uKey * wrap, col, rim = uRim * pow(1. - nv, 2.4) * (.5 + .5 * max(0., dot(n, -uSunDir))); vec2 at = gl_FragCoord.xy / uRes; vec4 seen = vec4(0);
  mat3 look = mat3(normalize(cross(uFwd, vec3(0, 1, 0))), normalize(cross(cross(uFwd, vec3(0, 1, 0)), uFwd)), -uFwd); vec2 side = vec2(dot(n, look[0]), dot(n, look[1])) * uPxDepth * vMore.y; // how far a clear charm bends what is behind it
  if (kind == 1 || kind == 3 || kind == 8 || kind == 9) { float k = kind == 9 ? .10 : kind == 3 ? .62 : .46, sp = kind == 3 ? .16 : .035; vec4 a = texture(uScene, at - side * k * (1. - sp)), b = texture(uScene, at - side * k), c = texture(uScene, at - side * k * (1. + sp)); seen = vec4(pow(vec3(a.r, b.g, c.b), vec3(2.2)), b.a); }
  if (kind == 1) { vec3 t = mix(vec3(1), base, .62); col = seen.rgb * t * (.80 + .4 * nv) + base * light * .10 + room(r, .06) * (.06 + .94 * fres) * .8 + base * pow(1. - nv, 2.) * .30; alpha *= max(seen.a, .55 + .45 * fres); }
  else if (kind == 3) { vec3 t = mix(vec3(1), base, .58), g = refract(-v, n, .62), k1 = reflect(g, normalize(-n + .55 * sin(vOwn.yzx * 3. + n * 5.))), k2 = reflect(g, normalize(-n.zxy + .4 * n)); float cut = .5 + .5 * sin(dot(n, vec3(7.1, 9.7, 5.3)) + dot(v, vec3(9., 7., 3.))); // light bouncing between the cut faces inside
    vec3 fire = sweet(dot(n, vec3(1.7, 2.3, .7)) + nv + vMat.z); col = seen.rgb * t * mix(.30, .78, cut) + (room(k1, .06) * .50 + room(k2, .06) * .30) * mix(vec3(1), base * 1.2, .72) * mix(.35, 1.15, cut) + fire * mix(vec3(1), base, .5) * .20 * cut * light + room(r, .02) * (.16 + .84 * fres); col += vec3(1.1) * smoothstep(.86, .98, cut) * max(0., nl + .3) * .45; alpha *= max(seen.a, .85); }
  else if (kind == 8) { float thick = nv; col = seen.rgb * base * .30 + base * (light * (.38 + .22 * thick) + .24 * pow(1. - nv, 1.5) + .22 * max(0., dot(-v, uSunDir) + .4)) + room(r, .08) * (.05 + .95 * fres) * .85; alpha *= .96; }
  else if (kind == 9) { vec3 film = pow(bow(nv * 1.7 + vOwn.y * .55 + vMat.z), vec3(1.4)); float e = pow(1. - nv, 2.2); col = seen.rgb * mix(vec3(1), base, .15) * (1. - e * .35) + film * mix(vec3(1), base, .4) * e * .62 + room(r, .03) * (.05 + .8 * fres); alpha *= max(seen.a, .10 + .75 * e + min(1., dot(room(r, .03), vec3(.33)) * .25)); }
  else if (kind == 2) { vec3 q = room(r, .03); q = q * q * 1.1 + q * .42; col = q * mix(vec3(1), base * 1.25 + .06, .72) + mix(vec3(1), base, .8) * .05; }
  else if (kind == 4) { float t = nv * 1.15 + dot(vOwn, vec3(.55, -.75, .4)) * .9 + vMat.z; vec3 h = pow(sweet(t), vec3(1.7)); col = h * mix(vec3(1), base * 1.1 + .1, .55) * (light * .50 + room(r, .16) * .75) + h * .06; }
  else if (kind == 5) { vec3 film = pow(sweet(nv * .9 + vOwn.y * .35 + vMat.z), vec3(1.5)); col = mix(base, vec3(.95), .28) * mix(vec3(1), film, .55) * (light * .82 + .05) + film * pow(1. - nv, 2.) * .22 + room(r, .12) * (.07 + .6 * fres); }
  else if (kind == 6) { col = room(r, .30) * (base * 1.05 + .04) * 1.15 + base * light * .20 + room(r, .05) * fres * .5; }
  else if (kind == 7) { vec3 b = mix(base, vec3(.96), .26); col = b * (uAmb * (.90 + .16 * n.y) + uKey * max(0., nl * .55 + .45) * mix(.75, 1., sh)) + b * pow(1. - nv, 3.) * .18; }
  else if (kind == 10) { vec3 b = mix(base, vec3(1), .35); col = b * (1.0 + .35 * nv) + room(r, .1) * .10; }
  else { col = base * light + base * pow(1. - nv, 3.) * .12 + room(r, mix(.4, .05, gloss)) * (.045 + .8 * fres) * mix(.4, 1.1, gloss); col += (uKey + .2) * softbox(r, uSunDir, uSunRight, uSunUp, vec2(.42, .26), .10) * .38 * gloss * sh; }
  col += rim * mix(vec3(1), base, .4); col += mix(base, vec3(1), .3) * vMore.z * .5; if (uDawn.y > .001) col *= mix(1., vMore.w, uDawn.y);
  col = mix(col, .86 + .14 * (1. - exp(-(col - .86) / .14)), step(vec3(.86), col)); col = pow(clamp(col, 0., 1.), vec3(1. / 2.2)); alpha *= smoothstep(.10, .36, dot(vPos - uEye, uFwd)); o = vec4(col, 1) * clamp(alpha, 0., 1.);
}`;
const FLARE_VERTEX = `#version 300 es
precision highp float; layout(location=0) in vec4 iAt; layout(location=1) in vec4 iCol; layout(location=2) in vec2 iKind; uniform mat4 uSee, uWorld; uniform vec3 uRight, uUp; out vec2 vP; out vec4 vCol; flat out vec2 vKind;
void main(){ vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vP = q; vCol = iCol; vKind = iKind; vec3 p = (uWorld * vec4(iAt.xyz, 1)).xyz; gl_Position = uSee * vec4(p + (uRight * q.x + uUp * q.y) * iAt.w, 1); }`;
const FLARE_FRAGMENT = `#version 300 es
precision highp float; in vec2 vP; in vec4 vCol; flat in vec2 vKind; out vec4 o; void main(){ float r = length(vP), g; if (r > 1.) discard; if (vKind.x < .5) g = pow(1. - r, 2.6) * .62; else { float c = cos(vKind.y), s = sin(vKind.y); vec2 q = abs(vec2(c * vP.x - s * vP.y, s * vP.x + c * vP.y)); g = (exp(-q.y * 58.) * pow(max(0., 1. - q.x), 2.5) + exp(-q.x * 58.) * pow(max(0., 1. - q.y), 2.5)) + exp(-r * 11.) * .8; } vec3 c = mix(vCol.rgb, vec3(1), vKind.x < .5 ? 0. : .55) * g * vCol.a; c = min(c, 1.); o = vec4(c, max(c.r, max(c.g, c.b)) * .55); }`;
const SPATIAL_FINISH = FINISH_FRAGMENT.replace('uSeen; $', 'uSeen; $').replace('uniform float uOcc,', 'uniform vec4 uGrade; uniform float uOcc,').replace('  vec3 f = rgb_;', `  vec3 f = rgb_; { float l = dot(f, vec3(.3, .59, .11)); f = mix(vec3(l), f, 1. + uGrade.y); f *= 1. + vec3(.11, .015, -.13) * uGrade.x; f = mix(f, f * f * (3. - 2. * f), uGrade.z); f = f * (1. - .13 * uGrade.w) + vec3(.095, .085, .105) * uGrade.w; f = clamp(f, 0., 1.); if (c.a < 1. && (uBack == 0 || uBack == 5)) f = mix(rgb_, f, c.a); }`);

class SpatialStage extends DepthStage {
  build() {
    const gl = this.gl; this.half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.samples = Math.min(this.wantSamples, gl.getParameter(gl.MAX_SAMPLES)); this.limit = gl.getParameter(gl.MAX_TEXTURE_SIZE); this.w = this.h = 0; this.targets = null; this.arrays = {}; this.pic = null; this.layers_ = []; this.meshes = {}; this.photoId = null;
    this.layerP = this.program(LAYER_VERTEX, LAYER_FRAGMENT); this.charmP = this.program(CHARM_VERTEX, CHARM_FRAGMENT); this.shadeP = this.program(CHARM_SHADE_VERTEX, CHARM_SHADE_FRAGMENT); this.flareP = this.program(FLARE_VERTEX, FLARE_FRAGMENT); this.finishP = this.program(FULL_VERTEX, SPATIAL_FINISH); this.copyP = this.program(FULL_VERTEX, COPY_FRAGMENT); this.empty = gl.createVertexArray();
    this.grids = [GRID, 96].map(n => this.grid(n)); this.inst = gl.createBuffer(); this.flares = gl.createBuffer(); this.flareVao = gl.createVertexArray(); gl.bindVertexArray(this.flareVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.flares); [[4, 0], [4, 16], [2, 32]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, at); gl.vertexAttribDivisor(i, 1); }); gl.bindVertexArray(null);
    const S = this.shadeSize = this.canvas.width <= 200 ? 512 : 1536; this.shade = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shade); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, S, S); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.shadeF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadeF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shade, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); this.backPicture(null); this.mood = this.picture(canvasOf(4, 4), true);
  }
  grid(n) { const gl = this.gl, v = new Float32Array((n + 1) * (n + 1) * 2), ix = new Uint32Array(n * n * 6); let q = 0; for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) { v[q++] = x / n; v[q++] = y / n; } q = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = y * (n + 1) + x, b = a + n + 1; ix.set([a, b, a + 1, a + 1, b, b + 1], q); q += 6; }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: ix.length }; }
  picture(source, mip, w, h) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, source); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v); if (mip) gl.generateMipmap(gl.TEXTURE_2D); if (gl.getError() === gl.OUT_OF_MEMORY) throw new Error('memory'); return t; }
  // photo: { id, W, H, w, h, layers: [{ colour, depth }], mood }
  photo(p) {
    if (this.photoId === p.id) return; const gl = this.gl; for (const l of this.layers_) { gl.deleteTexture(l.colour); gl.deleteTexture(l.depth); } gl.deleteTexture(this.mood); this.photoId = p.id;
    this.layers_ = p.layers.map(l => { const colour = this.picture(l.colour, true, p.W, p.H); if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); const depth = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, depth); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, p.w, p.h, 0, gl.RED, gl.FLOAT, l.depth); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return { colour, depth }; }); this.mood = this.picture(p.mood, true);
  }
  shape(name) {
    if (this.meshes[name]) return this.meshes[name]; const gl = this.gl, m = charmMesh(name), vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW); [[3, 0], [3, 12], [4, 24]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, at); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW);
    for (let i = 3; i < 9; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); return this.meshes[name] = { vao, n: m.i.length };
  }
  fit() { const had = this.targets; super.fit(); const T = this.targets, gl = this.gl; if (T === had) return; T.glass = T.make.tex(gl.RGBA8); T.glassF = T.make.frame(T.glass); T.tex.push(T.glass); T.fb.push(T.glassF); }
  // charms in order, neighbours of one shape drawn together
  send(charms) { const n = charms.length, d = new Float32Array(Math.max(1, n) * CHARM_FLOATS); charms.forEach((c, i) => { const [r, u, f] = c.m, s = c.s, o = i * CHARM_FLOATS; d.set([r[0] * s, u[0] * s, f[0] * s, c.x, r[1] * s, u[1] * s, f[1] * s, c.y, r[2] * s, u[2] * s, f[2] * s, c.z, ...c.rgb, c.alpha, c.kind, c.mode, c.seed, c.gloss, c.part, c.bend, c.glow, c.lit], o); }); const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); }
  runs(charms, from = 0) { const gl = this.gl; for (let i = 0; i < charms.length;) { let j = i + 1; while (j < charms.length && charms[j].name === charms[i].name) j++; const s = this.shape(charms[i].name); gl.bindVertexArray(s.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); for (let k = 0; k < 6; k++) gl.vertexAttribPointer(3 + k, 4, gl.FLOAT, false, CHARM_FLOATS * 4, (from + i) * CHARM_FLOATS * 4 + k * 16); gl.drawElementsInstanced(gl.TRIANGLES, s.n, gl.UNSIGNED_INT, 0, j - i); i = j; } }
  // moments: what the camera sees at one time, or at several across the shutter. Each has a camera, charms and one or more copies of the scene, furthest first
  render(moments, L) {
    if (this.lost) return; this.fit(); const gl = this.gl, T = this.targets, w = this.w, h = this.h, mid = moments[moments.length >> 1], sun = V3.unit(L.sun), [sr, su] = facing(sun), many = moments.length > 1 && this.half; if (!many) moments = [mid];
    const R = L.reach, S = this.shadeSize, sunSee = mat4(new Float32Array([1 / R, 0, 0, 0, 0, 1 / R, 0, 0, 0, 0, -1 / (R * 2.4), 0, 0, 0, 0, 1]), viewFrom(sr, su, sun, [0, 0, -.6])), shadows = L.shadow > .01; gl.disable(gl.DITHER); gl.depthFunc(gl.LEQUAL);
    const lit = { uSunDir: sun, uSunUp: su, uSunRight: sr, uKey: L.key, uAmb: L.amb, uRim: L.rim, uShadow: shadows ? L.shadow : 0, uShade: this.shade, uSun: sunSee, uSoft: L.soft / R / 2 * .22 }; const one = V_ONE;
    if (many) { this.sumTarget(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.sumF); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    moments.forEach((m, k) => {
      const v = this.see(m.cam), sort = c => (c.x - v.eye[0]) ** 2 + (c.y - v.eye[1]) ** 2 + (c.z - v.eye[2]) ** 2, clear = c => SEE_THROUGH.has(c.stuff) || c.alpha < .995, solid = m.charms.filter(c => !clear(c)).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0), glass = m.charms.filter(clear).sort((a, b) => sort(b) - sort(a)), all = [...solid, ...glass]; for (const c of all) this.shape(c.name); this.send(all);
      if (shadows) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadeF); gl.viewport(0, 0, S, S); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); if (all.length) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 4); this.use(this.shadeP, { uSee: sunSee, uWorld: m.copies[0].charmWorld || one }); const cast = all.filter(c => c.stuff !== 'Light' && c.stuff !== 'Bubble'); if (cast.length < all.length) this.send(cast); this.runs(cast); if (cast.length < all.length) this.send(all); gl.disable(gl.POLYGON_OFFSET_FILL); } }
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const lamps = m.lamps.slice(0, LAMPS), at = new Float32Array(LAMPS * 4), col = new Float32Array(LAMPS * 3); lamps.forEach((q, i) => { at.set(q.at, i * 4); col.set(q.rgb, i * 3); });
      m.copies.forEach((C, n) => {
        const size = C.size ?? 1; if (m.copies.length > 1 && m.copies.some(q => q.size !== undefined)) this.send(all.map(c => ({ ...c, s: c.s * size })));
        if (n) gl.clear(gl.DEPTH_BUFFER_BIT); const world = C.world || one, g = this.grids[C.light ? 1 : 0], charm = { ...lit, uSee: v.m, uWorld: C.charmWorld || world, uEye: v.eye, uFwd: v.fwd, uMood: this.mood, uScene: T.glass, uRes: [w, h], uGlow: 1, uPxDepth: .30, uDawn: m.dawn || [0, 0] };
        const layer = i => { const l = this.layers_[i]; if (!l) return; gl.disable(gl.CULL_FACE); gl.bindVertexArray(g.vao); this.use(this.layerP, { ...lit, uSee: v.m, uWorld: world, uEye: v.eye, uFwd: v.fwd, uColour: l.colour, uDepths: l.depth, uPhoto: L.photo, uSpin: L.spin, uFar: L.far, uOut: C.panel && C.panel[3] > 0 ? 0 : i ? .16 : L.out || .5, uDeep: [L.deep * (m.deep ?? 1) * (C.deep ?? 1), L.middle, (i ? L.apart * i : -L.back) + (m.open || 0) * (i ? i * .55 : -.35), 1], uPanel: C.panel || [0, 0, 0, 0], uHole: C.hole || 0, uAlpha: C.alpha ?? 1, uNear: i && L.fade || [.10, .42], uBase: i ? 0 : 1, uRelief: L.relief, uDawn: m.dawn || [0, 0], uLamps: lamps.length }); if (lamps.length) { gl.uniform4fv(this.layerP.u.uLampAt.at, at); gl.uniform3fv(this.layerP.u.uLampCol.at, col); } gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0); };
        const solids = C.charms === false ? [] : solid, clears = C.charms === false ? [] : glass; if (L.photoBack || L.onlyBase) layer(0); if (solids.length) { gl.enable(gl.CULL_FACE); this.use(this.charmP, charm); this.runs(solids); } if (!L.onlyBase) for (let i = L.photoBack ? 1 : L.keep || 1; i < this.layers_.length; i++) layer(i);
        if (clears.length) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.glassF); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms); gl.enable(gl.CULL_FACE); this.use(this.charmP, charm); this.runs(clears, solid.length); }
        const F = C.charms === false || size < .5 ? [] : m.flares; if (F.length) { const d = new Float32Array(F.flatMap(f => [...f.at, f.size, ...f.rgb, f.a, f.star ? 1 : 0, f.turn || 0])); gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(this.flareVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.flares); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); this.use(this.flareP, { uSee: v.m, uWorld: C.charmWorld || world, uRight: v.r, uUp: v.u }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, F.length); gl.depthMask(true); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
      });
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.flat); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); if (k === moments.length >> 1) gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      if (many) { gl.bindFramebuffer(gl.FRAMEBUFFER, T.sumF); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.CULL_FACE); gl.bindVertexArray(this.empty); this.use(this.copyP, { uScene: T.colour, uShare: m.share ?? 1 / moments.length }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    });
    const v = this.see(mid.cam); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.bindVertexArray(this.empty);
    this.use(this.finishP, { uEye: v.eye, uFwd: v.fwd, uRight: v.r, uUp: v.u, uTan: v.tan, uScene: many ? T.sum : T.colour, uDepth: T.depth, uBackPic: L.moodBack ? this.mood : this.pic, uRes: [w, h], uFloor: -100, uReach: 3, uTarget: [0, 0, 0], ...L.finish }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
  }
}
const V_ONE = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
// Moves a whole copy of the scene: size, turn, place
function worldOf({ s = 1, yaw = 0, pitch = 0, roll = 0, x = 0, y = 0, z = 0 } = {}) { const [r, u, f] = turned(yaw, pitch, roll); return new Float32Array([r[0] * s, r[1] * s, r[2] * s, 0, u[0] * s, u[1] * s, u[2] * s, 0, f[0] * s, f[1] * s, f[2] * s, 0, x, y, z, 1]); }
