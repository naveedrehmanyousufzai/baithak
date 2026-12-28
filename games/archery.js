'use strict';
App.register({
  id: 'archery', name: 'Archery', counts: [2, 4],
  icon: '<svg viewBox="0 0 100 76"><circle cx="38" cy="38" r="33" fill="#fff" stroke="#22265c" stroke-width="3"/><circle cx="38" cy="38" r="26" fill="#2360cf"/><circle cx="38" cy="38" r="18" fill="#d32f3f"/><circle cx="38" cy="38" r="9" fill="#ffb81c"/><path d="M39 38h42" stroke="#22265c" stroke-width="4.5" stroke-linecap="round"/><path d="M78 38l8-9h10l-6 9 6 9H86z" fill="#0f7f55"/></svg>',
  rules: [
    'Touch the field and pull down to draw the bow. Pull further to aim higher.',
    'Move your finger left or right to aim. The arrow points the other way, like a real bow.',
    'The wind pushes the arrow. Aim a little against it, then let go.',
    'The middle is 10 points. Everyone gets the same wind. The most points wins.',
  ],
  options: [{ key: 'arrows', label: 'Arrows for each player', def: 3, choices: [[3, '3'], [6, '6'], [9, '9']] }],
  start(ctx) {
    const N = ctx.opts.arrows, CX = 180, CY = 150, R = 92;
    const pts = Array(ctx.count).fill(0);
    const wind = Array.from({ length: N }, () => (rand(2) ? 1 : -1) * (1 + rand(9)));
    let slot = 0, k = 0, clock = 0, mode = 'aim', draw0 = null, arrow = null, stuck = [];
    const who = () => (ctx.round + slot) % ctx.count;
    const field = canvasStage(ctx, 'Archery target', draw);
    const note = h('p.on-color');
    ctx.stage.append(field.canvas, note);

    // Where the bow points, before the wind.
    function aim() {
      const { dx, dy, t } = draw0;
      const shake = 3 + Math.min(9, (clock - t) * 1.6);
      return [CX - dx * 1.15 + Math.sin(clock * 2.7) * shake, CY + 130 - dy * 1.15 + Math.cos(clock * 3.7) * shake];
    }
    const BANDS = ['#fff', '#fff', '#2b2f55', '#2b2f55', '#2360cf', '#2360cf', '#d32f3f', '#d32f3f', '#ffb81c', '#ffb81c'];
    function shaft(g, x, y, s, col, a = 0) {
      g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s);
      g.lineCap = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 58); g.stroke();
      g.strokeStyle = '#22265c'; g.lineWidth = 3.5; g.stroke();
      g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, 42); g.lineTo(9, 52); g.lineTo(9, 66); g.lineTo(0, 58); g.lineTo(-9, 66); g.lineTo(-9, 52); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
    function draw(g) {
      g.fillStyle = '#bfe0f5'; g.fillRect(0, 0, 360, 230);
      g.fillStyle = '#38ab79'; g.fillRect(0, 210, 360, 230);
      g.fillStyle = '#2f9e6e'; g.fillRect(0, 300, 360, 60);
      g.strokeStyle = '#a8562a'; g.lineWidth = 9; g.lineCap = 'round';
      g.beginPath(); g.moveTo(CX - 30, CY); g.lineTo(CX - 62, 278); g.moveTo(CX + 30, CY); g.lineTo(CX + 62, 278); g.stroke();
      disc(g, CX, CY, R + 6, '#22265c');
      BANDS.forEach((c, i) => {
        disc(g, CX, CY, R * (1 - i / 10), c);
        g.strokeStyle = i === 3 ? '#fff' : '#22265c'; g.lineWidth = 1; g.beginPath(); g.arc(CX, CY, R * (1 - i / 10), 0, 7); g.stroke();
      });
      // Wind flag
      const w = wind[Math.min(k, N - 1)], fx = w > 0 ? 24 : 336, dir = Math.sign(w), len = 16 + Math.abs(w) * 4;
      g.strokeStyle = '#22265c'; g.lineWidth = 4; g.beginPath(); g.moveTo(fx, 90); g.lineTo(fx, 22); g.stroke();
      g.fillStyle = '#d32f3f'; g.beginPath(); g.moveTo(fx, 22); g.lineTo(fx + dir * len, 32 + Math.sin(clock * 6) * 3); g.lineTo(fx, 44); g.fill();
      const col = ctx.players[who()].hex;
      stuck.forEach((a) => shaft(g, a.x, a.y, 0.6, col));
      if (arrow) {
        const f = arrow.t, x = arrow.x0 + (arrow.x - arrow.x0) * f + (1 - f) * f * -arrow.push * 0.8, y = 372 + (arrow.y - 372) * f - Math.sin(f * Math.PI) * 26;
        shaft(g, x, y, 1.7 - 1.1 * f, col);
      }
      // Bow
      const pull = draw0 ? Math.min(1, Math.max(0, draw0.dy) / 130) : 0;
      const by = 392, tilt = draw0 ? (aim()[0] - CX) / 420 : 0;
      g.save(); g.translate(CX, by); g.rotate(tilt);
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(-92, 14); g.lineTo(0, 14 + pull * 42); g.lineTo(92, 14); g.stroke();
      g.strokeStyle = '#a8562a'; g.lineWidth = 9; g.beginPath(); g.moveTo(-94, 14); g.quadraticCurveTo(-60, -28, 0, -26); g.quadraticCurveTo(60, -28, 94, 14); g.stroke();
      if (!arrow && mode === 'aim') shaft(g, 0, -62 + pull * 42, 1.3, col);
      g.restore();
      if (draw0 && draw0.dy > 12) {
        const [x, y] = aim();
        g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 12, 0, 7); g.stroke();
        g.strokeStyle = col; g.lineWidth = 2.5; g.stroke(); disc(g, x, y, 2.5, col);
      }
    }
    field.run((dt) => {
      clock += dt;
      if (!arrow) return;
      arrow.t = Math.min(1, arrow.t + dt / 0.45);
      if (arrow.t === 1) { const a = arrow; arrow = null; land(a.x, a.y); }
    });
    field.canvas.addEventListener('pointerdown', (e) => {
      if (mode !== 'aim' || draw0) return;
      field.canvas.setPointerCapture(e.pointerId);
      const [x, y] = field.at(e);
      draw0 = { id: e.pointerId, x, y, dx: 0, dy: 0, t: clock };
    });
    field.canvas.addEventListener('pointermove', (e) => {
      if (draw0?.id !== e.pointerId) return;
      const [x, y] = field.at(e);
      draw0.dx = x - draw0.x; draw0.dy = y - draw0.y;
    });
    field.canvas.addEventListener('pointercancel', () => { draw0 = null; });
    field.canvas.addEventListener('pointerup', (e) => {
      if (draw0?.id !== e.pointerId) return;
      const [x, y] = aim(), ok = draw0.dy > 12;
      draw0 = null;
      if (!ok) return;
      mode = 'fly';
      const push = wind[k] * 5;
      arrow = { x0: CX, x: x + push, y, push, t: 0 };
      ctx.status('');
      Sound.tone(500, 0.15, 'triangle', 0.12);
    });
    function land(x, y) {
      const d = Math.hypot(x - CX, y - CY) / R;
      const p = d >= 1 ? 0 : 10 - Math.floor(d * 10);
      if (p) { stuck.push({ x, y }); Sound.knock(0.3); } else Sound.bad();
      if (p >= 9) Sound.good();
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
          stuck = [];
        }
        ready();
      }, 1300);
    }
    function ready() {
      mode = 'aim';
      ctx.turn(who()); ctx.scores(pts);
      ctx.status(`${ctx.players[who()].name}, pull down and let go`);
      note.textContent = `Arrow ${k + 1} of ${N}. Wind ${Math.abs(wind[k])}, blowing ${wind[k] > 0 ? 'right' : 'left'}.`;
    }
    ready();
  },
});
