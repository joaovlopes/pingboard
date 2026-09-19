-- Pingboard: schema do Supabase.
-- Cole tudo no SQL Editor do projeto e execute (é idempotente).
--
-- Modelo de acesso:
--   * O coletor (GitHub Actions) escreve com a SECRET key, que ignora RLS.
--   * O dashboard lê com a PUBLISHABLE key, que só enxerga as funções
--     pingboard_* abaixo. A tabela em si não tem nenhuma policy, então
--     ninguém de fora consegue fazer SELECT direto nela.

create table if not exists public.checks (
  id             bigint generated always as identity primary key,
  target_id      text        not null,
  checked_at     timestamptz not null default now(),
  ok             boolean     not null,
  status_code    int,
  dns_ms         real,
  tcp_ms         real,
  tls_ms         real,
  ttfb_ms        real,
  total_ms       real,
  cert_days_left int,
  ip             text,
  tls_version    text,
  error          text
);

create index if not exists checks_target_time_idx on public.checks (target_id, checked_at desc);
create index if not exists checks_time_idx        on public.checks (checked_at desc);

alter table public.checks enable row level security;
grant select, insert, delete on public.checks to service_role;

-- Última coleta de cada alvo + uptime e latência agregados.
create or replace function public.pingboard_summary()
returns table (
  target_id      text,
  checked_at     timestamptz,
  ok             boolean,
  status_code    int,
  dns_ms         real,
  tcp_ms         real,
  tls_ms         real,
  ttfb_ms        real,
  total_ms       real,
  cert_days_left int,
  ip             text,
  tls_version    text,
  error          text,
  uptime_24h     real,
  uptime_7d      real,
  uptime_30d     real,
  avg_ms_24h     real,
  p95_ms_24h     real,
  checks_24h     int
)
language sql
stable
security definer
set search_path = ''
as $$
  with latest as (
    select distinct on (c.target_id) c.*
    from public.checks c
    order by c.target_id, c.checked_at desc
  ),
  stats as (
    select
      c.target_id,
      (100.0 * count(*) filter (where c.ok and c.checked_at > now() - interval '24 hours')
             / nullif(count(*) filter (where c.checked_at > now() - interval '24 hours'), 0))::real as uptime_24h,
      (100.0 * count(*) filter (where c.ok and c.checked_at > now() - interval '7 days')
             / nullif(count(*) filter (where c.checked_at > now() - interval '7 days'), 0))::real  as uptime_7d,
      (100.0 * count(*) filter (where c.ok)
             / nullif(count(*), 0))::real                                                            as uptime_30d,
      (avg(c.total_ms) filter (where c.ok and c.checked_at > now() - interval '24 hours'))::real     as avg_ms_24h,
      (percentile_cont(0.95) within group (order by c.total_ms)
         filter (where c.ok and c.checked_at > now() - interval '24 hours'))::real                   as p95_ms_24h,
      (count(*) filter (where c.checked_at > now() - interval '24 hours'))::int                      as checks_24h
    from public.checks c
    where c.checked_at > now() - interval '30 days'
    group by c.target_id
  )
  select
    l.target_id, l.checked_at, l.ok, l.status_code,
    l.dns_ms, l.tcp_ms, l.tls_ms, l.ttfb_ms, l.total_ms,
    l.cert_days_left, l.ip, l.tls_version, l.error,
    s.uptime_24h, s.uptime_7d, s.uptime_30d, s.avg_ms_24h, s.p95_ms_24h, s.checks_24h
  from latest l
  left join stats s using (target_id)
$$;

-- Série temporal por alvo, agrupada em blocos (uma linha por alvo; os
-- pontos vão num jsonb para não esbarrar no limite de linhas da API).
create or replace function public.pingboard_series(hours int default 24, bucket_minutes int default 30)
returns table (target_id text, points jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select
    b.target_id,
    jsonb_agg(
      jsonb_build_object('t', extract(epoch from b.bucket)::bigint, 'ms', b.avg_ms, 'ok', b.ok_ratio)
      order by b.bucket
    ) as points
  from (
    select
      c.target_id,
      date_bin(make_interval(mins => bucket_minutes), c.checked_at, timestamptz '2000-01-01') as bucket,
      (avg(c.total_ms) filter (where c.ok))::real as avg_ms,
      avg(c.ok::int)::real                        as ok_ratio
    from public.checks c
    where c.checked_at > now() - make_interval(hours => hours)
    group by 1, 2
  ) b
  group by b.target_id
$$;

-- Incidentes = sequências de coletas falhas consecutivas (últimos 7 dias).
create or replace function public.pingboard_incidents(lim int default 15)
returns table (
  target_id     text,
  started_at    timestamptz,
  last_seen     timestamptz,
  failed_checks int,
  error         text,
  ongoing       boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with ordered as (
    select
      c.target_id, c.checked_at, c.ok, c.error,
      -- coletas falhas seguidas compartilham o mesmo número de "ok"s anteriores
      sum(case when c.ok then 1 else 0 end) over (partition by c.target_id order by c.checked_at) as grp
    from public.checks c
    where c.checked_at > now() - interval '7 days'
  ),
  fails as (
    select
      o.target_id,
      o.grp,
      min(o.checked_at)                                as started_at,
      max(o.checked_at)                                as last_seen,
      count(*)::int                                    as failed_checks,
      (array_agg(o.error order by o.checked_at desc))[1] as error
    from ordered o
    where not o.ok
    group by o.target_id, o.grp
  )
  select
    f.target_id, f.started_at, f.last_seen, f.failed_checks, f.error,
    f.last_seen = (select max(c2.checked_at) from public.checks c2 where c2.target_id = f.target_id) as ongoing
  from fails f
  order by f.started_at desc
  limit lim
$$;

revoke all on function public.pingboard_summary()                 from public;
revoke all on function public.pingboard_series(int, int)          from public;
revoke all on function public.pingboard_incidents(int)            from public;
-- Só `anon` (a chave publicável do dashboard) e `service_role`; o projeto não tem login de usuários.
grant execute on function public.pingboard_summary()              to anon, service_role;
grant execute on function public.pingboard_series(int, int)       to anon, service_role;
grant execute on function public.pingboard_incidents(int)         to anon, service_role;
