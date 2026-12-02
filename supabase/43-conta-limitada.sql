-- Central 26 — conta limitada (decisão da direção, 2 de dezembro de 2026, opção B):
-- quem tem acesso limitado vê os valores em euros do SEU departamento e nunca os dos outros.
-- O histórico de alterações é mais estrito: a uma conta limitada não mostra versões com valores em euros
-- (uma versão antiga podia ter um valor que entretanto foi retirado da ficha).

-- tarefas: os euros só escondem quando a tarefa é de outro departamento
create or replace function public.ver_tarefa(p_resp uuid, p_criador uuid, p_dep text, p_valores boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    public.e_membro()
    and (public.e_gestor()
         or p_resp = auth.uid()
         or p_criador = auth.uid()
         or public.e_supervisor_de(p_resp)
         or (p_dep = public.meu_departamento()
             and (public.meu_papel() = 'chefe' or p_resp is null) and not public.e_restrito()))
    and not (coalesce(p_valores, false) and public.e_restrito() and p_dep is distinct from public.meu_departamento()),
  false)
$$;

-- Marketing: uma conta limitada do próprio Marketing vê os valores do Marketing
drop policy if exists mk_publicacoes_acesso on public.mk_publicacoes;
create policy mk_publicacoes_acesso on public.mk_publicacoes for all to authenticated
  using (public.pode_marketing() and not (tem_valores and public.e_restrito() and public.meu_departamento() is distinct from 'marketing'))
  with check (public.pode_marketing());
drop policy if exists mk_documentos_acesso on public.mk_documentos;
create policy mk_documentos_acesso on public.mk_documentos for all to authenticated
  using (public.pode_marketing() and not (tem_valores and public.e_restrito() and public.meu_departamento() is distinct from 'marketing'))
  with check (public.pode_marketing());

-- histórico: conta limitada nunca vê versões com euros
drop policy if exists historico_ler on public.historico;
create policy historico_ler on public.historico for select to authenticated
  using (public.e_membro() and (
    public.e_gestor() or autor_id = auth.uid()
    or (acao = 'alterado' and public.pode_ver_registo(tabela, registo_id)
        and not (public.e_restrito() and public.tem_euros(coalesce(antes::text, '') || ' ' || coalesce(depois::text, ''))))
  ));
