"use client";

import Link from "next/link";
import { useState } from "react";

export type Answer = { text: string; refs: { code: string; title: string; note: string; href: string }[] };
export type Question = { id: string; ask: string; answer: Answer };

/** Preset questions answered from the lab's records, each with its sources. No
 *  language model writes these, so no figure can be made up. */
export function AskLab({ questions, rejected }: { questions: Question[]; rejected: { code: string; name: string; answer: Answer }[] }) {
  const [active, setActive] = useState<string | null>(null);
  const [code, setCode] = useState(rejected[0]?.code ?? "");
  const why = rejected.find((r) => r.code === code);
  const answer = active === "why" ? why?.answer : questions.find((q) => q.id === active)?.answer;
  const chip = (id: string) => `min-h-9 rounded-full border px-3.5 text-left text-xs ${active === id ? "border-primary bg-primary/20 text-text" : "border-border text-text-muted hover:text-text"}`;

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {questions.map((q) => (
          <button key={q.id} type="button" aria-pressed={active === q.id} onClick={() => setActive(q.id)} className={chip(q.id)}>
            {q.ask}
          </button>
        ))}
        {rejected.length > 0 && (
          <button type="button" aria-pressed={active === "why"} onClick={() => setActive("why")} className={chip("why")}>
            Why was a hypothesis rejected?
          </button>
        )}
      </div>

      {active === "why" && (
        <label className="mt-4 flex flex-wrap items-center gap-2 text-xs text-text-muted">
          Hypothesis
          <select value={code} onChange={(e) => setCode(e.target.value)} className="min-h-9 min-w-0 max-w-full flex-1 rounded-lg border border-border bg-surface px-2.5 text-text sm:max-w-lg">
            {rejected.map((r) => (
              <option key={r.code} value={r.code}>
                {r.code} · {r.name.slice(0, 70)}
              </option>
            ))}
          </select>
        </label>
      )}

      <div aria-live="polite">
        {answer && (
          <div key={`${active}-${code}`} className="aqr-enter mt-4 rounded-xl border border-primary/40 bg-bg/60 p-4">
            <p className="whitespace-pre-line text-sm leading-relaxed text-text">{answer.text}</p>
            {answer.refs.length > 0 && (
              <ul className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
                {answer.refs.map((ref) => (
                  <li key={ref.code}>
                    <Link href={ref.href} className="flex flex-wrap items-baseline gap-2 rounded-md px-2 py-1 text-xs hover:bg-primary/10">
                      <span className="font-data text-green-bright">{ref.code}</span>
                      <span className="min-w-0 flex-1 truncate text-text">{ref.title}</span>
                      <span className="text-text-muted">{ref.note}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
