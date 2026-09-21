import { TARGETS } from "@shared/targets";
import type { IncidentRow } from "@/lib/data";
import { fmtDateTime, fmtDuration } from "@/lib/format";
import { StatusIcon } from "./StatusBadge";

const NAMES = new Map(TARGETS.map((t) => [t.id, t.name]));

export function IncidentList({ incidents, nowMs }: { incidents: IncidentRow[]; nowMs: number }) {
  return (
    <section aria-labelledby="incidentes" className="flex flex-col gap-3">
      <div>
        <h2 id="incidentes" className="text-lg font-semibold">
          Incidentes recentes
        </h2>
        <p className="text-sm text-ink-2">
          Sequências de coletas com falha, nos últimos 7 dias. A duração é aproximada: só enxergamos o que acontece entre uma coleta e outra, ou seja, com resolução de algumas horas.
        </p>
      </div>

      {incidents.length === 0 ? (
        <p className="rounded-xl bg-surface p-4 text-sm text-ink-2 ring-1 ring-hairline">
          Nenhum incidente nos últimos 7 dias.
        </p>
      ) : (
        <ul className="divide-y divide-hairline overflow-hidden rounded-xl bg-surface ring-1 ring-hairline">
          {incidents.map((incident) => {
            const end = incident.ongoing ? new Date(nowMs).toISOString() : incident.last_seen;
            return (
              <li
                key={`${incident.target_id}-${incident.started_at}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm"
              >
                <StatusIcon status={incident.ongoing ? "down" : "up"} />
                <span className="font-semibold">{NAMES.get(incident.target_id) ?? incident.target_id}</span>
                <span className="text-ink-2">
                  {incident.ongoing ? "em andamento" : "resolvido"} · {fmtDuration(incident.started_at, end)} ·{" "}
                  {incident.failed_checks} {incident.failed_checks === 1 ? "coleta" : "coletas"}
                </span>
                <span className="font-mono text-xs text-ink-2">{incident.error ?? "sem detalhe"}</span>
                <time className="ml-auto text-xs text-muted" dateTime={incident.started_at}>
                  início {fmtDateTime(incident.started_at)}
                </time>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
