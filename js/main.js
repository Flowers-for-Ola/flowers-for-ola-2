'use strict';

/* ---------- the scene: one bouquet, one day ---------- */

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

function duskAt(turn, order) {
  const late = DUSK_STAGGER * (order - 0.5);
  const asleep = smoothstep(DUSK_TIMES[0] + late, DUSK_TIMES[1] + late, turn);
  return asleep * (1 - smoothstep(DAWN_TIMES[0] + late, DAWN_TIMES[1] + late, turn));
}

const light = [0, 0, 1];
const heads = [];

function buildScene(seconds) {
  const turn = seconds < INTRO_SECONDS ? 0 : ((seconds - INTRO_SECONDS) / LOOP_SECONDS) % 1;
  const dusk = seconds < INTRO_SECONDS ? 0 : duskAt(turn, 0.5);
  const dawn = 0.30 + 0.70 * smoothstep(0.2, 2.6, seconds);
  const swing = 0.5 - 0.5 * Math.cos(TAU * turn);
  unit3(
    mix(LIGHT_START[0], LIGHT_END[0], swing),
    mix(LIGHT_START[1], LIGHT_END[1], swing),
    mix(LIGHT_START[2], LIGHT_END[2], swing) + 0.30 * Math.sin(Math.PI * swing),
    light
  );
  setSway(TAU * turn);
  beginFrame(light, dawn, dusk);

  heads.length = 0;
  const still = seconds >= INTRO_SECONDS;

  for (let i = 0; i < FLOWERS.length; i++) {
    const [place, axis, size] = FLOWERS[i];
    if (still) {
      const level = Math.round((1 - DUSK_CLOSE * duskAt(turn, turnOrder[i])) * BLOOM_STEPS) / BLOOM_STEPS;
      daisies[i].build(place, axis, 1.12, level);
      continue;
    }
    const grown = 1 - Math.pow(1 - progress(riseStart[i], riseStart[i] + RISE_SECONDS, seconds), 2.2);
    if (grown <= 0) continue;
    const start = BLOOM_TIMES[0] + (BLOOM_TIMES[1] - BLOOM_TIMES[0]) * turnOrder[i];
    const bloom = 1 - Math.pow(1 - smoothstep(start, start + BLOOM_SECONDS, seconds), 1.6);
    const before = [0, 0, 0], head = [0, 0, 0];
    splineAt(stems[i], Math.max(0, grown - 0.06), before);
    splineAt(stems[i], grown, head);
    const settle = smoothstep(0.55, 1.0, grown);
    const d = [0, 0, 0];
    unit3(head[0] - before[0], head[1] - before[1], head[2] - before[2] + 1e-3, d);
    const facing = [
      mix(d[0], axis[0], settle), mix(d[1], axis[1], settle), mix(d[2], axis[2], settle)
    ];
    unit3(facing[0], facing[1], facing[2], facing);
    const scale = 0.34 + 0.40 * grown + 0.26 * bloom;
    const center = [head[0] + 0.20 * size * scale * facing[0], head[1] + 0.20 * size * scale * facing[1], head[2] + 0.20 * size * scale * facing[2]];
    const landed = progress(start + BLOOM_SECONDS - 0.1, start + BLOOM_SECONDS + 0.3, seconds);
    const power = Math.max((1 - bloom) * Math.min(1, 5 * grown), LANDING_LIGHT * Math.sin(Math.PI * landed));
    if (power > 0.02) heads.push({ x: center[0], y: center[1], power });
    daisies[i].build(center, facing, scale * 1.12, bloom);
  }

  for (let i = 0; i < stems.length; i++) {
    const grown = 1 - Math.pow(1 - progress(riseStart[i], riseStart[i] + RISE_SECONDS, seconds), 2.2);
    addTube(stems[i], STEM_RADIUS, grown, 400 + i * 13);
  }

  const leafGrown = smoothstep(LEAF_TIMES[0], LEAF_TIMES[1], seconds);
  if (leafGrown > 0) {
    for (const [base, tip, width, bend] of LEAVES) addLeaf(base, tip, width, bend, leafGrown, 1);
    const br = rng(80);
    for (const [center, radius, count] of BLOSSOMS) addBlossom(center, radius * leafGrown, count, br, 1);
  }

  const tied = smoothstep(KNOT_TIMES[0], KNOT_TIMES[1], seconds);
  if (tied > 0) {
    const loop = spring(progress(LOOP_TIMES[0], LOOP_TIMES[1], seconds));
    const tail = smoothstep(TAIL_TIMES[0], TAIL_TIMES[1], seconds);
    for (let i = 0; i < SATIN.length; i++) {
      const grown = i < 2 ? loop : tail;
      addSatin(SATIN[i][0], SATIN[i][1], SATIN[i][2], SATIN[i][3], grown, i < 2, 900 + i * 31);
    }
    addKnot(tied);
  }

  addDrifters(seconds, turn, dusk, dawn);
  return { turn, dusk, dawn, still };
}

/* ---------- overlays drawn in screen space ---------- */

function drawMotes(p, state) {
  const ctx = p.ctx;
  const { turn, dusk } = state;
  for (const m of MOTES) {
    const age = (m.rate * turn + m.phase) % 1;
    const l = 1.25 * Math.pow(Math.sin(Math.PI * age), 1.5) * (0.30 + 0.70 * dusk);
    if (l <= 0.06) continue;
    const x = m.x + m.drift * Math.sin(TAU * (age + m.phase));
    const y = m.y - m.rise * (age - 0.3);
    const s = p.project(x, y);
    p.glowDot(ctx, s[0], s[1], Math.max(2, p.k * m.size * 4), l * 0.5, 255, 196, 96);
  }
}

function drawSparkles(p, state) {
  const ctx = p.ctx;
  const { turn, dusk } = state;
  for (const s of SPARKLES) {
    let pulse = Math.pow(0.5 + 0.5 * Math.cos(TAU * (s.rate * turn + s.phase)), 7);
    pulse *= smoothstep(s.start, s.start + 0.3, state.seconds) * (1 - 0.6 * dusk);
    if (pulse <= 0.03) continue;
    const amp = SWAY_AMP[s.y | 0];
    const sw = [amp * SWX, amp * SWY];
    const pt = p.project(s.x + sw[0], s.y + sw[1]);
    p.star(ctx, pt[0], pt[1], p.k * s.reach, pulse, 255, 240, 212);
  }
}

function drawSweep(p, state) {
  const { turn, still } = state;
  if (!still) return;
  const bands = [[0.03, 0.085], [0.80, 0.855]];
  for (const [a, b] of bands) {
    const age = (turn - a) / (b - a);
    if (age < 0 || age > 1) continue;
    const ctx = p.ctx;
    const x = -0.3 * p.w + age * 1.7 * p.w;
    const grad = ctx.createLinearGradient(x - p.w * 0.22, 0, x + p.w * 0.22, p.h * 0.4);
    grad.addColorStop(0, 'rgba(255,236,200,0)');
    grad.addColorStop(0.5, 'rgba(255,236,200,0.10)');
    grad.addColorStop(1, 'rgba(255,236,200,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, p.w, p.h);
    ctx.globalCompositeOperation = 'source-over';
  }
}

/* ---------- boot ---------- */

const canvas = document.getElementById('scene');
const painter = new Painter(canvas);
painter.resize();

let started = false, t0 = 0;
const quality = { probe: 40, total: 0, last: 0 };
const gate = document.getElementById('gate');
document.getElementById('start').addEventListener('click', () => {
  gate.classList.add('gone');
  document.body.classList.add('started');
  started = true;
  t0 = performance.now();
});

let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!started) {
    if (!last) { last = now; }
    return;
  }
  const seconds = (now - t0) / 1000;
  const state = buildScene(seconds);
  state.seconds = seconds;
  painter.draw(seconds, heads);
  drawSweep(painter, state);
  drawMotes(painter, state);
  drawSparkles(painter, state);

  /* keep it fluid on slower phones by letting the letter grid get a little coarser */
  if (quality.probe > 0) {
    quality.probe--;
    quality.total += now - (quality.last || now);
    quality.last = now;
    if (quality.probe === 0 && quality.total > 0) {
      const avg = quality.total / 40;
      if (avg > 42 && painter.cols > 120) { painter.setQuality(1.35); }
      else if (avg > 30 && painter.cols > 150) { painter.setQuality(1.15); }
    }
  }
}

requestAnimationFrame(frame);

let rt = 0;
window.addEventListener('resize', () => {
  clearTimeout(rt);
  rt = setTimeout(() => painter.resize(), 180);
});
