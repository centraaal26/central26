// Central 26 — Assistente de chamadas do Comercial.
// O telemóvel fica em alta-voz ao lado do computador (ou do tablet) com esta página aberta: o navegador transcreve a conversa
// (reconhecimento de voz em português de Portugal) e, a cada poucos segundos, a função «chamada-assistente» sugere o que dizer.
// No fim, a mesma função resume a chamada; o comercial confirma e o resumo fica no CRM (crm_chamadas + contacto).
// O áudio e a transcrição não são guardados. O cliente tem de ser avisado no início da chamada.
const SR = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const SINAIS = { objecao_preco: "Objeção: preço", objecao_stock: "Objeção: stock", objecao_tempo: "Objeção: tempo", interesse: "Interesse", pronto_a_comprar: "Pronto a comprar", sem_interesse: "Sem interesse", duvida: "Dúvida" };
const RESULTADOS = { venda: "Venda", encomenda_prometida: "Encomenda prometida", proposta: "Proposta", voltar_a_ligar: "Voltar a ligar", sem_interesse: "Sem interesse", outro: "Outro" };
const INTERESSE = { alto: "Alto", medio: "Médio", baixo: "Baixo" };
const mmss = (s) => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(Math.floor(s % 60)).padStart(2, "0");

export function criarChamadas(ctx) {
  const { S, api, esc, I, toast, falha, render, renderPainel, criarTarefa } = ctx;
  const T = (S.chamada = novo(null));
  function novo(cliente) {
    return { cliente, fase: "inicio", avisado: false, prep: null, aPreparar: false, final: [], interim: "", sugs: [], aSugerir: false, ultimoTam: 0,
      inicio: 0, notas: "", resumo: null, aResumir: false, aGuardar: false, erro: "", modo: "ouvir", tarefa: true, prox: "", dataProx: "" };
  }
  let rec = null, relogio = null, ritmo = null;
  const historico = {}; // cliente → chamadas guardadas
  const cliente = () => S.crm?.clientes?.[T.cliente] || null;
  const texto = () => T.final.join(" ").replace(/\s+/g, " ").trim();
  const suporta = () => !!SR;

  /* ---------------- ficha do cliente (CRM) ---------------- */
  function seccao(c) {
    if (!historico[c.id]) { historico[c.id] = { estado: "a-carregar", lista: [] }; api.chamadas.listar(c.id).then((l) => { historico[c.id] = { estado: "pronto", lista: l }; renderPainel(); }).catch((e) => { historico[c.id] = { estado: /crm_chamadas|PGRST205|does not exist/i.test(String(e?.message)) ? "falta" : "erro", lista: [] }; renderPainel(); }); }
    const hx = historico[c.id];
    if (hx.estado === "falta") return "";
    let h = '<section class="p-sec ch-sec"><h3>Chamadas <span class="mono">' + hx.lista.length + "</span></h3>" +
      '<div class="ch-topo"><p class="muted ch-ajuda">Põe o telemóvel em alta-voz ao lado do computador: a Central ouve, sugere o que dizer e no fim faz o resumo.</p><a class="btn pri ch-btn" href="#chamada-' + c.id + '">' + (I.tel || "") + "Assistente de chamada</a></div>";
    h += hx.lista.map((x) => {
      const r = x.resumo || {};
      return '<div class="ch-item"><div class="ch-item-top"><b>' + esc(RESULTADOS[r.resultado] || "Chamada") + "</b>" + (r.interesse ? '<span class="ch-int i-' + esc(r.interesse) + '">Interesse ' + esc((INTERESSE[r.interesse] || r.interesse).toLowerCase()) + "</span>" : "") +
        '<span class="muted">' + esc(new Date(x.criado_em).toLocaleDateString("pt-PT")) + (x.duracao_seg ? " · " + mmss(x.duracao_seg) : "") + " · " + esc(ctx.nomeDe(x.autor_id) || "—") + "</span></div>" +
        (r.resumo ? "<p>" + esc(r.resumo) + "</p>" : "") + (x.proximo_passo ? '<p class="muted">Próximo passo: ' + esc(x.proximo_passo) + (x.data_proximo ? " · " + esc(x.data_proximo.split("-").reverse().join("/")) : "") + "</p>" : "") + "</div>";
    }).join("");
    return h + "</section>";
  }

  /* ---------------- página da chamada ---------------- */
  function vista(id) {
    if (T.cliente !== id) { pararOuvir(); Object.assign(T, novo(id)); }
    const c = cliente();
    let h = '<div class="cab"><div><div class="eyebrow neutro"><a href="#cliente-' + esc(id) + '">Comercial</a></div><h1>Chamada' + (c ? " · " + esc(c.nome) : "") + '</h1><p class="sub-cab">' +
      (c ? esc([c.concelho, c.telefone].filter(Boolean).join(" · ")) : S.crm?.estado === "pronto" ? "Cliente não encontrado." : "A carregar o cliente…") + "</p></div></div>";
    if (!c) return h + (S.crm?.estado === "pronto" ? '<div class="vazio"><h3>Cliente não encontrado</h3><p><a href="#comercial-clientes">Voltar aos clientes</a></p></div>' : '<div class="esqueleto"><i style="width:50%"></i></div>');
    if (T.erro) h += '<div class="aviso erro">' + esc(T.erro) + "</div>";

    if (T.fase === "resumo") return h + vistaResumo(c);
    if (T.fase === "ouvir") return h + vistaOuvir();
    if (T.fase === "notas") return h + vistaNotas();

    // antes da chamada
    h += '<div class="ch-grelha"><section class="cartao-sec ch-prep"><h3>Antes de ligar</h3>';
    if (T.prep) {
      const p = T.prep;
      h += '<div class="ch-obj"><span>Objetivo</span><b>' + esc(p.objetivo || "") + '</b></div><div class="ch-abre"><span>Para começar</span><p>«' + esc(p.abertura || "") + "»</p></div>" +
        (p.perguntas?.length ? '<div class="ch-pergs"><span>Perguntas</span><ol>' + p.perguntas.map((q) => "<li>" + esc(q) + "</li>").join("") + "</ol></div>" : "") +
        (p.atencao ? '<div class="aviso">' + esc(p.atencao) + "</div>" : "");
    } else h += '<p class="muted">A Central lê a ficha, as compras e as chamadas anteriores e sugere o objetivo, a primeira frase e três perguntas.</p>' +
      '<button class="btn sec" data-acao="ch-preparar"' + (T.aPreparar ? " disabled" : "") + ">" + (T.aPreparar ? "A preparar…" : "Preparar a chamada") + "</button>";
    h += "</section>";
    h += '<section class="cartao-sec ch-comecar"><h3>Durante a chamada</h3><ol class="ch-passos"><li>Põe o telemóvel em <b>alta-voz</b> ao lado deste computador.</li><li>No início, avisa o cliente: <i>«Tenho um assistente a tomar notas desta chamada, pode ser?»</i></li><li>Carrega em <b>Começar a ouvir</b>.</li></ol>' +
      '<label class="chk-txt"><input type="checkbox" id="ch-avisado"' + (T.avisado ? " checked" : "") + "> O cliente foi avisado e aceitou</label>" +
      (suporta() ? "" : '<div class="aviso">Este navegador não transcreve voz. Usa o Chrome ou o Edge no computador. Também podes escrever notas e pedir o resumo no fim.</div>') +
      '<div class="acts"><button class="btn pri" data-acao="ch-ouvir"' + (!T.avisado || !suporta() ? " disabled" : "") + ">Começar a ouvir</button>" +
      '<button class="btn sec" data-acao="ch-notas">Só escrever notas</button></div>' +
      '<p class="nota-tab">O áudio não é gravado e a transcrição não é guardada: no fim fica só o resumo que confirmares. A transcrição é feita pelo serviço de voz do navegador.</p></section></div>';
    return h;
  }

  function vistaOuvir() {
    const ult = T.sugs[T.sugs.length - 1];
    return '<div class="ch-direto"><div class="ch-estado"><span class="ch-rec" aria-hidden="true"></span><b>A ouvir</b><span class="mono" id="ch-tempo">' + mmss((Date.now() - T.inicio) / 1000) + '</span>' +
      '<span class="acts"><button class="btn sec" data-acao="ch-sugerir"' + (T.aSugerir ? " disabled" : "") + '>Sugerir agora</button><button class="btn pri" data-acao="ch-terminar">Terminar chamada</button></span></div>' +
      '<section class="ch-sug" id="ch-sug" aria-live="polite">' + htmlSug(ult) + "</section>" +
      '<section class="cartao-sec ch-trans"><h3>Transcrição <small class="muted">automática, pode ter erros · não é guardada</small></h3><div id="ch-trans" class="ch-trans-txt">' + htmlTrans() + "</div></section>" +
      (T.sugs.length > 1 ? '<details class="ch-ant"><summary>Sugestões anteriores (' + (T.sugs.length - 1) + ")</summary>" + T.sugs.slice(0, -1).reverse().map((s) => "<p>«" + esc(s.dizer) + "»</p>").join("") + "</details>" : "") + "</div>";
  }
  function htmlSug(s) {
    if (!s) return '<span class="ch-sug-r">Diz agora</span><p class="ch-sug-v muted">' + (T.aSugerir ? "A pensar…" : "A primeira sugestão aparece depois de umas frases da conversa.") + "</p>";
    return '<span class="ch-sug-r">Diz agora' + (s.sinal && SINAIS[s.sinal] ? ' <em class="ch-sinal s-' + esc(s.sinal) + '">' + esc(SINAIS[s.sinal]) + "</em>" : "") + (T.aSugerir ? ' <small class="muted">a atualizar…</small>' : "") + "</span>" +
      '<p class="ch-sug-v">«' + esc(s.dizer || "") + "»</p>" + (s.porque ? '<p class="ch-sug-p">' + esc(s.porque) + "</p>" : "") + (s.nota ? '<p class="ch-sug-n">' + esc(s.nota) + "</p>" : "");
  }
  function htmlTrans() {
    const t = texto();
    if (!t && !T.interim) return '<span class="muted">À espera de voz… Confirma que o telemóvel está em alta-voz e perto do computador.</span>';
    return esc(t.length > 2500 ? "…" + t.slice(-2500) : t) + (T.interim ? ' <span class="muted">' + esc(T.interim) + "</span>" : "");
  }
  function vistaNotas() {
    return '<section class="cartao-sec ch-notas"><h3>Notas da chamada</h3><p class="muted">Escreve (ou dita com o teclado do telemóvel) o que se falou. No fim, a Central faz o resumo para a ficha.</p>' +
      '<label class="sr" for="ch-notas-txt">Notas</label><textarea id="ch-notas-txt" class="inp" rows="8" placeholder="Ex.: tem pouco stock de Clay; achou caro; quer saber do Dust; ligar outra vez na quinta">' + esc(T.notas) + "</textarea>" +
      '<div class="acts"><button class="btn pri" data-acao="ch-resumir"' + (T.aResumir ? " disabled" : "") + ">" + (T.aResumir ? "A resumir…" : "Fazer o resumo") + '</button><button class="btn sec" data-acao="ch-voltar">Voltar</button></div></section>';
  }
  function vistaResumo(c) {
    if (T.aResumir || !T.resumo) return '<section class="cartao-sec"><h3>A fazer o resumo…</h3><div class="esqueleto"><i style="width:70%"></i><i style="width:50%"></i></div></section>';
    const r = T.resumo, lista = (t, l) => (l?.length ? '<div class="ch-lista"><span>' + t + "</span><ul>" + l.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul></div>" : "");
    let h = '<section class="cartao-sec ch-res"><h3>Resumo da chamada' + (T.inicio ? ' <small class="muted">' + mmss(((T.fim || Date.now()) - T.inicio) / 1000) + "</small>" : "") + "</h3>" +
      '<div class="chips">' + (r.resultado ? "<span>" + esc(RESULTADOS[r.resultado] || r.resultado) + "</span>" : "") + (r.interesse ? '<span class="ch-int i-' + esc(r.interesse) + '">Interesse ' + esc((INTERESSE[r.interesse] || r.interesse).toLowerCase()) + "</span>" : "") +
      (r.produtos || []).map((p) => "<span>" + esc(p) + "</span>").join("") + "</div>" +
      "<p>" + esc(r.resumo || "") + "</p>" + lista("Objeções", r.objecoes) +
      '<div class="ch-duas">' + lista("Correu bem", r.correu_bem) + lista("Para a próxima", r.faltou) + "</div>" +
      '<div class="ch-prox"><label for="ch-prox">Próximo passo</label><input id="ch-prox" class="inp" value="' + esc(T.prox) + '">' +
      '<label for="ch-data">Data</label><input id="ch-data" class="inp" type="date" value="' + esc(T.dataProx || "") + '"></div>' +
      '<label class="chk-txt"><input type="checkbox" id="ch-tarefa"' + (T.tarefa ? " checked" : "") + "> Criar tarefa com o próximo passo</label>" +
      '<div class="acts"><button class="btn pri" data-acao="ch-guardar"' + (T.aGuardar ? " disabled" : "") + ">" + (T.aGuardar ? "A guardar…" : "Guardar no CRM") + '</button><button class="btn sec" data-acao="ch-descartar">Descartar</button></div>' +
      '<p class="nota-tab">«Correu bem» e «Para a próxima» servem para treinar, não para avaliar ninguém.</p></section>';
    return h;
  }

  /* ---------------- ouvir ---------------- */
  function ouvir() {
    if (!SR) return;
    T.fase = "ouvir"; T.inicio = Date.now(); T.erro = "";
    rec = new SR(); rec.lang = "pt-PT"; rec.continuous = true; rec.interimResults = true;
    rec.onresult = (ev) => {
      let interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) { const r = ev.results[i]; if (r.isFinal) { const t = r[0].transcript.trim(); if (t) T.final.push(t); } else interim += r[0].transcript; }
      T.interim = interim.trim(); const el = document.getElementById("ch-trans"); if (el) { el.innerHTML = htmlTrans(); el.scrollTop = el.scrollHeight; }
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") { T.erro = "O navegador não deixou usar o microfone. Carrega no cadeado ao lado do endereço e permite o microfone para esta página."; pararOuvir(); T.fase = "inicio"; render(); }
      else if (e.error === "audio-capture") { T.erro = "Não encontrei nenhum microfone neste computador."; pararOuvir(); T.fase = "inicio"; render(); }
      else if (e.error === "network" || e.error === "language-not-supported") falhas++;
    };
    // o navegador pára de ouvir sozinho de vez em quando: recomeça, mas desiste se falhar várias vezes seguidas
    let falhas = 0;
    rec.onresult = ((orig) => (ev) => { falhas = 0; orig(ev); })(rec.onresult);
    rec.onend = () => {
      if (T.fase !== "ouvir" || !rec) return;
      if (falhas >= 3) { T.erro = "O reconhecimento de voz deste navegador não está a responder. Confirma a ligação à internet e usa o Chrome ou o Edge; entretanto, podes escrever notas."; pararOuvir(); T.modo = "notas"; T.fase = "notas"; if (!T.notas) T.notas = texto(); render(); return; }
      setTimeout(() => { if (T.fase === "ouvir" && rec) try { rec.start(); } catch { /* volta a tentar no próximo ciclo */ } }, 250);
    };
    try { rec.start(); } catch (e) { T.erro = "Não foi possível começar a ouvir: " + (e?.message || e); T.fase = "inicio"; }
    relogio = setInterval(() => { const el = document.getElementById("ch-tempo"); if (el) el.textContent = mmss((Date.now() - T.inicio) / 1000); }, 1000);
    ritmo = setInterval(() => { if (texto().length - T.ultimoTam >= 60) sugerir(); }, 8000);
    render();
  }
  function pararOuvir() {
    clearInterval(relogio); clearInterval(ritmo); relogio = ritmo = null;
    if (rec) { const r = rec; rec = null; try { r.onend = null; r.stop(); } catch { /* */ } }
  }
  async function sugerir() {
    if (T.aSugerir || T.fase !== "ouvir") return;
    const t = texto(); if (t.length < 20) return;
    T.aSugerir = true; T.ultimoTam = t.length; pintarSug();
    try {
      const r = await api.chamadas.sugerir(T.cliente, t, T.sugs.map((s) => s.dizer));
      if (r?.sugestao?.dizer) T.sugs.push(r.sugestao);
    } catch (e) { if (T.fase === "ouvir") toast(e?.message || "A sugestão falhou", true); }
    T.aSugerir = false; pintarSug();
  }
  function pintarSug() {
    const el = document.getElementById("ch-sug"); if (el) el.innerHTML = htmlSug(T.sugs[T.sugs.length - 1]);
    const b = document.querySelector('[data-acao="ch-sugerir"]'); if (b) b.disabled = T.aSugerir;
  }
  async function resumir() {
    T.fim = T.fim || Date.now();
    T.aResumir = true; T.fase = "resumo"; T.erro = ""; render();
    try {
      const r = await api.chamadas.resumir(T.cliente, texto(), T.notas);
      T.resumo = r.resumo || {}; T.prox = T.resumo.proximo_passo || ""; T.dataProx = /^\d{4}-\d{2}-\d{2}$/.test(T.resumo.data_proximo || "") ? T.resumo.data_proximo : "";
    } catch (e) { T.erro = e?.message || String(e); T.fase = T.modo === "notas" ? "notas" : "notas"; if (!T.notas && texto()) T.notas = texto(); }
    T.aResumir = false; render();
  }
  async function guardar() {
    const c = cliente(); if (!c || !T.resumo) return;
    T.aGuardar = true; render();
    try {
      const dur = T.inicio ? Math.round(((T.fim || Date.now()) - T.inicio) / 1000) : null;
      const reg = await api.chamadas.guardar({ cliente_id: c.id, duracao_seg: dur, modo: T.modo, resumo: T.resumo, proximo_passo: T.prox || null, data_proximo: T.dataProx || null });
      const ct = await api.crm.contacto({ cliente_id: c.id, tipo: "chamada", texto: "Assistente de chamada: " + String(T.resumo.resumo || "").slice(0, 400), proximo_passo: T.prox || "", data_proximo: T.dataProx || null }).catch(() => null);
      if (ct?.id && Array.isArray(S.crm?.contactos) && !S.crm.contactos.some((x) => x.id === ct.id)) { S.crm.contactos.unshift(ct); S.crm.versao++; }
      if (c.etapa === "lead") api.crm.atualizar(c.id, { etapa: "contactado" }).catch(() => null);
      if (T.tarefa && T.prox) {
        const t = await criarTarefa({ titulo: T.prox + " · " + c.nome, marca: c.marca === "tech" ? "tech" : "twentysix", freq: "unica", prioridade: "media", prazo: T.dataProx || null,
          responsavel_id: c.responsavel_id || S.eu.id, departamento_id: "comercial", notas: "Depois da chamada de " + new Date().toLocaleDateString("pt-PT") + ":\n" + (T.resumo.resumo || "") + (c.telefone ? "\nTelefone: " + c.telefone : "") });
        if (t?.id) api.chamadas.ligarTarefa(reg.id, t.id).catch(() => null);
      }
      delete historico[c.id];
      toast(T.tarefa && T.prox ? "Chamada guardada e tarefa criada" : "Chamada guardada");
      Object.assign(T, novo(null)); location.hash = "#cliente-" + c.id;
    } catch (e) { T.aGuardar = false; falha(e); render(); }
  }

  /* ---------------- eventos ---------------- */
  function clique(acao, el) {
    switch (acao) {
      case "ch-preparar":
        T.aPreparar = true; render();
        api.chamadas.preparar(T.cliente).then((r) => { T.prep = r.preparacao; }).catch((e) => { T.erro = e?.message || String(e); }).finally(() => { T.aPreparar = false; render(); });
        return true;
      case "ch-ouvir": if (T.avisado) ouvir(); return true;
      case "ch-notas": T.modo = "notas"; T.fase = "notas"; render(); setTimeout(() => document.getElementById("ch-notas-txt")?.focus(), 30); return true;
      case "ch-voltar": T.fase = "inicio"; render(); return true;
      case "ch-sugerir": sugerir(); return true;
      case "ch-terminar": T.fim = Date.now(); pararOuvir(); if (texto().length < 30 && !T.notas) { T.modo = "notas"; T.fase = "notas"; T.erro = "Não se ouviu quase nada. Escreve umas notas para fazer o resumo."; render(); } else resumir(); return true;
      case "ch-resumir": T.notas = document.getElementById("ch-notas-txt")?.value || T.notas; resumir(); return true;
      case "ch-guardar": guardar(); return true;
      case "ch-descartar": { const id = T.cliente; Object.assign(T, novo(null)); location.hash = "#cliente-" + id; return true; }
    }
    return false;
  }
  function mudar(e) {
    const t = e.target;
    if (t.id === "ch-avisado") { T.avisado = t.checked; const b = document.querySelector('[data-acao="ch-ouvir"]'); if (b) b.disabled = !T.avisado || !suporta(); return true; }
    if (t.id === "ch-tarefa") { T.tarefa = t.checked; return true; }
    if (t.id === "ch-data") { T.dataProx = t.value; return true; }
    return false;
  }
  function escrever(e) {
    const t = e.target;
    if (t.id === "ch-notas-txt") { T.notas = t.value; return true; }
    if (t.id === "ch-prox") { T.prox = t.value; return true; }
    return false;
  }
  // ao sair da página a meio da chamada, deixa de ouvir
  function aoMudarRota(rota) { if (rota !== "chamada" && T.fase === "ouvir") { pararOuvir(); T.fase = "inicio"; } }
  function reiniciar() { pararOuvir(); Object.assign(T, novo(null)); for (const k of Object.keys(historico)) delete historico[k]; }
  return { vista, seccao, clique, mudar, escrever, aoMudarRota, reiniciar };
}
