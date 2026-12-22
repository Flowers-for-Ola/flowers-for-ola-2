'use strict';

/* ---------- the character painter: samples -> cells -> glyph pixels ---------- */

const MONO = 'ui-monospace,SFMono-Regular,Menlo,Consolas,"DejaVu Sans Mono",monospace';
const CHARSET = 'abcdefghijklmnopqrstuvwxyz·*+';

class Painter {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.text = document.createElement('canvas');
    this.textCtx = this.text.getContext('2d');
    this.small = document.createElement('canvas');
    this.smallCtx = this.small.getContext('2d');
    this.glowA = document.createElement('canvas');
    this.glowACtx = this.glowA.getContext('2d');
  }

  resize() {
    const box = this.canvas.parentElement.getBoundingClientRect();
    const vw = Math.max(240, box.width), vh = Math.max(320, box.height);
    let w = Math.min(vw, vh * 9 / 16);
    let h = w * 16 / 9;
    if (h > vh) { h = vh; w = h * 9 / 16; }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = Math.round(w * dpr);
    this.h = Math.round(h * dpr);
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';

    const cols = Math.round(clamp(this.w / (4.4 * (this.quality || 1)), 110, 220));
    const cw = Math.max(2, Math.floor(this.w / cols));
    const cols2 = Math.floor(this.w / cw);
    const chh = Math.max(3, Math.round(cw / 0.6 * 0.92));
    const rows = Math.floor(this.h / chh);
    this.cols = cols2; this.rows = rows;
    this.cw = cw; this.chh = chh;
    this.cellW = cw; this.cellH = chh;
    this.fontSize = cw / 0.6;
    this.gridW = cols2 * cw;
    this.gridH = rows * chh;

    this.sw = cols2 * 2; this.sh = rows * 3;
    const k = this.sw / FRAME_WIDTH;
    const shiftX = this.sw / 2 - CAMERA_X * k;
    const shiftY = this.sh / 2 - CAMERA_Y * k;
    penResize(this.sw, this.sh, k, shiftX, shiftY);
    this.k = k; this.shiftX = shiftX; this.shiftY = shiftY;

    const n = cols2 * rows;
    this.cellR = new Float32Array(n);
    this.cellG = new Float32Array(n);
    this.cellB = new Float32Array(n);
    this.cellK = new Uint8Array(n);
    this.cellZ = new Float32Array(n);
    this.cellGlow = new Float32Array(n);
    this.chars = new Uint16Array(n);
    this.nearBuf = new Float32Array(n);
    this.blurBuf = new Float32Array(n);

    this.text.width = this.w; this.text.height = this.h;
    this.textImg = this.textCtx.createImageData(this.w, this.h);
    this.pix32 = new Uint32Array(this.textImg.data.buffer);

    this.small.width = cols2; this.small.height = rows;
    this.smallImg = this.smallCtx.createImageData(cols2, rows);
    this.glowA.width = Math.max(1, cols2 >> 1); this.glowA.height = Math.max(1, rows >> 1);

    this.buildGlyphs();
  }

  setQuality(q) {
    this.quality = q;
    this.resize();
  }

  buildGlyphs() {
    const cw = this.cw, chh = this.chh;
    const c = document.createElement('canvas');
    c.width = cw; c.height = chh;
    const g = c.getContext('2d');
    g.font = `${this.fontSize.toFixed(2)}px ${MONO}`;
    g.textBaseline = 'top';
    g.textAlign = 'left';
    g.fillStyle = '#fff';
    this.glyphs = {};
    for (const ch of CHARSET) {
      g.clearRect(0, 0, cw, chh);
      g.fillText(ch, 0, 0);
      const d = g.getImageData(0, 0, cw, chh).data;
      const m = new Uint8Array(cw * chh);
      for (let i = 0; i < cw * chh; i++) m[i] = d[i * 4 + 3] > 110 ? 1 : 0;
      this.glyphs[ch.charCodeAt(0)] = m;
    }
    this.glyphs[32] = new Uint8Array(cw * chh);
  }

  /* shadow test straight out of the depth buffer, marched along the key light */
  shadow(cx, cy, z, lx, ly) {
    let dark = 0;
    for (let s = 4; s <= 64; s += 6) {
      const sx = (cx * 2 + lx * s) | 0;
      const sy = (cy * 3 + ly * s) | 0;
      if (sx < 0 || sy < 0 || sx >= SW || sy >= SH) continue;
      const d = ZB[sy * SW + sx] - z - s * 0.42;
      if (d > 1.2) {
        const w = clamp(1 - s / 84, 0, 1) * clamp(d / 6, 0, 1);
        if (w > dark) dark = w;
      }
    }
    return 1 - 0.62 * dark;
  }

  cells(lx, ly) {
    const cols = this.cols, rows = this.rows;
    const cR = this.cellR, cG = this.cellG, cB = this.cellB, cK = this.cellK, cZ = this.cellZ, cGl = this.cellGlow;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let ar = 0, ag = 0, ab = 0, aGlow = 0, z = -1e9, kind = 0, hit = 0;
        const baseY = r * 3;
        for (let dy = 0; dy < 3; dy++) {
          let idx = (baseY + dy) * SW + c * 2;
          for (let dx = 0; dx < 2; dx++, idx++) {
            if (KD[idx]) { ar += CR[idx]; ag += CG[idx]; ab += CB[idx]; aGlow += GL[idx]; hit++; }
            if (ZB[idx] > z) z = ZB[idx];
            if (KD[idx] > kind) kind = KD[idx];
          }
        }
        const i = r * cols + c;
        const f = hit ? 1 / hit : 0;
        cR[i] = ar * f; cG[i] = ag * f; cB[i] = ab * f;
        cGl[i] = aGlow * f; cK[i] = kind; cZ[i] = z;
      }
    }
    /* crevices: cells that sit below their neighbours go dark, as the source's nook term does */
    const near = this.nearBuf, blur = this.blurBuf;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let m = -1e9;
        const r0 = r > 2 ? r - 3 : 0, r1 = r < rows - 3 ? r + 3 : rows - 1;
        const c0 = c > 2 ? c - 3 : 0, c1 = c < cols - 3 ? c + 3 : cols - 1;
        for (let rr = r0; rr <= r1; rr++) {
          const base = rr * cols;
          for (let cc = c0; cc <= c1; cc++) {
            const v = cZ[base + cc];
            if (v > m) m = v;
          }
        }
        near[r * cols + c] = m;
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let sum = 0, n = 0;
        const r0 = r > 2 ? r - 3 : 0, r1 = r < rows - 3 ? r + 3 : rows - 1;
        const c0 = c > 2 ? c - 3 : 0, c1 = c < cols - 3 ? c + 3 : cols - 1;
        for (let rr = r0; rr <= r1; rr++) {
          const base = rr * cols;
          for (let cc = c0; cc <= c1; cc++) { sum += near[base + cc]; n++; }
        }
        blur[r * cols + c] = sum / n;
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const z = cZ[i];
        if (z < -1e8) { cR[i] = 0; cG[i] = 0; cB[i] = 0; continue; }
        const around = blur[i] > -45 ? blur[i] : -45;
        const gap = clamp((around - z) / 34, 0, 1);
        const nook = 1 - 0.62 * (gap * gap * (3 - 2 * gap));
        const sh = this.shadow(c, r, z, lx, ly);
        const s = (0.45 + 0.55 * sh) * (0.40 + 0.60 * nook);
        cR[i] *= s; cG[i] *= s; cB[i] *= s;
      }
    }
  }

  draw(seconds, heads) {
    const cols = this.cols, rows = this.rows, n = cols * rows;
    this.cells(LX, LY);
    const ctx = this.ctx;
    const cR = this.cellR, cG = this.cellG, cB = this.cellB, cK = this.cellK;
    const chars = this.chars;

    for (let i = 0; i < n; i++) {
      let rr = cR[i], gg = cG[i], bb = cB[i];
      const kind = cK[i];
      let ch = 0;
      if (kind && (rr > 0.030 || gg > 0.030 || bb > 0.030)) {
        const word = WORDS[kind];
        const c = i % cols, r = (i / cols) | 0;
        ch = word.charCodeAt((c + 5 * r) % word.length);
        const gray = 0.30 * rr + 0.59 * gg + 0.11 * bb;
        rr = Math.max(gray + (rr - gray) * 1.22, 0) * 1.34;
        gg = Math.max(gray + (gg - gray) * 1.22, 0) * 1.34;
        bb = Math.max(gray + (bb - gray) * 1.22, 0) * 1.34;
        const peak = rr > gg ? (rr > bb ? rr : bb) : (gg > bb ? gg : bb);
        if (peak > 0.75) {
          const shown = 1 - 0.25 * Math.exp(-(peak - 0.75) / 0.25);
          const f = shown / peak;
          rr *= f; gg *= f; bb *= f;
        }
        if (rr > 1) rr = 1; if (gg > 1) gg = 1; if (bb > 1) bb = 1;
      } else { rr = 0; gg = 0; bb = 0; }
      cR[i] = rr; cG[i] = gg; cB[i] = bb;
      chars[i] = ch;
    }

    /* one pixel per glyph cell: the letter at full colour, the rest of the cell at 62% */
    const buf = this.pix32;
    buf.fill(0xFF000000);
    const cw = this.cw, chh = this.chh, W = this.w, H = this.h;
    const glyphs = this.glyphs;
    for (let r = 0; r < rows; r++) {
      const y0 = r * chh;
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const code = chars[i];
        if (!code) continue;
        const rr = (cR[i] * 255) | 0, gg = (cG[i] * 255) | 0, bb = (cB[i] * 255) | 0;
        const full = 0xFF000000 | (bb << 16) | (gg << 8) | rr;
        const br = (rr * 158 / 255) | 0, bg = (gg * 158 / 255) | 0, bb2 = (bb * 158 / 255) | 0;
        const body = 0xFF000000 | (bb2 << 16) | (bg << 8) | br;
        const m = glyphs[code] || glyphs[32];
        const x0 = c * cw;
        for (let yy = 0; yy < chh; yy++) {
          const dst = (y0 + yy) * W + x0;
          if (y0 + yy >= H) break;
          const mo = yy * cw;
          for (let xx = 0; xx < cw; xx++) {
            if (x0 + xx >= W) break;
            buf[dst + xx] = m[mo + xx] ? full : body;
          }
        }
      }
    }
    this.textCtx.putImageData(this.textImg, 0, 0);

    /* bloom from the same cells */
    const img = this.smallImg.data;
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const peak = Math.max(cR[i], cG[i], cB[i]);
      const lift = clamp((peak - 0.45) / 0.55, 0, 1);
      const glow = this.cellGlow[i];
      const amt = clamp(lift * 0.55 + glow * 0.45, 0, 1);
      img[p] = Math.min(255, cR[i] * amt * 255 + glow * 44);
      img[p + 1] = Math.min(255, cG[i] * amt * 220 + glow * 28);
      img[p + 2] = Math.min(255, cB[i] * amt * 160 + glow * 12);
      img[p + 3] = 255;
    }
    this.smallCtx.putImageData(this.smallImg, 0, 0);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    this.glowACtx.imageSmoothingEnabled = true;
    this.glowACtx.drawImage(this.small, 0, 0, this.glowA.width, this.glowA.height);
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.34;
    ctx.drawImage(this.glowA, 0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.text, 0, 0);

    /* warm seed light on the buds while they open */
    for (const h of heads) {
      if (h.power <= 0.03) continue;
      const p = this.project(h.x, h.y);
      this.glowDot(ctx, p[0], p[1], this.k * 9, h.power * 0.55, 255, 196, 96);
      this.star(ctx, p[0], p[1], this.k * 20, h.power, 255, 226, 170);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  project(x, y) {
    return [x * K + SX, y * K + SY];
  }

  glowDot(ctx, x, y, radius, power, r, g, b) {
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
    grad.addColorStop(0, `rgba(${r},${g},${b},${clamp(power, 0, 1)})`);
    grad.addColorStop(0.45, `rgba(${r},${g},${b},${clamp(power * 0.28, 0, 1)})`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  star(ctx, x, y, reach, power, r, g, b) {
    const arm = reach * (0.45 + 0.55 * power);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, arm);
    grad.addColorStop(0, `rgba(${r},${g},${b},${clamp(power, 0, 1)})`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(x - arm, y - 1, arm * 2, 2);
    ctx.fillRect(x - 1, y - arm, 2, arm * 2);
  }
}
