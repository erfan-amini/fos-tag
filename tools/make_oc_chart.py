"""Draw the δ¹³C spectrum of carbon sources for Data Mystery (case file 2).

Two pictures from the activity's own numbers: every row labelled (oc_fig_spectrum.png), and the
long version's puzzle with two rows hidden as A and B (oc_fig_spectrum_q.png).
Run:  python tools/make_oc_chart.py
"""
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

OUT = Path(__file__).resolve().parent.parent / "assets" / "img"
# label, low, high, mean (per mil), kind (for colour), hidden-as
ROWS = [
    ("Non-marine carbonates", -33, -29, -31, "rock", None),
    ("Fossil fuels", -31, -26, -28, "fossil", "A"),
    ("Living plants", -28.5, -23, -26, "life", None),
    ("Coal", -26, -22, -24, "fossil", None),
    ("Non-marine biology", -31, -14, -23, "life", None),
    ("Marine invertebrates", -18, -10, -14, "life", None),
    ("Ocean", -1, 2, 0, "water", None),
    ("Atmosphere", -11, -5.6, -8.5, "air", None),
    ("Volcanoes", -8.5, -3, -5.7, "volcano", "B"),
    ("Marine carbonates", -3, 5, 1, "rock", None),
]
COL = {"rock": "#8C7B6B", "fossil": "#3B3B3B", "life": "#3C8D4E", "water": "#2C7FB8", "air": "#7B8FA6", "volcano": "#C0392B"}


def draw(path: Path, hide: bool):
    fig, ax = plt.subplots(figsize=(8.6, 5.6), dpi=130)
    n = len(ROWS)
    for i, (label, lo, hi, mean, kind, tag) in enumerate(ROWS):
        y = n - 1 - i
        hidden = hide and tag
        c = "#B9C2CE" if hidden else COL[kind]
        ax.barh(y, hi - lo, left=lo, height=0.62, color=c, alpha=0.9, edgecolor="white")
        ax.plot([mean, mean], [y - 0.31, y + 0.31], color="white", lw=2.2)
        txt = f"Row {tag}:  ?" if hidden else label
        ax.text(-35.6, y, txt, ha="right", va="center", fontsize=15, fontweight="bold" if hidden else "normal",
                color="#C00000" if hidden else "#18202C")
    ax.axvline(-8, color="#1F5AA6", ls="--", lw=1.6)
    ax.text(-8.4, n - 0.45, "air today, −8‰", color="#1F5AA6", fontsize=13, ha="right", va="bottom")
    ax.set_xlim(-35, 5)
    ax.set_ylim(-0.7, n)
    ax.set_yticks([])
    ax.set_xlabel("δ¹³C (per mil)", fontsize=15)
    ax.tick_params(axis="x", labelsize=14)
    for s in ("top", "right", "left"):
        ax.spines[s].set_visible(False)
    ax.set_title("δ¹³C of carbon sources" + ("  ·  two rows still corrupted" if hide else ""), fontsize=17, loc="left",
                 color="#0C2340", fontweight="bold", x=-0.4)
    fig.tight_layout()
    fig.subplots_adjust(left=0.33)
    fig.savefig(path)
    plt.close(fig)


if __name__ == "__main__":
    draw(OUT / "oc_fig_spectrum.png", hide=False)
    draw(OUT / "oc_fig_spectrum_q.png", hide=True)
    print("ok")
