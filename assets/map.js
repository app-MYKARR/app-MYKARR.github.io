// MYKARR web map: the same stations, places and prices as the app's Map tab.
// Everyone sees prices and ratings. Signed in (same account as the app, profile.html), you also see
// your own ratings ("My ratings"), can rate places, report what's wrong with a place and suggest new
// ones; the server checks the same rules as in the app. Reporting and confirming prices stays in the app.
(async function () {
  // A MapTiler key for this website (allowed origins mykarr.app and app-mykarr.github.io).
  // Empty: OpenStreetMap's own map pictures (darkened with a filter in dark mode).
  const MAPTILER_KEY = '';

  const KINDS = [
    { k: 'fuel', t: 'lFuel', u: 'uFuel', c: '#5f6b7a', e: '⛽' },
    { k: 'car_wash', t: 'lWash', u: 'uWash', c: '#0288d1', e: '🧽' },
    { k: 'ev_charger', t: 'lEv', u: 'uEv', c: '#00897b', e: '⚡' },
    { k: 'car_repair', t: 'lRepair', u: 'uRepair', c: '#7e57c2', e: '🔧' },
    { k: 'car_parts', t: 'lParts', u: 'uParts', c: '#8d6e63', e: '⚙️' },
    { k: 'tyres', t: 'lTyres', u: 'uTyres', c: '#546e7a', e: '🛞' },
  ];
  const kindOf = (k) => KINDS.find((x) => x.k === k) || KINDS[0];
  const GREEN = '#2fbf71', ORANGE = '#f08c2a', RED = '#e5484d';

  const store = MK.store;
  const params = new URLSearchParams(location.search);
  const state = {
    layers: new Set(JSON.parse(store.get('mapLayers') || '["fuel"]')),
    grade: params.get('grade') || store.get('mapGrade') || '95',
    onlyPriced: store.get('mapOnlyPriced') === '1',
    km: Number(store.get('mapKm') || 10),
    view: 'intro', // intro | cheap | search | station | place
    sel: null,
    me: null,
  };
  if (!MK.grades.includes(state.grade)) state.grade = '95';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fold = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const fmt = (p) => Number(p).toFixed(3);
  const fill = (key, vals) => Object.entries(vals).reduce((s, [k, v]) => s.replaceAll('{' + k + '}', v), MK.t(key));
  const two = (n) => String(n).padStart(2, '0');
  function whenText(iso) {
    if (!iso) return '';
    const d = new Date(iso), now = new Date();
    const t = two(d.getHours()) + ':' + two(d.getMinutes());
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(now) - day(d)) / 864e5);
    if (diff === 0) return fill('today', { t });
    if (diff === 1) return fill('yesterday', { t });
    return d.getDate() + '.' + (d.getMonth() + 1) + '. ' + t;
  }
  const latest = (...isos) => isos.filter(Boolean).sort().pop();
  const distKm = (a, b) => {
    const R = 6371, r = Math.PI / 180;
    const dl = (b.lat - a.lat) * r, dn = (b.lon - a.lon) * r;
    const x = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  };

  // ---------------------------------------------------------------- map
  const saved = JSON.parse(store.get('mapView') || 'null');
  const map = L.map('map', { zoomControl: false, preferCanvas: false })
    .setView(saved ? [saved[0], saved[1]] : [56.95, 24.11], saved ? saved[2] : 11);
  L.control.zoom({ position: 'topright' }).addTo(map);
  map.on('moveend', () => {
    const c = map.getCenter();
    store.set('mapView', JSON.stringify([+c.lat.toFixed(5), +c.lng.toFixed(5), map.getZoom()]));
  });
  let tiles = null;
  function setTiles() {
    if (tiles) map.removeLayer(tiles);
    const dark = MK.theme() === 'dark';
    tiles = MAPTILER_KEY
      ? L.tileLayer(`https://api.maptiler.com/maps/${dark ? 'dataviz-dark' : 'streets-v2'}/{z}/{x}/{y}.png?key=${MAPTILER_KEY}`, {
          tileSize: 512, zoomOffset: -1, maxZoom: 19,
          attribution: '© <a href="https://www.maptiler.com/copyright/">MapTiler</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' })
      : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19, className: dark ? 'osm-dark' : '',
          attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
    tiles.addTo(map);
  }
  setTiles();
  document.addEventListener('mk:theme', setTiles);

  const cluster = L.markerClusterGroup({
    maxClusterRadius: 44, disableClusteringAtZoom: 12, showCoverageOnHover: false, spiderfyOnMaxZoom: false,
    // A group shows its cheapest real price (guesses only when there is
    // nothing better) and how many places it holds.
    iconCreateFunction: (c) => {
      const kids = c.getAllChildMarkers(), n = kids.length;
      let best = null;
      for (const m of kids) {
        const p = m.options.mkPrice; if (!p) continue;
        const rank = MK.isGuess(p) ? 1 : 0;
        if (!best || rank < best.rank || (rank === best.rank && p.price < best.p.price)) best = { p, rank };
      }
      if (best) {
        return L.divIcon({ className: '', iconSize: [80, 30],
          html: `<div class="pin clp${best.rank ? ' guess' : ''}" style="background:${priceColor(Number(best.p.price))}">${pinText(best.p)}<span class="cn">${n}</span></div>` });
      }
      const size = n < 10 ? 32 : n < 100 ? 38 : 46;
      return L.divIcon({ html: `<div class="clus">${n}</div>`, className: '', iconSize: [size, size] });
    },
  });
  map.addLayer(cluster);

  // ------------------------------------------------------------ account
  // Same rules as the app (supabase/place_ratings.sql, place_suggestions.sql); tags as in lib/data/place_tags.dart.
  const sb = window.supabase ? supabase.createClient(MK.supabaseUrl, MK.supabaseKey, { auth: { persistSession: true } }) : null;
  const TAGS = {
    fuel: ['clean', 'friendly_staff', 'fast', 'good_coffee', 'good_food', 'clean_toilets', 'pricey'],
    car_wash: ['great_result', 'fast', 'good_value', 'friendly_staff', 'open_late', 'pricey'],
    ev_charger: ['fast_charging', 'always_works', 'often_broken', 'often_busy', 'easy_to_find', 'shops_nearby', 'pricey'],
    car_repair: ['honest', 'fast', 'good_value', 'knows_their_stuff', 'friendly_staff', 'pricey'],
    car_parts: ['good_selection', 'helpful_staff', 'good_value', 'fast_orders', 'pricey'],
    tyres: ['fast', 'good_value', 'tyre_hotel', 'friendly_staff', 'easy_booking', 'pricey'],
  };
  const tagLabel = (t) => {
    const k = 'tag' + t.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join('');
    const l = MK.lang();
    return (window.APPT && ((APPT[l] && APPT[l][k]) || (APPT.en && APPT.en[k]))) || t.replace(/_/g, ' ');
  };
  const rk = (kind, id) => kind + ':' + id;
  const acc = {
    user: null, mine: new Map(), summary: new Map(), onlyMine: false, edit: null, canPrice: false,
    async load() {
      if (!sb) return;
      try {
        const { data } = await sb.auth.getSession();
        this.user = data.session ? data.session.user : null;
        if (!this.user) return;
        // reporting and 👍 prices on the website: while testing only staff + beta testers (web_edit.sql)
        sb.rpc('web_edit_status').then(({ data }) => { this.canPrice = !!(data && data.allowed); if (this.canPrice && state.view === 'station' && state.sel) reopen(); }).catch(() => {});
        const r = await sb.rpc('my_place_ratings');
        this.mine = new Map((r.data || []).map((x) => [rk(x.place_kind, x.place_id), { stars: x.stars, tags: x.tags || [] }]));
      } catch (_) { this.user = null; }
    },
    async loadSummary() {
      const rows = await MK.rpc('place_ratings_summary').catch(() => []);
      this.summary = new Map(rows.map((x) => [rk(x.place_kind, x.place_id), x]));
    },
  };
  const errText = (e) => {
    const m = String((e && e.message) || e);
    for (const [code, key] of [['rating_locked', 'eLocked'], ['too_many_tags', 'eTags'], ['too_many', 'eTooMany'], ['blocked', 'eBlocked'],
      ['already_suggested', 'eAlready'], ['exists', 'eExists'], ['outside', 'eOutside'], ['bad_name', 'eName']]) if (m.includes(code)) return MK.t(key);
    return MK.t('eGeneric');
  };

  // ---------------------------------------------------------------- data
  const pbody = document.getElementById('pbody');
  pbody.innerHTML = `<div class="empty">${MK.t('loading')}</div>`;
  let fuel = { stations: [], byId: new Map(), priced: {} }, places = [], pricesOk = true;
  try {
    const [f, pl, approved, closed, edits] = await Promise.all([
      MK.loadFuel(),
      fetch('data/map_places_lv.json').then((r) => r.json()),
      MK.rpc('approved_places').catch(() => []),
      MK.rpc('closed_places').catch(() => []),
      MK.rpc('place_edits').catch(() => []),
    ]);
    fuel = f;
    pricesOk = Object.keys(f.priced).length > 0;
    const gone = new Set(closed.map((c) => c.kind + ':' + c.id));
    for (const a of approved) {
      if (a.kind === 'fuel') { if (!fuel.byId.has(a.id)) { fuel.stations.push(a); fuel.byId.set(a.id, a); } }
      else pl.push(a);
    }
    fuel.stations = fuel.stations.filter((s) => !gone.has('fuel:' + s.id));
    places = pl.filter((p) => !gone.has(p.kind + ':' + p.id));
    // Fixes made by the MYKARR team in the app (name, details, position).
    const fixes = new Map(edits.map((e) => [e.kind + ':' + e.id, e]));
    const fix = (o, kind) => {
      const e = fixes.get(kind + ':' + o.id);
      if (e) for (const k of ['name', 'brand', 'address', 'hours', 'phone', 'website', 'lat', 'lon']) if (e[k] != null) o[k] = e[k];
    };
    if (fixes.size) { fuel.stations.forEach((s) => fix(s, 'fuel')); places.forEach((p) => fix(p, p.kind)); }
  } catch (e) {
    pricesOk = false;
  }
  await Promise.all([acc.load(), acc.loadSummary()]);
  const priceOf = (s, g = state.grade) => (fuel.priced[s.id] || {})[g];
  const stationName = (s) => s.name || s.brand || MK.t('uFuel');
  const placeName = (p) => p.name || p.brand || MK.t(kindOf(p.kind).u);

  // ------------------------------------------------------------ colours
  // From the cheapest shown price (10th percentile, so one odd report doesn't
  // decide it): under +5 c green, under +10 c orange, then red. As in the app.
  let bands = null;
  function computeBands() {
    const v = fuel.stations.map((s) => priceOf(s)).filter(Boolean).map((p) => Number(p.price)).sort((a, b) => a - b);
    if (v.length < 3) { bands = null; return; }
    const c = v[Math.floor(v.length / 10)];
    bands = [c + 0.05, c + 0.10];
  }
  const priceColor = (price) => !bands ? 'var(--accent)'
    : price < bands[0] - 0.0005 ? GREEN : price < bands[1] - 0.0005 ? ORANGE : RED;
  const pinText = (p) => MK.isGuess(p) ? '~' + fmt(p.price) : p.source === 'unconfirmed' ? fmt(p.price) + '?' : fmt(p.price);

  // ------------------------------------------------------------ markers
  const markers = new Map(); // id -> marker
  // Below zoom 11 (AREA_ZOOM) the map shows only the price areas and roads; pins of every layer appear when zoomed in.
  function zoomedOut() { return !acc.onlyMine && map.getZoom() < 11; }
  function draw() {
    computeBands();
    cluster.clearLayers();
    markers.clear();
    const list = [];
    // zoomed out: stations inside a coloured price area are shown by the area instead of pins
    let inArea = null;
    try { inArea = areaMode() ? areaStationIds() : null; } catch (e) { inArea = null; }
    if (state.layers.has('fuel')) {
      for (const s of fuel.stations) {
        if (inArea && inArea.has(s.id)) continue;
        const p = priceOf(s);
        const mine = acc.mine.get(rk('fuel', s.id));
        if (acc.onlyMine) {
          if (!mine) continue;
          const m = L.marker([s.lat, s.lon], { icon: L.divIcon({ className: '', iconSize: [44, 24], html: `<div class="pin mine">★ ${mine.stars}</div>` }), zIndexOffset: 600, keyboard: false });
          m.on('click', () => openStation(s, true)); markers.set(s.id, m); list.push(m);
          continue;
        }
        if (state.onlyPriced && !p) continue;
        const sel = state.sel && state.sel.id === s.id;
        const icon = p
          ? L.divIcon({ className: '', iconSize: [64, 26], html: `<div class="pin${MK.isGuess(p) ? ' guess' : ''}${sel ? ' sel' : ''}" style="background:${priceColor(Number(p.price))}">${pinText(p)}</div>` })
          : L.divIcon({ className: '', iconSize: [22, 22], html: `<div class="dotpin${sel ? ' sel' : ''}" style="background:${KINDS[0].c}">⛽</div>` });
        const m = L.marker([s.lat, s.lon], { icon, zIndexOffset: p ? (MK.isGuess(p) ? 100 : 500) : 0, keyboard: false, mkPrice: p || null });
        m.on('click', () => openStation(s, true));
        markers.set(s.id, m); list.push(m);
      }
    }
    const out = zoomedOut();
    for (const p of places) {
      if (!state.layers.has(p.kind)) continue;
      if (out) continue;   // zoomed out: only price areas + roads, places come back when zoomed in
      const k = kindOf(p.kind);
      const mine = acc.mine.get(rk(p.kind, p.id));
      if (acc.onlyMine) {
        if (!mine) continue;
        const m = L.marker([p.lat, p.lon], { icon: L.divIcon({ className: '', iconSize: [52, 24], html: `<div class="pin mine">${k.e} ★ ${mine.stars}</div>` }), keyboard: false });
        m.on('click', () => openPlace(p, true)); markers.set(p.kind + ':' + p.id, m); list.push(m);
        continue;
      }
      const m = L.marker([p.lat, p.lon], { icon: L.divIcon({ className: '', iconSize: [26, 26], html: `<div class="dotpin" style="background:${k.c}">${k.e}</div>` }), keyboard: false });
      m.on('click', () => openPlace(p, true));
      markers.set(p.kind + ':' + p.id, m); list.push(m);
    }
    cluster.addLayers(list);
    drawLegend();
    try { drawAreas(); } catch (e) { /* not set up yet on the first draw */ }
  }

  // ------------------------------------------------------------ controls
  const layersEl = document.getElementById('layers');
  const gradesEl = document.getElementById('grades');
  function drawControls() {
    layersEl.innerHTML = KINDS.map((k) =>
      `<button class="chip${state.layers.has(k.k) ? ' on' : ''}" data-layer="${k.k}"><span class="d" style="background:${k.c}"></span>${MK.t(k.t)}</button>`).join('');
    gradesEl.style.display = state.layers.has('fuel') ? '' : 'none';
    gradesEl.innerHTML = MK.grades.map((g) =>
      `<button class="chip${g === state.grade ? ' on' : ''}" data-grade="${g}" style="${g === state.grade ? 'background:' + MK.gradeColor(g) : ''}">${MK.gradeLabel(g)}</button>`).join('');
    document.getElementById('onlyPriced').checked = state.onlyPriced;
    const row = document.querySelector('.row2');
    let mineBtn = document.getElementById('mineBtn');
    if (acc.user && !mineBtn) {
      mineBtn = document.createElement('button'); mineBtn.id = 'mineBtn'; mineBtn.className = 'chip';
      row.insertBefore(mineBtn, document.getElementById('cheapBtn'));
      mineBtn.addEventListener('click', () => { acc.onlyMine = !acc.onlyMine; drawControls(); draw(); });
    }
    if (mineBtn) { mineBtn.classList.toggle('on', acc.onlyMine); mineBtn.textContent = '★ ' + MK.t('mine') + ' (' + acc.mine.size + ')'; }
  }
  layersEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-layer]'); if (!b) return;
    const k = b.dataset.layer;
    if (state.layers.has(k)) { if (state.layers.size > 1) state.layers.delete(k); } else state.layers.add(k);
    store.set('mapLayers', JSON.stringify([...state.layers]));
    drawControls(); draw(); rerender();
  });
  gradesEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-grade]'); if (!b) return;
    state.grade = b.dataset.grade; store.set('mapGrade', state.grade);
    drawControls(); draw(); rerender();
  });
  document.getElementById('onlyPriced').addEventListener('change', (e) => {
    state.onlyPriced = e.target.checked; store.set('mapOnlyPriced', state.onlyPriced ? '1' : '0'); draw();
  });

  function drawLegend() {
    const el = document.getElementById('legend');
    el.classList.toggle('hidden', !state.layers.has('fuel') || !bands);
    el.innerHTML = `<span><i style="background:${GREEN}"></i>${MK.t('legCheap')}</span><span><i style="background:${ORANGE}"></i>${MK.t('legMid')}</span><span><i style="background:${RED}"></i>${MK.t('legHigh')}</span><span>${MK.t('legGuess')}</span>`;
  }

  // ------------------------------------------------------------ panel
  const panel = document.getElementById('panel');
  const narrow = () => matchMedia('(max-width:760px)').matches;
  // Phones: a bottom sheet with three heights (min = search + chips, open, tall). Drag the handle or the top part, or the
  // list when it's scrolled to the top; a quick flick goes to the next height; tapping the handle switches min ↔ open.
  const peek = () => {
    if (panel.classList.contains('card')) return 150;
    const top = panel.getBoundingClientRect().top;
    const last = ['grades', 'layers'].map((id) => document.getElementById(id)).find((el) => el && el.offsetHeight);
    return last ? Math.round(last.getBoundingClientRect().bottom - top + 14) : 232;
  };
  const setSheet = (name) => {
    panel.style.transition = ''; panel.style.maxHeight = '';
    panel.classList.toggle('min', name === 'min');
    panel.classList.toggle('tall', name === 'tall');
    if (name === 'min') panel.style.setProperty('--peek', peek() + 'px');
  };
  const expand = (open) => {
    panel.classList.toggle('card', open && (state.view === 'station' || state.view === 'place'));
    setSheet(open ? 'open' : 'min');
  };
  const snapSheet = (h, v) => {
    const vh = innerHeight, card = panel.classList.contains('card');
    const pts = [['min', peek()], ['open', vh * (card ? 0.58 : 0.72)], ['tall', vh * 0.9]];
    let i = pts.reduce((b, p, k) => (Math.abs(p[1] - h) < Math.abs(pts[b][1] - h) ? k : b), 0);
    if (v < -0.45) { const up = pts.findIndex((p) => p[1] > h + 8); i = up < 0 ? 2 : up; }
    else if (v > 0.45) { let dn = -1; pts.forEach((p, k) => { if (p[1] < h - 8) dn = k; }); i = dn < 0 ? 0 : dn; }
    setSheet(pts[i][0]);
  };
  document.getElementById('grab').addEventListener('click', () => setSheet(panel.classList.contains('min') ? 'open' : 'min'));
  let drag = null;
  panel.addEventListener('touchstart', (e) => {
    if (!narrow() || e.touches.length !== 1) { drag = null; return; }
    const t = e.touches[0], body = e.target.closest('.pbody');
    if (body && body.scrollTop > 0 && !panel.classList.contains('min')) { drag = null; return; }
    drag = { x: t.clientX, y: t.clientY, h: panel.getBoundingClientRect().height, body: !!body, on: false, ly: t.clientY, lt: Date.now(), v: 0 };
  }, { passive: true });
  panel.addEventListener('touchmove', (e) => {
    if (!drag) return;
    const t = e.touches[0], dy = t.clientY - drag.y, dx = t.clientX - drag.x;
    if (!drag.on) {
      if (Math.abs(dy) < 8 || Math.abs(dy) < Math.abs(dx)) { if (Math.abs(dx) > 10) drag = null; return; }
      if (drag.body && dy < 0 && !panel.classList.contains('min')) { drag = null; return; }   // scrolling the list
      drag.on = true; panel.style.transition = 'none';
    }
    e.preventDefault();
    const now = Date.now();
    drag.v = (t.clientY - drag.ly) / Math.max(1, now - drag.lt); drag.ly = t.clientY; drag.lt = now;
    panel.style.maxHeight = Math.max(90, Math.min(innerHeight * 0.92, drag.h - dy)) + 'px';
  }, { passive: false });
  const endDrag = () => { const d = drag; drag = null; if (d && d.on) snapSheet(panel.getBoundingClientRect().height, d.v); };
  panel.addEventListener('touchend', endDrag);
  panel.addEventListener('touchcancel', endDrag);
  addEventListener('resize', () => { if (narrow() && panel.classList.contains('min')) panel.style.setProperty('--peek', peek() + 'px'); });
  if (narrow()) expand(false);

  const promo = () => `<div class="promo"><b>${MK.t('promoH')}</b>${MK.t('promoP')}<br><a href="join">${MK.t('promoA')}</a></div>`;

  function renderIntro() {
    state.view = 'intro';
    pbody.innerHTML = `<div class="intro">${pricesOk ? MK.t('introTxt') : MK.t('pricesFailed')}</div>
      ${acc.user ? `<div class="acc"><button class="btn small ghost" data-suggest>＋ ${MK.t('suggestB')}</button></div>`
        : `<div class="acc muted">${MK.t('signInHint')} <a href="profile?next=map">${MK.t('signIn')}</a></div>`}${promo()}`;
    expand(false);
  }

  function sourceLine(s, p) {
    let line;
    switch (p.source) {
      case 'drivers': line = fill('sDrivers', { when: whenText(latest(p.reported_at, p.confirmed_at)), n: p.reports || 1 }); break;
      case 'official': line = fill('sOfficial', { brand: '<b>' + esc(s.brand || s.name || MK.t('chain')) + '</b>' }); break;
      case 'estimate': line = fill('sEstimate', { brand: esc(s.brand || MK.t('chain')) }); break;
      case 'unconfirmed': line = fill('sUnconf', { when: whenText(p.reported_at) }); break;
      case 'last_confirmed': line = fill('sLast', { when: whenText(latest(p.reported_at, p.confirmed_at)) }); break;
      default: line = '';
    }
    if (p.last_price && p.source !== 'last_confirmed') {
      line += '<br>' + fill('lastLine', { price: fmt(p.last_price), when: whenText(p.last_confirmed_at) });
    }
    return line;
  }
  const navUrl = (lat, lon) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
  const backBtn = () => `<button class="back" data-back>← ${MK.t('back')}</button>`;
  // Tapping the map itself closes a card.
  map.on('click', () => {
    if (state.view === 'road') { state.prev === 'roads' ? renderRoads() : renderIntro(); return; }
    if (state.view !== 'station' && state.view !== 'place') return;
    const v = state.prev; state.prev = null; state.sel = null;
    history.replaceState(null, '', location.pathname); draw();
    v === 'cheap' ? renderCheap() : v === 'search' ? renderSearch() : renderIntro();
  });

  function openStation(s, fromMap) {
    state.prev = fromMap ? null : state.view;
    state.view = 'station'; state.sel = s;
    const rows = MK.grades.map((g) => [g, priceOf(s, g)]).filter(([, p]) => p);
    const prices = rows.length
      ? rows.map(([g, p]) => `<div class="prow"><span class="gl" style="background:${MK.gradeColor(g)}">${MK.gradeLabel(g)}</span>
          <div><div class="v${MK.isGuess(p) ? ' guess' : ''}">${MK.isGuess(p) ? '~' : ''}${fmt(p.price)} <small class="muted" style="font-size:13px">€/l</small></div><div class="s">${sourceLine(s, p)}</div></div>
          ${acc.canPrice ? `<div class="pvote"><button class="iconbtn" data-pconf="${g}" title="${MK.t('pStill')}" aria-label="${MK.t('pStill')}">👍</button><button class="iconbtn" data-prep="${g}" title="${MK.t('pWrong')}" aria-label="${MK.t('pWrong')}">👎</button></div>` : ''}</div>`).join('')
      : `<div class="empty" style="padding:6px 0">${MK.t('noPrices')}</div>`;
    pbody.innerHTML = `${backBtn()}<div class="card2">
      <h3>${esc(stationName(s))}</h3>
      <div class="addr">${esc(s.address || '')}${s.brand && s.name && s.brand !== s.name ? ' · ' + esc(s.brand) : ''}</div>
      ${s.hours ? `<div class="hrs">🕒 ${esc(s.hours)}</div>` : ''}
      <div class="prices">${prices}</div>
      ${acc.canPrice ? `<div class="acts"><button class="btn small ghost" data-prep="">⛽ ${MK.t('pReport')}</button></div><div id="preport"></div><div class="rmsg" id="pmsg"></div>` : ''}
      <div class="hist" id="hist"></div>
      <div class="acts"><a class="btn small" href="${navUrl(s.lat, s.lon)}" target="_blank" rel="noopener">${MK.t('navigate')}</a></div>
      ${ratingBlock('fuel', s.id)}
    </div>${acc.canPrice ? '' : promo()}`;
    focus([s.lat, s.lon]);
    history.replaceState(null, '', '?s=' + encodeURIComponent(s.id));
    draw();
    expand(true);
    loadHistory(s);
  }

  // ------------------------------------------------- price history (station_price_days in price_history.sql)
  const histCache = new Map();
  let histGrade = null;
  async function loadHistory(s) {
    let rows = histCache.get(s.id);
    if (!rows) {
      try { rows = await MK.rpc('station_price_days', { p_station: s.id, p_days: 30 }); } catch (e) { rows = []; }
      histCache.set(s.id, rows || []);
      rows = rows || [];
    }
    if (state.sel !== s) return;
    const el = document.getElementById('hist'); if (!el) return;
    const by = new Map();
    rows.forEach((r) => { if (!by.has(r.grade)) by.set(r.grade, []); by.get(r.grade).push({ day: r.day, price: Number(r.price) }); });
    const grades = MK.grades.filter((g) => by.has(g));
    if (!grades.length) { el.innerHTML = ''; return; }
    if (!grades.includes(histGrade)) histGrade = grades.includes(state.grade) ? state.grade : grades[0];
    const pts = by.get(histGrade);
    const loc = { en: 'en-GB', ru: 'ru-RU' }[MK.lang()] || 'lv-LV';
    const dd = (d) => new Date(d + 'T12:00:00').toLocaleDateString(loc, { day: 'numeric', month: 'short' });
    const tabs = grades.length > 1 ? `<div class="htabs">${grades.map((g) => `<button data-hg="${g}" class="${g === histGrade ? 'on' : ''}" style="--gc:${MK.gradeColor(g)}">${MK.gradeLabel(g)}</button>`).join('')}</div>` : '';
    let chart;
    if (pts.length < 2) {
      chart = `<div class="hone">${fill('histOne', { price: fmt(pts[0].price) + ' €', day: dd(pts[0].day) })}</div>`;
    } else {
      const W = 320, H = 110, L = 6, R = 6, T = 12, B = 20;
      const t0 = new Date(pts[0].day).getTime(), t1 = Math.max(new Date(pts[pts.length - 1].day).getTime(), t0 + 864e5);
      const lo = Math.min(...pts.map((p) => p.price)), hi = Math.max(...pts.map((p) => p.price));
      const pad = Math.max((hi - lo) * 0.2, 0.01);
      const x = (d) => L + (new Date(d).getTime() - t0) / (t1 - t0) * (W - L - R);
      const y = (v) => T + (hi + pad - v) / (hi - lo + pad * 2) * (H - T - B);
      const line = pts.map((p, i) => (i ? 'L' : 'M') + x(p.day).toFixed(1) + ' ' + y(p.price).toFixed(1)).join(' ');
      const col = MK.gradeColor(histGrade);
      const minP = pts.reduce((a, b) => (b.price < a.price ? b : a)), maxP = pts.reduce((a, b) => (b.price > a.price ? b : a));
      chart = `<svg viewBox="0 0 ${W} ${H}" class="hsvg" role="img" aria-label="${MK.t('histH')}">
        <line x1="${L}" x2="${W - R}" y1="${y(lo)}" y2="${y(lo)}" class="hgrid"/><line x1="${L}" x2="${W - R}" y1="${y(hi)}" y2="${y(hi)}" class="hgrid"/>
        <path d="${line}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
        ${pts.map((p) => `<circle cx="${x(p.day).toFixed(1)}" cy="${y(p.price).toFixed(1)}" r="4" fill="${col}" stroke="var(--card)" stroke-width="2"><title>${dd(p.day)}: ${fmt(p.price)} €</title></circle>`).join('')}
        <text x="${L}" y="${H - 4}" class="hlab">${dd(pts[0].day)}</text><text x="${W - R}" y="${H - 4}" class="hlab" text-anchor="end">${dd(pts[pts.length - 1].day)}</text>
      </svg>
      <div class="hstats"><span>${MK.t('histLow')} <b>${fmt(minP.price)}</b> <small>${dd(minP.day)}</small></span><span>${MK.t('histHigh')} <b>${fmt(maxP.price)}</b> <small>${dd(maxP.day)}</small></span><span>${MK.t('histNow')} <b>${fmt(pts[pts.length - 1].price)}</b></span></div>`;
    }
    el.innerHTML = `<div class="hh">${MK.t('histH')}</div>${tabs}${chart}<div class="hnote">${MK.t('histNote')}</div>`;
    el.onclick = (e) => { const b = e.target.closest('[data-hg]'); if (b) { histGrade = b.dataset.hg; loadHistory(s); } };
  }

  function openPlace(p, fromMap) {
    if (!state.layers.has(p.kind)) {
      state.layers.add(p.kind); store.set('mapLayers', JSON.stringify([...state.layers])); drawControls(); draw();
    }
    state.prev = fromMap ? null : state.view;
    state.view = 'place'; state.sel = p;
    const k = kindOf(p.kind), d = p.details || {};
    const facts = [
      d.self === true ? MK.t('self') : d.self === false ? MK.t('notSelf') : '',
      d.spots ? fill('spots', { n: d.spots }) : '',
      d.plugs && d.plugs.length ? fill('plugs', { p: esc(d.plugs.join(', ')) }) : '',
      p.phone ? `📞 <a href="tel:${esc(p.phone.replace(/\s/g, ''))}">${esc(p.phone)}</a>` : '',
      p.website ? `🌐 <a href="${esc(p.website)}" target="_blank" rel="noopener">${esc(p.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : '',
    ].filter(Boolean);
    pbody.innerHTML = `${backBtn()}<div class="card2">
      <div class="kicker" style="margin-top:8px">${k.e} ${MK.t(k.t)}</div>
      <h3>${esc(placeName(p))}</h3>
      <div class="addr">${esc(p.address || '')}</div>
      ${p.hours ? `<div class="hrs">🕒 ${esc(p.hours)}</div>` : ''}
      ${facts.length ? `<div class="facts">${facts.map((f) => `<div>${f}</div>`).join('')}</div>` : ''}
      <div class="acts"><a class="btn small" href="${navUrl(p.lat, p.lon)}" target="_blank" rel="noopener">${MK.t('navigate')}</a></div>
      ${ratingBlock(p.kind, p.id)}
    </div>`;
    focus([p.lat, p.lon]);
    history.replaceState(null, '', '?p=' + encodeURIComponent(p.kind + ':' + p.id));
    expand(true);
  }

  // ------------------------------------------------- ratings and reports
  function ratingBlock(kind, id) {
    const key = rk(kind, id), sum = acc.summary.get(key), mine = acc.mine.get(key);
    acc.edit = { kind, id, stars: mine ? mine.stars : 0, tags: new Set(mine ? mine.tags : []) };
    let h = '<div class="rate"><div class="rh">' + MK.t('ratingsH') + '</div>';
    if (sum && sum.average != null) h += `<div class="rsum"><b>★ ${Number(sum.average).toFixed(1)}</b> <span class="muted">· ${fill('rCount', { n: sum.ratings })}</span></div>`;
    else h += `<div class="rsum muted">${sum ? fill('rFew', { n: sum.ratings }) : MK.t('rNone')}</div>`;
    const top = sum && sum.tags ? Object.entries(sum.tags).sort((a, b) => b[1] - a[1]).slice(0, 4) : [];
    if (top.length) h += `<div class="rtags">${top.map(([t, n]) => `<span class="tag">${esc(tagLabel(t))} · ${n}</span>`).join('')}</div>`;
    if (!acc.user) {
      h += `<div class="rsign"><a href="profile?next=map">${MK.t('signIn')}</a> ${MK.t('rSignIn')}</div></div>`;
      return h;
    }
    h += `<div class="rme"><b>${MK.t(mine ? 'rYours' : 'rRate')}</b>
      <div class="stars">${[1, 2, 3, 4, 5].map((n) => `<button data-star="${n}" class="${acc.edit.stars >= n ? 'on' : ''}" aria-label="${n}">★</button>`).join('')}</div>
      <div class="rtags">${(TAGS[kind] || []).map((t) => `<button class="chip${acc.edit.tags.has(t) ? ' on' : ''}" data-tag="${t}">${esc(tagLabel(t))}</button>`).join('')}</div>
      <div class="racts"><button class="btn small" data-rsave>${MK.t(mine ? 'rUpdate' : 'rSave')}</button>${mine ? `<button class="linkbtn" data-rdel>${MK.t('rRemove')}</button>` : ''}</div>
      <div class="rmsg" id="rmsg"></div></div>`;
    if (/^[nws][0-9]+$/.test(id)) h += `<div class="issue" id="issue"><button class="linkbtn" data-issue>${MK.t('wrongQ')}</button></div>`;
    return h + '</div>';
  }
  const reopen = () => { if (state.sel) (state.view === 'station' ? openStation : openPlace)(state.sel, !state.prev); };
  const say = (id, text, ok) => { const el = document.getElementById(id); if (el) { el.textContent = text; el.className = (id === 'rmsg' ? 'rmsg ' : 'smsg ') + (ok ? 'ok' : 'err'); } };
  // ---------------------------------------------- prices from the website (report_price_here / confirm_fuel_price)
  // Same rules as the app: signed in, within 300 m of the station (the browser's location is sent only for
  // that check; the server keeps the distance, not the position).
  const priceErr = (err) => {
    const m = String((err && err.message) || err);
    for (const [c, k] of [['too_far', 'pFar'], ['own_report', 'pOwn'], ['already_confirmed', 'pAlready'], ['no_price', 'pNoPrice'], ['too_many', 'eTooMany'], ['blocked', 'eBlocked'], ['bad_price', 'pBad']]) if (m.includes(c)) return MK.t(k);
    return MK.t('eGeneric');
  };
  const hereNow = () => new Promise((res) => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lon: p.coords.longitude }), () => res(null), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
  async function refreshPrices() {
    const rows = await MK.rpc('latest_fuel_prices').catch(() => null); if (!rows) return;
    const priced = {}; for (const p of rows) (priced[p.station_id] = priced[p.station_id] || {})[p.grade] = p;
    fuel.priced = priced; pricesOk = true; draw();
  }
  function priceForm(only) {
    const s = state.sel, box = document.getElementById('preport'); if (!s || !box) return;
    const grades = only ? [only] : MK.grades;
    box.innerHTML = `<div class="pform"><div class="ph">${MK.t(only ? 'pPumpQ' : 'pReportH')}</div>
      ${grades.map((g) => { const p = priceOf(s, g); return `<label class="pg"><span class="gl" style="background:${MK.gradeColor(g)}">${MK.gradeLabel(g)}</span>
        <input inputmode="decimal" data-pg="${g}" placeholder="${p ? fmt(p.price) : ''}" autocomplete="off"></label>`; }).join('')}
      <div class="muted" style="font-size:13px">${MK.t('pHint')}</div>
      <div class="acts"><button class="btn small" data-psend>${MK.t('send')}</button><button class="btn small ghost" data-pcancel>${MK.t('cancel')}</button></div></div>`;
    const first = box.querySelector('input'); if (first) first.focus();
  }
  async function sendPrices() {
    const s = state.sel; if (!s) return;
    const vals = [...document.querySelectorAll('[data-pg]')].map((i) => [i.dataset.pg, Number(String(i.value).replace(',', '.').trim())]).filter(([, v]) => v > 0);
    if (!vals.length) { say('pmsg', MK.t('pNone')); return; }
    if (vals.some(([, v]) => !(v >= 0.5 && v <= 4))) { say('pmsg', MK.t('pBad')); return; }
    say('pmsg', MK.t('rLocating'), true);
    const me = await hereNow(); if (!me) { say('pmsg', MK.t('pLoc')); return; }
    state.me = me; showMe();
    for (const [g, v] of vals) {
      const r = await sb.rpc('report_price_here', { p_station_id: s.id, p_grade: g, p_price: Math.round(v * 1000) / 1000, p_lat: me.lat, p_lon: me.lon });
      if (r.error) { say('pmsg', priceErr(r.error)); return; }
    }
    await refreshPrices(); reopen(); say('pmsg', MK.t('pThanks'), true);
  }
  async function confirmPrice(g) {
    const s = state.sel; if (!s) return;
    say('pmsg', MK.t('rLocating'), true);
    const me = await hereNow(); if (!me) { say('pmsg', MK.t('pLoc')); return; }
    state.me = me; showMe();
    const r = await sb.rpc('confirm_fuel_price', { p_station_id: s.id, p_grade: g, p_lat: me.lat, p_lon: me.lon });
    if (r.error) { say('pmsg', priceErr(r.error)); return; }
    await refreshPrices(); reopen(); say('pmsg', MK.t('pConfirmed'), true);
  }

  async function saveRating() {
    const e = acc.edit; if (!e) return;
    if (!e.stars) { say('rmsg', MK.t('rPick')); return; }
    const args = { p_kind: e.kind, p_place_id: e.id, p_stars: e.stars, p_tags: [...e.tags], p_lat: null, p_lon: null };
    let r = await sb.rpc('rate_place', args);
    // A new rating from an account under 15 days old needs you to be near the place.
    if (r.error && String(r.error.message).includes('rating_locked')) {
      say('rmsg', MK.t('rLocating'), true);
      const me = await locate();
      if (me) { state.me = me; showMe(); r = await sb.rpc('rate_place', { ...args, p_lat: me.lat, p_lon: me.lon }); }
    }
    if (r.error) { say('rmsg', errText(r.error)); return; }
    acc.mine.set(rk(e.kind, e.id), { stars: e.stars, tags: [...e.tags] });
    await acc.loadSummary(); drawControls(); draw(); reopen(); say('rmsg', MK.t('rSaved'), true);
  }
  async function removeRating() {
    const e = acc.edit; if (!e) return;
    const r = await sb.rpc('remove_place_rating', { p_kind: e.kind, p_place_id: e.id });
    if (r.error) { say('rmsg', errText(r.error)); return; }
    acc.mine.delete(rk(e.kind, e.id));
    await acc.loadSummary(); drawControls(); draw(); reopen(); say('rmsg', MK.t('rRemoved'), true);
  }
  function issueForm() {
    const el = document.getElementById('issue'); if (!el) return;
    el.innerHTML = `<b>${MK.t('wrongQ')}</b>
      ${['closed', 'moved', 'details'].map((v, i) => `<label class="opt"><input type="radio" name="iss" value="${v}"${i ? '' : ' checked'}> ${MK.t('iss_' + v)}</label>`).join('')}
      <textarea id="issNote" maxlength="300" placeholder="${esc(MK.t('issNote'))}"></textarea>
      <div class="racts"><button class="btn small" data-issend>${MK.t('send')}</button><button class="linkbtn" data-iscancel>${MK.t('cancel')}</button></div><div id="smsg" class="smsg"></div>`;
  }
  async function sendIssue() {
    const e = acc.edit; if (!e) return;
    const what = (document.querySelector('input[name=iss]:checked') || {}).value;
    const r = await sb.rpc('report_place_issue', { p_kind: e.kind, p_target_id: e.id, p_issue: what, p_note: document.getElementById('issNote').value });
    if (r.error) { say('smsg', errText(r.error)); return; }
    document.getElementById('issue').innerHTML = `<div class="smsg ok">${MK.t('issSent')}</div>`;
  }

  // ---- suggest a new place: drag the map under the aim, fill in the form
  const aim = document.getElementById('aim');
  function aimPoint() {
    const size = map.getSize();
    const x = narrow() ? size.x / 2 : 420 + (size.x - 420) / 2;
    const y = narrow() ? size.y * 0.3 : size.y / 2;
    return L.point(x, y);
  }
  function placeAim() { const pt = aimPoint(), r = map.getContainer().getBoundingClientRect(); aim.style.left = (r.left + pt.x) + 'px'; aim.style.top = (r.top + pt.y) + 'px'; }
  function renderSuggest() {
    state.view = 'suggest'; state.sel = null;
    placeAim(); aim.classList.remove('hidden');
    const kinds = KINDS.map((k, i) => `<label class="opt"><input type="radio" name="sk" value="${k.k}"${i ? '' : ' checked'}> ${k.e} ${MK.t(k.t)}</label>`).join('');
    const f = (id, key, max) => `<label class="fl">${MK.t(key)}<input id="${id}" maxlength="${max}"></label>`;
    pbody.innerHTML = `${backBtn()}<div class="card2 sform"><h3>${MK.t('suggestH')}</h3><div class="muted" style="font-size:14px">${MK.t('suggestHint')}</div>
      <div class="kinds">${kinds}</div>${f('sgName', 'fName', 80)}${f('sgBrand', 'fBrand', 60)}${f('sgAddr', 'fAddr', 120)}${f('sgHours', 'fHours', 120)}${f('sgPhone', 'fPhone', 40)}${f('sgWeb', 'fWeb', 200)}
      <label class="fl">${MK.t('fNote')}<textarea id="sgNote" maxlength="300"></textarea></label>
      <div class="racts"><button class="btn small" data-sgsend>${MK.t('send')}</button></div><div id="smsg" class="smsg"></div></div>`;
    expand(true);
  }
  async function sendSuggest() {
    const ll = map.containerPointToLatLng(aimPoint());
    const v = (id) => document.getElementById(id).value;
    const r = await sb.rpc('suggest_place', { p_kind: (document.querySelector('input[name=sk]:checked') || {}).value, p_name: v('sgName'),
      p_lat: ll.lat, p_lon: ll.lng, p_brand: v('sgBrand'), p_address: v('sgAddr'), p_hours: v('sgHours'), p_phone: v('sgPhone'), p_website: v('sgWeb'), p_note: v('sgNote') });
    if (r.error) { say('smsg', errText(r.error)); return; }
    aim.classList.add('hidden');
    pbody.innerHTML = `${backBtn()}<div class="card2"><h3>✅ ${MK.t('suggestSent')}</h3></div>`;
  }
  map.on('resize', () => { if (state.view === 'suggest') placeAim(); });

  // Moves the map so the place isn't hidden behind the panel.
  function focus(ll) {
    const z = Math.max(map.getZoom(), 14);
    if (narrow()) {
      const pt = map.project(ll, z).add([0, map.getSize().y * 0.27]);
      map.setView(map.unproject(pt, z), z);
    } else {
      const pt = map.project(ll, z).subtract([200, 0]);
      map.setView(map.unproject(pt, z), z);
    }
  }

  pbody.addEventListener('click', (e) => {
    const st = e.target.closest('[data-star]');
    if (st && acc.edit) { acc.edit.stars = +st.dataset.star; pbody.querySelectorAll('[data-star]').forEach((b) => b.classList.toggle('on', +b.dataset.star <= acc.edit.stars)); return; }
    const tg = e.target.closest('[data-tag]');
    if (tg && acc.edit) {
      const t = tg.dataset.tag;
      if (acc.edit.tags.has(t)) acc.edit.tags.delete(t); else if (acc.edit.tags.size < 5) acc.edit.tags.add(t); else { say('rmsg', MK.t('eTags')); return; }
      tg.classList.toggle('on', acc.edit.tags.has(t)); return;
    }
    const pc = e.target.closest('[data-pconf]'); if (pc) { confirmPrice(pc.dataset.pconf); return; }
    const pr = e.target.closest('[data-prep]'); if (pr) { priceForm(pr.dataset.prep); return; }
    if (e.target.closest('[data-psend]')) { sendPrices(); return; }
    if (e.target.closest('[data-pcancel]')) { document.getElementById('preport').innerHTML = ''; return; }
    if (e.target.closest('[data-rsave]')) { saveRating(); return; }
    if (e.target.closest('[data-rdel]')) { removeRating(); return; }
    if (e.target.closest('[data-issue]')) { issueForm(); return; }
    if (e.target.closest('[data-iscancel]')) { document.getElementById('issue').innerHTML = `<button class="linkbtn" data-issue>${MK.t('wrongQ')}</button>`; return; }
    if (e.target.closest('[data-issend]')) { sendIssue(); return; }
    if (e.target.closest('[data-suggest]')) { renderSuggest(); return; }
    if (e.target.closest('[data-sgsend]')) { sendSuggest(); return; }
    if (e.target.closest('[data-back]')) { aim.classList.add('hidden'); const v = state.prev; state.prev = null; state.sel = null; history.replaceState(null, '', location.pathname); draw(); v === 'cheap' ? renderCheap() : v === 'search' ? renderSearch() : v === 'roads' ? renderRoads() : renderIntro(); return; }
    const it = e.target.closest('[data-open]'); if (!it) return;
    const [type, id] = [it.dataset.type, it.dataset.open];
    if (type === 's') openStation(fuel.byId.get(id), false);
    else { const p = places.find((x) => x.kind + ':' + x.id === id); if (p) openPlace(p, false); }
  });

  // ------------------------------------------------------- cheapest nearby
  function locate() {
    return new Promise((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
        () => resolve(null), { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 });
    });
  }
  let meMarker = null;
  function showMe() {
    if (!state.me) return;
    if (meMarker) meMarker.setLatLng([state.me.lat, state.me.lon]);
    else meMarker = L.marker([state.me.lat, state.me.lon], { icon: L.divIcon({ className: '', iconSize: [16, 16], html: '<div class="me"></div>' }), interactive: false, zIndexOffset: 1000 }).addTo(map);
  }
  document.getElementById('locate').addEventListener('click', async () => {
    const me = await locate();
    if (!me) return;
    state.me = me; showMe(); map.setView([me.lat, me.lon], 13);
  });

  async function renderCheap(fresh) {
    state.view = 'cheap'; state.sel = null;
    if (!state.layers.has('fuel')) { state.layers.add('fuel'); store.set('mapLayers', JSON.stringify([...state.layers])); drawControls(); draw(); }
    let note = '';
    if (fresh || !state.me) {
      pbody.innerHTML = `<div class="empty">${MK.t('loading')}</div>`;
      const me = await locate();
      if (me) { state.me = me; showMe(); } else note = `<div class="intro">${MK.t('locFail')}</div>`;
    }
    const from = state.me || { lat: map.getCenter().lat, lon: map.getCenter().lng };
    const rows = [];
    for (const s of fuel.stations) {
      const p = priceOf(s); if (!p) continue;
      const d = distKm(from, s); if (d > state.km) continue;
      rows.push({ s, p, d });
    }
    // Real prices first (cheapest first), guesses after them.
    rows.sort((a, b) => (MK.isGuess(a.p) - MK.isGuess(b.p)) || (a.p.price - b.p.price) || (a.d - b.d));
    const kms = [2, 5, 10, 25, 50];
    pbody.innerHTML = `<div class="lh"><b>${fill('cheapH', { grade: MK.gradeLabel(state.grade) })}</b>
      <select id="km">${kms.map((k) => `<option value="${k}"${k === state.km ? ' selected' : ''}>${k} ${MK.t('away')}</option>`).join('')}</select></div>${note}
      <button class="chip" id="townsBtn" style="margin:0 0 10px">${MK.t('areasB')}</button>` +
      (rows.length ? rows.slice(0, 40).map(({ s, p, d }) => `<button class="item" data-open="${esc(s.id)}" data-type="s">
        <span class="ic" style="background:${MK.isGuess(p) ? 'var(--line)' : priceColor(Number(p.price))}">⛽</span>
        <span class="t"><b>${esc(stationName(s))}</b><span>${esc(s.address || '')}</span></span>
        <span class="pr">${pinText(p)}<small>${d.toFixed(1)} ${MK.t('away')}</small></span></button>`).join('')
        : `<div class="empty">${MK.t('noneNear')}</div>`);
    document.getElementById('km').addEventListener('change', (e) => { state.km = Number(e.target.value); store.set('mapKm', state.km); renderCheap(false); });
    document.getElementById('townsBtn').addEventListener('click', () => { state.prev = 'cheap'; renderAreas(); });
    if (rows.length) {
      const b = L.latLngBounds(rows.slice(0, 15).map((r) => [r.s.lat, r.s.lon]));
      if (state.me) b.extend([state.me.lat, state.me.lon]);
      map.fitBounds(b, { paddingTopLeft: narrow() ? [20, 20] : [420, 40], paddingBottomRight: narrow() ? [20, map.getSize().y * 0.55] : [40, 40], maxZoom: 14 });
    }
    expand(true);
  }
  document.getElementById('cheapBtn').addEventListener('click', () => renderCheap(true));
  // ------------------------------------------------------------ cheapest areas
  // Hexagons about 16 km across, coloured by the median price of the stations inside (only confirmed or
  // chain prices: no guesses, no unconfirmed reports), with the same green / orange / red rule as the pins.
  // Always on: below AREA_ZOOM the price areas replace the pins inside them, zooming in turns them back into pins.
  const AREA_ZOOM = 11;
  const areaMode = () => state.layers.has('fuel') && !acc.onlyMine && map.getZoom() < AREA_ZOOM;
  const areaLayer = L.layerGroup();
  const goodPrice = (p) => p && !MK.isGuess(p) && p.source !== 'unconfirmed';
  const median = (a) => { const v = [...a].sort((x, y) => x - y); const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
  const HEX_KM = 8, KX = 111.32 * Math.cos(57 * Math.PI / 180), KY = 110.57;   // km per degree in Latvia
  function hexOf(lat, lon) {   // pointy-top hexagons on a flat km grid (axial coordinates)
    const x = lon * KX, y = lat * KY;
    const q = (Math.sqrt(3) / 3 * x - y / 3) / HEX_KM, r = (2 / 3 * y) / HEX_KM;
    let rx = Math.round(q), ry = Math.round(r), rz = Math.round(-q - r);
    const dx = Math.abs(rx - q), dy = Math.abs(ry - r), dz = Math.abs(rz + q + r);
    if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz;
    return [rx, ry];
  }
  function hexCorners(q, r) {
    const cx = HEX_KM * Math.sqrt(3) * (q + r / 2), cy = HEX_KM * 1.5 * r;
    return Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return [(cy + HEX_KM * Math.sin(a)) / KY, (cx + HEX_KM * Math.cos(a)) / KX]; });
  }
  const townOf = (s) => { const parts = String(s.address || '').split(',').map((x) => x.trim()).filter(Boolean); return parts.length > 1 ? parts[parts.length - 1] : null; };
  function areaStats() {
    const cells = new Map(), towns = new Map();
    for (const s of fuel.stations) {
      const p = priceOf(s), good = goodPrice(p);
      if (!good && state.onlyPriced && !p) continue;
      const [q, r] = hexOf(s.lat, s.lon), k = q + ',' + r;
      if (!cells.has(k)) cells.set(k, { q, r, prices: [], st: [], all: [] });
      cells.get(k).all.push(s);
      if (!good) continue;
      cells.get(k).prices.push(Number(p.price)); cells.get(k).st.push(s);
      const t = townOf(s);
      if (t) { if (!towns.has(t)) towns.set(t, { name: t, prices: [], st: [] }); towns.get(t).prices.push(Number(p.price)); towns.get(t).st.push(s); }
    }
    return { cells: [...cells.values()], towns: [...towns.values()].map((t) => ({ ...t, med: median(t.prices), min: Math.min(...t.prices) })) };
  }
  function areaStationIds() {
    // every fuel station (priced or not) whose hexagon has a colour
    // zoomed out every fuel station is inside some area (grey when none of them has a confirmed price)
    return new Set(fuel.stations.map((s) => s.id));
  }
  function drawAreas() {
    areaLayer.clearLayers();
    if (!areaMode()) { map.removeLayer(areaLayer); return; }
    for (const c of areaStats().cells) {
      const priced = c.prices.length > 0, med = priced ? median(c.prices) : null;
      const col = priced ? priceColor(med) : '#8a96a6';
      L.polygon(hexCorners(c.q, c.r), { color: col, weight: priced ? 1.5 : 1, opacity: priced ? 0.9 : 0.4, fillColor: col, fillOpacity: priced ? 0.42 : 0.12, interactive: true })
        .bindTooltip(priced
          ? `<b>${fmt(med)} €</b> · ${fill('areaN', { n: c.prices.length })}<br><small>${MK.t('areaLow')} ${fmt(Math.min(...c.prices))} · ${fill('areaAll', { n: c.all.length })}</small>`
          : `${fill('areaAll', { n: c.all.length })}<br><small>${MK.t('areaNoPrice')}</small>`, { sticky: true })
        .on('click', () => {
          // zoom in: the area turns into its pins
          const b = L.latLngBounds((priced ? c.st : c.all).map((s) => [s.lat, s.lon])).pad(0.5);
          map.fitBounds(b, { maxZoom: 13 });
          if (map.getBoundsZoom(b) < AREA_ZOOM) map.setView(b.getCenter(), AREA_ZOOM);
        })
        .addTo(areaLayer);
    }
    areaLayer.addTo(map);
    areaLayer.eachLayer((l) => l.bringToBack());
  }
  function renderAreas() {
    state.view = 'areas'; state.sel = null;
    // towns with 2+ priced stations first (one station is a shaky median), then the rest
    const all = areaStats().towns;
    const sure = all.filter((t) => t.prices.length >= 2), shaky = all.filter((t) => t.prices.length < 2);
    const byPrice = (a, b) => a.med - b.med || b.prices.length - a.prices.length;
    const towns = [...sure.sort(byPrice), ...shaky.sort(byPrice)];
    pbody.innerHTML = `${backBtn()}<div class="lh"><b>${fill('areasH', { grade: MK.gradeLabel(state.grade) })}</b></div>
      <div class="intro">${MK.t('areasHint')}</div>` +
      (towns.length ? towns.slice(0, 30).map((t, i) => `<button class="item" data-town="${i}">
        <span class="ic" style="background:${priceColor(t.med)}">${i + 1}</span>
        <span class="t"><b>${esc(t.name)}</b><span>${fill('areaN', { n: t.prices.length })} · ${MK.t('areaLow')} ${fmt(t.min)}</span></span>
        <span class="pr">${fmt(t.med)}<small>${MK.t('areaMed')}</small></span></button>`).join('')
        : `<div class="empty">${MK.t('areasNone')}</div>`);
    pbody.onclick = (e) => {
      const b = e.target.closest('[data-town]'); if (!b) return;
      const t = towns[+b.dataset.town];
      map.fitBounds(L.latLngBounds(t.st.map((s) => [s.lat, s.lon])).pad(0.3), { maxZoom: 13, paddingTopLeft: narrow() ? [20, 20] : [420, 40], paddingBottomRight: narrow() ? [20, map.getSize().y * 0.55] : [40, 40] });
    };
    if (towns.length) {
      const all = towns.flatMap((t) => t.st.map((s) => [s.lat, s.lon]));
      map.fitBounds(L.latLngBounds(all), { paddingTopLeft: narrow() ? [20, 20] : [420, 40], paddingBottomRight: narrow() ? [20, map.getSize().y * 0.55] : [40, 40], maxZoom: AREA_ZOOM - 1 });
    }
    expand(true);
  }
  // redraw when crossing the zoom where areas and pins swap
  let lastOut = null, lastRoadLabels = null;
  const ROAD_LABEL_ZOOM = 9;   // below this, weather stations are small dots (icy ones keep their label)
  const zoomHint = document.createElement('div');
  zoomHint.className = 'zoomhint'; document.getElementById('map').appendChild(zoomHint);
  const syncHint = () => { zoomHint.textContent = '🔍 ' + MK.t('zoomHint'); zoomHint.classList.toggle('show', zoomedOut() && state.view !== 'station' && state.view !== 'place'); };
  map.on('zoomend', () => {
    const o = zoomedOut(); if (o !== lastOut) { lastOut = o; draw(); }
    const l = map.getZoom() >= ROAD_LABEL_ZOOM; if (l !== lastRoadLabels) { lastRoadLabels = l; if (typeof drawRoads === 'function' && roadsOn) drawRoads(); }
    syncHint();
  });
  lastOut = zoomedOut(); lastRoadLabels = map.getZoom() >= ROAD_LABEL_ZOOM; syncHint();
  drawAreas();

  // ------------------------------------------------------------ 🚧 roads (supabase/road_data.sql, filled by tool/road_data.py)
  // Road data from the National Access Point transportdata.gov.lv (LVC) + LVC's incidents feed.
  let roadsOn = store.get('mapRoads') !== '0';   // on by default
  let roadData = null, roadAt = 0;
  map.createPane('roads'); map.getPane('roads').style.zIndex = 390;      // above the map, under the pins
  const roadLayer = L.layerGroup();
  const ROAD = {
    closed: { c: '#e5484d', w: 5, t: 'rClosed', e: '⛔' },
    incident: { c: '#e5484d', w: 4, t: 'rIncident', e: '⚠️' },
    works: { c: '#f59e0b', w: 4, t: 'rWorks', e: '🚧' },
    planned: { c: '#f59e0b', w: 3, t: 'rPlanned', e: '📅', dash: '6 6', o: 0.6 },
    detour: { c: '#3b82f6', w: 3, t: 'rDetour', e: '↪', dash: '8 6' },
    winter: { c: '#a78bfa', w: 4, t: 'rWinter', e: '❄' },
    weather: { c: '#38bdf8', w: 0, t: 'rStation', e: '🌡' },
    other: { c: '#94a3b8', w: 3, t: 'rOther', e: '•' },
  };
  const rk2 = (k) => ROAD[k] || ROAD.other;
  const icy = (p) => p && p.road_c != null && Number(p.road_c) <= 0.5;
  const temp = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Number(v)).toFixed(1).replace('.', MK.lang() === 'en' ? '.' : ',') + '°';
  async function loadRoads() {
    if (roadData && Date.now() - roadAt < 10 * 60e3) return roadData;
    try { roadData = await MK.rpc('road_features'); } catch (e) { roadData = roadData || []; }
    roadAt = Date.now();
    return roadData;
  }
  function centerOf(g) {
    const pts = [];
    const walk = (c) => { if (typeof c[0] === 'number') pts.push(c); else c.forEach(walk); };
    walk(g.coordinates);
    const p = pts[Math.floor(pts.length / 2)] || [24.1, 56.95];
    return [p[1], p[0]];
  }
  async function drawRoads() {
    roadLayer.clearLayers();
    if (!roadsOn) { map.removeLayer(roadLayer); return; }
    const rows = await loadRoads();
    if (!roadsOn) return;
    roadLayer.clearLayers();
    // lines first (closed on top), station labels last
    const order = ['planned', 'other', 'detour', 'works', 'winter', 'incident', 'closed', 'weather'];
    [...rows].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).forEach((r) => {
      const k = rk2(r.kind);
      if (r.kind === 'weather') {
        const p = r.props || {}, v = p.road_c != null ? p.road_c : p.air_c;
        if (map.getZoom() < ROAD_LABEL_ZOOM && !icy(p)) {
          // far out: a small dot, colder = bluer; the number shows on hover and when zoomed in
          const col = v == null ? '#94a3b8' : v <= 2 ? '#38bdf8' : v <= 5 ? '#7dd3fc' : '#cbd5e1';
          L.circleMarker(centerOf(r.geom), { pane: 'roads', radius: 4, color: '#0b0d12', weight: 1, fillColor: col, fillOpacity: 0.95 })
            .bindTooltip(`${esc(r.title || '')} · ${v != null ? temp(v) : '—'}`).on('click', () => openRoad(r)).addTo(roadLayer);
          return;
        }
        const html = `<div class="rws${icy(p) ? ' icy' : ''}">${icy(p) ? '❄ ' : ''}${v != null ? temp(v) : '🌡'}</div>`;
        L.marker(centerOf(r.geom), { icon: L.divIcon({ className: '', iconSize: [58, 22], html }), pane: 'roads', keyboard: false })
          .on('click', () => openRoad(r)).addTo(roadLayer);
        return;
      }
      L.geoJSON(r.geom, {
        pane: 'roads',
        style: () => ({ color: k.c, weight: k.w, opacity: k.o || 0.9, dashArray: k.dash, lineCap: 'round' }),
        pointToLayer: (f, ll) => L.circleMarker(ll, { pane: 'roads', radius: 7, color: '#fff', weight: 2, fillColor: k.c, fillOpacity: 1 }),
      }).on('click', (e) => { L.DomEvent.stopPropagation(e); openRoad(r); })
        .bindTooltip(`${k.e} ${esc(r.title || MK.t(k.t))}`, { sticky: true })
        .addTo(roadLayer);
    });
    roadLayer.addTo(map);
  }
  const PROP_HIDE = /^(id|fid|objectid|globalid|shape)/i;
  // DATEX II words → plain text (unknown ones are shown split into words)
  const ENUM = {
    lv: { dry: 'sauss', wet: 'slapjš', damp: 'mitrs', moist: 'mitrs', frost: 'sarma', streamingWater: 'ūdens straumes', standingWater: 'peļķes', wetAndIcyRoad: 'slapjs un apledojis', melting: 'kūst', ice: 'ledus', blackIce: 'melnais ledus', snowOnRoad: 'sniegs uz ceļa', freezingRain: 'lietus ar sasalšanu', snow: 'sniegs', slush: 'šķidrs sniegs', snowDrifts: 'sniega sanesumi', wetIcyRoad: 'slapjš, apledojis ceļš', icyPatches: 'apledojuši posmi', freezingOfWetRoads: 'slapja ceļa sasalšana', looseSnow: 'irdens sniegs', packedSnow: 'piebraukts sniegs', fog: 'migla', flooding: 'applūdis', roadClosed: 'ceļš slēgts', laneClosures: 'slēgta josla', narrowLanes: 'sašaurinātas joslas', singleAlternateLineTraffic: 'satiksme pa vienu joslu pārmaiņus', roadworks: 'ceļa darbi', resurfacingWork: 'seguma atjaunošana', roadMaintenance: 'ceļa uzturēšana', accident: 'negadījums', low: 'zema', medium: 'vidēja', high: 'augsta', highest: 'ļoti augsta', lowest: 'ļoti zema', unknown: 'nav zināma' },
    ru: { dry: 'сухое', wet: 'мокрое', damp: 'влажное', moist: 'влажное', frost: 'иней', streamingWater: 'потоки воды', standingWater: 'лужи', wetAndIcyRoad: 'мокрое и обледенелое', melting: 'тает', ice: 'лёд', blackIce: 'чёрный лёд', snowOnRoad: 'снег на дороге', freezingRain: 'ледяной дождь', snow: 'снег', slush: 'слякоть', snowDrifts: 'снежные заносы', wetIcyRoad: 'мокрая обледенелая дорога', icyPatches: 'обледенелые участки', looseSnow: 'рыхлый снег', packedSnow: 'укатанный снег', fog: 'туман', flooding: 'подтопление', roadClosed: 'дорога закрыта', laneClosures: 'закрыта полоса', narrowLanes: 'сужение полос', singleAlternateLineTraffic: 'реверсивное движение по одной полосе', roadworks: 'дорожные работы', resurfacingWork: 'ремонт покрытия', roadMaintenance: 'содержание дороги', accident: 'ДТП', low: 'низкая', medium: 'средняя', high: 'высокая', highest: 'очень высокая', lowest: 'очень низкая', unknown: 'неизвестна' },
  };
  function enumText(v) {
    const t = (ENUM[MK.lang()] || {})[v];
    return t || String(v).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  }
  function propLabel(key) {
    const t = MK.t('rk_' + key);
    return t && t !== 'rk_' + key ? t : key.replace(/_/g, ' ').toLowerCase();
  }
  function openRoad(r) {
    state.prev = state.view === 'roads' ? 'roads' : null;
    state.view = 'road'; state.sel = null;
    const k = rk2(r.kind), p = r.props || {};
    let body = '';
    if (r.kind === 'weather') {
      body = `<div class="rwsbig">${p.road_c != null ? `<div><b>${temp(p.road_c)}</b><span>${MK.t('rRoadT')}</span></div>` : ''}
        ${p.air_c != null ? `<div><b>${temp(p.air_c)}</b><span>${MK.t('rAirT')}</span></div>` : ''}
        ${p.wind_kmh != null ? `<div><b>${p.wind_kmh}</b><span>km/h</span></div>` : ''}</div>
        ${p.surface ? `<div style="margin:6px 0">${MK.t('rSurface')}: <b>${esc(enumText(p.surface))}</b>${p.snow_cm ? ` · ${MK.t('rSnow')} ${p.snow_cm} cm` : ''}${p.ice_mm ? ` · ${MK.t('rIce')} ${p.ice_mm} mm` : ''}</div>` : ''}
        ${icy(p) ? `<div class="rwarn">❄ ${MK.t('rIcy')}</div>` : ''}
        ${p.time ? `<div class="muted" style="font-size:13px">${MK.t('rMeasured')} ${whenText(p.time)}</div>` : ''}`;
    } else {
      const lang = MK.lang();
      const comment = lang !== 'lv' && p.comment_en ? p.comment_en : p.comment;
      const shown = { ...p };
      ['type', 'comment', 'comment_en', 'subtype'].forEach((key) => delete shown[key]);
      if (shown.details) shown.details = String(shown.details).split(', ').map(enumText).join(', ');
      if (shown.severity) shown.severity = enumText(shown.severity);
      const rows = Object.entries(shown).filter(([key, v]) => !PROP_HIDE.test(key) && v !== '' && String(v) !== r.title);
      body = (comment && comment !== r.title ? `<p style="margin:8px 0">${esc(comment)}</p>` : '')
        + (rows.length ? `<table class="rprops">${rows.map(([key, v]) => `<tr><td>${esc(propLabel(key))}</td><td>${esc(v)}</td></tr>`).join('')}</table>` : '');
    }
    pbody.innerHTML = `${state.prev ? backBtn() : ''}<div class="card2">
      <div class="kicker" style="margin-top:8px;color:${k.c}">${k.e} ${MK.t(k.t)}</div>
      <h3>${esc(r.title && !/^[A-Z][A-Za-z]+$/.test(r.title) ? r.title : MK.t(k.t))}</h3>
      ${body}
      <div class="acts"><a class="btn small" href="${navUrl(...centerOf(r.geom))}" target="_blank" rel="noopener">${MK.t('navigate')}</a></div>
      <div class="rsrc">${MK.t('rSource')} · ${whenText(r.fetched_at)}</div></div>`;
    const c = centerOf(r.geom); focus(c);
    expand(true);
  }
  async function renderRoads() {
    state.view = 'roads'; state.sel = null;
    pbody.innerHTML = `<div class="empty">${MK.t('loading')}</div>`;
    const rows = await loadRoads();
    if (state.view !== 'roads') return;
    const count = (k) => rows.filter((r) => r.kind === k).length;
    const iceSt = rows.filter((r) => r.kind === 'weather' && icy(r.props));
    const top = [...rows.filter((r) => ['closed', 'incident', 'winter'].includes(r.kind)), ...iceSt, ...rows.filter((r) => r.kind === 'works')];
    const chips = ['closed', 'works', 'planned', 'detour', 'winter', 'incident', 'weather'].filter((k) => count(k))
      .map((k) => `<span class="rchip" style="--c:${rk2(k).c}">${rk2(k).e} ${MK.t(rk2(k).t)} · ${count(k)}</span>`).join('');
    pbody.innerHTML = `${backBtn()}<div class="lh"><b>${MK.t('roadsH')}</b></div>
      <div class="intro">${rows.length ? MK.t('roadsHint') : MK.t('roadsNone')}</div>
      ${chips ? `<div class="rchips">${chips}</div>` : ''}
      ${iceSt.length ? `<div class="rwarn" style="margin:0 16px 8px">❄ ${fill('rIcyN', { n: iceSt.length })}</div>` : ''}
      ${top.slice(0, 40).map((r, i) => `<button class="item" data-road="${i}"><span class="ic" style="background:${rk2(r.kind).c}">${rk2(r.kind).e}</span>
        <span class="t"><b>${esc(r.title || MK.t(rk2(r.kind).t))}</b><span>${MK.t(rk2(r.kind).t)}${r.kind === 'weather' && r.props && r.props.road_c != null ? ' · ' + temp(r.props.road_c) : ''}</span></span></button>`).join('')}
      <div class="rsrc" style="padding:10px 16px">${MK.t('rSource')}</div>`;
    pbody.onclick = (e) => { const b = e.target.closest('[data-road]'); if (b) { e.stopPropagation(); openRoad(top[+b.dataset.road]); } };
    expand(true);
  }
  const roadsBtn = document.getElementById('roadsBtn');
  if (roadsBtn) {
    roadsBtn.classList.toggle('on', roadsOn);
    roadsBtn.addEventListener('click', () => {
      roadsOn = !roadsOn; store.set('mapRoads', roadsOn ? '1' : '0'); roadsBtn.classList.toggle('on', roadsOn);
      drawRoads();
      if (roadsOn) renderRoads(); else if (state.view === 'roads' || state.view === 'road') renderIntro();
    });
  }
  drawRoads();


  // ------------------------------------------------------------ search
  const q = document.getElementById('q');
  function renderSearch() {
    const text = fold(q.value.trim());
    if (text.length < 2) { renderIntro(); return; }
    state.view = 'search';
    const c = { lat: map.getCenter().lat, lon: map.getCenter().lng };
    const hits = [];
    for (const s of fuel.stations) {
      if (fold(`${s.name} ${s.brand} ${s.address}`).includes(text)) hits.push({ type: 's', id: s.id, o: s, k: KINDS[0], name: stationName(s), d: distKm(c, s) });
    }
    for (const p of places) {
      if (fold(`${p.name} ${p.brand} ${p.address}`).includes(text)) hits.push({ type: 'p', id: p.kind + ':' + p.id, o: p, k: kindOf(p.kind), name: placeName(p), d: distKm(c, p) });
    }
    hits.sort((a, b) => a.d - b.d);
    pbody.innerHTML = `<div class="lh"><b>${MK.t('searchH')}: ${hits.length}</b></div>` +
      (hits.length ? hits.slice(0, 60).map((h) => {
        const p = h.type === 's' ? priceOf(h.o) : null;
        return `<button class="item" data-open="${esc(h.id)}" data-type="${h.type}">
          <span class="ic" style="background:${h.k.c}">${h.k.e}</span>
          <span class="t"><b>${esc(h.name)}</b><span>${esc(h.o.address || '')}</span></span>
          <span class="pr">${p ? pinText(p) : ''}<small>${h.d.toFixed(1)} ${MK.t('away')}</small></span></button>`;
      }).join('') : `<div class="empty">${MK.t('noResults')}</div>`);
    expand(true);
  }
  let qTimer = null;
  q.addEventListener('input', () => { clearTimeout(qTimer); qTimer = setTimeout(renderSearch, 180); });

  // Re-renders the panel after a language, grade or layer change.
  function rerender() {
    if (state.view === 'station' && state.sel) openStation(state.sel, !state.prev);
    else if (state.view === 'place' && state.sel) openPlace(state.sel, !state.prev);
    else if (state.view === 'cheap') renderCheap(false);
    else if (state.view === 'areas') renderAreas();
    else if (state.view === 'roads') renderRoads();
    else if (state.view === 'search') renderSearch();
    else if (state.view === 'suggest') renderSuggest();
    else renderIntro();
  }
  document.addEventListener('mk:lang', () => { drawControls(); drawLegend(); rerender(); });

  // ------------------------------------------------------------ start
  drawControls();
  draw();
  const openS = params.get('s'), openP = params.get('p');
  if (openS && fuel.byId.get(openS)) openStation(fuel.byId.get(openS), true);
  else if (openP && places.find((x) => x.kind + ':' + x.id === openP)) {
    const p = places.find((x) => x.kind + ':' + x.id === openP);
    if (!state.layers.has(p.kind)) { state.layers.add(p.kind); drawControls(); draw(); }
    openPlace(p, true);
  } else renderIntro();
})();
