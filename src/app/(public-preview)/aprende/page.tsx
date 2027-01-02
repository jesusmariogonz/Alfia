import Link from "next/link";
import { LessonCard } from "@/components/learn/lesson-card";
import { getLessons } from "@/lib/content/lessons";
import { TRACKS, TUTORIAL_TOPICS } from "@/lib/content/tutorial-topics";

export const metadata = {
  title: "Learn — Alfia",
  description: "One short lesson every weekday on investing, risk and testing ideas, plus a glossary.",
};

export default async function LearnPage() {
  const lessons = await getLessons();
  const latest = lessons.at(-1);

  return (
    <div>
      <h1 className="font-display text-3xl font-semibold tracking-tight text-text">Learn</h1>
      <p className="mt-3 max-w-2xl text-text-muted">
        One short lesson every weekday: an idea, an example, a common mistake and a question to check yourself. {lessons.length} so far. Educational content, not financial advice.
      </p>
      <p className="mt-2 text-sm">
        <Link href="/aprende/glosario" className="text-green-bright hover:underline">Glossary: the terms used across Alfia →</Link>
      </p>

      {latest && (
        <div className="mt-8">
          <LessonCard lesson={latest} featured />
        </div>
      )}

      {TRACKS.map((track) => {
        const done = lessons.filter((l) => l.track === track);
        if (done.length === 0) return null;
        const total = TUTORIAL_TOPICS.filter((t) => t.track === track).length;
        return (
          <section key={track} className="mt-10">
            <h2 className="font-display text-lg font-medium text-text">
              {track} <span className="font-data text-xs text-text-muted">{done.length} of {total}</span>
            </h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {done.map((lesson) => (
                <li key={lesson.slug}>
                  <LessonCard lesson={lesson} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
