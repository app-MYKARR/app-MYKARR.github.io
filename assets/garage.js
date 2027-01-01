// MYKARR web garage (garage.html): the signed-in user's cars as in the app.
// Reads cars + car_items with supabase-js (RLS: own cars and cars shared with you) and
// works numbers out the same way the app does:
//   reminders   lib/services/reminder_engine.dart  (keep in step)
//   fuel stats  lib/services/fuel_stats.dart
//   spending    lib/services/dashboard_data.dart
// This file only reads. Adding and editing is in assets/garage-edit.js (window.GR below), which writes only
// through the checked RPCs in supabase/web_edit.sql, so every record stays readable by the live app.
// Labels come from the app (assets/app-texts.js, made by tool/make_web_texts.py).
(function () {
  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sb = supabase.createClient(MK.supabaseUrl, MK.supabaseKey, { auth: { persistSession: true, detectSessionInUrl: true } });

  // ------------------------------------------------------------ language
  let lang = MK.store.get('lang') || 'lv';
  if (!['lv', 'en', 'ru'].includes(lang)) lang = 'lv';
  const W = {
    lv: {
      title: 'Garāža', loading: 'Ielādē…', loadErr: 'Neizdevās ielādēt garāžu. Pārbaudi internetu un mēģini vēlreiz.', retry: 'Mēģināt vēlreiz',
      signInH: 'Tava garāža datorā', signInP: 'Pieslēdzies ar to pašu MYKARR kontu, ko izmanto lietotnē, lai redzētu savus auto, izmaksas, ierakstus un atgādinājumus.',
      noCarsEdit: 'Garāžā vēl nav neviena auto. Pievieno to šeit vai MYKARR lietotnē.',
      signIn: 'Pieslēgties', noCars: 'Garāžā vēl nav neviena auto. Pievieno auto MYKARR lietotnē, un tas parādīsies arī šeit.',
      noCarsSync: 'Ja auto lietotnē jau ir, pārbaudi, vai lietotnē esi pieslēdzies ar šo pašu kontu.',
      viewOnly: 'Šeit vari skatīties un lejupielādēt. Pievienot un labot var MYKARR lietotnē.',
      shared: 'Kopīgs', sharedNote: 'Šo auto ar tevi kopīgoja cits lietotājs.',
      kmNow: 'Nobraukums', thisMonth: 'Šis mēnesis', thisYear: 'Šis gads', allTime: 'Kopā', perKm: 'Uz 100 km', fillsYear: 'Uzpildes šogad', cheapest: 'Lētākā stacija', ticketLeft: 'atlikušas {n} d.', ticketLate: 'nokavēts {n} d.', ticketFrom: 'sods no {d}', ticketThen: 'pēc tam {a}', consumption: 'Vid. patēriņš',
      avgPrice: 'Vid. degvielas cena', kmYear: 'Šogad nobraukts', invested: 'Ieguldīts būvē', ownedSince: 'Pieder kopš {d}', allTimeSub: 'serviss, degviela, sodi',
      chartH: 'Izmaksas pa mēnešiem', chartSub: 'Pēdējie 12 mēneši', fuel: 'Degviela', service: 'Serviss', tickets: 'Sodi', total: 'Kopā',
      showTable: 'Tabula', showChart: 'Grafiks', month: 'Mēnesis', noSpend: 'Pēdējos 12 mēnešos izmaksu nav.',
      remDone: '✓ Atzīmēt kā veiktu', remAdd: 'Jauns atgādinājums', remAll: 'Rādīt visus ({n})', remLess: 'Rādīt mazāk', remAllOk: 'Viss kārtībā: {n} atgādinājumi, nekas nedeg.', remOpen: 'Atvērt', remClose: 'Aizvērt',
      remH: 'Atgādinājumi', noRem: 'Atgādinājumu nav. Tos var iestatīt lietotnē.', dueOn: 'līdz {d}', dueAt: 'pie {km} km', every: 'ik {v}',
      months: '{n} mēn.', lastDone: 'Pēdējo reizi: {d}', fromRecord: 'pēc servisa ieraksta',
      recH: 'Ieraksti', k_all: 'Visi', k_fuel: 'Uzpildes', k_service: 'Serviss', k_mileage: 'Nobraukums', k_modification: 'Būve', k_ticket: 'Sodi',
      one_fuel: 'Uzpilde', one_service: 'Serviss', one_mileage: 'Nobraukums', one_modification: 'Būve', one_ticket: 'Sods',
      allYears: 'Visi gadi', search: 'Meklēt…', none: 'Nekas neatbilst.', empty: 'Ierakstu vēl nav.', csv: 'Lejupielādēt CSV', more: 'Rādīt vēl ({n})',
      date: 'Datums', kind: 'Veids', name: 'Nosaukums', info: 'Info', km: 'Nobraukums', cost: 'Summa', amount: 'Daudzums', unitPrice: 'Cena par vienību',
      notes: 'Piezīmes', odo: 'Odometra rādījums', corrected: 'Labots (bija {km} km): {why}', full: 'Pilna tvertne', partial: 'Daļēja uzpilde',
      estimated: 'aprēķināts', dueDate: 'Apmaksāt līdz', parts: 'Detaļas', labour: 'Darbs', brand: 'Zīmols', partNo: 'Detaļas numurs', fittedBy: 'Uzstādīja',
      link: 'Saite', station: 'Stacija', grade: 'Marka', category: 'Kategorija', status: 'Statuss', place: 'Vieta', photos: 'Foto', details: 'Detaļas',
      before: 'Pirms', close: 'Aizvērt', noDate: 'bez datuma', photoErr: 'Foto neizdevās ielādēt.', profile: 'Profils', inApp: 'Atvērt lietotnē',
      nextDue: 'Nākamais', noNext: 'Nav atgādinājumu', thisYearSub: 'šogad {v}', kmYearSub: '+{km} km šogad', moreStats: 'Vairāk',
      attnOk: 'Viss kārtībā: nekas nav nokavēts un sodi samaksāti.', unpaid: 'Neapmaksāts sods · {a}', payBy: 'apmaksāt līdz {d}',
      moneyH: 'Kur aiziet nauda', moneySub: 'Visu laiku kopā {v}', costsH: 'Izmaksas', viewList: 'Saraksts', noDateGroup: 'Bez datuma',
      seeRem: 'Visi atgādinājumi ↓',
      perUnit: '€/{u}', l: 'l', kwh: 'kWh',
    },
    en: {
      title: 'Garage', loading: 'Loading…', loadErr: 'Couldn\'t load your garage. Check your internet and try again.', retry: 'Try again',
      signInH: 'Your garage on the computer', signInP: 'Sign in with the same MYKARR account you use in the app to see your cars, costs, records and reminders.',
      noCarsEdit: 'No cars in your garage yet. Add one here or in the MYKARR app.',
      signIn: 'Sign in', noCars: 'No cars in your garage yet. Add a car in the MYKARR app and it shows up here too.',
      noCarsSync: 'If the app already has cars, check that the app is signed in with this same account.',
      viewOnly: 'Here you can look and download. Adding and editing happens in the MYKARR app.',
      shared: 'Shared', sharedNote: 'Another user shared this car with you.',
      kmNow: 'Mileage', thisMonth: 'This month', thisYear: 'This year', allTime: 'All time', perKm: 'Per 100 km', fillsYear: 'Fill-ups this year', cheapest: 'Cheapest station', ticketLeft: '{n} days left', ticketLate: '{n} days late', ticketFrom: 'ticket from {d}', ticketThen: 'then {a}', consumption: 'Avg. consumption',
      avgPrice: 'Avg. fuel price', kmYear: 'Driven this year', invested: 'Invested in the build', ownedSince: 'Owned since {d}', allTimeSub: 'service, fuel, tickets',
      chartH: 'Costs by month', chartSub: 'Last 12 months', fuel: 'Fuel', service: 'Service', tickets: 'Tickets', total: 'Total',
      showTable: 'Table', showChart: 'Chart', month: 'Month', noSpend: 'No costs in the last 12 months.',
      remDone: '✓ Mark as done', remAdd: 'New reminder', remAll: 'Show all ({n})', remLess: 'Show less', remAllOk: 'All good: {n} reminders, nothing urgent.', remOpen: 'Open', remClose: 'Close',
      remH: 'Reminders', noRem: 'No reminders. You can set them up in the app.', dueOn: 'by {d}', dueAt: 'at {km} km', every: 'every {v}',
      months: '{n} mo.', lastDone: 'Last done: {d}', fromRecord: 'from a service record',
      recH: 'Records', k_all: 'All', k_fuel: 'Fill-ups', k_service: 'Service', k_mileage: 'Mileage', k_modification: 'Build', k_ticket: 'Tickets',
      one_fuel: 'Fill-up', one_service: 'Service', one_mileage: 'Mileage', one_modification: 'Build', one_ticket: 'Ticket',
      allYears: 'All years', search: 'Search…', none: 'Nothing matches.', empty: 'No records yet.', csv: 'Download CSV', more: 'Show more ({n})',
      date: 'Date', kind: 'Type', name: 'Name', info: 'Info', km: 'Mileage', cost: 'Amount', amount: 'Amount', unitPrice: 'Unit price',
      notes: 'Notes', odo: 'Odometer reading', corrected: 'Corrected (was {km} km): {why}', full: 'Full tank', partial: 'Partial fill-up',
      estimated: 'estimated', dueDate: 'Pay by', parts: 'Parts', labour: 'Labour', brand: 'Brand', partNo: 'Part number', fittedBy: 'Fitted by',
      link: 'Link', station: 'Station', grade: 'Grade', category: 'Category', status: 'Status', place: 'Place', photos: 'Photos', details: 'Details',
      before: 'Before', close: 'Close', noDate: 'no date', photoErr: 'Couldn\'t load the photos.', profile: 'Profile', inApp: 'Open in the app',
      nextDue: 'Next up', noNext: 'No reminders', thisYearSub: '{v} this year', kmYearSub: '+{km} km this year', moreStats: 'More',
      attnOk: 'All good: nothing overdue and no unpaid tickets.', unpaid: 'Unpaid ticket · {a}', payBy: 'pay by {d}',
      moneyH: 'Where the money goes', moneySub: 'All time {v}', costsH: 'Costs', viewList: 'List', noDateGroup: 'No date',
      seeRem: 'All reminders ↓',
      perUnit: '€/{u}', l: 'l', kwh: 'kWh',
    },
    ru: {
      title: 'Гараж', loading: 'Загрузка…', loadErr: 'Не удалось загрузить гараж. Проверь интернет и попробуй ещё раз.', retry: 'Попробовать снова',
      signInH: 'Твой гараж на компьютере', signInP: 'Войди с тем же аккаунтом MYKARR, что и в приложении, чтобы видеть свои авто, расходы, записи и напоминания.',
      noCarsEdit: 'В гараже пока нет авто. Добавь его здесь или в приложении MYKARR.',
      signIn: 'Войти', noCars: 'В гараже пока нет авто. Добавь авто в приложении MYKARR, и оно появится здесь.',
      noCarsSync: 'Если в приложении авто уже есть, проверь, что там выполнен вход с этим же аккаунтом.',
      viewOnly: 'Здесь можно смотреть и скачивать. Добавлять и изменять — в приложении MYKARR.',
      shared: 'Общий', sharedNote: 'Этим авто с тобой поделился другой пользователь.',
      kmNow: 'Пробег', thisMonth: 'Этот месяц', thisYear: 'Этот год', allTime: 'Всего', perKm: 'На 100 км', fillsYear: 'Заправок в этом году', cheapest: 'Самая дешёвая АЗС', ticketLeft: 'осталось {n} дн.', ticketLate: 'просрочено на {n} дн.', ticketFrom: 'штраф от {d}', ticketThen: 'потом {a}', consumption: 'Ср. расход',
      avgPrice: 'Ср. цена топлива', kmYear: 'Пройдено в этом году', invested: 'Вложено в тюнинг', ownedSince: 'Владею с {d}', allTimeSub: 'сервис, топливо, штрафы',
      chartH: 'Расходы по месяцам', chartSub: 'Последние 12 месяцев', fuel: 'Топливо', service: 'Сервис', tickets: 'Штрафы', total: 'Всего',
      showTable: 'Таблица', showChart: 'График', month: 'Месяц', noSpend: 'За последние 12 месяцев расходов нет.',
      remDone: '✓ Отметить выполненным', remAdd: 'Новое напоминание', remAll: 'Показать все ({n})', remLess: 'Показать меньше', remAllOk: 'Всё в порядке: {n} напоминаний, ничего срочного.', remOpen: 'Открыть', remClose: 'Закрыть',
      remH: 'Напоминания', noRem: 'Напоминаний нет. Их можно настроить в приложении.', dueOn: 'до {d}', dueAt: 'на {km} км', every: 'каждые {v}',
      months: '{n} мес.', lastDone: 'Последний раз: {d}', fromRecord: 'по записи сервиса',
      recH: 'Записи', k_all: 'Все', k_fuel: 'Заправки', k_service: 'Сервис', k_mileage: 'Пробег', k_modification: 'Тюнинг', k_ticket: 'Штрафы',
      one_fuel: 'Заправка', one_service: 'Сервис', one_mileage: 'Пробег', one_modification: 'Тюнинг', one_ticket: 'Штраф',
      allYears: 'Все годы', search: 'Поиск…', none: 'Ничего не найдено.', empty: 'Записей пока нет.', csv: 'Скачать CSV', more: 'Показать ещё ({n})',
      date: 'Дата', kind: 'Тип', name: 'Название', info: 'Инфо', km: 'Пробег', cost: 'Сумма', amount: 'Количество', unitPrice: 'Цена за единицу',
      notes: 'Заметки', odo: 'Показание одометра', corrected: 'Исправлено (было {km} км): {why}', full: 'Полный бак', partial: 'Неполная заправка',
      estimated: 'расчётный', dueDate: 'Оплатить до', parts: 'Детали', labour: 'Работа', brand: 'Бренд', partNo: 'Номер детали', fittedBy: 'Установил',
      link: 'Ссылка', station: 'Станция', grade: 'Марка', category: 'Категория', status: 'Статус', place: 'Место', photos: 'Фото', details: 'Детали',
      before: 'До', close: 'Закрыть', noDate: 'без даты', photoErr: 'Не удалось загрузить фото.', profile: 'Профиль', inApp: 'Открыть в приложении',
      nextDue: 'Следующее', noNext: 'Нет напоминаний', thisYearSub: 'в этом году {v}', kmYearSub: '+{km} км в этом году', moreStats: 'Ещё',
      attnOk: 'Всё в порядке: ничего не просрочено, штрафы оплачены.', unpaid: 'Неоплаченный штраф · {a}', payBy: 'оплатить до {d}',
      moneyH: 'Куда уходят деньги', moneySub: 'За всё время {v}', costsH: 'Расходы', viewList: 'Список', noDateGroup: 'Без даты',
      seeRem: 'Все напоминания ↓',
      perUnit: '€/{u}', l: 'л', kwh: 'кВт·ч',
    },
  };
  const fill = (s, p) => String(s).replace(/\{(\w+)\}/g, (m, k) => (p && p[k] != null ? p[k] : m));
  // app texts can be ICU plurals: {count, plural, =1{…} one{…} few{…} other{…}}
  function plural(s, p) {
    const m = /^\{(\w+),\s*plural,\s*([\s\S]*)\}$/.exec(String(s).trim()); if (!m) return s;
    const n = Number(p && p[m[1]]), forms = {}, re = /(=\d+|zero|one|two|few|many|other)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g;
    let f; while ((f = re.exec(m[2]))) forms[f[1]] = f[2];
    const pick = forms['=' + n] ?? forms[new Intl.PluralRules(locale()).select(n)] ?? forms.other ?? '';
    return pick.replace(/#/g, String(n));
  }
  const T = (k, p) => fill(plural((APPT[lang] && APPT[lang][k]) ?? APPT.en[k] ?? k, p), p);
  const w = (k, p) => fill(W[lang][k] ?? W.en[k] ?? k, p);
  const locale = () => ({ lv: 'lv-LV', en: 'en-GB', ru: 'ru-RU' }[lang]);
  const num = (n) => { const s = String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); return n < 0 ? '-' + s : s; };
  const eur = (v, d = 2) => new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR', minimumFractionDigits: d, maximumFractionDigits: d }).format(v || 0);
  const dec = (v, d) => new Intl.NumberFormat(locale(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const dstr = (d) => (d ? d.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  document.documentElement.lang = lang;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.langs button'); if (!b) return;
    lang = b.dataset.set; MK.store.set('lang', lang); document.documentElement.lang = lang; render();
  });

  // ------------------------------------------------------------ labels (lib/l10n/label_helpers.dart, detail_labels.dart)
  const MOD_CAT = { Engine: 'modEngine', Intake: 'modIntake', Exhaust: 'modExhaust', 'Turbo / Supercharger': 'modTurbo', 'ECU / Tune': 'modEcu', Drivetrain: 'modDrivetrain',
    Cooling: 'modCooling', Suspension: 'modSuspension', Brakes: 'catBrakes', 'Wheels & Tires': 'modWheels', 'Body & Aero': 'modBody', Exterior: 'modExterior', Interior: 'modInterior',
    Audio: 'modAudio', Lighting: 'modLighting', Electronics: 'modElectronics', Safety: 'modSafety', Other: 'catOther' };
  const has = (k) => APPT.en[k] != null;
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const catLabel = (c) => { if (!c) return ''; const k = 'cat' + c.replace(/[^A-Za-z]/g, ''); return has(k) ? T(k) : MOD_CAT[c] ? T(MOD_CAT[c]) : c; };
  const fuelTypeLabel = (f) => { const k = 'fuel' + cap(f || 'other'); return has(k) ? T(k) : f; };
  const detLabel = (k) => (has('det' + cap(k)) ? T('det' + cap(k)) : k);
  const optLabel = (v) => (has('opt' + cap(String(v))) ? T('opt' + cap(String(v))) : v);
  const modStatus = (s) => (has('status' + cap(s || 'installed')) ? T('status' + cap(s || 'installed')) : s);
  const ticketType = (t) => (has('ticketType' + cap(t || 'other')) ? T('ticketType' + cap(t || 'other')) : t);
  const ticketStatus = (s) => (has('ticketStatus' + cap(s || 'unpaid')) ? T('ticketStatus' + cap(s || 'unpaid')) : s);
  const sourceLabel = (s) => T({ initial: 'sourceInitial', 'service record': 'sourceRecord', fuel: 'sourceFuel' }[s] || 'sourceManual');
  const gradeLabel = (g) => (g ? (MK.gradeLabel ? MK.gradeLabel(g, lang) : g) : '');

  // ------------------------------------------------------------ data
  let session = null, G = null, loadState = 'idle';
  const parse = (s) => { if (s && typeof s === 'object') return s; try { return JSON.parse(s); } catch (_) { return null; } };
  const date = (s) => { if (!s) return null; const d = new Date(s); return isNaN(d) ? null : d; };
  const n0 = (v) => (typeof v === 'number' && isFinite(v) ? v : Number(v) || 0);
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

  async function load() {
    const uid = session.user.id;
    const [rows] = await Promise.all([selectAll('cars', 'id,owner_id,position,data'), E() ? E().load() : null]);
    const cars = rows.map((r) => {
      const d = parse(r.data) || {};
      return { ...d, raw: d, rowId: String(r.id), id: String(r.id), dataId: d.id != null ? String(d.id) : null, position: r.position ?? 0,
        shared: !!(r.owner_id && r.owner_id !== uid), make: d.make || '', model: d.model || '', nickname: d.nickname || '', plate: d.plate || '',
        year: d.year, mileage: n0(d.mileage), fuel: d.fuel || 'petrol', ownedSince: date(d.ownedSince), photoFile: d.photoFile || null };
    }).sort((a, b) => a.position - b.position);
    const ids = [...new Set(cars.flatMap((c) => [c.rowId, c.dataId].filter(Boolean)))];
    const items = ids.length ? await selectAll('car_items', 'id,car_id,kind,data', (q) => q.in('car_id', ids)) : [];
    const byCar = new Map(cars.map((c) => [c.id, []]));
    const toCar = new Map(); cars.forEach((c) => { toCar.set(c.rowId, c.id); if (c.dataId) toCar.set(c.dataId, c.id); });
    for (const it of items) {
      const d = parse(it.data); if (!d) continue;
      const cid = toCar.get(String(it.car_id)); if (!cid) continue;
      byCar.get(cid).push({ kind: it.kind, rowId: it.id, ...d });
    }
    G = { cars, byCar, data: new Map(), photo: new Map() };
    // car photos (bucket car-files, path <car row id>/<file>, like FileSyncService)
    await Promise.all(cars.filter((c) => c.photoFile).map(async (c) => {
      try { const { data } = await sb.storage.from('car-files').createSignedUrl(c.rowId + '/' + c.photoFile, 3600); if (data && data.signedUrl) G.photo.set(c.id, data.signedUrl); } catch (_) {}
    }));
  }

  // ------------------------------------------------------------ the app's numbers for one car
  const SOON_DAYS = 14, SOON_KM = 1000, URGENT_DAYS = 5, URGENT_KM = 300;
  const addMonths = (d, m) => { const t = d.getMonth() + m, y = d.getFullYear() + Math.floor(t / 12), mo = ((t % 12) + 12) % 12; const last = new Date(y, mo + 1, 0).getDate(); return new Date(y, mo, Math.min(d.getDate(), last)); };
  const dayNum = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;
  function reminderMatches(rem, rec, siblings) {
    if (rec.reminderId != null) return rec.reminderId === rem.id;
    if (rec.category !== rem.category) return false;
    if (rem.keyword) return String(rec.title || '').toLowerCase().includes(rem.keyword.toLowerCase());
    return siblings.filter((r) => r.category === rem.category).length <= 1;
  }
  function evaluate(rem, records, currentKm, now, siblings) {
    const matches = records.filter((r) => reminderMatches(rem, r, siblings)).sort((a, b) => b.date - a.date);
    let lastDate = rem.baselineDate, lastKm = rem.baselineKm, fromRecord = false;
    if (matches.length && dayNum(matches[0].date) >= dayNum(rem.baselineDate)) { lastDate = matches[0].date; lastKm = matches[0].mileage; fromRecord = true; }
    let dueKm = null, kmLeft = null, dueDate = null, daysLeft = null, score = null;
    if (rem.intervalKm != null) { dueKm = lastKm + rem.intervalKm; kmLeft = dueKm - currentKm; score = kmLeft / SOON_KM; }
    let target = null;
    if (!fromRecord && rem.firstDueDate) target = rem.firstDueDate;
    else if (rem.intervalMonths != null) target = addMonths(lastDate, rem.intervalMonths);
    if (target) { dueDate = target; daysLeft = Math.round(dayNum(target) - dayNum(now)); const ds = daysLeft / SOON_DAYS; score = score == null ? ds : Math.min(score, ds); }
    const fs = score == null ? Infinity : score;
    let status;
    if ((kmLeft != null && kmLeft < 0) || (daysLeft != null && daysLeft < 0)) status = 'overdue';
    else if ((kmLeft != null && kmLeft <= URGENT_KM) || (daysLeft != null && daysLeft <= URGENT_DAYS)) status = 'urgent';
    else if (fs <= 1) status = 'dueSoon';
    else status = 'ok';
    return { rem, status, kmLeft, daysLeft, dueKm, dueDate, lastDate, lastKm, fromRecord, score: fs };
  }
  const remSummary = (s) => {
    const p = [];
    if (s.kmLeft != null) p.push(s.kmLeft >= 0 ? T('kmLeft', { value: num(s.kmLeft) }) : T('kmOverdue', { value: num(-s.kmLeft) }));
    if (s.daysLeft != null) p.push(s.daysLeft > 0 ? T('daysLeft', { count: s.daysLeft }) : s.daysLeft === 0 ? T('dueToday') : T('daysOverdue', { count: -s.daysLeft }));
    return p.length ? p.join(' • ') : T('reminderDone');
  };
  function fuelStats(list) {
    let cost = 0, amount = 0; list.forEach((e) => { cost += e.cost; amount += e.amount; });
    const avg = amount > 0 ? cost / amount : null;
    const wo = list.filter((e) => e.odometer != null).sort((a, b) => a.odometer - b.odometer || a.date - b.date);
    let lastFull = null, since = 0, mf = 0, md = 0;
    for (const e of wo) {
      if (lastFull == null) { if (e.fullTank) lastFull = e.odometer; continue; }
      since += e.amount;
      if (e.fullTank) { const dist = e.odometer - lastFull; if (dist > 0) { mf += since; md += dist; } lastFull = e.odometer; since = 0; }
    }
    let cons = md > 0 && mf > 0 ? mf / md * 100 : null, est = false;
    if (cons != null && wo.some((e) => e.odometerEstimated)) est = true;
    if (cons == null && wo.length >= 5) { const dist = wo[wo.length - 1].odometer - wo[0].odometer; if (dist >= 1500) { const used = wo.slice(1).reduce((s, e) => s + e.amount, 0); if (used > 0) { cons = used / dist * 100; est = true; } } }
    return { count: list.length, cost, amount, avg, cons, est };
  }

  function carData(car) {
    if (G.data.has(car.id)) return G.data.get(car.id);
    const raw = G.byCar.get(car.id) || [];
    const by = (k) => raw.filter((r) => r.kind === k);
    const fuel = by('fuel').map((f) => ({ ...f, date: date(f.date), amount: n0(f.amount), cost: n0(f.cost), odometer: f.odometer == null ? null : n0(f.odometer), fullTank: f.fullTank !== false })).filter((f) => f.date);
    const services = by('service').map((r) => ({ ...r, date: date(r.date), mileage: n0(r.mileage), cost: n0(r.cost) })).filter((r) => r.date);
    const mileage = by('mileage').map((m) => ({ ...m, date: date(m.date), km: n0(m.km) })).filter((m) => m.date);
    const mods = by('modification').map((m) => ({ ...m, date: date(m.date), mileage: m.mileage == null ? null : n0(m.mileage), partsCost: n0(m.partsCost), labourCost: n0(m.labourCost) }));
    // App 1.1.2+: an early-payment discount keeps the full fine in fullAmount (+ fullDueDate); once the
    // early day has passed and it's still unpaid, the full fine and its deadline apply (Ticket.amountNow).
    const today0 = new Date(); today0.setHours(0, 0, 0, 0);
    const tickets = by('ticket').map((t) => {
      const x = { ...t, date: date(t.date), dueDate: date(t.dueDate), amount: n0(t.amount), status: t.status || 'unpaid' };
      const full = t.fullAmount != null ? n0(t.fullAmount) : null;
      if (full != null && x.dueDate && full > x.amount && x.status === 'unpaid') {
        const d0 = new Date(x.dueDate); d0.setHours(0, 0, 0, 0);
        if (d0 < today0) { x.amount = full; x.dueDate = date(t.fullDueDate); x.fullAmount = null; } else x.fullAmount = full;
      } else x.fullAmount = null;
      return x;
    }).filter((t) => t.date);
    const reminders = by('reminder').map((r) => ({ ...r, baselineDate: date(r.baselineDate), baselineKm: n0(r.baselineKm), firstDueDate: date(r.firstDueDate),
      intervalKm: r.intervalKm == null ? null : n0(r.intervalKm), intervalMonths: r.intervalMonths == null ? null : n0(r.intervalMonths) })).filter((r) => r.baselineDate);
    const now = new Date();
    // current mileage: the latest reading (the app's mileage history), never below the car or a service record
    const latestReading = mileage.slice().sort((a, b) => a.date - b.date || a.km - b.km).pop();
    const currentKm = Math.max(car.mileage, latestReading ? latestReading.km : 0, ...services.map((r) => r.mileage), 0);
    const remStates = reminders.map((r) => evaluate(r, services, currentKm, now, reminders)).sort((a, b) => a.score - b.score);
    const counted = (t) => t.status === 'paid' || t.status === 'unpaid';
    const split = (inP) => ({ service: services.filter((r) => inP(r.date)).reduce((s, r) => s + r.cost, 0), fuel: fuel.filter((f) => inP(f.date)).reduce((s, f) => s + f.cost, 0),
      tickets: tickets.filter((t) => counted(t) && inP(t.date)).reduce((s, t) => s + t.amount, 0) });
    const tot = (x) => x.service + x.fuel + x.tickets;
    const month = split((d) => d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth());
    const year = split((d) => d.getFullYear() === now.getFullYear());
    const all = split(() => true);
    // every known odometer point, for distance driven
    const points = [...mileage.map((m) => [m.date, m.km]), ...services.map((r) => [r.date, r.mileage]), ...fuel.filter((f) => f.odometer != null).map((f) => [f.date, f.odometer])].filter((p) => p[1] > 0).sort((a, b) => a[0] - b[0]);
    const minKm = points.length ? Math.min(...points.map((p) => p[1])) : currentKm;
    const driven = currentKm - minKm;
    const perKm = driven >= 100 ? tot(all) / driven : null;
    const jan1 = new Date(now.getFullYear(), 0, 1);
    const beforeYear = points.filter((p) => p[0] < jan1).pop(), inYear = points.find((p) => p[0] >= jan1);
    const startKm = beforeYear ? beforeYear[1] : inYear ? inYear[1] : null;
    const kmYear = startKm != null && currentKm - startKm > 0 ? currentKm - startKm : null;
    const months = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ d, ...split((x) => x.getFullYear() === d.getFullYear() && x.getMonth() === d.getMonth()) });
    }
    const invested = mods.filter((m) => m.status !== 'planned').reduce((s, m) => s + m.partsCost + m.labourCost, 0);
    const res = { fuel, services, mileage, mods, tickets, reminders, remStates, currentKm, month, year, all, tot, perKm, kmYear, months,
      fstats: fuelStats(fuel), invested, electric: car.fuel === 'electric' };
    res.records = buildRecords(res, car);
    G.data.set(car.id, res);
    return res;
  }

  // one list of every record, as rows for the table and the CSV
  function buildRecords(D, car) {
    const out = [];
    const unit = D.electric ? w('kwh') : w('l');
    for (const f of D.fuel) out.push({ kind: 'fuel', date: f.date, src: f, title: f.station || w('one_fuel'),
      info: [dec(f.amount, 2) + ' ' + unit, f.amount > 0 ? dec(f.cost / f.amount, 3) + ' ' + w('perUnit', { u: unit }) : '', gradeLabel(f.grade), f.fullTank ? '' : w('partial')].filter(Boolean).join(' · '),
      km: f.odometer, kmEst: !!f.odometerEstimated, cost: f.cost, amount: f.amount, unitPrice: f.amount > 0 ? f.cost / f.amount : null, notes: f.notes || '' });
    for (const r of D.services) out.push({ kind: 'service', date: r.date, src: r, title: r.title || catLabel(r.category), info: catLabel(r.category), km: r.mileage, cost: r.cost, notes: r.notes || '' });
    // readings the app made from fill-ups and service records show only in the Mileage tab
    for (const m of D.mileage) out.push({ kind: 'mileage', derived: m.source === 'fuel' || m.source === 'service record', date: m.date, src: m, title: w('odo'), info: sourceLabel(m.source) + (m.correctedFromKm != null ? ' · ✎' : ''), km: m.km, cost: null, notes: m.correctionReason || '' });
    for (const m of D.mods) out.push({ kind: 'modification', date: m.date, src: m, title: m.title || '', info: [catLabel(m.category), modStatus(m.status), m.brand].filter(Boolean).join(' · '),
      km: m.mileage, cost: m.partsCost + m.labourCost || null, notes: m.notes || '' });
    for (const t of D.tickets) out.push({ kind: 'ticket', date: t.date, src: t, title: ticketType(t.type), info: [ticketStatus(t.status), t.place].filter(Boolean).join(' · '), km: null, cost: t.amount, notes: t.notes || '' });
    return out.sort((a, b) => (b.date ? b.date.getTime() : -Infinity) - (a.date ? a.date.getTime() : -Infinity));
  }

  // ------------------------------------------------------------ view state
  const ui = { car: null, kind: 'all', year: 'all', q: '', show: 50, table: false, recTable: false };
  try { ui.car = new URLSearchParams(location.search).get('car') || localStorage.getItem('mk_garage_car'); } catch (_) {}
  const currentCar = () => G.cars.find((c) => c.id === ui.car) || G.cars[0];
  const E = () => window.GR && window.GR.edit; // assets/garage-edit.js
  const canEdit = () => !!(E() && E().allowed());
  const carName = (c) => c.nickname || [c.make, c.model].filter(Boolean).join(' ') || '—';

  // ------------------------------------------------------------ render
  function render() {
    MK.applyShell(lang);
    document.title = w('title') + ' – MYKARR';
    if (!session) {
      app.innerHTML = `<div class="pf-auth"><div class="pf-card"><div class="gr-hero">🚗</div><h1>${esc(w('signInH'))}</h1><p class="pf-muted">${esc(w('signInP'))}</p>
        <a class="pf-btn wide" href="profile?next=garage">${esc(w('signIn'))}</a></div></div>`;
      return;
    }
    if (loadState === 'error') { app.innerHTML = `<div class="pf-loading">${esc(w('loadErr'))}<br><br><button class="pf-btn2" id="rTry">${esc(w('retry'))}</button></div>`; $('rTry').onclick = refresh; return; }
    if (!G) { app.innerHTML = `<div class="pf-loading">${esc(w('loading'))}</div>`; if (loadState !== 'loading') refresh(); return; }
    if (!G.cars.length) {
      app.innerHTML = `<div class="pf-card pf-pad gr-empty"><div class="gr-hero">🏠</div><h1 class="pf-h">${esc(w('title'))}</h1><p>${esc(w(canEdit() ? 'noCarsEdit' : 'noCars'))}</p><p class="pf-muted pf-small">${esc(w('noCarsSync'))}</p>
        ${canEdit() ? E().empty() + ' ' : ''}<a class="pf-btn2" href="profile">${esc(w('profile'))}</a></div>`;
      return;
    }
    const car = currentCar(); ui.car = car.id;
    const D = carData(car);
    app.innerHTML = `
      <div class="gr-top"><h1>${esc(w('title'))}</h1>${canEdit() ? '' : `<span class="pf-muted pf-small">👁 ${esc(w('viewOnly'))}</span>`}</div>
      ${E() ? E().top() : ''}
      ${G.cars.length > 1 ? `<div class="gr-cars" role="tablist">${G.cars.map((c) => `<button role="tab" aria-selected="${c.id === car.id}" class="${c.id === car.id ? 'on' : ''}" data-car="${esc(c.id)}">
        <span class="th">${G.photo.has(c.id) ? `<img src="${esc(G.photo.get(c.id))}" alt="" onerror="this.outerHTML='🚗'">` : '🚗'}</span>
        <b>${esc(carName(c))}${c.shared ? ' 👥' : ''}</b>${c.plate ? `<small>${esc(c.plate.toUpperCase())}</small>` : '<small>&nbsp;</small>'}</button>`).join('')}</div>` : ''}
      ${carCard(car, D)}
      ${keyCard(D)}
      ${attentionCard(D)}
      ${chartCard(D)}
      ${remCard(D)}
      ${recordsCard(D)}
      ${canEdit() ? E().fab() : ''}`;
    bindChart(D);
  }

  // ---- the car: photo as the header, details over a dark fade at its bottom
  function carCard(car, D) {
    const photo = G.photo.get(car.id);
    const sub = [car.nickname ? [car.make, car.model].filter(Boolean).join(' ') : '', car.year, fuelTypeLabel(car.fuel)].filter(Boolean).join(' · ');
    const meta = [car.ownedSince ? w('ownedSince', { d: dstr(car.ownedSince) }) : '', car.shared ? w('sharedNote') : ''].filter(Boolean).join(' · ');
    return `<div class="pf-card gr-hero ${photo ? '' : 'nophoto'}">
      <div class="gr-photo">${photo ? `<img class="bg" src="${esc(photo)}" alt="" aria-hidden="true"><img class="fg" src="${esc(photo)}" alt="" onerror="this.parentNode.innerHTML='<span>🚗</span>'">` : '<span>🚗</span>'}</div>
      <div class="gr-over">
        <div class="gr-over-l"><h2>${esc(carName(car))}${car.shared ? ` <span class="gr-chip">👥 ${esc(w('shared'))}</span>` : ''}</h2>
          <div class="gr-sub">${esc(sub)}</div>${meta ? `<div class="gr-meta">${esc(meta)}</div>` : ''}</div>
        <div class="gr-over-r">${car.plate ? `<div class="gr-plate"><b>LV</b>${esc(car.plate.toUpperCase())}</div>` : ''}</div>
      </div></div>`;
  }

  // ---- three big numbers, then the rest smaller
  const remTitle = (r) => { const t = r.title || catLabel(r.category); return /^(octa|kasko|ocpa)$/i.test(t.trim()) ? t.trim().toUpperCase() : t; };
  const fillsYear = (D) => { const y = new Date().getFullYear(); return D.fuel.filter((f) => new Date(f.date).getFullYear() === y).length; };
  function cheapest(D) {
    // the station where this car's litre was cheapest on average (2+ fill-ups there, else any)
    const by = new Map();
    for (const f of D.fuel) { const n = (f.station || '').trim(); if (!n || !(f.amount > 0) || !(f.cost > 0)) continue; const x = by.get(n) || { n, c: 0, a: 0, k: 0 }; x.c += f.cost; x.a += f.amount; x.k++; by.set(n, x); }
    let list = [...by.values()]; if (list.some((x) => x.k >= 2)) list = list.filter((x) => x.k >= 2);
    if (list.length < 2) return null;
    const best = list.sort((a, b) => a.c / a.a - b.c / b.a)[0];
    return best.n + ' · ' + dec(best.c / best.a, 3) + ' ' + w('perUnit', { u: D.electric ? w('kwh') : w('l') });
  }
  function keyCard(D) {
    const f = D.fstats, unit = D.electric ? w('kwh') : w('l');
    // the attention strip already lists overdue / urgent ones, so this shows the next one after them
    const next = D.remStates.find((x) => x.status !== 'overdue' && x.status !== 'urgent') || D.remStates[0];
    const big = [
      `<div class="gr-big"><span>${esc(w('kmNow'))}</span><b>${num(D.currentKm)}<small> km</small></b>${D.kmYear != null ? `<em>${esc(w('kmYearSub', { km: num(D.kmYear) }))}</em>` : ''}</div>`,
      `<div class="gr-big"><span>${esc(w('thisMonth'))}</span><b>${esc(eur(D.tot(D.month), 0))}</b><em>${esc(w('thisYearSub', { v: eur(D.tot(D.year), 0) }))}</em></div>`,
      next ? `<div class="gr-big next ${next.status}" data-goto="rem"><span>${esc(w('nextDue'))}</span><b class="t">${esc(remTitle(next.rem))}</b><em class="gr-pill ${next.status}">${esc(remSummary(next))}</em></div>`
        : `<div class="gr-big"><span>${esc(w('nextDue'))}</span><b class="t">–</b><em>${esc(w('noNext'))}</em></div>`,
    ];
    const small = [
      [w('perKm'), D.perKm != null ? eur(D.perKm * 100, 2) : '–'],
      fillsYear(D) ? [w('fillsYear'), num(fillsYear(D))] : null,
      cheapest(D) ? [w('cheapest'), cheapest(D)] : null,
      [w('consumption'), f.cons != null ? (f.est ? '≈ ' : '') + T(D.electric ? 'consumptionKwh' : 'consumptionLiters', { value: dec(f.cons, 1) }) : '–'],
      [w('avgPrice'), f.avg != null ? dec(f.avg, 3) + ' ' + w('perUnit', { u: unit }) : '–'],
      D.invested > 0 ? [w('invested'), eur(D.invested, 0)] : null,
    ].filter(Boolean);
    return `<div class="gr-bigs">${big.join('')}</div>
      <div class="gr-smalls">${small.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
  }

  // ---- needs attention: overdue / urgent reminders and unpaid tickets, right under the car
  function attentionCard(D) {
    const items = [];
    D.remStates.filter((s) => s.status === 'overdue' || s.status === 'urgent').forEach((s) => items.push(
      `<div class="gr-attn-i ${s.status}" data-goto="rem"><span class="ic">${s.status === 'overdue' ? '⚠' : '!'}</span><b>${esc(remTitle(s.rem))}</b><span>${esc(remSummary(s))}</span></div>`));
    D.tickets.filter((t) => t.status === 'unpaid').sort((a, b) => (a.dueDate || 9e15) - (b.dueDate || 9e15)).forEach((t) => {
      const i = D.records.findIndex((r) => r.src === t);
      const left = t.dueDate ? Math.ceil((t.dueDate - Date.now()) / 864e5) : null;
      const when = t.dueDate ? w('payBy', { d: dstr(t.dueDate) }) + ' · ' + (left < 0 ? w('ticketLate', { n: -left }) : w('ticketLeft', { n: left })) : w('ticketFrom', { d: dstr(t.date) });
      const then = t.fullAmount != null ? w('ticketThen', { a: eur(t.fullAmount) }) : '';
      items.push(`<div class="gr-attn-i ticket${left != null && left < 0 ? ' late' : ''}" data-rec="${i}" tabindex="0"><span class="ic">🎫</span><b>${esc(w('unpaid', { a: eur(t.amount) }))}</b><span>${esc([ticketType(t.type), when, then].filter(Boolean).join(' · '))}</span></div>`);
    });
    if (!items.length) return D.reminders.length || D.tickets.length ? `<div class="gr-attn ok"><span class="ic">✓</span>${esc(w('attnOk'))}</div>` : '';
    return `<div class="gr-attn">${items.join('')}</div>`;
  }

  // ---- monthly costs: stacked bars, fuel / service / tickets (palette slots 1–3, validated on both card colours)
  const SERIES = [['fuel', 'c1'], ['service', 'c2'], ['tickets', 'c3']];
  function chartCard(D) {
    const any = D.months.some((m) => m.fuel + m.service + m.tickets > 0);
    const mlabel = (d) => d.toLocaleDateString(locale(), { month: 'short' });
    const all = D.tot(D.all);
    const split = all > 0 ? `<div class="gr-money"><div class="gr-ch"><h2 class="pf-h">${esc(w('moneyH'))}</h2><span class="pf-muted pf-small">${esc(w('moneySub', { v: eur(all, 0) }))}</span></div>
      <div class="gr-split">${SERIES.filter(([k]) => D.all[k] > 0).map(([k, c]) => `<i class="${c}" style="flex:${D.all[k]}" title="${esc(w(k))}: ${esc(eur(D.all[k]))}"></i>`).join('')}</div>
      <div class="gr-split-l">${SERIES.map(([k, c]) => `<div><i class="${c}"></i><span>${esc(w(k))}</span><b>${esc(eur(D.all[k], 0))}</b><small>${Math.round(D.all[k] / all * 100)}%</small></div>`).join('')}</div></div>` : '';
    const head = `${split}<div class="gr-ch"><div><h2 class="pf-h">${esc(w('chartH'))}</h2><div class="pf-muted pf-small">${esc(w('chartSub'))}</div></div>
      ${any ? `<div class="gr-seg"><button data-view="chart" class="${ui.table ? '' : 'on'}">${esc(w('showChart'))}</button><button data-view="table" class="${ui.table ? 'on' : ''}">${esc(w('showTable'))}</button></div>` : ''}</div>`;
    if (!any) return `<div class="pf-card pf-pad">${head}<p class="pf-muted">${esc(w('noSpend'))}</p></div>`;
    const legend = `<div class="gr-legend">${SERIES.map(([k, c]) => `<span><i class="${c}"></i>${esc(w(k))}</span>`).join('')}</div>`;
    if (ui.table) {
      return `<div class="pf-card pf-pad">${head}<div class="gr-scroll"><table class="gr-table"><thead><tr><th>${esc(w('month'))}</th>${SERIES.map(([k]) => `<th class="r">${esc(w(k))}</th>`).join('')}<th class="r">${esc(w('total'))}</th></tr></thead>
        <tbody>${D.months.slice().reverse().map((m) => `<tr><td>${esc(m.d.toLocaleDateString(locale(), { month: 'long', year: 'numeric' }))}</td>${SERIES.map(([k]) => `<td class="r">${eur(m[k])}</td>`).join('')}<td class="r"><b>${eur(m.fuel + m.service + m.tickets)}</b></td></tr>`).join('')}</tbody></table></div></div>`;
    }
    const W_ = Math.max(320, Math.min(960, app.clientWidth - 40)), H = W_ < 500 ? 210 : 250, L = 56, R = 8, Tp = 12, B = 28, pw = W_ - L - R, ph = H - Tp - B;
    const max = Math.max(...D.months.map((m) => m.fuel + m.service + m.tickets));
    const step = niceStep(max / 4), top = Math.max(step * Math.ceil(max / step), step);
    const y = (v) => Tp + ph - (v / top) * ph;
    const slot = pw / 12, bw = Math.min(34, slot * 0.56);
    let grid = '';
    for (let v = 0; v <= top + 1e-9; v += step) grid += `<line x1="${L}" x2="${W_ - R}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? 'base' : 'gl'}"/><text x="${L - 8}" y="${y(v) + 4}" class="yl">${esc(eur(v, 0))}</text>`;
    let bars = '';
    D.months.forEach((m, i) => {
      const x = L + slot * i + (slot - bw) / 2;
      const segs = SERIES.map(([k, c]) => [m[k], c]).filter((s) => s[0] > 0);
      let base = 0;
      segs.forEach(([v, c], j) => {
        const y0 = y(base), y1 = y(base + v), last = j === segs.length - 1;
        const h = Math.max(y0 - y1 - (last ? 0 : 2), 1); // 2px gap between segments
        bars += last ? `<path class="${c}" d="${roundTop(x, y0 - h, bw, h, Math.min(4, h))}"/>` : `<rect class="${c}" x="${x}" y="${y0 - h}" width="${bw}" height="${h}"/>`;
        base += v;
      });
      if (slot >= 40 || (11 - i) % 2 === 0) bars += `<text x="${x + bw / 2}" y="${H - 8}" class="xl">${esc(mlabel(m.d))}</text>`;
      bars += `
        <rect class="hit" data-i="${i}" x="${L + slot * i}" y="${Tp}" width="${slot}" height="${ph + B}"/>`;
    });
    return `<div class="pf-card pf-pad">${head}${legend}<svg class="gr-chart" viewBox="0 0 ${W_} ${H}" role="img" aria-label="${esc(w('chartH'))}">${grid}${bars}</svg></div>`;
  }
  const niceStep = (raw) => { if (raw <= 0) return 10; const p = Math.pow(10, Math.floor(Math.log10(raw))); const f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };
  const roundTop = (x, y, w_, h, r) => `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w_ - r}Q${x + w_},${y} ${x + w_},${y + r}V${y + h}Z`;
  function bindChart(D) {
    const svg = app.querySelector('.gr-chart'), tip = $('tip'); if (!svg) return;
    const hide = () => { tip.style.display = 'none'; svg.querySelectorAll('.hit.on').forEach((e) => e.classList.remove('on')); };
    svg.addEventListener('mousemove', (e) => {
      const h = e.target.closest('.hit'); if (!h) { hide(); return; }
      svg.querySelectorAll('.hit.on').forEach((x) => x !== h && x.classList.remove('on')); h.classList.add('on');
      const m = D.months[+h.dataset.i];
      tip.innerHTML = `<b>${esc(m.d.toLocaleDateString(locale(), { month: 'long', year: 'numeric' }))}</b>${SERIES.map(([k, c]) => `<div><i class="${c}"></i>${esc(w(k))}<span>${eur(m[k])}</span></div>`).join('')}
        <div class="t">${esc(w('total'))}<span>${eur(m.fuel + m.service + m.tickets)}</span></div>`;
      tip.style.display = 'block';
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let lx = e.clientX + 14, ly = e.clientY - th - 10;
      if (lx + tw > innerWidth - 8) lx = e.clientX - tw - 14;
      if (ly < 8) ly = e.clientY + 16;
      tip.style.left = lx + 'px'; tip.style.top = ly + 'px';
    });
    svg.addEventListener('mouseleave', hide);
  }

  // reminders: folded card (remembered; folded by default on phones), needs-attention ones first,
  // the ok ones behind "Show all", and "Mark as done" = a service form linked to the reminder (like the app)
  function remCard(D) {
    const icon = { overdue: '⚠', urgent: '!', dueSoon: '◷', ok: '✓' };
    let open; try { open = localStorage.getItem('gr_rem_open'); } catch (_) {}
    open = open == null ? !matchMedia('(max-width:640px)').matches : open === '1';
    const hot = D.remStates.filter((s) => s.status !== 'ok'), n = D.remStates.length;
    const counts = ['overdue', 'urgent', 'dueSoon', 'ok'].map((k) => [k, D.remStates.filter((s) => s.status === k).length]).filter(([, c]) => c);
    const chips = counts.map(([k, c]) => `<span class="gr-pill ${k}">${icon[k]} ${c}</span>`).join('');
    const list = ui.remAll || !hot.length ? D.remStates : hot;
    const row = (s) => {
      const r = s.rem, ev = [r.intervalKm ? num(r.intervalKm) + ' km' : '', r.intervalMonths ? w('months', { n: r.intervalMonths }) : ''].filter(Boolean).join(' / ');
      const due = [s.dueDate ? w('dueOn', { d: dstr(s.dueDate) }) : '', s.dueKm != null ? w('dueAt', { km: num(s.dueKm) }) : ''].filter(Boolean).join(' · ');
      return `<div class="gr-rem ${s.status}${canEdit() ? ' ge-click' : ''}"${canEdit() ? ` data-ge="rem" data-id="${esc(r.id)}" tabindex="0"` : ''}><div class="gr-rem-h"><b>${esc(remTitle(r))}</b><span class="gr-pill ${s.status}">${icon[s.status]} ${esc(remSummary(s))}</span></div>
        <div class="pf-muted pf-small">${esc([catLabel(r.category), ev ? w('every', { v: ev }) : '', due].filter(Boolean).join(' · '))}</div>
        <div class="pf-muted pf-small">${esc(w('lastDone', { d: dstr(s.lastDate) + (s.lastKm ? ', ' + num(s.lastKm) + ' km' : '') }))}${s.fromRecord ? ' · ' + esc(w('fromRecord')) : ''}</div>
        ${canEdit() && s.status !== 'ok' ? `<button class="pf-btn gr-remdone" data-ge="done" data-id="${esc(r.id)}">${esc(w('remDone'))}</button>` : ''}</div>`;
    };
    const body = n ? `${!hot.length ? `<p class="pf-muted pf-small" style="margin:0 0 10px">${esc(w('remAllOk', { n }))}</p>` : ''}
      ${hot.length || ui.remAll ? `<div class="gr-rems">${list.map(row).join('')}</div>` : ''}
      ${hot.length && hot.length < n ? `<button class="linkbtn" data-remall>${esc(ui.remAll ? w('remLess') : w('remAll', { n }))}</button>` : ''}
      ${!hot.length ? `<button class="linkbtn" data-remall>${esc(ui.remAll ? w('remLess') : w('remAll', { n }))}</button>` : ''}`
      : `<p class="pf-muted">${esc(w('noRem'))}</p>`;
    const addBtn = canEdit() ? `<button class="pf-btn2" data-ge="new" data-kind="reminder" style="margin-top:12px">＋ ${esc(w('remAdd'))}</button>` : '';
    return `<div class="pf-card pf-pad${open ? '' : ' gr-fold'}" id="remCard">
      <button class="gr-foldh" data-remfold aria-expanded="${open}"><h2 class="pf-h">${esc(w('remH'))}</h2><span class="gr-foldchips">${chips}</span><span class="gr-chev" aria-label="${esc(w(open ? 'remClose' : 'remOpen'))}">▾</span></button>
      <div class="gr-foldb">${canEdit() && !n ? '' : body}${addBtn}</div></div>`;
  }

  function filtered(D) {
    const q = ui.q.trim().toLowerCase();
    return D.records.filter((r) => (ui.kind === 'all' ? !r.derived : r.kind === ui.kind) && (ui.year === 'all' || (r.date && String(r.date.getFullYear()) === ui.year))
      && (!q || [r.title, r.info, r.notes, r.src.plate, r.src.reference, r.src.partNumber, r.src.fittedBy].join(' ').toLowerCase().includes(q)));
  }
  const KIND_ICON = { fuel: '⛽', service: '🔧', mileage: '📍', modification: '🛠', ticket: '🎫' };
  function recordsCard(D) {
    const kinds = ['all', 'fuel', 'service', 'mileage', 'modification', 'ticket'];
    const count = (k) => (k === 'all' ? D.records.filter((r) => !r.derived).length : D.records.filter((r) => r.kind === k).length);
    const years = [...new Set(D.records.filter((r) => r.date).map((r) => r.date.getFullYear()))].sort((a, b) => b - a);
    if (ui.year !== 'all' && !years.includes(+ui.year)) ui.year = 'all';
    const list = filtered(D), shown = list.slice(0, ui.show);
    const kmText = (r) => (r.km != null && r.km > 0 ? (r.kmEst ? '≈ ' : '') + num(r.km) + ' km' : '');
    let body;
    if (ui.recTable) {
      body = `<div class="gr-scroll"><table class="gr-table gr-recs"><thead><tr><th>${esc(w('date'))}</th><th>${esc(w('kind'))}</th><th>${esc(w('name'))}</th><th class="r">${esc(w('km'))}</th><th class="r">${esc(w('cost'))}</th></tr></thead><tbody>${shown.map((r) => `<tr data-rec="${D.records.indexOf(r)}" tabindex="0"><td class="nw">${r.date ? esc(dstr(r.date)) : `<span class="pf-muted">${esc(w('noDate'))}</span>`}</td>
        <td><span class="gr-kind k-${r.kind}">${esc(w('one_' + r.kind))}</span></td><td><b>${esc(r.title)}</b>${r.info ? `<div class="pf-muted pf-small">${esc(r.info)}</div>` : ''}<div class="pf-muted pf-small mkm">${kmText(r)}</div></td>
        <td class="r nw">${kmText(r)}</td><td class="r nw">${r.cost != null ? esc(eur(r.cost)) : ''}</td></tr>`).join('')}</tbody></table></div>`;
    } else {
      // month groups with their total (of everything in the filter, not just the rows shown)
      const key = (r) => (r.date ? r.date.getFullYear() * 100 + r.date.getMonth() : -1);
      const totals = new Map(); list.forEach((r) => totals.set(key(r), (totals.get(key(r)) || 0) + (r.kind === 'ticket' && !['paid', 'unpaid'].includes(r.src.status) ? 0 : r.cost || 0)));
      let last = null, out = '';
      for (const r of shown) {
        const k = key(r);
        if (k !== last) {
          if (last !== null) out += '</div>';
          const label = r.date ? new Date(r.date.getFullYear(), r.date.getMonth(), 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' }) : w('noDateGroup');
          out += `<div class="gr-month"><span>${esc(label)}</span>${totals.get(k) ? `<b>${esc(eur(totals.get(k)))}</b>` : ''}</div><div class="gr-tl">`;
          last = k;
        }
        out += `<div class="gr-row" data-rec="${D.records.indexOf(r)}" tabindex="0"><span class="gr-ico k-${r.kind}">${KIND_ICON[r.kind]}</span>
          <div class="gr-row-m"><b>${esc(r.title)}</b><span>${esc([r.date ? r.date.toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) : '', r.info].filter(Boolean).join(' · '))}</span></div>
          <div class="gr-row-r">${r.cost != null ? `<b>${esc(eur(r.cost))}</b>` : ''}<span>${kmText(r)}</span></div></div>`;
      }
      if (last !== null) out += '</div>';
      body = out;
    }
    return `<div class="pf-card pf-pad" id="recCard"><div class="gr-ch"><h2 class="pf-h">${esc(w('recH'))}</h2>
        ${D.records.length ? `<div class="gr-recbar"><div class="gr-seg"><button data-recview="list" class="${ui.recTable ? '' : 'on'}">${esc(w('viewList'))}</button><button data-recview="table" class="${ui.recTable ? 'on' : ''}">${esc(w('showTable'))}</button></div><button class="pf-btn2" id="csv">⬇ CSV</button></div>` : ''}</div>
      ${D.records.length ? `<div class="gr-kinds">${kinds.filter((k) => k === 'all' || count(k)).map((k) => `<button data-kind="${k}" class="${ui.kind === k ? 'on' : ''}">${k === 'all' ? '' : KIND_ICON[k] + ' '}${esc(w('k_' + k))} <span>${count(k)}</span></button>`).join('')}</div>
      <div class="gr-filters pf-f"><input id="q" type="search" placeholder="${esc(w('search'))}" value="${esc(ui.q)}"><select id="yr"><option value="all">${esc(w('allYears'))}</option>${years.map((y) => `<option ${String(y) === ui.year ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
      ${list.length ? body + (list.length > ui.show ? `<div style="text-align:center;margin-top:14px"><button class="pf-btn2" id="more">${esc(w('more', { n: list.length - ui.show }))}</button></div>` : '')
        : `<p class="pf-muted">${esc(w('none'))}</p>`}` : `<p class="pf-muted">${esc(w('empty'))}</p>`}</div>`;
  }

  // ------------------------------------------------------------ record details
  const modal = $('modal'), sheet = $('sheet');
  const closeSheet = () => { modal.classList.remove('on'); sheet.innerHTML = ''; };
  modal.addEventListener('mousedown', (e) => { if (e.target === modal) closeSheet(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSheet();
    if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-rec]')) openRecord(+e.target.dataset.rec);
  });
  function openRecord(i) {
    const car = currentCar(), D = carData(car), r = D.records[i]; if (!r) return;
    const s = r.src, unit = D.electric ? w('kwh') : w('l');
    const rows = [];
    const add = (k, v) => { if (v !== '' && v != null) rows.push([k, v]); };
    add(w('date'), r.date ? dstr(r.date) : '');
    if (r.kind === 'fuel') {
      add(w('station'), s.station); add(w('grade'), gradeLabel(s.grade)); add(w('amount'), dec(s.amount, 2) + ' ' + unit);
      add(w('unitPrice'), r.unitPrice != null ? dec(r.unitPrice, 3) + ' ' + w('perUnit', { u: unit }) : ''); add(w('cost'), eur(s.cost));
      add(w('km'), s.odometer != null ? num(s.odometer) + ' km' + (s.odometerEstimated ? ' (' + w('estimated') + ')' : '') : ''); add('', s.fullTank ? w('full') : w('partial'));
    } else if (r.kind === 'service') {
      add(w('category'), catLabel(s.category)); add(w('km'), num(s.mileage) + ' km'); add(w('cost'), eur(s.cost));
      Object.entries(s.details || {}).forEach(([k, v]) => add(detLabel(k), optLabel(v)));
    } else if (r.kind === 'mileage') {
      add(w('km'), num(s.km) + ' km'); add(T('sourceManual') === sourceLabel(s.source) ? '' : w('info'), sourceLabel(s.source));
      if (s.correctedFromKm != null) add('✎', w('corrected', { km: num(s.correctedFromKm), why: s.correctionReason || '' }));
    } else if (r.kind === 'modification') {
      add(w('category'), catLabel(s.category)); add(w('status'), modStatus(s.status)); add(w('brand'), s.brand); add(w('partNo'), s.partNumber);
      add(w('km'), s.mileage != null ? num(s.mileage) + ' km' : ''); add(w('parts'), s.partsCost ? eur(s.partsCost) : ''); add(w('labour'), s.labourCost ? eur(s.labourCost) : '');
      add(w('cost'), eur(s.partsCost + s.labourCost)); add(w('fittedBy'), s.fittedBy);
    } else if (r.kind === 'ticket') {
      add(w('kind'), ticketType(s.type)); add(w('status'), ticketStatus(s.status)); add(w('cost'), eur(s.amount)); add(w('place'), s.place); add(w('dueDate'), s.dueDate ? dstr(s.dueDate) : '');
    }
    const link = r.kind === 'modification' && /^https?:\/\//i.test(s.link || '') ? s.link : '';
    const photos = [...(s.beforePhotoFiles || []).map((f) => [f, true]), ...(s.photoFiles || []).map((f) => [f, false])];
    sheet.className = 'pf-sheet';
    sheet.innerHTML = `<div class="gr-det"><div class="gr-det-h"><span class="gr-kind k-${r.kind}">${esc(w('one_' + r.kind))}</span><button class="iconbtn" id="dClose" aria-label="${esc(w('close'))}">✕</button></div>
      <h2>${esc(r.title)}</h2>
      <dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      ${link ? `<p><a href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(w('link'))} ↗</a></p>` : ''}
      ${s.notes ? `<h3>${esc(w('notes'))}</h3><p class="gr-notes">${esc(s.notes)}</p>` : ''}
      ${photos.length ? `<h3>${esc(w('photos'))}</h3><div class="gr-photos" id="dPhotos">${photos.map(([, b]) => `<div class="gr-ph">${b ? `<i>${esc(w('before'))}</i>` : ''}</div>`).join('')}</div>` : ''}
      ${canEdit() && !r.derived ? E().recordButtons(r) : ''}</div>`;
    modal.classList.add('on'); sheet.scrollTop = 0;
    $('dClose').onclick = closeSheet;
    if (photos.length) {
      sb.storage.from('car-files').createSignedUrls(photos.map(([f]) => car.rowId + '/' + f), 3600).then(({ data, error }) => {
        const box = $('dPhotos'); if (!box) return;
        if (error || !data) { box.innerHTML = `<p class="pf-muted">${esc(w('photoErr'))}</p>`; return; }
        [...box.children].forEach((el, j) => { const u = data[j] && data[j].signedUrl; if (u) el.insertAdjacentHTML('afterbegin', `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="" loading="lazy"></a>`); else el.classList.add('miss'); });
      });
    }
  }

  // ------------------------------------------------------------ CSV (Excel: ";" and decimal comma for lv/ru)
  function downloadCsv() {
    const car = currentCar(), D = carData(car), list = filtered(D);
    const sep = lang === 'en' ? ',' : ';', dc = lang === 'en' ? '.' : ',';
    const nf = (v, d) => (v == null || v === '' ? '' : Number(v).toFixed(d).replace('.', dc));
    const cell = (v) => { const s = String(v ?? ''); return s.includes(sep) || /["\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const iso = (d) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '');
    const head = [w('date'), w('kind'), w('name'), w('info'), w('km') + ' (km)', w('cost') + ' (EUR)', w('amount'), w('unitPrice'), w('notes')];
    const lines = [head, ...list.map((r) => [iso(r.date), w('one_' + r.kind), r.title, r.info, r.km != null && r.km > 0 ? Math.round(r.km) : '', nf(r.cost, 2),
      r.amount != null ? nf(r.amount, 2) : '', r.unitPrice != null ? nf(r.unitPrice, 3) : '', r.notes.replace(/\s+/g, ' ')])].map((l) => l.map(cell).join(sep));
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    const safeName = carName(car).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'car';
    a.href = URL.createObjectURL(blob); a.download = `MYKARR-${safeName}-${ui.kind}-${iso(new Date())}.csv`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ------------------------------------------------------------ events
  const rerenderRecords = () => {
    const D = carData(currentCar()), last = $('recCard');
    const focus = document.activeElement && document.activeElement.id === 'q', pos = focus ? document.activeElement.selectionStart : 0;
    last.outerHTML = recordsCard(D);
    if (focus) { const q = $('q'); q.focus(); q.setSelectionRange(pos, pos); }
  };
  app.addEventListener('click', (e) => {
    const c = e.target.closest('[data-car]');
    if (e.target.closest('[data-remfold]')) { const card = document.getElementById('remCard'); const open = card.classList.contains('gr-fold'); card.classList.toggle('gr-fold', !open); e.target.closest('[data-remfold]').setAttribute('aria-expanded', open); try { localStorage.setItem('gr_rem_open', open ? '1' : '0'); } catch (_) {} return; }
    if (e.target.closest('[data-remall]')) { ui.remAll = !ui.remAll; render(); return; }
    if (c) { ui.car = c.dataset.car; ui.kind = 'all'; ui.year = 'all'; ui.q = ''; ui.show = 50; try { localStorage.setItem('mk_garage_car', ui.car); } catch (_) {} render(); return; }
    const v = e.target.closest('[data-view]'); if (v) { ui.table = v.dataset.view === 'table'; render(); return; }
    const k = e.target.closest('[data-kind]'); if (k) { ui.kind = k.dataset.kind; ui.show = 50; rerenderRecords(); return; }
    if (e.target.closest('#more')) { ui.show += 100; rerenderRecords(); return; }
    if (e.target.closest('#csv')) { downloadCsv(); return; }
    const rv = e.target.closest('[data-recview]'); if (rv) { ui.recTable = rv.dataset.recview === 'table'; rerenderRecords(); return; }
    if (e.target.closest('[data-goto="rem"]')) { const rc = $('remCard'); if (rc) rc.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const r = e.target.closest('[data-rec]'); if (r && +r.dataset.rec >= 0) openRecord(+r.dataset.rec);
  });
  // the chart is drawn at the page's width so its labels stay readable on phones
  let lastW = innerWidth, rT;
  addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { if (Math.abs(innerWidth - lastW) > 40 && G && !ui.table) { lastW = innerWidth; const c = app.querySelector('.gr-chart'); if (c) render(); } }, 200); });
  app.addEventListener('input', (e) => { if (e.target.id === 'q') { ui.q = e.target.value; ui.show = 50; rerenderRecords(); } });
  app.addEventListener('change', (e) => { if (e.target.id === 'yr') { ui.year = e.target.value; ui.show = 50; rerenderRecords(); } });

  // ------------------------------------------------------------ for assets/garage-edit.js
  window.GR = {
    sb, esc, lang: () => lang, G: () => G, currentCar, carData, carName, closeSheet, modal, sheet, num, parseDate: date,
    fuelTypeLabel, gradeLabel, catLabel, ticketType, ticketStatus, remTitle,
    refresh: () => refresh(),
    render: () => render(),
    signedIn: () => !!session,
    selectCar(id) { ui.car = id; ui.kind = 'all'; ui.year = 'all'; ui.q = ''; ui.show = 50; },
  };

  // ------------------------------------------------------------ start
  async function refresh() {
    loadState = 'loading';
    try { await load(); loadState = 'ok'; } catch (e) { console.error(e); loadState = 'error'; }
    render();
  }
  sb.auth.onAuthStateChange((event, s) => {
    const before = session && session.user.id; session = s;
    if (!s || s.user.id !== before) { G = null; loadState = 'idle'; }
    setTimeout(render, 0);
  });
  sb.auth.getSession().then(({ data }) => { session = data.session; render(); });
})();
