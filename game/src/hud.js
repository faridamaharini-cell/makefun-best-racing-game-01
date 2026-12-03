// NOVA RIDGE GP — screen-space HUD.
// Lap counter, position, race timer, best lap, speed readout, countdown,
// banners and the results screen. Drawn after the world, in screen space,
// so it stays crisp at any camera zoom.

function fmtTime(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

function fmtLap(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

export function drawHud(ctx, W, H, state) {
  const { player, cars, raceTime, countdown, banner, results, totalLaps } = state;

  ctx.textBaseline = 'alphabetic';

  // --- Top-left: lap ---
  ctx.fillStyle = 'rgba(8, 6, 18, 0.62)';
  roundRect(ctx, 16, 14, 132, 64, 10);
  ctx.fill();
  ctx.fillStyle = '#c4b5fd';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('LAP', 30, 36);
  ctx.fillStyle = '#fff';
  ctx.font = '800 30px system-ui, sans-serif';
  const lapShow = Math.min(player.lap, totalLaps);
  ctx.fillText(`${lapShow}/${totalLaps}`, 30, 66);

  // --- Top-centre: race time + best lap ---
  ctx.fillStyle = 'rgba(8, 6, 18, 0.62)';
  roundRect(ctx, W / 2 - 110, 14, 220, 64, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(fmtTime(raceTime), W / 2, 44);
  ctx.fillStyle = '#a78bfa';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(`BEST  ${fmtLap(player.bestLap)}`, W / 2, 66);
  ctx.textAlign = 'left';

  // --- Top-right: position ---
  ctx.fillStyle = 'rgba(8, 6, 18, 0.62)';
  roundRect(ctx, W - 148, 14, 132, 64, 10);
  ctx.fill();
  ctx.fillStyle = '#facc15';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`P${player.place}`, W - 62, 48);
  ctx.fillStyle = '#c4b5fd';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(`/ ${cars.length}`, W - 30, 48);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText('POSITION', W - 132, 68);

  // --- Bottom-right: speed ---
  const kmh = Math.round(Math.abs(player.speed) * 0.58);
  ctx.fillStyle = 'rgba(8, 6, 18, 0.62)';
  roundRect(ctx, W - 196, H - 92, 180, 76, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '800 44px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), W - 66, H - 34);
  ctx.fillStyle = '#a78bfa';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('km/h', W - 28, H - 34);
  ctx.textAlign = 'left';
  // Speed bar.
  const frac = Math.min(Math.abs(player.speed) / 430, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, W - 180, H - 26, 148, 8, 4);
  ctx.fill();
  ctx.fillStyle = player.boostFlash > 0 ? '#22d3ee' : '#8b5cf6';
  if (frac > 0.01) {
    roundRect(ctx, W - 180, H - 26, 148 * frac, 8, 4);
    ctx.fill();
  }

  // --- Countdown ---
  if (countdown !== null && countdown !== undefined) {
    ctx.textAlign = 'center';
    if (countdown > 0.2) {
      const n = Math.ceil(countdown);
      ctx.fillStyle = 'rgba(8, 6, 18, 0.45)';
      ctx.beginPath();
      ctx.arc(W / 2, H / 2 - 30, 64, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.font = '800 84px system-ui, sans-serif';
      ctx.fillText(String(n), W / 2, H / 2 + 2);
    } else {
      ctx.fillStyle = '#a3e635';
      ctx.font = '800 84px system-ui, sans-serif';
      ctx.fillText('GO!', W / 2, H / 2 + 2);
    }
    ctx.textAlign = 'left';
  }

  // --- Banner (FINAL LAP / FINISH / BOOST) ---
  if (banner && banner.until > performance.now() / 1000) {
    ctx.textAlign = 'center';
    ctx.font = '800 40px system-ui, sans-serif';
    ctx.fillStyle = banner.color || '#facc15';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 12;
    ctx.fillText(banner.text, W / 2, 150);
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
  }

  // --- Results screen ---
  if (results) {
    ctx.fillStyle = 'rgba(8, 6, 18, 0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(20, 14, 38, 0.95)';
    roundRect(ctx, W / 2 - 250, 84, 500, 540, 16);
    ctx.fill();
    ctx.strokeStyle = '#8b5cf6';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.font = '800 40px system-ui, sans-serif';
    ctx.fillText(results.title, W / 2, 140);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText(`Total time  ${fmtTime(results.totalTime)}    Best lap  ${fmtLap(results.bestLap)}`, W / 2, 172);
    ctx.textAlign = 'left';
    const rows = results.standings;
    let y = 214;
    ctx.font = '700 17px system-ui, sans-serif';
    rows.forEach((row, i) => {
      const isPlayer = row.player;
      ctx.fillStyle = isPlayer ? 'rgba(139, 92, 246, 0.35)' : 'rgba(255,255,255,0.05)';
      roundRect(ctx, W / 2 - 226, y - 22, 452, 34, 8);
      ctx.fill();
      ctx.fillStyle = i === 0 ? '#facc15' : '#e2e8f0';
      ctx.fillText(`${i + 1}`, W / 2 - 208, y);
      ctx.fillStyle = row.color;
      ctx.beginPath();
      ctx.arc(W / 2 - 168, y - 6, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(row.name, W / 2 - 150, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#c4b5fd';
      ctx.fillText(row.time, W / 2 + 208, y);
      ctx.textAlign = 'left';
      y += 42;
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#a78bfa';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText('Press R or click to race again', W / 2, 592);
    ctx.textAlign = 'left';
  }
}

export function drawMenu(ctx, W, H) {
  ctx.fillStyle = 'rgba(8, 6, 18, 0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#facc15';
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 18;
  ctx.fillText('NOVA RIDGE GP', W / 2, 220);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillText('A dusk mountain-ridge circuit · 8 cars · 3 laps · boost pads', W / 2, 264);
  ctx.fillStyle = '#fff';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click START to race', W / 2, 340);
  ctx.fillStyle = '#a78bfa';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('Steer  ← → or A / D      Accelerate  ↑ or W      Brake  ↓ or S', W / 2, 400);
  ctx.fillText('Drift with hard steering at speed · cyan pads give a boost · R restarts', W / 2, 430);
  ctx.textAlign = 'left';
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

export { fmtTime, fmtLap };
