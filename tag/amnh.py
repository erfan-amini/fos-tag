"""Museum Day: the student guide to the FroSci trip to the American Museum of Natural History.

A page of the Seminar Kit (/amnh) and also its own app (amnh_app.py), for students' phones in the halls.
The screens are one browser component (tag/amnh_ui/); the content is tag/amnh_content.py.

The "Ask the AI guide" tab uses Google Gemini on the free tier. Put the key in the app's secrets:
    GEMINI_API_KEY = "..."        # from aistudio.google.com, "Get API key"
    GEMINI_MODEL = "..."          # optional; otherwise the first model below that answers
Without a key the tab still works: it points students to the stops that match their question.
"""
from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

import streamlit as st

from tag import amnh_content as C
from tag import amnh_plans as PL

PATH = "amnh"
IMG = "app/static/amnh/"             # relative: on Streamlit Cloud the app runs under /~/+/
UI = Path(__file__).resolve().parent / "amnh_ui"
STATIC = Path(__file__).resolve().parent.parent / "static" / "amnh"
MODELS = ["gemini-flash-latest", "gemini-2.5-flash", "gemini-flash-lite-latest", "gemini-2.5-flash-lite"]
MAX_QUESTIONS = 40                  # per visitor and session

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
.stApp {background:#070b1f !important;}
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


# ---------------------------------------------------------------------------- the AI guide
def _knowledge() -> str:
    """Everything the guide knows, in a compact form for the model."""
    lines = [f"TRIP: {C.TRIP['subtitle']}, {C.TRIP['day']}, 2026.", "SCHEDULE:"]
    for x in C.TIMELINE:
        lines.append(f"- {x['t']}-{x['end']} {x['title']}: {x['text']}")
    lines.append("ROUTE (in order, one stop each):")
    for i, s in enumerate(C.STOPS, 1):
        lines.append(f"{i}. {s['title']} [{C.FLOORS[s['floor']]}; {s['where']}; units {', '.join(C.UNITS[u]['name'] for u in s['units'])}] "
                     f"{s['hook']} Look for: {' '.join(s['look'])} Facts: {' '.join(s['facts'])} Getting there: {s['nav']}")
    lines.append("NOT ON TODAY'S ROUTE (another day): " + " ".join(f"{b['title']} ({C.FLOORS[b['floor']]}): {b['text']}" for b in C.BONUS))
    lines.append("GETTING THERE: " + " ".join(f"{d['title']}: {' '.join(d['steps'])} ({d['time']})." for d in C.DIRECTIONS))
    L = C.LUNCH
    lines.append(f"LUNCH: {L['time']} at {L['name']}, {L['address']}. Menu: "
                 + "; ".join(f"{m['item']} ({m['note']})" for m in L["menu"]) + f". {L['note']}")
    lines.append("RULES: " + " ".join(C.RULES))
    lines.append("MUSEUM HOURS: open daily 10 am to 5:30 pm.")
    return "\n".join(lines)


SYSTEM = """You are the AI museum guide for Columbia University students in Frontiers of Science (FroSci) on a class trip
to the American Museum of Natural History in New York. The course has four units: Mind and Brain, Physics and Peace,
Molecules and Life, Climate and Us.

How to answer:
- Short and friendly: 2 to 5 sentences, or a short list. Plain words, like a good teaching assistant.
- Be accurate. For the plan of the day, the route, places and times, use only the TRIP KNOWLEDGE below.
- For science questions, answer from solid knowledge; when a fact is uncertain or you don't know, say so and suggest
  checking the sign in the hall or asking a museum staff member.
- When it fits naturally, link the answer to one of the four units, or to the class activity Data Mystery
  (isotopes, ice cores, volcanoes versus fossil fuels).
- If a question names a stop, you may suggest the next stop on the route.
- For safety problems or emergencies: tell them to find museum staff right away, or call 911.
- Don't make up opening hours, ticket prices, rooms or times that are not in the knowledge.

TRIP KNOWLEDGE:
"""


def _key() -> str:
    try:
        return str(st.secrets.get("GEMINI_API_KEY", "") or "")
    except Exception:          # no secrets file at all
        return ""


def _model_list() -> list[str]:
    try:
        m = str(st.secrets.get("GEMINI_MODEL", "") or "")
    except Exception:
        m = ""
    return ([m] if m else []) + [x for x in MODELS if x != m]


def _gemini(history: list[dict], question: str, key: str) -> tuple[str, bool]:
    """Ask Gemini. Returns (text, ok)."""
    contents = []
    for m in history[-8:]:
        contents.append({"role": "user" if m["role"] == "user" else "model", "parts": [{"text": m["text"]}]})
    contents.append({"role": "user", "parts": [{"text": question}]})
    body = {"systemInstruction": {"parts": [{"text": SYSTEM + _knowledge()}]}, "contents": contents,
            "generationConfig": {"temperature": 0.4, "maxOutputTokens": 2048}}
    busy = False
    for model in _model_list():
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST",
                                     headers={"Content-Type": "application/json", "x-goog-api-key": key})
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                out = json.load(r)
        except urllib.error.HTTPError as e:
            if e.code in (429, 503, 500):
                busy = True
                continue                      # try a lighter model
            if e.code in (404, 400):
                continue                      # model name not available: try the next one
            if e.code in (401, 403):
                return "The AI guide's key isn't working. Please tell your instructor.", False
            continue
        except (urllib.error.URLError, TimeoutError, OSError):
            busy = True
            continue
        parts = (((out.get("candidates") or [{}])[0].get("content") or {}).get("parts")) or []
        text = "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
        if text:
            return text, True
    if busy:
        return "Lots of questions at once! Wait a few seconds and ask again.", False
    return "The AI guide couldn't answer right now. Try again in a moment.", False


@st.cache_data(ttl=3600, show_spinner=False, max_entries=500)
def _cached_answer(question_norm: str, question: str, key: str) -> tuple[str, bool]:
    return _gemini([], question, key)


def _match_stops(q: str, k: int = 3) -> list[str]:
    """The stops whose text best matches a question (used without a key, and to add links to answers)."""
    words = {w for w in re.findall(r"[a-zA-Z]{4,}", q.lower())} - {"what", "where", "when", "which", "about", "does", "there", "should", "have", "from", "this", "that", "with", "tell", "more"}
    scored = []
    for s in C.STOPS:
        hay = " ".join([s["title"], s["where"], s["hook"], *s["look"], *s["facts"]]).lower()
        title = s["title"].lower()
        sc = sum(2 if w in title else 1 for w in words if w in hay)
        if sc:
            scored.append((sc, s["id"]))
    scored.sort(reverse=True)
    return [i for _, i in scored[:k]]


def _answer(question: str, stop: str | None) -> dict:
    hist = st.session_state.setdefault("amnh_chat", [])
    key = _key()
    stops = _match_stops(question)
    if stop and stop not in stops:
        stops = [stop] + stops[:2]
    if not key:
        if stops:
            text = "The AI guide isn't switched on yet, but these stops match your question:"
        else:
            text = "The AI guide isn't switched on yet. Try the Route tab, or ask your instructor."
        return {"role": "ai", "text": text, "stops": stops}
    q = question
    if stop:
        s = next((x for x in C.STOPS if x["id"] == stop), None)
        if s:
            q = f"(Asked from the stop '{s['title']}'.) {question}"
    if len(hist) == 0:
        text, ok = _cached_answer(re.sub(r"\W+", " ", q.lower()).strip(), q, key)
        if not ok:
            _cached_answer.clear()
    else:
        text, ok = _gemini(hist, q, key)
    return {"role": "ai", "text": text, "stops": stops[:2] if ok else stops, "error": not ok}


# ---------------------------------------------------------------------------- the page
def _data() -> dict:
    chat = st.session_state.get("amnh_chat", [])
    return {
        "trip": C.TRIP, "units": C.UNITS, "floors": C.FLOORS, "timeline": C.TIMELINE, "parts": C.PARTS,
        "stops": C.STOPS, "bonus": C.BONUS, "places": C.PLACES, "walk": C.WALK, "directions": C.DIRECTIONS,
        "lunch": C.LUNCH, "rules": C.RULES, "plans": PL.PLANS, "credits": _credits(), "own_credit": C.OWN_PHOTOS, "img": IMG,
        "chat": {"enabled": bool(_key()), "messages": chat, "seq": st.session_state.get("amnh_seq", 0)},
    }


def _seen(eid) -> bool:
    done = st.session_state.setdefault("amnh_events", [])
    if eid in done:
        return True
    done.append(eid)
    del done[:-100]
    return False


@st.fragment
def _live():
    res = _component(data=_data(), key="amnh", on_ev_change=lambda: None)
    ev = getattr(res, "ev", None)
    if not (isinstance(ev, dict) and ev.get("id")) or _seen(ev["id"]):
        return
    if ev.get("type") == "ask":
        q = str(ev.get("q", "")).strip()[:500]
        hist = st.session_state.setdefault("amnh_chat", [])
        if q:
            asked = sum(1 for m in hist if m["role"] == "user")
            if asked >= MAX_QUESTIONS:
                reply = {"role": "ai", "text": "That's a lot of great questions! You've reached today's limit; ask your instructor or museum staff.", "stops": []}
            else:
                reply = _answer(q, ev.get("stop") or None)
            hist.extend([{"role": "user", "text": q}, reply])
            st.session_state["amnh_seq"] = st.session_state.get("amnh_seq", 0) + 1
        st.rerun(scope="fragment")


def render():
    st.html(PAGE_CSS)
    _live()
