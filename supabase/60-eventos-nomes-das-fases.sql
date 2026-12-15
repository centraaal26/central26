-- Central 26 — script 60: nomes das fases dos bilhetes.
-- O site chama «Venda Geral» à fase que nos bilhetes (design do Gonçalo) é «General Sale».
-- fases_alias: nome do produto no site -> nome da fase no bilhete (e assim a cor certa de cores_fases).
alter table public.ev_eventos add column if not exists fases_alias jsonb not null default '{}'::jsonb;

update public.ev_eventos
   set fases_alias = '{"Venda Geral":"General Sale","Venda geral":"General Sale","Última Chamada":"Last Call","Ultima Chamada":"Last Call","Última chamada":"Last Call"}'::jsonb
 where nome = 'The Real Cut';

update public.ev_bilhetes b set fase = 'General Sale'
  from public.ev_eventos e
 where e.id = b.evento_id and e.nome = 'The Real Cut' and b.fase = 'Venda Geral';

-- ev_criar_bilhetes: depois de tirar o prefixo do nome do produto, troca pelo nome da fase
do $$
declare d text; antes text := 'v_fase := btrim(regexp_replace(substr(i->>''nome'', length(ev.prefixo) + 1), ''^[\s\-–—·:|]+'', ''''));';
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p where proname = 'ev_criar_bilhetes';
  if position('fases_alias' in d) > 0 then return; end if;
  if position(antes in d) = 0 then raise exception 'linha da fase não encontrada'; end if;
  d := replace(d, antes, antes || E'\n        v_fase := coalesce(nullif(ev.fases_alias->>v_fase, ''''), (select a.value from jsonb_each_text(ev.fases_alias) a where lower(a.key) = lower(v_fase) limit 1), (select k from jsonb_object_keys(coalesce(ev.cores_fases, ''{}''::jsonb)) k where lower(k) = lower(v_fase) limit 1), v_fase);');
  execute d;
end $$;
