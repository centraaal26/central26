// Ligação à base de dados (Supabase). O modo de demonstração (demo.js) imita esta interface.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.3/+esm";
import { SUPABASE_URL, SUPABASE_CHAVE } from "./config.js";
import { envolverApi } from "./offline.js";

const TRADUCOES = [
  [/Invalid login credentials/i, "Email ou palavra-passe errados."],
  [/Email not confirmed/i, "A conta ainda não foi confirmada. Fala com a administração."],
  [/User is banned|banned/i, "Esta conta está desativada. Fala com a administração."],
  [/Password should be at least|weak.password|Password is known/i, "A palavra-passe é demasiado fraca. Usa pelo menos 10 caracteres, com letras e números, e nada óbvio."],
  [/same_password|New password should be different/i, "A nova palavra-passe tem de ser diferente da atual."],
  [/Failed to fetch|NetworkError|Load failed/i, "Sem ligação à internet. Verifica a rede e tenta outra vez."],
  [/JWT expired|session.*(missing|expired)/i, "A sessão expirou. Volta a entrar."],
  [/row-level security|permission denied/i, "Não tens permissão para fazer esta alteração."],
  [/Invalid TOTP|invalid.*code|mfa_verification_failed|code.*(expired|invalid)/i, "Código errado ou já expirado. Escreve o código que a app mostra agora."],
  [/too many|rate limit|over_request_rate_limit/i, "Demasiadas tentativas. Espera um minuto e tenta outra vez."],
  [/mfa_factor_name_conflict|friendly name/i, "Já existe uma verificação a meio. Sai e volta a entrar para recomeçar."],
];
function erroPt(e) {
  const m = (e && (e.message || e.error_description || e.msg)) || String(e || "");
  for (const [re, txt] of TRADUCOES) if (re.test(m)) return new Error(txt);
  return new Error(m || "Ocorreu um erro. Tenta outra vez.");
}
const ok = ({ data, error }) => { if (error) throw erroPt(error); return data; };

export function criarApi() {
  // Sessão: no aparelho pessoal fica guardada (localStorage); num aparelho partilhado só dura enquanto a app estiver aberta (sessionStorage)
  const partilhado = () => { try { return localStorage.getItem("central26-partilhado") === "1"; } catch { return false; } };
  const guardaSessao = {
    getItem(k) { try { return (partilhado() ? sessionStorage : localStorage).getItem(k); } catch { return null; } },
    setItem(k, v) {
      try { if (partilhado()) { sessionStorage.setItem(k, v); localStorage.removeItem(k); } else { localStorage.setItem(k, v); sessionStorage.removeItem(k); } } catch { /* sem armazenamento */ }
    },
    removeItem(k) { try { localStorage.removeItem(k); } catch { /* */ } try { sessionStorage.removeItem(k); } catch { /* */ } },
  };
  const sb = createClient(SUPABASE_URL, SUPABASE_CHAVE, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "central26-sessao", storage: guardaSessao },
  });

  async function invocar(nome, corpo) {
    const { data, error } = await sb.functions.invoke(nome, { body: corpo });
    if (error) {
      let msg = "Não foi possível contactar o servidor. Tenta outra vez.";
      // função por instalar: o Supabase responde 404 sem autorização do navegador (CORS), o que chega aqui como falha de rede
      const semFuncaoInstalada = !navigator.onLine ? false : error.name === "FunctionsFetchError" || error.name === "FunctionsRelayError";
      if (semFuncaoInstalada) msg = nome === "enviar-push"
        ? "As notificações no telemóvel ainda não estão ligadas no servidor: falta instalar a função «enviar-push» no Supabase (README, passo 3b). Dentro da app os avisos continuam a funcionar."
        : "Falta instalar a função «" + nome + "» no Supabase.";
      if (!navigator.onLine) msg = "Estás sem ligação à internet.";
      try {
        const r = error.context;
        if (r && r.status === 404) {
          msg = nome === "enviar-push"
            ? "As notificações no telemóvel ainda não estão ligadas no servidor: falta instalar a função «enviar-push» no Supabase (README, passo 3b). Dentro da app os avisos continuam a funcionar."
            : nome === "academy-sincronizar" ? "Falta publicar a função «academy-sincronizar» no Supabase (README, passo 3r)."
            : nome === "relatorio-mensal" ? "Falta publicar a função «relatorio-mensal» no Supabase (README, passo 3s)."
            : "Falta correr o script supabase/02-equipa.sql no Supabase (SQL Editor).";
        } else if (r && typeof r.json === "function") { const j = await r.json(); if (j && j.erro) msg = j.erro; }
      } catch { /* mantém a mensagem genérica */ }
      throw new Error(msg);
    }
    if (data && data.erro) throw new Error(data.erro);
    return data;
  }

  // O Supabase devolve no máximo 1000 linhas por pedido: lê por páginas, três de cada vez
  async function todas(construir, tamanho = 1000) {
    const pagina = async (n) => { const { data, error } = await construir().range(n * tamanho, n * tamanho + tamanho - 1); if (error) throw erroPt(error); return data; };
    const out = await pagina(0);
    if (out.length < tamanho) return out;
    for (let n = 1; ; n += 3) {
      const lote = await Promise.all([pagina(n), pagina(n + 1), pagina(n + 2)]);
      for (const d of lote) { out.push(...d); if (d.length < tamanho) return out; }
    }
  }
  const semFuncao = (e) => /PGRST202|Could not find the function/i.test(String(e?.code) + " " + String(e?.message));

  const objeto = {
    modo: "real",

    async sessao() { const { data } = await sb.auth.getSession(); return data.session?.user || null; },
    aoMudarSessao(cb) { sb.auth.onAuthStateChange((ev, s) => cb(ev, s?.user || null)); },
    async entrar(email, password) { ok(await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })); },
    async sair() { await sb.auth.signOut(); },
    // verificação em 2 passos (administradores): código de 6 dígitos de uma app de autenticação
    mfa: {
      async nivel() {
        const [n, f] = await Promise.all([sb.auth.mfa.getAuthenticatorAssuranceLevel(), sb.auth.mfa.listFactors()]);
        if (n.error) throw erroPt(n.error); if (f.error) throw erroPt(f.error);
        const ativos = (f.data?.totp || []).filter((x) => x.status === "verified");
        return { atual: n.data.currentLevel, fator: ativos[0]?.id || null };
      },
      async ativar() {
        const l = await sb.auth.mfa.listFactors();
        for (const x of (l.data?.all || []).filter((y) => y.status === "unverified")) await sb.auth.mfa.unenroll({ factorId: x.id });
        const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", issuer: "Central 26", friendlyName: "Telemóvel " + new Date().toISOString().slice(0, 16) });
        if (error) throw erroPt(error);
        return { id: data.id, qr: data.totp.qr_code, segredo: data.totp.secret, uri: data.totp.uri };
      },
      async verificar(factorId, codigo) { const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code: codigo }); if (error) throw erroPt(error); },
    },
    async mudarPassword(password) { ok(await sb.auth.updateUser({ password })); ok(await sb.rpc("password_mudada")); },

    async meuPerfil(id) { return ok(await sb.from("perfis").select("*").eq("id", id).maybeSingle()); },

    async carregar() {
      const desde = new Date(Date.now() - 120 * 864e5).toISOString();
      const [perfis, deps, tarefas, notifs, ativ, config] = await Promise.all([
        todas(() => sb.from("perfis").select("*").order("nome")),
        todas(() => sb.from("departamentos").select("*").order("ordem")),
        todas(() => sb.from("tarefas").select("*").order("criado_em")),
        sb.from("notificacoes").select("*").order("criado_em", { ascending: false }).limit(100),
        todas(() => sb.from("atividade").select("*").gte("criado_em", desde).order("criado_em", { ascending: false })),
        sb.from("configuracao").select("*"),
      ]);
      return {
        perfis, departamentos: deps, tarefas,
        notificacoes: ok(notifs), atividade: ativ, configuracao: ok(config),
      };
    },

    subscrever(eu, cb) {
      const canal = sb.channel("central26-" + eu)
        .on("postgres_changes", { event: "*", schema: "public", table: "tarefas" }, (p) => cb("tarefas", p.eventType, p.new, p.old))
        .on("postgres_changes", { event: "*", schema: "public", table: "perfis" }, (p) => cb("perfis", p.eventType, p.new, p.old))
        .on("postgres_changes", { event: "*", schema: "public", table: "departamentos" }, (p) => cb("departamentos", p.eventType, p.new, p.old))
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "atividade" }, (p) => cb("atividade", p.eventType, p.new, p.old))
        .on("postgres_changes", { event: "*", schema: "public", table: "notificacoes", filter: "destinatario_id=eq." + eu }, (p) => cb("notificacoes", p.eventType, p.new, p.old))
        .subscribe();
      return () => sb.removeChannel(canal);
    },

    tarefas: {
      async criar(t) { return ok(await sb.from("tarefas").insert(t).select().single()); },
      async criarVarias(lista) { return ok(await sb.from("tarefas").upsert(lista, { onConflict: "modelo", ignoreDuplicates: true }).select()); },
      async atualizar(id, campos) { return ok(await sb.from("tarefas").update(campos).eq("id", id).select().single()); },
      async apagar(id) { ok(await sb.from("tarefas").delete().eq("id", id)); },
      // Devolve os ids que foram mesmo apagados (as regras da base de dados ignoram os que não podes apagar)
      async apagarVarias(ids) {
        const out = [];
        for (let i = 0; i < ids.length; i += 100) out.push(...ok(await sb.from("tarefas").delete().in("id", ids.slice(i, i + 100)).select("id")).map((r) => r.id));
        return out;
      },
      async obter(id) { return ok(await sb.from("tarefas").select("*").eq("id", id).maybeSingle()); },
    },
    notificacoes: {
      async marcarLidas(ids) { if (ids.length) ok(await sb.from("notificacoes").update({ lida: true }).in("id", ids)); },
      async apagar(ids) { if (ids.length) ok(await sb.from("notificacoes").delete().in("id", ids)); },
    },
    perfis: {
      async atualizar(id, campos) { return ok(await sb.from("perfis").update(campos).eq("id", id).select().single()); },
      async atualizarMeu(nome, telefone) { ok(await sb.rpc("atualizar_meu_perfil", { p_nome: nome, p_telefone: telefone })); },
      async aparencia(foto, cor) { ok(await sb.rpc("definir_aparencia", { p_foto: foto || "", p_cor: cor || "" })); },
      async enviarFoto(eu, blob, ext) {
        const caminho = eu + "/" + crypto.randomUUID() + "." + ext;
        const up = await sb.storage.from("avatares").upload(caminho, blob, { contentType: blob.type, upsert: false });
        if (up.error) throw new Error(/bucket|not found/i.test(up.error.message) ? "As fotos de perfil precisam do script supabase/12-perfil-email-stocks.sql no Supabase." : "Não foi possível enviar a foto: " + up.error.message);
        return caminho;
      },
      async apagarFoto(caminho) { if (caminho) await sb.storage.from("avatares").remove([caminho]).catch(() => {}); },
      async urlsFotos(caminhos) {
        if (!caminhos.length) return {};
        const { data, error } = await sb.storage.from("avatares").createSignedUrls(caminhos, 60 * 60 * 24);
        if (error) return {};
        return Object.fromEntries((data || []).filter((x) => x.signedUrl).map((x) => [x.path, x.signedUrl]));
      },
    },
    preferencias: {
      async ler(eu) { const { data, error } = await sb.from("preferencias").select("*").eq("perfil_id", eu).maybeSingle(); if (error) throw new Error("FALTA_SCRIPT"); return data || { perfil_id: eu, email_tarefas: true, email_agenda: true, email_mensagens: true, sossego: false, sossego_inicio: 21, sossego_fim: 8, sossego_fds: true, resumo_diario: false, resumo_hora: 8, email_por_ler: true, aviso_pendentes: true, pendentes_hora: 9, resumo_semanal: true }; },
      async guardar(eu, campos) { return ok(await sb.from("preferencias").upsert({ perfil_id: eu, ...campos, atualizado_em: new Date().toISOString() }).select().single()); },
    },
    departamentos: {
      async criar(d) { return ok(await sb.from("departamentos").insert(d).select().single()); },
      async atualizar(id, campos) { return ok(await sb.from("departamentos").update(campos).eq("id", id).select().single()); },
    },
    // Gestão da equipa pelas funções SQL do script 02; se ainda não existirem, tenta a função de servidor antiga
    crm: {
      // Tarefa semanal «Clientes a contactar» (script 65; só a direção). Devolve o id da tarefa (a mesma se já existir) ou null
      async semanaAgora() { return ok(await sb.rpc("crm_semana_agora")); },
      // Método Mackay 66: clientes a abordar hoje (escolhidos e preparados pela função «crm-abordar») e o perfil de cada cliente
      abordagens: {
        async hoje() { return invocar("crm-abordar", { acao: "hoje" }); },
        async preparar(id) { return invocar("crm-abordar", { acao: "preparar", id }); },
        async pesquisar(clienteId) { return invocar("crm-abordar", { acao: "perfil", cliente_id: clienteId }); },
        async clinicas(distrito, tipos) { return invocar("crm-abordar", { acao: "clinicas", distrito, tipos }); },
        async estado(id, estado) { ok(await sb.from("crm_abordagens").update({ estado }).eq("id", id)); },
      },
      mackay: {
        async ler(clienteId) { return ok(await sb.from("crm_mackay").select("*").eq("cliente_id", clienteId).maybeSingle()); },
        async guardar(clienteId, campos) { return ok(await sb.from("crm_mackay").upsert({ cliente_id: clienteId, ...campos }).select().single()); },
      },
      // quem não é do Comercial: só os clientes de que é responsável (script 61)
      meus: {
        async carregar(euId) {
          const clientes = ok(await sb.from("crm_clientes").select("id,nome,etapa,marca,tipo,telefone,whatsapp,email,notas,origem,fonte,responsavel_id,criado_em,atualizado_em")
            .eq("responsavel_id", euId).order("criado_em", { ascending: false }).limit(300));
          const ids = clientes.map((c) => c.id);
          const contactos = ids.length ? ok(await sb.from("crm_contactos").select("*").in("cliente_id", ids).order("criado_em", { ascending: false }).limit(1000)) : [];
          return { clientes, contactos };
        },
      },
      async carregar() {
        const [clientes, produtos, vendas, contactos, importacoes] = await Promise.all([
          todas(() => sb.from("crm_clientes").select("*").order("nome")),
          todas(() => sb.from("crm_produtos").select("*").order("codigo")),
          todas(() => sb.from("crm_vendas").select("documento,linha,tipo,data,cliente_codigo,produto_codigo,descricao,qtd,preco,valor").order("data").order("documento").order("linha")),
          todas(() => sb.from("crm_contactos").select("*").order("criado_em", { ascending: false })),
          sb.from("crm_importacoes").select("*").order("criado_em", { ascending: false }).limit(20),
        ]);
        // custo de cada produto (script 20): sem o script, as margens ficam simplesmente por mostrar
        const custos = await sb.from("crm_custos").select("produto_codigo, custo, atualizado_em");
        return { clientes, produtos, vendas, contactos, importacoes: ok(importacoes), custos: custos.error ? null : custos.data };
      },
      async custo(codigo, valor) {
        if (valor == null) { ok(await sb.from("crm_custos").delete().eq("produto_codigo", codigo)); return null; }
        return ok(await sb.from("crm_custos").upsert({ produto_codigo: codigo, custo: valor }).select().single());
      },
      async criar(c) { return ok(await sb.from("crm_clientes").insert(c).select().single()); },
      async atualizar(id, campos) { return ok(await sb.from("crm_clientes").update(campos).eq("id", id).select().single()); },
      async apagar(id) { ok(await sb.from("crm_clientes").delete().eq("id", id)); },
      async contacto(c) { return ok(await sb.from("crm_contactos").insert(c).select().single()); },
      async importar(lote) { return ok(await sb.rpc("crm_importar", { p: lote })); },
      subscrever(cb) {
        const canal = sb.channel("central26-crm")
          .on("postgres_changes", { event: "*", schema: "public", table: "crm_clientes" }, (p) => cb("crm_clientes", p.eventType, p.new, p.old))
          .on("postgres_changes", { event: "*", schema: "public", table: "crm_contactos" }, (p) => cb("crm_contactos", p.eventType, p.new, p.old))
          .subscribe();
        return () => sb.removeChannel(canal);
      },
    },
    chat: {
      async resumo() { return ok(await sb.rpc("chat_resumo")) || []; },
      async mensagens(canal, antes) {
        let q = sb.from("chat_mensagens").select("*").eq("canal_id", canal).order("criado_em", { ascending: false }).limit(60);
        if (antes) q = q.lt("criado_em", antes);
        return ok(await q).reverse();
      },
      async enviar(canal, texto, mencoes) { return ok(await sb.from("chat_mensagens").insert({ canal_id: canal, texto, mencoes }).select().single()); },
      async atualizar(id, campos) { return ok(await sb.from("chat_mensagens").update(campos).eq("id", id).select().single()); },
      async direto(outro) { return ok(await sb.rpc("chat_canal_direto", { p_outro: outro })); },
      async criarGrupo(nome, membros) { return ok(await sb.rpc("chat_criar_grupo", { p_nome: nome, p_membros: membros })); },
      async sairGrupo(canal) { ok(await sb.rpc("chat_sair_grupo", { p_canal: canal })); },
      async membros(canal) { return (ok(await sb.rpc("chat_membros_de", { p_canal: canal })) || []).map((x) => (typeof x === "string" ? x : x.chat_membros_de)); },
      async enviarAudio(canal, blob, tipo, duracao) {
        const ext = /mp4|m4a|aac/.test(tipo) ? "m4a" : /ogg/.test(tipo) ? "ogg" : /mpeg/.test(tipo) ? "mp3" : "webm";
        const caminho = canal + "/" + crypto.randomUUID() + "." + ext, base = tipo.split(";")[0];
        const up = await sb.storage.from("chat").upload(caminho, blob, { contentType: base, upsert: false });
        if (up.error) throw new Error(/bucket|not found/i.test(up.error.message) ? "As mensagens de voz precisam do script supabase/11-mensagens.sql no Supabase." : "Não foi possível enviar o áudio: " + up.error.message);
        try { return ok(await sb.from("chat_mensagens").insert({ canal_id: canal, texto: "", anexo_path: caminho, anexo_tipo: base, anexo_duracao: Math.round(duracao * 10) / 10 }).select().single()); }
        catch (e) { await sb.storage.from("chat").remove([caminho]); throw e; }
      },
      async urlAudio(caminho) { const { data, error } = await sb.storage.from("chat").createSignedUrl(caminho, 3600); if (error) throw new Error("Não foi possível abrir o áudio."); return data.signedUrl; },
      async apagarAudio(caminho) { await sb.storage.from("chat").remove([caminho]).catch(() => {}); },
      async marcarLido(canal) { ok(await sb.rpc("chat_marcar_lido", { p_canal: canal })); },
      subscrever(cb) {
        const canal = sb.channel("central26-chat")
          .on("postgres_changes", { event: "*", schema: "public", table: "chat_mensagens" }, (p) => cb("chat_mensagens", p.eventType, p.new, p.old))
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_canais" }, (p) => cb("chat_canais", p.eventType, p.new, p.old))
          .subscribe();
        return () => sb.removeChannel(canal);
      },
    },
    agenda: {
      async listar() {
        const desde = new Date(Date.now() - 120 * 864e5).toISOString();
        return todas(() => sb.from("agenda_eventos").select("*").gte("inicio", desde).order("inicio"));
      },
      async criar(e) { return ok(await sb.from("agenda_eventos").insert(e).select().single()); },
      async atualizar(id, campos) { return ok(await sb.from("agenda_eventos").update(campos).eq("id", id).select().single()); },
      async apagar(id) { ok(await sb.from("agenda_eventos").delete().eq("id", id)); },
      subscrever(cb) {
        const canal = sb.channel("central26-agenda")
          .on("postgres_changes", { event: "*", schema: "public", table: "agenda_eventos" }, (p) => cb(p.eventType, p.new, p.old))
          .subscribe();
        return () => sb.removeChannel(canal);
      },
    },
    log: {
      async carregar() {
        const desde = new Date(Date.now() - 90 * 864e5).toISOString();
        const [locais, ativas, antigas, rotas] = await Promise.all([
          todas(() => sb.from("log_locais").select("*").eq("ativo", true).order("ordem").order("nome")),
          todas(() => sb.from("log_encomendas").select("*").not("estado", "in", "(entregue,cancelada)").order("criado_em")),
          todas(() => sb.from("log_encomendas").select("*").in("estado", ["entregue", "cancelada"]).gte("atualizado_em", desde).order("atualizado_em", { ascending: false })),
          todas(() => sb.from("log_rotas").select("*").gte("data", desde.slice(0, 10)).order("data", { ascending: false })),
        ]);
        return { locais, encomendas: ativas.concat(antigas), rotas };
      },
      encomendas: {
        async criar(e) { return ok(await sb.from("log_encomendas").insert(e).select().single()); },
        async atualizar(id, campos) { return ok(await sb.from("log_encomendas").update(campos).eq("id", id).select().single()); },
        async apagar(id) { ok(await sb.from("log_encomendas").delete().eq("id", id)); },
      },
      rotas: {
        async criar(r) { return ok(await sb.from("log_rotas").insert(r).select().single()); },
        async atualizar(id, campos) { return ok(await sb.from("log_rotas").update(campos).eq("id", id).select().single()); },
        async apagar(id) { ok(await sb.from("log_rotas").delete().eq("id", id)); },
      },
      locais: {
        async criar(l) { return ok(await sb.from("log_locais").insert(l).select().single()); },
        async atualizar(id, campos) { return ok(await sb.from("log_locais").update(campos).eq("id", id).select().single()); },
      },
      async enviarFatura(encId, ficheiro) {
        const nome = ficheiro.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-80);
        const caminho = "encomendas/" + encId + "/" + Date.now() + "-" + nome;
        const { error } = await sb.storage.from("faturas").upload(caminho, ficheiro, { contentType: ficheiro.type || "application/octet-stream", upsert: false });
        if (error) throw new Error(/bucket|not found/i.test(error.message) ? "Falta criar o armazenamento das faturas: corre o script supabase/05-logistica.sql." : /size|large/i.test(error.message) ? "A fatura tem mais de 10 MB." : /mime|type/i.test(error.message) ? "Só são aceites faturas em PDF ou imagem." : error.message);
        return caminho;
      },
      async urlFatura(caminho) { const { data, error } = await sb.storage.from("faturas").createSignedUrl(caminho, 3600); if (error) throw erroPt(error); return data.signedUrl; },
      subscrever(cb) {
        const canal = sb.channel("central26-log")
          .on("postgres_changes", { event: "*", schema: "public", table: "log_encomendas" }, (p) => cb("encomendas", p.eventType, p.new, p.old))
          .on("postgres_changes", { event: "*", schema: "public", table: "log_rotas" }, (p) => cb("rotas", p.eventType, p.new, p.old))
          .on("postgres_changes", { event: "*", schema: "public", table: "log_locais" }, (p) => cb("locais", p.eventType, p.new, p.old))
          .subscribe();
        return () => sb.removeChannel(canal);
      },
    },
    aud: {
      async carregar() {
        const [itens, plano, referencias, config] = await Promise.all([
          todas(() => sb.from("tec_itens").select("*").order("id")),
          ok(await sb.from("tec_plano").select("*").order("semana")),
          ok(await sb.from("tec_referencia").select("*").order("ordem")),
          ok(await sb.from("tec_config").select("*").eq("id", 1).maybeSingle()),
        ]);
        return { itens, plano, referencias, config: config || { inicio: null } };
      },
      async historico(id) { return ok(await sb.from("tec_historico").select("*").eq("item_id", id).order("criado_em", { ascending: false }).limit(60)); },
      itens: {
        async criar(i) { return ok(await sb.from("tec_itens").insert(i).select().single()); },
        async atualizar(id, campos) { return ok(await sb.from("tec_itens").update(campos).eq("id", id).select().single()); },
        async apagar(id) { ok(await sb.from("tec_itens").delete().eq("id", id)); },
      },
      async plano(semana, campos) { return ok(await sb.from("tec_plano").update(campos).eq("semana", semana).select().single()); },
      async inicio(data) { return ok(await sb.from("tec_config").update({ inicio: data || null, atualizado_em: new Date().toISOString() }).eq("id", 1).select().single()); },
      async importar(p) { return ok(await sb.rpc("tec_importar", { p })); },
      subscrever(cb) {
        const canal = sb.channel("central26-aud")
          .on("postgres_changes", { event: "*", schema: "public", table: "tec_itens" }, (p) => cb("itens", p.eventType, p.new, p.old))
          .on("postgres_changes", { event: "*", schema: "public", table: "tec_plano" }, (p) => cb("plano", p.eventType, p.new, p.old))
          .subscribe();
        return () => sb.removeChannel(canal);
      },
    },
    // barbeiros das folhas da faturação dos últimos 3 meses importados (script 21), para «Criar várias contas»
    async equipaFolha() {
      const r = await sb.from("fin_barbeiros").select("mes, loja, barbeiro").order("mes", { ascending: false }).limit(600);
      if (r.error || !r.data.length) return [];
      const meses = [...new Set(r.data.map((x) => x.mes))].slice(0, 3), vistos = new Map();
      for (const x of r.data) if (meses.includes(x.mes) && !vistos.has(x.barbeiro.toLowerCase())) vistos.set(x.barbeiro.toLowerCase(), x);
      return [...vistos.values()];
    },
    booknetic: {
      async barbeiros() { return invocar("booknetic", { acao: "barbeiros" }); },
      async dia(staff) { return invocar("booknetic", staff ? { acao: "dia", staff_id: staff } : { acao: "dia" }); },
    },
    // as fichas gravam-se pela função «booknetic», que confirma que a marcação é do dia de hoje do barbeiro
    fichas: {
      async guardar(dados) { return invocar("booknetic", { acao: "guardar", ...dados }); },
    },
    async empregados(acao, dados) {
      const chamada = {
        criar: ["admin_criar_empregado", { p_nome: dados.nome, p_email: dados.email, p_cargo: dados.cargo || "", p_telefone: dados.telefone || "",
          p_departamento: dados.departamento_id || null, p_papel: dados.papel || "colaborador" }],
        repor_password: ["admin_repor_password", { p_id: dados.id }],
        definir_ativo: ["admin_definir_ativo", { p_id: dados.id, p_ativo: !!dados.ativo }],
        repor_2passos: ["admin_repor_2passos", { p_id: dados.id }],
      }[acao];
      if (!chamada) throw new Error("Ação desconhecida.");
      const { data, error } = await sb.rpc(chamada[0], chamada[1]);
      if (!error) return data;
      if (semFuncao(error)) return invocar("gerir-empregados", { acao, ...dados });
      throw erroPt(error);
    },
    op: {
      async carregar() {
        const [fornecedores, pedidos, propostas] = await Promise.all([
          todas(() => sb.from("op_fornecedores").select("*").order("nome")),
          todas(() => sb.from("op_pedidos").select("*").order("criado_em", { ascending: false })),
          todas(() => sb.from("op_propostas").select("*").order("pedida_em")),
        ]);
        return { fornecedores, pedidos, propostas };
      },
      async contactos(fornId) { return ok(await sb.from("op_contactos").select("*").eq("fornecedor_id", fornId).order("data", { ascending: false }).limit(100)); },
      fornecedores: {
        async criar(f) { return ok(await sb.from("op_fornecedores").insert(f).select().single()); },
        async atualizar(id, campos) { return ok(await sb.from("op_fornecedores").update(campos).eq("id", id).select().single()); },
        async apagar(id) { ok(await sb.from("op_fornecedores").delete().eq("id", id)); },
      },
      contacto: {
        async criar(c) { return ok(await sb.from("op_contactos").insert(c).select().single()); },
        async apagar(id) { ok(await sb.from("op_contactos").delete().eq("id", id)); },
      },
      pedidos: {
        async criar(p) { return ok(await sb.from("op_pedidos").insert(p).select().single()); },
        async atualizar(id, campos) { return ok(await sb.from("op_pedidos").update(campos).eq("id", id).select().single()); },
        async apagar(id) { ok(await sb.from("op_pedidos").delete().eq("id", id)); },
      },
      propostas: {
        async criar(p) { return ok(await sb.from("op_propostas").insert(p).select().single()); },
        async atualizar(id, campos) { return ok(await sb.from("op_propostas").update(campos).eq("id", id).select().single()); },
        async apagar(id) { ok(await sb.from("op_propostas").delete().eq("id", id)); },
      },
      async escolher(id, decisao) { ok(await sb.rpc("op_escolher", { p_proposta: id, p_decisao: decisao || "" })); },
      async importar(p) { return ok(await sb.rpc("op_importar", { p })); },
      subscrever(cb) {
        const canal = sb.channel("central26-op");
        for (const [t, k] of [["op_fornecedores", "fornecedores"], ["op_pedidos", "pedidos"], ["op_propostas", "propostas"]])
          canal.on("postgres_changes", { event: "*", schema: "public", table: t }, (p) => cb(k, p.eventType, p.new, p.old));
        canal.subscribe();
        return () => sb.removeChannel(canal);
      },
    },
    fin: {
      async carregar() {
        const [meses, linhas, faturacao, rubricas] = await Promise.all([
          ok(await sb.from("fin_meses").select("*").order("mes")),
          todas(() => sb.from("fin_linhas").select("mes,area,grupo,rubrica,base,iva,sem").order("mes").order("id")),
          todas(() => sb.from("fin_faturacao").select("*").order("mes")),
          ok(await sb.from("fin_rubricas").select("*")),
        ]);
        // Resultados por área e por barbeiro (script 21): se ainda não foi corrido, o resto do Financeiro funciona na mesma
        let extra = null;
        try {
          const [barbeiros, responsaveis, pessoal, ajustes, config, vendas] = await Promise.all([
            todas(() => sb.from("fin_barbeiros").select("*").order("mes").order("loja").order("barbeiro")),
            ok(await sb.from("fin_responsaveis").select("*")),
            ok(await sb.from("fin_pessoal").select("*")),
            ok(await sb.from("fin_ajustes").select("mes,tipo,valor")),
            ok(await sb.from("fin_config").select("*").eq("id", 1).maybeSingle()),
            ok(await sb.rpc("fin_vendas_mes")),
          ]);
          extra = { barbeiros, responsaveis, pessoal, ajustes, config, vendas, receitaAcad: null };
          const ra = await sb.rpc("fin_receita_academia"); if (!ra.error) extra.receitaAcad = ra.data;
          // faltas de caixa (script 23) e prazos com valor (seguros e viaturas) para a previsão de tesouraria
          const cx = await todas(() => sb.from("fin_caixa").select("mes,loja,dia,tipo,valor,texto").order("mes").order("id")).catch(() => null);
          extra.caixa = cx;
          const pz = await sb.from("prz_prazos").select("titulo,data,valor,repetir,estado").eq("estado", "ativo").not("valor", "is", null);
          extra.prazos = pz.error ? [] : pz.data;
        } catch (e) { if (!/fin_barbeiros|fin_vendas_mes|PGRST20|Could not find|does not exist/i.test(String(e?.message))) throw e; }
        return { meses, linhas, faturacao, rubricas, extra };
      },
      // v1.72: ficha oficial da empresa e contas anuais (null se o script 72 ainda não foi corrido)
      async empresa() {
        const e = await sb.from("emp_empresas").select("*").order("nome");
        if (e.error) { if (/emp_empresas|PGRST20|Could not find|does not exist/i.test(String(e.error.message))) return null; throw e.error; }
        const c = await sb.from("emp_contas").select("*").order("ano", { ascending: false });
        if (c.error) throw c.error;
        return { empresas: e.data, contas: c.data };
      },
      async ajuste(mes, tipo, valor) {
        if (valor == null) { ok(await sb.from("fin_ajustes").delete().eq("mes", mes).eq("tipo", tipo)); return null; }
        return ok(await sb.from("fin_ajustes").upsert({ mes, tipo, valor, atualizado_em: new Date().toISOString() }).select().single());
      },
      async config(reparticao) { return ok(await sb.from("fin_config").upsert({ id: 1, reparticao, atualizado_em: new Date().toISOString() }).select().single()); },
      async configurar(campos) { return ok(await sb.from("fin_config").upsert({ id: 1, ...campos, atualizado_em: new Date().toISOString() }).select().single()); },
      async imputacao(chave, imputacao) { return ok(await sb.from("fin_rubricas").upsert({ chave, imputacao, atualizado_em: new Date().toISOString() }).select().single()); },
      async importar(p) { return ok(await sb.rpc("fin_importar", { p })); },
      async rubrica(chave, categoria) { return ok(await sb.from("fin_rubricas").upsert({ chave, categoria, atualizado_em: new Date().toISOString() }).select().single()); },
      async apagarMes(mes) { ok(await sb.from("fin_meses").delete().eq("mes", mes)); },
    },
    mk: {
      async carregar() {
        const [publicacoes, documentos] = await Promise.all([
          todas(() => sb.from("mk_publicacoes").select("*").order("data", { ascending: true, nullsFirst: false })),
          ok(await sb.from("mk_documentos").select("*").order("titulo")),
        ]);
        return { publicacoes, documentos };
      },
      pub: {
        async criar(x) { return ok(await sb.from("mk_publicacoes").insert(x).select().single()); },
        async atualizar(id, campos) { return ok(await sb.from("mk_publicacoes").update(campos).eq("id", id).select().single()); },
        async apagar(id) { ok(await sb.from("mk_publicacoes").delete().eq("id", id)); },
      },
      doc: {
        async criar(x) { return ok(await sb.from("mk_documentos").insert(x).select().single()); },
        async atualizar(id, campos) { return ok(await sb.from("mk_documentos").update(campos).eq("id", id).select().single()); },
        async apagar(id) { ok(await sb.from("mk_documentos").delete().eq("id", id)); },
      },
      async importar(p) { return ok(await sb.rpc("mk_importar", { p })); },
      subscrever(cb) {
        const canal = sb.channel("central26-mk")
          .on("postgres_changes", { event: "*", schema: "public", table: "mk_publicacoes" }, (p) => cb("pub", p.eventType, p.new, p.old))
          .on("postgres_changes", { event: "*", schema: "public", table: "mk_documentos" }, (p) => cb("doc", p.eventType, p.new, p.old))
          .subscribe();
        return () => sb.removeChannel(canal);
      },
    },
    push: {
      async chave() { const r = await invocar("enviar-push", { acao: "chave" }); return r.chave; },
      async registar(endpoint, p256dh, auth, aparelho) {
        ok(await sb.rpc("registar_push", { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_aparelho: aparelho }));
      },
      async teste() { return invocar("enviar-push", { acao: "teste" }); },
      async emailTeste() { return invocar("enviar-push", { acao: "email-teste" }); },
    },

    // Envios pela Nacex (função «nacex» no servidor; as credenciais nunca chegam ao navegador)
    async nacex(acao, dados) { return invocar("nacex", { acao, ...(dados || {}) }); },
    // Impressão automática das etiquetas: um computador ao lado da impressora fica como estação (script 36)
    impressao: {
      async estado() { return ok(await sb.rpc("imp_estado")); },
      async batimento(nome) { ok(await sb.rpc("imp_batimento", { p_nome: nome })); },
      async desligar(nome) { ok(await sb.rpc("imp_desligar", { p_nome: nome })); },
      async pedir(id) { return ok(await sb.rpc("imp_pedir", { p_encomenda: id })); },
      async teste() { return ok(await sb.rpc("imp_teste")); },
      async reclamar(nome) { return ok(await sb.rpc("imp_reclamar", { p_nome: nome })); },
      async concluir(id, erro) { ok(await sb.rpc("imp_concluir", { p_id: id, p_erro: erro || null })); },
      subscrever(cb) {
        const canal = sb.channel("central26-impressao")
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "log_impressoes" }, () => cb())
          .subscribe();
        return () => sb.removeChannel(canal);
      },
    },
    // Leitura de caixa das barbearias e «Os meus números» (script 35 e função «leitura-caixa»)
    // Definições gerais da direção (tabela configuracao: chave → valor em texto)
    async semaforo() { const { data, error } = await sb.rpc("dir_semaforo"); if (error) throw error; return data; },
    async definirConfig(chave, valor) { ok(await sb.from("configuracao").upsert({ chave, valor: String(valor), atualizado_em: new Date().toISOString() })); },
    // Avaliação das empresas (só a direção, script 38)
    aval: {
      async carregar() { return ok(await sb.from("aval_empresas").select("*").order("ordem").order("nome")); },
      async guardar(id, campos) { return ok(await sb.from("aval_empresas").update(campos).eq("id", id).select().single()); },
      async criar(nome, tipo) { return ok(await sb.from("aval_empresas").insert({ nome, tipo, ordem: 50 }).select().single()); },
      async apagar(id) { ok(await sb.from("aval_empresas").delete().eq("id", id)); },
      async vendasSaft() { const { data, error } = await sb.rpc("aval_vendas_saft"); return error ? null : data; },
    },
    // Arquivo da contabilidade (Bizdocs): script 41 e função arquivo-extrair; só a direção
    arquivo: {
      async carregar() { return todas(() => sb.from("arq_documentos").select("id, nome, data_contab, diario, paginas, estado, dados, erro").order("data_contab", { ascending: false }).order("id")); },
      async importar(lote) { ok(await sb.from("arq_documentos").upsert(lote, { onConflict: "id", ignoreDuplicates: true })); },
      async ler(n) { return invocar("arquivo-extrair", { n }); },
      async corrigir(id, dados) { ok(await sb.from("arq_documentos").update({ dados, estado: "lido", erro: null }).eq("id", id)); },
      async texto(id) { return ok(await sb.from("arq_documentos").select("texto").eq("id", id).single()).texto; },
    },
    // Assistente de chamadas do Comercial (script 38 e função chamada-assistente)
    chamadas: {
      async preparar(cliente) { return invocar("chamada-assistente", { acao: "preparar", cliente_id: cliente }); },
      async sugerir(cliente, texto, anteriores) { return invocar("chamada-assistente", { acao: "sugerir", cliente_id: cliente, texto, anteriores }); },
      async resumir(cliente, texto, notas) { return invocar("chamada-assistente", { acao: "resumir", cliente_id: cliente, texto, notas }); },
      async listar(cliente) { return ok(await sb.from("crm_chamadas").select("*").eq("cliente_id", cliente).order("criado_em", { ascending: false }).limit(20)); },
      async guardar(c) { return ok(await sb.from("crm_chamadas").insert(c).select().single()); },
      async ligarTarefa(id, tarefa) { ok(await sb.from("crm_chamadas").update({ tarefa_id: tarefa }).eq("id", id)); },
      async apagar(id) { ok(await sb.from("crm_chamadas").delete().eq("id", id)); },
    },
    caixa: {
      async carregar(loja) {
        const [l, a] = await Promise.all([
          sb.from("bar_leituras").select("*").eq("loja_id", loja).order("dia", { ascending: false }).limit(90),
          sb.from("bar_alias").select("*").eq("loja_id", loja),
        ]);
        return { leituras: ok(l), alias: ok(a) };
      },
      async ler(loja, imagem) { return invocar("leitura-caixa", { loja_id: loja, imagem, tipo: "image/jpeg" }); },
      async comissao() { const { data, error } = await sb.rpc("bar_comissao_produtos"); return error ? 15 : Number(data); },
      async guardar(r) {
        const campos = { loja_id: r.loja_id, dia: r.dia, entradas: r.entradas, total_faturado: r.total_faturado ?? null, pagamentos: r.pagamentos || {} };
        if (r.id) return ok(await sb.from("bar_leituras").update(campos).eq("id", r.id).select().single());
        return ok(await sb.from("bar_leituras").upsert(campos, { onConflict: "loja_id,dia" }).select().single());
      },
      async apagar(id) { ok(await sb.from("bar_leituras").delete().eq("id", id)); },
      async alias(loja, nome, perfil) {
        if (!perfil) { ok(await sb.from("bar_alias").delete().eq("loja_id", loja).eq("nome", nome)); return; }
        ok(await sb.from("bar_alias").upsert({ loja_id: loja, nome, perfil_id: perfil }, { onConflict: "loja_id,nome" }));
      },
      async meus(de, ate) { return ok(await sb.rpc("bar_meus_numeros", { p_de: de, p_ate: ate })); },
    },
    // Regras e prémios das barbearias (script 47)
    regras: {
      async lojas() { return ok(await sb.from("loj_lojas").select("id, nome, responsavel_id").order("ordem")); },
      async carregar() {
        const [r, l, a] = await Promise.all([
          sb.from("bar_regras").select("*").eq("id", 1).single(),
          sb.from("loj_lojas").select("id, nome, responsavel_id").order("ordem"),
          sb.from("bar_aceitacoes").select("*"),
        ]);
        return { regras: ok(r), lojas: ok(l), aceitacoes: ok(a) };
      },
      async escaloes() { return ok(await sb.from("bar_regras").select("escaloes, premios_aprovados_em").eq("id", 1).maybeSingle()); },
      async guardar(campos) { return ok(await sb.from("bar_regras").update(campos).eq("id", 1).select().single()); },
      async painel() {
        const desde = new Date(new Date().getFullYear() - 1, 0, 1).toISOString().slice(0, 10);
        const [fin, stats, cad, horas, leituras] = await Promise.all([
          todas(() => sb.from("fin_barbeiros").select("mes, loja, barbeiro, cabelos, barbas, combos, valor_total").order("mes")),
          todas(() => sb.from("bar_stats").select("mes, loja, marcacoes, canceladas, clientes, novos").eq("nivel", "loja").order("mes")),
          sb.from("loj_cadeiras").select("nome").eq("ativo", true),
          todas(() => sb.from("bar_horas").select("loja, dow, hora").order("loja")),
          todas(() => sb.from("bar_leituras").select("loja_id, dia, entradas").gte("dia", desde).order("dia")),
        ]);
        return { fin, stats, cadeiras: cad.error ? [] : cad.data, horas, leituras };
      },
      async checklists(loja, desde) { return ok(await sb.from("bar_checklists").select("*").eq("loja_id", loja).gte("dia", desde).order("dia", { ascending: false })); },
      async guardarChecklist(o) { return ok(await sb.from("bar_checklists").upsert(o, { onConflict: "loja_id,dia,tipo" }).select().single()); },
      descontos: {
        async listar(loja) { return ok(await sb.from("bar_descontos").select("*").eq("loja_id", loja).order("criado_em", { ascending: false }).limit(50)); },
        async criar(o) { return ok(await sb.from("bar_descontos").insert(o).select().single()); },
        async autorizar(id) { return ok(await sb.from("bar_descontos").update({ admin_em: new Date().toISOString() }).eq("id", id).select().single()); },
      },
      reclamacoes: {
        async listar() { return ok(await sb.from("bar_reclamacoes").select("*").order("ocorreu_em", { ascending: false }).limit(200)); },
        async criar(o) { return ok(await sb.from("bar_reclamacoes").insert(o).select().single()); },
        async atualizar(id, campos) { return ok(await sb.from("bar_reclamacoes").update(campos).eq("id", id).select().single()); },
      },
      async aceitar(versao) { return ok(await sb.from("bar_aceitacoes").insert({ versao }).select().single()); },
    },
    // Eventos e bilhetes (script 50): os códigos nunca são lidos diretamente, só pelas funções
    eventos: {
      async listar() { return ok(await sb.from("ev_eventos").select("*").order("criado_em", { ascending: false })); },
      async carregar(evento) {
        const [p, b] = await Promise.all([
          todas(() => sb.from("ev_pedidos").select("id, evento_id, woo_id, numero, estado, nota_enviada_em, criado_em, origem, vendido_em").eq("evento_id", evento).order("criado_em")),
          todas(() => sb.from("ev_bilhetes").select("id, pedido_id, evento_id, fase, n, de, estado, entrada_em, entrada_por, entrada_modo, titular").eq("evento_id", evento).order("criado_em")),
        ]);
        return { evento_id: evento, pedidos: p, bilhetes: b };
      },
      async guardar(id, campos) { return ok(await sb.from("ev_eventos").update(campos).eq("id", id).select().single()); },
      async entrada(evento, codigo) { return ok(await sb.rpc("ev_entrada", { p_evento: evento, p_codigo: codigo })); },
      async entradaManual(bilhete, anular) { return ok(await sb.rpc("ev_entrada_manual", { p_bilhete: bilhete, p_anular: !!anular })); },
      async enviar(evento, pedidos) { return invocar("woo", { acao: "bilhetes_enviar", evento_id: evento, pedidos: pedidos || null }); },
      async teste(evento, tipo) { return invocar("woo", { acao: "bilhetes_teste", evento_id: evento, tipo: tipo || "bilhetes" }); },
      async convite(evento, nomes, fase) { return ok(await sb.rpc("ev_convite", { p_evento: evento, p_nomes: nomes, p_fase: fase || "Convite" })); },
      async conviteEmail(pedido, email, nome) { return invocar("woo", { acao: "bilhetes_convite_email", pedido_id: pedido, email, nome: nome || "" }); },
      async vendaPorta(evento, v) { return ok(await sb.rpc("ev_venda_porta", { p_evento: evento, p_fase: v.fase, p_qtd: v.qtd, p_valor: v.valor, p_pagamento: v.pagamento, p_nomes: v.nomes || [], p_entrar: !!v.entrar })); },
      async listaPorta(evento) { return ok(await sb.rpc("ev_lista_porta", { p_evento: evento })); },
      async sincronizar(evento, itens) { return ok(await sb.rpc("ev_sincronizar", { p_evento: evento, p_itens: itens })); },
      async vendas(evento) { return ok(await sb.rpc("ev_vendas", { p_evento: evento })); },
      async sorteio(evento) { return ok(await sb.rpc("ev_sorteio", { p_evento: evento })); },
      async inqueritos(evento) { return ok(await sb.from("ev_inqueritos").select("nota, gostou, melhorar, criado_em").eq("evento_id", evento).order("criado_em", { ascending: false })); },
      subscrever(evento, cb) {
        const canal = sb.channel("central26-ev-" + evento)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "ev_entradas_log", filter: "evento_id=eq." + evento }, (p) => cb(p.new))
          .subscribe();
        return () => sb.removeChannel(canal);
      },
      async modo() { return invocar("woo", { acao: "bilhetes_modo" }); },
      async gerir(bilhete, acao, nome) { return ok(await sb.rpc("ev_gerir_bilhete", { p_bilhete: bilhete, p_acao: acao, p_nome: nome ?? null })); },
    },
    // Loja online da TwentySix (script 33 e função «woo»)
    woo: {
      async carregar() {
        const [config, produtos, encomendas] = await Promise.all([
          sb.from("woo_config").select("*").eq("id", 1).maybeSingle(),
          todas(() => sb.from("woo_produtos").select("*").order("nome")),
          todas(() => sb.from("woo_encomendas").select("woo_id, numero, estado, criada_em, paga_em, total, portes, desconto, pagamento, cp, localidade, itens, encomenda_id").order("criada_em", { ascending: false })),
        ]);
        return { config: ok(config), produtos, encomendas };
      },
      async configurar(campos) { return ok(await sb.from("woo_config").update(campos).eq("id", 1).select().single()); },
      async produto(woo_id, codigo) { return ok(await sb.from("woo_produtos").update({ produto_codigo: codigo }).eq("woo_id", woo_id).select().single()); },
      async acao(acao, dados) { return invocar("woo", { acao, ...(dados || {}) }); },
      subscrever(cb) {
        const canal = sb.channel("central26-woo")
          .on("postgres_changes", { event: "*", schema: "public", table: "woo_config" }, (p) => cb("woo_config", p.eventType, p.new, p.old))
          .on("postgres_changes", { event: "*", schema: "public", table: "woo_encomendas" }, (p) => cb("woo_encomendas", p.eventType, p.new, p.old))
          .subscribe();
        return () => sb.removeChannel(canal);
      },
    },
    ia: {
      async conversas() { const { data, error } = await sb.from("ia_conversas").select("*").order("atualizado_em", { ascending: false }).limit(100); if (error) throw new Error(/ia_conversas|PGRST20/.test(error.message + error.code) ? "FALTA_SCRIPT" : error.message); return data; },
      async mensagens(id) { return ok(await sb.from("ia_mensagens").select("*").eq("conversa_id", id).order("id")); },
      async enviar(conversa, mensagem) { return invocar("assistente", { conversa_id: conversa || undefined, mensagem }); },
      async renomear(id, titulo) { ok(await sb.from("ia_conversas").update({ titulo }).eq("id", id)); },
      async apagar(id) { ok(await sb.from("ia_conversas").delete().eq("id", id)); },
      async uso() { return ok(await sb.from("ia_uso").select("*").order("mes", { ascending: false }).limit(500)); },
      async config() { return ok(await sb.from("ia_config").select("*").eq("id", 1).maybeSingle()); },
      async guardarConfig(c) { return ok(await sb.from("ia_config").update({ ...c, atualizado_em: new Date().toISOString() }).eq("id", 1).select().single()); },
      // Propostas de tarefas do assistente (só o responsável direto as aprova)
      async propostas() {
        const { data, error } = await sb.from("ia_propostas").select("*").order("criado_em", { ascending: false }).limit(200);
        if (error) throw new Error(/ia_propostas|PGRST20|42P01/.test(error.message + error.code) ? "FALTA_SCRIPT" : error.message);
        return data;
      },
      async decidir(id, aprovar) { return ok(await sb.rpc("ia_proposta_decidir", { p_id: id, p_aprovar: aprovar })); },
      subscreverPropostas(cb) {
        const canal = sb.channel("central26-propostas")
          .on("postgres_changes", { event: "*", schema: "public", table: "ia_propostas" }, (p) => cb(p.eventType, p.new, p.old))
          .subscribe();
        return () => sb.removeChannel(canal);
      },
    },
    // Cópia de segurança: lê todas as tabelas a que a pessoa tem acesso (a direção vê quase tudo)
    async copia(progresso) {
      const TABELAS = { perfis: "id", departamentos: "id", tarefas: "id", atividade: "id", notificacoes: "id", configuracao: "chave", preferencias: "perfil_id",
        crm_clientes: "id", crm_produtos: "codigo", crm_vendas: "documento,linha", crm_contactos: "id", crm_importacoes: "id",
        chat_canais: "id", chat_membros: "canal_id,perfil_id", chat_mensagens: "id", agenda_eventos: "id",
        log_locais: "id", log_encomendas: "id", log_rotas: "id", stk_produtos: "id", stk_movimentos: "id", stk_config: "id", prz_viaturas: "id", prz_prazos: "id", prz_config: "id", ini_destaques: "id", prs_propostas: "id", prs_zonas: "codigo", prs_balancos: "id", prs_config: "id", prs_excluidos: "chave",
        tec_itens: "id", tec_historico: "id", tec_plano: "semana", tec_referencia: "tipo", tec_config: "id",
        op_fornecedores: "id", op_contactos: "id", op_pedidos: "id", op_propostas: "id",
        fin_meses: "mes", fin_linhas: "id", fin_faturacao: "mes,espaco", fin_rubricas: "chave", fin_barbeiros: "mes,loja,barbeiro", fin_responsaveis: "mes,loja", fin_pessoal: "mes,pessoa", fin_ajustes: "mes,tipo", fin_config: "id", fin_caixa: "id", mk_publicacoes: "id", mk_documentos: "id", comentarios: "id",
        aca_formacoes: "id", aca_formandos: "id", aca_inscricoes: "formacao_id,formando_id", aca_config: "id", aca_precos: "formacao_id", com_precos: "produto_codigo", com_config: "id", com_proformas: "id", loj_lojas: "id", loj_itens: "id", loj_stock: "loja_id,item_id", loj_pedidos: "id", loj_config: "id", loj_cadeiras: "id", loj_cadeiras_mes: "cadeira_id,mes", bar_stats: "nivel,mes,loja,chave", bar_horas: "loja,dow,hora", bar_importacao: "id", crm_custos: "produto_codigo",
        ia_propostas: "id", crm_mackay: "cliente_id", crm_abordagens: "dia,cliente_id", woo_config: "id", woo_produtos: "woo_id", woo_encomendas: "woo_id" };
      const tabelas = {}, avisos = [];
      let i = 0;
      for (const [t, ordem] of Object.entries(TABELAS)) {
        progresso?.(++i, Object.keys(TABELAS).length, t);
        try {
          tabelas[t] = await todas(() => { let q = sb.from(t).select("*"); ordem.split(",").forEach((c) => (q = q.order(c))); return q; });
        } catch (e) { avisos.push(t + ": " + (e?.message || e)); }
      }
      return { tabelas, avisos };
    },
    async registarCopia() { return ok(await sb.rpc("registar_copia")); },

    stk: {
      async carregar() {
        const [produtos, movimentos, config] = await Promise.all([
          todas(() => sb.from("stk_produtos").select("*").order("categoria").order("ordem").order("nome")),
          sb.from("stk_movimentos").select("*").order("criado_em", { ascending: false }).limit(300),
          sb.from("stk_config").select("*").eq("id", 1).maybeSingle(),
        ]);
        // procura dos últimos 90 dias (script 20), para saber quando encomendar ao laboratório
        const procura = await sb.rpc("stk_procura", { p_dias: 90 });
        // encomendas ao fornecedor ainda a caminho (script 64); sem o script, a lista fica vazia
        const enc = await sb.from("stk_encomendas").select("*").eq("estado", "a_caminho").order("chega_em");
        return { produtos, movimentos: ok(movimentos), config: ok(config), procura: procura.error ? null : procura.data, encomendas: enc.error ? null : enc.data };
      },
      async catalogoMultixop() { return ok(await sb.rpc("stk_catalogo_multixop")); },
      async movimento(id, tipo, qtd, nota) { return ok(await sb.rpc("stk_movimento", { p_produto: id, p_tipo: tipo, p_qtd: qtd, p_nota: nota || "" })); },
      async ignorar(id) { return ok(await sb.rpc("stk_ignorar", { p_produto: id })); },
      async encomendar(id, qtd, chega, fornecedor, nota) { return ok(await sb.rpc("stk_encomenda_criar", { p_produto: id, p_qtd: qtd, p_chega: chega || null, p_fornecedor: fornecedor || "", p_nota: nota || "" })); },
      async mudarEncomenda(id, qtd, chega) { return ok(await sb.rpc("stk_encomenda_mudar", { p_id: id, p_qtd: qtd ?? null, p_chega: chega || null })); },
      async receberEncomenda(id, qtd) { return ok(await sb.rpc("stk_encomenda_receber", { p_id: id, p_qtd: qtd ?? null })); },
      async cancelarEncomenda(id) { return ok(await sb.rpc("stk_encomenda_cancelar", { p_id: id })); },
      async criar(p) { return ok(await sb.from("stk_produtos").insert(p).select().single()); },
      async atualizar(id, campos) { return ok(await sb.from("stk_produtos").update(campos).eq("id", id).select().single()); },
      async apagar(id) { ok(await sb.from("stk_produtos").delete().eq("id", id)); },
      async importar(produtos) { return ok(await sb.rpc("stk_importar", { p: { produtos } })); },
      async guardarConfig(campos) { return ok(await sb.from("stk_config").update({ ...campos, atualizado_em: new Date().toISOString() }).eq("id", 1).select().single()); },
      subscrever(cb) {
        const canal = sb.channel("central26-stk")
          .on("postgres_changes", { event: "*", schema: "public", table: "stk_produtos" }, (p) => cb("produto", p.eventType, p.new, p.old))
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "stk_movimentos" }, (p) => cb("movimento", p.eventType, p.new, p.old))
          .on("postgres_changes", { event: "*", schema: "public", table: "stk_encomendas" }, (p) => cb("encomenda", p.eventType, p.new, p.old))
          .subscribe();
        return () => sb.removeChannel(canal);
      },
    },

    // Prospeção de barbearias: base, propostas do agente, aprovação e envio (script 16 + função «prospecao»)
    prs: {
      async carregar() {
        const COLS = "id, nome, distrito, concelho, morada, telefone, email, website, instagram, whatsapp, link_marcacao, link_mapa, tipo_negocio, confianca, prioridade, estado_prospecao, score, motivo, canal_recomendado, nivel_visita, proximo_passo, zona_codigo, origem, etapa, tipo, responsavel_id, recolhido_em, criado_em";
        const [config, propostas, balancos, zonas, leads, excl] = await Promise.all([
          sb.from("prs_config").select("*").eq("id", 1).maybeSingle(),
          todas(() => sb.from("prs_propostas").select("*").order("criado_em", { ascending: false })),
          sb.from("prs_balancos").select("*").order("criado_em", { ascending: false }).limit(40),
          sb.from("prs_zonas").select("*").order("codigo"),
          todas(() => sb.from("crm_clientes").select(COLS).or("origem.in.(prospecao,auto,base_leads),tipo.eq.lead").order("nome")),
          sb.from("prs_excluidos").select("chave", { count: "exact", head: true }),
        ]);
        if (config.error) throw config.error;
        return { config: config.data, propostas, balancos: ok(balancos), zonas: ok(zonas), leads, excluidos: excl.count || 0 };
      },
      // versão leve para o Início e a contagem do menu: só as propostas por aprovar e as barbearias delas
      async resumo() {
        const COLS = "id, nome, distrito, concelho, telefone, email, website, instagram, whatsapp, canal_recomendado, origem, etapa";
        const [config, pend] = await Promise.all([
          sb.from("prs_config").select("*").eq("id", 1).maybeSingle(),
          sb.from("prs_propostas").select("*").eq("estado", "pendente").order("criado_em", { ascending: false }).limit(60),
        ]);
        if (config.error) throw config.error;
        const propostas = ok(pend), ids = [...new Set(propostas.map((p) => p.cliente_id))];
        const leads = ids.length ? ok(await sb.from("crm_clientes").select(COLS).in("id", ids)) : [];
        return { config: config.data, propostas, leads };
      },
      async importar(parte) { return ok(await sb.rpc("prs_importar", { p: parte })); },
      async decidir(id, acao, campos = {}) {
        return ok(await sb.rpc("prs_decidir", { p_id: id, p_acao: acao, p_canal: campos.canal ?? null, p_assunto: campos.assunto ?? null, p_mensagem: campos.mensagem ?? null, p_perguntas: campos.perguntas ?? null, p_motivo: campos.motivo || "" }));
      },
      async respondeu(id, nota) { return ok(await sb.rpc("prs_respondeu", { p_id: id, p_nota: nota || "" })); },
      async registarEnvio(id, detalhe) { return ok(await sb.rpc("prs_registar_envio", { p_id: id, p_detalhe: detalhe || "" })); },
      async gerar(id, respostas) { return (await invocar("prospecao", { acao: "gerar", id, respostas })).proposta; },
      async enviarEmail(id) { return (await invocar("prospecao", { acao: "enviar", id })).proposta; },
      async pesquisarAgora() { return invocar("prospecao", { acao: "pesquisar" }); },
      async semanaAgora() { return invocar("prospecao", { acao: "semana" }); },
      async guardarConfig(campos) { return ok(await sb.from("prs_config").update(campos).eq("id", 1).select().single()); },
      async guardarZona(codigo, campos) { return ok(await sb.from("prs_zonas").update(campos).eq("codigo", codigo).select().single()); },
      async excluidos(q, de, ate) {
        let x = sb.from("prs_excluidos").select("*", { count: "exact" }).order("nome").range(de, ate);
        if (q) x = x.or("nome.ilike.%" + q.replace(/[%,()]/g, " ") + "%,concelho.ilike.%" + q.replace(/[%,()]/g, " ") + "%,distrito.ilike.%" + q.replace(/[%,()]/g, " ") + "%");
        const r = await x; if (r.error) throw r.error; return { itens: r.data, total: r.count || 0 };
      },
      async recuperar(chave) { return ok(await sb.rpc("prs_recuperar", { p_chave: chave })); },
      subscrever(cb) {
        const canal = sb.channel("central26-prs")
          .on("postgres_changes", { event: "*", schema: "public", table: "prs_propostas" }, (p) => cb("proposta", p.eventType, p.new, p.old))
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "prs_balancos" }, (p) => cb("balanco", p.eventType, p.new, p.old))
          .subscribe();
        return () => sb.removeChannel(canal);
      },
    },

    // Destaques da página inicial (script 66): imagem no bucket privado «destaques», link temporário de 12 horas
    dst: {
      async listar() { return ok(await sb.from("ini_destaques").select("*").eq("ativo", true).order("criado_em", { ascending: false }).limit(12)); },
      async urls(caminhos) {
        const { data, error } = await sb.storage.from("destaques").createSignedUrls(caminhos, 60 * 60 * 12);
        if (error) throw erroPt(error);
        return Object.fromEntries((data || []).filter((x) => x.signedUrl).map((x) => [x.path, x.signedUrl]));
      },
      async criar(d, blob) {
        let imagem = null;
        if (blob) {
          imagem = new Date().toISOString().slice(0, 7) + "/" + crypto.randomUUID() + ".jpg";
          const up = await sb.storage.from("destaques").upload(imagem, blob, { contentType: "image/jpeg", upsert: false });
          if (up.error) throw erroPt(up.error);
        }
        try { return ok(await sb.from("ini_destaques").insert({ ...d, imagem }).select().single()); }
        catch (e) { if (imagem) await sb.storage.from("destaques").remove([imagem]).catch(() => {}); throw e; }
      },
      async apagar(d) {
        ok(await sb.from("ini_destaques").delete().eq("id", d.id));
        if (d.imagem) await sb.storage.from("destaques").remove([d.imagem]).catch(() => {});
      },
    },
    // Seguros e viaturas: datas com avisos antes do dia (script 15)
    prz: {
      async carregar() {
        const [viaturas, prazos, config] = await Promise.all([
          todas(() => sb.from("prz_viaturas").select("*").order("nome")),
          todas(() => sb.from("prz_prazos").select("*").order("data")),
          sb.from("prz_config").select("*").eq("id", 1).maybeSingle(),
        ]);
        return { viaturas, prazos, config: config.error ? null : config.data };
      },
      async criarPrazo(p) { return ok(await sb.from("prz_prazos").insert(p).select().single()); },
      async atualizarPrazo(id, campos) { return ok(await sb.from("prz_prazos").update(campos).eq("id", id).select().single()); },
      async apagarPrazo(id) { ok(await sb.from("prz_prazos").delete().eq("id", id)); },
      async tratar(id, proxima, nota) { return ok(await sb.rpc("prz_tratar", { p_prazo: id, p_proxima: proxima || null, p_nota: nota || "" })); },
      async reabrir(id) { return ok(await sb.rpc("prz_reabrir", { p_prazo: id })); },
      async criarViatura(v) { return ok(await sb.from("prz_viaturas").insert(v).select().single()); },
      async atualizarViatura(id, campos) { return ok(await sb.from("prz_viaturas").update(campos).eq("id", id).select().single()); },
      async apagarViatura(id) { ok(await sb.from("prz_viaturas").delete().eq("id", id)); },
      async guardarConfig(campos) { return ok(await sb.from("prz_config").update({ ...campos, atualizado_em: new Date().toISOString() }).eq("id", 1).select().single()); },
      subscrever(cb) {
        const canal = sb.channel("central26-prz")
          .on("postgres_changes", { event: "*", schema: "public", table: "prz_prazos" }, (p) => cb("prazo", p.eventType, p.new, p.old))
          .on("postgres_changes", { event: "*", schema: "public", table: "prz_viaturas" }, (p) => cb("viatura", p.eventType, p.new, p.old))
          .subscribe();
        return () => sb.removeChannel(canal);
      },
    },
    // 26 Academy: formações, formandos e inscrições (script 19)
    // Estatísticas das barbearias (script 26)
    bar: {
      async carregar() {
        const [stats, horas, imp] = await Promise.all([
          todas(() => sb.from("bar_stats").select("*").order("mes").order("nivel").order("loja").order("chave")),
          todas(() => sb.from("bar_horas").select("*").order("loja").order("dow").order("hora")),
          sb.from("bar_importacao").select("*").eq("id", 1).maybeSingle(),
        ]);
        return { stats, horas, imp: ok(imp) };
      },
      async importar(p) { return ok(await sb.rpc("bar_importar", { p })); },
    },
    // Lojas (script 25)
    // Back office da app da barbearia (script 73): só a direção. As ações com efeito no cliente passam por funções app_*.
    abo: {
      async carregar(desde, ate) {
        const t = (tab, f) => todas(() => { let q = sb.from(tab).select("*"); return f ? f(q) : q; });
        const [barbeiros, servicos, precos, cortes, premios, ganhar, destaques, config, clientes, marcacoes, bloqueios, espera, pontos, avaliacoes, reservas, pedidos, avisos, registo, resumo, mensagens] = await Promise.all([
          t("app_barbeiros", (q) => q.order("ordem")), t("app_servicos", (q) => q.order("ordem")), t("app_precos"), t("app_cortes", (q) => q.order("ordem")),
          t("app_premios", (q) => q.order("ordem")), t("app_ganhar", (q) => q.order("ordem")), t("app_destaques", (q) => q.order("ordem")),
          sb.from("app_config").select("*").eq("id", 1).maybeSingle(),
          t("app_clientes", (q) => q.is("apagado_em", null).order("nome")),
          t("app_marcacoes", (q) => q.gte("inicio", desde).lt("inicio", ate).order("inicio")),
          t("app_bloqueios", (q) => q.gte("ate", desde.slice(0, 10)).order("de")),
          t("app_espera", (q) => q.eq("estado", "espera").order("criado_em")),
          t("app_pontos"), t("app_avaliacoes", (q) => q.order("criado_em", { ascending: false }).limit(300)),
          t("app_reservas", (q) => q.neq("estado", "cancelado").order("criado_em", { ascending: false }).limit(300)),
          t("app_pedidos_dados", (q) => q.order("criado_em", { ascending: false })),
          t("app_avisos", (q) => q.order("enviado_em", { ascending: false }).limit(50)),
          t("app_registo", (q) => q.order("criado_em", { ascending: false }).limit(200)),
          t("app_clientes_resumo"),
          sb.from("app_mensagens").select("*").order("criado_em", { ascending: false }).limit(100).then((r) => r.data || []),
        ]);
        return { mensagens, resumo, barbeiros, servicos, precos, cortes, premios, ganhar, destaques, config: ok(config), clientes, marcacoes, bloqueios, espera, pontos, avaliacoes, reservas, pedidos, avisos, registo };
      },
      async historico(clienteId) { return ok(await sb.from("app_marcacoes").select("*").eq("cliente_id", clienteId).order("inicio", { ascending: false }).limit(20)); },
      async faltas(clienteId) { return ok(await sb.rpc("app_faltas", { p_cliente: clienteId })); },
      async acao(nome, args) { return ok(await sb.rpc("app_" + nome, args)); },
      async guardar(tabela, linha, chave = "id") { return ok(await sb.from(tabela).upsert(linha, { onConflict: chave }).select().single()); },
      async mudar(tabela, id, campos) { return ok(await sb.from(tabela).update(campos).eq("id", id).select().single()); },
      async apagar(tabela, id) { ok(await sb.from(tabela).delete().eq("id", id)); },
    },
    loj: {
      async carregar() {
        const desde = new Date(Date.now() - 120 * 864e5).toISOString();
        const [lojas, itens, stock, pedAbertos, pedAntigos, config] = await Promise.all([
          todas(() => sb.from("loj_lojas").select("*").order("ordem")),
          todas(() => sb.from("loj_itens").select("*").order("ordem")),
          todas(() => sb.from("loj_stock").select("*").order("loja_id").order("item_id")),
          todas(() => sb.from("loj_pedidos").select("*").in("estado", ["pedido", "em_curso"]).order("criado_em")),
          todas(() => sb.from("loj_pedidos").select("*").in("estado", ["feito", "cancelado"]).gte("criado_em", desde).order("criado_em", { ascending: false })),
          sb.from("loj_config").select("*").eq("id", 1).maybeSingle(),
        ]);
        return { lojas, itens, stock, pedidos: pedAbertos.concat(pedAntigos), config: config.error ? null : config.data };
      },
      async loja(id, campos) { return ok(await sb.from("loj_lojas").update(campos).eq("id", id).select().single()); },
      async criarItem(o) { return ok(await sb.from("loj_itens").insert(o).select().single()); },
      async item(id, campos) { return ok(await sb.from("loj_itens").update(campos).eq("id", id).select().single()); },
      async stock(loja_id, item_id, campos) { return ok(await sb.from("loj_stock").upsert({ loja_id, item_id, ...campos }, { onConflict: "loja_id,item_id" }).select().single()); },
      async criarPedido(o) { return ok(await sb.from("loj_pedidos").insert(o).select().single()); },
      async pedido(id, campos) { return ok(await sb.from("loj_pedidos").update(campos).eq("id", id).select().single()); },
      async configurar(campos) { return ok(await sb.from("loj_config").update(campos).eq("id", 1).select().single()); },
      async cadeiras(mes) {
        const [cadeiras, meses] = await Promise.all([
          todas(() => sb.from("loj_cadeiras").select("*").order("nome")),
          todas(() => sb.from("loj_cadeiras_mes").select("*").eq("mes", mes).order("cadeira_id")),
        ]);
        // faturação bruta de cada barbeiro na folha do mês (script 21), para sugerir o valor
        const f = await sb.from("fin_barbeiros").select("loja, barbeiro, valor_total").eq("mes", mes);
        return { cadeiras, meses, folha: f.error ? [] : f.data };
      },
      async criarCadeira(o) { return ok(await sb.from("loj_cadeiras").insert(o).select().single()); },
      async cadeira(id, campos) { return ok(await sb.from("loj_cadeiras").update(campos).eq("id", id).select().single()); },
      async cadeiraMes(o) { return ok(await sb.from("loj_cadeiras_mes").upsert({ ...o, atualizado_em: new Date().toISOString() }, { onConflict: "cadeira_id,mes" }).select().single()); },
      subscrever(cb) {
        const canal = sb.channel("central26-lojas")
          .on("postgres_changes", { event: "*", schema: "public", table: "loj_pedidos" }, (p) => cb("loj_pedidos", p.eventType, p.new, p.old))
          .on("postgres_changes", { event: "*", schema: "public", table: "loj_stock" }, (p) => cb("loj_stock", p.eventType, p.new, p.old))
          .subscribe();
        return () => sb.removeChannel(canal);
      },
    },
    // Proformas da TwentySix (script 24)
    com: {
      async carregar() {
        const [precos, config, proformas, custos] = await Promise.all([
          todas(() => sb.from("com_precos").select("*").order("produto_codigo")),
          sb.from("com_config").select("*").eq("id", 1).maybeSingle(),
          todas(() => sb.from("com_proformas").select("*").order("numero", { ascending: false })),
          sb.from("crm_custos").select("produto_codigo, custo"),
        ]);
        // custos (script 20): só a direção vê a margem da proforma; sem acesso, fica por mostrar
        return { precos, config: ok(config), proformas, custos: custos.error ? [] : custos.data };
      },
      async precos(lote) { return ok(await sb.from("com_precos").upsert(lote, { onConflict: "produto_codigo" }).select()); },
      async configurar(campos) { return ok(await sb.from("com_config").update(campos).eq("id", 1).select().single()); },
      async criar(o) { return ok(await sb.from("com_proformas").insert(o).select().single()); },
      async atualizar(id, campos) { return ok(await sb.from("com_proformas").update(campos).eq("id", id).select().single()); },
      async apagar(id) { ok(await sb.from("com_proformas").delete().eq("id", id)); },
      async aceitar(id) { return ok(await sb.rpc("com_proforma_aceitar", { p_id: id })); },
      async faturar(id, fatura) { return ok(await sb.rpc("com_proforma_faturar", { p_id: id, p_fatura: fatura })); },
      async cancelar(id) { return ok(await sb.rpc("com_proforma_cancelar", { p_id: id })); },
      async reabrir(id) { return ok(await sb.rpc("com_proforma_reabrir", { p_id: id })); },
      subscrever(cb) {
        const canal = sb.channel("central26-proformas")
          .on("postgres_changes", { event: "*", schema: "public", table: "com_proformas" }, (p) => cb(p.eventType, p.new, p.old))
          .subscribe();
        return () => sb.removeChannel(canal);
      },
    },
    aca: {
      async carregar() {
        const [formacoes, formandos, inscricoes, config] = await Promise.all([
          todas(() => sb.from("aca_formacoes").select("*").order("inicio", { ascending: false }).order("id")),
          todas(() => sb.from("aca_formandos").select("*").order("nome").order("id")),
          todas(() => sb.from("aca_inscricoes").select("formacao_id, formando_id, desistente, idade").order("formacao_id").order("formando_id")),
          sb.from("aca_config").select("*").eq("id", 1).maybeSingle(),
        ]);
        // preços das formações (script 22, só a direção): sem o script ou sem permissão, fica sem preços
        const pr = await sb.from("aca_precos").select("formacao_id, preco");
        return { formacoes, formandos, inscricoes, config: config.error ? null : config.data, precos: pr.error ? null : pr.data };
      },
      async preco(formacao_id, preco) {
        if (preco == null) { ok(await sb.from("aca_precos").delete().eq("formacao_id", formacao_id)); return null; }
        return ok(await sb.from("aca_precos").upsert({ formacao_id, preco, atualizado_em: new Date().toISOString() }).select().single());
      },
      async importar(p) { return ok(await sb.rpc("aca_importar", { p })); },
      async criarFormacao(f) { return ok(await sb.from("aca_formacoes").insert(f).select().single()); },
      async atualizarFormacao(id, campos) { return ok(await sb.from("aca_formacoes").update(campos).eq("id", id).select().single()); },
      async apagarFormacao(id) { ok(await sb.from("aca_formacoes").delete().eq("id", id)); },
      async criarFormando(f) { return ok(await sb.from("aca_formandos").insert(f).select().single()); },
      async atualizarFormando(id, campos) { return ok(await sb.from("aca_formandos").update(campos).eq("id", id).select().single()); },
      async apagarFormando(id) { ok(await sb.from("aca_formandos").delete().eq("id", id)); },
      async inscrever(formacao_id, formando_id) {
        return ok(await sb.from("aca_inscricoes").upsert({ formacao_id, formando_id }, { onConflict: "formacao_id,formando_id" }).select("formacao_id, formando_id, desistente").single());
      },
      async desinscrever(formacao_id, formando_id) { ok(await sb.from("aca_inscricoes").delete().eq("formacao_id", formacao_id).eq("formando_id", formando_id)); },
      async marcarDesistente(formacao_id, formando_id, desistente) {
        ok(await sb.from("aca_inscricoes").update({ desistente }).eq("formacao_id", formacao_id).eq("formando_id", formando_id));
      },
      async guardarConfig(campos) { return ok(await sb.from("aca_config").update(campos).eq("id", 1).select().single()); },
      // ligação à Secretaria Online: "agora" (o que mudou) ou "completa" (tudo); continua onde ficou se o tempo não chegar
      async sincronizar(acao, continuar_de) { return invocar("academy-sincronizar", { acao, continuar_de: continuar_de || undefined }); },
      subscrever(cb) {
        let canal = sb.channel("central26-aca");
        for (const t of ["aca_formacoes", "aca_formandos", "aca_inscricoes", "aca_config"]) canal = canal.on("postgres_changes", { event: "*", schema: "public", table: t }, (p) => cb(t, p.eventType, p.new, p.old));
        canal.subscribe();
        return () => sb.removeChannel(canal);
      },
    },
    // relatório mensal da direção (script 20 + função relatorio-mensal)
    relatorio: {
      async dados(mes) { return ok(await sb.rpc("relatorio_dados", { p_mes: mes })); },
      async enviar(mes, soParaMim) { return invocar("relatorio-mensal", { acao: "enviar", mes, so_para_mim: !!soParaMim }); },
    },
    // histórico e reciclagem (script 18)
    hist: {
      async de(tabela, id) {
        const { data, error } = await sb.from("historico").select("*").eq("tabela", tabela).eq("registo_id", String(id)).order("criado_em", { ascending: false }).limit(60);
        if (error) { if (/historico|PGRST205|does not exist/i.test(error.message)) throw new Error("FALTA_SCRIPT"); throw erroPt(error); }
        return data;
      },
      async reciclagem() {
        const desde = new Date(Date.now() - 30 * 864e5).toISOString();
        const { data, error } = await sb.from("historico").select("*").eq("acao", "apagado").is("recuperado_em", null).gte("criado_em", desde).order("criado_em", { ascending: false }).limit(300);
        if (error) { if (/historico|PGRST205|does not exist/i.test(error.message)) throw new Error("FALTA_SCRIPT"); throw erroPt(error); }
        return data;
      },
      async recuperar(id) { return ok(await sb.rpc("recuperar", { p_id: id })); },
    },
    coment: {
      async de(tabela, id) {
        const { data, error } = await sb.from("comentarios").select("*").eq("tabela", tabela).eq("registo_id", String(id)).order("criado_em");
        if (error) { if (/comentarios|PGRST205|does not exist/i.test(error.message)) throw new Error("FALTA_SCRIPT"); throw erroPt(error); }
        return data;
      },
      async criar(tabela, id, texto, mencoes) { return ok(await sb.from("comentarios").insert({ tabela, registo_id: String(id), texto, mencoes: mencoes || [] }).select().single()); },
      async apagar(id) { ok(await sb.from("comentarios").delete().eq("id", id)); },
      subscrever(cb) {
        const canal = sb.channel("central26-comentarios")
          .on("postgres_changes", { event: "*", schema: "public", table: "comentarios" }, (p) => cb(p.eventType, p.new, p.old))
          .subscribe();
        return () => sb.removeChannel(canal);
      },
    },
    async pesquisar(q) {
      const { data, error } = await sb.rpc("pesquisar", { p_q: q });
      if (error) { if (semFuncao(error)) return null; throw erroPt(error); }
      return data || [];
    },
    copias: {
      async listar() {
        const { data, error } = await sb.from("copias").select("*").order("criado_em", { ascending: false }).limit(20);
        if (error) { if (/copias|PGRST205|does not exist/i.test(error.message)) throw new Error("FALTA_SCRIPT"); throw erroPt(error); }
        return data;
      },
      async agora() { return invocar("copia-seguranca", { acao: "agora" }); },
      async descarregar(id) { return invocar("copia-seguranca", { acao: "link", id }); },
    },
  };
  // usado pela camada sem rede (offline.js) para detetar alterações de outras pessoas
  const extras = {
    async lerLinha(tabela, id) { return ok(await sb.from(tabela).select("*").eq("id", id).maybeSingle()); },
    async ultimaAlteracao(tabela, id) {
      const { data, error } = await sb.from("historico").select("autor_id, criado_em").eq("tabela", tabela).eq("registo_id", String(id)).order("criado_em", { ascending: false }).limit(1);
      return error ? null : data?.[0] || null;
    },
  };
  return envolverApi(objeto, extras);
}
