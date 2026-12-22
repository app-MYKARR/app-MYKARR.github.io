// MYKARR website: theme (dark by default), language (LV by default) and
// scroll reveal, shared by the home page and the map.
(function () {
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  window.MK = window.MK || {};
  MK.store = store;

  // ---- theme
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    document.querySelectorAll('[data-theme-icon]').forEach((el) => {
      el.innerHTML = t === 'dark'
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>';
    });
    document.dispatchEvent(new CustomEvent('mk:theme', { detail: t }));
  }
  MK.theme = () => document.documentElement.dataset.theme || 'dark';
  applyTheme(store.get('theme') || 'dark');
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-theme-toggle]');
    if (!b) return;
    const next = MK.theme() === 'dark' ? 'light' : 'dark';
    store.set('theme', next);
    applyTheme(next);
  });

  // ---- language: each page sets MK.texts = { en: {...}, ru: {...} };
  // Latvian is what is written in the page itself.
  let lv = null;
  MK.lang = () => document.documentElement.lang || 'lv';
  MK.t = (key) => {
    const l = MK.lang();
    return (l !== 'lv' && MK.texts && MK.texts[l] && MK.texts[l][key]) ||
      (lv && lv[key]) || (MK.texts && MK.texts.lvExtra && MK.texts.lvExtra[key]) || key;
  };
  MK.setLang = (l) => {
    if (!lv) {
      lv = {};
      document.querySelectorAll('[data-t]').forEach((e) => (lv[e.dataset.t] = e.innerHTML));
      document.querySelectorAll('[data-tp]').forEach((e) => (lv['ph:' + e.dataset.tp] = e.placeholder));
    }
    const d = (MK.texts && MK.texts[l]) || {};
    document.querySelectorAll('[data-t]').forEach((e) => {
      const v = l === 'lv' ? lv[e.dataset.t] : d[e.dataset.t];
      if (v != null) e.innerHTML = v;
    });
    document.querySelectorAll('[data-tp]').forEach((e) => {
      const v = l === 'lv' ? lv['ph:' + e.dataset.tp] : d['ph:' + e.dataset.tp];
      if (v != null) e.placeholder = v;
    });
    document.querySelectorAll('[data-img]').forEach((i) => {
      i.src = 'img/' + i.dataset.img + '_' + (l === 'en' ? 'en' : 'lv') + '.jpg';
    });
    document.documentElement.lang = l;
    document.querySelectorAll('.langs button').forEach((b) => b.classList.toggle('on', b.dataset.set === l));
    store.set('lang', l);
    document.dispatchEvent(new CustomEvent('mk:lang', { detail: l }));
  };
  // Pages with their own translations (privacy, terms, feedback…) mark the
  // body with data-own-lang and only use MK.applyShell for the header/footer.
  const ownLang = () => document.body && document.body.hasAttribute('data-own-lang');
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.langs button');
    if (b && !ownLang()) MK.setLang(b.dataset.set);
  });

  // ---- header and footer texts shared by every page (data-s="key")
  MK.shellT = {
    lv: { home: 'Sākums', map: 'Karte', testers: 'Testētājiem', fb: 'Atsauksmes', priv: 'Privātuma politika', terms: 'Lietošanas noteikumi', del: 'Konta dzēšana', theme: 'Tumšs / gaišs', me: 'Mans profils', signIn: 'Pieslēgties', join: 'Beta', garage: 'Garāža', profile: 'Profils', lang: 'Valoda', menu: 'Izvēlne', close: 'Aizvērt' },
    en: { home: 'Home', map: 'Map', testers: 'For testers', fb: 'Feedback', priv: 'Privacy Policy', terms: 'Terms of Service', del: 'Delete account', theme: 'Dark / light', me: 'My profile', signIn: 'Sign in', join: 'Beta', garage: 'Garage', profile: 'Profile', lang: 'Language', menu: 'Menu', close: 'Close' },
    ru: { home: 'Главная', map: 'Карта', testers: 'Тестерам', fb: 'Отзывы', priv: 'Политика конфиденциальности', terms: 'Условия использования', del: 'Удаление аккаунта', theme: 'Тёмная / светлая', me: 'Мой профиль', signIn: 'Войти', join: 'Бета', garage: 'Гараж', profile: 'Профиль', lang: 'Язык', menu: 'Меню', close: 'Закрыть' },
  };
  MK.applyShell = (l) => {
    const d = MK.shellT[l] || MK.shellT.lv;
    document.querySelectorAll('[data-s]').forEach((e) => { if (d[e.dataset.s]) e.textContent = d[e.dataset.s]; });
    document.querySelectorAll('[data-theme-toggle]').forEach((e) => { e.title = d.theme; e.setAttribute('aria-label', d.theme); });
    document.querySelectorAll('[data-joinbtn]').forEach((e) => { e.textContent = d.join; });
    document.querySelectorAll('[data-account],[data-account-copy]').forEach((e) => { const t = MK.signedIn() ? d.profile : d.signIn; const l = e.querySelector('span'); if (l) l.textContent = t; e.title = MK.signedIn() ? d.me : d.signIn; });
    document.querySelectorAll('.langcur').forEach((e) => { e.title = d.lang; });
    document.querySelectorAll('[data-menu-open]').forEach((e) => { e.title = d.menu; e.setAttribute('aria-label', d.menu); });
    document.querySelectorAll('[data-menu-close]').forEach((e) => { e.title = d.close; e.setAttribute('aria-label', d.close); });
    document.querySelectorAll('.langs button').forEach((b) => b.classList.toggle('on', b.dataset.set === l));
  };
  document.addEventListener('mk:lang', (e) => MK.applyShell(e.detail));

  // ---- account button in the header: opens the web profile (profile.html)
  MK.signedIn = () => { try { return !!localStorage.getItem('sb-agnolfwvnnorbohlezsb-auth-token'); } catch (e) { return false; } };
  // ---- header: "Sign in" / "Profile" button (profile.html) and "Garage" in the menu once signed in
  const PERSON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>';
  function addAccountButton() {
    const toggle = document.querySelector('.top .in [data-theme-toggle]');
    if (!toggle || document.querySelector('[data-account]')) return;
    if (/\/admin(\.html)?$/.test(location.pathname)) return;
    const a = document.createElement('a');
    a.className = 'acctbtn' + (MK.signedIn() ? ' on' : '') + (/\/profile(\.html)?$/.test(location.pathname) ? ' here' : '');
    a.href = 'profile';
    a.dataset.account = '';
    a.innerHTML = PERSON + '<span>' + (MK.signedIn() ? 'Profils' : 'Pieslēgties') + '</span>';
    const anchor = document.querySelector('.top .in .social') || toggle;
    anchor.parentNode.insertBefore(a, anchor);
    const nav = document.querySelector('.top .nav');
    if (nav && MK.signedIn() && !nav.querySelector('[data-s="garage"]')) {
      const g = document.createElement('a');
      g.href = 'garage'; g.dataset.s = 'garage'; g.textContent = 'Garāža';
      if (/\/garage(\.html)?$/.test(location.pathname)) g.className = 'on';
      const mapLink = nav.querySelector('[data-s="map"]');
      nav.insertBefore(g, mapLink ? mapLink.nextSibling : null);
    }
  }

  // ---- phone menu: ☰ opens a panel with MYKARR on top and every menu item under it
  function setupDrawer() {
    const inner = document.querySelector('.top .in'), nav = document.querySelector('.top .nav');
    if (!inner || !nav || document.querySelector('.mnav')) return;
    const btn = document.createElement('button');
    btn.className = 'iconbtn menubtn'; btn.type = 'button'; btn.dataset.menuOpen = '';
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
    inner.insertBefore(btn, inner.firstChild);
    const dr = document.createElement('div');
    dr.className = 'mnav'; dr.setAttribute('role', 'dialog'); dr.setAttribute('aria-modal', 'true');
    const links = [...nav.querySelectorAll('a')].map((a) => a.cloneNode(true));
    const acct = document.querySelector('[data-account]');
    const extra = [['testeri', 'testers', 'Testētājiem']];
    const social = [...document.querySelectorAll('.top .social a')].map((a) => { const c = a.cloneNode(true); c.className = 'dsocial'; c.insertAdjacentHTML('beforeend', '<span>' + (c.getAttribute('aria-label') || '') + '</span>'); return c; });
    dr.innerHTML = '<div class="mnav-panel"><div class="mnav-head"><a class="logo" href="/" aria-label="MYKARR">MY<span>KARR</span></a><button class="iconbtn" type="button" data-menu-close><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><nav class="mnav-nav"></nav><div class="mnav-foot"></div></div>';
    const dn = dr.querySelector('.mnav-nav'), df = dr.querySelector('.mnav-foot');
    links.forEach((a) => dn.appendChild(a));
    extra.forEach(([href, key, text]) => { if (dn.querySelector('[href="' + href + '"]')) return; const a = document.createElement('a'); a.href = href; a.dataset.s = key; a.textContent = text; if (location.pathname.replace(/\.html$/, '').endsWith('/' + href)) a.className = 'on'; dn.appendChild(a); });
    if (acct) { const a = acct.cloneNode(true); a.removeAttribute('data-account'); a.dataset.accountCopy = ''; a.className = 'acctbtn wide' + (acct.classList.contains('here') ? ' here' : ''); df.appendChild(a); }
    if (social.length) { const row = document.createElement('div'); row.className = 'mnav-social'; social.forEach((c) => row.appendChild(c)); df.appendChild(row); }
    document.body.appendChild(dr);
    const open = (v) => { dr.classList.toggle('open', v); document.documentElement.classList.toggle('mnav-on', v); btn.setAttribute('aria-expanded', v); if (v) dr.querySelector('[data-menu-close]').focus(); };
    btn.addEventListener('click', () => open(true));
    dr.addEventListener('click', (e) => { if (e.target === dr || e.target.closest('[data-menu-close]') || e.target.closest('a')) open(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dr.classList.contains('open')) { open(false); btn.focus(); } });
    addEventListener('resize', () => { if (innerWidth > 760) open(false); });
  }

  // ---- language picker: the current flag; tap it for the others
  const FLAG = {
    lv: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#9e3039"/><rect y="8" width="30" height="4" fill="#fff"/></svg>',
    en: '<svg viewBox="0 0 60 40"><clipPath id="fgb"><rect width="60" height="40"/></clipPath><g clip-path="url(#fgb)"><rect width="60" height="40" fill="#012169"/><path d="M0 0l60 40M60 0L0 40" stroke="#fff" stroke-width="8"/><path d="M0 0l60 40M60 0L0 40" stroke="#c8102e" stroke-width="3"/><path d="M30 0v40M0 20h60" stroke="#fff" stroke-width="12"/><path d="M30 0v40M0 20h60" stroke="#c8102e" stroke-width="7"/></g></svg>',
    ru: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#fff"/><rect y="6.67" width="30" height="6.67" fill="#0039a6"/><rect y="13.33" width="30" height="6.67" fill="#d52b1e"/></svg>',
  };
  function setupLangs() {
    document.querySelectorAll('.langs').forEach((box) => {
      const cur = box.querySelector('.langcur'), menu = box.querySelector('.langmenu');
      if (!cur || !menu || box.dataset.ready) return;
      box.dataset.ready = '1';
      menu.querySelectorAll('button[data-set]').forEach((b) => { if (!b.querySelector('svg')) b.insertAdjacentHTML('afterbegin', '<i class="flag">' + FLAG[b.dataset.set] + '</i>'); });
      const show = () => {
        const on = menu.querySelector('button.on') || menu.querySelector('button[data-set="' + (store.get('lang') || 'lv') + '"]') || menu.querySelector('button');
        cur.innerHTML = '<i class="flag">' + FLAG[on.dataset.set] + '</i><svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>';
        menu.querySelectorAll('button').forEach((b) => b.style.display = b === on ? 'none' : '');
      };
      const open = (v) => { box.classList.toggle('open', v); cur.setAttribute('aria-expanded', v); };
      cur.addEventListener('click', (e) => { e.stopPropagation(); open(!box.classList.contains('open')); });
      cur.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(!box.classList.contains('open')); } });
      menu.addEventListener('click', () => setTimeout(() => { open(false); show(); }, 0));
      document.addEventListener('click', (e) => { if (!box.contains(e.target)) open(false); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false); });
      // pages set the language themselves too: follow the "on" button
      new MutationObserver(show).observe(menu, { subtree: true, attributes: true, attributeFilter: ['class'] });
      show();
    });
  }

  // ---- visitor counter (supabase/site_visits.sql): one call per page open, no cookies;
  // the server keeps only a daily fingerprint, never the IP address. Not on the admin page or local copies.
  function countVisit() {
    try {
      if (!/^https:$/.test(location.protocol) || /localhost|127\.0\.0\.1/.test(location.hostname)) return;
      if (navigator.webdriver) return;
      let page = location.pathname.replace(/\/+$/, '').split('/').pop().replace(/\.html$/, '').toLowerCase() || 'home';
      if (page === 'index') page = 'home';
      if (page === 'admin') return;
      const code = new URLSearchParams(location.search).get('ref');
      fetch(MK.supabaseUrl + '/rest/v1/rpc/track_visit', {
        method: 'POST', keepalive: true,
        headers: { apikey: MK.supabaseKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_page: page, p_ref: document.referrer || null, p_code: code || null,
          p_lang: store.get('lang') || 'lv', p_mobile: matchMedia('(max-width: 760px)').matches }),
      }).catch(() => {});
    } catch (_) {}
  }

  document.addEventListener('DOMContentLoaded', () => {
    countVisit();
    addAccountButton();
    setupDrawer();
    setupLangs();
    if (ownLang()) MK.applyShell(MK.lang());
    else MK.setLang(store.get('lang') || 'lv');
    // reveal on scroll
    const els = document.querySelectorAll('.rv');
    if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    }), { threshold: 0.12 });
    els.forEach((e) => io.observe(e));
  });

  // ---- data from MYKARR's server (public, read-only: the same prices as the app)
  MK.supabaseUrl = 'https://agnolfwvnnorbohlezsb.supabase.co';
  MK.supabaseKey = 'sb_publishable_1kN7uvTMbgABmdAJWdvmJQ_8q-etzTK';
  MK.rpc = async (name, params) => {
    const r = await fetch(MK.supabaseUrl + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: MK.supabaseKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(params || {}),
    });
    if (!r.ok) throw new Error(name + ' ' + r.status);
    return r.json();
  };

  // ---- fuel grades, as in the app (lib/data/fuel_grades.dart)
  MK.grades = ['95', '98', '100', 'diesel', 'diesel_plus', 'lpg'];
  MK.gradeLabel = (g) => ({
    lv: { diesel: 'DD', diesel_plus: 'DD+', lpg: 'Gāze' },
    en: { diesel: 'Diesel', diesel_plus: 'Diesel+', lpg: 'LPG' },
    ru: { diesel: 'ДТ', diesel_plus: 'ДТ+', lpg: 'Газ' },
  }[MK.lang()] || {})[g] || g;
  MK.gradeColor = (g) => ({ '95': '#2BB673', '98': '#3B8EEA', '100': '#D0569A', diesel: '#E0A030', diesel_plus: '#E07A30', lpg: '#8E7CF0' })[g] || '#888';

  // Loads the station list and the latest prices; shared by home and map.
  MK.loadFuel = async () => {
    const [stations, prices] = await Promise.all([
      fetch('data/fuel_stations_lv.json').then((r) => r.json()),
      MK.rpc('latest_fuel_prices').catch(() => []),
    ]);
    const byId = new Map(stations.map((s) => [s.id, s]));
    const priced = {}; // station id -> grade -> price row
    for (const p of prices) {
      (priced[p.station_id] = priced[p.station_id] || {})[p.grade] = p;
    }
    return { stations, byId, priced };
  };
  // Estimates and "last confirmed" prices are guesses: shown faded, not compared.
  MK.isGuess = (p) => p.source === 'estimate' || p.source === 'last_confirmed';
})();
