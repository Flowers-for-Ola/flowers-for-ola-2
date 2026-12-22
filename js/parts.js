'use strict';

/* ---------- the bouquet, laid out exactly as in the source scene ---------- */

const KNOT = [363, 968, 14];
const FLOWERS = [
  [[352, 548, -42], [0.10, -0.60, 0.70], 82, 0.62],
  [[392, 648, -30], [-0.10, -0.50, 0.80], 84, 0.66],
  [[200, 606, -14], [-0.62, -0.42, 0.62], 82, 0.80],
  [[532, 616, -12], [0.50, -0.30, 0.78], 88, 0.80],
  [[468, 450, 4], [0.34, -0.66, 0.62], 102, 0.90],
  [[547, 734, 16], [0.74, -0.06, 0.62], 96, 0.92],
  [[276, 492, 24], [-0.20, -0.80, 0.56], 102, 1.00],
  [[440, 536, 32], [0.26, -0.70, 0.62], 104, 0.92],
  [[222, 812, 30], [-0.62, 0.34, 0.66], 84, 0.95],
  [[291, 622, 44], [-0.10, -0.68, 0.68], 102, 1.00],
  [[280, 732, 56], [-0.34, -0.50, 0.76], 82, 0.98],
  [[418, 732, 76], [0.03, -0.10, 0.99], 112, 1.00]
];
const FEET = [352, 404, 428, 336, 322, 344, 398, 372, 440, 414, 386, 360];
const FOOT_HEIGHT = [1250, 1288];
const STEM_RADIUS = 4.2;
const EXTRA_STEMS = [[[316, 850, 0], 330], [[452, 856, -6], 310], [[372, 846, 34], 378], [[440, 862, 16], 420]];

const PETAL_ROWS = [[21, 1.00, 4.0, 0.0], [19, 0.93, 17.0, 4.5], [9, 0.74, 34.0, 8.0]];
const PETAL_WIDTH = 0.108, PETAL_CURL = -26.0;
const PETAL_CUP = 0.26, PETAL_GROOVE = 0.065;
const CLOSED_RISE = 74.0, CLOSED_CURL = 34.0, CLOSED_LENGTH = 0.70;
const DISC_SHARE = 0.36, DISC_DOME = 0.13, FLORETS = 240;

const LEAVES = [
  [[334, 905, 6], [268, 818, -6], 15, 16],
  [[340, 890, 2], [298, 790, -10], 14, -10],
  [[396, 900, 4], [470, 826, -8], 16, -14],
  [[386, 905, 10], [424, 872, 14], 9, 8],
  [[350, 915, 16], [322, 850, 14], 10, -8],
  [[404, 915, 0], [498, 868, -14], 13, 12],
  [[352, 1172, 12], [320, 1166, 16], 8, 6],
  [[394, 1186, 12], [424, 1216, 18], 9, -6]
];
const BLOSSOMS = [[[372, 838, 34], 25, 26], [[440, 850, 18], 16, 14]];

const LEFT_LOOP = [[[357, 956], [351, 966], [354, 976]], [[353, 905], [318, 932], [312, 976]],
  [[326, 872], [280, 914], [280, 975]], [[280, 884], [252, 928], [258, 965]]];
const RIGHT_LOOP = [[[369, 958], [375, 967], [372, 976]], [[402, 928], [418, 952], [412, 976]],
  [[454, 897], [474, 932], [456, 984]], [[508, 887], [526, 926], [506, 974]]];
const LEFT_TAIL = [[[350, 974], [356, 980], [361, 982]], [[296, 1026], [324, 1040], [350, 1050]],
  [[260, 1096], [292, 1112], [326, 1112]], [[229, 1165], [270, 1160], [291, 1246]]];
const RIGHT_TAIL = [[[364, 980], [374, 980], [384, 976]], [[361, 1036], [394, 1042], [424, 1026]],
  [[390, 1098], [426, 1104], [456, 1076]], [[424, 1148], [456, 1174], [476, 1212]]];
const BACK_TAIL = [[[352, 990], [358, 992], [364, 990]], [[336, 1050], [346, 1056], [358, 1050]],
  [[312, 1100], [324, 1108], [340, 1098]], [[290, 1150], [296, 1176], [312, 1160]]];
const SATIN = [[LEFT_LOOP, 46, 17, 3.4], [RIGHT_LOOP, 46, 17, 3.4], [BACK_TAIL, 20, 4, 2.0],
  [RIGHT_TAIL, 34, 9, 2.6], [LEFT_TAIL, 42, 10, 2.8]];
const KNOT_SIZE = [16.0, 14.5, 15.0], KNOT_DEPTH = 46.0;

const SWAY = 4.6, TAIL_SWAY = 9.0;

/* ---------- sway: the whole bouquet breathes with the light cycle ---------- */
const SWAY_AMP = new Float32Array(1500);
for (let y = 0; y < 1500; y++) {
  SWAY_AMP[y] = SWAY * smoothstep(1265, 620, y) + TAIL_SWAY * 0.55 * smoothstep(1040, 1195, y);
}
let PHASE = 0, SWX = 0, SWY = 0;
function setSway(phase) {
  PHASE = phase;
  SWX = Math.sin(phase) + 0.35 * Math.sin(2 * phase + 0.8);
  SWY = 0.32 * Math.sin(2 * phase + 1.9);
}
let G_PIVOT = [0, 0, 0], G_T = 0, G_CLASS = 6, G_GROUP = -1;
function setGrow(pivot, t, cls) { G_PIVOT = pivot; G_T = t; G_CLASS = cls; }
function setGroup(g) { G_GROUP = g; }
function emit(x, y, z, nx, ny, nz, r, g, b, kind, glow, gloss, thin) {
  const a = SWAY_AMP[y < 0 ? 0 : y > 1499 ? 1499 : y | 0];
  if (typeof RECORD === 'function') {
    RECORD(x, y, z, nx, ny, nz, r, g, b, kind, glow || 0, gloss || 0, thin || 0, a, G_PIVOT, G_T, G_CLASS, G_GROUP);
    return;
  }
  splat(x + a * SWX, y + a * SWY, z, nx, ny, nz, r, g, b, kind, glow || 0, gloss || 0, thin || 0);
}

/* ---------- daisies ---------- */
const NU = 18, NV = 10;
const U_ARR = new Float32Array(NU), V_ARR = new Float32Array(NV);
for (let i = 0; i < NU; i++) U_ARR[i] = 1 - Math.pow(1 - i / (NU - 1), 1.7);
for (let j = 0; j < NV; j++) V_ARR[j] = -1 + 2 * j / (NV - 1);

class Daisy {
  constructor(size, light, seed) {
    this.size = size; this.light = light;
    const r = rng(seed);
    this.petals = [];
    for (const [count, length, rise, lift] of PETAL_ROWS) {
      const off = r() * TAU;
      for (let k = 0; k < count; k++) {
        this.petals.push({
          turn: (k + between(r, -0.2, 0.2)) / count * TAU + off,
          length: length * between(r, 0.88, 1.06),
          rise: rise + (r() - 0.5) * 13,
          lift, wide: between(r, 0.84, 1.16),
          curl: PETAL_CURL + (r() - 0.5) * 30,
          skew: between(r, -0.16, 0.16),
          phase: r() * TAU,
          shade: between(r, 0.90, 1.04),
          grain: r() * TAU
        });
      }
    }
    this.floret = []; this.floretColor = [];
    const phase = r() * TAU;
    for (let k = 0; k < FLORETS; k++) {
      const share = Math.sqrt((k + 0.5) / FLORETS);
      const turn = k * 2.39996 + phase;
      this.floret.push([share * Math.cos(turn), share * Math.sin(turn), share]);
      const ring = [
        mix(DISC_HEART[0], DISC_MIDDLE[0], smoothstep(0.12, 0.48, share)),
        mix(DISC_HEART[1], DISC_MIDDLE[1], smoothstep(0.12, 0.48, share)),
        mix(DISC_HEART[2], DISC_MIDDLE[2], smoothstep(0.12, 0.48, share))
      ];
      const rim = smoothstep(0.50, 0.95, share);
      const f = between(r, 0.62, 1.15);
      this.floretColor.push([mix(ring[0], DISC_RIM[0], rim) * f, mix(ring[1], DISC_RIM[1], rim) * f, mix(ring[2], DISC_RIM[2], rim) * f]);
    }
  }

  build(place, axis, scale, bloom) {
    const ax = unit3(axis[0], axis[1], axis[2], [0, 0, 0]);
    let cx = 1 * ax[2] - 0.02 * ax[1], cy = 0.02 * ax[0] - 0 * ax[2], cz = -ax[0];
    const sd = unit3(cx, cy, cz, [0, 0, 0]);
    const yb = [ax[1] * sd[2] - ax[2] * sd[1], ax[2] * sd[0] - ax[0] * sd[2], ax[0] * sd[1] - ax[1] * sd[0]];
    const BX = [sd[0] * scale, sd[1] * scale, sd[2] * scale];
    const BY = [yb[0] * scale, yb[1] * scale, yb[2] * scale];
    const BZ = [ax[0] * scale, ax[1] * scale, ax[2] * scale];
    this.petals_emit(BX, BY, BZ, place, bloom);
    this.disc_emit(BX, BY, BZ, place);
    this.cup_emit(BX, BY, BZ, place);
  }

  petals_emit(BX, BY, BZ, place, bloom) {
    const size = this.size, light = this.light;
    const bend = new Float32Array(NU), outA = new Float32Array(NU), upA = new Float32Array(NU);
    const gx = new Float32Array(NU * NV), gy = new Float32Array(NU * NV), gz = new Float32Array(NU * NV);
    const gu = new Float32Array(NU * NV), gv = new Float32Array(NU * NV);
    for (const p of this.petals) {
      const opened = clamp(bloom * (1 + 0.03 * p.lift), 0, 1);
      const closed = 1 - opened;
      const reach = size * (1 - 0.7 * DISC_SHARE) * p.length * (CLOSED_LENGTH + (1 - CLOSED_LENGTH) * opened);
      const baseOut = size * DISC_SHARE * (0.96 - 0.035 * p.lift);
      let accC = 0, accS = 0;
      for (let i = 0; i < NU; i++) {
        const u = U_ARR[i];
        const step = i === 0 ? 0 : U_ARR[i] - U_ARR[i - 1];
        bend[i] = rad((CLOSED_RISE + 0.25 * p.rise) * closed + p.rise * opened +
          (CLOSED_CURL * closed + p.curl * opened) * Math.pow(u, 1.4));
        accC += Math.cos(bend[i]) * step;
        accS += Math.sin(bend[i]) * step;
        outA[i] = baseOut + reach * accC;
        upA[i] = 0.4 * p.lift - 2 + reach * accS;
      }
      const ct = Math.cos(p.turn), st = Math.sin(p.turn);
      for (let i = 0; i < NU; i++) {
        const u = U_ARR[i];
        const tip = Math.pow(clamp(1 - Math.pow(clamp((u - 0.60) / 0.40, 0, 1), 2.6), 0, 1), 0.55);
        const half = size * PETAL_WIDTH * p.wide * (0.45 + 0.62 * smoothstep(0, 0.62, u)) * tip * (0.72 + 0.28 * opened);
        const sinB = Math.sin(bend[i]), cosB = Math.cos(bend[i]);
        for (let j = 0; j < NV; j++) {
          const v = V_ARR[j];
          const relief = half * (PETAL_CUP * v * v + PETAL_GROOVE * Math.cos(2.6 * Math.PI * v)) * (0.5 + u)
            + 1.3 * Math.sin(5 * u + p.phase) * v * u;
          const shift = half * v + p.skew * reach * u * u;
          const notch = 0.045 * reach * (0.5 - 0.5 * Math.cos(3 * Math.PI * v)) * Math.pow(u, 8);
          const radial = outA[i] - sinB * relief - cosB * notch;
          const height = upA[i] + cosB * relief;
          const k = i * NV + j;
          gx[k] = radial * ct - shift * st;
          gy[k] = radial * st + shift * ct;
          gz[k] = height;
          gu[k] = u; gv[k] = v;
        }
      }
      /* world positions + normals from the local grid */
      for (let i = 0; i < NU; i++) {
        for (let j = 0; j < NV; j++) {
          const k = i * NV + j;
          const i0 = i > 0 ? k - NV : k, i1 = i < NU - 1 ? k + NV : k;
          const j0 = j > 0 ? k - 1 : k, j1 = j < NV - 1 ? k + 1 : k;
          const dux = gx[i1] - gx[i0], duy = gy[i1] - gy[i0], duz = gz[i1] - gz[i0];
          const dvx = gx[j1] - gx[j0], dvy = gy[j1] - gy[j0], dvz = gz[j1] - gz[j0];
          let nx = duy * dvz - duz * dvy, ny = duz * dvx - dux * dvz, nz = dux * dvy - duy * dvx;
          const d = Math.hypot(nx, ny, nz) || 1e-6;
          nx /= d; ny /= d; nz /= d;
          if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
          const wx = gx[k], wy = gy[k], wz = gz[k];
          const px = place[0] + wx * BX[0] + wy * BY[0] + wz * BZ[0];
          const py = place[1] + wx * BX[1] + wy * BY[1] + wz * BZ[1];
          const pz = place[2] + wx * BX[2] + wy * BY[2] + wz * BZ[2];
          const wnx = nx * BX[0] + ny * BY[0] + nz * BZ[0];
          const wny = nx * BX[1] + ny * BY[1] + nz * BZ[1];
          const wnz = nx * BX[2] + ny * BY[2] + nz * BZ[2];
          const u = gu[k];
          const o = smoothstep(0.02, 0.30, u);
          const grain = 1 + 0.17 * (0.5 * Math.sin(11 * u + 3 * gv[k] + p.grain) + 0.5 * Math.cos(7 * u - 2.2 * gv[k] + p.grain));
          const edge = 0.76 + 0.24 * Math.cos(Math.PI * gv[k]);
          const shade = grain * edge * p.shade * light;
          const cr = mix(PETAL_BASE[0], PETAL_COLOR[0], o) * shade;
          const cg = mix(PETAL_BASE[1], PETAL_COLOR[1], o) * shade;
          const cb = mix(PETAL_BASE[2], PETAL_COLOR[2], o) * shade;
          const glow = LANTERN_LIGHT * Math.pow(1 - u, 1.8) * p.shade;
          emit(px, py, pz, wnx, wny, wnz, cr, cg, cb, PETAL_M, glow, 0.16, 1.0);
        }
      }
    }
  }

  disc_emit(BX, BY, BZ, place) {
    const size = this.size, light = this.light, disc = DISC_SHARE * size;
    const RINGS = 12, SEG = 34;
    for (let i = 0; i <= RINGS; i++) {
      const rr = i / RINGS;
      const rise = DISC_DOME * size * (1 - rr * rr);
      const mid = smoothstep(0.10, 0.45, rr), rim = smoothstep(0.55, 0.98, rr);
      const cr = mix(mix(DISC_HEART[0], DISC_MIDDLE[0], mid), DISC_RIM[0], rim) * light;
      const cg = mix(mix(DISC_HEART[1], DISC_MIDDLE[1], mid), DISC_RIM[1], rim) * light;
      const cb = mix(mix(DISC_HEART[2], DISC_MIDDLE[2], mid), DISC_RIM[2], rim) * light;
      for (let j = 0; j < SEG; j++) {
        const a = j / SEG * TAU;
        const lx = Math.cos(a) * rr * disc, ly = Math.sin(a) * rr * disc;
        const px = place[0] + lx * BX[0] + ly * BY[0] + rise * BZ[0];
        const py = place[1] + lx * BX[1] + ly * BY[1] + rise * BZ[1];
        const pz = place[2] + lx * BX[2] + ly * BY[2] + rise * BZ[2];
        const nn = unit3(BX[0] * lx + BY[0] * ly, BX[1] * lx + BY[1] * ly, BX[2] * lx + BY[2] * ly + 1.4, [0, 0, 0]);
        emit(px, py, pz, nn[0], nn[1], nn[2], cr, cg, cb, POLLEN_M, 0.18 + 0.30 * rr, 0.06, 0);
      }
    }
    for (let k = 0; k < this.floret.length; k++) {
      const [fx, fy, share] = this.floret[k];
      const rise = DISC_DOME * size * (1 - share * share) - 0.10 * disc * Math.exp(-Math.pow(share / 0.24, 2)) + 1.6;
      const lx = fx * disc, ly = fy * disc;
      const px = place[0] + lx * BX[0] + ly * BY[0] + rise * BZ[0];
      const py = place[1] + lx * BX[1] + ly * BY[1] + rise * BZ[1];
      const pz = place[2] + lx * BX[2] + ly * BY[2] + rise * BZ[2];
      const c = this.floretColor[k];
      emit(px, py, pz, BZ[0], BZ[1], BZ[2], c[0] * light * 1.15, c[1] * light * 1.15, c[2] * light * 1.15, POLLEN_M, 0.45 + 0.55 * share, 0.12, 0);
    }
  }

  cup_emit(BX, BY, BZ, place) {
    const size = this.size, light = this.light, disc = DISC_SHARE * size;
    const RINGS = 6, SEG = 20;
    for (let i = 0; i <= RINGS; i++) {
      const rr = i / RINGS;
      const drop = -3 - 0.22 * size * Math.sqrt(clamp(1.05 - rr * rr, 0, 1));
      for (let j = 0; j < SEG; j++) {
        const a = j / SEG * TAU;
        const lx = Math.cos(a) * rr * disc * 1.02, ly = Math.sin(a) * rr * disc * 1.02;
        const px = place[0] + lx * BX[0] + ly * BY[0] + drop * BZ[0];
        const py = place[1] + lx * BX[1] + ly * BY[1] + drop * BZ[1];
        const pz = place[2] + lx * BX[2] + ly * BY[2] + drop * BZ[2];
        emit(px, py, pz, BX[0], BY[0], BZ[0], LEAF_COLOR[0] * light * 0.8, LEAF_COLOR[1] * light * 0.8, LEAF_COLOR[2] * light * 0.8, LEAF_M, 0, 0.05, 0);
      }
    }
  }
}
