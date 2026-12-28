'use strict';
/**
 * The rules of Ludo, with no drawing.
 * A piece's place is a number: -1 in the yard, -2 on the square just before its start (when it has to go around again), 0 to 50 around the board, 51 to 55 on its own coloured path, 56 home.
 * Quarters of the board are numbered clockwise from the top left.
 */
const Ludo = {
  HOME: 56, BEFORE: -2,
  /** The 52 squares of the way around, as [column, row] on a board of 15 by 15. */
  TRACK: (() => {
    const out = [], run = (x, y, dx, dy, n) => { for (let i = 0; i < n; i++) out.push([x + dx * i, y + dy * i]); };
    run(1, 6, 1, 0, 5); run(6, 5, 0, -1, 6); out.push([7, 0]);
    run(8, 0, 0, 1, 6); run(9, 6, 1, 0, 6); out.push([14, 7]);
    run(14, 8, -1, 0, 6); run(8, 9, 0, 1, 6); out.push([7, 14]);
    run(6, 14, 0, -1, 6); run(5, 8, -1, 0, 6); out.push([0, 7], [0, 6]);
    return out;
  })(),
  SAFE: new Set([0, 8, 13, 21, 26, 34, 39, 47]),
  /** Which quarter each player sits at. Player 1 is at the bottom left, two players sit opposite. */
  seats: (count) => (count === 2 ? [3, 1] : [3, 0, 1, 2].slice(0, count)),
  /** Turn a square of the first quarter into the same square of another one. */
  spin([x, y], quarter) { for (let i = 0; i < quarter; i++) [x, y] = [14 - y, x]; return [x, y]; },
  ring: (quarter, at) => ((at === -2 ? 51 : at) + quarter * 13) % 52,
  onTrack: (at) => at === -2 || (at >= 0 && at <= 50),
  /** Where piece k stands, as [column, row]. */
  cell(quarter, at, k) {
    if (at === -1) return this.spin([[1.5, 1.5], [3.5, 1.5], [1.5, 3.5], [3.5, 3.5]][k], quarter);
    if (at === this.BEFORE || (at >= 0 && at <= 50)) return this.TRACK[this.ring(quarter, at)];
    if (at < 56) return this.spin([at - 50, 7], quarter);
    return this.spin([[5.95, 6.55], [5.95, 7.45], [6.5, 6.8], [6.5, 7.2]][k], quarter);
  },

  create: (count, { teams = false, pieces = 4, out = 6 } = {}) => ({ count, teams: teams && count === 4, out, seats: Ludo.seats(count), kills: Array(count).fill(false), at: Array.from({ length: count }, () => Array(pieces).fill(-1)) }),
  done: (st, p) => st.at[p].every((a) => a === Ludo.HOME),
  friends: (st, a, b) => a === b || (st.teams && a % 2 === b % 2),
  /** Whose pieces this player moves: their own, or their partner's once their own are all home. */
  plays: (st, p) => (st.teams && Ludo.done(st, p) ? (p + 2) % 4 : p),
  /** The way home opens for a player, and for their partner, once they have sent somebody back. */
  open: (st, p) => st.kills[p] || (st.teams && st.kills[(p + 2) % 4]),
  /** The places a piece steps through with this roll, or null if it cannot use it. */
  path(st, p, from, roll) {
    if (from === -1) return roll === 6 || (st.out === 1 && roll === 1) ? [0] : null;
    const steps = [];
    for (let a = from, i = 0; i < roll; i++) {
      if (a === this.HOME) return null;
      a = a === this.BEFORE ? 0 : a === 50 && !this.open(st, p) ? this.BEFORE : a + 1;
      steps.push(a);
    }
    return steps;
  },
  /** Which pieces of player p can use this roll. */
  moves(st, p, roll) { return st.at[p].flatMap((a, k) => (this.path(st, p, a, roll) ? [k] : [])); },
  /**
   * Throw the dice for player p. Sixes come up more often than on a real dice, the same for everybody.
   * dry: how many throws in a row this player has been stuck in the yard. again: this throw follows a six.
   */
  throwDice(st, p, dice, dry, again, random = Math.random) {
    const stuck = st.at[p].every((a) => a === -1 || a === this.HOME);
    const chance = again ? 1 / 6 : stuck ? (dice > 1 ? 0.3 : 0.4) : (dice > 1 ? 1 / 6 : 0.25);
    return Array.from({ length: dice }, (_, i) => ((stuck && !again && dry >= 2 && i === 0) || random() < chance ? 6 : 1 + Math.floor(random() * 5)));
  },
  /** The different things player p can do with these numbers, as [number, piece]. Pieces on one square count once. */
  options(st, p, numbers) {
    return [...new Set(numbers)].flatMap((n) => { const seen = new Set(); return this.moves(st, p, n).filter((k) => !seen.has(st.at[p][k]) && seen.add(st.at[p][k])).map((k) => [n, k]); });
  },
  /** Move piece k. Changes st and returns { from, to, caught: [[player, piece]], home, extra }: extra earns another throw. */
  move(st, p, k, roll) {
    const from = st.at[p][k], to = this.path(st, p, from, roll).pop(), caught = [], shut = !this.open(st, p);
    st.at[p][k] = to;
    if (this.onTrack(to)) {
      const here = this.ring(st.seats[p], to);
      if (!this.SAFE.has(here)) {
        for (let q = 0; q < st.count; q++) {
          if (this.friends(st, p, q)) continue;
          const on = st.at[q].flatMap((a, i) => (this.onTrack(a) && this.ring(st.seats[q], a) === here ? [i] : []));
          if (on.length === 1) { st.at[q][on[0]] = -1; caught.push([q, on[0]]); } // two together are safe
        }
      }
    }
    if (caught.length) st.kills[p] = true;
    const home = to === this.HOME;
    return { from, to, caught, home, opened: shut && caught.length > 0, extra: home || caught.length > 0 };
  },
  /** Players who have won, or null while the game goes on. */
  winners(st, p) {
    if (!st.teams) return this.done(st, p) ? [p] : null;
    const pair = [p % 2, p % 2 + 2];
    return pair.every((q) => this.done(st, q)) ? pair : null;
  },
};

/** The board in 3D. One square is 1 unit, with the middle of the board at 0, 0. */
function buildLudo(T) {
  const S = Stage3D, B = Body3D, scene = new T.Scene(), H = 7.5;
  scene.background = new T.Color('#160d09');
  const camera = new T.PerspectiveCamera(30, 0.7, 0.5, 200);
  const add = (geo, mat, x = 0, y = 0, z = 0, to = scene) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  const N = 1500, C = N / 15;

  /* Face of the board, painted on wood. Painted again when the seats change. */
  const wood = S.pixels(750, 750, (x, y) => {
    const n = Noise.fbm(x / 160 + 3, y / 8, 16, 128, 5), ring = Math.pow(Math.abs(Math.sin(n * 17 + x / 280)), 10), v = 0.88 + n * 0.2 - ring * 0.06;
    return [240 * v, 214 * v, 168 * v];
  });
  const picture = document.createElement('canvas');
  picture.width = picture.height = N;
  const faceMap = S.texture(picture);
  /** colours: one for each quarter of the board. locked: quarters whose way home is still shut. */
  const paint = (colours, locked) => {
    const g = picture.getContext('2d'), L = Ludo, ink = '#2a1a12';
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(wood, 0, 0, N, N); g.scale(C, C);
    const box = ([x, y], fill) => { if (fill) { g.fillStyle = fill; g.fillRect(x, y, 1, 1); } g.strokeStyle = ink; g.lineWidth = 0.035; g.strokeRect(x, y, 1, 1); };
    const star = ([x, y], r, fill) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * 0.45 : r; g.lineTo(x + 0.5 + Math.cos(a) * q, y + 0.5 + Math.sin(a) * q); } g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = ink; g.lineWidth = 0.03; g.stroke(); };
    g.globalAlpha = 0.93;
    L.TRACK.forEach((c) => box(c, 'rgba(255,252,244,.72)'));
    for (let q = 0; q < 4; q++) {
      const hue = colours[q], [cx, cy] = L.spin([2.5, 2.5], q);
      g.fillStyle = hue; g.fillRect(cx - 2.5, cy - 2.5, 6, 6); g.strokeStyle = ink; g.lineWidth = 0.06; g.strokeRect(cx - 2.5, cy - 2.5, 6, 6);
      g.fillStyle = 'rgba(255,250,238,.95)'; g.beginPath(); g.roundRect(cx - 1.6, cy - 1.6, 4.2, 4.2, 0.7); g.fill(); g.stroke();
      for (let k = 0; k < 4; k++) { const [x, y] = L.cell(q, -1, k); g.beginPath(); g.arc(x + 0.5, y + 0.5, 0.62, 0, 7); g.fillStyle = hue; g.fill(); g.lineWidth = 0.05; g.stroke(); g.beginPath(); g.arc(x + 0.5, y + 0.5, 0.47, 0, 7); g.strokeStyle = 'rgba(255,255,255,.7)'; g.stroke(); g.strokeStyle = ink; }
      for (let i = 51; i < 56; i++) box(L.cell(q, i, 0), hue);
      if (locked.includes(q)) { // a padlock on the first square of the way home
        const [x, y] = L.cell(q, 51, 0);
        g.strokeStyle = '#fff8e8'; g.lineWidth = 0.09; g.beginPath(); g.arc(x + 0.5, y + 0.43, 0.17, Math.PI, 0); g.lineTo(x + 0.67, y + 0.55); g.moveTo(x + 0.33, y + 0.43); g.lineTo(x + 0.33, y + 0.55); g.stroke();
        g.fillStyle = '#ffd257'; g.strokeStyle = ink; g.lineWidth = 0.03; g.beginPath(); g.roundRect(x + 0.22, y + 0.48, 0.56, 0.38, 0.07); g.fill(); g.stroke();
        g.fillStyle = ink; g.beginPath(); g.arc(x + 0.5, y + 0.67, 0.07, 0, 7); g.fill();
      }
      box(L.cell(q, 0, 0), hue); star(L.cell(q, 0, 0), 0.34, '#fff8e8'); star(L.cell(q, 8, 0), 0.36, hue);
      const a = [[6, 6], [6, 9]].map(([x, y]) => { for (let i = 0; i < q; i++) [x, y] = [15 - y, x]; return [x, y]; });
      g.beginPath(); g.moveTo(7.5, 7.5); g.lineTo(...a[0]); g.lineTo(...a[1]); g.closePath(); g.fillStyle = hue; g.fill(); g.strokeStyle = ink; g.lineWidth = 0.05; g.stroke();
    }
    g.globalAlpha = 1;
    g.lineWidth = 0.09; g.strokeStyle = ink; g.strokeRect(0.04, 0.04, 14.92, 14.92);
    faceMap.needsUpdate = true;
  };
  const top = add(new T.PlaneGeometry(15, 15).rotateX(-Math.PI / 2), new T.MeshPhysicalMaterial({ map: faceMap, roughness: 0.48, clearcoat: 0.45, clearcoatRoughness: 0.3, envMapIntensity: 0.55 }));
  top.castShadow = false;
  scene.add(S.frame(S.wood([112, 46, 30], { gloss: 0.35, coat: 1 }), H, 0.7, 0.42, 0.14, 0.4));
  add(new T.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), S.cloth([44, 66, 60], 9), 0, -0.4, 0).castShadow = false;
  { const ad = S.brand(9.5); ad.position.set(0, -0.38, -10.6); ad.rotation.x = -Math.PI / 2; scene.add(ad); } // the sponsor

  /* Pieces: turned wood under coloured lacquer, with a gold band */
  const lathe = (pts) => new T.LatheGeometry(new T.CatmullRomCurve3(pts.map(([r, y]) => new T.Vector3(r, y, 0)), false, 'catmullrom', 0.25).getPoints(26).map((p) => new T.Vector2(Math.max(0, p.x), p.y)), 30);
  const bodyGeo = lathe([[0.36, 0], [0.385, 0.05], [0.37, 0.13], [0.3, 0.19], [0.235, 0.27], [0.16, 0.5], [0.125, 0.72], [0.15, 0.78]]);
  const headGeo = new T.SphereGeometry(0.215, 28, 20), bandGeo = new T.TorusGeometry(0.15, 0.035, 10, 32).rotateX(Math.PI / 2), footGeo = new T.CircleGeometry(0.36, 24).rotateX(Math.PI / 2);
  const gold = new T.MeshStandardMaterial({ color: '#ffc764', metalness: 1, roughness: 0.26, envMapIntensity: 1.5 }), lacquers = {};
  const lacquer = (hex) => (lacquers[hex] ||= new T.MeshPhysicalMaterial({ color: hex, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.1 }));
  const TALL = 0.95;
  const pieces = Array.from({ length: 16 }, () => {
    const g = new T.Group(); scene.add(g);
    g.skin = [add(bodyGeo, gold, 0, 0, 0, g), add(headGeo, gold, 0, TALL, 0, g), add(footGeo, gold, 0, 0.01, 0, g)];
    add(bandGeo, gold, 0, 0.77, 0, g);
    g.dye = (hex) => g.skin.forEach((m) => { m.material = lacquer(hex); });
    return g;
  });
  const halo = Array.from({ length: 4 }, () => { const m = new T.Mesh(new T.RingGeometry(0.42, 0.56, 36).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, transparent: true, depthWrite: false })); m.renderOrder = 3; m.visible = false; scene.add(m); return m; });

  /* Dice: rounded ivory with sunken dots. Opposite sides add up to 7. */
  const D = 1.5, FACES = [2, 5, 1, 6, 3, 4], cube = new T.BoxGeometry(D, D, D, 10, 10, 10);
  {
    const p = cube.attributes.position, n = cube.attributes.normal, r = D * 0.17, inner = D / 2 - r, a = new T.Vector3(), b = new T.Vector3();
    for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); b.copy(a).clampScalar(-inner, inner); a.sub(b).normalize(); n.setXYZ(i, a.x, a.y, a.z); b.addScaledVector(a, r); p.setXYZ(i, b.x, b.y, b.z); }
  }
  const DOTS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  const sides = FACES.map((v) => {
    const R = v === 1 ? 25 : 18, dot = (x, y) => DOTS[v].reduce((m, [a, b]) => Math.min(m, Math.hypot(x - 128 - a * 56, y - 128 - b * 56) / R), 9);
    return new T.MeshPhysicalMaterial({
      map: S.texture(S.pixels(256, 256, (x, y) => { const d = dot(x, y), k = Math.max(0, Math.min(1, (d - 0.9) * 8)), n = 240 + Noise.fbm(x / 50, y / 50, 6, 6, 3) * 14, c = v === 1 ? [176, 22, 34] : [24, 22, 28]; return c.map((q, i) => q + ([n, n - 5, n - 22][i] - q) * k); })),
      normalMap: S.texture(S.bumps(256, 256, (x, y) => { const d = dot(x, y); return d < 1 ? -Math.sqrt(1 - d * d) * 6 : 0; }, 0.9), false), roughness: 0.26, clearcoat: 0.9, clearcoatRoughness: 0.08,
    });
  });
  const dice = Array.from({ length: 6 }, () => { const m = add(cube, sides); m.visible = false; return m; }), spot = new T.Vector3(0, D / 2 - 0.4, 11);
  const V = (x, y, z) => new T.Vector3(x, y, z), up = V(0, 1, 0), NORMALS = [V(1, 0, 0), V(-1, 0, 0), V(0, 1, 0), V(0, -1, 0), V(0, 0, 1), V(0, 0, -1)];
  const show = NORMALS.map((n, i) => [FACES[i], n.y < -0.5 ? new T.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI) : new T.Quaternion().setFromUnitVectors(n, up)]);
  /** How the dice lies when it shows a number. */
  const lie = (value, turn, out) => out.setFromAxisAngle(up, turn).multiply(show.find((f) => f[0] === value)[1]);
  const mat = add(new T.CircleGeometry(1.9, 56).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#d32f3f', roughness: 0.9 }), 0, -0.385, 11); mat.castShadow = false;
  const matRing = add(new T.TorusGeometry(1.9, 0.07, 10, 64).rotateX(Math.PI / 2), gold, 0, -0.37, 11);

  const ring = new T.Mesh(new T.RingGeometry(1.02, 1.2, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })); ring.visible = false; scene.add(ring);

  /* The hand that moves the pieces. grip: the point between thumb and finger. */
  const SIZE = 13.5, hand = B.hand(T, 1, SIZE), arm = B.arm(T, '#d32f3f', 0.72, SIZE, 3.05), grip = V(), tip = V();
  scene.add(hand, arm);
  const pinch = (open) => hand.pose([0.35 - open * 0.2, 0.36 - open * 0.14, 0.42, 0.52, 0.6], 0.2, 1.15);
  pinch(0); hand.updateMatrixWorld(true);
  hand.fingers[0][2].localToWorld(grip.set(0, 0.018, 0.004)); hand.thumb[1].localToWorld(tip.set(0, 0.027, 0)); grip.lerp(tip, 0.5);
  const dir = V(), palm = V(), shoulder = V(), pole = V(), off = V();
  /** Put the grip at `at`. side: [x, z] of the player's corner, each 1 or -1. */
  const hold = (at, side, open) => {
    dir.set(-side[0] * 0.4, -0.5, -side[1] * 0.8).normalize();
    B.aim(T, hand, dir, palm.set(side[0] * 0.2, -0.75, side[1] * 0.4));
    pinch(open);
    hand.position.copy(at).sub(off.copy(grip).applyQuaternion(hand.quaternion));
    // High and well back, so the end of the sleeve is never in the picture.
    shoulder.set(hand.position.x + side[0] * 6, hand.position.y + 11.5, hand.position.z * 0.4 + side[1] * 16);
    arm.reach(shoulder, hand.position, pole.set(side[0], 0.35, 0));
  };

  const key = new T.SpotLight('#ffe9cd', 2700, 0, 0.55, 0.85, 1.9);
  key.position.set(-20, 23, -7); key.target.position.set(0, 0, 1.5); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.04; key.shadow.camera.near = 8; key.shadow.camera.far = 50;
  const cool = new T.DirectionalLight('#9fbaff', 0.5); cool.position.set(6, 6, 5);
  scene.add(key, key.target, cool);
  scene.environmentIntensity = 0.62;
  const look = V(0, 0, 1.4), eye = V(0, 3.4, 1).normalize(), E = 8.25;
  return { kind: 'pub', scene, camera, paint, pieces, halo, dice, ring, spot, D, lie, mat, matRing, hand, arm, hold, TALL, resize: () => S.fit(camera, look, eye, [[-E, 0.4, -E], [E, 0.4, -E], [-E, 0.4, E], [E, 0.4, E], [0, 0, 13.1]], 0.985) };
}

App.register({
  id: 'ludo', name: 'Ludo', counts: [2, 3, 4], computer: true, teams: 'teams',
  icon: '<svg viewBox="0 0 76 76"><rect x="3" y="3" width="70" height="70" rx="8" fill="#fff" stroke="#22265c" stroke-width="4"/><path d="M5 5h26v26H5z" fill="#2360cf"/><path d="M45 5h26v26H45z" fill="#0f7f55"/><path d="M5 45h26v26H5z" fill="#d32f3f"/><path d="M45 45h26v26H45z" fill="#8238bd"/><g fill="#fff"><circle cx="18" cy="18" r="8"/><circle cx="58" cy="18" r="8"/><circle cx="18" cy="58" r="8"/><circle cx="58" cy="58" r="8"/></g><path d="M31 31h14v14H31zM31 31l14 14M45 31L31 45" fill="none" stroke="#22265c" stroke-width="3"/></svg>',
  rules: [
    'Tap to roll the dice. Then tap the piece you want to move.',
    'A 6 brings a piece out of its yard. After a 6 you roll again first, and then move with all your numbers. With two dice, you roll again only when both show 6.',
    'Three sixes in a row and you lose your turn, with all its numbers. With two dice, that means three double sixes.',
    'Land on another player\'s piece to send it back to its yard, and roll again.',
    'Your way home stays locked until you have sent back at least one piece. Until then, your pieces go around the board again.',
    'Pieces on a star are safe. Two pieces of one colour on the same square are safe too.',
    'Bring all your pieces home with the exact number to win.',
    'In teams, partners sit opposite and cannot send each other back. One capture opens the way for both. When your pieces are home, you move your partner\'s. Both must finish.',
  ],
  options: [
    { key: 'teams', label: 'Play as', def: false, only: 4, choices: [[false, 'Four players'], [true, 'Teams of 2']] },
    { key: 'dice', label: 'Dice', def: 1, choices: [[1, '1 dice'], [2, '2 dice']] },
    { key: 'pieces', label: 'Pieces for each player', def: 4, choices: [[2, '2, shorter'], [4, '4']] },
    { key: 'out', label: 'To come out, roll', def: 6, choices: [[6, 'Only 6'], [1, '1 or 6']] },
  ],
  start(ctx) { Stage3D.prepare(ctx, 'ludo', buildLudo, (T, view) => playLudo(ctx, T, view)); },
});

function playLudo(ctx, T, view) {
  const L = Ludo, st = L.create(ctx.count, ctx.opts), seats = st.seats, K = st.at[0].length, DICE = ctx.opts.dice || 1;
  let turn = ctx.round % ctx.count, mode = 'roll', roll = 0, throws = 0, extra = false, news = '', clock = 0, who = turn, can = [];
  let toss = null, act = null, forced = null, chosen = null;
  const dry = Array(ctx.count).fill(0); // throws in a row spent stuck in the yard
  // The dice on the table: { n, turn, on (on the mat), used, x, size }. A turn can gather several before it moves.
  const big = DICE > 1 ? 0.8 : 1;
  let table = Array.from({ length: DICE }, (_, i) => ({ n: 6 - i, turn: 0.3 - i * 0.5, on: i, used: false, x: 0, size: big })), keepSide = 1;
  const slot = (d) => (d.on >= 0 ? (DICE > 1 ? d.on * 1.5 - 0.75 : 0) : keepSide * (2.95 + table.filter((e) => e.on < 0).indexOf(d) * 1.25));
  table.forEach((d) => { d.x = slot(d); });
  let held = []; // caught pieces that still have to be hit
  const flying = []; // and those on their way back
  // Quarters nobody sits at get the colours that are left.
  const spare = COLORS.map((c) => c.hex).slice(ctx.count), hues = [0, 1, 2, 3].map((q) => { const p = seats.indexOf(q); return p < 0 ? spare.shift() : ctx.players[p].hex; });
  const paint = () => view.paint(hues, ctx.players.filter((p) => !L.open(st, p.i)).map((p) => seats[p.i]));
  paint();
  Sfx.room('pub', ['dice', 'shake', 'place', 'killed', 'clap']);
  const el = Stage3D.open(ctx, view, 'Ludo board', 'ludo');
  ctx.stage.append(el);

  const model = (p, k) => view.pieces[p * 4 + k];
  view.pieces.forEach((m, i) => { const p = Math.floor(i / 4); m.visible = p < ctx.count && i % 4 < K; if (m.visible) m.dye(ctx.players[p].hex); });
  const spots = Array.from({ length: 16 }, () => new T.Vector3());
  /** Where every piece stands. Pieces that share a square stand side by side. */
  function places() {
    const groups = new Map();
    for (let p = 0; p < ctx.count; p++) for (let k = 0; k < K; k++) {
      const at = st.at[p][k], c = L.cell(seats[p], at, k), key = at !== -1 && at < L.HOME ? c.join() : `${p}:${k}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push([p * 4 + k, c]);
    }
    for (const list of groups.values()) list.forEach(([i, c], n) => {
      const a = n / list.length * Math.PI * 2 + 0.6, r = list.length === 1 ? 0 : list.length === 2 ? 0.23 : 0.29;
      spots[i].set(c[0] - 7 + Math.cos(a) * r, 0, c[1] - 7 + Math.sin(a) * r);
      view.pieces[i].size = list.length === 1 ? 1 : list.length === 2 ? 0.8 : 0.66;
    });
  }
  places();
  view.pieces.forEach((m, i) => { m.position.copy(spots[i]); m.scale.setScalar(m.size || 1); });

  const q = new T.Quaternion(), end = new T.Quaternion(), axis = new T.Vector3(), v = new T.Vector3(), at = new T.Vector3(0, 6, 20), rest = new T.Vector3(), from = new T.Vector3(), to = new T.Vector3();
  let near = 0, side = [-1, 1];
  const sideOf = (p) => { const [x, y] = L.spin([0, 0], seats[p]); return [x > 7 ? 1 : -1, y > 7 ? 1 : -1]; };
  const smooth = (f) => { f = Math.max(0, Math.min(1, f)); return f * f * (3 - 2 * f); };
  const ground = (k, out) => { const [x, y] = act.way[k]; return out.set(x - 7, 0, y - 7); };

  view.frame = (dt) => {
    clock += dt;
    let busy = mode === 'pick' || mode === 'roll';
    const ease = (r) => 1 - Math.exp(-dt * r);

    /* Dice: shaken at the player's side, thrown in, and they bounce and settle on their numbers */
    const SHAKE = 0.6, FLY = 0.9;
    if (toss) {
      busy = true;
      const before = toss.t; toss.t += dt;
      if (before < SHAKE && toss.t >= SHAKE) Sfx.play('dice', 0.85, { pan: toss.dx * 0.3 });
    }
    view.dice.forEach((m, i) => {
      const d = table[i];
      m.visible = !!d && !(d.used && d.on < 0);
      if (!m.visible) return;
      const flying = toss && d.on >= 0, home = slot(d), size = d.on < 0 ? 0.7 : d.used ? big * 0.7 : big;
      d.x += (home - d.x) * ease(10); d.size += (size - d.size) * ease(10);
      if (Math.abs(home - d.x) > 0.01 || Math.abs(size - d.size) > 0.01) busy = true;
      m.scale.setScalar(d.size);
      const low = view.spot.y + (d.size - 1) * view.D / 2;
      view.lie(d.n, d.turn, end);
      if (flying) {
        const lift = smooth(toss.t / 0.16), f = Math.max(0, Math.min(1, (toss.t - SHAKE - d.on * 0.05) / FLY)), left = (1 - f) ** 2 * lift;
        m.position.set(home + toss.dx * left * 5.6, low + Math.abs(Math.cos(f * f * 0.4 * Math.PI + f * Math.PI * 2.1)) * 3.1 * left, view.spot.z + 1.2 * left);
        if (toss.t < SHAKE) { const w = toss.t * 46 + d.on * 2; m.position.x += Math.sin(w) * 0.3 * lift; m.position.y += Math.sin(w * 1.27 + 1) * 0.4 * lift; m.position.z += Math.cos(w * 0.83) * 0.2 * lift; }
        m.quaternion.copy(q.setFromAxisAngle(d.axis, left * 15 + (toss.t < SHAKE ? Math.sin(toss.t * 38 + d.on) * 0.8 * lift : 0))).multiply(end);
      } else {
        const hop = (mode === 'roll' && d.on >= 0) || (mode === 'pick' && d === chosen && manyDice) ? Math.max(0, Math.sin(clock * 4.2 - Math.max(0, d.on) * 0.5)) * 0.22 : 0;
        m.position.set(d.x, low + hop, view.spot.z); m.quaternion.copy(end);
      }
    });
    if (toss && toss.t >= SHAKE + FLY + 0.05) { toss = null; ctx.later(rolled, 160); }
    view.ring.visible = mode === 'pick' && manyDice;
    if (view.ring.visible) { view.ring.position.set(chosen.x, view.spot.y - view.D / 2 + 0.035, view.spot.z); view.ring.scale.setScalar(chosen.size); }

    /* The hand comes in, lifts the piece and walks it square by square */
    if (act) {
      busy = true;
      act.t += dt;
      const m = act.piece, IN = 0.26, STEP = 0.19, steps = act.way.length - 1;
      if (act.t < IN) { near = smooth(act.t / IN); rest.copy(m.position); } else {
        near = 1;
        const w = (act.t - IN) / STEP, n = Math.min(steps, Math.floor(w));
        if (n > act.n) { act.n = n; Sfx.play('place', n === steps ? 0.7 : 0.4, { pan: m.position.x / 12, vary: 0.08 }); }
        if (n < steps) { const f = smooth(w - n); if (n) ground(n, from); else from.copy(act.start); ground(n + 1, to); if (n + 1 === steps) to.copy(act.stop); m.position.lerpVectors(from, to, f); m.position.y = Math.sin(f * Math.PI) * 0.75; rest.copy(m.position); }
        else { m.position.copy(act.stop); const a = act; act = null; landed(a.res); }
      }
    } else if (near > 0) { near = Math.max(0, near - dt * 4); busy = true; }
    const shown = near > 0.01;
    view.hand.visible = view.arm.visible = shown;
    if (shown) { const far = 1 - smooth(near); at.copy(rest); at.y += view.TALL * 0.98 + far * 4; at.x += side[0] * far * 5; at.z += side[1] * far * 13; view.hold(at, side, act && act.t > 0.2 ? 0 : 1); }

    /* Caught pieces fly back to their yard */
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i]; busy = true;
      f.t = Math.min(1, f.t + dt / 0.95);
      f.m.position.lerpVectors(f.from, f.to, smooth(f.t)); f.m.position.y = Math.sin(f.t * Math.PI) * 4.5; f.m.rotation.z = smooth(f.t) * Math.PI * 4;
      if (f.t === 1) { f.m.rotation.z = 0; flying.splice(i, 1); Sfx.play('place', 0.6); }
    }

    view.pieces.forEach((m, i) => {
      if (!m.visible || act?.piece === m || [...flying, ...held].some((f) => f.m === m)) return;
      const hop = mode === 'pick' && Math.floor(i / 4) === who && can.includes(i % 4) ? Math.max(0, Math.sin(clock * 6)) * 0.2 : 0;
      if (m.position.distanceToSquared(spots[i]) > 1e-5 || Math.abs(m.scale.x - (m.size || 1)) > 0.003) busy = true;
      m.position.x += (spots[i].x - m.position.x) * ease(12); m.position.z += (spots[i].z - m.position.z) * ease(12); m.position.y = hop;
      m.scale.setScalar(m.scale.x + ((m.size || 1) - m.scale.x) * ease(12));
    });
    view.halo.forEach((r, n) => {
      r.visible = mode === 'pick' && n < can.length;
      if (r.visible) { const m = model(who, can[n]); r.position.set(m.position.x, 0.03, m.position.z); r.scale.setScalar(m.scale.x * (1.08 + Math.sin(clock * 6) * 0.08)); }
    });
    return busy;
  };

  /* Touch: anywhere to roll, or the nearest piece that can move */
  el.addEventListener('pointerup', (e) => {
    if (mode === 'roll') return throwDice();
    if (mode !== 'pick') return;
    const b = el.getBoundingClientRect();
    const d = table.find((e2, i) => !e2.used && Math.hypot(...screen(view.dice[i]).map((n, a) => n - [e.clientX, e.clientY][a])) < b.width / 14);
    if (d) { if (choices().some(([n]) => n === d.n)) { choose(d); Sound.tap(); } return; }
    let best = null, gap = Math.max(34, b.width / 12);
    for (const k of can) { const [x, y] = screen(model(who, k)); const d = Math.hypot(e.clientX - x, e.clientY - y); if (d < gap) { gap = d; best = k; } }
    if (best !== null) go(best);
  });
  const screen = (m) => { const b = el.getBoundingClientRect(); v.copy(m.position).setY(0.45).project(view.camera); return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height]; };

  let manyDice = false; // more than one number to choose from
  const left = () => table.filter((d) => !d.used);
  const choices = () => L.options(st, L.plays(st, turn), left().map((d) => d.n));
  const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : `${a[0]}`);

  function throwDice() {
    mode = 'wait';
    if (!throws) table = [];
    const dx = sideOf(turn)[0], nums = [].concat(forced || L.throwDice(st, L.plays(st, turn), DICE, dry[turn], throws > 0));
    while (nums.length < DICE) nums.push(1);
    forced = null; keepSide = -dx; throws++;
    table.forEach((d) => { d.on = -1; });
    nums.forEach((n, on) => { const d = { n, on, turn: (Math.random() - 0.5) * 1.1, used: false, size: big, axis: new T.Vector3(Math.random() - 0.5, 0.35, dx).normalize() }; table.push(d); d.x = slot(d); });
    toss = { t: 0, dx };
    ctx.status('');
    Sfx.play('shake', 0.9, { pan: dx * 0.3 });
    view.wake();
  }
  function rolled() {
    who = L.plays(st, turn);
    const now = table.filter((d) => d.on >= 0).map((d) => d.n), any = now.includes(6);
    const six = now.every((n) => n === 6); // with two dice, both must show a six to roll again
    dry[turn] = !any && st.at[who].every((a) => a === -1 || a === L.HOME) ? dry[turn] + 1 : 0;
    // After a six the next roll comes first. The moves wait for it.
    if (six && throws < 3) return ready(DICE > 1 ? 'Double six! Roll again' : 'Six! Roll again');
    if (six) { ctx.status(DICE > 1 ? 'Three double sixes! You lose your turn' : 'Three sixes in a row! You lose your turn'); return ctx.later(nextTurn, 1100); }
    use();
  }
  /** Move with the numbers that are left. */
  function use() {
    who = L.plays(st, turn);
    const open = choices(), nums = left().map((d) => d.n);
    if (!open.length) {
      if (nums.length) ctx.status(`${news}${list(nums)}. No move`);
      return ctx.later(() => { if (extra) fresh(`${news}Roll again`); else nextTurn(); }, nums.length ? 850 : news ? 500 : 200);
    }
    news = '';
    manyDice = new Set(open.map(([n]) => n)).size > 1;
    const best = Math.max(...open.map(([n]) => n));
    choose(left().find((d) => d.n === best));
    if (open.length === 1) return go(open[0][1]);
    if (ctx.players[turn].bot) ctx.status(`${ctx.players[turn].name} is thinking`);
    ctx.bot(turn, (skill) => {
      const [n, k] = Bots.ludo(st, who, nums, skill);
      if (n !== chosen.n) choose(left().find((d) => d.n === n));
      ctx.status(`${n}`);
      go(k);
    }, 750);
  }
  function choose(d) {
    chosen = d; roll = d.n; can = L.moves(st, who, roll); mode = 'pick';
    const whose = who === turn ? 'a piece' : `a piece of ${ctx.players[who].name}`;
    ctx.status(manyDice ? `Moving ${roll}. Tap ${whose}, or another dice` : `${roll}. Tap ${whose} to move`);
    view.wake();
  }
  function go(k) {
    mode = 'wait'; can = []; chosen.used = true;
    const piece = model(who, k), way = [null, ...L.path(st, who, st.at[who][k], roll).map((a) => L.cell(seats[who], a, k))], res = L.move(st, who, k, roll);
    side = sideOf(turn);
    view.arm.paint(Body3D.sleeve(ctx.players[turn].hex, 0.72));
    const start = piece.position.clone(); start.y = 0;
    const old = res.caught.map(([p, i]) => [model(p, i), model(p, i).position.clone()]);
    places();
    act = { piece, way, res, t: 0, n: 0, start, stop: spots[who * 4 + k].clone() };
    // A caught piece stays where it is until it is hit.
    held = old.map(([m, pos]) => ({ m, from: pos.setY(0), to: spots[view.pieces.indexOf(m)].clone(), t: 0 }));
    ctx.status(`${roll}`);
    view.wake();
  }
  function landed(res) {
    held.forEach((f) => flying.push(f)); held = [];
    showScores();
    const team = L.winners(st, who);
    if (team) {
      mode = 'over';
      ctx.status(team.length > 1 ? 'Both partners are home!' : 'All pieces are home!');
      ctx.finish({ winners: team, note: team.length > 1 ? 'Both partners brought all their pieces home.' : `All ${K} pieces are home.`, delay: 1300 });
      return;
    }
    if (res.caught.length) { Sfx.play('killed', 1, { vary: 0.03 }); news = `${ctx.players[res.caught[0][0]].name} goes back! `; if (res.opened) { news += 'Your way home is open. '; paint(); } } else if (res.home) { Sfx.play('clap', 0.5, { vary: 0 }); news = 'Home! '; }
    extra ||= res.extra;
    ctx.later(use, res.caught.length ? 1000 : 200);
  }
  function nextTurn() { turn = (turn + 1) % ctx.count; fresh(); }
  /** Start again with an empty table. The last dice stay on the mat until they are thrown. */
  function fresh(text) {
    throws = 0; extra = false; news = '';
    table = table.filter((d) => d.on >= 0); table.forEach((d) => { d.used = false; });
    ready(text);
  }
  function ready(text) {
    mode = 'roll'; who = L.plays(st, turn);
    view.mat.material.color.set(ctx.players[turn].hex);
    ctx.turn(turn);
    if (text) ctx.status(`${ctx.players[turn].name}: ${text}`); else ctx.ask(turn, `${ctx.players[turn].name}, tap to roll`);
    view.wake();
    ctx.bot(turn, () => throwDice(), 650);
  }
  function showScores() { ctx.scores(ctx.players.map((p) => `${st.at[p.i].filter((a) => a === L.HOME).length}/${K}`)); }
  showScores();
  ready();
  // Used by the automatic tests only.
  ctx.match.debug = { st, get mode() { return mode; }, get turn() { return turn; }, get who() { return who; }, get can() { return can; }, get dice() { return left().map((d) => d.n); }, set next(n) { forced = n; }, die: (n) => screen(view.dice[table.findIndex((d) => !d.used && d.n === n)]), screen: (p, k) => screen(model(p, k)), refresh() { places(); showScores(); paint(); } };
}
