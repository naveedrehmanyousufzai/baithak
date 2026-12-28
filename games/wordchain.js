'use strict';
App.register({
  id: 'wordchain', name: 'Word Chain', counts: [2, 4], computer: true,
  icon: '<svg viewBox="0 0 110 76"><g font-size="25" font-weight="800" text-anchor="middle" font-family="ui-rounded,system-ui,sans-serif" fill="#fff"><rect x="4" y="6" width="46" height="34" rx="10" fill="#d32f3f"/><text x="27" y="32">CAT</text><rect x="58" y="36" width="46" height="34" rx="10" fill="#2360cf"/><text x="81" y="62">TEA</text></g><path d="M56 18h12c8 0 13 4 13 11M74 22l7 8 7-8" fill="none" stroke="#22265c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  rules: [
    'Say a word that starts with the big letter.',
    'Then tap the last letter of your word. The next player must start with that letter.',
    'If the time runs out, you lose a life. Do not repeat a word.',
    'If a word is wrong, tap "Wrong word" and the player who said it loses a life.',
    'The last player with lives wins.',
  ],
  options: [
    { key: 'topic', label: 'Words', def: 'any', choices: [['any', 'Any'], ['names', 'Names'], ['places', 'Places'], ['animals', 'Animals']] },
    { key: 'time', label: 'Seconds for each word', def: 15, choices: [[8, '8'], [15, '15'], [25, '25']] },
    { key: 'lives', label: 'Lives', def: 3, choices: [[1, '1'], [3, '3'], [5, '5']] },
  ],
  start(ctx) {
    const lives = Array(ctx.count).fill(ctx.opts.lives);
    const what = { any: 'a word', names: 'a name', places: 'a place', animals: 'an animal' }[ctx.opts.topic];
    let turn = ctx.round % ctx.count, prev = null, said = 0;
    let letter = 'ABCDEGHKLMNPRST'[rand(15)], from = letter;
    let tick = null, over = false;
    ctx.onCleanup(() => clearInterval(tick));

    const big = h('p.chain-letter');
    const bar = h('i');
    const clock = h('div.track.time', null, bar);
    const keys = h('div.keys', null, [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => h('button', { type: 'button', onclick: () => next(c) }, c)));
    const wrong = h('button.primary.still', { type: 'button', onclick: reject });
    const ask = h('p.center', { style: 'font-weight:700' });
    const heard = h('p.heard', { role: 'status' }), how = h('p.on-color', null, 'Said it? Tap the last letter of your word.');
    const used = new Set(); // the computer's own words
    let go = 0; // counts the goes, so an old thought is dropped
    const live = h('div.stack', null, h('div.panel', null, heard, ask, big, clock), how, keys, wrong);

    const alive = (i) => lives[i] > 0;
    const after = (i) => { do { i = (i + 1) % ctx.count; } while (!alive(i)); return i; };
    const paintLives = () => ctx.scores(lives.map((n) => (n ? '\u2665'.repeat(n) : 'Out')));

    function wait(title, text) {
      clearInterval(tick);
      go++;
      const p = ctx.players[turn], begin = () => { Sound.tap(); prev = null; heard.textContent = ''; run(); };
      ctx.turn(turn);
      ctx.status(title);
      ctx.stage.replaceChildren(
        h('div.panel', null, text && h('p.center', { style: 'font-weight:600;margin-bottom:8px' }, text), h('p.center', { style: 'font-weight:700' }, `${p.name}, your letter is`), h('p.chain-letter', null, letter)),
        ...(p.bot ? [] : [h('button.primary', { type: 'button', onclick: begin }, 'Start the clock')]));
      ctx.bot(turn, begin, 1900);
    }
    function run() {
      const p = ctx.players[turn];
      ctx.turn(turn);
      ctx.ask(turn, `${p.name}'s turn`);
      ask.textContent = p.bot ? `${p.name} needs ${what} that starts with` : `Say ${what} that starts with`;
      how.textContent = p.bot ? 'The computer is thinking.' : 'Said it? Tap the last letter of your word.';
      keys.hidden = p.bot;
      const mine = ++go;
      ctx.bot(turn, (skill) => {
        if (mine !== go || over) return;
        const word = Math.random() < [0.2, 0.08, 0.02][skill] ? null : Bots.word(ctx.opts.topic, letter, used);
        if (!word) return lose(turn, letter, `${p.name} cannot think of a word!`);
        used.add(word);
        heard.textContent = `${p.name} says ${Bots.nice(word)}`;
        next(word[word.length - 1]);
      }, Math.min(ctx.opts.time * 600, 1600 + rand(2200)));
      big.textContent = letter;
      wrong.hidden = prev === null;
      if (prev !== null) wrong.textContent = `Wrong word by ${ctx.players[prev].name}`;
      if (!live.isConnected) ctx.stage.replaceChildren(live);
      const total = ctx.opts.time * 1000, end = Date.now() + total;
      let beep = null;
      const paint = () => {
        const left = Math.max(0, end - Date.now());
        bar.style.right = `${100 - left / total * 100}%`;
        bar.classList.toggle('low', left < 4000);
        const sec = Math.ceil(left / 1000);
        if (sec <= 3 && sec > 0 && sec !== beep) { beep = sec; Sound.tap(); }
        if (!left) lose(turn, letter, 'Time is up!');
      };
      clearInterval(tick);
      tick = setInterval(paint, 100);
      paint();
    }
    function next(c) {
      if (over) return;
      Sound.good();
      said++;
      prev = turn;
      from = letter;
      letter = c;
      if (!ctx.players[prev].bot) heard.textContent = '';
      turn = after(turn);
      run();
    }
    function reject() { if (prev !== null) { said--; lose(prev, from, 'Wrong word!'); } }
    function lose(i, use, why) {
      clearInterval(tick);
      go++;
      Sound.bad();
      lives[i]--;
      letter = use;
      paintLives();
      const p = ctx.players[i];
      const inGame = ctx.players.filter((q) => alive(q.i));
      if (inGame.length === 1) {
        over = true;
        ctx.status(`${p.name} is out!`);
        keys.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        wrong.hidden = true;
        ctx.finish({ winners: [inGame[0].i], note: `${said} ${said === 1 ? 'word' : 'words'} in the chain.` });
        return;
      }
      turn = after(i);
      wait(why, alive(i) ? `${p.name} loses a life.` : `${p.name} is out of the game.`);
    }
    paintLives();
    wait(`${ctx.players[turn].name} starts`, '');
  },
});
