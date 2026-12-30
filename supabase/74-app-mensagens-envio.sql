-- Central 26 — v1.75: envio das mensagens da app da barbearia (precisa do script 73).
-- A fila app_mensagens passa a ser enviada pela função app-mensagens (SMS pela Twilio; push quando a app existir).
-- A cada 10 minutos: app_tique() põe na fila os lembretes da véspera e os parabéns (só na hora configurada)
-- e, se houver mensagens por enviar, pede à função que as envie. Não se mandam SMS entre as 21:00 e as 9:00.

alter table public.app_mensagens
  add column if not exists tentativas   int not null default 0,
  add column if not exists reservada_em timestamptz,
  add column if not exists enviada_em   timestamptz,
  add column if not exists canal_usado  text,
  add column if not exists ref          text,          -- identificador da Twilio (ou «teste»)
  add column if not exists erro         text;
alter table public.app_mensagens drop constraint if exists app_mensagens_estado_check;
alter table public.app_mensagens add constraint app_mensagens_estado_check
  check (estado in ('por_enviar','a_enviar','enviada','falhou','cancelada'));
alter table public.app_mensagens drop constraint if exists app_mensagens_canal_usado_check;
alter table public.app_mensagens add constraint app_mensagens_canal_usado_check check (canal_usado is null or canal_usado in ('app','sms'));
create index if not exists app_mensagens_enviadas on public.app_mensagens (canal_usado, enviada_em) where estado = 'enviada';

-- Reserva um lote para enviar (só a função do servidor, com a chave de serviço). Devolve à fila as que ficaram a meio.
create or replace function public.app_mensagens_reservar(p_max int default 100)
returns table (id uuid, cliente_id uuid, canal text, tipo text, texto text, telefone text, nome text, tem_app boolean, tentativas int)
language plpgsql security definer set search_path = public as $$
begin
  update public.app_mensagens m set estado = case when m.tentativas >= 3 then 'falhou' else 'por_enviar' end,
      erro = coalesce(m.erro, 'O envio ficou a meio.')
    where m.estado = 'a_enviar' and m.reservada_em < now() - interval '15 minutes';
  update public.app_mensagens m set estado = 'cancelada', erro = 'Cliente apagado.'
    where m.estado = 'por_enviar' and exists (select 1 from public.app_clientes c where c.id = m.cliente_id and c.apagado_em is not null);
  return query
    with alvo as (
      select m.id from public.app_mensagens m
      where m.estado = 'por_enviar' and m.enviar_em <= now()
      order by m.enviar_em limit greatest(1, least(p_max, 500))
      for update of m skip locked
    )
    update public.app_mensagens m set estado = 'a_enviar', reservada_em = now(), tentativas = m.tentativas + 1
    from alvo, public.app_clientes c
    where m.id = alvo.id and c.id = m.cliente_id
    returning m.id, m.cliente_id, m.canal, m.tipo, m.texto, c.telefone, c.nome, c.tem_app, m.tentativas;
end $$;
revoke all on function public.app_mensagens_reservar(int) from public, anon, authenticated;

-- Relógio: lembretes e parabéns, depois pede o envio (mesmo padrão dos outros avisos da Central: url_funcoes + segredo_webhook).
create or replace function public.app_relogio() returns void
language plpgsql security definer set search_path = public as $$
declare v_url text; v_seg text;
begin
  perform public.app_tique();
  if not exists (select 1 from public.app_mensagens where estado = 'por_enviar' and enviar_em <= now()) then return; end if;
  select valor into v_url from public.configuracao where chave = 'url_funcoes';
  select valor into v_seg from public.configuracao_privada where chave = 'segredo_webhook';
  if v_url is null then return; end if;
  begin
    perform net.http_post(url := v_url || '/app-mensagens',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-segredo', v_seg),
      body := jsonb_build_object('acao', 'enviar'));
  exception when others then
    raise warning 'Falha ao pedir o envio das mensagens da app: %', sqlerrm;
  end;
end $$;
revoke all on function public.app_relogio() from public, anon, authenticated;

do $$ begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'central26-app-mensagens';
  perform cron.schedule('central26-app-mensagens', '*/10 * * * *', 'select public.app_relogio()');
exception when others then
  raise notice 'pg_cron indisponível: as mensagens da app não saem sozinhas (%).', sqlerrm;
end $$;
