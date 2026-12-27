'use strict';
(() => {
  const N = 8, SHIPS = [4, 3, 3, 2, 2];
  const cellsOf = (b) => Array.from({ length: b.len }, (_, i) => (b.down ? [b.x, b.y + i] : [b.x + i, b.y]));
  const inside = (b) => b.x >= 0 && b.y >= 0 && (b.down ? b.x < N && b.y + b.len <= N : b.y < N && b.x + b.len <= N);
  function clash(b, fleet) {
    const mine = new Set(cellsOf(b).map(String));
    return fleet.some((o) => o !== b && cellsOf(o).some((c) => mine.has(String(c))));
  }
  function randomFleet() {
    const fleet = [];
    for (const len of SHIPS) {
      let b;
      do { b = { len, x: rand(N), y: rand(N), down: Math.random() < 0.5, hits: 0 }; } while (!inside(b) || clash(b, fleet));
      fleet.push(b);
    }
    return fleet;
  }
  const C = 40;
  function sea(cls = '') {
    const el = s('svg', { viewBox: `0 0 ${N * C} ${N * C}`, class: `sea ${cls}`, role: 'img', 'aria-label': 'Sea grid' });
    for (let i = 1; i < N; i++) {
      el.append(s('path', { d: `M${i * C} 0V${N * C}M0 ${i * C}H${N * C}`, stroke: '#fff', 'stroke-width': 2.5 }));
    }
    return el;
  }
  function hull(b, fill) {
    return s('rect', {
      x: b.x * C + 5, y: b.y * C + 5, rx: 14, fill,
      width: (b.down ? 1 : b.len) * C - 10, height: (b.down ? b.len : 1) * C - 10,
    });
  }
  function mark(x, y, hit) {
    return hit
      ? s('path', { d: `M${x * C + 12} ${y * C + 12}l16 16m0 -16l-16 16`, stroke: '#fff', 'stroke-width': 6, 'stroke-linecap': 'round' })
      : s('circle', { cx: (x + 0.5) * C, cy: (y + 0.5) * C, r: 6, fill: '#2360cf' });
  }
  function drawShots(el, fleet, shots, showAll) {
    for (const b of fleet) if (showAll || b.hits === b.len) el.append(hull(b, b.hits === b.len ? '#d32f3f' : '#22265c'));
    for (const [k, hit] of shots) {
      const [x, y] = k.split(',').map(Number);
      if (hit) el.append(s('rect', { x: x * C + 5, y: y * C + 5, width: C - 10, height: C - 10, rx: 10, fill: '#d32f3f' }));
      el.append(mark(x, y, hit));
    }
    return el;
  }
  App.register({
    id: 'battleship', name: 'Battleship', counts: [2],
    icon: '<svg viewBox="0 0 110 76"><path d="M4 60c9 7 17 7 26 0 9 7 17 7 26 0 9 7 17 7 26 0 8 6 15 7 24 1v15H4z" fill="#2360cf"/><path d="M12 40h84l-12 20c-9 6-17 6-26 0-9 6-17 6-26 0-3 2-5 4-8 4z" fill="#22265c"/><path d="M34 40V26h32v14M44 26V12h12v14" fill="#d32f3f"/><path d="M66 32h22" stroke="#22265c" stroke-width="5" stroke-linecap="round"/></svg>',
    rules: [
      'The phone hides five ships for each player. Nobody can see them, so you can both watch the screen.',
      'On your turn, tap a square to fire. A hit gives you another shot.',
      'After a miss, the other player goes. Nothing to press.',
      'First to sink all five ships wins.',
    ],
    start(ctx) {
      // targets[p] is the sea that player p fires at.
      const targets = [0, 1].map(() => ({ fleet: randomFleet(), shots: new Map() }));
      const left = (p) => targets[p].fleet.filter((b) => b.hits < b.len).length;
      let turn = ctx.round % 2;
      let busy = false;
      const big = h('div', { style: 'width:100%;display:grid;place-items:center' });
      const small = h('div');
      const info = h('p.on-color');
      ctx.stage.append(big, h('div.sea-row', null, small, info));

      function paint(reveal) {
        const foe = 1 - turn, t = targets[turn];
        const el = drawShots(sea(), t.fleet, t.shots, reveal);
        el.addEventListener('pointerdown', (e) => {
          const r = el.getBoundingClientRect();
          const cell = (v, size) => Math.max(0, Math.min(N - 1, Math.floor(v / size * N)));
          fire(cell(e.clientX - r.left, r.width), cell(e.clientY - r.top, r.height));
        });
        big.replaceChildren(el);
        small.replaceChildren(drawShots(sea('small'), targets[foe].fleet, targets[foe].shots, reveal));
        info.textContent = `${ctx.players[foe].name}'s shots so far. Ships left to sink: ${ctx.players[turn].name} ${left(turn)}, ${ctx.players[foe].name} ${left(foe)}.`;
        ctx.scores([0, 1].map((p) => `${5 - left(p)}/5`));
      }
      function begin() {
        busy = false;
        ctx.turn(turn);
        ctx.status(`${ctx.players[turn].name}, tap to fire`);
        paint();
      }
      function fire(x, y) {
        const { fleet, shots } = targets[turn];
        const key = `${x},${y}`;
        if (busy || shots.has(key)) return;
        const ship = fleet.find((b) => cellsOf(b).some(([a, c]) => a === x && c === y));
        shots.set(key, !!ship);
        if (!ship) {
          busy = true;
          Sound.tone(260, 0.25);
          ctx.status('Miss');
          paint();
          ctx.later(() => { turn = 1 - turn; begin(); }, 1000);
          return;
        }
        ship.hits++;
        Sound.good();
        if (!left(turn)) {
          busy = true;
          ctx.status('All ships sunk!');
          paint(true);
          ctx.finish({ winners: [turn], note: `${shots.size} shots fired.`, delay: 1500 });
          return;
        }
        ctx.status(ship.hits === ship.len ? 'You sank a ship! Fire again' : 'Hit! Fire again');
        paint();
      }
      begin();
    },
  });
})();
