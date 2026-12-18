-- Teste do script 65 (tarefa semanal «Clientes a contactar»). Corre dentro de uma transação que é desfeita no fim.
do $$
declare a uuid; b uuid; n int; tit text; pz date; neg text := 'ok'; r text; nada uuid;
        wem uuid := (select id from public.perfis where departamento_id = 'comercial' limit 1);
begin
  delete from public.configuracao where chave = 'crm_semana_resp';
  nada := public.crm_semana_criar();                      -- desligada: não cria nada
  insert into public.configuracao(chave, valor) values ('crm_semana_resp', wem::text);
  a := public.crm_semana_criar();
  b := public.crm_semana_criar();                         -- a segunda chamada devolve a mesma
  select jsonb_array_length(t.checklist), t.titulo, t.prazo into n, tit, pz from public.tarefas t where t.id = a;
  perform set_config('request.jwt.claims', json_build_object('sub', wem::text, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform public.crm_semana_agora(); neg := 'NAO RECUSOU'; exception when others then neg := 'recusado'; end;
  begin perform public.crm_semana_lista(10); r := 'lista ABERTA'; exception when others then r := 'lista fechada'; end;
  reset role;
  raise exception 'RESULTADO: desligada=% igual=% itens=% titulo=% prazo=% comercial_agora=% %', coalesce(nada::text, 'nada'), a = b, n, tit, pz, neg, r;
end $$;
