// NOVA RIDGE GP — keyboard input.
// Arrows / WASD for driving, Enter to start, R to restart. Also exposes a
// tiny touch/mouse hook: clicking the canvas starts the race, so the menu
// works with a mouse too.

export function createInput(onStart, onRestart) {
  const keys = new Set();

  const KEYMAP = {
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
  };

  function down(e) {
    if (KEYMAP[e.code]) {
      keys.add(KEYMAP[e.code]);
      e.preventDefault();
    }
    if (e.code === 'Enter') onStart();
    if (e.code === 'KeyR') onRestart();
  }

  function up(e) {
    if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]);
  }

  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => keys.clear());

  return {
    read() {
      return {
        throttle: keys.has('up') ? 1 : 0,
        brake: keys.has('down') ? 1 : 0,
        steer: (keys.has('left') ? -1 : 0) + (keys.has('right') ? 1 : 0),
      };
    },
    get anyKey() {
      return keys.size > 0;
    },
    dispose() {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    },
  };
}
