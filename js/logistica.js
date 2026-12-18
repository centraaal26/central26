// Central 26 — Logística: encomendas (com fatura e preparação artigo a artigo), rotas otimizadas e locais.
import { MES, MES_L, DIA, ymd, normalizar, haQuanto, eGestor, PRIORIDADES, paginar, paginador, partirMorada, normalizarCp } from "./dados.js";
import { localizar, calcularRota, ligacoesGoogle, navegarGoogle, navegarWaze, desenharMapa } from "./geo.js";

export const ESTADOS_ENC = { nova: "Nova", em_preparacao: "Em preparação", pronta: "Pronta", em_rota: "Em rota", entregue: "Entregue", cancelada: "Cancelada" };
const TIPOS_ENC = { encomenda: "Encomenda de produtos", maquina: "Entrega de máquina", recolha: "Recolha", interna: "Reposição interna (barbearias)" };
const TIPOS_LOCAL = { sede: "Sede", armazem: "Armazém", barbearia: "Barbearia", academia: "Academia", cliente: "Cliente", outro: "Outro" };
const ref = (e) => "E-" + String(e.numero).padStart(4, "0");
const ATIVOS = ["nova", "em_preparacao", "pronta", "em_rota"];
const rotData = (s) => { if (!s) return "—"; const [y, m, d] = s.split("-").map(Number); return d + " " + MES[m - 1] + (y !== new Date().getFullYear() ? " " + y : ""); };
const diaLongo = (s) => { const d = new Date(s + "T12:00:00"); return DIA[d.getDay()].replace(/^./, (x) => x.toUpperCase()) + ", " + d.getDate() + " de " + MES_L[d.getMonth()]; };
const km = (m) => (m == null ? "—" : (m / 1000).toLocaleString("pt-PT", { maximumFractionDigits: m < 10000 ? 1 : 0 }) + " km");
const tempo = (s) => { if (s == null) return "—"; const h = Math.floor(s / 3600), mi = Math.round((s % 3600) / 60); return (h ? h + " h " : "") + mi + " min"; };
const nPar = (n) => n + (n === 1 ? " paragem" : " paragens");
const uidc = () => "x" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// Venda (pedido do Wembley): tipo de cliente, escalão de preço e quem entrega
const TIPOS_CLI = { barbearia: "Barbearia", distribuidor: "Distribuidor", influencer: "Influencer", embaixador: "Embaixador" };
const ESC_TIPO = { barbearia: ["base", "pro6", "pro12"], distribuidor: ["pvd30", "pvd40", "pvd50"], influencer: ["base"], embaixador: ["base"] };
const ENTREGA = { logistica: "A Logística entrega", eu: "Entrego eu", nacex: "Envio pela Nacex", levanta: "O cliente levanta" };
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const eur2 = (v) => (Number(v) || 0).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
const numIn = (v) => (v == null || v === "" ? "" : r2(v).toFixed(2).replace(".", ","));
const lerPreco = (t) => { const x = String(t ?? "").replace(/\s|€/g, "").replace(",", "."); if (x === "") return null; const n = Number(x); return Number.isFinite(n) && n >= 0 ? r2(n) : null; };
export function tipoDoCliente(c) {
  if (!c) return { tipo_cli: "barbearia", escalao: "base" };
  const tipo = /^pvd/.test(c.escalao || "") ? "distribuidor" : ["influencer", "embaixador"].includes(c.parceria) ? c.parceria : "barbearia";
  return { tipo_cli: tipo, escalao: ESC_TIPO[tipo].includes(c.escalao) ? c.escalao : ESC_TIPO[tipo][0] };
}

export const eLogistica = (eu) => !!eu && (eGestor(eu) || eu.departamento_id === "logistica");
export const podeEncomendas = (eu) => !!eu && (eLogistica(eu) || eu.departamento_id === "comercial");
// O Comercial também faz entregas: vê e planeia rotas e marca entregas (não prepara encomendas).
export const podeRotas = (eu) => podeEncomendas(eu);

export function criarLogistica(ctx) {
  const { S, api, esc, I, toast, falha, render, agendarRender, renderPainel, abrir, fechar, nomeDe, ativos, crm, podeCrm, $ } = ctx;
  const vendaPf = () => ctx.pf?.()?.venda || null;
  const stk = ctx.stk || (() => null);
  const G = (S.log = { estado: "por-carregar", locais: {}, encomendas: {}, rotas: {}, tab: "encomendas", filtro: "ativas", q: "", minhas: false,
    nova: null, aCalcular: null, verFeitas: false, imp: { remota: null, local: null, ultima: null } });
  let desligar = null;
  // estação de impressão (este computador imprime as etiquetas que entram na fila)
  const CHAVE_EST = "central26-estacao-etiquetas";
  const lerEst = () => { try { return localStorage.getItem(CHAVE_EST) || null; } catch { return null; } };
  const IMP = { bater: null, ronda: null, estado: null, desl: null, ocupado: false };

  async function carregar() {
    if (G.estado === "a-carregar") return;
    G.estado = "a-carregar";
    try {
      const d = await api.log.carregar();
      G.locais = Object.fromEntries(d.locais.map((x) => [x.id, x]));
      G.encomendas = Object.fromEntries(d.encomendas.map((x) => [x.id, x]));
      G.rotas = Object.fromEntries(d.rotas.map((x) => [x.id, x]));
      G.estado = "pronto";
      if (!desligar) desligar = api.log.subscrever(aoMudar);
      setTimeout(atualizarNacex, 1500);
      estadoImpressao();
      if (!IMP.estado) IMP.estado = setInterval(estadoImpressao, 120000);
    } catch (e) { G.estado = /PGRST205|log_encomendas|Could not find/i.test(String(e?.message)) ? "falta-script" : "erro"; G.erro = e.message; }
    agendarRender();
    if (["encomenda", "enc-nova"].includes(S.aberto?.tipo)) renderPainel(true);
  }
  function aoMudar(t, ev, novo, antigo) {
    const m = { encomendas: G.encomendas, rotas: G.rotas, locais: G.locais }[t];
    if (ev === "DELETE") delete m[antigo.id]; else if (t === "locais" && !novo.ativo) delete m[novo.id]; else m[novo.id] = novo;
    agendarRender();
    if (S.aberto?.tipo === "encomenda") renderPainel();
  }
  const podeTratar = () => eLogistica(S.eu);
  const podeEntregar = () => podeRotas(S.eu);
  const entregavel = (e) => ["pronta", "em_rota"].includes(e.estado);
  const podeEditar = (e) => podeTratar() || (e.criado_por === S.eu.id && e.estado === "nova");
  const encomendas = () => Object.values(G.encomendas);
  const locais = () => Object.values(G.locais).sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt"));
  const porTratar = () => encomendas().filter((e) => ATIVOS.includes(e.estado));

  async function gravarEnc(id, campos) {
    const antes = G.encomendas[id]; if (!antes) return;
    G.encomendas[id] = { ...antes, ...campos }; agendarRender();
    try {
      const r = await api.log.encomendas.atualizar(id, campos); G.encomendas[id] = r; agendarRender(); renderPainel();
      if (JSON.stringify(r.stock_movido || null) !== JSON.stringify(antes.stock_movido || null)) avisoStock(antes.stock_movido, r.stock_movido);
      return r;
    }
    catch (e) { G.encomendas[id] = antes; agendarRender(); renderPainel(true); falha(e); return null; }
  }

  /* ============================== Vistas ============================== */
  function vista(param) {
    if (G.estado === "por-carregar") carregar();
    if (param && param.startsWith("rota:")) return vistaRota(G.rotas[param.slice(5)]);
    let h = '<div class="cab"><div><div class="eyebrow neutro">' + (podeTratar() ? "Encomendas, entregas e rotas" : "Encomendas para a Logística e rotas de entrega") + "</div><h1>Logística</h1></div>" +
      (G.estado === "pronto" ? '<div class="acts">' + (podeEntregar() ? '<button class="btn sec" data-acao="rota-nova">' + I.mapa + "Nova rota</button>" : "") + '<button class="btn pri" data-acao="enc-nova">' + I.plus + "Nova encomenda</button></div>" : "") + "</div>";
    const tabs = [["encomendas", "Encomendas"]].concat(podeEntregar() ? [["rotas", "Rotas"], ["locais", "Locais"]] : []);
    h += '<div class="tabs" role="tablist">' + tabs.map(([k, r]) => '<button class="tab" role="tab" data-acao="log-tab" data-tab="' + k + '" aria-selected="' + (G.tab === k) + '">' + r + (k === "encomendas" ? '<span class="n">' + porTratar().length + "</span>" : "") + "</button>").join("") + "</div>";
    if (G.estado === "falta-script") return h + '<div class="vazio"><h3>Falta instalar a Logística na base de dados</h3><p>No Supabase, abre o SQL Editor, cola o ficheiro <b>supabase/05-logistica.sql</b> do GitHub e carrega em Run. Depois recarrega esta página.</p></div>';
    if (G.estado === "erro") return h + '<div class="aviso erro">Não foi possível abrir a Logística: ' + esc(G.erro || "") + "</div>";
    if (G.estado !== "pronto") return h + '<div class="tabela"><div class="esqueleto"><i style="width:50%"></i></div></div>';
    if (G.tab === "rotas" && podeEntregar()) return h + vistaRotas();
    if (G.tab === "locais" && podeEntregar()) return h + vistaLocais();
    return h + vistaEncomendas();
  }

  function textoEntrega(e) {
    if (e.transportadora === "nacex") return "Envio pela Nacex";
    if (e.transportadora === "levanta") return "O cliente levanta";
    if (e.responsavel_id) return "Entrega: " + (e.responsavel_id === S.eu.id ? "eu" : (nomeDe(e.responsavel_id) || "—").split(" ")[0]);
    return "Entrega: Logística";
  }
  function cartaoEstado(e) { return '<span class="est est-' + e.estado + '">' + ESTADOS_ENC[e.estado] + "</span>"; }
  function linhaEnc(e) {
    const prep = e.itens.filter((i) => i.preparado).length, tot = e.itens.length;
    const resumo = e.itens.slice(0, 3).map((i) => (i.qtd || 1) + "× " + i.descricao).join(", ") + (e.itens.length > 3 ? " e mais " + (e.itens.length - 3) : "");
    const atraso = e.data_prevista && e.data_prevista < ymd(new Date()) && ATIVOS.includes(e.estado);
    const proxima = { nova: ["em_preparacao", "Começar"], em_preparacao: ["pronta", "Pronta"], pronta: ["entregue", "Entregue"], em_rota: ["entregue", "Entregue"] }[e.estado];
    return '<div class="enc-linha" data-tipo="' + e.tipo + '"><button class="enc-abrir" data-acao="enc-abrir" data-id="' + e.id + '"><span class="enc-ref mono">' + ref(e) + '</span><span class="enc-t"><span><b>' + esc(e.cliente_nome) + "</b>" +
      (e.tipo !== "encomenda" ? ' <span class="tag-tipo">' + ({ maquina: "Máquina", recolha: "Recolha", interna: "Reposição" })[e.tipo] + "</span>" : "") + "</span>" +
      "<small>" + esc(resumo || "Sem artigos") + "</small><small>" + [e.morada ? esc(e.morada) : '<span class="at">sem morada</span>', e.woo_id ? '<span class="tag-woo">Loja online</span>' + (e.fatura_numero ? "" : ' <span class="at">por faturar</span>') : "pedida por " + esc((nomeDe(e.criado_por) || "—").split(" ")[0]), e.tipo === "encomenda" && !e.woo_id ? esc(textoEntrega(e)) : "", e.venda?.total_sem_iva != null ? '<span class="mono">' + eur2(e.venda.total_sem_iva) + " s/ IVA</span>" : "", e.fatura_numero ? esc(e.fatura_numero) : ""].filter(Boolean).join(" · ") + "</small></span>" +
      '<span class="enc-m">' + cartaoEstado(e) + (tot && ATIVOS.includes(e.estado) ? '<small class="mono">' + prep + "/" + tot + " preparados</small>" : "") +
      (e.data_prevista ? '<small class="' + (atraso ? "at" : "") + '">' + (atraso ? "Atrasada · " : "Para ") + esc(rotData(e.data_prevista)) + "</small>" : "") + "</span></button>" +
      ((podeTratar() || (podeEntregar() && entregavel(e))) && proxima ? '<button class="btn sec enc-passo" data-acao="enc-estado" data-id="' + e.id + '" data-v="' + proxima[0] + '">' + proxima[1] + "</button>" : "") + "</div>";
  }

  function vistaEncomendas() {
    const conta = (k) => encomendas().filter((e) => e.estado === k).length;
    let h = '<div class="resumo-crm resumo-log">' + ATIVOS.map((k) => '<button class="kpi' + (G.filtro === k ? " on" : "") + '" data-acao="enc-filtro" data-v="' + k + '"><span>' + ESTADOS_ENC[k] + "</span><b>" + conta(k) + "</b></button>").join("") +
      '<button class="kpi' + (G.filtro === "fechadas" ? " on" : "") + '" data-acao="enc-filtro" data-v="fechadas"><span>Entregues (90 dias)</span><b>' + conta("entregue") + "</b></button></div>";
    h += '<div class="barra"><div class="periodo"><b>' + (G.filtro === "ativas" ? "Por tratar" : G.filtro === "fechadas" ? "Entregues e canceladas" : ESTADOS_ENC[G.filtro]) + "</b><span>" +
      (podeTratar() ? "Abre uma encomenda para ires marcando os artigos preparados." : "Acompanha aqui o estado das encomendas que enviaste.") + '</span></div><div class="ferr">' +
      '<label class="pesq">' + I.lupa + '<span class="sr">Pesquisar encomendas</span><input id="enc-q" type="search" placeholder="Cliente, artigo, fatura…" value="' + esc(G.q) + '"></label>' +
      '<label class="chk-txt"><input type="checkbox" id="enc-minhas"' + (G.minhas ? " checked" : "") + "> Só as que eu pedi</label>" +
      (G.filtro !== "ativas" ? '<button class="btn sec" data-acao="enc-filtro" data-v="ativas">Ver todas por tratar</button>' : "") + "</div></div>";
    const q = normalizar(G.q);
    let l = encomendas().filter((e) => (G.filtro === "ativas" ? ATIVOS.includes(e.estado) : G.filtro === "fechadas" ? !ATIVOS.includes(e.estado) : e.estado === G.filtro));
    if (G.minhas) l = l.filter((e) => e.criado_por === S.eu.id);
    if (q) l = l.filter((e) => normalizar([ref(e), e.cliente_nome, e.morada, e.fatura_numero, e.notas, ...e.itens.map((i) => i.descricao)].join(" ")).includes(q));
    const ordemEst = { nova: 0, em_preparacao: 1, pronta: 2, em_rota: 3, entregue: 4, cancelada: 5 }, ordemPri = { alta: 0, media: 1, baixa: 2 };
    l.sort((a, b) => G.filtro === "fechadas" ? String(b.entregue_em || b.atualizado_em).localeCompare(String(a.entregue_em || a.atualizado_em))
      : ordemPri[a.prioridade] - ordemPri[b.prioridade] || String(a.data_prevista || "9999").localeCompare(String(b.data_prevista || "9999")) || ordemEst[a.estado] - ordemEst[b.estado] || a.numero - b.numero);
    const assin = [G.filtro, G.q, G.minhas].join("|"); if (assin !== G.pagAssin) { G.pagAssin = assin; G.pag = 1; }
    const pg = paginar(l, G.pag, 15); G.pag = pg.pag;
    h += l.length ? '<div class="enc-lista">' + pg.itens.map(linhaEnc).join("") + "</div>" + paginador(pg, "log-pag", "encomendas") : '<div class="vazio"><h3>' + (G.filtro === "ativas" ? "Nada por tratar" : "Sem encomendas aqui") + "</h3><p>" +
      (G.filtro === "ativas" ? "Quando o Comercial ou a direção enviarem uma encomenda, ela aparece aqui e a Logística recebe um aviso." : "Muda o filtro para ver outras encomendas.") + "</p></div>";
    return h + blocoEstacao();
  }

  // Bloco para o início
  function blocoInicio() {
    if (!podeEncomendas(S.eu)) return "";
    if (G.estado === "por-carregar") carregar();
    if (G.estado !== "pronto") return "";
    const l = (podeTratar() ? porTratar() : porTratar().filter((e) => e.criado_por === S.eu.id)).sort((a, b) => String(a.data_prevista || "9999").localeCompare(String(b.data_prevista || "9999")));
    if (!l.length) return "";
    return '<section class="cartao-sec"><h3>' + (podeTratar() ? "Encomendas por tratar" : "As tuas encomendas em curso") + ' <span class="mono" style="color:var(--faint);font-weight:400">' + l.length + '</span> <a class="c-link" href="#logistica" style="font-size:13px;margin-left:8px">Ver todas</a></h3><div class="enc-lista">' + l.slice(0, 4).map(linhaEnc).join("") + "</div></section>";
  }

  /* ---------- Rotas ---------- */
  function vistaRotas() {
    const l = Object.values(G.rotas).sort((a, b) => b.data.localeCompare(a.data) || String(b.criado_em).localeCompare(String(a.criado_em)));
    if (!l.length) return '<div class="vazio"><h3>Ainda não há rotas</h3><p>Uma rota junta as encomendas e os pontos do dia. A app põe-nos pela ordem mais curta e abre a navegação no Google Maps.</p><div class="acts"><button class="btn pri" data-acao="rota-nova">' + I.mapa + "Planear a primeira rota</button></div></div>";
    return '<div class="enc-lista">' + l.map((r) => {
      const feitas = r.paragens.filter((p) => p.feito).length;
      return '<div class="enc-linha"><a class="enc-abrir" href="#logistica-rota:' + r.id + '"><span class="enc-ref mono">' + esc(rotData(r.data)) + '</span><span class="enc-t"><b>' + esc(r.titulo || "Rota") + "</b><small>" + nPar(r.paragens.length) + " · " + km(r.distancia_m) + " · " + tempo(r.duracao_s) +
        "</small><small>" + esc(r.paragens.map((p) => p.nome).slice(0, 4).join(" → ")) + (r.paragens.length > 4 ? " → …" : "") + '</small></span><span class="enc-m"><span class="est est-' + (r.estado === "concluida" ? "entregue" : r.estado === "em_curso" ? "em_rota" : "nova") + '">' +
        ({ planeada: "Planeada", em_curso: "Em curso", concluida: "Concluída" })[r.estado] + '</span><small class="mono">' + feitas + "/" + r.paragens.length + " feitas</small></span></a></div>";
    }).join("") + "</div>";
  }

  function vistaRota(r) {
    if (!r) return '<a href="#logistica" class="eyebrow neutro" style="text-decoration:none">← Logística</a><div class="vazio"><h3>Rota indisponível</h3><p>Foi eliminada ou ainda está a carregar.</p></div>';
    const partida = r.partida, fim = r.voltar ? r.partida : r.fim;
    const pontos = [partida, ...r.paragens].concat(fim ? [fim] : []);
    const links = ligacoesGoogle(pontos);
    const semLocal = r.paragens.filter((p) => p.lat == null);
    let h = '<a href="#logistica" class="eyebrow neutro" style="text-decoration:none" data-acao="log-tab" data-tab="rotas">← Rotas</a>';
    h += '<div class="cab"><div><div class="eyebrow neutro">' + esc(diaLongo(r.data)) + "</div><h1>" + esc(r.titulo || "Rota") + '</h1><p class="sub-cab">' + nPar(r.paragens.length) + " · " + km(r.distancia_m) + " · cerca de " + tempo(r.duracao_s) + " a conduzir" +
      (r.voltar ? " · volta a " + esc(partida?.nome || "partida") : fim ? " · termina em " + esc(fim.nome) : "") + '</p></div><div class="acts">' +
      (r.estado === "planeada" ? '<button class="btn pri" data-acao="rota-estado" data-id="' + r.id + '" data-v="em_curso">Começar rota</button>' : r.estado === "em_curso" ? '<button class="btn pri" data-acao="rota-estado" data-id="' + r.id + '" data-v="concluida">Concluir rota</button>' : "") +
      '<button class="btn sec" data-acao="rota-recalcular" data-id="' + r.id + '">Recalcular</button><button class="btn perigo-sec" data-acao="rota-apagar" data-id="' + r.id + '">' + I.lixo + "Eliminar</button></div></div>";
    if (G.confirmarRota === r.id) h += '<div class="aviso erro" style="justify-content:space-between;flex-wrap:wrap">Eliminar esta rota? As encomendas «em rota» voltam a «pronta».<span class="acts"><button class="btn sec" data-acao="rota-apagar-nao">Manter</button><button class="btn perigo" data-acao="rota-apagar-sim" data-id="' + r.id + '">Eliminar rota</button></span></div>';
    if (G.aCalcular) h += '<div class="aviso">' + esc(G.aCalcular) + "</div>";
    h += '<div class="rota-nav">' + links.map((l, i) => '<a class="btn pri" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + I.mapa + (links.length > 1 ? "Google Maps · parte " + (i + 1) + " (paragens " + Math.max(1, l.de - 1) + "–" + Math.min(r.paragens.length, l.ate - 1) + ")" : "Abrir a rota no Google Maps") + "</a>").join("") + "</div>";
    if (semLocal.length) h += '<div class="aviso erro">' + semLocal.length + (semLocal.length === 1 ? " paragem não foi encontrada no mapa" : " paragens não foram encontradas no mapa") + " e ficou fora do trajeto: " + esc(semLocal.map((p) => p.nome).join(", ")) + ". Corrige a morada e carrega em Recalcular.</div>";
    h += '<div class="rota-grid"><div id="mapa-rota" class="mapa" data-marca="grupo" role="img" aria-label="Mapa da rota"></div><ol class="paragens">';
    h += '<li class="par inicio"><span class="pino inicio">▶</span><span class="par-t"><b>' + esc(partida?.nome || "Partida") + "</b><small>" + esc(partida?.morada || "") + "</small></span></li>";
    r.paragens.forEach((p, i) => {
      const enc = p.encomenda_id ? G.encomendas[p.encomenda_id] : null;
      h += '<li class="par' + (p.feito ? " feita" : "") + '"><span class="pino' + (p.feito ? " feito" : "") + '">' + (i + 1) + '</span><span class="par-t"><b>' + esc(p.nome) + "</b>" + (p.aproximada ? ' <span class="tag-tipo">morada aproximada</span>' : "") + "<small>" + esc(p.morada || "") + "</small>" +
        (enc ? '<small><button class="c-link" data-acao="enc-abrir" data-id="' + enc.id + '">' + ref(enc) + "</button> · " + esc(enc.itens.map((x) => (x.qtd || 1) + "× " + x.descricao).join(", ")) + (enc.contacto ? " · " + esc(enc.contacto) : "") + "</small>" : "") +
        (p.lat != null ? '<span class="par-nav"><a href="' + navegarGoogle(p) + '" target="_blank" rel="noopener">Maps</a><a href="' + navegarWaze(p) + '" target="_blank" rel="noopener">Waze</a></span>' : "") +
        '</span><button class="chk' + (p.feito ? " on" : "") + '" data-acao="par-feito" data-id="' + r.id + '" data-i="' + i + '" aria-label="' + (p.feito ? "Desmarcar paragem" : "Marcar paragem como feita") + '" aria-pressed="' + !!p.feito + '">' + I.check + "</button></li>";
    });
    if (fim) h += '<li class="par inicio"><span class="pino inicio">■</span><span class="par-t"><b>' + esc(r.voltar ? "Regresso a " + (partida?.nome || "partida") : fim.nome) + "</b></span></li>";
    h += "</ol></div>";
    h += '<p class="nota-tab">Mapa © OpenStreetMap · trajeto calculado por OSRM' + (r.estrada === false ? " (estimativa em linha reta: o serviço de estradas não respondeu)" : "") + ".</p>";
    setTimeout(() => { const el = document.getElementById("mapa-rota"); if (el && !el.dataset.pronto) { el.dataset.pronto = "1"; desenharMapa(el, { partida, paragens: r.paragens, fim: r.voltar ? null : fim, geometria: r.geometria }).catch(() => { el.innerHTML = '<p class="muted" style="padding:16px">Não foi possível carregar o mapa. As ligações para o Google Maps continuam a funcionar.</p>'; }); } }, 0);
    return h;
  }

  /* ---------- Locais ---------- */
  function vistaLocais() {
    let h = '<div class="barra"><div class="periodo"><b>Locais fixos</b><span>Pontos de partida e paragens frequentes. Preenche a morada das barbearias para as poderes juntar às rotas.</span></div><div class="ferr"><button class="btn sec" data-acao="local-novo">' + I.plus + "Novo local</button></div></div>";
    h += '<div class="enc-lista">' + locais().map((l) => '<div class="enc-linha"><div class="enc-abrir local"><span class="enc-ref">' + esc(TIPOS_LOCAL[l.tipo] || "") + '</span><span class="enc-t"><label class="sr" for="lc-n-' + l.id + '">Nome</label><input class="inp" id="lc-n-' + l.id + '" data-local="' + l.id + '" data-campo="nome" value="' + esc(l.nome) + '">' +
      '<label class="sr" for="lc-m-' + l.id + '">Morada</label><input class="inp" id="lc-m-' + l.id + '" data-local="' + l.id + '" data-campo="morada" value="' + esc(l.morada) + '" placeholder="Morada completa com código postal"></span><span class="enc-m">' +
      (l.lat != null ? '<span class="est est-entregue">No mapa</span>' : l.morada ? '<button class="btn sec" data-acao="local-localizar" data-id="' + l.id + '">Localizar</button>' : '<span class="est est-nova">Falta morada</span>') +
      '<button class="ib perigo" data-acao="local-apagar" data-id="' + l.id + '" aria-label="Retirar local">' + I.lixo + "</button></span></div></div>").join("") + "</div>";
    return h;
  }

  /* ============================== Painéis ============================== */
  function painel(a) {
    if (a.tipo === "enc-nova") return painelNova(a);
    if (a.tipo === "rota-nova") return painelRota(a);
    if (a.tipo === "local-novo") return painelLocal();
    const e = G.encomendas[a.id];
    const mold = (c, pe) => '<div class="veu" data-acao="fechar"></div><aside class="painel largo" role="dialog" aria-label="Encomenda" data-marca="grupo"><div class="p-scroll">' + c + "</div>" + (pe ? '<div class="p-pe">' + pe + "</div>" : "") + "</aside>";
    if (!e) return mold('<div class="p-topo"><span class="migalha">Logística</span><button class="ib" data-acao="fechar" aria-label="Fechar">' + I.x + "</button></div>" + (G.estado === "pronto" ? '<div class="vazio"><h3>Encomenda indisponível</h3><p>Foi eliminada ou não tens acesso.</p></div>' : '<div class="esqueleto"><i style="width:60%"></i></div>'));
    const ed = podeEditar(e), trata = podeTratar(), dis = ed ? "" : " disabled";
    const apaga = eGestor(S.eu) || (e.criado_por === S.eu.id && e.estado === "nova");
    let h = '<div class="p-topo"><span class="migalha"><i></i>Logística / ' + ref(e) + '</span><span class="acts">' + (apaga ? '<button class="ib perigo" data-acao="enc-apagar">' + I.lixo + "Eliminar</button>" : "") + '<button class="ib" data-acao="fechar" aria-label="Fechar">' + I.x + "</button></span></div>";
    if (a.confirmar) h += '<div class="aviso erro" style="justify-content:space-between;flex-wrap:wrap">Eliminar a encomenda ' + ref(e) + "?" + '<span class="acts"><button class="btn sec" data-acao="enc-apagar-nao">Manter</button><button class="btn perigo" data-acao="enc-apagar-sim">Eliminar</button></span></div>';
    h += '<h2 style="margin:0">' + esc(e.cliente_nome) + "</h2>";
    h += '<div class="chips">' + cartaoEstado(e) + "<span>" + esc(TIPOS_ENC[e.tipo]) + "</span><span>" + (e.woo_id ? "Loja online · " : "Pedida por " + esc(nomeDe(e.criado_por) || "—") + " ") + haQuanto(e.criado_em) + "</span>" + (e.tipo === "encomenda" && !e.woo_id ? "<span>" + esc(textoEntrega(e)) + "</span>" : "") + (e.venda ? "<span>" + esc(TIPOS_CLI[e.venda.tipo_cliente] || "Cliente") + "</span>" : "") + "</div>";
    if (e.woo_id && !e.fatura_numero && e.estado !== "cancelada") h += '<div class="aviso"><span>Encomenda paga na loja online. Falta a fatura: quem fatura cria-a no Multixop e escreve o número abaixo, em <b>N.º da fatura</b>.</span></div>';
    if (!trata && e.estado !== "nova" && e.criado_por === S.eu.id && ATIVOS.includes(e.estado)) h += '<div class="aviso">A Logística já está a tratar desta encomenda. Para mudar alguma coisa, fala com a Logística ou cancela-a.</div>';
    // passos de estado
    if (!trata && podeEntregar() && entregavel(e)) h += '<div class="acts"><button class="btn pri" data-acao="enc-estado" data-id="' + e.id + '" data-v="entregue">' + I.check + "Marcar como entregue</button>" + (e.estado === "pronta" ? '<button class="btn sec" data-acao="rota-nova" data-enc="' + e.id + '">' + I.mapa + "Planear rota</button>" : "") + "</div>";
    if (!trata && e.estado === "entregue" && podeEntregar()) h += '<div class="acts"><button class="btn sec" data-acao="enc-estado" data-id="' + e.id + '" data-v="em_rota">Afinal não foi entregue</button></div>';
    if (trata) {
      const passos = [["nova", "Nova"], ["em_preparacao", "Em preparação"], ["pronta", "Pronta"], ["em_rota", "Em rota"], ["entregue", "Entregue"]];
      h += '<div class="passos" role="group" aria-label="Estado">' + passos.map(([k, r]) => '<button data-acao="enc-estado" data-id="' + e.id + '" data-v="' + k + '" aria-pressed="' + (e.estado === k) + '">' + r + "</button>").join("") + "</div>";
    }
    // artigos
    const prep = e.itens.filter((i) => i.preparado).length;
    const ligados = e.itens.filter((i) => i.produto_id && nomeStock(i.produto_id) && S.stk.produtos[i.produto_id].quantidade != null);
    if (e.stock_movido && Object.keys(e.stock_movido).length) h += '<p class="enc-stock-nota ok">' + I.stock + "Saiu do stock: " + esc(Object.entries(e.stock_movido).map(([k, q]) => q + "× " + (nomeStock(k) || "produto")).join(", ")) + ". Se a encomenda for cancelada, volta a entrar.</p>";
    else if (ligados.length && ["nova", "em_preparacao"].includes(e.estado)) h += '<p class="enc-stock-nota">' + I.stock + "Quando ficar pronta, sai do stock: " + esc(ligados.map((i) => (i.qtd || 1) + "× " + nomeStock(i.produto_id)).join(", ")) + ".</p>";
    h += '<section class="p-sec"><h3>Artigos <span class="mono">' + prep + "/" + e.itens.length + " preparados</span></h3>";
    e.itens.forEach((it) => {
      h += '<div class="cl-item' + (it.preparado ? " feito" : "") + '"><button class="chk' + (it.preparado ? " on" : "") + '" data-acao="enc-item" data-item="' + it.id + '" aria-label="' + (it.preparado ? "Desmarcar artigo" : "Marcar artigo como preparado") + '"' + (trata ? "" : " disabled") + ">" + I.check + "</button>" +
        '<input type="number" class="inp qtd" id="ei-q-' + it.id + '" data-item="' + it.id + '" data-campo="qtd" min="0" step="1" value="' + esc(it.qtd) + '" aria-label="Quantidade"' + dis + '><input type="text" id="ei-d-' + it.id + '" data-item="' + it.id + '" data-campo="descricao" value="' + esc(it.descricao) + '" aria-label="Artigo"' + dis + ">" +
        (it.oferta ? '<span class="ne-oferta-tag">Oferta</span>' : "") + (ed ? '<button class="ib x" data-acao="enc-item-apagar" data-item="' + it.id + '" aria-label="Remover artigo">' + I.x + "</button>" : "") + "</div>" + linhaStock(e, it, trata);
    });
    if (ed) h += '<label class="cl-add">' + I.plus + '<span class="sr">Adicionar artigo</span><input id="enc-novoitem" placeholder="Adicionar artigo (ex.: 6 CLAY) e carregar em Enter" autocomplete="off" list="lista-produtos"></label>' + listaProdutos();
    h += "</section>";
    if (e.venda) h += blocoVenda(e);
    // dados
    const pessoasLog = ativos().filter((p) => ["logistica", "comercial"].includes(p.departamento_id) || eGestor(p));
    h += '<div class="props">' +
      '<label for="enc-tipo">Tipo</label><select id="enc-tipo"' + dis + ">" + Object.entries(TIPOS_ENC).map(([k, r]) => '<option value="' + k + '"' + (e.tipo === k ? " selected" : "") + ">" + r + "</option>").join("") + "</select>" +
      '<label for="enc-prio">Prioridade</label><select id="enc-prio"' + dis + ">" + Object.entries(PRIORIDADES).map(([k, r]) => '<option value="' + k + '"' + (e.prioridade === k ? " selected" : "") + ">" + r + "</option>").join("") + "</select>" +
      '<label for="enc-data">Para quando</label><input id="enc-data" type="date" value="' + esc(e.data_prevista || "") + '"' + dis + ">" +
      '<label for="enc-resp">Quem entrega</label>' + (trata
        ? '<select id="enc-resp"><option value="">Logística (qualquer pessoa)</option>' + pessoasLog.map((p) => '<option value="' + p.id + '"' + (e.responsavel_id === p.id ? " selected" : "") + ">" + esc(p.nome) + "</option>").join("") + "</select>"
        : '<select id="enc-resp"' + (podeEntregar() && ATIVOS.includes(e.estado) && (!e.responsavel_id || e.responsavel_id === S.eu.id) ? "" : " disabled") + '><option value="">Logística (qualquer pessoa)</option><option value="' + S.eu.id + '"' + (e.responsavel_id === S.eu.id ? " selected" : "") + ">Eu (" + esc(S.eu.nome || "") + ")</option>" +
          (e.responsavel_id && e.responsavel_id !== S.eu.id ? '<option value="' + e.responsavel_id + '" selected>' + esc(nomeDe(e.responsavel_id) || "—") + "</option>" : "") + "</select>") +
      '<label for="enc-cliente">Cliente</label><input id="enc-cliente" value="' + esc(e.cliente_nome) + '"' + dis + ">" +
      '<label for="enc-contacto">Contacto</label><input id="enc-contacto" type="tel" value="' + esc(e.contacto) + '"' + dis + ">" +
      (e.envio?.email || (ed && e.tipo === "encomenda") ? '<label for="enc-email">Email</label><input id="enc-email" type="email" value="' + esc(e.envio?.email || "") + '"' + dis + ">" : "") +
      '<label for="enc-morada">Morada</label><input id="enc-morada" value="' + esc(e.morada) + '" placeholder="Com código postal, para a rota"' + dis + ">" +
      (e.lat != null ? '<span class="ajuda"><a href="' + navegarGoogle(e) + '" target="_blank" rel="noopener">Abrir no Google Maps</a> · <a href="' + navegarWaze(e) + '" target="_blank" rel="noopener">Waze</a></span>' : "") +
      '<label for="enc-fatnum">N.º da fatura</label><input id="enc-fatnum" value="' + esc(e.fatura_numero) + '" placeholder="Ex.: Fac 26DNT/512"' + dis + ">" +
      ("transportadora" in e ? '<label for="enc-transp">Transporte</label><select id="enc-transp"' + (ed || trata || podeEntregar() ? "" : " disabled") + ">" +
        [["", "Entrega nossa"], ["nacex", "Nacex"], ["levanta", "O cliente levanta"]].map(([k, r]) => '<option value="' + k + '"' + ((e.transportadora || "") === k ? " selected" : "") + ">" + r + "</option>").join("") + "</select>" : "") +
      "</div>";
    if (e.transportadora === "nacex") h += blocoNacex(e);
    h += '<section class="p-sec"><h3>Fatura</h3><div class="acts">' + (e.fatura_ficheiro ? '<button class="btn sec" data-acao="enc-fatura-ver">' + I.nota + "Abrir " + esc(e.fatura_nome || "fatura") + "</button>" : '<span class="muted">Sem ficheiro anexado.</span>') +
      (ed || trata ? '<label class="btn sec" for="enc-fatura">' + I.plus + (e.fatura_ficheiro ? "Substituir" : "Anexar fatura (PDF ou foto)") + '</label><input id="enc-fatura" type="file" accept="application/pdf,image/*" hidden>' : "") + "</div></section>";
    h += '<section class="p-sec"><h3>Notas</h3><textarea id="enc-notas" class="notas" placeholder="Horário de entrega, a quem entregar, cuidados…"' + dis + ">" + esc(e.notas) + "</textarea></section>";
    if (e.estado !== "cancelada" && (ed || (e.criado_por === S.eu.id && ATIVOS.includes(e.estado)))) h += '<div class="acts"><button class="btn perigo-sec" data-acao="enc-estado" data-id="' + e.id + '" data-v="cancelada">Cancelar encomenda</button></div>';
    const pe = "<span>" + (e.entregue_em ? "Entregue por " + esc(nomeDe(e.entregue_por) || "—") + " " + haQuanto(e.entregue_em) : e.atualizado_por ? "Alterada por " + esc(nomeDe(e.atualizado_por) || "—") + " " + haQuanto(e.atualizado_em) : "") + "</span>";
    return mold(h, pe);
  }
  /* ---------- resumo da venda (preços da altura em que a encomenda foi feita) ---------- */
  function blocoVenda(e) {
    const vd = e.venda, v = vendaPf();
    const pagos = e.itens.filter((i) => !i.oferta && i.preco != null), ofertas = e.itens.filter((i) => i.oferta);
    let h = '<section class="p-sec"><h3>Venda <span class="mono">' + esc(TIPOS_CLI[vd.tipo_cliente] || "") + (v ? " · " + esc(v.curtoEsc(vd.escalao)) : "") + '</span></h3><div class="tabela-scroll"><table class="crm-tabela ne-venda"><thead><tr><th>Artigo</th><th class="n">Qtd.</th><th class="n">Preço</th><th class="n">Total</th></tr></thead><tbody>' +
      pagos.map((i) => "<tr><td>" + esc(i.descricao) + '</td><td class="n">' + esc(i.qtd) + '</td><td class="n">' + eur2(i.preco) + '</td><td class="n">' + eur2(v ? v.totalLinha(i.qtd, i.preco, vd.iva ?? 23) : r2((+i.qtd || 0) * i.preco)) + "</td></tr>").join("") +
      ofertas.map((i) => "<tr><td>" + esc(i.descricao) + ' <span class="ne-oferta-tag">Oferta</span></td><td class="n">' + esc(i.qtd) + '</td><td class="n">—</td><td class="n">0,00 €</td></tr>').join("") + "</tbody></table></div>";
    const sem = e.itens.filter((i) => !i.oferta && i.preco == null);
    if (sem.length) h += '<p class="muted">Sem preço: ' + esc(sem.map((i) => i.qtd + "× " + i.descricao).join(", ")) + ".</p>";
    if (v) h += v.htmlTotais({ itens: pagos.map((i) => ({ codigo: i.codigo || null, qtd: +i.qtd || 0, preco: +i.preco })), escalao: vd.escalao, parceria: vd.parceria || "", desc_embaixador: vd.desc_pct || 0, iva: vd.iva ?? 23, estado: "faturada" });
    else h += '<div class="pf-totais"><div><span>Total sem IVA</span><b>' + eur2(vd.total_sem_iva) + '</b></div><div class="tot"><span>Total</span><b>' + eur2(vd.total) + "</b></div></div>";
    return h + "</section>";
  }

  /* ---------- envio pela Nacex: ficha para copiar para o portal e tracking ---------- */
  // Morada de envio: a da ficha do cliente (proforma) ou a da encomenda, com o código postal e a localidade em qualquer ordem
  function moradaEnvio(e) {
    const v = e.envio || {}, p = partirMorada(v.morada || e.morada), q = v.morada ? partirMorada(e.morada) : { cp: "", localidade: "" };
    return { rua: p.rua, cp: normalizarCp(v.cp) || p.cp || q.cp, localidade: v.localidade || p.localidade || q.localidade || S.crm?.clientes?.[e.crm_cliente_id]?.concelho || "" };
  }
  function dadosEnvio(e) {
    const v = e.envio || {}, m = moradaEnvio(e);
    return [["Serviço", v.servico || "27"], ["Nome", v.nome || e.cliente_nome], ["Telefone", v.telefone || e.contacto], ["Telemóvel", v.telemovel || ""],
      ["Morada", m.rua], ["Código postal", m.cp], ["Email", v.email || ""], ["Referência", ref(e) + (e.fatura_numero ? " · " + e.fatura_numero : "")]];
  }
  // Estados da Nacex em português
  const NX_EST = { DOCUMENTADO: "Envio criado, à espera de recolha", RECOGIDO: "Recolhido pela Nacex", TRANSITO: "Em trânsito", REPARTO: "Em distribuição", OK: "Entregue", INCIDENCIA: "Incidência" };
  function blocoNacex(e) {
    const pode = podeEntregar() || podeTratar(), nx = e.nacex, ocupado = G.nxOcupado === e.id;
    let h = '<section class="p-sec nacex"><h3>Envio pela Nacex</h3>';
    if (nx && nx.expe_codigo) {
      const est = nx.estado || "DOCUMENTADO";
      h += (nx.cancelar_erro ? '<div class="aviso"><span>A encomenda foi cancelada, mas a Nacex não aceitou cancelar o envio: ' + esc(nx.cancelar_erro) + '. Cancela-o no portal da Nacex ou liga para a agência.</span></div>' : "") +
        (nx.teste ? '<div class="aviso"><span>A ligação à Nacex ainda está em <b>modo de testes</b>: este envio não é real. Quando a Nacex ativar o modo real, cancela-o e cria-o de novo.</span></div>' : "") +
        '<div class="nx-envio"><div class="nx-est nx-' + esc(est.toLowerCase()) + '"><i></i><b>' + esc(NX_EST[est] || est) + "</b>" + (nx.estado_data ? "<small>" + esc(nx.estado_data) + (nx.estado_obs ? " · " + esc(nx.estado_obs) : "") + "</small>" : "") + "</div>" +
        '<div class="nx-campos">' + [["Carta de porte", nx.albaran], ["Serviço", nx.servico], ["Entrega prevista", nx.data_prevista], ["Volumes", nx.volumes + (nx.volumes == 1 ? " volume" : " volumes") + " · " + String(nx.peso).replace(".", ",") + " kg"], ["Agência de entrega", nx.agencia_entrega]]
          .filter(([, v]) => v).map(([r, v]) => '<div class="nx-linha"><span>' + r + "</span><b>" + esc(v) + "</b><i></i></div>").join("") + "</div></div>" +
        '<div class="acts">' + (pode && G.imp.remota && G.imp.remota !== G.imp.local ? '<button class="btn pri" data-acao="nx-fila"' + (ocupado ? " disabled" : "") + ">" + I.nota + "Mandar para a impressora</button>" : "") +
        (pode ? '<button class="btn ' + (G.imp.remota && G.imp.remota !== G.imp.local ? "sec" : "pri") + '" data-acao="nx-etiqueta"' + (ocupado ? " disabled" : "") + ">" + (G.imp.remota && G.imp.remota !== G.imp.local ? "" : I.nota) + "Imprimir etiqueta</button>" +
          '<button class="btn sec" data-acao="nx-etiqueta-pdf"' + (ocupado ? " disabled" : "") + ">Abrir PDF</button>" : "") +
        (nx.seguimento ? '<a class="btn sec" href="' + esc(nx.seguimento) + '" target="_blank" rel="noopener">' + I.out + "Seguimento na Nacex</a>" : "") +
        (pode ? '<button class="btn sec" data-acao="nx-estado"' + (ocupado ? " disabled" : "") + ">Atualizar estado</button>" : "") + "</div>" +
        (pode && !["OK"].includes(est) ? (G.nxCancelar === e.id
          ? '<div class="aviso aviso-acao"><span>Cancelar o envio ' + esc(nx.albaran) + ' na Nacex?</span><span class="acts"><button class="btn perigo" data-acao="nx-cancelar-sim">Cancelar envio</button><button class="btn sec" data-acao="nx-cancelar-nao">Voltar</button></span></div>'
          : '<div class="acts"><button class="btn perigo-sec" data-acao="nx-cancelar">Cancelar envio na Nacex</button></div>') : "");
      return h + "</section>";
    }
    if (pode && e.estado !== "cancelada") {
      h += '<p class="muted">A Central cria o envio na Nacex (serviço ' + esc(dadosEnvio(e)[0][1]) + ") com os dados abaixo e devolve a etiqueta pronta a imprimir e o tracking.</p>" +
        '<div class="nx-campos">' + dadosNacex(e).map(([r, v]) => '<div class="nx-linha"><span>' + r + "</span><b" + (v ? "" : ' class="falta"') + ">" + esc(v || "em falta") + "</b><i></i></div>").join("") + "</div>" +
        '<div class="nx-criar"><label>Volumes<input id="nx-vol" type="number" min="1" max="99" value="1" inputmode="numeric"></label>' +
        '<label>Peso total (kg)<input id="nx-peso" type="number" min="0.1" step="0.1" value="1" inputmode="decimal"></label>' +
        '<button class="btn pri" data-acao="nx-criar"' + (ocupado ? " disabled" : "") + ">" + (ocupado ? "A criar o envio…" : "Criar envio Nacex") + "</button></div>";
    }
    // Sem ligação ou para fazer à mão: ficha para copiar para o portal e campo de tracking
    h += '<details class="nx-manual"' + (pode && e.estado !== "cancelada" ? "" : " open") + '><summary>Fazer no portal da Nacex, à mão</summary>' +
      '<p class="muted">No portal: <b>myNacex → Documentar envio</b>, escolhe o código de cliente guardado, a data de hoje e o <b>serviço ' + esc(dadosEnvio(e)[0][1]) + "</b>. Copia os dados abaixo e carrega em <b>Guardar</b>. " +
      "Depois, em <b>myNacex → Gestão</b>, abre o envio e copia o número de tracking.</p>" +
      '<div class="nx-campos">' + dadosEnvio(e).map(([r, v], i) => '<div class="nx-linha"><span>' + r + "</span><b" + (v ? "" : ' class="falta"') + ">" + esc(v || "em falta") + "</b>" +
        (v ? '<button class="ib" data-acao="enc-copiar" data-i="' + i + '" aria-label="Copiar ' + esc(r) + '">Copiar</button>' : "<i></i>") + "</div>").join("") + "</div>" +
      '<div class="acts"><a class="btn sec" href="https://www.nacex.com/irGestionEnvio.do" target="_blank" rel="noopener">' + I.out + "Abrir o portal da Nacex</a></div>" +
      '<div class="campo"><label for="enc-tracking">Número de tracking</label><input id="enc-tracking" value="' + esc(e.tracking || "") + '" placeholder="Cola aqui o tracking da Nacex" autocomplete="off"' + (pode ? "" : " disabled") + ">" +
      '<span class="ajuda">Quando guardas o tracking, quem fatura recebe o aviso para imprimir a etiqueta e entregá-la à Logística.</span></div></details>';
    return h + "</section>";
  }
  // Dados que seguem para a Nacex (a localidade vem da ficha do cliente ou do que vem depois do código postal na morada)
  function dadosNacex(e) {
    const d = dadosEnvio(e);
    return [d[1], d[2], d[3], d[4], d[5], ["Localidade", moradaEnvio(e).localidade], d[6]];
  }
  // Etiqueta: no computador vai direta para a janela de impressão (ou imprime sozinha, se o Chrome estiver em modo de impressão automática);
  // no telemóvel, ou se a impressão não abrir, abre o PDF
  const telemovel = () => matchMedia("(pointer: coarse)").matches && innerWidth <= 820;
  function pdfUrl(base64) {
    const bin = atob(base64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([u8], { type: "application/pdf" }));
  }
  function abrirPdf(base64, nome) {
    const url = pdfUrl(base64);
    const w = window.open(url, "_blank");
    if (!w) { const a = document.createElement("a"); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  function imprimirPdf(base64, nome, estacao) {
    if (!estacao && telemovel()) { abrirPdf(base64, nome); return; }
    const url = pdfUrl(base64);
    document.getElementById("nx-impressao")?.remove();
    const f = document.createElement("iframe");
    f.id = "nx-impressao"; f.title = "Etiqueta Nacex"; f.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0";
    f.onload = () => setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch { abrirPdf(base64, nome); } }, 300);
    f.src = url; document.body.appendChild(f);
    setTimeout(() => { URL.revokeObjectURL(url); f.remove(); }, 120000);
  }
  async function nacex(acao, e, extra) {
    if (!api.nacex) { toast("A app foi atualizada a meio. Recarrega a página.", true); return; }
    G.nxOcupado = e.id; G.nxCancelar = null; renderPainel(true);
    try {
      const r = await api.nacex(acao, { id: e.id, ...(extra || {}) });
      const atual = G.encomendas[e.id];
      if (acao === "criar" && atual) { G.encomendas[e.id] = { ...atual, nacex: r.nacex, tracking: r.nacex.albaran, transportadora: "nacex" }; toast(r.nacex.teste ? "Envio de teste criado na Nacex" : "Envio criado na Nacex · " + r.nacex.albaran); }
      if (acao === "estado" && atual) { G.encomendas[e.id] = { ...atual, nacex: r.nacex, estado: r.estado || atual.estado }; toast("Estado atualizado"); }
      if (acao === "cancelar" && atual) { G.encomendas[e.id] = { ...atual, nacex: null, tracking: "" }; toast("Envio cancelado na Nacex"); }
      let naEstacao = null;
      if (acao === "criar" && r.pdf && api.impressao) { await estadoImpressao(); naEstacao = G.imp.remota; }
      if (naEstacao) toast("Etiqueta enviada para a impressora («" + naEstacao + "»)");
      else if (r.pdf) (extra?.abrir ? abrirPdf : imprimirPdf)(r.pdf, "Etiqueta-" + ref(e) + ".pdf");
    } catch (err) { falha(err); }
    G.nxOcupado = null; agendarRender(); renderPainel(true);
  }
  // Ao abrir a Logística, pede à Nacex o estado dos envios em curso (no máximo de 30 em 30 minutos)
  let nxVisto = 0;
  /* ---------- impressão automática das etiquetas ---------- */
  async function estadoImpressao() {
    if (!api.impressao) return;
    G.imp.vistoEm = Date.now();
    try { const r = await api.impressao.estado(); G.imp.remota = r?.estacao || null; } catch { G.imp.remota = null; }
    if (G.imp.local && !lerEst()) pararEstacao(false);
    agendarRender(); if (S.aberto?.tipo === "encomenda") renderPainel();
  }
  function arrancarEstacao() {
    const nome = lerEst();
    if (!nome || !api.impressao || !podeEncomendas(S.eu) || telemovel()) return;
    pararEstacao(false); G.imp.local = nome;
    const bater = () => api.impressao.batimento(nome).catch(() => null);
    bater(); IMP.bater = setInterval(bater, 60000);
    IMP.desl = api.impressao.subscrever(() => processarFila());
    IMP.ronda = setInterval(processarFila, 30000);
    setTimeout(processarFila, 2500);
  }
  function pararEstacao(esquecer) {
    clearInterval(IMP.bater); clearInterval(IMP.ronda); IMP.bater = IMP.ronda = null;
    if (IMP.desl) { IMP.desl(); IMP.desl = null; }
    if (esquecer && G.imp.local) { const n = G.imp.local; try { localStorage.removeItem(CHAVE_EST); } catch {} api.impressao?.desligar(n).catch(() => null); }
    G.imp.local = null;
  }
  async function processarFila() {
    if (IMP.ocupado || !G.imp.local) return;
    IMP.ocupado = true;
    try {
      for (let i = 0; i < 20; i++) {
        const job = await api.impressao.reclamar(G.imp.local);
        if (!job) break;
        const rf = "E-" + String(job.numero || 0).padStart(4, "0");
        let erro = null;
        if (job.tipo === "teste") {
          try { imprimirTeste(job); } catch (e) { erro = e?.message || String(e); }
          await api.impressao.concluir(job.id, erro).catch(() => null);
          G.imp.ultima = { ref: "etiqueta de teste", hora: new Date(), erro }; agendarRender();
          await new Promise((ok) => setTimeout(ok, 8000));
          continue;
        }
        try {
          const r = await api.nacex("etiqueta", { id: job.encomenda_id });
          if (!r?.pdf) throw new Error("A Nacex não devolveu a etiqueta.");
          imprimirPdf(r.pdf, "Etiqueta-" + rf + ".pdf", true);
        } catch (e) { erro = e?.message || String(e); }
        await api.impressao.concluir(job.id, erro).catch(() => null);
        G.imp.ultima = { ref: rf, hora: new Date(), erro };
        agendarRender();
        await new Promise((ok) => setTimeout(ok, 8000)); // deixa a etiqueta sair antes da seguinte
      }
    } catch { /* tenta outra vez na próxima ronda */ }
    IMP.ocupado = false;
  }
  // Etiqueta de teste (10 × 15 cm) em PDF, impressa pelo mesmo caminho das etiquetas da Nacex
  function pdfTeste(job) {
    const h = new Date(job.pedido_em || Date.now()).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
    const d = new Date(job.pedido_em || Date.now()).toLocaleDateString("pt-PT");
    // só caracteres latinos (WinAnsi); o resto passa a «?»
    const lat = (t) => String(t).replace(/[^\x20-\x7e\xa0-\xff]/g, "?").replace(/([\\()])/g, "\\$1");
    const txt = (f, t, x, y, linha) => "BT /" + f + " " + t + " Tf " + x + " " + y + " Td (" + lat(linha) + ") Tj ET\n";
    let c = "0 g 0 G 6 w 3 3 277.46 419.2 re S\n";
    c += txt("F1", 30, 22, 372, "CENTRAL 26");
    c += txt("F1", 18, 22, 336, "Etiqueta de teste");
    c += txt("F2", 12, 22, 300, "Pedida por " + String(job.por || "-").slice(0, 28));
    c += txt("F2", 12, 22, 283, "em " + d + " \u00e0s " + h + ".");
    c += txt("F2", 12, 22, 250, "Se esta etiqueta saiu sozinha e se");
    c += txt("F2", 12, 22, 234, "l\u00ea bem, a impress\u00e3o autom\u00e1tica das");
    c += txt("F2", 12, 22, 218, "etiquetas da Nacex est\u00e1 a funcionar.");
    c += "22 120 239.46 60 re f\n";
    c += txt("F2", 11, 22, 100, "O ret\u00e2ngulo acima deve sair bem preto.");
    c += txt("F2", 11, 22, 60, "Pode deitar fora.");
    const obj = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 283.46 425.2] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
      "<< /Length " + c.length + " >>\nstream\n" + c + "endstream",
    ];
    let pdf = "%PDF-1.4\n"; const pos = [];
    obj.forEach((o, k) => { pos.push(pdf.length); pdf += (k + 1) + " 0 obj\n" + o + "\nendobj\n"; });
    const xref = pdf.length;
    pdf += "xref\n0 " + (obj.length + 1) + "\n0000000000 65535 f \n" + pos.map((p) => String(p).padStart(10, "0") + " 00000 n \n").join("");
    pdf += "trailer\n<< /Size " + (obj.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
    return btoa(pdf);
  }
  function imprimirTeste(job) { imprimirPdf(pdfTeste(job), "Etiqueta-teste.pdf", true); }
  function blocoEstacao() {
    if (!api.impressao || !(podeTratar() || eGestor(S.eu))) return "";
    if (telemovel()) return G.imp.remota ? '<section class="imp-est"><div class="imp-txt"><b>As etiquetas saem no computador «' + esc(G.imp.remota) + '»</b><span>Cada envio criado na Nacex é impresso lá sozinho.</span></div><button class="btn sec" data-acao="imp-teste">Enviar etiqueta de teste</button></section>' : "";
    const im = G.imp, hora = (d) => d.toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
    let h = '<section class="imp-est' + (im.local ? " on" : "") + '"><div class="imp-txt">';
    if (im.local) {
      h += "<b>Este computador imprime as etiquetas da Nacex</b><span>Estação «" + esc(im.local) + "». Deixa esta janela da Central aberta. Cada envio criado na Nacex, também no telemóvel, sai aqui sozinho." +
        (im.ultima ? " Última: " + esc(im.ultima.ref) + " às " + hora(im.ultima.hora) + (im.ultima.erro ? ' <em class="erro">(falhou: ' + esc(im.ultima.erro) + ")</em>" : "") : "") + "</span></div>" +
        '<button class="btn sec" data-acao="imp-teste">Imprimir etiqueta de teste</button><button class="btn sec" data-acao="imp-desligar">Desligar</button>';
    } else {
      h += (im.remota ? "<b>As etiquetas saem no computador «" + esc(im.remota) + "»</b><span>Quando alguém cria um envio na Nacex, a etiqueta é impressa lá sozinha.</span>"
        : "<b>Impressão automática das etiquetas</b><span>Liga num computador ao lado da impressora de etiquetas: cada envio criado na Nacex, também no telemóvel, passa a sair lá sozinho.</span>") +
        '</div><label class="imp-nome"><span class="sr">Nome deste computador</span><input id="imp-nome" value="Logística" maxlength="40" placeholder="Nome deste computador"></label>' +
        (im.remota ? '<button class="btn sec" data-acao="imp-teste">Enviar etiqueta de teste</button>' : "") +
        '<button class="btn ' + (im.remota ? "sec" : "pri") + '" data-acao="imp-ligar">' + (im.remota ? "Usar este computador" : "Ligar neste computador") + "</button>";
    }
    h += '<details class="imp-ajuda"><summary>Imprimir sem a janela de impressão</summary><p class="muted">Neste computador, põe a impressora de etiquetas como <b>predefinida</b> e abre a Central por um atalho do Chrome com <code>--kiosk-printing</code> no fim do campo «Destino» (botão direito no atalho → Propriedades). Sem isto, o Chrome mostra a janela de impressão e basta carregar em Imprimir. Papel de 100 × 150 mm, tamanho real.</p></details>';
    return h + "</section>";
  }

  function atualizarNacex() {
    if (!api.nacex || !podeEntregar() || Date.now() - nxVisto < 30 * 60000) return;
    if (!encomendas().some((e) => e.nacex?.expe_codigo && !["entregue", "cancelada"].includes(e.estado))) return;
    nxVisto = Date.now();
    api.nacex("atualizar", {}).then((r) => { if (r?.mudaram) { G.estado = "por-carregar"; carregar(); } }).catch(() => { /* tenta na próxima vez */ });
  }

  /* ---------- ligação aos Stocks da TwentySix ---------- */
  function produtosStock() {
    const T = S.stk;
    if (!T) return [];
    if (T.estado === "por-carregar") stk()?.carregar();
    return T.estado === "pronto" ? Object.values(T.produtos).filter((p) => p.ativo) : [];
  }
  const tamanho = (t) => (String(t).match(/(\d+)\s*ml\b/i) || [])[1] || null;
  // Reconhece o produto do stock a partir do texto do artigo (ex.: «6 SPARK», «Shampoo Hack 1000ML», «Golas pretas»)
  function ligarProduto(descricao) {
    const prods = produtosStock(); if (!prods.length || !descricao) return null;
    const alvo = normalizar(descricao).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    const exato = prods.find((p) => normalizar(p.nome).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim() === alvo);
    if (exato) return exato.id;
    const palavras = new Set(alvo.split(" ")), tam = tamanho(alvo.replace(/(\d+) ml/g, "$1ml"));
    let melhor = [], nota = 0;
    for (const p of prods) {
      const pal = normalizar(p.nome).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !/^\d+$/.test(w) && w !== "cera" && w !== "ml");
      if (!pal.length || !palavras.has(pal[0])) continue;
      const tp = tamanho(p.nome);
      if (tam && tp && tam !== tp) continue;
      const n = pal.filter((w) => palavras.has(w)).length + (tam && tp === tam ? 2 : 0) + (!tam && tp === "100" ? 0.5 : 0) + (!tam && !tp ? 0.5 : 0);
      if (n > nota) { nota = n; melhor = [p]; } else if (n === nota) melhor.push(p);
    }
    return melhor.length === 1 ? melhor[0].id : null;
  }
  const nomeStock = (id) => S.stk?.produtos?.[id]?.nome;
  function avisoStock(antes, depois) {
    const a = antes || {}, d = depois || {}, saiu = [], voltou = [];
    for (const k of new Set([...Object.keys(a), ...Object.keys(d)])) { const dif = (d[k] || 0) - (a[k] || 0); if (dif > 0) saiu.push(dif + "× " + (nomeStock(k) || "produto")); else if (dif < 0) voltou.push(-dif + "× " + (nomeStock(k) || "produto")); }
    // depois do aviso da mudança de estado, para não se taparem
    setTimeout(() => { if (saiu.length) toast("Saiu do stock: " + saiu.join(", ")); else if (voltou.length) toast("Voltou ao stock: " + voltou.join(", ")); }, 1600);
    stk()?.recarregar?.();
  }
  function listaProdutos(precos) {
    const st = produtosStock().map((p) => p.nome);
    const prods = S.crm?.produtos ? Object.values(S.crm.produtos).map((p) => p.descricao) : [];
    // numa venda, primeiro os produtos com preço na tabela
    const tabela = precos && vendaPf()?.pronto() ? vendaPf().catalogo().map((x) => x.desc) : [];
    const todos = [...new Set([...tabela, ...st, ...prods])];
    if (!todos.length) return "";
    return '<datalist id="lista-produtos">' + todos.slice(0, 700).map((p) => '<option value="' + esc(p) + '">').join("") + "</datalist>";
  }
  function linhaStock(e, it, trata) {
    const prods = produtosStock(); if (!prods.length) return "";
    const p = it.produto_id && S.stk.produtos[it.produto_id];
    const qtd = p ? (p.quantidade == null ? "por contar" : p.quantidade + " " + p.unidade + " em stock") : "";
    if (!trata) return p ? '<div class="cl-stock"><span class="tag-stock">' + I.stock + esc(p.nome) + " · " + esc(qtd) + "</span></div>" : "";
    const cats = [...new Set(prods.map((x) => x.categoria))];
    return '<div class="cl-stock"><label class="sr" for="ei-s-' + it.id + '">Produto do stock</label><select id="ei-s-' + it.id + '" class="sel-stock" data-item="' + it.id + '" data-campo="produto_id">' +
      '<option value="">Não mexe no stock</option>' + cats.map((c) => '<optgroup label="' + esc(c) + '">' + prods.filter((x) => x.categoria === c).sort((a, b) => a.ordem - b.ordem).map((x) => '<option value="' + x.id + '"' + (x.id === it.produto_id ? " selected" : "") + ">" + esc(x.nome) + "</option>").join("") + "</optgroup>").join("") + "</select>" +
      (p ? '<span class="tag-stock' + (p.alerta !== "ok" ? " baixo" : "") + '">' + esc(qtd) + "</span>" : "") + "</div>";
  }
  function clientesCrm() { return S.crm?.clientes ? Object.values(S.crm.clientes).filter((c) => c.tipo !== "interno") : []; }

  // Preços só nas encomendas de produtos feitas por quem vende (Comercial e direção)
  const comPrecos = (n) => podeCrm(S.eu) && (n.tipo || "encomenda") === "encomenda";
  const comOfertas = (n) => (n.tipo || "encomenda") === "encomenda";
  function vendaDe(n, cid) {
    const v = vendaPf(), par = ["influencer", "embaixador"].includes(n.tipo_cli) ? n.tipo_cli : "";
    return { itens: n.itens.filter((i) => i.preco != null && String(i.descricao || "").trim()).map((i) => ({ codigo: i.codigo || null, qtd: Math.max(0, +i.qtd || 0), preco: +i.preco })),
      escalao: n.escalao || "base", parceria: par, desc_embaixador: v ? v.pctPar(par) : 0, iva: v ? +v.cfg().iva : 23, cliente_id: cid || null };
  }
  // código do artigo na tabela de preços: pelo nome da tabela («MIST») ou, se o artigo veio da lista do stock
  // («Mist · Cera 100 ml»), pelo código do MultiXop desse produto do stock (pedido do Wembley, 18/12)
  function codigoArtigo(desc) {
    const v = vendaPf(); if (!v || !String(desc || "").trim()) return null;
    const c = v.codigoDe(desc); if (c) return c;
    const pid = ligarProduto(desc), cm = pid && S.stk?.produtos?.[pid]?.codigo_multixop;
    return cm && v.precoDe(String(cm), "base") != null ? String(cm) : null;
  }
  function precoTabela(n, it) { const v = vendaPf(); return v && it.codigo ? v.precoDe(it.codigo, n.escalao || "base") : null; }
  // volta a ir buscar os preços da tabela (quando muda o escalão ou o artigo), sem mexer nos que foram escritos à mão
  function aplicarPrecos(n) {
    const v = vendaPf(); if (!v) return;
    for (const it of n.itens) { it.codigo = codigoArtigo(it.descricao); if (!it.mudado) it.preco = precoTabela(n, it); }
  }
  function htmlResumoNova(n) {
    const v = vendaPf(); if (!v) return "";
    if (!v.pronto()) return '<div class="esqueleto"><i style="width:40%"></i></div>';
    const comArtigo = n.itens.filter((i) => String(i.descricao || "").trim()), semPreco = comArtigo.filter((i) => i.preco == null);
    const cid = clientesCrm().find((x) => x.nome === (n.cliente_nome || "").trim())?.id;
    return (semPreco.length ? '<p class="ne-aviso">' + (semPreco.length === 1 ? "Um artigo não tem" : semPreco.length + " artigos não têm") + " preço na tabela: escreve o preço ou escolhe o artigo da lista.</p>" : "") +
      v.htmlTotais({ ...vendaDe(n, cid), estado: ["influencer", "embaixador"].includes(n.tipo_cli) ? "sem-patamar" : "rascunho" });
  }
  // total da linha sem IVA, contado como na fatura (ver proformas.js, linhaFatura)
  function totalNova(it) { const v = vendaPf(); return v ? v.totalLinha(it.qtd, it.preco, +v.cfg().iva) : r2((+it.qtd || 0) * it.preco); }

  function linhaNova(n, it, precos, oferta) {
    const id = it.id, tabela = precos && !oferta ? precoTabela(n, it) : null;
    return '<div class="ne-l' + (precos ? "" : " sem-preco") + (oferta ? " oferta" : "") + '">' +
      '<label class="sr" for="ni-q-' + id + '">Quantidade</label><input class="inp qtd q" type="number" min="1" step="1" id="ni-q-' + id + '" data-novo-item="' + id + '" data-campo="qtd" value="' + esc(it.qtd) + '"' + (oferta ? ' data-oferta="1"' : "") + ">" +
      '<label class="sr" for="ni-d-' + id + '">' + (oferta ? "Produto oferecido" : "Artigo") + '</label><input class="inp d" id="ni-d-' + id + '" data-novo-item="' + id + '" data-campo="descricao" value="' + esc(it.descricao) + '" placeholder="' + (oferta ? "Produto oferecido" : "Artigo") + '" list="lista-produtos" autocomplete="off"' + (oferta ? ' data-oferta="1"' : "") + ">" +
      (precos ? (oferta ? '<span class="p ne-oferta-tag">Oferta</span><span class="t mono">0,00 €</span>'
        : '<span class="p ne-preco"><label class="sr" for="ni-p-' + id + '">Preço por unidade, sem IVA</label><input class="inp" id="ni-p-' + id + '" data-novo-item="' + id + '" data-campo="preco" inputmode="decimal" value="' + numIn(it.preco) + '" placeholder="—" autocomplete="off"><i>€</i></span>' +
          '<span class="t mono" id="ni-t-' + id + '">' + (it.preco != null ? eur2(totalNova(it)) : "—") + "</span>" +
          '<small class="ne-tab" id="ni-tab-' + id + '"' + (it.mudado && tabela != null && tabela !== it.preco ? "" : " hidden") + ">Tabela: " + (tabela != null ? eur2(tabela) : "") + "</small>") : "") +
      '<button type="button" class="ib x" data-acao="' + (oferta ? "ne-oferta-apagar" : "ne-item-apagar") + '" data-item="' + id + '" aria-label="Remover"' + (!oferta && n.itens.length < 2 ? " hidden" : "") + ">" + I.x + "</button></div>";
  }

  function painelNova(a) {
    const n = G.nova || (G.nova = { itens: [{ id: uidc(), descricao: "", qtd: 1 }], ofertas: [], entrega: "logistica", novo_cli: true, ...a.pre });
    if (!n.ofertas) n.ofertas = [];
    if (!n.tipo_cli) Object.assign(n, tipoDoCliente(null));
    const cli = clientesCrm(), precos = comPrecos(n), v = vendaPf();
    if (precos && v && !v.pronto()) v.carregar().then(() => { if (S.aberto?.tipo === "enc-nova" && G.nova) { guardarNova(); aplicarPrecos(G.nova); renderPainel(true); } });
    const existe = !!cli.find((x) => x.nome === (n.cliente_nome || "").trim());
    const sel = (id, opcoes, atual) => '<select id="' + id + '">' + opcoes.map(([k, r]) => '<option value="' + k + '"' + (atual === k ? " selected" : "") + ">" + esc(r) + "</option>").join("") + "</select>";
    let c = '<div class="p-topo"><span class="migalha"><i></i>Logística</span><button class="ib" data-acao="fechar" aria-label="Fechar">' + I.x + '</button></div><h2 style="margin:0">Nova encomenda</h2>' +
      '<form class="form" id="form-enc" novalidate><div class="campos-2"><div class="campo"><label for="ne-tipo">Tipo</label>' + sel("ne-tipo", Object.entries(TIPOS_ENC), n.tipo || "encomenda") + "</div>" +
      '<div class="campo"><label for="ne-prio">Prioridade</label>' + sel("ne-prio", Object.entries(PRIORIDADES), n.prioridade || "media") + "</div></div>";
    // cliente
    c += '<fieldset class="ne-bloco"><legend>Cliente</legend>' +
      '<div class="campo"><label for="ne-cliente">Nome do cliente ou destino</label><input id="ne-cliente" required value="' + esc(n.cliente_nome || "") + '" autocomplete="off" placeholder="Ex.: Barbearia do Zela"' + (cli.length ? ' list="lista-clientes"' : "") + ">" +
      (cli.length ? '<datalist id="lista-clientes">' + cli.slice(0, 1500).map((x) => '<option value="' + esc(x.nome) + '">' + esc([x.concelho, x.distrito].filter(Boolean).join(", ")) + "</option>").join("") + '</datalist><span class="ajuda">Ao escolher um cliente do Comercial, os dados são preenchidos.</span>' : "") + "</div>" +
      (podeCrm(S.eu) ? '<label class="chk-txt" id="ne-novo-cli-l"' + (existe || !(n.cliente_nome || "").trim() ? " hidden" : "") + '><input type="checkbox" id="ne-novo-cli"' + (n.novo_cli !== false ? " checked" : "") + "> Guardar como cliente novo no Comercial</label>" : "") +
      '<div class="campos-2"><div class="campo"><label for="ne-contacto">Telefone</label><input id="ne-contacto" type="tel" value="' + esc(n.contacto || "") + '" autocomplete="off"></div>' +
      '<div class="campo"><label for="ne-email">Email</label><input id="ne-email" type="email" value="' + esc(n.email || "") + '" autocomplete="off" placeholder="Para a fatura"></div></div>' +
      '<div class="campo"><label for="ne-rua">Morada (rua e número)</label><input id="ne-rua" value="' + esc(n.rua || "") + '" placeholder="Ex.: Rua de Santa Catarina, 100" autocomplete="off"></div>' +
      '<div class="campos-2 ne-cp"><div class="campo"><label for="ne-cp">Código postal</label><input id="ne-cp" value="' + esc(n.cp || "") + '" inputmode="numeric" placeholder="4400-000" autocomplete="off"></div>' +
      '<div class="campo"><label for="ne-loc">Localidade</label><input id="ne-loc" value="' + esc(n.localidade || "") + '" placeholder="Ex.: Vila Nova de Gaia" autocomplete="off"></div></div>' +
      (precos ? '<div class="campos-2"><div class="campo"><label for="ne-tipocli">Tipo de cliente</label>' + sel("ne-tipocli", Object.entries(TIPOS_CLI), n.tipo_cli) + "</div>" +
        '<div class="campo"><label for="ne-esc">Preço</label>' + sel("ne-esc", ESC_TIPO[n.tipo_cli].map((k) => [k, v ? v.nomeEsc(k) : k]), n.escalao) +
        (["influencer", "embaixador"].includes(n.tipo_cli) && v ? '<span class="ajuda">Preço profissional com ' + esc(String(v.pctPar(n.tipo_cli)).replace(".", ",")) + "% de desconto de " + n.tipo_cli + ".</span>" : "") + "</div></div>" : "") +
      "</fieldset>";
    // artigos
    c += '<fieldset class="ne-bloco"><legend>Artigos</legend>' + (precos ? '<div class="ne-l ne-cab" aria-hidden="true"><span class="q">Qtd.</span><span class="d">Artigo</span><span class="p">Preço un.</span><span class="t">Total</span><span></span></div>' : "") +
      '<div class="ne-itens">' + n.itens.map((it) => linhaNova(n, it, precos, false)).join("") + "</div>" + listaProdutos(precos) +
      '<button type="button" class="btn sec" data-acao="ne-item">' + I.plus + "Mais um artigo</button>" +
      (comOfertas(n) ? '<div class="ne-ofertas"><span class="rot">Ofertas</span>' + (n.ofertas.length ? '<div class="ne-itens">' + n.ofertas.map((it) => linhaNova(n, it, precos, true)).join("") + "</div>" : '<p class="muted">Produtos que vão de oferta ao cliente: a Logística prepara-os com a encomenda.</p>') +
        '<button type="button" class="btn sec" data-acao="ne-oferta">' + I.plus + "Juntar oferta</button></div>" : "") +
      (precos ? '<div id="ne-resumo" class="ne-resumo">' + htmlResumoNova(n) + '</div><p class="muted ne-nota">Preços sem IVA, da tabela de preços do Comercial. Este resumo não é a fatura.</p>' : "") +
      "</fieldset>";
    // entrega
    c += '<fieldset class="ne-bloco"><legend>Entrega</legend><div class="campos-2"><div class="campo"><label for="ne-entrega">Quem entrega</label>' + sel("ne-entrega", Object.entries(ENTREGA), n.entrega || "logistica") +
      (n.entrega === "eu" ? '<span class="ajuda">A Logística prepara a encomenda e avisa-te quando estiver pronta.</span>' : n.entrega === "nacex" ? '<span class="ajuda">A Logística prepara a encomenda e cria o envio na Nacex.</span>' : "") + "</div>" +
      '<div class="campo"><label for="ne-data">Para quando</label><input id="ne-data" type="date" value="' + esc(n.data_prevista || "") + '"></div></div></fieldset>';
    c += '<div class="campos-2"><div class="campo"><label for="ne-fatnum">N.º da fatura</label><input id="ne-fatnum" value="' + esc(n.fatura_numero || "") + '" placeholder="Ex.: Fac 26DNT/512" autocomplete="off"></div>' +
      '<div class="campo"><label for="ne-fatura">Ficheiro da fatura</label><input id="ne-fatura" type="file" accept="application/pdf,image/*"><span class="ajuda">PDF ou fotografia, até 10 MB.</span></div></div>' +
      '<div class="campo"><label for="ne-notas">Notas</label><textarea id="ne-notas" placeholder="Horário, a quem entregar, cuidados…">' + esc(n.notas || "") + "</textarea></div>" +
      '<div class="acts"><button class="btn pri" type="submit"' + (G.aEnviar ? " disabled" : "") + ">" + (G.aEnviar ? "A enviar…" : "Enviar para a Logística") + '</button><button class="btn sec" type="button" data-acao="fechar">Cancelar</button></div></form>';
    return '<div class="veu" data-acao="fechar"></div><aside class="painel largo" role="dialog" aria-label="Nova encomenda" data-marca="grupo"><div class="p-scroll">' + c + "</div></aside>";
  }

  function painelRota(a) {
    const hoje = ymd(new Date());
    const trata = podeTratar();
    const cand = porTratar().filter((e) => e.estado !== "em_rota").sort((x, y) => String(x.data_prevista || "9999").localeCompare(String(y.data_prevista || "9999")));
    const ls = locais(), sede = ls.find((l) => l.tipo === "sede") || ls[0];
    let c = '<div class="p-topo"><span class="migalha"><i></i>Logística</span><button class="ib" data-acao="fechar" aria-label="Fechar">' + I.x + '</button></div><h2 style="margin:0">Planear rota</h2>' +
      '<p class="muted" style="margin:0">Escolhe as encomendas e os pontos. A app procura cada morada no mapa e põe as paragens pela ordem mais curta.</p>' +
      '<form class="form" id="form-rota" novalidate><div class="campos-2"><div class="campo"><label for="nr-data">Dia</label><input id="nr-data" type="date" value="' + hoje + '"></div><div class="campo"><label for="nr-titulo">Nome</label><input id="nr-titulo" placeholder="Ex.: Porto e Gaia" autocomplete="off"></div></div>' +
      '<div class="campos-2"><div class="campo"><label for="nr-partida">Partida</label><select id="nr-partida">' + ls.filter((l) => l.morada).map((l) => '<option value="' + l.id + '"' + (l.id === sede?.id ? " selected" : "") + ">" + esc(l.nome) + "</option>").join("") + "</select></div>" +
      '<div class="campo"><label for="nr-fim">Terminar</label><select id="nr-fim"><option value="voltar">Voltar à partida</option><option value="ultima">Na última paragem</option>' + ls.filter((l) => l.morada).map((l) => '<option value="' + l.id + '">Em ' + esc(l.nome) + "</option>").join("") + "</select></div></div>" +
      '<div class="campo"><span class="rot">Encomendas por entregar</span><div class="ev-pessoas">' + (cand.length ? cand.map((e) => { const bloq = !e.morada || (!trata && e.estado !== "pronta"), marcada = !bloq && ((a.pre || []).includes(e.id) || (trata && e.estado === "pronta"));
        return '<label class="chk-txt"><input type="checkbox" name="nr-enc" value="' + e.id + '"' + (marcada ? " checked" : "") + (bloq ? " disabled" : "") + "> " + ref(e) + " · " + esc(e.cliente_nome) + (!e.morada ? " (sem morada)" : !trata && e.estado !== "pronta" ? " (ainda não está pronta)" : "") + "</label>"; }).join("") : '<span class="muted">Não há encomendas por entregar.</span>') + "</div></div>" +
      '<div class="campo"><span class="rot">Locais (barbearias, armazém…)</span><div class="ev-pessoas">' + ls.map((l) => '<label class="chk-txt"><input type="checkbox" name="nr-local" value="' + l.id + '"' + (l.morada ? "" : " disabled") + "> " + esc(l.nome) + (l.morada ? "" : " (sem morada)") + "</label>").join("") + "</div></div>" +
      '<div class="campo"><label for="nr-extra">Outras moradas (uma por linha)</label><textarea id="nr-extra" placeholder="Ex.: Rua de Santa Catarina 100, 4000-447 Porto"></textarea></div>' +
      '<div class="acts"><button class="btn pri" type="submit"' + (G.aCalcular ? " disabled" : "") + ">" + (G.aCalcular ? esc(G.aCalcular) : "Calcular a rota") + '</button><button class="btn sec" type="button" data-acao="fechar">Cancelar</button></div></form>';
    return '<div class="veu" data-acao="fechar"></div><aside class="painel largo" role="dialog" aria-label="Planear rota" data-marca="grupo"><div class="p-scroll">' + c + "</div></aside>";
  }

  function painelLocal() {
    const c = '<div class="p-topo"><span class="migalha"><i></i>Logística</span><button class="ib" data-acao="fechar" aria-label="Fechar">' + I.x + '</button></div><h2 style="margin:0">Novo local</h2>' +
      '<form class="form" id="form-local" novalidate><div class="campo"><label for="nl-nome">Nome</label><input id="nl-nome" required placeholder="Ex.: Armazém de Serzedo" autocomplete="off"></div>' +
      '<div class="campo"><label for="nl-tipo">Tipo</label><select id="nl-tipo">' + Object.entries(TIPOS_LOCAL).map(([k, r]) => '<option value="' + k + '">' + r + "</option>").join("") + "</select></div>" +
      '<div class="campo"><label for="nl-morada">Morada</label><input id="nl-morada" placeholder="Rua, número, código postal e localidade" autocomplete="off"></div>' +
      '<div class="acts"><button class="btn pri" type="submit">Criar local</button><button class="btn sec" type="button" data-acao="fechar">Cancelar</button></div></form>';
    return '<div class="veu" data-acao="fechar"></div><aside class="painel" role="dialog" aria-label="Novo local" data-marca="grupo"><div class="p-scroll">' + c + "</div></aside>";
  }

  /* ============================== Ações ============================== */
  function lerItemTexto(t) { const m = t.trim().match(/^(\d+)\s*[x×]?\s+(.+)$/i); return m ? { qtd: +m[1], descricao: m[2].trim() } : { qtd: 1, descricao: t.trim() }; }

  async function criarEncomenda(f) {
    const n = G.nova || {};
    const cliente = String(n.cliente_nome || "").trim();
    const linha = (it, oferta) => { const descricao = String(it.descricao || "").trim(); const pid = ligarProduto(descricao);
      return { id: it.id, descricao, qtd: Math.max(1, +it.qtd || 1), preparado: false, ...(pid ? { produto_id: pid } : {}), ...(oferta ? { oferta: true, preco: 0 } : {}) }; };
    const precos = comPrecos(n), v = vendaPf();
    const itens = (n.itens || []).map((it) => ({ ...linha(it, false), ...(precos && it.preco != null ? { preco: r2(it.preco), ...(it.codigo ? { codigo: it.codigo } : {}) } : {}) })).filter((it) => it.descricao);
    const ofertas = comOfertas(n) ? (n.ofertas || []).map((it) => linha(it, true)).filter((it) => it.descricao) : [];
    if (!cliente) { toast("Indica o cliente ou o destino.", true); $("#ne-cliente")?.focus(); return; }
    if (!itens.length) { toast("Junta pelo menos um artigo.", true); return; }
    let crmCli = clientesCrm().find((x) => x.nome === cliente);
    const email = String(n.email || "").trim(), rua = String(n.rua || "").trim(), cp = normalizarCp(n.cp), localidade = String(n.localidade || "").trim(), contacto = String(n.contacto || "").trim();
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast("O email não parece certo.", true); $("#ne-email")?.focus(); return; }
    const par = ["influencer", "embaixador"].includes(n.tipo_cli) ? n.tipo_cli : "";
    const ficheiro = $("#ne-fatura")?.files?.[0];
    if (ficheiro && ficheiro.size > 10 * 1024 * 1024) { toast("A fatura tem mais de 10 MB.", true); return; }
    G.aEnviar = true; renderPainel(true);
    // cliente novo: fica no Comercial com os dados completos; cliente que já existe: completa o que lhe falta
    if (podeCrm(S.eu)) {
      try {
        if (!crmCli && n.novo_cli !== false && (n.tipo || "encomenda") !== "interna") {
          crmCli = await api.crm.criar({ nome: cliente, etapa: "cliente", tipo: "particular", origem: "manual", responsavel_id: S.eu.id, telefone: contacto, email, morada: rua, codigo_postal: cp, concelho: localidade,
            ...(precos ? { escalao: n.escalao || "base", parceria: par } : {}) });
          if (S.crm?.clientes) { S.crm.clientes[crmCli.id] = crmCli; if ("versao" in S.crm) S.crm.versao++; }
        } else if (crmCli) {
          const falta = {};
          for (const [k, val] of [["telefone", contacto], ["email", email], ["morada", rua], ["codigo_postal", cp], ["concelho", localidade]]) if (val && !String(crmCli[k] || "").trim()) falta[k] = val;
          if (Object.keys(falta).length) { const r = await api.crm.atualizar(crmCli.id, falta); if (S.crm?.clientes) S.crm.clientes[r.id] = r; }
        }
      } catch (e) { toast("A ficha do cliente no Comercial não foi atualizada: " + e.message, true); }
    }
    const dados = { tipo: n.tipo || "encomenda", prioridade: n.prioridade || "media", cliente_nome: cliente, crm_cliente_id: crmCli?.id || null, contacto,
      morada: moradaJunta({ rua, cp, localidade }), data_prevista: n.data_prevista || null, itens: itens.concat(ofertas), fatura_numero: String(n.fatura_numero || "").trim(), notas: n.notas || "",
      transportadora: n.entrega === "nacex" ? "nacex" : n.entrega === "levanta" ? "levanta" : "", responsavel_id: n.entrega === "eu" ? S.eu.id : null };
    if (email || rua || cp || localidade) dados.envio = { nome: cliente, telefone: contacto, email, morada: rua, cp, localidade };
    if (precos && v) {
      const t = v.totais(vendaDe(n, crmCli?.id));
      dados.venda = { tipo_cliente: n.tipo_cli, escalao: n.escalao || "base", parceria: par, desc_pct: v.pctPar(par), iva: +v.cfg().iva, total_sem_iva: t.base, total: t.total };
    }
    try {
      let r = await api.log.encomendas.criar(dados);
      G.encomendas[r.id] = r;
      if (ficheiro) {
        try { const c = await api.log.enviarFatura(r.id, ficheiro); r = await api.log.encomendas.atualizar(r.id, { fatura_ficheiro: c, fatura_nome: ficheiro.name }); G.encomendas[r.id] = r; }
        catch (e) { toast("Encomenda enviada, mas a fatura não foi anexada: " + e.message, true); }
      }
      G.aEnviar = false; G.nova = null; fechar(); render();
      toast("Encomenda " + ref(r) + " enviada para a Logística");
    } catch (e) { G.aEnviar = false; renderPainel(true); falha(e); }
  }

  async function calcular(f) {
    const ls = G.locais;
    const partidaL = ls[$("#nr-partida").value]; if (!partidaL) { toast("Escolhe o ponto de partida.", true); return; }
    const fimSel = $("#nr-fim").value;
    const encs = [...f.querySelectorAll('input[name="nr-enc"]:checked')].map((x) => G.encomendas[x.value]).filter(Boolean);
    const locs = [...f.querySelectorAll('input[name="nr-local"]:checked')].map((x) => ls[x.value]).filter((l) => l && l.id !== partidaL.id);
    const extras = $("#nr-extra").value.split("\n").map((x) => x.trim()).filter(Boolean);
    const paragens = encs.map((e) => ({ id: uidc(), tipo: "encomenda", encomenda_id: e.id, nome: e.cliente_nome, morada: e.morada, lat: e.lat, lng: e.lng, geo: e.morada_geo === e.morada }))
      .concat(locs.map((l) => ({ id: uidc(), tipo: "local", local_id: l.id, nome: l.nome, morada: l.morada, lat: l.lat, lng: l.lng, geo: l.lat != null })))
      .concat(extras.map((m) => ({ id: uidc(), tipo: "morada", nome: m.split(",")[0], morada: m, lat: null, lng: null })));
    if (!paragens.length) { toast("Escolhe pelo menos uma paragem.", true); return; }
    const dados = { data: $("#nr-data").value || ymd(new Date()), titulo: $("#nr-titulo").value.trim() };
    const fimL = fimSel !== "voltar" && fimSel !== "ultima" ? ls[fimSel] : null;
    try {
      const r = await montarRota({ partida: { nome: partidaL.nome, morada: partidaL.morada, lat: partidaL.lat, lng: partidaL.lng, local_id: partidaL.id },
        fim: fimL ? { nome: fimL.nome, morada: fimL.morada, lat: fimL.lat, lng: fimL.lng, local_id: fimL.id } : null, voltar: fimSel === "voltar", paragens, ...dados });
      const guardada = await api.log.rotas.criar(r);
      G.rotas[guardada.id] = guardada;
      for (const e of encs) if (["pronta", "em_preparacao", "nova"].includes(e.estado)) await gravarEnc(e.id, { rota_id: guardada.id, ...(e.estado === "pronta" ? { estado: "em_rota" } : {}) });
      G.aCalcular = null; fechar(); location.hash = "logistica-rota:" + guardada.id;
      toast("Rota calculada: " + nPar(guardada.paragens.length) + ", " + km(guardada.distancia_m));
    } catch (e) { G.aCalcular = null; renderPainel(true); render(); falha(e); }
  }

  // Localiza o que falta, ordena e devolve a rota pronta a guardar
  async function montarRota({ partida, fim, voltar, paragens, data, titulo }) {
    const progresso = (t) => { G.aCalcular = t; renderPainel(true); render(); };
    const aLocalizar = [partida, fim, ...paragens].filter((p) => p && p.lat == null && p.morada);
    let i = 0;
    for (const p of aLocalizar) {
      progresso("A procurar moradas no mapa… " + ++i + " de " + aLocalizar.length);
      const g = await localizar(p.morada);
      if (g) { p.lat = g.lat; p.lng = g.lng; p.aproximada = !!g.aproximada; guardarCoordenadas(p, g); }
    }
    if (partida.lat == null) throw new Error("Não encontrei a morada de partida no mapa. Corrige-a em Logística → Locais.");
    if (fim && fim.lat == null) throw new Error("Não encontrei a morada de fim no mapa. Corrige-a em Logística → Locais.");
    progresso("A calcular o trajeto mais curto…");
    const comLocal = paragens.filter((p) => p.lat != null), semLocal = paragens.filter((p) => p.lat == null);
    const r = await calcularRota(partida, comLocal, { fim, voltar });
    const ordenadas = r.ordem.map((k) => comLocal[k]).concat(semLocal).map(({ geo, ...p }) => ({ ...p, feito: !!p.feito }));
    return { data, titulo: titulo || tituloAuto(ordenadas, partida), partida, fim, voltar, paragens: ordenadas,
      distancia_m: r.distancia_m, duracao_s: r.duracao_s, geometria: r.geometria, responsavel_id: S.eu.id };
  }
  // "Coimbra, Lisboa e Vila Nova de Gaia": localidades das paragens, pela ordem da rota
  function tituloAuto(paragens, partida) {
    const loc = (m) => { const t = String(m || "").trim(); const cp = t.match(/\d{4}-\d{3}\s+([^,]+)$/); return (cp ? cp[1] : t.split(",").pop()).trim(); };
    const casa = loc(partida?.morada);
    const l = [...new Set(paragens.map((p) => loc(p.morada)).filter((x) => x && x !== casa && !/^\d/.test(x)))];
    if (!l.length) return "Entregas locais";
    const v = l.slice(0, 3); const txt = v.length > 1 ? v.slice(0, -1).join(", ") + " e " + v[v.length - 1] : v[0];
    return l.length > 3 ? txt + " e mais " + (l.length - 3) : txt;
  }
  function guardarCoordenadas(p, g) {
    // guarda para não voltar a procurar a mesma morada
    if (p.encomenda_id && G.encomendas[p.encomenda_id]) api.log.encomendas.atualizar(p.encomenda_id, { lat: g.lat, lng: g.lng, morada_geo: p.morada }).then((x) => { G.encomendas[x.id] = x; }).catch(() => {});
    if (p.local_id && G.locais[p.local_id]) api.log.locais.atualizar(p.local_id, { lat: g.lat, lng: g.lng }).then((x) => { G.locais[x.id] = x; }).catch(() => {});
  }

  async function recalcular(id) {
    const r = G.rotas[id]; if (!r) return;
    try {
      const nova = await montarRota({ partida: { ...r.partida }, fim: r.fim ? { ...r.fim } : null, voltar: r.voltar, paragens: r.paragens.map((p) => {
        const enc = p.encomenda_id ? G.encomendas[p.encomenda_id] : null, loc = p.local_id ? G.locais[p.local_id] : null;
        const fonte = enc || loc; const morada = fonte ? fonte.morada : p.morada;
        return { ...p, morada, lat: morada === p.morada ? p.lat : null, lng: morada === p.morada ? p.lng : null };
      }), data: r.data, titulo: r.titulo });
      const pendentes = nova.paragens.filter((p) => !p.feito), feitas = nova.paragens.filter((p) => p.feito);
      const g = await api.log.rotas.atualizar(id, { paragens: feitas.concat(pendentes), distancia_m: nova.distancia_m, duracao_s: nova.duracao_s, geometria: nova.geometria });
      G.rotas[id] = g; G.aCalcular = null; render(); toast("Rota recalculada");
    } catch (e) { G.aCalcular = null; render(); falha(e); }
  }

  async function marcarParagem(id, i) {
    const r = G.rotas[id]; if (!r) return;
    const paragens = r.paragens.map((p, k) => (k === i ? { ...p, feito: !p.feito, feito_em: !p.feito ? new Date().toISOString() : null } : p));
    const p = paragens[i];
    G.rotas[id] = { ...r, paragens, estado: r.estado === "planeada" ? "em_curso" : r.estado }; render();
    try {
      const todas = paragens.every((x) => x.feito);
      G.rotas[id] = await api.log.rotas.atualizar(id, { paragens, estado: todas ? "concluida" : r.estado === "planeada" ? "em_curso" : r.estado });
      if (p.encomenda_id && G.encomendas[p.encomenda_id]) {
        const e = G.encomendas[p.encomenda_id];
        if (p.feito && e.estado !== "entregue") await gravarEnc(e.id, { estado: "entregue" });
        else if (!p.feito && e.estado === "entregue") await gravarEnc(e.id, { estado: "em_rota" });
      }
      render();
      if (p.feito) toast(p.encomenda_id ? "Entregue · " + p.nome : "Paragem feita · " + p.nome);
      if (todas) toast("Rota concluída. Bom trabalho!");
    } catch (e) { G.rotas[id] = r; render(); falha(e); }
  }

  function clique(acao, el) {
    const id = el.dataset.id;
    switch (acao) {
      case "nx-criar": { const e = G.encomendas[S.aberto?.id]; if (e) nacex("criar", e, { volumes: document.getElementById("nx-vol")?.value, peso: document.getElementById("nx-peso")?.value }); return true; }
      case "nx-etiqueta": { const e = G.encomendas[S.aberto?.id]; if (e) nacex("etiqueta", e); return true; }
      case "nx-etiqueta-pdf": { const e = G.encomendas[S.aberto?.id]; if (e) nacex("etiqueta", e, { abrir: true }); return true; }
      case "nx-estado": { const e = G.encomendas[S.aberto?.id]; if (e) nacex("estado", e); return true; }
      case "nx-fila": {
        const e = G.encomendas[S.aberto?.id]; if (!e) return true;
        api.impressao.pedir(e.id).then(() => toast("Etiqueta enviada para a impressora («" + G.imp.remota + "»)")).catch((err) => { falha(err); estadoImpressao(); });
        return true;
      }
      case "imp-ligar": {
        const nome = (document.getElementById("imp-nome")?.value || "").trim() || "Logística";
        try { localStorage.setItem(CHAVE_EST, nome.slice(0, 40)); } catch { toast("Este navegador não deixa guardar a definição.", true); return true; }
        arrancarEstacao(); G.imp.remota = nome.slice(0, 40); render(); toast("Este computador passa a imprimir as etiquetas");
        return true;
      }
      case "imp-teste":
        api.impressao.teste().then(() => toast("Etiqueta de teste enviada para «" + (G.imp.local || G.imp.remota) + "»")).catch((err) => { falha(err); estadoImpressao(); });
        return true;
      case "imp-desligar": pararEstacao(true); setTimeout(estadoImpressao, 800); render(); toast("Impressão automática desligada neste computador"); return true;
      case "nx-cancelar": G.nxCancelar = S.aberto?.id; renderPainel(true); return true;
      case "nx-cancelar-nao": G.nxCancelar = null; renderPainel(true); return true;
      case "nx-cancelar-sim": { const e = G.encomendas[S.aberto?.id]; if (e) nacex("cancelar", e); return true; }
      case "enc-copiar": {
        const e = G.encomendas[S.aberto?.id]; if (!e) return true;
        const [r, v] = dadosEnvio(e)[+el.dataset.i] || [];
        if (v) (navigator.clipboard?.writeText(v) || Promise.reject()).then(() => toast(r + " copiado")).catch(() => toast("Não foi possível copiar. Seleciona o texto e copia.", true));
        return true;
      }
      case "log-pag": G.pag = +el.dataset.p; render(); document.querySelector(".enc-lista")?.scrollIntoView({ block: "start", behavior: "smooth" }); return true;
      case "log-tab": G.tab = el.dataset.tab; if (S.param) { location.hash = "logistica"; } else render(); return true;
      case "enc-filtro": G.filtro = G.filtro === el.dataset.v && el.dataset.v !== "ativas" ? "ativas" : el.dataset.v; render(); return true;
      case "enc-nova": {
        G.nova = null; abrir({ tipo: "enc-nova", pre: el.dataset.cliente ? preDeCliente(el.dataset.cliente) : null });
        // a lista de clientes do CRM ajuda a preencher a morada
        if (podeCrm(S.eu) && S.crm?.estado === "por-carregar") Promise.resolve(crm().carregar()).then(() => { if (S.aberto?.tipo === "enc-nova") { guardarNova(); renderPainel(true); } });
        return true;
      }
      case "enc-abrir": abrir({ tipo: "encomenda", id }); if (Date.now() - (G.imp.vistoEm || 0) > 10000) estadoImpressao(); return true;
      case "enc-estado": { const e = G.encomendas[id]; if (e) gravarEnc(id, { estado: el.dataset.v }).then((r) => r && toast(ref(r) + " · " + ESTADOS_ENC[r.estado])); return true; }
      case "enc-item": {
        const e = G.encomendas[S.aberto?.id]; if (!e) return true;
        const itens = e.itens.map((i) => (i.id === el.dataset.item ? { ...i, preparado: !i.preparado } : i));
        const campos = { itens };
        if (e.estado === "nova" && itens.some((i) => i.preparado)) campos.estado = "em_preparacao";
        gravarEnc(e.id, campos).then((r) => { if (r && r.itens.length && r.itens.every((i) => i.preparado) && r.estado === "em_preparacao") toast("Todos os artigos preparados. Marca a encomenda como pronta.", { acao: { rotulo: "Marcar pronta", fn: () => gravarEnc(r.id, { estado: "pronta" }) } }); });
        return true;
      }
      case "enc-item-apagar": { const e = G.encomendas[S.aberto?.id]; if (e) gravarEnc(e.id, { itens: e.itens.filter((i) => i.id !== el.dataset.item) }); return true; }
      case "enc-apagar": S.aberto = { ...S.aberto, confirmar: true }; renderPainel(true); return true;
      case "enc-apagar-nao": S.aberto = { ...S.aberto, confirmar: false }; renderPainel(true); return true;
      case "enc-apagar-sim": { const eid = S.aberto.id, antes = G.encomendas[eid]; delete G.encomendas[eid]; fechar(); render(); api.log.encomendas.apagar(eid).then(() => toast("Encomenda eliminada")).catch((e) => { G.encomendas[eid] = antes; render(); falha(e); }); return true; }
      case "enc-fatura-ver": { const e = G.encomendas[S.aberto?.id]; if (e?.fatura_ficheiro) api.log.urlFatura(e.fatura_ficheiro).then((u) => { const a = document.createElement("a"); a.href = u; a.target = "_blank"; a.rel = "noopener"; a.click(); }).catch(falha); return true; }
      case "ne-item": case "ne-oferta": {
        guardarNova(); const novo = { id: uidc(), descricao: "", qtd: 1 };
        (acao === "ne-item" ? G.nova.itens : G.nova.ofertas).push(novo); renderPainel(true);
        setTimeout(() => document.getElementById("ni-d-" + novo.id)?.focus(), 0); return true;
      }
      case "ne-item-apagar": guardarNova(); G.nova.itens = G.nova.itens.filter((i) => i.id !== el.dataset.item); renderPainel(true); return true;
      case "ne-oferta-apagar": guardarNova(); G.nova.ofertas = G.nova.ofertas.filter((i) => i.id !== el.dataset.item); renderPainel(true); return true;
      case "rota-nova": G.aCalcular = null; abrir({ tipo: "rota-nova", pre: el.dataset.enc ? [el.dataset.enc] : [] }); return true;
      case "rota-estado": { const r = G.rotas[id]; if (r) api.log.rotas.atualizar(id, { estado: el.dataset.v }).then((x) => { G.rotas[id] = x; render(); toast(el.dataset.v === "em_curso" ? "Rota começada. Boa viagem!" : "Rota concluída"); }).catch(falha); return true; }
      case "rota-recalcular": recalcular(id); return true;
      case "rota-apagar": G.confirmarRota = id; render(); return true;
      case "rota-apagar-nao": G.confirmarRota = null; render(); return true;
      case "rota-apagar-sim": {
        const r = G.rotas[id]; G.confirmarRota = null;
        api.log.rotas.apagar(id).then(async () => {
          delete G.rotas[id];
          for (const p of r.paragens) { const e = p.encomenda_id && G.encomendas[p.encomenda_id]; if (e && e.estado === "em_rota") await gravarEnc(e.id, { estado: "pronta", rota_id: null }); }
          location.hash = "logistica"; G.tab = "rotas"; toast("Rota eliminada");
        }).catch(falha);
        return true;
      }
      case "par-feito": marcarParagem(id, +el.dataset.i); return true;
      case "local-novo": abrir({ tipo: "local-novo" }); return true;
      case "local-localizar": {
        const l = G.locais[id]; if (!l) return true;
        el.disabled = true; el.textContent = "A procurar…";
        localizar(l.morada).then(async (g) => {
          if (!g) { toast("Não encontrei esta morada. Junta o código postal e a localidade.", true); render(); return; }
          G.locais[id] = await api.log.locais.atualizar(id, { lat: g.lat, lng: g.lng }); render(); toast(g.aproximada ? "Localizado de forma aproximada (pela localidade)" : "Localizado no mapa");
        }).catch((e) => { render(); falha(e); });
        return true;
      }
      case "local-apagar": { const l = G.locais[id]; delete G.locais[id]; render(); api.log.locais.atualizar(id, { ativo: false }).then(() => toast("Local retirado", { acao: { rotulo: "Anular", fn: () => api.log.locais.atualizar(id, { ativo: true }).then((x) => { G.locais[id] = x; render(); }) } })).catch((e) => { G.locais[id] = l; render(); falha(e); }); return true; }
    }
    return false;
  }
  function preDeCliente(cid) {
    const c = S.crm?.clientes?.[cid]; if (!c) return null;
    const m = partirMorada(c.morada || "");
    return { cliente_nome: c.nome, contacto: c.telefone || "", email: c.email || "", rua: m.rua || c.morada || "", cp: normalizarCp(c.codigo_postal) || m.cp || "", localidade: m.localidade || c.concelho || c.freguesia || "", ...tipoDoCliente(c) };
  }
  // junta os dados do cliente do Comercial aos campos vazios do formulário
  function preencherDeCliente(c) {
    const n = G.nova, p = preDeCliente(c.id); if (!n || !p) return;
    for (const k of ["contacto", "email", "rua", "cp", "localidade"]) if (!String(n[k] || "").trim()) n[k] = p[k];
    n.tipo_cli = p.tipo_cli; n.escalao = p.escalao;
    aplicarPrecos(n);
  }
  const moradaJunta = (n) => [String(n.rua || "").trim(), [normalizarCp(n.cp) || String(n.cp || "").trim(), String(n.localidade || "").trim()].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  function guardarNova() {
    if (!G.nova) return;
    const n = G.nova, v = (id) => document.getElementById(id)?.value;
    const campos = { tipo: "ne-tipo", prioridade: "ne-prio", cliente_nome: "ne-cliente", contacto: "ne-contacto", email: "ne-email", rua: "ne-rua", cp: "ne-cp", localidade: "ne-loc",
      tipo_cli: "ne-tipocli", escalao: "ne-esc", entrega: "ne-entrega", data_prevista: "ne-data", fatura_numero: "ne-fatnum", notas: "ne-notas" };
    for (const [k, id] of Object.entries(campos)) { const x = v(id); if (x != null) n[k] = x; }
    const nc = document.getElementById("ne-novo-cli"); if (nc) n.novo_cli = nc.checked;
  }

  // atualiza o total da linha e o resumo sem redesenhar o formulário (para não perder o cursor)
  function atualizarResumo(it) {
    const n = G.nova; if (!n) return;
    if (it && !n.ofertas?.includes(it)) {
      const tt = document.getElementById("ni-t-" + it.id); if (tt) tt.textContent = it.preco != null ? eur2(totalNova(it)) : "—";
      const tb = document.getElementById("ni-tab-" + it.id), tab = precoTabela(n, it);
      if (tb) { tb.hidden = !(it.mudado && tab != null && tab !== it.preco); tb.textContent = "Tabela: " + (tab != null ? eur2(tab) : ""); }
    }
    const r = document.getElementById("ne-resumo"); if (r) r.innerHTML = htmlResumoNova(n);
  }

  const timers = {};
  function escrever(e) {
    const t = e.target;
    if (t.id === "enc-q") { G.q = t.value; const pos = t.selectionStart; render(); const n = $("#enc-q"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } return true; }
    if (t.dataset.novoItem && G.nova) {
      const n = G.nova, it = n.itens.find((x) => x.id === t.dataset.novoItem) || n.ofertas?.find((x) => x.id === t.dataset.novoItem); if (!it) return true;
      const campo = t.dataset.campo;
      if (campo === "preco") { it.preco = lerPreco(t.value); it.mudado = t.value.trim() !== ""; if (!it.mudado) it.preco = precoTabela(n, it); }
      else it[campo] = t.value;
      if (campo === "descricao" && !t.dataset.oferta) {
        it.codigo = codigoArtigo(t.value);
        if (!it.mudado) { it.preco = precoTabela(n, it); const pi = document.getElementById("ni-p-" + it.id); if (pi) pi.value = numIn(it.preco); }
      }
      atualizarResumo(it);
      return true;
    }
    if (t.id === "ne-cliente") {
      guardarNova();
      const c = clientesCrm().find((x) => x.nome === t.value.trim());
      const l = document.getElementById("ne-novo-cli-l"); if (l) l.hidden = !!c || !t.value.trim();
      if (c && G.nova._cli !== c.id) {
        G.nova._cli = c.id; preencherDeCliente(c); renderPainel(true);
        const x = $("#ne-cliente"); if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); }
      } else if (!c) G.nova._cli = null;
      return true;
    }
    if (S.aberto?.tipo === "encomenda") {
      const e = G.encomendas[S.aberto.id]; if (!e) return false;
      const campos = { "enc-cliente": "cliente_nome", "enc-contacto": "contacto", "enc-morada": "morada", "enc-fatnum": "fatura_numero", "enc-notas": "notas" };
      if (campos[t.id]) { clearTimeout(timers[t.id]); timers[t.id] = setTimeout(() => gravarEnc(e.id, { [campos[t.id]]: t.value }), 900); return true; }
      if (t.id === "enc-email") { clearTimeout(timers[t.id]); timers[t.id] = setTimeout(() => gravarEnc(e.id, { envio: { ...(G.encomendas[e.id].envio || {}), email: t.value.trim() } }), 900); return true; }
      if (t.dataset.item && t.dataset.campo && t.tagName !== "SELECT") {
        clearTimeout(timers[t.id]);
        timers[t.id] = setTimeout(() => { const atual = G.encomendas[e.id]; gravarEnc(e.id, { itens: atual.itens.map((i) => {
          if (i.id !== t.dataset.item) return i;
          if (t.dataset.campo === "qtd") return { ...i, qtd: Math.max(0, +t.value || 0) };
          const pid = ligarProduto(t.value); return { ...i, descricao: t.value, ...(pid ? { produto_id: pid } : {}) };
        }) }); }, 900);
        return true;
      }
    }
    if (t.dataset.local && t.dataset.campo) {
      const lid = t.dataset.local;
      clearTimeout(timers[t.id]);
      timers[t.id] = setTimeout(() => api.log.locais.atualizar(lid, { [t.dataset.campo]: t.value.trim(), ...(t.dataset.campo === "morada" ? { lat: null, lng: null } : {}) }).then((x) => { G.locais[lid] = x; if (document.activeElement !== t) render(); }).catch(falha), 1000);
      return true;
    }
    return false;
  }
  function mudar(e) {
    const t = e.target;
    if (t.id === "enc-minhas") { G.minhas = t.checked; render(); return true; }
    if (G.nova && S.aberto?.tipo === "enc-nova" && ["ne-tipo", "ne-tipocli", "ne-esc", "ne-entrega"].includes(t.id)) {
      guardarNova(); const n = G.nova;
      if (t.id === "ne-tipocli" && !ESC_TIPO[n.tipo_cli].includes(n.escalao)) n.escalao = ESC_TIPO[n.tipo_cli][0];
      aplicarPrecos(n); renderPainel(true); document.getElementById(t.id)?.focus(); return true;
    }
    if (S.aberto?.tipo === "encomenda") {
      const enc = G.encomendas[S.aberto.id]; if (!enc) return false;
      const m = { "enc-tipo": "tipo", "enc-prio": "prioridade", "enc-data": "data_prevista", "enc-resp": "responsavel_id" };
      if (m[t.id]) { gravarEnc(enc.id, { [m[t.id]]: t.value || null }); return true; }
      if (t.id === "enc-transp") { gravarEnc(enc.id, { transportadora: t.value }).then((r) => { if (r) renderPainel(true); }); return true; }
      if (t.id === "enc-tracking") { const v = t.value.trim(); if (v !== (enc.tracking || "")) gravarEnc(enc.id, { tracking: v }).then((r) => { if (r && v) toast("Tracking guardado"); }); return true; }
      if (t.classList.contains("sel-stock") && t.dataset.item) {
        gravarEnc(enc.id, { itens: enc.itens.map((i) => { if (i.id !== t.dataset.item) return i; const { produto_id, ...resto } = i; return t.value ? { ...resto, produto_id: t.value } : resto; }) });
        return true;
      }
      if (t.id === "enc-fatura" && t.files?.[0]) {
        const f = t.files[0];
        if (f.size > 10 * 1024 * 1024) { toast("A fatura tem mais de 10 MB.", true); return true; }
        toast("A anexar a fatura…");
        api.log.enviarFatura(enc.id, f).then((c) => gravarEnc(enc.id, { fatura_ficheiro: c, fatura_nome: f.name })).then((r) => r && toast("Fatura anexada")).catch(falha);
        return true;
      }
    }
    return false;
  }
  function tecla(e) {
    const t = e.target;
    if (t.id === "enc-novoitem" && e.key === "Enter" && t.value.trim()) {
      e.preventDefault();
      const enc = G.encomendas[S.aberto?.id]; if (!enc) return true;
      const it = lerItemTexto(t.value); t.value = "";
      const pid = ligarProduto(it.descricao); if (pid) it.produto_id = pid;
      gravarEnc(enc.id, { itens: enc.itens.concat([{ id: uidc(), ...it, preparado: false }]), ...(enc.estado === "pronta" ? { estado: "em_preparacao" } : {}) }).then(() => { renderPainel(true); $("#enc-novoitem")?.focus(); });
      return true;
    }
    return false;
  }
  async function submeter(f) {
    if (f.id === "form-enc") { guardarNova(); await criarEncomenda(f); return true; }
    if (f.id === "form-rota") { await calcular(f); return true; }
    if (f.id === "form-local") {
      const nome = $("#nl-nome").value.trim(); if (!nome) { toast("Dá um nome ao local.", true); return true; }
      try { const r = await api.log.locais.criar({ nome, tipo: $("#nl-tipo").value, morada: $("#nl-morada").value.trim(), ordem: 50 }); G.locais[r.id] = r; fechar(); render(); toast("Local criado"); }
      catch (e) { falha(/duplicate|unique/i.test(e.message) ? new Error("Já existe um local com este nome.") : e); }
      return true;
    }
    return false;
  }
  function reiniciar() { if (desligar) { desligar(); desligar = null; } pararEstacao(false); clearInterval(IMP.estado); IMP.estado = null; G.imp = { remota: null, local: null, ultima: null }; Object.assign(G, { estado: "por-carregar", locais: {}, encomendas: {}, rotas: {}, nova: null }); }
  const contagem = () => (podeTratar() ? porTratar().filter((e) => e.estado === "nova").length : 0);

  return { vista, painel, clique, escrever, mudar, tecla, submeter, carregar, blocoInicio, reiniciar, contagem, arrancarEstacao, estado: () => G.estado };
}
