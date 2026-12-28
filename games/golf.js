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
    { ball: [50, 390], cup: [310, 60], water: [[150, 150, 60, 140]], posts: [[95, 210, 18], [265, 230, 18], [180, 75, 18]], gate: { x: 235, y: 110, w: 60, h: 14, move: 55, time: 2.2 } },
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
    const speed = Math.hypot(b.vx, b.vy);
    if (Math.hypot(b.x - hole.cup[0], b.y - hole.cup[1]) < this.CUP && speed < 430) return 'cup';
    if ((hole.water || []).some((r) => this.in(r, b.x, b.y))) return 'water';
    return speed < 3 ? 'stop' : undefined;
  },
};

App.register({
  id: 'golf', name: 'Mini Golf', counts: [2, 4],
  icon: '<svg viewBox="0 0 100 76"><ellipse cx="50" cy="60" rx="46" ry="14" fill="#0f7f55"/><ellipse cx="62" cy="58" rx="10" ry="4" fill="#22265c"/><path d="M62 58V8" stroke="#22265c" stroke-width="4" stroke-linecap="round"/><path d="M62 8l26 10-26 10z" fill="#d32f3f"/><circle cx="26" cy="56" r="8" fill="#fff" stroke="#22265c" stroke-width="3"/></svg>',
  rules: [
    'Pull back anywhere on the grass and let go to hit the ball.',
    'Get the ball in the hole with as few shots as you can. After 8 shots you move on.',
    'Sand slows the ball. Water costs one extra shot.',
    'The lowest total wins.',
  ],
  options: [{ key: 'holes', label: 'Holes', def: 3, choices: [[3, '3'], [6, '6'], [9, '9']] }],
  start(ctx) {
    const G = GolfCourse, total = Array(ctx.count).fill(0);
    const course = shuffle(G.holes.map((_, i) => i)).slice(0, ctx.opts.holes).sort((a, b) => a - b).map((i) => G.holes[i]);
    let n = 0, slot = 0, shots = 0, clock = 0, mode = 'aim', aim = null, sunk = false;
    let ball = null, last = null;
    const who = () => (ctx.round + slot) % ctx.count;
    const field = canvasStage(ctx, 'Golf hole', draw);
    const note = h('p.on-color', null, 'Pull back and let go.');
    ctx.stage.append(field.canvas, note);

    function draw(g) {
      const hole = course[Math.min(n, course.length - 1)];
      g.fillStyle = '#2f9e6e'; g.fillRect(0, 0, 360, 440);
      g.fillStyle = '#38ab79';
      for (let y = 0; y < 440; y += 80) g.fillRect(0, y, 360, 40);
      const box = (r, fill, rad) => { g.fillStyle = fill; g.beginPath(); g.roundRect(r[0], r[1], r[2], r[3], rad); g.fill(); };
      (hole.sand || []).forEach((r) => box(r, '#f3d199', 18));
      (hole.water || []).forEach((r) => box(r, '#2360cf', 18));
      disc(g, hole.cup[0], hole.cup[1], G.CUP, '#15183f');
      if (ball && !sunk) {
        if (aim?.power) {
          g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round'; g.setLineDash([1, 9]);
          g.beginPath(); g.moveTo(ball.x, ball.y); g.lineTo(ball.x + aim.ux * (30 + aim.power * 130), ball.y + aim.uy * (30 + aim.power * 130)); g.stroke();
          g.setLineDash([]);
          g.strokeStyle = aim.power > 0.75 ? '#d32f3f' : '#ffb81c'; g.lineWidth = 7;
          g.beginPath(); g.moveTo(ball.x - aim.ux * 12, ball.y - aim.uy * 12); g.lineTo(ball.x - aim.ux * (14 + aim.power * 45), ball.y - aim.uy * (14 + aim.power * 45)); g.stroke();
        }
        disc(g, ball.x + 1.5, ball.y + 2.5, G.R, 'rgba(0,0,0,.25)');
        disc(g, ball.x, ball.y, G.R, '#fff');
        g.strokeStyle = ctx.players[who()].hex; g.lineWidth = 2.5; g.beginPath(); g.arc(ball.x, ball.y, G.R - 1, 0, 7); g.stroke();
      }
      (hole.walls || []).forEach((r) => { box([r[0], r[1] + 4, r[2], r[3]], 'rgba(0,0,0,.2)', 4); box(r, '#22265c', 4); });
      (hole.posts || []).forEach(([x, y, r]) => { disc(g, x, y + 4, r, 'rgba(0,0,0,.2)'); disc(g, x, y, r, '#d32f3f'); disc(g, x, y, r * 0.55, '#fff'); });
      if (hole.gate) box(G.gateAt(hole.gate, clock), '#ffb81c', 4);
      g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(hole.cup[0], hole.cup[1]); g.lineTo(hole.cup[0], hole.cup[1] - 44); g.stroke();
      g.fillStyle = '#d32f3f'; g.beginPath(); g.moveTo(hole.cup[0], hole.cup[1] - 44); g.lineTo(hole.cup[0] + 24, hole.cup[1] - 35); g.lineTo(hole.cup[0], hole.cup[1] - 26); g.fill();
    }
    const say = () => ctx.status(`${ctx.players[who()].name}, shot ${shots + 1}`);
    function begin() {
      ball = { x: course[n].ball[0], y: course[n].ball[1], vx: 0, vy: 0 };
      shots = 0; sunk = false; mode = 'aim';
      ctx.turn(who());
      ctx.scores(total);
      note.textContent = `Hole ${n + 1} of ${course.length}. Pull back and let go.`;
      say();
    }
    field.canvas.addEventListener('pointerdown', (e) => {
      if (mode !== 'aim' || aim) return;
      field.canvas.setPointerCapture(e.pointerId);
      aim = { id: e.pointerId, from: field.at(e), power: 0 };
    });
    field.canvas.addEventListener('pointermove', (e) => {
      if (!aim || e.pointerId !== aim.id) return;
      const [x, y] = field.at(e), dx = aim.from[0] - x, dy = aim.from[1] - y, d = Math.hypot(dx, dy);
      aim.power = d < 10 ? 0 : Math.min(1, (d - 10) / 130);
      if (d) { aim.ux = dx / d; aim.uy = dy / d; }
    });
    field.canvas.addEventListener('pointerup', (e) => {
      if (!aim || e.pointerId !== aim.id) return;
      const a = aim;
      aim = null;
      if (!a.power || mode !== 'aim') return;
      last = { ...ball };
      ball.vx = a.ux * a.power * G.MAX; ball.vy = a.uy * a.power * G.MAX;
      shots++;
      mode = 'roll';
      ctx.status('');
      Sound.knock(0.25);
    });
    field.canvas.addEventListener('pointercancel', () => { aim = null; });

    let bank = 0, knock = 0;
    field.run((dt) => {
      bank += dt;
      while (bank >= G.STEP) {
        bank -= G.STEP; clock += G.STEP;
        if (mode !== 'roll') continue;
        const r = G.step(course[n], ball, clock, () => { if (clock - knock > 0.05) { knock = clock; Sound.knock(0.1); } });
        if (r) land(r);
      }
    });
    function land(r) {
      if (r === 'cup') {
        sunk = true; mode = 'wait';
        Sound.win();
        ctx.status(shots === 1 ? 'Hole in one!' : `In the hole! ${shots} shots`);
        return finishHole();
      }
      if (r === 'water') { shots++; ball = { ...last, vx: 0, vy: 0 }; Sound.bad(); note.textContent = 'Splash! One extra shot.'; }
      ball.vx = ball.vy = 0;
      if (shots >= 8) { shots = 8; mode = 'wait'; ctx.status('8 shots. Moving on'); return finishHole(); }
      mode = 'aim';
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
      }, 1500);
    }
    begin();
  },
});
