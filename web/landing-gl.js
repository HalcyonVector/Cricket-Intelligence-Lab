/* The landing page's renderer: a cricket ground at dusk under the floodlights, pink balls, their
   shadows and the stumps, in plain WebGL 2. World units are metres: the pitch runs along X with its
   middle at the origin, Y runs across, Z up. The boundary is an oval 68 by 62 metres from the middle.
   Balls are drawn as shaded discs rather than meshes, so a few thousand of them cost one draw call, and
   each one softens with its distance from the point in focus, as it would through a long lens.
   The approach is FootIQ's renderer (same author), redrawn for a cricket ground. */
window.landingGL = canvas => {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
  if (!gl) return null;

  const CAMERA = `
    uniform vec3 uEye, uRight, uUp, uFwd; uniform vec2 uFocal, uShift, uView;
    vec4 toClip(vec3 p){ vec3 d = p - uEye; float z = dot(d, uFwd);
      return vec4(dot(d, uRight) * uFocal.x + uShift.x * z, dot(d, uUp) * uFocal.y + uShift.y * z, z * 1.002 - .4, z); }
    float depthOf(vec3 p){ return dot(p - uEye, uFwd); }`;
  const HAZE = `
    uniform vec3 uDeep, uHaze, uPool, uTurf, uTurfLit, uSand; uniform float uSeed;
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec3 dither(vec3 c){ return c + (hash(gl_FragCoord.xy + uSeed) - .5) / 160.; }`;
  const LIGHT = `const vec3 KEY = normalize(vec3(-.45, .42, .78)); const vec3 FILL = normalize(vec3(.6, -.7, .3));`;

  // the dusk sky over the far stands, and the ground itself
  const GROUND = [`#version 300 es
    in vec2 aPos; out vec2 vNdc; void main(){ vNdc = aPos; gl_Position = vec4(aPos, .9999, 1.); }`, `#version 300 es
    precision highp float; in vec2 vNdc; out vec4 oCol;
    uniform vec3 uEye, uRight, uUp, uFwd; uniform vec2 uFocal, uShift; uniform float uLines;
    ${HAZE}
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
    float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h); }
    // the white lines: both popping and bowling creases, the return creases, the 30-yard circle and the rope
    float chalk(vec2 p){
      float d = 1e3;
      for (float e = -1.; e <= 1.; e += 2.) {
        d = min(d, seg(p, vec2(e * 8.84, -1.83), vec2(e * 8.84, 1.83)));
        d = min(d, seg(p, vec2(e * 10.06, -1.32), vec2(e * 10.06, 1.32)));
        d = min(d, seg(p, vec2(e * 8.84, 1.32), vec2(e * 11.0, 1.32)));
        d = min(d, seg(p, vec2(e * 8.84, -1.32), vec2(e * 11.0, -1.32)));
      }
      float r = length(p), ang = atan(p.y, p.x);
      float ring = abs(r - 27.43) + step(.5, fract(ang * 18. / 3.14159)) * 1e3;          // the inner circle is a dashed ring of discs
      return min(d, ring); }
    void main(){
      vec3 ray = uFwd + uRight * (vNdc.x - uShift.x) / uFocal.x + uUp * (vNdc.y - uShift.y) / uFocal.y;
      float up = normalize(ray).z;
      vec3 sky = mix(uHaze, uDeep, pow(smoothstep(-.02, .5, up), .55));
      if (ray.z > -1e-4) { oCol = vec4(dither(sky), 1.); return; }
      float t = -uEye.z / ray.z; vec2 p = uEye.xy + ray.xy * t; float px = fwidth(p.x) + fwidth(p.y);
      float far = smoothstep(60., 200., t), r = length(p / vec2(68., 62.)), rad = length(p);
      // mown rings round the middle, then the blades: two scales of noise that give out before they can shimmer
      float band = smoothstep(-.16, .16, sin(rad * 3.14159 / 4.)) - .5;
      float lit = 1. + band * .12 * (1. - far);
      lit += (noise(p * vec2(1.0, .8)) - .5) * .10;
      lit += (noise(p * vec2(9., 22.)) - .5) * .30 * smoothstep(.16, .02, px);
      lit += (noise(p * vec2(31., 70.)) - .5) * .36 * smoothstep(.05, .006, px);
      float pool = exp(-pow(length((p - uPool.xy) * vec2(1., .92)) / uPool.z, 2.) * 1.1);
      vec3 turf = mix(uTurf, uTurfLit, pool) * lit;
      turf += vec3(.10, .06, .08) * pow(pool, 3.);                                       // where the floodlights meet
      // beyond the rope: the darker apron that runs to the stands
      turf = mix(turf, uTurf * .55 * lit, smoothstep(.985, 1.04, r));
      // the pitch: 22 yards of rolled clay, a little worn on a good length
      float strip = step(abs(p.x), 11.0) * step(abs(p.y), 1.52);
      float worn = exp(-pow((abs(p.x) - 6.) / 2.6, 2.)) * .18 + (noise(p * vec2(4., 14.)) - .5) * .16;
      vec3 clay = uSand * (mix(.55, 1.08, pool) + worn) * (1. - .08 * smoothstep(1.2, 1.52, abs(p.y)));
      float edge = smoothstep(px, -px, max(abs(p.x) - 11.0, abs(p.y) - 1.52));
      turf = mix(turf, clay, edge * (1. - far));
      float w = .05, line = 1. - smoothstep(w - px * .6, w + px * .6, chalk(p)); line *= min(1., .1 / max(px, .02));
      float rope = 1. - smoothstep(.11 - px * .6, .11 + px * .6, abs(r - 1.) * 64.); rope *= min(1., .16 / max(px, .02));
      turf = mix(turf, vec3(.93, .89, .84) * (.4 + .6 * pool), line * uLines);
      turf = mix(turf, vec3(.95, .90, .86) * (.35 + .65 * pool), rope * .85);
      vec3 c = mix(turf, uHaze, max(far, 1. - smoothstep(0., .035, -up)));
      oCol = vec4(dither(mix(uDeep, c, clamp(.18 + pool * 1.1 + far, 0., 1.))), 1.);
    }`];

  // soft shadows on the grass: they spread and lighten as a ball rises
  const SHADOW = [`#version 300 es
    in vec2 aPos; in vec4 aBall; in vec4 aTint; ${CAMERA} out vec2 vUv; out float vA;
    const vec3 KEY = vec3(-.45, .42, .78);
    void main(){ float r = aBall.w, z = max(0., aBall.z - r), s = r * (1.28 + z * .10) + z * .05; vUv = aPos;
      vec2 dir = normalize(-KEY.xy), q = dir * aPos.x * s * 1.35 + vec2(-dir.y, dir.x) * aPos.y * s;
      vec3 p = vec3(aBall.xy - KEY.xy / KEY.z * (z + r * .42) + q, .01);
      vA = aTint.a * .7 / (1. + z * .30); gl_Position = toClip(p); }`, `#version 300 es
    precision highp float; in vec2 vUv; in float vA; out vec4 oCol;
    void main(){ float d = dot(vUv, vUv); if (d > 1.) discard; oCol = vec4(.03, .015, .04, vA * pow(1. - d, 1.25)); }`];

  const BALL = [`#version 300 es
    in vec2 aPos; in vec4 aBall; in vec4 aTint; in vec4 aSpin; ${CAMERA} uniform float uFocus, uAperture;
    out vec2 vUv; out vec4 vTint; out vec4 vSpin; out float vSoft, vPx, vHigh, vFog; out vec3 vAt;
    void main(){ float z = depthOf(aBall.xyz), px = aBall.w * uFocal.y * uView.y * .5 / max(z, .1);
      float blur = min(uView.y * .05, uAperture * uView.y * abs(1. / max(z, .1) - 1. / uFocus));
      float grow = (px + blur + 1.) / px; vUv = aPos * grow; vSoft = (blur + .9) / px; vPx = px;
      vTint = aTint; vTint.a *= mix(1., 1. / (grow * grow), .55); vSpin = aSpin; vHigh = aBall.z / aBall.w; vAt = aBall.xyz; vFog = smoothstep(90., 220., z);
      gl_Position = z < .6 ? vec4(2., 2., 2., 1.) : toClip(aBall.xyz + (uRight * aPos.x + uUp * aPos.y) * aBall.w * grow - uFwd * aBall.w); }`, `#version 300 es
    precision highp float; in vec2 vUv; in vec4 vTint; in vec4 vSpin; in float vSoft, vPx, vHigh, vFog; in vec3 vAt; out vec4 oCol;
    uniform vec3 uRight, uUp, uFwd; ${HAZE} ${LIGHT}
    vec3 turn(vec3 v, vec4 q){ float s = sin(q.w), c = cos(q.w); return v * c + cross(q.xyz, v) * s + q.xyz * dot(q.xyz, v) * (1. - c); }
    void main(){
      float d = length(vUv), edge = 1. - smoothstep(1. - min(vSoft, .95), 1. + vSoft, d); if (edge * vTint.a < .004) discard;
      vec2 u = d > .985 ? vUv * .985 / d : vUv; float h = sqrt(max(0., 1. - dot(u, u)));
      vec3 n = normalize(uRight * u.x + uUp * u.y - uFwd * h), v = -uFwd;
      float fine = smoothstep(3., 8., vPx) * (1. - smoothstep(.25, .8, vSoft)), aa = 1.2 / vPx;
      // a cricket ball: two leather halves meeting at a raised seam, with a row of stitches either side
      vec3 m = turn(n, vSpin); float s = m.z, ang = atan(m.y, m.x);
      float seam = 1. - smoothstep(.05, .05 + aa, abs(s));
      float rows = 1. - smoothstep(.0, .009 + aa * .5, abs(abs(s) - .03));
      float dash = smoothstep(.2, .32, fract(ang * 16. / 3.14159)) * (1. - smoothstep(.62, .74, fract(ang * 16. / 3.14159)));
      float quarter = (1. - smoothstep(.004, .008 + aa, abs(m.x))) * (1. - seam);
      vec3 skin = vTint.rgb * (1. - seam * .22 * fine) * (1. - quarter * .12 * fine);
      skin = mix(skin, vec3(.06, .04, .05), rows * dash * .85 * fine);
      float key = max(0., dot(n, KEY)), fill = max(0., dot(n, FILL)), sky = .5 + .5 * n.z;
      float ground = mix(.45, 1., smoothstep(-.9, .5, n.z + (vHigh - 1.) * .22));          // the grass closes in underneath
      float pool = exp(-pow(length(vAt.xy - uPool.xy) / (uPool.z * 1.15), 2.));
      vec3 c = skin * (vec3(1.0, .93, .86) * key * .98 + vec3(.62, .55, .86) * fill * .26 + mix(vec3(.16, .10, .18), vec3(.46, .36, .48), sky)) * ground;
      vec3 r = reflect(-v, n); float spec = pow(max(0., dot(r, KEY)), 54.) * .6 + pow(max(0., dot(r, FILL)), 22.) * .10;
      float rim = pow(1. - max(0., dot(n, v)), 3.5); c += spec * vec3(1., .95, .9) * (1. - seam * .6) + rim * vec3(.62, .48, .66) * .32 * sky;
      c *= mix(.45, 1.12, pool); c = mix(c, uHaze, vFog * .85);
      oCol = vec4(dither(c), edge * vTint.a);
    }`];

  // stumps, bails and the paths of the big hits: lines with a real width
  const CORD = [`#version 300 es
    in vec2 aPos; in vec3 aFrom; in vec3 aTo; in vec4 aLook; in float aThick; ${CAMERA} out vec4 vLook; out float vSide, vRound;
    void main(){ vec4 a = toClip(aFrom), b = toClip(aTo); float s = aPos.x * .5 + .5; vec4 p = mix(a, b, s);
      vec2 dir = normalize((b.xy / b.w - a.xy / a.w) * uView + 1e-6); float px = aThick * uFocal.y * uView.y * .5 / p.w, wide = max(px, 1.);
      vLook = aLook; vLook.a *= min(1., px / wide + .12); vSide = aPos.y; vRound = step(2.5, px);
      p.xy += vec2(-dir.y, dir.x) * aPos.y * wide / uView * 2. * p.w * .5 ; if (a.w < .6 || b.w < .6) p = vec4(2., 2., 2., 1.); gl_Position = p; }`, `#version 300 es
    precision highp float; in vec4 vLook; in float vSide, vRound; out vec4 oCol;
    void main(){ float h = sqrt(max(0., 1. - vSide * vSide)); oCol = vec4(vLook.rgb * mix(1., .42 + .62 * h + .14 * vSide, vRound), vLook.a * smoothstep(0., .45, h)); }`];

  function program([vs, fs]) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src.trim()); gl.compileShader(s); gl.attachShader(p, s);
    }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) + gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join(""));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
    return { p, u, at: name => gl.getAttribLocation(p, name) };
  }

  let ground, shadow, ball, cord, quad, balls, cords, vaoGround, vaoShadow, vaoBall, vaoCord;
  const BALL_STRIDE = 12, CORD_STRIDE = 11;
  function build() {
    ground = program(GROUND); shadow = program(SHADOW); ball = program(BALL); cord = program(CORD);
    quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    balls = gl.createBuffer(); cords = gl.createBuffer();
    const vao = (prog, buffer, stride, parts) => {
      const v = gl.createVertexArray(); gl.bindVertexArray(v);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(prog.at("aPos")); gl.vertexAttribPointer(prog.at("aPos"), 2, gl.FLOAT, false, 0, 0);
      if (buffer) gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (const [name, n, from] of parts) { const a = prog.at(name); if (a < 0) continue; gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, n, gl.FLOAT, false, stride * 4, from * 4); gl.vertexAttribDivisor(a, 1); }
      return v;
    };
    const parts = [["aBall", 4, 0], ["aTint", 4, 4], ["aSpin", 4, 8]];
    vaoGround = vao(ground, null, 0, []); vaoShadow = vao(shadow, balls, BALL_STRIDE, parts); vaoBall = vao(ball, balls, BALL_STRIDE, parts);
    vaoCord = vao(cord, cords, CORD_STRIDE, [["aFrom", 3, 0], ["aTo", 3, 3], ["aLook", 4, 6], ["aThick", 1, 10]]);
  }
  build();

  const use = (prog, cam, w, h) => {
    const { u } = prog; gl.useProgram(prog.p);
    const set = (n, ...v) => { if (u[n]) gl[`uniform${v.length}f`](u[n], ...v); };
    set("uEye", ...cam.eye); set("uRight", ...cam.right); set("uUp", ...cam.up); set("uFwd", ...cam.fwd);
    set("uFocal", 2 * cam.f / cam.w, 2 * cam.f / cam.h); set("uShift", ...cam.shift); set("uView", w, h);
    set("uDeep", ...cam.deep); set("uHaze", ...cam.haze); set("uPool", ...cam.pool); set("uLines", cam.lines);
    set("uTurf", ...cam.turf); set("uTurfLit", ...cam.turfLit); set("uSand", ...cam.sand);
    set("uFocus", cam.focus); set("uAperture", cam.aperture); set("uSeed", 0);
  };

  return {
    BALL_STRIDE, CORD_STRIDE, gl, rebuild: build,
    draw(cam, ballData, ballCount, cordData, cordCount) {
      const w = canvas.width, h = canvas.height; gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
      use(ground, cam, w, h); gl.bindVertexArray(vaoGround); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      if (ballCount) {
        gl.bindBuffer(gl.ARRAY_BUFFER, balls); gl.bufferData(gl.ARRAY_BUFFER, ballData.subarray(0, ballCount * BALL_STRIDE), gl.DYNAMIC_DRAW);
        use(shadow, cam, w, h); gl.bindVertexArray(vaoShadow); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, ballCount);
      }
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      if (cordCount) {
        gl.bindBuffer(gl.ARRAY_BUFFER, cords); gl.bufferData(gl.ARRAY_BUFFER, cordData.subarray(0, cordCount * CORD_STRIDE), gl.DYNAMIC_DRAW);
        use(cord, cam, w, h); gl.bindVertexArray(vaoCord); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cordCount);
      }
      gl.depthMask(false);
      if (ballCount) { use(ball, cam, w, h); gl.bindVertexArray(vaoBall); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, ballCount); }
      gl.depthMask(true);
    },
  };
};
