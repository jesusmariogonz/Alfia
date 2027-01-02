import { createAdminClient } from "@/lib/supabase/admin";
import type { NewsItem } from "@/types/database";
import { findAsset, mentionsAsset, newsPattern } from "@/lib/market-data/universe";

function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const hours = Math.floor(diffMs / (60 * 60 * 1000));
  if (hours < 1) return "a few minutes ago";
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export async function AssetNews({ symbol, name }: { symbol: string; name: string }) {
  const asset = findAsset(symbol);
  if (!asset) return null;
  const admin = createAdminClient();
  const { data: rows } = await admin
    .from("news_items")
    .select("*")
    .or(`title.ilike.${newsPattern(asset)}${symbol.length >= 3 ? `,title.ilike.%${symbol}%,summary.ilike.%${symbol}%` : ""}`)
    .order("published_at", { ascending: false })
    .limit(50)
    .returns<NewsItem[]>();

  const data = (rows ?? []).filter((n) => mentionsAsset(`${n.title} ${n.summary ?? ""}`, asset)).slice(0, 5);
  if (data.length === 0) return null;

  return (
    <div>
      <h2 className="font-display text-lg font-medium text-text">News about {symbol}</h2>
      <p className="mt-1 text-xs text-text-muted">
        Recent stories mentioning {symbol} or {name}, from our general market feed.
      </p>
      <div className="mt-4 divide-y divide-border">
        {data.map((item) => (
          <a
            key={item.id}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block py-3 transition-colors hover:bg-surface-2"
          >
            <p className="text-sm font-medium text-text">{item.title}</p>
            {item.summary && (
              <p className="mt-1 text-xs leading-relaxed text-text-muted line-clamp-2">
                {item.summary}
              </p>
            )}
            <p className="mt-1 text-xs text-text-muted">
              {item.source} · {relativeTime(item.published_at)}
            </p>
          </a>
        ))}
      </div>
    </div>
  );
}
