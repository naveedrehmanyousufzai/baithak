'use strict';
/* Board units are millimetres on a real 740 mm carrom board. Coins, striker and
   pockets are about a fifth larger than real ones so they are easy to see on a phone. */
const CarromPhysics = {
  SIZE: 740, COIN: 19, STRIKER: 25, POCKET: 31, LINE: 618, REACH: 206,
  MAX_SPEED: 2700, DRAG: 760, STEP: 1 / 600,

  layout() {
    const c = this.SIZE / 2, gap = this.COIN * 2 + 0.5;
    const coins = [{ kind: 'queen', x: c, y: c }];
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      coins.push({ kind: i % 2 ? 'dark' : 'light', x: c + Math.cos(a) * gap, y: c + Math.sin(a) * gap });
    }
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      const d = i % 2 ? gap * Math.sqrt(3) : gap * 2;
      coins.push({ kind: i % 2 ? 'dark' : 'light', x: c + Math.cos(a) * d, y: c + Math.sin(a) * d });
    }
    return coins.map((b) => ({ ...b, vx: 0, vy: 0, r: this.COIN, m: 1 }));
  },

  /** Move everything by one small step. onPocket(body), onKnock(speed, 'side' for the edge). */
  step(bodies, onPocket, onKnock) {
    const { SIZE, POCKET, DRAG, STEP } = this;
    for (const b of bodies) {
      const v = Math.hypot(b.vx, b.vy);
      if (!v) continue;
      const k = Math.max(0, v - DRAG * STEP) / v;
      b.vx *= k; b.vy *= k;
      b.x += b.vx * STEP; b.y += b.vy * STEP;
    }
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 0.01, nx = dx / d, ny = dy / d;
        const total = a.m + b.m, push = min - d;
        a.x -= nx * push * b.m / total; a.y -= ny * push * b.m / total;
        b.x += nx * push * a.m / total; b.y += ny * push * a.m / total;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) continue;
        const p = 1.92 * rel / total;
        a.vx -= p * b.m * nx; a.vy -= p * b.m * ny;
        b.vx += p * a.m * nx; b.vy += p * a.m * ny;
        onKnock?.(rel);
      }
    }
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i];
      const px = b.x < SIZE / 2 ? POCKET : SIZE - POCKET, py = b.y < SIZE / 2 ? POCKET : SIZE - POCKET;
      if (Math.hypot(b.x - px, b.y - py) < POCKET * 0.92) {
        bodies.splice(i, 1);
        onPocket(b);
        continue;
      }
      for (const [p, v] of [['x', 'vx'], ['y', 'vy']]) {
        if (b[p] < b.r) { b[p] = b.r; if (b[v] < 0) { onKnock?.(-b[v] * 0.5, 'side'); b[v] *= -0.72; } }
        if (b[p] > SIZE - b.r) { b[p] = SIZE - b.r; if (b[v] > 0) { onKnock?.(b[v] * 0.5, 'side'); b[v] *= -0.72; } }
      }
    }
  },
  moving: (bodies) => bodies.some((b) => b.vx || b.vy),
  free(bodies, x, y, r) { return !bodies.some((b) => Math.hypot(b.x - x, b.y - y) < b.r + r + 0.2); },
  /** Closest free spot to the middle, for coins that go back on the board. */
  spot(bodies, r) {
    const c = this.SIZE / 2;
    for (let d = 0; d < 340; d += 4) {
      const n = Math.max(1, Math.ceil(d * 6.3 / 8));
      for (let i = 0; i < n; i++) {
        const x = c + Math.cos(i / n * 6.2832) * d, y = c + Math.sin(i / n * 6.2832) * d;
        if (this.free(bodies, x, y, r)) return { x, y };
      }
    }
    return { x: c, y: c };
  },
};

/**
 * What a finished shot means. Pure rules, no drawing.
 * st: { left: [light, dark], queen: 'board' | 'pending' | 0 | 1 }
 * shot: { light, dark, queen, striker } = what went into the pockets
 * Returns { st, back: kinds that return to the board, again, winner, msg }
 */
function carromRules(st, me, shot) {
  const foe = 1 - me, kinds = ['light', 'dark'];
  const left = [...st.left], back = [];
  let queen = st.queen, again = false, msg = '';
  const mine = shot[kinds[me]];
  const before = 9 - left[me];
  left[0] -= shot.light; left[1] -= shot.dark;
  const giveBack = (team, n = 1) => { for (let i = 0; i < n; i++) { back.push(kinds[team]); left[team]++; } };

  if (shot.striker) {
    giveBack(me, mine + (before > 0 ? 1 : 0));
    if (shot.queen || queen === 'pending') { back.push('queen'); queen = 'board'; }
    msg = back.length ? 'Foul: the striker fell in. Coins go back.' : 'Foul: the striker fell in.';
  } else {
    if (shot.queen) {
      if (mine) { queen = me; msg = 'Queen covered!'; } else if (before > 0) { queen = 'pending'; msg = 'Queen! Now pocket your own coin to keep it'; } else { back.push('queen'); msg = 'Pocket one of your own coins before the Queen'; }
    } else if (queen === 'pending') {
      if (mine) { queen = me; msg = 'Queen covered!'; } else { back.push('queen'); queen = 'board'; msg = 'Queen not covered. It goes back'; }
    }
    again = mine > 0 || queen === 'pending';
    if (!msg && mine) msg = 'Good shot! Go again';
    else if (!msg && shot[kinds[foe]]) msg = 'That was their coin';
  }
  let winner = null;
  const taken = queen === 0 || queen === 1;
  for (const t of [me, foe]) {
    if (left[t] > 0 || winner !== null) continue;
    if (taken) winner = t;
    else {
      giveBack(t);
      if (t === me) again = false;
      msg = 'The Queen must go before the last coin';
    }
  }
  return { st: { left, queen }, back, again, winner, msg };
}

/** The board in 3D. One unit is 100 mm, with the middle of the board at 0, 0. */
function buildCarrom(T) {
  const S = Stage3D, P = CarromPhysics, U = 0.01, H = P.SIZE * U / 2, scene = new T.Scene();
  const X = (x) => (x - P.SIZE / 2) * U;
  scene.background = new T.Color('#160d09');
  const camera = new T.PerspectiveCamera(30, 0.9, 0.5, 80);
  const table = new T.Group(); // everything that turns to face the next player
  scene.add(table);
  const add = (geo, mat, x = 0, y = 0, z = 0, to = table) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m); return m; };

  /* Playing surface: pale ply under lacquer, with real holes for the pockets */
  const N = 1480, k = N / P.SIZE;
  const face = S.canvas(N, N, (b) => {
    b.drawImage(S.pixels(740, 740, (x, y) => {
      const n = Noise.fbm(x / 150 + 3, y / 7, 16, 128, 5), ring = Math.pow(Math.abs(Math.sin(n * 17 + x / 260)), 10), g = Noise.one(x / 2.4, y / 1.2, 400, 700), v = 0.86 + n * 0.2 - ring * 0.07 + g * 0.04;
      return [222 * v, 164 * v, 96 * v - ring * 6];
    }), 0, 0, N, N);
    b.scale(k, k);
    const Z = P.SIZE, ink = '#20130c', red = '#b3202c';
    b.lineWidth = 2; b.strokeStyle = ink;
    for (const [r, w] of [[104, 2.4], [98, 1]]) { b.lineWidth = w; b.beginPath(); b.arc(Z / 2, Z / 2, r, 0, 7); b.stroke(); }
    for (let i = 0; i < 8; i++) { // star in the middle
      b.save(); b.translate(Z / 2, Z / 2); b.rotate(i * Math.PI / 4);
      b.fillStyle = i % 2 ? '#d99a2b' : red; b.beginPath(); b.moveTo(0, -22); b.lineTo(13, -52); b.lineTo(0, -92); b.lineTo(-13, -52); b.fill(); b.lineWidth = 1; b.stroke();
      b.restore();
    }
    b.fillStyle = red; b.beginPath(); b.arc(Z / 2, Z / 2, P.COIN + 1, 0, 7); b.fill(); b.lineWidth = 2; b.stroke();
    for (let q = 0; q < 4; q++) {
      b.save(); b.translate(Z / 2, Z / 2); b.rotate(q * Math.PI / 2); b.translate(-Z / 2, -Z / 2);
      b.strokeStyle = ink;
      for (const [dy, w] of [[-20, 1.6], [20, 4]]) { b.lineWidth = w; b.beginPath(); b.moveTo(Z / 2 - P.REACH, P.LINE + dy); b.lineTo(Z / 2 + P.REACH, P.LINE + dy); b.stroke(); }
      for (const x of [-1, 1]) { b.fillStyle = red; b.lineWidth = 1.6; b.beginPath(); b.arc(Z / 2 + x * P.REACH, P.LINE, 20, 0, 7); b.fill(); b.stroke(); b.beginPath(); b.arc(Z / 2 + x * P.REACH, P.LINE, 14, 0, 7); b.stroke(); }
      b.lineWidth = 2; b.beginPath(); b.moveTo(Z - 78, Z - 78); b.lineTo(Z - 205, Z - 205); b.stroke();
      b.beginPath(); b.arc(Z - 205, Z - 205, 17, -0.35, Math.PI / 2 + 0.35 + Math.PI * 1.3); b.stroke();
      b.fillStyle = ink; b.beginPath(); b.moveTo(Z - 78, Z - 78); b.lineTo(Z - 96, Z - 86); b.lineTo(Z - 86, Z - 96); b.fill();
      b.restore();
    }
  });
  const sheet = new T.Shape();
  sheet.moveTo(-H, -H); sheet.lineTo(H, -H); sheet.lineTo(H, H); sheet.lineTo(-H, H); sheet.closePath();
  const PR = P.POCKET * U, pc = H - PR;
  for (const x of [-1, 1]) for (const y of [-1, 1]) { const c = new T.Shape(); c.absarc(x * pc, y * pc, PR, 0, Math.PI * 2, true); sheet.holes.push(c); }
  const top = new T.ShapeGeometry(sheet, 40);
  { const u = top.attributes.uv, p = top.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / (2 * H) + 0.5, p.getY(i) / (2 * H) + 0.5); }
  const lacquer = new T.MeshPhysicalMaterial({ map: S.texture(face), roughness: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.34, envMapIntensity: 0.5 });
  add(top.rotateX(-Math.PI / 2), lacquer).castShadow = false;
  const well = new T.MeshStandardMaterial({ color: '#1a1210', roughness: 0.9, side: T.DoubleSide });
  const net = S.texture(S.canvas(256, 128, (g) => { g.fillStyle = '#100b0a'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#cfc4ae'; g.lineWidth = 4; for (let i = -8; i < 24; i++) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16 + 128, 128); g.moveTo(i * 16 + 128, 0); g.lineTo(i * 16, 128); g.stroke(); } }));
  const netMat = new T.MeshStandardMaterial({ map: net, roughness: 0.9, side: T.BackSide });
  const lip = new T.MeshStandardMaterial({ color: '#ffc764', metalness: 1, roughness: 0.25, envMapIntensity: 1.4 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    add(new T.CylinderGeometry(PR, PR, 0.12, 40, 1, true), well, x * pc, -0.06, z * pc).castShadow = false;
    add(new T.CylinderGeometry(PR, PR * 0.8, 0.6, 32, 1, true), netMat, x * pc, -0.42, z * pc).castShadow = false;
    add(new T.CircleGeometry(PR * 0.85, 24).rotateX(-Math.PI / 2), well, x * pc, -0.7, z * pc).castShadow = false;
    add(new T.TorusGeometry(PR, 0.012, 8, 48).rotateX(Math.PI / 2), lip, x * pc, 0.002, z * pc).castShadow = false;
  }

  /* Frame: rosewood with rounded edges */
  const rose = S.wood([112, 46, 30], { gloss: 0.35, coat: 1 }), FW = 0.62, FH = 0.34;
  const edge = new T.Shape(), rr = 0.09;
  edge.moveTo(0, -0.28); edge.lineTo(0, FH - rr); edge.quadraticCurveTo(0, FH, rr, FH); edge.lineTo(FW - rr, FH); edge.quadraticCurveTo(FW, FH, FW, FH - rr); edge.lineTo(FW, -0.28); edge.closePath();
  const pts = edge.getPoints(8), L = H + FW, pos = [], uv = [], idx = [];
  pts.forEach((q, i) => { for (const s of [-1, 1]) { pos.push(s * (H + q.x), q.y, H + q.x); uv.push(s * 0.5 + 0.5, i / pts.length * 1.6); } if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } });
  const rail = new T.BufferGeometry();
  rail.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); rail.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); rail.setIndex(idx); rail.computeVertexNormals();
  rose.side = T.DoubleSide;
  for (let q = 0; q < 4; q++) add(rail, rose).rotation.y = q * Math.PI / 2;

  /* The table under it: dark cloth */
  const cloth = new T.MeshStandardMaterial({
    map: S.texture(S.pixels(256, 256, (x, y) => { const w = 0.75 + 0.25 * Math.sin(x * 1.57) * Math.sin(y * 1.57), n = Noise.fbm(x / 40, y / 40, 6, 6, 3), v = w * (0.7 + n * 0.6); return [38 * v, 62 * v, 70 * v]; }), true, [9, 9]), roughness: 0.95,
  });
  const under = add(new T.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), cloth, 0, -0.3, 0, scene); under.castShadow = false;

  /* Coins and striker, turned on a lathe */
  const lathe = (r, h, grooves) => {
    const p = [[0, 0], [r * 0.93, 0], [r, h * 0.22], [r, h * 0.78], [r * 0.93, h]];
    for (const g of grooves) p.push([r * (g + 0.05), h], [r * (g + 0.02), h * 0.88], [r * (g - 0.02), h * 0.88], [r * (g - 0.05), h]);
    p.push([0, h]);
    const g = new T.LatheGeometry(p.map(([a, b]) => new T.Vector2(a, b)), 44).toNonIndexed();
    g.computeVertexNormals();
    // Smooth around the rim, sharp at the grooves: point the normals outwards from the middle.
    const n = g.attributes.normal, q = g.attributes.position;
    for (let i = 0; i < n.count; i++) { const l = Math.hypot(n.getX(i), n.getZ(i)), d = Math.hypot(q.getX(i), q.getZ(i)); if (l > 1e-3 && d > 1e-3) { const s = Math.sign(n.getX(i) * q.getX(i) + n.getZ(i) * q.getZ(i)) || 1; n.setXYZ(i, q.getX(i) / d * l * s, n.getY(i), q.getZ(i) / d * l * s); } }
    return g;
  };
  const CH = 0.13, SH = 0.15, coinGeo = lathe(P.COIN * U, CH, [0.72, 0.4]), strikerGeo = lathe(P.STRIKER * U, SH, [0.8, 0.5, 0.2]);
  const turned = (rgb, rough) => new T.MeshPhysicalMaterial({ map: S.texture(S.pixels(128, 64, (x, y) => { const n = Noise.fbm(x / 20, y / 3, 6, 21, 3), v = 0.8 + n * 0.4; return rgb.map((c) => c * v); })), roughness: rough, clearcoat: 0.55, clearcoatRoughness: 0.2 });
  const mats = { light: turned([255, 246, 226], 0.45), dark: turned([44, 34, 34], 0.4), queen: turned([206, 30, 44], 0.38) };
  const strikerMat = new T.MeshPhysicalMaterial({ color: '#f6efdc', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.04 });
  const pool = { light: [], dark: [], queen: [] };
  for (const [kind, n] of [['light', 9], ['dark', 9], ['queen', 1]]) for (let i = 0; i < n; i++) pool[kind].push(add(coinGeo, mats[kind]));
  const striker = add(strikerGeo, strikerMat, 0, 0, 0, scene);

  /* Aiming guide */
  const flat = (color) => new T.MeshBasicMaterial({ color, toneMapped: false, transparent: true, depthWrite: false });
  const dotMat = flat('#ffffff'), guide = new T.Group(); scene.add(guide);
  const dots = Array.from({ length: 26 }, () => { const m = new T.Mesh(new T.CircleGeometry(0.042, 14).rotateX(-Math.PI / 2), dotMat); guide.add(m); return m; });
  const ghost = new T.Mesh(new T.RingGeometry(P.STRIKER * U - 0.035, P.STRIKER * U, 44).rotateX(-Math.PI / 2), dotMat); guide.add(ghost);
  const path = new T.Mesh(new T.PlaneGeometry(0.05, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5), flat('#ffffff')); guide.add(path);

  /* The hand that flicks. The arm is worked out from where the wrist must be. */
  const hand = Body3D.hand(T, -1, 9.2), arm = Body3D.arm(T, '#d32f3f', 0.72, 10);
  scene.add(hand, arm);

  const key = new T.SpotLight('#ffe9cd', 430, 0, 0.55, 0.8, 1.9);
  key.position.set(-4.5, 11, -5); key.target.position.set(0, 0, 0.4); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.camera.near = 4; key.shadow.camera.far = 24;
  const cool = new T.DirectionalLight('#9fbaff', 0.5); cool.position.set(6, 6, 5);
  scene.add(key, key.target, cool);
  scene.environmentIntensity = 0.6;
  const look = new T.Vector3(0, 0, 0.25), dir = new T.Vector3(0, 2.2, 1).normalize(), R = L + 0.05;
  return { kind: 'pub', scene, camera, table, pool, striker, strikerMat, guide, dots, dotMat, ghost, path, hand, arm, X, U, CH, resize: () => S.fit(camera, look, dir, [[-R, 0.3, -R], [R, 0.3, -R], [-R, 0.3, R], [R, 0.3, R]], 0.985) };
}

App.register({
  id: 'carrom', name: 'Carrom', counts: [2, 4], teams: true,
  icon: '<svg viewBox="0 0 76 76"><rect x="3" y="3" width="70" height="70" rx="8" fill="#f6dca6" stroke="#22265c" stroke-width="6"/><g fill="#22265c"><circle cx="12" cy="12" r="5"/><circle cx="64" cy="12" r="5"/><circle cx="12" cy="64" r="5"/><circle cx="64" cy="64" r="5"/></g><g stroke="#22265c" stroke-width="2"><circle cx="38" cy="30" r="6" fill="#d32f3f"/><circle cx="26" cy="34" r="6" fill="#fff"/><circle cx="50" cy="24" r="6" fill="#22265c"/><circle cx="48" cy="38" r="6" fill="#fff"/><circle cx="33" cy="19" r="6" fill="#22265c"/><circle cx="38" cy="57" r="7.5" fill="#ffb81c"/></g></svg>',
  rules: [
    'Slide the striker along your line. Then pull back on the board and let go to shoot.',
    'Pocket your own colour to play again. The board turns to face the next player.',
    'After your first coin you can take the red Queen. Pocket your own coin right after to keep it.',
    'If the striker falls in, one of your coins goes back.',
    'Pocket all nine of your coins to win. The Queen must go first.',
  ],
  start(ctx) { Stage3D.prepare(ctx, 'carrom', buildCarrom, (T, view) => playCarrom(ctx, T, view)); },
});

function playCarrom(ctx, T, view) {
  const P = CarromPhysics, S = P.SIZE, { X, U } = view;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let bodies = P.layout();
  let st = { left: [9, 9], queen: 'board' };
  let turn = ctx.round % ctx.count;
  let mode = 'aim'; // aim, flick, roll, turn, over
  let shot = null, aim = null, lastKnock = 0, clock = 0, bank = 0, turning = null, flick = null, finger = 0.25, away = 1, face = [0, -1];
  let falling = []; // coins on their way into a pocket, only for show
  const striker = { kind: 'striker', x: S / 2, y: P.LINE, vx: 0, vy: 0, r: P.STRIKER, m: 2.2 };
  const team = (i) => i % 2;
  Sfx.room('pub', ['clack', 'cushion', 'pocket', 'slide', 'cheer']);
  let hiss = null;
  ctx.onCleanup(() => hiss?.stop());

  const el = Stage3D.open(ctx, view, 'Carrom board', 'table3d');
  const knob = h('i');
  const slide = h('div.slide', { role: 'slider', tabIndex: 0, 'aria-label': 'Striker position', 'aria-valuemin': '-100', 'aria-valuemax': '100', 'aria-valuenow': '0' }, knob);
  ctx.stage.append(el, slide, h('p.on-color', null, 'Slide to place the striker, then pull back on the board and let go.'));
  const floor = new T.Plane(new T.Vector3(0, 1, 0), 0), wrist = new T.Vector3(), shoulder = new T.Vector3(), dir = new T.Vector3(), palm = new T.Vector3(), pole = new T.Vector3(1, 0.4, 0.2);

  view.frame = (dt) => {
    clock += dt;
    let busy = false;
    if (flick) {
      busy = true;
      flick.t += dt;
      finger = flick.from * Math.max(0, 1 - flick.t / 0.055);
      if (flick.t > 0.045 && !flick.done) { flick.done = true; launch(flick); }
      if (flick.t > 0.3) flick = null;
    } else { const want = aim ? 0.28 + aim.power * 0.5 : 0.25; finger += (want - finger) * Math.min(1, dt * 14); if (Math.abs(want - finger) > 0.01) busy = true; }
    if (mode === 'roll') {
      busy = true;
      bank += dt;
      while (bank >= P.STEP) {
        bank -= P.STEP;
        P.step(bodies, (b) => { shot[b.kind]++; falling.push({ ...b, t: 0, dx: b.vx, dy: b.vy }); Sfx.play('pocket', 0.85, { pan: X(b.x) / 6 }); }, (v, side) => {
          if (v < 40 || clock - lastKnock < 0.022) return;
          lastKnock = clock; Sfx.play(side ? 'cushion' : 'clack', Math.min(1, 0.08 + v / 1500), { vary: 0.09 });
        });
      }
      const top = bodies.reduce((m, b) => Math.max(m, Math.hypot(b.vx, b.vy)), 0);
      hiss?.set(Math.min(0.22, top / 7000), 0.8 + top / 6000);
      if (!P.moving(bodies)) { hiss?.stop(); hiss = null; settle(); }
    }
    if (turning) {
      busy = true;
      turning.t += dt;
      const f = Math.min(1, turning.t / 0.75), s = f * f * (3 - 2 * f);
      view.table.rotation.y = turning.angle * (1 - s);
      if (f === 1) { turning = null; view.table.rotation.y = 0; ready(); }
    } else view.table.rotation.y = 0;

    const used = { light: 0, dark: 0, queen: 0 };
    for (const list of Object.values(view.pool)) for (const m of list) m.visible = false;
    view.striker.visible = false;
    const put = (b) => {
      if (b.kind === 'striker') { view.striker.visible = true; view.striker.position.set(X(b.x), 0.002, X(b.y)); view.striker.rotation.set(0, 0, 0); return view.striker; }
      const m = view.pool[b.kind][used[b.kind]++];
      if (!m) return null;
      m.visible = true; m.position.set(X(b.x), 0.002, X(b.y)); m.rotation.set(0, (b.x * 7 + b.y * 3) % 6.3, 0);
      return m;
    };
    bodies.forEach(put);
    falling = falling.filter((b) => (b.t += dt) < 0.32);
    for (const b of falling) {
      busy = true;
      const m = put(b), s = b.t / 0.32, px = b.x < S / 2 ? P.POCKET : S - P.POCKET, py = b.y < S / 2 ? P.POCKET : S - P.POCKET;
      if (!m) continue;
      m.position.set(X(b.x + (px - b.x) * Math.min(1, s * 2)), -s * s * 0.62, X(b.y + (py - b.y) * Math.min(1, s * 2)));
      m.rotation.set(Math.sign(b.dy) * s * 1.3, 0, -Math.sign(b.dx) * s * 1.3);
    }
    if (mode === 'aim' || (mode === 'flick')) {
      put(striker);
      view.strikerMat.color.set(P.free(bodies, striker.x, striker.y, striker.r) ? '#f6efdc' : '#8b8fae');
    }
    view.guide.visible = mode === 'aim' && !!aim?.power;
    if (view.guide.visible) showAim();

    /* Hand: behind the striker, finger towards the shot. It leaves when the coins move. */
    const here = mode === 'aim' || mode === 'flick' || (flick && flick.done) ? 0 : 1;
    away += (here - away) * Math.min(1, dt * (here ? 5 : 8));
    if (Math.abs(here - away) > 0.004) busy = true;
    if (aim?.power) face = [aim.ux, aim.uy];
    const reach = 1.98 + 0.05 * finger;
    dir.set(face[0], -0.2, face[1]).normalize();
    wrist.set(X(striker.x) - face[0] * reach + 0.24 * -face[1], 0.6 + away * 1.6, X(striker.y) - face[1] * reach + 0.24 * face[0] + away * 3.4);
    view.hand.position.copy(wrist); Body3D.aim(T, view.hand, dir, palm.set(0, -1, 0));
    view.hand.pose([0.55 + finger * 0.25, finger, 0.62, 0.74, 0.82], 0.35, 0.75);
    shoulder.set(wrist.x + 1.3, 2.6 + away, wrist.z + 5.2);
    view.arm.reach(shoulder, wrist, pole);
    view.hand.visible = view.arm.visible = away < 0.97;
    return busy || !!aim;
  };

  function showAim() {
    const { ux, uy, power } = aim;
    let t = Infinity, coin = null; // the first thing the striker would touch
    for (const b of bodies) {
      const dx = b.x - striker.x, dy = b.y - striker.y;
      const along = dx * ux + dy * uy, off2 = dx * dx + dy * dy - along * along, rr = (b.r + striker.r) ** 2;
      if (along <= 0 || off2 >= rr) continue;
      const d = along - Math.sqrt(rr - off2);
      if (d < t) { t = d; coin = b; }
    }
    const wall = Math.min(
      ux > 0 ? (S - striker.r - striker.x) / ux : ux < 0 ? (striker.r - striker.x) / ux : Infinity,
      uy < 0 ? (striker.r - striker.y) / uy : Infinity);
    if (wall < t) { t = wall; coin = null; }
    const ex = striker.x + ux * t, ey = striker.y + uy * t, y = 0.012;
    view.dotMat.color.set(power > 0.75 ? '#d3142a' : power > 0.4 ? '#c25a00' : '#0b6b46');
    view.dots.forEach((d, i) => { const f = striker.r + 14 + i * 24; d.visible = f < t - striker.r * 0.6; d.position.set(X(striker.x + ux * f), y, X(striker.y + uy * f)); });
    view.ghost.position.set(X(ex), y, X(ey));
    view.path.visible = !!coin;
    if (coin) {
      const nx = coin.x - ex, ny = coin.y - ey, d = Math.hypot(nx, ny);
      view.path.position.set(X(coin.x + nx / d * coin.r), y, X(coin.y + ny / d * coin.r)); view.path.rotation.y = Math.atan2(-nx, -ny); view.path.scale.z = 0.5 + power * 0.5;
      view.path.material.color.copy(view.dotMat.color);
    }
  }

  /* Placing the striker */
  function setX(x) {
    striker.x = Math.max(S / 2 - P.REACH, Math.min(S / 2 + P.REACH, x));
    const f = (striker.x - S / 2) / P.REACH;
    knob.style.left = `calc(50% + ${f} * (50% - 28px))`;
    slide.setAttribute('aria-valuenow', String(Math.round(f * 100)));
    view.wake();
  }
  function settleStriker() {
    if (P.free(bodies, striker.x, striker.y, striker.r)) return;
    for (let d = 2; d <= P.REACH * 2; d += 2) {
      for (const x of [striker.x - d, striker.x + d]) {
        if (Math.abs(x - S / 2) <= P.REACH && P.free(bodies, x, striker.y, striker.r)) return setX(x);
      }
    }
  }
  const slideTo = (e) => {
    const r = slide.getBoundingClientRect();
    setX(S / 2 + ((e.clientX - r.left - r.width / 2) / (r.width / 2 - 28)) * P.REACH);
  };
  let sliding = false;
  slide.addEventListener('pointerdown', (e) => { if (mode !== 'aim') return; sliding = true; slide.setPointerCapture(e.pointerId); slideTo(e); });
  slide.addEventListener('pointermove', (e) => { if (sliding && mode === 'aim') slideTo(e); });
  for (const ev of ['pointerup', 'pointercancel']) slide.addEventListener(ev, () => { if (sliding) { sliding = false; if (mode === 'aim') settleStriker(); } });
  slide.addEventListener('keydown', (e) => {
    if (mode !== 'aim' || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    setX(striker.x + (e.key === 'ArrowLeft' ? -8 : 8));
    settleStriker();
  });

  /* Pull back and let go */
  el.addEventListener('pointerdown', (e) => {
    if (mode !== 'aim' || sliding || aim) return;
    const p = view.touch(e, floor);
    if (!p) return;
    el.setPointerCapture(e.pointerId);
    aim = { id: e.pointerId, x: p.x, z: p.z, power: 0 };
    face = [0, -1];
    view.wake();
  });
  el.addEventListener('pointermove', (e) => {
    if (!aim || e.pointerId !== aim.id) return;
    const p = view.touch(e, floor);
    if (!p) return;
    const dx = (aim.x - p.x) / U, dy = (aim.z - p.z) / U, d = Math.hypot(dx, dy), usable = d > 26 && dy / d < -0.05; // only forwards
    aim.power = usable ? Math.min(1, (d - 26) / 270) : 0;
    if (usable) { aim.ux = dx / d; aim.uy = dy / d; }
  });
  el.addEventListener('pointerup', (e) => {
    if (!aim || e.pointerId !== aim.id) return;
    const a = aim;
    aim = null;
    if (a.power <= 0.02) return;
    settleStriker();
    face = [a.ux, a.uy];
    mode = 'flick'; flick = { ...a, from: finger, t: 0, done: false };
    slide.classList.add('off');
    view.wake();
  });
  el.addEventListener('pointercancel', () => { aim = null; });

  function launch({ ux, uy, power }) {
    const v = P.MAX_SPEED * (0.12 + 0.88 * power);
    bodies.push({ ...striker, vx: ux * v, vy: uy * v });
    shot = { light: 0, dark: 0, queen: 0, striker: 0 };
    mode = 'roll'; bank = 0;
    Sfx.play('clack', 0.3 + power * 0.4, { rate: 0.75 });
    hiss = Sfx.loop('slide');
  }

  function settle() {
    bodies = bodies.filter((b) => b.kind !== 'striker');
    const res = carromRules(st, team(turn), shot);
    st = res.st;
    for (const kind of res.back) bodies.push({ kind, ...P.spot(bodies, P.COIN), vx: 0, vy: 0, r: P.COIN, m: 1 });
    showScores();
    if (res.winner !== null) {
      mode = 'over';
      const points = st.left[1 - res.winner] + (st.queen === res.winner ? 3 : 0);
      ctx.status('Board finished!');
      ctx.finish({
        winners: ctx.players.filter((p) => team(p.i) === res.winner).map((p) => p.i),
        note: `Won by ${points} ${points === 1 ? 'point' : 'points'}${st.queen === res.winner ? ', with the Queen' : ''}.`,
      });
      return;
    }
    if (res.again) { if (shot.queen) Sfx.play('cheer', 0.4, { vary: 0 }); return ready(res.msg); }
    if (res.msg) ctx.status(res.msg);
    mode = 'turn';
    ctx.later(nextPlayer, res.msg ? 1500 : 450);
  }

  /** Turn the whole board so the next player is always at the bottom. */
  function nextPlayer() {
    turn = (turn + 1) % ctx.count;
    const angle = ctx.count === 2 ? Math.PI : Math.PI / 2, c = S / 2;
    for (const b of bodies) {
      const dx = b.x - c, dy = b.y - c;
      if (ctx.count === 2) { b.x = c - dx; b.y = c - dy; } else { b.x = c - dy; b.y = c + dx; }
    }
    ctx.turn(turn);
    ctx.status(`${ctx.players[turn].name}'s turn`);
    if (reduce) return ready();
    turning = { t: 0, angle };
    view.wake();
  }

  function showScores() {
    ctx.scores(ctx.players.map((p) => `${9 - st.left[team(p.i)]}/9${st.queen === team(p.i) ? ' Q' : ''}`));
  }
  function ready(msg) {
    mode = 'aim'; face = [0, -1];
    slide.classList.remove('off');
    view.arm.paint(Body3D.sleeve(ctx.players[turn].hex, 0.72));
    ctx.turn(turn);
    const mine = team(turn) === 0 ? 'white' : 'dark';
    ctx.status(msg || `${ctx.players[turn].name}, pocket the ${mine} coins`);
    setX(S / 2);
    settleStriker();
    view.wake();
  }
  showScores();
  ready();
  // Used by the automatic tests only.
  ctx.match.debug = { get bodies() { return bodies; }, get mode() { return mode; }, get st() { return st; }, set st(v) { st = v; }, set bodies(v) { bodies = v; } };
}
