// MYKARR web garage: adding and editing (cars, fill-ups, service, reminders, tickets, mileage).
// Loaded after garage.js, which hands over what it needs in window.GR.
// Writes only through the RPCs in supabase/web_edit.sql (web_save_car, web_save_item, web_delete_item,
// web_delete_car): the server checks who may edit and that every record has the shape the app reads
// (lib/models/*.dart toJson). Records keep every field the website doesn't know ({...old, ...new}).
(function () {
  const GR = window.GR; if (!GR) return;
  const { esc, sb } = GR;
  const $ = (id) => document.getElementById(id);

  // ------------------------------------------------------------ texts
  const X = {
    lv: {
      insH: 'Uzliec MYKARR uz sākuma ekrāna', insP: 'Atveras kā lietotne, bez pārlūka joslām.', install: 'Uzstādīt', later: 'Vēlāk', gotIt: 'Skaidrs',
      g1_safari: 'Spied Kopīgot ⬆︎ ekrāna apakšā (bultiņa rāda, kur).', g1_chrome: 'Spied Kopīgot ⬆︎ adreses joslā augšā pa labi (vai apakšā, ja josla ir pārvietota).',
      g1_firefox: 'Spied izvēlni ☰ apakšā pa labi, tad Kopīgot ⬆︎.', g1_edge: 'Spied izvēlni ⋯ apakšā, tad Kopīgot ⬆︎.', g1_other: 'Atver pārlūka Kopīgot ⬆︎ izvēlni.',
      g2: 'Ritini uz leju un izvēlies “Pievienot sākuma ekrānam”.', g3: 'Spied “Pievienot”. MYKARR ikona parādīsies sākuma ekrānā.',
      gOther: 'Ja šīs izvēles nav, atver mykarr.app/garage Safari vai Chrome.',
      add: 'Pievienot', addCar: 'Pievienot auto', editCar: 'Labot auto', newCar: 'Jauns auto', addFuel: 'Uzpilde', addService: 'Serviss', addReminder: 'Atgādinājums',
      addTicket: 'Sods', addMileage: 'Nobraukums', addWhat: 'Ko pievienot?', beta: '🧪 Labošana vietnē ir testā: to redz tikai komanda un beta testētāji.',
      save: 'Saglabāt', cancel: 'Atcelt', del: 'Dzēst', edit: 'Labot', saving: 'Saglabā…', saved: 'Saglabāts ✓', deleted: 'Izdzēsts',
      make: 'Marka', model: 'Modelis', year: 'Gads', nickname: 'Segvārds (nav obligāti)', plate: 'Numurzīme (nav obligāti)', fuelType: 'Degviela',
      startKm: 'Nobraukums tagad (km)', ownedSince: 'Pieder kopš (nav obligāti)', carPhoto: 'Auto foto', changePhoto: 'Mainīt foto', removePhoto: 'Noņemt foto',
      delCar: 'Dzēst auto', delCarQ: 'Dzēst “{n}” un visus tā ierakstus un foto? To nevar atsaukt. Tas pazudīs arī lietotnē.',
      delCarShared: 'Šis auto ir kopīgs: dzēst var tikai tā īpašnieks.',
      date: 'Datums', amountL: 'Litri', amountK: 'kWh', price: 'Cena par {u}', total: 'Kopā (€)', odo: 'Odometrs (km, nav obligāti)', odoHint: 'pēdējais: {km} km',
      full: 'Pilna tvertne', station: 'Stacija', stationPh: 'Meklē: Circle K, Neste, iela…', nearMe: '📍 Tuvumā', locating: 'Meklē tavu atrašanās vietu…',
      locFail: 'Atrašanās vietu neizdevās noteikt. Meklē pēc nosaukuma vai ielas.', grade: 'Marka', notes: 'Piezīmes (nav obligāti)', photos: 'Foto un čeki',
      addPhoto: '📷 Pievienot foto', share: 'Dalīties ar cenu kartē (anonīmi)', shareHint: 'Tikai stacijai no saraksta, ja uzpilde nav vecāka par 7 dienām.',
      differsQ: 'Kartē šai stacijai ir {map} €, tu maksāji {paid} €. Kas tā bija?', pump: 'Cena uz sūkņa', discount: 'Man bija atlaide', fixIt: 'Kļūda, labošu',
      shared: 'Cena nosūtīta kartei. Paldies!',
      category: 'Kategorija', title: 'Nosaukums', km: 'Nobraukums (km)', cost: 'Summa (€)', forReminder: 'Skaitās atgādinājumam', none: 'Nevienam',
      remindNext: 'Atgādināt nākamreiz', everyKm: 'Ik pēc km', everyMonths: 'Ik pēc mēnešiem', remDetails: 'Detaļas (riepas, eļļa…) paliek kā lietotnē.',
      rTitle: 'Nosaukums', lastDate: 'Pēdējo reizi darīts', lastKm: 'Nobraukums tajā reizē (km)', firstDue: 'Pirmais termiņš (nav obligāti)',
      keyword: 'Tikai ieraksti ar šo vārdu nosaukumā (nav obligāti)', needInterval: 'Ievadi km, mēnešus vai pirmo termiņu.',
      tType: 'Veids', tAmount: 'Summa (€)', tFull: 'Pilns sods (ja vēlāk, nav obligāti)', tDue: 'Apmaksāt līdz (nav obligāti)', tFullDue: 'Pilnā soda termiņš (nav obligāti)',
      tPlace: 'Vieta (nav obligāti)', tStatus: 'Statuss', markPaid: '✓ Atzīmēt kā apmaksātu',
      mKm: 'Odometra rādījums (km)', mLower: 'Tas ir mazāk nekā pēdējais rādījums ({km} km). Ja tā ir kļūda odometrā, labo to lietotnē.',
      delQ: 'Dzēst šo ierakstu? Tas pazudīs arī lietotnē.', req: 'Aizpildi: {f}', bad: 'Pārbaudi laukus: {f}',
      eClosed: 'Labošana vietnē vēl nav atvērta tavam kontam.', eMember: 'Tev vairs nav piekļuves šim auto.', eOwner: 'To var tikai auto īpašnieks.',
      eMany: 'Pārāk daudz izmaiņu. Pamēģini pēc brīža.', eNet: 'Neizdevās saglabāt. Pārbaudi internetu un mēģini vēlreiz.', ePhoto: 'Foto neizdevās augšupielādēt.',
      syncNote: 'Viss, ko pievieno šeit, parādās arī MYKARR lietotnē tajā pašā kontā.',
    },
    en: {
      insH: 'Put MYKARR on your Home Screen', insP: 'Opens like an app, without the browser bars.', install: 'Install', later: 'Later', gotIt: 'Got it',
      g1_safari: 'Tap Share ⬆︎ at the bottom of the screen (the arrow shows where).', g1_chrome: 'Tap Share ⬆︎ in the address bar, top right (or at the bottom if you moved the bar).',
      g1_firefox: 'Tap the menu ☰ at the bottom right, then Share ⬆︎.', g1_edge: 'Tap the menu ⋯ at the bottom, then Share ⬆︎.', g1_other: 'Open your browser\'s Share ⬆︎ menu.',
      g2: 'Scroll down and pick “Add to Home Screen”.', g3: 'Tap “Add”. The MYKARR icon appears on your Home Screen.',
      gOther: 'If that option isn\'t there, open mykarr.app/garage in Safari or Chrome.',
      add: 'Add', addCar: 'Add a car', editCar: 'Edit car', newCar: 'New car', addFuel: 'Fill-up', addService: 'Service', addReminder: 'Reminder',
      addTicket: 'Ticket', addMileage: 'Mileage', addWhat: 'What do you want to add?', beta: '🧪 Editing on the website is in testing: only the team and beta testers see it.',
      save: 'Save', cancel: 'Cancel', del: 'Delete', edit: 'Edit', saving: 'Saving…', saved: 'Saved ✓', deleted: 'Deleted',
      make: 'Make', model: 'Model', year: 'Year', nickname: 'Nickname (optional)', plate: 'Plate (optional)', fuelType: 'Fuel',
      startKm: 'Mileage now (km)', ownedSince: 'Owned since (optional)', carPhoto: 'Car photo', changePhoto: 'Change photo', removePhoto: 'Remove photo',
      delCar: 'Delete car', delCarQ: 'Delete “{n}” with all its records and photos? This can\'t be undone. It also disappears from the app.',
      delCarShared: 'This car is shared: only its owner can delete it.',
      date: 'Date', amountL: 'Litres', amountK: 'kWh', price: 'Price per {u}', total: 'Total (€)', odo: 'Odometer (km, optional)', odoHint: 'last: {km} km',
      full: 'Full tank', station: 'Station', stationPh: 'Search: Circle K, Neste, street…', nearMe: '📍 Near me', locating: 'Finding where you are…',
      locFail: 'Couldn\'t get your location. Search by name or street.', grade: 'Grade', notes: 'Notes (optional)', photos: 'Photos and receipts',
      addPhoto: '📷 Add photo', share: 'Share the price on the map (anonymously)', shareHint: 'Only for a station from the list, fill-ups up to 7 days old.',
      differsQ: 'The map shows {map} € for this station, you paid {paid} €. What was it?', pump: 'Pump price', discount: 'I had a discount', fixIt: 'Typo, let me fix it',
      shared: 'Price sent to the map. Thanks!',
      category: 'Category', title: 'Title', km: 'Mileage (km)', cost: 'Amount (€)', forReminder: 'Counts for reminder', none: 'None',
      remindNext: 'Remind me next time', everyKm: 'Every km', everyMonths: 'Every months', remDetails: 'Details (tyres, oil…) stay as set in the app.',
      rTitle: 'Title', lastDate: 'Last done', lastKm: 'Mileage that time (km)', firstDue: 'First due date (optional)',
      keyword: 'Only records with this word in the title (optional)', needInterval: 'Enter km, months or a first due date.',
      tType: 'Type', tAmount: 'Amount (€)', tFull: 'Full fine if paid later (optional)', tDue: 'Pay by (optional)', tFullDue: 'Full fine deadline (optional)',
      tPlace: 'Place (optional)', tStatus: 'Status', markPaid: '✓ Mark as paid',
      mKm: 'Odometer reading (km)', mLower: 'That\'s lower than the last reading ({km} km). If the odometer was wrong, fix it in the app.',
      delQ: 'Delete this record? It also disappears from the app.', req: 'Fill in: {f}', bad: 'Check: {f}',
      eClosed: 'Editing on the website isn\'t open for your account yet.', eMember: 'You no longer have access to this car.', eOwner: 'Only the car\'s owner can do that.',
      eMany: 'Too many changes. Try again in a moment.', eNet: 'Couldn\'t save. Check your internet and try again.', ePhoto: 'Couldn\'t upload the photo.',
      syncNote: 'Everything you add here also shows up in the MYKARR app on the same account.',
    },
    ru: {
      insH: 'Добавь MYKARR на экран «Домой»', insP: 'Открывается как приложение, без панелей браузера.', install: 'Установить', later: 'Позже', gotIt: 'Понятно',
      g1_safari: 'Нажми «Поделиться» ⬆︎ внизу экрана (стрелка показывает где).', g1_chrome: 'Нажми «Поделиться» ⬆︎ в адресной строке справа вверху (или внизу, если ты её перенёс).',
      g1_firefox: 'Нажми меню ☰ внизу справа, затем «Поделиться» ⬆︎.', g1_edge: 'Нажми меню ⋯ внизу, затем «Поделиться» ⬆︎.', g1_other: 'Открой меню «Поделиться» ⬆︎ в браузере.',
      g2: 'Прокрути вниз и выбери «На экран „Домой“».', g3: 'Нажми «Добавить». Иконка MYKARR появится на экране «Домой».',
      gOther: 'Если такого пункта нет, открой mykarr.app/garage в Safari или Chrome.',
      add: 'Добавить', addCar: 'Добавить авто', editCar: 'Изменить авто', newCar: 'Новое авто', addFuel: 'Заправка', addService: 'Сервис', addReminder: 'Напоминание',
      addTicket: 'Штраф', addMileage: 'Пробег', addWhat: 'Что добавить?', beta: '🧪 Изменения на сайте в тесте: их видят только команда и бета-тестеры.',
      save: 'Сохранить', cancel: 'Отмена', del: 'Удалить', edit: 'Изменить', saving: 'Сохраняю…', saved: 'Сохранено ✓', deleted: 'Удалено',
      make: 'Марка', model: 'Модель', year: 'Год', nickname: 'Прозвище (необязательно)', plate: 'Номер (необязательно)', fuelType: 'Топливо',
      startKm: 'Пробег сейчас (км)', ownedSince: 'Владею с (необязательно)', carPhoto: 'Фото авто', changePhoto: 'Сменить фото', removePhoto: 'Убрать фото',
      delCar: 'Удалить авто', delCarQ: 'Удалить «{n}» со всеми записями и фото? Это нельзя отменить. Авто исчезнет и из приложения.',
      delCarShared: 'Это общее авто: удалить его может только владелец.',
      date: 'Дата', amountL: 'Литры', amountK: 'кВт·ч', price: 'Цена за {u}', total: 'Всего (€)', odo: 'Одометр (км, необязательно)', odoHint: 'последний: {km} км',
      full: 'Полный бак', station: 'Заправка', stationPh: 'Поиск: Circle K, Neste, улица…', nearMe: '📍 Рядом', locating: 'Определяю местоположение…',
      locFail: 'Не удалось определить местоположение. Ищи по названию или улице.', grade: 'Марка', notes: 'Заметки (необязательно)', photos: 'Фото и чеки',
      addPhoto: '📷 Добавить фото', share: 'Поделиться ценой на карте (анонимно)', shareHint: 'Только для заправки из списка и заправок не старше 7 дней.',
      differsQ: 'На карте для этой заправки {map} €, ты заплатил {paid} €. Что это было?', pump: 'Цена на колонке', discount: 'У меня была скидка', fixIt: 'Опечатка, исправлю',
      shared: 'Цена отправлена на карту. Спасибо!',
      category: 'Категория', title: 'Название', km: 'Пробег (км)', cost: 'Сумма (€)', forReminder: 'Засчитать напоминанию', none: 'Никакому',
      remindNext: 'Напомнить в следующий раз', everyKm: 'Каждые км', everyMonths: 'Каждые месяцев', remDetails: 'Детали (шины, масло…) остаются как в приложении.',
      rTitle: 'Название', lastDate: 'Последний раз', lastKm: 'Пробег тогда (км)', firstDue: 'Первый срок (необязательно)',
      keyword: 'Только записи с этим словом в названии (необязательно)', needInterval: 'Укажи км, месяцы или первый срок.',
      tType: 'Тип', tAmount: 'Сумма (€)', tFull: 'Полный штраф, если позже (необязательно)', tDue: 'Оплатить до (необязательно)', tFullDue: 'Срок полного штрафа (необязательно)',
      tPlace: 'Место (необязательно)', tStatus: 'Статус', markPaid: '✓ Отметить как оплаченный',
      mKm: 'Показание одометра (км)', mLower: 'Это меньше последнего показания ({km} км). Если одометр был неверным, исправь в приложении.',
      delQ: 'Удалить эту запись? Она исчезнет и из приложения.', req: 'Заполни: {f}', bad: 'Проверь: {f}',
      eClosed: 'Изменения на сайте для твоего аккаунта ещё не открыты.', eMember: 'У тебя больше нет доступа к этому авто.', eOwner: 'Это может только владелец авто.',
      eMany: 'Слишком много изменений. Попробуй чуть позже.', eNet: 'Не удалось сохранить. Проверь интернет и попробуй снова.', ePhoto: 'Не удалось загрузить фото.',
      syncNote: 'Всё, что добавляешь здесь, видно и в приложении MYKARR с этим же аккаунтом.',
    },
  };
  const x = (k, p) => String((X[GR.lang()] || X.en)[k] ?? X.en[k] ?? k).replace(/\{(\w+)\}/g, (m, q) => (p && p[q] != null ? p[q] : m));

  // ------------------------------------------------------------ helpers
  const CATS = ['Oil Change', 'Repair', 'Brakes', 'Tires', 'Inspection', 'Fluids', 'Filters', 'Battery', 'Lights', 'Insurance', 'Road Tax', 'Other'];
  const FUELS = ['petrol', 'diesel', 'hybrid', 'electric', 'lpg', 'other'];
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 15); return (c === 'x' ? r : (r & 3) | 8).toString(16); }));
  const p2 = (n) => String(n).padStart(2, '0');
  // Dart's DateTime.toIso8601String() of a local time: 2027-01-01T10:20:00.000 (no zone).
  const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}`;
  const dayVal = (d) => (d ? `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}` : '');
  const fromDay = (v) => { if (!v) return null; const [y, m, dd] = v.split('-').map(Number); return new Date(y, m - 1, dd); };
  const sameDay = (a, b) => a && b && dayVal(a) === dayVal(b);
  // A picked day: today = now (like the app's default), another day = midnight (like its date picker).
  // Editing and keeping the same day keeps the old time.
  const whenFor = (v, old) => { const d = fromDay(v); if (!d) return null; if (old && sameDay(old, d)) return old; return sameDay(d, new Date()) ? new Date() : d; };
  const numIn = (v) => { const s = String(v ?? '').trim().replace(/\s/g, '').replace(',', '.'); if (!s) return null; const n = Number(s); return isFinite(n) ? n : NaN; };
  const intIn = (v) => { const n = numIn(v); return n == null || isNaN(n) ? n : Math.round(n); };
  const r2 = (n) => Math.round(n * 100) / 100;
  const r3 = (n) => Math.round(n * 1000) / 1000;
  const raw = (kind, id) => { const car = GR.currentCar(); return (GR.G().byCar.get(car.id) || []).find((r) => r.kind === kind && r.id === id) || null; };
  const clean = (o) => { const out = { ...o }; delete out.kind; delete out.rowId; return out; };

  let STATUS = { allowed: false, open: false };
  GR.edit = {
    async load() {
      try { const { data } = await sb.rpc('web_edit_status'); STATUS = data || STATUS; } catch (_) { STATUS = { allowed: false, open: false }; }
    },
    allowed: () => !!STATUS.allowed,
    top: () => (!STATUS.allowed ? iosTip() : `<div class="ge-top">
        <button class="pf-btn" data-ge="add">＋ ${esc(x('add'))}</button>
        <button class="pf-btn2" data-ge="car">✎ ${esc(x('editCar'))}</button>
        <button class="pf-btn2" data-ge="newcar">🚗 ${esc(x('newCar'))}</button></div>
        ${STATUS.open ? '' : `<div class="ge-beta">${esc(x('beta'))}</div>`}${iosTip()}`),
    empty: () => (STATUS.allowed ? `<button class="pf-btn" data-ge="newcar">🚗 ${esc(x('addCar'))}</button>${STATUS.open ? '' : `<div class="ge-beta">${esc(x('beta'))}</div>`}` : ''),
    fab: () => (STATUS.allowed ? `<button class="ge-fab" data-ge="add" aria-label="${esc(x('add'))}">＋</button>` : ''),
    recordButtons(r) {
      if (!STATUS.allowed) return '';
      const kinds = ['fuel', 'service', 'ticket', 'mileage'];
      if (!kinds.includes(r.kind)) return '';
      const id = esc(r.src.id);
      return `<div class="ge-acts">${r.kind === 'ticket' && r.src.status === 'unpaid' ? `<button class="pf-btn" data-ge="paid" data-id="${id}">${esc(x('markPaid'))}</button>` : ''}
        <button class="pf-btn2" data-ge="edit" data-kind="${r.kind}" data-id="${id}">✎ ${esc(x('edit'))}</button>
        <button class="pf-btn2 ge-danger" data-ge="del" data-id="${id}">🗑 ${esc(x('del'))}</button></div>`;
    },
  };

  // garage.js may have loaded the cars before this file arrived: ask now and draw again.
  sb.auth.getSession().then(({ data }) => { if (data && data.session) GR.edit.load().then(() => { if (STATUS.allowed) GR.render(); }); });

  // ------------------------------------------------------------ install (Home Screen app)
  // Android Chrome: the browser's own one-tap install (beforeinstallprompt).
  // iPhone: no browser there lets a page install itself (Apple allows only the Share menu), so "Install" shows
  // a big arrow at that browser's Share button and the 2 taps left. Every iPhone browser can do it since iOS 16.4.
  const INS = { prompt: null };
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); INS.prompt = e; if (GR.G()) GR.render(); });
  addEventListener('appinstalled', () => { INS.prompt = null; hideInstall(3650); if (GR.G()) GR.render(); });
  const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const iosBrowser = () => { const ua = navigator.userAgent;
    return /CriOS/.test(ua) ? 'chrome' : /FxiOS/.test(ua) ? 'firefox' : /EdgiOS/.test(ua) ? 'edge'
      : /(OPiOS|OPT\/|YaBrowser|DuckDuckGo|GSA\/|FBAN|FBAV|Instagram)/.test(ua) ? 'other' : 'safari'; };
  function hideInstall(days) { try { localStorage.setItem('mk_install_hide', String(Date.now() + days * 864e5)); } catch (_) {} }
  const installHidden = () => { try { return Number(localStorage.getItem('mk_install_hide') || 0) > Date.now(); } catch (_) { return false; } };
  function iosTip() {
    if (standalone() || installHidden()) return '';
    if (!INS.prompt && !isIOS()) return '';
    return `<div class="ge-ios"><div class="ge-ins-ic"><img src="img/icon-192.png" alt=""></div>
      <div class="ge-ins-t"><b>${esc(x('insH'))}</b><span>${esc(x('insP'))}</span></div>
      <button class="pf-btn" data-ge="install">${esc(x('install'))}</button><button class="iconbtn" data-ge="iosok" aria-label="${esc(x('later'))}" title="${esc(x('later'))}">✕</button></div>`;
  }
  async function install() {
    if (INS.prompt) {
      const ev = INS.prompt; INS.prompt = null;
      try { ev.prompt(); const r = await ev.userChoice; if (r && r.outcome === 'accepted') hideInstall(3650); } catch (_) {}
      GR.render(); return;
    }
    const br = iosBrowser();
    const where = { safari: 'bottom', chrome: 'top', firefox: 'bottomright', edge: 'bottomright', other: 'top' }[br];
    const el = document.createElement('div');
    el.className = 'ge-guide ' + where; el.id = 'geGuide';
    el.innerHTML = `<div class="ge-arrow" aria-hidden="true">⬆︎</div>
      <div class="ge-gcard"><h3>${esc(x('insH'))}</h3><ol>
        <li>${esc(x('g1_' + br))}</li><li>${esc(x('g2'))}</li><li>${esc(x('g3'))}</li></ol>
        ${br === 'other' ? `<p class="pf-muted pf-small">${esc(x('gOther'))}</p>` : ''}
        <button class="pf-btn2 wide" data-ge="gclose">${esc(x('gotIt'))}</button></div>`;
    document.body.appendChild(el);
  }

  // ------------------------------------------------------------ saving
  const errText = (e) => {
    const m = String((e && e.message) || e || '');
    if (m.includes('web_edit_closed')) return x('eClosed');
    if (m.includes('not_member')) return x('eMember');
    if (m.includes('not_owner')) return x('eOwner');
    if (m.includes('too_many')) return x('eMany');
    const b = /bad_data:(\w+)/.exec(m); if (b) return x('bad', { f: b[1] });
    return x('eNet');
  };
  async function call(fn, args) { const { data, error } = await sb.rpc(fn, args); if (error) throw error; return data; }
  const saveItem = (carId, kind, item) => call('web_save_item', { p_car_id: carId, p_kind: kind, p_item: item });

  // A higher odometer than any reading gets a reading of its own (what MileageStorage.sync does in the app),
  // so the current mileage is right here and on phones straight away.
  async function addReadingIfHigher(car, km, date, source) {
    if (!(km > 0)) return;
    const D = GR.carData(car);
    if (km <= D.currentKm) return;
    await saveItem(car.rowId, 'mileage', { id: newId(), carId: car.rowId, km, date: iso(date), source, correctedFromKm: null, correctionReason: null, correctedAt: null });
  }

  // Photos and PDFs: car-files/<car id>/car_<microseconds>.<ext>, like PhotoStorage + FileSyncService.
  async function shrink(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    try {
      const img = await createImageBitmap(file);
      const s = Math.min(1, 1600 / Math.max(img.width, img.height));
      if (s === 1 && file.size < 1.5e6) return file;
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((res) => c.toBlob((b) => res(b || file), 'image/jpeg', 0.85));
    } catch (_) { return file; }
  }
  let micro = 0;
  async function upload(carRowId, file) {
    const pdf = file.type === 'application/pdf';
    const heic = /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name || '');
    const body = pdf || heic ? file : await shrink(file);
    const ext = pdf ? '.pdf' : heic ? '.heic' : body.type === 'image/png' ? '.png' : body.type === 'image/webp' ? '.webp' : '.jpg';
    micro = Math.max(micro + 1, Date.now() * 1000 + Math.floor(Math.random() * 1000));
    const name = 'car_' + micro + ext;
    const { error } = await sb.storage.from('car-files').upload(carRowId + '/' + name, body, { contentType: pdf ? 'application/pdf' : heic ? 'image/heic' : body.type || 'image/jpeg', upsert: true });
    if (error) throw new Error('photo');
    return name;
  }

  // ------------------------------------------------------------ the form sheet
  const S = { form: null };
  function openForm(title, html, onSave, opts = {}) {
    GR.sheet.className = 'pf-sheet';
    GR.sheet.innerHTML = `<div class="ge-form pf-f"><div class="gr-det-h"><h2>${esc(title)}</h2><button class="iconbtn" data-ge="close" aria-label="${esc(x('cancel'))}">✕</button></div>
      ${html}
      <div class="ge-msg" id="geMsg" role="status"></div>
      <div class="ge-foot">${opts.del ? `<button class="pf-btn2 ge-danger" data-ge="fdel">🗑 ${esc(opts.delLabel || x('del'))}</button>` : '<span></span>'}
        <div><button class="pf-btn2" data-ge="close">${esc(x('cancel'))}</button> <button class="pf-btn" data-ge="fsave" id="geSave">${esc(x('save'))}</button></div></div>
      <p class="pf-muted pf-small">${esc(x('syncNote'))}</p></div>`;
    GR.modal.classList.add('on'); GR.sheet.scrollTop = 0;
    S.form = { onSave, onDel: opts.del, busy: false };
    const first = GR.sheet.querySelector('input:not([type=checkbox]):not([type=file]),select'); if (first && matchMedia('(pointer:fine)').matches) first.focus();
  }
  const msg = (t, ok) => { const el = $('geMsg'); if (el) { el.textContent = t || ''; el.className = 'ge-msg' + (ok ? ' ok' : t ? ' err' : ''); } };
  const val = (id) => { const el = $(id); return el ? (el.type === 'checkbox' ? el.checked : el.value) : null; };
  async function run(fn) {
    if (!S.form || S.form.busy) return;
    S.form.busy = true; const b = $('geSave'); if (b) { b.disabled = true; b.textContent = x('saving'); }
    try {
      const done = await fn();
      if (done === false) return; // stayed open (a question or a field to fix)
      GR.closeSheet(); await GR.refresh(); toast(done || x('saved'));
    } catch (e) { console.error(e); msg(e && e.message === 'photo' ? x('ePhoto') : errText(e)); }
    finally { if (S.form) { S.form.busy = false; const b2 = $('geSave'); if (b2) { b2.disabled = false; b2.textContent = x('save'); } } }
  }
  function toast(t) {
    let el = $('geToast'); if (!el) { el = document.createElement('div'); el.id = 'geToast'; el.className = 'ge-toast'; document.body.appendChild(el); }
    el.textContent = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2600);
  }
  const field = (id, label, input) => `<label for="${id}">${esc(label)}</label>${input}`;
  const inp = (id, label, v, attrs = '') => field(id, label, `<input id="${id}" value="${esc(v ?? '')}" ${attrs}>`);
  const numF = (id, label, v, attrs = '') => inp(id, label, v, `inputmode="decimal" autocomplete="off" ${attrs}`);
  const dateF = (id, label, d) => inp(id, label, dayVal(d), 'type="date"');
  const sel = (id, label, opts, v) => field(id, label, `<select id="${id}">${opts.map(([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`);
  const check = (id, label, on) => `<label class="ge-check"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}> ${esc(label)}</label>`;
  const two = (a, b) => `<div class="ge-two"><div>${a}</div><div>${b}</div></div>`;
  const need = (pairs) => { const miss = pairs.filter(([v]) => v == null || v === '' || (typeof v === 'number' && isNaN(v))).map(([, n]) => n); if (miss.length) { msg(x('req', { f: miss.join(', ') })); return false; } return true; };

  // photos on a record: the ones it has (kept) + new ones picked here (uploaded on save)
  const P = { keep: [], add: [] };
  function photosBlock(list) {
    P.keep = [...(list || [])]; P.add = [];
    return `<label>${esc(x('photos'))}</label><div class="ge-photos" id="gePh"></div>
      <label class="pf-btn2 ge-file">${esc(x('addPhoto'))}<input type="file" id="geFile" accept="image/*,application/pdf" multiple hidden></label>`;
  }
  function drawPhotos() {
    const box = $('gePh'); if (!box) return;
    box.innerHTML = [...P.keep.map((n, i) => `<span class="ge-ph">📎 ${esc(n.replace(/^car_\d+/, '…'))}<button data-ge="phk" data-i="${i}" aria-label="✕">✕</button></span>`),
      ...P.add.map((f, i) => `<span class="ge-ph new">＋ ${esc(f.name || 'foto')}<button data-ge="pha" data-i="${i}" aria-label="✕">✕</button></span>`)].join('');
  }
  async function photoNames(carRowId) { const names = [...P.keep]; for (const f of P.add) names.push(await upload(carRowId, f)); return names; }

  // ------------------------------------------------------------ car
  function carForm(car) {
    const isNew = !car; const d = isNew ? {} : (GR.G().cars.find((c) => c.id === car.id) || car);
    const photoName = isNew ? null : d.photoFile;
    let newPhoto = null, dropPhoto = false;
    const years = []; for (let y = new Date().getFullYear() + 1; y >= 1950; y--) years.push([String(y), String(y)]);
    openForm(isNew ? x('addCar') : x('editCar'), `
      ${two(inp('cMake', x('make'), d.make, 'autocomplete="off" maxlength="40"'), inp('cModel', x('model'), d.model, 'autocomplete="off" maxlength="40"'))}
      ${two(sel('cYear', x('year'), years, String(d.year || new Date().getFullYear() - 8)), sel('cFuel', x('fuelType'), FUELS.map((f) => [f, GR.fuelTypeLabel(f)]), d.fuel || 'petrol'))}
      ${two(inp('cNick', x('nickname'), d.nickname, 'maxlength="30"'), inp('cPlate', x('plate'), d.plate, 'maxlength="12" autocapitalize="characters"'))}
      ${isNew ? numF('cKm', x('startKm'), '', 'inputmode="numeric"') : ''}
      ${dateF('cSince', x('ownedSince'), d.ownedSince)}
      <label>${esc(x('carPhoto'))}</label><div class="ge-carph" id="cPh">${photoName ? '📷 ✓' : ''}</div>
      <label class="pf-btn2 ge-file">${esc(photoName ? x('changePhoto') : x('addPhoto'))}<input type="file" id="cFile" accept="image/*" hidden></label>
      ${photoName ? `<button class="linkbtn" data-ge="cnophoto">${esc(x('removePhoto'))}</button>` : ''}`,
    () => run(async () => {
      const make = val('cMake').trim(), model = val('cModel').trim(), km = isNew ? intIn(val('cKm')) : null;
      if (!need([[make, x('make')], [model, x('model')], ...(isNew ? [[km, x('startKm')]] : [])])) return false;
      if (isNew && km < 0) { msg(x('bad', { f: x('startKm') })); return false; }
      const id = isNew ? newId() : car.rowId;
      const since = fromDay(val('cSince'));
      const base = isNew ? {} : { ...(d.raw || {}) };
      const out = { ...base, id: isNew ? id : (car.dataId || id), nickname: val('cNick').trim(), make, model, year: +val('cYear'),
        mileage: isNew ? km : (Number(base.mileage) || 0), plate: val('cPlate').trim().toUpperCase(), fuel: val('cFuel'),
        photoFile: dropPhoto ? null : photoName || null, ownedSince: since ? iso(since) : null };
      if (!isNew && d.ownedSince && since && sameDay(d.ownedSince, since)) out.ownedSince = iso(d.ownedSince);
      await call('web_save_car', { p_car: out });
      if (newPhoto) { out.photoFile = await upload(id, newPhoto); await call('web_save_car', { p_car: out }); }
      // a new car starts its mileage history like the app does (MileageStorage.sync, step 1)
      if (isNew) await saveItem(id, 'mileage', { id: newId(), carId: id, km, date: iso(since || new Date()), source: 'initial', correctedFromKm: null, correctionReason: null, correctedAt: null });
      if (isNew) { try { localStorage.setItem('mk_garage_car', id); } catch (_) {} GR.selectCar(id); }
      return x('saved');
    }),
    isNew ? {} : { del: () => deleteCar(car), delLabel: x('delCar') });
    S.carPhoto = (f) => { newPhoto = f; dropPhoto = false; $('cPh').textContent = '📷 ' + (f.name || '✓'); };
    S.carNoPhoto = () => { dropPhoto = true; newPhoto = null; $('cPh').textContent = '—'; };
  }
  async function deleteCar(car) {
    if (car.shared) { msg(x('delCarShared')); return; }
    if (!confirm(x('delCarQ', { n: GR.carName(car) }))) return;
    await run(async () => {
      // photos first, while we still have access (like SyncService._deleteCarFiles)
      try {
        const { data } = await sb.storage.from('car-files').list(car.rowId, { limit: 1000 });
        if (data && data.length) await sb.storage.from('car-files').remove(data.map((f) => car.rowId + '/' + f.name));
      } catch (_) {}
      await call('web_delete_car', { p_car_id: car.rowId });
      try { localStorage.removeItem('mk_garage_car'); } catch (_) {}
      GR.selectCar(null);
      return x('deleted');
    });
  }

  // ------------------------------------------------------------ fill-up
  let STATIONS = null;
  async function stations() {
    if (STATIONS) return STATIONS;
    try {
      const [list, approved, closed] = await Promise.all([fetch('data/fuel_stations_lv.json').then((r) => r.json()),
        MK.rpc('approved_places').catch(() => []), MK.rpc('closed_places').catch(() => [])]);
      const gone = new Set(closed.filter((c) => c.kind === 'fuel').map((c) => c.id));
      STATIONS = [...list, ...approved.filter((a) => a.kind === 'fuel')].filter((s) => !gone.has(s.id));
    } catch (_) { STATIONS = []; }
    return STATIONS;
  }
  const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const dist = (a, b, c, d) => { const R = 6371e3, t = Math.PI / 180, x1 = (c - a) * t, y1 = (d - b) * t * Math.cos(((a + c) / 2) * t); return Math.sqrt(x1 * x1 + y1 * y1) * R; };
  const stTitle = (s) => s.brand || s.name || '';
  const F = { pick: null, me: null, last: 'total' };

  function fuelForm(car, item) {
    const D = GR.carData(car), isNew = !item, electric = D.electric;
    const old = item ? raw('fuel', item.id) || item : null;
    const unit = electric ? 'kWh' : 'l';
    const lastGrade = (D.fuel.slice().sort((a, b) => b.date - a.date)[0] || {}).grade;
    const grade0 = old ? old.grade || '' : electric ? '' : lastGrade || ({ diesel: 'diesel', lpg: 'lpg' }[car.fuel] || '95');
    F.pick = null; F.me = null; F.grade = grade0;
    let share = true; try { share = localStorage.getItem('mk_share_prices') !== '0'; } catch (_) {}
    const oldDate = old ? GR.parseDate(old.date) : null;
    const price0 = old && old.amount > 0 ? r3(old.cost / old.amount) : '';
    openForm(isNew ? x('addFuel') : x('addFuel') + ' · ' + x('edit'), `
      ${dateF('fDate', x('date'), oldDate || new Date())}
      ${two(numF('fAmount', electric ? x('amountK') : x('amountL'), old ? old.amount : ''), numF('fPrice', x('price', { u: unit }), price0))}
      ${numF('fTotal', x('total'), old ? old.cost : '')}
      ${numF('fOdo', x('odo'), old && old.odometer != null && !old.odometerEstimated ? old.odometer : '', `inputmode="numeric" placeholder="${esc(x('odoHint', { km: GR.num(D.currentKm) }))}"`)}
      ${check('fFull', x('full'), old ? old.fullTank !== false : true)}
      <label for="fStation">${esc(x('station'))}</label>
      <div class="ge-st"><input id="fStation" value="${esc(old ? old.station || '' : '')}" placeholder="${esc(x('stationPh'))}" autocomplete="off"><button class="pf-btn2" data-ge="near">${esc(x('nearMe'))}</button></div>
      <div class="ge-picked" id="fPicked"></div><div class="ge-stlist" id="fList"></div>
      ${electric ? '' : `<label>${esc(x('grade'))}</label><div class="ge-chips" id="fGrades">${MK.grades.map((g) => `<button type="button" data-ge="grade" data-g="${g}" class="${g === grade0 ? 'on' : ''}">${esc(GR.gradeLabel(g))}</button>`).join('')}</div>`}
      ${inp('fNotes', x('notes'), old ? old.notes : '', 'maxlength="500"')}
      ${photosBlock(old && old.photoFiles)}
      ${isNew && !electric ? `${check('fShare', x('share'), share)}<div class="pf-muted pf-small">${esc(x('shareHint'))}</div>` : ''}
      <div id="fAsk"></div>`,
    () => run(() => saveFuel(car, old, electric, oldDate)), isNew ? {} : { del: () => deleteItem(old.id) });
    drawPhotos();
    if (old && old.stationId) stations().then((list) => { const s = list.find((y) => y.id === old.stationId); if (s) { F.pick = s; drawPicked(); } });
    else stations();
  }
  function drawPicked() {
    const el = $('fPicked'); if (!el) return;
    el.innerHTML = F.pick ? `📍 <b>${esc(stTitle(F.pick))}</b> ${esc(F.pick.address || '')}${F.me ? ' · ' + (dist(F.me.lat, F.me.lon, F.pick.lat, F.pick.lon) / 1000).toFixed(1) + ' km' : ''} <button class="linkbtn" data-ge="unpick">✕</button>` : '';
  }
  async function stationList(q) {
    const list = await stations(), box = $('fList'); if (!box) return;
    const f = fold(q).trim();
    let hits = list;
    if (f) hits = hits.filter((s) => fold(s.brand + ' ' + s.name + ' ' + s.address).includes(f));
    else if (!F.me) { box.innerHTML = ''; return; }
    if (F.me) hits = hits.map((s) => ({ s, d: dist(F.me.lat, F.me.lon, s.lat, s.lon) })).sort((a, b) => a.d - b.d).map((h) => h.s);
    box.innerHTML = hits.slice(0, 6).map((s) => `<button type="button" data-ge="pick" data-id="${esc(s.id)}"><b>${esc(stTitle(s))}</b><span>${esc(s.address || s.name || '')}${F.me ? ' · ' + (dist(F.me.lat, F.me.lon, s.lat, s.lon) / 1000).toFixed(1) + ' km' : ''}</span></button>`).join('');
  }
  function locate(high) {
    return new Promise((res) => {
      if (!navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lon: p.coords.longitude }), () => res(null),
        { enableHighAccuracy: !!high, timeout: 12000, maximumAge: high ? 0 : 120000 });
    });
  }
  function fuelCalc(src) {
    const a = numIn(val('fAmount')), p = numIn(val('fPrice')), t = numIn(val('fTotal'));
    if (src === 'fTotal') F.last = 'total'; if (src === 'fPrice') F.last = 'price';
    if (F.last === 'price' && a > 0 && p > 0 && (src === 'fAmount' || src === 'fPrice')) $('fTotal').value = r2(a * p).toFixed(2);
    else if (a > 0 && t > 0 && (src === 'fAmount' || src === 'fTotal')) $('fPrice').value = r3(t / a).toFixed(3);
  }
  async function saveFuel(car, old, electric, oldDate) {
    const amount = numIn(val('fAmount')), cost = numIn(val('fTotal')), odo = intIn(val('fOdo')), date = whenFor(val('fDate'), oldDate);
    if (!need([[date, x('date')], [amount, electric ? x('amountK') : x('amountL')], [cost, x('total')]])) return false;
    if (!(amount > 0) || cost < 0 || (odo != null && (isNaN(odo) || odo < 0))) { msg(x('bad', { f: [!(amount > 0) ? x('amountL') : '', cost < 0 ? x('total') : '', odo != null && (isNaN(odo) || odo < 0) ? x('odo') : ''].filter(Boolean).join(', ') })); return false; }
    const typed = val('fStation').trim();
    const pick = F.pick && fold(stTitle(F.pick)) === fold(typed) ? F.pick : F.pick && !typed ? F.pick : null;
    const grade = electric ? '' : F.grade || '';
    const keepOdo = old && odo == null && old.odometerEstimated ? { odometer: old.odometer, odometerEstimated: true } : { odometer: odo, odometerEstimated: false };
    const item = { ...(old ? clean(old) : {}), id: old ? old.id : newId(), carId: car.rowId, date: iso(date), ...keepOdo, amount, cost,
      fullTank: !!val('fFull'), station: pick ? stTitle(pick) : typed, grade, notes: val('fNotes').trim(), addedAt: old ? old.addedAt ?? null : iso(new Date()) };
    if (pick) item.stationId = pick.id; else delete item.stationId;
    if (!grade) delete item.grade;
    // share the price (new fill-ups only), asking first when it differs from the map (FuelDialog._checkPriceDiffers)
    const price = r3(cost / amount);
    const share = !old && !electric && !!val('fShare') && pick && grade && price >= 0.5 && price <= 4 && Date.now() - date.getTime() < 7 * 864e5;
    if ($('fShare')) try { localStorage.setItem('mk_share_prices', val('fShare') ? '1' : '0'); } catch (_) {}
    let report = share;
    if (share && F.answer == null) {
      try {
        const rows = await MK.rpc('latest_fuel_prices');
        const shown = rows.find((r) => r.station_id === pick.id && r.grade === grade);
        if (shown && Math.abs(price - Number(shown.price)) >= 0.0015) {
          $('fAsk').innerHTML = `<div class="ge-ask"><p>${esc(x('differsQ', { map: Number(shown.price).toFixed(3), paid: price.toFixed(3) }))}</p>
            <button class="pf-btn" data-ge="ans" data-a="pump">${esc(x('pump'))}</button> <button class="pf-btn2" data-ge="ans" data-a="discount">${esc(x('discount'))}</button> <button class="pf-btn2" data-ge="ans" data-a="fix">${esc(x('fixIt'))}</button></div>`;
          $('fAsk').scrollIntoView({ block: 'nearest' });
          return false;
        }
      } catch (_) { /* offline: report as usual */ }
    }
    if (F.answer === 'discount') report = false;
    F.answer = null;
    item.photoFiles = await photoNames(car.rowId);
    await saveItem(car.rowId, 'fuel', item);
    if (odo != null) await addReadingIfHigher(car, odo, date, 'fuel');
    if (report) {
      const { error } = await sb.rpc('report_fuel_price', { p_station_id: pick.id, p_grade: grade, p_price: price, p_filled_at: date.toISOString() });
      if (!error) return x('saved') + ' · ' + x('shared');
    }
    return x('saved');
  }

  // ------------------------------------------------------------ service
  function serviceForm(car, item) {
    const D = GR.carData(car), old = item ? raw('service', item.id) || item : null;
    const oldDate = old ? GR.parseDate(old.date) : null;
    const cat0 = old ? old.category : 'Oil Change';
    openForm(x('addService') + (old ? ' · ' + x('edit') : ''), `
      ${sel('sCat', x('category'), CATS.map((c) => [c, GR.catLabel(c)]), CATS.includes(cat0) ? cat0 : cat0)}
      ${inp('sTitle', x('title'), old ? old.title : GR.catLabel(cat0), 'maxlength="80"')}
      ${two(dateF('sDate', x('date'), oldDate || new Date()), numF('sKm', x('km'), old ? old.mileage : D.currentKm || '', 'inputmode="numeric"'))}
      ${numF('sCost', x('cost'), old ? old.cost : '')}
      <div id="sRem"></div>
      ${inp('sNotes', x('notes'), old ? old.notes : '', 'maxlength="1000"')}
      ${photosBlock(old && old.photoFiles)}
      ${old && old.details && Object.keys(old.details).length ? `<div class="pf-muted pf-small">${esc(x('remDetails'))}</div>` : ''}`,
    () => run(() => saveService(car, old, oldDate)), old ? { del: () => deleteItem(old.id) } : {});
    if (old && !CATS.includes(cat0)) $('sCat').insertAdjacentHTML('beforeend', `<option value="${esc(cat0)}" selected>${esc(GR.catLabel(cat0))}</option>`);
    S.svc = { car, old, titleAuto: !old };
    drawRemPick();
    drawPhotos();
  }
  // ServiceRecordDialog._validSelection: keep a fitting choice, else the only reminder in the category, else None
  function drawRemPick() {
    const { car, old } = S.svc, D = GR.carData(car), cat = val('sCat');
    const inCat = D.reminders.filter((r) => r.category === cat);
    const box = $('sRem'); if (!box) return;
    let cur = S.svc.rem !== undefined ? S.svc.rem : old ? old.reminderId : null;
    if (inCat.length && (cur == null || (cur !== '' && !inCat.some((r) => r.id === cur)))) cur = inCat.length === 1 ? inCat[0].id : '';
    S.svc.rem = inCat.length ? cur : null;
    S.svc.inCat = inCat.length;
    box.innerHTML = (inCat.length ? sel('sRemId', x('forReminder'), [['', x('none')], ...inCat.map((r) => [r.id, GR.remTitle(r)])], cur || '') : '')
      + (!S.svc.rem ? `${check('sNext', x('remindNext'), false)}<div class="ge-two" id="sNextBox" hidden><div>${numF('sEvKm', x('everyKm'), '', 'inputmode="numeric"')}</div><div>${numF('sEvMo', x('everyMonths'), '', 'inputmode="numeric"')}</div></div>` : '');
  }
  async function saveService(car, old, oldDate) {
    const title = val('sTitle').trim(), date = whenFor(val('sDate'), oldDate), km = intIn(val('sKm')), cost = numIn(val('sCost')), cat = val('sCat');
    if (!need([[title, x('title')], [date, x('date')], [km, x('km')], [cost, x('cost')]])) return false;
    if (km < 0 || cost < 0) { msg(x('bad', { f: [km < 0 ? x('km') : '', cost < 0 ? x('cost') : ''].filter(Boolean).join(', ') })); return false; }
    // ServiceRecordDialog._reminderIdToSave: no reminders in the category = null (a later one can pick it up)
    let reminderId = S.svc.inCat ? val('sRemId') || '' : null;
    let newRem = null;
    if (!reminderId && val('sNext')) {
      const evKm = intIn(val('sEvKm')), evMo = intIn(val('sEvMo'));
      if (!(evKm > 0) && !(evMo > 0)) { msg(x('needInterval')); return false; }
      newRem = { id: newId(), carId: car.rowId, title, category: cat, keyword: '', intervalKm: evKm > 0 ? evKm : null, intervalMonths: evMo > 0 ? evMo : null,
        baselineDate: iso(date), baselineKm: km, firstDueDate: null };
      reminderId = newRem.id;
    }
    const item = { ...(old ? clean(old) : {}), id: old ? old.id : newId(), carId: car.rowId, category: cat, title, date: iso(date), mileage: km, cost,
      notes: val('sNotes').trim(), reminderId, details: old && old.details ? old.details : {}, addedAt: old ? old.addedAt ?? null : iso(new Date()) };
    item.photoFiles = await photoNames(car.rowId);
    if (newRem) await saveItem(car.rowId, 'reminder', newRem);
    await saveItem(car.rowId, 'service', item);
    await addReadingIfHigher(car, km, date, 'service record');
    return x('saved');
  }

  // ------------------------------------------------------------ reminder
  function reminderForm(car, rem) {
    const D = GR.carData(car), old = rem ? raw('reminder', rem.id) || rem : null;
    const cat0 = old ? old.category : 'Oil Change';
    openForm(x('addReminder') + (old ? ' · ' + x('edit') : ''), `
      ${sel('rCat', x('category'), CATS.map((c) => [c, GR.catLabel(c)]), cat0)}
      ${inp('rTitle', x('rTitle'), old ? old.title : GR.catLabel(cat0), 'maxlength="80"')}
      ${two(numF('rKm', x('everyKm'), old && old.intervalKm != null ? old.intervalKm : '', 'inputmode="numeric" placeholder="10000"'), numF('rMo', x('everyMonths'), old && old.intervalMonths != null ? old.intervalMonths : '', 'inputmode="numeric" placeholder="12"'))}
      ${two(dateF('rLast', x('lastDate'), old ? GR.parseDate(old.baselineDate) : new Date()), numF('rLastKm', x('lastKm'), old ? old.baselineKm : D.currentKm || 0, 'inputmode="numeric"'))}
      ${dateF('rFirst', x('firstDue'), old ? GR.parseDate(old.firstDueDate) : null)}
      ${inp('rKey', x('keyword'), old ? old.keyword : '', 'maxlength="40"')}`,
    () => run(async () => {
      const title = val('rTitle').trim(), evKm = intIn(val('rKm')), evMo = intIn(val('rMo')), last = fromDay(val('rLast')), lastKm = intIn(val('rLastKm')), first = fromDay(val('rFirst'));
      if (!need([[title, x('rTitle')], [last, x('lastDate')], [lastKm, x('lastKm')]])) return false;
      if (!(evKm > 0) && !(evMo > 0) && !first) { msg(x('needInterval')); return false; }
      const oldLast = old ? GR.parseDate(old.baselineDate) : null, oldFirst = old ? GR.parseDate(old.firstDueDate) : null;
      const item = { ...(old ? clean(old) : {}), id: old ? old.id : newId(), carId: car.rowId, title, category: val('rCat'), keyword: val('rKey').trim(),
        intervalKm: evKm > 0 ? evKm : null, intervalMonths: evMo > 0 ? evMo : null, baselineDate: iso(oldLast && sameDay(oldLast, last) ? oldLast : last),
        baselineKm: Math.max(0, lastKm), firstDueDate: first ? iso(oldFirst && sameDay(oldFirst, first) ? oldFirst : first) : null };
      await saveItem(car.rowId, 'reminder', item);
      return x('saved');
    }), old ? { del: () => deleteItem(old.id) } : {});
    S.remTitleAuto = !old;
  }

  // ------------------------------------------------------------ ticket
  function ticketForm(car, item) {
    const old = item ? raw('ticket', item.id) || item : null;
    const oldDate = old ? GR.parseDate(old.date) : null;
    openForm(x('addTicket') + (old ? ' · ' + x('edit') : ''), `
      ${two(sel('tType', x('tType'), ['speeding', 'parking', 'other'].map((t) => [t, GR.ticketType(t)]), old ? old.type : 'parking'), dateF('tDate', x('date'), oldDate || new Date()))}
      ${two(numF('tAmount', x('tAmount'), old ? old.amount : ''), dateF('tDue', x('tDue'), old ? GR.parseDate(old.dueDate) : null))}
      ${two(numF('tFull', x('tFull'), old && old.fullAmount != null ? old.fullAmount : ''), dateF('tFullDue', x('tFullDue'), old ? GR.parseDate(old.fullDueDate) : null))}
      ${inp('tPlace', x('tPlace'), old ? old.place : '', 'maxlength="120"')}
      ${sel('tStatus', x('tStatus'), ['unpaid', 'paid', 'contested', 'cancelled'].map((s) => [s, GR.ticketStatus(s)]), old ? old.status || 'unpaid' : 'unpaid')}
      ${inp('tNotes', x('notes'), old ? old.notes : '', 'maxlength="1000"')}
      ${photosBlock(old && old.photoFiles)}`,
    () => run(async () => {
      const date = whenFor(val('tDate'), oldDate), amount = numIn(val('tAmount')), full = numIn(val('tFull')), due = fromDay(val('tDue')), fullDue = fromDay(val('tFullDue'));
      if (!need([[date, x('date')], [amount, x('tAmount')]])) return false;
      if (amount < 0 || (full != null && (isNaN(full) || full < 0))) { msg(x('bad', { f: x('tAmount') })); return false; }
      const keep = (o, n) => (n ? iso(o && sameDay(o, n) ? o : n) : null);
      const item2 = { ...(old ? clean(old) : {}), id: old ? old.id : newId(), carId: car.rowId, type: val('tType'), date: iso(date), amount, place: val('tPlace').trim(),
        status: val('tStatus'), dueDate: keep(old && GR.parseDate(old.dueDate), due), notes: val('tNotes').trim() };
      if (full != null && full > amount) { item2.fullAmount = full; if (fullDue) item2.fullDueDate = keep(old && GR.parseDate(old.fullDueDate), fullDue); else delete item2.fullDueDate; }
      else { delete item2.fullAmount; delete item2.fullDueDate; }
      item2.photoFiles = await photoNames(car.rowId);
      await saveItem(car.rowId, 'ticket', item2);
      return x('saved');
    }), old ? { del: () => deleteItem(old.id) } : {});
    drawPhotos();
  }
  // Ticket.copyWith(status: paid): paid after the early day = the full fine was paid.
  async function markPaid(id) {
    const car = GR.currentCar(), t = raw('ticket', id); if (!t) return;
    const item = clean(t);
    const due = GR.parseDate(t.dueDate), today = new Date(); today.setHours(0, 0, 0, 0);
    if (t.fullAmount != null && due && Number(t.fullAmount) > Number(t.amount) && (t.status || 'unpaid') === 'unpaid') {
      const d0 = new Date(due); d0.setHours(0, 0, 0, 0);
      if (d0 < today) { item.amount = Number(t.fullAmount); item.dueDate = t.fullDueDate ?? null; delete item.fullAmount; delete item.fullDueDate; }
    }
    item.status = 'paid';
    try { await saveItem(car.rowId, 'ticket', item); GR.closeSheet(); await GR.refresh(); toast(x('saved')); } catch (e) { toast(errText(e)); }
  }

  // ------------------------------------------------------------ mileage
  function mileageForm(car, item) {
    const D = GR.carData(car), old = item ? raw('mileage', item.id) || item : null;
    const oldDate = old ? GR.parseDate(old.date) : null;
    openForm(x('addMileage') + (old ? ' · ' + x('edit') : ''), `
      ${two(numF('mKm', x('mKm'), old ? old.km : '', `inputmode="numeric" placeholder="${esc(GR.num(D.currentKm))}"`), dateF('mDate', x('date'), oldDate || new Date()))}
      <div class="pf-muted pf-small" id="mWarn"></div>`,
    () => run(async () => {
      const km = intIn(val('mKm')), date = whenFor(val('mDate'), oldDate);
      if (!need([[km, x('mKm')], [date, x('date')]])) return false;
      if (km < 0) { msg(x('bad', { f: x('mKm') })); return false; }
      const item2 = { ...(old ? clean(old) : { source: 'manual', correctedFromKm: null, correctionReason: null, correctedAt: null }), id: old ? old.id : newId(), carId: car.rowId, km, date: iso(date) };
      await saveItem(car.rowId, 'mileage', item2);
      return x('saved');
    }), old && old.source !== 'initial' ? { del: () => deleteItem(old.id) } : {});
    S.mileMax = D.currentKm;
  }

  async function deleteItem(id) {
    if (!confirm(x('delQ'))) return;
    await run(async () => { await call('web_delete_item', { p_id: id }); return x('deleted'); });
  }

  // ------------------------------------------------------------ menu
  function addMenu() {
    const car = GR.currentCar(); if (!car) { carForm(null); return; }
    GR.sheet.className = 'pf-sheet';
    const D = GR.carData(car);
    const opts = [['fuel', '⛽', x('addFuel')], ['service', '🔧', x('addService')], ['reminder', '🔔', x('addReminder')], ['ticket', '🎫', x('addTicket')], ['mileage', '📍', x('addMileage')]];
    GR.sheet.innerHTML = `<div class="ge-form"><div class="gr-det-h"><h2>${esc(x('addWhat'))}</h2><button class="iconbtn" data-ge="close" aria-label="✕">✕</button></div>
      <div class="pf-muted pf-small" style="margin-bottom:10px">${esc(GR.carName(car))}${D.electric ? ' · ⚡' : ''}</div>
      <div class="ge-menu">${opts.map(([k, i, t]) => `<button data-ge="new" data-kind="${k}"><span>${i}</span>${esc(t)}</button>`).join('')}</div></div>`;
    GR.modal.classList.add('on');
  }
  const FORMS = { fuel: fuelForm, service: serviceForm, reminder: reminderForm, ticket: ticketForm, mileage: mileageForm };

  // ------------------------------------------------------------ events
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ge]'); if (!b) return;
    const a = b.dataset.ge, car = GR.G() && GR.currentCar();
    if (b.tagName === 'BUTTON') e.preventDefault();
    if (a === 'add') addMenu();
    else if (a === 'newcar') carForm(null);
    else if (a === 'car' && car) carForm(car);
    else if (a === 'new' && car) FORMS[b.dataset.kind](car, null);
    else if (a === 'edit' && car) { const r = raw(b.dataset.kind, b.dataset.id); if (r) FORMS[b.dataset.kind](car, r); }
    else if (a === 'rem' && car && STATUS.allowed) { const r = raw('reminder', b.dataset.id); if (r) reminderForm(car, r); }
    else if (a === 'del') { deleteItemDirect(b.dataset.id); }
    else if (a === 'paid') markPaid(b.dataset.id);
    else if (a === 'close') GR.closeSheet();
    else if (a === 'fsave' && S.form) S.form.onSave();
    else if (a === 'fdel' && S.form && S.form.onDel) S.form.onDel();
    else if (a === 'iosok') { hideInstall(14); b.closest('.ge-ios').remove(); }
    else if (a === 'install') install();
    else if (a === 'gclose') { const g = $('geGuide'); if (g) g.remove(); }
    else if (a === 'grade') { F.grade = F.grade === b.dataset.g ? '' : b.dataset.g; document.querySelectorAll('#fGrades button').forEach((y) => y.classList.toggle('on', y.dataset.g === F.grade)); }
    else if (a === 'near') {
      const list = $('fList'); if (list) list.innerHTML = `<div class="pf-muted pf-small">${esc(x('locating'))}</div>`;
      F.me = await locate(false);
      if (!F.me) { if (list) list.innerHTML = `<div class="pf-muted pf-small">${esc(x('locFail'))}</div>`; return; }
      const all = await stations();
      const near = all.map((s) => ({ s, d: dist(F.me.lat, F.me.lon, s.lat, s.lon) })).sort((p, q) => p.d - q.d);
      if (near[0] && near[0].d <= 250) { F.pick = near[0].s; $('fStation').value = stTitle(F.pick); drawPicked(); }
      stationList('');
    }
    else if (a === 'pick') { const s = (await stations()).find((y) => y.id === b.dataset.id); if (s) { F.pick = s; $('fStation').value = stTitle(s); drawPicked(); $('fList').innerHTML = ''; } }
    else if (a === 'unpick') { F.pick = null; drawPicked(); }
    else if (a === 'ans') {
      if (b.dataset.a === 'fix') { F.answer = null; $('fAsk').innerHTML = ''; $('fTotal').focus(); return; }
      F.answer = b.dataset.a; $('fAsk').innerHTML = ''; S.form.onSave();
    }
    else if (a === 'phk') { P.keep.splice(+b.dataset.i, 1); drawPhotos(); }
    else if (a === 'pha') { P.add.splice(+b.dataset.i, 1); drawPhotos(); }
    else if (a === 'cnophoto' && S.carNoPhoto) S.carNoPhoto();
  });
  async function deleteItemDirect(id) {
    if (!confirm(x('delQ'))) return;
    try { await call('web_delete_item', { p_id: id }); GR.closeSheet(); await GR.refresh(); toast(x('deleted')); } catch (e) { toast(errText(e)); }
  }
  document.addEventListener('input', (e) => {
    const id = e.target.id;
    if (id === 'fAmount' || id === 'fPrice' || id === 'fTotal') fuelCalc(id);
    else if (id === 'fStation') { if (F.pick && fold(stTitle(F.pick)) !== fold(e.target.value)) { F.pick = null; drawPicked(); } stationList(e.target.value); }
    else if (id === 'sTitle' && S.svc) S.svc.titleAuto = false;
    else if (id === 'rTitle') S.remTitleAuto = false;
    else if (id === 'mKm') { const km = intIn(e.target.value); $('mWarn').textContent = km != null && km < S.mileMax ? x('mLower', { km: GR.num(S.mileMax) }) : ''; }
  });
  document.addEventListener('change', (e) => {
    const id = e.target.id;
    if (id === 'geFile') { P.add.push(...[...e.target.files].filter((f) => f.size < 15e6)); e.target.value = ''; drawPhotos(); }
    else if (id === 'cFile' && e.target.files[0] && S.carPhoto) S.carPhoto(e.target.files[0]);
    else if (id === 'sCat' && S.svc) { if (S.svc.titleAuto) $('sTitle').value = GR.catLabel(e.target.value); S.svc.rem = undefined; drawRemPick(); }
    else if (id === 'sRemId' && S.svc) { S.svc.rem = e.target.value; drawRemPick(); }
    else if (id === 'sNext') { const bx = $('sNextBox'); if (bx) bx.hidden = !e.target.checked; }
    else if (id === 'rCat' && S.remTitleAuto) $('rTitle').value = GR.catLabel(e.target.value);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && S.form && GR.modal.classList.contains('on') && e.target.matches('.ge-form input:not([type=checkbox]):not([type=file])') && e.target.id !== 'fStation') { e.preventDefault(); S.form.onSave(); }
  });
})();
