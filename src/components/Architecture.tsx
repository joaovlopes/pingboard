const STEPS = [
  {
    title: "GitHub Actions",
    detail: "cron */5 (na prática, ~2 a 3 h)",
  },
  {
    title: "Coletor (Node, sem deps)",
    detail: "DNS · TCP · TLS · HTTP",
  },
  {
    title: "Supabase Postgres",
    detail: "RLS + funções SQL",
  },
  {
    title: "Next.js na Vercel",
    detail: "ISR de 60 s",
  },
];

const NOTES = [
  {
    title: "Por que não ping (ICMP)?",
    text: "Os runners do GitHub ficam na Azure, que não entrega ICMP de forma confiável. Em vez disso o coletor mede cada fase da conexão separadamente: resolução DNS, handshake TCP, handshake TLS e tempo até o primeiro byte HTTP.",
  },
  {
    title: "Por que fora da Vercel?",
    text: "O cron da Vercel no plano gratuito roda uma vez por dia. O GitHub Actions agenda sem custo em repositório público, e o dashboard só lê o que já foi gravado, então o painel nunca depende de uma coleta em andamento.",
  },
  {
    title: "Limitações que eu conheço",
    text: "Pedi um cron de 5 minutos, mas o GitHub limita agendamentos frequentes: medi 14 execuções em 44 horas, uma a cada ~2h50 em média. Por isso cada card mostra o horário real da coleta. Há também um único ponto de observação (runner nos EUA), então a latência dos alvos brasileiros inclui o trajeto internacional.",
  },
];

export function Architecture() {
  return (
    <section aria-labelledby="como-funciona" className="flex flex-col gap-4">
      <div>
        <h2 id="como-funciona" className="text-lg font-semibold">
          Como funciona
        </h2>
        <p className="text-sm text-ink-2">
          Monitoramento sem servidor próprio e sem custo: o coletor e o painel são peças separadas.
        </p>
      </div>

      <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] lg:items-stretch">
        {STEPS.flatMap((step, i) => {
          const card = (
            <li key={step.title} className="rounded-xl bg-surface px-4 py-3 ring-1 ring-hairline">
              <p className="text-sm font-semibold">{step.title}</p>
              <p className="font-mono text-xs text-ink-2">{step.detail}</p>
            </li>
          );
          if (i === STEPS.length - 1) return [card];
          return [
            card,
            <li key={`arrow-${i}`} aria-hidden="true" className="hidden items-center text-muted lg:flex">
              →
            </li>,
          ];
        })}
      </ol>

      <div className="grid gap-3 md:grid-cols-3">
        {NOTES.map((note) => (
          <div key={note.title} className="rounded-xl bg-surface p-4 ring-1 ring-hairline">
            <h3 className="text-sm font-semibold">{note.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-2">{note.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
