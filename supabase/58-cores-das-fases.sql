-- Central 26 — 58 · Cores das fases do evento (como no cartaz) e imagem nova do The Real Cut.
-- ev_eventos.cores_fases: {"Nome da fase": "#RRGGBB"}; a página, o email e o PDF pintam o nome da fase com essa cor.
-- The Real Cut: cores do PSD do Gonçalo (Early Bird #BA3A84, General Sale branco, Last Call #FE6A22),
-- cor de destaque #BA3A84 e imagem de topo feita do cartaz (sem textos).
-- Pode ser corrido mais do que uma vez. (Aplicado em produção como 58_cores_das_fases.)

alter table public.ev_eventos add column if not exists cores_fases jsonb not null default '{}'::jsonb;

update public.ev_eventos set
  cores_fases = '{"Early Bird": "#BA3A84", "General Sale": "#FFFFFF", "Last Call": "#FE6A22"}'::jsonb,
  cor = '#BA3A84', imagem = 'img/eventos-the-real-cut-heroi.jpg'
 where nome = 'The Real Cut';
update public.ev_eventos set cores_fases = (select cores_fases from public.ev_eventos where nome = 'The Real Cut'), cor = '#BA3A84', imagem = 'img/eventos-the-real-cut-heroi.jpg'
 where nome like 'Teste do leitor%';

do $$
declare d text;
begin
  d := pg_get_functiondef('public.ev_bilhete_publico(text)'::regprocedure);
  if position('cores_fases' in d) = 0 then
    d := replace(d, 'e.contacto, e.inquerito', 'e.contacto, e.inquerito, e.cores_fases');
    d := replace(d, '''contacto'', pd.contacto,', '''contacto'', pd.contacto, ''cores'', pd.cores_fases,');
    if position('pd.cores_fases' in d) = 0 then raise exception 'ev_bilhete_publico: não foi possível acrescentar as cores'; end if;
    execute d;
  end if;
end $$;

-- logótipo do evento em preto e fundo transparente, para o PDF (aplicado em produção como 58b_logotipo_do_evento)
alter table public.ev_eventos add column if not exists logo text not null default '';
update public.ev_eventos set logo = 'img/eventos-the-real-cut-logo.png' where nome = 'The Real Cut' or nome like 'Teste do leitor%';
do $$
declare d text;
begin
  d := pg_get_functiondef('public.ev_bilhete_publico(text)'::regprocedure);
  if position('e.logo' in d) = 0 then
    d := replace(d, 'e.inquerito, e.cores_fases', 'e.inquerito, e.cores_fases, e.logo');
    d := replace(d, '''cores'', pd.cores_fases,', '''cores'', pd.cores_fases, ''logo'', pd.logo,');
    if position('pd.logo' in d) = 0 then raise exception 'ev_bilhete_publico: logótipo não acrescentado'; end if;
    execute d;
  end if;
end $$;
