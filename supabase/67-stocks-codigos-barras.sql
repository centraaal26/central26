-- Central 26 — 67: códigos de barras nos produtos do stock, para dar entrada das caixas com a câmara (v1.63)
-- Corre uma vez no SQL Editor. Pode ser corrido de novo sem problema.
alter table public.stk_produtos add column if not exists ean text;            -- código de barras do produto (unidade)
alter table public.stk_produtos add column if not exists codigo_caixa text;   -- código de barras da etiqueta da caixa, se for diferente
alter table public.stk_produtos add column if not exists unidades_caixa integer;
do $$ begin
  alter table public.stk_produtos add constraint stk_produtos_ean_tam check (ean is null or char_length(ean) between 4 and 40);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.stk_produtos add constraint stk_produtos_caixa_tam check (codigo_caixa is null or char_length(codigo_caixa) between 4 and 80);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.stk_produtos add constraint stk_produtos_ucx check (unidades_caixa is null or unidades_caixa between 1 and 10000);
exception when duplicate_object then null; end $$;
create unique index if not exists stk_produtos_ean_uq on public.stk_produtos (ean) where ean is not null;
create unique index if not exists stk_produtos_caixa_uq on public.stk_produtos (codigo_caixa) where codigo_caixa is not null;
