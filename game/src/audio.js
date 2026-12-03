// NOVA RIDGE GP — tiny WebAudio synth, no audio files.
// Engine hum follows speed, a filtered-noise burst plays for skids, and
// short beeps mark the countdown. Everything is created lazily on the first
// user gesture, so headless renders and the demo fast-forward stay silent
// and never throw.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let enabled = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      engineOsc.connect(lp);
      lp.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      // Skid noise: looping white-noise buffer through a band-pass.
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      bp.Q.value = 1.2;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(bp);
      bp.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
      enabled = true;
      return true;
    } catch {
      return false;
    }
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    engine(speed01, racing) {
      if (!enabled || !ctx) return;
      const t = ctx.currentTime;
      engineGain.gain.setTargetAtTime(racing ? 0.05 + speed01 * 0.05 : 0.0, t, 0.1);
      engineOsc.frequency.setTargetAtTime(55 + speed01 * 165, t, 0.08);
    },
    skid(on) {
      if (!enabled || !ctx) return;
      skidGain.gain.setTargetAtTime(on ? 0.06 : 0.0, ctx.currentTime, 0.06);
    },
    beep(final) {
      if (!ensure() || !ctx) return;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.value = final ? 880 : 440;
      g.gain.setValueAtTime(0.12, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.2);
    },
  };
}
