-- Central 26 — v1.76: API da app da barbearia (precisa dos scripts 73 e 74).
-- A app dos clientes fala só com a função app-api. Os clientes NÃO têm conta no Supabase da Central: entram com o
-- telemóvel e um código por SMS e recebem uma sessão própria (guardada aqui só como impressão digital). Assim, um cliente
-- nunca chega às tabelas nem às funções da equipa. Todas as funções app_api_* só podem ser chamadas pela chave de serviço.

/* ------------------------------------------------------------------ horários das lojas */
create table if not exists public.app_horario (
  loja_id     text not null references public.loj_lojas(id) on delete cascade,
  dow         int  not null check (dow between 0 and 6),          -- 0 = domingo (como extract(dow))
  abre        time not null,
  fecha       time not null,
  almoco_ini  time,
  almoco_fim  time,
  primary key (loja_id, dow),
  check (fecha > abre), check ((almoco_ini is null) = (almoco_fim is null)), check (almoco_fim is null or almoco_fim > almoco_ini)
);
-- Horário das lojas (confirmado pelo isaac a 30/12): terça a sábado, 9:30 às 19:45, almoço 13:15 às 14:30. Domingo e segunda fechadas.
insert into public.app_horario (loja_id, dow, abre, fecha, almoco_ini, almoco_fim)
  select l.id, d, '09:30', '19:45', '13:15', '14:30' from public.loj_lojas l cross join generate_series(2, 6) d
  on conflict do nothing;

alter table public.app_config add column if not exists dias_marcar int not null default 30;      -- até quantos dias à frente se marca na app
alter table public.app_config add column if not exists max_marcacoes int not null default 2;     -- marcações futuras ao mesmo tempo, por cliente
alter table public.app_config add column if not exists max_reservas int not null default 5;

/* ------------------------------------------------------------------ entrada na app */
create table if not exists public.app_codigos (
  id           uuid primary key default gen_random_uuid(),
  telefone     text not null,
  codigo_hash  text not null,
  ip           text,
  tentativas   int not null default 0,
  usado        boolean not null default false,
  criado_em    timestamptz not null default now(),
  expira_em    timestamptz not null default now() + interval '10 minutes'
);
create index if not exists app_codigos_tel on public.app_codigos (telefone, criado_em desc);

create table if not exists public.app_sessoes (
  id          uuid primary key default gen_random_uuid(),
  cliente_id  uuid not null references public.app_clientes(id) on delete cascade,
  token_hash  text not null unique,
  aparelho    text,
  criado_em   timestamptz not null default now(),
  usada_em    timestamptz not null default now(),
  expira_em   timestamptz not null default now() + interval '90 days'
);
create index if not exists app_sessoes_cliente on public.app_sessoes (cliente_id);

-- Entrar com a conta Apple ou Google. Na primeira vez o cliente confirma o telemóvel (código por SMS) e a conta fica ligada à ficha.
create table if not exists public.app_identidades (
  fornecedor     text not null check (fornecedor in ('apple','google')),
  sub            text not null,                 -- identificador da conta no fornecedor
  cliente_id     uuid references public.app_clientes(id) on delete cascade,   -- vazio até confirmar o telemóvel
  email          text,
  nome           text,
  ligacao_hash   text,                          -- pedido de ligação em curso (impressão digital), válido 30 minutos
  ligacao_expira timestamptz,
  criado_em      timestamptz not null default now(),
  primary key (fornecedor, sub)
);
create unique index if not exists app_identidades_ligacao on public.app_identidades (ligacao_hash) where ligacao_hash is not null;

-- Telemóveis com a app para o push (quando a app existir)
create table if not exists public.app_dispositivos (
  id            uuid primary key default gen_random_uuid(),
  cliente_id    uuid not null references public.app_clientes(id) on delete cascade,
  plataforma    text not null check (plataforma in ('ios','android')),
  token         text not null unique,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['app_horario','app_codigos','app_sessoes','app_dispositivos','app_identidades'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists empresa on public.%I', t);
    execute format('drop policy if exists membro_ativo on public.%I', t);
    execute format('revoke all on public.%I from anon', t);
    if t = 'app_codigos' then
      execute format('revoke all on public.%I from authenticated', t);   -- só a função do servidor
    else
      if t = 'app_horario' then
        execute format('create policy empresa on public.%I for all to authenticated using (public.e_gestor()) with check (public.e_gestor())', t);
        execute format('grant select, insert, update, delete on public.%I to authenticated', t);
      else
        execute format('create policy empresa on public.%I for select to authenticated using (public.e_gestor())', t);
        execute format('revoke all on public.%I from authenticated', t);
        execute format('grant select on public.%I to authenticated', t);
      end if;
      execute format('create policy membro_ativo on public.%I as restrictive for all to authenticated using ((select public.e_membro())) with check ((select public.e_membro()))', t);
    end if;
  end loop;
end $$;
drop trigger if exists app_registo_trg on public.app_horario;
create trigger app_registo_trg after insert or update or delete on public.app_horario for each row execute function public.app_registar_conteudo();

/* ------------------------------------------------------------------ faltas sem depender de quem lê */
create or replace function public.app_faltas_de(p_cliente uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.app_marcacoes m where m.cliente_id = p_cliente and m.estado = 'faltou' and not m.falta_perdoada
    and m.inicio > now() - interval '12 months'
    and m.inicio > coalesce((select max(x.inicio) from public.app_marcacoes x where x.cliente_id = p_cliente and x.estado = 'concluida' and x.pago_antes), '-infinity');
$$;
create or replace function public.app_faltas(p_cliente uuid) returns int
language sql stable security definer set search_path = public as $$
  select case when public.e_gestor() then public.app_faltas_de(p_cliente) else 0 end;
$$;

-- Pontos automáticos: cada corte concluído dá os pontos de «Cada corte»
create or replace function public.app_pontos_corte() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.estado = 'concluida' and old.estado is distinct from 'concluida' then
    insert into public.app_pontos (cliente_id, pontos, motivo, valido_ate)
      select new.cliente_id, g.pontos, 'Corte de ' || to_char(new.inicio at time zone 'Europe/Lisbon', 'DD/MM'),
        (now() + make_interval(months => (select validade_pontos_meses from public.app_config where id = 1)))::date
      from public.app_ganhar g where g.id = 'corte' and g.pontos > 0;
  end if;
  return new;
end $$;
drop trigger if exists app_pontos_corte_trg on public.app_marcacoes;
create trigger app_pontos_corte_trg after update of estado on public.app_marcacoes for each row execute function public.app_pontos_corte();

/* ------------------------------------------------------------------ funções da API (só a chave de serviço) */
create or replace function public.app_tel(p text) returns text
language sql immutable set search_path = public as $$ select right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 9) $$;

-- Entrar: encontra o cliente pelo telemóvel (as marcações feitas por telefone juntam-se) ou cria um novo
create or replace function public.app_api_entrar(p_telefone text, out cliente_id uuid, out novo boolean)
language plpgsql security definer set search_path = public as $$
declare t text := public.app_tel(p_telefone);
begin
  if t !~ '^9\d{8}$' then raise exception 'Escreve um telemóvel português válido.'; end if;
  select c.id into cliente_id from public.app_clientes c where public.app_tel(c.telefone) = t and c.apagado_em is null order by c.criado_em limit 1;
  if cliente_id is null then
    insert into public.app_clientes (nome, telefone, tem_app) values ('', t, true) returning id into cliente_id;
    novo := true;
  else
    update public.app_clientes set tem_app = true where id = cliente_id;
    novo := (select nome = '' from public.app_clientes where id = cliente_id);
  end if;
end $$;

-- Catálogo público (lojas, serviços, preços, barbeiros, cortes, prémios, destaques, horários e regras)
create or replace function public.app_api_catalogo() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'lojas', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'nome', l.nome) order by l.ordem), '[]') from public.loj_lojas l where l.ativo),
    'servicos', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.nome) order by s.ordem), '[]') from public.app_servicos s),
    'precos', (select coalesce(jsonb_agg(jsonb_build_object('loja', p.loja_id, 'servico', p.servico_id, 'minutos', p.minutos, 'preco', p.preco)), '[]') from public.app_precos p where p.visivel),
    'barbeiros', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'nome', b.nome, 'loja', b.loja_id, 'foto', b.foto_path) order by b.ordem), '[]') from public.app_barbeiros b where b.ativo),
    'cortes', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'tendencia', c.tendencia, 'dias', c.dias_lembrete) order by c.ordem), '[]') from public.app_cortes c where c.visivel and c.fotos >= 36),
    'premios', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'pontos', p.pontos) order by p.ordem), '[]') from public.app_premios p where p.ativo),
    'ganhar', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'nome', g.nome, 'pontos', g.pontos) order by g.ordem), '[]') from public.app_ganhar g),
    'destaques', (select coalesce(jsonb_agg(jsonb_build_object('titulo', d.titulo, 'subtitulo', d.subtitulo) order by d.ordem), '[]') from public.app_destaques d
                  where d.ativo and (d.desde is null or d.desde <= current_date) and (d.ate is null or d.ate >= current_date)),
    'horario', (select coalesce(jsonb_agg(jsonb_build_object('loja', h.loja_id, 'dow', h.dow, 'abre', h.abre, 'fecha', h.fecha, 'almoco_ini', h.almoco_ini, 'almoco_fim', h.almoco_fim)), '[]') from public.app_horario h),
    'regras', (select jsonb_build_object('cancelar_ate_min', cancelar_ate_min, 'faltas_pagar_antes', faltas_pagar_antes, 'validade_pontos_meses', validade_pontos_meses,
                 'visitas_raspadinha', visitas_raspadinha, 'premio_raspadinha', premio_raspadinha, 'dias_marcar', dias_marcar, 'max_marcacoes', max_marcacoes) from public.app_config where id = 1));
$$;

-- Horas livres de um dia (com um barbeiro, ou o primeiro livre de cada hora)
create or replace function public.app_api_horas(p_loja text, p_servico text, p_barbeiro text, p_dia date)
returns table (inicio timestamptz, barbeiro_id text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare h record; dur int; hoje date := (now() at time zone 'Europe/Lisbon')::date; lim int;
begin
  select dias_marcar into lim from public.app_config where id = 1;
  if p_dia is null or p_dia < hoje or p_dia > hoje + lim then return; end if;
  select * into h from public.app_horario x where x.loja_id = p_loja and x.dow = extract(dow from p_dia)::int;
  if not found then return; end if;
  select p.minutos into dur from public.app_precos p where p.loja_id = p_loja and p.servico_id = p_servico and p.visivel;
  if dur is null then return; end if;
  return query
    with b as (select x.id, x.ordem from public.app_barbeiros x where x.loja_id = p_loja and x.ativo and (p_barbeiro is null or x.id = p_barbeiro)),
    t as (select gs::time as hi from generate_series(p_dia + h.abre, p_dia + h.fecha - make_interval(mins => dur), interval '15 minutes') gs),
    c as (select b.id as bid, b.ordem, t.hi, ((p_dia + t.hi) at time zone 'Europe/Lisbon') as ini from b cross join t)
    select distinct on (c.ini) c.ini, c.bid from c
    where c.ini >= now() + interval '15 minutes'
      and not (h.almoco_ini is not null and c.hi < h.almoco_fim and c.hi + make_interval(mins => dur) > h.almoco_ini)
      and not exists (select 1 from public.app_bloqueios x where (x.barbeiro_id = c.bid or (x.barbeiro_id is null and x.loja_id = p_loja))
            and p_dia between x.de and x.ate and (x.hora_ini is null or (c.hi < x.hora_fim and c.hi + make_interval(mins => dur) > x.hora_ini)))
      and not exists (select 1 from public.app_marcacoes m where m.barbeiro_id = c.bid and m.estado in ('marcada','chegou')
            and tstzrange(m.inicio, m.fim) && tstzrange(c.ini, c.ini + make_interval(mins => dur)))
    order by c.ini, c.ordem;
end $$;

-- Marcar na app
create or replace function public.app_api_marcar(p_cliente uuid, p_loja text, p_servico text, p_barbeiro text, p_inicio timestamptz, p_corte text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare cfg record; esc text; pr record; m uuid;
begin
  if not exists (select 1 from public.app_clientes where id = p_cliente and apagado_em is null and nome <> '') then raise exception 'Completa o teu nome antes de marcar.'; end if;
  select * into cfg from public.app_config where id = 1;
  if public.app_faltas_de(p_cliente) >= cfg.faltas_pagar_antes then
    raise exception 'Tens % faltas. A próxima marcação tem de ser paga antes: liga para a barbearia.', cfg.faltas_pagar_antes;
  end if;
  if (select count(*) from public.app_marcacoes where cliente_id = p_cliente and estado = 'marcada' and inicio > now()) >= cfg.max_marcacoes then
    raise exception 'Já tens % marcações. Desmarca uma para marcar outra.', cfg.max_marcacoes;
  end if;
  select h.barbeiro_id into esc from public.app_api_horas(p_loja, p_servico, nullif(p_barbeiro, ''), (p_inicio at time zone 'Europe/Lisbon')::date) h where h.inicio = p_inicio limit 1;
  if esc is null then raise exception 'Essa hora já não está livre. Escolhe outra.'; end if;
  select * into pr from public.app_precos where loja_id = p_loja and servico_id = p_servico;
  insert into public.app_marcacoes (cliente_id, barbeiro_id, loja_id, servico_id, inicio, fim, preco, origem, corte)
    values (p_cliente, esc, p_loja, p_servico, p_inicio, p_inicio + make_interval(mins => pr.minutos), pr.preco, 'app', left(nullif(trim(p_corte), ''), 60))
    returning id into m;
  update public.app_clientes set loja_id = coalesce(loja_id, p_loja), barbeiro_id = coalesce(barbeiro_id, esc) where id = p_cliente;
  update public.app_espera set estado = 'marcou' where cliente_id = p_cliente and loja_id = p_loja and dia = (p_inicio at time zone 'Europe/Lisbon')::date and estado in ('espera','oferecida');
  return m;
exception when exclusion_violation then raise exception 'Essa hora acabou de ser ocupada. Escolhe outra.';
end $$;

-- Desmarcar na app: a menos de 1 hora (cancelar_ate_min) conta como falta. A hora livre vai para o primeiro da lista de espera.
create or replace function public.app_api_desmarcar(p_cliente uuid, p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare cfg record; m record; w record; tarde boolean;
begin
  select * into cfg from public.app_config where id = 1;
  select * into m from public.app_marcacoes where id = p_id and cliente_id = p_cliente and estado = 'marcada' for update;
  if not found then raise exception 'Esta marcação já não está ativa.'; end if;
  tarde := m.inicio - now() < make_interval(mins => cfg.cancelar_ate_min);
  update public.app_marcacoes set estado = case when tarde then 'faltou' else 'desmarcada' end, desmarcada_por = 'cliente', atualizado_em = now(),
    motivo = case when tarde then 'Desmarcou a menos de ' || cfg.cancelar_ate_min || ' minutos' else 'Desmarcada pelo cliente' end
    where id = p_id;
  if m.inicio > now() + interval '30 minutes' then
    select * into w from public.app_espera where estado = 'espera' and loja_id = m.loja_id and cliente_id <> p_cliente
      and dia = (m.inicio at time zone 'Europe/Lisbon')::date and (barbeiro_id is null or barbeiro_id = m.barbeiro_id)
      order by criado_em limit 1 for update skip locked;
    if found then
      update public.app_espera set estado = 'oferecida' where id = w.id;
      insert into public.app_mensagens (cliente_id, canal, tipo, texto) values (w.cliente_id, public.app_canal(w.cliente_id), 'vaga',
        'Ficou livre: ' || to_char(m.inicio at time zone 'Europe/Lisbon', 'DD/MM "às" HH24:MI') || ' com ' || (select nome from public.app_barbeiros where id = m.barbeiro_id) || '. Marca na app ou liga para a barbearia.');
    end if;
  end if;
  return case when tarde then 'falta' else 'desmarcada' end;
end $$;

-- Tudo o que a app mostra do cliente
create or replace function public.app_api_eu(p_cliente uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'cliente', (select jsonb_build_object('id', c.id, 'nome', c.nome, 'telefone', c.telefone, 'email', c.email, 'loja', c.loja_id, 'barbeiro', c.barbeiro_id,
                  'aniv_dia', c.aniv_dia, 'aniv_mes', c.aniv_mes, 'aceita_parabens', c.aceita_parabens, 'aceita_novidades', c.aceita_novidades)
                from public.app_clientes c where c.id = p_cliente),
    'pontos', (select coalesce(sum(p.pontos), 0) from public.app_pontos p where p.cliente_id = p_cliente and (p.valido_ate is null or p.valido_ate >= current_date)),
    'faltas', public.app_faltas_de(p_cliente),
    'visitas', (select count(*) from public.app_marcacoes m where m.cliente_id = p_cliente and m.estado = 'concluida'),
    'proximas', (select coalesce(jsonb_agg(x order by x->>'inicio'), '[]') from (
        select jsonb_build_object('id', m.id, 'inicio', m.inicio, 'fim', m.fim, 'servico', s.nome, 'barbeiro', b.nome, 'barbeiro_id', m.barbeiro_id, 'loja', m.loja_id, 'corte', m.corte, 'preco', m.preco) x
        from public.app_marcacoes m join public.app_servicos s on s.id = m.servico_id join public.app_barbeiros b on b.id = m.barbeiro_id
        where m.cliente_id = p_cliente and m.estado = 'marcada' and m.fim > now()) q),
    'historico', (select coalesce(jsonb_agg(x), '[]') from (
        select jsonb_build_object('id', m.id, 'inicio', m.inicio, 'estado', m.estado, 'servico', s.nome, 'barbeiro', b.nome, 'loja', m.loja_id, 'corte', m.corte,
          'avaliada', exists (select 1 from public.app_avaliacoes a where a.marcacao_id = m.id)) x
        from public.app_marcacoes m join public.app_servicos s on s.id = m.servico_id join public.app_barbeiros b on b.id = m.barbeiro_id
        where m.cliente_id = p_cliente and (m.estado <> 'marcada' or m.fim <= now()) order by m.inicio desc limit 20) q),
    'movimentos', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('pontos', p.pontos, 'motivo', p.motivo, 'quando', p.criado_em, 'valido_ate', p.valido_ate) x
        from public.app_pontos p where p.cliente_id = p_cliente order by p.criado_em desc limit 30) q),
    'reservas', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('id', r.id, 'produto', r.produto, 'quantidade', r.quantidade, 'loja', r.loja_id, 'estado', r.estado, 'quando', r.criado_em) x
        from public.app_reservas r where r.cliente_id = p_cliente and r.estado in ('reservado','pronto') order by r.criado_em desc) q),
    'espera', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('id', w.id, 'loja', w.loja_id, 'barbeiro', w.barbeiro_id, 'dia', w.dia, 'janela', w.janela, 'estado', w.estado) x
        from public.app_espera w where w.cliente_id = p_cliente and w.estado in ('espera','oferecida') and w.dia >= current_date) q),
    'respostas', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('nota', a.nota, 'texto', a.texto, 'resposta', a.resposta, 'quando', a.respondido_em) x
        from public.app_avaliacoes a where a.cliente_id = p_cliente and a.resposta is not null order by a.respondido_em desc limit 5) q));
$$;

-- Dados do cliente (nome, aniversário só com dia e mês, preferências, loja e barbeiro preferidos)
create or replace function public.app_api_perfil(p_cliente uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p ? 'nome' and length(trim(coalesce(p->>'nome', ''))) < 2 then raise exception 'Escreve o teu nome.'; end if;
  update public.app_clientes set
    nome = case when p ? 'nome' then left(trim(p->>'nome'), 80) else nome end,
    email = case when p ? 'email' then nullif(left(trim(p->>'email'), 120), '') else email end,
    aniv_dia = case when p ? 'aniv_dia' then (p->>'aniv_dia')::int else aniv_dia end,
    aniv_mes = case when p ? 'aniv_mes' then (p->>'aniv_mes')::int else aniv_mes end,
    aceita_parabens = case when p ? 'aceita_parabens' then (p->>'aceita_parabens')::boolean else aceita_parabens end,
    aceita_novidades = case when p ? 'aceita_novidades' then (p->>'aceita_novidades')::boolean else aceita_novidades end,
    loja_id = case when p ? 'loja' then (select id from public.loj_lojas where id = p->>'loja') else loja_id end,
    barbeiro_id = case when p ? 'barbeiro' then (select id from public.app_barbeiros where id = p->>'barbeiro' and ativo) else barbeiro_id end
  where id = p_cliente and apagado_em is null;
exception when check_violation then raise exception 'Escolhe o dia e o mês do aniversário, ou nenhum dos dois.';
end $$;

create or replace function public.app_api_espera(p_cliente uuid, p_loja text, p_barbeiro text, p_dia date, p_janela text) returns uuid
language plpgsql security definer set search_path = public as $$
declare w uuid;
begin
  if p_dia < (now() at time zone 'Europe/Lisbon')::date then raise exception 'Escolhe um dia que ainda não passou.'; end if;
  if (select count(*) from public.app_espera where cliente_id = p_cliente and estado = 'espera') >= 3 then raise exception 'Já estás em 3 listas de espera.'; end if;
  insert into public.app_espera (cliente_id, loja_id, barbeiro_id, dia, janela)
    values (p_cliente, p_loja, nullif(p_barbeiro, ''), p_dia, coalesce(nullif(left(trim(p_janela), 30), ''), 'Qualquer hora')) returning id into w;
  return w;
end $$;

-- Avaliar um corte concluído (uma vez por corte); dá os pontos de «Avaliar»
create or replace function public.app_api_avaliar(p_cliente uuid, p_marcacao uuid, p_nota int, p_texto text, p_abriu_google boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  select * into m from public.app_marcacoes where id = p_marcacao and cliente_id = p_cliente and estado = 'concluida';
  if not found then raise exception 'Só podes avaliar um corte já feito.'; end if;
  if exists (select 1 from public.app_avaliacoes where marcacao_id = p_marcacao) then raise exception 'Já avaliaste este corte.'; end if;
  if p_nota not between 1 and 5 then raise exception 'Escolhe de 1 a 5 estrelas.'; end if;
  insert into public.app_avaliacoes (marcacao_id, cliente_id, barbeiro_id, loja_id, nota, texto, abriu_google)
    values (p_marcacao, p_cliente, m.barbeiro_id, m.loja_id, p_nota, nullif(left(trim(p_texto), 1000), ''), coalesce(p_abriu_google, false));
  insert into public.app_pontos (cliente_id, pontos, motivo, valido_ate)
    select p_cliente, g.pontos, 'Avaliação do corte de ' || to_char(m.inicio at time zone 'Europe/Lisbon', 'DD/MM'),
      (now() + make_interval(months => (select validade_pontos_meses from public.app_config where id = 1)))::date
    from public.app_ganhar g where g.id = 'avaliar' and g.pontos > 0;
end $$;

create or replace function public.app_api_reservar(p_cliente uuid, p_produto text, p_quantidade int, p_loja text, p_junto_corte boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare r uuid;
begin
  if coalesce(trim(p_produto), '') = '' or coalesce(p_quantidade, 0) not between 1 and 5 then raise exception 'Escolhe o produto e a quantidade (1 a 5).'; end if;
  if (select count(*) from public.app_reservas where cliente_id = p_cliente and estado in ('reservado','pronto')) >= (select max_reservas from public.app_config where id = 1) then
    raise exception 'Já tens muitas reservas por levantar.';
  end if;
  insert into public.app_reservas (cliente_id, produto, quantidade, loja_id, junto_corte) values (p_cliente, left(trim(p_produto), 120), p_quantidade, p_loja, coalesce(p_junto_corte, false)) returning id into r;
  return r;
end $$;

create or replace function public.app_api_pedido(p_cliente uuid, p_tipo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_tipo not in ('exportar','apagar') then raise exception 'Pedido desconhecido.'; end if;
  if exists (select 1 from public.app_pedidos_dados where cliente_id = p_cliente and tipo = p_tipo and estado = 'por_tratar') then return; end if;
  insert into public.app_pedidos_dados (cliente_id, tipo) values (p_cliente, p_tipo);
  if p_tipo = 'apagar' then delete from public.app_sessoes where cliente_id = p_cliente; end if;
end $$;

do $$ declare f text; begin
  foreach f in array array['app_faltas_de(uuid)','app_pontos_corte()','app_api_entrar(text)','app_api_catalogo()','app_api_horas(text, text, text, date)',
    'app_api_marcar(uuid, text, text, text, timestamptz, text)','app_api_desmarcar(uuid, uuid)','app_api_eu(uuid)','app_api_perfil(uuid, jsonb)',
    'app_api_espera(uuid, text, text, date, text)','app_api_avaliar(uuid, uuid, int, text, boolean)','app_api_reservar(uuid, text, int, text, boolean)','app_api_pedido(uuid, text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
end $$;
-- A Central (equipa) também usa as horas livres para marcar por telefone
grant execute on function public.app_api_horas(text, text, text, date) to authenticated;
