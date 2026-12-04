"""Museum Day: the student guide to the FroSci trip to the American Museum of Natural History.

A page of the Seminar Kit (/amnh) and also its own app (amnh_app.py), for students' phones in the halls.
The screens are one browser component (tag/amnh_ui/); the content is tag/amnh_content.py and the
floor plans are tag/amnh_plans.py. Map first: two maps, one number per hall (spring 2027 version).
The AI guide was taken out on Dec 3, 2026 at Erfan's request.
Dec 4, 2026: colour by floor with a floor tag on each hall, a snack break, a desktop version chosen by device, a title on top.
Dec 4, 2026: the "Find Dr. Amini" tab. Students message him (it reaches his phone through ntfy.sh) and see where he is,
with walking steps from their hall. He sets his spot in a staff view opened with a PIN.
Secrets (Streamlit Cloud, app settings): NTFY_TOPIC (his private ntfy topic; his spot is kept in NTFY_TOPIC + "-where")
and STAFF_PIN. Without them the tab says messages are off.
"""
from __future__ import annotations

import collections
import hmac
import json
import os
import re
import time
import urllib.request
from pathlib import Path

import streamlit as st

from tag import amnh_content as C
from tag import amnh_plans as PL

PATH = "amnh"
IMG = "app/static/amnh/"             # relative: on Streamlit Cloud the app runs under /~/+/
UI = Path(__file__).resolve().parent / "amnh_ui"
STATIC = Path(__file__).resolve().parent.parent / "static" / "amnh"

_component = st.components.v2.component(
    "amnh_guide",
    css=(UI / "amnh.css").read_text(encoding="utf-8"),
    js=(UI / "amnh.js").read_text(encoding="utf-8"),
    isolate_styles=False,
)

PAGE_CSS = """<style>
header[data-testid="stHeader"], [data-testid="stToolbar"], footer {display:none !important;}
[data-testid="stMainBlockContainer"], .block-container {max-width:none !important; padding:0 !important;}
[data-testid="stMain"] {padding:0 !important;}
.stApp {background:#f6f5f1 !important;}
[data-testid="stVerticalBlock"] {gap:0 !important;}
</style>"""


# ---------------------------------------------------------------------------- photo credits
def _credits() -> dict:
    f = UI / "credits.json"
    try:
        raw = json.loads(f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return {v["file"]: v for v in raw.values()}


# ---------------------------------------------------------------------------- the page
def _data() -> dict:
    return {
        "trip": C.TRIP, "timeline": C.TIMELINE, "halls": C.HALLS, "places": C.PLACES, "walk": C.WALK,
        "directions": C.DIRECTIONS, "lunch": C.LUNCH, "snack": C.SNACK, "rules": C.RULES, "plans": PL.PLANS,
        "credits": _credits(), "own_credit": C.OWN_PHOTOS, "img": IMG,
    }


# ---------------------------------------------------------------------------- Dr. Amini: messages and where he is
NTFY = os.environ.get("AMNH_NTFY", "https://ntfy.sh")      # the env var is only for local tests
SESSION_MAX = 20          # messages one student can send in one visit
GAP_S = 10                # seconds between two messages from one student
HOUR_MAX = 200            # messages per hour from everyone (guards his phone against spam)
_sent_log: collections.deque = collections.deque(maxlen=HOUR_MAX)


def _secret(name: str) -> str:
    try:
        return str(st.secrets.get(name, "") or "")
    except Exception:          # no secrets file at all
        return ""


def _ntfy_publish(payload: dict) -> bool:
    req = urllib.request.Request(NTFY, data=json.dumps(payload).encode("utf-8"), method="POST",
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=8) as r:
            return 200 <= r.status < 300
    except Exception:
        return False


@st.cache_data(ttl=15, show_spinner=False)
def _where_from(topic: str) -> dict | None:
    """His last shared spot (ntfy keeps messages for 12 hours), shared by every student and both apps."""
    try:
        with urllib.request.urlopen(f"{NTFY}/{topic}/json?poll=1&since=12h", timeout=6) as r:
            lines = r.read().decode("utf-8").splitlines()
    except Exception:
        return None
    last = None
    for ln in lines:
        try:
            m = json.loads(ln)
        except ValueError:
            continue
        if m.get("event") == "message":
            last = m
    if not last:
        return None
    try:
        d = json.loads(last.get("message", ""))
    except ValueError:
        return None
    if not isinstance(d, dict) or d.get("hidden"):
        return None
    d["t"] = last.get("time")
    return d


def _where() -> dict | None:
    t = _secret("NTFY_TOPIC")
    return _where_from(f"{t}-where") if t else None


def _place_label(at: str) -> str:
    if not at:
        return ""
    if at.isdigit():
        h = next((h for h in C.HALLS if h["n"] == int(at)), None)
        return f"{h['n']} {h['name']}" if h else ""
    return C.CONTACT["places"].get(at, "")


def _ack(eid: str, ok: bool, text: str, **extra):
    st.session_state["amnh_ack"] = {"id": eid, "ok": ok, "text": text, **extra}


def _send_message(ev: dict):
    eid, topic = ev["id"], _secret("NTFY_TOPIC")
    name = re.sub(r"\s+", " ", str(ev.get("name", ""))).strip()[:40]
    text = str(ev.get("text", "")).strip()[:500]
    phone = re.sub(r"[^0-9+]", "", str(ev.get("phone", "")))[:16]
    at = _place_label(str(ev.get("at", ""))[:12])
    if not topic:
        return _ack(eid, False, "Messages are not switched on yet.")
    if not name or not text:
        return _ack(eid, False, "Please add your name and a message.")
    now = time.time()
    mine = st.session_state.setdefault("amnh_sent", [])
    if len(mine) >= SESSION_MAX:
        return _ack(eid, False, "You have sent a lot of messages. Please find museum staff or a classmate.")
    if mine and now - mine[-1] < GAP_S:
        return _ack(eid, False, "One moment, then try again.")
    while _sent_log and now - _sent_log[0] > 3600:
        _sent_log.popleft()
    if len(_sent_log) >= HOUR_MAX:
        return _ack(eid, False, "Too many messages right now. Please find museum staff.")
    lines = [text, ""]
    if at:
        lines.append(f"📍 At: {at}")
    if phone:
        lines.append(f"📞 {phone}")
    payload = {"topic": topic, "title": f"FroSci · {name}", "message": "\n".join(lines).strip(),
               "tags": ["speech_balloon"], "priority": 4}
    if len(re.sub(r"\D", "", phone)) >= 7:
        payload["actions"] = [{"action": "view", "label": "Text back", "url": f"sms:{phone}"},
                              {"action": "view", "label": "Call", "url": f"tel:{phone}"}]
    if _ntfy_publish(payload):
        mine.append(now)
        _sent_log.append(now)
        _ack(eid, True, f"Sent. {C.CONTACT['name']} will text you back if you added your phone.")
    else:
        _ack(eid, False, "That didn't go through. Check your signal and try again.")


def _staff_ok(pin: str) -> bool:
    real = _secret("STAFF_PIN")
    return bool(real) and hmac.compare_digest(str(pin).strip(), real)


def _staff(ev: dict):
    eid = ev["id"]
    tries = st.session_state.get("amnh_pin_tries", 0)
    if tries >= 6:
        return _ack(eid, False, "Too many tries.", staff=False)
    if not _staff_ok(ev.get("pin", "")):
        st.session_state["amnh_pin_tries"] = tries + 1
        return _ack(eid, False, "Wrong PIN.", staff=False)
    if ev.get("type") == "pin":
        return _ack(eid, True, "Staff view on.", staff=True)
    topic = _secret("NTFY_TOPIC")
    spot = ev.get("spot") or {}
    if ev.get("type") == "hide":
        body = {"hidden": True}
    else:
        kind = "hall" if spot.get("kind") == "hall" else "mark"
        body = {"kind": kind, "n": int(spot.get("n", 0) or 0), "label": str(spot.get("label", ""))[:20],
                "note": str(ev.get("note", "")).strip()[:80]}
    ok = bool(topic) and _ntfy_publish({"topic": f"{topic}-where", "message": json.dumps(body)})
    _where_from.clear()
    _ack(eid, ok, ("Hidden from students." if ev.get("type") == "hide" else "Students can see where you are.") if ok
         else "That didn't go through. Try again.", staff=True)


def _seen(eid) -> bool:
    done = st.session_state.setdefault("amnh_events", [])
    if eid in done:
        return True
    done.append(eid)
    del done[:-100]
    return False


@st.fragment(run_every=30)          # every 30 seconds: his latest spot reaches every phone
def _live():
    data = _data()
    data["contact"] = {**C.CONTACT, "on": bool(_secret("NTFY_TOPIC")), "staff": bool(_secret("STAFF_PIN"))}
    data["where"] = _where()
    data["now"] = time.time()
    data["ack"] = st.session_state.get("amnh_ack")
    res = _component(data=data, key="amnh", on_ev_change=lambda: None)
    ev = getattr(res, "ev", None)
    if not (isinstance(ev, dict) and ev.get("id")) or _seen(ev["id"]):
        return
    if ev.get("type") == "msg":
        _send_message(ev)
    elif ev.get("type") in ("pin", "where", "hide"):
        _staff(ev)
    st.rerun(scope="fragment")


def render():
    st.html(PAGE_CSS)
    _live()
