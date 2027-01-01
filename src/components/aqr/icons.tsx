const paths = {
  overview: "M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6v-9h-6v9Zm0-16v5h6V4h-6Z",
  lab: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3M7.5 15h9",
  strategies: "M12 3 3 8l9 5 9-5-9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5",
  performance: "M4 4v16h16M7 15l4-5 3 3 5-7",
  intelligence: "M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.4 1 2.5h6c0-1.100.3-1.800 1-2.500A6 6 0 0 0 12 3ZM9.500 19h5M10.500 22h3",
  technical: "M8 9l-4 3 4 3m8-6 4 3-4 3M14 5l-4 14",
  map: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Zm0 0v14m6-12v14",
  evidence: "M5 4h10l4 4v12H5V4Zm10 0v4h4M8 12h8M8 16h8",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 2-4-4",
  back: "M15 6l-6 6 6 6",
  check: "M5 12.500 10 17l9-10",
  cross: "M7 7l10 10M17 7 7 17",
  dash: "M7 12h10",
  alert: "M12 4 2.500 20h19L12 4Zm0 6v4m0 3v.010",
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 18, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={paths[name]} />
    </svg>
  );
}
