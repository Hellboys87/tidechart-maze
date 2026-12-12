// audio.js — all sound is synthesised with WebAudio: soft sand steps, water
// splashes, pearl chimes, the gate's hum and a low tide drone. No audio files.

export function createAudio() {
  let ctx = null;
  let master = null;
  let drone = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, filterFreq, gain = 0.1, delay = 0) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(env).connect(master);
    src.start(t0);
  }

  function startDrone() {
    if (muted || drone || !ensure()) return;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = 'sine';
    osc.frequency.value = 55;
    osc2.type = 'sine';
    osc2.frequency.value = 82.5;
    filter.type = 'lowpass';
    filter.frequency.value = 220;
    gain.gain.value = 0.0;
    gain.gain.linearRampToValueAtTime(0.035, ctx.currentTime + 2);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain).connect(master);
    osc.start();
    osc2.start();
    drone = { osc, osc2, gain };
  }

  return {
    unlock() { ensure(); startDrone(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },
    step() { noise(0.07, 700, 0.045); },
    splashStep() { noise(0.16, 1400, 0.09); tone(320, 0.12, 'sine', 0.03, 180); },
    chalk() { noise(0.09, 2600, 0.06); },
    waypoint() { tone(660, 0.1, 'triangle', 0.08, 880); },
    pulse() {
      tone(523, 0.5, 'sine', 0.12);
      tone(784, 0.6, 'sine', 0.09, null, 0.08);
      tone(1046, 0.7, 'sine', 0.06, null, 0.16);
    },
    pearl() {
      tone(1318, 0.35, 'sine', 0.16);
      tone(1760, 0.45, 'sine', 0.12, null, 0.09);
      tone(2637, 0.5, 'sine', 0.06, null, 0.18);
    },
    gateLocked() { tone(196, 0.3, 'triangle', 0.14, 147); },
    gateOpen() {
      tone(392, 0.7, 'triangle', 0.14);
      tone(587, 0.8, 'triangle', 0.12, null, 0.12);
      tone(784, 1.0, 'sine', 0.12, null, 0.24);
    },
    levelComplete() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.55, 'triangle', 0.14, null, i * 0.13));
      noise(0.7, 900, 0.05, 0.1);
    },
    drowned() {
      tone(330, 1.4, 'sine', 0.16, 82);
      noise(1.2, 600, 0.12);
    },
    uiClick() { tone(740, 0.07, 'triangle', 0.07); },
  };
}
