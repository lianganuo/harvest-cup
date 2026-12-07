// Harvest Cup — the match itself: physics, AI and the laws of the game.
// One job: advance the world one fixed step. No DOM, no drawing, no sound —
// so the same code runs in the browser and in a Node self-test.

import {
  BALL_FRICTION,
  BALL_R,
  DRIBBLE_AHEAD,
  FORMATION,
  GOAL_DEPTH,
  GOAL_HALF,
  MATCH_SECONDS,
  PASS_SPEED,
  PHASE,
  PITCH,
  PLAYER_R,
  SHOT_RISE,
  SHOT_SPEED_MAX,
  SHOT_SPEED_MIN,
  SPRINT_SPEED,
  STAMINA_DRAIN,
  STAMINA_MAX,
  STAMINA_REST,
  TEAM_SIZE,
  TEAMS,
  WALK_SPEED,
  GK_SPEED,
} from './config.js';
import { clamp, dist, lerp, mulberry32, range } from './random.js';

const CX = PITCH.x + PITCH.w / 2;
const CY = PITCH.y + PITCH.h / 2;

// Formation spots in absolute pitch coordinates for a team.
function homeSpots(teamKey) {
  const team = TEAMS[teamKey];
  return FORMATION.map((f) => {
    const fx = team.attack === 1 ? f.x : 1 - f.x;
    return {
      role: f.role,
      num: f.num,
      x: PITCH.x + fx * PITCH.w,
      y: PITCH.y + f.y * PITCH.h,
    };
  });
}

function makePlayer(teamKey, spot) {
  return {
    team: teamKey,
    role: spot.role,
    num: spot.num,
    x: spot.x,
    y: spot.y,
    vx: 0,
    vy: 0,
    homeX: spot.x,
    homeY: spot.y,
    stamina: STAMINA_MAX,
    kickCd: 0,
    decideT: 0,
    gkErr: 0, // a goalkeeper's positioning error: no perfect tracking
    tx: spot.x, // current AI target
    ty: spot.y,
    face: TEAMS[teamKey].attack, // facing x direction, for dribbling
  };
}

export function createWorld(seed = 7) {
  const rng = mulberry32(seed);
  const players = [];
  for (const key of ['gold', 'teal']) {
    for (const spot of homeSpots(key)) players.push(makePlayer(key, spot));
  }
  const world = {
    seed,
    rng,
    time: 0, // seconds played
    clock: MATCH_SECONDS,
    score: { gold: 0, teal: 0 },
    phase: 'kickoff',
    phaseT: 0,
    players,
    ball: { x: CX, y: CY, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 'gold' },
    controlled: null, // the gold player the human drives
    lastGoal: null, // { team, scorer } for the celebration banner
    scorerName: '',
    events: [],
    shotPower: 0, // 0..1 while the human charges a shot
    shotCharging: false,
    decidedGoal: false,
    stats: { passes: 0, shots: 0, tackles: 0, goals: 0 },
  };
  resetKickoff(world, 'gold');
  return world;
}

function resetKickoff(world, kickingTeam) {
  for (const p of world.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.stamina = STAMINA_MAX;
    p.kickCd = 0;
    p.tx = p.homeX;
    p.ty = p.homeY;
  }
  // The kicking team's forward starts on the ball at the centre spot.
  const fw = world.players.find((p) => p.team === kickingTeam && p.role === 'FW');
  fw.x = CX - TEAMS[kickingTeam].attack * 14;
  fw.y = CY;
  world.ball.x = CX;
  world.ball.y = CY;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.owner = fw;
  world.ball.lastTouch = kickingTeam;
  world.controlled = null;
  world.shotPower = 0;
  world.shotCharging = false;
}

function teamOf(p) {
  return TEAMS[typeof p === 'string' ? p : p.team];
}

function opponentGoalX(teamKey) {
  return teamOf(teamKey).attack === 1
    ? PITCH.x + PITCH.w + GOAL_DEPTH
    : PITCH.x - GOAL_DEPTH;
}

function ownGoalX(teamKey) {
  return teamOf(teamKey).attack === 1
    ? PITCH.x - GOAL_DEPTH
    : PITCH.x + PITCH.w + GOAL_DEPTH;
}

function ballOwner(world) {
  return world.ball.owner;
}

function nearestTo(world, x, y, teamKey, excludeGk) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (teamKey && p.team !== teamKey) continue;
    if (excludeGk && p.role === 'GK') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// Who should the human drive? The nearest gold outfielder to the ball.
function pickControlled(world) {
  const b = world.ball;
  world.controlled = nearestTo(world, b.x, b.y, 'gold', true);
}

// --- Ball actions -----------------------------------------------------------

function kickBall(world, from, tx, ty, speed, rise = 0, power = 0.5) {
  const b = world.ball;
  const dx = tx - b.x;
  const dy = ty - b.y;
  const len = Math.hypot(dx, dy) || 1;
  b.vx = (dx / len) * speed;
  b.vy = (dy / len) * speed;
  b.vz = rise;
  b.owner = null;
  b.lastTouch = from.team;
  from.kickCd = 0.35;
  world.events.push({ type: 'kick', power });
}

function passBall(world, passer) {
  const mates = world.players.filter(
    (p) => p.team === passer.team && p !== passer && p.role !== 'GK',
  );
  if (mates.length === 0) return false;
  const goalX = opponentGoalX(passer.team);
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const forward = (m.x - passer.x) * teamOf(passer.team).attack;
    const openness = 90 - nearestOpponentDist(world, m.x, m.y, passer.team);
    const score = forward * 1.4 + openness + world.rng() * 30;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  if (!best) return false;
  // Lead the receiver: aim where they will be, not where they stand.
  const lead = 0.35;
  const tx = best.x + best.vx * lead;
  const ty = best.y + best.vy * lead;
  kickBall(world, passer, tx, ty, PASS_SPEED, 0, 0.35);
  world.stats.passes += 1;
  return true;
}

function shootBall(world, shooter, power, aimY = null) {
  const gx = opponentGoalX(shooter.team);
  const spread = GOAL_HALF - 18;
  const gy =
    aimY !== null
      ? clamp(aimY, CY - spread, CY + spread)
      : CY + range(world.rng, -spread, spread);
  const speed = lerp(SHOT_SPEED_MIN, SHOT_SPEED_MAX, clamp(power, 0, 1));
  const rise = power > 0.45 ? SHOT_RISE * power : 0;
  kickBall(world, shooter, gx, gy, speed, rise, power);
  world.stats.shots += 1;
}

function nearestOpponentDist(world, x, y, teamKey) {
  let best = Infinity;
  for (const p of world.players) {
    if (p.team === teamKey) continue;
    best = Math.min(best, dist(p.x, p.y, x, y));
  }
  return best;
}

// --- AI --------------------------------------------------------------------

function decideAi(world, p, dt) {
  p.decideT -= dt;
  if (p.decideT > 0) return;
  p.decideT = 0.15 + world.rng() * 0.08;
  const b = world.ball;
  const owner = ballOwner(world);
  const myGoalX = ownGoalX(p.team);
  const oppGoalX = opponentGoalX(p.team);
  const attack = teamOf(p.team).attack;

  if (p.role === 'GK') {
    // Guard the mouth, track the ball with a human-sized error, rush out
    // for a loose ball nearby — and dive when a fierce shot is incoming.
    if (world.rng() < 0.35) p.gkErr = range(world.rng, -24, 24);
    const ballSpeed = Math.hypot(b.vx, b.vy);
    const incoming =
      !owner &&
      ballSpeed > 300 &&
      Math.sign(b.vx) === -attack &&
      Math.abs(b.x - myGoalX) < 280;
    let tx = myGoalX + attack * 24;
    let ty = clamp(b.y + p.gkErr, CY - GOAL_HALF, CY + GOAL_HALF);
    if (incoming) {
      // Predict where the shot crosses the line and dive for it.
      const t = (myGoalX - b.x) / b.vx;
      ty = clamp(b.y + b.vy * t, CY - GOAL_HALF - 10, CY + GOAL_HALF + 10);
      tx = myGoalX + attack * 10;
      p.diving = true;
    } else {
      p.diving = false;
    }
    if (!owner && dist(p.x, p.y, b.x, b.y) < 190 && Math.abs(b.x - myGoalX) < 260) {
      tx = b.x;
      ty = b.y;
    }
    p.tx = tx;
    p.ty = ty;
    return;
  }

  if (owner === p) {
    // I have the ball: drive at goal, pass if pressed, shoot if close.
    const dGoal = dist(b.x, b.y, oppGoalX, CY);
    const pressure = nearestOpponentDist(world, p.x, p.y, p.team);
    if (dGoal < 260 && Math.abs(b.y - CY) < 170) {
      shootBall(world, p, 0.55 + world.rng() * 0.4);
      return;
    }
    if (pressure < 42 && world.rng() < 0.75) {
      if (passBall(world, p)) return;
    }
    // Dribble toward goal, steering around the nearest defender.
    const foe = nearestTo(world, p.x, p.y, p.team === 'gold' ? 'teal' : 'gold', false);
    let tx = oppGoalX;
    let ty = CY + (b.y > CY ? -60 : 60);
    if (foe && dist(foe.x, foe.y, p.x, p.y) < 70) {
      ty = b.y + (foe.y > b.y ? -90 : 90);
    }
    p.tx = clamp(tx, PITCH.x, PITCH.x + PITCH.w);
    p.ty = clamp(ty, PITCH.y, PITCH.y + PITCH.h);
    return;
  }

  if (owner && owner.team === p.team) {
    // A mate has it: offer a forward lane, keep some spread.
    const laneX = clamp(owner.x + attack * 150, PITCH.x + 40, PITCH.x + PITCH.w - 40);
    p.tx = clamp(lerp(p.homeX, laneX, 0.55), PITCH.x, PITCH.x + PITCH.w);
    p.ty = clamp(p.homeY + (b.y - CY) * 0.35, PITCH.y, PITCH.y + PITCH.h);
    return;
  }

  // Defending: the two nearest outfielders press, the rest hold shape.
  const pressers = world.players
    .filter((q) => q.team === p.team && q.role !== 'GK')
    .sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y))
    .slice(0, 2);
  if (pressers.includes(p)) {
    p.tx = b.x;
    p.ty = b.y;
  } else {
    // Hold a shifted home spot between the ball and our goal.
    const shift = 0.3;
    p.tx = clamp(lerp(p.homeX, b.x, shift), PITCH.x, PITCH.x + PITCH.w);
    p.ty = clamp(lerp(p.homeY, b.y, shift), PITCH.y, PITCH.y + PITCH.h);
  }
}

// Steer a player toward (tx, ty) at a capped speed.
function moveToward(p, dt, speed) {
  const dx = p.tx - p.x;
  const dy = p.ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    p.vx *= 0.8;
    p.vy *= 0.8;
    return;
  }
  const want = Math.min(speed, d * 6);
  p.vx = (dx / d) * want;
  p.vy = (dy / d) * want;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.face = p.vx !== 0 ? Math.sign(p.vx) : p.face;
}

// --- The step ---------------------------------------------------------------

export function stepWorld(world, input, dt) {
  world.events.length = 0;
  const b = world.ball;

  if (world.phase === 'end') return world;

  world.phaseT += dt;

  if (world.phase === 'goal') {
    // Celebration: players idle, confetti is the renderer's job.
    if (world.phaseT >= PHASE.goal) {
      const conceding = world.lastGoal.team === 'gold' ? 'teal' : 'gold';
      resetKickoff(world, conceding);
      world.phase = 'kickoff';
      world.phaseT = 0;
    }
    return world;
  }

  if (world.phase === 'kickoff') {
    if (world.phaseT >= PHASE.kickoff) {
      world.phase = 'play';
      world.phaseT = 0;
      world.events.push({ type: 'whistle', times: 1 });
    }
    return world;
  }

  // ---- play ----
  world.time += dt;
  world.clock = Math.max(0, MATCH_SECONDS - world.time);

  // Human control: drive the picked gold outfielder — unless autopilot is
  // on (screenshots and self-tests), in which case the AI drives everyone.
  if (!world.controlled || world.controlled.role === 'GK') pickControlled(world);
  const me = world.autoPilot ? null : world.controlled;
  const owner = ballOwner(world);

  for (const p of world.players) {
    p.kickCd = Math.max(0, p.kickCd - dt);
    p.stamina = clamp(
      p.stamina + (p === me && input.sprint ? -STAMINA_DRAIN : STAMINA_REST) * dt,
      0,
      STAMINA_MAX,
    );
  }

  if (me && owner !== me) {
    // Chase the ball when defending; hold position is the AI's job otherwise.
    me.tx = b.x;
    me.ty = b.y;
  }

  if (me) {
    const sprinting = input.sprint && me.stamina > 1;
    const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
    const hasMove = input.moveX !== 0 || input.moveY !== 0;
    if (hasMove) {
      me.tx = me.x + input.moveX * 60;
      me.ty = me.y + input.moveY * 60;
      moveToward(me, dt, speed);
    } else if (owner === me) {
      me.vx *= 0.86;
      me.vy *= 0.86;
    } else {
      moveToward(me, dt, speed);
    }

    // Pass on a fresh press; shoot charges while held, fires on release.
    if (input.pass && owner === me && me.kickCd <= 0) passBall(world, me);
    if (owner === me && me.kickCd <= 0) {
      if (input.shoot) {
        world.shotCharging = true;
        world.shotPower = clamp(world.shotPower + dt * 1.4, 0, 1);
      } else if (world.shotCharging) {
        shootBall(world, me, Math.max(0.25, world.shotPower), input.mouseY);
        world.shotCharging = false;
        world.shotPower = 0;
      }
    } else {
      world.shotCharging = false;
      world.shotPower = 0;
    }
    // A click without the ball is a shot aimed at the clicked spot.
    if (input.click && owner === me && me.kickCd <= 0) {
      shootBall(world, me, 0.8, input.click.y);
    }
  }

  // AI for everyone except the human's player.
  for (const p of world.players) {
    if (p === me) continue;
    decideAi(world, p, dt);
    let speed = WALK_SPEED + 12;
    if (p.role === 'GK') speed = p.diving ? 330 : GK_SPEED;
    else if (owner && owner.team !== p.team && dist(p.x, p.y, b.x, b.y) < 340) {
      // Pressing the carrier: sprint to close the gap.
      speed = SPRINT_SPEED;
    }
    moveToward(p, dt, speed);
    // AI ball carrier is handled inside decideAi (pass/shoot); nothing else here.
  }

  // Keep players on the pitch (goalkeepers may step into the goal mouth).
  for (const p of world.players) {
    p.x = clamp(p.x, PITCH.x - GOAL_DEPTH, PITCH.x + PITCH.w + GOAL_DEPTH);
    p.y = clamp(p.y, PITCH.y - 6, PITCH.y + PITCH.h + 6);
  }

  // Separate overlapping players a little so the pack does not stack.
  for (let i = 0; i < world.players.length; i++) {
    for (let j = i + 1; j < world.players.length; j++) {
      const a = world.players[i];
      const c = world.players[j];
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        c.x += nx * push;
        c.y += ny * push;
      }
    }
  }

  // ---- ball ----
  // NB: re-read the owner here — a pass or shot above may just have set it
  // to null, and the ball must fly, not stick to its old carrier.
  const liveOwner = ballOwner(world);
  if (liveOwner) {
    // Dribble: the ball rides just ahead of its carrier.
    const fx = liveOwner.vx !== 0 || liveOwner.vy !== 0
      ? Math.atan2(liveOwner.vy, liveOwner.vx)
      : liveOwner.face >= 0 ? 0 : Math.PI;
    b.x = liveOwner.x + Math.cos(fx) * DRIBBLE_AHEAD;
    b.y = liveOwner.y + Math.sin(fx) * DRIBBLE_AHEAD;
    b.z = 0;
    b.vx = 0;
    b.vy = 0;
    // A nearby opponent can win it with a tackle.
    for (const p of world.players) {
      if (p.team === liveOwner.team || p.kickCd > 0) continue;
      if (dist(p.x, p.y, b.x, b.y) < PLAYER_R + BALL_R + 2) {
        if (world.rng() < dt * 1.5) {
          b.owner = p;
          b.lastTouch = p.team;
          world.stats.tackles += 1;
          world.events.push({ type: 'kick', power: 0.3 });
          pickControlled(world);
        }
      }
    }
  } else {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.z > 0 || b.vz > 0) {
      b.z += b.vz * dt;
      b.vz -= 520 * dt; // gravity pulls the shot back down
      if (b.z <= 0) {
        b.z = 0;
        b.vz = 0;
      }
    }
    const damp = Math.pow(BALL_FRICTION, dt * 10);
    b.vx *= damp;
    b.vy *= damp;
    if (Math.hypot(b.vx, b.vy) < 12) {
      b.vx = 0;
      b.vy = 0;
    }
    // Top and bottom walls bounce; the ends are goals or a goal-line wall.
    if (b.y < PITCH.y + BALL_R) {
      b.y = PITCH.y + BALL_R;
      b.vy = Math.abs(b.vy) * 0.55;
    }
    if (b.y > PITCH.y + PITCH.h - BALL_R) {
      b.y = PITCH.y + PITCH.h - BALL_R;
      b.vy = -Math.abs(b.vy) * 0.55;
    }
    // A loose ball is won by the first player who reaches it — but a
    // goalkeeper cannot simply swallow a fierce shot: against a fast ball
    // he has to be right on it (a genuine dive), or it flies past him.
    // A ball below knee height (z < 20) can be trapped; a higher one flies
    // over everyone, which is also why a rising shot is hard to stop.
    if (b.z < 20) {
      const ballSpeed = Math.hypot(b.vx, b.vy);
      for (const p of world.players) {
        if (p.kickCd > 0) continue;
        const d = dist(p.x, p.y, b.x, b.y);
        const reach = p.role === 'GK' && ballSpeed > 300 ? PLAYER_R + 7 : PLAYER_R + BALL_R + 3;
        if (d < reach) {
          b.owner = p;
          b.lastTouch = p.team;
          b.vx = 0;
          b.vy = 0;
          pickControlled(world);
          break;
        }
      }
    }
  }

  // ---- goals ----
  const inMouth = Math.abs(b.y - CY) < GOAL_HALF;
  // A ball under the crossbar (z < 55) that crosses the line is a goal;
  // one sailing over it (a rare high lob) bounces back off the bar.
  if (b.x > PITCH.x + PITCH.w + GOAL_DEPTH - 4 && inMouth && b.z < 55) {
    registerGoal(world, 'gold');
    return world;
  }
  if (b.x < PITCH.x - GOAL_DEPTH + 4 && inMouth && b.z < 55) {
    registerGoal(world, 'teal');
    return world;
  }
  // Behind the goal line but outside the mouth: the ball bounces back.
  if (b.x > PITCH.x + PITCH.w + GOAL_DEPTH - 4) {
    b.x = PITCH.x + PITCH.w + GOAL_DEPTH - 4;
    b.vx = -Math.abs(b.vx) * 0.5;
  }
  if (b.x < PITCH.x - GOAL_DEPTH + 4) {
    b.x = PITCH.x - GOAL_DEPTH + 4;
    b.vx = Math.abs(b.vx) * 0.5;
  }

  // ---- full time ----
  if (world.clock <= 0) {
    world.phase = 'end';
    world.phaseT = 0;
    world.events.push({ type: 'whistle', times: 3 });
  }
  return world;
}

function registerGoal(world, teamKey) {
  world.score[teamKey] += 1;
  const scorer = world.ball.lastTouch === teamKey
    ? nearestTo(world, world.ball.x, world.ball.y, teamKey, false)
    : null;
  world.lastGoal = { team: teamKey, scorer: scorer ? scorer.num : null };
  world.stats.goals += 1;
  world.scorerName = scorer
    ? `${TEAMS[teamKey].name} #${scorer.num}`
    : TEAMS[teamKey].name;
  world.phase = 'goal';
  world.phaseT = 0;
  world.ball.owner = null;
  world.events.push({ type: 'goal', team: teamKey });
  world.events.push({ type: 'whistle', times: 1 });
}

// Run a whole match with no human (both sides AI) — used by screenshots
// and by the Node self-test. `human` may drive the gold side instead.
export function simulate(world, seconds, human = null) {
  world.autoPilot = !human;
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    const input = human ? human(world, i * dt) : blankStepInput();
    stepWorld(world, input, dt);
    if (world.phase === 'end') break;
  }
  return world;
}

function blankStepInput() {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    pass: false,
    shoot: false,
    restart: false,
    click: null,
    mouseX: CY,
    mouseY: CY,
  };
}

// A one-line summary for tests and logs.
export function describe(world) {
  const mins = Math.floor(world.clock / 60);
  const secs = Math.floor(world.clock % 60);
  return (
    `${TEAMS.gold.short} ${world.score.gold}-${world.score.teal} ${TEAMS.teal.short}` +
    ` · ${mins}:${String(secs).padStart(2, '0')} · ${world.phase}`
  );
}
