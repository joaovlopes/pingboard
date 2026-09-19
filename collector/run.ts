// Roda uma rodada de coletas e grava o resultado no Supabase.
//
//   node collector/run.ts              grava (exige SUPABASE_URL e SUPABASE_SECRET_KEY)
//   node collector/run.ts --dry-run    só imprime, sem tocar no banco

import { appendFileSync } from "node:fs";
import { TARGETS } from "../shared/targets.ts";
import type { CheckRow } from "../shared/types.ts";
import { checkDns, checkHttp } from "./checks.ts";
import { readEnv, request } from "./supabase.ts";

const dryRun = process.argv.includes("--dry-run");
const env = readEnv();

if (!dryRun && !env) {
  console.error("Defina SUPABASE_URL e SUPABASE_SECRET_KEY (ou use --dry-run).");
  process.exit(1);
}

const startedAt = Date.now();
const rows = await Promise.all(
  TARGETS.map((target) => (target.kind === "dns" ? checkDns(target) : checkHttp(target))),
);
const collectMs = Date.now() - startedAt;

const cell = (value: number | null) => (value === null ? "-" : value.toFixed(1));
const lines = rows.map((r) => {
  const status = r.ok ? "OK  " : "FAIL";
  const detail = r.ok ? `HTTP ${r.status_code ?? "-"}` : r.error;
  return (
    `${status} ${r.target_id.padEnd(15)} total=${cell(r.total_ms).padStart(7)}ms ` +
    `dns=${cell(r.dns_ms).padStart(6)} tcp=${cell(r.tcp_ms).padStart(6)} ` +
    `tls=${cell(r.tls_ms).padStart(6)} ttfb=${cell(r.ttfb_ms).padStart(7)} ` +
    `cert=${String(r.cert_days_left ?? "-").padStart(3)}d  ${detail ?? ""}`
  );
});
console.log(lines.join("\n"));

const up = rows.filter((r) => r.ok).length;
console.log(`\n${up}/${rows.length} alvos no ar, coleta em ${collectMs} ms`);

writeStepSummary(rows, collectMs);

if (dryRun) {
  console.log("(dry-run: nada foi gravado)");
} else if (env) {
  await request(env, "checks", { method: "POST", body: JSON.stringify(rows) });
  console.log(`${rows.length} linhas gravadas no Supabase`);
}

/** No GitHub Actions, mostra uma tabela na página da execução. */
function writeStepSummary(results: CheckRow[], durationMs: number) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (!file) return;
  const ms = (v: number | null) => (v === null ? "–" : `${v.toFixed(0)} ms`);
  const body = [
    `### Coleta: ${results.filter((r) => r.ok).length}/${results.length} no ar (${durationMs} ms)`,
    "",
    "| Alvo | Status | Total | DNS | TCP | TLS | TTFB | Certificado |",
    "|---|---|---|---|---|---|---|---|",
    ...results.map(
      (r) =>
        `| ${r.target_id} | ${r.ok ? "✅" : `❌ ${r.error ?? ""}`} | ${ms(r.total_ms)} | ${ms(r.dns_ms)} | ${ms(r.tcp_ms)} | ${ms(r.tls_ms)} | ${ms(r.ttfb_ms)} | ${r.cert_days_left ?? "–"} d |`,
    ),
    "",
  ].join("\n");
  appendFileSync(file, body);
}
