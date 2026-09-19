export type Status = "up" | "down" | "nodata";

const CONFIG: Record<Status, { label: string; color: string }> = {
  up: { label: "Online", color: "var(--good)" },
  down: { label: "Fora do ar", color: "var(--critical)" },
  nodata: { label: "Sem dados", color: "var(--muted)" },
};

/** Status sempre com ícone + rótulo: a cor nunca carrega o significado sozinha. */
export function StatusBadge({ status }: { status: Status }) {
  const { label, color } = CONFIG[status];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-2 text-xs font-medium text-ink-2"
      style={{ background: `color-mix(in srgb, ${color} 16%, transparent)` }}
    >
      <StatusIcon status={status} />
      {label}
    </span>
  );
}

export function StatusIcon({ status, size = 12 }: { status: Status; size?: number }) {
  const { color } = CONFIG[status];
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <circle cx="6" cy="6" r="6" fill={color} />
      {status === "up" && (
        <path d="M3.4 6.2l1.7 1.7 3.5-3.6" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {status === "down" && (
        <path d="M4 4l4 4M8 4L4 8" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
      )}
      {status === "nodata" && <path d="M3.6 6h4.8" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />}
    </svg>
  );
}
