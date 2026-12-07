-- Central 26 — 48 · Apagar fichas de clientes ao fim de 2 anos sem visita (regra da direção, script 45).
-- Corre todas as noites às 03:23 (UTC). As visitas dessa ficha vão com ela (on delete cascade).
-- A função bk_limpar_antigas() só pode ser chamada pelo servidor (sem permissão para authenticated/anon).
-- Pode ser corrido mais do que uma vez. (Aplicado em produção como migração 48_limpeza_fichas.)
select cron.unschedule(jobid) from cron.job where jobname = 'central26-fichas';
select cron.schedule('central26-fichas', '23 3 * * *', $$select public.bk_limpar_antigas()$$);
