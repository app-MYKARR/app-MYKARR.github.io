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
    top: () => (!STATUS.allowed ? '' : `<div class="ge-top">
        <button class="pf-btn" data-ge="add">＋ ${esc(x('add'))}</button>
        <button class="pf-btn2" data-ge="car">✎ ${esc(x('editCar'))}</button>
        <button class="pf-btn2" data-ge="newcar">🚗 ${esc(x('newCar'))}</button></div>
        ${STATUS.open ? '' : `<div class="ge-beta">${esc(x('beta'))}</div>`}`),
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
  sb.auth.getSession().then(({ data }) => { if (data && data.session) GR.edit.load().then(() => { if (STATUS.allowed) { GR.render(); openFromLink(); } }); });
  // mykarr.app/garage?add=fuel (from the signed-in home page): open that form once the cars are in
  function openFromLink() {
    const want = new URLSearchParams(location.search).get('add'); if (!want) return;
    let tries = 0;
    const t = setInterval(() => {
      if (++tries > 40) { clearInterval(t); return; }
      if (!GR.G()) return;
      clearInterval(t);
      history.replaceState(null, '', location.pathname);
      const car = GR.G().cars.length ? GR.currentCar() : null;
      if (want === 'car' || !car) carForm(null); else if (FORMS[want]) FORMS[want](car, null);
    }, 250);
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
    if (!car) { carWizard(); return; } // a new car: the step-by-step flow below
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


  // ------------------------------------------------------------ add a car, step by step
  // Same idea as the app's AddCarScreen (owner 2027-01-02): 1 which car (one search over every
  // version: "330i", "golf gti 2015"), 2 year + version cards, 3 details, 4 photo, with a car card
  // on top that fills in as you go. A picked version is also saved as the car's technical details
  // (kind 'specs', like CarSpecs.fromVersion).
  const AWX = {
    lv: { which: 'Ar kādu auto tu brauc?', hint: 'Piemēram “330i”, “Golf GTI 2015” vai “Octavia RS”', popular: 'Populārākās markas',
      manual: 'Nav sarakstā? Ieraksti pats', none: 'Nekas netika atrasts. Pārbaudi rakstību vai ieraksti pats.', pickNext: 'Tālāk izvēlēsies gadu un versiju',
      change: 'Mainīt', yearQ: 'Kura gada tas ir?', versionQ: 'Kura versija?', versionHint: 'Izvēloties versiju, dzinējs, jauda un degviela ierakstīsies paši.',
      genQ: 'Kura paaudze?', notSure: 'Nezinu / nav sarakstā', noVersions: 'Šim gadam versiju vēl nav. Datus vari pievienot vēlāk.',
      details: 'Par tavu auto', ideas: 'Idejas:', fuelFrom: 'Degviela: {f} (no versijas)', more: 'Vairāk', photoQ: 'Pievieno foto',
      photoHint: 'Ar foto tava garāža izskatās daudz labāk. To vari pievienot arī vēlāk.', pickPhoto: '📷 Izvēlēties foto', next: 'Tālāk →', back: '← Atpakaļ',
      step: '{n}. solis no {t}', yourCar: 'Tavs auto', pickFirst: 'Vispirms izvēlies auto', addedT: '{n} ir tavā garāžā! 🎉',
      addedB: 'Kas tālāk? Pievieno pirmo uzpildi, un MYKARR sāks skaitīt izmaksas un patēriņu.', addFill: '⛽ Pievienot pirmo uzpildi', done: 'Gatavs',
      hp: '{n} ZS', km: 'Nobraukums (km, nav obligāti)', kmHint: 'Servisi un jauni rādījumi to atjauninās', saveCar: '✓ Saglabāt auto',
      gear: { m: 'Manuālā', a: 'Automāts', dsg: 'DSG', dct: 'Divsajūgu', cvt: 'Variators' } },
    en: { which: 'Which car do you drive?', hint: 'Try “330i”, “Golf GTI 2015” or “Octavia RS”', popular: 'Popular makes',
      manual: 'Not in the list? Type it yourself', none: 'Nothing found. Check the spelling or type it yourself.', pickNext: 'Pick the year and version next',
      change: 'Change', yearQ: 'Which year is it?', versionQ: 'Which version?', versionHint: 'Picking one fills in the engine, power and fuel type for you.',
      genQ: 'Which generation?', notSure: 'Not sure / not in the list', noVersions: 'We don\'t have versions for this year yet. You can add the details later.',
      details: 'About your car', ideas: 'Ideas:', fuelFrom: 'Fuel: {f} (from the version)', more: 'More details', photoQ: 'Add a photo',
      photoHint: 'A photo makes your garage look great. You can also add one later.', pickPhoto: '📷 Choose a photo', next: 'Next →', back: '← Back',
      step: 'Step {n} of {t}', yourCar: 'Your car', pickFirst: 'Pick your car first', addedT: '{n} is in your garage! 🎉',
      addedB: 'What\'s next? Log the first fill-up and MYKARR starts counting your costs and consumption.', addFill: '⛽ Add the first fill-up', done: 'Done',
      hp: '{n} hp', km: 'Mileage (km, optional)', kmHint: 'Your services and new readings keep it up to date', saveCar: '✓ Save car',
      gear: { m: 'Manual', a: 'Automatic', dsg: 'DSG', dct: 'Dual-clutch', cvt: 'CVT' } },
    ru: { which: 'На какой машине ты ездишь?', hint: 'Например «330i», «Golf GTI 2015» или «Octavia RS»', popular: 'Популярные марки',
      manual: 'Нет в списке? Впиши сам', none: 'Ничего не найдено. Проверь написание или впиши сам.', pickNext: 'Дальше выберешь год и версию',
      change: 'Изменить', yearQ: 'Какого она года?', versionQ: 'Какая версия?', versionHint: 'Выбери версию, и двигатель, мощность и топливо заполнятся сами.',
      genQ: 'Какое поколение?', notSure: 'Не знаю / нет в списке', noVersions: 'Для этого года версий пока нет. Данные можно добавить позже.',
      details: 'О твоей машине', ideas: 'Идеи:', fuelFrom: 'Топливо: {f} (по версии)', more: 'Подробнее', photoQ: 'Добавь фото',
      photoHint: 'С фото твой гараж выглядит намного лучше. Его можно добавить и позже.', pickPhoto: '📷 Выбрать фото', next: 'Далее →', back: '← Назад',
      step: 'Шаг {n} из {t}', yourCar: 'Твоя машина', pickFirst: 'Сначала выбери машину', addedT: '{n} теперь в твоём гараже! 🎉',
      addedB: 'Что дальше? Добавь первую заправку, и MYKARR начнёт считать расходы и потребление.', addFill: '⛽ Добавить первую заправку', done: 'Готово',
      hp: '{n} л.с.', km: 'Пробег (км, необязательно)', kmHint: 'Сервисы и новые показания обновляют его', saveCar: '✓ Сохранить авто',
      gear: { m: 'Механика', a: 'Автомат', dsg: 'DSG', dct: 'Робот (2 сцепления)', cvt: 'Вариатор' } },
  };
  const ax = (k, p) => { const t = (AWX[GR.lang()] || AWX.en)[k] ?? AWX.en[k] ?? k; return typeof t === 'string' ? t.replace(/\{(\w+)\}/g, (m, q) => (p && p[q] != null ? p[q] : m)) : t; };
  const POPULAR = ['Volkswagen', 'BMW', 'Audi', 'Mercedes-Benz', 'Škoda', 'Toyota', 'Volvo', 'Opel', 'Ford', 'Honda'];
  const ALIAS = { Volkswagen: 'vw volks', 'Mercedes-Benz': 'merc mercedes benz mb', BMW: 'bemmi', 'Škoda': 'skoda' };
  const afold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  const awords = (t) => String(t || '').split(/[\s/()·,+\-]+/).map(afold).filter(Boolean);
  const vYears = (v, g) => (v.y ? [v.y[0], v.y[1] == null ? null : v.y[1]] : [g.y[0], g.y[1]]);
  const fits = (v, g, y) => { const [a, b] = vYears(v, g); return y >= a - 1 && y <= (b == null ? 9999 : b) + 1; };
  const covers = (g, y) => y >= g.y[0] && y <= (g.y[1] == null ? 9999 : g.y[1]);
  const gYears = (g) => `${g.y[0]}–${g.y[1] == null ? '' : g.y[1]}`;
  const FUEL_OF = { p: 'petrol', d: 'diesel', h: 'hybrid', ph: 'hybrid', e: 'electric', l: 'lpg' };
  let CAT = null;
  async function carCatalog() {
    if (CAT) return CAT;
    try {
      const [makes, detail] = await Promise.all([fetch('data/car_makes.json').then((r) => r.json()), fetch('data/car_catalog_detail.json').then((r) => r.json())]);
      const idx = [];
      const E = (make, model, g, v, base, vn, eng) => {
        const bw = awords(base), vw = awords(vn);
        return { make, model, g, v, bw, vw, vc: afold(vn), mw: awords(`${make} ${ALIAS[make] || ''} ${model}`), all: [...bw, ...vw, ...awords(eng)] };
      };
      for (const [make, models] of Object.entries(makes)) {
        const al = ALIAS[make] || '';
        for (const model of models) {
          idx.push(E(make, model, null, null, `${make} ${al} ${model}`, '', ''));
          for (const g of ((detail[make] || {})[model] || [])) {
            idx.push(E(make, model, g, null, `${make} ${al} ${model} ${g.g} ${g.c}`, '', ''));
            for (const v of g.v) idx.push(E(make, model, g, v, `${make} ${al} ${model} ${g.g} ${g.c}`, v.n, v.e));
          }
        }
      }
      CAT = { makes, detail, idx };
    } catch (_) { CAT = { makes: {}, detail: {}, idx: [] }; }
    return CAT;
  }
  const canonMake = (c, t) => Object.keys(c.makes).find((m) => afold(m) === afold(t)) || null;
  const canonModel = (c, make, t) => ((make && c.makes[make]) || []).find((m) => afold(m) === afold(t)) || null;
  const gensOf = (c, make, model) => ((c.detail[make] || {})[model] || []);
  // a word starts with the token, or two neighbouring words together do ("c220" = "C 220 d")
  const inWords = (w, t) => { for (let i = 0; i < w.length; i++) { if (w[i].startsWith(t)) return true; if (i + 1 < w.length && t.length > w[i].length && (w[i] + w[i + 1]).startsWith(t)) return true; } return false; };
  function carSearch(c, q) {
    const raw = awords(q); if (!raw.length) return [];
    let year = null; const toks = []; const now = new Date().getFullYear();
    for (const t of raw) { const n = +t; if (t.length === 4 && n >= 1950 && n <= now + 1) year = n; else toks.push(t); }
    if (!toks.length) return [];
    const out = [];
    for (const e of c.idx) {
      if (!toks.every((t) => inWords(e.all, t))) continue;
      if (!e.v && !e.g) { out.push([1000, e]); continue; }
      if (!e.v) { if (!toks.some((t) => !inWords(e.mw, t))) continue; if (year && !covers(e.g, year)) continue; out.push([500, e]); continue; }
      if (year && !fits(e.v, e.g, year)) continue;
      const inName = toks.filter((t) => !inWords(e.bw, t) && (inWords(e.vw, t) || e.vc.startsWith(t))).length;
      out.push([100 * inName + Math.floor((vYears(e.v, e.g)[0] - 1950) / 5), e]);
    }
    out.sort((a, b) => b[0] - a[0]);
    return out.slice(0, 25).map(([, e]) => ({ ...e, year }));
  }
  function nickIdeas(make, model) {
    const m = model.toLowerCase(), lang = GR.lang(), out = [];
    if (lang === 'lv') {
      const byModel = { golf: 'Golfiņš', passat: 'Pasatiņš', polo: 'Polītis', octavia: 'Oktāvija', fabia: 'Fabija', superb: 'Superbiņš', corolla: 'Korolliņa',
        yaris: 'Jarisiņš', astra: 'Astrīte', corsa: 'Korsiņa', focus: 'Fokusiņš', fiesta: 'Fiestiņa', mondeo: 'Mondeiņš', civic: 'Civiciņš', rav4: 'Ravčiks',
        a4: 'Ačetri', a6: 'Asešī', tiguan: 'Tiguāniņš', kodiaq: 'Lācis', 'land cruiser': 'Krūzaks' };
      const byMake = { BMW: ['Bembis', 'Bēmis'], 'Mercedes-Benz': ['Mersis', 'Mersiks'], Volkswagen: ['Folcis'], Audi: ['Audiņš'], Volvo: ['Volvīts'],
        Opel: ['Opelītis'], Ford: ['Fordiņš'], Toyota: ['Tojiņa'], 'Škoda': ['Šķodiņa'], Honda: ['Hondiņa'] };
      for (const [k, v] of Object.entries(byModel)) if (m.startsWith(k)) out.push(v);
      out.push(...(byMake[make] || []), 'Zvēriņš', 'Mazulis', 'Ikdienas bruņurupucis');
    } else if (lang === 'ru') {
      const byMake = { BMW: ['Бэха'], 'Mercedes-Benz': ['Мерс'], Volkswagen: ['Фольц'], Audi: ['Аудюха'], Toyota: ['Тойотка'], 'Škoda': ['Шкодик'] };
      out.push(...(byMake[make] || []), 'Ласточка', 'Зверь', 'Малыш');
    } else {
      const byMake = { BMW: ['The Beemer'], 'Mercedes-Benz': ['The Merc'], Volkswagen: ['The Dub'], Toyota: ['Old Reliable'], Volvo: ['The Tank'] };
      out.push(...(byMake[make] || []), 'Daily', 'The Beast', 'Project car');
    }
    return out.slice(0, 4);
  }
  // Latvian plates as you type: capitals, and AB1234 → AB-1234 (only while typing, only letters then digits)
  function plateFmt(el, longer) {
    let t = el.value.toUpperCase();
    if (longer) { const m = /^([A-Z]{1,2})(\d{1,4})$/.exec(t); if (m) t = m[1] + '-' + m[2]; }
    if (t !== el.value) el.value = t;
    return t;
  }

  const W = {};
  async function carWizard() {
    Object.assign(W, { step: 0, q: '', hits: [], manual: false, make: '', model: '', chosen: false, gens: [], g: null, v: null, notSure: false,
      year: '', km: '', plate: '', nick: '', fuel: 'petrol', fuelOpen: false, since: dayVal(new Date()), more: false, photo: null, url: null, busy: false, done: null });
    GR.sheet.className = 'pf-sheet';
    GR.modal.classList.add('on');
    S.form = { onSave: awEnter, busy: false };
    awDraw();
    W.cat = await carCatalog();
  }
  const awYear = () => { const y = +String(W.year).trim(); return y >= 1900 && y <= new Date().getFullYear() + 1 ? y : null; };
  const gensForYear = () => { const y = awYear(); return y ? W.gens.filter((g) => covers(g, y)) : []; };
  const curGen = () => { const c = gensForYear(); return W.g || (c.length === 1 ? c[0] : null); };
  const hpT = (n) => ax('hp', { n });

  function awCard() {
    const nick = W.nick.trim(), has = W.chosen && W.make;
    const title = nick || (has ? `${W.make} ${W.model}` : ax('yourCar'));
    const y = awYear(), g = curGen();
    const chips = [nick && has ? `${W.make} ${W.model}` : '', y || '', g ? (g.c || g.g) : '', W.v ? W.v.n : '', W.v && W.v.hp ? hpT(W.v.hp) : '',
      W.v || W.step >= 2 ? GR.fuelTypeLabel(W.fuel) : '', W.plate.trim()].filter(Boolean);
    return `<div class="aw-card"><div class="aw-pic">${W.url ? `<img src="${esc(W.url)}" alt="">` : '🚗'}</div>
      <div><div class="aw-t${has || nick ? '' : ' aw-dim'}">${esc(title)}</div>
      <div class="aw-chips">${chips.map((c) => `<span>${esc(c)}</span>`).join('')}</div></div></div>`;
  }
  const awRefreshCard = () => { const el = $('awCard'); if (el) el.innerHTML = awCard(); };

  function awDraw() {
    const titles = [ax('which'), ax('versionQ'), ax('details'), ax('photoQ')];
    let body = '';
    if (W.done) {
      GR.sheet.innerHTML = `<div class="ge-form pf-f aw"><div class="gr-det-h"><h2>${esc(x('addCar'))}</h2><button class="iconbtn" data-ge="close" aria-label="✕">✕</button></div>
        <div id="awCard">${awCard()}</div>
        <h2 class="aw-done">${esc(ax('addedT', { n: W.done.name }))}</h2><p>${esc(ax('addedB'))}</p>
        <div class="ge-foot"><span></span><div><button class="pf-btn2" data-ge="close">${esc(ax('done'))}</button> <button class="pf-btn" data-aw="fill">${esc(ax('addFill'))}</button></div></div></div>`;
      return;
    }
    if (W.step === 0) body = awStep0();
    else if (W.step === 1) body = awStep1();
    else if (W.step === 2) body = awStep2();
    else body = awStep3();
    GR.sheet.innerHTML = `<div class="ge-form pf-f aw"><div class="gr-det-h"><h2>${esc(x('addCar'))}</h2><button class="iconbtn" data-ge="close" aria-label="✕">✕</button></div>
      <div class="aw-bar"><i style="width:${(W.step + 1) * 25}%"></i></div>
      <div id="awCard">${awCard()}</div>
      <div class="pf-muted pf-small aw-step">${esc(ax('step', { n: W.step + 1, t: 4 }))}</div>
      <h2 class="aw-q">${esc(titles[W.step])}</h2>
      ${body}
      <div class="ge-msg" id="geMsg" role="status"></div>
      <div class="ge-foot">${W.step > 0 ? `<button class="pf-btn2" data-aw="back">${esc(ax('back'))}</button>` : '<span></span>'}
        <button class="pf-btn" data-aw="next" id="geSave">${esc(W.step === 3 ? ax('saveCar') : ax('next'))}</button></div>
      <p class="pf-muted pf-small">${esc(x('syncNote'))}</p></div>`;
    GR.sheet.scrollTop = 0;
    const f = W.step === 0 && !W.chosen ? $('awQ') : null; if (f && matchMedia('(pointer:fine)').matches) f.focus();
  }

  function awStep0() {
    if (W.chosen) return `<div class="aw-chosen">✅ <b>${esc(W.make)} ${esc(W.model)}</b> <button class="linkbtn" data-aw="change">${esc(ax('change'))}</button></div>`;
    return `<input id="awQ" value="${esc(W.q)}" placeholder="${esc(ax('hint'))}" autocomplete="off" enterkeyhint="search">
      <div id="awHits">${awHits()}</div>
      ${W.manual ? `${two(inp('awMake', x('make'), W.make, 'autocomplete="off" maxlength="40" list="awMakes"'), inp('awModel', x('model'), W.model, 'autocomplete="off" maxlength="40" list="awModels"'))}
        <datalist id="awMakes">${Object.keys((W.cat || {}).makes || {}).map((m) => `<option value="${esc(m)}">`).join('')}</datalist>
        <datalist id="awModels">${awModelOptions()}</datalist>`
        : `<button class="linkbtn" data-aw="manual">✎ ${esc(ax('manual'))}</button>`}`;
  }
  function awModelOptions() { const c = W.cat; if (!c) return ''; const mk = canonMake(c, W.make); return ((mk && c.makes[mk]) || []).map((m) => `<option value="${esc(m)}">`).join(''); }
  function awHits() {
    if (!W.q.trim()) return `<div class="pf-muted pf-small aw-lab">${esc(ax('popular'))}</div><div class="ge-chips">${POPULAR.map((m) => `<button data-aw="make" data-m="${esc(m)}">${esc(m)}</button>`).join('')}</div>`;
    if (!W.cat) return `<div class="pf-muted pf-small">…</div>`;
    if (!W.hits.length) return `<div class="pf-muted pf-small aw-lab">${esc(ax('none'))}</div>`;
    return `<div class="ge-stlist aw-hits">${W.hits.map((h, i) => {
      let t, s;
      if (h.v) { const [a, b] = vYears(h.v, h.g); t = `${h.make} ${h.model} · ${h.v.n}`; s = [h.g.g, `${a}–${b == null ? '' : b}`, h.v.hp ? hpT(h.v.hp) : '', GR.fuelTypeLabel(FUEL_OF[h.v.f] || 'petrol')].filter(Boolean).join(' · '); }
      else if (h.g) { t = `${h.make} ${h.g.g}`; s = `${gYears(h.g)} · ${ax('pickNext')}`; }
      else { t = `${h.make} ${h.model}`; s = ax('pickNext'); }
      return `<button data-aw="hit" data-i="${i}"><b>${h.v ? '⚡ ' : '🚗 '}${esc(t)}</b><span>${esc(s)}</span></button>`; }).join('')}</div>`;
  }

  function yearChoices() {
    const now = new Date().getFullYear(); let a, b;
    if (W.v) [a, b] = vYears(W.v, W.g); else if (W.g) [a, b] = W.g.y; else if (W.gens.length) { a = Math.min(...W.gens.map((g) => g.y[0])); b = Math.max(...W.gens.map((g) => g.y[1] == null ? now : g.y[1])); } else { a = now - 30; b = now; }
    if (b == null || b > now + 1) b = Math.min(b == null ? now : b, now + 1); if (a < 1950) a = 1950;
    const out = []; for (let y = b; y >= a; y--) out.push(y); return out;
  }
  function awStep1() {
    const y = awYear(), cov = gensForYear(), g = curGen();
    const vers = g && y ? g.v.filter((v) => fits(v, g, y)) : [];
    let h = `<div class="pf-muted pf-small aw-lab">${esc(ax('yearQ'))}</div>
      <div class="aw-years">${yearChoices().map((n) => `<button class="${y === n ? 'on' : ''}" data-aw="year" data-y="${n}">${n}</button>`).join('')}</div>
      ${inp('awYear', x('year'), W.year, 'inputmode="numeric" maxlength="4" autocomplete="off"')}`;
    if (y && W.gens.length) {
      if (cov.length > 1) h += `<div class="pf-muted pf-small aw-lab">${esc(ax('genQ'))}</div><div class="ge-chips">${cov.map((c) => `<button class="${g && g.g === c.g ? 'on' : ''}" data-aw="gen" data-g="${esc(c.g)}">${esc(c.g)} · ${gYears(c)}</button>`).join('')}</div>`;
      if (g) {
        h += `<div class="pf-muted pf-small aw-lab">${esc(ax('versionHint'))}</div>`;
        if (!vers.length) h += `<p>${esc(ax('noVersions'))}</p>`;
        else h += `<div class="aw-vers">${vers.map((v, i) => {
          const eng = (v.e || '').replace(/\s+(EA|evo|EVO)\S*.*$/, '').trim();
          const sub = [eng && !v.n.includes(eng) ? eng : '', v.hp ? hpT(v.hp) : '', GR.fuelTypeLabel(FUEL_OF[v.f] || 'petrol'), (v.t || []).map((t) => (ax('gear') || {})[t] || t).join(' / ')].filter(Boolean).join(' · ');
          const on = W.v && W.v.n === v.n && W.g && W.g.g === g.g;
          return `<button class="${on ? 'on' : ''}" data-aw="ver" data-i="${i}"><b>${esc(v.n)}</b><span>${esc(sub)}</span></button>`; }).join('')}
          <button class="${W.notSure && !W.v ? 'on' : ''}" data-aw="notsure"><b>❔ ${esc(ax('notSure'))}</b></button></div>`;
      }
    } else if (y && W.chosen) h += `<p class="pf-muted">${esc(ax('noVersions'))}</p>`;
    return h;
  }
  function awStep2() {
    const ideas = W.chosen ? nickIdeas(W.make, W.model) : [];
    const fromV = W.v && !W.fuelOpen;
    return `${inp('awKm', ax('km'), W.km, 'inputmode="numeric" autocomplete="off"')}<div class="pf-muted pf-small">${esc(ax('kmHint'))}</div>
      ${inp('awPlate', x('plate'), W.plate, 'maxlength="12" autocapitalize="characters" autocomplete="off" placeholder="AB-1234"')}
      ${inp('awNick', x('nickname'), W.nick, 'maxlength="30" autocomplete="off"')}
      ${ideas.length ? `<div class="ge-chips aw-ideas"><span class="pf-muted pf-small">${esc(ax('ideas'))}</span>${ideas.map((n) => `<button data-aw="nick" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
      ${fromV ? `<div class="aw-chosen">⛽ ${esc(ax('fuelFrom', { f: GR.fuelTypeLabel(W.fuel) }))} <button class="linkbtn" data-aw="fuelopen">${esc(ax('change'))}</button></div>`
        : `<label>${esc(x('fuelType'))}</label><div class="ge-chips">${FUELS.map((f) => `<button class="${W.fuel === f ? 'on' : ''}" data-aw="fuel" data-f="${f}">${esc(GR.fuelTypeLabel(f))}</button>`).join('')}</div>`}
      ${W.more ? inp('awSince', x('ownedSince'), W.since, 'type="date"') : `<button class="linkbtn" data-aw="more">▾ ${esc(ax('more'))}</button>`}`;
  }
  function awStep3() {
    return `<p>${esc(ax('photoHint'))}</p>
      <div class="aw-photo">${W.url ? `<img src="${esc(W.url)}" alt="">` : '📷'}</div>
      <label class="pf-btn2 ge-file">${esc(W.photo ? x('changePhoto') : ax('pickPhoto'))}<input type="file" id="awFile" accept="image/*" hidden></label>
      ${W.photo ? ` <button class="linkbtn" data-aw="nophoto">${esc(x('removePhoto'))}</button>` : ''}`;
  }

  async function awChoose(h) {
    const c = W.cat; W.make = h.make; W.model = h.model; W.gens = gensOf(c, h.make, h.model); W.chosen = true; W.manual = false; W.q = ''; W.hits = []; W.notSure = false;
    W.g = h.g ? W.gens.find((g) => g.g === h.g.g) || null : null;
    W.v = h.v && W.g ? W.g.v.find((v) => v.n === h.v.n) || null : null;
    if (h.year) W.year = String(h.year);
    else { const y = awYear(); const ok = y && (W.v ? fits(W.v, W.g, y) : (!W.g || covers(W.g, y))); if (!ok) W.year = '';
      if (W.v) { const [a, b] = vYears(W.v, W.g); if (a === b) W.year = String(a); } }
    if (W.v) W.fuel = FUEL_OF[W.v.f] || 'petrol';
    W.step = 1; awDraw();
  }
  function awUseManual() {
    const c = W.cat || { makes: {}, detail: {} };
    W.make = canonMake(c, W.make) || W.make.trim(); W.model = canonModel(c, W.make, W.model) || W.model.trim();
    W.gens = gensOf(c, W.make, W.model); W.g = null; W.v = null; W.chosen = true;
  }
  function awYearSet(v) {
    W.year = String(v); const y = awYear();
    if (y) { if (W.v && !fits(W.v, W.g, y)) W.v = null; if (W.g && !covers(W.g, y)) W.g = null; const cov = gensForYear(); if (!W.g && cov.length === 1) W.g = cov[0]; }
  }
  function awEnter() {
    if (document.activeElement && document.activeElement.id === 'awQ') { if (W.hits[0]) awChoose(W.hits[0]); return; }
    awNext();
  }
  async function awNext() {
    if (W.step === 0) {
      if (!W.chosen && W.manual && W.make.trim() && W.model.trim()) awUseManual();
      if (!W.chosen) { msg(ax('pickFirst')); return; }
      W.step = 1;
    } else if (W.step === 1) {
      if (!awYear()) { msg(x('bad', { f: x('year') })); return; }
      if (!W.g) { const c = gensForYear(); if (c.length === 1) W.g = c[0]; }
      W.step = 2;
    } else if (W.step === 2) {
      const km = intIn(W.km); if (km != null && (isNaN(km) || km < 0)) { msg(x('bad', { f: ax('km') })); return; }
      W.step = 3;
    } else { await awSave(); return; }
    awDraw();
  }
  function specsFrom(id, carId, v, g) {
    return { id, carId, generation: g.g, chassis: g.c || '', version: v.n, body: g.b && g.b.length === 1 ? g.b[0] : '', engine: v.e || '',
      cc: v.cc > 0 ? v.cc : null, hp: v.hp > 0 ? v.hp : null, nm: v.nm > 0 ? v.nm : null, gearbox: v.t && v.t.length === 1 ? v.t[0] : '',
      drive: v.d || '', accel: v.s ?? null, topSpeed: v.v ?? null, weight: v.kg ?? null, tunedHp: null, tunedNm: null, tuning: '', colour: '', vin: '',
      tyresFront: '', tyresRear: '', fromCatalog: true };
  }
  async function awSave() {
    if (W.busy) return; W.busy = true;
    const b = $('geSave'); if (b) { b.disabled = true; b.textContent = x('saving'); }
    try {
      const id = newId(), km = intIn(W.km) || 0, since = fromDay(W.since) || new Date();
      const out = { id, nickname: W.nick.trim(), make: W.make, model: W.model, year: awYear(), mileage: km, plate: W.plate.trim().toUpperCase(), fuel: W.fuel,
        photoFile: null, ownedSince: iso(sameDay(since, new Date()) ? new Date() : since) };
      await call('web_save_car', { p_car: out });
      if (W.photo) { out.photoFile = await upload(id, W.photo); await call('web_save_car', { p_car: out }); }
      await saveItem(id, 'mileage', { id: newId(), carId: id, km, date: iso(since), source: 'initial', correctedFromKm: null, correctionReason: null, correctedAt: null });
      // technical details from the picked version (needs web_edit.sql with the 'specs' kind; the car is saved either way)
      if (W.v && W.g) { try { await saveItem(id, 'specs', specsFrom(newId(), id, W.v, W.g)); } catch (e) { console.warn('specs not saved', e); } }
      try { localStorage.setItem('mk_garage_car', id); } catch (_) {}
      GR.selectCar(id); await GR.refresh();
      W.done = { id, name: out.nickname || `${out.make} ${out.model}` };
      awDraw();
    } catch (e) { console.error(e); msg(e && e.message === 'photo' ? x('ePhoto') : errText(e)); if (b) { b.disabled = false; b.textContent = ax('saveCar'); } }
    finally { W.busy = false; }
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-aw]'); if (!b) return;
    e.preventDefault();
    const a = b.dataset.aw;
    msg('');
    if (a === 'make') { W.q = b.dataset.m + ' '; W.hits = W.cat ? carSearch(W.cat, W.q) : []; awDraw(); const q = $('awQ'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }
    else if (a === 'hit') { const h = W.hits[+b.dataset.i]; if (h) awChoose(h); }
    else if (a === 'manual') { W.manual = true; awDraw(); const m = $('awMake'); if (m) m.focus(); }
    else if (a === 'change') { W.chosen = false; W.manual = false; awDraw(); }
    else if (a === 'year') { awYearSet(b.dataset.y); awDraw(); }
    else if (a === 'gen') { W.g = W.gens.find((g) => g.g === b.dataset.g) || null; if (W.v && W.g && !W.g.v.includes(W.v)) W.v = null; awDraw(); }
    else if (a === 'ver') { const g = curGen(), y = awYear(); const v = g ? g.v.filter((q) => fits(q, g, y))[+b.dataset.i] : null;
      if (v) { W.v = v; W.g = g; W.notSure = false; W.fuel = FUEL_OF[v.f] || 'petrol'; W.fuelOpen = false; } awDraw(); }
    else if (a === 'notsure') { W.v = null; W.notSure = true; awDraw(); }
    else if (a === 'nick') { W.nick = b.dataset.n; const el = $('awNick'); if (el) el.value = W.nick; awRefreshCard(); }
    else if (a === 'fuel') { W.fuel = b.dataset.f; awDraw(); }
    else if (a === 'fuelopen') { W.fuelOpen = true; awDraw(); }
    else if (a === 'more') { W.more = true; awDraw(); }
    else if (a === 'nophoto') { if (W.url) URL.revokeObjectURL(W.url); W.photo = null; W.url = null; awDraw(); }
    else if (a === 'back') { W.step = Math.max(0, W.step - 1); awDraw(); }
    else if (a === 'next') awNext();
    else if (a === 'fill') { const car = GR.currentCar(); GR.closeSheet(); if (car && FORMS.fuel) FORMS.fuel(car, null); }
  });
  let awT = null;
  document.addEventListener('input', (e) => {
    const id = e.target.id; if (!id || !id.startsWith('aw')) return;
    if (id === 'awQ') { W.q = e.target.value; clearTimeout(awT); awT = setTimeout(() => { W.hits = W.cat ? carSearch(W.cat, W.q) : []; const h = $('awHits'); if (h) h.innerHTML = awHits(); }, 150); }
    else if (id === 'awMake') { W.make = e.target.value; const dl = $('awModels'); if (dl) dl.innerHTML = awModelOptions(); }
    else if (id === 'awModel') W.model = e.target.value;
    else if (id === 'awYear') { awYearSet(e.target.value); if (awYear() || !e.target.value) { const pos = e.target.selectionStart; awDraw(); const el = $('awYear'); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (_) {} } } }
    else if (id === 'awKm') W.km = e.target.value;
    else if (id === 'awPlate') { const longer = e.target.value.length > W.plate.length; W.plate = plateFmt(e.target, longer); awRefreshCard(); }
    else if (id === 'awNick') { W.nick = e.target.value; awRefreshCard(); }
    else if (id === 'awSince') W.since = e.target.value;
  });
  document.addEventListener('change', (e) => {
    if (e.target.id !== 'awFile' || !e.target.files[0]) return;
    if (W.url) URL.revokeObjectURL(W.url);
    W.photo = e.target.files[0]; W.url = URL.createObjectURL(W.photo); awDraw();
  });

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
  // preset = "Mark as done" from a reminder (ReminderScreen._logService: its category, linked, title = keyword or title)
  function serviceForm(car, item, preset) {
    const D = GR.carData(car), old = item ? raw('service', item.id) || item : null;
    const oldDate = old ? GR.parseDate(old.date) : null;
    const cat0 = old ? old.category : preset ? preset.category || 'Other' : 'Oil Change';
    openForm(x('addService') + (old ? ' · ' + x('edit') : ''), `
      ${sel('sCat', x('category'), CATS.map((c) => [c, GR.catLabel(c)]), CATS.includes(cat0) ? cat0 : cat0)}
      ${inp('sTitle', x('title'), old ? old.title : preset && preset.title ? preset.title : GR.catLabel(cat0), 'maxlength="80"')}
      ${two(dateF('sDate', x('date'), oldDate || new Date()), numF('sKm', x('km'), old ? old.mileage : D.currentKm || '', 'inputmode="numeric"'))}
      ${numF('sCost', x('cost'), old ? old.cost : '')}
      <div id="sRem"></div>
      ${inp('sNotes', x('notes'), old ? old.notes : '', 'maxlength="1000"')}
      ${photosBlock(old && old.photoFiles)}
      ${old && old.details && Object.keys(old.details).length ? `<div class="pf-muted pf-small">${esc(x('remDetails'))}</div>` : ''}`,
    () => run(() => saveService(car, old, oldDate)), old ? { del: () => deleteItem(old.id) } : {});
    if (old && !CATS.includes(cat0)) $('sCat').insertAdjacentHTML('beforeend', `<option value="${esc(cat0)}" selected>${esc(GR.catLabel(cat0))}</option>`);
    S.svc = { car, old, titleAuto: !old && !(preset && preset.title) };
    if (preset) S.svc.rem = preset.reminderId;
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
    else if (a === 'done' && car && STATUS.allowed) { const r = raw('reminder', b.dataset.id); if (r) serviceForm(car, null, { category: r.category, reminderId: r.id, title: (r.keyword || '').trim() || r.title }); }
    else if (a === 'rem' && car && STATUS.allowed) { const r = raw('reminder', b.dataset.id); if (r) reminderForm(car, r); }
    else if (a === 'del') { deleteItemDirect(b.dataset.id); }
    else if (a === 'paid') markPaid(b.dataset.id);
    else if (a === 'close') GR.closeSheet();
    else if (a === 'fsave' && S.form) S.form.onSave();
    else if (a === 'fdel' && S.form && S.form.onDel) S.form.onDel();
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
