-- 65 · CRM: tarefa semanal «Clientes a contactar»
-- Todas as segundas de manhã, os clientes que mais valem e já passaram o seu ritmo de compra
-- (ou o prazo da reposição) vão como uma tarefa com lista para quem a direção escolher.
-- As regras são as mesmas da lista «A contactar» do CRM (js/crm.js, calc):
--   · regular: 4 ou mais compras e mais de 1,5 vezes o seu ritmo (mediana entre compras) sem comprar
--   · reposição: os restantes, ao fim de crm_dias_repor dias sem comprar (15 a 365; por omissão 45)
--   · quem foi contactado depois da última compra, nos últimos 30 dias, fica de fora
-- Conta só a TwentySix (sem a linha «tech» nem «equipamento»): é para reposição de produto.
-- Configuração: crm_semana_resp = id do perfil (vazio = desligado); crm_semana_n = quantos (5 a 20; 10).

create or replace function public.crm_semana_lista(p_limite int default 10)
returns table (cliente_id uuid, nome text, motivo text, compras int, ritmo int, dias int, total numeric)
language sql stable security definer set search_path = public as $$
  with v as (
    select v.* from public.crm_vendas v
    left join public.crm_produtos p on p.codigo = v.produto_codigo
    where coalesce(p.linha, '') not in ('tech', 'equipamento')
  ),
  ref as (select max(data) r from public.crm_vendas),
  cfg as (
    select coalesce((select case when valor ~ '^\d{1,3}$' and valor::int between 15 and 365 then valor::int end
                     from public.configuracao where chave = 'crm_dias_repor'), 45) dr
  ),
  d as (select cliente_codigo, data from v where tipo <> 'NC' group by 1, 2),
  g as (select cliente_codigo, data - lag(data) over (partition by cliente_codigo order by data) gap from d),
  rt as (select cliente_codigo, round(percentile_cont(0.5) within group (order by gap))::int ritmo from g where gap is not null group by 1),
  s as (select cliente_codigo, count(*)::int compras, max(data) ultima, ((select r from ref) - max(data))::int dias from d group by 1),
  t as (select cliente_codigo, sum(valor) total from v group by 1),
  x as (
    select c.id, c.nome, s.compras, case when s.compras >= 3 then rt.ritmo end ritmo, s.dias, t.total, s.ultima,
           (s.compras >= 4 and rt.ritmo is not null and s.dias > rt.ritmo * 1.5) regular
    from s
    join t using (cliente_codigo)
    left join rt using (cliente_codigo)
    join public.crm_clientes c on c.codigo_multixop = s.cliente_codigo
  )
  select x.id, x.nome,
         case when x.regular then 'regular' when x.compras = 1 then 'uma' else 'repor' end,
         x.compras, x.ritmo, x.dias, round(x.total, 2)
  from x cross join cfg
  where (x.regular or x.dias >= cfg.dr)
    and x.total > 0
    and not exists (
      select 1 from public.crm_contactos k
      where k.cliente_id = x.id and k.criado_em >= now() - interval '30 days' and k.criado_em >= x.ultima::timestamptz
    )
  order by x.regular desc, x.total desc
  limit greatest(1, least(coalesce(p_limite, 10), 30));
$$;

create or replace function public.crm_semana_criar()
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_resp uuid;
  v_n int;
  v_seg date := date_trunc('week', current_date)::date;
  v_id uuid;
  v_lista jsonb;
  v_qtd int;
  v_ref date;
begin
  select case when valor ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then valor::uuid end
    into v_resp from public.configuracao where chave = 'crm_semana_resp';
  if v_resp is null or not exists (select 1 from public.perfis where id = v_resp) then return null; end if;

  -- uma por semana: se já existe, devolve a que existe
  select id into v_id from public.tarefas
   where origem = 'crm-semana' and criado_em >= v_seg::timestamptz order by criado_em limit 1;
  if v_id is not null then return v_id; end if;

  select coalesce((select case when valor ~ '^\d{1,2}$' and valor::int between 5 and 20 then valor::int end
                   from public.configuracao where chave = 'crm_semana_n'), 10) into v_n;
  select max(data) into v_ref from public.crm_vendas;

  select jsonb_agg(jsonb_build_object(
           'id', 'c' || l.rn,
           'feito', false,
           'texto', l.nome || ' · ' ||
             case l.motivo
               when 'regular' then 'encomenda a cada ' || l.ritmo || ' dias, sem comprar há ' || l.dias || ' dias'
               when 'uma' then 'comprou uma vez, há ' || l.dias || ' dias'
               else l.compras || ' compras, sem comprar há ' || l.dias || ' dias'
             end || ' · ' || regexp_replace(round(l.total)::text, '(\d)(?=(\d{3})+$)', '\1 ', 'g') || ' €'
         ) order by l.rn), count(*)
    into v_lista, v_qtd
    from (select q.*, row_number() over () rn from public.crm_semana_lista(v_n) q) l;
  if coalesce(v_qtd, 0) = 0 then return null; end if;

  perform set_config('central26.sistema', '1', true);
  insert into public.tarefas (titulo, marca, departamento_id, freq, prioridade, responsavel_id, prazo, notas, checklist, origem)
  values ('Clientes a contactar · semana de ' || to_char(v_seg, 'DD/MM'), 'twentysix', 'comercial', 'unica', 'alta', v_resp,
          v_seg + 4,
          'Os ' || v_qtd || ' clientes com mais valor que já passaram o seu ritmo de compra (ou o prazo da reposição) e que ninguém contactou no último mês. ' ||
          'Primeiro os que compram com regularidade, depois os outros, do maior para o menor.' || E'\n\n' ||
          'Em Comercial → Análise → «A contactar», cada um tem o botão do WhatsApp com a mensagem já escrita. ' ||
          'Depois de falar, carrega em «Contactado» ou regista o contacto na ficha: o cliente sai da lista e conta para os números da semana.' || E'\n\n' ||
          'Vendas consideradas até ' || to_char(v_ref, 'DD/MM/YYYY') || ' (última importação do SAF-T).',
          v_lista, 'crm-semana')
  returning id into v_id;
  perform set_config('central26.sistema', '', true);
  return v_id;
end;
$$;

-- Botão «Criar a desta semana» (só a direção)
create or replace function public.crm_semana_agora()
returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if not public.e_gestor() then raise exception 'Só a direção pode criar esta tarefa.' using errcode = '42501'; end if;
  return public.crm_semana_criar();
end;
$$;

revoke all on function public.crm_semana_lista(int) from public, anon, authenticated;
revoke all on function public.crm_semana_criar() from public, anon, authenticated;
revoke all on function public.crm_semana_agora() from public, anon;
grant execute on function public.crm_semana_agora() to authenticated;

-- Segundas às 08:35 (hora do servidor, UTC)
do $$
begin
  if exists (select 1 from cron.job where jobname = 'central26-crm-semana') then
    perform cron.unschedule('central26-crm-semana');
  end if;
  perform cron.schedule('central26-crm-semana', '35 8 * * 1', 'select public.crm_semana_criar()');
end $$;
