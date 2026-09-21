# Pingboard

Dashboard de monitoramento de rede. Um coletor mede **DNS, TCP, TLS e HTTP** de resolvers públicos, CDNs e sites brasileiros, guarda o histórico e o painel mostra latência fase a fase, uptime, validade de certificados e incidentes, com um mapa animado que reproduz a última rodada.

**Ao vivo:** https://pingboard-mauve.vercel.app · Feito por [João Lopes](https://github.com/joaovlopes)

## Como funciona

```
GitHub Actions (cron)  →  coletor Node (sem deps)  →  Supabase Postgres  ←  Next.js na Vercel
   agenda a coleta         DNS · TCP · TLS · HTTP        RLS + funções SQL      lê e exibe (ISR 60 s)
```

O cron da Vercel no plano gratuito roda uma vez por dia, o que não serve para monitorar. Por isso a coleta roda **fora** da Vercel, no GitHub Actions (grátis e sem limite de minutos em repositório público), e o dashboard só lê o que já foi gravado.

### Cadência real (medida)

O workflow pede uma rodada a cada 5 minutos (`*/5 * * * *`), mas o GitHub limita agendamentos frequentes. Em 2026-09 medi **14 execuções em ~44 horas, uma a cada ~2h50 em média** (intervalos de 100 a 281 min), embora o status do GitHub estivesse normal e o workflow correto. Por isso:

- o painel mostra o horário real de cada coleta e não promete tempo real;
- o aviso "Coletor sem dados recentes" só aparece depois de **8 h** sem coleta;
- as sparklines cobrem 7 dias em blocos de 3 h, o que combina com o ritmo real.

**Caminho para uma cadência de 5 min, se um dia valer a pena:** usar o `pg_cron` do Supabase (grátis) com `pg_net` para chamar a API `workflow_dispatch` do GitHub a cada 5 min. Esse tipo de disparo roda em segundos, mas exige um token fino do GitHub (só `actions:write` neste repositório) guardado no Supabase Vault.

### O que é medido

| Alvo | Como | Métricas |
|---|---|---|
| Resolvers DNS | consulta A de `example.com` direto no resolver, mediana de 3 (um `Resolver` novo por amostra, senão o cache do c-ares devolve ~0 ms) | tempo de resposta |
| Sites e CDNs | `dns.lookup` → `net.connect` → `tls.connect` → `GET /` em HTTP/1.1, cada fase cronometrada | DNS, TCP, TLS, TTFB, status HTTP, versão do TLS, dias até o certificado vencer, IP |

Sem `ping`: os runners do GitHub ficam na Azure, que não entrega ICMP de forma confiável. Medir as fases da conexão dá mais informação do que um RTT único.

### Decisões de projeto

- **Coletor sem dependências.** Só módulos nativos do Node (`dns`, `net`, `tls`) e `fetch` para falar com o Supabase. O Actions usa Node 24, que roda TypeScript direto, então não há `npm install` no job.
- **Menor privilégio no banco.** A tabela `checks` tem RLS ligado e nenhuma policy. O coletor grava com a *secret key*; o dashboard lê com a *publishable key*, que só consegue chamar as funções `pingboard_*` (`security definer`). Ninguém consegue fazer `SELECT` direto na tabela.
- **Agregação no Postgres.** Uptime 24 h/7 d/30 d, p95, séries em blocos e incidentes (sequências de falhas consecutivas) são calculados em SQL, não no front.
- **Mapa honesto.** O mapa de rede não simula nada: ele reproduz em câmera lenta (12×) a última rodada medida, com a duração de cada pulso proporcional à latência real e a cor indicando a fase da conexão. Respeita `prefers-reduced-motion`.
- **Retenção.** Um workflow diário apaga coletas com mais de 45 dias. Medido com 220 mil linhas (45 dias no ritmo de 5 min): ~202 bytes por linha, ~42 MB, bem abaixo dos 500 MB do free tier.
- **Keepalive.** O GitHub desativa crons de repositórios públicos sem commits por 60 dias; um workflow semanal cria um commit vazio quando o último tem mais de 45 dias.

### Limitações conhecidas

- **Cadência de ~2 a 3 h**, definida pelo agendador do GitHub (veja acima).
- **Um único ponto de observação** (runner nos EUA): a latência dos alvos brasileiros inclui o trajeto internacional.
- Só IPv4 (os runners não têm saída IPv6) e HTTP/1.1.
- Resolvers respondem do cache, então o número mostra a distância até o resolver, não a resolução recursiva.

## Configuração (uma vez)

### 1. Supabase

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Em **SQL Editor**, cole e execute [`supabase/schema.sql`](supabase/schema.sql).
3. Em **Project Settings → API Keys**, copie a **Project URL**, a **publishable key** (`sb_publishable_...`) e a **secret key** (`sb_secret_...`).

### 2. GitHub Actions (coletor)

Em **Settings → Secrets and variables → Actions**, crie os secrets `SUPABASE_URL` e `SUPABASE_SECRET_KEY` (ou use `gh secret set NOME`). Depois dispare a primeira coleta em **Actions → collect → Run workflow**. A partir daí o cron assume.

### 3. Vercel (dashboard)

Importe o repositório na Vercel e defina em **Settings → Environment Variables**:

| Variável | Valor |
|---|---|
| `SUPABASE_URL` | Project URL |
| `SUPABASE_PUBLISHABLE_KEY` | publishable key |

> A secret key **nunca** vai para a Vercel nem para o código: ela ignora o RLS.

## Desenvolvimento

```bash
npm install
npm run dev          # http://localhost:3000, com dados de demonstração se não houver .env.local
npm run collect:dry  # roda o coletor de verdade e só imprime os resultados
npm run typecheck && npm run lint
```

Sem `SUPABASE_URL` em desenvolvimento o painel usa dados sintéticos (com um aviso na tela). Copie [`.env.example`](.env.example) para `.env.local` para ler o banco real.

### Adicionar ou remover alvos

Edite [`shared/targets.ts`](shared/targets.ts) e faça push. Não renomeie o `id` de um alvo existente: ele é a chave do histórico.

## Estrutura

```
collector/   coletor (Node puro): checks.ts, run.ts, retention.ts
shared/      alvos e tipos usados pelo coletor e pelo dashboard
supabase/    schema.sql (tabela, RLS e funções de leitura)
src/         dashboard Next.js (App Router, Tailwind v4): mapa de rede em canvas, cards, sparklines em SVG
.github/     workflows: collect, retention, keepalive
```
