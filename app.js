(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const COLORS = ['#ff8a65', '#ffd479', '#6fe7c4', '#9b8cff', '#ff7eb6', '#7cc6ff'];
  const MAX_CHOICES = 40;
  const MAX_LISTS = 20;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const IDEAS = [
    { icon: '🍜', name: 'Lunch', items: ['Dal chawal', 'Biryani', 'Dosa', 'Rajma', 'Pasta', 'Sandwich'] },
    { icon: '🍽️', name: 'Dinner', items: ['Khichdi', 'Roti sabzi', 'Noodles', 'Soup', 'Paneer'] },
    { icon: '👕', name: 'Outfits', items: [] },
    { icon: '🧭', name: 'Career path', items: ['Product role', 'Data science', 'Higher studies', 'Own business', 'Go deeper'] },
    { icon: '💼', name: 'Job offers', items: ['The startup', 'The big company', 'The remote role', 'The role abroad'] },
    { icon: '🌱', name: 'What to learn', items: ['AI', 'Public speaking', 'A new language', 'Design', 'Writing'] },
    { icon: '🌤️', name: 'Weekend', items: ['Long walk', 'Museum', 'Cook something new', 'Call a friend', 'Do nothing'] },
    { icon: '🪙', name: 'Yes or no', items: ['Yes', 'No'] },
  ];

  const NOTES = [
    'Done. Take the first step today.',
    'Secretly hoping for another? Pick that one.',
    'No second-guessing. Go.',
  ];

  /* ---------- Fair randomness ---------- */
  // Integer in [0, n) without modulo bias.
  function randBelow(n) {
    const limit = Math.floor(0x100000000 / n) * n;
    const buf = new Uint32Array(1);
    do crypto.getRandomValues(buf); while (buf[0] >= limit);
    return buf[0] % n;
  }

  /* ---------- Saved lists ---------- */
  // Lists live in IndexedDB, which has room for photos (localStorage does not).
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const makeItem = (label, photo = '') => ({ id: uid(), label, photo, used: false });
  const makeList = (name, labels = [], example = false) =>
    ({ id: uid(), name, example, norepeat: false, history: [], items: labels.map((l) => makeItem(l)) });

  const first = makeList(IDEAS[0].name, IDEAS[0].items, true);
  const state = { mode: 'wheel', lists: [first], current: first.id, numbers: [], sound: true };
  const list = () => state.lists.find((l) => l.id === state.current) || state.lists[0];

  const database = new Promise((resolve, reject) => {
    const open = indexedDB.open('tossup', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('state');
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  database.catch(() => {});

  async function store(mode, run) {
    const db = await database;
    return new Promise((resolve, reject) => {
      const tx = db.transaction('state', mode);
      const request = run(tx.objectStore('state'));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }

  function showSaved(ok) {
    const el = $('#saved');
    // Say it once there is something of the visitor's own to keep.
    const own = state.lists.some((l) => !l.example);
    el.textContent = !ok ? '⚠ Not saved. This browser is blocking storage.' : own ? '✓ Saved for next time' : '';
    el.classList.toggle('failed', !ok);
  }

  function save() {
    const { lists, current, numbers, sound } = state;
    store('readwrite', (s) => s.put({ lists, current, numbers, sound }, 'main'))
      .then(() => showSaved(true), () => showSaved(false));
  }

  async function load() {
    try {
      const saved = await store('readonly', (s) => s.get('main'));
      if (saved && Array.isArray(saved.lists) && saved.lists.length) Object.assign(state, saved);
      showSaved(true);
    } catch {
      showSaved(false);
    }
  }

  let busy = false;
  let pendingUsed = null;

  // Options that can still be drawn. With "no repeats" on, picked ones sit out until all have had a turn.
  function pool() {
    const { items, norepeat } = list();
    if (!norepeat) return items;
    const left = items.filter((i) => !i.used);
    return left.length ? left : items;
  }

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
    const items = pool();
    const n = items.length;

    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(angle - Math.PI / 2);
    if (!n) {
      ctx.fillStyle = '#251f3a';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    }
    const seg = (Math.PI * 2) / Math.max(n, 1);
    items.forEach(({ label }, i) => {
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
      const room = r - (size < 340 ? 54 : 72);
      let text = label;
      while (text.length > 1 && ctx.measureText(text).width > room) text = text.slice(0, -2) + '…';
      ctx.fillText(text, r - (size < 340 ? 12 : 18), 0);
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
    const n = pool().length;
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
    const items = pool();
    cardsEl.className = 'cards';
    cardsEl.replaceChildren(...items.map((item, i) => {
      const el = document.createElement('div');
      el.className = 'card';
      el.title = item.label;
      el.style.background = colorFor(i, items.length);
      if (item.photo) {
        el.classList.add('photo');
        const img = document.createElement('img');
        img.src = item.photo;
        img.alt = '';
        el.append(img);
      }
      const name = document.createElement('span');
      name.textContent = item.label;
      el.append(name);
      el.style.setProperty('--dx', `${randBelow(61) - 30}px`);
      el.style.setProperty('--dy', `${randBelow(41) - 20}px`);
      el.style.setProperty('--rot', `${randBelow(25) - 12}deg`);
      return el;
    }));
    if (!items.length) {
      const p = document.createElement('p');
      p.className = 'empty';
      p.textContent = 'Add options or photos to this list.';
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

  function ready() { return state.mode === 'number' || list().items.length >= 2; }

  function refreshButtons() {
    const go = $('#go');
    go.disabled = busy || !ready();
    $('#hub').disabled = busy || !ready();
    go.textContent = busy ? 'Chance is thinking…' : ready() ? LABELS[state.mode] : 'Add at least 2 options';
    document.querySelectorAll('.listbar button, .controls input, .controls button, .tabs button, .use')
      .forEach((el) => { el.disabled = busy; });
  }

  async function pick() {
    if (busy || !ready() || $('#result').open) return;
    busy = true;
    pendingUsed = null;
    refreshButtons();
    try {
      if (state.mode === 'number') {
        const result = await rollNumber();
        if (result !== null) {
          state.numbers = [String(result), ...state.numbers].slice(0, 12);
          renderHistory();
          save();
          fanfare();
          burst();
        }
        return;
      }
      const current = list();
      // A new round starts once every option has been picked.
      if (current.norepeat && current.items.every((i) => i.used)) current.items.forEach((i) => { i.used = false; });
      const items = pool();
      const item = items[state.mode === 'wheel' ? await spinWheel() : await dealCards()];
      current.history = [item.label, ...current.history].slice(0, 12);
      if (current.norepeat) pendingUsed = item;
      renderHistory();
      save();
      showResult(item);
    } finally {
      busy = false;
      refreshButtons();
    }
  }

  function showResult(item) {
    $('#resultFrom').textContent = `Today's pick · ${list().name || 'My list'}`;
    const photo = $('#resultPhoto');
    photo.hidden = !item.photo;
    if (item.photo) photo.src = item.photo;
    $('#resultValue').textContent = item.label;
    $('#resultNote').textContent = NOTES[randBelow(NOTES.length)];
    $('#result').showModal();
    $('#accept').focus();
    fanfare();
    burst();
  }

  // The picked option leaves the wheel only after the result is closed, so the wheel doesn't jump behind it.
  $('#result').addEventListener('close', () => {
    if (!pendingUsed) return;
    pendingUsed.used = true;
    pendingUsed = null;
    renderList();
    save();
  });
  $('#accept').addEventListener('click', () => $('#result').close());
  $('#again').addEventListener('click', () => {
    $('#result').close();
    setTimeout(pick, 60);
  });

  /* ---------- History ---------- */
  function renderHistory() {
    const history = state.mode === 'number' ? state.numbers : list().history;
    $('#history').hidden = !history.length;
    $('#historyList').replaceChildren(...history.map((h) => {
      const li = document.createElement('li');
      li.textContent = h;
      return li;
    }));
  }
  $('#clearHistory').addEventListener('click', () => {
    if (state.mode === 'number') state.numbers = [];
    else list().history = [];
    renderHistory();
    save();
  });

  /* ---------- Lists ---------- */
  // Any change makes an example list the visitor's own.
  function changed() {
    list().example = false;
    renderList();
    save();
  }

  function renderTabs() {
    const tabs = state.lists.map((l) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = l.name || 'My list';
      b.setAttribute('aria-pressed', l.id === list().id);
      if (l.example) {
        const tag = document.createElement('small');
        tag.textContent = 'example';
        b.append(tag);
      }
      b.addEventListener('click', () => openList(l.id));
      return b;
    });
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'new';
    add.textContent = '+ New list';
    add.disabled = state.lists.length >= MAX_LISTS;
    add.addEventListener('click', () => { addList(makeList('')); $('#listName').focus(); });
    $('#lists').replaceChildren(...tabs, add);
  }

  function renderChips() {
    const { items, norepeat } = list();
    const rows = items.map((item, i) => {
      const li = document.createElement('li');
      li.classList.toggle('used', norepeat && item.used);

      const thumb = document.createElement('button');
      thumb.type = 'button';
      thumb.className = 'thumb';
      thumb.style.background = colorFor(i, items.length);
      thumb.setAttribute('aria-label', `${item.photo ? 'Change' : 'Add'} photo for ${item.label}`);
      if (item.photo) {
        const img = document.createElement('img');
        img.src = item.photo;
        img.alt = '';
        thumb.append(img);
      } else thumb.textContent = '📷';
      thumb.addEventListener('click', () => choosePhotos(item));

      const name = document.createElement('input');
      name.value = item.label;
      name.maxLength = 60;
      name.setAttribute('aria-label', 'Option name');
      name.addEventListener('change', () => {
        item.label = name.value.trim() || item.label;
        changed();
      });

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'del';
      del.textContent = '✕';
      del.setAttribute('aria-label', `Remove ${item.label}`);
      del.addEventListener('click', () => { items.splice(items.indexOf(item), 1); changed(); });

      li.append(thumb, name, del);
      return li;
    });
    if (!rows.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'Type your options, or add photos.';
      rows.push(li);
    }
    $('#chips').replaceChildren(...rows);
  }

  function renderList() {
    const current = list();
    const left = current.items.filter((i) => !i.used).length;
    renderTabs();
    renderChips();
    $('#listName').value = current.name;
    $('#norepeat').checked = current.norepeat;
    $('#count').textContent = current.norepeat && left && left < current.items.length
      ? `${left} of ${current.items.length} left`
      : `${current.items.length} options`;
    resetDelete();
    drawWheel();
    renderCards();
    refreshButtons();
  }

  function openList(id) {
    state.current = id;
    $('#listError').textContent = '';
    // Photo lists are best seen as cards.
    if (list().items.some((i) => i.photo)) setMode('cards');
    renderList();
    renderHistory();
    save();
  }

  function addList(created) {
    state.lists.push(created);
    openList(created.id);
  }

  $('#listName').addEventListener('change', (e) => { list().name = e.target.value.trim(); changed(); });
  $('#norepeat').addEventListener('change', (e) => {
    list().norepeat = e.target.checked;
    list().items.forEach((i) => { i.used = false; });
    changed();
  });

  // Deleting takes a second click.
  let confirmDelete = false;
  function resetDelete() {
    confirmDelete = false;
    $('#deleteList').textContent = 'Delete list';
  }
  $('#deleteList').addEventListener('click', () => {
    if (!confirmDelete) {
      confirmDelete = true;
      $('#deleteList').textContent = 'Tap again to delete';
      return;
    }
    state.lists = state.lists.filter((l) => l.id !== state.current);
    if (!state.lists.length) state.lists.push(makeList(''));
    openList(state.lists[0].id);
  });

  const room = () => MAX_CHOICES - list().items.length;
  const full = () => { $('#listError').textContent = `A list holds up to ${MAX_CHOICES} options.`; };

  function addOptions(labels) {
    const clean = labels.map((s) => s.trim().slice(0, 60)).filter(Boolean);
    if (!clean.length) return;
    $('#listError').textContent = '';
    if (clean.length > room()) full();
    list().items.push(...clean.slice(0, room()).map((l) => makeItem(l)));
    changed();
    $('#chips').scrollTop = $('#chips').scrollHeight;
  }

  $('#addForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#addInput');
    addOptions(input.value.split(','));
    input.value = '';
  });
  // Pasting a multi-line list adds every line as its own option.
  $('#addInput').addEventListener('paste', (e) => {
    const text = e.clipboardData.getData('text');
    if (!text.includes('\n')) return;
    e.preventDefault();
    addOptions(text.split(/[\n,]/));
  });

  /* ---------- Photos ---------- */
  let photoTarget = null; // an existing option, or null to add new ones

  function choosePhotos(item) {
    photoTarget = item;
    $('#photoInput').multiple = !item;
    $('#photoInput').click();
  }

  // Shrink before saving: a phone photo is several MB, a card needs a few dozen KB.
  async function shrink(file) {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const c = canvas.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', 0.8);
  }

  $('#addPhotos').addEventListener('click', () => choosePhotos(null));
  $('#photoInput').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    const target = photoTarget;
    const current = list();
    e.target.value = '';
    $('#listError').textContent = '';
    let failed = 0;
    for (const file of files) {
      if (!target && current.items.length >= MAX_CHOICES) { full(); break; }
      try {
        const photo = await shrink(file);
        if (target) target.photo = photo;
        else current.items.push(makeItem(`${current.name === 'Outfits' ? 'Look' : 'Option'} ${current.items.length + 1}`, photo));
      } catch {
        failed++;
      }
    }
    if (failed) $('#listError').textContent = "Couldn't read that photo. Try a JPG or PNG.";
    current.example = false;
    if (current === list() && current.items.some((i) => i.photo)) setMode('cards');
    renderList();
    save();
  });

  /* ---------- Ideas ---------- */
  // Opens the saved list with that name, or creates it. Never overwrites what the visitor made.
  function openIdea(idea) {
    if (state.mode === 'number') setMode('wheel');
    const existing = state.lists.find((l) => l.name === idea.name);
    if (existing) openList(existing.id);
    else if (state.lists.length < MAX_LISTS) addList(makeList(idea.name, idea.items, idea.items.length > 0));
    if (idea.name === 'Outfits') setMode('cards');
    $('#play').scrollIntoView();
  }

  IDEAS.forEach((idea) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'use';
    for (const [tag, text] of [['i', idea.icon], ['b', idea.name]]) {
      const el = document.createElement(tag);
      el.textContent = text;
      b.append(el);
    }
    b.addEventListener('click', () => openIdea(idea));
    $('#useGrid').append(b);
  });

  /* ---------- Modes & settings ---------- */
  function setMode(mode) {
    state.mode = mode;
    document.querySelectorAll('[role="tab"]').forEach((t) => t.setAttribute('aria-selected', t.dataset.mode === mode));
    for (const m of ['wheel', 'cards', 'number']) $(`#view-${m}`).hidden = m !== mode;
    $('#choiceControls').hidden = mode === 'number';
    $('#numberControls').hidden = mode !== 'number';
    $('#listbar').hidden = mode === 'number';
    renderHistory();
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
  load().then(() => {
    $('#sound').checked = state.sound;
    setMode(list().items.some((i) => i.photo) ? 'cards' : 'wheel');
    renderList();
  });
})();
