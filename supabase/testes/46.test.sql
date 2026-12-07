-- Central 26 — teste de permissões do script 46.
-- Corre no SQL Editor do Supabase (de preferência numa cópia da base). Termina SEMPRE com o erro «RESULTADO: …»:
-- o erro é de propósito e desfaz tudo, por isso nada fica gravado. Cada verificação corre com o papel authenticated
-- e com a identidade de uma conta real (barbeiro, responsável de loja, direção, faturador), não com service_role.
-- Usa as contas que existirem na base: se faltar alguma (p. ex. nenhum barbeiro limitado), o resultado indica-o.

do $t$
declare barb uuid; gest uuid; fat uuid; r text := ''; n int; hid bigint;
begin
  select id into barb from perfis where booknetic_staff_id is not null and departamento_id='barbearias' and papel not in ('ceo','admin') and ativo and restrito limit 1;
  select id into gest from perfis where papel='admin' and ativo limit 1;
  select faturador into fat from com_config where id=1;
  insert into bk_fichas(cliente_id, nome, notas) values (-1, 'Teste', 'x');
  insert into bk_visitas(marcacao_id, cliente_id, dia) values (-1, -1, current_date);
  select coalesce(max(id),0)+1000000 into hid from historico;
  insert into historico(id, tabela, registo_id, acao, antes, depois, autor_id) values (hid, 'com_proformas', 'x', 'alterado', '{"total":"120 €"}', '{"total":"130 €"}', barb);
  perform set_config('request.jwt.claims', json_build_object('sub', barb, 'role','authenticated', 'aal','aal2')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from bk_fichas; r := r || ' barb_fichas=' || n;
  select count(*) into n from bk_visitas; r := r || ' barb_visitas=' || n;
  begin insert into bk_fichas(cliente_id, nome) values (-2,'y'); r := r || ' barb_insert=PASSOU'; exception when others then r := r || ' barb_insert=recusado(' || sqlstate || ')'; end;
  begin update bk_fichas set notas='z' where cliente_id=-1; get diagnostics n = row_count; r := r || ' barb_update=' || n; exception when others then r := r || ' barb_update=recusado(' || sqlstate || ')'; end;
  select count(*) into n from historico where id=hid; r := r || ' barb_hist_autor=' || n;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', gest, 'role','authenticated', 'aal','aal2')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from bk_fichas where cliente_id=-1; r := r || ' gest_fichas=' || n;
  select count(*) into n from bk_visitas where marcacao_id=-1; r := r || ' gest_visitas=' || n;
  begin update bk_fichas set notas='z' where cliente_id=-1; get diagnostics n = row_count; r := r || ' gest_update=' || n; exception when others then r := r || ' gest_update=recusado(' || sqlstate || ')'; end;
  select count(*) into n from historico where id=hid; r := r || ' gest_hist=' || n;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  update perfis set ativo=false where id=fat;
  perform set_config('request.jwt.claims', json_build_object('sub', fat, 'role','authenticated', 'aal','aal2')::text, true);
  execute 'set local role authenticated';
  r := r || ' fatInativo_e_faturador=' || public.e_faturador();
  begin perform public.com_proforma_cancelar(gen_random_uuid()); r := r || ' fatInativo_cancelar=PASSOU'; exception when others then r := r || ' fatInativo_cancelar=[' || sqlerrm || ']'; end;
  begin perform public.com_proforma_faturar(gen_random_uuid(), 'X'); r := r || ' fatInativo_faturar=PASSOU'; exception when others then r := r || ' fatInativo_faturar=[' || sqlerrm || ']'; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  update perfis set ativo=true where id=fat;
  perform set_config('request.jwt.claims', json_build_object('sub', fat, 'role','authenticated', 'aal','aal2')::text, true);
  execute 'set local role authenticated';
  r := r || ' fatAtivo_e_faturador=' || public.e_faturador();
  begin perform public.com_proforma_cancelar(gen_random_uuid()); r := r || ' fatAtivo_cancelar=PASSOU'; exception when others then r := r || ' fatAtivo_cancelar=[' || sqlerrm || ']'; end;
  execute 'reset role';
  raise exception 'RESULTADO:%', r;
end $t$;
