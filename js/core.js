'use strict';

/* ---------- world & timing, carried over from the daisy bouquet source ---------- */

const TAU = Math.PI * 2;
const FRAME_WIDTH = 600;
const CAMERA_X = 374, CAMERA_Y = 838;

const INTRO_SECONDS = 4.0;
const LOOP_SECONDS = 11.0;
const RISE_STAGGER = 0.55, RISE_SECONDS = 1.75;
const BLOOM_TIMES = [1.35, 2.35], BLOOM_SECONDS = 1.35;
const KNOT_TIMES = [2.15, 2.5], LOOP_TIMES = [2.3, 3.2], TAIL_TIMES = [2.55, 3.75];
const LEAF_TIMES = [0.9, 2.2];
const SPARKLE_TIMES = [2.5, 3.8];
const SEED_LIGHT = 2.6, LANDING_LIGHT = 0.9;
const DUSK_TIMES = [0.30, 0.46], DAWN_TIMES = [0.58, 0.76];
const DUSK_STAGGER = 0.07, DUSK_CLOSE = 0.60, DUSK_LIGHT = 0.62, DUSK_GLOW = 1.25;
const LANTERN_LIGHT = 0.72;
const BLOOM_STEPS = 60;

/* ---------- small maths ---------- */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const progress = (a, b, x) => clamp((x - a) / (b - a), 0, 1);
const spring = v => 1 - Math.pow(1 - v, 3) * Math.cos(1.5 * Math.PI * v);
const rad = d => d * Math.PI / 180;

function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const between = (r, a, b) => a + (b - a) * r();

function unit3(x, y, z, out) {
  const d = Math.sqrt(x * x + y * y + z * z) || 1e-6;
  out[0] = x / d; out[1] = y / d; out[2] = z / d;
  return out;
}

/* Catmull-Rom through the control points, same parameterisation as the source */
function splineAt(pts, t, out) {
  const n = pts.length;
  const place = clamp(t, 0, 1) * (n - 1);
  let i = Math.min(Math.floor(place), n - 2);
  const f = place - i;
  const f2 = f * f, f3 = f2 * f;
  for (let c = 0; c < 3; c++) {
    const p0 = i > 0 ? pts[i - 1][c] : 2 * pts[0][c] - pts[1][c];
    const p1 = pts[i][c];
    const p2 = pts[i + 1][c];
    const p3 = i + 2 < n ? pts[i + 2][c] : 2 * pts[n - 1][c] - pts[n - 2][c];
    out[c] = 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (3 * p1 - p0 - 3 * p2 + p3) * f3);
  }
  return out;
}

/* ---------- colours (0..1) ---------- */

const C = (r, g, b) => [r / 255, g / 255, b / 255];

const KEY_COLOR = C(255, 242, 220), DUSK_COLOR = C(255, 186, 104);
const FILL_COLOR = C(168, 184, 226), AMBIENT_COLOR = C(255, 222, 186);
const GLOW_COLOR = C(255, 166, 36);
const PETAL_COLOR = C(250, 247, 240), PETAL_BASE = C(224, 214, 130);
const DISC_HEART = C(120, 62, 10), DISC_MIDDLE = C(244, 132, 12), DISC_RIM = C(255, 196, 24);
const DISC_DARK = C(54, 26, 8);
const STEM_COLOR = C(100, 142, 48), LEAF_COLOR = C(68, 126, 46), CUT_COLOR = C(236, 170, 62);
const BLOSSOM_COLOR = C(226, 170, 138);
const SATIN_COLOR = C(226, 166, 116), SATIN_SHINE = C(255, 228, 184);
const MOTE_COLOR = C(255, 196, 96), SPARKLE_COLOR = C(255, 240, 212);
const SWEEP_COLOR = C(255, 236, 200);

/* ---------- material ids ---------- */
const NONE_M = 0, PETAL_M = 1, POLLEN_M = 2, STEM_M = 3, LEAF_M = 4, SATIN_M = 5, MOTE_M = 6, SPARK_M = 7;
const WORDS = [null, 'ola', 'sunlight', 'stem', 'leaf', 'satinribbon', '·*', '*+·'];

/* ---------- frame state, kept in module scope so the splat loop stays cheap ---------- */

let SW = 0, SH = 0, K = 1, SX = 0, SY = 0;
let ZB = null, CR = null, CG = null, CB = null, GL = null, KD = null;
let LX = 0, LY = 0, LZ = 1, HX = 0, HY = 0, HZ = 1;
let KEY0 = 1, KEY1 = 1, KEY2 = 1, POWER = 1, AMB = 0.1, EMBER = 0, DAWN = 1;

function penResize(sw, sh, k, sx, sy) {
  const n = sw * sh;
  if (SW !== sw || SH !== sh) {
    ZB = new Float32Array(n);
    CR = new Float32Array(n); CG = new Float32Array(n); CB = new Float32Array(n);
    GL = new Float32Array(n);
    KD = new Uint8Array(n);
  }
  SW = sw; SH = sh; K = k; SX = sx; SY = sy;
}

function beginFrame(light, dawn, dusk) {
  ZB.fill(-1e9);
  KD.fill(0);
  GL.fill(0);
  LX = light[0]; LY = light[1]; LZ = light[2];
  const h = unit3(LX, LY, LZ + 1, [0, 0, 0]);
  HX = h[0]; HY = h[1]; HZ = h[2];
  const kd = dusk > 0.8 * (1 - dawn) ? dusk : 0.8 * (1 - dawn);
  KEY0 = mix(KEY_COLOR[0], DUSK_COLOR[0], kd);
  KEY1 = mix(KEY_COLOR[1], DUSK_COLOR[1], kd);
  KEY2 = mix(KEY_COLOR[2], DUSK_COLOR[2], kd);
  POWER = 1.42 * dawn * (1 - (1 - DUSK_LIGHT) * dusk);
  AMB = 0.11 * dawn;
  EMBER = DUSK_GLOW * (dusk > 0.6 * (1 - dawn) ? dusk : 0.6 * (1 - dawn));
  DAWN = dawn;
}

var RECORD = null;

function splat(x, y, z, nx, ny, nz, ar, ag, ab, kind, glow, gloss, thin) {
  if (typeof RECORD === 'function') { RECORD(x, y, z, nx, ny, nz, ar, ag, ab, kind, glow, gloss, thin, 0); return; }
  const px = (x * K + SX) | 0;
  const py = (y * K + SY) | 0;
  if (px < 0 || py < 0 || px >= SW || py >= SH) return;
  const i = py * SW + px;
  if (z <= ZB[i]) return;
  ZB[i] = z;

  const facing = nx * LX + ny * LY + nz * LZ;
  let lit = (facing + 0.12) * 0.892857;
  if (lit < 0) lit = 0; else if (lit > 1) lit = 1;
  lit = lit * Math.sqrt(lit);
  if (thin > 0) {
    const back = 0.35 - facing;
    if (back > 0) lit += thin * 0.30 * back;
  }
  let gleam = 0;
  if (gloss > 0 || kind === SATIN_M) {
    const sh = nx * HX + ny * HY + nz * HZ;
    if (sh > 0) {
      const s2 = sh * sh, s4 = s2 * s2, s8 = s4 * s4;
      if (kind === SATIN_M) gleam = 0.72 * s8 * s8 * s8 * s2 + 0.18 * s4 * sh;
      else gleam = gloss * s8 * s4 * s2;
    }
  }

  const p = lit * POWER;
  let r = ar * p * KEY0 + AMB * AMBIENT_COLOR[0];
  let g = ag * p * KEY1 + AMB * AMBIENT_COLOR[1];
  let b = ab * p * KEY2 + AMB * AMBIENT_COLOR[2];
  if (gleam > 0) {
    const gm = gleam * POWER;
    if (kind === SATIN_M) {
      r += gm * SATIN_SHINE[0]; g += gm * SATIN_SHINE[1]; b += gm * SATIN_SHINE[2];
    } else {
      r += gm; g += gm; b += gm;
    }
  }
  const fill = 0.20 * DAWN * clamp(nx * 0.75 + ny * 0.15 + nz * 0.62, 0, 1);
  if (fill > 0) { r += fill * FILL_COLOR[0]; g += fill * FILL_COLOR[1]; b += fill * FILL_COLOR[2]; }
  if (glow > 0) {
    const e = EMBER * glow;
    r += e * GLOW_COLOR[0]; g += e * GLOW_COLOR[1]; b += e * GLOW_COLOR[2];
  }
  CR[i] = r; CG[i] = g; CB[i] = b;
  GL[i] = glow;
  KD[i] = kind;
}
