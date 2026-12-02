-- Central 26 — «O meu dia» e fichas de clientes (dados do Booknetic + observações dos barbeiros).
-- Decisões da direção (2 de dezembro de 2026): o barbeiro vê o seu dia de hoje e escreve observações; a direção vê tudo para análise;
-- dados sensíveis só com consentimento explícito do cliente registado na ficha (a base de dados recusa sem ele);
-- fichas sem visita há mais de 2 anos apagam-se (bk_limpar_antigas). Telefone visível ao barbeiro.
-- (Aplicado em produção como migração 45_fichas_clientes; ver o mesmo conteúdo lá.)
create table if not exists public.bk_fichas (
  cliente_id int primary key, nome text, telefone text, notas text not null default '', sensiveis text not null default '',
  consentimento_em timestamptz, consentimento_por uuid references public.perfis(id) on delete set null, ultima_visita date,
  atualizado_em timestamptz not null default now(), atualizado_por uuid references public.perfis(id) on delete set null
);
create table if not exists public.bk_visitas (
  marcacao_id int primary key, cliente_id int references public.bk_fichas(cliente_id) on delete cascade, staff_id int,
  perfil_id uuid references public.perfis(id) on delete set null, dia date not null, servico text, loja text,
  observacao text not null default '', produto boolean not null default false, produto_desc text not null default '',
  atualizado_em timestamptz not null default now()
);
create index if not exists bk_visitas_cliente on public.bk_visitas (cliente_id, dia desc);
create or replace function public.pode_fichas() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.e_gestor() or public.meu_departamento() = 'barbearias', false) $$;
alter table public.bk_fichas enable row level security;
alter table public.bk_visitas enable row level security;
drop policy if exists bk_fichas_acesso on public.bk_fichas;
create policy bk_fichas_acesso on public.bk_fichas for all to authenticated using (public.pode_fichas())
  with check (public.pode_fichas() and (sensiveis = '' or consentimento_em is not null));
drop policy if exists bk_visitas_acesso on public.bk_visitas;
create policy bk_visitas_acesso on public.bk_visitas for all to authenticated using (public.pode_fichas()) with check (public.pode_fichas());
drop policy if exists membro_ativo on public.bk_fichas;
create policy membro_ativo on public.bk_fichas as restrictive for all to authenticated using ((select public.e_membro())) with check ((select public.e_membro()));
drop policy if exists membro_ativo on public.bk_visitas;
create policy membro_ativo on public.bk_visitas as restrictive for all to authenticated using ((select public.e_membro())) with check ((select public.e_membro()));
revoke all on public.bk_fichas, public.bk_visitas from anon;
grant select, insert, update on public.bk_fichas, public.bk_visitas to authenticated;
revoke all on function public.pode_fichas() from public, anon;
grant execute on function public.pode_fichas() to authenticated;
create or replace function public.bk_carimbo() returns trigger language plpgsql security definer set search_path = public as $$
begin new.atualizado_em := now(); if tg_table_name = 'bk_fichas' then new.atualizado_por := auth.uid(); end if; return new; end $$;
drop trigger if exists bk_fichas_carimbo on public.bk_fichas;
create trigger bk_fichas_carimbo before insert or update on public.bk_fichas for each row execute function public.bk_carimbo();
drop trigger if exists bk_visitas_carimbo on public.bk_visitas;
create trigger bk_visitas_carimbo before insert or update on public.bk_visitas for each row execute function public.bk_carimbo();
create or replace function public.bk_limpar_antigas() returns int language sql security definer set search_path = public as $$
  with d as (delete from public.bk_fichas where coalesce(ultima_visita, atualizado_em::date) < current_date - interval '2 years' returning 1) select count(*)::int from d $$;
revoke all on function public.bk_limpar_antigas() from public, anon, authenticated;
