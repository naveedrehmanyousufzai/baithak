'use strict';
/* The lane is worked out from above in millimetres, then shown in 3D.
   x: across, 0 is the middle. y: along, 0 is the line the player stands at. */
const BowlingPhysics = {
  HALF: 533, HEAD: 6000, GAP: 305, PIN: 60, BALL: 108, STEP: 1 / 600,
  rack() {
    const pins = [];
    for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) {
      pins.push({ x: (k - r / 2) * this.GAP, y: this.HEAD + r * this.GAP * 0.866, vx: 0, vy: 0, r: this.PIN, m: 1.5, down: false, t: 0, lean: 1 });
    }
    return pins;
  },
  throwBall: (x, angle, speed) => ({ x, y: 0, vx: Math.sin(angle) * speed, vy: Math.cos(angle) * speed, r: 108, m: 6.8, gutter: false }),
  step(ball, pins, onHit) {
    const dt = this.STEP;
    if (ball.y < 8200) {
      ball.x += ball.vx * dt; ball.y += ball.vy * dt;
      if (!ball.gutter && Math.abs(ball.x) > this.HALF && ball.y < this.HEAD + 900) { ball.gutter = true; ball.x = Math.sign(ball.x) * (this.HALF + 95); ball.vx = 0; onHit?.('gutter', 1); }
    }
    for (const p of pins) {
      if (!p.down) continue;
      p.t += dt;
      const v = Math.hypot(p.vx, p.vy);
      if (v) { const k = Math.max(0, v - 3200 * dt) / v; p.vx *= k; p.vy *= k; p.x += p.vx * dt; p.y += p.vy * dt; }
    }
    const hit = (a, b) => {
      // A falling pin sweeps a wider area than a standing one.
      const reach = (o) => (o.down ? o.r + Math.min(1, o.t / 0.16) * 50 : o.r);
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01;
      if (d >= (b.down ? a.r + b.r : reach(a) + b.r)) return;
      const nx = dx / d, ny = dy / d;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel <= 0) return;
      const j = 1.65 * rel / (1 / a.m + 1 / b.m);
      a.vx -= j / a.m * nx; a.vy -= j / a.m * ny;
      b.vx += j / b.m * nx; b.vy += j / b.m * ny;
      if (!b.down && rel > 60) { b.down = true; b.lean = b.vx < 0 ? -1 : 1; onHit?.('pin', rel); } else if (!b.down) { b.vx = b.vy = 0; }
    };
    if (!ball.gutter) for (const p of pins) hit(ball, p);
    for (const a of pins) if (a.down && (a.vx || a.vy) && a.t < 1.2) for (const b of pins) if (a !== b) hit(a, b);
  },
  done: (ball, pins) => ball.y >= 8200 && !pins.some((p) => p.down && (p.vx || p.vy)),

  /** Ten-pin scoring for any number of frames. rolls is one player's list of pins per ball. */
  score(rolls, frames) {
    const out = [];
    let i = 0, total = 0;
    for (let f = 0; f < frames; f++) {
      if (i >= rolls.length) break;
      const strike = rolls[i] === 10;
      const two = rolls[i] + (rolls[i + 1] ?? 0);
      const spare = !strike && rolls.length > i + 1 && two === 10;
      const need = strike || spare ? 3 : 2;
      const sum = rolls.slice(i, i + need).reduce((a, b) => a + b, 0);
      total += sum;
      out.push({ total, complete: rolls.length >= i + need, rolls: rolls.slice(i, i + (f === frames - 1 ? need : strike ? 1 : 2)) });
      i += strike ? 1 : 2;
    }
    return { total, frames: out };
  },
};

/** The 3D alley. Metres: x across, y up, the pins are towards minus z. */
function buildAlley(T) {
  const S = Stage3D, scene = new T.Scene();
  scene.background = new T.Color('#07070f');
  const camera = new T.PerspectiveCamera(44, 0.75, 0.05, 40);
  const add = (geo, mat, x = 0, y = 0, z = 0, to = scene) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); to.add(m); return m; };
  const glow = (color, power) => new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) });

  /* Lane: 39 maple boards with grain, lacquer and oil */
  const LEN = 9.1, BOARDS = 39;
  const board = (x, w) => Math.floor(x / w * BOARDS);
  const grain = (x, y, w) => { const b = board(x, w); return Noise.fbm(x * 0.35 + b * 17, y * 0.012 + b * 5.3, 4096, 4096, 4); };
  const lanePic = S.canvas(1024, 2048, (g, W, H) => {
    g.drawImage(S.pixels(512, 1024, (x, y) => {
      const b = board(x, 512), tone = Noise.one(b * 3.7, Math.floor((y + b * 211) / 420) * 5.1, 4096, 4096);
      const n = grain(x, y, 512), streak = Math.pow(Math.abs(Math.sin(n * 26)), 6) * 0.10;
      const v = 0.80 + tone * 0.2 + (n - 0.5) * 0.2 - streak;
      return [214 * v, 158 * v - tone * 5, 98 * v - tone * 8];
    }), 0, 0, W, H);
    g.fillStyle = 'rgba(50,24,6,.34)';
    for (let i = 1; i < BOARDS; i++) g.fillRect(i * W / BOARDS - 0.6, 0, 1.3, H);
    // Marks set into the wood. The picture runs from the pins (top) to the player (bottom).
    const px = (mm) => W / 2 + mm / 1066 * W, py = (mm) => H - (mm / 1000 + 1.8) / LEN * H;
    g.fillStyle = '#3a1608';
    for (let i = -3; i <= 3; i++) {
      const y = 2300 - Math.abs(i) * 190, x = i * 137;
      g.beginPath(); g.moveTo(px(x - 24), py(y)); g.lineTo(px(x), py(y + 300)); g.lineTo(px(x + 24), py(y)); g.fill();
    }
    for (const x of [-410, -273, -137, 137, 273, 410]) { g.beginPath(); g.ellipse(px(x), py(1050), 10, 6, 0, 0, 7); g.fill(); }
    g.fillStyle = '#0b0b12'; g.fillRect(0, py(12), W, 9);
  });
  const laneMat = new T.MeshPhysicalMaterial({
    map: S.texture(lanePic),
    roughnessMap: S.texture(S.pixels(256, 512, (x, y) => { const v = 105 + Noise.fbm(x / 8, y / 46, 32, 12, 4) * 90; return [v, v, v]; }), false),
    normalMap: S.texture(S.bumps(512, 512, (x, y) => grain(x, y * 2, 512) + (x * BOARDS % 512 < BOARDS ? -0.25 : 0), 1.1), false),
    normalScale: new T.Vector2(0.22, 0.22), roughness: 0.62, clearcoat: 1, clearcoatRoughness: 0.07,
    envMapIntensity: 0.75, transparent: true, opacity: 0.86,
  });
  const lane = add(new T.PlaneGeometry(1.066, LEN).rotateX(-Math.PI / 2), laneMat, 0, 0, 1.8 - LEN / 2);
  lane.receiveShadow = true;
  lane.renderOrder = 2;

  /* Gutters, dividers and the lanes next door */
  const gutter = new T.CylinderGeometry(0.115, 0.115, LEN, 20, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2);
  const gutterMat = new T.MeshStandardMaterial({ color: '#33363f', roughness: 0.42, metalness: 0.55, side: T.DoubleSide });
  const cap = new T.BoxGeometry(0.24, 0.05, LEN);
  const capMat = new T.MeshPhysicalMaterial({ color: '#15131f', roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const far = laneMat.clone();
  far.transparent = false; far.opacity = 1; far.color.set('#8d8d98');
  for (const s of [-1, 1]) {
    const gm = add(gutter, gutterMat, s * 0.655, 0.0, 1.8 - LEN / 2); gm.receiveShadow = true;
    const c = add(cap, capMat, s * 0.895, 0.005, 1.8 - LEN / 2); c.receiveShadow = true;
    add(gutter, gutterMat, s * 1.135, 0, 1.8 - LEN / 2);
    add(lane.geometry, far, s * 1.79, 0, 1.8 - LEN / 2);
    add(new T.BoxGeometry(0.018, 0.014, LEN), glow(s < 0 ? '#2f6bff' : '#ff2a78', 1.25), s * 0.895, 0.034, 1.8 - LEN / 2);
  }

  /* Pin deck: side boards, dark pit, sign with a lamp under it */
  const dark = new T.MeshStandardMaterial({ color: '#0c0c14', roughness: 0.9 });
  const kick = new T.MeshPhysicalMaterial({ color: '#23202e', roughness: 0.35, clearcoat: 0.6 });
  for (const x of [-0.9, 0.9, -2.68, 2.68]) { const k = add(new T.BoxGeometry(0.1, 0.72, 1.9), kick, x, 0.34, -6.75); k.receiveShadow = true; }
  add(new T.BoxGeometry(9, 0.9, 0.1), dark, 0, 0.35, -7.75);
  add(new T.BoxGeometry(9, 0.02, 0.6), dark, 0, -0.2, -7.5);
  const sign = S.canvas(1024, 256, (g, W, H) => {
    const sky = g.createLinearGradient(0, 0, W, H);
    sky.addColorStop(0, '#1c1465'); sky.addColorStop(0.5, '#7a1c78'); sky.addColorStop(1, '#d8452f');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) {
      g.save(); g.translate(Noise.one(i * 3.1, 2, 999, 999) * W, Noise.one(i * 1.7, 8, 999, 999) * H); g.rotate(i);
      g.fillStyle = `rgba(255,${180 + i * 2},90,${0.08 + (i % 4) * 0.05})`; g.beginPath();
      const r = 12 + (i * 37 % 46);
      for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, q = k % 2 ? r * 0.42 : r; g.lineTo(Math.sin(a) * q, -Math.cos(a) * q); }
      g.fill(); g.restore();
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 150px ui-rounded, system-ui, sans-serif';
    g.lineWidth = 16; g.lineJoin = 'round'; g.strokeStyle = '#1a0d3d'; g.strokeText('BAITHAK', W / 2, H / 2 + 6);
    g.fillStyle = '#ffd35c'; g.fillText('BAITHAK', W / 2, H / 2 + 6);
  });
  const signMat = new T.MeshBasicMaterial({ map: S.texture(sign), color: new T.Color(1.15, 1.15, 1.15) });
  const signGeo = new T.PlaneGeometry(1.7, 0.44);
  for (const x of [-1.79, 0, 1.79]) {
    add(new T.BoxGeometry(1.76, 0.5, 0.12), kick, x, 0.93, -5.93);
    if (x) add(signGeo, signMat, x, 0.93, -5.86);
    else { const ad = S.brand(1.7, { plate: '#121318', glow: 1.1 }); ad.scale.y = 0.44 / ad.tall; ad.position.set(x, 0.93, -5.86); scene.add(ad); } // the sponsor
    add(new T.BoxGeometry(1.6, 0.03, 0.05), glow('#ffe2b0', 7), x, 0.665, -6.0);
  }

  /* Back wall of wood slats with light behind them */
  const slats = S.canvas(1024, 256, (g, W, H) => {
    g.drawImage(S.pixels(512, 128, (x, y) => {
      const k = x % 16, gap = k < 3, n = Noise.fbm(x / 2.2 + Math.floor(x / 16) * 9, y / 40, 4096, 64, 3);
      const v = gap ? 0.12 : 0.55 + n * 0.5 - Math.abs(k - 9) * 0.02;
      return [118 * v, 70 * v, 44 * v];
    }), 0, 0, W, H);
  });
  const wall = add(new T.PlaneGeometry(9, 2.6), new T.MeshStandardMaterial({ map: S.texture(slats), roughness: 0.7 }), 0, 2.45, -6.05);
  wall.receiveShadow = true;
  add(new T.BoxGeometry(9, 0.03, 0.05), glow('#ff7a22', 1.6), 0, 1.23, -5.98);
  add(new T.BoxGeometry(9, 0.035, 0.05), glow('#3d66ff', 1.5), 0, 2.35, -5.98);
  for (const s of [-1, 1]) {
    add(new T.BoxGeometry(0.1, 4, 12), new T.MeshStandardMaterial({ color: '#1b1830', roughness: 0.8 }), s * 3.1, 1.8, -1);
    add(new T.BoxGeometry(0.03, 0.05, 10), glow(s < 0 ? '#2f6bff' : '#ff2a78', 1.5), s * 3.03, 1.35, -1.5);
  }
  add(new T.PlaneGeometry(9, 6).rotateX(-Math.PI / 2), dark, 0, -0.12, 4.5);

  /* Pins: the real outline of a ten-pin, in inches: height, width */
  const outline = [[0, 2.03], [0.3, 2.35], [0.75, 2.83], [2.25, 3.9], [3.38, 4.51], [4.5, 4.77], [5.88, 4.56], [7.25, 3.7], [8.63, 2.47], [9.38, 1.97], [10, 1.8], [10.88, 1.87], [11.75, 2.09], [12.63, 2.41], [13.5, 2.55], [14.2, 2.28], [14.7, 1.62], [14.94, 0.8], [15, 0]];
  const curve = new T.CatmullRomCurve3(outline.map(([a, d]) => new T.Vector3(d / 2 * 0.0254, a * 0.0254, 0)));
  const pinGeo = new T.LatheGeometry([new T.Vector2(0, 0), ...curve.getPoints(46).map((p) => new T.Vector2(Math.max(0, p.x), p.y))], 28);
  const uv = pinGeo.attributes.uv, pos = pinGeo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setY(i, pos.getY(i) / 0.381);
  const pinPic = S.canvas(256, 512, (g, W, H) => {
    g.drawImage(S.pixels(128, 256, (x, y) => { const n = Noise.fbm(x / 12, y / 20, 32, 32, 4), v = 244 - Math.max(0, n - 0.56) * 130; return [v, v - 2, v - 9]; }), 0, 0, W, H);
    g.fillStyle = '#c3121f';
    for (const inch of [9.55, 10.75]) g.fillRect(0, H - (inch + 0.62) / 15 * H, W, 0.62 / 15 * H);
    g.fillStyle = '#d9cfb8'; g.fillRect(0, H * 0.985, W, H * 0.015);
  });
  const pinMat = new T.MeshPhysicalMaterial({ map: S.texture(pinPic), roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 0.95 });
  const pins = new T.InstancedMesh(pinGeo, pinMat, 10);
  pins.castShadow = pins.receiveShadow = true;
  pins.frustumCulled = false;
  scene.add(pins);
  // Next door: standing pins that nobody plays.
  const others = new T.InstancedMesh(pinGeo, pinMat, 20), mat4 = new T.Matrix4();
  BowlingPhysics.rack().forEach((p, i) => { others.setMatrixAt(i, mat4.makeTranslation(p.x / 1000 - 1.79, 0, -p.y / 1000)); others.setMatrixAt(i + 10, mat4.makeTranslation(p.x / 1000 + 1.79, 0, -p.y / 1000)); });
  others.frustumCulled = false;
  scene.add(others);

  /* Ball: swirled resin under polish, with three holes. One picture for each player colour. */
  const balls = {};
  const ballMat = (hex) => {
    if (balls[hex]) return balls[hex];
    const c = new T.Color(hex), rgb = [c.r, c.g, c.b].map((v) => Math.pow(v, 1 / 2.2) * 255);
    const pic = S.canvas(1024, 512, (g, W, H) => {
      g.drawImage(S.pixels(512, 256, (x, y) => {
        const u = x / 512 * 6, v = y / 256 * 3;
        const a = Noise.fbm(u, v, 6, 3, 4), n = Noise.fbm(u + a * 3 + 6, v + a * 2 + 3, 6, 3, 5);
        const vein = Math.pow(1 - Math.abs(n * 2 - 1), 9), deep = 0.28 + n * 0.85;
        return rgb.map((k) => Math.min(255, k * deep + vein * 150));
      }), 0, 0, W, H);
      g.fillStyle = '#050508';
      for (const [x, y, r] of [[W * 0.735, H * 0.42, 13], [W * 0.765, H * 0.42, 13], [W * 0.75, H * 0.52, 15]]) {
        g.beginPath(); g.ellipse(x, y, r, r, 0, 0, 7); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.stroke();
      }
    });
    return (balls[hex] = new T.MeshPhysicalMaterial({ map: S.texture(pic), roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25 }));
  };
  const ball = add(new T.SphereGeometry(0.108, 48, 32), ballMat('#d32f3f'));
  ball.castShadow = true;

  /* Reflections in the lacquer: the same things upside down, seen through the lane */
  const under = new T.Group();
  under.scale.y = -1;
  scene.add(under);
  const mirrored = pinMat.clone(); // cut off at the edges of the lane
  mirrored.clippingPlanes = [new T.Plane(new T.Vector3(1, 0, 0), 0.533), new T.Plane(new T.Vector3(-1, 0, 0), 0.533)];
  const pins2 = new T.InstancedMesh(pinGeo, mirrored, 10);
  pins2.instanceMatrix = pins.instanceMatrix; pins2.frustumCulled = false; under.add(pins2);
  const ball2 = add(ball.geometry, ball.material, 0, 0, 0, under);

  /* The bar that sweeps fallen pins away */
  const sweep = add(new T.BoxGeometry(1.24, 0.16, 0.05), new T.MeshStandardMaterial({ color: '#c9ccd6', metalness: 0.85, roughness: 0.3 }), 0, 2, -5.6);
  sweep.castShadow = true;

  /* Lamps with soft shadows */
  const spot = (color, power, x, y, z, tx, tz, angle, res, soft) => {
    const l = new T.SpotLight(color, power, 0, angle, 1, 1.6);
    l.position.set(x, y, z); l.target.position.set(tx, 0, tz);
    l.castShadow = true;
    l.shadow.mapSize.set(res, res); l.shadow.radius = soft; l.shadow.bias = -0.0004; l.shadow.normalBias = 0.012;
    l.shadow.camera.near = 0.5; l.shadow.camera.far = 9;
    scene.add(l, l.target);
    return l;
  };
  spot('#fff1de', 120, -0.95, 2.3, -3.9, 0.05, -6.4, 0.44, 1024, 4);
  const key = spot('#fff0dc', 26, -1.1, 3, 1.6, 0, -1.2, 0.62, 1024, 5);
  scene.environmentIntensity = 0.62;

  return { kind: 'alley', scene, camera, pins, ball, ball2, ballMat, sweep, key, mat4 };
}

App.register({
  id: 'bowling', name: 'Bowling', counts: [2, 4], computer: true,
  icon: '<svg viewBox="0 0 100 76"><g stroke="#22265c" stroke-width="3" fill="#fff"><path d="M27 6c6 0 8 6 6 13-2 6 0 9 3 15 4 9 2 22-3 30H21c-5-8-7-21-3-30 3-6 5-9 3-15-2-7 0-13 6-13z"/><path d="M55 6c6 0 8 6 6 13-2 6 0 9 3 15 4 9 2 22-3 30H49c-5-8-7-21-3-30 3-6 5-9 3-15-2-7 0-13 6-13z"/></g><path d="M20 23h14M48 23h14" stroke="#d32f3f" stroke-width="5"/><circle cx="74" cy="50" r="20" fill="#2360cf" stroke="#22265c" stroke-width="3"/><g fill="#22265c"><circle cx="70" cy="42" r="3"/><circle cx="79" cy="42" r="3"/><circle cx="75" cy="51" r="3"/></g></svg>',
  rules: [
    'Slide the ball left or right, then flick it up the lane.',
    'You get two balls to knock down ten pins.',
    'All ten with one ball is a strike: your next two balls count again.',
    'All ten with two balls is a spare: your next ball counts again.',
    'The highest score wins.',
  ],
  options: [{ key: 'frames', label: 'Turns for each player', def: 5, choices: [[3, '3'], [5, '5'], [10, '10']] }],
  start(ctx) {
    ctx.turn(ctx.round % ctx.count);
    Stage3D.prepare(ctx, 'alley', buildAlley, (T, view) => playBowling(ctx, T, view));
  },
});

function playBowling(ctx, T, view) {
  const B = BowlingPhysics, F = ctx.opts.frames, LIMIT = B.HALF - 110;
  const rolls = ctx.players.map(() => []);
  const order = ctx.players.map((_, k) => (ctx.round + k) % ctx.count);
  let slot = 0, frame = 0, inFrame = [];
  Sfx.room('alley', ['drop', 'roll', 'crash', 'pin', 'gutter', 'machine', 'cheer']);
  ctx.onCleanup(() => rumble?.stop());
  let struck = false, rumble = null;
  let ball = null, x = 0, mode = 'aim', drag = null, time = 0, bank = 0, lastHit = 0;
  let pins = [], gone = [], show = null; // show: the machine clearing or setting pins
  const me = () => order[slot];
  const card = h('div.frames');
  const el = Stage3D.open(ctx, view, 'Bowling lane', 'lane');
  ctx.stage.append(card, el, h('p.on-color', null, 'Slide the ball sideways, then flick it up.'));

  const up = new T.Vector3(0, 1, 0), axis = new T.Vector3(), q = new T.Quaternion(), q2 = new T.Quaternion(), v = new T.Vector3(), one = new T.Vector3(1, 1, 1);
  const floor = new T.Plane(up, 0);
  const HOME = { z: 2.95, y: 1.5 }, cam = { ...HOME };
  view.resize = (aspect) => { view.camera.fov = aspect > 0.85 ? 33 : 37; };

  const rack = () => B.rack().map((p, id) => ({ ...p, id, tilt: 0, fall: 0, hop: 0, rise: 0, roll: 0, turn: 0, lift: 0, back: 0 }));

  /** Tip, bounce and roll a falling pin. The flat physics decides where it goes. */
  function tumble(p, dt) {
    if (!p.down) return;
    if (!p.dir) {
      const s = Math.hypot(p.vx, p.vy) || 1;
      p.dir = [p.vx / s, p.vy / s];
      p.fall = 3 + s / 420; p.rise = Math.min(2.1, s / 2300) * (0.4 + Math.random()); p.turn = (Math.random() - 0.5) * s / 300;
    }
    const lying = Math.PI / 2;
    p.fall += 16 * Math.sin(Math.max(0.15, p.tilt)) * dt;
    p.tilt += p.fall * dt;
    if (p.tilt > lying) { p.tilt = lying - (p.tilt - lying) * 0.3; p.fall *= -0.28; if (Math.abs(p.fall) < 0.8) { p.fall = 0; p.tilt = lying; } }
    p.rise -= 9.8 * dt; p.hop += p.rise * dt;
    if (p.hop < 0) { p.hop = 0; p.rise = p.rise < -0.5 ? -p.rise * 0.35 : 0; }
    const s = Math.hypot(p.vx, p.vy) / 1000;
    p.roll += s / 0.06 * dt * 0.6;
    p.turn *= 1 - 1.6 * dt; p.yaw = (p.yaw || 0) + p.turn * dt;
  }
  function placePins() {
    for (let i = 0; i < 10; i++) view.pins.setMatrixAt(i, view.mat4.makeScale(0, 0, 0));
    for (const p of [...pins, ...gone]) {
      const [dx, dy] = p.dir || [0, 1], a = p.yaw || 0;
      const ux = dx * Math.cos(a) - dy * Math.sin(a), uy = dx * Math.sin(a) + dy * Math.cos(a);
      axis.set(ux, 0, -uy);
      axis.crossVectors(up, axis);
      q.setFromAxisAngle(axis, p.tilt).multiply(q2.setFromAxisAngle(up, p.roll));
      const lean = Math.sin(p.tilt) * 0.15, deep = Math.max(0, p.y / 1000 - 7.15);
      v.set(p.x / 1000 - ux * lean, Math.sin(p.tilt) * 0.06 + p.hop + p.lift - Math.min(0.14, deep * 0.5), -(p.y / 1000 - uy * lean) - p.back);
      view.pins.setMatrixAt(p.id, view.mat4.compose(v, q, one));
    }
    view.pins.instanceMatrix.needsUpdate = true;
  }
  function placeBall(dt) {
    const b = ball || { x, y: 0, vx: 0, vy: 0 };
    const s = Math.hypot(b.vx, b.vy) / 1000;
    if (s && dt) { axis.set(b.vy, 0, b.vx).normalize().negate(); view.ball.quaternion.premultiply(q.setFromAxisAngle(axis, s * dt / 0.108)); }
    const pit = Math.max(0, b.y / 1000 - 7.2);
    b.sink = Math.min(0.09, (b.sink || 0) + (b.gutter && dt ? dt * 0.6 : 0));
    view.ball.position.set((b.gutter ? Math.sign(b.x) * Math.max(0.6, Math.min(0.655, 0.6 + b.sink)) : b.x / 1000), 0.108 - b.sink - pit * pit * 3, -b.y / 1000);
    view.ball.visible = view.ball2.visible = b.y < 7700;
    view.ball2.position.copy(view.ball.position); view.ball2.quaternion.copy(view.ball.quaternion);
  }

  view.frame = (dt) => {
    time += dt;
    let busy = false;
    if (mode === 'roll') {
      busy = true;
      bank += dt;
      while (bank >= B.STEP) {
        bank -= B.STEP;
        B.step(ball, pins, (kind, force) => {
          const pan = ball.x / 1500;
          if (kind === 'gutter') Sfx.play('gutter', 0.8, { pan });
          else if (!struck) { struck = true; Sfx.play(pins.length > 4 ? 'crash' : 'pin', 0.45 + Math.min(0.6, force / 9000), { pan }); }
          else if (time - lastHit > 0.045) { lastHit = time; Sfx.play('pin', Math.min(0.6, force / 5000), { pan, vary: 0.14 }); }
        });
      }
      if ((B.done(ball, pins) && time > 1.5) || time > 5) { mode = 'wait'; ctx.later(count, 350); }
    }
    for (const p of pins) { tumble(p, dt); if (p.down && (p.fall || p.hop)) busy = true; }
    if (show) {
      busy = true;
      show.t += dt;
      if (show.step(show.t)) { const then = show.then; show = null; then?.(); }
    }
    placePins();
    placeBall(dt);
    if (rumble) { // the ball's own noise: louder and higher when fast, softer as it goes away
      const v = ball ? Math.hypot(ball.vx, ball.vy) / 1000 : 0, near = ball ? 1 - Math.min(0.55, ball.y / 13000) : 0;
      if (mode !== 'roll' || ball.y > 7300) { rumble.stop(); rumble = null; } else rumble.set(Math.min(0.9, v / 7) * near * (ball.gutter ? 1.2 : 1), 0.6 + v / 14);
    }
    // The camera follows the ball part of the way, then drifts back.
    const near = ball && ball.y > 0 && mode !== 'aim';
    const go = near ? Math.min(1, ball.y / 6200) : 0;
    const tz = HOME.z - go * 5, ty = HOME.y - go * 0.45;
    const ease = 1 - Math.exp(-dt * (near ? 7 : 4.5));
    cam.z += (tz - cam.z) * ease; cam.y += (ty - cam.y) * ease;
    if (Math.abs(tz - cam.z) > 0.004) busy = true;
    view.camera.position.set(0, cam.y, cam.z);
    view.camera.lookAt(0, 0.0, cam.z - 6.4 + (HOME.z - cam.z) * 0.32);
    return busy || !!drag;
  };

  const smooth = (f) => { f = Math.max(0, Math.min(1, f)); return f * f * (3 - 2 * f); };
  /** Lift the standing pins, sweep the fallen ones away, put the rest back or bring a new set. */
  function machine(fresh, then) {
    const old = gone;
    view.sweep.visible = true;
    Sfx.play('machine', 0.45);
    show = {
      t: 0,
      then: () => { gone = []; view.sweep.visible = false; then(); },
      step(t) {
        const lift = smooth(t / 0.3) * 0.75;
        if (!fresh || t < 0.95) for (const p of pins) p.lift = t < 0.95 ? lift : 0.75 * (1 - smooth((t - 0.95) / 0.4));
        const push = smooth((t - 0.35) / 0.5) * 1.9;
        view.sweep.position.set(0, t < 0.95 ? 0.75 - smooth(t / 0.3) * 0.66 : 0.09 + smooth((t - 0.95) / 0.3) * 1.9, -5.6 - (t < 0.95 ? push : 1.9));
        for (const p of old) { const z = p.y / 1000; p.back = Math.max(0, 5.72 + push - z); if (z + p.back > 7.3) p.hop -= 0.03; }
        if (fresh && t >= 0.95) { if (!show.set) { show.set = true; gone = []; pins = rack(); } for (const p of pins) p.lift = 0.75 * (1 - smooth((t - 0.95) / 0.45)); }
        return t > 1.42;
      },
    };
    view.wake();
  }

  function paintCard() {
    const p = me(), sc = B.score(rolls[p], F);
    ctx.scores(ctx.players.map((k) => String(B.score(rolls[k.i], F).total)));
    card.style.gridTemplateColumns = `repeat(${F}, 1fr)`;
    card.replaceChildren(...Array.from({ length: F }, (_, f) => {
      const fr = sc.frames[f];
      let left = 10;
      const marks = (fr?.rolls || []).map((n) => {
        const fresh = left === 10;
        left -= n;
        if (left === 0) { left = 10; return fresh ? 'X' : '/'; }
        return n === 0 ? '-' : String(n);
      });
      return h(f === frame ? 'div.now' : 'div', null, h('span', null, marks.join(' ') || '\u00a0'), h('b', null, fr?.complete ? String(fr.total) : '\u00a0'));
    }));
  }

  function ready(text) {
    mode = 'aim';
    ball = null; x = 0;
    view.ball.material = view.ball2.material = view.ballMat(ctx.players[me()].hex);
    view.ball.quaternion.setFromAxisAngle(axis.set(1, 0, 0), 0.75);
    ctx.turn(me());
    if (text) ctx.status(text); else ctx.ask(me(), `${ctx.players[me()].name}, flick the ball`);
    paintCard();
    view.wake();
    ctx.bot(me(), robot);
  }

  el.addEventListener('pointerdown', (e) => {
    if (mode !== 'aim' || drag) return;
    el.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, from: view.touch(e, floor)?.x ?? 0, x0: x, path: [[e.clientX, e.clientY, e.timeStamp]] };
    view.wake();
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.path.push([e.clientX, e.clientY, e.timeStamp]);
    // Only sideways moves shift the ball. Once the finger goes up, the place is fixed.
    if (Math.abs(e.clientY - drag.path[0][1]) < 24 && !drag.up) {
      const p = view.touch(e, floor);
      if (p) x = Math.max(-LIMIT, Math.min(LIMIT, drag.x0 + (p.x - drag.from) * 1000));
    } else drag.up = true;
  });
  el.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const path = drag.path;
    drag = null;
    path.push([e.clientX, e.clientY, e.timeStamp]);
    const [ex, ey, et] = path[path.length - 1];
    const from = path.find((k) => et - k[2] < 160) || path[0];
    const dx = ex - from[0], dy = from[1] - ey, dt = Math.max(8, et - from[2]);
    const speed = dy / dt; // screen points per millisecond, upwards
    if (dy < 18 || speed < 0.15 || Math.abs(dx) > dy * 2) return;
    roll(Math.atan2(dx, dy) * 0.22, 4600 + Math.min(1, speed / 2) * 4200);
  });
  function robot(skill) {
    Bots.search(ctx, Bots.bowlingThrows(pins), (t) => Bots.bowlingScore(pins, t, skill), (best) => {
      ctx.glide(600, (f) => { x = best.x * f; view.wake(); }, () => roll(best.angle + Bots.miss(Bots.MISS.bowling[skill]), 7600));
    });
  }
  function roll(angle, speed) {
    ball = B.throwBall(x, angle, speed);
    mode = 'roll'; time = 0; bank = 0; lastHit = 0; struck = false;
    ctx.status('');
    Sfx.play('drop', 0.75);
    rumble?.stop(); rumble = Sfx.loop('roll');
    view.wake();
  }
  el.addEventListener('pointercancel', () => { drag = null; });

  function count() {
    const p = me(), before = pins.length;
    gone = pins.filter((k) => k.down);
    pins = pins.filter((k) => !k.down);
    const n = before - pins.length;
    rolls[p].push(n);
    inFrame.push(n);
    const strike = before === 10 && n === 10, clear = pins.length === 0;
    if (strike || clear) Sfx.play('cheer', 0.7, { vary: 0 });
    const text = strike ? 'STRIKE!' : clear ? 'SPARE!' : n === 0 ? 'No pins' : `${n} ${n === 1 ? 'pin' : 'pins'}`;
    ctx.status(text);
    paintCard();
    const last = frame === F - 1;
    const bonus = last && (inFrame[0] === 10 || inFrame[0] + (inFrame[1] || 0) === 10);
    const over = last ? inFrame.length === (bonus ? 3 : 2) : clear || inFrame.length === 2;
    ctx.later(() => {
      ball = { x: 0, y: 0, vx: 0, vy: 0 };
      ball = null; x = 0;
      if (over) {
        inFrame = [];
        slot++;
        if (slot === order.length) { slot = 0; frame++; }
        if (frame === F) return end();
        // The old pins leave with the sweep, standing ones too.
        gone.push(...pins); pins = [];
        return machine(true, () => ready());
      }
      machine(clear, () => ready(clear ? 'Bonus ball!' : `${text}. ${pins.length} left`));
    }, strike || clear ? 1200 : 800);
    view.wake();
  }
  function end() {
    frame = F - 1;
    const totals = rolls.map((r) => B.score(r, F).total), top = Math.max(...totals);
    const winners = ctx.players.filter((p) => totals[p.i] === top).map((p) => p.i);
    ctx.status('Game over');
    ctx.finish({ winners: winners.length === ctx.count ? [] : winners, note: `Top score: ${top}.`, delay: 300 });
  }
  pins = rack();
  view.sweep.visible = false;
  ready();
}
