// NOVA RIDGE GP — canvas renderer.
// Dusk mountain-ridge look: gradient sky, layered ridge silhouettes, a
// floodlit asphalt circuit with red/white kerbs, and cars with headlight
// glow. All world drawing happens under one camera transform; the HUD is
// drawn separately in screen space by hud.js.

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  // Pre-rendered sky background (static, drawn once per frame as an image).
  const sky = document.createElement('canvas');
  sky.width = W;
  sky.height = H;
  {
    const g = sky.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#1b1035');
    grad.addColorStop(0.45, '#3b1d5a');
    grad.addColorStop(0.72, '#8a3b63');
    grad.addColorStop(1, '#e8703a');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    // Stars in the upper sky.
    g.fillStyle = 'rgba(255,255,255,0.85)';
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 90; i++) {
      const x = rnd() * W;
      const y = rnd() * H * 0.34;
      const r = rnd() * 1.4 + 0.4;
      g.globalAlpha = 0.25 + rnd() * 0.6;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    // Low sun on the horizon.
    const sun = g.createRadialGradient(W * 0.78, H * 0.62, 4, W * 0.78, H * 0.62, 150);
    sun.addColorStop(0, 'rgba(255, 214, 130, 0.95)');
    sun.addColorStop(0.35, 'rgba(255, 150, 80, 0.55)');
    sun.addColorStop(1, 'rgba(255, 120, 60, 0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, W, H);
    // Layered ridge silhouettes.
    const ridge = (baseY, amp, color) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, H);
      let y = baseY;
      for (let x = 0; x <= W; x += 40) {
        y = baseY + Math.sin(x * 0.011 + baseY) * amp + Math.sin(x * 0.004) * amp * 0.6;
        g.lineTo(x, y);
      }
      g.lineTo(W, H);
      g.closePath();
      g.fill();
    };
    ridge(H * 0.52, 46, '#2a1745');
    ridge(H * 0.62, 34, '#1d0f31');
  }

  // Deterministic trackside dressing: bushes and pines scattered on the
  // moor outside the asphalt, generated once from the track bounds.
  let decor = null;
  function makeDecor(track) {
    let seed = 1234567;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const b = track.bounds;
    const items = [];
    for (let tries = 0; tries < 600 && items.length < 150; tries++) {
      const x = b.minX - 420 + rnd() * (b.maxX - b.minX + 840);
      const y = b.minY - 420 + rnd() * (b.maxY - b.minY + 840);
      const near = track.nearest(x, y, 0);
      if (near.dist < track.halfWidth + 55) continue;
      items.push({
        x,
        y,
        r: 7 + rnd() * 14,
        pine: rnd() < 0.35,
        color: ['#1c2b24', '#2c2140', '#241f33', '#1f2f28'][Math.floor(rnd() * 4)],
      });
    }
    return items;
  }

  function drawGround(track) {
    const b = track.bounds;
    // Moor ground: solid near the circuit, fading out to the dusk sky
    // toward the screen edges so the ridge backdrop stays visible.
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    const R = Math.hypot(b.maxX - b.minX, b.maxY - b.minY) / 2 + 520;
    const g = ctx.createRadialGradient(cx, cy, R * 0.3, cx, cy, R);
    g.addColorStop(0, '#261b36');
    g.addColorStop(0.72, '#241a33');
    g.addColorStop(1, 'rgba(36, 26, 51, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(b.minX - 700, b.minY - 700, b.maxX - b.minX + 1400, b.maxY - b.minY + 1400);
    if (!decor) decor = makeDecor(track);
    for (const d of decor) {
      ctx.fillStyle = d.color;
      if (d.pine) {
        ctx.beginPath();
        ctx.moveTo(d.x, d.y - d.r * 1.4);
        ctx.lineTo(d.x - d.r, d.y + d.r * 0.8);
        ctx.lineTo(d.x + d.r, d.y + d.r * 0.8);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function tracePath(points) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
  }

  function drawTrack(track) {
    const pts = track.points;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Grass / moor inside the world is the page background; the circuit:
    // red kerb edge, white dashed kerb, asphalt, centre dashes.
    ctx.strokeStyle = '#c2410c';
    ctx.lineWidth = track.halfWidth * 2 + 16;
    tracePath(pts);
    ctx.stroke();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = track.halfWidth * 2 + 16;
    ctx.setLineDash([30, 30]);
    tracePath(pts);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#33313e';
    ctx.lineWidth = track.halfWidth * 2;
    tracePath(pts);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.setLineDash([22, 26]);
    tracePath(pts);
    ctx.stroke();
    ctx.setLineDash([]);

    // Boost pads: glowing cyan chevrons.
    for (const pad of track.boostPads) {
      const at = track.pointAt(pad.s);
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.rotate(at.angle);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.85)';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 18;
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(-14 + k * 20, -30);
        ctx.lineTo(2 + k * 20, 0);
        ctx.lineTo(-14 + k * 20, 30);
        ctx.lineTo(-2 + k * 20, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Start / finish line: checkered band across the track at s = 0.
    const start = track.pointAt(0);
    ctx.save();
    ctx.translate(start.x, start.y);
    ctx.rotate(start.angle);
    const rows = 2;
    const cols = 8;
    const cw = (track.halfWidth * 2) / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
        ctx.fillRect(-7 + r * 7, -track.halfWidth + c * cw, 7, cw);
      }
    }
    ctx.restore();

    // Start gantry posts.
    const nx = Math.cos(start.angle + Math.PI / 2);
    const ny = Math.sin(start.angle + Math.PI / 2);
    ctx.fillStyle = '#f59e0b';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(start.x + nx * side * (track.halfWidth + 12), start.y + ny * side * (track.halfWidth + 12), 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSkids(skids) {
    ctx.lineCap = 'round';
    for (const s of skids) {
      ctx.strokeStyle = `rgba(10, 8, 18, ${s.alpha})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
  }

  function drawParticles(particles) {
    for (const p of particles) {
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawCar(car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Headlight glow at dusk.
    const beam = ctx.createRadialGradient(18, 0, 2, 18, 0, 46);
    beam.addColorStop(0, 'rgba(255, 240, 180, 0.5)');
    beam.addColorStop(1, 'rgba(255, 240, 180, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.arc(18, 0, 46, 0, Math.PI * 2);
    ctx.fill();
    // Boost flame.
    if (car.boostFlash > 0) {
      ctx.fillStyle = `rgba(34, 211, 238, ${0.35 + car.boostFlash})`;
      ctx.beginPath();
      ctx.moveTo(-16, -7);
      ctx.lineTo(-16 - 22 * car.boostFlash, 0);
      ctx.lineTo(-16, 7);
      ctx.closePath();
      ctx.fill();
    }
    // Body.
    ctx.fillStyle = car.dark;
    roundRect(-17, -9.5, 34, 19, 6);
    ctx.fill();
    ctx.fillStyle = car.color;
    roundRect(-16, -8.5, 32, 17, 5);
    ctx.fill();
    // Cockpit + windshield.
    ctx.fillStyle = '#0f172a';
    roundRect(2, -6, 9, 12, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(148, 197, 255, 0.85)';
    roundRect(8, -5, 4, 10, 2);
    ctx.fill();
    // Racing stripe.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(-14, -1.2, 26, 2.4);
    // Wheels.
    ctx.fillStyle = '#0b0b12';
    ctx.fillRect(-12, -11, 8, 4);
    ctx.fillRect(6, -11, 8, 4);
    ctx.fillRect(-12, 7, 8, 4);
    ctx.fillRect(6, 7, 8, 4);
    ctx.restore();

    // Player marker.
    if (isPlayer) {
      ctx.save();
      ctx.translate(car.x, car.y - 30);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(-8, -4);
      ctx.lineTo(8, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawMinimap(track, cars, x, y, w, h) {
    const b = track.bounds;
    const sx = w / (b.maxX - b.minX);
    const sy = h / (b.maxY - b.minY);
    const s = Math.min(sx, sy) * 0.92;
    const ox = x + (w - (b.maxX - b.minX) * s) / 2;
    const oy = y + (h - (b.maxY - b.minY) * s) / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 6, 18, 0.72)';
    roundRect(x - 8, y - 8, w + 16, h + 16, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < track.points.length; i++) {
      const p = track.points[i];
      const px = ox + (p.x - b.minX) * s;
      const py = oy + (p.y - b.minY) * s;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = '#a78bfa';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const car of cars) {
      const px = ox + (car.x - b.minX) * s;
      const py = oy + (car.y - b.minY) * s;
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(px, py, car.player ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.player) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  return {
    ctx,
    W,
    H,
    drawFrame(world) {
      const { track, cars, skids, particles, camera } = world;
      // Sky backdrop (screen space), then the world.
      ctx.drawImage(sky, 0, 0);
      // World transform.
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(camera.zoom, camera.zoom);
      ctx.translate(-camera.x, -camera.y);
      drawGround(track);
      drawTrack(track);
      drawSkids(skids);
      drawParticles(particles);
      // Cars: backmarkers first so the leader draws on top.
      const ordered = [...cars].sort((a, b) => a.totalS - b.totalS);
      for (const car of ordered) drawCar(car, car.player);
      ctx.restore();
      // Dusk vignette.
      const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
      vg.addColorStop(0, 'rgba(10, 6, 20, 0)');
      vg.addColorStop(1, 'rgba(10, 6, 20, 0.42)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    },
    drawMinimap,
  };
}
