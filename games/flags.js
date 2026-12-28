'use strict';
(() => {
  // Country code and name. The phone draws the flags itself, so they work offline.
  const LIST = 'PK Pakistan,IN India,BD Bangladesh,LK Sri Lanka,NP Nepal,AF Afghanistan,IR Iran,CN China,JP Japan,KR South Korea,TR Turkey,SA Saudi Arabia,AE United Arab Emirates,QA Qatar,KW Kuwait,OM Oman,BH Bahrain,IQ Iraq,JO Jordan,LB Lebanon,PS Palestine,SY Syria,YE Yemen,UZ Uzbekistan,KZ Kazakhstan,MY Malaysia,ID Indonesia,SG Singapore,TH Thailand,VN Vietnam,PH Philippines,MM Myanmar,KH Cambodia,MN Mongolia,MV Maldives,BT Bhutan,GB United Kingdom,FR France,DE Germany,IT Italy,ES Spain,PT Portugal,NL Netherlands,BE Belgium,CH Switzerland,AT Austria,SE Sweden,NO Norway,DK Denmark,FI Finland,IS Iceland,IE Ireland,PL Poland,CZ Czechia,HU Hungary,RO Romania,BG Bulgaria,GR Greece,UA Ukraine,RU Russia,HR Croatia,RS Serbia,AL Albania,US United States,CA Canada,MX Mexico,CU Cuba,JM Jamaica,BR Brazil,AR Argentina,CL Chile,CO Colombia,PE Peru,UY Uruguay,VE Venezuela,EG Egypt,MA Morocco,DZ Algeria,TN Tunisia,LY Libya,SD Sudan,ET Ethiopia,KE Kenya,UG Uganda,TZ Tanzania,NG Nigeria,GH Ghana,SN Senegal,ZA South Africa,ZW Zimbabwe,SO Somalia,AU Australia,NZ New Zealand,FJ Fiji'
    .split(',').map((t) => ({ code: t.slice(0, 2), name: t.slice(3) }));
  const EASY = new Set('PK IN BD LK CN JP TR SA AE GB FR DE IT ES BR AR US CA AU ZA KR NP QA PT RU EG NZ CH SE JM'.split(' '));
  const flag = (code) => String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
  App.register({
    id: 'flags', name: 'Flags Quiz', counts: [2, 4], computer: true,
    icon: '<svg viewBox="0 0 100 76"><path d="M14 8v62" stroke="#22265c" stroke-width="5" stroke-linecap="round"/><path d="M16 10c18-8 28 8 46 0v32c-18 8-28-8-46 0z" fill="#0f7f55" stroke="#22265c" stroke-width="3"/><path d="M44 20a9 9 0 1 0 5 12 7 7 0 1 1-5-12z" fill="#fff"/><circle cx="80" cy="52" r="17" fill="#ffb81c" stroke="#22265c" stroke-width="3"/><path d="M75 48a5 5 0 1 1 7 5c-2 1-2 2-2 4M80 61v.2" fill="none" stroke="#22265c" stroke-width="4" stroke-linecap="round"/></svg>',
    rules: [
      'Look at the flag. When you know the country, hit your own colour first.',
      'Then pick the answer before your time runs out. A right answer is 1 point.',
      'If you are wrong, you sit out that flag and the others can try.',
    ],
    options: [
      { key: 'level', label: 'Flags', def: 'easy', choices: [['easy', 'Famous'], ['all', 'All']] },
      { key: 'rounds', label: 'How many flags', def: 10, choices: [[5, '5'], [10, '10'], [20, '20']] },
    ],
    start(ctx) {
      const pool = ctx.opts.level === 'easy' ? LIST.filter((c) => EASY.has(c.code)) : LIST;
      const deck = shuffle(pool).slice(0, ctx.opts.rounds);
      const pts = Array(ctx.count).fill(0);
      const robots = ctx.players.filter((p) => p.bot), people = ctx.players.filter((p) => !p.bot);
      let n = 0, tick = null, asked = 0;
      ctx.onCleanup(() => clearInterval(tick));
      ask();

      function ask() {
        const item = deck[n], out = new Set();
        const picks = shuffle([item, ...shuffle(pool.filter((c) => c !== item)).slice(0, 3)]);
        const face = h('div.panel.flag', null, h('p.flag-face', { role: 'img', 'aria-label': 'Flag' }, flag(item.code)));
        buzz();

        function buzz() {
          ctx.turn(null); ctx.scores(pts);
          ctx.status(`Flag ${n + 1} of ${deck.length}. Who knows it?`);
          ctx.stage.replaceChildren(face,
            h('div.buzzers', null, ctx.players.map((p) => h(p.bot ? 'button.robot' : 'button', { type: 'button', style: `--c:${p.hex}`, disabled: out.has(p.i), onclick: () => choose(p) }, p.name))),
            h('button.text-btn', { type: 'button', onclick: pass }, people.length === 1 ? "I don't know" : 'Nobody knows'));
          const mine = ++asked, waiting = people.some((p) => !out.has(p.i));
          for (const p of robots) {
            if (out.has(p.i)) continue;
            const [from, more] = [[4500, 4000], [2600, 2600], [1300, 1700]][ctx.match.skill];
            ctx.bot(p.i, () => { if (mine === asked) choose(p); }, waiting ? from + rand(more) : 700 + rand(900));
          }
        }
        /** The people give up on this flag. The computer may still try. */
        function pass() {
          people.forEach((p) => out.add(p.i));
          if (out.size === ctx.count) return reveal(null);
          buzz();
        }
        function choose(p) {
          asked++;
          Sound.good();
          ctx.turn(p.i);
          ctx.ask(p.i, `${p.name}, which country?`);
          ctx.bot(p.i, (skill) => answer(p, Math.random() < [0.6, 0.8, 0.95][skill] ? item : Bots.pick(picks.filter((c) => c !== item))), 1500);
          const bar = h('i'), end = Date.now() + 7000;
          ctx.stage.replaceChildren(face, h('div.track.time', { style: 'width:100%' }, bar),
            h('div.stack', null, picks.map((c) => h('button.pick', { type: 'button', onclick: () => answer(p, c) }, c.name))));
          clearInterval(tick);
          tick = setInterval(() => {
            const left = Math.max(0, end - Date.now());
            bar.style.right = `${100 - left / 70}%`;
            bar.classList.toggle('low', left < 2500);
            if (!left) answer(p, null);
          }, 100);
        }
        function answer(p, c) {
          clearInterval(tick);
          if (c === item) { pts[p.i]++; return reveal(p); }
          Sound.bad();
          out.add(p.i);
          if (out.size === ctx.count) return reveal(null);
          buzz();
          ctx.status(`${c ? 'Wrong' : 'Too slow'}, ${p.name}! Anyone else?`);
        }
        function reveal(p) {
          asked++;
          clearInterval(tick);
          ctx.scores(pts);
          ctx.turn(p ? p.i : null);
          ctx.status(p ? `Right, ${p.name}!` : 'The answer is');
          if (p) Sound.win();
          ctx.stage.replaceChildren(face, h('p.call', null, item.name));
          ctx.later(() => {
            if (++n < deck.length) return ask();
            const top = Math.max(...pts), w = ctx.players.filter((q) => pts[q.i] === top).map((q) => q.i);
            ctx.finish({ winners: w.length === ctx.count ? [] : w, note: `Top score: ${top} of ${deck.length}.`, delay: 100 });
          }, 1900);
        }
      }
    },
  });
})();
