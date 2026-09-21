import { SERIES_BUCKET_MINUTES, SERIES_HOURS, type TargetView } from "@/lib/data";
import { fmtMs, fmtPct } from "@/lib/format";
import { LatencyBar } from "./LatencyBar";
import { LiveTime } from "./LiveTime";
import { Sparkline } from "./Sparkline";
import { StatusBadge, type Status } from "./StatusBadge";

const CERT_WARN_DAYS = 14;

export function statusOf(view: TargetView): Status {
  if (!view.latest) return "nodata";
  return view.latest.ok ? "up" : "down";
}

export function TargetCard({ view, nowMs, index = 0 }: { view: TargetView; nowMs: number; index?: number }) {
  const { target, latest, series } = view;
  const status = statusOf(view);
  const isDns = target.kind === "dns";

  return (
    <article
      className="rise flex flex-col gap-3 rounded-xl bg-surface p-4 ring-1 ring-hairline"
      style={{ "--i": index } as React.CSSProperties}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{target.name}</h3>
          <p className="truncate font-mono text-xs text-muted">{target.host}</p>
        </div>
        <StatusBadge status={status} />
      </header>

      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-3xl font-semibold tracking-tight">{fmtMs(latest?.total_ms)}</p>
          <p className="text-xs text-ink-2">{isDns ? "tempo de consulta" : "até o primeiro byte"}</p>
        </div>
        <div className="text-right">
          <p className="text-xl font-semibold tracking-tight">{fmtPct(latest?.uptime_24h)}</p>
          <p className="text-xs text-ink-2">uptime 24 h</p>
        </div>
      </div>

      <Sparkline
        id={target.id}
        points={series}
        nowMs={nowMs}
        hours={SERIES_HOURS}
        bucketMinutes={SERIES_BUCKET_MINUTES}
        label={`Latência de ${target.name} nas últimas ${SERIES_HOURS} horas`}
      />

      {latest && !isDns && latest.ok && (
        <LatencyBar dns={latest.dns_ms} tcp={latest.tcp_ms} tls={latest.tls_ms} ttfb={latest.ttfb_ms} />
      )}

      {latest && !latest.ok && (
        <p className="rounded-lg bg-critical/10 px-3 py-2 font-mono text-xs text-ink-2">
          {latest.error ?? "falha sem detalhe"}
        </p>
      )}

      <dl className="mt-auto grid grid-cols-3 gap-2 border-t border-hairline pt-3 text-xs">
        <Stat label="7 dias" value={fmtPct(latest?.uptime_7d)} />
        <Stat label="30 dias" value={fmtPct(latest?.uptime_30d)} />
        <Stat label="p95 (24 h)" value={fmtMs(latest?.p95_ms_24h)} />
      </dl>

      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-2">
        {isDns ? (
          <span>consulta A de example.com · mediana de 3</span>
        ) : latest ? (
          <>
            {latest.tls_version && <span>{latest.tls_version.replace("TLSv", "TLS ")}</span>}
            {latest.cert_days_left !== null && <CertLabel days={latest.cert_days_left} />}
            {latest.ip && <span className="font-mono">{latest.ip}</span>}
          </>
        ) : null}
        {latest && (
          <span className="ml-auto text-muted">
            coletado <LiveTime iso={latest.checked_at} initialNowMs={nowMs} />
          </span>
        )}
      </p>
    </article>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="font-mono text-sm text-ink">{value}</dd>
    </div>
  );
}

function CertLabel({ days }: { days: number }) {
  const soon = days < CERT_WARN_DAYS;
  return (
    <span className="inline-flex items-center gap-1">
      {soon && (
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M6 1l5.5 10h-11z" fill="var(--warn)" />
          <path d="M6 4.6v3M6 9v.01" stroke="#0d0d0d" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      )}
      cert. {soon ? `expira em ${Math.max(days, 0)} d` : `${days} d`}
    </span>
  );
}
