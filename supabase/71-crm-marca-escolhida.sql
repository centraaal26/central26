-- =====================================================================
-- Central 26 · v1.69 · Marca do cliente escolhida à mão
-- Até aqui, um cliente aparecia na 26 Tech assim que comprava um equipamento (ex.: uma máquina de espuma),
-- e escolher «TwentySix» na ficha não o tirava de lá. Agora a ficha tem «Automática (pelas compras)» e as
-- marcas escolhidas à mão, que mandam na lista: «TwentySix» só aparece na TwentySix, «26 Tech» só na 26 Tech.
-- Corre depois de 34-crm-marcas.sql. Pode correr-se mais do que uma vez.
-- =====================================================================
alter table public.crm_clientes drop constraint if exists crm_clientes_marca_check;
alter table public.crm_clientes add constraint crm_clientes_marca_check check (marca is null or marca in ('twentysix', 'tech', 'grooms'));
