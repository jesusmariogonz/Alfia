import Link from "next/link";
import type { Activity } from "@/lib/aqr/ui/model";
import { date } from "@/lib/aqr/ui/format";
import { detailHref, EmptyState, StatusBadge } from "./ui";

const KIND_DOT = { result: "bg-primary", hypothesis: "bg-accent", decision: "bg-gold" } as const;

export function ActivityFeed({ items }: { items: Activity[] }) {
  if (!items.length) return <EmptyState title="No activity yet">It appears here as the engine runs research cycles.</EmptyState>;
  return (
    <ol className="relative flex flex-col gap-3 border-l border-border pl-4">
      {items.map((a, i) => {
        const body = (
          <>
            <span className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-text">{a.title}</span>
              {a.status && <StatusBadge status={a.status} />}
              <span className="ml-auto text-[11px] text-text-muted">{date(a.at)}</span>
            </span>
            <span className="mt-0.5 line-clamp-2 block text-xs text-text-muted">{a.detail}</span>
          </>
        );
        return (
          <li key={`${a.title}-${a.at}-${i}`} className="relative">
            <span className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-surface ${KIND_DOT[a.kind]}`} aria-hidden />
            {a.code ? (
              <Link href={detailHref(a.code)} className="block rounded-md hover:bg-primary/10">
                {body}
              </Link>
            ) : (
              <div>{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
