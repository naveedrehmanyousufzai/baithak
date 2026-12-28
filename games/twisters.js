'use strict';
(() => {
  const TEXT = {
    urdu: [
      'Kaccha papad, pakka papad',
      'Samajh samajh ke samajh ko samjho, samajh samajhna bhi ek samajh hai',
      'Khadak Singh ke khadakne se khadakti hain khidkiyan',
      'Unt uncha, unt ki peeth unchi, unchi poonch unt ki',
      'Chandu ke chacha ne Chandu ki chachi ko chandi ke chamche se chutney chatai',
      'Pake ped par paka papita, paka ped ya paka papita',
      'Lal lorry, peeli lorry, lal lorry, peeli lorry',
      'Dubey dubai mein doob gaya',
      'Kala kabootar, safaid tarbooz, kala tarbooz, safaid kabootar',
      'Chacha ke chaure chabootre par chacha ne chidiya chugai',
    ],
    english: [
      'She sells seashells by the seashore',
      'Red lorry, yellow lorry, red lorry, yellow lorry',
      'Peter Piper picked a peck of pickled peppers',
      'How can a clam cram in a clean cream can?',
      'Six slippery snails slid slowly seaward',
      'I saw Susie sitting in a shoeshine shop',
      'Fuzzy Wuzzy was a bear. Fuzzy Wuzzy had no hair',
      'Fresh fried fish, fish fresh fried',
      'Which wristwatches are Swiss wristwatches?',
      'Betty bought a bit of better butter',
      'A proper copper coffee pot',
      'Eleven benevolent elephants',
      'Greek grapes, Greek grapes, Greek grapes',
      'Three free throws, three free throws',
      'Unique New York, you know you need unique New York',
    ],
  };
  App.register({
    id: 'twisters', name: 'Tongue Twisters', counts: [2, 4],
    icon: '<svg viewBox="0 0 100 76"><path d="M50 8c26 0 42 12 42 28 0 22-18 34-42 34S8 58 8 36C8 20 24 8 50 8z" fill="#22265c"/><path d="M18 27c10-9 54-9 64 0l-4 9H22z" fill="#fff"/><path d="M34 60c-2-16 6-20 16-14 10-6 20 2 14 12-4 8-26 10-30 2z" fill="#d32f3f"/><path d="M50 47c-3 5 3 8-1 13" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>',
    rules: [
      'Tap Start and say the line three times, fast, before time runs out.',
      'Your friends are the judges. If you said it right all three times, you get a point.',
      'If you trip, no point. The most points wins.',
    ],
    options: [
      { key: 'lang', label: 'Language', def: 'both', choices: [['both', 'Both'], ['urdu', 'Urdu'], ['english', 'English']] },
      { key: 'rounds', label: 'Turns for each player', def: 3, choices: [[1, '1'], [2, '2'], [3, '3']] },
    ],
    start(ctx) {
      const pool = ctx.opts.lang === 'both' ? [...TEXT.urdu, ...TEXT.english] : TEXT[ctx.opts.lang];
      const pts = Array(ctx.count).fill(0);
      let deck = shuffle(pool), n = 0, tick = null;
      ctx.onCleanup(() => clearInterval(tick));
      ready();

      function ready() {
        const p = ctx.players[(ctx.round + n) % ctx.count];
        if (!deck.length) deck = shuffle(pool);
        const line = deck.pop();
        // Three times at a quick speaking pace.
        const secs = Math.max(8, Math.round(line.split(/\s+/).length * 3 / 2.6) + 3);
        const bar = h('i');
        ctx.turn(p.i); ctx.scores(pts);
        ctx.status(`${p.name}, say it three times`);
        const card = h('div.panel', null, h('p.twister', null, line), h('div.track.time', null, bar));
        ctx.stage.replaceChildren(card, h('button.primary', { type: 'button', onclick: go }, `Start (${secs} seconds)`));

        function go() {
          Sound.good();
          const end = Date.now() + secs * 1000;
          const judge = (ok) => {
            clearInterval(tick);
            if (ok) { pts[p.i]++; Sound.win(); } else Sound.bad();
            ctx.scores(pts);
            ctx.status(ok ? 'Perfect! 1 point' : 'No point this time');
            ctx.stage.replaceChildren(card);
            ctx.later(() => {
              if (++n < ctx.count * ctx.opts.rounds) return ready();
              const top = Math.max(...pts), w = ctx.players.filter((q) => pts[q.i] === top).map((q) => q.i);
              ctx.finish({ winners: w.length === ctx.count ? [] : w, note: `Top score: ${top}.`, delay: 100 });
            }, 1300);
          };
          ctx.stage.replaceChildren(card, h('p.on-color', null, 'Judges, did they get it right three times?'),
            h('button.primary', { type: 'button', onclick: () => judge(true) }, 'Yes, all three'),
            h('button.primary', { type: 'button', onclick: () => judge(false) }, 'No, they tripped'));
          clearInterval(tick);
          tick = setInterval(() => {
            const left = Math.max(0, end - Date.now());
            bar.style.right = `${100 - left / secs / 10}%`;
            bar.classList.toggle('low', left < 3000);
            if (!left) { clearInterval(tick); Sound.bad(); ctx.status('Time is up! Judges?'); }
          }, 100);
        }
      }
    },
  });
})();
