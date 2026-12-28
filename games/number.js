'use strict';
App.register({
  id: 'number', name: 'Guess the Number', counts: [2], computer: true,
  icon: '<svg viewBox="0 0 110 76"><rect x="6" y="12" width="60" height="54" rx="12" fill="#2360cf"/><text x="36" y="52" font-size="36" font-weight="800" text-anchor="middle" fill="#fff" font-family="ui-rounded,system-ui,sans-serif">42</text><g fill="none" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M88 32V10M79 18l9-9 9 9" stroke="#0f7f55"/><path d="M88 44v22M79 58l9 9 9-9" stroke="#d32f3f"/></g></svg>',
  rules: [
    'Each player picks a secret number.',
    "Take turns to guess the other player's number. The phone says higher or lower.",
    'First to find it wins. If you both find it in the same round, it is a draw.',
  ],
  options: [{ key: 'max', label: 'Numbers from 1 to', def: 100, choices: [[50, '50'], [100, '100'], [1000, '1000']] }],
  start(ctx) {
    const max = ctx.opts.max;
    const secret = [];
    const low = [1, 1], high = [max, max], tries = [0, 0], found = [false, false];
    const last = ['', ''];
    const first = ctx.round % 2;
    ctx.status('');
    pick(first, () => pick(1 - first, () => guess(first)));

    /** Number pad. ok(n) returns an error message or nothing. */
    function pad(label, submit) {
      let text = '';
      const show = h('p.digits', { 'aria-live': 'polite' }, '\u00a0');
      const error = h('p.error.center', { role: 'alert' });
      const paint = () => { show.textContent = text || '\u00a0'; error.textContent = ''; go.disabled = !text; };
      const go = h('button.go', {
        type: 'button', disabled: true,
        onclick: () => { const msg = submit(Number(text)); if (msg) { error.textContent = msg; Sound.bad(); text = ''; show.textContent = '\u00a0'; go.disabled = true; } },
      }, label);
      const digit = (d) => h('button', { type: 'button', onclick: () => { if (text.length < String(max).length && !(text === '' && d === 0)) { text += d; Sound.tap(); paint(); } } }, String(d));
      const keys = h('div.pad', null, [1, 2, 3, 4, 5, 6, 7, 8, 9].map(digit),
        h('button', { type: 'button', 'aria-label': 'Delete', onclick: () => { text = text.slice(0, -1); paint(); } }, '\u232b'), digit(0), go);
      return { show, error, keys };
    }

    function pick(p, then) {
      if (ctx.players[p].bot) { secret[p] = 1 + rand(max); return then(); }
      ctx.pass(p, 'Pick your secret number. Keep the screen to yourself.', () => {
        ctx.status(`Your secret number, 1 to ${max}`);
        const { show, error, keys } = pad('Set', (n) => {
          if (n < 1 || n > max) return `Pick a number from 1 to ${max}.`;
          secret[p] = n;
          Sound.good();
          then();
        });
        ctx.stage.replaceChildren(h('div.panel', null, show, error), keys);
      });
    }

    function guess(p) {
      const foe = 1 - p, me = ctx.players[p], them = ctx.players[foe];
      ctx.turn(p);
      ctx.ask(p, found[foe] ? `Last chance, ${me.name}! Guess ${them.name}'s number` : `${me.name}, guess ${them.name}'s number`);
      const { show, error, keys } = pad('Guess', submit);
      function submit(n) {
        if (n < low[p] || n > high[p]) return `It is between ${low[p]} and ${high[p]}.`;
        tries[p]++;
        if (n === secret[foe]) {
          found[p] = true;
          last[p] = `${n} is right!`;
          Sound.good();
        } else {
          const up = secret[foe] > n;
          if (up) low[p] = n + 1; else high[p] = n - 1;
          last[p] = `${n}: go ${up ? 'higher' : 'lower'}`;
          Sound.tone(up ? 700 : 260, 0.2, 'triangle');
        }
        result(p);
      }
      ctx.stage.replaceChildren(h('div.panel', null, last[p] && h('p.center.note', null, `Last guess: ${last[p]}`), show, error, range(p)), keys);
      ctx.bot(p, (skill) => { const n = Bots.number(low[p], high[p], skill); show.textContent = String(n); Sound.tap(); ctx.later(() => submit(n), 800); }, 1100);
    }

    function range(p) {
      const l = (low[p] - 1) / max * 100, r = 100 - high[p] / max * 100;
      return h('div', null, h('div.track', null, h('i', { style: `left:${l}%;right:${r}%` })),
        h('div.ends', null, h('span', null, String(low[p])), h('span', null, String(high[p]))));
    }

    function result(p) {
      const foe = 1 - p, them = ctx.players[foe];
      ctx.status(last[p]);
      const roundOver = p !== first;
      if (roundOver && (found[0] || found[1])) {
        const winners = [0, 1].filter((i) => found[i]);
        ctx.stage.replaceChildren(h('div.panel', null, ctx.players.map((q) => h('p.center', { style: `font-weight:800;font-size:20px;color:${q.hex}` }, `${q.name}'s number was ${secret[q.i]}`))));
        ctx.finish({
          winners: winners.length === 2 ? [] : winners, delay: 1200,
          note: winners.length === 2 ? 'You both found it in the same round.' : `Found in ${tries[winners[0]]} ${tries[winners[0]] === 1 ? 'guess' : 'guesses'}.`,
        });
        return;
      }
      ctx.stage.replaceChildren(h('div.panel', null,
        h('p.digits', { style: 'font-size:34px;padding:12px 0' }, found[p] ? 'Found it!' : (last[p].includes('higher') ? 'Higher \u2191' : 'Lower \u2193')),
        found[p] ? h('p.center.note', null, `${them.name} gets one last guess.`) : range(p)),
      ...(ctx.crowd ? [h('button.primary', { type: 'button', onclick: () => { Sound.tap(); guess(foe); } }, `${them.name}'s turn`)] : []));
      if (!ctx.crowd) ctx.later(() => guess(foe), 1900); // the computer needs no handing over
    }
  },
});
