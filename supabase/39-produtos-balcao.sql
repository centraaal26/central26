-- Central 26 · 39 · Produtos vendidos ao balcão por cada barbeiro (a partir da leitura de caixa)
-- Cada linha das «Entradas» pode ser um serviço ou um produto ({"tipo":"produto"}): o responsável confirma ao guardar.
-- «Os meus números» separa serviços e produtos, mostra a comissão estimada e a posição do barbeiro na loja (sem nomes).

-- percentagem de comissão dos barbeiros nos produtos (com_config, script 32), para quem não lê a com_config
create or replace function public.bar_comissao_produtos() returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select comissao_barbeiros from public.com_config where id = 1), 15)
$$;
revoke all on function public.bar_comissao_produtos() from public, anon;
grant execute on function public.bar_comissao_produtos() to authenticated;

create or replace function public.bar_meus_numeros(p_de date, p_ate date) returns jsonb
language sql stable security definer set search_path = public as $$
  with a as (select loja_id, upper(trim(nome)) as nome from public.bar_alias where perfil_id = auth.uid()),
  linhas as (
    select l.loja_id, l.dia, upper(trim(e->>'barbeiro')) as b, upper(trim(coalesce(e->>'servico', ''))) as s,
           coalesce(nullif(e->>'qtd','')::numeric, 0) as q, coalesce(nullif(e->>'valor','')::numeric, 0) as v,
           coalesce(e->>'tipo', 'servico') = 'produto' as prod
      from public.bar_leituras l cross join lateral jsonb_array_elements(l.entradas) e
     where l.dia between p_de and p_ate and l.loja_id in (select loja_id from a)
  ),
  minhas as (select x.* from linhas x join a on a.loja_id = x.loja_id and a.nome = x.b),
  -- posição de cada barbeiro em produtos vendidos (valor), por loja
  pos_prod as (
    select loja_id, b, sum(v) pv, rank() over (partition by loja_id order by sum(v) desc) pos, count(*) over (partition by loja_id) n
      from linhas where prod group by loja_id, b
  )
  select jsonb_build_object(
    'ligado', exists (select 1 from a),
    'comissao', public.bar_comissao_produtos(),
    'linhas', coalesce((select jsonb_agg(jsonb_build_object('loja_id', loja_id, 'dia', dia, 'servico', s, 'qtd', q, 'valor', v, 'tipo', case when prod then 'produto' else 'servico' end) order by dia, s) from minhas), '[]'::jsonb),
    'lojas', coalesce((select jsonb_agg(jsonb_build_object('loja_id', loja_id, 'barbeiros', n, 'dias', d, 'media_valor', round(tv / nullif(n, 0), 2), 'media_servicos', round(tq / nullif(n, 0), 1)))
                         from (select loja_id, count(distinct b) n, count(distinct dia) d, sum(v) tv, sum(q) tq from linhas where not prod group by loja_id) z), '[]'::jsonb),
    'produtos', coalesce((select jsonb_agg(jsonb_build_object('loja_id', r.loja_id, 'posicao', r.pos, 'vendedores', r.n))
                            from pos_prod r join a on a.loja_id = r.loja_id and a.nome = r.b), '[]'::jsonb)
  )
$$;
revoke all on function public.bar_meus_numeros(date, date) from public, anon;
grant execute on function public.bar_meus_numeros(date, date) to authenticated;
