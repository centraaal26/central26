-- Central 26 — 51 · Bilhetes por email (aplicado em produção como 51_bilhetes_email). Pode ser corrido mais do que uma vez.
-- • ev_eventos.inicio_texto: o que acontece à hora do evento (ex.: «Abertura de portas»), no email, no PDF e na página.
-- • ev_bilhete_publico devolve também o inicio_texto e pode ser chamada pela função «woo» (service_role) para montar o email.
alter table public.ev_eventos add column if not exists inicio_texto text not null default 'Início' check (length(inicio_texto) between 1 and 40);

create or replace function public.ev_bilhete_publico(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare pd record;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{20,40}$' then return null; end if;
  select x.id, x.numero, x.estado, e.nome, e.inicio, e.inicio_texto, e.local into pd
    from public.ev_pedidos x join public.ev_eventos e on e.id = x.evento_id where x.token = p_token;
  if not found then return null; end if;
  return jsonb_build_object('evento', pd.nome, 'inicio', pd.inicio, 'inicio_texto', pd.inicio_texto, 'local', pd.local, 'numero', pd.numero, 'estado', pd.estado,
    'bilhetes', coalesce((select jsonb_agg(jsonb_build_object('fase', b.fase, 'n', b.n, 'de', b.de, 'codigo', 'C26-' || b.codigo, 'estado', b.estado, 'usado', b.entrada_em is not null) order by b.n)
                            from public.ev_bilhetes b where b.pedido_id = pd.id), '[]'::jsonb));
end $$;
revoke all on function public.ev_bilhete_publico(text) from public;
grant execute on function public.ev_bilhete_publico(text) to anon, authenticated, service_role;
