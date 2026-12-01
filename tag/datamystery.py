"""Data Mystery: a live, Kahoot-style case for Climate and Us.

The year is 2500. Pairs of data archaeologists restore four journal files to find out what drove
the late-20th-century rise in CO₂: volcanoes, forest fires or fossil fuels.

The board (projector) is the host's screen: the story, each figure and question, a clock, and the
list of groups on the left. Pairs scan the QR code and answer on a phone. The host reveals each
answer with a click; the board then shows which groups got it right and the points they earned.
"""
from __future__ import annotations

import io
import time

import streamlit as st

from tag import icons, rooms, ui
from tag import oc_content as C
from tag import oc_logic as L
from tag.store import get_store

PATH = "data-mystery"
KIND = "datamystery"
TITLE = C.TITLE
ASSETS = ui.IMG

# Kahoot's four answer colours and shapes
SHAPES = [("tri", "#E21B3C", "▲"), ("dia", "#1368CE", "◆"), ("cir", "#D89E00", "●"), ("sq", "#26890C", "■")]

CSS = """
<style>
:root {--term:#0B1A12; --phos:#7CF0A3; --amber2:#F2B705; --ok:#1E7B46; --ok-bg:#E3F5EA; --no:#B4282C; --no-bg:#FCE9E8;}
.oc-mono {font-family:ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;}

/* hero: the ruins of Columbia, seen through a recovered archive */
.oc-hero {position:relative; border-radius:18px; overflow:hidden; min-height:300px; display:flex; align-items:flex-end;
          background-color:#0b1a12; background-size:cover; background-position:center 35%; box-shadow:0 10px 30px rgba(12,35,64,.2);}
.oc-hero::before {content:""; position:absolute; inset:0;
  background:repeating-linear-gradient(0deg, rgba(0,0,0,.16) 0 2px, transparent 2px 4px),
             linear-gradient(180deg, rgba(11,26,18,.25) 0%, rgba(11,26,18,.92) 100%);}
.oc-hero.ruin {filter:none;}
.oc-hero .in {position:relative; padding:1.3rem 1.6rem 1.2rem; color:#fff; width:100%;}
.oc-hero .k {font-family:ui-monospace, Menlo, Consolas, monospace; color:var(--phos); font-size:.9rem; letter-spacing:.08em;}
.oc-hero h1 {font-family:"Barlow Condensed",sans-serif; font-weight:700; font-size:4.2rem; line-height:.95; margin:.15rem 0 .35rem; color:#fff;}
.oc-hero p {margin:.25rem 0 0; font-size:1.18rem; line-height:1.35; opacity:.95; max-width:62rem;}
.oc-hero.small {min-height:150px;} .oc-hero.small h1 {font-size:2.5rem;} .oc-hero.small p {font-size:1rem;}
.oc-cursor::after {content:"_"; animation:oc-blink 1s steps(1) infinite;}
@keyframes oc-blink {50% {opacity:0;}}

/* left list of groups */
.oc-groups {background:#fff; border:1px solid var(--line); border-radius:14px; padding:.55rem .55rem .6rem; box-shadow:0 2px 10px rgba(12,35,64,.05);}
.oc-groups .hd {display:flex; justify-content:space-between; align-items:baseline; padding:.1rem .35rem .45rem;
                font-family:"Barlow Condensed",sans-serif; font-weight:700; font-size:1.3rem; color:var(--navy);}
.oc-groups .hd small {font-family:Barlow,sans-serif; font-weight:500; font-size:.85rem; color:var(--muted);}
.oc-g {display:grid; grid-template-columns:1.6rem 1.7rem minmax(0,1fr) auto; align-items:center; gap:.35rem; padding:.32rem .4rem;
       border-radius:10px; margin-bottom:.22rem; background:var(--panel); border-left:5px solid transparent; transition:background .3s;}
.oc-g .r {font-family:"Barlow Condensed",sans-serif; font-weight:700; color:var(--muted); font-size:1.05rem; text-align:center;}
.oc-g .n {font-size:.98rem; line-height:1.12; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:600; color:var(--ink);}
.oc-g .n small {display:block; font-weight:500; color:var(--muted); font-size:.8rem;}
.oc-g .s {font-family:"Barlow Condensed",sans-serif; font-weight:700; font-size:1.2rem; color:var(--navy); text-align:right; min-width:3.2rem;}
.oc-g .s small {display:block; font-family:Barlow,sans-serif; font-size:.78rem; font-weight:700; line-height:1;}
.oc-g.in {border-left-color:var(--blue); background:#EEF4FB;}
.oc-g.ok {border-left-color:var(--ok); background:var(--ok-bg);} .oc-g.ok .s small {color:var(--ok);}
.oc-g.no {border-left-color:var(--no); background:var(--no-bg);} .oc-g.no .s small {color:var(--no);}
.oc-g.none {opacity:.6;}
.oc-g .st {font-size:.95rem;}
.oc-g .wait {color:var(--muted); letter-spacing:.15em; animation:oc-blink 1.2s steps(1) infinite;}

/* the question strip */
.oc-strip {display:flex; align-items:center; gap:1rem; background:var(--term); color:#fff; border-radius:14px; padding:.55rem 1rem;}
.oc-strip .f {font-family:ui-monospace, Menlo, Consolas, monospace; color:var(--phos); font-size:.95rem; letter-spacing:.04em;}
.oc-strip .f b {color:#fff; font-family:"Barlow Condensed",sans-serif; font-size:1.25rem; letter-spacing:.01em; display:block;}
.oc-strip .sp {flex:1;}
.oc-strip .cnt {text-align:right; font-family:"Barlow Condensed",sans-serif; font-size:1.25rem; line-height:1.05;}
.oc-strip .cnt small {display:block; font-family:Barlow,sans-serif; font-size:.8rem; opacity:.8;}
.oc-q {font-family:"Barlow Condensed",sans-serif; font-weight:600; font-size:2.35rem; line-height:1.12; color:var(--ink); margin:.1rem 0 .1rem;}
.oc-q.phone {font-size:1.6rem;}

/* clock */
.oc-clock {font-family:"Barlow Condensed",sans-serif; font-weight:700; line-height:.9; font-variant-numeric:tabular-nums; text-align:center;
           min-width:6.2rem; color:#fff;}
.oc-clock .t {font-size:3.4rem;} .oc-clock .l {display:block; font-family:Barlow,sans-serif; font-size:.75rem; letter-spacing:.12em;
           text-transform:uppercase; opacity:.8; font-weight:600;}
.oc-clock.warn .t {color:var(--amber2);} .oc-clock.hot .t {color:#FF6B6B; animation:oc-pulse .8s ease-in-out infinite;}
.oc-clock.over .t {color:#FF6B6B;}
.oc-clock.phone {color:var(--navy); min-width:0; text-align:right;} .oc-clock.phone .t {font-size:2.2rem;} .oc-clock.phone .l {font-size:.65rem;}
@keyframes oc-pulse {50% {opacity:.45;}}

/* answer tiles */
.oc-tiles {display:grid; grid-template-columns:1fr 1fr; gap:.6rem;}
.oc-tiles.one {grid-template-columns:1fr;}
.oc-tile {position:relative; display:flex; align-items:center; gap:.75rem; border-radius:12px; padding:.75rem .9rem; min-height:5.2rem;
          color:#fff; font-size:1.32rem; line-height:1.2; font-weight:600; box-shadow:0 4px 0 rgba(0,0,0,.18); overflow:hidden;}
.oc-tile .sh {font-size:1.7rem; flex:none; width:2rem; text-align:center;}
.oc-tile .tx {flex:1;}
.oc-tile .c {position:absolute; right:.5rem; top:.45rem; font-family:"Barlow Condensed",sans-serif; font-weight:700; font-size:1.35rem;
             background:rgba(255,255,255,.92); color:var(--ink); border-radius:999px; min-width:2rem; padding:0 .45rem; text-align:center;}
.oc-tile.rev {padding-right:3rem;}
.oc-tile .bar {position:absolute; left:0; bottom:0; height:6px; background:rgba(255,255,255,.75);}
.oc-tile.dim {opacity:.38; filter:grayscale(.45);}
.oc-tile.right {outline:5px solid #fff; box-shadow:0 0 0 9px var(--ok), 0 6px 18px rgba(0,0,0,.25);}
.oc-tile.right .tx::after {content:"  ✓"; font-weight:800;}

/* numbers */
.oc-num {background:#fff; border:2px dashed var(--line); border-radius:14px; padding:1rem 1.2rem; text-align:center; color:var(--muted);
         font-size:1.2rem;}
.oc-num b {display:block; font-family:"Barlow Condensed",sans-serif; color:var(--navy); font-size:2.3rem;}
.oc-ans {background:var(--ok-bg); border:2px solid var(--ok); border-radius:14px; padding:.8rem 1.1rem;}
.oc-ans .k {font-size:.8rem; letter-spacing:.1em; text-transform:uppercase; color:var(--ok); font-weight:700;}
.oc-ans .v {font-family:"Barlow Condensed",sans-serif; font-weight:700; font-size:2.2rem; color:var(--ink); line-height:1.05;}
.oc-note {background:#FFF8E1; border-left:6px solid var(--amber2); border-radius:10px; padding:.6rem .9rem; font-size:1.12rem; line-height:1.35;}
.oc-note .k {font-family:ui-monospace, Menlo, Consolas, monospace; font-size:.8rem; color:#8A5A00; letter-spacing:.06em; display:block;}
.oc-score {display:flex; gap:.6rem; align-items:center; font-size:1.05rem; color:var(--muted);}
.oc-score b {font-family:"Barlow Condensed",sans-serif; font-size:1.6rem; color:var(--navy);}
.oc-ready {font-family:"Barlow Condensed",sans-serif; font-size:2rem; font-weight:700; color:var(--blue); text-align:center; padding:.3rem;}

/* isotope table */
.oc-table {width:100%; border-collapse:collapse; font-size:1.08rem; background:#fff; border-radius:10px; overflow:hidden;}
.oc-table th {background:var(--navy); color:#fff; text-align:left; padding:.35rem .6rem; font-weight:600;}
.oc-table td {padding:.3rem .6rem; border-bottom:1px solid var(--line);}
.oc-table tr:last-child td {font-weight:700; background:#EEF4FB;}

/* suspects */
.oc-sus {display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:.8rem;}
.oc-s {position:relative; border-radius:14px; overflow:hidden; min-height:12rem; background-size:cover; background-position:center;
       display:flex; align-items:flex-end; box-shadow:0 4px 16px rgba(12,35,64,.18);}
.oc-s::before {content:""; position:absolute; inset:0; background:linear-gradient(180deg, rgba(0,0,0,0) 35%, rgba(0,0,0,.82) 100%);}
.oc-s .in {position:relative; padding:.6rem .8rem; color:#fff;}
.oc-s .in b {font-family:"Barlow Condensed",sans-serif; font-size:1.8rem; line-height:1; display:block;}
.oc-s .in span {font-size:.85rem; opacity:.85;}
.oc-s .cnt {position:absolute; right:.6rem; top:.6rem; background:rgba(255,255,255,.92); color:var(--navy); border-radius:999px;
            padding:.15rem .7rem; font-family:"Barlow Condensed",sans-serif; font-weight:700; font-size:1.2rem;}
.oc-s.out {filter:grayscale(1) brightness(.75);}
.oc-s .stamp {position:absolute; left:50%; top:38%; transform:translate(-50%,-50%) rotate(-14deg); border:5px solid #FF4D4D; color:#FF4D4D;
              font-family:"Barlow Condensed",sans-serif; font-weight:700; font-size:2.1rem; letter-spacing:.08em; padding:.05rem .7rem;
              border-radius:8px; background:rgba(0,0,0,.35); white-space:nowrap; animation:oc-stamp .5s ease-out both; filter:none;}
.oc-s .stamp.yes {border-color:var(--phos); color:var(--phos);}
@keyframes oc-stamp {0% {transform:translate(-50%,-50%) rotate(-14deg) scale(2.4); opacity:0;} 100% {transform:translate(-50%,-50%) rotate(-14deg) scale(1); opacity:1;}}
.oc-sus.mini .oc-s {min-height:7.5rem;} .oc-sus.mini .oc-s .in b {font-size:1.35rem;} .oc-sus.mini .oc-s .in span {display:none;}
.oc-sus.mini .stamp {font-size:1.15rem; border-width:3px; top:30%;}

/* case cover */
.oc-cover {display:grid; grid-template-columns:1.05fr 1fr; gap:1rem; align-items:stretch;}
.oc-file {background:var(--term); color:var(--phos); border-radius:14px; padding:1rem 1.2rem; font-family:ui-monospace, Menlo, Consolas, monospace;}
.oc-file .ln {font-size:1rem; opacity:.85;}
.oc-file .bar {height:12px; border:1px solid var(--phos); border-radius:3px; margin:.5rem 0 .7rem; overflow:hidden;}
.oc-file .bar i {display:block; height:100%; background:var(--phos); animation:oc-load 1.6s ease-out both;}
@keyframes oc-load {from {width:0;} to {width:100%;}}
.oc-file h2 {font-family:"Barlow Condensed",sans-serif; color:#fff; font-size:2.7rem; margin:.1rem 0 .4rem; line-height:1;}
.oc-file p {font-family:Barlow,sans-serif; color:#E6F4EA; font-size:1.2rem; line-height:1.4; margin:.3rem 0 0;}
.oc-photo {border-radius:14px; background-size:cover; background-position:center; min-height:18rem; box-shadow:0 6px 20px rgba(12,35,64,.2);}

/* standings and podium */
.oc-lead {display:flex; flex-direction:column; gap:.35rem;}
.oc-lr {display:grid; grid-template-columns:2.4rem 2.2rem minmax(0,1fr) auto; align-items:center; gap:.6rem; background:#fff;
        border:1px solid var(--line); border-radius:12px; padding:.45rem .8rem; font-size:1.2rem; animation:oc-in .5s ease-out both;}
.oc-lr .r {font-family:"Barlow Condensed",sans-serif; font-weight:700; font-size:1.6rem; color:var(--muted); text-align:center;}
.oc-lr .s {font-family:"Barlow Condensed",sans-serif; font-weight:700; font-size:1.7rem; color:var(--navy);}
.oc-lr.top {background:var(--navy); color:#fff; border-color:var(--navy);} .oc-lr.top .r, .oc-lr.top .s {color:var(--amber2);}
@keyframes oc-in {from {transform:translateY(8px); opacity:0;} to {transform:none; opacity:1;}}
.oc-take {background:var(--term); color:#fff; border-radius:12px; padding:.7rem 1rem; font-size:1.2rem; line-height:1.35;}
.oc-take .k {font-family:ui-monospace, Menlo, Consolas, monospace; color:var(--phos); font-size:.85rem; display:block; margin-bottom:.15rem;}
.oc-pod {display:grid; grid-template-columns:1fr 1fr 1fr; align-items:end; gap:.8rem; margin-top:.4rem;}
.oc-p {text-align:center;}
.oc-p .who {font-weight:700; font-size:1.25rem; margin:.25rem 0; line-height:1.15;}
.oc-p .blk {border-radius:12px 12px 4px 4px; color:#fff; font-family:"Barlow Condensed",sans-serif; font-weight:700; display:flex;
            flex-direction:column; align-items:center; justify-content:flex-start; padding-top:.5rem; animation:oc-rise .9s ease-out both;}
.oc-p .blk b {font-size:3rem; line-height:1;} .oc-p .blk span {font-size:1.35rem; opacity:.9;}
.oc-p.p1 .blk {background:#C9A227; height:13rem;} .oc-p.p2 .blk {background:#8E9AAF; height:9.5rem; animation-delay:.2s;}
.oc-p.p3 .blk {background:#A86B3C; height:7rem; animation-delay:.4s;}
@keyframes oc-rise {from {transform:scaleY(0); transform-origin:bottom;} to {transform:scaleY(1); transform-origin:bottom;}}
.oc-hunch {display:flex; flex-direction:column; gap:.3rem; font-size:1.05rem;}
.oc-hunch .row {display:grid; grid-template-columns:7rem 1fr 2rem; gap:.5rem; align-items:center;}
.oc-hunch .b {height:1.1rem; border-radius:6px; background:var(--blue);}
.oc-hunch .row.win .b {background:var(--ok);}
.oc-deb ol {margin:.2rem 0 0 1.2rem; font-size:1.2rem; line-height:1.4;}
.oc-credit {color:var(--muted); font-size:.76rem; line-height:1.35; margin-top:.3rem;}

/* phone */
.oc-me {display:flex; align-items:center; gap:.5rem; font-family:"Barlow Condensed",sans-serif; font-weight:700; font-size:1.3rem; color:var(--navy);}
.oc-me .pts {margin-left:auto; font-size:1.35rem;}
.oc-big {border-radius:16px; padding:1.1rem 1rem; text-align:center; color:#fff; background:var(--navy);}
.oc-big .a {font-size:.9rem; letter-spacing:.1em; text-transform:uppercase; opacity:.85;}
.oc-big .b {font-family:"Barlow Condensed",sans-serif; font-weight:700; font-size:2.5rem; line-height:1.05; margin:.15rem 0;}
.oc-big .c {font-size:1.05rem; opacity:.95; line-height:1.35;}
.oc-big.ok {background:var(--ok);} .oc-big.no {background:var(--no);} .oc-big.wait {background:#3B4A5E;}
[class*="st-key-oc_opt_"] button {min-height:4.4rem; border:0 !important; color:#fff !important; font-weight:600; font-size:1.08rem;
                                   text-align:left; justify-content:flex-start; border-radius:12px; box-shadow:0 4px 0 rgba(0,0,0,.18);}
[class*="st-key-oc_opt_"] button p {font-size:1.08rem !important; line-height:1.25;}
[class*="st-key-oc_opt_tri"] button {background:#E21B3C !important;} [class*="st-key-oc_opt_dia"] button {background:#1368CE !important;}
[class*="st-key-oc_opt_cir"] button {background:#D89E00 !important;} [class*="st-key-oc_opt_sq"] button {background:#26890C !important;}
[class*="st-key-oc_opt_"] button:active {transform:translateY(2px); box-shadow:none;}
[class*="st-key-oc_ctl"] button {min-height:2.9rem; font-size:1.05rem;}
@media (max-width:640px){ .oc-hero h1 {font-size:2.6rem;} .oc-sus {grid-template-columns:1fr 1fr 1fr; gap:.4rem;} .oc-s {min-height:7rem;}
  .oc-s .in b {font-size:1.1rem;} .oc-s .stamp {font-size:1rem; border-width:3px;} .oc-cover {grid-template-columns:1fr;} .oc-photo {min-height:10rem;} }
</style>
"""

# The clock: the server sends how far it is to the opening and to the end; a small ticker keeps the
# digits moving between redraws. The key changes whenever the host adds time, so the ticker re-anchors.
CLOCK_JS = r"""
<script>
(function () {
  if (window.__ocClock) { return; }
  window.__ocClock = true;
  var anchor = {};
  setInterval(function () {
    var els = document.querySelectorAll('.oc-clock');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], k = el.getAttribute('data-k');
      if (!k) { continue; }
      var open = parseFloat(el.getAttribute('data-open')) || 0, end = parseFloat(el.getAttribute('data-end')) || 0;
      if (!(k in anchor)) { anchor[k] = performance.now(); }
      var dt = (performance.now() - anchor[k]) / 1000, t = el.querySelector('.t'), l = el.querySelector('.l');
      var toOpen = open - dt, left = end - dt, txt, lab;
      if (el.getAttribute('data-run') !== '1') { continue; }
      if (toOpen > 0) { txt = String(Math.ceil(toOpen)); lab = 'get ready'; }
      else if (left > 0) { txt = String(Math.ceil(left)); lab = 'seconds'; }
      else { txt = '0'; lab = "time's up"; }
      if (t && t.textContent !== txt) { t.textContent = txt; }
      if (l && l.textContent !== lab) { l.textContent = lab; }
      el.classList.toggle('warn', toOpen <= 0 && left <= 10 && left > 5);
      el.classList.toggle('hot', toOpen <= 0 && left <= 5 && left > 0);
      el.classList.toggle('over', left <= 0);
    }
  }, 200);
})();
</script>
"""


# ---------------------------------------------------------------------------- small pieces
def _base():
    ui.base()
    st.html(CSS)
    st.html(CLOCK_JS, unsafe_allow_javascript=True)


def _img(name: str) -> str:
    try:
        return ui.img_uri(name)
    except Exception:
        return ""


def _photo_css() -> str:
    """Photos as CSS classes, sent once per page so the live parts stay small."""
    rules = [f".oc-hero.pic {{background-image:url({_img('campus.jpg')}); }}",
             f".oc-hero.pic::after {{content:''; position:absolute; inset:0; background:rgba(120,90,40,.25); mix-blend-mode:multiply;}}"]
    for s in C.SUSPECTS:
        rules.append(f".oc-s.{s['id']} {{background-image:url({_img(s['img'])});}}")
    for n, case in C.CASES.items():
        rules.append(f".oc-photo.c{n} {{background-image:url({_img(case['photo'])});}}")
    return "<style>" + "\n".join(rules) + "</style>"


def _sfx(slot, track: str | None = None, hold: float = 4.0):
    """A one-shot sound kept on the page for a few seconds, so the next redraw does not cut it."""
    now = time.time()
    if track:
        n = st.session_state.get("sfx_n", 0) + 1
        st.session_state["sfx_n"] = n
        st.session_state["oc_sfx"] = (f'<audio autoplay preload="auto" data-n="{n}" src="{ui.sound_uri(track)}"></audio>', now + hold)
    held = st.session_state.get("oc_sfx")
    if held and now < held[1]:
        slot.html(held[0])


def _do(code: str, fn, scope: str = "fragment"):
    get_store().update(code, fn)
    st.rerun(scope=scope)


def _fig_path(key: str):
    return ASSETS / C.FIGURES[key][0]


@st.cache_data(show_spinner=False)
def _fig_size(key: str) -> tuple[int, int]:
    from PIL import Image
    with Image.open(_fig_path(key)) as im:
        return im.size


def _fig(key: str, max_h: int, max_w: int = 900, caption: str | None = None):
    """A figure no taller than max_h pixels, so tall graphs do not push the answers off the projector."""
    w, h = _fig_size(key)
    st.image(str(_fig_path(key)), width=int(min(max_w, max_h * w / h)), caption=caption)


def _table_html() -> str:
    t = C.ISOTOPE_TABLE
    head = "".join(f"<th>{h}</th>" for h in t["head"])
    rows = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in t["rows"])
    return f'<table class="oc-table"><tr>{head}</tr>{rows}</table>'


def _case_label(n: int) -> str:
    if n == 0:
        return "RECOVERED FILE"
    if n == 5:
        return "CASE_FILE.LOG"
    return f"{C.CASES[n]['file']}"


def _pair_chip(p: dict, size: int = 22) -> str:
    return icons.svg(p["icon"], p["color"], size)


def _clock(room: dict, qid: str, phone: bool = False) -> str:
    qs = room["oc"]["qs"].get(qid)
    if not qs:
        return ""
    now = time.time()
    ph = L.phase(room, qid, now)
    to_open = qs["start"] - now
    end = qs["start"] + qs["dur"] - now
    run = 1 if ph in ("ready", "open") else 0
    if ph == "ready":
        txt, lab = str(max(1, int(to_open + 0.999))), "get ready"
    elif ph == "open":
        txt, lab = str(int(end + 0.999)), "seconds"
    elif L.all_in(room, qid) and not qs["revealed"]:
        txt, lab = "✓", "all in"
    else:
        txt, lab = "0", "time's up"
    cls = "phone" if phone else ""
    return (f'<div class="oc-clock {cls}" data-k="{room["code"]}:{qid}:{qs["dur"]:.1f}:{qs["closed"]}" data-open="{to_open:.2f}" '
            f'data-end="{end:.2f}" data-run="{run}"><span class="t">{txt}</span><span class="l">{lab}</span></div>')


# ---------------------------------------------------------------------------- board: the list of groups
def _groups_html(room: dict) -> str:
    kind, x = L.step(room)
    qid = x if kind == "q" else None
    now = time.time()
    ph = L.phase(room, qid, now) if qid else None
    q = C.BY_ID.get(qid) if qid else None
    ans = L.answers(room, qid) if qid else {}
    rank = L.ranking(room)
    rows = []
    for pid, pts, r in rank:
        p = room["pairs"][pid]
        a = ans.get(pid)
        cls, status = "", ""
        if qid and ph in ("ready", "open", "closed"):
            if a:
                cls, status = "in", '<span class="st">🔒</span>'
            elif ph == "closed":
                cls, status = "none", '<span class="st">–</span>'
            else:
                status = '<span class="wait">•••</span>'
        elif qid and ph == "revealed":
            if q["kind"] == "hunch":
                cls = "in" if a else "none"
            elif a and a.get("ok"):
                cls, status = "ok", f'<small>+{a["pts"]}</small>'
            elif a:
                cls, status = "no", "<small>✗</small>"
            else:
                cls, status = "none", "<small>–</small>"
        val = ""
        if qid and ph == "revealed" and q["kind"] == "num" and a:
            val = f'<small>{L.fmt_num(a["num"])}</small>'
        score = f'{pts:,}' if pts else "0"
        right = (f'{score}{status}' if status.startswith("<small") else f'{score}<small>{status}</small>') if status else score
        rows.append(f'<div class="oc-g {cls}"><span class="r">{r}</span>{_pair_chip(p)}'
                    f'<span class="n">{p["label"]}{val}</span><span class="s">{right}</span></div>')
    n = len(rank)
    if qid and ph != "none":
        k = len(ans)
        sub = f"{k} of {n} answered"
    else:
        sub = f"{n} joined"
    body = "".join(rows) if rows else '<div class="small" style="padding:.4rem">Nobody yet. Scan the QR code to join.</div>'
    return f'<div class="oc-groups"><div class="hd">Groups<small>{sub}</small></div>{body}</div>'


# ---------------------------------------------------------------------------- board: screens
def _suspects_html(room: dict, mini: bool = False, final: bool = False, counts: dict | None = None) -> str:
    out = L.ruled_out(room)
    cards = []
    for s in C.SUSPECTS:
        is_out = s["id"] in out
        stamp = ""
        if is_out:
            stamp = '<div class="stamp">RULED OUT</div>'
        elif final:
            stamp = '<div class="stamp yes">FITS ALL</div>'
        cnt = f'<span class="cnt">{counts.get(s["id"], 0)}</span>' if counts is not None else ""
        cards.append(f'<div class="oc-s {s["id"]} {"out" if is_out else ""}">{cnt}{stamp}<div class="in"><b>{s["name"]}</b>'
                     f'<span>{s["who"]}</span></div></div>')
    return f'<div class="oc-sus {"mini" if mini else ""}">{"".join(cards)}</div>'


def _hunch_counts(room: dict) -> dict:
    q = C.BY_ID["hunch"]
    c = L.option_counts(room, "hunch")
    return {s["id"]: c[i] for i, s in enumerate(C.SUSPECTS) if i < len(q["opts"])}


def _story(room: dict):
    st.html('<div class="oc-hero pic"><div class="in"><div class="k oc-cursor">YEAR 2500 · COLUMBIA_SERVER_V7.2 · RECOVERING</div>'
            f'<h1>{TITLE}</h1>' + "".join(f"<p>{t}</p>" for t in C.STORY) + '</div></div>')
    a, b = st.columns([1, 1.25], vertical_alignment="center")
    with a:
        _fig("keeling", 380)
    with b:
        st.html('<div class="p-head">The suspects</div>' + _suspects_html(room))


def _cover(room: dict, n: int):
    case = C.CASES[n]
    st.html(f'<div class="oc-cover"><div class="oc-file"><div class="ln">&gt; RESTORING {case["file"]}</div>'
            f'<div class="bar"><i></i></div><div class="ln">SUCCESS: DATA BLOCK RESTORED.</div>'
            f'<h2>Case file {C.ROMAN[n]} · {case["title"]}</h2><p>{case["text"]}</p></div>'
            f'<div class="oc-photo c{n}"></div></div>')
    figs = case["figs"]
    cols = st.columns(len(figs) + (1 if case.get("table") else 0))
    for col, f in zip(cols, figs):
        with col:
            _fig(f, 300, caption=C.FIGURES[f][1])
    if case.get("table"):
        with cols[-1]:
            st.html('<div class="p-head">Collected isotope data</div>' + _table_html())


def _tiles_html(room: dict, qid: str, revealed: bool) -> str:
    q = C.BY_ID[qid]
    counts = L.option_counts(room, qid)
    total = max(1, sum(counts))
    out = []
    for pos, k in enumerate(L.option_order(q)):
        shape, color, glyph = SHAPES[pos % 4]
        cls = ""
        cnt, bar = "", ""
        if revealed:
            right = q["kind"] != "hunch" and k == q["ans"]
            cls = "right" if right else ("" if q["kind"] == "hunch" else "dim")
            cnt = f'<span class="c">{counts[k]}</span>'
            bar = f'<i class="bar" style="width:{counts[k] / total * 100:.0f}%"></i>'
        out.append(f'<div class="oc-tile {cls} {"rev" if revealed else ""}" style="background:{color}"><span class="sh">{glyph}</span>'
                   f'<span class="tx">{q["opts"][k]}</span>{cnt}{bar}</div>')
    one = "one" if max(len(o) for o in q["opts"]) > 34 else ""
    return f'<div class="oc-tiles {one}">{"".join(out)}</div>'


def _question(room: dict, qid: str, sfx: list):
    q = C.BY_ID[qid]
    now = time.time()
    ph = L.phase(room, qid, now)
    n, total = L.q_number(room, qid)
    k, npl = len(L.answers(room, qid)), len(L.players(room))
    label = _case_label(q["case"])
    title = "The hunch · no points" if q["kind"] == "hunch" else f"Question {n} of {total}"
    if q["case"] in C.CASES:
        title += f" · Case file {C.ROMAN[q['case']]}"
    elif q["case"] == 5:
        title += " · Final verdict"
    st.html(f'<div class="oc-strip"><div class="f">&gt; {label}<b>{title}</b></div><div class="sp"></div>'
            f'<div class="cnt">{k} / {npl}<small>answered</small></div>{_clock(room, qid)}</div>')
    st.html(f'<div class="oc-q">{q["q"]}</div>')
    revealed = ph == "revealed"
    figs = q["figs"]
    has_side = bool(figs) or q.get("table")
    if q["kind"] == "hunch":
        a, b = st.columns([1, 1.35])
        with a:
            _fig("keeling", 400)
        with b:
            st.html(_suspects_html(room, counts=_hunch_counts(room) if revealed else None))
            if revealed:
                st.html('<div class="oc-note"><span class="k">NOTE</span>No points for a hunch. Now let the evidence decide.</div>')
        return
    verdict = q["kind"] == "verdict"
    has_side = has_side or verdict
    cols = st.columns([1.25, 1]) if has_side else [st.container()]
    if has_side:
        with cols[0]:
            for f in figs:
                _fig(f, 440 if len(figs) == 1 else 260)
            if q.get("table"):
                st.html(_table_html())
            if verdict:
                st.html(_suspects_html(room, mini=bool(q.get("table")), final=(revealed and q["id"] == "v_final")))
    with cols[-1]:
        if q["kind"] in ("mc", "verdict"):
            st.html(_tiles_html(room, qid, revealed))
        else:
            unit = q.get("unit", "")
            if not revealed:
                st.html(f'<div class="oc-num">Type a number on your phone<b>{unit}</b></div>')
            else:
                st.html(f'<div class="oc-ans"><div class="k">The answer</div><div class="v">{q["show"]}</div></div>')
        if revealed:
            right = L.n_right(room, qid)
            st.html(f'<div class="oc-score"><b>{right} of {npl}</b> groups got it right</div>')
            if q.get("note"):
                st.html(f'<div class="oc-note"><span class="k">JOURNAL NOTE</span>{q["note"]}</div>')


def _standings(room: dict, n: int):
    rank = L.ranking(room)
    a, b = st.columns([1.1, 1], gap="large")
    with a:
        st.html(f'<h2 class="vt" style="font-size:2rem">Standings after case file {C.ROMAN[n]}</h2>')
        rows = []
        for i, (pid, pts, r) in enumerate(rank[:6]):
            p = room["pairs"][pid]
            rows.append(f'<div class="oc-lr {"top" if r == 1 else ""}" style="animation-delay:{i * .08:.2f}s"><span class="r">{r}</span>'
                        f'{_pair_chip(p, 28)}<span>{p["label"]}</span><span class="s">{pts:,}</span></div>')
        st.html('<div class="oc-lead">' + ("".join(rows) or '<div class="small">No groups yet.</div>') + '</div>')
    with b:
        st.html(f'<div class="oc-take"><span class="k">&gt; CASE FILE {C.ROMAN[n]} CLOSED</span>{C.CASES[n]["takeaway"]}</div>')
        st.html('<div class="p-head">The suspect board</div>' + _suspects_html(room, mini=True))


def _workbook(code: str) -> bytes:
    import pandas as pd

    room = get_store().get(code)
    if room is None:
        return b""
    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as xw:
        rank = L.ranking(room, only_revealed=False)
        pd.DataFrame([{"Rank": r, "Pair": room["pairs"][pid]["label"], "Points": pts} for pid, pts, r in rank]).to_excel(
            xw, sheet_name="Standings", index=False)
        pd.DataFrame(L.results_rows(room)).to_excel(xw, sheet_name="Answers", index=False)
    return buf.getvalue()


def _final(room: dict):
    rank = L.ranking(room)
    a, b = st.columns([1.2, 1], gap="large")
    with a:
        st.html('<div class="oc-hero pic small"><div class="in"><div class="k">CASE_FILE.LOG · FINAL REPORT</div>'
                '<h1>Case closed: fossil fuels</h1><p>Isotopes, speed and scale all point the same way.</p></div></div>')
        pod = []
        for place, cls in ((1, "p2"), (0, "p1"), (2, "p3")):
            if place < len(rank):
                pid, pts, r = rank[place]
                p = room["pairs"][pid]
                pod.append(f'<div class="oc-p {cls}">{_pair_chip(p, 44)}<div class="who">{p["label"]}</div>'
                           f'<div class="blk"><b>{r}</b><span>{pts:,}</span></div></div>')
            else:
                pod.append('<div class="oc-p"></div>')
        st.html(f'<div class="oc-pod">{"".join(pod)}</div>')
    with b:
        counts = _hunch_counts(room)
        tot = max(1, sum(counts.values()))
        rows = "".join(f'<div class="row {"win" if s["id"] == "fossil" else ""}"><span>{s["name"]}</span>'
                       f'<div class="b" style="width:{counts.get(s["id"], 0) / tot * 100:.0f}%"></div>'
                       f'<b>{counts.get(s["id"], 0)}</b></div>' for s in C.SUSPECTS)
        st.html(f'<div class="p-head">Your hunches at the start</div><div class="oc-hunch">{rows}</div>')
        st.html(_suspects_html(room, mini=True, final=True))
        st.html('<div class="oc-deb"><h2 class="vt">Debrief</h2><ol>' + "".join(f"<li>{d}</li>" for d in C.DEBRIEF) + "</ol></div>")
        st.download_button("Results to Excel", lambda: _workbook(room["code"]), file_name=f"data_mystery_{room['code']}.xlsx",
                           icon=":material/download:", on_click="ignore", key="oc_xl_final")


# ---------------------------------------------------------------------------- board: controls
def _controls(room: dict):
    code = room["code"]
    kind, x = L.step(room)
    s = L.steps(room)
    i = room["oc"]["i"]
    with st.container(key="oc_ctl_row", horizontal=True, gap="small"):
        if st.button("Back", key="oc_ctl_back", icon=":material/arrow_back:", disabled=i == 0):
            _do(code, L.back_step)
        if kind == "q":
            ph = L.phase(room, x)
            if ph in ("ready", "open"):
                if st.button("+15 s", key="oc_ctl_more", icon=":material/more_time:"):
                    _do(code, lambda r: L.add_time(r, x, 15))
                if st.button("Stop answers", key="oc_ctl_close", icon=":material/timer_off:"):
                    _do(code, lambda r: L.close_now(r, x))
            if ph != "revealed":
                if st.button("Reveal the answer", key="oc_ctl_reveal", type="primary", icon=":material/visibility:"):
                    _do(code, lambda r: L.reveal(r, x))
                if ph == "closed" and st.button("+15 s", key="oc_ctl_more2", icon=":material/more_time:"):
                    _do(code, lambda r: L.add_time(r, x, 15))
            else:
                if st.button("Next", key="oc_ctl_next", type="primary", icon=":material/arrow_forward:", disabled=i >= len(s) - 1):
                    _do(code, L.next_step)
                if st.button("Run this question again", key="oc_ctl_replay", icon=":material/replay:"):
                    _do(code, lambda r: L.replay(r, x))
        elif kind != "final":
            label = {"story": "Start: your hunch", "case": "First question", "stand": "Next case file"}.get(kind, "Next")
            if kind == "stand" and x == 4:
                label = "Final verdict"
            if st.button(label, key="oc_ctl_next2", type="primary", icon=":material/arrow_forward:"):
                _do(code, L.next_step)


# ---------------------------------------------------------------------------- board: lobby
def _lobby(room: dict):
    code = room["code"]
    s = room["settings"]
    nq = C.count_scored(s["version"])
    a, b = st.columns([1.5, 1], gap="large")
    with a:
        st.html(f'<div class="oc-hero pic"><div class="in"><div class="k oc-cursor">YEAR 2500 · ROOM {code}</div><h1>{TITLE}</h1>'
                f'<p>Work in pairs. Restore four journal files and find out what drove the rise in CO₂. '
                f'{nq} questions; faster right answers earn more points.</p></div></div>')
        st.html('<div class="p-head">The suspects</div>' + _suspects_html(room, mini=True))
    with b:
        html, url = rooms.board_code_html(PATH, code)
        st.image(rooms.qr_png(url), width=230)
        st.html(html.replace("Type your names, pick a colour and a symbol, enter your numbers.",
                             "Type both names and pick a colour. That is your group."))
        version = "Short version" if s["version"] == "short" else "Long version"
        st.html(f'<div class="small">{version}: {nq} questions · {"relaxed" if s["speed"] == "relaxed" else "standard"} timing</div>')
        if st.button("Start the case", key="oc_ctl_start", type="primary", icon=":material/play_arrow:", width="stretch",
                     disabled=not room["pairs"]):
            _do(code, L.start)


# ---------------------------------------------------------------------------- board
@st.fragment(run_every=1)
def _board_live(code: str):
    slot = st.empty()
    room = get_store().get(code)
    if room is None:
        st.warning("This room was closed.")
        return
    oc = room["oc"]
    sig_pop = len(room["pairs"])
    track = None
    if st.session_state.get("oc_pairs_seen") is not None and sig_pop > st.session_state["oc_pairs_seen"]:
        track = "pop.mp3"
    st.session_state["oc_pairs_seen"] = sig_pop
    if oc["stage"] == "lobby":
        left, right = st.columns([1, 3.3], gap="medium")
        with left:
            st.html(_groups_html(room))
        with right:
            _lobby(room)
        _sfx(slot, track)
        return
    kind, x = L.step(room)
    sig = (oc["i"], L.phase(room, x) if kind == "q" else kind)
    prev = st.session_state.get("oc_sig")
    st.session_state["oc_sig"] = sig
    if prev and prev != sig and prev[0] == sig[0] and sig[1] == "revealed":
        track = "bell.mp3"
    if prev and prev[0] != sig[0] and kind == "final":
        track = "drumroll.mp3"
    left, right = st.columns([1, 3.3], gap="medium")
    with left:
        st.html(_groups_html(room))
    with right:
        if kind == "story":
            _story(room)
        elif kind == "case":
            _cover(room, x)
        elif kind == "q":
            _question(room, x, [])
        elif kind == "stand":
            _standings(room, x)
        else:
            _final(room)
        _controls(room)
    _sfx(slot, track)


def _board_tools(room: dict):
    store = get_store()
    code = room["code"]
    with st.popover("Room", icon=":material/tune:"):
        st.caption(f"Room {code}" + (f" · {room['title']}" if room.get("title") else ""))
        s = L.steps(room)
        labels = []
        for k, x in s:
            if k == "story":
                labels.append("The story")
            elif k == "case":
                labels.append(f"Case file {C.ROMAN[x]} · cover")
            elif k == "stand":
                labels.append(f"Standings after case file {C.ROMAN[x]}")
            elif k == "final":
                labels.append("Final screen")
            else:
                n, _ = L.q_number(room, x)
                labels.append("The hunch" if n == 0 else f"Question {n}: {C.BY_ID[x]['q'][:48]}…")
        pick = st.selectbox("Jump to", labels, index=None, placeholder="Jump to…", key="oc_jump")
        if pick and st.button("Go", key="oc_jump_go", icon=":material/arrow_forward:"):
            store.update(code, lambda r: (r["oc"].update(stage="run"), L.go_to(r, labels.index(pick))))
            st.rerun()
        if st.button("Back to the lobby", key="oc_lobby", icon=":material/groups:"):
            store.update(code, L.to_lobby)
            st.rerun()
        with st.expander("QR code for latecomers"):
            st.image(rooms.qr_png(rooms.join_url(PATH, code)), width=180)
        pairs = [room["pairs"][pid] for pid in room["order"] if pid in room["pairs"]]
        if pairs:
            rm = st.selectbox("Remove a group", [p["label"] for p in pairs], index=None, placeholder="Remove a group…", key="oc_rm")
            if rm and st.button("Remove", key="oc_rm_go", icon=":material/person_remove:"):
                pid = next(p["id"] for p in pairs if p["label"] == rm)
                store.remove_pair(code, pid)
                st.rerun()
        st.download_button("Results to Excel", lambda: _workbook(code), file_name=f"data_mystery_{code}.xlsx",
                           icon=":material/download:", on_click="ignore", key="oc_xl")
        if st.button("Clear all answers and points", key="oc_reset", icon=":material/restart_alt:"):
            store.update(code, lambda r: (L.reset_scores(r), L.to_lobby(r)))
            st.rerun()
        if st.button("Close this room", key="oc_close", icon=":material/delete:"):
            store.delete_room(code)
            rooms.go()


def board(room: dict):
    c1, c2, c3 = st.columns([4.2, 0.9, 0.9], vertical_alignment="center")
    with c1:
        ui.topbar(TITLE, room.get("title") or f"Room {room['code']}")
    with c2:
        ui.music("lobby.mp3", full_screen=True)
    with c3:
        _board_tools(room)
    st.html(_photo_css())
    _board_live(room["code"])


# ---------------------------------------------------------------------------- phone
def _me_line(room: dict, me: dict) -> str:
    rank = {pid: (pts, r) for pid, pts, r in L.ranking(room)}
    pts, r = rank.get(me["id"], (0, 0))
    return (f'<div class="oc-me">{_pair_chip(me, 30)}<span>{me["label"]}</span>'
            f'<span class="pts">{pts:,} pts</span></div>')


def _rank_words(room: dict, pid: str) -> str:
    rank = L.ranking(room)
    for p, pts, r in rank:
        if p == pid:
            return f"You are number {r} of {len(rank)} with {pts:,} points."
    return ""


def _phone_sig(room: dict, pid: str) -> tuple:
    oc = room["oc"]
    if oc["stage"] == "lobby":
        return ("lobby",)
    kind, x = L.step(room)
    if kind != "q":
        return (oc["i"], kind)
    return (oc["i"], L.phase(room, x), pid in L.answers(room, x), room["oc"]["qs"].get(x, {}).get("dur"))


@st.fragment(run_every=1.5)
def _phone_watch(code: str, pid: str, sig: tuple):
    """Checks the room and redraws the whole phone page only when something changed, so typing is never interrupted."""
    room = get_store().get(code)
    if room is None or pid not in room["pairs"]:
        st.rerun()
    if _phone_sig(room, pid) != sig:
        st.rerun()


def _phone_answer(room: dict, me: dict, qid: str):
    q = C.BY_ID[qid]
    code, pid = room["code"], me["id"]
    if q["kind"] == "num":
        with st.form(key=f"oc_f_{qid}", clear_on_submit=False, border=False):
            val = st.text_input(f"Your answer ({q.get('unit', '')})", key=f"oc_v_{qid}", placeholder="Type a number")
            sent = st.form_submit_button("Send", type="primary", icon=":material/send:", width="stretch")
        if sent:
            out = []
            get_store().update(code, lambda r: out.append(L.submit(r, pid, qid, val)))
            ok, msg = out[0] if out else (False, "The room was closed.")
            if ok:
                st.rerun()
            st.html(f'<div class="err">{msg}</div>')
        st.html('<div class="small">One try. Your answer locks when you send it.</div>')
        return
    for pos, k in enumerate(L.option_order(q)):
        shape, _, glyph = SHAPES[pos % 4]
        with st.container(key=f"oc_opt_{shape}_{pos}"):
            if st.button(f"{glyph}  {q['opts'][k]}", key=f"oc_b_{qid}_{k}", width="stretch"):
                out = []
                get_store().update(code, lambda r: out.append(L.submit(r, pid, qid, k)))
                ok, msg = out[0] if out else (False, "The room was closed.")
                if not ok:
                    st.session_state["oc_msg"] = msg
                st.rerun()
    msg = st.session_state.pop("oc_msg", None)
    if msg:
        st.html(f'<div class="err">{msg}</div>')


def _given(q: dict, a: dict) -> str:
    if q["kind"] == "num":
        return f'{a.get("raw", "")} {q.get("unit", "")}'.strip()
    return q["opts"][a["opt"]]


def _phone_question(room: dict, me: dict, qid: str):
    q = C.BY_ID[qid]
    ph = L.phase(room, qid)
    a = L.answers(room, qid).get(me["id"])
    n, total = L.q_number(room, qid)
    head = "Your hunch" if q["kind"] == "hunch" else f"Question {n} of {total}"
    with st.container(key="grid_qhead"):
        c1, c2 = st.columns([3.2, 1], vertical_alignment="center")
    with c1:
        st.html(f'<div class="small">{head}</div>')
    with c2:
        if ph in ("ready", "open"):
            st.html(_clock(room, qid, phone=True))
    st.html(f'<div class="oc-q phone">{q["q"]}</div>')
    if ph == "revealed":
        if q["kind"] == "hunch":
            st.html(f'<div class="oc-big"><div class="a">Your hunch</div><div class="b">{_given(q, a) if a else "–"}</div>'
                    f'<div class="c">No points for a hunch. Watch the evidence.</div></div>')
        elif a and a.get("ok"):
            st.html(f'<div class="oc-big ok"><div class="a">Correct</div><div class="b">+{a["pts"]}</div>'
                    f'<div class="c">{_rank_words(room, me["id"])}</div></div>')
        else:
            right = q["show"] if q["kind"] == "num" else q["opts"][q["ans"]]
            mine = f"You said {_given(q, a)}. " if a else "No answer this time. "
            st.html(f'<div class="oc-big no"><div class="a">Not this time</div><div class="b" style="font-size:1.6rem">{right}</div>'
                    f'<div class="c">{mine}{_rank_words(room, me["id"])}</div></div>')
        if q.get("note"):
            st.html(f'<div class="oc-note"><span class="k">JOURNAL NOTE</span>{q["note"]}</div>')
        return
    if a:
        st.html(f'<div class="oc-big wait"><div class="a">Locked in</div><div class="b" style="font-size:1.7rem">{_given(q, a)}</div>'
                f'<div class="c">Watch the screen for the answer.</div></div>')
        return
    if ph == "closed":
        st.html('<div class="oc-big wait"><div class="a">Time is up</div><div class="b">No answer sent</div>'
                '<div class="c">Watch the screen for the answer.</div></div>')
        return
    def show_figs():
        for f in q["figs"]:
            st.image(str(_fig_path(f)), width="stretch")
        if q.get("table"):
            st.html(_table_html())

    if q["kind"] == "num":                 # read the graph first, then type
        show_figs()
    if ph == "ready":
        st.html('<div class="oc-ready">Get ready…</div>')
    else:
        _phone_answer(room, me, qid)
    if q["kind"] != "num" and (q["figs"] or q.get("table")):
        st.html('<div class="small" style="margin-top:.4rem">The evidence (also on the big screen):</div>')
        show_figs()


def _phone_body(room: dict, me: dict):
    oc = room["oc"]
    if oc["stage"] == "lobby":
        st.html('<div class="oc-big"><div class="a">You are in</div><div class="b">Watch the screen</div>'
                '<div class="c">The case starts soon. Sit with your partner: one phone per group is enough.</div></div>')
        return
    kind, x = L.step(room)
    if kind == "story":
        st.html('<div class="oc-big"><div class="a">Year 2500</div><div class="b">Data Mystery</div>'
                '<div class="c">Listen to the story on the screen. Your first question is coming.</div></div>')
    elif kind == "case":
        case = C.CASES[x]
        st.html(f'<div class="oc-big"><div class="a">{case["file"]} restored</div><div class="b">Case file {C.ROMAN[x]}</div>'
                f'<div class="c">{case["title"]}</div></div>')
        st.html(f'<div class="small" style="margin-top:.4rem">{case["text"]}</div>')
    elif kind == "stand":
        st.html(f'<div class="oc-big"><div class="a">Case file {C.ROMAN[x]} closed</div><div class="b">Standings</div>'
                f'<div class="c">{_rank_words(room, me["id"])}</div></div>')
    elif kind == "final":
        st.html(f'<div class="oc-big ok"><div class="a">Case closed</div><div class="b">Fossil fuels</div>'
                f'<div class="c">{_rank_words(room, me["id"])}</div></div>')
        st.html('<div class="oc-deb"><h2 class="vt">Talk it over</h2><ol>' + "".join(f"<li>{d}</li>" for d in C.DEBRIEF) + "</ol></div>")
    else:
        _phone_question(room, me, x)


def phone(room: dict):
    pair = rooms.current_pair(room)
    if pair is None:
        st.html(f'<div class="oc-hero pic small"><div class="in"><div class="k">YEAR 2500 · ROOM {room["code"]}</div>'
                f'<h1>{TITLE}</h1><p>One phone per group. Type both names.</p></div></div>')
        rooms.join_form(room, PATH, pick_symbol=False)
        return
    st.html(_me_line(room, pair))
    sig = _phone_sig(room, pair["id"])
    _phone_body(room, pair)
    _phone_watch(room["code"], pair["id"], sig)


# ---------------------------------------------------------------------------- start page
def landing():
    store = get_store()
    store.sweep()
    left, right = st.columns([1.3, 1], gap="large")
    with left:
        st.html('<div class="card"><h2 class="vt">Start a case</h2><p class="lede">Pairs restore four journal files from the year '
                '2500 and judge three suspects: volcanoes, forest fires and fossil fuels. Every question is timed; right '
                'answers earn up to 1,000 points, more for answering sooner. You reveal each answer from the board.</p></div>')
        name = st.text_input("Room name", placeholder="Section 22", key="oc_room_name")
        a, b = st.columns(2)
        with a:
            version = st.radio("Version", ["short", "long"], key="oc_version", horizontal=True,
                               format_func=lambda v: f"Short · {C.count_scored('short')} questions, about 30 min" if v == "short"
                               else f"Long · {C.count_scored('long')} questions, about 45 min")
        with b:
            speed = st.radio("Answer time", ["standard", "relaxed"], key="oc_speed", horizontal=True,
                             format_func=lambda v: "Standard" if v == "standard" else "Relaxed (+50%)")
        if st.button("Start the room", type="primary", icon=":material/rocket_launch:"):
            room = store.create_room(KIND, L.default_settings(version, speed), title=name.strip())
            store.update(room["code"], L.init_room)
            rooms.go(room=room["code"], board=1)
        st.html('<div class="small">The long version brings back the extra graph readings, the chart labels, the ancient rate and '
                'more Pinatubo detail. Put the board on the projector; each pair answers on one phone.</div>')
    with right:
        st.html('<div class="oc-hero pic small"><div class="in"><div class="k">CLIMATE AND US · YEAR 2500</div>'
                f'<h1>{TITLE}</h1></div></div>')
        rs = store.rooms_of(KIND)
        st.html('<div class="card"><h2 class="vt">Open a room from the last 24 hours</h2>'
                + ('<p class="small">No rooms yet.</p>' if not rs else '') + '</div>')
        for room in rs[:8]:
            when = time.strftime("%a %H:%M", time.localtime(room["updated"]))
            c1, c2 = st.columns([3, 1.2], vertical_alignment="center")
            with c1:
                st.html(f'<div><b style="font-family:Barlow Condensed;font-size:1.3rem;letter-spacing:.1em">{room["code"]}</b>'
                        f' &nbsp;{room.get("title") or ""}<br><span class="small">{len(room["pairs"])} groups · {when}</span></div>')
            with c2:
                if st.button("Open board", key=f"oc_open_{room['code']}", width="stretch"):
                    rooms.go(room=room["code"], board=1)
        st.html(f'<div class="oc-credit">{C.CREDITS}</div>')


# ---------------------------------------------------------------------------- page
def render():
    _base()
    store = get_store()
    code = st.query_params.get("room")
    room = store.get(code)
    if room is not None and (room.get("kind") != KIND or "oc" not in room):
        room = None
    if code and room is None:
        ui.topbar(TITLE)
        st.warning("That room does not exist or has expired. Rooms are kept for 24 hours.")
        if st.button("Start a new room"):
            rooms.go()
        return
    st.html(_photo_css())
    if room and st.query_params.get("board"):
        board(room)
        return
    if room:
        ui.topbar(TITLE, room.get("title") or "")
        phone(room)
        return
    ui.topbar(TITLE, "A case for data archaeologists, year 2500")
    landing()
