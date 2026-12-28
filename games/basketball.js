'use strict';
/* Flat physics seen from the front. The ball gets smaller as it flies away. */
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
App.register({
  id: 'basketball', name: 'Basketball', counts: [2, 4],
  icon: '<svg viewBox="0 0 100 76"><rect x="40" y="4" width="54" height="38" rx="5" fill="#fff" stroke="#22265c" stroke-width="4"/><rect x="57" y="17" width="20" height="15" fill="none" stroke="#d32f3f" stroke-width="3"/><path d="M53 40l5 24h18l5-24M60 41l12 22M74 41L62 63" fill="none" stroke="#8b8fae" stroke-width="3"/><path d="M50 40h34" stroke="#d32f3f" stroke-width="6" stroke-linecap="round"/><circle cx="23" cy="50" r="19" fill="#f08a24" stroke="#22265c" stroke-width="3"/><path d="M23 31v38M4 50h38M10 37c8 7 8 19 0 26M36 37c-8 7-8 19 0 26" fill="none" stroke="#22265c" stroke-width="2.5"/></svg>',
  rules: [
    'Flick the ball up towards the ring.',
    'A basket is 2 points. If it goes in without touching the ring, it is 3.',
    'The ring moves for the last balls.',
    'Everyone gets the same shots. The most points wins.',
  ],
  options: [{ key: 'balls', label: 'Balls for each player', def: 5, choices: [[5, '5'], [8, '8'], [12, '12']] }],
  start(ctx) {
    const N = ctx.opts.balls, pts = Array(ctx.count).fill(0);
    const spots = Array.from({ length: N }, (_, i) => (i === 0 ? 180 : 90 + rand(181)));
    const moves = (k) => k >= N - Math.ceil(N / 3);
    let slot = 0, k = 0, clock = 0, ball = null, flick = null, mode = 'aim', bank = 0, net = 0;
    const who = () => (ctx.round + slot) % ctx.count;
    const rim = () => (moves(k) ? 180 + Math.sin(clock * 1.5) * 90 : spots[Math.min(k, N - 1)]);
    const field = canvasStage(ctx, 'Basketball ring', draw);
    const note = h('p.on-color');
    ctx.stage.append(field.canvas, note);

    function draw(g) {
      g.fillStyle = '#3a3f7d'; g.fillRect(0, 0, 360, 440);
      g.fillStyle = '#edc684'; g.fillRect(0, 330, 360, 110);
      g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.ellipse(180, 470, 150, 90, 0, Math.PI, 0); g.stroke();
      const x = rim(), Y = Hoop.Y;
      g.fillStyle = '#22265c'; g.fillRect(x - 5, 40, 10, 295);
      g.fillStyle = '#fff'; g.strokeStyle = '#22265c'; g.lineWidth = 5;
      g.beginPath(); g.roundRect(x - 68, 42, 136, 96, 8); g.fill(); g.stroke();
      g.strokeStyle = '#d32f3f'; g.lineWidth = 4; g.strokeRect(x - 27, 78, 54, 44);
      const behind = ball && ball.vy > 0 && !ball.gone;
      if (ball && ball.gone && ball.y > Y) paintNet(); // missed: passes in front
      if (behind) { back(); drawBall(); paintNet(); front(); } else { back(); if (!(ball && ball.gone)) paintNet(); front(); drawBall(); }
      function back() { g.strokeStyle = '#a3202e'; g.lineWidth = 5; g.beginPath(); g.ellipse(x, Y, Hoop.RIM, 8, 0, Math.PI, 0); g.stroke(); }
      function front() { g.strokeStyle = '#d32f3f'; g.lineWidth = 5; g.beginPath(); g.ellipse(x, Y, Hoop.RIM, 8, 0, 0, Math.PI); g.stroke(); }
      function paintNet() {
        const drop = 42 + Math.max(0, net) * 14;
        g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 2; g.beginPath();
        for (let i = -3; i <= 3; i++) { g.moveTo(x + i * 10, Y + 6); g.lineTo(x + (i + 1) * 6, Y + drop); g.moveTo(x + i * 10, Y + 6); g.lineTo(x + (i - 1) * 6, Y + drop); }
        g.stroke();
      }
      function drawBall() {
        const b = ball || { x: 180, y: 385, r: 26, t: 0 };
        if (b.y > 330 && !b.t) disc(g, b.x, b.y + 22, 20, 'rgba(60,30,0,.2)');
        g.save(); g.translate(b.x, b.y); g.rotate(b.t * 5); g.scale(b.r / 26, b.r / 26);
        disc(g, 0, 0, 26, '#f08a24');
        g.strokeStyle = '#22265c'; g.lineWidth = 2.5; g.beginPath();
        g.arc(0, 0, 25, 0, 7); g.moveTo(0, -25); g.lineTo(0, 25); g.moveTo(-25, 0); g.lineTo(25, 0);
        g.moveTo(-17, -18); g.quadraticCurveTo(-5, 0, -17, 18); g.moveTo(17, -18); g.quadraticCurveTo(5, 0, 17, 18); g.stroke();
        g.restore();
      }
    }
    field.run((dt) => {
      clock += dt; net = Math.max(0, net - dt * 3);
      if (mode !== 'fly') return;
      bank += dt;
      while (bank >= Hoop.STEP) {
        bank -= Hoop.STEP;
        const r = Hoop.step(ball, rim(), () => Sound.knock(0.18));
        if (r === 'in' && !ball.scored) {
          ball.scored = true; ball.gone = true; ball.vx *= 0.2; ball.vy = 160; net = 1;
          const p = ball.touched ? 2 : 3;
          pts[who()] += p;
          ctx.scores(pts);
          ctx.status(p === 3 ? 'Clean! 3 points' : 'In! 2 points');
          Sound.good();
        }
        if (r === 'out') { if (!ball.scored) { Sound.bad(); ctx.status('Missed'); } mode = 'wait'; ball = null; bank = 0; ctx.later(next, 650); return; }
      }
    });
    field.canvas.addEventListener('pointerdown', (e) => {
      if (mode !== 'aim' || flick) return;
      field.canvas.setPointerCapture(e.pointerId);
      flick = { id: e.pointerId, path: [[...field.at(e), e.timeStamp]] };
    });
    field.canvas.addEventListener('pointermove', (e) => { if (flick?.id === e.pointerId) flick.path.push([...field.at(e), e.timeStamp]); });
    field.canvas.addEventListener('pointercancel', () => { flick = null; });
    field.canvas.addEventListener('pointerup', (e) => {
      if (flick?.id !== e.pointerId) return;
      const path = flick.path;
      flick = null;
      const end = [...field.at(e), e.timeStamp], from = path.find((q) => end[2] - q[2] < 160) || path[0];
      const dx = end[0] - from[0], dy = from[1] - end[1], dt = Math.max(8, end[2] - from[2]);
      if (dy < 20 || dy / dt < 0.15 || Math.abs(dx) > dy * 1.6) return;
      // Height is forgiving, direction is what counts.
      const power = Math.min(1, dy / dt / 1.6);
      const vy = -(730 + power * 130);
      ball = { x: 180, y: 385, r: 26, t: 0, vx: dx / dy * 235, vy };
      mode = 'fly'; bank = 0;
      ctx.status('');
      Sound.tone(300, 0.1, 'triangle');
    });
    function next() {
      k++;
      if (k === N) { k = 0; slot++; }
      if (slot === ctx.count) {
        slot = ctx.count - 1;
        const top = Math.max(...pts), w = ctx.players.filter((p) => pts[p.i] === top).map((p) => p.i);
        ctx.status('Game over');
        return ctx.finish({ winners: w.length === ctx.count ? [] : w, note: `Top score: ${top}.`, delay: 300 });
      }
      ready();
    }
    function ready() {
      mode = 'aim'; ball = null;
      ctx.turn(who()); ctx.scores(pts);
      ctx.status(`${ctx.players[who()].name}, flick the ball`);
      note.textContent = `Ball ${k + 1} of ${N}`;
    }
    ready();
  },
});
