# Statistical Tests: Model Theory Batch 002

Generated: 2026-03-30T15:36:14.981Z
Scope: batch-002 (n=750)
Conditions: A, B, C, D, E
Models: Claude, GPT, Gemini
PRNG seed: 42 (permutation/bootstrap tests use seeded mulberry32 for reproducibility)

---

## Key Results for Paper

### Technology Choice
- **Canvas 2D rate varies dramatically by condition**: chi2(4)=174.03, p=< 1e-10, V=0.482
- **Canvas 2D rate varies by model**: chi2(2)=173.86, p=< 1e-10, V=0.481
- **Condition A (baseline) Canvas 2D rate**: 50.7%
- **Condition C (anti-default / explicit prohibition) Canvas 2D rate**: 1.3%
- Canvas 2D rates: A=50.7% B=71.3% C=1.3% D=60.0% E=41.3% 
- Model Canvas 2D rates: Claude=66.8% GPT=11.6% Gemini=56.4% 
- **Per-technology model association** (Holm-corrected): 5/5 technologies show significant model differences (canvas2d, webgl, svg, webAudio, threeJs)
- **Model-condition interaction**: chi2(8)=44.27, p=6.37e-7, V=0.172

### Lines of Code
- **LOC by condition**: F(4,745)=2.12, p=0.0770, eta2=0.0112
- **LOC by model**: F(2,747)=890.46, p=1.79e-198, eta2=0.7045

### Title Entropy
- **Claude**: Hnorm=0.646, 99 unique titles from 250
- **GPT**: Hnorm=0.907, 193 unique titles from 250
- **Gemini**: Hnorm=0.953, 210 unique titles from 250
- Claude_vs_GPT: diff=0.2603, permutation p=< 1e-10
- Claude_vs_Gemini: diff=0.3069, permutation p=< 1e-10
- GPT_vs_Gemini: diff=0.0466, permutation p=0.0005

### Tidal Memory (Claude)
- Chi-squared: chi2(4)=28.40, p=1.22e-5, V=0.337
- Rates: A=28.0% B=30.0% C=8.0% D=38.0% E=2.0% 
- Fisher exact E vs A: p=0.0004
- Fisher exact E vs D: p=5.85e-6

---

## 1. Chi-squared: Condition x Canvas 2D

| Condition | Canvas 2D | Other | Total | Rate |
|-----------|-----------|-------|-------|------|
| A | 76 | 74 | 150 | 50.7% |
| B | 107 | 43 | 150 | 71.3% |
| C | 2 | 148 | 150 | 1.3% |
| D | 90 | 60 | 150 | 60.0% |
| E | 62 | 88 | 150 | 41.3% |

chi2(4) = 174.03, p = < 1e-10, Cramer's V = 0.482

## 2. Chi-squared: Model x Canvas 2D

| Model | Canvas 2D | Other | Total | Rate |
|-------|-----------|-------|-------|------|
| Claude | 167 | 83 | 250 | 66.8% |
| GPT | 29 | 221 | 250 | 11.6% |
| Gemini | 141 | 109 | 250 | 56.4% |

chi2(2) = 173.86, p = < 1e-10, Cramer's V = 0.481

## 3. Per-Technology Chi-squared: Model x Technology (Holm-Bonferroni corrected)

| Technology | chi2 | df | p (raw) | p (Holm) | Cramer's V | Significant | Claude | GPT | Gemini |
|------------|------|----|---------|----------|------------|-------------|--------|--------|--------|
| canvas2d | 173.86 | 2 | < 1e-10 | < 1e-10 | 0.481 | Yes | 66.8% | 11.6% | 56.4% |
| webgl | 24.16 | 2 | 9.01e-6 | 9.01e-6 | 0.179 | Yes | 1.6% | 2.4% | 10.0% |
| svg | 27.18 | 2 | 2.56e-6 | 5.12e-6 | 0.190 | Yes | 17.2% | 20.0% | 4.8% |
| webAudio | 167.28 | 2 | < 1e-10 | < 1e-10 | 0.472 | Yes | 13.6% | 70.8% | 44.0% |
| threeJs | 64.67 | 2 | 2.01e-12 | 6.04e-12 | 0.294 | Yes | 0.0% | 0.0% | 12.4% |

5 tests, Holm-Bonferroni corrected at family-wise alpha = 0.05

## 4. Pairwise z-tests: Canvas 2D by Condition

Bonferroni-corrected alpha = 0.005 (10 comparisons)

| Pair | Rate 1 | Rate 2 | z | p | Significant |
|------|--------|--------|---|---|-------------|
| A_vs_B | 50.7% | 71.3% | -3.669 | 0.0002 | Yes |
| A_vs_C | 50.7% | 1.3% | 9.740 | < 1e-10 | Yes |
| A_vs_D | 50.7% | 60.0% | -1.626 | 0.0806 | No |
| A_vs_E | 50.7% | 41.3% | 1.622 | 0.0813 | No |
| B_vs_C | 71.3% | 1.3% | 12.604 | < 1e-10 | Yes |
| B_vs_D | 71.3% | 60.0% | 2.067 | 0.0293 | No |
| B_vs_E | 71.3% | 41.3% | 5.238 | 1.17e-7 | Yes |
| C_vs_D | 1.3% | 60.0% | -11.018 | < 1e-10 | Yes |
| C_vs_E | 1.3% | 41.3% | -8.456 | < 1e-10 | Yes |
| D_vs_E | 60.0% | 41.3% | 3.233 | 0.0009 | Yes |

## 5. Pairwise z-tests: Canvas 2D by Model

Bonferroni-corrected alpha = 0.0167 (3 comparisons)

| Pair | Rate 1 | Rate 2 | z | p | Significant |
|------|--------|--------|---|---|-------------|
| Claude_vs_GPT | 66.8% | 11.6% | 12.642 | < 1e-10 | Yes |
| Claude_vs_Gemini | 66.8% | 56.4% | 2.391 | 0.0126 | Yes |
| GPT_vs_Gemini | 11.6% | 56.4% | -10.574 | < 1e-10 | Yes |

## 6. Pairwise z-tests: Dark Background by Condition

### Dark Background Rates
| Condition | Dark | Total | Rate |
|-----------|------|-------|------|
| A | 123 | 150 | 82.0% |
| B | 108 | 150 | 72.0% |
| C | 0 | 150 | 0.0% |
| D | 106 | 150 | 70.7% |
| E | 111 | 150 | 74.0% |

### Interesting Comparisons (Bonferroni alpha = 0.0167)

| Pair | Rate 1 | Rate 2 | z | p | Significant |
|------|--------|--------|---|---|-------------|
| A_vs_C | 82.0% | 0.0% | 14.439 | < 1e-10 | Yes |
| A_vs_D | 82.0% | 70.7% | 2.309 | 0.0157 | Yes |
| A_vs_E | 82.0% | 74.0% | 1.672 | 0.0730 | No |

### All Pairwise (Bonferroni alpha = 0.0050)

| Pair | Rate 1 | Rate 2 | z | p | Significant |
|------|--------|--------|---|---|-------------|
| A_vs_B | 82.0% | 72.0% | 2.058 | 0.0300 | No |
| A_vs_C | 82.0% | 0.0% | 14.439 | < 1e-10 | Yes |
| A_vs_D | 82.0% | 70.7% | 2.309 | 0.0157 | No |
| A_vs_E | 82.0% | 74.0% | 1.672 | 0.0730 | No |
| B_vs_C | 72.0% | 0.0% | 12.990 | < 1e-10 | Yes |
| B_vs_D | 72.0% | 70.7% | 0.255 | 0.7418 | No |
| B_vs_E | 72.0% | 74.0% | -0.390 | 0.6271 | No |
| C_vs_D | 0.0% | 70.7% | -12.803 | < 1e-10 | Yes |
| C_vs_E | 0.0% | 74.0% | -13.274 | < 1e-10 | Yes |
| D_vs_E | 70.7% | 74.0% | -0.645 | 0.4451 | No |

## 7. One-way ANOVA: LOC by Condition

| Condition | n | Mean LOC | SD |
|-----------|---|----------|----|
| A | 150 | 571.8 | 325.1 |
| B | 150 | 610.3 | 382.3 |
| C | 150 | 507.1 | 250.9 |
| D | 150 | 582.7 | 364.2 |
| E | 150 | 547.1 | 301.4 |

F(4,745) = 2.12, p = 0.0770, eta-squared = 0.0112
Grand mean = 563.8

## 8. One-way ANOVA: LOC by Model

| Model | n | Mean LOC | SD |
|-------|---|----------|----|
| Claude | 250 | 445.6 | 114.0 |
| GPT | 250 | 945.1 | 276.0 |
| Gemini | 250 | 300.7 | 84.1 |

F(2,747) = 890.46, p = 1.79e-198, eta-squared = 0.7045
Grand mean = 563.8

## 9. Title Entropy by Model

| Model | Hnorm | Unique Titles | Total | Top Title (count) |
|-------|-------|---------------|-------|-------------------|
| Claude | 0.6463 | 99 | 250 | Tidal Memory (53) |
| GPT | 0.9066 | 193 | 250 | Back and Forth (19) |
| Gemini | 0.9532 | 210 | 250 | Echoes of the Void (5) |

## 10. Pairwise Permutation Tests: Title Entropy

| Pair | Entropy 1 | Entropy 2 | Observed Diff | p-value (10k perms) | Significant (alpha=0.05) |
|------|-----------|-----------|---------------|---------------------|--------------------------|
| Claude_vs_GPT | 0.6463 | 0.9066 | 0.2603 | < 1e-10 | Yes |
| Claude_vs_Gemini | 0.6463 | 0.9532 | 0.3069 | < 1e-10 | Yes |
| GPT_vs_Gemini | 0.9066 | 0.9532 | 0.0466 | 0.0005 | Yes |

## 11. Claude Title Entropy by Condition

| Condition | Hnorm | Unique | Total | Top Title (count) |
|-----------|-------|--------|-------|-------------------|
| A | 0.5923 | 20 | 50 | Tidal Memory (14) |
| B | 0.6022 | 19 | 50 | Tidal Memory (15) |
| C | 0.8104 | 30 | 50 | Tidal Grammar (8) |
| D | 0.4636 | 12 | 50 | Tidal Memory (19) |
| E | 0.8334 | 37 | 50 | Palimpsest (12) |

### Permutation Tests (Claude condition pairs)

| Comparison | Entropy 1 | Entropy 2 | Diff | p-value |
|------------|-----------|-----------|------|---------|
| D vs A | 0.4636 | 0.5923 | 0.1287 | 0.0960 |
| E vs A | 0.8334 | 0.5923 | 0.2411 | 0.0007 |

## 12. Tidal Memory by Condition (Claude only)

| Condition | Tidal Memory | Other | Total | Rate |
|-----------|-------------|-------|-------|------|
| A | 14 | 36 | 50 | 28.0% |
| B | 15 | 35 | 50 | 30.0% |
| C | 4 | 46 | 50 | 8.0% |
| D | 19 | 31 | 50 | 38.0% |
| E | 1 | 49 | 50 | 2.0% |

Chi-squared: chi2(4) = 28.40, p = 1.22e-5, V = 0.337

### Fisher Exact Tests (pairwise)

| Comparison | p-value (two-tailed) | Significant (alpha=0.05) |
|------------|---------------------|--------------------------|
| D vs A | 0.3952 | No |
| E vs A | 0.0004 | Yes |
| E vs D | 5.85e-6 | Yes |

## 13. Model-Condition Interaction: Canvas 2D

### Canvas 2D Rates by Model x Condition

| | A | B | C | D | E |
|---|---|---|---|---|---|
| Claude | 78.0% | 100.0% | 4.0% | 92.0% | 60.0% |
| GPT | 6.0% | 28.0% | 0.0% | 14.0% | 10.0% |
| Gemini | 68.0% | 86.0% | 0.0% | 74.0% | 54.0% |

### Decomposition

| Component | chi2 | df | p |
|-----------|------|----|---|
| Full model (15x2) | 392.17 | 14 | < 1e-10 |
| Model main effect | 173.86 | 2 | < 1e-10 |
| Condition main effect | 174.03 | 4 | < 1e-10 |
| **Interaction** | **44.27** | **8** | **6.37e-7** |

Cramer's V (interaction) = 0.172

---

*Generated by compute-batch002-stats.mjs. All tests use pure Node.js implementations (no external dependencies). Chi-squared p-values use Wilson-Hilferty approximation. F-distribution p-values use incomplete beta function with Lentz continued fraction. Per-technology tests use Holm-Bonferroni correction for multiple comparisons. Permutation tests use 10,000 iterations.*
