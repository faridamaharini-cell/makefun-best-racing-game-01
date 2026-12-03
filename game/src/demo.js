// NOVA RIDGE GP — scripted demo modes for deterministic screenshots.
// ?demo=start   -> the grid at the "3" of the countdown
// ?demo=race&t=16 -> mid-race after t seconds, player auto-driven
// ?demo=overtake -> mid-pack battle late in lap 2
// ?demo=finish  -> the results screen after the player finishes
// The race is fast-forwarded synchronously at load (fixed 1/60 steps, no
// rendering), so a headless screenshot always catches the same frame.

export function demoMode() {
  const q = new URLSearchParams(window.location.search);
  const demo = q.get('demo');
  if (!demo) return null;
  const t = parseFloat(q.get('t') || '16');
  return { demo, t: isFinite(t) ? t : 16 };
}

// Drive the game forward `seconds` of racing with every car on AI control
// (the player included), stepping physics at a fixed dt. Returns nothing;
// the caller then renders one frame.
export function fastForward(game, seconds) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    game.step(dt, true);
    if (game.state === 'finished') break;
  }
}
