-- Central 26 — 47 · Regras e prémios das barbearias (a partir dos documentos da direção de dezembro de 2026:
-- «Funções, direitos e deveres» e «Reunião anual · objetivos»). Pode ser corrido mais do que uma vez.
--
-- • bar_regras: escalões individuais, prémio de loja trimestral, condições («gates»), metas mensais por loja,
--   listas de abertura e fecho, regra de descontos e o regulamento. Só a direção altera. Os escalões e as metas só
--   contam (e só aparecem aos barbeiros) depois de a direção os aprovar; qualquer alteração volta a pô-los «por aprovar».
-- • bar_checklists: abertura e fecho de cada loja, por dia (responsável da loja e direção).
-- • bar_descontos: descontos com motivo e quem autorizou; fora da regra ficam à espera da administração.
-- • bar_reclamacoes: registo de reclamações com o seguimento até ao fecho.
-- • bar_aceitacoes: quem leu e aceitou cada versão publicada do regulamento.
-- (Aplicado em produção como migração 47_regras_premios.)

create or replace function public.pode_regras() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.e_membro() and (public.e_gestor() or public.meu_departamento() = 'barbearias'
    or exists (select 1 from public.loj_lojas where responsavel_id = auth.uid())), false) $$;
revoke all on function public.pode_regras() from public, anon;
grant execute on function public.pode_regras() to authenticated;

-- --------------------------------------------------------------------- configuração
create table if not exists public.bar_regras (
  id int primary key default 1 check (id = 1),
  escaloes jsonb not null default '[]'::jsonb,     -- [{nivel, min, pct}] faturação mensal do barbeiro → percentagem
  coletivo jsonb not null default '[]'::jsonb,     -- [{nivel, crescimento, pct}] crescimento trimestral da loja → % da faturação
  gates jsonb not null default '[]'::jsonb,        -- condições sem as quais não há prémio
  metas jsonb not null default '{}'::jsonb,        -- { loja_id: meta mensal em euros }
  checklist jsonb not null default '{}'::jsonb,    -- { abertura: [..], fecho: [..] }
  descontos jsonb not null default '{}'::jsonb,    -- { produto_pct, produto_max }
  regulamento jsonb not null default '{}'::jsonb,  -- { versao, texto }
  premios_aprovados_em timestamptz, premios_aprovados_por uuid references public.perfis(id) on delete set null,
  regulamento_publicado_em timestamptz, regulamento_publicado_por uuid references public.perfis(id) on delete set null,
  atualizado_em timestamptz not null default now(), atualizado_por uuid references public.perfis(id) on delete set null
);

insert into public.bar_regras (id, escaloes, coletivo, gates, metas, checklist, descontos, regulamento) values (1,
  '[{"nivel":"Base","min":0,"pct":30},{"nivel":"Base","min":2500,"pct":35},
    {"nivel":"Objetivo","min":3000,"pct":40},{"nivel":"Objetivo","min":3500,"pct":45},{"nivel":"Objetivo","min":4000,"pct":47.5},
    {"nivel":"Excelência","min":4500,"pct":50},{"nivel":"Excelência","min":5000,"pct":52.5},{"nivel":"Excelência","min":5500,"pct":55},
    {"nivel":"Elite","min":6000,"pct":57.5},{"nivel":"Elite","min":6500,"pct":60}]',
  '[{"nivel":"Base","crescimento":10,"pct":1},{"nivel":"Objetivo","crescimento":15,"pct":1.25},
    {"nivel":"Excelência","crescimento":20,"pct":1.5},{"nivel":"Elite","crescimento":25,"pct":2}]',
  '["Pontualidade e assiduidade (registo e controlo)","Cumprimento de procedimentos (higiene, atendimento, imagem)",
    "Agenda e comunicação (sem falhas nem reincidências)","Qualidade auditada (cliente, equipa, gestão)"]',
  '{}',
  '{"abertura":["Verificar a higiene, os consumíveis e as estações","Reunião rápida com a equipa: agenda, metas e prioridades do dia",
     "Conferir a caixa inicial e os meios de pagamento","Confirmar a equipa e a distribuição por cadeira","Rever as faltas de comparência e as remarcações do dia"],
    "fecho":["Conferir a caixa final e registar a leitura de caixa na Central","Registar as diferenças de caixa, com evidência",
     "Limpeza final e esterilização das ferramentas","Verificar o stock crítico e o que é preciso encomendar","Registar ocorrências: reclamações, avarias e incidentes"]}',
  '{"produto_pct":10,"produto_max":15}',
  jsonb_build_object('versao', '1.0', 'texto', $t$## Como usar
- Apresentado na entrada de cada pessoa e revisto a cada 6 meses.
- Serve de base à avaliação, ao feedback e à progressão.
- Qualquer desvio é registado e comunicado com evidência.
## Regras de base
- Chegar 10 minutos antes para preparar a estação e ver a agenda.
- Telemóvel pessoal só nas pausas, nunca durante o atendimento.
- Agenda e registos sempre corretos: nenhum serviço fora do sistema.
- Descontos só com autorização, segundo a regra de descontos.
## Higiene e segurança
- Esterilizar as ferramentas entre clientes e no fecho.
- Desinfetar superfícies, capas e bancadas.
- Descartar lâminas e resíduos de forma segura.
- Comunicar de imediato cortes, alergias, incidentes e avarias.
## Atendimento e conduta
- Tom profissional, cordial e assertivo.
- Confidencialidade dos dados de clientes e da equipa.
- Em caso de conflito, chamar o responsável da loja, nunca discutir à frente do cliente.
- Recomendar produtos de forma ética: um ou dois produtos e um hábito de manutenção, sem pressão.
## Caixa e registos
- Registar sempre o serviço, o profissional, o produto e a forma de pagamento.
- Não misturar dinheiro pessoal com a caixa.
- Fecho diário com contagem e leitura de caixa.
- Diferenças comunicadas na hora, com evidência.
## Descontos
- Produto: o responsável da loja pode autorizar até 10% (máximo 15 €), com o motivo registado.
- Compensações: só a administração, exceto a repetição de um serviço autorizada.
- Descontos de amizade: proibidos.
## Imagem
- Camisa preta com a identificação da marca, calças pretas sem rasgos e calçado discreto e limpo.
- Higiene pessoal irrepreensível e estação sempre organizada.
## Reclamações
- Acolher, clarificar, assumir, informar, oferecer (dentro da regra) e registar.
- Todas as reclamações ficam registadas na Central, com o seguimento até ao fecho.$t$)
) on conflict (id) do nothing;

-- qualquer alteração aos prémios ou ao regulamento volta a pô-los por aprovar / por publicar
create or replace function public.bar_regras_antes() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.atualizado_em := now(); new.atualizado_por := auth.uid();
  if (new.escaloes, new.coletivo, new.gates, new.metas) is distinct from (old.escaloes, old.coletivo, old.gates, old.metas)
     and new.premios_aprovados_em is not distinct from old.premios_aprovados_em then
    new.premios_aprovados_em := null; new.premios_aprovados_por := null;
  end if;
  if new.regulamento is distinct from old.regulamento and new.regulamento_publicado_em is not distinct from old.regulamento_publicado_em then
    new.regulamento_publicado_em := null; new.regulamento_publicado_por := null;
  end if;
  -- uma versão já publicada não muda de texto: quem aceitou, aceitou aquele texto
  if old.regulamento_publicado_em is not null and new.regulamento->>'versao' = old.regulamento->>'versao'
     and new.regulamento->>'texto' is distinct from old.regulamento->>'texto' then
    raise exception 'O regulamento % já foi publicado: para mudar o texto, dá-lhe uma versão nova.', old.regulamento->>'versao';
  end if;
  if new.premios_aprovados_em is not null and new.premios_aprovados_em is distinct from old.premios_aprovados_em then new.premios_aprovados_por := auth.uid(); end if;
  if new.regulamento_publicado_em is not null and new.regulamento_publicado_em is distinct from old.regulamento_publicado_em then new.regulamento_publicado_por := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists bar_regras_antes on public.bar_regras;
create trigger bar_regras_antes before update on public.bar_regras for each row execute function public.bar_regras_antes();

-- --------------------------------------------------------------------- abertura e fecho
create table if not exists public.bar_checklists (
  loja_id text not null references public.loj_lojas(id) on delete cascade,
  dia date not null,
  tipo text not null check (tipo in ('abertura', 'fecho')),
  feitos jsonb not null default '[]'::jsonb,   -- textos dos pontos feitos (ficam mesmo que a lista mude)
  total int not null default 0,
  notas text not null default '',
  feito_por uuid references public.perfis(id) on delete set null,
  atualizado_em timestamptz not null default now(),
  primary key (loja_id, dia, tipo)
);
create or replace function public.bar_checklists_antes() returns trigger language plpgsql security definer set search_path = public as $$
begin new.atualizado_em := now(); new.feito_por := coalesce(auth.uid(), new.feito_por); return new; end $$;
drop trigger if exists bar_checklists_antes on public.bar_checklists;
create trigger bar_checklists_antes before insert or update on public.bar_checklists for each row execute function public.bar_checklists_antes();

-- --------------------------------------------------------------------- descontos
create table if not exists public.bar_descontos (
  id uuid primary key default gen_random_uuid(),
  loja_id text not null references public.loj_lojas(id) on delete cascade,
  dia date not null default current_date,
  tipo text not null check (tipo in ('produto', 'servico', 'compensacao')),
  valor numeric(10,2) not null check (valor > 0),
  desconto numeric(10,2) not null check (desconto > 0),
  motivo text not null check (length(trim(motivo)) >= 3),
  autorizado_por text not null default '',
  fora_regra boolean not null default false,
  admin_por uuid references public.perfis(id) on delete set null,
  admin_em timestamptz,
  registado_por uuid references public.perfis(id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  check (desconto <= valor)
);
create index if not exists bar_descontos_loja on public.bar_descontos (loja_id, dia desc);
create or replace function public.bar_descontos_antes() returns trigger language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  select descontos into r from public.bar_regras where id = 1;
  new.fora_regra := not (new.tipo = 'produto'
    and new.desconto <= new.valor * coalesce((r->>'produto_pct')::numeric, 10) / 100
    and new.desconto <= coalesce((r->>'produto_max')::numeric, 15));
  if tg_op = 'UPDATE' then
    new.registado_por := old.registado_por; new.criado_em := old.criado_em;
    if not public.e_gestor() then new.admin_por := old.admin_por; new.admin_em := old.admin_em; end if;
  elsif not public.e_gestor() then new.admin_por := null; new.admin_em := null; new.registado_por := auth.uid();
  end if;
  if new.admin_em is not null and (tg_op = 'INSERT' or old.admin_em is null) then new.admin_por := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists bar_descontos_antes on public.bar_descontos;
create trigger bar_descontos_antes before insert or update on public.bar_descontos for each row execute function public.bar_descontos_antes();

-- --------------------------------------------------------------------- reclamações
create table if not exists public.bar_reclamacoes (
  id uuid primary key default gen_random_uuid(),
  loja_id text not null references public.loj_lojas(id) on delete cascade,
  ocorreu_em timestamptz not null default now(),
  cliente text not null default '', contacto text not null default '', servico text not null default '',
  profissional_id uuid references public.perfis(id) on delete set null,
  descricao text not null check (length(trim(descricao)) >= 5),
  acao text not null default '', prazo date, compensacao text not null default '',
  seguimento text not null default '', resultado text not null default '',
  estado text not null default 'aberta' check (estado in ('aberta', 'em_curso', 'encerrada')),
  encerrada_em timestamptz,
  registado_por uuid references public.perfis(id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now()
);
create index if not exists bar_reclamacoes_loja on public.bar_reclamacoes (loja_id, ocorreu_em desc);
create or replace function public.bar_reclamacoes_antes() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.atualizado_em := now();
  if tg_op = 'UPDATE' then new.registado_por := old.registado_por; new.criado_em := old.criado_em;
  else new.registado_por := coalesce(auth.uid(), new.registado_por); end if;
  if new.estado = 'encerrada' and (tg_op = 'INSERT' or old.estado <> 'encerrada') then
    if trim(new.resultado) = '' then raise exception 'Para encerrar, escreve o resultado.'; end if;
    new.encerrada_em := now();
  elsif new.estado <> 'encerrada' then new.encerrada_em := null; end if;
  return new;
end $$;
drop trigger if exists bar_reclamacoes_antes on public.bar_reclamacoes;
create trigger bar_reclamacoes_antes before insert or update on public.bar_reclamacoes for each row execute function public.bar_reclamacoes_antes();

-- --------------------------------------------------------------------- aceitação do regulamento
create table if not exists public.bar_aceitacoes (
  perfil_id uuid not null references public.perfis(id) on delete cascade default auth.uid(),
  versao text not null,
  aceite_em timestamptz not null default now(),
  primary key (perfil_id, versao)
);

-- --------------------------------------------------------------------- acessos
alter table public.bar_regras enable row level security;
alter table public.bar_checklists enable row level security;
alter table public.bar_descontos enable row level security;
alter table public.bar_reclamacoes enable row level security;
alter table public.bar_aceitacoes enable row level security;

drop policy if exists bar_regras_ler on public.bar_regras;
create policy bar_regras_ler on public.bar_regras for select to authenticated using (public.pode_regras());
drop policy if exists bar_regras_mudar on public.bar_regras;
create policy bar_regras_mudar on public.bar_regras for update to authenticated using (public.e_gestor()) with check (public.e_gestor());

drop policy if exists bar_checklists_tudo on public.bar_checklists;
create policy bar_checklists_tudo on public.bar_checklists for all to authenticated using (public.e_resp_loja(loja_id)) with check (public.e_resp_loja(loja_id));

drop policy if exists bar_descontos_ler on public.bar_descontos;
create policy bar_descontos_ler on public.bar_descontos for select to authenticated using (public.e_resp_loja(loja_id));
drop policy if exists bar_descontos_criar on public.bar_descontos;
create policy bar_descontos_criar on public.bar_descontos for insert to authenticated with check (public.e_resp_loja(loja_id));
drop policy if exists bar_descontos_mudar on public.bar_descontos;
create policy bar_descontos_mudar on public.bar_descontos for update to authenticated using (public.e_gestor()) with check (public.e_gestor());
drop policy if exists bar_descontos_apagar on public.bar_descontos;
create policy bar_descontos_apagar on public.bar_descontos for delete to authenticated using (public.e_gestor());

drop policy if exists bar_reclamacoes_ler on public.bar_reclamacoes;
create policy bar_reclamacoes_ler on public.bar_reclamacoes for select to authenticated
  using (public.e_resp_loja(loja_id) or registado_por = auth.uid());
drop policy if exists bar_reclamacoes_criar on public.bar_reclamacoes;
create policy bar_reclamacoes_criar on public.bar_reclamacoes for insert to authenticated with check (public.pode_regras());
drop policy if exists bar_reclamacoes_mudar on public.bar_reclamacoes;
create policy bar_reclamacoes_mudar on public.bar_reclamacoes for update to authenticated using (public.e_resp_loja(loja_id)) with check (public.e_resp_loja(loja_id));
drop policy if exists bar_reclamacoes_apagar on public.bar_reclamacoes;
create policy bar_reclamacoes_apagar on public.bar_reclamacoes for delete to authenticated using (public.e_gestor());

drop policy if exists bar_aceitacoes_ler on public.bar_aceitacoes;
create policy bar_aceitacoes_ler on public.bar_aceitacoes for select to authenticated using (perfil_id = auth.uid() or public.e_gestor());
drop policy if exists bar_aceitacoes_criar on public.bar_aceitacoes;
create policy bar_aceitacoes_criar on public.bar_aceitacoes for insert to authenticated with check (
  perfil_id = auth.uid() and public.pode_regras()
  and versao = (select regulamento->>'versao' from public.bar_regras where id = 1 and regulamento_publicado_em is not null));

-- contas desativadas: nada (igual às outras tabelas, script 42)
do $$ declare t text; begin
  foreach t in array array['bar_regras', 'bar_checklists', 'bar_descontos', 'bar_reclamacoes', 'bar_aceitacoes'] loop
    execute format('drop policy if exists membro_ativo on public.%I', t);
    execute format('create policy membro_ativo on public.%I as restrictive for all to authenticated using ((select public.e_membro())) with check ((select public.e_membro()))', t);
  end loop;
end $$;

revoke all on public.bar_regras, public.bar_checklists, public.bar_descontos, public.bar_reclamacoes, public.bar_aceitacoes from anon;
grant select, update on public.bar_regras to authenticated;
grant select, insert, update, delete on public.bar_checklists, public.bar_descontos, public.bar_reclamacoes to authenticated;
grant select, insert on public.bar_aceitacoes to authenticated;
revoke all on function public.bar_regras_antes(), public.bar_checklists_antes(), public.bar_descontos_antes(), public.bar_reclamacoes_antes() from public, anon, authenticated;
