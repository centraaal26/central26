-- Teste do script 73 (back office da app). Corre dentro de uma transação que é desfeita no fim (termina sempre com «RESULTADO: …»).
-- Precisa de uma conta da direção (admin ou ceo) e de uma conta sem esse papel.
do $$
declare
  ges uuid := (select id from public.perfis where papel in ('admin','ceo') and ativo is not false limit 1);
  out_ uuid := (select id from public.perfis where papel not in ('admin','ceo') limit 1);
  m1 uuid; m2 uuid; c uuid; n int; f1 int; f2 int; dup text := 'NAO RECUSOU'; outro text; leitura int; av3 text := 'NAO RECUSOU'; msgs int; pts int;
  amanha timestamptz := ((now() at time zone 'Europe/Lisbon')::date + 1 + time '10:00') at time zone 'Europe/Lisbon';
begin
  insert into public.app_barbeiros (id, nome, loja_id) values ('teste-b', 'Barbeiro Teste', 'madalena');
  perform set_config('request.jwt.claims', json_build_object('sub', ges::text, 'role', 'authenticated')::text, true);
  set local role authenticated;
  m1 := public.app_marcar_telefone(null, 'Cliente Teste', '912 000 000', 14, 3, 'teste-b', 'cc', amanha);
  select cliente_id into c from public.app_marcacoes where id = m1;
  begin perform public.app_marcar_telefone(c, null, null, null, null, 'teste-b', 'bc', amanha + interval '15 minutes'); exception when others then dup := 'recusado'; end;
  m2 := public.app_marcar_telefone(c, null, null, null, null, 'teste-b', 'cc', amanha + interval '30 minutes');
  perform public.app_mudar_hora(m2, amanha + interval '2 hours');
  perform public.app_desmarcar(m1, 'Barbeiro doente', true);
  f1 := public.app_marcar_falta(m2);
  f2 := public.app_perdoar_falta(c, 'avisou');
  perform public.app_ajustar_pontos(c, 5, 'visita não registada');
  select coalesce(sum(pontos), 0) into pts from public.app_pontos where cliente_id = c;
  update public.app_clientes set tem_app = true, aceita_novidades = true where id = c;
  perform public.app_enviar_aviso('Um', 'Texto um', 'todos');
  perform public.app_enviar_aviso('Dois', 'Texto dois', 'todos');
  begin perform public.app_enviar_aviso('Tres', 'Texto tres', 'todos'); exception when others then av3 := 'recusado'; end;
  select count(*) into msgs from public.app_mensagens where cliente_id = c;
  -- conta sem papel de direção: não vê nem faz nada
  perform set_config('request.jwt.claims', json_build_object('sub', out_::text, 'role', 'authenticated')::text, true);
  select count(*) into leitura from public.app_clientes;
  begin perform public.app_desmarcar(m2, 'x', false); outro := 'NAO RECUSOU'; exception when others then outro := 'recusado'; end;
  reset role;
  raise exception 'RESULTADO: sobrepor=% faltas_depois_falta=% faltas_depois_perdoar=% pontos=% terceiro_aviso=% mensagens=% outro_le=% outro_desmarca=%',
    dup, f1, f2, pts, av3, msgs, leitura, outro;
end $$;
