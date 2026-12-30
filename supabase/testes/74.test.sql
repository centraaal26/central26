-- Teste do script 74 (fila de envio das mensagens da app). Desfeito no fim (termina sempre com «RESULTADO: …»).
do $$
declare
  c1 uuid; c2 uuid; lote int; reservadas int; presa uuid; apagado text; volta text; terceira text; outro text := 'NAO RECUSOU';
begin
  insert into public.app_clientes (nome, telefone) values ('Teste Um', '912000001') returning id into c1;
  insert into public.app_clientes (nome, telefone, apagado_em) values ('Teste Dois', '912000002', now()) returning id into c2;
  insert into public.app_mensagens (cliente_id, canal, tipo, texto) values (c1, 'sms', 'lembrete', 'a'), (c1, 'sms', 'lembrete', 'b'), (c2, 'sms', 'lembrete', 'c');
  insert into public.app_mensagens (cliente_id, canal, tipo, texto, enviar_em) values (c1, 'sms', 'lembrete', 'mais tarde', now() + interval '1 hour');
  -- presa a meio há 20 minutos, à 3.ª tentativa: passa a falhou
  insert into public.app_mensagens (cliente_id, canal, tipo, texto, estado, reservada_em, tentativas) values (c1, 'sms', 'lembrete', 'presa', 'a_enviar', now() - interval '20 minutes', 3) returning id into presa;
  select count(*) into lote from public.app_mensagens_reservar(100) r where r.cliente_id in (c1, c2);
  select count(*) into reservadas from public.app_mensagens where cliente_id = c1 and estado = 'a_enviar' and tentativas = 1;
  select estado into apagado from public.app_mensagens where cliente_id = c2;
  select estado into terceira from public.app_mensagens where id = presa;
  -- segunda chamada logo a seguir: nada de novo (as reservadas não voltam antes de 15 min)
  select case when count(*) = 0 then 'nada' else count(*)::text end into volta from public.app_mensagens_reservar(100) r where r.cliente_id in (c1, c2);
  -- ninguém de fora chama a reserva
  set local role authenticated;
  begin perform public.app_mensagens_reservar(1); exception when others then outro := 'recusado'; end;
  reset role;
  raise exception 'RESULTADO: lote=% reservadas=% cliente_apagado=% presa_3x=% segunda_chamada=% authenticated=%', lote, reservadas, apagado, terceira, volta, outro;
end $$;
