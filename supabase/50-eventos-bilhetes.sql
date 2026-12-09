-- Central 26 — 50 · Eventos e bilhetes (primeiro: The Real Cut, da TwentySix). Pode ser corrido mais do que uma vez.
--
-- • ev_eventos: cada evento, com o nome dos produtos do site que são bilhetes (prefixo), data, local,
--   quem lê os bilhetes à porta e se a nota com os bilhetes segue sozinha para o cliente.
-- • ev_pedidos: uma encomenda do site com bilhetes. O «token» é o segredo do link que o cliente recebe.
-- • ev_bilhetes: um bilhete por unidade comprada, com o código do QR e a entrada.
-- Não se guardam nomes nem contactos dos clientes: o bilhete identifica-se pelo número da encomenda.
-- Os bilhetes deixam de ir para a Logística; a tarefa de faturar mantém-se.
-- Os códigos e os tokens nunca são lidos diretamente: só pelas funções (porta, página do bilhete e envio).

-- --------------------------------------------------------------------- tabelas
create table if not exists public.ev_eventos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(nome) between 2 and 120),
  prefixo text not null check (length(prefixo) between 3 and 120),   -- nome dos produtos no site que são bilhetes (começa por)
  inicio timestamptz,
  local text not null default '' check (length(local) <= 200),
  porteiros uuid[] not null default '{}',                             -- quem lê os bilhetes à porta (além da direção)
  enviar_auto boolean not null default false,                         -- a nota com os bilhetes segue sozinha para o cliente
  ativo boolean not null default true,
  criado_em timestamptz not null default now(), criado_por uuid references public.perfis(id) on delete set null,
  atualizado_em timestamptz not null default now()
);

create table if not exists public.ev_pedidos (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.ev_eventos(id) on delete cascade,
  woo_id bigint not null,
  numero text not null,
  token text not null unique,
  estado text not null default 'ativo' check (estado in ('ativo', 'cancelado')),
  nota_enviada_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (evento_id, woo_id)
);

create table if not exists public.ev_bilhetes (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.ev_pedidos(id) on delete cascade,
  evento_id uuid not null references public.ev_eventos(id) on delete cascade,
  fase text not null default '',
  n int not null, de int not null,
  codigo text not null unique,
  estado text not null default 'valido' check (estado in ('valido', 'cancelado')),
  entrada_em timestamptz, entrada_por uuid references public.perfis(id) on delete set null,
  entrada_modo text check (entrada_modo in ('qr', 'manual')),
  criado_em timestamptz not null default now()
);
create index if not exists ev_bilhetes_pedido on public.ev_bilhetes (pedido_id);
create index if not exists ev_bilhetes_evento on public.ev_bilhetes (evento_id);

-- --------------------------------------------------------------------- permissões
create or replace function public.ev_pode(p_evento uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.e_membro() and (public.e_gestor()
    or exists (select 1 from public.ev_eventos e where e.id = p_evento and auth.uid() = any (e.porteiros))), false) $$;
revoke all on function public.ev_pode(uuid) from public, anon;
grant execute on function public.ev_pode(uuid) to authenticated;

alter table public.ev_eventos enable row level security;
alter table public.ev_pedidos enable row level security;
alter table public.ev_bilhetes enable row level security;

drop policy if exists ev_eventos_ler on public.ev_eventos;
create policy ev_eventos_ler on public.ev_eventos for select to authenticated using (public.ev_pode(id));
drop policy if exists ev_eventos_gerir on public.ev_eventos;
create policy ev_eventos_gerir on public.ev_eventos for all to authenticated using (public.e_gestor()) with check (public.e_gestor());
drop policy if exists ev_pedidos_ler on public.ev_pedidos;
create policy ev_pedidos_ler on public.ev_pedidos for select to authenticated using (public.ev_pode(evento_id));
drop policy if exists ev_bilhetes_ler on public.ev_bilhetes;
create policy ev_bilhetes_ler on public.ev_bilhetes for select to authenticated using (public.ev_pode(evento_id));

-- barreira global (como nas outras tabelas)
do $$ declare t text; begin
  foreach t in array array['ev_eventos', 'ev_pedidos', 'ev_bilhetes'] loop
    execute format('drop policy if exists membro_ativo on public.%I', t);
    execute format('create policy membro_ativo on public.%I as restrictive for all to authenticated using ((select public.e_membro())) with check ((select public.e_membro()))', t);
  end loop;
end $$;

-- códigos e tokens nunca saem por leitura direta
revoke all on public.ev_pedidos, public.ev_bilhetes from anon, authenticated;
grant select (id, evento_id, woo_id, numero, estado, nota_enviada_em, criado_em) on public.ev_pedidos to authenticated;
grant select (id, pedido_id, evento_id, fase, n, de, estado, entrada_em, entrada_por, entrada_modo, criado_em) on public.ev_bilhetes to authenticated;
revoke all on public.ev_eventos from anon;
grant select, insert, update, delete on public.ev_eventos to authenticated;

create or replace function public.ev_eventos_antes() returns trigger language plpgsql set search_path = public as $$
begin
  new.atualizado_em := now();
  if tg_op = 'INSERT' then new.criado_por := auth.uid(); end if;
  new.porteiros := coalesce((select array_agg(distinct x) from unnest(new.porteiros) x where x is not null), '{}');
  return new;
end $$;
drop trigger if exists ev_eventos_antes on public.ev_eventos;
create trigger ev_eventos_antes before insert or update on public.ev_eventos for each row execute function public.ev_eventos_antes();

-- --------------------------------------------------------------------- códigos
create or replace function public.ev_aleatorio(p_bytes int) returns text language sql volatile set search_path = public as $$
  select translate(rtrim(encode(extensions.gen_random_bytes(p_bytes), 'base64'), '='), '+/', '-_') $$;
revoke all on function public.ev_aleatorio(int) from public, anon, authenticated;

-- --------------------------------------------------------------------- criar os bilhetes de uma encomenda do site (função «woo»)
-- p = { woo_id, numero, pagamento, total, itens: [{woo_id, nome, qtd, total}], sem_tarefa? }
-- Só os artigos cujo nome começa pelo prefixo de um evento ativo contam como bilhetes.
-- Devolve [{pedido_id, evento_id, token, novo}] (um por evento).
create or replace function public.ev_criar_bilhetes(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_woo bigint := (p->>'woo_id')::bigint; v_num text := left(coalesce(p->>'numero', ''), 20);
  ev record; v_ped uuid; v_tok text; v_novo boolean; v_total int; v_k int; i jsonb; v_q int; v_fase text;
  v_linhas text; cfg public.com_config; v_tarefa uuid; res jsonb := '[]'::jsonb;
begin
  for ev in select * from public.ev_eventos where ativo order by criado_em loop
    select coalesce(sum(greatest(coalesce(nullif(x->>'qtd', '')::int, 1), 1)), 0) into v_total
      from jsonb_array_elements(coalesce(p->'itens', '[]')) x where lower(x->>'nome') like lower(ev.prefixo) || '%';
    continue when v_total = 0;

    select id, token into v_ped, v_tok from public.ev_pedidos where evento_id = ev.id and woo_id = v_woo;
    v_novo := v_ped is null;
    if v_novo then
      insert into public.ev_pedidos (evento_id, woo_id, numero, token) values (ev.id, v_woo, v_num, public.ev_aleatorio(18))
      returning id, token into v_ped, v_tok;
      v_k := 0;
      for i in select x from jsonb_array_elements(coalesce(p->'itens', '[]')) x where lower(x->>'nome') like lower(ev.prefixo) || '%' loop
        v_q := greatest(coalesce(nullif(i->>'qtd', '')::int, 1), 1);
        v_fase := btrim(regexp_replace(substr(i->>'nome', length(ev.prefixo) + 1), '^[\s\-–—·:|]+', ''));
        for j in 1..v_q loop
          v_k := v_k + 1;
          insert into public.ev_bilhetes (pedido_id, evento_id, fase, n, de, codigo)
          values (v_ped, ev.id, left(v_fase, 60), v_k, v_total, public.ev_aleatorio(12));
        end loop;
      end loop;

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
    end if;
    res := res || jsonb_build_object('pedido_id', v_ped, 'evento_id', ev.id, 'token', v_tok, 'novo', v_novo);
  end loop;
  return res;
end $$;
revoke all on function public.ev_criar_bilhetes(jsonb) from public, anon, authenticated;
grant execute on function public.ev_criar_bilhetes(jsonb) to service_role;

-- cancelada ou reembolsada no site → os bilhetes por usar deixam de valer
create or replace function public.ev_cancelar_pedido(p_woo bigint) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.ev_bilhetes b set estado = 'cancelado'
    from public.ev_pedidos pd where pd.id = b.pedido_id and pd.woo_id = p_woo and b.estado = 'valido' and b.entrada_em is null;
  get diagnostics n = row_count;
  update public.ev_pedidos set estado = 'cancelado' where woo_id = p_woo and estado = 'ativo';
  return n;
end $$;
revoke all on function public.ev_cancelar_pedido(bigint) from public, anon, authenticated;
grant execute on function public.ev_cancelar_pedido(bigint) to service_role;

-- pedidos cuja nota ainda não seguiu (função «woo», envio)
create or replace function public.ev_por_enviar(p_evento uuid, p_pedidos uuid[] default null) returns table (pedido_id uuid, woo_id bigint, numero text, token text, evento text, inicio timestamptz, local text, bilhetes int)
language sql stable security definer set search_path = public as $$
  select pd.id, pd.woo_id, pd.numero, pd.token, e.nome, e.inicio, e.local,
         (select count(*)::int from public.ev_bilhetes b where b.pedido_id = pd.id and b.estado = 'valido')
    from public.ev_pedidos pd join public.ev_eventos e on e.id = pd.evento_id
   where pd.evento_id = p_evento and pd.estado = 'ativo'
     and (case when p_pedidos is null then pd.nota_enviada_em is null else pd.id = any (p_pedidos) end)
   order by pd.criado_em $$;
revoke all on function public.ev_por_enviar(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.ev_por_enviar(uuid, uuid[]) to service_role;

-- --------------------------------------------------------------------- à porta
-- lê um QR: devolve o resultado e, se for válido, regista a entrada (uma só vez, mesmo com dois leitores ao mesmo tempo)
create or replace function public.ev_entrada(p_evento uuid, p_codigo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b record; v_cod text := btrim(coalesce(p_codigo, '')); v_quem text;
begin
  if not public.ev_pode(p_evento) then raise exception 'Sem acesso a este evento.' using errcode = '42501'; end if;
  v_cod := regexp_replace(v_cod, '^.*[#/=]', '');            -- aceita o link completo ou só o código
  v_cod := regexp_replace(v_cod, '^C26-', '');
  if v_cod !~ '^[A-Za-z0-9_-]{12,40}$' then return jsonb_build_object('resultado', 'invalido'); end if;
  select bl.*, pd.numero into b from public.ev_bilhetes bl join public.ev_pedidos pd on pd.id = bl.pedido_id where bl.codigo = v_cod for update of bl;
  if not found then return jsonb_build_object('resultado', 'invalido'); end if;
  if b.evento_id <> p_evento then return jsonb_build_object('resultado', 'outro_evento', 'evento', (select nome from public.ev_eventos where id = b.evento_id)); end if;
  if b.estado = 'cancelado' then return jsonb_build_object('resultado', 'cancelado', 'numero', b.numero, 'fase', b.fase, 'n', b.n, 'de', b.de); end if;
  if b.entrada_em is not null then
    select nome into v_quem from public.perfis where id = b.entrada_por;
    return jsonb_build_object('resultado', 'ja_entrou', 'numero', b.numero, 'fase', b.fase, 'n', b.n, 'de', b.de, 'entrada_em', b.entrada_em, 'entrada_por', coalesce(v_quem, ''));
  end if;
  update public.ev_bilhetes set entrada_em = now(), entrada_por = auth.uid(), entrada_modo = 'qr' where id = b.id;
  return jsonb_build_object('resultado', 'ok', 'id', b.id, 'numero', b.numero, 'fase', b.fase, 'n', b.n, 'de', b.de);
end $$;
revoke all on function public.ev_entrada(uuid, text) from public, anon;
grant execute on function public.ev_entrada(uuid, text) to authenticated;

-- entrada à mão (pelo número da encomenda, sem QR) e anular uma entrada feita por engano
create or replace function public.ev_entrada_manual(p_bilhete uuid, p_anular boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b public.ev_bilhetes;
begin
  select * into b from public.ev_bilhetes where id = p_bilhete for update;
  if not found or not public.ev_pode(b.evento_id) then raise exception 'Sem acesso a este bilhete.' using errcode = '42501'; end if;
  if p_anular then
    if not public.e_gestor() and b.entrada_por is distinct from auth.uid() then raise exception 'Só a direção ou quem deu a entrada a pode anular.' using errcode = '42501'; end if;
    update public.ev_bilhetes set entrada_em = null, entrada_por = null, entrada_modo = null where id = b.id;
    return jsonb_build_object('resultado', 'anulada');
  end if;
  if b.estado = 'cancelado' then return jsonb_build_object('resultado', 'cancelado'); end if;
  if b.entrada_em is not null then return jsonb_build_object('resultado', 'ja_entrou', 'entrada_em', b.entrada_em); end if;
  update public.ev_bilhetes set entrada_em = now(), entrada_por = auth.uid(), entrada_modo = 'manual' where id = b.id;
  return jsonb_build_object('resultado', 'ok');
end $$;
revoke all on function public.ev_entrada_manual(uuid, boolean) from public, anon;
grant execute on function public.ev_entrada_manual(uuid, boolean) to authenticated;

-- --------------------------------------------------------------------- página do bilhete (pública, só com o token do link)
create or replace function public.ev_bilhete_publico(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare pd record;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{20,40}$' then return null; end if;
  select x.id, x.numero, x.estado, e.nome, e.inicio, e.local into pd
    from public.ev_pedidos x join public.ev_eventos e on e.id = x.evento_id where x.token = p_token;
  if not found then return null; end if;
  return jsonb_build_object('evento', pd.nome, 'inicio', pd.inicio, 'local', pd.local, 'numero', pd.numero, 'estado', pd.estado,
    'bilhetes', coalesce((select jsonb_agg(jsonb_build_object('fase', b.fase, 'n', b.n, 'de', b.de, 'codigo', 'C26-' || b.codigo, 'estado', b.estado, 'usado', b.entrada_em is not null) order by b.n)
                            from public.ev_bilhetes b where b.pedido_id = pd.id), '[]'::jsonb));
end $$;
revoke all on function public.ev_bilhete_publico(text) from public;
grant execute on function public.ev_bilhete_publico(text) to anon, authenticated;

-- --------------------------------------------------------------------- primeiro evento
insert into public.ev_eventos (nome, prefixo)
select 'The Real Cut', 'The Real Cut' where not exists (select 1 from public.ev_eventos where prefixo = 'The Real Cut');
