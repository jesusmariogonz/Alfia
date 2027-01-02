---
titulo: "AQR: an autonomous, pre-registered pipeline for testing quantitative hypotheses"
tituloOriginal: "AQR: An Autonomous, Pre-Registered Pipeline for Quantitative Hypothesis Testing — A Cross-Sectional Analysis of 35 Experiments"
fecha: "2026-12-29"
autores: "Jesús González Siller"
estado: "preprint"
pdf: "/research/papers/aqr-pipeline-analysis-2026-12.pdf"
fuenteRepo: "https://github.com/jesusmariogonz/aqr-open-research/tree/main/preprints"
resumen: "Cross-sectional analysis of the first 35 experiments AQR produced (31 hypotheses across stocks, ETFs, FX and crypto, run between December 26 and 29, 2026): the placebo test, not the deflated Sharpe or walk-forward stability, is what actually separates a real signal from a generic artifact of the sample period."
hallazgos:
  - "7 experiments pass the deflated Sharpe (DSR≥0.95), the expected direction and all 4 walk-forward blocks, and all 7 fail the placebo test by a wide margin (MIXED)."
  - "AQR-018: a VALIDATED result tested the wrong absolute claim; the relative comparison that actually matched the hypothesis was REJECTED."
  - "AQR-021, the only clean statistical pass of the corpus (placebo p=0.0018), rested on just 7 trades (below the pipeline's own minimum of 30) and did not survive its own out-of-sample confirmation."
  - "Three unrelated contrarian/mean-reversion hypotheses fail with the same signature: sign opposite to the expected one + high turnover."
  - "More model complexity and broader universes correlated with worse results, not better."
  - "A real failure mode of LLM-generated code is documented (implicit None return in trade-level logic), with the prompt-level fix that solved it."
---

## What this document is

This is the first formal *preprint* produced by the weekly synthesis process
of AQR (Autonomous Quant Researcher): it is not the log of an individual
hypothesis (that lives in each [`strategies/AQR-NNN.md`](https://github.com/jesusmariogonz/aqr-open-research/tree/main/strategies)
of the open repository), but a **methods paper** that analyzes the pattern
visible *across* the pipeline's first 35 experiments. It is meant to
eventually be uploaded to arXiv and/or SSRN as a working paper; the decision
and the submission are manual, and for now the record exists only here.

**Full transparency, no detours:** every hypothesis, every line of signal
code and the synthesis behind this very paper were produced by language
models (DeepSeek for the pipeline's own stages; Claude, running the
supervising session, for this synthesis and this document) under human
supervision, not by domain intuition applied directly to each decision. The
whole dataset analyzed below was generated between **December 26 and 29,
2026**: less than four days of operation. Read this paper as a
methodological report on an autonomous research process and its failure
modes, **not** as a claim of discovered alpha.

## The problem it addresses

Publicly circulating quantitative research almost always suffers from
survivorship bias: someone tries fifty variants of an idea and publishes the
one that worked, and the reader cannot reconstruct the forty-nine discarded
attempts to judge how lucky the published result was. It gets worse when the
backtest is adjusted after seeing its own result ("backtest overfitting").
AQR tries to remove both problems structurally, not through discipline: it
freezes the experiment's configuration *before* any code implementing it
exists (pre-registration), a second independent step writes that code, the
backtest runs once against real data, and a **deterministic** policy engine
(not an LLM) classifies the result against thresholds fixed in advance.
Everything that reaches a real verdict is published, rejections included.

## Pipeline architecture

Six fixed stages, in order, where no stage can revise a decision an earlier
stage already froze:

1. **DISCOVER**: queries the public APIs of arXiv, OpenAlex, Crossref and
   Semantic Scholar. OpenAlex and Crossref index SSRN/NBER by their own DOI
   prefix, so that coverage is indirect but real, even though AQR has no
   dedicated SSRN connector.
2. **HYPOTHESIZE**: an LLM turns a source into a specific, falsifiable claim,
   or rejects it if the paper depends on data AQR does not have (order book
   microstructure, pre-announcement fundamentals, and so on). Rejected sources
   are documented with their reason in `papers-reviewed/`, even if no backtest
   ever ran.
3. **DESIGN**: freezes the complete experiment configuration (universe,
   frequency, entry/exit rule, walk-forward splits, statistical thresholds)
   **before a single line of signal code is written**. This is the
   pre-registration mechanism: nothing after this point can be adjusted in
   response to a result, because no result exists yet.
4. **DEVELOP**: a second, independent LLM call writes the signal code that
   implements the frozen design, validated by an abstract syntax tree sandbox
   (which rejects network access, arbitrary imports, and so on).
5. **EXPERIMENT**: the code runs once against real daily data: walk-forward
   splits, a placebo/permutation test and, when the design specifies a
   relative claim, a Diebold–Mariano comparison against a naive baseline.
6. **VALIDATE**: a deterministic policy engine classifies the result as
   `VALIDATED`, `MIXED` or `REJECTED` against the thresholds DESIGN already
   fixed. No subjective decision happens at this step.

Only a result that reaches step 6 for substantive reasons (never because of a
technical failure such as a crash, a timeout or a malformed backtest) is
reported as a verdict. A technical failure is recorded, the broken code is
discarded, and the hypothesis returns to the DESIGN backlog for a new DEVELOP
attempt.

## Statistical methodology

- **Deflated Sharpe Ratio (DSR)**: adjusts the significance of the observed
  Sharpe for the number of implicit independent trials, the sample length and
  the higher moments (skewness, kurtosis) of the return distribution. AQR's
  exploratory profile ("DISCOVERY") requires DSR ≥ 0.8.
- **Placebo test**: 1,000 permutations that randomize or circularly shift the
  *timing* of the signal's trades while preserving their other statistical
  properties. It gives a p-value for how likely the observed performance is to
  come from an equally plausible variant of the same rule with no real
  mechanism. The DISCOVERY profile requires p ≤ 0.2.
- **Walk-forward validation** in four contiguous non-overlapping blocks,
  requiring at least 50% of the blocks to match the hypothesis's pre-specified
  expected direction.
- **Diebold–Mariano comparison** against a naive baseline, only for hypotheses
  whose DESIGN explicitly specifies a relative claim ("X beats Y"); most
  hypotheses in this dataset specify an absolute claim and do not need it.

`VALIDATED` requires passing all of the above at once; `MIXED` is a result
that passes some tests (typically DSR and walk-forward) but fails others (in
this dataset, almost always the placebo); `REJECTED` is a result that fails
direction or DSR outright.

## The data analyzed

Every experiment AQR had produced by December 29, 2026, obtained through the
system's own administrative API: **31 distinct hypotheses and 35 completed
experiments** (four hypotheses were re-run after an initial technical failure
or a refined specification). Universes range from single-asset studies (3
cases) to a cross-sectional study of 143 stocks, covering US stocks, sector
and macro ETFs, six major FX pairs, and BTC/ETH/SOL. One hypothesis
(`AQR-027`) had no verdict at the time of writing and is excluded from the
quantitative analysis, although it is discussed qualitatively.

## Results

### The placebo test is the dominant discriminator, not direction or stability

Among the experiments that reached DSR ≥ 0.95, matched the expected direction
and held in all 4 walk-forward blocks, **7 meet all three conditions, and all
7 fail the placebo test by a wide margin**, landing in `MIXED`:

| Code | DSR | Walk-forward | Placebo p | Verdict |
|---|---|---|---|---|
| AQR-022 | 1.00 | 4/4 | 1.0000 | MIXED |
| AQR-009 | 1.00 | 4/4 | 0.9390 | MIXED |
| AQR-015 | 1.00 | 4/4 | 0.7860 | MIXED |
| AQR-001 | 1.00 | 4/4 | 0.5410 | MIXED |
| AQR-031 | 1.00 | 4/4 | 0.4705 | MIXED |
| AQR-004 | 1.00 | 4/4 | 0.2880 | MIXED |
| AQR-003 | 1.00 | 4/4 | 0.0640 | MIXED |

DSR and walk-forward together answer "does this look better than chance,
correcting for how many variants were effectively tried, and does it hold
across subperiods?". Those are necessary conditions, but here evidently not
sufficient. The placebo test instead asks whether a randomized version of the
same rule would produce the same result, and in this dataset it is the test
that actually separates signal from a generic property of the sample: most of
the candidate mechanisms above are long-biased or trend rules evaluated in a
period when the broad market rose, so the direction tends to come out right
and walk-forward blocks tend to be stable for a reason that has nothing to do
with the mechanism the original paper claims. Once the placebo test removes
that generic component, in most of these cases nothing is left. A `MIXED`
verdict in this corpus is best read as "a weak, generic signal,
indistinguishable from eighteen others like it", not as "close to a real
edge".

### A validated result can be testing the wrong claim

`AQR-018` stated that expanding an ETF universe from 13 to 26 names improves
risk-adjusted return. Two experiments ran: the first tested the absolute
equal-weight portfolio of 26 ETFs in isolation and came out `VALIDATED`
(DSR=1, placebo p=0, walk-forward 4/4, profit factor 238.1). The second
tested the real comparative claim: a long-short portfolio, long the 13
additional names and short the original 13, the only construction that
isolates whether the *additional* diversification contributed anything. That
experiment was `REJECTED` outright (DSR=0, only 1 of 4 walk-forward blocks in
the expected direction, observed sign negative against an expected positive).

Both experiments are statistically clean on their own terms; only the second
actually tests the hypothesis as stated. The first only confirms that a
diversified long-only portfolio made money in the sample period, which was
never in doubt, and says nothing about whether 26 names beat 13. This
generalizes: for any relative claim ("X improves on Y"), an *absolute* test
that passes on X proves nothing by itself; the Diebold–Mariano style spread
test is the only one that actually speaks to the claim.

### The cleanest statistical pass of the corpus failed its own out-of-sample test

`AQR-021` (machine learning directional signals on BTC, ETH and SOL) produced
the most decisive placebo result of the whole corpus, **p = 0.0018**, several
orders of magnitude more significant than any other experiment reported here,
and was classified `VALIDATED`. Together with the first experiment of
`AQR-018`, it is also one of the only two unambiguous passes in the dataset.
However, the underlying backtest produced only **7 trades**, below the
pipeline's own minimum of 30, and a later out-of-sample confirmation, run on
data from 2025-12-28 to 2026-12-29 that the original backtest never saw, did
not hold. The only result in this dataset with an unambiguous statistical pass
still failed when checked against genuinely unseen data, and the pipeline's
own warning about a low trade count had already flagged the fragility of that
pass when it was produced.

### Contrarian/mean-reversion signals fail consistently and specifically

Three hypotheses, unrelated by asset class, source paper or claimed
mechanism, share an identical failure signature: `AQR-019` (RSI(2)
mean-reversion, 100 US stocks: profit factor 0.169, placebo p=0, 54,939
trades), `AQR-025` (overnight MAX effect in smart-beta ETFs: profit factor
0.838, placebo p=0.19) and `AQR-030` (mean-reversion persistence in FX, six
major pairs: profit factor 0.818, placebo p=0.521, 987 trades). In every case
the observed sign is the opposite of what the hypothesis expected, and
turnover is high (hundreds to tens of thousands of trades). A fourth,
`AQR-027` (FX mean-reversion conditional on an ADF/Hurst regime filter), had
no verdict at the time of writing but belongs to the same family by
construction. A wrong sign combined with high turnover is the signature of an
effect already arbitraged away in current data, or eaten by the transaction
cost of trading it at the frequency the rule demands; three independent
instances of "the market is contrarian here" collapsing the same way are more
informative than any isolated instance.

### More complexity correlates with worse results, not better

The hypotheses with the most modeling machinery on the broadest universes
produced the worst results by a clear margin: `AQR-024` (autoencoder regime
gating, 100 stocks: CAGR -11.1%, maximum drawdown -68.2%, 60,715 trades),
`AQR-029` (regime-robust hyperparameter selection with an XGBoost/TabNet
ensemble, 143 stocks plus three macro series: CAGR -4.1%, profit factor 0),
and `AQR-028` (meta-labeling filter on anticipatory technical entries, 114
stocks: direction mismatch despite 2 of 4 walk-forward blocks agreeing and a
profit factor barely above 1). None of these was a technical failure: each
backtest ran to the end and produced clean, if poor, numbers. Within this
dataset, the simpler hypotheses on smaller universes (`AQR-001`–`AQR-004`,
`AQR-031`) come closest to a real pass; more model sophistication and broader
universes correlate with worse results, not better. It is weak but consistent
evidence against using "a more sophisticated model" as the default prior for
what to test next, at least within what this pipeline has tested so far.

### A scope limitation: hypotheses can ask for more than the data layer can give

The first attempt at `AQR-016` specified a methodologically careful,
survivorship-free universe (point-in-time S&P 1500 membership including
delisted names), written as a prose description rather than a list of
tickers. The backtest engine passed that description to the price data
provider as if it were a single symbol, received no data, and the experiment
ended without a classification. A second attempt, specified instead as a
static list of 60 tickers, ran normally and was legitimately `REJECTED`. It
is less a bug than a documented scope limit: the pipeline can only resolve
hypotheses expressed as explicit static ticker lists, so a hypothesis whose
correct test depends specifically on point-in-time index membership or on the
history of delisted names (often the most methodologically sound way to avoid
survivorship bias) either fails silently or is approximated with a static
substitute, without that substitution being flagged as a deviation from the
hypothesis as stated.

### An implementation reliability note: silent code generation failures

Apart from the statistical results above, a software failure mode in the
DEVELOP stage is documented that probably generalizes beyond this pipeline.
Two independent code generation attempts for `AQR-030` returned a signal
function that raised no exception but did not return a valid weights
DataFrame either: an implicit `None` return reachable through a conditional
code path that the generated code did not reach on every input. Both failures
occurred specifically in a **trade-level** strategy (discrete entry/exit
events with variable holding periods), not in a **daily vectorized** strategy
(a weight computed independently per row); the latter class has no equivalent
code path that can skip the `return`, because there is no control flow to
skip. The fix was not a runtime check (one already existed, and it is what
exposed the failure) but a prompt-level instruction requiring the LLM to
initialize the output DataFrame as the first statement of the function, write
each trade's weights directly into that existing structure, and end with an
unconditional `return`, removing the code path that could omit the return.
After this change, the same hypothesis completed DEVELOP, EXPERIMENT and
VALIDATE successfully on the next attempt. It is documented because it
generalizes beyond AQR: an LLM asked to generate code with a mandatory return
value is more reliable when the contract is imposed structurally
(initialize and mutate) than when it is only stated as a requirement to meet
at the end of the function.

## A hypothesis derived from the pattern itself, submitted to a real verdict

The pattern in the placebo test section suggests a specific next step:
instead of looking for a new mechanism, test whether combining several regime
signals that already individually pass every filter except the placebo
reduces precisely the generic noise component that test detects. A
hypothesis, `AQR-032`, was submitted that combines three already tested
regime indicators (the market stress coordinate of `AQR-003`, the
volatility/correlation regime classifier of `AQR-004`, and the
trend/breadth count overlay of `AQR-031`) on a shared universe of 12
multi-asset ETFs, through the pipeline's normal
DESIGN/DEVELOP/EXPERIMENT/VALIDATE sequence. **At the time of writing,
`AQR-032` has no verdict**; this paper documents only the proposal and its
reasoning. If a verdict is produced, it will be reported under the same
unconditional publication policy as any other hypothesis in this dataset,
winners and losers alike. Two explicit risks are noted for this proposal: its
three component signals were chosen *because* they had already survived other
filters on this same dataset, which carries a real risk of compounding
researcher degrees of freedom instead of achieving genuine noise reduction;
and all three signals ultimately derive from aggregate market volatility and
correlation, so they could share a common source of variance that an ensemble
cannot remove.

## Limitations (declared in the paper itself)

- **Full LLM provenance.** Every hypothesis, every line of signal code, the
  initial design of the statistical thresholds and the synthesis behind this
  paper were produced by language models (DeepSeek for the pipeline's own
  stages; Claude, running the supervising session, for this synthesis and this
  document) under human supervision, not by human domain expertise applied
  directly to each decision. The author's role was to build, debug and
  supervise the pipeline, approve architecture changes and write the final
  authorship information of this document, not to originate or validate any
  individual hypothesis.
- **Time frame.** The whole dataset analyzed here (31 hypotheses, 35
  experiments) was produced between December 26 and 29, 2026: less than four
  days of operation. The reported patterns should be read as early and
  provisional, not as conclusions of an established long-term research
  program.
- **Single operator, single pipeline.** There is no independent replication of
  any individual verdict by a second system or researcher; the determinism of
  the policy engine removes subjective judgment from the classification step
  but does not replace independent replication.
- **Data provider scope.** Price, volume and dividends come from a single
  commercial retail data provider; macroeconomic series are limited to a fixed
  point-in-time aligned FRED/ALFRED catalog. One concrete case (`AQR-016`) is
  documented where this scope silently limited what a hypothesis could
  actually test.
- **Multiple comparisons across the whole corpus.** The deflated Sharpe
  corrects for trials within each hypothesis's own design space, but the 35
  experiments reported here came out of a broader, informal search over
  candidate papers; this paper does not attempt a corpus-wide multiple
  comparisons correction, only within each hypothesis.
- **The risk in `AQR-032` itself** of compounding researcher degrees of
  freedom, discussed above.

## Future work

Two concrete follow-ups come straight out of this analysis. First, the verdict
of `AQR-032`, once produced, should be published and analyzed on its own
terms whatever the result, consistent with this project's "publish
everything" policy. Second, the pipeline had no way to tell, from the
hypothesis code, a hypothesis that comes from DISCOVER (testing a claim an
existing paper made) from a synthesis-derived one like `AQR-032` (testing a
claim that exists only because this project's accumulated results suggested
it); provenance could only be recovered by reading each hypothesis's
free-text reasoning field. The paper proposes a reserved code namespace
(`SYN-NNN`) for synthesis-derived hypotheses, so that the distinction is
durable and so that it matters specifically if one of those hypotheses is
ever validated, because it would be an original finding of this project, not a
replication attempt.

> **Note added on December 29, 2026:** this suggestion is already implemented
> in AQR's real code. The `SYN-NNN` namespace, with its own numbering
> independent of `AQR-NNN`, is available for any hypothesis the weekly
> interpretive synthesis submits to the pipeline from now on.

## Conclusion

Across the first 35 experiments produced by an autonomous, pre-registered
research pipeline, the placebo test (not the deflated Sharpe, not
walk-forward stability, not direction agreement) is the only check that
reliably separates a plausible generic artifact of the sample period from a
result that might reflect something closer to the mechanism a source paper
actually claims. It is also found that a formally passing absolute test can
hide a failing relative one, that the cleanest statistical pass of the corpus
did not survive a genuinely unseen out-of-sample window, that contrarian
strategies fail in a specific and repeatable way, and that more modeling
complexity has so far correlated with worse results, not better. None of this
is a claim of discovered alpha; it is an early and fully transparent report of
what an LLM-operated autonomous research process's own output looks like when
read honestly, failures included.

## Full experiment table

| Code | DSR | Placebo p | Walk-forward | Trades | Profit factor | Verdict |
|---|---|---|---|---|---|---|
| AQR-001 | 1.00 | 0.541 | 4/4 | — | — | MIXED |
| AQR-002 | 1.00 | 0.172 | 4/4 | — | — | MIXED |
| AQR-003 | 1.00 | 0.064 | 4/4 | — | — | MIXED |
| AQR-004 | 1.00 | 0.288 | 4/4 | — | — | MIXED |
| AQR-005 | 1.00 | 0.192 | 4/4 | — | — | REJECTED |
| AQR-006 (exp. A) | 0.00 | 0.991 | 4/4 | — | — | REJECTED |
| AQR-006 (exp. B) | 1.00 | 0.056 | 4/4 | — | — | MIXED |
| AQR-007 | 1.00 | 0.629 | 4/4 | — | — | MIXED |
| AQR-008 | 1.00 | 0.112 | 4/4 | — | — | MIXED |
| AQR-009 | 1.00 | 0.939 | 4/4 | 209 | 1.79 | MIXED |
| AQR-010 | 1.00 | 0.523 | 4/4 | 186 | 1.27 | MIXED |
| AQR-011 (exp. A) | 1.00 | 0.170 | 4/4 | 1 | — | MIXED |
| AQR-011 (exp. B) | 1.00 | 0.054 | 4/4 | 1 | — | MIXED |
| AQR-012 | 1.00 | 0.253 | 4/4 | 930 | 1.15 | MIXED |
| AQR-013 | 0.00 | 0.996 | 4/4 | 10476 | 0.00 | REJECTED |
| AQR-014 | 1.00 | 0.418 | 4/4 | 22 | 3.92 | MIXED |
| AQR-015 | 1.00 | 0.786 | 4/4 | 57 | 5.29 | MIXED |
| AQR-016 (exp. 18) | — | — | — | — | — | technical failure |
| AQR-016 (exp. 19) | 0.00 | 0.999 | 4/4 | 4857 | 0.97 | REJECTED |
| AQR-017 | 0.00 | 0.331 | 4/4 | 10205 | 0.00 | REJECTED |
| AQR-018 (exp. 21) | 1.00 | 0.000 | 4/4 | 26 | 238.07 | VALIDATED* |
| AQR-018 (exp. 23) | 0.00 | 0.000 | 1/4 | 26 | 0.37 | REJECTED |
| AQR-019 | 0.00 | 0.000 | 4/4 | 54939 | 0.17 | REJECTED |
| AQR-020 | 1.00 | 0.414 | 4/4 | 201 | 1.73 | MIXED |
| AQR-021 | 1.00 | 0.002 | 4/4 | 7 | 1.98 | VALIDATED† |
| AQR-022 | 1.00 | 1.000 | 4/4 | 12 | — | MIXED |
| AQR-023 | 0.00 | 0.378 | 4/4 | 896 | 0.00 | REJECTED |
| AQR-024 | 0.00 | 0.230 | 4/4 | 60715 | 0.85 | REJECTED |
| AQR-025 | 0.00 | 0.193 | 4/4 | 3161 | 0.84 | REJECTED |
| AQR-026 | 1.00 | 0.308 | 4/4 | 126 | 1.60 | MIXED |
| AQR-027 | — | — | — | — | — | pending |
| AQR-028 | 0.00 | 0.519 | 2/4 | 4629 | 1.02 | REJECTED |
| AQR-029 | 0.00 | 0.472 | 4/4 | 3417 | 0.00 | REJECTED |
| AQR-030 | 0.00 | 0.521 | 4/4 | 987 | 0.82 | REJECTED |
| AQR-031 | 1.00 | 0.4705 | 4/4 | 1000 | 2.20 | MIXED |

\* Tests an absolute claim only; it does not validate the hypothesis as stated (see the corresponding section above).
† Based on 7 trades, below the pipeline's own minimum of 30; it did not hold on later out-of-sample data.

## References

- Bailey, D. H. and López de Prado, M. (2014). *The deflated Sharpe ratio: correcting for selection bias, backtest overfitting, and non-normality.* The Journal of Portfolio Management, 40(5):94–107.
- Harvey, C. R., Liu, Y. and Zhu, H. (2016). *…and the cross-section of expected returns.* The Review of Financial Studies, 29(1):5–68.
- McLean, R. D. and Pontiff, J. (2016). *Does academic research destroy stock return predictability?* The Journal of Finance, 71(1):5–32.
- White, H. (2000). *A reality check for data snooping.* Econometrica, 68(5):1097–1126.
