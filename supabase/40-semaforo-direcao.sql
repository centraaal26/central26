-- Central 26 — Semáforo do plano no Início da direção.
-- Só tendências e frescura dos dados (sem metas inventadas): cada luz compara com o próprio passado.
-- Devolve números agregados; nada por cliente.

create or replace function public.dir_semaforo() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  ref date; r jsonb;
begin
  if not public.e_gestor() then raise exception 'Só a direção' using errcode = '42501'; end if;
  select max(data) into ref from public.crm_vendas where tipo <> 'NC';
  with v as (
    select cliente_codigo, data from public.crm_vendas where tipo <> 'NC' and valor > 0
  ), ult as (
    select cliente_codigo, max(data) filter (where data <= ref) u_agora, max(data) filter (where data <= ref - 30) u_antes from v group by cliente_codigo
  )
  select jsonb_build_object(
    'ultima_venda', ref,
    'ativos', (select count(distinct cliente_codigo) from v where data > ref - 90 and data <= ref),
    'ativos_antes', (select count(distinct cliente_codigo) from v where data > ref - 120 and data <= ref - 30),
    'parados', (select count(*) from ult where u_agora <= ref - 90),
    'parados_antes', (select count(*) from ult where u_antes <= ref - 120),
    'contactos_7', (select count(*) from public.crm_contactos where criado_em >= now() - interval '7 days'),
    'contactos_ant', (select count(*) from public.crm_contactos where criado_em >= now() - interval '14 days' and criado_em < now() - interval '7 days'),
    'leituras', coalesce((select jsonb_agg(jsonb_build_object('loja_id', l.id, 'nome', l.nome, 'dias',
        (select count(*) from public.bar_leituras b where b.loja_id = l.id and b.dia >= current_date - 7 and b.dia < current_date)) order by l.ordem)
      from public.loj_lojas l where l.ativo), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke execute on function public.dir_semaforo() from public, anon;
grant execute on function public.dir_semaforo() to authenticated;
