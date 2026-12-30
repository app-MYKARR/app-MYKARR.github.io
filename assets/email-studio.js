// MYKARR Email Studio (2026-12-30): the block editor for email templates in web admin.
//
//   EmailStudio.render(doc, lang, ctx)   → { html, plain, subject, preheader }   (email-safe HTML: tables + inline styles)
//   EmailStudio.open(opts)               → full-screen editor (see open() below)
//   EmailStudio.fromTexts({lv:{su,body},…}) → doc, from the old plain-text templates ("1. " steps, "! " notes, link-only lines)
//   EmailStudio.blank()                  → a new empty doc
//
// doc = { v: 1, theme: {...}, subject: {lv,en,ru}, preheader: {lv,en,ru}, blocks: [ {id, type, ...} ] }
// One layout for all languages; every text field is {lv, en, ru} (empty = falls back to EN, then LV).
// Saved in Supabase table email_templates (supabase/email_templates.sql); pictures in the public bucket email-images.
//
// ADDING A NEW BLOCK TYPE: add an entry to BLOCKS with
//   label, icon, make() (default fields), fields (the editor form, see FIELD TYPES at field()),
//   html(block, c) (email HTML; c = render context with c.t(text), c.rich(html), c.url(link), c.th theme),
//   text(block, c) (plain-text version).  Nothing else needs changing: the palette, form, preview and saving pick it up.
(function () {
  const LANGS = ['lv', 'en', 'ru'];
  const LNAME = { lv: 'LV', en: 'EN', ru: 'RU' };
  const SITE = 'https://app-mykarr.github.io';
  const BUCKET = 'email-images';

  // ---- links you can pick for buttons and text links ({{TAG}} so the address can change in one place)
  const LINKS = {
    OPTIN: { url: 'https://play.google.com/apps/testing/com.mykarr.app', name: 'Google Play test sign-up (opt-in)',
      label: { lv: 'Kļūt par testētāju', en: 'Become a tester', ru: 'Стать тестировщиком' } },
    STORE: { url: 'https://play.google.com/store/apps/details?id=com.mykarr.app', name: 'MYKARR on Google Play',
      label: { lv: 'Atvērt Google Play', en: 'Open Google Play', ru: 'Открыть Google Play' } },
    MAP: { url: SITE + '/map', name: 'Website fuel map', label: { lv: 'Atvērt karti', en: 'Open the map', ru: 'Открыть карту' } },
    FEEDBACK: { url: SITE + '/feedback', name: 'Feedback page', label: { lv: 'Uzrakstīt atsauksmi', en: 'Leave feedback', ru: 'Оставить отзыв' } },
    JOIN: { url: SITE + '/join', name: 'Tester sign-up page', label: { lv: 'Pieteikties', en: 'Sign up', ru: 'Записаться' } },
    SITE: { url: SITE, name: 'Website home', label: { lv: 'Mājaslapa', en: 'Website', ru: 'Сайт' } },
    DISCORD: { url: 'https://discord.gg/vzVGD6CJgU', name: 'Discord', label: { lv: 'Discord', en: 'Discord', ru: 'Discord' } },
    FACEBOOK: { url: 'https://www.facebook.com/profile.php?id=61597390247213', name: 'Facebook page',
      label: { lv: 'Facebook', en: 'Facebook', ru: 'Facebook' } },
    UNSUB: { url: '{{UNSUB}}', name: 'Unsubscribe link (campaigns only)', label: { lv: 'Atrakstīties', en: 'Unsubscribe', ru: 'Отписаться' } },
  };
  const tagOf = (url) => { const k = Object.keys(LINKS).find((k) => LINKS[k].url === url); return k ? '{{' + k + '}}' : url; };
  // {{OPTIN}} → the real address; {{UNSUB}} stays for the send function to fill per person
  const resolve = (u) => String(u || '').replace(/\{\{([A-Z]+)\}\}/g, (m, k) => (k === 'UNSUB' ? m : LINKS[k] ? LINKS[k].url : m));

  const FONTS = {
    Arial: 'Arial,Helvetica,sans-serif', Helvetica: 'Helvetica,Arial,sans-serif', Verdana: 'Verdana,Geneva,sans-serif',
    Trebuchet: '"Trebuchet MS",Arial,sans-serif', Georgia: 'Georgia,"Times New Roman",serif', Tahoma: 'Tahoma,Verdana,sans-serif',
  };
  const THEMES = {
    mykarr: { name: 'MYKARR', accent: '#0DD8BF', page: '#eef2f4', card: '#ffffff', heading: '#0b1a1e', text: '#33414d', muted: '#7a8893', soft: '#f4f8f9', line: '#e1e9ec' },
    midnight: { name: 'Midnight', accent: '#0DD8BF', page: '#0b0d12', card: '#161a22', heading: '#ffffff', text: '#d3dbe2', muted: '#8a97a3', soft: '#1c212b', line: '#2a313d' },
    sunset: { name: 'Sunset', accent: '#ff7a3d', page: '#fff4ec', card: '#ffffff', heading: '#2b1608', text: '#4a3628', muted: '#9a8272', soft: '#fff1e6', line: '#f3dccb' },
    clean: { name: 'Clean', accent: '#111111', page: '#f5f5f5', card: '#ffffff', heading: '#111111', text: '#333333', muted: '#888888', soft: '#f3f3f3', line: '#e5e5e5' },
    forest: { name: 'Winter forest', accent: '#2fbf71', page: '#eaf4ee', card: '#ffffff', heading: '#0f2a1b', text: '#2f4639', muted: '#7d9184', soft: '#f0f7f2', line: '#d7e8dd' },
    christmas: { name: 'Christmas', accent: '#c8102e', page: '#f6efe9', card: '#ffffff', heading: '#3a0d14', text: '#4a3438', muted: '#957f82', soft: '#fbf1f1', line: '#efdcdc' },
  };
  const baseTheme = () => Object.assign({ preset: 'mykarr', font: 'Arial', radius: 20, btnRadius: 12, footer: true,
    brand: 'MYKARR · Mārupe, Latvija' }, JSON.parse(JSON.stringify(THEMES.mykarr)));

  // readable text on a colour (buttons, numbers)
  function onColor(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '#ffffff';
    const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const L = (x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
    const lum = 0.2126 * L(r) + 0.7152 * L(g) + 0.0722 * L(b);
    return lum > 0.42 ? '#0b1a1e' : '#ffffff';
  }

  // link colour: the accent, made darker when it's too light to read on a light email (and the other way round)
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16); const f = (x) => Math.max(0, Math.min(255, Math.round(k < 0 ? x * (1 + k) : x + (255 - x) * k)));
    return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(f).map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  function linkInk(th) {
    if (!/^#[0-9a-f]{6}$/i.test(th.accent || '')) return '#08857a';
    const darkCard = onColor(th.card) === '#ffffff', lightAccent = onColor(th.accent) !== '#ffffff';
    if (!darkCard && lightAccent) return shade(th.accent, -0.42);
    if (darkCard && !lightAccent) return shade(th.accent, 0.45);
    return th.accent;
  }

  const bannerSrc = (k) => ({ lv: SITE + '/img/email/' + k + '_lv.jpg', en: SITE + '/img/email/' + k + '_en.jpg', ru: SITE + '/img/email/' + k + '_ru.jpg' });

  // ---- small helpers
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const uid = () => 'b' + Math.random().toString(36).slice(2, 9);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const T = (lv, en, ru) => ({ lv: lv || '', en: en ?? lv ?? '', ru: ru ?? lv ?? '' });
  const isTr = (v) => v && typeof v === 'object' && !Array.isArray(v) && LANGS.some((l) => l in v);
  // a translated value in one language (empty → EN → LV)
  const tr = (v, l) => (isTr(v) ? (v[l] || v.en || v.lv || '') : (v ?? ''));
  const URL_RE = /(https?:\/\/[^\s<"]+)/g;
  const textToRich = (t) => esc(t).replace(URL_RE, (u) => '<a href="' + tagOf(u) + '">' + u.replace(/^https?:\/\//, '').replace(/\/$/, '') + '</a>').replace(/\n/g, '<br>');

  // keep only bold / italic / underline / links / line breaks (what works in every mail app)
  function clean(html) {
    const body = new DOMParser().parseFromString('<body>' + (html || '') + '</body>', 'text/html').body;
    let out = '';
    const walk = (n) => n.childNodes.forEach((c) => {
      if (c.nodeType === 3) { out += esc(c.nodeValue); return; }
      if (c.nodeType !== 1) return;
      const t = c.tagName;
      if (t === 'BR') { out += '<br>'; return; }
      if (t === 'DIV' || t === 'P' || t === 'LI') { if (out && !out.endsWith('<br>')) out += '<br>'; walk(c); return; }
      const m = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u' }[t];
      if (m) { out += '<' + m + '>'; walk(c); out += '</' + m + '>'; return; }
      if (t === 'A') {
        const h = c.getAttribute('href') || '';
        if (/^(https:\/\/|http:\/\/|mailto:|\{\{[A-Z]+\}\})/.test(h)) { out += '<a href="' + esc(h) + '">'; walk(c); out += '</a>'; } else walk(c);
        return;
      }
      if (t === 'SCRIPT' || t === 'STYLE') return;
      walk(c);
    });
    walk(body);
    return out.replace(/(<br>)+$/, '').replace(/<(b|i|u)><\/\1>/g, '');
  }
  function richToText(h) {
    const s = String(h || '').replace(/<br\s*\/?>/g, '\n')
      .replace(/<a href="([^"]*)">([\s\S]*?)<\/a>/g, (m, u, t) => { const url = resolve(u.replace(/&amp;/g, '&')); const tx = t.replace(/<[^>]+>/g, ''); return url.replace(/^https?:\/\//, '').replace(/\/$/, '') === tx ? url : tx + ' (' + url + ')'; })
      .replace(/<[^>]+>/g, '');
    const d = document.createElement('textarea'); d.innerHTML = s; return d.value;
  }

  // =============================================================== BLOCKS
  const ALIGN = [['left', 'Left'], ['center', 'Centre']];
  const BLOCKS = {
    image: {
      label: 'Picture / banner', icon: '🖼', hint: 'Banner at the top, photos, screenshots',
      make: () => ({ src: T(''), alt: T('MYKARR'), href: '', width: 100, edge: false, radius: 12 }),
      fields: [
        { k: 'src', type: 'image', label: 'Picture', tr: true },
        { k: 'edge', type: 'check', label: 'Edge to edge (no margins, like a banner)' },
        { k: 'width', type: 'range', label: 'Width', min: 20, max: 100, step: 5, unit: '%', show: (b) => !b.edge },
        { k: 'radius', type: 'range', label: 'Rounded corners', min: 0, max: 30, step: 2, unit: 'px', show: (b) => !b.edge },
        { k: 'alt', type: 'line', label: 'Text shown if pictures are blocked', tr: true },
        { k: 'href', type: 'link', label: 'Open a link when tapped (optional)', optional: true },
      ],
      html(b, c) {
        const src = c.t(b.src);
        if (!src) return c.mark ? '<div style="padding:30px;text-align:center;border:2px dashed ' + c.th.line + ';border-radius:12px;color:' + c.th.muted + ';font:14px ' + c.font + ';margin:0 0 16px">🖼 Choose a picture</div>' : '';
        const w = b.edge ? 100 : (b.width || 100);
        const px = Math.round(((b.edge ? c.width : c.width - 56) * w) / 100);
        let img = '<img src="' + esc(src) + '" width="' + px + '" alt="' + esc(c.t(b.alt)) + '" style="display:block;width:100%;max-width:' + px + 'px;height:auto;border:0;' +
          (b.edge ? '' : 'border-radius:' + (b.radius || 0) + 'px;') + 'margin:0 auto">';
        if (b.href) img = '<a href="' + esc(c.url(b.href)) + '" style="text-decoration:none">' + img + '</a>';
        return b.edge ? img : '<div style="margin:0 0 18px;text-align:center">' + img + '</div>';
      },
      text: () => '',
    },
    heading: {
      label: 'Title', icon: '🔠', hint: 'Big title or a section heading',
      make: () => ({ text: T('Virsraksts', 'Title', 'Заголовок'), size: 'xl', align: 'left' }),
      fields: [
        { k: 'text', type: 'line', label: 'Title', tr: true },
        { k: 'size', type: 'seg', label: 'Size', options: [['xl', 'Big'], ['l', 'Medium'], ['m', 'Small']] },
        { k: 'align', type: 'seg', label: 'Align', options: ALIGN },
      ],
      html(b, c) {
        const s = { xl: [28, 800, 1.2, 12], l: [22, 800, 1.25, 10], m: [18, 700, 1.3, 8] }[b.size || 'xl'];
        return '<h' + (b.size === 'm' ? 3 : b.size === 'l' ? 2 : 1) + ' style="margin:0 0 ' + s[3] + 'px;font:' + s[1] + ' ' + s[0] + 'px/' + s[2] + ' ' + c.font +
          ';color:' + c.th.heading + ';text-align:' + (b.align || 'left') + '">' + esc(c.t(b.text)) + '</h' + (b.size === 'm' ? 3 : b.size === 'l' ? 2 : 1) + '>';
      },
      text: (b, c) => c.t(b.text).toUpperCase(),
    },
    text: {
      label: 'Text', icon: '¶', hint: 'A paragraph with bold, italic and links',
      make: () => ({ html: T('Sveiki!', 'Hi!', 'Привет!'), size: 'm', align: 'left', muted: false }),
      fields: [
        { k: 'html', type: 'rich', label: 'Text', tr: true },
        { k: 'size', type: 'seg', label: 'Size', options: [['s', 'Small'], ['m', 'Normal'], ['l', 'Large']] },
        { k: 'align', type: 'seg', label: 'Align', options: ALIGN },
        { k: 'muted', type: 'check', label: 'Grey (less important)' },
      ],
      html(b, c) {
        const fs = { s: 14, m: 16, l: 18 }[b.size || 'm'];
        return '<p style="margin:0 0 16px;font:' + fs + 'px/1.6 ' + c.font + ';color:' + (b.muted ? c.th.muted : c.th.text) + ';text-align:' + (b.align || 'left') + '">' + c.rich(c.t(b.html)) + '</p>';
      },
      text: (b, c) => richToText(c.t(b.html)),
    },
    button: {
      label: 'Button', icon: '🔘', hint: 'A big button with a link',
      make: () => ({ label: T(''), href: '{{STORE}}', style: 'solid', align: 'left', arrow: true, full: false }),
      fields: [
        { k: 'href', type: 'link', label: 'Opens' },
        { k: 'label', type: 'line', label: 'Button text (empty = the link\'s usual text)', tr: true },
        { k: 'style', type: 'seg', label: 'Look', options: [['solid', 'Filled'], ['outline', 'Outline']] },
        { k: 'align', type: 'seg', label: 'Align', options: ALIGN },
        { k: 'full', type: 'check', label: 'Full width' },
        { k: 'arrow', type: 'check', label: 'Arrow →' },
      ],
      html(b, c) {
        const lab = c.t(b.label) || c.linkLabel(b.href) || 'Open';
        const solid = b.style !== 'outline';
        const bg = solid ? c.th.accent : 'transparent', fg = solid ? onColor(c.th.accent) : c.th.heading;
        const r = c.th.btnRadius ?? 12;
        return '<table role="presentation" cellpadding="0" cellspacing="0" border="0" ' + (b.full ? 'width="100%" ' : '') + 'align="' + (b.align === 'center' ? 'center' : 'left') + '" style="margin:4px ' + (b.align === 'center' ? 'auto' : '0') + ' 18px"><tr>' +
          '<td align="center" style="border-radius:' + r + 'px;background:' + bg + ';' + (solid ? '' : 'border:2px solid ' + c.th.accent + ';') + '">' +
          '<a href="' + esc(c.url(b.href)) + '" style="display:' + (b.full ? 'block' : 'inline-block') + ';padding:14px 24px;font:700 16px/1.2 ' + c.font + ';color:' + fg + ';text-decoration:none;border-radius:' + r + 'px">' +
          esc(lab) + (b.arrow ? ' &rarr;' : '') + '</a></td></tr></table><div style="clear:both;line-height:0;font-size:0">&nbsp;</div>';
      },
      text: (b, c) => (c.t(b.label) || c.linkLabel(b.href) || 'Open') + ': ' + c.url(b.href),
    },
    steps: {
      label: 'Numbered steps', icon: '🔢', hint: '1, 2, 3… each with its own button',
      make: () => ({ items: [{ html: T('Pirmais solis', 'First step', 'Первый шаг'), href: '', label: T('') }] }),
      fields: [{ k: 'items', type: 'items', label: 'Steps', add: 'Add a step', make: () => ({ html: T(''), href: '', label: T('') }),
        fields: [
          { k: 'html', type: 'rich', label: 'Text', tr: true },
          { k: 'href', type: 'link', label: 'Button (optional)', optional: true },
          { k: 'label', type: 'line', label: 'Button text (empty = usual)', tr: true, show: (it) => !!it.href },
        ] }],
      html(b, c) {
        return (b.items || []).map((it, i) => {
          let btn = '';
          if (it.href) {
            const lab = c.t(it.label) || c.linkLabel(it.href) || 'Open';
            btn = '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 2px"><tr><td style="border-radius:' + (c.th.btnRadius ?? 12) + 'px;background:' + c.th.accent + '">' +
              '<a href="' + esc(c.url(it.href)) + '" style="display:inline-block;padding:12px 20px;font:700 15px/1.2 ' + c.font + ';color:' + onColor(c.th.accent) + ';text-decoration:none;border-radius:' + (c.th.btnRadius ?? 12) + 'px">' + esc(lab) + ' &rarr;</a></td></tr></table>';
          }
          return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px;background:' + c.th.soft + ';border:1px solid ' + c.th.line + ';border-radius:14px"><tr>' +
            '<td width="44" valign="top" style="padding:16px 0 16px 16px"><div style="width:32px;height:32px;border-radius:16px;background:' + c.th.accent + ';color:' + onColor(c.th.accent) + ';font:800 16px/32px ' + c.font + ';text-align:center">' + (i + 1) + '</div></td>' +
            '<td valign="top" style="padding:16px 16px 14px 12px;font:16px/1.5 ' + c.font + ';color:' + c.th.text + '">' + c.rich(c.t(it.html)) + btn + '</td></tr></table>';
        }).join('') + '<div style="height:6px;line-height:6px;font-size:0">&nbsp;</div>';
      },
      text: (b, c) => (b.items || []).map((it, i) => (i + 1) + '. ' + richToText(c.t(it.html)) + (it.href ? '\n' + c.url(it.href) : '')).join('\n\n'),
    },
    callout: {
      label: 'Highlighted note', icon: '💡', hint: 'A coloured box for something important',
      make: () => ({ emoji: '⏳', html: T(''), tone: 'warn' }),
      fields: [
        { k: 'html', type: 'rich', label: 'Text', tr: true },
        { k: 'emoji', type: 'line', label: 'Emoji (optional)', max: 4 },
        { k: 'tone', type: 'seg', label: 'Colour', options: [['warn', 'Orange'], ['info', 'Blue'], ['ok', 'Green'], ['accent', 'Theme'], ['red', 'Red']] },
      ],
      html(b, c) {
        const tones = { warn: ['#fff6e8', '#f08c2a', '#5b3a12'], info: ['#eaf3ff', '#3b82f6', '#173a6b'], ok: ['#e9f8ef', '#2fbf71', '#14472b'],
          red: ['#fdecec', '#e5484d', '#5c1a1c'], accent: [c.th.soft, c.th.accent, c.th.text] };
        const [bg, bar, fg] = tones[b.tone] || tones.warn;
        return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 18px"><tr><td style="background:' + bg + ';border-left:4px solid ' + bar + ';border-radius:10px;padding:14px 16px;font:15px/1.55 ' + c.font + ';color:' + fg + '">' +
          (b.emoji ? esc(b.emoji) + ' ' : '') + c.rich(c.t(b.html)) + '</td></tr></table>';
      },
      text: (b, c) => (b.emoji ? b.emoji + ' ' : '') + richToText(c.t(b.html)),
    },
    features: {
      label: 'Feature list', icon: '✨', hint: 'Icon + title + text rows (what\'s new)',
      make: () => ({ items: [{ emoji: '⛽', title: T('Jauns', 'New', 'Новое'), html: T('') }] }),
      fields: [{ k: 'items', type: 'items', label: 'Rows', add: 'Add a row', make: () => ({ emoji: '✨', title: T(''), html: T('') }),
        fields: [
          { k: 'emoji', type: 'line', label: 'Emoji', max: 4 },
          { k: 'title', type: 'line', label: 'Title', tr: true },
          { k: 'html', type: 'rich', label: 'Text', tr: true },
        ] }],
      html(b, c) {
        return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 10px">' + (b.items || []).map((it) =>
          '<tr><td width="48" valign="top" style="padding:0 0 14px"><div style="width:40px;height:40px;border-radius:12px;background:' + c.th.soft + ';border:1px solid ' + c.th.line + ';font:20px/40px ' + c.font + ';text-align:center">' + esc(it.emoji || '•') + '</div></td>' +
          '<td valign="top" style="padding:0 0 14px 10px;font:15px/1.5 ' + c.font + ';color:' + c.th.text + '">' +
          (c.t(it.title) ? '<div style="font:700 16px/1.35 ' + c.font + ';color:' + c.th.heading + ';margin:0 0 2px">' + esc(c.t(it.title)) + '</div>' : '') + c.rich(c.t(it.html)) + '</td></tr>').join('') + '</table>';
      },
      text: (b, c) => (b.items || []).map((it) => (it.emoji ? it.emoji + ' ' : '') + c.t(it.title) + (c.t(it.html) ? ': ' + richToText(c.t(it.html)) : '')).join('\n'),
    },
    divider: {
      label: 'Line', icon: '➖', hint: 'A thin line between parts',
      make: () => ({}), fields: [],
      html: (b, c) => '<div style="height:1px;line-height:1px;font-size:0;background:' + c.th.line + ';margin:8px 0 22px">&nbsp;</div>',
      text: () => '———',
    },
    spacer: {
      label: 'Empty space', icon: '↕', hint: 'Extra room between blocks',
      make: () => ({ h: 16 }),
      fields: [{ k: 'h', type: 'range', label: 'Height', min: 4, max: 80, step: 4, unit: 'px' }],
      html: (b) => '<div style="height:' + (b.h || 16) + 'px;line-height:' + (b.h || 16) + 'px;font-size:0">&nbsp;</div>',
      text: () => '',
    },
    social: {
      label: 'Social buttons', icon: '💬', hint: 'Discord, Facebook, website',
      make: () => ({ discord: true, facebook: true, site: true, align: 'left' }),
      fields: [
        { k: 'discord', type: 'check', label: 'Discord' }, { k: 'facebook', type: 'check', label: 'Facebook' },
        { k: 'site', type: 'check', label: 'Website' }, { k: 'align', type: 'seg', label: 'Align', options: ALIGN },
      ],
      html(b, c) {
        const one = (k) => '<td style="padding:0 8px 0 0"><a href="' + esc(LINKS[k].url) + '" style="display:inline-block;padding:9px 14px;border:1px solid ' + c.th.line +
          ';border-radius:10px;font:600 14px ' + c.font + ';color:' + c.th.text + ';text-decoration:none">' + esc(tr(LINKS[k].label, c.lang)) + '</a></td>';
        const cells = [b.discord && one('DISCORD'), b.facebook && one('FACEBOOK'), b.site && one('SITE')].filter(Boolean).join('');
        return cells ? '<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="' + (b.align === 'center' ? 'center' : 'left') + '" style="margin:6px ' + (b.align === 'center' ? 'auto' : '0') + ' 18px"><tr>' + cells + '</tr></table><div style="clear:both;line-height:0;font-size:0">&nbsp;</div>' : '';
      },
      text: (b, c) => ['discord', 'facebook', 'site'].filter((k) => b[k]).map((k) => tr(LINKS[k.toUpperCase()].label, c.lang) + ': ' + LINKS[k.toUpperCase()].url).join('\n'),
    },
    signature: {
      label: 'Signature', icon: '✍', hint: 'Who the email is from',
      make: () => ({ name: T('Ralfs, MYKARR'), role: T(''), photo: '' }),
      fields: [
        { k: 'name', type: 'line', label: 'Name', tr: true },
        { k: 'role', type: 'line', label: 'Second line (optional)', tr: true },
        { k: 'photo', type: 'image', label: 'Round photo (optional)', optional: true },
      ],
      html(b, c) {
        const role = c.t(b.role);
        return '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 18px"><tr>' +
          (b.photo ? '<td style="padding-right:12px"><img src="' + esc(b.photo) + '" width="44" height="44" alt="" style="display:block;width:44px;height:44px;border-radius:22px;border:0;object-fit:cover"></td>' : '') +
          '<td style="font:700 16px/1.35 ' + c.font + ';color:' + c.th.heading + '">' + esc(c.t(b.name)) +
          (role ? '<div style="font:400 14px/1.4 ' + c.font + ';color:' + c.th.muted + '">' + esc(role) + '</div>' : '') + '</td></tr></table>';
      },
      text: (b, c) => c.t(b.name) + (c.t(b.role) ? '\n' + c.t(b.role) : ''),
    },
  };
  const ORDER = ['image', 'heading', 'text', 'button', 'steps', 'callout', 'features', 'signature', 'social', 'divider', 'spacer'];

  // =============================================================== RENDER
  // ctx: { footHtml, footText } (the footer line: unsubscribe for campaigns, the sign-up note for testers), mark (editor preview)
  function render(doc, lang, ctx) {
    ctx = ctx || {};
    const th = Object.assign(baseTheme(), doc.theme || {});
    const font = FONTS[th.font] || FONTS.Arial;
    const c = {
      lang, th, font, width: 600, mark: !!ctx.mark,
      t: (v) => tr(v, lang),
      url: (u) => resolve(u),
      linkLabel: (u) => { const m = /^\{\{([A-Z]+)\}\}$/.exec(u || ''); return m && LINKS[m[1]] ? tr(LINKS[m[1]].label, lang) : ''; },
      rich: (h) => String(h || '').replace(/<a href="([^"]*)">/g, (m, u) => '<a href="' + esc(resolve(u.replace(/&amp;/g, '&'))) + '" style="color:' + linkInk(th) + ';font-weight:600;text-decoration:underline">'),
    };
    const blocks = (doc.blocks || []).filter((b) => BLOCKS[b.type] && !(b.hide && b.hide[lang]));
    let rows = '', prevEdge = true;
    blocks.forEach((b) => {
      let inner = '';
      try { inner = BLOCKS[b.type].html(b, c); } catch (e) { inner = ''; }
      if (!inner) return;
      const edge = b.type === 'image' && b.edge;
      const pad = edge ? '0' : ((prevEdge ? 28 : 0) + 'px 28px 0');
      const cell = ctx.mark ? '<div data-bid="' + b.id + '" class="es-b' + (ctx.sel === b.id ? ' es-sel' : '') + '">' + inner + '</div>' : inner;
      rows += '<tr><td style="padding:' + pad + '">' + cell + '</td></tr>';
      prevEdge = edge;
    });
    rows += '<tr><td style="height:' + (prevEdge ? 0 : 12) + 'px;line-height:0;font-size:0">&nbsp;</td></tr>';
    const pre = tr(doc.preheader, lang);
    const foot = th.footer === false ? '' : '<p style="max-width:560px;margin:16px auto 0;font:12px/1.5 ' + font + ';color:' + th.muted + ';text-align:center">' +
      (ctx.footHtml || '') + (ctx.footHtml && th.brand ? '<br>' : '') + esc(th.brand || '') + '</p>';
    const markCss = ctx.mark ? '<style>.es-b{position:relative;outline:2px solid transparent;outline-offset:2px;border-radius:6px;cursor:pointer;transition:outline-color .12s}.es-b:hover{outline-color:rgba(13,216,191,.45)}.es-sel{outline-color:#0DD8BF!important}a{pointer-events:none}</style>' : '';
    const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>' + esc(tr(doc.subject, lang) || 'MYKARR') + '</title>' + markCss + '</head>' +
      '<body style="margin:0;padding:0;background:' + th.page + '">' +
      (pre ? '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">' + esc(pre) + '&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>' : '') +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' + th.page + '"><tr><td align="center" style="padding:24px 12px">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:' + th.card + ';border-radius:' + (th.radius ?? 20) + 'px;overflow:hidden;box-shadow:0 6px 24px rgba(20,40,50,.08)">' +
      rows + '</table>' + foot + '</td></tr></table></body></html>';
    const plain = blocks.map((b) => { try { return BLOCKS[b.type].text(b, c); } catch (e) { return ''; } }).filter((x) => x && x.trim()).join('\n\n') +
      (ctx.footText ? '\n\n--\n' + ctx.footText : '');
    return { html, plain, subject: tr(doc.subject, lang), preheader: pre };
  }

  // =============================================================== OLD TEXT → BLOCKS
  // the old format: first short line = title, "1. " = step (link-only lines under it = its button), "! " = note,
  // a paragraph that is only a link = button, else text. Adds the banner on top and the social buttons at the end.
  function fromText(text) {
    const out = [];
    String(text || '').replace(/\r/g, '').trim().split(/\n\s*\n/).forEach((p, i) => {
      const lines = p.split('\n').map((x) => x.trim()).filter(Boolean);
      if (!lines.length) return;
      if (i === 0 && lines.length === 1 && lines[0].length < 40) { out.push({ type: 'heading', text: lines[0], size: 'xl', align: 'left' }); return; }
      const step = lines[0].match(/^(\d+)\.\s+(.*)$/);
      if (step) {
        const rest = lines.slice(1), links = rest.filter((x) => /^https?:\/\/\S+$/.test(x));
        const item = { html: textToRich([step[2]].concat(rest.filter((x) => !/^https?:\/\/\S+$/.test(x))).join('\n')), href: links[0] ? tagOf(links[0]) : '', label: '' };
        const last = out[out.length - 1];
        if (last && last.type === 'steps') last.items.push(item); else out.push({ type: 'steps', items: [item] });
        return;
      }
      if (lines[0].startsWith('! ')) { lines[0] = lines[0].slice(2); out.push({ type: 'callout', emoji: '⏳', tone: 'warn', html: textToRich(lines.join('\n')) }); return; }
      if (lines.length === 1 && /^https?:\/\/\S+$/.test(lines[0])) { out.push({ type: 'button', href: tagOf(lines[0]), label: '', style: 'solid', align: 'left', arrow: true }); return; }
      out.push({ type: 'text', html: textToRich(lines.join('\n')), size: 'm', align: 'left' });
    });
    return out;
  }
  const TEXT_KEYS = { heading: ['text'], text: ['html'], callout: ['html'], button: ['label'] };
  // several languages of the same email → one layout with translated texts (matched block by block)
  function fromTexts(mails, opt) {
    opt = opt || {};
    const per = {}; LANGS.forEach((l) => { per[l] = fromText(mails[l] ? mails[l].body : ''); });
    const base = per.lv.length ? per.lv : per.en;
    const blocks = base.map((b0, i) => {
      const b = Object.assign({ id: uid() }, BLOCKS[b0.type].make(), clone(b0));
      (TEXT_KEYS[b.type] || []).forEach((k) => { b[k] = {}; LANGS.forEach((l) => { const o = per[l][i]; b[k][l] = o && o.type === b.type ? (o[k] || '') : ''; }); });
      if (b.type === 'steps') b.items = b0.items.map((it, j) => ({ href: it.href, label: T(''),
        html: Object.fromEntries(LANGS.map((l) => { const o = per[l][i]; return [l, o && o.type === 'steps' && o.items[j] ? o.items[j].html : '']; })) }));
      return b;
    });
    if (opt.banner !== false) blocks.unshift({ id: uid(), type: 'image', edge: true, width: 100, radius: 0, href: '', alt: T('MYKARR'),
      src: bannerSrc(typeof opt.banner === 'string' ? opt.banner : 'banner') });
    if (opt.social !== false) blocks.push({ id: uid(), type: 'social', discord: true, facebook: true, site: true, align: 'left' });
    return { v: 1, theme: baseTheme(), subject: Object.fromEntries(LANGS.map((l) => [l, mails[l] ? mails[l].su || '' : ''])), preheader: T(''), blocks };
  }
  function blank() {
    return fromTexts({ lv: { su: '', body: 'Virsraksts\n\nSveiki!\n\nRalfs, MYKARR' }, en: { su: '', body: 'Title\n\nHi!\n\nRalfs, MYKARR' }, ru: { su: '', body: 'Заголовок\n\nПривет!\n\nРалфс, MYKARR' } });
  }
  // make sure an old or hand-made doc has everything the editor expects
  function normal(doc) {
    const d = clone(doc || blank());
    d.v = 1; d.theme = Object.assign(baseTheme(), d.theme || {});
    d.subject = isTr(d.subject) ? d.subject : T(d.subject || ''); d.preheader = isTr(d.preheader) ? d.preheader : T(d.preheader || '');
    d.blocks = (d.blocks || []).filter((b) => b && BLOCKS[b.type]).map((b) => Object.assign({ id: uid() }, BLOCKS[b.type].make(), b));
    return d;
  }

  // =============================================================== PICTURES
  async function listImages() {
    const sb = window.ADM && ADM.sb; if (!sb) return [];
    const { data, error } = await sb.storage.from(BUCKET).list('', { limit: 300, sortBy: { column: 'created_at', order: 'desc' } });
    if (error) throw error;
    return (data || []).filter((f) => f.name && !f.name.startsWith('.')).map((f) => ({ name: f.name, url: sb.storage.from(BUCKET).getPublicUrl(f.name).data.publicUrl, size: f.metadata && f.metadata.size }));
  }
  // big photos are made smaller first (1200 px wide is plenty for a 600 px email on sharp screens); GIFs stay as they are
  async function prepare(file) {
    if (file.type === 'image/gif') return file;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a JPG, PNG or GIF picture.');
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Could not read that picture.')); i.src = URL.createObjectURL(file); });
    const w = Math.min(1200, img.naturalWidth), h = Math.round((img.naturalHeight * w) / img.naturalWidth);
    const png = file.type === 'image/png';
    if (file.type !== 'image/webp' && img.naturalWidth <= 1200 && file.size < 900000) return file;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); if (!png) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); } g.drawImage(img, 0, 0, w, h);
    const blob = await new Promise((ok) => cv.toBlob(ok, png ? 'image/png' : 'image/jpeg', 0.86));
    return new File([blob], file.name.replace(/\.\w+$/, '') + (png ? '.png' : '.jpg'), { type: png ? 'image/png' : 'image/jpeg' });
  }
  async function upload(file) {
    const f = await prepare(file);
    if (f.size > 3145728) throw new Error('Picture is over 3 MB even after making it smaller.');
    const slug = f.name.toLowerCase().replace(/\.\w+$/, '').normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'picture';
    const path = new Date().toISOString().slice(0, 10) + '-' + Math.random().toString(36).slice(2, 7) + '-' + slug + (f.type === 'image/png' ? '.png' : f.type === 'image/gif' ? '.gif' : '.jpg');
    const { error } = await ADM.sb.storage.from(BUCKET).upload(path, f, { contentType: f.type, cacheControl: '31536000', upsert: false });
    if (error) throw new Error(/row-level|policy|bucket/i.test(error.message) ? 'Can\'t upload: run supabase/email_templates.sql in Supabase first.' : error.message);
    return ADM.sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }
  // built-in banners (img/email/<name>_<lang>.jpg on the website; new ones drawn by tool/make_email_banners.py in the app repo)
  const BANNERS = { banner: 'MYKARR', new_version: 'New version', iphone: 'iPhone news', feedback: 'Feedback', testers: 'Testers', welcome: 'Welcome' };
  const BUILT_IN_PICS = [];
  Object.keys(BANNERS).forEach((k) => LANGS.forEach((l) => BUILT_IN_PICS.push({ name: BANNERS[k] + ' · ' + LNAME[l], url: SITE + '/img/email/' + k + '_' + l + '.jpg' })));
  // picture library: uploads + built-in banners + paste an address. Resolves with the URL (or null).
  function pickImage() {
    return new Promise((done) => {
      const w = document.createElement('div'); w.className = 'es-pop';
      w.innerHTML = '<div class="es-popcard"><div class="es-pophead"><b>Pictures</b><button class="btn2 es-x" type="button">✕</button></div>' +
        '<div class="es-drop" tabindex="0"><input type="file" accept="image/jpeg,image/png,image/gif,image/webp" multiple hidden><b>⬆ Upload a picture</b><span>Drop files here or click. JPG, PNG or GIF. Big photos are made smaller by themselves.</span></div>' +
        '<div class="es-row"><input type="text" class="es-in" placeholder="…or paste a picture address (https://…)"><button class="btn2 es-useurl" type="button">Use</button></div>' +
        '<div class="es-msg"></div><div class="es-lib"><div class="muted">Loading…</div></div></div>';
      document.body.appendChild(w);
      const close = (v) => { w.remove(); done(v || null); };
      const msg = (t, bad) => { const m = w.querySelector('.es-msg'); m.textContent = t || ''; m.className = 'es-msg' + (bad ? ' bad' : ''); };
      w.querySelector('.es-x').onclick = () => close(); w.onclick = (e) => { if (e.target === w) close(); };
      const inp = w.querySelector('input[type=file]'), drop = w.querySelector('.es-drop');
      drop.onclick = () => inp.click(); drop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') inp.click(); };
      const take = async (files) => {
        const list = [...files]; if (!list.length) return;
        let last = null;
        for (const f of list) { try { msg('Uploading ' + f.name + '…'); last = await upload(f); } catch (e) { msg(e.message, true); return; } }
        msg(''); if (list.length === 1) close(last); else lib();
      };
      inp.onchange = () => take(inp.files);
      drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('on'); }; drop.ondragleave = () => drop.classList.remove('on');
      drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('on'); take(e.dataTransfer.files); };
      w.querySelector('.es-useurl').onclick = () => { const u = w.querySelector('.es-in').value.trim(); if (!/^https:\/\/\S+$/.test(u)) { msg('The address must start with https://', true); return; } close(u); };
      const tile = (p, del) => '<div class="es-tile"><button type="button" class="es-pick" data-u="' + esc(p.url) + '"><img src="' + esc(p.url) + '" alt="" loading="lazy"></button><span>' + esc(p.name) + '</span>' +
        (del ? '<button type="button" class="es-del" title="Delete this picture" data-n="' + esc(p.name) + '">🗑</button>' : '') + '</div>';
      async function lib() {
        const box = w.querySelector('.es-lib');
        let up = []; let err = '';
        try { up = await listImages(); } catch (e) { err = 'Your uploads can\'t be listed yet (run supabase/email_templates.sql).'; }
        box.innerHTML = (up.length ? '<div class="es-libh">Uploaded</div><div class="es-grid">' + up.map((p) => tile(p, true)).join('') + '</div>' : '') +
          '<div class="es-libh">Built-in</div><div class="es-grid">' + BUILT_IN_PICS.map((p) => tile(p)).join('') + '</div>' + (err ? '<p class="muted">' + esc(err) + '</p>' : '');
        box.querySelectorAll('.es-pick').forEach((b) => (b.onclick = () => close(b.dataset.u)));
        box.querySelectorAll('.es-del').forEach((b) => (b.onclick = async () => {
          if (!confirm('Delete this picture for good? Emails already sent with it will show an empty space.')) return;
          const { error } = await ADM.sb.storage.from(BUCKET).remove([b.dataset.n]); if (error) msg(error.message, true); else lib();
        }));
      }
      lib();
    });
  }

  // =============================================================== EDITOR
  // opts: { doc, name, kind, defaultFor, title, ctx (footer for the preview), lang,
  //         onSave(doc, meta) → Promise (meta = {name, kind, defaultFor}); show "Save template" when given,
  //         onUse(doc) (e.g. "Use for this email"), useLabel, saveAsNew (show "Save as new template"), onClose() }
  function open(opts) {
    opts = opts || {};
    let doc = normal(opts.doc), lang = opts.lang || 'lv', sel = null, device = 'desktop', pane = 'layout', dirty = false;
    let meta = { name: opts.name || '', kind: opts.kind || 'any', defaultFor: opts.defaultFor || null };
    const undo = [], redo = []; let lastSnap = JSON.stringify(doc), snapT = null;
    const w = document.createElement('div'); w.className = 'es-wrap'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', 'Email Studio');
    w.innerHTML = `
      <header class="es-top">
        <button class="btn2 es-close" type="button" title="Close">✕</button>
        <div class="es-title"><span class="es-logo">🎨 Email Studio</span><input class="es-name" type="text" maxlength="120" placeholder="Template name"></div>
        <div class="seg es-langs">${LANGS.map((l) => `<button type="button" data-l="${l}">${LNAME[l]}</button>`).join('')}</div>
        <div class="es-tools">
          <button class="btn2 es-undo" type="button" title="Undo (Ctrl+Z)">↶</button><button class="btn2 es-redo" type="button" title="Redo (Ctrl+Y)">↷</button>
          <div class="seg es-dev"><button type="button" data-d="desktop" title="Computer">🖥</button><button type="button" data-d="mobile" title="Phone">📱</button></div>
        </div>
        <div class="es-acts"></div>
      </header>
      <nav class="es-mtabs seg"><button type="button" data-p="layout">Blocks</button><button type="button" data-p="edit">Edit</button><button type="button" data-p="preview">Preview</button><button type="button" data-p="style">Style</button><button type="button" data-p="details">Details</button></nav>
      <div class="es-body">
        <aside class="es-left">
          <div class="seg es-ltabs"><button type="button" data-p="layout">Blocks</button><button type="button" data-p="style">Style</button><button type="button" data-p="details">Details</button></div>
          <div class="es-pane" data-pane="layout"><div class="es-list"></div><button class="btn1 es-addbtn" type="button">＋ Add a block</button><div class="es-palette" hidden></div></div>
          <div class="es-pane" data-pane="style"></div>
          <div class="es-pane" data-pane="details"></div>
        </aside>
        <div class="es-mid" data-pane="preview"><div class="es-subj"></div><div class="es-frame"><iframe title="Email preview"></iframe></div></div>
        <aside class="es-right" data-pane="edit"><div class="es-props"></div></aside>
      </div>`;
    document.body.appendChild(w); document.body.classList.add('es-open');
    const q = (s) => w.querySelector(s), qa = (s) => w.querySelectorAll(s);
    const frame = q('iframe');

    // ---- actions in the top bar
    const acts = q('.es-acts');
    const status = document.createElement('span'); status.className = 'es-status'; acts.appendChild(status);
    if (opts.onUse) { const b = document.createElement('button'); b.className = 'btn1'; b.type = 'button'; b.textContent = opts.useLabel || '✓ Use this'; b.onclick = () => { if (!check()) return; const d = clone(doc); finish(); opts.onUse(d); }; acts.appendChild(b); }
    if (opts.onSave) {
      const b = document.createElement('button'); b.className = opts.onUse ? 'btn2' : 'btn1'; b.type = 'button'; b.textContent = '💾 Save template';
      b.onclick = () => save(false); acts.appendChild(b);
      if (opts.saveAsNew) { const n = document.createElement('button'); n.className = 'btn2'; n.type = 'button'; n.textContent = 'Save as new'; n.onclick = () => save(true); acts.appendChild(n); }
    }
    function say(t, bad) { status.textContent = t; status.className = 'es-status' + (bad ? ' bad' : ''); clearTimeout(say._t); if (t && !bad) say._t = setTimeout(() => (status.textContent = ''), 3000); }
    function check() {
      const miss = LANGS.filter((l) => !tr(doc.subject, l).trim());
      if (miss.length === LANGS.length) { say('Add a subject (Details)', true); setPane('details'); return false; }
      if (!doc.blocks.length) { say('Add at least one block', true); return false; }
      return true;
    }
    async function save(asNew) {
      if (!meta.name.trim()) { say('Give the template a name', true); q('.es-name').focus(); return; }
      if (!check()) return;
      say('Saving…');
      try { const r = await opts.onSave(clone(doc), Object.assign({}, meta), !!asNew); dirty = false; say('Saved ✓'); if (r && r.id) opts.id = r.id; }
      catch (e) { say(String(e.message || e), true); }
    }
    function finish() { document.removeEventListener('keydown', keys); w.remove(); document.body.classList.remove('es-open'); if (opts.onClose) opts.onClose(); }
    q('.es-close').onclick = () => { if (dirty && !confirm('Close without saving your changes?')) return; finish(); };

    // ---- changes + undo
    function changed(now) {
      dirty = true;
      clearTimeout(snapT);
      const snap = () => { const s = JSON.stringify(doc); if (s !== lastSnap) { undo.push(lastSnap); if (undo.length > 80) undo.shift(); redo.length = 0; lastSnap = s; } };
      if (now) snap(); else snapT = setTimeout(snap, 500);
      preview();
    }
    function stepBack(from, to) {
      clearTimeout(snapT); const cur = JSON.stringify(doc);
      if (cur !== lastSnap) { undo.push(lastSnap); lastSnap = cur; redo.length = 0; }
      if (!from.length) return; to.push(lastSnap); lastSnap = from.pop(); doc = JSON.parse(lastSnap);
      if (sel && !doc.blocks.find((b) => b.id === sel)) sel = null; dirty = true; drawAll();
    }
    q('.es-undo').onclick = () => stepBack(undo, redo); q('.es-redo').onclick = () => stepBack(redo, undo);
    function keys(e) {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (e.target.closest && e.target.closest('[contenteditable], input, textarea') && (k === 'z' || k === 'y')) return;
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); stepBack(undo, redo); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); stepBack(redo, undo); }
      else if (k === 's' && opts.onSave) { e.preventDefault(); save(false); }
    }
    document.addEventListener('keydown', keys);

    // ---- language, device, panes
    function setLang(l) { lang = l; qa('.es-langs button').forEach((b) => b.classList.toggle('on', b.dataset.l === l)); drawAll(); }
    qa('.es-langs button').forEach((b) => (b.onclick = () => setLang(b.dataset.l)));
    qa('.es-dev button').forEach((b) => (b.onclick = () => { device = b.dataset.d; qa('.es-dev button').forEach((x) => x.classList.toggle('on', x === b)); q('.es-frame').classList.toggle('mobile', device === 'mobile'); }));
    function setPane(p) {
      pane = p; w.dataset.pane = p;
      qa('.es-mtabs button').forEach((b) => b.classList.toggle('on', b.dataset.p === p));
      const left = p === 'edit' || p === 'preview' ? null : p;
      if (left) qa('.es-ltabs button').forEach((b) => b.classList.toggle('on', b.dataset.p === left));
      if (left) qa('.es-left .es-pane').forEach((x) => (x.hidden = x.dataset.pane !== left));
    }
    qa('.es-mtabs button, .es-ltabs button').forEach((b) => (b.onclick = () => setPane(b.dataset.p)));
    q('.es-name').value = meta.name; q('.es-name').oninput = () => { meta.name = q('.es-name').value; dirty = true; };

    // ---- preview
    let pvT = null;
    function preview(immediate) {
      clearTimeout(pvT);
      const go = () => {
        const r = render(doc, lang, Object.assign({}, opts.ctx || {}, { mark: true, sel }));
        const y = frame.contentWindow ? frame.contentWindow.scrollY : 0;
        frame.srcdoc = r.html;
        frame.onload = () => {
          try {
            frame.contentWindow.scrollTo(0, y);
            frame.contentDocument.addEventListener('click', (e) => { e.preventDefault(); const b = e.target.closest('[data-bid]'); if (b) select(b.dataset.bid, true); });
          } catch (e) { /* preview only */ }
        };
        q('.es-subj').innerHTML = '<span>Subject</span><b>' + esc(r.subject || '(no subject)') + '</b>' + (r.preheader ? '<i>' + esc(r.preheader) + '</i>' : '');
      };
      if (immediate) go(); else pvT = setTimeout(go, 160);
    }

    // ---- block list (drag to reorder, ↑ ↓ for touch)
    function drawList() {
      const list = q('.es-list');
      if (!doc.blocks.length) { list.innerHTML = '<div class="es-empty">No blocks yet. Add one below.</div>'; return; }
      list.innerHTML = doc.blocks.map((b, i) => {
        const B = BLOCKS[b.type];
        let peek = '';
        try { peek = b.type === 'image' ? (tr(b.src, lang) ? (b.edge ? 'Banner' : 'Picture') : 'No picture yet') : (B.text(b, { lang, t: (v) => tr(v, lang), url: resolve, linkLabel: () => '', rich: (h) => h }) || '').replace(/\s+/g, ' ').slice(0, 70); } catch (e) { peek = ''; }
        const hidden = b.hide && b.hide[lang];
        return `<div class="es-item${sel === b.id ? ' on' : ''}${hidden ? ' off' : ''}" draggable="true" data-id="${b.id}">
          <span class="es-grip" title="Drag to move">⋮⋮</span><span class="es-ic">${B.icon}</span>
          <span class="es-txt"><b>${esc(B.label)}</b><small>${esc(peek || '—')}${hidden ? ' · hidden in ' + LNAME[lang] : ''}</small></span>
          <span class="es-ibtn"><button type="button" data-a="up" title="Move up" ${i ? '' : 'disabled'}>↑</button><button type="button" data-a="down" title="Move down" ${i < doc.blocks.length - 1 ? '' : 'disabled'}>↓</button>
          <button type="button" data-a="dup" title="Duplicate">⧉</button><button type="button" data-a="del" title="Delete">🗑</button></span></div>`;
      }).join('');
      let dragId = null;
      list.querySelectorAll('.es-item').forEach((el) => {
        el.onclick = (e) => { const a = e.target.closest('button[data-a]'); if (a) return act(el.dataset.id, a.dataset.a); select(el.dataset.id); };
        el.ondragstart = (e) => { dragId = el.dataset.id; el.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragId); } catch (_) {} };
        el.ondragend = () => { el.classList.remove('drag'); list.querySelectorAll('.over').forEach((x) => x.classList.remove('over')); };
        el.ondragover = (e) => { e.preventDefault(); el.classList.add('over'); };
        el.ondragleave = () => el.classList.remove('over');
        el.ondrop = (e) => {
          e.preventDefault(); const to = doc.blocks.findIndex((b) => b.id === el.dataset.id), from = doc.blocks.findIndex((b) => b.id === dragId);
          if (from < 0 || to < 0 || from === to) return; const [m] = doc.blocks.splice(from, 1); doc.blocks.splice(to, 0, m); changed(true); drawList();
        };
      });
    }
    function act(id, a) {
      const i = doc.blocks.findIndex((b) => b.id === id); if (i < 0) return;
      if (a === 'up' && i > 0) [doc.blocks[i - 1], doc.blocks[i]] = [doc.blocks[i], doc.blocks[i - 1]];
      else if (a === 'down' && i < doc.blocks.length - 1) [doc.blocks[i + 1], doc.blocks[i]] = [doc.blocks[i], doc.blocks[i + 1]];
      else if (a === 'dup') { const c = clone(doc.blocks[i]); c.id = uid(); doc.blocks.splice(i + 1, 0, c); sel = c.id; }
      else if (a === 'del') { doc.blocks.splice(i, 1); if (sel === id) sel = null; }
      changed(true); drawList(); drawProps();
    }
    function select(id, fromPreview) {
      sel = id; drawList(); drawProps(); preview(true);
      if (window.matchMedia('(max-width: 900px)').matches) setPane('edit');
      if (!fromPreview) { /* keep preview where it is */ }
    }

    // ---- palette
    const pal = q('.es-palette');
    pal.innerHTML = ORDER.map((k) => `<button type="button" class="es-pal" data-t="${k}"><span>${BLOCKS[k].icon}</span><b>${esc(BLOCKS[k].label)}</b><small>${esc(BLOCKS[k].hint || '')}</small></button>`).join('');
    q('.es-addbtn').onclick = () => { pal.hidden = !pal.hidden; };
    pal.querySelectorAll('.es-pal').forEach((b) => (b.onclick = () => {
      const nb = Object.assign({ id: uid(), type: b.dataset.t }, BLOCKS[b.dataset.t].make());
      const i = sel ? doc.blocks.findIndex((x) => x.id === sel) : -1;
      // new block goes under the selected one; before the social buttons when nothing is selected
      const socialAt = doc.blocks.findIndex((x) => x.type === 'social');
      const at = i >= 0 ? i + 1 : socialAt >= 0 ? socialAt : doc.blocks.length;
      doc.blocks.splice(at, 0, nb); pal.hidden = true; changed(true); select(nb.id);
    }));

    // ---- form fields
    // FIELD TYPES: line (one line; tr = per language), rich (bold/italic/underline/link), seg (buttons), select, check,
    //              range (min/max/step/unit), color, link (pick a page or type an address), image (picture library), items (a list)
    function field(f, obj, onChange) {
      const row = document.createElement('div'); row.className = 'es-f';
      const id = uid();
      const lab = (t) => { const l = document.createElement('label'); l.htmlFor = id; l.textContent = t; return l; };
      const get = () => (f.tr ? (isTr(obj[f.k]) ? obj[f.k][lang] || '' : obj[f.k] || '') : obj[f.k]);
      const set = (v) => { if (f.tr) { if (!isTr(obj[f.k])) obj[f.k] = T(obj[f.k] || ''); obj[f.k][lang] = v; } else obj[f.k] = v; onChange(); };
      const fb = () => { if (!f.tr || get()) return ''; const v = tr(obj[f.k], lang); return v ? 'Empty in ' + LNAME[lang] + ', shows: ' + String(v).replace(/<[^>]+>/g, '').slice(0, 60) : ''; };
      const hint = (t) => { const s = document.createElement('div'); s.className = 'es-hint'; s.textContent = t; return s; };
      if (f.type === 'line') {
        row.appendChild(lab(f.label + (f.tr ? ' · ' + LNAME[lang] : '')));
        const i = document.createElement('input'); i.type = 'text'; i.id = id; i.className = 'es-in'; i.value = get() || ''; if (f.max) i.maxLength = f.max;
        i.oninput = () => set(i.value); row.appendChild(i); const h = fb(); if (h) row.appendChild(hint(h));
      } else if (f.type === 'rich') {
        row.appendChild(lab(f.label + (f.tr ? ' · ' + LNAME[lang] : '')));
        const bar = document.createElement('div'); bar.className = 'es-rbar';
        bar.innerHTML = '<button type="button" data-c="bold" title="Bold (Ctrl+B)"><b>B</b></button><button type="button" data-c="italic" title="Italic (Ctrl+I)"><i>I</i></button><button type="button" data-c="underline" title="Underline (Ctrl+U)"><u>U</u></button><button type="button" data-c="link" title="Link">🔗</button><button type="button" data-c="unlink" title="Remove link">⛓‍💥</button><button type="button" data-c="removeFormat" title="Clear formatting">⌫</button>';
        const ed = document.createElement('div'); ed.className = 'es-rich'; ed.id = id; ed.contentEditable = 'true'; ed.innerHTML = get() || '';
        const linkBox = document.createElement('div'); linkBox.className = 'es-linkbox'; linkBox.hidden = true;
        linkBox.innerHTML = '<select class="es-in">' + '<option value="">Type an address below…</option>' + Object.keys(LINKS).map((k) => '<option value="{{' + k + '}}">' + esc(LINKS[k].name) + '</option>').join('') + '</select><input type="text" class="es-in" placeholder="https://…"><button type="button" class="btn2">Add link</button>';
        let range = null;
        const store = () => { const s = window.getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange(); };
        ed.addEventListener('keyup', store); ed.addEventListener('mouseup', store);
        const sync = () => set(clean(ed.innerHTML));
        ed.addEventListener('input', sync);
        ed.addEventListener('paste', (e) => { e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData('text/plain'); document.execCommand('insertText', false, t); });
        bar.onmousedown = (e) => e.preventDefault();
        bar.onclick = (e) => {
          const b = e.target.closest('button'); if (!b) return; ed.focus();
          if (b.dataset.c === 'link') { store(); linkBox.hidden = !linkBox.hidden; return; }
          document.execCommand(b.dataset.c, false, null); sync();
        };
        linkBox.querySelector('button').onclick = () => {
          const u = linkBox.querySelector('select').value || linkBox.querySelector('input').value.trim();
          if (!u || !/^(https?:\/\/|mailto:|\{\{[A-Z]+\}\})/.test(u)) { linkBox.querySelector('input').focus(); return; }
          ed.focus(); const s = window.getSelection(); if (range) { s.removeAllRanges(); s.addRange(range); }
          if (s.isCollapsed) { const m = /^\{\{([A-Z]+)\}\}$/.exec(u); document.execCommand('insertHTML', false, '<a href="' + esc(u) + '">' + esc(m ? tr(LINKS[m[1]].label, lang) : u.replace(/^https?:\/\//, '')) + '</a>'); }
          else document.execCommand('createLink', false, u);
          linkBox.hidden = true; sync();
        };
        row.appendChild(bar); row.appendChild(ed); row.appendChild(linkBox); const h = fb(); if (h) row.appendChild(hint(h));
      } else if (f.type === 'seg') {
        row.appendChild(lab(f.label));
        const s = document.createElement('div'); s.className = 'seg es-seg';
        f.options.forEach(([v, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.classList.toggle('on', (obj[f.k] ?? f.options[0][0]) === v); b.onclick = () => { set(v); s.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); }; s.appendChild(b); });
        row.appendChild(s);
      } else if (f.type === 'select') {
        row.appendChild(lab(f.label));
        const s = document.createElement('select'); s.id = id; s.className = 'es-in';
        s.innerHTML = f.options.map(([v, t]) => '<option value="' + esc(v) + '"' + (obj[f.k] === v ? ' selected' : '') + '>' + esc(t) + '</option>').join('');
        s.onchange = () => set(s.value); row.appendChild(s);
      } else if (f.type === 'check') {
        row.classList.add('es-check'); const i = document.createElement('input'); i.type = 'checkbox'; i.id = id; i.checked = !!obj[f.k];
        i.onchange = () => { set(i.checked); if (f.redraw !== false) drawProps(); }; row.appendChild(i); row.appendChild(lab(f.label));
      } else if (f.type === 'range') {
        const l = lab(f.label + ': ' + (obj[f.k] ?? f.min) + (f.unit || '')); row.appendChild(l);
        const i = document.createElement('input'); i.type = 'range'; i.id = id; i.min = f.min; i.max = f.max; i.step = f.step || 1; i.value = obj[f.k] ?? f.min;
        i.oninput = () => { l.textContent = f.label + ': ' + i.value + (f.unit || ''); set(+i.value); }; row.appendChild(i);
      } else if (f.type === 'color') {
        row.classList.add('es-color'); row.appendChild(lab(f.label));
        const i = document.createElement('input'); i.type = 'color'; i.id = id; i.value = obj[f.k] || '#000000';
        const t = document.createElement('input'); t.type = 'text'; t.className = 'es-in'; t.value = obj[f.k] || ''; t.maxLength = 7;
        i.oninput = () => { t.value = i.value; set(i.value); }; t.oninput = () => { if (/^#[0-9a-f]{6}$/i.test(t.value)) { i.value = t.value; set(t.value); } };
        row.appendChild(i); row.appendChild(t);
      } else if (f.type === 'link') {
        row.appendChild(lab(f.label));
        const cur = obj[f.k] || ''; const isPreset = /^\{\{[A-Z]+\}\}$/.test(cur);
        const s = document.createElement('select'); s.id = id; s.className = 'es-in';
        s.innerHTML = (f.optional ? '<option value="">— No link —</option>' : '') + Object.keys(LINKS).map((k) => '<option value="{{' + k + '}}">' + esc(LINKS[k].name) + '</option>').join('') + '<option value="custom">Another address…</option>';
        s.value = !cur ? '' : isPreset ? cur : 'custom';
        const i = document.createElement('input'); i.type = 'text'; i.className = 'es-in'; i.placeholder = 'https://…'; i.value = isPreset ? '' : cur; i.hidden = s.value !== 'custom';
        s.onchange = () => { i.hidden = s.value !== 'custom'; if (s.value !== 'custom') { set(s.value); drawProps(); } else i.focus(); };
        i.oninput = () => { if (/^(https?:\/\/|mailto:)\S+$/.test(i.value.trim())) set(i.value.trim()); };
        row.appendChild(s); row.appendChild(i);
      } else if (f.type === 'image') {
        row.appendChild(lab(f.label + (f.tr && obj._perLang ? ' · ' + LNAME[lang] : '')));
        const val = () => (f.tr ? (isTr(obj[f.k]) ? (obj._perLang ? obj[f.k][lang] : obj[f.k].lv || obj[f.k].en || '') : obj[f.k]) : obj[f.k]) || '';
        const put = (u) => {
          // a built-in banner: every language gets its own version of it (banner_lv / _en / _ru)
          const bi = /\/img\/email\/([a-z_]+)_(lv|en|ru)\.jpg$/.exec(u || '');
          if (f.tr && bi) { obj[f.k] = Object.fromEntries(LANGS.map((l) => [l, u.replace(/_(lv|en|ru)\.jpg$/, '_' + l + '.jpg')])); obj._perLang = true; onChange(); drawProps(); return; }
          if (f.tr) { if (!isTr(obj[f.k])) obj[f.k] = T(obj[f.k] || ''); if (obj._perLang) obj[f.k][lang] = u; else LANGS.forEach((l) => (obj[f.k][l] = u)); } else obj[f.k] = u;
          onChange(); drawProps();
        };
        const box = document.createElement('div'); box.className = 'es-imgf';
        const v = val();
        box.innerHTML = (v ? '<img src="' + esc(v) + '" alt="">' : '<div class="es-noimg">No picture</div>') +
          '<div class="es-imgb"><button type="button" class="btn2" data-a="pick">' + (v ? 'Change picture' : 'Choose picture') + '</button>' + (v ? '<button type="button" class="btn2" data-a="rm">Remove</button>' : '') + '</div>';
        box.querySelector('[data-a=pick]').onclick = async () => { const u = await pickImage(); if (u) put(u); };
        if (v) box.querySelector('[data-a=rm]').onclick = () => put('');
        row.appendChild(box);
        if (f.tr) {
          const c = document.createElement('label'); c.className = 'es-mini';
          const differ = isTr(obj[f.k]) && new Set(LANGS.map((l) => obj[f.k][l] || '')).size > 1;
          if (differ) obj._perLang = true;
          c.innerHTML = '<input type="checkbox"' + (obj._perLang ? ' checked' : '') + '> A different picture for each language';
          c.querySelector('input').onchange = (e) => { obj._perLang = e.target.checked; if (!obj._perLang) { const one = val(); LANGS.forEach((l) => (obj[f.k][l] = one)); onChange(); } drawProps(); };
          row.appendChild(c);
        }
      } else if (f.type === 'items') {
        const head = document.createElement('div'); head.className = 'es-ihead'; head.textContent = f.label; row.appendChild(head);
        const arr = obj[f.k] = obj[f.k] || [];
        arr.forEach((it, i) => {
          const card = document.createElement('div'); card.className = 'es-icard';
          const top = document.createElement('div'); top.className = 'es-itop';
          top.innerHTML = '<b>' + (i + 1) + '</b><span><button type="button" data-a="up" ' + (i ? '' : 'disabled') + '>↑</button><button type="button" data-a="down" ' + (i < arr.length - 1 ? '' : 'disabled') + '>↓</button><button type="button" data-a="del">🗑</button></span>';
          top.onclick = (e) => {
            const a = e.target.closest('button'); if (!a) return;
            if (a.dataset.a === 'up') [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
            else if (a.dataset.a === 'down') [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
            else if (a.dataset.a === 'del') arr.splice(i, 1);
            onChange(true); drawProps();
          };
          card.appendChild(top);
          f.fields.forEach((sf) => { if (!sf.show || sf.show(it)) card.appendChild(field(sf, it, (now) => { onChange(now); if (sf.type === 'link') drawProps(); })); });
          row.appendChild(card);
        });
        const add = document.createElement('button'); add.type = 'button'; add.className = 'btn2'; add.textContent = '＋ ' + (f.add || 'Add');
        add.onclick = () => { arr.push(f.make()); onChange(true); drawProps(); }; row.appendChild(add);
      }
      return row;
    }

    // ---- properties of the selected block
    function drawProps() {
      const box = q('.es-props'); box.innerHTML = '';
      const b = doc.blocks.find((x) => x.id === sel);
      if (!b) { box.innerHTML = '<div class="es-empty">Click a block in the preview or the list to change it.</div>'; return; }
      const B = BLOCKS[b.type];
      const h = document.createElement('div'); h.className = 'es-phead';
      h.innerHTML = '<span>' + B.icon + '</span><b>' + esc(B.label) + '</b><button type="button" class="btn2" title="Done">✓</button>';
      h.querySelector('button').onclick = () => { sel = null; drawList(); drawProps(); preview(true); if (window.matchMedia('(max-width: 900px)').matches) setPane('preview'); };
      box.appendChild(h);
      B.fields.forEach((f) => { if (!f.show || f.show(b)) box.appendChild(field(f, b, (now) => { changed(now); drawList(); if (f.type === 'seg' || f.type === 'check') drawProps(); })); });
      // hide in one language (e.g. a note only Latvians need)
      const hid = document.createElement('label'); hid.className = 'es-mini es-hidelang';
      hid.innerHTML = '<input type="checkbox"' + (b.hide && b.hide[lang] ? ' checked' : '') + '> Hide this block in the ' + LNAME[lang] + ' email';
      hid.querySelector('input').onchange = (e) => { b.hide = b.hide || {}; b.hide[lang] = e.target.checked; changed(true); drawList(); };
      box.appendChild(hid);
    }

    // ---- style (theme)
    function drawStyle() {
      const p = q('.es-pane[data-pane=style]'); p.innerHTML = '';
      const th = doc.theme;
      const pre = document.createElement('div'); pre.className = 'es-f';
      pre.innerHTML = '<label>Colour set</label><div class="es-themes">' + Object.keys(THEMES).map((k) => '<button type="button" data-k="' + k + '" class="es-theme' + (th.preset === k ? ' on' : '') + '" style="background:' + THEMES[k].page + '"><i style="background:' + THEMES[k].card + '"><em style="background:' + THEMES[k].accent + '"></em></i><span>' + esc(THEMES[k].name) + '</span></button>').join('') + '</div>';
      pre.querySelectorAll('.es-theme').forEach((b) => (b.onclick = () => { Object.assign(th, clone(THEMES[b.dataset.k]), { preset: b.dataset.k }); delete th.name; changed(true); drawStyle(); }));
      p.appendChild(pre);
      const onC = () => { th.preset = 'custom'; changed(); };
      [['accent', 'Buttons and highlights'], ['page', 'Background around the email'], ['card', 'Email background'], ['heading', 'Titles'], ['text', 'Text'], ['muted', 'Grey text'], ['soft', 'Boxes (steps, icons)'], ['line', 'Lines and borders']]
        .forEach(([k, l]) => p.appendChild(field({ k, type: 'color', label: l }, th, onC)));
      p.appendChild(field({ k: 'font', type: 'select', label: 'Font (safe in every mail app)', options: Object.keys(FONTS).map((k) => [k, k]) }, th, () => changed(true)));
      p.appendChild(field({ k: 'radius', type: 'range', label: 'Email corners', min: 0, max: 32, step: 2, unit: 'px' }, th, () => changed()));
      p.appendChild(field({ k: 'btnRadius', type: 'range', label: 'Button corners', min: 0, max: 28, step: 2, unit: 'px' }, th, () => changed()));
      p.appendChild(field({ k: 'footer', type: 'check', label: 'Footer under the email (sign-up note / unsubscribe + name line)', redraw: false }, th, () => changed(true)));
      p.appendChild(field({ k: 'brand', type: 'line', label: 'Name line in the footer' }, th, () => changed()));
    }

    // ---- details (subject, preheader, name, kind)
    function drawDetails() {
      const p = q('.es-pane[data-pane=details]'); p.innerHTML = '';
      p.appendChild(field({ k: 'subject', type: 'line', label: 'Subject', tr: true, max: 200 }, doc, () => changed()));
      const s = document.createElement('div'); s.className = 'es-hint'; s.textContent = 'Short and clear works best. Avoid ALL CAPS and lots of !!! (spam filters dislike them).'; p.appendChild(s);
      p.appendChild(field({ k: 'preheader', type: 'line', label: 'Preview text (shown next to the subject in the inbox)', tr: true, max: 150 }, doc, () => changed()));
      if (opts.onSave) {
        p.appendChild(field({ k: 'kind', type: 'select', label: 'Used for', options: [['any', 'Anything'], ['campaign', '✉ Email campaigns'], ['invite', '🧪 Tester invite'], ['remind', '🔔 Tester reminder'], ['comeback', '👋 Welcome back']] }, meta, () => { dirty = true; }));
        p.appendChild(field({ k: 'defaultFor', type: 'select', label: 'Pick it first by default for', options: [['', '— Not a default —'], ['campaign', '✉ Email campaigns'], ['invite', '🧪 Tester invites'], ['remind', '🔔 Tester reminders'], ['comeback', '👋 Welcome back emails']] },
          { get defaultFor() { return meta.defaultFor || ''; }, set defaultFor(v) { meta.defaultFor = v || null; } }, () => { dirty = true; }));
      }
      const tools = document.createElement('div'); tools.className = 'es-f';
      tools.innerHTML = '<label>Languages</label><button type="button" class="btn2" data-a="fill">Fill empty ' + LANGS.filter((l) => l !== lang).map((l) => LNAME[l]).join(' + ') + ' texts with ' + LNAME[lang] + '</button><div class="es-hint">Handy before translating: copies only into empty fields, nothing is overwritten.</div>';
      tools.querySelector('[data-a=fill]').onclick = () => {
        let n = 0;
        const fill = (o) => { Object.keys(o).forEach((k) => { const v = o[k]; if (isTr(v)) LANGS.forEach((l) => { if (l !== lang && !v[l] && v[lang]) { v[l] = v[lang]; n++; } }); else if (Array.isArray(v)) v.forEach((x) => x && typeof x === 'object' && fill(x)); }); };
        fill(doc); doc.blocks.forEach(fill); changed(true); drawAll(); say(n ? 'Filled ' + n + ' empty texts' : 'Nothing was empty');
      };
      p.appendChild(tools);
      const plain = document.createElement('details'); plain.className = 'es-f';
      plain.innerHTML = '<summary>Plain-text version (sent along for mail apps without pictures)</summary><pre class="es-plain"></pre>';
      plain.querySelector('pre').textContent = render(doc, lang, opts.ctx || {}).plain;
      p.appendChild(plain);
    }

    function drawAll() { drawList(); drawProps(); drawStyle(); drawDetails(); preview(true); }
    setLang(lang); setPane(window.matchMedia('(max-width: 900px)').matches ? 'preview' : 'layout');
    qa('.es-dev button')[0].classList.add('on');
    if (opts.select) select(opts.select);
    return { close: finish };
  }

  window.EmailStudio = { render, open, fromTexts, fromText, blank, normal, BLOCKS, LINKS, THEMES, pickImage, version: 1 };
})();
