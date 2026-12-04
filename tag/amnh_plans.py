"""Museum Day: simplified floor plans of the AMNH with our route, for the Map tab (spring 2027: Part 1 and Part 2).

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

FLOORS = [   # the two maps (the key keeps its old name): Part 1, the Rose Center; Part 2, the halls
    {
        "id": "p1", "label": "Part 1 · Space", "range": "10:00–11:45 · halls 1–3",
        "fit": [800, 925, 1300, 1270], "aspect": 1.45,
        "halls": [
            {"name": "", "cx": 1062, "cy": 1086, "r": 92, "part": "cosmos"},   # the Hayden Sphere
            {"name": "Rose Center", "x": 900, "y": 990, "w": 305, "h": 245, "lx": 945, "ly": 1008, "la": "l"},
            {"name": "Hall of Planet Earth", "x": 900, "y": 1240, "w": 305, "h": 100, "ly": 1262},
            {"name": "Grand\nFoyer", "x": 1208, "y": 1010, "w": 0, "h": 0, "lx": 1262, "ly": 1185},
            {"name": "Roosevelt\nMemorial Hall", "x": 575, "y": 1205, "w": 320, "h": 150, "lx": 850, "ly": 1268},
        ],
        "marks": [
            {"kind": "meet", "x": 1242, "y": 1108, "side": "t", "label": "9:45",
             "text": "9:45: meet at the 81st Street (Rose Center) entrance. We go in together at 10:00."},
            {"kind": "meet", "x": 880, "y": 1150, "side": "l", "label": "10:55",
             "text": "10:55: meet at the big FULL MOON sign in front of the Hayden Planetarium, Floor 1."},
            {"kind": "down", "x": 1078, "y": 1172, "side": "l", "label": "To Part 2 →", "go": 2,
             "text": "The Cosmic Pathway ends here on Floor 1. Walk into the Hall of Planet Earth: that is Part 2."},
        ],
        "areas": [
            {"n": 1, "cap": "Lower level", "capSide": "b", "x": 1185, "y": 1198},
            {"n": 2, "cap": "Show", "capSide": "l", "x": 1035, "y": 1060},
            {"n": 3, "cap": "Floor 2", "capSide": "t", "x": 1150, "y": 1005},
        ],
        "route": [
            {"part": "universe", "pts": [[1242, 1108], [1185, 1198], [1000, 1218], [900, 1200], [880, 1150]]},
            {"part": "show", "pts": [[880, 1150], [1035, 1060]]},
            {"part": "cosmos", "pts": [[1035, 1060], [1150, 1005], [1192, 1085], [1160, 1148], [1078, 1172]]},
        ],
        # on the museum's own map: keep its hall names readable
        "official": {
            "areas": {"1": [1185, 1198], "2": [1035, 1060], "3": [1150, 1005]},
            "marks": {"10:55": {"x": 880, "y": 1150, "side": "b"}},
            "route": [
                {"part": "universe", "pts": [[1242, 1108], [1185, 1198], [1000, 1218], [900, 1200], [880, 1150]]},
                {"part": "show", "pts": [[880, 1150], [852, 1135], [852, 1060], [1035, 1060]]},
                {"part": "cosmos", "pts": [[1035, 1060], [1150, 1005], [1140, 1085], [1120, 1150], [1078, 1172]]},
            ],
        },
    },
    {
        "id": "p2", "label": "Part 2 · The halls", "range": "11:45–1:00 · halls 4–10",
        "fit": [120, 290, 1180, 1392], "aspect": 0.96,
        "halls": [
            {"name": "Hall of Planet Earth", "x": 900, "y": 1240, "w": 305, "h": 100, "part": "earth", "lx": 1010, "ly": 1365},
            {"name": "Roosevelt Memorial Hall", "x": 575, "y": 1205, "w": 320, "h": 150, "lx": 735, "ly": 1325},
            {"name": "Biodiversity", "x": 355, "y": 1185, "w": 215, "h": 155, "part": "ocean", "lx": 455, "ly": 1325},
            {"name": "Ocean Life", "x": 355, "y": 960, "w": 215, "h": 220, "part": "ocean", "lx": 460, "ly": 990},
            {"name": "N. American\nForests", "x": 140, "y": 1170, "w": 205, "h": 190, "part": "life", "lx": 200, "ly": 1320},
            {"name": "NY State", "x": 180, "y": 990, "w": 160, "h": 170, "part": "life", "lx": 272, "ly": 1105, "la": "l"},
            {"name": "77th St\nlobby", "x": 155, "y": 760, "w": 155, "h": 140, "lx": 190, "ly": 812},
            {"name": "Human Origins", "x": 190, "y": 470, "w": 140, "h": 250, "part": "life", "lx": 268, "ly": 540, "la": "l"},
            {"name": "Meteorites", "x": 175, "y": 345, "w": 150, "h": 120, "part": "life", "lx": 250, "ly": 336},
            {"name": "Gems & Minerals", "x": 330, "y": 362, "w": 270, "h": 108, "part": "life", "lx": 375, "ly": 336, "la": "l"},
            {"name": "Gilder Center", "x": 605, "y": 455, "w": 275, "h": 200, "part": "life", "lx": 745, "ly": 560},
            {"name": "Northwest Coast", "x": 312, "y": 775, "w": 293, "h": 130},
            {"name": "North American\nMammals", "x": 655, "y": 960, "w": 145, "h": 220},
            {"name": "Small Mammals", "x": 600, "y": 925, "w": 200, "h": 32},
            {"name": "Giant-Screen\nTheater", "x": 640, "y": 770, "w": 200, "h": 150},
            {"name": "Program\nTheaters", "x": 430, "y": 540, "w": 95, "h": 160},
            {"name": "Cafe\non 1", "x": 140, "y": 712, "w": 62, "h": 46},
            {"name": "Discovery\nRoom", "x": 140, "y": 905, "w": 60, "h": 80, "lx": 182, "ly": 950},
            {"name": "Sensory\nRoom", "x": 355, "y": 905, "w": 75, "h": 50},
            {"name": "Planetarium", "cx": 1062, "cy": 1086, "r": 92},
        ],
        "marks": [
            {"kind": "up", "x": 1095, "y": 1218, "side": "l", "label": "← From Part 1", "go": 1,
             "text": "The Cosmic Pathway ends here, by the Hall of Planet Earth."},
            {"kind": "meet", "x": 760, "y": 398, "label": "1:00",
             "text": "1:00: meet at the Gilder Center doors on Columbus Avenue at 79th Street. We leave for Tacombi at 1:05."},
            {"kind": "door", "x": 108, "y": 850, "label": "", "text": "77th Street entrance."},
        ],
        "areas": [
            {"n": 4, "x": 1000, "y": 1290},
            {"n": 5, "x": 470, "y": 1262},
            {"n": 6, "x": 462, "y": 1070},
            {"n": 7, "x": 245, "y": 1250},
            {"n": 8, "x": 232, "y": 615},
            {"n": 9, "x": 250, "y": 412},
            {"n": 10, "x": 470, "y": 420},
        ],
        "route": [
            {"part": "earth", "pts": [[1095, 1218], [1000, 1290], [930, 1288]]},
            {"part": "ocean", "pts": [[930, 1288], [880, 1284], [735, 1290], [600, 1280], [470, 1262], [466, 1175], [462, 1070],
                                      [492, 1080], [500, 1195], [420, 1236], [350, 1232]]},
            {"part": "life", "pts": [[350, 1232], [245, 1250], [250, 1150], [260, 1060], [265, 975], [240, 880], [232, 760],
                                     [232, 615], [238, 520], [250, 412], [330, 414], [470, 420], [640, 465], [720, 470], [760, 398]]},
        ],
        # on the museum's own map: numbers and path in open floor space, beside the hall names
        "official": {
            "areas": {"4": [935, 1290, "br"], "5": [515, 1222], "6": [548, 1000], "7": [322, 1235], "8": [305, 535], "9": [310, 385], "10": [600, 445, "br"]},
            "marks": {"1:00": {"x": 650, "y": 330, "side": "t"}, "← From Part 1": {"x": 1150, "y": 1222}},
            "route": [
                {"part": "earth", "pts": [[1150, 1222], [1050, 1232], [935, 1290]]},
                {"part": "ocean", "pts": [[935, 1290], [900, 1240], [760, 1238], [640, 1235], [575, 1232], [515, 1222], [530, 1180], [548, 1100], [548, 1000],
                                          [532, 1005], [532, 1100], [512, 1185], [450, 1205], [350, 1232]]},
                {"part": "life", "pts": [[350, 1232], [322, 1235], [338, 1170], [338, 1000], [312, 975], [305, 900], [305, 800], [305, 535],
                                         [310, 385], [330, 382], [570, 382], [600, 445], [640, 420], [650, 330]]},
            ],
        },
    },
]

PLANS = {"building": BUILDING, "streets": STREETS, "floors": FLOORS, "official": "amnh_map_floor1.jpg",   # the museum's Floor 1 visitor map (Aug 2026), same frame
        
         "source": "https://www.amnh.org/content/download/385996/5752508/file/English.pdf"}
