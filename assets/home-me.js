// MYKARR home page for signed-in people (index.html adds class "me-mode" on <html> when a session key is there and the
// address has no ?about). Signed out, or ?about=1, shows the public page as before.
// Reads only (RLS / RPCs): profiles, cars, car_items, my_car_invites, active_announcements_for (this device), latest_fuel_prices,
// my_scout_points, active_game_events, my_referral, web_edit_status. Accept / Decline of a car invite = answer_car_invite.
// The next badge goal comes from the last profile visit (profile.js saves it in localStorage mk_next_goal).
(function () {
  const root = document.getElementById('me');
  if (!root || !document.documentElement.classList.contains('me-mode')) return;
  const sb = supabase.createClient(MK.supabaseUrl, MK.supabaseKey, { auth: { persistSession: true } });
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // which phone: banners for the other kind of phone are left out (device_targeting.sql); a computer sees them all
  const DEVICE = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios'
    : /Android/i.test(navigator.userAgent) ? 'android' : 'web';
  const lang = () => (['lv', 'en', 'ru'].includes(MK.lang()) ? MK.lang() : 'lv');
  const W = {
    lv: { welcomeH: 'Laipni lūdzam MYKARR!', welcomeP: 'Pievieno savu auto, un šeit redzēsi visu par to:', wl1: '⛽ Uzpildes, patēriņš un izdevumi mēnesī', wl2: '🔔 Atgādinājumi par servisu, OCTA un apskati', wl3: '🗺 Lētākā degviela tev tuvumā',
      invJoinedOne: 'draugs pievienojies', invJoinedMany: 'draugi pievienojušies', invZero: 'Vēl neviens. Esi pirmais, kas atved draugu!', invNext: 'Vēl {n} līdz nozīmītei 📣 {b}, {l}. līmenis', invMax: 'Visi nozīmītes “{b}” līmeņi iegūti 🎉', invCover: '🎁 Balva: vāciņš “{c}”', invShare: '📤 Dalīties', invCode: 'Tavs kods', invWhy: 'Draugi dabū auto izsekošanu, cenu karti un atgādinājumus. Tu dabū nozīmītes un vāciņus.', shareText: 'Pievienojies MYKARR: auto izdevumi, atgādinājumi un lētākās degvielas karte. Mans kods: {c}',
      addH: 'Ko pievienot?', addReminder: '🔔 Atgādinājums', addTicket: '🎫 Sods', addMileage: '📍 Nobraukums', addNewCar: '🚗 Jauns auto', spotPick: '📍 Izvēlēties ielu', spotH: 'Kur rādīt cenas?', spotP: 'Ieraksti ielu vai vietu, un parādīsim lētākās stacijas ap to.', spotPh: 'piem., Lielirbes iela, Rīga', spotGo: 'Meklēt', spotNone: 'Neko neatradām. Pamēģini pievienot pilsētu.', spotClear: 'Atpakaļ uz ierasto staciju', spotSearching: 'Meklē…', spotCredit: 'Meklēšana: © OpenStreetMap', nearSpot: 'Ap {p}, {km} km rādiusā', close: 'Aizvērt',
      hi: ['Labrīt', 'Labdien', 'Labvakar'], today: 'Šodien ir {d}.', car: 'Tavs auto', km: 'Nobraukums', month: 'Šis mēnesis', next: 'Nākamais', none: 'Nav atgādinājumu',
      garage: 'Atvērt garāžu', addFuel: '⛽ Uzpilde', addService: '🔧 Serviss', noCar: 'Garāžā vēl nav auto.', addCar: '🚗 Pievienot auto', noCarApp: 'Pievieno auto MYKARR lietotnē, un tas parādīsies šeit.',
      fuelH: 'Lētākā {g} tev tuvumā', fuelHAll: 'Lētākā {g} Latvijā', nearUsual: 'Ap tavu ierasto staciju, {km} km rādiusā', nearMe: 'Ap tevi, {km} km rādiusā', useLoc: '📍 Rādīt pie manis',
      noPrices: 'Tuvumā vēl nav apstiprinātu cenu.', map: 'Atvērt karti →', fuelEv: 'Tev ir elektroauto: uzlādes stacijas ir kartē.', mapEv: 'Uzlādes stacijas kartē →',
      ptsH: 'Skauta punkti', lvl: 'Līmenis {n}', toNext: 'vēl {n} līdz nākamajam', week: 'šonedēļ +{n}', event: '🔥 Notiek: {t}', goal: 'Nākamā nozīmīte: {t}', badges: 'Visas nozīmītes →',
      ptsHow: 'Punktus dod apstiprinātas cenas, 👍 un vērtējumi kartē.',
      newsH: 'Jaunumi', inviteH: 'Tevi aicina', inviteShare: '{n} aicina tevi kopā braukt ar “{c}”.', inviteTransfer: '{n} grib nodot tev auto “{c}”.', accept: 'Pieņemt', decline: 'Noraidīt',
      invH: 'Uzaicini draugus', invP: 'Tavs kods: {c}. Draugi, kas pievienojas ar to, tev dod nozīmīti.', copy: 'Kopēt saiti', copied: 'Nokopēts ✓', joined: 'Pievienojušies: {n}',
      about: 'Par MYKARR', load: 'Ielādē…', err: 'Neizdevās ielādēt. Pārbaudi internetu.', retry: 'Mēģināt vēlreiz', done: 'Gatavs ✓', weekdays: ['svētdiena', 'pirmdiena', 'otrdiena', 'trešdiena', 'ceturtdiena', 'piektdiena', 'sestdiena'] },
    en: { welcomeH: 'Welcome to MYKARR!', welcomeP: 'Add your car and this page shows everything about it:', wl1: '⛽ Fill-ups, consumption and monthly costs', wl2: '🔔 Reminders for service, insurance and inspection', wl3: '🗺 The cheapest fuel near you',
      invJoinedOne: 'friend joined', invJoinedMany: 'friends joined', invZero: 'No one yet. Be the first to bring a friend!', invNext: '{n} more to 📣 {b} level {l}', invMax: 'Every “{b}” level earned 🎉', invCover: '🎁 Reward: the “{c}” cover', invShare: '📤 Share', invCode: 'Your code', invWhy: 'Friends get car tracking, the price map and reminders. You get badges and covers.', shareText: 'Join me on MYKARR: car costs, reminders and the cheapest fuel map. My code: {c}',
      addH: 'What to add?', addReminder: '🔔 Reminder', addTicket: '🎫 Ticket', addMileage: '📍 Mileage', addNewCar: '🚗 New car', spotPick: '📍 Pick a street', spotH: 'Where to show prices?', spotP: 'Type a street or place and we show the cheapest stations around it.', spotPh: 'e.g. Lielirbes iela, Rīga', spotGo: 'Search', spotNone: 'Nothing found. Try adding the town.', spotClear: 'Back to my usual station', spotSearching: 'Searching…', spotCredit: 'Search: © OpenStreetMap', nearSpot: 'Around {p}, within {km} km', close: 'Close',
      hi: ['Good morning', 'Good afternoon', 'Good evening'], today: 'Today is {d}.', car: 'Your car', km: 'Mileage', month: 'This month', next: 'Next up', none: 'No reminders',
      garage: 'Open the garage', addFuel: '⛽ Fill-up', addService: '🔧 Service', noCar: 'No car in your garage yet.', addCar: '🚗 Add a car', noCarApp: 'Add a car in the MYKARR app and it shows up here.',
      fuelH: 'Cheapest {g} near you', fuelHAll: 'Cheapest {g} in Latvia', nearUsual: 'Around your usual station, within {km} km', nearMe: 'Around you, within {km} km', useLoc: '📍 Show near me',
      noPrices: 'No confirmed prices nearby yet.', map: 'Open the map →', fuelEv: 'You drive electric: charging points are on the map.', mapEv: 'Charging points on the map →',
      ptsH: 'Scout points', lvl: 'Level {n}', toNext: '{n} to the next', week: '+{n} this week', event: '🔥 On now: {t}', goal: 'Next badge: {t}', badges: 'All badges →',
      ptsHow: 'Confirmed prices, 👍 and ratings on the map give points.',
      newsH: 'News', inviteH: 'You\'re invited', inviteShare: '{n} invites you to share “{c}”.', inviteTransfer: '{n} wants to hand “{c}” over to you.', accept: 'Accept', decline: 'Decline',
      invH: 'Invite friends', invP: 'Your code: {c}. Friends who join with it earn you a badge.', copy: 'Copy link', copied: 'Copied ✓', joined: 'Joined: {n}',
      about: 'About MYKARR', load: 'Loading…', err: 'Couldn\'t load. Check your internet.', retry: 'Try again', done: 'Done ✓', weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] },
    ru: { welcomeH: 'Добро пожаловать в MYKARR!', welcomeP: 'Добавь своё авто, и здесь будет всё о нём:', wl1: '⛽ Заправки, расход и расходы за месяц', wl2: '🔔 Напоминания о сервисе, OCTA и техосмотре', wl3: '🗺 Самое дешёвое топливо рядом',
      invJoinedOne: 'друг присоединился', invJoinedMany: 'друзей присоединились', invJoinedFew: 'друга присоединились', invZero: 'Пока никого. Приведи первого друга!', invNext: 'Ещё {n} до значка 📣 «{b}», уровень {l}', invMax: 'Все уровни значка «{b}» получены 🎉', invCover: '🎁 Награда: обложка «{c}»', invShare: '📤 Поделиться', invCode: 'Твой код', invWhy: 'Друзья получают учёт авто, карту цен и напоминания. Ты получаешь значки и обложки.', shareText: 'Присоединяйся к MYKARR: расходы на авто, напоминания и карта самого дешёвого топлива. Мой код: {c}',
      addH: 'Что добавить?', addReminder: '🔔 Напоминание', addTicket: '🎫 Штраф', addMileage: '📍 Пробег', addNewCar: '🚗 Новое авто', spotPick: '📍 Выбрать улицу', spotH: 'Где показать цены?', spotP: 'Напиши улицу или место, и мы покажем самые дешёвые заправки вокруг.', spotPh: 'напр., Lielirbes iela, Rīga', spotGo: 'Искать', spotNone: 'Ничего не нашли. Попробуй добавить город.', spotClear: 'Назад к обычной заправке', spotSearching: 'Ищем…', spotCredit: 'Поиск: © OpenStreetMap', nearSpot: 'Вокруг {p}, до {km} км', close: 'Закрыть',
      hi: ['Доброе утро', 'Добрый день', 'Добрый вечер'], today: 'Сегодня {d}.', car: 'Твоё авто', km: 'Пробег', month: 'Этот месяц', next: 'Следующее', none: 'Нет напоминаний',
      garage: 'Открыть гараж', addFuel: '⛽ Заправка', addService: '🔧 Сервис', noCar: 'В гараже пока нет авто.', addCar: '🚗 Добавить авто', noCarApp: 'Добавь авто в приложении MYKARR, и оно появится здесь.',
      fuelH: 'Самый дешёвый {g} рядом', fuelHAll: 'Самый дешёвый {g} в Латвии', nearUsual: 'Вокруг твоей обычной заправки, до {km} км', nearMe: 'Вокруг тебя, до {km} км', useLoc: '📍 Показать рядом со мной',
      noPrices: 'Рядом пока нет подтверждённых цен.', map: 'Открыть карту →', fuelEv: 'У тебя электромобиль: зарядные станции на карте.', mapEv: 'Зарядные станции на карте →',
      ptsH: 'Очки скаута', lvl: 'Уровень {n}', toNext: 'ещё {n} до следующего', week: '+{n} на этой неделе', event: '🔥 Сейчас: {t}', goal: 'Следующий значок: {t}', badges: 'Все значки →',
      ptsHow: 'Очки дают подтверждённые цены, 👍 и оценки на карте.',
      newsH: 'Новости', inviteH: 'Тебя приглашают', inviteShare: '{n} приглашает тебя вместе ездить на «{c}».', inviteTransfer: '{n} хочет передать тебе «{c}».', accept: 'Принять', decline: 'Отклонить',
      invH: 'Пригласи друзей', invP: 'Твой код: {c}. Друзья, которые присоединятся с ним, принесут тебе значок.', copy: 'Копировать ссылку', copied: 'Скопировано ✓', joined: 'Присоединились: {n}',
      about: 'О MYKARR', load: 'Загрузка…', err: 'Не удалось загрузить. Проверь интернет.', retry: 'Попробовать снова', done: 'Готово ✓', weekdays: ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'] },
  };
  const w = (k, p) => String((W[lang()] || W.en)[k] ?? W.en[k] ?? k).replace(/\{(\w+)\}/g, (m, q) => (p && p[q] != null ? p[q] : m));
  const T = (k, p) => { const t = (window.APPT && ((APPT[lang()] && APPT[lang()][k]) || (APPT.en && APPT.en[k]))) || k; return String(t).replace(/\{(\w+)\}/g, (m, q) => (p && p[q] != null ? p[q] : m)); };
  const loc = () => ({ lv: 'lv-LV', en: 'en-GB', ru: 'ru-RU' }[lang()]);
  const num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const eur = (v) => new Intl.NumberFormat(loc(), { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v || 0);
  const parse = (s) => { if (s && typeof s === 'object') return s; try { return JSON.parse(s); } catch (_) { return null; } };
  const date = (s) => { if (!s) return null; const d = new Date(s); return isNaN(d) ? null : d; };
  const n0 = (v) => Number(v) || 0;
  const dist = (a, b, c, d) => { const t = Math.PI / 180, x = (d - b) * t * Math.cos(((a + c) / 2) * t), y = (c - a) * t; return Math.sqrt(x * x + y * y) * 6371; };
  const catLabel = (c) => { const k = 'cat' + String(c || '').replace(/[^A-Za-z]/g, ''); return (window.APPT && APPT.en[k]) ? T(k) : c || ''; };

  // ---- reminders, as ReminderEngine.evaluate (same as assets/garage.js)
  const addMonths = (d, m) => { const t = d.getMonth() + m, y = d.getFullYear() + Math.floor(t / 12), mo = ((t % 12) + 12) % 12; return new Date(y, mo, Math.min(d.getDate(), new Date(y, mo + 1, 0).getDate())); };
  const dayNum = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;
  function matches(rem, rec, all) {
    if (rec.reminderId != null) return rec.reminderId === rem.id;
    if (rec.category !== rem.category) return false;
    if (rem.keyword) return String(rec.title || '').toLowerCase().includes(rem.keyword.toLowerCase());
    return all.filter((r) => r.category === rem.category).length <= 1;
  }
  function evaluate(rem, recs, km, now, all) {
    const m = recs.filter((r) => matches(rem, r, all)).sort((a, b) => b.date - a.date);
    let lastDate = rem.baselineDate, lastKm = rem.baselineKm, fromRec = false;
    if (m.length && dayNum(m[0].date) >= dayNum(rem.baselineDate)) { lastDate = m[0].date; lastKm = m[0].mileage; fromRec = true; }
    let kmLeft = null, daysLeft = null, score = null, target = null;
    if (rem.intervalKm != null) { kmLeft = lastKm + rem.intervalKm - km; score = kmLeft / 1000; }
    if (!fromRec && rem.firstDueDate) target = rem.firstDueDate; else if (rem.intervalMonths != null) target = addMonths(lastDate, rem.intervalMonths);
    if (target) { daysLeft = Math.round(dayNum(target) - dayNum(now)); const ds = daysLeft / 14; score = score == null ? ds : Math.min(score, ds); }
    const status = (kmLeft != null && kmLeft < 0) || (daysLeft != null && daysLeft < 0) ? 'overdue'
      : (kmLeft != null && kmLeft <= 300) || (daysLeft != null && daysLeft <= 5) ? 'urgent' : (score ?? Infinity) <= 1 ? 'dueSoon' : 'ok';
    return { rem, status, kmLeft, daysLeft, score: score ?? Infinity };
  }
  const remSummary = (s) => {
    const p = [];
    if (s.kmLeft != null) p.push(s.kmLeft >= 0 ? T('kmLeft', { value: num(s.kmLeft) }) : T('kmOverdue', { value: num(-s.kmLeft) }));
    if (s.daysLeft != null) p.push(plural(s.daysLeft > 0 ? T('daysLeft') : s.daysLeft === 0 ? T('dueToday') : T('daysOverdue'), Math.abs(s.daysLeft)));
    return p.join(' • ') || T('reminderDone');
  };
  function plural(s, n) {
    const m = /^\{(\w+),\s*plural,\s*([\s\S]*)\}$/.exec(String(s).trim()); if (!m) return s.replace(/\{count\}/g, n);
    const forms = {}, re = /(=\d+|zero|one|two|few|many|other)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g; let f;
    while ((f = re.exec(m[2]))) forms[f[1]] = f[2];
    return (forms['=' + n] ?? forms[new Intl.PluralRules(loc()).select(n)] ?? forms.other ?? '').replace(/#|\{count\}/g, n);
  }
  const remTitle = (r) => { const t = r.title || catLabel(r.category); return /^(octa|kasko|ocpa)$/i.test(t.trim()) ? t.trim().toUpperCase() : t; };

  // ---- data
  let S = null, user = null;
  // the street picked in the fuel card (kept on this computer / phone only)
  function savedSpot() { try { const v = JSON.parse(localStorage.getItem('mk_home_spot') || 'null'); return v && isFinite(v.lat) && isFinite(v.lon) ? v : null; } catch (_) { return null; } }
  async function load() {
    const { data } = await sb.auth.getSession();
    if (!data.session) { document.documentElement.classList.remove('me-mode'); return null; }
    user = data.session.user;
    const uid = user.id;
    const one = (p) => p.then((r) => (r && r.error ? null : r ? r.data : null)).catch(() => null);
    const [prof, carRows, invites, news, pts, events, ref, edit, people, fuel] = await Promise.all([
      one(sb.from('profiles').select('nickname').eq('id', uid).maybeSingle()),
      one(sb.from('cars').select('id,owner_id,position,data')),
      one(sb.rpc('my_car_invites')), one(sb.rpc('active_announcements_for', { p_platform: DEVICE }).then((r) => (r && r.error ? sb.rpc('active_announcements') : r))), one(sb.rpc('my_scout_points')),
      one(sb.rpc('active_game_events')), one(sb.rpc('my_referral')), one(sb.rpc('web_edit_status')), one(sb.rpc('my_people_stats')),
      MK.loadFuel().catch(() => null),
    ]);
    const cars = (carRows || []).map((r) => { const d = parse(r.data) || {}; return { ...d, id: String(r.id), dataId: d.id ? String(d.id) : null, position: r.position ?? 0, shared: !!(r.owner_id && r.owner_id !== uid) }; })
      .sort((a, b) => a.position - b.position);
    let saved = null; try { saved = localStorage.getItem('mk_home_car'); } catch (_) {}
    let car = cars.find((c) => c.id === saved) || null;
    if (!car && cars.length > 1) {
      const mine = (await one(sb.from('car_items').select('car_id,updated_at').eq('created_by', uid).order('updated_at', { ascending: false }).limit(1))) || [];
      const last = mine[0] && cars.find((c) => c.id === String(mine[0].car_id) || c.dataId === String(mine[0].car_id));
      car = (last && !last.shared ? last : null) || cars.find((c) => !c.shared) || last || cars[0];
    }
    car = car || cars[0] || null;
    let items = [];
    if (car) items = (await one(sb.from('car_items').select('kind,data').in('car_id', [car.id, car.dataId].filter(Boolean)))) || [];
    return { uid, nick: prof && prof.nickname, cars, car, items: items.map((i) => ({ kind: i.kind, ...(parse(i.data) || {}) })),
      invites: invites || [], news: news || [], pts, events: events || [], ref: Array.isArray(ref) ? ref[0] : ref, edit: edit || {}, people: Array.isArray(people) ? people[0] : people, fuel, me: savedSpot() };
  }

  function carSummary() {
    const car = S.car; if (!car) return null;
    const by = (k) => S.items.filter((i) => i.kind === k);
    const fuel = by('fuel').map((f) => ({ ...f, date: date(f.date), cost: n0(f.cost), odometer: f.odometer == null ? null : n0(f.odometer) })).filter((f) => f.date);
    const services = by('service').map((r) => ({ ...r, date: date(r.date), mileage: n0(r.mileage), cost: n0(r.cost) })).filter((r) => r.date);
    const tickets = by('ticket').map((t) => ({ ...t, date: date(t.date), amount: n0(t.amount) })).filter((t) => t.date && ['paid', 'unpaid', undefined].includes(t.status));
    const readings = by('mileage').map((m) => ({ km: n0(m.km), date: date(m.date) })).filter((m) => m.date).sort((a, b) => a.date - b.date || a.km - b.km);
    const km = Math.max(n0(car.mileage), readings.length ? readings[readings.length - 1].km : 0, ...services.map((r) => r.mileage), ...fuel.filter((f) => !f.odometerEstimated).map((f) => f.odometer || 0), 0);
    const now = new Date(), inMonth = (d) => d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    const month = fuel.filter((f) => inMonth(f.date)).reduce((s, f) => s + f.cost, 0) + services.filter((r) => inMonth(r.date)).reduce((s, r) => s + r.cost, 0)
      + tickets.filter((t) => inMonth(t.date)).reduce((s, t) => s + t.amount, 0);
    const rems = by('reminder').map((r) => ({ ...r, baselineDate: date(r.baselineDate), baselineKm: n0(r.baselineKm), firstDueDate: date(r.firstDueDate),
      intervalKm: r.intervalKm == null ? null : n0(r.intervalKm), intervalMonths: r.intervalMonths == null ? null : n0(r.intervalMonths) })).filter((r) => r.baselineDate);
    const states = rems.map((r) => evaluate(r, services, km, now, rems)).sort((a, b) => a.score - b.score);
    // the fuel to show: this car's last grade, else from its fuel type
    const last = fuel.filter((f) => f.grade).sort((a, b) => b.date - a.date)[0];
    const grade = car.fuel === 'electric' ? null : (last && last.grade) || ({ diesel: 'diesel', lpg: 'lpg' }[car.fuel] || '95');
    // usual station = most fill-ups in the last 90 days
    const cnt = new Map(); fuel.filter((f) => f.stationId && Date.now() - f.date < 90 * 864e5).forEach((f) => cnt.set(f.stationId, (cnt.get(f.stationId) || 0) + 1));
    const usual = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0];
    return { km, month, next: states[0] || null, grade, usual: usual ? usual[0] : null };
  }

  const closedNews = () => { try { return JSON.parse(localStorage.getItem('mk_news_closed') || '[]'); } catch (_) { return []; } };

  // ---- drawing
  const card = (cls, html) => `<div class="pf-card pf-pad me-card ${cls}">${html}</div>`;
  function render() {
    if (!S) { root.innerHTML = `<div class="pf-loading">${esc(w('load'))}</div>`; return; }
    const now = new Date(), L = lang(), C = carSummary();
    const dstr = ((W[lang()] || W.en).weekdays)[now.getDay()] + ', ' + now.toLocaleDateString(loc(), { day: 'numeric', month: 'long' });
    const closed = closedNews();
    const news = S.news.filter((a) => !closed.includes(a.id)).map((a) => ({ id: a.id, t: a['title_' + L] || a.title_en || a.title_lv, b: a['body_' + L] || a.body_en || a.body_lv, u: a.link_url, k: a.kind }));
    const parts = [];
    // by the time of day, so no "Sveiks / Sveika" (the app doesn't know anyone's gender)
    const h = now.getHours(), hi = (W[lang()] || W.en).hi[h >= 5 && h < 11 ? 0 : h >= 11 && h < 18 ? 1 : 2];
    parts.push(`<div class="me-hello"><h1>${esc(S.nick ? hi + ', ' + S.nick + '!' : hi + '!')}</h1><p class="pf-muted">${esc(w('today', { d: dstr }))}</p></div>`);
    // car invitations first: they wait for an answer
    if (S.invites.length) parts.push(card('me-inv', `<h2 class="pf-h">🤝 ${esc(w('inviteH'))}</h2>${S.invites.map((i) => {
      const c = parse(i.car_data) || {}, name = c.nickname || [c.make, c.model].filter(Boolean).join(' ');
      return `<div class="me-invrow"><span>${esc(w(i.kind === 'transfer' ? 'inviteTransfer' : 'inviteShare', { n: i.from_name || '', c: name }))}</span>
        <span><button class="pf-btn" data-inv="${esc(i.id)}" data-ok="1">${esc(w('accept'))}</button> <button class="pf-btn2" data-inv="${esc(i.id)}" data-ok="0">${esc(w('decline'))}</button></span></div>`; }).join('')}`));
    if (news.length) parts.push(`<div class="me-news">${news.map((a) => `<div class="me-newsi k-${esc(a.k)}"><b>${esc(a.t)}</b>${a.b ? `<span>${esc(a.b)}</span>` : ''}${/^https:\/\//.test(a.u || '') ? `<a href="${esc(a.u)}" target="_blank" rel="noopener">↗</a>` : ''}<button class="me-x" data-close="${esc(a.id)}" aria-label="✕">✕</button></div>`).join('')}</div>`);
    // the car
    if (S.car) {
      const c = S.car, name = c.nickname || [c.make, c.model].filter(Boolean).join(' ');
      const nx = C.next;
      parts.push(card('me-car', `<div class="me-carh"><div><div class="pf-muted pf-small">${esc(w('car'))}</div><h2>${esc(name)}${c.shared ? ' 👥' : ''}</h2></div>
        ${c.plate ? `<div class="gr-plate"><b>LV</b>${esc(String(c.plate).toUpperCase())}</div>` : ''}</div>
        <div class="me-nums"><div><span>${esc(w('km'))}</span><b>${num(C.km)} <small>km</small></b></div><div><span>${esc(w('month'))}</span><b>${esc(eur(C.month))}</b></div>
          <div class="me-next ${nx ? nx.status : ''}"><span>${esc(w('next'))}</span><b>${esc(nx ? remTitle(nx.rem) : '–')}</b><em>${esc(nx ? remSummary(nx) : w('none'))}</em></div></div>
        ${S.cars.length > 1 ? `<div class="me-cars">${S.cars.map((x) => `<button data-car="${esc(x.id)}" class="${x.id === c.id ? 'on' : ''}">${esc(x.nickname || [x.make, x.model].filter(Boolean).join(' '))}${x.shared ? ' 👥' : ''}</button>`).join('')}</div>` : ''}
        <div class="me-acts"><a class="pf-btn2" href="garage?car=${encodeURIComponent(c.id)}">${esc(w('garage'))} →</a></div>`));
    } else {
      parts.push(card('me-car me-welcome', `<h2 class="pf-h">👋 ${esc(w('welcomeH'))}</h2><p class="pf-muted">${esc(w('welcomeP'))}</p>
        <ul class="me-wl"><li>${esc(w('wl1'))}</li><li>${esc(w('wl2'))}</li><li>${esc(w('wl3'))}</li></ul>
        ${S.edit.allowed ? `<a class="pf-btn" href="garage?add=car">${esc(w('addCar'))}</a>` : `<p class="pf-muted pf-small">${esc(w('noCarApp'))}</p>`}`));
    }
    // fuel prices for this person
    parts.push(fuelCard(C));
    // right column: scout points + next badge, then the invite code
    const side = [pointsCard()];
    if (S.ref && S.ref.code) side.push(inviteCard());
    parts.push(`<div class="me-col">${side.join('')}</div>`);
    parts.push(`<p class="me-about"><a href="/?about=1">${esc(w('about'))}</a></p>`);
    root.innerHTML = `<div class="me-grid">${parts.join('')}</div>${S.edit.allowed ? `<button class="ge-fab me-fab" data-me="add" aria-label="+">＋</button>` : ''}`;
  }

  function fuelCard(C) {
    if (C && !C.grade) return card('me-fuel', `<h2 class="pf-h">⚡ ${esc(w('fuelEv'))}</h2><a href="map" class="pf-btn2">${esc(w('mapEv'))}</a>`);
    const grade = (C && C.grade) || '95', F = S.fuel;
    const gl = MK.gradeLabel(grade);
    if (!F) return card('me-fuel', `<h2 class="pf-h">⛽ ${esc(w('fuelHAll', { g: gl }))}</h2><p class="pf-muted">${esc(w('err'))}</p>`);
    const usual = C && C.usual && F.byId.get(C.usual);
    const centre = S.me || (usual ? { lat: usual.lat, lon: usual.lon } : null);
    const R = 10;
    let list = F.stations.map((s) => { const p = (F.priced[s.id] || {})[grade]; return p && !MK.isGuess(p) ? { s, p: Number(p.price), d: centre ? dist(centre.lat, centre.lon, s.lat, s.lon) : null } : null; }).filter(Boolean);
    if (centre) list = list.filter((x) => x.d <= R);
    list.sort((a, b) => a.p - b.p || (a.d ?? 0) - (b.d ?? 0));
    const top = list.slice(0, 5);
    const head = centre ? w('fuelH', { g: gl }) : w('fuelHAll', { g: gl });
    const sub = S.me ? w('nearSpot', { p: S.me.label || '', km: R }) : usual ? w('nearUsual', { km: R }) : '';
    return card('me-fuel', `<div class="me-fuelh"><div><h2 class="pf-h">⛽ ${esc(head)}</h2>${sub ? `<div class="pf-muted pf-small">${esc(sub)}</div>` : ''}</div>
      <button class="pf-btn2" data-me="spot">${esc(S.me ? '✏️ ' + (S.me.label || w('spotPick')) : w('spotPick'))}</button></div>
      ${top.length ? `<div class="me-prices">${top.map((x, i) => `<a class="me-price${i === 0 ? ' best' : ''}" href="map?s=${encodeURIComponent(x.s.id)}">
        <b>${x.p.toFixed(3)}</b><span><strong>${esc(x.s.brand || x.s.name || '')}</strong> ${esc(x.s.address || '')}</span>${x.d != null ? `<em>${x.d.toFixed(1)} km</em>` : ''}</a>`).join('')}</div>`
        : `<p class="pf-muted">${esc(w('noPrices'))}</p>`}
      <a class="me-more" href="map">${esc(w('map'))}</a>`);
  }

  // invite card: how many friends came, the next Ambassador level (1 / 3 / 10 like achievements.dart) and its cover
  function inviteCard() {
    const code = S.ref.code, link = 'https://mykarr.app/invite?c=' + encodeURIComponent(code) + '&ref=home';
    const pe = S.people || {}, n = Math.max(Number(pe.invited_joined) || 0, Number(S.ref.joined) || 0);
    const steps = [1, 3, 10], lvl = steps.filter((x) => n >= x).length, next = steps[lvl];
    const badge = T('bAmbassador'), coverName = (k) => T(k === 1 ? 'coverOnAir' : 'coverConvoy');
    const prevStep = lvl ? steps[lvl - 1] : 0, frac = next ? (n - prevStep) / (next - prevStep) : 1;
    const dots = steps.map((x, i) => `<i class="${n >= x ? 'on' : ''}" title="${x}">${i + 1}</i>`).join('');
    return card('me-invite', `<h2 class="pf-h">🎟 ${esc(w('invH'))}</h2>
      <div class="me-invtop"><div class="me-invn"><b>${num(n)}</b><span>${esc(w({ one: 'invJoinedOne', few: lang() === 'ru' ? 'invJoinedFew' : 'invJoinedMany' }[new Intl.PluralRules(loc()).select(n)] || 'invJoinedMany'))}</span></div>
        <div class="me-invlv">${dots}</div></div>
      ${n ? '' : `<p class="pf-muted pf-small">${esc(w('invZero'))}</p>`}
      <div class="me-invprog"><div class="pf-bar"><i style="width:${Math.round(Math.max(0.04, frac) * 100)}%"></i></div>
        <div class="pf-small">${esc(next ? w('invNext', { n: next - n, l: lvl + 1, b: badge }) : w('invMax', { b: badge }))}</div>
        ${next && (lvl === 0 || lvl === 2) ? `<div class="pf-muted pf-small">${esc(w('invCover', { c: coverName(lvl === 0 ? 1 : 3) }))}</div>` : ''}</div>
      <div class="me-invcode"><span class="pf-muted pf-small">${esc(w('invCode'))}</span><b>${esc(code)}</b></div>
      <p class="pf-muted pf-small">${esc(w('invWhy'))}</p>
      <div class="me-acts">${navigator.share ? `<button class="pf-btn" data-share="${esc(link)}" data-code="${esc(code)}">${esc(w('invShare'))}</button>` : ''}<button class="${navigator.share ? 'pf-btn2' : 'pf-btn'}" data-copy="${esc(link)}">🔗 ${esc(w('copy'))}</button></div>`);
  }

  function pointsCard() {
    const P = S.pts;
    let goal = null; try { const g = JSON.parse(localStorage.getItem('mk_next_goal') || 'null'); if (g && g.uid === S.uid) goal = g; } catch (_) {}
    const ev = S.events.find((e) => date(e.starts_at) <= new Date() && (!e.ends_at || date(e.ends_at) > new Date()));
    const evTitle = ev ? ((ev.title && (ev.title[lang()] || ev.title.en || ev.title.lv)) || (ev.multiplier > 1 ? '×' + ev.multiplier : '+' + (ev.extra || 0))) : '';
    let body;
    if (P && P.total != null) {
      const lvl = P.level || {}, next = lvl.next != null ? Math.max(0, lvl.next - P.total) : null;
      const frac = lvl.next != null && lvl.next > lvl.from ? Math.min(1, (P.total - lvl.from) / (lvl.next - lvl.from)) : 1;
      body = `<div class="me-pts"><b>${num(P.total)}</b><div><div>${esc(w('lvl', { n: lvl.level ?? 0 }))}${next != null ? ' · ' + esc(w('toNext', { n: num(next) })) : ''}</div>
        <div class="pf-bar"><i style="width:${Math.round(frac * 100)}%"></i></div>${P.week ? `<div class="pf-muted pf-small">${esc(w('week', { n: num(P.week) }))}</div>` : ''}</div></div>`;
    } else body = `<p class="pf-muted">${esc(w('ptsHow'))}</p>`;
    return card('me-pts-card', `<h2 class="pf-h">🏅 ${esc(w('ptsH'))}</h2>${body}
      ${ev ? `<div class="me-event">${esc(w('event', { t: evTitle }))}</div>` : ''}
      ${goal ? `<div class="me-goal"><span class="me-gi">${esc(goal.icon || '🏅')}</span><div><div>${esc(w('goal', { t: goal.title }))}</div><div class="pf-bar"><i style="width:${Math.round((goal.fraction || 0) * 100)}%"></i></div>
        <div class="pf-muted pf-small">${esc(goal.text || '')} · ${num(goal.progress || 0)} / ${num(goal.target || 0)}</div></div></div>` : ''}
      <a class="me-more" href="profile">${esc(w('badges'))}</a>`);
  }

  // ---- events
  root.addEventListener('click', async (e) => {
    const inv = e.target.closest('[data-inv]');
    if (inv) {
      inv.disabled = true;
      const { error } = await sb.rpc('answer_car_invite', { p_invite_id: inv.dataset.inv, p_accept: inv.dataset.ok === '1' });
      if (error) { inv.disabled = false; alert(w('err')); return; }
      S = await load(); render(); return;
    }
    const cl = e.target.closest('[data-close]');
    if (cl) { const ids = closedNews(); ids.push(Number(cl.dataset.close)); try { localStorage.setItem('mk_news_closed', JSON.stringify(ids.slice(-50))); } catch (_) {} render(); return; }
    const sw = e.target.closest('[data-car]');
    if (sw) { try { localStorage.setItem('mk_home_car', sw.dataset.car); } catch (_) {} S = await load(); render(); return; }
    const sh = e.target.closest('[data-share]');
    if (sh) { try { await navigator.share({ title: 'MYKARR', text: w('shareText', { c: sh.dataset.code }), url: sh.dataset.share }); } catch (_) {} return; }
    const cp = e.target.closest('[data-copy]');
    if (cp) { try { await navigator.clipboard.writeText(cp.dataset.copy); cp.textContent = w('copied'); } catch (_) { prompt('', cp.dataset.copy); } return; }
    if (e.target.closest('[data-retry]')) start();
  });
  document.addEventListener('mk:lang', () => render());

  // ---- small window: the + menu and the street picker
  let modal = null;
  function openSheet(html) {
    if (!modal) {
      modal = document.createElement('div'); modal.className = 'pf-modal'; modal.innerHTML = '<div class="pf-sheet"></div>';
      document.body.appendChild(modal);
      modal.addEventListener('click', (e) => { if (e.target === modal || e.target.closest('[data-me="close"]')) closeSheet(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
    }
    modal.firstChild.innerHTML = html; modal.classList.add('on');
    return modal.firstChild;
  }
  const closeSheet = () => { if (modal) modal.classList.remove('on'); };
  const sheetHead = (t) => `<div class="gr-det-h"><h2>${esc(t)}</h2><button class="iconbtn" data-me="close" aria-label="${esc(w('close'))}">✕</button></div>`;

  function addMenu() {
    const c = S.car;
    const link = (k) => 'garage?' + (c ? 'car=' + encodeURIComponent(c.id) + '&' : '') + 'add=' + k;
    const opts = c ? [['fuel', w('addFuel')], ['service', w('addService')], ['reminder', w('addReminder')], ['ticket', w('addTicket')], ['mileage', w('addMileage')], ['car', w('addNewCar')]]
      : [['car', w('addCar')]];
    const name = c ? (c.nickname || [c.make, c.model].filter(Boolean).join(' ')) : '';
    openSheet(`<div class="ge-form">${sheetHead(w('addH'))}${name ? `<div class="pf-muted pf-small" style="margin-bottom:10px">${esc(name)}${c.shared ? ' 👥' : ''}</div>` : ''}
      <div class="ge-menu">${opts.map(([k, t]) => { const m = t.match(/^(\S+)\s+(.*)$/); return `<a href="${esc(link(k))}"><span>${esc(m ? m[1] : '')}</span>${esc(m ? m[2] : t)}</a>`; }).join('')}</div></div>`);
  }

  function spotPicker() {
    const el = openSheet(`<div class="ge-form">${sheetHead(w('spotH'))}<p class="pf-muted">${esc(w('spotP'))}</p>
      <form class="me-spotf"><input type="search" name="q" placeholder="${esc(w('spotPh'))}" autocomplete="street-address" value="${esc(S.me && S.me.q || '')}"><button class="pf-btn" type="submit">${esc(w('spotGo'))}</button></form>
      <div class="me-spotres"></div>
      ${S.me ? `<button class="linkbtn" data-me="spotclear">↩ ${esc(w('spotClear'))}</button>` : ''}
      <div class="pf-muted pf-small" style="margin-top:12px">${esc(w('spotCredit'))}</div></div>`);
    const f = el.querySelector('form'), res = el.querySelector('.me-spotres');
    setTimeout(() => f.q.focus(), 50);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = f.q.value.trim(); if (q.length < 3) return;
      res.innerHTML = `<p class="pf-muted">${esc(w('spotSearching'))}</p>`;
      try {
        // OpenStreetMap's search, only when the button is pressed (their rules: no search-as-you-type)
        const u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=lv&limit=6&addressdetails=0&accept-language=' + lang() + '&q=' + encodeURIComponent(q);
        const list = await fetch(u).then((r) => r.json());
        if (!Array.isArray(list) || !list.length) { res.innerHTML = `<p class="pf-muted">${esc(w('spotNone'))}</p>`; return; }
        res.innerHTML = list.map((r, i) => { const parts = String(r.display_name || '').split(', ');
          return `<button class="me-spot" data-i="${i}"><b>${esc(parts.slice(0, 2).join(', '))}</b><span>${esc(parts.slice(2, 5).join(', '))}</span></button>`; }).join('');
        res.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => {
          const r = list[Number(b.dataset.i)], parts = String(r.display_name || '').split(', ');
          const label = parts[0] && /^\d/.test(parts[0]) && parts[1] ? parts[1] + ' ' + parts[0] : parts[0];
          S.me = { lat: Number(r.lat), lon: Number(r.lon), label, q };
          try { localStorage.setItem('mk_home_spot', JSON.stringify(S.me)); } catch (_) {}
          closeSheet(); render();
        }));
      } catch (_) { res.innerHTML = `<p class="pf-muted">${esc(w('err'))}</p>`; }
    });
  }

  root.addEventListener('click', (e) => {
    const m = e.target.closest('[data-me]'); if (!m) return;
    if (m.dataset.me === 'add') addMenu();
    else if (m.dataset.me === 'spot') spotPicker();
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-me="spotclear"]')) return;
    S.me = null; try { localStorage.removeItem('mk_home_spot'); } catch (_) {}
    closeSheet(); render();
  });

  async function start() {
    render();
    try { S = await load(); if (!S) return; render(); }
    catch (err) { console.error(err); root.innerHTML = `<div class="pf-loading">${esc(w('err'))}<br><br><button class="pf-btn2" data-retry>${esc(w('retry'))}</button></div>`; }
  }
  start();
})();
