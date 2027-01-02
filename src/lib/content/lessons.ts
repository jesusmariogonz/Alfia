import { createClient } from "@/lib/supabase/server";
import type { Tutorial } from "@/types/database";
import { TUTORIAL_TOPICS, type Track } from "./tutorial-topics";

export type Lesson = Tutorial & { number: number; track: Track };

/** Published lessons, oldest first, numbered in that order. */
export async function getLessons(): Promise<Lesson[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("tutorials").select("*").order("published_at", { ascending: true }).returns<Tutorial[]>();
  const tracks = new Map(TUTORIAL_TOPICS.map((t) => [t.slug, t.track]));
  return (data ?? []).map((t, i) => ({ ...t, number: i + 1, track: tracks.get(t.slug) ?? "Foundations" }));
}
