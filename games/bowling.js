'use strict';
/* The lane is worked out from above in millimetres, then drawn in perspective.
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

App.register({
  id: 'bowling', name: 'Bowling', counts: [2, 4],
  icon: '<svg viewBox="0 0 100 76"><g stroke="#22265c" stroke-width="3" fill="#fff"><path id="p" d="M27 6c6 0 8 6 6 13-2 6 0 9 3 15 4 9 2 22-3 30H21c-5-8-7-21-3-30 3-6 5-9 3-15-2-7 0-13 6-13z"/><path d="M55 6c6 0 8 6 6 13-2 6 0 9 3 15 4 9 2 22-3 30H49c-5-8-7-21-3-30 3-6 5-9 3-15-2-7 0-13 6-13z"/></g><path d="M20 23h14M48 23h14" stroke="#d32f3f" stroke-width="5"/><circle cx="74" cy="50" r="20" fill="#2360cf" stroke="#22265c" stroke-width="3"/><g fill="#22265c"><circle cx="70" cy="42" r="3"/><circle cx="79" cy="42" r="3"/><circle cx="75" cy="51" r="3"/></g></svg>'.replace(' id="p"', ''),
  rules: [
    'Slide the ball left or right, then flick it up the lane.',
    'You get two balls to knock down ten pins.',
    'All ten with one ball is a strike: your next two balls count again.',
    'All ten with two balls is a spare: your next ball counts again.',
    'The highest score wins.',
  ],
  options: [{ key: 'frames', label: 'Turns for each player', def: 5, choices: [[3, '3'], [5, '5'], [10, '10']] }],
  start(ctx) {
    const B = BowlingPhysics, F = ctx.opts.frames;
    const rolls = ctx.players.map(() => []);
    const order = ctx.players.map((_, k) => (ctx.round + k) % ctx.count);
    let slot = 0, frame = 0, inFrame = [];
    let pins = B.rack(), ball = null, x = 0, mode = 'aim', drag = null, spin = 0, raf = 0;
    ctx.onCleanup(() => cancelAnimationFrame(raf));
    const me = () => order[slot];

    const canvas = h('canvas.lane', { role: 'img', 'aria-label': 'Bowling lane' });
    const card = h('div.frames');
    ctx.stage.append(card, canvas, h('p.on-color', null, 'Slide the ball sideways, then flick it up.'));
    const g = canvas.getContext('2d');
    let W = 0, H = 0, S0 = 0, D0 = 4400, HOR = 0, EYE = 0;
    const base = document.createElement('canvas');

    function resize() {
      const cw = canvas.clientWidth, ch = canvas.clientHeight;
      if (!cw || !ch) return;
      const d = Math.min(3, devicePixelRatio || 1);
      W = canvas.width = base.width = Math.round(cw * d);
      H = canvas.height = base.height = Math.round(ch * d);
      S0 = Math.min(W * 0.8, H * 0.86) / (B.HALF * 2);
      HOR = H * 0.04; EYE = H * 0.82 / S0;
      paintBase();
      draw();
    }
    const at = (px, py, z = 0) => { const k = S0 * D0 / (D0 + py); return [W / 2 + px * k, HOR + (EYE - z) * k, k]; };
    function quad(c, x1, x2, y1, y2, fill) {
      c.fillStyle = fill;
      c.beginPath();
      [[x1, y1], [x2, y1], [x2, y2], [x1, y2]].forEach(([a, b], i) => { const [sx, sy] = at(a, b); if (i) c.lineTo(sx, sy); else c.moveTo(sx, sy); });
      c.fill();
    }
    function paintBase() {
      const c = base.getContext('2d'), E = 7300, N = -900;
      c.fillStyle = '#22265c'; c.fillRect(0, 0, W, H);
      quad(c, -2600, 2600, N, E, '#3a3f7d');
      quad(c, -B.HALF - 190, B.HALF + 190, N, E, '#15183f');
      const boards = ['#f3d199', '#edc684', '#f6dca6'];
      for (let i = 0; i < 13; i++) quad(c, -B.HALF + i * 82, -B.HALF + (i + 1) * 82, N, E, boards[i * 2 % 3]);
      quad(c, -B.HALF, B.HALF, -14, 14, '#d32f3f');
      for (let i = -3; i <= 3; i++) {
        const y = 2300 - Math.abs(i) * 190, px = i * 140;
        c.fillStyle = '#a8562a'; c.beginPath();
        [[px - 26, y], [px, y + 230], [px + 26, y]].forEach(([a, b], k) => { const [sx, sy] = at(a, b); if (k) c.lineTo(sx, sy); else c.moveTo(sx, sy); });
        c.fill();
      }
      const [, floor] = at(0, E);
      const [l, top] = at(-B.HALF - 190, E, 900), [r] = at(B.HALF + 190, E);
      c.fillStyle = '#0d0f2b'; c.fillRect(l, top, r - l, floor - top);
    }
    function drawPin(p) {
      const [sx, sy, k] = at(p.x, p.y);
      const a = p.down ? Math.min(1, p.t / 0.3) * Math.PI / 2 * p.lean : 0;
      const fade = p.down ? Math.max(0, 1 - Math.max(0, p.t - 0.9) / 0.4) : 1;
      if (!fade || p.y > 7300) return;
      g.save();
      g.globalAlpha = fade;
      g.translate(sx, sy);
      g.scale(k, k);
      g.fillStyle = 'rgba(40,20,0,.25)';
      g.beginPath(); g.ellipse(0, 0, 80, 34, 0, 0, 7); g.fill();
      g.rotate(a);
      g.fillStyle = '#fff'; g.strokeStyle = '#22265c'; g.lineWidth = 11;
      g.beginPath();
      g.moveTo(-32, 0);
      g.bezierCurveTo(-85, -100, -66, -190, -28, -255);
      g.bezierCurveTo(-18, -285, -46, -325, -36, -365);
      g.bezierCurveTo(-24, -412, 24, -412, 36, -365);
      g.bezierCurveTo(46, -325, 18, -285, 28, -255);
      g.bezierCurveTo(66, -190, 85, -100, 32, 0);
      g.closePath(); g.stroke(); g.fill();
      g.fillStyle = '#d32f3f'; g.fillRect(-27, -290, 54, 14); g.fillRect(-29, -266, 58, 14);
      g.restore();
    }
    function drawBall(b) {
      if (b.y > 7300) return;
      const drop = b.gutter ? -70 : 0;
      const [sx, sy, k] = at(b.x, b.y, B.BALL + drop);
      const r = B.BALL * k;
      const [gx, gy] = at(b.x, b.y, drop);
      g.fillStyle = 'rgba(40,20,0,.3)';
      g.beginPath(); g.ellipse(gx, gy, r, r * 0.35, 0, 0, 7); g.fill();
      g.fillStyle = ctx.players[me()].hex; g.strokeStyle = '#22265c'; g.lineWidth = Math.max(2, r * 0.1);
      g.beginPath(); g.arc(sx, sy, r, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.globalAlpha = 0.35;
      g.beginPath(); g.arc(sx - r * 0.35, sy - r * 0.4, r * 0.24, 0, 7); g.fill();
      g.globalAlpha = 1; g.fillStyle = '#22265c';
      for (const [hx, hy] of [[-0.18, 0], [0.18, 0], [0, 0.32]]) {
        const a = spin + hy;
        if (Math.cos(a) < 0.1) continue;
        g.beginPath(); g.arc(sx + hx * r, sy - Math.sin(a) * r * 0.75, r * 0.11, 0, 7); g.fill();
      }
    }
    function draw() {
      if (!W) return;
      g.drawImage(base, 0, 0);
      const b = ball || { x, y: 0, gutter: false };
      const things = pins.map((p) => ({ y: p.y, go: () => drawPin(p) }));
      things.push({ y: b.y, go: () => drawBall(b) });
      things.sort((p, q) => q.y - p.y).forEach((t) => t.go());
    }

    function paintCard() {
      const p = me(), sc = B.score(rolls[p], F);
      ctx.scores(ctx.players.map((q) => String(B.score(rolls[q.i], F).total)));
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
      ball = null; x = 0; spin = 0.4;
      ctx.turn(me());
      ctx.status(text || `${ctx.players[me()].name}, flick the ball`);
      paintCard();
      draw();
    }

    canvas.addEventListener('pointerdown', (e) => {
      if (mode !== 'aim' || drag) return;
      canvas.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, sx: e.clientX, x0: x, path: [[e.clientX, e.clientY, e.timeStamp]] };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag.path.push([e.clientX, e.clientY, e.timeStamp]);
      const [, fy] = drag.path[0];
      // Only sideways moves shift the ball. Once the finger goes up, the place is fixed.
      if (Math.abs(e.clientY - fy) < 24 && !drag.up) {
        x = Math.max(-B.HALF + 110, Math.min(B.HALF - 110, drag.x0 + (e.clientX - drag.sx) / canvas.clientWidth * W / S0));
        draw();
      } else drag.up = true;
    });
    const drop = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const path = drag.path;
      drag = null;
      path.push([e.clientX, e.clientY, e.timeStamp]);
      const [ex, ey, et] = path[path.length - 1];
      const from = path.find((q) => et - q[2] < 160) || path[0];
      const dx = ex - from[0], dy = from[1] - ey, dt = Math.max(8, et - from[2]);
      const v = dy / dt; // screen points per millisecond, upwards
      if (dy < 18 || v < 0.15 || Math.abs(dx) > dy * 2) return;
      roll(Math.atan2(dx, dy) * 0.22, 4600 + Math.min(1, v / 2) * 4200);
    };
    canvas.addEventListener('pointerup', drop);
    canvas.addEventListener('pointercancel', () => { drag = null; });

    function roll(angle, speed) {
      mode = 'roll';
      ctx.status('');
      ball = B.throwBall(x, angle, speed);
      Sound.tone(90, 0.9, 'triangle', 0.2);
      let prev = performance.now(), bank = 0, lastHit = 0, time = 0;
      const tick = (now) => {
        if (!ctx.alive) return;
        const dt = Math.min(0.04, (now - prev) / 1000);
        prev = now; bank += dt; time += dt;
        spin += ball.vy * dt / B.BALL;
        while (bank >= B.STEP) {
          bank -= B.STEP;
          B.step(ball, pins, (kind) => {
            if (kind === 'gutter') Sound.tone(110, 0.4, 'sawtooth', 0.06);
            else if (now - lastHit > 25) { lastHit = now; Sound.knock(0.25); }
          });
        }
        draw();
        if ((B.done(ball, pins) && time > 1.2) || time > 5) { ctx.later(count, 500); return; }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }

    function count() {
      const p = me(), before = pins.length;
      pins = pins.filter((q) => !q.down);
      const n = before - pins.length;
      rolls[p].push(n);
      inFrame.push(n);
      const strike = before === 10 && n === 10, clear = pins.length === 0;
      if (strike || clear) Sound.win(); else if (n) Sound.good(); else Sound.bad();
      const text = strike ? 'STRIKE!' : clear ? 'SPARE!' : n === 0 ? 'No pins' : `${n} ${n === 1 ? 'pin' : 'pins'}`;
      ctx.status(text);
      paintCard();
      ball = { x: 0, y: 9000 };
      const last = frame === F - 1;
      const bonus = last && (inFrame[0] === 10 || inFrame[0] + (inFrame[1] || 0) === 10);
      const over = last ? inFrame.length === (bonus ? 3 : 2) : clear || inFrame.length === 2;
      if (clear) pins = [];
      draw();
      mode = 'wait';
      ctx.later(() => {
        if (!over) {
          if (clear) pins = B.rack();
          return ready(clear ? 'Bonus ball!' : `${text}. ${pins.length} left`);
        }
        pins = B.rack(); inFrame = [];
        slot++;
        if (slot === order.length) { slot = 0; frame++; }
        if (frame === F) return end();
        ready();
      }, strike || clear ? 1500 : 1100);
    }
    function end() {
      frame = F - 1;
      const totals = rolls.map((r) => B.score(r, F).total), top = Math.max(...totals);
      const winners = ctx.players.filter((p) => totals[p.i] === top).map((p) => p.i);
      ctx.status('Game over');
      ctx.finish({ winners: winners.length === ctx.count ? [] : winners, note: `Top score: ${top}.`, delay: 300 });
    }

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    ctx.onCleanup(() => ro.disconnect());
    ready();
  },
});
