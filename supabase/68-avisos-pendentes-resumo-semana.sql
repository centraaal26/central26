-- =====================================================================
-- Central 26 · v1.64 · Avisos das pendências (todos) e resumo da semana (direção)
-- • Em cada dia útil, à hora escolhida (9h por omissão), cada pessoa recebe uma notificação no telemóvel
--   e no computador com o que tem em atraso e para hoje (e, na Logística, as encomendas por preparar).
--   Só é enviada quando há alguma coisa; cada pessoa pode desligar ou mudar a hora em Mais → Quando recebo avisos.
-- • À segunda-feira às 8h, o CEO recebe o resumo da semana anterior: tarefas, encomendas, loja online,
--   leituras de caixa das barbearias e stock a repor.
-- Corre depois de 18-fiabilidade.sql. Pode correr-se mais do que uma vez.
-- =====================================================================

alter table public.preferencias add column if not exists aviso_pendentes boolean not null default true;
alter table public.preferencias add column if not exists pendentes_hora  int     not null default 9;
alter table public.preferencias add column if not exists resumo_semanal  boolean not null default true;
do $$ begin
  alter table public.preferencias add constraint preferencias_pendentes_hora check (pendentes_hora between 0 and 23);
exception when duplicate_object then null; end $$;

-- As mesmas regras das tarefas que a app usa (js/dados.js: periodo, estadoAtual, emAtraso)
create or replace function public.periodo_tarefa(p_freq text, p_dia date) returns text
language sql immutable as $$
  select case p_freq
    when 'diaria'  then to_char(p_dia, 'YYYY-MM-DD')
    when 'semanal' then to_char(p_dia, 'IYYY') || '-W' || to_char(p_dia, 'IW')
    when 'mensal'  then to_char(p_dia, 'YYYY-MM')
    when 'anual'   then to_char(p_dia, 'YYYY')
    else 'unica' end
$$;
create or replace function public.tarefa_concluida(p_freq text, p_estado text, p_estado_periodo text, p_dia date) returns boolean
language sql immutable as $$
  select (p_freq = 'unica' or p_estado_periodo = public.periodo_tarefa(p_freq, p_dia)) and p_estado = 'concluido'
$$;

create or replace function public.dia_mes_curto(d date) returns text
language sql immutable as $$
  select extract(day from d)::int || '/' || extract(month from d)::int
$$;

-- Texto do aviso das pendências de uma pessoa (sem enviar nada). Devolve null se não houver nada.
create or replace function public.pendentes_texto(p_perfil uuid, p_hoje date, out titulo text, out corpo text, out link text)
language plpgsql stable security definer set search_path = public as $$
declare n_atr int; n_hoje int; n_enc int := 0; n_enc_atr int := 0; dep text; velha record; partes text[] := '{}';
  pl text;
begin
  select departamento_id into dep from public.perfis where id = p_perfil;
  select count(*) filter (where t.prazo < p_hoje), count(*) filter (where t.prazo = p_hoje) into n_atr, n_hoje
    from public.tarefas t
   where t.responsavel_id = p_perfil and t.prazo is not null and t.prazo <= p_hoje
     and not public.tarefa_concluida(t.freq, t.estado, t.estado_periodo, p_hoje);
  if dep = 'logistica' then
    select count(*), count(*) filter (where e.data_prevista < p_hoje) into n_enc, n_enc_atr
      from public.log_encomendas e where e.estado in ('nova', 'em_preparacao');
  end if;
  if n_atr = 0 and n_hoje = 0 and n_enc = 0 then titulo := null; return; end if;

  pl := case when n_atr = 1 then ' tarefa' else ' tarefas' end;
  if n_atr > 0 then
    titulo := 'Tens ' || n_atr || pl || ' em atraso';
    if n_hoje > 0 then partes := partes || (n_hoje || ' para hoje'); end if;
  elsif n_hoje > 0 then
    titulo := 'Tens ' || n_hoje || case when n_hoje = 1 then ' tarefa' else ' tarefas' end || ' para hoje';
  else
    titulo := 'Tens ' || n_enc || case when n_enc = 1 then ' encomenda' else ' encomendas' end || ' por preparar';
  end if;
  if n_enc > 0 and (n_atr > 0 or n_hoje > 0) then
    partes := partes || (n_enc || case when n_enc = 1 then ' encomenda' else ' encomendas' end || ' por preparar');
  end if;
  if n_enc_atr > 0 then partes := partes || (n_enc_atr || ' já passaram da data prevista'); end if;

  -- a tarefa mais atrasada (ou a primeira de hoje), para a pessoa saber por onde começar
  select t.titulo, t.prazo into velha from public.tarefas t
   where t.responsavel_id = p_perfil and t.prazo is not null and t.prazo <= p_hoje
     and not public.tarefa_concluida(t.freq, t.estado, t.estado_periodo, p_hoje)
   order by t.prazo, case t.prioridade when 'alta' then 0 when 'media' then 1 else 2 end, t.criado_em limit 1;
  if velha.titulo is not null then
    partes := partes || (case when velha.prazo < p_hoje then 'A mais atrasada: «' || left(velha.titulo, 70) || '» (prazo ' || public.dia_mes_curto(velha.prazo) || ')'
                              else 'Começa por: «' || left(velha.titulo, 70) || '»' end);
  end if;
  corpo := array_to_string(partes, ' · ');
  link := case when n_atr > 0 or n_hoje > 0 then '#minhas' else '#logistica' end;
end $$;

-- De hora a hora (minuto 5): envia o aviso das pendências a quem chegou a sua hora, nos dias úteis, uma vez por dia.
-- p_perfil: envia já a essa pessoa (para testar), sem olhar à hora.
create or replace function public.avisos_pendentes(p_perfil uuid default null) returns int
language plpgsql security definer set search_path = public as $$
declare pe record; agora timestamp := now() at time zone 'Europe/Lisbon'; h int := extract(hour from agora)::int;
  hoje date := agora::date; tx record; total int := 0;
begin
  for pe in
    select p.id, coalesce(pr.aviso_pendentes, true) as ligado, coalesce(pr.pendentes_hora, 9) as hora
      from public.perfis p left join public.preferencias pr on pr.perfil_id = p.id
     where p.ativo and (p_perfil is null or p.id = p_perfil)
  loop
    if p_perfil is null then
      if not pe.ligado or pe.hora <> h or extract(isodow from agora) > 5 then continue; end if;
      if exists (select 1 from public.notificacoes where destinatario_id = pe.id and tipo = 'pendentes'
                  and (criado_em at time zone 'Europe/Lisbon')::date = hoje) then continue; end if;
    end if;
    select * into tx from public.pendentes_texto(pe.id, hoje);
    if tx.titulo is null then continue; end if;
    insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, link, urgente)
    values (pe.id, 'pendentes', tx.titulo, tx.corpo, tx.link, true);
    total := total + 1;
  end loop;
  return total;
end $$;

create or replace function public.euros_curto(v numeric) returns text
language sql immutable as $$
  select replace(to_char(round(coalesce(v, 0))::bigint, 'FM999,999,990'), ',', ' ') || ' €'
$$;

-- Texto do resumo da semana anterior (de segunda a domingo) à data p_hoje
create or replace function public.resumo_semana_texto(p_hoje date, out titulo text, out corpo text)
language plpgsql stable security definer set search_path = public as $$
declare ini date := (date_trunc('week', p_hoje)::date - 7); fim date := (date_trunc('week', p_hoje)::date - 1);
  meses text[] := array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  linhas text[] := '{}'; n1 int; n2 int; n3 int; v numeric; quem text;
begin
  titulo := 'A semana de ' || extract(day from ini)::int ||
            case when extract(month from ini) = extract(month from fim) then '' else ' de ' || meses[extract(month from ini)::int] end ||
            ' a ' || extract(day from fim)::int || ' de ' || meses[extract(month from fim)::int];

  -- Tarefas
  select count(*) into n1 from public.tarefas
   where concluido_em is not null and (concluido_em at time zone 'Europe/Lisbon')::date between ini and fim;
  select count(*) into n2 from public.tarefas t join public.perfis p on p.id = t.responsavel_id and p.ativo
   where t.prazo < p_hoje and not public.tarefa_concluida(t.freq, t.estado, t.estado_periodo, p_hoje);
  select string_agg(nome || ' ' || n, ' · ' order by n desc, nome) into quem from (
    select split_part(p.nome, ' ', 1) as nome, count(*) as n from public.tarefas t join public.perfis p on p.id = t.responsavel_id and p.ativo
     where t.prazo < p_hoje and not public.tarefa_concluida(t.freq, t.estado, t.estado_periodo, p_hoje)
     group by p.id, p.nome order by count(*) desc, p.nome limit 4) x;
  linhas := linhas || ('Tarefas: ' || n1 || case when n1 = 1 then ' concluída' else ' concluídas' end ||
                       ' · ' || n2 || ' em atraso' || coalesce(' (' || quem || ')', ''));

  -- Encomendas
  select count(*) filter (where (criado_em at time zone 'Europe/Lisbon')::date between ini and fim),
         count(*) filter (where entregue_em is not null and (entregue_em at time zone 'Europe/Lisbon')::date between ini and fim),
         count(*) filter (where estado not in ('entregue', 'cancelada') and data_prevista < p_hoje)
    into n1, n2, n3 from public.log_encomendas;
  linhas := linhas || ('Encomendas: ' || n1 || case when n1 = 1 then ' nova' else ' novas' end || ' · ' || n2 ||
                       case when n2 = 1 then ' entregue' else ' entregues' end ||
                       case when n3 > 0 then ' · ' || n3 || ' com a data prevista ultrapassada' else '' end);

  -- Loja online (só se estiver ligada)
  if exists (select 1 from public.woo_encomendas) then
    select count(*), sum(total) into n1, v from public.woo_encomendas
     where estado in ('processing', 'completed') and (criada_em at time zone 'Europe/Lisbon')::date between ini and fim;
    linhas := linhas || ('Loja online: ' || n1 || case when n1 = 1 then ' encomenda' else ' encomendas' end ||
                         case when n1 > 0 then ' · ' || public.euros_curto(v) else '' end);
  end if;

  -- Barbearias (só quando há leituras de caixa nessa semana)
  select count(*), sum(total_faturado) into n1, v from public.bar_leituras where dia between ini and fim;
  if n1 > 0 then
    linhas := linhas || ('Barbearias: ' || public.euros_curto(v) || ' faturados em ' || n1 ||
                         case when n1 = 1 then ' leitura de caixa' else ' leituras de caixa' end);
  end if;

  -- Stock a repor
  select count(*) into n1 from public.stk_produtos where ativo and minimo is not null and quantidade is not null and quantidade <= minimo;
  if n1 > 0 then linhas := linhas || ('Stock: ' || n1 || case when n1 = 1 then ' produto' else ' produtos' end || ' no mínimo ou abaixo'); end if;

  corpo := array_to_string(linhas, E'\n');
end $$;

-- À segunda-feira, às 8h: resumo da semana para o CEO. p_perfil: envia já a essa pessoa (para testar).
create or replace function public.resumo_semanal(p_perfil uuid default null) returns int
language plpgsql security definer set search_path = public as $$
declare pe record; agora timestamp := now() at time zone 'Europe/Lisbon'; hoje date := agora::date; tx record; total int := 0;
begin
  if p_perfil is null and (extract(isodow from agora) <> 1 or extract(hour from agora) <> 8) then return 0; end if;
  select * into tx from public.resumo_semana_texto(hoje);
  for pe in
    select p.id from public.perfis p left join public.preferencias pr on pr.perfil_id = p.id
     where p.ativo and (case when p_perfil is null then p.papel = 'ceo' and coalesce(pr.resumo_semanal, true) else p.id = p_perfil end)
  loop
    if p_perfil is null and exists (select 1 from public.notificacoes where destinatario_id = pe.id and tipo = 'semana'
                                     and (criado_em at time zone 'Europe/Lisbon')::date = hoje) then continue; end if;
    insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, link, urgente)
    values (pe.id, 'semana', tx.titulo, tx.corpo, '#inicio', true);
    total := total + 1;
  end loop;
  return total;
end $$;

do $$
declare f text;
begin
  foreach f in array array['public.pendentes_texto(uuid, date)', 'public.avisos_pendentes(uuid)',
                           'public.resumo_semana_texto(date)', 'public.resumo_semanal(uuid)'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
end $$;

do $$
begin
  perform cron.unschedule('central26-pendentes') where exists (select 1 from cron.job where jobname = 'central26-pendentes');
  perform cron.schedule('central26-pendentes', '5 * * * *', 'select public.avisos_pendentes(); select public.resumo_semanal();');
end $$;
