import { GROUPS, type GroupId } from "@shared/targets";
import { Architecture } from "@/components/Architecture";
import { AutoRefresh } from "@/components/AutoRefresh";
import { DataTable } from "@/components/DataTable";
import { IncidentList } from "@/components/IncidentList";
import { LiveTime } from "@/components/LiveTime";
import { NetMap, type NetMapNode } from "@/components/NetMap";
import { Overview } from "@/components/Overview";
import { TargetCard } from "@/components/TargetCard";
import { getDashboard } from "@/lib/data";

export const revalidate = 60;

const REPO_URL = "https://github.com/joaovlopes/pingboard";
const GROUP_ORDER: GroupId[] = ["dns", "plataformas", "brasil"];

export default async function Home() {
  const data = await getDashboard();
  const setup = data.mode === "unconfigured" || data.mode === "error";

  const mapNodes: NetMapNode[] = data.views.map(({ target, latest }) => ({
    id: target.id,
    label: target.kind === "dns" ? `DNS ${target.name}` : target.name,
    host: target.host,
    group: target.group,
    kind: target.kind,
    ok: latest ? latest.ok : null,
    total: latest?.total_ms ?? null,
    dns: latest?.dns_ms ?? null,
    tcp: latest?.tcp_ms ?? null,
    tls: latest?.tls_ms ?? null,
    ttfb: latest?.ttfb_ms ?? null,
  }));

  let cardIndex = 0;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-10 px-4 py-8 sm:px-6 sm:py-12">
      <AutoRefresh seconds={60} />

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 font-mono text-sm text-ink-2">
            <span className="live-dot size-2 rounded-full bg-good" aria-hidden="true" />
            medições reais, sem simulação
          </p>
          <h1 className="mt-1 text-4xl font-semibold tracking-tight sm:text-5xl">Pingboard</h1>
          <p className="mt-2 max-w-2xl text-ink-2">
            Latência e disponibilidade de resolvers DNS, CDNs e sites brasileiros, medidas por um coletor no GitHub
            Actions, fase por fase da conexão: DNS, TCP, TLS e HTTP.
          </p>
        </div>
        <a
          href={REPO_URL}
          className="rounded-lg px-3 py-2 text-sm text-ink-2 ring-1 ring-hairline transition-colors hover:text-ink"
        >
          Código no GitHub ↗
        </a>
      </header>

      {data.mode === "demo" && (
        <p role="status" className="rounded-xl bg-surface px-4 py-3 text-sm text-ink-2 ring-1 ring-hairline">
          <strong className="text-ink">Modo demonstração.</strong> {data.message}
        </p>
      )}

      {setup ? (
        <SetupNotice mode={data.mode} message={data.message} />
      ) : (
        <>
          <section aria-labelledby="mapa" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
              <div>
                <h2 id="mapa" className="text-lg font-semibold">
                  Mapa da rede
                </h2>
                <p className="text-sm text-ink-2">
                  O coletor no centro e cada alvo ao redor. A duração de cada pulso segue a latência medida.
                </p>
              </div>
              {data.lastCheckAt && (
                <p className="text-xs text-muted">
                  rodada coletada <LiveTime iso={data.lastCheckAt} initialNowMs={data.nowMs} />
                </p>
              )}
            </div>
            <NetMap nodes={mapNodes} />
          </section>

          <Overview data={data} />

          {GROUP_ORDER.map((group) => {
            const views = data.views.filter((v) => v.target.group === group);
            return (
              <section key={group} aria-labelledby={`grupo-${group}`} className="flex flex-col gap-3">
                <div>
                  <h2 id={`grupo-${group}`} className="text-lg font-semibold">
                    {GROUPS[group].label}
                  </h2>
                  <p className="text-sm text-ink-2">{GROUPS[group].description}</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {views.map((view) => (
                    <TargetCard key={view.target.id} view={view} nowMs={data.nowMs} index={cardIndex++} />
                  ))}
                </div>
              </section>
            );
          })}

          <DataTable views={data.views} />
          <IncidentList incidents={data.incidents} nowMs={data.nowMs} />
        </>
      )}

      <Architecture />

      <footer className="border-t border-hairline pt-6 text-xs text-muted">
        Feito por João Lopes · Next.js, Supabase e GitHub Actions ·{" "}
        <a href={REPO_URL} className="underline underline-offset-2 hover:text-ink-2">
          código-fonte
        </a>
      </footer>
    </div>
  );
}

function SetupNotice({ mode, message }: { mode: string; message?: string }) {
  return (
    <section className="rounded-xl bg-surface p-5 ring-1 ring-hairline">
      <h2 className="text-lg font-semibold">
        {mode === "error" ? "Não foi possível ler o banco" : "Banco de dados não configurado"}
      </h2>
      <p className="mt-1 text-sm text-ink-2">{message}</p>
      <p className="mt-3 text-sm text-ink-2">
        Defina <code className="font-mono text-ink">SUPABASE_URL</code> e{" "}
        <code className="font-mono text-ink">SUPABASE_PUBLISHABLE_KEY</code> nas variáveis de ambiente e rode{" "}
        <code className="font-mono text-ink">supabase/schema.sql</code> no SQL Editor. Os passos completos estão no
        README.
      </p>
    </section>
  );
}
