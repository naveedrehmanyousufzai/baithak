'use strict';
/**
 * The computer players. Everything runs on the phone, with no internet.
 * Each function gets what a person would see on the screen, and a skill: 0 easy, 1 medium, 2 hard.
 * How well the computer throws, flicks and shoots is set by how far its hand misses (see MISS).
 */
const Bots = {
  pick: (list) => list[Math.floor(Math.random() * list.length)],
  /** A small mistake. Most are near 0, about two in three are smaller than size. */
  miss: (size) => size * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(Math.random() * 6.2832),
  MISS: {
    darts: [0.3, 0.15, 0.085], // share of the board
    archery: [40, 21, 8], // the target is 92 wide
    basketball: [36, 25, 16], // the ring is 30 wide
    bowling: [0.04, 0.022, 0.006], // angle
    carrom: [0.17, 0.06, 0.01], // angle
    skeeball: [[0.03, 0.4], [0.014, 0.2], [0.004, 0.06]], // angle, and speed
    golf: [0.12, 0.05, 0.016], // angle, and share of the power
  },
  /** Try a long list a little at a time, so the picture never stops. Ends with the best one. */
  search(ctx, list, score, done) {
    let i = 0, best = null, top = -Infinity;
    const some = () => {
      const stop = performance.now() + 7;
      while (i < list.length && performance.now() < stop) { const v = score(list[i]); if (v > top) { top = v; best = list[i]; } i++; }
      if (i < list.length) ctx.later(some, 12); else done(best, top);
    };
    some();
  },

  /* ---------- Board games ---------- */
  /** Make the Box: which line to draw. taken(key) says if a line is there. */
  box(n, taken, players, skill) {
    const free = [], sides = [];
    for (let y = 0; y <= n; y++) for (let x = 0; x < n; x++) if (!taken(`h,${x},${y}`)) free.push(`h,${x},${y}`);
    for (let y = 0; y < n; y++) for (let x = 0; x <= n; x++) if (!taken(`v,${x},${y}`)) free.push(`v,${x},${y}`);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const open = [`h,${x},${y}`, `h,${x},${y + 1}`, `v,${x},${y}`, `v,${x + 1},${y}`].map((k) => free.indexOf(k)).filter((i) => i >= 0);
      if (open.length) sides.push(open);
    }
    const touching = free.map((_, i) => sides.filter((b) => b.includes(i)));
    const all = free.map((_, i) => i);
    const closes = all.filter((i) => touching[i].some((b) => b.length === 1));
    const safe = all.filter((i) => !touching[i].some((b) => b.length <= 2));
    if (skill === 0) return free[closes.length && Math.random() < 0.7 ? this.pick(closes) : this.pick(all)];
    // Near the end the hard level works out every way the game can go.
    if (skill === 2 && players === 2 && free.length <= 16) return free[this.boxEnd(free.length, sides)];
    if (closes.length) return free[this.pick(closes)];
    if (safe.length) return free[this.pick(safe)];
    if (skill === 1) return free[this.pick(all)];
    // Something has to be given away: give the shortest chain.
    let best = all[0], least = Infinity;
    for (const i of shuffle(all)) {
      const gone = new Set([i]);
      let boxes = 0, more = true;
      while (more) {
        more = false;
        for (const b of sides) { const open = b.filter((k) => !gone.has(k)); if (open.length === 1) { gone.add(open[0]); boxes += touching[open[0]].filter((q) => q.every((k) => gone.has(k))).length; more = true; } }
      }
      if (boxes < least) { least = boxes; best = i; }
    }
    return free[best];
  },
  boxEnd(m, sides) {
    const masks = sides.map((b) => b.reduce((a, i) => a | (1 << i), 0)), full = (1 << m) - 1, known = new Int8Array(1 << m).fill(127);
    let first = 0;
    const value = (open, top) => { // boxes ahead for the player to move
      if (!open) return 0;
      if (known[open] !== 127 && !top) return known[open];
      let best = -99;
      for (let i = 0; i < m; i++) {
        if (!(open & (1 << i))) continue;
        let made = 0;
        for (const b of masks) if ((b & open) === (1 << i)) made++;
        const rest = value(open & ~(1 << i)), v = made ? made + rest : -rest;
        if (v > best) { best = v; if (top) first = i; }
      }
      known[open] = best;
      return best;
    };
    value(full, true);
    return first;
  },

  /** Tic tac toe on a board of n by n, three in a row wins. cells hold player numbers or null. */
  ttt(n, cells, me, players, skill) {
    const lines = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
      const l = [0, 1, 2].map((i) => [x + dx * i, y + dy * i]);
      if (l.every(([a, b]) => a >= 0 && a < n && b < n)) lines.push(l.map(([a, b]) => b * n + a));
    }
    const free = cells.flatMap((c, k) => (c === null ? [k] : []));
    const wins = (p, on = cells) => free.filter((k) => on[k] === null && lines.some((l) => l.includes(k) && l.every((c) => c === k || on[c] === p)));
    const sharp = Math.random() < [0.45, 0.85, 1][skill];
    if (!sharp) return this.pick(free);
    const mine = wins(me);
    if (mine.length) return this.pick(mine);
    for (let i = 1; i < players; i++) { const theirs = wins((me + i) % players); if (theirs.length) return this.pick(theirs); }
    if (skill === 0) return this.pick(free);
    if (n === 3 && skill === 2) {
      const on = [...cells], won = (p) => lines.some((l) => l.every((c) => on[c] === p));
      const value = (p) => { // 1 when the player to move wins
        if (won(1 - p)) return -1;
        let best = -2;
        for (let k = 0; k < 9; k++) if (on[k] === null) { on[k] = p; best = Math.max(best, -value(1 - p)); on[k] = null; if (best === 1) break; }
        return best === -2 ? 0 : best;
      };
      const scored = shuffle(free).map((k) => { on[k] = me; const v = -value(1 - me); on[k] = null; return [v, k]; });
      return scored.sort((a, b) => b[0] - a[0])[0][1];
    }
    // Two ways to win at once is best. Otherwise stay near the middle and near the own marks.
    const worth = (k) => {
      const on = [...cells];
      on[k] = me;
      let v = wins(me, on).length * 3;
      on[k] = (me + 1) % players;
      v += wins((me + 1) % players, on).length * 2;
      return v + lines.filter((l) => l.includes(k) && l.every((c) => cells[c] === null || cells[c] === me)).length * 0.4 + Math.random() * 0.5;
    };
    return free.map((k) => [worth(k), k]).sort((a, b) => b[0] - a[0])[0][1];
  },

  /** Battleship: where to fire. shots is a Map of "x,y" to hit or not. sunk is the squares of sunk ships, left the lengths still afloat. */
  sea(N, shots, sunk, left, skill) {
    const free = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!shots.has(`${x},${y}`)) free.push([x, y]);
    const open = (x, y) => x >= 0 && y >= 0 && x < N && y < N && !shots.has(`${x},${y}`);
    const burning = [...shots].filter(([k, hit]) => hit && !sunk.has(k)).map(([k]) => k.split(',').map(Number));
    const beside = burning.flatMap(([x, y]) => [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]).filter(([x, y]) => open(x, y));
    if (skill === 0) return beside.length && Math.random() < 0.6 ? this.pick(beside) : this.pick(free);
    if (skill === 1) return beside.length ? this.pick(beside) : this.pick(free);
    // Hard: count every way the ships that are left could lie.
    const heat = new Map(), hot = new Set(burning.map(String));
    for (const len of left) for (const [dx, dy] of [[1, 0], [0, 1]]) for (let y = 0; y + dy * (len - 1) < N; y++) for (let x = 0; x + dx * (len - 1) < N; x++) {
      const at = Array.from({ length: len }, (_, i) => `${x + dx * i},${y + dy * i}`);
      if (at.some((k) => shots.has(k) && !hot.has(k))) continue;
      const w = 60 ** at.filter((k) => hot.has(k)).length;
      for (const k of at) if (!shots.has(k)) heat.set(k, (heat.get(k) || 0) + w);
    }
    const best = Math.max(...heat.values());
    return (heat.size ? this.pick([...heat].filter(([, v]) => v === best))[0] : String(this.pick(free))).split(',').map(Number);
  },

  /** Ludo: which number to use, and on which piece. Returns [number, piece]. */
  ludo(st, p, numbers, skill) {
    const L = Ludo, all = L.options(st, p, numbers);
    if (Math.random() < [0.7, 0.2, 0][skill]) return this.pick(all);
    /** How many enemy pieces could land here with one throw. */
    const danger = (s2, at) => {
      if (!L.onTrack(at)) return 0;
      const here = L.ring(s2.seats[p], at);
      if (L.SAFE.has(here) || s2.at[p].filter((a) => a === at).length > 1) return 0;
      return s2.at.reduce((n, row, q) => n + (L.friends(s2, p, q) ? 0 : row.filter((a) => { const gap = L.onTrack(a) && (here - L.ring(s2.seats[q], a) + 52) % 52; return gap && gap <= 6; }).length), 0);
    };
    const gone = (at) => (at === -1 ? 0 : at === L.BEFORE ? 1 : at + 2);
    const worth = ([n, k]) => {
      const after = { ...st, kills: [...st.kills], at: st.at.map((r) => [...r]) }, from = st.at[p][k], res = L.move(after, p, k, n);
      let v = n * 0.5;
      if (res.caught.length) v += 45 + (res.opened ? 60 : 0) + gone(st.at[res.caught[0][0]][res.caught[0][1]]);
      if (res.home) v += 40;
      if (from === -1) v += 28;
      if (from <= 50 && res.to > 50) v += 24;
      if (!L.open(st, p) && res.to === L.BEFORE) v -= 6;
      v += danger(st, from) * (8 + gone(from) * 0.6) - danger(after, res.to) * (8 + gone(res.to) * 0.6);
      if (L.onTrack(res.to) && L.SAFE.has(L.ring(st.seats[p], res.to))) v += 6;
      return v + Math.random();
    };
    return all.map((o) => [worth(o), o]).sort((a, b) => b[0] - a[0])[0][1];
  },

  /** Carrom: shots worth trying, the most promising first. Each is { x, ux, uy, power }. */
  carromShots(bodies, kinds, skill) {
    const P = CarromPhysics, S = P.SIZE, out = [];
    const xs = Array.from({ length: 13 }, (_, i) => S / 2 + (i / 6 - 1) * P.REACH).filter((x) => P.free(bodies, x, P.LINE, P.STRIKER));
    const clear = (x, y, ux, uy, d, r, skip) => !bodies.some((b) => {
      if (b === skip) return false;
      const along = (b.x - x) * ux + (b.y - y) * uy;
      return along > 0 && along < d && Math.abs((b.x - x) * uy - (b.y - y) * ux) < b.r + r - 1;
    });
    for (const b of bodies) {
      if (!kinds.includes(b.kind)) continue;
      for (const px of [P.POCKET, S - P.POCKET]) for (const py of [P.POCKET, S - P.POCKET]) {
        const far = Math.hypot(px - b.x, py - b.y) || 1, nx = (px - b.x) / far, ny = (py - b.y) / far;
        const gx = b.x - nx * (b.r + P.STRIKER), gy = b.y - ny * (b.r + P.STRIKER), open = clear(b.x, b.y, nx, ny, far, b.r - 4, b);
        for (const x of xs) {
          const d = Math.hypot(gx - x, gy - P.LINE), ux = (gx - x) / d, uy = (gy - P.LINE) / d, cut = ux * nx + uy * ny;
          if (uy > -0.06 || cut < 0.25) continue;
          const cost = (d + far / cut) * (open ? 1 : 3) * (clear(x, P.LINE, ux, uy, d - 4, P.STRIKER, b) ? 1 : 3) / cut;
          const need = Math.sqrt(2 * P.DRAG * (d + far * 2.2 / (cut * cut))) / P.MAX_SPEED;
          out.push({ x, ux, uy, power: Math.max(0.1, Math.min(1, (need * 1.15 - 0.12) / 0.88)), cost });
        }
      }
    }
    out.sort((a, b) => a.cost - b.cost);
    const best = out.slice(0, [6, 20, 40][skill]).flatMap((s2) => [s2, { ...s2, power: Math.min(1, s2.power * 1.5) }]);
    // And some hard ones into the crowd, for when nothing is straight.
    for (let i = 0; i < [2, 8, 20][skill]; i++) {
      const x = this.pick(xs.length ? xs : [S / 2]), b = this.pick(bodies), d = Math.hypot(b.x - x, b.y - P.LINE), uy = (b.y - P.LINE) / d;
      if (uy < -0.06) best.push({ x, ux: (b.x - x) / d, uy, power: 0.6 + Math.random() * 0.4 });
    }
    return best.length ? best : [{ x: S / 2, ux: 0, uy: -1, power: 0.7 }];
  },
  /** Play a shot on a copy of the board and say how good it is. */
  carromScore(bodies, st, me, s2, skill) {
    const { x, ux, uy, power } = s2;
    // The hard level looks for a shot that also works when it is a little off.
    if (skill === 2) {
      const plain = this.carromScore(bodies, st, me, s2), a = Math.atan2(uy, ux);
      return plain < 5 ? plain : [-0.011, 0.011].reduce((n, off) => n + this.carromScore(bodies, st, me, { x, power, ux: Math.cos(a + off), uy: Math.sin(a + off) }), plain) / 3;
    }
    const P = CarromPhysics, copy = bodies.map((b) => ({ ...b })), v = P.MAX_SPEED * (0.12 + 0.88 * power), shot = { light: 0, dark: 0, queen: 0, striker: 0 };
    copy.push({ kind: 'striker', x, y: P.LINE, vx: ux * v, vy: uy * v, r: P.STRIKER, m: 2.2 });
    for (let i = 0; i < 4000 && P.moving(copy); i++) P.step(copy, (b) => { shot[b.kind]++; });
    const res = carromRules(st, me, shot);
    if (res.winner !== null) return res.winner === me ? 100 : -100;
    return (st.left[me] - res.st.left[me]) * 10 - (st.left[1 - me] - res.st.left[1 - me]) * 6 + (res.st.queen === me && st.queen !== me ? 15 : 0) + (res.st.queen === 'pending' ? 6 : 0) + (res.again ? 5 : 0) - shot.striker * 9 - power;
  },

  /* ---------- Sports ---------- */
  /** Darts: where to aim, as [x, y] on the board with y up. */
  darts(left, skill) {
    const D = DartBoard, at = (n, r) => { const a = D.ORDER.indexOf(n) / 20 * Math.PI * 2; return [Math.sin(a) * r, Math.cos(a) * r]; };
    if (left > 60) return at(20, skill === 2 ? 0.59 : 0.77);
    if (left === 50 && skill) return [0, 0];
    if (left <= 20) return at(left, 0.77);
    if (skill === 2 && left % 3 === 0) return at(left / 3, 0.59);
    if (skill === 2 && left <= 40 && left % 2 === 0) return at(left / 2, 0.95);
    return at(Math.min(20, left - 1), 0.77);
  },

  /** Bowling: throws to try at these pins, as { x, angle }. Speed is always 7600. */
  bowlingThrows(pins) {
    const out = [], B = BowlingPhysics;
    for (const x of [-260, -130, 0, 130, 260]) for (const p of pins) for (const off of [-70, -25, 25, 70]) out.push({ x, angle: Math.atan2(p.x + off - x, p.y) });
    return shuffle(out).slice(0, 50).filter((t) => Math.abs(t.x + Math.tan(t.angle) * B.HEAD) < B.HALF);
  },
  bowlingScore(pins, t, skill) {
    // The hard level looks for a throw that also works when it is a little off.
    if (skill === 2) {
      const plain = this.bowlingScore(pins, t);
      return plain < pins.length * 0.75 ? plain / 2 : [-0.006, 0.006].reduce((n, off) => n + this.bowlingScore(pins, { x: t.x, angle: t.angle + off }), plain) / 3;
    }
    const B = BowlingPhysics, copy = pins.map((p) => ({ ...p })), ball = B.throwBall(t.x, t.angle, 7600);
    for (let i = 0; i < 1500 && !B.done(ball, copy); i++) B.step(ball, copy);
    return copy.filter((p) => p.down).length - Math.abs(t.x) / 5000;
  },

  /** Skeeball: rolls to try, as { x, angle, speed }. */
  skeeRolls(limit, skill) {
    const out = [], K = Skee;
    for (const x of skill === 2 ? [0, 0, -limit, limit] : skill ? [0, 0.12, -0.12] : [0]) for (let i = 0; i < 20; i++) out.push({ x, angle: Bots.miss(0.008), speed: K.SLOW + 0.3 + Math.random() * (K.FAST - K.SLOW - 0.3) });
    return out;
  },
  /** The points a roll brings on average, when the hand is a little off. */
  skeeScore({ x, angle, speed }, skill) {
    const K = Skee, [turn, push] = this.MISS.skeeball[skill];
    let sum = 0;
    for (const [a, s2] of skill ? [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0]]) { const b = K.roll(x, angle + a * turn, speed + s2 * push); let r; while (r === undefined) r = K.step(b); sum += r === 'back' ? 0 : r; }
    return sum;
  },

  /** Mini golf: how far every place is from the cup, going around the walls and the water. Squares of 10. */
  golfMap(hole) {
    const G = GolfCourse, w = G.W / 10, hh = G.H / 10, far = new Float32Array(w * hh).fill(1e6);
    const shut = (x, y) => [...(hole.walls || []), ...(hole.water || [])].some(([a, b, c, d]) => x > a - 6 && x < a + c + 6 && y > b - 6 && y < b + d + 6) || (hole.posts || []).some(([a, b, r]) => Math.hypot(x - a, y - b) < r + 5);
    const start = Math.floor(hole.cup[1] / 10) * w + Math.floor(hole.cup[0] / 10), queue = [start];
    far[start] = 0;
    while (queue.length) {
      const at = queue.shift(), x = at % w, y = (at - x) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const a = x + dx, b = y + dy, k = b * w + a, d = far[at] + (dx && dy ? 14 : 10);
        if (a < 0 || b < 0 || a >= w || b >= hh || d >= far[k] || shut(a * 10 + 5, b * 10 + 5)) continue;
        far[k] = d; queue.push(k);
      }
    }
    return (x, y) => far[Math.min(hh - 1, Math.floor(y / 10)) * w + Math.min(w - 1, Math.floor(x / 10))];
  },
  golfShots(hole, ball, skill) {
    const out = [], turns = [20, 40, 60][skill], straight = Math.atan2(hole.cup[1] - ball.y, hole.cup[0] - ball.x);
    for (let i = 0; i < turns; i++) for (const power of [0.18, 0.3, 0.42, 0.55, 0.7, 0.85, 1]) { const a = straight + i / turns * 6.2832; out.push({ ux: Math.cos(a), uy: Math.sin(a), power }); }
    return out;
  },
  /** Roll a shot that starts at this time. map comes from golfMap. */
  golfScore(hole, ball, time, map, { ux, uy, power }) {
    const G = GolfCourse, b = { x: ball.x, y: ball.y, vx: ux * power * G.MAX, vy: uy * power * G.MAX };
    let r = null, i = 0;
    while (!r && i < 6000) { i++; r = G.step(hole, b, time + i * G.STEP); }
    return r === 'cup' ? 100 - power * 10 : r === 'water' ? -1e4 : -map(b.x, b.y) - 5;
  },

  /* ---------- Words and guessing ---------- */
  /** Guess the Number: halving is the best way. Easier levels stray from the middle. */
  number(low, high, skill) {
    const mid = (low + high) / 2, half = (high - low) / 2;
    return Math.max(low, Math.min(high, Math.round(mid + (Math.random() * 2 - 1) * half * [1, 0.55, 0.05][skill])));
  },

  /** Hangman: the next letter. shown is the word with '_' for letters nobody found yet. */
  hangman(shown, tried, skill, more = []) {
    const free = [...'ETAOINSRHLDCUMFPGWYBVKXJQZ'].filter((c) => !tried.has(c));
    if (skill === 0 && Math.random() < 0.6) return this.pick(free.slice(0, 7));
    const fits = [...new Set([...more, ...Object.values(this.words()).flat()])].filter((w) => w.length === shown.length && [...w].every((c, i) => (shown[i] === '_' ? !tried.has(c) : shown[i] === c)));
    if (!fits.length || (skill === 1 && Math.random() < 0.5)) return this.pick(free.slice(0, skill === 1 ? 4 : 1));
    const count = (c) => fits.filter((w) => w.includes(c)).length;
    return free.sort((a, b) => count(b) - count(a))[0];
  },

  /** A word for a topic and first letter that was not used yet, or null. */
  word(topic, letter, used) {
    const lists = this.words(), from = topic === 'any' ? Object.values(lists).flat() : lists[topic];
    const fits = from.filter((w) => w[0] === letter && !used.has(w));
    return fits.length ? this.pick(fits) : null;
  },
  nice: (w) => w.toLowerCase().replace(/(^| )[a-z]/g, (c) => c.toUpperCase()),
  words() {
    return this.lists ||= Object.fromEntries(Object.entries({
      names: 'Ahmed Ali Ayesha Amna Arif Anna Adam Bilal Bushra Babar Basit Benish Bella Celina Carl Chris Cyrus Danish Dania Daud Dua David Daniel Ehsan Eman Emma Erum Ethan Fatima Faisal Farah Fahad Fiza Frank Ghazala Ghulam Gul George Grace Hamza Hina Hassan Hira Huma Henry Imran Iqra Irfan Isha Ismail Ivy Javed Junaid Jamila Jawad John Jack Kamran Khadija Kashif Kiran Khalid Kate Laiba Laila Lubna Liaqat Lucy Leo Maryam Mahnoor Mustafa Moiz Mehwish Maria Mark Nadia Naveed Nida Noman Nimra Noah Omar Osama Olivia Oscar Parveen Parvez Pervaiz Paul Peter Qasim Qurat Quentin Rabia Raza Rida Rizwan Rashid Rose Sana Saad Sara Shahid Sidra Sam Tariq Tahira Talha Tania Tooba Tom Usman Umer Uzma Urooj Ursula Victor Vera Waqas Wajid Warda Wasim William Xavier Xander Yasir Yusuf Yumna Yasmin Yara Zainab Zara Zeeshan Zubair Zoya Zoe',
      places: 'Abbottabad Attock Ankara Athens Austria Bahawalpur Bannu Brazil Berlin Bahrain Chitral Chakwal China Cairo Canada Dubai Dhaka Denmark Delhi Doha Egypt England Edinburgh Ethiopia Faisalabad France Finland Florence Gujrat Gilgit Germany Greece Geneva Gwadar Hyderabad Hunza Haripur Hungary Havana Islamabad Istanbul Italy Iran India Iceland Jhelum Jeddah Japan Jordan Jakarta Karachi Kasur Kabul Kenya Kuwait Kohat Lahore Larkana London Lisbon Lebanon Lima Multan Murree Mardan Makkah Madinah Malaysia Moscow Nepal Norway Nairobi Naran Nowshera Okara Oman Oslo Ottawa Oxford Peshawar Paris Poland Peru Portugal Quetta Qatar Quebec Rawalpindi Rome Russia Riyadh Romania Sialkot Skardu Sukkur Swat Spain Sydney Tokyo Turkey Tehran Thailand Toronto Taxila Uganda Ukraine Uruguay Umerkot Venice Vietnam Vienna Vehari Warsaw Washington Wales Wellington Xian Yemen Yokohama York Zhob Ziarat Zambia Zurich',
      animals: 'Ant Antelope Alligator Ape Anteater Bear Buffalo Bat Bee Butterfly Beaver Bull Cat Camel Cow Crocodile Cheetah Crab Crow Chicken Dog Donkey Deer Duck Dolphin Dragonfly Eagle Elephant Eel Emu Elk Fox Frog Fish Falcon Flamingo Fly Goat Giraffe Gorilla Goose Gecko Grasshopper Horse Hen Hippo Hyena Hawk Hamster Hedgehog Iguana Ibex Impala Insect Jaguar Jackal Jellyfish Jay Kangaroo Koala Kingfisher Kite Kiwi Lion Leopard Lizard Lamb Llama Lobster Lynx Monkey Markhor Mouse Mosquito Moose Moth Mule Newt Nightingale Narwhal Octopus Ostrich Otter Owl Ox Panda Parrot Peacock Penguin Pigeon Pig Porcupine Quail Rabbit Rat Raccoon Rhino Rooster Raven Reindeer Sheep Snake Spider Swan Shark Squirrel Scorpion Sparrow Snail Seal Tiger Turtle Tortoise Turkey Toad Toucan Urchin Umbrellabird Vulture Viper Vole Wolf Whale Wasp Walrus Weasel Worm Woodpecker Yak Zebra',
      things: 'Apple Arrow Alarm Anchor Axe Ball Book Bag Bottle Bucket Brush Button Chair Cup Clock Candle Cap Camera Cushion Door Desk Drum Dice Diary Dish Eraser Envelope Engine Earring Egg Fan Fork Flag Flute Fridge Football Glass Guitar Glue Gate Glove Hammer Hat Helmet Handbag Hose Iron Ink Ice Inkpot Jug Jacket Jar Jeep Jeans Key Kettle Knife Keyboard Lamp Ladder Lock Laptop Ladle Letter Mirror Mug Mat Mobile Matchbox Magnet Needle Notebook Necklace Napkin Nail Oven Orange Oar Pen Pencil Pillow Plate Purse Phone Piano Paper Quilt Quill Ring Rope Ruler Radio Racket Rug Remote Spoon Soap Scissors Shoe Sofa Stool Sock Table Towel Television Torch Tyre Tent Ticket Umbrella Uniform Urn Vase Violin Van Vest Watch Wallet Window Wheel Whistle Wool Xylophone Yoyo Yarn Zip',
    }).map(([k, v]) => [k, v.toUpperCase().split(' ')]));
  },
};
