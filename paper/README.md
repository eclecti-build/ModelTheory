# Default Aesthetic Attractors - arXiv Submission Source

Paper: "Default Aesthetic Attractors: What 1,490 Autonomous Web Exhibits Reveal About AI Creative Disposition"

Author: Sean Sannito (eclecti-build)

## Dependencies

- **LaTeX:** TeX Live 2023+ or MiKTeX (packages: geometry, booktabs, graphicx, hyperref, amsmath, natbib, xcolor, caption, float)
- **Python:** 3.12+ with matplotlib and numpy
- **Make:** GNU Make

## Build

```bash
# Generate figures and compile paper
make all

# Or step by step:
make figures   # Runs figures/generate_figures.py
make paper     # pdflatex + bibtex + pdflatex x2

# Clean build artifacts
make clean
```

## File Structure

```
paper/
  paper.tex              LaTeX source
  references.bib         BibTeX references (15 entries)
  Makefile               Build pipeline
  README.md              This file
  figures/
    generate_figures.py  Figure generation script
    fig1_title_entropy.pdf      (generated)
    fig2_model_profiles.pdf     (generated)
```

## Data

The figure generation script reads from `../dataset/statistics_canonical.json` and `../dataset/statistics_batch003.json` (relative to `paper/`).
