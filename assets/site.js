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
    lv: { home: 'Sākums', map: 'Karte', testers: 'Testētājiem', fb: 'Atsauksmes', priv: 'Privātuma politika', terms: 'Lietošanas noteikumi', del: 'Konta dzēšana', theme: 'Tumšs / gaišs', me: 'Mans profils', signIn: 'Pieslēgties', join: 'Pievienoties', garage: 'Garāža' },
    en: { home: 'Home', map: 'Map', testers: 'For testers', fb: 'Feedback', priv: 'Privacy Policy', terms: 'Terms of Service', del: 'Delete account', theme: 'Dark / light', me: 'My profile', signIn: 'Sign in', join: 'Join beta', garage: 'Garage' },
    ru: { home: 'Главная', map: 'Карта', testers: 'Тестерам', fb: 'Отзывы', priv: 'Политика конфиденциальности', terms: 'Условия использования', del: 'Удаление аккаунта', theme: 'Тёмная / светлая', me: 'Мой профиль', signIn: 'Войти', join: 'В бета-тест', garage: 'Гараж' },
  };
  MK.applyShell = (l) => {
    const d = MK.shellT[l] || MK.shellT.lv;
    document.querySelectorAll('[data-s]').forEach((e) => { if (d[e.dataset.s]) e.textContent = d[e.dataset.s]; });
    document.querySelectorAll('[data-theme-toggle]').forEach((e) => { e.title = d.theme; e.setAttribute('aria-label', d.theme); });
    document.querySelectorAll('[data-joinbtn]').forEach((e) => { e.textContent = d.join; });
    document.querySelectorAll('[data-account]').forEach((e) => { const t = MK.signedIn() ? d.me : d.signIn; e.title = t; e.setAttribute('aria-label', t); });
    document.querySelectorAll('.langs button').forEach((b) => b.classList.toggle('on', b.dataset.set === l));
  };
  document.addEventListener('mk:lang', (e) => MK.applyShell(e.detail));

  // ---- account button in the header: opens the web profile (profile.html)
  MK.signedIn = () => { try { return !!localStorage.getItem('sb-agnolfwvnnorbohlezsb-auth-token'); } catch (e) { return false; } };
  function addAccountButton() {
    const toggle = document.querySelector('.top .in [data-theme-toggle]');
    if (!toggle || document.querySelector('[data-account]')) return;
    const a = document.createElement('a');
    a.className = 'iconbtn' + (MK.signedIn() ? ' on' : '');
    a.href = 'profile';
    a.dataset.account = '';
    a.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>';
    toggle.parentNode.insertBefore(a, toggle);
    // "Garage" in the menu once signed in (garage.html, view only)
    const nav = document.querySelector('.top .nav');
    if (nav && MK.signedIn() && !nav.querySelector('[data-s="garage"]')) {
      const g = document.createElement('a');
      g.href = 'garage'; g.dataset.s = 'garage'; g.textContent = 'Garāža';
      if (/\/garage(\.html)?$/.test(location.pathname)) g.className = 'on';
      const mapLink = nav.querySelector('[data-s="map"]');
      nav.insertBefore(g, mapLink ? mapLink.nextSibling : null);
    }
    // "Join beta": always one click away (not on the join page itself)
    if (!/\/(join|admin)(\.html)?$/.test(location.pathname)) {
      const j = document.createElement('a');
      j.className = 'joinbtn';
      j.href = 'join';
      j.dataset.joinbtn = '';
      j.textContent = 'Pievienoties';
      const anchor = document.querySelector('.top .in .social') || a;
      anchor.parentNode.insertBefore(j, anchor);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    addAccountButton();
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
