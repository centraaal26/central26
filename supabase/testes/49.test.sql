-- Central 26 — teste da verificação em 2 passos (script 49). Corre no SQL Editor; termina SEMPRE com «RESULTADO: …»,
-- que desfaz tudo. Esperado: adm_aal1 com gestor=false, membro=false, tarefas=0, perfis_visiveis=1, fin=0, muda_outros=0;
-- adm_aal2 com gestor=true e dados; barb_aal1 com membro=true; sem_user com mfa_ok=true.
do $t$
declare adm uuid; barb uuid; r text := ''; n int;
begin
  select id into adm from perfis where papel='admin' and ativo limit 1;
  select id into barb from perfis where papel not in ('ceo','admin') and ativo and departamento_id='barbearias' limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated', 'aal','aal1')::text, true);
  execute 'set local role authenticated';
  r := r || ' adm_aal1: gestor=' || public.e_gestor() || ' membro=' || public.e_membro();
  select count(*) into n from tarefas; r := r || ' tarefas=' || n;
  select count(*) into n from perfis; r := r || ' perfis_visiveis=' || n;
  select count(*) into n from fin_barbeiros; r := r || ' fin=' || n;
  begin update perfis set cargo = cargo where id <> adm; get diagnostics n = row_count; r := r || ' muda_outros=' || n; exception when others then r := r || ' muda_outros=recusado'; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated', 'aal','aal2')::text, true);
  execute 'set local role authenticated';
  r := r || ' | adm_aal2: gestor=' || public.e_gestor();
  select count(*) into n from tarefas; r := r || ' tarefas=' || n;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', barb, 'role','authenticated', 'aal','aal1')::text, true);
  execute 'set local role authenticated';
  r := r || ' | barb_aal1: membro=' || public.e_membro();
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  r := r || ' | sem_user: mfa_ok=' || public.mfa_ok();
  raise exception 'RESULTADO:%', r;
end $t$;
