// Dados sintéticos para desenvolver a interface sem banco. Só entram quando as
// variáveis do Supabase não existem em desenvolvimento (ou PINGBOARD_DEMO=1),
// e a tela sempre exibe um aviso quando estão ativos.

import { TARGETS, type Target } from "@shared/targets";
import type { CheckRow } from "@shared/types";
import {
  SERIES_BUCKET_MINUTES,
  SERIES_HOURS,
  assemble,
  type Dashboard,
  type IncidentRow,
  type SeriesPoint,
  type SummaryRow,
} from "./data";

/** PRNG determinístico (mulberry32) para a demo não "tremer" a cada refresh. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BASE_MS: Record<string, number> = {
  "dns-cloudflare": 22, "dns-google": 38, "dns-quad9": 41, "dns-opendns": 42,
  cloudflare: 260, github: 130, vercel: 170, google: 250, aws: 300, wikipedia: 120,
  "registro-br": 135, "ix-br": 125, "gov-br": 175, uol: 128, globo: 145, "mercado-livre": 400, nubank: 180,
};

const DOWN_TARGET = "gov-br";

export function demoDashboard(nowMs: number): Dashboard {
  const bucketSec = SERIES_BUCKET_MINUTES * 60;
  const nowSec = Math.floor(nowMs / 1000);
  const lastBucket = Math.floor(nowSec / bucketSec) * bucketSec;
  const buckets = (SERIES_HOURS * 3600) / bucketSec;

  const summary: SummaryRow[] = [];
  const series: { target_id: string; points: SeriesPoint[] }[] = [];

  TARGETS.forEach((target, index) => {
    const rand = rng(1000 + index * 97);
    const base = BASE_MS[target.id] ?? 150;
    const isDown = target.id === DOWN_TARGET;
    const points: SeriesPoint[] = [];
    for (let i = buckets - 1; i >= 0; i--) {
      const t = lastBucket - i * bucketSec;
      const spike = rand() < 0.06 ? 1 + rand() * 2 : 1;
      const failedRecently = isDown && i < 3;
      const flaky = target.id === "mercado-livre" && i === 19;
      const ms = base * (0.85 + rand() * 0.3) * spike;
      points.push({
        t,
        ms: failedRecently ? null : Math.round(ms * 10) / 10,
        ok: failedRecently ? 0 : flaky ? 0.5 : 1,
      });
    }
    const okMs = points.filter((p) => p.ms !== null).map((p) => p.ms as number);
    const avg = okMs.reduce((a, b) => a + b, 0) / okMs.length;
    const sorted = [...okMs].sort((a, b) => a - b);
    const p95 = sorted[Math.floor(sorted.length * 0.95)];
    const up24 = isDown ? 93.75 : target.id === "mercado-livre" ? 99.65 : 100;

    summary.push({
      ...latestRow(target, rand, base, isDown),
      checked_at: new Date(nowMs - (60 + index * 7) * 1000).toISOString(),
      uptime_24h: up24,
      uptime_7d: isDown ? 98.9 : 99.94,
      uptime_30d: isDown ? 99.4 : 99.97,
      avg_ms_24h: avg,
      p95_ms_24h: p95,
      checks_24h: 288,
    });
    series.push({ target_id: target.id, points });
  });

  const incidents: IncidentRow[] = [
    {
      target_id: DOWN_TARGET,
      started_at: new Date(nowMs - 42 * 60_000).toISOString(),
      last_seen: new Date(nowMs - 2 * 60_000).toISOString(),
      failed_checks: 8,
      error: "HTTP 503",
      ongoing: true,
    },
    {
      target_id: "mercado-livre",
      started_at: new Date(nowMs - 9.5 * 3600_000).toISOString(),
      last_seen: new Date(nowMs - 9.5 * 3600_000 + 5 * 60_000).toISOString(),
      failed_checks: 1,
      error: "timeout em resposta HTTP",
      ongoing: false,
    },
  ];

  return {
    ...assemble(summary, series, incidents, "demo", nowMs),
    message: "Dados de demonstração gerados localmente. Nada aqui foi medido.",
  };
}

function latestRow(
  target: Target,
  rand: () => number,
  base: number,
  isDown: boolean,
): Omit<
  SummaryRow,
  "checked_at" | "uptime_24h" | "uptime_7d" | "uptime_30d" | "avg_ms_24h" | "p95_ms_24h" | "checks_24h"
> {
  const jitter = () => 0.85 + rand() * 0.3;
  const empty: CheckRow = {
    target_id: target.id, ok: !isDown, status_code: null, dns_ms: null, tcp_ms: null, tls_ms: null,
    ttfb_ms: null, total_ms: null, cert_days_left: null, ip: null, tls_version: null, error: null,
  };
  if (target.kind === "dns") {
    const ms = Math.round(base * jitter() * 10) / 10;
    return { ...empty, dns_ms: ms, total_ms: ms, ip: target.host };
  }
  const dns = Math.round(12 * jitter() * 10) / 10;
  const tcp = Math.round(base * 0.22 * jitter() * 10) / 10;
  const tls = Math.round(base * 0.2 * jitter() * 10) / 10;
  if (isDown) {
    return {
      ...empty, ok: false, status_code: 503, dns_ms: dns, tcp_ms: tcp, tls_ms: tls,
      ip: "198.51.100.7", tls_version: "TLSv1.3", cert_days_left: 120, error: "HTTP 503",
    };
  }
  const ttfb = Math.round(Math.max(base - dns - tcp - tls, 10) * jitter() * 10) / 10;
  return {
    ...empty,
    status_code: 200,
    dns_ms: dns,
    tcp_ms: tcp,
    tls_ms: tls,
    ttfb_ms: ttfb,
    total_ms: Math.round((dns + tcp + tls + ttfb) * 10) / 10,
    ip: `203.0.113.${10 + Math.floor(rand() * 200)}`,
    tls_version: "TLSv1.3",
    cert_days_left: target.id === "registro-br" ? 9 : 30 + Math.floor(rand() * 150),
  };
}
