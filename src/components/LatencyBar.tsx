import { fmtMs } from "@/lib/format";

interface Props {
  dns: number | null;
  tcp: number | null;
  tls: number | null;
  ttfb: number | null;
}

const PHASES = [
  { key: "dns", label: "DNS", color: "var(--series-1)", hint: "resolução do nome" },
  { key: "tcp", label: "TCP", color: "var(--series-2)", hint: "handshake TCP (1 RTT)" },
  { key: "tls", label: "TLS", color: "var(--series-3)", hint: "handshake TLS" },
  { key: "ttfb", label: "TTFB", color: "var(--series-4)", hint: "espera até o 1º byte da resposta" },
] as const;

/** Onde o tempo da requisição foi gasto, fase a fase. Legenda com valores sempre visível. */
export function LatencyBar(values: Props) {
  const total = PHASES.reduce((sum, p) => sum + (values[p.key] ?? 0), 0);
  if (total <= 0) return null;

  return (
    <div>
      <div className="flex h-2 gap-[2px]" role="img" aria-label="Tempo por fase da requisição">
        {PHASES.map((p) => {
          const v = values[p.key];
          if (v == null || v <= 0) return null;
          return (
            <div
              key={p.key}
              className="min-w-[3px] first:rounded-l-[4px] last:rounded-r-[4px]"
              style={{ flexGrow: v, background: p.color }}
              title={`${p.label}: ${fmtMs(v)} (${p.hint})`}
            />
          );
        })}
      </div>
      <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-ink-2">
        {PHASES.map((p) => (
          <li key={p.key} className="flex items-center gap-1.5 whitespace-nowrap" title={p.hint}>
            <span className="size-2 shrink-0 rounded-[2px]" style={{ background: p.color }} aria-hidden="true" />
            <span>{p.label}</span>
            <span className="font-mono text-ink">{fmtMs(values[p.key])}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
