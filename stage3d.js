'use strict';
/* Shared 3D stage for Bowling and Darts.
   The engine is loaded only when one of them opens. Every picture is made in code,
   so nothing else has to be downloaded and it all works offline. */

/** Smooth random pattern, 0 to 1. Repeats every px, py cells so textures have no seams. */
const Noise = (() => {
  const P = new Uint16Array(65536);
  let seed = 7;
  for (let i = 0; i < P.length; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; P[i] = seed >> 8; }
  const at = (x, y) => P[(x * 251 + y * 6421) & 65535] / 65535;
  const one = (x, y, px, py) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi;
    const a = ((xi % px) + px) % px, b = (a + 1) % px, c = ((yi % py) + py) % py, d = (c + 1) % py;
    const s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
    return (at(a, c) * (1 - s) + at(b, c) * s) * (1 - t) + (at(a, d) * (1 - s) + at(b, d) * s) * t;
  };
  return {
    one,
    fbm(x, y, px, py, octaves = 4) {
      let sum = 0, amp = 0.5, total = 0;
      for (let i = 0; i < octaves; i++) { sum += one(x, y, px, py) * amp; total += amp; x *= 2; y *= 2; px *= 2; py *= 2; amp *= 0.5; }
      return sum / total;
    },
  };
})();

const Stage3D = {
  T: null, renderer: null, envs: {}, views: {}, live: null,

  async load() {
    if (this.T) return this.T;
    const T = await import(new URL('vendor/three.js', document.baseURI).href);
    // Film look and colour grading, applied to every material: cool shadows, warm lights, a little more contrast and colour.
    T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace(
      'vec3 CustomToneMapping( vec3 color ) { return color; }',
      `vec3 CustomToneMapping( vec3 color ) {
        color = ACESFilmicToneMapping( color );
        float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
        color += mix( vec3( -0.006, 0.0, 0.020 ), vec3( 0.020, 0.006, -0.016 ), smoothstep( 0.05, 0.75, l ) );
        color = mix( vec3( l ), color, 1.14 );
        color = clamp( color, 0.0, 1.0 );
        return mix( color, color * color * ( 3.0 - 2.0 * color ), 0.28 );
      }`);
    const r = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.toneMapping = T.CustomToneMapping;
    r.localClippingEnabled = true;
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFShadowMap; // filtered, so shadow edges are soft
    r.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
    r.domElement.addEventListener('webglcontextrestored', () => {
      this.envs = {};
      if (this.live) { this.live.scene.environment = this.env(this.live.kind); this.live.wake(); }
    });
    this.renderer = r;
    this.ratio = Math.min(2, devicePixelRatio || 1);
    this.T = T;
    return T;
  },

  /** High dynamic range light from all around, from a small studio of very bright lamps. */
  env(kind) {
    if (this.envs[kind]) return this.envs[kind];
    const T = this.T, room = new T.Scene();
    const lamp = (rgb, power, w, hh, d, x, y, z) => {
      const m = new T.Mesh(new T.BoxGeometry(w, hh, d), new T.MeshBasicMaterial({ color: new T.Color(...rgb).multiplyScalar(power) }));
      m.position.set(x, y, z);
      room.add(m);
    };
    const wall = (rgb) => room.add(new T.Mesh(new T.BoxGeometry(20, 12, 20), new T.MeshBasicMaterial({ color: new T.Color(...rgb), side: T.BackSide })));
    if (kind === 'alley') {
      wall([0.05, 0.055, 0.1]);
      for (let i = -2; i <= 2; i++) lamp([1, 0.86, 0.68], 26, 5, 0.1, 0.5, 0, 5.6, i * 3.6);
      lamp([0.25, 0.4, 1], 9, 0.1, 0.5, 16, -9.6, 1.5, 0);
      lamp([1, 0.2, 0.5], 8, 0.1, 0.5, 16, 9.6, 1.5, 0);
      lamp([1, 0.95, 0.88], 5, 8, 2.5, 0.1, 0, 2.5, 9.6);
      lamp([0.3, 0.18, 0.09], 1, 20, 0.1, 20, 0, -5.8, 0);
    } else {
      wall([0.1, 0.065, 0.045]);
      lamp([1, 0.8, 0.55], 45, 3, 0.1, 3, -3, 5.7, 5);
      lamp([1, 0.86, 0.66], 26, 2.4, 0.1, 2.4, 5, 5.7, 2);
      lamp([0.55, 0.72, 1], 9, 0.1, 5, 4, -9.7, 1, 3);
      lamp([1, 0.55, 0.25], 6, 0.1, 2, 6, 9.7, 0, 4);
      lamp([1, 0.9, 0.8], 2.5, 8, 4, 0.1, 0, 1, 9.7);
    }
    const gen = new T.PMREMGenerator(this.renderer);
    const map = gen.fromScene(room, 0.025).texture;
    gen.dispose();
    room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    return (this.envs[kind] = map);
  },

  /* Pictures made in code */
  canvas(w, hh, paint) {
    const c = document.createElement('canvas');
    c.width = w; c.height = hh;
    paint(c.getContext('2d'), w, hh);
    return c;
  },
  /** pixel(x, y) returns [r, g, b], each 0 to 255. */
  pixels(w, hh, pixel) {
    return this.canvas(w, hh, (g) => {
      const im = g.createImageData(w, hh), d = im.data;
      for (let y = 0, i = 0; y < hh; y++) for (let x = 0; x < w; x++, i += 4) { const p = pixel(x, y); d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; d[i + 3] = 255; }
      g.putImageData(im, 0, 0);
    });
  },
  /** Bumps from a height picture, so light catches the grain. */
  bumps(w, hh, height, strength) {
    const f = new Float32Array(w * hh);
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) f[y * w + x] = height(x, y);
    return this.pixels(w, hh, (x, y) => {
      const l = f[y * w + (x + w - 1) % w], r = f[y * w + (x + 1) % w], u = f[((y + hh - 1) % hh) * w + x], d = f[((y + 1) % hh) * w + x];
      const nx = (l - r) * strength, ny = (d - u) * strength, k = 127 / Math.hypot(nx, ny, 1);
      return [128 + nx * k, 128 + ny * k, 128 + k];
    });
  },
  texture(canvas, color = true, repeat) {
    const T = this.T, t = new T.CanvasTexture(canvas);
    t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
    t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); }
    return t;
  },

  /**
   * Show a scene in the game. view = { kind, scene, camera, frame(dt) -> true while something moves }.
   * It draws only while something moves, to save the battery.
   */
  open(ctx, view, label, cls) {
    const { renderer: r } = this, canvas = r.domElement;
    const el = h('div.view3d.' + cls, { role: 'img', 'aria-label': label }, canvas);
    this.live = view;
    view.scene.environment = this.env(view.kind);
    let raf = 0, prev = 0, slow = 0, frames = 0;
    const size = () => {
      const w = el.clientWidth, hh = el.clientHeight;
      if (!w || !hh) return;
      r.setPixelRatio(this.ratio);
      r.setSize(w, hh, false);
      view.camera.aspect = w / hh;
      view.resize?.(w / hh);
      view.camera.updateProjectionMatrix();
      view.wake();
    };
    const tick = (now) => {
      raf = 0;
      if (!ctx.alive || this.live !== view) return;
      const real = (now - prev) / 1000, dt = Math.min(0.04, Math.max(0.001, real));
      prev = now;
      const more = view.frame(dt);
      r.render(view.scene, view.camera);
      // On a slower phone, draw fewer pixels rather than drop frames.
      if (real < 0.2) { slow += real; frames++; }
      if (frames === 45) {
        if (slow / frames > 1 / 42 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.35); size(); }
        slow = frames = 0;
      }
      if (more && !raf) raf = requestAnimationFrame(tick);
    };
    view.wake = () => { if (!raf) { prev = performance.now() - 16; raf = requestAnimationFrame(tick); } };
    const ray = new this.T.Raycaster(), p2 = new this.T.Vector2(), hit = new this.T.Vector3();
    /** Where a touch lands on a flat plane in the scene. */
    view.touch = (e, plane) => {
      const b = el.getBoundingClientRect();
      p2.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2);
      ray.setFromCamera(p2, view.camera);
      return ray.ray.intersectPlane(plane, hit);
    };
    const ro = new ResizeObserver(size);
    ro.observe(el);
    ctx.onCleanup(() => { ro.disconnect(); cancelAnimationFrame(raf); if (this.live === view) this.live = null; });
    return el;
  },

  /** Load the engine, build the scene once, then hand it to the game. */
  prepare(ctx, name, build, begin) {
    const wait = h('p.on-color', { role: 'status' }, 'Setting up the lights…');
    ctx.stage.append(wait);
    (async () => {
      try {
        const T = await this.load();
        await new Promise((ok) => setTimeout(ok, 30)); // let the message appear first
        if (!ctx.alive) return;
        this.views[name] ||= build(T);
        wait.remove();
        begin(T, this.views[name]);
      } catch (err) {
        console.error(err);
        wait.textContent = 'This phone could not start the 3D picture. Close the app, open it again and try once more.';
      }
    })();
  },
};
