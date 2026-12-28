-- =====================================================================
-- Central 26 · v1.66 · Resultado de cada contacto comercial
-- Em cada contacto (chamada, visita, WhatsApp…) fica também como correu: fez encomenda, interessado,
-- pediu catálogo ou preços, sem resposta, voltar a contactar, marcou visita ou não interessado.
-- Corre depois de 03-crm.sql. Pode correr-se mais do que uma vez.
-- =====================================================================
alter table public.crm_contactos add column if not exists resultado text;
do $$ begin
  alter table public.crm_contactos add constraint crm_contactos_resultado
    check (resultado is null or resultado in ('encomenda','interessado','pediu_info','sem_resposta','voltar','visita','nao_interessado'));
exception when duplicate_object then null; end $$;
