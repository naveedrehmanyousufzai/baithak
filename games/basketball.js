'use strict';
/* Flat physics seen from the front, in the units of a picture 360 wide. The ball gets smaller as it flies away. */
const Hoop = {
  G: 1050, RIM: 30, STEP: 1 / 480, Y: 150,
  /** One small step. rim is the x of the middle of the ring. Returns 'in', 'out' or nothing. */
  step(b, rim, onRim) {
    const dt = this.STEP, py = b.y;
    b.vy += this.G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.t += dt;
    b.r = 26 - 11 * Math.min(1, b.t / 0.75);
    if (b.vy <= 0 || b.gone) return b.y > 520 ? 'out' : undefined;
    for (const side of [-1, 1]) {
      const dx = b.x - (rim + side * this.RIM), dy = b.y - this.Y, d = Math.hypot(dx, dy) || 0.01;
      if (d >= b.r) continue;
      const nx = dx / d, ny = dy / d, v = b.vx * nx + b.vy * ny;
      b.x += nx * (b.r - d); b.y += ny * (b.r - d);
      if (v < 0) { b.vx -= 1.55 * v * nx; b.vy -= 1.55 * v * ny; b.touched = true; onRim?.(); }
    }
    if (py < this.Y + 6 && b.y >= this.Y + 6) {
      if (Math.abs(b.x - rim) < this.RIM - 4) return 'in';
      b.gone = true;
    }
    return b.y > 520 ? 'out' : undefined;
  },
};

/**
 * The gym in 3D, in metres. The ring is at 3.05 m, FAR metres in front of the player.
 * The flat physics runs in the upright plane through the ring; `spot` turns it into a place in the gym.
 */
function buildHoop(T) {
  const S = Stage3D, B = Body3D, scene = new T.Scene(), V = (x, y, z) => new T.Vector3(x, y, z);
  const RING = 0.23, U = RING / Hoop.RIM, RY = 3.05, FAR = 4.1; // one physics unit is U metres at the ring
  const camera = new T.PerspectiveCamera(50, 0.7, 0.05, 60);
  scene.background = new T.Color('#120f16');
  const add = (geo, mat, x = 0, y = 0, z = 0, to = scene) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  const glow = (color, power) => new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) });

  /* Floor: maple strips under varnish, with court lines */
  const PX = 1024, W = 11, D = 9.5, Z0 = -FAR - 2.2;
  const floorPic = S.canvas(PX, PX, (g) => {
    g.drawImage(S.pixels(PX, PX, (x, y) => {
      const b = Math.floor(x / 12.8), off = (b * 379) % 512, plank = Math.floor((y + off) / 300), t = Noise.one(b * 3.1, plank * 7.7, 999, 999), n = Noise.fbm(x / 5 + b * 13, y / 90 + plank * 7, 999, 64, 4);
      const gap = x % 12.8 < 0.9 || (y + off) % 300 < 1.5 ? 0.62 : 1, v = (0.74 + t * 0.2 + n * 0.22) * gap;
      return [214 * v, 154 * v, 92 * v];
    }), 0, 0);
    const px = (x) => (x / W + 0.5) * PX, pz = (z) => (z - Z0) / D * PX, sx = PX / W, sz = PX / D;
    g.fillStyle = 'rgba(28,58,140,.86)'; g.fillRect(px(-2.45), pz(-FAR - 1.2), 4.9 * sx, 5.8 * sz);
    g.strokeStyle = '#f4f1ea'; g.lineWidth = 6;
    g.strokeRect(px(-2.45), pz(-FAR - 1.2), 4.9 * sx, 5.8 * sz);
    g.beginPath(); g.moveTo(0, pz(-FAR - 1.2)); g.lineTo(PX, pz(-FAR - 1.2)); g.stroke();
    g.beginPath(); g.ellipse(px(0), pz(-FAR + 4.6), 1.8 * sx, 1.8 * sz, 0, 0, 7); g.stroke();
    g.beginPath(); g.ellipse(px(0), pz(-FAR), 1.25 * sx, 1.25 * sz, 0, 0, Math.PI); g.stroke();
  });
  const floor = add(new T.PlaneGeometry(W, D).rotateX(-Math.PI / 2), new T.MeshPhysicalMaterial({ map: S.texture(floorPic), roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.16, envMapIntensity: 0.8 }), 0, 0, Z0 + D / 2);
  floor.castShadow = false;

  /* Back wall: brick below, windows of light and a banner above */
  const brick = (x, y) => { const r = Math.floor(y / 16), sx = (x + (r % 2) * 16) % 512; const e = Math.min(sx % 32, 32 - sx % 32, y % 16, 16 - y % 16); return { id: r * 17 + Math.floor(sx / 32) * 5, e: Math.min(1, Math.max(0, (e - 0.8) / 1.6)) }; };
  const wallMat = new T.MeshStandardMaterial({
    map: S.texture(S.pixels(512, 512, (x, y) => { const b = brick(x, y), t = Noise.one(b.id * 1.7, 3.3, 999, 999), k = (0.6 + Noise.fbm(x / 20, y / 20, 26, 26, 4) * 0.6); return [(96 + t * 40) * k * b.e + 60 * (1 - b.e), (62 + t * 24) * k * b.e + 54 * (1 - b.e), (56 + t * 18) * k * b.e + 52 * (1 - b.e)]; }), true, [3, 2]),
    normalMap: S.texture(S.bumps(512, 512, (x, y) => brick(x, y).e + Noise.fbm(x / 6, y / 6, 86, 86, 3) * 0.6, 2), false, [3, 2]), roughness: 0.95,
  });
  add(new T.PlaneGeometry(14, 8), wallMat, 0, 4, Z0).castShadow = false;
  for (const s of [-1, 1]) { const w = add(new T.PlaneGeometry(12, 8), wallMat, s * 5.5, 4, Z0 + 5); w.rotation.y = -s * Math.PI / 2; w.castShadow = false; }
  const pad = new T.MeshStandardMaterial({ color: '#1c3a8c', roughness: 0.6 });
  for (let i = -3; i <= 3; i++) add(new T.BoxGeometry(1.36, 1.8, 0.14), pad, i * 1.4, 0.95, Z0 + 0.08);
  { const ad = S.brand(2.7); ad.position.set(0, 1.45, Z0 + 0.155); scene.add(ad); } // the sponsor
  const banner = S.canvas(1024, 192, (g, w, hh) => { const c = g.createLinearGradient(0, 0, w, 0); c.addColorStop(0, '#152a6b'); c.addColorStop(1, '#8c1d3a'); g.fillStyle = c; g.fillRect(0, 0, w, hh); g.fillStyle = '#ffd35c'; g.font = '900 130px ui-rounded, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BAITHAK', w / 2, hh / 2 + 8); });
  add(new T.PlaneGeometry(4.2, 0.79), new T.MeshStandardMaterial({ map: S.texture(banner), roughness: 0.8 }), 0, 5.25, Z0 + 0.05).castShadow = false;
  for (const x of [-3.6, 3.6]) { add(new T.PlaneGeometry(1.7, 1.5), glow('#cfe0ff', 1.5), x, 5.2, Z0 + 0.03).castShadow = false; for (const d of [-0.42, 0, 0.42]) add(new T.BoxGeometry(0.05, 1.5, 0.05), pad, x + d, 5.2, Z0 + 0.06); }

  /* Hoop: glass board, padded arm, steel ring, and a net that moves */
  const rig = new T.Group(); scene.add(rig);
  const board = S.canvas(512, 384, (g, w, hh) => { g.clearRect(0, 0, w, hh); g.fillStyle = 'rgba(226,238,250,.36)'; g.fillRect(0, 0, w, hh); g.strokeStyle = '#ffffff'; g.lineWidth = 15; g.strokeRect(8, 8, w - 16, hh - 16); g.strokeRect(w / 2 - 84, hh - 170, 168, 126); });
  const BW = 1.36, BH = 0.94, BZ = -0.4;
  const glass = add(new T.BoxGeometry(BW, BH, 0.03), new T.MeshPhysicalMaterial({ map: S.texture(board), transparent: true, roughness: 0.06, clearcoat: 1, envMapIntensity: 1.3 }), 0, RY + 0.36, BZ, rig);
  glass.renderOrder = 1;
  const dark = new T.MeshStandardMaterial({ color: '#22252f', roughness: 0.5, metalness: 0.4 }), steel = new T.MeshPhysicalMaterial({ color: '#e0431c', roughness: 0.32, metalness: 0.35, clearcoat: 0.7, envMapIntensity: 1.2 });
  add(new T.BoxGeometry(BW + 0.05, 0.05, 0.06), pad, 0, RY + 0.36 - BH / 2, BZ, rig);
  add(new T.BoxGeometry(0.12, 0.12, 1.6), dark, 0, RY + 0.3, BZ - 0.85, rig); add(new T.BoxGeometry(0.5, 0.4, 0.05), dark, 0, RY + 0.3, BZ - 0.05, rig);
  add(new T.BoxGeometry(0.17, 0.11, 0.19), steel, 0, RY - 0.03, BZ + 0.09, rig);
  add(new T.TorusGeometry(RING, 0.011, 12, 64).rotateX(Math.PI / 2), steel, 0, RY, 0, rig);
  const CORDS = 12, ROWS = 6;
  const cordGeo = new T.CylinderGeometry(0.0042, 0.0042, 1, 5), cords = new T.InstancedMesh(cordGeo, new T.MeshStandardMaterial({ color: '#f7f5ef', roughness: 0.75 }), CORDS * ROWS * 2);
  cords.castShadow = true; cords.frustumCulled = false; rig.add(cords);
  const knot = Array.from({ length: (ROWS + 1) * CORDS }, () => V()), o = new T.Object3D();
  /** bulge: 0 to 1 pushes the net out where the ball is. kick: swings the end. */
  const net = (at, bulge, kickX, kickY) => {
    for (let r = 0; r <= ROWS; r++) for (let c = 0; c < CORDS; c++) {
      const f = r / ROWS, a = (c + (r % 2) / 2) / CORDS * Math.PI * 2, wide = RING * (1 - 0.46 * Math.pow(f, 0.8)) + bulge * 0.075 * Math.exp(-(((f - at) / 0.24) ** 2));
      knot[r * CORDS + c].set(Math.cos(a) * wide + kickX * f * f, RY - 0.012 - f * 0.42 + kickY * f * f, Math.sin(a) * wide);
    }
    let n = 0;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < CORDS; c++) for (const s of [0, 1]) {
      B.between(T, o, knot[r * CORDS + c], knot[(r + 1) * CORDS + (c + (r % 2 ? s : s - 1) + CORDS) % CORDS]);
      o.updateMatrix(); cords.setMatrixAt(n++, o.matrix);
    }
    cords.instanceMatrix.needsUpdate = true;
  };

  /* Ball: pebbled leather with black seams */
  const seam = (x, y, w, hh) => { const a = x / w * Math.PI * 2, b = (y / hh - 0.5) * Math.PI, X = Math.cos(b) * Math.cos(a), Y = Math.sin(b), Z = Math.cos(b) * Math.sin(a); return Math.min(Math.abs(X), Math.abs(Y), Math.abs(Math.abs(Z) - 0.62 - 0.28 * X * X)); };
  const leather = new T.MeshPhysicalMaterial({
    map: S.texture(S.pixels(1024, 512, (x, y) => { const d = seam(x, y, 1024, 512), n = Noise.fbm(x / 40, y / 40, 26, 13, 4), k = 0.72 + n * 0.5, m = Math.min(1, Math.max(0, (d - 0.018) / 0.008)); return [216 * k * m + 22, 98 * k * m + 16, 38 * k * m + 14]; })),
    normalMap: S.texture(S.bumps(1024, 512, (x, y) => { const d = seam(x, y, 1024, 512), a = (x % 8) - 4 + ((Math.floor(y / 8) % 2) * 4), b = (y % 8) - 4; return Math.min(1, d / 0.03) * 1.6 + Math.max(0, 1 - Math.hypot(((a + 12) % 8) - 4, b) / 3.6) * 0.5; }, 1.5), false),
    roughness: 0.55, clearcoat: 0.18, clearcoatRoughness: 0.5,
  });
  const BR = 0.12, ball = add(new T.SphereGeometry(BR, 48, 32), leather);

  /* Rack of balls at the side */
  for (let i = 0; i < 4; i++) add(ball.geometry, leather, 2.75, 0.62, -2.3 - i * 0.27).rotation.set(i, i * 2, 0);
  for (const y of [0.49, 0.2]) for (const x of [2.68, 2.82]) add(new T.CylinderGeometry(0.014, 0.014, 1.3, 10).rotateX(Math.PI / 2), dark, x, y, -2.7);
  for (const z of [-2.1, -3.32]) for (const x of [2.62, 2.88]) add(new T.CylinderGeometry(0.018, 0.018, 0.8, 10), dark, x, 0.4, z);

  /* The player's arms */
  const arms = [1, -1].map((s) => { const arm = B.arm(T, '#d32f3f', 0.3), hand = B.hand(T, -s, 1.02); scene.add(arm, hand); return { s, arm, hand }; });

  const lamp = (x, y, z, tx, ty, tz, power, angle, shadow) => {
    const l = new T.SpotLight('#fff0dc', power, 0, angle, 0.85, 1.7);
    l.position.set(x, y, z); l.target.position.set(tx, ty, tz);
    if (shadow) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.radius = 5; l.shadow.bias = -0.0004; l.shadow.normalBias = 0.012; l.shadow.camera.near = 1; l.shadow.camera.far = 14; }
    scene.add(l, l.target);
  };
  lamp(-2.6, 7.4, 0.4, 0, 1.4, -FAR + 0.4, 330, 0.62, true);
  lamp(3.4, 6.5, -1, 0, 3, -FAR, 90, 0.7, false);
  scene.environmentIntensity = 0.55;

  const HOME = V(0, 1.47, -0.52);
  /** Where a point of the flat physics is in the gym. f: how far along the way to the ring, 0 to 1. */
  const spot = (x, y, f, out) => {
    const k = Math.min(1, f), wide = U * (0.55 + 0.45 * k);
    out.set((x - 180) * wide, 0, HOME.z + (-FAR - HOME.z) * k);
    const over = Math.max(0, Hoop.Y - 20 - y), high = RY - (y + over * 0.5 - Hoop.Y) * U, start = HOME.y - (y - 385) * U * 0.92; // starts in the hands, ends at the ring
    out.y = start + (high - start) * k * k * (3 - 2 * k);
    return out;
  };
  const w = V(), d = V(), n = V(), sh = V(), pole = V();
  /** Hands around the ball at `at`. push: 0 holding, 1 arms straight after the shot. */
  const hold = (at, push, down) => {
    for (const { s, arm, hand } of arms) {
      const flick = Math.max(0, push - 0.55) / 0.45;
      if (s > 0) { // shooting hand: under and behind the ball
        w.set(at.x + 0.05, at.y - 0.115 + push * 0.02, at.z + 0.115);
        d.set(-0.12, 0.92 - flick * 1.1, -0.38 - flick * 0.75).normalize(); n.set(-0.15, 0.35, -0.92);
      } else { // the other hand steadies the side
        w.set(at.x - 0.135 - push * 0.06, at.y - 0.07 - push * 0.07, at.z + 0.06);
        d.set(0.1, 0.9, -0.42).normalize(); n.set(1, -0.05, 0);
      }
      w.y -= down; w.z += down * 0.3;
      hand.position.copy(w); B.aim(T, hand, d, n);
      hand.pose(s > 0 ? [0.1, 0.2 + flick * 0.15, 0.2 + flick * 0.2, 0.2 + flick * 0.2, 0.22] : [0.1, 0.18, 0.2, 0.2, 0.22], 1.1, 0.3);
      sh.set(s * 0.2, 1.36 + push * 0.05 - down * 0.6, -0.02);
      arm.reach(sh, w, pole.set(s * 0.8, -0.8, 0.1));
      hand.position.copy(arm.wrist);
    }
  };
  net(0, 0, 0, 0);
  return { kind: 'gym', scene, camera, rig, net, ball, BR, spot, HOME, hold, arms, U, FAR, RY, resize: (a) => { camera.fov = a < 0.8 ? 52 : 44; } };
}

App.register({
  id: 'basketball', name: 'Basketball', counts: [2, 4], computer: true,
  icon: '<svg viewBox="0 0 100 76"><rect x="40" y="4" width="54" height="38" rx="5" fill="#fff" stroke="#22265c" stroke-width="4"/><rect x="57" y="17" width="20" height="15" fill="none" stroke="#d32f3f" stroke-width="3"/><path d="M53 40l5 24h18l5-24M60 41l12 22M74 41L62 63" fill="none" stroke="#8b8fae" stroke-width="3"/><path d="M50 40h34" stroke="#d32f3f" stroke-width="6" stroke-linecap="round"/><circle cx="23" cy="50" r="19" fill="#f08a24" stroke="#22265c" stroke-width="3"/><path d="M23 31v38M4 50h38M10 37c8 7 8 19 0 26M36 37c-8 7-8 19 0 26" fill="none" stroke="#22265c" stroke-width="2.5"/></svg>',
  rules: [
    'Flick the ball up towards the ring.',
    'A basket is 2 points. If it goes in without touching the ring, it is 3.',
    'The ring moves for the last balls.',
    'Everyone gets the same shots. The most points wins.',
  ],
  options: [{ key: 'balls', label: 'Balls for each player', def: 5, choices: [[5, '5'], [8, '8'], [12, '12']] }],
  start(ctx) { Stage3D.prepare(ctx, 'hoop', buildHoop, (T, view) => playBasketball(ctx, T, view)); },
});

function playBasketball(ctx, T, view) {
  const N = ctx.opts.balls, pts = Array(ctx.count).fill(0);
  const spots = Array.from({ length: N }, (_, i) => (i === 0 ? 180 : 90 + rand(181)));
  const moves = (n) => n >= N - Math.ceil(N / 3);
  let slot = 0, k = 0, clock = 0, ball = null, flick = null, mode = 'aim', bank = 0, push = 0, down = 0.5, rigX = 180;
  let net = { t: 9, x: 0 }, after = null; // after: the ball falling and bouncing once the shot is decided
  const who = () => (ctx.round + slot) % ctx.count;
  const rim = () => (moves(k) ? 180 + Math.sin(clock * 1.5) * 90 : spots[Math.min(k, N - 1)]);
  Sfx.room('gym', ['bounce', 'rim', 'swish', 'board', 'cheer', 'whoosh', 'step']);
  const el = Stage3D.open(ctx, view, 'Basketball ring', 'court');
  const note = h('p.on-color');
  ctx.stage.append(el, note);
  const pos = new T.Vector3().copy(view.HOME), axis = new T.Vector3(), q = new T.Quaternion(), look = new T.Vector3(0, 2.05, -3), vel = new T.Vector3(), hands = new T.Vector3().copy(view.HOME);

  view.frame = (dt) => {
    clock += dt;
    const ease = (r) => 1 - Math.exp(-dt * r);
    rigX += (rim() - rigX) * (moves(k) && mode === 'fly' ? 1 : ease(moves(k) ? 9 : 5));
    view.rig.position.set((rigX - 180) * view.U, 0, -view.FAR);
    if (mode === 'fly' && ball) {
      bank += dt;
      while (bank >= Hoop.STEP && ball && mode === 'fly') {
        bank -= Hoop.STEP;
        const r = Hoop.step(ball, rim(), () => { Sfx.play('rim', 0.75, { pan: (ball.x - 180) / 300 }); });
        if (r === 'in') score();
        else if (r === 'out' || (ball.gone && ball.y > Hoop.Y + 30)) { ctx.status('Missed'); drop(false); }
      }
      if (ball) view.spot(ball.x, ball.y, ball.t / ball.reach, pos);
    }
    if (after) {
      after.t += dt;
      vel.y -= 9.8 * dt;
      if (after.scored && pos.y > view.RY - 0.45) { vel.x += (view.rig.position.x - pos.x) * 40 * dt; vel.x *= 1 - 6 * dt; } // guided by the net
      pos.addScaledVector(vel, dt);
      if (pos.z < -view.FAR - 1.9) { pos.z = -view.FAR - 1.9; vel.z *= -0.6; }
      if (pos.y < view.BR && vel.y < 0) { pos.y = view.BR; if (vel.y < -0.9) Sfx.play('bounce', Math.min(0.85, -vel.y / 8), { pan: pos.x / 3 }); vel.y *= -0.68; }
    }
    if (mode === 'aim') { // in the hands, breathing a little
      hands.copy(view.HOME); hands.y += Math.sin(clock * 1.9) * 0.006 - down * 0.5;
      if (flick) hands.y -= 0.045;
      pos.copy(hands);
    }
    view.ball.position.copy(pos);
    view.ball.visible = mode !== 'gone';
    if (mode === 'aim') { view.ball.quaternion.slerp(q.setFromAxisAngle(axis.set(0, 1, 0), 0.5), ease(8)); } else if (mode === 'fly') view.ball.rotateOnWorldAxis(axis.set(1, 0, 0), dt * 9); // backspin
    else if (after) view.ball.rotateOnWorldAxis(axis.set(1, 0, 0), dt * 5);

    /* Arms push the ball up, stay high for a moment, then come back with the next ball */
    const up = mode === 'fly' && ball && ball.t < 0.75;
    push += ((up ? 1 : 0) - push) * ease(up ? 20 : 5);
    const away = mode === 'aim' ? 0 : up ? 0 : 1;
    down += (away * 0.55 - down) * ease(away ? 5 : 7);
    hands.copy(view.HOME); hands.y += push * 0.46 + (mode === 'aim' ? pos.y - view.HOME.y : 0); hands.z -= push * 0.2;
    view.hold(hands, push, mode === 'aim' ? 0 : down);

    net.t += dt;
    const w = Math.exp(-net.t * 3.2);
    if (net.in) view.net(Math.min(1.3, net.t * 4.5), Math.max(0, 1 - Math.max(0, net.t - 0.16) * 6), Math.sin(net.t * 15) * 0.05 * w, Math.abs(Math.sin(net.t * 11)) * 0.13 * w); else view.net(0, 0, Math.sin(net.t * 15) * 0.03 * w, 0);

    axis.set(view.rig.position.x * 0.45, mode === 'fly' || after ? 2.35 : 2.1, -3);
    look.lerp(axis, ease(3));
    view.camera.position.set(0, 1.72, 0.22); view.camera.lookAt(look);
    return true;
  };

  function score() {
    const p = ball.touched ? 2 : 3;
    pts[who()] += p;
    ctx.scores(pts);
    ctx.status(p === 3 ? 'Clean! 3 points' : 'In! 2 points');
    net = { t: 0, in: true };
    Sfx.play('swish', 0.95);
    ctx.later(() => Sfx.play(p === 3 ? 'cheer' : 'clap', 0.5, { vary: 0 }), 200);
    drop(true);
  }
  /** The shot is decided: now the ball falls freely and bounces on the floor. */
  function drop(scored) {
    view.spot(ball.x, ball.y, ball.t / ball.reach, pos);
    if (scored) vel.set(ball.vx * view.U * 0.2, -1.9, 0.1);
    else vel.set(ball.vx * view.U, -Math.min(4, ball.vy * view.U), ball.touched ? 1.1 : -0.8);
    after = { t: 0, scored };
    mode = 'wait'; ball = null; bank = 0;
    ctx.later(next, 1250);
  }

  const scale = () => 360 / el.clientWidth;
  el.addEventListener('pointerdown', (e) => {
    if (mode !== 'aim' || flick) return;
    el.setPointerCapture(e.pointerId);
    flick = { id: e.pointerId, path: [[e.clientX, e.clientY, e.timeStamp]] };
  });
  el.addEventListener('pointermove', (e) => { if (flick?.id === e.pointerId) flick.path.push([e.clientX, e.clientY, e.timeStamp]); });
  el.addEventListener('pointercancel', () => { flick = null; });
  el.addEventListener('pointerup', (e) => {
    if (flick?.id !== e.pointerId) return;
    const path = flick.path, f = scale();
    flick = null;
    const end = [e.clientX, e.clientY, e.timeStamp], from = path.find((p) => end[2] - p[2] < 160) || path[0];
    const dx = (end[0] - from[0]) * f, dy = (from[1] - end[1]) * f, dt = Math.max(8, end[2] - from[2]);
    if (dy < 20 || dy / dt < 0.15 || Math.abs(dx) > dy * 1.6) return;
    // Height is forgiving, direction is what counts.
    shoot(dx / dy * 235, Math.min(1, dy / dt / 1.6));
  });
  const flight = (vy) => (-vy + Math.sqrt(vy * vy - 2 * Hoop.G * (385 - Hoop.Y))) / Hoop.G; // time until it comes down to the ring
  function robot(skill) {
    const power = 0.4 + Math.random() * 0.5, t = flight(-(730 + power * 130));
    const x = moves(k) ? 180 + Math.sin((clock + t) * 1.5) * 90 : rim();
    shoot((x + Bots.miss(Bots.MISS.basketball[skill]) - 180) / t, power);
  }
  function shoot(vx, power) {
    const vy = -(730 + power * 130);
    ball = { x: 180, y: 385, r: 26, t: 0, vx, vy };
    ball.reach = flight(vy);
    mode = 'fly'; bank = 0;
    ctx.status('');
    Sfx.play('step', 0.4); Sfx.play('whoosh', 0.22, { rate: 0.7 });
    view.wake();
  }
  function next() {
    k++;
    if (k === N) { k = 0; slot++; }
    if (slot === ctx.count) {
      slot = ctx.count - 1; k = N - 1; mode = 'gone'; after = null;
      const top = Math.max(...pts), w = ctx.players.filter((p) => pts[p.i] === top).map((p) => p.i);
      ctx.status('Game over');
      return ctx.finish({ winners: w.length === ctx.count ? [] : w, note: `Top score: ${top}.`, delay: 300 });
    }
    ready();
  }
  function ready() {
    mode = 'aim'; ball = null; after = null; push = 0; down = 0.5;
    view.arms.forEach(({ arm }) => arm.paint(Body3D.sleeve(ctx.players[who()].hex, 0.3)));
    ctx.turn(who()); ctx.scores(pts);
    ctx.ask(who(), `${ctx.players[who()].name}, flick the ball`);
    ctx.bot(who(), robot, 1100);
    note.textContent = `Ball ${k + 1} of ${N}`;
    view.wake();
  }
  ready();
  // Used by the automatic tests only.
  ctx.match.debug = { rim, get mode() { return mode; } };
}
