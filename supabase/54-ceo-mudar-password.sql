-- Central 26 — 54 · O CEO consegue guardar a palavra-passe nova na primeira entrada.
-- Na primeira entrada a app pede a palavra-passe nova antes do código da verificação em 2 passos. Nessa altura a
-- sessão ainda não é aal2, por isso meu_papel() devolve null e perfis_proteger recusava a password_mudada() do
-- próprio CEO («Só o CEO pode alterar o perfil de CEO.»). Passa a deixar a própria pessoa mudar só o campo
-- mudar_password; qualquer outra alteração ao perfil de CEO continua a exigir o CEO com a sessão confirmada.
-- Pode ser corrido mais do que uma vez. (Aplicado em produção como 54_ceo_mudar_password.)

create or replace function public.perfis_proteger() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Sem utilizador = SQL Editor ou função de servidor: sem restrições
  if auth.uid() is null then return new; end if;
  if coalesce(public.meu_papel(), '') <> 'ceo' and (old.papel = 'ceo' or new.papel = 'ceo')
     and not (old.id = auth.uid() and (to_jsonb(new) - 'mudar_password') = (to_jsonb(old) - 'mudar_password')) then
    raise exception 'Só o CEO pode alterar o perfil de CEO.';
  end if;
  if new.id = auth.uid() and new.papel <> old.papel then
    raise exception 'Não podes alterar o teu próprio papel.';
  end if;
  if new.id = auth.uid() and not new.ativo then
    raise exception 'Não podes desativar a tua própria conta.';
  end if;
  new.id := old.id;
  new.email := old.email;
  new.criado_em := old.criado_em;
  return new;
end $$;
