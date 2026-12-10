// Central 26 — Eventos: bilhetes vendidos na loja online (ex.: The Real Cut) e entradas à porta.
// • Os bilhetes nascem das encomendas pagas no site (função «woo»): um código QR por bilhete, sem nomes nem contactos.
// • A direção vê as vendas por fase, envia aos clientes a nota com o link dos bilhetes e define o evento.
// • À porta, a direção e quem a direção escolher («porteiros») leem os QR com a câmara ou dão entrada pelo número da encomenda.
//   Cada bilhete só entra uma vez, mesmo com dois telemóveis a ler ao mesmo tempo (a base de dados decide).
import { eGestor } from "./dados.js";

const OK = '<svg class="i" viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg>';
const QR = '<svg class="i" viewBox="0 0 16 16"><path d="M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM9.5 9.5h1.5M12.5 9.5h1M9.5 12h1.5v1.5M13.5 12v1.5h-1"/></svg>';
const hora = (iso) => (iso ? new Date(iso).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" }) : "");
const diaHora = (iso) => (iso ? new Date(iso).toLocaleString("pt-PT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");
const norm = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const paraInput = (iso) => { if (!iso) return ""; const d = new Date(iso); const z = (n) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + "T" + z(d.getHours()) + ":" + z(d.getMinutes()); };

export function criarEventos(ctx) {
  const { S, api, esc, I, toast, falha, render, ativos, nomeDe } = ctx;
  const E = (S.eventos = { lista: null, aPreparar: false, atual: null, dados: null, estado: null, tab: "vendas", raw: {}, aberto: null, filtro: "", confirmar: false, aEnviar: false, aTestar: false, modo: null, editar: null, reemitir: null });
  const g = () => eGestor(S.eu);
  const visivel = () => !!S.eu && (g() || (E.lista || []).length > 0);
  const ev = () => (E.lista || []).find((x) => x.id === E.atual) || null;
  const val = (id, v) => esc(id in E.raw ? E.raw[id] : v ?? "");

  function preparar() {
    if (!S.eu || E.lista || E.aPreparar) return;
    E.aPreparar = true;
    api.eventos.listar().then((l) => { E.lista = l; E.aPreparar = false; if (!E.atual && l.length) E.atual = (l.find((x) => x.ativo) || l[0]).id; render(); }).catch(() => { E.aPreparar = false; E.lista = []; });
  }
  async function carregar() {
    if (!E.atual) return;
    if (g() && !E.modo) { E.modo = "a-ver"; api.eventos.modo().then((r) => { E.modo = r.email ? "email" : "site"; render(); }).catch(() => { E.modo = null; }); }
    E.estado = "a-carregar"; render();
    try { E.dados = await api.eventos.carregar(E.atual); E.estado = "pronto"; if (L.el) contador(); }
    catch (e) { E.estado = "erro"; E.erro = e.message; }
    render();
  }

  /* ================================ números ================================ */
  function contas() {
    const B = E.dados?.bilhetes || [];
    const validos = B.filter((b) => b.estado === "valido"), entraram = validos.filter((b) => b.entrada_em);
    const fases = new Map();
    for (const b of validos) { const f = fases.get(b.fase || "Bilhete") || { n: 0, e: 0 }; f.n++; if (b.entrada_em) f.e++; fases.set(b.fase || "Bilhete", f); }
    const P = E.dados?.pedidos || [];
    return { total: validos.length, entraram: entraram.length, cancelados: B.length - validos.length, fases, porEnviar: P.filter((p) => p.estado === "ativo" && !p.nota_enviada_em).length, pedidos: P.length };
  }

  /* ================================ vista ================================ */
  function vista() {
    preparar();
    let h = '<div class="cab"><div><div class="eyebrow neutro">TwentySix</div><h1>Eventos</h1><p class="sub-cab">Bilhetes vendidos na loja online e entradas à porta.</p></div>' +
      (ev() ? '<div class="acts"><button class="btn pri" data-acao="ev-ler">' + QR + "Ler bilhetes</button></div>" : "") + "</div>";
    if (!E.lista) return h + '<div class="esqueleto"><i style="width:60%"></i><i style="width:40%"></i></div>';
    if (!E.lista.length) return h + '<div class="vazio"><h3>Sem eventos</h3><p>' + (g() ? "Os eventos são criados na base de dados quando há bilhetes à venda no site." : "Ainda não foste escolhido para ler bilhetes em nenhum evento.") + "</p></div>";
    if (E.lista.length > 1) h += '<div class="barra"><div class="linha-form"><label for="ev-sel" class="muted">Evento</label><select id="ev-sel" class="sel">' + E.lista.map((x) => '<option value="' + x.id + '"' + (x.id === E.atual ? " selected" : "") + ">" + esc(x.nome) + "</option>").join("") + "</select></div></div>";
    const e = ev();
    if (!E.dados || E.dados.evento_id !== E.atual) { if (E.estado !== "a-carregar") carregar(); return h + '<div class="esqueleto"><i style="width:60%"></i><i style="width:40%"></i></div>'; }
    if (E.estado === "erro") return h + '<div class="aviso erro">' + esc(E.erro || "Não foi possível carregar.") + "</div>";
    const c = contas();
    h += '<p class="ev-info"><b>' + esc(e.nome) + "</b>" + (e.inicio ? " · " + esc(new Date(e.inicio).toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long", year: "numeric" })) + " · " + esc((e.inicio_texto || "Início").toLowerCase()) + " às " + esc(hora(e.inicio)) : (g() ? ' · <span class="muted">sem data definida</span>' : "")) + (e.local ? " · " + esc(e.local) : "") + "</p>";
    h += '<div class="resumo-crm ev-kpis"><div class="kpi"><span>Bilhetes vendidos</span><b>' + c.total + '</b></div><div class="kpi"><span>Já entraram</span><b>' + c.entraram + '</b></div><div class="kpi"><span>Por entrar</span><b>' + (c.total - c.entraram) + "</b></div>" +
      (c.cancelados ? '<div class="kpi"><span>Cancelados</span><b>' + c.cancelados + "</b></div>" : "") + "</div>";
    const tabs = [["vendas", "Bilhetes"], ...(g() ? [["definicoes", "Definições"]] : [])];
    h += '<div class="tabs" role="tablist">' + tabs.map(([k, r]) => '<button class="tab" role="tab" data-acao="ev-tab" data-tab="' + k + '" aria-selected="' + (E.tab === k) + '">' + r + "</button>").join("") + "</div>";
    return h + (E.tab === "definicoes" && g() ? vistaDefinicoes(e) : vistaVendas(c));
  }

  function vistaVendas(c) {
    let h = "";
    if (g()) {
      h += '<section class="cartao-sec"><h3>Bilhetes para os clientes</h3>';
      const proprio = E.modo === "email";
      const teste = proprio ? '<button class="btn sec" data-acao="ev-teste"' + (E.aTestar ? " disabled" : "") + ">" + (E.aTestar ? "A enviar…" : "Enviar um email de exemplo para mim") + "</button>" : "";
      const como = proprio ? "Cada cliente recebe um email da TwentySix com um QR por bilhete, o PDF dos bilhetes e o link para os abrir no telemóvel."
        : "Cada cliente recebe, pelo email do próprio site, o link da página com os QR dos bilhetes (que também dá para imprimir). Quando o serviço de email da Central estiver ligado, passa a receber um email da TwentySix com os QR e o PDF.";
      if (!c.porEnviar) h += '<p class="muted">Todos os clientes já receberam os bilhetes por email.' + (ev()?.enviar_auto ? " Os próximos seguem sozinhos." : "") + '</p><div class="acts">' + teste + "</div>";
      else if (!E.confirmar) h += "<p>" + (c.porEnviar === 1 ? "1 encomenda ainda não recebeu" : c.porEnviar + " encomendas ainda não receberam") + " os bilhetes. " + como + "</p>" +
        '<div class="acts"><button class="btn pri" data-acao="ev-enviar-pedir">Enviar aos clientes…</button>' + teste + "</div>";
      else h += '<div class="aviso">Vai sair ' + (proprio ? "um email da TwentySix" : "um email do site com o link dos bilhetes") + " para o cliente de cada uma destas " + c.porEnviar + " encomendas, para o endereço que está na encomenda. As encomendas só com bilhetes ficam concluídas no site. <b>Confirmas o envio?</b></div>" +
        '<div class="acts"><button class="btn pri" data-acao="ev-enviar"' + (E.aEnviar ? " disabled" : "") + ">" + OK + (E.aEnviar ? "A enviar…" : "Sim, enviar " + c.porEnviar) + '</button><button class="btn sec" data-acao="ev-enviar-nao">Cancelar</button></div>';
      h += "</section>";
    }
    // por fase
    h += '<section class="cartao-sec"><h3>Por fase</h3><div class="tabela-scroll"><table class="crm-tabela"><thead><tr><th>Fase</th><th class="n">Vendidos</th><th class="n">Entraram</th></tr></thead><tbody>' +
      [...c.fases.entries()].map(([f, x]) => "<tr><td>" + esc(f) + '</td><td class="n">' + x.n + '</td><td class="n">' + x.e + "</td></tr>").join("") +
      (c.fases.size ? "" : '<tr><td colspan="3" class="muted">Ainda sem bilhetes.</td></tr>') + "</tbody></table></div></section>";
    // encomendas
    const P = (E.dados.pedidos || []).slice().sort((a, b) => String(b.numero).localeCompare(String(a.numero), "pt", { numeric: true }));
    const f = E.filtro.trim().replace(/^#/, ""), fn = norm(f);
    const nomesDe = (pid) => E.dados.bilhetes.filter((b) => b.pedido_id === pid).map((b) => norm(b.titular || "")).join(" ");
    const L = f ? P.filter((p) => String(p.numero).includes(f) || (fn.length >= 2 && nomesDe(p.id).includes(fn))) : P;
    h += '<section class="cartao-sec"><h3>Encomendas <span class="mono muted">' + P.length + '</span></h3><label class="campo ev-proc"><span class="rot">Procurar pelo número da encomenda ou pelo nome</span><input id="ev-filtro" autocomplete="off" placeholder="Ex.: 10855 ou Silva" value="' + esc(E.filtro) + '"></label><div class="ev-lista">';
    h += L.map((p) => {
      const B = E.dados.bilhetes.filter((b) => b.pedido_id === p.id).sort((a, b) => a.n - b.n);
      const ent = B.filter((b) => b.entrada_em && b.estado === "valido").length, val = B.filter((b) => b.estado === "valido").length;
      const aberto = E.aberto === p.id;
      let x = '<div class="ev-ped' + (p.estado === "cancelado" ? " ev-canc" : "") + '"><button class="ev-ped-cab" data-acao="ev-abrir" data-id="' + p.id + '" aria-expanded="' + aberto + '"><b>#' + esc(p.numero) + '</b><span class="muted">' + B.length + (B.length === 1 ? " bilhete" : " bilhetes") + "</span>" +
        '<span class="ev-ent">' + (p.estado === "cancelado" ? '<span class="ev-chip chip-c">Cancelada</span>' : ent === val && val ? '<span class="ev-chip chip-ok">Entraram todos</span>' : ent ? ent + " de " + val + " entraram" : '<span class="muted">Por entrar</span>') + "</span>" +
        (g() ? '<span class="ev-nota muted">' + (p.nota_enviada_em ? "Email enviado " + esc(diaHora(p.nota_enviada_em)) : "Email por enviar") + "</span>" : "") + "</button>";
      if (aberto) {
        x += '<div class="ev-bils">' + B.map((b) => '<div class="ev-bil"><span>' + esc(b.fase || "Bilhete") + " · " + b.n + " de " + b.de + '<small class="ev-tit">' + (b.titular ? esc(b.titular) : "Sem nome") + "</small></span>" +
          (b.estado === "cancelado" ? '<span class="ev-chip chip-c">Cancelado</span>'
            : b.entrada_em ? '<span class="ev-chip chip-ok">Entrou às ' + esc(hora(b.entrada_em)) + (b.entrada_por ? " · " + esc(nomeDe(b.entrada_por) || "") : "") + "</span>" + (g() || b.entrada_por === S.eu.id ? ' <button class="lnk" data-acao="ev-anular" data-id="' + b.id + '">Anular entrada</button>' : "")
            : '<button class="btn sec" data-acao="ev-dar" data-id="' + b.id + '">' + OK + "Dar entrada</button>") +
          (g() && b.estado === "valido" ? ' <button class="lnk" data-acao="ev-nome" data-id="' + b.id + '">' + (b.titular ? "Corrigir o nome" : "Pôr o nome") + "</button>" +
            (b.entrada_em ? "" : ' <button class="lnk" data-acao="ev-reemitir" data-id="' + b.id + '">Trocar o código</button>') : "") +
          (E.editar === b.id ? '<form class="ev-nome-form" data-id="' + b.id + '"><input id="ev-nome-in" maxlength="80" placeholder="Nome e apelido" value="' + esc(b.titular || "") + '"><button class="btn pri">Guardar</button><button type="button" class="btn sec" data-acao="ev-nome-nao">Cancelar</button></form>' : "") +
          (E.reemitir === b.id ? '<div class="aviso ev-reem">O QR atual deste bilhete deixa de valer e é criado um código novo. Depois, envia outra vez o email ao cliente. <button class="btn pri" data-acao="ev-reemitir-sim" data-id="' + b.id + '">Trocar o código</button> <button class="btn sec" data-acao="ev-reemitir-nao">Cancelar</button></div>' : "") +
          "</div>").join("") +
          (g() && p.estado === "ativo" ? '<div class="acts"><button class="lnk" data-acao="ev-reenviar" data-id="' + p.id + '">' + (p.nota_enviada_em ? "Reenviar o email ao cliente" : "Enviar o email só a este cliente") + "</button></div>" : "") + "</div>";
      }
      return x + "</div>";
    }).join("") + (L.length ? "" : '<p class="muted">Nenhuma encomenda com esse número ou nome.</p>') + "</div></section>";
    return h;
  }

  function vistaDefinicoes(e) {
    const pessoas = ativos().filter((p) => p.id !== S.eu.id && !eGestor(p)).sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
    const port = new Set(E.raw["ev-port"] || e.porteiros || []);
    return '<section class="cartao-sec"><h3>Evento</h3><div class="campos-2">' +
      '<label class="campo"><span class="rot">Nome</span><input id="ev-nome" maxlength="120" value="' + val("ev-nome", e.nome) + '"></label>' +
      '<label class="campo"><span class="rot">Produtos do site que são bilhetes (o nome começa por)</span><input id="ev-prefixo" maxlength="120" value="' + val("ev-prefixo", e.prefixo) + '"></label>' +
      '<label class="campo"><span class="rot">Data e hora</span><input id="ev-inicio" type="datetime-local" value="' + val("ev-inicio", paraInput(e.inicio)) + '"></label>' +
      '<label class="campo"><span class="rot">O que acontece a essa hora</span><input id="ev-inicio-texto" maxlength="40" placeholder="Ex.: Abertura de portas" value="' + val("ev-inicio-texto", e.inicio_texto) + '"></label>' +
      '<label class="campo"><span class="rot">Local</span><input id="ev-local" maxlength="200" placeholder="Ex.: nome do espaço, cidade" value="' + val("ev-local", e.local) + '"></label>' +
      '<label class="campo"><span class="rot">Horário (opcional)</span><input id="ev-detalhe" maxlength="120" placeholder="Ex.: Evento das 10h às 17h" value="' + val("ev-detalhe", e.detalhe) + '"></label>' +
      '<label class="campo"><span class="rot">Imagem do email e da página (endereço)</span><input id="ev-imagem" maxlength="300" placeholder="https://… ou img/…" value="' + val("ev-imagem", e.imagem) + '"></label>' +
      '<label class="campo"><span class="rot">Cor de destaque</span><input id="ev-cor" type="color" value="' + esc(/^#[0-9a-fA-F]{6}$/.test(E.raw["ev-cor"] || e.cor || "") ? (E.raw["ev-cor"] || e.cor) : "#C8A46A") + '"></label></div>' +
      '<p class="nota-tab">A data, a hora e o local aparecem no email, no PDF e na página dos bilhetes.</p>' +
      '<label class="chk-txt"><input type="checkbox" id="ev-auto"' + (("ev-auto" in E.raw ? E.raw["ev-auto"] : e.enviar_auto) ? " checked" : "") + "> Enviar sozinho o email com os bilhetes a cada compra nova</label>" +
      '<label class="chk-txt"><input type="checkbox" id="ev-ativo"' + (("ev-ativo" in E.raw ? E.raw["ev-ativo"] : e.ativo) ? " checked" : "") + "> Evento ativo (as compras novas criam bilhetes)</label></section>" +
      '<section class="cartao-sec"><h3>Quem lê os bilhetes à porta</h3><p class="muted">A direção pode sempre. Escolhe quem mais pode ler os QR e dar entradas neste evento.</p><div class="ev-port">' +
      pessoas.map((p) => '<label class="chk-txt"><input type="checkbox" data-port="' + p.id + '"' + (port.has(p.id) ? " checked" : "") + "> " + esc(p.nome) + "</label>").join("") + "</div></section>" +
      '<div class="acts"><button class="btn pri" data-acao="ev-guardar">' + OK + "Guardar</button></div>";
  }

  /* ================================ leitor (fora do render: o vídeo não pode ser redesenhado) ================================ */
  const L = { el: null, stream: null, timer: null, det: null, ultimo: "", ultimoEm: 0, ocupado: false, canvas: null };
  function carregarJsQR() {
    if (window.jsQR) return Promise.resolve();
    return new Promise((ok, ko) => { const s = document.createElement("script"); s.src = "vendor/jsQR-1.4.0.min.js"; s.onload = ok; s.onerror = () => ko(new Error("Não foi possível carregar o leitor.")); document.head.appendChild(s); });
  }
  function resultado(tipo, titulo, linha, mudar) {
    const r = L.el?.querySelector(".evl-res"); if (!r) return;
    r.className = "evl-res evl-" + tipo; r.innerHTML = "<b>" + esc(titulo) + "</b>" + (linha ? "<span>" + esc(linha) + "</span>" : "") +
      (mudar ? '<button class="btn sec evl-mudar" data-evl="mudar" data-id="' + esc(mudar.id) + '">Passar a ler «' + esc(mudar.nome) + "»</button>" : "");
    try { navigator.vibrate?.(tipo === "ok" ? 80 : [60, 60, 60]); } catch { /* */ }
  }
  function contador() {
    const c = contas(), n = L.el?.querySelector(".evl-cont"); if (n) n.textContent = c.entraram + " de " + c.total + " entraram";
  }
  async function processar(texto) {
    const agora = Date.now();
    if (L.ocupado || (texto === L.ultimo && agora - L.ultimoEm < 4000)) return;
    L.ocupado = true; L.ultimo = texto; L.ultimoEm = agora;
    try {
      const r = await api.eventos.entrada(E.atual, texto);
      const quem = r.fase ? r.fase + " · bilhete " + r.n + " de " + r.de + " · encomenda #" + r.numero : "";
      const nome = r.titular ? r.titular : "Sem nome atribuído";
      if (r.resultado === "ok") { resultado("ok", nome, "Entrada válida · confirmar com o documento · " + quem); marcarLocal(r.id); }
      else if (r.resultado === "ja_entrou") resultado("ja", "Já entrou às " + hora(r.entrada_em), nome + " · " + quem + (r.entrada_por ? " · " + r.entrada_por : ""));
      else if (r.resultado === "cancelado") resultado("mau", "Bilhete cancelado", nome + " · " + quem);
      else if (r.resultado === "outro_evento") {
        const outro = (E.lista || []).find((x) => x.nome === r.evento && x.id !== E.atual);
        resultado("mau", "Bilhete de outro evento", "Este bilhete é de «" + (r.evento || "outro evento") + "». Estás a ler para «" + (ev()?.nome || "") + "».",
          outro ? { id: outro.id, nome: outro.nome } : null);
      }
      else {
        const lido = String(texto).trim().replace(/^.*[#/=]/, "");
        const exemplo = /EXEMPLO/i.test(lido);
        resultado("mau", exemplo ? "Bilhete de exemplo" : "Código não reconhecido",
          exemplo ? "Os QR do email de exemplo são fictícios e nunca dão entrada." : "Lido: " + (lido.length > 12 ? lido.slice(0, 10) + "…" : lido || "(vazio)") + " · não há nenhum bilhete com este código. Pode ser um código antigo que foi trocado.");
      }
    } catch (e) { resultado("mau", navigator.onLine ? "Não foi possível confirmar" : "Sem rede", e.message || "Tenta outra vez."); L.ultimo = ""; }
    finally { setTimeout(() => { L.ocupado = false; }, 1200); }
  }
  function marcarLocal(id) {
    const b = E.dados?.bilhetes?.find((x) => x.id === id);
    if (b) { b.entrada_em = new Date().toISOString(); b.entrada_por = S.eu.id; }
    contador();
  }
  async function ciclo() {
    const v = L.el?.querySelector("video");
    if (!v || !L.stream) return;
    try {
      if (v.readyState >= 2 && !L.ocupado) {
        let txt = "";
        if (L.det) { const r = await L.det.detect(v); txt = r[0]?.rawValue || ""; }
        else if (window.jsQR) {
          const w = v.videoWidth, h = v.videoHeight, k = Math.min(1, 640 / Math.max(w, h));
          const c = L.canvas || (L.canvas = document.createElement("canvas")); c.width = Math.round(w * k); c.height = Math.round(h * k);
          const cx = c.getContext("2d", { willReadFrequently: true }); cx.drawImage(v, 0, 0, c.width, c.height);
          const im = cx.getImageData(0, 0, c.width, c.height); const r = window.jsQR(im.data, c.width, c.height, { inversionAttempts: "dontInvert" }); txt = r?.data || "";
        }
        if (txt) processar(txt);
      }
    } catch { /* fotograma ilegível */ }
    L.timer = setTimeout(ciclo, 160);
  }
  async function abrirLeitor() {
    if (L.el) return;
    const el = document.createElement("div");
    el.className = "evl"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Ler bilhetes");
    el.innerHTML = '<div class="evl-topo"><div><b>' + esc(ev()?.nome || "Bilhetes") + '</b><span class="evl-cont"></span></div><button class="btn sec" data-evl="fechar">Fechar</button></div>' +
      '<div class="evl-video"><video playsinline muted autoplay></video><div class="evl-mira" aria-hidden="true"></div></div>' +
      '<div class="evl-res evl-espera"><b>Aponta a câmara ao código QR</b><span>A entrada fica registada logo que o código é lido.</span></div>' +
      '<form class="evl-man" data-evl="manual"><input name="cod" autocomplete="off" placeholder="Ou escreve o código do bilhete (C26-…)" aria-label="Código do bilhete"><button class="btn sec">Confirmar</button></form>';
    document.body.appendChild(el); L.el = el; contador();
    el.addEventListener("click", (e) => {
      if (e.target.closest('[data-evl="fechar"]')) fecharLeitor();
      const m = e.target.closest('[data-evl="mudar"]');
      if (m) {
        E.atual = m.dataset.id; E.dados = null; E.aberto = null; E.confirmar = false; L.ultimo = "";
        const t = L.el.querySelector(".evl-topo b"); if (t) t.textContent = ev()?.nome || "Bilhetes";
        resultado("espera", "Aponta a câmara ao código QR", "Agora estás a ler para «" + (ev()?.nome || "") + "».");
        render();
      }
    });
    el.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); const i = e.target.cod; const v = i.value.trim(); if (v) { L.ultimo = ""; processar(v); i.value = ""; } });
    document.addEventListener("keydown", teclaLeitor);
    try {
      if ("BarcodeDetector" in window) { try { const f = await window.BarcodeDetector.getSupportedFormats(); if (f.includes("qr_code")) L.det = new window.BarcodeDetector({ formats: ["qr_code"] }); } catch { L.det = null; } }
      if (!L.det) await carregarJsQR();
      L.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (!L.el) { L.stream.getTracks().forEach((t) => t.stop()); L.stream = null; return; }
      const v = el.querySelector("video"); v.srcObject = L.stream; await v.play().catch(() => {});
      ciclo();
    } catch (e) {
      const negado = /NotAllowed|Permission/i.test(e?.name || e?.message || "");
      resultado("mau", negado ? "Sem acesso à câmara" : "Câmara indisponível", negado ? "Autoriza a câmara para este site nas definições do navegador. Entretanto, escreve o código ou procura pelo número da encomenda." : (e.message || "Usa o campo em baixo para escrever o código."));
    }
  }
  function teclaLeitor(e) { if (e.key === "Escape") fecharLeitor(); }
  function fecharLeitor() {
    clearTimeout(L.timer); L.timer = null;
    L.stream?.getTracks().forEach((t) => t.stop()); L.stream = null;
    L.el?.remove(); L.el = null; L.det = null;
    document.removeEventListener("keydown", teclaLeitor);
    render();
  }

  /* ================================ ações ================================ */
  async function enviar(pedidos) {
    E.aEnviar = true; render();
    try {
      const r = await api.eventos.enviar(E.atual, pedidos);
      toast(r.enviados === 1 ? "Bilhetes enviados a 1 cliente." : "Bilhetes enviados a " + r.enviados + " clientes.");
      if (r.falhas?.length) falha(new Error("Não foi possível enviar: " + r.falhas.join("; ")));
      E.confirmar = false;
      await carregar();
    } catch (e) { falha(e); }
    finally { E.aEnviar = false; render(); }
  }
  function clique(acao, el) {
    switch (acao) {
      case "ev-tab": E.tab = el.dataset.tab; render(); return true;
      case "ev-ler": abrirLeitor(); return true;
      case "ev-abrir": E.aberto = E.aberto === el.dataset.id ? null : el.dataset.id; render(); return true;
      case "ev-enviar-pedir": E.confirmar = true; render(); return true;
      case "ev-enviar-nao": E.confirmar = false; render(); return true;
      case "ev-enviar": if (!E.aEnviar) enviar(null); return true;
      case "ev-reenviar": enviar([el.dataset.id]); return true;
      case "ev-teste":
        if (E.aTestar) return true;
        E.aTestar = true; render();
        api.eventos.teste(E.atual).then((r) => toast("Email de exemplo enviado para " + r.para + ".")).catch(falha).finally(() => { E.aTestar = false; render(); });
        return true;
      case "ev-dar": case "ev-anular": {
        const anular = acao === "ev-anular";
        el.disabled = true;
        api.eventos.entradaManual(el.dataset.id, anular).then((r) => {
          if (r.resultado === "ok") toast("Entrada registada.");
          else if (r.resultado === "anulada") toast("Entrada anulada.");
          else if (r.resultado === "ja_entrou") toast("Este bilhete já tinha entrado às " + hora(r.entrada_em) + ".");
          else toast("Este bilhete está cancelado.");
          return carregar();
        }).catch((e) => { el.disabled = false; falha(e); });
        return true;
      }
      case "ev-nome": E.editar = el.dataset.id; E.reemitir = null; render(); setTimeout(() => document.getElementById("ev-nome-in")?.focus(), 30); return true;
      case "ev-nome-nao": E.editar = null; render(); return true;
      case "ev-reemitir": E.reemitir = el.dataset.id; E.editar = null; render(); return true;
      case "ev-reemitir-nao": E.reemitir = null; render(); return true;
      case "ev-reemitir-sim":
        el.disabled = true;
        api.eventos.gerir(el.dataset.id, "reemitir").then(() => { E.reemitir = null; toast("Código trocado. O QR antigo já não dá entrada; envia outra vez o email ao cliente."); return carregar(); }).catch((e) => { el.disabled = false; falha(e); });
        return true;
      case "ev-guardar": {
        const e = ev(); if (!e) return true;
        const nome = (document.getElementById("ev-nome")?.value || "").trim(), prefixo = (document.getElementById("ev-prefixo")?.value || "").trim();
        if (nome.length < 2 || prefixo.length < 3) { toast("Escreve o nome do evento e o início do nome dos produtos."); return true; }
        const ini = document.getElementById("ev-inicio")?.value || "";
        const campos = { nome, prefixo, local: (document.getElementById("ev-local")?.value || "").trim(), inicio: ini ? new Date(ini).toISOString() : null,
          inicio_texto: (document.getElementById("ev-inicio-texto")?.value || "").trim() || "Início",
          detalhe: (document.getElementById("ev-detalhe")?.value || "").trim(), imagem: (document.getElementById("ev-imagem")?.value || "").trim(),
          cor: (document.getElementById("ev-cor")?.value || "#C8A46A").toUpperCase(),
          enviar_auto: !!document.getElementById("ev-auto")?.checked, ativo: !!document.getElementById("ev-ativo")?.checked,
          porteiros: [...document.querySelectorAll("[data-port]")].filter((x) => x.checked).map((x) => x.dataset.port) };
        api.eventos.guardar(e.id, campos).then((n) => { Object.assign(e, n); E.raw = {}; toast("Evento guardado."); render(); }).catch(falha);
        return true;
      }
    }
    return false;
  }
  function mudar(e) {
    const t = e.target;
    if (t.id === "ev-sel") { E.atual = t.value; E.dados = null; E.aberto = null; E.confirmar = false; render(); return true; }
    if (t.dataset?.port) { E.raw["ev-port"] = [...document.querySelectorAll("[data-port]")].filter((x) => x.checked).map((x) => x.dataset.port); return true; }
    if (t.id === "ev-auto" || t.id === "ev-ativo") { E.raw[t.id] = t.checked; return true; }
    if (t.id === "ev-inicio" || t.id === "ev-cor") { E.raw[t.id] = t.value; return true; }
    return false;
  }
  function escrever(e) {
    const t = e.target;
    if (t.id === "ev-filtro") { E.filtro = t.value; setTimeout(() => { render(); const i = document.getElementById("ev-filtro"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }); return true; }
    if (["ev-nome", "ev-prefixo", "ev-local", "ev-inicio-texto", "ev-detalhe", "ev-imagem"].includes(t.id)) { E.raw[t.id] = t.value; return true; }
    return false;
  }
  async function submeter(f) {
    if (!f.classList?.contains("ev-nome-form")) return false;
    const nome = (f.querySelector("input")?.value || "").trim();
    try { await api.eventos.gerir(f.dataset.id, "nome", nome); E.editar = null; toast(nome ? "Nome guardado." : "Nome apagado."); await carregar(); }
    catch (e) { falha(e); }
    return true;
  }
  function reiniciar() { if (L.el) fecharLeitor(); Object.assign(E, { lista: null, aPreparar: false, atual: null, dados: null, estado: null, tab: "vendas", raw: {}, aberto: null, filtro: "", confirmar: false, aEnviar: false, aTestar: false, modo: null }); }
  return { vista, visivel, clique, mudar, escrever, submeter, reiniciar, preparar };
}
