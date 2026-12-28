'use strict';
(() => {
  const WORDS = 'House,Tree,Cat,Fish,Car,Sun,Umbrella,Bicycle,Kite,Snake,Elephant,Pizza,Ice cream,Banana,Rocket,Boat,Aeroplane,Train,Rickshaw,Truck,Camel,Mosque,Minaret,Cricket bat,Football,Crown,Ghost,Robot,Spider,Butterfly,Flower,Mountain,Rainbow,Cloud,Lightning,Moon,Star,Clock,Chair,Bed,Lamp,Television,Mobile phone,Key,Lock,Scissors,Hammer,Ladder,Bridge,Castle,Island,Volcano,Beach,River,Teapot,Cup of chai,Samosa,Mango,Watermelon,Burger,Egg,Cake,Candle,Balloon,Gift,Guitar,Drum,Book,Pencil,School bag,Glasses,Hat,Shoe,Shirt,Sock,Ring,Beard,Moustache,Eye,Hand,Tooth,Skeleton,Baby,Doctor,King,Thief,Pirate,Mermaid,Dragon,Dinosaur,Penguin,Giraffe,Monkey,Lion,Horse,Cow,Goat,Chicken,Duck,Owl,Bee,Snail,Tortoise,Crocodile,Shark,Octopus,Crab,Snowman,Igloo,Tent,Fire,Swimming pool,Slide,Swing,Traffic light,Petrol pump,Hospital,Prison,Wedding,Birthday,Football goal,Stumps,Trophy,Medal,Treasure map,Magnet,Telescope,Parachute,Helicopter,Submarine,Tractor,Donkey cart,Ceiling fan,Toothbrush,Bucket,Broom,Pillow'.split(',');
  const INKS = ['#22265c', '#d32f3f', '#2360cf', '#0f7f55', '#ffb81c', '#a8562a'];
  const used = new Set();
  const pickWord = () => {
    let pool = WORDS.filter((w) => !used.has(w));
    if (!pool.length) { used.clear(); pool = WORDS; }
    const w = pool[rand(pool.length)];
    used.add(w);
    return w;
  };
  App.register({
    id: 'drawguess', name: 'Draw and Guess', counts: [2, 4],
    icon: '<svg viewBox="0 0 100 76"><rect x="5" y="5" width="70" height="60" rx="8" fill="#fff" stroke="#22265c" stroke-width="4"/><path d="M18 50V34l15-13 15 13v16z" fill="none" stroke="#d32f3f" stroke-width="4" stroke-linejoin="round"/><circle cx="59" cy="20" r="6" fill="#ffb81c"/><path d="M58 70l3-13 25-27 10 9-25 27z" fill="#2360cf" stroke="#22265c" stroke-width="3" stroke-linejoin="round"/></svg>',
    rules: [
      'The player who draws holds the box to see the secret word. The others look away.',
      'Draw it with your finger. No letters, no numbers and no talking.',
      'The others shout their guesses. Tap the name of whoever says it first.',
      'A right guess is 1 point. With 4 players, the one who drew it gets 1 too.',
    ],
    options: [
      { key: 'time', label: 'Seconds to draw', def: 60, choices: [[45, '45'], [60, '60'], [90, '90']] },
      { key: 'rounds', label: 'Turns for each player', def: 2, choices: [[1, '1'], [2, '2'], [3, '3']] },
    ],
    start(ctx) {
      const pts = Array(ctx.count).fill(0);
      let n = 0, tick = null;
      ctx.onCleanup(() => clearInterval(tick));
      ready();

      function ready() {
        const p = ctx.players[(ctx.round + n) % ctx.count];
        let word = pickWord(), seen = false;
        ctx.turn(p.i); ctx.scores(pts);
        ctx.status(`${p.name} draws. Others, look away!`);
        const box = h('button.fold.short', { type: 'button' });
        const go = h('button.primary', { type: 'button', disabled: true, onclick: () => { Sound.good(); paint(p, word); } }, 'Start drawing');
        const other = h('button.text-btn', { type: 'button', onclick: () => { word = pickWord(); seen = false; Sound.tap(); hide(); } }, 'Give me another word');
        const show = (e) => { e.preventDefault(); seen = true; box.replaceChildren(h('b', null, word), h('span', null, 'Let go to hide it')); };
        const hide = () => { box.replaceChildren('Hold to see your word', h('span', null, 'It hides when you let go')); go.disabled = !seen; };
        box.addEventListener('pointerdown', show);
        for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) box.addEventListener(ev, hide);
        box.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') show(e); });
        box.addEventListener('keyup', hide);
        box.addEventListener('contextmenu', (e) => e.preventDefault());
        hide();
        ctx.stage.replaceChildren(box, go, other);
      }

      function paint(p, word) {
        ctx.status(`What is ${p.name} drawing?`);
        const lines = [];
        let ink = INKS[0], line = null, over = false;
        const redraw = (g) => {
          g.fillStyle = '#fff'; g.fillRect(0, 0, 360, 440);
          g.lineCap = g.lineJoin = 'round'; g.lineWidth = 6;
          for (const l of lines) {
            if (l.pts.length === 1) { disc(g, l.pts[0][0], l.pts[0][1], 3, l.ink); continue; }
            g.strokeStyle = l.ink; g.beginPath();
            l.pts.forEach(([x, y], i) => {
              if (!i) return g.moveTo(x, y);
              const [a, b] = l.pts[i - 1];
              g.quadraticCurveTo(a, b, (a + x) / 2, (b + y) / 2); // smooths the finger's path
            });
            g.lineTo(...l.pts[l.pts.length - 1]); g.stroke();
          }
        };
        const field = canvasStage(ctx, 'Drawing', redraw);
        field.canvas.classList.add('paper');
        field.canvas.addEventListener('pointerdown', (e) => {
          if (over || line) return;
          field.canvas.setPointerCapture(e.pointerId);
          line = { id: e.pointerId, ink, pts: [field.at(e)] };
          lines.push(line);
          field.paint();
        });
        field.canvas.addEventListener('pointermove', (e) => {
          if (line?.id !== e.pointerId) return;
          for (const c of e.getCoalescedEvents?.() || [e]) line.pts.push(field.at(c));
          field.paint();
        });
        for (const ev of ['pointerup', 'pointercancel']) field.canvas.addEventListener(ev, (e) => { if (line?.id === e.pointerId) line = null; });

        const bar = h('i');
        const colours = INKS.map((c) => h('button.ink', {
          type: 'button', style: `--c:${c}`, 'aria-label': 'Pen colour', 'aria-pressed': String(c === ink),
          onclick: (e) => { ink = c; colours.forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); },
        }));
        const tools = h('div.tools', null, colours,
          h('button.tool', { type: 'button', onclick: () => { line = null; lines.pop(); field.paint(); } }, 'Undo'),
          h('button.tool', { type: 'button', onclick: () => { line = null; lines.length = 0; field.paint(); } }, 'Clear'));
        const names = h('div.guessers', null, ctx.players.filter((q) => q !== p).map((q) => h('button', { type: 'button', style: `--c:${q.hex}`, onclick: () => end(q) }, `${q.name} got it`)));
        ctx.stage.replaceChildren(h('div.track.time', { style: 'width:100%' }, bar), field.canvas, tools, names);

        const total = ctx.opts.time * 1000, stop = Date.now() + total;
        let beep = null;
        clearInterval(tick);
        tick = setInterval(() => {
          const left = Math.max(0, stop - Date.now()), sec = Math.ceil(left / 1000);
          bar.style.right = `${100 - left / total * 100}%`;
          bar.classList.toggle('low', left < 10000);
          if (sec <= 5 && sec && sec !== beep) { beep = sec; Sound.tap(); }
          if (!left) end(null);
        }, 100);

        function end(q) {
          if (over) return;
          over = true;
          line = null;
          clearInterval(tick);
          if (q) { pts[q.i]++; if (ctx.count === 4) pts[p.i]++; Sound.win(); } else Sound.bad();
          ctx.scores(pts);
          ctx.status(q ? `${q.name} got it!` : 'Time is up!');
          n++;
          const last = n >= ctx.count * ctx.opts.rounds;
          tools.remove();
          names.replaceWith(h('p.call', null, word), ...(last ? [] : [h('button.primary', { type: 'button', onclick: () => { Sound.tap(); ready(); } }, 'Next player')]));
          if (!last) return;
          const top = Math.max(...pts), w = ctx.players.filter((x) => pts[x.i] === top).map((x) => x.i);
          ctx.finish({ winners: w.length === ctx.count ? [] : w, note: `Top score: ${top}.`, delay: 2500 });
        }
      }
    },
  });
})();
