-- Central 26 · 38 · Avaliação das empresas (só a direção) e assistente de chamadas (Comercial)

/* ------------------------------------------------------------------
   Avaliação das empresas: números dos últimos 12 meses, introduzidos pela direção.
   O valor e o simulador de venda de quotas são calculados no ecrã (js/avaliacao.js).
   ------------------------------------------------------------------ */
create table if not exists public.aval_empresas (
  id                 uuid primary key default gen_random_uuid(),
  nome               text not null,
  tipo               text not null default 'outra' check (tipo in ('barbearia', 'produtos', 'academia', 'tech', 'outra')),
  loja_id            text references public.loj_lojas(id) on delete set null,
  ordem              int not null default 0,
  faturacao          numeric(14,2),   -- últimos 12 meses, sem IVA
  custos_pessoal     numeric(14,2),   -- salários, segurança social, comissões
  custos_espaco      numeric(14,2),   -- renda, água, luz, condomínio
  custos_mercadoria  numeric(14,2),   -- produtos e matérias-primas
  custos_outros      numeric(14,2),   -- contabilidade, software, publicidade, seguros…
  amortizacoes       numeric(14,2),   -- desgaste dos equipamentos e obras
  divida             numeric(14,2),   -- empréstimos e outras dívidas financeiras
  caixa              numeric(14,2),   -- dinheiro em caixa e no banco
  multiplo           numeric(5,2),    -- escolhido pela direção
  notas              text,
  atualizado_em      timestamptz not null default now(),
  atualizado_por     uuid references public.perfis(id) on delete set null default auth.uid()
);
alter table public.aval_empresas enable row level security;
grant select, insert, update, delete on public.aval_empresas to authenticated;
revoke all on public.aval_empresas from anon;
drop policy if exists aval_empresas_direcao on public.aval_empresas;
create policy aval_empresas_direcao on public.aval_empresas for all to authenticated using (public.e_gestor()) with check (public.e_gestor());

create or replace function public.aval_carimbo() returns trigger
language plpgsql as $$ begin new.atualizado_em := now(); new.atualizado_por := auth.uid(); return new; end $$;
drop trigger if exists aval_carimbo on public.aval_empresas;
create trigger aval_carimbo before update on public.aval_empresas for each row execute function public.aval_carimbo();

-- empresas iniciais: as barbearias (uma por loja) e as marcas do grupo
insert into public.aval_empresas (nome, tipo, loja_id, ordem)
select 'Barbearia ' || l.nome, 'barbearia', l.id, 10 + coalesce(l.ordem, 0)
  from public.loj_lojas l
 where not exists (select 1 from public.aval_empresas a where a.loja_id = l.id);
insert into public.aval_empresas (nome, tipo, ordem)
select v.nome, v.tipo, v.ordem from (values ('TwentySix', 'produtos', 1), ('26 Academy', 'academia', 2), ('26 Tech', 'tech', 3)) as v(nome, tipo, ordem)
 where not exists (select 1 from public.aval_empresas a where a.tipo = v.tipo and a.loja_id is null);

-- Vendas dos últimos 12 meses no SAF-T importado, para a direção comparar (TwentySix e 26 Tech)
create or replace function public.aval_vendas_saft() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_ate date; v_de date;
begin
  if not public.e_gestor() then raise exception 'Só a direção.'; end if;
  select max(data) into v_ate from public.crm_vendas;
  if v_ate is null then return null; end if;
  v_de := (v_ate - interval '12 months')::date + 1;
  return jsonb_build_object(
    'de', greatest(v_de, (select min(data) from public.crm_vendas)), 'ate', v_ate,
    'produtos', (select coalesce(round(sum(v.valor), 2), 0) from public.crm_vendas v left join public.crm_produtos p on p.codigo = v.produto_codigo
                  where v.data between v_de and v_ate and coalesce(p.linha, '') <> 'tech'),
    'tech', (select coalesce(round(sum(v.valor), 2), 0) from public.crm_vendas v join public.crm_produtos p on p.codigo = v.produto_codigo
              where v.data between v_de and v_ate and p.linha = 'tech'));
end $$;
revoke execute on function public.aval_vendas_saft() from public, anon;
grant execute on function public.aval_vendas_saft() to authenticated;

/* ------------------------------------------------------------------
   Assistente de chamadas: guarda só o resumo de cada chamada (o áudio e a transcrição não ficam guardados).
   ------------------------------------------------------------------ */
create table if not exists public.crm_chamadas (
  id             uuid primary key default gen_random_uuid(),
  cliente_id     uuid not null references public.crm_clientes(id) on delete cascade,
  autor_id       uuid references public.perfis(id) on delete set null default auth.uid(),
  criado_em      timestamptz not null default now(),
  duracao_seg    int,
  modo           text not null default 'ouvir' check (modo in ('ouvir', 'notas')),
  resumo         jsonb not null default '{}'::jsonb,
  proximo_passo  text,
  data_proximo   date,
  tarefa_id      uuid
);
create index if not exists crm_chamadas_cliente on public.crm_chamadas (cliente_id, criado_em desc);
alter table public.crm_chamadas enable row level security;
grant select, insert, update, delete on public.crm_chamadas to authenticated;
revoke all on public.crm_chamadas from anon;
drop policy if exists crm_chamadas_ver on public.crm_chamadas;
create policy crm_chamadas_ver on public.crm_chamadas for select to authenticated using (public.pode_crm());
drop policy if exists crm_chamadas_criar on public.crm_chamadas;
create policy crm_chamadas_criar on public.crm_chamadas for insert to authenticated with check (public.pode_crm() and autor_id = auth.uid());
drop policy if exists crm_chamadas_mudar on public.crm_chamadas;
create policy crm_chamadas_mudar on public.crm_chamadas for update to authenticated using (autor_id = auth.uid() or public.e_gestor()) with check (public.pode_crm());
drop policy if exists crm_chamadas_apagar on public.crm_chamadas;
create policy crm_chamadas_apagar on public.crm_chamadas for delete to authenticated using (autor_id = auth.uid() or public.e_gestor());
