'use strict';

/* ---------- WebGL2 renderer: points -> pen buffer -> letters -> bloom ---------- */

const PEN_SAMPLES_X = 3, PEN_SAMPLES_Y = 4;
const MONO = 'ui-monospace,SFMono-Regular,Menlo,Consolas,"DejaVu Sans Mono",monospace';
const CHARSET = 'abcdefghijklmnopqrstuvwxyz·*+';

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src);
  return s;
}

function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    u[info.name.replace('[0]', '')] = gl.getUniformLocation(p, info.name);
  }
  return { p, u };
}

const VS_POINTS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPosA;
layout(location=1) in vec3 aPosB;
layout(location=2) in vec3 aNrm;
layout(location=3) in vec3 aCol;
layout(location=4) in vec3 aPivot;
layout(location=5) in float aSway;
layout(location=6) in vec4 aMat;
layout(location=7) in vec2 aGrow;
layout(location=8) in float aGroup;

uniform mat4 uProj;
uniform float uBloom[12];
uniform vec3 uRise[12];
uniform float uGrowAmt[8];
uniform vec2 uSwayVec;
uniform float uPointSize;
uniform vec3 uLight, uHalf, uKeyCol, uAmbCol, uFillCol, uGlowCol;
uniform float uPower, uAmb, uEmber, uDawn;

out vec3 vCol;
out float vDepth;
out float vKind;

void main() {
  vec3 pos = aPosB;
  if (aGroup > -0.5) {
    int g = int(aGroup + 0.5);
    pos = mix(aPosA, aPosB, uBloom[g]) + uRise[g];
  }
  int cls = int(aGrow.x + 0.5);
  float gr = uGrowAmt[cls];
  float f = clamp((gr - aGrow.y) * 6.0, 0.0, 1.0);
  pos = mix(aPivot, pos, f);
  pos.xy += aSway * uSwayVec;

  vec3 n = normalize(aNrm);
  float facing = dot(n, uLight);
  float lit = clamp((facing + 0.12) * 0.892857, 0.0, 1.0);
  lit = lit * sqrt(lit);
  float thin = aMat.w;
  if (thin > 0.0) {
    float back = 0.35 - facing;
    if (back > 0.0) lit += thin * 0.30 * back;
  }
  float kind = aMat.x, gloss = aMat.z, glow = aMat.y;
  float gleam = 0.0;
  if (gloss > 0.0 || kind > 4.5) {
    float sh = dot(n, uHalf);
    if (sh > 0.0) {
      float s2 = sh * sh, s4 = s2 * s2, s8 = s4 * s4;
      if (kind > 4.5) gleam = 0.72 * s8 * s8 * s8 * s2 + 0.18 * s4 * sh;
      else gleam = gloss * s8 * s4 * s2;
    }
  }
  vec3 c = aCol * (lit * uPower) * uKeyCol + uAmb * uAmbCol;
  if (gleam > 0.0) {
    if (kind > 4.5) c += gleam * uPower * vec3(1.0, 0.894, 0.722);
    else c += vec3(gleam * uPower);
  }
  c += (0.20 * uDawn * clamp(n.x * 0.75 + n.y * 0.15 + n.z * 0.62, 0.0, 1.0)) * uFillCol;
  if (glow > 0.0) c += uEmber * glow * uGlowCol;

  vCol = clamp(c, 0.0, 1.0);
  vKind = kind;
  vDepth = clamp((pos.z + 260.0) / 1800.0, 0.0, 1.0);
  gl_Position = uProj * vec4(pos, 1.0);
  gl_PointSize = uPointSize;
}`;

const FS_POINTS = `#version 300 es
precision highp float;
in vec3 vCol;
in float vDepth;
in float vKind;
layout(location=0) out vec4 outCol;
layout(location=1) out vec4 outKind;
void main() {
  outCol = vec4(vCol, vDepth);
  outKind = vec4(vKind / 255.0, 0.0, 0.0, 1.0);
}`;

const VS_QUAD = `#version 300 es
precision highp float;
layout(location=0) in vec2 aXY;
out vec2 vUV;
void main() {
  vUV = aXY * 0.5 + 0.5;
  gl_Position = vec4(aXY, 0.0, 1.0);
}`;

const FS_LETTER = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 outCol;
uniform sampler2D uPen, uKind, uTable, uAtlas;
uniform vec2 uCell;        // cell size in device pixels
uniform vec2 uCanvas;      // canvas size in device pixels
uniform float uCellLod;    // mip level whose texel spans one cell
uniform float uWordLen[8];
uniform vec2 uLightXY;
uniform vec3 uInk;

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 cell = floor(px / uCell);
  vec2 cellUV = (cell + 0.5) * uCell / uCanvas;
  vec4 pen = textureLod(uPen, cellUV, uCellLod);
  vec3 col = pen.rgb;
  float z = pen.a;

  /* crevice: cells that sit deeper than their neighbourhood go dark */
  float zAvg = textureLod(uPen, cellUV, uCellLod + 3.0).a;
  float gap = clamp((zAvg - z) / 0.008, 0.0, 1.0);
  float nook = 1.0 - 0.74 * (gap * gap * (3.0 - 2.0 * gap));

  /* contact shadow: what stands between this cell and the light */
  vec2 stepUV = uCell / uCanvas;
  float z1 = textureLod(uPen, cellUV + uLightXY * stepUV * 2.2, 0.0).a;
  float z2 = textureLod(uPen, cellUV + uLightXY * stepUV * 5.0, 0.0).a;
  float sh = max(clamp((z1 - z) / 0.010, 0.0, 1.0) * 0.72, clamp((z2 - z) / 0.020, 0.0, 1.0) * 0.46);
  nook *= 1.0 - 0.55 * sh;

  float kind = floor(texture(uKind, cellUV).r * 255.0 + 0.5);
  float len = uWordLen[int(kind)];
  float p = mod(cell.x, len);
  float gi = texture(uTable, vec2((p + 0.5) / 32.0, (kind + 0.5) / 8.0)).r * 255.0;
  vec2 local = fract(px / uCell);
  vec2 fp = floor(local * vec2(5.0, 7.0));
  float cov = texture(uAtlas, vec2((gi * 5.0 + fp.x + 0.5) / 140.0, 1.0 - (fp.y + 0.5) / 7.0)).r;
  float shade = mix(0.52, 1.0, cov);

  outCol = vec4(col * shade * nook * uInk, 1.0);
}`;

const FS_BRIGHT = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 outCol;
uniform sampler2D uSrc;
void main() {
  vec3 c = texture(uSrc, vUV).rgb;
  float l = max(c.r, max(c.g, c.b));
  float k = clamp((l - 0.42) / 0.58, 0.0, 1.0);
  outCol = vec4(c * k * k, 1.0);
}`;

const FS_BLUR = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 outCol;
uniform sampler2D uSrc;
uniform vec2 uDir;
void main() {
  vec3 s = texture(uSrc, vUV).rgb * 0.227027;
  s += (texture(uSrc, vUV + uDir * 1.3846).rgb + texture(uSrc, vUV - uDir * 1.3846).rgb) * 0.316216;
  s += (texture(uSrc, vUV + uDir * 3.2308).rgb + texture(uSrc, vUV - uDir * 3.2308).rgb) * 0.070270;
  outCol = vec4(s, 1.0);
}`;

const FS_COMPOSITE = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 outCol;
uniform sampler2D uScene, uBloom;
uniform float uBloomAmt;
uniform float uSeed;
void main() {
  vec3 c = texture(uScene, vUV).rgb;
  c += texture(uBloom, vUV).rgb * uBloomAmt;
  float luma = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(luma), c, 1.18);
  c = clamp((c - 0.5) * 1.12 + 0.5, 0.0, 1.0);
  vec2 d = vUV - 0.5;
  float vig = 1.0 - 0.55 * dot(d, d);
  c *= vig;
  /* gentle film grain so the dark surround never bands */
  float g = fract(sin(dot(vUV * 1024.0 + uSeed, vec2(12.9898, 78.233))) * 43758.5453);
  c += (g - 0.5) * 0.012;
  outCol = vec4(c, 1.0);
}`;

/* ---------- the renderer ---------- */

class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', {
      antialias: false, alpha: false, depth: false, stencil: false,
      premultipliedAlpha: false, powerPreference: 'high-performance'
    });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    this.canvas = canvas;
    this.progPoints = program(gl, VS_POINTS, FS_POINTS);
    this.progLetter = program(gl, VS_QUAD, FS_LETTER);
    this.progBright = program(gl, VS_QUAD, FS_BRIGHT);
    this.progBlur = program(gl, VS_QUAD, FS_BLUR);
    this.progComp = program(gl, VS_QUAD, FS_COMPOSITE);

    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.quadVAO = gl.createVertexArray();
    gl.bindVertexArray(this.quadVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, VERT, gl.STATIC_DRAW);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const stride = VSTRIDE * 4;
    const attr = (loc, size, off) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off * 4);
    };
    attr(0, 3, 0); attr(1, 3, 3); attr(2, 3, 6); attr(3, 3, 9); attr(4, 3, 12);
    attr(5, 1, 15); attr(6, 4, 16); attr(7, 2, 20); attr(8, 1, 22);
    gl.bindVertexArray(null);

    this.atlas = gl.createTexture();
    this.table = gl.createTexture();
    this.penTex = null; this.kindTex = null; this.penFBO = null; this.penDepth = null;
    this.letterTex = null; this.letterFBO = null;
    this.bloomA = null; this.bloomB = null; this.bloomFA = null; this.bloomFB = null;
    this.resize();
  }

  tex2d(w, h, internal, format, type, filter, mips) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  fboWith(attachments) {
    const gl = this.gl;
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    const bufs = [];
    attachments.forEach((t, i) => {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
      bufs.push(gl.COLOR_ATTACHMENT0 + i);
    });
    gl.drawBuffers(bufs);
    return f;
  }

  resize() {
    const gl = this.gl;
    const box = this.canvas.parentElement.getBoundingClientRect();
    const vw = Math.max(240, box.width), vh = Math.max(320, box.height);
    let w = Math.min(vw, vh * 9 / 16), h = w * 16 / 9;
    if (h > vh) { h = vh; w = h * 9 / 16; }
    const dpr = Math.min(this.dprCap || 2, window.devicePixelRatio || 1);
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    this.cssW = w; this.cssH = h; this.dpr = dpr;
    this.w = W; this.h = H;
    this.canvas.width = W; this.canvas.height = H;
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';

    this.cellW = Math.max(4, Math.round(5 * W / 780));
    this.cellH = Math.max(6, Math.round(this.cellW * 7 / 5));
    this.cols = Math.floor(W / this.cellW);
    this.rows = Math.floor(H / this.cellH);
    this.penW = this.cols * PEN_SAMPLES_X;
    this.penH = this.rows * PEN_SAMPLES_Y;
    this.cellLod = Math.log2(this.penW / this.cols);

    if (this.penTex) gl.deleteTexture(this.penTex);
    if (this.kindTex) gl.deleteTexture(this.kindTex);
    if (this.letterTex) gl.deleteTexture(this.letterTex);
    [this.bloomA, this.bloomB].forEach(t => t && gl.deleteTexture(t));
    [this.penFBO, this.letterFBO, this.bloomFA, this.bloomFB].forEach(f => f && gl.deleteFramebuffer(f));

    this.penTex = this.tex2d(this.penW, this.penH, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, true);
    this.kindTex = this.tex2d(this.penW, this.penH, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST, false);
    this.penFBO = this.fboWith([this.penTex, this.kindTex]);
    this.penDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.penDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, this.penW, this.penH);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.penDepth);

    this.letterTex = this.tex2d(W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, false);
    this.letterFBO = this.fboWith([this.letterTex]);
    this.bw = Math.max(8, Math.round(W / 4));
    this.bh = Math.max(8, Math.round(H / 4));
    this.bloomA = this.tex2d(this.bw, this.bh, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, false);
    this.bloomB = this.tex2d(this.bw, this.bh, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, false);
    this.bloomFA = this.fboWith([this.bloomA]);
    this.bloomFB = this.fboWith([this.bloomB]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.buildAtlas();
    this.buildTable();
  }

  buildAtlas() {
    const gl = this.gl;
    const GW = 5, GH = 7, n = CHARSET.length, SS = 16;
    const big = document.createElement('canvas');
    big.width = n * GW * SS; big.height = GH * SS;
    const bg = big.getContext('2d');
    bg.fillStyle = '#fff';
    bg.textBaseline = 'top';
    bg.textAlign = 'center';
    bg.font = (GH * SS * 1.02).toFixed(1) + 'px ' + MONO;
    for (let i = 0; i < n; i++) bg.fillText(CHARSET[i], i * GW * SS + GW * SS * 0.5, -SS * 0.4);
    const src = bg.getImageData(0, 0, big.width, big.height).data;
    const out = new Uint8Array(n * GW * GH);
    for (let i = 0; i < n; i++) {
      for (let fy = 0; fy < GH; fy++) {
        for (let fx = 0; fx < GW; fx++) {
          let sum = 0;
          for (let sy = 0; sy < SS; sy++) {
            for (let sx = 0; sx < SS; sx++) {
              const px = i * GW * SS + fx * SS + sx;
              const py = fy * SS + sy;
              sum += src[(py * big.width + px) * 4 + 3];
            }
          }
          out[fy * (n * GW) + i * GW + fx] = sum / (SS * SS) > 78 ? 255 : 0;
        }
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, n * GW, GH, 0, gl.RED, gl.UNSIGNED_BYTE, out);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  buildTable() {
    const gl = this.gl;
    const data = new Uint8Array(32 * 8);
    this.wordLen = new Float32Array(8);
    for (let k = 0; k < 8; k++) {
      const w = WORDS[k] || '';
      this.wordLen[k] = Math.max(1, w.length);
      for (let i = 0; i < 32; i++) {
        const ch = w ? w[i % w.length] : ' ';
        data[k * 32 + i] = Math.max(0, CHARSET.indexOf(ch));
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.table);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 32, 8, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  quadPass(prog, target, w, h, setup) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, w, h);
    gl.useProgram(prog.p);
    gl.bindVertexArray(this.quadVAO);
    setup(prog.u);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  draw(state) {
    const gl = this.gl;
    const W = this.w, H = this.h;

    /* 1. splat the bouquet into the pen buffer */
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.penFBO);
    gl.viewport(0, 0, this.penW, this.penH);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const P = this.progPoints;
    gl.useProgram(P.p);
    const u = P.u;
    const worldH = 600 * H / W;
    const proj = new Float32Array([
      2 / 600, 0, 0, 0,
      0, -2 / worldH, 0, 0,
      0, 0, -1 / 400, 0,
      -(CAMERA_X * 2 / 600), CAMERA_Y * 2 / worldH, 0, 1
    ]);
    gl.uniformMatrix4fv(u.uProj, false, proj);
    gl.uniform1fv(u.uBloom, state.bloom);
    gl.uniform3fv(u.uRise, state.rise);
    gl.uniform1fv(u.uGrowAmt, state.grow);
    gl.uniform2fv(u.uSwayVec, state.sway);
    gl.uniform1f(u.uPointSize, 3.8);
    gl.uniform3fv(u.uLight, state.light);
    gl.uniform3fv(u.uHalf, state.half);
    gl.uniform3fv(u.uKeyCol, state.key);
    gl.uniform3fv(u.uAmbCol, state.ambCol);
    gl.uniform3fv(u.uFillCol, state.fillCol);
    gl.uniform3fv(u.uGlowCol, state.glowCol);
    gl.uniform1f(u.uPower, state.power);
    gl.uniform1f(u.uAmb, state.amb);
    gl.uniform1f(u.uEmber, state.ember);
    gl.uniform1f(u.uDawn, state.dawn);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.POINTS, 0, VCOUNT);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);

    gl.bindTexture(gl.TEXTURE_2D, this.penTex);
    gl.generateMipmap(gl.TEXTURE_2D);

    /* 2. letters */
    const L = this.progLetter;
    this.quadPass(L, this.letterFBO, W, H, uu => {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.penTex);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.kindTex);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.table);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.atlas);
      gl.uniform1i(uu.uPen, 0); gl.uniform1i(uu.uKind, 1); gl.uniform1i(uu.uTable, 2); gl.uniform1i(uu.uAtlas, 3);
      gl.uniform2f(uu.uCell, this.cellW, this.cellH);
      gl.uniform2f(uu.uCanvas, W, H);
      gl.uniform1f(uu.uCellLod, this.cellLod);
      gl.uniform1fv(uu.uWordLen, this.wordLen);
      gl.uniform3f(uu.uInk, 1.16, 1.12, 1.04);
      gl.uniform2f(uu.uLightXY, state.light[0], -state.light[1]);
    });

    /* 3. bloom */
    const B = this.progBright;
    this.quadPass(B, this.bloomFA, this.bw, this.bh, uu => {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.letterTex);
      gl.uniform1i(uu.uSrc, 0);
    });
    const K = this.progBlur;
    this.quadPass(K, this.bloomFB, this.bw, this.bh, uu => {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.bloomA);
      gl.uniform1i(uu.uSrc, 0);
      gl.uniform2f(uu.uDir, 1 / this.bw, 0);
    });
    this.quadPass(K, this.bloomFA, this.bw, this.bh, uu => {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.bloomB);
      gl.uniform1i(uu.uSrc, 0);
      gl.uniform2f(uu.uDir, 0, 1 / this.bh);
    });

    /* 4. composite */
    const C = this.progComp;
    this.quadPass(C, null, W, H, uu => {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.letterTex);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.bloomA);
      gl.uniform1i(uu.uScene, 0); gl.uniform1i(uu.uBloom, 1);
      gl.uniform1f(uu.uBloomAmt, 0.55);
      gl.uniform1f(uu.uSeed, state.seed);
    });
  }
}
