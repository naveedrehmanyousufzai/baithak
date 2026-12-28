'use strict';
/* Shared 3D stage for the 3D games.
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
    if (kind === 'day') { // open sky: bright blue above, pale at the horizon, grass below, and a very bright sun
      const g = new T.SphereGeometry(10, 32, 24), p = g.attributes.position, col = [];
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) / 10, k = Math.pow(Math.max(0, y), 0.45);
        col.push(...(y < -0.02 ? [0.1, 0.15, 0.06] : [1.5 - 1.15 * k, 1.6 - 0.85 * k, 1.75 - 0.25 * k]));
      }
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      room.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
      lamp([1, 0.86, 0.64], 95, 1.6, 1.6, 1.6, -4.4, 6.4, 3.6);
    } else if (kind === 'gym') {
      wall([0.09, 0.08, 0.085]);
      for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) lamp([1, 0.95, 0.86], 24, 1.8, 0.1, 1.8, i * 5, 5.7, k * 5);
      lamp([0.35, 0.21, 0.1], 1.6, 20, 0.1, 20, 0, -5.8, 0);
      lamp([0.3, 0.45, 1], 5, 0.1, 1.5, 14, -9.7, 2, 0);
      lamp([1, 0.4, 0.2], 5, 0.1, 1.5, 14, 9.7, 2, 0);
    } else if (kind === 'alley') {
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
  /**
   * Splat mapping: up to four ground textures blended by a weight picture.
   * layers: [{ pixel(x, y) -> [r, g, b, height 0 to 1], size: metres one tile covers, rough }]
   * weight(u, v) -> four weights. area: [x0, z0, width, depth] of the ground it covers.
   * Where two layers meet, the higher detail wins, so grass blades poke through sand instead of fading.
   */
  splat({ layers, weight, area, res = 256, detail = 256, bump = 0.02, tint }) {
    const T = this.T;
    const make = (w, hh, fn, srgb) => {
      const d = new Uint8Array(w * hh * 4);
      for (let y = 0, i = 0; y < hh; y++) for (let x = 0; x < w; x++, i += 4) { const p = fn(x, y); for (let k = 0; k < 4; k++) d[i + k] = Math.max(0, Math.min(255, p[k])); }
      const t = new T.DataTexture(d, w, hh, T.RGBAFormat);
      t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
      t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true;
      t.anisotropy = 8;
      if (srgb) t.wrapS = t.wrapT = T.RepeatWrapping;
      t.needsUpdate = true;
      return t;
    };
    const maps = layers.map((l) => make(detail, detail, (x, y) => { const p = l.pixel(x, y); return [p[0], p[1], p[2], p[3] * 255]; }, true));
    const paint = (fn) => make(res, res, (x, y) => fn((x + 0.5) / res, (y + 0.5) / res).map((v) => v * 255), false);
    const pad = (a, v) => [0, 1, 2, 3].map((i) => a[i] ?? v);
    const uniforms = {
      sWeight: { value: paint(weight) }, sArea: { value: area.slice() },
      sScale: { value: pad(layers.map((l) => 1 / l.size), 1) }, sRough: { value: pad(layers.map((l) => l.rough), 1) }, sBump: { value: bump },
      sHole: { value: new T.Vector3(1e6, 0, 0) }, // x, z, radius of a real hole cut in the ground
    };
    maps.forEach((m, i) => { uniforms['sMap' + i] = { value: m }; });
    const mat = new T.MeshStandardMaterial({ color: tint || '#ffffff', roughness: 1 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvGround = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      const n = layers.length, each = (f) => Array.from({ length: n }, (_, i) => f(i, 'xyzw'[i])).join('\n');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vGround;
          uniform sampler2D sWeight; uniform vec4 sArea, sScale, sRough; uniform float sBump; uniform vec3 sHole;
          ${each((i) => `uniform sampler2D sMap${i};`)}
          float sHeight = 0.0, sGloss = 1.0;`)
        .replace('#include <map_fragment>', `
          if ( distance( vGround.xz, sHole.xy ) < sHole.z ) discard;
          vec4 w = texture2D( sWeight, ( vGround.xz - sArea.xy ) / sArea.zw );
          float far = texture2D( sMap0, vGround.xz * sScale.x * 0.13 ).a;
          vec4 hh = vec4( 0.0 ); vec3 mixed = vec3( 0.0 );
          ${each((i, c) => `vec4 c${i} = texture2D( sMap${i}, vGround.xz * sScale.${c} ); hh.${c} = c${i}.a;`)}
          vec4 b = w + hh * 0.55 * step( vec4( 0.004 ), w );
          float top = max( max( b.x, b.y ), max( b.z, b.w ) ) - 0.22;
          b = max( b - top, 0.0 ) * step( vec4( 0.004 ), w );
          b /= max( dot( b, vec4( 1.0 ) ), 0.0001 );
          ${each((i, c) => `mixed += c${i}.rgb * b.${c};`)}
          sHeight = dot( b, hh ); sGloss = dot( b, sRough );
          diffuseColor.rgb *= mixed * ( 0.78 + 0.44 * far );`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sGloss;')
        .replace('#include <normal_fragment_maps>', `{
          vec3 px = dFdx( - vViewPosition ), py = dFdy( - vViewPosition );
          vec2 dh = vec2( dFdx( sHeight ), dFdy( sHeight ) ) * sBump;
          vec3 r1 = cross( py, normal ), r2 = cross( normal, px );
          float det = dot( px, r1 );
          normal = normalize( abs( det ) * normal - sign( det ) * ( dh.x * r1 + dh.y * r2 ) );
        }`);
    };
    mat.customProgramCacheKey = () => 'splat' + layers.length;
    mat.hole = uniforms.sHole.value;
    /** Paint new weights, for a new golf hole. */
    mat.repaint = (fn) => { const old = uniforms.sWeight.value; uniforms.sWeight.value = paint(fn); old.dispose(); };
    return mat;
  },
  /** A sheet of ground whose height comes from a function. sheet.shape(fn) changes it. */
  terrain(mat, [x0, z0, w, d], nx, nz) {
    const T = this.T, geo = new T.PlaneGeometry(w, d, nx, nz).rotateX(-Math.PI / 2).translate(x0 + w / 2, 0, z0 + d / 2), mesh = new T.Mesh(geo, mat), p = geo.attributes.position;
    mesh.receiveShadow = true;
    mesh.shape = (fn) => { for (let i = 0; i < p.count; i++) p.setY(i, fn(p.getX(i), p.getZ(i))); p.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere(); return mesh; };
    return mesh;
  },
  /** Blades of grass, all in one draw. spot(i) returns [x, y, z, height] or nothing. */
  blades(count, spot, width = 0.012) {
    const T = this.T, g = new T.BufferGeometry(), w = width;
    g.setAttribute('position', new T.Float32BufferAttribute([-w, 0, 0, w, 0, 0, -w * 0.6, 0.55, 0.06, w * 0.6, 0.55, 0.06, 0, 1, 0.24], 3));
    g.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0.3, 0, 1, 0.3, 0, 1, 0.2, 0, 1, 0.2, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
    const m = new T.InstancedMesh(g, new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75, side: T.DoubleSide }), count), o = new T.Object3D(), c = new T.Color();
    let n = 0;
    for (let i = 0; i < count; i++) {
      const s = spot(i);
      if (!s) continue;
      o.position.set(s[0], s[1], s[2]); o.rotation.set((Math.random() - 0.5) * 0.7, Math.random() * 6.3, 0); o.scale.set(1, s[3], s[3]); o.updateMatrix();
      m.setMatrixAt(n, o.matrix);
      const k = 0.55 + Math.random() * 0.55;
      m.setColorAt(n++, c.setRGB(0.3 * k + Math.random() * 0.08, 0.46 * k, 0.12 * k));
    }
    m.count = n; m.receiveShadow = true; m.frustumCulled = false;
    return m;
  },
  /** Sky with soft clouds, for a background. */
  sky(low = [214, 230, 242], high = [74, 134, 206], cloud = 1) {
    const T = this.T, pic = this.pixels(1024, 512, (x, y) => {
      const k = Math.min(1, Math.max(0, 1 - y / 262)), e = Math.pow(k, 0.6);
      const n = Noise.fbm(x / 1024 * 12, y / 26 / (0.35 + (1 - k) * 0.8), 12, 64, 5), c = Math.max(0, Math.min(1, (n - 0.52) * 4.2)) * cloud * Math.min(1, k * 7) * (1 - k * 0.55);
      const lit = 236 + n * 18;
      return low.map((v, i) => { const s = v + (high[i] - v) * e; return s + (lit - s) * c; });
    });
    const m = new T.Mesh(new T.SphereGeometry(90, 40, 24), new T.MeshBasicMaterial({ map: this.texture(pic), side: T.BackSide, toneMapped: false, depthWrite: false }));
    m.renderOrder = -10;
    return m;
  },
  /** The sun: warm light with soft shadows over the part of the scene given by its middle and half size. */
  sun(scene, [x, y, z], [tx, ty, tz], half, power = 3.6, res = 2048) {
    const T = this.T, l = new T.DirectionalLight('#ffe9c8', power), c = l.shadow.camera;
    l.position.set(tx + x, ty + y, tz + z); l.target.position.set(tx, ty, tz);
    l.castShadow = true; l.shadow.mapSize.set(res, res); l.shadow.radius = 4; l.shadow.bias = -0.0005; l.shadow.normalBias = half * 0.006;
    c.left = c.bottom = -half; c.right = c.top = half; c.near = 0.1; c.far = Math.hypot(x, y, z) * 2.2;
    scene.add(l, l.target);
    return l;
  },
  /** Wood with grain along x. */
  wood(rgb, { gloss = 0.5, scale = 1, coat = 0.4 } = {}) {
    const T = this.T, f = (x, y) => Noise.fbm(x / 60 * scale, y / 5 * scale, 9, 52, 4);
    return new T.MeshPhysicalMaterial({
      map: this.texture(this.pixels(512, 256, (x, y) => { const n = f(x, y), v = 0.62 + n * 0.58 - Math.pow(Math.abs(Math.sin(n * 22)), 8) * 0.15; return rgb.map((c) => c * v); }), true, [1, 1]),
      normalMap: this.texture(this.bumps(512, 256, f, 2.5), false, [1, 1]), roughness: gloss, clearcoat: coat, clearcoatRoughness: 0.25,
    });
  },
  /** A square wooden frame with rounded edges around a board that reaches `half` from the middle. */
  frame(mat, half, width, height, round = 0.09, down = 0.28) {
    const T = this.T, edge = new T.Shape(), group = new T.Group();
    edge.moveTo(0, -down); edge.lineTo(0, height - round); edge.quadraticCurveTo(0, height, round, height); edge.lineTo(width - round, height); edge.quadraticCurveTo(width, height, width, height - round); edge.lineTo(width, -down); edge.closePath();
    const pts = edge.getPoints(8), pos = [], uv = [], idx = [];
    pts.forEach((q, i) => { for (const s of [-1, 1]) { pos.push(s * (half + q.x), q.y, half + q.x); uv.push(s * 0.5 + 0.5, i / pts.length * 1.6); } if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } });
    const rail = new T.BufferGeometry();
    rail.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); rail.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); rail.setIndex(idx); rail.computeVertexNormals();
    mat.side = T.DoubleSide;
    for (let q = 0; q < 4; q++) { const m = new T.Mesh(rail, mat); m.rotation.y = q * Math.PI / 2; m.castShadow = m.receiveShadow = true; group.add(m); }
    return group;
  },
  /**
   * The NR Ventures logo as a flat sign facing +z, `width` wide. With a plate it is a printed board,
   * without one only the shapes show, as if painted on whatever is behind.
   */
  // The orange is a little deeper than on the pages, because the lights wash it out.
  brand(width, { shape = 'horizontal', ink = '#ffffff', fire = '#f53d06', plate = null, glow = 0 } = {}) {
    const T = this.T, pad = plate ? 1.16 : 1.02, ratio = plate ? Brand.ratio(shape) / 1.55 : Brand.ratio(shape), W = 1024, H = Math.round(W / ratio);
    const map = this.texture(this.canvas(W, H, (g) => {
      g.clearRect(0, 0, W, H);
      if (plate) { g.fillStyle = plate; g.fillRect(0, 0, W, H); g.fillStyle = fire; g.fillRect(0, H - H * 0.05, W, H * 0.05); }
      Brand.draw(g, W / 2, H / 2, W / pad, { shape, ink, fire });
    }));
    const look = { map, transparent: !plate, depthWrite: !!plate, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
    const mesh = new T.Mesh(new T.PlaneGeometry(width, width / ratio), glow ? new T.MeshBasicMaterial({ ...look, color: new T.Color(glow, glow, glow) }) : new T.MeshStandardMaterial({ ...look, roughness: 0.6 }));
    mesh.receiveShadow = true; mesh.tall = width / ratio;
    return mesh;
  },
  /** Woven table cloth. */
  cloth(rgb, repeat) {
    const T = this.T;
    return new T.MeshStandardMaterial({ map: this.texture(this.pixels(256, 256, (x, y) => { const w = 0.75 + 0.25 * Math.sin(x * 1.57) * Math.sin(y * 1.57), n = Noise.fbm(x / 40, y / 40, 6, 6, 3), v = w * (0.7 + n * 0.6); return rgb.map((c) => c * v); }), true, [repeat, repeat]), roughness: 0.95 });
  },
  /** Moving water: two sets of ripples slide over each other. Call water.flow(seconds). */
  water(color, scale, opacity = 0.82) {
    const T = this.T, t = this.texture(this.bumps(256, 256, (x, y) => Noise.fbm(x / 32, y / 32, 8, 8, 4) + Noise.fbm(y / 64 + 3, x / 64, 4, 4, 2), 5), false, [1, 1]);
    const m = new T.MeshPhysicalMaterial({ color, roughness: 0.07, metalness: 0, normalMap: t, normalScale: new T.Vector2(0.5, 0.5), transparent: opacity < 1, opacity, envMapIntensity: 1.3, clearcoat: 0.6, clearcoatRoughness: 0.1 });
    const u = { wTime: { value: 0 }, wScale: { value: scale } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSea;').replace('#include <project_vertex>', '#include <project_vertex>\nvSea = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSea; uniform float wTime, wScale;')
        .replace('#include <normal_fragment_maps>', `
          vec2 s1 = texture2D( normalMap, vSea * wScale + vec2( wTime * 0.021, wTime * 0.013 ) ).xy * 2.0 - 1.0;
          vec2 s2 = texture2D( normalMap, vSea.yx * wScale * 1.7 + vec2( -wTime * 0.024, wTime * 0.019 ) ).xy * 2.0 - 1.0;
          vec2 s3 = texture2D( normalMap, vSea * wScale * 0.23 + vec2( wTime * 0.006, -wTime * 0.008 ) ).xy * 2.0 - 1.0;
          vec2 tilt = ( s1 + s2 + s3 * 1.4 ) * normalScale;
          normal = normalize( ( viewMatrix * vec4( tilt.x, 1.0, tilt.y, 0.0 ) ).xyz );`);
    };
    m.customProgramCacheKey = () => 'water';
    m.flow = (s) => { u.wTime.value = s; };
    return m;
  },
  /**
   * Smoke, fire and spray. sheet.puff({ at, v, life, from, to, color, alpha, pull, drag }) makes one puff:
   * it grows from `from` to `to`, fades out, and falls with `pull`. Returns from step() whether any are left.
   */
  puffs(count, glow = false) {
    const T = this.T, geo = new T.PlaneGeometry(1, 1), fade = new T.InstancedBufferAttribute(new Float32Array(count), 1);
    geo.setAttribute('fade', fade);
    const N = 128, d = new Uint8Array(N * N * 4);
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i += 4) {
      const u = x / N * 2 - 1, w = y / N * 2 - 1, n = Noise.fbm(x / 18, y / 18, 32, 32, 4), k = Math.max(0, 1 - Math.hypot(u, w) - (n - 0.5) * 0.9), l = 175 + (n - 0.5) * 120 + w * 45;
      d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, l)); d[i + 3] = Math.min(255, k * (glow ? 420 : 520));
    }
    const map = new T.DataTexture(d, N, N, T.RGBAFormat); map.colorSpace = T.SRGBColorSpace; map.magFilter = T.LinearFilter; map.minFilter = T.LinearMipmapLinearFilter; map.generateMipmaps = true; map.needsUpdate = true;
    const mat = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: glow ? T.AdditiveBlending : T.NormalBlending });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float fade; varying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vFade;');
    };
    mat.customProgramCacheKey = () => 'puffs';
    const mesh = new T.InstancedMesh(geo, mat, count), list = [], o = new T.Object3D(), c = new T.Color(), q = new T.Quaternion(), z = new T.Vector3(0, 0, 1);
    mesh.frustumCulled = false; mesh.renderOrder = 8; mesh.count = 0;
    mesh.setColorAt(0, c);
    mesh.puff = (p) => { if (list.length >= count) list.shift(); list.push({ life: 1, from: 0.2, to: 1, color: [1, 1, 1], alpha: 1, pull: 0, drag: 0, ...p, at: [...p.at], v: [...(p.v || [0, 0, 0])], t: 0, spin: Math.random() * 6.3 }); };
    mesh.clear = () => { list.length = 0; };
    mesh.step = (dt, camera) => {
      for (let i = list.length - 1; i >= 0; i--) if ((list[i].t += dt) >= list[i].life) list.splice(i, 1);
      list.forEach((p, i) => {
        const f = p.t / p.life, k = Math.exp(-p.drag * dt);
        p.v[1] -= p.pull * dt;
        for (let a = 0; a < 3; a++) { p.v[a] *= k; p.at[a] += p.v[a] * dt; }
        o.position.set(...p.at); o.quaternion.copy(camera.quaternion).multiply(q.setFromAxisAngle(z, p.spin + p.t * 0.4)); o.scale.setScalar(p.from + (p.to - p.from) * Math.sqrt(f)); o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.setRGB(...p.color)); fade.setX(i, p.alpha * Math.min(1, f * 12) * (1 - f) ** 1.3);
      });
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = fade.needsUpdate = true;
      return list.length > 0;
    };
    return mesh;
  },
  /** Join all still parts of a group that share a material, so the phone draws them in one go. */
  merge(group, moving = []) {
    const T = this.T, sets = new Map(), old = [];
    group.updateMatrixWorld(true);
    const back = group.matrixWorld.clone().invert(), m = new T.Matrix4();
    const walk = (o) => { if (moving.includes(o)) return; if (o.geometry) { old.push(o); if (!sets.has(o.material)) sets.set(o.material, []); sets.get(o.material).push(o); } o.children.forEach(walk); };
    walk(group);
    for (const [mat, list] of sets) {
      const out = { position: [], normal: [], uv: [] };
      for (const o of list) {
        const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        g.applyMatrix4(m.multiplyMatrices(back, o.matrixWorld));
        for (const k in out) { const a = g.attributes[k].array; for (let i = 0; i < a.length; i++) out[k].push(a[i]); }
        g.dispose();
      }
      const g = new T.BufferGeometry();
      for (const k in out) g.setAttribute(k, new T.Float32BufferAttribute(out[k], k === 'uv' ? 2 : 3));
      const mesh = new T.Mesh(g, mat); mesh.castShadow = mesh.receiveShadow = true;
      sets.set(mat, mesh);
    }
    old.forEach((o) => { o.removeFromParent(); o.geometry.dispose(); });
    group.add(...sets.values());
  },
  /** Move the camera back along `dir` from `at` until every point is inside the picture. */
  fit(camera, at, dir, points, margin = 0.94) {
    const T = this.T, p = this.fitV ||= new T.Vector3();
    let lo = 0.5, hi = 60;
    camera.updateProjectionMatrix();
    for (let i = 0; i < 24; i++) {
      const d = (lo + hi) / 2;
      camera.position.copy(at).addScaledVector(dir, d); camera.lookAt(at); camera.updateMatrixWorld();
      const ok = points.every((k) => { p.set(...k).project(camera); return Math.abs(p.x) < margin && Math.abs(p.y) < margin && p.z < 1; });
      if (ok) hi = d; else lo = d;
    }
    camera.position.copy(at).addScaledVector(dir, hi); camera.lookAt(at);
    return hi;
  },
  /** Ground textures shared by the outdoor games. Each returns colour and height. */
  ground: {
    grass: (x, y) => {
      const n = Noise.fbm(x / 6, y / 6, 43, 43, 3), blade = Noise.one(x / 1.6 + n * 5, y / 5.3, 160, 48), k = 0.45 + blade * 0.55 + n * 0.25;
      return [62 * k + n * 26, 132 * k + n * 14, 44 * k, blade * 0.7 + n * 0.3];
    },
    rough: (x, y) => {
      const n = Noise.fbm(x / 9, y / 9, 28, 28, 4), blade = Noise.one(x / 2.2 + n * 9, y / 7, 116, 37), k = 0.3 + blade * 0.62;
      return [70 * k + n * 34, 108 * k + n * 16, 36 * k + n * 8, blade * 0.8 + n * 0.35];
    },
    sand: (x, y) => {
      const n = Noise.fbm(x / 14, y / 14, 18, 18, 5), rip = 0.5 + 0.5 * Math.sin((y / 256 * 14 + n * 1.5) * Math.PI * 2), g = Noise.one(x / 1.1, y / 1.1, 233, 233), k = 0.78 + rip * 0.12 + g * 0.16;
      return [226 * k, 190 * k, 132 * k, rip * 0.45 + g * 0.25];
    },
    dirt: (x, y) => {
      const n = Noise.fbm(x / 20, y / 20, 13, 13, 5), s = Math.pow(Noise.one(x / 7, y / 7, 37, 37), 3), k = 0.6 + n * 0.55 + s * 0.3;
      return [122 * k, 88 * k, 58 * k, n * 0.6 + s * 0.4];
    },
    rock: (x, y) => {
      const n = Noise.fbm(x / 26, y / 18, 10, 14, 6), c = Math.abs(n * 2 - 1), k = 0.55 + n * 0.5 + c * 0.25;
      return [126 * k, 120 * k, 112 * k, n * 0.7 + c * 0.3];
    },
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
