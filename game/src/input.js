// Harvest Cup — keyboard and mouse state.
// One job: turn raw DOM events into the simple shape the game loop reads.

import { KEYS } from './config.js';

const pressed = new Set();
let mouse = { x: 0, y: 0, down: false, clicked: false, clickX: 0, clickY: 0 };

function codeIn(list) {
  return list.some((c) => pressed.has(c));
}

export function attachInput(canvas) {
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    pressed.add(e.code);
  });
  window.addEventListener('keyup', (e) => pressed.delete(e.code));
  window.addEventListener('blur', () => pressed.clear());

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
    mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (e) => {
    mouse.down = true;
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
    if (e.button === 0) e.preventDefault();
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
  });
}

// Read the current control state. `consumeClick` reports a mouse click once.
export function readInput() {
  let mx = 0;
  let my = 0;
  if (codeIn(KEYS.left)) mx -= 1;
  if (codeIn(KEYS.right)) mx += 1;
  if (codeIn(KEYS.up)) my -= 1;
  if (codeIn(KEYS.down)) my += 1;
  const len = Math.hypot(mx, my);
  if (len > 0) {
    mx /= len;
    my /= len;
  }
  const click = mouse.clicked
    ? { x: mouse.clickX, y: mouse.clickY }
    : null;
  mouse.clicked = false;
  return {
    moveX: mx,
    moveY: my,
    sprint: codeIn(KEYS.sprint),
    pass: codeIn(KEYS.pass),
    shoot: codeIn(KEYS.shoot),
    restart: codeIn(KEYS.restart),
    click,
    mouseX: mouse.x,
    mouseY: mouse.y,
  };
}

// For scripted scenes and tests: build an input object without a keyboard.
export function blankInput() {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    pass: false,
    shoot: false,
    restart: false,
    click: null,
    mouseX: 0,
    mouseY: 0,
  };
}
