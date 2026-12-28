'use strict';
const GolfCourse = {
  W: 360, H: 440, R: 7, CUP: 12, MAX: 760, STEP: 1 / 480,
  // walls [x, y, w, h], posts [x, y, r], sand and water [x, y, w, h], gate {x, y, w, h, move, time}
  holes: [
    { ball: [180, 385], cup: [180, 70], walls: [[100, 215, 60, 16], [200, 215, 60, 16]] },
    { ball: [70, 385], cup: [290, 70], walls: [[0, 250, 230, 16], [140, 140, 220, 16]] },
    { ball: [180, 385], cup: [180, 60], posts: [[180, 230, 26], [105, 165, 20], [255, 165, 20], [180, 120, 14]] },
    { ball: [60, 385], cup: [300, 385], walls: [[172, 130, 16, 310]], sand: [[120, 40, 120, 60]] },
    { ball: [180, 390], cup: [180, 55], water: [[0, 190, 125, 70], [235, 190, 125, 70]], posts: [[180, 130, 16]] },
    { ball: [180, 390], cup: [180, 60], walls: [[0, 200, 110, 16], [250, 200, 110, 16]], gate: { x: 145, y: 200, w: 70, h: 16, move: 70, time: 2.6 } },
    { ball: [55, 390], cup: [305, 390], walls: [[110, 120, 16, 320], [234, 0, 16, 300]], sand: [[134, 200, 92, 50]] },
    { ball: [180, 390], cup: [180, 130], walls: [[130, 165, 100, 14], [116, 85, 14, 94], [230, 85, 14, 94]], sand: [[20, 20, 80, 60], [260, 20, 80, 60]] },
    { ball: [50, 390], cup: [310, 60], water: [[150, 150, 60, 140]], posts: [[95, 210, 18], [265, 230, 18], [180, 75, 18]], gate: { x: 235, y: 110, w: 60, h: 14, move: 45, time: 2.2 } },
  ],
  gateAt(gate, t) { return [gate.x + Math.sin(t / gate.time * 6.2832) * gate.move, gate.y, gate.w, gate.h]; },
  in: (r, x, y) => x > r[0] && x < r[0] + r[2] && y > r[1] && y < r[1] + r[3],
  /** One small step. Returns 'cup', 'water', 'stop' or nothing. */
  step(hole, b, t, bump) {
    const { R, W, H, STEP } = this;
    const v = Math.hypot(b.vx, b.vy);
    const drag = (hole.sand || []).some((r) => this.in(r, b.x, b.y)) ? 1100 : 270;
    const k = Math.max(0, v - drag * STEP) / (v || 1);
    b.vx *= k; b.vy *= k;
    b.x += b.vx * STEP; b.y += b.vy * STEP;
    if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx) * 0.8; bump?.(); }
    if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx) * 0.8; bump?.(); }
    if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy) * 0.8; bump?.(); }
    if (b.y > H - R) { b.y = H - R; b.vy = -Math.abs(b.vy) * 0.8; bump?.(); }
    const off = (nx, ny, push) => {
      b.x += nx * push; b.y += ny * push;
      const d = b.vx * nx + b.vy * ny;
      if (d < 0) { b.vx -= 1.8 * d * nx; b.vy -= 1.8 * d * ny; bump?.(); }
    };
    const rects = hole.gate ? [...(hole.walls || []), this.gateAt(hole.gate, t)] : hole.walls || [];
    for (const [x, y, w, hh] of rects) {
      const cx = Math.max(x, Math.min(x + w, b.x)), cy = Math.max(y, Math.min(y + hh, b.y));
      const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
      if (d >= R) continue;
      if (d) off(dx / d, dy / d, R - d);
      else { // the middle of the ball is inside, as when the gate moves over it
        const up = b.y - y, down = y + hh - b.y;
        off(0, up < down ? -1 : 1, Math.min(up, down) + R);
      }
    }
    for (const [x, y, r] of hole.posts || []) {
      const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 0.01;
      if (d < r + R) off(dx / d, dy / d, r + R - d);
    }
    b.x = Math.max(R, Math.min(W - R, b.x)); b.y = Math.max(R, Math.min(H - R, b.y)); // never squeezed out by the gate
    const speed = Math.hypot(b.vx, b.vy);
    if (Math.hypot(b.x - hole.cup[0], b.y - hole.cup[1]) < this.CUP && speed < 430) return 'cup';
    if ((hole.water || []).some((r) => this.in(r, b.x, b.y))) return 'water';
    return speed < 3 ? 'stop' : undefined;
  },
};

/** The course in 3D. One unit is 100 course units, with the middle of the course at 0, 0. */
function buildGolf(T) {
  const S = Stage3D, G = GolfCourse, scene = new T.Scene(), U = 0.01;
  const X = (x) => (x - G.W / 2) * U, Z = (y) => (y - G.H / 2) * U;
  const camera = new T.PerspectiveCamera(34, 0.85, 0.1, 200);
  const add = (geo, mat, x = 0, y = 0, z = 0, to = scene) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  scene.background = new T.Color('#9fc4de');
  let hole = G.holes[0];

  /* How deep inside a rounded patch a point is, in course units. The edge is uneven, as in nature. */
  const inside = ([x, y, w, hh], px, py) => {
    const r = 16, dx = Math.abs(px - x - w / 2) - w / 2 + r, dy = Math.abs(py - y - hh / 2) - hh / 2 + r;
    return r - Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - Math.min(Math.max(dx, dy), 0) + (Noise.one(px / 13, py / 13, 999, 999) - 0.5) * 7;
  };
  const deepest = (list, x, y) => (list || []).reduce((m, r) => Math.max(m, inside(r, x, y)), -99);
  const step = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  const height = (wx, wz) => {
    const x = wx / U + G.W / 2, y = wz / U + G.H / 2;
    const out = Math.max(Math.abs(wx) - 1.95, Math.abs(wz) - 2.35, 0);
    let v = out ? (Noise.fbm(wx / 2.4 + 20, wz / 2.4 + 20, 64, 64, 4) - 0.36) * 1.1 * step(0, 1.6, out) + step(0.4, 4, out) * 0.35 : 0;
    v -= 0.045 * step(-2, 13, deepest(hole.sand, x, y));
    v -= 0.3 * step(-3, 16, deepest(hole.water, x, y));
    return v;
  };

  /* Splat-mapped ground: short turf, rough grass, sand and earth */
  const area = [-6, -8, 12, 13];
  const weight = (u, v) => {
    const wx = area[0] + u * area[2], wz = area[1] + v * area[3], x = wx / U + G.W / 2, y = wz / U + G.H / 2;
    const out = Math.max(Math.abs(wx) - 1.88, Math.abs(wz) - 2.28), n = Noise.fbm(wx * 1.3 + 9, wz * 1.3 + 9, 64, 64, 4);
    const sand = step(-1, 3, deepest(hole.sand, x, y)), pond = deepest(hole.water, x, y), earth = step(-9, 0, pond);
    if (out > 0) { const d = Math.min(1, step(0.55, 0.72, n) + step(0.3, 0.05, out) * 0.5); return [0, 1 - d, 0, d]; }
    return [(1 - sand) * (1 - earth), 0, sand * (1 - earth), earth];
  };
  const turf = (x, y) => { const c = S.ground.grass(x, y); return [c[0] * 0.86, c[1] * 0.8, c[2] * 0.8, c[3]]; };
  const mat = S.splat({
    area, weight, res: 512, bump: 0.02,
    layers: [{ pixel: turf, size: 0.62, rough: 0.8 }, { pixel: S.ground.rough, size: 1.3, rough: 0.92 }, { pixel: S.ground.sand, size: 0.9, rough: 0.95 }, { pixel: S.ground.dirt, size: 1.2, rough: 0.9 }],
  });
  const land = S.terrain(mat, area, 150, 170);
  scene.add(land);

  /* Border of timber, and brass corners */
  const timber = S.wood([150, 98, 56], { gloss: 0.55 }), painted = S.wood([196, 84, 52], { gloss: 0.4, coat: 0.7 });
  for (const s of [-1, 1]) { add(new T.BoxGeometry(3.92, 0.17, 0.16), timber, 0, 0.055, s * 2.28); add(new T.BoxGeometry(4.4, 0.17, 0.16), timber, s * 1.88, 0.055, 0).rotation.y = Math.PI / 2; }
  const brass = new T.MeshStandardMaterial({ color: '#ffc764', metalness: 1, roughness: 0.34, envMapIntensity: 1.7 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) add(new T.CylinderGeometry(0.105, 0.115, 0.23, 24), brass, x * 1.88, 0.06, z * 2.28);

  /* The sponsor's board behind the green */
  { const ad = S.brand(1.9, { plate: '#121318' }); ad.position.set(-0.55, 0.3, -2.62); ad.rotation.x = -0.6; ad.castShadow = true; scene.add(ad);
    for (const s of [-0.75, 0.75]) add(new T.BoxGeometry(0.06, 0.5, 0.05), timber, s - 0.55, 0.12, -2.68); }

  /* Long grass, stones and bushes outside */
  const free = () => { let x, z; do { x = area[0] + 1 + Math.random() * 10; z = area[1] + 2 + Math.random() * 10.6; } while (Math.abs(x) < 2.02 && Math.abs(z) < 2.42); return [x, z]; };
  scene.add(S.blades(4200, () => { const [x, z] = free(); return [x, height(x, z) - 0.01, z, 0.08 + Math.random() * 0.13]; }, 0.011));
  const rockMat = new T.MeshStandardMaterial({ map: S.texture(S.pixels(128, 128, S.ground.rock)), roughness: 0.9 });
  const lump = (r, seed, rough, flat = 0.7) => { const g = new T.SphereGeometry(r, 22, 16), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (Noise.fbm(p.getX(i) / r * 1.6 + 20 + seed, (p.getY(i) + p.getZ(i) * 1.7) / r * 1.6 + 20, 64, 64, 3) - 0.5) * rough; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * flat, p.getZ(i) * k); } g.computeVertexNormals(); return g; };
  for (const [x, z, r] of [[-2.35, -2.9, 0.27], [-2.75, -2.55, 0.17], [2.5, 0.3, 0.2], [2.4, 2.1, 0.13], [-2.4, 1.2, 0.16]]) add(lump(r, x * 7, 0.7), rockMat, x, height(x, z) + r * 0.3, z);
  const leafMat = new T.MeshStandardMaterial({ map: S.texture(S.pixels(256, 256, (x, y) => { const c = S.ground.rough(x, y); return [c[0] * 0.75, c[1] * 0.95, c[2] * 0.8]; }), true, [3, 2]), normalMap: S.texture(S.bumps(256, 256, (x, y) => Noise.fbm(x / 8, y / 8, 32, 32, 3), 7), false, [3, 2]), roughness: 0.85 });
  for (const [x, z, r] of [[2.7, -2.7, 0.55], [2.2, -3.1, 0.4], [-2.9, -0.6, 0.38], [0.2, -3.5, 0.5], [-1.3, -3.7, 0.6], [2.9, 1.3, 0.36]]) add(lump(r, x * 5 + z, 0.9, 0.85), leafMat, x, height(x, z) + r * 0.45, z);

  const waterMat = S.water('#14607c', 0.9, 0.7);

  /* Cup, pole and a flag that moves in the wind */
  const cup = new T.Group(), CR = G.CUP * U;
  const rim = add(new T.TorusGeometry(CR, 0.011, 10, 44).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.35 }), 0, 0.002, 0, cup); rim.castShadow = false;
  add(new T.CylinderGeometry(CR, CR, 0.3, 36, 1, true), new T.MeshStandardMaterial({ color: '#3d403f', roughness: 0.8, side: T.BackSide }), 0, -0.15, 0, cup).castShadow = false;
  add(new T.CircleGeometry(CR, 30).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#23241f', roughness: 0.9 }), 0, -0.24, 0, cup).castShadow = false;
  add(new T.CylinderGeometry(0.011, 0.011, 1.15, 10), new T.MeshStandardMaterial({ color: '#f7f7f4', roughness: 0.3 }), 0, 0.34, 0, cup);
  add(new T.SphereGeometry(0.022, 14, 10), brass, 0, 0.92, 0, cup);
  const cloth = add(new T.PlaneGeometry(0.42, 0.26, 14, 5).translate(0.21, 0, 0), new T.MeshStandardMaterial({ map: S.texture(S.canvas(336, 208, (g) => { g.fillStyle = '#d32f3f'; g.fillRect(0, 0, 336, 208); Brand.draw(g, 168, 104, 170, { shape: 'mark', fire: '#ffffff' }); })), roughness: 0.7, side: T.DoubleSide }), 0, 0.76, 0, cup);
  scene.add(cup);
  const wave = (t) => { const p = cloth.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(x * 13 - t * 6) * 0.05 * x / 0.42); } p.needsUpdate = true; cloth.geometry.computeVertexNormals(); };

  /* Ball with dimples */
  const ballMat = new T.MeshPhysicalMaterial({ color: '#fbfbf7', roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.12, normalMap: S.texture(S.bumps(512, 256, (x, y) => { const r = Math.floor(y / 16), a = ((x + (r % 2) * 8) % 16) - 8, b = (y % 16) - 8; return Math.min(1, Math.hypot(a, b) / 7); }, 1.7), false, [2, 2]) });
  const ball = add(new T.SphereGeometry(G.R * U, 32, 22), ballMat);
  const band = new T.Mesh(new T.TorusGeometry(G.R * U * 0.985, 0.005, 6, 40), new T.MeshStandardMaterial({ color: '#d32f3f', roughness: 0.4 })); ball.add(band);

  /* Line of dots that shows where the ball will go */
  const dots = Array.from({ length: 12 }, () => { const m = new T.Mesh(new T.CircleGeometry(0.036, 18).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, transparent: true })); scene.add(m); return m; });

  /* Golfer: arms and legs find their own way to the putter and the ground */
  const golfer = new T.Group(), B = Body3D, K = 0.72;
  golfer.scale.setScalar(K);
  scene.add(golfer);
  const shirt = new T.MeshStandardMaterial({ color: '#d32f3f', roughness: 0.8 }), skin = new T.MeshStandardMaterial({ color: new T.Color().setRGB(...B.SKIN, T.SRGBColorSpace), roughness: 0.6 });
  const dark = new T.MeshStandardMaterial({ color: '#232733', roughness: 0.75 }), white = new T.MeshStandardMaterial({ color: '#f3f1ea', roughness: 0.55 }), steel = new T.MeshStandardMaterial({ color: '#d5d9e0', metalness: 1, roughness: 0.2 });
  const torso = new T.Group(); golfer.add(torso);
  const bodyGeo = new T.LatheGeometry([[0, -0.02], [0.13, -0.01], [0.155, 0.06], [0.14, 0.2], [0.165, 0.38], [0.175, 0.47], [0.13, 0.545], [0.062, 0.575], [0.055, 0.62], [0, 0.62]].map(([r, y]) => new T.Vector2(r, y)), 28).scale(0.78, 1, 1.12);
  add(bodyGeo, shirt, 0, 0, 0, torso);
  add(new T.CylinderGeometry(0.158, 0.158, 0.035, 28).scale(0.79, 1, 1.12), dark, 0, 0.055, 0, torso);
  add(new T.CapsuleGeometry(0.05, 0.1, 6, 14), skin, 0.01, 0.63, 0, torso);
  const head = new T.Group(); head.position.set(0.05, 0.79, 0); head.rotation.z = -0.35; torso.add(head);
  add(new T.SphereGeometry(0.105, 26, 20).scale(0.98, 1.16, 0.86), skin, 0, 0, 0, head);
  add(new T.SphereGeometry(0.026, 12, 10), skin, 0.105, -0.02, 0, head);
  for (const s of [-1, 1]) { add(new T.SphereGeometry(0.012, 10, 8), dark, 0.094, 0.022, s * 0.036, head); add(new T.SphereGeometry(0.026, 12, 10).scale(0.8, 1.2, 0.5), skin, -0.005, 0, s * 0.092, head); }
  const cap = add(new T.SphereGeometry(0.115, 26, 12, 0, 7, 0, 1.45).scale(1, 1.05, 0.9), shirt, -0.004, 0.022, 0, head);
  add(new T.CylinderGeometry(0.095, 0.095, 0.012, 24, 1, false, 0, Math.PI).scale(0.86, 1, 1.05), shirt, 0.075, 0.04, 0, head).rotation.z = -0.12;
  const arms = [1, -1].map((s) => { const m = B.arm(T, '#d32f3f', 0.4); golfer.add(m); return { m, s }; });
  const legs = [1, -1].map((s) => {
    const m = B.limb(T, { a: 0.43, b: 0.42, color: () => [0.16, 0.18, 0.25], rough: 0.85, radius: (t) => 0.085 - 0.038 * t + 0.008 * Math.exp(-(((t - 0.68) / 0.12) ** 2)) });
    golfer.add(m);
    add(new T.SphereGeometry(1, 18, 12).scale(0.13, 0.05, 0.05), white, -0.53, 0.045, s * 0.17, golfer);
    return { m, s };
  });
  const fists = [0, 1].map(() => add(new T.SphereGeometry(0.043, 16, 12).scale(1, 1.15, 0.95), white, 0, 0, 0, golfer));
  const putter = new T.Group(); golfer.add(putter);
  add(new T.CylinderGeometry(0.009, 0.008, 0.72, 12), steel, 0, 0.42, 0, putter); add(new T.CylinderGeometry(0.017, 0.014, 0.27, 14), dark, 0, 0.87, 0, putter);
  add(new T.BoxGeometry(0.15, 0.045, 0.05), steel, 0.035, 0.03, 0, putter); add(new T.BoxGeometry(0.15, 0.045, 0.012), new T.MeshStandardMaterial({ color: '#d32f3f', roughness: 0.4 }), 0.035, 0.03, -0.028, putter);

  const v = (x, y, z) => new T.Vector3(x, y, z), hip = v(-0.67, 0.9, 0), neck = v(-0.44, 1.38, 0), pivot = v(-0.42, 1.36, 0), a1 = v(), a2 = v(), pole = v(), foot = v(), HEAD = v(-0.06, 0, 0.2), GRIP = v(-0.31, 0.95, 0.03);
  const turnX = (p, a) => { const y = p.y - pivot.y, z = p.z - pivot.z; p.y = pivot.y + y * Math.cos(a) + z * Math.sin(a); p.z = pivot.z - y * Math.sin(a) + z * Math.cos(a); return p; };
  /** Stand at the ball and look along dx, dy. swing: angle of the putter, positive is back. */
  const stand = (x, y, dx, dy, swing, breath = 0) => {
    golfer.position.set(X(x), 0, Z(y));
    golfer.rotation.y = Math.atan2(-dx, -dy);
    torso.position.copy(hip); torso.position.y += breath * 0.004 - 0.02;
    torso.rotation.set(swing * 0.16, 0, 0); torso.rotation.z = -0.46;
    const grip = turnX(a1.copy(GRIP), swing), low = turnX(a2.copy(HEAD), swing);
    putter.position.copy(low); putter.quaternion.setFromUnitVectors(B.up ||= new T.Vector3(0, 1, 0), pole.subVectors(grip, low).normalize());
    arms.forEach(({ m, s }, i) => {
      const from = v(neck.x, neck.y - 0.03 + breath * 0.004, s * 0.185 - swing * 0.03), at = a2.copy(putter.position).addScaledVector(pole.subVectors(grip, putter.position).normalize(), 0.94 - i * 0.085);
      at.z += s * 0.012;
      m.reach(from, at, v(-0.15, -0.5, s * 0.9));
      fists[i].position.copy(m.wrist);
    });
    legs.forEach(({ m, s }) => m.reach(v(hip.x, hip.y - 0.03, s * 0.085), foot.set(-0.58, 0.085, s * 0.17), v(1, 0.15, s * 0.25)));
  };
  const dress = (hex) => {
    shirt.color.set(hex); band.material.color.set(hex); cloth.material.color.set(hex);
    arms.forEach(({ m }) => m.paint(B.sleeve(hex, 0.4)));
  };

  /* Walls, posts and the moving gate of each hole */
  const bumper = new T.MeshPhysicalMaterial({ color: '#f3efe4', roughness: 0.3, clearcoat: 0.8 });
  const parts = new T.Group(); scene.add(parts);
  let gate = null;
  const setHole = (next) => {
    hole = next;
    mat.repaint(weight); land.shape(height);
    cup.position.set(X(hole.cup[0]), 0, Z(hole.cup[1])); mat.hole.set(cup.position.x, cup.position.z, CR);
    for (const o of [...parts.children]) { parts.remove(o); o.geometry?.dispose(); }
    const wall = ([x, y, w, hh], m, tall) => {
      const long = w >= hh, o = add(new T.BoxGeometry(Math.max(w, hh) * U, tall, Math.min(w, hh) * U), m, X(x + w / 2), tall / 2 - 0.01, Z(y + hh / 2), parts);
      if (!long) o.rotation.y = Math.PI / 2;
      return o;
    };
    (hole.walls || []).forEach((r) => wall(r, timber, 0.17));
    (hole.water || []).forEach(([x, y, w, hh]) => {
      const m = new T.Mesh(new T.PlaneGeometry(w * U + 0.1, hh * U + 0.1).rotateX(-Math.PI / 2), waterMat);
      m.position.set(X(x + w / 2), -0.075, Z(y + hh / 2)); m.receiveShadow = true; parts.add(m);
    });
    gate = hole.gate ? wall(G.gateAt(hole.gate, 0), painted, 0.22) : null;
    (hole.posts || []).forEach(([x, y, r]) => {
      const g = new T.LatheGeometry([[0, 0.24], [r * 0.5, 0.24], [r * 0.82, 0.215], [r * 0.86, 0.18], [r * 0.78, 0.165], [r * 0.78, 0.13], [r, 0.12], [r, 0.03], [r * 0.9, 0], [0, 0]].map(([a, b]) => new T.Vector2(a > 1 ? a * U : a, b)).reverse(), 36);
      add(g, bumper, X(x), 0, Z(y), parts);
      add(new T.SphereGeometry(r * U * 0.42, 20, 12, 0, 7, 0, 1.6).scale(1, 0.55, 1), brass, X(x), 0.238, Z(y), parts);
    });
  };

  S.sun(scene, [-3.2, 5.2, 3.0], [0, 0, 0], 3.7, 3.7);
  scene.environmentIntensity = 0.62;
  const look = new T.Vector3(0, 0, -0.3), dir = new T.Vector3(0, 1.28, 1).normalize();
  const corners = [[-1.98, 0, -2.38], [1.98, 0, -2.38], [-1.98, 0, 2.38], [1.98, 0, 2.38]];
  return { kind: 'day', scene, camera, ball, cup, dots, setHole, stand, dress, wave, waterMat, height, X, Z, U, getGate: () => gate, resize: () => S.fit(camera, look, dir, corners, 0.97), breeze: 0 };
}

App.register({
  id: 'golf', name: 'Mini Golf', counts: [2, 4], computer: true,
  icon: '<svg viewBox="0 0 100 76"><ellipse cx="50" cy="60" rx="46" ry="14" fill="#0f7f55"/><ellipse cx="62" cy="58" rx="10" ry="4" fill="#22265c"/><path d="M62 58V8" stroke="#22265c" stroke-width="4" stroke-linecap="round"/><path d="M62 8l26 10-26 10z" fill="#d32f3f"/><circle cx="26" cy="56" r="8" fill="#fff" stroke="#22265c" stroke-width="3"/></svg>',
  rules: [
    'Pull back anywhere on the grass and let go to hit the ball.',
    'Get the ball in the hole with as few shots as you can. After 8 shots you move on.',
    'Sand slows the ball. Water costs one extra shot.',
    'The lowest total wins.',
  ],
  options: [{ key: 'holes', label: 'Holes', def: 3, choices: [[3, '3'], [6, '6'], [9, '9']] }],
  start(ctx) { Stage3D.prepare(ctx, 'golf', buildGolf, (T, view) => playGolf(ctx, T, view)); },
});

function playGolf(ctx, T, view) {
  const G = GolfCourse, total = Array(ctx.count).fill(0), { X, Z, U } = view;
  const course = shuffle(G.holes.map((_, i) => i)).slice(0, ctx.opts.holes).sort((a, b) => a - b).map((i) => G.holes[i]);
  let n = 0, slot = 0, shots = 0, clock = 0, mode = 'aim', aim = null, bank = 0, knock = 0, sink = 0;
  let ball = null, last = null, face = [0, -1], swing = 0, hit = null;
  const who = () => (ctx.round + slot) % ctx.count;
  Sfx.room('open', ['putt', 'kerb', 'cup', 'splash', 'sand', 'cheer', 'wind']);
  const breeze = Sfx.loop('wind');
  breeze.set(0.16);
  ctx.onCleanup(() => breeze.stop(0.2));
  const el = Stage3D.open(ctx, view, 'Mini golf hole', 'outdoors');
  const note = h('p.on-color');
  ctx.stage.append(el, note);
  const floor = new T.Plane(new T.Vector3(0, 1, 0), 0), axis = new T.Vector3(), q = new T.Quaternion();

  view.frame = (dt) => {
    bank += dt;
    while (bank >= G.STEP) {
      bank -= G.STEP; clock += G.STEP;
      if (mode !== 'roll') continue;
      const was = Math.hypot(ball.vx, ball.vy);
      const r = G.step(course[n], ball, clock, () => { if (clock - knock > 0.05) { knock = clock; Sfx.play('kerb', Math.min(0.9, was / 500), { pan: X(ball.x) / 3 }); } });
      if (r) land(r);
    }
    const hole = course[Math.min(n, course.length - 1)];
    const gate = view.getGate();
    if (gate && hole.gate) { const [x, , w] = G.gateAt(hole.gate, clock); gate.position.x = X(x + w / 2); }
    view.wave(clock); view.waterMat.flow(clock);

    /* Golfer: the putter goes back as you pull, then swings through */
    const speed = Math.min(1, dt * 12);
    if (hit) {
      hit.t += dt;
      const down = 0.11, k = hit.t / down;
      if (k < 1) swing = hit.back * (1 - k * k);
      else { if (!hit.done) { hit.done = true; strike(hit); } swing = -hit.back * 0.75 * Math.sin(Math.min(1, (hit.t - down) / 0.22) * Math.PI / 2) * Math.max(0, 1 - Math.max(0, hit.t - down - 0.4) / 0.4); if (hit.t > 1.1) hit = null; }
    } else swing += ((aim?.power ? 0.1 + aim.power * 0.62 : 0) - swing) * speed;
    if (aim?.power) face = [aim.ux, aim.uy];
    const at = mode === 'aim' || (hit && !hit.done) ? ball : last || ball;
    view.stand(at.x, at.y, face[0], face[1], swing, Math.sin(clock * 1.7));

    /* Ball */
    const b = view.ball, s = Math.hypot(ball.vx, ball.vy);
    if (sink) {
      sink += dt;
      const c = hole.cup, k = Math.min(1, sink * 7);
      b.position.set(X(ball.x + (c[0] - ball.x) * k), 0.07 - Math.min(0.23, sink * sink * 6), Z(ball.y + (c[1] - ball.y) * k));
    } else {
      if (mode === 'roll' && s) { axis.set(ball.vy, 0, -ball.vx).normalize(); b.quaternion.premultiply(q.setFromAxisAngle(axis, s * dt / G.R)); }
      b.position.set(X(ball.x), view.height(X(ball.x), Z(ball.y)) + 0.068, Z(ball.y));
    }
    view.dots.forEach((d, i) => {
      d.visible = !!aim?.power;
      if (!d.visible) return;
      const far = 16 + (i + 1) / 12 * (24 + aim.power * 150), x = ball.x + aim.ux * far, y = ball.y + aim.uy * far;
      d.visible = x > 4 && x < G.W - 4 && y > 4 && y < G.H - 4;
      d.position.set(X(x), view.height(X(x), Z(y)) + 0.012, Z(y)); d.scale.setScalar(1.25 - i * 0.055);
      d.material.color.set(aim.power > 0.75 ? '#ff5a4a' : aim.power > 0.4 ? '#ffd23e' : '#ffffff');
    });
    return true;
  };

  const say = () => { ctx.ask(who(), `${ctx.players[who()].name}, shot ${shots + 1}`); ctx.bot(who(), robot, 900); };
  /** The computer rolls many shots in its head, then plays the best one with its own small mistakes. */
  function robot(skill) {
    const hole = course[n], map = Bots.golfMap(hole), WAIT = 1.8; // where a gate moves, the ball is hit exactly this much later
    const from = clock;
    Bots.search(ctx, Bots.golfShots(hole, ball, skill), (s) => Bots.golfScore(hole, ball, from + WAIT, map, s), (best) => {
      const off = Bots.MISS.golf[skill], a = Math.atan2(best.uy, best.ux) + Bots.miss(off), power = Math.max(0.05, Math.min(1, best.power * (1 + Bots.miss(off)))), ux = Math.cos(a), uy = Math.sin(a);
      let at = from + WAIT - 0.11;
      while (hole.gate && at < clock + 0.8) at += hole.gate.time; // too late for this swing of the gate, so take the next
      hit = null;
      ctx.glide(750, (f) => { aim = { id: 'computer', ux, uy, power: power * f }; }, function ready() {
        if (hole.gate && clock < at) return ctx.later(ready, 16);
        letGo();
      });
    });
  }
  function begin() {
    const hole = course[n];
    ball = { x: hole.ball[0], y: hole.ball[1], vx: 0, vy: 0 }; last = null; hit = null; sink = 0;
    shots = 0; mode = 'aim'; face = [0, -1];
    if (slot === 0) view.setHole(hole);
    view.dress(ctx.players[who()].hex);
    ctx.turn(who()); ctx.scores(total);
    note.textContent = `Hole ${n + 1} of ${course.length}. Pull back and let go.`;
    say();
    view.wake();
  }
  el.addEventListener('pointerdown', (e) => {
    if (mode !== 'aim' || aim) return;
    const p = view.touch(e, floor);
    if (!p) return;
    el.setPointerCapture(e.pointerId);
    hit = null;
    aim = { id: e.pointerId, x: p.x, z: p.z, power: 0, ux: 0, uy: -1 };
  });
  el.addEventListener('pointermove', (e) => {
    if (!aim || e.pointerId !== aim.id) return;
    const p = view.touch(e, floor);
    if (!p) return;
    const dx = (aim.x - p.x) / U, dy = (aim.z - p.z) / U, d = Math.hypot(dx, dy);
    aim.power = d < 10 ? 0 : Math.min(1, (d - 10) / 130);
    if (d) { aim.ux = dx / d; aim.uy = dy / d; }
  });
  el.addEventListener('pointerup', (e) => {
    if (!aim || e.pointerId !== aim.id) return;
    letGo();
  });
  function letGo() {
    const a = aim;
    aim = null;
    if (!a.power || mode !== 'aim') return;
    mode = 'swing'; face = [a.ux, a.uy];
    ctx.status('');
    hit = { ...a, t: 0, back: Math.max(0.12, swing), done: false };
  }
  el.addEventListener('pointercancel', () => { aim = null; });
  function strike(a) {
    last = { ...ball };
    ball.vx = a.ux * a.power * G.MAX; ball.vy = a.uy * a.power * G.MAX;
    shots++;
    mode = 'roll';
    Sfx.play('putt', 0.35 + a.power * 0.6);
  }
  function land(r) {
    if (r === 'cup') {
      sink = 0.001; mode = 'wait';
      Sfx.play('cup', 0.9);
      ctx.later(() => Sfx.play(shots <= 2 ? 'cheer' : 'clap', 0.5, { vary: 0 }), 250);
      ctx.status(shots === 1 ? 'Hole in one!' : `In the hole! ${shots} shots`);
      return finishHole();
    }
    if (r === 'water') { shots++; ball = { ...last, vx: 0, vy: 0 }; Sfx.play('splash', 0.9); note.textContent = 'Splash! One extra shot.'; }
    ball.vx = ball.vy = 0;
    if (shots >= 8) { shots = 8; mode = 'wait'; ctx.status('8 shots. Moving on'); return finishHole(); }
    mode = 'aim'; last = null;
    say();
  }
  function finishHole() {
    total[who()] += shots;
    ctx.scores(total);
    ctx.later(() => {
      slot++;
      if (slot === ctx.count) { slot = 0; n++; }
      if (n < course.length) return begin();
      n = course.length - 1;
      const low = Math.min(...total), w = ctx.players.filter((p) => total[p.i] === low).map((p) => p.i);
      ctx.finish({ winners: w.length === ctx.count ? [] : w, note: `Lowest total: ${low} shots.`, delay: 200 });
    }, 1700);
  }
  begin();
  // Used by the automatic tests only.
  ctx.match.debug = { get ball() { return ball; }, get mode() { return mode; }, get hole() { return course[n]; } };
}
