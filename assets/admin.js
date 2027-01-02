// MYKARR web admin: everything the app's admin panel has (lib/screens/admin_*.dart),
// on the same server functions (supabase/admin.sql), so both always agree.
// Tabs: Stats, Car data, News, People, Prices, Places, Ratings, Chains, Feedback (+ Testers in admin.html).
(function () {
  const ADM = (window.ADM = window.ADM || {});
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const toast = (t) => ADM.toast(t);

  async function rpc(name, params) {
    const { data, error } = await ADM.sb.rpc(name, params || {});
    if (error) throw new Error(error.message);
    return data;
  }
  const errText = (e) => {
    const t = String(e && e.message || e);
    if (t.includes('not_admin')) return 'Your account type can\'t do this.';
    if (t.includes('admin_only')) return 'Only the admin can give or take types with admin powers.';
    if (t.includes('not_yourself')) return 'You can\'t give yourself a type.';
    if (t.includes('place_needed')) return 'Pick their place.';
    if (t.includes('built_in')) return 'Built-in types can be edited but not deleted.';
    if (t.includes('expires_in_past')) return 'The end date must be in the future.';
    if (t.includes('is_admin')) return 'Admin accounts can only be changed in Supabase.';
    if (t.includes('own_report')) return 'That\'s your own price: it\'s confirmed already.';
    if (t.includes('already_confirmed')) return 'You\'ve confirmed it already.';
    if (t.includes('admin_game_overview') || t.includes('admin_save_game_event')) return 'Run supabase/game.sql in Supabase first.';
    if (t.includes('rules_from_past')) return 'Rules can only start now or later.';
    if (t.includes('bad_levels')) return 'Each level needs more points than the one before.';
    if (t.includes('too_old')) return 'Too old to confirm: only prices from the last 24 hours. Use “Set a price” for today\'s price.';
    if (t.includes('admin_confirm_report') || t.includes('admin_my_confirmations')) return 'Run supabase/admin_confirm_price.sql in Supabase first.';
    return 'Error: ' + t;
  };
  async function act(fn, done) {
    try { const r = await fn(); if (done) toast(done); return r ?? true; } catch (e) { toast(errText(e)); return false; }
  }

  // ---- dates (Riga time)
  const TZ = 'Europe/Riga';
  const dayKey = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ });
  const hm = (d) => new Date(d).toLocaleTimeString('lv-LV', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  const day = (d) => d ? new Date(d).toLocaleDateString('lv-LV', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
  function when(d) {
    if (!d) return '—';
    const k = dayKey(d), today = dayKey(Date.now()), yest = dayKey(Date.now() - 864e5);
    if (k === today) return 'today ' + hm(d);
    if (k === yest) return 'yesterday ' + hm(d);
    return day(d) + ' ' + hm(d);
  }

  // ---- names for station and place ids (same lists as the website map)
  const KIND = { fuel: 'Fuel station', car_wash: 'Car wash', ev_charger: 'EV charger', car_repair: 'Repair shop', car_parts: 'Parts shop', tyres: 'Tyre shop' };
  const KINDS = Object.keys(KIND);
  let names = null;
  async function loadNames(force) {
    if (names && !force) return names;
    const [st, pl, approved, closed, edits] = await Promise.all([
      fetch('data/fuel_stations_lv.json').then((r) => r.json()).catch(() => []),
      fetch('data/map_places_lv.json').then((r) => r.json()).catch(() => []),
      MK.rpc('approved_places').catch(() => []),
      MK.rpc('closed_places').catch(() => []),
      MK.rpc('place_edits').catch(() => []),
    ]);
    const all = new Map(); // "kind:id" -> place (current) with ._orig
    st.forEach((s) => all.set('fuel:' + s.id, { ...s, kind: 'fuel' }));
    pl.forEach((p) => all.set(p.kind + ':' + p.id, { ...p }));
    approved.forEach((a) => { if (!all.has(a.kind + ':' + a.id)) all.set(a.kind + ':' + a.id, { ...a }); });
    const gone = new Set(closed.map((c) => c.kind + ':' + c.id));
    for (const p of all.values()) p._orig = { lat: p.lat, lon: p.lon };
    for (const e of edits) {
      const p = all.get(e.kind + ':' + e.id); if (!p) continue;
      for (const k of ['name', 'brand', 'address', 'hours', 'phone', 'website', 'lat', 'lon']) if (e[k] != null) p[k] = e[k];
      p._edited = e.edited_at;
    }
    gone.forEach((k) => { const p = all.get(k); if (p) p._closed = true; });
    names = {
      all,
      get: (kind, id) => all.get(kind + ':' + id),
      title: (p, kind) => p ? (p.name || p.brand || KIND[kind || p.kind]) : null,
      station(id) {
        const s = all.get('fuel:' + id); if (!s) return id;
        const town = (s.address || '').split(',').pop().trim();
        return (s.name || s.brand || 'Fuel station') + (town && town !== s.address ? ' · ' + town : '');
      },
      place(kind, id) {
        if (kind === 'fuel') return this.station(id);
        const p = all.get(kind + ':' + id); if (!p) return KIND[kind] + ' ' + id;
        return (p.name || p.brand || KIND[kind]) + (p.address ? ' · ' + p.address : '');
      },
    };
    return names;
  }
  const gradeChip = (g) => `<span class="grade" style="background:${MK.gradeColor(g)}">${esc({ diesel: 'DD', diesel_plus: 'DD+', lpg: 'LPG' }[g] || g)}</span>`;
  const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
  const tagText = (t) => t.replace(/_/g, ' ');
  const who = (r) => r.nickname ? r.nickname + (r.email ? ' · ' + r.email : '') : (r.email || '?');

  // ---- modal helpers (one shared modal)
  const modal = { el: $('admModal'), card: $('admModalCard') };
  function openModal(html, onReady) {
    modal.card.innerHTML = html;
    modal.el.classList.add('show');
    modal.card.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeModal));
    if (onReady) onReady(modal.card);
    const f = modal.card.querySelector('[autofocus]'); if (f) f.focus();
  }
  function closeModal() { modal.el.classList.remove('show'); modal.card.innerHTML = ''; }
  modal.el.addEventListener('mousedown', (e) => { if (e.target === modal.el) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (modal.el.classList.contains('show')) closeModal(); else closeDrawer(); } });

  /// Asks for an optional reason. Resolves with the text, or null when cancelled.
  function askReason(title, action, danger) {
    return new Promise((done) => {
      openModal(`<div class="f"><h2 style="margin:0;font-size:20px">${esc(title)}</h2>
        <label>Reason (optional, only admins see it)</label><input type="text" id="rsn" maxlength="200" autofocus>
        <div class="row" style="margin-top:14px"><button class="${danger ? 'btn1' : 'btn1'}" id="rsnOk">${esc(action)}</button><button class="btn2" data-close>Cancel</button></div></div>`, (c) => {
        let answered = false;
        const ok = () => { answered = true; const v = c.querySelector('#rsn').value; closeModal(); done(v); };
        c.querySelector('#rsnOk').onclick = ok;
        c.querySelector('#rsn').onkeydown = (e) => { if (e.key === 'Enter') ok(); };
        c.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { if (!answered) done(null); }));
      });
    });
  }
  function confirmBox(text, okLabel) {
    return new Promise((done) => {
      openModal(`<p style="margin:0 0 14px;font-size:17px">${esc(text)}</p>
        <div class="row"><button class="btn1" id="cOk">${esc(okLabel || 'OK')}</button><button class="btn2" data-close>Cancel</button></div>`, (c) => {
        c.querySelector('#cOk').onclick = () => { closeModal(); done(true); };
        c.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => done(false)));
      });
    });
  }

  // ---- tabs
  const loaders = {};
  const loaded = new Set();
  let current = null;
  function openTab(name) {
    if (!$('tab-' + name)) name = 'stats';
    current = name;
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.id === 'tab-' + name));
    if (history.replaceState) history.replaceState(null, '', '#' + name);
    if (loaders[name] && !loaded.has(name)) { loaded.add(name); loaders[name](); }
  }
  $('tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) openTab(b.dataset.tab); });
  // phones: every table scrolls sideways inside its own box, so the page itself never gets wider than the screen
  function wrapScrollTables(root) {
    root.querySelectorAll('table').forEach((t) => {
      if (t.parentElement && t.parentElement.classList.contains('tscroll')) return;
      const w = document.createElement('div'); w.className = 'tscroll'; t.parentNode.insertBefore(w, t); w.appendChild(t);
    });
  }
  let wrapQueued = false;
  new MutationObserver(() => { if (wrapQueued) return; wrapQueued = true; requestAnimationFrame(() => { wrapQueued = false; wrapScrollTables(document.body); }); })
    .observe(document.body, { childList: true, subtree: true });
  wrapScrollTables(document.body);
  // on a phone the menu is one sideways row: keep the open tab in view
  const showTabBtn = () => { const b = document.querySelector('#tabs button.on'); if (b && window.innerWidth <= 900) b.scrollIntoView({ block: 'nearest', inline: 'center' }); };
  $('tabs').addEventListener('click', () => setTimeout(showTabBtn, 0));
  setTimeout(showTabBtn, 300);
  $('reloadAll').addEventListener('click', () => {
    names = null; loaded.clear(); pState.rows = null; overview();
    if (current === 'testers') ADM.reloadTesters(); else openTab(current);
  });

  async function overview() {
    try {
      const o = (await rpc('admin_overview'))[0] || {};
      $('cPlaces').textContent = o.pending_places || '';
      $('cFeedback').textContent = o.new_feedback || '';
    } catch (_) { /* tabs show errors */ }
  }

  const loading = (el) => { el.innerHTML = '<div class="loading">Loading…</div>'; };
  const failed = (el, e) => { el.innerHTML = '<div class="none err">' + esc(errText(e)) + '</div>'; };

  // =================================================================== ✉ EMAILS (supabase/email_campaigns.sql + Edge Function send-campaign)
  // Campaigns to the tester sign-up list. Every email has its own unsubscribe link; unsubscribed people are never mailed.
  // Consent: sign-ups agreed to emails about the test → 'play' / 'iphone' / 'all_testers' may only get test news.
  // Anything else (general news, offers) only to 'newsletter' (ticked the separate box on the join page).
  const EM_STORE = 'https://play.google.com/store/apps/details?id=com.mykarr.app';
  const EM_MAP = 'https://mykarr.app/map';
  const EM_FEED = 'https://mykarr.app/feedback';
  const EM_AUD = {
    play: ['🤖 Android testers in Play', 'Everyone added in Play Console. Test news only.'],
    iphone: ['🍎 iPhone waiting list', 'People waiting for the iPhone version. News about the iPhone test only.'],
    all_testers: ['🧪 Everyone who signed up', 'Android + iPhone. Test news only.'],
    newsletter: ['📰 Newsletter', 'Only people who ticked "send me MYKARR news" on the join page. Any news.'],
  };
  const EM_FOOT = {
    lv: { h: 'Tu saņem šo e-pastu, jo pieteicies MYKARR testam vietnē mykarr.app.', u: 'Atrakstīties no e-pastiem' },
    en: { h: 'You\'re getting this because you signed up to test MYKARR at mykarr.app.', u: 'Unsubscribe' },
    ru: { h: 'Ты получил это письмо, потому что записался в тест MYKARR на mykarr.app.', u: 'Отписаться от писем' },
  };
  const EM_TPL = {
    update: { name: '📰 New version', aud: 'play', mails: {
      lv: { su: 'MYKARR 1.1.2: skauta punkti, ceļi un vēl 🚗', body:
'Jauna versija!\n\nSveiki! MYKARR Google Play tikko saņēma lielu atjauninājumu. Lūk, kas jauns:\n\n' +
'🎮 Skauta punkti: par katru apstiprinātu cenu, 👍 un novērtētu vietu krāj punktus un kāp līmeņos. Pasākumu laikā punkti ir dubulti!\n' +
'🗺 Lētākie rajoni: attālinot karti, redzi, kur degviela ir lētāka\n' +
'🚧 Ceļi un laikapstākļi: slēgti ceļi, remonti un apledojums kartē\n' +
'📈 Cenu vēsture: katrai DUS 30 dienu grafiks\n' +
'📍 Zilais punkts kartē seko tev braucot\n' +
'🔔 Paziņojumi: cenu kritumi tavās DUS, apledojuši ceļi, auto ielūgumi (katru var ieslēgt vai izslēgt)\n' +
'🏅 Katra nozīmīte tagad atnāk ar skaistu paziņojumu\n\n' +
'1. Atjauno MYKARR Google Play:\n' + EM_STORE + '\n\n' +
'! Viens lūgums: neizdzēs lietotni vēl dažas dienas. Google prasa, lai testētāji paliek 14 dienas, pirms MYKARR drīkst iznākt visiem.\n\n' +
'Kas strādā, kas ne? Raksti man: ' + EM_FEED + '\n\nPaldies, ka testē!\nRalfs, MYKARR' },
      en: { su: 'MYKARR 1.1.2: scout points, roads and more 🚗', body:
'A new version!\n\nHi! MYKARR on Google Play just got a big update. Here\'s what\'s new:\n\n' +
'🎮 Scout points: every confirmed price, 👍 and rated place earns points and levels. During events the points are doubled!\n' +
'🗺 Cheapest areas: zoom the map out to see where fuel is cheaper\n' +
'🚧 Roads and weather: closed roads, roadworks and icy roads on the map\n' +
'📈 Price history: a 30-day chart for every station\n' +
'📍 The blue dot on the map now follows you as you drive\n' +
'🔔 Notifications: price drops at your stations, icy roads, car invites (each one can be switched on or off)\n' +
'🏅 Every badge now arrives with a proper celebration\n\n' +
'1. Update MYKARR on Google Play:\n' + EM_STORE + '\n\n' +
'! One favour: please keep the app a few more days. Google needs testers to stay for 14 days before MYKARR can be released to everyone.\n\n' +
'What works, what doesn\'t? Tell me: ' + EM_FEED + '\n\nThanks for testing!\nRalfs, MYKARR' },
      ru: { su: 'MYKARR 1.1.2: очки скаута, дороги и не только 🚗', body:
'Новая версия!\n\nПривет! MYKARR в Google Play только что получил большое обновление. Что нового:\n\n' +
'🎮 Очки скаута: за каждую подтверждённую цену, 👍 и оценённое место копишь очки и уровни. Во время событий очки удваиваются!\n' +
'🗺 Дешёвые районы: отдали карту и увидишь, где топливо дешевле\n' +
'🚧 Дороги и погода: закрытые дороги, ремонты и гололёд на карте\n' +
'📈 История цен: график за 30 дней для каждой заправки\n' +
'📍 Синяя точка на карте теперь следует за тобой в пути\n' +
'🔔 Уведомления: падение цен на твоих заправках, гололёд, приглашения в машину (каждое можно включить или выключить)\n' +
'🏅 Каждый значок теперь приходит с красивым поздравлением\n\n' +
'1. Обнови MYKARR в Google Play:\n' + EM_STORE + '\n\n' +
'! Одна просьба: не удаляй приложение ещё несколько дней. Google требует, чтобы тестировщики оставались 14 дней, прежде чем MYKARR выйдет для всех.\n\n' +
'Что работает, а что нет? Пиши мне: ' + EM_FEED + '\n\nСпасибо, что тестируешь!\nРалфс, MYKARR' },
    } },
    iphone: { name: '🍎 iPhone news', aud: 'iphone', mails: {
      lv: { su: 'MYKARR iPhone versija: kā mums iet 🍎', body:
'iPhone ziņas\n\nSveiki! Tu pieteicies MYKARR iPhone versijai. Īss stāsts, kā mums iet:\n\n' +
'MYKARR jau darbojas uz iPhone mūsu testos. Lai to ieliktu App Store, vēl jāpabeidz Apple izstrādātāja konts un TestFlight. Tiklīdz tas būs gatavs, tu būsi starp pirmajiem, kas saņems ielūgumu.\n\n' +
'Kamēr gaidi, degvielas cenu karti vari skatīt arī pārlūkā:\n' + EM_MAP + '\n\n' +
'Paldies par pacietību!\nRalfs, MYKARR' },
      en: { su: 'MYKARR for iPhone: how it\'s going 🍎', body:
'iPhone news\n\nHi! You signed up for the iPhone version of MYKARR. A quick update on where we are:\n\n' +
'MYKARR already runs on iPhone in our own tests. To get it into the App Store, the Apple developer account and TestFlight still need to be finished. As soon as that\'s ready, you\'ll be among the first to get an invite.\n\n' +
'While you wait, the fuel price map works in your browser too:\n' + EM_MAP + '\n\n' +
'Thanks for your patience!\nRalfs, MYKARR' },
      ru: { su: 'MYKARR для iPhone: как продвигаемся 🍎', body:
'Новости iPhone\n\nПривет! Ты записался на версию MYKARR для iPhone. Коротко о том, где мы сейчас:\n\n' +
'MYKARR уже работает на iPhone в наших тестах. Чтобы попасть в App Store, нужно ещё доделать аккаунт разработчика Apple и TestFlight. Как только будет готово, ты одним из первых получишь приглашение.\n\n' +
'Пока ждёшь, карта цен на топливо работает и в браузере:\n' + EM_MAP + '\n\n' +
'Спасибо за терпение!\nРалфс, MYKARR' },
    } },
    feedback: { name: '💬 Ask for feedback', aud: 'play', mails: {
      lv: { su: 'Ko tu labotu MYKARR? 2 minūtes 🙏', body:
'Tava doma\n\nSveiki! Tu jau kādu laiku testē MYKARR. Paldies! Man ļoti noderētu tavs viedoklis: kas patīk, kas kaitina, kā pietrūkst?\n\n' +
EM_FEED + '\n\nPat viens teikums palīdz. Katru atsauksmi izlasu pats.\n\nRalfs, MYKARR' },
      en: { su: 'What would you change in MYKARR? 2 minutes 🙏', body:
'Your opinion\n\nHi! You\'ve been testing MYKARR for a while now. Thank you! Your opinion would really help: what do you like, what annoys you, what\'s missing?\n\n' +
EM_FEED + '\n\nEven one sentence helps. I read every reply myself.\n\nRalfs, MYKARR' },
      ru: { su: 'Что бы ты изменил в MYKARR? 2 минуты 🙏', body:
'Твоё мнение\n\nПривет! Ты уже какое-то время тестируешь MYKARR. Спасибо! Мне очень поможет твоё мнение: что нравится, что раздражает, чего не хватает?\n\n' +
EM_FEED + '\n\nДаже одно предложение помогает. Каждый отзыв читаю сам.\n\nРалфс, MYKARR' },
    } },
    blank: { name: '✍ Blank', aud: 'play', mails: { lv: { su: '', body: 'Virsraksts\n\nSveiki!\n\n\n\nRalfs, MYKARR' }, en: { su: '', body: 'Title\n\nHi!\n\n\n\nRalfs, MYKARR' }, ru: { su: '', body: 'Заголовок\n\nПривет!\n\n\n\nРалфс, MYKARR' } } },
  };
  const EM_CAP = 280;

  // ---- 🎨 email templates (supabase/email_templates.sql + assets/email-studio.js), shared by Emails, Testers and Templates
  const ES = () => window.EmailStudio;
  const TPL_KIND = { any: 'Anything', campaign: '✉ Campaign', invite: '🧪 Tester invite', remind: '🔔 Tester reminder', comeback: '👋 Welcome back' };
  ADM.tplCtx = (kind, l) => {
    if (kind === 'campaign') {
      const f = EM_FOOT[l] || EM_FOOT.en;
      return { footHtml: esc(f.h) + ' <a href="{{UNSUB}}" style="color:#7a8893;text-decoration:underline">' + esc(f.u) + '</a>', footText: f.h + ' ' + f.u + ': {{UNSUB}}' };
    }
    const F = ADM.TESTER_FOOT || {};
    return { footHtml: esc(F[l] || F.en || '') };
  };
  // built-in starting points, made from the old text templates (read-only; duplicate to change them)
  let builtIns = null;
  ADM.tplBuiltIns = () => {
    if (builtIns || !ES()) return builtIns || [];
    const T = ADM.TESTER_TPL || {};
    builtIns = [];
    // each built-in gets its own banner (img/email/<banner>_<lang>.jpg)
    const BAN = { update: 'new_version', iphone: 'iphone', feedback: 'feedback', invite: 'testers', remind: 'testers', comeback: 'welcome' };
    Object.entries(EM_TPL).forEach(([k, t]) => builtIns.push({ id: 'b:' + k, key: k, builtIn: true, name: t.name + ' (built-in)', kind: 'campaign',
      doc: k === 'blank' ? ES().blank() : ES().fromTexts(t.mails, { banner: BAN[k] || 'banner' }) }));
    [['invite', '🧪 Tester invite'], ['remind', '🔔 Tester reminder'], ['comeback', '👋 Welcome back']].forEach(([k, n]) => {
      if (T[k]) builtIns.push({ id: 'b:' + k, key: k, builtIn: true, name: n + ' (built-in)', kind: k, doc: ES().fromTexts(T[k], { banner: BAN[k] }) });
    });
    return builtIns;
  };
  // Built-ins as they are now: the real admin's changes (rows with builtin_key, email_templates.sql) over the originals.
  ADM.tplBuilt = () => ADM.tplBuiltIns().map((b) => {
    const o = (tplCache || []).find((t) => t.builtin_key === b.key);
    return o ? Object.assign({}, b, { doc: o.doc, name: o.name.replace(/ \(built-in\)$/, '') + ' (built-in)', changed: true, updated_at: o.updated_at, updated_by: o.updated_by }) : b;
  });
  // Only the real admin may change built-ins (moderators with the 'emails' permission can't).
  ADM.trueAdmin = () => !ADM.me || ADM.me.admin !== false;
  const ownTpls = () => (tplCache || []).filter((t) => !t.builtin_key);
  let tplCache = null, tplErr = '';
  ADM.tplList = async (force) => {
    if (tplCache && !force) return tplCache;
    try { tplCache = (await rpc('admin_email_templates')) || []; tplErr = ''; } catch (e) { tplCache = []; tplErr = errText(e); }
    return tplCache;
  };
  ADM.tplError = () => tplErr;
  // templates for one use: the saved ones first (the default on top), then the built-in one(s)
  ADM.tplFor = async (kind) => {
    await ADM.tplList();
    const saved = ownTpls().filter((t) => t.kind === kind || t.kind === 'any')
      .sort((a, b) => (b.default_for === kind) - (a.default_for === kind));
    return saved.concat(ADM.tplBuilt().filter((t) => t.kind === kind));
  };
  ADM.tplSave = async (id, doc, meta) => {
    const newId = await rpc('admin_save_email_template', { p_id: id || null, p_name: meta.name.trim(), p_kind: meta.kind || 'any', p_doc: doc, p_default_for: meta.defaultFor || null });
    await ADM.tplList(true);
    loaded.delete('emails'); loaded.delete('templates');   // their lists show the new name next time they open
    return { id: newId };
  };
  // open a template in the Email Studio. t = saved or built-in. A built-in: the real admin saves over it
  // ("Save as new" still makes a copy); anyone else's changes become a new template.
  ADM.tplEdit = (t, extra) => {
    if (!ES()) { toast('The editor didn\'t load. Refresh the page.'); return; }
    const editBuilt = !!(t && t.builtIn && t.key && ADM.trueAdmin());
    let id = t && !t.builtIn ? t.id : null;
    return ES().open(Object.assign({
      doc: t ? t.doc : ES().blank(), name: t ? (t.builtIn ? t.name.replace(' (built-in)', '') : t.name) : '',
      kind: t ? t.kind : 'campaign', defaultFor: t && !t.builtIn ? t.default_for : null,
      ctx: ADM.tplCtx(t ? t.kind : 'campaign', 'lv'), saveAsNew: !!id || editBuilt,
      onSave: async (doc, meta, asNew) => {
        if (tplErr && !tplCache.length) await ADM.tplList(true);
        if (editBuilt && !asNew) {
          try {
            await rpc('admin_save_builtin_template', { p_key: t.key, p_name: meta.name.trim(), p_kind: t.kind, p_doc: doc });
            await ADM.tplList(true); loaded.delete('emails'); loaded.delete('templates');
            return { id: t.id };
          } catch (e) { throw new Error(/admin_save_builtin_template|does not exist|function/i.test(e.message) ? 'Run the newest supabase/email_templates.sql in Supabase first.' : errText(e)); }
        }
        try { const r = await ADM.tplSave(asNew ? null : id, doc, meta); id = r.id; return r; }
        catch (e) { throw new Error(/admin_save_email_template|does not exist|function/i.test(e.message) ? 'Run supabase/email_templates.sql in Supabase first.' : errText(e)); }
      },
    }, extra || {}));
  };

  let em = null;
  const emRender = (l) => ES().render(em.doc, l, ADM.tplCtx('campaign', l));
  const emMails = () => { const out = {}; ['lv', 'en', 'ru'].forEach((l) => { const r = emRender(l); out[l] = { subject: (r.subject || '').trim(), text: r.plain, html: r.html }; }); return out; };
  async function emInvoke(body) {
    const { data, error } = await ADM.sb.functions.invoke('send-campaign', { body });
    if (error) {
      let msg = error.message;
      if (error.context && error.context.json) { try { msg = (await error.context.json()).error || msg; } catch (_) {} }
      if (/not found|404|Failed to send/i.test(msg)) msg += ' (deploy the send-campaign Edge Function first)';
      throw new Error(msg);
    }
    return data;
  }

  loaders.emails = async function () {
    const el = $('tab-emails'); loading(el);
    if (!ES()) { el.innerHTML = '<div class="none">The email editor didn\'t load. Refresh the page.</div>'; return; }
    let aud, camps;
    try { [aud, camps] = await Promise.all([rpc('admin_campaign_audiences'), rpc('admin_campaigns'), ADM.tplList()]); }
    catch (e) { el.innerHTML = `<div class="none">Run <b>supabase/email_campaigns.sql</b> in Supabase → SQL Editor first. (${esc(errText(e))})</div>`; return; }
    const tpls = await ADM.tplFor('campaign');
    if (!em) { const t = tpls[0]; em = { tpl: t.id, aud: 'play', lang: 'lv', name: '', doc: ES().normal(t.doc) }; }
    const n = (a) => (aud[a] && aud[a].total) || 0;
    el.innerHTML = `
      <div class="card"><h3>✉ Email campaigns</h3>
        <p class="muted" style="font-size:13px;margin:0">Each person gets their own email in their language, with an unsubscribe link. Unsubscribed people are never mailed.
          Sent through Brevo from hello@mykarr.app (free plan: 300 a day), so this stops at ${EM_CAP} in 24 h (sent now: <b>${aud.sent_today}</b>); the rest waits on the list and <b>Continue</b> sends it the next day.
          Unsubscribed so far: <b>${aud.unsubscribed}</b>.</p></div>
      <div class="card" style="margin-top:12px"><div class="row" style="justify-content:space-between;margin:0 0 8px"><h3 style="margin:0">1. Template</h3>
        <button class="btn2" id="emManage">🎨 Manage templates</button></div>
        <div class="row" id="emTpl" style="gap:6px;flex-wrap:wrap;margin:0">
        ${tpls.map((t) => `<button class="btn2 ${String(em.tpl) === String(t.id) ? 'on' : ''}" data-t="${esc(t.id)}">${esc(t.name)}${t.default_for === 'campaign' ? ' ⭐' : ''}</button>`).join('')}</div>
        ${ADM.tplError() ? `<p class="muted" style="font-size:13px">Saved templates: ${esc(ADM.tplError())} (run supabase/email_templates.sql)</p>` : ''}</div>
      <div class="card" style="margin-top:12px"><h3>2. Who gets it</h3><div class="list" id="emAud">
        ${Object.entries(EM_AUD).map(([k, [t, d]]) => `<label class="item" style="cursor:pointer"><input type="radio" name="emAud" value="${k}" ${em.aud === k ? 'checked' : ''}>
          <div class="main"><div class="t">${t} · <b>${n(k)}</b></div><div class="s">${esc(d)} LV ${aud[k] ? aud[k].lv : 0} · EN ${aud[k] ? aud[k].en : 0} · RU ${aud[k] ? aud[k].ru : 0}</div></div></label>`).join('')}</div></div>
      <div class="card" style="margin-top:12px"><div class="row" style="justify-content:space-between;margin:0 0 8px"><h3 style="margin:0">3. Text and design</h3>
        <div class="row" style="gap:6px;margin:0"><button class="btn1" id="emStudio">🎨 Edit in Email Studio</button><button class="btn2" id="emSaveTpl">💾 Save as template</button></div></div>
        <div class="seg" id="emLang">${['lv', 'en', 'ru'].map((l) => `<button data-l="${l}" class="${em.lang === l ? 'on' : ''}">${l.toUpperCase()}</button>`).join('')}</div>
        <div class="f"><label for="emSu">Subject</label><input type="text" id="emSu" maxlength="200"></div>
        <iframe id="emPrev" style="width:100%;height:620px;border:1px solid var(--line,#2a3640);border-radius:12px;background:#eef2f4;margin-top:10px"></iframe></div>
      <div class="card" style="margin-top:12px"><h3>4. Send</h3><div class="f">
        <label for="emName">Campaign name (only you see it)</label><input type="text" id="emName" maxlength="120" placeholder="e.g. 1.1.2 update">
        <label for="emTo">Send a test to (empty = your own email)</label>
        <input type="text" id="emTo" maxlength="200" placeholder="your own email" inputmode="email" autocomplete="email">
        <div class="seg" id="emTestLang" style="margin-top:8px">${[['all', 'LV + EN + RU'], ['lv', 'LV'], ['en', 'EN'], ['ru', 'RU']].map(([k, t]) => `<button data-l="${k}" class="${(em.testLang || 'all') === k ? 'on' : ''}">${t}</button>`).join('')}</div>
        <div class="row" style="gap:8px;margin-top:12px"><button class="btn2" id="emTest">🧪 Send test</button>
          <button class="btn1" id="emGo">✉ Send to <span id="emCount"></span></button></div>
        <div class="msg" id="emMsg" style="margin-top:10px"></div></div></div>
      <h2 class="sec-h" style="margin-top:22px">Past campaigns</h2>
      <div class="card">${camps.length ? `<table class="mini"><thead><tr><th>When</th><th>Name</th><th>Who</th><th class="r">Sent</th><th class="r">Failed</th><th class="r">Left</th><th></th></tr></thead><tbody>
        ${camps.map((c) => `<tr><td>${when(c.created_at)}</td><td>${esc(c.name)}</td><td>${esc((EM_AUD[c.audience] || [c.audience])[0])}</td><td class="r">${c.sent}</td><td class="r">${c.failed}</td><td class="r">${c.left}</td>
          <td class="r">${c.left ? `<button class="btn2" data-cont="${c.id}">▶ Continue</button>` : '✅'}</td></tr>`).join('')}</tbody></table>` : '<div class="none">No campaigns yet.</div>'}</div>`;

    const fill = () => {
      $('emSu').value = (em.doc.subject && em.doc.subject[em.lang]) || ''; $('emName').value = em.name;
      document.querySelectorAll('#emLang button').forEach((b) => b.classList.toggle('on', b.dataset.l === em.lang));
      $('emCount').textContent = n(em.aud) + (n(em.aud) === 1 ? ' person' : ' people');
      $('emGo').disabled = !n(em.aud); draw();
    };
    const draw = () => { $('emPrev').srcdoc = emRender(em.lang).html.replaceAll('{{UNSUB}}', '#'); };
    $('emTpl').onclick = (e) => { const b = e.target.closest('button'); if (!b) return;
      const t = tpls.find((x) => String(x.id) === b.dataset.t); if (!t) return;
      em.tpl = t.id; em.doc = ES().normal(t.doc); loaders.emails(); };
    $('emManage').onclick = () => { loaded.delete('templates'); openTab('templates'); };
    $('emStudio').onclick = () => {
      const t = tpls.find((x) => String(x.id) === String(em.tpl));
      ES().open({ doc: em.doc, lang: em.lang, name: em.name || (t ? t.name.replace(' (built-in)', '') : ''), kind: 'campaign', ctx: ADM.tplCtx('campaign', em.lang),
        useLabel: '✓ Use in this campaign', onUse: (d) => { em.doc = d; fill(); } });
    };
    $('emSaveTpl').onclick = () => {
      const t = tpls.find((x) => String(x.id) === String(em.tpl));
      ADM.tplEdit({ id: null, builtIn: true, name: (t ? t.name : 'Campaign') + ' (built-in)', kind: 'campaign', doc: em.doc },
        { onClose: () => { tplCache = null; } });
    };
    $('emAud').onchange = (e) => { em.aud = e.target.value; fill(); };
    $('emLang').onclick = (e) => { const b = e.target.closest('button'); if (b) { em.lang = b.dataset.l; fill(); } };
    $('emSu').oninput = () => { em.doc.subject = em.doc.subject || {}; em.doc.subject[em.lang] = $('emSu').value; clearTimeout(draw._t); draw._t = setTimeout(draw, 300); };
    $('emName').oninput = () => { em.name = $('emName').value; };
    const check = () => {
      const bad = ['lv', 'en', 'ru'].find((l) => !(em.doc.subject && (em.doc.subject[l] || '').trim()));
      if (bad) { toast(bad.toUpperCase() + ': the subject is empty'); return false; }
      if (!em.doc.blocks || !em.doc.blocks.length) { toast('The email has no blocks'); return false; }
      return true;
    };
    const say = (cls, t) => { const m = $('emMsg'); m.className = 'msg ' + cls; m.textContent = t; };

    $('emTo').value = em.testTo || '';
    $('emTo').oninput = () => { em.testTo = $('emTo').value; };
    $('emTestLang').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; em.testLang = b.dataset.l;
      document.querySelectorAll('#emTestLang button').forEach((x) => x.classList.toggle('on', x === b)); };
    $('emTest').onclick = async () => {
      if (!check()) return; const b = $('emTest'); b.disabled = true;
      const to = $('emTo').value.trim();
      if (to && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { say('err', 'That doesn\'t look like an email address.'); b.disabled = false; return; }
      let mails = emMails(); const tl = em.testLang || 'all';
      if (tl !== 'all') mails = { [tl]: mails[tl] };
      try { const r = await emInvoke({ test: true, mails, ...(to ? { to } : {}) }); say(r.failed.length ? 'err' : 'ok', `Sent ${r.sent} test email${r.sent === 1 ? '' : 's'} to ${r.to}` + (r.failed.length ? ' · failed: ' + r.failed[0].error : '. Check your inbox (and the spam folder).')); }
      catch (e) { say('err', 'Not sent: ' + e.message); }
      b.disabled = false;
    };
    const run = async (id, mails) => {
      let total = 0, fails = [];
      for (;;) {
        say('', `Sending… ${total} sent`);
        let r; try { r = await emInvoke({ campaign: id, mails }); } catch (e) { say('err', `${total} sent, then stopped: ${e.message}`); return; }
        total += r.sent; fails = fails.concat(r.failed || []);
        if (r.error) { say('err', r.error); return; }
        if (!r.left || (!r.sent && (r.failed || []).length)) break;
      }
      say(fails.length ? 'err' : 'ok', `✅ Sent ${total}.` + (fails.length ? ` ${fails.length} failed (e.g. ${fails[0].email}: ${fails[0].error})` : ''));
      setTimeout(() => loaders.emails(), 2500);
    };
    $('emGo').onclick = async () => {
      if (!check()) return;
      const t = tpls.find((x) => String(x.id) === String(em.tpl));
      const name = em.name.trim() || (t ? t.name.replace(' (built-in)', '').replace(/^\S+\s/, '') : 'Campaign') + ' ' + new Date().toLocaleDateString('lv-LV');
      if (!confirm(`Send "${name}" to ${n(em.aud)} people (${EM_AUD[em.aud][0]})?\n\nDid you send yourself a test first?`)) return;
      $('emGo').disabled = true;
      const mails = emMails();
      try { const id = await rpc('admin_create_campaign', { p_name: name, p_audience: em.aud, p_mails: mails }); await run(id, mails); }
      catch (e) { say('err', errText(e)); $('emGo').disabled = false; }
    };
    el.querySelectorAll('[data-cont]').forEach((b) => b.onclick = async () => {
      const c = camps.find((x) => String(x.id) === b.dataset.cont); b.disabled = true;
      window.scrollTo({ top: $('emMsg').offsetTop - 200, behavior: 'smooth' }); await run(c.id, c.mails);
    });
    fill();
  };

  // =================================================================== 🎨 EMAIL TEMPLATES (gallery)
  let tplFilter = 'all';
  loaders.templates = async function () {
    const el = $('tab-templates'); loading(el);
    if (!ES()) { el.innerHTML = '<div class="none">The email editor didn\'t load. Refresh the page.</div>'; return; }
    await ADM.tplList(true);
    const saved = ownTpls(), built = ADM.tplBuilt(), boss = ADM.trueAdmin();
    const all = saved.concat(built);
    const shown = (list) => list.filter((t) => tplFilter === 'all' || t.kind === tplFilter || (t.kind === 'any' && !t.builtIn));
    const card = (t) => {
      const kindTag = '<span class="tpl-tag">' + esc(TPL_KIND[t.kind] || t.kind) + '</span>';
      const def = t.default_for ? '<span class="tpl-tag def">⭐ default for ' + esc((TPL_KIND[t.default_for] || t.default_for).replace(/^\S+\s/, '')) + '</span>' : '';
      return `<div class="tpl-card" data-id="${esc(t.id)}"><div class="tpl-thumb" data-a="${t.builtIn ? 'start' : 'edit'}" title="${t.builtIn ? 'Start from this' : 'Edit'}"><iframe tabindex="-1" loading="lazy" title=""></iframe></div>
        <div class="tpl-meta"><b>${esc(t.name)}</b><div class="tpl-tags">${kindTag}${def}${t.builtIn ? '<span class="tpl-tag">built-in</span>' : ''}${t.changed ? '<span class="tpl-tag def">✎ changed</span>' : ''}</div>
        <small>${t.builtIn && !boss ? 'Read-only starting point: your changes become a new template.'
          : t.builtIn && !t.changed ? 'Built-in: only you can change it. Saving changes this one, no copy.'
          : 'Changed ' + when(t.updated_at) + (t.updated_by ? ' · ' + esc(t.updated_by) : '')}</small></div>
        <div class="tpl-acts">${t.builtIn ? (boss ? `<button class="btn1" data-a="edit">✏ Edit</button><button class="btn2" data-a="dup">⧉ Duplicate</button>${t.changed ? '<button class="btn2" data-a="reset" title="Back to the original">↺</button>' : ''}`
            : '<button class="btn1" data-a="start">✏ Start from this</button>')
          : '<button class="btn1" data-a="edit">✏ Edit</button><button class="btn2" data-a="dup">⧉ Duplicate</button><button class="btn2" data-a="del">🗑</button>'}</div></div>`;
    };
    const mine = shown(saved), base = shown(built);
    el.innerHTML = `<div class="who"><div><h2 style="margin:0;font-size:22px">🎨 Email templates</h2>
        <div class="muted" style="font-size:14px">Design emails once, use them in ✉ Emails and 🧪 Testers. Pictures, buttons, steps, colours, three languages.</div></div>
        <button class="btn1" id="tplNew">＋ New template</button></div>
      <div class="row"><div class="seg" id="tplFilter">${[['all', 'All'], ['campaign', '✉ Campaigns'], ['invite', '🧪 Invite'], ['remind', '🔔 Reminder'], ['comeback', '👋 Welcome back']].map(([k, t]) => `<button data-k="${k}" class="${tplFilter === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      ${ADM.tplError() ? `<div class="card" style="margin-bottom:12px;border-color:var(--orange)"><b>Saving isn't set up yet.</b> Run <b>supabase/email_templates.sql</b> in Supabase → SQL Editor. You can still look at the built-in ones. (${esc(ADM.tplError())})</div>` : ''}
      <h3 class="sec-h">Your templates (${mine.length})</h3>
      <div class="tpl-grid" id="tplMine">${mine.map(card).join('')}<button class="tpl-new" id="tplNew2"><span>＋</span><b>New template</b><small class="muted">Start empty</small></button></div>
      <h3 class="sec-h" style="margin-top:22px">${boss ? 'Built-in templates' : 'Built-in starting points'}</h3>
      <div class="tpl-grid" id="tplBase">${base.map(card).join('') || '<div class="none">None for this filter.</div>'}</div>`;
    // small previews
    el.querySelectorAll('.tpl-card').forEach((c) => {
      const t = all.find((x) => String(x.id) === c.dataset.id); if (!t) return;
      try { c.querySelector('iframe').srcdoc = ES().render(ES().normal(t.doc), 'lv', ADM.tplCtx(t.kind, 'lv')).html.replaceAll('{{UNSUB}}', '#'); } catch (e) { /* broken doc: still listed */ }
    });
    const reload = () => loaders.templates();
    const newOne = () => ADM.tplEdit(null, { onClose: reload });
    $('tplNew').onclick = newOne; $('tplNew2').onclick = newOne;
    $('tplFilter').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; tplFilter = b.dataset.k; reload(); };
    el.querySelectorAll('.tpl-card [data-a]').forEach((b) => b.onclick = async () => {
      const t = all.find((x) => String(x.id) === b.closest('.tpl-card').dataset.id); if (!t) return;
      const a = b.dataset.a;
      if (a === 'edit' || a === 'start') ADM.tplEdit(t, { onClose: reload });
      else if (a === 'reset') {
        if (!confirm('Put "' + t.name + '" back to the original? Your changes to it are lost.')) return;
        const ok = await act(() => rpc('admin_reset_builtin_template', { p_key: t.key }), 'Back to the original'); if (ok) { await ADM.tplList(true); loaded.delete('emails'); reload(); }
      } else if (a === 'dup') {
        const ok = await act(() => ADM.tplSave(null, t.doc, { name: t.name.replace(' (built-in)', '') + ' (copy)', kind: t.kind, defaultFor: null }), 'Duplicated'); if (ok) reload();
      } else if (a === 'del') {
        if (!confirm('Delete the template "' + t.name + '"? Emails already sent are not affected.')) return;
        const ok = await act(() => rpc('admin_delete_email_template', { p_id: t.id }), 'Deleted'); if (ok) { await ADM.tplList(true); loaded.delete('emails'); reload(); }
      }
    });
  };

  // =================================================================== STATS
  let statDays = 30;
  loaders.stats = async function () {
    const el = $('tab-stats');
    el.innerHTML = `<div class="row"><div class="seg" id="stDays">${[7, 30, 90, 365].map((d) => `<button data-d="${d}" class="${d === statDays ? 'on' : ''}">${d === 365 ? '1 year' : d + ' days'}</button>`).join('')}</div>
      <span class="muted" style="font-size:14px">Days in Riga time. Active = opened the app, added to the map or scanned.</span></div><div id="stBody"></div>`;
    $('stDays').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; statDays = +b.dataset.d; loaders.stats(); };
    const body = $('stBody'); loading(body);
    let data;
    let unique = null;
    try {
      [data, unique] = await Promise.all([rpc('admin_stats', { p_days: statDays }), rpc('admin_active_people', { p_days: statDays }).catch(() => null)]);
    } catch (e) { failed(body, e); return; }
    if (!data || !data.length) { body.innerHTML = '<div class="none">No numbers yet.</div>'; return; }
    const sum = (k) => data.reduce((s, d) => s + (d[k] || 0), 0);
    const last = data[data.length - 1];
    const avgActive = (sum('active_users') / data.length).toFixed(1);
    body.innerHTML = `<div class="tiles">
      <div class="tile"><b>${last.total_users}</b><span>Accounts</span><em>+${sum('new_users')} in ${statDays} days</em></div>
      <div class="tile"><b>${last.active_users}</b><span>Active today</span><em>${unique != null ? unique + ' different people in ' + statDays + ' days' : '⌀ ' + avgActive + ' a day'}</em></div>
      <div class="tile"><b>${sum('reports')}</b><span>Price reports</span><em>👍 ${sum('confirmations')} confirmations</em></div>
      <div class="tile"><b>${sum('scans')}</b><span>Scans</span><em>★ ${sum('ratings')} ratings</em></div></div>
      <div class="charts" id="stCharts"></div>`;
    const charts = [
      ['Accounts (total)', 'total_users', true], ['New accounts', 'new_users'], ['Active people', 'active_users'],
      ['Price reports', 'reports'], ['Confirmations 👍', 'confirmations'], ['Place ratings', 'ratings'], ['Scans', 'scans'],
    ];
    const wrap = $('stCharts');
    charts.forEach(([title, key, line]) => {
      const c = chart(title, data, key, line);
      // a person active on 5 days is 1 person, not 5: show the different people instead of the sum
      if (key === 'active_users') c.querySelector('.sum').textContent = unique != null ? unique + ' different people · ⌀ ' + avgActive + ' a day' : '⌀ ' + avgActive + ' a day';
      wrap.appendChild(c);
    });
    try { await growthStats(body); } catch (e) { console.warn('growth', e); }
    siteStats(body);
  };

  // ---- 🏅 Top scouts (supabase/scout_points.sql: admin_scout_points_top). Admin only, not public.
  let scoutDays = 30;
  async function scoutTop(body) {
    const box = document.createElement('div');
    box.className = 'site-stats';
    body.appendChild(box);
    const draw = async () => {
      box.innerHTML = `<h2 class="sec-h">🏅 Top scouts</h2><div class="row"><div class="seg" id="stScD">${[[7, '7 days'], [30, '30 days'], [0, 'All time']].map(([d, l]) =>
        `<button class="${d === scoutDays ? 'on' : ''}" data-d="${d}">${l}</button>`).join('')}</div></div><div class="loading">Loading…</div>`;
      box.querySelectorAll('#stScD button').forEach((b) => { b.onclick = () => { scoutDays = +b.dataset.d; draw(); }; });
      let rows;
      try { rows = await rpc('admin_scout_points_top', { p_days: scoutDays }); }
      catch (e) { box.querySelector('.loading').outerHTML = `<div class="none">Run <b>supabase/scout_points.sql</b> first. (${esc(e.message || e)})</div>`; return; }
      box.querySelector('.loading').outerHTML = !rows.length ? '<div class="none">No points in this period.</div>'
        : `<div class="card"><table class="mini"><thead><tr><th>#</th><th>Who</th><th class="r">Points</th><th class="r">All time</th><th class="r">Prices</th><th class="r">👍 given</th><th class="r">Places</th></tr></thead><tbody>${
          rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name || '')} <small class="muted">${esc(r.email || '')}</small></td><td class="r"><b>${r.points}</b></td><td class="r">${r.total}</td><td class="r">${r.prices}</td><td class="r">${r.confirms}</td><td class="r">${r.places}</td></tr>`).join('')}</tbody></table>
          <div class="muted" style="margin-top:8px;font-size:13px">Points: +10 backed price, +15 first at a station in 14 days, +5 👍 given, +2 👍 received, +2 rating, +25 new place, +10 fix. Shown on each person's web profile.</div></div>`;
    };
    draw();
  }

  // ---- 🚀 Growth (supabase/admin_growth.sql): Play test, active people, do they come back, website → app
  async function growthStats(body) {
    const box = document.createElement('div');
    box.className = 'site-stats';
    const H = '<h2 class="sec-h">🚀 Growth</h2>';
    box.innerHTML = H + '<div class="loading">Loading…</div>';
    body.appendChild(box);
    let g;
    try { g = await rpc('admin_growth_stats'); }
    catch (e) { box.innerHTML = H + '<div class="none">Run <b>supabase/admin_growth.sql</b> in Supabase → SQL Editor first.</div>'; return; }
    const A = g.active, T = g.test, F = g.funnel;
    const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
    const dd = (d) => new Date(d + 'T12:00:00').toLocaleDateString('lv-LV', { day: '2-digit', month: '2-digit' });
    const GOAL = 12;

    // Play test: testers who used the app each of the last 14 days
    const tmax = Math.max(GOAL + 2, ...T.days.map((x) => x.everyone));
    let streak = 0; for (let i = T.days.length - 1; i >= 0 && T.days[i].testers >= GOAL; i--) streak++;
    const testBars = `<div class="pt-bars">${T.days.map((x) => `<div class="pt-col" title="${dd(x.day)}: ${x.testers} testers · ${x.everyone} people in all">
        <div class="pt-stack" style="height:${x.everyone / tmax * 100}%"><i style="height:${x.everyone ? x.testers / x.everyone * 100 : 0}%"></i></div>
        <b>${x.testers}</b><span>${dd(x.day).slice(0, 2)}</span></div>`).join('')}
      <div class="pt-goal" style="bottom:calc(${GOAL / tmax * 100}% * 0.78 + 34px)"><span>${GOAL}</span></div></div>`;

    // do they come back
    const cohortRows = g.cohorts.filter((c) => c.people).reverse().map((c) => `<tr><td>${dd(c.week)}</td><td class="r">${c.people}</td>${c.w.map((n) => n == null
      ? '<td class="r muted">…</td>'
      : `<td class="r ch" style="background:color-mix(in srgb,var(--accent) ${Math.round(pct(n, c.people) * 0.7)}%,transparent)">${pct(n, c.people)}% <small>${n}</small></td>`).join('')}</tr>`).join('');

    // website → app
    const steps = [['Opened the Join page', F.join_visitors, 'visitors'], ['Signed up', F.signed_up, F.iphone ? F.android + ' Android · ' + F.iphone + ' iPhone' : ''],
      ['Android: added to Play', F.in_play, ''], ['Invited by email', F.invited, ''], ['Made / used an account', F.account, 'after the invite'],
      ['Still active a week later', F.week_later, '']];
    const top = Math.max(1, steps[0][1]);
    const funnel = steps.map(([l, n, sub], i) => `<div class="fn-row wide"><span>${l}</span><div class="fn-bar"><i style="width:${n / top * 100}%"></i></div><b>${n}</b>
      <small class="muted">${i === steps.length - 1 ? pct(n, F.week_later_due) + '% of ' + F.week_later_due + ' invited 7+ days ago' : (i ? pct(n, steps[i - 1][1]) + '% of step before' : '') + (sub ? (i ? ' · ' : '') + sub : '')}</small></div>`).join('');

    box.innerHTML = H + `<p class="muted" style="margin:-4px 0 12px;font-size:14px">Active = opened the app, added a record, shared or 👍 a price, scanned or rated. Each person counted once. Guests and test@mykarr.com left out.</p>
      <div class="tiles">
        <div class="tile"><b>${A.day}</b><span>Active today</span><em>of ${A.accounts} accounts</em></div>
        <div class="tile"><b>${A.week}</b><span>Active in 7 days</span><em>${pct(A.week, A.accounts)}% of accounts</em></div>
        <div class="tile"><b>${A.month}</b><span>Active in 30 days</span><em>${pct(A.month, A.accounts)}% of accounts</em></div>
        <div class="tile"><b>${pct(A.avg_day, A.month)}%</b><span>Stickiness</span><em>a typical person uses it ${A.month ? Math.round(A.avg_day * 30 / A.month) : 0} days a month</em></div></div>
      <div class="site-grid">
        <div class="card"><h3>Play test: testers using the app</h3>${testBars}
          <p class="muted" style="font-size:13px;margin:10px 0 0"><b>${T.testers_14}</b> of the ${T.testers} Android testers with an account used the app in the last 14 days.
          ${streak ? '<b>' + streak + ' days in a row</b> with ' + GOAL + '+ (up to today).' : '<span>' + GOAL + '+ on ' + T.days.filter((x) => x.testers >= GOAL).length + ' of the 14 days.</span>'} Teal = testers, grey = everyone else.
          Google counts testers who <b>opted in</b> (Play Console shows how many); this shows who actually uses it.</p></div>
        <div class="card"><h3>Do people come back?</h3>${cohortRows ? `<table class="mini"><thead><tr><th>Joined (week of)</th><th class="r">New</th><th class="r">Week 1</th><th class="r">Week 2</th><th class="r">Week 3</th><th class="r">Week 4</th></tr></thead><tbody>${cohortRows}</tbody></table>` : '<div class="none" style="padding:14px">Nothing yet.</div>'}
          <p class="muted" style="font-size:13px;margin:10px 0 0">Accounts made that week, and how many used the app 1, 2, 3, 4 weeks later. … = that week hasn't ended yet.</p></div>
      </div>
      <div class="card fn" style="margin-top:14px"><h3 style="margin:0 0 8px;font-size:15px">From the website to the app</h3>${funnel}
        ${F.by_source.length ? `<table class="mini" style="margin-top:12px"><thead><tr><th>Sign-up link</th><th class="r">Signed up</th><th class="r">Using the app</th></tr></thead><tbody>${F.by_source.map((x) => `<tr><td>${x.source === 'web' ? 'No ?ref= (plain link)' : '<code>?ref=' + esc(x.source) + '</code>'}</td><td class="r">${x.n}</td><td class="r">${x.account} <small class="muted">${pct(x.account, x.n)}%</small></td></tr>`).join('')}</tbody></table>` : ''}
        <p class="muted" style="font-size:13px;margin:10px 0 0">Since the visitor counter started${F.since ? ' (' + dd(F.since) + ')' : ''}. Emails you added by hand and 💤 old users aren't counted. Accounts are matched by email.</p></div>`;
  }

  // ---- website visitors (supabase/site_visits.sql): who opened which page, and from where
  const HOST_NAMES = { 'facebook.com': 'Facebook', 'instagram.com': 'Instagram', 'google.com': 'Google', 'google.lv': 'Google',
    'discord.com': 'Discord', 'tiktok.com': 'TikTok', 'reddit.com': 'Reddit', 't.co': 'X / Twitter', 'x.com': 'X / Twitter',
    'play.google.com': 'Google Play', 'mail.google.com': 'Gmail', 'bing.com': 'Bing', 'duckduckgo.com': 'DuckDuckGo', 'youtube.com': 'YouTube' };
  const PAGE_NAMES = { home: 'Home', map: 'Map', join: 'Join (Beta)', garage: 'Garage', profile: 'Profile', testeri: 'For testers',
    feedback: 'Feedback', privacy: 'Privacy policy', terms: 'Terms', 'delete-account': 'Delete account', story: 'Story', unsubscribe: 'Unsubscribe' };
  async function siteStats(body) {
    const box = document.createElement('div');
    box.className = 'site-stats';
    box.innerHTML = '<h2 class="sec-h">🌐 Website visitors</h2><div class="loading">Loading…</div>';
    body.appendChild(box);
    let v;
    try { v = await rpc('admin_site_stats', { p_days: statDays }); }
    catch (e) {
      box.innerHTML = '<h2 class="sec-h">🌐 Website visitors</h2><div class="none">Not counting yet. Run <b>supabase/site_visits.sql</b> in Supabase → SQL Editor.</div>';
      return;
    }
    const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
    const table = (head, rows) => rows.length ? `<table class="mini"><thead><tr>${head.map((h, i) => `<th${i ? ' class="r"' : ''}>${h}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="r"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<div class="none" style="padding:14px">Nothing yet.</div>';
    const maxSrc = Math.max(1, ...v.sources.map((x) => x.visitors));
    box.innerHTML = `<h2 class="sec-h">🌐 Website visitors</h2>
      <p class="muted" style="margin:-4px 0 12px;font-size:14px">One person = one visitor a day, however often they reload. No cookies, no IP addresses kept. Bots are skipped. Your own visits count too.</p>
      <div class="tiles">
        <div class="tile"><b>${v.visitors}</b><span>Visitors</span><em>${statDays} days</em></div>
        <div class="tile"><b>${v.views}</b><span>Page views</span><em>⌀ ${v.visitors ? (v.views / v.visitors).toFixed(1) : 0} per visit</em></div>
        <div class="tile"><b>${pct(v.mobile, v.visitors)}%</b><span>On a phone</span><em>${Object.entries(v.langs).sort((a, b) => b[1] - a[1]).map(([l, n]) => l.toUpperCase() + ' ' + n).join(' · ')}</em></div>
        <div class="tile"><b>${v.signups}</b><span>Tester sign-ups</span><em>${v.join_visitors} opened Join · ${Math.min(100, pct(v.signups, v.join_visitors))}% signed up${v.counting_since ? ' · since ' + day(v.counting_since) : ''}</em></div>
      </div>
      <div class="charts" id="siteCharts"></div>
      <div class="site-grid">
        <div class="card"><h3>Pages</h3>${table(['Page', 'Visitors', 'Views'], v.pages.map((p) => [esc(PAGE_NAMES[p.page] || p.page), p.visitors, p.views]))}</div>
        <div class="card"><h3>Where they came from</h3>${v.sources.length ? v.sources.map((x) => `<div class="src"><span>${esc(x.host ? (HOST_NAMES[x.host] || x.host) : 'Direct (typed, bookmark or app)')}</span><b>${x.visitors}</b><i style="width:${x.visitors / maxSrc * 100}%"></i></div>`).join('') : '<div class="none" style="padding:14px">Nothing yet.</div>'}</div>
        <div class="card"><h3>Your ?ref= links</h3>${table(['Link', 'Visitors', 'Sign-ups'], v.codes.map((c) => ['<code>?ref=' + esc(c.code) + '</code>', c.visitors, c.signups]))}
          <p class="muted" style="font-size:13px;margin:10px 0 0">Add <code>?ref=something</code> to any link you share (e.g. <code>mykarr.app/join?ref=fb1</code>) to see what each post or ad brings.</p></div>
      </div>`;
    box.querySelector('#siteCharts').appendChild(chart('Visitors per day', v.days, 'visitors'));
    box.querySelector('#siteCharts').appendChild(chart('Page views per day', v.days, 'views'));
  }

  /// One series, one colour: bars per day (or a line for a running total), hover for the day.
  function chart(title, data, key, line) {
    const box = document.createElement('div'); box.className = 'chart';
    const vals = data.map((d) => d[key] || 0);
    const total = vals.reduce((a, b) => a + b, 0);
    const max = Math.max(1, ...vals), min = line ? Math.min(...vals) : 0;
    const W = 600, H = 150, padL = 30, padB = 18, padT = 6;
    const span = Math.max(1, max - min);
    const x = (i) => padL + (i + 0.5) * ((W - padL) / vals.length);
    const y = (v) => padT + (H - padT - padB) * (1 - (v - min) / span);
    const bw = Math.max(2, (W - padL) / vals.length - 2);
    const ink = 'var(--muted)', grid = 'var(--line)', col = 'var(--accent)';
    let marks = '';
    if (line) {
      marks = `<path d="${vals.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join(' ')}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>`;
    } else {
      marks = vals.map((v, i) => {
        if (!v) return '';
        const top = y(v), h = H - padB - top, r = Math.min(4, bw / 2, h);
        const x0 = x(i) - bw / 2;
        return `<path d="M${x0} ${H - padB} V${top + r} Q${x0} ${top} ${x0 + r} ${top} H${x0 + bw - r} Q${x0 + bw} ${top} ${x0 + bw} ${top + r} V${H - padB} Z" fill="${col}"/>`;
      }).join('');
    }
    const lab = (i) => new Date(data[i].day + 'T12:00:00').toLocaleDateString('lv-LV', { day: '2-digit', month: '2-digit' });
    const ticks = [0, Math.floor(vals.length / 2), vals.length - 1].filter((v, i, a) => a.indexOf(v) === i);
    box.innerHTML = `<h3>${esc(title)}</h3><div class="sum">${line ? 'Now ' + vals[vals.length - 1] : total + ' in total'}</div>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(title)}">
        <line x1="${padL}" x2="${W}" y1="${y(max)}" y2="${y(max)}" stroke="${grid}" stroke-dasharray="3 4"/>
        <line x1="${padL}" x2="${W}" y1="${H - padB}" y2="${H - padB}" stroke="${grid}"/>
        <text x="${padL - 6}" y="${y(max) + 4}" text-anchor="end" font-size="11" fill="${ink}">${max}</text>
        <text x="${padL - 6}" y="${H - padB + 4}" text-anchor="end" font-size="11" fill="${ink}">${min}</text>
        ${ticks.map((i) => `<text x="${x(i)}" y="${H - 3}" text-anchor="middle" font-size="11" fill="${ink}">${lab(i)}</text>`).join('')}
        ${marks}
        <line class="cross" x1="0" x2="0" y1="${padT}" y2="${H - padB}" stroke="${ink}" stroke-width="1" style="display:none"/>
        <circle class="dot" r="4" fill="${col}" stroke="var(--card)" stroke-width="2" style="display:none"/>
        <rect x="${padL}" y="0" width="${W - padL}" height="${H}" fill="transparent"/>
      </svg><div class="tip"></div>`;
    const svg = box.querySelector('svg'), tip = box.querySelector('.tip'), cross = box.querySelector('.cross'), dot = box.querySelector('.dot');
    svg.addEventListener('mousemove', (e) => {
      const r = svg.getBoundingClientRect();
      const vx = (e.clientX - r.left) / r.width * W;
      const i = Math.max(0, Math.min(vals.length - 1, Math.floor((vx - padL) / ((W - padL) / vals.length))));
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.style.display = '';
      if (line) { dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(vals[i])); dot.style.display = ''; }
      tip.innerHTML = '<b>' + vals[i] + '</b> · ' + new Date(data[i].day + 'T12:00:00').toLocaleDateString('lv-LV', { weekday: 'short', day: '2-digit', month: '2-digit' });
      tip.style.display = 'block';
      tip.style.left = (svg.offsetLeft + x(i) / W * r.width) + 'px';
      tip.style.top = (svg.offsetTop + y(vals[i]) / H * r.height) + 'px';
    });
    svg.addEventListener('mouseleave', () => { tip.style.display = 'none'; cross.style.display = 'none'; dot.style.display = 'none'; });
    return box;
  }

  // ================================================== 🎮 GAME (supabase/game.sql)
  // Overview of scout points, events that boost points for a while, bonus points by hand. Events never lower points.
  const G_KINDS = { price: 'Backed price (+10)', pioneer: 'First price at a station (+15)', confirm: '👍 given (+5)', thanked: '👍 received (+2)',
    rating: 'Place rated (+2)', place: 'New place approved (+25)', fix: 'Fix approved (+10)', bonus: 'Bonus points' };
  const G_LEVELS = ['🌱 Iesācējs', '🧭 Skauts', '🥾 Takas meklētājs', '🗺️ Navigators', '🚩 Ceļa kapteinis', '👑 Leģenda'];
  const G_STEPS = [0, 50, 150, 400, 1000, 2500];
  const G_REGIONS = [['', 'All Latvia'], ['riga', 'Rīga (30 km)'], ['vidzeme', 'Vidzeme'], ['kurzeme', 'Kurzeme'], ['zemgale', 'Zemgale'], ['latgale', 'Latgale']];
  const gStatus = (e) => { const n = Date.now(), s = new Date(e.starts_at), x = new Date(e.ends_at); return x <= n ? 'ended' : s > n ? 'soon' : 'live'; };
  const gBoost = (e) => [e.multiplier > 1 ? '×' + (+e.multiplier) : '', e.extra > 0 ? '+' + e.extra : ''].filter(Boolean).join(' ');

  loaders.game = async function () {
    const el = $('tab-game');
    el.innerHTML = '<div class="loading">Loading…</div>';
    let v;
    try { v = await rpc('admin_game_overview'); }
    catch (e) { el.innerHTML = `<div class="none">Run <b>supabase/game.sql</b> in Supabase → SQL Editor first (after scout_points.sql and push_more.sql). (${esc(e.message || e)})</div>`; return; }
    const maxL = Math.max(1, ...v.levels);
    const kinds = Object.entries(v.kinds || {}).sort((a, b) => b[1].points - a[1].points);
    const live = v.events.filter((e) => gStatus(e) !== 'ended'), past = v.events.filter((e) => gStatus(e) === 'ended');
    const evRow = (e) => { const st = gStatus(e); return `<div class="item"><div style="font-size:22px">${st === 'live' ? '🔥' : st === 'soon' ? '🕒' : '✔️'}</div><div class="main">
        <div class="t">${esc(e.name)} <span class="pill ${st === 'live' ? 'ok' : ''}">${esc(gBoost(e))}</span></div>
        <div class="s">${st === 'live' ? 'Running until ' + when(e.ends_at) : st === 'soon' ? 'Starts ' + when(e.starts_at) + ' · until ' + when(e.ends_at) : day(e.starts_at) + ' – ' + day(e.ends_at)}
          · ${e.kinds.map((k) => esc((G_KINDS[k] || k).replace(/ \(.*\)/, ''))).join(', ')}${e.region ? ' · ' + esc((G_REGIONS.find((r) => r[0] === e.region) || [, e.region])[1]) : ''}</div></div>
        <div class="acts">${st !== 'ended' ? `<button class="btn2 btnsm" data-gann="${e.id}">📣 Announce</button><button class="btn2 btnsm" data-gedit="${e.id}">Edit</button><button class="btn2 btnsm" data-gend="${e.id}" data-soon="${st === 'soon' ? 1 : ''}">${st === 'soon' ? 'Delete' : 'End now'}</button>` : ''}</div></div>`; };
    el.innerHTML = `
      <div class="tiles">
        <div class="tile"><b>${v.people}</b><span>People with points</span></div>
        <div class="tile"><b>${v.week}</b><span>Points this week</span><em>${v.month} this month</em></div>
        <div class="tile"><b>${live.filter((e) => gStatus(e) === 'live').length}</b><span>Events running</span><em>${live.filter((e) => gStatus(e) === 'soon').length} coming</em></div>
        <div class="tile"><b>${v.total}</b><span>Points in all</span></div>
      </div>
      <div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:12px;margin-top:12px">
        <div class="card"><h3>People per level</h3>${v.levels.map((n, i) => `<div class="g-bar"><span>${G_LEVELS[i]} <small class="muted">${G_STEPS[i]}+</small></span><i style="width:${n / maxL * 100}%"></i><b>${n}</b></div>`).join('')}</div>
        <div class="card"><h3>Points from what (30 days)</h3>${kinds.length ? `<table class="mini"><tbody>${kinds.map(([k, x]) => `<tr><td>${esc(G_KINDS[k] || k)}</td><td class="r">×${x.n}</td><td class="r"><b>+${x.points}</b></td></tr>`).join('')}</tbody></table>` : '<div class="none">Nothing yet.</div>'}</div>
      </div>
      <div class="charts" id="gCharts" style="margin-top:12px"></div>
      <div class="card" style="margin-top:12px"><h3>🎯 Close to the next level</h3>${v.close.length ? `<table class="mini"><thead><tr><th>Who</th><th>Level now</th><th class="r">Points</th><th class="r">Missing</th><th></th></tr></thead><tbody>${v.close.map((c) => `<tr>
          <td>${esc(c.name)}</td><td>${G_LEVELS[c.level]}</td><td class="r">${c.total}</td><td class="r"><b>${c.missing}</b> to ${esc(G_LEVELS[c.level + 1].split(' ').slice(1).join(' '))}</td>
          <td class="r"><button class="btn2 btnsm" data-gbonus="${c.user_id}" data-gname="${esc(c.name)}">+ Points</button></td></tr>`).join('')}</tbody></table>
          <p class="muted" style="font-size:13px;margin:8px 0 0">Within 20% of the next level. A small nudge (or a bonus) can push them over.</p>` : '<div class="none">Nobody is close right now.</div>'}</div>
      <h2 class="sec-h" style="margin-top:22px">🔥 Events</h2>
      <div class="row"><button class="btn1" id="gNew">+ New event</button>
        <button class="btn2" data-gpre="weekend">×2 prices this weekend</button><button class="btn2" data-gpre="region">+15 for prices in a region (7 days)</button><button class="btn2" data-gpre="map">×2 map help (7 days)</button></div>
      <p class="muted" style="font-size:13px">An event boosts the points for what people do while it runs. It never lowers anyone's points; ending it keeps what was earned. People see the boosted points as usual (for example "+20 Apstiprināta cena").</p>
      <div class="list">${live.map(evRow).join('') || '<div class="none">No events running or coming.</div>'}</div>
      ${past.length ? `<details style="margin-top:8px"><summary class="muted">Past events (${past.length})</summary><div class="list">${past.map(evRow).join('')}</div></details>` : ''}
      <h2 class="sec-h" style="margin-top:22px">🎁 Bonus points</h2>
      <div class="row"><input type="search" class="grow" id="gFind" placeholder="Find a person: nickname or email (3+ letters)"><button class="btn2" id="gFindGo">Search</button></div>
      <div id="gFound"></div>
      <div class="card" style="margin-top:10px"><h3>Given lately</h3>${v.bonuses.length ? `<table class="mini"><tbody>${v.bonuses.map((b) => `<tr><td>${when(b.created_at)}</td><td>${esc(b.name)}</td>
          <td class="r"><b style="color:${b.points < 0 ? 'var(--danger,#e5484d)' : 'inherit'}">${b.points > 0 ? '+' : ''}${b.points}</b></td><td>${esc(b.reason)}</td>
          <td class="r"><button class="btn2 btnsm" data-gdel="${b.id}">Undo</button></td></tr>`).join('')}</tbody></table>` : '<div class="none">None yet.</div>'}
        <p class="muted" style="font-size:13px;margin:8px 0 0">The person sees them as "Bonus" in their points. Use them for contests, big map fixes, or to take back points that were gamed.</p></div>
      <div id="gRules"></div><div id="gRewards"></div><div id="gFlags"></div><div id="gTop"></div>`;
    const ch = $('gCharts');
    if (v.weeks.length) { ch.appendChild(chart('Points per week', v.weeks, 'points')); ch.appendChild(chart('People earning points per week', v.weeks, 'people')); }
    rulesSection($('gRules')); rewardsSection($('gRewards')); flagsSection($('gFlags')); scoutTop($('gTop'));
    el.querySelectorAll('[data-gend]').forEach((b) => b.onclick = async () => {
      if (!confirm(b.dataset.soon ? 'Delete this event? It hasn\'t started.' : 'End this event now? Points already earned stay boosted.')) return;
      if (await act(() => rpc('admin_end_game_event', { p_id: +b.dataset.gend }), 'Done')) loaders.game();
    });
    el.querySelectorAll('[data-gedit]').forEach((b) => b.onclick = () => editGameEvent(v.events.find((e) => e.id === +b.dataset.gedit)));
    el.querySelectorAll('[data-gann]').forEach((b) => b.onclick = () => announceGameEvent(v.events.find((e) => e.id === +b.dataset.gann)));
    el.querySelectorAll('[data-gpre]').forEach((b) => b.onclick = () => editGameEvent(null, b.dataset.gpre));
    $('gNew').onclick = () => editGameEvent(null);
    el.querySelectorAll('[data-gdel]').forEach((b) => b.onclick = async () => {
      if (!confirm('Undo these bonus points?')) return;
      if (await act(() => rpc('admin_delete_bonus', { p_id: +b.dataset.gdel }), 'Undone')) loaders.game();
    });
    el.querySelectorAll('[data-gbonus]').forEach((b) => b.onclick = () => giveBonus(b.dataset.gbonus, b.dataset.gname));
    const find = async () => {
      const q = $('gFind').value.trim(), box = $('gFound'); if (!q) { box.innerHTML = ''; return; }
      let rows; try { rows = await rpc('admin_find_users', { p_query: q }); } catch (e) { box.innerHTML = `<div class="none">${esc(errText(e))}</div>`; return; }
      box.innerHTML = rows.length ? `<div class="list">${rows.slice(0, 10).map((u) => `<div class="item"><div class="main"><div class="t">${esc(u.nickname || '—')}</div><div class="s">${esc(u.email || '')}</div></div>
        <div class="acts"><button class="btn1 btnsm" data-gbonus="${u.user_id}" data-gname="${esc(u.nickname || u.email || '')}">+ / − Points</button></div></div>`).join('')}</div>` : '<div class="none">Nobody found.</div>';
      box.querySelectorAll('[data-gbonus]').forEach((b) => b.onclick = () => giveBonus(b.dataset.gbonus, b.dataset.gname));
    };
    $('gFindGo').onclick = find; $('gFind').onkeydown = (e) => { if (e.key === 'Enter') find(); };
  };

  // ---- 🛡 Safety (supabase/safety.sql): health checks + backups. New features add their check in admin_safety_check().
  const SAFE_GROUPS = [['security', '🔒 Security'], ['setup', '🧩 Setup'], ['costs', '💶 Costs and abuse'], ['jobs', '⚙️ Automatic jobs'], ['data', '🗄 Data'], ['backup', '💾 Backup']];
  loaders.safety = async function () {
    const el = $('tab-safety');
    el.innerHTML = '<div class="loading">Checking…</div>';
    let rows;
    try { rows = await rpc('admin_safety'); }
    catch (e) { el.innerHTML = `<div class="none">Run <b>supabase/safety.sql</b> in Supabase → SQL Editor first. (${esc(e.message || e)})</div>`; return; }
    const warn = rows.filter((r) => r.status === 'warn').length;
    $('cSafety').textContent = warn ? warn : '';
    const ic = { ok: '✅', warn: '⚠️', info: 'ℹ️' };
    let backups = []; try { backups = await rpc('admin_backups_list'); } catch (e) { /* older safety.sql */ }
    el.innerHTML = `
      <div class="row" style="justify-content:space-between;align-items:center"><div>
        <h2 class="sec-h" style="margin:0">${warn ? `⚠️ ${warn} thing${warn > 1 ? 's' : ''} to look at` : '✅ All good'}</h2>
        <p class="muted" style="margin:4px 0 0;font-size:13px">Checked ${new Date().toLocaleString('lv-LV')}. Only looks, changes nothing.</p></div>
        <button class="btn2" id="sfAgain">↻ Check again</button></div>
      ${SAFE_GROUPS.map(([g, name]) => { const list = rows.filter((r) => r.group === g); if (!list.length) return '';
        return `<div class="card" style="margin-top:12px"><h3>${name}</h3><div class="list">${list.map((r) => `<div class="item"><div style="font-size:20px">${ic[r.status] || '•'}</div>
          <div class="main"><div class="t">${esc(r.title)}</div>${r.details ? `<div class="s">${esc(r.details)}</div>` : ''}
          ${r.status === 'warn' && r.fix ? `<div class="s" style="color:var(--orange,#f08c2a);margin-top:4px">👉 ${esc(r.fix)}</div>` : ''}</div></div>`).join('')}</div></div>`; }).join('')}
      <div class="card" style="margin-top:12px"><h3>💾 Download a backup</h3>
        <p class="muted" style="font-size:13px;margin:0 0 10px">Every table (cars, records, prices, ratings, settings…) plus the account list without passwords,
          as one JSON file on this computer. Photos in storage are not included. The file has people's personal data: keep it private
          (your own computer or a private cloud folder), never in GitHub or a shared place. Once a week is a good habit.</p>
        <div class="row"><button class="btn1" id="bkGo">⬇ Download backup</button><span class="muted" id="bkMsg"></span></div>
        ${backups.length ? `<table class="mini" style="margin-top:10px"><thead><tr><th>When</th><th class="r">Tables</th><th class="r">Rows</th><th class="r">Size</th></tr></thead><tbody>
          ${backups.map((b) => `<tr><td>${when(b.at)}</td><td class="r">${b.tables}</td><td class="r">${b.rows}</td><td class="r">${(b.bytes / 1048576).toFixed(1)} MB</td></tr>`).join('')}</tbody></table>` : ''}
        <p class="muted" style="font-size:12px;margin:10px 0 0">Restoring is done with Claude's help (a file goes back table by table), so nothing gets overwritten by a mis-click here.</p></div>`;
    $('sfAgain').onclick = () => loaders.safety();
    $('bkGo').onclick = async () => {
      const btn = $('bkGo'), msg = $('bkMsg'); btn.disabled = true;
      try {
        const tables = await rpc('admin_backup_tables'), out = { made_at: new Date().toISOString(), project: 'mykarr', tables: {} };
        let total = 0;
        for (const [i, t] of tables.entries()) {
          const rowsOut = [];
          for (let off = 0; ; off += 1000) {
            msg.textContent = `${i + 1}/${tables.length} ${t.table}… ${rowsOut.length}`;
            const page = await rpc('admin_backup_rows', { p_table: t.table, p_offset: off, p_limit: 1000 });
            rowsOut.push(...page); if (page.length < 1000) break;
          }
          out.tables[t.table] = rowsOut; total += rowsOut.length;
        }
        const blob = new Blob([JSON.stringify(out)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = `mykarr-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        await rpc('admin_backup_done', { p_tables: tables.length, p_rows: total, p_bytes: blob.size });
        toast(`Backup downloaded: ${total} rows`); loaders.safety();
      } catch (e) { msg.textContent = ''; toast('Backup failed: ' + errText(e)); btn.disabled = false; }
    };
  };

  // ---- ⚖ Point rules (game.sql: admin_game_rules / admin_save_game_rules). Points + daily limits count from a time on;
  // level steps apply at once.
  const R_KINDS = ['price', 'pioneer', 'confirm', 'thanked', 'rating', 'place', 'fix'];
  async function rulesSection(box) {
    box.innerHTML = '<h2 class="sec-h" style="margin-top:22px">⚖ Point rules</h2><div class="loading">Loading…</div>';
    let r; try { r = await rpc('admin_game_rules'); } catch (e) { box.innerHTML = '<h2 class="sec-h" style="margin-top:22px">⚖ Point rules</h2><div class="none">Run the newest <b>supabase/game.sql</b>.</div>'; return; }
    const now = r.points_now, lv = r.levels_now, latest = r.versions.find((v) => new Date(v.effective_from) <= Date.now());
    const caps = (latest && latest.caps) || {};
    const future = r.versions.filter((v) => new Date(v.effective_from) > Date.now());
    const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
    box.innerHTML = `<h2 class="sec-h" style="margin-top:22px">⚖ Point rules</h2>
      <div class="card"><table class="mini rtab"><thead><tr><th>Action</th><th class="r">Points</th><th class="r">Built-in</th><th class="r">Max per day</th></tr></thead><tbody>${R_KINDS.map((k) => `<tr>
          <td>${esc(G_KINDS[k].replace(/ \(.*\)/, ''))}</td>
          <td class="r"><input type="number" min="0" max="200" data-rp="${k}" value="${now[k]}" style="width:80px"></td>
          <td class="r muted">${r.defaults.points[k]}</td>
          <td class="r"><input type="number" min="1" max="200" data-rc="${k}" value="${caps[k] ?? ''}" placeholder="no limit" style="width:100px"></td></tr>`).join('')}</tbody></table><div class="f">
        <label style="margin-top:12px">Level steps (points needed)</label>
        <div class="row" style="gap:8px">${G_LEVELS.map((n, i) => `<div style="text-align:center"><div class="muted" style="font-size:12px">${n}</div><input type="number" data-rl="${i}" value="${lv[i]}" ${i === 0 ? 'disabled' : ''} style="width:92px"></div>`).join('')}</div>
        <label>Counts from</label><div class="row" style="gap:8px;align-items:center"><div class="seg" id="rWhen"><button data-w="0" class="on">Now</button><button data-w="1">Later</button></div>
          <input type="datetime-local" id="rAt" value="${local(new Date(Date.now() + 864e5))}" hidden></div>
        <label for="rNote">Note (only you see it)</label><input type="text" id="rNote" maxlength="120" placeholder="e.g. More for 👍 to get prices confirmed faster">
        <div class="aud" id="rPrev"></div>
        <div class="row" style="margin-top:12px"><button class="btn1" id="rSave">Save rules</button><button class="btn2" id="rReset">Back to built-in</button></div>
        <p class="muted" style="font-size:13px;margin:10px 0 0">Points and daily limits only change what people earn <b>from that time on</b>; past points stay as they were.
          Level steps work at once and can move someone to another level (higher steps can take a level away). Events (×2 …) work on top of these numbers.</p></div></div>
      ${future.length ? `<div class="card" style="margin-top:10px"><h3>Coming changes</h3><div class="list">${future.map((v) => `<div class="item"><div class="main"><div class="t">From ${when(v.effective_from)}</div>
          <div class="s">${esc(Object.entries(v.points).map(([k, p]) => k + ' ' + p).join(', ') || 'same points')}${v.note ? ' · ' + esc(v.note) : ''}</div></div>
          <div class="acts"><button class="btn2 btnsm" data-rdel="${v.id}">Delete</button></div></div>`).join('')}</div></div>` : ''}
      ${r.versions.length ? `<details style="margin-top:8px"><summary class="muted">History (${r.versions.length})</summary><table class="mini"><tbody>${r.versions.map((v) => `<tr><td>${when(v.effective_from)}</td>
          <td>${esc(R_KINDS.map((k) => (v.points[k] ?? r.defaults.points[k])).join(' / '))}</td><td>${esc((v.levels || []).join(' / '))}</td><td class="muted">${esc(v.note || '')}</td></tr>`).join('')}</tbody></table>
          <p class="muted" style="font-size:12px">Points in the order: ${R_KINDS.join(' / ')}</p></details>` : ''}`;
    const q = (s) => box.querySelector(s);
    let later = false;
    const read = () => {
      const points = {}, capsOut = {}; R_KINDS.forEach((k) => {
        const p = parseInt(q(`[data-rp="${k}"]`).value, 10); if (!isNaN(p) && p !== r.defaults.points[k]) points[k] = p;
        const c = parseInt(q(`[data-rc="${k}"]`).value, 10); if (!isNaN(c) && c > 0) capsOut[k] = c; });
      const levels = [...box.querySelectorAll('[data-rl]')].map((i) => parseInt(i.value, 10) || 0);
      return { points, caps: capsOut, levels };
    };
    const prev = () => {
      const x = read(), ch = R_KINDS.filter((k) => (x.points[k] ?? r.defaults.points[k]) !== now[k]);
      const lvCh = x.levels.some((v, i) => v !== lv[i]);
      q('#rPrev').innerHTML = !ch.length && !lvCh && JSON.stringify(x.caps) === JSON.stringify(caps) ? 'No changes yet.'
        : [ch.length ? 'Points: ' + ch.map((k) => `${esc(G_KINDS[k].replace(/ \(.*\)/, ''))} ${now[k]} → <b>${x.points[k] ?? r.defaults.points[k]}</b>`).join(', ') : '',
          lvCh ? 'Levels: ' + x.levels.map((v, i) => (v !== lv[i] ? `<b>${v}</b>` : v)).join(' / ') : ''].filter(Boolean).join('<br>') || 'Daily limits change.';
    };
    box.querySelectorAll('input').forEach((i) => (i.oninput = prev)); prev();
    q('#rWhen').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; later = b.dataset.w === '1'; q('#rWhen').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); q('#rAt').hidden = !later; };
    q('#rReset').onclick = () => { R_KINDS.forEach((k) => { q(`[data-rp="${k}"]`).value = r.defaults.points[k]; q(`[data-rc="${k}"]`).value = ''; });
      box.querySelectorAll('[data-rl]').forEach((i, n) => (i.value = r.defaults.levels[n])); prev(); };
    q('#rSave').onclick = async () => {
      const x = read();
      for (let i = 1; i < 6; i++) if (x.levels[i] <= x.levels[i - 1]) { toast('Each level needs more points than the one before.'); return; }
      const from = later ? new Date(q('#rAt').value) : new Date();
      if (later && (isNaN(from) || from < Date.now())) { toast('Pick a time in the future.'); return; }
      const lvDown = x.levels.some((v, i) => v > lv[i]);
      if (!confirm(`Save these rules${later ? ' from ' + from.toLocaleString() : ' now'}?${lvDown ? '\n\nHigher level steps: some people may drop a level.' : ''}`)) return;
      if (await act(() => rpc('admin_save_game_rules', { p_points: x.points, p_caps: x.caps, p_levels: x.levels, p_from: from.toISOString(), p_note: q('#rNote').value.trim() || null }), 'Rules saved')) loaders.game();
    };
    box.querySelectorAll('[data-rdel]').forEach((b) => (b.onclick = async () => {
      if (await act(() => rpc('admin_delete_game_rules', { p_id: +b.dataset.rdel }), 'Deleted')) loaders.game();
    }));
  }

  // ---- 🏅 Badges & rewards (game_rewards.sql). The app and the web profile read game_settings(); no row = built-in.
  // Built-in badge numbers and cover rules: keep in step with lib/services/achievements.dart.
  const W_BADGES = [['profileComplete', 'Profile complete', [6]], ['readyToRoll', 'Ready to roll', [6]], ['garage', 'Garage', [1, 3, 5]],
    ['fillUps', 'Fill-ups', [1, 10, 50, 100, 250]], ['stations', 'Stations visited', [5, 15, 40, 100]], ['services', 'Services', [1, 10, 25, 50]],
    ['onTime', 'On time', [3, 10, 25]], ['paperwork', 'Paperwork', [10, 50, 150]], ['km', 'Kilometres', [1000, 10000, 50000, 100000, 250000]],
    ['cleanRecord', 'Clean record (days)', [365, 730, 1095]], ['mods', 'Mods installed', [1, 5, 15]], ['beforeAfter', 'Before & after', [1]],
    ['stationsPriced', 'Stations priced', [1, 10, 50, 150]], ['pioneer', 'Pioneer', [1, 10, 25]], ['confirmsGiven', 'Fact checker (👍 given)', [10, 50, 200]],
    ['confirmedByOthers', 'Trusted source (👍 received)', [10, 50, 200]], ['placesRated', 'Critic (places rated)', [10, 50, 150]],
    ['activeDays', 'Regular (active days)', [7, 30, 100]], ['cartographer', 'Cartographer', [1, 5, 20]], ['coPilot', 'Co-pilot', [1]], ['handover', 'Handover', [1]],
    ['ambassador', 'Ambassador', [1, 3, 10]], ['joinedWithFriend', 'Plus one', [1]],
    ['crew', '👥 Crew (team)', [1, 10, 50]], ['tagTeam', '👥 Tag team (weeks)', [4, 12, 52]], ['pitCrew', '👥 Pit crew (months)', [1, 6, 12]], ['janiFillUp', '🤫 Jāņi fill-up', [1]], ['christmasRun', '🤫 Christmas run', [1]],
    ['newYearFillUp', '🤫 Midnight run', [1]], ['winterReady', '🤫 Winter ready', [1]], ['acrossLatvia', '🤫 Across Latvia', [4]], ['speedDemon', '🤫 Speed demon', [3]], ['roadTrip', '🤫 Road trip (team)', [1]]];
  const W_BNAME = Object.fromEntries(W_BADGES.map(([id, n]) => [id, n]));
  const W_COVERS = { speed_0: null, speed_50: null, speed_100: ['fillUps', 2], speed_200: ['km', 3], speed_250: ['km', 4], odometer: ['km', 5],
    fuel_empty: null, fuel_quarter: ['fillUps', 25, 'count'], fuel_half: ['fillUps', 3], fuel_full: ['fillUps', 4], price: ['stationsPriced', 2],
    revs_low: null, revs_high: 'trusted', coolant: ['services', 2], volts: ['activeDays', 2], boost: ['mods', 2], eco: ['cleanRecord', 1],
    co_pilot: ['coPilot', 1], duo: ['crew', 1], handover: ['handover', 1], plus_one: ['joinedWithFriend', 1], on_air: ['ambassador', 1], convoy: ['ambassador', 3],
    on_time: ['onTime', 1], stars: ['placesRated', 1], compass: ['acrossLatvia', 1], winter: ['winterReady', 1], christmas: ['christmasRun', 1],
    new_year: ['newYearFillUp', 1], jani: ['janiFillUp', 1], speed_demon: ['speedDemon', 1] };
  const coverRule = (x) => (x === 'trusted' ? 'Trusted scout' : !x ? 'Free' : x[2] === 'count' || x.count != null
    ? `${W_BNAME[x[0] || x.badge] || x[0] || x.badge} · ${x[1] ?? x.count}` : x.free ? 'Free' : `${W_BNAME[x[0] || x.badge] || x[0] || x.badge} · level ${x[1] ?? x.level}`);
  async function rewardsSection(box) {
    const H = '<h2 class="sec-h" style="margin-top:22px">🏅 Badges &amp; rewards</h2>';
    box.innerHTML = H + '<div class="loading">Loading…</div>';
    let g; try { g = await rpc('admin_game_settings'); } catch (e) { box.innerHTML = H + '<div class="none">Run <b>supabase/game_rewards.sql</b> (after game.sql).</div>'; return; }
    const sp = g.special || [], nowT = Date.now();
    const spState = (b) => (new Date(b.starts_at) > nowT ? '🕒 coming' : new Date(b.ends_at) > nowT ? '🔥 running' : '✔️ ended');
    box.classList.add('gw'); box.innerHTML = H + `
      <div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:12px">
        <div class="card"><h3>🎁 Level rewards</h3><p class="muted" style="font-size:13px;margin:0 0 8px">Extra receipt scans every month at that scout level or higher
          (added to the monthly limit, once an hour by the push scheduler). Added this month: <b>${g.granted_this_month || 0}</b>.</p>
          <table class="mini"><tbody>${[1, 2, 3, 4, 5].map((l) => `<tr><td>${G_LEVELS[l]}</td><td class="r">+<input type="number" min="0" max="100" data-lr="${l}" value="${(g.all_rewards || {})[l] || 0}" style="width:70px"> scans / month</td></tr>`).join('')}</tbody></table>
          <div class="row" style="margin-top:10px"><button class="btn1" id="lrSave">Save rewards</button></div></div>
        <div class="card"><h3>⭐ Event badges</h3><p class="muted" style="font-size:13px;margin:0 0 8px">A badge for a while, e.g. "Christmas scout: 5 confirmed prices 20–27 Dec".
          Only actions that gave scout points count, so point rules and fair play apply. Shown on the app and web profile.</p>
          <div class="list">${sp.map((b) => `<div class="item"><div style="font-size:22px">${esc(b.emoji)}</div><div class="main"><div class="t">${esc(b.title.lv || b.title.en || '')}${b.secret ? ' 🤫' : ''} <span class="pill">${spState(b)}</span></div>
            <div class="s">${b.need} × ${b.kinds.map((k) => esc((G_KINDS[k] || k).replace(/ \(.*\)/, ''))).join(' / ')} · ${day(b.starts_at)} – ${day(b.ends_at)} <span data-spn="${b.id}"></span></div></div>
            <div class="acts"><button class="btn2 btnsm" data-spe="${b.id}">Edit</button><button class="btn2 btnsm" data-spd="${b.id}">Delete</button></div></div>`).join('') || '<div class="none">None yet.</div>'}</div>
          <div class="row" style="margin-top:10px"><button class="btn1" id="spNew">+ New event badge</button>${sp.length ? '<button class="btn2" id="spCount">Count who earned them</button>' : ''}</div></div>
      </div>
      <details class="card" style="margin-top:12px"><summary><h3 style="display:inline">🏅 Badges</h3> <span class="muted">(${Object.keys(g.badges || {}).length} changed)</span></summary><p class="muted" style="font-size:13px;margin:0 0 8px">Turn a badge off, or set what each level needs (up to 5 numbers, each bigger).
        Empty = built-in. Changes show in the app the next time Profile opens; people keep covers they already chose.</p>
        <table class="mini"><thead><tr><th>Badge</th><th>On</th><th>Built-in</th><th>Levels</th><th></th></tr></thead><tbody>${W_BADGES.map(([id, name, lv]) => { const x = (g.badges || {})[id] || {};
          return `<tr><td>${esc(name)}</td><td><input type="checkbox" data-bon="${id}" ${x.off ? '' : 'checked'}></td><td class="muted">${lv.join(' / ')}</td>
            <td><input type="text" data-blv="${id}" value="${esc((x.levels || []).join(', '))}" placeholder="${lv.join(', ')}" style="width:190px;text-align:left"></td>
            <td><button class="btn2 btnsm" data-bsave="${id}">Save</button></td></tr>`; }).join('')}</tbody></table></details>
      <details class="card" style="margin-top:12px"><summary><h3 style="display:inline">🖼 Covers</h3> <span class="muted">(${Object.keys(g.covers || {}).length} changed)</span></summary><p class="muted" style="font-size:13px;margin:0 0 8px">Which badge level (or count) unlocks each profile cover. ✎ = changed here.</p>
        <table class="mini"><thead><tr><th>Cover</th><th>Built-in</th><th>Now</th><th></th></tr></thead><tbody>${Object.entries(W_COVERS).map(([c, b]) => { const x = (g.covers || {})[c];
          return `<tr><td>${esc(c)}${x ? ' ✎' : ''}</td><td class="muted">${esc(coverRule(b))}</td><td>${esc(x ? coverRule(x) : coverRule(b))}</td>
            <td class="r">${b === 'trusted' ? '' : `<button class="btn2 btnsm" data-cv="${c}">Change</button>`}${x ? ` <button class="btn2 btnsm" data-cvr="${c}">Reset</button>` : ''}</td></tr>`; }).join('')}</tbody></table></details>`;
    const q = (x) => box.querySelector(x), again = () => rewardsSection(box);
    q('#lrSave').onclick = async () => {
      for (const i of box.querySelectorAll('[data-lr]')) {
        const n = parseInt(i.value, 10) || 0; if (n < 0 || n > 100) { toast('0–100 scans.'); return; }
        if (n !== ((g.all_rewards || {})[i.dataset.lr] || 0)) await act(() => rpc('admin_save_level_reward', { p_level: +i.dataset.lr, p_scans: n }), 'Saved');
      }
      again();
    };
    box.querySelectorAll('[data-bsave]').forEach((b) => (b.onclick = async () => {
      const id = b.dataset.bsave, txt = q(`[data-blv="${id}"]`).value.trim();
      const lv = txt ? txt.split(/[,\s/]+/).map((x) => parseInt(x, 10)).filter((x) => !isNaN(x)) : null;
      if (lv && (!lv.length || lv.length > 5 || lv[0] < 1 || lv.some((x, i) => i && x <= lv[i - 1]))) { toast('Up to 5 numbers, each bigger than the one before.'); return; }
      if (await act(() => rpc('admin_save_badge_setting', { p_badge: id, p_off: !q(`[data-bon="${id}"]`).checked, p_levels: lv }), 'Saved')) again();
    }));
    box.querySelectorAll('[data-bon]').forEach((c) => (c.onchange = () => box.querySelector(`[data-bsave="${c.dataset.bon}"]`).click()));
    box.querySelectorAll('[data-cvr]').forEach((b) => (b.onclick = async () => {
      if (await act(() => rpc('admin_save_cover_setting', { p_cover: b.dataset.cvr, p_free: false, p_badge: null, p_level: null, p_count: null, p_reset: true }), 'Back to built-in')) again();
    }));
    box.querySelectorAll('[data-cv]').forEach((b) => (b.onclick = () => {
      const c = b.dataset.cv, x = (g.covers || {})[c], bi = W_COVERS[c];
      const cur = x ? { free: x.free, badge: x.badge, n: x.count ?? x.level, count: x.count != null } : bi ? { free: false, badge: bi[0], n: bi[1], count: bi[2] === 'count' } : { free: true, badge: 'fillUps', n: 1, count: false };
      openModal(`<div class="f"><h2 style="margin:0 0 6px;font-size:20px">Cover ${esc(c)}</h2>
        <label><input type="checkbox" id="cvFree" ${cur.free ? 'checked' : ''}> Free for everyone</label>
        <div id="cvRule"><label>Badge</label><select id="cvB">${W_BADGES.map(([id, n]) => `<option value="${id}" ${id === cur.badge ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
          <label>Unlocks at</label><div class="row" style="gap:8px"><select id="cvK"><option value="level">level</option><option value="count" ${cur.count ? 'selected' : ''}>count</option></select>
          <input type="number" id="cvN" min="1" value="${cur.n || 1}" style="width:110px"></div></div>
        <div class="row" style="margin-top:14px"><button class="btn1" id="cvSave">Save</button><button class="btn2" data-close>Cancel</button></div></div>`, (m) => {
        const free = m.querySelector('#cvFree'), rule = m.querySelector('#cvRule'); const sync = () => (rule.hidden = free.checked); free.onchange = sync; sync();
        m.querySelector('#cvSave').onclick = async () => {
          const n = parseInt(m.querySelector('#cvN').value, 10) || 1, byCount = m.querySelector('#cvK').value === 'count';
          if (!byCount && (n < 1 || n > 5)) { toast('A level is 1–5.'); return; }
          if (await act(() => rpc('admin_save_cover_setting', { p_cover: c, p_free: free.checked, p_badge: free.checked ? null : m.querySelector('#cvB').value,
            p_level: free.checked || byCount ? null : n, p_count: free.checked || !byCount ? null : n, p_reset: false }), 'Saved')) { closeModal(); again(); }
        };
      });
    }));
    const editSp = (b) => {
      const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
      const st = b || { title: {}, text: {}, emoji: '⭐', kinds: ['price'], need: 5, starts_at: new Date(new Date().setHours(0, 0, 0, 0)), ends_at: new Date(Date.now() + 7 * 864e5), secret: false };
      const kinds = new Set(st.kinds);
      openModal(`<div class="f"><h2 style="margin:0 0 6px;font-size:20px">${b ? 'Edit' : 'New'} event badge</h2>
        <div class="row" style="gap:8px"><input type="text" id="spE" value="${esc(st.emoji)}" maxlength="4" style="width:60px;font-size:22px;text-align:center">
          <input type="text" class="grow" id="spT_lv" placeholder="Name LV (required)" value="${esc(st.title.lv || '')}"></div>
        ${['en', 'ru'].map((l) => `<input type="text" id="spT_${l}" placeholder="Name ${l.toUpperCase()}" value="${esc(st.title[l] || '')}" style="margin-top:6px">`).join('')}
        <label>How to earn it (optional; else made from the numbers)</label>
        ${LANGS.map((l) => `<input type="text" id="spX_${l}" placeholder="${l.toUpperCase()}" value="${esc((st.text || {})[l] || '')}" style="margin-bottom:6px">`).join('')}
        <label>Which actions</label><div class="chips" id="spK">${R_KINDS.map((k) => `<button data-k="${k}" class="${kinds.has(k) ? 'on' : ''}">${esc(G_KINDS[k].replace(/ \(.*\)/, ''))}</button>`).join('')}</div>
        <label>How many</label><input type="number" id="spN" min="1" max="1000" value="${st.need}" style="width:100px">
        <label>When</label><div class="row" style="gap:8px"><input type="datetime-local" id="spA" value="${local(new Date(st.starts_at))}"><span class="muted">to</span><input type="datetime-local" id="spB" value="${local(new Date(st.ends_at))}"></div>
        <label><input type="checkbox" id="spS" ${st.secret ? 'checked' : ''}> Secret ("???" until earned)</label>
        <div class="row" style="margin-top:14px"><button class="btn1" id="spSave">Save</button><button class="btn2" data-close>Cancel</button></div></div>`, (m) => {
        m.querySelector('#spK').onclick = (e) => { const k = e.target.closest('button'); if (!k) return; kinds.has(k.dataset.k) ? kinds.delete(k.dataset.k) : kinds.add(k.dataset.k); k.classList.toggle('on'); };
        m.querySelector('#spSave').onclick = async () => {
          const v = (id) => m.querySelector(id).value.trim(), title = {}, text = {};
          LANGS.forEach((l) => { if (v('#spT_' + l)) title[l] = v('#spT_' + l); if (v('#spX_' + l)) text[l] = v('#spX_' + l); });
          const a = new Date(v('#spA')), z = new Date(v('#spB')), n = parseInt(v('#spN'), 10);
          if (!title.lv || !kinds.size || !(n >= 1) || isNaN(a) || isNaN(z) || z <= a) { toast('Fill in the LV name, actions, a number and the days.'); return; }
          if (await act(() => rpc('admin_save_special_badge', { p_id: b ? b.id : null, p_title: title, p_text: text, p_emoji: v('#spE') || '⭐', p_kinds: [...kinds], p_need: n,
            p_starts: a.toISOString(), p_ends: z.toISOString(), p_secret: m.querySelector('#spS').checked }), 'Saved')) { closeModal(); again(); }
        };
      });
    };
    q('#spNew').onclick = () => editSp(null);
    box.querySelectorAll('[data-spe]').forEach((b) => (b.onclick = () => editSp(sp.find((x) => x.id === +b.dataset.spe))));
    box.querySelectorAll('[data-spd]').forEach((b) => (b.onclick = async () => {
      if (!confirm('Delete this badge? People who earned it lose it.')) return;
      if (await act(() => rpc('admin_delete_special_badge', { p_id: +b.dataset.spd }), 'Deleted')) again();
    }));
    if (q('#spCount')) q('#spCount').onclick = async () => {
      let c; try { c = await rpc('admin_special_badge_counts'); } catch (e) { toast(errText(e)); return; }
      box.querySelectorAll('[data-spn]').forEach((s) => (s.textContent = ` · ${c[s.dataset.spn] || 0} earned`));
    };
  }

  // ---- 🚩 Fair play (game.sql: admin_game_flags). Nothing changes until you press "Don't count".
  let flagDays = 30;
  async function flagsSection(box) {
    const H = '<h2 class="sec-h" style="margin-top:22px">🚩 Fair play</h2>';
    box.innerHTML = H + '<div class="loading">Loading…</div>';
    let f; try { f = await rpc('admin_game_flags', { p_days: flagDays }); } catch (e) { box.innerHTML = H + '<div class="none">Run the newest <b>supabase/game.sql</b>.</div>'; return; }
    const ex = (x) => (x.excluded ? ' <span class="pill">already excluded</span>' : '');
    const btn = (users, kinds, why) => `<button class="btn2 btnsm" data-fx='${esc(JSON.stringify({ users, kinds, why }))}'>Don't count…</button>`;
    const sec = (title, hint, rows) => `<div class="card" style="margin-top:10px"><h3>${title}</h3><p class="muted" style="font-size:13px;margin:0 0 6px">${hint}</p>${rows || '<div class="none">Nothing found.</div>'}</div>`;
    const table = (head, list, row) => list.length ? `<table class="mini"><thead><tr>${head.map((h) => `<th${h.r ? ' class="r"' : ''}>${h.t}</th>`).join('')}<th></th></tr></thead><tbody>${list.map(row).join('')}</tbody></table>` : '';
    box.innerHTML = H + `<div class="row"><div class="seg" id="fxDays">${[7, 30, 90].map((d) => `<button data-d="${d}" class="${d === flagDays ? 'on' : ''}">${d} days</button>`).join('')}</div>
        <span class="muted" style="font-size:13px">Possible point farming. Look before acting: friends often 👍 each other honestly.</span></div>`
      + sec('🤝 👍 each other', 'Two people giving each other 3+ 👍 each.', table([{ t: 'People' }, { t: 'A → B', r: 1 }, { t: 'B → A', r: 1 }], f.mutual, (x) => `<tr><td>${esc(x.a_name)} ↔ ${esc(x.b_name)}${ex(x)}</td><td class="r">${x.a_to_b}</td><td class="r">${x.b_to_a}</td>
          <td class="r">${btn([[x.a, x.a_name], [x.b, x.b_name]], ['confirm', 'thanked'], '👍 each other')}</td></tr>`))
      + sec('🎯 👍 for one person', '5+ 👍, and 70% or more of them to the same person.', table([{ t: 'Who' }, { t: 'To' }, { t: '👍', r: 1 }, { t: 'Share', r: 1 }], f.one_target, (x) => `<tr><td>${esc(x.name)}${ex(x)}</td><td>${esc(x.target_name)}</td><td class="r">${x.n} of ${x.all_n}</td><td class="r">${x.share}%</td>
          <td class="r">${btn([[x.user_id, x.name]], ['confirm'], '👍 mostly for ' + x.target_name)}</td></tr>`))
      + sec('⚡ Very busy days', '3+ days with 20+ 👍 or 15+ price reports.', table([{ t: 'Who' }, { t: 'Days', r: 1 }, { t: 'Most 👍 a day', r: 1 }, { t: 'Most reports', r: 1 }], f.busy, (x) => `<tr><td>${esc(x.name)}${ex(x)}</td><td class="r">${x.days}</td><td class="r">${x.max_conf}</td><td class="r">${x.max_reports}</td>
          <td class="r">${btn([[x.user_id, x.name]], ['confirm', 'price', 'pioneer'], 'Very busy days')}</td></tr>`))
      + sec('❌ Often contradicted', '5+ prices and 30% or more contradicted by other drivers.', table([{ t: 'Who' }, { t: 'Prices', r: 1 }, { t: 'Contradicted', r: 1 }], f.contradicted, (x) => `<tr><td>${esc(x.name)}${ex(x)}</td><td class="r">${x.reports}</td><td class="r">${x.bad} (${x.share}%)</td>
          <td class="r">${btn([[x.user_id, x.name]], ['price', 'pioneer'], 'Often contradicted')}</td></tr>`))
      + `<div class="card" style="margin-top:10px"><h3>Not counted</h3>${f.exclusions.length ? `<table class="mini"><tbody>${f.exclusions.map((e) => `<tr><td>${esc(e.name)}</td>
          <td>${esc(e.kinds.map((k) => (G_KINDS[k] || k).replace(/ \(.*\)/, '')).join(', '))}</td><td>${day(e.from_at)} – ${day(e.to_at)}</td><td class="muted">${esc(e.reason)}</td>
          <td class="r"><button class="btn2 btnsm" data-fxdel="${e.id}">Undo</button></td></tr>`).join('')}</tbody></table>` : '<div class="none">Nothing excluded.</div>'}
        <p class="muted" style="font-size:13px;margin:8px 0 0">Excluded points give 0 (the person's total goes down; their prices and 👍 still work on the map). To stop someone completely, block them in 👥 People.</p></div>`;
    box.querySelectorAll('#fxDays button').forEach((b) => (b.onclick = () => { flagDays = +b.dataset.d; flagsSection(box); }));
    box.querySelectorAll('[data-fx]').forEach((b) => (b.onclick = () => excludeDialog(JSON.parse(b.dataset.fx), () => flagsSection(box))));
    box.querySelectorAll('[data-fxdel]').forEach((b) => (b.onclick = async () => {
      if (!confirm('Count these points again?')) return;
      if (await act(() => rpc('admin_delete_exclusion', { p_id: +b.dataset.fxdel }), 'Counted again')) loaders.game();
    }));
  }

  function excludeDialog(o, done) {
    const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
    const kinds = new Set(o.kinds), users = new Set(o.users.map((u) => u[0]));
    openModal(`<div class="f"><h2 style="margin:0 0 6px;font-size:20px">Don't count these points</h2>
      <label>Whose</label><div class="chips" id="xU">${o.users.map(([id, n]) => `<button data-u="${id}">${esc(n)}</button>`).join('')}</div>
      <label>Which actions</label><div class="chips" id="xK">${R_KINDS.map((k) => `<button data-k="${k}">${esc(G_KINDS[k].replace(/ \(.*\)/, ''))}</button>`).join('')}</div>
      <label>From – to</label><div class="row" style="gap:8px"><input type="datetime-local" id="xF" value="${local(new Date(Date.now() - flagDays * 864e5))}"><span class="muted">to</span><input type="datetime-local" id="xT" value="${local(new Date())}"></div>
      <label for="xW">Why (only you see it)</label><input type="text" id="xW" maxlength="120" value="${esc(o.why)}">
      <div class="row" style="margin-top:14px"><button class="btn1" id="xGo">Don't count</button><button class="btn2" data-close>Cancel</button></div></div>`, (c) => {
      const q = (s) => c.querySelector(s);
      const mark = () => { c.querySelectorAll('#xU button').forEach((b) => b.classList.toggle('on', users.has(b.dataset.u))); c.querySelectorAll('#xK button').forEach((b) => b.classList.toggle('on', kinds.has(b.dataset.k))); };
      q('#xU').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; users.has(b.dataset.u) ? users.delete(b.dataset.u) : users.add(b.dataset.u); mark(); };
      q('#xK').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; kinds.has(b.dataset.k) ? kinds.delete(b.dataset.k) : kinds.add(b.dataset.k); mark(); };
      mark();
      q('#xGo').onclick = async () => {
        const from = new Date(q('#xF').value), to = new Date(q('#xT').value), why = q('#xW').value.trim();
        if (!users.size || !kinds.size) { toast('Pick a person and at least one action.'); return; }
        if (isNaN(from) || isNaN(to) || to <= from) { toast('The end must be after the start.'); return; }
        if (!why) { toast('Write why.'); return; }
        for (const u of users) {
          if (!(await act(() => rpc('admin_exclude_points', { p_user: u, p_kinds: [...kinds], p_from: from.toISOString(), p_to: to.toISOString(), p_reason: why })))) return;
        }
        toast('Not counted any more'); closeModal(); done ? done() : loaders.game();
      };
    });
  }

  function giveBonus(userId, name, done) {
    let pts = 25;
    openModal(`<div class="f"><h2 style="margin:0 0 6px;font-size:20px">🎁 Points for ${esc(name)}</h2>
      <label>How many</label><div class="chips" id="gbPts">${[-50, -10, 10, 25, 50, 100].map((n) => `<button data-n="${n}">${n > 0 ? '+' : ''}${n}</button>`).join('')}</div>
      <input type="number" id="gbN" value="25" min="-1000" max="1000" style="margin-top:6px;width:120px">
      <label for="gbWhy">Why (only you see this)</label><input type="text" id="gbWhy" maxlength="120" placeholder="e.g. Winner of the Jāņi price hunt">
      <div class="msg" id="gbMsg"></div>
      <div class="row" style="margin-top:14px"><button class="btn1" id="gbGo">Give</button><button class="btn2" data-close>Cancel</button></div></div>`, (c) => {
      const q = (s) => c.querySelector(s);
      const mark = () => c.querySelectorAll('#gbPts button').forEach((b) => b.classList.toggle('on', +b.dataset.n === pts));
      q('#gbPts').onclick = (e) => { const b = e.target.closest('button'); if (b) { pts = +b.dataset.n; q('#gbN').value = pts; mark(); } };
      q('#gbN').oninput = () => { pts = parseInt(q('#gbN').value, 10) || 0; mark(); };
      mark();
      q('#gbGo').onclick = async () => {
        const why = q('#gbWhy').value.trim(), m = q('#gbMsg');
        if (!pts || Math.abs(pts) > 1000) { m.className = 'msg err'; m.textContent = 'Between −1000 and 1000, not 0.'; return; }
        if (!why) { m.className = 'msg err'; m.textContent = 'Write why.'; return; }
        if (await act(() => rpc('admin_give_points', { p_user: userId, p_points: pts, p_reason: why }), (pts > 0 ? '+' : '') + pts + ' points given')) { closeModal(); done ? done() : loaders.game(); }
      };
    });
  }

  function editGameEvent(e, preset) {
    const now = new Date();
    const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
    const at = (days, h = 0) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d; };
    let st = e ? { ...e, title: { ...(e.title || {}) } } : { name: '', title: {}, kinds: ['price'], multiplier: 2, extra: 0, region: '', starts_at: local(at(0, now.getHours() + 1)), ends_at: local(at(7)) };
    if (e) { st.starts_at = local(new Date(e.starts_at)); st.ends_at = local(new Date(e.ends_at)); st.region = e.region || ''; }
    if (preset === 'weekend') {
      const sat = (6 - now.getDay() + 7) % 7 || (now.getDay() === 6 ? 0 : 7);
      st = { name: '×2 prices weekend', title: { lv: '🔥 ×2 punkti par cenām šajā nedēļas nogalē', en: '🔥 ×2 points for prices this weekend', ru: '🔥 ×2 очка за цены в эти выходные' },
        kinds: ['price', 'pioneer', 'confirm'], multiplier: 2, extra: 0, region: '', starts_at: local(at(sat, 0)), ends_at: local(at(sat + 2, 0)) };
    } else if (preset === 'region') {
      st = { name: 'Latgale price week', title: { lv: '🔥 +15 punkti par katru cenu Latgalē', en: '🔥 +15 points for every price in Latgale', ru: '🔥 +15 очков за каждую цену в Латгалии' },
        kinds: ['price'], multiplier: 1, extra: 15, region: 'latgale', starts_at: local(at(0, now.getHours() + 1)), ends_at: local(at(7, 0)) };
    } else if (preset === 'map') {
      st = { name: 'Map week', title: { lv: '🔥 ×2 punkti par palīdzību kartei', en: '🔥 ×2 points for helping the map', ru: '🔥 ×2 очка за помощь карте' },
        kinds: ['rating', 'place', 'fix'], multiplier: 2, extra: 0, region: '', starts_at: local(at(0, now.getHours() + 1)), ends_at: local(at(7, 0)) };
    }
    openModal(`<div class="f"><h2 style="margin:0 0 6px;font-size:20px">${e ? 'Edit event' : 'New event'}</h2>
      <label for="geName">Name (only you see it)</label><input type="text" id="geName" maxlength="60" value="${esc(st.name)}">
      <label>What people see (LV required)</label>
      ${LANGS.map((l) => `<input type="text" id="geT_${l}" maxlength="80" placeholder="${l.toUpperCase()}" value="${esc(st.title[l] || '')}" style="margin-bottom:6px">`).join('')}
      <label>Which actions</label><div class="chips" id="geKinds">${Object.entries(G_KINDS).filter(([k]) => k !== 'bonus').map(([k, l]) => `<button data-k="${k}">${esc(l)}</button>`).join('')}</div>
      <label>Boost</label><div class="row" style="gap:8px;align-items:center">
        <div class="chips" id="geMult">${[1, 1.5, 2, 3].map((m) => `<button data-m="${m}">${m === 1 ? 'no ×' : '×' + m}</button>`).join('')}</div>
        <span class="muted">and extra</span><input type="number" id="geExtra" min="0" max="100" value="${st.extra}" style="width:80px"><span class="muted">points each</span></div>
      <label>Where</label><div class="chips" id="geReg">${G_REGIONS.map(([k, l]) => `<button data-r="${k}">${esc(l)}</button>`).join('')}</div>
      <div class="muted" style="font-size:12px">A region counts only station actions (prices, 👍). Ratings and places count everywhere.</div>
      <label>When</label><div class="row" style="gap:8px"><input type="datetime-local" id="geFrom" value="${st.starts_at}"><span class="muted">to</span><input type="datetime-local" id="geTo" value="${st.ends_at}"></div>
      <div class="aud" id="gePrev"></div>
      <div class="msg" id="geMsg"></div>
      <div class="row" style="margin-top:14px"><button class="btn1" id="geSave">${e ? 'Save' : 'Create event'}</button><button class="btn2" data-close>Cancel</button></div></div>`, (c) => {
      const q = (s) => c.querySelector(s);
      const mark = () => {
        c.querySelectorAll('#geKinds button').forEach((b) => b.classList.toggle('on', st.kinds.includes(b.dataset.k)));
        c.querySelectorAll('#geMult button').forEach((b) => b.classList.toggle('on', +b.dataset.m === +st.multiplier));
        c.querySelectorAll('#geReg button').forEach((b) => b.classList.toggle('on', b.dataset.r === (st.region || '')));
        const ex = parseInt(q('#geExtra').value, 10) || 0;
        // one line per chosen action: built-in points → points during the event
        const BASE = { price: 10, pioneer: 15, confirm: 5, thanked: 2, rating: 2, place: 25, fix: 10 };
        q('#gePrev').innerHTML = st.kinds.length ? 'During the event: ' + st.kinds.map((k) => `${esc((G_KINDS[k] || k).replace(/ \(.*\)/, ''))} <b>${BASE[k]} → ${Math.round(BASE[k] * st.multiplier) + ex}</b>`).join(' · ')
          : 'Pick at least one action.';
      };
      q('#geKinds').onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; const k = b.dataset.k; st.kinds = st.kinds.includes(k) ? st.kinds.filter((x) => x !== k) : [...st.kinds, k]; mark(); };
      q('#geMult').onclick = (ev) => { const b = ev.target.closest('button'); if (b) { st.multiplier = +b.dataset.m; mark(); } };
      q('#geReg').onclick = (ev) => { const b = ev.target.closest('button'); if (b) { st.region = b.dataset.r; mark(); } };
      q('#geExtra').oninput = mark;
      mark();
      q('#geSave').onclick = async () => {
        const m = q('#geMsg'); m.className = 'msg err';
        const name = q('#geName').value.trim(), extra = parseInt(q('#geExtra').value, 10) || 0;
        const title = {}; LANGS.forEach((l) => { const t = q('#geT_' + l).value.trim(); if (t) title[l] = t; });
        const from = new Date(q('#geFrom').value), to = new Date(q('#geTo').value);
        if (!name) { m.textContent = 'Give it a name.'; return; }
        if (!title.lv) { m.textContent = 'The Latvian text is required.'; return; }
        if (!st.kinds.length) { m.textContent = 'Pick at least one action.'; return; }
        if (st.multiplier <= 1 && extra <= 0) { m.textContent = 'Choose a × or extra points.'; return; }
        if (isNaN(from) || isNaN(to) || to <= from) { m.textContent = 'The end must be after the start.'; return; }
        if (to <= Date.now()) { m.textContent = 'The end is in the past.'; return; }
        if (await act(() => rpc('admin_save_game_event', { p_id: e ? e.id : null, p_name: name, p_title: title, p_kinds: st.kinds, p_multiplier: st.multiplier,
          p_extra: extra, p_region: st.region || null, p_starts: from.toISOString(), p_ends: to.toISOString() }), e ? 'Saved' : 'Event created')) { closeModal(); loaders.game(); }
      };
    });
  }

  // Opens the Messages centre editor with the event's text (banner + push, opens the map).
  function announceGameEvent(e) {
    const until = { lv: 'Līdz ', en: 'Until ', ru: 'До ' }, help = { lv: 'Pievieno vai apstiprini cenas kartē.', en: 'Add or confirm prices on the map.', ru: 'Добавляйте или подтверждайте цены на карте.' };
    const body = {}; LANGS.forEach((l) => { body[l] = until[l] + day(e.ends_at) + ' ' + hm(e.ends_at) + '. ' + help[l]; });
    editMessage({ mode: 'both', tpl: { name: '📣 ' + e.name, title: e.title || {}, body, open: 'map', kind: 'hot' } });
  }

  // ================================================== NEWS = Messages centre
  // One editor for a Home banner, a push, or both; ready-made and saved templates; audience + schedule;
  // tap results. supabase/admin.sql (banners) + push.sql + push_more.sql (pushes).
  const LANGS = ['lv', 'en', 'ru'];
  const annLang = (a, l) => [l, 'en', 'lv'].find((x) => (a['title_' + x] || '').trim()) || 'lv';
  const showingNow = (a) => !a.ended && (!a.starts_at || new Date(a.starts_at) <= new Date()) && (!a.ends_at || new Date(a.ends_at) > new Date());
  loaders.news = async function () {
    const el = $('tab-news');
    el.innerHTML = `<div class="row"><button class="btn1" id="msgNew">+ New message</button>
      <span class="muted" style="font-size:14px">A message can be a Home banner (shown in the app, even without an account, up to 3 at a time), a push notification, or both. Latvian is required; an empty language falls back to English, then Latvian.</span></div>
      <h2 class="sec-h" style="margin-top:18px">🧩 Start from a template</h2><div id="tplBox"></div>
      <h2 class="sec-h" style="margin-top:22px">📰 Home banners</h2><div id="annList"></div><div id="pushBox"></div>`;
    $('msgNew').onclick = () => editMessage({ mode: 'banner' });
    templatesBox($('tplBox'));
    pushOverview($('pushBox'));
    const list = $('annList'); loading(list);
    let rows;
    try { rows = await rpc('admin_announcements'); } catch (e) { failed(list, e); return; }
    const plat = new Map(), builds = new Map(); try { (await rpc('admin_announcement_platforms')).forEach((p) => { plat.set(p.id, p.platforms); if (p.below_build) builds.set(p.id, p.below_build); }); } catch (_) {}
    const devOf = (a) => { const p = plat.get(a.id); return p && p.length === 1 ? p[0] : /^https:\/\/play\.google\.com\//.test(a.link_url || '') ? 'android' : ''; };
    if (!rows.length) { list.innerHTML = '<div class="none">No banners yet.</div>'; return; }
    list.innerHTML = '<div class="list">' + rows.map((a, i) => {
      const live = showingNow(a), l = annLang(a, 'lv');
      const status = live ? (a.ends_at ? 'Showing until ' + day(a.ends_at) : 'Showing, until ended') : 'Ended';
      const icon = ANN_ICON[a.kind] || 'ℹ️';
      return `<div class="item click" data-i="${i}"><div style="font-size:22px;${live ? '' : 'opacity:.4'}">${icon}</div><div class="main">
        <div class="t">${esc(a['title_' + l])}</div>
        <div class="s">${status} · ${day(a.created_at)}${devOf(a) ? ' · ' + (devOf(a) === 'ios' ? '🍎 iPhone' : '🤖 Android') : ''}${builds.get(a.id) ? ' · 🔢 build < ' + builds.get(a.id) : ''} · ${LANGS.filter((x) => (a['title_' + x] || '').trim()).map((x) => x.toUpperCase()).join('/')}</div></div>
        <div class="acts">${live ? `<button class="btn2 btnsm" data-end="${a.id}">End now</button>` : ''}</div></div>`;
    }).join('') + '</div>';
    list.querySelectorAll('[data-end]').forEach((b) => b.onclick = async (e) => {
      e.stopPropagation();
      if (await act(() => rpc('admin_end_announcement', { p_id: +b.dataset.end }), 'Ended')) loaders.news();
    });
    list.querySelectorAll('.item').forEach((it) => it.onclick = () => editMessage({ mode: 'banner', banner: rows[+it.dataset.i], platforms: plat.get(rows[+it.dataset.i].id), belowBuild: builds.get(rows[+it.dataset.i].id) }));
  };

  // Banner looks (supabase/announcement_kinds.sql; the app has the same list in announcement_banner.dart).
  const ANN_KINDS = [['info', 'ℹ️', 'Info'], ['update', '🆕', 'New version'], ['warning', '⚠️', 'Warning'], ['hot', '🔥', 'Hot'],
    ['event', '🎉', 'Event'], ['gift', '🎁', 'Gift'], ['points', '⭐', 'Points'], ['fuel', '⛽', 'Fuel'], ['tip', '💡', 'Tip'],
    ['winter', '❄️', 'Winter'], ['map', '🗺', 'Map']];
  const ANN_ICON = Object.fromEntries(ANN_KINDS.map(([k, i]) => [k, i]));
  // Ready-made templates. Facts only where they are safe (winter tyres are required in Latvia from 1 December).
  const BUILT_IN = [
    { name: '❄ Winter tyres', mode: 'both', kind: 'warning', open: 'garage', when: 'Late November',
      title: { lv: 'Ziemas riepas: no 1. decembra obligāti', en: 'Winter tyres: required from 1 December', ru: 'Зимние шины: обязательны с 1 декабря' },
      body: { lv: 'Vēl nav mainītas? Pēc maiņas pieraksti to MYKARR, lai pavasarī zinātu, kad tās likt atpakaļ.', en: 'Not changed yet? Log the change in MYKARR so you know when to swap back in spring.', ru: 'Ещё не поменяли? Запишите смену в MYKARR, чтобы весной знать, когда менять обратно.' } },
    { name: '☀ Summer tyres', mode: 'push', kind: 'info', open: 'garage', when: 'April',
      title: { lv: 'Laiks vasaras riepām', en: 'Time for summer tyres', ru: 'Пора на летние шины' },
      body: { lv: 'Ja jau nomainīji, pieraksti to MYKARR: būs redzams, cik riepas nobraukušas.', en: 'Already changed? Log it in MYKARR to see how far each set has gone.', ru: 'Уже поменяли? Запишите в MYKARR, чтобы видеть пробег каждого комплекта.' } },
    { name: '🆕 New version', mode: 'both', kind: 'update', open: 'home', when: 'After a Play update',
      title: { lv: 'Jauna MYKARR versija', en: 'New MYKARR version', ru: 'Новая версия MYKARR' },
      body: { lv: 'Atjauno lietotni Google Play, lai redzētu jaunumus.', en: 'Update the app in Google Play to see what\'s new.', ru: 'Обновите приложение в Google Play, чтобы увидеть новое.' } },
    { name: '⛽ Prices this week', mode: 'push', kind: 'info', open: 'map', when: 'Any week',
      title: { lv: 'Kur šonedēļ lētākā degviela?', en: 'Where is fuel cheapest this week?', ru: 'Где дешевле топливо на этой неделе?' },
      body: { lv: 'Paskaties kartē un palīdzi citiem: pievieno cenu, kad uzpildi.', en: 'Check the map, and help others: add the price when you fill up.', ru: 'Посмотрите карту и помогите другим: добавьте цену при заправке.' } },
    { name: '🌿 Jāņi', mode: 'both', kind: 'info', open: 'map', when: '20–23 June',
      title: { lv: 'Līgo! Brauc droši', en: 'Happy Midsummer! Drive safe', ru: 'С Лиго! Езжайте осторожно' },
      body: { lv: 'Pirms ceļa paskaties degvielas cenas un ceļus kartē. Uzpilde 23.–24. jūnijā atver slepenu nozīmīti.', en: 'Check fuel prices and roads on the map before you go. A fill-up on 23–24 June unlocks a secret badge.', ru: 'Перед дорогой посмотрите цены и дороги на карте. Заправка 23–24 июня открывает секретный значок.' } },
  ];

  async function templatesBox(box) {
    let saved = [];
    try { saved = await rpc('admin_push_templates'); } catch (e) { /* push_more.sql not run yet */ }
    const card = (t, i, own) => `<div class="tpl click" data-${own ? 's' : 'b'}="${i}">
      <div class="t">${esc(t.name)}</div><div class="s">${esc(t.title.lv || t.title.en || '')}</div>
      <div class="m">${own ? 'Saved' + (t.banner_kind ? ' · banner + push' : ' · push') : esc(t.when) + ' · ' + (t.mode === 'both' ? 'banner + push' : t.mode)}${own ? ` <button class="btn2 btnsm" data-del="${t.id}" title="Delete">🗑</button>` : ''}</div></div>`;
    box.innerHTML = `<div class="tpls">${BUILT_IN.map((t, i) => card(t, i, false)).join('')}${saved.map((t, i) => card(t, i, true)).join('')}</div>
      <div class="muted" style="font-size:13px;margin-top:6px">A template only fills the editor: you check it, choose who gets it and when, then send. "Save as template" in the editor adds your own here.</div>`;
    box.querySelectorAll('[data-b]').forEach((c) => c.onclick = () => { const t = BUILT_IN[+c.dataset.b]; editMessage({ mode: t.mode, tpl: t }); });
    box.querySelectorAll('[data-s]').forEach((c) => c.onclick = (e) => {
      if (e.target.closest('[data-del]')) return;
      const t = saved[+c.dataset.s];
      editMessage({ mode: t.banner_kind ? 'both' : 'push', tpl: { ...t, kind: t.banner_kind || 'info', open: (t.link || '').startsWith('open:') ? t.link.slice(5) : 'home', link: (t.link || '').startsWith('open:') ? '' : t.link, savedId: t.id } });
    });
    box.querySelectorAll('[data-del]').forEach((b) => b.onclick = async (e) => {
      e.stopPropagation();
      if (!confirm('Delete this template?')) return;
      if (await act(() => rpc('admin_delete_push_template', { p_id: +b.dataset.del }), 'Deleted')) templatesBox(box);
    });
  }

  // ---- 📲 Push overview: scheduled, results per kind, last pushes
  const KIND_NAME = { news: '📰 News', car_invite: '🚗 Car invitation', place_approved: '📍 Place approved', level_up: '🏅 Level up',
    price_drop: '📉 Price drop', fillup_nudge: '📝 Forgotten fill-up', icy_roads: '❄ Icy roads', price_confirmed: '👍 Price confirmed', be_first: '🥇 Be first',
    shared_activity: '👥 Shared car', weekly: '📅 Weekly summary', game_event: '🔥 Points event', game_badge: '⭐ Event badge', bonus_points: '🎁 Bonus points' };
  const pct = (a, b) => (b ? Math.round(a / b * 100) + '%' : '–');
  // Every automatic push: what starts it and its limits (supabase/push.sql + push_more.sql; fillup_nudge is made on the phone).
  const AUTO = [
    ['price_drop', 'Today\'s confirmed price at one of your stations is 2+ c below its previous priced day.', 'Checked every 15 min', 'Once per station, fuel and day'],
    ['icy_roads', 'A road weather station within 25 km of your home station shows 0 °C or less.', '06:00–10:00', 'Once a day · safety: ignores quiet hours and the daily cap'],
    ['be_first', 'One of your stations has no confirmed price today (+25 points text when none in 14 days).', '15:00', 'Once a week · signed in only'],
    ['price_confirmed', 'Another driver gave your price a 👍.', 'At once', 'Once per report'],
    ['level_up', 'Your scout points reached a new level (says the level\'s scan reward, if it has one).', 'Checked every 15 min', 'Once per level'],
    ['game_badge', 'Someone earned an event badge.', 'Checked every 15 min', 'Once per badge'],
    ['bonus_points', 'You gave someone bonus points (not minus points). The reason is the text.', 'At once', 'Once per bonus'],
    ['place_approved', 'You suggested a place and it was approved.', 'At once', 'Once per suggestion'],
    ['car_invite', 'Someone invited you to share or take over a car.', 'At once', 'Only when the email has an account'],
    ['shared_activity', 'Someone else added a fill-up, service, ticket or mod to a car you share.', 'At once', 'Once per car and day'],
    ['weekly', 'Your week: fill-ups, money, km.', 'Sunday 18:00', 'Off unless switched on'],
    ['fillup_nudge', 'Much longer than usual since your last fill-up (4+ fill-ups in 180 days).', 'Your reminder time', 'Made on the phone, so not counted here'],
  ];
  function audText(r) {
    if (r.personal) return 'one person';
    const a = r.audience || {}, bits = [];
    if (a.platform) bits.push(a.platform === 'ios' ? '🍎 iPhone' : '🤖 Android');
    if (r.audience_lang) bits.push(r.audience_lang.toUpperCase());
    if (a.fuel) bits.push(a.fuel); if (a.region) bits.push(a.region);
    if (a.inactive_days) bits.push('away ' + a.inactive_days + '+ d'); if (a.below_build) bits.push('build < ' + a.below_build);
    if (a.signed_in != null) bits.push(a.signed_in ? 'signed in' : 'no account');
    return bits.length ? bits.join(' · ') : 'everyone';
  }
  async function pushOverview(box) {
    const h = '<h2 class="sec-h" style="margin-top:22px">📲 Push notifications</h2>';
    box.innerHTML = h + '<div class="loading">Loading…</div>';
    let v;
    try { v = await rpc('admin_push_overview'); }
    catch (e) { box.innerHTML = h + '<div class="none">Not set up yet. Run <b>supabase/push.sql</b> and <b>supabase/push_more.sql</b> in Supabase → SQL Editor.</div>'; return; }
    const by = v.by_lang || {}, kinds = v.kinds || {}, now = Date.now();
    const waiting = v.recent.filter((r) => r.sent_at == null && r.deliver_after && new Date(r.deliver_after) > now);
    const done = v.recent.filter((r) => !waiting.includes(r));
    const ks = Object.entries(kinds).sort((a, b) => b[1].sent - a[1].sent);
    box.innerHTML = h + `<div class="tiles">
        <div class="tile"><b>${v.devices}</b><span>Phones that can get pushes</span><em>LV ${by.lv || 0} · RU ${by.ru || 0} · EN ${by.en || 0}</em></div>
        <div class="tile"><b>${v.news_on}</b><span>With News on</span><em>${v.with_account} signed in</em></div>
        <div class="tile"><b>${v.price_alerts}</b><span>With price alerts</span><em>Have "your stations"</em></div>
        ${v.build ? `<div class="tile"><b>${v.build}</b><span>Newest app build</span><em>for "older than" targeting</em></div>` : ''}
      </div>
      <div class="card" style="margin-top:12px"><h3>🤖 Automatic notifications</h3><div style="overflow-x:auto"><table class="mini"><thead><tr><th>Kind</th><th>When it comes</th><th>Checked</th><th>Limit</th><th class="r">Switched on</th><th class="r">Sent 30 d</th><th class="r">Opened</th></tr></thead><tbody>${AUTO.map(([k, what, when, lim]) => {
        const x = kinds[k] || { sent: 0, opened: 0 }, on = (v.kinds_on || {})[k];
        return `<tr><td><b>${esc(KIND_NAME[k] || k)}</b></td><td>${esc(what)}</td><td>${esc(when)}</td><td class="muted">${esc(lim)}</td>
          <td class="r">${on == null ? '–' : on + ' / ' + v.devices}</td><td class="r">${k === 'fillup_nudge' ? '–' : x.sent}</td><td class="r">${k === 'fillup_nudge' ? '–' : x.opened + ' <span class="muted">(' + pct(x.opened, x.sent) + ')</span>'}</td></tr>`;
      }).join('')}</tbody></table></div>
        <p class="muted" style="font-size:13px;margin:10px 0 0">"Your stations" = ♥ on the map + 3+ fill-ups in 90 days. Home station = most fill-ups (${v.with_home ?? 0} of ${v.devices} phones have one; region filters use it). Everything automatic except icy roads waits for 08:00 at night, and each person gets at most 2 automatic pushes a day.</p></div>
      ${waiting.length ? `<div class="card" style="margin-top:12px"><h3>🕒 Scheduled</h3><table class="mini"><thead><tr><th>Goes out</th><th>What</th><th>To</th><th></th></tr></thead><tbody>${waiting.map((r) => `<tr>
        <td>${when(r.deliver_after)}</td><td>${esc(KIND_NAME[r.kind] || r.kind)}<div class="muted" style="font-size:12px">${esc(r.title || '')}</div></td><td>${esc(audText(r))}</td>
        <td class="r"><button class="btn2 btnsm" data-cancel="${r.id}">Cancel</button></td></tr>`).join('')}</tbody></table></div>` : ''}
      <div class="card" style="margin-top:12px"><h3>Taps in the last 30 days</h3>${ks.length ? `<table class="mini"><thead><tr><th>Kind</th><th class="r">Pushes</th><th class="r">Phones reached</th><th class="r">Opened</th><th class="r">Open rate</th></tr></thead><tbody>${ks.map(([k, x]) => `<tr>
        <td>${esc(KIND_NAME[k] || k)}</td><td class="r">${x.pushes}</td><td class="r">${x.sent}</td><td class="r">${x.opened}</td><td class="r"><b>${pct(x.opened, x.sent)}</b></td></tr>`).join('')}</tbody></table>` : '<div class="none" style="padding:14px">No pushes in the last 30 days.</div>'}
        <p class="muted" style="font-size:13px;margin:10px 0 0">Opened = someone tapped it (counted from app version 1.1.2+6). Automatic pushes never arrive 22:00–08:00 (except icy roads) and at most 2 a day per person; yours go out when you say.</p></div>
      <div class="card" style="margin-top:12px"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">Last pushes</h3>${done.length ? `<button class="btn2 btnsm" id="pushDel" disabled>🗑 Remove selected</button>` : ''}</div>${done.length ? `<table class="mini"><thead><tr><th style="width:28px"><input type="checkbox" id="pushAll" title="Select all"></th><th>When</th><th>What</th><th>To</th><th class="r">Sent</th><th class="r">Opened</th><th class="r">Failed</th></tr></thead><tbody>${done.map((r) => `<tr>
        <td><input type="checkbox" class="pushSel" value="${r.id}"></td><td>${when(r.sent_at || r.created_at)}</td><td>${esc(KIND_NAME[r.kind] || r.kind)}<div class="muted" style="font-size:12px">${esc(r.title || '')}${r.error ? ' · <span style="color:var(--danger,#e5484d)">' + esc(r.error) + '</span>' : ''}</div></td>
        <td>${esc(audText(r))}</td>
        <td class="r">${r.sent_at == null ? '<span class="muted">' + (r.deliver_after ? 'at ' + when(r.deliver_after) : 'waiting…') + '</span>' : r.sent_count ?? '…'}</td>
        <td class="r">${r.sent_at ? (r.opened || 0) + (r.sent_count ? ' <span class="muted">(' + pct(r.opened || 0, r.sent_count) + ')</span>' : '') : ''}</td><td class="r">${r.failed_count || 0}</td></tr>`).join('')}</tbody></table>` : '<div class="none" style="padding:14px">No pushes yet.</div>'}
        <p class="muted" style="font-size:13px;margin:10px 0 0">"Waiting…" for more than a minute: check the Database Webhook (push_outbox → send-push) and the FCM_SERVICE_ACCOUNT secret. Night-time automatic ones show the time they will go out. Failed = phones where the app was removed (they are cleaned up).</p></div>`;
    // Tick pushes and remove them from this list (kept on the server, so nothing repeats and the numbers stay right).
    const sel = () => [...box.querySelectorAll('.pushSel:checked')].map((c) => +c.value);
    const syncDel = () => { const n = sel().length; const b = $('pushDel'); if (b) { b.disabled = !n; b.textContent = n ? `🗑 Remove selected (${n})` : '🗑 Remove selected'; } };
    box.querySelectorAll('.pushSel').forEach((c) => c.onchange = syncDel);
    if ($('pushAll')) $('pushAll').onchange = (e) => { box.querySelectorAll('.pushSel').forEach((c) => (c.checked = e.target.checked)); syncDel(); };
    if ($('pushDel')) $('pushDel').onclick = async () => {
      const ids = sel(); if (!ids.length) return;
      if (!confirm(`Remove ${ids.length} push${ids.length === 1 ? '' : 'es'} from this list? They were already sent; the 30-day numbers stay.`)) return;
      if (await act(() => rpc('admin_hide_pushes', { p_ids: ids }), 'Removed')) pushOverview(box);
    };
    box.querySelectorAll('[data-cancel]').forEach((b) => b.onclick = async () => {
      if (!confirm('Cancel this scheduled push? Nobody gets it.')) return;
      if (await act(() => rpc('admin_cancel_push', { p_id: +b.dataset.cancel }), 'Cancelled')) pushOverview(box);
    });
  }

  // ---- The one editor: banner / push / both
  const AUD_LANG = [['', 'All'], ['lv', 'LV'], ['ru', 'RU'], ['en', 'EN']];
  const AUD_DEVICE = [['', '📱 All phones'], ['android', '🤖 Android only'], ['ios', '🍎 iPhone only']];
  const AUD_FUEL = [['', 'Any fuel'], ['petrol', 'Petrol'], ['diesel', 'Diesel'], ['lpg', 'LPG']];
  const AUD_REGION = [['', 'All Latvia'], ['riga', 'Rīga'], ['vidzeme', 'Vidzeme'], ['kurzeme', 'Kurzeme'], ['zemgale', 'Zemgale'], ['latgale', 'Latgale']];
  const AUD_AWAY = [['', 'Anyone'], ['7', 'Not opened 7+ days'], ['14', '14+ days'], ['30', '30+ days']];
  const AUD_ACC = [['', 'With or without account'], ['1', 'Signed in'], ['0', 'No account']];
  const OPENS = [['home', 'Home'], ['map', 'Map'], ['garage', 'Garage'], ['profile', 'Profile']];
  function editMessage(o) {
    const a = o.banner || null, tpl = o.tpl || null;
    const choices = [3, 7, 14, 30, 0];
    let days = 7;
    if (a) {
      if (!a.ends_at) days = 0;
      else { const left = Math.ceil((new Date(a.ends_at) - Date.now()) / 864e5); days = choices.find((d) => d && d >= left) || 30; }
    }
    let mode = o.mode || 'banner', kind = a ? a.kind : tpl ? tpl.kind || 'info' : 'info', lang = 'lv', open = tpl ? tpl.open || 'home' : 'home';
    const aud = { lang: '', fuel: '', region: '', away: '', acc: '', build: '' };
    let device = (o.platforms && o.platforms.length === 1 ? o.platforms[0] : '') || '';
    let later = false;
    const t = {};
    LANGS.forEach((l) => {
      t['title_' + l] = a ? a['title_' + l] || '' : tpl ? (tpl.title || {})[l] || '' : '';
      t['body_' + l] = a ? a['body_' + l] || '' : tpl ? (tpl.body || {})[l] || '' : '';
    });
    const link0 = a ? a.link_url || '' : tpl ? tpl.link || '' : '';
    const chips = (id, list, attr) => `<div class="chips" id="${id}">${list.map(([k, l]) => `<button data-${attr}="${k}">${l}</button>`).join('')}</div>`;
    const soon = new Date(Date.now() + 36e5); soon.setMinutes(0, 0, 0);
    const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
    openModal(`<div class="f"><h2 style="margin:0 0 6px;font-size:20px">${a ? 'Edit banner' : tpl ? esc(tpl.name) : 'New message'}</h2>
      <label>What is it</label><div class="seg" id="mMode" style="display:inline-flex"><button data-m="banner">📰 Home banner</button><button data-m="push">📲 Push</button><button data-m="both">📰 + 📲 Both</button></div>
      <div id="mBannerOpts"><label>Banner look</label>${chips('anKind', ANN_KINDS.map(([k, i, n]) => [k, i + ' ' + n]), 'k')}
        <div class="row" style="gap:8px;align-items:center;margin-top:10px"><label for="mHideBuild" style="margin:0">Hide in apps that already have build</label><input type="number" id="mHideBuild" min="1" max="99999" style="width:90px" placeholder="never" value="${o.belowBuild || ''}"></div>
        <div class="muted" style="font-size:12px" id="mHideHint">For a "new version" banner: the number after the + of the new version (1.1.4+8 → 8). Phones that have it don't see the banner, and neither does the website. Works in apps from build 8 on.</div></div>
      <label>Which phones</label>${chips('mDevice', AUD_DEVICE, 'v')}
      <div class="muted" style="font-size:12px" id="mDevHint">For the banner: the app and the website on that kind of phone. A computer shows only banners for all phones. A banner linking to Google Play is Android only by itself.</div>
      <label>Language</label><div class="seg" id="anLang" style="display:inline-flex">${LANGS.map((l) => `<button data-l="${l}">${l.toUpperCase()}${l === 'lv' ? ' *' : ''}</button>`).join('')}</div>
      <label for="anTitle">Title</label><input type="text" id="anTitle" maxlength="80">
      <label for="anBody">Text</label><textarea id="anBody" maxlength="500"></textarea>
      <label for="anLink">Link (optional, https://…)</label><input type="text" id="anLink" maxlength="300" value="${esc(link0)}">
      <div id="mBannerDays"><label>Show the banner for</label>${chips('anDays', choices.map((d) => [d, d ? d + ' days' : 'Until I end it']), 'd')}</div>
      <div id="mPushOpts">
        <label>Tapping the push opens</label>${chips('mOpen', OPENS, 'o')}
        <label>Who gets the push</label>
        ${chips('mLang', AUD_LANG, 'v')}${chips('mFuel', AUD_FUEL, 'v')}${chips('mRegion', AUD_REGION, 'v')}${chips('mAway', AUD_AWAY, 'v')}${chips('mAcc', AUD_ACC, 'v')}
        <div class="row" style="gap:8px;align-items:center;margin-top:6px"><label for="mBuild" style="margin:0">Only app builds older than</label><input type="number" id="mBuild" min="1" max="999" style="width:90px" placeholder="any"></div>
        <div class="aud" id="mCount">…</div>
        <div class="muted" style="font-size:12px">Region and fuel come from each phone's stations and chosen car; phones without them are left out of those filters. "Not opened" = the app wasn't started for that long.</div>
        <label>When</label><div class="seg" id="mWhen" style="display:inline-flex"><button data-w="0">Now</button><button data-w="1">Later</button></div>
        <input type="datetime-local" id="mAt" value="${local(soon)}" style="margin-top:6px">
      </div>
      <label>Preview</label><div id="anPrev"></div>
      <div class="msg" id="anMsg"></div>
      <div class="row" style="margin-top:14px"><button class="btn1" id="anSave"></button><button class="btn2" id="mTpl">💾 Save as template</button><button class="btn2" data-close>Cancel</button></div></div>`, (c) => {
      const q = (s) => c.querySelector(s);
      const hasPush = () => mode !== 'banner', hasBanner = () => mode !== 'push';
      const audience = () => {
        const x = {};
        if (device) x.platform = device; if (aud.fuel) x.fuel = aud.fuel; if (aud.region) x.region = aud.region;
        if (aud.away) x.inactive_days = +aud.away; if (aud.acc) x.signed_in = aud.acc === '1';
        const b = parseInt(q('#mBuild').value, 10); if (b > 0) x.below_build = b;
        return x;
      };
      let countTimer = 0, countSeq = 0, count = null;
      const recount = () => {
        clearTimeout(countTimer); q('#mCount').textContent = 'Counting…';
        countTimer = setTimeout(async () => {
          const my = ++countSeq;
          try {
            const n = await rpc('admin_push_audience_count', { p_lang: aud.lang || null, p_audience: audience() });
            if (my !== countSeq) return; count = n;
            q('#mCount').innerHTML = `📱 <b>${n}</b> phone${n === 1 ? '' : 's'} would get it <span class="muted">(with News switched on)</span>`;
          } catch (e) { if (my === countSeq) { count = null; q('#mCount').textContent = 'Could not count: run supabase/push_more.sql first.'; } }
        }, 300);
      };
      const mark = () => {
        c.querySelectorAll('#mMode button').forEach((b) => b.classList.toggle('on', b.dataset.m === mode));
        c.querySelectorAll('#anKind button').forEach((b) => b.classList.toggle('on', b.dataset.k === kind));
        c.querySelectorAll('#anLang button').forEach((b) => b.classList.toggle('on', b.dataset.l === lang));
        c.querySelectorAll('#anDays button').forEach((b) => b.classList.toggle('on', +b.dataset.d === days));
        c.querySelectorAll('#mOpen button').forEach((b) => b.classList.toggle('on', b.dataset.o === open));
        [['#mLang', 'lang'], ['#mFuel', 'fuel'], ['#mRegion', 'region'], ['#mAway', 'away'], ['#mAcc', 'acc']].forEach(([id, k]) =>
          c.querySelectorAll(id + ' button').forEach((b) => b.classList.toggle('on', b.dataset.v === aud[k])));
        c.querySelectorAll('#mDevice button').forEach((b) => b.classList.toggle('on', b.dataset.v === device));
        c.querySelectorAll('#mWhen button').forEach((b) => b.classList.toggle('on', (b.dataset.w === '1') === later));
        q('#mAt').hidden = !later;
        q('#mBannerOpts').hidden = q('#mBannerDays').hidden = !hasBanner();
        q('#mPushOpts').hidden = !hasPush();
        const verb = mode === 'push' ? (later ? '🕒 Schedule push' : '📲 Send push') : (a ? 'Save banner' : 'Publish banner') + (mode === 'both' ? (later ? ' + 🕒 push' : ' + 📲 push') : '');
        q('#anSave').textContent = verb;
        q('#anTitle').value = t['title_' + lang]; q('#anBody').value = t['body_' + lang];
        prev();
      };
      const prev = () => {
        const l = [lang, 'en', 'lv'].find((x) => (t['title_' + x] || '').trim()) || lang;
        const link = q('#anLink').value.trim();
        const banner = `<div class="ann ${kind}"><b>${ANN_ICON[kind] || 'ℹ️'} ${esc(t['title_' + l] || 'Title')}</b>${t['body_' + l] ? '<p>' + esc(t['body_' + l]) + '</p>' : ''}${link ? '<p style="color:var(--accent-ink);font-weight:700">' + esc(link) + ' ›</p>' : ''}</div>`;
        const push = `<div class="pushprev"><div class="ph"><span class="ic">M</span> MYKARR · now</div><b>${esc(t['title_' + l] || 'Title')}</b><p>${esc(t['body_' + l] || '')}</p></div>`;
        q('#anPrev').innerHTML = (hasBanner() ? banner : '') + (hasPush() ? push : '') +
          `<div class="muted" style="font-size:13px;margin-top:4px">${l !== lang ? 'No ' + lang.toUpperCase() + ' text yet: people with that language see ' + l.toUpperCase() + '.' : 'As shown in ' + l.toUpperCase() + '.'}</div>`;
      };
      const pick = (id, fn) => { q(id).onclick = (e) => { const b = e.target.closest('button'); if (b) { fn(b); mark(); } }; };
      pick('#mMode', (b) => { mode = b.dataset.m; if (hasPush()) recount(); });
      pick('#anKind', (b) => { kind = b.dataset.k; });
      pick('#anLang', (b) => { lang = b.dataset.l; });
      pick('#anDays', (b) => { days = +b.dataset.d; });
      pick('#mOpen', (b) => { open = b.dataset.o; });
      [['#mLang', 'lang'], ['#mFuel', 'fuel'], ['#mRegion', 'region'], ['#mAway', 'away'], ['#mAcc', 'acc']].forEach(([id, k]) => pick(id, (b) => { aud[k] = b.dataset.v; recount(); }));
      pick('#mDevice', (b) => { device = b.dataset.v; recount(); });
      pick('#mWhen', (b) => { later = b.dataset.w === '1'; });
      q('#mBuild').oninput = recount;
      q('#anTitle').oninput = () => { t['title_' + lang] = q('#anTitle').value; prev(); };
      q('#anBody').oninput = () => { t['body_' + lang] = q('#anBody').value; prev(); };
      q('#anLink').oninput = prev;
      const texts = () => {
        const title = {}, body = {};
        LANGS.forEach((l) => { if (t['title_' + l].trim()) title[l] = t['title_' + l].trim(); if (t['body_' + l].trim()) body[l] = t['body_' + l].trim(); });
        return { title, body };
      };
      const err = (s) => { const m = q('#anMsg'); m.className = 'msg err'; m.textContent = s; };
      q('#mTpl').onclick = async () => {
        if (!t.title_lv.trim()) { err('The Latvian title is required.'); lang = 'lv'; mark(); return; }
        const name = prompt('Template name', tpl && tpl.savedId ? tpl.name : (t.title_lv || '').slice(0, 40));
        if (!name || !name.trim()) return;
        const link = q('#anLink').value.trim();
        const { title, body } = texts();
        const id = await act(() => rpc('admin_save_push_template', { p_id: tpl && tpl.savedId && name.trim() === tpl.name ? tpl.savedId : null, p_name: name.trim(),
          p_title: title, p_body: body, p_link: link || (open !== 'home' ? 'open:' + open : null), p_banner_kind: hasBanner() ? kind : null }), 'Template saved');
        if (id) templatesBox($('tplBox'));
      };
      q('#anSave').onclick = async () => {
        q('#anMsg').className = 'msg';
        if (!t.title_lv.trim()) { err('The Latvian title is required.'); lang = 'lv'; mark(); return; }
        const link = q('#anLink').value.trim();
        if (link && !/^https:\/\//.test(link)) { err('The link must start with https://'); return; }
        let at = null;
        if (hasPush() && later) {
          at = new Date(q('#mAt').value);
          if (isNaN(at) || at < Date.now() + 6e4) { err('Pick a time in the future.'); return; }
        }
        if (hasPush()) {
          if (count === 0) { err('Nobody matches this audience.'); return; }
          const who = (count != null ? count + ' phone' + (count === 1 ? '' : 's') : 'these phones') + ' (' + audText({ audience_lang: aud.lang, audience: audience() }) + ')';
          if (!confirm((at ? 'Schedule this push for ' + at.toLocaleString() + ' to ' : 'Send this push now to ') + who + '?' + (at ? ' You can cancel it until then.' : ' It can\'t be taken back.'))) return;
        }
        q('#anSave').disabled = true;
        if (hasBanner()) {
          const params = { p_id: a ? a.id : null, p_kind: kind, p_link_url: link, p_days: days };
          LANGS.forEach((l) => { params['p_title_' + l] = t['title_' + l]; params['p_body_' + l] = t['body_' + l]; });
          const id = await act(() => rpc('admin_save_announcement', params), a ? 'Saved' : 'Published');
          if (!id) { q('#anSave').disabled = false; return; }
          // which phones see it (device_targeting.sql); older servers without it just show it to everyone
          try { await rpc('admin_set_announcement_platforms', { p_id: typeof id === 'number' ? id : a ? a.id : id, p_platforms: device ? [device] : [] }); } catch (_) {}
          const hb = parseInt(q('#mHideBuild').value, 10);
          if (hb > 0 || (o.belowBuild && !(hb > 0))) { try { await rpc('admin_set_announcement_build', { p_id: typeof id === 'number' ? id : a ? a.id : id, p_build: hb > 0 ? hb : null }); } catch (_) {} }
        }
        if (hasPush()) {
          const { title, body } = texts();
          const data = { open }; if (link) data.link = link;
          const ok = await act(() => rpc('admin_queue_push', { p_title: title, p_body: body, p_lang: aud.lang || null, p_data: data, p_kind: 'news', p_audience: audience(), p_at: at ? at.toISOString() : null }),
            at ? '🕒 Push scheduled' : '📲 Push queued: it goes out within a minute');
          if (!ok) { q('#anSave').disabled = false; return; }
        }
        closeModal(); loaders.news();
      };
      mark();
      if (hasPush()) recount();
    });
  }

  // ================================================================== PEOPLE (supabase/admin_people.sql; falls back to admin_find_users)
  const roleLabel = (u) => u.role === 'admin' ? 'Admin' : u.role === 'team' ? 'MYKARR team' : u.role === 'trusted' ? (u.given ? 'Trusted scout' : 'Trusted scout (earned)') : 'Member';
  const P_LVL = ['🌱', '🧭', '🥾', '🗺️', '🚩', '👑'];
  const P_LVL_NAME = ['Rookie', 'Scout', 'Pathfinder', 'Navigator', 'Road captain', 'Legend'];
  const ago = (d) => {
    if (!d) return 'never';
    const m = (Date.now() - new Date(d)) / 6e4;
    if (m < 2) return 'just now'; if (m < 60) return Math.round(m) + ' min ago';
    if (m < 1440) return Math.round(m / 60) + ' h ago'; const dd = Math.round(m / 1440);
    return dd === 1 ? 'yesterday' : dd < 60 ? dd + ' days ago' : day(d);
  };
  const daysSince = (d) => d ? (Date.now() - new Date(d)) / 864e5 : Infinity;
  const P_FILTERS = [
    ['all', 'Everyone', () => true],
    ['active', '🟢 Active 7 d', (u) => daysSince(u.last_active) <= 7],
    ['new', '🆕 New 14 d', (u) => daysSince(u.created_at) <= 14],
    ['sleeping', '💤 Sleeping 30+ d', (u) => daysSince(u.last_active) > 30],
    ['testers', '🧪 Testers', (u) => !!u.tester],
    ['push', '🔔 Push on', (u) => u.push_on],
    ['oldapp', '📱 Old app', (u, latest) => u.build != null && latest && u.build < latest],
    ['trusted', '✅ Trusted', (u) => u.role === 'trusted'],
    ['team', '⭐ Team', (u) => u.role === 'team' || u.role === 'admin'],
    ['flagged', '⚠ Fair play', (u) => u.flagged || u.contradicted > 0 || u.excluded],
    ['notes', '📝 With a note', (u) => !!u.note],
    ['roles', '🏷 With a type', (u) => !!(u.roles && u.roles.length)],
    ['blocked', '⛔ Blocked', (u) => u.blocked],
  ];
  const P_SORTS = [['active', 'Last active'], ['joined', 'Newest'], ['points', 'Points'], ['reports', 'Price reports'], ['days', 'Active days (30 d)']];
  const pState = { filter: 'all', sort: 'active', q: '', show: 100, rows: null };
  try { Object.assign(pState, JSON.parse(localStorage.getItem('mk_people') || '{}'), { rows: null, show: 100 }); } catch (_) {}
  const pSave = () => { try { localStorage.setItem('mk_people', JSON.stringify({ filter: pState.filter, sort: pState.sort })); } catch (_) {} };
  const pIcon = (u) => u.blocked ? '⛔' : u.role === 'admin' ? '🛡️' : u.role === 'team' ? '⭐' : u.role === 'trusted' ? '✅' : '👤';

  async function peopleRows(force) {
    if (pState.rows && !force) return pState.rows;
    try { pState.rows = await rpc('admin_people'); pState.rich = true; }
    catch (e) {
      // admin_people.sql not run yet: the old list, so the tab still works
      const old = await rpc('admin_find_users', { p_query: '' });
      pState.rows = old.map((u) => ({ ...u, last_active: u.last_sign_in_at, days30: 0, points: null }));
      pState.rich = false;
    }
    return pState.rows;
  }

  loaders.people = async function (force) {
    const el = $('tab-people'); loading(el);
    let rows; try { rows = await peopleRows(force !== false && force !== undefined ? true : !pState.rows); } catch (e) { failed(el, e); return; }
    try { await loadRoles(); } catch (_) { /* roles.sql not run yet */ }
    const latest = Math.max(0, ...rows.map((u) => u.build || 0)) || null;
    const n = (f) => rows.filter((u) => P_FILTERS.find((x) => x[0] === f)[2](u, latest)).length;
    const tiles = [['all', 'Accounts', rows.length], ['active', 'Active 7 days', n('active')], ['new', 'New 14 days', n('new')],
      ['push', 'Push on', n('push')], ['testers', 'From the tester list', n('testers')], ['sleeping', 'Sleeping 30+ days', n('sleeping')]];
    el.innerHTML = `${pState.rich ? '' : '<div class="card" style="border-color:var(--orange)">⚠ Run <b>supabase/admin_people.sql</b> in Supabase → SQL Editor to see activity, points, cars, phones and testers here.</div>'}
      <div class="tiles" id="pTiles" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:10px;margin-bottom:12px">
        ${tiles.map(([f, t, v]) => `<button class="card" data-f="${f}" style="text-align:left;cursor:pointer;margin:0;padding:12px 14px;${pState.filter === f ? 'border-color:var(--accent)' : ''}">
          <div style="font-size:26px;font-weight:800">${v}</div><div class="muted" style="font-size:13px">${t}</div></button>`).join('')}</div>
      <div class="row" style="gap:8px;flex-wrap:wrap"><input type="search" class="grow" id="pq" placeholder="Search name, email or note…" value="${esc(pState.q)}"
          style="font:inherit;color:var(--fg);background:var(--bg);border:1.5px solid var(--line);border-radius:12px;padding:11px 14px;min-width:220px">
        <select id="pSort" style="font:inherit;color:var(--fg);background:var(--bg);border:1.5px solid var(--line);border-radius:12px;padding:10px 12px">
          ${P_SORTS.map(([k, t]) => `<option value="${k}" ${pState.sort === k ? 'selected' : ''}>Sort: ${t}</option>`).join('')}</select>
        <button class="btn2" id="pRe">↻</button></div>
      <div class="chips" id="pF" style="margin:10px 0">${P_FILTERS.map(([k, t]) => `<button data-f="${k}" class="${pState.filter === k ? 'on' : ''}">${t} <span class="muted">${n(k)}</span></button>`).join('')}</div>
      <div id="pList"></div>`;
    const draw = () => {
      const f = P_FILTERS.find((x) => x[0] === pState.filter) || P_FILTERS[0];
      const q = pState.q.toLowerCase();
      let list = rows.filter((u) => f[2](u, latest) && (!q || [u.email, u.nickname, u.note].some((s) => s && s.toLowerCase().includes(q))));
      const by = { active: (u) => -new Date(u.last_active || 0), joined: (u) => -new Date(u.created_at), points: (u) => -(u.points || 0), reports: (u) => -(u.reports || 0), days: (u) => -(u.days30 || 0) }[pState.sort];
      list.sort((a, b) => by(a) - by(b));
      const box = $('pList');
      if (!list.length) { box.innerHTML = '<div class="none">Nobody here.</div>'; return; }
      box.innerHTML = '<div class="list">' + list.slice(0, pState.show).map((u) => {
        const c = [];
        if (u.cars_own || u.cars_member) c.push(`🚗 ${u.cars_own + u.cars_member}${u.cars_member || u.cars_shared_out ? ' · 👥' : ''}`);
        else if (pState.rich) c.push('<span style="color:var(--orange)">🚗 no car</span>');
        if (pState.rich) c.push(u.phones ? `📱 ${esc(u.version || '?')}${latest && u.build && u.build < latest ? ' <span style="color:var(--orange)">old</span>' : ''}` : '📱 no phone yet');
        if (u.phones) c.push(u.push_on ? '🔔' : '🔕');
        if (u.lang) c.push(u.lang.toUpperCase());
        const typeChips = (u.roles || []).map((k) => roleData && roleData.byKey[k] ? roleChip(roleData.byKey[k]) : '').join(' ');
        if (u.tester) c.push(u.tester.unsubscribed ? '🧪 tester · unsubscribed' : u.tester.platform === 'ios' ? '🍎 iPhone list' : u.tester.in_play ? '🧪 tester' : '🧪 signed up');
        if (u.referred) c.push('🎁 invited');
        if (u.reports) c.push(`💶 ${u.reports}${u.backed ? ' (' + u.backed + ' backed)' : ''}`);
        if (u.contradicted) c.push(`<span style="color:var(--red)">⚠ ${u.contradicted} contradicted</span>`);
        if (u.flagged) c.push('<span style="color:var(--orange)">⚠ fair play</span>');
        if (u.excluded) c.push('🚫 points paused');
        const lv = u.points == null ? '' : `<div style="text-align:right;white-space:nowrap"><div style="font-weight:800">${P_LVL[u.level || 0]} ${u.points}</div><div class="muted" style="font-size:12px">${P_LVL_NAME[u.level || 0]}</div></div>`;
        return `<div class="item click" data-u="${u.user_id}"><div style="font-size:20px">${pIcon(u)}</div>
          <div class="main"><div class="t">${esc(u.nickname || u.email)}${u.nickname ? ' <span class="muted" style="font-weight:400">· ' + esc(u.email) + '</span>' : ''}${u.blocked ? ' <span class="chip r">Blocked</span>' : u.role !== 'member' ? ' <span class="chip t">' + roleLabel(u) + '</span>' : ''} ${typeChips}</div>
          <div class="s">${c.join(' · ')}</div>
          <div class="s">Active ${ago(u.last_active)}${pState.rich ? ' · ' + (u.days30 || 0) + ' days of last 30' : ''} · joined ${day(u.created_at)}</div>
          ${u.note ? `<div class="s" style="color:var(--accent-ink)">📝 ${esc(u.note.length > 90 ? u.note.slice(0, 90) + '…' : u.note)}</div>` : ''}</div>${lv}</div>`;
      }).join('') + '</div>' + (list.length > pState.show ? `<div class="row" style="justify-content:center;margin-top:10px"><button class="btn2" id="pMore">Show more (${list.length - pState.show})</button></div>` : '');
      box.querySelectorAll('[data-u]').forEach((it) => it.onclick = () => openUser(it.dataset.u));
      if ($('pMore')) $('pMore').onclick = () => { pState.show += 100; draw(); };
    };
    const setF = (f) => { pState.filter = f; pState.show = 100; pSave(); loaders.people(false); };
    $('pTiles').onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) setF(b.dataset.f); };
    $('pF').onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) setF(b.dataset.f); };
    $('pSort').onchange = () => { pState.sort = $('pSort').value; pSave(); draw(); };
    $('pq').oninput = () => { pState.q = $('pq').value.trim(); pState.show = 100; clearTimeout(draw._t); draw._t = setTimeout(draw, 150); };
    $('pRe').onclick = () => loaders.people(true);
    draw();
  };

  // ---- one account, in a side panel (opened from People, Prices, Ratings)
  const drawer = $('drawer'), drawerBg = $('drawerBg');
  function closeDrawer() { drawer.classList.remove('on'); drawerBg.classList.remove('on'); if (drawerDirty && $('tab-people').classList.contains('on')) loaders.people(true); drawerDirty = false; }
  drawerBg.onclick = closeDrawer;
  let drawerUser = null, drawerDirty = false, drawerTab = 'overview';
  const TL = {
    app: '📱 Used the app', fuel: '⛽ Added a fill-up', service: '🔧 Added a service', reminder: '⏰ Added a reminder', mileage: '📏 Added mileage',
    modification: '🛠 Added a mod', ticket: '🧾 Added a ticket', price: '💶 Reported a price', confirm: '👍 Confirmed a price', rating: '⭐ Rated',
    scan: '📸 Scanned a receipt', scan_failed: '📸 Scan failed', suggest_pending: '📍 Suggested (waiting)', suggest_approved: '📍 Suggestion approved',
    suggest_rejected: '📍 Suggestion rejected', bonus: '🎁 Bonus points', push_open: '🔔 Opened a push',
  };
  async function openUser(id, tab) {
    if (drawerUser !== id) drawerTab = 'overview';
    if (tab) drawerTab = tab;
    drawerUser = id;
    drawer.classList.add('on'); drawerBg.classList.add('on');
    if (!drawer.querySelector('h2')) drawer.innerHTML = '<div class="loading">Loading…</div>';
    let d, P = null;
    try {
      await loadNames();
      [d, P] = await Promise.all([rpc('admin_user_detail', { p_user: id }), rpc('admin_person', { p_user: id }).catch(() => null)]);
    } catch (e) { failed(drawer, e); return; }
    if (drawerUser !== id) return;
    const row = (pState.rows || []).find((u) => u.user_id === id) || {};
    const name = d.nickname || d.email || '?';
    const role = d.role || 'member', given = !!d.given, current = given ? role : 'member';
    const used = d.scans_used || 0, extra = d.scans_extra || 0;
    const G = P && P.game, lv = G ? G.level.level : (row.level || 0);
    const reload = () => { drawerDirty = true; openUser(id); };
    const TABS = [['overview', 'Overview'], ['game', '🎮 Game'], ['map', '🗺 Map help'], ['cars', '🚗 Cars'], ['phone', '📱 Phone'], ['emails', '✉ Emails'], ['account', '🛡 Account']];
    const pushOk = P && P.phones.some((x) => x.push);
    const opt = (v, t, s) => `<label class="radio ${current === v ? 'on' : ''}"><input type="radio" name="role" value="${v}" ${current === v ? 'checked' : ''}><div><b>${t}</b><small>${s}</small></div></label>`;
    const sec = {};
    // --- Overview
    const tl = P ? P.timeline : [];
    let lastDay = '';
    sec.overview = !P ? '<p class="muted">Run supabase/admin_people.sql to see the timeline, notes and more.</p>' : `
      <h3>📝 Note <span class="muted" style="font-weight:400;font-size:13px">only admins see it</span></h3>
      <textarea id="dNote" rows="3" style="width:100%;font:inherit;color:var(--fg);background:var(--bg2);border:1.5px solid var(--line);border-radius:12px;padding:10px" placeholder="e.g. Tests on a Pixel 8, found the scan bug">${esc(P.note ? P.note.text : '')}</textarea>
      <div class="row" style="margin:6px 0 0"><button class="btn2 btnsm" id="dNoteSave">Save note</button><span class="muted" style="font-size:13px">${P.note ? 'saved ' + when(P.note.updated_at) : ''}</span></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(130px,100%),1fr));gap:8px;margin-top:14px">
        ${[[row.days30 ?? '—', 'active days / 30'], [G ? G.total : '—', 'points'], [d.reports ? d.reports.length : 0, 'price reports'], [P.cars.length, 'cars']].map(([v, t]) => `<div class="card" style="margin:0;padding:10px;text-align:center"><div style="font-size:20px;font-weight:800">${v}</div><div class="muted" style="font-size:12px">${t}</div></div>`).join('')}</div>
      ${P.referred_by ? `<p class="muted" style="font-size:14px">🎁 Invited by <b>${esc(P.referred_by.name || '?')}</b> · ${day(P.referred_by.at)}</p>` : ''}
      ${P.referred ? `<p class="muted" style="font-size:14px">📣 Brought ${P.referred} ${P.referred === 1 ? 'person' : 'people'} with their invite code</p>` : ''}
      <h3>Latest activity</h3>${tl.length ? '<div class="list">' + tl.map((t) => {
        const k = dayKey(t.at); let head = '';
        if (k !== lastDay) { lastDay = k; head = `<div class="grp">${when(t.at).replace(/ \d\d:\d\d$/, '')}</div>`; }
        let what = '';
        if (t.what === 'price' || t.what === 'confirm') what = (names.station ? names.station(t.ref) : t.ref) + ' · ' + esc(t.detail || '');
        else if (t.what === 'rating' && t.ref) { const [k2, ...r] = t.ref.split(':'); what = esc(names.title(names.get(k2, r.join(':')), k2) || t.ref) + ' ' + esc(t.detail || ''); }
        else if (t.detail) what = esc(t.detail);
        return head + `<div class="item"><div class="main"><div class="t" style="font-weight:600">${TL[t.what] || esc(t.what)}</div>${what ? `<div class="s">${what}</div>` : ''}</div><div class="s">${hm(t.at)}</div></div>`;
      }).join('') + '</div>' : '<div class="muted">Nothing in the last 120 days.</div>'}`;
    // --- Game
    sec.game = !G ? '<p class="muted">Run supabase/admin_people.sql.</p>' : `
      <div class="card" style="margin:10px 0;display:flex;gap:14px;align-items:center"><div style="font-size:40px">${P_LVL[lv]}</div>
        <div><div style="font-size:22px;font-weight:800">${G.total} points</div><div class="muted">${P_LVL_NAME[lv]}${G.level.next ? ' · ' + (G.level.next - G.total) + ' to ' + P_LVL_NAME[Math.min(lv + 1, 5)] : ''} · week ${G.week} · month ${G.month}</div></div></div>
      <div class="row" style="gap:8px"><button class="btn1" id="dGive">🎁 Give points</button><button class="btn2" id="dExcl">🚫 Don't count…</button></div>
      <h3>Last 30 days</h3>${Object.keys(G.kinds30).length ? `<table class="mini"><tbody>${Object.entries(G.kinds30).map(([k, v]) => `<tr><td>${esc((G_KINDS[k] || k).replace(/ \(.*\)/, ''))}</td><td class="r">${v.n}×</td><td class="r"><b>+${v.points}</b></td></tr>`).join('')}</tbody></table>` : '<div class="muted">No points in 30 days.</div>'}
      <h3>Bonus points</h3>${G.bonuses.length ? '<div class="list">' + G.bonuses.map((b) => `<div class="item"><div class="main"><div class="t">${b.points > 0 ? '+' : ''}${b.points} · ${esc(b.reason || '')}</div><div class="s">${when(b.created_at)}</div></div><button class="btn2 btnsm" data-bdel="${b.id}">Undo</button></div>`).join('') + '</div>' : '<div class="muted">None</div>'}
      <h3>Not counted</h3>${G.exclusions.length ? '<div class="list">' + G.exclusions.map((x) => `<div class="item"><div class="main"><div class="t">${esc(x.kinds.join(', '))}</div><div class="s">${day(x.from_at)} – ${day(x.to_at)} · ${esc(x.reason || '')}</div></div><button class="btn2 btnsm" data-xdel="${x.id}">Count again</button></div>`).join('') + '</div>' : '<div class="muted">None</div>'}`;
    // --- Map help (as before)
    sec.map = `<h3>Price reports (last 30)</h3><div id="dReports"></div><h3>Ratings (last 30)</h3><div id="dRatings"></div><h3>Place suggestions (last 10)</h3><div id="dSugg"></div>`;
    // --- Cars
    sec.cars = !P ? '<p class="muted">Run supabase/admin_people.sql.</p>' : (P.cars.length ? '<div class="list">' + P.cars.map((c) => `<div class="item"><div style="font-size:20px">🚗</div><div class="main"><div class="t">${esc(c.name || 'Car')} ${c.plate ? '<span class="chip n">' + esc(c.plate) + '</span>' : ''}</div>
        <div class="s">${c.role === 'owner' ? 'Owner' : 'Shared with them'}${c.members > 1 ? ' · 👥 ' + c.members + ' people' : ''} · ${c.items} records${c.members > 1 ? ' (' + c.theirs + ' by them)' : ''}</div></div></div>`).join('') + '</div>' : '<div class="none">No car yet.</div>');
    // --- Phone
    const KN = typeof KIND_NAME === 'object' ? KIND_NAME : {};
    sec.phone = !P ? '<p class="muted">Run supabase/admin_people.sql.</p>' : `
      ${P.phones.length ? '<div class="list">' + P.phones.map((x) => {
        const off = Object.entries(x.kinds || {}).filter(([, v]) => v === false).map(([k]) => KN[k] || k);
        return `<div class="item"><div style="font-size:20px">${x.platform === 'ios' ? '🍎' : '🤖'}</div><div class="main"><div class="t">${esc(x.version || '?')} · ${esc((x.lang || '').toUpperCase())} · ${x.push ? '🔔 push on' : '🔕 no push'}</div>
          <div class="s">Last opened ${ago(x.updated_at)} · first ${day(x.created_at)}${x.home_station ? ' · 🏠 ' + names.station(x.home_station) : ''}${x.favourites ? ' · ♥ ' + x.favourites : ''}</div>
          ${off.length ? `<div class="s">Switched off: ${off.map(esc).join(', ')}</div>` : ''}</div></div>`;
      }).join('') + '</div>' : '<div class="none">No phone has opened the new app with this account yet (phones show up from version 1.1.2).</div>'}
      <div class="row" style="margin-top:10px"><button class="btn1" id="dPush" ${pushOk ? '' : 'disabled title="No phone with push on"'}>📲 Send them a push</button></div>
      <h3>Pushes they got (last 15)</h3>${P.pushes.length ? '<div class="list">' + P.pushes.map((x) => `<div class="item"><div class="main"><div class="t">${esc(x.title || x.kind)}</div><div class="s">${esc(KN[x.kind] || x.kind)} · ${x.sent_at ? when(x.sent_at) : 'waiting'}${x.automatic ? ' · 🤖 automatic' : ''}</div></div>${x.opened ? '<span class="chip g">Opened</span>' : ''}</div>`).join('') + '</div>' : '<div class="muted">None</div>'}`;
    // --- Emails
    const T = P && P.tester;
    sec.emails = !P ? '<p class="muted">Run supabase/admin_people.sql.</p>' : !T ? '<div class="none">Not on the tester list (made an account without signing up on the website).</div>' : `
      <div class="list">${[
        ['Signed up', day(T.signed_up) + ' · ' + (T.platform === 'ios' ? '🍎 iPhone' : '🤖 Android') + (T.source ? ' · via ' + esc(T.source) : '')],
        ['Added in Play', T.in_play ? day(T.in_play) : '—'], ['Invited', T.invited ? when(T.invited) : '—'],
        ['Reminders', T.reminders ? T.reminders + ' · last ' + when(T.reminded) : '—'], ['Welcome back', T.welcomed ? when(T.welcomed) : '—'],
        ['Newsletter', T.newsletter ? '✅ yes' : 'no'], ['Unsubscribed', T.unsubscribed ? '⛔ ' + when(T.unsubscribed) : 'no']]
        .map(([k, v]) => `<div class="item"><div class="main"><div class="s">${k}</div></div><div>${v}</div></div>`).join('')}</div>
      <h3>Campaigns</h3>${T.campaigns.length ? '<div class="list">' + T.campaigns.map((c) => `<div class="item"><div class="main"><div class="t">${esc(c.name)}</div><div class="s">${when(c.sent_at)}</div></div>${c.ok ? '<span class="chip g">Sent</span>' : '<span class="chip r">Failed</span>'}</div>`).join('') + '</div>' : '<div class="muted">None yet</div>'}`;
    // --- Account (as before)
    sec.account = `<h3>🏷 Account types</h3><div id="dRoles"><div class="loading">Loading…</div></div><h3>Main role</h3>
      ${role === 'admin' ? '<p class="muted">Admin accounts can only be changed in Supabase.</p>' :
        opt('member', role === 'trusted' && !given ? 'Trusted scout (earned)' : 'Member', 'No role given. Trust can still be earned (15 days, 5 backed reports on 3 days).') +
        opt('trusted', 'Trusted scout', 'Their price reports count as confirmed at once.') +
        opt('team', 'MYKARR team', 'Shown as MYKARR team; reports confirmed at once.')}
      ${role === 'admin' ? '' : `<h3>Block from the map</h3>
      <div class="sw ${d.blocked ? 'on' : ''}"><div><b>${d.blocked ? '⛔ Blocked' : 'Not blocked'}</b><div class="muted" style="font-size:14px">${d.blocked && d.block_reason ? '“' + esc(d.block_reason) + '” · ' : ''}Blocked accounts can't report prices, confirm, rate or suggest places. Blocking hides their last 14 days of reports and all ratings.</div></div>
        <button class="${d.blocked ? 'btn2' : 'btn1'}" id="dBlock" style="${d.blocked ? '' : 'background:var(--red);color:#fff'}">${d.blocked ? 'Unblock' : 'Block'}</button></div>`}
      <h3>Scans this month</h3>
      <div class="sw" style="border-color:var(--line)"><div><b>${used} of ${30 + extra} used</b><div class="muted" style="font-size:14px">${extra ? '+' + extra + ' extra this month' : 'No extra scans'}</div></div>
        <div class="row" style="margin:0"><button class="btn2" id="dScMinus" ${extra ? '' : 'disabled'}>−10</button><button class="btn1" id="dScPlus">+10</button></div></div>
      <h3>Their data (GDPR)</h3><p class="muted" style="font-size:14px">If they ask what MYKARR keeps about them: download it and send them the file. Deleting an account stays in Supabase → Authentication.</p>
      <button class="btn2" id="dExport" ${P ? '' : 'disabled'}>⬇ Download their data</button>`;

    drawer.innerHTML = `<div class="row" style="justify-content:space-between;margin:0;align-items:flex-start"><div><h2>${pIcon(row.role ? row : { role, blocked: d.blocked })} ${esc(name)}</h2>
        <div class="muted">${esc(d.email || '')} <button class="btn2 btnsm" id="dCopy" title="Copy email">📋</button></div></div><button class="btn2 btnsm" id="dClose">✕ Close</button></div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin:8px 0">
        <span class="chip t">${roleLabel({ role, given })}</span>${d.blocked ? '<span class="chip r">Blocked</span>' : ''}
        ${G ? `<span class="chip n">${P_LVL[lv]} ${P_LVL_NAME[lv]} · ${G.total}</span>` : ''}
        <span class="chip n">Joined ${day(d.created_at)}</span><span class="chip n">Active ${ago(row.last_active || d.last_sign_in_at)}</span></div>
      <div class="seg" id="dTabs" style="flex-wrap:wrap;margin:6px 0 4px">${TABS.map(([k, t]) => `<button data-t="${k}" class="${drawerTab === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div id="dBody">${sec[drawerTab] || sec.overview}</div>`;

    $('dClose').onclick = closeDrawer;
    $('dCopy').onclick = () => { navigator.clipboard.writeText(d.email || '').then(() => toast('Email copied')); };
    $('dTabs').onclick = (e) => { const b = e.target.closest('button'); if (b) { drawerTab = b.dataset.t; openUser(id); } };
    const on = (sel, fn) => { const x = drawer.querySelector(sel); if (x) x.onclick = fn; };
    on('#dNoteSave', async () => { if (await act(() => rpc('admin_save_note', { p_user: id, p_note: $('dNote').value }), 'Note saved')) reload(); });
    on('#dGive', () => giveBonus(id, name, reload));
    on('#dExcl', () => excludeDialog({ users: [[id, name]], kinds: ['price', 'pioneer', 'confirm', 'thanked'], why: '' }, reload));
    drawer.querySelectorAll('[data-bdel]').forEach((b) => b.onclick = async () => { if (confirm('Take these bonus points back?') && await act(() => rpc('admin_delete_bonus', { p_id: +b.dataset.bdel }), 'Undone')) reload(); });
    drawer.querySelectorAll('[data-xdel]').forEach((b) => b.onclick = async () => { if (confirm('Count these points again?') && await act(() => rpc('admin_delete_exclusion', { p_id: +b.dataset.xdel }), 'Counted again')) reload(); });
    on('#dPush', () => pushPerson(id, name, P.phones[0] && P.phones[0].lang));
    drawer.querySelectorAll('input[name=role]').forEach((r) => r.onchange = async () => {
      if (await act(() => rpc('admin_set_role', { p_user: id, p_role: r.value === 'member' ? null : r.value }), 'Saved')) reload();
    });
    on('#dBlock', async () => {
      if (d.blocked) { if (await act(() => rpc('admin_unblock_user', { p_user: id }), 'Unblocked; their hidden reports and ratings are back')) reload(); return; }
      const reason = await askReason('Block ' + name + ' from the map?', 'Block');
      if (reason == null) return;
      const r = await act(() => rpc('admin_block_user', { p_user: id, p_reason: reason.trim() || null }));
      if (r) { toast('Blocked · hid ' + (r.reports || 0) + ' price reports and ' + (r.ratings || 0) + ' ratings'); reload(); }
    });
    on('#dScPlus', async () => { if (await act(() => rpc('admin_give_scans', { p_user: id, p_extra: 10 }), '+10 scans this month')) reload(); });
    on('#dScMinus', async () => { if (await act(() => rpc('admin_give_scans', { p_user: id, p_extra: -10 }), '−10 scans')) reload(); });
    on('#dExport', async () => {
      const data = await act(() => rpc('admin_person_export', { p_user: id })); if (!data) return;
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = 'mykarr-data-' + (d.email || id).replace(/[^a-z0-9]+/gi, '-') + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      rpc('admin_person_exported', { p_user: id }).catch(() => {});
      toast('Downloaded. Send it to them by email; don\'t put it anywhere public.');
    });
    if (drawerTab === 'account' && $('dRoles')) userRolesBox($('dRoles'), id, reload);
    if (drawerTab === 'map') {
      reportList($('dReports'), (d.reports || []).map((r) => ({ ...r, user_id: id })), reload, false);
      ratingList($('dRatings'), (d.ratings || []).map((r) => ({ ...r, user_id: id })), reload, false);
      const sg = d.suggestions || [];
      $('dSugg').innerHTML = sg.length ? '<div class="list">' + sg.map((s) => `<div class="item"><div class="main"><div class="t">${esc(KIND[s.kind] || s.kind)} · ${esc(s.name || '')}</div><div class="s">${esc(s.what)} · ${esc(s.status)} · ${day(s.created_at)}</div></div></div>`).join('') + '</div>' : '<div class="muted">None</div>';
    }
  }

  function pushPerson(id, name, lang) {
    openModal(`<div class="f"><h2 style="margin:0 0 6px;font-size:20px">📲 Push to ${esc(name)}</h2>
      <p class="muted" style="font-size:14px;margin:0">Goes to all their phones within a minute${lang ? ' · their app is in ' + esc(lang.toUpperCase()) : ''}. It counts as News, so it only arrives if their News switch is on.</p>
      <label for="ppT">Title</label><input type="text" id="ppT" maxlength="80" placeholder="e.g. Paldies par testēšanu! 🙌">
      <label for="ppB">Text</label><textarea id="ppB" rows="3" maxlength="240" style="width:100%;font:inherit"></textarea>
      <label for="ppO">Tap opens</label><select id="ppO"><option value="home">Home</option><option value="map">Map</option><option value="garage">Garage</option><option value="profile">Profile</option></select>
      <div class="row" style="margin-top:14px"><button class="btn1" id="ppGo">Send</button><button class="btn2" data-close>Cancel</button></div></div>`, (c) => {
      c.querySelector('#ppGo').onclick = async () => {
        const t = c.querySelector('#ppT').value.trim(), b = c.querySelector('#ppB').value.trim();
        if (!t) { toast('Write a title'); return; }
        const all = { lv: t, en: t, ru: t }, body = { lv: b, en: b, ru: b };
        if (await act(() => rpc('admin_push_person', { p_user: id, p_title: all, p_body: body, p_open: c.querySelector('#ppO').value }), '📲 Push queued')) { closeModal(); openUser(id, 'phone'); }
      };
    });
  }

  // ================================================================== PRICES
  let priceMode = 'confirm';
  loaders.prices = async function () {
    const el = $('tab-prices');
    el.innerHTML = `<div class="row"><div class="seg" id="prMode">${[['confirm', '✓ To confirm'], ['suspicious', 'Suspicious'], ['recent', 'Recent'], ['hidden', 'Hidden']].map(([m, l]) => `<button data-m="${m}" class="${m === priceMode ? 'on' : ''}">${l}</button>`).join('')}</div>
      <button class="btn1" id="prSet">✎ Set a price</button>
      <span class="muted" style="font-size:14px">${priceMode === 'confirm' ? 'Other people\'s prices from the last 24 hours that nobody has backed up yet. ✓ Confirm = your 👍: the price shows as confirmed on the map.' : 'Suspicious = last 14 days, contradicted or 10+ cents from the usual price.'}</span></div><div id="prList"></div>`;
    $('prMode').onclick = (e) => { const b = e.target.closest('button'); if (b) { priceMode = b.dataset.m; loaders.prices(); } };
    $('prSet').onclick = setPrice;
    const list = $('prList'); loading(list);
    let rows;
    try { await loadNames(); rows = await rpc('admin_price_feed', { p_mode: priceMode === 'confirm' ? 'recent' : priceMode }); } catch (e) { failed(list, e); return; }
    if (priceMode === 'confirm') {
      const me = await myId();
      rows = rows.filter((r) => fresh(r) && r.user_id !== me && !r.backed && !r.by_trusted && !r.contradicted);
    }
    reportList(list, rows, () => { loaders.prices(); overview(); }, true);
  };

  // A 👍 keeps a price on the map for 24 h, so only reports from the last 24 h can be confirmed
  // (admin_confirm_report refuses older ones with 'too_old').
  const fresh = (r) => Date.now() - new Date(r.filled_at || r.created_at).getTime() < 24 * 3600e3;
  let myIdCache = null;
  async function myId() {
    if (!myIdCache) { try { const { data } = await ADM.sb.auth.getSession(); myIdCache = data.session && data.session.user.id; } catch (_) {} }
    return myIdCache;
  }
  async function reportList(el, rows, reload, showWho) {
    const me = await myId();
    if (!rows.length) { el.innerHTML = '<div class="none">No reports.</div>'; return; }
    // which ones this admin already confirmed (✓ Confirm / ↩ Undo)
    let mine = new Set();
    try { mine = new Set((await rpc('admin_my_confirmations', { p_ids: rows.filter((r) => !r.hidden_at).map((r) => r.id) }) || []).map(Number)); } catch (_) {}
    el.innerHTML = '<div class="list">' + rows.map((r, i) => {
      const hidden = !!r.hidden_at;
      const diff = r.typical == null ? null : Number(r.price) - Number(r.typical);
      const tags = [];
      if (!hidden && r.contradicted) tags.push('<span class="chip r">Contradicted</span>');
      if (!hidden && !r.contradicted) tags.push(r.backed || r.by_trusted ? '<span class="chip g">Backed</span>' : '<span class="chip o">Not backed yet</span>');
      if (r.by_trusted) tags.push('<span class="chip t">Trusted</span>');
      if (r.source && r.source !== 'fillup') tags.push('<span class="chip n">' + esc(r.source) + '</span>');
      if (hidden) tags.push('<span class="chip n">Hidden ' + when(r.hidden_at) + (r.reason ? ' · “' + esc(r.reason) + '”' : '') + '</span>');
      return `<div class="item">${gradeChip(r.grade)}<div class="main">
        <div class="t">${Number(r.price).toFixed(3)} € · ${esc(names.station(r.station_id))}</div>
        <div class="s">${showWho ? `<a href="#" data-who="${r.user_id}">${esc(who(r))}</a> · ` : ''}${when(r.created_at)}${diff != null ? ' · usual ' + Number(r.typical).toFixed(3) + ' (' + (diff >= 0 ? '+' : '') + diff.toFixed(2) + ')' : ''}</div>
        <div>${tags.join('')}</div></div>
        <div class="acts"><a class="btn3" href="map?s=${encodeURIComponent(r.station_id)}" target="_blank" rel="noopener">Map</a>${hidden ? '' : mine.has(Number(r.id))
          ? `<button class="btn2 btnsm" data-unc="${i}" title="Take your confirmation back">↩ Unconfirm</button>`
          : (r.by_trusted || r.backed || !fresh(r) || r.user_id === me ? '' : `<button class="btn1 btnsm" data-conf="${i}">✓ Confirm</button>`)}<button class="btn2 btnsm" data-i="${i}">${hidden ? '↩ Restore' : '🙈 Hide'}</button></div></div>`;
    }).join('') + '</div>';
    el.querySelectorAll('[data-who]').forEach((a) => a.onclick = (e) => { e.preventDefault(); if (a.dataset.who !== 'null') openUser(a.dataset.who); });
    el.querySelectorAll('button[data-conf]').forEach((b) => b.onclick = async () => {
      const r = rows[+b.dataset.conf]; b.disabled = true;
      if (await act(() => rpc('admin_confirm_report', { p_id: r.id }), 'Confirmed: it shows on the map as a confirmed price')) reload(); else b.disabled = false;
    });
    el.querySelectorAll('button[data-unc]').forEach((b) => b.onclick = async () => {
      const r = rows[+b.dataset.unc]; b.disabled = true;
      if (await act(() => rpc('admin_unconfirm_report', { p_id: r.id }), 'Confirmation taken back')) reload(); else b.disabled = false;
    });
    el.querySelectorAll('button[data-i]').forEach((b) => b.onclick = async () => {
      const r = rows[+b.dataset.i];
      if (r.hidden_at) { if (await act(() => rpc('admin_restore_report', { p_id: r.id }), 'Restored')) reload(); return; }
      const reason = await askReason('Hide this price?', 'Hide');
      if (reason == null) return;
      if (await act(() => rpc('admin_hide_report', { p_id: r.id, p_reason: reason.trim() || null }), 'Hidden')) reload();
    });
  }

  async function setPrice() {
    await loadNames();
    const stations = [...names.all.values()].filter((p) => p.kind === 'fuel' && !p._closed);
    let station = null, grade = '95';
    openModal(`<div class="f"><h2 style="margin:0;font-size:20px">Set a price</h2>
      <div class="muted" style="font-size:14px">Saved as a MYKARR team price, confirmed at once.</div>
      <div id="spBody"></div><div class="msg" id="spMsg"></div>
      <div class="row" style="margin-top:14px"><button class="btn1" id="spSave" disabled>Save</button><button class="btn2" data-close>Cancel</button></div></div>`, (c) => {
      const q = (s) => c.querySelector(s);
      const draw = () => {
        if (!station) {
          q('#spBody').innerHTML = `<label>Station</label><input type="search" id="spQ" placeholder="Name, brand or street" autofocus><div class="pick" id="spPick"></div>`;
          const find = () => {
            const v = MK_fold(q('#spQ').value);
            const hits = stations.filter((s) => !v || MK_fold((s.name || '') + ' ' + (s.brand || '') + ' ' + (s.address || '')).includes(v)).slice(0, 40);
            q('#spPick').innerHTML = hits.map((s, i) => `<div data-i="${i}"><b>${esc(s.name || s.brand || 'Fuel station')}</b><small>${esc(s.address || '')}</small></div>`).join('') || '<div class="muted">Nothing found</div>';
            q('#spPick').querySelectorAll('[data-i]').forEach((d) => d.onclick = () => { station = hits[+d.dataset.i]; draw(); });
          };
          q('#spQ').oninput = find; find(); q('#spQ').focus(); q('#spSave').disabled = true;
        } else {
          q('#spBody').innerHTML = `<label>Station</label><div class="row" style="margin:0"><div class="grow"><b>${esc(station.name || station.brand || 'Fuel station')}</b><div class="muted" style="font-size:14px">${esc(station.address || '')}</div></div><button class="btn2 btnsm" id="spChange">Change</button></div>
            <label>Fuel</label><div class="chips" id="spGrades">${MK.grades.map((g) => `<button data-g="${g}" class="${g === grade ? 'on' : ''}">${esc({ diesel: 'DD', diesel_plus: 'DD+', lpg: 'LPG' }[g] || g)}</button>`).join('')}</div>
            <label for="spPrice">Price per litre (€)</label><input type="text" id="spPrice" inputmode="decimal" placeholder="1.539">`;
          q('#spChange').onclick = () => { station = null; draw(); };
          q('#spGrades').onclick = (e) => { const b = e.target.closest('button'); if (b) { grade = b.dataset.g; q('#spGrades').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); } };
          q('#spPrice').onkeydown = (e) => { if (e.key === 'Enter') q('#spSave').click(); };
          q('#spSave').disabled = false; q('#spPrice').focus();
        }
      };
      q('#spSave').onclick = async () => {
        const price = parseFloat(String(q('#spPrice').value).replace(',', '.'));
        if (!(price >= 0.5 && price <= 4)) { q('#spMsg').className = 'msg err'; q('#spMsg').textContent = 'Price must be between 0.50 and 4.00'; return; }
        q('#spSave').disabled = true;
        if (await act(() => rpc('admin_set_price', { p_station_id: station.id, p_grade: grade, p_price: +price.toFixed(3) }), 'Saved')) { closeModal(); if (current === 'prices') loaders.prices(); }
        else q('#spSave').disabled = false;
      };
      draw();
    });
  }
  const MK_fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // ================================================================== PLACES
  const WHAT = { new: 'New place', closed: 'Closed', moved: 'Wrong position', details: 'Wrong details' };
  loaders.places = async function () {
    const el = $('tab-places');
    el.innerHTML = `<div class="row"><input type="search" class="grow" id="plQ" placeholder="Edit any place: search name, brand or street"
      style="font:inherit;color:var(--fg);background:var(--bg);border:1.5px solid var(--line);border-radius:12px;padding:11px 14px"></div>
      <div id="plFind"></div><h2 style="font-size:18px;margin:18px 0 10px">Waiting for review</h2><div id="plList"></div>`;
    const list = $('plList'); loading(list);
    let rows;
    try { await loadNames(); rows = await rpc('admin_pending_places'); } catch (e) { failed(list, e); return; }
    // search any place to edit it
    const all = [...names.all.values()];
    $('plQ').oninput = () => {
      const v = MK_fold($('plQ').value.trim());
      if (v.length < 2) { $('plFind').innerHTML = ''; return; }
      const hits = all.filter((p) => MK_fold((p.name || '') + ' ' + (p.brand || '') + ' ' + (p.address || '')).includes(v)).slice(0, 30);
      $('plFind').innerHTML = '<div class="list">' + (hits.map((p, i) => `<div class="item click" data-i="${i}"><div class="main"><div class="t">${esc(p.name || p.brand || KIND[p.kind])}</div>
        <div class="s">${KIND[p.kind]} · ${esc(p.address || 'no address')}${p._edited ? ' · <span class="chip t">edited</span>' : ''}${p._closed ? ' · <span class="chip r">closed</span>' : ''}</div></div><div class="s">✎ Edit</div></div>`).join('') || '<div class="none">Nothing found</div>') + '</div>';
      $('plFind').querySelectorAll('[data-i]').forEach((d) => d.onclick = () => editPlace(hits[+d.dataset.i]));
    };
    if (!rows.length) { list.innerHTML = '<div class="none">No suggestions waiting. 🎉</div>'; return; }
    list.innerHTML = '<div class="cards">' + rows.map((p, i) => {
      const lines = [p.brand, p.address, p.hours, p.phone, p.website, p.target_id ? 'ID ' + p.target_id : null].filter(Boolean);
      const cur = p.target_id ? names.get(p.kind, p.target_id) : null;
      return `<div class="cardx"><div class="k">${WHAT[p.what] || p.what} · ${KIND[p.kind] || p.kind}</div>
        ${p.name ? '<b style="font-size:17px">' + esc(p.name) + '</b>' : cur ? '<b style="font-size:17px">' + esc(names.title(cur)) + '</b>' : ''}
        ${lines.map((l) => '<div>' + esc(l) + '</div>').join('')}
        ${p.note ? '<q>' + esc(p.note) + '</q>' : ''}
        <div class="muted" style="font-size:13px;margin-top:4px">From ${esc(p.sender)} (${p.sender_approved} approved before) · ${day(p.created_at)}</div>
        <div class="acts">${mapLink(p) ? `<a class="btn3" href="${mapLink(p)}" target="_blank" rel="noopener">🗺 Map</a>` : ''}
          ${(p.what === 'moved' || p.what === 'details') && p.target_id ? `<button class="btn2 btnsm" data-fix="${i}">✎ Fix it</button>` : ''}
          <button class="btn2 btnsm" data-rej="${i}">Reject</button><button class="btn1 btnsm" data-ok="${i}">Approve</button></div></div>`;
    }).join('') + '</div>';
    const review = async (p, status) => {
      const q = status === 'rejected' ? 'Reject this suggestion?' : p.what === 'new' ? 'Add “' + (p.name || '?') + '” to the map?' : p.what === 'closed' ? 'Hide this place from the map as closed?' : 'Mark this report as handled?';
      if (!(await confirmBox(q, status === 'rejected' ? 'Reject' : 'Approve'))) return;
      if (await act(() => rpc('admin_review_place', { p_id: p.id, p_status: status }), 'Saved')) { names = null; loaders.places(); overview(); }
    };
    list.querySelectorAll('[data-ok]').forEach((b) => b.onclick = () => review(rows[+b.dataset.ok], 'approved'));
    list.querySelectorAll('[data-rej]').forEach((b) => b.onclick = () => review(rows[+b.dataset.rej], 'rejected'));
    list.querySelectorAll('[data-fix]').forEach((b) => b.onclick = () => {
      const p = rows[+b.dataset.fix], place = names.get(p.kind, p.target_id);
      if (!place) { toast('That place isn\'t in the website\'s list. Fix it in the app.'); return; }
      editPlace(place, p);
    });
  };
  function mapLink(p) {
    if (p.lat != null && p.lon != null) return `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=18/${p.lat}/${p.lon}`;
    const id = p.target_id; if (!id || id.length < 2) return null;
    const type = { n: 'node', w: 'way' }[id[0]];
    return type ? `https://www.openstreetmap.org/${type}/${id.slice(1)}` : null;
  }

  /// Edit a place's name, details and position (admin_edit_place). [sugg]: the report this fixes.
  function editPlace(p, sugg) {
    const F = [['name', 'Name'], ['brand', 'Brand'], ['address', 'Address'], ['hours', 'Opening hours (OSM format, e.g. Mo-Su 07:00-22:00)'], ['phone', 'Phone'], ['website', 'Website']];
    let pos = { lat: p.lat, lon: p.lon }, emap = null;
    openModal(`<div class="f"><h2 style="margin:0;font-size:20px">Edit place</h2>
      <div class="muted" style="font-size:14px">${KIND[p.kind]} · ID ${esc(p.id)}${p._edited ? ' · last edited ' + when(p._edited) : ''}</div>
      ${sugg ? `<div class="ann warning"><b>${WHAT[sugg.what]} report from ${esc(sugg.sender)}</b>${sugg.note ? '<p>“' + esc(sugg.note) + '”</p>' : ''}${[sugg.name, sugg.address, sugg.hours, sugg.phone, sugg.website].filter(Boolean).map((x) => '<p>' + esc(x) + '</p>').join('')}<p>Saving marks the report approved.</p></div>` : ''}
      <div class="two">${F.map(([k, l]) => `<div><label for="pe_${k}">${l}</label><input type="text" id="pe_${k}" maxlength="200" value="${esc(p[k] || '')}"></div>`).join('')}</div>
      <label>Position · drag the pin (grey dot = original spot)</label><div class="emap" id="peMap"></div>
      <div class="muted" style="font-size:13px;margin-top:4px" id="pePos"></div>
      <div class="row" style="margin-top:14px"><button class="btn1" id="peSave">Save</button><button class="btn2" data-close>Cancel</button>
        ${p._edited ? '<span class="grow"></span><button class="btn3 danger" id="peReset">Reset to original</button>' : ''}</div></div>`, (c) => {
      const q = (s) => c.querySelector(s);
      const showPos = () => { q('#pePos').textContent = pos.lat.toFixed(6) + ', ' + pos.lon.toFixed(6) + (moved() ? ' · moved ' + Math.round(dist(pos, p)) + ' m' : ''); };
      const moved = () => Math.abs(pos.lat - p.lat) > 1e-7 || Math.abs(pos.lon - p.lon) > 1e-7;
      if (window.L) {
        const dark = document.documentElement.dataset.theme !== 'light';
        emap = L.map(q('#peMap'), { attributionControl: true }).setView([p.lat, p.lon], 17);
        L.tileLayer(dark ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
          { maxZoom: 20, attribution: '© OpenStreetMap contributors © CARTO' }).addTo(emap);
        if (p._orig) L.circleMarker([p._orig.lat, p._orig.lon], { radius: 6, color: '#888', fillOpacity: 0.6 }).addTo(emap);
        const m = L.marker([p.lat, p.lon], { draggable: true }).addTo(emap);
        m.on('drag', () => { const ll = m.getLatLng(); pos = { lat: ll.lat, lon: ll.lng }; showPos(); });
        emap.on('click', (e) => { m.setLatLng(e.latlng); pos = { lat: e.latlng.lat, lon: e.latlng.lng }; showPos(); });
        setTimeout(() => emap.invalidateSize(), 60);
      } else q('#peMap').innerHTML = '<div class="none">Map didn\'t load.</div>';
      showPos();
      q('#peSave').onclick = async () => {
        const v = (k) => q('#pe_' + k).value.trim();
        if (v('website') && !/^https?:\/\//.test(v('website'))) { toast('Website must start with http:// or https://'); return; }
        q('#peSave').disabled = true;
        const ok = await act(() => rpc('admin_edit_place', {
          p_kind: p.kind, p_id: p.id, p_name: v('name'), p_brand: v('brand'), p_address: v('address'), p_hours: v('hours'),
          p_phone: v('phone'), p_website: v('website'), p_lat: moved() ? pos.lat : null, p_lon: moved() ? pos.lon : null,
          p_suggestion_id: sugg ? sugg.id : null,
        }), 'Saved · the app and website show it after their next refresh');
        if (ok) { closeModal(); names = null; if (current === 'places') loaders.places(); overview(); } else q('#peSave').disabled = false;
      };
      if (q('#peReset')) q('#peReset').onclick = async () => {
        if (!(await confirmBox('Put this place back to the built-in details and position?', 'Reset'))) return;
        if (await act(() => rpc('admin_reset_place', { p_kind: p.kind, p_id: p.id }), 'Reset to original')) { names = null; if (current === 'places') loaders.places(); }
      };
    });
  }
  function dist(a, b) {
    const R = 6371000, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lon - a.lon) * r;
    const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // ================================================================= RATINGS
  let ratingMode = 'recent';
  loaders.ratings = async function () {
    const el = $('tab-ratings');
    el.innerHTML = `<div class="row"><div class="seg" id="raMode">${[['recent', 'Recent'], ['hidden', 'Hidden']].map(([m, l]) => `<button data-m="${m}" class="${m === ratingMode ? 'on' : ''}">${l}</button>`).join('')}</div></div><div id="raList"></div>`;
    $('raMode').onclick = (e) => { const b = e.target.closest('button'); if (b) { ratingMode = b.dataset.m; loaders.ratings(); } };
    const list = $('raList'); loading(list);
    let rows;
    try { await loadNames(); rows = await rpc('admin_ratings', { p_mode: ratingMode }); } catch (e) { failed(list, e); return; }
    ratingList(list, rows, loaders.ratings, true);
  };
  function ratingList(el, rows, reload, showWho) {
    if (!rows.length) { el.innerHTML = '<div class="none">No ratings.</div>'; return; }
    el.innerHTML = '<div class="list">' + rows.map((r, i) => {
      const hidden = !!r.hidden_at;
      return `<div class="item"><div class="stars">${stars(r.stars)}</div><div class="main">
        <div class="t">${esc(names.place(r.place_kind, r.place_id))}</div>
        <div class="s">${showWho ? `<a href="#" data-who="${r.user_id}">${esc(who(r))}</a> · ` : ''}${KIND[r.place_kind] || ''} · ${when(hidden ? r.hidden_at : r.updated_at)}${hidden ? ' · hidden' : ''}</div>
        <div>${(r.tags || []).map((t) => '<span class="chip n">' + esc(tagText(t)) + '</span>').join('')}</div></div>
        <div class="acts"><button class="btn2 btnsm" data-i="${i}">${hidden ? '↩ Restore' : '🙈 Hide'}</button></div></div>`;
    }).join('') + '</div>';
    el.querySelectorAll('[data-who]').forEach((a) => a.onclick = (e) => { e.preventDefault(); openUser(a.dataset.who); });
    el.querySelectorAll('button[data-i]').forEach((b) => b.onclick = async () => {
      const r = rows[+b.dataset.i];
      const key = { p_kind: r.place_kind, p_place_id: r.place_id, p_user: r.user_id };
      if (r.hidden_at) { if (await act(() => rpc('admin_restore_rating', key), 'Restored')) reload(); return; }
      const reason = await askReason('Hide this rating?', 'Hide');
      if (reason == null) return;
      if (await act(() => rpc('admin_hide_rating', { ...key, p_reason: reason.trim() || null }), 'Hidden')) reload();
    });
  }

  // ================================================================== CHAINS
  loaders.chains = async function () {
    const el = $('tab-chains'); loading(el);
    let rows;
    try { rows = await rpc('admin_chain_health'); } catch (e) { failed(el, e); return; }
    if (!rows.length) { el.innerHTML = '<div class="none">No chain runs yet.</div>'; return; }
    el.innerHTML = `<p class="muted" style="margin-top:0">Official prices fetched every 30 minutes (started by Supabase, run on GitHub: tool/chain_prices.py).</p><div class="cards">` + rows.map((c) => {
      const stale = !c.last_success || (Date.now() - new Date(c.last_success)) > 26 * 3600e3;
      const bad = stale || c.last_ok === false;
      const probs = Array.isArray(c.last_problems) ? c.last_problems : [];
      return `<div class="cardx ${bad ? '' : ''}" style="${bad ? 'border-color:var(--red)' : ''}">
        <b style="font-size:18px">${bad ? '⚠️' : '✅'} ${esc(({ circle_k: 'Circle K', viada: 'Viada', virsi: 'Virši', neste: 'Neste' })[c.chain] || c.chain)}</b>
        <div>Last prices: <b>${when(c.last_success)}</b></div>
        <div>Last run: ${when(c.last_run)}${c.last_ok === false && c.last_message ? ' · <span style="color:var(--red)">' + esc(c.last_message) + '</span>' : ''}</div>
        <div>${c.stations} stations with exact prices · ${c.lowest} “from” prices</div>
        <div class="muted" style="font-size:14px">Last 7 days: ${c.runs_7d} runs, ${c.failed_7d} failed</div>
        ${stale ? '<div style="color:var(--red)">No new prices for over a day.</div>' : ''}
        ${probs.length ? '<details><summary class="muted" style="cursor:pointer">' + probs.length + ' station names it couldn\'t place</summary><div style="font-size:13px;margin-top:6px">' + probs.slice(0, 40).map((p) => '• ' + esc(String(p))).join('<br>') + '</div></details>' : ''}
      </div>`;
    }).join('') + '</div>';
  };

  // ================================================================ FEEDBACK
  let fbAll = false;
  loaders.feedback = async function () {
    const el = $('tab-feedback');
    el.innerHTML = `<div class="row"><label style="display:flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" id="fbAll" ${fbAll ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--accent)"> Show done too</label>
      <span class="muted" style="font-size:14px">From <a href="/feedback">mykarr.app/feedback</a> and Settings → Leave feedback.</span></div><div id="fbList"></div>`;
    $('fbAll').onchange = () => { fbAll = $('fbAll').checked; loaders.feedback(); };
    const list = $('fbList'); loading(list);
    let rows;
    try { rows = await rpc('admin_feedback', { p_all: fbAll }); } catch (e) { failed(list, e); return; }
    if (!rows.length) { list.innerHTML = '<div class="none">No feedback here.</div>'; return; }
    const parts = [['liked', '❤️ Likes'], ['bugs', '🐞 Bugs'], ['ideas', '💡 Ideas'], ['other', '💬 Other']];
    list.innerHTML = '<div class="cards">' + rows.map((f, i) => {
      const meta = [f.name, f.email, f.device, f.lang && f.lang.toUpperCase()].filter(Boolean).map(esc).join(' · ');
      return `<div class="cardx ${f.status === 'new' ? 'hl' : ''}">
        <div class="row" style="margin:0;justify-content:space-between">${f.rating ? '<span class="stars" style="width:auto">' + stars(f.rating) + '</span>' : '<span></span>'}<span class="muted" style="font-size:13px">${when(f.created_at)} · ${esc(f.status)}</span></div>
        ${(f.areas || []).length ? '<div>' + f.areas.map((a) => '<span class="chip n">' + esc(a) + '</span>').join('') + '</div>' : ''}
        <div class="fb">${parts.filter(([k]) => (f[k] || '').trim()).map(([k, l]) => '<b>' + l + '</b><p>' + esc(f[k].trim()) + '</p>').join('')}</div>
        ${meta ? '<div class="muted" style="font-size:13px;margin-top:8px;user-select:all">' + meta + '</div>' : ''}
        <div class="acts">${f.email ? `<a class="btn3" href="mailto:${esc(f.email)}?subject=${encodeURIComponent('MYKARR feedback')}">✉ Reply</a>` : ''}
          ${f.status !== 'new' ? `<button class="btn2 btnsm" data-s="new" data-i="${i}">Mark new</button>` : `<button class="btn2 btnsm" data-s="read" data-i="${i}">Mark read</button>`}
          ${f.status !== 'done' ? `<button class="btn1 btnsm" data-s="done" data-i="${i}">✓ Done</button>` : ''}</div></div>`;
    }).join('') + '</div>';
    list.querySelectorAll('button[data-s]').forEach((b) => b.onclick = async () => {
      if (await act(() => rpc('admin_set_feedback_status', { p_id: rows[+b.dataset.i].id, p_status: b.dataset.s }))) { loaders.feedback(); overview(); }
    });
  };

  // ================================================================ PLANS
  // supabase/admin_plans.sql: the owner's own to-do / idea list for MYKARR (app, website, map, server…). Tick = done.
  const PL_AREA = { app: '📱 App', web: '🌐 Website', map: '🗺 Map', admin: '🛠 Admin', server: '🗄 Server', marketing: '📣 Marketing', other: '📦 Other' };
  const PL_STATUS = [['doing', '🔧 Doing now'], ['planned', '📌 Planned'], ['idea', '💡 Ideas'], ['done', '✅ Done']];
  const PL_PRIO = { 1: '🔴 High', 2: '🟡 Normal', 3: '⚪ Low' };
  const plGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
  const plSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  let plArea = plGet('mk_plans_area', 'all'), plNewArea = plGet('mk_plans_new_area', 'app'), plQ = '', plDoneOpen = false, plRows = [];
  loaders.plans = async function () {
    const el = $('tab-plans');
    el.innerHTML = `<div class="card pl-add f">
        <div class="pl-addrow"><input id="plNew" type="text" maxlength="200" placeholder="New idea or task… (Enter adds it)" autocomplete="off"><button class="btn1" id="plAdd">＋ Add</button></div>
        <div class="chips" id="plNewArea">${Object.entries(PL_AREA).map(([k, l]) => `<button data-a="${k}" class="${k === plNewArea ? 'on' : ''}">${l}</button>`).join('')}</div>
        <p class="muted" style="margin:8px 0 0;font-size:13px">New ones go to 💡 Ideas. Click a line to add notes, change the area, priority or status. Tick the circle when it's done.</p></div>
      <div class="row pl-filter f"><div class="chips" id="plArea"></div><input id="plQ" type="search" placeholder="Search" value="${esc(plQ)}"></div>
      <div id="plList"></div>`;
    $('plNewArea').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; plNewArea = b.dataset.a; plSet('mk_plans_new_area', plNewArea);
      $('plNewArea').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); $('plNew').focus(); };
    const add = async () => {
      const t = $('plNew').value.trim(); if (!t) { $('plNew').focus(); return; }
      $('plAdd').disabled = true;
      const id = await act(() => rpc('admin_save_plan', { p_id: null, p_title: t, p_notes: '', p_area: plNewArea, p_status: 'idea', p_priority: 2, p_story: false }));
      $('plAdd').disabled = false;
      if (id) { $('plNew').value = ''; await plLoad(); $('plNew').focus(); }
    };
    $('plAdd').onclick = add;
    $('plNew').onkeydown = (e) => { if (e.key === 'Enter') add(); };
    $('plQ').oninput = (e) => { plQ = e.target.value; plDraw(); };
    await plLoad();
  };
  async function plLoad() {
    const list = $('plList'); if (!list) return;
    if (!plRows.length) loading(list);
    try { plRows = await rpc('admin_plans'); }
    catch (e) {
      if (String(e.message || e).includes('admin_plans')) list.innerHTML = '<div class="none">Run <b>supabase/admin_plans.sql</b> in Supabase → SQL Editor first.</div>';
      else failed(list, e);
      return;
    }
    plDraw();
  }
  function plDraw() {
    const list = $('plList'), chips = $('plArea'); if (!list) return;
    const open = plRows.filter((r) => r.status !== 'done');
    const cnt = (a) => open.filter((r) => a === 'all' || r.area === a).length;
    chips.innerHTML = [['all', 'All']].concat(Object.entries(PL_AREA)).filter(([k]) => k === 'all' || plRows.some((r) => r.area === k))
      .map(([k, l]) => `<button data-a="${k}" class="${k === plArea ? 'on' : ''}">${l} <span class="muted">${cnt(k)}</span></button>`).join('');
    chips.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; plArea = b.dataset.a; plSet('mk_plans_area', plArea); plDraw(); };
    const q = plQ.trim().toLowerCase();
    const rows = plRows.filter((r) => (plArea === 'all' || r.area === plArea) && (!q || (r.title + ' ' + r.notes).toLowerCase().includes(q)));
    if (!plRows.length) { list.innerHTML = '<div class="none">Nothing here yet. Type your first idea above.</div>'; return; }
    const item = (r) => {
      const first = (r.notes || '').split('\n')[0];
      return `<div class="pl-item ${r.status === 'done' ? 'done' : ''}" data-id="${r.id}">
        <button class="pl-tick" data-tick="${r.id}" title="${r.status === 'done' ? 'Not done after all' : 'Mark as done'}">${r.status === 'done' ? '✓' : ''}</button>
        <div class="pl-main"><div class="pl-t">${esc(r.title)}${r.story ? ' <span title="Story milestone">⭐</span>' : ''}</div>
          ${first ? `<div class="pl-n muted">${esc(first.length > 140 ? first.slice(0, 140) + '…' : first)}</div>` : ''}</div>
        <div class="pl-meta">${r.priority !== 2 ? `<span class="chip n">${PL_PRIO[r.priority]}</span>` : ''}<span class="chip n">${PL_AREA[r.area] || esc(r.area)}</span>
          ${r.status === 'done' ? `<span class="muted" style="font-size:13px">${day(r.done_at)}</span>` : ''}</div></div>`;
    };
    list.innerHTML = PL_STATUS.map(([st, label]) => {
      const g = rows.filter((r) => r.status === st);
      if (st === 'done') g.sort((a, b) => new Date(b.done_at) - new Date(a.done_at));
      if (!g.length) return '';
      const fold = st === 'done' && !plDoneOpen && !q;
      return `<div class="pl-group"><h3>${label} <span class="muted">${g.length}</span>${st === 'done' ? ` <button class="btn3 btnsm" id="plDoneBtn">${fold ? 'Show' : 'Hide'}</button>` : ''}</h3>
        ${fold ? '' : '<div class="pl-items">' + g.map(item).join('') + '</div>'}</div>`;
    }).join('') || '<div class="none">Nothing matches.</div>';
    const db = $('plDoneBtn'); if (db) db.onclick = () => { plDoneOpen = !plDoneOpen; plDraw(); };
    list.querySelectorAll('[data-tick]').forEach((b) => b.onclick = async (e) => {
      e.stopPropagation();
      const r = plRows.find((x) => x.id === +b.dataset.tick); if (!r) return;
      const to = r.status === 'done' ? 'planned' : 'done';
      if (await act(() => rpc('admin_save_plan', { p_id: r.id, p_title: r.title, p_notes: r.notes, p_area: r.area, p_status: to, p_priority: r.priority, p_story: r.story }), to === 'done' ? '✅ Done!' : 'Back to Planned')) plLoad();
    });
    list.querySelectorAll('.pl-item').forEach((it) => it.onclick = () => plEdit(plRows.find((x) => x.id === +it.dataset.id)));
  }
  function plEdit(r) {
    if (!r) return;
    const st = { area: r.area, status: r.status, priority: r.priority };
    const seg = (id, opts, cur) => `<div class="chips" id="${id}">${opts.map(([k, l]) => `<button data-v="${k}" class="${String(k) === String(cur) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    openModal(`<div class="f pl-edit"><h2 style="margin:0;font-size:20px">Edit</h2>
      <label>Title</label><input type="text" id="plT" maxlength="200" value="${esc(r.title)}" autofocus>
      <label>Notes</label><textarea id="plNotes" rows="6" maxlength="5000" placeholder="Details, links, what exactly to do…">${esc(r.notes || '')}</textarea>
      <label>Area</label>${seg('plA', Object.entries(PL_AREA), st.area)}
      <label>Status</label>${seg('plS', PL_STATUS, st.status)}
      <label>Priority</label>${seg('plP', Object.entries(PL_PRIO), st.priority)}
      <label class="pl-story"><input type="checkbox" id="plStory" ${r.story ? 'checked' : ''}> ⭐ Story milestone (worth a stop on the story page when done)</label>
      <p class="muted" style="font-size:13px;margin:4px 0 0">Added ${day(r.created_at)}${r.done_at ? ' · done ' + day(r.done_at) : ''}</p>
      <div class="row" style="margin-top:14px;justify-content:space-between"><div class="row" style="margin:0"><button class="btn1" id="plSave">Save</button><button class="btn2" data-close>Cancel</button></div>
        <button class="btn2" id="plDel">🗑 Delete</button></div></div>`, (c) => {
      const pick = (id, key) => { c.querySelector('#' + id).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; st[key] = key === 'priority' ? +b.dataset.v : b.dataset.v;
        c.querySelectorAll('#' + id + ' button').forEach((x) => x.classList.toggle('on', x === b)); }; };
      pick('plA', 'area'); pick('plS', 'status'); pick('plP', 'priority');
      c.querySelector('#plSave').onclick = async () => {
        const t = c.querySelector('#plT').value.trim(); if (!t) { c.querySelector('#plT').focus(); return; }
        if (await act(() => rpc('admin_save_plan', { p_id: r.id, p_title: t, p_notes: c.querySelector('#plNotes').value, p_area: st.area, p_status: st.status,
          p_priority: st.priority, p_story: c.querySelector('#plStory').checked }), 'Saved')) { closeModal(); plLoad(); }
      };
      c.querySelector('#plDel').onclick = async () => {
        closeModal();
        if (!(await confirmBox('Delete “' + r.title + '”? It can\'t be undone (tick it as done instead to keep it).', 'Delete'))) return;
        if (await act(() => rpc('admin_delete_plan', { p_id: r.id }), 'Deleted')) plLoad();
      };
    });
  }

  // ================================================================ CAR DATA
  // supabase/app_stats.sql → admin_app_stats(days, include_mine): everyone's garages added up.
  let carDays = 30;
  let incMine = (() => { try { return localStorage.getItem('mk_include_mine') !== '0'; } catch (e) { return true; } })();
  let lastCar = null;
  const nf = (v, d) => v == null || isNaN(v) ? '—' : new Intl.NumberFormat('lv-LV', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }).format(v);
  const MAKE_ALIAS = { vw: 'Volkswagen', volkswagen: 'Volkswagen', merc: 'Mercedes-Benz', mercedes: 'Mercedes-Benz', 'mercedes benz': 'Mercedes-Benz',
    'mercedes-benz': 'Mercedes-Benz', bmw: 'BMW', vaz: 'Lada', 'lada (vaz)': 'Lada', skoda: 'Škoda', 'škoda': 'Škoda', citroen: 'Citroën', 'citroën': 'Citroën' };
  const makeName = (m) => MAKE_ALIAS[String(m).trim().toLowerCase()] || m;
  const merge = (rows, keyFn, nameFn) => {
    const map = new Map();
    for (const r of rows) { const k = keyFn(r); const x = map.get(k) || { name: nameFn(r), n: 0 }; x.n += r.n; map.set(k, x); }
    return [...map.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  };
  const FUEL_T = { petrol: 'Petrol', diesel: 'Diesel', hybrid: 'Hybrid', electric: 'Electric', lpg: 'LPG', other: 'Not set / other' };
  const GRADE_T = { 95: '95', 98: '98', 100: '100', diesel: 'DD', diesel_plus: 'DD+', lpg: 'LPG', electric: '⚡ charging', none: 'No grade picked' };
  const BRANDS = ['Circle K', 'Viada', 'Neste', 'Virši', 'KOOL', 'Latvijas Nafta', 'Gotika', 'Astarte'];
  const brandOf = (text) => { const t = String(text || '').toLowerCase(); return BRANDS.find((b) => t.includes(b.toLowerCase())) || null; };
  const bars = (rows, opts) => {
    opts = opts || {};
    if (!rows.length) return '<div class="none" style="padding:14px">Nothing yet.</div>';
    const shown = rows.slice(0, opts.max || 12), max = Math.max(1, ...shown.map((r) => r.n)), tot = rows.reduce((s, r) => s + r.n, 0);
    return shown.map((r) => `<div class="src"><span>${esc(r.name)}${r.sub ? ' <small class="muted">' + esc(r.sub) + '</small>' : ''}</span><b>${opts.fmt ? opts.fmt(r) : r.n}${opts.pct ? ' <small class="muted">' + Math.round(r.n / tot * 100) + '%</small>' : ''}</b><i style="width:${r.n / max * 100}%"></i></div>`).join('')
      + (rows.length > shown.length ? `<div class="muted" style="font-size:13px">+ ${rows.length - shown.length} more</div>` : '');
  };
  const tile = (v, label, sub) => `<div class="tile"><b>${v}</b><span>${esc(label)}</span>${sub ? '<em>' + sub + '</em>' : ''}</div>`;
  const card = (title, html, note) => `<div class="card"><h3>${title}</h3>${html}${note ? '<p class="muted" style="font-size:13px;margin:10px 0 0">' + note + '</p>' : ''}</div>`;

  loaders.cardata = async function () {
    const el = $('tab-cardata');
    el.innerHTML = `<div class="row"><div class="seg" id="cdDays">${[30, 90, 365, 0].map((d) => `<button data-d="${d}" class="${d === carDays ? 'on' : ''}">${d === 365 ? '1 year' : d === 0 ? 'All time' : d + ' days'}</button>`).join('')}</div>
      <label class="cd-sw"><input type="checkbox" id="cdMine" ${incMine ? 'checked' : ''}> Include my accounts</label>
      <span class="grow"></span><button class="btn1 btnsm" id="cdCard">📣 Make a post with these numbers</button></div>
      <p class="muted" style="margin:-4px 0 12px;font-size:14px">Everyone's garages added up; every number follows the day buttons. test@mykarr.com is always left out.
      ${incMine ? 'Your own cars and records are counted.' : '<b>Without your accounts</b>: how other people use the app.'}</p><div id="cdBody"></div>`;
    $('cdDays').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; carDays = +b.dataset.d; loaders.cardata(); };
    $('cdMine').onchange = (e) => { incMine = e.target.checked; try { localStorage.setItem('mk_include_mine', incMine ? '1' : '0'); } catch (x) {} loaders.cardata(); };
    $('cdCard').onclick = () => { postType = 'numbers'; loaded.delete('posts'); openTab('posts'); };
    const body = $('cdBody'); loading(body);
    let s, nm;
    try { [s, nm] = await Promise.all([rpc('admin_app_stats', { p_days: carDays, p_include_mine: incMine }), loadNames()]); }
    catch (e) {
      if (String(e.message || e).includes('admin_app_stats')) body.innerHTML = '<div class="none">Run <b>supabase/app_stats.sql</b> in Supabase → SQL Editor first.</div>';
      else failed(body, e);
      return;
    }
    lastCar = { s, places: [...nm.all.values()].filter((p) => !p._closed).length };
    const T = s.totals, F = s.fuel, C = s.cars, M = s.money, X = s.features, U = s.funnel;
    const ALL = carDays === 0;
    const per = ALL ? 'all time' : carDays === 365 ? 'last year' : 'last ' + carDays + ' days';
    const inPer = ALL ? 'all time' : 'in the ' + per;

    // funnel: each step as a share of all accounts, and of the step before
    const steps = [['Accounts', U.accounts], ['Added a car', U.car], ['Logged a fill-up', U.fill_up], ['Set a reminder', U.reminder], ['5+ fill-ups', U.five]];
    const funnel = steps.map(([l, n], i) => {
      return `<div class="fn-row"><span>${l}</span><div class="fn-bar"><i style="width:${U.accounts ? n / U.accounts * 100 : 0}%"></i></div><b>${n}</b>
        <small class="muted">${i ? (U.accounts ? Math.round(n / U.accounts * 100) : 0) + '% of accounts' : ''}</small></div>`;
    }).join('');

    // stations: brand from the station list; typed names guessed by brand words
    const stRows = F.stations.map((x) => { const p = nm.get('fuel', x.id); return { brand: (p && p.brand) || brandOf(p && p.name) || 'No brand', n: x.n }; })
      .concat(F.station_names.map((x) => ({ brand: brandOf(x.name) || 'Typed name, no brand', n: x.n })));
    const chains = merge(stRows, (r) => r.brand, (r) => r.brand);
    const topStations = F.stations.slice(0, 8).map((x) => ({ name: nm.station(x.id), n: x.n }));

    // weekday × hour
    const heat = Array.from({ length: 7 }, () => Array(24).fill(0)); let noHour = 0, hmax = 1;
    for (const [d, h, n] of F.heat) { if (h == null) { noHour += n; continue; } heat[d - 1][h] += n; hmax = Math.max(hmax, heat[d - 1][h]); }
    const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const heatHtml = `<div class="hm"><span></span>${Array.from({ length: 24 }, (_, h) => `<span class="hh">${h % 3 ? '' : h}</span>`).join('')}
      ${heat.map((row, d) => `<span class="hd">${DOW[d]}</span>` + row.map((n, h) => `<i title="${DOW[d]} ${h}:00–${h + 1}:00 · ${n} fill-up${n === 1 ? '' : 's'}" style="${n ? 'background:color-mix(in srgb,var(--accent) ' + Math.round(18 + n / hmax * 82) + '%,var(--card2))' : ''}">${n || ''}</i>`).join('')).join('')}</div>`;

    const grades = F.grades.map((g) => {
      const diff = g.paid != null && g.map != null ? Math.round((g.paid - g.map) * 100) : null;
      return `<tr><td>${esc(GRADE_T[g.grade] || g.grade)}</td><td class="r">${g.n}</td><td class="r">${g.paid != null ? '€' + nf(g.paid, 3) : '—'}</td><td class="r">${g.map != null ? '€' + nf(g.map, 3) : '—'}</td>
        <td class="r">${diff == null ? '—' : diff === 0 ? 'same' : (diff < 0 ? '<span style="color:var(--green)">' + diff + ' c</span>' : '<span style="color:var(--red)">+' + diff + ' c</span>')}</td></tr>`;
    }).join('');

    const makes = merge(C.makes, (r) => makeName(r.make).toLowerCase(), (r) => makeName(r.make));
    const models = merge(C.models, (r) => (makeName(r.make) + ' ' + r.model).toLowerCase(), (r) => makeName(r.make) + ' ' + r.model);
    const fuelTypes = Object.entries(C.fuel_types).map(([k, n]) => ({ name: FUEL_T[k] || k, n })).sort((a, b) => b.n - a.n);
    const years = C.years.map((y) => ({ name: y.from + '–' + (y.from + 4), n: y.n }));
    const money = ['fuel', 'service', 'mods', 'tickets'].map((k) => ({ name: { fuel: '⛽ Fuel', service: '🔧 Service', mods: '🛠 Builds', tickets: '🚓 Tickets' }[k], n: +(M.by_kind[k] || 0) })).filter((r) => r.n);
    const cats = M.categories.map((c) => ({ name: c.cat, n: c.n, sub: c.avg ? '⌀ €' + nf(c.avg) : '' }));
    const scans = X.scans.map((m) => `<tr><td>${m.month}</td><td class="r">${m.scans}</td><td class="r">${m.people}</td></tr>`).join('');

    body.innerHTML = `<h2 class="sec-h cd-h" style="margin-top:6px">${ALL ? '📌 All time' : '📅 ' + per.charAt(0).toUpperCase() + per.slice(1)}
        <small class="muted cd-sub">${ALL ? 'since the first record (' + day(s.from) + ')' : 'from ' + day(s.from) + ' to today'}</small></h2>
      <div class="tiles">
        ${ALL ? tile(nf(T.cars_now), 'Cars in garages', T.guest_cars ? T.guest_cars + ' from guests' : '') : tile('+' + nf(T.cars), 'New cars', nf(T.cars_now) + ' in garages now')}
        ${tile(nf(T.fill_ups), 'Fill-ups logged', nf(T.litres) + ' l' + (T.kwh ? ' · ' + nf(T.kwh) + ' kWh' : ''))}
        ${tile(nf(T.km), 'Km driven', T.km_cars + ' cars, from odometer readings')}
        ${tile('€' + nf(T.eur), 'Costs logged', 'fuel, service, builds, tickets')}</div>
      <div class="tiles">
        ${tile(nf(T.services), 'Services logged', nf(T.records) + ' records in all')}
        ${tile(nf(T.reminders), ALL ? 'Reminders' : 'Reminders set', nf(X.cars_with_reminders) + ' cars')}
        ${tile(nf(T.price_reports + T.confirmations), 'Prices shared', nf(T.price_reports) + ' reports · 👍 ' + nf(T.confirmations))}
        ${tile(nf(T.ratings), 'Places rated', nf(lastCar.places) + ' places on the map')}</div>

      <h2 class="sec-h cd-h">🚦 Do people get started?</h2>
      <div class="card fn">${funnel}<p class="muted" style="font-size:13px;margin:10px 0 0">${ALL ? 'All registered accounts' : 'Accounts made ' + inPer + ' (' + nf(T.accounts_now) + ' in all)'}, and what they have done since. Guests left out. Each line is a share of those accounts; the steps don't have to happen in this order
        (people can set a reminder without logging fuel). A shared car counts for both people.</p></div>

      <div class="charts" id="cdCharts"></div>

      <h2 class="sec-h cd-h">⛽ Fuel</h2>
      <div class="tiles">
        ${tile(nf(F.fill_ups), 'Fill-ups', F.fill_ups_new ? Math.round(F.with_station / F.fill_ups_new * 100) + '% exact station · ' + Math.round(F.with_grade / F.fill_ups_new * 100) + '% grade' : '')}
        ${tile(F.avg_litres != null ? nf(F.avg_litres, 1) + ' l' : '—', 'Average fill-up', F.avg_cost != null ? '⌀ €' + nf(F.avg_cost, 2) : '')}
        ${tile(F.avg_price != null ? '€' + nf(F.avg_price, 3) : '—', 'Paid per litre', 'all grades together')}
        ${tile(F.fill_ups ? Math.round(F.full_tank / F.fill_ups * 100) + '%' : '—', 'Full tank', 'the rest are top-ups')}</div>
      <div class="site-grid">
        ${card('By grade: paid vs map', F.grades.length ? `<table class="mini"><thead><tr><th>Grade</th><th class="r">Fill-ups</th><th class="r">Paid ⌀</th><th class="r">Map ⌀</th><th class="r">Diff</th></tr></thead><tbody>${grades}</tbody></table>` : '<div class="none" style="padding:14px">Nothing yet.</div>',
          'Only fill-ups since ' + new Date(F.fields_from + 'T12:00:00').toLocaleDateString('lv-LV', { day: '2-digit', month: '2-digit' }) + ' (' + F.fill_ups_new + '): the grade buttons came to the app on 6 December.' + (F.grade_guessed ? ' ' + F.grade_guessed + ' had no grade (old beta APK or untapped) and were placed by price (under €1.30 = LPG) or the car\'s fuel type.' : '') + ' Paid = what drivers logged (cost ÷ litres). Map = average of all price reports in the period. Green = drivers paid less. Needs many more fill-ups before it\'s worth quoting.')}
        ${card('Chains used', bars(chains, { pct: true }), 'Since ' + new Date(F.fields_from + 'T12:00:00').toLocaleDateString('lv-LV', { day: '2-digit', month: '2-digit' }) + ' · from the exact station, or the name in the station field.')}
        ${card('Top stations', bars(topStations), 'Exact stations only (picked by GPS or from the list, with an address under the name). A remembered name alone, like “Viada”, can\'t share a price to the map.')}
        ${card('Consumption', C && F.consumption.length ? `<table class="mini"><thead><tr><th>Fuel</th><th class="r">Cars</th><th class="r">⌀ per 100 km</th></tr></thead><tbody>${F.consumption.map((c) => `<tr><td>${esc(FUEL_T[c.fuel] || c.fuel)}</td><td class="r">${c.cars}</td><td class="r">${nf(c.per100, 1)} ${c.fuel === 'electric' ? 'kWh' : 'l'}</td></tr>`).join('')}</tbody></table>` : '<div class="none" style="padding:14px">Needs cars with 2+ fill-ups and odometer readings.</div>',
          'Per car, from fill-ups with odometer readings. Rough: most people don\'t fill up to full, so the litres between readings don\'t match the km exactly.')}
      </div>
      <div class="card" style="margin-top:14px"><h3>When people fill up</h3>${heatHtml}
        <p class="muted" style="font-size:13px;margin:10px 0 0">Riga time, ${per}. Hover a square for the count.${noHour ? ' ' + noHour + ' fill-ups have no time and aren\'t shown.' : ''}</p></div>
      <div class="card" style="margin-top:14px" id="cdTimes"><h3>⏰ Best time to fill up</h3><div id="cdTimesBody"></div></div>

      <h2 class="sec-h cd-h">🚗 Cars ${ALL ? '' : '<small class="muted cd-sub">added ' + inPer + ' (' + nf(T.cars) + ')</small>'}</h2>
      <div class="tiles">
        ${tile(C.avg_year != null ? C.avg_year : '—', 'Average year', C.avg_year ? 'about ' + (new Date().getFullYear() - C.avg_year) + ' years old' : '')}
        ${tile(C.avg_odometer != null ? nf(C.avg_odometer) + ' km' : '—', 'Average odometer')}
        ${tile(C.km_month != null ? nf(C.km_month) + ' km' : '—', 'Driven a month', 'per car, ⌀, ' + per)}
        ${tile(nf(C.shared), 'Shared cars', nf(C.with_photo) + ' cars have a photo')}</div>
      <div class="site-grid">
        ${card('Makes', bars(makes, { max: 15 }))}
        ${card('Models', bars(models, { max: 15 }))}
        ${card('Fuel type', bars(fuelTypes, { pct: true }))}
        ${card('Model year', bars(years))}
        ${card('Biggest km per car', C.top_km && C.top_km.length ? `<table class="mini"><thead><tr><th>Car</th><th class="r">First</th><th class="r">Latest</th><th class="r">Km</th></tr></thead><tbody>${C.top_km.map((c) => `<tr><td>${esc([makeName(c.make || ''), c.model, c.year].filter(Boolean).join(' ') || '?')}</td><td class="r">${nf(c.first)}</td><td class="r">${nf(c.latest)}</td><td class="r"><b>${nf(c.km)}</b></td></tr>`).join('')}</tbody></table>` : '<div class="none" style="padding:14px">Nothing yet.</div>',
          'Km driven ' + inPer + ', per car: latest reading minus the first. When the last reading before the period is old, the km in between are shared out by days. First = the reading at the start. A typo (25 000 typed as 250 000) shows up here as an impossible jump.')}
      </div>

      <h2 class="sec-h cd-h">💶 Money</h2>
      <div class="tiles">
        ${tile(M.per_car_month != null ? '€' + nf(M.per_car_month) : '—', 'Per car a month', M.cars + ' cars with costs')}
        ${tile('€' + nf(money.reduce((a, r) => a + r.n, 0)), 'Logged in total', per)}
        ${tile(nf(M.tickets), 'Tickets', M.ticket_avg ? '⌀ €' + nf(M.ticket_avg) : '')}
        ${tile(nf(X.services_from_reminders), 'Services from reminders', per)}</div>
      <div class="site-grid">
        ${card('Where the money goes', bars(money, { pct: true, fmt: (r) => '€' + nf(r.n) }))}
        ${card('Service types', bars(cats), 'Count, with the average cost.')}
      </div>

      <h2 class="sec-h cd-h">🧰 Features</h2>
      <div class="tiles">
        ${tile(nf(X.reminders), 'Reminders', nf(X.overdue_by_date) + ' past their date')}
        ${tile(nf(X.mods), 'Builds logged', nf(X.mods_planned) + ' planned')}
        ${tile(nf(X.shared_cars), 'Shared cars')}
        ${tile(nf(X.scans.reduce((a, m) => a + m.scans, 0)), 'Scans', 'limit 30 a person a month')}</div>
      <div class="site-grid">${card('Scans a month', scans ? `<table class="mini"><thead><tr><th>Month</th><th class="r">Scans</th><th class="r">People</th></tr></thead><tbody>${scans}</tbody></table>` : '<div class="none" style="padding:14px">No scans yet.</div>', 'Each scan costs money (AI). Watch this as people join.')}</div>`;

    $('cdDays').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; carDays = +b.dataset.d; loaders.cardata(); };
    timesCard($('cdTimesBody'), carDays);
    const wrap = $('cdCharts');
    const wk = s.step === 7 ? ' a week' : '';
    [['Cars (total)', 'cars_total', true], ['New cars' + wk, 'new_cars'], ['Fill-ups' + wk, 'fill_ups'], ['Litres' + wk, 'litres'], ['€ logged' + wk, 'eur']]
      .forEach(([t, k, line]) => wrap.appendChild(chart(t, s.series, k, line)));
  };

  // ---- 📸 social card: a PNG with the big numbers, rounded down so they never overstate
  const SC = {
    km: { v: (s) => s.totals.km, en: 'km driven', lv: 'nobraukti km', ru: 'км проехано' },
    eur: { v: (s) => s.totals.eur, en: 'car costs logged', lv: 'auto izdevumi uzskaitē', ru: 'расходов на авто учтено', pre: '€' },
    fill_ups: { v: (s) => s.totals.fill_ups, en: 'fill-ups logged', lv: 'reģistrētas uzpildes', ru: 'заправок записано' },
    litres: { v: (s) => s.totals.litres, en: 'litres of fuel', lv: 'litri degvielas', ru: 'литров топлива' },
    cars: { v: (s) => s.all_time ? s.totals.cars_now : s.totals.cars, en: 'cars in garages', lv: 'auto garāžās', ru: 'авто в гаражах', en_p: 'new cars in garages', lv_p: 'jauni auto garāžās', ru_p: 'новых авто в гаражах' },
    services: { v: (s) => s.totals.services, en: 'services logged', lv: 'reģistrētas apkopes', ru: 'обслуживаний записано' },
    prices: { v: (s) => s.totals.price_reports + s.totals.confirmations, en: 'fuel prices shared', lv: 'kopīgotas degvielas cenas', ru: 'цен на топливо отправлено' },
    places: { v: (s, p) => p, en: 'places on the map', lv: 'vietas kartē', ru: 'мест на карте' },
    ratings: { v: (s) => s.totals.ratings, en: 'places rated', lv: 'novērtētas vietas', ru: 'мест оценено' },
  };
  let scPick = ['km', 'eur', 'fill_ups', 'cars'];
  const roundDown = (n) => {
    n = Math.floor(n || 0);
    const step = n < 100 ? 1 : n < 1000 ? 10 : n < 10000 ? 100 : 1000;
    const r = Math.floor(n / step) * step;
    return { r, plus: r < n };
  };
  const scText = (key, s, places, lang) => {
    const d = SC[key], { r, plus } = roundDown(d.v(s, places));
    const num = new Intl.NumberFormat({ lv: 'lv-LV', ru: 'ru-RU' }[lang] || 'en-GB').format(r);
    return { num: (d.pre || '') + num + (plus ? '+' : ''), label: (!s.all_time && d[lang + '_p']) || d[lang] };
  };
  // ---- 🎨 picture templates: month looks + holidays. paintBg() at the start of every post picture, paintGreet() at the end.
  // Each look: bg colour, two glows (r,g,b), accent (MYKARR's "KARR", bars, call to action), deco (drawn faintly behind the
  // content, mostly near the edges) and an optional greeting pill for holidays.
  const easterSunday = (y) => {   // Gregorian computus (western Easter)
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), gg = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - gg + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, mo - 1, da);
  };
  const md = (d) => (d.getMonth() + 1) * 100 + d.getDate();   // 1224 = 24 Dec
  const THEMES = {
    classic: { name: 'Classic', bg: '#0b0d12', g1: [13, 216, 191], g2: [255, 87, 34], acc: '#0DD8BF' },
    // months
    m1: { name: 'January', bg: '#0a1020', g1: [120, 180, 255], g2: [180, 220, 255], acc: '#8fd3ff', deco: 'snow' },
    m2: { name: 'February', bg: '#100c1c', g1: [170, 140, 255], g2: [120, 180, 255], acc: '#b9a6ff', deco: 'snow' },
    m3: { name: 'March', bg: '#0a1410', g1: [110, 220, 150], g2: [120, 180, 255], acc: '#7ee2a8', deco: 'rain' },
    m4: { name: 'April', bg: '#0b140e', g1: [140, 230, 110], g2: [255, 220, 120], acc: '#a3e878', deco: 'rain' },
    m5: { name: 'May', bg: '#140c14', g1: [255, 140, 200], g2: [140, 230, 110], acc: '#ff9fd2', deco: 'petals' },
    m6: { name: 'June', bg: '#12110a', g1: [255, 210, 80], g2: [120, 220, 140], acc: '#ffd45c', deco: 'sun' },
    m7: { name: 'July', bg: '#140e08', g1: [255, 160, 60], g2: [255, 220, 120], acc: '#ffb347', deco: 'sun' },
    m8: { name: 'August', bg: '#13100a', g1: [255, 200, 90], g2: [255, 120, 60], acc: '#ffcf6b', deco: 'sun' },
    m9: { name: 'September', bg: '#130f0a', g1: [240, 170, 70], g2: [180, 90, 40], acc: '#f2b45a', deco: 'leaves' },
    m10: { name: 'October', bg: '#140c08', g1: [255, 120, 40], g2: [200, 60, 40], acc: '#ff8c42', deco: 'leaves' },
    m11: { name: 'November', bg: '#0c0f14', g1: [130, 150, 180], g2: [90, 110, 150], acc: '#a9bdd6', deco: 'rain' },
    m12: { name: 'December', bg: '#08101c', g1: [90, 160, 255], g2: [200, 230, 255], acc: '#7cc4ff', deco: 'snow' },
    // holidays (auto window in when(date))
    christmas: { name: '🎄 Christmas', bg: '#0a1410', g1: [220, 40, 50], g2: [40, 170, 90], acc: '#f4c542', deco: 'christmas',
      when: (d) => md(d) >= 1220 && md(d) <= 1227, greet: { lv: '🎄 Priecīgus Ziemassvētkus!', ru: '🎄 Счастливого Рождества!', en: '🎄 Merry Christmas!' } },
    newyear: { name: '🎆 New Year', bg: '#0b0a18', g1: [244, 197, 66], g2: [180, 80, 255], acc: '#f4c542', deco: 'fireworks',
      when: (d) => md(d) >= 1228 || md(d) <= 103, greet: { lv: '🎆 Laimīgu Jauno gadu!', ru: '🎆 С Новым годом!', en: '🎆 Happy New Year!' } },
    valentine: { name: '💗 Valentine’s Day', bg: '#160a10', g1: [255, 80, 130], g2: [255, 160, 190], acc: '#ff7aa8', deco: 'hearts',
      when: (d) => md(d) >= 210 && md(d) <= 214, greet: { lv: '💗 Sveiciens Valentīndienā!', ru: '💗 С Днём святого Валентина!', en: '💗 Happy Valentine’s Day!' } },
    easter: { name: '🥚 Easter', bg: '#0e120c', g1: [255, 220, 120], g2: [160, 220, 255], acc: '#ffd86b', deco: 'eggs',
      when: (d) => { const e = easterSunday(d.getFullYear()), diff = Math.round((d - e) / 864e5); return diff >= -6 && diff <= 1; },
      greet: { lv: '🥚 Priecīgas Lieldienas!', ru: '🥚 Светлой Пасхи!', en: '🥚 Happy Easter!' } },
    may4: { name: '4 May (Latvia)', bg: '#110a0c', g1: [158, 48, 57], g2: [255, 255, 255], acc: '#e0566a', deco: 'flag',
      when: (d) => md(d) >= 501 && md(d) <= 504, greet: { lv: 'Sveicam 4. maijā!', ru: 'С Днём восстановления независимости!', en: 'Happy Restoration Day, Latvia!' } },
    jani: { name: '🌿 Jāņi', bg: '#0a120a', g1: [120, 200, 80], g2: [255, 200, 60], acc: '#a6e36b', deco: 'oak',
      when: (d) => md(d) >= 619 && md(d) <= 624, greet: { lv: '🌿 Līgo! Priecīgus Jāņus!', ru: '🌿 Лиго! С праздником Янов!', en: '🌿 Līgo! Happy Midsummer!' } },
    halloween: { name: '🎃 Halloween', bg: '#120a06', g1: [255, 120, 20], g2: [130, 60, 200], acc: '#ff8a1f', deco: 'pumpkins',
      when: (d) => md(d) >= 1025 && md(d) <= 1031, greet: { lv: '🎃 Jautru Helovīnu!', ru: '🎃 Весёлого Хэллоуина!', en: '🎃 Happy Halloween!' } },
    nov18: { name: '18 November (Latvia)', bg: '#110a0c', g1: [158, 48, 57], g2: [255, 255, 255], acc: '#e0566a', deco: 'flag',
      when: (d) => md(d) >= 1114 && md(d) <= 1118, greet: { lv: 'Daudz laimes, Latvija!', ru: 'С днём рождения, Латвия!', en: 'Happy birthday, Latvia!' } },
  };
  const HOLIDAYS = ['christmas', 'newyear', 'valentine', 'easter', 'may4', 'jani', 'halloween', 'nov18'];
  const autoTheme = (d = new Date(new Date().toLocaleString('en-US', { timeZone: TZ }))) => HOLIDAYS.find((k) => THEMES[k].when(d)) || 'm' + (d.getMonth() + 1);
  let postTheme = (() => { try { return localStorage.getItem('mk_post_theme') || 'auto'; } catch (e) { return 'auto'; } })();
  let postGreet = true;   // greeting pill on holiday looks
  const TH = () => THEMES[postTheme === 'auto' ? autoTheme() : postTheme] || THEMES.classic;
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  function seeded(n) { let s = n; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  // spots for decorations: along the edges and corners, never in the middle where the numbers are
  function edgeSpots(W, H, n, rnd) {
    const out = [];
    for (let i = 0; i < n * 4 && out.length < n; i++) {
      const x = rnd() * W, y = rnd() * H;
      const fx = Math.min(x, W - x) / W, fy = Math.min(y, H - y) / H;
      if (fx < 0.065 || fy < 0.055) out.push([x, y, 0.5 + rnd()]);   // outer rim only, so nothing crosses the text
    }
    return out;
  }
  function paintBg(g, W, H) {
    const t = TH();
    g.fillStyle = t.bg; g.fillRect(0, 0, W, H);
    let rg = g.createRadialGradient(W * 0.88, H * 0.06, 0, W * 0.88, H * 0.06, W * 0.9);
    rg.addColorStop(0, rgba(t.g1, 0.28)); rg.addColorStop(1, rgba(t.g1, 0)); g.fillStyle = rg; g.fillRect(0, 0, W, H);
    rg = g.createRadialGradient(W * 0.05, H, 0, W * 0.05, H, W * 0.8);
    rg.addColorStop(0, rgba(t.g2, 0.15)); rg.addColorStop(1, rgba(t.g2, 0)); g.fillStyle = rg; g.fillRect(0, 0, W, H);
    if (t.deco) { g.save(); DECO[t.deco](g, W, H, t, seeded(W + H + t.deco.length * 97)); g.restore(); }
  }
  // MYKARR wordmark in the middle (with the greeting above it)
  function drawWordmark(g, W, y, size, acc) {
    const F = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
    g.save(); g.font = `800 ${size}px ${F}`; g.letterSpacing = '7px'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    const a = g.measureText('MY').width, b = g.measureText('KARR').width, x = (W - a - b) / 2;
    g.fillStyle = '#fff'; g.fillText('MY', x, y); g.fillStyle = acc; g.fillText('KARR', x + a, y); g.restore();
  }
  let postTitle = '';   // the big title on the picture ('' = the default for the type and language)
  const defaultTitle = (type) => type === 'roads' ? RT[postLang].title : type === 'map' ? MT[postLang].title
    : XT[type] ? XT[type][postLang].title
    : type === 'numbers' ? { lv: 'skaitļos', ru: 'в цифрах', en: 'in numbers' }[postLang]
    : type === 'recap' ? RC[postLang].cover
    : type === 'times' ? BT[postLang].title : type === 'fuel' ? FT[postLang].title
    : type === 'drop' ? DT[postLang].title : PT[postLang].title;
  function paintGreet(g) {
    const t = TH(); if (!t.greet || !postGreet) return;
    const F = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', txt = t.greet[postLang];
    g.save(); g.font = `700 30px ${F}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.letterSpacing = '0px';
    const w = g.measureText(txt).width + 48, x = (g.canvas.width - w) / 2, y = 26;
    g.fillStyle = rgba(t.g1, 0.85); g.beginPath(); g.roundRect(x, y, w, 52, 26); g.fill();
    g.fillStyle = '#fff'; g.fillText(txt, x + 24, y + 27); g.restore();
  }
  const DECO = {
    snow(g, W, H, t, rnd) {
      g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineCap = 'round';
      for (const [x, y, s] of edgeSpots(W, H, 26, rnd)) {
        const r = 10 + s * 16; g.lineWidth = 2 + s;
        for (let k = 0; k < 6; k++) {
          const a = k * Math.PI / 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke();
          const bx = x + Math.cos(a) * r * 0.6, by = y + Math.sin(a) * r * 0.6;
          g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + Math.cos(a + 0.7) * r * 0.3, by + Math.sin(a + 0.7) * r * 0.3); g.stroke();
          g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + Math.cos(a - 0.7) * r * 0.3, by + Math.sin(a - 0.7) * r * 0.3); g.stroke();
        }
      }
    },
    rain(g, W, H, t, rnd) {
      g.strokeStyle = rgba(t.g1, 0.22); g.lineCap = 'round';
      for (const [x, y, s] of edgeSpots(W, H, 40, rnd)) { g.lineWidth = 2 + s; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 8 * s, y + 34 * s); g.stroke(); }
    },
    petals(g, W, H, t, rnd) {
      for (const [x, y, s] of edgeSpots(W, H, 26, rnd)) {
        g.fillStyle = rgba(rnd() > 0.5 ? t.g1 : [255, 255, 255], 0.22);
        g.beginPath(); g.ellipse(x, y, 16 * s, 8 * s, rnd() * Math.PI, 0, Math.PI * 2); g.fill();
      }
    },
    sun(g, W, H, t) {
      const cx = W * 0.9, cy = H * 0.05;
      g.strokeStyle = rgba(t.g1, 0.18); g.lineWidth = 6; g.lineCap = 'round';
      for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; g.beginPath(); g.moveTo(cx + Math.cos(a) * 150, cy + Math.sin(a) * 150); g.lineTo(cx + Math.cos(a) * 240, cy + Math.sin(a) * 240); g.stroke(); }
      g.fillStyle = rgba(t.g1, 0.16); g.beginPath(); g.arc(cx, cy, 120, 0, Math.PI * 2); g.fill();
    },
    leaves(g, W, H, t, rnd) {
      for (const [x, y, s] of edgeSpots(W, H, 22, rnd)) {
        const c = [t.g1, t.g2, [230, 190, 80]][Math.floor(rnd() * 3)];
        g.save(); g.translate(x, y); g.rotate(rnd() * Math.PI * 2); g.fillStyle = rgba(c, 0.3);
        g.beginPath(); g.moveTo(0, -26 * s); g.quadraticCurveTo(20 * s, 0, 0, 26 * s); g.quadraticCurveTo(-20 * s, 0, 0, -26 * s); g.fill();
        g.strokeStyle = rgba([0, 0, 0], 0.25); g.lineWidth = 2; g.beginPath(); g.moveTo(0, -24 * s); g.lineTo(0, 24 * s); g.stroke(); g.restore();
      }
    },
    christmas(g, W, H, t, rnd) {
      DECO.snow(g, W, H, t, rnd);
      // a garland of baubles along the bottom edge
      const cols = ['#e63946', '#f4c542', '#2a9d8f', '#ffffff'];
      g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 3;
      g.beginPath(); for (let x = 0; x <= W; x += 20) { const y = H - 26 - Math.sin(x / W * Math.PI * 4) * 14; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      for (let i = 0; i < 9; i++) {
        const x = (i + 0.5) * W / 9, y = H - 26 - Math.sin(x / W * Math.PI * 4) * 14 + 18;
        g.fillStyle = cols[i % cols.length]; g.globalAlpha = 0.55; g.beginPath(); g.arc(x, y, 13, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
      }
    },
    fireworks(g, W, H, t, rnd) {
      const cols = [[244, 197, 66], [255, 100, 160], [13, 216, 191], [180, 120, 255]];
      [[0.86, 0.1, 150], [0.12, 0.92, 120], [0.93, 0.85, 90], [0.08, 0.2, 80]].forEach(([fx, fy, r], i) => {
        const cx = W * fx, cy = H * fy, c = cols[i % cols.length];
        g.strokeStyle = rgba(c, 0.35); g.lineWidth = 4; g.lineCap = 'round';
        for (let k = 0; k < 18; k++) { const a = k * Math.PI / 9 + rnd() * 0.1; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.25, cy + Math.sin(a) * r * 0.25); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.stroke(); }
        g.fillStyle = rgba(c, 0.5); for (let k = 0; k < 18; k++) { const a = k * Math.PI / 9 + 0.17; g.beginPath(); g.arc(cx + Math.cos(a) * r * 1.12, cy + Math.sin(a) * r * 1.12, 4, 0, Math.PI * 2); g.fill(); }
      });
    },
    hearts(g, W, H, t, rnd) {
      for (const [x, y, s] of edgeSpots(W, H, 20, rnd)) {
        const r = 12 * s + 8; g.fillStyle = rgba(rnd() > 0.4 ? t.g1 : t.g2, 0.28);
        g.beginPath(); g.moveTo(x, y + r * 0.9);
        g.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.3, x, y - r * 0.4);
        g.bezierCurveTo(x + r * 0.6, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9); g.fill();
      }
    },
    eggs(g, W, H, t, rnd) {
      const cols = [[255, 216, 107], [160, 220, 255], [255, 160, 200], [160, 230, 140]];
      for (const [x, y, s] of edgeSpots(W, H, 16, rnd)) {
        const c = cols[Math.floor(rnd() * 4)], rx = 16 * s + 6, ry = rx * 1.3;
        g.save(); g.translate(x, y); g.rotate((rnd() - 0.5) * 0.8);
        g.fillStyle = rgba(c, 0.35); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-rx * 0.9, -ry * 0.1); g.lineTo(rx * 0.9, -ry * 0.1); g.stroke();
        g.restore();
      }
    },
    flag(g, W, H) {
      // Latvian flag colours (carmine–white–carmine, 2:1:2) as a band along the bottom edge
      const h = 36, y = H - h;
      g.globalAlpha = 0.85;
      g.fillStyle = '#9E3039'; g.fillRect(0, y, W, h * 0.4); g.fillStyle = '#ffffff'; g.fillRect(0, y + h * 0.4, W, h * 0.2);
      g.fillStyle = '#9E3039'; g.fillRect(0, y + h * 0.6, W, h * 0.4); g.globalAlpha = 1;
    },
    oak(g, W, H, t, rnd) {
      // an oak-leaf wreath edge: leaves along the top and bottom with a few yellow flowers
      for (let i = 0; i < 26; i++) {
        const top = i < 13, x = ((i % 13) + 0.5) * W / 13 + (rnd() - 0.5) * 20, y = top ? 18 + rnd() * 20 : H - 18 - rnd() * 20;
        g.save(); g.translate(x, y); g.rotate((top ? 0.3 : -0.3) + (rnd() - 0.5) * 0.8); g.fillStyle = rgba([110, 180, 70], 0.4);
        g.beginPath();
        for (let k = 0; k <= 10; k++) { const yy = -30 + k * 6, w = 8 + Math.sin(k * 1.6) * 5 * (k % 2 ? 1 : 0.4); g.lineTo(w, yy); }
        for (let k = 10; k >= 0; k--) { const yy = -30 + k * 6, w = 8 + Math.sin(k * 1.6) * 5 * (k % 2 ? 1 : 0.4); g.lineTo(-w, yy); }
        g.fill(); g.restore();
        if (i % 4 === 1) { g.fillStyle = 'rgba(255,210,60,.55)'; g.beginPath(); g.arc(x + 14, y, 7, 0, Math.PI * 2); g.fill(); }
      }
    },
    pumpkins(g, W, H, t, rnd) {
      for (const [x, y, s] of edgeSpots(W, H, 10, rnd)) {
        const r = 16 * s + 10; g.fillStyle = rgba(t.g1, 0.35);
        for (const dx of [-0.45, 0, 0.45]) { g.beginPath(); g.ellipse(x + dx * r, y, r * 0.55, r * 0.8, 0, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = 'rgba(90,140,60,.5)'; g.fillRect(x - 3, y - r * 1.05, 6, r * 0.35);
      }
    },
  };
  const themeOptions = () => {
    const auto = autoTheme();
    const btn = (k, label) => `<button data-th="${k}" class="${postTheme === k ? 'on' : ''}">${label}</button>`;
    return `<label>Look</label><div class="chips" id="ptTheme">${btn('auto', '✨ Auto: ' + THEMES[auto].name)}${btn('classic', 'Classic')}</div>
      <details class="pt-looks"><summary class="muted">More looks: months and holidays</summary>
      <div class="chips" style="margin-top:8px">${HOLIDAYS.map((k) => btn(k, THEMES[k].name)).join('')}</div>
      <div class="chips" style="margin-top:6px">${Array.from({ length: 12 }, (_, i) => btn('m' + (i + 1), THEMES['m' + (i + 1)].name)).join('')}</div></details>
      ${TH().greet ? `<label class="cd-sw" style="margin-top:6px"><input type="checkbox" id="ptGreet" ${postGreet ? 'checked' : ''}> Greeting on the picture</label>` : ''}`;
  };
  // the period in words, for the numbers picture and its caption
  const numSpan = (data, l) => {
    if (data.s.all_time) return new Date().toLocaleDateString({ lv: 'lv-LV', ru: 'ru-RU' }[l] || 'en-GB', { month: 'long', year: 'numeric' });
    const d = carDays;
    return { lv: d === 365 ? 'pēdējā gadā' : 'pēdējās ' + d + ' dienās', ru: d === 365 ? 'за последний год' : 'за последние ' + d + ' дней', en: d === 365 ? 'in the last year' : 'in the last ' + d + ' days' }[l];
  };
  function drawCard(cv, data, opt) {   // opt = { title, sub, items: [{ num, label }] } for the road and map pictures
    const W = 1080, H = { square: 1080, portrait: 1350, story: 1920 }[postSize];
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), F = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', ACC = TH().acc, NEEDLE = '#ff5722';
    paintBg(g, W, H);
    // gauge arc in the corner (app numbers only: the other pictures have long titles there)
    if (!opt) {
    const cx = W - 150, cy = 170, R = 100;
    g.lineCap = 'round'; g.lineWidth = 14; g.strokeStyle = 'rgba(255,255,255,.12)';
    g.beginPath(); g.arc(cx, cy, R, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
    g.strokeStyle = ACC; g.beginPath(); g.arc(cx, cy, R, Math.PI * 0.75, Math.PI * 1.95); g.stroke();
    const na = Math.PI * 1.95; g.strokeStyle = NEEDLE; g.lineWidth = 8;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(na) * (R - 26), cy + Math.sin(na) * (R - 26)); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 12, 0, Math.PI * 2); g.fill();
    }
    // wordmark + title
    const pad = 90;
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    drawWordmark(g, W, 150, 50, ACC); g.textAlign = 'left';
    g.fillStyle = '#fff'; g.font = `800 ${postSize === 'story' ? 88 : 76}px ${F}`;
    g.fillText(postTitle || (opt ? opt.title : defaultTitle('numbers')), pad, postSize === 'story' ? 300 : 260);
    g.fillStyle = 'rgba(255,255,255,.6)'; g.font = `500 32px ${F}`;
    const sub = opt ? opt.sub : { lv: 'Latvijas autovadītāji kopā · ', ru: 'Водители Латвии вместе · ', en: 'Drivers in Latvia, together · ' }[postLang] + numSpan(data, postLang);
    g.fillText(sub, pad, postSize === 'story' ? 360 : 312);
    // the numbers
    const items = opt ? opt.items : scPick.map((k) => scText(k, data.s, data.places, postLang));
    const top = postSize === 'story' ? 470 : 380, bottom = H - 170;
    const grid = postSize === 'square' && items.length === 4;
    const cols = grid ? 2 : 1, rows = Math.ceil(items.length / cols);
    const cw = (W - pad * 2 - (cols - 1) * 30) / cols;
    const ch = Math.min((bottom - top - (rows - 1) * 26) / rows, grid ? 999 : 300);
    const y0 = top + (bottom - top - (rows * ch + (rows - 1) * 26)) / 2;   // the group sits in the middle
    items.forEach((it, i) => {
      const x = pad + (i % cols) * (cw + 30), y = y0 + Math.floor(i / cols) * (ch + 26);
      g.fillStyle = 'rgba(10,10,18,.55)'; g.beginPath(); g.roundRect(x, y, cw, ch, 28); g.fill();
      g.fillStyle = 'rgba(255,255,255,.05)'; g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = 2;
      g.beginPath(); g.roundRect(x, y, cw, ch, 28); g.fill(); g.stroke();
      g.fillStyle = ACC; g.beginPath(); g.roundRect(x, y + 26, 8, ch - 52, 4); g.fill();
      let size = Math.min(grid ? 92 : 120, ch * 0.5);
      g.font = `800 ${size}px ${F}`;
      while (g.measureText(it.num).width > cw - 80 && size > 40) { size -= 4; g.font = `800 ${size}px ${F}`; }
      const lsize = Math.min(36, Math.max(26, ch * 0.16));
      const gap = size * 0.22 + 10;   // room for the comma's tail in 9,300
      const blockH = size * 0.74 + gap + lsize;
      const by = y + (ch - blockH) / 2 + size * 0.74;
      g.fillStyle = '#fff'; g.fillText(it.num, x + 44, by);
      let ls = lsize; g.font = `600 ${ls}px ${F}`;
      while (g.measureText(it.label).width > cw - 70 && ls > 18) { ls -= 1; g.font = `600 ${ls}px ${F}`; }
      g.fillStyle = 'rgba(255,255,255,.72)'; g.fillText(it.label, x + 44, by + gap + lsize);
    });
    // footer
    g.fillStyle = 'rgba(255,255,255,.75)'; g.font = `600 34px ${F}`;
    g.fillText(opt && opt.url ? opt.url : 'mykarr.app', pad, H - 80);
  }

  // ================================================================ 📣 POSTS
  // Ready-to-post pictures and captions. Weekly prices: supabase/price_history.sql → admin_fuel_week(week).
  let postWeek = 'last', postLang = 'lv', postSize = 'square', postGrades = ['95', 'diesel', 'lpg'];
  const PT = {
    lv: { title: 'Degvielas cenas', week: 'nedēļa', avg: 'vidēji', low: 'zemākā', vs: 'pret iepriekšējo nedēļu', same: 'tikpat',
      foot: 'Autovadītāju apstiprinātas cenas MYKARR kartē', cta: 'Skaties karti →', none: 'nav datu',
      g: { 95: '95', 98: '98', 100: '100', diesel: 'DD', diesel_plus: 'DD+', lpg: 'Gāze' },
      months: ['janv.', 'febr.', 'marts', 'apr.', 'maijs', 'jūn.', 'jūl.', 'aug.', 'sept.', 'okt.', 'nov.', 'dec.'] },
    en: { title: 'Fuel prices', week: 'week', avg: 'average', low: 'lowest', vs: 'vs last week', same: 'no change',
      foot: 'Prices confirmed by drivers on the MYKARR map', cta: 'See the map →', none: 'no data',
      g: { 95: '95', 98: '98', 100: '100', diesel: 'Diesel', diesel_plus: 'Diesel+', lpg: 'LPG' },
      months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] },
    ru: { title: 'Цены на топливо', week: 'неделя', avg: 'в среднем', low: 'ниже всего', vs: 'к прошлой неделе', same: 'без изменений',
      foot: 'Цены, подтверждённые водителями на карте MYKARR', cta: 'Смотри карту →', none: 'нет данных',
      g: { 95: '95', 98: '98', 100: '100', diesel: 'ДТ', diesel_plus: 'ДТ+', lpg: 'Газ' },
      months: ['янв.', 'февр.', 'марта', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'] },
  };
  const ptRange = (a, b, l) => {
    const A = new Date(a + 'T12:00:00'), B = new Date(b + 'T12:00:00'), m = PT[l].months;
    if (l === 'en') return A.getMonth() === B.getMonth() ? `${A.getDate()}–${B.getDate()} ${m[B.getMonth()]}` : `${A.getDate()} ${m[A.getMonth()]} – ${B.getDate()} ${m[B.getMonth()]}`;
    return A.getMonth() === B.getMonth() ? `${A.getDate()}.–${B.getDate()}. ${m[B.getMonth()]}` : `${A.getDate()}. ${m[A.getMonth()]} – ${B.getDate()}. ${m[B.getMonth()]}`;
  };
  const shortStation = (nm, id) => {
    const s = nm.get('fuel', id); if (!s) return null;
    const street = (s.address || '').split(',')[0].trim();
    return [s.brand || s.name, street && street !== (s.brand || s.name) ? street : ''].filter(Boolean).join(' · ');
  };
  const cents = (a, b) => (a != null && b != null ? Math.round((a - b) * 1000) / 10 : null);
  const eur = (v, l) => (v == null ? '—' : Number(v).toFixed(3).replace('.', l === 'en' ? '.' : ','));

  // One picture maker for every kind of post: pick the kind, pick the data, then download + copy.
  let postType = 'week';
  const PTYPES = [['week', '⛽ Weekly prices'], ['drop', '📉 Price drop'], ['towns', '🏙 Cheapest towns'], ['gap', '💸 Price gap'], ['roads', '🚧 Roads & weather'],
    ['map', '🗺 Map facts'], ['rated', '⭐ Best rated'], ['news', '🆕 New on the map'], ['times', '⏰ Best time to fill up'], ['fuel', '⛽ Fuel & car facts'], ['numbers', '🚗 App numbers'], ['recap', '🎁 Year recap']];
  const SIZES = '<button data-z="square">Post 1080 × 1080</button><button data-z="portrait">Feed 1080 × 1350</button><button data-z="story">Story 1080 × 1920</button>';
  loaders.posts = async function () {
    const el = $('tab-posts');
    el.innerHTML = `<h2 class="sec-h" style="margin-top:0">📸 Make a post</h2>
      <p class="muted" style="margin:-4px 0 12px;font-size:14px">Pick what the post is about and the data, then download the picture and copy the caption. Every caption has its own <code>?ref=</code> link, so Stats shows what each post brought.</p>
      <div class="row" style="margin-bottom:14px"><div class="seg" id="ptType" style="flex-wrap:wrap">${PTYPES.map(([k, t]) => `<button data-k="${k}" class="${k === postType ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      <div id="ptData"></div>
      <div class="card" id="ptPic" style="margin-top:14px;display:none"><h3>Picture and caption</h3><div class="sc-wrap"><div class="f">
        <div id="ptExtra"></div>
        <div id="ptLook"></div>
        <label>Language</label><div class="chips" id="ptLang"><button data-l="lv">LV</button><button data-l="ru">RU</button><button data-l="en">EN</button></div>
        <label>Size</label><div class="chips" id="ptSize">${SIZES}</div>
        <label>Title on the picture <small class="muted">(empty = the usual one)</small></label><input id="ptTitle" maxlength="28" style="width:100%">
        <div class="row" style="margin-top:16px"><button class="btn1" id="ptDl">⬇ Download PNG</button></div>
        <label style="margin-top:18px">Post text <small class="muted">(paste it with the picture; it isn't printed on it. Your edits are kept when you change the look or size)</small></label><textarea id="ptCap" rows="8" style="width:100%"></textarea>
        <div class="row" style="margin-top:8px"><button class="btn2 btnsm" id="ptCopy">Copy text</button><button class="btn2 btnsm" id="ptCapReset" style="display:none">↺ Suggested text</button></div></div>
        <canvas id="ptCanvas" class="sc-canvas"></canvas></div></div>
      <div id="ptMore"></div>`;
    $('ptType').onclick = (e) => { const b = e.target.closest('button'); if (b && b.dataset.k !== postType) { postType = b.dataset.k; postTitle = ''; loaders.posts(); } };
    let pic = null;   // { extra, bind(redraw), draw(canvas), caption(), file() }
    const redraw = () => {
      $('ptPic').style.display = pic ? '' : 'none';
      if (!pic) return;
      document.querySelectorAll('#ptLang button').forEach((b) => b.classList.toggle('on', b.dataset.l === postLang));
      document.querySelectorAll('#ptSize button').forEach((b) => b.classList.toggle('on', b.dataset.z === postSize));
      const det = $('ptLook').querySelector('details'), open = det ? det.open : !['auto', 'classic'].includes(postTheme);
      $('ptLook').innerHTML = themeOptions();
      if (open) $('ptLook').querySelector('details').open = true;
      $('ptTitle').placeholder = defaultTitle(postType);
      if (document.activeElement !== $('ptTitle')) $('ptTitle').value = postTitle;
      pic.draw($('ptCanvas'));
      paintGreet($('ptCanvas').getContext('2d'));
      if (!capEdited) {
        const greet = TH().greet && postGreet ? TH().greet[postLang] + '\n\n' : '';
        $('ptCap').value = greet + pic.caption();
      }
      $('ptCapReset').style.display = capEdited ? '' : 'none';
    };
    let capEdited = false;   // the person changed the post text: keep it until the data or language changes
    const setPic = (p) => { pic = p; capEdited = false; $('ptExtra').innerHTML = (p && p.extra) || ''; if (p && p.bind) p.bind(redraw); redraw(); };
    $('ptCap').oninput = () => { capEdited = true; $('ptCapReset').style.display = ''; };
    $('ptCapReset').onclick = () => { capEdited = false; redraw(); };
    $('ptTitle').oninput = (e) => { postTitle = e.target.value.trim(); redraw(); };
    $('ptLook').onclick = (e) => {
      const b = e.target.closest('button[data-th]'); if (!b) return;
      postTheme = b.dataset.th; try { localStorage.setItem('mk_post_theme', postTheme); } catch (x) {}
      redraw();
    };
    $('ptLook').onchange = (e) => { if (e.target.id === 'ptGreet') { postGreet = e.target.checked; redraw(); } };
    $('ptLang').onclick = (e) => {
      const b = e.target.closest('button'); if (!b || b.dataset.l === postLang) return;
      if (capEdited && !confirm('Switch language? Your edited post text will be replaced with the text in the new language.')) return;
      postLang = b.dataset.l; capEdited = false; postTitle = ''; redraw();
    };
    $('ptSize').onclick = (e) => { const b = e.target.closest('button'); if (b) { postSize = b.dataset.z; redraw(); } };
    $('ptDl').onclick = () => { if (!pic) return; const a = document.createElement('a'); a.download = pic.file() + '-' + postLang + '-' + postSize + '.png'; a.href = $('ptCanvas').toDataURL('image/png'); a.click(); };
    $('ptCopy').onclick = async () => { try { await navigator.clipboard.writeText($('ptCap').value); toast('Text copied'); } catch (e) { $('ptCap').select(); toast('Press Ctrl + C'); } };
    linksSection($('ptMore'));
    const box = $('ptData'); loading(box);
    let nm;
    try { nm = await loadNames(); } catch (e) { failed(box, e); return; }
    if (postType === 'week') weekData(box, nm, setPic);
    else if (postType === 'drop') dropData(box, nm, setPic);
    else if (postType === 'roads') roadsData(box, nm, setPic);
    else if (postType === 'towns') townsData(box, nm, setPic);
    else if (postType === 'gap') gapData(box, nm, setPic);
    else if (postType === 'rated') ratedData(box, nm, setPic);
    else if (postType === 'news') newsData(box, nm, setPic);
    else if (postType === 'map') mapData(box, nm, setPic);
    else if (postType === 'recap') recapData(box, nm, setPic);
    else if (postType === 'times') timesData(box, nm, setPic);
    else if (postType === 'fuel') fuelData(box, nm, setPic);
    else numbersData(box, nm, setPic);
  };

  // ---- ⛽ weekly prices (admin_fuel_week)
  async function weekData(box, nm, setPic) {
    box.innerHTML = `<p class="muted" style="margin:0 0 12px;font-size:14px">Post every Monday. Only confirmed prices count (drivers who agree, a 👍, trusted scouts, the chains' own prices), never guesses.</p>
      <div class="row" style="margin-bottom:12px"><div class="seg" id="pwWeek"><button data-w="last">Last week</button><button data-w="this">This week so far</button></div></div><div id="pwBody"></div>`;
    document.querySelectorAll('#pwWeek button').forEach((b) => b.classList.toggle('on', b.dataset.w === postWeek));
    $('pwWeek').onclick = (e) => { const b = e.target.closest('button'); if (b) { postWeek = b.dataset.w; setPic(null); weekData(box, nm, setPic); } };
    const body = $('pwBody'); loading(body);
    const d = new Date(); if (postWeek === 'last') d.setDate(d.getDate() - 7);
    const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    let w;
    try { w = await rpc('admin_fuel_week', { p_week: iso }); }
    catch (e) {
      if (String(e.message || e).includes('admin_fuel_week')) body.innerHTML = '<div class="none">Run <b>supabase/price_history.sql</b> in Supabase → SQL Editor first.</div>';
      else failed(body, e);
      return;
    }
    const have = new Set(w.grades.map((g) => g.grade));
    const rows = w.grades.map((g) => {
      const c = cents(g.avg, g.prev_avg);
      return `<tr><td>${gradeChip(g.grade)}</td><td class="r"><b>${eur(g.avg, 'en')}</b></td><td class="r">${g.prev_avg != null ? eur(g.prev_avg, 'en') : '—'}</td>
        <td class="r">${c == null ? '—' : c === 0 ? '0' : (c < 0 ? '<span style="color:var(--green)">' + c + ' c</span>' : '<span style="color:var(--red)">+' + c + ' c</span>')}</td>
        <td class="r">${eur(g.min, 'en')}</td><td>${g.cheapest ? esc(nm.station(g.cheapest.station)) + ' <small class="muted">' + day(g.cheapest.day) + '</small>' : ''}</td>
        <td class="r">${g.stations}</td><td class="r">${g.prices}</td></tr>`;
    }).join('');
    body.innerHTML = `<div class="card"><h3>${day(w.week)} – ${day(w.week_end)}</h3>${w.grades.length ? `<table class="mini"><thead><tr><th>Grade</th><th class="r">Week ⌀</th><th class="r">Week before ⌀</th><th class="r">Change</th><th class="r">Lowest</th><th>Lowest at</th><th class="r">Stations</th><th class="r">Prices</th></tr></thead><tbody>${rows}</tbody></table>` : '<div class="none" style="padding:14px">No confirmed prices that week.</div>'}
      <p class="muted" style="font-size:13px;margin:10px 0 0">Week ⌀ = the average of each day's average across stations. A few stations or prices = treat it as a rough number.</p></div>`;
    if (!w.grades.length) { setPic(null); return; }
    postGrades = postGrades.filter((g) => have.has(g)); if (!postGrades.length) postGrades = [...have].slice(0, 3);
    const ORDER = ['95', '98', '100', 'diesel', 'diesel_plus', 'lpg'];
    const items = () => postGrades.map((g) => w.grades.find((x) => x.grade === g)).filter(Boolean).sort((a, b) => ORDER.indexOf(a.grade) - ORDER.indexOf(b.grade));
    setPic({
      extra: `<label>Grades (1–4)</label><div class="chips" id="pwGr">${['95', '98', 'diesel', 'diesel_plus', 'lpg'].map((g) => `<button data-g="${g}" ${have.has(g) ? '' : 'disabled title="No prices that week"'}>${esc({ diesel: 'DD', diesel_plus: 'DD+', lpg: 'LPG' }[g] || g)}</button>`).join('')}</div>`,
      bind(redraw) {
        const sync = () => document.querySelectorAll('#pwGr button').forEach((b) => b.classList.toggle('on', postGrades.includes(b.dataset.g)));
        $('pwGr').onclick = (e) => {
          const b = e.target.closest('button'); if (!b || b.disabled) return; const g = b.dataset.g;
          if (postGrades.includes(g)) { if (postGrades.length > 1) postGrades = postGrades.filter((x) => x !== g); }
          else if (postGrades.length < 4) postGrades.push(g); else toast('4 at most');
          sync(); redraw();
        };
        sync();
      },
      draw: (cv) => drawWeekCard(cv, w, items(), nm),
      file: () => 'mykarr-prices-' + w.week,
      caption() {
        const t = PT[postLang], link = 'mykarr.app/map?ref=week' + w.week.slice(5).replace('-', '');
        const lines = items().map((g) => {
          const c = cents(g.avg, g.prev_avg);
          const cc = String(Math.abs(c)).replace('.', postLang === 'en' ? '.' : ',');
          const ch = c == null ? '' : c === 0 ? ` (${t.same})` : ` (${c < 0 ? '↓ ' : '↑ '}${cc} c)`;
          const low = g.cheapest ? ` · ${t.low} ${eur(g.min, postLang)} €${shortStation(nm, g.cheapest.station) ? ' — ' + shortStation(nm, g.cheapest.station) : ''}` : '';
          return `⛽ ${t.g[g.grade]}: ${t.avg} ${eur(g.avg, postLang)} €${ch}${low}`;
        });
        const head = { lv: `Degvielas cenas Latvijā, ${ptRange(w.week, w.week_end, 'lv')}:`, ru: `Цены на топливо в Латвии, ${ptRange(w.week, w.week_end, 'ru')}:`, en: `Fuel prices in Latvia, ${ptRange(w.week, w.week_end, 'en')}:` }[postLang];
        const tail = { lv: `Cenas ziņo un apstiprina autovadītāji MYKARR lietotnē. Skaties, kur šodien lētāk:\n${link}`,
          ru: `Цены сообщают и подтверждают водители в приложении MYKARR. Где дешевле сегодня:\n${link}`,
          en: `Prices are reported and confirmed by drivers in the MYKARR app. See where it's cheapest today:\n${link}` }[postLang];
        return head + '\n\n' + lines.join('\n') + '\n\n' + tail;
      },
    });
  }

  // ---- 📉 price drops (admin_price_drops)
  let dropDays = 3, dropGrade = 'all';
  const DT = {
    lv: { title: 'Cena nokritās!', was: 'bija', low30: 'Zemākā cena šeit 30 dienās', avg: 'Vidēji šodien', foot: 'Autovadītāju apstiprināta cena MYKARR kartē', cta: 'Skaties karti →', today: 'šodien', yday: 'vakar' },
    ru: { title: 'Цена упала!', was: 'было', low30: 'Самая низкая цена здесь за 30 дней', avg: 'В среднем сегодня', foot: 'Цена, подтверждённая водителями на карте MYKARR', cta: 'Смотри карту →', today: 'сегодня', yday: 'вчера' },
    en: { title: 'Price drop!', was: 'was', low30: 'Lowest price here in 30 days', avg: 'Average today', foot: 'Price confirmed by drivers on the MYKARR map', cta: 'See the map →', today: 'today', yday: 'yesterday' },
  };
  async function dropData(box, nm, setPic) {
    box.innerHTML = `<p class="muted" style="margin:0 0 12px;font-size:14px">Stations whose confirmed price fell at least 2 cents from the last day it had a price. Good for a quick post the same day. Pick one with <b>Use</b>.</p>
      <div class="row" style="margin-bottom:12px"><div class="seg" id="pdDays">${[1, 3, 7].map((d) => `<button data-d="${d}" class="${d === dropDays ? 'on' : ''}">${d === 1 ? 'Today' : 'Last ' + d + ' days'}</button>`).join('')}</div></div><div id="pdBody"></div>`;
    $('pdDays').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; dropDays = +b.dataset.d; setPic(null); dropData(box, nm, setPic); };
    const body = $('pdBody'); loading(body);
    let rows;
    try { rows = await rpc('admin_price_drops', { p_days: dropDays, p_min_cents: 2 }); }
    catch (e) {
      if (String(e.message || e).includes('admin_price_drops')) body.innerHTML = '<div class="none">Run <b>supabase/price_history.sql</b> again in Supabase → SQL Editor.</div>';
      else failed(body, e);
      return;
    }
    if (!rows.length) { body.innerHTML = '<div class="none">No price drops of 2+ cents in this time. Check again later.</div>'; setPic(null); return; }
    const all = rows, ORDER = ['95', '98', '100', 'diesel', 'diesel_plus', 'lpg'];
    const have = ORDER.filter((g) => all.some((r) => r.grade === g));
    if (dropGrade !== 'all' && !have.includes(dropGrade)) dropGrade = 'all';
    const render = () => {
      rows = dropGrade === 'all' ? all : all.filter((r) => r.grade === dropGrade);
      body.innerHTML = `<div class="chips" id="pdGrade" style="margin-bottom:10px"><button data-g="all" class="${dropGrade === 'all' ? 'on' : ''}">All fuels · ${all.length}</button>${have.map((g) => `<button data-g="${g}" class="${dropGrade === g ? 'on' : ''}">${esc({ diesel: 'DD', diesel_plus: 'DD+', lpg: 'LPG' }[g] || g)} · ${all.filter((r) => r.grade === g).length}</button>`).join('')}</div>
      <div class="card"><table class="mini"><thead><tr><th>Station</th><th>Grade</th><th class="r">Before</th><th class="r">Now</th><th class="r">Drop</th><th>When</th><th></th><th></th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr data-row="${i}"><td>${esc(nm.station(r.station_id))}</td><td>${gradeChip(r.grade)}</td>
        <td class="r muted">${eur(r.prev_price, 'en')} <small>${day(r.prev_day).slice(0, 6)}</small></td><td class="r"><b>${eur(r.price, 'en')}</b></td>
        <td class="r" style="color:var(--green)"><b>−${String(r.drop_cents).replace(/\.0$/, '')} c</b></td><td>${day(r.day).slice(0, 6)}</td>
        <td>${r.lowest_30 ? '<span class="tag inv" title="Lowest at this station in 30 days">🏆 30-day low</span>' : ''}</td>
        <td><button class="btn2 btnsm" data-i="${i}">Use</button></td></tr>`).join('')}</tbody></table></div>`;
      use(0);
    };
    const use = (i) => {
      body.querySelectorAll('tr[data-row]').forEach((tr) => tr.classList.toggle('pt-sel', +tr.dataset.row === i));
      body.querySelectorAll('button[data-i]').forEach((b) => { const on = +b.dataset.i === i; b.textContent = on ? '✓ In the picture' : 'Use'; b.className = on ? 'btn1 btnsm' : 'btn2 btnsm'; });
      setPic(dropPicture(rows[i], nm));
    };
    body.onclick = (e) => {
      const g = e.target.closest('#pdGrade button'); if (g) { dropGrade = g.dataset.g; render(); return; }
      const b = e.target.closest('button[data-i]'); if (b) use(+b.dataset.i);
    };
    render();
  }
  function dropPicture(r, nm) {
    const st = nm.get('fuel', r.station_id) || {};
    const brand = st.brand || st.name || 'Degvielas stacija';
    const place = (st.address || '').split(',').map((x) => x.trim()).filter(Boolean);
    const when = (l) => { const d = Math.round((new Date(todayIso()) - new Date(r.day)) / 864e5); return d <= 0 ? DT[l].today : d === 1 ? DT[l].yday : day(r.day).slice(0, 6); };
    const dc = (l) => String(r.drop_cents).replace(/\.0$/, '').replace('.', l === 'en' ? '.' : ',');
    return {
      draw: (cv) => drawDropCard(cv, r, brand, place, when(postLang), dc(postLang)),
      file: () => 'mykarr-drop-' + r.station_id + '-' + r.grade,
      caption() {
        const l = postLang, g = PT[l].g[r.grade];
        const link = 'mykarr.app/map?s=' + r.station_id + '&ref=drop' + r.day.slice(5).replace('-', '');
        const line = { lv: `📉 ${brand}${place[0] ? ', ' + place.join(', ') : ''}: ${g} tagad ${eur(r.price, l)} € (${when(l)}), bija ${eur(r.prev_price, l)} € — ${dc(l)} centi lētāk.`,
          ru: `📉 ${brand}${place[0] ? ', ' + place.join(', ') : ''}: ${g} теперь ${eur(r.price, l)} € (${when(l)}), было ${eur(r.prev_price, l)} € — на ${dc(l)} цента дешевле.`,
          en: `📉 ${brand}${place[0] ? ', ' + place.join(', ') : ''}: ${g} is now ${eur(r.price, l)} € (${when(l)}), was ${eur(r.prev_price, l)} € — ${dc(l)} cents cheaper.` }[l];
        const extra = r.lowest_30 ? '\n' + { lv: '🏆 Zemākā cena šajā stacijā pēdējās 30 dienās.', ru: '🏆 Самая низкая цена на этой заправке за 30 дней.', en: '🏆 The lowest price at this station in 30 days.' }[l] : '';
        const tail = { lv: `Cenu apstiprināja autovadītāji MYKARR lietotnē. Karte:\n${link}`, ru: `Цену подтвердили водители в приложении MYKARR. Карта:\n${link}`, en: `Confirmed by drivers in the MYKARR app. Map:\n${link}` }[l];
        return line + extra + '\n\n' + tail;
      },
    };
  }

  // ---- 🚧 roads & weather (road_features: transportdata.gov.lv data the map shows) + 🗺 map facts
  const RT = {
    lv: { title: 'Ceļi šodien', closed: 'slēgti ceļa posmi', works: 'ceļa darbi', planned: 'plānoti ceļa darbi', poor: 'vietas ar sliktu ceļa stāvokli', incident: 'satiksmes notikumi',
      icy: 'meteostacijas ar segumu ap 0 °C', noIce: 'slidenības pazīmju nav', cold: 'aukstākais segums', avg: 'vidējā seguma t°', stations: 'meteostacijas', head: 'Situācija uz Latvijas ceļiem', drive: 'Brauciet uzmanīgi!', src: 'Avots: transportdata.gov.lv' },
    ru: { title: 'Дороги сегодня', closed: 'закрытых участков', works: 'дорожных работ', planned: 'запланированных работ', poor: 'мест с плохим состоянием дороги', incident: 'происшествий',
      icy: 'метеостанций с покрытием около 0 °C', noIce: 'признаков гололёда нет', cold: 'самое холодное покрытие', avg: 'средняя t° покрытия', stations: 'метеостанций', head: 'Ситуация на дорогах Латвии', drive: 'Будьте осторожны!', src: 'Источник: transportdata.gov.lv' },
    en: { title: 'Roads today', closed: 'closed road sections', works: 'roadworks', planned: 'planned roadworks', poor: 'spots with poor road condition', incident: 'traffic incidents',
      icy: 'weather stations with the road near 0 °C', noIce: 'no signs of ice', cold: 'coldest road surface', avg: 'average road t°', stations: 'weather stations', head: 'On Latvia\u2019s roads right now', drive: 'Drive safely!', src: 'Source: transportdata.gov.lv' },
  };
  const MT = {
    lv: { title: 'Karte skaitļos', sub: 'Viss autovadītājam vienā kartē', fuel: 'degvielas stacijas', car_wash: 'auto mazgātavas', ev_charger: 'uzlādes stacijas', car_repair: 'autoservisi', car_parts: 'rezerves daļu veikali', tyres: 'riepu servisi', priced: 'stacijas ar svaigu cenu', cheap: 'lētākā 95 šobrīd', all: 'vietas kartē' },
    ru: { title: 'Карта в цифрах', sub: 'Всё для водителя на одной карте', fuel: 'заправок', car_wash: 'автомоек', ev_charger: 'зарядных станций', car_repair: 'автосервисов', car_parts: 'магазинов запчастей', tyres: 'шиномонтажей', priced: 'заправок со свежей ценой', cheap: 'самый дешёвый 95 сейчас', all: 'мест на карте' },
    en: { title: 'The map in numbers', sub: 'Everything a driver needs on one map', fuel: 'fuel stations', car_wash: 'car washes', ev_charger: 'EV chargers', car_repair: 'repair shops', car_parts: 'parts shops', tyres: 'tyre shops', priced: 'stations with a fresh price', cheap: 'cheapest 95 right now', all: 'places on the map' },
  };
  const cap1 = (x) => x.charAt(0).toUpperCase() + x.slice(1);
  const nfl = (n) => new Intl.NumberFormat({ lv: 'lv-LV', ru: 'ru-RU' }[postLang] || 'en-GB').format(n);
  const tC = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + String(Math.abs(v).toFixed(1)).replace('.', postLang === 'en' ? '.' : ',') + '°';
  const todayText = () => new Date().toLocaleDateString({ lv: 'lv-LV', ru: 'ru-RU' }[postLang] || 'en-GB', { day: 'numeric', month: 'long', timeZone: TZ });
  // a fact chooser (2–4) shared by the road and map pictures
  function factPicture(facts, pick, opts) {
    const avail = () => facts().filter((f) => f.ok !== false);
    return {
      extra: `<label>Facts on the picture (pick 2–4)</label><div class="chips" id="pfFacts"></div>`,
      bind(redraw) {
        const sync = () => {
          $('pfFacts').innerHTML = avail().map((f) => `<button data-k="${f.k}" class="${pick.includes(f.k) ? 'on' : ''}">${esc(f.num)} ${esc(f.label)}</button>`).join('');
        };
        $('pfFacts').onclick = (e) => {
          const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k;
          if (pick.includes(k)) { if (pick.length > 2) pick.splice(pick.indexOf(k), 1); else toast('Keep at least 2'); }
          else if (pick.length < 4) pick.push(k); else toast('4 at most: untick one first');
          sync(); redraw();
        };
        sync();
        $('ptLang').addEventListener('click', () => setTimeout(sync, 0));
      },
      draw: (cv) => { drawCard(cv, null, { url: opts.url || 'mykarr.app/map', title: opts.title(), sub: opts.sub(), items: avail().filter((f) => pick.includes(f.k)) }); },
      file: opts.file,
      caption: () => opts.caption(avail().filter((f) => pick.includes(f.k))),
    };
  }

  let roadPick = ['closed', 'works', 'icy', 'cold'];
  async function roadsData(box, nm, setPic) {
    box.innerHTML = `<p class="muted" style="margin:0 0 12px;font-size:14px">What the 🚧 Ceļi layer shows right now (transportdata.gov.lv, updated every 30 min). Good for a morning post on icy or snowy days. "Near 0 °C" = road surface 0.5 °C or colder.</p><div id="prBody"></div>`;
    const body = $('prBody'); loading(body);
    let rows;
    try { rows = await MK.rpc('road_features'); } catch (e) {
      if (String(e.message || e).includes('road_features')) body.innerHTML = '<div class="none">Run <b>supabase/road_data.sql</b> in Supabase → SQL Editor first.</div>';
      else failed(body, e);
      return;
    }
    const by = (k) => rows.filter((r) => r.kind === k);
    const ws = by('weather').filter((r) => r.props && r.props.road_c != null);
    const icy = ws.filter((r) => r.props.road_c <= 0.5);
    const coldest = ws.slice().sort((a, b) => a.props.road_c - b.props.road_c)[0];
    const avg = ws.length ? ws.reduce((a, r) => a + r.props.road_c, 0) / ws.length : null;
    const notable = [...by('closed'), ...by('winter'), ...by('incident')].slice(0, 8);
    body.innerHTML = `<div class="card"><div class="tiles">
      ${tile(by('closed').length, 'Closed sections')}${tile(by('works').length, 'Roadworks', by('planned').length + ' planned')}
      ${tile(by('winter').length, 'Poor road condition')}${tile(by('incident').length, 'Incidents')}
      ${tile(icy.length + ' / ' + ws.length, 'Stations near 0 °C')}${tile(coldest ? coldest.props.road_c + '°' : '—', 'Coldest road', coldest ? esc(coldest.title) : '')}</div>
      ${notable.length ? `<table class="mini" style="margin-top:12px"><tbody>${notable.map((r) => `<tr><td>${{ closed: '⛔', winter: '❄', incident: '⚠' }[r.kind]}</td><td>${esc(r.title || '')}</td><td class="muted">${esc((r.props && (r.props.road || r.props.place)) || '')}</td></tr>`).join('')}</tbody></table>` : ''}</div>`;
    const facts = () => {
      const t = RT[postLang];
      return [
        { k: 'closed', num: nfl(by('closed').length), label: t.closed, line: `⛔ ${cap1(t.closed)}: ${by('closed').length}` },
        { k: 'works', num: nfl(by('works').length), label: t.works, line: `🚧 ${cap1(t.works)}: ${by('works').length}` },
        { k: 'planned', num: nfl(by('planned').length), label: t.planned, line: `📅 ${cap1(t.planned)}: ${by('planned').length}`, ok: by('planned').length > 0 },
        { k: 'poor', num: nfl(by('winter').length), label: t.poor, line: `❄ ${cap1(t.poor)}: ${by('winter').length}` },
        { k: 'incident', num: nfl(by('incident').length), label: t.incident, line: `⚠ ${cap1(t.incident)}: ${by('incident').length}` },
        { k: 'icy', num: icy.length ? icy.length + ' / ' + ws.length : '0', label: icy.length ? t.icy : t.noIce, line: icy.length ? `🧊 ${cap1(t.icy)}: ${icy.length} / ${ws.length}` : `✅ ${cap1(t.noIce)} (${t.stations}: ${ws.length})`, ok: ws.length > 0 },
        { k: 'cold', num: coldest ? tC(coldest.props.road_c) : '—', label: coldest ? `${t.cold} · ${coldest.title}` : t.cold, line: coldest ? `🌡 ${cap1(t.cold)}: ${tC(coldest.props.road_c)} (${coldest.title})` : '', ok: !!coldest },
        { k: 'avg', num: avg == null ? '—' : tC(avg), label: t.avg, line: avg == null ? '' : `🌡 ${cap1(t.avg)}: ${tC(avg)}`, ok: avg != null },
      ];
    };
    setPic(factPicture(facts, roadPick, {
      title: () => RT[postLang].title,
      sub: () => RT[postLang].head + ' · ' + todayText(),
      file: () => 'mykarr-roads-' + todayIso(),
      caption: (fs) => {
        const t = RT[postLang], link = 'mykarr.app/map?ref=roads' + todayIso().slice(5).replace('-', '');
        const more = { lv: 'Visi slēgtie posmi, ceļa darbi un meteostacijas kartē:', ru: 'Все закрытые участки, работы и метеостанции на карте:', en: 'Every closure, roadworks and weather station on the map:' }[postLang];
        return `${t.head} (${todayText()}):\n\n${fs.map((f) => f.line).filter(Boolean).join('\n')}\n\n${(icy.length || by('winter').length) ? t.drive + ' ' : ''}${more}\n${link}\n\n${t.src}`;
      },
    }));
  }

  let mapPick = ['fuel', 'car_wash', 'ev_charger', 'priced'];
  async function mapData(box, nm, setPic) {
    box.innerHTML = `<p class="muted" style="margin:0 0 12px;font-size:14px">What's on the MYKARR map: places by kind (closed ones left out, approved suggestions counted) and today's prices. "Fresh price" = confirmed by drivers or published by the chain, no guesses.</p><div id="pmBody"></div>`;
    const body = $('pmBody'); loading(body);
    let prices = [];
    try { prices = await MK.rpc('latest_fuel_prices'); } catch (e) { prices = []; }
    const open = [...nm.all.values()].filter((p) => !p._closed);
    const count = (k) => open.filter((p) => p.kind === k).length;
    const good = prices.filter((p) => !MK.isGuess(p) && p.source !== 'unconfirmed');
    const priced = new Set(good.map((p) => p.station_id)).size;
    const c95 = good.filter((p) => p.grade === '95').sort((a, b) => a.price - b.price)[0];
    body.innerHTML = `<div class="card"><div class="tiles">${KINDS.map((k) => tile(count(k), KIND[k] + 's')).join('')}
      ${tile(priced, 'Stations with a fresh price')}${tile(c95 ? Number(c95.price).toFixed(3) : '—', 'Cheapest 95 now', c95 ? esc(nm.station(c95.station_id)) : '')}</div></div>`;
    const facts = () => {
      const t = MT[postLang];
      const out = KINDS.map((k) => ({ k, num: nfl(count(k)), label: t[k], line: `• ${cap1(t[k])}: ${nfl(count(k))}`, ok: count(k) > 0 }));
      out.push({ k: 'all', num: nfl(open.length), label: t.all, line: `• ${cap1(t.all)}: ${nfl(open.length)}` });
      out.push({ k: 'priced', num: nfl(priced), label: t.priced, line: `• ${cap1(t.priced)}: ${nfl(priced)}`, ok: priced > 0 });
      if (c95) { const st = nm.get('fuel', c95.station_id) || {}; const where = [st.brand || st.name, (st.address || '').split(',').pop().trim()].filter(Boolean).join(', ');
        out.push({ k: 'cheap', num: eur(c95.price, postLang) + ' €', label: `${t.cheap}${where ? ' · ' + where : ''}`, line: `⛽ ${cap1(t.cheap)}: ${eur(c95.price, postLang)} €${where ? ' (' + where + ')' : ''}` }); }
      return out;
    };
    setPic(factPicture(facts, mapPick, {
      title: () => MT[postLang].title,
      sub: () => MT[postLang].sub + ' · ' + todayText(),
      file: () => 'mykarr-map-' + todayIso(),
      caption: (fs) => {
        const link = 'mykarr.app/map?ref=map' + todayIso().slice(5).replace('-', '');
        const head = { lv: 'Kas ir MYKARR kartē:', ru: 'Что есть на карте MYKARR:', en: 'What\u2019s on the MYKARR map:' }[postLang];
        const tail = { lv: 'Degvielas cenas, mazgātavas, uzlāde, servisi un ceļu situācija vienuviet. Bez maksas:', ru: 'Цены на топливо, мойки, зарядки, сервисы и ситуация на дорогах в одном месте. Бесплатно:', en: 'Fuel prices, car washes, charging, services and road conditions in one place. Free:' }[postLang];
        return `${head}\n\n${fs.map((f) => f.line).join('\n')}\n\n${tail}\n${link}`;
      },
    }));
  }

  // ---- 🏙 cheapest towns · 💸 price gap · ⭐ best rated · 🆕 new on the map
  const XT = {
    towns: { lv: { title: 'Lētākās pilsētas', sub: 'Vidējā apstiprinātā cena šodien', st: 'stacijas', head: 'Kur šodien lētākā degviela', tail: 'Visas cenas kartē:' },
      ru: { title: 'Самые дешёвые города', sub: 'Средняя подтверждённая цена сегодня', st: 'заправок', head: 'Где сегодня дешевле топливо', tail: 'Все цены на карте:' },
      en: { title: 'Cheapest towns', sub: 'Typical confirmed price today', st: 'stations', head: 'Where fuel is cheapest today', tail: 'Every price on the map:' } },
    gap: { lv: { title: 'Cenu starpība', low: 'lētākā', high: 'dārgākā', gap: 'starpība litrā', tank: 'ietaupījums 50 l tvertnei', st: 'stacijas ar cenu', head: 'Tā pati degviela, tajā pašā pilsētā', tail: 'Pirms tankošanas paskaties kartē:' },
      ru: { title: 'Разница в цене', low: 'дешевле всего', high: 'дороже всего', gap: 'разница за литр', tank: 'экономия на 50 л', st: 'заправок с ценой', head: 'То же топливо, в том же городе', tail: 'Перед заправкой загляни на карту:' },
      en: { title: 'Price gap', low: 'cheapest', high: 'dearest', gap: 'difference per litre', tank: 'saved on a 50 l tank', st: 'stations with a price', head: 'Same fuel, same town', tail: 'Check the map before you fill up:' } },
    rated: { lv: { title: 'Labāk novērtētās', sub: 'Autovadītāju vērtējumi MYKARR kartē', n: 'vērtējumi', head: 'Autovadītāju labāk novērtētās vietas', tail: 'Novērtē arī tu:' },
      ru: { title: 'Лучшие по оценкам', sub: 'Оценки водителей на карте MYKARR', n: 'оценок', head: 'Места с лучшими оценками водителей', tail: 'Оцени и ты:' },
      en: { title: 'Best rated', sub: 'Drivers\u2019 ratings on the MYKARR map', n: 'ratings', head: 'Places drivers rate best', tail: 'Rate yours too:' } },
    news: { lv: { title: 'Jaunumi kartē', added: 'jaunas vietas pievienotas', closed: 'slēgtas vietas izņemtas', fixed: 'vietas izlabotas', ratings: 'jauni vērtējumi', raters: 'cilvēki vērtēja vietas', head: 'Ko autovadītāji uzlaboja MYKARR kartē', newp: 'Jaunas vietas', tail: 'Zini vietu, kuras nav? Pievieno to kartē:', days: (d) => `pēdējās ${d} dienās` },
      ru: { title: 'Новое на карте', added: 'новых мест добавлено', closed: 'закрытых мест убрано', fixed: 'мест исправлено', ratings: 'новых оценок', raters: 'человек оценили места', head: 'Что водители улучшили на карте MYKARR', newp: 'Новые места', tail: 'Знаешь место, которого нет? Добавь его на карту:', days: (d) => `за последние ${d} дней` },
      en: { title: 'New on the map', added: 'new places added', closed: 'closed places removed', fixed: 'places fixed', ratings: 'new ratings', raters: 'people rated places', head: 'What drivers improved on the MYKARR map', newp: 'New places', tail: 'Know a place that\u2019s missing? Add it on the map:', days: (d) => `in the last ${d} days` } },
  };
  const KINDS_L = {
    lv: { fuel: 'degvielas stacija', car_wash: 'mazgātava', ev_charger: 'uzlāde', car_repair: 'autoserviss', car_parts: 'rezerves daļas', tyres: 'riepu serviss' },
    ru: { fuel: 'заправка', car_wash: 'автомойка', ev_charger: 'зарядка', car_repair: 'автосервис', car_parts: 'запчасти', tyres: 'шиномонтаж' },
    en: { fuel: 'fuel station', car_wash: 'car wash', ev_charger: 'charger', car_repair: 'repair shop', car_parts: 'parts shop', tyres: 'tyre shop' },
  };
  const townOfPlace = (p) => { const parts = String((p && p.address) || '').split(',').map((x) => x.trim()).filter(Boolean); return parts.length > 1 ? parts[parts.length - 1] : null; };
  const placeName = (p, kind) => (p && (p.name || p.brand)) || KINDS_L[postLang][kind];
  const medianOf = (a) => { const v = [...a].sort((x, y) => x - y), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
  const GR_ORDER = ['95', '98', '100', 'diesel', 'diesel_plus', 'lpg'];
  const grLabel = (g) => ({ diesel: 'DD', diesel_plus: 'DD+', lpg: 'LPG' }[g] || g);
  const refLink = (page, code) => `mykarr.app/${page}?ref=${code}${todayIso().slice(5).replace('-', '')}`;
  async function goodPrices() {
    let p = []; try { p = await MK.rpc('latest_fuel_prices'); } catch (e) { p = []; }
    return p.filter((x) => !MK.isGuess(x) && x.source !== 'unconfirmed');
  }
  const gradeRow = (id, have, cur) => `<div class="chips" id="${id}" style="margin-bottom:10px">${GR_ORDER.filter((g) => have.includes(g)).map((g) => `<button data-g="${g}" class="${g === cur ? 'on' : ''}">${grLabel(g)}</button>`).join('')}</div>`;

  let townGrade = '95', townPick = null;
  // "1 stacija / 2 stacijas / 11 stacijas / 21 stacija", "1 заправка / 3 заправки / 5 заправок", "1 station / 2 stations"
  function stWord(n, l) {
    const d = n % 10, dd = n % 100;
    if (l === 'lv') return d === 1 && dd !== 11 ? 'stacija' : 'stacijas';
    if (l === 'ru') return d === 1 && dd !== 11 ? 'заправка' : d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? 'заправки' : 'заправок';
    return n === 1 ? 'station' : 'stations';
  }
  async function townsData(box, nm, setPic) {
    box.innerHTML = `<p class="muted" style="margin:0 0 12px;font-size:14px">Towns ranked by the typical (median) confirmed price of the fuel you pick. Towns with 2+ priced stations come first: one station is a shaky number. Town = last part of the station's address.</p><div id="ctBody"></div>`;
    const body = $('ctBody'); loading(body);
    const good = await goodPrices();
    const have = GR_ORDER.filter((g) => good.some((p) => p.grade === g));
    if (!have.length) { body.innerHTML = '<div class="none">No confirmed prices right now.</div>'; setPic(null); return; }
    if (!have.includes(townGrade)) townGrade = have[0];
    const towns = new Map();
    for (const p of good.filter((x) => x.grade === townGrade)) {
      const t = townOfPlace(nm.get('fuel', p.station_id)); if (!t) continue;
      if (!towns.has(t)) towns.set(t, []); towns.get(t).push(Number(p.price));
    }
    const list = [...towns.entries()].map(([name, v]) => ({ name, n: v.length, med: medianOf(v), min: Math.min(...v) }))
      .sort((a, b) => a.med - b.med || b.n - a.n);   // cheapest first (owner 2026-12-28: "2+ first" put a dearer town on top)
    body.innerHTML = gradeRow('ctGrade', have, townGrade) + `<div class="card"><table class="mini"><thead><tr><th>#</th><th>Town</th><th class="r">Typical</th><th class="r">Lowest</th><th class="r">Stations</th></tr></thead><tbody>
      ${list.slice(0, 15).map((t, i) => `<tr><td>${i + 1}</td><td>${esc(t.name)}</td><td class="r"><b>${eur(t.med, 'en')}</b></td><td class="r">${eur(t.min, 'en')}</td><td class="r">${t.n}${t.n < 2 ? ' <small class="muted">(1 only)</small>' : ''}</td></tr>`).join('')}</tbody></table></div>`;
    $('ctGrade').onclick = (e) => { const b = e.target.closest('button'); if (b) { townGrade = b.dataset.g; setPic(null); townsData(box, nm, setPic); } };
    const top = list.slice(0, 6);
    townPick = top.slice(0, 4).map((t, i) => 't' + i);
    // numbered 1, 2, 3 among the towns picked (not their place in the full list), with the right word for the count
    const rank = (i) => townPick.filter((k) => +k.slice(1) <= i).length || i + 1;
    const facts = () => top.map((t, i) => ({ k: 't' + i, num: eur(t.med, postLang) + ' €', label: `${rank(i)}. ${t.name} · ${t.n} ${stWord(t.n, postLang)}`,
      line: `${rank(i)}. ${t.name}: ${eur(t.med, postLang)} € (${t.n} ${stWord(t.n, postLang)})` }));
    setPic(factPicture(facts, townPick, {
      title: () => XT.towns[postLang].title + ': ' + PT[postLang].g[townGrade],
      sub: () => XT.towns[postLang].sub + ' · ' + todayText(),
      file: () => 'mykarr-towns-' + townGrade + '-' + todayIso(),
      caption: (fs) => `⛽ ${XT.towns[postLang].head} (${PT[postLang].g[townGrade]}, ${todayText()}):\n\n${fs.map((f) => f.line).join('\n')}\n\n${XT.towns[postLang].tail}\n${refLink('map', 'towns')}`,
    }));
  }

  let gapGrade = '95', gapTown = 'Rīga', gapPick = ['low', 'high', 'gap', 'tank'];
  async function gapData(box, nm, setPic) {
    box.innerHTML = `<p class="muted" style="margin:0 0 12px;font-size:14px">The cheapest and dearest confirmed price of one fuel in one town today, and what picking the right station saves. Towns need 3+ priced stations.</p><div id="gpBody"></div>`;
    const body = $('gpBody'); loading(body);
    const good = await goodPrices();
    const have = GR_ORDER.filter((g) => good.some((p) => p.grade === g));
    if (!have.length) { body.innerHTML = '<div class="none">No confirmed prices right now.</div>'; setPic(null); return; }
    if (!have.includes(gapGrade)) gapGrade = have[0];
    const byTown = new Map();
    for (const p of good.filter((x) => x.grade === gapGrade)) {
      const st = nm.get('fuel', p.station_id), t = townOfPlace(st); if (!t) continue;
      if (!byTown.has(t)) byTown.set(t, []); byTown.get(t).push({ price: Number(p.price), st, id: p.station_id });
    }
    const towns = [...byTown.entries()].filter(([, v]) => v.length >= 3).sort((a, b) => b[1].length - a[1].length);
    if (!towns.length) { body.innerHTML = gradeRow('gpGrade', have, gapGrade) + '<div class="none">No town has 3+ confirmed prices for this fuel yet.</div>'; setPic(null);
      $('gpGrade').onclick = (e) => { const b = e.target.closest('button'); if (b) { gapGrade = b.dataset.g; gapData(box, nm, setPic); } }; return; }
    if (!byTown.has(gapTown) || byTown.get(gapTown).length < 3) gapTown = towns[0][0];
    const rows = byTown.get(gapTown).sort((a, b) => a.price - b.price), lo = rows[0], hi = rows[rows.length - 1];
    const cents = Math.round((hi.price - lo.price) * 1000) / 10;
    body.innerHTML = gradeRow('gpGrade', have, gapGrade) + `<div class="row" style="margin-bottom:10px"><label>Town</label><select id="gpTown">${towns.map(([t, v]) => `<option ${t === gapTown ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
      <div class="card"><div class="tiles">${tile(eur(lo.price, 'en'), 'Cheapest', esc(nm.station(lo.id)))}${tile(eur(hi.price, 'en'), 'Dearest', esc(nm.station(hi.id)))}${tile(cents + ' c', 'Gap per litre')}${tile(rows.length, 'Stations with a price')}</div></div>`;
    $('gpGrade').onclick = (e) => { const b = e.target.closest('button'); if (b) { gapGrade = b.dataset.g; setPic(null); gapData(box, nm, setPic); } };
    $('gpTown').onchange = (e) => { gapTown = e.target.value; setPic(null); gapData(box, nm, setPic); };
    const nameOf = (r) => [r.st && (r.st.brand || r.st.name), r.st && (r.st.address || '').split(',')[0].trim()].filter(Boolean).join(', ');
    const facts = () => { const t = XT.gap[postLang], cc = String(cents).replace('.', postLang === 'en' ? '.' : ',');
      return [
        { k: 'low', num: eur(lo.price, postLang) + ' €', label: `${t.low} · ${nameOf(lo)}`, line: `🟢 ${cap1(t.low)}: ${eur(lo.price, postLang)} € (${nameOf(lo)})` },
        { k: 'high', num: eur(hi.price, postLang) + ' €', label: `${t.high} · ${nameOf(hi)}`, line: `🔴 ${cap1(t.high)}: ${eur(hi.price, postLang)} € (${nameOf(hi)})` },
        { k: 'gap', num: cc + ' c', label: t.gap, line: `💸 ${cap1(t.gap)}: ${cc} c` },
        { k: 'tank', num: ((hi.price - lo.price) * 50).toFixed(2).replace('.', postLang === 'en' ? '.' : ',') + ' €', label: t.tank, line: `⛽ ${cap1(t.tank)}: ${((hi.price - lo.price) * 50).toFixed(2).replace('.', postLang === 'en' ? '.' : ',')} €` },
        { k: 'st', num: String(rows.length), label: t.st, line: `📍 ${cap1(t.st)}: ${rows.length}` },
      ]; };
    setPic(factPicture(facts, gapPick, {
      title: () => XT.gap[postLang].title + ': ' + gapTown,
      sub: () => PT[postLang].g[gapGrade] + ' · ' + todayText(),
      file: () => 'mykarr-gap-' + gapGrade + '-' + todayIso(),
      caption: (fs) => `${XT.gap[postLang].head}: ${gapTown}, ${PT[postLang].g[gapGrade]} (${todayText()})\n\n${fs.map((f) => f.line).join('\n')}\n\n${XT.gap[postLang].tail}\n${refLink('map', 'gap')}`,
    }));
  }

  let ratedKind = 'all', ratedPick = null;
  async function ratedData(box, nm, setPic) {
    box.innerHTML = `<p class="muted" style="margin:0 0 12px;font-size:14px">Places with an average from 3+ ratings (fewer ratings show no average anywhere). Best first; ties go to the place with more ratings.</p><div id="rtBody"></div>`;
    const body = $('rtBody'); loading(body);
    let rows = []; try { rows = await MK.rpc('place_ratings_summary'); } catch (e) { failed(body, e); return; }
    const scored = rows.filter((r) => r.average != null && !(nm.get(r.place_kind, r.place_id) || {})._closed);
    const kinds = KINDS.filter((k) => scored.some((r) => r.place_kind === k));
    if (!scored.length) { body.innerHTML = '<div class="none">No place has 3+ ratings yet. Come back when more people rate.</div>'; setPic(null); return; }
    if (ratedKind !== 'all' && !kinds.includes(ratedKind)) ratedKind = 'all';
    const list = scored.filter((r) => ratedKind === 'all' || r.place_kind === ratedKind).sort((a, b) => b.average - a.average || b.ratings - a.ratings);
    body.innerHTML = `<div class="chips" id="rtKind" style="margin-bottom:10px"><button data-k="all" class="${ratedKind === 'all' ? 'on' : ''}">All · ${scored.length}</button>${kinds.map((k) => `<button data-k="${k}" class="${ratedKind === k ? 'on' : ''}">${KIND[k]} · ${scored.filter((r) => r.place_kind === k).length}</button>`).join('')}</div>
      <div class="card"><table class="mini"><thead><tr><th>Place</th><th>Kind</th><th class="r">★</th><th class="r">Ratings</th></tr></thead><tbody>${list.slice(0, 15).map((r) => `<tr><td>${esc(nm.place(r.place_kind, r.place_id))}</td><td>${KIND[r.place_kind]}</td><td class="r"><b>${r.average}</b></td><td class="r">${r.ratings}</td></tr>`).join('')}</tbody></table></div>`;
    $('rtKind').onclick = (e) => { const b = e.target.closest('button'); if (b) { ratedKind = b.dataset.k; setPic(null); ratedData(box, nm, setPic); } };
    const top = list.slice(0, 6);
    ratedPick = top.slice(0, 4).map((r, i) => 'r' + i);
    const facts = () => top.map((r, i) => { const p = nm.get(r.place_kind, r.place_id), town = townOfPlace(p), nmx = placeName(p, r.place_kind);
      const avg = String(r.average).replace('.', postLang === 'en' ? '.' : ',');
      return { k: 'r' + i, num: '★ ' + avg, label: `${nmx}${town ? ' · ' + town : ''} (${r.ratings})`, line: `${i + 1}. ${nmx}${town ? ', ' + town : ''}: ★ ${avg} (${r.ratings} ${XT.rated[postLang].n})` }; });
    setPic(factPicture(facts, ratedPick, {
      title: () => XT.rated[postLang].title,
      sub: () => (ratedKind === 'all' ? XT.rated[postLang].sub : cap1(KINDS_L[postLang][ratedKind])) + ' · ' + todayText(),
      file: () => 'mykarr-rated-' + ratedKind + '-' + todayIso(),
      caption: (fs) => `⭐ ${XT.rated[postLang].head}${ratedKind === 'all' ? '' : ' (' + KINDS_L[postLang][ratedKind] + ')'}:\n\n${fs.map((f) => f.line).join('\n')}\n\n${XT.rated[postLang].tail}\n${refLink('map', 'rated')}`,
    }));
  }

  let newsDays = 30, newsPick = ['added', 'fixed', 'ratings', 'raters'];
  async function newsData(box, nm, setPic) {
    box.innerHTML = `<p class="muted" style="margin:0 0 12px;font-size:14px">What people changed on the map: places added from suggestions you approved, closed ones removed, fixes, new ratings.</p>
      <div class="row" style="margin-bottom:12px"><div class="seg" id="nwDays">${[7, 30, 90].map((d) => `<button data-d="${d}" class="${d === newsDays ? 'on' : ''}">${d} days</button>`).join('')}</div></div><div id="nwBody"></div>`;
    $('nwDays').onclick = (e) => { const b = e.target.closest('button'); if (b) { newsDays = +b.dataset.d; setPic(null); newsData(box, nm, setPic); } };
    const body = $('nwBody'); loading(body);
    let n;
    try { n = await rpc('admin_map_news', { p_days: newsDays }); }
    catch (e) {
      if (String(e.message || e).includes('admin_map_news')) body.innerHTML = '<div class="none">Run <b>supabase/map_news.sql</b> in Supabase → SQL Editor first.</div>';
      else failed(body, e);
      return;
    }
    body.innerHTML = `<div class="card"><div class="tiles">${tile(n.added.length, 'Places added')}${tile(n.closed.length, 'Closed removed')}${tile(n.fixed, 'Places fixed')}${tile(n.ratings, 'New ratings', n.raters + ' people')}</div>
      ${n.added.length ? `<table class="mini" style="margin-top:12px"><tbody>${n.added.slice(0, 12).map((a) => `<tr><td>${KIND[a.kind]}</td><td>${esc(a.name || a.brand || '')}</td><td class="muted">${esc(a.address || '')}</td><td class="muted">${day(a.at)}</td></tr>`).join('')}</tbody></table>` : ''}</div>`;
    const facts = () => { const t = XT.news[postLang];
      return [
        { k: 'added', num: String(n.added.length), label: t.added, line: `🆕 ${cap1(t.added)}: ${n.added.length}` },
        { k: 'closed', num: String(n.closed.length), label: t.closed, line: `🚫 ${cap1(t.closed)}: ${n.closed.length}`, ok: n.closed.length > 0 },
        { k: 'fixed', num: String(n.fixed), label: t.fixed, line: `🛠 ${cap1(t.fixed)}: ${n.fixed}`, ok: n.fixed > 0 },
        { k: 'ratings', num: String(n.ratings), label: t.ratings, line: `⭐ ${cap1(t.ratings)}: ${n.ratings}` },
        { k: 'raters', num: String(n.raters), label: t.raters, line: `👥 ${cap1(t.raters)}: ${n.raters}` },
      ]; };
    setPic(factPicture(facts, newsPick, {
      title: () => XT.news[postLang].title,
      sub: () => cap1(XT.news[postLang].days(newsDays)),
      file: () => 'mykarr-news-' + newsDays + 'd-' + todayIso(),
      caption: (fs) => {
        const t = XT.news[postLang];
        const names = n.added.slice(0, 5).map((a) => `• ${a.name || a.brand || KINDS_L[postLang][a.kind]} (${KINDS_L[postLang][a.kind]}${a.address ? ', ' + a.address : ''})`);
        return `${t.head} ${t.days(newsDays)}:\n\n${fs.map((f) => f.line).join('\n')}${names.length ? `\n\n${t.newp}:\n${names.join('\n')}` : ''}\n\n${t.tail}\n${refLink('map', 'news')}`;
      },
    }));
  }

  // ---- 🚗 app numbers (admin_app_stats, same period and switch as the Car data tab)
  async function numbersData(box, nm, setPic) {
    box.innerHTML = `<p class="muted" style="margin:0 0 12px;font-size:14px">Everyone's garages added up, rounded down so they never overstate (38 412 → 38 000+). test@mykarr.com is always left out.</p>
      <div class="row" style="margin-bottom:12px"><div class="seg" id="pnDays">${[30, 90, 365, 0].map((d) => `<button data-d="${d}" class="${d === carDays ? 'on' : ''}">${d === 365 ? '1 year' : d === 0 ? 'All time' : d + ' days'}</button>`).join('')}</div>
      <label class="cd-sw"><input type="checkbox" id="pnMine" ${incMine ? 'checked' : ''}> Include my accounts</label></div><div id="pnBody"></div>`;
    const again = () => { setPic(null); loaded.delete('cardata'); numbersData(box, nm, setPic); };
    $('pnDays').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; carDays = +b.dataset.d; again(); };
    $('pnMine').onchange = (e) => { incMine = e.target.checked; try { localStorage.setItem('mk_include_mine', incMine ? '1' : '0'); } catch (x) {} again(); };
    const body = $('pnBody'); loading(body);
    let s;
    try { s = await rpc('admin_app_stats', { p_days: carDays, p_include_mine: incMine }); }
    catch (e) {
      if (String(e.message || e).includes('admin_app_stats')) body.innerHTML = '<div class="none">Run <b>supabase/app_stats.sql</b> in Supabase → SQL Editor first.</div>';
      else failed(body, e);
      return;
    }
    body.innerHTML = '';
    const data = { s, places: [...nm.all.values()].filter((p) => !p._closed).length };
    setPic({
      extra: `<label>Numbers (pick 2–4)</label><div class="chips" id="scNums">${Object.keys(SC).map((k) => { const t = scText(k, s, data.places, 'en'); return `<button data-k="${k}">${t.num} ${t.label}</button>`; }).join('')}</div>`,
      bind(redraw) {
        const sync = () => document.querySelectorAll('#scNums button').forEach((b) => b.classList.toggle('on', scPick.includes(b.dataset.k)));
        $('scNums').onclick = (e) => {
          const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k;
          if (scPick.includes(k)) { if (scPick.length > 2) scPick = scPick.filter((x) => x !== k); else toast('Keep at least 2'); }
          else if (scPick.length < 4) scPick.push(k); else toast('4 at most: untick one first');
          sync(); redraw();
        };
        sync();
      },
      draw: (cv) => drawCard(cv, data),
      file: () => 'mykarr-numbers-' + todayIso(),
      caption() {
        const l = postLang, link = 'mykarr.app/join?ref=nums' + todayIso().slice(5).replace('-', '');
        const lines = scPick.map((k) => { const t = scText(k, s, data.places, l); return `• ${t.num} ${t.label}`; });
        const head = { lv: `MYKARR skaitļos (${numSpan(data, 'lv')}):`, ru: `MYKARR в цифрах (${numSpan(data, 'ru')}):`, en: `MYKARR in numbers (${numSpan(data, 'en')}):` }[l];
        const tail = { lv: `Tavs auto, izdevumi, apkopes un degvielas cenas vienā lietotnē. Pievienojies:\n${link}`,
          ru: `Твой авто, расходы, обслуживание и цены на топливо в одном приложении. Присоединяйся:\n${link}`,
          en: `Your car, costs, services and fuel prices in one app. Join us:\n${link}` }[l];
        return head + '\n\n' + lines.join('\n') + '\n\n' + tail;
      },
    });
  }
  // ---- ⏰ best time to fill up (admin_best_fill_times in supabase/fill_times.sql)
  // dev = cents above (+) / below (−) the same station's average that week; weekdays from every confirmed day price,
  // time of day only from drivers' reports (chains publish one price a day). Few prices = rough.
  const SLOT_ORDER = ['night', 'morning', 'midday', 'afternoon', 'evening'];
  const SLOT_T = {
    lv: { night: 'naktī', morning: 'no rīta', midday: 'pusdienlaikā', afternoon: 'pēcpusdienā', evening: 'vakarā' },
    ru: { night: 'ночью', morning: 'утром', midday: 'днём', afternoon: 'после обеда', evening: 'вечером' },
    en: { night: 'at night', morning: 'in the morning', midday: 'around midday', afternoon: 'in the afternoon', evening: 'in the evening' } };
  const SLOT_H = { night: '0–6', morning: '6–10', midday: '10–14', afternoon: '14–18', evening: '18–24' };
  const LOC = (l) => ({ lv: 'lv-LV', ru: 'ru-RU' }[l] || 'en-GB');
  const dowName = (d, l) => { const n = new Date(2024, 0, d).toLocaleDateString(LOC(l), { weekday: 'long' }); return l === 'en' ? n : n.toLowerCase(); };   // 1 Jan 2024 = Monday
  const centT = (v, l) => { v = Math.round(v * 10) / 10; return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toLocaleString(LOC(l), { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' c'; };
  const timesOf = (g) => {
    if (!g) return null;
    const days = (g.weekdays || []).filter((d) => d.n >= 3).map((d) => ({ ...d, dev: +d.dev }));
    const slots = (g.slots || []).filter((x) => x.n >= 5).map((x) => ({ ...x, dev: +x.dev })).sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
    const byDev = [...days].sort((a, b) => a.dev - b.dev), bySlot = [...slots].sort((a, b) => a.dev - b.dev);
    return { g, days, slots, best: byDev[0], worst: byDev[byDev.length - 1], spread: byDev.length > 1 ? byDev[byDev.length - 1].dev - byDev[0].dev : 0,
      bestSlot: bySlot.length > 1 ? bySlot[0] : null, worstSlot: bySlot.length > 1 ? bySlot[bySlot.length - 1] : null, enough: days.length >= 5 };
  };
  function devBars(rows, nameFn) {   // diverging bars around 0: green = cheaper than the week's average, red = dearer
    const max = Math.max(0.5, ...rows.map((r) => Math.abs(r.dev)));
    return rows.map((r) => {
      const w = Math.abs(r.dev) / max * 50, neg = r.dev < 0;
      return `<div class="bt-row"><span>${esc(nameFn(r))}</span><div class="bt-bar"><i style="${neg ? 'right:50%' : 'left:50%'};width:${w}%;background:${neg ? 'var(--green)' : 'var(--red)'}"></i><b></b></div>
        <em>${centT(r.dev, 'en')}</em><small class="muted">${r.n}</small></div>`;
    }).join('');
  }
  let timesGrade = null;
  async function timesCard(el, days) {
    if (!el) return;
    loading(el);
    let res;
    try { res = await rpc('admin_best_fill_times', { p_days: days }); }
    catch (e) {
      if (String(e.message || e).includes('admin_best_fill_times')) el.innerHTML = '<div class="none">Run <b>supabase/fill_times.sql</b> in Supabase → SQL Editor first.</div>';
      else failed(el, e);
      return;
    }
    const grades = (res.grades || []).filter((g) => (g.weekdays || []).length);
    if (!grades.length) { el.innerHTML = '<div class="none" style="padding:14px">Not enough confirmed prices yet.</div>'; return; }
    if (!grades.some((g) => g.grade === timesGrade)) timesGrade = grades[0].grade;
    const draw = () => {
      const t = timesOf(grades.find((g) => g.grade === timesGrade));
      const verdict = !t.best ? 'Not enough prices for this grade yet.'
        : t.spread < 1 ? `The days are within ${centT(t.spread, 'en').replace('+', '')} of each other: when you fill up matters less than where.`
        : `Cheapest on ${dowName(t.best.dow, 'en')} (${centT(t.best.dev, 'en')}), dearest on ${dowName(t.worst.dow, 'en')} (${centT(t.worst.dev, 'en')}): ${centT(t.spread, 'en').replace('+', '')} a litre, about €${(t.spread / 2).toFixed(2)} on a 50 l tank.`;
      el.innerHTML = `<div class="chips" id="btGr" style="margin-bottom:10px">${grades.map((g) => `<button data-g="${g.grade}" class="${g.grade === timesGrade ? 'on' : ''}">${grLabel(g.grade)}</button>`).join('')}</div>
        <p style="margin:0 0 10px">${verdict}${t.enough ? '' : ' <span class="muted">(early numbers: only a few weeks of prices)</span>'}</p>
        <div class="site-grid"><div><h4 class="bt-h">By weekday</h4>${devBars(t.days, (r) => dowName(r.dow, 'en'))}</div>
        <div><h4 class="bt-h">By time of day</h4>${t.slots.length ? devBars(t.slots, (r) => cap1(SLOT_T.en[r.slot]) + ' ' + SLOT_H[r.slot]) : '<div class="none" style="padding:10px">Not enough driver reports with a time yet.</div>'}</div></div>
        <p class="muted" style="font-size:13px;margin:10px 0 0">${t.g.prices} confirmed day prices from ${t.g.stations} stations (drivers + the chains' own prices). Each price is compared with the same station's average that week, so cheap and dear stations and price rises over the month cancel out. Green = cheaper than that week's average, red = dearer; the small number is how many prices each line rests on. Time of day uses only drivers' reports. Make a post: 📸 Posts → ⏰ Best time to fill up.</p>`;
      $('btGr').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; timesGrade = b.dataset.g; draw(); };
    };
    draw();
  }

  const BT = {
    lv: { title: 'Kad tankot lētāk', cheap: 'lētākā diena', dear: 'dārgākā diena', vs: 'pret nedēļas vidējo', slot: 'lētākais laiks', tank: 'starpība 50 l tvertnei', prices: 'apstiprinātas cenas no', st: 'stacijām',
      days: (d) => d ? `pēdējās ${d} dienās` : 'visā laikā', head: (g) => `Kad tankot ${g} lētāk? Pēc MYKARR vadītāju apstiprinātajām cenām:`, small: 'Starpība starp dienām ir maza: svarīgāk ir, KUR tanko, nevis kad.', tail: 'Jo vairāk cenu ziņo vadītāji, jo precīzāk. Cenas kartē:' },
    ru: { title: 'Когда заправляться дешевле', cheap: 'самый дешёвый день', dear: 'самый дорогой день', vs: 'к средней за неделю', slot: 'лучшее время', tank: 'разница на 50 л', prices: 'подтверждённых цен с', st: 'заправок',
      days: (d) => d ? `за последние ${d} дней` : 'за всё время', head: (g) => `Когда дешевле заправлять ${g}? По ценам, подтверждённым водителями MYKARR:`, small: 'Разница между днями маленькая: важнее, ГДЕ заправляться, а не когда.', tail: 'Чем больше цен сообщают водители, тем точнее. Цены на карте:' },
    en: { title: 'When fuel is cheapest', cheap: 'cheapest day', dear: 'dearest day', vs: 'vs the week\u2019s average', slot: 'best time of day', tank: 'difference on a 50 l tank', prices: 'confirmed prices from', st: 'stations',
      days: (d) => d ? `last ${d} days` : 'all time', head: (g) => `When is ${g} cheapest? From prices confirmed by MYKARR drivers:`, small: 'The days are close: WHERE you fill up matters more than when.', tail: 'The more prices drivers share, the sharper this gets. Prices on the map:' },
  };
  let timesDays = 90, timesPick = null;
  async function timesData(box, nm, setPic) {
    box.innerHTML = `<p class="muted" style="margin:0 0 12px;font-size:14px">Which weekday and time of day a fuel grade is cheapest, from confirmed prices (drivers + the chains' own). Each price is compared with the same station's average that week. Few weeks of data = rough: say so in the post.</p>
      <div class="row" style="margin-bottom:12px"><div class="seg" id="btDays">${[30, 90, 365, 0].map((d) => `<button data-d="${d}" class="${d === timesDays ? 'on' : ''}">${d === 365 ? '1 year' : d === 0 ? 'All time' : d + ' days'}</button>`).join('')}</div></div><div id="btBody"></div>`;
    $('btDays').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; timesDays = +b.dataset.d; setPic(null); timesData(box, nm, setPic); };
    const body = $('btBody'); loading(body);
    let res;
    try { res = await rpc('admin_best_fill_times', { p_days: timesDays }); }
    catch (e) {
      if (String(e.message || e).includes('admin_best_fill_times')) body.innerHTML = '<div class="none">Run <b>supabase/fill_times.sql</b> in Supabase → SQL Editor first.</div>';
      else failed(body, e);
      return;
    }
    const grades = (res.grades || []).filter((g) => (g.weekdays || []).filter((d) => d.n >= 3).length >= 2);
    if (!grades.length) { body.innerHTML = '<div class="none">Not enough confirmed prices yet.</div>'; return; }
    if (!grades.some((g) => g.grade === timesGrade)) timesGrade = grades[0].grade;
    body.innerHTML = gradeRow('btGrade', grades.map((g) => g.grade), timesGrade) + '<div id="btPrev"></div>';
    const cur = () => timesOf(grades.find((g) => g.grade === timesGrade));
    const prev = () => { const t = cur(); $('btPrev').innerHTML = `<div class="card"><div class="site-grid"><div>${devBars(t.days, (r) => dowName(r.dow, 'en'))}</div><div>${t.slots.length ? devBars(t.slots, (r) => cap1(SLOT_T.en[r.slot]) + ' ' + SLOT_H[r.slot]) : '<div class="none" style="padding:10px">No time-of-day numbers yet.</div>'}</div></div></div>`; };
    const facts = () => {
      const t = cur(), L = BT[postLang], l = postLang, out = [];
      if (t.best) out.push({ k: 'best', num: cap1(dowName(t.best.dow, l)), label: `${L.cheap} · ${centT(t.best.dev, l)} ${L.vs}`, line: `✅ ${cap1(L.cheap)}: ${dowName(t.best.dow, l)} (${centT(t.best.dev, l)} ${L.vs})` });
      if (t.worst && t.worst !== t.best) out.push({ k: 'worst', num: cap1(dowName(t.worst.dow, l)), label: `${L.dear} · ${centT(t.worst.dev, l)} ${L.vs}`, line: `❌ ${cap1(L.dear)}: ${dowName(t.worst.dow, l)} (${centT(t.worst.dev, l)})` });
      if (t.bestSlot) out.push({ k: 'slot', num: cap1(SLOT_T[l][t.bestSlot.slot]), label: `${L.slot} · ${SLOT_H[t.bestSlot.slot]} · ${centT(t.bestSlot.dev, l)}`, line: `🕒 ${cap1(L.slot)}: ${SLOT_T[l][t.bestSlot.slot]} (${SLOT_H[t.bestSlot.slot]})` });
      if (t.spread > 0) out.push({ k: 'tank', num: eur(t.spread / 2, l).replace(/0$/, '') + ' €', label: L.tank, line: `💶 ${cap1(L.tank)}: ~${eur(t.spread / 2, l).replace(/0$/, '')} €` });
      out.push({ k: 'count', num: nfl(t.g.prices), label: `${L.prices} ${nfl(t.g.stations)} ${L.st}`, line: `📊 ${nfl(t.g.prices)} ${L.prices} ${nfl(t.g.stations)} ${L.st}` });
      return out;
    };
    timesPick = ['best', 'worst', 'slot', 'tank'];
    const mk = () => factPicture(facts, timesPick, {
      title: () => BT[postLang].title,
      sub: () => grLabel(timesGrade) + ' · ' + BT[postLang].days(timesDays),
      file: () => 'mykarr-best-time-' + timesGrade + '-' + todayIso(),
      caption: (fs) => {
        const L = BT[postLang], t = cur(), link = 'mykarr.app/map?ref=time' + todayIso().slice(5).replace('-', '');
        return `${L.head(grLabel(timesGrade))}\n\n${fs.map((f) => f.line).join('\n')}${t.spread < 1 ? '\n\n' + L.small : ''}\n\n${L.tail}\n${link}`;
      },
    });
    $('btGrade').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return; timesGrade = b.dataset.g;
      $('btGrade').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      timesPick.splice(0, timesPick.length, ...['best', 'worst', 'slot', 'tank'].filter((k) => facts().some((f) => f.k === k)));
      prev(); setPic(mk());
    };
    timesPick.splice(0, timesPick.length, ...timesPick.filter((k) => facts().some((f) => f.k === k)));
    prev(); setPic(mk());
  }

  // ---- ⛽ fuel & car facts (admin_app_stats, same numbers as the Car data tab)
  const FT = {
    lv: { title: 'Kā tanko vadītāji', avg: 'vidējā uzpilde', cost: 'vidēji maksā viena uzpilde', full: 'uzpilžu ir pilna bāka', under: (g) => `lētāk par vidējo cenu kartē (${g})`, chain: 'populārākā ķēde', day: 'populārākā tankošanas diena', hour: 'populārākā stunda',
      year: 'vidējais auto izlaiduma gads', odo: 'vidējais odometrs', make: 'populārākā marka', cons: (f) => `vidējais patēriņš uz 100 km (${f})`, fuels: { petrol: 'benzīns', diesel: 'dīzelis', lpg: 'gāze', electric: 'elektro', hybrid: 'hibrīds' },
      head: 'MYKARR vadītāji skaitļos:', tail: 'Savas uzpildes, izdevumi un degvielas cenas vienā lietotnē. Pievienojies:' },
    ru: { title: 'Как заправляются', avg: 'средняя заправка', cost: 'в среднем стоит одна заправка', full: 'заправок до полного бака', under: (g) => `дешевле средней цены на карте (${g})`, chain: 'самая популярная сеть', day: 'самый популярный день заправки', hour: 'самый популярный час',
      year: 'средний год выпуска авто', odo: 'средний пробег', make: 'самая популярная марка', cons: (f) => `средний расход на 100 км (${f})`, fuels: { petrol: 'бензин', diesel: 'дизель', lpg: 'газ', electric: 'электро', hybrid: 'гибрид' },
      head: 'Водители MYKARR в цифрах:', tail: 'Заправки, расходы и цены на топливо в одном приложении. Присоединяйся:' },
    en: { title: 'How drivers fill up', avg: 'average fill-up', cost: 'an average fill-up costs', full: 'of fill-ups are a full tank', under: (g) => `under the map's average price (${g})`, chain: 'most used chain', day: 'busiest fill-up day', hour: 'busiest hour',
      year: 'average car model year', odo: 'average odometer', make: 'most popular make', cons: (f) => `average use per 100 km (${f})`, fuels: { petrol: 'petrol', diesel: 'diesel', lpg: 'LPG', electric: 'electric', hybrid: 'hybrid' },
      head: 'MYKARR drivers in numbers:', tail: 'Your fill-ups, costs and fuel prices in one app. Join us:' },
  };
  let fuelPick = ['avg', 'full', 'chain', 'day'];
  async function fuelData(box, nm, setPic) {
    box.innerHTML = `<p class="muted" style="margin:0 0 12px;font-size:14px">The fuel and car numbers from 🚗 Car data, as a post. Every number follows the day buttons. Small numbers (a few dozen fill-ups) are honest but thin: All time usually reads best.</p>
      <div class="row" style="margin-bottom:12px"><div class="seg" id="pfDays">${[30, 90, 365, 0].map((d) => `<button data-d="${d}" class="${d === carDays ? 'on' : ''}">${d === 365 ? '1 year' : d === 0 ? 'All time' : d + ' days'}</button>`).join('')}</div>
      <label class="cd-sw"><input type="checkbox" id="pfMine" ${incMine ? 'checked' : ''}> Include my accounts</label></div><div id="pfBody"></div>`;
    const again = () => { setPic(null); loaded.delete('cardata'); fuelData(box, nm, setPic); };
    $('pfDays').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; carDays = +b.dataset.d; again(); };
    $('pfMine').onchange = (e) => { incMine = e.target.checked; try { localStorage.setItem('mk_include_mine', incMine ? '1' : '0'); } catch (x) {} again(); };
    const body = $('pfBody'); loading(body);
    let s;
    try { s = await rpc('admin_app_stats', { p_days: carDays, p_include_mine: incMine }); }
    catch (e) { failed(body, e); return; }
    body.innerHTML = '';
    const F = s.fuel || {}, C = s.cars || {};
    const dec = (v, d, l) => Number(v).toLocaleString(LOC(l), { minimumFractionDigits: d, maximumFractionDigits: d });
    const stRows = (F.stations || []).map((x) => { const p = nm.get('fuel', x.id); return { brand: (p && p.brand) || brandOf(p && p.name), n: x.n }; })
      .concat((F.station_names || []).map((x) => ({ brand: brandOf(x.name), n: x.n }))).filter((r) => r.brand);
    const chains = merge(stRows, (r) => r.brand, (r) => r.brand), chainsN = chains.reduce((a, c) => a + c.n, 0);
    const byDay = Array(8).fill(0), byHour = Array(24).fill(0);
    for (const [d, h, n] of F.heat || []) { byDay[d] += n; if (h != null) byHour[h] += n; }
    const topDay = byDay.indexOf(Math.max(...byDay.slice(1))), topHour = byHour.indexOf(Math.max(...byHour));
    const under = (F.grades || []).filter((g) => g.paid != null && g.map != null && g.n >= 3).map((g) => ({ g: g.grade, c: Math.round((g.paid - g.map) * 100) })).filter((x) => x.c < 0).sort((a, b) => a.c - b.c)[0];
    const makes = merge(C.makes || [], (r) => makeName(r.make).toLowerCase(), (r) => makeName(r.make));
    const cons = (F.consumption || []).filter((c) => c.cars > 0 && c.fuel !== 'electric').sort((a, b) => b.cars - a.cars)[0];
    const facts = () => {
      const L = FT[postLang], l = postLang, out = [];
      const add = (k, num, label) => out.push({ k, num, label, line: `• ${num} ${label}` });
      if (F.avg_litres != null) add('avg', dec(F.avg_litres, 1, l) + ' l', L.avg);
      if (F.avg_cost != null) add('cost', dec(F.avg_cost, 2, l) + ' €', L.cost);
      if (F.fill_ups) add('full', Math.round(F.full_tank / F.fill_ups * 100) + '%', L.full);
      if (under) add('under', centT(under.c, l).replace(',0', '').replace('.0', ''), L.under(grLabel(under.g)));
      if (chains.length && chainsN) add('chain', chains[0].name, `${L.chain} · ${Math.round(chains[0].n / chainsN * 100)}%`);
      if (byDay[topDay]) add('day', cap1(dowName(topDay, l)), L.day);
      if (byHour[topHour]) add('hour', `${topHour}:00–${topHour + 1}:00`, L.hour);
      if (C.avg_year) add('year', String(C.avg_year), L.year);
      if (C.avg_odometer) add('odo', nfl(Math.floor(C.avg_odometer / 1000) * 1000) + ' km', L.odo);
      if (makes.length) add('make', makes[0].name, L.make);
      if (cons) add('cons', dec(cons.per100, 1, l) + ' l', L.cons(L.fuels[cons.fuel] || cons.fuel));
      return out;
    };
    const have = facts().map((f) => f.k);
    fuelPick.splice(0, fuelPick.length, ...fuelPick.filter((k) => have.includes(k)));
    for (const k of have) if (fuelPick.length < 3 && !fuelPick.includes(k)) fuelPick.push(k);
    if (have.length < 2) { body.innerHTML = '<div class="none">Not enough fill-ups in this period yet.</div>'; return; }
    setPic(factPicture(facts, fuelPick, {
      url: 'mykarr.app',
      title: () => FT[postLang].title,
      sub: () => BT[postLang].days(carDays) + ' · ' + todayText(),
      file: () => 'mykarr-fuel-facts-' + todayIso(),
      caption: (fs) => {
        const L = FT[postLang], link = 'mykarr.app/join?ref=fuel' + todayIso().slice(5).replace('-', '');
        return `${L.head}\n\n${fs.map((f) => f.line).join('\n')}\n\n${L.tail}\n${link}`;
      },
    }));
  }

  // ---- 🎁 Year recap: a carousel of slides like the "Wrapped" posts (Threads takes up to 10 pictures).
  // Numbers: admin_app_stats(0 = all time) + admin_site_stats(365, optional) + places on the map; milestones from story.html.
  const RECAP_START = '2026-10-27';   // first written-down day of the project (same as story.html START)
  const RC = {
    lv: { cover: 'Gads atpakaļskatā', coverSub: '{d} dienas no idejas līdz Google Play', made: 'Veidots Mārupē, Latvijā',
      journey: 'Ceļš', people: 'Kopiena', road: 'Uz ceļa', map: 'Karte', growth: 'Izaugsme', next: 'Kas tālāk',
      accounts: 'MYKARR konti', cars: 'auto garāžās', topMake: 'populārākā marka', visitors: 'mājaslapas apmeklētāji',
      km: 'nobraukti km', fills: 'uzpildes', litres: 'litri degvielas', eur: 'auto izdevumi uzskaitē', services: 'apkopes',
      reminders: 'atgādinājumi', places: 'vietas kartē', prices: 'kopīgotas cenas', ratings: 'novērtētas vietas', avgPrice: 'vidēji maksāts par litru',
      growthSub: 'Auto MYKARR garāžās pa nedēļām', thanks: 'Paldies, ka brauci kopā ar mums!', join: 'Pievienojies',
      nexts: [['📲', 'Android visiem', 'Google Play janvārī'], ['🍎', 'iPhone', 'App Store, kad būs gatavs'], ['🤝', 'Kopiena', 'auto saieti, jautājumi, sludinājumi']],
      ms: [['10-27', '💡', 'Ideja'], ['11-29', '👥', 'Auto kopīgošana'], ['12-06', '⛽', 'Degvielas cenu karte'], ['12-20', '✅', 'Google Play tests'],
        ['12-26', '📲', 'Ceļi un paziņojumi'], ['12-27', '🎮', 'Skauta punkti'], ['12-30', '🌐', 'mykarr.app']],
      months: ['janv.', 'febr.', 'marts', 'apr.', 'maijs', 'jūn.', 'jūl.', 'aug.', 'sept.', 'okt.', 'nov.', 'dec.'] },
    en: { cover: 'Year in review', coverSub: '{d} days from an idea to Google Play', made: 'Made in Mārupe, Latvia',
      journey: 'The journey', people: 'Community', road: 'On the road', map: 'The map', growth: 'Growth', next: "What's next",
      accounts: 'MYKARR accounts', cars: 'cars in garages', topMake: 'most popular make', visitors: 'website visitors',
      km: 'km driven', fills: 'fill-ups', litres: 'litres of fuel', eur: 'car costs logged', services: 'services',
      reminders: 'reminders', places: 'places on the map', prices: 'fuel prices shared', ratings: 'places rated', avgPrice: 'paid per litre on average',
      growthSub: 'Cars in MYKARR garages, week by week', thanks: 'Thanks for driving with us!', join: 'Join',
      nexts: [['📲', 'Android for everyone', 'Google Play in January'], ['🍎', 'iPhone', 'App Store when it is ready'], ['🤝', 'Community', 'car meets, Q&A, listings']],
      ms: [['10-27', '💡', 'The idea'], ['11-29', '👥', 'Car sharing'], ['12-06', '⛽', 'Fuel price map'], ['12-20', '✅', 'Google Play test'],
        ['12-26', '📲', 'Roads and notifications'], ['12-27', '🎮', 'Scout points'], ['12-30', '🌐', 'mykarr.app']],
      months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] },
    ru: { cover: 'Итоги года', coverSub: '{d} дней от идеи до Google Play', made: 'Сделано в Марупе, Латвия',
      journey: 'Путь', people: 'Сообщество', road: 'В дороге', map: 'Карта', growth: 'Рост', next: 'Что дальше',
      accounts: 'аккаунтов MYKARR', cars: 'авто в гаражах', topMake: 'самая популярная марка', visitors: 'посетителей сайта',
      km: 'км проехано', fills: 'заправок', litres: 'литров топлива', eur: 'расходов на авто учтено', services: 'обслуживаний',
      reminders: 'напоминаний', places: 'мест на карте', prices: 'цен на топливо отправлено', ratings: 'мест оценено', avgPrice: 'в среднем за литр',
      growthSub: 'Авто в гаражах MYKARR по неделям', thanks: 'Спасибо, что едете с нами!', join: 'Присоединяйся',
      nexts: [['📲', 'Android для всех', 'Google Play в январе'], ['🍎', 'iPhone', 'App Store, когда будет готов'], ['🤝', 'Сообщество', 'встречи, вопросы, объявления']],
      ms: [['10-27', '💡', 'Идея'], ['11-29', '👥', 'Общие машины'], ['12-06', '⛽', 'Карта цен'], ['12-20', '✅', 'Тест Google Play'],
        ['12-26', '📲', 'Дороги и уведомления'], ['12-27', '🎮', 'Очки скаута'], ['12-30', '🌐', 'mykarr.app']],
      months: ['янв.', 'февр.', 'марта', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'] },
  };
  const RECAP_SLIDES = ['cover', 'journey', 'people', 'road', 'map', 'growth', 'next'];
  let recapSlide = 0, recapOff = [];
  async function recapData(box, nm, setPic) {
    box.innerHTML = `<p class="muted" style="margin:0 0 12px;font-size:14px">A carousel for Threads / Instagram: one picture per slide, all time, numbers rounded down (38 412 → 38 000+). Feed 1080 × 1350 looks best. Untick slides you don't want (e.g. while a number is still small).</p>
      <div class="row" style="margin-bottom:12px"><label class="cd-sw"><input type="checkbox" id="rcMine" ${incMine ? 'checked' : ''}> Include my accounts</label></div><div id="rcBody"></div>`;
    $('rcMine').onchange = (e) => { incMine = e.target.checked; try { localStorage.setItem('mk_include_mine', incMine ? '1' : '0'); } catch (x) {} setPic(null); recapData(box, nm, setPic); };
    const body = $('rcBody'); loading(body);
    let s, site = null;
    try { s = await rpc('admin_app_stats', { p_days: 0, p_include_mine: incMine }); }
    catch (e) {
      if (String(e.message || e).includes('admin_app_stats')) body.innerHTML = '<div class="none">Run <b>supabase/app_stats.sql</b> in Supabase → SQL Editor first.</div>';
      else failed(body, e);
      return;
    }
    try { site = await rpc('admin_site_stats', { p_days: 365 }); } catch (e) { /* optional */ }
    body.innerHTML = '';
    const makes = merge((s.cars && s.cars.makes) || [], (r) => makeName(r.make).toLowerCase(), (r) => makeName(r.make));
    const D = { s, T: s.totals, places: [...nm.all.values()].filter((p) => !p._closed).length, top: makes[0] || null,
      visitors: site && site.visitors != null ? site.visitors : null, series: s.series || [] };
    const shown = () => RECAP_SLIDES.filter((k) => !recapOff.includes(k));
    if (!shown().includes(RECAP_SLIDES[recapSlide])) recapSlide = RECAP_SLIDES.indexOf(shown()[0]);
    setPic({
      extra: `<label>Slide</label><div class="chips" id="rcSlides">${RECAP_SLIDES.map((k, i) => `<button data-i="${i}">${i + 1} · ${RC.en[k === 'cover' ? 'cover' : k] || k}</button>`).join('')}</div>
        <label style="margin-top:10px">In the carousel</label><div class="chips" id="rcOn">${RECAP_SLIDES.map((k) => `<button data-k="${k}">${k === 'cover' ? '🎁' : '✓'} ${RC.en[k === 'cover' ? 'cover' : k] || k}</button>`).join('')}</div>
        <div class="row" style="margin-top:12px"><button class="btn2 btnsm" id="rcAll">⬇ Download all slides</button></div>`,
      bind(redraw) {
        const sync = () => {
          document.querySelectorAll('#rcSlides button').forEach((b) => { const k = RECAP_SLIDES[+b.dataset.i]; b.classList.toggle('on', +b.dataset.i === recapSlide); b.style.opacity = recapOff.includes(k) ? '.4' : ''; });
          document.querySelectorAll('#rcOn button').forEach((b) => b.classList.toggle('on', !recapOff.includes(b.dataset.k)));
        };
        $('rcSlides').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; recapSlide = +b.dataset.i; sync(); redraw(); };
        $('rcOn').onclick = (e) => {
          const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k;
          if (k === 'cover') { toast('The cover is always first'); return; }
          recapOff = recapOff.includes(k) ? recapOff.filter((x) => x !== k) : [...recapOff, k];
          sync(); redraw();
        };
        $('rcAll').onclick = async () => {
          const cv = document.createElement('canvas'), list = shown();
          for (let i = 0; i < list.length; i++) {
            drawRecap(cv, D, list[i], i, list.length); paintGreet(cv.getContext('2d'));
            const a = document.createElement('a'); a.download = `mykarr-recap-${i + 1}-${list[i]}-${postLang}-${postSize}.png`; a.href = cv.toDataURL('image/png'); a.click();
            await new Promise((r) => setTimeout(r, 350));
          }
          toast(`${list.length} pictures downloaded`);
        };
        sync();
      },
      draw: (cv) => { const list = shown(), k = RECAP_SLIDES[recapSlide]; drawRecap(cv, D, k, Math.max(0, list.indexOf(k)), list.length); },
      file: () => `mykarr-recap-${recapSlide + 1}-${RECAP_SLIDES[recapSlide]}`,
      caption() {
        const l = postLang, t = RC[l], link = 'mykarr.app/join?ref=recap' + todayIso().slice(0, 4);
        const n = (v) => recapNum(v, l);
        const year = todayIso().slice(0, 4);
        const head = { lv: `MYKARR ${year} 🎁 ${t.cover.toLowerCase()}`, ru: `MYKARR ${year} 🎁 ${t.cover.toLowerCase()}`, en: `MYKARR ${year} 🎁 ${t.cover.toLowerCase()}` }[l];
        const lines = [`🚗 ${n(D.T.cars_now)} ${t.cars}`, `👤 ${n(D.T.accounts_now)} ${t.accounts}`, `🛣 ${n(D.T.km)} ${t.km}`,
          `⛽ ${n(D.T.fill_ups)} ${t.fills}`, `📍 ${n(D.places)} ${t.places}`, `💶 ${n((D.T.price_reports || 0) + (D.T.confirmations || 0))} ${t.prices}`];
        const intro = { lv: `${recapDays()} dienas no idejas līdz Google Play. Lūk, ko mēs kopā paveicām:`,
          ru: `${recapDays()} дней от идеи до Google Play. Вот что мы сделали вместе:`,
          en: `${recapDays()} days from an idea to Google Play. Here's what we did together:` }[l];
        const tail = { lv: `Nākamais: Android visiem janvārī, pēc tam iPhone.\n${t.thanks}\n\n${t.join}: ${link}`,
          ru: `Дальше: Android для всех в январе, потом iPhone.\n${t.thanks}\n\n${t.join}: ${link}`,
          en: `Next: Android for everyone in January, then iPhone.\n${t.thanks}\n\n${t.join}: ${link}` }[l];
        return head + '\n\n' + intro + '\n\n' + lines.join('\n') + '\n\n' + tail;
      },
    });
  }
  const recapDays = () => Math.round((new Date(todayIso() + 'T12:00:00') - new Date(RECAP_START + 'T12:00:00')) / 864e5) + 1;
  const recapNum = (v, l) => { const { r, plus } = roundDown(v || 0); return new Intl.NumberFormat({ lv: 'lv-LV', ru: 'ru-RU' }[l] || 'en-GB').format(r) + (plus ? '+' : ''); };
  function drawRecap(cv, D, kind, idx, total) {
    const W = 1080, H = { square: 1080, portrait: 1350, story: 1920 }[postSize];
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), F = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', ACC = TH().acc, HOT = '#ff5722';
    const l = postLang, t = RC[l], pad = 90, year = todayIso().slice(0, 4), story = postSize === 'story';
    paintBg(g, W, H);
    g.textBaseline = 'alphabetic';
    const dots = () => {   // slide dots at the bottom
      const r = 7, gap = 26, w0 = (total - 1) * gap; let x = W / 2 - w0 / 2;
      for (let i = 0; i < total; i++) { g.fillStyle = i === idx ? ACC : 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(x, H - 60, i === idx ? r + 2 : r, 0, Math.PI * 2); g.fill(); x += gap; }
    };
    const header = (title) => {
      drawWordmark(g, W, 130, 42, ACC);
      g.textAlign = 'left'; g.fillStyle = 'rgba(255,255,255,.55)'; g.font = `700 30px ${F}`; g.letterSpacing = '4px';
      g.fillText(`${year} · ${idx + 1}/${total}`, pad, story ? 270 : 230); g.letterSpacing = '0px';
      g.fillStyle = '#fff'; g.font = `800 ${story ? 96 : 84}px ${F}`; g.fillText(title, pad, story ? 370 : 320);
      g.fillStyle = ACC; g.beginPath(); g.roundRect(pad, story ? 400 : 345, 120, 10, 5); g.fill();
      return story ? 480 : 410;
    };
    const big = (items, top) => {   // [{ num, label, emoji }] stacked
      const bottom = H - 140, n = items.length, gap = 24;
      const ch = Math.min(260, (bottom - top - gap * (n - 1)) / n);
      let y = top + (bottom - top - (ch * n + gap * (n - 1))) / 2;
      for (const it of items) {
        g.fillStyle = 'rgba(255,255,255,.06)'; g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = 2;
        g.beginPath(); g.roundRect(pad, y, W - pad * 2, ch, 30); g.fill(); g.stroke();
        g.fillStyle = '#fff'; g.font = `${Math.round(ch * 0.36)}px ${F}`; g.textAlign = 'center'; g.fillText(it.emoji, pad + 80, y + ch / 2 + ch * 0.13);
        g.textAlign = 'left';
        let size = Math.round(ch * 0.42); g.font = `800 ${size}px ${F}`;
        while (g.measureText(it.num).width > W - pad * 2 - 200 && size > 40) { size -= 4; g.font = `800 ${size}px ${F}`; }
        g.fillStyle = '#fff'; g.fillText(it.num, pad + 160, y + ch * 0.55);
        let ls = Math.round(Math.min(36, ch * 0.17)); g.font = `600 ${ls}px ${F}`;
        while (g.measureText(it.label).width > W - pad * 2 - 200 && ls > 18) { ls -= 1; g.font = `600 ${ls}px ${F}`; }
        g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText(it.label, pad + 160, y + ch * 0.55 + ls + 18);
        y += ch + gap;
      }
    };
    const n = (v) => recapNum(v, l);
    if (kind === 'cover') {
      const cy = H * 0.42;
      // a big gauge with the needle in the red: a year flat out
      const R = story ? 330 : 300, gx = W / 2, gy = cy + 40;
      g.lineCap = 'round'; g.lineWidth = 26; g.strokeStyle = 'rgba(255,255,255,.10)';
      g.beginPath(); g.arc(gx, gy, R, Math.PI * 0.8, Math.PI * 2.2); g.stroke();
      const grad = g.createLinearGradient(gx - R, 0, gx + R, 0); grad.addColorStop(0, ACC); grad.addColorStop(1, HOT);
      g.strokeStyle = grad; g.beginPath(); g.arc(gx, gy, R, Math.PI * 0.8, Math.PI * 2.05); g.stroke();
      for (let i = 0; i <= 10; i++) { const a = Math.PI * (0.8 + 1.4 * i / 10); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 5;
        g.beginPath(); g.moveTo(gx + Math.cos(a) * (R - 50), gy + Math.sin(a) * (R - 50)); g.lineTo(gx + Math.cos(a) * (R - 72), gy + Math.sin(a) * (R - 72)); g.stroke(); }
      drawWordmark(g, W, gy - 40, 86, ACC);
      g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `800 ${story ? 230 : 210}px ${F}`; g.fillText(year, W / 2, gy + 150);
      g.fillStyle = ACC; g.font = `800 64px ${F}`; g.fillText(t.cover, W / 2, gy + R + 90);
      g.fillStyle = 'rgba(255,255,255,.75)'; g.font = `600 38px ${F}`; g.fillText(t.coverSub.replace('{d}', recapDays()), W / 2, gy + R + 160);
      g.fillStyle = 'rgba(255,255,255,.5)'; g.font = `500 30px ${F}`; g.fillText(t.made, W / 2, H - 110);
    } else if (kind === 'journey') {
      const top = header(t.journey), ms = t.ms, bottom = H - 150;
      const step = (bottom - top) / ms.length, x = pad + 40;
      g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 6; g.beginPath(); g.moveTo(x, top + step / 2); g.lineTo(x, top + step * (ms.length - 0.5)); g.stroke();
      ms.forEach(([d, emo, txt], i) => {
        const y = top + step * (i + 0.5), last = i === ms.length - 1;
        g.fillStyle = last ? ACC : '#1b2230'; g.strokeStyle = ACC; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 30, 0, Math.PI * 2); g.fill(); g.stroke();
        g.textAlign = 'center'; g.font = `30px ${F}`; g.fillStyle = '#fff'; g.fillText(emo, x, y + 11);
        const [mo, da] = d.split('-').map(Number), when = l === 'en' ? `${da} ${t.months[mo - 1]}` : `${da}. ${t.months[mo - 1]}`;
        g.textAlign = 'left'; g.fillStyle = ACC; g.font = `700 30px ${F}`; g.fillText(when, x + 64, y - 8);
        g.fillStyle = '#fff'; g.font = `700 ${story ? 46 : 42}px ${F}`; g.fillText(txt, x + 64, y + 38);
      });
    } else if (kind === 'people') {
      const top = header(t.people), items = [{ emoji: '👤', num: n(D.T.accounts_now), label: t.accounts }, { emoji: '🚗', num: n(D.T.cars_now), label: t.cars }];
      if (D.top) items.push({ emoji: '🏆', num: D.top.name, label: t.topMake });
      if (D.visitors) items.push({ emoji: '🌐', num: n(D.visitors), label: t.visitors });
      big(items, top);
    } else if (kind === 'road') {
      const top = header(t.road);
      big([{ emoji: '🛣', num: n(D.T.km), label: t.km }, { emoji: '⛽', num: n(D.T.fill_ups), label: t.fills },
        { emoji: '🛢', num: n(D.T.litres), label: t.litres }, { emoji: '💶', num: '€' + n(D.T.eur), label: t.eur }], top);
    } else if (kind === 'map') {
      const top = header(t.map), items = [{ emoji: '📍', num: n(D.places), label: t.places },
        { emoji: '💶', num: n((D.T.price_reports || 0) + (D.T.confirmations || 0)), label: t.prices }, { emoji: '⭐', num: n(D.T.ratings), label: t.ratings }];
      const ap = D.s.fuel && D.s.fuel.avg_price;
      if (ap) items.push({ emoji: '🧾', num: '€' + Number(ap).toFixed(3).replace('.', l === 'en' ? '.' : ','), label: t.avgPrice });
      big(items, top);
    } else if (kind === 'growth') {
      const top = header(t.growth);
      g.fillStyle = 'rgba(255,255,255,.65)'; g.font = `600 34px ${F}`; g.textAlign = 'left'; g.fillText(t.growthSub, pad, top + 10);
      const pts = D.series.map((r) => r.cars_total || 0), x0 = pad, x1 = W - pad, y0 = top + 120, y1 = H - 260;
      const max = Math.max(1, ...pts);
      if (pts.length > 1) {
        const X = (i) => x0 + (x1 - x0) * i / (pts.length - 1), Y = (v) => y1 - (y1 - y0) * v / max;
        g.beginPath(); g.moveTo(X(0), y1); pts.forEach((v, i) => g.lineTo(X(i), Y(v))); g.lineTo(X(pts.length - 1), y1); g.closePath();
        const fill = g.createLinearGradient(0, y0, 0, y1); fill.addColorStop(0, rgba(TH().g1, 0.45)); fill.addColorStop(1, rgba(TH().g1, 0));
        g.fillStyle = fill; g.fill();
        g.strokeStyle = ACC; g.lineWidth = 8; g.lineJoin = 'round'; g.beginPath(); pts.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)))); g.stroke();
        const lx = X(pts.length - 1), ly = Y(pts[pts.length - 1]);
        g.fillStyle = '#fff'; g.beginPath(); g.arc(lx, ly, 14, 0, Math.PI * 2); g.fill();
        g.textAlign = 'right'; g.font = `800 96px ${F}`; g.fillText(n(pts[pts.length - 1]), lx - 10, ly - 40);
        g.fillStyle = 'rgba(255,255,255,.55)'; g.font = `600 30px ${F}`; g.textAlign = 'left';
        const fmt = (d) => { const x = new Date(d + 'T12:00:00'); return l === 'en' ? `${x.getDate()} ${t.months[x.getMonth()]}` : `${x.getDate()}. ${t.months[x.getMonth()]}`; };
        g.fillText(fmt(D.series[0].day), x0, y1 + 56); g.textAlign = 'right'; g.fillText(fmt(D.series[D.series.length - 1].day), x1, y1 + 56);
      }
      g.textAlign = 'left'; g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x0, y1, x1 - x0, 3);
    } else if (kind === 'next') {
      const top = header(t.next), rows = t.nexts, bottom = H - 330, step = Math.min(220, (bottom - top) / rows.length);
      rows.forEach(([emo, a, b], i) => {
        const y = top + 30 + step * i;
        g.fillStyle = 'rgba(255,255,255,.06)'; g.beginPath(); g.roundRect(pad, y, W - pad * 2, step - 26, 28); g.fill();
        g.textAlign = 'center'; g.font = `64px ${F}`; g.fillStyle = '#fff'; g.fillText(emo, pad + 80, y + (step - 26) / 2 + 22);
        g.textAlign = 'left'; g.font = `800 46px ${F}`; g.fillText(a, pad + 160, y + (step - 26) / 2 - 4);
        g.fillStyle = 'rgba(255,255,255,.65)'; g.font = `600 32px ${F}`; g.fillText(b, pad + 160, y + (step - 26) / 2 + 42);
      });
      g.textAlign = 'center'; g.fillStyle = ACC; g.font = `800 52px ${F}`; g.fillText(t.thanks, W / 2, H - 230);
      g.fillStyle = '#fff'; g.font = `700 40px ${F}`; g.fillText(`${t.join}: mykarr.app/join`, W / 2, H - 160);
    }
    if (kind !== 'cover') dots();
  }

  const todayIso = () => { const d = new Date(new Date().toLocaleString('en-US', { timeZone: TZ })); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  function drawDropCard(cv, r, brand, place, when, dc) {
    const W = 1080, H = { square: 1080, portrait: 1350, story: 1920 }[postSize];
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), F = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', ACC = TH().acc, GREEN = '#4ade80', t = DT[postLang];
    paintBg(g, W, H);
    let rg = g.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.45, W * 0.75);
    rg.addColorStop(0, 'rgba(74,222,128,.18)'); rg.addColorStop(1, 'rgba(74,222,128,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H);
    const pad = 80, story = postSize === 'story', cx = W / 2;
    drawWordmark(g, W, 130, 46, ACC); g.textAlign = 'left';
    // grade badge top right
    const lab = PT[postLang].g[r.grade]; g.font = `800 44px ${F}`; const bw = Math.max(110, g.measureText(lab).width + 50);
    g.fillStyle = MK.gradeColor(r.grade); g.beginPath(); g.roundRect(W - pad - bw, 78, bw, 74, 18); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(lab, W - pad - bw / 2, 132);
    // middle block
    const mid = H * (story ? 0.44 : 0.47);
    g.fillStyle = GREEN; g.font = `800 ${story ? 84 : 70}px ${F}`;
    g.fillText(postTitle || t.title, cx, mid - (story ? 330 : 270));
    g.fillStyle = '#fff'; g.font = `800 ${story ? 62 : 54}px ${F}`;
    let name = brand; while (g.measureText(name).width > W - pad * 2 && name.length > 4) name = name.slice(0, -2);
    g.fillText(name, cx, mid - (story ? 220 : 175));
    g.fillStyle = 'rgba(255,255,255,.65)'; g.font = `600 36px ${F}`;
    let pl = place.join(', '); while (g.measureText(pl).width > W - pad * 2 && pl.length > 4) pl = pl.slice(0, -2);
    if (pl) g.fillText(pl, cx, mid - (story ? 160 : 118));
    // price
    g.fillStyle = '#fff'; g.font = `800 ${story ? 230 : 196}px ${F}`;
    g.fillText(eur(r.price, postLang) + ' €', cx, mid + (story ? 110 : 90));
    // was + drop pill
    g.font = `600 44px ${F}`; g.fillStyle = 'rgba(255,255,255,.55)';
    const was = t.was + ' ' + eur(r.prev_price, postLang) + ' €';
    const pill = '↓ ' + dc + ' c';
    g.font = `800 48px ${F}`; const pw = g.measureText(pill).width + 48;
    g.font = `600 44px ${F}`; const ww = g.measureText(was).width;
    const total = ww + 30 + pw, x0 = cx - total / 2, py = mid + (story ? 230 : 190);
    g.textAlign = 'left'; g.fillText(was, x0, py);
    // strike-through on the old price
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 4; g.beginPath(); g.moveTo(x0 + g.measureText(t.was + ' ').width, py - 15); g.lineTo(x0 + ww, py - 15); g.stroke();
    g.fillStyle = 'rgba(74,222,128,.2)'; g.beginPath(); g.roundRect(x0 + ww + 30, py - 50, pw, 68, 34); g.fill();
    g.fillStyle = GREEN; g.font = `800 48px ${F}`; g.fillText(pill, x0 + ww + 54, py);
    g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,.6)'; g.font = `600 34px ${F}`;
    let info = when; if (r.lowest_30) info = '🏆 ' + t.low30 + ' · ' + when;
    g.fillText(info, cx, py + (story ? 120 : 95));
    if (r.grade_avg != null && r.grade_avg - r.price >= 0.01) {
      g.fillText(t.avg + ' ' + eur(r.grade_avg, postLang) + ' €', cx, py + (story ? 180 : 145));
    }
    g.textAlign = 'left'; g.fillStyle = 'rgba(255,255,255,.55)'; g.font = `500 28px ${F}`;
    g.fillText(t.foot, pad, H - (story ? 150 : 110));
    g.fillStyle = 'rgba(255,255,255,.8)'; g.font = `600 32px ${F}`;
    g.fillText('mykarr.app/map', pad, H - (story ? 96 : 62));
  }

  // ---- 🔗 link maker + post templates (no server part: ?ref= is counted by track_visit and join_testers)
  const LINK_KEY = 'mk_ref_links';
  const PAGES = [['join', 'Join (Beta)', 'join'], ['map', 'Fuel map', 'map'], ['home', 'Home', ''], ['testers', 'For testers', 'testeri']];
  const WHERE = ['threads', 'fb', 'fbgroup', 'insta', 'tiktok', 'discord', 'flyer', 'friend'];
  const savedLinks = () => { try { return JSON.parse(localStorage.getItem(LINK_KEY) || '[]'); } catch (e) { return []; } };
  const saveLinks = (a) => { try { localStorage.setItem(LINK_KEY, JSON.stringify(a.slice(0, 60))); } catch (e) {} };
  const refSlug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9_.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const SITE = 'https://mykarr.app/';
  const TEMPLATES = {
    beta: {
      name: '📱 Beta invite', page: 'join',
      lv: 'Taisu MYKARR: bezmaksas lietotni auto izdevumiem, apkopju atgādinājumiem un degvielas cenu kartei Latvijā. 🚗\n\nMeklēju testētājus Android telefonos (iPhone drīzumā). Pieteikties var šeit:\n{link}\n\nPaldies katram, kas palīdz!',
      ru: 'Делаю MYKARR — бесплатное приложение для расходов на авто, напоминаний о ТО и карты цен на топливо в Латвии. 🚗\n\nИщу тестировщиков на Android (iPhone скоро). Записаться можно здесь:\n{link}\n\nСпасибо всем, кто поможет!',
      en: 'I\'m building MYKARR: a free app for car costs, service reminders and a fuel price map for Latvia. 🚗\n\nLooking for Android testers (iPhone soon). Sign up here:\n{link}\n\nThanks to everyone who helps!',
    },
    map: {
      name: '⛽ Fuel map', page: 'map',
      lv: 'Kur šodien lētākā degviela? ⛽ MYKARR kartē autovadītāji paši ziņo un apstiprina cenas visā Latvijā. Skaties bez konta:\n{link}',
      ru: 'Где сегодня дешевле топливо? ⛽ На карте MYKARR водители сами сообщают и подтверждают цены по всей Латвии. Смотри без аккаунта:\n{link}',
      en: 'Where is fuel cheapest today? ⛽ On the MYKARR map drivers report and confirm prices across Latvia. No account needed:\n{link}',
    },
    group: {
      name: '👥 Car group intro', page: 'join',
      lv: 'Sveiki! Esmu Ralfs no Mārupes, pats esmu auto entuziasts un taisu lietotni MYKARR. Tajā var:\n• pierakstīt degvielu, apkopes un izdevumus (arī noskenējot čeku)\n• saņemt atgādinājumus par eļļu, riepām, TA\n• redzēt degvielas cenas kartē\n• dalīties ar auto ģimenē\n\nTas ir bezmaksas, un man ļoti noderētu jūsu atsauksmes. Beta tests:\n{link}\n\nJa šāds ieraksts te nav vēlams, dodiet ziņu, izdzēsīšu.',
      ru: 'Привет! Я Ральф из Марупе, сам автолюбитель, делаю приложение MYKARR. В нём можно:\n• записывать топливо, ТО и расходы (в том числе сканом чека)\n• получать напоминания о масле, шинах, техосмотре\n• видеть цены на топливо на карте\n• делиться авто с семьёй\n\nЭто бесплатно, и мне очень пригодятся ваши отзывы. Бета-тест:\n{link}\n\nЕсли такой пост здесь неуместен — напишите, удалю.',
      en: 'Hi! I\'m Ralfs from Mārupe, a car guy building an app called MYKARR. With it you can:\n• log fuel, services and costs (also by scanning the receipt)\n• get reminders for oil, tyres, inspection\n• see fuel prices on a map\n• share a car with your family\n\nIt\'s free, and your feedback would help me a lot. Beta test:\n{link}\n\nIf posts like this aren\'t welcome here, let me know and I\'ll delete it.',
    },
    short: {
      name: '✂ Short (story / comment)', page: 'join',
      lv: 'MYKARR: auto izdevumi, atgādinājumi un degvielas cenu karte vienā lietotnē. Bezmaksas beta 👉 {link}',
      ru: 'MYKARR: расходы на авто, напоминания и карта цен на топливо в одном приложении. Бесплатная бета 👉 {link}',
      en: 'MYKARR: car costs, reminders and a fuel price map in one app. Free beta 👉 {link}',
    },
  };
  let tplKey = 'beta', tplLang = 'lv';

  function linksSection(el) {
    const box = document.createElement('div');
    box.innerHTML = `      <h2 class="sec-h" style="margin-top:34px">✍ Post templates</h2>
      <p class="muted" style="margin:-4px 0 12px;font-size:14px">Ready texts with the link below put in. Edit freely before posting.</p>
      <div class="card"><div class="row" style="gap:14px;flex-wrap:wrap"><div class="chips" id="tpKind">${Object.entries(TEMPLATES).map(([k, t]) => `<button data-k="${k}">${t.name}</button>`).join('')}</div>
        <div class="chips" id="tpLang"><button data-l="lv">LV</button><button data-l="ru">RU</button><button data-l="en">EN</button></div></div>
        <textarea id="tpText" rows="10" style="width:100%;margin-top:12px"></textarea>
        <div class="row" style="margin-top:8px"><button class="btn1 btnsm" id="tpCopy">Copy text</button><span class="muted" style="font-size:13px" id="tpNote"></span></div></div>
      <h2 class="sec-h" style="margin-top:34px">🔗 Links with ?ref=</h2>
      <p class="muted" style="margin:-4px 0 12px;font-size:14px">Give every post its own link. Stats → Website visitors → "Your ?ref= links" and 🚀 Growth then show what each one brought (visits and sign-ups).</p>
      <div class="card"><div class="lm-grid">
        <div><label>Page</label><div class="chips" id="lmPage">${PAGES.map(([k, l]) => `<button data-p="${k}">${l}</button>`).join('')}</div></div>
        <div><label>Where you post it</label><div class="chips" id="lmWhere">${WHERE.map((w) => `<button data-w="${w}">${w}</button>`).join('')}</div></div>
        <div><label>Name it (optional, e.g. the group or date)</label><input id="lmName" placeholder="auto-latvija or 1227" maxlength="30" style="width:100%"></div>
      </div>
      <div class="lm-out"><code id="lmLink"></code><button class="btn1 btnsm" id="lmCopy">Copy link</button><button class="btn2 btnsm" id="lmQr">QR code</button><button class="btn2 btnsm" id="lmSave">☆ Save</button></div>
      <div id="lmQrBox"></div></div>
      <div class="card" style="margin-top:14px"><h3>Saved links</h3><div id="lmSaved"></div></div>
`;
    el.appendChild(box);
    let page = 'join', where = 'threads';
    const link = () => {
      const pg = PAGES.find((p) => p[0] === page)[2];
      const code = refSlug([where, $('lmName').value].filter(Boolean).join('-'));
      return SITE + pg + (code ? '?ref=' + code : '');
    };
    const tplText = () => TEMPLATES[tplKey][tplLang].replace('{link}', link());
    const refresh = () => {
      box.querySelectorAll('#lmPage button').forEach((b) => b.classList.toggle('on', b.dataset.p === page));
      box.querySelectorAll('#lmWhere button').forEach((b) => b.classList.toggle('on', b.dataset.w === where));
      box.querySelectorAll('#tpKind button').forEach((b) => b.classList.toggle('on', b.dataset.k === tplKey));
      box.querySelectorAll('#tpLang button').forEach((b) => b.classList.toggle('on', b.dataset.l === tplLang));
      $('lmLink').textContent = link();
      $('tpText').value = tplText();
      const want = TEMPLATES[tplKey].page;
      $('tpNote').textContent = want !== page ? 'Tip: this text fits the "' + PAGES.find((p) => p[0] === want)[1] + '" page better.' : '';
      $('lmQrBox').innerHTML = '';
    };
    const copy = async (t, msg) => { try { await navigator.clipboard.writeText(t); toast(msg); } catch (e) { toast('Copy failed: select it and press Ctrl + C'); } };
    box.querySelector('#lmPage').onclick = (e) => { const b = e.target.closest('button'); if (b) { page = b.dataset.p; refresh(); } };
    box.querySelector('#lmWhere').onclick = (e) => { const b = e.target.closest('button'); if (b) { where = b.dataset.w; refresh(); } };
    $('lmName').oninput = refresh;
    box.querySelector('#tpKind').onclick = (e) => { const b = e.target.closest('button'); if (b) { tplKey = b.dataset.k; page = TEMPLATES[tplKey].page; refresh(); } };
    box.querySelector('#tpLang').onclick = (e) => { const b = e.target.closest('button'); if (b) { tplLang = b.dataset.l; refresh(); } };
    $('lmCopy').onclick = () => copy(link(), 'Link copied');
    $('tpCopy').onclick = () => copy($('tpText').value, 'Text copied');
    $('lmSave').onclick = () => {
      const l = link(), a = savedLinks().filter((x) => x.url !== l);
      a.unshift({ url: l, at: new Date().toISOString() }); saveLinks(a); drawSaved(); toast('Saved');
    };
    $('lmQr').onclick = async () => {
      try {
        if (!window.qrcode) await new Promise((ok, bad) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js'; s.onload = ok; s.onerror = bad; document.head.appendChild(s); });
        const q = window.qrcode(0, 'M'); q.addData(link()); q.make();
        const n = q.getModuleCount(), px = 12, m = 4, size = (n + m * 2) * px;
        const cv = document.createElement('canvas'); cv.width = cv.height = size;
        const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.fillStyle = '#0b0d12';
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect((c + m) * px, (r + m) * px, px, px);
        cv.className = 'lm-qr';
        const a = document.createElement('a'); a.textContent = '⬇ Download QR (PNG)'; a.className = 'btn2 btnsm'; a.href = cv.toDataURL('image/png');
        a.download = 'mykarr-qr-' + (refSlug([where, $('lmName').value].filter(Boolean).join('-')) || page) + '.png';
        $('lmQrBox').innerHTML = ''; $('lmQrBox').append(cv, a);
      } catch (e) { toast('Couldn\'t load the QR maker. Check the internet.'); }
    };
    async function drawSaved() {
      const a = savedLinks(), w = $('lmSaved');
      if (!a.length) { w.innerHTML = '<div class="none" style="padding:12px">Nothing saved yet. Make a link and press ☆ Save.</div>'; return; }
      let codes = [];
      try { const st = await rpc('admin_site_stats', { p_days: 90 }); codes = st.codes || []; } catch (e) { /* stats are optional here */ }
      w.innerHTML = `<table class="mini"><thead><tr><th>Link</th><th class="r">Visitors (90 d)</th><th class="r">Sign-ups</th><th></th></tr></thead><tbody>${a.map((x, i) => {
        const code = (new URL(x.url).searchParams.get('ref') || '').toLowerCase(), s = codes.find((c) => c.code === code);
        return `<tr><td><code>${esc(x.url.replace(SITE, ''))}</code> <small class="muted">${day(x.at)}</small></td><td class="r">${s ? s.visitors : 0}</td><td class="r">${s ? s.signups : 0}</td>
          <td class="r"><button class="btn2 btnsm" data-cp="${i}">Copy</button> <button class="linkbtn" data-rm="${i}">✕</button></td></tr>`;
      }).join('')}</tbody></table>`;
      w.onclick = (e) => {
        const c = e.target.closest('[data-cp]'), r = e.target.closest('[data-rm]');
        if (c) copy(a[+c.dataset.cp].url, 'Link copied');
        if (r) { a.splice(+r.dataset.rm, 1); saveLinks(a); drawSaved(); }
      };
    }
    refresh(); drawSaved();
  }

  function drawWeekCard(cv, w, items, nm) {
    const W = 1080, H = { square: 1080, portrait: 1350, story: 1920 }[postSize];
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), F = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', ACC = TH().acc, t = PT[postLang];
    paintBg(g, W, H);
    const pad = 80, story = postSize === 'story';
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    drawWordmark(g, W, 130, 46, ACC); g.textAlign = 'left';
    g.fillStyle = '#fff'; g.font = `800 ${story ? 86 : 72}px ${F}`;
    g.fillText(postTitle || t.title, pad, story ? 290 : 240);
    g.fillStyle = 'rgba(255,255,255,.65)'; g.font = `600 36px ${F}`;
    g.fillText(ptRange(w.week, w.week_end, postLang) + (postWeek === 'this' ? ' · ' + ({ lv: 'līdz šim', ru: 'пока', en: 'so far' }[postLang]) : ''), pad, story ? 350 : 298);
    // rows
    const top = story ? 440 : 350, bottom = H - (story ? 250 : 170), gap = 22, n = items.length;
    const rh = Math.min((bottom - top - (n - 1) * gap) / n, story ? 300 : 250);
    const y0 = top + (bottom - top - (n * rh + (n - 1) * gap)) / 2;
    items.forEach((it, i) => {
      const y = y0 + i * (rh + gap), x = pad, cw = W - pad * 2;
      g.fillStyle = 'rgba(255,255,255,.05)'; g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = 2;
      g.beginPath(); g.roundRect(x, y, cw, rh, 26); g.fill(); g.stroke();
      // grade badge
      const bs = Math.min(rh - 60, 120), by = y + (rh - bs) / 2;
      g.fillStyle = MK.gradeColor(it.grade); g.beginPath(); g.roundRect(x + 30, by, bs, bs, 22); g.fill();
      g.fillStyle = '#fff'; g.textAlign = 'center';
      const lab = t.g[it.grade]; let fs = bs * 0.42; g.font = `800 ${fs}px ${F}`;
      while (g.measureText(lab).width > bs - 16 && fs > 20) { fs -= 2; g.font = `800 ${fs}px ${F}`; }
      g.fillText(lab, x + 30 + bs / 2, by + bs / 2 + fs * 0.36);
      g.textAlign = 'left';
      const tx = x + 30 + bs + 34;
      // price
      const ps = Math.min(rh * 0.36, 92);
      g.fillStyle = '#fff'; g.font = `800 ${ps}px ${F}`;
      const ptxt = eur(it.avg, postLang) + ' €';
      const py = y + rh / 2 + ps * 0.12;
      g.fillText(ptxt, tx, py);
      const pw = g.measureText(ptxt).width;
      g.fillStyle = 'rgba(255,255,255,.6)'; g.font = `600 ${Math.round(ps * 0.34)}px ${F}`;
      g.fillText(t.avg, tx + pw + 16, py);
      // change pill
      const c = cents(it.avg, it.prev_avg);
      if (c != null) {
        const txt = c === 0 ? t.same : (c < 0 ? '↓ ' : '↑ ') + String(Math.abs(c)).replace('.', postLang === 'en' ? '.' : ',') + ' c';
        g.font = `800 34px ${F}`; const tw = g.measureText(txt).width + 36;
        const cx = x + cw - 30 - tw, cy = y + 28;
        g.fillStyle = c < 0 ? 'rgba(43,182,115,.2)' : c > 0 ? 'rgba(255,87,34,.2)' : 'rgba(255,255,255,.1)';
        g.beginPath(); g.roundRect(cx, cy, tw, 52, 26); g.fill();
        g.fillStyle = c < 0 ? '#4ade80' : c > 0 ? '#ff7a50' : '#ccc'; g.fillText(txt, cx + 18, cy + 38);
      }
      // lowest
      if (it.cheapest) {
        const st = shortStation(nm, it.cheapest.station);
        let line = `${t.low} ${eur(it.min, postLang)} €` + (st ? ' · ' + st : '');
        let ls = Math.max(28, Math.min(34, rh * 0.15)); g.font = `600 ${ls}px ${F}`;
        while (g.measureText(line).width > cw - (tx - x) - 30 && line.length > 10) line = line.slice(0, -2);
        if (line !== `${t.low} ${eur(it.min, postLang)} €` + (st ? ' · ' + st : '')) line = line.trimEnd() + '…';
        g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText(line, tx, py + ls + 22);
      }
    });
    g.fillStyle = 'rgba(255,255,255,.55)'; g.font = `500 28px ${F}`;
    g.fillText(t.foot, pad, H - (story ? 150 : 110));
    g.fillStyle = 'rgba(255,255,255,.8)'; g.font = `600 32px ${F}`;
    g.fillText('mykarr.app/map', pad, H - (story ? 96 : 62));
  }

  // =================================================================== 🏷 ROLES (supabase/roles.sql)
  // Account types with permissions. New features: add their permission to role_permissions (and the admin_ functions
  // that need it to role_function_perms) in roles.sql, then tick it here for the types that should have it.
  let roleData = null;
  async function loadRoles(force) {
    if (roleData && !force) return roleData;
    roleData = await rpc('admin_roles');
    roleData.byKey = Object.fromEntries(roleData.types.map((t) => [t.key, t]));
    return roleData;
  }
  const roleName = (t) => t ? (t.name && (t.name.en || t.name.lv)) || t.key : '?';
  const roleChip = (t, extra) => t ? `<span class="chip" style="background:${t.color}22;color:${t.color};border:1px solid ${t.color}55">${esc(t.emoji)} ${esc(roleName(t))}${extra || ''}</span>` : '';

  loaders.roles = async function () {
    const el = $('tab-roles'); loading(el);
    let R; try { R = await loadRoles(true); } catch (e) { el.innerHTML = `<div class="none">Run <b>supabase/roles.sql</b> in Supabase → SQL Editor first. (${esc(errText(e))})</div>`; return; }
    const isAdmin = R.me.admin;
    const permLabel = Object.fromEntries(R.permissions.map((p) => [p.key, p.label]));
    el.innerHTML = `
      <div class="card"><h3>🏷 Account types</h3><p class="muted" style="font-size:14px;margin:0">Give people types in <b>People → person → 🛡 Account</b>. A person can have several, each with an optional end date.
        Types with admin powers (🔑) let that person open this page and see only the tabs their permissions allow. Admin (you) can always do everything.
        Trusted scout and MYKARR team stay as the person's main role in the Account tab, as before.</p>
        ${isAdmin ? '<div class="row" style="margin-top:10px"><button class="btn1" id="rNew">＋ New type</button></div>' : ''}</div>
      <div class="list" style="margin-top:12px">${R.types.map((t) => `<div class="item click" data-r="${t.key}">
        <div style="font-size:24px;width:34px;text-align:center">${esc(t.emoji)}</div>
        <div class="main"><div class="t">${roleChip(t)} ${t.staff ? '<span class="chip n">🔑 admin powers</span>' : ''} ${t.public ? '<span class="chip n">👁 shown publicly</span>' : '<span class="chip n">hidden</span>'} ${t.built_in ? '' : '<span class="chip t">custom</span>'}</div>
          <div class="s">${esc(t.description || '')}</div>
          <div class="s">${t.perms.length ? t.perms.map((p) => esc(permLabel[p] || p)).join(' · ') : 'No permissions'}${t.extra_scans ? ' · +' + t.extra_scans + ' scans a month' : ''}${t.instant_confirm ? ' · prices confirmed at once' : ''}${t.needs_place ? ' · linked to a place' : ''}</div></div>
        <div style="text-align:right"><div style="font-size:20px;font-weight:800">${t.people}</div><div class="muted" style="font-size:12px">people</div></div></div>`).join('')}</div>`;
    if ($('rNew')) $('rNew').onclick = () => editRoleType(null);
    el.querySelectorAll('[data-r]').forEach((it) => it.onclick = () => roleDetail(R.byKey[it.dataset.r]));
    if (isAdmin) webEditCard(el);
  };

  // 🌐 Website editing (supabase/web_edit.sql): adding/editing cars and records on mykarr.app/garage and reporting prices
  // on the web map. Closed = admins, the MYKARR team and Beta testers only; open = every signed-in account.
  async function webEditCard(el) {
    let st; try { st = await rpc('web_edit_status'); } catch (e) { el.insertAdjacentHTML('afterbegin', `<div class="card"><h3>🌐 Website editing</h3><div class="none">Run <b>supabase/web_edit.sql</b> in Supabase → SQL Editor first.</div></div>`); return; }
    const open = !!(st && st.open);
    el.insertAdjacentHTML('afterbegin', `<div class="card" id="weCard"><h3>🌐 Website editing</h3>
      <p class="muted" style="font-size:14px;margin:0 0 10px">Adding and editing cars, fill-ups, service, reminders and tickets on mykarr.app/garage, and reporting or 👍 prices on the web map. For people without the app (iPhone).</p>
      <div class="row" style="align-items:center;gap:10px"><span class="chip ${open ? 't' : 'n'}" data-open="${open ? 1 : 0}">${open ? 'Open to everyone' : 'Only staff and Beta testers'}</span>
        <button class="${open ? 'btn2' : 'btn1'}" id="weToggle">${open ? 'Close it again' : 'Open it to everyone'}</button></div></div>`);
    $('weToggle').onclick = async () => {
      if (!open && !confirm('Open website editing to every signed-in account?')) return;
      if (await act(() => rpc('admin_set_web_edit', { p_open: !open }), 'Saved')) loaders.roles();
    };
  }

  async function roleDetail(t) {
    const R = roleData, isAdmin = R.me.admin;
    let people = [];
    try { people = await rpc('admin_role_people', { p_role: t.key }); } catch (_) {}
    await loadNames();
    openModal(`<div class="f"><div class="row" style="justify-content:space-between;margin:0"><h2 style="margin:0;font-size:20px">${esc(t.emoji)} ${esc(roleName(t))}</h2>
        ${isAdmin ? '<button class="btn2 btnsm" id="rdEdit">✎ Edit type</button>' : ''}</div>
      <p class="muted" style="font-size:14px">${esc(t.description || '')}</p>
      <h3>People (${people.filter((p) => p.active).length})</h3>
      ${people.length ? '<div class="list">' + people.map((p) => `<div class="item click" data-pu="${p.user_id}"><div class="main"><div class="t">${esc(p.nickname || p.email)}${p.active ? '' : ' <span class="chip n">ended</span>'}</div>
        <div class="s">${p.expires_at ? (p.active ? 'until ' : 'ended ') + day(p.expires_at) : 'no end date'}${p.place_id ? ' · 📍 ' + esc(names.title(names.get(p.place_kind, p.place_id), p.place_kind) || p.place_id) : ''}${p.note ? ' · ' + esc(p.note) : ''}</div></div><div class="s">›</div></div>`).join('') + '</div>'
        : '<div class="muted">Nobody yet. Give it in People → person → 🛡 Account.</div>'}
      <div class="row" style="margin-top:14px"><button class="btn2" data-close>Close</button></div></div>`, (c) => {
      if (c.querySelector('#rdEdit')) c.querySelector('#rdEdit').onclick = () => { closeModal(); editRoleType(t); };
      c.querySelectorAll('[data-pu]').forEach((x) => x.onclick = () => { closeModal(); openUser(x.dataset.pu, 'account'); });
    });
  }

  function editRoleType(t) {
    const R = roleData, isNew = !t;
    t = t || { key: '', name: {}, emoji: '🏷', color: '#3b9ce0', public: true, perms: [], extra_scans: 0, instant_confirm: false, needs_place: false, description: '' };
    const perms = new Set(t.perms);
    const groups = {}; R.permissions.forEach((p) => (groups[p.grp] = groups[p.grp] || []).push(p));
    const tick = (id, on, label, hint) => `<label class="rtick" style="display:flex;gap:10px;align-items:flex-start;padding:7px 2px;cursor:pointer;border-bottom:1px solid var(--line)"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} style="width:18px;height:18px;margin-top:2px;flex:none;accent-color:var(--accent)"><div><b style="font-weight:600">${label}</b>${hint ? '<div class="muted" style="font-size:12px">' + hint + '</div>' : ''}</div></label>`;
    openModal(`<div class="f"><h2 style="margin:0 0 6px;font-size:20px">${isNew ? '＋ New account type' : '✎ ' + esc(roleName(t))}</h2>
      ${isNew ? '<label for="rtKey">Key (a–z, 0–9, _; can\'t be changed later)</label><input type="text" id="rtKey" maxlength="31" placeholder="e.g. mechanic">' : ''}
      <div class="row" style="gap:8px;align-items:flex-end">
        <div style="width:80px"><label for="rtEmoji">Emoji</label><input type="text" id="rtEmoji" maxlength="4" value="${esc(t.emoji)}"></div>
        <div style="width:80px"><label for="rtColor">Colour</label><input type="color" id="rtColor" value="${esc(t.color)}" style="height:44px;width:70px;padding:2px"></div>
        <div class="grow"><label>Preview</label><div id="rtPrev" style="padding:10px 0"></div></div></div>
      <label>Name</label><div class="row" style="gap:6px">${['lv', 'en', 'ru'].map((l) => `<input type="text" id="rtN_${l}" maxlength="40" placeholder="${l.toUpperCase()}" value="${esc(t.name[l] || '')}" style="flex:1">`).join('')}</div>
      <label for="rtDesc">What it's for (only admins see this)</label><input type="text" id="rtDesc" maxlength="160" value="${esc(t.description || '')}">
      <h3>Settings</h3>
      ${tick('rtPublic', t.public, '👁 Shown publicly', 'A badge on their profile and map cards (when the app shows it).')}
      ${tick('rtInstant', t.instant_confirm, '✅ Their prices count as confirmed at once', 'Like Trusted scout.')}
      ${tick('rtPlace', t.needs_place, '📍 Linked to one place', 'For businesses: you pick their station or shop when giving the type.')}
      <label for="rtScans">Extra scans a month</label><input type="number" id="rtScans" min="0" max="200" value="${t.extra_scans}" style="width:120px">
      <h3>Permissions</h3><p class="muted" style="font-size:13px;margin:0">Anything under a group other than "App" is an admin power: only you can give such types.</p>
      ${Object.entries(groups).map(([g, ps]) => `<div style="margin-top:10px"><b style="font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:var(--accent-ink)">${esc(g)}</b>
        ${ps.map((p) => tick('rp_' + p.key, perms.has(p.key), esc(p.label), '<code>' + esc(p.key) + '</code>' + ((R.functions[p.key] || []).length ? ' · ' + R.functions[p.key].length + ' functions' : ''))).join('')}</div>`).join('')}
      <div class="msg" id="rtMsg"></div>
      <div class="row" style="margin-top:14px"><button class="btn1" id="rtSave">Save</button><button class="btn2" data-close>Cancel</button>
        ${!isNew && !t.built_in ? '<button class="btn2" id="rtDel" style="color:var(--red);margin-left:auto">Delete type</button>' : ''}</div></div>`, (c) => {
      const q = (s) => c.querySelector(s);
      const prev = () => { q('#rtPrev').innerHTML = roleChip({ key: 'x', emoji: q('#rtEmoji').value || '🏷', color: q('#rtColor').value, name: { en: q('#rtN_en').value || q('#rtN_lv').value || 'Name' } }); };
      ['#rtEmoji', '#rtColor', '#rtN_lv', '#rtN_en'].forEach((s) => q(s).addEventListener('input', prev)); prev();
      // panel = may open the admin page: tick it by itself when any admin power is ticked
      c.querySelectorAll('[id^="rp_"]').forEach((i) => i.addEventListener('change', () => {
        const admin = R.permissions.filter((p) => !p.app && p.key !== 'panel').some((p) => q('#rp_' + p.key).checked);
        if (admin && !q('#rp_panel').checked) q('#rp_panel').checked = true;
      }));
      q('#rtSave').onclick = async () => {
        const key = isNew ? q('#rtKey').value.trim().toLowerCase() : t.key, m = q('#rtMsg');
        if (!/^[a-z][a-z0-9_]{1,30}$/.test(key)) { m.className = 'msg err'; m.textContent = 'The key: 2–31 letters a–z, numbers or _, starting with a letter.'; return; }
        if (isNew && R.byKey[key]) { m.className = 'msg err'; m.textContent = 'That key exists already.'; return; }
        const name = { lv: q('#rtN_lv').value.trim(), en: q('#rtN_en').value.trim(), ru: q('#rtN_ru').value.trim() };
        if (!name.lv && !name.en) { m.className = 'msg err'; m.textContent = 'Write a name (at least LV or EN).'; return; }
        const ps = R.permissions.filter((p) => q('#rp_' + p.key).checked).map((p) => p.key);
        const ok = await act(() => rpc('admin_save_role_type', { p_key: key, p_name: name, p_description: q('#rtDesc').value, p_emoji: q('#rtEmoji').value,
          p_color: q('#rtColor').value, p_public: q('#rtPublic').checked, p_perms: ps, p_extra_scans: Math.max(0, Math.min(200, +q('#rtScans').value || 0)),
          p_instant_confirm: q('#rtInstant').checked, p_needs_place: q('#rtPlace').checked, p_sort: null }), 'Saved');
        if (ok) { closeModal(); loaders.roles(); }
      };
      if (q('#rtDel')) q('#rtDel').onclick = async () => {
        if (!confirm('Delete "' + roleName(t) + '"? ' + (t.people ? t.people + ' people lose it.' : ''))) return;
        if (await act(() => rpc('admin_delete_role_type', { p_key: t.key }), 'Deleted')) { closeModal(); loaders.roles(); }
      };
    });
  }

  // Person panel → Account: their extra types
  async function userRolesBox(box, id, reload) {
    let R, mine;
    try { [R, mine] = await Promise.all([loadRoles(), rpc('admin_user_roles', { p_user: id })]); }
    catch (e) { box.innerHTML = '<div class="muted">Run supabase/roles.sql to give account types.</div>'; return; }
    await loadNames();
    const has = new Set(mine.filter((g) => g.active).map((g) => g.role));
    box.innerHTML = (mine.length ? '<div class="list">' + mine.map((g) => {
      const t = R.byKey[g.role];
      return `<div class="item"><div class="main"><div class="t">${roleChip(t)}${g.active ? '' : ' <span class="chip n">ended</span>'}</div>
        <div class="s">${g.expires_at ? (g.active ? 'until ' : 'ended ') + day(g.expires_at) : 'no end date'}${g.place_id ? ' · 📍 ' + esc(names.title(names.get(g.place_kind, g.place_id), g.place_kind) || g.place_id) : ''} · given ${day(g.granted_at)}${g.by ? ' by ' + esc(g.by) : ''}${g.note ? ' · ' + esc(g.note) : ''}</div></div>
        <button class="btn2 btnsm" data-ge="${g.role}">✎</button><button class="btn2 btnsm" data-gr="${g.role}">Remove</button></div>`;
    }).join('') + '</div>' : '<div class="muted">No extra types.</div>') +
      `<div class="row" style="margin-top:8px"><button class="btn1" id="dRoleAdd">＋ Give a type</button></div>`;
    box.querySelectorAll('[data-gr]').forEach((b) => b.onclick = async () => {
      const t = R.byKey[b.dataset.gr];
      if (confirm('Take "' + roleName(t) + '" away?') && await act(() => rpc('admin_revoke_role', { p_user: id, p_role: b.dataset.gr }), 'Removed')) reload();
    });
    box.querySelectorAll('[data-ge]').forEach((b) => b.onclick = () => grantRole(id, R, mine.find((g) => g.role === b.dataset.ge), reload));
    box.querySelector('#dRoleAdd').onclick = () => grantRole(id, R, null, reload, has);
  }

  function grantRole(id, R, g, reload, has) {
    const local = (d) => d ? new Date(d).toLocaleDateString('en-CA', { timeZone: TZ }) : '';
    const types = R.types.filter((t) => g ? t.key === g.role : !(has && has.has(t.key)));
    if (!types.length) { toast('They have every type already.'); return; }
    let pick = g ? g.role : types[0].key, place = g && g.place_id ? { kind: g.place_kind, id: g.place_id } : null;
    openModal(`<div class="f"><h2 style="margin:0 0 6px;font-size:20px">${g ? '✎ Change' : '＋ Give a type'}</h2>
      <label>Type</label><div class="chips" id="grT">${types.map((t) => `<button data-k="${t.key}">${esc(t.emoji)} ${esc(roleName(t))}${t.staff ? ' 🔑' : ''}</button>`).join('')}</div>
      <div id="grInfo" class="muted" style="font-size:13px;margin-top:4px"></div>
      <div id="grPlaceBox" style="display:none"><label for="grPlace">Their place</label><input type="search" id="grPlace" placeholder="Search station or shop name / street…"><div id="grPlaceHits" class="list" style="margin-top:6px;max-height:200px;overflow:auto"></div><div id="grPlacePick" style="margin-top:6px"></div></div>
      <label for="grEnd">Ends (empty = no end date)</label><input type="date" id="grEnd" value="${g ? local(g.expires_at) : ''}" style="width:200px">
      <div class="chips" id="grQuick" style="margin-top:6px">${[[30, '1 month'], [90, '3 months'], [365, '1 year'], [0, 'No end']].map(([d, l]) => `<button data-d="${d}">${l}</button>`).join('')}</div>
      <label for="grNote">Note (only admins see it)</label><input type="text" id="grNote" maxlength="200" value="${esc(g && g.note || '')}" placeholder="e.g. helps on Discord, Circle K Mārupe manager">
      <div class="msg" id="grMsg"></div>
      <div class="row" style="margin-top:14px"><button class="btn1" id="grGo">${g ? 'Save' : 'Give'}</button><button class="btn2" data-close>Cancel</button></div></div>`, (c) => {
      const q = (s) => c.querySelector(s);
      const kinds = { business_fuel: 'fuel', business_wash: 'car_wash', business_repair: 'car_repair' };
      const showPick = () => { q('#grPlacePick').innerHTML = place ? '📍 <b>' + esc(names.title(names.get(place.kind, place.id), place.kind) || place.id) + '</b> <span class="muted">' + esc((names.get(place.kind, place.id) || {}).address || '') + '</span>' : '<span class="muted">No place picked yet</span>'; };
      const mark = () => {
        c.querySelectorAll('#grT button').forEach((b) => b.classList.toggle('on', b.dataset.k === pick));
        const t = R.byKey[pick];
        q('#grInfo').textContent = [t.description, t.staff ? '🔑 Opens the admin page with these powers.' : '', t.extra_scans ? '+' + t.extra_scans + ' scans a month' : '', t.instant_confirm ? 'Prices confirmed at once.' : ''].filter(Boolean).join(' ');
        q('#grPlaceBox').style.display = t.needs_place ? 'block' : 'none'; showPick();
      };
      q('#grT').onclick = (e) => { const b = e.target.closest('button'); if (b && !g) { pick = b.dataset.k; mark(); } };
      q('#grQuick').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const d = +b.dataset.d; q('#grEnd').value = d ? local(Date.now() + d * 864e5) : ''; };
      q('#grPlace').oninput = () => {
        const s = q('#grPlace').value.trim().toLowerCase(); const want = kinds[pick];
        if (s.length < 2) { q('#grPlaceHits').innerHTML = ''; return; }
        const hits = [...names.all.values()].filter((p) => (!want || p.kind === want) && !p._closed && [p.name, p.brand, p.address].some((x) => x && x.toLowerCase().includes(s))).slice(0, 20);
        q('#grPlaceHits').innerHTML = hits.map((p) => `<div class="item click" data-pk="${p.kind}" data-pi="${esc(p.id)}"><div class="main"><div class="t">${esc(names.title(p))}</div><div class="s">${esc(KIND[p.kind] || p.kind)} · ${esc(p.address || '')}</div></div></div>`).join('') || '<div class="muted">Nothing found</div>';
        q('#grPlaceHits').querySelectorAll('[data-pk]').forEach((x) => x.onclick = () => { place = { kind: x.dataset.pk, id: x.dataset.pi }; q('#grPlaceHits').innerHTML = ''; q('#grPlace').value = ''; showPick(); });
      };
      mark();
      q('#grGo').onclick = async () => {
        const t = R.byKey[pick], m = q('#grMsg');
        if (t.needs_place && !place) { m.className = 'msg err'; m.textContent = 'Pick their place.'; return; }
        const end = q('#grEnd').value ? new Date(q('#grEnd').value + 'T23:59:00') : null;
        if (end && end <= new Date()) { m.className = 'msg err'; m.textContent = 'The end date must be in the future.'; return; }
        if (t.staff && !g && !confirm('Give "' + roleName(t) + '"? It opens the admin page for them with these powers.')) return;
        const ok = await act(() => rpc('admin_grant_role', { p_user: id, p_role: pick, p_expires: end ? end.toISOString() : null, p_note: q('#grNote').value,
          p_place_kind: place ? place.kind : null, p_place_id: place ? place.id : null }), g ? 'Saved' : 'Given');
        if (ok) { closeModal(); reload(); }
      };
    });
  }

  // which tab needs which permission (Safety: admin only)
  const TAB_PERM = { stats: 'stats', cardata: 'stats', posts: 'posts', news: 'news', game: 'game_view', people: 'people_view', prices: 'prices_view',
    places: 'places_view', ratings: 'ratings_view', chains: 'chains', feedback: 'feedback_view', testers: 'testers', emails: 'emails', templates: 'emails',
    roles: 'people_roles', plans: 'plans', safety: '*' };
  const canDo = (p) => { const me = ADM.me; if (!me || me.admin !== false) return true; return p !== '*' && (me.perms || []).includes(p); };

  // ------------------------------------------------------------------ start
  ADM.start = function () {
    ADM.started = true;
    // staff see only the tabs their permissions allow
    document.querySelectorAll('#tabs button').forEach((b) => { if (!canDo(TAB_PERM[b.dataset.tab] || '*')) b.style.display = 'none'; });
    // a group title with no visible tab under it goes too
    document.querySelectorAll('#tabs .tg').forEach((g) => {
      let n = g.nextElementSibling, any = false;
      while (n && !n.classList.contains('tg')) { if (n.style.display !== 'none') any = true; n = n.nextElementSibling; }
      if (!any) g.style.display = 'none';
    });
    const want = (location.hash || '#stats').slice(1), first = [...document.querySelectorAll('#tabs button')].find((b) => b.style.display !== 'none');
    overview();
    openTab(canDo(TAB_PERM[want] || '*') ? want : first ? first.dataset.tab : 'stats');
    if (ADM.me && ADM.me.admin === false) { const p = document.getElementById('me'); if (p) p.insertAdjacentText('afterend', ' · staff access'); return; }
    // quiet safety check: the 🛡 tab shows how many things need a look
    rpc('admin_safety').then((r) => { const n = r.filter((x) => x.status === 'warn').length; $('cSafety').textContent = n || ''; }).catch(() => {});
  };
  ADM.openUser = openUser;
  if (ADM.adminOk && !ADM.started) ADM.start();
})();
