// Keyboard and mouse, read the same way by the live game and the screenshot autopilot:
// a direction vector, held buttons, and one-shot actions the loop consumes each frame.
//
// Controls: WASD or arrows to move. S doubles as sprint: hold S with another direction
// key to sprint (stamina drains), S alone still moves down. Space passes — or tackles when
// you do not have the ball. Shift shoots toward the goal. K tackles. Mouse: click to pass
// toward the cursor, Shift+click to shoot at it.

export const ACTION_PASS = 1;
export const ACTION_SHOOT = 2;
export const ACTION_TACKLE = 4;
export const ACTION_CONFIRM = 8;
export const ACTION_PAUSE = 16;

const MOVE_KEYS = ['w', 'a', 'd', 'arrowup', 'arrowleft', 'arrowright', 'arrowdown'];

export function createInput(canvas) {
  const keys = new Set();
  const state = {
    mouseX: 0, mouseY: 0, mouseDown: false,
    clickX: 0, clickY: 0, clicked: false, shiftClick: false,
    actions: 0,
  };

  function keyOf(e) {
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
  }
  function down(e) {
    const k = keyOf(e);
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (k === ' ') state.actions |= ACTION_PASS;
    if (k === 'shift') state.actions |= ACTION_SHOOT;
    if (k === 'k') state.actions |= ACTION_TACKLE;
    if (k === 'enter') state.actions |= ACTION_CONFIRM;
    if (k === 'p' || k === 'escape') state.actions |= ACTION_PAUSE;
  }
  function up(e) { keys.delete(keyOf(e)); }

  function mousePos(e) {
    const r = canvas.getBoundingClientRect();
    state.mouseX = ((e.clientX - r.left) / r.width) * 1280;
    state.mouseY = ((e.clientY - r.top) / r.height) * 720;
  }
  function mouseDown(e) {
    mousePos(e);
    state.mouseDown = true;
    state.clickX = state.mouseX;
    state.clickY = state.mouseY;
    state.clicked = true;
    state.shiftClick = e.shiftKey;
    if (e.shiftKey) state.actions |= ACTION_SHOOT;
    else state.actions |= ACTION_PASS;
  }
  function mouseUp() { state.mouseDown = false; }

  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  canvas.addEventListener('mousemove', mousePos);
  canvas.addEventListener('mousedown', mouseDown);
  window.addEventListener('mouseup', mouseUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    state,
    /** Movement direction from WASD/arrows, normalised; {x, y} in field space. */
    direction() {
      let x = 0;
      let y = 0;
      const sprinting = this.sprinting();
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      // S moves down only when it is not busy sprinting with another direction.
      if ((keys.has('s') && !sprinting) || keys.has('arrowdown')) y += 1;
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    /** Sprinting: S held together with any other movement key. */
    sprinting() {
      if (!keys.has('s')) return false;
      return MOVE_KEYS.some((k) => keys.has(k));
    },
    /** One-shot actions since the last call; each is delivered once. */
    takeActions() {
      const a = state.actions;
      state.actions = 0;
      return a;
    },
    /** A mouse click since the last call, with its field position; consumed once. */
    takeClick() {
      if (!state.clicked) return null;
      state.clicked = false;
      return { x: state.clickX, y: state.clickY, shift: state.shiftClick };
    },
    /** True when a digit key 1-3 was pressed (mode select on the title screen). */
    takeDigit() {
      for (const d of ['1', '2', '3']) {
        if (keys.has(d)) { keys.delete(d); return d; }
      }
      return null;
    },
  };
}
