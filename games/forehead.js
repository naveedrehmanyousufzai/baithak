'use strict';
(() => {
  const DECKS = {
    Animals: 'Elephant,Monkey,Snake,Kangaroo,Penguin,Lion,Camel,Goat,Buffalo,Crocodile,Peacock,Frog,Horse,Butterfly,Shark,Giraffe,Owl,Cat,Rabbit,Donkey,Eagle,Bear,Chicken,Spider,Dolphin,Mosquito,Tortoise,Parrot,Octopus,Wolf,Bee,Duck',
    Food: 'Biryani,Pizza,Ice cream,Samosa,Burger,Noodles,Mango,Chai,Popcorn,Watermelon,Lemon,Egg,Paratha,Kebab,Banana,Honey,Soup,Chewing gum,Coconut,Fish,Sugar cane,Jalebi,Corn on the cob,Green chilli,Milkshake,Gol gappa,Cake,Nihari,Spaghetti,Onion',
    Actions: 'Brushing teeth,Swimming,Driving a car,Taking a selfie,Sleeping,Flying a kite,Cooking roti,Playing the drums,Riding a motorbike,Fishing,Ironing clothes,Climbing a ladder,Crying baby,Washing dishes,Skipping rope,Lifting weights,Getting an injection,Sneezing,Dancing at a wedding,Painting a wall,Rowing a boat,Walking a dog,Threading a needle,Putting on make-up,Changing a tyre,Milking a cow,Missing the bus,Walking on ice,Eating something spicy,Posting a letter',
    Sports: 'Cricket bowler,Umpire,Squash,Football goalkeeper,Wicketkeeper,Boxing,Tennis,Wrestling,Golf,Hockey,Archery,Karate,Bowling,Cycling,Surfing,Skiing,Volleyball,Table tennis,Snooker,Long jump,Weightlifting,Basketball,Horse riding,Relay race,Kabaddi,Badminton,Running a marathon,Hitting a six,Javelin,Gymnastics',
    People: 'Doctor,Teacher,Police officer,Barber,Chef,Pilot,Tailor,Magician,Bus conductor,King,Farmer,Photographer,Thief,Bride,Grandmother,Soldier,Rickshaw driver,Dentist,Singer,Baby,Shopkeeper,Robot,News reader,Firefighter,Postman,Clown,Astronaut,Waiter,Mechanic,Lifeguard',
  };
  const used = new Set();
  App.register({
    id: 'forehead', name: 'Forehead Guess', counts: [2, 4],
    icon: '<svg viewBox="0 0 100 76"><circle cx="50" cy="46" r="27" fill="#f1c9a0" stroke="#22265c" stroke-width="3.5"/><rect x="22" y="8" width="56" height="28" rx="6" fill="#2360cf" stroke="#22265c" stroke-width="3.5"/><text x="50" y="28" font-size="17" font-weight="800" text-anchor="middle" fill="#fff" font-family="ui-rounded,system-ui,sans-serif">LION</text><circle cx="40" cy="47" r="3.5" fill="#22265c"/><circle cx="60" cy="47" r="3.5" fill="#22265c"/><path d="M41 58c5 6 13 6 18 0" fill="none" stroke="#22265c" stroke-width="3.5" stroke-linecap="round"/></svg>',
    rules: [
      'Hold the phone sideways on your forehead, with the screen facing your friends.',
      'They act out the word or give clues, but must not say it.',
      'When you guess it, tap the green end. To skip a word, tap the grey end.',
      'Guess as many as you can before time runs out. The most words wins.',
    ],
    options: [
      { key: 'deck', label: 'Words', def: 'Mixed', choices: [['Mixed', 'Mixed'], ...Object.keys(DECKS).map((k) => [k, k])] },
      { key: 'time', label: 'Seconds for each turn', def: 60, choices: [[45, '45'], [60, '60'], [90, '90']] },
      { key: 'rounds', label: 'Turns for each player', def: 1, choices: [[1, '1'], [2, '2'], [3, '3']] },
    ],
    start(ctx) {
      const all = ctx.opts.deck === 'Mixed' ? Object.values(DECKS).join(',').split(',') : DECKS[ctx.opts.deck].split(',');
      const pts = Array(ctx.count).fill(0);
      let turnNo = 0, deck = [], tick = null;
      ctx.onCleanup(() => clearInterval(tick));
      const draw = () => {
        if (!deck.length) {
          deck = shuffle(all.filter((w) => !used.has(w)));
          if (!deck.length) { all.forEach((w) => used.delete(w)); deck = shuffle(all); }
        }
        const w = deck.pop();
        used.add(w);
        return w;
      };
      intro();

      function intro(results) {
        const p = ctx.players[(ctx.round + turnNo) % ctx.count];
        ctx.turn(p.i); ctx.scores(pts);
        ctx.status(`${p.name} is guessing`);
        ctx.stage.replaceChildren(...[results,
          h('div.panel', null, h('p.center', { style: 'font-weight:700;line-height:1.4' }, `${p.name}, tap Start, then put the phone sideways on your forehead. The first word comes after 3 seconds.`)),
          h('button.primary', { type: 'button', onclick: () => countdown(p) }, 'Start')].filter(Boolean));
        window.scrollTo(0, 0);
      }
      /** A full screen that always reads along the long side of the phone. If the phone has
          turned the page itself, nothing is rotated. The word shrinks until it fits. */
      function sideways(p, word, parts) {
        const inner = h('div.side-in', null, parts);
        const box = h('div.side-box', null, inner);
        const screen = h('div.side', { style: `--c:${p.hex}` }, box);
        ctx.stage.append(screen);
        const fit = () => {
          const W = box.clientWidth, H = box.clientHeight, tall = H > W;
          inner.style.width = `${tall ? H : W}px`;
          inner.style.height = `${tall ? W : H}px`;
          inner.style.transform = tall ? `translateX(${W}px) rotate(90deg)` : 'none';
          const room = word.parentElement;
          let size = Math.min(110, Math.floor(inner.offsetHeight * 0.4));
          do { word.style.fontSize = `${size}px`; size -= 3; } while (size > 18 && (word.scrollWidth > room.clientWidth || word.offsetHeight > room.clientHeight - 80));
        };
        const ro = new ResizeObserver(fit);
        ro.observe(box);
        ctx.onCleanup(() => ro.disconnect());
        fit();
        return { screen, fit };
      }
      function countdown(p) {
        const word = h('p.side-word', null, '3');
        const { screen } = sideways(p, word, [h('div.side-mid', null, word)]);
        Sound.tap();
        ctx.later(() => { word.textContent = '2'; Sound.tap(); }, 1000);
        ctx.later(() => { word.textContent = '1'; Sound.tap(); }, 2000);
        ctx.later(() => { screen.remove(); play(p); }, 3000);
      }
      function play(p) {
        const done = [];
        let word = draw(), lock = 0, over = false;
        const text = h('p.side-word', null, word), clock = h('p.side-clock');
        const mark = (ok) => {
          if (over || Date.now() < lock) return;
          lock = Date.now() + 450; // stops a double tap counting twice
          done.push([word, ok]);
          if (ok) Sound.good(); else Sound.tone(260, 0.12);
          word = draw();
          text.textContent = word;
          fit();
        };
        const { screen, fit } = sideways(p, text, [
          h('button.side-skip', { type: 'button', onclick: () => mark(false) }, 'Skip'),
          h('div.side-mid', null, clock, text),
          h('button.side-got', { type: 'button', onclick: () => mark(true) }, 'Got it')]);
        const end = Date.now() + ctx.opts.time * 1000;
        let last = null;
        const paint = () => {
          const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
          if (left === last) return;
          last = left;
          clock.textContent = String(left);
          if (left <= 5 && left) Sound.tap();
          if (left) return;
          over = true;
          clearInterval(tick);
          Sound.bad();
          screen.remove();
          finish(p, done);
        };
        clearInterval(tick);
        tick = setInterval(paint, 100);
        paint();
      }
      function finish(p, done) {
        const got = done.filter((d) => d[1]).length;
        pts[p.i] += got;
        turnNo++;
        const results = h('div.panel', null,
          h('h3', { style: 'font-size:20px' }, `${p.name} got ${got}`),
          h('div.word-list', null, done.map(([w, ok]) => h(ok ? 'span.yes' : 'span', null, w))));
        if (turnNo < ctx.count * ctx.opts.rounds) return intro(results);
        ctx.scores(pts);
        ctx.status('All turns finished');
        ctx.stage.replaceChildren(results);
        const top = Math.max(...pts), w = ctx.players.filter((q) => pts[q.i] === top).map((q) => q.i);
        ctx.finish({ winners: w.length === ctx.count ? [] : w, note: `Most words: ${top}.`, delay: 2500 });
      }
    },
  });
})();
