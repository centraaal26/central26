-- Central 26 — script 61: cada pessoa vê e trata os clientes de que é responsável.
-- Caso concreto: os pedidos de orçamento da Grooms ficam com o Bruno Santos (Operacional), que até aqui
-- recebia o aviso mas não conseguia abrir a ficha (só o Comercial e a direção liam crm_clientes).
-- Quem não é do Comercial nem da direção:
--   * lê só os clientes de que é responsável, e os contactos registados nesses clientes;
--   * regista contactos nesses clientes (em seu nome);
--   * nesses clientes só muda a etapa, o telefone, o WhatsApp, o email e as notas.

drop policy if exists crm_cli_ler on public.crm_clientes;
create policy crm_cli_ler on public.crm_clientes for select
  using (public.pode_crm() or responsavel_id = auth.uid());

drop policy if exists crm_cli_editar on public.crm_clientes;
create policy crm_cli_editar on public.crm_clientes for update
  using (public.pode_crm() or responsavel_id = auth.uid())
  with check (public.pode_crm() or responsavel_id = auth.uid());

create or replace function public.crm_e_meu(p_cliente uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.crm_clientes c where c.id = p_cliente and c.responsavel_id = auth.uid());
$$;
revoke all on function public.crm_e_meu(uuid) from public, anon;
grant execute on function public.crm_e_meu(uuid) to authenticated;

drop policy if exists crm_cont_ler on public.crm_contactos;
create policy crm_cont_ler on public.crm_contactos for select
  using (public.pode_crm() or public.crm_e_meu(cliente_id));

drop policy if exists crm_cont_criar on public.crm_contactos;
create policy crm_cont_criar on public.crm_contactos for insert
  with check ((public.pode_crm() or public.crm_e_meu(cliente_id)) and autor_id = auth.uid());

create or replace function public.crm_clientes_antes()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  livres text[] := array['etapa','telefone','whatsapp','email','notas','atualizado_em','atualizado_por','nome_corrigido'];
begin
  new.atualizado_em := now();
  if auth.uid() is not null then new.atualizado_por := auth.uid(); end if;
  if tg_op = 'UPDATE' then
    new.criado_em := old.criado_em;
    -- quem não é do Comercial nem da direção só mexe no que precisa para tratar o pedido
    if auth.uid() is not null and not public.pode_crm()
       and (to_jsonb(new) - livres) is distinct from (to_jsonb(old) - livres) then
      raise exception 'Neste cliente só podes mudar a etapa, os contactos e as notas. O resto é com o Comercial.';
    end if;
    -- quem corrige o nome à mão protege-o das próximas importações
    if auth.uid() is not null and new.nome is distinct from old.nome then new.nome_corrigido := true; end if;
  end if;
  return new;
end $function$;
