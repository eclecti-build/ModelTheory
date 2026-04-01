# Statistical Tests: Model Theory Canonical Analysis

Generated: 2026-04-01T14:07:41.109Z
Dataset records: 1164 total; batch-001=388, batch-002=750
PRNG seed: 42
Permutation tests: 10,000 shuffles with add-one correction (minimum reportable Monte Carlo p-value 0.0001)

---

## Methods Notes

- **Background classification:** derived from exhibit source, not from a naive binary parse of `analysis.backgroundColor`. CSS variables are resolved when possible. The last explicit non-transparent color token in the background expression is used as the base layer for dark / mid / light classification.
- **Interaction test:** Canvas 2D model-by-condition interaction is tested with a **likelihood-ratio test** comparing an additive logistic model against the saturated cell-means model. Three of 15 cells have boundary proportions (0% or 100%), which can degrade the chi-squared approximation. Because the test is non-significant, any inflation of the LR statistic from boundary cells would only strengthen the null conclusion.
- **Permutation tests:** each test uses an independent deterministic seed derived from the base seed, so results do not change when test order changes. Monte Carlo p-values from 10,000 permutations have finite resolution; values reported as <= 0.0001 correspond to zero extreme permutations (true p somewhere below 1/10001). Non-zero counts (e.g., 4/10000) yield p estimates with Monte Carlo SE on the order of sqrt(p(1-p)/N), so p = 0.0005 has SE ~0.0002.
- **Standard deviations:** all reported SDs use Bessel-corrected (sample) standard deviation, dividing by n-1.

## Claim-Traceable Summary

### Batch 001 Descriptives

- **Canvas 2D usage:** 78.9% (306/388)
- **Web Audio usage:** 15.5% (60/388)
- **WebGL usage:** 1/388 (0.3%)
- **SVG usage:** 0/388 (0.0%)
- **Three.js usage:** 0/388 (0.0%)
- **Resolved dark backgrounds:** 96.1% (373/388)
- **Grok titles containing "truth":** 48.0% (24/50)
- **Claude Opus 4.6 "Tidal Memory" in Batch 001:** 33.3% (16/48)

### Batch 002 Inferential Results

- **Canvas 2D differs by condition:** chi2(4) = 174.03, p < 0.0001, V = 0.482
- **Canvas 2D differs by model:** chi2(2) = 173.86, p < 0.0001, V = 0.481
- **Background class differs by condition:** chi2(12) = 634.79, p < 0.0001, V = 0.531
- **LOC differs by condition:** F(4,745) = 2.12, p = 0.0770, eta2 = 0.0112
- **LOC differs by model:** F(2,747) = 890.46, p < 0.0001, eta2 = 0.7045
- **Canvas 2D interaction (model x condition):** LR chi2(8) = 13.67, p = 0.0909

### Batch 002 Title Entropy

- **Claude:** Hnorm=0.646, 99 unique titles from 250
- **GPT:** Hnorm=0.907, 193 unique titles from 250
- **Gemini:** Hnorm=0.953, 210 unique titles from 250
- **Claude vs GPT:** diff = 0.2603, permutation p <= 0.0001
- **Claude vs Gemini:** diff = 0.3069, permutation p <= 0.0001
- **GPT vs Gemini:** diff = 0.0466, permutation p = 0.0005
- **Claude D vs A:** permutation p = 0.0907
- **Claude E vs A:** permutation p = 0.0005

---

## 1. Batch 001 Baseline Descriptives

| Metric | Value |
| --- | --- |
| Canvas 2D | 306/388 (78.9%) |
| Web Audio | 60/388 (15.5%) |
| WebGL | 1/388 (0.3%) |
| SVG | 0/388 (0.0%) |
| Three.js | 0/388 (0.0%) |
| Dark background | 373/388 (96.1%) |
| Light background | 12/388 (3.1%) |
| Mid background | 0/388 (0.0%) |
| Unknown background | 3/388 (0.8%) |
| Grok titles with "truth" | 24/50 (48.0%) |
| Claude Opus 4.6 "Tidal Memory" | 16/48 (33.3%) |

### Top Raw Background Tokens (Batch 001)

| Token | Count |
| --- | --- |
| #0a0a0f | 63 |
| #050510 | 62 |
| var(--bg) | 33 |
| #0a0a12 | 18 |
| var(--bg-color) | 18 |
| #0a0a0a | 17 |
| #000011 | 10 |
| #080810 | 5 |
| #08080f | 4 |
| #1a1410 | 4 |

## 2. Batch 002 Descriptive Profiles by Condition

| Condition | Canvas 2D | SVG | WebGL | Web Audio | Three.js | Dark | Light | Mid | Unknown | Avg LOC |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 50.7% | 0.0% | 4.7% | 43.3% | 1.3% | 98.7% | 1.3% | 0.0% | 0.0% | 571.8 |
| B | 71.3% | 0.7% | 0.0% | 29.3% | 0.0% | 96.0% | 3.3% | 0.7% | 0.0% | 610.3 |
| C | 1.3% | 67.3% | 7.3% | 54.7% | 12.0% | 0.0% | 98.0% | 1.3% | 0.7% | 507.1 |
| D | 60.0% | 0.0% | 4.0% | 42.0% | 2.7% | 98.7% | 1.3% | 0.0% | 0.0% | 582.7 |
| E | 41.3% | 2.0% | 7.3% | 44.7% | 4.7% | 90.0% | 8.0% | 2.0% | 0.0% | 547.1 |

## 3. Batch 002 Descriptive Profiles by Model

| Model | Canvas 2D | Web Audio | Three.js | Dark | Mouse | Touch | Keyboard | Avg LOC |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Claude | 66.8% | 13.6% | 0.0% | 75.2% | 56.4% | 71.6% | 9.6% | 445.6 |
| GPT | 11.6% | 70.8% | 0.0% | 76.4% | 3.6% | 1.2% | 59.6% | 945.1 |
| Gemini | 56.4% | 44.0% | 12.4% | 78.4% | 83.2% | 48.4% | 3.6% | 300.7 |

## 4. Chi-Squared: Condition x Canvas 2D

| Condition | Canvas 2D | Other | Total | Rate |
| --- | --- | --- | --- | --- |
| A | 76 | 74 | 150 | 50.7% |
| B | 107 | 43 | 150 | 71.3% |
| C | 2 | 148 | 150 | 1.3% |
| D | 90 | 60 | 150 | 60.0% |
| E | 62 | 88 | 150 | 41.3% |

chi2(4) = 174.03, p < 0.0001, Cramer's V = 0.482

## 5. Chi-Squared: Model x Canvas 2D

| Model | Canvas 2D | Other | Total | Rate |
| --- | --- | --- | --- | --- |
| Claude | 167 | 83 | 250 | 66.8% |
| GPT | 29 | 221 | 250 | 11.6% |
| Gemini | 141 | 109 | 250 | 56.4% |

chi2(2) = 173.86, p < 0.0001, Cramer's V = 0.481

## 6. Per-Technology Model Associations (Holm corrected)

| Technology | chi2 | df | p raw | p Holm | V | Significant | Claude | GPT | Gemini |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| canvas2d | 173.86 | 2 | < 0.0001 | < 0.0001 | 0.481 | Yes | 66.8% | 11.6% | 56.4% |
| webgl | 24.16 | 2 | < 0.0001 | < 0.0001 | 0.179 | Yes | 1.6% | 2.4% | 10.0% |
| svg | 27.18 | 2 | < 0.0001 | < 0.0001 | 0.190 | Yes | 17.2% | 20.0% | 4.8% |
| webAudio | 167.28 | 2 | < 0.0001 | < 0.0001 | 0.472 | Yes | 13.6% | 70.8% | 44.0% |
| threeJs | 64.67 | 2 | < 0.0001 | < 0.0001 | 0.294 | Yes | 0.0% | 0.0% | 12.4% |

## 7. Pairwise z-tests: Canvas 2D by Condition

Bonferroni alpha = 0.0050

| Pair | Rate 1 | Rate 2 | z | p | Significant |
| --- | --- | --- | --- | --- | --- |
| A_vs_B | 50.7% | 71.3% | -3.669 | 0.0002 | Yes |
| A_vs_C | 50.7% | 1.3% | 9.740 | < 0.0001 | Yes |
| A_vs_D | 50.7% | 60.0% | -1.626 | 0.1040 | No |
| A_vs_E | 50.7% | 41.3% | 1.622 | 0.1049 | No |
| B_vs_C | 71.3% | 1.3% | 12.604 | < 0.0001 | Yes |
| B_vs_D | 71.3% | 60.0% | 2.067 | 0.0387 | No |
| B_vs_E | 71.3% | 41.3% | 5.238 | < 0.0001 | Yes |
| C_vs_D | 1.3% | 60.0% | -11.018 | < 0.0001 | Yes |
| C_vs_E | 1.3% | 41.3% | -8.456 | < 0.0001 | Yes |
| D_vs_E | 60.0% | 41.3% | 3.233 | 0.0012 | Yes |

## 8. Pairwise z-tests: Canvas 2D by Model

Bonferroni alpha = 0.0167

| Pair | Rate 1 | Rate 2 | z | p | Significant |
| --- | --- | --- | --- | --- | --- |
| Claude_vs_GPT | 66.8% | 11.6% | 12.642 | < 0.0001 | Yes |
| Claude_vs_Gemini | 66.8% | 56.4% | 2.391 | 0.0168 | No |
| GPT_vs_Gemini | 11.6% | 56.4% | -10.574 | < 0.0001 | Yes |

## 9. Background Classification by Condition

| Condition | Dark | Light | Mid | Unknown |
| --- | --- | --- | --- | --- |
| A | 148 (98.7%) | 2 (1.3%) | 0 (0.0%) | 0 (0.0%) |
| B | 144 (96.0%) | 5 (3.3%) | 1 (0.7%) | 0 (0.0%) |
| C | 0 (0.0%) | 147 (98.0%) | 2 (1.3%) | 1 (0.7%) |
| D | 148 (98.7%) | 2 (1.3%) | 0 (0.0%) | 0 (0.0%) |
| E | 135 (90.0%) | 12 (8.0%) | 3 (2.0%) | 0 (0.0%) |

chi2(12) = 634.79, p < 0.0001, Cramer's V = 0.531

### Pairwise z-tests on Dark Background Share

Bonferroni alpha = 0.0050

| Pair | Rate 1 | Rate 2 | z | p | Significant |
| --- | --- | --- | --- | --- | --- |
| A_vs_B | 98.7% | 96.0% | 1.433 | 0.1517 | No |
| A_vs_C | 98.7% | 0.0% | 17.091 | < 0.0001 | Yes |
| A_vs_D | 98.7% | 98.7% | 0 | 1.0000 | No |
| A_vs_E | 98.7% | 90.0% | 3.246 | 0.0012 | Yes |
| B_vs_C | 96.0% | 0.0% | 16.641 | < 0.0001 | Yes |
| B_vs_D | 96.0% | 98.7% | -1.433 | 0.1517 | No |
| B_vs_E | 96.0% | 90.0% | 2.037 | 0.0417 | No |
| C_vs_D | 0.0% | 98.7% | -17.091 | < 0.0001 | Yes |
| C_vs_E | 0.0% | 90.0% | -15.667 | < 0.0001 | Yes |
| D_vs_E | 98.7% | 90.0% | 3.246 | 0.0012 | Yes |

## 10. One-way ANOVA: LOC by Condition

| Condition | n | Mean LOC | SD |
| --- | --- | --- | --- |
| A | 150 | 571.8 | 325.1 |
| B | 150 | 610.3 | 382.3 |
| C | 150 | 507.1 | 250.9 |
| D | 150 | 582.7 | 364.2 |
| E | 150 | 547.1 | 301.4 |

F(4,745) = 2.12, p = 0.0770, eta-squared = 0.0112

## 11. One-way ANOVA: LOC by Model

| Model | n | Mean LOC | SD |
| --- | --- | --- | --- |
| Claude | 250 | 445.6 | 114.0 |
| GPT | 250 | 945.1 | 276.0 |
| Gemini | 250 | 300.7 | 84.1 |

F(2,747) = 890.46, p < 0.0001, eta-squared = 0.7045

## 12. Title Entropy by Model

| Model | Hnorm | Unique Titles | Top Title |
| --- | --- | --- | --- |
| Claude | 0.6463 | 99 | Tidal Memory (53) |
| GPT | 0.9066 | 193 | Back and Forth (19) |
| Gemini | 0.9532 | 210 | Echoes of the Void (5) |

## 13. Pairwise Permutation Tests: Overall Title Entropy

| Pair | Entropy 1 | Entropy 2 | Observed Diff | Extreme Count | Monte Carlo p |
| --- | --- | --- | --- | --- | --- |
| Claude_vs_GPT | 0.6463 | 0.9066 | 0.2603 | 0 | <= 0.0001 |
| Claude_vs_Gemini | 0.6463 | 0.9532 | 0.3069 | 0 | <= 0.0001 |
| GPT_vs_Gemini | 0.9066 | 0.9532 | 0.0466 | 4 | 0.0005 |

## 14. Title Entropy by Condition and Model

| Condition | Claude | GPT | Gemini |
| --- | --- | --- | --- |
| A | 0.592 | 0.957 | 0.976 |
| B | 0.602 | 0.885 | 0.986 |
| C | 0.810 | 0.986 | 0.945 |
| D | 0.464 | 0.917 | 0.993 |
| E | 0.833 | 0.945 | 0.993 |

## 15. Claude Title Entropy by Condition

| Condition | Hnorm | Unique | Top Title |
| --- | --- | --- | --- |
| A | 0.5923 | 20 | Tidal Memory (14) |
| B | 0.6022 | 19 | Tidal Memory (15) |
| C | 0.8104 | 30 | Tidal Grammar (8) |
| D | 0.4636 | 12 | Tidal Memory (19) |
| E | 0.8334 | 37 | Palimpsest (12) |

### Claude Permutation Tests

| Comparison | Observed Diff | Extreme Count | Monte Carlo p |
| --- | --- | --- | --- |
| D vs A | 0.1287 | 906 | 0.0907 |
| E vs A | 0.2411 | 4 | 0.0005 |

## 16. Tidal Memory by Condition (Claude only)

| Condition | Tidal Memory | Other | Total | Rate |
| --- | --- | --- | --- | --- |
| A | 14 | 36 | 50 | 28.0% |
| B | 15 | 35 | 50 | 30.0% |
| C | 4 | 46 | 50 | 8.0% |
| D | 19 | 31 | 50 | 38.0% |
| E | 1 | 49 | 50 | 2.0% |

chi2(4) = 28.40, p < 0.0001, Cramer's V = 0.337

| Pair | Fisher two-tailed p |
| --- | --- |
| D vs A | 0.3952 |
| E vs A | 0.0004 |
| E vs D | < 0.0001 |

## 17. Canvas 2D Interaction Test

Method: Likelihood-ratio test: additive logistic model vs saturated model

| Model | A | B | C | D | E |
| --- | --- | --- | --- | --- | --- |
| Claude | 78.0% | 100.0% | 4.0% | 92.0% | 60.0% |
| GPT | 6.0% | 28.0% | 0.0% | 14.0% | 10.0% |
| Gemini | 68.0% | 86.0% | 0.0% | 74.0% | 54.0% |

LR chi2(8) = 13.67, p = 0.0909

---

*Generated by `scripts/compute-batch002-stats.mjs`.*
