"""Data Mystery: a live investigation for Climate and Us.

The year is 2500. Pairs of data archaeologists restore four corrupted journal files to find out what
drove the late-20th-century rise in CO₂: volcanoes, forest fires or fossil fuels.

The host opens each file for the class. Every student reads it on their own laptop: the text types
out, the figures go into a secure archive they can open at any time, and each question comes with a
clock and four answer tiles. The host reveals the answer; points follow Kahoot (500 to 1,000 for a
right answer, more for answering sooner). The host's screen is the students' screen plus the list of
groups and points on the left and the controls.

Everything on screen is one browser component (tag/dm_ui/). Python keeps the room and the rules
(tag/oc_logic.py); every second it sends the component a small description of what to show, and
the component sends back clicks and answers. The component keeps its own page between updates, so
the typing, the clock and the music never restart.

Pages: /data-mystery is the host's (set up a room, then the board); /dm is where students join with
the four-letter room code.
"""
from __future__ import annotations

import base64
import io
import time
from pathlib import Path

import streamlit as st

from tag import icons
from tag import oc_content as C
from tag import oc_logic as L
from tag.store import get_store

PATH = "data-mystery"
JOIN_PATH = "dm"
KIND = "datamystery"
TITLE = C.TITLE
STATIC = "app/static/dm/"      # relative: on Streamlit Cloud the app runs under /~/+/
UI = Path(__file__).resolve().parent / "dm_ui"

_component = st.components.v2.component(
    "data_mystery",
    css=(UI / "dm.css").read_text(encoding="utf-8"),
    js=(UI / "dm.js").read_text(encoding="utf-8"),
    isolate_styles=False,
)

PAGE_CSS = """<style>
header[data-testid="stHeader"], [data-testid="stToolbar"], footer {display:none !important;}
[data-testid="stMainBlockContainer"], .block-container {max-width:none !important; padding:0 !important;}
[data-testid="stMain"] {padding:0 !important;}
.stApp {background:#16211c !important;}
[data-testid="stVerticalBlock"] {gap:0 !important;}
</style>"""

SHAPES = ["tri", "dia", "cir", "sq"]


# ---------------------------------------------------------------------------- helpers
def _fig(key: str) -> dict:
    f, title = C.FIGURES[key]
    return {"key": key, "src": STATIC + f, "title": title}


def _file_of(kind: str, x) -> str:
    if kind in ("story",) or (kind == "q" and C.BY_ID[x]["case"] == 0):
        return "intro"
    if kind == "final" or (kind == "q" and C.BY_ID[x]["case"] == 5):
        return "verdict"
    case = x if kind in ("case", "stand") else C.BY_ID[x]["case"]
    return f"e{case}"


def _first_step(room: dict) -> dict[str, int]:
    first: dict[str, int] = {}
    for i, (k, x) in enumerate(L.steps(room)):
        first.setdefault(_file_of(k, x), i)
    return first


def _trail(room: dict) -> list[dict]:
    oc = room["oc"]
    i = oc["i"] if oc["stage"] == "run" else -1
    s = L.steps(room)
    cur = _file_of(*s[i]) if i >= 0 else None
    first = _first_step(room)
    order = [f["key"] for f in C.FILES]
    out = []
    for f in C.FILES:
        k = f["key"]
        if i < 0 or first.get(k, 10 ** 6) > i:
            state = "locked"
        elif k == cur:
            state = "open"
        else:
            state = "restored" if order.index(k) < order.index(cur) else "open"
        out.append({**f, "state": state})
    return out


def _archive(room: dict) -> list[dict]:
    """Figures recovered so far, in the order they turned up."""
    oc = room["oc"]
    if oc["stage"] != "run":
        return []
    seen, out = set(), []

    def add(item):
        if item["key"] not in seen:
            seen.add(item["key"])
            out.append(item)

    s = L.steps(room)
    for j, (k, x) in enumerate(s[: oc["i"] + 1]):
        cur = j == oc["i"]
        if k == "story":
            add({**_fig("keeling"), "new": cur})
        elif k == "case":
            for f in C.CASES[x]["figs"]:
                add({**_fig(f), "new": cur})
            if C.CASES[x].get("table"):
                add({"key": "table", "title": "Collected isotope data", "table": C.ISOTOPE_TABLE, "new": cur})
        elif k == "q":
            q = C.BY_ID[x]
            for f in q["figs"]:
                add({**_fig(f), "new": cur})
            if q.get("table"):
                add({"key": "table", "title": "Collected isotope data", "table": C.ISOTOPE_TABLE, "new": cur})
    return out


def _paras(file_key: str) -> list[str]:
    if file_key == "intro":
        return C.STORY
    if file_key == "verdict":
        return C.VERDICT_TEXT
    return C.JOURNAL[int(file_key[1:])]


def _file_figs(file_key: str) -> list[dict]:
    if file_key == "intro":
        return [_fig("keeling")]
    if file_key == "verdict":
        return []
    return [_fig(f) for f in C.CASES[int(file_key[1:])]["figs"]]


def _files(room: dict) -> dict:
    """What a student can reread for every unlocked file: its text, figures and the answers revealed so far."""
    trail = _trail(room)
    out = {}
    qs = room["oc"]["qs"]
    for f in trail:
        if f["state"] == "locked":
            continue
        k = f["key"]
        log = []
        for qid in L.question_ids(room):
            q = C.BY_ID[qid]
            if _file_of("q", qid) != k or not qs.get(qid, {}).get("revealed") or q["kind"] == "hunch":
                continue
            log.append({"q": q["q"], "a": q["show"] if q["kind"] == "num" else q["opts"][q["ans"]]})
        out[k] = {"paras": _paras(k), "figs": _file_figs(k), "log": log,
                  "table": C.ISOTOPE_TABLE if k == "e2" else None,
                  "takeaway": C.CASES[int(k[1:])]["takeaway"] if k.startswith("e") and f["state"] == "restored" else None}
    return out


def _suspects(room: dict, hunch: bool = False) -> list[dict]:
    out_ids = L.ruled_out(room)
    final = room["oc"]["qs"].get("v_final", {}).get("revealed")
    counts = L.option_counts(room, "hunch") if hunch and "hunch" in room["oc"]["ans"] else None
    res = []
    for j, s in enumerate(C.SUSPECTS):
        d = {"id": s["id"], "name": s["name"], "who": s["who"], "img": STATIC + s["img"],
             "out": s["id"] in out_ids, "fits": bool(final) and s["id"] == "fossil"}
        if counts is not None:
            d["hunch"] = counts[j]
        res.append(d)
    return res


def _given(q: dict, a: dict | None) -> str:
    if not a:
        return ""
    if q["kind"] == "num":
        return a.get("raw", "")
    return q["opts"][a["opt"]] if a.get("opt") is not None else ""


def _group(room: dict, pid: str) -> dict:
    p = room["pairs"][pid]
    return {"id": pid, "label": p["label"], "color": p["color"], "icon": icons.svg(p["icon"], p["color"], 24)}


def _standing(room: dict, pid: str) -> dict:
    rank = L.ranking(room)
    for pid2, pts, r in rank:
        if pid2 == pid:
            return {"pts": pts, "rank": r, "of": len(rank)}
    return {"pts": 0, "rank": None, "of": len(rank)}


# ---------------------------------------------------------------------------- the view sent to the screen
def _question_view(room: dict, qid: str, me: str | None, host: bool) -> dict:
    q = C.BY_ID[qid]
    qs = room["oc"]["qs"][qid]
    ph = L.phase(room, qid)
    n, total = L.q_number(room, qid)
    ans = L.answers(room, qid)
    v = {"kind": "q", "qid": qid, "qkind": q["kind"], "n": n, "total": total, "q": q["q"],
         "figs": [_fig(f) for f in q["figs"]], "table": C.ISOTOPE_TABLE if q.get("table") else None,
         "phase": ph, "start": qs["start"], "end": qs["start"] + qs["dur"], "dur": qs["dur"],
         "answered": len(ans), "of": len(L.players(room)), "unit": q.get("unit", "")}
    if q["kind"] in ("mc", "verdict", "hunch"):
        order = L.option_order(q)
        v["opts"] = [{"i": i, "text": q["opts"][i], "shape": SHAPES[pos % 4]} for pos, i in enumerate(order)]
    if q["kind"] == "verdict" or q["kind"] == "hunch":
        v["suspects"] = _suspects(room, hunch=q["kind"] == "hunch" and ph == "revealed")
    if me:
        a = ans.get(me)
        v["mine"] = None if a is None else {"given": _given(q, a), "opt": a.get("opt"),
                                            "ok": a.get("ok") if ph == "revealed" else None,
                                            "pts": a.get("pts") if ph == "revealed" else None}
    if ph == "revealed":
        r = {"note": q.get("note", ""), "n_right": L.n_right(room, qid), "of": len(L.players(room))}
        if q["kind"] == "num":
            r["show"] = q["show"]
        else:
            r["right"] = q.get("ans")
            r["counts"] = L.option_counts(room, qid)
        v["reveal"] = r
    return v


def _view(room: dict, me: str | None, host: bool) -> dict:
    oc = room["oc"]
    if oc["stage"] != "run":
        return {"kind": "lobby", "boot": C.BOOT, "story": C.STORY[:1]}
    kind, x = L.step(room)
    if kind == "story":
        return {"kind": "story", "paras": C.STORY, "fig": _fig("keeling"), "suspects": _suspects(room)}
    if kind == "case":
        c = C.CASES[x]
        return {"kind": "case", "case": x, "roman": C.ROMAN[x], "paras": C.JOURNAL[x],
                "figs": [_fig(f) for f in c["figs"]], "table": C.ISOTOPE_TABLE if c.get("table") else None,
                "photo": STATIC + c["photo"]}
    if kind == "stand":
        c = C.CASES[x]
        rank = L.ranking(room)
        v = {"kind": "stand", "case": x, "roman": C.ROMAN[x], "takeaway": c["takeaway"],
             "suspects": _suspects(room)}
        if host:
            v["table"] = [{**_group(room, pid), "pts": pts, "rank": r} for pid, pts, r in rank]
        return v
    if kind == "final":
        rank = L.ranking(room)
        v = {"kind": "final", "debrief": C.DEBRIEF, "suspects": _suspects(room, hunch=True),
             "podium": [{**_group(room, pid), "pts": pts, "rank": r} for pid, pts, r in rank[:3]]}
        return v
    return _question_view(room, x, me, host)


def _groups(room: dict) -> list[dict]:
    """The host's list on the left: rank, points and this question's status for every pair."""
    oc = room["oc"]
    kind, x = L.step(room) if oc["stage"] == "run" else ("lobby", None)
    rank = {pid: (pts, r) for pid, pts, r in L.ranking(room)}
    ans = L.answers(room, x) if kind == "q" else {}
    revealed = kind == "q" and oc["qs"].get(x, {}).get("revealed")
    q = C.BY_ID.get(x) if kind == "q" else None
    out = []
    for pid in L.players(room):
        pts, r = rank.get(pid, (0, None))
        g = {**_group(room, pid), "pts": pts, "rank": r, "status": "none"}
        a = ans.get(pid)
        if a:
            g["status"] = "in"
            if revealed:
                g["status"] = "hunch" if q["kind"] == "hunch" else ("ok" if a.get("ok") else "no")
                g["delta"] = a.get("pts", 0)
                g["given"] = _given(q, a)
        out.append(g)
    out.sort(key=lambda g: (g["rank"] or 999, g["label"]))
    return out


def _jump_labels(room: dict) -> list[str]:
    labels = []
    for k, x in L.steps(room):
        if k == "story":
            labels.append("The story")
        elif k == "case":
            labels.append(f"Open file {C.ROMAN[x]}")
        elif k == "stand":
            labels.append(f"File {C.ROMAN[x]} restored · standings")
        elif k == "final":
            labels.append("Case closed · podium")
        else:
            n, _ = L.q_number(room, x)
            labels.append("The hunch" if n == 0 else f"Q{n} · {C.BY_ID[x]['q'][:52]}")
    return labels


def _base_data(room: dict) -> dict:
    oc = room["oc"]
    s = L.steps(room)
    return {"now": time.time(), "room": {"code": room["code"], "title": room.get("title", ""),
                                         "version": room["settings"]["version"], "join": "/" + JOIN_PATH},
            "trail": _trail(room), "files": _files(room), "archive": _archive(room),
            "suspects": _suspects(room), "step": {"i": oc["i"], "n": len(s), "stage": oc["stage"]}}


# ---------------------------------------------------------------------------- events from the screen
def _seen(eid) -> bool:
    done = st.session_state.setdefault("dm_events", [])
    if eid in done:
        return True
    done.append(eid)
    del done[:-200]
    return False


def _workbook(room: dict) -> bytes:
    import pandas as pd

    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as xw:
        rank = L.ranking(room, only_revealed=False)
        pd.DataFrame([{"Rank": r, "Pair": room["pairs"][pid]["label"], "Points": pts} for pid, pts, r in rank]).to_excel(
            xw, sheet_name="Standings", index=False)
        pd.DataFrame(L.results_rows(room)).to_excel(xw, sheet_name="Answers", index=False)
    return buf.getvalue()


def _host_event(code: str, ev: dict) -> bool:
    """Apply one host action. Returns True when the page should rerun at once."""
    store = get_store()
    t = ev.get("type")
    room = store.get(code)
    if room is None:
        return False
    kind, x = L.step(room)
    qid = x if kind == "q" else None
    if t == "start":
        store.update(code, lambda r: L.start(r))
    elif t == "next":
        store.update(code, lambda r: L.next_step(r))
    elif t == "back":
        store.update(code, lambda r: L.back_step(r))
    elif t == "reveal" and qid:
        store.update(code, lambda r: L.reveal(r, qid))
    elif t == "close" and qid:
        store.update(code, lambda r: L.close_now(r, qid))
    elif t == "more" and qid:
        store.update(code, lambda r: L.add_time(r, qid, 15))
    elif t == "replay" and qid:
        store.update(code, lambda r: L.replay(r, qid))
    elif t == "jump":
        i = int(ev.get("i", 0))
        store.update(code, lambda r: (r["oc"].update(stage="run"), L.go_to(r, i)))
    elif t == "lobby":
        store.update(code, L.to_lobby)
    elif t == "remove":
        store.remove_pair(code, ev.get("pid", ""))
    elif t == "clear":
        store.update(code, lambda r: (L.reset_scores(r), L.to_lobby(r)))
    elif t == "close_room":
        store.delete_room(code)
        st.query_params.clear()
    elif t == "export":
        data = _workbook(room)
        st.session_state["dm_dl"] = {"nonce": ev.get("id"), "name": f"data_mystery_{code}.xlsx",
                                     "b64": base64.b64encode(data).decode(), "t": time.time()}
    else:
        return False
    return True


def _student_event(code: str, pid: str, ev: dict) -> bool:
    if ev.get("type") != "answer":
        return False
    room = get_store().get(code)
    if room is None or pid not in room["pairs"]:
        return False
    qid = ev.get("qid")
    if qid not in C.BY_ID:
        return False
    raw = ev.get("value")
    if C.BY_ID[qid]["kind"] != "num":
        try:
            raw = int(raw)
        except (TypeError, ValueError):
            return False
    t = time.time()
    msg = {}

    def fn(r):
        ok, m = L.submit(r, pid, qid, raw, t)
        msg["ok"], msg["m"] = ok, m

    get_store().update(code, fn)
    if not msg.get("ok") and msg.get("m") != "Your answer is already in.":   # a resent answer that already arrived is fine
        st.session_state["dm_flash"] = {"text": msg.get("m", ""), "t": time.time(), "qid": qid}
    return True


# ---------------------------------------------------------------------------- the pages
def _mount(data: dict, key: str):
    res = _component(data=data, key=key, on_ev_change=lambda: None)
    ev = getattr(res, "ev", None)
    if isinstance(ev, dict) and ev.get("id") and not _seen(ev["id"]):
        return ev
    return None


def _setup_data() -> dict:
    store = get_store()
    store.sweep()
    recent = [{"code": r["code"], "title": r.get("title", ""), "groups": len(r["pairs"]),
               "when": time.strftime("%a %H:%M", time.localtime(r["updated"]))}
              for r in store.rooms_of(KIND)[:8] if "oc" in r]
    return {"role": "setup", "now": time.time(), "recent": recent, "credits": C.CREDITS, "boot": C.BOOT,
            "versions": {"short": C.count_scored("short"), "long": C.count_scored("long")}}


@st.fragment(run_every=1.0)
def _host_live():
    store = get_store()
    code = st.query_params.get("room")
    room = store.get(code) if code else None
    if room is not None and (room.get("kind") != KIND or "oc" not in room):
        room = None
    if room is None:
        data = _setup_data()
        if code:
            data["gone"] = code
        ev = _mount(data, "dm_host")
        if ev and ev.get("type") == "create":
            title = str(ev.get("title", ""))[:60].strip()
            room = store.create_room(KIND, L.default_settings(ev.get("version", "short"), ev.get("speed", "standard")),
                                     title=title)
            store.update(room["code"], L.init_room)
            st.query_params.clear()
            st.query_params["room"] = room["code"]
            st.query_params["board"] = "1"
            st.rerun(scope="fragment")
        elif ev and ev.get("type") == "open":
            st.query_params.clear()
            st.query_params["room"] = str(ev.get("code", ""))
            st.query_params["board"] = "1"
            st.rerun(scope="fragment")
        return
    data = {"role": "host", **_base_data(room), "view": _view(room, None, host=True), "groups": _groups(room),
            "jump": _jump_labels(room)}
    dl = st.session_state.get("dm_dl")
    if dl and time.time() - dl["t"] < 6:
        data["download"] = {k: dl[k] for k in ("nonce", "name", "b64")}
    ev = _mount(data, "dm_host")
    if ev and _host_event(room["code"], ev):
        st.rerun(scope="fragment")


@st.fragment(run_every=1.0)
def _student_live():
    store = get_store()
    code = (st.query_params.get("room") or "").upper()
    pid = st.query_params.get("pair")
    room = store.get(code) if code else None
    if room is not None and (room.get("kind") != KIND or "oc" not in room):
        room = None
    if room is None:
        data = {"role": "join", "stage": "code", "now": time.time(), "boot": C.BOOT,
                "error": "No open room has that code. Check the board." if code else ""}
        ev = _mount(data, "dm_student")
        if ev and ev.get("type") == "code":
            st.query_params.clear()
            st.query_params["room"] = str(ev.get("code", "")).strip().upper()[:6]
            st.rerun(scope="fragment")
        return
    if not pid or pid not in room["pairs"]:
        data = {"role": "join", "stage": "names", "now": time.time(), "code": room["code"],
                "title": room.get("title", ""), "palette": [{"name": n, "hex": h} for n, h in icons.PALETTE],
                "error": st.session_state.get("dm_join_err", "")}
        ev = _mount(data, "dm_student")
        if ev and ev.get("type") == "join":
            names = [str(ev.get("n1", ""))[:40], str(ev.get("n2", ""))[:40]]
            color = ev.get("color") if ev.get("color") in icons.COLOR_NAME else icons.PALETTE[5][1]
            pair, err = store.join(room["code"], names, None, color)
            st.session_state["dm_join_err"] = err
            if pair:
                st.query_params["room"] = room["code"]
                st.query_params["pair"] = pair["id"]
            st.rerun(scope="fragment")
        elif ev and ev.get("type") == "leave":
            st.query_params.clear()
            st.rerun(scope="fragment")
        return
    me = {**_group(room, pid), **_standing(room, pid)}
    data = {"role": "student", **_base_data(room), "view": _view(room, pid, host=False), "me": me}
    flash = st.session_state.get("dm_flash")
    if flash and time.time() - flash["t"] < 4:
        data["flash"] = flash["text"]
    ev = _mount(data, "dm_student")
    if ev and _student_event(room["code"], pid, ev):
        st.rerun(scope="fragment")


def render():
    """/data-mystery: the host's page. A link with ?room= but no board=1 is a student's (older links)."""
    st.html(PAGE_CSS)
    if st.query_params.get("room") and not st.query_params.get("board"):
        _student_live()
        return
    _host_live()


def render_student():
    """/dm: students type the room code, their names and a colour, then play."""
    st.html(PAGE_CSS)
    _student_live()
