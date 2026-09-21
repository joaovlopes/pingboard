import { STALE_AFTER_MS, type Dashboard } from "@/lib/data";
import { fmtMs, fmtPct } from "@/lib/format";
import { LiveTime } from "./LiveTime";
import { StatusIcon } from "./StatusBadge";
import { statusOf } from "./TargetCard";

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function Overview({ data }: { data: Dashboard }) {
  const { views, nowMs, lastCheckAt } = data;
  const total = views.length;
  const withData = views.filter((v) => v.latest);
  const down = views.filter((v) => statusOf(v) === "down");
  const online = views.filter((v) => statusOf(v) === "up").length;

  const uptimes = withData.flatMap((v) => (v.latest?.uptime_24h != null ? [v.latest.uptime_24h] : []));
  const avgUptime = uptimes.length ? uptimes.reduce((a, b) => a + b, 0) / uptimes.length : null;
  const medianMs = median(withData.flatMap((v) => (v.latest?.avg_ms_24h != null ? [v.latest.avg_ms_24h] : [])));
  const checkCounts = withData.flatMap((v) => (v.latest?.checks_24h != null ? [v.latest.checks_24h] : []));
  const avgChecks = checkCounts.length ? Math.round(checkCounts.reduce((a, b) => a + b, 0) / checkCounts.length) : 0;
  const nearestCert = views
    .flatMap((v) => (v.latest?.cert_days_left != null ? [{ name: v.target.name, days: v.latest.cert_days_left }] : []))
    .sort((a, b) => a.days - b.days)[0];

  const staleMs = lastCheckAt ? nowMs - Date.parse(lastCheckAt) : Infinity;
  const stale = data.mode === "live" && staleMs > STALE_AFTER_MS;

  const headline =
    withData.length === 0
      ? "Aguardando as primeiras coletas"
      : down.length === 0
        ? "Todos os alvos operacionais"
        : `${down.length} de ${total} ${down.length === 1 ? "alvo com falha" : "alvos com falha"}`;

  return (
    <section aria-labelledby="visao-geral" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-xl bg-surface px-4 py-3 ring-1 ring-hairline">
        <h2 id="visao-geral" className="flex items-center gap-2.5 text-lg font-semibold">
          <StatusIcon status={withData.length === 0 ? "nodata" : down.length ? "down" : "up"} size={18} />
          {headline}
          {down.length > 0 && (
            <span className="text-sm font-normal text-ink-2">: {down.map((v) => v.target.name).join(", ")}</span>
          )}
        </h2>
        <p className="text-sm text-ink-2">
          {lastCheckAt ? (
            <>
              Última coleta <LiveTime iso={lastCheckAt} initialNowMs={nowMs} />
            </>
          ) : (
            "Sem coletas ainda"
          )}
          <span className="text-muted"> · uma rodada a cada ~2 a 3 h</span>
        </p>
      </div>

      {stale && lastCheckAt && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm ring-1 ring-hairline"
          style={{ background: "color-mix(in srgb, var(--warn) 12%, transparent)" }}
        >
          <svg width="16" height="16" viewBox="0 0 12 12" className="mt-0.5 shrink-0" aria-hidden="true">
            <path d="M6 1l5.5 10h-11z" fill="var(--warn)" />
            <path d="M6 4.6v3M6 9v.01" stroke="#0d0d0d" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
          <p className="text-ink-2">
            <strong className="font-semibold text-ink">Coletor sem dados recentes.</strong> A última coleta foi{" "}
            <LiveTime iso={lastCheckAt} initialNowMs={nowMs} />. O normal é uma rodada a cada 2 a 3 horas, então este
            aviso só aparece depois de 8 h. Se persistir, confira a aba Actions do repositório. Os números abaixo podem
            estar desatualizados.
          </p>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="rounded-xl bg-surface p-5 ring-1 ring-hairline sm:col-span-2 lg:col-span-1">
          <p className="text-sm text-ink-2">Disponibilidade nas últimas 24 h</p>
          <p className="mt-1 text-5xl font-semibold tracking-tight sm:text-6xl">{fmtPct(avgUptime)}</p>
          <p className="mt-1 text-xs text-muted">
            média de {withData.length} alvos{avgChecks > 0 ? ` · ~${avgChecks} coletas por alvo` : ""}
          </p>
        </div>
        <Tile label="Alvos online" value={`${online} / ${total}`} note="na última coleta" />
        <Tile label="Latência mediana (24 h)" value={fmtMs(medianMs)} note="mediana entre os alvos" />
        <Tile
          label="Certificado mais próximo do vencimento"
          value={nearestCert ? `${Math.max(nearestCert.days, 0)} dias` : "–"}
          note={nearestCert?.name}
        />
      </div>
    </section>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl bg-surface p-4 ring-1 ring-hairline">
      <p className="text-sm text-ink-2">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight">{value}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}
