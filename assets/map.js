// MYKARR web map: the same stations, places and prices as the app's Map tab,
// view only. Reporting and confirming prices stays in the app.
(async function () {
  // A MapTiler key for this website (allowed origin app-mykarr.github.io).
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
  function draw() {
    computeBands();
    cluster.clearLayers();
    markers.clear();
    const list = [];
    if (state.layers.has('fuel')) {
      for (const s of fuel.stations) {
        const p = priceOf(s);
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
    for (const p of places) {
      if (!state.layers.has(p.kind)) continue;
      const k = kindOf(p.kind);
      const m = L.marker([p.lat, p.lon], { icon: L.divIcon({ className: '', iconSize: [26, 26], html: `<div class="dotpin" style="background:${k.c}">${k.e}</div>` }), keyboard: false });
      m.on('click', () => openPlace(p, true));
      markers.set(p.kind + ':' + p.id, m); list.push(m);
    }
    cluster.addLayers(list);
    drawLegend();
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
  const expand = (open) => {
    panel.classList.toggle('min', !open);
    panel.classList.toggle('card', open && (state.view === 'station' || state.view === 'place'));
  };
  document.getElementById('grab').addEventListener('click', () => panel.classList.toggle('min'));
  if (narrow()) expand(false);

  const promo = () => `<div class="promo"><b>${MK.t('promoH')}</b>${MK.t('promoP')}<br><a href="/#install">${MK.t('promoA')}</a></div>`;

  function renderIntro() {
    state.view = 'intro';
    pbody.innerHTML = `<div class="intro">${pricesOk ? MK.t('introTxt') : MK.t('pricesFailed')}</div>${promo()}`;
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
          <div><div class="v${MK.isGuess(p) ? ' guess' : ''}">${MK.isGuess(p) ? '~' : ''}${fmt(p.price)} <small class="muted" style="font-size:13px">€/l</small></div><div class="s">${sourceLine(s, p)}</div></div></div>`).join('')
      : `<div class="empty" style="padding:6px 0">${MK.t('noPrices')}</div>`;
    pbody.innerHTML = `${backBtn()}<div class="card2">
      <h3>${esc(stationName(s))}</h3>
      <div class="addr">${esc(s.address || '')}${s.brand && s.name && s.brand !== s.name ? ' · ' + esc(s.brand) : ''}</div>
      ${s.hours ? `<div class="hrs">🕒 ${esc(s.hours)}</div>` : ''}
      <div class="prices">${prices}</div>
      <div class="acts"><a class="btn small" href="${navUrl(s.lat, s.lon)}" target="_blank" rel="noopener">${MK.t('navigate')}</a></div>
    </div>${promo()}`;
    focus([s.lat, s.lon]);
    history.replaceState(null, '', '?s=' + encodeURIComponent(s.id));
    draw();
    expand(true);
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
    </div>`;
    focus([p.lat, p.lon]);
    history.replaceState(null, '', '?p=' + encodeURIComponent(p.kind + ':' + p.id));
    expand(true);
  }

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
    if (e.target.closest('[data-back]')) { const v = state.prev; state.prev = null; state.sel = null; history.replaceState(null, '', location.pathname); draw(); v === 'cheap' ? renderCheap() : v === 'search' ? renderSearch() : renderIntro(); return; }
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
      <select id="km">${kms.map((k) => `<option value="${k}"${k === state.km ? ' selected' : ''}>${k} ${MK.t('away')}</option>`).join('')}</select></div>${note}` +
      (rows.length ? rows.slice(0, 40).map(({ s, p, d }) => `<button class="item" data-open="${esc(s.id)}" data-type="s">
        <span class="ic" style="background:${MK.isGuess(p) ? 'var(--line)' : priceColor(Number(p.price))}">⛽</span>
        <span class="t"><b>${esc(stationName(s))}</b><span>${esc(s.address || '')}</span></span>
        <span class="pr">${pinText(p)}<small>${d.toFixed(1)} ${MK.t('away')}</small></span></button>`).join('')
        : `<div class="empty">${MK.t('noneNear')}</div>`);
    document.getElementById('km').addEventListener('change', (e) => { state.km = Number(e.target.value); store.set('mapKm', state.km); renderCheap(false); });
    if (rows.length) {
      const b = L.latLngBounds(rows.slice(0, 15).map((r) => [r.s.lat, r.s.lon]));
      if (state.me) b.extend([state.me.lat, state.me.lon]);
      map.fitBounds(b, { paddingTopLeft: narrow() ? [20, 20] : [420, 40], paddingBottomRight: narrow() ? [20, map.getSize().y * 0.55] : [40, 40], maxZoom: 14 });
    }
    expand(true);
  }
  document.getElementById('cheapBtn').addEventListener('click', () => renderCheap(true));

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
    else if (state.view === 'search') renderSearch();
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
