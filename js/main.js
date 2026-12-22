'use strict';

/* ---------- the scene: one bouquet, one day ---------- */

function duskAt(turn, order) {
  const late = DUSK_STAGGER * (order - 0.5);
  const asleep = smoothstep(DUSK_TIMES[0] + late, DUSK_TIMES[1] + late, turn);
  return asleep * (1 - smoothstep(DAWN_TIMES[0] + late, DAWN_TIMES[1] + late, turn));
}

const state = {
  bloom: new Float32Array(FLOWERS.length),
  rise: new Float32Array(FLOWERS.length * 3),
  grow: new Float32Array(8).fill(1),
  sway: new Float32Array(2),
  light: new Float32Array(3),
  half: new Float32Array(3),
  key: new Float32Array(3),
  ambCol: new Float32Array(AMBIENT_COLOR),
  fillCol: new Float32Array(FILL_COLOR),
  glowCol: new Float32Array(GLOW_COLOR),
  power: 1, amb: 0.1, ember: 0, dawn: 1, seed: 0
};

function buildState(seconds) {
  const turn = seconds < INTRO_SECONDS ? 0 : ((seconds - INTRO_SECONDS) / LOOP_SECONDS) % 1;
  const dusk = seconds < INTRO_SECONDS ? 0 : duskAt(turn, 0.5);
  const dawn = 0.30 + 0.70 * smoothstep(0.2, 2.6, seconds);
  const swing = 0.5 - 0.5 * Math.cos(TAU * turn);
  const lx = mix(LIGHT_START[0], LIGHT_END[0], swing);
  const ly = mix(LIGHT_START[1], LIGHT_END[1], swing);
  const lz = mix(LIGHT_START[2], LIGHT_END[2], swing) + 0.30 * Math.sin(Math.PI * swing);
  const ld = Math.hypot(lx, ly, lz) || 1;
  state.light[0] = lx / ld; state.light[1] = ly / ld; state.light[2] = lz / ld;
  const hd = Math.hypot(state.light[0], state.light[1], state.light[2] + 1) || 1;
  state.half[0] = state.light[0] / hd; state.half[1] = state.light[1] / hd; state.half[2] = (state.light[2] + 1) / hd;

  const phase = TAU * turn;
  state.sway[0] = Math.sin(phase) + 0.35 * Math.sin(2 * phase + 0.8);
  state.sway[1] = 0.32 * Math.sin(2 * phase + 1.9);

  const kd = dusk > 0.8 * (1 - dawn) ? dusk : 0.8 * (1 - dawn);
  state.key[0] = mix(KEY_COLOR[0], DUSK_COLOR[0], kd);
  state.key[1] = mix(KEY_COLOR[1], DUSK_COLOR[1], kd);
  state.key[2] = mix(KEY_COLOR[2], DUSK_COLOR[2], kd);
  state.power = 1.42 * dawn * (1 - (1 - DUSK_LIGHT) * dusk);
  state.amb = 0.11 * dawn;
  state.ember = DUSK_GLOW * (dusk > 0.6 * (1 - dawn) ? dusk : 0.6 * (1 - dawn));
  state.dawn = dawn;
  state.seed = (seconds * 13.7) % 100;

  const still = seconds >= INTRO_SECONDS;
  for (let i = 0; i < FLOWERS.length; i++) {
    const place = FLOWERS[i][0];
    let grown;
    if (still) {
      grown = 1;
      state.bloom[i] = Math.round((1 - DUSK_CLOSE * duskAt(turn, turnOrder[i])) * BLOOM_STEPS) / BLOOM_STEPS;
    } else {
      grown = 1 - Math.pow(1 - progress(riseStart[i], riseStart[i] + RISE_SECONDS, seconds), 2.2);
      const start = BLOOM_TIMES[0] + (BLOOM_TIMES[1] - BLOOM_TIMES[0]) * turnOrder[i];
      state.bloom[i] = 1 - Math.pow(1 - smoothstep(start, start + BLOOM_SECONDS, seconds), 1.6);
    }
    const back = 1 - grown;
    state.rise[i * 3] = (KNOT[0] - place[0]) * back;
    state.rise[i * 3 + 1] = (KNOT[1] - place[1]) * back;
    state.rise[i * 3 + 2] = (KNOT[2] - place[2]) * back;
  }

  let stemGrow = 0;
  for (let i = 0; i < stems.length; i++) {
    const g = 1 - Math.pow(1 - progress(riseStart[i], riseStart[i] + RISE_SECONDS, seconds), 2.2);
    if (g > stemGrow) stemGrow = g;
  }
  state.grow[0] = still ? 1 : stemGrow;
  state.grow[1] = smoothstep(LEAF_TIMES[0], LEAF_TIMES[1], seconds);
  state.grow[2] = state.grow[1];
  state.grow[3] = spring(progress(LOOP_TIMES[0], LOOP_TIMES[1], seconds));
  state.grow[4] = smoothstep(TAIL_TIMES[0], TAIL_TIMES[1], seconds);
  state.grow[5] = smoothstep(KNOT_TIMES[0], KNOT_TIMES[1], seconds);
  state.grow[6] = 1;
  state.grow[7] = 1;
}

/* ---------- boot ---------- */

const canvas = document.getElementById('scene');
let renderer = null;
try {
  renderer = new Renderer(canvas);
} catch (e) {
  document.body.classList.add('no-gl');
}

const gate = document.getElementById('gate');
let started = false, t0 = 0;

document.getElementById('start').addEventListener('click', () => {
  gate.classList.add('gone');
  document.body.classList.add('started');
  started = true;
  t0 = performance.now();
});

let rt = 0;
window.addEventListener('resize', () => {
  clearTimeout(rt);
  rt = setTimeout(() => renderer && renderer.resize(), 180);
});

let slowFrames = 0, dprCap = 2;
function frame(now) {
  requestAnimationFrame(frame);
  if (!started || !renderer) return;
  const seconds = (now - t0) / 1000;
  buildState(seconds);
  renderer.draw(state);

  /* if a phone is struggling, drop the backing store once rather than stutter */
  if (dprCap > 1 && seconds > 1.2) {
    slowFrames = slowFrames * 0.95 + (now - (frame.last || now) > 26 ? 1 : 0);
    frame.last = now;
    if (slowFrames > 0.8) {
      dprCap = 1.25;
      slowFrames = 0;
      renderer.dprCap = dprCap;
      renderer.resize();
    }
  }
}
requestAnimationFrame(frame);
