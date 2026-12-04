/* Museum Day: the FroSci guide to the American Museum of Natural History (spring 2027 version).

   Map first. Two maps of our own (Part 1, the Rose Center until the end of the Cosmic Pathway; Part 2, the halls),
   one number per hall, the route drawn in order. Tap a number: a few spots to swipe through (a photo and one line
   each) and an "I'm done with this hall" button that says where to go next. A short schedule sits above the map; the
   Lunch & info tab holds lunch, the street map and the way to the museum.
   Python sends the content once (tag/amnh_content.py, tag/amnh_plans.py); everything else runs here.
   The fall 2026 version of this file (timeline, one card per stop) is in git history.
*/

const FONTS = 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600;700&display=swap';
const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const LEAFLET_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
const TABS = [
  { id: 'map', label: 'Map', icon: '⌖' },
  { id: 'prof', label: 'Find', icon: '', svg: 'person' },        // the label becomes "Find Dr. Amini" (CONTACT name)
  { id: 'info', label: 'Lunch & info', icon: '☰' },
];
// meeting points Prof can share as his spot (by the map mark that shows them), and where they fall in our order of halls
const MARK_ORDER = { '9:45': 0.5, '10:55': 1.9, '1:00': 10.5 };
// a plain line icon (a map pin with a person) for the Find tab, the strip, his pin and the last step
const ICON_PERSON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="8.3" r="2.3"/><path d="M8.4 13.6a4.2 4.2 0 0 1 7.2 0"/></svg>';
const DONE_KEY = 'am_done_2027';      // which halls this phone marked "done"
// colour by floor (Erfan, Dec 4, 2026): every hall, chip and stretch of path takes the colour of its floor
const FLOOR_COL = { LL: '#9a7cff', 1: '#ff9f43', 2: '#3fa9f5' };
const FLOOR_TAG = { LL: 'LL', 1: 'F1', 2: 'F2' };
const FLOOR_ORDER = ['LL', '1', '2'];
const hallCol = (h) => FLOOR_COL[h && h.floor] || '#ffd27a';
const partCol = (app, part) => hallCol(app.data.halls.find((h) => h.color === part));   // a part of the route: the floor of its halls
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
      else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) e.style.setProperty(sk, sv); else e.style[sk] = sv; } }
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
  if (!trip) return { mode: 'plan', text: d.trip.day, sub: `Meet ${fmt12(tl[0].t)} am at the 81st Street entrance` };
  const dd = daysBetween(now.date, trip);
  if (dd > 1) return { mode: 'before', text: `Field visit in ${dd} days`, sub: `Meet at ${fmt12(tl[0].t)} am, 81st Street entrance` };
  if (dd === 1) return { mode: 'before', text: 'Field visit tomorrow', sub: `Meet at ${fmt12(tl[0].t)} am, 81st Street entrance` };
  if (dd < 0) return { mode: 'after', text: 'Thanks for a great field visit', sub: 'Come back anytime: the halls are open daily.' };
  const m = now.min;
  const first = toMin(tl[0].t);
  if (m < first) {
    const left = Math.ceil(first - m);
    return { mode: 'soon', text: `Meet in ${left >= 60 ? `${Math.floor(left / 60)} h ${left % 60} min` : `${left} min`}`, sub: tl[0].title, cur: -1, next: 0 };
  }
  let cur = -1;
  tl.forEach((x, i) => { if (m >= toMin(x.t) && m < toMin(x.end)) cur = i; });
  if (cur < 0 && m >= toMin(tl[tl.length - 1].end)) return { mode: 'after', text: 'Thanks for a great field visit', sub: 'See you in seminar.' };
  const next = tl.findIndex((x) => toMin(x.t) > m);
  const inMin = next >= 0 ? Math.ceil(toMin(tl[next].t) - m) : 0;
  return { mode: 'live', text: cur >= 0 ? `Now: ${tl[cur].title}` : 'Field visit', sub: next >= 0 ? `Next: ${tl[next].title} · ${fmt12(tl[next].t)} (in ${inMin} min)` : '', cur, next };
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
  const saved = LS.get('am_tab', 'map');
  const app = { root, data: null, tab: TABS.some((t) => t.id === saved) ? saved : 'map', done: new Set(LS.get(DONE_KEY, [])),
    sheet: null, part: null, map: null, plan: null, planMarks: null };
  const am = el('div', { class: 'am' });
  root.append(am);
  app.am = am;
  // On Streamlit Community Cloud, a plain link (no ?embed=true) shows Streamlit's badge (or the owner's
  // "Manage app" button) in the bottom right corner, over our tab bar. Lift the bar above it.
  try {
    if (window.top !== window.self && /\.streamlit\.app$/.test(location.hostname) && !/[?&]embed=true/.test(location.search)) am.classList.add('badge-safe');
  } catch (e) { /* ignore */ }
  app.touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  // Phone or desktop, by the device (Erfan, Dec 4, 2026): a phone always gets the phone version, even turned
  // sideways; a laptop, desktop or a tablet held wide gets the desktop version.
  applyMode(app);
  let rz = null;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => {
    const was = app.am.classList.contains('wide'); applyMode(app);
    if (app.data && was !== app.am.classList.contains('wide')) drawMain(app);
  }, 150); });
  am.append(
    el('div', { class: 'am-sky' }),
    el('header', { class: 'am-top' }),
    el('main', { class: 'am-main' }),
    el('div', { class: 'am-sheet hidden' }),
    el('nav', { class: 'am-bottom' }),
  );
  setInterval(() => { tickLive(app); refreshAgo(app); }, 15000);
  document.addEventListener('keydown', (e) => { if (app.sheet && e.key === 'Escape') closeSheet(app); });
  window.addEventListener('popstate', () => { if (app.sheet) closeSheet(app, true); });
  return app;
}

function isPhone() {
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const short = Math.min(screen.width || 9999, screen.height || 9999);
  return (coarse && short < 600) || window.innerWidth < 900;
}
function applyMode(app) {
  const wide = !isPhone();
  app.am.classList.toggle('wide', wide);
  app.am.classList.toggle('phone', !wide);
}

const img = (app, f) => (f ? app.data.img + f : '');
const floorName = (f) => (f === 'LL' ? 'Lower level' : `Floor ${f}`);

function update(app, data) {
  const first = !app.data;
  const before = app.data ? JSON.stringify(app.data.where || null) : null;
  app.data = data;
  if (first) { drawTop(app); drawNav(app); drawMain(app); return; }
  if (JSON.stringify(data.where || null) !== before) refreshWhere(app); else refreshAgo(app);
  handleAck(app);
}

function setTab(app, id) {
  app.tab = id; LS.set('am_tab', id);
  drawNav(app); drawMain(app);
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  const sc = app.root.closest('[data-testid="stMain"]'); if (sc) sc.scrollTop = 0;
}

/* ---------------------------------------------------------------- header and navigation */
function drawTop(app) {
  const top = app.am.querySelector('.am-top');
  top.innerHTML = '';
  const T = app.data.trip;
  top.append(
    el('div', { class: 'brand', onclick: () => setTab(app, 'map') }, el('span', { class: 'dot' }),
      el('div', { class: 'bt' }, el('h1', {}, T.title), el('small', {}, [T.place, T.when].filter(Boolean).join(' · ')))),
    el('nav', { class: 'am-tabs' }),    // the tabs sit in the header on a desktop (the phone has the bottom bar)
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
  const now = nyNow().min;
  app.am.querySelectorAll('.sched .sc').forEach((n) => {
    const i = Number(n.dataset.i), x = app.data.timeline[i];
    n.classList.toggle('now', s.mode === 'live' && s.cur === i);
    n.classList.toggle('next', (s.mode === 'live' || s.mode === 'soon') && s.next === i);
    n.classList.toggle('past', s.mode === 'after' || (s.mode === 'live' && toMin(x.end) <= now));
  });
}
function drawNav(app) {
  for (const sel of ['.am-tabs', '.am-bottom']) {
    const nav = app.am.querySelector(sel);
    nav.innerHTML = '';
    for (const t of TABS) {
      nav.append(el('button', { class: `tab ${app.tab === t.id ? 'on' : ''}`, onclick: () => setTab(app, t.id) },
        t.svg ? el('span', { class: 'ic svg', html: ICON_PERSON }) : el('span', { class: 'ic' }, t.icon),
        el('span', { class: 'lb' }, t.id === 'prof' && app.data && app.data.contact ? `Find ${app.data.contact.name}` : t.label)));
    }
  }
}
function drawMain(app) {
  const main = app.am.querySelector('.am-main');
  main.innerHTML = '';
  main.className = `am-main view-${app.tab}`;
  app.planMarks = null; app.plan = null; app.planArea = null;
  main.append(app.tab === 'info' ? viewInfo(app) : app.tab === 'prof' ? viewProf(app) : viewHome(app));
  if (app.tab === 'info') initMap(app); else if (app.tab === 'map') initPlan(app);
  tickLive(app);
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
      el('h3', {}, 'FroSci Field Visit on your home screen'),
      el('p', { class: 'muted' }, `The ${HOME_NAME} icon opens the guide on the day, even without this link.`),
      inApp ? el('p', { class: 'warn' }, ios ? 'First open this page in Safari: tap ••• or the compass icon, then “Open in Safari”.' : 'First open this page in Chrome: tap ⋮, then “Open in Chrome”.') : null,
      ios ? el('div', {}, el('h4', {}, 'iPhone (Safari)'), iosSteps)
        : android ? el('div', {}, el('h4', {}, 'Android (Chrome)'), androidSteps)
        : el('div', {}, el('h4', {}, 'iPhone (Safari)'), iosSteps, el('h4', {}, 'Android (Chrome)'), androidSteps),
      el('button', { class: 'btn primary wide', onclick: () => { LS.set('am_a2hs_hide', true); close(); const b = app.am.querySelector('.a2hs'); if (b) b.remove(); } }, 'Done')));
  app.am.append(pop);
}

/* ---------------------------------------------------------------- Map (home) */
const hallOf = (app, n) => app.data.halls.find((h) => h.n === n);
const nextHall = (app) => app.data.halls.find((h) => !app.done.has(h.n)) || null;
function viewHome(app) {
  const d = app.data, PL = d.plans;
  if (!app.part) { const n = nextHall(app); app.part = n ? n.part : 1; }
  const F = PL.floors[app.part - 1];
  const wrap = el('div', { class: 'home' });
  // the day, short: one chip per step; a chip with a hall opens it
  wrap.append(el('div', { class: 'sched' }, d.timeline.map((x, i) => el('button', { class: `sc ${x.hall ? 'h' : ''}`, 'data-i': i,
    onclick: () => (x.hall ? openHall(app, x.hall) : setTab(app, 'info')) },
    el('b', {}, fmt12(x.t)), el('span', { class: 'sh' }, x.short), el('span', { class: 'lg' }, x.title)))));
  wrap.append(el('div', { class: 'parts' }, PL.floors.map((f, k) => el('button', { class: `pt ${app.part === k + 1 ? 'on' : ''}`,
    onclick: () => { if (app.part !== k + 1) { app.part = k + 1; drawMain(app); } } }, el('b', {}, f.label), el('small', {}, f.range)))));
  const official = LS.get('am_mapstyle', 'simple') === 'museum';
  const setStyle = (v) => { if ((v === 'museum') !== official) { LS.set('am_mapstyle', v); drawMain(app); } };
  wrap.append(el('div', { class: 'mstyle' },
    el('button', { class: official ? '' : 'on', onclick: () => setStyle('simple') }, 'Simple map'),
    el('button', { class: official ? 'on' : '', onclick: () => setStyle('museum') }, 'Museum map')));
  wrap.append(el('div', { class: `mapbox glass plan part-${app.part} ${official ? 'official' : ''}`, style: { '--asp': F.aspect || 1 } }, el('div', { id: 'am-plan' }),
    el('button', { class: 'pl-fit', onclick: () => app.planFit && app.planFit() }, '⤢ Fit')));
  const floors = FLOOR_ORDER.filter((f) => d.halls.some((h) => h.part === app.part && String(h.floor) === f));
  wrap.append(el('div', { class: 'fl-key' }, floors.length === 1 ? el('span', {}, el('i', { style: { '--c': FLOOR_COL[floors[0]] } }, FLOOR_TAG[floors[0]]), `All of Part ${app.part} is on ${floorName(floors[0])}`)
    : floors.map((f) => el('span', {}, el('i', { style: { '--c': FLOOR_COL[f] } }, FLOOR_TAG[f]), floorName(f)))));
  wrap.append(el('div', { class: 'pl-strip' }, d.halls.filter((h) => h.part === app.part).map((h) => el('button', {
    class: `pl-chip ${app.done.has(h.n) ? 'done' : ''}`, 'data-hall': h.n, style: { '--c': hallCol(h) }, onclick: () => openHall(app, h.n) },
    el('b', {}, h.n), el('span', {}, h.name), el('i', { class: 'fl-tag' }, FLOOR_TAG[h.floor])))));
  wrap.append(el('div', { class: 'nextc-wrap' }));
  // at the bottom (Erfan, Dec 4): where Dr. Amini is, and the snack break
  wrap.append(el('div', { class: 'prof-wrap' }));
  setTimeout(() => drawProfStrip(app), 0);
  if (d.snack) wrap.append(el('div', { class: 'snack' }, el('span', { class: 'sk-i' }, '🍎'),
    el('span', {}, el('b', {}, d.snack.title), el('small', {}, d.snack.text))));
  wrap.append(el('p', { class: 'note' }, 'Tap a number to see what to find there. ',
    official ? 'Museum map: Floor 1 of the visitor map © American Museum of Natural History; our path drawn on top. '
      : 'A simple plan drawn for this guide from the museum’s own map. ',
    el('a', { href: PL.source, target: '_blank', rel: 'noopener' }, 'Full museum map (PDF)'), '.'));
  setTimeout(() => drawNextCard(app), 0);
  if (!app.am.classList.contains('wide')) return wrap;
  // desktop: the map (and its controls) on the left; the day, up next and the halls on the right
  const pick = (sel) => wrap.querySelector(`:scope > ${sel}`);
  const left = el('div', { class: 'hcol map-col' }, el('div', { class: 'map-ctl' }, pick('.parts'), pick('.mstyle')), pick('.mapbox'), pick('.fl-key'));
  const right = el('aside', { class: 'hcol side-col' },
    el('h3', { class: 'side-h' }, 'Up next'), pick('.nextc-wrap'),
    el('h3', { class: 'side-h' }, `Halls in Part ${app.part}`), pick('.pl-strip'),
    el('h3', { class: 'side-h' }, 'The day'), pick('.sched'),
    pick('.prof-wrap'), pick('.snack'),
    pick('.note'));
  wrap.innerHTML = '';
  wrap.classList.add('desk');
  wrap.append(left, right);
  return wrap;
}
function drawNextCard(app) {
  const box = app.am.querySelector('.nextc-wrap');
  if (!box) return;
  box.innerHTML = '';
  const n = nextHall(app);
  if (!n) {
    box.append(el('button', { class: 'nextc all', onclick: () => setTab(app, 'info') },
      el('span', { class: 'nn' }, '✓'), el('span', {}, el('small', {}, 'All halls done'), el('b', {}, 'Meet at the Gilder Center doors at 1:00')), el('em', {}, '›')));
    return;
  }
  box.append(el('button', { class: 'nextc', style: { '--c': hallCol(n) }, onclick: () => openHall(app, n.n) },
    el('span', { class: 'nn' }, n.n), el('span', {}, el('small', {}, `${app.done.size ? 'Up next' : 'Start here'} · ${floorName(n.floor)}`), el('b', {}, n.name)), el('em', {}, '›')));
}

/* ---------------------------------------------------------------- a hall: swipe the spots, then "I'm done with this hall" */
function openHall(app, n, replace) {
  const d = app.data, h = hallOf(app, n);
  if (!h) return;
  if (!app.sheet && !replace) { try { history.pushState({ amSheet: 1 }, ''); } catch (e) { /* ignore */ } }
  app.sheet = n;
  const box = app.am.querySelector('.am-sheet');
  box.classList.remove('hidden');
  box.innerHTML = '';
  const col = hallCol(h);
  const cards = el('div', { class: 'spots' }, h.spots.map((s) => el('div', { class: 'spot' },
    s.photo ? el('div', { class: 'sp-img' }, el('img', { src: img(app, s.photo), alt: s.title, loading: 'lazy' }), creditTag(app, s.photo))
      : el('div', { class: 'sp-img sp-icon', style: { '--c': col } }, el('span', {}, s.icon || '✦')),
    el('div', { class: 'sp-tx' }, el('b', {}, s.title), el('p', {}, s.text)))));
  const dots = el('div', { class: 'dots' }, h.spots.map((_, k) => el('i', { class: k ? '' : 'on' })));
  cards.addEventListener('scroll', () => {
    const k = Math.round(cards.scrollLeft / Math.max(1, cards.clientWidth));
    dots.querySelectorAll('i').forEach((dd, j) => dd.classList.toggle('on', j === k));
  }, { passive: true });
  const nxt = hallOf(app, n + 1);
  const done = app.done.has(n);
  const wn = el('div', { class: `where-next ${done ? 'show' : ''}` },
    el('h4', {}, nxt ? el('span', {}, 'Next: ', el('i', { style: { background: hallCol(nxt) } }, nxt.n), ` ${nxt.name}`) : 'Next: lunch at Tacombi'),
    el('p', {}, h.next),
    el('div', { class: 'wn-btns' },
      nxt ? el('button', { class: 'btn primary', onclick: () => goHall(app, nxt.n) }, `Open ${nxt.n} →`)
        : el('button', { class: 'btn primary', onclick: () => { closeSheet(app); setTab(app, 'info'); } }, 'Lunch and the walk there'),
      nxt ? el('button', { class: 'btn ghost', onclick: () => showOnMap(app, nxt.n) }, 'Show on map') : null));
  const doneBtn = el('button', { class: `btn ${done ? 'done' : 'primary'} wide`, onclick: (e) => {
    const on = !app.done.has(n);
    if (on) app.done.add(n); else app.done.delete(n);
    LS.set(DONE_KEY, [...app.done]);
    e.currentTarget.className = `btn ${on ? 'done' : 'primary'} wide`;
    e.currentTarget.textContent = on ? '✓ Done with this hall' : 'I’m done with this hall';
    wn.classList.toggle('show', on);
    if (on) { confetti(e.currentTarget); setTimeout(() => wn.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 120); }
  } }, done ? '✓ Done with this hall' : 'I’m done with this hall');
  box.append(el('div', { class: 'sheet hall' },
    el('div', { class: 'hall-head' },
      el('span', { class: 'hn', style: { background: col } }, h.n),
      el('div', { class: 'ht' }, el('h2', {}, h.name), el('small', {}, el('i', { class: 'fl-tag', style: { '--c': col } }, FLOOR_TAG[h.floor]), ` ${floorName(h.floor)} · ${h.time}`)),
      el('button', { class: 'x', onclick: () => closeSheet(app), 'aria-label': 'Close' }, '✕')),
    el('p', { class: 'hline' }, h.line),
    cards, h.spots.length > 1 ? dots : null,
    wn,
    el('div', { class: 'sheet-foot' }, doneBtn)));
  box.onclick = (e) => { if (e.target === box) closeSheet(app); };
  box.scrollTop = 0;
}
function goHall(app, n) {
  const h = hallOf(app, n);
  if (h && h.part !== app.part && app.tab === 'map') { app.part = h.part; drawMain(app); }
  openHall(app, n, true);
}
function showOnMap(app, n) {
  closeSheet(app);
  const h = hallOf(app, n);
  if (h && h.part !== app.part) { app.part = h.part; drawMain(app); }
  const tryFocus = (k) => { if (app.planFocus) app.planFocus(n); else if (k < 20) setTimeout(() => tryFocus(k + 1), 150); };
  tryFocus(0);
}
function closeSheet(app, fromPop) {
  const box = app.am.querySelector('.am-sheet');
  box.classList.add('hidden'); box.innerHTML = '';
  const was = app.sheet; app.sheet = null;
  if (!fromPop) { try { if (history.state && history.state.amSheet) history.back(); } catch (e) { /* ignore */ } }
  if (was) { refreshPlan(app); drawNextCard(app); }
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

/* ---------------------------------------------------------------- the floor plans */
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
function planSvg(PL, F, colOf) {
  const W = 1360, H = 1530, B = PL.building;
  let s = '<defs><pattern id="pl-dots" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.4" fill="rgba(255,255,255,.07)"/></pattern></defs>';
  s += `<rect x="0" y="0" width="${W}" height="${H}" fill="url(#pl-dots)"/>`;
  s += `<rect x="${B.x}" y="${B.y}" width="${B.w}" height="${B.h}" rx="44" fill="rgba(255,255,255,.035)" stroke="rgba(255,255,255,.16)" stroke-width="3"/>`;
  for (const st of PL.streets) {
    s += `<text x="${st.x}" y="${st.y}" transform="rotate(${st.rot} ${st.x} ${st.y})" text-anchor="middle" dominant-baseline="middle" font-family="Inter, system-ui, sans-serif" font-size="30" font-weight="600" letter-spacing="3" fill="rgba(167,177,216,.75)">${esc(st.name.toUpperCase())}</text>`;
  }
  for (const h of F.halls) {
    const c = h.part ? colOf(h.part) : null;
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
  const F = PL.floors[app.part - 1] || PL.floors[0];
  loadLeaflet().then((L) => {
    const box = app.am.querySelector('#am-plan');
    if (!box) return;
    const W = 1360, H = 1530, ll = (p) => [-p[1], p[0]];
    const map = L.map(box, { crs: L.CRS.Simple, minZoom: -3, maxZoom: 1.5, zoomSnap: 0.125, zoomDelta: 0.5, attributionControl: false, zoomControl: false,
      scrollWheelZoom: false, maxBounds: [[-H - 150, -150], [150, W + 150]], maxBoundsViscosity: 0.9 });
    const all = [[F.fit[0], F.fit[1]], [F.fit[2], F.fit[3]]];
    const fit = () => map.fitBounds(L.latLngBounds(all.map(ll)), { padding: [6, 6] });
    fit();
    const official = LS.get('am_mapstyle', 'simple') === 'museum' && PL.official;
    const O = (official && F.official) || {};
    const areas = F.areas.map((a) => { const o = O.areas && O.areas[String(a.n)]; return o ? { ...a, x: o[0], y: o[1], tag: o[2] || '' } : a; });
    const marks = F.marks.map((m) => (O.marks && O.marks[m.label] ? { ...m, ...O.marks[m.label] } : m));
    const route = O.route || F.route;
    if (official) {
      // the museum's own Floor 1 map, rendered in the same frame as our plans
      L.imageOverlay(img(app, PL.official), [[-H, 0], [0, W]], { interactive: false }).addTo(map);
    } else {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = planSvg(PL, F, (p) => partCol(app, p));
      L.svgOverlay(svg, [[-H, 0], [0, W]], { interactive: false }).addTo(map);
    }
    if (!app.touch) L.control.zoom({ position: 'bottomright' }).addTo(map);   // phones pinch
    const quiet = { interactive: false, keyboard: false };
    for (const h of (official ? [] : F.halls)) {
      if (!h.name) continue;
      const x = h.lx ?? (h.r ? h.cx : h.x + h.w / 2), y = h.ly ?? (h.r ? h.cy : h.y + h.h / 2);
      L.marker(ll([x, y]), { ...quiet, icon: L.divIcon({ className: `pl-lab ${h.part ? 'on' : 'faint'} ${h.la === 'l' ? 'la-l' : ''}`, html: `<span>${esc(h.name).replace(/\n/g, '<br>')}</span>`, iconSize: [0, 0] }) }).addTo(map);
    }
    for (const seg of route) {
      const c = partCol(app, seg.part), pts = seg.pts.map(ll);
      // on the museum map the path is thinner, so the names under and beside it stay readable
      L.polyline(pts, { ...quiet, color: official ? '#ffffff' : '#050817', weight: official ? 8 : 11, opacity: official ? 0.75 : 0.6, lineCap: 'round', lineJoin: 'round' }).addTo(map);
      L.polyline(pts, { ...quiet, color: c, weight: official ? 4.5 : 6, opacity: official ? 0.92 : 1, lineCap: 'round', lineJoin: 'round' }).addTo(map);
      L.polyline(pts, { ...quiet, color: '#ffffff', weight: official ? 1.8 : 2.5, opacity: 0.95, dashArray: '1 16', lineCap: 'round', className: 'pl-flow' }).addTo(map);
      for (let i = 0; i < seg.pts.length - 1; i++) {
        const a = seg.pts[i], b = seg.pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < (official ? 110 : 75)) continue;
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
        L.marker(ll([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), { ...quiet, icon: L.divIcon({ className: 'pl-arr',
          html: `<i style="transform:rotate(${ang}deg);background:${c}"></i>`, iconSize: official ? [14, 14] : [18, 18], iconAnchor: official ? [7, 7] : [9, 9] }) }).addTo(map);
      }
    }
    for (const m of marks) {
      const ic = { meet: '★', up: '↑', down: '↓', door: '▭', sub: 'BC' }[m.kind] || '•';
      const mk0 = L.marker(ll([m.x, m.y]), { title: m.title || m.label || '', icon: L.divIcon({ className: '', html: `<div class="pl-mark k-${m.kind} s-${m.side || 'r'}"><i>${m.kind === 'meet' && m.label ? `★ ${esc(m.label)}` : ic}</i>${m.label && m.kind !== 'meet' ? `<span>${esc(m.label)}</span>` : ''}</div>`,
        iconSize: [24, 24], iconAnchor: [12, 12] }) }).addTo(map);
      if (m.go) onTap(mk0, () => { app.part = m.go; drawMain(app); });     // "To Part 2" / "From Part 1" switch maps
      else { mk0.bindPopup(esc(m.text || m.label)); onTap(mk0, () => mk0.openPopup()); }
    }
    app.planMarks = {};
    for (const a of areas) {
      const h = hallOf(app, a.n);
      if (!h) continue;
      // the number, in the colour of its floor, with a floor tag (LL, F1, F2)
      const mk = L.marker(ll([a.x, a.y]), { riseOnHover: true, title: `${h.name} · ${floorName(h.floor)}`, icon: L.divIcon({ className: '',
        html: `<div class="pl-stop" style="--c:${hallCol(h)}">${a.n}<span class="pl-fl ${a.tag || ''}">${FLOOR_TAG[h.floor] || ''}</span></div>`, iconSize: [32, 32], iconAnchor: [16, 16] }) }).addTo(map);
      onTap(mk, () => openHall(app, a.n));
      app.planMarks[a.n] = mk;
    }
    // Prof's pin, if he has shared where he is and it is on this map
    app.placeProf = () => {
      if (app.profMk) { app.profMk.remove(); app.profMk = null; }
      const sp = whereSpot(app);
      if (!sp || sp.part !== app.part) return;
      const at = sp.kind === 'hall' ? areas.find((q) => q.n === sp.n) : marks.find((m) => m.label === sp.label);
      if (!at) return;
      app.profMk = L.marker(ll([at.x, at.y]), { zIndexOffset: 1000, title: `${app.data.contact.name} is here`, icon: L.divIcon({ className: '',
        html: `<div class="pl-prof"><span>${ICON_PERSON}${esc(app.data.contact.name)}</span></div>`, iconSize: [0, 0], iconAnchor: [0, 0] }) }).addTo(map);
      onTap(app.profMk, () => setTab(app, 'prof'));
    };
    app.placeProf();
    app.planFocusProf = () => { if (app.profMk) { map.setView(app.profMk.getLatLng(), Math.max(map.getZoom(), app.planZ + 0.5), { animate: true }); box.scrollIntoView({ behavior: 'smooth', block: 'center' }); } };
    app.planFocus = (n) => {
      const a = areas.find((q) => q.n === n); if (!a) return;
      map.setView(ll([a.x, a.y]), Math.max(map.getZoom(), app.planZ + 0.5), { animate: true });
      const e = app.planMarks[n] && app.planMarks[n].getElement(); const dv = e && e.querySelector('.pl-stop');
      if (dv) { dv.classList.remove('flash'); void dv.offsetWidth; dv.classList.add('flash'); }
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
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
  const n = nextHall(app);
  if (app.planMarks) {
    for (const [k, mk] of Object.entries(app.planMarks)) {
      const e = mk && mk.getElement && mk.getElement(); const dv = e && e.querySelector('.pl-stop');
      if (!dv) continue;
      dv.classList.toggle('done', app.done.has(Number(k)));
      dv.classList.toggle('next', !!n && n.n === Number(k));
    }
  }
  app.am.querySelectorAll('.pl-chip').forEach((c) => c.classList.toggle('done', app.done.has(Number(c.dataset.hall))));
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

/* ---------------------------------------------------------------- Lunch and info */
function sectionStreets(app) {
  const d = app.data, P = d.places;
  const g = (o) => `${o.lat},${o.lng}`;
  const wrap = el('div', { class: 'streets' });
  wrap.append(el('div', { class: 'map-head' }, el('h2', { class: 'h2' }, 'Getting there'),
    el('p', { class: 'muted' }, 'Meet at 9:45 at the Rose Center entrance on West 81st Street. At 1:00 we gather at the Gilder Center doors on Columbus Avenue, one block from lunch.')));
  wrap.append(el('div', { class: 'mapbox glass' }, el('div', { id: 'am-map' }),
    el('div', { class: 'legend' },
      el('span', {}, el('i', { class: 'pin p1' }, '1'), 'Meet 9:45'),
      el('span', {}, el('i', { class: 'pin p3' }, '2'), 'Gather 1:00'),
      el('span', {}, el('i', { class: 'pin p2' }, '3'), 'Tacombi 1:15'),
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

function viewInfo(app) {
  const d = app.data, L = d.lunch;
  const wrap = el('div', { class: 'info' });
  wrap.append(el('section', { class: 'lunch glass' },
    el('div', { class: 'lunch-top' }, el('div', { class: 'taco' }, '🌮'),
      el('div', {}, el('div', { class: 'kicker' }, `${fmt12(L.time)} ${ampm(L.time)} · lunch together`), el('h2', {}, L.name), el('p', { class: 'muted' }, L.address))),
    el('ul', { class: 'menu' }, L.menu.map((m) => el('li', {}, el('b', {}, m.item), el('span', {}, m.note)))),
    L.note ? el('p', { class: 'note' }, L.note) : null,
    el('a', { class: 'btn primary', target: '_blank', rel: 'noopener', href: `https://www.google.com/maps/dir/?api=1&origin=${d.places.gather.lat},${d.places.gather.lng}&destination=${d.places.lunch.lat},${d.places.lunch.lng}&travelmode=walking` }, 'Walking directions from the Gilder Center')));
  wrap.append(sectionStreets(app));
  wrap.append(el('section', { class: 'glass rules' }, el('h3', {}, 'Good to know'), el('ul', {}, d.rules.map((r) => el('li', {}, r)))));
  const cr = el('ul', { class: 'credits' }, Object.entries(d.credits).map(([f, c]) => el('li', {},
    el('a', { href: c.page, target: '_blank', rel: 'noopener' }, c.title.replace(/^File:/, '')), ` · ${c.artist || 'Unknown'} · ${c.license}`)));
  wrap.append(el('section', { class: 'glass credits-sec' }, el('h3', {}, 'Photo credits'), el('p', { class: 'muted' }, d.own_credit),
    el('p', { class: 'muted' }, 'Other photos from Wikimedia Commons, used under their licenses:'), cr,
    el('p', { class: 'muted' }, 'Facts from amnh.org and the signs in the halls. Map © OpenStreetMap contributors.')));
  return wrap;
}

/* ---------------------------------------------------------------- Find Dr. Amini: where he is, directions, a message
   Python sends his last shared spot (data.where, refreshed every 30 s) and the answer to a message (data.ack). */
const sendEv = (app, type, extra = {}) => {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  if (app.setTrigger) app.setTrigger('ev', { id, type, ...extra });
  return id;
};
function spotList(app) {   // every spot Prof can share, in the order of our day
  const d = app.data, P = d.contact.places || {};
  const marks = Object.keys(MARK_ORDER).map((lab) => ({ kind: 'mark', label: lab, name: P[lab] || lab, floor: '1',
    part: lab === '1:00' ? 2 : 1, order: MARK_ORDER[lab] }));
  const halls = d.halls.map((h) => ({ kind: 'hall', n: h.n, name: h.name, floor: h.floor, part: h.part, order: h.n }));
  return [...marks, ...halls].sort((a, b) => a.order - b.order);
}
function whereSpot(app) {
  const w = app.data && app.data.where;
  if (!w) return null;
  const sp = spotList(app).find((x) => (w.kind === 'hall' ? x.kind === 'hall' && x.n === w.n : x.kind === 'mark' && x.label === w.label));
  return sp ? { ...sp, note: w.note || '', t: w.t } : null;
}
const spotTitle = (sp) => (sp.kind === 'hall' ? `${sp.n} · ${sp.name}` : sp.name);
function ago(t) {
  if (!t) return '';
  const m = Math.max(0, Math.round((Date.now() / 1000 - t) / 60));
  return m < 1 ? 'just now' : m === 1 ? '1 min ago' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`;
}
function drawProfStrip(app) {
  const box = app.am.querySelector('.prof-wrap');
  if (!box) return;
  box.innerHTML = '';
  const sp = whereSpot(app);
  if (!sp) return;
  box.append(el('button', { class: 'prof-strip', style: { '--c': FLOOR_COL[sp.floor] }, onclick: () => setTab(app, 'prof') },
    el('span', { class: 'ps-i', html: ICON_PERSON }),
    el('span', { class: 'ps-t' }, el('b', {}, `${app.data.contact.name} is at ${spotTitle(sp)}`),
      el('small', {}, el('i', { class: 'fl-tag', style: { '--c': FLOOR_COL[sp.floor] } }, FLOOR_TAG[sp.floor]), ' ', el('span', { class: 'ago', 'data-t': sp.t }, ago(sp.t)), sp.note ? ` · ${sp.note}` : '')),
    el('em', {}, 'Directions ›')));
}
function refreshAgo(app) { app.am.querySelectorAll('.ago[data-t]').forEach((n) => { n.textContent = ago(Number(n.dataset.t)); }); }
function refreshWhere(app) {
  drawProfStrip(app);
  if (app.placeProf) app.placeProf();
  if (app.tab === 'prof') drawFind(app);
}
function handleAck(app) {
  const a = app.data.ack;
  if (!a || a.id === app.lastAck) return;
  app.lastAck = a.id;
  if (a.id === app.pendingMsg) {
    app.pendingMsg = null;
    const st = app.am.querySelector('.msg-status'), btn = app.am.querySelector('.msg-send');
    if (st) { st.textContent = a.text; st.className = `msg-status ${a.ok ? 'ok' : 'err'}`; }
    if (btn) btn.disabled = false;
    if (a.ok) { const ta = app.am.querySelector('.msg-text'); if (ta) ta.value = ''; LS.set('am_msg_draft', ''); }
  }
  if (a.id === app.pendingStaff) {
    app.pendingStaff = null;
    if (a.staff === true && app.tryPin) { LS.set('am_staff_pin', app.tryPin); app.tryPin = null; }
    if (a.staff === false) { LS.set('am_staff_pin', ''); }
    if (app.tab === 'prof') drawStaff(app, a.text, a.ok);
  }
}
function directions(app, fromN, sp) {
  const d = app.data, a = fromN, b = sp.order;
  if (a === b) return el('div', { class: 'dir-steps' }, el('p', {}, `You're in the same hall. Look around for ${d.contact.name}, or send a message below.`));
  if (a < b) {   // forward along our path: the same "where to go next" lines as the hall pages
    const steps = d.halls.filter((h) => h.n >= a && h.n < b);
    return el('ol', { class: 'dir-steps' }, steps.map((h) => el('li', {}, el('b', {}, `From ${h.n} · ${h.name}`), el('span', {}, h.next))),
      el('li', { class: 'end' }, el('i', { class: 'end-i', html: ICON_PERSON }), el('b', {}, `${d.contact.name} is at ${spotTitle(sp)}`), sp.note ? el('span', {}, sp.note) : null));
  }
  // back the way we came (halls 2 and 3 are one-way: the show and the spiral)
  const back = d.halls.filter((h) => h.n < a && h.n > b && h.n >= 4).sort((x, y) => y.n - x.n);
  const toRose = sp.part === 1 && a >= 4;
  return el('ol', { class: 'dir-steps back' },
    el('li', {}, el('b', {}, 'Walk back the way we came'), el('span', {}, back.length ? `Through ${back.map((h) => `${h.n} ${h.name}`).join(', then ')}.` : 'It is the hall just before this one.')),
    toRose ? el('li', {}, el('b', {}, 'Into the Rose Center'), el('span', {}, 'From the Hall of Planet Earth, walk into the Rose Center (the big glass cube with the sphere).')) : null,
    el('li', { class: 'end' }, el('i', { class: 'end-i', html: ICON_PERSON }), el('b', {}, `${d.contact.name} is at ${spotTitle(sp)}`), sp.note ? el('span', {}, sp.note) : null));
}
function drawFind(app) {
  const box = app.am.querySelector('.find-box');
  if (!box) return;
  const d = app.data, C = d.contact, sp = whereSpot(app);
  box.innerHTML = '';
  if (!sp) {
    box.append(el('h2', {}, `Find ${C.name}`),
      el('p', { class: 'muted' }, `${C.name} hasn't shared where he is right now. Send him a message below.`));
    return;
  }
  box.append(el('h2', {}, `Find ${C.name}`),
    el('div', { class: 'here', style: { '--c': FLOOR_COL[sp.floor] } },
      el('span', { class: 'hn' }, sp.kind === 'hall' ? sp.n : '★'),
      el('div', {}, el('b', {}, spotTitle(sp)),
        el('small', {}, el('i', { class: 'fl-tag', style: { '--c': FLOOR_COL[sp.floor] } }, FLOOR_TAG[sp.floor]), ` ${floorName(sp.floor)} · updated `, el('span', { class: 'ago', 'data-t': sp.t }, ago(sp.t))),
        sp.note ? el('p', { class: 'note-h' }, `“${sp.note}”`) : null)),
    el('button', { class: 'btn ghost', onclick: () => {
      setTab(app, 'map');
      if (sp.part !== app.part) { app.part = sp.part; drawMain(app); }
      const go = (k) => { if (app.planFocusProf && app.profMk) app.planFocusProf(); else if (k < 20) setTimeout(() => go(k + 1), 150); };
      go(0);
    } }, 'Show on the map'));
  const out = el('div', { class: 'dir-out' });
  const pickHall = (n) => {
    box.querySelectorAll('.from button').forEach((b) => b.classList.toggle('on', Number(b.dataset.n) === n));
    out.innerHTML = '';
    out.append(n ? directions(app, n, sp) : el('p', { class: 'muted' }, 'Ask any museum staff member which hall you are in, or send a message below and say what you see around you.'));
    app.fromHall = n;
  };
  box.append(el('h3', {}, 'Where are you?'),
    el('div', { class: 'from' }, d.halls.map((h) => el('button', { 'data-n': h.n, style: { '--c': hallCol(h) }, onclick: () => pickHall(h.n) }, el('b', {}, h.n), el('span', {}, h.name))),
      el('button', { 'data-n': 0, onclick: () => pickHall(0) }, el('b', {}, '?'), el('span', {}, 'Not sure'))),
    out);
  if (app.fromHall !== undefined && app.fromHall !== null) pickHall(app.fromHall);
}
function viewProf(app) {
  const d = app.data, C = d.contact;
  const wrap = el('div', { class: 'prof' });
  wrap.append(el('section', { class: 'glass find-box' }));
  // a message to his phone
  const name = el('input', { class: 'in', placeholder: 'Your name', maxlength: 40, value: LS.get('am_msg_name', ''), autocomplete: 'name' });
  const phone = el('input', { class: 'in', placeholder: 'Your phone (so he can text you back)', maxlength: 20, type: 'tel', value: LS.get('am_msg_phone', ''), autocomplete: 'tel' });
  const at = el('select', { class: 'in' }, el('option', { value: '' }, 'Where are you? (optional)'),
    spotList(app).map((x) => el('option', { value: x.kind === 'hall' ? String(x.n) : x.label }, spotTitle(x))));
  const text = el('textarea', { class: 'in msg-text', rows: 3, maxlength: 500, placeholder: 'Your message' });
  text.value = LS.get('am_msg_draft', '');
  text.addEventListener('input', () => LS.set('am_msg_draft', text.value));
  const status = el('p', { class: 'msg-status' }, C.on ? '' : 'Messages are not switched on yet.');
  const send = el('button', { class: 'btn primary wide msg-send', disabled: !C.on, onclick: () => {
    LS.set('am_msg_name', name.value.trim()); LS.set('am_msg_phone', phone.value.trim());
    if (!name.value.trim() || !text.value.trim()) { status.textContent = 'Please add your name and a message.'; status.className = 'msg-status err'; return; }
    send.disabled = true; status.textContent = 'Sending…'; status.className = 'msg-status';
    app.pendingMsg = sendEv(app, 'msg', { name: name.value, phone: phone.value, at: at.value, text: text.value });
  } }, `Send to ${C.name}`);
  wrap.append(el('section', { class: 'glass msg-box' },
    el('h2', {}, `Message ${C.name}`),
    el('p', { class: 'muted' }, `Lost, running late or need help? It goes straight to ${C.name}'s phone.`),
    el('div', { class: 'quick' }, (C.quick || []).map((q) => el('button', { onclick: () => { text.value = q; LS.set('am_msg_draft', q); text.focus(); } }, q))),
    name, phone, at, text, send, status,
    el('p', { class: 'sos' }, C.emergency)));
  wrap.append(el('section', { class: 'staff-box' }));
  setTimeout(() => { drawFind(app); drawStaff(app); }, 0);
  return wrap;
}
/* the staff view: Prof shares his spot (PIN checked on the server every time) */
function drawStaff(app, msg, ok) {
  const box = app.am.querySelector('.staff-box');
  if (!box) return;
  const C = app.data.contact;
  box.innerHTML = '';
  if (!C.staff) return;
  const pin = LS.get('am_staff_pin', '');
  const line = el('p', { class: `msg-status ${ok === undefined ? '' : ok ? 'ok' : 'err'}` }, msg || '');
  if (!pin) {
    const inp = el('input', { class: 'in', type: 'password', inputmode: 'numeric', placeholder: 'Staff PIN', autocomplete: 'off' });
    const open = el('div', { class: 'staff-pin hidden' }, inp,
      el('button', { class: 'btn', onclick: () => { app.tryPin = inp.value.trim(); app.pendingStaff = sendEv(app, 'pin', { pin: app.tryPin }); line.textContent = 'Checking…'; } }, 'Open'), line);
    box.append(el('button', { class: 'staff-link', onclick: () => open.classList.toggle('hidden') }, 'Staff'), open);
    if (msg) open.classList.remove('hidden');
    return;
  }
  const note = el('input', { class: 'in', maxlength: 80, placeholder: 'Note for students (optional), e.g. by the whale’s tail' });
  const share = (x) => { app.pendingStaff = sendEv(app, 'where', { pin, spot: { kind: x.kind, n: x.n || 0, label: x.label || '' }, note: note.value }); line.textContent = 'Sharing…'; line.className = 'msg-status'; };
  const cur = whereSpot(app);
  box.classList.add('glass');
  box.append(el('h2', {}, 'Staff: share where you are'),
    el('p', { class: 'muted' }, cur ? `Students see: ${spotTitle(cur)}${cur.note ? ` (“${cur.note}”)` : ''}.` : 'Students don’t see your spot now.'),
    note,
    el('div', { class: 'spots-grid' }, spotList(app).map((x) => el('button', { style: { '--c': FLOOR_COL[x.floor] }, onclick: () => share(x) },
      el('b', {}, x.kind === 'hall' ? x.n : '★'), el('span', {}, x.name)))),
    el('div', { class: 'wn-btns' },
      el('button', { class: 'btn ghost', onclick: () => { app.pendingStaff = sendEv(app, 'hide', { pin }); line.textContent = 'Hiding…'; } }, 'Hide my spot'),
      el('button', { class: 'btn ghost', onclick: () => { LS.set('am_staff_pin', ''); drawStaff(app); } }, 'Close staff view')),
    line);
}

/* ---------------------------------------------------------------- entry point */
export default function (component) {
  const { data, setTriggerValue, parentElement } = component;
  let app = parentElement.__am;
  if (!app) { app = makeApp(parentElement); parentElement.__am = app; }
  app.setTrigger = setTriggerValue;
  if (data) update(app, data);
}
