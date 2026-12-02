-- Central 26 — correções de segurança (relatório de 2 de dezembro de 2026).
-- 1. Barreira global: uma conta desativada não lê nem escreve em nenhuma tabela, mesmo com uma sessão ainda válida.
-- 2. Verificações que podiam dar «indefinido» (NULL) e deixar passar: prazos sem responsável e tarefas sem responsável.
-- 3. Aprovação de propostas da IA: volta a confirmar que quem aprova tem autoridade sobre a tarefa e está ativo.
-- 4. Funções por identidade (responsável de loja, os meus números) exigem conta ativa.

-- ---------------------------------------------------------------------
-- 1. Barreira global (política restritiva: soma-se às outras com «e», nunca alarga o acesso)
--    A tabela perfis fica de fora: quem foi desativado ainda lê o próprio perfil, para a app lhe dizer que a conta está desativada.
--    (select public.e_membro()) é calculado uma vez por pedido, não linha a linha.
-- ---------------------------------------------------------------------
do $$
declare t record;
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity and c.relname <> 'perfis'
  loop
    execute format('drop policy if exists membro_ativo on public.%I', t.relname);
    execute format('create policy membro_ativo on public.%I as restrictive for all to authenticated using ((select public.e_membro())) with check ((select public.e_membro()))', t.relname);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 2a. Prazos: «sem permissão e sem responsável» passa a ser recusado (antes dava NULL e não recusava)
-- ---------------------------------------------------------------------
create or replace function public.prz_tratar(p_prazo uuid, p_proxima date default null, p_nota text default '') returns public.prz_prazos
language plpgsql security definer set search_path = public as $$
declare pz public.prz_prazos; novo public.prz_prazos; v_data date;
begin
  select * into pz from public.prz_prazos where id = p_prazo for update;
  if pz.id is null then raise exception 'Este prazo já não existe.'; end if;
  if not coalesce(public.pode_prazos() or (public.e_membro() and pz.responsavel_id = auth.uid()), false) then raise exception 'Sem acesso a este prazo.'; end if;
  if pz.estado <> 'ativo' then raise exception 'Este prazo já foi tratado.'; end if;
  update public.prz_prazos set estado = 'tratado', tratado_em = now(), tratado_por = auth.uid(), tratado_nota = left(coalesce(p_nota, ''), 500)
   where id = pz.id returning * into pz;
  v_data := coalesce(p_proxima, case pz.repetir
              when 'mensal' then pz.data + interval '1 month' when 'trimestral' then pz.data + interval '3 months'
              when 'semestral' then pz.data + interval '6 months' when 'anual' then pz.data + interval '1 year'
              when 'bienal' then pz.data + interval '2 years' end);
  if v_data is null then return pz; end if;
  insert into public.prz_prazos (tipo, titulo, viatura_id, entidade, referencia, data, valor, repetir, avisar_dias, km_limite, responsavel_id, notas, anterior_id, criado_por)
  values (pz.tipo, pz.titulo, pz.viatura_id, pz.entidade, pz.referencia, v_data, pz.valor, pz.repetir, pz.avisar_dias, null, pz.responsavel_id, pz.notas, pz.id, auth.uid())
  returning * into novo;
  return novo;
end $$;

-- ---------------------------------------------------------------------
-- 2b. Tarefas: ver_tarefa devolve sempre verdadeiro ou falso, e só para contas ativas
-- ---------------------------------------------------------------------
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
    and not (coalesce(p_valores, false) and public.e_restrito()),
  false)
$$;

-- ---------------------------------------------------------------------
-- 3. Decidir uma proposta: quem aprova tem de estar ativo e, numa tarefa existente, tem de a poder ver
-- ---------------------------------------------------------------------
create or replace function public.ia_proposta_decidir(p_id uuid, p_aprovar boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  r public.ia_propostas%rowtype;
  v_dest public.perfis%rowtype;
  v_tar public.tarefas%rowtype;
  v_id uuid;
begin
  if not public.e_membro() then raise exception 'A tua conta está desativada.'; end if;
  select * into r from public.ia_propostas where id = p_id for update;
  if not found then raise exception 'Proposta não encontrada.'; end if;
  if not coalesce(r.aprovador_id = eu or public.e_gestor(), false) then raise exception 'Só % pode decidir esta proposta.', (select nome from public.perfis where id = r.aprovador_id); end if;
  if r.estado <> 'pendente' then raise exception 'Esta proposta já foi decidida.'; end if;
  if not p_aprovar then
    update public.ia_propostas set estado = 'recusada', decidido_por = eu, decidido_em = now() where id = p_id;
    return null;
  end if;
  select * into v_dest from public.perfis where id = r.destinatario_id;
  if not coalesce(v_dest.ativo, false) then raise exception 'A conta de % está desativada.', coalesce(v_dest.nome, 'esta pessoa'); end if;
  -- quem aprova tem de continuar a ter autoridade sobre o destinatário (as mesmas regras de quando a proposta foi pedida)
  if not coalesce(public.e_gestor() or public.e_supervisor_de(v_dest.id) or public.pode_atribuir(v_dest.id), false) then
    raise exception 'Não tens autoridade para atribuir trabalho a %.', v_dest.nome;
  end if;
  if r.tipo = 'tarefa' then
    select * into v_tar from public.tarefas where id = r.tarefa_id;
    if v_tar.id is null or not public.ver_tarefa(v_tar.responsavel_id, v_tar.criado_por, v_tar.departamento_id, v_tar.tem_valores) then
      raise exception 'Não tens acesso a esta tarefa.';
    end if;
  end if;

  perform set_config('central26.sistema', '1', true);
  if r.tipo = 'nova' then
    insert into public.tarefas (titulo, notas, marca, departamento_id, prioridade, prazo, responsavel_id)
    values (r.titulo, r.notas, r.marca, v_dest.departamento_id, r.prioridade, r.prazo, v_dest.id)
    returning id into v_id;
  elsif r.tipo = 'tarefa' then
    update public.tarefas set responsavel_id = v_dest.id, prazo = coalesce(r.prazo, prazo), prioridade = r.prioridade
     where id = r.tarefa_id and estado <> 'concluido' returning id into v_id;
    if v_id is null then perform set_config('central26.sistema', '', true); raise exception 'A tarefa já foi concluída ou apagada.'; end if;
  else
    update public.mk_publicacoes set responsavel_id = v_dest.id
     where id = r.publicacao_id and estado not in ('publicado','cancelado') returning id into v_id;
    if v_id is null then perform set_config('central26.sistema', '', true); raise exception 'A publicação já foi publicada, cancelada ou apagada.'; end if;
  end if;
  perform set_config('central26.sistema', '', true);

  update public.ia_propostas set estado = 'aprovada', decidido_por = eu, decidido_em = now(),
         tarefa_id = case when r.tipo = 'nova' then v_id else tarefa_id end
   where id = p_id;
  return v_id;
end $$;
revoke all on function public.ia_proposta_decidir(uuid, boolean) from public, anon;
grant execute on function public.ia_proposta_decidir(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Funções por identidade: só contas ativas
-- ---------------------------------------------------------------------
create or replace function public.e_resp_loja(p_loja text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.e_gestor() or (public.e_membro() and exists (select 1 from public.loj_lojas where id = p_loja and responsavel_id = auth.uid())), false)
$$;

do $$
declare d text;
begin
  -- bar_meus_numeros (script 39): só devolve dados a contas ativas
  select pg_get_functiondef('public.bar_meus_numeros(date, date)'::regprocedure) into d;
  if position('and public.e_membro()' in d) = 0 then
    d := replace(d, 'from public.bar_alias where perfil_id = auth.uid())', 'from public.bar_alias where perfil_id = auth.uid() and public.e_membro())');
    execute d;
  end if;
end $$;
