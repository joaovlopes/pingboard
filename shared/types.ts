/** Uma linha da tabela `checks` (o que o coletor grava). */
export interface CheckRow {
  target_id: string;
  ok: boolean;
  status_code: number | null;
  /** Resolução DNS (http) ou tempo da consulta ao resolver (dns). */
  dns_ms: number | null;
  tcp_ms: number | null;
  tls_ms: number | null;
  /** Espera entre enviar a requisição e receber o primeiro byte. */
  ttfb_ms: number | null;
  /** Do início da coleta até o primeiro byte da resposta. */
  total_ms: number | null;
  cert_days_left: number | null;
  ip: string | null;
  tls_version: string | null;
  error: string | null;
}
