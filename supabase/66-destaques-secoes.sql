-- Central 26 — 66: destaques com imagem na página inicial e secções nas tarefas (v1.62)
-- Corre uma vez no SQL Editor. Pode ser corrido de novo sem problema.

-- 1) Secção das tarefas (ex.: «The Real Cut»): agrupa tarefas de várias marcas e pessoas num projeto
alter table public.tarefas add column if not exists secao text;
do $$ begin
  alter table public.tarefas add constraint tarefas_secao_tam check (secao is null or char_length(secao) between 1 and 60);
exception when duplicate_object then null; end $$;
create index if not exists tarefas_secao_idx on public.tarefas (secao) where secao is not null;

-- 2) Destaques da página inicial: imagem, título, texto e link, publicados pela direção
create table if not exists public.ini_destaques (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(titulo) between 1 and 120),
  texto text not null default '' check (char_length(texto) <= 600),
  imagem text check (imagem is null or char_length(imagem) <= 300),
  link text check (link is null or (char_length(link) <= 500 and link ~ '^(https://|#)')),
  ate date,
  ativo boolean not null default true,
  criado_por uuid default auth.uid() references public.perfis (id) on delete set null,
  criado_em timestamptz not null default now()
);
alter table public.ini_destaques enable row level security;

drop policy if exists ini_destaques_ler on public.ini_destaques;
create policy ini_destaques_ler on public.ini_destaques for select to authenticated
  using (public.meu_papel() is not null);
drop policy if exists ini_destaques_gerir on public.ini_destaques;
create policy ini_destaques_gerir on public.ini_destaques for all to authenticated
  using (public.e_gestor()) with check (public.e_gestor());

-- 3) Imagens dos destaques (privadas; a app usa links temporários)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('destaques', 'destaques', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists destaques_ler on storage.objects;
create policy destaques_ler on storage.objects for select to authenticated
  using (bucket_id = 'destaques' and public.meu_papel() is not null);
drop policy if exists destaques_inserir on storage.objects;
create policy destaques_inserir on storage.objects for insert to authenticated
  with check (bucket_id = 'destaques' and public.e_gestor());
drop policy if exists destaques_apagar on storage.objects;
create policy destaques_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'destaques' and public.e_gestor());
