-- Central 26 — teste dos eventos e bilhetes (script 50). Corre no SQL Editor; termina SEMPRE com «RESULTADO: …», que desfaz tudo.
-- Esperado: barb (sem ser porteiro) vê eventos=0, entrada recusada, codigo_lido=recusado;
-- porteiro vê eventos=1, primeira leitura ok, segunda ja_entrou, código falso invalido, anular de outro recusado;
-- gestor (aal2) vê todos os bilhetes, anula a entrada; anon só lê pela função pública (tabela recusada).
do $t$
declare adm uuid; barb uuid; ev uuid; bil uuid; cod text; r text := ''; n int; j jsonb;
begin
  select id into adm from perfis where papel in ('ceo','admin') and ativo limit 1;
  select id into barb from perfis where papel not in ('ceo','admin') and ativo and departamento_id = 'barbearias' limit 1;
  select id into ev from ev_eventos where ativo order by criado_em limit 1;
  select b.id, b.codigo into bil, cod from ev_bilhetes b where b.evento_id = ev and b.estado = 'valido' and b.entrada_em is null limit 1;

  -- 1) barbeiro que não é porteiro
  perform set_config('request.jwt.claims', json_build_object('sub', barb, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from ev_eventos; r := r || ' barb: eventos=' || n;
  begin perform public.ev_entrada(ev, cod); r := r || ' entrada=PASSOU'; exception when others then r := r || ' entrada=recusada'; end;
  begin perform codigo from ev_bilhetes limit 1; r := r || ' codigo_lido=PASSOU'; exception when others then r := r || ' codigo_lido=recusado'; end;
  execute 'reset role';

  -- 2) o mesmo barbeiro como porteiro
  update ev_eventos set porteiros = array[barb] where id = ev;
  perform set_config('request.jwt.claims', json_build_object('sub', barb, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from ev_eventos; r := r || ' | porteiro: eventos=' || n;
  j := public.ev_entrada(ev, 'C26-' || cod); r := r || ' 1a=' || (j->>'resultado');
  j := public.ev_entrada(ev, cod); r := r || ' 2a=' || (j->>'resultado');
  j := public.ev_entrada(ev, 'C26-AAAAAAAAAAAAAAAA'); r := r || ' falso=' || (j->>'resultado');
  execute 'reset role';

  -- 3) gestor
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from ev_bilhetes; r := r || ' | gestor: bilhetes=' || n;
  j := public.ev_entrada_manual(bil, true); r := r || ' anular=' || (j->>'resultado');
  begin update ev_bilhetes set entrada_em = now() where id = bil; get diagnostics n = row_count; r := r || ' update_direto=' || n; exception when others then r := r || ' update_direto=recusado'; end;
  execute 'reset role';

  -- 4) sem sessão
  perform set_config('request.jwt.claims', '', true);
  execute 'set local role anon';
  begin perform count(*) from ev_bilhetes; r := r || ' | anon: tabela=PASSOU'; exception when others then r := r || ' | anon: tabela=recusada'; end;
  begin perform public.ev_entrada(ev, cod); r := r || ' entrada=PASSOU'; exception when others then r := r || ' entrada=recusada'; end;
  execute 'reset role';
  raise exception 'RESULTADO:%', r;
end $t$;
