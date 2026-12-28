'use strict';
(() => {
  const ART = {
    badshah: '<svg viewBox="0 0 60 60"><path d="M8 20l12 12 10-20 10 20 12-12-5 30H13z" fill="#ffb81c" stroke="#22265c" stroke-width="3" stroke-linejoin="round"/><circle cx="30" cy="40" r="4" fill="#d32f3f"/></svg>',
    wazeer: '<svg viewBox="0 0 60 60"><path d="M10 34c0-14 9-22 20-22s20 8 20 22c-6 6-34 6-40 0z" fill="#8238bd" stroke="#22265c" stroke-width="3" stroke-linejoin="round"/><path d="M13 27c12 8 24 8 34 0M20 18c8 8 18 10 27 9" fill="none" stroke="#fff" stroke-width="2.5"/><path d="M30 5c6 4 6 10 0 14-6-4-6-10 0-14z" fill="#ffb81c" stroke="#22265c" stroke-width="2.5"/><path d="M14 40c2 12 30 12 32 0" fill="none" stroke="#22265c" stroke-width="3" stroke-linecap="round"/></svg>',
    chor: '<svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="21" fill="#f1c9a0" stroke="#22265c" stroke-width="3"/><path d="M9 25c14-5 28-5 42 0v8c-7 6-15 5-21-1-6 6-14 7-21 1z" fill="#22265c"/><circle cx="21" cy="29" r="3.5" fill="#fff"/><circle cx="39" cy="29" r="3.5" fill="#fff"/><path d="M22 43c5 3 11 3 16-1" fill="none" stroke="#22265c" stroke-width="3" stroke-linecap="round"/></svg>',
    sipahi: '<svg viewBox="0 0 60 60"><path d="M30 6l20 7v15c0 13-8 21-20 26C18 49 10 41 10 28V13z" fill="#2360cf" stroke="#22265c" stroke-width="3" stroke-linejoin="round"/><path d="M30 17l3.8 7.8 8.6 1.2-6.2 6 1.5 8.5-7.7-4-7.7 4 1.5-8.5-6.2-6 8.6-1.2z" fill="#ffb81c"/></svg>',
  };
  const ROLE = {
    badshah: { name: 'Badshah', points: 1000, tip: 'You will be shown to everyone. Relax.' },
    wazeer: { name: 'Wazeer', points: 800, tip: 'You must find the Chor.' },
    sipahi: { name: 'Sipahi', points: 500, tip: 'Look innocent.' },
    chor: { name: 'Chor', points: 0, tip: "Don't get caught." },
  };
  App.register({
    id: 'badshah', name: 'Badshah Wazeer Chor Sipahi', counts: [4], computer: 'luck',
    icon: `<svg viewBox="0 0 132 76">${['badshah', 'wazeer', 'chor'].map((r, i) => ART[r].replace('<svg viewBox="0 0 60 60">', `<g transform="translate(${i * 42} 14) scale(.8)">`).replace('</svg>', '</g>')).join('')}</svg>`,
    rules: [
      'Pass the phone round. Each player looks at their own secret chit.',
      'The Badshah and Wazeer are shown. The Wazeer guesses who the Chor is.',
      'Right: the Wazeer keeps 800. Wrong: the Chor steals the 800.',
      'The Badshah always gets 1000 and the Sipahi 500. Highest total wins.',
    ],
    options: [{ key: 'rounds', label: 'Rounds', def: 5, choices: [[3, '3'], [5, '5'], [10, '10']] }],
    start(ctx) {
      const total = Array(4).fill(0);
      let round = 0;
      ctx.scores(total);
      deal();

      function deal() {
        round++;
        const roles = shuffle(['badshah', 'wazeer', 'chor', 'sipahi']);
        ctx.status(`Round ${round} of ${ctx.opts.rounds}`);
        const first = (round - 1 + ctx.round) % 4;
        peek(0);

        function peek(k) {
          if (k === 4) return reveal();
          const i = (first + k) % 4;
          if (ctx.players[i].bot) return peek(k + 1);
          ctx.pass(i, "Your chit is secret. Don't let anyone see.", () => {
            const role = roles[i];
            let seen = false;
            const fold = h('button.fold', { type: 'button' });
            const next = h('button.primary', { type: 'button', disabled: true, onclick: () => { Sound.tap(); peek(k + 1); } }, 'Done');
            const open = (e) => {
              e.preventDefault();
              fold.replaceChildren(h('div', { html: ART[role] }), h('b', null, ROLE[role].name), h('span', null, ROLE[role].tip));
              seen = true;
            };
            const close = () => {
              fold.replaceChildren('Hold to see your chit', h('span', null, seen ? 'Let go to hide it' : 'It hides when you let go'));
              next.disabled = !seen;
            };
            fold.addEventListener('pointerdown', open);
            for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) fold.addEventListener(ev, close);
            fold.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') open(e); });
            fold.addEventListener('keyup', close);
            fold.addEventListener('contextmenu', (e) => e.preventDefault());
            close();
            ctx.stage.replaceChildren(fold, next);
          });
        }

        function chit(p, shown, onclick) {
          const role = roles[p.i];
          return h(onclick ? 'button.chit' : 'div.chit', { style: `--c:${p.hex}`, ...(onclick && { type: 'button', onclick }) },
            shown && h('div', { html: ART[role] }),
            h('b', null, shown ? ROLE[role].name : '?'), h('small', null, p.name));
        }

        function reveal() {
          const w = roles.indexOf('wazeer');
          const wazeer = ctx.players[w];
          ctx.turn(w);
          ctx.status(`${wazeer.name} is the Wazeer. Who is the Chor?`);
          Sound.good();
          ctx.stage.replaceChildren(
            h('p.on-color', null, `Everyone can look now. ${wazeer.bot ? 'The computer is guessing.' : `${wazeer.name}, tap the player you suspect.`}`),
            h('div.chits', null, ctx.players.map((p) => {
              const known = roles[p.i] === 'badshah' || roles[p.i] === 'wazeer';
              return chit(p, known, known ? null : () => judge(p.i));
            })));
          ctx.bot(w, () => judge(Bots.pick([roles.indexOf('chor'), roles.indexOf('sipahi')])), 2400);
        }

        function judge(guess) {
          const w = roles.indexOf('wazeer'), c = roles.indexOf('chor');
          const right = guess === c;
          const gain = roles.map((r) => ROLE[r].points);
          if (!right) { gain[w] = 0; gain[c] = 800; }
          gain.forEach((g, i) => { total[i] += g; });
          ctx.scores(total);
          ctx.turn(right ? w : c);
          if (right) Sound.good(); else Sound.bad();
          ctx.status(right ? `Caught! ${ctx.players[c].name} is the Chor.` : `Wrong! ${ctx.players[c].name} is the Chor and steals 800.`);
          const cards = h('div.chits', null, ctx.players.map((p) => {
            const el = chit(p, true);
            el.append(h('small', null, `+${gain[p.i]}`));
            return el;
          }));
          if (round < ctx.opts.rounds) {
            ctx.stage.replaceChildren(cards, h('button.primary.still', { type: 'button', onclick: () => { Sound.tap(); deal(); } }, 'Next round'));
          } else {
            ctx.stage.replaceChildren(cards);
            const top = Math.max(...total);
            ctx.finish({ winners: ctx.players.filter((p) => total[p.i] === top).map((p) => p.i), note: `Top score: ${top}.`, delay: 2600 });
          }
        }
      }
    },
  });
})();
