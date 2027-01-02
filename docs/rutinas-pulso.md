# Alfia publishing routines

**Everything is written in English**: note text, search keywords, cover prompts and social captions.

## Common rules
- Use `date` to get today's date. Research with WebSearch/WebFetch, primary sources first
  (INEGI, Banxico, SHCP, BLS, BEA, Fed; then Reuters, Bloomberg, CNBC, El Economista, El Financiero).
- Never invent figures, dates, earnings or sources. If something cannot be confirmed, say so.
- Never say "buy" or "sell"; this is educational content. Voice: Alfia, analytical and direct, no filler,
  each data point once. Motto: "What happened. What changed. What matters."
- Never write the cron key or any secret into the repo, notes, logs or messages.

## 1. Publish
`POST https://www.alfia.app/api/cron/pulso-reports`, header `Authorization: Bearer <cron key from the routine>`,
JSON `{"tipo", "periodoInicio", "periodoFin", "contenido", "contenidoEn", "postura"?}`.
`contenidoEn` is **required** and is an exact copy of `contenido` (with `postura` inside it when there is one).
Field names are exact: a different name is silently lost.

Calendar rows are `{"fecha":"YYYY-MM-DD","hora":"optional, e.g. 8:30am ET","evento":"...","claveBusqueda":["2-4 English keywords"]}`.
`claveBusqueda` links a row to the later note that follows it up, so use the words that note would use.
Use `[]` when nothing is confirmed.

### weekly-outlook (period: coming Monday to Sunday)
`resumen, marketRegime` (one scorecard line with arrows: trend/breadth/momentum/volatility/rates/dollar),
`swing, position, longTerm` (one line if nothing new), `queCambio, calendarioEconomico[], calendarioResultados[]`
(`evento`: "Company -- before open / after close"), `fuentesDatos`.
Cover what to watch: Friday's regime, confirmed macro calendar and earnings, established technical levels, known risks. No predictions.

### lo-que-se-espera (period: coming Monday to Sunday)
`bajada` (2-3 sentences), `proyecciones[]` (6-8 calendar rows; state the consensus and the prior figure, or say there is
no reliable consensus; no row without a verifiable date), `conceptoTitulo, conceptoTexto` (150-250 words, new concept
each time), `cierre` (the biggest question or risk), `fuentesDatos`.

### economia-semanal (period: Monday to today, Friday)
`resumen` (2-3 sentences), `panorama` (Mexico vs US), `temasQueMovieron` (3-5 paragraphs with exact figures),
`lecturaPersonal` (interpretation, no repeated figures), `conceptoTitulo, conceptoTexto` (150-250 words),
`ideasClave` (4-5 bullets), `fuentesDatos` (real links).
Mandatory `postura`: `{"pregunta","aFavor","enContra"}`, a question from this week's real tension with two equally
defensible arguments that do not repeat the body.

### weekly-review (period: Monday to today, Friday)
`resumen` ("The Week in 60 Seconds"), `marketRegime, swing, position, longTerm, queCambio, fuentesDatos`.
Cover S&P 500, Nasdaq 100, Russell 2000, Dow, VIX, Fed/rates (2Y/10Y/30Y, DXY), FX, WTI/gold/copper, sector rotation, earnings.

### monthly-review (period: the calendar month that just closed)
`resumen` ("The Month in Review"), `marketRegime, swing, position, longTerm` (thesis tracker: prior thesis, new information,
what changed, evidence, or one line), `queCambio, fuentesDatos`. Structural change only. If a pure index close cannot be
confirmed, use SPY/QQQ/DIA/IWM and say so.

### Daily Market Regime
Publish, then make its social card (section 2) and post it to the networks (section 3).
`POST https://www.alfia.app/api/cron/market-regime`:
`{"queImportoHoy" (2-3 paragraphs), "scorecard":{"trend","breadth","momentum","volatility","rates","usd": {"simbolo":"↑|↓|→","nota"}},
"swing","position","longTerm", "contenidoEn":{"que_importo_hoy","swing","position","long_term","scorecard_notas":{"trend",...,"usd": note}}}`.
`contenidoEn` repeats the same English text.

## 2. Images (every note and the daily regime)
Two generated images, never a bare picture: a 16:9 cover with the title, category and "alfia.app"
baked in, and a newspaper-style social card with key figures. Write `spec.json` in a scratch folder
and run, with `ALFIA_CRON_KEY` exported:

    python3 scripts/portadas_nota.py --out-dir <scratch>/covers < spec.json

```json
{"tipo": "weekly-review", "periodoInicio": "YYYY-MM-DD",
 "titulo": "the note's exact title as shown on alfia.app", "categoria": "Market Pulse",
 "escena": "editorial photo of a real scene about this note; no text, logos or identifiable people",
 "dek": "1-2 lines", "cuerpo": "2-4 short paragraphs, 140-180 words so both columns fill", "tesis": "one short sentence",
 "datos": [{"valor": "-2.2%", "etiqueta": "S&P 500 on the week"}], "otras": []}
```

- `escena` describes a concrete place or object (a trading floor from behind, a port at dawn, coins and a
  calendar), not abstract art.
- `datos`: up to 4 figures that are in the note. Do not invent any to fill the space.
- `otras`: up to 3 related notes, `{"kicker", "titulo", "desc"}`.
- **Open both images** before publishing: title complete and readable, no text cut off. Rerun with
  `--reuse-cover` to redo only the card and the upload.
- The answer has `coverUrl` and `socialUrl`. No key is needed for OpenAI (the network proxy adds it);
  if it fails, the script bakes the title on a fallback photo: report it. A failed image does not undo
  the note.
- Daily regime: `tipo` "daily", `periodoInicio` today, title "Market Regime — <date>" (cover and card are uploaded; the home page looks the cover up by date).

## 3. Facebook and LinkedIn
Export `ALFIA_CRON_KEY=<cron key from the routine>` for the script. It publishes through Alfia, or through
jgonzalez.app while Alfia has no social credentials. HTTP 401 means a key is missing or wrong:
report "social: no key" and do not retry.
Write a caption file (English, 1-3 sentence hook, then the note URL, no invented figures, no private data) and run:
`scripts/publicar-redes.sh <note-url> <image-url> alfia-<YYYY-MM-DD>-<type> <caption-file>`
- The image is always the **social card** (`socialUrl`), not the cover.
- Notes: URL `https://www.alfia.app/notas/<tipo with underscores>/<periodoInicio>`.
- Daily regime: URL `https://www.alfia.app/`, type `daily`.
- One attempt only. Report any channel that failed.

## Report
Briefly: HTTP status, published or not, cover, social.

## App content (briefings, daily report)
These used to call the Anthropic API from GitHub. Now a Claude routine reads the figures, writes the
text and publishes it. Same common rules and `Authorization: Bearer <cron key>` header; no cover, no
social, no repo needed.

1. `GET https://www.alfia.app/api/cron/<route>?...&datos=1` returns the figures.
2. Write in English using only those figures and headlines (verify anything else with a web search).
3. `POST` the text to the same route without query parameters.

| Route | GET | POST body |
|---|---|---|
| `briefing` | `?type=apertura\|intradia\|cierre&datos=1` | `{"type","title","content":[...]}` |
| `deep-report` | `?datos=1` | `{"content":{...}}` |

- **briefing**: `content` is one opening line, then 3-4 numbered points ("1. ...") each starting with a
  symbol and exact figure, then one line on what to watch. `intradia`: publish only if `worthReporting`
  is true. `cierre`: compare against `apertura` (what held, what did not).
- **deep-report** `content`: `hook` (string), `highlights[]`, `themes[]` (3-5 line paragraphs),
  `sectorTake` (string), `lectura[{question,answer}]` (2-3), `swingTake[]`, `longTermTake[]`,
  `calendar[]` (only events named in the headlines or confirmed; `[]` if none), `conclusion` (string,
  says it is educational), `keyIdeas[]`.
- Markets closed (weekend or holiday): publish no briefing and no daily report.

## Learn (one lesson card every weekday night)
Same header. `GET https://www.alfia.app/api/cron/tutorials?datos=1` returns `due`, `slug`, `topic`,
`track`. Stop if `due` is false. Write the card in English and `POST` it to the same route:

```json
{"slug": "...", "title": "...", "summary": "the key idea in one sentence", "minutes": 2,
 "content": ["2-3 short paragraphs", "...", "Example: one worked example with numbers",
             "Watch out: the common mistake", "Question: checks understanding", "Answer: and why"]}
```

- 150-250 words in all, plain language, for someone who has never studied the topic.
- If `diagram` is not null, the page already shows that drawing after your paragraphs: refer to it
  ("in the drawing below") and do not contradict it. Do not repeat its caption.
- Check the arithmetic in the example and the answer. Invented numbers are fine if the text says
  it is an example; never present an invented figure about a real company or market as fact.
- Where it helps, mention where the idea shows up in Alfia (screener, Chart Scan, Quantum Research).
- `PUT` with the same body rewrites a lesson already published.
- When the queue in `src/lib/content/tutorial-topics.ts` has fewer than 5 topics left, say so.
