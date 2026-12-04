"""Museum Day: the student guide to the FroSci trip to the American Museum of Natural History.

A page of the Seminar Kit (/amnh) and also its own app (amnh_app.py), for students' phones in the halls.
The screens are one browser component (tag/amnh_ui/); the content is tag/amnh_content.py and the
floor plans are tag/amnh_plans.py. Map first: two maps, one number per hall (spring 2027 version).
The AI guide was taken out on Dec 3, 2026 at Erfan's request.
Dec 4, 2026: colour by floor with a floor tag on each hall, a snack break, a desktop version chosen by device, a title on top.
"""
from __future__ import annotations

import json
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


def render():
    st.html(PAGE_CSS)
    _component(data=_data(), key="amnh")
