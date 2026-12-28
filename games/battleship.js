'use strict';
(() => {
  /* The fleets and rules are worked out on an 8 by 8 grid, then shown in 3D. */
  const N = 8, SHIPS = [4, 3, 3, 2, 2];
  const cellsOf = (b) => Array.from({ length: b.len }, (_, i) => (b.down ? [b.x, b.y + i] : [b.x + i, b.y]));
  const inside = (b) => b.x >= 0 && b.y >= 0 && (b.down ? b.x < N && b.y + b.len <= N : b.y < N && b.x + b.len <= N);
  function clash(b, fleet) {
    const mine = new Set(cellsOf(b).map(String));
    return fleet.some((o) => o !== b && cellsOf(o).some((c) => mine.has(String(c))));
  }
  function randomFleet() {
    const fleet = [];
    for (const len of SHIPS) {
      let b;
      do { b = { len, x: rand(N), y: rand(N), down: Math.random() < 0.5, hits: 0 }; } while (!inside(b) || clash(b, fleet));
      fleet.push(b);
    }
    return fleet;
  }
  const C = 40;
  function sea(cls = '') {
    const el = s('svg', { viewBox: `0 0 ${N * C} ${N * C}`, class: `sea ${cls}`, role: 'img', 'aria-label': 'Sea grid' });
    for (let i = 1; i < N; i++) {
      el.append(s('path', { d: `M${i * C} 0V${N * C}M0 ${i * C}H${N * C}`, stroke: '#fff', 'stroke-width': 2.5 }));
    }
    return el;
  }
  function hull(b, fill) {
    return s('rect', {
      x: b.x * C + 5, y: b.y * C + 5, rx: 14, fill,
      width: (b.down ? 1 : b.len) * C - 10, height: (b.down ? b.len : 1) * C - 10,
    });
  }
  function mark(x, y, hit) {
    return hit
      ? s('path', { d: `M${x * C + 12} ${y * C + 12}l16 16m0 -16l-16 16`, stroke: '#fff', 'stroke-width': 6, 'stroke-linecap': 'round' })
      : s('circle', { cx: (x + 0.5) * C, cy: (y + 0.5) * C, r: 6, fill: '#2360cf' });
  }
  function drawShots(el, fleet, shots, showAll) {
    for (const b of fleet) if (showAll || b.hits === b.len) el.append(hull(b, b.hits === b.len ? '#d32f3f' : '#22265c'));
    for (const [k, hit] of shots) {
      const [x, y] = k.split(',').map(Number);
      if (hit) el.append(s('rect', { x: x * C + 5, y: y * C + 5, width: C - 10, height: C - 10, rx: 10, fill: '#d32f3f' }));
      el.append(mark(x, y, hit));
    }
    return el;
  }

  /** The sea in 3D. One square of the grid is 1 unit. The middle of the grid is at 0, 0. */
  function buildSea(T) {
    const S = Stage3D, scene = new T.Scene(), HALF = N / 2;
    const camera = new T.PerspectiveCamera(32, 0.7, 0.1, 220);
    const add = (geo, mat, x = 0, y = 0, z = 0, to = scene) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
    const step = (a, b2, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b2 - a))); return k * k * (3 - 2 * k); };
    scene.add(S.sky([206, 224, 238], [66, 122, 196]));
    scene.background = new T.Color('#9fc2dc');

    /* Splat-mapped islands: sand at the water, grass above it, rock on top, dark wet sand below */
    const area = [-15, -19, 30, 32], ISLES = [[-5.6, -8.0, 3.0, 1.9], [6.0, -8.9, 3.4, 2.5], [0.2, -14.5, 5.2, 3.2], [4.7, 7.3, 2.1, 0.9], [-4.9, 7.6, 2.3, 1.0]];
    const land = (x, z) => {
      let y = -1.15;
      const n = Noise.fbm(x / 2.6 + 30, z / 2.6 + 30, 64, 64, 5);
      for (const [ix, iz, r, h2] of ISLES) { const d = Math.hypot(x - ix, (z - iz) * 1.25) / r + (n - 0.5) * 0.75; y = Math.max(y, -1.15 + (1.15 + h2 * (0.45 + n)) * step(1.25, 0.15, d)); }
      const inGrid = Math.max(Math.abs(x), Math.abs(z)) - HALF; // keep the grid itself deep
      return inGrid < 0.7 ? Math.min(y, -0.5 - (0.7 - inGrid) * 0.4) : y;
    };
    const ground = S.splat({
      area, res: 512, bump: 0.05,
      layers: [{ pixel: S.ground.sand, size: 1.5, rough: 0.95 }, { pixel: S.ground.rough, size: 1.6, rough: 0.95 }, { pixel: S.ground.rock, size: 2.2, rough: 0.9 }, { pixel: S.ground.dirt, size: 2, rough: 0.7 }],
      weight: (u, v) => {
        const x = area[0] + u * area[2], z = area[1] + v * area[3], y = land(x, z), n = (Noise.fbm(x + 11, z + 11, 64, 64, 4) - 0.5) * 0.5;
        const slope = Math.hypot(land(x + 0.15, z) - y, land(x, z + 0.15) - y) / 0.15, wet = step(0.02, -0.3, y + n * 0.3), grass = step(0.22, 0.42, y + n) * (1 - step(0.9, 1.4, slope)), rock = Math.max(step(1.5, 2.1, y + n), step(0.9, 1.4, slope) * step(0.1, 0.3, y));
        return [(1 - wet) * (1 - Math.max(grass, rock)), grass * (1 - rock), rock, wet];
      },
    });
    scene.add(S.terrain(ground, area, 130, 138).shape(land));
    scene.add(S.blades(2600, () => { const [ix, iz, r] = ISLES[Math.floor(Math.random() * 5)], a = Math.random() * 7, d = Math.sqrt(Math.random()) * r, x = ix + Math.cos(a) * d, z = iz + Math.sin(a) * d, y = land(x, z); return y > 0.35 ? [x, y, z, 0.1 + Math.random() * 0.2] : null; }, 0.014));
    // Palms and bushes, as rounded leaf clumps
    const leaf = new T.MeshStandardMaterial({ map: S.texture(S.pixels(128, 128, (x, y) => { const c = S.ground.rough(x, y); return [c[0] * 0.8, c[1], c[2] * 0.8]; }), true, [2, 2]), normalMap: S.texture(S.bumps(128, 128, (x, y) => Noise.fbm(x / 8, y / 8, 16, 16, 3), 6), false, [2, 2]), roughness: 0.9 });
    const clump = new T.SphereGeometry(1, 16, 12);
    { const p = clump.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.72 + Noise.fbm(p.getX(i) * 2 + 20, p.getY(i) * 2 + p.getZ(i) * 3 + 20, 64, 64, 3) * 0.6; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.85, p.getZ(i) * k); } clump.computeVertexNormals(); }
    const trees = new T.InstancedMesh(clump, leaf, 70), o = new T.Object3D();
    let made = 0;
    for (let i = 0; i < 400 && made < 70; i++) { const r = (k) => Noise.one(i * 5.1 + k * 3.3, k * 7.7, 9999, 9999), [ix, iz, rad] = ISLES[i % 5], x = ix + (r(1) - 0.5) * rad * 1.7, z = iz + (r(2) - 0.5) * rad * 1.5, y = land(x, z); if (y < 0.5) continue; const s = 0.2 + r(3) * 0.26; o.position.set(x, y + s * 0.4, z); o.rotation.y = r(4) * 6; o.scale.setScalar(s); o.updateMatrix(); trees.setMatrixAt(made++, o.matrix); }
    trees.count = made; trees.castShadow = true; trees.frustumCulled = false; scene.add(trees);

    const water = S.water('#0b4a70', 0.34, 0.76), sheet = new T.Mesh(new T.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), water);
    sheet.receiveShadow = true; sheet.renderOrder = 1; scene.add(sheet);

    /* Grid drawn on the water */
    const N2 = 1024, grid = S.canvas(N2, N2, (g) => { g.clearRect(0, 0, N2, N2); g.strokeStyle = 'rgba(255,255,255,.62)'; g.lineWidth = 5; for (let i = 0; i <= N; i++) { const p = 3 + i * (N2 - 6) / N; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, N2); g.moveTo(0, p); g.lineTo(N2, p); g.stroke(); } });
    const lines = new T.Mesh(new T.PlaneGeometry(N, N).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: S.texture(grid), transparent: true, depthWrite: false }));
    lines.position.y = 0.012; lines.renderOrder = 2; scene.add(lines);
    const pick = new T.Mesh(new T.RingGeometry(0.3, 0.42, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffd23e', toneMapped: false, transparent: true, depthWrite: false }));
    pick.scale.setScalar(1.28); pick.position.y = 0.03; pick.renderOrder = 3; pick.visible = false; scene.add(pick);

    /* The sponsor's board on a raft beyond the grid */
    { const ad = S.brand(4.4, { plate: '#121318' }); ad.position.set(0, 0.42, -HALF - 1.5); ad.rotation.x = -0.75; ad.castShadow = true; scene.add(ad);
      add(new T.BoxGeometry(4.6, 0.14, 0.9), S.wood([150, 104, 64], { gloss: 0.7, coat: 0 }), 0, 0.05, -HALF - 1.55); }

    /* Ships: a shaped hull, deck planks, bridge, funnels and guns */
    const paint = S.canvas(256, 128, (g) => {
      g.drawImage(S.pixels(256, 128, (x, y) => { const n = Noise.fbm(x / 16, y / 26, 16, 5, 4), rust = Math.max(0, Noise.fbm(x / 5, y / 34 + 5, 51, 4, 3) - 0.62) * 1.6, v = 0.82 + n * 0.32; return [140 * v + rust * 60, 150 * v - rust * 30, 160 * v - rust * 70]; }), 0, 0);
      g.fillStyle = '#17181c'; g.fillRect(0, 62, 256, 14); g.fillStyle = '#7e2420'; g.fillRect(0, 76, 256, 52);
    });
    const steel = new T.MeshStandardMaterial({ map: S.texture(paint, true, [1, 1]), roughness: 0.55, metalness: 0.25, side: T.DoubleSide }), grey = new T.MeshStandardMaterial({ color: '#a9b2bb', roughness: 0.5, metalness: 0.3 }), dark = new T.MeshStandardMaterial({ color: '#23262d', roughness: 0.6, metalness: 0.3 }), pane = new T.MeshStandardMaterial({ color: '#16222e', roughness: 0.1, metalness: 0.6 });
    const deck = new T.MeshStandardMaterial({ map: S.texture(S.pixels(128, 256, (x, y) => { const n = Noise.fbm(x / 3, y / 40, 43, 7, 3), k = (x % 10 < 1 ? 0.62 : 1) * (0.75 + n * 0.4); return [156 * k, 122 * k, 84 * k]; })), roughness: 0.85 });
    const raft = new T.MeshStandardMaterial({ color: '#e8e4d8', roughness: 0.6 });
    /** A ship `len` squares long with its bow towards minus z. */
    const ship = (len, live) => {
      const g = new T.Group(), L = len - 0.22, W = 0.2 + len * 0.022, M = 30, pos = [], uv = [], idx = [], dp = [], du = [], di = [];
      const wide = (t) => W * (t < 0.12 ? 0.72 + 0.28 * Math.sqrt(t / 0.12) : t < 0.55 ? 1 : Math.pow(Math.max(0, 1 - ((t - 0.55) / 0.45) ** 2.1), 0.8)), high = (t) => 0.2 + 0.09 * t ** 3 + 0.02 * (1 - t) ** 3;
      for (let i = 0; i <= M; i++) {
        const t = i / M, z = L / 2 - t * L, w = Math.max(0.004, wide(t)), y = high(t), rake = t ** 4 * 0.09;
        for (const s of [-1, 1]) for (const [k, yy, q, v] of [[1, y, 0, 1], [0.9, 0.02, rake * 0.8, 0.5], [0.55, -0.14, rake * 1.6, 0]]) { pos.push(s * w * k, yy, z + q); uv.push(t * len * 0.5, v); }
        dp.push(-w * 0.97, y - 0.012, z, w * 0.97, y - 0.012, z); du.push(0, t * len * 0.6, 1, t * len * 0.6);
        if (i) { const a2 = (i - 1) * 6, c = i * 6; for (const s of [0, 3]) for (const r of [0, 1]) idx.push(a2 + s + r, c + s + r, a2 + s + r + 1, a2 + s + r + 1, c + s + r, c + s + r + 1); const p = (i - 1) * 2; di.push(p, p + 1, p + 2, p + 2, p + 1, p + 3); }
      }
      idx.push(0, 1, 3, 3, 1, 4, 1, 2, 4, 4, 2, 5);
      const mk = (p, u, ix) => { const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(p, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); q.setIndex(ix); q.computeVertexNormals(); return q; };
      add(mk(pos, uv, idx), steel, 0, 0, 0, g); add(mk(dp, du, di), deck, 0, 0, 0, g);
      const gun = (z, y, turn, size = 1) => {
        const t = new T.Group(); t.position.set(0, y, z); t.rotation.y = turn; g.add(t);
        add(new T.CylinderGeometry(0.075, 0.085, 0.04, 20), dark, 0, 0.0, 0, t);
        add(new T.CylinderGeometry(0.066, 0.092, 0.075, 6, 1).rotateY(Math.PI / 6).scale(1, 1, 1.15), grey, 0, 0.055, 0, t);
        const tubes = new T.Group(); tubes.position.set(0, 0.062, -0.06); t.add(tubes);
        for (const x of [-0.032, 0.032]) { add(new T.CylinderGeometry(0.0095, 0.0145, 0.27, 12).rotateX(-Math.PI / 2), grey, x, 0, -0.13, tubes); add(new T.CylinderGeometry(0.0125, 0.0125, 0.03, 12).rotateX(-Math.PI / 2), dark, x, 0, -0.262, tubes); }
        t.scale.setScalar(size); t.tubes = tubes; return t;
      };
      const y = 0.2, guns = [gun(-L * 0.3, y + 0.02, 0)];
      if (len > 2) guns.push(gun(L * 0.36, y + 0.02, Math.PI));
      if (len > 3) guns.push(gun(-L * 0.185, y + 0.085, 0), gun(L * 0.25, y + 0.07, Math.PI, 0.9));
      if (len > 3) add(new T.CylinderGeometry(0.08, 0.09, 0.08, 18), grey, 0, y + 0.03, -L * 0.185, g);
      const box = (w, hh, d, x, yy, z, m = grey) => add(new T.BoxGeometry(w, hh, d), m, x, yy, z, g);
      const mid = len > 2 ? -0.05 * L : 0.02;
      box(W * 1.35, 0.1, L * 0.3, 0, y + 0.05, mid + 0.06); box(W * 1.05, 0.1, 0.24, 0, y + 0.15, mid - 0.04); box(W * 1.25, 0.05, 0.13, 0, y + 0.225, mid - 0.08); box(W * 1.27, 0.022, 0.125, 0, y + 0.228, mid - 0.088, pane); box(W * 0.8, 0.05, 0.1, 0, y + 0.27, mid - 0.06);
      add(new T.CylinderGeometry(0.008, 0.013, 0.34, 8), dark, 0, y + 0.44, mid - 0.03, g); box(0.2, 0.01, 0.01, 0, y + 0.5, mid - 0.03, dark); box(0.09, 0.05, 0.015, 0, y + 0.6, mid - 0.03, dark);
      for (let i = 0; i < (len > 2 ? 2 : 1); i++) { const z = mid + 0.17 + i * 0.2; add(new T.CylinderGeometry(0.044, 0.052, 0.2, 18).scale(1, 1, 1.3), grey, 0, y + 0.19, z, g).rotation.x = 0.1; add(new T.CylinderGeometry(0.046, 0.046, 0.035, 18).scale(1, 1, 1.3), dark, 0, y + 0.29, z + 0.01, g).rotation.x = 0.1; }
      for (const s of [-1, 1]) for (let i = 0; i < len; i++) add(new T.CapsuleGeometry(0.018, 0.07, 4, 8).rotateX(Math.PI / 2), raft, s * W * 0.82, y + 0.03, mid + 0.02 + i * 0.13, g);
      S.merge(g, live ? [guns[0]] : []);
      g.guns = guns; scene.add(g); g.visible = false;
      return g;
    };
    const wrecks = SHIPS.map(ship), own = ship(4, true);
    own.visible = true; own.position.set(0, 0, HALF + 2.75); own.scale.setScalar(1.4);

    /* Floats: white where a shot missed, red where it hit */
    const float = (color) => {
      const g = new T.LatheGeometry([[0, -0.08], [0.1, -0.07], [0.13, 0], [0.115, 0.05], [0.05, 0.085], [0.028, 0.24], [0, 0.25]].map(([a, b2]) => new T.Vector2(a, b2)), 22);
      const m = new T.InstancedMesh(g, new T.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.7 }), N * N); m.castShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); return m;
    };
    const missed = float('#f7f8fa'), struck = float('#e0202c');
    const shell = add(new T.CapsuleGeometry(0.03, 0.08, 6, 12), dark); shell.visible = false;
    const smoke = S.puffs(260), fire = S.puffs(140, true), spray = S.puffs(160); scene.add(smoke, spray, fire);
    const flash = new T.PointLight('#ffb063', 0, 9, 1.6); scene.add(flash);
    S.sun(scene, [-7, 9, 4], [0, 0, 0.6], 7.2, 3.6);
    scene.environmentIntensity = 0.75;
    const look = new T.Vector3(0, 0, 0.35), dir = new T.Vector3(0, 1.12, 1).normalize(), E = HALF + 0.12;
    const view = { kind: 'day', scene, camera, water, pick, wrecks, own, missed, struck, shell, smoke, fire, spray, flash, HALF, look, home: new T.Vector3(), resize() { S.fit(camera, look, dir, [[-E, 0, -E], [E, 0, -E], [-E, 0, E], [E, 0, E]], 0.985); view.home.copy(camera.position); } };
    return view;
  }

  App.register({
    id: 'battleship', name: 'Battleship', counts: [2], computer: true,
    icon: '<svg viewBox="0 0 110 76"><path d="M4 60c9 7 17 7 26 0 9 7 17 7 26 0 9 7 17 7 26 0 8 6 15 7 24 1v15H4z" fill="#2360cf"/><path d="M12 40h84l-12 20c-9 6-17 6-26 0-9 6-17 6-26 0-3 2-5 4-8 4z" fill="#22265c"/><path d="M34 40V26h32v14M44 26V12h12v14" fill="#d32f3f"/><path d="M66 32h22" stroke="#22265c" stroke-width="5" stroke-linecap="round"/></svg>',
    rules: [
      'The phone hides five ships for each player. Nobody can see them, so you can both watch the screen.',
      'On your turn, touch a square and let go to fire. A hit gives you another shot.',
      'After a miss, the other player goes. Nothing to press.',
      'First to sink all five ships wins.',
    ],
    start(ctx) { Stage3D.prepare(ctx, 'sea', buildSea, (T, view) => playSea(ctx, T, view)); },
  });

  function playSea(ctx, T, view) {
    // targets[p] is the sea that player p fires at.
    const targets = [0, 1].map(() => ({ fleet: randomFleet(), shots: new Map() }));
    const left = (p) => targets[p].fleet.filter((b) => b.hits < b.len).length;
    let turn = ctx.round % 2, busy = false, clock = 0, press = null, shot = null, tilt = 0, tiltTo = 0, swap = null, flash = 0, gull = 6, fumes = 0;
    const HALF = view.HALF, X = (c) => c - HALF + 0.5;
    Sfx.room('open', ['cannon', 'blast', 'shell', 'sink', 'sea', 'gull', 'cheer']);
    const waves = Sfx.loop('sea');
    waves.set(0.3);
    ctx.onCleanup(() => waves.stop(0.3));
    const el = Stage3D.open(ctx, view, 'Sea grid', 'sea3d');
    const small = h('div'), info = h('p.on-color');
    ctx.stage.append(el, h('div.sea-row', null, small, info));
    const floor = new T.Plane(new T.Vector3(0, 1, 0), 0), o = new T.Object3D(), from = new T.Vector3(), to = new T.Vector3(), v = new T.Vector3(), up = new T.Vector3(0, 1, 0), aim = new T.Vector3();
    const gun = view.own.guns[0], r = (a) => (Math.random() - 0.5) * a;
    [view.smoke, view.fire, view.spray].forEach((p) => p.clear());

    /* What is on the sea: floats, and ships that have been sunk */
    function lay() {
      const { fleet, shots } = targets[turn];
      let a = 0, b = 0;
      const sunk = new Set(fleet.filter((s2) => s2.hits === s2.len).flatMap((s2) => cellsOf(s2).map(String)));
      for (const [key, hit] of shots) {
        if (sunk.has(key)) continue;
        const [x, y] = key.split(',').map(Number);
        o.position.set(X(x), Math.sin(clock * 1.6 + x * 2 + y) * 0.018, X(y)); o.rotation.set(Math.sin(clock * 1.3 + x) * 0.1, 0, Math.sin(clock * 1.1 + y * 2) * 0.1); o.scale.setScalar(1); o.updateMatrix();
        if (hit) view.struck.setMatrixAt(b++, o.matrix); else view.missed.setMatrixAt(a++, o.matrix);
      }
      view.missed.count = a; view.struck.count = b;
      view.missed.instanceMatrix.needsUpdate = view.struck.instanceMatrix.needsUpdate = true;
      fleet.forEach((s2, i) => {
        const w = view.wrecks[i], gone = s2.hits === s2.len;
        w.visible = gone;
        if (!gone) { s2.since = null; return; }
        s2.since ??= clock;
        const f = Math.min(1, (clock - s2.since) / 2.2), k = f * f * (3 - 2 * f), bob = Math.sin(clock * 1.1 + i);
        w.position.set(X(s2.x + (s2.down ? 0 : (s2.len - 1) / 2)), -0.02 - 0.1 * k + bob * 0.01, X(s2.y + (s2.down ? (s2.len - 1) / 2 : 0)));
        w.rotation.set(0, s2.down ? 0 : Math.PI / 2, 0); w.rotateX(-0.045 * k); w.rotateZ((i % 2 ? 1 : -1) * 0.34 * k + bob * 0.012);
      });
    }
    /** Fire and smoke over every square that was hit. */
    function burn(dt) {
      fumes += dt;
      if (fumes < 0.11) return;
      fumes = 0;
      const lit = [...targets[turn].shots].filter(([, hit]) => hit);
      for (let n = 0; n < Math.min(3, lit.length); n++) {
        const [x, y] = lit[Math.floor(Math.random() * lit.length)][0].split(',').map(Number), at = [X(x) + r(0.2), 0.16, X(y) + r(0.2)];
        view.smoke.puff({ at, v: [0.16 + r(0.1), 0.5, r(0.1)], life: 2.1, from: 0.14, to: 0.75, color: [0.13, 0.13, 0.14], alpha: 0.6 });
        view.fire.puff({ at, v: [0.04, 0.42, 0], life: 0.55, from: 0.27, to: 0.06, color: [2.2, 0.75, 0.16], alpha: 0.9 });
      }
    }

    view.frame = (dt) => {
      clock += dt;
      view.water.flow(clock * 1.6);
      if ((gull -= dt) < 0) { gull = 9 + Math.random() * 14; Sfx.play('gull', 0.16, { pan: r(1.6) }); }
      lay(); burn(dt);

      /* The turret turns and lifts by itself to reach the chosen square */
      if (press || shot) aim.set(X((press || shot).x), 0, X((press || shot).y));
      gun.getWorldPosition(from);
      const yaw = Math.atan2(-(aim.x - from.x), -(aim.z - from.z)), lift = 0.2 + Math.hypot(aim.x - from.x, aim.z - from.z) * 0.035, e = 1 - Math.exp(-dt * 11);
      gun.rotation.y += (yaw - gun.rotation.y) * e; gun.tubes.rotation.x += (lift - gun.tubes.rotation.x) * e;
      view.own.position.y = Math.sin(clock * 0.9) * 0.02 - 0.02; view.own.rotation.z = Math.sin(clock * 0.7) * 0.012;
      gun.tubes.position.z = -0.06 + Math.max(0, 0.07 - (shot && shot.t > 0 ? shot.t * 0.2 : 9));

      view.pick.visible = !!press;
      if (press) { view.pick.position.x = X(press.x); view.pick.position.z = X(press.y); view.pick.material.color.set(targets[turn].shots.has(`${press.x},${press.y}`) ? '#9aa3ad' : '#ffd23e'); }
      if (shot) {
        const was = shot.t;
        shot.t += dt;
        if (was <= 0 && shot.t > 0) boom();
        if (shot.t > 0) {
          const f = Math.min(1, shot.t / 0.72);
          v.copy(view.shell.position);
          view.shell.position.lerpVectors(shot.from, to.set(X(shot.x), 0.05, X(shot.y)), f); view.shell.position.y += Math.sin(f * Math.PI) * 2.3;
          view.shell.quaternion.setFromUnitVectors(up, v.subVectors(view.shell.position, v).normalize());
          view.shell.visible = f < 1;
          if (f < 1) view.smoke.puff({ at: view.shell.position.toArray(), life: 0.4, from: 0.06, to: 0.16, color: [0.85, 0.86, 0.88], alpha: 0.35 });
          else { const s2 = shot; shot = null; land(s2.x, s2.y); }
        }
      }
      flash *= Math.exp(-dt * 9); view.flash.intensity = flash;
      view.smoke.step(dt, view.camera); view.fire.step(dt, view.camera); view.spray.step(dt, view.camera);

      /* Between turns the view lifts to the sky and comes down on the other sea */
      tilt += (tiltTo - tilt) * (1 - Math.exp(-dt * 7));
      if (swap && tilt > 0.9) { const then = swap; swap = null; tiltTo = 0; then(); }
      view.camera.position.copy(view.home); view.camera.position.y += r(0.02) * flash / 30;
      view.camera.lookAt(v.copy(view.look).setY(tilt * 17).setZ(view.look.z - tilt * 14));
      return true;
    };
    function boom() {
      gun.tubes.children[1].getWorldPosition(from);
      shot.from = from.clone();
      view.shell.position.copy(from);
      v.set(X(shot.x), 0, X(shot.y)).sub(from).setY(0).normalize();
      for (let i = 0; i < 9; i++) { const k = 0.5 + Math.random() * 1.6; view.smoke.puff({ at: from.toArray(), v: [v.x * k + r(0.4), 0.3 + r(0.4), v.z * k + r(0.4)], life: 0.9 + Math.random() * 0.6, from: 0.15, to: 0.7, drag: 2.5, color: [0.72, 0.71, 0.7], alpha: 0.6 }); }
      for (let i = 0; i < 4; i++) view.fire.puff({ at: from.toArray(), v: [v.x * i * 0.6, 0.1, v.z * i * 0.6], life: 0.16, from: 0.5, to: 0.2, color: [3, 1.5, 0.5] });
      view.flash.position.copy(from).setY(0.8); flash = 30;
      Sfx.play('cannon', 0.75);
    }
    function burst(x, y, hit) {
      const at = [X(x), 0.08, X(y)];
      for (let i = 0; i < 34; i++) { const a = Math.random() * 6.3, k = Math.random() * 0.75; view.spray.puff({ at, v: [Math.cos(a) * k, 1.5 + Math.random() * (hit ? 1.6 : 3.1), Math.sin(a) * k], life: 0.75 + Math.random() * 0.6, from: 0.1, to: 0.34, pull: 5.4, color: [0.93, 0.97, 1], alpha: 0.75 }); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.3; view.spray.puff({ at: [at[0], 0.03, at[2]], v: [Math.cos(a) * 0.7, 0.05, Math.sin(a) * 0.7], life: 1.1, from: 0.2, to: 0.65, drag: 1.5, color: [0.95, 0.98, 1], alpha: 0.5 }); }
      if (!hit) return;
      for (let i = 0; i < 20; i++) { const a = Math.random() * 6.3, k = Math.random() * 1.2; view.fire.puff({ at, v: [Math.cos(a) * k, 0.5 + Math.random() * 1.9, Math.sin(a) * k], life: 0.3 + Math.random() * 0.45, from: 0.5, to: 0.15, drag: 2, color: [3.2, 1.2 + r(0.6), 0.28] }); }
      for (let i = 0; i < 18; i++) view.smoke.puff({ at, v: [r(1.1), 0.5 + Math.random() * 1.3, r(1.1)], life: 1.2 + Math.random(), from: 0.25, to: 1.05, drag: 1.4, color: [0.14, 0.13, 0.13], alpha: 0.75 });
      view.flash.position.set(at[0], 0.7, at[2]); flash = 45;
    }

    function board() {
      const foe = 1 - turn;
      small.replaceChildren(drawShots(sea('small'), targets[foe].fleet, targets[foe].shots, false));
      info.textContent = `${ctx.players[foe].name}'s shots so far. Ships left to sink: ${ctx.players[turn].name} ${left(turn)}, ${ctx.players[foe].name} ${left(foe)}.`;
      ctx.scores([0, 1].map((p) => `${5 - left(p)}/5`));
    }
    function begin() {
      busy = false;
      ctx.turn(turn);
      ctx.ask(turn, `${ctx.players[turn].name}, tap to fire`);
      board();
      view.wake();
      robot();
    }

    /* Touch a square and let go */
    const cell = (e) => {
      const p = view.touch(e, floor);
      if (!p) return null;
      const x = Math.floor(p.x + HALF), y = Math.floor(p.z + HALF);
      return x < 0 || y < 0 || x >= N || y >= N ? null : { x, y };
    };
    let id = null;
    el.addEventListener('pointerdown', (e) => { if (busy || id !== null) return; id = e.pointerId; el.setPointerCapture(id); press = cell(e); });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id) press = cell(e); });
    el.addEventListener('pointercancel', () => { id = null; press = null; });
    el.addEventListener('pointerup', (e) => { if (e.pointerId !== id) return; id = null; const c = press; press = null; if (c) shoot(c.x, c.y); });

    function shoot(x, y) {
      if (busy || targets[turn].shots.has(`${x},${y}`)) return;
      busy = true;
      shot = { x, y, t: -0.16 }; // a moment for the turret to turn
      ctx.status('');
    }
    /** The computer picks a square the same way a person has to: it only knows its own shots. */
    function robot() {
      ctx.bot(turn, (skill) => {
        const { fleet, shots } = targets[turn], sunk = fleet.filter((b) => b.hits === b.len);
        const [x, y] = Bots.sea(N, shots, new Set(sunk.flatMap((b) => cellsOf(b).map(String))), fleet.filter((b) => b.hits < b.len).map((b) => b.len), skill);
        press = { x, y };
        ctx.later(() => { press = null; shoot(x, y); }, 550);
      }, 500);
    }
    function land(x, y) {
      const { fleet, shots } = targets[turn], pan = X(x) / 6;
      const ship = fleet.find((b) => cellsOf(b).some(([a, c]) => a === x && c === y));
      shots.set(`${x},${y}`, !!ship);
      burst(x, y, !!ship);
      if (!ship) {
        Sfx.play('shell', 0.8, { pan });
        ctx.status('Miss');
        ctx.later(() => {
          tiltTo = 1;
          swap = () => { turn = 1 - turn; [view.smoke, view.fire, view.spray].forEach((p) => p.clear()); begin(); };
        }, 950);
        return;
      }
      ship.hits++;
      const sunk = ship.hits === ship.len;
      Sfx.play('blast', 0.85, { pan });
      if (sunk) { Sfx.play('sink', 0.7, { pan }); for (const [a, c] of cellsOf(ship)) burst(a, c, true); }
      board();
      if (!left(turn)) {
        ctx.status('All ships sunk!');
        small.replaceChildren(drawShots(sea('small'), targets[1 - turn].fleet, targets[1 - turn].shots, true));
        ctx.finish({ winners: [turn], note: `${shots.size} shots fired.`, delay: 2600 });
        return;
      }
      ctx.status(ctx.players[turn].bot ? (sunk ? 'The computer sank a ship!' : 'Hit!') : sunk ? 'You sank a ship! Fire again' : 'Hit! Fire again');
      ctx.later(() => { busy = false; robot(); }, 350);
    }
    begin();
    // Used by the automatic tests only.
    ctx.match.debug = { targets, cellsOf, get turn() { return turn; }, get busy() { return busy || !!swap || tilt > 0.05; }, at: (x, y) => { const b = el.getBoundingClientRect(); v.set(X(x), 0, X(y)).project(view.camera); return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height]; } };
  }
})();
