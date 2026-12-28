'use strict';
/* Arms, hands and legs that move by inverse kinematics: a game says where the hand
   must be, and the elbow and shoulder angles are worked out from that. */
const Body3D = {
  /**
   * Two-bone inverse kinematics. Finds the elbow (or knee) for a hand that must reach `to`.
   * pole: the side the joint bends towards. If `to` is too far, it is pulled in. Returns the joint in `out`.
   */
  solve(T, from, to, pole, a, b, out) {
    const dir = this.v1 ||= new T.Vector3(), side = this.v2 ||= new T.Vector3();
    dir.subVectors(to, from);
    let d = dir.length() || 1e-4;
    dir.divideScalar(d);
    const max = (a + b) * 0.9995, min = Math.abs(a - b) * 1.001 + 1e-4;
    if (d > max || d < min) { d = Math.max(min, Math.min(max, d)); to.copy(from).addScaledVector(dir, d); }
    const along = (a * a - b * b + d * d) / (2 * d), out2 = Math.max(0, a * a - along * along);
    side.copy(pole).addScaledVector(dir, -pole.dot(dir));
    if (side.lengthSq() < 1e-8) side.set(0, 1, 0).addScaledVector(dir, -dir.y);
    side.normalize();
    return out.copy(from).addScaledVector(dir, along).addScaledVector(side, Math.sqrt(out2));
  },

  /**
   * One smooth limb. look: { a, b: bone lengths, radius(t): thickness from 0 at the shoulder to 1 at the wrist,
   * color(t): [r, g, b], rough }. Call limb.reach(shoulder, hand, pole) to move it.
   */
  limb(T, { a, b, radius, color, rough = 0.62, rings = 26, sides = 14 }) {
    const n = rings * sides, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), index = [];
    for (let i = 0; i < rings; i++) {
      const c = new T.Color().setRGB(...color(i / (rings - 1)), T.SRGBColorSpace);
      for (let k = 0; k < sides; k++) {
        col.set([c.r, c.g, c.b], (i * sides + k) * 3);
        if (i < rings - 1) { const p = i * sides + k, q = i * sides + (k + 1) % sides; index.push(p, p + sides, q, q, p + sides, q + sides); }
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.setIndex(index);
    const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: rough, side: T.DoubleSide }));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    const P = geo.attributes.position.array, N = geo.attributes.normal.array;
    const joint = new T.Vector3(), wrist = new T.Vector3(), p = new T.Vector3(), q = new T.Vector3(), t = new T.Vector3(), u = new T.Vector3(), w = new T.Vector3(), s = new T.Vector3(), e = new T.Vector3();
    const share = a / (a + b), bend = 0.13;
    const at = (f, from, out) => {
      if (f < share - bend) return out.lerpVectors(from, joint, f / share);
      if (f > share + bend) return out.lerpVectors(joint, wrist, (f - share) / (1 - share));
      s.lerpVectors(from, joint, (share - bend) / share); e.lerpVectors(joint, wrist, bend / (1 - share));
      const k = (f - share + bend) / (2 * bend);
      return out.copy(s).multiplyScalar((1 - k) * (1 - k)).addScaledVector(joint, 2 * k * (1 - k)).addScaledVector(e, k * k);
    };
    mesh.joint = joint; mesh.wrist = wrist;
    mesh.reach = (from, to, pole) => {
      wrist.copy(to);
      Body3D.solve(T, from, wrist, pole, a, b, joint);
      t.subVectors(wrist, from); w.subVectors(joint, from).cross(t);
      if (w.lengthSq() < 1e-10) w.crossVectors(pole, t);
      w.normalize();
      for (let i = 0; i < rings; i++) {
        const f = i / (rings - 1);
        at(f, from, p); at(Math.min(1, f + 0.01), from, q); t.copy(q); at(Math.max(0, f - 0.01), from, q); t.sub(q).normalize();
        u.crossVectors(t, w).normalize();
        const r = radius(f);
        for (let k = 0; k < sides; k++) {
          const g = k / sides * Math.PI * 2, c = Math.cos(g), d = Math.sin(g), o = (i * sides + k) * 3;
          N[o] = u.x * c + w.x * d; N[o + 1] = u.y * c + w.y * d; N[o + 2] = u.z * c + w.z * d;
          P[o] = p.x + N[o] * r; P[o + 1] = p.y + N[o + 1] * r; P[o + 2] = p.z + N[o + 2] * r;
        }
      }
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
      return mesh;
    };
    /** Change the colour, for the next player's sleeve. */
    mesh.paint = (fn) => {
      const c = new T.Color();
      for (let i = 0; i < rings; i++) { c.setRGB(...fn(i / (rings - 1)), T.SRGBColorSpace); for (let k = 0; k < sides; k++) col.set([c.r, c.g, c.b], (i * sides + k) * 3); }
      geo.attributes.color.array.set(col); geo.attributes.color.needsUpdate = true;
    };
    return mesh;
  },

  SKIN: [0.72, 0.49, 0.36],
  /** An arm in a sleeve. cut: where the sleeve ends, from 0 (shoulder) to 1 (wrist). */
  sleeve(hex, cut) {
    const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => v / 255);
    return (t) => (t < cut ? c.map((v) => v * (t > cut - 0.05 ? 0.75 : 1)) : this.SKIN);
  },
  /** long: stretches the arm without making it thicker, for reaching over a big board. */
  arm(T, hex, cut = 0.42, size = 1, long = 1) {
    const g = (t, m, s) => Math.exp(-(((t - m) / s) ** 2));
    return this.limb(T, {
      a: 0.31 * size * long, b: 0.27 * size * long, color: this.sleeve(hex, cut),
      radius: (t) => size * ((t < cut ? 0.013 : 0) + 0.029 + 0.022 * g(t, 0.12, 0.28) + 0.012 * g(t, 0.64, 0.13) - 0.004 * g(t, 0.96, 0.1)),
    });
  },

  /**
   * A hand. Fingers point to +y, the palm faces +z, the thumb is on the side given (1 is +x).
   * hand.pose([thumb, index, middle, ring, little], spread): 0 is straight, 1 is a fist.
   */
  hand(T, thumbSide = 1, size = 1) {
    const root = new T.Group(), skin = this.skinMat ||= new T.MeshStandardMaterial({ color: new T.Color().setRGB(...this.SKIN, T.SRGBColorSpace), roughness: 0.6 });
    const nail = this.nailMat ||= new T.MeshStandardMaterial({ color: '#e2b5a0', roughness: 0.3 });
    const block = (x, y, z, sx, sy, sz, power) => { // a rounded block
      const g = new T.SphereGeometry(1, 20, 14), p = g.attributes.position, f = (v) => Math.sign(v) * Math.abs(v) ** power;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i)) * sx, f(p.getY(i)) * sy, f(p.getZ(i)) * sz);
      g.computeVertexNormals();
      const m = new T.Mesh(g, skin); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; root.add(m); return m;
    };
    block(0, 0.047, 0, 0.041, 0.05, 0.0155, 0.72);
    block(thumbSide * 0.025, 0.032, 0.007, 0.019, 0.033, 0.0155, 0.9).rotation.z = -thumbSide * 0.35;
    block(0, 0.004, 0, 0.027, 0.02, 0.019, 0.9);
    const finger = (x, y, z, r, lens) => {
      const joints = [];
      let to = root;
      lens.forEach((len, i) => {
        const j = new T.Group(), w = r * (1 - i * 0.09);
        j.position.set(i ? 0 : x, i ? lens[i - 1] : y, i ? 0 : z);
        const m = new T.Mesh(new T.CapsuleGeometry(w, len, 5, 10), skin);
        m.position.y = len / 2; m.castShadow = m.receiveShadow = true;
        j.add(m); to.add(j); joints.push(j); to = j;
        if (i === lens.length - 1) { const n = new T.Mesh(new T.SphereGeometry(1, 10, 8), nail); n.scale.set(w * 0.72, w * 1.0, w * 0.3); n.position.set(0, len * 0.86, -w * 0.82); j.add(n); }
      });
      return joints;
    };
    const s = thumbSide;
    const thumb = finger(s * 0.036, 0.026, 0.006, 0.0103, [0.036, 0.027]);
    const fingers = [
      finger(s * 0.0295, 0.09, 0, 0.0092, [0.043, 0.025, 0.018]), finger(s * 0.0098, 0.095, 0, 0.0096, [0.047, 0.029, 0.019]),
      finger(-s * 0.0098, 0.091, 0, 0.0091, [0.043, 0.027, 0.019]), finger(-s * 0.0285, 0.083, 0, 0.0079, [0.034, 0.02, 0.016])];
    root.pose = (curl, spread = 0, across = 0.5) => {
      thumb[0].rotation.set(curl[0] * 0.7, s * across, -s * (0.75 - curl[0] * 0.35)); thumb[1].rotation.set(curl[0] * 0.9, 0, 0);
      fingers.forEach((f, i) => {
        const c = curl[i + 1];
        f[0].rotation.set(c * 1.45, 0, -s * (1.5 - i) * spread * 0.13);
        f[1].rotation.x = c * 1.75; f[2].rotation.x = c * 1.1;
      });
      return root;
    };
    root.fingers = fingers; root.thumb = thumb;
    root.scale.setScalar(size);
    return root.pose([0.2, 0.2, 0.2, 0.2, 0.2]);
  },
  /** Turn a hand so its fingers point along `dir` and its palm faces `palm`. */
  aim(T, hand, dir, palm) {
    const y = this.v3 ||= new T.Vector3(), z = this.v4 ||= new T.Vector3(), x = this.v5 ||= new T.Vector3(), m = this.m1 ||= new T.Matrix4();
    y.copy(dir).normalize(); z.copy(palm).addScaledVector(y, -palm.dot(y)).normalize(); x.crossVectors(y, z);
    hand.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z));
  },
  /** Stretch a straight part, such as a bow string, between two points. The part must be 1 long, along y. */
  between(T, mesh, a, b) {
    const d = this.v6 ||= new T.Vector3(), up = this.up ||= new T.Vector3(0, 1, 0);
    d.subVectors(b, a);
    const len = d.length() || 1e-5;
    mesh.position.addVectors(a, b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(up, d.divideScalar(len));
    mesh.scale.y = len;
  },
};
