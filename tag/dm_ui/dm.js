/* Data Mystery: every screen of the investigation, drawn in the browser.

   Python sends `data` about once a second (what to show, with the server's clock). This module keeps
   one page alive between updates and redraws only the part that changed, so typing, the clock and
   the music never restart. Clicks and answers go back to Python with setTriggerValue('ev', {...}).
*/

const SHAPE_GLYPH = { tri: '▲', dia: '◆', cir: '●', sq: '■' };
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};
const SS = {
  get(k, d) { try { const v = sessionStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};

function el(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'text') e.textContent = v;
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
const fmt = (n) => (n ?? 0).toLocaleString('en-US');
const ord = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

/* ---------------------------------------------------------------- sound: generated, no files */
class Sound {
  constructor() { this.ctx = null; this.on = false; this.music = null; this.noteTimer = null; }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(c.destination);
      this.musicBus = c.createGain(); this.musicBus.gain.value = 0; this.musicBus.connect(this.master);
      this.sfxBus = c.createGain(); this.sfxBus.gain.value = 0; this.sfxBus.connect(this.master);
      // reverb from a decaying noise impulse
      const len = c.sampleRate * 3.2, imp = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = imp.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
      }
      this.verb = c.createConvolver(); this.verb.buffer = imp;
      this.verbGain = c.createGain(); this.verbGain.gain.value = 0.55;
      this.verb.connect(this.verbGain); this.verbGain.connect(this.musicBus);
      this.sfxVerb = c.createGain(); this.sfxVerb.gain.value = 0.25; this.sfxVerb.connect(this.verb);
      // echo for the notes
      this.delay = c.createDelay(2); this.delay.delayTime.value = 0.62;
      this.fb = c.createGain(); this.fb.gain.value = 0.38;
      this.delay.connect(this.fb); this.fb.connect(this.delay); this.delay.connect(this.verb);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }
  set(on) {
    this.on = on;
    if (on) {
      if (!this.ensure()) return;
      const t = this.ctx.currentTime;
      this.sfxBus.gain.cancelScheduledValues(t); this.sfxBus.gain.setTargetAtTime(0.5, t, 0.05);
      this.startMusic();
    } else if (this.ctx) {
      const t = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(t); this.musicBus.gain.setTargetAtTime(0, t, 0.4);
      this.sfxBus.gain.cancelScheduledValues(t); this.sfxBus.gain.setTargetAtTime(0, t, 0.05);
      clearTimeout(this.noteTimer); this.noteTimer = null;
    }
  }
  running() { return this.on && this.ctx && this.ctx.state === 'running'; }
  startMusic() {
    const c = this.ctx;
    if (!this.music) {
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 340; lp.Q.value = 3;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.045;
      const lfoG = c.createGain(); lfoG.gain.value = 170; lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();
      const dg = c.createGain(); dg.gain.value = 0.32; lp.connect(dg); dg.connect(this.musicBus); dg.connect(this.verb);
      for (const [f, type, g, det] of [[55, 'sine', 0.9, 0], [82.41, 'triangle', 0.35, 4], [110, 'sawtooth', 0.08, -6], [55.2, 'sine', 0.6, 0]]) {
        const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det;
        const og = c.createGain(); og.gain.value = g; o.connect(og); og.connect(lp); o.start();
      }
      // wind: filtered noise that drifts
      const nb = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), nd = nb.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      const ns = c.createBufferSource(); ns.buffer = nb; ns.loop = true;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.8;
      const wl = c.createOscillator(); wl.frequency.value = 0.07; const wlg = c.createGain(); wlg.gain.value = 380;
      wl.connect(wlg); wlg.connect(bp.frequency); wl.start();
      const wg = c.createGain(); wg.gain.value = 0.035; ns.connect(bp); bp.connect(wg); wg.connect(this.musicBus); ns.start();
      this.music = true;
    }
    const t = c.currentTime;
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setTargetAtTime(0.42, t, 1.2);
    if (!this.noteTimer) this.scheduleNote(1.5);
  }
  scheduleNote(wait) {
    this.noteTimer = setTimeout(() => {
      if (!this.on || !this.ctx) { this.noteTimer = null; return; }
      const scale = [220, 246.94, 261.63, 293.66, 329.63, 349.23, 440, 523.25];
      const f = Math.random() < 0.12 ? 466.16 : scale[Math.floor(Math.random() * scale.length)];
      this.pad(f, 0.09 + Math.random() * 0.05);
      if (Math.random() < 0.35) setTimeout(() => this.on && this.pad(f * 1.5, 0.05), 900 + Math.random() * 800);
      if (Math.random() < 0.18) this.ping(f * 4, 0.035);
      this.scheduleNote(3.2 + Math.random() * 4.5);
    }, wait * 1000);
  }
  pad(f, vol) {
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 1.003;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 1.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 7);
    o.connect(g); o2.connect(g); g.connect(this.musicBus); g.connect(this.delay); g.connect(this.verb);
    o.start(t); o2.start(t); o.stop(t + 7.2); o2.stop(t + 7.2);
  }
  ping(f, vol) {
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(g); g.connect(this.delay); g.connect(this.musicBus); o.start(t); o.stop(t + 1.5);
  }
  tone(f, dur, vol, type = 'sine', when = 0) {
    if (!this.running()) return;
    const c = this.ctx, t = c.currentTime + when;
    const o = c.createOscillator(); o.type = type; o.frequency.value = f;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfxBus); g.connect(this.sfxVerb); o.start(t); o.stop(t + dur + 0.05);
  }
  click() {
    if (!this.running()) return;
    const c = this.ctx, t = c.currentTime;
    const b = c.createBuffer(1, 220, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = c.createBufferSource(); s.buffer = b;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2400;
    const g = c.createGain(); g.gain.value = 0.05; s.connect(hp); hp.connect(g); g.connect(this.sfxBus); s.start(t);
  }
  tick() { this.tone(1320, 0.06, 0.12, 'square'); }
  chime() { this.tone(659.25, 0.9, 0.18); this.tone(880, 1.3, 0.16, 'sine', 0.16); }
  success() { [440, 523.25, 659.25, 880].forEach((f, i) => this.tone(f, 0.8, 0.14, 'triangle', i * 0.09)); }
  error() { this.tone(110, 0.45, 0.22, 'sawtooth'); this.tone(104, 0.45, 0.18, 'sawtooth', 0.05); }
  pop() { this.tone(988, 0.12, 0.14, 'sine'); this.tone(1480, 0.1, 0.08, 'sine', 0.05); }
  stamp() { this.tone(70, 0.5, 0.5, 'sine'); this.tone(140, 0.15, 0.2, 'square'); }
  open() { [220, 330, 440].forEach((f, i) => this.tone(f, 1.4, 0.09, 'sine', i * 0.12)); }
}

/* ---------------------------------------------------------------- the app */
const FONTS = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600;8..60,700&family=Black+Ops+One&display=swap';

function makeApp(root) {
  if (!document.getElementById('dm-fonts')) {
    document.head.append(el('link', { id: 'dm-fonts', rel: 'stylesheet', href: FONTS }));
  }
  const app = {
    root, data: null, offsets: [], offset: 0, sig: {}, typed: new Map(Object.entries(SS.get('dmTyped', {}))),
    browse: null, overlay: null, confirm: null, pending: {}, gen: { card: 0, status: 0, setup: 0 },
    sound: new Sound(), seenDownloads: new Set(), last: {}, phoneOk: SS.get('dmPhoneOk', false),
    setTrigger: null, lastTick: -1,
  };
  const dm = el('div', { class: 'dm' });
  root.append(dm);
  app.dm = dm;

  app.send = (type, extra = {}) => {
    if (!app.setTrigger) return;
    app.setTrigger('ev', { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, type, ...extra });
  };
  app.serverNow = () => Date.now() / 1000 + app.offset;

  /* first click anywhere starts the sound if it is switched on (browsers need a click) */
  dm.addEventListener('pointerdown', () => { if (app.sound.on && !app.sound.running()) app.sound.set(true); }, true);
  document.addEventListener('keydown', (e) => onKey(app, e));
  setInterval(() => tickClock(app), 100);
  return app;
}

/* ---------------------------------------------------------------- typing */
function saveTyped(app) {
  const o = {};
  for (const [k, v] of app.typed) if (v >= 1e6) o[k] = v;
  SS.set('dmTyped', o);
}
/** Type `text` into node `n`, resuming where an earlier draw of the same key stopped. */
function typeInto(app, n, key, text, { maxMs = 2600, msPerChar = 24, region = 'card', sound = true } = {}) {
  const gen = app.gen[region];
  const done = app.typed.get(key) || 0;
  if (done >= text.length || done >= 1e6) { n.textContent = text; return Promise.resolve(); }
  const per = Math.max(1, Math.ceil(text.length / Math.max(1, maxMs / msPerChar)));
  let i = done;
  n.textContent = text.slice(0, i);
  const caret = el('span', { class: 'caret' });
  n.append(caret);
  return new Promise((resolve) => {
    const step = () => {
      if (app.gen[region] !== gen || !n.isConnected) { resolve(); return; }
      if (app.skip === gen && region === 'card') i = text.length;
      i = Math.min(text.length, i + per);
      n.textContent = text.slice(0, i);
      if (i < text.length) {
        n.append(caret);
        app.typed.set(key, i);
        if (sound && i % 3 === 0) app.sound.click();
        setTimeout(step, msPerChar);
      } else {
        app.typed.set(key, 1e6); saveTyped(app); resolve();
      }
    };
    setTimeout(step, msPerChar);
  });
}
async function typeAll(app, items, region = 'card') {
  const gen = app.gen[region];
  for (const it of items) {
    if (app.gen[region] !== gen) return;
    await typeInto(app, it.node, it.key, it.text, { ...it.opts, region });
  }
}

/* ---------------------------------------------------------------- clock */
function noteOffset(app, serverNow) {
  // A sample is (server time − local time) minus the trip's delay, so the largest recent sample is the best.
  app.offsets.push(serverNow - Date.now() / 1000);
  if (app.offsets.length > 25) app.offsets.shift();
  const best = Math.max(...app.offsets);
  app.offset = app.offsets.length === 1 ? best : app.offset + Math.max(-0.25, Math.min(0.25, best - app.offset));
}

function qState(app) {
  const v = app.data && app.data.view;
  if (!v || v.kind !== 'q') return null;
  const t = app.serverNow();
  let ph = v.phase;
  if (ph === 'ready' && t >= v.start) ph = 'open';
  if (ph === 'open' && t > v.end) ph = 'closed';
  return { v, t, ph, left: v.end - t, toStart: v.start - t };
}

function tickClock(app) {
  const pill = app.dm.querySelector('.dm-timer');
  const s = qState(app);
  if (pill) {
    if (!s || s.ph === 'revealed') {
      pill.classList.add('off');
    } else {
      pill.classList.remove('off');
      const num = pill.querySelector('.num'), lab = pill.querySelector('.lab'), bar = pill.querySelector('.fill');
      let text, label, frac;
      if (s.ph === 'ready') { text = Math.max(1, Math.ceil(s.toStart)); label = 'GET READY'; frac = 1; }
      else if (s.ph === 'open') { text = Math.max(0, Math.ceil(s.left)); label = 'SECONDS'; frac = Math.max(0, s.left / s.v.dur); }
      else { const all = s.v.answered >= s.v.of && s.v.of; text = all ? '✓' : '0'; label = all ? 'ALL IN' : 'TIME UP'; frac = 0; }
      if (num.textContent !== String(text)) num.textContent = text;
      if (lab.textContent !== label) lab.textContent = label;
      bar.style.transform = `scaleX(${frac})`;
      pill.classList.toggle('low', s.ph === 'open' && s.left <= 5);
      pill.classList.toggle('ready', s.ph === 'ready');
      if (s.ph === 'open' && s.left <= 5 && s.left > 0 && app.data.role === 'host') {
        const sec = Math.ceil(s.left);
        if (sec !== app.lastTick) { app.lastTick = sec; app.sound.tick(); }
      }
    }
  }
  // answer tiles open and close on the local clock, not on the next update from the server
  const card = app.dm.querySelector('.dm-q');
  if (card && s) {
    const mine = s.v.mine || app.pending[s.v.qid];
    const live = (s.ph === 'open') && !mine && app.data.role === 'student';
    card.classList.toggle('live', live);
    card.classList.toggle('waiting', s.ph === 'ready');
    const dec = card.querySelector('.decrypt .pct');
    if (dec && s.ph === 'ready') {
      const p = Math.min(100, Math.round(100 * (1 - s.toStart / 4)));
      dec.textContent = `${p}%`;
      const f = card.querySelector('.decrypt .bar i'); if (f) f.style.width = `${p}%`;
    }
  }
}

/* ---------------------------------------------------------------- keys (host) */
function onKey(app, e) {
  if (!app.data) return;
  if (e.key === 'Escape') { closeOverlay(app); return; }
  if (app.data.role !== 'host') return;
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
    const b = app.dm.querySelector('.dm-controls .primary:not([disabled])');
    if (b) { e.preventDefault(); b.click(); }
  } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
    const b = app.dm.querySelector('.dm-controls .back:not([disabled])');
    if (b) { e.preventDefault(); b.click(); }
  }
}

/* ---------------------------------------------------------------- update */
function update(app, data) {
  const prev = app.data;
  app.data = data;
  if (typeof data.now === 'number') noteOffset(app, data.now);
  const role = data.role;
  if (!prev || prev.role !== role || app.layout !== layoutFor(data)) {
    buildLayout(app, data);
  }
  if (role === 'setup') { drawSetup(app, data); return; }
  if (role === 'join') { drawJoin(app, data); return; }
  // a pending answer is settled once the server knows it (or refused it)
  if (data.view && data.view.kind === 'q' && data.view.mine) delete app.pending[data.view.qid];
  if (data.flash) { for (const k of Object.keys(app.pending)) delete app.pending[k]; }
  for (const [qid, pd] of Object.entries(app.pending)) {
    const v = data.view;
    if (!v || v.kind !== 'q' || v.qid !== qid || v.phase === 'revealed') { delete app.pending[qid]; continue; }
    if (Date.now() - pd.sent > 2500 && (pd.tries || 1) < 6) {   // not confirmed yet: send it again
      pd.sent = Date.now(); pd.tries = (pd.tries || 1) + 1;
      app.send('answer', { qid, value: pd.value });
    }
  }
  sounds(app, prev, data);
  drawIfChanged(app, 'bar', [data.trail, data.me, data.room, data.step, app.browse, role], () => drawBar(app));
  if (role === 'host') drawIfChanged(app, 'groups', [data.groups, data.view && data.view.kind, app.confirm], () => drawGroups(app));
  drawIfChanged(app, 'card', [cardSig(data.view), app.browse, app.browse ? data.files[app.browse] : null, data.me && data.me.id, data.flash, role === 'student' ? JSON.stringify(app.pending) : ''], () => drawCard(app));
  drawIfChanged(app, 'archive', [data.archive], () => drawArchive(app));
  if (role === 'host') drawIfChanged(app, 'controls', [data.view && data.view.kind, data.view && data.view.phase, data.step, (data.groups || []).length], () => drawControls(app));
  drawIfChanged(app, 'status', [statusText(app)], () => drawStatus(app));
  drawIfChanged(app, 'overlay', [app.overlay, data.suspects, data.jump, data.room, app.confirm, data.archive], () => drawOverlay(app));
  if (data.download && !app.seenDownloads.has(data.download.nonce)) {
    app.seenDownloads.add(data.download.nonce);
    const bin = atob(data.download.b64), arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([arr], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const a = el('a', { href: url, download: data.download.name }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  // counters that change every second are set directly
  const v = data.view;
  const cnt = app.dm.querySelector('.dm-answered');
  if (cnt) {
    if (v && v.kind === 'q' && v.phase !== 'revealed') { cnt.classList.remove('off'); cnt.innerHTML = `<b>${v.answered}<span>/${v.of}</span></b><small>ANSWERED</small>`; }
    else cnt.classList.add('off');
  }
}

function drawIfChanged(app, name, parts, fn) {
  const s = JSON.stringify(parts);
  if (app.sig[name] === s) return;
  app.sig[name] = s;
  fn();
}

function cardSig(v) {
  if (!v) return null;
  const { answered, of, ...rest } = v;
  return rest;
}

function layoutFor(d) { return d.role === 'host' || d.role === 'student' ? 'play' : d.role; }

function buildLayout(app, data) {
  app.layout = layoutFor(data);
  app.sig = {};
  const dm = app.dm;
  dm.className = `dm role-${data.role}`;
  dm.innerHTML = '';
  if (data.role === 'host' && app.sound.on === false && !app.soundInit) {
    app.soundInit = true; app.sound.on = LS.get('dmSoundHost', true);
  }
  if (data.role === 'student' && !app.soundInit) { app.soundInit = true; app.sound.on = LS.get('dmSoundStudent', false); }
  if (app.layout === 'play') {
    dm.append(
      el('header', { class: 'dm-bar' }),
      el('div', { class: 'dm-stage' },
        data.role === 'host' ? el('aside', { class: 'dm-groups' }) : null,
        el('main', { class: 'dm-desk' }, el('div', { class: 'dm-banner' }), el('div', { class: 'dm-cardwrap' })),
        el('aside', { class: 'dm-archive' })),
      data.role === 'host' ? el('div', { class: 'dm-controls' }) : null,
      el('div', { class: 'dm-status' }, el('span', { class: 'msg' }), el('span', { class: 'srv' })),
      el('div', { class: 'dm-overlay hidden' }),
      el('div', { class: 'dm-scan' }),
    );
  } else {
    dm.append(el('div', { class: 'dm-term' }), el('div', { class: 'dm-scan' }));
  }
  if ((data.role === 'student' || data.role === 'join') && isPhone() && !app.phoneOk) drawGate(app);
}

/* ---------------------------------------------------------------- phones */
function isPhone() {
  const ua = navigator.userAgent || '';
  const mobile = /iPhone|iPod|Android.+Mobile|Windows Phone|BlackBerry|Opera Mini|IEMobile/i.test(ua);
  return mobile || (Math.min(screen.width, screen.height) < 560 && 'ontouchstart' in window);
}
function inAppBrowser() {
  return /FBAN|FBAV|Instagram|Snapchat|LinkedInApp|Line\/|GSA\/|MicroMessenger|Twitter|; wv\)/i.test(navigator.userAgent || '');
}
function drawGate(app) {
  const host = location.host;
  const g = el('div', { class: 'dm-gate' },
    el('div', { class: 'gate-in' },
      el('div', { class: 'k' }, 'COLUMBIA_SERVER_V7.2 · ACCESS WARNING'),
      el('h1', {}, 'Open this on a laptop'),
      el('p', {}, 'The journal files are long and the figures need a big screen. On your laptop, open a browser (Chrome, Safari, Edge or Firefox) and go to:'),
      el('div', { class: 'gate-link' }, `${host}/dm`),
      inAppBrowser() ? el('p', { class: 'warn' }, 'You opened this link inside another app. That app’s browser will not work well here either.') : null,
      el('p', {}, 'Then type the room code from the board. Work with your partner on one laptop.'),
      el('button', { class: 'gate-anyway', onclick: () => { app.phoneOk = true; SS.set('dmPhoneOk', true); g.remove(); } }, 'Continue on this phone anyway')));
  app.dm.append(g);
}

/* ---------------------------------------------------------------- sounds on changes */
function sounds(app, prev, d) {
  if (!prev || !d.view) return;
  const pv = prev.view || {}, v = d.view;
  if (d.role === 'host' && prev.groups && d.groups && d.groups.length > prev.groups.length) app.sound.pop();
  if (v.kind === 'q' && v.phase === 'revealed' && !(pv.qid === v.qid && pv.phase === 'revealed')) {
    if (d.role === 'student' && v.mine && v.qkind !== 'hunch') (v.mine.ok ? app.sound.success() : app.sound.error());
    else app.sound.chime();
    if (v.qkind === 'verdict') setTimeout(() => app.sound.stamp(), 900);
  }
  if (v.kind === 'case' && !(pv.kind === 'case' && pv.case === v.case)) app.sound.open();
  if (v.kind === 'stand' && !(pv.kind === 'stand' && pv.case === v.case)) { app.sound.stamp(); setTimeout(() => app.sound.success(), 350); }
  if (v.kind === 'final' && pv.kind !== 'final') { app.sound.stamp(); setTimeout(() => app.sound.success(), 500); }
}

/* ---------------------------------------------------------------- top bar */
function drawBar(app) {
  const d = app.data, bar = app.dm.querySelector('.dm-bar');
  bar.innerHTML = '';
  const live = liveFile(d);
  const trail = el('nav', { class: 'trail' });
  d.trail.forEach((f, i) => {
    if (i) trail.append(el('span', { class: `link ${f.state === 'locked' ? 'dim' : ''}` }));
    const here = (app.browse || live) === f.key;
    const b = el('button', {
      class: `step mc-${f.color} ${f.state} ${here ? 'here' : ''} ${f.key === live ? 'live' : ''}`,
      disabled: f.state === 'locked',
      title: f.state === 'locked' ? 'Locked' : `${f.file} · ${f.title}`,
      onclick: () => { app.browse = f.key === live ? null : f.key; app.sig.card = null; update(app, app.data); },
    }, f.state === 'locked' ? el('span', { class: 'lk' }, 'LOCKED')
      : [el('span', { class: 'fn' }, f.file.replace('.LOG', '')), here ? el('span', { class: 'tt' }, f.title) : null,
        f.state === 'restored' ? el('span', { class: 'ok' }, '✓') : null]);
    trail.append(b);
  });
  const right = el('div', { class: 'right' });
  right.append(el('button', { class: 'chip suspects', onclick: () => openOverlay(app, { kind: 'suspects' }) }, 'SUSPECT BOARD'));
  right.append(el('div', { class: 'dm-timer off' }, el('span', { class: 'num' }, ''), el('span', { class: 'lab' }, ''), el('span', { class: 'track' }, el('i', { class: 'fill' }))));
  if (d.role === 'host') {
    right.append(el('div', { class: 'dm-answered off' }));
    right.append(el('button', { class: 'chip code', title: 'How students join', onclick: () => openOverlay(app, { kind: 'join' }) },
      el('small', {}, `${location.host}${d.room.join}`), el('b', {}, d.room.code)));
  } else if (d.me) {
    const m = d.me;
    right.append(el('div', { class: 'me', style: `--c:${m.color}` }, el('span', { class: 'ic', html: m.icon }),
      el('span', { class: 'nm' }, m.label), el('span', { class: 'pt' }, `${fmt(m.pts)} pts`),
      m.rank ? el('span', { class: 'rk' }, `${ord(m.rank)} of ${m.of}`) : null));
  }
  right.append(el('button', {
    class: `chip icon snd ${app.sound.on ? 'on' : ''}`, title: 'Music and sound',
    onclick: (e) => {
      app.sound.set(!app.sound.on);
      LS.set(d.role === 'host' ? 'dmSoundHost' : 'dmSoundStudent', app.sound.on);
      e.currentTarget.classList.toggle('on', app.sound.on);
    },
  }, el('span', { class: 'on-t' }, '♪ SOUND ON'), el('span', { class: 'off-t' }, '♪ SOUND OFF')));
  if (d.role === 'host') {
    right.append(el('button', { class: 'chip icon', title: 'Full screen', onclick: () => {
      if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {});
    } }, '⛶'));
    right.append(el('button', { class: 'chip icon', title: 'Room menu', onclick: () => openOverlay(app, { kind: 'menu' }) }, '☰'));
  }
  bar.append(el('a', { class: 'brand', href: d.role === 'host' ? '/' : '#', target: d.role === 'host' ? '_top' : null, onclick: d.role === 'host' ? null : (e) => e.preventDefault() },
    el('span', {}, 'DATA MYSTERY')), trail, right);
  tickClock(app);
  const here = trail.querySelector('.here'); if (here) here.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function liveFile(d) {
  const open = d.trail.filter((f) => f.state === 'open');
  return open.length ? open[open.length - 1].key : null;
}

/* ---------------------------------------------------------------- host: groups */
function drawGroups(app) {
  const d = app.data, box = app.dm.querySelector('.dm-groups');
  if (!box) return;
  box.innerHTML = '';
  const gs = d.groups || [];
  box.append(el('div', { class: 'gh' }, el('span', {}, 'GROUPS'), el('small', {}, `${gs.length} joined`)));
  if (!gs.length) box.append(el('p', { class: 'empty' }, 'Nobody yet. Students go to the address on the right and type the room code.'));
  const list = el('ol', { class: 'gl' });
  for (const g of gs) {
    const num = d.view && d.view.qkind === 'num' && g.given ? ` · ${g.given}` : '';
    let sub = null;
    if (g.status === 'in') sub = el('small', { class: 'in' }, 'LOCKED IN');
    if (g.status === 'ok') sub = el('small', { class: 'ok' }, `✓ +${fmt(g.delta)}${num}`);
    if (g.status === 'no') sub = el('small', { class: 'no' }, `✗${num}`);
    if (g.status === 'hunch') sub = el('small', { class: 'in' }, g.given || '');
    const confirming = app.confirm === `rm:${g.id}`;
    list.append(el('li', { class: `g ${g.status}`, style: `--c:${g.color}` },
      el('span', { class: 'rk' }, g.rank || '–'), el('span', { class: 'ic', html: g.icon }),
      el('span', { class: 'nm' }, el('span', { class: 'lb' }, g.label), sub),
      el('span', { class: 'pt' }, fmt(g.pts)),
      el('button', { class: `rm ${confirming ? 'sure' : ''}`, title: 'Remove this group', onclick: () => {
        if (confirming) { app.confirm = null; app.send('remove', { pid: g.id }); }
        else { app.confirm = `rm:${g.id}`; update(app, app.data); setTimeout(() => { if (app.confirm === `rm:${g.id}`) { app.confirm = null; update(app, app.data); } }, 3000); }
      } }, confirming ? 'Remove?' : '×')));
  }
  box.append(list);
}

/* ---------------------------------------------------------------- the card */
function fileMeta(d, key) { return d.trail.find((f) => f.key === key) || { file: '', title: '', color: 'slate' }; }

function cardShell(meta, ...body) {
  return el('article', { class: `card mc-${meta.color}` },
    el('div', { class: 'cardHead' },
      el('div', { class: 'fileName' }, `${meta.file} · RECOVERED FROM COLUMBIA_SERVER / SECTOR 7`),
      el('h1', {}, meta.title)),
    ...body);
}

function figure(app, f, cls = '') {
  return el('figure', { class: `fig ${cls}`, onclick: () => openOverlay(app, { kind: 'fig', fig: f }) },
    el('img', { src: f.src, alt: f.title, loading: 'eager' }), el('figcaption', {}, f.title, el('span', { class: 'zoom' }, '⤢')));
}
function tableEl(t) {
  return el('table', { class: 'iso' }, el('thead', {}, el('tr', {}, t.head.map((h) => el('th', {}, h)))),
    el('tbody', {}, t.rows.map((r) => el('tr', {}, r.map((c) => el('td', {}, c))))));
}
function suspectsRow(app, sus, { stamps = true, hunch = false } = {}) {
  return el('div', { class: 'suspects' }, sus.map((s) => el('div', { class: `sus ${s.out && stamps ? 'out' : ''} ${s.fits && stamps ? 'fits' : ''}` },
    el('img', { src: s.img, alt: s.name }),
    el('div', { class: 'cap' }, el('b', {}, s.name), el('small', {}, s.who)),
    hunch && s.hunch !== undefined ? el('div', { class: 'hn' }, el('b', {}, s.hunch), el('small', {}, s.hunch === 1 ? 'hunch' : 'hunches')) : null,
    s.out && stamps ? el('div', { class: 'stamp red' }, 'RULED OUT') : null,
    s.fits && stamps ? el('div', { class: 'stamp green' }, 'FITS ALL') : null)));
}

function drawCard(app) {
  const d = app.data, wrap = app.dm.querySelector('.dm-cardwrap'), banner = app.dm.querySelector('.dm-banner');
  if (!wrap) return;
  app.gen.card++;
  const keep = {};
  wrap.querySelectorAll('input[data-keep]').forEach((i) => { keep[i.dataset.keep] = { v: i.value, f: document.activeElement === i }; });
  wrap.innerHTML = '';
  banner.innerHTML = '';
  const live = liveFile(d);
  if (app.browse && (!d.files[app.browse] || app.browse === live)) app.browse = null;
  if (app.browse) {
    const meta = fileMeta(d, live);
    const qOpen = d.view && d.view.kind === 'q' && d.view.phase !== 'revealed' && !(d.view.mine);
    banner.append(el('div', { class: `bn ${qOpen ? 'hot' : ''}` },
      el('span', {}, `Reading ${fileMeta(d, app.browse).file}. ${qOpen ? 'A question is open in' : 'The class is in'} ${meta.file}.`),
      el('button', { onclick: () => { app.browse = null; app.sig.card = null; app.sig.bar = null; update(app, app.data); } }, 'BACK TO THE LIVE FILE →')));
    wrap.append(browseCard(app, app.browse));
    return;
  }
  const v = d.view;
  const typing = [];
  let node;
  if (!v) return;
  if (v.kind === 'lobby') node = lobbyCard(app, v, typing);
  else if (v.kind === 'story') node = storyCard(app, v, typing);
  else if (v.kind === 'case') node = caseCard(app, v, typing);
  else if (v.kind === 'q') node = questionCard(app, v, typing);
  else if (v.kind === 'stand') node = standCard(app, v, typing);
  else if (v.kind === 'final') node = finalCard(app, v, typing);
  wrap.append(node);
  wrap.querySelectorAll('input[data-keep]').forEach((i) => {
    const k = keep[i.dataset.keep]; if (k) { i.value = k.v; if (k.f) i.focus(); }
  });
  const gen = app.gen.card;
  node.addEventListener('click', (e) => { if (!e.target.closest('button,input,figure,a')) app.skip = gen; });
  typeAll(app, typing);
}

function para(key, text, typing, opts) {
  const p = el('p', {});
  typing.push({ node: p, key, text, opts });
  return p;
}

function lobbyCard(app, v, typing) {
  const d = app.data;
  const boot = el('div', { class: 'boot' }, v.boot.map((t, i) => { const n = el('div', {}); typing.push({ node: n, key: `boot${i}`, text: `> ${t}`, opts: { maxMs: 900, msPerChar: 14 } }); return n; }));
  if (d.role === 'host') {
    return cardShell({ file: 'SESSION.LOG', title: 'Connect to the archive', color: 'slate' },
      el('div', { class: 'cardBody' }, boot,
        el('div', { class: 'joinBig' },
          el('div', { class: 'k' }, 'ON YOUR LAPTOP, GO TO'),
          el('div', { class: 'url' }, `${location.host}${d.room.join}`),
          el('div', { class: 'k' }, 'AND TYPE THE ROOM CODE'),
          el('div', { class: 'code' }, d.room.code.split('').map((c) => el('span', {}, c))),
          el('p', { class: 'small' }, 'Work in pairs: one laptop, both names. Pick a colour and you are in.'))));
  }
  return cardShell({ file: 'SESSION.LOG', title: 'Access granted', color: 'slate' },
    el('div', { class: 'cardBody' }, boot,
      para('lobby-wait', `Welcome, ${d.me ? d.me.label : 'archaeologists'}. Stand by: the lead archaeologist will open the first recovered file.`, typing),
      el('p', { class: 'small dim' }, 'Keep this page open. Everything you need appears here.')));
}

function storyCard(app, v, typing) {
  const d = app.data;
  return cardShell(fileMeta(d, 'intro'),
    el('div', { class: 'cardBody' },
      v.paras.slice(0, 2).map((t, i) => para(`story${i}`, t, typing, { maxMs: 4200 })),
      figure(app, v.fig, 'wide'),
      v.paras.slice(2).map((t, i) => para(`story${i + 2}`, t, typing, { maxMs: 4200 })),
      el('h3', { class: 'lbl' }, 'THE SUSPECTS'),
      suspectsRow(app, v.suspects)));
}

function caseCard(app, v, typing) {
  const d = app.data;
  const meta = fileMeta(d, `e${v.case}`);
  const dec = el('div', { class: 'decryptOnce' });
  const k = `case${v.case}-dec`;
  if (!app.typed.get(k)) {
    dec.append(el('div', { class: 'k' }, `> DECRYPTING ${meta.file}`), el('div', { class: 'bar' }, el('i', {})));
    setTimeout(() => { app.typed.set(k, 1e6); saveTyped(app); dec.classList.add('done'); }, 1800);
  } else dec.classList.add('done');
  return cardShell(meta,
    el('div', { class: 'cardBody' }, dec,
      el('div', { class: 'casePhoto', style: `background-image:url('${v.photo}')` }, el('span', {}, `CASE FILE ${v.roman}`)),
      v.paras.map((t, i) => para(`case${v.case}-${i}`, t, typing, { maxMs: 3400 })),
      el('div', { class: `figs n${v.figs.length}` }, v.figs.map((f) => figure(app, f))),
      v.table ? tableEl(v.table) : null));
}

function questionCard(app, v, typing) {
  const d = app.data;
  const fk = liveFile(d) || 'intro';
  const meta = fileMeta(d, fk);
  const mine = v.mine || app.pending[v.qid];
  const rev = v.reveal;
  const head = el('div', { class: 'qhead' },
    el('span', {}, v.qkind === 'hunch' ? 'YOUR HUNCH · NO POINTS' : `QUESTION ${v.n} OF ${v.total}`),
    v.qkind === 'verdict' ? el('span', { class: 'vtag' }, 'VERDICT') : null,
    el('button', { class: 'jt', onclick: (e) => { const b = e.currentTarget.closest('.card').querySelector('.journal'); b.classList.toggle('open'); } }, 'JOURNAL TEXT'));
  const journal = el('div', { class: 'journal' }, (d.files[fk] ? d.files[fk].paras : []).map((t) => el('p', {}, t)));
  const qtext = el('h2', { class: 'qtext' });
  typing.push({ node: qtext, key: `q-${v.qid}`, text: v.q, opts: { maxMs: 1500, msPerChar: 18 } });
  const dec = el('div', { class: 'decrypt' }, el('span', {}, '> DECRYPTING QUESTION '), el('span', { class: 'pct' }, '0%'), el('span', { class: 'bar' }, el('i', {})));

  let answer;
  if (v.qkind === 'num') {
    if (rev) {
      answer = el('div', { class: 'numRev' }, el('div', { class: 'k' }, 'THE ANSWER'), el('div', { class: 'big' }, rev.show),
        d.role === 'student' ? el('div', { class: `you ${mine && mine.ok ? 'ok' : 'no'}` }, mine ? `You sent ${mine.given}` : 'No answer sent') : null);
    } else if (d.role === 'student') {
      if (mine) answer = el('div', { class: `locked ${v.mine ? 'sent' : ''}` }, el('div', { class: 'k' }, v.mine ? 'LOCKED IN' : 'SENDING…'), el('div', { class: 'big' }, mine.given || mine.value), el('small', {}, v.mine ? 'Wait for the reveal.' : 'Hold on a second.'));
      else {
        const inp = el('input', { type: 'text', inputmode: 'decimal', placeholder: 'type a number', 'data-keep': `num-${v.qid}`, autocomplete: 'off' });
        const send = () => {
          const val = inp.value.trim(); if (!val) return;
          const q = inp.closest('.dm-q'); if (!q || !q.classList.contains('live')) return;
          app.pending[v.qid] = { given: val, value: val, sent: Date.now() }; app.send('answer', { qid: v.qid, value: val });
          app.sig.card = null; update(app, app.data);
        };
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
        answer = el('div', { class: 'numIn' }, el('label', {}, `Your answer${v.unit ? ` (${v.unit})` : ''}`),
          el('div', { class: 'row' }, inp, el('button', { class: 'send', onclick: send }, 'SEND')));
      }
    } else {
      answer = el('div', { class: 'numHost' }, el('div', { class: 'k' }, 'TYPE A NUMBER'), el('div', { class: 'big' }, v.unit || '#'), el('small', {}, 'Answers show next to each group after the reveal.'));
    }
  } else {
    const longOpts = Math.max(...v.opts.map((o) => o.text.length)) > 40;
    answer = el('div', { class: `tiles n${v.opts.length} ${longOpts ? 'long' : ''}` }, v.opts.map((o) => {
      const isMine = mine && mine.opt === o.i;
      const right = rev && rev.right === o.i;
      const cls = ['tile', `t-${o.shape}`, isMine ? 'mine' : '', rev ? (right ? 'right' : 'wrong') : '', rev && v.qkind === 'hunch' ? 'hunch' : ''].join(' ');
      return el('button', {
        class: cls, disabled: d.role !== 'student' || !!mine || !!rev,
        onclick: (e) => {
          if (app.pending[v.qid] || v.mine) return;
          const q = e.currentTarget.closest('.dm-q'); if (!q || !q.classList.contains('live')) return;
          app.pending[v.qid] = { opt: o.i, given: o.text, value: o.i, sent: Date.now() }; app.send('answer', { qid: v.qid, value: o.i });
          app.sig.card = null; update(app, app.data);
        },
      }, el('span', { class: 'sh' }, SHAPE_GLYPH[o.shape]), el('span', { class: 'tx' }, o.text),
        rev && rev.counts ? el('span', { class: 'cnt', title: 'groups that chose this' }, rev.counts[o.i]) : null,
        isMine && !rev ? el('span', { class: 'lockTag' }, v.mine ? 'LOCKED IN' : 'SENDING…') : null,
        right && v.qkind !== 'hunch' ? el('span', { class: 'okTag' }, '✓') : null);
    }));
  }

  let result = null;
  if (rev) {
    let verdictLine;
    if (v.qkind === 'hunch') verdictLine = el('div', { class: 'res neutral' }, el('b', {}, 'HUNCHES LOGGED'), el('span', {}, 'No points for a hunch. Now follow the evidence.'));
    else if (d.role === 'student') {
      verdictLine = mine && mine.ok
        ? el('div', { class: 'res ok' }, el('b', {}, 'DATA BLOCK RESTORED'), el('span', { class: 'pts' }, `+${fmt(mine.pts)}`))
        : el('div', { class: 'res no' }, el('b', {}, mine ? 'DATA CORRUPTION DETECTED' : 'NO ANSWER LOGGED'), el('span', {}, mine ? `You said ${mine.given}.` : ''));
    } else verdictLine = el('div', { class: 'res neutral' }, el('b', {}, `${rev.n_right} OF ${rev.of}`), el('span', {}, 'groups got it right'));
    const note = el('p', {});
    if (rev.note) typing.push({ node: note, key: `note-${v.qid}`, text: rev.note, opts: { maxMs: 2200 } });
    result = el('div', { class: 'result' }, verdictLine, rev.note ? el('div', { class: 'note' }, el('span', { class: 'k' }, 'JOURNAL NOTE'), note) : null);
  } else if (d.role === 'student' && mine && v.qkind !== 'num') {
    result = el('div', { class: 'result' }, v.mine
      ? el('div', { class: 'res wait sent' }, el('b', {}, 'LOCKED IN'), el('span', {}, 'Wait for the reveal.'))
      : el('div', { class: 'res wait' }, el('b', {}, 'SENDING…'), el('span', {}, 'Hold on a second.')));
  }
  if (d.flash && d.role === 'student' && !mine) result = el('div', { class: 'result' }, el('div', { class: 'res no' }, el('b', {}, 'NOT SENT'), el('span', {}, d.flash)));

  const figs = v.figs.length || v.table ? el('div', { class: `qfigs n${v.figs.length}` }, v.figs.map((f) => figure(app, f)), v.table ? tableEl(v.table) : null) : null;
  const sus = v.suspects ? suspectsRow(app, v.suspects, { stamps: v.qkind === 'verdict' && !!rev, hunch: v.qkind === 'hunch' && !!rev }) : null;
  const main = el('div', { class: 'qmain' }, qtext, dec, answer, result);
  return cardShell(meta,
    el('div', { class: `cardBody dm-q ${figs ? 'withFigs' : 'noFigs'} ${rev ? 'revealed' : ''} ph-${v.phase}`, 'data-qid': v.qid },
      head, journal,
      el('div', { class: 'qgrid' }, figs, main),
      sus));
}

function standCard(app, v, typing) {
  const d = app.data;
  const meta = fileMeta(d, `e${v.case}`);
  const take = el('p', { class: 'take' });
  typing.push({ node: take, key: `take${v.case}`, text: v.takeaway, opts: { maxMs: 2600 } });
  let side;
  if (d.role === 'host') {
    side = el('ol', { class: 'standings' }, (v.table || []).map((g) => el('li', { style: `--c:${g.color}` },
      el('span', { class: 'rk' }, g.rank), el('span', { class: 'ic', html: g.icon }), el('span', { class: 'nm' }, g.label), el('span', { class: 'pt' }, fmt(g.pts)))));
  } else if (d.me) {
    side = el('div', { class: 'myRank' }, el('div', { class: 'k' }, 'YOUR STANDING'),
      el('div', { class: 'big' }, d.me.rank ? ord(d.me.rank) : '–'), el('div', {}, `of ${d.me.of} groups · ${fmt(d.me.pts)} points`));
  }
  return cardShell(meta,
    el('div', { class: 'cardBody standBody' },
      el('div', { class: 'stampBig green' }, `${meta.file} RESTORED`),
      el('div', { class: 'k' }, 'WHAT THIS FILE SHOWS'), take,
      el('div', { class: 'standGrid' }, side, el('div', {}, el('div', { class: 'k' }, 'SUSPECT BOARD'), suspectsRow(app, v.suspects)))));
}

function finalCard(app, v, typing) {
  const d = app.data;
  const meta = fileMeta(d, 'verdict');
  const line = el('p', { class: 'take' });
  typing.push({ node: line, key: 'final-line', text: 'Isotopes, speed and scale all point the same way: the CO₂ came from burning fossil fuels.', opts: { maxMs: 2600 } });
  let left;
  if (d.role === 'host') {
    const order = [1, 0, 2];
    left = el('div', { class: 'podium' }, order.map((i) => {
      const g = v.podium[i]; if (!g) return el('div', { class: 'pod empty' });
      return el('div', { class: `pod p${i + 1}`, style: `--c:${g.color}` }, el('span', { class: 'ic', html: g.icon }), el('b', {}, g.label),
        el('div', { class: 'blk' }, el('span', { class: 'n' }, i + 1), el('span', { class: 'pt' }, fmt(g.pts))));
    }));
  } else if (d.me) {
    left = el('div', { class: 'myRank' }, el('div', { class: 'k' }, 'FINAL STANDING'),
      el('div', { class: 'big' }, d.me.rank ? ord(d.me.rank) : '–'), el('div', {}, `of ${d.me.of} groups · ${fmt(d.me.pts)} points`));
  }
  return cardShell(meta,
    el('div', { class: 'cardBody finalBody' },
      el('div', { class: 'stampBig red' }, 'CASE CLOSED'), line,
      el('div', { class: 'finalGrid' }, left,
        el('div', {}, el('div', { class: 'k' }, 'YOUR HUNCHES AT THE START'), suspectsRow(app, v.suspects, { hunch: true }),
          el('div', { class: 'k' }, 'DEBRIEF'), el('ol', { class: 'debrief' }, v.debrief.map((t) => el('li', {}, t))),
          d.role === 'host' ? el('button', { class: 'btn', onclick: () => app.send('export') }, '⭳ RESULTS TO EXCEL') : null))));
}

function browseCard(app, key) {
  const d = app.data, f = d.files[key], meta = fileMeta(d, key);
  return cardShell(meta,
    el('div', { class: 'cardBody' },
      f.paras.map((t) => el('p', {}, t)),
      f.figs.length ? el('div', { class: `figs n${f.figs.length}` }, f.figs.map((g) => figure(app, g))) : null,
      f.table ? tableEl(f.table) : null,
      f.log.length ? el('div', { class: 'log' }, el('div', { class: 'k' }, 'RESTORED DATA BLOCKS'),
        f.log.map((x) => el('div', { class: 'qa' }, el('span', { class: 'q' }, x.q), el('span', { class: 'a' }, x.a)))) : null,
      f.takeaway ? el('div', { class: 'note' }, el('span', { class: 'k' }, 'WHAT THIS FILE SHOWS'), el('p', {}, f.takeaway)) : null));
}

/* ---------------------------------------------------------------- archive */
function drawArchive(app) {
  const d = app.data, box = app.dm.querySelector('.dm-archive');
  if (!box) return;
  box.innerHTML = '';
  const items = d.archive || [];
  box.append(el('div', { class: 'ah' }, el('span', {}, 'SECURE ARCHIVE'), el('small', {}, `${items.length} ${items.length === 1 ? 'FILE' : 'FILES'}`)));
  if (!items.length) box.append(el('p', { class: 'empty' }, 'Recovered figures appear here.'));
  for (const it of items) {
    box.append(el('div', { class: 'pol', onclick: () => openOverlay(app, { kind: 'fig', fig: it }) },
      it.new ? el('span', { class: 'new' }, 'NEW') : null,
      it.table ? el('div', { class: 'tthumb' }, tableEl(it.table)) : el('img', { src: it.src, alt: it.title, loading: 'lazy' }),
      el('div', { class: 'pt' }, it.title.toUpperCase())));
  }
}

/* ---------------------------------------------------------------- host controls */
function drawControls(app) {
  const d = app.data, box = app.dm.querySelector('.dm-controls');
  if (!box) return;
  box.innerHTML = '';
  const v = d.view || {}, s = d.step || {};
  const btn = (label, type, cls = '', extra = {}) => el('button', { class: `btn ${cls}`, onclick: () => app.send(type, extra), disabled: extra.disabled }, label);
  const back = btn('← BACK', 'back', 'back', { disabled: s.stage !== 'run' || s.i === 0 });
  const kids = [];
  if (v.kind === 'lobby') kids.push(btn(`▶ START THE CASE`, 'start', 'primary'));
  else if (v.kind === 'story') kids.push(back, btn('YOUR HUNCH →', 'next', 'primary'));
  else if (v.kind === 'case') kids.push(back, btn('FIRST QUESTION →', 'next', 'primary'));
  else if (v.kind === 'q') {
    kids.push(back);
    if (v.phase === 'revealed') kids.push(btn('↺ RUN AGAIN', 'replay'), btn(nextLabel(d), 'next', 'primary'));
    else {
      kids.push(btn('+15 s', 'more'));
      if (v.phase !== 'closed') kids.push(btn('STOP ANSWERS', 'close'));
      kids.push(btn('REVEAL THE ANSWER', 'reveal', 'primary'));
    }
  } else if (v.kind === 'stand') kids.push(back, btn(v.case < 4 ? `OPEN FILE ${['', 'II', 'III', 'IV'][v.case]} →` : 'TO THE VERDICT →', 'next', 'primary'));
  else if (v.kind === 'final') kids.push(back, btn('⭳ RESULTS TO EXCEL', 'export', 'primary'));
  box.append(el('div', { class: 'in' }, el('span', { class: 'hint' }, s.stage === 'run' ? `STEP ${s.i + 1} / ${s.n} · → next · ← back` : 'GROUPS JOIN ON THEIR LAPTOPS'), ...kids));
}
function nextLabel(d) {
  const s = d.step;
  if (s.i + 1 >= s.n) return 'NEXT →';
  const j = d.jump ? d.jump[s.i + 1] : '';
  if (/restored/i.test(j)) return 'CLOSE THE FILE →';
  if (/podium/i.test(j)) return 'CLOSE THE CASE →';
  return 'NEXT QUESTION →';
}

/* ---------------------------------------------------------------- status line */
function statusText(app) {
  const d = app.data, v = d.view || {};
  const st = qState(app);
  const host = d.role === 'host';
  if (v.kind === 'lobby') return host ? `> WAITING FOR ARCHAEOLOGISTS TO CONNECT · ${(d.groups || []).length} CONNECTED` : '> CONNECTED · AWAITING THE LEAD ARCHAEOLOGIST';
  if (v.kind === 'story') return '> INTRO.LOG RECOVERED';
  if (v.kind === 'case') return `> DECRYPTING ${fileMeta(d, `e${v.case}`).file} ... OK`;
  if (v.kind === 'stand') return `SUCCESS: ${fileMeta(d, `e${v.case}`).file} RESTORED.`;
  if (v.kind === 'final') return '> CASE CLOSED.';
  if (v.kind === 'q') {
    if (v.phase === 'revealed') {
      if (host || v.qkind === 'hunch') return `> VERIFIED · ${v.reveal.n_right} OF ${v.reveal.of} DATA BLOCKS RESTORED`;
      return v.mine && v.mine.ok ? `SUCCESS: DATA BLOCK RESTORED. +${fmt(v.mine.pts)}` : 'ERROR: DATA CORRUPTION DETECTED.';
    }
    if (v.phase === 'ready') return '> DECRYPTING QUESTION ...';
    if (v.phase === 'closed' || (st && st.ph === 'closed')) return '> INPUT CLOSED · AWAITING VERIFICATION';
    if (!host && v.mine) return '> ANSWER LOCKED IN · AWAITING VERIFICATION';
    if (!host && app.pending[v.qid]) return '> SENDING ANSWER ...';
    return '_AWAITING_INPUT';
  }
  return '_AWAITING_INPUT';
}
function drawStatus(app) {
  const f = app.dm.querySelector('.dm-status');
  if (!f) return;
  const msg = f.querySelector('.msg'), srv = f.querySelector('.srv');
  const t = statusText(app);
  app.gen.status++;
  msg.className = `msg ${/^SUCCESS/.test(t) ? 'ok' : /^ERROR/.test(t) ? 'err' : ''}`;
  app.typed.delete(`status:${t}`);
  typeInto(app, msg, `status:${t}`, t, { maxMs: 700, msPerChar: 12, region: 'status', sound: false });
  srv.textContent = `COLUMBIA_SERVER_V7.2 · ROOM ${app.data.room.code}${app.data.room.title ? ` · ${app.data.room.title}` : ''}`;
}

/* ---------------------------------------------------------------- overlays */
function openOverlay(app, o) { app.overlay = o; app.sig.overlay = null; update(app, app.data); }
function closeOverlay(app) { if (!app.overlay) return; app.overlay = null; app.confirm = null; app.sig.overlay = null; if (app.data) update(app, app.data); }

function drawOverlay(app) {
  const box = app.dm.querySelector('.dm-overlay');
  if (!box) return;
  const o = app.overlay, d = app.data;
  box.innerHTML = '';
  box.classList.toggle('hidden', !o);
  if (!o) return;
  box.onclick = (e) => { if (e.target === box) closeOverlay(app); };
  const close = el('button', { class: 'x', onclick: () => closeOverlay(app) }, 'CLOSE ×');
  let body;
  if (o.kind === 'fig') {
    const f = o.fig;
    body = el('div', { class: 'sheet figSheet' }, el('div', { class: 'sh' }, el('span', {}, f.title.toUpperCase()), close),
      f.table ? tableEl(f.table) : el('img', { src: f.src, alt: f.title }));
  } else if (o.kind === 'suspects') {
    body = el('div', { class: 'sheet' }, el('div', { class: 'sh gold' }, el('span', {}, 'SUSPECTS.LOG · THE SUSPECT BOARD'), close),
      el('p', {}, 'Three explanations are on the table. A verdict question stamps a suspect RULED OUT when the evidence says it cannot be the cause.'),
      suspectsRow(app, d.suspects));
  } else if (o.kind === 'join') {
    body = el('div', { class: 'sheet joinSheet' }, el('div', { class: 'sh' }, el('span', {}, 'HOW STUDENTS JOIN'), close),
      el('div', { class: 'joinBig' }, el('div', { class: 'k' }, 'ON YOUR LAPTOP, GO TO'), el('div', { class: 'url' }, `${location.host}${d.room.join}`),
        el('div', { class: 'k' }, 'AND TYPE THE ROOM CODE'), el('div', { class: 'code' }, d.room.code.split('').map((c) => el('span', {}, c)))));
  } else if (o.kind === 'menu') {
    const sure = (k, label, type) => el('button', { class: `mi ${app.confirm === k ? 'danger' : ''}`, onclick: () => {
      if (app.confirm === k) { app.confirm = null; app.send(type); closeOverlay(app); } else { app.confirm = k; app.sig.overlay = null; update(app, app.data); }
    } }, app.confirm === k ? `${label}: click again to confirm` : label);
    const sel = el('select', { class: 'jump' }, el('option', { value: '' }, 'Jump to a step…'), (d.jump || []).map((t, i) => el('option', { value: i }, `${i + 1}. ${t}`)));
    body = el('div', { class: 'sheet menuSheet' }, el('div', { class: 'sh' }, el('span', {}, `ROOM ${d.room.code}${d.room.title ? ` · ${d.room.title}` : ''} · ${d.room.version.toUpperCase()} VERSION`), close),
      el('div', { class: 'menu' },
        el('div', { class: 'row' }, sel, el('button', { class: 'mi', onclick: () => { if (sel.value !== '') { app.send('jump', { i: Number(sel.value) }); closeOverlay(app); } } }, 'GO')),
        el('button', { class: 'mi', onclick: () => openOverlay(app, { kind: 'join' }) }, 'Show how students join'),
        el('button', { class: 'mi', onclick: () => { app.send('export'); } }, '⭳ Results to Excel'),
        el('button', { class: 'mi', onclick: () => { app.send('lobby'); closeOverlay(app); } }, 'Back to the lobby (keeps the points)'),
        sure('clear', 'Clear all answers and points', 'clear'),
        sure('close', 'Close this room for good', 'close_room'),
        el('a', { class: 'mi', href: '/', target: '_top' }, 'FroSci Seminar Kit home')));
  }
  box.append(body);
}

/* ---------------------------------------------------------------- host setup page */
function drawSetup(app, d) {
  const term = app.dm.querySelector('.dm-term');
  if (app.sig.setup) {
    const list = term.querySelector('.recent');
    if (list) fillRecent(app, list, d);
    return;
  }
  app.sig.setup = '1';
  term.innerHTML = '';
  const typing = [];
  const boot = el('div', { class: 'boot' }, d.boot.map((t, i) => { const n = el('div', {}); typing.push({ node: n, key: `sboot${i}`, text: `> ${t}`, opts: { maxMs: 700, msPerChar: 12 } }); return n; }));
  const name = el('input', { type: 'text', placeholder: 'Section 22', maxlength: 60, class: 'in' });
  let version = 'short', speed = 'standard';
  const radio = (opts, cur, set) => el('div', { class: 'seg' }, opts.map(([v, l]) => el('button', { class: `segb ${v === cur ? 'on' : ''}`, onclick: (e) => {
    set(v); e.currentTarget.parentElement.querySelectorAll('.segb').forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on');
  } }, l)));
  const recent = el('div', { class: 'recent' });
  fillRecent(app, recent, d);
  term.append(
    el('div', { class: 'panel' },
      el('div', { class: 'ph' }, el('span', {}, 'COLUMBIA_SERVER_V7.2 · SESSION: LEAD ARCHAEOLOGIST'), el('a', { href: '/', target: '_top' }, '← HOME')),
      el('div', { class: 'pb' },
        el('div', { class: 'title' }, el('small', {}, 'CLIMATE AND US · YEAR 2500'), el('h1', {}, 'Data Mystery')),
        boot,
        d.gone ? el('p', { class: 'err' }, `Room ${d.gone} is closed or has expired. Rooms are kept for 24 hours.`) : null,
        el('p', { class: 'lede' }, 'Pairs restore four corrupted journal files and judge three suspects: volcanoes, forest fires and fossil fuels. You open each file; students read it on their own laptops and answer against the clock. Right answers earn up to 1,000 points, more for answering sooner.'),
        el('label', {}, 'ROOM NAME'), name,
        el('label', {}, 'VERSION'), radio([['short', `Short · ${d.versions.short} questions · about 30 min`], ['long', `Long · ${d.versions.long} questions · about 45 min`]], version, (v) => { version = v; }),
        el('label', {}, 'ANSWER TIME'), radio([['standard', 'Standard'], ['relaxed', 'Relaxed (+50%)']], speed, (v) => { speed = v; }),
        el('button', { class: 'go', onclick: (e) => { e.currentTarget.disabled = true; e.currentTarget.textContent = 'OPENING THE ARCHIVE…'; app.send('create', { title: name.value, version, speed }); } }, '▶ START THE ROOM'),
        el('label', {}, 'OPEN A ROOM FROM THE LAST 24 HOURS'), recent,
        el('p', { class: 'credits' }, d.credits))));
  typeAll(app, typing, 'setup');
}
function fillRecent(app, list, d) {
  const s = JSON.stringify(d.recent);
  if (list.dataset.sig === s) return;
  list.dataset.sig = s;
  list.innerHTML = '';
  if (!d.recent.length) list.append(el('p', { class: 'dim' }, 'No rooms yet.'));
  for (const r of d.recent) {
    list.append(el('div', { class: 'rr' }, el('b', {}, r.code), el('span', {}, r.title || ''), el('small', {}, `${r.groups} groups · ${r.when}`),
      el('button', { onclick: () => app.send('open', { code: r.code }) }, 'OPEN BOARD')));
  }
}

/* ---------------------------------------------------------------- student join */
function drawJoin(app, d) {
  const term = app.dm.querySelector('.dm-term');
  const stage = `${d.stage}:${d.code || ''}`;
  if (app.sig.join === stage) {
    const err = term.querySelector('.err');
    if (err) { err.textContent = d.error || ''; err.classList.toggle('hidden', !d.error); }
    const go = term.querySelector('.go'); if (go && d.error) { go.disabled = false; go.textContent = go.dataset.label; }
    return;
  }
  app.sig.join = stage;
  term.innerHTML = '';
  const typing = [];
  const boot = el('div', { class: 'boot' }, d.boot ? d.boot.map((t, i) => { const n = el('div', {}); typing.push({ node: n, key: `jboot${i}`, text: `> ${t}`, opts: { maxMs: 700, msPerChar: 12 } }); return n; }) : []);
  const err = el('p', { class: `err ${d.error ? '' : 'hidden'}` }, d.error || '');
  let body;
  if (d.stage === 'code') {
    const code = el('input', { type: 'text', class: 'codeIn', maxlength: 4, placeholder: 'ABCD', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
    const go = el('button', { class: 'go', 'data-label': 'CONNECT →', onclick: () => {
      const c = code.value.trim().toUpperCase(); if (c.length < 4) { err.textContent = 'The code has four letters.'; err.classList.remove('hidden'); return; }
      go.disabled = true; go.textContent = 'CONNECTING…'; app.send('code', { code: c });
    } }, 'CONNECT →');
    code.addEventListener('input', () => { code.value = code.value.toUpperCase().replace(/[^A-Z]/g, ''); });
    code.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
    body = [el('label', {}, 'ROOM CODE (ON THE BOARD)'), code, go, err];
    setTimeout(() => code.focus(), 50);
  } else {
    const n1 = el('input', { type: 'text', class: 'in', placeholder: 'First name', maxlength: 40 });
    const n2 = el('input', { type: 'text', class: 'in', placeholder: 'First name (leave empty if you work alone)', maxlength: 40 });
    let color = LS.get('dmColor', d.palette[5].hex);
    const sw = el('div', { class: 'swatches' }, d.palette.map((p) => el('button', { class: `sw ${p.hex === color ? 'on' : ''}`, title: p.name, 'aria-label': p.name, style: `background:${p.hex}`, onclick: (e) => {
      color = p.hex; LS.set('dmColor', color); sw.querySelectorAll('.sw').forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on');
    } })));
    const go = el('button', { class: 'go', 'data-label': 'JOIN THE INVESTIGATION →', onclick: () => {
      if (!n1.value.trim()) { err.textContent = 'Type at least one name.'; err.classList.remove('hidden'); n1.focus(); return; }
      go.disabled = true; go.textContent = 'JOINING…'; app.send('join', { n1: n1.value, n2: n2.value, color });
    } }, 'JOIN THE INVESTIGATION →');
    [n1, n2].forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); }));
    body = [el('div', { class: 'roomline' }, el('b', {}, d.code), el('span', {}, d.title || '')),
      el('label', {}, 'YOUR NAME'), n1, el('label', {}, "PARTNER'S NAME"), n2,
      el('label', {}, 'YOUR COLOUR ON THE BOARD'), sw, go, err,
      el('button', { class: 'link', onclick: () => app.send('leave') }, '← a different room code')];
    setTimeout(() => n1.focus(), 50);
  }
  term.append(el('div', { class: 'panel narrow' },
    el('div', { class: 'ph' }, el('span', {}, 'COLUMBIA_SERVER_V7.2 · REMOTE ACCESS')),
    el('div', { class: 'pb' }, el('div', { class: 'title' }, el('small', {}, 'CLIMATE AND US · YEAR 2500'), el('h1', {}, 'Data Mystery')), boot, ...body)));
  typeAll(app, typing, 'setup');
  if (isPhone() && !app.phoneOk && !app.dm.querySelector('.dm-gate')) drawGate(app);
}

/* ---------------------------------------------------------------- entry point */
export default function (component) {
  const { data, setTriggerValue, parentElement } = component;
  let app = parentElement.__dm;
  if (!app) { app = makeApp(parentElement); parentElement.__dm = app; }
  app.setTrigger = setTriggerValue;
  if (data) update(app, data);
}
