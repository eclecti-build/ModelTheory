#!/usr/bin/env python3
"""
Generate publication-quality figures for the Default Aesthetic Attractors paper.

Reads from dataset/statistics_canonical.json and docs/arxiv/statistical-tests.md.
Outputs PDF figures for LaTeX inclusion.

Usage:
    python figures/generate_figures.py
"""

import json
import pathlib
import sys

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.ticker as ticker
import numpy as np

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
SCRIPT_DIR = pathlib.Path(__file__).resolve().parent
PAPER_DIR = SCRIPT_DIR.parent
REPO_ROOT = PAPER_DIR.parent
STATS_JSON = REPO_ROOT / "dataset" / "statistics_canonical.json"
OUTPUT_DIR = SCRIPT_DIR  # figures/ directory

# ---------------------------------------------------------------------------
# Style
# ---------------------------------------------------------------------------
plt.rcParams.update({
    "font.family": "serif",
    "font.serif": ["Times New Roman", "DejaVu Serif", "serif"],
    "font.size": 10,
    "axes.titlesize": 11,
    "axes.labelsize": 10,
    "xtick.labelsize": 9,
    "ytick.labelsize": 9,
    "legend.fontsize": 9,
    "figure.dpi": 300,
    "savefig.dpi": 300,
    "savefig.bbox": "tight",
    "axes.spines.top": False,
    "axes.spines.right": False,
    "axes.grid": False,
})

# Grayscale-safe color palette
COLORS = {
    "Claude": "#2c2c2c",
    "GPT": "#808080",
    "Gemini": "#b8b8b8",
}
EDGE_COLOR = "#1a1a1a"

# ---------------------------------------------------------------------------
# Data Loading
# ---------------------------------------------------------------------------

def load_stats() -> dict:
    """Load the canonical statistics JSON."""
    if not STATS_JSON.exists():
        print(f"Error: {STATS_JSON} not found.", file=sys.stderr)
        print("Run this script from the paper/ directory or the repo root.", file=sys.stderr)
        sys.exit(1)
    with open(STATS_JSON, "r", encoding="utf-8") as f:
        return json.load(f)


# ---------------------------------------------------------------------------
# Figure 1: Title Entropy by Model
# ---------------------------------------------------------------------------

def fig1_title_entropy(stats: dict) -> None:
    """Bar chart of normalized title entropy by model (Batch 002)."""
    by_model = stats["dataset"]["batch002"]["byModel"]

    models = ["Claude", "GPT", "Gemini"]
    entropies = [by_model[m]["titles"]["Hnorm"] for m in models]
    unique_counts = [by_model[m]["titles"]["uniqueCount"] for m in models]
    totals = [by_model[m]["titles"]["n"] for m in models]

    fig, ax = plt.subplots(figsize=(5, 3.5))

    bars = ax.bar(
        models,
        entropies,
        color=[COLORS[m] for m in models],
        edgecolor=EDGE_COLOR,
        linewidth=0.8,
        width=0.55,
        zorder=3,
    )

    # Annotate bars with entropy value and unique count
    for bar, ent, uniq, total in zip(bars, entropies, unique_counts, totals):
        ax.text(
            bar.get_x() + bar.get_width() / 2,
            bar.get_height() + 0.015,
            f"{ent:.3f}\n({uniq}/{total} unique)",
            ha="center",
            va="bottom",
            fontsize=8,
        )

    ax.set_ylabel("Normalized Shannon Entropy ($H_{norm}$)")
    ax.set_ylim(0, 1.15)
    ax.set_title("Title Entropy by Model (Batch 002, $n=250$ per model)")

    # Reference line at 1.0 (maximum diversity)
    ax.axhline(y=1.0, color="#999999", linestyle="--", linewidth=0.6, zorder=1)
    ax.text(
        2.38, 1.01, "max diversity", fontsize=7, color="#666666", ha="right"
    )

    # Significance annotations
    y_sig = 1.06
    # Claude vs GPT
    ax.plot([0, 0, 1, 1], [y_sig - 0.01, y_sig, y_sig, y_sig - 0.01],
            color="black", linewidth=0.6)
    ax.text(0.5, y_sig + 0.005, "$p \\leq 0.0001$", ha="center", fontsize=7)

    # GPT vs Gemini
    y_sig2 = 1.0
    ax.plot([1, 1, 2, 2], [y_sig2 - 0.01, y_sig2, y_sig2, y_sig2 - 0.01],
            color="black", linewidth=0.6)
    ax.text(1.5, y_sig2 + 0.005, "$p = 0.0005$", ha="center", fontsize=7)

    ax.yaxis.set_major_locator(ticker.MultipleLocator(0.2))

    fig.tight_layout()
    out = OUTPUT_DIR / "fig1_title_entropy.pdf"
    fig.savefig(out)
    plt.close(fig)
    print(f"  Saved {out}")


# ---------------------------------------------------------------------------
# Figure 2: Model Behavioral Profiles (Radar Chart)
# ---------------------------------------------------------------------------

def fig2_model_profiles(stats: dict) -> None:
    """Multi-axis radar chart showing model behavioral signatures."""
    by_model = stats["dataset"]["batch002"]["byModel"]

    models = ["Claude", "GPT", "Gemini"]

    # Raw values for each axis
    raw = {}
    for m in models:
        d = by_model[m]
        raw[m] = {
            "Canvas 2D (%)": d["tech"]["canvas2d"]["count"] / d["tech"]["canvas2d"]["total"] * 100,
            "Web Audio (%)": d["tech"]["webAudio"]["count"] / d["tech"]["webAudio"]["total"] * 100,
            "Dark Background (%)": d["background"]["dark"] / d["background"]["total"] * 100,
            "Keyboard (%)": d["interaction"]["keyboard"]["count"] / d["interaction"]["keyboard"]["total"] * 100,
            "Title Entropy": d["titles"]["Hnorm"] * 100,  # scale to 0-100 for radar
            "Mean LOC": d["loc"]["mean"],
        }

    # Normalize LOC to 0-100 scale (relative to max observed)
    max_loc = max(raw[m]["Mean LOC"] for m in models)
    for m in models:
        raw[m]["Mean LOC"] = raw[m]["Mean LOC"] / max_loc * 100

    categories = list(raw["Claude"].keys())
    n_cats = len(categories)

    # Compute angles
    angles = np.linspace(0, 2 * np.pi, n_cats, endpoint=False).tolist()
    angles += angles[:1]  # close the polygon

    fig, ax = plt.subplots(figsize=(5.5, 5.5), subplot_kw=dict(polar=True))

    line_styles = {
        "Claude": {"color": "#2c2c2c", "linestyle": "-", "linewidth": 1.8},
        "GPT": {"color": "#666666", "linestyle": "--", "linewidth": 1.8},
        "Gemini": {"color": "#999999", "linestyle": "-.", "linewidth": 1.8},
    }
    fill_alphas = {"Claude": 0.10, "GPT": 0.08, "Gemini": 0.06}

    for m in models:
        values = [raw[m][c] for c in categories]
        values += values[:1]  # close
        ax.plot(angles, values, label=m, **line_styles[m])
        ax.fill(angles, values, alpha=fill_alphas[m], color=line_styles[m]["color"])

    # Set category labels
    ax.set_xticks(angles[:-1])
    # Wrap long labels
    display_labels = [
        "Canvas 2D\n(%)",
        "Web Audio\n(%)",
        "Dark Bg\n(%)",
        "Keyboard\n(%)",
        "Title\nEntropy",
        "Mean LOC\n(normalized)",
    ]
    ax.set_xticklabels(display_labels, fontsize=8)

    # Y-axis
    ax.set_ylim(0, 105)
    ax.set_yticks([20, 40, 60, 80, 100])
    ax.set_yticklabels(["20", "40", "60", "80", "100"], fontsize=7, color="#666666")
    ax.yaxis.grid(True, color="#cccccc", linewidth=0.4)
    ax.xaxis.grid(True, color="#cccccc", linewidth=0.4)

    ax.set_title("Model Behavioral Profiles (Batch 002)", pad=20)
    ax.legend(loc="upper right", bbox_to_anchor=(1.25, 1.1), frameon=True,
              fancybox=False, edgecolor="#cccccc")

    fig.tight_layout()
    out = OUTPUT_DIR / "fig2_model_profiles.pdf"
    fig.savefig(out)
    plt.close(fig)
    print(f"  Saved {out}")


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main():
    print("Loading canonical statistics...")
    stats = load_stats()
    print(f"  Dataset: {stats['dataset']['totalRecords']} records")
    print()

    print("Generating figures...")
    fig1_title_entropy(stats)
    fig2_model_profiles(stats)
    print()
    print("Done.")


if __name__ == "__main__":
    main()
