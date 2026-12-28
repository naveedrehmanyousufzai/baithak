'use strict';
/* The machine is worked out in metres. The lane runs along `far` from the player, `x` is across.
   After the ramp the ball lives in the space of the sloping board: x across, v up the board, w away from it. */
const Skee = {
  R: 0.037, HALF: 0.42, LANE: 1.35, RAMP: 0.42, RISE: 0.21, START: 2, BASE: 0.05, SLOPE: 38 * Math.PI / 180, SIDE: 0.58, TOP: 1.58, G: 9.8, STEP: 1 / 400,
  RING: { x: 0, v: 0.74, r: 0.46, h: 0.05, up: 0.3 }, TRAY: 0.335, // the big fence is a U, open at the top. Inside it, everything below TRAY falls into the 10
  CUPS: [
    { p: 20, x: 0, v: 0.475, r: 0.13, h: 0.055 }, { p: 30, x: 0, v: 0.722, r: 0.107, h: 0.055 }, { p: 40, x: 0, v: 0.93, r: 0.09, h: 0.055 }, { p: 50, x: 0, v: 1.11, r: 0.077, h: 0.055 },
    { p: 100, x: -0.41, v: 1.4, r: 0.073, h: 0.055 }, { p: 100, x: 0.41, v: 1.4, r: 0.073, h: 0.055 },
  ],
  SLOW: 2.7, FAST: 6.2, // the softest and the hardest roll

  SPEED: (power) => Skee.SLOW + (Skee.FAST - Skee.SLOW) * power,
  roll: (x, angle, speed) => ({ on: 'lane', x, far: 0, vx: Math.sin(angle) * speed, vf: Math.cos(angle) * speed, t: 0, side: angle < 0 ? -1 : 1 }),
  /** Height of the lane and the ramp. */
  height(far) { const s = Math.max(0, Math.min(1, (far - this.LANE) / this.RAMP)); return this.RISE * s * s; },
  /** Turn a place on the board into x, y, far. */
  world(b) {
    const c = Math.cos(this.SLOPE), s = Math.sin(this.SLOPE);
    return [b.x, this.BASE + b.v * s + b.w * c, this.START + b.v * c - b.w * s];
  },
  /**
   * One small step. Returns the points when the ball is down, 'back' if it was too soft for the ramp, or nothing.
   * onHit(kind, speed): 'side', 'ramp', 'board', 'ring'.
   */
  step(b, onHit) {
    const { R, G, STEP: dt, HALF, LANE, RAMP, RISE, SLOPE } = this, sin = Math.sin(SLOPE), cos = Math.cos(SLOPE);
    b.t += dt;
    if (b.on === 'lane') {
      if (b.far > LANE) {
        const s = (b.far - LANE) / RAMP, grade = 2 * RISE * s / RAMP; // vf is the speed along the slope
        b.vf -= G * 0.72 * grade / Math.hypot(1, grade) * dt;
        b.far += b.vf / Math.hypot(1, grade) * dt;
      } else { b.vf -= Math.sign(b.vf) * 0.12 * dt; b.far += b.vf * dt; }
      b.x += b.vx * dt;
      if (Math.abs(b.x) > HALF - R) { onHit?.('side', Math.abs(b.vx)); b.x = Math.sign(b.x) * (HALF - R); b.vx *= -0.6; }
      if (b.vf < 0 && b.far < 0.02) return 'back';
      if (b.far < LANE + RAMP) return undefined;
      const g = 2 * RISE / RAMP, up = b.vf * g / Math.hypot(1, g), on = b.vf / Math.hypot(1, g), far = b.far - this.START, y = RISE + R - this.BASE;
      onHit?.('ramp', b.vf);
      Object.assign(b, { on: 'board', v: far * cos + y * sin, w: y * cos - far * sin, vv: on * cos + up * sin, vw: up * cos - on * sin });
      return undefined;
    }
    b.vv -= G * sin * dt; b.vw -= G * cos * dt;
    b.x += b.vx * dt; b.v += b.vv * dt; b.w += b.vw * dt;
    if (Math.abs(b.x) > this.SIDE - R) { if (b.vx * b.x > 0) { onHit?.('side', Math.abs(b.vx)); b.vx *= -0.5; } b.x = Math.sign(b.x) * (this.SIDE - R); }
    if (b.v > this.TOP - R) { if (b.vv > 0) { onHit?.('side', b.vv); b.vv *= -0.35; } b.v = this.TOP - R; }
    /* Fences: the nearest point of each round wall pushes the ball away */
    let hole = 0;
    if (b.w < 0.11) for (const c of [this.RING, ...this.CUPS]) {
      if (c.up && b.v > c.v + c.up) continue;
      const dx = b.x - c.x, dv = c.up && b.v > c.v ? 0 : b.v - c.v, d = Math.hypot(dx, dv) || 1e-6;
      const out = d - c.r, over = b.w - Math.max(-1, Math.min(c.h, b.w)), gap = Math.hypot(out, over);
      if (c.p && d < c.r) hole = c.p;
      if (!c.p && d < c.r && b.v < this.TRAY) hole = 10;
      if (gap >= R || gap < 1e-9) continue;
      const nx = out / gap * dx / d, nv = out / gap * dv / d, nw = over / gap, into = b.vx * nx + b.vv * nv + b.vw * nw;
      b.x += nx * (R - gap); b.v += nv * (R - gap); b.w += nw * (R - gap);
      if (into < 0) { if (into < -0.25) onHit?.('ring', -into); b.vx -= 1.38 * into * nx; b.vv -= 1.38 * into * nv; b.vw -= 1.38 * into * nw; }
      if (Math.abs(b.vx) < 0.06 && Math.hypot(b.vv, b.vw) < 0.25) b.vx += (b.x < c.x || (b.x === c.x && b.side < 0) ? -1 : 1) * dt * 3; // never asleep against a ring
    }
    if (hole) { if (b.w < -R * 0.6) return hole; } else if (b.w < R) {
      if (b.vw < 0) { if (b.vw < -0.5) onHit?.('board', -b.vw); b.vw = b.vw < -0.35 ? b.vw * -0.32 : 0; b.vx *= 0.9997; }
      b.w = R;
    }
    if (hole && b.w < R) { b.vx *= 0.985; b.vv *= 0.985; }
    if (b.v < 0 && b.w <= R * 1.5) return 0; // rolled off the bottom
    return b.t > 9 ? 0 : undefined;
  },
};

/** The arcade in 3D, in metres: x across, y up, the board is towards minus z. */
function buildSkee(T) {
  const S = Stage3D, K = Skee, scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 0.75, 0.05, 30);
  scene.background = new T.Color('#0a0714');
  const add = (geo, mat, x = 0, y = 0, z = 0, to = scene) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); to.add(m); m.receiveShadow = true; return m; };
  const box = (w, hh, d) => new T.BoxGeometry(w, hh, d);
  const glow = (color, power) => new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) });
  const COLOR = { 10: '#8a93b8', 20: '#2fa8ff', 30: '#22c47a', 40: '#ffb21a', 50: '#ff5a2a', 100: '#ff2f8e' };
  const LEN = K.LANE + K.RAMP + 0.9, END = K.LANE + K.RAMP;

  /* Lane and ramp: narrow maple boards under lacquer, on one curved sheet */
  const strips = (x) => Math.floor(x / 256 * 14), grain = (x, y) => Noise.fbm(x * 0.2 + strips(x) * 17, y * 0.018 + strips(x) * 5, 999, 999, 4);
  const lanePic = S.pixels(256, 1024, (x, y) => {
    const n = grain(x, y), tone = Noise.one(strips(x) * 3.7, 2, 99, 99), seam = x / 256 * 14 % 1 < 0.05 ? 0.5 : 1;
    const v = (0.72 + tone * 0.22 + (n - 0.5) * 0.5 - Math.pow(Math.abs(Math.sin(n * 26)), 7) * 0.1) * seam;
    return [222 * v, 150 * v, 84 * v];
  });
  const laneMat = new T.MeshPhysicalMaterial({ map: S.texture(lanePic), normalMap: S.texture(S.bumps(256, 512, (x, y) => grain(x, y * 2) - (x / 256 * 14 % 1 < 0.05 ? 0.3 : 0), 1), false), normalScale: new T.Vector2(0.2, 0.2), roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.1 });
  const sheet = new T.PlaneGeometry(K.HALF * 2, LEN, 1, 70).rotateX(-Math.PI / 2), p = sheet.attributes.position;
  for (let i = 0; i < p.count; i++) { const far = LEN / 2 - 0.9 - p.getZ(i); p.setZ(i, -far); p.setY(i, K.height(far)); }
  sheet.computeVertexNormals();
  const machine = new T.Group();
  scene.add(machine);
  add(sheet, laneMat, 0, 0, 0, machine);

  /* The cabinet around the lane */
  const red = new T.MeshPhysicalMaterial({ color: '#a3122a', roughness: 0.35, clearcoat: 0.9, clearcoatRoughness: 0.15 });
  const navy = new T.MeshPhysicalMaterial({ color: '#151a4a', roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  const chrome = new T.MeshStandardMaterial({ color: '#d5d9e4', metalness: 1, roughness: 0.22 });
  const dark = new T.MeshStandardMaterial({ color: '#07060d', roughness: 0.95 });
  for (const s of [-1, 1]) {
    add(box(0.13, 0.42, LEN), red, s * (K.HALF + 0.065), -0.05, LEN / 2 - END, machine).castShadow = true;
    add(new T.CylinderGeometry(0.014, 0.014, LEN, 12).rotateX(Math.PI / 2), chrome, s * (K.HALF + 0.012), 0.165, LEN / 2 - END, machine);
    add(box(0.018, 0.012, LEN), glow(s < 0 ? '#2f7bff' : '#ff2a8a', 1.5), s * (K.HALF + 0.085), 0.164, LEN / 2 - END, machine);
  }
  add(box(K.HALF * 2, 0.5, 0.02), dark, 0, -0.05, -END - 0.012, machine);
  add(box(1.4, 0.02, 0.6), dark, 0, -0.1, -END - 0.2, machine);

  /** A flat outline with thickness: the outline lies in x and y, the thickness goes towards z. */
  const slab = (points, depth) => {
    const pos = [], n = points.length, flat = new T.ShapeGeometry(new T.Shape(points)), p2 = flat.attributes.position, tri = flat.index;
    for (const z of [depth, 0]) for (let i = 0; i < tri.count; i++) { const k = tri.getX(z ? i : tri.count - 1 - i); pos.push(p2.getX(k), p2.getY(k), z); }
    points.forEach((a, i) => { const b = points[(i + 1) % n]; pos.push(a.x, a.y, 0, b.x, b.y, 0, b.x, b.y, depth, a.x, a.y, 0, b.x, b.y, depth, a.x, a.y, depth); });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2)); g.computeVertexNormals();
    return g;
  };

  /* The sloping board. Inside this group: x across, y away from the board, minus z up the board. */
  const slope = new T.Group();
  slope.position.set(0, K.BASE, -K.START); slope.rotation.x = K.SLOPE;
  machine.add(slope);
  const art = S.canvas(1024, Math.round(1024 * K.TOP / (K.SIDE * 2)), (g, W, H) => {
    const k = W / (K.SIDE * 2), X = (x) => W / 2 + x * k, Y = (v) => H - v * k;
    const sky = g.createRadialGradient(X(0), Y(0.7), 20, X(0), Y(0.7), H * 0.75);
    sky.addColorStop(0, '#3a2fb0'); sky.addColorStop(0.55, '#1c1a72'); sky.addColorStop(1, '#0d0f3d');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.save(); g.translate(X(0), Y(0.7));
    for (let i = 0; i < 24; i++) { g.rotate(Math.PI / 12); g.fillStyle = 'rgba(255,255,255,.035)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-90, -H); g.lineTo(90, -H); g.fill(); }
    g.restore();
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,${200 + i % 50},140,${0.2 + i % 5 * 0.1})`; g.beginPath(); g.arc(Noise.one(i * 3.1, 2, 999, 999) * W, Noise.one(i * 1.7, 8, 999, 999) * H, 1.5 + i % 4, 0, 7); g.fill(); }
    // inside the U
    g.beginPath(); g.moveTo(X(-K.RING.r), Y(K.RING.v + K.RING.up)); g.lineTo(X(-K.RING.r), Y(K.RING.v)); g.arc(X(0), Y(K.RING.v), K.RING.r * k, Math.PI, 0, true); g.lineTo(X(K.RING.r), Y(K.RING.v + K.RING.up));
    const inn = g.createLinearGradient(0, Y(1.1), 0, Y(0.28)); inn.addColorStop(0, 'rgba(120,70,255,0)'); inn.addColorStop(1, 'rgba(255,70,150,.55)');
    g.fillStyle = inn; g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const say = (text, x, v, size, color) => { g.font = `900 ${size * k}px ui-rounded, system-ui, sans-serif`; g.lineWidth = size * k * 0.2; g.strokeStyle = '#0b0a2c'; g.strokeText(text, X(x), Y(v)); g.fillStyle = color; g.fillText(text, X(x), Y(v)); };
    for (const c of K.CUPS) {
      g.strokeStyle = COLOR[c.p]; g.lineWidth = 0.02 * k; g.globalAlpha = 0.75; g.beginPath(); g.arc(X(c.x), Y(c.v), (c.r + 0.026) * k, 0, 7); g.stroke(); g.globalAlpha = 1;
      if (c.p === 100) say('100', c.x, c.v - 0.155, 0.1, '#fff'); else for (const s of [-1, 1]) say(String(c.p), s * (c.r + 0.115), c.v, 0.105, '#fff');
    }
    say('10', 0, 0.175, 0.105, '#fff');
  });
  const face = new T.Shape([[-K.SIDE, 0], [K.SIDE, 0], [K.SIDE, K.TOP], [-K.SIDE, K.TOP]].map(([x, v]) => new T.Vector2(x, v)));
  const holes = K.CUPS.map((c) => { const q = new T.Shape(); q.absarc(c.x, c.v, c.r - 0.004, 0, Math.PI * 2, true); return q; });
  const low = Math.asin((K.TRAY - K.RING.v) / K.RING.r), tray = new T.Shape();
  tray.absarc(0, K.RING.v, K.RING.r - 0.006, -Math.PI - low, low, false); tray.closePath();
  // where the 20 cup reaches into the tray it keeps its own hole, so the tray stops at the cup
  face.holes = holes;
  const flat = new T.ShapeGeometry(face, 48).rotateX(-Math.PI / 2), fp = flat.attributes.position, uv = flat.attributes.uv;
  for (let i = 0; i < fp.count; i++) uv.setXY(i, fp.getX(i) / (K.SIDE * 2) + 0.5, -fp.getZ(i) / K.TOP);
  const faceMat = new T.MeshPhysicalMaterial({ map: S.texture(art), roughness: 0.6, clearcoat: 0.25, clearcoatRoughness: 0.4, envMapIntensity: 0.55, emissiveMap: S.texture(art), emissive: new T.Color(0.2, 0.2, 0.2) });
  add(flat, faceMat, 0, 0, 0, slope);
  const pit = new T.MeshBasicMaterial({ color: '#020206' });
  add(new T.ShapeGeometry(new T.Shape(tray.getPoints(40)), 40).rotateX(-Math.PI / 2), pit, 0, 0.002, 0, slope);
  const shaft = new T.MeshStandardMaterial({ color: '#14121f', roughness: 0.8, side: T.BackSide });

  /* Collars around the holes: soft white plastic with a lit rim */
  const white = new T.MeshPhysicalMaterial({ color: '#f3efe6', roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.12, side: T.DoubleSide }), rims = {};
  for (const c of K.CUPS) {
    const e = 0.007, hh = c.h, wall = [[c.r - e, -0.02], [c.r - e, hh - e], [c.r, hh], [c.r + e, hh - e], [c.r + e, 0]].map(([a, b]) => new T.Vector2(a, b));
    add(new T.LatheGeometry(wall, 56), white, c.x, 0, -c.v, slope).castShadow = true;
    add(new T.CylinderGeometry(c.r - 0.004, c.r - 0.004, 0.2, 40, 1, true), shaft, c.x, -0.1, -c.v, slope);
    add(new T.CircleGeometry(c.r, 32).rotateX(-Math.PI / 2), pit, c.x, -0.19, -c.v, slope);
    const lit = glow(COLOR[c.p], 1.5);
    (rims[c.p] ||= []).push(lit);
    add(new T.TorusGeometry(c.r, 0.0085, 10, 56).rotateX(Math.PI / 2), lit, c.x, hh, -c.v, slope);
  }
  { // the big U
    const R = K.RING, e = 0.009, top = R.v + R.up;
    const path = (r) => [[-r, top], ...Array.from({ length: 41 }, (_, i) => { const a = Math.PI + i / 40 * Math.PI; return [Math.cos(a) * r, R.v + Math.sin(a) * r]; }), [r, top]];
    add(slab([...path(R.r + e), ...path(R.r - e).reverse()].map(([a, b]) => new T.Vector2(a, b)), R.h).rotateX(-Math.PI / 2), white, 0, 0, 0, slope).castShadow = true;
    const line = new T.CatmullRomCurve3(path(R.r).map(([a, b]) => new T.Vector3(a, R.h, -b)));
    rims[10] = [glow(COLOR[10], 1.3)];
    add(new T.TubeGeometry(line, 90, 0.0085, 8), rims[10][0], 0, 0, 0, slope);
  }

  /* Side walls, net and the head with the sponsor, the score and the bulbs */
  const DEEP = K.TOP * Math.cos(K.SLOPE), HIGH = K.BASE + K.TOP * Math.sin(K.SLOPE), back = -K.START - DEEP;
  for (const s of [-1, 1]) {
    const side = [[0, -0.3], [DEEP + 0.1, -0.3], [DEEP + 0.1, HIGH + 0.66], [DEEP - 0.35, HIGH + 0.66], [0.1, 0.5], [0, 0.3]].map(([a, b]) => new T.Vector2(a, b));
    const wall = add(slab(side, 0.05).rotateY(Math.PI / 2), navy, s > 0 ? K.SIDE : -K.SIDE - 0.05, 0, -K.START, machine);
    wall.castShadow = true;
    const at = (a, b) => new T.Vector3(s * (K.SIDE + 0.025), b, -K.START - a), edge = new T.CatmullRomCurve3([at(0, 0.3), at(0.05, 0.4), at(0.1, 0.5), at(DEEP / 2 - 0.12, (HIGH + 1.25) / 2), at(DEEP - 0.35, HIGH + 0.66)]);
    add(new T.TubeGeometry(edge, 40, 0.011, 8), glow(s < 0 ? '#2f7bff' : '#ff2a8a', 1.6), 0, 0, 0, machine);
  }
  add(box(K.SIDE * 2, 0.9, 0.04), navy, 0, HIGH + 0.4, back - 0.02, machine);
  const headZ = back + 0.36, headY = HIGH + 0.4;
  add(box(K.SIDE * 2 + 0.1, 0.44, 0.1), red, 0, headY, headZ - 0.06, machine);
  const ad = S.brand(0.62, { plate: '#121318', glow: 1.1 }); ad.position.set(-0.23, headY, headZ); machine.add(ad);
  const led = S.canvas(256, 128, () => {}), ledTex = S.texture(led);
  add(new T.PlaneGeometry(0.38, 0.19), new T.MeshBasicMaterial({ map: ledTex, color: new T.Color(1.35, 1.35, 1.35) }), 0.33, headY, headZ, machine);
  const show = (text) => { const g = led.getContext('2d'); g.fillStyle = '#150505'; g.fillRect(0, 0, 256, 128); g.font = '900 100px ui-monospace, Menlo, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,60,20,.14)'; g.fillText('888', 128, 68); g.fillStyle = '#ff5a1f'; g.fillText(String(text), 128, 68); ledTex.needsUpdate = true; };
  const spots = [];
  for (let i = 0; i <= 17; i++) for (const y of [-0.2, 0.2]) spots.push([(i / 17 - 0.5) * (K.SIDE * 2 + 0.04), headY + y]);
  const bulbs = new T.InstancedMesh(new T.SphereGeometry(0.0125, 12, 8), new T.MeshBasicMaterial(), spots.length), m4 = new T.Matrix4(), tint = new T.Color();
  spots.forEach(([x, y], i) => { bulbs.setMatrixAt(i, m4.makeTranslation(x, y, headZ)); bulbs.setColorAt(i, tint.set('#fff')); });
  bulbs.frustumCulled = false; machine.add(bulbs);
  const twinkle = (n) => { spots.forEach((_, i) => { const on = (Math.floor(i / 2) + n) % 3 === 0; bulbs.setColorAt(i, on ? tint.setRGB(2.6, 1.9, 0.9) : tint.setRGB(0.35, 0.2, 0.08)); }); bulbs.instanceColor.needsUpdate = true; };
  twinkle(0);

  /* The rest of the arcade: more machines, a carpet and neon */
  for (const s of [-1, 1]) { const g = new T.Group(); g.add(...machine.children.filter((c) => c !== slope && c !== bulbs).map((c) => c.clone()), slope.clone()); g.position.set(s * 1.62, 0, -0.1); g.traverse((o) => { o.castShadow = false; }); scene.add(g); }
  const carpet = S.pixels(256, 256, (x, y) => { const n = Noise.fbm(x / 16, y / 16, 16, 16, 4), a = Math.sin(x / 256 * 25) * Math.sin(y / 256 * 25) > 0.55 ? 1 : 0; return a ? [120 * n + 30, 24, 90] : [20 + 30 * n, 16 + 20 * n, 54 + 40 * n]; });
  add(new T.PlaneGeometry(12, 10).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: S.texture(carpet, true, [9, 8]), roughness: 0.95 }), 0, -0.32, -1);
  add(new T.PlaneGeometry(12, 6), new T.MeshStandardMaterial({ color: '#17112f', roughness: 0.85 }), 0, 2, back - 0.5);
  add(box(12, 0.03, 0.03), glow('#7a3dff', 1.7), 0, 2.35, back - 0.45); add(box(12, 0.03, 0.03), glow('#12d6c8', 1.3), 0, 2.62, back - 0.45);

  /* The ball: turned wood in the player's colour under lacquer */
  const balls = {};
  const ballMat = (hex) => {
    if (balls[hex]) return balls[hex];
    const c = new T.Color(hex), rgb = [c.r, c.g, c.b].map((v) => Math.pow(v, 1 / 2.2) * 255);
    return (balls[hex] = new T.MeshPhysicalMaterial({ map: S.texture(S.pixels(256, 128, (x, y) => { const n = Noise.fbm(x / 26, y / 5, 10, 26, 4), v = 0.55 + n * 0.8, band = Math.abs(y - 64) < 5; return band ? [245, 238, 220] : rgb.map((k) => Math.min(255, k * v + 18)); })), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.2 }));
  };
  const ball = add(new T.SphereGeometry(K.R, 40, 28), ballMat('#d32f3f'));
  ball.castShadow = true;

  const spot = (color, power, from, to, angle, res) => { const l = new T.SpotLight(color, power, 0, angle, 0.9, 1.6); l.position.set(...from); l.target.position.set(...to); l.castShadow = true; l.shadow.mapSize.set(res, res); l.shadow.radius = 4; l.shadow.bias = -0.0004; l.shadow.normalBias = 0.008; l.shadow.camera.near = 0.4; l.shadow.camera.far = 7; scene.add(l, l.target); };
  spot('#fff0dc', 11, [-0.55, 2.5, -1.3], [0, 0.4, -2.6], 0.5, 1024);
  spot('#ffe6cc', 11, [0.6, 2.4, 1.2], [0, 0, -0.6], 0.55, 1024);
  scene.environmentIntensity = 0.5;
  return { kind: 'alley', scene, camera, ball, ballMat, rims, COLOR, show, twinkle };
}

App.register({
  id: 'skeeball', name: 'Skeeball', counts: [2, 4], computer: true,
  icon: '<svg viewBox="0 0 100 76"><path d="M18 4h64v44H18z" fill="#2360cf" stroke="#22265c" stroke-width="4" stroke-linejoin="round"/><path d="M30 14v14a20 17 0 0 0 40 0V14" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="32" r="8" fill="#22265c" stroke="#ffb81c" stroke-width="4"/><circle cx="50" cy="15" r="5.5" fill="#22265c" stroke="#d32f3f" stroke-width="3.5"/><path d="M24 50h52l10 22H14z" fill="#f6dca6" stroke="#22265c" stroke-width="4" stroke-linejoin="round"/><circle cx="50" cy="62" r="7" fill="#d32f3f" stroke="#22265c" stroke-width="3"/></svg>',
  rules: [
    'Flick the ball up the lane. It jumps off the ramp and drops into a ring.',
    'A harder flick goes further. The rings are 10, 20, 30, 40 and 50 points.',
    'For 100, slide the ball right to the edge and flick hard. Miss, and you may get nothing.',
    'Everyone rolls three balls at a time. The most points wins.',
  ],
  options: [{ key: 'balls', label: 'Balls for each player', def: 9, choices: [[3, '3'], [6, '6'], [9, '9']] }],
  start(ctx) {
    ctx.turn(ctx.round % ctx.count);
    Stage3D.prepare(ctx, 'skee', buildSkee, (T, view) => playSkee(ctx, T, view));
  },
});

function playSkee(ctx, T, view) {
  const K = Skee, N = ctx.opts.balls, LIMIT = K.HALF - K.R - 0.003, pts = Array(ctx.count).fill(0);
  let slot = 0, k = 0; // whose go it is, and which ball. Everybody rolls three, then the next player
  let ball = null, x = 0, mode = 'aim', drag = null, bank = 0, clock = 0, beat = 0, lit = null, rumble = null, lastHit = 0, sunk = null;
  const who = () => (ctx.round + slot) % ctx.count;
  Sfx.room('alley', ['drop', 'roll', 'kerb', 'clack', 'cup', 'bounce', 'gutter', 'cheer', 'whoosh']);
  ctx.onCleanup(() => rumble?.stop());
  const el = Stage3D.open(ctx, view, 'Skeeball machine', 'lane'), note = h('p.on-color');
  ctx.stage.append(el, note);
  const floor = new T.Plane(new T.Vector3(0, 1, 0), 0), axis = new T.Vector3(), q = new T.Quaternion(), was = new T.Vector3(), look = new T.Vector3(), eye = new T.Vector3();
  let near = 0;
  view.resize = (aspect) => { view.camera.fov = aspect > 0.85 ? 36 : 41; };

  view.frame = (dt) => {
    clock += dt;
    if (mode === 'roll') {
      bank += dt;
      while (bank >= K.STEP && mode === 'roll') {
        bank -= K.STEP;
        const r = K.step(ball, (kind, speed) => {
          if (kind === 'ramp') { rumble?.stop(); rumble = null; Sfx.play('whoosh', 0.2); return; }
          if (clock - lastHit < 0.05 || speed < 0.15) return;
          lastHit = clock;
          Sfx.play(kind === 'ring' ? 'clack' : kind === 'board' ? 'bounce' : 'kerb', Math.min(0.8, 0.12 + speed / 4), { pan: ball.x, vary: 0.12, rate: kind === 'board' ? 1.5 : 1 });
        });
        if (r !== undefined) land(r);
      }
    }
    /* The ball: held, rolling, flying or going down a hole */
    was.copy(view.ball.position);
    if (mode === 'aim' || !ball) view.ball.position.set(x, K.R, 0);
    else if (ball.on === 'lane') {
      const g = Math.atan(2 * K.RISE * Math.max(0, ball.far - K.LANE) / K.RAMP ** 2); // the ball rests on the slope, not on the point under it
      view.ball.position.set(ball.x, K.height(ball.far) + K.R * Math.cos(g), -ball.far + K.R * Math.sin(g));
    } else {
      if (sunk) { sunk.t += dt; sunk.fall += 7 * dt; if (sunk.hole) { ball.w -= sunk.fall * dt; ball.x += (sunk.hole.x - ball.x) * dt * 6; ball.v += (sunk.hole.v - ball.v) * dt * 6; } else { ball.v -= sunk.fall * dt * 0.6; ball.w -= sunk.fall * dt; } }
      const [a, b, c] = K.world(ball); view.ball.position.set(a, b, -c);
    }
    view.ball.visible = !sunk || sunk.t < 0.3;
    was.sub(view.ball.position); // turn with the distance covered
    const moved = was.length();
    if (Math.hypot(was.x, was.z) > 1e-5 && moved < 0.5) { axis.set(-was.z, 0, was.x).normalize(); view.ball.quaternion.premultiply(q.setFromAxisAngle(axis, moved / K.R)).normalize(); }
    if (rumble && ball) rumble.set(Math.min(0.55, Math.abs(ball.vf) / 9), 0.9 + Math.abs(ball.vf) / 9);

    /* Lights: the bulbs run, and the ring that was hit blinks */
    const quick = lit ? 14 : 3;
    if (Math.floor((beat += dt * quick)) !== Math.floor(beat - dt * quick)) view.twinkle(Math.floor(beat));
    for (const [p, mats] of Object.entries(view.rims)) { const on = lit && +p === lit.p; const power = on ? (Math.sin(lit.t * 26) > 0 ? 4 : 0.6) : 1.4; mats.forEach((m) => m.color.set(view.COLOR[p]).multiplyScalar(power)); }
    if (lit && (lit.t += dt) > 1.1) lit = null;

    /* The camera leans in towards the board while the ball is on its way */
    near += ((mode === 'aim' ? 0 : 1) - near) * (1 - Math.exp(-dt * (mode === 'aim' ? 5 : 3.2)));
    view.camera.position.copy(eye.set(0, 1.5 + near * 0.06, 1.95 - near * 1.5));
    view.camera.lookAt(look.set(0, 0.3 + near * 0.4, -1.3 - near * 1.3));
    return true;
  };

  /* Slide sideways, then flick up */
  el.addEventListener('pointerdown', (e) => {
    if (mode !== 'aim' || drag) return;
    el.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, from: view.touch(e, floor)?.x ?? 0, x0: x, path: [[e.clientX, e.clientY, e.timeStamp]] };
  });
  el.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    drag.path.push([e.clientX, e.clientY, e.timeStamp]);
    if (Math.abs(e.clientY - drag.path[0][1]) < 24 && !drag.up) { const p = view.touch(e, floor); if (p) x = Math.max(-LIMIT, Math.min(LIMIT, drag.x0 + p.x - drag.from)); } else drag.up = true;
  });
  el.addEventListener('pointercancel', () => { drag = null; });
  el.addEventListener('pointerup', (e) => {
    if (drag?.id !== e.pointerId) return;
    const path = [...drag.path, [e.clientX, e.clientY, e.timeStamp]], [ex, ey, et] = path[path.length - 1];
    drag = null;
    const from = path.find((p) => et - p[2] < 160) || path[0], dx = ex - from[0], dy = from[1] - ey, speed = dy / Math.max(8, et - from[2]);
    if (dy < 18 || speed < 0.1 || Math.abs(dx) > dy * 2) return;
    roll(Math.atan2(dx, dy) * 0.14, K.SPEED(Math.min(1, speed / 2.4)));
  });
  function robot(skill) {
    Bots.search(ctx, Bots.skeeRolls(LIMIT, skill), (t) => Bots.skeeScore(t, skill), (best) => {
      const [turn, push] = Bots.MISS.skeeball[skill];
      ctx.glide(550, (f) => { x = best.x * f; }, () => roll(best.angle + Bots.miss(turn), Math.max(K.SLOW, Math.min(K.FAST, best.speed + Bots.miss(push)))));
    });
  }
  function roll(angle, speed) {
    ball = K.roll(x, angle, speed);
    mode = 'roll'; bank = 0; sunk = null;
    ctx.status('');
    Sfx.play('drop', 0.4, { rate: 1.3 });
    rumble?.stop(); rumble = Sfx.loop('roll');
    view.wake();
  }

  function land(r) {
    rumble?.stop(); rumble = null;
    if (r === 'back') { mode = 'wait'; ctx.status('Too soft. Flick it harder'); return ctx.later(() => { ball = null; ready(true); }, 700); }
    mode = 'wait';
    sunk = { t: 0, fall: Math.max(0, -ball.vw * 0.5), hole: r ? K.CUPS.find((c) => Math.hypot(ball.x - c.x, ball.v - c.v) < c.r) || { x: ball.x, v: ball.v } : null };
    if (r) { lit = { p: r, t: 0 }; Sfx.play('cup', 0.8, { pan: ball.x }); } else Sfx.play('gutter', 0.4);
    if (r >= 40) ctx.later(() => Sfx.play(r === 100 ? 'cheer' : 'clap', r === 100 ? 0.8 : 0.45, { vary: 0 }), 200);
    if (r >= 20) Sound.good();
    pts[who()] += r;
    ctx.scores(pts); view.show(pts[who()]);
    ctx.status(r === 100 ? 'WOW! 100 points!' : r ? `${r} points` : 'No points');
    ctx.later(next, r >= 50 ? 1500 : 1000);
  }
  function next() {
    ball = null; sunk = null; x = 0;
    if (++k % 3 === 0) {
      k -= 3;
      if (++slot === ctx.count) { slot = 0; k += 3; }
    }
    if (k < N) return ready();
    slot = ctx.count - 1; mode = 'over';
    const top = Math.max(...pts), w = ctx.players.filter((p) => pts[p.i] === top).map((p) => p.i);
    ctx.status('Game over');
    ctx.finish({ winners: w.length === ctx.count ? [] : w, note: `Top score: ${top}.`, delay: 300 });
  }
  function ready(again) {
    mode = 'aim'; ball = null; sunk = null;
    view.ball.material = view.ballMat(ctx.players[who()].hex);
    ctx.turn(who()); ctx.scores(pts); view.show(pts[who()]);
    if (!again) ctx.ask(who(), `${ctx.players[who()].name}, flick the ball`);
    note.textContent = `Ball ${k + 1} of ${N}. Slide it sideways, then flick it up.`;
    view.wake();
    ctx.bot(who(), robot, 700);
  }
  ready();
  // Used by the automatic tests only.
  ctx.match.debug = { get mode() { return mode; }, get pts() { return pts; }, get x() { return x; }, roll };
}
