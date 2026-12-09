-- Central 26 — 52 · Bilhetes nominais, reemissão e avisos por email dos barbeiros. Pode ser corrido mais do que uma vez.
-- (Aplicado em produção como 52_bilhetes_nominais.)
--
-- • ev_bilhetes.titular: o nome de quem usa o bilhete. O comprador escreve-o uma vez na página do bilhete (fica bloqueado);
--   a direção pode corrigi-lo na Central. O leitor à porta mostra-o para comparar com um documento.
--   Os nomes são apagados 30 dias depois do evento (central26-bilhetes-nomes).
-- • ev_reemitir: a direção troca o código de um bilhete (o QR antigo deixa de valer), por exemplo se o cliente o perdeu ou o partilhou.
-- • Barbeiros: os avisos por email ficam desligados (só na app); cada pessoa pode voltar a ligá-los em Mais.

-- --------------------------------------------------------------------- avisos por email dos barbeiros
insert into public.preferencias (perfil_id, email_tarefas, email_agenda, email_mensagens, email_por_ler)
select p.id, false, false, false, false from public.perfis p where p.departamento_id = 'barbearias'
on conflict (perfil_id) do update set email_tarefas = false, email_agenda = false, email_mensagens = false, email_por_ler = false, atualizado_em = now();

create or replace function public.prefs_barbeiro() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.departamento_id = 'barbearias' and (tg_op = 'INSERT' or old.departamento_id is distinct from 'barbearias') then
    insert into public.preferencias (perfil_id, email_tarefas, email_agenda, email_mensagens, email_por_ler)
    values (new.id, false, false, false, false)
    on conflict (perfil_id) do update set email_tarefas = false, email_agenda = false, email_mensagens = false, email_por_ler = false;
  end if;
  return new;
end $$;
drop trigger if exists perfis_prefs_barbeiro on public.perfis;
create trigger perfis_prefs_barbeiro after insert or update of departamento_id on public.perfis for each row execute function public.prefs_barbeiro();

-- --------------------------------------------------------------------- titular do bilhete
alter table public.ev_bilhetes add column if not exists titular text check (titular is null or length(titular) between 2 and 80);
alter table public.ev_bilhetes add column if not exists titular_em timestamptz;
grant select (titular, titular_em) on public.ev_bilhetes to authenticated;

-- nome escrito pelo cliente na página do bilhete (só com o token do link; uma vez por bilhete)
create or replace function public.ev_titular_publico(p_token text, p_n int, p_nome text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_ped uuid; v_nome text := btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g')); b public.ev_bilhetes;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{20,40}$' then return jsonb_build_object('erro', 'Link inválido.'); end if;
  select id into v_ped from public.ev_pedidos where token = p_token and estado = 'ativo';
  if v_ped is null then return jsonb_build_object('erro', 'Bilhetes não encontrados.'); end if;
  if length(v_nome) < 2 or length(v_nome) > 80 or v_nome !~ '[[:alpha:]]' or v_nome ~ '[<>{}\[\]|\\/@#$%^*=+~`]' then
    return jsonb_build_object('erro', 'Escreva o nome e o apelido da pessoa (2 a 80 letras).');
  end if;
  select * into b from public.ev_bilhetes where pedido_id = v_ped and n = p_n for update;
  if not found then return jsonb_build_object('erro', 'Bilhete não encontrado.'); end if;
  if b.estado <> 'valido' then return jsonb_build_object('erro', 'Este bilhete foi cancelado.'); end if;
  if b.titular is not null then return jsonb_build_object('erro', 'Este bilhete já tem nome. Para o mudar, responda ao email da encomenda.'); end if;
  update public.ev_bilhetes set titular = v_nome, titular_em = now() where id = b.id;
  return jsonb_build_object('ok', true, 'titular', v_nome);
end $$;
revoke all on function public.ev_titular_publico(text, int, text) from public;
grant execute on function public.ev_titular_publico(text, int, text) to anon, authenticated;

-- primeiro bilhete com o nome do comprador (função «woo», no envio; só se ainda não tiver nome)
create or replace function public.ev_titular_comprador(p_pedido uuid, p_nome text) returns void
language sql security definer set search_path = public as $$
  update public.ev_bilhetes set titular = left(btrim(p_nome), 80), titular_em = now()
   where pedido_id = p_pedido and n = 1 and titular is null and length(btrim(coalesce(p_nome, ''))) between 2 and 80 $$;
revoke all on function public.ev_titular_comprador(uuid, text) from public, anon, authenticated;
grant execute on function public.ev_titular_comprador(uuid, text) to service_role;

-- a direção corrige o nome ou troca o código (o QR antigo deixa de valer)
create or replace function public.ev_gerir_bilhete(p_bilhete uuid, p_acao text, p_nome text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b public.ev_bilhetes; v_nome text := btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
begin
  if not public.e_gestor() then raise exception 'Só a direção gere os bilhetes.' using errcode = '42501'; end if;
  select * into b from public.ev_bilhetes where id = p_bilhete for update;
  if not found then raise exception 'Bilhete não encontrado.'; end if;
  if p_acao = 'nome' then
    if v_nome = '' then update public.ev_bilhetes set titular = null, titular_em = null where id = b.id;
    elsif length(v_nome) between 2 and 80 then update public.ev_bilhetes set titular = v_nome, titular_em = now() where id = b.id;
    else raise exception 'O nome tem de ter entre 2 e 80 letras.'; end if;
    return jsonb_build_object('ok', true);
  elsif p_acao = 'reemitir' then
    if b.entrada_em is not null then raise exception 'Este bilhete já deu entrada.'; end if;
    update public.ev_bilhetes set codigo = public.ev_aleatorio(12) where id = b.id;
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'Ação desconhecida.';
end $$;
revoke all on function public.ev_gerir_bilhete(uuid, text, text) from public, anon;
grant execute on function public.ev_gerir_bilhete(uuid, text, text) to authenticated;

-- página pública: passa a mostrar o titular
create or replace function public.ev_bilhete_publico(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare pd record;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{20,40}$' then return null; end if;
  select x.id, x.numero, x.estado, e.nome, e.inicio, e.inicio_texto, e.local into pd
    from public.ev_pedidos x join public.ev_eventos e on e.id = x.evento_id where x.token = p_token;
  if not found then return null; end if;
  return jsonb_build_object('evento', pd.nome, 'inicio', pd.inicio, 'inicio_texto', pd.inicio_texto, 'local', pd.local, 'numero', pd.numero, 'estado', pd.estado,
    'bilhetes', coalesce((select jsonb_agg(jsonb_build_object('fase', b.fase, 'n', b.n, 'de', b.de, 'codigo', 'C26-' || b.codigo, 'estado', b.estado,
                                                              'usado', b.entrada_em is not null, 'titular', b.titular) order by b.n)
                            from public.ev_bilhetes b where b.pedido_id = pd.id), '[]'::jsonb));
end $$;
revoke all on function public.ev_bilhete_publico(text) from public;
grant execute on function public.ev_bilhete_publico(text) to anon, authenticated, service_role;

-- à porta: o leitor mostra o titular
create or replace function public.ev_entrada(p_evento uuid, p_codigo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b record; v_cod text := btrim(coalesce(p_codigo, '')); v_quem text;
begin
  if not public.ev_pode(p_evento) then raise exception 'Sem acesso a este evento.' using errcode = '42501'; end if;
  v_cod := regexp_replace(v_cod, '^.*[#/=]', '');
  v_cod := regexp_replace(v_cod, '^C26-', '');
  if v_cod !~ '^[A-Za-z0-9_-]{12,40}$' then return jsonb_build_object('resultado', 'invalido'); end if;
  select bl.*, pd.numero into b from public.ev_bilhetes bl join public.ev_pedidos pd on pd.id = bl.pedido_id where bl.codigo = v_cod for update of bl;
  if not found then return jsonb_build_object('resultado', 'invalido'); end if;
  if b.evento_id <> p_evento then return jsonb_build_object('resultado', 'outro_evento', 'evento', (select nome from public.ev_eventos where id = b.evento_id)); end if;
  if b.estado = 'cancelado' then return jsonb_build_object('resultado', 'cancelado', 'numero', b.numero, 'fase', b.fase, 'n', b.n, 'de', b.de, 'titular', b.titular); end if;
  if b.entrada_em is not null then
    select nome into v_quem from public.perfis where id = b.entrada_por;
    return jsonb_build_object('resultado', 'ja_entrou', 'numero', b.numero, 'fase', b.fase, 'n', b.n, 'de', b.de, 'titular', b.titular, 'entrada_em', b.entrada_em, 'entrada_por', coalesce(v_quem, ''));
  end if;
  update public.ev_bilhetes set entrada_em = now(), entrada_por = auth.uid(), entrada_modo = 'qr' where id = b.id;
  return jsonb_build_object('resultado', 'ok', 'id', b.id, 'numero', b.numero, 'fase', b.fase, 'n', b.n, 'de', b.de, 'titular', b.titular);
end $$;
revoke all on function public.ev_entrada(uuid, text) from public, anon;
grant execute on function public.ev_entrada(uuid, text) to authenticated;

-- nomes apagados 30 dias depois do evento
create or replace function public.ev_apagar_nomes() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.ev_bilhetes b set titular = null, titular_em = null
    from public.ev_eventos e where e.id = b.evento_id and b.titular is not null and e.inicio is not null and e.inicio < now() - interval '30 days';
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.ev_apagar_nomes() from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'central26-bilhetes-nomes';
select cron.schedule('central26-bilhetes-nomes', '37 3 * * *', $$select public.ev_apagar_nomes()$$);
