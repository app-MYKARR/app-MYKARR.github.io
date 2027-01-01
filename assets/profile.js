// MYKARR web profile: sign in (email + password or Google, the same account as the app),
// then the profile like the app's Profile tab: cover, photo, name, role, place, bio, lifetime
// stats, badges with levels and next goal, and Edit profile.
// Badges are counted here the same way as lib/services/achievements.dart counts them on the
// phone, from the same data in the account (cars, car_items and the server's own numbers).
// Texts come from the app (assets/app-texts.js, made by tool/make_web_texts.py).
(function () {
  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sb = supabase.createClient(MK.supabaseUrl, MK.supabaseKey, { auth: { persistSession: true, detectSessionInUrl: true } });
  const here = location.origin + location.pathname;

  // ------------------------------------------------------------ language
  let lang = (MK.store.get('lang') || 'lv');
  if (!['lv', 'en', 'ru'].includes(lang)) lang = 'lv';
  const W = {
    en: { loading: 'Loading…', title: 'Profile', signedAs: 'Signed in as', admin: 'Admin panel', cover: 'Profile cover', noCover: 'No cover',
      appNote: 'Badges here are counted from your cars and records. See them all in Garage; add and edit in the MYKARR app.', garage: 'Garage', cards: 'Share cards', shareBadge: 'Share',
      getApp: 'Get the app', loadErr: 'Couldn\'t load your profile. Check your internet and try again.', retry: 'Try again',
      photoErr: 'Couldn\'t read that picture. Try a JPG or PNG.', saveErr: 'Couldn\'t save. Check your internet and try again.',
      codeSent: 'We sent a 6-digit code to {email}. Check spam too.', checkEmail: 'Account created. Enter the code from your email.',
      googleSoon: 'Google sign-in isn\'t set up on the website yet. Use email and password for now.', of: 'of', placeTyped: 'or type your own',
      locked: 'Locked', close: 'Close', mapStepNote: '' },
    lv: { loading: 'Ielādē…', title: 'Profils', signedAs: 'Pierakstījies kā', admin: 'Admina panelis', cover: 'Profila vāks', noCover: 'Bez vāka',
      appNote: 'Nozīmītes šeit tiek skaitītas no taviem auto un ierakstiem. Tos visus vari apskatīt Garāžā; pievienot un labot var MYKARR lietotnē.', garage: 'Garāža', cards: 'Kartītes', shareBadge: 'Kopīgot',
      getApp: 'Lejupielādēt lietotni', loadErr: 'Neizdevās ielādēt profilu. Pārbaudi internetu un mēģini vēlreiz.', retry: 'Mēģināt vēlreiz',
      photoErr: 'Neizdevās nolasīt attēlu. Pamēģini JPG vai PNG.', saveErr: 'Neizdevās saglabāt. Pārbaudi internetu un mēģini vēlreiz.',
      codeSent: 'Nosūtījām 6 ciparu kodu uz {email}. Pārbaudi arī surogātpastu.', checkEmail: 'Konts izveidots. Ievadi kodu no e-pasta.',
      googleSoon: 'Google pieteikšanās mājaslapā vēl nav iestatīta. Pagaidām izmanto e-pastu un paroli.', of: 'no', placeTyped: 'vai ieraksti savu',
      locked: 'Slēgts', close: 'Aizvērt', mapStepNote: '' },
    ru: { loading: 'Загрузка…', title: 'Профиль', signedAs: 'Вы вошли как', admin: 'Панель админа', cover: 'Обложка профиля', noCover: 'Без обложки',
      appNote: 'Значки здесь считаются по твоим авто и записям. Все они видны в Гараже; добавлять и изменять — в приложении MYKARR.', garage: 'Гараж', cards: 'Карточки', shareBadge: 'Поделиться',
      getApp: 'Скачать приложение', loadErr: 'Не удалось загрузить профиль. Проверь интернет и попробуй ещё раз.', retry: 'Попробовать снова',
      photoErr: 'Не удалось прочитать картинку. Попробуй JPG или PNG.', saveErr: 'Не удалось сохранить. Проверь интернет и попробуй ещё раз.',
      codeSent: 'Мы отправили 6-значный код на {email}. Проверь и спам.', checkEmail: 'Аккаунт создан. Введи код из письма.',
      googleSoon: 'Вход через Google на сайте ещё не настроен. Пока используй e-mail и пароль.', of: 'из', placeTyped: 'или впиши своё',
      locked: 'Закрыто', close: 'Закрыть', mapStepNote: '' },
  };
  const fill = (s, p) => String(s).replace(/\{(\w+)\}/g, (m, k) => (p && p[k] != null ? p[k] : m));
  const T = (k, p) => fill((APPT[lang] && APPT[lang][k]) ?? APPT.en[k] ?? k, p);
  const w = (k, p) => fill(W[lang][k] ?? W.en[k] ?? k, p);
  const num = (n) => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const locale = () => ({ lv: 'lv-LV', en: 'en-GB', ru: 'ru-RU' }[lang]);

  document.addEventListener('click', (e) => {
    const b = e.target.closest('.langs button'); if (!b) return;
    lang = b.dataset.set; MK.store.set('lang', lang); document.documentElement.lang = lang;
    MK.applyShell(lang); render();
  });
  document.documentElement.lang = lang;

  const toast = (t) => { const e = $('toast'); e.textContent = t; e.style.display = 'block'; clearTimeout(e._t); e._t = setTimeout(() => (e.style.display = 'none'), 3500); };
  const modal = $('modal'), sheet = $('sheet');
  const openSheet = (html, wide) => { sheet.className = 'pf-sheet' + (wide ? ' wide' : ''); sheet.innerHTML = html; modal.classList.add('on'); sheet.scrollTop = 0; };
  const closeSheet = () => { modal.classList.remove('on'); sheet.innerHTML = ''; };
  modal.addEventListener('mousedown', (e) => { if (e.target === modal) closeSheet(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

  // =================================================================== AUTH
  let session = null, authMode = 'signin', authEmail = '', authMsg = '', authErr = '';
  const authError = (e) => {
    const m = String(e && (e.code || e.message) || e).toLowerCase();
    if (m.includes('invalid_credentials') || m.includes('invalid login')) return T('authErrorWrongLogin');
    if (m.includes('user_already_exists') || m.includes('already registered')) return T('authErrorAccountExists');
    if (m.includes('weak_password') || m.includes('weak')) return T('authErrorWeakPassword');
    if (m.includes('otp') || m.includes('token') || m.includes('expired')) return T('authErrorCode');
    if (m.includes('rate') || m.includes('too many') || m.includes('429')) return T('authErrorTooMany');
    if (m.includes('fetch') || m.includes('network')) return T('authErrorOffline');
    if (m.includes('provider is not enabled') || m.includes('unsupported provider')) return w('googleSoon');
    return String(e && e.message || e);
  };
  const okEmail = (v) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v);
  const G_ICON = '<svg viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

  function renderAuth() {
    const pw = (id, ph) => `<input type="password" id="${id}" autocomplete="${id === 'aPass' && authMode === 'signin' ? 'current-password' : 'new-password'}" placeholder="${esc(ph || '')}">`;
    let body = '';
    if (authMode === 'signin' || authMode === 'signup') {
      const up = authMode === 'signup';
      body = `<h1>${esc(up ? T('authSignUpTitle') : T('authSignInTitle'))}</h1><p class="pf-muted">${esc(T('profileCreateText'))}</p>
        <button class="pf-btn pf-google" id="aGoogle">${G_ICON}${esc(T('authContinueGoogle'))}</button>
        <div class="pf-or">${esc(T('authOr'))}</div>
        <form class="pf-f" id="aForm" novalidate>
          <label for="aEmail">${esc(T('authEmail'))}</label><input type="email" id="aEmail" autocomplete="email" value="${esc(authEmail)}">
          <label for="aPass">${esc(T('authPassword'))}</label>${pw('aPass', up ? T('authPasswordHint') : '')}
          ${up ? `<label for="aPass2">${esc(T('authConfirmPassword'))}</label>${pw('aPass2')}` : ''}
          <label style="display:flex;gap:8px;align-items:center;margin-top:10px;cursor:pointer"><input type="checkbox" id="aShow" style="width:auto"> ${esc(T('authShowPassword'))}</label>
          <div class="pf-err" id="aErr">${esc(authErr)}</div><div class="pf-ok">${esc(authMsg)}</div>
          <button class="pf-btn wide" id="aGo">${esc(up ? T('authSignUpTitle') : T('authSignInTitle'))}</button>
        </form>
        <div class="pf-row">${up ? '' : `<button class="pf-link" id="aForgot">${esc(T('authForgotPassword'))}</button>`}
          <button class="pf-link" id="aSwitch">${esc(up ? T('authHaveAccount') : T('authNoAccount'))}</button></div>
        ${up ? `<div class="pf-note">${linkPolicy(T('authPrivacyNote'))}</div>` : ''}`;
    } else if (authMode === 'verify' || authMode === 'resetCode') {
      const reset = authMode === 'resetCode';
      body = `<h1>${esc(reset ? T('newPasswordTitle') : T('verifyTitle'))}</h1><p class="pf-muted">${esc(T('verifyText', { email: authEmail }))}</p>
        <form class="pf-f" id="aForm" novalidate>
          <label for="aCode">${esc(T('verifyCodeLabel'))}</label><input type="text" id="aCode" inputmode="numeric" autocomplete="one-time-code" maxlength="8" style="font-size:22px;letter-spacing:6px;text-align:center">
          ${reset ? `<label for="aPass">${esc(T('authPassword'))}</label>${pw('aPass', T('authPasswordHint'))}` : ''}
          <div class="pf-err" id="aErr">${esc(authErr)}</div><div class="pf-ok">${esc(authMsg)}</div>
          <button class="pf-btn wide" id="aGo">${esc(reset ? T('newPasswordSave') : T('verifyButton'))}</button>
        </form>
        <div class="pf-row"><button class="pf-link" id="aBack">${esc(T('authBackToSignIn'))}</button><button class="pf-link" id="aResend">${esc(T('verifyResend'))}</button></div>`;
    } else if (authMode === 'reset') {
      body = `<h1>${esc(T('authResetTitle'))}</h1><p class="pf-muted">${esc(T('authResetText'))}</p>
        <form class="pf-f" id="aForm" novalidate><label for="aEmail">${esc(T('authEmail'))}</label><input type="email" id="aEmail" autocomplete="email" value="${esc(authEmail)}">
          <div class="pf-err" id="aErr">${esc(authErr)}</div><button class="pf-btn wide" id="aGo">${esc(T('authSendCode'))}</button></form>
        <div class="pf-row"><button class="pf-link" id="aBack">${esc(T('authBackToSignIn'))}</button></div>`;
    }
    app.innerHTML = `<div class="pf-auth"><div class="pf-card">${body}</div></div>`;
    const err = (m) => { authErr = m; $('aErr').textContent = m; };
    const busy = (b) => { $('aGo').disabled = b; };
    const go = $('aGo');
    if ($('aShow')) $('aShow').onchange = () => app.querySelectorAll('input[type=password],input[data-pw]').forEach((i) => { i.type = $('aShow').checked ? 'text' : 'password'; i.dataset.pw = 1; });
    if ($('aSwitch')) $('aSwitch').onclick = () => { authEmail = $('aEmail').value.trim(); authMode = authMode === 'signup' ? 'signin' : 'signup'; authErr = authMsg = ''; renderAuth(); };
    if ($('aForgot')) $('aForgot').onclick = () => { authEmail = $('aEmail').value.trim(); authMode = 'reset'; authErr = authMsg = ''; renderAuth(); };
    if ($('aBack')) $('aBack').onclick = () => { authMode = 'signin'; authErr = authMsg = ''; renderAuth(); };
    if ($('aGoogle')) $('aGoogle').onclick = async () => {
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: here } });
      if (error) err(authError(error));
    };
    if ($('aResend')) $('aResend').onclick = async () => {
      const { error } = authMode === 'verify' ? await sb.auth.resend({ type: 'signup', email: authEmail }) : await sb.auth.resetPasswordForEmail(authEmail);
      if (error) err(authError(error)); else { authErr = ''; authMsg = T('verifyCodeSent'); renderAuth(); }
    };
    $('aForm').onsubmit = async (e) => {
      e.preventDefault(); authMsg = '';
      if (authMode === 'signin' || authMode === 'signup') {
        const email = $('aEmail').value.trim(), pass = $('aPass').value;
        authEmail = email;
        if (!okEmail(email)) return err(T('authInvalidEmail'));
        if (authMode === 'signup') {
          if (pass.length < 8) return err(T('authPasswordTooShort'));
          if (pass !== $('aPass2').value) return err(T('authPasswordsDontMatch'));
        }
        busy(true);
        const { data, error } = authMode === 'signup'
          ? await sb.auth.signUp({ email, password: pass, options: { emailRedirectTo: here } })
          : await sb.auth.signInWithPassword({ email, password: pass });
        busy(false);
        if (error) {
          if (String(error.code || error.message).includes('email_not_confirmed')) {
            await sb.auth.resend({ type: 'signup', email }); authMode = 'verify'; authErr = ''; authMsg = w('codeSent', { email }); return renderAuth();
          }
          return err(authError(error));
        }
        if (authMode === 'signup' && !data.session) { authMode = 'verify'; authErr = ''; authMsg = w('checkEmail'); renderAuth(); }
      } else if (authMode === 'verify') {
        busy(true);
        const { error } = await sb.auth.verifyOtp({ type: 'email', email: authEmail, token: $('aCode').value.trim() });
        busy(false); if (error) err(authError(error));
      } else if (authMode === 'reset') {
        const email = $('aEmail').value.trim(); authEmail = email;
        if (!okEmail(email)) return err(email ? T('authInvalidEmail') : T('authEnterEmailFirst'));
        busy(true);
        const { error } = await sb.auth.resetPasswordForEmail(email);
        busy(false);
        if (error) return err(authError(error));
        authMode = 'resetCode'; authErr = ''; authMsg = w('codeSent', { email }); renderAuth();
      } else if (authMode === 'resetCode') {
        const pass = $('aPass').value;
        if (pass.length < 8) return err(T('authPasswordTooShort'));
        busy(true);
        const { error } = await sb.auth.verifyOtp({ type: 'recovery', email: authEmail, token: $('aCode').value.trim() });
        if (error) { busy(false); return err(authError(error)); }
        const r = await sb.auth.updateUser({ password: pass });
        busy(false);
        if (r.error) return err(authError(r.error));
        toast(T('passwordChanged'));
      }
    };
  }
  const linkPolicy = (t) => esc(t)
    .replace(/(terms of service|lietošanas noteikum\S*|условия\S* использования|условиями использования)/i, '<a href="terms">$1</a>')
    .replace(/(privacy policy|privātuma politik\S*|политик\S* конфиденциальности)/i, '<a href="privacy">$1</a>');

  // ============================================================ AGE CHECK
  let ageLater = false;
  const birthDate = () => session && session.user.user_metadata && session.user.user_metadata.birth_date;
  function renderAge(tooYoung) {
    app.innerHTML = `<div class="pf-auth"><div class="pf-card">${tooYoung
      ? `<h1>${esc(T('ageTooYoungTitle'))}</h1><p>${esc(T('ageTooYoungText'))}</p>
         <a class="pf-btn wide" href="delete-account">${esc(T('ageDeleteAccount'))}</a>
         <div class="pf-row"><button class="pf-link" id="ageBack">${esc(T('ageWrongDate'))}</button><button class="pf-link" id="ageOut">${esc(T('signOut'))}</button></div>`
      : `<h1>${esc(T('ageTitle'))}</h1><p class="pf-muted">${esc(T('ageText'))}</p>
         <form class="pf-f" id="ageForm" novalidate><label for="ageD">${esc(T('ageFieldLabel'))}</label>
         <input type="text" id="ageD" inputmode="numeric" placeholder="${esc(T('ageFieldHint'))}" maxlength="10" autofocus>
         <div class="pf-err" id="ageErr"></div><button class="pf-btn wide">${esc(T('save'))}</button></form>
         <div class="pf-row"><button class="pf-link" id="ageLater">${esc(T('ageLater'))}</button></div>`}</div></div>`;
    if (tooYoung) {
      $('ageBack').onclick = () => renderAge(false);
      $('ageOut').onclick = () => sb.auth.signOut();
      return;
    }
    $('ageLater').onclick = () => { ageLater = true; render(); };
    $('ageD').oninput = (e) => { // 24051995 → 24.05.1995
      const d = e.target.value.replace(/\D/g, '').slice(0, 8);
      e.target.value = d.length > 4 ? d.slice(0, 2) + '.' + d.slice(2, 4) + '.' + d.slice(4) : d.length > 2 ? d.slice(0, 2) + '.' + d.slice(2) : d;
    };
    $('ageForm').onsubmit = async (e) => {
      e.preventDefault();
      const m = $('ageD').value.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
      const born = m && new Date(+m[3], +m[2] - 1, +m[1]);
      const now = new Date();
      if (!born || born.getDate() !== +m[1] || born.getFullYear() < 1900 || born > now) { $('ageErr').textContent = T('ageInvalid'); return; }
      let age = now.getFullYear() - born.getFullYear();
      if (now.getMonth() < born.getMonth() || (now.getMonth() === born.getMonth() && now.getDate() < born.getDate())) age--;
      if (age < 18) { renderAge(true); return; }
      const text = m[3] + '-' + String(+m[2]).padStart(2, '0') + '-' + String(+m[1]).padStart(2, '0');
      const { error } = await sb.auth.updateUser({ data: { birth_date: text } });
      if (error) { $('ageErr').textContent = T('ageOffline'); return; }
    };
  }

  // ============================================================== PROFILE
  let P = null; // everything loaded for the signed-in user
  const parse = (v) => { if (v == null) return null; if (typeof v === 'object') return v; try { return JSON.parse(v); } catch (_) { return null; } };
  const date = (s) => { if (!s) return null; const d = new Date(s); return isNaN(d) ? null : d; };
  const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

  async function selectAll(table, cols, filter) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      let q = sb.from(table).select(cols).range(from, from + 999);
      if (filter) q = filter(q);
      const { data, error } = await q;
      if (error) throw error;
      out.push(...data);
      if (data.length < 1000) return out;
    }
  }
  const rpcRows = async (name) => { const { data, error } = await sb.rpc(name); if (error) throw error; return Array.isArray(data) ? data : data == null ? [] : [data]; };
  const safe = (p, dflt) => p.catch(() => dflt);

  async function load() {
    const user = session.user, uid = user.id;
    const [profRes, role, carRows, scout, people, ratings, suggestions, stations, points, gameEvents, gs, special] = await Promise.all([
      sb.from('profiles').select('nickname,bio,country,city,avatar_file,header').eq('id', uid).maybeSingle(),
      safe(sb.rpc('my_role').then((r) => r.data || 'member'), 'member'),
      selectAll('cars', 'id,data,owner_id'),
      safe(rpcRows('my_scout_stats').then((r) => r[0] || {}), {}),
      safe(rpcRows('my_people_stats').then((r) => r[0] || {}), {}),
      safe(rpcRows('my_place_ratings'), []),
      safe(rpcRows('my_place_suggestions'), []),
      safe(fetch('data/fuel_stations_lv.json').then((r) => r.json()), []),
      safe(sb.rpc('my_scout_points').then((r) => (r.error ? null : r.data)), null),
      safe(rpcRows('active_game_events'), []),
      // badge numbers, covers and level rewards the owner set (supabase/game_rewards.sql); {} = built-in
      safe(sb.rpc('game_settings').then((r) => (r.error ? {} : r.data || {})), {}),
      safe(rpcRows('my_special_badges'), []),
    ]);
    if (profRes.error) throw profRes.error;
    const cars = carRows.map((r) => { const d = parse(r.data) || {}; return { ...d, id: String(d.id ?? r.id), _rowId: String(r.id), _owner: r.owner_id || null }; });
    const ids = carRows.map((r) => String(r.id)).concat(cars.map((c) => c.id)).filter((v, i, a) => a.indexOf(v) === i);
    const items = ids.length ? await selectAll('car_items', 'id,car_id,kind,data,created_by', (q) => q.in('car_id', ids)) : [];
    const row = profRes.data;
    const meta = user.user_metadata || {};
    const email = user.email || '';
    const profile = {
      saved: !!row,
      nickname: (row && row.nickname) || meta.full_name || meta.name || (email.includes('@') ? email.split('@')[0] : 'MYKARR driver'),
      bio: (row && row.bio) || '', country: (row && row.country) || '', city: (row && row.city) || '',
      avatar_file: (row && row.avatar_file) || null, header: (row && row.header) || null,
    };
    GS = gs || {};
    P = { user, profile, role, cars, items, scout, people, ratings, suggestions, points, gameEvents, special, stations: new Map(stations.map((s) => [s.id, s])) };
    P.ach = compute(P);
    P.avatarUrl = await fileUrl(profile.avatar_file);
    P.coverUrl = coverUrl(profile.header) || await fileUrl(headerFile(profile.header));
  }
  async function fileUrl(name) {
    if (!name) return null;
    const { data } = await sb.storage.from('avatars').createSignedUrl(P ? P.user.id + '/' + name : session.user.id + '/' + name, 3600);
    return data && data.signedUrl || null;
  }

  // ---- covers (lib/services/profile_service.dart)
  const COVER_GROUPS = { speed: ['speed_0', 'speed_50', 'speed_100', 'speed_200', 'speed_250', 'odometer'], fuel: ['fuel_empty', 'fuel_quarter', 'fuel_half', 'fuel_full', 'price'],
    engine: ['revs_low', 'revs_high', 'coolant', 'volts', 'boost', 'eco'], people: ['co_pilot', 'duo', 'handover', 'plus_one', 'on_air', 'convoy'], special: ['on_time', 'stars'],
    secret: ['compass', 'winter', 'christmas', 'new_year', 'jani', 'speed_demon'] };
  const PRESETS = Object.values(COVER_GROUPS).flat();
  const RENAMED = { speedometer: 'speed_200', speed: 'speed_200', racing_stripes: 'revs_high', carbon_stripes: 'revs_high', race_track: 'revs_high', carbon: 'revs_low' };
  const presetName = (h) => { if (!h || !h.startsWith('preset:')) return null; let n = h.slice(7); n = RENAMED[n] || n; return PRESETS.includes(n) ? n : 'speed_100'; };
  const coverUrl = (h) => { const n = presetName(h); return n ? 'img/headers/' + n + '.jpg' : null; };
  const headerFile = (h) => (h && !h.startsWith('preset:') ? h : null);
  const COVER_TITLE = { speed_0: 'coverSpeed0', speed_50: 'coverSpeed50', speed_100: 'coverSpeed100', speed_200: 'coverSpeed200', speed_250: 'coverSpeed250', fuel_empty: 'coverFuelEmpty',
    fuel_quarter: 'coverFuelQuarter', fuel_half: 'coverFuelHalf', fuel_full: 'coverFuelFull', revs_low: 'coverRevsLow', revs_high: 'coverRevsHigh', coolant: 'coverCoolant', on_time: 'coverOnTime',
    eco: 'coverEco', price: 'coverPrice', stars: 'coverStars', volts: 'coverVolts', co_pilot: 'coverCoPilot', duo: 'coverDuo', handover: 'coverHandover', plus_one: 'coverPlusOne', on_air: 'coverOnAir',
    convoy: 'coverConvoy', boost: 'coverBoost', odometer: 'coverOdometer', compass: 'coverCompass', winter: 'coverWinter', christmas: 'coverChristmas', new_year: 'coverNewYear', jani: 'coverJani',
    speed_demon: 'coverSpeedDemon' };
  const GROUP_TITLE = { speed: 'coverGroupSpeed', fuel: 'coverGroupFuel', engine: 'coverGroupEngine', people: 'coverGroupPeople', special: 'coverGroupSpecial', secret: 'coverGroupSecret' };

  // ---- badges (lib/services/achievements.dart)
  const B = {
    profileComplete: ['garage', '🪪', 'badgeProfileComplete', 'badgeProfileCompleteText'], readyToRoll: ['garage', '🚀', 'bReadyToRoll', 'bReadyToRollText'],
    garage: ['garage', '🏠', 'bGarage', 'bGarageText'], fillUps: ['fuel', '⛽', 'bFillUps', 'bFillUpsText'], stations: ['fuel', '🧭', 'bStations', 'bStationsText'],
    services: ['care', '🔧', 'bServices', 'bServicesText'], onTime: ['care', '⏰', 'bOnTime', 'bOnTimeText'], paperwork: ['care', '🧾', 'bPaperwork', 'bPaperworkText'],
    km: ['road', '🛣️', 'bKm', 'bKmText'], cleanRecord: ['road', '✅', 'bClean', 'bCleanText'], mods: ['builds', '🛠️', 'bMods', 'bModsText'],
    beforeAfter: ['builds', '🔁', 'badgeBeforeAfter', 'bBeforeAfterText'], stationsPriced: ['scout', '🔎', 'badgePriceHunter', 'bStationsPricedText'],
    pioneer: ['scout', '🚩', 'badgePioneer', 'bPioneerText'], confirmsGiven: ['scout', '👍', 'badgeFactChecker', 'bConfirmsGivenText'],
    confirmedByOthers: ['scout', '🛡️', 'bConfirmedByOthers', 'bConfirmedByOthersText'], placesRated: ['scout', '⭐', 'badgeCritic', 'bPlacesRatedText'],
    activeDays: ['scout', '📅', 'badgeRegular', 'bActiveDaysText'], cartographer: ['scout', '📍', 'bCartographer', 'bCartographerText'],
    coPilot: ['people', '👥', 'bCoPilot', 'bCoPilotText'], handover: ['people', '🔑', 'bHandover', 'bHandoverText'], ambassador: ['people', '📣', 'bAmbassador', 'bAmbassadorText'],
    joinedWithFriend: ['people', '🤝', 'bJoinedWithFriend', 'bJoinedWithFriendText'],
    crew: ['team', '🫂', 'bCrew', 'bCrewText'], tagTeam: ['team', '⛽', 'bTagTeam', 'bTagTeamText'], pitCrew: ['team', '🔧', 'bPitCrew', 'bPitCrewText'],
    janiFillUp: ['secret', '🌼', 'bJani', 'bJaniText'],
    christmasRun: ['secret', '🎄', 'bChristmas', 'bChristmasText'], newYearFillUp: ['secret', '🎆', 'bNewYear', 'bNewYearText'],
    winterReady: ['secret', '❄️', 'bWinter', 'bWinterText'], acrossLatvia: ['secret', '🗺️', 'bAcross', 'bAcrossText'], speedDemon: ['secret', '⚡', 'badgeSpeedDemon', 'bSpeedDemonText'],
    roadTrip: ['secret', '🛣', 'bRoadTrip', 'bRoadTripText'],
  };
  const CATS = ['garage', 'fuel', 'care', 'road', 'builds', 'scout', 'people', 'team', 'secret'];
  const CAT_TITLE = { garage: 'badgeCatGarage', fuel: 'badgeCatFuel', care: 'badgeCatCare', road: 'badgeCatRoad', builds: 'badgeCatBuilds', scout: 'badgeCatScout', people: 'bCatPeople', team: 'bCatTeam', secret: 'bCatSecret' };
  const LEVEL_COLORS = ['#CD7F32', '#B8C2CC', '#F2C230', '#7FD1E6', '#B98CFF'];
  const COVER_UNLOCKS = { speed_100: ['fillUps', 2], fuel_half: ['fillUps', 3], speed_200: ['km', 3], fuel_full: ['fillUps', 4], speed_250: ['km', 4], coolant: ['services', 2],
    on_time: ['onTime', 1], eco: ['cleanRecord', 1], boost: ['mods', 2], price: ['stationsPriced', 2], stars: ['placesRated', 1], volts: ['activeDays', 2], co_pilot: ['coPilot', 1], duo: ['crew', 1],
    handover: ['handover', 1], plus_one: ['joinedWithFriend', 1], on_air: ['ambassador', 1], convoy: ['ambassador', 3], odometer: ['km', 5], compass: ['acrossLatvia', 1],
    winter: ['winterReady', 1], christmas: ['christmasRun', 1], new_year: ['newYearFillUp', 1], jani: ['janiFillUp', 1], speed_demon: ['speedDemon', 1] };
  const SECRET_COVERS = ['compass', 'winter', 'christmas', 'new_year', 'jani', 'speed_demon'];
  const SEASONAL = ['winter', 'christmas', 'new_year', 'jani'];
  const COVER_COUNTS = { fuel_quarter: ['fillUps', 25] };
  // The owner's settings (game_settings()) over the built-in rules, like Achievements.unlockFor / countFor in the app.
  let GS = {};
  const unlockFor = (c) => { const x = (GS.covers || {})[c]; if (x) return x.free || !x.badge || x.count != null || !B[x.badge] ? null : [x.badge, x.level || 1]; return COVER_UNLOCKS[c] || null; };
  const countFor = (c) => { const x = (GS.covers || {})[c]; if (x) return !x.free && x.badge && B[x.badge] && x.count != null ? [x.badge, x.count] : null; return COVER_COUNTS[c] || null; };
  const scansAt = (lv) => Math.max(0, ...Object.entries(GS.rewards || {}).filter(([k]) => +k <= lv).map(([, v]) => +v || 0));

  function region(lat, lon) {
    const R = 6371000, r = Math.PI / 180, dl = (56.9496 - lat) * r, dn = (24.1052 - lon) * r;
    const m = 2 * R * Math.asin(Math.sqrt(Math.sin(dl / 2) ** 2 + Math.cos(lat * r) * Math.cos(56.9496 * r) * Math.sin(dn / 2) ** 2));
    if (m <= 30000) return 'vidzeme';
    if (lon < 22.7 || (lon < 23.4 && lat > 56.8)) return 'kurzeme';
    if (lon > 26.2 || (lon > 25.4 && lat < 56.45)) return 'latgale';
    if (lat < 56.75) return 'zemgale';
    return 'vidzeme';
  }
  const addMonths = (d, n) => { const m = d.getMonth() + n, y = d.getFullYear() + Math.floor(m / 12), mm = ((m % 12) + 12) % 12; const last = new Date(y, mm + 1, 0).getDate(); return new Date(y, mm, Math.min(d.getDate(), last)); };

  // Litres (kWh) per 100 km from fill-ups: same as FuelStats.of in the app and fuelStats() in garage.js.
  function consumption(fills) {
    const wo = fills.map((e) => ({ amount: +e.amount || 0, odometer: e.odometer == null ? null : +e.odometer, fullTank: e.fullTank !== false, est: !!e.odometerEstimated, d: date(e.date) }))
      .filter((e) => e.odometer != null).sort((a, b) => a.odometer - b.odometer || a.d - b.d);
    let lastFull = null, since = 0, mf = 0, md = 0;
    for (const e of wo) {
      if (lastFull == null) { if (e.fullTank) lastFull = e.odometer; continue; }
      since += e.amount;
      if (e.fullTank) { const dist = e.odometer - lastFull; if (dist > 0) { mf += since; md += dist; } lastFull = e.odometer; since = 0; }
    }
    let cons = md > 0 && mf > 0 ? mf / md * 100 : null, est = false;
    if (cons != null && wo.some((e) => e.est)) est = true;
    if (cons == null && wo.length >= 5) { const dist = wo[wo.length - 1].odometer - wo[0].odometer; if (dist >= 1500) { const used = wo.slice(1).reduce((x, e) => x + e.amount, 0); if (used > 0) { cons = used / dist * 100; est = true; } } }
    return { cons, est };
  }

  function compute(D) {
    const now = new Date();
    // Badges count only what this person did (2026-12-28, same rule as the app's Achievements.load): records they
    // added (created_by), or records with no author in their own cars. Cars shared with them count only for Co-pilot.
    const me = D.user.id;
    const ownerOf = new Map(); D.cars.forEach((c) => { ownerOf.set(c.id, c._owner); ownerOf.set(c._rowId, c._owner); });
    const ownCar = (id) => { const o = ownerOf.get(String(id)); return !o || o === me; };
    const ownCars = D.cars.filter((c) => ownCar(c.id));
    const byCar = new Map();
    for (const it of D.items) {
      // mileage: every reading of their own cars (km driven); other kinds: only their own records
      if (it.kind === 'mileage' ? !ownCar(it.car_id) : !(it.created_by === me || (!it.created_by && ownCar(it.car_id)))) continue;
      const d = parse(it.data); if (!d) continue;
      const k = String(it.car_id);
      if (!byCar.has(k)) byCar.set(k, { fuel: [], service: [], reminder: [], mileage: [], ticket: [], modification: [] });
      const list = byCar.get(k)[it.kind]; if (list) list.push(d);
    }
    let km = 0, spent = 0, onTime = 0, speeding = 0, attachments = 0, beforeAfter = false;
    let jani = false, christmas = false, newYear = false, winter = false, firstData = null;
    const fillDates = [], serviceDates = [], ticketDates = [], installDates = [];
    const stations = new Set(), regions = new Set(), live = new Set();
    const seen = (d) => { if (d && (!firstData || d < firstData)) firstData = d; };
    const addedIn = (a, from, until) => a && a >= from && a < until;
    for (const car of D.cars) {
      const own = ownCar(car.id);
      if (own) seen(date(car.ownedSince));
      const c = byCar.get(car.id) || { fuel: [], service: [], reminder: [], mileage: [], ticket: [], modification: [] };
      const kms = c.mileage.map((m) => ({ km: +m.km || 0, d: date(m.date) })).sort((a, b) => a.km - b.km || a.d - b.d);
      if (own && kms.length > 1) km += kms[kms.length - 1].km - kms[0].km;
      if (kms.length) seen(kms[0].d);
      for (const f of c.fuel) {
        const d = date(f.date); if (!d) continue;
        fillDates.push(d); spent += +f.cost || 0; attachments += (f.photoFiles || []).length;
        if ((f.station || '').trim()) stations.add(fold(f.station));
        const st = D.stations.get(f.stationId); if (st) regions.add(region(st.lat, st.lon));
        const y = d.getFullYear(), mo = d.getMonth() + 1, day = d.getDate(), added = date(f.addedAt);
        if (mo === 6 && (day === 23 || day === 24)) { jani = true; if (addedIn(added, new Date(y, 5, 23), new Date(y, 5, 25, 6))) live.add('janiFillUp'); }
        if (mo === 12 && day >= 24 && day <= 26) { christmas = true; if (addedIn(added, new Date(y, 11, 24), new Date(y, 11, 27, 6))) live.add('christmasRun'); }
        const eve = mo === 12 && day === 31, nyd = mo === 1 && day === 1;
        if (eve || nyd) { newYear = true; const ey = eve ? y : y - 1; if (addedIn(added, new Date(ey, 11, 31), new Date(ey + 1, 0, 2, 6))) live.add('newYearFillUp'); }
        seen(d);
      }
      for (const s of c.service) {
        const d = date(s.date); if (!d) continue;
        serviceDates.push(d); spent += +s.cost || 0; attachments += (s.photoFiles || []).length;
        const season = s.details && s.details.tireSeason;
        if (s.category === 'Tires' && (season === 'winter' || season === 'studded') && (d.getMonth() === 9 || d.getMonth() === 10)) {
          winter = true; const y = d.getFullYear();
          if (addedIn(date(s.addedAt), new Date(y, 9, 1), new Date(y, 11, 1, 6))) live.add('winterReady');
        }
        seen(d);
      }
      for (const r of c.reminder) {
        if (r.intervalMonths == null && r.intervalKm == null) continue;
        const done = c.service.filter((s) => s.reminderId && s.reminderId === r.id).map((s) => ({ d: date(s.date), km: +s.mileage || 0 })).filter((s) => s.d).sort((a, b) => a.d - b.d);
        done.forEach((s, i) => {
          if (i === 0) { const due = date(r.firstDueDate); if (due && s.d <= due) onTime++; return; }
          const prev = done[i - 1];
          const inTime = r.intervalMonths == null || s.d <= addMonths(prev.d, r.intervalMonths);
          const inKm = r.intervalKm == null || s.km <= prev.km + r.intervalKm;
          if (inTime && inKm) onTime++;
        });
      }
      for (const t of c.ticket) {
        const d = date(t.date);
        if (t.status === 'paid' || t.status === 'unpaid') spent += +t.amount || 0;
        attachments += (t.photoFiles || []).length;
        if (t.status !== 'cancelled' && d) ticketDates.push(d);
        if (t.type === 'speeding') speeding++;
        seen(d);
      }
      for (const m of c.modification) {
        if (m.status === 'installed') installDates.push(date(m.date) || now);
        if ((m.photoFiles || []).length && (m.beforePhotoFiles || []).length) beforeAfter = true;
      }
    }
    // Profile stats are about the CARS (2026-12-30, like the app's LifetimeStats.perCar): every car, everyone's records.
    // Team badges: me and one other person on the same car, each doing their part; the best pair wins.
    const perCar = [];
    let crew = 0, tagTeam = 0, pitCrew = 0, roadTrip = false;
    const mineItem = (it) => it.created_by === me || (!it.created_by && ownCar(it.car_id));
    const wk = (d) => { const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)); return m.toDateString(); };
    const mo = (d) => d.getFullYear() + '-' + d.getMonth(), dy = (d) => d.toDateString();
    for (const car of D.cars) {
      const items = D.items.filter((it) => String(it.car_id) === car.id).map((it) => ({ ...it, d: parse(it.data) })).filter((it) => it.d);
      const kind = (k) => items.filter((it) => it.kind === k);
      const kms = kind('mileage').map((it) => +it.d.km || 0).sort((a, b) => a - b);
      let cSpent = 0;
      kind('fuel').forEach((it) => { cSpent += +it.d.cost || 0; });
      kind('service').forEach((it) => { cSpent += +it.d.cost || 0; });
      kind('ticket').forEach((it) => { if (it.d.status === 'paid' || it.d.status === 'unpaid') cSpent += +it.d.amount || 0; });
      const others = new Set(items.map((it) => it.created_by).filter((a) => a && a !== me));
      const fs = consumption(kind('fuel').map((it) => it.d));
      const cKm = kms.length > 1 ? kms[kms.length - 1] - kms[0] : 0;
      perCar.push({ id: car.id, name: car.nickname || [car.make, car.model].filter(Boolean).join(' ') || '?', shared: !ownCar(car.id) || others.size > 0,
        cons: fs.cons, est: fs.est, electric: car.fuel === 'electric', costPer100: cKm > 0 ? cSpent / cKm * 100 : null,
        stats: { km: cKm, fillUps: kind('fuel').length, services: kind('service').length, spent: cSpent, cars: 1 } });
      const myFills = kind('fuel').filter(mineItem).map((it) => ({ d: date(it.d.date), at: it.d.stationId || fold(it.d.station || '') })).filter((x) => x.d);
      const myServMonths = new Set(kind('service').filter(mineItem).map((it) => date(it.d.date)).filter(Boolean).map(mo));
      const mineCount = items.filter((it) => it.kind !== 'mileage' && mineItem(it)).length;
      for (const o of others) {
        const theirs = (it) => it.created_by === o;
        crew = Math.max(crew, Math.min(mineCount, items.filter((it) => it.kind !== 'mileage' && theirs(it)).length));
        const their = kind('fuel').filter(theirs).map((it) => ({ d: date(it.d.date), at: it.d.stationId || fold(it.d.station || '') })).filter((x) => x.d);
        const myW = new Set(myFills.map((x) => wk(x.d)));
        tagTeam = Math.max(tagTeam, new Set(their.map((x) => wk(x.d)).filter((x) => myW.has(x))).size);
        const theirServMonths = new Set(kind('service').filter(theirs).map((it) => date(it.d.date)).filter(Boolean).map(mo));
        const pit = new Set([...their.map((x) => mo(x.d)).filter((m) => myServMonths.has(m)), ...myFills.map((x) => mo(x.d)).filter((m) => theirServMonths.has(m))]);
        pitCrew = Math.max(pitCrew, pit.size);
        if (myFills.some((a) => their.some((b) => dy(a.d) === dy(b.d) && a.at && b.at && a.at !== b.at))) roadTrip = true;
      }
    }
    ticketDates.sort((a, b) => a - b);
    const cleanSince = ticketDates.length ? ticketDates[ticketDates.length - 1] : firstData;
    const cleanDays = cleanSince ? Math.max(0, Math.min(1095, Math.floor((now - cleanSince) / 864e5))) : 0;
    const pr = D.profile;
    const quest = { photo: !!pr.avatar_file, nickname: pr.saved && !!pr.nickname.trim(), location: !!(pr.city.trim() || pr.country.trim()),
      bio: !!pr.bio.trim(), firstCar: D.cars.length > 0, carPhoto: D.cars.some((c) => c.photoFile) };
    const anyKind = (k) => [...byCar.values()].some((c) => c[k].length);
    const pe = D.people || {}, s = D.scout || {};
    // Getting started on the app's Home (the "map opened" step is only known on the phone; counted as done here).
    const steps = [D.cars.length > 0, anyKind('fuel'), anyKind('reminder'), true, true, (pe.invited_joined || 0) > 0 || (pe.shared_cars || 0) > 0];
    const approved = (D.suggestions || []).filter((x) => x.status === 'approved').length;
    const prog = {
      profileComplete: [Object.values(quest).filter(Boolean).length, [6]], readyToRoll: [steps.filter(Boolean).length, [6]], garage: [ownCars.length, [1, 3, 5]],
      fillUps: [fillDates.length, [1, 10, 50, 100, 250], fillDates], stations: [stations.size, [5, 15, 40, 100]], services: [serviceDates.length, [1, 10, 25, 50], serviceDates],
      onTime: [onTime, [3, 10, 25]], paperwork: [attachments, [10, 50, 150]], km: [km, [1000, 10000, 50000, 100000, 250000]], cleanRecord: [cleanDays, [365, 730, 1095]],
      mods: [installDates.length, [1, 5, 15], installDates], beforeAfter: [beforeAfter ? 1 : 0, [1]], stationsPriced: [s.stations || 0, [1, 10, 50, 150]],
      pioneer: [s.pioneers || 0, [1, 10, 25]], confirmsGiven: [s.confirmations_given || 0, [10, 50, 200]], confirmedByOthers: [s.confirmations_received || 0, [10, 50, 200]],
      placesRated: [(D.ratings || []).length, [10, 50, 150]], activeDays: [s.active_days || 0, [7, 30, 100]], cartographer: [approved, [1, 5, 20]],
      coPilot: [pe.shared_cars || 0, [1]], handover: [pe.handovers || 0, [1]], ambassador: [pe.invited_joined || 0, [1, 3, 10]], joinedWithFriend: [pe.was_referred ? 1 : 0, [1]],
      crew: [crew, [1, 10, 50]], tagTeam: [tagTeam, [4, 12, 52]], pitCrew: [pitCrew, [1, 6, 12]], roadTrip: [roadTrip ? 1 : 0, [1]],
      janiFillUp: [jani ? 1 : 0, [1]], christmasRun: [christmas ? 1 : 0, [1]], newYearFillUp: [newYear ? 1 : 0, [1]], winterReady: [winter ? 1 : 0, [1]],
      acrossLatvia: [regions.size, [4]], speedDemon: [speeding, [3]],
    };
    const all = Object.keys(B).map((id) => {
      const [progress, builtIn, dates] = prog[id];
      const set = (GS.badges || {})[id], levels = set && Array.isArray(set.levels) && set.levels.length ? set.levels : builtIn;
      const level = levels.filter((n) => progress >= n).length;
      const b = { id, cat: B[id][0], icon: B[id][1], progress, levels, level, earned: level > 0, maxed: level === levels.length, single: levels.length === 1 };
      b.hidden = b.cat === 'secret' && !b.earned;
      b.target = b.maxed ? levels[levels.length - 1] : levels[level];
      b.fraction = b.maxed ? 1 : Math.max(0, Math.min(1, progress / b.target));
      b.color = b.single ? LEVEL_COLORS[2] : LEVEL_COLORS[Math.max(0, Math.min(4, level - 1))];
      if (b.earned && dates && dates.length >= levels[level - 1]) b.earnedOn = [...dates].sort((a, c) => a - c)[levels[level - 1] - 1];
      return b;
    });
    const by = Object.fromEntries(all.map((b) => [b.id, b]));
    const badges = all.filter((b) => !((GS.badges || {})[b.id] || {}).off);
    const trusted = !!s.trusted;
    const coverUnlocked = (c) => {
      if (c === 'revs_high') return trusted;
      const cnt = countFor(c); if (cnt) return by[cnt[0]].progress >= cnt[1];
      const need = unlockFor(c); if (!need) return true;
      if (SEASONAL.includes(c)) return live.has(need[0]);
      return by[need[0]].level >= need[1];
    };
    const showcase = badges.filter((b) => b.earned).sort((a, b) => b.level - a.level || (a.cat === 'secret' ? -1 : b.cat === 'secret' ? 1 : b.fraction - a.fraction)).slice(0, 3);
    const nextGoal = badges.filter((b) => !b.maxed && b.cat !== 'secret').sort((a, b) => b.fraction - a.fraction)[0] || null;
    return { badges, by, quest, trusted, live, coverUnlocked, showcase, nextGoal,
      stats: { km: perCar.reduce((a, c) => a + c.stats.km, 0), fillUps: perCar.reduce((a, c) => a + c.stats.fillUps, 0),
        services: perCar.reduce((a, c) => a + c.stats.services, 0), spent: perCar.reduce((a, c) => a + c.stats.spent, 0), cars: D.cars.length,
        perCar: perCar.length > 1 ? perCar : [] } };
  }

  const badgeTitle = (b) => (b.hidden ? T('bSecret') : T(B[b.id][2]));
  const badgeText = (b) => (b.hidden ? T('bSecretText') : T(B[b.id][3], { n: b.id === 'km' ? num(b.target) : b.target }));
  const medal = (b, big) => `<div class="pf-medal ${b.earned ? 'on' : 'off'}${big ? ' big' : ''}" style="--mc:${b.earned ? b.color : 'var(--line)'}">${b.hidden ? '❔' : b.icon}${b.earned && !b.single ? `<span class="lv">${b.level}</span>` : ''}</div>`;
  const coverLockText = (c) => {
    const A = P.ach;
    if (A.coverUnlocked(c)) return null;
    if (c === 'revs_high') return T('coverLockedTrusted');
    const cnt = countFor(c);
    if (cnt) return cnt[0] === 'fillUps' ? T('coverLockedFillUps', { count: cnt[1] }) : `🔒 ${T(B[cnt[0]][2])} · ${num(cnt[1])}`;
    const need = unlockFor(c); if (!need) return null;
    if (SEASONAL.includes(c)) return A.by[need[0]].earned ? T('coverLockedLive') : T('coverLockedSecretLive');
    if (SECRET_COVERS.includes(c)) return T('coverLockedSecret');
    return T('coverLocked', { level: need[1], badge: T(B[need[0]][2]) });
  };
  const countryOf = (code) => (PLACES.countries.find((c) => c[0] === code) || null);
  const countryName = (c) => (c ? c[{ en: 2, lv: 3, ru: 4 }[lang]] : '');
  function locationText(pr) {
    const c = countryOf(pr.country);
    return [pr.city, c ? countryName(c) : pr.country].filter((x) => (x || '').trim()).join(', ');
  }

  // ---- scout points (supabase/scout_points.sql: my_scout_points)
  const PT = {
    lv: { title: 'Skauta punkti', week: 'šonedēļ', month: 'šomēnes', total: 'kopā', toNext: 'Vēl {n} punkti līdz līmenim „{lvl}”', max: 'Augstākais līmenis!',
      levels: ['Iesācējs', 'Skauts', 'Takas meklētājs', 'Navigators', 'Ceļa kapteinis', 'Leģenda'],
      kinds: { price: 'Apstiprinātas cenas', pioneer: 'Pirmā cena stacijā', confirm: 'Tavi 👍', thanked: '👍 tavām cenām', rating: 'Novērtētas vietas', place: 'Pievienotas vietas', fix: 'Labojumi kartē', bonus: 'Bonuss no MYKARR' },
      recent: 'Pēdējie punkti', byKind: 'Par ko', how: 'Kā nopelnīt', none: 'Vēl nav punktu. Ziņo vai apstiprini degvielas cenu MYKARR lietotnē, vai novērtē vietu kartē.',
      rules: [['+10', 'cena, ko apstiprina cits braucējs, 👍 vai ķēdes cena'], ['+15', 'papildus, ja tā ir pirmā cena stacijā 14 dienās'], ['+5', 'tavs 👍 cita braucēja cenai'], ['+2', '👍, ko citi dod tavai cenai'], ['+2', 'novērtēta vieta'], ['+25', 'apstiprināta jauna vieta'], ['+10', 'apstiprināts labojums']],
      note: 'Neapstiprinātas un apstrīdētas cenas punktus nedod. Viena cena dienā par staciju un degvielu.', map: 'Uz karti', levelsT: 'Līmeņi', from: 'no {n} punktiem', here: 'Tu esi šeit', toGo: 'vēl {n}', all: 'Visi pēdējie punkti', info: 'Līmeņi un kā nopelnīt', fills: ['uzpilde', 'uzpildes'] },
    en: { title: 'Scout points', week: 'this week', month: 'this month', total: 'total', toNext: '{n} more points to “{lvl}”', max: 'Top level!',
      levels: ['Rookie', 'Scout', 'Pathfinder', 'Navigator', 'Road captain', 'Legend'],
      kinds: { price: 'Confirmed prices', pioneer: 'First price at a station', confirm: 'Your 👍', thanked: '👍 on your prices', rating: 'Places rated', place: 'Places added', fix: 'Map fixes', bonus: 'Bonus from MYKARR' },
      recent: 'Latest points', byKind: 'Where they came from', how: 'How to earn', none: 'No points yet. Report or confirm a fuel price in the MYKARR app, or rate a place on the map.',
      rules: [['+10', 'a price backed by another driver, a 👍 or the chain\'s price'], ['+15', 'extra when it\'s the first price at a station in 14 days'], ['+5', 'your 👍 on someone\'s price'], ['+2', 'a 👍 others give your price'], ['+2', 'a place rated'], ['+25', 'a new place approved'], ['+10', 'a fix approved']],
      note: 'Unconfirmed and contradicted prices give no points. One price a day per station and fuel.', map: 'Open map', levelsT: 'Levels', from: 'from {n} points', here: 'You are here', toGo: '{n} to go', all: 'All recent points', info: 'Levels and how to earn', fills: ['fill-up', 'fill-ups'] },
    ru: { title: 'Очки скаута', week: 'на этой неделе', month: 'в этом месяце', total: 'всего', toNext: 'Ещё {n} очков до уровня «{lvl}»', max: 'Высший уровень!',
      levels: ['Новичок', 'Скаут', 'Следопыт', 'Штурман', 'Капитан дороги', 'Легенда'],
      kinds: { price: 'Подтверждённые цены', pioneer: 'Первая цена на станции', confirm: 'Ваши 👍', thanked: '👍 вашим ценам', rating: 'Оценённые места', place: 'Добавленные места', fix: 'Исправления карты', bonus: 'Бонус от MYKARR' },
      recent: 'Последние очки', byKind: 'За что', how: 'Как заработать', none: 'Очков пока нет. Сообщите или подтвердите цену топлива в приложении MYKARR или оцените место на карте.',
      rules: [['+10', 'цена, подтверждённая другим водителем, 👍 или ценой сети'], ['+15', 'сверху, если это первая цена на станции за 14 дней'], ['+5', 'ваш 👍 чужой цене'], ['+2', '👍 от других вашей цене'], ['+2', 'оценённое место'], ['+25', 'одобренное новое место'], ['+10', 'одобренное исправление']],
      note: 'Неподтверждённые и оспоренные цены очков не дают. Одна цена в день на станцию и топливо.', map: 'К карте', levelsT: 'Уровни', from: 'от {n} очков', here: 'Вы здесь', toGo: 'ещё {n}', all: 'Все последние очки', info: 'Уровни и как заработать', fills: ['заправка', 'заправки', 'заправок'] },
  };
  const LVL_ICON = ['🌱', '🧭', '🥾', '🗺️', '🚩', '👑'];
  const EV_T = { lv: 'līdz {d}', en: 'until {d}', ru: 'до {d}' }, EV_S = { lv: 'sākas {d}', en: 'starts {d}', ru: 'начнётся {d}' };
  const EV_TAG = { lv: ['AKCIJA', 'DRĪZUMĀ'], en: ['EVENT', 'SOON'], ru: ['АКЦИЯ', 'СКОРО'] };
  const EV_X = {
    lv: { how: 'Kā darbojas šī akcija', where: 'Kur', all: 'Visa Latvija', reg: 'Cenas un 👍 skaitās tikai šī reģiona stacijās. Vērtējumi un vietas skaitās visur.',
      note: 'Punkti nāk kā parasti, tikai vairāk. Skaitās tikai apstiprinātas cenas, viena dienā par staciju un degvielu. Akcijas laikā nopelnītie punkti paliek arī pēc tās beigām.' },
    en: { how: 'How this event works', where: 'Where', all: 'All of Latvia', reg: 'Prices and 👍 count only at stations in this region. Ratings and places count everywhere.',
      note: 'Points come as usual, just more of them. Only confirmed prices count, one per station and fuel a day. Points earned during the event stay after it ends.' },
    ru: { how: 'Как работает эта акция', where: 'Где', all: 'Вся Латвия', reg: 'Цены и 👍 засчитываются только на станциях этого региона. Оценки и места — везде.',
      note: 'Очки начисляются как обычно, только больше. Засчитываются только подтверждённые цены, одна в день на станцию и топливо. Заработанные очки остаются и после акции.' },
  };
  const evTitle = (g) => (((g.title || {})[lang] || (g.title || {}).en || (g.title || {}).lv || '')).replace(/^\s*🔥\s*/, '');
  const evBoost = (g) => [g.multiplier > 1 ? '×' + (+g.multiplier) : '', g.extra > 0 ? '+' + g.extra : ''].filter(Boolean).join(' ');
  function openEvent(g) {
    const t = PT[lang] || PT.en, x = EV_X[lang] || EV_X.en, live = new Date(g.starts_at) <= Date.now();
    const BASE = { price: 10, pioneer: 15, confirm: 5, thanked: 2, rating: 2, place: 25, fix: 10 }, R = { ...BASE, ...((P.points || {}).rules || {}) };
    const fmt = (d) => new Date(d).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const reg = g.region ? (g.region === 'riga' ? 'Rīga' : g.region[0].toUpperCase() + g.region.slice(1)) : x.all;
    openSheet(`<div class="pf-event${live ? ' live' : ''}" style="cursor:default"><span class="fi">🔥</span><span class="tx"><i>${esc((EV_TAG[lang] || EV_TAG.en)[live ? 0 : 1])}</i><b>${esc(evTitle(g))}</b>
        <small>${esc((live ? EV_T[lang] || EV_T.en : EV_S[lang] || EV_S.en).replace('{d}', fmt(live ? g.ends_at : g.starts_at)))}</small></span>${evBoost(g) ? `<span class="bo">${esc(evBoost(g))}</span>` : ''}</div>
      <h3 class="pf-h3">${esc(x.how)}</h3>
      <ul class="pf-plist">${(g.kinds || []).map((k) => `<li><b>${Math.round((R[k] || 0) * g.multiplier) + (g.extra || 0)}</b><span>${esc(t.kinds[k] || k)}</span><i><s>${R[k] || 0}</s></i></li>`).join('')}</ul>
      <p class="pf-small">🕒 ${esc(fmt(g.starts_at))} – ${esc(fmt(g.ends_at))}<br>📍 ${esc(x.where)}: ${esc(reg)}</p>
      ${g.region ? `<p class="pf-muted pf-small">${esc(x.reg)}</p>` : ''}<p class="pf-muted pf-small">${esc(x.note)}</p>
      <div class="pf-row" style="justify-content:space-between;margin-top:14px"><a class="pf-btn2" href="map">🗺 ${esc(t.map)}</a><button class="pf-btn2" id="sClose">${esc(w('close'))}</button></div>`);
    $('sClose').onclick = closeSheet;
  }
  // Points needed for each level (mykarr_point_level in supabase/scout_points.sql).
  const LVL_STEPS = [0, 50, 150, 400, 1000, 2500];
  const ptPlace = (ref) => { const st = P.stations.get(ref); return st ? (st.brand || st.name || '') + (st.address ? ' · ' + st.address : '') : ''; };
  // The same thing at the same place on the same day becomes one line ("+40 ×4"), like the app.
  function ptGroups(recent) {
    const out = [];
    for (const e of recent || []) {
      const day = new Date(e.at); day.setHours(0, 0, 0, 0);
      let g = out.find((x) => x.kind === e.kind && x.ref === e.ref && +x.day === +day);
      if (!g) out.push(g = { kind: e.kind, ref: e.ref, day, pts: 0, n: 0 });
      g.pts += e.pts; g.n++;
    }
    return out;
  }
  const ptRow = (t, g) => `<li><b>+${num(g.pts)}</b><span>${esc(t.kinds[g.kind] || g.kind)}${g.n > 1 ? ` <small class="pf-muted">×${g.n}</small>` : ''}${ptPlace(g.ref) ? `<em>${esc(ptPlace(g.ref))}</em>` : ''}</span><i>${esc(g.day.toLocaleDateString(locale(), { day: 'numeric', month: 'short' }))}</i></li>`;
  function pointsCard() {
    const D = P.points; if (!D) return '';
    const t = PT[lang] || PT.en, L = D.level || { level: 0, from: 0, next: 50 };
    const frac = L.next ? Math.min(1, (D.total - L.from) / (L.next - L.from)) : 1;
    const groups = ptGroups(D.recent);
    const r = 25, c = 2 * Math.PI * r;
    return `<div class="pf-card pf-pad pf-points" id="points">
      <div class="pf-ptop2">
        <div class="pf-ring" title="${esc(t.info)}"><svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="${r}" class="bg"/><circle cx="30" cy="30" r="${r}" class="fg" stroke-dasharray="${(frac * c).toFixed(1)} ${c.toFixed(1)}"/></svg><span>${LVL_ICON[L.level] || ''}</span></div>
        <div style="flex:1;min-width:0"><div class="pf-muted pf-small">${esc(t.title)} · ${esc(t.levels[L.level] || '')}</div>
          <div class="pf-ptotal">${num(D.total)}</div>
          <div class="pf-muted pf-small">${esc(L.next ? t.toNext.replace('{n}', num(L.next - D.total)).replace('{lvl}', t.levels[L.level + 1]) : t.max)}</div></div>
        <button class="pf-ibtn" id="ptInfo" title="${esc(t.info)}" aria-label="${esc(t.info)}">ⓘ</button></div>
      ${(P.gameEvents || []).map((g, i) => { const live = new Date(g.starts_at) <= Date.now();
        const d = new Date(live ? g.ends_at : g.starts_at).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        return `<button class="pf-event${live ? ' live' : ''}" data-ev="${i}"><span class="fi">🔥</span><span class="tx"><i>${esc((EV_TAG[lang] || EV_TAG.en)[live ? 0 : 1])}</i>
          <b>${esc(evTitle(g))}</b><small>${esc((live ? EV_T[lang] || EV_T.en : EV_S[lang] || EV_S.en).replace('{d}', d))}</small></span>
          ${evBoost(g) ? `<span class="bo">${esc(evBoost(g))}</span>` : ''}<span class="ch">›</span></button>`; }).join('')}
      <div class="pf-pills"><span>+${num(D.week)} ${esc(t.week)}</span><span>+${num(D.month)} ${esc(t.month)}</span></div>
      ${D.total ? `<ul class="pf-plist">${groups.slice(0, 3).map((g) => ptRow(t, g)).join('')}</ul>
        ${groups.length > 3 ? `<button class="pf-link" id="ptAll">${esc(t.all)}</button>` : ''}`
        : `<div class="pf-muted" style="margin:10px 0 0">${esc(t.none)}</div>`}
    </div>`;
  }
  // ---- event badges the owner made (game_rewards.sql: my_special_badges)
  const SP = {
    lv: { title: 'Akciju nozīmītes', until: 'līdz {d}', starts: 'sākas {d}', earned: 'Nopelnīta {d}', ended: 'Beigusies', secret: 'Slepena nozīmīte: palīdzi kartei, lai uzzinātu.', how: '{n} × {k} no {a} līdz {b}', scans: '+{n} čeku skenēšanas mēnesī' },
    en: { title: 'Event badges', until: 'until {d}', starts: 'starts {d}', earned: 'Earned {d}', ended: 'Ended', secret: 'A secret badge: keep helping the map to find out.', how: '{n} × {k} between {a} and {b}', scans: '+{n} receipt scans a month' },
    ru: { title: 'Значки акций', until: 'до {d}', starts: 'начнётся {d}', earned: 'Получен {d}', ended: 'Завершена', secret: 'Секретный значок: помогайте карте, чтобы узнать.', how: '{n} × {k} с {a} по {b}', scans: '+{n} сканов чеков в месяц' },
  };
  const spDay = (d) => new Date(d).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
  const spIn = (o) => (o || {})[lang] || (o || {}).en || (o || {}).lv || '';
  function spStatus(b) {
    const t = SP[lang] || SP.en, now = Date.now();
    if (b.earned && b.earned_at) return t.earned.replace('{d}', spDay(b.earned_at));
    if (new Date(b.starts_at) > now) return t.starts.replace('{d}', spDay(b.starts_at));
    if (new Date(b.ends_at) > now) return `${b.progress}/${b.need} · ${t.until.replace('{d}', spDay(b.ends_at))}`;
    return t.ended;
  }
  function specialCard() {
    const list = P.special || []; if (!list.length) return '';
    const t = SP[lang] || SP.en;
    return `<div class="pf-card pf-pad"><h2 class="pf-h">⭐ ${esc(t.title)}</h2><div class="pf-grid">${list.map((b, i) => {
      const hid = b.secret && !b.earned;
      return `<div class="pf-badge" data-sp="${i}"><div class="pf-medal ${b.earned ? 'on' : 'off'}" style="--mc:${b.earned ? 'var(--accent)' : 'var(--line)'}">${hid ? '❔' : esc(b.emoji || '⭐')}</div>
        <div class="nm">${esc(hid ? '???' : spIn(b.title))}</div><div class="pf-muted pf-small">${esc(spStatus(b))}</div></div>`; }).join('')}</div></div>`;
  }
  function openSpecial(b) {
    const t = SP[lang] || SP.en, pt = PT[lang] || PT.en, hid = b.secret && !b.earned;
    const how = hid ? t.secret : spIn(b.text) || t.how.replace('{n}', b.need).replace('{k}', (b.kinds || []).map((k) => pt.kinds[k] || k).join(' / '))
      .replace('{a}', spDay(b.starts_at)).replace('{b}', spDay(b.ends_at));
    openSheet(`<div style="text-align:center"><div class="pf-medal big ${b.earned ? 'on' : 'off'}" style="--mc:${b.earned ? 'var(--accent)' : 'var(--line)'}">${hid ? '❔' : esc(b.emoji || '⭐')}</div>
      <h2 style="margin-top:12px">${esc(hid ? '???' : spIn(b.title))}</h2><p>${esc(how)}</p>
      <div class="pf-bar"><i style="width:${Math.min(100, b.progress / b.need * 100)}%"></i></div><div class="pf-muted pf-small">${esc(spStatus(b))}</div>
      <button class="pf-btn2" id="sClose" style="margin-top:10px">${esc(w('close'))}</button></div>`);
    $('sClose').onclick = closeSheet;
  }
  function openPointsAll() {
    const t = PT[lang] || PT.en;
    openSheet(`<h2>${esc(t.recent)}</h2><ul class="pf-plist">${ptGroups(P.points.recent).map((g) => ptRow(t, g)).join('')}</ul>
      <div class="pf-row" style="justify-content:flex-end;margin-top:10px"><button class="pf-btn2" id="sClose">${esc(w('close'))}</button></div>`);
    $('sClose').onclick = closeSheet;
  }
  function openPointsInfo() {
    const D = P.points, t = PT[lang] || PT.en, lv = (D.level || {}).level || 0;
    const kinds = Object.entries(D.kinds || {}).filter(([, v]) => v.points > 0).sort((a, b) => b[1].points - a[1].points);
    // Level steps and points per action come from the server when it has them (🎮 Game → Point rules).
    const steps = Array.isArray(D.levels) && D.levels.length === 6 ? D.levels : LVL_STEPS;
    const RULE_KINDS = ['price', 'pioneer', 'confirm', 'thanked', 'rating', 'place', 'fix'];
    const rules = t.rules.map(([p, x], i) => [D.rules && D.rules[RULE_KINDS[i]] != null ? '+' + D.rules[RULE_KINDS[i]] : p, x]);
    openSheet(`<h2>${esc(t.levelsT)}</h2><div class="pf-ladder">${steps.map((n, i) => `<div class="${i === lv ? 'here' : i < lv ? 'done' : 'next'}">
        <span class="ic">${LVL_ICON[i]}</span><div style="flex:1"><b>${esc(t.levels[i])}</b><div class="pf-muted pf-small">${esc(t.from.replace('{n}', num(n)))}</div>${i > 0 && scansAt(i) > scansAt(i - 1) ? `<div class="pf-small" style="color:var(--accent)">🎁 ${esc(SP[lang].scans.replace('{n}', scansAt(i)))}</div>` : ''}</div>
        <span class="st">${i === lv ? esc(t.here) : i < lv ? '✓' : esc(t.toGo.replace('{n}', num(n - D.total)))}</span></div>`).join('')}</div>
      ${kinds.length ? `<h3 class="pf-h3">${esc(t.byKind)}</h3><ul class="pf-plist">${kinds.map(([k, v]) => `<li><b>+${num(v.points)}</b><span>${esc(t.kinds[k] || k)}</span><i>×${num(v.n)}</i></li>`).join('')}</ul>` : ''}
      <h3 class="pf-h3">${esc(t.how)}</h3><ul class="pf-rules">${rules.map(([p, x]) => `<li><b>${esc(p)}</b> ${esc(x)}</li>`).join('')}</ul>
      <div class="pf-muted pf-small">${esc(t.note)}</div>
      <div class="pf-row" style="justify-content:space-between;margin-top:14px"><a class="pf-btn2" href="map">🗺 ${esc(t.map)}</a><button class="pf-btn2" id="sClose">${esc(w('close'))}</button></div>`);
    $('sClose').onclick = closeSheet;
  }
  // Lifetime stats: folded to one line (km · fill-ups · €) until opened, like the app; remembered here.
  const dec1 = (v, d) => { const t = v.toFixed(d); return lang === 'en' ? t : t.replace('.', ','); };
  function statsCard(A, days) {
    const t = PT[lang] || PT.en, f = t.fills;
    const plural = (n) => (lang === 'ru' ? f[(n % 10 === 1 && n % 100 !== 11) ? 0 : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? 1 : 2]
      : lang === 'lv' ? f[(n % 10 === 1 && n % 100 !== 11) ? 0 : 1] : f[n === 1 ? 0 : 1]);
    let open = false; try { open = localStorage.getItem('pf_stats_open') === '1'; } catch (e) { /* private mode */ }
    const all = A.stats, pick = (all.perCar || []).find((c) => c.id === P.statsCar);
    const S = pick ? pick.stats : all;
    if (pick) days = null;
    const chips = (all.perCar || []).length ? `<div class="pf-row pf-carchips" style="gap:6px;flex-wrap:wrap;margin-top:14px">${[null, ...all.perCar].map((c) =>
      `<button class="pf-btn2${(c ? c.id : null) === (pick ? pick.id : null) ? ' on' : ''}" data-scar="${c ? esc(c.id) : ''}">${esc(c ? (c.shared ? '👥 ' : '') + c.name : T('statsAllCars'))}</button>`).join('')}</div>` : '';
    return `<details class="pf-card pf-pad pf-statsbox" id="statsBox"${open ? ' open' : ''}><summary>
        <span class="ic">📊</span><div style="flex:1"><h2 class="pf-h" style="margin:0">${esc(T('statsLifetime'))}</h2>
        <div class="pf-muted pf-small">${esc(num(S.km))} km · ${esc(S.fillUps + ' ' + plural(S.fillUps))} · €${esc(num(Math.round(S.spent)))}</div></div><span class="chev">⌄</span></summary>
      ${chips}
      <div class="pf-stats" style="margin-top:14px">
        ${[[num(S.km), 'statKmTracked'], [S.fillUps, 'statFillUps'], [S.services, 'statServices'], ['€' + Math.round(S.spent), 'statSpent'],
          ...(pick ? [[pick.cons == null ? '–' : (pick.est ? '≈ ' : '') + dec1(pick.cons, 1), pick.electric ? 'statConsKwh' : 'statConsLiters'],
            [pick.costPer100 == null ? '–' : '€' + dec1(pick.costPer100, 2), 'statCostPer100']] : [[S.cars, 'statCars']]),
          days != null ? [num(days), 'statDays'] : null]
          .filter(Boolean).map(([v, k]) => `<div class="pf-stat"><b>${esc(v)}</b><span>${esc(T(k))}</span></div>`).join('')}</div>
      ${(all.perCar || []).some((c) => c.shared) ? `<div class="pf-muted pf-small" style="margin-top:12px">${esc(T('statsSharedNote'))}</div>` : ''}
      <div class="pf-muted pf-small" style="margin-top:12px">${esc(w('appNote'))}</div></details>`;
  }

  function wireStats(A, days) {
    const box = $('statsBox'); if (!box) return;
    box.addEventListener('toggle', (e) => { try { localStorage.setItem('pf_stats_open', e.target.open ? '1' : '0'); } catch (x) { /* private mode */ } });
    box.querySelectorAll('[data-scar]').forEach((b) => { b.onclick = (e) => {
      e.preventDefault(); P.statsCar = b.dataset.scar || null;
      box.outerHTML = statsCard(A, days); wireStats(A, days);
    }; });
  }

  function renderProfile() {
    const { profile: pr, ach: A, user } = P;
    const since = date(user.created_at);
    const days = since ? Math.max(0, Math.floor((Date.now() - since) / 864e5)) : null;
    const loc = locationText(pr);
    const roleChip = P.role === 'admin' ? `<a class="pf-chip teal" href="admin">🛡️ ${esc(w('admin'))}</a>`
      : P.role === 'team' ? `<span class="pf-chip teal" id="chipTeam">⭐ ${esc(T('roleTeam'))}</span>`
      : A.trusted ? `<span class="pf-chip teal" id="chipTrusted">✅ ${esc(T('bTrusted'))}</span>` : '';
    const questDone = Object.values(A.quest).filter(Boolean).length;
    const QUEST = [['photo', 'questPhoto', '📷'], ['nickname', 'questNickname', '@'], ['location', 'questLocation', '📍'], ['bio', 'questBio', '✍️'], ['firstCar', 'questCar', '🚗'], ['carPhoto', 'questCarPhoto', '📸']];
    const levelsEarned = A.badges.reduce((s, b) => s + b.level, 0), levelsTotal = A.badges.reduce((s, b) => s + b.levels.length, 0);
    const goal = A.nextGoal;
    try { localStorage.setItem('mk_next_goal', JSON.stringify(goal ? { uid: user.id, icon: goal.hidden ? '❔' : goal.icon, title: badgeTitle(goal), text: badgeText(goal),
      progress: goal.progress, target: goal.target, fraction: goal.fraction } : { uid: user.id })); } catch (_) {} // home-me.js shows it
    app.innerHTML = `
      <div class="pf-card">
        <div class="pf-cover" style="${P.coverUrl ? `background-image:url('${esc(P.coverUrl)}')` : ''}">
          <div class="pf-avatar">${P.avatarUrl ? `<img src="${esc(P.avatarUrl)}" alt="">` : esc((pr.nickname || '?').charAt(0).toUpperCase())}</div></div>
        <div class="pf-head"><h1>${esc(pr.nickname)}</h1>${roleChip}
          ${loc ? `<div class="pf-meta">📍 ${esc(loc)}</div>` : ''}
          ${since ? `<div class="pf-meta pf-small">${esc(T('profileMemberSince', { date: since.toLocaleDateString(locale(), { month: 'long', year: 'numeric' }) }))}</div>` : ''}
          ${pr.bio ? `<div class="pf-bio">${esc(pr.bio)}</div>` : ''}
          <div class="pf-actions"><button class="pf-btn" id="btnEdit">✎ ${esc(T('profileEdit'))}</button><button class="pf-btn2" id="btnCards">🎴 ${esc(w('cards'))}</button><button class="pf-btn2" id="btnOut">${esc(T('signOut'))}</button></div>
          <div class="pf-meta pf-small" style="margin-top:12px">${esc(w('signedAs'))} ${esc(user.email || '')}</div></div>
      </div>
      ${questDone < 6 ? `<div class="pf-card pf-pad pf-quest"><h2 class="pf-h">${esc(T('questTitle'))}</h2>
        <div class="pf-muted pf-small">${esc(T('questProgress', { done: questDone, total: 6 }))} · ${esc(T('questReward', { badge: T('badgeProfileComplete') }))}</div>
        <div class="pf-bar"><i style="width:${questDone / 6 * 100}%"></i></div>
        <ul>${QUEST.map(([k, t, e]) => `<li class="${A.quest[k] ? 'done' : ''}"><span>${A.quest[k] ? '✅' : e}</span>${esc(T(t))}</li>`).join('')}</ul>
        ${!A.quest.firstCar || !A.quest.carPhoto ? `<div class="pf-muted pf-small">${esc(w('appNote'))}</div>` : ''}</div>` : ''}
      ${statsCard(A, days)}
      ${pointsCard()}
      ${specialCard()}
      <div class="pf-card pf-pad"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px"><h2 class="pf-h">${esc(T('badgesTitle'))}</h2>
        <span class="pf-muted pf-small">${esc(T('bLevelsEarned', { earned: levelsEarned, total: levelsTotal }))}</span></div>
        ${A.showcase.length ? `<div class="pf-muted pf-small" style="margin-bottom:8px">${esc(T('bShowcase'))}</div><div class="pf-show">${A.showcase.map((b) => `<div class="pf-badge" data-b="${b.id}">${medal(b)}<div class="nm">${esc(badgeTitle(b))}</div></div>`).join('')}</div>` : ''}
        ${goal ? `<div class="pf-goal" data-b="${goal.id}">${medal(goal)}<div style="flex:1"><div class="t">${esc(T('bNextGoal', { title: badgeTitle(goal) }))}</div>
          <div class="pf-bar"><i style="width:${goal.fraction * 100}%"></i></div><div class="pf-muted pf-small">${esc(badgeText(goal))} · ${num(goal.progress)} / ${num(goal.target)}</div></div></div>` : ''}
        ${CATS.map((cat) => {
          const list = A.badges.filter((b) => b.cat === cat), done = list.filter((b) => b.earned).length;
          return `<div class="pf-cat"><h3>${esc(T(CAT_TITLE[cat]))}<span>${cat === 'secret' ? esc(T('bSecretFound', { found: done, total: list.length })) : done + '/' + list.length}</span></h3>
            <div class="pf-grid">${list.map((b) => `<div class="pf-badge" data-b="${b.id}">${medal(b)}<div class="nm">${esc(badgeTitle(b))}</div>
              ${!b.maxed && !b.hidden ? `<div class="pf-bar"><i style="width:${b.fraction * 100}%"></i></div>` : ''}</div>`).join('')}</div></div>`;
        }).join('')}
      </div>`;
    $('btnEdit').onclick = openEdit;
    $('btnCards').onclick = () => openCards();
    wireStats(A, days);
    if ($('points')) {
      $('points').onclick = (e) => {
        const ev = e.target.closest('[data-ev]');
        if (ev) openEvent(P.gameEvents[+ev.dataset.ev]);
        else if (e.target.closest('#ptAll')) openPointsAll(); else if (!e.target.closest('a')) openPointsInfo();
      };
    }
    $('btnOut').onclick = async () => { await sb.auth.signOut(); };
    if ($('chipTeam')) $('chipTeam').onclick = () => info('⭐ ' + T('roleTeam'), T('roleTeamText'));
    if ($('chipTrusted')) $('chipTrusted').onclick = () => info('✅ ' + T('bTrusted'), T('bTrustedText'));
    app.querySelectorAll('[data-b]').forEach((el) => (el.onclick = () => openBadge(P.ach.by[el.dataset.b])));
    app.querySelectorAll('[data-sp]').forEach((el) => (el.onclick = () => openSpecial(P.special[+el.dataset.sp])));
  }
  // ---- share cards (assets/share-cards.js): the card language can differ from the page language
  const tr = (l, k, p) => fill((APPT[l] && APPT[l][k]) ?? APPT.en[k] ?? k, p);
  function openCards(opts) {
    if (!window.ShareCards) { toast('…'); return; }
    ShareCards.open({ P, lang, sb, consumption, openSheet, closeSheet, toast,
      coverPreset: coverUrl(P.profile.header),
      badgeTitle: (b, l) => tr(l, B[b.id][2]),
      badgeEarnedText: (b, l) => tr(l, B[b.id][3], { n: b.id === 'km' ? num(b.levels[Math.max(0, b.level - 1)]) : b.levels[Math.max(0, b.level - 1)] }),
      levelNames: (l) => (PT[l] || PT.en).levels }, opts);
  }
  function info(title, text) {
    openSheet(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="pf-row" style="justify-content:flex-end"><button class="pf-btn2" id="sClose">${esc(w('close'))}</button></div>`);
    $('sClose').onclick = closeSheet;
  }
  function openBadge(b) {
    const nextCover = [...new Set([...Object.keys(COVER_UNLOCKS), ...Object.keys(GS.covers || {})])].map(unlockFor).filter((n) => n && n[0] === b.id && n[1] > b.level).sort((x, y) => x[1] - y[1])[0];
    const cover = nextCover ? nextCover[1] : null;
    const dots = b.single || b.hidden ? '' : `<div class="pf-dots">${b.levels.map((n, i) => `<div><i style="${i < b.level ? `background:${LEVEL_COLORS[i]};border-color:${LEVEL_COLORS[i]}` : ''}"></i>${num(n)}</div>`).join('')}</div>`;
    openSheet(`<div style="text-align:center">${medal(b, true)}<h2 style="margin-top:12px">${esc(badgeTitle(b))}</h2>
      ${b.earned && !b.single ? `<div class="pf-muted">${esc(T('bLevel', { level: b.level, count: b.levels.length }))}</div>` : ''}
      <p>${esc(badgeText(b))}</p>${dots}
      ${b.earned ? `<p class="pf-small" style="color:var(--green)">${esc(b.earnedOn ? T('badgeEarnedOn', { date: b.earnedOn.toLocaleDateString(locale()) }) : b.single ? T('badgeEarned') : b.maxed ? T('bMaxed') : '')}</p>` : ''}
      ${!b.maxed && !b.hidden ? `<div class="pf-bar"><i style="width:${b.fraction * 100}%"></i></div><div class="pf-muted pf-small">${esc(T('bNextLevel', { progress: num(b.progress), target: num(b.target) }))}</div>` : ''}
      ${cover && !b.hidden ? `<p class="pf-small pf-muted">🖼 ${esc(T('bUnlocksCover', { level: cover }))}</p>` : ''}
      <div class="pf-row" style="justify-content:center;gap:8px;margin-top:10px">${b.earned ? `<button class="pf-btn" id="bShare">📤 ${esc(w('shareBadge'))}</button>` : ''}
        <button class="pf-btn2" id="sClose">${esc(w('close'))}</button></div></div>`);
    $('sClose').onclick = closeSheet;
    if ($('bShare')) $('bShare').onclick = () => openCards({ type: 'badge', badge: b.id });
  }

  // ---- Edit profile
  function openEdit() {
    const pr = P.profile;
    const st = { nickname: pr.nickname, bio: pr.bio, country: pr.country, city: pr.city, header: pr.header, avatar_file: pr.avatar_file, newPhoto: null, photoUrl: P.avatarUrl };
    const ordered = () => {
      const c = PLACES.countries.slice();
      const rest = c.filter((x) => !PLACES.baltic.includes(x[0])).sort((a, b) => fold(countryName(a)).localeCompare(fold(countryName(b))));
      return PLACES.baltic.map((code) => c.find((x) => x[0] === code)).concat(rest);
    };
    const coverHtml = () => Object.entries(COVER_GROUPS).map(([g, list]) => {
      const open = list.filter((c) => P.ach.coverUnlocked(c)).length;
      return `<h4><span>${esc(T(GROUP_TITLE[g]))}</span><span>${open}/${list.length}</span></h4><div class="g">${list.map((c) => {
        const lock = coverLockText(c), sel = presetName(st.header) === c, secretHidden = lock && SECRET_COVERS.includes(c);
        return `<div class="pf-cov${sel ? ' sel' : ''}${lock ? ' lock' : ''}" data-c="${c}" title="${esc(lock || '')}" style="background-image:url('img/headers/${c}.jpg')"><span>${esc(secretHidden ? '???' : T(COVER_TITLE[c]))}</span></div>`;
      }).join('')}</div>`;
    }).join('');
    openSheet(`<h2>${esc(T('profileEdit'))}</h2><div class="pf-f">
      <div class="pf-photo"><div class="pf-avatar" id="ePhotoBox"></div><div style="display:flex;gap:8px;flex-wrap:wrap">
        <label class="pf-btn2" style="margin:0;color:var(--fg)">📷 ${esc(T('profilePhoto'))}<input type="file" id="ePhoto" accept="image/*" style="display:none"></label>
        <button class="pf-btn2" id="eNoPhoto" type="button">${esc(T('profileRemovePhoto'))}</button></div></div>
      <label for="eNick">${esc(T('profileNickname'))}</label><input type="text" id="eNick" maxlength="30" value="${esc(st.nickname)}">
      <label for="eCountry">${esc(T('profileCountry'))}</label><select id="eCountry"><option value="">${esc(T('placeNotSet'))}</option>
        ${(() => { const c = countryOf(st.country); return !c && st.country ? `<option value="${esc(st.country)}" selected>${esc(st.country)}</option>` : ''; })()}
        ${ordered().map((c, i) => `<option value="${c[0]}" ${c[0] === st.country ? 'selected' : ''}>${c[1]} ${esc(countryName(c))}</option>${i === 2 ? '<option disabled>──────────</option>' : ''}`).join('')}</select>
      <label for="eCity">${esc(T('profileCity'))}</label><input type="text" id="eCity" maxlength="40" list="eCities" value="${esc(st.city)}" autocomplete="off"><datalist id="eCities"></datalist>
      <label for="eBio">${esc(T('profileBio'))}</label><textarea id="eBio" maxlength="150" placeholder="${esc(T('profileBioHint'))}">${esc(st.bio)}</textarea>
      <label>${esc(w('cover'))}</label><div class="pf-covers" id="eCovers">${coverHtml()}</div>
      <div class="pf-err" id="eErr"></div>
      <div class="pf-row" style="justify-content:flex-end"><button class="pf-btn2" id="eCancel" type="button">${esc(T('cancel'))}</button><button class="pf-btn" id="eSave" type="button">${esc(T('save'))}</button></div></div>`, true);
    const photoBox = () => { $('ePhotoBox').innerHTML = st.photoUrl ? `<img src="${esc(st.photoUrl)}" alt="">` : esc(($('eNick').value || '?').charAt(0).toUpperCase()); $('eNoPhoto').style.display = st.photoUrl ? '' : 'none'; };
    const cities = () => { const list = PLACES.byCountry[$('eCountry').value] || []; $('eCities').innerHTML = list.map((p) => `<option value="${esc(p)}">`).join(''); };
    photoBox(); cities();
    $('eCountry').onchange = () => { $('eCity').value = ''; cities(); };
    $('ePhoto').onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      try { const blob = await shrink(file, 1024); st.newPhoto = blob; st.photoUrl = URL.createObjectURL(blob); photoBox(); }
      catch (_) { $('eErr').textContent = w('photoErr'); }
    };
    $('eNoPhoto').onclick = () => { st.newPhoto = null; st.avatar_file = null; st.photoUrl = null; photoBox(); };
    $('eCovers').onclick = (e) => {
      const el = e.target.closest('[data-c]'); if (!el) return;
      if (el.classList.contains('lock')) { toast('🔒 ' + (coverLockText(el.dataset.c) || w('locked'))); return; }
      st.header = 'preset:' + el.dataset.c;
      $('eCovers').querySelectorAll('.pf-cov').forEach((x) => x.classList.toggle('sel', x === el));
    };
    $('eCancel').onclick = closeSheet;
    $('eSave').onclick = async () => {
      const nick = $('eNick').value.trim();
      if (nick.length < 2 || nick.length > 30) { $('eErr').textContent = T('profileNicknameError'); return; }
      $('eSave').disabled = true; $('eErr').textContent = '';
      try {
        const uid = P.user.id;
        if (st.newPhoto) {
          const name = 'car_' + Date.now() + '000.jpg';
          const up = await sb.storage.from('avatars').upload(uid + '/' + name, st.newPhoto, { contentType: 'image/jpeg', upsert: true });
          if (up.error) throw up.error;
          st.avatar_file = name;
        }
        const now = new Date().toISOString();
        const row = { id: uid, nickname: nick, bio: $('eBio').value.trim(), country: $('eCountry').value, city: $('eCity').value.trim(),
          avatar_file: st.avatar_file, header: st.header, updated_at: now };
        if (!P.profile.saved) row.created_at = now;
        const { error } = await sb.from('profiles').upsert(row, { onConflict: 'id' });
        if (error) throw error;
        closeSheet(); toast(T('profileSaved'));
        await refresh();
      } catch (err) {
        $('eSave').disabled = false; $('eErr').textContent = w('saveErr') + ' (' + (err.message || err) + ')';
      }
    };
  }
  /// Makes a JPEG no bigger than max px on its long side, like the app's photo picker.
  function shrink(file, max) {
    return new Promise((ok, fail) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((b) => (b ? ok(b) : fail(new Error('blob'))), 'image/jpeg', 0.85);
        URL.revokeObjectURL(img.src);
      };
      img.onerror = fail;
      img.src = URL.createObjectURL(file);
    });
  }

  // ================================================================ START
  // ?next=map: go back there after signing in (kept for the Google round trip too).
  const NEXT = { map: 'map', garage: 'garage' };
  try { const n = new URLSearchParams(location.search).get('next'); if (NEXT[n]) sessionStorage.setItem('mk_next', NEXT[n]); } catch (_) {}
  const goNext = () => { try { const n = sessionStorage.getItem('mk_next'); if (n) { sessionStorage.removeItem('mk_next'); location.href = n; return true; } } catch (_) {} return false; };
  let loadState = 'idle';
  function render() {
    MK.applyShell(lang);
    document.title = (session ? (P ? P.profile.nickname : w('title')) : T('authSignInTitle')) + ' – MYKARR';
    if (!session) { P = null; renderAuth(); return; }
    if (!birthDate() && !ageLater) { renderAge(false); return; }
    if (goNext()) return;
    if (loadState === 'error') { app.innerHTML = `<div class="pf-loading">${esc(w('loadErr'))}<br><br><button class="pf-btn2" id="rTry">${esc(w('retry'))}</button></div>`; $('rTry').onclick = refresh; return; }
    if (!P) { app.innerHTML = `<div class="pf-loading">${esc(w('loading'))}</div>`; if (loadState !== 'loading') refresh(); return; }
    renderProfile();
  }
  async function refresh() {
    loadState = 'loading';
    if (!P) app.innerHTML = `<div class="pf-loading">${esc(w('loading'))}</div>`;
    try { await load(); loadState = 'ok'; } catch (e) { console.error(e); loadState = 'error'; }
    render();
  }
  sb.auth.onAuthStateChange((event, s) => {
    const before = session && session.user.id;
    session = s;
    if (!s || (s.user.id !== before)) { P = null; loadState = 'idle'; }
    setTimeout(render, 0);
  });
  sb.auth.getSession().then(({ data }) => { session = data.session; render(); });
})();
