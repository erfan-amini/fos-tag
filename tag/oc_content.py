"""Data Mystery: the story, the case files and every question.

Adapted for live, Kahoot-style play from the CU1 seminar activity Data Mystery.
Every question has a `short` flag: the short version (the default, about 30 minutes)
plays only the questions marked short=True; the long version plays all of them.

Question kinds
  hunch    a class poll with no points (who do you suspect?)
  mc       multiple choice; `ans` is the index of the right option
  verdict  multiple choice about the suspects; scored like mc
  num      a number typed on the phone; checked by `check` (see oc_logic.check_number)

Number checks
  {"answer": x, "tol": t}          right if within ±t of x
  {"min": a, "max": b}             right anywhere from a to b
  {"ignore_sign": True}            −0.6 and 0.6 both count
  {"carry": "name"}                the expected value is worked out from the pair's OWN earlier
                                   answers (oc_logic.CARRY), so one misread graph does not sink
                                   every later step
"""
from __future__ import annotations

TITLE = "Data Mystery"
YEAR = "2500"

STORY = [
    "The year is 2500. CO₂ has been steady at 280 ppm for centuries. The Coffee Spill of 2101 wiped out "
    "almost every archive, so little is known about life before it.",
    "You are data archaeologists digging through the servers in the ruins of Old Columbia University. "
    "One recovered file shows CO₂ shooting up in the late 20th and early 21st centuries.",
    "Where did that CO₂ come from? One research assistant blames volcanoes. Another blames forest fires. "
    "Your hunch: humans burning fossil fuels. Restore the journal files and find out.",
]

SUSPECTS = [
    {"id": "volcanoes", "name": "Volcanoes", "img": "oc_volcano.jpg", "who": "Research assistant 1"},
    {"id": "fires", "name": "Forest fires", "img": "oc_fire.jpg", "who": "Research assistant 2"},
    {"id": "fossil", "name": "Fossil fuels", "img": "oc_fossil.jpg", "who": "Your hunch"},
]

# Figures. Data figures came with the original activity (Scripps CO₂ Program, NOAA and published studies);
# the isotope spectrum is drawn by tools/make_oc_chart.py from the activity's own numbers.
FIGURES = {
    "keeling": ("oc_fig_keeling.png", "Atmospheric CO₂ at Mauna Loa Observatory"),
    "d13c": ("oc_fig_d13c.png", "δ¹³C at Mauna Loa (black) and the South Pole (red)"),
    "d14c": ("oc_fig_d14c.png", "Δ¹⁴C at seven stations"),
    "spectrum": ("oc_fig_spectrum.png", "δ¹³C of carbon sources"),
    "spectrum_q": ("oc_fig_spectrum_q.png", "δ¹³C of carbon sources (two rows still corrupted)"),
    "mlo": ("oc_fig_mlo.png", "CO₂ at Mauna Loa, 1958 to 2024"),
    "icecore": ("oc_fig_icecore.png", "CO₂ in air bubbles of an Antarctic ice core"),
    "pinatubo": ("oc_fig_pinatubo.png", "Global temperature change around the Pinatubo eruption"),
    "fossil": ("oc_fig_fossil.png", "CO₂ from fossil fuels and from volcanoes"),
    "eruptions": ("oc_fig_eruptions.png", "Eruptions larger than 0.1 km³ (VEI 4+) per year"),
}

# The rebuilt isotope table (shown with case file 2).
ISOTOPE_TABLE = {
    "head": ["Source", "δ¹³C (‰)", "Δ¹⁴C (‰)"],
    "rows": [["Living plants", "−26", "+45"], ["Fossil fuels", "−28", "−1,000"], ["Volcanoes", "−6", "−1,000"],
             ["Ocean (surface water)", "0", "+45"], ["Air today", "−8", "+45"]],
}

CASES = {
    1: {"file": "JOURNAL_ENTRY_1.LOG", "title": "The isotope fingerprint", "photo": "oc_maunaloa.jpg",
        "figs": ["d13c", "d14c"],
        "text": "Carbon comes as ¹²C (about 99%), ¹³C (about 1%) and a trace of radioactive ¹⁴C. Plants prefer the light "
                "¹²C. ¹⁴C decays with a half-life of about 5,700 years. These records come from Mauna Loa, Hawaii, "
                "and from the South Pole.",
        "takeaway": "The fingerprint: whatever is adding the CO₂ has less ¹³C and less ¹⁴C than the air."},
    2: {"file": "JOURNAL_ENTRY_2.LOG", "title": "Where the carbon comes from", "photo": "oc_layers.png",
        "figs": ["spectrum"], "table": True,
        "text": "The lab measured δ¹³C and Δ¹⁴C in many carbon sources. Match each suspect to the fingerprint.",
        "takeaway": "Only fossil fuels are low in both ¹³C and ¹⁴C. Volcanoes fail on δ¹³C; forest fires fail on Δ¹⁴C."},
    3: {"file": "JOURNAL_ENTRY_3.LOG", "title": "The Antarctic ice core", "photo": "oc_icecore.jpg",
        "figs": ["icecore", "mlo"],
        "text": "Air bubbles sealed in Antarctic ice are a proxy for the atmosphere of the past. "
                "How fast is CO₂ rising today, compared with the ice-core record?",
        "takeaway": "Today's rise is about 76 times faster than the fastest stretch in 27,000 years of ice."},
    4: {"file": "JOURNAL_ENTRY_4.LOG", "title": "Mount Pinatubo, 1991", "photo": "oc_volcano.jpg",
        "figs": ["pinatubo", "fossil", "eruptions"],
        "text": "In 1991 Mount Pinatubo in the Philippines blasted about 20 million tons of SO₂ 35 to 40 km up, into the "
                "stratosphere. Could eruptions like this explain the CO₂?",
        "takeaway": "Matching fossil fuels would take about 650 Pinatubos a year. The real rate is under one."},
}

ROMAN = {1: "I", 2: "II", 3: "III", 4: "IV"}

# The investigation screens: the boot lines, the file trail and the journal text each file types out.
BOOT = ["BIOS CHECK ............ OK", "MOUNTING COLUMBIA_SERVER_V7.2 ............ OK",
        "SCANNING SECTOR 7 ............ 4 CORRUPTED JOURNAL FILES FOUND"]

FILES = [
    {"key": "intro", "file": "INTRO.LOG", "title": "A recovered file", "color": "slate"},
    {"key": "e1", "file": "JOURNAL_ENTRY_1.LOG", "title": "The isotope fingerprint", "color": "moss"},
    {"key": "e2", "file": "JOURNAL_ENTRY_2.LOG", "title": "Where the carbon comes from", "color": "tan"},
    {"key": "e3", "file": "JOURNAL_ENTRY_3.LOG", "title": "The Antarctic ice core", "color": "ice"},
    {"key": "e4", "file": "JOURNAL_ENTRY_4.LOG", "title": "Mount Pinatubo, 1991", "color": "rust"},
    {"key": "verdict", "file": "CASE_FILE.LOG", "title": "The verdict", "color": "gold"},
]

# Lab-notebook voice. These paragraphs set up each file without giving away its answers.
JOURNAL = {
    1: ["Finally done plotting every δ¹³C and Δ¹⁴C measurement from the stations.",
        "A reminder for the lab. Carbon comes in three isotopes: ¹²C (about 99%), ¹³C (about 1%) and a trace of "
        "radioactive ¹⁴C. Plants take up the light ¹²C more easily than ¹³C.",
        "δ¹³C compares a sample with a reference standard, in parts per thousand (‰). Nearly everything on Earth has "
        "a negative δ¹³C, so we watch how the value changes over time.",
        "Δ¹⁴C does the same for ¹⁴C. The capital Δ means the value is corrected, so it tracks only how much ¹⁴C is "
        "left. ¹⁴C decays with a half-life of about 5,700 years.",
        "The records come from Mauna Loa, Hawaii, and from the South Pole. Study the trends before you answer."],
    2: ["Turns out I had more analysis to do. The lab finished measuring isotopes in many carbon-bearing materials.",
        "The table in the archive lists δ¹³C and Δ¹⁴C for each source. The spectrum chart shows how the δ¹³C values "
        "compare across sources.",
        "We already know what is happening to the air. Now match it to a source.",
        "One more note: ¹⁴C is radioactive. Anything millions of years old has essentially none left."],
    3: ["Back from Antarctica. It was brutally cold, but we got the core.",
        "Air bubbles trapped in the ice are a proxy for the atmosphere at the time each bubble sealed. Deeper ice "
        "holds older air.",
        "I set our ice-core record next to the Mauna Loa record. The question for this file: how fast is CO₂ rising "
        "now, compared with the fastest natural rise in the ice?",
        "Assume a constant rate over each stretch: rate = change in CO₂ ÷ number of years."],
    4: ["Notes from today's lab talk on Mount Pinatubo, in the Philippines.",
        "In 1991 Pinatubo blasted about 20 million tons of sulfur dioxide 35 to 40 km up, into the stratosphere. "
        "The SO₂ formed sulfate aerosol: bright particles that reflect sunlight back to space.",
        "Climate models predicted a few years of global cooling. Observations from 1991 to 1994 tested the prediction.",
        "Volcanoes also release CO₂. Could eruptions like this one add up to the rise we see?"],
}
VERDICT_TEXT = ["Every journal file is restored. Time to close the case.",
                "Weigh the isotope fingerprint, the speed of the rise and the scale of the emissions."]

# Answer windows in seconds (before the room's speed setting).
T_POLL, T_IDEA, T_READ, T_CALC = 20, 25, 45, 75

QUESTIONS: list[dict] = [
    # ------------------------------------------------------------------ the hunch (no points)
    {"id": "hunch", "case": 0, "kind": "hunch", "short": True, "t": T_POLL, "figs": ["keeling"],
     "q": "Your hunch, before any evidence: what drove the fast rise in CO₂?",
     "opts": ["Volcanoes", "Forest fires", "Fossil fuels"]},

    # ------------------------------------------------------------------ case 1
    {"id": "c1_ratio", "case": 1, "kind": "mc", "short": False, "t": T_IDEA, "figs": [],
     "q": "δ¹³C compares the ratio of which two isotopes, in the sample and in a standard?",
     "opts": ["¹³C to ¹²C", "¹⁴C to ¹²C", "¹³C to ¹⁴C"], "ans": 0,
     "note": "δ¹³C is the ¹³C/¹²C ratio of the sample compared with the same ratio in a reference standard."},
    {"id": "c1_neg", "case": 1, "kind": "mc", "short": True, "t": T_IDEA, "figs": ["d13c"],
     "q": "Air has a δ¹³C of about −8‰. The minus sign means the air has…",
     "opts": ["less ¹³C than the standard", "more ¹³C than the standard", "no ¹³C at all", "more ¹⁴C than ¹³C"], "ans": 0,
     "note": "Negative δ¹³C: less ¹³C (relative to ¹²C) than the standard. Almost everything on Earth is negative."},
    {"id": "c1_1980", "case": 1, "kind": "num", "short": False, "t": T_READ, "figs": ["d13c"], "unit": "‰",
     "q": "Read the graph: δ¹³C in 1980, in ‰. Keep the minus sign.",
     "check": {"answer": -7.5, "tol": 0.2}, "show": "−7.5‰ (−7.7 to −7.3 accepted)",
     "note": "A missing minus sign is a different number."},
    {"id": "c1_2020", "case": 1, "kind": "num", "short": True, "t": T_READ, "figs": ["d13c"], "unit": "‰",
     "q": "Read the graph: δ¹³C in 2020, in ‰. Keep the minus sign.",
     "check": {"answer": -8.5, "tol": 0.2}, "show": "−8.5‰ (−8.7 to −8.3 accepted)",
     "note": "From about −7.5‰ in 1980 to −8.5‰ in 2020: the air is losing ¹³C."},
    {"id": "c1_wiggle", "case": 1, "kind": "mc", "short": True, "t": 30, "figs": ["d13c"],
     "q": "Mauna Loa (black) zigzags far more each year than the South Pole (red). Why?",
     "opts": ["The North has more land plants: they take up CO₂ in summer and release it in winter",
              "Mauna Loa is a volcano that erupts every winter",
              "The South Pole is too cold to measure carbon properly",
              "Warm tropical water releases ¹³C every summer"], "ans": 0,
     "note": "Photosynthesis prefers ¹²C, so the northern growing season leaves the air richer in ¹³C each summer."},
    {"id": "c1_d14c", "case": 1, "kind": "mc", "short": True, "t": T_IDEA, "figs": ["d14c"],
     "q": "Δ¹⁴C at all seven stations, over time, is…",
     "opts": ["decreasing", "increasing", "stable"], "ans": 0,
     "note": "Both δ¹³C and Δ¹⁴C are falling. The added carbon is low in ¹³C and low in ¹⁴C."},

    # ------------------------------------------------------------------ case 2
    {"id": "c2_row_ff", "case": 2, "kind": "mc", "short": False, "t": T_IDEA, "figs": ["spectrum_q"],
     "q": "Corrupted row A on the chart (about −31 to −26‰). Which source is it?",
     "opts": ["Fossil fuels", "Volcanoes", "Ocean", "Atmosphere"], "ans": 0,
     "note": "Fossil fuels average about −28‰: ancient plants that preferred ¹²C."},
    {"id": "c2_row_vol", "case": 2, "kind": "mc", "short": False, "t": T_IDEA, "figs": ["spectrum_q"],
     "q": "Corrupted row B on the chart (about −8.5 to −3‰). Which source is it?",
     "opts": ["Volcanoes", "Living plants", "Fossil fuels", "Ocean"], "ans": 0,
     "note": "Volcanic carbon averages about −6‰, a little higher than the air (−8‰)."},
    {"id": "c2_low", "case": 2, "kind": "mc", "short": True, "t": T_IDEA, "figs": ["spectrum"],
     "q": "The air's δ¹³C is falling. So the CO₂ being added must have a δ¹³C that is…",
     "opts": ["lower than the air's", "higher than the air's", "the same as the air's"], "ans": 0,
     "note": "Like pouring a weaker drink into a strong punch: adding low-¹³C carbon dilutes the air's ¹³C."},
    {"id": "c2_pair", "case": 2, "kind": "mc", "short": True, "t": 30, "figs": ["spectrum"], "table": True,
     "q": "Which two sources have a δ¹³C well below the air's (−8‰)?",
     "opts": ["Fossil fuels and living plants", "Volcanoes and ocean water", "Ocean water and living plants",
              "Volcanoes and fossil fuels"], "ans": 0,
     "note": "Living plants (−26‰) and fossil fuels (−28‰): photosynthesis prefers ¹²C, and fossil fuels are ancient plants."},
    {"id": "c2_air14", "case": 2, "kind": "mc", "short": False, "t": T_IDEA, "figs": [], "table": True,
     "q": "The air's Δ¹⁴C (+45‰) matches which two sources?",
     "opts": ["Living plants and ocean water", "Fossil fuels and volcanoes", "Volcanoes and ocean water",
              "Fossil fuels and living plants"], "ans": 0,
     "note": "Living things and surface water swap carbon with the air, so they share its ¹⁴C."},
    {"id": "c2_c14", "case": 2, "kind": "mc", "short": True, "t": 30, "figs": [], "table": True,
     "q": "Of those two, which has the least ¹⁴C, and why?",
     "opts": ["Fossil fuels: they are millions of years old, so their ¹⁴C has decayed",
              "Living plants: photosynthesis removes ¹⁴C",
              "Fossil fuels: burning destroys ¹⁴C",
              "Living plants: they are too young to hold any ¹⁴C"], "ans": 0,
     "note": "¹⁴C has a half-life of about 5,700 years. After millions of years, none is left: Δ¹⁴C = −1,000‰."},
    {"id": "v_iso", "case": 2, "kind": "verdict", "short": True, "t": T_IDEA, "figs": [], "table": True,
     "q": "Verdict: which suspects fail the isotope test?",
     "opts": ["Both volcanoes and forest fires", "Volcanoes only", "Forest fires only", "Neither"], "ans": 0,
     "rules_out": ["volcanoes", "fires"],
     "note": "Volcanoes (−6‰) cannot pull δ¹³C down. Burning living plants adds ¹⁴C-rich carbon, so fires cannot pull Δ¹⁴C down."},

    # ------------------------------------------------------------------ case 3
    {"id": "c3_8k", "case": 3, "kind": "num", "short": True, "t": T_READ, "figs": ["icecore"], "unit": "ppm",
     "q": "Ice core: what was the CO₂ about 8,000 years ago, in ppm?",
     "check": {"answer": 320, "tol": 10}, "show": "320 ppm (310 to 330 accepted)",
     "note": "From 10,000 years ago (260 ppm) to 8,000 years ago (320 ppm): (320 − 260) ÷ 2,000 = 0.03 ppm per year, "
             "the fastest rise in the core."},
    {"id": "c3_max", "case": 3, "kind": "num", "short": False, "t": T_READ, "figs": ["icecore"], "unit": "ppm",
     "q": "What is the highest CO₂ in the whole ice core, in ppm?",
     "check": {"answer": 325, "tol": 5}, "show": "325 ppm, about 23,000 years ago",
     "note": "In 27,000 years of ice, CO₂ never passed about 325 ppm."},
    {"id": "c3_ancient", "case": 3, "kind": "num", "short": False, "t": T_CALC, "figs": ["icecore"], "unit": "ppm/yr",
     "q": "Rate of rise from 10,000 years ago (260 ppm) to 8,000 years ago, in ppm per year.",
     "check": {"carry": "ancient"}, "show": "(320 − 260) ÷ 2,000 = 0.03 ppm per year",
     "note": "Your own reading of the 8,000-year value counts."},
    {"id": "c3_now", "case": 3, "kind": "num", "short": True, "t": T_READ, "figs": ["mlo"], "unit": "ppm",
     "q": "Mauna Loa: what was the CO₂ in 2024, in ppm?",
     "check": {"answer": 425, "tol": 5}, "show": "about 425 ppm (420 to 430 accepted)",
     "note": "Higher than anything in 27,000 years of ice."},
    {"id": "c3_rate", "case": 3, "kind": "num", "short": True, "t": T_CALC, "figs": ["mlo"], "unit": "ppm/yr",
     "q": "CO₂ was 370 ppm in 2000. How fast did it rise from 2000 to 2024, in ppm per year?",
     "check": {"carry": "modern"}, "show": "(425 − 370) ÷ 24 ≈ 2.3 ppm per year",
     "note": "Worked from your own 2024 reading."},
    {"id": "c3_times", "case": 3, "kind": "num", "short": True, "t": T_CALC, "figs": [], "unit": "times",
     "q": "How many times faster is today's rise than the fastest stretch in the ice core (0.03 ppm per year)?",
     "check": {"carry": "times"}, "show": "2.29 ÷ 0.03 ≈ 76 times",
     "note": "Worked from your own rates."},
    {"id": "v_rate", "case": 3, "kind": "verdict", "short": True, "t": T_IDEA, "figs": [],
     "q": "Verdict: which suspect can explain a rise this sudden, about 76 times faster than anything in the ice?",
     "opts": ["Fossil fuels", "Volcanoes", "Forest fires", "This evidence can't tell"], "ans": 0,
     "note": "Volcanoes and fires have always been with us; the sudden rise matches the industrial age."},

    # ------------------------------------------------------------------ case 4
    {"id": "c4_agree", "case": 4, "kind": "mc", "short": False, "t": T_IDEA, "figs": ["pinatubo"],
     "q": "The climate model predicted cooling after Pinatubo. Did the model and the observations agree?",
     "opts": ["Yes, they agree", "No, they disagree"], "ans": 0,
     "note": "Both curves drop by about half a degree and recover within a few years."},
    {"id": "c4_drop", "case": 4, "kind": "num", "short": True, "t": T_READ, "figs": ["pinatubo"], "unit": "°C",
     "q": "After the eruption, global temperature dropped by about how much, in °C?",
     "check": {"min": 0.4, "max": 0.8, "ignore_sign": True}, "show": "about 0.5 to 0.7 °C (0.4 to 0.8 accepted)",
     "note": "A big eruption cools the planet for a few years."},
    {"id": "c4_years", "case": 4, "kind": "num", "short": False, "t": T_READ, "figs": ["pinatubo"], "unit": "years",
     "q": "About how many years did the cooling last?",
     "check": {"min": 2, "max": 4}, "show": "about 3 years (2 to 4 accepted)",
     "note": "The aerosols settle out of the stratosphere within a few years."},
    {"id": "c4_why", "case": 4, "kind": "mc", "short": True, "t": 30, "figs": ["pinatubo"],
     "q": "Why did the planet cool?",
     "opts": ["Sulfate aerosols in the stratosphere reflected sunlight back to space",
              "Volcanic CO₂ absorbed the incoming heat",
              "Ash trapped heat at the surface",
              "Lava cooled the ocean"], "ans": 0,
     "note": "The bright particles raise reflectivity high above the clouds, and rain cannot wash them out."},
    {"id": "c4_co2", "case": 4, "kind": "num", "short": True, "t": T_CALC, "figs": [], "unit": "Gt",
     "q": "Pinatubo released 18,194 kilotons of SO₂, and CO₂ ÷ SO₂ = 2.97. How much CO₂ did it release, in "
          "gigatons? (1 Gt = 1,000,000 kt)",
     "check": {"answer": 0.054, "tol": 0.004}, "show": "18,194 kt × 2.97 = 54,036 kt ≈ 0.054 Gt",
     "note": "One of the biggest eruptions of the century: about 0.054 Gt of CO₂."},
    {"id": "c4_fossil", "case": 4, "kind": "num", "short": False, "t": T_READ, "figs": ["fossil"], "unit": "Gt/yr",
     "q": "Read the graph: by the 2010s, how much CO₂ did fossil fuels release per year, in gigatons?",
     "check": {"answer": 35, "tol": 1.5}, "show": "about 35 Gt per year",
     "note": "Volcanoes, for comparison, sit near the bottom of the graph."},
    {"id": "c4_count", "case": 4, "kind": "num", "short": True, "t": T_CALC, "figs": ["fossil"], "unit": "eruptions/yr",
     "q": "Fossil fuels release about 35 Gt of CO₂ a year. How many Pinatubo-sized eruptions per year would match that?",
     "check": {"carry": "pinatubos"}, "show": "35 ÷ 0.054 ≈ 650 eruptions every year",
     "note": "Worked from your own Pinatubo number."},
    {"id": "c4_real", "case": 4, "kind": "num", "short": True, "t": T_READ, "figs": ["eruptions"], "unit": "per year",
     "q": "In reality, how many eruptions this size (VEI 4+) happen per year on average?",
     "check": {"min": 0.3, "max": 1.0}, "show": "about 0.5 per year (0.3 to 1 accepted)",
     "note": "About one every two years, against the 650 a year we would need."},
    {"id": "c4_max", "case": 4, "kind": "num", "short": False, "t": T_READ, "figs": ["eruptions"], "unit": "in one year",
     "q": "Since 1800, what is the most eruptions this size in a single year?",
     "check": {"answer": 4, "tol": 0.1}, "show": "4, around 1902",
     "note": "Even the busiest year is nowhere near 650."},
    {"id": "c4_trend", "case": 4, "kind": "mc", "short": False, "t": T_IDEA, "figs": ["eruptions"],
     "q": "Over time, the number of big eruptions per year is…",
     "opts": ["stable", "rising", "falling"], "ans": 0,
     "note": "No upward trend in eruptions, while CO₂ climbs fast."},

    # ------------------------------------------------------------------ the final verdict
    {"id": "v_final", "case": 5, "kind": "verdict", "short": True, "t": T_IDEA, "figs": [],
     "q": "Case file: what caused the rise in CO₂?",
     "opts": ["Fossil fuels", "Volcanoes", "Forest fires", "All three, about equally"], "ans": 0,
     "rules_out": ["volcanoes", "fires"],
     "note": "Fossil fuels fit every line of evidence: the isotope fingerprint, the speed and the scale."},
]

BY_ID = {q["id"]: q for q in QUESTIONS}

DEBRIEF = [
    "Walk through it: which evidence ruled out volcanoes? Which ruled out forest fires?",
    "Which line of evidence convinced you most, and why?",
    "What else could add CO₂ to the air? How would you test it with isotopes?",
]

CREDITS = ("Adapted from the Climate and Us seminar activity Data Mystery. Data figures: Scripps CO₂ Program, "
           "NOAA and published studies, as used in the original activity. Photographs, public domain through Wikimedia "
           "Commons: Mount Pinatubo, 1991 (Dave Harlow, USGS); Lick Fire, Umatilla National Forest (U.S. Forest Service); "
           "Con Edison smokestacks, Brooklyn (Chester Higgins Jr., EPA Documerica, U.S. National Archives); Mauna "
           "Loa Observatory (Brian Vasel, NOAA); ice core (Lonnie Thompson, Byrd Polar Research Center); GISP2 ice core "
           "layers (NOAA).")


def version_questions(version: str) -> list[dict]:
    return [q for q in QUESTIONS if version == "long" or q["short"]]


def count_scored(version: str) -> int:
    return sum(1 for q in version_questions(version) if q["kind"] != "hunch")
