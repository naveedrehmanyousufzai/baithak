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
  function at(el, e) {
    const r = el.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * N, (e.clientY - r.top) / r.height * N];
  }
  App.register({
    id: 'battleship', name: 'Battleship', counts: [2],
    icon: '<svg viewBox="0 0 110 76"><path d="M4 60c9 7 17 7 26 0 9 7 17 7 26 0 9 7 17 7 26 0 8 6 15 7 24 1v15H4z" fill="#2360cf"/><path d="M12 40h84l-12 20c-9 6-17 6-26 0-9 6-17 6-26 0-3 2-5 4-8 4z" fill="#22265c"/><path d="M34 40V26h32v14M44 26V12h12v14" fill="#d32f3f"/><path d="M66 32h22" stroke="#22265c" stroke-width="5" stroke-linecap="round"/></svg>',
    rules: [
      'Each player hides five ships. Drag a ship to move it, tap it to turn it.',
      "Tap a square in the other player's sea to fire. A hit gives you another shot.",
      'After a miss, pass the phone. Sink all five ships to win.',
    ],
    start(ctx) {
      const fleets = [randomFleet(), randomFleet()];
      const shots = [new Map(), new Map()]; // shots[p] were fired by player p: "x,y" -> hit
      const first = ctx.round % 2;
      const left = (p) => fleets[p].filter((b) => b.hits < b.len).length;
      ctx.status('');
      place(first, () => place(1 - first, () => pass(first, `Fire at ${ctx.players[1 - first].name}'s ships.`)));

      function place(p, then) {
        ctx.pass(p, 'Hide your ships. Keep the screen to yourself.', () => {
          ctx.status('Drag to move, tap to turn');
          const el = sea();
          const layer = s('g');
          el.append(layer);
          let fleet = fleets[p];
          let held = null;
          const paint = () => layer.replaceChildren(...fleet.map((b) => {
            const r = hull(b, !held || held.b !== b ? '#22265c' : (inside(b) && !clash(b, fleet) ? ctx.players[p].hex : '#8b8fae'));
            return r;
          }));
          el.addEventListener('pointerdown', (e) => {
            const [x, y] = at(el, e);
            const b = fleet.find((f) => cellsOf(f).some(([a, c]) => a === Math.floor(x) && c === Math.floor(y)));
            if (!b) return;
            el.setPointerCapture(e.pointerId);
            held = { b, from: { ...b }, dx: x - b.x, dy: y - b.y, moved: false };
            paint();
          });
          el.addEventListener('pointermove', (e) => {
            if (!held) return;
            const [x, y] = at(el, e), b = held.b;
            const w = b.down ? 1 : b.len, t = b.down ? b.len : 1;
            const nx = Math.max(0, Math.min(N - w, Math.round(x - held.dx)));
            const ny = Math.max(0, Math.min(N - t, Math.round(y - held.dy)));
            if (nx !== b.x || ny !== b.y) { b.x = nx; b.y = ny; held.moved = true; paint(); }
          });
          const drop = () => {
            if (!held) return;
            const { b, from, moved } = held;
            held = null;
            if (!moved) turnShip(b);
            else if (clash(b, fleet)) { Object.assign(b, from); Sound.bad(); } else Sound.tap();
            paint();
          };
          el.addEventListener('pointerup', drop);
          el.addEventListener('pointercancel', () => { if (held) Object.assign(held.b, held.from); held = null; paint(); });
          function turnShip(b) {
            // Turn it on the spot, or slide it to the nearest place where it fits.
            const old = { ...b };
            let best = null;
            for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
              Object.assign(b, { x, y, down: !old.down });
              if (!inside(b) || clash(b, fleet)) continue;
              const d = Math.hypot(x - old.x, y - old.y);
              if (!best || d < best.d) best = { x, y, d };
            }
            if (best) { Object.assign(b, { x: best.x, y: best.y, down: !old.down }); Sound.tap(); } else { Object.assign(b, old); Sound.bad(); }
          }
          paint();
          ctx.stage.replaceChildren(el,
            h('button.primary', { type: 'button', onclick: () => { Sound.good(); then(); } }, 'Ships are ready'),
            h('button.primary', { type: 'button', onclick: () => { fleet = fleets[p] = randomFleet(); Sound.tap(); paint(); } }, 'Shuffle'));
        });
      }

      function pass(p, note) { ctx.pass(p, note, () => fire(p)); }

      function drawShots(el, by, showAll) {
        for (const b of fleets[1 - by]) if (showAll || b.hits === b.len) el.append(hull(b, b.hits === b.len ? '#d32f3f' : '#22265c'));
        for (const [k, hit] of shots[by]) {
          const [x, y] = k.split(',').map(Number);
          if (hit) el.append(s('rect', { x: x * C + 5, y: y * C + 5, width: C - 10, height: C - 10, rx: 10, fill: '#d32f3f' }));
          el.append(mark(x, y, hit));
        }
        return el;
      }

      function fire(p) {
        const foe = 1 - p;
        let busy = false;
        ctx.turn(p);
        ctx.status(`Fire at ${ctx.players[foe].name}'s sea`);
        const big = h('div', { style: 'width:100%;display:grid;place-items:center' });
        const next = h('button.primary', { type: 'button', hidden: true, onclick: () => pass(foe, lastNote) }, `Pass to ${ctx.players[foe].name}`);
        let lastNote = '';
        const paint = (reveal) => {
          const el = drawShots(sea(), p, reveal);
          el.addEventListener('pointerdown', (e) => {
            if (busy) return;
            const [x, y] = at(el, e).map((v) => Math.max(0, Math.min(N - 1, Math.floor(v))));
            shoot(x, y);
          });
          big.replaceChildren(el);
        };
        const info = h('p.on-color');
        const count = () => { info.textContent = `Your sea. You have ${left(p)} of 5 ships. ${ctx.players[foe].name} has ${left(foe)}.`; };
        count();
        ctx.stage.replaceChildren(big, next, h('div.sea-row', null, drawShots(sea('small'), foe, true), info));
        paint();

        function shoot(x, y) {
          const key = `${x},${y}`;
          if (shots[p].has(key)) return;
          const ship = fleets[foe].find((b) => cellsOf(b).some(([a, c]) => a === x && c === y));
          shots[p].set(key, !!ship);
          if (!ship) {
            busy = true;
            Sound.tone(260, 0.25);
            ctx.status('Miss');
            lastNote = `${ctx.players[p].name} missed. Your turn to fire.`;
            next.hidden = false;
          } else {
            ship.hits++;
            Sound.good();
            const sunk = ship.hits === ship.len;
            ctx.status(sunk ? 'You sank a ship! Fire again' : 'Hit! Fire again');
            count();
            if (!left(foe)) {
              busy = true;
              ctx.status('All ships sunk!');
              ctx.finish({ winners: [p], note: `${shots[p].size} shots fired.`, delay: 1200 });
            }
          }
          paint();
        }
      }
    },
  });
})();
