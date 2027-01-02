import { GLOSSARY } from "@/lib/content/glosario";

export const metadata = {
  title: "Glossary — Alfia",
  description: "Investing and trading terms in plain language.",
};

export default function GlosarioPage() {
  return (
    <div>
      <h1 className="font-display text-2xl font-semibold text-text">Glossary</h1>
      <p className="mt-2 text-sm text-text-muted">
        Terms you will see across Alfia, explained without unnecessary jargon.
      </p>
      <dl className="mt-8 divide-y divide-border">
        {GLOSSARY.map((item) => (
          <div key={item.term} className="p-5">
            <dt className="font-display font-medium text-text">{item.term}</dt>
            <dd className="mt-1.5 text-sm leading-relaxed text-text-muted">
              {item.definition}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
