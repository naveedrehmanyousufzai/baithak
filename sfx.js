'use strict';
/* Sound effects mixed from real recordings (sounds/, see sounds/CREDITS.md).
   Each place has its own echo, and repeated hits are never quite the same. */
const Sfx = (() => {
  const TAKES = { pin: 3, crash: 2, thunk: 3, straw: 2, bounce: 3, rim: 2, clack: 3, dice: 2, killed: 4 }; // sounds with several takes
  const LOOPS = new Set(['roll', 'slide', 'sea', 'wind']);
  const ROOMS = { alley: [1.3, 0.5, 3200], pub: [0.5, 0.3, 2600], gym: [1.9, 0.6, 2800], room: [0.4, 0.12, 3000], open: [0.8, 0.08, 1500] }; // seconds, amount, brightness
  const EVERYWHERE = ['tap', 'good', 'bad', 'win', 'clack'];
  const buffers = new Map(), echoes = new Map(), last = {};
  let context = null, out = null, wet = null, send = null, room = 'room', wetRoom = null;

  const files = (name) => (TAKES[name] ? Array.from({ length: TAKES[name] }, (_, i) => name + (i + 1)) : [name]);
  const decode = (c, data) => new Promise((yes, no) => c.decodeAudioData(data, yes, no));

  /** Cross-fade the end into the start, so a loop has no seam. */
  function seamless(c, b) {
    const rate = b.sampleRate, skip = Math.round(rate * 0.08), fade = Math.round(rate * 0.3), src = b.getChannelData(0);
    const n = src.length - skip * 2 - fade, r = c.createBuffer(1, n, rate), d = r.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = i < fade ? src[skip + i] * Math.sqrt(i / fade) + src[skip + n + i] * Math.sqrt(1 - i / fade) : src[skip + i];
    return r;
  }
  function load(c, file) {
    if (!buffers.has(file)) {
      const entry = { buffer: null, ready: null };
      buffers.set(file, entry);
      entry.ready = fetch(`sounds/${file}.mp3`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((d) => decode(c, d))
        .then((b) => (entry.buffer = LOOPS.has(file) ? seamless(c, b) : b)).catch(() => { buffers.delete(file); return null; });
    }
    return buffers.get(file);
  }
  function echo(c, [sec, , tone]) {
    const rate = c.sampleRate, b = c.createBuffer(2, Math.ceil(sec * rate), rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let low = 0;
      for (let i = 0; i < d.length; i++) {
        const t = i / rate, k = 1 - Math.exp(-2 * Math.PI * (tone * Math.exp(-t * 2) + 300) / rate);
        low += (Math.random() * 2 - 1 - low) * k;
        d[i] = t < 0.01 ? 0 : low * Math.exp(-t * 6 / sec);
      }
    }
    return b;
  }
  function chain() {
    const c = Sound.wake();
    if (!c) return null;
    if (context !== c) {
      context = c;
      const limit = c.createDynamicsCompressor();
      limit.threshold.value = -10; limit.ratio.value = 6; limit.attack.value = 0.002; limit.release.value = 0.15;
      limit.connect(c.destination);
      out = c.createGain(); out.gain.value = 0.9; out.connect(limit);
      send = c.createGain(); wet = c.createConvolver();
      out.connect(send).connect(wet).connect(limit);
      wetRoom = null;
      EVERYWHERE.flatMap(files).forEach((f) => load(c, f));
    }
    if (wetRoom !== room) {
      if (!echoes.has(room)) echoes.set(room, echo(c, ROOMS[room]));
      wet.buffer = echoes.get(room);
      send.gain.value = ROOMS[room][1];
      wetRoom = room;
    }
    return c;
  }
  function start(c, buffer, vol, rate, pan, loop) {
    const src = c.createBufferSource(), gain = c.createGain();
    src.buffer = buffer; src.loop = loop; src.playbackRate.value = rate; gain.gain.value = vol;
    src.connect(gain);
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); gain.connect(p).connect(out); } else gain.connect(out);
    src.start();
    return { src, gain };
  }
  return {
    /** Set the place, and fetch the sounds a game needs so that none of them is late. */
    room(name, sounds = []) { room = name; const c = context && chain(); if (c) sounds.flatMap(files).forEach((f) => load(c, f)); },
    play(name, vol = 1, { rate = 1, pan = 0, vary = 0.05 } = {}) {
      if (!(vol > 0.01)) return;
      const c = chain();
      if (!c) return;
      const takes = files(name).filter((f, i, all) => all.length === 1 || f !== last[name]);
      const file = takes[Math.floor(Math.random() * takes.length)], entry = load(c, file), asked = performance.now();
      last[name] = file;
      const go = (b) => { if (b && performance.now() - asked < 250) start(c, b, Math.min(1.3, vol), rate * (1 + (Math.random() * 2 - 1) * vary), pan, false); };
      if (entry.buffer) go(entry.buffer); else entry.ready.then(go);
    },
    /** A sound that goes on until stopped, such as a rolling ball. */
    loop(name) {
      const c = chain();
      let voice = null, over = !c, want = [0, 1];
      const apply = () => { voice.gain.gain.setTargetAtTime(want[0], c.currentTime, 0.04); voice.src.playbackRate.setTargetAtTime(want[1], c.currentTime, 0.06); };
      if (c) { const e = load(c, name), go = (b) => { if (b && !over) { voice = start(c, b, 0, 1, 0, true); apply(); } }; if (e.buffer) go(e.buffer); else e.ready.then(go); }
      return {
        set(vol, rate = 1) { want = [vol, rate]; if (voice && !over) apply(); },
        stop(fade = 0.08) { if (over) return; over = true; if (voice) { voice.gain.gain.setTargetAtTime(0, c.currentTime, fade); voice.src.stop(c.currentTime + fade * 6); } },
      };
    },
  };
})();
