import { TARGETS, type Target } from "@shared/targets";
import { demoDashboard } from "./demo";

/**
 * O agendador do GitHub entrega ~1 coleta a cada 2 a 3 h (medido: 14 execuções
 * em 44 h; maior intervalo 4 h 41 min). Só depois disto o painel avisa que o
 * coletor parou.
 */
export const STALE_AFTER_MS = 8 * 3_600_000;

export interface SummaryRow {
  target_id: string;
  checked_at: string;
  ok: boolean;
  status_code: number | null;
  dns_ms: number | null;
  tcp_ms: number | null;
  tls_ms: number | null;
  ttfb_ms: number | null;
  total_ms: number | null;
  cert_days_left: number | null;
  ip: string | null;
  tls_version: string | null;
  error: string | null;
  uptime_24h: number | null;
  uptime_7d: number | null;
  uptime_30d: number | null;
  avg_ms_24h: number | null;
  p95_ms_24h: number | null;
  checks_24h: number | null;
}

export interface SeriesPoint {
  /** Início do bloco, em epoch (segundos). */
  t: number;
  /** Latência média dos blocos com sucesso; null se todas as coletas falharam. */
  ms: number | null;
  /** Fração de coletas com sucesso no bloco (0 a 1). */
  ok: number;
}

export interface IncidentRow {
  target_id: string;
  started_at: string;
  last_seen: string;
  failed_checks: number;
  error: string | null;
  ongoing: boolean;
}

export interface TargetView {
  target: Target;
  latest: SummaryRow | null;
  series: SeriesPoint[];
}

export type DashboardMode = "live" | "demo" | "unconfigured" | "error";

export interface Dashboard {
  mode: DashboardMode;
  views: TargetView[];
  incidents: IncidentRow[];
  /** Coleta mais recente entre todos os alvos (ISO). */
  lastCheckAt: string | null;
  /** Instante em que os dados foram montados (ms). */
  nowMs: number;
  message?: string;
}

// Com coletas a cada poucas horas, 7 dias em blocos de 3 h dá ~1 ponto por bloco.
export const SERIES_HOURS = 168;
export const SERIES_BUCKET_MINUTES = 180;

async function rpc<T>(base: string, key: string, fn: string, args: Record<string, string> = {}): Promise<T> {
  const query = new URLSearchParams(args).toString();
  const res = await fetch(`${base}/rest/v1/rpc/${fn}${query ? `?${query}` : ""}`, {
    headers: { apikey: key, Accept: "application/json" },
    // As funções são STABLE, então o PostgREST aceita GET, que o Next consegue cachear.
    next: { revalidate: 60 },
  });
  if (!res.ok) throw new Error(`${fn}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

export function assemble(
  summary: SummaryRow[],
  series: { target_id: string; points: SeriesPoint[] }[],
  incidents: IncidentRow[],
  mode: DashboardMode,
  nowMs: number,
): Dashboard {
  const latestById = new Map(summary.map((row) => [row.target_id, row]));
  const seriesById = new Map(series.map((row) => [row.target_id, row.points]));
  const views = TARGETS.map((target) => ({
    target,
    latest: latestById.get(target.id) ?? null,
    series: seriesById.get(target.id) ?? [],
  }));
  const lastCheckAt =
    summary.map((row) => row.checked_at).sort().at(-1) ?? null;
  return { mode, views, incidents, lastCheckAt, nowMs };
}

export async function getDashboard(): Promise<Dashboard> {
  const nowMs = Date.now();
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;

  if (process.env.PINGBOARD_DEMO === "1" || (!url && !key && process.env.NODE_ENV !== "production")) {
    return demoDashboard(nowMs);
  }

  if (!url || !key) {
    return { ...assemble([], [], [], "unconfigured", nowMs), message: "SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY não definidas." };
  }

  try {
    const [summary, series, incidents] = await Promise.all([
      rpc<SummaryRow[]>(url, key, "pingboard_summary"),
      rpc<{ target_id: string; points: SeriesPoint[] }[]>(url, key, "pingboard_series", {
        hours: String(SERIES_HOURS),
        bucket_minutes: String(SERIES_BUCKET_MINUTES),
      }),
      rpc<IncidentRow[]>(url, key, "pingboard_incidents", { lim: "12" }),
    ]);
    return assemble(summary, series, incidents, "live", nowMs);
  } catch (err) {
    return { ...assemble([], [], [], "error", nowMs), message: (err as Error).message };
  }
}
