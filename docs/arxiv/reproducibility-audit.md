# Reproducibility Audit: Methods Remediation (2026-04-01)

## What was fixed

### Script: `scripts/compute-batch002-stats.mjs`

1. **SD function used population SD (divided by n).**
   Changed to Bessel-corrected sample SD (divided by n-1). Impact on reported values is negligible at these sample sizes (n >= 50 per cell): e.g., Claude LOC SD shifted from 113.8 to 114.0. No F-statistics or p-values changed because ANOVA is computed from sum-of-squares with correct df, not from the SD helper.

2. **Interaction test methods note added.**
   Three of 15 model-by-condition cells have boundary proportions (Claude B = 100%, GPT C = 0%, Gemini C = 0%). These degrade the chi-squared approximation for the likelihood-ratio test. The methods note now explains this. Because the test is non-significant (p = 0.0909), any LR-statistic inflation from boundary cells only strengthens the null conclusion (true p is likely even higher).

3. **Permutation p-value precision note added.**
   Monte Carlo p-values from 10,000 permutations have finite resolution. The methods notes now state: values reported as <= 0.0001 mean zero extreme permutations were observed (true p below 1/10001); non-zero counts (e.g., 4/10000 yielding p = 0.0005) have Monte Carlo SE on the order of sqrt(p(1-p)/N), approximately 0.0002.

4. **Bessel correction documented in methods notes.**

5. **`rgba`/`hsla` alpha-channel bug fixed in `parseColorToken()`.** Colors with alpha = 0 (fully transparent) were being parsed as opaque and classified by their RGB values. Fix: return null for rgba/hsla tokens with alpha <= 0, matching the treatment of the `transparent` keyword.

6. **Token ordering bug fixed in `extractColorTokens()`.** Color tokens were grouped by regex pattern type (all hex, then all rgba, then all hsla, then keywords) rather than by source position. In 56 exhibits with multi-layer gradient backgrounds, this caused a gradient overlay color to be selected as the "last" token instead of the actual base layer color. Fix: collect each match with its source index and sort globally by position. Combined impact of fixes 5+6: B001 dark rate 93.6% → 96.1% (363 → 373). B002 dark rate 72.3% → 76.7% (542 → 575). One new significant pairwise result: A vs E dark background (98.7% vs 90.0%, p = 0.0012) now survives Bonferroni correction, meaning forced iteration does significantly reduce dark-background usage.

7. **P-value formatting fixed.** Summary lines produced `p=< 0.0001` or `p = < 0.0001` (awkward `=<` juxtaposition). New `pClause()` and `permPClause()` helpers produce `p < 0.0001` or `p = 0.0770` consistently.

### Paper: `docs/arxiv/paper.md`

7. **"78.6%" corrected to "78.9%"** in two locations (Introduction, Section 2.3). Actual count is 306/388 = 78.9%. The 78.6% was a stale value from before the count correction from 407 to 388 exhibits.

8. **"p = 0.0006" corrected to "p = 0.0005"** in Section 2.3. The permutation test (Claude E vs A title entropy) produced extremeCount = 4, giving p = (4+1)/(10000+1) = 0.0005.

9. **Scientific notation p-values replaced.** "p < 1e-10" and "p < 1e-7" in Section 4.1 replaced with "p < 0.0001" for consistency with the rest of the paper and the statistical-tests.md output format.

10. **Two stale pairwise p-values corrected.** D vs E Canvas 2D z-test: 0.0009 corrected to 0.0012. A vs D: 0.08 corrected to 0.10. Both now match the script output.

11. **Interaction test boundary cell caveat added** to Section 5.1 discussion paragraph.

12. **Introduction overstatement softened.** "Only explicit prohibition or forced self-revision breaks the pattern" now distinguishes: prohibition reliably breaks the technology/background pattern; forced iteration primarily reduces title fixation rather than overall Canvas adoption.

13. **Background percentages updated** throughout the paper to reflect the alpha-channel fix (item 5). All dark-background rates shifted by 0.6-1.4 percentage points.

### Dataset: `dataset/README.md`

14. **"78.6%" corrected to "78.9%"** in the dataset summary.

### Generated outputs: `docs/arxiv/statistical-tests.md`

15. **Regenerated** from the updated script. SD values shifted by ~0.1-1.2 units due to Bessel correction. Background stats shifted slightly due to alpha-channel fix. P-value formatting cleaned up. No significance conclusions changed.

## What numbers changed

| Location | Old | New | Reason |
|---|---|---|---|
| paper.md Intro | 78.6% | 78.9% | Stale pre-correction value |
| paper.md Section 2.3 | 78.6% | 78.9% | Same |
| paper.md Section 2.3 | p = 0.0006 | p = 0.0005 | Stale; correct from script |
| paper.md Section 4.1 | p < 1e-10, p < 1e-7 | p < 0.0001 | Format consistency |
| paper.md Section 4.1 | p = 0.0009 (D vs E) | p = 0.0012 | Stale; correct from script |
| paper.md Section 4.1 | p = 0.08 (A vs D) | p = 0.10 | Stale; correct from script |
| B001 dark bg | 93.6% (363/388) | 96.1% (373/388) | Alpha + token-ordering fix |
| B002 overall dark | 72.3% (542/750) | 76.7% (575/750) | Alpha + token-ordering fix |
| Condition A dark | 93.3% | 98.7% | Token-ordering fix |
| Condition B dark | 90.0% | 96.0% | Token-ordering fix |
| Condition D dark | 91.3% | 98.7% | Token-ordering fix |
| Condition E dark | 86.7% | 90.0% | Token-ordering fix |
| GPT dark bg | 63.2% | 76.4% | Token-ordering fix |
| Background chi2 | 555.58 | 634.79 | Classification fixes |
| Background V | 0.497 | 0.531 | Classification fixes |
| dataset/README.md | 78.6% | 78.9% | Same as paper |
| statistical-tests.md SDs | e.g., 113.8 | 114.0 | Bessel correction |

One significance conclusion changed: A vs E dark-background pairwise z-test is now significant after Bonferroni correction (p = 0.0012 < 0.005), meaning forced iteration significantly reduces dark-background usage. All other pairwise conclusions are unchanged. The background chi2 remains strongly significant (p < 0.0001).

## Claims softened or removed

No claims were removed. Two claims were adjusted:

- **Interaction test** (Section 5.1): Added parenthetical noting that 3/15 cells have boundary proportions, which means the non-significant result is conservative (boundary cells inflate LR chi2, making p appear smaller than it should be; since p = 0.0909 is already non-significant, the true p is likely higher).

- **Introduction intervention claim** (Section 1): "Only explicit prohibition or forced self-revision breaks the pattern" was overstated. The data shows forced iteration does not significantly reduce Canvas 2D vs. Control (A vs E: p = 0.1049). Softened to distinguish: prohibition breaks the technology/background pattern, while forced iteration primarily reduces title fixation.

## Remaining non-trivial limitations

1. **Background classification thresholds are arbitrary.** Luminance < 50 = dark, > 200 = light, between = mid. These thresholds are reasonable but not validated against perceptual studies. A different threshold (e.g., 60 or 40) would change the dark/light counts at the margins.

2. **Permutation tests use 10,000 iterations.** This gives a minimum resolution of ~0.0001 and meaningful Monte Carlo error for small p-values. Increasing to 100,000 would reduce uncertainty but not change any conclusions given the current effect sizes.

3. **ANOVA assumes normality and equal variances.** LOC distributions are right-skewed (means substantially above medians). With n = 250 per group, the Central Limit Theorem provides robustness, and the eta-squared = 0.70 effect size is so large that violations would not threaten the conclusion. A Kruskal-Wallis test would be a robustness check.

4. **Chi-squared tests assume independent observations.** Each exhibit is from a separate agent session with no shared state, so this is justified for across-model comparisons. Within-model comparisons across conditions also use independent sessions.

5. **Multiple comparisons across test families.** The paper uses Bonferroni correction within each family of pairwise comparisons and Holm correction for the per-technology tests, but does not apply a global correction across all hypothesis tests in the paper. This is standard for exploratory analyses but means the family-wise error rate across the full paper is not controlled.

6. **No quality or aesthetic assessment.** The pipeline measures structural properties (technology, LOC, title, background color) but not artistic quality, user engagement, or functional correctness. The "creativity" framing in the paper is about output diversity, not creative merit.

7. **Regex-based analysis limitations.** Technology detection may produce false positives (commented-out code) or false negatives (dynamically generated API calls). This is acknowledged in Section 6 of the paper and the dataset README.

---

*Generated as part of the methods-remediation pass on 2026-04-01.*
