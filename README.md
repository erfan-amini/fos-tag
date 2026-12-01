# FroSci Seminar Kit: tools for Frontiers of Science seminars

One Streamlit app for the seminar room, at **fos-ict.streamlit.app** and, as a second deployment of the same code (`seminar_kit_app.py`), at **frosci-seminar-kit.streamlit.app**. Each address keeps its own rooms. A Home button at
the top of every page; no side menus.

| Page | What it does |
|---|---|
| **Timer** (`/timer`) | Full-screen countdown for the projector. Presets, +1/−1 minute, reminders at 10, 5 and 1 minute, a chime at the end, optional background music, light and dark screens, keyboard shortcuts (press `?`). The title and note are typed straight onto the screen and remembered in the browser. |
| **Two-Point Threshold** | Start a room; the board shows a 4-letter code and a QR. Pairs scan it, type their names, pick one of 11 symbols and a colour, and enter three thumb and three forearm readings for each participant. The board shows the class dot plots, the means, the 95% intervals (mean ± 2 SE) and whether they overlap, live. Export to Excel any time: raw readings, per-person means, summary numbers and the plot. |
| **Ballooniverse** | Same joining flow. Pairs enter the initial and final distance of three dots and the wavy line; the instructor sets the inflation time when starting the room (default 10 s). Every dot lands on the class graph of velocity against final distance, with a trend line through the origin and its slope. Export to Excel. |
| **Nuclear Diplomacy** | The K=1 Project simulation, moderated from the projector: decision slips, the attack draw with a drumroll and a needle, sanctions, history, debrief. Background music, drumroll and explosion are switches in Settings. |
| **Debate** (`/debate`) | Two teams argue each resolution, for and against; everybody else is the panel. Students scan the QR, type a first name and pick a team. The board shows the resolution, the two sides and a clock for each step (prepare, opening, rebuttal, closing, final vote). The panel votes twice, For or Against (there is no "Not sure"): once while the teams prepare and once after the closing speeches. During the speeches the vote is locked and the panel reacts with six emoji (agree, great rebuttal, surprising, changing my mind, not convinced, really?). Both votes stay hidden until the host presses Count the votes. The result compares each side before and after: the side that won over more of the panel wins; if nobody switched, or as many switched each way, the side with more votes at the end wins. Texts and times are set when the room starts and can be edited later from the Room menu; the defaults are the two resolutions of Molecules and Life 2. |
| **Data Mystery** (`/data-mystery`) | Climate and Us, Kahoot style. Year 2500: pairs restore four journal files and judge three suspects for the late-20th-century rise in CO₂ (volcanoes, forest fires, fossil fuels). Pairs scan the QR, type both names and pick a colour; the app gives each pair its own symbol. The board shows the story, each figure and question, a clock, and the groups on the left with a lock as each one answers. The host clicks **Reveal the answer**: the right option lights up, each group shows ✓ and its points or ✗, and a journal note explains. Points as in Kahoot: a right answer earns 500 to 1,000, more for answering sooner; no streak bonus. Number answers accept commas, units and a typographic minus, and calculations are checked against the pair's own earlier readings. Verdict questions stamp suspects RULED OUT; standings after each case file; a podium, the class hunches and the debrief at the end. Short version (default): 19 questions, about 30 minutes. Long version: 31 questions, about 45 minutes. Answer time Standard or Relaxed (+50%); +15 s, Stop answers and Run this question again on the board. Results to Excel from the Room menu or the final screen. Questions, answers and texts live in `tag/oc_content.py`; the rules in `tag/oc_logic.py`. |

## How the live rooms work

- Rooms and their data live in the app's memory and in `data/rooms.json`, and are
  cleared 24 hours after their last change. A pair that closes its page gets its entry
  back by scanning again and typing the same names.
- Each symbol can be taken once per room, so every pair is distinguishable on the board. In Data Mystery pairs do not pick one; the app hands out a free symbol when they join.
- The board refreshes every two seconds. Open it in full screen (F11) on the projector.
- Sections 22 and 24 get separate rooms; the room name shows on the board and in the
  export file.

## On Streamlit Community Cloud

The cloud shows the app inside an iframe. Internal links are sent to the top window by a
small script, and the timer page (`static/timer.html`) is embedded by `tag/timer.py`
with its music inlined, since the cloud does not serve static files directly.

## Sounds

Everything in `static/sounds/` is synthesized by `tools/make_sounds.py`, so nothing is
copyrighted. To use your own track, drop an MP3 with the same name in that folder:
`lobby.mp3` (hub, boards, timer), `tension.mp3` (diplomacy game), `drumroll.mp3`,
`explosion.mp3`, `pop.mp3` (a pair joins).

## Keeping the app awake

Streamlit Community Cloud puts an app to sleep after a stretch without visitors, and a
plain web request does not wake it. `.github/workflows/keepalive.yml` opens the app in a
real browser every six hours (`tools/keepalive.py`) and presses the wake-up button if
needed. GitHub switches off scheduled workflows after 60 days without a commit, so the
same job writes a timestamp commit once the last commit is 40 days old.

## Run it yourself

```bash
pip install -r requirements.txt
streamlit run streamlit_app.py
python -m pytest -q
```

The join link and QR use the address the browser sees, so they work locally and on the
cloud without configuration.

## Credits

Nuclear Diplomacy: game design, rules and country briefs by the K=1 Project, Columbia
University (k1project.columbia.edu). Flags from Wikimedia Commons (public domain).
Castle Bravo photograph: U.S. Department of Energy (public domain). Campus and reading
room photographs: Columbia University.

## Pictures in the Debate tool

- Raphael, *The School of Athens* (1509 to 1511). Public domain, through Wikimedia Commons.
- National Cancer Institute, public domain, through Wikimedia Commons: "Nurse administers a vaccine",
  "Researcher uses pipettes" and "Patient receives chemotherapy" (Rhoda Baer),
  "Monoclonal antibodies (1)" (Linda Bartlett).
- Gavel, Smithsonian American Art Museum, object 1906.9.25. CC0, through Wikimedia Commons.

## Pictures in Data Mystery

- Data figures as used in the original Climate and Us activity: Scripps CO₂ Program and NOAA (Mauna Loa CO₂, δ¹³C,
  Δ¹⁴C), the ice-core diagram, the Pinatubo temperature record, NOAA Climate.gov (fossil fuel and volcanic emissions)
  and the VEI 4+ eruption record. The δ¹³C spectrum of carbon sources is drawn by `tools/make_oc_chart.py`.
- Public domain, through Wikimedia Commons: Mount Pinatubo, 1991 (Dave Harlow, USGS); Lick Fire, Umatilla National
  Forest (U.S. Forest Service); Con Edison smokestacks, Brooklyn (Chester Higgins Jr., EPA Documerica, U.S. National
  Archives); Mauna Loa Observatory (Brian Vasel, NOAA); ice core (Lonnie Thompson, Byrd Polar Research Center);
  GISP2 ice core layers (NOAA).
