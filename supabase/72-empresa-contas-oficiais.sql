-- Central 26 — v1.72: ficha da empresa e contas oficiais (só a direção).
-- Os dados vêm de fontes oficiais (ex.: Relatório do Próprio da Informa D&B, IES) e entram só na base de dados, nunca no repositório.

create table if not exists public.emp_empresas (
  nif text primary key,
  nome text not null,
  dados jsonb not null default '{}'::jsonb,       -- morada, CAE, capital, sócios, gerência, marcas, certificações, atos, incidentes…
  fonte text,                                     -- ex.: «Relatório do Próprio · Informa D&B»
  fonte_data date,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references public.perfis(id) on delete set null
);

create table if not exists public.emp_contas (
  nif text not null references public.emp_empresas(nif) on delete cascade,
  ano int not null check (ano between 2000 and 2100),
  vendas numeric(14,2),            -- vendas e prestações de serviços
  vendas_nacional numeric(14,2),
  vendas_internacional numeric(14,2),
  vendas_ue numeric(14,2),
  vendas_fora_ue numeric(14,2),
  compras_fse numeric(14,2),       -- compras e fornecimentos e serviços externos
  compras_nacional numeric(14,2),
  compras_internacional numeric(14,2),
  compras_ue numeric(14,2),
  compras_fora_ue numeric(14,2),
  resultado_liquido numeric(14,2),
  empregados int,
  fonte text,
  atualizado_em timestamptz not null default now(),
  primary key (nif, ano)
);

alter table public.emp_empresas enable row level security;
alter table public.emp_contas enable row level security;

drop policy if exists emp_empresas_direcao on public.emp_empresas;
create policy emp_empresas_direcao on public.emp_empresas for all to authenticated using (public.pode_financeiro()) with check (public.pode_financeiro());
drop policy if exists membro_ativo on public.emp_empresas;
create policy membro_ativo on public.emp_empresas as restrictive for all to authenticated using ((select public.e_membro())) with check ((select public.e_membro()));

drop policy if exists emp_contas_direcao on public.emp_contas;
create policy emp_contas_direcao on public.emp_contas for all to authenticated using (public.pode_financeiro()) with check (public.pode_financeiro());
drop policy if exists membro_ativo on public.emp_contas;
create policy membro_ativo on public.emp_contas as restrictive for all to authenticated using ((select public.e_membro())) with check ((select public.e_membro()));

revoke all on public.emp_empresas, public.emp_contas from anon;
grant select, insert, update, delete on public.emp_empresas, public.emp_contas to authenticated;
