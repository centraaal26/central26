-- Central 26 — Arquivo da contabilidade (Bizdocs): texto de cada documento contabilizado e os dados que a IA tira dele.
-- Só a direção lê e escreve. Contém dados pessoais (salários, NIF, rendas): nunca exportar para o repositório.
create table if not exists public.arq_documentos (
  id uuid primary key,                -- id do documento no Bizdocs
  nome text,                          -- nome do ficheiro
  data_contab date,                   -- data do movimento contabilístico
  diario text,
  numero text,
  paginas int,
  texto text,
  estado text not null default 'por_ler' check (estado in ('por_ler', 'lido', 'erro', 'rever')),
  dados jsonb,                        -- {tipo, emitente, nif_emitente, data_doc, numero_doc, base, iva, total, categoria, marca, descricao, confianca}
  erro text,
  criado_em timestamptz not null default now(),
  lido_em timestamptz
);
create index if not exists arq_documentos_estado on public.arq_documentos (estado);
alter table public.arq_documentos enable row level security;
drop policy if exists arq_gestor on public.arq_documentos;
create policy arq_gestor on public.arq_documentos for all to authenticated using (public.e_gestor()) with check (public.e_gestor());
revoke all on public.arq_documentos from anon;
grant select, insert, update, delete on public.arq_documentos to authenticated;
