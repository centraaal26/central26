-- =====================================================================
-- Central 26 · v1.68 · Código do colega (eventos)
-- Cada encomenda de bilhetes do site recebe um código próprio (ex.: COLEGA-7K2QX), criado como cupão no site
-- pela função «woo»: o colega tem desconto no bilhete e, por cada colega que o usar, quem o deu ganha uma
-- entrada extra no sorteio. O código aparece no email e na página do bilhete; em Eventos vê-se quem trouxe quem.
-- Corre depois de 56-eventos-porta-vendas.sql. Pode correr-se mais do que uma vez.
-- =====================================================================
alter table public.ev_eventos add column if not exists colega_ativo boolean not null default false;
alter table public.ev_eventos add column if not exists colega_pct numeric not null default 5;
alter table public.ev_pedidos add column if not exists cupao_colega text;
alter table public.ev_pedidos add column if not exists cupoes text[] not null default '{}';
create unique index if not exists ev_pedidos_cupao_colega on public.ev_pedidos (upper(cupao_colega)) where cupao_colega is not null;
create index if not exists ev_pedidos_cupoes on public.ev_pedidos using gin (cupoes);
do $$ begin
  alter table public.ev_eventos add constraint ev_eventos_colega_pct check (colega_pct > 0 and colega_pct <= 50);
exception when duplicate_object then null; end $$;

-- quantos colegas usaram o código de uma encomenda (encomendas ativas)
create or replace function public.ev_colegas_de(p_pedido uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.ev_pedidos o, public.ev_pedidos p
   where p.id = p_pedido and p.cupao_colega is not null and o.id <> p.id and o.estado = 'ativo'
     and upper(p.cupao_colega) = any (select upper(c) from unnest(o.cupoes) c)
$$;
revoke all on function public.ev_colegas_de(uuid) from public, anon, authenticated;
grant execute on function public.ev_colegas_de(uuid) to service_role;

create or replace function public.ev_bilhete_publico(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare pd record;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{20,40}$' then return null; end if;
  select x.id, x.numero, x.estado, x.origem, x.cupao_colega, e.nome, e.inicio, e.inicio_texto, e.local, e.imagem, e.cor, e.detalhe, e.morada, e.mapa, e.estacionamento, e.contacto,
         e.inquerito, e.cores_fases, e.logo, e.colega_ativo, e.colega_pct
    into pd from public.ev_pedidos x join public.ev_eventos e on e.id = x.evento_id where x.token = p_token;
  if not found then return null; end if;
  return jsonb_build_object('evento', pd.nome, 'inicio', pd.inicio, 'inicio_texto', pd.inicio_texto, 'local', pd.local, 'numero', pd.numero, 'estado', pd.estado,
    'origem', pd.origem, 'imagem', pd.imagem, 'cor', pd.cor, 'detalhe', pd.detalhe,
    'morada', pd.morada, 'mapa', pd.mapa, 'estacionamento', pd.estacionamento, 'contacto', pd.contacto, 'cores', pd.cores_fases, 'logo', pd.logo,
    'inquerito', pd.inquerito and pd.inicio is not null and now() >= pd.inicio and now() <= pd.inicio + interval '30 days' and pd.estado = 'ativo',
    'inquerito_feito', exists (select 1 from public.ev_inqueritos q where q.pedido_id = pd.id),
    'colega', case when pd.colega_ativo and pd.cupao_colega is not null and pd.estado = 'ativo' and (pd.inicio is null or now() < pd.inicio)
                   then jsonb_build_object('codigo', pd.cupao_colega, 'pct', pd.colega_pct, 'colegas', public.ev_colegas_de(pd.id)) end,
    'bilhetes', coalesce((select jsonb_agg(jsonb_build_object('fase', b.fase, 'n', b.n, 'de', b.de, 'codigo', 'C26-' || b.codigo, 'estado', b.estado,
                                                              'usado', b.entrada_em is not null, 'titular', b.titular) order by b.n)
                            from public.ev_bilhetes b where b.pedido_id = pd.id), '[]'::jsonb));
end $$;
revoke all on function public.ev_bilhete_publico(text) from public;
grant execute on function public.ev_bilhete_publico(text) to anon, authenticated, service_role;

-- Eventos → Sorteio (direção): cada encomenda com os seus bilhetes, o código e os colegas que trouxe
create or replace function public.ev_sorteio(p_evento uuid) returns table (numero text, bilhetes int, codigo text, colegas int, entradas int, titulares text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.e_gestor() then raise exception 'Só a direção vê o sorteio.' using errcode = '42501'; end if;
  return query
  select p.numero, (select count(*)::int from public.ev_bilhetes b where b.pedido_id = p.id and b.estado = 'valido'),
         p.cupao_colega, public.ev_colegas_de(p.id),
         (select count(*)::int from public.ev_bilhetes b where b.pedido_id = p.id and b.estado = 'valido') + public.ev_colegas_de(p.id),
         (select string_agg(b.titular, ', ' order by b.n) from public.ev_bilhetes b where b.pedido_id = p.id and b.estado = 'valido' and b.titular is not null)
    from public.ev_pedidos p
   where p.evento_id = p_evento and p.estado = 'ativo' and p.origem = 'site'
   order by 5 desc, p.numero;
end $$;
revoke all on function public.ev_sorteio(uuid) from public, anon;
grant execute on function public.ev_sorteio(uuid) to authenticated, service_role;

update public.ev_eventos set colega_ativo = true, colega_pct = 5 where nome = 'The Real Cut' and not colega_ativo;
