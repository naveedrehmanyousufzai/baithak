'use strict';
App.register({
  id: 'box', name: 'Make the Box', counts: [2, 4], computer: true,
  icon: '<svg viewBox="0 0 100 76"><rect x="12" y="10" width="28" height="28" fill="#fbdfe1"/><rect x="40" y="38" width="28" height="28" fill="#dce7fb"/><g stroke-width="5" stroke-linecap="round"><path d="M12 10h28v28H12z" fill="none" stroke="#d32f3f"/><path d="M40 38h28v28H40z" fill="none" stroke="#2360cf"/><path d="M68 10v28" stroke="#0f7f55"/></g><g fill="#22265c"><circle cx="12" cy="10" r="4.5"/><circle cx="40" cy="10" r="4.5"/><circle cx="68" cy="10" r="4.5"/><circle cx="12" cy="38" r="4.5"/><circle cx="40" cy="38" r="4.5"/><circle cx="68" cy="38" r="4.5"/><circle cx="12" cy="66" r="4.5"/><circle cx="40" cy="66" r="4.5"/><circle cx="68" cy="66" r="4.5"/></g></svg>',
  rules: [
    'Tap between two dots to draw a line.',
    'Draw the last side of a box to win it, then play again.',
    'When the board is full, the most boxes wins.',
  ],
  options: [{ key: 'size', label: 'Board', def: 5, choices: [[4, 'Small'], [5, 'Medium'], [6, 'Large']] }],
  start(ctx) {
    const n = ctx.opts.size;
    const G = 60, M = 26, W = n * G + M * 2;
    const lines = new Map(); // "h,x,y" or "v,x,y" -> player
    const owner = new Map();
    const boxes = Array(ctx.count).fill(0);
    let turn = ctx.round % ctx.count;
    let over = false;

    const fills = s('g'), marks = s('g'), dots = s('g');
    const board = s('svg', { viewBox: `0 0 ${W} ${W}`, class: 'board', role: 'img', 'aria-label': 'Dots board' }, fills, marks, dots);
    for (let y = 0; y < n; y++) for (let x = 0; x <= n; x++) guide(x, y, 0, 1);
    for (let y = 0; y <= n; y++) for (let x = 0; x < n; x++) guide(x, y, 1, 0);
    for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) dots.append(s('circle', { cx: M + x * G, cy: M + y * G, r: 6, fill: '#22265c' }));
    function guide(x, y, dx, dy) {
      fills.append(s('line', { x1: M + x * G, y1: M + y * G, x2: M + (x + dx) * G, y2: M + (y + dy) * G, stroke: '#e6e8f3', 'stroke-width': 3 }));
    }
    ctx.stage.append(board);

    const sidesOf = (x, y) => [`h,${x},${y}`, `h,${x},${y + 1}`, `v,${x},${y}`, `v,${x + 1},${y}`];

    board.addEventListener('pointerdown', (e) => {
      if (over || !ctx.alive) return;
      const r = board.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width * W - M) / G;
      const py = ((e.clientY - r.top) / r.height * W - M) / G;
      // Nearest free line to the finger, within reach.
      let best = null, bestD = 0.42;
      const consider = (key, cx, cy, alongX) => {
        if (lines.has(key)) return;
        const across = Math.abs(alongX ? py - cy : px - cx);
        const along = Math.max(0, Math.abs(alongX ? px - cx : py - cy) - 0.4);
        const d = Math.hypot(across, along);
        if (d < bestD) { bestD = d; best = key; }
      };
      for (let y = 0; y <= n; y++) for (let x = 0; x < n; x++) consider(`h,${x},${y}`, x + 0.5, y, true);
      for (let y = 0; y < n; y++) for (let x = 0; x <= n; x++) consider(`v,${x},${y}`, x, y + 0.5, false);
      if (best) draw(best);
    });

    function draw(key) {
      const [d, xs, ys] = key.split(',');
      const x = +xs, y = +ys, p = ctx.players[turn];
      lines.set(key, turn);
      marks.querySelector('.last')?.classList.remove('last');
      marks.append(s('line', {
        x1: M + x * G, y1: M + y * G, x2: M + (x + (d === 'h' ? 1 : 0)) * G, y2: M + (y + (d === 'v' ? 1 : 0)) * G,
        stroke: p.hex, 'stroke-width': 8, 'stroke-linecap': 'round',
      }));
      let made = 0;
      const near = d === 'h' ? [[x, y - 1], [x, y]] : [[x - 1, y], [x, y]];
      for (const [bx, by] of near) {
        if (bx < 0 || by < 0 || bx >= n || by >= n) continue;
        if (!sidesOf(bx, by).every((k) => lines.has(k))) continue;
        made++;
        owner.set(`${bx},${by}`, turn);
        fills.append(s('rect', { x: M + bx * G, y: M + by * G, width: G, height: G, fill: p.soft }));
        const t = s('text', { x: M + (bx + 0.5) * G, y: M + (by + 0.5) * G + 9, 'text-anchor': 'middle', 'font-size': 26, 'font-weight': 800, fill: p.hex });
        t.textContent = [...p.name][0].toUpperCase() + (p.name.match(/^(?:Player|Computer) (\d)$/)?.[1] || '');
        fills.append(t);
      }
      boxes[turn] += made;
      if (made) Sound.good(); else { Sound.tap(); turn = (turn + 1) % ctx.count; }
      if (owner.size === n * n) return end();
      paint(made);
    }
    function paint(made) {
      ctx.turn(turn);
      ctx.scores(boxes);
      ctx.ask(turn, made ? `${ctx.players[turn].name}, go again` : `${ctx.players[turn].name}, draw a line`);
      ctx.bot(turn, (skill) => draw(Bots.box(n, (k) => lines.has(k), ctx.count, skill)), made ? 450 : 800);
    }
    function end() {
      over = true;
      ctx.scores(boxes);
      ctx.status('Board full');
      const top = Math.max(...boxes);
      const best = ctx.players.filter((p) => boxes[p.i] === top).map((p) => p.i);
      if (best.length > 1) {
        ctx.finish({ winners: [], note: `${best.map((i) => ctx.players[i].name).join(' and ')} made ${top} boxes each.` });
      } else ctx.finish({ winners: best, note: `${top} of ${n * n} boxes.` });
    }
    paint(0);
  },
});
