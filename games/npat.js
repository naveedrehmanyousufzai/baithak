'use strict';
(() => {
  const FIELDS = ['Name', 'Place', 'Animal', 'Thing'];
  const LETTERS = 'ABCDEFGHIJKLMNOPRSTW';
  const clean = (t) => t.trim().toLowerCase().replace(/\s+/g, ' ');
  App.register({
    id: 'npat', name: 'Name Place Animal Thing', counts: [2, 4], computer: true,
    icon: '<svg viewBox="0 0 110 76"><rect x="6" y="6" width="98" height="64" rx="8" fill="#fff" stroke="#22265c" stroke-width="4"/><path d="M42 6v64M42 24h62M42 40h62M42 55h62" stroke="#22265c" stroke-width="2.5"/><text x="24" y="50" font-size="38" font-weight="800" text-anchor="middle" fill="#d32f3f" font-family="ui-rounded,system-ui,sans-serif">A</text><g stroke-width="4" stroke-linecap="round"><path d="M51 15h30" stroke="#d32f3f"/><path d="M51 32h40" stroke="#2360cf"/><path d="M51 48h24" stroke="#0f7f55"/><path d="M51 63h34" stroke="#8238bd"/></g></svg>',
    rules: [
      'Each player gets the same letter, one after the other. Keep it secret when you pass the phone.',
      'Write a name, a place, an animal and a thing that start with it before time runs out.',
      'An answer nobody else wrote is 10 points. A shared answer is 5.',
      'Check the answers together and cross out any that are wrong.',
    ],
    options: [
      { key: 'time', label: 'Seconds for each player', def: 60, choices: [[45, '45'], [60, '60'], [90, '90']] },
      { key: 'rounds', label: 'Rounds', def: 3, choices: [[1, '1'], [3, '3'], [5, '5']] },
    ],
    start(ctx) {
      const total = Array(ctx.count).fill(0);
      const letters = shuffle(LETTERS);
      let round = 0;
      let tick = null;
      ctx.onCleanup(() => clearInterval(tick));
      ctx.scores(total);
      play();

      function play() {
        const letter = letters[round++ % letters.length];
        const answers = ctx.players.map(() => FIELDS.map(() => ''));
        const first = (round - 1 + ctx.round) % ctx.count;
        ctx.status(`Round ${round} of ${ctx.opts.rounds}`);
        write(0);

        function write(k) {
          if (k === ctx.count) return check();
          const i = (first + k) % ctx.count;
          if (ctx.players[i].bot) { // easier levels leave more gaps
            const lists = Bots.words();
            answers[i] = ['names', 'places', 'animals', 'things'].map((t) => {
              const fits = lists[t].filter((w) => w[0] === letter);
              return fits.length && Math.random() < [0.55, 0.8, 0.97][ctx.match.skill] ? Bots.nice(Bots.pick(fits)) : '';
            });
            return write(k + 1);
          }
          ctx.pass(i, `You have ${ctx.opts.time} seconds. The clock starts when you tap.`, () => {
            const end = Date.now() + ctx.opts.time * 1000;
            const clock = h('span.clock', { role: 'timer' });
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              clearInterval(tick);
              document.activeElement?.blur();
              write(k + 1);
            };
            const inputs = FIELDS.map((f, n) => h('input', {
              type: 'text', maxLength: 24, autocomplete: 'off', autocorrect: 'off', spellcheck: false, autocapitalize: 'words',
              enterKeyHint: n < 3 ? 'next' : 'done', 'aria-label': f,
              oninput: (e) => { answers[i][n] = e.target.value; },
              onkeydown: (e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (n < 3) inputs[n + 1].focus(); else e.target.blur();
              },
            }));
            const panel = h('div.panel', null,
              h('div.letter-row', null, h('span.letter', null, letter), clock),
              FIELDS.map((f, n) => h('label.answer', null, h('span', null, f), inputs[n])));
            ctx.stage.style.justifyContent = 'flex-start';
            ctx.stage.replaceChildren(panel, h('button.primary', { type: 'button', onclick: finish }, 'Done'));
            inputs[0].focus();
            let last = null;
            const paint = () => {
              const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
              if (left === last) return;
              last = left;
              clock.textContent = `${left}s`;
              clock.classList.toggle('low', left <= 10);
              if (left <= 5 && left > 0) Sound.tap();
              if (!left) { Sound.bad(); finish(); }
            };
            clearInterval(tick);
            tick = setInterval(paint, 200);
            paint();
          });
        }

        function check() {
          ctx.turn(null);
          ctx.status(`Letter ${letter}. Tap an answer to cross it out.`);
          ctx.stage.style.justifyContent = 'flex-start';
          const ok = answers.map((row) => row.map((a) => clean(a).startsWith(letter.toLowerCase())));
          const points = (i, f) => {
            if (!ok[i][f]) return 0;
            const same = answers.some((row, j) => j !== i && ok[j][f] && clean(row[f]) === clean(answers[i][f]));
            return same ? 5 : 10;
          };
          const sum = (i) => FIELDS.reduce((t, _, f) => t + points(i, f), 0);
          const list = h('div.panel.check');
          const paint = () => {
            list.replaceChildren(...FIELDS.flatMap((f, n) => [h('h3', null, f), ...ctx.players.map((p) => h('button', {
              type: 'button', style: `--c:${p.hex};--s:${p.soft}`, disabled: !clean(answers[p.i][n]),
              className: ok[p.i][n] ? '' : 'no',
              'aria-label': `${p.name}: ${answers[p.i][n] || 'no answer'}, ${points(p.i, n)} points`,
              onclick: () => { ok[p.i][n] = !ok[p.i][n]; Sound.tap(); paint(); },
            }, h('i'), h('span', null, clean(answers[p.i][n]) ? answers[p.i][n].trim() : `${p.name}: no answer`), h('b', null, String(points(p.i, n)))))]));
            ctx.scores(total.map((t, i) => t + sum(i)));
          };
          paint();
          const last = round >= ctx.opts.rounds;
          const next = h('button.primary', {
            type: 'button',
            onclick: () => {
              next.disabled = true;
              ctx.players.forEach((p) => { total[p.i] += sum(p.i); });
              list.querySelectorAll('button').forEach((b) => { b.disabled = true; });
              Sound.good();
              if (!last) return play();
              const top = Math.max(...total);
              const best = ctx.players.filter((p) => total[p.i] === top).map((p) => p.i);
              const all = best.length === ctx.count;
              ctx.finish({ winners: all ? [] : best, note: `Top score: ${top} points.`, delay: 200 });
            },
          }, last ? 'Final score' : 'Next letter');
          ctx.stage.replaceChildren(list, next);
          window.scrollTo(0, 0);
        }
      }
    },
  });
})();
