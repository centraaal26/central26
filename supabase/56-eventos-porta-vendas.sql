-- Central 26 — 56 · Eventos: como chegar, lembrete na véspera, convites, venda à porta, porta sem internet,
-- entradas em tempo real, aviso de venda, vendas e receitas, inquérito pós-evento.
-- • ev_eventos: morada, mapa, estacionamento e contacto (página e email); lembrete e inquerito (ligados por omissão).
-- • ev_pedidos: origem (site, convite, porta), vendido_em, valor, pagamento, lembrete_em, inquerito_em.
--   O valor dos bilhetes e das encomendas não é legível pela equipa: só a direção o vê, por ev_vendas().
-- • Convites (direção) e venda à porta (direção e porteiros) criam encomendas na Central, sem passar pelo site.
--   A venda à porta cria a tarefa de faturar para quem fatura (com_config.faturador).
-- • Porta sem internet: ev_lista_porta() dá ao telemóvel a lista do evento com o resumo SHA-256 de cada código
--   (o código em si nunca sai da base de dados); ev_sincronizar() regista as entradas feitas sem rede.
-- • ev_entradas_log (tempo real): cada entrada ou anulação fica numa linha, para os telemóveis à porta e o painel.
-- • Inquérito: ev_inqueritos guarda uma resposta por encomenda (sem nome nem email); só a direção lê.
-- Pode ser corrido mais do que uma vez. (Aplicado em produção como 56_eventos_porta_vendas.)

alter table public.ev_eventos
  add column if not exists morada text not null default '',
  add column if not exists mapa text not null default '',
  add column if not exists estacionamento text not null default '',
  add column if not exists contacto text not null default '',
  add column if not exists lembrete boolean not null default true,
  add column if not exists inquerito boolean not null default true;

alter table public.ev_pedidos
  add column if not exists origem text not null default 'site',
  add column if not exists vendido_em timestamptz,
  add column if not exists valor numeric(10,2) not null default 0,
  add column if not exists pagamento text not null default '',
  add column if not exists lembrete_em timestamptz,
  add column if not exists inquerito_em timestamptz,
  add column if not exists criado_por uuid references public.perfis(id) on delete set null;
do $$ begin
  alter table public.ev_pedidos add constraint ev_pedidos_origem check (origem in ('site', 'convite', 'porta'));
exception when duplicate_object then null; end $$;
alter table public.ev_bilhetes add column if not exists valor numeric(10,2) not null default 0;
grant select (origem, vendido_em, lembrete_em, inquerito_em) on public.ev_pedidos to authenticated;
create sequence if not exists public.ev_manual_seq start 1000;

-- valores das encomendas do site que já existiam (das linhas guardadas em woo_encomendas)
update public.ev_bilhetes b set valor = round(x.unit, 2)
  from (select p.id as pedido_id, left(btrim(regexp_replace(substr(i->>'nome', length(e.prefixo) + 1), '^[\s\-–—·:|]+', '')), 60) as fase,
               coalesce(nullif(i->>'total', '')::numeric, 0) / greatest(coalesce(nullif(i->>'qtd', '')::int, 1), 1) as unit
          from public.ev_pedidos p join public.ev_eventos e on e.id = p.evento_id
          join public.woo_encomendas w on w.woo_id = p.woo_id, jsonb_array_elements(w.itens) i
         where p.woo_id > 0 and lower(i->>'nome') like lower(e.prefixo) || '%') x
 where b.pedido_id = x.pedido_id and b.fase = x.fase and b.valor = 0;
update public.ev_pedidos p set
  valor = coalesce((select sum(valor) from public.ev_bilhetes where pedido_id = p.id), 0),
  vendido_em = coalesce(p.vendido_em, (select paga_em from public.woo_encomendas w where w.woo_id = p.woo_id), p.criado_em)
 where p.origem = 'site';

-- compras no site → bilhetes (agora com o valor de cada bilhete e um aviso à direção)
create or replace function public.ev_criar_bilhetes(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_woo bigint := (p->>'woo_id')::bigint; v_num text := left(coalesce(p->>'numero', ''), 20);
  ev record; v_ped uuid; v_tok text; v_novo boolean; v_total int; v_k int; i jsonb; v_q int; v_fase text; v_unit numeric;
  v_linhas text; cfg public.com_config; v_tarefa uuid; v_valor numeric; v_vendidos int; res jsonb := '[]'::jsonb;
begin
  for ev in select * from public.ev_eventos where ativo order by criado_em loop
    select coalesce(sum(greatest(coalesce(nullif(x->>'qtd', '')::int, 1), 1)), 0) into v_total
      from jsonb_array_elements(coalesce(p->'itens', '[]')) x where lower(x->>'nome') like lower(ev.prefixo) || '%';
    continue when v_total = 0;

    select id, token into v_ped, v_tok from public.ev_pedidos where evento_id = ev.id and woo_id = v_woo;
    v_novo := v_ped is null;
    if v_novo then
      insert into public.ev_pedidos (evento_id, woo_id, numero, token, origem, vendido_em, pagamento)
      values (ev.id, v_woo, v_num, public.ev_aleatorio(18), 'site', coalesce(nullif(p->>'pago_em', '')::timestamptz, now()), left(coalesce(p->>'pagamento', ''), 60))
      returning id, token into v_ped, v_tok;
      v_k := 0;
      for i in select x from jsonb_array_elements(coalesce(p->'itens', '[]')) x where lower(x->>'nome') like lower(ev.prefixo) || '%' loop
        v_q := greatest(coalesce(nullif(i->>'qtd', '')::int, 1), 1);
        v_unit := round(coalesce(nullif(i->>'total', '')::numeric, 0) / v_q, 2);
        v_fase := btrim(regexp_replace(substr(i->>'nome', length(ev.prefixo) + 1), '^[\s\-–—·:|]+', ''));
        for j in 1..v_q loop
          v_k := v_k + 1;
          insert into public.ev_bilhetes (pedido_id, evento_id, fase, n, de, codigo, valor)
          values (v_ped, ev.id, left(v_fase, 60), v_k, v_total, public.ev_aleatorio(12), v_unit);
        end loop;
      end loop;
      select coalesce(sum(valor), 0) into v_valor from public.ev_bilhetes where pedido_id = v_ped;
      update public.ev_pedidos set valor = v_valor where id = v_ped;

      -- faturar: junta os bilhetes à tarefa da encomenda (se houver artigos para a Logística) ou cria a tarefa
      if not coalesce((p->>'sem_tarefa')::boolean, false) then
        select string_agg(coalesce(x->>'qtd', '1') || '× ' || coalesce(x->>'nome', '') || ' · ' || public.com_eur(coalesce(nullif(x->>'total','')::numeric, 0)) || ' €', E'\n')
          into v_linhas from jsonb_array_elements(coalesce(p->'itens', '[]')) x where lower(x->>'nome') like lower(ev.prefixo) || '%';
        select tarefa_id into v_tarefa from public.woo_encomendas where woo_id = v_woo;
        perform set_config('central26.sistema', '1', true);
        if v_tarefa is not null then
          update public.tarefas set notas = coalesce(notas, '') || E'\n\nBilhetes (' || ev.nome || ', sem envio pela Logística):' || E'\n' || coalesce(v_linhas, '')
           where id = v_tarefa;
        else
          select * into cfg from public.com_config where id = 1;
          if cfg.faturador is not null then
            insert into public.tarefas (titulo, marca, freq, prioridade, responsavel_id, prazo, notas)
            values ('Faturar encomenda online #' || v_num || ' · bilhetes ' || ev.nome, 'twentysix', 'unica', 'alta', cfg.faturador, current_date,
                    'Bilhetes vendidos na loja online (' || coalesce(nullif(p->>'pagamento', ''), 'pagamento no site') || '). Criar a fatura no Multixop e concluir esta tarefa. ' ||
                    'Os bilhetes não passam pela Logística: estão em Eventos.' || E'\n\n' || coalesce(v_linhas, '') || E'\n' ||
                    'Total pago (com IVA): ' || public.com_eur(coalesce(nullif(p->>'total','')::numeric, 0)) || ' €')
            returning id into v_tarefa;
            update public.woo_encomendas set tarefa_id = v_tarefa where woo_id = v_woo and tarefa_id is null;
          end if;
        end if;
        perform set_config('central26.sistema', '', true);
      end if;

      -- aviso de venda à direção (notificação na Central e no telemóvel)
      select count(*) into v_vendidos from public.ev_bilhetes where evento_id = ev.id and estado = 'valido';
      insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, link)
      select id, 'evento', 'Bilhetes vendidos · ' || ev.nome,
             v_total || case when v_total = 1 then ' bilhete' else ' bilhetes' end || ' na encomenda #' || v_num || ' (' || public.com_eur(v_valor) || ' €). ' ||
             'Já há ' || v_vendidos || ' bilhetes vendidos.', '#eventos'
        from public.perfis where papel in ('ceo', 'admin') and ativo;
    end if;
    res := res || jsonb_build_object('pedido_id', v_ped, 'evento_id', ev.id, 'token', v_tok, 'novo', v_novo);
  end loop;
  return res;
end $$;
revoke all on function public.ev_criar_bilhetes(jsonb) from public, anon, authenticated;
grant execute on function public.ev_criar_bilhetes(jsonb) to service_role;

-- nomes: só letras, espaços e sinais de nome; 2 a 80 caracteres
create or replace function public.ev_nome_limpo(p text) returns text language sql immutable as $$
  select case when length(x) between 2 and 80 and x ~ '[[:alpha:]]' and x !~ '[<>{}\[\]\\/@#$%^*=+|~`"]' then x end
    from (select btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')) as x) s
$$;

-- convites (direção): uma encomenda «CONVITE-n» com um bilhete por nome, sem valor
create or replace function public.ev_convite(p_evento uuid, p_nomes text[], p_fase text default 'Convite') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_ped uuid; v_tok text; v_num text; v_n int; k int := 0; v_nome text; v_fase text := left(coalesce(nullif(btrim(p_fase), ''), 'Convite'), 60);
begin
  if not public.e_gestor() then raise exception 'Só a direção cria convites.' using errcode = '42501'; end if;
  if not exists (select 1 from public.ev_eventos where id = p_evento) then raise exception 'Evento não encontrado.'; end if;
  v_n := coalesce(array_length(p_nomes, 1), 0);
  if v_n < 1 or v_n > 20 then raise exception 'Indica entre 1 e 20 nomes.'; end if;
  foreach v_nome in array p_nomes loop
    if public.ev_nome_limpo(v_nome) is null then raise exception 'O nome «%» não é válido.', left(coalesce(v_nome, ''), 40); end if;
  end loop;
  v_num := 'CONVITE-' || (select count(*) + 1 from public.ev_pedidos where evento_id = p_evento and origem = 'convite');
  insert into public.ev_pedidos (evento_id, woo_id, numero, token, origem, vendido_em, valor, criado_por)
  values (p_evento, -nextval('public.ev_manual_seq'), v_num, public.ev_aleatorio(18), 'convite', now(), 0, auth.uid())
  returning id, token into v_ped, v_tok;
  foreach v_nome in array p_nomes loop
    k := k + 1;
    insert into public.ev_bilhetes (pedido_id, evento_id, fase, n, de, codigo, titular, titular_em, valor)
    values (v_ped, p_evento, v_fase, k, v_n, public.ev_aleatorio(12), public.ev_nome_limpo(v_nome), now(), 0);
  end loop;
  return jsonb_build_object('pedido_id', v_ped, 'token', v_tok, 'numero', v_num);
end $$;
revoke all on function public.ev_convite(uuid, text[], text) from public, anon;
grant execute on function public.ev_convite(uuid, text[], text) to authenticated;

-- venda à porta (direção e porteiros): bilhetes na hora, com entrada já dada se se pedir, e tarefa de faturar
create or replace function public.ev_venda_porta(p_evento uuid, p_fase text, p_qtd int, p_valor numeric, p_pagamento text, p_nomes text[] default '{}', p_entrar boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  ev record; v_ped uuid; v_tok text; v_num text; v_unit numeric; v_resto numeric; v_nome text; cfg public.com_config; v_quem text;
  v_fase text := left(coalesce(nullif(btrim(p_fase), ''), 'Bilhete à porta'), 60);
  v_pag text := case p_pagamento when 'dinheiro' then 'Dinheiro' when 'mbway' then 'MB WAY' when 'cartao' then 'Cartão (TPA)' when 'transferencia' then 'Transferência' else null end;
begin
  if not public.ev_pode(p_evento) then raise exception 'Sem acesso a este evento.' using errcode = '42501'; end if;
  select * into ev from public.ev_eventos where id = p_evento;
  if p_qtd is null or p_qtd < 1 or p_qtd > 20 then raise exception 'A quantidade tem de ser entre 1 e 20.'; end if;
  if p_valor is null or p_valor < 0 or p_valor > 10000 then raise exception 'Indica o valor total recebido.'; end if;
  if v_pag is null then raise exception 'Escolhe a forma de pagamento.'; end if;
  if coalesce(array_length(p_nomes, 1), 0) > p_qtd then raise exception 'Há mais nomes do que bilhetes.'; end if;
  v_num := 'PORTA-' || (select count(*) + 1 from public.ev_pedidos where evento_id = p_evento and origem = 'porta');
  insert into public.ev_pedidos (evento_id, woo_id, numero, token, origem, vendido_em, valor, pagamento, criado_por, nota_enviada_em)
  values (p_evento, -nextval('public.ev_manual_seq'), v_num, public.ev_aleatorio(18), 'porta', now(), round(p_valor, 2), v_pag, auth.uid(), now())
  returning id, token into v_ped, v_tok;
  v_unit := floor(p_valor / p_qtd * 100) / 100; v_resto := round(p_valor, 2) - v_unit * p_qtd;
  for k in 1..p_qtd loop
    v_nome := case when k <= coalesce(array_length(p_nomes, 1), 0) then public.ev_nome_limpo(p_nomes[k]) end;
    insert into public.ev_bilhetes (pedido_id, evento_id, fase, n, de, codigo, titular, titular_em, valor, entrada_em, entrada_por, entrada_modo)
    values (v_ped, p_evento, v_fase, k, p_qtd, public.ev_aleatorio(12), v_nome, case when v_nome is not null then now() end,
            v_unit + case when k = 1 then v_resto else 0 end,
            case when p_entrar then now() end, case when p_entrar then auth.uid() end, case when p_entrar then 'porta' end);
  end loop;
  -- faturar
  select * into cfg from public.com_config where id = 1;
  select nome into v_quem from public.perfis where id = auth.uid();
  if cfg.faturador is not null then
    perform set_config('central26.sistema', '1', true);
    insert into public.tarefas (titulo, marca, freq, prioridade, responsavel_id, prazo, notas)
    values ('Faturar venda à porta ' || v_num || ' · ' || ev.nome, 'twentysix', 'unica', 'alta', cfg.faturador, current_date,
            'Bilhetes vendidos à porta, registados por ' || coalesce(v_quem, 'alguém da equipa') || ' em Eventos. Criar a fatura no Multixop e concluir esta tarefa.' || E'\n\n' ||
            p_qtd || '× ' || ev.nome || ' - ' || v_fase || E'\n' || 'Pagamento: ' || v_pag || E'\n' || 'Total recebido (com IVA): ' || public.com_eur(round(p_valor, 2)) || ' €');
    perform set_config('central26.sistema', '', true);
  end if;
  return jsonb_build_object('pedido_id', v_ped, 'token', v_tok, 'numero', v_num);
end $$;
revoke all on function public.ev_venda_porta(uuid, text, int, numeric, text, text[], boolean) from public, anon;
grant execute on function public.ev_venda_porta(uuid, text, int, numeric, text, text[], boolean) to authenticated;

-- porta sem internet: lista com o resumo de cada código (o telemóvel compara o resumo do QR lido)
create or replace function public.ev_lista_porta(p_evento uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.ev_pode(p_evento) then raise exception 'Sem acesso a este evento.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'h', encode(sha256(convert_to(b.codigo, 'UTF8')), 'hex'), 'fase', b.fase, 'n', b.n, 'de', b.de,
                                                       'numero', p.numero, 'titular', b.titular, 'estado', b.estado, 'entrada_em', b.entrada_em))
                     from public.ev_bilhetes b join public.ev_pedidos p on p.id = b.pedido_id where b.evento_id = p_evento), '[]'::jsonb);
end $$;
revoke all on function public.ev_lista_porta(uuid) from public, anon;
grant execute on function public.ev_lista_porta(uuid) to authenticated;

-- entradas feitas sem rede: a primeira a chegar à base de dados vale; as outras voltam como conflito
create or replace function public.ev_sincronizar(p_evento uuid, p_itens jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i jsonb; b record; v_em timestamptz; n int := 0; conf jsonb := '[]'::jsonb;
begin
  if not public.ev_pode(p_evento) then raise exception 'Sem acesso a este evento.' using errcode = '42501'; end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) > 500 then raise exception 'Lista inválida.'; end if;
  for i in select x from jsonb_array_elements(p_itens) x loop
    select bl.*, pd.numero into b from public.ev_bilhetes bl join public.ev_pedidos pd on pd.id = bl.pedido_id
     where bl.id = (i->>'id')::uuid and bl.evento_id = p_evento for update of bl;
    if not found then continue; end if;
    v_em := least(greatest(coalesce(nullif(i->>'em', '')::timestamptz, now()), now() - interval '2 days'), now());
    if b.estado <> 'valido' then conf := conf || jsonb_build_object('id', b.id, 'numero', b.numero, 'titular', b.titular, 'motivo', 'cancelado');
    elsif b.entrada_em is not null then
      if b.entrada_por is distinct from auth.uid() or abs(extract(epoch from b.entrada_em - v_em)) > 5 then
        conf := conf || jsonb_build_object('id', b.id, 'numero', b.numero, 'titular', b.titular, 'motivo', 'ja_entrou', 'entrada_em', b.entrada_em);
      end if;
    else
      update public.ev_bilhetes set entrada_em = v_em, entrada_por = auth.uid(), entrada_modo = 'sem_rede' where id = b.id;
      n := n + 1;
    end if;
  end loop;
  return jsonb_build_object('registadas', n, 'conflitos', conf);
end $$;
revoke all on function public.ev_sincronizar(uuid, jsonb) from public, anon;
grant execute on function public.ev_sincronizar(uuid, jsonb) to authenticated;

-- tempo real: uma linha por entrada ou anulação (sem códigos nem nomes)
create table if not exists public.ev_entradas_log (
  id bigint generated always as identity primary key,
  evento_id uuid not null references public.ev_eventos(id) on delete cascade,
  bilhete_id uuid not null references public.ev_bilhetes(id) on delete cascade,
  tipo text not null check (tipo in ('entrada', 'anulada')),
  em timestamptz not null default now()
);
create index if not exists ev_entradas_log_evento on public.ev_entradas_log (evento_id, em);
alter table public.ev_entradas_log enable row level security;
drop policy if exists ev_entradas_log_ler on public.ev_entradas_log;
create policy ev_entradas_log_ler on public.ev_entradas_log for select to authenticated using (public.ev_pode(evento_id));
drop policy if exists membro_ativo on public.ev_entradas_log;
create policy membro_ativo on public.ev_entradas_log as restrictive for all to authenticated using ((select public.e_membro()));
revoke all on public.ev_entradas_log from anon, authenticated;
grant select on public.ev_entradas_log to authenticated;

create or replace function public.ev_entradas_registar() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.entrada_em is distinct from old.entrada_em then
    insert into public.ev_entradas_log (evento_id, bilhete_id, tipo) values (new.evento_id, new.id, case when new.entrada_em is null then 'anulada' else 'entrada' end);
  end if;
  return new;
end $$;
drop trigger if exists ev_entradas_registar on public.ev_bilhetes;
create trigger ev_entradas_registar after update of entrada_em on public.ev_bilhetes for each row execute function public.ev_entradas_registar();
drop trigger if exists ev_entradas_registar_novo on public.ev_bilhetes;
create or replace function public.ev_entradas_registar_novo() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.entrada_em is not null then insert into public.ev_entradas_log (evento_id, bilhete_id, tipo) values (new.evento_id, new.id, 'entrada'); end if;
  return new;
end $$;
create trigger ev_entradas_registar_novo after insert on public.ev_bilhetes for each row execute function public.ev_entradas_registar_novo();
do $$ begin
  alter publication supabase_realtime add table public.ev_entradas_log;
exception when duplicate_object then null; end $$;

-- vendas e receitas (direção)
create or replace function public.ev_vendas(p_evento uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.e_gestor() then raise exception 'Só a direção vê as vendas.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'por_dia', coalesce((select jsonb_agg(jsonb_build_object('dia', dia, 'bilhetes', n, 'valor', v) order by dia) from (
        select (coalesce(p.vendido_em, p.criado_em) at time zone 'Europe/Lisbon')::date as dia, count(*) as n, sum(b.valor) as v
          from public.ev_bilhetes b join public.ev_pedidos p on p.id = b.pedido_id
         where b.evento_id = p_evento and b.estado = 'valido' group by 1) d), '[]'::jsonb),
    'por_fase', coalesce((select jsonb_agg(jsonb_build_object('fase', fase, 'origem', origem, 'bilhetes', n, 'valor', v, 'entraram', e) order by origem, fase) from (
        select b.fase, p.origem, count(*) as n, sum(b.valor) as v, count(b.entrada_em) as e
          from public.ev_bilhetes b join public.ev_pedidos p on p.id = b.pedido_id
         where b.evento_id = p_evento and b.estado = 'valido' group by 1, 2) f), '[]'::jsonb),
    'por_pagamento', coalesce((select jsonb_agg(jsonb_build_object('pagamento', pg, 'valor', v) order by v desc) from (
        select coalesce(nullif(p.pagamento, ''), 'Site') as pg, sum(p.valor) as v from public.ev_pedidos p
         where p.evento_id = p_evento and p.estado = 'ativo' and p.origem <> 'convite' group by 1) g), '[]'::jsonb),
    'valor', coalesce((select sum(b.valor) from public.ev_bilhetes b where b.evento_id = p_evento and b.estado = 'valido'), 0),
    'pedidos', coalesce((select jsonb_object_agg(p.id, p.valor) from public.ev_pedidos p where p.evento_id = p_evento), '{}'::jsonb));
end $$;
revoke all on function public.ev_vendas(uuid) from public, anon;
grant execute on function public.ev_vendas(uuid) to authenticated;

-- inquérito pós-evento: uma resposta por encomenda, sem dados pessoais
create table if not exists public.ev_inqueritos (
  pedido_id uuid primary key references public.ev_pedidos(id) on delete cascade,
  evento_id uuid not null references public.ev_eventos(id) on delete cascade,
  nota int not null check (nota between 0 and 10),
  gostou text not null default '' check (length(gostou) <= 1000),
  melhorar text not null default '' check (length(melhorar) <= 1000),
  criado_em timestamptz not null default now()
);
alter table public.ev_inqueritos enable row level security;
drop policy if exists ev_inqueritos_ler on public.ev_inqueritos;
create policy ev_inqueritos_ler on public.ev_inqueritos for select to authenticated using (public.e_gestor());
drop policy if exists membro_ativo on public.ev_inqueritos;
create policy membro_ativo on public.ev_inqueritos as restrictive for all to authenticated using ((select public.e_membro()));
revoke all on public.ev_inqueritos from anon, authenticated;
grant select (evento_id, nota, gostou, melhorar, criado_em) on public.ev_inqueritos to authenticated;

create or replace function public.ev_inquerito_publico(p_token text, p_nota int, p_gostou text, p_melhorar text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pd record;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{20,40}$' then return jsonb_build_object('erro', 'Link inválido.'); end if;
  select x.id, x.evento_id, x.estado, e.inicio, e.inquerito into pd from public.ev_pedidos x join public.ev_eventos e on e.id = x.evento_id where x.token = p_token;
  if not found then return jsonb_build_object('erro', 'Link inválido.'); end if;
  if not pd.inquerito or pd.inicio is null or now() < pd.inicio then return jsonb_build_object('erro', 'O inquérito ainda não está aberto.'); end if;
  if now() > pd.inicio + interval '30 days' then return jsonb_build_object('erro', 'O inquérito já fechou.'); end if;
  if p_nota is null or p_nota < 0 or p_nota > 10 then return jsonb_build_object('erro', 'Escolha uma nota de 0 a 10.'); end if;
  if exists (select 1 from public.ev_inqueritos where pedido_id = pd.id) then return jsonb_build_object('erro', 'Este inquérito já foi respondido. Obrigado!'); end if;
  insert into public.ev_inqueritos (pedido_id, evento_id, nota, gostou, melhorar)
  values (pd.id, pd.evento_id, p_nota, left(btrim(coalesce(p_gostou, '')), 1000), left(btrim(coalesce(p_melhorar, '')), 1000));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.ev_inquerito_publico(text, int, text, text) from public;
grant execute on function public.ev_inquerito_publico(text, int, text, text) to anon, authenticated;

-- página pública: como chegar e o estado do inquérito
create or replace function public.ev_bilhete_publico(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare pd record;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{20,40}$' then return null; end if;
  select x.id, x.numero, x.estado, x.origem, e.nome, e.inicio, e.inicio_texto, e.local, e.imagem, e.cor, e.detalhe, e.morada, e.mapa, e.estacionamento, e.contacto, e.inquerito
    into pd from public.ev_pedidos x join public.ev_eventos e on e.id = x.evento_id where x.token = p_token;
  if not found then return null; end if;
  return jsonb_build_object('evento', pd.nome, 'inicio', pd.inicio, 'inicio_texto', pd.inicio_texto, 'local', pd.local, 'numero', pd.numero, 'estado', pd.estado,
    'origem', pd.origem, 'imagem', pd.imagem, 'cor', pd.cor, 'detalhe', pd.detalhe,
    'morada', pd.morada, 'mapa', pd.mapa, 'estacionamento', pd.estacionamento, 'contacto', pd.contacto,
    'inquerito', pd.inquerito and pd.inicio is not null and now() >= pd.inicio and now() <= pd.inicio + interval '30 days' and pd.estado = 'ativo',
    'inquerito_feito', exists (select 1 from public.ev_inqueritos q where q.pedido_id = pd.id),
    'bilhetes', coalesce((select jsonb_agg(jsonb_build_object('fase', b.fase, 'n', b.n, 'de', b.de, 'codigo', 'C26-' || b.codigo, 'estado', b.estado,
                                                              'usado', b.entrada_em is not null, 'titular', b.titular) order by b.n)
                            from public.ev_bilhetes b where b.pedido_id = pd.id), '[]'::jsonb));
end $$;
revoke all on function public.ev_bilhete_publico(text) from public;
grant execute on function public.ev_bilhete_publico(text) to anon, authenticated, service_role;

-- lembrete na véspera e inquérito no dia seguinte (função «woo», com o relógio de 10 em 10 minutos)
create or replace function public.ev_por_avisar(p_tipo text) returns table (pedido_id uuid, woo_id bigint, token text, evento_id uuid)
language sql stable security definer set search_path = public as $$
  select p.id, p.woo_id, p.token, e.id
    from public.ev_pedidos p join public.ev_eventos e on e.id = p.evento_id
   where p.origem = 'site' and p.woo_id > 0 and p.estado = 'ativo' and p.nota_enviada_em is not null and e.inicio is not null
     and exists (select 1 from public.ev_bilhetes b where b.pedido_id = p.id and b.estado = 'valido')
     and case p_tipo
       when 'lembrete' then e.lembrete and p.lembrete_em is null and p.nota_enviada_em < now() - interval '6 hours'
         and (now() at time zone 'Europe/Lisbon')::date = (e.inicio at time zone 'Europe/Lisbon')::date - 1
         and extract(hour from now() at time zone 'Europe/Lisbon') >= 10
       when 'inquerito' then e.inquerito and p.inquerito_em is null
         and (now() at time zone 'Europe/Lisbon')::date between (e.inicio at time zone 'Europe/Lisbon')::date + 1 and (e.inicio at time zone 'Europe/Lisbon')::date + 7
         and extract(hour from now() at time zone 'Europe/Lisbon') >= 11
         and exists (select 1 from public.ev_bilhetes b where b.pedido_id = p.id and b.entrada_em is not null)
         and not exists (select 1 from public.ev_inqueritos q where q.pedido_id = p.id)
       else false end
   order by p.criado_em limit 25
$$;
revoke all on function public.ev_por_avisar(text) from public, anon, authenticated;
grant execute on function public.ev_por_avisar(text) to service_role;

-- The Real Cut: link do mapa (o resto, a direção preenche em Eventos → Definições)
update public.ev_eventos set mapa = 'https://www.google.com/maps/search/?api=1&query=Bombeiros+Volunt%C3%A1rios+de+Valadares%2C+Vila+Nova+de+Gaia'
 where nome = 'The Real Cut' and mapa = '';

-- modos de entrada novos: venda à porta e sem rede (aplicado em produção como 56b_eventos_modos_entrada)
alter table public.ev_bilhetes drop constraint if exists ev_bilhetes_entrada_modo_check;
alter table public.ev_bilhetes add constraint ev_bilhetes_entrada_modo_check check (entrada_modo = any (array['qr', 'manual', 'porta', 'sem_rede']));

-- envio dos bilhetes por email: só encomendas do site (convites seguem pela Central; vendas à porta não levam email)
-- (aplicado em produção como 56c_eventos_por_enviar_site)
create or replace function public.ev_por_enviar(p_evento uuid, p_pedidos uuid[] default null) returns table (pedido_id uuid, woo_id bigint, numero text, token text, evento text, inicio timestamptz, local text, bilhetes int)
language sql stable security definer set search_path = public as $$
  select pd.id, pd.woo_id, pd.numero, pd.token, e.nome, e.inicio, e.local,
         (select count(*)::int from public.ev_bilhetes b where b.pedido_id = pd.id and b.estado = 'valido')
    from public.ev_pedidos pd join public.ev_eventos e on e.id = pd.evento_id
   where pd.evento_id = p_evento and pd.estado = 'ativo' and pd.origem = 'site' and pd.woo_id > 0
     and (case when p_pedidos is null then pd.nota_enviada_em is null else pd.id = any (p_pedidos) end)
   order by pd.criado_em $$;
revoke all on function public.ev_por_enviar(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.ev_por_enviar(uuid, uuid[]) to service_role;
