-- Central 26 — 55 · Acesso de programador (acima do CEO na gestão de contas).
-- perfis.dev marca quem mantém a Central (o Isaac). Com a sessão confirmada pelo código (aal2), quem tem dev pode
-- tudo o que só o CEO podia na gestão de contas: repor a palavra-passe do CEO, mudar o perfil do CEO, dar o papel
-- de CEO e desativar/reativar a conta do CEO. Pode também repor a verificação em 2 passos de qualquer conta
-- (telemóvel perdido), o que antes só se fazia no SQL Editor. O campo dev só se muda aqui na base de dados.
-- O CEO continua a poder gerir a conta do programador (é o dono da empresa).
-- Pode ser corrido mais do que uma vez. (Aplicado em produção como 55_programador.)

alter table public.perfis add column if not exists dev boolean not null default false;
update public.perfis set dev = true where id = '1a723acc-448c-402e-a9e5-61908fe12162';

create or replace function public.e_dev() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select dev from public.perfis where id = auth.uid() and ativo and public.mfa_ok()), false)
$$;
revoke all on function public.e_dev() from public, anon;
grant execute on function public.e_dev() to authenticated;

create or replace function public.perfis_proteger() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Sem utilizador = SQL Editor ou função de servidor: sem restrições
  if auth.uid() is null then return new; end if;
  if new.dev is distinct from old.dev then
    raise exception 'O acesso de programador só se muda na base de dados.';
  end if;
  if coalesce(public.meu_papel(), '') <> 'ceo' and not public.e_dev() and (old.papel = 'ceo' or new.papel = 'ceo')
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

create or replace function public.admin_repor_password(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_papel text;
  v_pass  text := public.gerar_password_temporaria();
begin
  if not public.e_gestor() then raise exception 'Só o CEO e a administração podem gerir a equipa.'; end if;
  select papel into v_papel from public.perfis where id = p_id;
  if v_papel is null then raise exception 'Empregado não encontrado.'; end if;
  if v_papel = 'ceo' and public.meu_papel() <> 'ceo' and not public.e_dev() then
    raise exception 'Só o CEO pode repor a palavra-passe do CEO.';
  end if;
  update auth.users set encrypted_password = extensions.crypt(v_pass, extensions.gen_salt('bf')), updated_at = now()
   where id = p_id;
  update public.perfis set mudar_password = true where id = p_id;
  return jsonb_build_object('ok', true, 'password', v_pass);
end $$;

create or replace function public.admin_definir_ativo(p_id uuid, p_ativo boolean) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_papel text;
begin
  if not public.e_gestor() then raise exception 'Só o CEO e a administração podem gerir a equipa.'; end if;
  if p_id = auth.uid() then raise exception 'Não podes desativar a tua própria conta.'; end if;
  select papel into v_papel from public.perfis where id = p_id;
  if v_papel is null then raise exception 'Empregado não encontrado.'; end if;
  if v_papel = 'ceo' and public.meu_papel() <> 'ceo' and not public.e_dev() then
    raise exception 'Só o CEO pode desativar a conta do CEO.';
  end if;
  update auth.users
     set banned_until = case when p_ativo then null else now() + interval '100 years' end, updated_at = now()
   where id = p_id;
  if not p_ativo then
    delete from auth.refresh_tokens where user_id::text = p_id::text;
  end if;
  update public.perfis set ativo = p_ativo where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- dar o papel de CEO a uma conta nova: também o programador
do $$
declare d text;
begin
  d := pg_get_functiondef('public.admin_criar_empregado(text,text,text,text,text,text)'::regprocedure);
  if position('e_dev()' in d) = 0 then
    d := replace(d, 'if v_papel = ''ceo'' and public.meu_papel() <> ''ceo''', 'if v_papel = ''ceo'' and public.meu_papel() <> ''ceo'' and not public.e_dev()');
    if position('e_dev()' in d) = 0 then raise exception 'admin_criar_empregado: verificação do CEO não encontrada'; end if;
    execute d;
  end if;
end $$;

-- telemóvel perdido: o programador apaga a verificação em 2 passos e a pessoa volta a ativá-la na entrada seguinte
create or replace function public.admin_repor_2passos(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.e_dev() then raise exception 'Só o programador pode repor a verificação em 2 passos.'; end if;
  if p_id = auth.uid() then raise exception 'Não podes repor a tua própria verificação em 2 passos.'; end if;
  if not exists (select 1 from public.perfis where id = p_id) then raise exception 'Empregado não encontrado.'; end if;
  delete from auth.mfa_factors where user_id = p_id;
  delete from auth.refresh_tokens where user_id::text = p_id::text;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_repor_2passos(uuid) from public, anon;
grant execute on function public.admin_repor_2passos(uuid) to authenticated;
