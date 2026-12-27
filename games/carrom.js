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

  /** Move everything by one small step. onPocket(body), onKnock(speed). */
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
        if (b[p] < b.r) { b[p] = b.r; if (b[v] < 0) { onKnock?.(-b[v] * 0.5); b[v] *= -0.72; } }
        if (b[p] > SIZE - b.r) { b[p] = SIZE - b.r; if (b[v] > 0) { onKnock?.(b[v] * 0.5); b[v] *= -0.72; } }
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
  start(ctx) {
    const P = CarromPhysics, S = P.SIZE;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let bodies = P.layout();
    let st = { left: [9, 9], queen: 'board' };
    let turn = ctx.round % ctx.count;
    let mode = 'aim'; // aim, roll, turn, over
    let shot = null, aim = null, spin = 0, lastKnock = 0;
    const striker = { kind: 'striker', x: S / 2, y: P.LINE, vx: 0, vy: 0, r: P.STRIKER, m: 2.2 };
    const team = (i) => i % 2;

    const canvas = h('canvas.carrom', { role: 'img', 'aria-label': 'Carrom board' });
    const knob = h('i');
    const slide = h('div.slide', { role: 'slider', tabIndex: 0, 'aria-label': 'Striker position', 'aria-valuemin': '-100', 'aria-valuemax': '100', 'aria-valuenow': '0' }, knob);
    ctx.stage.append(canvas, slide, h('p.on-color', null, 'Slide to place the striker, then pull back on the board and let go.'));
    const g = canvas.getContext('2d');
    const base = document.createElement('canvas');
    let scale = 1;

    function resize() {
      const w = canvas.clientWidth;
      if (!w) return;
      canvas.width = canvas.height = base.width = base.height = Math.round(w * Math.min(3, devicePixelRatio || 1));
      scale = canvas.width / (S + 40);
      paintBase();
      draw();
    }
    function paintBase() {
      const b = base.getContext('2d');
      b.setTransform(scale, 0, 0, scale, 20 * scale, 20 * scale);
      b.fillStyle = '#22265c'; b.fillRect(-20, -20, S + 40, S + 40);
      b.fillStyle = '#f6dca6'; b.fillRect(0, 0, S, S);
      b.fillStyle = '#22265c';
      for (const x of [P.POCKET, S - P.POCKET]) for (const y of [P.POCKET, S - P.POCKET]) { b.beginPath(); b.arc(x, y, P.POCKET, 0, 7); b.fill(); }
      b.lineWidth = 2.5; b.strokeStyle = '#a8562a';
      b.beginPath(); b.arc(S / 2, S / 2, 104, 0, 7); b.stroke();
      b.beginPath(); b.arc(S / 2, S / 2, P.COIN + 1, 0, 7); b.stroke();
      for (let q = 0; q < 4; q++) {
        b.save();
        b.translate(S / 2, S / 2); b.rotate(q * Math.PI / 2); b.translate(-S / 2, -S / 2);
        for (const dy of [-20, 20]) { b.beginPath(); b.moveTo(S / 2 - P.REACH, P.LINE + dy); b.lineTo(S / 2 + P.REACH, P.LINE + dy); b.stroke(); }
        b.fillStyle = '#d32f3f';
        for (const x of [-1, 1]) { b.beginPath(); b.arc(S / 2 + x * P.REACH, P.LINE, 20, 0, 7); b.fill(); }
        b.beginPath(); b.moveTo(S - 84, S - 84); b.lineTo(S - 205, S - 205); b.stroke();
        b.restore();
      }
    }
    const FILL = { light: '#fffaf0', dark: '#22265c', queen: '#d32f3f', striker: '#ffb81c' };
    const RING = { light: '#b98a4a', dark: '#7f84bb', queen: '#ffd5d8', striker: '#22265c' };
    function disc(b, bad) {
      g.fillStyle = 'rgba(60,30,0,.25)';
      g.beginPath(); g.arc(b.x + 2, b.y + 3, b.r, 0, 7); g.fill();
      g.fillStyle = bad ? '#8b8fae' : FILL[b.kind];
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill();
      g.strokeStyle = RING[b.kind]; g.lineWidth = 2.5;
      g.beginPath(); g.arc(b.x, b.y, b.r * 0.62, 0, 7); g.stroke();
      if (b.kind === 'light') { g.beginPath(); g.arc(b.x, b.y, b.r - 1, 0, 7); g.stroke(); }
    }
    function draw() {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(base, 0, 0);
      g.setTransform(scale, 0, 0, scale, 20 * scale, 20 * scale);
      g.save();
      if (spin) { g.translate(S / 2, S / 2); g.rotate(spin); g.translate(-S / 2, -S / 2); }
      bodies.forEach((b) => disc(b));
      g.restore();
      if (mode === 'aim') {
        const ok = P.free(bodies, striker.x, striker.y, striker.r);
        if (aim?.power) drawAim();
        disc(striker, !ok);
      }
    }
    function drawAim() {
      const { ux, uy, power } = aim;
      // First thing the striker would touch.
      let t = Infinity, coin = null;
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
      const ex = striker.x + ux * t, ey = striker.y + uy * t;
      g.lineCap = 'round';
      g.strokeStyle = '#22265c'; g.lineWidth = 4; g.setLineDash([2, 12]);
      g.beginPath(); g.moveTo(striker.x, striker.y); g.lineTo(ex, ey); g.stroke();
      g.setLineDash([]); g.lineWidth = 2.5;
      g.beginPath(); g.arc(ex, ey, striker.r, 0, 7); g.stroke();
      if (coin) {
        const nx = coin.x - ex, ny = coin.y - ey, d = Math.hypot(nx, ny);
        g.beginPath(); g.moveTo(coin.x, coin.y); g.lineTo(coin.x + nx / d * 60, coin.y + ny / d * 60); g.stroke();
      }
      // Power: a tail behind the striker, longer and redder when stronger.
      g.strokeStyle = power > 0.75 ? '#d32f3f' : power > 0.4 ? '#e07b00' : '#0f7f55';
      g.lineWidth = 14;
      g.beginPath(); g.moveTo(striker.x, striker.y); g.lineTo(striker.x - ux * (30 + power * 80), striker.y - uy * (30 + power * 80)); g.stroke();
    }

    /* Placing the striker */
    function setX(x) {
      striker.x = Math.max(S / 2 - P.REACH, Math.min(S / 2 + P.REACH, x));
      const f = (striker.x - S / 2) / P.REACH;
      knob.style.left = `calc(50% + ${f} * (50% - 28px))`;
      slide.setAttribute('aria-valuenow', String(Math.round(f * 100)));
      draw();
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
    canvas.addEventListener('pointerdown', (e) => {
      if (mode !== 'aim' || sliding || aim) return;
      canvas.setPointerCapture(e.pointerId);
      aim = { id: e.pointerId, x: e.clientX, y: e.clientY, power: 0 };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!aim || e.pointerId !== aim.id) return;
      const dx = aim.x - e.clientX, dy = aim.y - e.clientY, d = Math.hypot(dx, dy);
      const full = Math.min(150, canvas.clientWidth * 0.4);
      const usable = d > 14 && dy / d < -0.05; // only forwards
      aim.power = usable ? Math.min(1, (d - 14) / (full - 14)) : 0;
      if (usable) { aim.ux = dx / d; aim.uy = dy / d; }
      draw();
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!aim || e.pointerId !== aim.id) return;
      const a = aim;
      aim = null;
      if (a.power > 0.02) shoot(a.ux, a.uy, a.power); else draw();
    });
    canvas.addEventListener('pointercancel', () => { aim = null; draw(); });

    function shoot(ux, uy, power) {
      settleStriker();
      const v = P.MAX_SPEED * (0.12 + 0.88 * power);
      bodies.push({ ...striker, vx: ux * v, vy: uy * v });
      shot = { light: 0, dark: 0, queen: 0, striker: 0 };
      mode = 'roll';
      slide.classList.add('off');
      Sound.knock(0.2);
      run();
    }

    let frame = 0;
    ctx.onCleanup(() => cancelAnimationFrame(frame));
    function run() {
      let prev = performance.now(), bank = 0;
      const tick = (now) => {
        if (!ctx.alive) return;
        bank += Math.min(0.04, (now - prev) / 1000);
        prev = now;
        while (bank >= P.STEP) {
          bank -= P.STEP;
          P.step(bodies, (b) => { shot[b.kind]++; Sound.tone(150, 0.18, 'sine', 0.25); }, (v) => {
            if (v > 60 && now - lastKnock > 30) { lastKnock = now; Sound.knock(v / 6000); }
          });
        }
        draw();
        if (P.moving(bodies)) frame = requestAnimationFrame(tick); else settle();
      };
      frame = requestAnimationFrame(tick);
    }

    function settle() {
      bodies = bodies.filter((b) => b.kind !== 'striker');
      const res = carromRules(st, team(turn), shot);
      st = res.st;
      for (const kind of res.back) bodies.push({ kind, ...P.spot(bodies, P.COIN), vx: 0, vy: 0, r: P.COIN, m: 1 });
      showScores();
      if (res.winner !== null) {
        mode = 'over';
        draw();
        const points = st.left[1 - res.winner] + (st.queen === res.winner ? 3 : 0);
        ctx.status('Board finished!');
        ctx.finish({
          winners: ctx.players.filter((p) => team(p.i) === res.winner).map((p) => p.i),
          note: `Won by ${points} ${points === 1 ? 'point' : 'points'}${st.queen === res.winner ? ', with the Queen' : ''}.`,
        });
        return;
      }
      if (res.again) { Sound.good(); return ready(res.msg); }
      if (shot.striker) Sound.bad();
      draw();
      if (res.msg) ctx.status(res.msg);
      mode = 'turn';
      ctx.later(nextPlayer, res.msg ? 1500 : 450);
    }

    /** Turn the whole board so the next player is always at the bottom. */
    function nextPlayer() {
      turn = (turn + 1) % ctx.count;
      const angle = ctx.count === 2 ? Math.PI : Math.PI / 2;
      const c = S / 2;
      for (const b of bodies) {
        const dx = b.x - c, dy = b.y - c;
        if (ctx.count === 2) { b.x = c - dx; b.y = c - dy; } else { b.x = c - dy; b.y = c + dx; }
      }
      ctx.turn(turn);
      ctx.status(`${ctx.players[turn].name}'s turn`);
      if (reduce) return ready();
      const t0 = performance.now(), dur = 600;
      const tick = (now) => {
        if (!ctx.alive) return;
        const f = Math.max(0, Math.min(1, (now - t0) / dur));
        spin = -angle * (1 - f) ** 3;
        if (f === 1) { spin = 0; return ready(); }
        draw();
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }

    function showScores() {
      ctx.scores(ctx.players.map((p) => `${9 - st.left[team(p.i)]}/9${st.queen === team(p.i) ? ' Q' : ''}`));
    }
    function ready(msg) {
      mode = 'aim';
      slide.classList.remove('off');
      ctx.turn(turn);
      const mine = team(turn) === 0 ? 'white' : 'dark';
      ctx.status(msg || `${ctx.players[turn].name}, pocket the ${mine} coins`);
      setX(S / 2);
      settleStriker();
      draw();
    }

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    ctx.onCleanup(() => ro.disconnect());
    showScores();
    ready();
    // Used by the automatic tests only.
    ctx.match.debug = { get bodies() { return bodies; }, get mode() { return mode; }, get st() { return st; }, set st(v) { st = v; }, set bodies(v) { bodies = v; } };
  },
});
