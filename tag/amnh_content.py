"""Museum Day: the FroSci trip to the American Museum of Natural History, spring 2027 version.

The guide is map first: two maps (Part 1, the Rose Center until the end of the Cosmic Pathway; Part 2, the halls),
one number per hall. Tapping a hall shows a few spots to swipe through (photo and one line each) and an
"I'm done here" button that says where to go next. Edit times, halls and text here; the screens read it as data.
The fall 2026 version (one card per stop, questions and facts) is kept in amnh_content_fall2026.py.
Facts come from the museum's own pages (amnh.org) and the signs in the halls.
"""
from __future__ import annotations

TRIP = {
    "date": None,                              # "2027-MM-DD" in New York time, once the date is set
    "tz": "America/New_York",
    "title": "FroSci Field Visit",
    "short": "Field visit",
    "place": "American Museum of Natural History",   # the line under the title
    "when": "Spring 2027",
    "subtitle": "Frontiers of Science at the American Museum of Natural History",
    "day": "Spring 2027 · date to come",
}

# ---------------------------------------------------------------------------- the day (Erfan's times, Dec 4, 2026)
TIMELINE = [
    {"t": "09:45", "end": "10:00", "title": "Meet at the 81st Street entrance", "short": "Meet · 81st St"},
    {"t": "10:00", "end": "10:45", "title": "Hall of the Universe and the Black Hole film", "short": "Universe", "hall": 1},
    {"t": "10:55", "end": "11:00", "title": "Gather at the Full Moon sign", "short": "Full Moon sign", "hall": 2},
    {"t": "11:00", "end": "11:30", "title": "Planetarium show", "short": "Show", "hall": 2},
    {"t": "11:30", "end": "11:45", "title": "Big Bang and the Cosmic Pathway", "short": "Big Bang", "hall": 3},
    {"t": "11:45", "end": "11:55", "title": "Planet Earth: climate change", "short": "Climate", "hall": 4},
    {"t": "11:55", "end": "12:15", "title": "Biodiversity and Ocean Life", "short": "Whale", "hall": 5},
    {"t": "12:15", "end": "13:00", "title": "Forests, New York State, Human Origins, Meteorites, Gems", "short": "Halls 7–10", "hall": 7},
    {"t": "13:00", "end": "13:05", "title": "Gather at the Gilder Center doors", "short": "Gilder doors"},
    {"t": "13:05", "end": "13:15", "title": "Walk to Tacombi", "short": "Walk"},
    {"t": "13:15", "end": "14:45", "title": "Lunch at Tacombi", "short": "Lunch"},
]

# ---------------------------------------------------------------------------- the halls, one number each
# part: 1 = Rose Center (until the end of the Cosmic Pathway), 2 = the halls.
# color: the part of the day (the map uses the same colors). spots: swipe cards, a photo and one line each.
# next: what the "I'm done here" button says.
HALLS = [
    {"n": 1, "part": 1, "color": "universe", "name": "Hall of the Universe", "floor": "LL", "time": "10:00–10:45",
     "line": "The whole universe in one room, and a short film on black holes.",
     "spots": [
         {"title": "The spectrum of light", "photo": "my_spectrum.jpg",
          "text": "The glowing table at the entrance: radio waves to gamma rays, one wave."},
         {"title": "Willamette Meteorite", "photo": "my_universe_wide.jpg",
          "text": "15.5 tons of iron and nickel from space, found in Oregon in 1902."},
         {"title": "Weigh yourself on other worlds", "photo": "my_universe_floor.jpg",
          "text": "Scales in the floor. Same mass, different gravity: on Mars you weigh about 38 percent."},
         {"title": "Black Hole Theater", "photo": "my_black_holes.jpg",
          "text": "A 6-minute film on where gravity wins. The door is on the wall, next to a large space painting."},
         {"title": "The four zones", "photo": "my_universe_above.jpg",
          "text": "Universe, Galaxies, Stars and Planets, in a loop around the hall."},
     ],
     "next": "Go up to Floor 1 and find the big FULL MOON sign in front of the Hayden Planetarium. We meet there at 10:55."},
    {"n": 2, "part": 1, "color": "show", "name": "Planetarium show", "floor": "1", "time": "10:55 meet · 11:00–11:30",
     "line": "Encounters in the Milky Way: 24 minutes under the dome. Phones off.",
     "spots": [
         {"title": "The Full Moon sign: our meeting point", "photo": "my_full_moon.jpg",
          "text": "Meet here at 10:55. The Moon photos come from NASA's Apollo missions."},
         {"title": "Encounters in the Milky Way", "photo": "my_planetarium_door.jpg",
          "text": "Built on data from the Gaia mission, which maps nearly 2 billion stars."},
     ],
     "next": "After the show, take the stairs down and turn right to the Big Bang Theater."},
    {"n": 3, "part": 1, "color": "cosmos", "name": "Big Bang and the Cosmic Pathway", "floor": "2", "time": "11:30–11:45",
     "line": "Watch the universe begin, then walk 13 billion years down a spiral.",
     "spots": [
         {"title": "Big Bang Theater", "photo": "web_bigbang.jpg",
          "text": "Look down into a bowl at a 36-foot screen and watch the first moments of the universe."},
         {"title": "Cosmic Pathway", "photo": "my_cosmic_pathway.jpg",
          "text": "13 billion years in 360 feet. At the very end, all of human history is as thick as one hair."},
         {"title": "Scales of the Universe", "photo": "web_scales.jpg",
          "text": "Along the glass wall: from atoms to galaxies, with the big sphere as the ruler."},
     ],
     "next": "The Cosmic Pathway ends on Floor 1 at the base of the sphere. Snack break now if you need one (Food Court, lower level). "
             "Then walk into the Hall of Planet Earth and find the climate change section."},
    {"n": 4, "part": 2, "color": "earth", "name": "Planet Earth: climate change", "floor": "1", "time": "11:45–11:55",
     "line": "Corals, ice and air bubbles: nature keeps records of past climate.",
     "spots": [
         {"title": "What causes climate and climate change?", "photo": "my_climate.jpg",
          "text": "The big coral in the glass case and the Greenland ice core. Today's CO₂ is the highest in at least 800,000 years."},
     ],
     "next": "Walk into the Theodore Roosevelt Memorial Hall (the big hall by the Central Park West doors) and keep going toward 77th Street. The Hall of Biodiversity is the next hall."},
    {"n": 5, "part": 2, "color": "ocean", "name": "Biodiversity", "floor": "1", "time": "11:55",
     "line": "1,500 living things on one 100-foot wall.",
     "spots": [
         {"title": "The Spectrum of Life", "photo": "web_biodiversity.jpg",
          "text": "From microbes to giants, in 28 groups. Find the dodo, extinct, next to the endangered Siberian tiger."},
     ],
     "next": "Ocean Life opens off Biodiversity. Walk in and look up."},
    {"n": 6, "part": 2, "color": "ocean", "name": "Ocean Life", "floor": "1", "time": "until 12:15",
     "line": "A 94-foot blue whale over your head.",
     "spots": [
         {"title": "The blue whale", "photo": "web_whale.jpg",
          "text": "Stand under its belly and look up. Then find the dioramas: more than 750 sea creature models."},
     ],
     "next": "Ocean Life has only one door. Go back into Biodiversity and walk on into the Hall of North American Forests, then the Hall of New York State Environment."},
    {"n": 7, "part": 2, "color": "life", "name": "North American Forests and New York State Environment", "floor": "1", "time": "12:15",
     "line": "Walk through two halls of forests, fields and soil on the way to Human Origins.",
     "spots": [
         {"title": "North American Forests", "photo": None, "icon": "🌲",
          "text": "Find the giant sequoia slice and count a few of its rings."},
         {"title": "New York State Environment", "photo": None, "icon": "🍂",
          "text": "Woods, fields and soil from our own state. Keep walking: Human Origins is ahead."},
     ],
     "next": "These halls take you to the 77th Street side of the museum. Follow the signs to Human Origins."},
    {"n": 8, "part": 2, "color": "life", "name": "Human Origins", "floor": "1", "time": "12:25",
     "line": "Meet a 3.18-million-year-old ancestor.",
     "spots": [
         {"title": "Lucy", "photo": "web_lucy.jpg",
          "text": "She walked upright, but her brain was about a third the size of ours."},
         {"title": "Our family tree", "photo": "web_human_origins.jpg",
          "text": "Four life-size scenes of early humans, and a horse carved in stone about 25,000 years ago."},
     ],
     "next": "At the far end of Human Origins, keep going: the Hall of Meteorites is next door."},
    {"n": 9, "part": 2, "color": "life", "name": "Meteorites", "floor": "1", "time": "12:40",
     "line": "34 tons of iron from space. You can touch it.",
     "spots": [
         {"title": "Ahnighito", "photo": "web_ahnighito.jpg",
          "text": "The largest meteorite on display in any museum. Its supports go down to the bedrock under the museum."},
     ],
     "next": "The Hall of Meteorites opens into the Gems and Minerals halls."},
    {"n": 10, "part": 2, "color": "life", "name": "Gems and Minerals", "floor": "1", "time": "12:45",
     "line": "Sapphires, giant geodes and crystals billions of years old.",
     "spots": [
         {"title": "The Star of India", "photo": "web_star_india.jpg",
          "text": "A 563-carat star sapphire. Move your head and watch the six-rayed star move."},
         {"title": "The giant amethyst geodes", "photo": "web_geodes.jpg",
          "text": "Hollow rocks full of purple crystals. The color comes from iron and natural radiation."},
     ],
     "next": "Walk on into the Gilder Center and out its glass doors onto Columbus Avenue at 79th Street. We meet there at 1:00 and leave for Tacombi at 1:05."},
]

# ---------------------------------------------------------------------------- getting there and lunch
PLACES = {
    "meet": {"lat": 40.78226, "lng": -73.97309, "label": "Meet here at 9:45 · 81st Street entrance", "n": "1"},
    "gather": {"lat": 40.78157, "lng": -73.97534, "label": "Gather here at 1:00 · Gilder Center entrance, Columbus Ave at 79th St", "n": "2"},
    "lunch": {"lat": 40.78250, "lng": -73.97855, "label": "Tacombi · 377 Amsterdam Ave", "n": "3"},
    "subway81": {"lat": 40.78178, "lng": -73.97192, "label": "81 St–Museum of Natural History (B, C)", "n": "B C"},
    "museum": {"lat": 40.78130, "lng": -73.97400, "label": "American Museum of Natural History", "n": ""},
}
# the walk to lunch: Gilder Center doors, west on 79th Street, then a few steps down Amsterdam
WALK = [[40.78157, -73.97534], [40.78174, -73.97575], [40.78296, -73.97866], [40.78250, -73.97855]]

DIRECTIONS = [
    {"title": "B or C train to 81 St", "best": True,
     "steps": ["From campus, walk to Cathedral Pkwy–110 St on Central Park West (about 15 minutes).",
               "Take a downtown B or C train four stops to 81 St–Museum of Natural History.",
               "Exit at 81st Street. The Rose Center entrance is half a block west."],
     "time": "about 30 minutes door to door"},
    {"title": "1 train to 79 St", "best": False,
     "steps": ["Take the downtown 1 train at 116 St–Columbia University, five stops to 79 St.",
               "Walk east on 79th Street to Columbus Avenue, then north to 81st Street.",
               "Turn right on 81st Street to the Rose Center entrance."],
     "time": "about 25 to 30 minutes"},
]

LUNCH = {
    "name": "Tacombi Upper West Side", "address": "377 Amsterdam Ave, at W 79th St", "time": "13:15",
    "photo": None,
    "menu": [{"item": "Guacamole con totopos", "note": "for the table"},
             {"item": "Pollo Yucateco tacos", "note": "chicken, recado rojo, refried beans, pickled red onion"},
             {"item": "Avocado tostadas", "note": "vegetarian: guacamole, queso fresco, black beans"},
             {"item": "Aguas frescas", "note": "sandía (watermelon) and piña (pineapple)"}],
    "note": "We leave the Gilder Center doors together at 1:05; lunch runs until 2:45.",
}

# a short snack break between Part 1 and Part 2 (Erfan, Dec 4, 2026); the Food Court opens at 10:45 (amnh.org/plan-your-visit/dining)
SNACK = {"title": "Snack break between Part 1 and Part 2",
         "text": "Food Court on the lower level (opens 10:45). No food or drink in the halls."}

# the "Find Dr. Amini" tab: what students call him, and the meeting points he can share as his spot
CONTACT = {
    "name": "Dr. Amini",                     # students see "Find Dr. Amini" and "Message Dr. Amini"
    "emergency": "In an emergency, find any museum staff member or call 911.",
    "quick": ["I'm running late", "I'm lost", "I can't find the group", "I'm leaving early"],
    "places": {"9:45": "81st Street entrance", "10:55": "Full Moon sign (planetarium)", "1:00": "Gilder Center doors"},
}

RULES = [
    "Stay with at least one classmate at all times.",
    "Phones silent; off inside the planetarium.",
    "Be at the Full Moon sign by 10:55 and at the Gilder Center doors on Columbus Avenue by 1:00.",
    "No food or drink in the halls.",
    "Lost? Go to the nearest museum staff member, or come to the Full Moon sign.",
]

# Photos: our own, and openly licensed pictures from Wikimedia Commons.
OWN_PHOTOS = "Photos marked E. Amini were taken in the museum by Erfan Amini."
