'use strict';
const DartBoard = {
  ORDER: [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5],
  // Edges as a share of the board. The double and treble rings are a little wider than real ones.
  BULL: 0.05, OUTER: 0.115, T1: 0.54, T2: 0.64, D1: 0.9, D2: 1,
  /** dx, dy from the middle, as a share of the board. Returns points and a label. */
  score(dx, dy) {
    const r = Math.hypot(dx, dy);
    if (r > this.D2) return { points: 0, text: 'Missed the board' };
    if (r <= this.BULL) return { points: 50, text: 'Bullseye! 50' };
    if (r <= this.OUTER) return { points: 25, text: '25' };
    const turn = (Math.atan2(dx, -dy) / (Math.PI * 2) + 1 + 1 / 40) % 1;
    const n = this.ORDER[Math.floor(turn * 20) % 20];
    if (r >= this.D1) return { points: n * 2, text: `Double ${n}` };
    if (r >= this.T1 && r <= this.T2) return { points: n * 3, text: `Treble ${n}` };
    return { points: n, text: String(n) };
  },
};
/** The dartboard on a wall. One unit is the distance from the bull to the outside of the doubles. */
function buildDarts(T) {
  const S = Stage3D, D = DartBoard, scene = new T.Scene();
  scene.background = new T.Color('#120b08');
  const camera = new T.PerspectiveCamera(30, 0.82, 0.1, 40);
  const add = (geo, mat, x = 0, y = 0, z = 0, to = scene) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); to.add(m); return m; };

  /* Wall: old bricks with mortar */
  const BW = 128, BH = 64;
  const brick = (x, y) => {
    const row = Math.floor(y / BH), sx = (x + (row % 2) * BW / 2) % 512, col = Math.floor(sx / BW);
    const wob = Noise.fbm(x / 16, y / 16, 32, 32, 3) * 7;
    const ex = Math.min(sx % BW, BW - sx % BW), ey = Math.min(y % BH, BH - y % BH);
    return { id: row * 7 + col * 3, edge: Math.min(1, Math.max(0, (Math.min(ex, ey) - 1 - wob * 0.5) / 5)) };
  };
  const rough = (x, y) => Noise.fbm(x / 9, y / 9, 57, 57, 4);
  const wallMat = new T.MeshStandardMaterial({
    map: S.texture(S.pixels(512, 512, (x, y) => {
      const b = brick(x, y), n = rough(x, y), t = Noise.one(b.id * 3.3, 4.2, 999, 999);
      const k = 0.55 + n * 0.6, c = [74 + t * 34, 50 + t * 24, 43 + t * 18], m = [70, 67, 64];
      return c.map((v, i) => (v * b.edge + m[i] * (1 - b.edge)) * k);
    }), true, [4, 4]),
    normalMap: S.texture(S.bumps(512, 512, (x, y) => brick(x, y).edge * 1.2 + rough(x, y) * 0.9, 1.6), false, [4, 4]),
    roughness: 0.92, envMapIntensity: 0.6,
  });
  const wall = add(new T.PlaneGeometry(9, 9), wallMat, 0, 0, -0.32);
  wall.receiveShadow = true;

  /* Surround ring */
  const felt = S.texture(S.bumps(256, 256, (x, y) => Noise.fbm(x / 3, y / 3, 85, 85, 3), 1.4), false, [6, 6]);
  const ring = add(new T.TorusGeometry(1.52, 0.17, 24, 96), new T.MeshPhysicalMaterial({ color: '#141418', roughness: 0.6, clearcoat: 0.35, clearcoatRoughness: 0.45, normalMap: felt, normalScale: new T.Vector2(0.5, 0.5) }), 0, 0, -0.2);
  ring.castShadow = ring.receiveShadow = true;

  /* Board: sisal fibres, so the surface looks like tight bristles */
  const N = 1024, R = 1.36, U = N / 2 / R;
  const face = S.canvas(N, N, (g) => {
    g.translate(N / 2, N / 2);
    g.fillStyle = '#0d0d10'; g.beginPath(); g.arc(0, 0, N / 2, 0, 7); g.fill();
    const seg = (r1, r2, a, c) => { g.fillStyle = c; g.beginPath(); g.arc(0, 0, r2 * U, a - Math.PI / 20, a + Math.PI / 20); g.arc(0, 0, r1 * U, a + Math.PI / 20, a - Math.PI / 20, true); g.fill(); };
    D.ORDER.forEach((n, i) => {
      const a = i / 20 * Math.PI * 2 - Math.PI / 2, odd = i % 2;
      seg(D.OUTER, D.D1, a, odd ? '#dcc79a' : '#17171b');
      seg(D.T1, D.T2, a, odd ? '#0c6b41' : '#b3182a');
      seg(D.D1, D.D2, a, odd ? '#0c6b41' : '#b3182a');
    });
    g.fillStyle = '#0c6b41'; g.beginPath(); g.arc(0, 0, D.OUTER * U, 0, 7); g.fill();
    g.fillStyle = '#b3182a'; g.beginPath(); g.arc(0, 0, D.BULL * U, 0, 7); g.fill();
    // Fibres and old dart holes
    g.globalCompositeOperation = 'overlay';
    g.drawImage(S.pixels(512, 512, (x, y) => { const v = 70 + Noise.one(x / 1.5, y / 1.5, 341, 341) * 80 + Noise.fbm(x / 40, y / 40, 12, 12, 3) * 60; return [v, v, v]; }), -N / 2, -N / 2, N, N);
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 420; i++) {
      const a = Noise.one(i * 1.3, 9, 9999, 99) * 25, r = Math.sqrt(Noise.one(i * 2.1, 31, 9999, 99)) * U * (i % 3 ? 0.66 : 1);
      g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 1.4, 0, 7); g.fill();
    }
    g.fillStyle = '#eceef2'; g.font = '800 62px ui-rounded, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    D.ORDER.forEach((n, i) => { const a = i / 20 * Math.PI * 2 - Math.PI / 2; g.fillText(String(n), Math.cos(a) * 1.175 * U, Math.sin(a) * 1.175 * U + 3); });
  });
  const boardMat = new T.MeshStandardMaterial({
    map: S.texture(face), roughness: 0.88, envMapIntensity: 0.7,
    normalMap: S.texture(S.bumps(512, 512, (x, y) => Noise.one(x / 1.6, y / 1.6, 320, 320), 0.9), false), normalScale: new T.Vector2(0.55, 0.55),
  });
  const side = new T.MeshStandardMaterial({ color: '#0b0b0d', roughness: 0.7 });
  const body = add(new T.CylinderGeometry(R, R, 0.24, 96, 1, true).rotateX(Math.PI / 2), side, 0, 0, -0.12);
  body.castShadow = true;
  const front = add(new T.CircleGeometry(R, 96), boardMat);
  front.receiveShadow = true;

  /* Wire: real metal, so the lamps run along it */
  const wire = new T.MeshStandardMaterial({ color: '#dfe3ea', metalness: 1, roughness: 0.22, envMapIntensity: 1.5 });
  for (const r of [D.BULL, D.OUTER, D.T1, D.T2, D.D1, D.D2]) { const w = add(new T.TorusGeometry(r, 0.0065, 6, r < 0.2 ? 40 : 110), wire, 0, 0, 0.006); w.castShadow = true; }
  const spoke = new T.CylinderGeometry(0.0055, 0.0055, 1 - D.OUTER, 6);
  const spokes = new T.InstancedMesh(spoke, wire, 20), o = new T.Object3D();
  for (let i = 0; i < 20; i++) { const a = (i + 0.5) / 20 * Math.PI * 2, m = (1 + D.OUTER) / 2; o.position.set(Math.sin(a) * m, Math.cos(a) * m, 0.006); o.rotation.z = -a; o.updateMatrix(); spokes.setMatrixAt(i, o.matrix); }
  spokes.castShadow = true;
  scene.add(spokes);

  /* Oak shelf for the darts that are left */
  const oak = (x, y) => Noise.fbm(x / 60, y / 5, 9, 52, 4);
  const shelf = add(new T.BoxGeometry(1.7, 0.16, 0.5), new T.MeshPhysicalMaterial({
    map: S.texture(S.pixels(512, 256, (x, y) => { const n = oak(x, y), v = 0.6 + n * 0.6 - Math.pow(Math.abs(Math.sin(n * 22)), 8) * 0.16; return [150 * v, 94 * v, 52 * v]; })),
    normalMap: S.texture(S.bumps(512, 256, oak, 3), false), roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.25,
  }), 0, -1.98, 0.02);
  shelf.castShadow = shelf.receiveShadow = true;
  { const ad = S.brand(0.78); ad.position.set(0, -1.98, 0.273); scene.add(ad); } // the sponsor

  /* Darts: knurled tungsten, steel tip, dark stem, flights in the player's colour */
  const knurl = S.texture(S.bumps(128, 128, (x, y) => Math.max(Math.abs(Math.sin((x + y) / 128 * Math.PI * 12)), Math.abs(Math.sin((x - y) / 128 * Math.PI * 12))), 2.2), false, [2, 3]);
  const tungsten = new T.MeshStandardMaterial({ color: '#d3d6dd', metalness: 0.9, roughness: 0.34, normalMap: knurl, normalScale: new T.Vector2(0.7, 0.7), envMapIntensity: 3 });
  const steel = new T.MeshStandardMaterial({ color: '#e8ebf0', metalness: 1, roughness: 0.14, envMapIntensity: 1.6 });
  const stem = new T.MeshPhysicalMaterial({ color: '#111116', roughness: 0.3, clearcoat: 1 });
  const lathe = (pts) => new T.LatheGeometry(pts.map(([r, z]) => new T.Vector2(r, z)), 18).rotateX(Math.PI / 2); // points along +z
  const tipG = lathe([[0, 0], [0.008, 0.05], [0.0105, 0.19]]);
  const barrelG = lathe([[0.0105, 0.18], [0.024, 0.2], [0.031, 0.25], [0.031, 0.44], [0.027, 0.5], [0.019, 0.52]]);
  const bandG = lathe([[0.0312, 0.3], [0.0335, 0.303], [0.0335, 0.318], [0.0312, 0.321]]);
  const stemG = lathe([[0.017, 0.51], [0.013, 0.56], [0.012, 0.75], [0.015, 0.79], [0, 0.8]]);
  const wing = new T.Shape();
  wing.moveTo(0, 0.66); wing.lineTo(0.05, 0.7); wing.quadraticCurveTo(0.145, 0.77, 0.145, 0.84); wing.lineTo(0.13, 0.97); wing.lineTo(0, 0.93); wing.closePath();
  const wingG = new T.ShapeGeometry(wing, 8).rotateX(Math.PI / 2).scale(1, -1, 1);
  { const u = wingG.attributes.uv, p = wingG.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / 0.15, (p.getZ(i) - 0.66) / 0.31); }
  const wings = {};
  const wingMat = (hex) => {
    if (wings[hex]) return wings[hex];
    const pic = S.canvas(128, 256, (g, W, H) => {
      g.fillStyle = hex; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,.92)'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(0, 60 + i * 60); g.lineTo(W, 20 + i * 60); g.lineTo(W, 36 + i * 60); g.lineTo(0, 76 + i * 60); g.fill(); }
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, 10, H);
    });
    return (wings[hex] = new T.MeshPhysicalMaterial({ map: S.texture(pic), roughness: 0.35, clearcoat: 0.7, side: T.DoubleSide }));
  };
  const darts = Array.from({ length: 3 }, () => {
    const d = new T.Group(), spin = new T.Group();
    d.add(spin);
    for (const [geo, mat] of [[tipG, steel], [barrelG, tungsten], [bandG, steel], [stemG, stem]]) add(geo, mat, 0, 0, 0, spin).castShadow = true;
    d.wings = [0, 1, 2, 3].map((i) => { const w = add(wingG, wingMat('#d32f3f'), 0, 0, 0, spin); w.rotation.z = i * Math.PI / 2 + Math.PI / 4; w.castShadow = true; return w; });
    d.spin = spin;
    scene.add(d);
    return d;
  });

  /* Sight */
  const sight = new T.Group();
  const line = (mat, r, w) => { const m = new T.Mesh(new T.RingGeometry(r - w, r + w, 40), mat); m.renderOrder = 20; sight.add(m); return m; };
  const flat = (color) => new T.MeshBasicMaterial({ color, depthTest: false, transparent: true, toneMapped: false });
  line(flat('#ffffff'), 0.105, 0.017);
  const tint = line(flat('#d32f3f'), 0.105, 0.0085);
  line(flat('#ffffff'), 0.012, 0.012);
  scene.add(sight);

  /* A warm lamp above and a cool one from the side */
  const key = new T.SpotLight('#ffe0b4', 88, 0, 0.5, 0.75, 1.7);
  key.position.set(-1.7, 3.5, 4.2); key.target.position.set(0, -0.15, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01;
  key.shadow.camera.near = 2; key.shadow.camera.far = 9;
  const cool = new T.SpotLight('#86a9ff', 20, 0, 0.6, 1, 1.7);
  cool.position.set(3.6, -0.4, 3.4); cool.target.position.set(0, 0, 0);
  const fill = new T.DirectionalLight('#ffeedd', 0.7);
  fill.position.set(0.6, 1.4, 6);
  scene.add(key, key.target, cool, cool.target, fill);
  scene.environmentIntensity = 0.55;
  return { kind: 'pub', scene, camera, darts, sight, tint, wingMat };
}

App.register({
  id: 'darts', name: 'Darts', counts: [2, 4], computer: true,
  icon: '<svg viewBox="0 0 100 76"><circle cx="42" cy="38" r="33" fill="#22265c"/><circle cx="42" cy="38" r="25" fill="#f6dca6"/><circle cx="42" cy="38" r="17" fill="#d32f3f"/><circle cx="42" cy="38" r="10" fill="#f6dca6"/><circle cx="42" cy="38" r="4.5" fill="#0f7f55"/><path d="M43 37l28-17" stroke="#22265c" stroke-width="4" stroke-linecap="round"/><path d="M70 21l6-13 7 6 9 1-9 11z" fill="#2360cf" stroke="#22265c" stroke-width="2.5" stroke-linejoin="round"/></svg>',
  rules: [
    'Hold the board to aim. The sight sits above your finger and moves a little.',
    'Let go to throw. You get three darts each turn.',
    'Your points come off your score. The first to reach exactly zero wins.',
    'If you go below zero, that turn does not count.',
  ],
  options: [{ key: 'from', label: 'Start from', def: 101, choices: [[101, '101'], [201, '201'], [301, '301']] }],
  start(ctx) {
    ctx.turn(ctx.round % ctx.count);
    Stage3D.prepare(ctx, 'pub', buildDarts, (T, view) => playDarts(ctx, T, view));
  },
});

function playDarts(ctx, T, view) {
  const left = Array(ctx.count).fill(ctx.opts.from);
  let turn = ctx.round % ctx.count, thrown = 0, before = 0, sight = null, mode = 'aim', clock = 0;
  const fly = [null, null, null]; // each thrown dart: where it goes and how far it is
  Sfx.room('pub', ['whoosh', 'thunk', 'kerb', 'wire', 'cheer']);
  const el = Stage3D.open(ctx, view, 'Dartboard', 'dartroom');
  ctx.stage.append(el, h('p.on-color', null, 'Hold to aim, let go to throw.'));
  const board = new T.Plane(new T.Vector3(0, 0, 1), 0), look = { x: 0, y: 0 };
  view.resize = (aspect) => { view.dist = Math.max(7.6, 6.15 / aspect); };
  view.dist = 7.6;

  // The hand shakes more the longer you wait.
  const aim = () => {
    const a = 0.055 + Math.min(0.083, (clock - sight.t) * 0.017);
    return [sight.x + Math.sin(clock * 3.1 + sight.p) * a, sight.y + Math.cos(clock * 4.3 + sight.p * 2) * a];
  };
  view.frame = (dt) => {
    clock += dt;
    let busy = false;
    view.sight.visible = !!sight;
    let tx = 0, ty = 0;
    if (sight) { const [x, y] = aim(); view.sight.position.set(x, y, 0.04); tx = x * 0.16; ty = y * 0.1; busy = true; }
    view.darts.forEach((d, i) => {
      const f = fly[i];
      if (!f) { // waiting on the shelf
        d.position.set((i - 1) * 0.42 - 0.38, -1.865, 0.12); d.rotation.set(0, Math.PI / 2, 0); d.spin.rotation.z = 0.4; d.scale.setScalar(0.82);
        return;
      }
      if (f.t < 1) {
        busy = true;
        f.t = Math.min(1, f.t + dt / 0.24);
        const k = f.t, sx = f.x * 0.3 + 0.35, sy = -1.5, sz = 5.4;
        d.position.set(sx + (f.x - sx) * k, sy + (f.y - sy) * k + Math.sin(k * Math.PI) * 0.42, sz + (-0.05 - sz) * k);
        d.rotation.set((1 - k) * 0.3 + f.up * k, (1 - k) * -0.06 + f.yaw * k, 0);
        d.spin.rotation.z = k * 7;
        if (f.t === 1) land(f);
      } else { // stuck in the board, still shaking
        f.after += dt;
        const shake = Math.exp(-f.after * 9) * Math.sin(f.after * 70) * 0.07;
        d.position.set(f.x, f.y, -0.05);
        d.rotation.set(f.up + shake, f.yaw + shake * 0.5, 0);
        if (f.after < 0.7) busy = true;
      }
      d.scale.setScalar(1.15);
    });
    const ease = 1 - Math.exp(-dt * 6);
    look.x += (tx - look.x) * ease; look.y += (ty - look.y) * ease;
    if (Math.hypot(tx - look.x, ty - look.y) > 0.002) busy = true;
    view.camera.position.set(look.x, -0.2 + look.y, view.dist);
    view.camera.lookAt(0, -0.33, 0);
    return busy;
  };

  const move = (e) => {
    const b = el.getBoundingClientRect();
    const p = view.touch({ clientX: e.clientX, clientY: e.clientY - b.height * 0.14 }, board);
    if (p) { sight.x = Math.max(-1.7, Math.min(1.7, p.x)); sight.y = Math.max(-1.7, Math.min(1.7, p.y)); }
  };
  el.addEventListener('pointerdown', (e) => {
    if (mode !== 'aim' || sight || fly.some((f) => f && f.t < 1)) return;
    el.setPointerCapture(e.pointerId);
    sight = { id: e.pointerId, t: clock, p: Math.random() * 6, x: 0, y: 0 };
    move(e);
    view.wake();
  });
  el.addEventListener('pointermove', (e) => { if (sight?.id === e.pointerId) move(e); });
  el.addEventListener('pointercancel', () => { sight = null; });
  el.addEventListener('pointerup', (e) => {
    if (sight?.id === e.pointerId) letGo();
  });
  function letGo() {
    const [x, y] = aim();
    sight = null;
    fly[thrown++] = { x: x + (Math.random() - 0.5) * 0.04, y: y + (Math.random() - 0.5) * 0.04, yaw: (Math.random() - 0.5) * 0.5, up: -0.36 - Math.random() * 0.14, t: 0, after: 0 };
    Sfx.play('whoosh', 0.4, { vary: 0.12 });
    view.wake();
  }
  function robot(skill) {
    const off = Bots.MISS.darts[skill], [x, y] = Bots.darts(left[turn], skill), tx = x + Bots.miss(off), ty = y + Bots.miss(off);
    sight = { id: 'computer', t: clock, p: Math.random() * 6, x: 0, y: 0 };
    view.wake();
    ctx.glide(650, (f) => { sight.x = tx * f; sight.y = ty * f; }, () => ctx.later(letGo, 150 + rand(300)));
  }

  function begin() {
    fly.fill(null); thrown = 0; before = left[turn]; mode = 'aim';
    const hex = ctx.players[turn].hex;
    view.tint.material.color.set(hex);
    view.darts.forEach((d) => d.wings.forEach((w) => { w.material = view.wingMat(hex); }));
    ctx.turn(turn); ctx.scores(left);
    ctx.status(`${ctx.players[turn].name} needs ${left[turn]}`);
    view.wake();
    ctx.bot(turn, robot);
  }
  function land(f) {
    const res = DartBoard.score(f.x, -f.y);
    const off = Math.hypot(f.x, f.y), wire = Math.min(...[DartBoard.BULL, DartBoard.OUTER, DartBoard.T1, DartBoard.T2, DartBoard.D1, DartBoard.D2].map((r) => Math.abs(off - r)));
    if (off < 1.36) Sfx.play('thunk', 0.9, { pan: f.x / 4, vary: 0.08 }); else Sfx.play('kerb', 0.8);
    if (wire < 0.018) Sfx.play('wire', 0.35);
    if (res.points >= 50) Sfx.play('cheer', 0.5, { vary: 0 });
    left[turn] -= res.points;
    if (left[turn] === 0) {
      mode = 'over';
      ctx.scores(left);
      ctx.status(`${res.text}. Zero!`);
      return ctx.finish({ winners: [turn], note: `Finished with ${res.text.replace('! 50', '')}.`, delay: 1200 });
    }
    if (left[turn] < 0) {
      left[turn] = before;
      mode = 'wait';
      Sound.bad();
      ctx.scores(left);
      ctx.status(`${res.text}. Too many! Back to ${before}`);
    } else {
      ctx.scores(left);
      ctx.status(`${res.text}. ${left[turn]} left`);
      if (thrown < 3) { ctx.bot(turn, robot); return; }
      mode = 'wait';
    }
    ctx.later(() => { turn = (turn + 1) % ctx.count; begin(); }, 1900);
  }
  begin();
}
