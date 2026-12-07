-- Central 26 — 49 · Verificação em 2 passos para as contas de administrador (CEO e administração).
-- Uma conta de administrador sem a sessão confirmada pelo código (aal2) passa a ser tratada como uma conta
-- sem acesso: meu_papel() e meu_departamento() devolvem null, por isso e_membro(), e_gestor() e todas as regras
-- que dependem delas recusam. Continua a ler o seu próprio perfil (perfis_ler: id = auth.uid()), para a app
-- saber que tem de pedir o código. As outras contas não mudam. Sem utilizador (SQL Editor, tarefas agendadas)
-- também não muda nada. As funções do servidor que leem o perfil com a chave de serviço fazem a mesma
-- verificação (aalDe). Pode ser corrido mais do que uma vez. (Aplicado em produção como 49_verificacao_2_passos.)
--
-- Telemóvel perdido: apagar o fator da pessoa (no SQL Editor) e ela volta a ativar na entrada seguinte:
--   delete from auth.mfa_factors where user_id = (select id from public.perfis where email = '…');

create or replace function public.mfa_ok() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt()->>'aal', '') = 'aal2'
      or not exists (select 1 from public.perfis where id = auth.uid() and papel in ('ceo', 'admin'))
$$;
revoke all on function public.mfa_ok() from public, anon;
grant execute on function public.mfa_ok() to authenticated;

create or replace function public.meu_papel() returns text language sql stable security definer set search_path = public as $$
  select papel from public.perfis where id = auth.uid() and ativo and public.mfa_ok()
$$;
create or replace function public.meu_departamento() returns text language sql stable security definer set search_path = public as $$
  select departamento_id from public.perfis where id = auth.uid() and ativo and public.mfa_ok()
$$;
