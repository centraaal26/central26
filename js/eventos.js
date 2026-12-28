// Central 26 — Eventos: bilhetes vendidos na loja online (ex.: The Real Cut) e entradas à porta.
// • Os bilhetes nascem das encomendas pagas no site (função «woo»): um código QR por bilhete, sem nomes nem contactos.
// • A direção vê as vendas por fase, envia aos clientes a nota com o link dos bilhetes e define o evento.
// • À porta, a direção e quem a direção escolher («porteiros») leem os QR com a câmara ou dão entrada pelo número da encomenda.
//   Cada bilhete só entra uma vez, mesmo com dois telemóveis a ler ao mesmo tempo (a base de dados decide).
import { eGestor } from "./dados.js";
import { PAGINA_BILHETES } from "./config.js";

const OK = '<svg class="i" viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg>';
const QR = '<svg class="i" viewBox="0 0 16 16"><path d="M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM9.5 9.5h1.5M12.5 9.5h1M9.5 12h1.5v1.5M13.5 12v1.5h-1"/></svg>';
const hora = (iso) => (iso ? new Date(iso).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" }) : "");
const diaHora = (iso) => (iso ? new Date(iso).toLocaleString("pt-PT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");
const norm = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const eur = (v) => (Number(v) || 0).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
const ORIGEM = { site: "Site", convite: "Convites", porta: "À porta" };
const PAGAMENTOS = [["dinheiro", "Dinheiro"], ["mbway", "MB WAY"], ["cartao", "Cartão (TPA)"], ["transferencia", "Transferência"]];
const linkBilhetes = (token) => (PAGINA_BILHETES || location.origin + location.pathname.replace(/[^/]*$/, "") + "bilhete.html") + "#" + token;
let qrLib = null;
const carregarQrLib = () => qrLib || (qrLib = new Promise((ok, ko) => { if (window.qrcode) return ok(); const s = document.createElement("script"); s.src = "vendor/qrcode-generator-1.4.4.min.js"; s.onload = ok; s.onerror = () => { qrLib = null; ko(new Error("Não foi possível gerar o QR.")); }; document.head.appendChild(s); }));
// QR desenhado como nos bilhetes: módulos redondos e olhos arredondados
const rr = (x, y, w, h, r) => "M" + (x + r) + " " + y + "h" + (w - 2 * r) + "a" + r + " " + r + " 0 0 1 " + r + " " + r + "v" + (h - 2 * r) + "a" + r + " " + r + " 0 0 1 " + -r + " " + r +
  "h" + (2 * r - w) + "a" + r + " " + r + " 0 0 1 " + -r + " " + -r + "v" + (2 * r - h) + "a" + r + " " + r + " 0 0 1 " + r + " " + -r + "z";
function qrSvg(texto) {
  if (!window.qrcode) return "";
  const q = window.qrcode(0, "Q"); q.addData(texto); q.make();
  const n = q.getModuleCount(), m = 2, olhos = [[0, 0], [n - 7, 0], [0, n - 7]];
  const emOlho = (x, y) => olhos.some(([ox, oy]) => x >= ox && x < ox + 7 && y >= oy && y < oy + 7);
  let d = "", o = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x) && !emOlho(x, y)) d += rr(x + m + 0.05, y + m + 0.05, 0.9, 0.9, 0.4);
  for (const [ox, oy] of olhos) o += rr(ox + m, oy + m, 7, 7, 2.1) + rr(ox + m + 1, oy + m + 1, 5, 5, 1.3) + rr(ox + m + 2, oy + m + 2, 3, 3, 0.85);
  return '<svg class="ev-qr" viewBox="0 0 ' + (n + 2 * m) + " " + (n + 2 * m) + '" role="img" aria-label="Código QR com o link dos bilhetes"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#000"/><path fill-rule="evenodd" d="' + o + '" fill="#000"/></svg>';
}
// o que se lê ou escreve à porta → código guardado (igual a ev_codigo_lido na base de dados)
const codigoLido = (t) => { const x = String(t || "").trim().replace(/^.*[#/=]/, "").replace(/^C26-/i, ""), y = x.replace(/[\s-]/g, ""); return y.length <= 10 ? y.toUpperCase() : x; };
const paraInput = (iso) => { if (!iso) return ""; const d = new Date(iso); const z = (n) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + "T" + z(d.getHours()) + ":" + z(d.getMinutes()); };

export function criarEventos(ctx) {
  const { S, api, esc, I, toast, falha, render, ativos, nomeDe } = ctx;
  const E = (S.eventos = { lista: null, aPreparar: false, atual: null, dados: null, estado: null, tab: "vendas", raw: {}, aberto: null, filtro: "", confirmar: false, aEnviar: false, aTestar: false, modo: null, editar: null, reemitir: null,
    form: null, aGravar: false, res: null, vendas: null, inq: null, sub: null, subEv: null, tTempo: null, tipoTeste: "bilhetes" });
  const g = () => eGestor(S.eu);
  const visivel = () => !!S.eu && (g() || (E.lista || []).length > 0);
  const ev = () => (E.lista || []).find((x) => x.id === E.atual) || null;
  const val = (id, v) => esc(id in E.raw ? E.raw[id] : v ?? "");

  function preparar() {
    if (!S.eu || E.lista || E.aPreparar) return;
    E.aPreparar = true;
    api.eventos.listar().then((l) => { E.lista = l; E.aPreparar = false; if (!E.atual && l.length) E.atual = (l.find((x) => x.ativo) || l[0]).id; render(); }).catch(() => { E.aPreparar = false; E.lista = []; });
  }
  async function carregar(silencioso) {
    if (!E.atual) return;
    if (g() && !E.modo) { E.modo = "a-ver"; api.eventos.modo().then((r) => { E.modo = r.email ? "email" : "site"; render(); }).catch(() => { E.modo = null; }); }
    if (!silencioso) { E.estado = "a-carregar"; render(); }
    try {
      E.dados = await api.eventos.carregar(E.atual); E.estado = "pronto"; if (L.el) contador();
      if (g() && (E.tab === "receitas" || E.vendas)) api.eventos.vendas(E.atual).then((v) => { E.vendas = v; render(); }).catch(() => {});
      subscrever();
    }
    catch (e) { if (!silencioso) { E.estado = "erro"; E.erro = e.message; } }
    render();
  }
  // tempo real: cada entrada ou anulação (de qualquer telemóvel) atualiza esta vista e o contador do leitor
  function subscrever() {
    if (E.subEv === E.atual) return;
    E.sub?.(); E.subEv = E.atual;
    E.sub = api.eventos.subscrever(E.atual, () => { clearTimeout(E.tTempo); E.tTempo = setTimeout(() => { if (S.rota === "eventos" || L.el) carregar(true); }, 700); });
  }

  /* ================================ números ================================ */
  function contas() {
    const B = E.dados?.bilhetes || [];
    const validos = B.filter((b) => b.estado === "valido"), entraram = validos.filter((b) => b.entrada_em);
    const fases = new Map();
    for (const b of validos) { const f = fases.get(b.fase || "Bilhete") || { n: 0, e: 0 }; f.n++; if (b.entrada_em) f.e++; fases.set(b.fase || "Bilhete", f); }
    const P = E.dados?.pedidos || [];
    return { total: validos.length, entraram: entraram.length, cancelados: B.length - validos.length, fases, porEnviar: P.filter((p) => p.estado === "ativo" && !p.nota_enviada_em && (p.origem || "site") === "site" && Number(p.woo_id) > 0).length, pedidos: P.length };
  }

  /* ================================ vista ================================ */
  function vista() {
    preparar();
    let h = '<div class="cab"><div><div class="eyebrow neutro">TwentySix</div><h1>Eventos</h1><p class="sub-cab">Bilhetes vendidos na loja online e entradas à porta.</p></div>' +
      (ev() ? '<div class="acts"><button class="btn pri" data-acao="ev-ler">' + QR + "Ler bilhetes</button>" +
        '<button class="btn sec" data-acao="ev-form" data-f="porta">' + I.plus + "Venda à porta</button>" +
        (g() ? '<button class="btn sec" data-acao="ev-form" data-f="convite">' + I.plus + "Convidar</button>" : "") + "</div>" : "") + "</div>";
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
    const tabs = [["vendas", "Bilhetes"], ["aovivo", "Ao vivo"], ...(g() ? [["receitas", "Vendas"], ["sorteio", "Sorteio"], ["inquerito", "Inquérito"], ["definicoes", "Definições"]] : [])];
    h += '<div class="tabs" role="tablist">' + tabs.map(([k, r]) => '<button class="tab" role="tab" data-acao="ev-tab" data-tab="' + k + '" aria-selected="' + (E.tab === k) + '">' + r + "</button>").join("") + "</div>";
    h += vistaForm(e);
    return h + (E.tab === "definicoes" && g() ? vistaDefinicoes(e) : E.tab === "aovivo" ? vistaAoVivo(c) : E.tab === "receitas" && g() ? vistaReceitas(c)
      : E.tab === "inquerito" && g() ? vistaInquerito(e) : E.tab === "sorteio" && g() ? vistaSorteio(e) : vistaVendas(c));
  }

  function vistaVendas(c) {
    let h = "";
    if (g()) {
      h += '<section class="cartao-sec"><h3>Bilhetes para os clientes</h3>';
      const proprio = E.modo === "email";
      const teste = proprio ? '<span class="ev-teste"><select id="ev-tipo-teste" class="sel" aria-label="Que email de exemplo">' + [["bilhetes", "Bilhetes"], ["lembrete", "Lembrete da véspera"], ["convite", "Convite"], ["inquerito", "Inquérito"]].map(([k, v]) => '<option value="' + k + '"' + (E.tipoTeste === k ? " selected" : "") + ">" + v + "</option>").join("") + "</select>" +
        '<button class="btn sec" data-acao="ev-teste"' + (E.aTestar ? " disabled" : "") + ">" + (E.aTestar ? "A enviar…" : "Enviar o exemplo para mim") + "</button></span>" : "";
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
      let x = '<div class="ev-ped' + (p.estado === "cancelado" ? " ev-canc" : "") + '"><button class="ev-ped-cab" data-acao="ev-abrir" data-id="' + p.id + '" aria-expanded="' + aberto + '"><b>' + (Number(p.woo_id) > 0 ? "#" : "") + esc(p.numero) + '</b><span class="muted">' + B.length + (B.length === 1 ? " bilhete" : " bilhetes") + "</span>" +
        '<span class="ev-ent">' + (p.estado === "cancelado" ? '<span class="ev-chip chip-c">Cancelada</span>' : ent === val && val ? '<span class="ev-chip chip-ok">Entraram todos</span>' : ent ? ent + " de " + val + " entraram" : '<span class="muted">Por entrar</span>') + "</span>" +
        (g() ? '<span class="ev-nota muted">' + (p.origem === "porta" ? "Venda à porta " + esc(diaHora(p.vendido_em)) : p.origem === "convite" ? (p.nota_enviada_em ? "Convite enviado " + esc(diaHora(p.nota_enviada_em)) : "Convite") : p.nota_enviada_em ? "Email enviado " + esc(diaHora(p.nota_enviada_em)) : "Email por enviar") + "</span>" : "") + "</button>";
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
          (g() && p.estado === "ativo" && (p.origem || "site") === "site" && Number(p.woo_id) > 0 ? '<div class="acts"><button class="lnk" data-acao="ev-reenviar" data-id="' + p.id + '">' + (p.nota_enviada_em ? "Reenviar o email ao cliente" : "Enviar o email só a este cliente") + "</button></div>" : "") + "</div>";
      }
      return x + "</div>";
    }).join("") + (L.length ? "" : '<p class="muted">Nenhuma encomenda com esse número ou nome.</p>') + "</div></section>";
    return h;
  }

  /* ================================ convites e venda à porta ================================ */
  function vistaForm(e) {
    if (E.res) {
      const r = E.res, link = linkBilhetes(r.token);
      if (!window.qrcode) carregarQrLib().then(render).catch(() => {});
      return '<section class="cartao-sec ev-res"><h3>' + (r.tipo === "convite" ? "Convite " + esc(r.numero) + " criado" : "Venda " + esc(r.numero) + " registada") + "</h3>" +
        '<div class="ev-res-g"><div class="ev-res-qr">' + qrSvg(link) + "</div><div>" +
        "<p>" + (r.tipo === "convite" ? "Envia o convite por email ou partilha o link. Quem o abrir vê os bilhetes com o QR de entrada."
          : "O cliente pode ler este QR com a câmara do telemóvel para guardar os bilhetes." + (r.entrou ? " A entrada já ficou registada." : "") + (r.fatura ? " A tarefa de faturar foi criada para quem fatura." : "")) + "</p>" +
        '<div class="ev-link"><input id="ev-link" readonly value="' + esc(link) + '" aria-label="Link dos bilhetes"><button class="btn sec" data-acao="ev-copiar">Copiar o link</button></div>' +
        (r.tipo === "convite" && E.modo === "email" ? '<form class="ev-f-email form" data-pedido="' + esc(r.pedido_id) + '"><label class="campo"><span class="rot">Enviar o convite por email para</span><input id="ev-conv-email" type="email" autocomplete="off" placeholder="nome@exemplo.pt" required></label>' +
          '<label class="campo"><span class="rot">Nome para o cumprimento (opcional)</span><input id="ev-conv-nome" maxlength="60" placeholder="Ex.: Ana"></label><div class="acts"><button class="btn pri"' + (E.aGravar ? " disabled" : "") + ">" + (E.aGravar ? "A enviar…" : "Enviar convite") + "</button></div></form>" : "") +
        '<p class="nota-tab">O email não fica guardado na Central.</p><div class="acts"><button class="btn sec" data-acao="ev-res-fechar">Fechar</button></div></div></div></section>';
    }
    if (E.form === "convite" && g()) return '<section class="cartao-sec"><h3>Convidar</h3><p class="muted">Bilhetes sem custo para convidados, staff e parceiros. Cada nome fica com um bilhete pessoal, como os do site.</p>' +
      '<form class="form ev-f-convite"><div class="campos-2"><label class="campo"><span class="rot">Tipo de bilhete</span><input id="ev-conv-fase" maxlength="60" value="Convite"></label></div>' +
      '<label class="campo"><span class="rot">Nomes (um por linha, até 20)</span><textarea id="ev-conv-nomes" rows="4" placeholder="Nome e apelido" required></textarea></label>' +
      '<div class="acts"><button class="btn pri"' + (E.aGravar ? " disabled" : "") + ">" + OK + (E.aGravar ? "A criar…" : "Criar convites") + '</button><button type="button" class="btn sec" data-acao="ev-form-fechar">Cancelar</button></div></form></section>';
    if (E.form === "porta") return '<section class="cartao-sec"><h3>Venda à porta</h3><p class="muted">Regista bilhetes vendidos no próprio dia. Fica a tarefa de faturar para quem fatura, com o valor e a forma de pagamento.</p>' +
      '<form class="form ev-f-porta"><div class="campos-2">' +
      '<label class="campo"><span class="rot">Tipo de bilhete</span><input id="ev-p-fase" maxlength="60" value="Bilhete à porta"></label>' +
      '<label class="campo"><span class="rot">Quantidade</span><input id="ev-p-qtd" type="number" inputmode="numeric" min="1" max="20" step="1" value="1" required></label>' +
      '<label class="campo"><span class="rot">Valor total recebido (€)</span><input id="ev-p-valor" type="number" inputmode="decimal" min="0" max="10000" step="0.01" placeholder="0,00" required></label>' +
      '<label class="campo"><span class="rot">Pagamento</span><select id="ev-p-pag" required><option value="">Escolher…</option>' + PAGAMENTOS.map(([k, v]) => '<option value="' + k + '">' + v + "</option>").join("") + "</select></label></div>" +
      '<label class="campo"><span class="rot">Nomes (opcional, um por linha)</span><textarea id="ev-p-nomes" rows="2" placeholder="Nome e apelido"></textarea></label>' +
      '<label class="chk-txt"><input type="checkbox" id="ev-p-entrar" checked> Dar entrada já (a pessoa entra agora)</label>' +
      '<div class="acts"><button class="btn pri"' + (E.aGravar ? " disabled" : "") + ">" + OK + (E.aGravar ? "A registar…" : "Registar venda") + '</button><button type="button" class="btn sec" data-acao="ev-form-fechar">Cancelar</button></div></form></section>';
    return "";
  }

  /* ================================ gráficos ================================ */
  function barrasV(pares, rotulo) {
    if (!pares.length) return '<p class="muted">Ainda sem dados.</p>';
    const max = Math.max(...pares.map((x) => x[1]), 1), W = 640, H = 200, pe = 26, topo = 20, larg = (W - 8) / pares.length, bw = Math.min(40, larg * 0.62);
    const y = (v) => H - pe - (v / max) * (H - pe - topo);
    let s = '<div class="grafico"><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(rotulo) + '">';
    s += '<line x1="0" x2="' + W + '" y1="' + (H - pe) + '" y2="' + (H - pe) + '" class="g-base"/>';
    const passo = Math.ceil(pares.length / 12);
    pares.forEach(([r, v, t], i) => {
      const cx = 4 + larg * i + larg / 2, yy = y(v), alt = Math.max(1, H - pe - yy), rr = Math.min(4, alt / 2, bw / 2);
      s += '<g class="g-barra"><title>' + esc(t || r + ": " + v) + "</title>" +
        '<rect x="' + (cx - larg / 2) + '" y="' + topo + '" width="' + larg + '" height="' + (H - pe - topo) + '" class="g-alvo"/>' +
        (v > 0 ? '<path d="M' + (cx - bw / 2) + "," + (H - pe) + " V" + (yy + rr) + " Q" + (cx - bw / 2) + "," + yy + " " + (cx - bw / 2 + rr) + "," + yy + " H" + (cx + bw / 2 - rr) + " Q" + (cx + bw / 2) + "," + yy + " " + (cx + bw / 2) + "," + (yy + rr) + " V" + (H - pe) + ' Z" class="g-marca" style="--i:' + i + '"/>' +
          '<text x="' + cx + '" y="' + (yy - 6) + '" class="g-valor" text-anchor="middle">' + v + "</text>" : "") +
        (i % passo === 0 || i === pares.length - 1 ? '<text x="' + cx + '" y="' + (H - pe + 18) + '" class="g-eixo" text-anchor="middle">' + esc(r) + "</text>" : "") + "</g>";
    });
    return s + "</svg></div>";
  }
  function barrasH(pares, fmt) {
    const max = Math.max(...pares.map((x) => x[1]), 1);
    return '<div class="barras-h">' + pares.map(([r, v, extra]) => '<div class="bh"><span class="bh-r">' + esc(r) + '</span><span class="bh-v">' + esc(fmt ? fmt(v) : String(v)) + (extra ? " <small>" + esc(extra) + "</small>" : "") +
      '</span><div class="barra-p"><i style="width:' + Math.max(1, (v / max) * 100) + '%"></i></div></div>').join("") + "</div>";
  }

  /* ================================ ao vivo ================================ */
  function vistaAoVivo(c) {
    const B = (E.dados?.bilhetes || []).filter((b) => b.estado === "valido"), dentro = B.filter((b) => b.entrada_em);
    const agora = Date.now(), meiaHora = dentro.filter((b) => agora - new Date(b.entrada_em).getTime() < 30 * 6e4).length;
    const pct = c.total ? Math.round((c.entraram / c.total) * 100) : 0;
    let h = '<div class="resumo-crm ev-kpis"><div class="kpi"><span>Entraram</span><b>' + c.entraram + ' <small class="muted">de ' + c.total + "</small></b></div>" +
      '<div class="kpi"><span>Na última meia hora</span><b>' + meiaHora + '</b></div><div class="kpi"><span>Ainda por entrar</span><b>' + (c.total - c.entraram) + "</b></div></div>" +
      '<div class="ev-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="Percentagem de entradas"><i style="width:' + pct + '%"></i><span>' + pct + "%</span></div>" +
      '<p class="nota-tab">Atualiza sozinho sempre que alguém dá uma entrada, em qualquer telemóvel.</p>';
    // por hora (hora de Lisboa no telemóvel)
    const horas = new Map();
    for (const b of dentro) { const d = new Date(b.entrada_em), k = d.toISOString().slice(0, 13); horas.set(k, (horas.get(k) || 0) + 1); }
    const ks = [...horas.keys()].sort();
    const pares = [];
    if (ks.length) { for (let t = new Date(ks[0] + ":00:00Z").getTime(), fim = new Date(ks[ks.length - 1] + ":00:00Z").getTime(); t <= fim && pares.length < 48; t += 36e5) { const k = new Date(t).toISOString().slice(0, 13), hh = new Date(t).toLocaleTimeString("pt-PT", { hour: "2-digit" }).replace(/\D.*$/, "") + "h"; pares.push([hh, horas.get(k) || 0, hh + ": " + (horas.get(k) || 0) + " entradas"]); } }
    h += '<section class="cartao-sec"><h3>Entradas por hora</h3>' + barrasV(pares, "Entradas por hora") + "</section>";
    h += '<section class="cartao-sec"><h3>Por fase</h3>' + barrasH([...c.fases.entries()].map(([f, x]) => [f, x.e, "de " + x.n]), null) + "</section>";
    const ult = dentro.slice().sort((a, b) => String(b.entrada_em).localeCompare(String(a.entrada_em))).slice(0, 12);
    const MODO = { porta: "venda à porta", sem_rede: "sem rede", manual: "manual" };
    h += '<section class="cartao-sec"><h3>Últimas entradas</h3>' + (ult.length ? '<ul class="ev-ult">' + ult.map((b) => "<li><b class=\"mono\">" + esc(hora(b.entrada_em)) + "</b><span>" + esc(b.titular || "Sem nome") +
      ' <small class="muted">' + esc(b.fase || "") + (b.entrada_por ? " · " + esc(nomeDe(b.entrada_por) || "") : "") + (MODO[b.entrada_modo] ? " · " + MODO[b.entrada_modo] : "") + "</small></span></li>").join("") + "</ul>" : '<p class="muted">Ainda ninguém entrou.</p>') + "</section>";
    return h;
  }

  /* ================================ vendas e receitas (direção) ================================ */
  function vistaReceitas(c) {
    if (!E.vendas) { api.eventos.vendas(E.atual).then((v) => { E.vendas = v; render(); }).catch((e) => { E.vendas = { erro: e.message }; render(); }); return '<div class="esqueleto"><i style="width:60%"></i><i style="width:40%"></i></div>'; }
    if (E.vendas.erro) return '<div class="aviso erro">' + esc(E.vendas.erro) + "</div>";
    const V = E.vendas, porOrigem = { site: 0, convite: 0, porta: 0 };
    for (const f of V.por_fase || []) porOrigem[f.origem] = (porOrigem[f.origem] || 0) + f.bilhetes;
    let h = '<div class="resumo-crm ev-kpis"><div class="kpi"><span>Receita</span><b>' + esc(Math.round(Number(V.valor) || 0).toLocaleString("pt-PT")) + ' €</b></div><div class="kpi"><span>Vendidos no site</span><b>' + porOrigem.site + "</b></div>" +
      '<div class="kpi"><span>Vendidos à porta</span><b>' + porOrigem.porta + '</b></div><div class="kpi"><span>Convites</span><b>' + porOrigem.convite + "</b></div></div>" +
      '<p class="nota-tab">Valores pagos pelos clientes (com IVA). Os bilhetes cancelados não contam.</p>';
    const dias = (V.por_dia || []).map((x) => { const d = new Date(x.dia + "T12:00:00"); const r = d.toLocaleDateString("pt-PT", { day: "2-digit", month: "2-digit" }); return [r, x.bilhetes, r + ": " + x.bilhetes + " bilhetes · " + eur(x.valor)]; });
    h += '<section class="cartao-sec"><h3>Bilhetes vendidos por dia</h3>' + barrasV(dias.slice(-45), "Bilhetes vendidos por dia") + "</section>";
    h += '<section class="cartao-sec"><h3>Por fase</h3><div class="tabela-scroll"><table class="crm-tabela"><thead><tr><th>Fase</th><th>Origem</th><th class="n">Bilhetes</th><th class="n">Valor</th><th class="n">Entraram</th></tr></thead><tbody>' +
      (V.por_fase || []).map((f) => "<tr><td>" + esc(f.fase || "Bilhete") + "</td><td>" + esc(ORIGEM[f.origem] || f.origem) + '</td><td class="n">' + f.bilhetes + '</td><td class="n">' + eur(f.valor) + '</td><td class="n">' + f.entraram + "</td></tr>").join("") +
      ((V.por_fase || []).length ? "" : '<tr><td colspan="5" class="muted">Ainda sem vendas.</td></tr>') + "</tbody></table></div></section>";
    if ((V.por_pagamento || []).length) h += '<section class="cartao-sec"><h3>Por forma de pagamento</h3>' + barrasH(V.por_pagamento.map((x) => [x.pagamento, Number(x.valor) || 0]), eur) + "</section>";
    return h;
  }

  /* ================================ inquérito (direção) ================================ */
  // v1.68: entradas no sorteio = bilhetes válidos + colegas que usaram o código da encomenda
  function vistaSorteio(e) {
    if (!E.sorteio) { api.eventos.sorteio(E.atual).then((l) => { E.sorteio = l; render(); }).catch((x) => { E.sorteio = { erro: x.message }; render(); }); return '<div class="esqueleto"><i style="width:60%"></i></div>'; }
    if (E.sorteio.erro) return '<div class="aviso erro">' + esc(/ev_sorteio|function/.test(E.sorteio.erro) ? "Falta correr supabase/70-eventos-codigo-colega.sql." : E.sorteio.erro) + "</div>";
    const L = E.sorteio, tot = L.reduce((s, x) => s + x.entradas, 0), col = L.reduce((s, x) => s + x.colegas, 0);
    let h = '<p class="nota-tab">' + (e.colega_ativo ? "Cada encomenda do site tem um código do colega (" + esc(String(e.colega_pct || 5)) + " % de desconto), que aparece no email e na página dos bilhetes. Cada bilhete vale uma entrada no sorteio; cada colega que usar o código dá mais uma a quem o deu." : "O código do colega está desligado para este evento.") + "</p>";
    h += '<div class="resumo-crm ev-kpis"><div class="kpi"><span>Encomendas</span><b>' + L.length + '</b></div><div class="kpi"><span>Colegas trazidos</span><b>' + col + '</b></div><div class="kpi"><span>Entradas no sorteio</span><b>' + tot + "</b></div></div>";
    if (!L.length) return h + '<div class="vazio"><h3>Ainda sem encomendas</h3></div>';
    return h + '<section class="cartao-sec"><div class="tabela-scroll"><table class="crm-tabela"><thead><tr><th>Encomenda</th><th>Titulares</th><th>Código do colega</th><th class="n">Bilhetes</th><th class="n">Colegas</th><th class="n">Entradas</th></tr></thead><tbody>' +
      L.map((x) => "<tr><td>#" + esc(x.numero) + "</td><td>" + esc(x.titulares || "—") + '</td><td class="mono">' + esc(x.codigo || "a criar…") + '</td><td class="n">' + x.bilhetes + '</td><td class="n">' + x.colegas + '</td><td class="n"><b>' + x.entradas + "</b></td></tr>").join("") +
      "</tbody></table></div></section>";
  }
  function vistaInquerito(e) {
    if (!E.inq) { api.eventos.inqueritos(E.atual).then((l) => { E.inq = l; render(); }).catch((x) => { E.inq = { erro: x.message }; render(); }); return '<div class="esqueleto"><i style="width:60%"></i><i style="width:40%"></i></div>'; }
    if (E.inq.erro) return '<div class="aviso erro">' + esc(E.inq.erro) + "</div>";
    const R = E.inq, n = R.length;
    let h = '<p class="nota-tab">' + (e.inquerito ? "No dia seguinte ao evento, quem entrou recebe um email com três perguntas. O inquérito também aparece na página dos bilhetes depois do início, durante 30 dias. As respostas são anónimas."
      : "O inquérito está desligado em Definições.") + "</p>";
    if (!n) return h + '<div class="vazio"><h3>Ainda sem respostas</h3><p>As respostas aparecem aqui assim que chegarem.</p></div>';
    const media = R.reduce((s, x) => s + x.nota, 0) / n, prom = R.filter((x) => x.nota >= 9).length, detr = R.filter((x) => x.nota <= 6).length;
    h += '<div class="resumo-crm ev-kpis"><div class="kpi"><span>Respostas</span><b>' + n + '</b></div><div class="kpi"><span>Nota média</span><b>' + media.toLocaleString("pt-PT", { maximumFractionDigits: 1 }) + ' <small class="muted">/ 10</small></b></div>' +
      '<div class="kpi"><span>Recomendariam (9 ou 10)</span><b>' + Math.round((prom / n) * 100) + '%</b></div><div class="kpi"><span>Pouco satisfeitos (0 a 6)</span><b>' + Math.round((detr / n) * 100) + "%</b></div></div>";
    const dist = []; for (let i = 10; i >= 0; i--) { const k = R.filter((x) => x.nota === i).length; if (k) dist.push(["Nota " + i, k]); }
    h += '<section class="cartao-sec"><h3>Notas</h3>' + barrasH(dist, (v) => v + (v === 1 ? " resposta" : " respostas")) + "</section>";
    const com = (campo, tit) => { const L = R.filter((x) => (x[campo] || "").trim()); return '<section class="cartao-sec"><h3>' + tit + ' <span class="mono muted">' + L.length + "</span></h3>" + (L.length ? '<ul class="ev-com">' + L.map((x) => "<li><p>" + esc(x[campo]) + '</p><small class="muted">Nota ' + x.nota + " · " + esc(diaHora(x.criado_em)) + "</small></li>").join("") + "</ul>" : '<p class="muted">Ninguém escreveu nada aqui.</p>') + "</section>"; };
    return h + com("gostou", "O que gostaram mais") + com("melhorar", "O que podemos melhorar");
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
      "</section><section class=\"cartao-sec\"><h3>Como chegar</h3><div class=\"campos-2\">" +
      '<label class="campo"><span class="rot">Morada</span><input id="ev-morada" maxlength="200" placeholder="Rua, número, código postal" value="' + val("ev-morada", e.morada) + '"></label>' +
      '<label class="campo"><span class="rot">Link do mapa (opcional)</span><input id="ev-mapa" maxlength="500" placeholder="https://maps.google.com/…" value="' + val("ev-mapa", e.mapa) + '"></label>' +
      '<label class="campo"><span class="rot">Contacto no dia (opcional)</span><input id="ev-contacto" maxlength="120" placeholder="Ex.: telefone ou email" value="' + val("ev-contacto", e.contacto) + '"></label></div>' +
      '<label class="campo"><span class="rot">Estacionamento e acessos</span><textarea id="ev-estac" rows="3" maxlength="500" placeholder="Ex.: onde estacionar, transportes públicos">' + val("ev-estac", e.estacionamento) + "</textarea></label>" +
      '<p class="nota-tab">Aparece no email dos bilhetes, no lembrete e na página dos bilhetes. Sem link do mapa, o botão «Abrir no mapa» procura a morada (ou o local) no Google Maps.</p>' +
      "</section><section class=\"cartao-sec\"><h3>Emails e estado do evento</h3>" +
      '<label class="chk-txt"><input type="checkbox" id="ev-lembrete"' + (("ev-lembrete" in E.raw ? E.raw["ev-lembrete"] : e.lembrete) ? " checked" : "") + "> Lembrete na véspera, a partir das 10h, com os bilhetes e como chegar</label>" +
      '<label class="chk-txt"><input type="checkbox" id="ev-inquerito"' + (("ev-inquerito" in E.raw ? E.raw["ev-inquerito"] : e.inquerito) ? " checked" : "") + "> Inquérito no dia seguinte, a partir das 11h, a quem entrou</label>" +
      '<label class="chk-txt"><input type="checkbox" id="ev-auto"' + (("ev-auto" in E.raw ? E.raw["ev-auto"] : e.enviar_auto) ? " checked" : "") + "> Enviar sozinho o email com os bilhetes a cada compra nova</label>" +
      '<label class="chk-txt"><input type="checkbox" id="ev-ativo"' + (("ev-ativo" in E.raw ? E.raw["ev-ativo"] : e.ativo) ? " checked" : "") + "> Evento ativo (as compras novas criam bilhetes)</label></section>" +
      '<section class="cartao-sec"><h3>Quem lê os bilhetes à porta</h3><p class="muted">A direção pode sempre. Escolhe quem mais pode ler os QR e dar entradas neste evento.</p><div class="ev-port">' +
      pessoas.map((p) => '<label class="chk-txt"><input type="checkbox" data-port="' + p.id + '"' + (port.has(p.id) ? " checked" : "") + "> " + esc(p.nome) + "</label>").join("") + "</div></section>" +
      '<div class="acts"><button class="btn pri" data-acao="ev-guardar">' + OK + "Guardar</button></div>";
  }

  /* ================================ leitor (fora do render: o vídeo não pode ser redesenhado) ================================ */
  const L = { el: null, stream: null, timer: null, det: null, ultimo: "", ultimoEm: 0, ocupado: false, canvas: null, lista: null, listaEm: null, tSinc: null };

  /* ---------- porta sem internet: lista guardada no telemóvel e entradas em fila ---------- */
  // A lista tem o resumo SHA-256 de cada código (nunca o código), o nome e o estado. Fica no telemóvel até 2 dias depois do evento.
  const CH_LISTA = (id) => "c26-porta-" + id, CH_FILA = (id) => "c26-porta-fila-" + id;
  const ler = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v ?? def; } catch { return def; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem espaço ou bloqueado */ } };
  const semRedeOk = () => !!(window.crypto && crypto.subtle);
  function limparListasAntigas() {
    try {
      for (const k of Object.keys(localStorage)) {
        if (!k.startsWith("c26-porta-") || k.startsWith("c26-porta-fila-")) continue;
        const v = ler(k, null);
        if (!v || (v.inicio && Date.now() - new Date(v.inicio).getTime() > 2 * 864e5)) { localStorage.removeItem(k); if (!(ler(CH_FILA(k.slice(10)), []) || []).length) localStorage.removeItem(CH_FILA(k.slice(10))); }
      }
    } catch { /* */ }
  }
  async function prepararLista() {
    if (!semRedeOk()) return;
    limparListasAntigas();
    try {
      const itens = await api.eventos.listaPorta(E.atual);
      L.lista = itens; L.listaEm = new Date().toISOString();
      gravar(CH_LISTA(E.atual), { em: L.listaEm, inicio: ev()?.inicio || null, itens });
    } catch {
      const v = ler(CH_LISTA(E.atual), null);
      if (v) { L.lista = v.itens; L.listaEm = v.em; }
    }
    estadoRede();
  }
  const fila = () => ler(CH_FILA(E.atual), []);
  function estadoRede() {
    const n = L.el?.querySelector(".evl-rede"); if (!n) return;
    const f = fila().length;
    n.className = "evl-rede" + (navigator.onLine ? "" : " evl-off");
    n.textContent = !navigator.onLine ? "Sem rede" + (L.lista ? " · a validar com a lista guardada" : " · sem lista guardada") + (f ? " · " + f + " por enviar" : "")
      : f ? f + (f === 1 ? " entrada por enviar" : " entradas por enviar") + "…"
      : L.lista ? "Lista guardada às " + hora(L.listaEm) + " · funciona sem rede" : "";
  }
  async function sha256(t) {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  }
  async function validarSemRede(texto) {
    if (!L.lista) { resultado("mau", "Sem rede", "Este telemóvel ainda não tem a lista do evento. Abre o leitor uma vez com rede antes de as portas abrirem."); L.ultimo = ""; return; }
    const cod = codigoLido(texto);
    const h = await sha256(cod), b = L.lista.find((x) => x.h === h);
    if (!b) { resultado("mau", "Código não reconhecido", "Sem rede · este código não está na lista guardada às " + hora(L.listaEm) + "."); return; }
    const quem = (b.fase || "Bilhete") + " · bilhete " + b.n + " de " + b.de + " · " + (/^\d/.test(b.numero || "") ? "#" : "") + (b.numero || "");
    const nome = b.titular || "Sem nome atribuído";
    if (b.estado !== "valido") { resultado("mau", "Bilhete cancelado", nome + " · " + quem); return; }
    if (b.entrada_em) { resultado("ja", "Já entrou às " + hora(b.entrada_em), nome + " · " + quem); return; }
    b.entrada_em = new Date().toISOString();
    gravar(CH_LISTA(E.atual), { em: L.listaEm, inicio: ev()?.inicio || null, itens: L.lista });
    gravar(CH_FILA(E.atual), [...fila(), { id: b.id, em: b.entrada_em }]);
    resultado("ok", nome, "Entrada válida (sem rede) · confirmar com o documento · " + quem + " · fica registada quando a rede voltar");
    marcarLocal(b.id); estadoRede();
  }
  async function sincronizarFila() {
    const f = fila(); estadoRede();
    if (!f.length || !navigator.onLine || L.aSinc) return;
    L.aSinc = true;
    try {
      const r = await api.eventos.sincronizar(E.atual, f);
      gravar(CH_FILA(E.atual), fila().filter((x) => !f.some((y) => y.id === x.id && y.em === x.em)));
      if (r.conflitos?.length) falha(new Error((r.conflitos.length === 1 ? "1 entrada feita sem rede já tinha" : r.conflitos.length + " entradas feitas sem rede já tinham") + " entrado noutro telemóvel: " +
        r.conflitos.map((c) => (c.titular || "sem nome") + (c.entrada_em ? " (às " + hora(c.entrada_em) + ")" : "")).join(", ") + ". Confirma com quem está à porta."));
      else if (r.registadas) toast((r.registadas === 1 ? "1 entrada feita sem rede foi registada." : r.registadas + " entradas feitas sem rede foram registadas."));
      carregar(true);
    } catch { /* tenta outra vez mais tarde */ }
    finally { L.aSinc = false; estadoRede(); }
  }
  const aoLigar = () => { estadoRede(); sincronizarFila(); };
  const aoDesligar = () => estadoRede();
  const falhaDeRede = (e) => !navigator.onLine || /fetch|network|rede|ligação|Load failed|timeout/i.test(String(e?.message || e));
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
      if (!navigator.onLine && semRedeOk()) { await validarSemRede(texto); return; }
      let r;
      try { r = await api.eventos.entrada(E.atual, texto); }
      catch (e) { if (falhaDeRede(e) && semRedeOk()) { await validarSemRede(texto); return; } throw e; }
      const quem = r.fase ? r.fase + " · bilhete " + r.n + " de " + r.de + " · " + (/^\d/.test(r.numero || "") ? "encomenda #" : "") + r.numero : "";
      const nome = r.titular ? r.titular : "Sem nome atribuído";
      if (r.resultado === "ok") { resultado("ok", nome, "Entrada válida · confirmar com o documento · " + quem); marcarLocal(r.id); const i = L.lista?.find((x) => x.id === r.id); if (i) i.entrada_em = new Date().toISOString(); }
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
    el.innerHTML = '<div class="evl-topo"><div><b>' + esc(ev()?.nome || "Bilhetes") + '</b><span class="evl-cont"></span><span class="evl-rede"></span></div><button class="btn sec" data-evl="fechar">Fechar</button></div>' +
      '<div class="evl-video"><video playsinline muted autoplay></video><div class="evl-mira" aria-hidden="true"></div></div>' +
      '<div class="evl-res evl-espera"><b>Aponta a câmara ao código QR</b><span>A entrada fica registada logo que o código é lido.</span></div>' +
      '<form class="evl-man" data-evl="manual"><input name="cod" autocomplete="off" placeholder="Ou escreve o código (8 letras e números)" aria-label="Código do bilhete" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="24"><button class="btn sec">Confirmar</button></form>';
    document.body.appendChild(el); L.el = el; contador();
    window.addEventListener("online", aoLigar); window.addEventListener("offline", aoDesligar);
    prepararLista().then(sincronizarFila);
    L.tSinc = setInterval(() => { sincronizarFila(); if (navigator.onLine && !L.aSinc && Date.now() - new Date(L.listaEm || 0).getTime() > 5 * 6e4) prepararLista(); }, 15000);
    el.addEventListener("click", (e) => {
      if (e.target.closest('[data-evl="fechar"]')) fecharLeitor();
      const m = e.target.closest('[data-evl="mudar"]');
      if (m) {
        E.atual = m.dataset.id; E.dados = null; E.aberto = null; E.confirmar = false; L.ultimo = ""; L.lista = null; L.listaEm = null; E.vendas = null; E.inq = null;
        prepararLista().then(sincronizarFila);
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
    clearTimeout(L.timer); L.timer = null; clearInterval(L.tSinc); L.tSinc = null;
    window.removeEventListener("online", aoLigar); window.removeEventListener("offline", aoDesligar);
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
      case "ev-tab": E.tab = el.dataset.tab; if (E.tab === "receitas") E.vendas = null; if (E.tab === "inquerito") E.inq = null; if (E.tab === "sorteio") E.sorteio = null; render(); return true;
      case "ev-form": E.form = E.form === el.dataset.f ? null : el.dataset.f; E.res = null; E.tab = "vendas"; render(); setTimeout(() => document.querySelector(".ev-f-convite textarea, .ev-f-porta #ev-p-qtd")?.focus(), 30); return true;
      case "ev-form-fechar": E.form = null; render(); return true;
      case "ev-res-fechar": E.res = null; render(); return true;
      case "ev-copiar": {
        const i = document.getElementById("ev-link"); if (!i) return true;
        navigator.clipboard?.writeText(i.value).then(() => toast("Link copiado.")).catch(() => { i.select(); toast("Seleciona e copia o link."); });
        return true;
      }
      case "ev-ler": abrirLeitor(); return true;
      case "ev-abrir": E.aberto = E.aberto === el.dataset.id ? null : el.dataset.id; render(); return true;
      case "ev-enviar-pedir": E.confirmar = true; render(); return true;
      case "ev-enviar-nao": E.confirmar = false; render(); return true;
      case "ev-enviar": if (!E.aEnviar) enviar(null); return true;
      case "ev-reenviar": enviar([el.dataset.id]); return true;
      case "ev-teste":
        if (E.aTestar) return true;
        E.aTestar = true; render();
        api.eventos.teste(E.atual, E.tipoTeste).then((r) => toast("Email de exemplo enviado para " + r.para + ".")).catch(falha).finally(() => { E.aTestar = false; render(); });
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
        const mapa = (document.getElementById("ev-mapa")?.value || "").trim();
        if (mapa && !/^https:\/\/\S+$/.test(mapa)) { toast("O link do mapa tem de começar por https://"); return true; }
        const ini = document.getElementById("ev-inicio")?.value || "";
        const campos = { nome, prefixo, local: (document.getElementById("ev-local")?.value || "").trim(), inicio: ini ? new Date(ini).toISOString() : null,
          inicio_texto: (document.getElementById("ev-inicio-texto")?.value || "").trim() || "Início",
          detalhe: (document.getElementById("ev-detalhe")?.value || "").trim(), imagem: (document.getElementById("ev-imagem")?.value || "").trim(),
          cor: (document.getElementById("ev-cor")?.value || "#C8A46A").toUpperCase(),
          enviar_auto: !!document.getElementById("ev-auto")?.checked, ativo: !!document.getElementById("ev-ativo")?.checked,
          morada: (document.getElementById("ev-morada")?.value || "").trim(), contacto: (document.getElementById("ev-contacto")?.value || "").trim(),
          estacionamento: (document.getElementById("ev-estac")?.value || "").trim(), lembrete: !!document.getElementById("ev-lembrete")?.checked, inquerito: !!document.getElementById("ev-inquerito")?.checked,
          mapa, porteiros: [...document.querySelectorAll("[data-port]")].filter((x) => x.checked).map((x) => x.dataset.port) };
        api.eventos.guardar(e.id, campos).then((n) => { Object.assign(e, n); E.raw = {}; toast("Evento guardado."); render(); }).catch(falha);
        return true;
      }
    }
    return false;
  }
  function mudar(e) {
    const t = e.target;
    if (t.id === "ev-sel") { E.atual = t.value; E.dados = null; E.aberto = null; E.confirmar = false; E.vendas = null; E.inq = null; E.form = null; E.res = null; render(); return true; }
    if (t.id === "ev-tipo-teste") { E.tipoTeste = t.value; return true; }
    if (t.id === "ev-lembrete" || t.id === "ev-inquerito") { E.raw[t.id] = t.checked; return true; }
    if (t.dataset?.port) { E.raw["ev-port"] = [...document.querySelectorAll("[data-port]")].filter((x) => x.checked).map((x) => x.dataset.port); return true; }
    if (t.id === "ev-auto" || t.id === "ev-ativo") { E.raw[t.id] = t.checked; return true; }
    if (t.id === "ev-inicio" || t.id === "ev-cor") { E.raw[t.id] = t.value; return true; }
    return false;
  }
  function escrever(e) {
    const t = e.target;
    if (t.id === "ev-filtro") { E.filtro = t.value; setTimeout(() => { render(); const i = document.getElementById("ev-filtro"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }); return true; }
    if (["ev-nome", "ev-prefixo", "ev-local", "ev-inicio-texto", "ev-detalhe", "ev-imagem", "ev-morada", "ev-mapa", "ev-contacto", "ev-estac"].includes(t.id)) { E.raw[t.id] = t.value; return true; }
    return false;
  }
  const linhas = (v) => String(v || "").split(/\n+/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
  async function submeter(f) {
    if (f.classList?.contains("ev-f-convite")) {
      const nomes = linhas(document.getElementById("ev-conv-nomes")?.value);
      if (!nomes.length) { toast("Escreve pelo menos um nome."); return true; }
      if (nomes.length > 20) { toast("No máximo 20 nomes de cada vez."); return true; }
      E.aGravar = true; render();
      try { const r = await api.eventos.convite(E.atual, nomes, (document.getElementById("ev-conv-fase")?.value || "").trim() || "Convite"); E.res = { tipo: "convite", ...r }; E.form = null; await carregar(true); }
      catch (e) { falha(e); }
      finally { E.aGravar = false; render(); }
      return true;
    }
    if (f.classList?.contains("ev-f-porta")) {
      const qtd = parseInt(document.getElementById("ev-p-qtd")?.value || "0", 10), valor = parseFloat(String(document.getElementById("ev-p-valor")?.value || "").replace(",", "."));
      const pagamento = document.getElementById("ev-p-pag")?.value || "", nomes = linhas(document.getElementById("ev-p-nomes")?.value), entrar = !!document.getElementById("ev-p-entrar")?.checked;
      if (!(qtd >= 1 && qtd <= 20)) { toast("A quantidade tem de ser entre 1 e 20."); return true; }
      if (!(valor >= 0)) { toast("Indica o valor total recebido."); return true; }
      if (!pagamento) { toast("Escolhe a forma de pagamento."); return true; }
      if (nomes.length > qtd) { toast("Há mais nomes do que bilhetes."); return true; }
      E.aGravar = true; render();
      try { const r = await api.eventos.vendaPorta(E.atual, { fase: (document.getElementById("ev-p-fase")?.value || "").trim(), qtd, valor, pagamento, nomes, entrar }); E.res = { tipo: "porta", entrou: entrar, fatura: true, ...r }; E.form = null; E.vendas = null; await carregar(true); }
      catch (e) { falha(e); }
      finally { E.aGravar = false; render(); }
      return true;
    }
    if (f.classList?.contains("ev-f-email")) {
      const email = (document.getElementById("ev-conv-email")?.value || "").trim(), nome = (document.getElementById("ev-conv-nome")?.value || "").trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast("O email não é válido."); return true; }
      E.aGravar = true; render();
      try { await api.eventos.conviteEmail(f.dataset.pedido, email, nome); toast("Convite enviado para " + email + "."); E.res = null; await carregar(true); }
      catch (e) { falha(e); }
      finally { E.aGravar = false; render(); }
      return true;
    }
    if (!f.classList?.contains("ev-nome-form")) return false;
    const nome = (f.querySelector("input")?.value || "").trim();
    try { await api.eventos.gerir(f.dataset.id, "nome", nome); E.editar = null; toast(nome ? "Nome guardado." : "Nome apagado."); await carregar(); }
    catch (e) { falha(e); }
    return true;
  }
  function reiniciar() { if (L.el) fecharLeitor(); E.sub?.(); clearTimeout(E.tTempo); Object.assign(E, { sub: null, subEv: null, form: null, res: null, vendas: null, inq: null, aGravar: false, lista: null, aPreparar: false, atual: null, dados: null, estado: null, tab: "vendas", raw: {}, aberto: null, filtro: "", confirmar: false, aEnviar: false, aTestar: false, modo: null }); }
  return { vista, visivel, clique, mudar, escrever, submeter, reiniciar, preparar };
}
