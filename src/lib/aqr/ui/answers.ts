/* Builds the "Ask the lab" answers from stored records only. */

import type { Question, Answer } from "@/components/aqr/ask-lab";
import type { Lab } from "./data";
import { bestDocumented, countByStatus, criteriaOf, dsrOf, dsrText, dsrWasOverstated, type Research } from "./model";
import { date, num, pct, plural, signed } from "./format";

const ref = (r: Research, note: string) => ({ code: r.code, title: r.name, note, href: `/research/lab/${encodeURIComponent(r.code)}` });

export function buildAnswers(lab: Lab): { questions: Question[]; rejected: { code: string; name: string; answer: Answer }[] } {
  const { research, decisions, evaluations } = lab;
  const counts = countByStatus(research);
  const measured = research.filter((r) => r.metrics);
  const positive = measured
    .filter((r) => r.status === "validated" || r.status === "mixed")
    .sort((a, b) => (dsrOf(b.metrics) ?? -1) - (dsrOf(a.metrics) ?? -1));
  const best = bestDocumented(research);
  const overstated = research.filter((r) => r.status === "validated" && dsrWasOverstated(r.metrics)).length;
  const beating = measured
    .filter((r) => (r.metrics?.referencia?.exceso_sharpe ?? 0) > 0)
    .sort((a, b) => b.metrics!.referencia!.exceso_sharpe! - a.metrics!.referencia!.exceso_sharpe!);
  const risky = [...positive]
    .filter((r) => typeof r.metrics?.max_drawdown === "number")
    .sort((a, b) => a.metrics!.max_drawdown! - b.metrics!.max_drawdown!);
  const flagged = measured.filter((r) => r.flags.length && r.status !== "rejected");
  const flaggedRejected = measured.filter((r) => r.flags.length && r.status === "rejected").length;
  const queued = research.filter((r) => r.status === "pending" || r.status === "failed");
  const next = decisions[0];

  const questions: Question[] = [
    {
      id: "found",
      ask: "What has the lab found?",
      answer: {
        text: `${plural(measured.length, "hypothesis", "hypotheses")} measured: ${counts.validated} validated, ${counts.mixed} mixed, ${counts.rejected} rejected, ${counts.inconclusive} inconclusive.${
          overstated ? `\n${overstated} of the validated ones passed on an earlier, overstated deflated Sharpe and would not clear 0.80 today.` : ""
        }${
          positive.length ? "\nThe strongest ones are below. Mixed results are leads, not validated edges." : "\nNothing has passed or partly passed yet."
        }`,
        refs: positive.slice(0, 5).map((r) => ref(r, `${r.status} · deflated Sharpe ${dsrText(r.metrics)}`)),
      },
    },
    {
      id: "best",
      ask: "What is the most promising experiment?",
      answer: best
        ? {
            text: `By deflated Sharpe, ${best.code} (${best.status}${best.passedProfile ? `, ${best.passedProfile.toLowerCase()} profile` : ""}): Sharpe ${num(best.metrics!.sharpe_sin_ajustar)}, deflated ${dsrText(best.metrics)}, excess over buy and hold ${signed(best.metrics!.referencia?.exceso_sharpe)}. This is a backtest, not a track record.`,
            refs: [ref(best, date(best.resultDate))],
          }
        : { text: "None yet: no result has been validated or come out mixed.", refs: [] },
    },
    {
      id: "beat",
      ask: "Which strategies beat the benchmark?",
      answer: {
        text: beating.length
          ? `${beating.length} had a higher Sharpe than buying and holding the same assets in the backtest. Only the ones marked validated also passed the overfitting and placebo tests.`
          : "None of the measured strategies had a higher Sharpe than buying and holding the same assets.",
        refs: beating.slice(0, 8).map((r) => ref(r, `${r.status} · excess Sharpe ${signed(r.metrics!.referencia!.exceso_sharpe)}`)),
      },
    },
    {
      id: "risk",
      ask: "Which has the highest risk?",
      answer: risky.length
        ? {
            text: `Among validated and mixed results, ${risky[0].code} had the deepest fall: ${pct(risky[0].metrics!.max_drawdown)} from its peak.`,
            refs: risky.slice(0, 5).map((r) => ref(r, `max drawdown ${pct(r.metrics!.max_drawdown)} · volatility ${pct(r.metrics!.vol_anualizada)}`)),
          }
        : { text: "There is no validated or mixed result to rank yet.", refs: [] },
    },
    {
      id: "overfit",
      ask: "Which experiments show signs of overfitting?",
      answer: {
        text: `Rules used: a Sharpe above 0.5 with deflated Sharpe below 0.80, placebo p-value above 0.20, under half of walk-forward blocks in the expected direction, or a failed look-ahead test.\n${
          flagged.length ? `${flagged.length} results that are not rejected show at least one.` : "No result outside the rejected ones shows any."
        }${flaggedRejected ? ` ${flaggedRejected} rejected ones do too.` : ""}`,
        refs: flagged.slice(0, 8).map((r) => ref(r, r.flags.map((f) => f.label).join("; "))),
      },
    },
    {
      id: "next",
      ask: "What should we investigate next?",
      answer: {
        text: [
          next ? `The engine's latest decision (${date(next.created_at)}), as it wrote it:\n${next.siguiente_paso}\n${next.razon}` : "The engine has not recorded a next-step decision yet.",
          queued.length ? `${queued.length} registered hypotheses still have no result; these are already in the queue.` : "",
        ].filter(Boolean).join("\n\n"),
        refs: queued.slice(0, 5).map((r) => ref(r, r.status)),
      },
    },
  ];

  const rejected = research
    .filter((r) => r.status === "rejected")
    .map((r) => {
      const evaluation = evaluations.find((e) => e.backtest_result_id === r.resultId);
      const failed = evaluation && r.metrics ? criteriaOf(r.metrics, evaluation.parametros).filter((c) => c.pass === false && c.decisive) : [];
      const text = failed.length
        ? `${r.code} was rejected against the ${evaluation!.perfil.toLowerCase()} profile. Not met:\n${failed.map((c) => `• ${c.label}: ${c.value} (needs ${c.threshold})`).join("\n")}`
        : r.reason
          ? `${r.code} was rejected. Engine record, as written:\n${r.reason}`
          : `${r.code} is marked rejected, but no criteria were recorded for it.`;
      return { code: r.code, name: r.name, answer: { text, refs: [ref(r, "open the evidence")] } };
    });

  return { questions, rejected };
}
