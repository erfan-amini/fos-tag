"""Data Mystery: versions, the clock, Kahoot points, number reading and carried-forward checks."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tag import oc_content as C
from tag import oc_logic as L
from tag.store import Store


def make_room(tmp_path, version="short", pairs=3):
    store = Store(tmp_path / "rooms.json")
    room = store.create_room("datamystery", L.default_settings(version), "Section 22")
    L.init_room(room)
    for i in range(pairs):
        store.join(room["code"], [f"A{i}", f"B{i}"], ["circle", "square", "star", "heart", "cat"][i], "#1F5AA6")
    return store, store.get(room["code"])


def test_versions():
    assert C.count_scored("short") == 19
    assert C.count_scored("long") == 31
    ids = [q["id"] for q in C.QUESTIONS]
    assert len(ids) == len(set(ids))
    for q in C.QUESTIONS:
        if q["kind"] in ("mc", "verdict"):
            assert 0 <= q["ans"] < len(q["opts"])
        if q["kind"] == "num":
            assert "check" in q and "show" in q
        for f in q["figs"]:
            assert f in C.FIGURES


def test_steps_have_covers_and_standings(tmp_path):
    _, room = make_room(tmp_path)
    s = L.steps(room)
    assert s[0] == ("story", 0) and s[1] == ("q", "hunch") and s[-1] == ("final", 0)
    assert [x for k, x in s if k == "case"] == [1, 2, 3, 4]
    assert [x for k, x in s if k == "stand"] == [1, 2, 3, 4]
    assert s[-2] == ("q", "v_final")
    assert len(L.scored_ids(room)) == 19


def test_points_follow_kahoot():
    assert L.points(0, 30) == 1000
    assert L.points(15, 30) == 750
    assert L.points(30, 30) == 500
    assert L.points(40, 30) == 500


def test_clock_and_scoring(tmp_path):
    _, room = make_room(tmp_path)
    t0 = 1000.0
    L.start(room, t0)
    L.go_to(room, L.steps(room).index(("q", "c1_neg")), t0)
    qs = room["oc"]["qs"]["c1_neg"]
    assert L.phase(room, "c1_neg", t0) == "ready"
    p = L.players(room)
    ok, _ = L.submit(room, p[0], "c1_neg", C.BY_ID["c1_neg"]["ans"], qs["start"] + 5)
    assert ok
    assert not L.submit(room, p[0], "c1_neg", 1, qs["start"] + 6)[0]       # one answer only
    L.submit(room, p[1], "c1_neg", 1, qs["start"] + 6)                       # wrong
    assert L.phase(room, "c1_neg", qs["start"] + 7) == "open"
    assert L.totals(room)[p[0]] == 0                                         # nothing shows before the reveal
    L.reveal(room, "c1_neg", qs["start"] + 8)
    t = L.totals(room)
    assert t[p[0]] == L.points(5, qs["dur"]) and t[p[1]] == 0 and t[p[2]] == 0
    assert L.ranking(room)[0][0] == p[0]
    assert not L.submit(room, p[2], "c1_neg", 0, qs["start"] + 9)[0]        # too late after the reveal


def test_all_in_closes_and_time_runs_out(tmp_path):
    _, room = make_room(tmp_path, pairs=2)
    L.start(room, 0)
    L.go_to(room, L.steps(room).index(("q", "c1_d14c")), 0)
    qs = room["oc"]["qs"]["c1_d14c"]
    for pid in L.players(room):
        L.submit(room, pid, "c1_d14c", 0, qs["start"] + 1)
    assert L.phase(room, "c1_d14c", qs["start"] + 2) == "closed"
    L.go_to(room, L.steps(room).index(("q", "c1_wiggle")), 100)
    q2 = room["oc"]["qs"]["c1_wiggle"]
    end = q2["start"] + q2["dur"]
    assert L.phase(room, "c1_wiggle", end + 0.1) == "closed"
    L.add_time(room, "c1_wiggle", 15, end + 3)
    assert L.phase(room, "c1_wiggle", end + 4) == "open"
    assert L.phase(room, "c1_wiggle", end + 19) == "closed"


def test_parse_number():
    P = L.parse_number
    assert P("−8.5") == -8.5 and P("-8.5 ‰") == -8.5 and P("~425 ppm") == 425
    assert P("54,036") == 54036 and P("0,054") == 0.054 and P("0.054 Gt") == 0.054
    assert P("5.7e4") == 57000 and P("5.7 × 10^4") == 57000 and P("5.7x10⁴") == 57000
    assert P("abc") is None and P("") is None


def test_ranges_from_the_key():
    q = C.BY_ID
    assert L.check_number(q["c1_2020"], -8.4) and not L.check_number(q["c1_2020"], 8.5)
    assert L.check_number(q["c4_drop"], -0.6) and L.check_number(q["c4_drop"], 0.6)
    assert L.check_number(q["c3_rate"], 2.29) and not L.check_number(q["c3_rate"], 1.9)
    assert L.check_number(q["c3_times"], 76) and not L.check_number(q["c3_times"], 60)
    assert L.check_number(q["c4_count"], 648) and not L.check_number(q["c4_count"], 64.8)


def test_carry_forward_uses_own_readings(tmp_path):
    _, room = make_room(tmp_path, version="long", pairs=1)
    pid = L.players(room)[0]
    L.start(room, 0)
    for qid, val in [("c3_8k", "320"), ("c3_now", "421")]:
        L.go_to(room, L.steps(room).index(("q", qid)), 0)
        L.submit(room, pid, qid, val, room["oc"]["qs"][qid]["start"] + 1)
    L.go_to(room, L.steps(room).index(("q", "c3_rate")), 0)
    s = room["oc"]["qs"]["c3_rate"]["start"]
    ok, _ = L.submit(room, pid, "c3_rate", "2.13", s + 1)                   # (421 − 370) ÷ 24
    assert ok and room["oc"]["ans"]["c3_rate"][pid]["ok"]
    L.go_to(room, L.steps(room).index(("q", "c3_times")), 0)
    L.submit(room, pid, "c3_times", "71", room["oc"]["qs"]["c3_times"]["start"] + 1)   # 2.13 ÷ 0.03
    assert room["oc"]["ans"]["c3_times"][pid]["ok"]


def test_verdicts_stamp_suspects(tmp_path):
    _, room = make_room(tmp_path)
    L.start(room, 0)
    L.go_to(room, L.steps(room).index(("q", "v_iso")), 0)
    assert L.ruled_out(room) == set()
    L.reveal(room, "v_iso", 10)
    assert L.ruled_out(room) == {"volcanoes", "fires"}


def test_options_are_shuffled_but_stable():
    q = C.BY_ID["c1_wiggle"]
    assert L.option_order(q) == L.option_order(q)
    firsts = {L.option_order(C.BY_ID[x])[0] for x in ("c1_neg", "c1_wiggle", "c2_pair", "c2_c14", "v_iso", "c4_why")}
    assert len(firsts) > 1                                                   # the right answer is not always first
    assert L.option_order(C.BY_ID["hunch"]) == [0, 1, 2]


def test_replay_clears_answers(tmp_path):
    _, room = make_room(tmp_path)
    L.start(room, 0)
    L.go_to(room, L.steps(room).index(("q", "c1_neg")), 0)
    pid = L.players(room)[0]
    L.submit(room, pid, "c1_neg", 0, 5)
    L.replay(room, "c1_neg", 50)
    assert "c1_neg" not in room["oc"]["ans"] and room["oc"]["qs"]["c1_neg"]["start"] == 50 + L.READY


def test_export_rows(tmp_path):
    _, room = make_room(tmp_path, pairs=2)
    rows = L.results_rows(room)
    assert len(rows) == 2 * len(L.question_ids(room))


def test_join_without_a_symbol(tmp_path):
    store, room = make_room(tmp_path, pairs=0)
    a, err = store.join(room["code"], ["Ana", "Ben"], None, "#1F5AA6")
    b, _ = store.join(room["code"], ["Cleo", "Dev"], None, "#1F5AA6")
    assert not err and a["icon"] and b["icon"] and a["icon"] != b["icon"]
    again, _ = store.join(room["code"], ["Ana", "Ben"], None, "#E03131")      # rejoin keeps the symbol
    assert again["icon"] == a["icon"] and again["color"] == "#E03131"


def test_every_screen_builds(tmp_path):
    """Walk both versions step by step (revealing each question) and build what the host and a student see."""
    import json
    from tag import datamystery as D

    for version in ("short", "long"):
        store, room = make_room(tmp_path, version=version, pairs=2)
        pid = L.players(room)[0]
        assert D._view(room, pid, host=False)["kind"] == "lobby"
        L.start(room, 0)
        for i in range(len(L.steps(room))):
            L.go_to(room, i, 0)
            kind, x = L.step(room)
            if kind == "q":
                qs = room["oc"]["qs"][x]
                q = C.BY_ID[x]
                val = "1" if q["kind"] == "num" else q.get("ans", 0)
                L.submit(room, pid, x, val, qs["start"] + 1)
                L.reveal(room, x, qs["start"] + 2)
            host = {**D._base_data(room), "view": D._view(room, None, host=True), "groups": D._groups(room)}
            st = {**D._base_data(room), "view": D._view(room, pid, host=False)}
            json.dumps(host), json.dumps(st)
            assert host["view"]["kind"] == ("q" if kind == "q" else kind)
            assert sum(f["state"] == "open" for f in host["trail"]) == 1
        assert [f["state"] for f in host["trail"]] == ["restored"] * 5 + ["open"]
        assert len(D._archive(room)) >= 8
        assert D._jump_labels(room)[-1].startswith("Case closed")
