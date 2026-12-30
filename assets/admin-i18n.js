// The admin page in Latvian (owner 2026-12-30: for future moderators). The page is written in English; when the
// language is LV this swaps every English text it shows for the Latvian one in window.ADM_LV (assets/admin-lv.js):
// text on the page, placeholders, tooltips and confirm/alert/prompt messages, also everything drawn later.
// Language: localStorage mk_admin_lang ('en' default | 'lv'), switched with the EN/LV button in the top bar.
// New English texts in admin.js stay English until they get a line in admin-lv.js (made with tool in the app repo:
// see CLAUDE.md "Admin in Latvian"). Elements with data-notr (and inputs, editable text, emails) are never touched.
(function () {
  const KEY = 'mk_admin_lang';
  let lang = 'en';
  try { lang = localStorage.getItem(KEY) === 'lv' ? 'lv' : 'en'; } catch (e) { /* private mode */ }
  window.ADM_LANG = lang;

  function addSwitch() {
    const bar = document.querySelector('header.top .in');
    if (!bar || document.getElementById('admLangBtn')) return;
    const b = document.createElement('button');
    b.id = 'admLangBtn'; b.className = 'iconbtn'; b.setAttribute('data-notr', '');
    b.title = lang === 'lv' ? 'Switch to English' : 'Pārslēgt uz latviešu';
    b.textContent = lang === 'lv' ? 'EN' : 'LV';
    b.style.cssText = 'font-weight:800;font-size:13px;width:auto;padding:0 10px';
    b.onclick = () => { try { localStorage.setItem(KEY, lang === 'lv' ? 'en' : 'lv'); } catch (e) { /* */ } location.reload(); };
    bar.insertBefore(b, bar.querySelector('[data-theme-toggle]'));
  }
  if (lang !== 'lv' || !window.ADM_LV) {
    window.admT = (s) => s;
    document.addEventListener('DOMContentLoaded', addSwitch);
    return;
  }
  document.documentElement.lang = 'lv';

  const D = window.ADM_LV;
  const exact = new Map(), rules = [], parts = [];
  const esc = (s) => s.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
  for (const [en, lv] of Object.entries(D)) {
    if (!/\{\d+\}/.test(en)) {
      exact.set(en, lv);
      if (en.length >= 12 && /\s/.test(en)) parts.push([en, lv]);
      continue;
    }
    const order = [];
    const re = esc(en).replace(/\\\{(\d+)\\\}/g, (m, n) => { order.push(n); return '([\\s\\S]*?)'; });
    // Short fixed text ("{2} days"): only take numbers in the gaps, so ordinary sentences aren't caught.
    const fixed = en.replace(/\{\d+\}/g, '').replace(/\s/g, '').length;
    rules.push({ re: new RegExp('^' + re + '$'), order, lv, loose: fixed >= 8 || /^[^{]{4,}/.test(en) });
  }
  parts.sort((a, b) => b[0].length - a[0].length);
  const done = new Set(D ? Object.values(D) : []);
  const cache = new Map();

  function core(s, inner) {
    if (exact.has(s)) return exact.get(s);
    for (const r of rules) {
      if (inner && r.order.length > 1) continue;
      const m = r.re.exec(s);
      if (!m) continue;
      // The gaps can hold texts too ("Active {8}" = "Active 8 h ago · 3 days of last 30"): translate their pieces.
      const vals = {}; r.order.forEach((n, i) => { vals[n] = m[i + 1].split(' · ').map((p) => { const t = p.trim(); return t && /[A-Za-z]{2}/.test(t) ? p.replace(t, core(t, true)) : p; }).join(' · '); });
      if (!r.loose && r.order.some((n, i) => /[A-Za-z]{2}/.test(m[i + 1]))) continue;
      return r.lv.replace(/\{(\d+)\}/g, (x, n) => (n in vals ? vals[n] : x));
    }
    // "a · b · c" lines: each piece on its own.
    if (!inner && s.includes(' · ')) {
      const ps = s.split(' · '), tr = ps.map((p) => (/[A-Za-z]{2}/.test(p) ? core(p.trim(), true) : p));
      if (tr.some((t, i) => t !== ps[i])) return tr.join(' · ');
    }
    // Texts glued together in the code: swap the known pieces.
    let out = s;
    for (const [en, lv] of parts) if (out.includes(en)) out = out.split(en).join(lv);
    return out;
  }
  function translate(text) {
    if (text == null) return text;
    const str = String(text);
    if (!/[A-Za-z]{2}/.test(str) || done.has(str)) return str;
    if (cache.has(str)) return cache.get(str);
    const lead = str.match(/^\s*/)[0], tail = str.match(/\s*$/)[0];
    const core0 = str.trim().replace(/\s+/g, ' ');
    let res = core(core0);
    if (res === core0 && str.includes('\n')) { // multi-line messages: line by line
      res = str.trim().split('\n').map((l) => (l.trim() ? core(l.trim()) : l)).join('\n');
    }
    const out = res === core0 ? str : lead + res + tail;
    cache.set(str, out); done.add(out);
    return out;
  }
  window.admT = translate;

  const SKIP = 'script,style,textarea,input,select option[data-notr],[contenteditable],[data-notr],iframe,code,pre,.es-canvas,.es-prev';
  const skip = (el) => !el || (el.closest && el.closest(SKIP));
  const skipAttr = (el) => !el || (el.closest && el.closest('[data-notr],[contenteditable]'));
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  function doNode(n) {
    if (n.nodeType === 3) {
      if (skip(n.parentElement)) return;
      const t = translate(n.data); if (t !== n.data) n.data = t;
    } else if (n.nodeType === 1) {
      if (!skipAttr(n)) for (const a of ATTRS) { const v = n.getAttribute(a); if (v) { const t = translate(v); if (t !== v) n.setAttribute(a, t); } }
      if (skip(n)) return;
      if (n.tagName === 'INPUT' && (n.type === 'button' || n.type === 'submit') && n.value) n.value = translate(n.value);
      const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      let c = w.nextNode();
      while (c) {
        if (c.nodeType === 1) {
          if (skipAttr(c)) { /* walk on; text nodes inside are skipped below */ } else {
            for (const a of ATTRS) { const v = c.getAttribute(a); if (v) { const t = translate(v); if (t !== v) c.setAttribute(a, t); } }
          }
        } else if (!skip(c.parentElement)) { const t = translate(c.data); if (t !== c.data) c.data = t; }
        c = w.nextNode();
      }
    }
  }
  const obs = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') doNode(m.target);
      else if (m.type === 'attributes') { if (!skipAttr(m.target)) { const v = m.target.getAttribute(m.attributeName); const t = translate(v); if (t !== v) m.target.setAttribute(m.attributeName, t); } }
      else m.addedNodes.forEach(doNode);
    }
  });
  function start() {
    addSwitch();
    document.title = translate(document.title);
    doNode(document.body);
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  // Dialog messages.
  const oc = window.confirm.bind(window), oa = window.alert.bind(window), op = window.prompt.bind(window);
  window.confirm = (m) => oc(translate(m));
  window.alert = (m) => oa(translate(m));
  window.prompt = (m, d) => op(translate(m), d);
})();
