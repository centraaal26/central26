-- Central 26 — 57 · Códigos de bilhete curtos (8 caracteres) para escrever à mão à porta.
-- Alfabeto sem caracteres que se confundem (sem 0/O, 1/I/L, U): 2-9 e A-Z sem I, L, O, U (30 símbolos) → 30^8 ≈ 6,6×10^11
-- combinações (cerca de 39 bits). Chega: o código só é verificado pela Central à porta (ev_entrada, só direção e porteiros),
-- não há forma pública de experimentar códigos; o link de cada cliente continua com o token longo (ev_pedidos.token).
-- O QR leva «C26-» + o código (modo alfanumérico do QR: menos módulos, mais fácil de ler). À mão aceita minúsculas,
-- espaços e hífenes (ex.: «7k4m 9qxd»). Os códigos antigos (16 caracteres) ainda não tinham sido enviados a nenhum
-- cliente e foram trocados por códigos curtos. Pode ser corrido mais do que uma vez. (Aplicado em produção como 57_codigos_curtos.)

create or replace function public.ev_novo_codigo() returns text language plpgsql volatile set search_path = public, extensions as $$
declare a constant text := '23456789ABCDEFGHJKMNPQRSTVWXYZ'; b bytea; c text; i int;
begin
  loop
    c := ''; b := extensions.gen_random_bytes(32); i := 0;
    while length(c) < 8 and i < 32 loop
      if get_byte(b, i) < 240 then c := c || substr(a, get_byte(b, i) % 30 + 1, 1); end if;  -- 240 = 8×30: sem enviesamento
      i := i + 1;
    end loop;
    exit when length(c) = 8 and not exists (select 1 from public.ev_bilhetes where codigo = c);
  end loop;
  return c;
end $$;
revoke all on function public.ev_novo_codigo() from public, anon, authenticated;

-- o que se lê ou escreve à porta → código guardado
create or replace function public.ev_codigo_lido(p text) returns text language sql immutable as $$
  select case when length(regexp_replace(x, '[\s-]', '', 'g')) <= 10 then upper(regexp_replace(x, '[\s-]', '', 'g')) else x end
    from (select regexp_replace(regexp_replace(btrim(coalesce(p, '')), '^.*[#/=]', ''), '^[Cc]26-', '') as x) s
$$;

-- as funções que criam códigos passam a usar ev_novo_codigo()
do $$
declare f text; d text;
begin
  foreach f in array array['public.ev_criar_bilhetes(jsonb)', 'public.ev_convite(uuid,text[],text)',
                           'public.ev_venda_porta(uuid,text,integer,numeric,text,text[],boolean)', 'public.ev_gerir_bilhete(uuid,text,text)'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('ev_aleatorio(12)' in d) > 0 then execute replace(d, 'public.ev_aleatorio(12)', 'public.ev_novo_codigo()'); end if;
    d := pg_get_functiondef(f::regprocedure);
    if position('ev_aleatorio(12)' in d) > 0 then raise exception '%: ainda gera códigos longos', f; end if;
  end loop;
end $$;

-- à porta: normaliza o que foi lido ou escrito
do $$
declare d text;
begin
  d := pg_get_functiondef('public.ev_entrada(uuid,text)'::regprocedure);
  if position('ev_codigo_lido' in d) = 0 then
    d := replace(d, E'v_cod := regexp_replace(v_cod, ''^.*[#/=]'', '''');\n  v_cod := regexp_replace(v_cod, ''^C26-'', '''');\n  if v_cod !~ ''^[A-Za-z0-9_-]{12,40}$''',
                    E'v_cod := public.ev_codigo_lido(v_cod);\n  if v_cod !~ ''^[A-Za-z0-9_-]{8,40}$''');
    if position('ev_codigo_lido' in d) = 0 then raise exception 'ev_entrada: normalização não encontrada'; end if;
    execute d;
  end if;
end $$;

-- os códigos antigos (ainda não enviados a nenhum cliente) passam a curtos
update public.ev_bilhetes set codigo = public.ev_novo_codigo() where length(codigo) > 10;
