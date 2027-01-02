# Do the Chart Scan patterns beat random entries? (hourly candles)

Protocol written and committed **before** running the test. Script: `scripts/chart-scan-study.mjs`.

## Question
Do the five patterns of Chart Scan, each in both directions (10 tests), do better than random
entries after costs, on hourly candles?

## Data
Yahoo Finance hourly candles (`range=730d`: Feb 2024 to Dec 2026 for stocks and ETFs, Jan 2025 to
Jan 2027 for crypto), the assets of `src/lib/market-data/universe.ts`.
Stocks and ETFs: regular session. Crypto: sessions are UTC days.

## Rules (the code behind the chart, with no parameter changed)
- Detection: `detect()` in `src/lib/scan/patterns.ts`, using only closed candles.
- Entry at the next open; stop at the pattern's level (at least 1 ATR); target 2R; exit after 24
  candles or at the session close. A candle touching both stop and target counts as the stop.
- Costs per round trip: ETFs 0.01%, stocks 0.03%, crypto 0.15%.
- Baseline per trade: 40 random entries in the same asset, at the same time of day, with the same
  direction and stop distance in ATR. Excess = trade result − average of its baseline.

## Decision rule
A pattern and direction **works** only if all four hold:
1. at least 200 trades;
2. average result after costs above 0R;
3. average excess over random above 0 with t > 2.58 (one-sided 0.005, i.e. 0.05 split across the
   10 tests), with standard errors clustered by calendar week across all assets;
4. average excess above 0 in both halves of the period.

It is **worse than random** if t < −2.58. Otherwise: **no evidence**.
Nothing is tuned after seeing results, and all 10 rows are reported.

## Known limits
- The chart shows 5 and 15 minute candles; this tests the same ideas on hourly ones.
- The assets were picked by hand and are large today, which flatters long trades (the random
  baseline shares that bias).
- Yahoo is an unofficial source, and its hourly crypto volume is patchy.
- The chart's 60-day figures, which overlap the end of this period, had been seen before.

## Result (run 2027-01-02, after the protocol was committed in c0df423)

**None of the 10 works.** All are "no evidence", and all lose on average after costs. 11,886 trades; halves split on 2025-07-21.

| Pattern | Direction | Trades | Winners | Average | Random | Excess | t | 1st half | 2nd half | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| sweep | up | 2308 | 45% | -0.070 | -0.099 | +0.029 | +1.00 | +0.074 | -0.003 | no evidence |
| sweep | down | 2506 | 41% | -0.108 | -0.086 | -0.023 | -0.97 | -0.020 | -0.025 | no evidence |
| squeeze | up | 478 | 47% | -0.037 | -0.067 | +0.030 | +0.66 | +0.016 | +0.038 | no evidence |
| squeeze | down | 430 | 42% | -0.049 | -0.057 | +0.008 | +0.16 | +0.016 | +0.002 | no evidence |
| volume | up | 1143 | 40% | -0.095 | -0.168 | +0.073 | +1.44 | +0.144 | +0.035 | no evidence |
| volume | down | 1075 | 40% | -0.090 | -0.121 | +0.032 | +0.79 | -0.059 | +0.076 | no evidence |
| fib | up | 1093 | 46% | -0.032 | -0.066 | +0.034 | +1.20 | +0.021 | +0.046 | no evidence |
| fib | down | 978 | 45% | -0.028 | -0.072 | +0.044 | +1.15 | -0.032 | +0.100 | no evidence |
| level | up | 1002 | 44% | -0.079 | -0.084 | +0.004 | +0.12 | -0.003 | +0.010 | no evidence |
| level | down | 873 | 43% | -0.055 | -0.073 | +0.019 | +0.47 | +0.001 | +0.030 | no evidence |
