-- Central 26 — teste de permissões do script 47.
-- Corre no SQL Editor do Supabase (de preferência numa cópia da base). Termina SEMPRE com o erro «RESULTADO: …»:
-- o erro é de propósito e desfaz tudo, por isso nada fica gravado. Cada verificação corre com o papel authenticated
-- e com a identidade de uma conta real (barbeiro, responsável de loja, direção, faturador), não com service_role.
-- Usa as contas que existirem na base: se faltar alguma (p. ex. nenhum barbeiro limitado), o resultado indica-o.

do $t$
declare barb uuid; resp uuid; gest uuid; r text := ''; n int; v text; rid uuid; did uuid; loja_resp text;
begin
  select id into barb from perfis where booknetic_staff_id is not null and departamento_id='barbearias' and papel not in ('ceo','admin') and ativo and restrito
    and id not in (select responsavel_id from loj_lojas where responsavel_id is not null) limit 1;
  select id into gest from perfis where papel='admin' and ativo limit 1;
  select responsavel_id, id into resp, loja_resp from loj_lojas where id='morro';
  -- barbeiro
  perform set_config('request.jwt.claims', json_build_object('sub', barb, 'role','authenticated', 'aal','aal2')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from bar_regras; r := r || ' barb_le_regras=' || n;
  update bar_regras set metas='{"morro":1}' where id=1; get diagnostics n = row_count; r := r || ' barb_muda_regras=' || n;
  insert into bar_reclamacoes(loja_id, descricao) values ('madalena', 'Cliente queixou-se do tempo de espera') returning id into rid; r := r || ' barb_cria_recl=ok';
  select count(*) into n from bar_reclamacoes where id=rid; r := r || ' barb_ve_sua=' || n;
  begin insert into bar_descontos(loja_id, tipo, valor, desconto, motivo) values ('madalena','produto',20,2,'teste'); r := r || ' barb_desconto=PASSOU'; exception when others then r := r || ' barb_desconto=recusado'; end;
  begin insert into bar_aceitacoes(versao) values ('1.0'); r := r || ' barb_aceita_antes=PASSOU'; exception when others then r := r || ' barb_aceita_antes=recusado'; end;
  begin insert into bar_checklists(loja_id, dia, tipo) values ('madalena', current_date, 'abertura'); r := r || ' barb_checklist=PASSOU'; exception when others then r := r || ' barb_checklist=recusado'; end;
  execute 'reset role';
  -- responsável do Jardim do Morro
  perform set_config('request.jwt.claims', json_build_object('sub', resp, 'role','authenticated', 'aal','aal2')::text, true);
  execute 'set local role authenticated';
  insert into bar_checklists(loja_id, dia, tipo, feitos, total) values ('morro', current_date, 'fecho', '["a"]', 5); r := r || ' resp_checklist=ok';
  insert into bar_descontos(loja_id, tipo, valor, desconto, motivo, admin_em) values ('morro','produto',20,2,'cliente habitual', now()) returning id into did;
  select fora_regra::text || '/' || (admin_em is null)::text into v from bar_descontos where id=did; r := r || ' resp_desc10%(fora/semadmin)=' || v;
  insert into bar_descontos(loja_id, tipo, valor, desconto, motivo) values ('morro','produto',200,20,'produto com defeito') returning id into did;
  select fora_regra::text into v from bar_descontos where id=did; r := r || ' resp_desc20€fora=' || v;
  select count(*) into n from bar_reclamacoes where id=rid; r := r || ' resp_morro_ve_recl_madalena=' || n;
  execute 'reset role';
  -- direção
  perform set_config('request.jwt.claims', json_build_object('sub', gest, 'role','authenticated', 'aal','aal2')::text, true);
  execute 'set local role authenticated';
  update bar_regras set premios_aprovados_em = now() where id=1;
  select (premios_aprovados_em is not null)::text into v from bar_regras; r := r || ' gest_aprova=' || v;
  update bar_regras set metas='{"morro":12000}' where id=1;
  select (premios_aprovados_em is null)::text into v from bar_regras; r := r || ' mudar_volta_por_aprovar=' || v;
  update bar_regras set regulamento_publicado_em = now() where id=1;
  update bar_descontos set admin_em = now() where id=did; select (admin_por = gest)::text into v from bar_descontos where id=did; r := r || ' gest_autoriza=' || v;
  begin update bar_regras set regulamento = jsonb_set(regulamento, '{texto}', '"x"') where id=1; r := r || ' muda_texto_publicado=PASSOU'; exception when others then r := r || ' muda_texto_publicado=[' || sqlerrm || ']'; end;
  begin update bar_reclamacoes set estado='encerrada' where id=rid; r := r || ' encerrar_sem_resultado=PASSOU'; exception when others then r := r || ' encerrar_sem_resultado=[' || sqlerrm || ']'; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', barb, 'role','authenticated', 'aal','aal2')::text, true);
  execute 'set local role authenticated';
  begin insert into bar_aceitacoes(versao) values ('1.0'); r := r || ' barb_aceita_publicado=ok'; exception when others then r := r || ' barb_aceita_publicado=[' || sqlerrm || ']'; end;
  begin insert into bar_aceitacoes(versao) values ('9.9'); r := r || ' barb_aceita_outra=PASSOU'; exception when others then r := r || ' barb_aceita_outra=recusado'; end;
  execute 'reset role';
  raise exception 'RESULTADO:%', r;
end $t$;
