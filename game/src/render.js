// Harvest Cup — everything the eye sees.
// One job: draw one frame of the world on a 2D canvas. No game logic here,
// only presentation: pitch, stands, players, ball, scoreboard and banners.

import {
  BALL_R,
  CANVAS_H,
  CANVAS_W,
  GOAL_DEPTH,
  GOAL_HALF,
  HINT,
  MATCH_SECONDS,
  PITCH,
  PLAYER_R,
  TEAMS,
} from './config.js';
import { clamp, mulberry32 } from './random.js';

const CX = PITCH.x + PITCH.w / 2;
const CY = PITCH.y + PITCH.h / 2;

// A fixed crowd: the same dots every frame, seeded once.
const CROWD_RNG = mulberry32(20261207);
const CROWD = [];
for (let i = 0; i < 520; i++) {
  CROWD.push({
    x: CROWD_RNG(),
    y: CROWD_RNG(),
    c: ['#e8e4d8', '#d8c9a3', '#9fb8c8', '#c88a7a', '#a3b89a', '#e8b4b8'][
      Math.floor(CROWD_RNG() * 6)
    ],
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function clockText(clock) {
  const mins = Math.floor(clock / 60);
  const secs = Math.floor(clock % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function drawStands(ctx) {
  ctx.fillStyle = '#274b2f';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // Stands ring: a darker band with crowd dots around the pitch.
  ctx.fillStyle = '#1d3a24';
  ctx.fillRect(0, 0, CANVAS_W, PITCH.y - 14);
  ctx.fillRect(0, PITCH.y + PITCH.h + 14, CANVAS_W, CANVAS_H - PITCH.y - PITCH.h - 14);
  ctx.fillRect(0, PITCH.y - 14, PITCH.x - 14, PITCH.h + 28);
  ctx.fillRect(PITCH.x + PITCH.w + 14, PITCH.y - 14, CANVAS_W - PITCH.x - PITCH.w - 14, PITCH.h + 28);
  for (const dot of CROWD) {
    const inTop = dot.y < 0.5;
    const x = 8 + dot.x * (CANVAS_W - 16);
    const y = inTop
      ? 8 + dot.y * (PITCH.y - 30)
      : PITCH.y + PITCH.h + 22 + dot.y * (CANVAS_H - PITCH.y - PITCH.h - 30);
    ctx.fillStyle = dot.c;
    ctx.fillRect(x, y, 4, 4);
  }
  // Floodlight glow in the corners.
  ctx.fillStyle = 'rgba(255, 244, 200, 0.10)';
  ctx.beginPath();
  ctx.arc(60, 60, 130, 0, Math.PI * 2);
  ctx.arc(CANVAS_W - 60, 60, 130, 0, Math.PI * 2);
  ctx.fill();
}

function drawPitch(ctx) {
  // Mow stripes.
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3f9e4d' : '#379144';
    ctx.fillRect(PITCH.x + (i * PITCH.w) / 10, PITCH.y, PITCH.w / 10 + 1, PITCH.h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  // Boundary.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(CX, PITCH.y);
  ctx.lineTo(CX, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CX, CY, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(CX, CY, 5, 0, Math.PI * 2);
  ctx.fill();
  // Penalty areas and six-yard boxes, both ends.
  for (const dir of [1, -1]) {
    const edge = dir === 1 ? PITCH.x : PITCH.x + PITCH.w;
    const bx = dir === 1 ? edge : edge - 132;
    ctx.strokeRect(bx, CY - 168, 132, 336);
    const sx = dir === 1 ? edge : edge - 52;
    ctx.strokeRect(sx, CY - 96, 52, 192);
    // Penalty spot and arc.
    ctx.beginPath();
    ctx.arc(dir === 1 ? edge + 92 : edge - 92, CY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(dir === 1 ? edge + 92 : edge - 92, CY, 62, dir === 1 ? -0.9 : Math.PI - 0.9, dir === 1 ? 0.9 : Math.PI + 0.9);
    ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [
    [PITCH.x, PITCH.y, 0],
    [PITCH.x + PITCH.w, PITCH.y, Math.PI / 2],
    [PITCH.x + PITCH.w, PITCH.y + PITCH.h, Math.PI],
    [PITCH.x, PITCH.y + PITCH.h, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  for (const dir of [1, -1]) {
    const gx = dir === 1 ? PITCH.x + PITCH.w : PITCH.x;
    const x0 = dir === 1 ? gx : gx - GOAL_DEPTH;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x0, CY - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(x0 + (i * GOAL_DEPTH) / 5, CY - GOAL_HALF);
      ctx.lineTo(x0 + (i * GOAL_DEPTH) / 5, CY + GOAL_HALF);
      ctx.stroke();
    }
    for (let i = 1; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(x0, CY - GOAL_HALF + (i * GOAL_HALF * 2) / 8);
      ctx.lineTo(x0 + GOAL_DEPTH, CY - GOAL_HALF + (i * GOAL_HALF * 2) / 8);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, CY - GOAL_HALF);
    ctx.lineTo(gx, CY + GOAL_HALF);
    ctx.stroke();
  }
}

function drawPlayer(ctx, p, isControlled, hasBall) {
  const team = TEAMS[p.team];
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x + 3, p.y + PLAYER_R - 2, PLAYER_R, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Control ring for the human's player.
  if (isControlled) {
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffe14d';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_R - 16);
    ctx.lineTo(p.x - 6, p.y - PLAYER_R - 26);
    ctx.lineTo(p.x + 6, p.y - PLAYER_R - 26);
    ctx.closePath();
    ctx.fill();
  }
  // Body: shirt with trim ring and number.
  ctx.fillStyle = team.shirt;
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Facing tick: where the player is running.
  const fx = Math.cos(Math.atan2(p.vy, p.vx) || 0);
  const fy = Math.sin(Math.atan2(p.vy, p.vx) || 0);
  if (Math.hypot(p.vx, p.vy) > 20) {
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + fx * (PLAYER_R + 5), p.y + fy * (PLAYER_R + 5));
    ctx.stroke();
  }
  ctx.fillStyle = p.team === 'gold' ? '#4a3200' : '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);
  // Goalkeeper gloves: a white band under the number.
  if (p.role === 'GK') {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.fillText('GK', p.x, p.y + PLAYER_R + 10);
  }
  void hasBall;
}

function drawBall(ctx, ball, trail) {
  // Trail of where the shot has been.
  if (trail.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);
    for (const pt of trail) ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  }
  const lift = ball.z * 0.55; // a rising ball draws higher than its shadow
  const bx = ball.x;
  const by = ball.y - lift;
  // Shadow stays on the grass and shrinks as the ball climbs.
  const shrink = clamp(1 - ball.z / 220, 0.45, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + BALL_R - 1, BALL_R * shrink, 4 * shrink, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball: white with black patches.
  ctx.fillStyle = '#f8f8f2';
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(bx, by, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(bx - 2, by - 1, 2.6, 0, Math.PI * 2);
  ctx.arc(bx + 3, by + 2, 2, 0, Math.PI * 2);
  ctx.fill();
}

function drawScoreboard(ctx, world) {
  const w = 420;
  const h = 54;
  const x = (CANVAS_W - w) / 2;
  const y = 18;
  ctx.fillStyle = 'rgba(10, 26, 14, 0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillStyle = TEAMS.gold.shirt;
  ctx.textAlign = 'right';
  ctx.fillText('HAR', x + 108, y + h / 2);
  ctx.fillStyle = TEAMS.teal.shirt;
  ctx.textAlign = 'left';
  ctx.fillText('RIV', x + w - 108, y + h / 2);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`${world.score.gold} — ${world.score.teal}`, x + w / 2, y + h / 2 - 4);
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = '#ffe14d';
  const label = world.phase === 'end' ? 'FULL TIME' : clockText(world.clock);
  ctx.fillText(label, x + w / 2, y + h - 10);
  // Team names under the board, small.
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.textAlign = 'right';
  ctx.fillText('Harvest Gold', x + 108, y + h + 14);
  ctx.textAlign = 'left';
  ctx.fillText('Riverbank Teal', x + w - 108, y + h + 14);
}

function drawHud(ctx, world) {
  // Stamina bar for the controlled player, bottom left.
  const me = world.controlled;
  if (me && world.phase !== 'end') {
    const x = 24;
    const y = CANVAS_H - 44;
    ctx.fillStyle = 'rgba(10, 26, 14, 0.8)';
    roundRect(ctx, x - 8, y - 8, 220, 34, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`YOU · #${me.num}`, x, y + 2);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    roundRect(ctx, x + 78, y - 5, 120, 10, 5);
    ctx.fill();
    ctx.fillStyle = me.stamina > 25 ? '#7ee787' : '#ff9d5c';
    roundRect(ctx, x + 78, y - 5, 120 * (me.stamina / 100), 10, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('SPRINT', x + 78, y + 12);
  }
  // Shot power meter while charging, above the ball.
  if (world.shotCharging) {
    const bx = world.ball.x;
    const by = world.ball.y - 44;
    ctx.fillStyle = 'rgba(10, 26, 14, 0.85)';
    roundRect(ctx, bx - 52, by - 10, 104, 16, 8);
    ctx.fill();
    ctx.fillStyle = world.shotPower > 0.8 ? '#ff5c5c' : '#ffd23d';
    roundRect(ctx, bx - 48, by - 6, 96 * world.shotPower, 8, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('POWER', bx, by - 16);
  }
  // Controls hint, bottom right.
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(HINT, CANVAS_W - 24, CANVAS_H - 22);
}

function drawBanner(ctx, title, sub) {
  ctx.fillStyle = 'rgba(8, 20, 10, 0.72)';
  ctx.fillRect(0, CY - 92, CANVAS_W, 184);
  ctx.fillStyle = '#ffe14d';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, CANVAS_W / 2, CY - 28);
  if (sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(sub, CANVAS_W / 2, CY + 34);
  }
}

function drawConfetti(ctx, t, rngSeed) {
  const rng = mulberry32(rngSeed);
  const colors = ['#ffe14d', '#ff5c5c', '#7ee787', '#6cb8ff', '#ffffff'];
  for (let i = 0; i < 90; i++) {
    const x = rng() * CANVAS_W;
    const startY = rng() * 120 - 60;
    const y = startY + ((t * 260 + rng() * 300) % (CANVAS_H + 80)) - 40;
    ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
    ctx.fillRect(x, y, 7, 4);
  }
}

export function drawWorld(ctx, world, trail) {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  drawStands(ctx);
  drawPitch(ctx);
  drawGoals(ctx);
  const owner = world.ball.owner;
  for (const p of world.players) {
    drawPlayer(ctx, p, p === world.controlled, p === owner);
  }
  drawBall(ctx, world.ball, trail);
  drawScoreboard(ctx, world);
  drawHud(ctx, world);

  if (world.phase === 'goal' && world.lastGoal) {
    drawConfetti(ctx, world.phaseT, world.seed * 31 + world.score.gold * 7 + world.score.teal);
    drawBanner(ctx, 'GOAL!', `${world.scorerName} scores!`);
  } else if (world.phase === 'kickoff' && world.time === 0) {
    drawBanner(ctx, 'HARVEST CUP', 'Harvest Gold vs Riverbank Teal — first to the final whistle wins');
  } else if (world.phase === 'end') {
    const g = world.score.gold;
    const t = world.score.teal;
    const result =
      g > t ? 'Harvest Gold take the cup!' : t > g ? 'Riverbank Teal take the cup!' : 'Honours even — a hard-fought draw';
    drawBanner(ctx, 'FULL TIME', `${TEAMS.gold.short} ${g} — ${t} ${TEAMS.teal.short} · ${result}`);
  }
  void MATCH_SECONDS;
}
