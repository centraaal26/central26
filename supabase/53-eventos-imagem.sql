-- Central 26 — 53 · Imagem, cor e horário dos eventos (email e página dos bilhetes). Aplicado como 53_eventos_imagem.
alter table public.ev_eventos add column if not exists imagem text not null default '' check (length(imagem) <= 300);
alter table public.ev_eventos add column if not exists cor text not null default '#C8A46A' check (cor ~ '^#[0-9A-Fa-f]{6}$');
alter table public.ev_eventos add column if not exists detalhe text not null default '' check (length(detalhe) <= 120);

create or replace function public.ev_bilhete_publico(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare pd record;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{20,40}$' then return null; end if;
  select x.id, x.numero, x.estado, e.nome, e.inicio, e.inicio_texto, e.local, e.imagem, e.cor, e.detalhe into pd
    from public.ev_pedidos x join public.ev_eventos e on e.id = x.evento_id where x.token = p_token;
  if not found then return null; end if;
  return jsonb_build_object('evento', pd.nome, 'inicio', pd.inicio, 'inicio_texto', pd.inicio_texto, 'local', pd.local, 'numero', pd.numero, 'estado', pd.estado,
    'imagem', pd.imagem, 'cor', pd.cor, 'detalhe', pd.detalhe,
    'bilhetes', coalesce((select jsonb_agg(jsonb_build_object('fase', b.fase, 'n', b.n, 'de', b.de, 'codigo', 'C26-' || b.codigo, 'estado', b.estado,
                                                              'usado', b.entrada_em is not null, 'titular', b.titular) order by b.n)
                            from public.ev_bilhetes b where b.pedido_id = pd.id), '[]'::jsonb));
end $$;
revoke all on function public.ev_bilhete_publico(text) from public;
grant execute on function public.ev_bilhete_publico(text) to anon, authenticated, service_role;

update public.ev_eventos set imagem = 'img/eventos-the-real-cut.jpg', cor = '#D03880', detalhe = 'Evento das 10h às 17h',
       local = 'Salão Nobre dos Bombeiros Voluntários de Valadares, Vila Nova de Gaia'
 where prefixo = 'The Real Cut';
