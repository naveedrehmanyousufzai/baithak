'use strict';
const DartBoard = {
  ORDER: [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5],
  // Edges as a share of the board. The double and treble rings are a little wider than real ones.
  BULL: 0.05, OUTER: 0.115, T1: 0.54, T2: 0.64, D1: 0.9, D2: 1,
  /** dx, dy from the middle, as a share of the board. Returns points and a label. */
  score(dx, dy) {
    const r = Math.hypot(dx, dy);
    if (r > this.D2) return { points: 0, text: 'Missed the board' };
    if (r <= this.BULL) return { points: 50, text: 'Bullseye! 50' };
    if (r <= this.OUTER) return { points: 25, text: '25' };
    const turn = (Math.atan2(dx, -dy) / (Math.PI * 2) + 1 + 1 / 40) % 1;
    const n = this.ORDER[Math.floor(turn * 20) % 20];
    if (r >= this.D1) return { points: n * 2, text: `Double ${n}` };
    if (r >= this.T1 && r <= this.T2) return { points: n * 3, text: `Treble ${n}` };
    return { points: n, text: String(n) };
  },
};
App.register({
  id: 'darts', name: 'Darts', counts: [2, 4],
  icon: '<svg viewBox="0 0 100 76"><circle cx="42" cy="38" r="33" fill="#22265c"/><circle cx="42" cy="38" r="25" fill="#f6dca6"/><circle cx="42" cy="38" r="17" fill="#d32f3f"/><circle cx="42" cy="38" r="10" fill="#f6dca6"/><circle cx="42" cy="38" r="4.5" fill="#0f7f55"/><path d="M43 37l28-17" stroke="#22265c" stroke-width="4" stroke-linecap="round"/><path d="M70 21l6-13 7 6 9 1-9 11z" fill="#2360cf" stroke="#22265c" stroke-width="2.5" stroke-linejoin="round"/></svg>',
  rules: [
    'Hold the board to aim. The sight sits above your finger and moves a little.',
    'Let go to throw. You get three darts each turn.',
    'Your points come off your score. The first to reach exactly zero wins.',
    'If you go below zero, that turn does not count.',
  ],
  options: [{ key: 'from', label: 'Start from', def: 101, choices: [[101, '101'], [201, '201'], [301, '301']] }],
  start(ctx) {
    const D = DartBoard, CX = 180, CY = 178, R = 145;
    const left = Array(ctx.count).fill(ctx.opts.from);
    let turn = ctx.round % ctx.count, darts = [], before = 0, sight = null, mode = 'aim', clock = 0;
    const field = canvasStage(ctx, 'Dartboard', draw);
    const note = h('p.on-color', null, 'Hold to aim, let go to throw.');
    ctx.stage.append(field.canvas, note);

    function draw(g) {
      g.fillStyle = '#22265c'; g.fillRect(0, 0, 360, 440);
      disc(g, CX, CY, R + 26, '#15183f');
      const ring = (r1, r2, a, fill) => {
        g.fillStyle = fill; g.beginPath();
        g.arc(CX, CY, r2 * R, a - Math.PI / 20, a + Math.PI / 20);
        g.arc(CX, CY, r1 * R, a + Math.PI / 20, a - Math.PI / 20, true);
        g.fill();
      };
      g.font = '800 17px ui-rounded, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      D.ORDER.forEach((n, i) => {
        const a = i / 20 * Math.PI * 2 - Math.PI / 2, odd = i % 2;
        ring(D.OUTER, D.D1, a, odd ? '#f6dca6' : '#2b2f55');
        ring(D.T1, D.T2, a, odd ? '#0f7f55' : '#d32f3f');
        ring(D.D1, D.D2, a, odd ? '#0f7f55' : '#d32f3f');
        g.fillStyle = '#fff'; g.fillText(String(n), CX + Math.cos(a) * (R + 14), CY + Math.sin(a) * (R + 14));
      });
      disc(g, CX, CY, D.OUTER * R, '#0f7f55');
      disc(g, CX, CY, D.BULL * R, '#d32f3f');
      const col = ctx.players[turn].hex;
      const dart = (x, y, s) => {
        g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = 6 * s;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + 13 * s, y + 24 * s); g.stroke();
        g.strokeStyle = '#8b8fae'; g.lineWidth = 3.5 * s; g.stroke();
        g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(x + 11 * s, y + 20 * s); g.lineTo(x + 24 * s, y + 28 * s); g.lineTo(x + 22 * s, y + 42 * s); g.lineTo(x + 9 * s, y + 34 * s); g.closePath(); g.fill(); g.stroke();
        disc(g, x, y, 2.5, '#fff');
      };
      darts.forEach((d) => dart(d.x + (1 - d.t) * 40, d.y + (1 - d.t) * 180, 1 + (1 - d.t) * 1.6));
      for (let i = darts.length; i < 3; i++) dart(130 + i * 40, 382, 1);
      if (sight) {
        const [x, y] = sway();
        g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 13, 0, 7); g.stroke();
        g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, 13, 0, 7); g.moveTo(x - 20, y); g.lineTo(x + 20, y); g.moveTo(x, y - 20); g.lineTo(x, y + 20); g.stroke();
      }
    }
    // The hand shakes more the longer you wait.
    const sway = () => {
      const a = 8 + Math.min(12, (clock - sight.t) * 2.5);
      return [sight.x + Math.sin(clock * 3.1 + sight.p) * a, sight.y + Math.cos(clock * 4.3 + sight.p * 2) * a];
    };
    field.run((dt) => { clock += dt; darts.forEach((d) => { d.t = Math.min(1, d.t + dt / 0.18); }); });

    const move = (e) => { const [x, y] = field.at(e); sight.x = x; sight.y = y - 62; };
    field.canvas.addEventListener('pointerdown', (e) => {
      if (mode !== 'aim' || sight) return;
      field.canvas.setPointerCapture(e.pointerId);
      sight = { id: e.pointerId, t: clock, p: Math.random() * 6 };
      move(e);
    });
    field.canvas.addEventListener('pointermove', (e) => { if (sight?.id === e.pointerId) move(e); });
    field.canvas.addEventListener('pointercancel', () => { sight = null; });
    field.canvas.addEventListener('pointerup', (e) => {
      if (sight?.id !== e.pointerId) return;
      const [x, y] = sway();
      sight = null;
      hit(x + (Math.random() - 0.5) * 6, y + (Math.random() - 0.5) * 6);
    });

    function begin() {
      darts = []; before = left[turn]; mode = 'aim';
      ctx.turn(turn); ctx.scores(left);
      ctx.status(`${ctx.players[turn].name} needs ${left[turn]}`);
    }
    function hit(x, y) {
      const res = D.score((x - CX) / R, (y - CY) / R);
      darts.push({ x, y, t: 0 });
      Sound.tone(res.points ? 220 : 120, 0.08, 'square', 0.1);
      left[turn] -= res.points;
      if (left[turn] === 0) {
        mode = 'over';
        ctx.scores(left);
        ctx.status(`${res.text}. Zero!`);
        return ctx.finish({ winners: [turn], note: `Finished with ${res.text.replace('! 50', '')}.`, delay: 1200 });
      }
      if (left[turn] < 0) {
        left[turn] = before;
        mode = 'wait';
        Sound.bad();
        ctx.scores(left);
        ctx.status(`${res.text}. Too many! Back to ${before}`);
      } else {
        ctx.scores(left);
        ctx.status(`${res.text}. ${left[turn]} left`);
        if (darts.length < 3) return;
        mode = 'wait';
      }
      ctx.later(() => { turn = (turn + 1) % ctx.count; begin(); }, 1700);
    }
    begin();
  },
});
