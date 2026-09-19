const TZ = "America/Sao_Paulo";
const nf0 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const rtf = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });
const clock = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const dateTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TZ,
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export function fmtMs(ms: number | null | undefined): string {
  if (ms == null) return "–";
  if (ms >= 1000) return `${nf1.format(ms / 1000)} s`;
  return `${ms >= 100 ? nf0.format(ms) : nf1.format(ms)} ms`;
}

/** Uptime nunca arredonda para cima: 99,996% aparece como 99,99%, não 100%. */
export function fmtPct(value: number | null | undefined): string {
  if (value == null) return "–";
  return `${nf2.format(Math.floor(value * 100) / 100)}%`;
}

export function fmtClock(epochMs: number): string {
  return clock.format(epochMs);
}

export function fmtDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}

export function relTime(iso: string, nowMs: number): string {
  const seconds = Math.round((Date.parse(iso) - nowMs) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 60) return rtf.format(seconds, "second");
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86_400) return rtf.format(Math.round(seconds / 3600), "hour");
  return rtf.format(Math.round(seconds / 86_400), "day");
}

/** "3 min", "2 h 10 min": duração entre dois instantes. */
export function fmtDuration(fromIso: string, toIso: string): string {
  const minutes = Math.max(0, Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 60_000));
  if (minutes < 1) return "< 1 min";
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
