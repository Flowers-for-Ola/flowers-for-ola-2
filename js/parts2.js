'use strict';

/* ---------- a small grid helper for ribbon, leaves and drifting petals ---------- */

class Grid {
  constructor(nu, nv) {
    this.nu = nu; this.nv = nv;
    const n = nu * nv;
    this.x = new Float32Array(n); this.y = new Float32Array(n); this.z = new Float32Array(n);
  }
  normal(i, j, out) {
    const nu = this.nu, nv = this.nv, k = i * nv + j;
    const i0 = i > 0 ? k - nv : k, i1 = i < nu - 1 ? k + nv : k;
    const j0 = j > 0 ? k - 1 : k, j1 = j < nv - 1 ? k + 1 : k;
    const dux = this.x[i1] - this.x[i0], duy = this.y[i1] - this.y[i0], duz = this.z[i1] - this.z[i0];
    const dvx = this.x[j1] - this.x[j0], dvy = this.y[j1] - this.y[j0], dvz = this.z[j1] - this.z[j0];
    const n = unit3(duy * dvz - duz * dvy, duz * dvx - dux * dvz, dux * dvy - duy * dvx, out);
    if (n[2] < 0) { n[0] = -n[0]; n[1] = -n[1]; n[2] = -n[2]; }
    return n;
  }
}

/* ---------- stems ---------- */

function stemLine(head, axis, foot, r) {
  const tie = [KNOT[0] + clamp((head[0] - KNOT[0]) * 0.10, -11, 11), KNOT[1],
    KNOT[2] + clamp(0.15 * head[2], -9, 9)];
  const base = [foot, between(r, FOOT_HEIGHT[0], FOOT_HEIGHT[1]), between(r, -4, 14)];
  const ax = unit3(axis[0], axis[1], axis[2], [0, 0, 0]);
  const up = unit3(0.5 * ax[0], 0.5 * ax[1] - 1.0, 0.5 * ax[2], [0, 0, 0]);
  const dist = Math.hypot(head[0] - KNOT[0], head[1] - KNOT[1], head[2] - KNOT[2]);
  const neck = [head[0] - 0.30 * dist * up[0], head[1] - 0.30 * dist * up[1], head[2] - 0.30 * dist * up[2]];
  return [base,
    [(base[0] + tie[0]) / 2, (base[1] + tie[1]) / 2, (base[2] + tie[2]) / 2], tie,
    [(tie[0] + neck[0]) / 2, (tie[1] + neck[1]) / 2, (tie[2] + neck[2]) / 2], neck, head];
}

function addTube(curve, r, grown, seed) {
  if (grown <= 0.01) return;
  const SEG = 40, RING = 10;
  const rr = rng(seed);
  const grain = [];
  for (let i = 0; i < 7; i++) grain.push(between(rr, -1, 1));
  const p0 = [0, 0, 0], p1 = [0, 0, 0], tan = [0, 0, 0];
  for (let s = 0; s <= SEG; s++) {
    const t = grown * s / SEG;
    setGrow(curve[0], t, 0);
    splineAt(curve, t, p0);
    splineAt(curve, Math.min(1, t + 0.01), p1);
    unit3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2], tan);
    const sd = unit3(tan[1] * 1 - tan[2] * 0, tan[2] * 0 - tan[0] * 1, 0, [0, 0, 0]);
    let fx = sd[1] * tan[2] - sd[2] * tan[1], fy = sd[2] * tan[0] - sd[0] * tan[2], fz = sd[0] * tan[1] - sd[1] * tan[0];
    if (fz < 0) { fx = -fx; fy = -fy; fz = -fz; }
    const radius = STEM_RADIUS * (1.08 - 0.22 * t);
    const o = smoothstep(0, 0.05, t);
    const g = 0.86 + 0.24 * grain[s % 7];
    const cr = mix(CUT_COLOR[0], STEM_COLOR[0], o) * g * 1.18;
    const cg = mix(CUT_COLOR[1], STEM_COLOR[1], o) * g * 1.18;
    const cb = mix(CUT_COLOR[2], STEM_COLOR[2], o) * g * 1.18;
    for (let k = 0; k < RING; k++) {
      const v = -1 + 2 * k / (RING - 1);
      const q = Math.sqrt(Math.max(0, 1 - v * v));
      const nx = sd[0] * v + fx * q, ny = sd[1] * v + fy * q, nz = sd[2] * v + fz * q;
      emit(p0[0] + nx * radius, p0[1] + ny * radius, p0[2] + nz * radius, nx, ny, nz, cr, cg, cb, STEM_M, 0, 0.22, 0.4);
    }
  }
}

/* ---------- leaves ---------- */

function addLeaf(base, tip, width, bend, grown, light) {
  setGrow(base, 0, 1);
  const span = [(tip[0] - base[0]) * grown, (tip[1] - base[1]) * grown, (tip[2] - base[2]) * grown];
  const length = Math.hypot(span[0], span[1], span[2]) || 0.01;
  const side = unit3(-span[1], span[0], 0, [0, 0, 0]);
  const NU2 = Math.max(4, Math.round(1.1 * length)), NV2 = 5;
  const g = new Grid(NU2, NV2);
  for (let i = 0; i < NU2; i++) {
    const u = i / (NU2 - 1);
    const sway = bend * grown * Math.sin(Math.PI * u);
    const half = width * grown * Math.pow(Math.sin(3.14 * (0.08 + 0.92 * u)), 0.8);
    for (let j = 0; j < NV2; j++) {
      const v = -1 + 2 * j / (NV2 - 1);
      const k = i * NV2 + j;
      g.x[k] = base[0] + span[0] * u + side[0] * (sway + half * v);
      g.y[k] = base[1] + span[1] * u + side[1] * (sway + half * v);
      g.z[k] = base[2] + span[2] * u + 0.35 * half * Math.abs(v) + 6 * Math.sin(Math.PI * u);
    }
  }
  const n = [0, 0, 0];
  for (let i = 0; i < NU2; i++) {
    const u = i / (NU2 - 1);
    for (let j = 0; j < NV2; j++) {
      const v = -1 + 2 * j / (NV2 - 1);
      const k = i * NV2 + j;
      g.normal(i, j, n);
      const vein = 1 + 0.25 * Math.exp(-Math.pow(v / 0.10, 2)) + 0.10 * Math.sin(26 * u - 5 * Math.abs(v));
      const f = vein * light;
      emit(g.x[k], g.y[k], g.z[k], n[0], n[1], n[2],
        LEAF_COLOR[0] * f, LEAF_COLOR[1] * f, LEAF_COLOR[2] * f, LEAF_M, 0, 0.18, 0.5);
    }
  }
}

function addBlossom(center, radius, count, r, light) {
  setGrow(center, 0, 2);
  for (let b = 0; b < count; b++) {
    const dir = unit3(between(r, -1, 1), between(r, -1.3, 0.7), between(r, 0.2, 1.4), [0, 0, 0]);
    const size = 0.27 * radius;
    const f = between(r, 0.6, 1.1) * light;
    const spread = radius - size;
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 4; j++) {
        const x = -1 + 2 * i / 4, y = -1 + 2 * j / 3;
        const reach = Math.hypot(x, y);
        if (reach > 0.95) continue;
        const dome = 0.8 * Math.sqrt(Math.max(0, 1 - reach * reach));
        const px = center[0] + dir[0] * spread + (x + dome * 0.2) * size;
        const py = center[1] + dir[1] * spread * 0.8 + (y + dome * 0.2) * size;
        const pz = center[2] + dir[2] * spread * 0.7 + dome * size;
        emit(px, py, pz, dir[0], dir[1], dir[2],
          BLOSSOM_COLOR[0] * f, BLOSSOM_COLOR[1] * f, BLOSSOM_COLOR[2] * f, LEAF_M, 0, 0.1, 0.4);
      }
    }
  }
}

/* ---------- champagne satin ribbon ---------- */

function patchRows(rows, v) {
  const out = [];
  for (const row of rows) {
    const p = [0, 0, 0];
    splineAt([row[0], row[1], row[2]], 0.5 + 0.5 * v, p);
    out.push(p);
  }
  return out;
}

function addSatin(rows, depth, bulge, folds, grown, isLoop, seed) {
  if (grown <= 0.01) return;
  const NU2 = isLoop ? 66 : 78, NV2 = isLoop ? 36 : 32;
  setGrow(KNOT, 0, isLoop ? 3 : 4);
  const r = rng(seed);
  const ph = [r() * TAU, r() * TAU, r() * TAU, r() * TAU];
  const reach = isLoop ? 1 : grown;
  const g = new Grid(NU2, NV2);
  for (let j = 0; j < NV2; j++) {
    const v = -1 + 2 * j / (NV2 - 1);
    const rowPts = patchRows(rows, v);
    for (let i = 0; i < NU2; i++) {
      const u = reach * i / (NU2 - 1);
      const p = [0, 0, 0];
      splineAt(rowPts, u, p);
      let fx = p[0], fy = p[1];
      if (isLoop) {
        fx = KNOT[0] + (fx - KNOT[0]) * grown;
        fy = KNOT[1] + (fy - KNOT[1]) * (0.35 + 0.65 * grown);
      }
      const gather = Math.exp(-u / 0.30);
      const body = Math.pow(Math.sin(3.14 * (0.04 + 0.96 * u)), 0.8);
      let h = isLoop ? body * (1 - 0.75 * v * v)
        : 0.7 * Math.sin(4.4 * u + ph[0] + 0.7 * v) * smoothstep(0, 0.3, u);
      h = bulge * h + folds * (1.0 + 0.6 * u) * Math.sin(folds * 1.5 * v + ph[1] + 2.2 * u) * smoothstep(0.02, 0.25, u);
      h += 2.4 * gather * Math.sin(11 * v + ph[2]) + 1.5 * Math.sin(6.5 * v - 5.0 * u + ph[3]) * body;
      const k = i * NV2 + j;
      g.x[k] = fx; g.y[k] = fy; g.z[k] = depth + h;
      g.h = h;
    }
  }
  const n = [0, 0, 0];
  for (let i = 0; i < NU2; i++) {
    const u = reach * i / (NU2 - 1);
    const gather = Math.exp(-u / 0.30);
    for (let j = 0; j < NV2; j++) {
      const v = -1 + 2 * j / (NV2 - 1);
      const k = i * NV2 + j;
      g.normal(i, j, n);
      const hem = 1 - 0.22 * Math.exp(-Math.pow((Math.abs(v) - 0.93) / 0.018, 2));
      const f = hem * (1 - 0.45 * gather);
      emit(g.x[k], g.y[k], g.z[k], n[0], n[1], n[2],
        SATIN_COLOR[0] * f, SATIN_COLOR[1] * f, SATIN_COLOR[2] * f, SATIN_M, 0, 1.0, 0.25);
    }
  }
}

function addKnot(tied) {
  if (tied <= 0) return;
  setGrow(KNOT, 0, 5);
  const NU2 = 44, NV2 = 26;
  const g = new Grid(NU2, NV2);
  for (let i = 0; i < NU2; i++) {
    const turn = i / (NU2 - 1) * Math.PI;
    for (let j = 0; j < NV2; j++) {
      const tall = -1 + 2 * j / (NV2 - 1);
      const ring = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(tall), 2.6)));
      const wrap = 1 + 0.06 * Math.sin(9 * tall + 1.6 * Math.cos(turn) + 1);
      const k = i * NV2 + j;
      g.x[k] = KNOT_SIZE[0] * tied * ring * Math.cos(turn) * wrap + KNOT[0];
      g.y[k] = KNOT_SIZE[1] * tied * tall + KNOT[1];
      g.z[k] = KNOT_SIZE[2] * tied * ring * Math.sin(turn) * wrap + KNOT_DEPTH;
    }
  }
  const n = [0, 0, 0];
  for (let i = 0; i < NU2; i++) {
    for (let j = 0; j < NV2; j++) {
      const k = i * NV2 + j;
      g.normal(i, j, n);
      emit(g.x[k], g.y[k], g.z[k], n[0], n[1], n[2],
        SATIN_COLOR[0], SATIN_COLOR[1], SATIN_COLOR[2], SATIN_M, 0, 1.0, 0.25);
    }
  }
}

/* ---------- petals drifting down through the light ---------- */

const DRIFTERS = [];
function buildDrifters(seed) {
  const r = rng(seed);
  for (let i = 0; i < 16; i++) {
    DRIFTERS.push({
      x: CAMERA_X + FRAME_WIDTH * ((i + r()) / 16 - 0.5),
      phase: (i + between(r, 0, 0.6)) / 16,
      rate: r() < 0.4 ? 1 : 2,
      swing: between(r, 24, 62),
      spin: [r() * TAU, r() * TAU, r() * TAU],
      turns: [Math.round(between(r, -2, 2)) || 1, Math.round(between(r, -2, 2)) || 1, Math.round(between(r, -2, 2)) || 1],
      front: r() < 0.36,
      length: between(r, 34, 50) * (r() < 0.36 ? 1.15 : 0.85)
    });
  }
}

function addDrifters(seconds, turn, dusk, dawn) {
  const kd = Math.max(dusk, 0.8 * (1 - dawn));
  const key = [mix(KEY_COLOR[0], DUSK_COLOR[0], kd) * 1.34 * dawn * (1 - (1 - DUSK_LIGHT) * dusk),
    mix(KEY_COLOR[1], DUSK_COLOR[1], kd) * 1.34 * dawn * (1 - (1 - DUSK_LIGHT) * dusk),
    mix(KEY_COLOR[2], DUSK_COLOR[2], kd) * 1.34 * dawn * (1 - (1 - DUSK_LIGHT) * dusk)];
  const tall = 1200 + 4 * 50;
  const NU2 = 7, NV2 = 4;
  for (const d of DRIFTERS) {
    const age = (d.rate * turn + d.phase) % 1;
    const entered = seconds - age * LOOP_SECONDS / d.rate;
    if (entered < 0.9) continue;
    const wave = TAU * (2 * age + d.phase);
    const x = d.x + d.swing * Math.sin(wave);
    const y = CAMERA_Y + tall * (age - 0.5) + 0.35 * d.swing * Math.cos(2 * wave);
    const spin = [d.spin[0] + TAU * d.turns[0] * age, d.spin[1] + TAU * d.turns[1] * age, d.spin[2] + TAU * d.turns[2] * age];
    const cx = Math.cos(spin[0]), sx = Math.sin(spin[0]);
    const cy = Math.cos(spin[1]), sy = Math.sin(spin[1]);
    const cz = Math.cos(spin[2]), sz = Math.sin(spin[2]);
    const gain = d.front ? 1 : 0.55;
    for (let i = 0; i < NU2; i++) {
      const u = i / (NU2 - 1);
      const half = 0.20 * (0.45 + 0.62 * smoothstep(0, 0.62, u)) * Math.pow(clamp(1 - Math.pow(clamp((u - 0.6) / 0.4, 0, 1), 2.6), 0, 1), 0.55);
      for (let j = 0; j < NV2; j++) {
        const v = -1 + 2 * j / (NV2 - 1);
        let px = half * v * d.length, py = (u - 0.5) * d.length, pz = (0.55 * (u - 0.5) ** 2 + 0.5 * half * v * v) * d.length;
        /* tilt, roll, spin */
        let t1 = py * cx - pz * sx, t2 = py * sx + pz * cx;
        py = t1; pz = t2;
        t1 = px * cy + pz * sy; t2 = -px * sy + pz * cy;
        px = t1; pz = t2;
        t1 = px * cz - py * sz; t2 = px * sz + py * cz;
        px = t1; py = t2;
        const nx = 0, ny = 0, nz = 1;
        const o = smoothstep(0.02, 0.30, u);
        const cr = mix(PETAL_BASE[0], PETAL_COLOR[0], o) * key[0] * 1.10 * gain;
        const cg = mix(PETAL_BASE[1], PETAL_COLOR[1], o) * key[1] * 1.10 * gain;
        const cb = mix(PETAL_BASE[2], PETAL_COLOR[2], o) * key[2] * 1.10 * gain;
        splat(px + x, py + y, pz, nx, ny, nz, cr, cg, cb, PETAL_M, 0, 0.1, 1.0);
      }
    }
  }
}
