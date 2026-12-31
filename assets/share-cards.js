/* MYKARR share cards (2026-12-31, owner: "all 5, how you imagined it").
   People make a picture about their own driving and share it; every card carries their invite code and a QR to
   mykarr.app/invite?c=CODE&ref=card-<type>, so Stats show which cards bring people and joins count for Ambassador.
   Cards: car (trading card), savings (paid vs the map's average that day), recap (month / year), badge, scout.
   Opened from profile.js: ShareCards.open(ctx, {type, badge}). Everything is drawn in the browser, nothing is uploaded. */
(function () {
  'use strict';
  const F = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  const ACC = '#0DD8BF', GOLD = '#F2C230';
  const LEVEL_COLORS = ['#CD7F32', '#B8C2CC', '#F2C230', '#7FD1E6', '#B98CFF'];
  const LVL_ICON = ['🌱', '🧭', '🥾', '🗺️', '🚩', '👑'];

  // ------------------------------------------------------------------ texts
  const CT = {
    lv: {
      title: 'Kopīgo kartīti', intro: 'Izveido bildi par savu braukšanu un kopīgo to. Uz katras kartītes ir tavs ielūguma kods: kas pievienojas ar to, skaitās tavai Vēstnieka nozīmītei.',
      types: { car: '🚗 Mana mašīna', savings: '💶 Ietaupīju', recap: '📅 Mans periods', badge: '🏅 Nozīmīte', scout: '🔍 Skauts' },
      size: 'Izmērs', post: 'Ieraksts 4:5', story: 'Stāsts 9:16', square: 'Kvadrāts', lang: 'Valoda', share: '📤 Kopīgot', download: '⬇ Lejupielādēt', close: 'Aizvērt',
      car: 'Mašīna', period: 'Periods', numbers: 'Skaitļi uz kartītes (līdz {n}, secībā, kā izvēlēti)', alsoShow: 'Vēl rādīt', odo: 'odometrs',
      cs: { photo: 'Bildi', badges: 'Nozīmītes', model: 'Modeli', year: 'Gadu', fuel: 'Degvielu' }, badgePick: 'Nozīmīte', hide: 'Rādīt uz kartītes', showName: 'Manu vārdu', showCode: 'Ielūguma kodu',
      kmWith: 'km ar MYKARR', fills: 'uzpildes', per100: '€ uz 100 km', cons: 'l uz 100 km', consKwh: 'kWh uz 100 km', mods: 'uzlabojumi', services: 'apkopes', spent: '€ kopā',
      noCars: 'Garāžā vēl nav mašīnu. Pievieno mašīnu lietotnē.',
      saved: 'ietaupīju degvielai', savedSub: 'salīdzinot ar vidējo cenu MYKARR kartē tajā dienā', perL: 'vidēji litrā', compared: 'salīdzinātas uzpildes', litres: 'litri',
      noSave: 'Šim periodam nav ko salīdzināt: vajag uzpildes ar izvēlētu staciju un degvielas veidu, un kartē tajā dienā apstiprinātu cenu.',
      notSaved: 'Šoreiz maksāji vidēji {c} c/l vairāk nekā kartes vidējā cena. Kartē atradīsi lētākas stacijas, un nākamreiz kartīte būs gatava!',
      periods: { month: 'Šis mēnesis', lastMonth: 'Iepriekšējais mēnesis', year: 'Šis gads', lastYear: 'Iepriekšējais gads', all: 'Viss laiks' },
      recapT: 'Mans {p} ar MYKARR', km: 'km', fillsN: 'uzpildes', eur: '€ par auto', favSt: 'mīļākā stacija', busy: 'biežāk tankoju', badgesN: 'jaunas nozīmītes', points: 'skauta punkti', litresN: 'litri',
      noRecap: 'Šajā periodā vēl nav ierakstu.',
      unlocked: 'Nozīmīte atslēgta!', secretB: 'Slepenā nozīmīte', level: '{n}. līmenis', on: 'Nopelnīta {d}', noBadge: 'Vēl nav nopelnītu nozīmīšu.',
      levels: ['Bronza', 'Sudrabs', 'Zelts', 'Platīns', 'Dimants'],
      scoutT: 'MYKARR skauts', lvl: 'līmenis', total: 'punkti kopā', month: 'šomēnes', priced: 'stacijās ziņotas cenas', given: '👍 iedoti', got: '👍 saņemti', in: '{c}',
      noScout: 'Vēl nav skauta punktu. Ziņo vai apstiprini cenas kartē lietotnē.',
      join: 'Pievienojies ar manu kodu', code: 'Kods', scan: 'Noskenē', footer: 'Auto izdevumi, atgādinājumi un degvielas cenas',
      months: ['janvāris', 'februāris', 'marts', 'aprīlis', 'maijs', 'jūnijs', 'jūlijs', 'augusts', 'septembris', 'oktobris', 'novembris', 'decembris'],
      monthsLoc: ['janvāris', 'februāris', 'marts', 'aprīlis', 'maijs', 'jūnijs', 'jūlijs', 'augusts', 'septembris', 'oktobris', 'novembris', 'decembris'],
      yearW: '{y}. gads', allTime: 'viss laiks', shareText: 'Mans MYKARR 🚗 Pievienojies ar manu kodu {code}: {url}', made: 'Kartīte gatava!', shareFail: 'Kopīgot neizdevās: lejupielādēju bildi.',
      days: ['pirmdienās', 'otrdienās', 'trešdienās', 'ceturtdienās', 'piektdienās', 'sestdienās', 'svētdienās'],
    },
    en: {
      title: 'Share a card', intro: 'Make a picture about your driving and share it. Every card has your invite code: people who join with it count for your Ambassador badge.',
      types: { car: '🚗 My car', savings: '💶 I saved', recap: '📅 My month / year', badge: '🏅 Badge', scout: '🔍 Scout' },
      size: 'Size', post: 'Post 4:5', story: 'Story 9:16', square: 'Square', lang: 'Language', share: '📤 Share', download: '⬇ Download', close: 'Close',
      car: 'Car', period: 'Period', numbers: 'Numbers on the card (up to {n}, in the order you pick them)', alsoShow: 'Also show', odo: 'odometer',
      cs: { photo: 'Photo', badges: 'Badges', model: 'Model', year: 'Year', fuel: 'Fuel' }, badgePick: 'Badge', hide: 'Show on the card', showName: 'My name', showCode: 'Invite code',
      kmWith: 'km with MYKARR', fills: 'fill-ups', per100: '€ per 100 km', cons: 'l per 100 km', consKwh: 'kWh per 100 km', mods: 'mods', services: 'services', spent: '€ in total',
      noCars: 'No cars in your garage yet. Add one in the app.',
      saved: 'saved on fuel', savedSub: 'compared with the average price on the MYKARR map that day', perL: 'per litre on average', compared: 'fill-ups compared', litres: 'litres',
      noSave: 'Nothing to compare in this period: it needs fill-ups with a station and fuel grade picked, and a confirmed map price that day.',
      notSaved: 'This time you paid {c} c/l more than the map average. The map shows cheaper stations, and next time the card is yours!',
      periods: { month: 'This month', lastMonth: 'Last month', year: 'This year', lastYear: 'Last year', all: 'All time' },
      recapT: 'My {p} with MYKARR', km: 'km', fillsN: 'fill-ups', eur: '€ on the car', favSt: 'favourite station', busy: 'usual fill-up day', badgesN: 'new badges', points: 'scout points', litresN: 'litres',
      noRecap: 'No records in this period yet.',
      unlocked: 'Badge unlocked!', secretB: 'Secret badge', level: 'Level {n}', on: 'Earned {d}', noBadge: 'No badges earned yet.',
      levels: ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'],
      scoutT: 'MYKARR scout', lvl: 'level', total: 'points in total', month: 'this month', priced: 'stations priced', given: '👍 given', got: '👍 received', in: '{c}',
      noScout: 'No scout points yet. Report or confirm prices on the map in the app.',
      join: 'Join with my code', code: 'Code', scan: 'Scan', footer: 'Car costs, reminders and fuel prices',
      months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      monthsLoc: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      yearW: '{y}', allTime: 'all time', shareText: 'My MYKARR 🚗 Join with my code {code}: {url}', made: 'Card ready!', shareFail: 'Sharing didn\'t work: downloading the picture.',
      days: ['on Mondays', 'on Tuesdays', 'on Wednesdays', 'on Thursdays', 'on Fridays', 'on Saturdays', 'on Sundays'],
    },
    ru: {
      title: 'Поделиться карточкой', intro: 'Сделайте картинку о своих поездках и поделитесь ею. На каждой карточке ваш код приглашения: кто присоединится по нему, засчитывается вашему значку Посла.',
      types: { car: '🚗 Моя машина', savings: '💶 Экономия', recap: '📅 Мой месяц / год', badge: '🏅 Значок', scout: '🔍 Скаут' },
      size: 'Размер', post: 'Пост 4:5', story: 'Сторис 9:16', square: 'Квадрат', lang: 'Язык', share: '📤 Поделиться', download: '⬇ Скачать', close: 'Закрыть',
      car: 'Машина', period: 'Период', numbers: 'Цифры на карточке (до {n}, в порядке выбора)', alsoShow: 'Ещё показать', odo: 'пробег',
      cs: { photo: 'Фото', badges: 'Значки', model: 'Модель', year: 'Год', fuel: 'Топливо' }, badgePick: 'Значок', hide: 'Показать на карточке', showName: 'Моё имя', showCode: 'Код приглашения',
      kmWith: 'км с MYKARR', fills: 'заправок', per100: '€ на 100 км', cons: 'л на 100 км', consKwh: 'кВт·ч на 100 км', mods: 'доработок', services: 'обслуживаний', spent: '€ всего',
      noCars: 'В гараже пока нет машин. Добавьте машину в приложении.',
      saved: 'сэкономлено на топливе', savedSub: 'по сравнению со средней ценой на карте MYKARR в тот день', perL: 'в среднем на литре', compared: 'заправок сравнено', litres: 'литров',
      noSave: 'За этот период нечего сравнить: нужны заправки с выбранной станцией и видом топлива и подтверждённая цена на карте в тот день.',
      notSaved: 'В этот раз вы платили на {c} ц/л больше средней цены на карте. На карте есть станции дешевле, и в следующий раз карточка ваша!',
      periods: { month: 'Этот месяц', lastMonth: 'Прошлый месяц', year: 'Этот год', lastYear: 'Прошлый год', all: 'Всё время' },
      recapT: 'Мой {p} с MYKARR', km: 'км', fillsN: 'заправок', eur: '€ на машину', favSt: 'любимая станция', busy: 'обычно заправляюсь', badgesN: 'новых значков', points: 'очков скаута', litresN: 'литров',
      noRecap: 'За этот период пока нет записей.',
      unlocked: 'Значок получен!', secretB: 'Секретный значок', level: 'Уровень {n}', on: 'Получен {d}', noBadge: 'Пока нет значков.',
      levels: ['Бронза', 'Серебро', 'Золото', 'Платина', 'Бриллиант'],
      scoutT: 'Скаут MYKARR', lvl: 'уровень', total: 'очков всего', month: 'в этом месяце', priced: 'станций с ценами', given: '👍 дал', got: '👍 получил', in: '{c}',
      noScout: 'Пока нет очков скаута. Сообщайте или подтверждайте цены на карте в приложении.',
      join: 'Присоединяйся по моему коду', code: 'Код', scan: 'Сканируй', footer: 'Расходы на авто, напоминания и цены на топливо',
      months: ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'],
      monthsLoc: ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'],
      yearW: '{y} год', allTime: 'всё время', shareText: 'Мой MYKARR 🚗 Присоединяйся по моему коду {code}: {url}', made: 'Карточка готова!', shareFail: 'Не получилось поделиться: скачиваю картинку.',
      days: ['по понедельникам', 'по вторникам', 'по средам', 'по четвергам', 'по пятницам', 'по субботам', 'по воскресеньям'],
    },
  };
  const SIZES = { post: [1080, 1350], story: [1080, 1920], square: [1080, 1080] };

  // ------------------------------------------------------------------ state
  let C = null;            // context from profile.js
  const S = { type: 'car', size: 'post', lang: 'lv', car: null, period: 'month', badge: null, showName: true, showCode: true,
    carPick: null, carShow: { photo: true, badges: true, model: true, year: true, fuel: true }, recapPick: null };
  const MAX = { car: 4, recap: 6 };
  const cache = { carImg: new Map(), avatar: undefined, cover: undefined, prices: null, code: undefined, qr: new Map() };
  const t = () => CT[S.lang] || CT.en;
  const loc = () => ({ lv: 'lv-LV', en: 'en-GB', ru: 'ru-RU' }[S.lang]);
  const parse = (v) => { if (v == null) return null; if (typeof v === 'object') return v; try { return JSON.parse(v); } catch (_) { return null; } };
  const date = (s) => { if (!s) return null; const d = new Date(s); return isNaN(d) ? null : d; };
  const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const nf = (v, d) => Number(v).toLocaleString(loc(), { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  const dayKey = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

  // ------------------------------------------------------------------ data
  const me = () => C.P.user.id;
  const ownerOf = () => { const m = new Map(); C.P.cars.forEach((c) => { m.set(c.id, c._owner); m.set(c._rowId, c._owner); }); return m; };
  function myItems() {
    const own = ownerOf(), id = me();
    const ownCar = (cid) => { const o = own.get(String(cid)); return !o || o === id; };
    return C.P.items.map((it) => ({ ...it, d: parse(it.data) })).filter((it) => it.d)
      .filter((it) => it.kind === 'mileage' ? ownCar(it.car_id) : (it.created_by === id || (!it.created_by && ownCar(it.car_id))));
  }
  const carName = (c) => c.nickname || [c.make, c.model].filter(Boolean).join(' ') || '?';
  const carOf = (cid) => C.P.cars.find((c) => c.id === String(cid) || c._rowId === String(cid));
  const stationName = (f) => { const st = f.stationId && C.P.stations.get(f.stationId); return st ? (st.brand || st.name || '') : (f.station || '').trim(); };

  function periodRange(p) {
    const n = new Date(), y = n.getFullYear(), m = n.getMonth();
    if (p === 'month') return [new Date(y, m, 1), new Date(y, m + 1, 1)];
    if (p === 'lastMonth') return [new Date(y, m - 1, 1), new Date(y, m, 1)];
    if (p === 'year') return [new Date(y, 0, 1), new Date(y + 1, 0, 1)];
    if (p === 'lastYear') return [new Date(y - 1, 0, 1), new Date(y, 0, 1)];
    return [new Date(2000, 0, 1), new Date(y + 1, 0, 1)];
  }
  function periodName(p) {
    const [a] = periodRange(p), L = t();
    if (p === 'month' || p === 'lastMonth') return L.monthsLoc[a.getMonth()] + (S.lang === 'en' ? ' ' + a.getFullYear() : '');
    if (p === 'year' || p === 'lastYear') return L.yearW.replace('{y}', a.getFullYear());
    return L.allTime;
  }
  const inP = (d, r) => d && d >= r[0] && d < r[1];

  // The car card: every record of that car (like Profile stats per car), the owner's photo.
  function carStats(car) {
    const items = C.P.items.filter((it) => String(it.car_id) === car.id || String(it.car_id) === car._rowId).map((it) => ({ ...it, d: parse(it.data) })).filter((it) => it.d);
    const kind = (k) => items.filter((it) => it.kind === k).map((it) => it.d);
    const kms = kind('mileage').map((m) => +m.km || 0).filter((v) => v > 0).sort((a, b) => a - b);
    const km = kms.length > 1 ? kms[kms.length - 1] - kms[0] : 0;
    let spent = 0;
    kind('fuel').forEach((f) => { spent += +f.cost || 0; });
    kind('service').forEach((s) => { spent += +s.cost || 0; });
    kind('ticket').forEach((x) => { if (x.status === 'paid' || x.status === 'unpaid') spent += +x.amount || 0; });
    const cons = C.consumption(kind('fuel'));
    return { km, fills: kind('fuel').length, services: kind('service').length, mods: kind('modification').filter((m) => m.status === 'installed').length,
      spent, per100: km > 0 ? spent / km * 100 : null, cons: cons.cons, est: cons.est, odo: kms.length ? kms[kms.length - 1] : (+car.mileage || 0) };
  }

  // Savings: each of my fill-ups with a grade, litres and cost, vs the map's average for that grade on that day
  // (fuel_price_days: confirmed driver prices + the chains' own, like the price history chart).
  async function prices() {
    if (cache.prices) return cache.prices;
    const m = new Map();
    try {
      const { data } = await C.sb.rpc('fuel_price_days', { p_days: 365 });
      (data || []).forEach((r) => m.set(r.grade + '|' + r.day, +r.avg_price));
    } catch (_) {}
    return (cache.prices = m);
  }
  function savings(pm, r) {
    let saved = 0, litres = 0, n = 0, paidSum = 0, mapSum = 0;
    for (const it of myItems().filter((x) => x.kind === 'fuel')) {
      const f = it.d, d = date(f.date), a = +f.amount, cost = +f.cost;
      if (!inP(d, r) || !f.grade || !(a > 0) || !(cost > 0)) continue;
      const paid = cost / a; if (paid < 0.5 || paid > 4) continue;
      let avg = null;
      for (const off of [0, -1, 1]) { const x = new Date(d); x.setDate(x.getDate() + off); const v = pm.get(f.grade + '|' + dayKey(x)); if (v) { avg = v; break; } }
      if (avg == null) continue;
      saved += (avg - paid) * a; litres += a; n++; paidSum += paid * a; mapSum += avg * a;
    }
    return { saved, litres, n, perL: litres ? (mapSum - paidSum) / litres : 0 };
  }

  function recap(r) {
    const all = myItems(), L = t();
    const fills = all.filter((x) => x.kind === 'fuel').map((x) => x.d).filter((f) => inP(date(f.date), r));
    let eur = 0, litres = 0;
    fills.forEach((f) => { eur += +f.cost || 0; litres += C.P.cars.length && carOf(f.carId)?.fuel === 'electric' ? 0 : (+f.amount || 0); });
    all.filter((x) => x.kind === 'service').forEach((x) => { if (inP(date(x.d.date), r)) eur += +x.d.cost || 0; });
    all.filter((x) => x.kind === 'ticket').forEach((x) => { if (inP(date(x.d.date), r) && (x.d.status === 'paid' || x.d.status === 'unpaid')) eur += +x.d.amount || 0; });
    // km: per own car, the readings inside the period (highest minus the last one before it, else the lowest inside)
    let km = 0;
    const byCar = new Map();
    all.filter((x) => x.kind === 'mileage').forEach((x) => { const k = String(x.car_id); if (!byCar.has(k)) byCar.set(k, []); byCar.get(k).push({ km: +x.d.km || 0, d: date(x.d.date) }); });
    for (const list of byCar.values()) {
      const inside = list.filter((m) => inP(m.d, r) && m.km > 0), before = list.filter((m) => m.d && m.d < r[0] && m.km > 0).sort((a, b) => b.d - a.d)[0];
      if (!inside.length) continue;
      const hi = Math.max(...inside.map((m) => m.km)), lo = before ? before.km : Math.min(...inside.map((m) => m.km));
      if (hi > lo && hi - lo < 100000) km += hi - lo;
    }
    const st = new Map();
    fills.forEach((f) => { const n = stationName(f); if (n) { const k = fold(n); st.set(k, { name: n, n: ((st.get(k) || {}).n || 0) + 1 }); } });
    const fav = [...st.values()].sort((a, b) => b.n - a.n)[0];
    const dows = Array(7).fill(0); fills.forEach((f) => { const d = date(f.date); dows[(d.getDay() + 6) % 7]++; });
    const busy = fills.length >= 3 ? dows.indexOf(Math.max(...dows)) : -1;
    const badges = C.P.ach.badges.filter((b) => b.earnedOn && inP(b.earnedOn, r)).length;
    const pts = ((C.P.points || {}).weeks || []).filter((w) => inP(date(w.week), r)).reduce((a, w) => a + (+w.points || 0), 0);
    return { km, fills: fills.length, eur, litres, fav, busy, badges, pts, empty: !fills.length && !km && !eur };
  }

  // ------------------------------------------------------------------ pictures
  function loadImg(src) {
    return new Promise((ok) => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  }
  async function blobImg(bucket, path) {
    try { const { data, error } = await C.sb.storage.from(bucket).download(path); if (error || !data) return null; return await loadImg(URL.createObjectURL(data)); } catch (_) { return null; }
  }
  async function carImg(car) {
    if (!car.photoFile) return null;
    if (!cache.carImg.has(car.id)) cache.carImg.set(car.id, await blobImg('car-files', car._rowId + '/' + car.photoFile));
    return cache.carImg.get(car.id);
  }
  async function avatar() {
    if (cache.avatar === undefined) cache.avatar = C.P.profile.avatar_file ? await blobImg('avatars', C.P.user.id + '/' + C.P.profile.avatar_file) : null;
    return cache.avatar;
  }
  async function cover() {
    if (cache.cover === undefined) cache.cover = C.coverPreset ? await loadImg(C.coverPreset) : null;
    return cache.cover;
  }
  async function code() {
    if (cache.code !== undefined) return cache.code;
    try { const { data } = await C.sb.rpc('my_referral'); cache.code = (Array.isArray(data) ? data[0] : data)?.code || null; } catch (_) { cache.code = null; }
    return cache.code;
  }
  const inviteUrl = (c) => 'https://mykarr.app/invite?c=' + encodeURIComponent(c) + '&ref=card-' + S.type;
  let qrLib = null;
  function loadQr() {
    if (qrLib) return qrLib;
    qrLib = new Promise((ok) => {
      if (window.qrcode) return ok(window.qrcode);
      const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';
      s.onload = () => ok(window.qrcode || null); s.onerror = () => ok(null); document.head.appendChild(s);
    });
    return qrLib;
  }

  // ------------------------------------------------------------------ drawing helpers
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function fitText(g, text, max, size, weight) {
    let s = size; g.font = `${weight || 800} ${s}px ${F}`;
    while (g.measureText(text).width > max && s > 18) { s -= 2; g.font = `${weight || 800} ${s}px ${F}`; }
    return s;
  }
  function wrap(g, text, max) {
    const words = String(text).split(/\s+/), lines = []; let cur = '';
    for (const w of words) { const n = cur ? cur + ' ' + w : w; if (g.measureText(n).width > max && cur) { lines.push(cur); cur = w; } else cur = n; }
    if (cur) lines.push(cur); return lines;
  }
  function bg(g, W, H, tint) {
    const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#0b0f17'); gr.addColorStop(1, '#111827'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const glow = (x, y, r, c) => { const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, c); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H); };
    glow(W * 0.9, H * 0.08, W * 0.7, tint || 'rgba(13,216,191,.20)'); glow(W * 0.05, H * 0.95, W * 0.7, 'rgba(13,216,191,.10)');
  }
  function wordmark(g, W, y, size) {
    g.save(); g.font = `800 ${size}px ${F}`; g.letterSpacing = '6px'; g.textBaseline = 'alphabetic';
    const a = g.measureText('MY').width, b = g.measureText('KARR').width, x = (W - a - b) / 2;
    g.fillStyle = '#fff'; g.fillText('MY', x, y); g.fillStyle = ACC; g.fillText('KARR', x + a, y); g.restore();
  }
  function tile(g, x, y, w, h, val, label, color) {
    g.fillStyle = 'rgba(255,255,255,.06)'; rr(g, x, y, w, h, 26); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 2; g.stroke();
    g.fillStyle = color || ACC; rr(g, x, y + 22, 6, h - 44, 3); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    const vs = fitText(g, val, w - 64, Math.min(72, h * 0.36), 800), ls = Math.min(30, Math.max(20, h * 0.17)), vy = y + (h - ls - 10) / 2 + vs * 0.36;
    g.fillText(val, x + 34, vy);
    g.fillStyle = 'rgba(255,255,255,.66)'; fitText(g, label, w - 64, ls, 600); g.fillText(label, x + 34, vy + ls + 12);
  }
  function grid(g, items, x, y, w, h, cols) {
    const rows = Math.ceil(items.length / cols), gap = 22, tw = (w - gap * (cols - 1)) / cols, th = Math.min(250, (h - gap * (rows - 1)) / rows);
    const y0 = y + Math.max(0, (h - (th * rows + gap * (rows - 1))) / 2);
    items.forEach((it, i) => tile(g, x + (i % cols) * (tw + gap), y0 + Math.floor(i / cols) * (th + gap), tw, th, it[0], it[1], it[2]));
  }
  function drawCover(g, img, x, y, w, h) {
    const s = Math.max(w / img.width, h / img.height), iw = img.width * s, ih = img.height * s;
    g.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  }
  // The bottom strip: avatar + name, invite code, QR to the invite page.
  async function footer(g, W, H) {
    const L = t(), y0 = H - 230, pad = 64;
    g.fillStyle = 'rgba(255,255,255,.07)'; rr(g, pad - 16, y0, W - (pad - 16) * 2, 190, 34); g.fill();
    const cd = S.showCode ? await code() : null;
    let x = pad + 14;
    if (S.showName && !cd) {   // name only: avatar + name in the middle
      g.font = `800 40px ${F}`;
      const nm = C.P.profile.nickname, nw = Math.min(W - 400, g.measureText(nm).width), r = 54, tot = r * 2 + 26 + Math.max(nw, 200);
      x = (W - tot) / 2 + r * 2 + 26;
      const av = await avatar(), cx = (W - tot) / 2 + r, cy = y0 + 95;
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
      if (av) drawCover(g, av, cx - r, cy - r, r * 2, r * 2); else { g.fillStyle = ACC; g.fillRect(cx - r, cy - r, r * 2, r * 2); g.fillStyle = '#04221e'; g.font = `800 56px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((nm || '?').charAt(0).toUpperCase(), cx, cy + 3); }
      g.restore();
      g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; fitText(g, nm, W - 400, 40, 800); g.fillText(nm, x, y0 + 92);
      g.fillStyle = ACC; g.font = `800 32px ${F}`; g.fillText('mykarr.app', x, y0 + 140);
      return;
    }
    if (S.showName) {
      const av = await avatar(), r = 54, cx = x + r, cy = y0 + 95;
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
      if (av) drawCover(g, av, cx - r, cy - r, r * 2, r * 2); else { g.fillStyle = ACC; g.fillRect(cx - r, cy - r, r * 2, r * 2); g.fillStyle = '#04221e'; g.font = `800 56px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((C.P.profile.nickname || '?').charAt(0).toUpperCase(), cx, cy + 3); }
      g.restore(); x += r * 2 + 26;
    }
    const textMax = W - x - pad - (cd ? 190 : 20);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    if (S.showName) { g.fillStyle = '#fff'; fitText(g, C.P.profile.nickname, textMax, 40, 800); g.fillText(C.P.profile.nickname, x, y0 + (cd ? 74 : 92)); }
    if (cd) {
      g.fillStyle = 'rgba(255,255,255,.7)'; fitText(g, L.join, textMax, 26, 600); g.fillText(L.join, x, y0 + (S.showName ? 116 : 80));
      g.fillStyle = ACC; g.font = `800 40px ${F}`; g.letterSpacing = '6px'; g.fillText(cd, x, y0 + (S.showName ? 162 : 130)); g.letterSpacing = '0px';
      const q = await loadQr();
      if (q) {
        const qr = q(0, 'M'); qr.addData(inviteUrl(cd)); qr.make();
        const n = qr.getModuleCount(), size = 150, cell = size / n, qx = W - pad - 14 - size, qy = y0 + 20;
        g.fillStyle = '#fff'; rr(g, qx - 10, qy - 10, size + 20, size + 20, 16); g.fill(); g.fillStyle = '#0b0f17';
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect(qx + c * cell, qy + r * cell, Math.ceil(cell), Math.ceil(cell));
      }
    } else if (!S.showName) {
      g.fillStyle = 'rgba(255,255,255,.75)'; g.font = `600 30px ${F}`; g.textAlign = 'center'; g.fillText(L.footer, W / 2, y0 + 82);
      g.fillStyle = ACC; g.font = `800 36px ${F}`; g.fillText('mykarr.app', W / 2, y0 + 132);
    }
  }
  function head(g, W, top, title, sub) {
    wordmark(g, W, top, 46);
    g.textAlign = 'center'; g.fillStyle = '#fff'; const s = fitText(g, title, W - 140, 74, 800); g.fillText(title, W / 2, top + 30 + s);
    if (sub) { g.fillStyle = 'rgba(255,255,255,.65)'; fitText(g, sub, W - 160, 34, 600); g.fillText(sub, W / 2, top + 30 + s + 52); }
    return top + 30 + s + (sub ? 90 : 40);
  }
  function emptyCard(g, W, H, text) {
    g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,.8)'; g.font = `600 38px ${F}`;
    wrap(g, text, W - 200).forEach((l, i, a) => g.fillText(l, W / 2, H / 2 - (a.length - 1) * 27 + i * 54));
  }

  // Which numbers a card shows: the owner picks them (chips under the preview); null = the first ones that have a value.
  function carItems(car, st, L) {
    return [
      { k: 'km', v: nf(st.km), label: L.kmWith, ok: st.km > 0 },
      { k: 'fills', v: nf(st.fills), label: L.fills, ok: st.fills > 0 },
      { k: 'per100', v: st.per100 != null ? nf(st.per100, 2) : '', label: L.per100, ok: st.per100 != null },
      { k: 'cons', v: st.cons != null ? (st.est ? '≈ ' : '') + nf(st.cons, 1) : '', label: car.fuel === 'electric' ? L.consKwh : L.cons, ok: st.cons != null },
      { k: 'odo', v: nf(st.odo) + ' km', label: L.odo, ok: st.odo > 0 },
      { k: 'spent', v: nf(Math.round(st.spent)), label: L.spent, ok: st.spent > 0 },
      { k: 'services', v: nf(st.services), label: L.services, ok: st.services > 0 },
      { k: 'mods', v: nf(st.mods), label: L.mods, ok: st.mods > 0 },
    ];
  }
  function recapItems(x, L) {
    return [
      { k: 'km', v: nf(x.km), label: L.km, ok: x.km > 0 },
      { k: 'fills', v: nf(x.fills), label: L.fillsN, ok: true },
      { k: 'eur', v: '€' + nf(Math.round(x.eur)), label: L.eur, ok: x.eur > 0 },
      { k: 'litres', v: nf(Math.round(x.litres)), label: L.litresN, ok: x.litres >= 1 },
      { k: 'fav', v: x.fav ? x.fav.name : '', label: L.favSt, color: GOLD, ok: !!x.fav },
      { k: 'busy', v: x.busy >= 0 ? L.days[x.busy].replace(/^./, (c) => c.toUpperCase()) : '', label: L.busy, ok: x.busy >= 0 },
      { k: 'badges', v: '🏅 ' + nf(x.badges), label: L.badgesN, color: GOLD, ok: x.badges > 0 },
      { k: 'pts', v: '+' + nf(x.pts), label: L.points, ok: x.pts > 0 },
    ];
  }
  function picked(kind, all) {
    const key = kind + 'Pick', ok = all.filter((x) => x.ok).map((x) => x.k);
    if (!S[key]) return ok.slice(0, MAX[kind]);
    return S[key].filter((k) => ok.includes(k));
  }
  const curItems = () => {
    const L = t();
    if (S.type === 'car') { const car = C.P.cars.find((c) => c.id === S.car) || C.P.cars[0]; return car ? carItems(car, carStats(car), L) : []; }
    if (S.type === 'recap') return recapItems(recap(periodRange(S.period)), L);
    return [];
  };

  // ------------------------------------------------------------------ the five cards
  const DRAW = {
    async car(g, W, H) {
      const L = t(), car = C.P.cars.find((c) => c.id === S.car) || C.P.cars[0];
      if (!car) { wordmark(g, W, 110, 46); emptyCard(g, W, H, L.noCars); return false; }
      const st = carStats(car), img = S.carShow.photo ? (await carImg(car) || await cover()) : null;
      const ph = Math.round(H * (S.size === 'story' ? 0.42 : S.size === 'square' ? 0.40 : 0.44));
      // trading-card frame
      g.save(); rr(g, 40, 40, W - 80, H - 80, 44); g.clip();
      g.save(); g.beginPath(); g.rect(40, 40, W - 80, ph); g.clip();
      if (img) drawCover(g, img, 40, 40, W - 80, ph); else { g.fillStyle = '#18202e'; g.fillRect(40, 40, W - 80, ph); g.font = `${ph * 0.45}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🚗', W / 2, 40 + ph / 2); g.textBaseline = 'alphabetic'; }
      const fade = g.createLinearGradient(0, 40 + ph * 0.45, 0, 40 + ph); fade.addColorStop(0, 'rgba(11,15,23,0)'); fade.addColorStop(1, 'rgba(11,15,23,1)'); g.fillStyle = fade; g.fillRect(40, 40, W - 80, ph);
      g.restore(); g.restore();
      g.strokeStyle = GOLD; g.lineWidth = 6; rr(g, 40, 40, W - 80, H - 80, 44); g.stroke();
      g.strokeStyle = 'rgba(242,194,48,.35)'; g.lineWidth = 2; rr(g, 56, 56, W - 112, H - 112, 34); g.stroke();
      // corner wordmark pill
      g.fillStyle = 'rgba(11,15,23,.75)'; rr(g, 76, 76, 250, 70, 35); g.fill();
      g.save(); g.font = `800 34px ${F}`; g.letterSpacing = '5px'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#fff'; g.fillText('MY', 104, 112); g.fillStyle = ACC; g.fillText('KARR', 104 + g.measureText('MY').width, 112); g.restore();
      // badges earned (top 3)
      const show = S.carShow.badges ? (C.P.ach.showcase || []).slice(0, 3) : [];
      show.forEach((b, i) => { const cx = W - 116 - i * 92, cy = 111; g.fillStyle = 'rgba(11,15,23,.8)'; g.beginPath(); g.arc(cx, cy, 38, 0, Math.PI * 2); g.fill(); g.strokeStyle = b.color; g.lineWidth = 4; g.stroke();
        g.font = `40px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(b.icon, cx, cy + 2); });
      g.textBaseline = 'alphabetic';
      let y = 40 + ph - 20;
      g.textAlign = 'left'; g.fillStyle = '#fff'; const s = fitText(g, carName(car), W - 200, 84, 900); g.fillText(carName(car), 96, y);
      const sub = [S.carShow.model && car.nickname && [car.make, car.model].filter(Boolean).join(' '), S.carShow.year && car.year, S.carShow.fuel && T_fuel(car.fuel)].filter(Boolean).join(' · ');
      g.fillStyle = GOLD; fitText(g, sub, W - 200, 34, 700); g.fillText(sub, 96, y + 50);
      y += 90;
      const all = carItems(car, st, L), pick = picked('car', all);
      const items = pick.map((k) => all.find((x) => x.k === k)).filter(Boolean).map((x) => [x.v, x.label, x.color]);
      const gh = H - 260 - y - 30;
      if (items.length) grid(g, items.slice(0, MAX.car), 96, y, W - 192, gh, items.length === 1 ? 1 : 2);
      return true;
    },
    async savings(g, W, H) {
      const L = t(), pm = await prices(), r = periodRange(S.period), s = savings(pm, r);
      const top = head(g, W, 120, periodName(S.period).replace(/^./, (c) => c.toUpperCase()), null);
      if (!s.n) { emptyCard(g, W, H, L.noSave); return false; }
      if (s.saved <= 0) { emptyCard(g, W, H, L.notSaved.replace('{c}', nf(Math.abs(s.perL) * 100, 1))); return false; }
      const mid = (top + H - 260) / 2 - (S.size === 'square' ? 60 : 110);
      g.textAlign = 'center'; g.fillStyle = ACC; const big = '€' + nf(s.saved, 2);
      const bs = fitText(g, big, W - 160, S.size === 'square' ? 190 : 230, 900); g.fillText(big, W / 2, mid);
      g.fillStyle = '#fff'; fitText(g, L.saved, W - 160, 56, 800); g.fillText(L.saved, W / 2, mid + 96);
      g.fillStyle = 'rgba(255,255,255,.65)'; g.font = `600 30px ${F}`;
      wrap(g, L.savedSub, W - 240).forEach((l, i) => g.fillText(l, W / 2, mid + 150 + i * 40));
      const gy = mid + 250, gh = Math.min(220, H - 290 - gy);
      grid(g, [['−' + nf(s.perL * 100, 1) + ' c', L.perL], [nf(s.n), L.compared], [nf(Math.round(s.litres)), L.litres]], 80, gy, W - 160, gh, 3);
      return true;
    },
    async recap(g, W, H) {
      const L = t(), r = periodRange(S.period), x = recap(r);
      const top = head(g, W, 120, L.recapT.replace('{p}', periodName(S.period)), null);
      if (x.empty) { emptyCard(g, W, H, L.noRecap); return false; }
      const all = recapItems(x, L), pick = picked('recap', all);
      const list = pick.map((k) => all.find((i) => i.k === k)).filter(Boolean).map((i) => [i.v, i.label, i.color]).slice(0, S.size === 'square' ? 4 : 6);
      if (!list.length) return true;
      grid(g, list, 80, top + 10, W - 160, H - 270 - top - 30, list.length === 1 ? 1 : 2);
      return true;
    },
    async badge(g, W, H) {
      const L = t(), b = C.P.ach.by[S.badge] || (C.P.ach.badges.filter((x) => x.earned)[0]);
      if (!b || !b.earned) { wordmark(g, W, 110, 46); emptyCard(g, W, H, L.noBadge); return false; }
      wordmark(g, W, 120, 46);
      // One block (headline, medal, name, level, text, date) centred between the wordmark and the footer, sized to the card.
      const k = S.size === 'story' ? 1.3 : S.size === 'square' ? 0.85 : 1;
      const lv = b.cat === 'secret' ? L.secretB : b.single ? '' : L.levels[Math.min(4, b.level - 1)] + ' · ' + L.level.replace('{n}', b.level);
      const txt = C.badgeEarnedText(b, S.lang); g.font = `600 ${Math.round(32 * k)}px ${F}`;
      const lines = wrap(g, txt, W - 240).slice(0, 3);
      const R = Math.round((S.size === 'story' ? 290 : S.size === 'square' ? 150 : 210));
      const hHead = 60 * k, hMedal = 2 * R + 40 * k, hName = 90 * k, hLv = lv ? 58 * k : 0, hTxt = lines.length * 46 * k, hOn = b.earnedOn ? 62 * k : 0;
      const top = 160, bottom = H - 270, block = hHead + hMedal + hName + hLv + hTxt + hOn;
      let y = top + Math.max(0, (bottom - top - block) / 2);
      g.textAlign = 'center'; g.fillStyle = GOLD; g.font = `800 ${Math.round(44 * k)}px ${F}`; g.letterSpacing = '4px'; g.fillText(L.unlocked.toUpperCase(), W / 2, y + 44 * k); g.letterSpacing = '0px';
      y += hHead;
      const cx = W / 2, cy = y + 20 * k + R;
      g.save(); g.translate(cx, cy); for (let i = 0; i < 24; i++) { g.rotate(Math.PI / 12); g.fillStyle = i % 2 ? 'rgba(242,194,48,.10)' : 'rgba(13,216,191,.08)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-R * 0.18, -R * 2.2); g.lineTo(R * 0.18, -R * 2.2); g.closePath(); g.fill(); } g.restore();
      const rg = g.createRadialGradient(cx, cy - R * 0.3, R * 0.1, cx, cy, R); rg.addColorStop(0, '#2a3346'); rg.addColorStop(1, '#141a26');
      g.fillStyle = rg; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
      g.strokeStyle = b.color; g.lineWidth = Math.round(16 * k); g.stroke();
      g.font = `${R}px ${F}`; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(b.icon, cx, cy + R * 0.06); g.textBaseline = 'alphabetic';
      if (!b.single) { const br = 52 * k; g.fillStyle = b.color; g.beginPath(); g.arc(cx + R * 0.72, cy + R * 0.72, br, 0, Math.PI * 2); g.fill(); g.fillStyle = '#0b0f17'; g.font = `900 ${Math.round(br)}px ${F}`; g.textBaseline = 'middle'; g.fillText(String(b.level), cx + R * 0.72, cy + R * 0.72 + 3); g.textBaseline = 'alphabetic'; }
      y += hMedal;
      y += 76 * k; g.fillStyle = '#fff'; fitText(g, C.badgeTitle(b, S.lang), W - 160, Math.round(76 * k), 900); g.fillText(C.badgeTitle(b, S.lang), W / 2, y);
      y += hName - 76 * k;
      if (lv) { y += 44 * k; g.fillStyle = b.color; fitText(g, lv, W - 160, Math.round(38 * k), 800); g.fillText(lv, W / 2, y); y += hLv - 44 * k; }
      g.fillStyle = 'rgba(255,255,255,.72)'; g.font = `600 ${Math.round(32 * k)}px ${F}`;
      lines.forEach((l) => { y += 46 * k; g.fillText(l, W / 2, y - 8 * k); });
      if (b.earnedOn) { y += 54 * k; g.fillStyle = 'rgba(255,255,255,.5)'; g.font = `600 ${Math.round(28 * k)}px ${F}`; g.fillText(L.on.replace('{d}', b.earnedOn.toLocaleDateString(loc(), { day: 'numeric', month: 'long', year: 'numeric' })), W / 2, y); }
      return true;
    },
    async scout(g, W, H) {
      const L = t(), D = C.P.points, sc = C.P.scout || {};
      if (!D || !D.total) { wordmark(g, W, 110, 46); emptyCard(g, W, H, L.noScout); return false; }
      const lev = (D.level || {}).level || 0, name = (C.levelNames(S.lang) || [])[lev] || '';
      const city = (C.P.profile.city || '').trim();
      const top = head(g, W, 120, L.scoutT, city ? '📍 ' + city : null);
      const R = Math.min(S.size === 'story' ? 170 : 125, (H - 260 - top) * 0.2), cx = W / 2, cy = top + R + 40;
      const L2 = D.level || { from: 0, next: 50 }, frac = L2.next ? Math.min(1, (D.total - L2.from) / (L2.next - L2.from)) : 1;
      g.lineWidth = 22; g.strokeStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = ACC; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); g.stroke(); g.lineCap = 'butt';
      g.font = `${R * 0.95}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(LVL_ICON[lev] || '🔍', cx, cy + 4); g.textBaseline = 'alphabetic';
      let y = cy + R + 80; g.fillStyle = '#fff'; fitText(g, name, W - 160, 66, 900); g.fillText(name, W / 2, y);
      y += 50; g.fillStyle = 'rgba(255,255,255,.6)'; g.font = `600 30px ${F}`; g.fillText(L.lvl + ' ' + (lev + 1) + ' / 6', W / 2, y);
      const items = [[nf(D.total), L.total], ['+' + nf(D.month || 0), L.month]];
      if (sc.stations) items.push([nf(sc.stations), L.priced]);
      if (sc.confirmations_given) items.push([nf(sc.confirmations_given), L.given]);
      if (items.length < 4 && sc.confirmations_received) items.push([nf(sc.confirmations_received), L.got]);
      const gy = y + 40; grid(g, items.slice(0, 4), 80, gy, W - 160, H - 270 - gy - 20, 2);
      return true;
    },
  };
  const FUEL = { lv: { petrol: 'Benzīns', diesel: 'Dīzelis', lpg: 'Gāze', electric: 'Elektro', hybrid: 'Hibrīds' }, en: { petrol: 'Petrol', diesel: 'Diesel', lpg: 'LPG', electric: 'Electric', hybrid: 'Hybrid' },
    ru: { petrol: 'Бензин', diesel: 'Дизель', lpg: 'Газ', electric: 'Электро', hybrid: 'Гибрид' } };
  const T_fuel = (f) => (FUEL[S.lang] || FUEL.en)[f] || '';

  let drawing = 0;
  async function draw() {
    const cv = document.getElementById('scCanvas'); if (!cv) return false;
    const my = ++drawing, [W, H] = SIZES[S.size];
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    const g = off.getContext('2d');
    bg(g, W, H, S.type === 'savings' ? 'rgba(13,216,191,.28)' : S.type === 'badge' ? 'rgba(242,194,48,.18)' : null);
    const ok = await DRAW[S.type](g, W, H);
    if (ok) await footer(g, W, H);
    if (my !== drawing) return ok;
    cv.width = W; cv.height = H; cv.getContext('2d').drawImage(off, 0, 0);
    cv.dataset.ok = ok ? '1' : '';
    document.getElementById('scShare').disabled = !ok; document.getElementById('scDl').disabled = !ok;
    return ok;
  }

  // ------------------------------------------------------------------ the sheet
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const seg = (id, opts, cur) => `<div class="sc-seg" id="${id}">${opts.map(([k, l]) => `<button data-v="${esc(k)}" class="${String(k) === String(cur) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
  function controls() {
    const L = t(), el = document.getElementById('scCtl'); if (!el) return;
    let extra = '';
    if (S.type === 'car') extra = C.P.cars.length > 1 ? `<label>${esc(L.car)}</label>${seg('scCar', C.P.cars.map((c) => [c.id, carName(c)]), S.car)}` : '';
    if (S.type === 'savings' || S.type === 'recap') extra = `<label>${esc(L.period)}</label>${seg('scPer', Object.entries(L.periods), S.period)}`;
    if (S.type === 'car' || S.type === 'recap') {
      const kind = S.type, all = curItems(), pick = picked(kind, all), max = kind === 'recap' && S.size === 'square' ? 4 : MAX[kind];
      extra += `<label>${esc(L.numbers.replace('{n}', max))}</label><div class="sc-seg sc-pick" id="scPick">${all.map((x) =>
        `<button data-v="${x.k}" class="${pick.includes(x.k) ? 'on' : ''}"${x.ok ? '' : ' disabled'}>${pick.includes(x.k) ? (pick.indexOf(x.k) + 1) + '. ' : ''}${esc(x.label)}</button>`).join('')}</div>`;
      if (kind === 'car') extra += `<label>${esc(L.alsoShow)}</label><div class="sc-checks">${['photo', 'badges', 'model', 'year', 'fuel'].map((k) =>
        `<label><input type="checkbox" data-cs="${k}" ${S.carShow[k] ? 'checked' : ''}> ${esc(L.cs[k])}</label>`).join('')}</div>`;
    }
    if (S.type === 'badge') {
      const list = C.P.ach.badges.filter((b) => b.earned);
      extra = list.length ? `<label>${esc(L.badgePick)}</label><div class="sc-badges" id="scBadge">${list.map((b) => `<button data-v="${b.id}" class="${b.id === S.badge ? 'on' : ''}" title="${esc(C.badgeTitle(b, S.lang))}" style="--bc:${b.color}">${b.icon}</button>`).join('')}</div>` : '';
    }
    el.innerHTML = `${seg('scType', Object.entries(L.types), S.type)}
      ${extra}
      <div class="sc-row2"><div><label>${esc(L.size)}</label>${seg('scSize', [['post', L.post], ['story', L.story], ['square', L.square]], S.size)}</div>
        <div><label>${esc(L.lang)}</label>${seg('scLang', [['lv', 'LV'], ['en', 'EN'], ['ru', 'RU']], S.lang)}</div></div>
      <label>${esc(L.hide)}</label><div class="sc-checks"><label><input type="checkbox" id="scName" ${S.showName ? 'checked' : ''}> ${esc(L.showName)}</label>
        <label><input type="checkbox" id="scCode" ${S.showCode ? 'checked' : ''}> ${esc(L.showCode)}</label></div>`;
    const on = (id, key, after) => { const b = document.getElementById(id); if (b) b.onclick = (e) => { const x = e.target.closest('button'); if (!x) return; S[key] = x.dataset.v; after ? after() : (controls(), draw()); }; };
    on('scType', 'type', () => { if (S.type === 'badge' && !S.badge) S.badge = (C.P.ach.showcase[0] || {}).id || null; controls(); draw(); });
    on('scCar', 'car'); on('scPer', 'period');
    const pk = document.getElementById('scPick');
    if (pk) pk.onclick = (e) => {
      const x = e.target.closest('button'); if (!x || x.disabled) return;
      const kind = S.type, all = curItems(), max = kind === 'recap' && S.size === 'square' ? 4 : MAX[kind];
      let p = picked(kind, all).slice();
      if (p.includes(x.dataset.v)) p = p.filter((k) => k !== x.dataset.v);
      else { if (p.length >= max) p.shift(); p.push(x.dataset.v); }   // full: the oldest choice makes room
      S[kind + 'Pick'] = p; save(); controls(); draw();
    };
    el.querySelectorAll('[data-cs]').forEach((c) => (c.onchange = () => { S.carShow[c.dataset.cs] = c.checked; save(); draw(); })); on('scBadge', 'badge'); on('scSize', 'size', () => { save(); controls(); draw(); }); on('scLang', 'lang', () => { relabel(); controls(); draw(); });
    document.getElementById('scName').onchange = (e) => { S.showName = e.target.checked; draw(); };
    document.getElementById('scCode').onchange = (e) => { S.showCode = e.target.checked; draw(); };
  }
  const save = () => { try { localStorage.setItem('mk_cards', JSON.stringify({ carPick: S.carPick, recapPick: S.recapPick, carShow: S.carShow, size: S.size })); } catch (_) {} };
  const restore = () => { try { const v = JSON.parse(localStorage.getItem('mk_cards') || 'null'); if (v) { S.carPick = v.carPick || null; S.recapPick = v.recapPick || null; Object.assign(S.carShow, v.carShow || {}); if (SIZES[v.size]) S.size = v.size; } } catch (_) {} };
  function relabel() {
    const L = t();
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set('scTitle', L.title); set('scIntro', L.intro); set('scShare', L.share); set('scDl', L.download); set('scClose', L.close);
  }
  function fileName() { return 'mykarr-' + S.type + '-' + new Date().toISOString().slice(0, 10) + '.png'; }
  function blob() { return new Promise((ok) => document.getElementById('scCanvas').toBlob(ok, 'image/png')); }
  async function download() {
    const b = await blob(); if (!b) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = fileName(); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function share() {
    const b = await blob(); if (!b) return;
    const file = new File([b], fileName(), { type: 'image/png' }), cd = S.showCode ? await code() : null;
    const text = cd ? t().shareText.replace('{code}', cd).replace('{url}', inviteUrl(cd)) : 'MYKARR 🚗 https://mykarr.app';
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    if (C.toast) C.toast(t().shareFail);
    download();
  }

  function open(ctx, opts) {
    C = ctx; opts = opts || {}; if (!open._restored) { restore(); open._restored = true; }
    S.lang = ['lv', 'en', 'ru'].includes(ctx.lang) ? ctx.lang : 'lv';
    S.type = opts.type || S.type || 'car';
    if (opts.badge) S.badge = opts.badge;
    if (!S.car || !C.P.cars.some((c) => c.id === S.car)) { const own = C.P.cars.find((c) => !c._owner || c._owner === C.P.user.id); S.car = (own || C.P.cars[0] || {}).id || null; }
    if (!S.badge) S.badge = (C.P.ach.showcase[0] || {}).id || null;
    const L = t();
    C.openSheet(`<div class="sc-wrap"><h2 id="scTitle">${esc(L.title)}</h2><p class="pf-muted pf-small" id="scIntro">${esc(L.intro)}</p>
      <div class="sc-grid"><div class="sc-prev"><canvas id="scCanvas" width="1080" height="1350"></canvas></div><div class="sc-ctl" id="scCtl"></div></div>
      <div class="pf-row sc-acts"><button class="pf-btn" id="scShare">${esc(L.share)}</button><button class="pf-btn2" id="scDl">${esc(L.download)}</button>
        <span style="flex:1"></span><button class="pf-btn2" id="scClose">${esc(L.close)}</button></div></div>`, true);
    document.getElementById('scClose').onclick = C.closeSheet;
    document.getElementById('scShare').onclick = share;
    document.getElementById('scDl').onclick = download;
    controls(); draw();
  }
  window.ShareCards = { open, _state: S, _draw: draw };
})();
