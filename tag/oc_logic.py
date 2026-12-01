"""Data Mystery: the game rules, kept apart from the screens so they can be tested.

The host moves through a list of steps: the story, the class hunch, a cover for each case file,
its questions, standings after each case, the final verdict and the podium. A question opens
after a short "get ready", stays open for its time (or until every pair has answered), and the
host reveals the answer. Points follow Kahoot: a right answer earns 500 to 1,000 points, more
for answering sooner; a wrong or missing answer earns nothing. No streak bonus.
"""
from __future__ import annotations

import random
import re
import time

from tag import oc_content as C

READY = 4.0          # seconds of "get ready" before a question opens
GRACE = 1.0          # late taps within this many seconds still count (network delay)
MAX_PTS = 1000
SPEEDS = {"standard": 1.0, "relaxed": 1.5}


def now_() -> float:
    return time.time()


# ---------------------------------------------------------------------------- settings and steps
def default_settings(version: str = "short", speed: str = "standard") -> dict:
    return {"version": version if version in ("short", "long") else "short",
            "speed": speed if speed in SPEEDS else "standard"}


def init_room(room: dict):
    room["oc"] = {"stage": "lobby", "i": 0, "qs": {}, "ans": {}}


def steps(room_or_version) -> list[tuple]:
    version = room_or_version if isinstance(room_or_version, str) else room_or_version["settings"]["version"]
    qs = C.version_questions(version)
    out: list[tuple] = [("story", 0)]
    case = 0
    for q in qs:
        if q["case"] != case:
            if 1 <= case <= 4:
                out.append(("stand", case))
            case = q["case"]
            if 1 <= case <= 4:
                out.append(("case", case))
        out.append(("q", q["id"]))
    out.append(("final", 0))
    return out


def step(room: dict) -> tuple:
    s = steps(room)
    return s[max(0, min(len(s) - 1, room["oc"]["i"]))]


def question_ids(room: dict) -> list[str]:
    return [x for k, x in steps(room) if k == "q"]


def scored_ids(room: dict) -> list[str]:
    return [x for x in question_ids(room) if C.BY_ID[x]["kind"] != "hunch"]


def q_number(room: dict, qid: str) -> tuple[int, int]:
    """(n, total) counting scored questions only; the hunch is (0, total)."""
    ids = scored_ids(room)
    return (ids.index(qid) + 1 if qid in ids else 0), len(ids)


def duration(room: dict, qid: str) -> float:
    return float(C.BY_ID[qid]["t"]) * SPEEDS.get(room["settings"].get("speed", "standard"), 1.0)


def start(room: dict, now: float | None = None):
    room["oc"]["stage"] = "run"
    go_to(room, 0, now)


def go_to(room: dict, i: int, now: float | None = None):
    """Move to step i. A question opens the first time it is shown; coming back keeps its answers."""
    now = now_() if now is None else now
    s = steps(room)
    i = max(0, min(len(s) - 1, i))
    room["oc"]["i"] = i
    kind, x = s[i]
    if kind == "q" and x not in room["oc"]["qs"]:
        room["oc"]["qs"][x] = {"start": now + READY, "dur": duration(room, x), "closed": None, "revealed": False}


def next_step(room: dict, now: float | None = None):
    go_to(room, room["oc"]["i"] + 1, now)


def back_step(room: dict, now: float | None = None):
    go_to(room, room["oc"]["i"] - 1, now)


def replay(room: dict, qid: str, now: float | None = None):
    """Run a question again from the start: its answers are cleared."""
    room["oc"]["qs"].pop(qid, None)
    room["oc"]["ans"].pop(qid, None)
    s = steps(room)
    if ("q", qid) in s:
        go_to(room, s.index(("q", qid)), now)


def to_lobby(room: dict):
    room["oc"]["stage"] = "lobby"
    room["oc"]["i"] = 0


def reset_scores(room: dict):
    room["oc"]["qs"] = {}
    room["oc"]["ans"] = {}


# ---------------------------------------------------------------------------- one question's clock
def players(room: dict) -> list[str]:
    return [pid for pid in room["order"] if pid in room["pairs"]]


def answers(room: dict, qid: str) -> dict:
    return room["oc"]["ans"].get(qid, {})


def all_in(room: dict, qid: str) -> bool:
    ps = players(room)
    return bool(ps) and all(p in answers(room, qid) for p in ps)


def time_left(room: dict, qid: str, now: float | None = None) -> float:
    qs = room["oc"]["qs"].get(qid)
    if not qs:
        return 0.0
    now = now_() if now is None else now
    return max(0.0, qs["start"] + qs["dur"] - now)


def phase(room: dict, qid: str, now: float | None = None) -> str:
    """ready, open, closed (time up, all in, or closed by the host), revealed. 'none' if never shown."""
    qs = room["oc"]["qs"].get(qid)
    if not qs:
        return "none"
    if qs["revealed"]:
        return "revealed"
    now = now_() if now is None else now
    if qs["closed"] is not None or all_in(room, qid):
        return "closed"
    if now < qs["start"]:
        return "ready"
    if now >= qs["start"] + qs["dur"]:
        return "closed"
    return "open"


def close_now(room: dict, qid: str, now: float | None = None):
    qs = room["oc"]["qs"].get(qid)
    if qs and qs["closed"] is None:
        qs["closed"] = now_() if now is None else now


def add_time(room: dict, qid: str, seconds: float = 15, now: float | None = None):
    """More time. A question that already timed out (but is not revealed) opens again."""
    qs = room["oc"]["qs"].get(qid)
    if not qs or qs["revealed"]:
        return
    now = now_() if now is None else now
    qs["closed"] = None
    left = qs["start"] + qs["dur"] - now
    if left < 0:
        qs["dur"] += -left
    qs["dur"] += seconds


def reveal(room: dict, qid: str, now: float | None = None):
    qs = room["oc"]["qs"].get(qid)
    if qs:
        now = now_() if now is None else now
        if qs["closed"] is None:
            qs["closed"] = now
        qs["revealed"] = True


# ---------------------------------------------------------------------------- reading and checking answers
_SUP = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁻", "0123456789-")


def parse_number(text) -> float | None:
    """Read a number out of whatever a student types: commas, units, ~, typographic minus, 5.7e4, 5.7 × 10^4."""
    if text is None:
        return None
    if isinstance(text, (int, float)):
        return float(text)
    s = str(text).strip().lower().translate(_SUP)
    s = s.replace("−", "-").replace("–", "-").replace("—", "-").replace("~", "").replace("≈", "")
    s = s.replace(" ", "").replace(" ", "")
    # thousands commas (1,000 or 54,036) but keep a decimal comma (0,054)
    if re.match(r"^[-+]?0,\d", s):          # 0,054 is a decimal comma
        s = s.replace(",", ".", 1)
    s = re.sub(r"(?<=\d),(?=\d{3}(\D|$))", "", s).replace(",", ".")
    m = re.match(r"^[^\d\-+.]*([-+]?\d*\.?\d+)(?:(?:x|×|\*)10\^?([-+]?\d+)|e([-+]?\d+))?", s)
    if not m:
        return None
    try:
        v = float(m.group(1))
    except ValueError:
        return None
    exp = m.group(2) or m.group(3)
    if exp:
        v *= 10 ** int(exp)
    return v


def own(room: dict, pid: str, qid: str) -> float | None:
    a = answers(room, qid).get(pid)
    return a.get("num") if a else None


def _within(v: float, lo: float, hi: float) -> bool:
    return lo - 1e-9 <= v <= hi + 1e-9


def carry_range(name: str, mine) -> tuple[float, float]:
    """The accepted range for a carried-forward calculation. mine(qid) is this pair's own number or None.
    Readings far off the graph are replaced by the key, so a wild slip does not make a wild target."""
    def pick(qid, key, lo, hi):
        v = mine(qid)
        return v if v is not None and lo <= v <= hi else key

    if name == "ancient":
        c = pick("c3_8k", 320, 290, 350)
        e = (c - 260) / 2000
        return e * 0.85, e * 1.15
    if name == "modern":
        c = pick("c3_now", 425, 400, 450)
        e = (c - 370) / 24
        return min(e * 0.95, e - 0.05), max(e * 1.05, e + 0.05)
    if name == "times":
        modern = pick("c3_rate", 2.29, 1.0, 4.0)
        ancient = pick("c3_ancient", 0.03, 0.015, 0.05)
        e = modern / ancient
        return e * 0.94, e * 1.06
    if name == "pinatubos":
        p = pick("c4_co2", 0.054, 0.03, 0.08)
        f = mine("c4_fossil")
        lo_f, hi_f = (f, f) if f is not None and 30 <= f <= 40 else (33.5, 36.5)
        return lo_f / p * 0.97, hi_f / p * 1.03
    raise KeyError(name)


def check_number(q: dict, v: float | None, mine=lambda qid: None) -> bool:
    if v is None:
        return False
    c = q["check"]
    if c.get("ignore_sign"):
        v = abs(v)
    if "carry" in c:
        lo, hi = carry_range(c["carry"], mine)
        return _within(v, lo, hi)
    if "min" in c:
        return _within(v, c["min"], c["max"])
    return _within(v, c["answer"] - c["tol"], c["answer"] + c["tol"])


def points(elapsed: float, dur: float) -> int:
    """Kahoot: full marks for an instant answer, half marks at the buzzer."""
    if dur <= 0:
        return MAX_PTS
    f = min(1.0, max(0.0, elapsed / dur))
    return int(round(MAX_PTS * (1 - f / 2)))


def option_order(q: dict) -> list[int]:
    """The order options are shown in: shuffled once per question (the same for everyone), except the hunch."""
    n = len(q.get("opts", []))
    order = list(range(n))
    if q["kind"] != "hunch":
        random.Random(q["id"]).shuffle(order)
    return order


def submit(room: dict, pid: str, qid: str, raw, now: float | None = None) -> tuple[bool, str]:
    """Record a pair's answer. One answer per question, final once sent.
    raw is the option index (mc, verdict, hunch) or the typed text (num). Returns (accepted, message)."""
    now = now_() if now is None else now
    if pid not in room["pairs"]:
        return False, "You are not in this room."
    q = C.BY_ID.get(qid)
    qs = room["oc"]["qs"].get(qid)
    if q is None or qs is None:
        return False, "That question is not open."
    if pid in answers(room, qid):
        return False, "Your answer is already in."
    if qs["revealed"] or qs["closed"] is not None:
        return False, "Time is up for this question."
    if now < qs["start"] - 0.5:
        return False, "Wait for the question to open."
    if now > qs["start"] + qs["dur"] + GRACE:
        return False, "Time is up for this question."
    elapsed = round(max(0.0, now - qs["start"]), 2)
    rec = {"t": elapsed}
    if q["kind"] == "num":
        v = parse_number(raw)
        if v is None:
            return False, "Type a number."
        rec.update(raw=str(raw)[:40], num=v,
                   ok=check_number(q, v, lambda other: own(room, pid, other)))
    else:
        try:
            k = int(raw)
        except (TypeError, ValueError):
            return False, "Pick an answer."
        if not 0 <= k < len(q["opts"]):
            return False, "Pick an answer."
        rec.update(opt=k, ok=(q["kind"] != "hunch" and k == q["ans"]))
    rec["pts"] = points(elapsed, qs["dur"]) if rec["ok"] else 0
    room["oc"]["ans"].setdefault(qid, {})[pid] = rec
    return True, "Locked in."


# ---------------------------------------------------------------------------- scores
def revealed_ids(room: dict) -> list[str]:
    return [x for x in question_ids(room) if room["oc"]["qs"].get(x, {}).get("revealed")]


def totals(room: dict, only_revealed: bool = True) -> dict[str, int]:
    """Points per pair. Points show only once a question is revealed, so the board gives nothing away."""
    ids = revealed_ids(room) if only_revealed else question_ids(room)
    out = {pid: 0 for pid in players(room)}
    for qid in ids:
        for pid, a in answers(room, qid).items():
            if pid in out:
                out[pid] += a.get("pts", 0)
    return out


def ranking(room: dict, only_revealed: bool = True) -> list[tuple[str, int, int]]:
    """[(pid, total, rank)], best first. Ties share a rank; join order breaks ties for display."""
    t = totals(room, only_revealed)
    order = {pid: i for i, pid in enumerate(players(room))}
    rows = sorted(t.items(), key=lambda kv: (-kv[1], order[kv[0]]))
    out, prev, rank = [], None, 0
    for i, (pid, pts) in enumerate(rows):
        if pts != prev:
            rank, prev = i + 1, pts
        out.append((pid, pts, rank))
    return out


def option_counts(room: dict, qid: str) -> list[int]:
    q = C.BY_ID[qid]
    c = [0] * len(q.get("opts", []))
    for a in answers(room, qid).values():
        if "opt" in a:
            c[a["opt"]] += 1
    return c


def n_right(room: dict, qid: str) -> int:
    return sum(1 for a in answers(room, qid).values() if a.get("ok"))


def ruled_out(room: dict) -> set[str]:
    """Suspects stamped out on the board: those named by a verdict that has been revealed."""
    out: set[str] = set()
    for qid in revealed_ids(room):
        out.update(C.BY_ID[qid].get("rules_out", []))
    return out


def fmt_num(v: float) -> str:
    if v is None:
        return "–"
    if abs(v) >= 100:
        return f"{v:,.0f}".replace("-", "−")
    if abs(v) >= 10:
        return f"{v:.1f}".rstrip("0").rstrip(".").replace("-", "−")
    return f"{v:.3g}".replace("-", "−")


def results_rows(room: dict) -> list[dict]:
    """One row per pair and question, for the Excel export."""
    names = {pid: room["pairs"][pid]["label"] for pid in players(room)}
    rows = []
    for qid in question_ids(room):
        q = C.BY_ID[qid]
        n, _ = q_number(room, qid)
        for pid in players(room):
            a = answers(room, qid).get(pid)
            if q["kind"] == "num":
                given = a.get("raw") if a else ""
            else:
                given = q["opts"][a["opt"]] if a and "opt" in a else ""
            rows.append({"Question": n or "hunch", "Case file": q["case"], "Question text": q["q"], "Pair": names[pid],
                         "Answer": given, "Right": ("" if q["kind"] == "hunch" else ("yes" if a and a.get("ok") else "no")),
                         "Seconds": a.get("t") if a else "", "Points": a.get("pts", 0) if a else 0})
    return rows
