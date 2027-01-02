"use client";

import { useEffect, useRef, useState } from "react";
import { SmartChart } from "@/components/scan/smart-chart";

/** Reads the intraday candles only once the section is about to be seen. */
export function LazySmart({ symbols }: { symbols: { symbol: string; name: string }[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setSeen(true);
    }, { rootMargin: "400px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return <div ref={box} className="smart">{seen ? <SmartChart symbols={symbols} /> : <p className="sub">Reading the candles…</p>}</div>;
}
