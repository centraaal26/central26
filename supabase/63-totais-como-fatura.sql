-- Central 26 — totais das proformas contados como na fatura do MultiXop (v1.59).
-- O MultiXop trabalha com o preço com IVA arredondado ao cêntimo (9,97 → 12,26): cada linha é quantidade × esse preço,
-- os descontos aplicam-se à linha com IVA (arredondada ao cêntimo) e o valor sem IVA de cada linha sai dividindo pelo IVA.
-- Antes a Central multiplicava o preço sem IVA, o que dava diferenças de alguns cêntimos (ex.: 208,47 € contra 208,42 €).
-- O mesmo cálculo está em js/proformas.js (linhaFatura e totais).

create or replace function public.com_proformas_antes() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_sub numeric := 0; v_base numeric := 0; v_par numeric; v_f numeric;
begin
  new.atualizado_em := now();
  if auth.uid() is not null then new.atualizado_por := auth.uid(); end if;
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.criado_por := auth.uid(); end if;
    new.estado := 'rascunho'; new.fatura_numero := ''; new.tarefa_id := null; new.encomenda_id := null;
    new.aceite_em := null; new.faturada_em := null; new.faturada_por := null;
  else
    new.numero := old.numero; new.criado_por := old.criado_por; new.criado_em := old.criado_em;
    if coalesce(current_setting('central26.proforma', true), '') <> '1' then
      if old.estado not in ('rascunho','enviada') then
        raise exception 'A proforma PF-% já foi %. Já não pode ser alterada.', lpad(old.numero::text, 4, '0'),
          case old.estado when 'aceite' then 'aceite e está à espera da fatura' when 'faturada' then 'faturada' else 'cancelada' end;
      end if;
      if new.estado not in ('rascunho','enviada') then raise exception 'Usa os botões da proforma para a aceitar, faturar ou cancelar.'; end if;
      new.tarefa_id := old.tarefa_id; new.encomenda_id := old.encomenda_id; new.fatura_numero := old.fatura_numero;
      new.aceite_em := old.aceite_em; new.faturada_em := old.faturada_em; new.faturada_por := old.faturada_por;
    end if;
  end if;
  if jsonb_typeof(new.itens) <> 'array' then raise exception 'Artigos inválidos.'; end if;
  -- parceria: não acumula com o escalão
  new.embaixador := new.parceria <> '' and new.escalao = 'base';
  v_par := case when new.embaixador then new.desc_embaixador else 0 end;
  v_f := 1 + coalesce(new.iva, 0) / 100;
  select coalesce(sum(round(l.bruto / v_f, 2)), 0),
         coalesce(sum(round(round(round(l.bruto * (1 - v_par / 100), 2) * (1 - coalesce(new.desconto, 0) / 100), 2) / v_f, 2)), 0)
    into v_sub, v_base
    from (select round(greatest(coalesce(nullif(i->>'qtd','')::numeric, 0), 0)
                       * round(greatest(coalesce(nullif(i->>'preco','')::numeric, 0), 0) * v_f, 2), 2) as bruto
            from jsonb_array_elements(new.itens) i) l;
  new.subtotal := v_sub;
  new.total_sem_iva := v_base;
  return new;
end $$;
