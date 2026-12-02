-- Central 26 — segurança, 2.ª ronda (análise de 2 de dezembro de 2026 sobre a 1.48.0).
-- (Aplicado em produção como migração 46_seguranca_2.)

-- 1. Fichas de clientes: o barbeiro deixa de ter acesso direto às tabelas.
--    Lê e grava só pela função «booknetic» (ações «dia» e «guardar»), que confirma no Booknetic que a marcação é do seu dia de hoje
--    e define no servidor o cliente, a marcação, o barbeiro e o dia. A direção continua a ler tudo diretamente, para análise.
drop policy if exists bk_fichas_acesso on public.bk_fichas;
create policy bk_fichas_acesso on public.bk_fichas for select to authenticated using (public.e_gestor());
drop policy if exists bk_visitas_acesso on public.bk_visitas;
create policy bk_visitas_acesso on public.bk_visitas for select to authenticated using (public.e_gestor());
revoke insert, update, delete on public.bk_fichas, public.bk_visitas from authenticated;
grant select on public.bk_fichas, public.bk_visitas to authenticated;
-- dados de saúde só com consentimento registado, também nas gravações feitas pelo servidor
alter table public.bk_fichas drop constraint if exists bk_fichas_consentimento;
alter table public.bk_fichas add constraint bk_fichas_consentimento check (sensiveis = '' or consentimento_em is not null);
-- quem gravou: a conta da sessão ou, nas gravações do servidor, a que a função indica
create or replace function public.bk_carimbo() returns trigger language plpgsql security definer set search_path = public as $$
begin new.atualizado_em := now(); if tg_table_name = 'bk_fichas' then new.atualizado_por := coalesce(auth.uid(), new.atualizado_por); end if; return new; end $$;

-- 4. Faturador: uma conta desativada deixa de contar como faturador, e as funções das proformas recusam-na logo à entrada.
create or replace function public.e_faturador() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.e_membro() and (select faturador = auth.uid() from public.com_config where id = 1), false)
$$;
do $$
declare f text;
begin
  foreach f in array array['public.com_proforma_faturar(uuid,text)', 'public.com_proforma_cancelar(uuid)'] loop
    if position('e_membro()' in pg_get_functiondef(f::regprocedure)) = 0 then
      execute regexp_replace(pg_get_functiondef(f::regprocedure), '\nbegin\n',
        E'\nbegin\n  if not public.e_membro() then raise exception ''A tua conta está desativada.''; end if;\n');
    end if;
  end loop;
end $$;

-- 5. Histórico: a conta limitada não vê versões com euros de outros departamentos, nem nos registos de que é autora.
drop policy if exists historico_ler on public.historico;
create policy historico_ler on public.historico for select to authenticated using (
  public.e_membro()
  and not (public.e_restrito() and public.tem_euros(coalesce(antes::text, '') || ' ' || coalesce(depois::text, '')))
  and (public.e_gestor() or autor_id = auth.uid() or (acao = 'alterado' and public.pode_ver_registo(tabela, registo_id)))
);
