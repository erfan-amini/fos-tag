/* Museum Day: the FroSci guide to the American Museum of Natural History.

   One page that lives in the browser: the day's timeline with a live "now", the route (one stop per card,
   each with photos, things to look for and a unit link) and a street map with the walk to lunch.
   The AI guide (Ask AI tab) was taken out on Dec 3, 2026 at Erfan's request; its code below is no longer reachable.
   Python sends the content once (and the chat when it changes); everything else runs here.
*/

const FONTS = 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600;700&display=swap';
const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const LEAFLET_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
const TABS = [
  { id: 'today', label: 'The day', icon: '◷' },
  { id: 'map', label: 'Map', icon: '⌖' },
  { id: 'info', label: 'Lunch & info', icon: '☰' },
];
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};

function el(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const kid of kids.flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    e.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return e;
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------------------------------------------------------------- time in New York */
function nyNow() {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const p = Object.fromEntries(f.formatToParts(new Date()).map((x) => [x.type, x.value]));
  const hh = Number(p.hour) % 24;
  return { date: `${p.year}-${p.month}-${p.day}`, min: hh * 60 + Number(p.minute) + Number(p.second) / 60 };
}
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fmt12 = (t) => { let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${String(m).padStart(2, '0')}`; };
const ampm = (t) => (toMin(t) >= 720 ? 'pm' : 'am');
function daysBetween(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }

function status(d) {
  const now = nyNow(), trip = d.trip.date, tl = d.timeline;
  const dd = daysBetween(now.date, trip);
  if (dd > 1) return { mode: 'before', text: `Museum Day is in ${dd} days`, sub: `${d.trip.day} · meet at ${fmt12(tl[0].t)} am` };
  if (dd === 1) return { mode: 'before', text: 'Museum Day is tomorrow', sub: `Meet at ${fmt12(tl[0].t)} am, 81st Street entrance` };
  if (dd < 0) return { mode: 'after', text: 'Thanks for a great Museum Day', sub: 'Come back anytime: the halls are open daily.' };
  const m = now.min;
  const first = toMin(tl[0].t);
  if (m < first) {
    const left = Math.ceil(first - m);
    return { mode: 'soon', text: `Meet in ${left >= 60 ? `${Math.floor(left / 60)} h ${left % 60} min` : `${left} min`}`, sub: tl[0].title, cur: -1, next: 0 };
  }
  let cur = -1;
  tl.forEach((x, i) => { if (m >= toMin(x.t) && m < toMin(x.end)) cur = i; });
  if (cur < 0 && m >= toMin(tl[tl.length - 1].end)) return { mode: 'after', text: 'Thanks for a great Museum Day', sub: 'See you in seminar.' };
  const next = tl.findIndex((x) => toMin(x.t) > m);
  const inMin = next >= 0 ? Math.ceil(toMin(tl[next].t) - m) : 0;
  return { mode: 'live', text: cur >= 0 ? `Now: ${tl[cur].title}` : 'Museum Day', sub: next >= 0 ? `Next: ${tl[next].title} · ${fmt12(tl[next].t)} (in ${inMin} min)` : '', cur, next };
}

/* ---------------------------------------------------------------- the app */
/* The name a phone suggests when a student adds the guide to the home screen.
   Streamlit Cloud's outer page is titled "... · Streamlit" and links a manifest named "Streamlit".
   The app frame has the same origin as that page, so the guide renames both while it is on screen:
   iPhones read the apple-mobile-web-app-title tag (then the title), Android Chrome reads the manifest. */
const HOME_NAME = 'FroSci';
function setHomeName(root, name) {
  let W = window;
  try { if (window.top !== window.self && window.top.document) W = window.top; } catch (e) { W = window; }
  const D = W.document;
  try { if (D.__amHome) D.__amHome.undo(); } catch (e) { /* the old frame is gone */ }
  try {
    const added = [];
    const meta = (n) => { let m = D.querySelector(`meta[name="${n}"]`); if (!m) { m = D.createElement('meta'); m.setAttribute('name', n); D.head.append(m); added.push(m); } m.setAttribute('content', name); };
    meta('apple-mobile-web-app-title');
    meta('application-name');
    const link = D.querySelector('link[rel="manifest"]');
    const oldHref = link ? link.getAttribute('href') : null;
    let blobUrl = null;
    if (link) {
      const page = W.location.href.split('#')[0];
      const icon = new URL('favicon_512.png', link.href).href;
      const man = { name, short_name: name, start_url: page, scope: W.location.origin + '/', display: 'standalone',
        theme_color: '#ffffff', background_color: '#ffffff', icons: [{ src: icon, type: 'image/png', sizes: '512x512' }] };
      blobUrl = W.URL.createObjectURL(new W.Blob([JSON.stringify(man)], { type: 'application/manifest+json' }));
      link.setAttribute('href', blobUrl);
    }
    const fix = () => { if (D.title !== name) D.title = name; };
    fix();
    const obs = new MutationObserver(() => { if (!root.isConnected) { state.undo(); return; } fix(); });
    obs.observe(D.head, { subtree: true, childList: true, characterData: true });
    // Leaving the guide (another page of the Seminar Kit) puts Streamlit's own name back.
    const state = { undo: () => {
      obs.disconnect();
      added.forEach((m) => m.remove());
      if (link && oldHref) link.setAttribute('href', oldHref);
      if (blobUrl) try { W.URL.revokeObjectURL(blobUrl); } catch (e) { /* ignore */ }
      if (D.__amHome === state) D.__amHome = null;
    } };
    D.__amHome = state;
  } catch (e) { /* the phone falls back to the page title */ }
}

function makeApp(root) {
  if (!document.getElementById('am-fonts')) document.head.append(el('link', { id: 'am-fonts', rel: 'stylesheet', href: FONTS }));
  setHomeName(root, HOME_NAME);
  const app = { root, data: null, tab: ['today', 'map', 'info'].includes(LS.get('am_tab', 'today')) ? LS.get('am_tab', 'today') : 'today', found: new Set(LS.get('am_found', [])), sheet: null,
    map: null, pendingQ: null, setTrigger: null, sig: {}, draft: '' };
  const am = el('div', { class: 'am' });
  root.append(am);
  app.am = am;
  // On Streamlit Community Cloud, a plain link (no ?embed=true) shows Streamlit's badge (or the owner's
  // "Manage app" button) in the bottom right corner, over our tab bar. Lift the bar above it.
  try {
    if (window.top !== window.self && /\.streamlit\.app$/.test(location.hostname) && !/[?&]embed=true/.test(location.search)) am.classList.add('badge-safe');
  } catch (e) { /* ignore */ }
  app.touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  // The phone view is the default everywhere; on a laptop it is a phone-width column.
  // A wide screen can switch to the wide view (remembered in this browser).
  app.wantWide = LS.get('am_wide', false);
  const vw = el('button', { class: 'vw', onclick: () => {
    app.wantWide = !app.wantWide; LS.set('am_wide', app.wantWide);
    applyMode(app); if (app.data) drawMain(app);
  } });
  am.append(vw);
  applyMode(app);
  let rz = null;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => {
    const was = app.am.classList.contains('wide'); applyMode(app);
    if (app.data && was !== app.am.classList.contains('wide')) drawMain(app);
  }, 150); });
  am.append(
    el('div', { class: 'am-sky' }),
    el('header', { class: 'am-top' }),
    el('nav', { class: 'am-tabs' }),
    el('main', { class: 'am-main' }),
    el('div', { class: 'am-sheet hidden' }),
    el('nav', { class: 'am-bottom' }),
  );
  app.send = (type, extra = {}) => app.setTrigger && app.setTrigger('ev', { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, type, ...extra });
  setInterval(() => tickLive(app), 15000);
  document.addEventListener('keydown', (e) => {
    if (!app.sheet) return;
    if (e.key === 'Escape') closeSheet(app);
    if (e.key === 'ArrowRight') stepSheet(app, 1);
    if (e.key === 'ArrowLeft') stepSheet(app, -1);
  });
  window.addEventListener('popstate', () => { if (app.sheet) closeSheet(app, true); });
  return app;
}

function applyMode(app) {
  const wide = !!app.wantWide && window.innerWidth >= 900;
  app.am.classList.toggle('wide', wide);
  app.am.classList.toggle('phone', !wide);
  const vw = app.am.querySelector('.vw');
  if (vw) vw.textContent = wide ? '▯ Phone view' : '⇔ Wide view';
}

const img = (app, f) => (f ? app.data.img + f : '');
const thumb = (app, f) => (f ? `${app.data.img}t/${f}` : '');   // 640 px versions for cards and lists

function update(app, data) {
  const first = !app.data;
  app.data = data;
  if (first) { drawTop(app); drawNav(app); drawMain(app); return; }
  // only the chat changes after the first draw
  const s = JSON.stringify(data.chat);
  if (app.sig.chat !== s) { app.sig.chat = s; if (app.tab === 'ask') drawChat(app); }
}

function setTab(app, id, opts = {}) {
  app.tab = id; LS.set('am_tab', id);
  drawNav(app); drawMain(app, opts);
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  const sc = app.root.closest('[data-testid="stMain"]'); if (sc) sc.scrollTop = 0;
}

/* ---------------------------------------------------------------- header and navigation */
function drawTop(app) {
  const top = app.am.querySelector('.am-top');
  top.innerHTML = '';
  top.append(
    el('div', { class: 'brand', onclick: () => setTab(app, 'today') }, el('span', { class: 'dot' }), el('b', {}, 'Museum Day'), el('small', {}, 'FroSci · AMNH')),
    el('div', { class: 'live' }, el('span', { class: 'pulse' }), el('span', { class: 'lt' }), el('span', { class: 'ls' })),
  );
  tickLive(app);
}
function tickLive(app) {
  if (!app.data) return;
  const s = status(app.data);
  const live = app.am.querySelector('.am-top .live');
  if (live) {
    live.className = `live ${s.mode}`;
    live.querySelector('.lt').textContent = s.text;
    live.querySelector('.ls').textContent = s.sub || '';
  }
  // highlight the timeline
  app.am.querySelectorAll('.tl-item').forEach((n) => {
    const i = Number(n.dataset.i);
    n.classList.toggle('now', s.mode === 'live' && s.cur === i);
    n.classList.toggle('next', (s.mode === 'live' || s.mode === 'soon') && s.next === i);
    n.classList.toggle('done', s.mode === 'after' || (s.mode === 'live' && toMin(app.data.timeline[i].end) <= nyNow().min));
  });
  const cd = app.am.querySelector('.countdown');
  if (cd) drawCountdown(app, cd);
}
function drawNav(app) {
  for (const sel of ['.am-tabs', '.am-bottom']) {
    const nav = app.am.querySelector(sel);
    nav.innerHTML = '';
    for (const t of TABS) {
      nav.append(el('button', { class: `tab ${app.tab === t.id ? 'on' : ''}`, onclick: () => setTab(app, t.id) },
        el('span', { class: 'ic' }, t.icon), el('span', { class: 'lb' }, t.label)));
    }
  }
}
function drawMain(app, opts = {}) {
  const main = app.am.querySelector('.am-main');
  main.innerHTML = '';
  main.className = `am-main view-${app.tab}`;
  const v = { today: viewToday, map: viewMap, ask: viewAsk, info: viewInfo }[app.tab] || viewToday;
  main.append(v(app, opts));
  if (app.tab === 'map') { app.planMarks = null; if (app.mapv === 'in' && app.data.plans) initPlan(app); else initMap(app); }
  if (app.tab === 'ask') drawChat(app);
  if (opts.part) {
    const n = main.querySelector(`[data-part="${opts.part}"]`);
    if (n) setTimeout(() => n.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }
  if (opts.y !== undefined) { window.scrollTo(0, opts.y); const sc = app.root.closest('[data-testid="stMain"]'); if (sc) sc.scrollTop = opts.sy || 0; }
  tickLive(app);
}

/* ---------------------------------------------------------------- Today */
function drawCountdown(app, box) {
  const d = app.data, s = status(d);
  const to = d.trip.countdown || d.timeline[0].t;
  const target = Date.parse(`${d.trip.date}T${to}:00-05:00`);
  let left = Math.max(0, target - Date.now());
  const days = Math.floor(left / 864e5); left -= days * 864e5;
  const hrs = Math.floor(left / 36e5); left -= hrs * 36e5;
  const mins = Math.floor(left / 6e4);
  box.innerHTML = '';
  if (target > Date.now()) {
    for (const [n, l] of [[days, 'days'], [hrs, 'hours'], [mins, 'min']]) box.append(el('div', { class: 'cd' }, el('b', {}, n), el('small', {}, l)));
    box.append(el('div', { class: 'cd-to' }, `until we go in at ${fmt12(to)} ${ampm(to)}`));
  } else {
    box.append(el('div', { class: 'cd wide' }, el('b', {}, s.mode === 'live' ? 'Today!' : '✓'), el('small', {}, s.mode === 'live' ? 'we are at the museum' : 'trip done')));
  }
}

function showA2hs(app) {
  const ua = navigator.userAgent || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const inApp = /Instagram|FBAN|FBAV|GSA\/|Line\/|Snapchat|LinkedInApp|GmailApp/.test(ua);
  const iosSteps = el('ol', {},
    el('li', {}, 'Tap the ', el('b', {}, 'Share'), ' button (the square with an arrow pointing up).'),
    el('li', {}, 'Scroll down and tap ', el('b', {}, 'Add to Home Screen'), '.'),
    el('li', {}, 'Keep the name ', el('b', {}, HOME_NAME), ' and tap ', el('b', {}, 'Add'), '.'));
  const androidSteps = el('ol', {},
    el('li', {}, 'Tap the menu ', el('b', {}, '⋮'), ' at the top right of Chrome.'),
    el('li', {}, 'Tap ', el('b', {}, 'Add to Home screen'), '.'),
    el('li', {}, 'Keep the name ', el('b', {}, HOME_NAME), ' and tap ', el('b', {}, 'Add'), '.'));
  const close = () => pop.remove();
  const pop = el('div', { class: 'a2hs-pop', onclick: (e) => { if (e.target === pop) close(); } },
    el('div', { class: 'a2hs-card' },
      el('button', { class: 'x', 'aria-label': 'Close', onclick: close }, '✕'),
      el('h3', {}, 'Museum Day on your home screen'),
      el('p', { class: 'muted' }, `The ${HOME_NAME} icon opens the guide tomorrow, even without this link.`),
      inApp ? el('p', { class: 'warn' }, ios ? 'First open this page in Safari: tap ••• or the compass icon, then “Open in Safari”.' : 'First open this page in Chrome: tap ⋮, then “Open in Chrome”.') : null,
      ios ? el('div', {}, el('h4', {}, 'iPhone (Safari)'), iosSteps)
        : android ? el('div', {}, el('h4', {}, 'Android (Chrome)'), androidSteps)
        : el('div', {}, el('h4', {}, 'iPhone (Safari)'), iosSteps, el('h4', {}, 'Android (Chrome)'), androidSteps),
      el('button', { class: 'btn primary wide', onclick: () => { LS.set('am_a2hs_hide', true); close(); const b = app.am.querySelector('.a2hs'); if (b) b.remove(); } }, 'Done')));
  app.am.append(pop);
}

function nextStop(app) {
  const d = app.data;
  return d.stops.find((s) => !app.found.has(s.id)) || d.stops[0];
}
function stopRow(app, s) {
  const found = app.found.has(s.id);
  return el('button', { class: `ts ${found ? 'found' : ''}`, 'data-id': s.id, onclick: (e) => { e.stopPropagation(); openSheet(app, s.id); } },
    el('span', { class: 'ts-ph', style: { backgroundImage: `url('${thumb(app, s.photos[0])}')` } }, el('b', {}, s.n)),
    el('span', { class: 'ts-tx' }, el('b', {}, s.title), el('small', {}, s.hook)),
    el('span', { class: 'ts-m' }, found ? '✓' : `${s.min} min`));
}

function viewToday(app) {
  const d = app.data;
  d.stops.forEach((s, k) => { s.n = k + 1; });
  const wrap = el('div', { class: 'today' });
  const cd = el('div', { class: 'countdown' });
  const n = app.found.size, tot = d.stops.length;
  const nx = nextStop(app);
  if (app.touch && !LS.get('am_a2hs_hide', false)) {
    wrap.append(el('div', { class: 'a2hs' },
      el('button', { class: 'a2hs-go', onclick: () => showA2hs(app) }, el('span', { class: 'ic' }, '📲'), 'Add Museum Day to your home screen'),
      el('button', { class: 'a2hs-x', 'aria-label': 'Hide', onclick: (e) => { LS.set('am_a2hs_hide', true); e.currentTarget.parentElement.remove(); } }, '✕')));
  }
  wrap.append(el('section', { class: 'hero', style: { backgroundImage: `url('${img(app, d.trip.hero)}')` } },
    el('div', { class: 'hero-in' },
      el('div', { class: 'kicker' }, 'Frontiers of Science · Field trip'),
      el('h1', {}, 'A day among stars, stones and a changing climate'),
      el('p', { class: 'sub' }, `${d.trip.day} · American Museum of Natural History`),
      cd,
      el('div', { class: 'cta' },
        el('button', { class: 'btn primary', onclick: () => setTab(app, 'map') }, 'How to get there'),
        el('button', { class: 'btn ghost', onclick: () => openSheet(app, nx.id) }, n ? `Next: stop ${nx.n} →` : 'Start at stop 1 →')))));
  drawCountdown(app, cd);

  // the day and the route in one timeline: each time block lists its stops, one per row
  const tl = el('ol', { class: 'timeline' });
  d.timeline.forEach((x, i) => {
    if (x.day_page === false) return;
    const part = x.go && x.go.startsWith('part:') ? d.parts.find((p) => p.id === x.go.slice(5)) : null;
    const one = x.go && x.go.startsWith('stop:') ? d.stops.find((s) => s.id === x.go.slice(5)) : null;
    const stops = part ? d.stops.filter((s) => s.part === part.id) : [];
    const label = part ? `${kindLabel(x.kind)} · ${part.floor === 'LL' ? 'Lower level' : `Floor ${part.floor}`}`
      : one ? `${kindLabel(x.kind)} · Stop ${one.n}` : kindLabel(x.kind);
    const done = one && app.found.has(one.id);
    const onCard = part ? null : () => (one ? openSheet(app, one.id) : go(app, x.go));
    tl.append(el('li', { class: `tl-item k-${x.kind} ${part ? 'has-stops' : ''}`, 'data-i': i, 'data-part': part ? part.id : null },
      el('div', { class: 'tl-time' }, el('b', {}, fmt12(x.t)), el('small', {}, ampm(x.t))),
      el('div', { class: 'tl-dot' }),
      el('div', { class: `tl-card ${part ? 'head' : ''}`, onclick: onCard },
        x.photo ? el('div', { class: 'tl-ph', style: { backgroundImage: `url('${thumb(app, x.photo)}')` } }) : el('div', { class: 'tl-ph icon' }, kindIcon(x.kind)),
        el('div', { class: 'tl-tx' }, el('div', { class: 'tl-k' }, label), el('h3', {}, x.title), el('p', {}, part ? part.intro : x.text)),
        part ? el('span', { class: 'chev' }) : el('span', { class: `chev ${done ? 'ok' : ''}` }, done ? '✓' : '›')),
      stops.length ? el('div', { class: 'tl-stops' }, stops.map((s) => stopRow(app, s))) : null));
  });
  wrap.append(el('section', { class: 'block' },
    el('div', { class: 'day-head' }, el('h2', { class: 'h2' }, 'The day'),
      el('button', { class: 'glass mini-prog', onclick: () => openSheet(app, nextStop(app).id) }, ring(n / tot), el('span', {}, `${n}/${tot} found`))),
    el('p', { class: 'muted lead' }, 'Follow the route one stop at a time, in order. Tap a stop for photos, what to look for and how it links to class.'),
    tl,
    el('p', { class: 'note' }, 'Can’t come at 9:45? Join us at 11:25 at the Full Moon wall, or at the 11:30 planetarium show.')));

  // units
  wrap.append(el('section', { class: 'block' },
    el('div', { class: 'glass units' }, el('b', {}, 'Look for your four units'),
      el('div', { class: 'uchips' }, Object.entries(d.units).map(([k, u]) => el('span', { class: 'uchip', style: { '--u': u.color } }, el('i', {}, k), u.name))),
      el('p', {}, 'Each stop is tagged with the unit it connects to.'))));

  // another day: short rows, not part of the route
  wrap.append(el('section', { class: 'block bonus-block' },
    el('h3', { class: 'h3' }, 'Another day: the dinosaurs'),
    el('p', { class: 'muted lead' }, 'Not on today’s route. The museum is open every day, 10 am to 5:30 pm: come back on your own.'),
    el('div', { class: 'tl-stops flat' }, d.bonus.map((b) => el('div', { class: 'ts bonus' },
      el('span', { class: 'ts-ph', style: b.photo ? { backgroundImage: `url('${thumb(app, b.photo)}')` } : null }, b.photo ? null : el('i', {}, '🦕')),
      el('span', { class: 'ts-tx' }, el('b', {}, b.title), el('small', {}, b.text)),
      el('span', { class: 'ts-m' }, b.floor === 'LL' ? 'Lower level' : `Floor ${b.floor}`))))));
  return wrap;
}
function ring(f) {
  const r = 26, c = 2 * Math.PI * r;
  return el('div', { class: 'ring', html: `<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="${r}" class="bg"/><circle cx="32" cy="32" r="${r}" class="fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}"/></svg><span>${Math.round(f * 100)}%</span>` });
}
const kindIcon = (k) => ({ meet: '⚑', explore: '✦', gather: '☾', show: '✺', walk: '➜', lunch: '🌮' }[k] || '•');
const kindLabel = (k) => ({ meet: 'Meet', explore: 'Explore', gather: 'Meeting point', show: 'Planetarium', walk: 'Walk', lunch: 'Lunch' }[k] || '');
function go(app, target) {
  if (!target) return;
  if (target === 'map') return setTab(app, 'map');
  if (target === 'lunch') return setTab(app, 'info');
  if (target.startsWith('part:')) return setTab(app, 'today', { part: target.slice(5) });
  if (target.startsWith('stop:')) openSheet(app, target.slice(5));
}

/* ---------------------------------------------------------------- Route */
function unitChips(app, units, small) {
  return el('span', { class: `uc ${small ? 'sm' : ''}` }, units.map((u) => el('i', { style: { '--u': app.data.units[u].color }, title: app.data.units[u].name }, small ? u : app.data.units[u].name)));
}
function floorChip(app, f) { return el('span', { class: `fl f-${f}` }, f === 'LL' ? 'Lower level' : `Floor ${f}`); }

/* ---------------------------------------------------------------- stop detail sheet */
function openSheet(app, id, replace) {
  const d = app.data;
  const i = d.stops.findIndex((s) => s.id === id);
  if (i < 0) return;
  if (!d.stops[i].n) d.stops.forEach((s, k) => { s.n = k + 1; });
  if (!app.sheet && !replace) { try { history.pushState({ amSheet: 1 }, ''); } catch (e) { /* ignore */ } }
  app.sheet = id;
  const s = d.stops[i];
  const box = app.am.querySelector('.am-sheet');
  box.classList.remove('hidden');
  box.innerHTML = '';
  const slides = el('div', { class: 'car' }, s.photos.map((p) => el('div', { class: 'slide' }, el('img', { src: img(app, p), alt: s.title, loading: 'lazy' }), creditTag(app, p))));
  const dots = el('div', { class: 'dots' }, s.photos.map((_, k) => el('i', { class: k ? '' : 'on' })));
  slides.addEventListener('scroll', () => {
    const k = Math.round(slides.scrollLeft / slides.clientWidth);
    dots.querySelectorAll('i').forEach((dd, j) => dd.classList.toggle('on', j === k));
  }, { passive: true });
  const found = app.found.has(s.id);
  const prev = d.stops[i - 1], next = d.stops[i + 1];
  const card = el('div', { class: 'sheet' },
    el('div', { class: 'sheet-media' }, slides, s.photos.length > 1 ? dots : null,
      el('button', { class: 'x', onclick: () => closeSheet(app), 'aria-label': 'Close' }, '✕'),
      el('span', { class: 'num' }, `${s.n} / ${d.stops.length}`)),
    el('div', { class: 'sheet-body' },
      el('div', { class: 'meta' }, floorChip(app, s.floor), el('span', { class: 'min' }, `about ${s.min} min`), unitChips(app, s.units)),
      el('h2', {}, s.title),
      el('p', { class: 'where' }, '📍 ', s.where),
      el('p', { class: 'hook' }, s.hook),
      el('div', { class: 'grid' },
        el('div', { class: 'box look' }, el('h5', {}, 'Look for'), el('ul', {}, s.look.map((t) => el('li', { onclick: (e) => e.currentTarget.classList.toggle('seen') }, t)))),
        el('div', { class: 'box facts' }, el('h5', {}, 'Did you know?'), el('ul', {}, s.facts.map((t) => el('li', {}, t))))),
      el('div', { class: 'box think', style: { '--u': d.units[s.units[0]].color } }, el('h5', {}, `Think like a scientist · ${d.units[s.units[0]].name}`), el('p', {}, s.think)),
      el('p', { class: 'nav' }, el('b', {}, 'Getting here: '), s.nav),
      el('div', { class: 'pn' },
        prev ? el('button', { class: 'pv', onclick: () => stepSheet(app, -1) }, el('small', {}, '← Previous'), prev.title) : el('span', {}),
        next ? el('button', { class: 'nx', onclick: () => stepSheet(app, 1) }, el('small', {}, 'Next stop →'), next.title) : el('span', {}))),
    el('div', { class: 'sheet-foot' },
      el('button', { class: `btn ${found ? 'done' : 'primary'}`, onclick: (e) => {
        if (app.found.has(s.id)) app.found.delete(s.id); else app.found.add(s.id);
        LS.set('am_found', [...app.found]);
        const on = app.found.has(s.id);
        e.currentTarget.className = `btn ${on ? 'done' : 'primary'}`;
        e.currentTarget.textContent = on ? '✓ Found it' : 'I found it';
        if (on) confetti(e.currentTarget);
      } }, found ? '✓ Found it' : 'I found it'),
      next ? el('button', { class: 'btn ghost', onclick: () => stepSheet(app, 1), 'aria-label': `Next stop: ${next.title}` }, 'Next stop →')
        : el('button', { class: 'btn ghost', onclick: () => closeSheet(app) }, 'Done')));
  box.append(card);
  box.onclick = (e) => { if (e.target === box) closeSheet(app); };
  box.scrollTop = 0;
}
function stepSheet(app, k) {
  const d = app.data, i = d.stops.findIndex((s) => s.id === app.sheet);
  const t = d.stops[i + k];
  if (t) openSheet(app, t.id, true);
}
function closeSheet(app, fromPop) {
  const box = app.am.querySelector('.am-sheet');
  box.classList.add('hidden'); box.innerHTML = '';
  const was = app.sheet; app.sheet = null;
  if (!fromPop) { try { if (history.state && history.state.amSheet) history.back(); } catch (e) { /* ignore */ } }
  if (app.tab === 'map' && was) refreshPlan(app);
  if (app.tab === 'today' && was) {
    const sc = app.root.closest('[data-testid="stMain"]');
    drawMain(app, { y: window.scrollY, sy: sc ? sc.scrollTop : 0 });
    const row = app.am.querySelector(`.ts[data-id="${was}"]`);
    if (row) { row.classList.add('flash'); if (row.getBoundingClientRect().top < 60 || row.getBoundingClientRect().bottom > window.innerHeight - 90) row.scrollIntoView({ block: 'center' }); }
  }
}
function creditTag(app, f) {
  const c = app.data.credits[f];
  if (!c) return el('span', { class: 'cr' }, 'Photo: E. Amini');
  return el('a', { class: 'cr', href: c.page, target: '_blank', rel: 'noopener' }, `Photo: ${c.artist || 'Wikimedia Commons'} · ${c.license}`);
}
function confetti(btn) {
  const r = btn.getBoundingClientRect();
  for (let k = 0; k < 18; k++) {
    const p = el('i', { class: 'conf', style: { left: `${r.left + r.width / 2}px`, top: `${r.top}px`, '--dx': `${(Math.random() - 0.5) * 220}px`, '--dy': `${-60 - Math.random() * 140}px`, '--c': ['#ffd27a', '#6ec6ff', '#7ee2a8', '#b388ff', '#ffb366'][k % 5] } });
    document.body.append(p); setTimeout(() => p.remove(), 1100);
  }
}

/* ---------------------------------------------------------------- Map */
const PART_COL = { universe: '#b388ff', cosmos: '#6ec6ff', earth: '#7ee2a8', ocean: '#4fd1c5', show: '#ffd27a', life: '#ffb366' };
function viewMap(app) {
  const mv = LS.get('am_mapv', 'in') === 'out' ? 'out' : 'in';
  app.mapv = mv;
  const wrap = el('div', { class: 'mapv' });
  const pick = (v) => { if (v === app.mapv) return; LS.set('am_mapv', v); drawMain(app); };
  wrap.append(el('div', { class: 'seg' },
    el('button', { class: mv === 'in' ? 'on' : '', onclick: () => pick('in') }, 'Inside the museum'),
    el('button', { class: mv === 'out' ? 'on' : '', onclick: () => pick('out') }, 'Getting there & lunch')));
  wrap.append(mv === 'in' && app.data.plans ? viewPlan(app) : viewStreets(app));
  return wrap;
}

function viewStreets(app) {
  const d = app.data, P = d.places;
  const g = (o) => `${o.lat},${o.lng}`;
  const wrap = el('div', { class: 'streets' });
  wrap.append(el('div', { class: 'map-head' }, el('h2', { class: 'h2' }, 'Getting there'),
    el('p', { class: 'muted' }, 'Meet at 9:45 at the Rose Center entrance on West 81st Street. At 12:30 we gather at the Gilder Center doors on Columbus Avenue, one block from lunch.')));
  wrap.append(el('div', { class: 'mapbox glass' }, el('div', { id: 'am-map' }),
    el('div', { class: 'legend' },
      el('span', {}, el('i', { class: 'pin p1' }, '1'), 'Meet 9:45'),
      el('span', {}, el('i', { class: 'pin p3' }, '2'), 'Gather 12:30'),
      el('span', {}, el('i', { class: 'pin p2' }, '3'), 'Tacombi 12:45'),
      el('span', {}, el('i', { class: 'pin sub' }, 'B C'), '81 St station'),
      el('span', {}, el('i', { class: 'walkline' }), 'Walk to lunch'))));
  wrap.append(el('div', { class: 'go-btns' },
    el('a', { class: 'btn primary', target: '_blank', rel: 'noopener', href: `https://www.google.com/maps/dir/?api=1&destination=${g(P.meet)}&travelmode=transit` }, 'Directions from where I am'),
    el('a', { class: 'btn ghost', target: '_blank', rel: 'noopener', href: `https://maps.apple.com/?daddr=${g(P.meet)}&dirflg=r` }, 'Apple Maps'),
    el('a', { class: 'btn ghost', target: '_blank', rel: 'noopener', href: `https://www.google.com/maps/dir/?api=1&origin=${g(P.gather)}&destination=${g(P.lunch)}&travelmode=walking` }, 'Walk to lunch')));
  wrap.append(el('div', { class: 'dir-grid' }, d.directions.map((r) => el('div', { class: `glass dir ${r.best ? 'best' : ''}` },
    r.best ? el('span', { class: 'badge' }, 'Recommended') : null,
    el('h3', {}, r.title), el('ol', {}, r.steps.map((s) => el('li', {}, s))), el('p', { class: 'muted' }, r.time)))));
  return wrap;
}

/* Inside the museum: our own simplified floor plans (tag/amnh_plans.py) with the route on top. */
function defaultFloor(app) {
  const n = nextStop(app), V = app.data.plans.floors;
  if (!n || app.found.has(n.id)) return V[V.length - 1].id;
  const v = V.find((f) => f.areas.some((a) => a.stops.includes(n.id)));
  return (v || V[0]).id;
}
function viewPlan(app) {
  const d = app.data, PL = d.plans;
  if (!app.floor) app.floor = defaultFloor(app);
  const F = PL.floors.find((x) => x.id === app.floor) || PL.floors[0];
  d.stops.forEach((s, k) => { if (!s.n) s.n = k + 1; });
  const byId = Object.fromEntries(d.stops.map((s) => [s.id, s]));
  const wrap = el('div', { class: 'planv' });
  wrap.append(el('div', { class: 'map-head' }, el('h2', { class: 'h2' }, 'Our route inside'),
    el('p', { class: 'muted' }, 'One number per hall, in the order we walk. Tap a number to see what to find there; pinch to zoom.')));
  wrap.append(el('div', { class: 'fl-tabs' }, PL.floors.map((x) => el('button', {
    class: `flt f-${x.id} ${x.id === F.id ? 'on' : ''}`, onclick: () => { if (app.floor !== x.id) { app.floor = x.id; drawMain(app); } } },
    el('b', {}, x.label), el('small', {}, x.range)))));
  wrap.append(el('div', { class: 'mapbox glass plan' }, el('div', { id: 'am-plan' }),
    el('button', { class: 'pl-fit', onclick: () => app.planFit && app.planFit() }, '⤢ Whole floor')));
  wrap.append(el('div', { class: 'pl-strip' }, F.areas.map((a) => {
    const first = byId[a.stops[0]];
    const done = a.stops.every((id) => app.found.has(id));
    return el('button', { class: `pl-chip ${done ? 'done' : ''}`, 'data-area': a.n, style: { '--c': PART_COL[first && first.part] || '#fff' },
      onclick: () => { if (app.planArea) app.planArea(a.n); } },
      el('b', {}, a.n), el('span', {}, a.name));
  })));
  const parts = [...new Set(F.route.map((r) => r.part))];
  wrap.append(el('div', { class: 'pl-legend' },
    parts.map((k) => { const pt = d.parts.find((x) => x.id === k); return pt ? el('span', {}, el('i', { style: { background: PART_COL[k] } }), `${pt.when.split(' to ')[0]} ${pt.title}`) : null; }),
    el('span', {}, el('i', { class: 'k-meet' }, '★'), 'Meeting point'),
    el('span', {}, el('i', { class: 'k-stairs' }, '⇅'), 'Stairs, ramp or elevator')));
  wrap.append(el('p', { class: 'note' }, 'A simple plan drawn for this guide from the museum’s own map; spots inside a hall are approximate. ',
    el('a', { href: PL.source, target: '_blank', rel: 'noopener' }, 'Official museum map (PDF)'), '.'));
  return wrap;
}

/* Leaflet can swallow touch taps on markers, so a short tap also counts (and a click, once). */
function onTap(mk, fn) {
  let sx = 0, sy = 0, last = 0;
  const go = () => { const t = Date.now(); if (t - last > 600) { last = t; fn(); } };
  mk.on('click', go);
  const attach = () => {
    const e = mk.getElement && mk.getElement();
    if (!e || e.__amTap) return;
    e.__amTap = true;
    e.addEventListener('pointerdown', (ev) => { sx = ev.clientX; sy = ev.clientY; });
    // the browser's own click follows a tap and would close a popup at once, so act just after it
    e.addEventListener('pointerup', (ev) => { if (ev.pointerType !== 'mouse' && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 12) { ev.preventDefault(); setTimeout(go, 320); } });
  };
  attach();
  mk.on('add', attach);
}
const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
function planSvg(PL, F) {
  const W = 1360, H = 1530, B = PL.building;
  let s = '<defs><pattern id="pl-dots" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.4" fill="rgba(255,255,255,.07)"/></pattern></defs>';
  s += `<rect x="0" y="0" width="${W}" height="${H}" fill="url(#pl-dots)"/>`;
  s += `<rect x="${B.x}" y="${B.y}" width="${B.w}" height="${B.h}" rx="44" fill="rgba(255,255,255,.035)" stroke="rgba(255,255,255,.16)" stroke-width="3"/>`;
  for (const st of PL.streets) {
    s += `<text x="${st.x}" y="${st.y}" transform="rotate(${st.rot} ${st.x} ${st.y})" text-anchor="middle" dominant-baseline="middle" font-family="Inter, system-ui, sans-serif" font-size="30" font-weight="600" letter-spacing="3" fill="rgba(167,177,216,.75)">${esc(st.name.toUpperCase())}</text>`;
  }
  for (const h of F.halls) {
    const c = h.part ? PART_COL[h.part] : null;
    const fill = c ? hexA(c, h.ring ? 0.05 : 0.17) : 'rgba(255,255,255,.05)';
    const stroke = c ? hexA(c, 0.7) : 'rgba(255,255,255,.18)';
    if (h.r) {
      s += `<circle cx="${h.cx}" cy="${h.cy}" r="${h.r}" fill="${fill}" stroke="${stroke}" stroke-width="${h.ring ? 10 : 4}"${h.ring ? ' stroke-dasharray="4 14" stroke-linecap="round"' : ''}/>`;
    } else {
      s += `<rect x="${h.x}" y="${h.y}" width="${h.w}" height="${h.h}" rx="${Math.min(22, h.h / 3)}" fill="${fill}" stroke="${stroke}" stroke-width="${c ? 4 : 2.5}"/>`;
    }
  }
  return s;
}

function initPlan(app) {
  const d = app.data, PL = d.plans;
  const F = PL.floors.find((x) => x.id === app.floor) || PL.floors[0];
  loadLeaflet().then((L) => {
    const box = app.am.querySelector('#am-plan');
    if (!box) return;
    const W = 1360, H = 1530, ll = (p) => [-p[1], p[0]];
    const map = L.map(box, { crs: L.CRS.Simple, minZoom: -3, maxZoom: 1.5, zoomSnap: 0.125, zoomDelta: 0.5, attributionControl: false, zoomControl: false,
      scrollWheelZoom: false, maxBounds: [[-H - 150, -150], [150, W + 150]], maxBoundsViscosity: 0.9 });
    const all = F.fit ? [[F.fit[0], F.fit[1]], [F.fit[2], F.fit[3]]] : [...F.areas.map((p) => [p.x, p.y]), ...F.route.flatMap((r) => r.pts)];
    const fit = () => map.fitBounds(L.latLngBounds(all.map(ll)), { padding: [6, 6] });
    fit();
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = planSvg(PL, F);
    L.svgOverlay(svg, [[-H, 0], [0, W]], { interactive: false }).addTo(map);
    if (!app.touch) L.control.zoom({ position: 'bottomright' }).addTo(map);   // phones pinch
    const quiet = { interactive: false, keyboard: false };
    for (const h of F.halls) {
      if (!h.name) continue;
      const x = h.lx ?? (h.r ? h.cx : h.x + h.w / 2), y = h.ly ?? (h.r ? h.cy : h.y + h.h / 2);
      L.marker(ll([x, y]), { ...quiet, icon: L.divIcon({ className: `pl-lab ${h.part ? 'on' : 'faint'} ${h.la === 'l' ? 'la-l' : ''}`, html: `<span>${esc(h.name).replace(/\n/g, '<br>')}</span>`, iconSize: [0, 0] }) }).addTo(map);
    }
    for (const seg of F.route) {
      const c = PART_COL[seg.part] || '#fff', pts = seg.pts.map(ll);
      L.polyline(pts, { ...quiet, color: '#050817', weight: 11, opacity: 0.6, lineCap: 'round', lineJoin: 'round' }).addTo(map);
      L.polyline(pts, { ...quiet, color: c, weight: 6, opacity: 1, lineCap: 'round', lineJoin: 'round' }).addTo(map);
      L.polyline(pts, { ...quiet, color: '#ffffff', weight: 2.5, opacity: 0.95, dashArray: '1 16', lineCap: 'round', className: 'pl-flow' }).addTo(map);
      for (let i = 0; i < seg.pts.length - 1; i++) {
        const a = seg.pts[i], b = seg.pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 75) continue;
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
        L.marker(ll([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), { ...quiet, icon: L.divIcon({ className: 'pl-arr',
          html: `<i style="transform:rotate(${ang}deg);background:${c}"></i>`, iconSize: [18, 18], iconAnchor: [9, 9] }) }).addTo(map);
      }
    }
    for (const m of F.marks) {
      const ic = { meet: '★', up: '↑', down: '↓', door: '▭', sub: 'BC' }[m.kind] || '•';
      const mk0 = L.marker(ll([m.x, m.y]), { title: m.title || m.label || '', icon: L.divIcon({ className: '', html: `<div class="pl-mark k-${m.kind} s-${m.side || 'r'}"><i>${m.kind === 'meet' && m.label ? `★ ${esc(m.label)}` : ic}</i>${m.label && m.kind !== 'meet' ? `<span>${esc(m.label)}</span>` : ''}</div>`,
        iconSize: [24, 24], iconAnchor: [12, 12] }) }).addTo(map).bindPopup(esc(m.text || m.label));
      onTap(mk0, () => mk0.openPopup());
    }
    const byId = Object.fromEntries(d.stops.map((s) => [s.id, s]));
    app.planMarks = {};
    const openArea = (a) => {
      const ss = a.stops.map((id) => byId[id]).filter(Boolean);
      const mk = app.planMarks[a.n];
      if (ss.length === 1) { openSheet(app, ss[0].id); return; }
      const card = el('div', { class: 'pl-pop' }, el('div', { class: 'pp-h' }, el('b', {}, `${a.n} · ${a.name}`), el('small', {}, a.time)),
        ss.map((s) => el('button', { class: `pp-row ${app.found.has(s.id) ? 'done' : ''}`, onclick: (e) => { e.stopPropagation(); map.closePopup(); openSheet(app, s.id); } },
          el('i', { style: { background: PART_COL[s.part] || '#fff' } }, s.n), el('span', {}, s.title), el('em', {}, app.found.has(s.id) ? '✓' : '›'))));
      L.popup({ className: 'pl-popup', closeButton: true, autoPanPadding: [20, 20], maxWidth: 280, minWidth: 220 })
        .setLatLng(mk.getLatLng()).setContent(card).openOn(map);
    };
    for (const a of F.areas) {
      const first = byId[a.stops[0]];
      const mk = L.marker(ll([a.x, a.y]), { riseOnHover: true, icon: L.divIcon({ className: '',
        html: `<div class="pl-stop" style="--c:${PART_COL[first && first.part] || '#fff'}">${a.n}${a.cap ? `<span class="pl-cap ${a.capSide || ''}">${esc(a.cap)}</span>` : ''}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] }) }).addTo(map);
      onTap(mk, () => openArea(a));
      app.planMarks[a.n] = mk;
    }
    app.planArea = (n) => { const a = F.areas.find((q) => q.n === n); if (!a) return; map.setView(ll([a.x, a.y]), Math.max(map.getZoom(), app.planZ + 0.75), { animate: true }); setTimeout(() => openArea(a), 280); };
    app.planFit = fit;
    fit();
    const labels = () => box.classList.toggle('zin', map.getZoom() >= Math.min(app.planZ + 0.5, -1.3));
    map.on('zoomend', labels);
    app.plan = map;
    refreshPlan(app);
    setTimeout(() => { map.invalidateSize(); fit(); app.planZ = map.getZoom(); labels(); }, 200);
    app.planZ = map.getZoom(); labels();
  }).catch(() => {
    const box = app.am.querySelector('#am-plan');
    if (box) box.innerHTML = '<div class="maperr">The floor plan could not load here. Use the official museum map below.</div>';
  });
}
function refreshPlan(app) {
  if (!app.planMarks || !app.data.plans) return;
  const n = nextStop(app);
  const F = app.data.plans.floors.find((x) => x.id === app.floor);
  if (!F) return;
  for (const a of F.areas) {
    const mk = app.planMarks[a.n];
    const e = mk && mk.getElement && mk.getElement(); const dv = e && e.querySelector('.pl-stop');
    const done = a.stops.every((id) => app.found.has(id));
    if (dv) {
      dv.classList.toggle('done', done);
      dv.classList.toggle('next', !!n && !app.found.has(n.id) && a.stops.includes(n.id));
    }
    const chip = app.am.querySelector(`.pl-chip[data-area="${a.n}"]`);
    if (chip) chip.classList.toggle('done', done);
  }
}

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (window.__amLeaflet) return window.__amLeaflet;
  document.head.append(el('link', { rel: 'stylesheet', href: LEAFLET_CSS }));
  window.__amLeaflet = new Promise((res, rej) => {
    const s = el('script', { src: LEAFLET_JS }); s.onload = () => res(window.L); s.onerror = rej; document.head.append(s);
  });
  return window.__amLeaflet;
}
function initMap(app) {
  const d = app.data, P = d.places;
  loadLeaflet().then((L) => {
    const box = app.am.querySelector('#am-map');
    if (!box) return;
    const map = L.map(box, { zoomControl: true, scrollWheelZoom: false, attributionControl: true, zoomSnap: 0.25, zoomDelta: 0.5 }).setView([40.7822, -73.9752], 16);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors' }).addTo(map);
    const pin = (o, cls, txt) => L.marker([o.lat, o.lng], { icon: L.divIcon({ className: '', html: `<div class="pin ${cls}"><span>${txt}</span></div>`, iconSize: [34, 34], iconAnchor: [17, 34] }) }).addTo(map).bindPopup(`<b>${esc(o.label)}</b>`);
    L.polyline(d.walk, { color: '#ffd27a', weight: 6, opacity: 0.95, dashArray: '2 12', lineCap: 'round' }).addTo(map);
    L.polyline(d.walk, { color: '#1b2350', weight: 10, opacity: 0.25 }).addTo(map);
    pin(P.subway81, 'sub', 'B C');
    pin(P.lunch, 'p2', '3');
    pin(P.gather, 'p3', '2');
    pin(P.meet, 'p1', '1');
    const fitAll = () => map.fitBounds(L.latLngBounds([P.meet, P.gather, P.lunch, P.subway81].map((o) => [o.lat, o.lng])), { padding: [16, 16] });
    fitAll();
    L.circle([P.museum.lat, P.museum.lng], { radius: 140, color: '#6ec6ff', weight: 1, fillOpacity: 0.08 }).addTo(map);
    const loc = L.control({ position: 'topright' });
    loc.onAdd = () => {
      const b = el('button', { class: 'locate', title: 'Show where I am' }, '◎ Me');
      b.onclick = (e) => {
        e.stopPropagation();
        if (!navigator.geolocation) return;
        b.textContent = '…';
        navigator.geolocation.getCurrentPosition((p) => {
          const ll = [p.coords.latitude, p.coords.longitude];
          if (app.me) app.me.remove();
          app.me = L.circleMarker(ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#3b82f6', fillOpacity: 1 }).addTo(map);
          map.fitBounds(L.latLngBounds([ll, [P.meet.lat, P.meet.lng]]).pad(0.3));
          b.textContent = '◎ Me';
        }, () => { b.textContent = 'No GPS here'; setTimeout(() => { b.textContent = '◎ Me'; }, 2500); }, { enableHighAccuracy: true, timeout: 8000 });
      };
      return b;
    };
    loc.addTo(map);
    app.map = map;
    setTimeout(() => { map.invalidateSize(); fitAll(); }, 200);
  }).catch(() => {
    const box = app.am.querySelector('#am-map');
    if (box) box.innerHTML = '<div class="maperr">The map could not load here. Use the buttons below to open Google or Apple Maps.</div>';
  });
}

/* ---------------------------------------------------------------- Ask the AI guide */
function viewAsk(app) {
  const d = app.data;
  const wrap = el('div', { class: 'ask' });
  wrap.append(el('div', { class: 'ask-head' },
    el('div', { class: 'bot' }, '✧'),
    el('div', {}, el('h2', { class: 'h2' }, 'Ask the AI guide'),
      el('p', { class: 'muted' }, d.chat.enabled ? 'Questions about an exhibit, the science behind it, or the plan for the day. Answers are short; check the signs too.' : 'The AI guide is not switched on yet. Ask a question and you will get the guide’s best matching stops.'))));
  wrap.append(el('div', { class: 'msgs' }));
  const sug = ['What should I not miss in the Hall of the Universe?', 'How do scientists know a meteorite is 4.5 billion years old?', 'Explain the Cosmic Pathway in one minute.', 'How do ice cores show past CO₂?', 'Where do we meet for the planetarium?', 'Is there a vegetarian option at lunch?'];
  wrap.append(el('div', { class: 'sugs' }, sug.map((q) => el('button', { class: 'sug', onclick: () => ask(app, q) }, q))));
  const ta = el('textarea', { rows: 1, placeholder: 'Type your question…', maxlength: 500 });
  ta.value = app.draft || ''; app.draft = '';
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = `${Math.min(140, ta.scrollHeight)}px`; });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendBtn.click(); } });
  const sendBtn = el('button', { class: 'send', 'aria-label': 'Send', onclick: () => { const q = ta.value.trim(); if (q) { ask(app, q); ta.value = ''; ta.style.height = 'auto'; } } }, '➤');
  wrap.append(el('div', { class: 'composer' }, ta, sendBtn));
  ta.addEventListener('focus', () => app.am.classList.add('typing'));
  ta.addEventListener('blur', () => setTimeout(() => app.am.classList.remove('typing'), 150));
  if (!app.touch || ta.value) setTimeout(() => ta.focus({ preventScroll: true }), 50);
  return wrap;
}
function ask(app, q) {
  if (app.pendingQ) return;
  app.pendingQ = q;
  app.pendingSeq = app.data.chat.seq;
  app.send('ask', { q, stop: app.askStop || null });
  app.askStop = null;
  drawChat(app);
}
function drawChat(app) {
  const box = app.am.querySelector('.ask .msgs');
  if (!box) return;
  const chat = app.data.chat;
  const msgs = [...chat.messages];
  // the question we just sent shows at once; it is settled when the server has it
  if (app.pendingQ && chat.seq > app.pendingSeq) app.pendingQ = null;
  if (app.pendingQ) msgs.push({ role: 'user', text: app.pendingQ });
  box.innerHTML = '';
  box.append(el('div', { class: 'msg ai' }, el('div', { class: 'bub' }, 'Hi! I’m your museum guide. Ask me about any stop, the science behind it, or how it connects to Mind and Brain, Physics and Peace, Molecules and Life, or Climate and Us.')));
  for (const m of msgs) {
    const b = el('div', { class: 'bub' });
    if (m.role === 'ai') b.innerHTML = mdLite(m.text); else b.textContent = m.text;
    const row = el('div', { class: `msg ${m.role} ${m.error ? 'err' : ''}` }, b);
    if (m.stops && m.stops.length) row.append(el('div', { class: 'msg-stops' }, m.stops.map((id) => {
      const s = app.data.stops.find((x) => x.id === id); return s ? el('button', { class: 'mstop', onclick: () => openSheet(app, id) }, s.title) : null;
    })));
    box.append(row);
  }
  if (app.pendingQ) box.append(el('div', { class: 'msg ai' }, el('div', { class: 'bub typing' }, el('i', {}), el('i', {}), el('i', {}))));
  const sugs = app.am.querySelector('.ask .sugs');
  if (sugs) sugs.classList.toggle('hidden', msgs.length > 0);
  requestAnimationFrame(() => { const last = box.lastElementChild; if (last) last.scrollIntoView({ block: 'end', behavior: 'smooth' }); });
}
function mdLite(t) {
  let h = esc(t);
  h = h.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)\*(\S.+?)\*(?=\s|$|[.,!?])/g, '$1<i>$2</i>');
  h = h.split(/\n{2,}/).map((p) => {
    if (/^\s*[-•*] /m.test(p)) return `<ul>${p.split('\n').filter((l) => l.trim()).map((l) => `<li>${l.replace(/^\s*[-•*] /, '')}</li>`).join('')}</ul>`;
    return `<p>${p.replace(/\n/g, '<br>')}</p>`;
  }).join('');
  return h;
}

/* ---------------------------------------------------------------- Lunch and info */
function viewInfo(app) {
  const d = app.data, L = d.lunch;
  const wrap = el('div', { class: 'info' });
  wrap.append(el('section', { class: 'lunch glass' },
    el('div', { class: 'lunch-top' }, el('div', { class: 'taco' }, '🌮'),
      el('div', {}, el('div', { class: 'kicker' }, `${fmt12(L.time)} pm · lunch together`), el('h2', {}, L.name), el('p', { class: 'muted' }, L.address))),
    el('ul', { class: 'menu' }, L.menu.map((m) => el('li', {}, el('b', {}, m.item), el('span', {}, m.note)))),
    L.note ? el('p', { class: 'note' }, L.note) : null,
    el('a', { class: 'btn primary', target: '_blank', rel: 'noopener', href: `https://www.google.com/maps/dir/?api=1&origin=${d.places.gather.lat},${d.places.gather.lng}&destination=${d.places.lunch.lat},${d.places.lunch.lng}&travelmode=walking` }, 'Walking directions from the Gilder Center')));
  wrap.append(el('section', { class: 'glass rules' }, el('h3', {}, 'Good to know'), el('ul', {}, d.rules.map((r) => el('li', {}, r)))));
  wrap.append(el('section', { class: 'glass units-info' }, el('h3', {}, 'How the museum connects to our units'),
    el('div', { class: 'ugrid' }, Object.entries(d.units).map(([k, u]) => {
      const list = d.stops.filter((s) => s.units.includes(k));
      return el('div', { class: 'ubox', style: { '--u': u.color } }, el('b', {}, u.name), el('small', {}, `${list.length} stops`),
        el('div', { class: 'ulinks' }, list.map((s) => el('button', { onclick: () => openSheet(app, s.id) }, s.title))));
    }))));
  const cr = el('ul', { class: 'credits' }, Object.entries(d.credits).map(([f, c]) => el('li', {},
    el('a', { href: c.page, target: '_blank', rel: 'noopener' }, c.title.replace(/^File:/, '')), ` · ${c.artist || 'Unknown'} · ${c.license}`)));
  wrap.append(el('section', { class: 'glass credits-sec' }, el('h3', {}, 'Photo credits'), el('p', { class: 'muted' }, d.own_credit),
    el('p', { class: 'muted' }, 'Other photos from Wikimedia Commons, used under their licenses:'), cr,
    el('p', { class: 'muted' }, 'Facts from amnh.org and the signs in the halls. Map © OpenStreetMap contributors.')));
  return wrap;
}

/* ---------------------------------------------------------------- entry point */
export default function (component) {
  const { data, setTriggerValue, parentElement } = component;
  let app = parentElement.__am;
  if (!app) { app = makeApp(parentElement); parentElement.__am = app; }
  app.setTrigger = setTriggerValue;
  if (data) update(app, data);
}
