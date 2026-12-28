'use strict';
(() => {
  // A book always opens with an even page on the left, so its last digit is 0, 2, 4, 6 or 8.
  const RUNS = { 2: 2, 4: 4, 6: 6, 8: 1 };
  App.register({
    id: 'bookcricket', name: 'Book Cricket', counts: [2, 4], computer: 'luck',
    icon: '<svg viewBox="0 0 110 76"><path d="M55 16C42 6 22 6 6 10v54c16-4 36-4 49 6 13-10 33-10 49-6V10C88 6 68 6 55 16z" fill="#fff" stroke="#22265c" stroke-width="4" stroke-linejoin="round"/><path d="M55 16v54" stroke="#22265c" stroke-width="3"/><text x="30" y="49" font-size="28" font-weight="800" text-anchor="middle" fill="#0f7f55" font-family="ui-rounded,system-ui,sans-serif">6</text><circle cx="80" cy="39" r="13" fill="#d32f3f"/><path d="M72 30c6 5 6 13 0 18M88 30c-6 5-6 13 0 18" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="3 2.5"/></svg>',
    rules: [
      'Hold the book to flip the pages. Let go to open it.',
      'Look at the last digit of the left page: 2, 4 or 6 is that many runs. 8 is one run.',
      'A page that ends in 0 is a wicket.',
      'Everyone bats once. The most runs wins.',
    ],
    options: [{ key: 'wickets', label: 'Wickets for each player', def: 3, choices: [[1, '1'], [3, '3'], [5, '5']] }],
    start(ctx) {
      const order = ctx.players.map((_, k) => (ctx.round + k) % ctx.count);
      const inn = ctx.players.map(() => ({ runs: 0, out: 0, balls: [] }));
      let at = 0, busy = false, flip = null;
      ctx.onCleanup(() => clearInterval(flip));

      const left = h('div.page'), right = h('div.page');
      const book = h('button.book', { type: 'button', 'aria-label': 'Hold to flip the pages, let go to open' }, left, right);
      const call = h('p.call', { role: 'status' });
      const balls = h('div.balls');
      const target = h('p.on-color');
      ctx.stage.append(call, book, target, balls);
      const page = (n, big) => {
        const t = String(n);
        left.replaceChildren(h('span', null, t.slice(0, -1), h('b', null, t.slice(-1))));
        right.replaceChildren(h('span', null, String(n + 1)));
        book.classList.toggle('open', !!big);
      };
      const anyPage = () => 10 + rand(195) * 2; // 10 to 398, every last digit equally likely

      function best() { return Math.max(-1, ...order.slice(0, at).map((i) => inn[i].runs)); }
      function paint() {
        const i = order[at], me = inn[i];
        ctx.scores(ctx.players.map((p) => `${inn[p.i].runs}/${inn[p.i].out}`));
        balls.replaceChildren(...me.balls.slice(-12).map((b) => h(b === 'W' ? 'i.w' : b >= 4 ? 'i.big' : 'i', null, String(b))));
        const need = best() + 1 - me.runs;
        target.textContent = at === 0 ? 'Set a big score.' : `${need} ${need === 1 ? 'run' : 'runs'} to take the lead.`;
        if (at > 0 && need <= 0) target.textContent = 'In the lead!';
      }
      function begin() {
        busy = false;
        const p = ctx.players[order[at]];
        ctx.turn(p.i);
        ctx.status(`${p.name} is batting`);
        call.textContent = p.bot ? 'Here we go' : 'Hold the book';
        page(anyPage());
        paint();
        robot();
      }
      /** The computer holds the book and lets go, with the same luck as everybody. */
      function robot() { ctx.bot(order[at], () => { press(); ctx.later(release, 450 + rand(500)); }, 850); }
      const press = (e) => {
        if (busy || flip) return;
        e?.preventDefault();
        if (e?.pointerId !== undefined) book.setPointerCapture(e.pointerId);
        call.textContent = e ? 'Let go!' : '\u00a0';
        book.classList.add('flip');
        flip = setInterval(() => { page(anyPage()); Sound.tone(1400, 0.02, 'square', 0.02); }, 55);
      };
      const release = () => {
        if (!flip) return;
        clearInterval(flip);
        flip = null;
        book.classList.remove('flip');
        const n = anyPage();
        page(n, true);
        play(n % 10);
      };
      book.addEventListener('pointerdown', press);
      book.addEventListener('pointerup', release);
      book.addEventListener('pointercancel', release);
      book.addEventListener('contextmenu', (e) => e.preventDefault());
      book.addEventListener('keydown', (e) => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) press(e); });
      book.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') release(); });

      function play(digit) {
        const i = order[at], me = inn[i];
        if (digit === 0) {
          me.out++;
          me.balls.push('W');
          call.textContent = 'OUT!';
          Sound.bad();
        } else {
          const r = RUNS[digit];
          me.runs += r;
          me.balls.push(r);
          call.textContent = { 1: '1 run', 2: '2 runs', 4: 'FOUR!', 6: 'SIX!' }[r];
          if (r >= 4) Sound.good(); else Sound.tap();
        }
        paint();
        const last = at === order.length - 1;
        const chased = last && me.runs > best();
        if (me.out < ctx.opts.wickets && !chased) return robot();
        busy = true;
        if (last) {
          const top = Math.max(...inn.map((x) => x.runs));
          const winners = ctx.players.filter((p) => inn[p.i].runs === top).map((p) => p.i);
          ctx.finish({
            winners: winners.length > 1 ? [] : winners, delay: 1500,
            note: winners.length > 1 ? `${winners.map((w) => ctx.players[w].name).join(' and ')} tied on ${top}.` : `Winning score: ${top}.`,
          });
        } else {
          const next = ctx.players[order[at + 1]];
          ctx.later(() => ctx.status(`All out for ${me.runs}. ${next.name} is next`), 500);
          ctx.later(() => { at++; begin(); }, 2300);
        }
      }
      begin();
    },
  });
})();
