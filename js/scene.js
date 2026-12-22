'use strict';

/* ---------- the bouquet, built once, two poses, morphed on the GPU ---------- */

const LIGHT_START = [-0.74, -0.46, 0.50], LIGHT_END = [0.62, -0.58, 0.54];

const daisies = FLOWERS.map((f, i) => new Daisy(f[2], f[3], 1000 + i * 37));
const stems = [];
const riseStart = [];
const turnOrder = new Array(FLOWERS.length);

(function initBouquet() {
  const r = rng(7);
  const feet = FEET.slice();
  for (let i = 0; i < FLOWERS.length; i++) {
    stems.push(stemLine(FLOWERS[i][0], FLOWERS[i][1], feet[i], rng(70 + i)));
  }
  for (const [head, foot] of EXTRA_STEMS) stems.push(stemLine(head, [0, -1, 0.1], foot, rng(200 + foot)));

  const order = FLOWERS.map((f, i) => i).sort((a, b) => (FLOWERS[a][0][0] - 0.35 * FLOWERS[a][0][1]) - (FLOWERS[b][0][0] - 0.35 * FLOWERS[b][0][1]));
  order.forEach((idx, k) => { turnOrder[idx] = k / (FLOWERS.length - 1); });
  const perm = FLOWERS.map((_, i) => i);
  for (let i = perm.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  perm.forEach((idx, k) => { riseStart[idx] = RISE_STAGGER * k / (FLOWERS.length - 1); });
  for (let i = 0; i < EXTRA_STEMS.length; i++) riseStart.push(0.1 + 0.4 * i / EXTRA_STEMS.length);
  buildDrifters(61);
})();

/* ---------- motes and sparkles ---------- */
const MOTES = [], SPARKLES = [];
(function initLights() {
  const r = rng(60);
  for (let i = 0; i < 90; i++) {
    const f = FLOWERS[(r() * FLOWERS.length) | 0];
    MOTES.push({
      x: f[0][0] + (r() - 0.5) * 150, y: f[0][1] + (r() - 0.5) * 110,
      rise: between(r, 60, 190), drift: between(r, -26, 26),
      phase: r(), rate: 1 + ((r() * 2) | 0), size: between(r, 0.9, 1.9)
    });
  }
  for (let i = 0; i < 46; i++) {
    const f = FLOWERS[i % FLOWERS.length];
    const a = r() * TAU;
    SPARKLES.push({
      x: f[0][0] + f[2] * between(r, 0.80, 1.25) * Math.cos(a),
      y: f[0][1] + f[2] * between(r, 0.80, 1.25) * 0.85 * Math.sin(a),
      phase: r(), rate: 3 + ((r() * 4) | 0),
      reach: 12 + 20 * Math.pow(r(), 1.6), start: between(r, SPARKLE_TIMES[0], SPARKLE_TIMES[1])
    });
  }
})();

/* ---------- capture the two poses ---------- */

const VSTRIDE = 23;

function capturePose(bloom) {
  const rows = [];
  RECORD = function (x, y, z, nx, ny, nz, r, g, b, kind, glow, gloss, thin, amp, pivot, t, cls, group) {
    rows.push(x, y, z, nx, ny, nz, r, g, b, kind, glow, gloss, thin, amp, pivot[0], pivot[1], pivot[2], t, cls, group);
  };
  for (let i = 0; i < FLOWERS.length; i++) {
    setGroup(i); setGrow([0, 0, 0], 0, 6);
    daisies[i].build(FLOWERS[i][0], FLOWERS[i][1], 1.12, bloom);
  }
  setGroup(-1);
  for (let i = 0; i < stems.length; i++) addTube(stems[i], STEM_RADIUS, 1, 400 + i * 13);
  for (const [base, tip, width, bend] of LEAVES) addLeaf(base, tip, width, bend, 1, 1);
  const br = rng(80);
  for (const [center, radius, count] of BLOSSOMS) addBlossom(center, radius, count, br, 1);
  for (let i = 0; i < SATIN.length; i++) addSatin(SATIN[i][0], SATIN[i][1], SATIN[i][2], SATIN[i][3], 1, i < 2, 900 + i * 31);
  addKnot(1);
  RECORD = null;
  return rows;
}

const POSE_CLOSED = capturePose(0);
const POSE_OPEN = capturePose(1);
const VCOUNT = POSE_CLOSED.length / 20;
const VERT = new Float32Array(VCOUNT * VSTRIDE);

(function pack() {
  const A = POSE_CLOSED, B = POSE_OPEN;
  let o = 0;
  for (let k = 0, s = 0; k < VCOUNT; k++, s += 20, o += VSTRIDE) {
    VERT[o] = A[s]; VERT[o + 1] = A[s + 1]; VERT[o + 2] = A[s + 2];
    VERT[o + 3] = B[s]; VERT[o + 4] = B[s + 1]; VERT[o + 5] = B[s + 2];
    VERT[o + 6] = B[s + 3]; VERT[o + 7] = B[s + 4]; VERT[o + 8] = B[s + 5];
    VERT[o + 9] = B[s + 6]; VERT[o + 10] = B[s + 7]; VERT[o + 11] = B[s + 8];
    VERT[o + 12] = B[s + 14]; VERT[o + 13] = B[s + 15]; VERT[o + 14] = B[s + 16];
    VERT[o + 15] = B[s + 13];
    VERT[o + 16] = B[s + 9]; VERT[o + 17] = B[s + 10]; VERT[o + 18] = B[s + 11]; VERT[o + 19] = B[s + 12];
    VERT[o + 20] = B[s + 18]; VERT[o + 21] = B[s + 17]; VERT[o + 22] = B[s + 19];
  }
})();

const FLOWER_PLACES = FLOWERS.map(f => f[0]);
