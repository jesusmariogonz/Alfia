import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function PositionLocked() {
  return (
    <div className="py-5 md:pr-6">
      <div className="flex items-center gap-2">
        <p className="text-sm font-medium text-text">Open position</p>
        <Badge tone="gold">Basic or Pro</Badge>
      </div>
      <p className="mt-1 text-xs text-text-muted">
        Recording what you have invested and tracking it in My Portfolio is a paid plan feature.
      </p>
      <Link href="/creditos" className="mt-3 inline-block">
        <Button variant="secondary">See plans</Button>
      </Link>
    </div>
  );
}
