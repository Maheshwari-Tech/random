(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const COLORS = ['#ff8a65', '#ffd479', '#6fe7c4', '#9b8cff', '#ff7eb6', '#7cc6ff'];
  const MAX_CHOICES = 40;
  const STORE = 'tossup.v1';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const IDEAS = [
    { icon: '🧭', name: 'Career path', blurb: 'Several futures look good. Try one on.', items: ['Product role', 'Data science', 'Higher studies', 'Start a business', 'Go deeper'] },
    { icon: '💼', name: 'Job offers', blurb: 'The pros and cons came out even.', items: ['The startup', 'The big company', 'The remote role', 'The role abroad'] },
    { icon: '🚪', name: 'Opportunities', blurb: 'Pick one door and give it a real go.', items: ['Side project', 'Certification', 'Switch teams', 'Freelance gig', 'Mentoring'] },
    { icon: '🌱', name: 'What to learn', blurb: 'Stop comparing courses. Begin one.', items: ['AI', 'Public speaking', 'A new language', 'Design', 'Writing'] },
    { icon: '🍜', name: 'What to eat', blurb: 'End the “I don\'t mind, you pick” loop.', items: ['Biryani', 'Pizza', 'Sushi', 'Tacos', 'Dosa', 'Ramen'] },
    { icon: '📚', name: 'Study plan', blurb: 'Stop planning which subject. Start one.', items: ['Maths', 'Physics', 'History', 'Coding practice', 'Revision'] },
    { icon: '🎬', name: 'Movie night', blurb: 'Pick a genre before the food gets cold.', items: ['Comedy', 'Thriller', 'Sci-fi', 'Animation', 'Documentary'] },
    { icon: '🌤️', name: 'Weekend', blurb: 'Give a free day a direction.', items: ['Long walk', 'Visit a museum', 'Cook something new', 'Call a friend', 'Read in a café', 'Do nothing, proudly'] },
    { icon: '🏋️', name: 'Workout', blurb: 'The best one is the one you start.', items: ['Run', 'Strength', 'Yoga', 'Cycling', 'Swim'] },
    { icon: '✅', name: 'Next task', blurb: 'Everything urgent? Draw one and begin.', items: ['Reply to emails', 'Deep work block', 'Tidy the desk', 'Fix that one bug', 'Plan tomorrow'] },
    { icon: '🧑‍🤝‍🧑', name: 'Who goes first', blurb: 'Fair turns with zero arguments.', items: ['Player 1', 'Player 2', 'Player 3', 'Player 4'] },
    { icon: '🪙', name: 'Yes or no', blurb: 'Watch how you feel when it lands.', items: ['Yes', 'No'] },
  ];

  const NOTES = [
    'Now give it one small step this week.',
    'Felt a little let down? Trust that, and pick the other one.',
    'It was always a good option. You put it on the list.',
    'Stop comparing. Start finding out.',
    'The draw is done. Making it work is the part you control.',
  ];

  /* ---------- Fair randomness ---------- */
  // Integer in [0, n) without modulo bias.
  function randBelow(n) {
    const limit = Math.floor(0x100000000 / n) * n;
    const buf = new Uint32Array(1);
    do crypto.getRandomValues(buf); while (buf[0] >= limit);
    return buf[0] % n;
  }

  /* ---------- State ---------- */
  const state = { mode: 'wheel', choices: [...IDEAS[0].items], history: [], eliminate: false, sound: true };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (saved) {
      if (Array.isArray(saved.choices)) state.choices = saved.choices.filter((c) => typeof c === 'string').slice(0, MAX_CHOICES);
      if (Array.isArray(saved.history)) state.history = saved.history.filter((c) => typeof c === 'string').slice(0, 12);
      state.eliminate = !!saved.eliminate;
      state.sound = saved.sound !== false;
    }
  } catch { /* storage unavailable or corrupt: keep defaults */ }

  function save() {
    const { choices, history, eliminate, sound } = state;
    try { localStorage.setItem(STORE, JSON.stringify({ choices, history, eliminate, sound })); } catch { /* private mode */ }
  }

  let busy = false;
  let pendingRemoval = -1;

  /* ---------- Sound ---------- */
  let audio;
  function tone(freq, dur = 0.05, delay = 0, vol = 0.06) {
    if (!state.sound) return;
    try {
      audio ||= new AudioContext();
      if (audio.state === 'suspended') audio.resume();
      const t = audio.currentTime + delay;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + dur);
    } catch { /* no audio support */ }
  }
  const fanfare = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, i * 0.09, 0.08));

  /* ---------- Wheel ---------- */
  const wheel = $('#wheel');
  const ctx = wheel.getContext('2d');
  let angle = 0;

  function colorFor(i, n) {
    // Avoid the last slice sharing a colour with the first.
    if (i === n - 1 && n > 1 && i % COLORS.length === 0) return COLORS[2];
    return COLORS[i % COLORS.length];
  }

  function drawWheel() {
    const size = wheel.clientWidth;
    if (!size) return;
    const dpr = devicePixelRatio || 1;
    if (wheel.width !== Math.round(size * dpr)) wheel.width = wheel.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const c = size / 2;
    const r = c - 6;
    const n = state.choices.length;

    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(angle - Math.PI / 2);
    if (!n) {
      ctx.fillStyle = '#251f3a';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    }
    const seg = (Math.PI * 2) / Math.max(n, 1);
    state.choices.forEach((label, i) => {
      ctx.fillStyle = colorFor(i, n);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, i * seg, (i + 1) * seg); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(11,9,20,.35)'; ctx.lineWidth = 1.5; ctx.stroke();

      ctx.save();
      ctx.rotate((i + 0.5) * seg);
      const font = Math.max(10, Math.min(17, size / 26, seg * r * 0.42));
      ctx.font = `700 ${font}px Manrope, sans-serif`;
      ctx.fillStyle = '#17101f';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const room = r - 72;
      let text = label;
      while (text.length > 1 && ctx.measureText(text).width > room) text = text.slice(0, -2) + '…';
      ctx.fillText(text, r - 18, 0);
      ctx.restore();
    });
    ctx.restore();

    ctx.strokeStyle = '#f6f1e9'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(c, c, r + 1, 0, Math.PI * 2); ctx.stroke();
  }

  // Run fn(progress 0..1) every frame. A timer fallback finishes the run if
  // frames are paused (hidden tab), so a spin never gets stuck.
  function animate(duration, fn) {
    return new Promise((resolve) => {
      const start = performance.now();
      let done = false;
      const finish = () => { if (done) return; done = true; clearTimeout(fallback); fn(1); resolve(); };
      const fallback = setTimeout(finish, duration + 400);
      const frame = (now) => {
        if (done) return;
        const p = Math.min(1, (now - start) / duration);
        if (p >= 1) return finish();
        fn(p);
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function spinWheel() {
    const n = state.choices.length;
    const winner = randBelow(n);
    const seg = (Math.PI * 2) / n;
    const jitter = (randBelow(1000) / 1000 - 0.5) * seg * 0.8;
    const turn = Math.PI * 2;
    const target = turn - (winner + 0.5) * seg + jitter;
    const from = angle;
    const delta = (((target - from) % turn) + turn) % turn + turn * (calm ? 1 : 6);
    let last = Math.floor(from / seg);
    const pointer = $('#pointer');

    await animate(calm ? 600 : 4800, (p) => {
      angle = from + delta * (1 - Math.pow(1 - p, 4));
      const now = Math.floor(angle / seg);
      if (now !== last) {
        last = now;
        tone(880, 0.03);
        pointer.classList.remove('tick');
        void pointer.offsetWidth;
        pointer.classList.add('tick');
      }
      drawWheel();
    });
    angle %= turn;
    return winner;
  }

  /* ---------- Cards ---------- */
  const cardsEl = $('#cards');
  function renderCards() {
    cardsEl.className = 'cards';
    cardsEl.replaceChildren(...state.choices.map((label, i) => {
      const el = document.createElement('div');
      el.className = 'card';
      el.textContent = label;
      el.title = label;
      el.style.background = colorFor(i, state.choices.length);
      el.style.setProperty('--dx', `${randBelow(61) - 30}px`);
      el.style.setProperty('--dy', `${randBelow(41) - 20}px`);
      el.style.setProperty('--rot', `${randBelow(25) - 12}deg`);
      return el;
    }));
    if (!state.choices.length) {
      const p = document.createElement('p');
      p.className = 'empty';
      p.textContent = 'Add some choices to deal the cards.';
      cardsEl.append(p);
    }
  }

  async function dealCards() {
    renderCards();
    const cards = [...cardsEl.querySelectorAll('.card')];
    const winner = randBelow(cards.length);

    if (!calm) {
      cardsEl.classList.add('shuffling');
      for (let i = 0; i < 8; i++) { tone(300 + randBelow(200), 0.04); await wait(110); }
      cardsEl.classList.remove('shuffling');

      cardsEl.classList.add('dealing');
      let current = -1;
      const hops = 18;
      for (let i = 0; i < hops; i++) {
        let next = i === hops - 1 ? winner : randBelow(cards.length);
        if (next === current && i < hops - 1) next = (next + 1) % cards.length;
        cards[current]?.classList.remove('lit');
        current = next;
        cards[current].classList.add('lit');
        tone(880, 0.03);
        await wait(70 + Math.pow(i / hops, 3) * 330);
      }
    }
    cardsEl.classList.add('dealing');
    cards.forEach((c) => c.classList.remove('lit'));
    cards[winner].classList.add('win');
    cards[winner].scrollIntoView({ block: 'nearest' });
    await wait(calm ? 100 : 550);
    return winner;
  }

  /* ---------- Numbers ---------- */
  const numbersEl = $('#numbers');
  function readRange() {
    const [min, max] = ['#min', '#max'].map((s) => ($(s).value.trim() === '' ? NaN : Number($(s).value)));
    const fail = (msg) => ({ error: msg });
    if (![min, max].every(Number.isInteger)) return fail('Use whole numbers in both boxes.');
    if (Math.abs(min) > 1e9 || Math.abs(max) > 1e9) return fail('Stay within ±1,000,000,000.');
    if (min > max) return fail('“From” must not be bigger than “To”.');
    return { min, max };
  }

  async function rollNumber() {
    const { min, max, error } = readRange();
    $('#numError').textContent = error || '';
    if (error) return null;
    const draw = () => min + randBelow(max - min + 1);
    const result = draw();

    const el = document.createElement('span');
    el.className = 'num';
    numbersEl.replaceChildren(el);

    let lastStep = -1;
    await animate(calm ? 200 : 1600, (p) => {
      const step = Math.floor((1 - Math.pow(1 - p, 3)) * 26);
      if (step === lastStep && p < 1) return;
      lastStep = step;
      el.textContent = p < 1 ? draw() : result;
      if (p < 1) tone(700, 0.025);
    });
    return result;
  }

  /* ---------- Picking ---------- */
  const LABELS = { wheel: 'Spin the wheel', cards: 'Shuffle & deal', number: 'Generate' };

  function ready() { return state.mode === 'number' || state.choices.length >= 2; }

  function refreshButtons() {
    const go = $('#go');
    go.disabled = busy || !ready();
    $('#hub').disabled = busy || !ready();
    go.textContent = busy ? 'Chance is thinking…' : ready() ? LABELS[state.mode] : 'Add at least 2 choices';
    document.querySelectorAll('.controls input, .controls button, .tabs button, .use')
      .forEach((el) => { el.disabled = busy; });
  }

  async function pick() {
    if (busy || !ready() || $('#result').open) return;
    busy = true;
    pendingRemoval = -1;
    refreshButtons();
    try {
      if (state.mode === 'number') {
        const result = await rollNumber();
        if (result !== null) {
          remember(String(result));
          fanfare();
          burst();
        }
        return;
      }
      const index = state.mode === 'wheel' ? await spinWheel() : await dealCards();
      const label = state.choices[index];
      remember(label);
      if (state.eliminate) pendingRemoval = index;
      showResult(label);
    } finally {
      busy = false;
      refreshButtons();
    }
  }

  function showResult(label) {
    $('#resultValue').textContent = label;
    $('#resultNote').textContent = NOTES[randBelow(NOTES.length)];
    $('#result').showModal();
    $('#accept').focus();
    fanfare();
    burst();
  }

  $('#result').addEventListener('close', () => {
    if (pendingRemoval < 0) return;
    state.choices.splice(pendingRemoval, 1);
    pendingRemoval = -1;
    renderChoices();
    save();
  });
  $('#accept').addEventListener('click', () => $('#result').close());
  $('#again').addEventListener('click', () => {
    $('#result').close();
    setTimeout(pick, 60);
  });

  /* ---------- History ---------- */
  function renderHistory() {
    $('#history').hidden = !state.history.length;
    $('#historyList').replaceChildren(...state.history.map((h) => {
      const li = document.createElement('li');
      li.textContent = h;
      return li;
    }));
  }
  function remember(value) {
    state.history = [value, ...state.history].slice(0, 12);
    renderHistory();
    save();
  }
  $('#clearHistory').addEventListener('click', () => { state.history = []; renderHistory(); save(); });

  /* ---------- Choices ---------- */
  function renderChoices() {
    const items = state.choices.map((label, i) => {
      const li = document.createElement('li');
      const dot = document.createElement('i');
      dot.style.background = colorFor(i, state.choices.length);
      const text = document.createElement('span');
      text.textContent = label;
      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = '✕';
      del.setAttribute('aria-label', `Remove ${label}`);
      del.addEventListener('click', () => { state.choices.splice(i, 1); renderChoices(); save(); });
      li.append(dot, text, del);
      return li;
    });
    if (!items.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'Nothing yet. Add two or more choices.';
      items.push(li);
    }
    $('#chips').replaceChildren(...items);
    $('#count').textContent = `${state.choices.length} of ${MAX_CHOICES} choices`;
    drawWheel();
    renderCards();
    refreshButtons();
  }

  function addChoices(list) {
    const clean = list.map((s) => s.trim().slice(0, 60)).filter(Boolean);
    state.choices.push(...clean.slice(0, MAX_CHOICES - state.choices.length));
    renderChoices();
    save();
  }

  $('#addForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#addInput');
    addChoices(input.value.split(','));
    input.value = '';
    $('#chips').scrollTop = $('#chips').scrollHeight;
  });
  // Pasting a multi-line list adds every line as its own choice.
  $('#addInput').addEventListener('paste', (e) => {
    const text = e.clipboardData.getData('text');
    if (!text.includes('\n')) return;
    e.preventDefault();
    addChoices(text.split(/[\n,]/));
  });
  $('#clear').addEventListener('click', () => { state.choices = []; renderChoices(); save(); $('#addInput').focus(); });

  function loadIdea(idea) {
    state.choices = [...idea.items];
    renderChoices();
    save();
  }

  IDEAS.slice(0, 4).forEach((idea) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `${idea.icon} ${idea.name}`;
    b.addEventListener('click', () => loadIdea(idea));
    $('#presets').append(b);
  });

  IDEAS.forEach((idea) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'use';
    for (const [tag, text] of [['i', idea.icon], ['b', idea.name], ['span', idea.blurb]]) {
      const el = document.createElement(tag);
      el.textContent = text;
      b.append(el);
    }
    b.addEventListener('click', () => {
      if (state.mode === 'number') setMode('wheel');
      loadIdea(idea);
      $('#play').scrollIntoView();
    });
    $('#useGrid').append(b);
  });

  /* ---------- Modes & settings ---------- */
  function setMode(mode) {
    state.mode = mode;
    document.querySelectorAll('[role="tab"]').forEach((t) => t.setAttribute('aria-selected', t.dataset.mode === mode));
    for (const m of ['wheel', 'cards', 'number']) $(`#view-${m}`).hidden = m !== mode;
    $('#choiceControls').hidden = mode === 'number';
    $('#numberControls').hidden = mode !== 'number';
    drawWheel();
    refreshButtons();
  }
  document.querySelectorAll('[role="tab"]').forEach((t) => t.addEventListener('click', () => setMode(t.dataset.mode)));

  $('#ranges').addEventListener('click', (e) => {
    const r = e.target.dataset.r;
    if (!r) return;
    [$('#min').value, $('#max').value] = r.split(',');
    $('#numError').textContent = '';
  });
  for (const id of ['#min', '#max']) {
    $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(); });
  }

  $('#eliminate').checked = state.eliminate;
  $('#sound').checked = state.sound;
  $('#eliminate').addEventListener('change', (e) => { state.eliminate = e.target.checked; save(); });
  $('#sound').addEventListener('change', (e) => { state.sound = e.target.checked; save(); });

  $('#go').addEventListener('click', pick);
  $('#hub').addEventListener('click', pick);

  // Space picks, but only while the tool is on screen and nothing else wants the key.
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.repeat || e.target.closest('input, button, a, dialog')) return;
    const box = $('.stage').getBoundingClientRect();
    if (box.top > innerHeight * 0.6 || box.bottom < innerHeight * 0.4) return;
    e.preventDefault();
    pick();
  });

  /* ---------- Hero rotator ---------- */
  const PHRASES = ['which offer to take', 'which career to try', 'what to learn next', 'which city to move to', 'which idea to build', 'what to eat'];
  let phrase = 0;
  if (!calm) {
    setInterval(() => {
      const el = $('#rotator');
      el.classList.add('out');
      setTimeout(() => {
        phrase = (phrase + 1) % PHRASES.length;
        el.textContent = PHRASES[phrase];
        el.classList.remove('out');
      }, 250);
    }, 2400);
  }

  /* ---------- Backdrop & confetti ---------- */
  const stars = $('#stars');
  const sctx = stars.getContext('2d');
  const party = $('#confetti');
  const pctx = party.getContext('2d');
  let dots = [];

  function sizeCanvases() {
    const dpr = devicePixelRatio || 1;
    for (const [c, x] of [[stars, sctx], [party, pctx]]) {
      c.width = innerWidth * dpr;
      c.height = innerHeight * dpr;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    dots = Array.from({ length: Math.min(90, Math.round(innerWidth / 14)) }, () => ({
      x: Math.random() * innerWidth,
      y: Math.random() * innerHeight,
      r: Math.random() * 1.7 + 0.4,
      v: Math.random() * 0.18 + 0.04,
      c: COLORS[Math.floor(Math.random() * COLORS.length)],
      t: Math.random() * 6,
    }));
    paintStars();
  }

  function paintStars() {
    sctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const d of dots) {
      d.y -= d.v;
      d.t += 0.012;
      if (d.y < -4) { d.y = innerHeight + 4; d.x = Math.random() * innerWidth; }
      sctx.globalAlpha = 0.25 + Math.abs(Math.sin(d.t)) * 0.45;
      sctx.fillStyle = d.c;
      sctx.beginPath(); sctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); sctx.fill();
    }
  }
  function loop() { paintStars(); requestAnimationFrame(loop); }

  function burst() {
    if (calm) return;
    // Re-open as a popover so the confetti sits above the modal dialog.
    if (party.showPopover) {
      if (party.matches(':popover-open')) party.hidePopover();
      party.showPopover();
    }
    const bits = Array.from({ length: 140 }, () => ({
      x: innerWidth / 2, y: innerHeight * 0.45,
      vx: (Math.random() - 0.5) * 17, vy: Math.random() * -15 - 3,
      a: Math.random() * 6, s: Math.random() * 7 + 4,
      c: COLORS[Math.floor(Math.random() * COLORS.length)],
    }));
    let last = 0;
    animate(2200, (p) => {
      pctx.clearRect(0, 0, innerWidth, innerHeight);
      if (p >= 1) return;
      const step = Math.min(3, (p - last) * 132);
      last = p;
      pctx.globalAlpha = 1 - p * p;
      for (const b of bits) {
        b.vy += 0.38 * step; b.vx *= Math.pow(0.99, step);
        b.x += b.vx * step; b.y += b.vy * step; b.a += 0.18 * step;
        pctx.save();
        pctx.translate(b.x, b.y);
        pctx.rotate(b.a);
        pctx.fillStyle = b.c;
        pctx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2);
        pctx.restore();
      }
    });
  }

  addEventListener('resize', () => { sizeCanvases(); drawWheel(); });
  new ResizeObserver(drawWheel).observe(wheel);
  document.fonts?.ready.then(drawWheel);

  sizeCanvases();
  if (!calm) loop();
  renderChoices();
  renderHistory();
  setMode('wheel');
})();
