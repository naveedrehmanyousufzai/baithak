'use strict';
(() => {
  const MARKS = [
    '<path d="M18 18l64 64M82 18L18 82"/>',
    '<circle cx="50" cy="50" r="35"/>',
    '<path d="M50 15l38 68H12z"/>',
    '<path d="M18 18h64v64H18z"/>',
  ];
  App.register({
    id: 'ttt', name: 'Tic Tac Toe', counts: [2, 4], computer: true,
    icon: '<svg viewBox="0 0 100 76"><path d="M34 6v64M62 6v64M8 26h80M8 50h80" stroke="#22265c" stroke-width="4" stroke-linecap="round"/><g fill="none" stroke-width="5" stroke-linecap="round"><path d="M14 9l12 11M26 9L14 20M42 33l12 11M54 33L42 44M69 55l12 11M81 55L69 66" stroke="#d32f3f"/><circle cx="75" cy="15" r="6.5" stroke="#2360cf"/><circle cx="20" cy="60" r="6.5" stroke="#2360cf"/></g></svg>',
    rules: [
      'Take turns to place your mark in an empty square.',
      'Three in a row wins: across, down or diagonal.',
      'With 4 players the board grows to 6 by 6. Three in a row still wins.',
    ],
    start(ctx) {
      const n = ctx.count === 4 ? 6 : 3;
      const cells = Array(n * n).fill(null);
      let turn = ctx.round % ctx.count;
      let over = false;
      const buttons = cells.map((_, k) => h('button', {
        type: 'button', 'aria-label': `Row ${Math.floor(k / n) + 1}, column ${k % n + 1}, empty`, onclick: () => tap(k),
      }));
      ctx.stage.append(h('div.board.ttt', { style: `grid-template-columns:repeat(${n},1fr);grid-template-rows:repeat(${n},1fr)` }, buttons));

      function rowsThrough(k) {
        const x = k % n, y = Math.floor(k / n), wins = new Set();
        for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
          const run = [k];
          for (const dir of [1, -1]) {
            for (let i = 1; ; i++) {
              const a = x + dx * i * dir, b = y + dy * i * dir;
              if (a < 0 || b < 0 || a >= n || b >= n || cells[b * n + a] !== cells[k]) break;
              run.push(b * n + a);
            }
          }
          if (run.length >= 3) run.forEach((c) => wins.add(c));
        }
        return wins;
      }
      function tap(k) {
        if (over || cells[k] !== null) return;
        cells[k] = turn;
        buttons[k].innerHTML = `<svg viewBox="0 0 100 100" stroke="${ctx.players[turn].hex}" aria-hidden="true">${MARKS[turn]}</svg>`;
        buttons[k].setAttribute('aria-label', `${ctx.players[turn].name}'s mark`);
        const wins = rowsThrough(k);
        if (wins.size) {
          over = true;
          wins.forEach((c) => buttons[c].classList.add('won'));
          ctx.status('Three in a row!');
          return ctx.finish({ winners: [turn] });
        }
        Sound.tap();
        if (cells.every((c) => c !== null)) {
          over = true;
          ctx.status('Board full');
          return ctx.finish({ winners: [] });
        }
        turn = (turn + 1) % ctx.count;
        paint();
      }
      function paint() {
        ctx.turn(turn);
        ctx.ask(turn, `${ctx.players[turn].name}'s turn`);
        ctx.bot(turn, (skill) => tap(Bots.ttt(n, cells, turn, ctx.count, skill)));
      }
      paint();
    },
  });
})();
