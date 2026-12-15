-- Central 26 — script 59: encomendas do Comercial com preços, ofertas e quem entrega.
-- Pedido do Wembley (dez. 2026):
--  * a encomenda guarda o resumo da venda (tipo de cliente, escalão, desconto, IVA) em `venda`;
--    os preços de cada artigo e as ofertas ficam nos próprios artigos (itens[].preco, itens[].oferta);
--  * quem fez a encomenda pode dizer «entrego eu» (ou deixar de entregar) mesmo depois de a Logística a começar;
--  * a Logística recebe sempre o aviso de encomenda nova, mesmo quando é o comercial a entregar.

alter table public.log_encomendas add column if not exists venda jsonb;

create or replace function public.log_encomendas_antes()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  new.atualizado_em := now();
  if auth.uid() is not null then new.atualizado_por := auth.uid(); end if;
  if tg_op = 'INSERT' then
    if auth.uid() is not null and not (coalesce(current_setting('central26.proforma', true), '') = '1' and new.criado_por is not null) then
      new.criado_por := auth.uid();
    end if;
    if not public.pode_encomendas() and auth.uid() is not null then raise exception 'Sem permissão para criar encomendas.'; end if;
    return new;
  end if;
  new.numero := old.numero; new.criado_por := old.criado_por; new.criado_em := old.criado_em;
  if auth.uid() is not null and not public.e_logistica() then
    if public.pode_encomendas()
       and (to_jsonb(new) - array['transportadora','tracking','responsavel_id','atualizado_em','atualizado_por'])
           = (to_jsonb(old) - array['transportadora','tracking','responsavel_id','atualizado_em','atualizado_por'])
       -- quem entrega: só se pode pôr a si próprio, ou tirar-se
       and (new.responsavel_id is not distinct from old.responsavel_id
            or new.responsavel_id = auth.uid()
            or (old.responsavel_id = auth.uid() and new.responsavel_id is null)) then
      null; -- transporte, tracking e «entrego eu»
    elsif public.pode_rotas() and old.estado in ('pronta','em_rota','entregue') and new.estado in ('pronta','em_rota','entregue')
       and (to_jsonb(new) - array['estado','rota_id','lat','lng','morada_geo','atualizado_em','atualizado_por','entregue_em','entregue_por'])
           = (to_jsonb(old) - array['estado','rota_id','lat','lng','morada_geo','atualizado_em','atualizado_por','entregue_em','entregue_por']) then
      null; -- entrega
    elsif public.pode_rotas() and new.estado is not distinct from old.estado
       and (to_jsonb(new) - array['rota_id','lat','lng','morada_geo','atualizado_em','atualizado_por'])
           = (to_jsonb(old) - array['rota_id','lat','lng','morada_geo','atualizado_em','atualizado_por']) then
      null; -- juntar a uma rota ou guardar a localização
    elsif public.pode_rotas() and new.estado in ('em_rota','entregue') and old.estado not in ('pronta','em_rota','entregue') then
      raise exception 'A encomenda % ainda não está pronta. Só pode ser entregue depois de a Logística a preparar.', 'E-' || lpad(old.numero::text, 4, '0');
    else
      if old.criado_por is distinct from auth.uid() then raise exception 'Só a Logística e a direção alteram encomendas de outras pessoas.'; end if;
      if old.estado <> 'nova' and new.estado <> 'cancelada' then raise exception 'Esta encomenda já está com a Logística. Pede as alterações à Logística ou cancela-a.'; end if;
      if new.estado not in ('nova','cancelada') then raise exception 'Só a Logística prepara a encomenda. Podes entregá-la quando estiver pronta.'; end if;
    end if;
  end if;
  if new.morada is distinct from old.morada and new.morada_geo is not distinct from old.morada_geo then
    new.lat := null; new.lng := null; new.morada_geo := '';
  end if;
  if new.estado = 'entregue' and old.estado <> 'entregue' then new.entregue_em := now(); new.entregue_por := auth.uid();
  elsif new.estado <> 'entregue' then new.entregue_em := null; new.entregue_por := null; end if;
  new.tracking := trim(new.tracking);
  return new;
end $function$;

create or replace function public.log_encomendas_avisar()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  a uuid := auth.uid();
  v_autor text;
  v_ref text := 'E-' || lpad(new.numero::text, 4, '0');
  v_itens text;
  p uuid;
begin
  select nome into v_autor from public.perfis where id = a;
  v_autor := coalesce(v_autor, 'Alguém');
  if tg_op = 'INSERT' then
    select string_agg(coalesce(nullif(i->>'qtd',''),'1') || '× ' || (i->>'descricao') || case when (i->>'oferta')::boolean then ' (oferta)' else '' end, ', ')
      into v_itens from jsonb_array_elements(new.itens) i;
    -- a Logística prepara sempre; quem entrega (se for outra pessoa) também é avisado
    for p in select id from public.perfis
              where ativo and id is distinct from a
                and ((new.responsavel_id is not null and id = new.responsavel_id) or departamento_id = 'logistica') loop
      insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, link)
      values (p, 'encomenda', case when new.tipo = 'maquina' then 'Nova entrega de máquina ' else 'Nova encomenda ' end || v_ref,
              v_autor || ' · ' || new.cliente_nome || coalesce(' · ' || left(v_itens, 90), ''), '#encomenda-' || new.id);
    end loop;
  elsif new.estado is distinct from old.estado and new.criado_por is distinct from a and new.criado_por is not null then
    if new.estado in ('pronta','entregue','cancelada') then
      insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, link)
      values (new.criado_por, 'encomenda',
              'Encomenda ' || v_ref || ' ' || case new.estado when 'pronta' then 'pronta' when 'entregue' then 'entregue' else 'cancelada' end,
              new.cliente_nome || ' · ' || v_autor, '#encomenda-' || new.id);
    end if;
  end if;
  if tg_op = 'UPDATE' and new.responsavel_id is distinct from old.responsavel_id and new.responsavel_id is not null and new.responsavel_id is distinct from a then
    insert into public.notificacoes (destinatario_id, tipo, titulo, corpo, link)
    values (new.responsavel_id, 'encomenda', 'Encomenda ' || v_ref || ' atribuída a ti', new.cliente_nome, '#encomenda-' || new.id);
  end if;
  return new;
end $function$;
