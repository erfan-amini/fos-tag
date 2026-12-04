"""Museum Day: simplified floor plans of the AMNH with our route, for the Map tab.

Drawn for this guide, traced from the layout of the museum's own visitor map (English edition, August 2026,
amnh.org). Coordinates are in one frame for all floors: 1360 x 1530 units, Columbus Avenue at the top,
Central Park West at the bottom, 77th Street on the left and 81st Street on the right (the same way up as
the museum's map, so the two can be compared).

Halls: a rectangle (x, y, w, h) or a circle (cx, cy, r). "part" colours a hall on our route; halls without
"part" are drawn faintly for orientation. "lx"/"ly" move a label away from the stop numbers.
Route: one polyline per part of the day, in walking order. Stop positions inside a hall are approximate.
"""
from __future__ import annotations

BUILDING = {"x": 118, "y": 318, "w": 1100, "h": 1080}

STREETS = [
    {"name": "Columbus Avenue", "x": 680, "y": 262, "rot": 0},
    {"name": "Central Park West", "x": 680, "y": 1462, "rot": 0},
    {"name": "West 77th Street", "x": 72, "y": 860, "rot": -90},
    {"name": "West 81st Street", "x": 1290, "y": 860, "rot": 90},
]

FLOORS = [   # two maps: before the show and after it (the key keeps its old name)
    {
        "id": "before", "label": "Before the show", "when": "10:00", "range": "10:00–11:25 · halls 1–6",
        "fit": [330, 940, 1300, 1395],
        "halls": [
            {"name": "Hall of Planet Earth", "x": 900, "y": 1240, "w": 305, "h": 100, "part": "earth", "lx": 1005, "ly": 1370},
            {"name": "Roosevelt Memorial Hall", "x": 575, "y": 1205, "w": 320, "h": 150, "lx": 735, "ly": 1325},
            {"name": "Biodiversity", "x": 355, "y": 1185, "w": 215, "h": 155, "part": "ocean", "lx": 455, "ly": 1325},
            {"name": "Ocean Life", "x": 355, "y": 960, "w": 215, "h": 220, "part": "ocean", "lx": 460, "ly": 990},
            {"name": "", "cx": 1062, "cy": 1086, "r": 92, "part": "cosmos"},   # the Rose Center sphere; numbers 1 and 2 carry the labels
            {"name": "North American\nMammals", "x": 655, "y": 960, "w": 145, "h": 220, "lx": 728, "ly": 1070},
            {"name": "Giant-Screen Theater", "x": 640, "y": 770, "w": 200, "h": 150},
        ],
        "marks": [
            {"kind": "meet", "x": 1240, "y": 1150, "side": "l", "label": "9:45",
             "text": "9:45: meet at the 81st Street (Rose Center) entrance. We go in together at 10:00."},
        ],
        "areas": [
            {"n": 1, "name": "Hall of the Universe", "cap": "Lower level", "capSide": "t", "time": "10:00–10:30", "x": 1168, "y": 1030,
             "stops": ["spectrum", "universe", "willamette", "scales", "blackholes"]},
            {"n": 2, "name": "Scales of the Universe, Big Bang, Cosmic Pathway", "cap": "Floor 2", "capSide": "l", "time": "10:30–10:45", "x": 1000, "y": 1060,
             "stops": ["scalesuniverse", "bigbang", "cosmicpathway"]},
            {"n": 3, "name": "Hall of Planet Earth", "time": "10:45–11:05", "x": 1050, "y": 1290,
             "stops": ["earthcycles", "earthevolved", "readrocks", "climate", "habitable"]},
            {"n": 4, "name": "Biodiversity", "time": "11:05", "x": 470, "y": 1262, "stops": ["spectrumlife"]},
            {"n": 5, "name": "Ocean Life", "time": "11:15", "x": 462, "y": 1070, "stops": ["whale"]},
            {"n": 6, "name": "Hayden Planetarium", "cap": "11:25 meet", "time": "11:25 meet · 11:30 show", "x": 880, "y": 1172,
             "stops": ["fullmoon", "planetarium"]},
        ],
        "route": [
            {"part": "universe", "pts": [[1240, 1150], [1168, 1030], [1000, 1060]]},
            {"part": "cosmos", "pts": [[1000, 1060], [1030, 1190], [1050, 1290]]},
            {"part": "earth", "pts": [[1050, 1290], [930, 1288]]},
            {"part": "ocean", "pts": [[930, 1288], [880, 1284], [735, 1290], [600, 1280], [470, 1262], [466, 1175], [462, 1070],
                                      [492, 1080], [500, 1190], [600, 1245], [735, 1250], [850, 1228], [880, 1172]]},
        ],
    },
    {
        "id": "after", "label": "After the show", "when": "11:55", "range": "11:55–12:30 · halls 7–9",
        "fit": [150, 318, 1215, 1270],
        "halls": [
            {"name": "Hayden Planetarium", "cx": 1062, "cy": 1086, "r": 92, "part": "show", "lx": 1062, "ly": 975},
            {"name": "Roosevelt Memorial Hall", "x": 575, "y": 1205, "w": 320, "h": 150, "lx": 735, "ly": 1325},
            {"name": "North American\nMammals", "x": 655, "y": 960, "w": 145, "h": 220, "part": "life", "lx": 700, "ly": 1065},
            {"name": "Small Mammals", "x": 600, "y": 925, "w": 200, "h": 32, "part": "life", "lx": 790, "ly": 898},
            {"name": "Northwest Coast", "x": 312, "y": 775, "w": 293, "h": 130, "part": "life", "lx": 460, "ly": 815},
            {"name": "77th St lobby", "x": 155, "y": 760, "w": 155, "h": 140, "part": "life", "lx": 162, "ly": 945, "la": "l"},
            {"name": "Human Origins", "x": 190, "y": 470, "w": 140, "h": 250, "part": "life", "lx": 268, "ly": 540, "la": "l"},
            {"name": "Meteorites", "x": 175, "y": 345, "w": 150, "h": 120, "part": "life", "lx": 250, "ly": 336},
            {"name": "Gems & Minerals", "x": 330, "y": 362, "w": 270, "h": 108, "part": "life", "lx": 375, "ly": 336, "la": "l"},
            {"name": "Gilder Center", "x": 605, "y": 455, "w": 275, "h": 200, "part": "life", "lx": 745, "ly": 560},
            {"name": "Giant-Screen Theater", "x": 640, "y": 770, "w": 200, "h": 150},
            {"name": "Ocean Life", "x": 355, "y": 960, "w": 215, "h": 220},
            {"name": "Biodiversity", "x": 355, "y": 1185, "w": 215, "h": 155},
            {"name": "NY State Environment", "x": 180, "y": 990, "w": 160, "h": 170},
        ],
        "marks": [
            {"kind": "meet", "x": 760, "y": 398, "label": "12:30",
             "text": "12:30: gather at the Gilder Center doors on Columbus Avenue at 79th Street, then walk to lunch."},
            {"kind": "door", "x": 108, "y": 850, "label": "", "text": "77th Street entrance."},
        ],
        "areas": [
            {"n": 6, "name": "Hayden Planetarium", "cap": "start", "time": "the show ends 11:55", "x": 1062, "y": 1086,
             "stops": ["planetarium"]},
            {"n": 7, "name": "Human Origins", "time": "after the show", "x": 232, "y": 615, "stops": ["lucy"]},
            {"n": 8, "name": "Meteorites", "time": "after the show", "x": 250, "y": 412, "stops": ["ahnighito"]},
            {"n": 9, "name": "Gems and Minerals", "time": "until 12:30", "x": 470, "y": 420, "stops": ["starofindia", "geodes"]},
        ],
        "route": [
            {"part": "life", "pts": [[1062, 1086], [960, 1188], [860, 1214], [760, 1220], [735, 1185], [735, 1060], [735, 965],
                                     [650, 942], [645, 882], [460, 878], [330, 868], [240, 850], [232, 760], [232, 615], [238, 520],
                                     [250, 412], [330, 414], [470, 420], [640, 465], [720, 470], [760, 398]]},
        ],
    },
]

PLANS = {"building": BUILDING, "streets": STREETS, "floors": FLOORS,
         "source": "https://www.amnh.org/content/download/385996/5752508/file/English.pdf"}
