# Pingboard

Dashboard de monitoramento de rede em tempo real. A cada 5 minutos mede **DNS, TCP, TLS e HTTP** de resolvers públicos, CDNs e sites brasileiros, guarda o histórico e mostra latência, uptime, validade de certificados e incidentes.

Dashboard: **em breve** (Vercel) · Feito por [João Lopes](https://github.com/joaovlopes)

## Como funciona

```
GitHub Actions (cron */5)  →  coletor Node (sem deps)  →  Supabase Postgres  ←  Next.js na Vercel
   agenda a coleta             DNS · TCP · TLS · HTTP        RLS + funções SQL        lê e exibe (ISR 60 s)
```

O cron da Vercel no plano gratuito roda uma vez por dia, o que não serve para monitorar. Por isso a coleta roda **fora** da Vercel, no GitHub Actions (grátis e sem limite de minutos em repositório público), e o dashboard só lê o que já foi gravado.

### O que é medido

| Alvo | Como | Métricas |
|---|---|---|
| Resolvers DNS | consulta A de `example.com` direto no resolver, mediana de 3 (um `Resolver` novo por amostra, senão o cache do c-ares devolve ~0 ms) | tempo de resposta |
| Sites e CDNs | `dns.lookup` → `net.connect` → `tls.connect` → `GET /` em HTTP/1.1, cada fase cronometrada | DNS, TCP, TLS, TTFB, status HTTP, versão do TLS, dias até o certificado vencer, IP |

Sem `ping`: os runners do GitHub ficam na Azure, que não entrega ICMP de forma confiável. Medir as fases da conexão dá mais informação do que um RTT único.

### Decisões de projeto

- **Coletor sem dependências.** Só módulos nativos do Node (`dns`, `net`, `tls`) e `fetch` para falar com o Supabase. O Actions usa Node 24, que roda TypeScript direto, então não há `npm install` no job.
- **Menor privilégio no banco.** A tabela `checks` tem RLS ligado e nenhuma policy. O coletor grava com a *secret key*; o dashboard lê com a *publishable key*, que só consegue chamar as funções `pingboard_*` (`security definer`). Ninguém consegue fazer `SELECT` direto na tabela.
- **Agregação no Postgres.** Uptime 24 h/7 d/30 d, p95, séries em blocos de 30 min e incidentes (sequências de falhas consecutivas) são calculados em SQL, não no front.
- **Coletor atrasado é visível.** O cron do Actions costuma atrasar alguns minutos. Cada card mostra o horário real da coleta, e o painel avisa quando a última coleta tem mais de 20 min.
- **Retenção.** Um workflow diário apaga coletas com mais de 45 dias para o banco ficar longe do limite de 500 MB do free tier.
- **Keepalive.** O GitHub desativa crons de repositórios públicos sem commits por 60 dias; um workflow semanal cria um commit vazio quando o último tem mais de 45 dias.

### Limitações conhecidas

- **Um único ponto de observação** (runner nos EUA): a latência dos alvos brasileiros inclui o trajeto internacional.
- Só IPv4 (os runners não têm saída IPv6) e HTTP/1.1.
- Resolvers respondem do cache, então o número mostra a distância até o resolver, não a resolução recursiva.

## Configuração (uma vez)

### 1. Supabase

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Em **SQL Editor**, cole e execute [`supabase/schema.sql`](supabase/schema.sql).
3. Em **Project Settings → API Keys**, copie a **Project URL**, a **publishable key** (`sb_publishable_...`) e a **secret key** (`sb_secret_...`).

### 2. GitHub Actions (coletor)

Cada comando pede o valor no terminal:

```bash
gh secret set SUPABASE_URL
gh secret set SUPABASE_SECRET_KEY
```

Depois dispare a primeira coleta em **Actions → collect → Run workflow**. A partir daí o cron assume.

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
src/         dashboard Next.js (App Router, Tailwind v4)
.github/     workflows: collect, retention, keepalive
```
