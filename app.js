'use strict';
/* Shell: home, setup, turn colours, passing the phone, results, sound, offline status. */

/** Build an element: h('div.card', {onclick}, child, 'text') */
function h(spec, props, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v; // only ever static markup from this app
    else if (k === 'style') el.style.cssText = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
}

const svgNS = 'http://www.w3.org/2000/svg';
function s(tag, attrs, ...kids) {
  const el = document.createElementNS(svgNS, tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}

const rand = (n) => Math.floor(Math.random() * n);
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const store = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem('baithak.' + key)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem('baithak.' + key, JSON.stringify(value)); } catch { /* private mode */ }
  },
};

const Sound = {
  on: store.get('sound', true),
  ctx: null,
  wake() {
    if (!this.on) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx ||= new AC();
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    return this.ctx;
  },
  tone(freq, dur = 0.1, type = 'sine', vol = 0.15, delay = 0) {
    const c = this.wake();
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur);
  },
  tap() { Sfx.play('tap', 0.45); },
  good() { Sfx.play('good', 0.5, { vary: 0 }); },
  bad() { Sfx.play('bad', 0.55, { vary: 0 }); },
  win() { Sfx.play('win', 0.6, { vary: 0 }); },
  knock(v) { Sfx.play('clack', Math.min(0.9, v * 3)); },
};

const COLORS = [
  { key: 'red', hex: '#d32f3f', soft: '#fbdfe1' },
  { key: 'blue', hex: '#2360cf', soft: '#dce7fb' },
  { key: 'green', hex: '#0f7f55', soft: '#d5efe4' },
  { key: 'purple', hex: '#8238bd', soft: '#ecdff7' },
];

const ICON = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  help: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9a3 3 0 1 1 4.6 2.5c-1 .7-1.6 1.2-1.6 2.5M12 18v.1"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 0 1 0 6"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10zM17 10l4 4M21 10l-4 4"/></svg>',
};

/** A drawing board that is always 360 by 440 units, whatever the phone. draw(g) paints it. */
function canvasStage(ctx, label, draw) {
  const W = 360, H = 440;
  const canvas = h('canvas.field-canvas', { role: 'img', 'aria-label': label });
  const g = canvas.getContext('2d');
  const paint = () => {
    if (!canvas.width) return;
    const k = canvas.width / W;
    g.setTransform(k, 0, 0, k, 0, 0);
    draw(g);
  };
  const ro = new ResizeObserver(() => {
    if (!canvas.clientWidth) return;
    canvas.width = Math.round(canvas.clientWidth * Math.min(3, devicePixelRatio || 1));
    canvas.height = Math.round(canvas.width * H / W);
    paint();
  });
  ro.observe(canvas);
  let raf = 0;
  ctx.onCleanup(() => { ro.disconnect(); cancelAnimationFrame(raf); });
  return {
    canvas, W, H, paint,
    at: (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; },
    /** Call step(seconds, total) every frame until it returns false. */
    run(step) {
      cancelAnimationFrame(raf);
      let prev = performance.now(), total = 0;
      const tick = (now) => {
        if (!ctx.alive) return;
        const dt = Math.min(0.04, Math.max(0, now - prev) / 1000);
        prev = now; total += dt;
        const more = step(dt, total) !== false;
        paint();
        if (more) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    },
    stop: () => cancelAnimationFrame(raf),
  };
}
const disc = (g, x, y, r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };

const GROUPS = [
  ['Board games', ['ludo', 'carrom', 'battleship', 'box', 'ttt']],
  ['Sports', ['bookcricket', 'bowling', 'skeeball', 'golf', 'darts', 'basketball', 'archery']],
  ['Words and guessing', ['npat', 'badshah', 'wordchain', 'hangman', 'number', 'flags', 'forehead', 'drawguess', 'twisters']],
];

const App = {
  games: [],
  cleanup: [],
  offlineState: 'checking',

  register(game) { this.games.push(game); },

  get root() { return document.getElementById('app'); },

  boot() {
    this.names = store.get('names', ['', '', '', '']);
    this.home();
    this.setupOffline();
    // iOS only allows sound after a touch.
    document.addEventListener('pointerdown', () => Sound.wake(), { passive: true });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
  },

  color(hex) {
    document.body.style.backgroundColor = hex;
    document.querySelector('meta[name=theme-color]').content = hex;
  },

  show(...nodes) {
    this.cleanup.splice(0).forEach((fn) => fn());
    this.root.replaceChildren(...nodes);
    window.scrollTo(0, 0);
  },

  playerName(i) { return (this.names[i] || '').trim() || `Player ${i + 1}`; },

  /* ---------- Home ---------- */
  home() {
    Sfx.room('room');
    this.color('#ffb81c');
    const sound = h('button.icon-btn', {
      type: 'button',
      onclick: () => {
        Sound.on = !Sound.on;
        store.set('sound', Sound.on);
        paint();
        Sound.tap();
      },
    });
    const paint = () => {
      sound.innerHTML = Sound.on ? ICON.soundOn : ICON.soundOff;
      sound.setAttribute('aria-label', Sound.on ? 'Turn sound off' : 'Turn sound on');
    };
    paint();
    // Before it is on the Home Screen, the how-to comes first. After that it is a footnote.
    const installed = this.installed();
    this.offlineEl = h(installed ? 'div.offline' : 'div.offline.first', { role: 'status' });
    this.show(h('main.home', null,
      h('header.home-head', null,
        h('img.home-icon', { src: 'icons/icon-192.png', alt: '', width: 84, height: 84 }), h('div', null, h('h1', null, 'Baithak'), h('p.tagline', null, 'Khelo • Hanso • Jeeto'), h('p.tagline-ur', { lang: 'ur', dir: 'rtl' }, 'کھیلو ہنسو جیتو'), h('p', null, 'One phone. Play with friends or against the computer.'), Brand.line()),
        sound),
      !installed && this.offlineEl,
      GROUPS.map(([title, ids]) => h('section', null, h('h2', null, title),
        h('div.tiles', null, ids.map((id) => this.games.find((g) => g.id === id)).filter(Boolean).map((g) => h('button.tile', { type: 'button', onclick: () => { Sound.tap(); this.setup(g); } },
          h('span.tile-art', { html: g.icon }),
          h('span.tile-name', null, g.name),
          h('span.tile-count', null, (g.computer ? '1 to ' + g.counts[g.counts.length - 1] : g.counts.join(' or ')) + ' players')))))),
      installed && this.offlineEl,
      Brand.line(true)));
    this.paintOffline();
  },

  /* ---------- Setup ---------- */
  setup(game) {
    this.color('#ffb81c');
    const saved = store.get('setup.' + game.id, {});
    let count = game.counts.includes(saved.count) ? saved.count : game.counts[0];
    // Who plays: friends only, or also the computer. The choice is kept for the next game too.
    const rival = { on: false, skill: 1, people: 1, ...store.get('rival', {}) };
    const seats = () => this.seats(game, count, opts, rival);
    const opts = {};
    for (const o of game.options || []) {
      opts[o.key] = o.choices.some((c) => c[0] === saved[o.key]) ? saved[o.key] : o.def;
    }
    const namesBox = h('div.names');
    const paintNames = () => {
      const people = seats().flatMap((bot, i) => (bot ? [] : [i])), bots = count - people.length;
      namesBox.replaceChildren(...people.map((seat, i) => h('label.name-field', { style: `--c:${COLORS[seat].hex}` },
        h('span.dot', null, String(i + 1)),
        h('input', {
          type: 'text', maxLength: 12, value: this.names[i], placeholder: `Player ${i + 1}`,
          autocomplete: 'off', autocapitalize: 'words', spellcheck: false, enterKeyHint: 'done',
          'aria-label': `Name of player ${i + 1}`,
          oninput: (e) => { this.names[i] = e.target.value; store.set('names', this.names); },
          onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
        }))));
      if (!this.inTeams(game, count, opts)) return;
      namesBox.append(h('p.note', null, !bots ? 'Teams: 1 and 3 against 2 and 4.'
        : ['', 'Your partner is a computer. You play against two computers.', 'You two are partners against two computers.', 'Teams: 1 and 3 against 2 and a computer.'][people.length]));
    };
    const segment = (label, choices, get, set) => {
      const row = h('div.segment', { role: 'group', 'aria-label': label });
      const paint = () => row.replaceChildren(...choices.map(([v, text]) => h('button', {
        type: 'button', 'aria-pressed': String(get() === v),
        onclick: () => { set(v); Sound.tap(); paint(); },
      }, text)));
      paint();
      return h('div.field', null, h('h3', null, label), row);
    };
    // An option can depend on the number of players, as teams need four.
    const choices = (game.options || []).map((o) => ({ o, el: segment(o.label, o.choices, () => opts[o.key], (v) => { opts[o.key] = v; repaint(); }) }));
    // Who to play against. Three games need people only: somebody has to act, draw or listen.
    const keep = () => { store.set('rival', rival); repaint(); };
    const against = game.computer && segment('Play against', [[false, 'Friends'], [true, 'Computer']], () => rival.on, (v) => { rival.on = v; keep(); });
    const level = game.computer && segment('Computer level', [[0, 'Easy'], [1, 'Medium'], [2, 'Hard']], () => rival.skill, (v) => { rival.skill = v; keep(); });
    const people = game.computer ? game.counts.filter((c) => c > 2).map((c) => [c, segment('How many of you?', Array.from({ length: c - 1 }, (_, i) => [i + 1, String(i + 1)]), () => Math.min(rival.people, c - 1), (v) => { rival.people = v; keep(); })]) : [];
    const repaint = () => {
      paintNames();
      choices.forEach(({ o, el }) => { el.hidden = !!o.only && o.only !== count; });
      if (level) level.hidden = !rival.on || game.computer === 'luck';
      people.forEach(([c, el]) => { el.hidden = !rival.on || c !== count; });
    };
    repaint();
    this.show(h('main.setup', null,
      h('header.bar', null,
        h('button.icon-btn', { type: 'button', 'aria-label': 'Back to all games', html: ICON.back, onclick: () => this.home() }),
        h('h2', null, game.name)),
      h('div.setup-art', { html: game.icon }),
      h('ol.rules', null, game.rules.map((r) => h('li', null, r))),
      against || h('p.note', null, 'This one needs friends, so the computer cannot play it.'),
      level,
      game.counts.length > 1 && segment('Players', game.counts.map((c) => [c, String(c)]), () => count, (v) => { count = v; repaint(); }),
      people.map(([, el]) => el),
      h('div.field', null, h('h3', null, 'Names'), namesBox),
      choices.map((c) => c.el),
      h('button.primary', {
        type: 'button',
        onclick: () => {
          store.set('setup.' + game.id, { count, ...opts });
          Sound.good();
          this.play(game, { count, opts, bots: seats(), skill: rival.skill, wins: Array(count).fill(0), round: 0 });
        },
      }, 'Start'),
      Brand.line()));
  },

  inTeams: (game, count, opts) => count === 4 && (game.teams === true || opts[game.teams] === true),
  /** Which places the computer takes, as a list of true and false. People come first, but two people in a team game are partners. */
  seats(game, count, opts, rival) {
    const people = game.computer && rival.on ? Math.min(rival.people, count - 1) : count;
    return Array.from({ length: count }, (_, i) => (people === 2 && this.inTeams(game, count, opts) ? i % 2 === 1 : i >= people));
  },

  /* ---------- Playing ---------- */
  play(game, match) {
    const bots = match.bots || [], many = bots.filter(Boolean).length > 1, crowd = match.count - bots.filter(Boolean).length > 1;
    let people = 0, machines = 0;
    const players = Array.from({ length: match.count }, (_, i) => ({ i, bot: !!bots[i], name: bots[i] ? (many ? `Computer ${++machines}` : 'Computer') : this.playerName(people++), ...COLORS[i] }));
    const chips = players.map((p) => h('div.chip', { style: `--c:${p.hex}` },
      h('span.chip-name', null, p.name), h('span.chip-score', null, '0')));
    const status = h('p.status', { role: 'status' });
    const stage = h('div.stage');
    const screen = h('main.game', null,
      h('header.bar', null,
        h('button.icon-btn', { type: 'button', 'aria-label': 'Leave game', html: ICON.back, onclick: () => this.confirmLeave(game) }),
        h('h2', null, game.name),
        h('button.icon-btn', { type: 'button', 'aria-label': 'How to play', html: ICON.help, onclick: () => this.showRules(game) })),
      h('div.chips.n' + players.length, null, chips), status, stage,
      h('div.brand', null, h('span', null, 'Presented by'), Brand.svg('horizontal', '#ffffff'))); // the 3D games carry the logo in the scene instead
    this.show(screen);
    window.scrollTo(0, 0);

    const timers = new Set();
    let alive = true;
    this.cleanup.push(() => { alive = false; timers.forEach(clearTimeout); this.closeSheet(); });

    const ctx = {
      players, stage, opts: match.opts, count: match.count, round: match.round, match,
      get alive() { return alive; },
      onCleanup: (fn) => this.cleanup.push(fn),
      later: (fn, ms) => {
        const t = setTimeout(() => { timers.delete(t); if (alive) fn(); }, ms);
        timers.add(t);
      },
      /** The whole screen takes the colour of whoever's turn it is. */
      turn: (i) => {
        this.color(i == null ? '#22265c' : players[i].hex);
        chips.forEach((c, k) => c.classList.toggle('active', k === i));
        stage.classList.toggle('locked', i != null && players[i].bot); // nobody can touch the computer's turn
      },
      /** True when some friends share the phone, so secrets have to be hidden from each other. */
      crowd,
      /** What to say when it is this player's turn. */
      ask: (i, text) => ctx.status(players[i].bot ? `${players[i].name} is playing` : text),
      /** If the computer has this place, let it play after a moment: fn(skill). */
      bot: (i, fn, ms = 700 + rand(400)) => {
        if (!players[i].bot) return false;
        ctx.later(() => fn(match.skill), ms);
        return true;
      },
      /** Move something smoothly: step(0 to 1), then done. */
      glide: (ms, step, done) => {
        const from = Date.now();
        const go = () => {
          const f = Math.min(1, (Date.now() - from) / ms);
          step(f * f * (3 - 2 * f));
          if (f < 1) ctx.later(go, 16); else done();
        };
        go();
      },
      status: (text) => { status.textContent = text; },
      scores: (list) => list.forEach((v, i) => { chips[i].lastChild.textContent = String(v); }),
      /** Cover the screen until the named player has the phone. */
      pass: (i, note, then) => {
        const p = players[i];
        ctx.turn(i);
        if (!crowd) return then(); // alone with the computer there is nobody to hide from
        const cover = h('div.cover', { style: `--c:${p.hex}`, role: 'dialog', 'aria-modal': 'true' },
          h('p.cover-small', null, 'Pass the phone to'),
          h('p.cover-name', null, p.name),
          h('p.cover-note', null, note),
          h('button.primary', { type: 'button', onclick: () => { cover.remove(); Sound.tap(); then(); } }, `I'm ${p.name}`));
        stage.replaceChildren();
        screen.append(cover);
      },
      /** End of a round. winners: list of player indexes, empty for a draw. */
      finish: ({ winners = [], title, note, delay = 900, count = true, next = 'Play again', onNext }) => {
        if (count) winners.forEach((w) => { match.wins[w]++; });
        const names = winners.map((w) => players[w].name);
        const heading = title || (names.length ? `${names.join(' and ')} ${names.length > 1 ? 'win' : 'wins'}!` : "It's a draw");
        ctx.later(() => {
          if (winners.length) Sound.win(); else Sound.tone(330, 0.3);
          ctx.turn(winners.length ? winners[0] : null);
          this.sheet({
            heading,
            body: [note && h('p', null, note),
              h('div.tally', null, players.map((p) => h('div', { style: `--c:${p.hex}` }, h('b', null, String(match.wins[p.i])), h('span', null, p.name)))),
              h('p.note', null, 'Rounds won')],
            foot: Brand.line(),
            actions: [
              [next, () => { match.round++; (onNext || (() => this.play(game, match)))(); }, true],
              ['All games', () => this.home()],
            ],
          });
        }, delay);
      },
    };
    ctx.scores(match.wins);
    game.start(ctx);
  },

  /* ---------- Sheets ---------- */
  closeSheet() { this.sheetEl?.remove(); this.sheetEl = null; },
  sheet({ heading, body = [], actions, dismiss, foot }) {
    this.closeSheet();
    const el = h('div.sheet-back', { onclick: (e) => { if (dismiss && e.target === el) this.closeSheet(); } },
      h('section.sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': heading },
        h('h2', null, heading), body,
        h('div.sheet-actions', null, actions.map(([label, fn, main]) => h(main ? 'button.primary' : 'button.secondary', {
          type: 'button', onclick: () => { this.closeSheet(); Sound.tap(); fn(); },
        }, label))), foot));
    this.sheetEl = el;
    document.body.append(el);
  },
  confirmLeave() {
    this.sheet({
      heading: 'Leave this game?', dismiss: true,
      body: [h('p', null, 'The game and its score will be lost.')],
      actions: [['Keep playing', () => {}, true], ['Leave', () => this.home()]],
    });
  },
  showRules(game) {
    this.sheet({
      heading: 'How to play', dismiss: true,
      body: [h('ol.rules', null, game.rules.map((r) => h('li', null, r)))],
      actions: [['Got it', () => {}, true]],
    });
  },

  /* ---------- Offline ---------- */
  async setupOffline() {
    if (!('serviceWorker' in navigator)) { this.offlineState = 'unsupported'; this.paintOffline(); return; }
    // A new version arrived while the home page is showing: open it at once, so nobody sees the old one.
    if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if (this.offlineEl?.isConnected) location.reload(); }, { once: true });
    try {
      await navigator.serviceWorker.register('sw.js');
      await navigator.serviceWorker.ready;
      this.offlineState = 'ready';
      navigator.storage?.persist?.().catch(() => {});
    } catch {
      this.offlineState = navigator.serviceWorker.controller ? 'ready' : 'failed';
    }
    this.paintOffline();
  },
  installed: () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches,
  paintOffline() {
    if (!this.offlineEl) return;
    const text = {
      checking: 'Saving the games on this phone…',
      ready: this.installed() ? 'Saved on this phone. You can play without internet.' : 'Play without internet: tap Share, then Add to Home Screen. Open it once from the new icon while you are still online.',
      failed: 'Not saved yet. Connect to the internet and open the app again.',
      unsupported: 'This browser cannot save the games. Open this page in Safari.',
    }[this.offlineState];
    this.offlineEl.dataset.state = this.offlineState;
    this.offlineEl.textContent = text;
  },
};
