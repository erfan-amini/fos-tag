"""FroSci Seminar Kit: tools for Frontiers of Science seminars.

One app, six things: a timer for the room, two live class-data activities that pairs
feed from their phones (Two-Point Threshold, Ballooniverse), the Nuclear Diplomacy
simulation, a live Debate with a voting panel, and Data Mystery, a timed investigation (students join at /dm). Run locally with:  streamlit run streamlit_app.py
"""
from pathlib import Path

import streamlit as st

from tag import amnh, balloon, datamystery, debate, diplomacy, home, timer, tpt

st.set_page_config(page_title="FroSci Seminar Kit", page_icon=str(Path(__file__).parent / "assets" / "img" / "crown.png"),
                   layout="wide", initial_sidebar_state="expanded")

pages = [
    st.Page(home.render, title="FroSci Seminar Kit", url_path="", default=True),
    st.Page(timer.render, title="Timer", url_path="timer"),
    st.Page(tpt.render, title="Two-Point Threshold", url_path="two-point"),
    st.Page(balloon.render, title="Ballooniverse", url_path="ballooniverse"),
    st.Page(diplomacy.render, title="Nuclear Diplomacy", url_path="diplomacy"),
    st.Page(debate.render, title="Debate", url_path="debate"),
    st.Page(datamystery.render, title="Data Mystery", url_path="data-mystery"),
    st.Page(datamystery.render_student, title="Data Mystery", url_path="dm"),
    st.Page(amnh.render, title="FroSci Field Visit", url_path="amnh"),
]
st.navigation(pages, position="hidden").run()
