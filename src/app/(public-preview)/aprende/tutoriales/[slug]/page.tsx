import { notFound } from "next/navigation";
import Link from "next/link";
import { LessonDiagram } from "@/components/learn/diagrams";
import { getLessons } from "@/lib/content/lessons";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const lesson = (await getLessons()).find((l) => l.slug === slug);
  return { title: lesson ? `${lesson.title} — Alfia` : "Lesson — Alfia", description: lesson?.summary };
}

const LABELS = ["Example", "Watch out", "Question", "Answer"] as const;

/** Splits a lesson's paragraphs into plain text and the labelled blocks of the card. */
function blocks(content: string[]) {
  const text: string[] = [];
  const labelled: Partial<Record<(typeof LABELS)[number], string>> = {};
  for (const paragraph of content) {
    const label = LABELS.find((l) => paragraph.startsWith(`${l}: `));
    if (label) labelled[label] = paragraph.slice(label.length + 2);
    else text.push(paragraph);
  }
  return { text, ...labelled };
}

export default async function LessonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const lessons = await getLessons();
  const i = lessons.findIndex((l) => l.slug === slug);
  if (i === -1) notFound();
  const lesson = lessons[i];
  const { text, Example, "Watch out": watchOut, Question, Answer } = blocks(lesson.content);
  const previous = lessons[i - 1];
  const next = lessons[i + 1];

  return (
    <article className="max-w-2xl">
      <Link href="/aprende" className="text-sm text-text-muted hover:text-text">← All lessons</Link>
      <p className="mt-4 font-data text-xs text-text-muted">
        #{lesson.number} · {lesson.track} · {lesson.minutes} min
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">{lesson.title}</h1>
      <p className="mt-4 border-l-2 border-green-bright pl-4 text-base leading-relaxed text-text">{lesson.summary}</p>

      <div className="mt-6 flex flex-col gap-4">
        {text.map((paragraph, k) => (
          <p key={k} className="text-sm leading-relaxed text-text">{paragraph}</p>
        ))}
      </div>

      <LessonDiagram slug={slug} />

      {Example && (
        <div className="mt-6 rounded-xl border border-border bg-surface p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-green-bright">Example</h2>
          <p className="mt-2 text-sm leading-relaxed text-text">{Example}</p>
        </div>
      )}
      {watchOut && (
        <div className="mt-4 rounded-xl border border-gold/30 bg-gold/10 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-gold">Watch out</h2>
          <p className="mt-2 text-sm leading-relaxed text-text">{watchOut}</p>
        </div>
      )}
      {Question && Answer && (
        <div className="mt-4 rounded-xl border border-border bg-surface p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-text-muted">Check yourself</h2>
          <p className="mt-2 text-sm leading-relaxed text-text">{Question}</p>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm text-green-bright">Show answer</summary>
            <p className="mt-2 text-sm leading-relaxed text-text">{Answer}</p>
          </details>
        </div>
      )}

      <nav className="mt-10 flex justify-between gap-4 border-t border-border pt-4 text-sm">
        {previous ? <Link href={`/aprende/tutoriales/${previous.slug}`} className="text-text-muted hover:text-text">← {previous.title}</Link> : <span />}
        {next && <Link href={`/aprende/tutoriales/${next.slug}`} className="text-right text-text-muted hover:text-text">{next.title} →</Link>}
      </nav>
    </article>
  );
}
