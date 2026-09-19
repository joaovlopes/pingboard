// Cliente mínimo para a API REST do Supabase (PostgREST): só fetch, sem SDK.

export interface SupabaseEnv {
  url: string;
  key: string;
}

export function readEnv(): SupabaseEnv | null {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SECRET_KEY;
  return url && key ? { url, key } : null;
}

export function headers({ key }: SupabaseEnv): Record<string, string> {
  const result: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
    Prefer: "return=minimal",
  };
  // Chaves novas (sb_secret_...) não são JWT e só vão em `apikey`;
  // a chave legada service_role é um JWT e também vai em Authorization.
  if (key.startsWith("eyJ")) result.Authorization = `Bearer ${key}`;
  return result;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Executa a requisição com até 3 tentativas (o Supabase free às vezes engasga). */
export async function request(env: SupabaseEnv, path: string, init: RequestInit): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${env.url}/rest/v1/${path}`, {
        ...init,
        headers: headers(env),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) return;
      throw new Error(`Supabase respondeu HTTP ${res.status}: ${await res.text()}`);
    } catch (err) {
      if (attempt >= 3) throw err;
      await sleep(2000 * attempt);
    }
  }
}
