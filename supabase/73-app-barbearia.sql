-- Central 26 — v1.74: back office da app da barbearia (marcações, clientes, avaliações, avisos e conteúdo da app).
-- Quem usa: a equipa da empresa (CEO e administração). O responsável de loja continua só com funcionários e stock.
-- A app dos clientes ainda não existe: estas tabelas recebem as marcações por telefone já agora e, mais tarde,
-- as da app (através de funções de servidor; a app nunca escreve diretamente nas tabelas).
-- Dados de clientes ficam só na base de dados, nunca no repositório.

create extension if not exists btree_gist with schema extensions;

/* ------------------------------------------------------------------ catálogo */
create table if not exists public.app_barbeiros (
  id          text primary key,                                   -- ex.: «samuel»
  nome        text not null,
  loja_id     text not null references public.loj_lojas(id),
  perfil_id   uuid references public.perfis(id) on delete set null, -- conta na Central (O meu dia)
  foto_path   text,
  ativo       boolean not null default true,
  ordem       int not null default 0
);

create table if not exists public.app_servicos (
  id       text primary key,                 -- cc, bc, ba, cl
  nome     text not null,
  ordem    int not null default 0
);
create table if not exists public.app_precos (
  loja_id    text not null references public.loj_lojas(id),
  servico_id text not null references public.app_servicos(id) on delete cascade,
  minutos    int not null check (minutos between 5 and 240),
  preco      numeric(8,2) not null check (preco >= 0),
  visivel    boolean not null default true,
  primary key (loja_id, servico_id)
);

create table if not exists public.app_cortes (
  id             uuid primary key default gen_random_uuid(),
  nome           text not null,
  tendencia      text not null default 'Fade',
  dias_lembrete  int not null default 21 check (dias_lembrete between 7 and 90),
  fotos          int not null default 0 check (fotos between 0 and 36),  -- fotos a 360°; só aparece na app com 36
  visivel        boolean not null default false,
  ordem          int not null default 0
);

create table if not exists public.app_premios (
  id      uuid primary key default gen_random_uuid(),
  nome    text not null,
  pontos  int not null check (pontos > 0),
  ativo   boolean not null default true,
  ordem   int not null default 0
);
create table if not exists public.app_ganhar (
  id      text primary key,                  -- corte, amigo, avaliar, instagram
  nome    text not null,
  pontos  int not null check (pontos >= 0),
  ordem   int not null default 0
);

create table if not exists public.app_destaques (
  id         uuid primary key default gen_random_uuid(),
  titulo     text not null,
  subtitulo  text,
  desde      date,
  ate        date,
  ativo      boolean not null default true,
  ordem      int not null default 0
);

create table if not exists public.app_config (
  id                    int primary key default 1 check (id = 1),
  premio_raspadinha     text not null default 'Barba oferta',   -- igual para todos (não é jogo de sorte)
  visitas_raspadinha    int not null default 5,
  validade_pontos_meses int not null default 12,
  max_avisos_semana     int not null default 2,
  faltas_pagar_antes    int not null default 3,
  cancelar_ate_min      int not null default 60,               -- menos que isto conta como falta
  lembrete_ligado       boolean not null default true,
  lembrete_hora         time not null default '18:00',
  parabens_ligado       boolean not null default true,
  parabens_hora         time not null default '10:00',
  parabens_oferta       text not null default 'Barba oferta',
  parabens_validade_dias int not null default 30
);
insert into public.app_config (id) values (1) on conflict do nothing;

/* ------------------------------------------------------------------ clientes */
create table if not exists public.app_clientes (
  id                uuid primary key default gen_random_uuid(),
  nome              text not null,
  telefone          text not null,
  email             text,
  auth_id           uuid unique,                         -- conta da app (quando existir)
  tem_app           boolean not null default false,
  loja_id           text references public.loj_lojas(id),
  barbeiro_id       text references public.app_barbeiros(id) on delete set null,
  aniv_dia          int check (aniv_dia between 1 and 31),
  aniv_mes          int check (aniv_mes between 1 and 12),
  aceita_parabens   boolean not null default false,
  aceita_novidades  boolean not null default false,
  criado_em         timestamptz not null default now(),
  criado_por        uuid references public.perfis(id) on delete set null,
  apagado_em        timestamptz,
  check ((aniv_dia is null) = (aniv_mes is null))
);
create index if not exists app_clientes_tel on public.app_clientes (telefone);

create table if not exists public.app_marcacoes (
  id           uuid primary key default gen_random_uuid(),
  cliente_id   uuid not null references public.app_clientes(id) on delete cascade,
  barbeiro_id  text not null references public.app_barbeiros(id),
  loja_id      text not null references public.loj_lojas(id),
  servico_id   text not null references public.app_servicos(id),
  inicio       timestamptz not null,
  fim          timestamptz not null,
  preco        numeric(8,2),
  origem       text not null default 'telefone' check (origem in ('app','telefone')),
  estado       text not null default 'marcada' check (estado in ('marcada','chegou','concluida','faltou','desmarcada')),
  corte        text,                                     -- nome do corte escolhido na app
  motivo       text,                                     -- motivo da desmarcação (o cliente vê)
  desmarcada_por text check (desmarcada_por in ('cliente','empresa')),
  falta_perdoada boolean not null default false,
  pago_antes   boolean not null default false,
  criado_em    timestamptz not null default now(),
  criado_por   uuid references public.perfis(id) on delete set null,
  atualizado_em timestamptz not null default now(),
  check (fim > inicio),
  -- a mesma hora nunca é vendida duas vezes ao mesmo barbeiro
  constraint app_marcacoes_sem_sobrepor exclude using gist (barbeiro_id with =, tstzrange(inicio, fim) with &&) where (estado in ('marcada','chegou'))
);
create index if not exists app_marcacoes_dia on public.app_marcacoes (loja_id, inicio);
create index if not exists app_marcacoes_cliente on public.app_marcacoes (cliente_id, inicio desc);

create table if not exists public.app_bloqueios (
  id           uuid primary key default gen_random_uuid(),
  barbeiro_id  text references public.app_barbeiros(id) on delete cascade,
  loja_id      text references public.loj_lojas(id),      -- loja inteira quando não há barbeiro
  de           date not null,
  ate          date not null,
  hora_ini     time,
  hora_fim     time,
  motivo       text not null,
  criado_em    timestamptz not null default now(),
  criado_por   uuid references public.perfis(id) on delete set null,
  check (ate >= de), check ((hora_ini is null) = (hora_fim is null)), check (barbeiro_id is not null or loja_id is not null)
);

create table if not exists public.app_espera (
  id           uuid primary key default gen_random_uuid(),
  cliente_id   uuid not null references public.app_clientes(id) on delete cascade,
  loja_id      text not null references public.loj_lojas(id),
  barbeiro_id  text references public.app_barbeiros(id) on delete set null,
  dia          date not null,
  janela       text not null default 'Qualquer hora',
  estado       text not null default 'espera' check (estado in ('espera','oferecida','marcou','saiu')),
  criado_em    timestamptz not null default now()
);

create table if not exists public.app_pontos (
  id          uuid primary key default gen_random_uuid(),
  cliente_id  uuid not null references public.app_clientes(id) on delete cascade,
  pontos      int not null,
  motivo      text not null,
  valido_ate  date,
  criado_em   timestamptz not null default now(),
  criado_por  uuid references public.perfis(id) on delete set null
);
create index if not exists app_pontos_cliente on public.app_pontos (cliente_id);

create table if not exists public.app_avaliacoes (
  id            uuid primary key default gen_random_uuid(),
  marcacao_id   uuid references public.app_marcacoes(id) on delete set null,
  cliente_id    uuid not null references public.app_clientes(id) on delete cascade,
  barbeiro_id   text references public.app_barbeiros(id) on delete set null,
  loja_id       text references public.loj_lojas(id),
  nota          int not null check (nota between 1 and 5),
  texto         text,
  abriu_google  boolean not null default false,
  resposta      text,
  respondido_por uuid references public.perfis(id) on delete set null,
  respondido_em timestamptz,
  criado_em     timestamptz not null default now()
);

create table if not exists public.app_reservas (
  id          uuid primary key default gen_random_uuid(),
  cliente_id  uuid not null references public.app_clientes(id) on delete cascade,
  produto     text not null,
  quantidade  int not null default 1 check (quantidade > 0),
  loja_id     text not null references public.loj_lojas(id),
  junto_corte boolean not null default false,
  estado      text not null default 'reservado' check (estado in ('reservado','pronto','levantado','cancelado')),
  criado_em   timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.app_pedidos_dados (
  id          uuid primary key default gen_random_uuid(),
  cliente_id  uuid not null references public.app_clientes(id) on delete cascade,
  tipo        text not null check (tipo in ('exportar','apagar')),
  estado      text not null default 'por_tratar' check (estado in ('por_tratar','tratado')),
  criado_em   timestamptz not null default now(),
  tratado_por uuid references public.perfis(id) on delete set null,
  tratado_em  timestamptz
);

create table if not exists public.app_avisos (
  id          uuid primary key default gen_random_uuid(),
  titulo      text not null check (char_length(titulo) <= 40),
  texto       text not null check (char_length(texto) <= 120),
  segmento    text not null,
  alcance     int not null default 0,
  enviado_em  timestamptz not null default now(),
  enviado_por uuid references public.perfis(id) on delete set null
);

-- Fila de mensagens aos clientes (app ou SMS). Uma função de servidor envia-as; aqui só se põem na fila.
create table if not exists public.app_mensagens (
  id          uuid primary key default gen_random_uuid(),
  cliente_id  uuid not null references public.app_clientes(id) on delete cascade,
  canal       text not null check (canal in ('app','sms')),
  tipo        text not null,                            -- confirmacao, lembrete, desmarcacao, mudanca, vaga, parabens, aviso, pronto
  texto       text not null,
  enviar_em   timestamptz not null default now(),
  estado      text not null default 'por_enviar' check (estado in ('por_enviar','enviada','falhou','cancelada')),
  criado_em   timestamptz not null default now()
);
create index if not exists app_mensagens_fila on public.app_mensagens (estado, enviar_em);

-- Quem fez o quê no back office
create table if not exists public.app_registo (
  id         bigint generated always as identity primary key,
  quem       uuid references public.perfis(id) on delete set null,
  acao       text not null,
  criado_em  timestamptz not null default now()
);

/* ------------------------------------------------------------------ permissões */
do $$ declare t text; begin
  foreach t in array array['app_barbeiros','app_servicos','app_precos','app_cortes','app_premios','app_ganhar','app_destaques','app_config',
    'app_clientes','app_marcacoes','app_bloqueios','app_espera','app_pontos','app_avaliacoes','app_reservas','app_pedidos_dados','app_avisos','app_mensagens','app_registo'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists empresa on public.%I', t);
    -- só a equipa da empresa (CEO e administração) vê e muda; o registo e os avisos só se escrevem pelas funções abaixo
    if t in ('app_registo','app_avisos','app_mensagens','app_pontos') then
      execute format('create policy empresa on public.%I for select to authenticated using (public.e_gestor())', t);
    else
      execute format('create policy empresa on public.%I for all to authenticated using (public.e_gestor()) with check (public.e_gestor())', t);
    end if;
    execute format('drop policy if exists membro_ativo on public.%I', t);
    execute format('create policy membro_ativo on public.%I as restrictive for all to authenticated using ((select public.e_membro())) with check ((select public.e_membro()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

/* ------------------------------------------------------------------ funções */
create or replace function public.app_registar(p_acao text) returns void
language sql security definer set search_path = public as $$
  insert into public.app_registo (quem, acao) values (auth.uid(), left(p_acao, 500));
$$;

create or replace function public.app_canal(p_cliente uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when tem_app then 'app' else 'sms' end from public.app_clientes where id = p_cliente;
$$;

-- Marcar por telefone (cliente novo ou existente)
create or replace function public.app_marcar_telefone(p_cliente uuid, p_nome text, p_telefone text, p_aniv_dia int, p_aniv_mes int,
  p_barbeiro text, p_servico text, p_inicio timestamptz) returns uuid
language plpgsql security definer set search_path = public as $$
declare c uuid := p_cliente; b record; pr record; m uuid;
begin
  if not public.e_gestor() then raise exception 'Só a equipa da empresa marca por telefone.'; end if;
  select * into b from public.app_barbeiros where id = p_barbeiro and ativo; if not found then raise exception 'Barbeiro desconhecido.'; end if;
  select * into pr from public.app_precos where loja_id = b.loja_id and servico_id = p_servico; if not found then raise exception 'Este serviço não existe nesta loja.'; end if;
  if c is null then
    if coalesce(trim(p_nome), '') = '' or length(regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g')) < 9 then raise exception 'Escreve o nome e o telemóvel do cliente.'; end if;
    insert into public.app_clientes (nome, telefone, loja_id, barbeiro_id, aniv_dia, aniv_mes, aceita_parabens, criado_por)
      values (trim(p_nome), regexp_replace(p_telefone, '\D', '', 'g'), b.loja_id, b.id, p_aniv_dia, p_aniv_mes, p_aniv_dia is not null, auth.uid()) returning id into c;
  end if;
  insert into public.app_marcacoes (cliente_id, barbeiro_id, loja_id, servico_id, inicio, fim, preco, origem, criado_por)
    values (c, b.id, b.loja_id, p_servico, p_inicio, p_inicio + make_interval(mins => pr.minutos), pr.preco, 'telefone', auth.uid()) returning id into m;
  perform public.app_registar('Marcou por telefone: ' || (select nome from public.app_clientes where id = c) || ', ' || to_char(p_inicio at time zone 'Europe/Lisbon', 'DD/MM HH24:MI') || ' com ' || b.nome);
  return m;
exception when exclusion_violation then raise exception 'Essa hora acabou de ser ocupada. Escolhe outra.';
end $$;

-- Desmarcar pela empresa: nunca conta como falta; o cliente recebe o motivo (e, se pedido, horas livres)
create or replace function public.app_desmarcar(p_id uuid, p_motivo text, p_propor boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  if not public.e_gestor() then raise exception 'Sem permissão.'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Escolhe o motivo.'; end if;
  update public.app_marcacoes set estado = 'desmarcada', motivo = p_motivo, desmarcada_por = 'empresa', atualizado_em = now()
    where id = p_id and estado in ('marcada','chegou') returning * into m;
  if not found then raise exception 'Esta marcação já não está ativa.'; end if;
  insert into public.app_mensagens (cliente_id, canal, tipo, texto) values (m.cliente_id, public.app_canal(m.cliente_id), 'desmarcacao',
    'A tua marcação de ' || to_char(m.inicio at time zone 'Europe/Lisbon', 'DD/MM "às" HH24:MI') || ' foi desmarcada: ' || p_motivo || case when p_propor then '. Escolhe outra hora na app.' else '.' end);
  update public.app_espera set estado = 'oferecida' where id = (select id from public.app_espera where estado = 'espera' and loja_id = m.loja_id
    and dia = (m.inicio at time zone 'Europe/Lisbon')::date and (barbeiro_id is null or barbeiro_id = m.barbeiro_id) order by criado_em limit 1);
  perform public.app_registar('Desmarcou ' || (select nome from public.app_clientes where id = m.cliente_id) || ' (' || to_char(m.inicio at time zone 'Europe/Lisbon', 'DD/MM HH24:MI') || '). Motivo: ' || p_motivo);
end $$;

create or replace function public.app_desmarcar_dia(p_barbeiro text, p_dia date, p_motivo text, p_bloquear boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record;
begin
  if not public.e_gestor() then raise exception 'Sem permissão.'; end if;
  for r in select id from public.app_marcacoes where barbeiro_id = p_barbeiro and estado = 'marcada' and (inicio at time zone 'Europe/Lisbon')::date = p_dia loop
    perform public.app_desmarcar(r.id, p_motivo, true); n := n + 1;
  end loop;
  if p_bloquear then insert into public.app_bloqueios (barbeiro_id, de, ate, motivo, criado_por) values (p_barbeiro, p_dia, p_dia, p_motivo, auth.uid()); end if;
  perform public.app_registar('Desmarcou o dia ' || to_char(p_dia, 'DD/MM') || ' de ' || (select nome from public.app_barbeiros where id = p_barbeiro) || ' (' || n || ' marcações). Motivo: ' || p_motivo);
  return n;
end $$;

create or replace function public.app_mudar_hora(p_id uuid, p_inicio timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  if not public.e_gestor() then raise exception 'Sem permissão.'; end if;
  update public.app_marcacoes set fim = p_inicio + (fim - inicio), inicio = p_inicio, atualizado_em = now() where id = p_id and estado = 'marcada' returning * into m;
  if not found then raise exception 'Esta marcação já não está ativa.'; end if;
  insert into public.app_mensagens (cliente_id, canal, tipo, texto) values (m.cliente_id, public.app_canal(m.cliente_id), 'mudanca',
    'A tua marcação passou para ' || to_char(p_inicio at time zone 'Europe/Lisbon', 'DD/MM "às" HH24:MI') || '.');
  perform public.app_registar('Mudou a hora de ' || (select nome from public.app_clientes where id = m.cliente_id) || ' para ' || to_char(p_inicio at time zone 'Europe/Lisbon', 'DD/MM HH24:MI'));
exception when exclusion_violation then raise exception 'Essa hora já está ocupada.';
end $$;

-- Faltas dos últimos 12 meses (as perdoadas não contam)
create or replace function public.app_faltas(p_cliente uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.app_marcacoes m where public.e_gestor() and m.cliente_id = p_cliente and m.estado = 'faltou' and not m.falta_perdoada
    and m.inicio > now() - interval '12 months'
    and m.inicio > coalesce((select max(x.inicio) from public.app_marcacoes x where x.cliente_id = p_cliente and x.estado = 'concluida' and x.pago_antes), '-infinity');
$$;

-- Resumo de cada cliente para as listas (visitas, faltas, pontos válidos, última visita). Respeita as permissões de quem lê.
create or replace view public.app_clientes_resumo with (security_invoker = true) as
  select c.id,
    (select count(*)::int from public.app_marcacoes m where m.cliente_id = c.id and m.estado = 'concluida') as visitas,
    public.app_faltas(c.id) as faltas,
    (select coalesce(sum(p.pontos), 0)::int from public.app_pontos p where p.cliente_id = c.id and (p.valido_ate is null or p.valido_ate >= current_date)) as pontos,
    (select max(m.inicio) from public.app_marcacoes m where m.cliente_id = c.id and m.estado = 'concluida') as ultima
  from public.app_clientes c where c.apagado_em is null;
revoke all on public.app_clientes_resumo from anon;
grant select on public.app_clientes_resumo to authenticated;

create or replace function public.app_marcar_falta(p_id uuid) returns int
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  if not public.e_gestor() then raise exception 'Sem permissão.'; end if;
  update public.app_marcacoes set estado = 'faltou', atualizado_em = now() where id = p_id and estado in ('marcada','chegou') returning * into m;
  if not found then raise exception 'Esta marcação já não está ativa.'; end if;
  perform public.app_registar('Marcou falta a ' || (select nome from public.app_clientes where id = m.cliente_id));
  return public.app_faltas(m.cliente_id);
end $$;

create or replace function public.app_perdoar_falta(p_cliente uuid, p_motivo text) returns int
language plpgsql security definer set search_path = public as $$
declare f uuid;
begin
  if not public.e_gestor() then raise exception 'Sem permissão.'; end if;
  select id into f from public.app_marcacoes where cliente_id = p_cliente and estado = 'faltou' and not falta_perdoada order by inicio desc limit 1;
  if f is null then raise exception 'Este cliente não tem faltas por perdoar.'; end if;
  update public.app_marcacoes set falta_perdoada = true, atualizado_em = now() where id = f;
  perform public.app_registar('Perdoou 1 falta a ' || (select nome from public.app_clientes where id = p_cliente) || coalesce('. Motivo: ' || nullif(trim(p_motivo), ''), ''));
  return public.app_faltas(p_cliente);
end $$;

create or replace function public.app_ajustar_pontos(p_cliente uuid, p_pontos int, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.e_gestor() then raise exception 'Sem permissão.'; end if;
  if p_pontos = 0 or coalesce(trim(p_motivo), '') = '' then raise exception 'Escreve os pontos e o motivo.'; end if;
  insert into public.app_pontos (cliente_id, pontos, motivo, valido_ate, criado_por)
    values (p_cliente, p_pontos, trim(p_motivo), (now() + make_interval(months => (select validade_pontos_meses from public.app_config where id = 1)))::date, auth.uid());
  perform public.app_registar(case when p_pontos > 0 then 'Deu ' || p_pontos else 'Tirou ' || -p_pontos end || ' pontos a ' || (select nome from public.app_clientes where id = p_cliente) || '. Motivo: ' || trim(p_motivo));
end $$;

create or replace function public.app_responder(p_avaliacao uuid, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare a record;
begin
  if not public.e_gestor() then raise exception 'Sem permissão.'; end if;
  if length(coalesce(trim(p_texto), '')) < 10 then raise exception 'Escreve uma resposta ao cliente.'; end if;
  update public.app_avaliacoes set resposta = trim(p_texto), respondido_por = auth.uid(), respondido_em = now() where id = p_avaliacao returning * into a;
  insert into public.app_mensagens (cliente_id, canal, tipo, texto) values (a.cliente_id, 'app', 'resposta', 'A loja respondeu à tua avaliação.');
  perform public.app_registar('Respondeu à avaliação de ' || (select nome from public.app_clientes where id = a.cliente_id) || ' (nota ' || a.nota || ')');
end $$;

-- Avisos: só para quem aceitou novidades e tem a app; no máximo N por semana (segunda a domingo)
create or replace function public.app_enviar_aviso(p_titulo text, p_texto text, p_segmento text, p_loja text default null) returns int
language plpgsql security definer set search_path = public as $$
declare n int; lim int; feitos int;
begin
  if not public.e_gestor() then raise exception 'Sem permissão.'; end if;
  select max_avisos_semana into lim from public.app_config where id = 1;
  select count(*) into feitos from public.app_avisos where enviado_em >= date_trunc('week', now() at time zone 'Europe/Lisbon') at time zone 'Europe/Lisbon';
  if feitos >= lim then raise exception 'Já foram % avisos esta semana. O próximo pode sair na segunda.', lim; end if;
  with alvo as (
    select c.id from public.app_clientes c where c.apagado_em is null and c.tem_app and c.aceita_novidades
      and (p_segmento <> 'loja' or c.loja_id = p_loja)
      and (p_segmento <> 'ausentes' or not exists (select 1 from public.app_marcacoes m where m.cliente_id = c.id and m.inicio > now() - interval '30 days'))
      and (p_segmento <> 'anos' or c.aniv_mes = extract(month from now() at time zone 'Europe/Lisbon'))
  ), ins as (insert into public.app_mensagens (cliente_id, canal, tipo, texto) select id, 'app', 'aviso', p_titulo || ': ' || p_texto from alvo returning 1)
  select count(*) into n from ins;
  insert into public.app_avisos (titulo, texto, segmento, alcance, enviado_por) values (p_titulo, p_texto, p_segmento || coalesce(':' || p_loja, ''), n, auth.uid());
  perform public.app_registar('Enviou o aviso «' || p_titulo || '» a ' || n || ' clientes');
  return n;
end $$;

create or replace function public.app_reserva_estado(p_id uuid, p_estado text) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not public.e_gestor() then raise exception 'Sem permissão.'; end if;
  update public.app_reservas set estado = p_estado, atualizado_em = now() where id = p_id returning * into r;
  if p_estado = 'pronto' then insert into public.app_mensagens (cliente_id, canal, tipo, texto) values (r.cliente_id, 'app', 'pronto', r.produto || ' já está pronto para levantar.'); end if;
  perform public.app_registar('Reserva de ' || (select nome from public.app_clientes where id = r.cliente_id) || ': ' || p_estado);
end $$;

-- Lembretes (véspera) e parabéns (no dia), para correr de hora a hora (pg_cron ou função agendada)
create or replace function public.app_tique() returns void
language plpgsql security definer set search_path = public as $$
declare cfg record; agora_l timestamp := now() at time zone 'Europe/Lisbon';
begin
  select * into cfg from public.app_config where id = 1;
  if cfg.lembrete_ligado and agora_l::time >= cfg.lembrete_hora and agora_l::time < cfg.lembrete_hora + interval '1 hour' then
    insert into public.app_mensagens (cliente_id, canal, tipo, texto)
      select m.cliente_id, public.app_canal(m.cliente_id), 'lembrete',
        'Amanhã às ' || to_char(m.inicio at time zone 'Europe/Lisbon', 'HH24:MI') || ', ' || s.nome || ' com ' || b.nome || ' na barbearia ' || l.nome || '.'
      from public.app_marcacoes m join public.app_servicos s on s.id = m.servico_id join public.app_barbeiros b on b.id = m.barbeiro_id join public.loj_lojas l on l.id = m.loja_id
      where m.estado = 'marcada' and (m.inicio at time zone 'Europe/Lisbon')::date = agora_l::date + 1
        and not exists (select 1 from public.app_mensagens x where x.cliente_id = m.cliente_id and x.tipo = 'lembrete' and x.criado_em::date = now()::date);
  end if;
  if cfg.parabens_ligado and agora_l::time >= cfg.parabens_hora and agora_l::time < cfg.parabens_hora + interval '1 hour' then
    insert into public.app_mensagens (cliente_id, canal, tipo, texto)
      select c.id, public.app_canal(c.id), 'parabens',
        'Parabéns, ' || split_part(c.nome, ' ', 1) || '! ' || case when cfg.parabens_oferta ilike 'sem oferta%' then 'Um abraço de toda a equipa.' else 'Hoje tens ' || lower(cfg.parabens_oferta) || '. Válido ' || cfg.parabens_validade_dias || ' dias.' end
      from public.app_clientes c
      where c.apagado_em is null and c.aceita_parabens and c.aniv_dia = extract(day from agora_l) and c.aniv_mes = extract(month from agora_l)
        and not exists (select 1 from public.app_mensagens x where x.cliente_id = c.id and x.tipo = 'parabens' and x.criado_em > now() - interval '300 days');
  end if;
end $$;

revoke all on function public.app_registar(text), public.app_canal(uuid), public.app_tique() from public, anon, authenticated;
grant execute on function public.app_marcar_telefone(uuid, text, text, int, int, text, text, timestamptz), public.app_desmarcar(uuid, text, boolean), public.app_desmarcar_dia(text, date, text, boolean),
  public.app_mudar_hora(uuid, timestamptz), public.app_faltas(uuid), public.app_marcar_falta(uuid), public.app_perdoar_falta(uuid, text), public.app_ajustar_pontos(uuid, int, text),
  public.app_responder(uuid, text), public.app_enviar_aviso(text, text, text, text), public.app_reserva_estado(uuid, text) to authenticated;
revoke execute on function public.app_marcar_telefone(uuid, text, text, int, int, text, text, timestamptz), public.app_desmarcar(uuid, text, boolean), public.app_desmarcar_dia(text, date, text, boolean),
  public.app_mudar_hora(uuid, timestamptz), public.app_faltas(uuid), public.app_marcar_falta(uuid), public.app_perdoar_falta(uuid, text), public.app_ajustar_pontos(uuid, int, text),
  public.app_responder(uuid, text), public.app_enviar_aviso(text, text, text, text), public.app_reserva_estado(uuid, text) from public, anon;

-- Registo automático das mudanças feitas diretamente às tabelas de conteúdo
create or replace function public.app_registar_conteudo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or (tg_table_name = 'app_clientes' and tg_op = 'INSERT') then return coalesce(new, old); end if; -- scripts e fichas novas (já registadas pela marcação)
  perform public.app_registar('Mudou ' || case tg_table_name when 'app_precos' then 'serviços e preços' when 'app_cortes' then 'cortes' when 'app_premios' then 'prémios'
    when 'app_ganhar' then 'pontos por ação' when 'app_destaques' then 'destaques' when 'app_config' then 'regras da app' when 'app_bloqueios' then 'horas bloqueadas'
    when 'app_clientes' then 'a ficha de ' || (to_jsonb(coalesce(new, old)) ->> 'nome') else tg_table_name end);
  return coalesce(new, old);
end $$;
revoke all on function public.app_registar_conteudo() from public, anon, authenticated; -- só corre como gatilho
do $$ declare t text; begin
  foreach t in array array['app_precos','app_cortes','app_premios','app_ganhar','app_destaques','app_config','app_bloqueios','app_clientes'] loop
    execute format('drop trigger if exists app_registo_trg on public.%I', t);
    execute format('create trigger app_registo_trg after insert or update or delete on public.%I for each row execute function public.app_registar_conteudo()', t);
  end loop;
end $$;

/* ------------------------------------------------------------------ dados iniciais (catálogo, sem clientes) */
insert into public.app_servicos (id, nome, ordem) values ('cc','Corte Curto',1), ('bc','Barba & Corte',2), ('ba','Barba',3), ('cl','Corte Longo',4) on conflict do nothing;
insert into public.app_precos (loja_id, servico_id, minutos, preco)
  select l.id, s.id, x.minutos, x.preco from public.loj_lojas l cross join public.app_servicos s
  join (values ('cc',30,16), ('bc',45,24), ('ba',30,16), ('cl',45,25)) as x(id, minutos, preco) on x.id = s.id
  on conflict do nothing;
insert into public.app_ganhar (id, nome, pontos, ordem) values ('corte','Cada corte',1,1), ('amigo','Trazer um amigo (quando ele vier)',5,2), ('avaliar','Avaliar o corte na app',2,3), ('instagram','Seguir a 26 no Instagram (uma vez)',10,4) on conflict do nothing;
insert into public.app_premios (nome, pontos, ordem)
  select * from (values ('Porta-chaves Twenty-Six',20,1), ('Barba oferta',30,2), ('Cera Twenty-Six 100 ml',35,3), ('Corte oferta',50,4), ('T-shirt Fear the Buffalo',80,5)) v
  where not exists (select 1 from public.app_premios);
