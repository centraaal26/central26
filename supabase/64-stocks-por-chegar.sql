-- Central 26 — Stocks: encomendas ao fornecedor «por chegar» (v1.59, pedido do Samuel).
-- Quando se encomenda ao fornecedor ou ao laboratório, regista-se a quantidade e o dia previsto de chegada.
-- Não conta como stock: aparece à parte («por chegar») e só passa para o stock quando se marca como recebida
-- (entra como um movimento de entrada normal). A previsão de «Encomendar ao laboratório» passa a contar com
-- o que já vem a caminho, para não sugerir a mesma encomenda duas vezes.
-- Escrita só pelas funções abaixo; leitura para quem vê os Stocks.

create table if not exists public.stk_encomendas (
  id            uuid primary key default gen_random_uuid(),
  produto_id    uuid not null references public.stk_produtos(id) on delete cascade,
  quantidade    integer not null check (quantidade > 0),
  pedida_em     date not null default (now() at time zone 'Europe/Lisbon')::date,
  chega_em      date not null,
  fornecedor    text not null default '' check (length(fornecedor) <= 120),
  nota          text not null default '' check (length(nota) <= 200),
  estado        text not null default 'a_caminho' check (estado in ('a_caminho','recebida','cancelada')),
  recebida_qtd  integer not null default 0,
  criado_por    uuid default auth.uid() references public.perfis(id) on delete set null,
  criado_em     timestamptz not null default now(),
  fechada_por   uuid references public.perfis(id) on delete set null,
  fechada_em    timestamptz
);
create index if not exists stk_encomendas_abertas on public.stk_encomendas (produto_id) where estado = 'a_caminho';

alter table public.stk_encomendas enable row level security;
drop policy if exists membro_ativo on public.stk_encomendas;
create policy membro_ativo on public.stk_encomendas as restrictive for all to authenticated using ((select public.e_membro())) with check ((select public.e_membro()));
drop policy if exists stk_enc_ler on public.stk_encomendas;
create policy stk_enc_ler on public.stk_encomendas for select to authenticated using (public.pode_stocks());
revoke insert, update, delete on public.stk_encomendas from anon, authenticated;
grant select on public.stk_encomendas to authenticated;

-- registar uma encomenda: sem data, conta o prazo de fabrico do produto (ou o padrão dos Stocks)
create or replace function public.stk_encomenda_criar(p_produto uuid, p_qtd integer, p_chega date default null, p_fornecedor text default '', p_nota text default '')
returns public.stk_encomendas language plpgsql security definer set search_path = public as $$
declare pr public.stk_produtos; v_prazo int; r public.stk_encomendas; v_hoje date := (now() at time zone 'Europe/Lisbon')::date;
begin
  if not public.pode_stocks() then raise exception 'Sem acesso aos stocks.'; end if;
  if p_qtd is null or p_qtd <= 0 then raise exception 'Indica quantas unidades foram encomendadas.'; end if;
  select * into pr from public.stk_produtos where id = p_produto;
  if pr.id is null then raise exception 'Produto não encontrado.'; end if;
  if p_chega is not null and p_chega < v_hoje - 1 then raise exception 'A data de chegada não pode ser no passado.'; end if;
  select coalesce(pr.prazo_fabrico_dias, (select prazo_fabrico from public.stk_config where id = 1), 30) into v_prazo;
  insert into public.stk_encomendas (produto_id, quantidade, chega_em, fornecedor, nota)
  values (pr.id, p_qtd, coalesce(p_chega, v_hoje + v_prazo), left(trim(coalesce(p_fornecedor, '')), 120), left(trim(coalesce(p_nota, '')), 200))
  returning * into r;
  return r;
end $$;

-- mudar a data prevista ou a quantidade de uma encomenda ainda a caminho
create or replace function public.stk_encomenda_mudar(p_id uuid, p_qtd integer default null, p_chega date default null)
returns public.stk_encomendas language plpgsql security definer set search_path = public as $$
declare r public.stk_encomendas;
begin
  if not public.pode_stocks() then raise exception 'Sem acesso aos stocks.'; end if;
  select * into r from public.stk_encomendas where id = p_id for update;
  if r.id is null then raise exception 'Encomenda não encontrada.'; end if;
  if r.estado <> 'a_caminho' then raise exception 'Esta encomenda já foi fechada.'; end if;
  if p_qtd is not null and p_qtd <= 0 then raise exception 'Indica uma quantidade válida.'; end if;
  update public.stk_encomendas set quantidade = coalesce(p_qtd, quantidade), chega_em = coalesce(p_chega, chega_em) where id = p_id returning * into r;
  return r;
end $$;

-- receber: entra no stock como um movimento de entrada. Se chegou menos do que o encomendado, o resto fica a caminho.
create or replace function public.stk_encomenda_receber(p_id uuid, p_qtd integer default null)
returns public.stk_encomendas language plpgsql security definer set search_path = public as $$
declare r public.stk_encomendas; v_qtd int;
begin
  if not public.pode_stocks() then raise exception 'Sem acesso aos stocks.'; end if;
  select * into r from public.stk_encomendas where id = p_id for update;
  if r.id is null then raise exception 'Encomenda não encontrada.'; end if;
  if r.estado <> 'a_caminho' then raise exception 'Esta encomenda já foi fechada.'; end if;
  v_qtd := coalesce(p_qtd, r.quantidade);
  if v_qtd <= 0 then raise exception 'Indica quantas unidades chegaram.'; end if;
  perform public.stk_movimento(r.produto_id, 'entrada', v_qtd,
    'Encomenda recebida' || case when r.fornecedor <> '' then ' · ' || r.fornecedor else '' end);
  if v_qtd < r.quantidade then
    update public.stk_encomendas set quantidade = quantidade - v_qtd, recebida_qtd = recebida_qtd + v_qtd where id = p_id returning * into r;
  else
    update public.stk_encomendas set estado = 'recebida', recebida_qtd = recebida_qtd + v_qtd, fechada_por = auth.uid(), fechada_em = now()
      where id = p_id returning * into r;
  end if;
  return r;
end $$;

create or replace function public.stk_encomenda_cancelar(p_id uuid)
returns public.stk_encomendas language plpgsql security definer set search_path = public as $$
declare r public.stk_encomendas;
begin
  if not public.pode_stocks() then raise exception 'Sem acesso aos stocks.'; end if;
  update public.stk_encomendas set estado = 'cancelada', fechada_por = auth.uid(), fechada_em = now()
    where id = p_id and estado = 'a_caminho' returning * into r;
  if r.id is null then raise exception 'Esta encomenda já não está a caminho.'; end if;
  return r;
end $$;

revoke execute on function public.stk_encomenda_criar(uuid, integer, date, text, text), public.stk_encomenda_mudar(uuid, integer, date),
  public.stk_encomenda_receber(uuid, integer), public.stk_encomenda_cancelar(uuid) from public, anon;
grant execute on function public.stk_encomenda_criar(uuid, integer, date, text, text), public.stk_encomenda_mudar(uuid, integer, date),
  public.stk_encomenda_receber(uuid, integer), public.stk_encomenda_cancelar(uuid) to authenticated, service_role;

-- tempo real (para a lista atualizar noutros aparelhos)
do $$ begin
  alter publication supabase_realtime add table public.stk_encomendas;
exception when duplicate_object then null; end $$;
