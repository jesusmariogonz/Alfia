import { createHash, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Daily bullish/bearish poll, open to visitors without an account. Each vote is
 * an empty file in a private Storage bucket, `v2/<day>/<choice>/<voter>`, so no
 * table or migration is needed. The voter is the account, or a random cookie.
 */
const BUCKET = "polls";
const COOKIE = "alfia_voter";
const CHOICES = ["bullish", "bearish"] as const;
type Choice = (typeof CHOICES)[number];

async function voterOf(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const cookie = request.cookies.get(COOKIE)?.value;
  const fresh = !user && !cookie;
  const raw = user?.id ?? cookie ?? randomUUID();
  return { id: createHash("sha256").update(raw).digest("hex").slice(0, 32), cookie: fresh ? raw : null };
}

const today = () => `v2/${new Date().toISOString().slice(0, 10)}`;

async function tally(id: string) {
  const storage = createAdminClient().storage.from(BUCKET);
  const day = today();
  const [bullish, bearish] = await Promise.all(
    CHOICES.map(async (choice) => {
      const { data } = await storage.list(`${day}/${choice}`, { limit: 1000 });
      return (data ?? []).filter((f) => !f.name.startsWith("."));
    }),
  );
  const mine: Choice | null = bullish.some((f) => f.name === id) ? "bullish" : bearish.some((f) => f.name === id) ? "bearish" : null;
  return { vote: mine, bullish: bullish.length, bearish: bearish.length };
}

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest) {
  const { id } = await voterOf(request);
  return NextResponse.json(await tally(id), { headers });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const vote: Choice | null | undefined = body?.vote;
  if (vote !== null && !CHOICES.includes(vote as Choice)) {
    return NextResponse.json({ error: "Invalid vote." }, { status: 400 });
  }

  const { id, cookie } = await voterOf(request);
  const admin = createAdminClient();
  // Idempotent: an "already exists" error is ignored.
  await admin.storage.createBucket(BUCKET, { public: false });
  const storage = admin.storage.from(BUCKET);
  const day = today();
  await storage.remove(CHOICES.filter((c) => c !== vote).map((c) => `${day}/${c}/${id}`));
  if (vote) {
    const { error } = await storage.upload(`${day}/${vote}/${id}`, vote, { contentType: "text/plain", upsert: true });
    if (error) {
      console.error("poll vote", error.message);
      return NextResponse.json({ error: "The vote could not be saved." }, { status: 500 });
    }
  }

  const response = NextResponse.json(await tally(id), { headers });
  if (cookie) response.cookies.set(COOKIE, cookie, { httpOnly: true, sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 * 365, path: "/" });
  return response;
}
