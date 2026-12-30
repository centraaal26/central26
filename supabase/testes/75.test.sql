-- Teste do script 75 (API da app). Corre como a função do servidor (sem sessão). Desfeito no fim (termina com «RESULTADO: …»).
do $$
declare
  dia date := (now() at time zone 'Europe/Lisbon')::date + 1;
  c1 uuid; c2 uuid; n1 boolean; n2 boolean; n3 boolean; mesmo text; h int; tem9 text; tem10 text; almoco text;
  m1 uuid; m2 uuid; m3 uuid; dup text := 'NAO RECUSOU'; terceira text := 'NAO RECUSOU'; tarde text; cedo text; vaga int; pts int; aval2 text := 'NAO RECUSOU';
  fora text := 'NAO RECUSOU'; anos text := 'NAO RECUSOU';
  ini timestamptz;
begin
  while extract(dow from dia) in (0, 1) loop dia := dia + 1; end loop;
  insert into public.app_barbeiros (id, nome, loja_id, ordem) values ('teste-a', 'Barbeiro A', 'madalena', 1), ('teste-b', 'Barbeiro B', 'madalena', 2);
  update public.app_barbeiros set ativo = false where loja_id = 'madalena' and id not in ('teste-a','teste-b');
  -- entrar: cria e depois encontra o mesmo cliente pelo telemóvel (com ou sem indicativo)
  select cliente_id, novo into c1, n1 from public.app_api_entrar('912 000 111');
  select case when cliente_id = c1 then 'sim' else 'nao' end, novo into mesmo, n2 from public.app_api_entrar('+351912000111');
  perform public.app_api_perfil(c1, '{"nome":"Cliente Um","aniv_dia":3,"aniv_mes":4,"aceita_parabens":true}');
  select novo into n3 from public.app_api_entrar('912000111');
  begin perform public.app_api_perfil(c1, '{"aniv_dia":5}'::jsonb || '{"aniv_mes":null}'::jsonb); exception when others then anos := 'recusado'; end;
  select cliente_id into c2 from public.app_api_entrar('912000222');
  perform public.app_api_perfil(c2, '{"nome":"Cliente Dois"}');
  -- horas livres com o barbeiro A: 9:30 sim (9:00 não); 10:30 ocupada por outro; almoço 13:15-14:30 fora
  ini := (dia + time '10:30') at time zone 'Europe/Lisbon';
  insert into public.app_marcacoes (cliente_id, barbeiro_id, loja_id, servico_id, inicio, fim) values (c2, 'teste-a', 'madalena', 'cc', ini, ini + interval '30 minutes');
  select count(*) into h from public.app_api_horas('madalena', 'cc', 'teste-a', dia);
  select case when exists (select 1 from public.app_api_horas('madalena', 'cc', 'teste-a', dia) x where x.inicio = (dia + time '09:30') at time zone 'Europe/Lisbon') then 'livre' else 'ocupada' end
    || case when exists (select 1 from public.app_api_horas('madalena', 'cc', 'teste-a', dia) x where x.inicio = (dia + time '09:00') at time zone 'Europe/Lisbon') then '+9h00' else '' end into tem9;
  select case when exists (select 1 from public.app_api_horas('madalena', 'cc', 'teste-a', dia) x where x.inicio = ini) then 'livre' else 'ocupada' end into tem10;
  select case when exists (select 1 from public.app_api_horas('madalena', 'cc', 'teste-a', dia) x where x.inicio = (dia + time '13:00') at time zone 'Europe/Lisbon') then 'livre' else 'fechado' end
    || case when exists (select 1 from public.app_api_horas('madalena', 'cc', 'teste-a', dia) x where x.inicio = (dia + time '14:30') at time zone 'Europe/Lisbon') then '/14h30livre' else '' end into almoco;
  -- marcar: com qualquer barbeiro às 10:30 fica com o B
  m1 := public.app_api_marcar(c1, 'madalena', 'cc', null, ini, 'Low fade');
  begin perform public.app_api_marcar(c1, 'madalena', 'cc', 'teste-a', ini); exception when others then dup := 'recusado'; end;
  m2 := public.app_api_marcar(c1, 'madalena', 'cc', 'teste-a', (dia + time '15:00') at time zone 'Europe/Lisbon');
  begin perform public.app_api_marcar(c1, 'madalena', 'cc', 'teste-a', (dia + time '16:00') at time zone 'Europe/Lisbon'); exception when others then terceira := 'recusado'; end;
  -- lista de espera: o cliente 2 espera pelo dia; o cliente 1 desmarca cedo, o 2 recebe a vaga
  perform public.app_api_espera(c2, 'madalena', null, dia, 'Tarde');
  cedo := public.app_api_desmarcar(c1, m2);
  select count(*) into vaga from public.app_mensagens where cliente_id = c2 and tipo = 'vaga';
  -- desmarcar a menos de 1 hora conta como falta
  insert into public.app_marcacoes (cliente_id, barbeiro_id, loja_id, servico_id, inicio, fim) values (c1, 'teste-b', 'madalena', 'cc', now() + interval '40 minutes', now() + interval '70 minutes') returning id into m3;
  tarde := public.app_api_desmarcar(c1, m3);
  -- corte concluído dá 1 ponto; avaliar dá 2; segunda avaliação recusada
  update public.app_marcacoes set estado = 'concluida' where id = m1;
  perform public.app_api_avaliar(c1, m1, 5, 'Top', true);
  begin perform public.app_api_avaliar(c1, m1, 4, 'outra'); exception when others then aval2 := 'recusado'; end;
  select (public.app_api_eu(c1)->>'pontos')::int into pts;
  -- ninguém com sessão da Central chama a API dos clientes
  set local role authenticated;
  begin perform public.app_api_marcar(c1, 'madalena', 'cc', null, ini); exception when others then fora := 'recusado'; end;
  reset role;
  raise exception 'RESULTADO: novo=% mesmo_cliente=% novo_sem_nome=% novo_com_nome=% aniv_so_dia=% horas=% 9h30=% 10h30=% almoco=% duplicada=% terceira=% desmarcar_cedo=% vaga_msgs=% desmarcar_tarde=% faltas=% pontos=% avaliar_2x=% authenticated=%',
    n1, mesmo, n2, n3, anos, h, tem9, tem10, almoco, dup, terceira, cedo, vaga, tarde, public.app_faltas_de(c1), pts, aval2, fora;
end $$;
