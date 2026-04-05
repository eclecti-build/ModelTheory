.PHONY: all figures paper clean

all: figures paper

figures:
	cd figures && python generate_figures.py

paper: paper.tex references.bib
	pdflatex paper.tex
	bibtex paper
	pdflatex paper.tex
	pdflatex paper.tex

clean:
	rm -f paper.aux paper.bbl paper.blg paper.log paper.out paper.pdf paper.toc paper.nav paper.snm
	rm -f figures/fig1_title_entropy.pdf figures/fig2_model_profiles.pdf
