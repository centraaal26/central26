-- Central 26 — teste de permissões do script 64 (encomendas por chegar).
-- Corre no SQL Editor. Termina SEMPRE com o erro «RESULTADO: …», que desfaz tudo.
-- Usa uma conta da Logística sem ser da direção, uma conta de outro departamento e um produto já contado.
do $$
declare e public.stk_encomendas; q0 int; q1 int; q2 int; ler int; res text := ''; v_prazo_dias int;
  v_logi uuid := (select id from perfis where departamento_id='logistica' and ativo and papel not in ('ceo','admin') limit 1);
  v_outro uuid := (select id from perfis where departamento_id not in ('logistica','comercial') and ativo and papel not in ('ceo','admin') limit 1);
  v_prod uuid := (select id from stk_produtos where ativo and quantidade is not null order by quantidade desc limit 1);
begin
  perform set_config('request.jwt.claims', json_build_object('sub', v_logi, 'role','authenticated','aal','aal1')::text, true);
  set local role authenticated;
  select quantidade into q0 from stk_produtos where id = v_prod;
  e := stk_encomenda_criar(v_prod, 50, null, 'Laboratório teste', '');
  v_prazo_dias := e.chega_em - current_date;
  select quantidade into q1 from stk_produtos where id = v_prod;
  res := res || 'criada chega+' || v_prazo_dias || 'd stock_igual=' || (q0=q1);
  e := stk_encomenda_receber(e.id, 20);
  select quantidade into q2 from stk_produtos where id = v_prod;
  res := res || ' | parcial: estado=' || e.estado || ' falta=' || e.quantidade || ' stock+' || (q2-q0);
  e := stk_encomenda_receber(e.id, null);
  select quantidade into q2 from stk_produtos where id = v_prod;
  res := res || ' | resto: estado=' || e.estado || ' recebidas=' || e.recebida_qtd || ' stock+' || (q2-q0);
  begin perform stk_encomenda_cancelar(e.id); res := res || ' | cancelar_fechada=ok?!'; exception when others then res := res || ' | cancelar_fechada=recusado'; end;
  begin insert into stk_encomendas (produto_id, quantidade, chega_em) values (v_prod, 1, current_date); res := res || ' | insert_direto=ok?!'; exception when others then res := res || ' | insert_direto=recusado'; end;
  select count(*) into ler from stk_encomendas; res := res || ' | logistica_le=' || ler;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_outro, 'role','authenticated','aal','aal1')::text, true);
  set local role authenticated;
  select count(*) into ler from stk_encomendas; res := res || ' | outro_le=' || ler;
  begin perform stk_encomenda_criar(v_prod, 5); res := res || ' | outro_cria=ok?!'; exception when others then res := res || ' | outro_cria=recusado'; end;
  reset role;
  set local role anon;
  begin perform stk_encomenda_criar(v_prod, 5); res := res || ' | anon=ok?!'; exception when others then res := res || ' | anon=recusado'; end;
  raise exception 'RESULTADO: %', res;
end $$;
