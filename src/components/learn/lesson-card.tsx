import Link from "next/link";
import type { Lesson } from "@/lib/content/lessons";

export function LessonCard({ lesson, featured = false }: { lesson: Lesson; featured?: boolean }) {
  return (
    <Link
      href={`/aprende/tutoriales/${lesson.slug}`}
      className={`block h-full rounded-xl border bg-surface transition-colors hover:border-green-bright/60 ${featured ? "border-green-bright/40 p-6" : "border-border p-4"}`}
    >
      <p className="font-data text-xs text-text-muted">
        {featured ? "Latest lesson · " : ""}#{lesson.number} · {lesson.track} · {lesson.minutes} min
      </p>
      <p className={`mt-2 font-display font-medium text-text ${featured ? "text-xl" : ""}`}>{lesson.title}</p>
      <p className="mt-1.5 text-sm leading-relaxed text-text-muted">{lesson.summary}</p>
    </Link>
  );
}
