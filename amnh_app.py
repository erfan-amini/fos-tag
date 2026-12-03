"""Museum Day as its own app: the FroSci student guide to the American Museum of Natural History.

Deploy on Streamlit Community Cloud from this repository with this file as the main file. The same guide
is also a page of the FroSci Seminar Kit at /amnh. For the AI guide, add GEMINI_API_KEY to the app's secrets.
"""
from pathlib import Path

import streamlit as st

from tag import amnh

st.set_page_config(page_title="Museum Day · FroSci at the AMNH", page_icon=str(Path(__file__).parent / "assets" / "img" / "crown.png"),
                   layout="wide", initial_sidebar_state="collapsed")
st.navigation([st.Page(amnh.render, title="Museum Day", url_path="", default=True)], position="hidden").run()
