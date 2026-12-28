'use strict';
const Archery = {
  R: 0.61, FAR: 14, // target radius and distance in metres
  /** Points for an arrow at x, y from the middle of the target. */
  score(x, y) { const d = Math.hypot(x, y) / this.R; return d >= 1 ? 0 : 10 - Math.floor(d * 10); },
};

/** The range in 3D, in metres. The archer's eye is at 0, 1.62, 0 and the target is towards minus z. */
function buildArchery(T) {
  const S = Stage3D, A = Archery, scene = new T.Scene(), V = (x, y, z) => new T.Vector3(x, y, z);
  const camera = new T.PerspectiveCamera(46, 0.7, 0.05, 250);
  const add = (geo, mat, x = 0, y = 0, z = 0, to = scene) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  const step = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  scene.add(S.sky());
  scene.background = new T.Color('#a9c9e2');

  /* Splat-mapped field: mown lane, meadow, worn earth where people walk, sand in front of the target */
  const area = [-26, -56, 52, 60];
  const hill = (x, z) => {
    const side = step(2.6, 11, Math.abs(x)), back = step(-17, -44, z);
    return (Noise.fbm(x / 7 + 40, z / 7 + 40, 64, 64, 4) - 0.42) * 2.6 * side + side * 0.5 + back * 4.6 * (0.7 + Noise.fbm(x / 12 + 9, 3.3, 64, 64, 3) * 0.9);
  };
  const ground = S.splat({
    area, res: 512, bump: 0.05,
    layers: [{ pixel: S.ground.grass, size: 1.5, rough: 0.85 }, { pixel: S.ground.rough, size: 2.6, rough: 0.95 }, { pixel: S.ground.sand, size: 1.6, rough: 0.95 }, { pixel: S.ground.dirt, size: 2.1, rough: 0.95 }],
    weight: (u, v) => {
      const x = area[0] + u * area[2], z = area[1] + v * area[3], n = Noise.fbm(x * 0.8 + 30, z * 0.8 + 30, 64, 64, 4), wob = (n - 0.5) * 1.6;
      const lane = 1 - step(1.9, 2.5, Math.abs(x) + wob), pit = 1 - step(1.1, 1.7, Math.hypot(x * 0.75, z + A.FAR - 0.1) + wob * 0.8);
      const track = (1 - step(0.18, 0.55, Math.abs(x - 0.15 + Math.sin(z * 0.5) * 0.2) + wob * 0.5)) * 0.8, bare = step(0.6, 0.72, n) * (1 - lane) * 0.9;
      const dirt = Math.max(track * lane, bare) * (1 - pit);
      return [lane * (1 - pit) * (1 - dirt), (1 - lane) * (1 - dirt) * (1 - pit), pit, dirt];
    },
  });
  scene.add(S.terrain(ground, area, 104, 120).shape(hill));
  scene.add(S.blades(5200, () => {
    const s = Math.random() < 0.5 ? -1 : 1, x = s * (2.1 + Math.random() ** 1.6 * 8), z = -2 - Math.random() * 20;
    return [x, hill(x, z) - 0.01, z, 0.12 + Math.random() * 0.3];
  }, 0.011));

  /* Trees along the back: trunks and leafy crowns */
  const bark = new T.MeshStandardMaterial({ map: S.texture(S.pixels(64, 128, S.ground.dirt)), roughness: 0.95 });
  const leaf = new T.MeshStandardMaterial({
    map: S.texture(S.pixels(256, 256, (x, y) => { const c = S.ground.rough(x, y); return [c[0] * 0.8, c[1] * 1.0, c[2] * 0.7]; }), true, [4, 3]),
    normalMap: S.texture(S.bumps(256, 256, (x, y) => Noise.fbm(x / 9, y / 9, 28, 28, 3), 8), false, [4, 3]), roughness: 0.9,
  });
  const crown = new T.SphereGeometry(1, 22, 16);
  { const p = crown.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.75 + Noise.fbm(p.getX(i) * 2.2 + 20, p.getY(i) * 2.2 + p.getZ(i) * 3 + 20, 64, 64, 4) * 0.55; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } crown.computeVertexNormals(); }
  const crowns = new T.InstancedMesh(crown, leaf, 66), trunks = new T.InstancedMesh(new T.CylinderGeometry(0.1, 0.2, 3, 8), bark, 22), o = new T.Object3D(), tone = new T.Color();
  for (let i = 0; i < 22; i++) {
    const r = (k) => Noise.one(i * 3.7 + k * 11.3, k * 5.1, 9999, 9999), side = i % 2 ? 1 : -1, x = i < 12 ? -20 + i * 3.6 + r(1) * 2 : side * (5.5 + r(2) * 6), z = i < 12 ? -30 - r(3) * 9 : -13 - r(4) * 14, y = hill(x, z), s = 0.9 + r(5) * 0.9;
    o.rotation.set(0, r(6) * 6, 0); o.position.set(x, y + 1.2 * s, z); o.scale.setScalar(s); o.updateMatrix(); trunks.setMatrixAt(i, o.matrix);
    for (let k = 0; k < 3; k++) {
      o.position.set(x + (k - 1) * 0.8 * s, y + (2.9 + (k === 1 ? 0.9 : 0)) * s, z + (r(k + 7) - 0.5) * s); o.scale.set(1.35 * s, (1.3 + r(k + 9) * 0.4) * s, 1.35 * s); o.rotation.y = r(k + 12) * 6; o.updateMatrix();
      crowns.setMatrixAt(i * 3 + k, o.matrix); crowns.setColorAt(i * 3 + k, tone.setRGB(0.75 + r(k + 3) * 0.5, 0.8 + r(k + 4) * 0.3, 0.7));
    }
  }
  crowns.frustumCulled = trunks.frustumCulled = false; crowns.castShadow = true;
  scene.add(crowns, trunks);

  /* Target: printed face on coiled straw, on a wooden stand */
  const target = new T.Group(); target.position.set(0, 1.32, -A.FAR); target.rotation.x = -0.1; scene.add(target);
  const bands = ['#f4f2ec', '#f4f2ec', '#1d1e24', '#1d1e24', '#2f86d0', '#2f86d0', '#d3222c', '#d3222c', '#f6c51f', '#f6c51f'], N = 1024;
  const face = S.canvas(N, N, (g) => {
    g.fillStyle = '#efe9da'; g.fillRect(0, 0, N, N); g.translate(N / 2, N / 2);
    bands.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(0, 0, N / 2 * (1 - i / 10), 0, 7); g.fill(); g.strokeStyle = i === 3 ? '#f4f2ec' : '#1d1e24'; g.lineWidth = 3; g.stroke(); });
    g.lineWidth = 3; g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.moveTo(0, -9); g.lineTo(0, 9); g.stroke();
    g.globalCompositeOperation = 'multiply';
    g.drawImage(S.pixels(512, 512, (x, y) => { const v = 214 + Noise.fbm(x / 34, y / 34, 15, 15, 5) * 56; return [v, v, v - 5]; }), -N / 2, -N / 2, N, N);
  });
  const paper = add(new T.CircleGeometry(A.R, 72), new T.MeshStandardMaterial({ map: S.texture(face), roughness: 0.85, normalMap: S.texture(S.bumps(256, 256, (x, y) => Noise.fbm(x / 22, y / 22, 12, 12, 4), 3), false) }), 0, 0, 0.004, target); paper.castShadow = false;
  const coil = S.texture(S.bumps(256, 256, (x, y) => Math.abs(Math.sin(y / 256 * Math.PI * 6)) + Noise.one(x / 3, y / 9, 85, 28) * 0.5, 4), false, [10, 1]);
  const straw = new T.MeshStandardMaterial({ color: '#c79a4e', roughness: 0.95, normalMap: coil });
  add(new T.CylinderGeometry(A.R + 0.09, A.R + 0.09, 0.16, 64).rotateX(Math.PI / 2), straw, 0, 0, -0.082, target);
  for (let i = 0; i < 2; i++) add(new T.TorusGeometry(A.R + 0.035 + i * 0.045, 0.026, 10, 80), straw, 0, 0, -0.004 - i * 0.02, target);
  const wood = S.wood([148, 100, 62], { gloss: 0.7, coat: 0 });
  for (const [x, z, a, b] of [[-0.42, -0.1, 0.17, 0], [0.42, -0.1, -0.17, 0], [0, -0.52, 0, -0.32]]) { const leg = add(new T.BoxGeometry(2.5, 0.075, 0.06).rotateZ(Math.PI / 2), wood, x * 1.18, 0.98, -A.FAR + z - 0.12); leg.rotation.set(b, 0, a); }
  add(new T.BoxGeometry(1.36, 0.08, 0.06), wood, 0, 0.62, -A.FAR - 0.09);

  /* The sponsor's board beside the target */
  { const ad = S.brand(2.1, { plate: '#121318' }), x = -1.88, z = -A.FAR + 1.2, y = hill(x, z); ad.position.set(x, y + 0.72, z); ad.rotation.y = 0.12; ad.castShadow = true; scene.add(ad);
    for (const s of [-0.85, 0.85]) add(new T.BoxGeometry(0.07, 1.05, 0.05), wood, x + s, y + 0.45, z - 0.05 - s * 0.12); }

  /* Rope posts beside the lane, and the wind sock */
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) add(new T.CylinderGeometry(0.035, 0.04, 0.8, 12), wood, s * 2.35, 0.36 + hill(s * 2.35, -3.5 - i * 3.6), -3.5 - i * 3.6);
  add(new T.CylinderGeometry(0.03, 0.035, 3.3, 14), new T.MeshStandardMaterial({ color: '#eef0f2', roughness: 0.35 }), 1.75, 1.6, -A.FAR + 1.6);
  const sockPic = S.texture(S.canvas(16, 128, (g) => { for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#f6f3ec' : '#e2452c'; g.fillRect(0, i * 25.6, 16, 26); } }));
  const sockGeo = new T.CylinderGeometry(0.07, 0.17, 1.15, 20, 12, true).rotateZ(-Math.PI / 2).translate(0.575, 0, 0), rest = sockGeo.attributes.position.array.slice();
  const sock = add(sockGeo, new T.MeshStandardMaterial({ map: sockPic, roughness: 0.8, side: T.DoubleSide }), 1.75, 3.15, -A.FAR + 1.6);
  const blow = (wind, t) => {
    const f = Math.min(1, Math.abs(wind) / 9), p = sockGeo.attributes.position, droop = 1.15 * (1 - f) + 0.12;
    for (let i = 0; i < p.count; i++) {
      const x = rest[i * 3], a = droop * Math.min(1, x * 1.6) + Math.sin(t * (4 + f * 5) - x * 5) * 0.1 * x;
      p.setXYZ(i, x * Math.cos(a) + rest[i * 3 + 1] * Math.sin(a), rest[i * 3 + 1] * Math.cos(a) - x * Math.sin(a), rest[i * 3 + 2] + Math.sin(t * 3 - x * 4) * 0.05 * x);
    }
    p.needsUpdate = true; sockGeo.computeVertexNormals();
    sock.rotation.y = wind > 0 ? 0 : Math.PI;
  };

  /* Bow: a recurve with laminated limbs that bend, and a string that follows the hand */
  const bow = new T.Group(); scene.add(bow);
  const yew = S.wood([170, 84, 40], { gloss: 0.32, coat: 1 }), black = new T.MeshPhysicalMaterial({ color: '#17181d', roughness: 0.35, clearcoat: 0.8 }), leather = new T.MeshStandardMaterial({ color: '#3b241a', roughness: 0.85, normalMap: S.texture(S.bumps(128, 128, (x, y) => Math.abs(Math.sin((x + y) / 128 * Math.PI * 8)), 2.5), false, [2, 4]) });
  const riserCurve = new T.CatmullRomCurve3([V(0, -0.27, 0.03), V(0, -0.15, -0.015), V(0, 0, 0.012), V(0, 0.09, -0.02), V(0, 0.27, 0.03)]);
  const riser = new T.TubeGeometry(riserCurve, 40, 0.019, 14); riser.scale(0.85, 1, 1.35); add(riser, yew, 0, 0, 0, bow);
  add(new T.CapsuleGeometry(0.02, 0.09, 6, 16), leather, 0, -0.005, 0.014, bow);
  const M = 18, limbs = [1, -1].map((s) => {
    const g = new T.BoxGeometry(1, 1, 1, 1, M, 1), m = add(g, black, 0, 0, 0, bow);
    m.frustumCulled = false;
    const p = g.attributes.position, base = p.array.slice(), tip = V();
    return { tip, bend(pull) {
      // The limb is an arc that curls back towards the archer as the string comes back.
      const line = []; let y = 0.25, z = 0.022, a = 0.12;
      for (let i = 0; i <= M; i++) { const f = i / M; line.push([y, z, a]); a = 0.1 + f * (0.42 + pull * 0.95) - Math.max(0, f - 0.68) * (2.9 - pull * 0.9); y += Math.cos(a) * 0.5 / M; z += Math.sin(a) * 0.5 / M; }
      for (let i = 0; i < p.count; i++) {
        const f = base[i * 3 + 1] + 0.5, q = line[Math.round((s > 0 ? f : 1 - f) * M)], w = 0.036 - 0.02 * (s > 0 ? f : 1 - f), h2 = base[i * 3 + 2] * 0.011;
        p.setXYZ(i, base[i * 3] * w, s * (q[0] - Math.sin(q[2]) * h2), q[1] + Math.cos(q[2]) * h2);
      }
      p.needsUpdate = true; g.computeVertexNormals();
      const e = line[M]; tip.set(0, s * (e[0] - 0.012), e[1] + 0.004);
    } };
  });
  const cordMat = new T.MeshStandardMaterial({ color: '#f2efe4', roughness: 0.6 }), cord = [0, 1].map(() => add(new T.CylinderGeometry(0.0018, 0.0018, 1, 6), cordMat, 0, 0, 0, bow));

  /* Arrows: carbon shaft, steel point, three feathers in the player's colour. The point is at the origin, facing minus z. */
  const shaftMat = new T.MeshPhysicalMaterial({ color: '#23252c', roughness: 0.35, clearcoat: 0.9 }), tipMat = new T.MeshStandardMaterial({ color: '#dfe3ea', metalness: 1, roughness: 0.2 }), pale = new T.MeshStandardMaterial({ color: '#f5f4ee', roughness: 0.7, side: T.DoubleSide }), hued = new T.MeshStandardMaterial({ color: '#d32f3f', roughness: 0.7, side: T.DoubleSide });
  const feather = new T.Shape(); feather.moveTo(0, 0); feather.quadraticCurveTo(0.03, 0.018, 0.075, 0.017); feather.lineTo(0.085, 0); feather.closePath();
  const LEN = 0.78, featherGeo = new T.ShapeGeometry(feather, 6).rotateY(-Math.PI / 2).translate(0, 0.0032, LEN - 0.12);
  const makeArrow = () => {
    const g = new T.Group();
    add(new T.CylinderGeometry(0.0036, 0.0036, LEN - 0.03, 10).rotateX(Math.PI / 2), shaftMat, 0, 0, LEN / 2 + 0.015, g);
    add(new T.CylinderGeometry(0.0042, 0.0006, 0.035, 10).rotateX(Math.PI / 2), tipMat, 0, 0, 0.0175, g);
    add(new T.CylinderGeometry(0.0045, 0.0038, 0.018, 10).rotateX(Math.PI / 2), hued, 0, 0, LEN, g);
    for (let i = 0; i < 3; i++) add(featherGeo, i ? pale : hued, 0, 0, 0, g).rotation.z = i * Math.PI * 2 / 3;
    scene.add(g); return g;
  };
  const arrows = Array.from({ length: 10 }, makeArrow);
  arrows.forEach((a) => { a.visible = false; });

  /* Arms */
  const B = Body3D, left = B.arm(T, '#d32f3f', 0.5), right = B.arm(T, '#d32f3f', 0.5), lh = B.hand(T, 1), rh = B.hand(T, -1);
  const guard = add(new T.CylinderGeometry(0.041, 0.036, 0.13, 20, 1, true), leather, 0, 0, 0);
  scene.add(left, right, lh, rh);

  /* Sight */
  const flat = (color) => new T.MeshBasicMaterial({ color, depthTest: false, transparent: true, toneMapped: false }), sight = new T.Group(), tint = flat('#d32f3f');
  for (const [r, w, m] of [[0.085, 0.014, flat('#ffffff')], [0.085, 0.0075, tint], [0.008, 0.008, flat('#ffffff')]]) { const k = new T.Mesh(new T.RingGeometry(Math.max(0, r - w), r + w, 36), m); k.renderOrder = 20; sight.add(k); }
  scene.add(sight);

  const sun = S.sun(scene, [-7, 9, 5], [0, 0.5, -A.FAR + 1.5], 4.2, 3.4), near = new T.Group();
  scene.add(near);
  scene.environmentIntensity = 0.7;

  const grip = V(), nock = V(), dirv = V(), t1 = V(), t2 = V(), palm = V(), pole = V(), q = new T.Quaternion(), fwd = V(0, 0, -1), UP = V(0, 1, 0);
  /** Hold the bow so that the arrow points at `at`. pull: 0 to 1. loose: how far the right hand has gone back after the shot. */
  const hold = (at, pull, loose, sway) => {
    const eye = camera.position;
    // The nock is under the eye and comes back to the chin. The bow hand is straight in front of it.
    const back = 0.24 + pull * 0.28;
    nock.set(eye.x + 0.035, eye.y - 0.2 + pull * 0.02, eye.z - 0.4);
    dirv.subVectors(at, nock).normalize();
    grip.copy(nock).addScaledVector(dirv, 0.66 - 0.08 * (1 - pull)); grip.y += sway;
    dirv.subVectors(at, grip).normalize();
    bow.position.copy(grip); bow.quaternion.setFromUnitVectors(fwd, dirv); bow.quaternion.multiply(q.setFromAxisAngle(fwd, 0.1));
    limbs.forEach((l) => l.bend(pull));
    const free = loose > 0, stringZ = free ? limbs[0].tip.z : Math.max(limbs[0].tip.z, back + 0.02);
    t1.set(0, 0.012, stringZ);
    cord.forEach((c, i) => B.between(T, c, limbs[i].tip, t1));
    bow.updateMatrixWorld();
    const held = t2.copy(t1).applyMatrix4(bow.matrixWorld);
    /* Left hand around the grip */
    const wl = pole.set(0.012, -0.045, 0.075).applyMatrix4(bow.matrixWorld);
    lh.position.copy(wl); B.aim(T, lh, palm.set(-0.1, 0.62, -0.8).applyQuaternion(bow.quaternion), nock.set(1, 0.1, 0.1).applyQuaternion(bow.quaternion));
    lh.pose([0.3, 0.78, 0.82, 0.86, 0.9], 0, 0.9);
    left.reach(nock.set(eye.x - 0.21, eye.y - 0.27, eye.z + 0.05), wl, palm.set(-0.75, -0.65, 0.1));
    B.between(T, guard, t1.lerpVectors(left.joint, left.wrist, 0.45), t1.clone().lerpVectors(left.joint, left.wrist, 0.92)); guard.scale.y = 1;
    /* Right hand: three fingers hooked on the string. After the shot it slides back past the ear. */
    const wr = nock.copy(held).addScaledVector(dirv, -0.118 - loose * 0.13); wr.x += 0.012 + loose * 0.07; wr.y -= 0.012;
    rh.position.copy(wr); B.aim(T, rh, dirv, palm.set(-1, 0.05, 0.1));
    const open = 1 - Math.min(1, loose * 3);
    rh.pose([0.5, 0.2 + 0.42 * open, 0.2 + 0.45 * open, 0.2 + 0.45 * open, 0.75], 0.2, 0.9);
    right.reach(palm.set(eye.x + 0.23, eye.y - 0.26, eye.z + 0.12), wr, pole.set(0.9, 0.12, 0.25));
    return held;
  };
  const dress = (hex) => { hued.color.set(hex); tint.color.set(hex); left.paint(B.sleeve(hex, 0.5)); right.paint(B.sleeve(hex, 0.5)); };
  return { kind: 'day', scene, camera, target, arrows, hold, dress, blow, sight, sun, dirv, LEN, resize: (a) => { camera.fov = a < 0.8 ? 46 : 40; } };
}

App.register({
  id: 'archery', name: 'Archery', counts: [2, 4], computer: true,
  icon: '<svg viewBox="0 0 100 76"><circle cx="38" cy="38" r="33" fill="#fff" stroke="#22265c" stroke-width="3"/><circle cx="38" cy="38" r="26" fill="#2360cf"/><circle cx="38" cy="38" r="18" fill="#d32f3f"/><circle cx="38" cy="38" r="9" fill="#ffb81c"/><path d="M39 38h42" stroke="#22265c" stroke-width="4.5" stroke-linecap="round"/><path d="M78 38l8-9h10l-6 9 6 9H86z" fill="#0f7f55"/></svg>',
  rules: [
    'Touch the field and pull down to draw the bow. Pull further to aim higher.',
    'Move your finger left or right to aim. The arrow points the other way, like a real bow.',
    'The wind pushes the arrow. Aim a little against it, then let go.',
    'The middle is 10 points. Everyone gets the same wind. The most points wins.',
  ],
  options: [{ key: 'arrows', label: 'Arrows for each player', def: 3, choices: [[3, '3'], [6, '6'], [9, '9']] }],
  start(ctx) { Stage3D.prepare(ctx, 'archery', buildArchery, (T, view) => playArchery(ctx, T, view)); },
});

function playArchery(ctx, T, view) {
  const N = ctx.opts.arrows, A = Archery, UNIT = A.R / 92; // aiming is worked out on a target 92 wide
  const pts = Array(ctx.count).fill(0);
  const wind = Array.from({ length: N }, () => (rand(2) ? 1 : -1) * (1 + rand(9)));
  let slot = 0, k = 0, clock = 0, mode = 'aim', pull = null, power = 0, loose = 0, fly = null, stuck = 0, shake = 0;
  const who = () => (ctx.round + slot) % ctx.count;
  Sfx.room('open', ['creak', 'bow', 'fly', 'straw', 'sand', 'cheer', 'wind']);
  const air = Sfx.loop('wind');
  ctx.onCleanup(() => air.stop(0.2));
  const el = Stage3D.open(ctx, view, 'Archery target', 'outdoors');
  const note = h('p.on-color');
  ctx.stage.append(el, note);
  const aimAt = new T.Vector3(), from = new T.Vector3(), to = new T.Vector3(), pos = new T.Vector3(), ahead = new T.Vector3(), look = new T.Vector3(0, 1.45, -A.FAR), cam = new T.Vector3(0, 1.62, 0), minusZ = new T.Vector3(0, 0, -1);

  /** Where the bow points, in target units from the middle. Down is positive, as on the screen. */
  function aim() {
    const wob = 3 + Math.min(9, (clock - pull.t) * 1.6);
    return [-pull.dx * 1.15 + Math.sin(clock * 2.7) * wob, 130 - pull.dy * 1.15 + Math.cos(clock * 3.7) * wob];
  }
  const world = (x, y, out) => view.target.localToWorld(out.set(x * UNIT, -y * UNIT, 0));

  view.frame = (dt) => {
    clock += dt;
    const w = wind[Math.min(k, N - 1)];
    view.blow(w, clock);
    const ease = (r) => 1 - Math.exp(-dt * r);
    const drawn = pull && pull.dy > 12;
    power += ((pull ? Math.min(1, Math.max(0, pull.dy) / 130) : 0) - power) * (pull ? ease(16) : 1);
    const [x, y] = drawn ? aim() : [0, 60];
    world(x, y, to);
    aimAt.lerp(to, aimAt.lengthSq() ? ease(drawn ? 22 : 5) : 1);
    view.sight.visible = !!drawn;
    if (drawn) { view.sight.position.copy(aimAt); view.sight.position.z += 0.05; view.sight.scale.setScalar(1); }

    /* Camera: leans in as the bow is drawn, then follows the arrow */
    const close = fly ? (fly.t < 1 ? 0.62 * fly.t ** 1.4 : 0.62) : 0;
    cam.x += (0 - cam.x) * ease(4); cam.z += ((fly ? -A.FAR * close : -power * 0.05) - cam.z) * ease(fly ? 16 : 5);
    look.lerp(pos.set(fly ? 0 : aimAt.x * 0.25, fly ? 1.36 : 1.5 + (aimAt.y - 1.3) * 0.12, -A.FAR), ease(6));
    view.camera.position.copy(cam); view.camera.lookAt(look);
    if (cam.z > -0.6) { view.camera.fov += ((view.camera.aspect < 0.8 ? 46 : 40) - power * 11 - view.camera.fov) * ease(5); view.camera.updateProjectionMatrix(); }

    /* Bow, string and arms */
    loose = mode === 'aim' ? Math.max(0, loose - dt * 3) : Math.min(1, loose + dt * 7);
    shake *= Math.exp(-dt * 9);
    const eye = view.camera.position.clone();
    view.camera.position.set(0, 1.62, -power * 0.05); // the archer stays when the camera flies with the arrow
    const held = view.hold(aimAt, power + Math.sin(clock * 90) * shake * 0.05, mode === 'aim' ? 0 : Math.max(0.01, loose), Math.sin(clock * 1.6) * 0.002);
    view.camera.position.copy(eye);
    const next = view.arrows[stuck];
    if (!fly) {
      next.visible = mode === 'aim';
      if (next.visible) { next.position.copy(held).addScaledVector(view.dirv, view.LEN); next.quaternion.setFromUnitVectors(minusZ, view.dirv); next.scale.setScalar(1); }
    } else {
      fly.t += dt / 0.5;
      const f = Math.min(1, fly.t), a = view.arrows[fly.i];
      const at = (s, out) => { out.lerpVectors(from, to.copy(fly.end), s); out.y += Math.sin(s * Math.PI) * 0.5; out.x -= (1 - s) * s * fly.push * UNIT * 0.8; return out; };
      a.visible = true; a.scale.set(1.8, 1.8, 1);
      if (f < 1) { at(f, a.position); at(Math.min(1, f + 0.02), ahead).sub(a.position).normalize(); if (f < 0.97) { a.quaternion.setFromUnitVectors(minusZ, ahead); a.rotateZ(f * 22); } } else {
        if (!fly.done) { fly.done = true; a.position.copy(fly.end).addScaledVector(ahead, fly.points ? 0.09 : 0); fly.rest = a.quaternion.clone(); land(fly); }
        const s = Math.exp(-(fly.t - 1) * 4) * Math.sin(fly.t * 38) * 0.035;
        a.quaternion.copy(fly.rest); a.rotateX(s);
      }
    }
    return true;
  };

  const scale = () => 360 / el.clientWidth; // finger moves are measured on a screen 360 wide
  el.addEventListener('pointerdown', (e) => {
    if (mode !== 'aim' || pull) return;
    el.setPointerCapture(e.pointerId);
    pull = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, t: clock, creak: false };
  });
  el.addEventListener('pointermove', (e) => {
    if (pull?.id !== e.pointerId) return;
    pull.dx = (e.clientX - pull.x) * scale(); pull.dy = (e.clientY - pull.y) * scale();
    if (pull.dy > 40 && !pull.creak) { pull.creak = true; Sfx.play('creak', 0.35); }
  });
  el.addEventListener('pointercancel', () => { pull = null; });
  el.addEventListener('pointerup', (e) => {
    if (pull?.id === e.pointerId) letGo();
  });
  function robot(skill) {
    const off = Bots.MISS.archery[skill], dx = (wind[k] * 5 + Bots.miss(off)) / 1.15, dy = Math.max(30, (130 + Bots.miss(off)) / 1.15);
    pull = { id: 'computer', x: 0, y: 0, dx: 0, dy: 0, t: clock, creak: true };
    Sfx.play('creak', 0.35);
    ctx.glide(1000, (f) => { pull.dx = dx * f; pull.dy = dy * f; }, () => ctx.later(letGo, 250 + rand(350)));
  }
  function letGo() {
    const [x, y] = aim(), ok = pull.dy > 12;
    pull = null;
    if (!ok) return;
    mode = 'fly'; loose = 0; shake = 1;
    const push = wind[k] * 5, hx = x + push, points = A.score(hx * UNIT, y * UNIT), a = view.arrows[stuck], end = world(hx, y, new T.Vector3());
    from.copy(a.position);
    if (!points) { // past the target: on until it meets the ground, or the straw edge
      const edge = Math.hypot(hx, y) * UNIT < A.R + 0.08;
      if (!edge) { const d = end.clone().sub(from).normalize(), on = Math.max(1.2, Math.min(9, end.y / 0.16)); end.addScaledVector(d, on); end.y = 0.02; }
    }
    fly = { t: 0, i: stuck, end, push, points };
    ctx.status('');
    Sfx.play('bow', 0.8); ctx.later(() => Sfx.play('fly', 0.35), 60);
    view.wake();
  }

  function land(f) {
    const p = f.points;
    stuck++;
    if (p) Sfx.play('straw', 0.9); else Sfx.play('sand', 0.5);
    if (p >= 9) Sfx.play('cheer', 0.55, { vary: 0 });
    pts[who()] += p;
    ctx.scores(pts);
    ctx.status(p === 10 ? 'Bullseye! 10' : p ? `${p} ${p === 1 ? 'point' : 'points'}` : 'Missed');
    mode = 'wait';
    ctx.later(() => {
      k++;
      if (k === N) {
        k = 0; slot++;
        if (slot === ctx.count) {
          slot = ctx.count - 1; k = N - 1;
          const top = Math.max(...pts), w = ctx.players.filter((q) => pts[q.i] === top).map((q) => q.i);
          return ctx.finish({ winners: w.length === ctx.count ? [] : w, note: `Top score: ${top}.`, delay: 200 });
        }
        clear();
      }
      ready();
    }, 1500);
  }
  function clear() { stuck = 0; view.arrows.forEach((a) => { a.visible = false; }); }
  function ready() {
    mode = 'aim'; fly = null; loose = 0;
    view.dress(ctx.players[who()].hex);
    air.set(0.12 + Math.abs(wind[k]) * 0.035, 0.9 + Math.abs(wind[k]) * 0.03);
    ctx.turn(who()); ctx.scores(pts);
    ctx.ask(who(), `${ctx.players[who()].name}, pull down and let go`);
    ctx.bot(who(), robot, 900);
    note.textContent = `Arrow ${k + 1} of ${N}. Wind ${Math.abs(wind[k])}, blowing ${wind[k] > 0 ? 'right' : 'left'}.`;
    view.wake();
  }
  clear();
  ready();
}
