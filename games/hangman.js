'use strict';
(() => {
  const WORDS = {
    Food: 'BIRYANI,SAMOSA,PIZZA,MANGO,PANCAKE,CHOCOLATE,KEBAB,NOODLES,PINEAPPLE,BURGER,PARATHA,HONEY,POPCORN,LASSI',
    Animal: 'ELEPHANT,GIRAFFE,CROCODILE,PENGUIN,BUFFALO,MARKHOR,OCTOPUS,KANGAROO,PEACOCK,SCORPION,CAMEL,DOLPHIN,LEOPARD',
    Place: 'LAHORE,KARACHI,LONDON,ISTANBUL,MAKKAH,DUBAI,PARIS,PESHAWAR,TOKYO,AIRPORT,HOSPITAL,LIBRARY,STADIUM,MOUNTAIN',
    Thing: 'UMBRELLA,BICYCLE,KEYBOARD,TELEVISION,SCISSORS,WINDOW,RICKSHAW,LANTERN,GUITAR,MIRROR,BLANKET,TELESCOPE,BACKPACK',
    Sport: 'CRICKET,FOOTBALL,HOCKEY,TENNIS,BADMINTON,SQUASH,WRESTLING,SWIMMING,ARCHERY,BOWLING,VOLLEYBALL',
  };
  const PARTS = [
    '<circle cx="118" cy="50" r="15"/>', '<path d="M118 65v42"/>', '<path d="M118 76l-20 16"/>',
    '<path d="M118 76l20 16"/>', '<path d="M118 107l-17 26"/>', '<path d="M118 107l17 26"/>',
  ];
  const used = new Set();
  App.register({
    id: 'hangman', name: 'Hangman', counts: [2], computer: true,
    icon: '<svg viewBox="0 0 100 76"><g fill="none" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 71h34M18 71V6h34v9" stroke="#22265c"/><circle cx="52" cy="23" r="8" stroke="#d32f3f"/><path d="M52 31v17M52 36l-9 7M52 36l9 7M52 48l-8 12M52 48l8 12" stroke="#d32f3f"/></g><path d="M68 71h10M84 71h10" stroke="#2360cf" stroke-width="5" stroke-linecap="round"/></svg>',
    rules: [
      'One player types a secret word. The other guesses it letter by letter.',
      'Six wrong letters and the guesser loses.',
      'Swap after every word. You can also let the phone pick the word.',
    ],
    start(ctx) {
      const guesser = ctx.round % 2, setter = 1 - guesser;
      const G = ctx.players[guesser], S = ctx.players[setter];
      ctx.status('');
      if (S.bot) { ctx.turn(guesser); return anyWord(); }
      ctx.pass(setter, `Type a secret word for ${G.name} to guess.`, () => {
        ctx.status(`${S.name}, set the word`);
        const word = h('input.text-field', { type: 'text', id: 'hw', maxLength: 20, autocomplete: 'off', autocorrect: 'off', spellcheck: false, autocapitalize: 'characters', enterKeyHint: 'done' });
        const hint = h('input.text-field', { type: 'text', id: 'hh', maxLength: 30, autocomplete: 'off', placeholder: 'For example: a fruit', enterKeyHint: 'done' });
        const error = h('p.error', { role: 'alert' });
        word.addEventListener('input', () => { error.textContent = ''; });
        ctx.stage.style.justifyContent = 'flex-start';
        ctx.stage.replaceChildren(h('form.panel', {
          onsubmit: (e) => {
            e.preventDefault();
            const w = word.value.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ');
            if (!/^[A-Z ]+$/.test(w) || w.replace(/ /g, '').length < 2) {
              error.textContent = 'Use at least 2 letters, A to Z only.';
              return;
            }
            document.activeElement?.blur();
            begin(w, hint.value.trim());
          },
        },
        h('label', { htmlFor: 'hw' }, 'Secret word'), word,
        h('label', { htmlFor: 'hh' }, 'Hint (if you want)'), hint, error,
        h('div.stack', null,
          h('button.primary', { type: 'submit' }, 'Use this word'),
          h('button.secondary', {
            type: 'button',
            onclick: anyWord,
          }, 'Let the phone pick'))));
      });

      function anyWord() {
        const all = Object.entries(WORDS).flatMap(([k, v]) => v.split(',').map((w) => [w, k]));
        let pool = all.filter(([w]) => !used.has(w));
        if (!pool.length) { used.clear(); pool = all; }
        const [w, k] = pool[rand(pool.length)];
        used.add(w);
        begin(w, k);
      }

      function begin(word, hint) {
        ctx.pass(guesser, 'Guess the word, one letter at a time.', () => {
          ctx.stage.style.justifyContent = '';
          const tried = new Set();
          let wrong = 0, over = false;
          const art = h('div');
          const row = h('div.word');
          const keys = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => h('button', { type: 'button', onclick: () => guess(c) }, c));
          ctx.stage.replaceChildren(
            h('div.panel', null, art, row, hint && h('p.note.center', { style: 'margin-top:12px' }, `Hint: ${hint}`)),
            h('div.keys', null, keys));
          paint();
          robot();

          /** The computer sees only the letters that are found, like a person. */
          function robot() {
            ctx.bot(guesser, (skill) => guess(Bots.hangman([...word].map((l) => (l === ' ' || tried.has(l) ? l : '_')).join(''), tried, skill, Object.values(WORDS).flatMap((w) => w.split(',')))), 1300);
          }

          function guess(c) {
            if (over || tried.has(c)) return;
            tried.add(c);
            const hit = word.includes(c);
            const key = keys[c.charCodeAt(0) - 65];
            key.classList.add(hit ? 'hit' : 'miss');
            key.disabled = true;
            if (hit) Sound.good(); else { wrong++; Sound.bad(); }
            const won = [...word].every((l) => l === ' ' || tried.has(l));
            over = won || wrong >= 6;
            paint();
            if (over) {
              ctx.finish({
                winners: [won ? guesser : setter], next: 'Swap and play', delay: 1300,
                note: won ? `${G.name} found ${word}.` : `The word was ${word}.`,
              });
            } else robot();
          }
          function paint() {
            art.innerHTML = `<svg class="gallows" viewBox="0 0 170 160" role="img" aria-label="${wrong} of 6 wrong"><g fill="none" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 152h76M38 152V12h80v20" stroke="#22265c"/><g stroke="#d32f3f">${PARTS.slice(0, wrong).join('')}</g></g></svg>`;
            row.replaceChildren(...[...word].map((l) => {
              if (l === ' ') return h('span.gap');
              const known = tried.has(l);
              return h(over && !known ? 'span.missed' : 'span', null, known || over ? l : '');
            }));
            const left = 6 - wrong;
            const rest = `${left} wrong ${left === 1 ? 'guess' : 'guesses'} left.`;
            ctx.status(over ? (left ? 'Got it!' : 'Out of guesses') : G.bot ? `${G.name} is guessing. ${rest}` : `${G.name}, pick a letter. ${rest}`);
          }
        });
      }
    },
  });
})();
