import type { TargetView } from "@/lib/data";
import { fmtMs, fmtPct } from "@/lib/format";
import { StatusIcon } from "./StatusBadge";
import { statusOf } from "./TargetCard";

const STATUS_LABEL = { up: "Online", down: "Fora do ar", nodata: "Sem dados" } as const;

/** Os mesmos números dos cards em formato de tabela (acessibilidade e leitura rápida). */
export function DataTable({ views }: { views: TargetView[] }) {
  return (
    <details className="group rounded-xl bg-surface ring-1 ring-hairline">
      <summary className="cursor-pointer select-none px-4 py-3 text-sm font-medium text-ink-2 hover:text-ink">
        Ver todos os dados em tabela
      </summary>
      <div className="overflow-x-auto px-4 pb-4">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead>
            <tr className="border-b border-hairline text-xs text-muted">
              {["Alvo", "Status", "Total", "DNS", "TCP", "TLS", "TTFB", "Uptime 24 h", "7 d", "30 d", "Cert."].map(
                (h, i) => (
                  <th key={h} scope="col" className={`py-2 pr-3 font-medium ${i >= 2 ? "text-right" : ""}`}>
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums">
            {views.map((view) => {
              const l = view.latest;
              const status = statusOf(view);
              return (
                <tr key={view.target.id} className="border-b border-hairline last:border-0">
                  <th scope="row" className="py-2 pr-3 text-left font-sans font-medium">
                    {view.target.name}
                    <span className="ml-2 font-mono text-xs font-normal text-muted">{view.target.host}</span>
                  </th>
                  <td className="py-2 pr-3 font-sans">
                    <span className="inline-flex items-center gap-1.5">
                      <StatusIcon status={status} />
                      {STATUS_LABEL[status]}
                    </span>
                  </td>
                  <Num>{fmtMs(l?.total_ms)}</Num>
                  <Num>{fmtMs(l?.dns_ms)}</Num>
                  <Num>{fmtMs(l?.tcp_ms)}</Num>
                  <Num>{fmtMs(l?.tls_ms)}</Num>
                  <Num>{fmtMs(l?.ttfb_ms)}</Num>
                  <Num>{fmtPct(l?.uptime_24h)}</Num>
                  <Num>{fmtPct(l?.uptime_7d)}</Num>
                  <Num>{fmtPct(l?.uptime_30d)}</Num>
                  <Num>{l?.cert_days_left != null ? `${l.cert_days_left} d` : "–"}</Num>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function Num({ children }: { children: React.ReactNode }) {
  return <td className="py-2 pr-3 text-right">{children}</td>;
}
