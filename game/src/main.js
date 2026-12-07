// Harvest Cup — the front door: loop, scenes and the browser's entry point.
// One job: own the animation frame, feed input to the world, hand each frame
// to the renderer, and play the game's sounds. It also runs the deterministic
// screenshot scenes (?shot=start|play|goal|end&seed=) the maker photographs.

import { CANVAS_H, CANVAS_W } from './config.js';
import { attachInput, blankInput, readInput } from './input.js';
import { createWorld, describe, simulate, stepWorld } from './world.js';
import { drawWorld } from './render.js';
import { playEvent, unlockAudio } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || '7');

const world = createWorld(seed);
attachInput(canvas);

// A short trail so a struck ball reads at speed.
const trail = [];
function pushTrail() {
  trail.push({ x: world.ball.x, y: world.ball.y });
  if (trail.length > 14) trail.shift();
  if (!world.ball.owner && Math.hypot(world.ball.vx, world.ball.vy) < 60) {
    trail.length = 0;
  }
}

function frame() {
  drawWorld(ctx, world, trail);
}

function flushEvents() {
  for (const ev of world.events) playEvent(ev);
}

// --- Deterministic screenshot scenes --------------------------------------
// Each scene steps the same fixed 1/60 s simulation from the same seed, so
// the picture is identical every time it is taken.

function runScene(kind) {
  const dt = 1 / 60;
  world.autoPilot = true; // screenshot scenes are AI vs AI, no human at the keys
  if (kind === 'start') {
    // Kickoff, untouched: the two teams in formation at the centre spot.
    return;
  }
  if (kind === 'play') {
    // Step until 26 seconds of actual play have passed, then make sure the
    // frame lands in open play (not a kickoff or a celebration).
    for (let i = 0; i < 60 * MATCH_SECONDS_PLUS; i++) {
      stepWorld(world, blankInput(), dt);
      if (world.time >= 26 && world.phase === 'play') break;
    }
    return;
  }
  if (kind === 'goal') {
    // Step until somebody scores, then 1.2 s into the celebration.
    for (let i = 0; i < 60 * MATCH_SECONDS_PLUS; i++) {
      stepWorld(world, blankInput(), dt);
      if (world.phase === 'goal') break;
      if (world.phase === 'end') break;
    }
    if (world.phase === 'goal') {
      for (let i = 0; i < 72; i++) stepWorld(world, blankInput(), dt);
    }
    return;
  }
  if (kind === 'end') {
    simulate(world, 999);
  }
}

// long enough for any seed to finish a 120 s match plus celebrations
const MATCH_SECONDS_PLUS = 400;

if (shot) {
  runScene(shot);
  pushTrail();
  frame();
  document.title = `Harvest Cup — ${shot} (${describe(world)})`;
  window.__shotReady = true;
  window.__shotSummary = describe(world);
} else {
  // --- Interactive play ----------------------------------------------------
  let last = performance.now();
  let firstGesture = true;
  window.addEventListener('keydown', () => {
    if (firstGesture) {
      unlockAudio();
      firstGesture = false;
    }
  });
  canvas.addEventListener('mousedown', () => {
    if (firstGesture) {
      unlockAudio();
      firstGesture = false;
    }
  });

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const input = readInput();
    if (input.restart && world.phase === 'end') {
      const fresh = createWorld((world.seed + 1) % 100000);
      Object.assign(world, fresh);
    }
    stepWorld(world, input, dt);
    pushTrail();
    flushEvents();
    frame();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
