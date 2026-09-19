// Apaga coletas antigas para o banco (free tier, 500 MB) nunca encher.
// Roda uma vez por dia pelo workflow `retention`.

import { readEnv, request } from "./supabase.ts";

const RETENTION_DAYS = 45;

const env = readEnv();
if (!env) {
  console.error("Defina SUPABASE_URL e SUPABASE_SECRET_KEY.");
  process.exit(1);
}

const cutoff = new Date(Date.now() - RETENTION_DAYS * 86_400_000).toISOString();
await request(env, `checks?checked_at=lt.${encodeURIComponent(cutoff)}`, { method: "DELETE" });
console.log(`Coletas anteriores a ${cutoff} removidas (retenção: ${RETENTION_DAYS} dias)`);
