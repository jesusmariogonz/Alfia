# Autonomous Quantum Research: interface

## Audit (before the redesign)

- **Engine** (`src/lib/aqr/engine/`): discovery, hypothesis, design, backtest (Modal), placebo,
  policy evaluation, out-of-sample confirmation, model training and paper trading. Untouched.
- **Data** (`src/lib/aqr/db.js`): Postgres tables `aqr_*`, reached with `AQR_DATABASE_URL`. The
  Supabase table `research_experiments` is a synced research library.
- **Writes**: only `/api/aqr/control` and `/api/aqr/ciclo`, protected by `AQR_CONTROL_SECRET`.
- **Previous UI**: a list of links plus one long table per entity, no visual pipeline, no charts of
  the stored daily returns, mixed Spanish and English.

## Structure

| Level | Routes |
|---|---|
| Executive | `/research` |
| Research | `/research/lab`, `/research/lab/[code]`, `/research/strategies`, `/research/performance`, `/research/intelligence` |
| Technical | `/research/technical` and the existing tools (control, models, sources, knowledge, papers, decision log, paper trading, weekly summary) |

`/research/hipotesis` and `/research/experimentos` redirect to `/research/lab`, which covers both.

## Code

- `src/lib/aqr/ui/`: view model (`model.ts`), cached reads (`data.ts`), daily series (`series.ts`),
  client-safe statistics (`stats.ts`), metric definitions (`glossary.ts`), answers (`answers.ts`).
- `src/components/aqr/`: shell, badges, pipeline, KPI and research cards, metric grid, explorers,
  charts. Palette and tokens are scoped under `.aqr` in `globals.css`.

Rules the UI follows:

- Read-only over the engine. No thresholds, metrics or verdicts are changed. The criteria
  checklist restates the thresholds stored with each policy evaluation.
- A figure the engine did not record is shown as missing (for example, per-trade win rate).
- Backtests are always labelled as simulated and kept apart from demo-account tracking.
- Text submitted privately (sources whose licence starts with `Buzón`, and notes quoting them) is
  never shown.
- Session logs, compute jobs, attempts and spend are loaded only for the owner.

## Limitations

- Before 2026-12-31 the engine fed an annualized Sharpe into `dsr`, which saturated at 1. The UI
  never ranks by that value: it uses `dsr_v2`, or the engine's approximation for older runs, and
  flags verdicts that depended on it. Stored verdicts are unchanged.
- Older rows store their JSON encoded twice. `ui/json.ts` decodes it for display; the engine still
  reads those rows as text.
- Names, descriptions, reasons and decisions are stored in Spanish by the engine and shown as stored.
- Daily return series exist only for newer backtests; older ones have figures but no curves.
- "Ask the lab" answers a fixed set of questions from the records. The site chat is not connected
  to AQR data.

## Preparing for SaaS users

The UI reads through `ui/data.ts`, and owner checks go through `isOwner`. Saved views,
preferences, per-user activity and roles would need new tables keyed by user id with RLS, plus a
role check replacing `isOwner`. None of that is built; no auth or billing was changed.

## Re-checking validated strategies

Control Center → "Re-check validated strategies". The preview writes nothing. Applying adds a policy
evaluation and updates `aqr_hypotheses.estado`; the original backtest classification and earlier
evaluations are kept. Logic: `engine/reevaluarValidadas.js`.

## Discovery engine (v2)

- **Sections:** Command Center (`/research`), Discovery, Research Map, Evidence Library, Experiments, Validation, Learning, Strategy Vault, Technical.
- **Evidence tiers** (`src/lib/aqr/ui/tiers.ts`): promising, statistically defensible, robust out of sample, portfolio consideration. Fixed rules on stored data; recorded verdicts are never rewritten.
- **Discovery Score** (`engine/discoveryScore.js`): HYPOTHESIZE returns seven 0–100 dimensions and an evidence card in the same call; the weighted total only orders research. Older hypotheses are not scored after the fact.
- **Research map, capacity split and failure lessons** (`engine/researchMap.js`) are computed on read and passed to DECIDE.
- **Pre-screening** (`engine/precheck.js`): skips a backtest only for too short a sample or a design identical to one already measured.
- **From stored daily returns** (`engine/sobreajuste.js`): lab-level probability of backtest overfitting (CSCV), bootstrap Sharpe range, calm/turbulent stability.
- **Not available:** order book, option chains, analyst estimates, capacity, per-strategy PBO, automatic replication search.
- **Table:** `aqr_hypothesis_cards` (migration 0022) is also created on first write.

## Fuentes de datos añadidas

- **COT (CFTC):** 14 series `COT_*` dentro de `series_macro`; un reporte se usa desde el lunes posterior (más tarde si hubo cierre del gobierno).
- **Fundamentales (SEC EDGAR):** `fundamentales` en el diseño; solo acciones del S&P 1500, desde el día hábil posterior a cada presentación.
- El cómputo vive en `compute/modal` de jesus-site (`cot_data.py`, `fundamentales.py`): **Modal se despliega antes que Alfia**.
