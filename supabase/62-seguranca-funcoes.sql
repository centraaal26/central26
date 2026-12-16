-- Central 26 — script 62: arrumação de segurança apontada pelo Security Advisor do Supabase (16/12/2026).
-- 1) Funções que um visitante sem sessão (anon) não precisa de chamar: tira-lhe a permissão.
--    Ficam públicas, de propósito, só as três da página dos bilhetes (ev_bilhete_publico, ev_titular_publico, ev_inquerito_publico).
--    As funções de gatilho continuam a correr (o Postgres não verifica EXECUTE quando um gatilho dispara).
-- 2) search_path fixo nas funções que não o tinham (evita que uma função apanhe objetos de outro esquema).
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as f from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.proname in ('bk_carimbo','crm_abordagens_antes','crm_mackay_antes','e_restrito','e_supervisor_de',
                                'ev_entradas_registar','ev_entradas_registar_novo','prefs_barbeiro','valores_mk_doc',
                                'valores_mk_pub','valores_tarefa','ver_tarefa') loop
    execute format('revoke execute on function %s from anon, public', r.f);
    execute format('grant execute on function %s to authenticated, service_role', r.f);
  end loop;
  for r in select p.oid::regprocedure as f from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.proname in ('ev_nome_limpo','prz_viatura_mudou','notificacoes_urgente','prs_mudou','prs_semana','sem_acentos',
                                'link_registo','tabelas_registo','aca_carimbo','crm_custos_carimbo','ev_codigo_lido','com_eur',
                                'tem_euros','crm_clientes_geo','aval_carimbo') loop
    execute format('alter function %s set search_path = public, extensions', r.f);
  end loop;
end $$;
