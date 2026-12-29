// Central 26 — CRM comercial: clientes e leads, ficha, funil, análise de vendas e importação do SAF-T.
import { MES, MES_L, ymd, normalizar, dataLonga, haQuanto, eGestor, paginar, paginador } from "./dados.js";
import { criarMapaCrm } from "./mapa.js";
import { rapidoHtml, RESULTADOS } from "./contacto-rapido.js";

export const DISTRITOS = ["Aveiro", "Beja", "Braga", "Bragança", "Castelo Branco", "Coimbra", "Évora", "Faro", "Guarda", "Leiria", "Lisboa",
  "Portalegre", "Porto", "Santarém", "Setúbal", "Viana do Castelo", "Vila Real", "Viseu", "Açores", "Madeira"];
export const ETAPAS = { lead: "Lead", contactado: "Contactado", proposta: "Proposta", cliente: "Cliente", perdido: "Perdido" };
const TIPOS = { empresa: "Empresa", particular: "Particular / ENI", lead: "Lead", interno: "Interno (grupo)" };
const LINHAS = { produtos: "Produtos (TwentySix e revenda)", tech: "26 Tech (equipamentos e aluguer)", equipamento: "Equipamento de barbearia", portes: "Portes de envio" };
const TIPOS_CONTACTO = { chamada: "Chamada", visita: "Visita", whatsapp: "WhatsApp", email: "Email", reuniao: "Reunião", proposta: "Proposta enviada", nota: "Nota" };
const ESTADOS = { ativo: "Ativo", morno: "Morno", risco: "Em risco", perdido: "Perdido", sem: "Sem compras" };
const ESTADO_AJUDA = { ativo: "comprou nos últimos 30 dias", morno: "31 a 90 dias sem comprar", risco: "91 a 180 dias sem comprar", perdido: "mais de 180 dias sem comprar", sem: "sem compras no período importado" };

export const podeCrm = (eu) => !!eu && (eGestor(eu) || eu.departamento_id === "comercial");
export const podeImportar = (eu) => !!eu && (eGestor(eu) || (eu.papel === "chefe" && eu.departamento_id === "comercial"));

const eur = (v, dec = 0) => (Number(v) || 0).toLocaleString("pt-PT", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + " €";
const num = (v) => (Number(v) || 0).toLocaleString("pt-PT");
const diasEntre = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const mediana = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const rotData = (s) => { if (!s) return "—"; const [y, m, d] = s.split("-").map(Number); return d + " " + MES[m - 1] + " " + y; };
const MAU = "�";

/* ============================== Leitura do SAF-T ============================== */
const INTERNOS = /^(barbearia (madalena|avenida|sto\.? ?ovide?io|santo ovidio|porto|arcozelo)|26 academy|26 avenue|ondina\s+e\s+maia)/i;
function linhaNegocio(desc, cod) {
  const d = String(desc || "").toUpperCase();
  if (cod === "3" || /^SERVI/.test(d) || /PORTES/.test(d)) return "portes";
  if (/LASER|EMSCULPT|SKIN CLEANING|LATHER|ALICE|\bEMS\b|M.QUINA DIO/.test(d)) return "tech";
  if (/CADEIRA|LAVAT|ESPELHO|MARQUESA|CARRINHO|BANCADA/.test(d)) return "equipamento";
  return "produtos";
}
function nifValido(n) {
  if (!/^\d{9}$/.test(n || "")) return false;
  let s = 0; for (let i = 0; i < 8; i++) s += +n[i] * (9 - i);
  const c = 11 - (s % 11); return (c >= 10 ? 0 : c) === +n[8];
}
function decodificar(buf) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); }
  catch { return new TextDecoder("windows-1252").decode(buf); }
}
export function lerSaft(texto) {
  const doc = new DOMParser().parseFromString(texto, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("O ficheiro não é um XML válido.");
  const todos = (el, nome) => Array.from(el.getElementsByTagNameNS("*", nome));
  const um = (el, nome) => el.getElementsByTagNameNS("*", nome)[0];
  const t = (el, nome) => (um(el, nome)?.textContent || "").trim();
  const filho = (el, nome) => Array.from(el.children).find((c) => c.localName === nome);
  const tf = (el, nome) => (filho(el, nome)?.textContent || "").trim();
  const head = um(doc, "Header");
  if (!head || !um(doc, "MasterFiles")) throw new Error("Este ficheiro não parece um SAF-T de faturação.");
  const nifEmpresa = t(head, "TaxRegistrationNumber");
  const clientes = todos(um(doc, "MasterFiles"), "Customer").map((c) => {
    const codigo = tf(c, "CustomerID"), nome = tf(c, "CompanyName"), nif = tf(c, "CustomerTaxID");
    const morada = (t(c, "AddressDetail") || "").replace(/^Desconhecido$/i, "");
    const interno = nif === nifEmpresa || INTERNOS.test(nome);
    const tipo = interno ? "interno" : nifValido(nif) && /^[5679]/.test(nif) ? "empresa" : "particular";
    return { codigo, nome, nif, tipo, morada };
  }).filter((c) => c.codigo && !/^consumidor final$/i.test(c.codigo));
  const produtos = todos(um(doc, "MasterFiles"), "Product").map((p) => {
    const codigo = tf(p, "ProductCode"), descricao = tf(p, "ProductDescription");
    return { codigo, descricao, grupo: tf(p, "ProductGroup"), linha: linhaNegocio(descricao, codigo) };
  }).filter((p) => p.codigo);
  const vendas = [];
  const fat = um(doc, "SalesInvoices");
  if (fat) for (const inv of todos(fat, "Invoice")) {
    if (t(inv, "InvoiceStatus") === "A") continue; // anuladas
    const documento = tf(inv, "InvoiceNo"), tipo = tf(inv, "InvoiceType"), data = tf(inv, "InvoiceDate"), cliente = tf(inv, "CustomerID");
    for (const l of todos(inv, "Line")) {
      const cr = parseFloat(tf(l, "CreditAmount") || "0"), db = parseFloat(tf(l, "DebitAmount") || "0");
      vendas.push({ documento, linha: parseInt(tf(l, "LineNumber"), 10) || 0, tipo, data, cliente,
        produto: tf(l, "ProductCode"), descricao: tf(l, "ProductDescription"), qtd: parseFloat(tf(l, "Quantity") || "0"),
        preco: parseFloat(tf(l, "UnitPrice") || "0"), valor: Math.round((cr - db) * 10000) / 10000 });
    }
  }
  const acentos = clientes.filter((c) => c.nome.includes(MAU)).length + produtos.filter((p) => p.descricao.includes(MAU)).length;
  return { empresa: t(head, "CompanyName"), nifEmpresa, programa: t(head, "ProductID"), periodo: { de: t(head, "StartDate"), ate: t(head, "EndDate") },
    clientes, leads: [], produtos, vendas, acentos };
}
export function lerJson(texto) {
  const d = JSON.parse(texto);
  if (d.formato !== "central26-crm") throw new Error("Este ficheiro JSON não é um ficheiro de dados da Central 26.");
  const acentos = (d.clientes || []).filter((c) => String(c.nome).includes(MAU)).length;
  return { empresa: d.empresa || "", periodo: d.periodo || {}, clientes: d.clientes || [], leads: d.leads || [], produtos: d.produtos || [], vendas: d.vendas || [], acentos };
}

/* ============================== Módulo ============================== */
export function criarCrm(ctx) {
  const { S, api, esc, I, toast, falha, render, agendarRender, renderPainel, abrir, nomeDe, ativos, av, criarTarefa, $ } = ctx;
  const C = (S.crm = {
    estado: "por-carregar", erro: "", clientes: {}, produtos: {}, vendas: [], contactos: [], importacoes: [],
    tab: "hoje", vista: "clientes", q: "", rapAberto: new Set(), rapCanal: {}, rapData: null, maisAberto: false, fEtapa: "", fEstado: "", fDistrito: "", fResp: "", ordem: "", pag: 1,
    funilDistrito: "", funilResp: "", periodo: "", importacao: null, aImportar: null, versao: 0,
    marca: (() => { try { return localStorage.getItem("central26-crm-marca") || "todas"; } catch { return "todas"; } })(),
  });
  let desligar = null;

  /* ---------- dados ---------- */
  async function carregar() {
    C.estado = "a-carregar"; agendarRender();
    try {
      aplicar(await api.crm.carregar(), true);
      if (!desligar && api.crm.subscrever) desligar = api.crm.subscrever(aoMudar);
    } catch (e) {
      C.estado = "erro";
      C.erro = /PGRST205|Could not find the table|crm_clientes/i.test(String(e?.message)) ? "falta-script" : e.message;
    }
    agendarRender();
    if (S.aberto?.tipo === "cliente") renderPainel(true);
  }
  // dados novos do servidor (também quando a app abriu com a cópia guardada no aparelho)
  function aplicar(d, primeira) {
    C.clientes = Object.fromEntries(d.clientes.map((c) => [c.id, c]));
    C.produtos = Object.fromEntries(d.produtos.map((p) => [p.codigo, p]));
    C.vendas = d.vendas; C.contactos = d.contactos; C.importacoes = d.importacoes;
    C.custos = d.custos ? Object.fromEntries(d.custos.map((x) => [x.produto_codigo, +x.custo])) : null;
    C.estado = "pronto"; C.versao++;
    if (!primeira) { agendarRender(); if (S.aberto?.tipo === "cliente") renderPainel(); }
  }
  function aoMudar(tabela, ev, novo, antigo) {
    if (tabela === "crm_clientes") { if (ev === "DELETE") delete C.clientes[antigo.id]; else C.clientes[novo.id] = novo; }
    if (tabela === "crm_contactos") {
      if (ev === "DELETE") C.contactos = C.contactos.filter((x) => x.id !== antigo.id);
      else if (!C.contactos.some((x) => x.id === novo.id)) C.contactos.unshift(novo);
    }
    C.versao++; agendarRender();
    if (S.aberto?.tipo === "cliente") renderPainel();
  }

  /* ---------- cálculos ---------- */
  // TwentySix e 26 Tech: as vendas da 26 Tech são as dos produtos da linha «tech»; o resto é da TwentySix
  const eTech = (v) => C.produtos[v.produto_codigo]?.linha === "tech";
  const vendasDe = (m = C.marca) => (m === "grooms" ? [] : m === "tech" ? C.vendas.filter(eTech) : m === "twentysix" ? C.vendas.filter((v) => !eTech(v)) : C.vendas);
  const caches = {};
  // prazo da reposição (dias sem comprar), definido pela direção; por omissão 45 (o ritmo típico de quem repete é de 47 dias)
  const diasRepor = () => { const n = parseInt(S.config?.crm_dias_repor, 10); return n >= 15 && n <= 365 ? n : 45; };
  // WhatsApp com a mensagem de reposição já escrita (enviada à mão, pela app do comercial)
  const MSG_REPOR = "Olá! Daqui fala {eu}, da {marca}. Já passaram {semanas} semanas desde a vossa última encomenda ({produtos}). Como está o stock? Se der jeito, preparo já a reposição.";
  function numeroWa(c) {
    let d = String(c.whatsapp || c.telefone || "").replace(/[^\d+]/g, "");
    if (d.startsWith("+")) d = d.slice(1); else if (d.startsWith("00")) d = d.slice(2);
    if (/^[29]\d{8}$/.test(d)) d = "351" + d;
    return /^\d{10,15}$/.test(d) ? d : "";
  }
  const titulo = (t) => String(t || "").toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(Ml|Gr|Kg)\b/g, (u) => u.toLowerCase()).trim();
  function msgRepor(c, st) {
    const top = st ? [...st.produtos.entries()].filter(([, x]) => x.qtd > 0).sort((a, b) => b[1].qtd - a[1].qtd).slice(0, 2).map(([d]) => titulo(d)) : [];
    const prods = top.join(" e ");
    let t = (S.config?.crm_msg_reposicao || "").trim() || MSG_REPOR;
    if (!prods) t = t.replace(/\s*\(\{produtos\}\)/g, "").replace(/\s*\{produtos\}/g, "");
    return t.replace(/\{eu\}/g, (S.eu?.nome || "").split(" ")[0]).replace(/\{marca\}/g, c.marca === "grooms" ? "Grooms" : c.marca === "tech" || (c.marca !== "twentysix" && st?.tech && !top.length) ? "26 Tech" : "TwentySix")
      .replace(/\{semanas\}/g, String(Math.max(1, Math.round((st?.dias || 0) / 7)))).replace(/\{produtos\}/g, prods).replace(/\{cliente\}/g, c.nome);
  }
  const linkWa = (c, st) => { const n = numeroWa(c); return n ? "https://wa.me/" + n + "?text=" + encodeURIComponent(msgRepor(c, st)) : ""; };
  const waAbertos = new Set();
  // tarefa semanal «Clientes a contactar» (script 65): a direção escolhe para quem vai, todas as segundas
  const semanaResp = () => { const v = S.config?.crm_semana_resp || ""; return S.perfis?.[v] ? v : ""; };
  function semanaHtml() {
    const resp = semanaResp(), pessoas = ativos().filter((p) => podeCrm(p) || p.id === resp);
    return '<div class="crm-repor crm-semana"><label for="crm-semana-resp">Tarefa semanal: todas as segundas, os 10 que valem mais vão para</label>' +
      '<select id="crm-semana-resp" class="inp mini"><option value="">Ninguém (desligada)</option>' +
      pessoas.map((p) => '<option value="' + p.id + '"' + (p.id === resp ? " selected" : "") + ">" + esc(p.nome) + "</option>").join("") + "</select>" +
      (resp ? '<button class="btn sec" data-acao="crm-semana-agora">' + I.plus + "Criar a desta semana</button>" : "") + "</div>";
  }
  function calc(m = C.marca) {
    if (caches[m] && caches[m].versao === C.versao) return caches[m];
    const porCod = new Map();
    let ref = "";
    for (const v of C.vendas) if (v.data > ref) ref = v.data; // a data de referência é a mesma para as duas marcas
    for (const v of vendasDe(m)) {
      if (v.data > ref) ref = v.data;
      let r = porCod.get(v.cliente_codigo);
      if (!r) porCod.set(v.cliente_codigo, (r = { total: 0, docs: new Map(), datas: new Set(), produtos: new Map(), nc: 0, tech: false }));
      r.total += +v.valor;
      if (v.tipo === "NC") { r.nc += +v.valor; continue; }
      r.datas.add(v.data);
      const d = r.docs.get(v.documento) || { documento: v.documento, data: v.data, valor: 0, itens: 0 };
      d.valor += +v.valor; d.itens += 1; r.docs.set(v.documento, d);
      const p = r.produtos.get(v.descricao) || { qtd: 0, valor: 0 };
      p.qtd += +v.qtd; p.valor += +v.valor; r.produtos.set(v.descricao, p);
      if (C.produtos[v.produto_codigo]?.linha === "tech") r.tech = true;
    }
    for (const r of porCod.values()) {
      const ds = [...r.datas].sort();
      r.primeira = ds[0]; r.ultima = ds[ds.length - 1]; r.compras = ds.length;
      r.dias = r.ultima ? diasEntre(r.ultima, ref) : null;
      const inter = ds.slice(1).map((d, i) => diasEntre(ds[i], d));
      r.ritmo = ds.length >= 3 ? Math.round(mediana(inter)) : null;
      r.estado = r.dias == null ? "sem" : r.dias <= 30 ? "ativo" : r.dias <= 90 ? "morno" : r.dias <= 180 ? "risco" : "perdido";
      // a contactar: quem encomenda com regularidade e já passou 1,5 vezes o seu ritmo; os restantes, ao fim de N dias sem comprar (reposição)
      r.regular = !!(r.compras >= 4 && r.ritmo && r.dias > r.ritmo * 1.5);
      r.repor = !r.regular && r.dias != null && r.dias >= diasRepor();
      r.aContactar = r.regular || r.repor;
    }
    // quem já foi contactado depois da última compra (nos últimos 30 dias) sai da lista até voltar a passar o prazo
    const recente = new Map();
    const limite = Date.now() - 30 * 864e5;
    for (const x of C.contactos) {
      const t = Date.parse(x.criado_em); if (!(t >= limite)) continue;
      const cl = C.clientes[x.cliente_id]; if (!cl?.codigo_multixop) continue;
      if (!recente.has(cl.codigo_multixop) || recente.get(cl.codigo_multixop) < t) recente.set(cl.codigo_multixop, t);
    }
    for (const [cod, t] of recente) { const r = porCod.get(cod); if (r?.aContactar && r.ultima && t >= Date.parse(r.ultima + "T00:00:00")) { r.aContactar = false; r.contactadoEm = new Date(t).toISOString(); } }
    caches[m] = { versao: C.versao, porCod, ref };
    return caches[m];
  }
  const statsDe = (c, m = C.marca) => (c.codigo_multixop ? calc(m).porCod.get(c.codigo_multixop) : null) || null;
  const estadoDe = (c) => statsDe(c)?.estado || "sem";
  const listaClientes = () => Object.values(C.clientes);
  // Na vista de uma marca: os clientes que lhe compraram e os leads dessa marca (os leads sem marca são da TwentySix).
  // Uma marca escolhida à mão na ficha manda: o cliente só aparece nessa marca, mesmo que tenha comprado à outra (v1.69).
  function daMarca(c) {
    if (C.marca === "todas") return true;
    if (C.marca === "grooms") return c.marca === "grooms"; // a Grooms não vende pelo MultiXop: só os pedidos do site e as fichas marcadas
    if (c.marca === "grooms") return false;
    if (c.marca === "twentysix" || c.marca === "tech") return c.marca === C.marca;
    if (statsDe(c)) return true;
    const comprou = !!statsDe(c, "todas");
    return C.marca === "tech" ? c.marca === "tech" && !comprou : c.marca !== "tech" && !comprou;
  }
  const visiveis = () => listaClientes().filter((c) => c.tipo !== "interno" && daMarca(c));

  /* ---------- gravação ---------- */
  const timers = {};
  async function gravar(id, campos, silencioso) {
    const antes = C.clientes[id]; if (!antes) return;
    C.clientes[id] = { ...antes, ...campos }; C.versao++;
    agendarRender();
    try { const r = await api.crm.atualizar(id, campos); if (r) C.clientes[id] = r; C.versao++; agendarRender(); if (!silencioso) renderPainel(); }
    catch (e) { C.clientes[id] = antes; C.versao++; agendarRender(); renderPainel(true); falha(e); }
  }
  const adiar = (k, fn, ms = 700) => { clearTimeout(timers[k]); timers[k] = setTimeout(fn, ms); };

  const MAPA = criarMapaCrm({ C, S, esc, I, toast, falha, render, abrir, api, visiveis, statsDe, eur, num, podeLocalizar: () => podeCrm(S.eu) });

  /* ============================== Vistas ============================== */
  function vista() {
    if (C.estado === "por-carregar") carregar();
    const ref = C.estado === "pronto" ? calc().ref : "";
    let h = '<div class="cab"><div><div class="eyebrow neutro">Departamento Comercial' + (ref ? " · faturação até " + esc(rotData(ref)) : "") + "</div><h1>Comercial</h1></div>" +
      (C.estado === "pronto" ? '<div class="acts"><button class="btn pri" data-acao="crm-novo">' + I.plus + "Novo cliente ou lead</button></div>" : "") + "</div>";
    // v1.66: o dia de trabalho primeiro («Hoje»); o que se usa de vez em quando fica em «Mais»
    if (C.tab === "abordar") C.tab = "hoje";
    const nHoje = C.estado === "pronto" ? contagemHoje() : 0;
    const tabs = [["hoje", "Hoje" + (nHoje ? ' <span class="n">' + nHoje + "</span>" : "")], ["clientes", "Clientes e leads"], ["funil", "Funil"], ["mapa", "Mapa"], ["analise", "Análise"]];
    const mais = [["proformas", "Proformas"], ...(ctx.loja ? [["loja", "Loja online"]] : []), ...(eGestor(S.eu) ? [["precos", "Simulador de preços"]] : []), ...(ctx.credito ? [["credito", "Simulador 26 Tech"]] : []), ...(podeImportar(S.eu) ? [["importar", "Importar"]] : [])];
    const emMais = mais.find(([k]) => k === C.tab);
    h += '<div class="tabs" role="tablist">' + tabs.map(([k, r]) => '<button class="tab" role="tab" data-acao="crm-tab" data-tab="' + k + '" aria-selected="' + (C.tab === k) + '">' + r + "</button>").join("") +
      '<button class="tab tab-mais" data-acao="crm-mais" aria-expanded="' + !!(C.maisAberto || emMais) + '" aria-selected="' + !!emMais + '">' + (emMais ? "Mais: " + emMais[1] : "Mais") + ' <span aria-hidden="true">▾</span></button></div>';
    if (C.maisAberto || emMais) h += '<div class="crm-mais" role="group" aria-label="Mais">' + mais.map(([k, r]) => '<button class="chip-m' + (C.tab === k ? " on" : "") + '" data-acao="crm-tab" data-tab="' + k + '">' + r + "</button>").join("") + "</div>";
    if (C.tab === "credito" && ctx.credito) return h + ctx.credito.vista();
    if (["clientes", "funil", "mapa", "analise", "precos"].includes(C.tab) && C.estado === "pronto")
      h += '<div class="crm-marcas" role="group" aria-label="Marca">' + [["todas", "Tudo"], ["twentysix", "TwentySix"], ["tech", "26 Tech"], ["grooms", "Grooms"]].map(([k, r]) =>
        '<button data-acao="crm-marca" data-m="' + k + '" aria-pressed="' + (C.marca === k) + '"' + (k !== "todas" ? ' data-marca-cor="' + k + '"' : "") + "><i></i>" + r + "</button>").join("") + "</div>";
    if (C.estado === "erro") {
      if (C.erro === "falta-script") return h + '<div class="vazio"><h3>Falta instalar o CRM na base de dados</h3><p>No Supabase, abre o SQL Editor, cola o ficheiro <b>supabase/03-crm.sql</b> do GitHub e carrega em Run. Depois recarrega esta página.</p></div>';
      return h + '<div class="aviso erro">Não foi possível carregar o CRM: ' + esc(C.erro) + ' <button class="btn sec" data-acao="crm-recarregar">Tentar outra vez</button></div>';
    }
    if (C.estado !== "pronto") return h + '<div class="tabela">' + [1, 2, 3, 4].map((i) => '<div class="esqueleto"><i style="width:' + (30 + i * 12) + '%"></i></div>').join("") + "</div>";
    if (!listaClientes().length && C.tab !== "importar") {
      return h + '<div class="vazio"><h3>O CRM ainda está vazio</h3><p>Importa o ficheiro de dados iniciais (clientes e vendas do SAF-T de janeiro a setembro e as barbearias das bases de leads) ou um SAF-T exportado do Multixop.</p>' +
        (podeImportar(S.eu) ? '<div class="acts"><button class="btn pri" data-acao="crm-tab" data-tab="importar">Importar dados</button></div>' : "<p>Pede à administração ou ao chefe do Comercial para importar os dados.</p>") + "</div>";
    }
    if (C.tab === "hoje") return h + vistaHoje();
    if (C.tab === "loja" && ctx.loja) return h + ctx.loja.vista({ dado, barrasMes, barrasH });
    if (C.tab === "funil") return h + vistaFunil();
    if (C.tab === "analise") return h + vistaAnalise();
    if (C.tab === "precos" && eGestor(S.eu)) return h + vistaPrecos();
    if (C.tab === "proformas" && ctx.vistaProformas) return h + ctx.vistaProformas();
    if (C.tab === "mapa") return h + MAPA.vista();
    if (C.tab === "importar") return h + vistaImportar();
    return h + vistaClientes();
  }

  /* ---------- Registo rápido do resultado (v1.66) ---------- */
  const refazer = (el) => (el?.closest?.(".painel") ? renderPainel(true) : render());
  function diasUteis(n) {
    const d = new Date(); let f = 0;
    while (f < n) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) f++; }
    return ymd(d);
  }
  // Grava um contacto com o resultado e o próximo passo que esse resultado pede; acerta a etapa do cliente.
  async function registarResultado(id, { tipo = "nota", resultado = null, texto = "", prox, data }) {
    const c = C.clientes[id]; if (!c) return null;
    const R = RESULTADOS[resultado];
    if (prox === undefined) prox = R?.prox || "";
    if (data === undefined) data = R && R.dias != null ? diasUteis(R.dias) : null;
    const r = await api.crm.contacto({ cliente_id: id, tipo, texto: texto || "", proximo_passo: prox || "", data_proximo: data || null, ...(resultado ? { resultado } : {}) });
    if (r && !C.contactos.some((x) => x.id === r.id)) { C.contactos.unshift(r); C.versao++; }
    if (resultado === "encomenda" && c.etapa !== "cliente") gravar(id, { etapa: "cliente" });
    else if (c.etapa === "lead" && ["chamada", "visita", "whatsapp", "email", "reuniao"].includes(tipo)) gravar(id, { etapa: "contactado" });
    else if (c.etapa !== "cliente" && tipo === "proposta") gravar(id, { etapa: "proposta" });
    return r;
  }
  function abrirEncomenda(id) { // abre a encomenda nova já com o cliente (o mesmo que o botão «Encomenda» da ficha)
    const b = document.createElement("button"); b.hidden = true; b.dataset.acao = "enc-nova"; b.dataset.cliente = id;
    document.body.append(b); b.click(); b.remove();
  }
  async function concluirRes(id, res, canal, data, el) {
    const k = el.dataset.chave, mk = el.dataset.mk, R = RESULTADOS[res], noPainel = !!el.closest(".painel");
    el.closest(".ct-rapido")?.querySelectorAll("button").forEach((b) => { b.disabled = true; });
    try {
      const r = await registarResultado(id, { tipo: canal, resultado: res, data: data || undefined });
      C.rapAberto.delete(k); delete C.rapCanal[k]; if (C.rapData?.chave === k) C.rapData = null; waAbertos.delete(id);
      if (mk) ctx.abordar?.feita?.(mk);
      toast("Registado: " + R.r + (r?.data_proximo ? " · " + (r.proximo_passo || "próximo passo") + " a " + rotData(r.data_proximo) : ""));
      if (res === "encomenda") abrirEncomenda(id);
      else if (noPainel) renderPainel(true); else render();
    } catch (e) { el.closest(".ct-rapido")?.querySelectorAll("button").forEach((b) => { b.disabled = false; }); falha(e); }
  }
  // chamado pelo «Abordar hoje» (com o estado guardado aqui)
  function rapido({ chave, clienteId, extra = "", titulo, canal }) {
    return rapidoHtml({ chave, clienteId, extra, titulo, canal: canal || C.rapCanal[chave] || (C.rapData?.chave === chave ? C.rapData.canal : ""), pedirData: C.rapData?.chave === chave ? C.rapData : null });
  }

  /* ---------- Hoje: o que há para fazer no Comercial ---------- */
  function contagemHoje() {
    const hj = ymd(new Date());
    return seguimentos().filter((x) => x.data_proximo <= hj).length + (ctx.abordar?.contagem() || 0) + (ctx.prospecao?.()?.contagem?.() || 0);
  }
  function linhaSeg(x, hj) {
    const c = C.clientes[x.cliente_id], n = numeroWa(c), k = "seg-" + c.id, aberto = C.rapAberto.has(k), at = x.data_proximo < hj;
    return '<div class="lc hj-lc"><button class="c-link" data-acao="crm-abrir" data-id="' + c.id + '">' + esc(c.nome) + "</button>" +
      "<small>" + esc(x.proximo_passo || "Voltar a contactar") + ' · <span class="' + (at ? "at" : "") + '">' + (at ? "atrasado, era " : x.data_proximo === hj ? "hoje, " : "") + esc(rotData(x.data_proximo)) + "</span></small>" +
      '<span class="lc-acts">' + (n ? '<a class="btn sec" href="https://wa.me/' + n + '" target="_blank" rel="noopener" data-acao="crm-hoje-wa" data-chave="' + k + '">' + I.balao + "WhatsApp</a>" : "") +
      '<button class="btn ' + (aberto ? "pri" : "sec") + '" data-acao="crm-hoje-reg" data-chave="' + k + '" aria-expanded="' + aberto + '">Registar</button></span>' +
      (aberto ? rapido({ chave: k, clienteId: c.id }) : "") + "</div>";
  }
  function vistaHoje() {
    const hj = ymd(new Date()), seg = seguimentos(), segHoje = seg.filter((x) => x.data_proximo <= hj), segProx = seg.filter((x) => x.data_proximo > hj);
    const prs = ctx.prospecao?.(); if (prs?.estado?.() === "por-carregar") prs.carregar?.();
    const nPrs = prs?.contagem?.() || 0, nAb = ctx.abordar?.contagem() || 0, contactar = listaContactar();
    let h = '<div class="hj-resumo">' +
      '<div class="kpi' + (segHoje.length ? " alerta-kpi" : "") + '"><span>Seguimentos para hoje</span><b>' + segHoje.length + "</b></div>" +
      '<div class="kpi"><span>Clientes a contactar</span><b>' + contactar.length + "</b></div>" +
      (ctx.abordar ? '<div class="kpi"><span>Abordar hoje</span><b>' + nAb + "</b></div>" : "") +
      (prs ? '<div class="kpi' + (nPrs ? " alerta-kpi" : "") + '"><span>Propostas por aprovar</span><b>' + nPrs + "</b></div>" : "") + "</div>";
    h += '<section class="cartao-sec"><h3>Seguimentos para hoje <span class="mono" style="color:var(--faint);font-weight:400">' + segHoje.length + "</span></h3>" +
      "<p>Os próximos passos marcados nos contactos, com data de hoje ou já passada. Depois de falares com o cliente, carrega em <b>Registar</b> e escolhe como correu.</p>" +
      (segHoje.length ? '<div class="lista-crm">' + segHoje.map((x) => linhaSeg(x, hj)).join("") + "</div>" : '<p class="muted">Nada marcado para hoje.</p>') +
      (segProx.length ? '<details class="hj-prox"><summary>Nos próximos 7 dias: ' + segProx.length + "</summary>" + '<div class="lista-crm">' + segProx.map((x) => linhaSeg(x, hj)).join("") + "</div></details>" : "") + "</section>";
    if (prs && nPrs) h += '<section class="cartao-sec hj-prs"><div><h3>Prospeção: ' + nPrs + (nPrs === 1 ? " proposta por aprovar" : " propostas por aprovar") + "</h3>" +
      "<p>Primeiras mensagens a barbearias novas, preparadas pelo agente. Abre-se uma de cada vez: depois de aprovares ou rejeitares, aparece logo a seguinte.</p></div>" +
      '<div class="acts"><button class="btn pri" data-acao="crm-prs-comecar">Aprovar uma a uma</button><a class="btn sec" href="#prospecao">Ver todas</a></div></section>';
    h += blocoContactar(contactar);
    if (ctx.abordar) h += '<div class="hj-abordar">' + ctx.abordar.vista() + "</div>";
    return h;
  }

  function listaContactar() { return visiveis().filter((c) => statsDe(c)?.aContactar).sort((a, b) => statsDe(b).total - statsDe(a).total); }
  function blocoContactar(contactar) {

    const MAX = 40, dr = diasRepor();
    let h = '<section class="cartao-sec"><h3>Clientes a contactar <span class="mono" style="color:var(--faint);font-weight:400">' + contactar.length + "</span></h3>" +
      "<p>Quem encomenda com regularidade e já passou 1,5 vezes o seu ritmo, e todos os outros clientes ao fim de <b>" + dr + " dias</b> sem comprar (reposição). Primeiro os que valem mais. Quem foi contactado depois da última compra sai da lista durante 30 dias.</p>" +
      (eGestor(S.eu) ? '<label class="crm-repor" for="crm-dias-repor">Prazo da reposição <input id="crm-dias-repor" class="inp mini n" type="number" min="15" max="365" step="1" value="' + dr + '"> dias</label>' : "") +
      (eGestor(S.eu) ? semanaHtml() : "") +
      (eGestor(S.eu) ? '<details class="crm-msg"><summary>Mensagem do WhatsApp</summary><label class="sr" for="crm-msg-repor">Mensagem de reposição</label><textarea id="crm-msg-repor" class="inp" rows="3">' + esc((S.config?.crm_msg_reposicao || "").trim() || MSG_REPOR) + "</textarea>" +
        '<small class="muted">Na mensagem, {eu} passa a ser o nome de quem envia, {marca} a TwentySix ou a 26 Tech, {semanas} as semanas desde a última encomenda e {produtos} os dois produtos que o cliente mais compra. Apaga o texto todo para voltar à mensagem de origem.</small></details>' : "") +
      (contactar.length ? '<div class="lista-crm">' + contactar.slice(0, MAX).map((c) => { const s = statsDe(c), wa = linkWa(c, statsDe(c, "todas") || s);
        return '<div class="lc"><button class="c-link" data-acao="crm-abrir" data-id="' + c.id + '">' + esc(c.nome) + "</button><small>" +
        (s.regular ? "encomenda a cada " + s.ritmo + " dias" : s.compras === 1 ? "comprou uma vez" : s.compras + " compras") + " · sem comprar há " + s.dias + " dias · " + eur(s.total) + '</small><span class="lc-acts">' +
        (waAbertos.has(c.id) ? ""
          : wa ? '<a class="btn sec" href="' + esc(wa) + '" target="_blank" rel="noopener" data-acao="crm-wa" data-id="' + c.id + '">' + I.balao + "WhatsApp</a>" : '<span class="lc-tel"><label class="sr" for="crm-tel-' + c.id + '">Telemóvel de ' + esc(c.nome) + '</label><input id="crm-tel-' + c.id + '" class="inp mini" type="tel" inputmode="tel" placeholder="Telemóvel" autocomplete="off"><button class="btn sec" data-acao="crm-tel-guardar" data-id="' + c.id + '">Guardar</button></span>') +
        '<button class="btn sec" data-acao="crm-tarefa" data-id="' + c.id + '">' + I.plus + "Tarefa</button></span>" +
        (waAbertos.has(c.id) ? rapido({ chave: "wa-" + c.id, clienteId: c.id, canal: "whatsapp", titulo: "Mensagem enviada. Como correu?" }) : "") + "</div>"; }).join("") + "</div>" +
        (contactar.length > MAX ? '<p class="muted">E mais ' + (contactar.length - MAX) + ': vê todos em Clientes e leads, no filtro «A contactar».</p>' : "") : '<p class="muted">Ninguém em atraso.</p>') + "</section>";
    return h;
  }

  /* ---------- Bloco do Início (Comercial) ---------- */
  function seguimentos() {
    const ult = new Map();
    for (const x of C.contactos) { const a = ult.get(x.cliente_id); if (!a || String(x.criado_em) > String(a.criado_em)) ult.set(x.cliente_id, x); }
    const lim = ymd(new Date(Date.now() + 7 * 864e5));
    return [...ult.values()].filter((x) => x.data_proximo && x.data_proximo <= lim && C.clientes[x.cliente_id] && C.clientes[x.cliente_id].etapa !== "perdido")
      .filter((x) => eGestor(S.eu) || !C.clientes[x.cliente_id].responsavel_id || C.clientes[x.cliente_id].responsavel_id === S.eu.id)
      .sort((a, b) => a.data_proximo.localeCompare(b.data_proximo));
  }
  function blocoInicio() {
    if (!podeCrm(S.eu)) return "";
    if (C.estado === "por-carregar") carregar();
    if (C.estado !== "pronto" || !listaClientes().length) return "";
    const { porCod } = calc(), vs = visiveis(), hj = ymd(new Date());
    const aContactar = vs.filter((c) => porCod.get(c.codigo_multixop)?.aContactar).length;
    const risco = vs.filter((c) => porCod.get(c.codigo_multixop)?.estado === "risco").length;
    const leads = vs.filter((c) => c.etapa === "lead").length;
    const seg = seguimentos();
    return '<section class="cartao-sec"><h3>Comercial <a class="c-link" href="#comercial" style="font-size:13px;margin-left:8px">Abrir</a></h3><div class="resumo-crm resumo-aud">' +
      '<button class="kpi' + (aContactar ? " alerta-kpi" : "") + '" data-acao="crm-ir" data-v="contactar"><span>Clientes a contactar</span><b>' + num(aContactar) + '</b></button>' +
      '<button class="kpi" data-acao="crm-ir" data-v="risco"><span>Em risco</span><b>' + num(risco) + '</b></button>' +
      '<button class="kpi" data-acao="crm-ir" data-v="leads"><span>Leads por trabalhar</span><b>' + num(leads) + "</b></button></div>" +
      (seg.length ? '<div class="seg-lista">' + seg.slice(0, 5).map((x) => '<button class="seg-linha" data-acao="crm-abrir" data-id="' + x.cliente_id + '"><span><b>' + esc(C.clientes[x.cliente_id].nome) + "</b><small>" + esc(x.proximo_passo || "Voltar a contactar") + '</small></span><small class="' + (x.data_proximo < hj ? "at" : "") + '">' + (x.data_proximo < hj ? "Atrasado · " : x.data_proximo === hj ? "Hoje · " : "") + esc(rotData(x.data_proximo)) + "</small></button>").join("") + "</div>" : "") +
      (ctx.abordar ? ctx.abordar.blocoInicio() : "") +
      "</section>";
  }
  const contagem = () => (C.estado !== "pronto" ? 0 : seguimentos().filter((x) => x.data_proximo <= ymd(new Date())).length);

  /* ---------- Clientes e leads ---------- */
  function filtrados() {
    const { porCod } = calc();
    const q = normalizar(C.q);
    let l = visiveis();
    if (C.vista === "clientes") l = l.filter((c) => c.etapa === "cliente" || porCod.has(c.codigo_multixop));
    else if (C.vista === "leads") l = l.filter((c) => c.etapa !== "cliente" && !porCod.has(c.codigo_multixop));
    if (C.fEtapa) l = l.filter((c) => c.etapa === C.fEtapa);
    if (C.fEstado) l = l.filter((c) => (C.fEstado === "contactar" ? statsDe(c)?.aContactar : estadoDe(c) === C.fEstado));
    if (C.fDistrito) l = l.filter((c) => (C.fDistrito === "sem" ? !c.distrito : c.distrito === C.fDistrito));
    if (C.fResp) l = l.filter((c) => (C.fResp === "nenhum" ? !c.responsavel_id : c.responsavel_id === C.fResp));
    if (q) l = l.filter((c) => normalizar([c.nome, c.nif, c.concelho, c.distrito, c.telefone, c.email, c.codigo_multixop].join(" ")).includes(q));
    const ordem = C.ordem || (C.vista === "leads" ? "score" : "total");
    const st = (c) => statsDe(c);
    const cmp = {
      total: (a, b) => (st(b)?.total || 0) - (st(a)?.total || 0),
      recente: (a, b) => String(st(b)?.ultima || "").localeCompare(String(st(a)?.ultima || "")),
      parado: (a, b) => (st(b)?.dias ?? -1) - (st(a)?.dias ?? -1),
      score: (a, b) => (b.score ?? -1) - (a.score ?? -1) || a.nome.localeCompare(b.nome, "pt"),
      nome: (a, b) => a.nome.localeCompare(b.nome, "pt"),
    }[ordem];
    return l.sort(cmp);
  }

  function vistaClientes() {
    const { porCod } = calc();
    const vs = visiveis();
    const compraram = vs.filter((c) => porCod.has(c.codigo_multixop));
    const n = (e) => compraram.filter((c) => porCod.get(c.codigo_multixop).estado === e).length;
    const aContactar = compraram.filter((c) => porCod.get(c.codigo_multixop).aContactar).length;
    const leads = vs.filter((c) => c.etapa === "lead").length;
    const resumo = [["", "Compraram", compraram.length], ["ativo", "Ativos", n("ativo")], ["morno", "Mornos", n("morno")], ["risco", "Em risco", n("risco")], ["perdido", "Perdidos", n("perdido")], ["contactar", "A contactar", aContactar]];
    let h = '<div class="resumo-crm">' + resumo.map(([k, r, v]) => '<button class="kpi' + (C.fEstado === k && k ? " on" : "") + (k === "contactar" ? " alerta-kpi" : "") + '" data-acao="crm-fest" data-v="' + k + '"><span>' + r + "</span><b>" + num(v) + "</b></button>").join("") +
      '<button class="kpi" data-acao="crm-vista" data-v="leads"><span>Leads por trabalhar</span><b>' + num(leads) + "</b></button></div>";
    const pessoas = ativos();
    h += '<div class="barra"><div class="seg" role="group" aria-label="Mostrar">' + [["clientes", "Clientes"], ["leads", "Leads"], ["todos", "Todos"]].map(([k, r]) => '<button data-acao="crm-vista" data-v="' + k + '" aria-pressed="' + (C.vista === k) + '">' + r + "</button>").join("") + "</div>" +
      '<div class="ferr"><label class="pesq">' + I.lupa + '<span class="sr">Pesquisar clientes</span><input id="crm-q" type="search" placeholder="Nome, NIF, concelho…" value="' + esc(C.q) + '"></label>' +
      sel("crm-fetapa", "Etapa", C.fEtapa, [["", "Todas as etapas"], ...Object.entries(ETAPAS)]) +
      (C.vista !== "leads" ? sel("crm-festado", "Estado", C.fEstado, [["", "Todos os estados"], ...Object.entries(ESTADOS).filter(([k]) => k !== "sem"), ["contactar", "A contactar"]]) : "") +
      sel("crm-fdist", "Distrito", C.fDistrito, [["", "Todos os distritos"], ["sem", "Sem distrito"], ...DISTRITOS.map((d) => [d, d])]) +
      sel("crm-fresp", "Responsável", C.fResp, [["", "Todos os responsáveis"], ["nenhum", "Sem responsável"], ...pessoas.map((p) => [p.id, p.nome])]) +
      sel("crm-ordem", "Ordenar", C.ordem || (C.vista === "leads" ? "score" : "total"), [["total", "Ordenar: maior valor"], ["recente", "Ordenar: compra mais recente"], ["parado", "Ordenar: mais tempo sem comprar"], ["score", "Ordenar: pontuação do lead"], ["nome", "Ordenar: nome"]]) +
      "</div></div>";
    const l = filtrados();
    h += '<div class="tabela-scroll"><table class="crm-tabela cli-tab"><thead><tr><th>Cliente</th><th>Etapa</th><th>Estado</th><th class="n">Total</th><th>Última compra</th><th>Responsável</th></tr></thead><tbody>';
    const pg = paginar(l, C.pag, 25); C.pag = pg.pag;
    h += pg.itens.map((c) => {
      const s = statsDe(c), e = s?.estado || "sem";
      const local = [c.concelho, c.distrito].filter(Boolean).join(", ");
      const sub = [TIPOS[c.tipo] || "", local, c.nif && c.tipo !== "lead" ? "NIF " + c.nif : "", c.origem === "base_leads" && c.score != null ? "pontuação " + c.score : ""].filter(Boolean).join(" · ");
      return '<tr data-acao="crm-abrir" data-id="' + c.id + '" tabindex="0"><td><span class="c-nome">' + esc(c.nome) + (s?.aContactar ? ' <span class="pill-at">A contactar</span>' : "") + "</span><small>" + esc(sub) + "</small></td>" +
        '<td><span class="etapa e-' + c.etapa + '">' + ETAPAS[c.etapa] + "</span></td>" +
        "<td>" + (s ? '<span class="rec r-' + e + '" title="' + esc(ESTADO_AJUDA[e]) + '"><i></i>' + ESTADOS[e] + "</span>" : '<span class="muted">—</span>') + "</td>" +
        '<td class="n">' + (s ? eur(s.total) : "—") + "</td><td>" + (s ? esc(rotData(s.ultima)) + '<small>há ' + s.dias + " dias</small>" : "—") + "</td>" +
        "<td>" + (c.responsavel_id ? '<span class="resp">' + av(c.responsavel_id) + "<span>" + esc(nomeDe(c.responsavel_id).split(" ")[0]) + "</span></span>" : '<span class="muted">—</span>') + "</td></tr>";
    }).join("");
    if (!l.length) h += '<tr><td colspan="6" class="vazio-linha">Nenhum cliente corresponde aos filtros.</td></tr>';
    h += "</tbody></table></div>";
    h += paginador(pg, "crm-pag", pg.total === 1 ? "registo" : "registos");
    return h;
  }
  function sel(id, rotulo, atual, opcoes) {
    return '<label class="sr" for="' + id + '">' + rotulo + '</label><select class="sel" id="' + id + '">' + opcoes.map(([k, r]) => '<option value="' + esc(k) + '"' + (String(atual) === String(k) ? " selected" : "") + ">" + esc(r) + "</option>").join("") + "</select>";
  }

  /* ---------- Funil ---------- */
  function vistaFunil() {
    let l = visiveis();
    if (C.funilDistrito) l = l.filter((c) => c.distrito === C.funilDistrito);
    if (C.funilResp) l = l.filter((c) => (C.funilResp === "nenhum" ? !c.responsavel_id : c.responsavel_id === C.funilResp));
    const cont = Object.fromEntries(Object.keys(ETAPAS).map((k) => [k, l.filter((c) => c.etapa === k)]));
    let h = '<div class="barra"><div class="periodo"><b>Funil de vendas</b><span>Arrasta um cartão para mudar de etapa. Um lead que compra passa sozinho a cliente na importação seguinte.</span></div><div class="ferr">' +
      sel("crm-fundist", "Distrito", C.funilDistrito, [["", "Todos os distritos"], ...DISTRITOS.map((d) => [d, d])]) +
      sel("crm-funresp", "Responsável", C.funilResp, [["", "Todos os responsáveis"], ["nenhum", "Sem responsável"], ...ativos().map((p) => [p.id, p.nome])]) + "</div></div>";
    const ganhos = cont.cliente.filter((c) => c.origem !== "multixop").length;
    const notas = { lead: "por contactar", contactado: "já houve conversa", proposta: "proposta enviada", cliente: ganhos ? num(ganhos) + " vieram de leads" : "clientes do Multixop" };
    h += '<div class="conversao">' + ["lead", "contactado", "proposta", "cliente"].map((k) =>
      '<div><span>' + ETAPAS[k] + "</span><b>" + num(cont[k].length) + "</b><small>" + notas[k] + "</small></div>").join('<span class="seta">' + I.seta + "</span>") + "</div>";
    h += '<div class="funil">';
    for (const [k, rot] of Object.entries(ETAPAS)) {
      const ord = cont[k].sort((a, b) => (statsDe(b)?.total || 0) - (statsDe(a)?.total || 0) || (b.score ?? -1) - (a.score ?? -1));
      const tot = ord.reduce((s, c) => s + (statsDe(c)?.total || 0), 0);
      h += '<div class="col funil-col" data-etapa="' + k + '"><div class="col-h"><span class="etapa e-' + k + '">' + rot + '</span><span class="n">' + num(ord.length) + "</span>" + (tot ? '<span class="n" style="margin-left:auto">' + eur(tot) + "</span>" : "") + "</div>";
      h += ord.slice(0, 40).map((c) => {
        const s = statsDe(c);
        return '<div class="cartao" draggable="true" data-acao="crm-abrir" data-id="' + c.id + '" data-cliente="1" tabindex="0" role="button"><span class="t">' + esc(c.nome) + '</span><span class="meta">' +
          (c.concelho || c.distrito ? "<span>" + esc(c.concelho || c.distrito) + "</span>" : "") + (s ? '<span class="mono">' + eur(s.total) + "</span>" : c.score != null ? '<span class="mono">' + c.score + " pts</span>" : "") +
          (c.responsavel_id ? av(c.responsavel_id) : "") + "</span></div>";
      }).join("");
      if (ord.length > 40) h += '<button class="add" data-acao="crm-ver-etapa" data-v="' + k + '">E mais ' + num(ord.length - 40) + " · ver na lista</button>";
      h += "</div>";
    }
    return h + "</div>";
  }

  /* ---------- Análise ---------- */
  function vistaAnalise() {
    const todasM = vendasDe();
    const meses = [...new Set(C.vendas.map((v) => v.data.slice(0, 7)))].sort();
    const p = C.periodo;
    const vendas = !p ? todasM : p === "3m" ? todasM.filter((v) => meses.slice(-3).includes(v.data.slice(0, 7))) : todasM.filter((v) => v.data.startsWith(p));
    const ft = vendas.filter((v) => v.tipo !== "NC"), nc = vendas.filter((v) => v.tipo === "NC");
    const total = vendas.reduce((s, v) => s + +v.valor, 0);
    const docs = new Set(ft.map((v) => v.documento)), compradores = new Set(ft.map((v) => v.cliente_codigo));
    const devol = nc.reduce((s, v) => s + +v.valor, 0);
    const precoMed = {};
    for (const v of ft) if (+v.preco > 0) { const x = (precoMed[v.produto_codigo] ||= { q: 0, val: 0 }); x.q += +v.qtd; x.val += +v.valor; }
    const ofertas = ft.filter((v) => +v.preco === 0 && +v.qtd > 0);
    const valorOfertas = ofertas.reduce((s, v) => s + (precoMed[v.produto_codigo]?.q ? (precoMed[v.produto_codigo].val / precoMed[v.produto_codigo].q) * v.qtd : 0), 0);
    const opcoesPeriodo = [["", "Todo o período"], ["3m", "Últimos 3 meses"],
      ...meses.map((m) => [m, MES_L[+m.slice(5) - 1].replace(/^./, (x) => x.toUpperCase()) + " " + m.slice(0, 4)])];
    let h = '<div class="barra"><div class="periodo"><b>Vendas da faturação (sem IVA)</b><span>Fonte: SAF-T do Multixop' + (C.vendas.length ? ", " + esc(rotData(C.vendas[0].data)) + " a " + esc(rotData(calc().ref)) : "") + '. As notas de crédito já estão descontadas.</span></div><div class="ferr">' + sel("crm-periodo", "Período", p, opcoesPeriodo) + "</div></div>";
    // v1.71: registos por trás de cada número
    const nm = nomesCod(), colDoc = [["Data"], ["Documento"], ["Cliente"], ["Valor sem IVA", 1]];
    const linhaDoc = (d) => [rotData(d.data), d.doc, nm[d.cli] || d.cli, eur2(d.val)];
    const base = (valor, reg, conta) => () => ({ valor, periodo: perTxt(), atualizado: atualSaft(), reg: reg(), conta });
    const regVendas = () => ({ colunas: colDoc, linhas: porDoc(vendas).map(linhaDoc), total: ["Total", "", "", eur2(total)], intro: "Uma linha por fatura ou nota de crédito (as notas de crédito aparecem a negativo)." });
    const regFaturas = () => { const l = porDoc(ft); return { colunas: colDoc, linhas: l.map(linhaDoc), total: ["Total", num(l.length) + " faturas", "", eur2(l.reduce((s2, d) => s2 + d.val, 0))] }; };
    const regCompr = () => { const m = new Map(); for (const v of ft) { const x = m.get(v.cliente_codigo) || { docs: new Set(), val: 0 }; x.docs.add(v.documento); x.val += +v.valor; m.set(v.cliente_codigo, x); }
      return { colunas: [["Cliente"], ["Faturas", 1], ["Valor sem IVA", 1]], linhas: [...m.entries()].sort((a, b) => b[1].val - a[1].val).map(([c, x]) => [nm[c] || c, num(x.docs.size), eur2(x.val)]), total: [num(m.size) + " clientes", "", ""] }; };
    const regDevol = () => { const l = porDoc(nc); return { colunas: colDoc, linhas: l.map(linhaDoc), total: ["Total", "", "", eur2(devol)] }; };
    const regOfertas = () => ({ colunas: [["Data"], ["Documento"], ["Cliente"], ["Produto"], ["Unid.", 1], ["Valor aprox.", 1]],
      linhas: ofertas.slice().sort((a, b) => b.data.localeCompare(a.data)).map((v) => [rotData(v.data), v.documento, nm[v.cliente_codigo] || v.cliente_codigo, C.produtos[v.produto_codigo]?.descricao || v.descricao, num(+v.qtd), precoMed[v.produto_codigo]?.q ? eur2((precoMed[v.produto_codigo].val / precoMed[v.produto_codigo].q) * v.qtd) : "—"]),
      total: ["Total", "", "", "", num(ofertas.reduce((s2, v) => s2 + +v.qtd, 0)), eur2(valorOfertas)] });
    const medio = docs.size ? (total - devol) / docs.size : 0;
    h += '<div class="dados">' +
      dado("Vendas", eur(total), "", "", oi("crm-vendas", base(eur(total), regVendas, "Faturas " + eur(total - devol) + " − notas de crédito " + eur(-devol) + " = " + eur(total)))) +
      dado("Faturas", num(docs.size), "", "", oi("crm-faturas", base(num(docs.size), regFaturas))) +
      dado("Clientes que compraram", num(compradores.size), "", "", oi("crm-compradores", base(num(compradores.size), regCompr))) +
      dado("Valor médio por fatura", eur(medio), "", "", oi("crm-medio", base(eur(medio), regFaturas, eur(total - devol) + " ÷ " + num(docs.size) + " faturas = " + eur(medio)))) +
      dado("Devoluções (notas de crédito)", eur(-devol), devol < 0 ? "at" : "", "", oi("crm-devol", base(eur(-devol), regDevol))) +
      dado("Ofertas", num(ofertas.reduce((s, v) => s + +v.qtd, 0)) + " un.", "", "≈ " + eur(valorOfertas) + " em produto", oi("crm-ofertas", base(num(ofertas.reduce((s2, v) => s2 + +v.qtd, 0)) + " un.", regOfertas))) + "</div>";

    h += secaoIndicadores();

    // por mês
    if (!p || p === "3m") {
      const porMes = meses.filter((m) => !p || meses.slice(-3).includes(m)).map((m) => [m, vendas.filter((v) => v.data.startsWith(m)).reduce((s, v) => s + +v.valor, 0)]);
      h += '<section class="cartao-sec"><h3>Vendas por mês</h3>' + barrasMes(porMes) + (porMes.length && porMes[porMes.length - 1][0] === meses[meses.length - 1] && calc().ref.slice(8) !== "31" && +calc().ref.slice(8) < 28 ? '<p class="nota-tab">O último mês está incompleto: os dados vão até ' + esc(rotData(calc().ref)) + ".</p>" : "") + "</section>";
    }
    // por linha de negócio
    const porLinha = {};
    for (const v of vendas) { const k = C.produtos[v.produto_codigo]?.linha || "produtos"; porLinha[k] = (porLinha[k] || 0) + +v.valor; }
    h += '<div class="duas"><section class="cartao-sec"><h3>Por linha de negócio</h3>' + barrasH(Object.entries(porLinha).sort((a, b) => b[1] - a[1]).map(([k, v]) => [LINHAS[k] || k, v]), total) + "</section>";
    // estado dos clientes
    const { porCod } = calc();
    const segs = ["ativo", "morno", "risco", "perdido"].map((e) => [e, visiveis().filter((c) => porCod.get(c.codigo_multixop)?.estado === e).length]);
    const totSeg = segs.reduce((s, x) => s + x[1], 0);
    h += '<section class="cartao-sec"><h3>Estado dos clientes</h3><p>Conta os dias desde a última compra até ' + esc(rotData(calc().ref)) + ".</p>" +
      barrasH(segs.map(([e, n]) => [ESTADOS[e] + " · " + ESTADO_AJUDA[e], n]), totSeg, true) + "</section></div>";

    // produtos
    const porProd = new Map();
    for (const v of vendas) {
      const k = v.produto_codigo || v.descricao;
      const x = porProd.get(k) || { desc: C.produtos[v.produto_codigo]?.descricao || v.descricao, qtd: 0, valor: 0, clientes: new Set() };
      if (v.tipo !== "NC") { x.qtd += +v.qtd; x.clientes.add(v.cliente_codigo); }
      x.valor += +v.valor; porProd.set(k, x);
    }
    const prods = [...porProd.values()].filter((x) => x.qtd > 0 && x.valor > 0).sort((a, b) => b.valor - a.valor);
    const tabelaProd = (lista) => '<div class="tabela-scroll"><table class="ranking"><thead><tr><th>Produto</th><th class="n">Unidades</th><th class="n">Valor</th><th class="n">Clientes</th></tr></thead><tbody>' +
      lista.map((x) => "<tr><td>" + esc(x.desc) + '</td><td class="n">' + num(x.qtd) + '</td><td class="n">' + eur(x.valor) + '</td><td class="n">' + x.clientes.size + "</td></tr>").join("") + "</tbody></table></div>";
    const top10 = prods.slice(0, 10).reduce((s, x) => s + x.valor, 0);
    h += '<div class="duas"><section class="cartao-sec"><h3>Mais vendidos</h3><p>Os 10 primeiros fazem ' + (total ? Math.round((top10 / total) * 100) : 0) + "% das vendas.</p>" + tabelaProd(prods.slice(0, 12)) + "</section>";
    const nunca = Object.values(C.produtos).filter((x) => !porProd.has(x.codigo));
    h += '<section class="cartao-sec"><h3>Menos vendidos</h3><p>Produtos com vendas pagas no período, do menor para o maior valor. Os que só saíram como oferta não entram aqui.</p>' + tabelaProd(prods.slice(-10).reverse()) +
      '<details class="nunca"><summary>' + num(nunca.length) + " produtos do catálogo não venderam nada neste período</summary><ul>" + nunca.slice(0, 200).map((x) => "<li>" + esc(x.descricao) + "</li>").join("") + (nunca.length > 200 ? "<li>…</li>" : "") + "</ul></details></section></div>";

    h += secaoMargens(vendas);

    // a contactar + aniversários
    const contactar = visiveis().filter((c) => statsDe(c)?.aContactar).sort((a, b) => statsDe(b).dias - statsDe(a).dias);
    const mesAtual = new Date().getMonth(), mesSeg = (mesAtual + 1) % 12;
    const anos = visiveis().filter((c) => c.data_aniversario).map((c) => ({ c, m: +c.data_aniversario.slice(5, 7) - 1, d: +c.data_aniversario.slice(8) }))
      .filter((x) => x.m === mesAtual || x.m === mesSeg).sort((a, b) => ((a.m - mesAtual + 12) % 12) - ((b.m - mesAtual + 12) % 12) || a.d - b.d);
    h += '<div class="duas"><section class="cartao-sec"><h3>A contactar <span class="mono" style="color:var(--faint);font-weight:400">' + contactar.length + "</span></h3><p>Os clientes que já deviam ter voltado a encomendar estão agora no separador <b>Hoje</b>, com o WhatsApp e o registo de como correu.</p>" +
      '<div class="acts"><button class="btn sec" data-acao="crm-tab" data-tab="hoje">Abrir o separador Hoje</button></div></section>';
    h += '<section class="cartao-sec"><h3>Aniversários</h3><p>Este mês e o próximo. A data preenche-se na ficha de cada cliente.</p>' +
      (anos.length ? '<div class="lista-crm">' + anos.map(({ c, m, d }) => '<div class="lc"><button class="c-link" data-acao="crm-abrir" data-id="' + c.id + '">' + esc(c.nome) + "</button><small>" + d + " de " + MES_L[m] + "</small></div>").join("") + "</div>" : '<p class="muted">Ainda não há datas de aniversário preenchidas.</p>') + "</section></div>";

    // por distrito
    const linhas = DISTRITOS.map((d) => {
      const doD = visiveis().filter((c) => c.distrito === d);
      return { d, clientes: doD.filter((c) => porCod.has(c.codigo_multixop)).length, ativos: doD.filter((c) => ["ativo", "morno"].includes(porCod.get(c.codigo_multixop)?.estado)).length,
        leads: doD.filter((c) => c.etapa === "lead").length, emCurso: doD.filter((c) => ["contactado", "proposta"].includes(c.etapa)).length };
    }).filter((x) => x.clientes || x.leads || x.emCurso).sort((a, b) => b.ativos - a.ativos || b.leads - a.leads);
    const semDist = visiveis().filter((c) => porCod.has(c.codigo_multixop) && !c.distrito).length;
    h += '<section class="cartao-sec"><h3>Por distrito</h3><p>Clientes ativos são os que compraram nos últimos 90 dias. Leads disponíveis são barbearias que ainda não foram contactadas.' + (semDist ? " " + num(semDist) + " clientes ainda não têm distrito: preenche-o na ficha para aparecerem aqui." : "") + "</p>" +
      '<div class="tabela-scroll"><table class="ranking"><thead><tr><th>Distrito</th><th class="n">Clientes ativos</th><th class="n">Clientes</th><th class="n">Em negociação</th><th class="n">Leads disponíveis</th></tr></thead><tbody>' +
      linhas.map((x) => '<tr><td><button class="c-link" data-acao="crm-distrito" data-v="' + esc(x.d) + '">' + esc(x.d) + '</button></td><td class="n">' + x.ativos + '</td><td class="n">' + x.clientes + '</td><td class="n">' + x.emCurso + '</td><td class="n">' + x.leads + "</td></tr>").join("") +
      "</tbody></table></div></section>";
    h += '<p class="nota-tab">Os gastos fixos (rendas, fornecedores, viaturas) não estão no SAF-T de vendas; vão ficar no módulo do Financeiro.</p>';
    return h;
  }
  // Margens: precisam do custo de cada produto (sem IVA, por unidade), que só a direção muda
  // Indicadores do plano de crescimento: quantos compram em cada mês, quantos são novos e quantos novos repetem em 60 dias
  function secaoIndicadores() {
    const { porCod, ref } = calc();
    const cli = [...porCod.values()].filter((r) => r.compras > 0);
    if (!cli.length) return "";
    const meses = [...new Set(cli.flatMap((r) => [...r.datas].map((d) => d.slice(0, 7))))].sort().slice(-9);
    const fimMes = (m) => { const [y, mm] = m.split("-").map(Number); return new Date(Date.UTC(y, mm, 0)).toISOString().slice(0, 10); };
    const linhas = meses.map((m) => {
      const compraram = cli.filter((r) => [...r.datas].some((d) => d.startsWith(m))).length;
      const novos = cli.filter((r) => r.primeira.startsWith(m));
      const fechado = diasEntre(fimMes(m), ref) >= 60;
      const repetiram = novos.filter((r) => [...r.datas].some((d) => d > r.primeira && diasEntre(r.primeira, d) <= 60)).length;
      return { m, compraram, novos: novos.length, repetiram, fechado };
    });
    const parados = cli.filter((r) => r.dias > 90).length;
    const docs = cli.flatMap((r) => [...r.docs.values()].filter((d) => diasEntre(d.data, ref) <= 90).map((d) => d.valor)).filter((v) => v > 0);
    const nomeM = (m) => MES_L[+m.slice(5) - 1].slice(0, 3) + " " + m.slice(2, 4);
    let h = '<section class="cartao-sec crm-ind"><h3>Indicadores do plano de crescimento</h3><p>Contas feitas com as faturas importadas (até ' + esc(rotData(ref)) + "). A segunda encomenda é o ponto a acompanhar.</p>";
    const nm = nomesCod(), perI = "Até " + rotData(ref) + " · " + nomeMarcaAtual();
    const colCli = [["Cliente"], ["Dias com compras", 1], ["Última compra"], ["Total sem IVA", 1]], linhaCli = ([c, r]) => [nm[c] || c, num(r.compras), rotData(r.ultima), eur2(r.total)];
    const entradas = [...porCod.entries()].filter(([, r]) => r.compras > 0);
    const docs90 = cli.flatMap((r) => [...r.docs.values()].filter((d) => diasEntre(d.data, ref) <= 90 && d.valor > 0)).sort((a, b) => b.valor - a.valor);
    const medn = docs.length ? mediana(docs) : 0;
    h += '<div class="dados">' + dado("Clientes que já compraram", num(cli.length), "", "", oi("crm-cli", () => ({ valor: num(cli.length), periodo: perI, atualizado: atualSaft(), reg: { colunas: colCli, linhas: entradas.sort((a, b) => b[1].total - a[1].total).map(linhaCli) } }))) +
      dado("Sem comprar há mais de 90 dias", num(parados), parados ? "at" : "", Math.round((parados / cli.length) * 100) + "% dos clientes", oi("crm-parados", () => ({ valor: num(parados), periodo: perI, atualizado: atualSaft(),
        reg: { colunas: [["Cliente"], ["Última compra"], ["Dias sem comprar", 1], ["Total sem IVA", 1]], linhas: entradas.filter(([, r]) => r.dias > 90).sort((a, b) => b[1].total - a[1].total).map(([c, r]) => [nm[c] || c, rotData(r.ultima), num(r.dias), eur2(r.total)]) } }))) +
      dado("Encomenda mediana", eur(medn), "", "últimos 90 dias", oi("crm-mediana", () => ({ valor: eur(medn), periodo: "Últimos 90 dias até " + rotData(ref) + " · " + nomeMarcaAtual(), atualizado: atualSaft(),
        conta: num(docs90.length) + " faturas; a do meio vale " + eur(medn), reg: { colunas: [["Data"], ["Documento"], ["Valor sem IVA", 1]], linhas: docs90.map((d) => [rotData(d.data), d.documento, eur2(d.valor)]), intro: "Ordenadas do maior para o menor valor." } }))) + "</div>";
    h += '<div class="crm-ind-t"><table class="crm-tabela"><thead><tr><th>Mês</th><th class="n">Compraram</th><th class="n">Novos</th><th class="n">Novos que repetiram em 60 dias</th></tr></thead><tbody>' +
      linhas.slice().reverse().map((l) => "<tr><td>" + esc(nomeM(l.m)) + '</td><td class="n">' + num(l.compraram) + '</td><td class="n">' + num(l.novos) + '</td><td class="n">' +
        (!l.novos ? "—" : l.fechado ? num(l.repetiram) + " · " + Math.round((l.repetiram / l.novos) * 100) + "%" : '<span class="muted">' + num(l.repetiram) + " até agora</span>") + "</td></tr>").join("") + "</tbody></table></div>" +
      '<p class="nota-tab">«Novos que repetiram» só fica fechado 60 dias depois do fim do mês.</p></section>';
    return h;
  }

  /* ---------- v1.70: simulador de preços dos produtos (TwentySix e 26 Tech) ---------- */
  const lerPct = (x) => { const v = parseFloat(String(x).replace(/\s/g, "").replace("−", "-").replace(",", ".")); return Number.isFinite(v) ? v : null; };
  const simP = () => (C.simP ||= { meses: 12, preco: 0, perda: 0, custo: 0, novos: {} });
  /* ---------- v1.71: «De onde vem?» ---------- */
  const oi = (k, fn) => (ctx.origem ? ctx.origem.i(k, fn) : "");
  const eur2 = (v) => eur(v, 2);
  const nomesCod = () => Object.fromEntries(Object.values(C.clientes).filter((c) => c.codigo_multixop).map((c) => [c.codigo_multixop, c.nome]));
  function atualSaft() {
    const u = C.importacoes.slice().sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)))[0];
    if (!u) return "";
    const d = new Date(u.criado_em);
    return "Última importação: " + d.toLocaleString("pt-PT", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) + (u.ficheiro ? " · " + u.ficheiro : "") + (nomeDe(u.autor_id) ? " · por " + nomeDe(u.autor_id) : "") +
      ". Faturas até " + rotData(calc().ref) + ".";
  }
  const nomeMarcaAtual = () => ({ todas: "TwentySix, 26 Tech e Grooms", twentysix: "TwentySix", tech: "26 Tech", grooms: "Grooms" })[C.marca] || "";
  const perTxt = () => { const p = C.periodo; return (!p ? "Todo o período importado" : p === "3m" ? "Últimos 3 meses" : MES_L[+p.slice(5) - 1].replace(/^./, (x) => x.toUpperCase()) + " " + p.slice(0, 4)) + " · " + nomeMarcaAtual(); };
  // uma linha por documento (fatura ou nota de crédito)
  function porDoc(vendas) {
    const m = new Map();
    for (const v of vendas) { const d = m.get(v.documento) || { doc: v.documento, data: v.data, cli: v.cliente_codigo, tipo: v.tipo, val: 0 }; d.val += +v.valor; m.set(v.documento, d); }
    return [...m.values()].sort((a, b) => b.data.localeCompare(a.data) || a.doc.localeCompare(b.doc));
  }
  function vistaPrecos() {
    const P = simP(), marca = C.marca === "grooms" ? "todas" : C.marca;
    const desde = new Date(); desde.setMonth(desde.getMonth() - P.meses); const dIni = ymd(desde);
    const uni = (v) => (v.tipo === "NC" ? -Math.abs(+v.qtd) : +v.qtd);
    const por = new Map();
    for (const v of vendasDe(marca)) {
      if (!v.produto_codigo || (v.data || "") < dIni || C.produtos[v.produto_codigo]?.linha === "servicos" || C.produtos[v.produto_codigo]?.linha === "portes") continue;
      const x = por.get(v.produto_codigo) || { cod: v.produto_codigo, desc: C.produtos[v.produto_codigo]?.descricao || v.descricao, linha: C.produtos[v.produto_codigo]?.linha || "", q: 0, val: 0 };
      x.q += uni(v); x.val += +v.valor; por.set(v.produto_codigo, x);
    }
    const prods = [...por.values()].filter((x) => x.q > 0 && x.val > 0).sort((a, b) => b.val - a.val);
    const m = P.meses, fP = 1 + P.preco / 100, fQ = 1 - P.perda / 100, fC = 1 + P.custo / 100;
    const A = { val: 0, marg: 0, valCom: 0 }, Sx = { val: 0, marg: 0, valCom: 0 };
    let semCusto = 0, mUni1 = 0; // margem por mês com os preços novos e as unidades de hoje (para o ponto de equilíbrio)
    const linhas = prods.map((x) => {
      const q = x.q / m, preco = x.val / x.q, novo = P.novos[x.cod] ?? preco * fP, q1 = q * fQ, custo = C.custos?.[x.cod];
      const a = { val: q * preco, marg: custo == null ? null : q * (preco - custo) }, s1 = { val: q1 * novo, marg: custo == null ? null : q1 * (novo - custo * fC) };
      A.val += a.val; Sx.val += s1.val;
      if (custo == null) semCusto++; else { A.marg += a.marg; Sx.marg += s1.marg; A.valCom += a.val; Sx.valCom += s1.val; mUni1 += q * (novo - custo * fC); }
      return { x, q, preco, novo, custo, a, s: s1, mudou: P.novos[x.cod] != null };
    });
    const sinal = (d) => (d > 0 ? "+" : d < 0 ? "−" : "") + eur(Math.abs(d));
    const delta = (a, b) => { const d = b - a; return '<small class="' + (Math.abs(d) < 0.5 ? "" : d > 0 ? "sim-mais" : "sim-menos") + '">' + (Math.abs(d) < 0.5 ? "sem mudança" : sinal(d) + " por mês") + "</small>"; };
    const pctTxt = (v) => (Math.round(v * 10) / 10).toLocaleString("pt-PT") + " %";
    const nomeMarca = marca === "tech" ? "26 Tech" : marca === "twentysix" ? "TwentySix" : "TwentySix e 26 Tech";
    let h = '<p class="nota-tab">Muda os preços dos produtos ' + esc(nomeMarca) + " e vê o efeito nas vendas e na margem por mês. A base são as vendas do MultiXop " +
      (P.meses === 12 ? "dos últimos 12 meses" : "dos últimos " + P.meses + " meses") + ", a dividir pelos meses; o preço de hoje é o preço médio a que cada produto foi vendido (sem IVA, já com os descontos dos clientes). " +
      "A margem usa o custo de cada produto, que se escreve em Análise → Margens. Nada do que mudas aqui altera preços: é só uma simulação.</p>";
    h += '<div class="ferr"><label class="sr" for="sp-meses">Base</label><select id="sp-meses" class="sel">' + [[3, "Últimos 3 meses"], [6, "Últimos 6 meses"], [12, "Últimos 12 meses"]].map(([k, r]) => '<option value="' + k + '"' + (P.meses === k ? " selected" : "") + ">" + r + "</option>").join("") + "</select>" +
      '<button class="btn sec" data-acao="sp-repor">Repor</button></div>';
    if (!prods.length) return h + '<div class="vazio"><h3>Sem vendas neste período</h3><p>Escolhe outra marca ou um período maior.</p></div>';
    const campo = (k, rot, nota) => '<label>' + esc(rot) + '<span><input id="sp-' + k + '" inputmode="decimal" value="' + esc(String(P[k] || 0).replace(".", ",")) + '">%</span><small class="muted">' + esc(nota) + "</small></label>";
    h += '<section class="cartao-sec"><h3>O que queres testar</h3><div class="res-pesos sim-campos">' +
      campo("preco", "Mudança de preço em todos", "ex.: 5 sobe 5 %, −5 baixa") + campo("perda", "Unidades perdidas", "clientes que compram menos (−: ganhas)") + campo("custo", "Mudança no custo", "ex.: o fornecedor sobe 3 %") + "</div>" +
      '<p class="muted" style="margin:0">Na tabela podes escrever o preço novo de um produto em particular; esse fica fixo e não segue a percentagem.</p></section>';
    const pM = (o) => (o.valCom ? Math.round((o.marg / o.valCom) * 100) : 0);
    const oP = (k, valor, campo, conta) => oi(k, () => ({ valor, periodo: "Por mês · base: últimos " + P.meses + " meses · " + nomeMarca, atualizado: atualSaft(), conta,
      reg: campo ? { colunas: [["Produto"], ["Hoje", 1], ["Simulado", 1]], linhas: linhas.map((l) => [l.x.desc, l.a[campo] == null ? "sem custo" : eur2(l.a[campo]), l.s[campo] == null ? "sem custo" : eur2(l.s[campo])]), total: ["Total", eur2(A[campo]), eur2(Sx[campo])], intro: "Valores por mês de cada produto." } : null }));
    h += '<div class="kpis-mapa sim-kpis">' +
      '<div class="kpi"><span>Vendas por mês' + oP("sp-vendas", eur(Sx.val), "val", "Hoje " + eur(A.val) + " → simulado " + eur(Sx.val)) + '</span><b>' + eur(Sx.val) + "</b>" + delta(A.val, Sx.val) + "</div>" +
      '<div class="kpi"><span>Margem por mês' + oP("sp-margem", eur(Sx.marg), "marg", "Hoje " + eur(A.marg) + " → simulado " + eur(Sx.marg)) + '</span><b>' + eur(Sx.marg) + "</b>" + delta(A.marg, Sx.marg) + "</div>" +
      '<div class="kpi"><span>Margem sobre as vendas' + oP("sp-pct", pM(Sx) + " %", "marg", eur(Sx.marg) + " ÷ " + eur(Sx.valCom) + " (hoje " + pM(A) + " %)") + '</span><b>' + pM(Sx) + ' %</b><small class="muted">hoje ' + pM(A) + " %</small></div>" +
      '<div class="kpi"><span>Num ano' + oP("sp-ano", sinal((Sx.marg - A.marg) * 12), null, "(" + eur(Sx.marg) + " − " + eur(A.marg) + ") × 12") + '</span><b class="' + (Sx.marg - A.marg < -0.5 ? "neg" : "") + '">' + sinal((Sx.marg - A.marg) * 12) + "</b><small>de margem</small></div></div>";
    // ponto de equilíbrio: quantas unidades se podem perder (ou é preciso ganhar) para a margem ficar igual
    if (mUni1 > 0 && Math.abs(mUni1 - A.marg) > 0.5 && A.marg > 0) {
      const q = 1 - A.marg / mUni1;
      h += '<div class="aviso sim-eq"><span>' + (q > 0 ? "Com estes preços e custos, podem perder-se até <b>" + pctTxt(q * 100) + " das unidades</b> e a margem fica igual à de hoje."
        : "Com estes preços e custos, para a margem ficar igual à de hoje seria preciso vender <b>" + pctTxt(-q * 100) + " mais unidades</b>.") + "</span></div>";
    }
    if (semCusto) h += '<div class="aviso"><span>' + semCusto + (semCusto === 1 ? " produto não tem" : " produtos não têm") + " custo: contam nas vendas, mas não na margem. Preenche-o em Análise → Margens.</span></div>";
    h += '<section class="cartao-sec"><h3>Por produto</h3><div class="tabela-scroll"><table class="crm-tabela fin-tab sim-tab"><thead><tr><th>Produto</th><th class="n">Un./mês</th><th class="n">Preço hoje</th><th class="n">Preço novo</th><th class="n">Custo</th><th class="n">Vendas/mês</th><th class="n">Margem/mês</th></tr></thead><tbody>' +
      linhas.map((l, i) => "<tr><td>" + esc(l.x.desc) + (l.x.linha === "tech" && marca === "todas" ? ' <span class="tag-mini">26 Tech</span>' : "") + '</td><td class="n">' + (Math.round(l.q * 10) / 10).toLocaleString("pt-PT") + '</td><td class="n">' + eur(l.preco, 2) + "</td>" +
        '<td class="n"><label class="sr" for="sp-p-' + i + '">Preço novo de ' + esc(l.x.desc) + '</label><input class="res-aj-in" id="sp-p-' + i + '" data-sp-preco="' + esc(l.x.cod) + '" inputmode="decimal" placeholder="' + esc(l.novo.toFixed(2).replace(".", ",")) + '" value="' + (l.mudou ? esc(String(l.novo).replace(".", ",")) : "") + '"></td>' +
        '<td class="n">' + (l.custo == null ? '<span class="muted">—</span>' : eur(l.custo * fC, 2)) + '</td><td class="n">' + eur(l.s.val) + '<small class="res-serv ' + (l.s.val - l.a.val < -0.5 ? "sim-menos" : l.s.val - l.a.val > 0.5 ? "sim-mais" : "") + '">' + sinal(l.s.val - l.a.val) + "</small></td>" +
        '<td class="n">' + (l.s.marg == null ? '<span class="muted">sem custo</span>' : "<b>" + eur(l.s.marg) + '</b><small class="res-serv ' + (l.s.marg - l.a.marg < -0.5 ? "sim-menos" : l.s.marg - l.a.marg > 0.5 ? "sim-mais" : "") + '">' + sinal(l.s.marg - l.a.marg) + "</small>") + "</td></tr>").join("") +
      "</tbody></table></div></section>";
    return h;
  }

  function secaoMargens(vendas) {
    if (!C.custos) return "";
    const g = eGestor(S.eu), uni = (v) => (v.tipo === "NC" ? -Math.abs(+v.qtd) : +v.qtd);
    const porProd = new Map(), porCli = new Map();
    let vendasCom = 0, custoTot = 0, total = 0;
    for (const v of vendas) {
      const k = v.produto_codigo; if (!k) continue;
      const x = porProd.get(k) || { cod: k, desc: C.produtos[k]?.descricao || v.descricao, q: 0, val: 0 };
      x.q += uni(v); x.val += +v.valor; porProd.set(k, x); total += +v.valor;
      const c = C.custos[k];
      if (c != null) {
        vendasCom += +v.valor; custoTot += uni(v) * c;
        const y = porCli.get(v.cliente_codigo) || { cod: v.cliente_codigo, val: 0, custo: 0 };
        y.val += +v.valor; y.custo += uni(v) * c; porCli.set(v.cliente_codigo, y);
      }
    }
    const prods = [...porProd.values()].filter((x) => x.val > 0 && C.produtos[x.cod]?.linha !== "servicos").sort((a, b) => b.val - a.val);
    const semCusto = prods.filter((x) => C.custos[x.cod] == null);
    const margem = vendasCom - custoTot, pctM = vendasCom ? Math.round((margem / vendasCom) * 100) : 0;
    let h = '<section class="cartao-sec crm-margens"><h3>Margens</h3><p>Vendas menos o custo de cada produto (sem IVA). ' +
      (g ? "Escreve o custo por unidade na tabela: guarda sozinho e só a direção o pode mudar." : "O custo de cada produto é preenchido pela direção.") + "</p>";
    const colP = [["Produto"], ["Unid.", 1], ["Vendas", 1], ["Custo/un.", 1], ["Margem", 1]];
    const linhaP = (x) => { const c = C.custos[x.cod]; return [x.desc, num(Math.round(x.q)), eur2(x.val), c == null ? "sem custo" : eur2(c), c == null ? "—" : eur2(x.val - x.q * c)]; };
    const dM = (valor, reg, conta) => () => ({ valor, periodo: perTxt(), atualizado: atualSaft(), reg, conta });
    h += '<div class="dados">' + dado("Margem bruta", vendasCom ? eur(margem) : "—", "", vendasCom ? pctM + "% sobre as vendas com custo conhecido" : "falta o custo dos produtos",
        oi("crm-margem", dM(vendasCom ? eur(margem) : "—", { colunas: colP, linhas: prods.filter((x) => C.custos[x.cod] != null).map(linhaP), total: ["Total", "", eur2(vendasCom), "", eur2(margem)] }, eur(vendasCom) + " − " + eur(custoTot) + " de custo = " + eur(margem)))) +
      dado("Vendas com custo conhecido", total ? Math.round((vendasCom / total) * 100) + "%" : "—", "", eur(vendasCom) + " de " + eur(total),
        oi("crm-comcusto", dM(total ? Math.round((vendasCom / total) * 100) + " %" : "—", { colunas: colP, linhas: prods.map(linhaP) }, eur(vendasCom) + " ÷ " + eur(total)))) +
      dado("Produtos sem custo", num(semCusto.length), semCusto.length ? "at" : "", semCusto.length ? "com vendas neste período" : "todos preenchidos",
        oi("crm-semcusto", dM(num(semCusto.length), { colunas: [["Produto"], ["Unid.", 1], ["Vendas", 1]], linhas: semCusto.map((x) => [x.desc, num(Math.round(x.q)), eur2(x.val)]) }))) + "</div>";
    const ver = C.verMargens ? prods : prods.slice(0, 15);
    h += '<div class="tabela-scroll"><table class="ranking crm-margem-tab"><thead><tr><th>Produto</th><th class="n">Unidades</th><th class="n">Vendas</th><th class="n">Preço médio</th><th class="n">Custo por unidade</th><th class="n">Margem por unidade</th><th class="n">Margem</th></tr></thead><tbody>' +
      ver.map((x) => {
        const c = C.custos[x.cod], pm = x.q ? x.val / x.q : 0, mu = c != null ? pm - c : null;
        return "<tr><td>" + esc(x.desc) + '</td><td class="n">' + num(x.q) + '</td><td class="n">' + eur(x.val) + '</td><td class="n">' + eur(pm, 2) + '</td><td class="n">' +
          (g ? '<label class="sr" for="crm-custo-' + esc(x.cod) + '">Custo de ' + esc(x.desc) + '</label><input class="crm-custo" id="crm-custo-' + esc(x.cod) + '" data-crm-custo="' + esc(x.cod) + '" inputmode="decimal" value="' + (c != null ? c.toFixed(2).replace(".", ",") : "") + '" placeholder="—">' : c != null ? eur(c, 2) : "—") +
          '</td><td class="n">' + (mu != null ? eur(mu, 2) : "—") + '</td><td class="n' + (mu != null && mu < 0 ? " at" : "") + '">' + (mu != null && pm ? Math.round((mu / pm) * 100) + "%" : "—") + "</td></tr>";
      }).join("") + "</tbody></table></div>" +
      (prods.length > 15 ? '<button class="mostrar-feitas" data-acao="crm-ver-margens">' + I.seta + (C.verMargens ? "Mostrar só os 15 primeiros" : "Ver os " + prods.length + " produtos") + "</button>" : "");
    const clis = [...porCli.values()].filter((y) => y.val >= 100).map((y) => ({ ...y, m: y.val - y.custo, p: (y.val - y.custo) / y.val }));
    if (clis.length >= 3) {
      const nome = (cod) => Object.values(C.clientes).find((c) => c.codigo_multixop === cod)?.nome || cod;
      const lin = (l) => '<div class="lista-crm">' + l.map((y) => '<div class="lc"><span>' + esc(nome(y.cod)) + "</span><small>" + eur(y.m) + " de margem · " + Math.round(y.p * 100) + "% · vendas " + eur(y.val) + "</small></div>").join("") + "</div>";
      h += '<div class="duas"><div><h4 class="aca-h4">Clientes que mais margem deixam</h4>' + lin(clis.slice().sort((a, b) => b.m - a.m).slice(0, 8)) + '</div><div><h4 class="aca-h4">Margem mais baixa (com mais de 100 € de vendas)</h4>' + lin(clis.slice().sort((a, b) => a.p - b.p).slice(0, 8)) + "</div></div>";
    }
    return h + "</section>";
  }
  const dado = (rot, val, cls = "", nota = "", ob = "") => '<div class="dado"><span>' + esc(rot) + ob + '</span><b class="' + cls + '">' + val + "</b>" + (nota ? "<small>" + esc(nota) + "</small>" : "") + "</div>";

  function barrasMes(pares) {
    if (!pares.length) return '<p class="muted">Sem vendas no período.</p>';
    // Com mais de um ano de meses, os valores só aparecem no maior e no último (os outros ao passar por cima) e o ano marca a mudança
    const muitos = pares.length > 13, anos = new Set(pares.map(([m]) => m.slice(0, 4))).size > 1;
    const max = Math.max(...pares.map((x) => x[1]), 1), W = 640, H = anos ? 234 : 220, pe = anos ? 42 : 28, topo = 22, eixo = 44, larg = (W - 8 - eixo) / pares.length, bw = Math.min(46, larg * 0.62);
    const passo = Math.pow(10, Math.floor(Math.log10(max))) * (max / Math.pow(10, Math.floor(Math.log10(max))) > 5 ? 2 : max / Math.pow(10, Math.floor(Math.log10(max))) > 2 ? 1 : 0.5);
    const linhas = []; for (let v = passo; v <= max; v += passo) linhas.push(v);
    const y = (v) => H - pe - (v / max) * (H - pe - topo);
    const iMax = pares.reduce((b, x, i) => (x[1] > pares[b][1] ? i : b), 0), iUlt = pares.length - 1;
    let s = '<div class="grafico"><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Vendas por mês">';
    s += linhas.map((v) => '<line x1="0" x2="' + (W - eixo) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="g-grelha"/><text x="' + W + '" y="' + (y(v) + (eixo ? 4 : -4)) + '" class="g-eixo" text-anchor="end">' + (v >= 1000 ? (v / 1000).toLocaleString("pt-PT") + " mil" : v) + "</text>").join("");
    s += '<line x1="0" x2="' + W + '" y1="' + (H - pe) + '" y2="' + (H - pe) + '" class="g-base"/>';
    pares.forEach(([m, v], i) => {
      const cx = 4 + larg * i + larg / 2, yy = y(Math.max(v, 0)), alt = Math.max(1, H - pe - yy), r = Math.min(4, alt / 2, bw / 2), mes = +m.slice(5);
      const oculto = muitos && i !== iMax && i !== iUlt, rotMes = !muitos || i % 2 === 0 || mes === 1 || i === iUlt;
      const novoAno = anos && (i === 0 || mes === 1);
      s += (anos && mes === 1 && i ? '<line x1="' + (cx - larg / 2) + '" x2="' + (cx - larg / 2) + '" y1="' + topo + '" y2="' + (H - 4) + '" class="g-ano"/>' : "") +
        '<g class="g-barra"><title>' + MES_L[mes - 1] + " " + m.slice(0, 4) + ": " + eur(v) + "</title>" +
        '<rect x="' + (cx - larg / 2) + '" y="' + topo + '" width="' + larg + '" height="' + (H - pe - topo) + '" class="g-alvo"/>' +
        '<path d="M' + (cx - bw / 2) + "," + (H - pe) + " V" + (yy + r) + " Q" + (cx - bw / 2) + "," + yy + " " + (cx - bw / 2 + r) + "," + yy + " H" + (cx + bw / 2 - r) + " Q" + (cx + bw / 2) + "," + yy + " " + (cx + bw / 2) + "," + (yy + r) + " V" + (H - pe) + ' Z" class="g-marca" style="--i:' + i + '"/>' +
        '<text x="' + cx + '" y="' + (yy - 6) + '" class="g-valor' + (oculto ? " g-oculto" : "") + '" text-anchor="middle">' + (v >= 1000 ? (v / 1000).toLocaleString("pt-PT", { maximumFractionDigits: 1 }) + " mil" : Math.round(v)) + "</text>" +
        (rotMes ? '<text x="' + cx + '" y="' + (H - pe + 18) + '" class="g-eixo" text-anchor="middle">' + MES[mes - 1] + "</text>" : "") +
        (novoAno ? '<text x="' + (cx - larg / 2 + 2) + '" y="' + (H - 6) + '" class="g-eixo g-ano-t">' + m.slice(0, 4) + "</text>" : "") + "</g>";
    });
    return s + "</svg></div>";
  }
  function barrasH(pares, total, contagem) {
    const max = Math.max(...pares.map((x) => x[1]), 1);
    return '<div class="barras-h">' + pares.map(([r, v]) => '<div class="bh"><span class="bh-r">' + esc(r) + '</span><span class="bh-v">' + (contagem ? num(v) : eur(v)) + (total ? ' <small>' + Math.round((v / total) * 100) + "%</small>" : "") + '</span><div class="barra-p"><i style="width:' + Math.max(1, (v / max) * 100) + '%"></i></div></div>').join("") + "</div>";
  }

  /* ---------- Importar ---------- */
  function vistaImportar() {
    const im = C.importacao, a = C.aImportar;
    let h = '<section class="cartao-sec"><h3>Importar faturação do Multixop</h3><p>No Multixop, exporta o ficheiro SAF-T (.xml) do período que queres e carrega-o aqui. Os clientes, produtos e vendas desse período são atualizados. Nada do que foi preenchido no CRM (aniversários, contactos, notas, responsável, etapa, nomes corrigidos) é apagado.</p>' +
      '<p>Também aceita o ficheiro de dados iniciais da Central 26 (.json), com os clientes, as vendas de janeiro a setembro e as barbearias das bases de leads.</p>' +
      '<div class="acts"><label class="btn pri" for="crm-ficheiro">' + I.plus + 'Escolher ficheiro</label><input id="crm-ficheiro" type="file" accept=".xml,.json,application/xml,text/xml,application/json" hidden></div></section>';
    if (a) h += '<div class="aviso">A importar… ' + esc(a) + "</div>";
    else if (im?.erro) h += '<div class="aviso erro">' + esc(im.erro) + "</div>";
    else if (im) {
      const d = im.dados, total = d.vendas.reduce((s, v) => s + v.valor, 0), docs = new Set(d.vendas.map((v) => v.documento)).size;
      h += '<section class="cartao-sec"><h3>' + esc(im.nome) + "</h3>" +
        '<div class="dados">' + dado("Empresa", esc(d.empresa || "—")) + dado("Período", esc(rotData(d.periodo?.de) + " a " + rotData(d.periodo?.ate))) +
        dado("Clientes", num(d.clientes.length)) + (d.leads.length ? dado("Leads", num(d.leads.length)) : "") + dado("Produtos", num(d.produtos.length)) +
        dado("Faturas e notas de crédito", num(docs)) + dado("Vendas sem IVA", eur(total)) + "</div>" +
        (d.acentos ? '<div class="aviso">' + num(d.acentos) + " nomes têm acentos estragados no ficheiro (aparecem com «" + MAU + "»). Os nomes que já estão certos no CRM não são substituídos. Para evitar isto, envia o XML tal como sai do Multixop, sem o abrir noutro programa.</div>" : "") +
        '<div class="aviso">As vendas já guardadas entre ' + esc(rotData(d.periodo?.de)) + " e " + esc(rotData(d.periodo?.ate)) + " são substituídas pelas deste ficheiro (assim, faturas anuladas desaparecem).</div>" +
        '<div class="acts"><button class="btn pri" data-acao="crm-importar">Importar agora</button><button class="btn sec" data-acao="crm-imp-cancelar">Cancelar</button></div></section>';
    }
    if (C.importacoes.length) {
      h += '<section><h2>Importações anteriores</h2><div class="feed">' + C.importacoes.map((x) => '<div class="feed-item">' + av(x.autor_id) + '<span class="txt"><b>' + esc(nomeDe(x.autor_id) || "Alguém") + "</b> importou " + esc(x.ficheiro || "um ficheiro") +
        " · " + num(x.clientes) + " clientes" + (x.leads ? ", " + num(x.leads) + " leads" : "") + ", " + num(x.vendas) + " linhas de venda (" + eur(x.total) + ")" + (x.periodo_de ? " · " + esc(rotData(x.periodo_de)) + " a " + esc(rotData(x.periodo_ate)) : "") + '</span><span class="q">' + haQuanto(x.criado_em) + "</span></div>").join("") + "</div></section>";
    }
    return h;
  }

  async function lerFicheiro(f) {
    C.importacao = null; agendarRender();
    try {
      const buf = await f.arrayBuffer();
      const texto = decodificar(buf);
      const dados = /\.json$/i.test(f.name) || texto.trim().startsWith("{") ? lerJson(texto) : lerSaft(texto);
      if (!dados.clientes.length && !dados.vendas.length && !dados.leads.length) throw new Error("O ficheiro não tem clientes nem vendas.");
      C.importacao = { nome: f.name, dados };
    } catch (e) { C.importacao = { erro: "Não foi possível ler o ficheiro: " + e.message }; }
    render();
  }

  async function importar() {
    const d = C.importacao?.dados; if (!d) return;
    const partes = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
    const pedidos = [];
    if (d.produtos.length) pedidos.push({ produtos: d.produtos });
    partes(d.clientes, 400).forEach((x) => pedidos.push({ clientes: x }));
    partes(d.leads, 400).forEach((x) => pedidos.push({ leads: x }));
    const pv = partes(d.vendas, 700);
    pv.forEach((x, i) => pedidos.push(i === 0 && d.periodo?.de && d.periodo?.ate ? { vendas: x, limpar_de: d.periodo.de, limpar_ate: d.periodo.ate } : { vendas: x }));
    pedidos.push({ registo: { ficheiro: C.importacao.nome, de: d.periodo?.de || "", ate: d.periodo?.ate || "", clientes: d.clientes.length, leads: d.leads.length,
      produtos: d.produtos.length, vendas: d.vendas.length, total: Math.round(d.vendas.reduce((s, v) => s + v.valor, 0) * 100) / 100 } });
    try {
      for (let i = 0; i < pedidos.length; i++) { C.aImportar = "parte " + (i + 1) + " de " + pedidos.length; render(); await api.crm.importar(pedidos[i]); }
      C.aImportar = null; C.importacao = null;
      await carregar();
      C.tab = "clientes"; render();
      toast("Importação concluída: " + num(d.clientes.length) + " clientes" + (d.leads.length ? ", " + num(d.leads.length) + " leads" : "") + " e " + num(d.vendas.length) + " linhas de venda");
    } catch (e) { C.aImportar = null; render(); falha(e); }
  }

  /* ============================== Ficha (painel) ============================== */
  function painel(a) {
    if (a.tipo === "crm-novo") return painelNovo();
    const c = C.clientes[a.id];
    const moldura = (conteudo, pe) => '<div class="veu" data-acao="fechar"></div><aside class="painel largo" role="dialog" aria-label="Ficha de cliente" data-marca="twentysix"><div class="p-scroll">' + conteudo + "</div>" + (pe ? '<div class="p-pe">' + pe + "</div>" : "") + "</aside>";
    if (!c) return moldura('<div class="p-topo"><span class="migalha">Comercial</span><button class="ib" data-acao="fechar" aria-label="Fechar">' + I.x + "</button></div>" +
      (C.estado === "pronto" ? '<div class="vazio"><h3>Cliente indisponível</h3><p>Foi eliminado ou não tens acesso.</p></div>' : '<div class="esqueleto"><i style="width:60%"></i></div>'));
    const s = statsDe(c, "todas"), e = s?.estado || "sem";
    let h = '<div class="p-topo"><span class="migalha"><i></i>Comercial / ' + esc(c.etapa === "cliente" ? "Cliente" : "Lead") + '</span><span class="acts">' +
      '<button class="ib" data-acao="crm-tarefa" data-id="' + c.id + '">' + I.plus + "Tarefa</button>" +
      (c.tipo !== "interno" ? '<button class="ib" data-acao="enc-nova" data-cliente="' + c.id + '">' + (I.camiao || I.plus) + "Encomenda</button>" : "") +
      (podeImportar(S.eu) ? '<button class="ib perigo" data-acao="crm-apagar" data-id="' + c.id + '">' + I.lixo + "Eliminar</button>" : "") +
      '<button class="ib" data-acao="fechar" aria-label="Fechar">' + I.x + "</button></span></div>";
    if (a.confirmarApagar) h += '<div class="aviso erro" style="justify-content:space-between;flex-wrap:wrap">Eliminar «' + esc(c.nome) + '» e o histórico de contactos? As vendas do Multixop não são apagadas.<span class="acts"><button class="btn sec" data-acao="crm-apagar-nao">Cancelar</button><button class="btn perigo" data-acao="crm-apagar-sim" data-id="' + c.id + '">Eliminar</button></span></div>';
    h += '<textarea id="cf-nome" class="p-titulo" rows="1">' + esc(c.nome) + "</textarea>";
    if (c.nome.includes(MAU)) h += '<div class="aviso">O nome veio do Multixop com acentos estragados («' + MAU + '»). Corrige-o aqui: as próximas importações não o voltam a mudar.</div>';
    h += '<div class="chips"><span class="etapa e-' + c.etapa + '">' + ETAPAS[c.etapa] + "</span>" + (s ? '<span class="rec r-' + e + '"><i></i>' + ESTADOS[e] + " · " + esc(ESTADO_AJUDA[e]) + "</span>" : "") +
      (s?.aContactar ? '<span class="pill-at">A contactar</span>' : "") + "<span>" + esc(TIPOS[c.tipo] || "") + "</span>" + (/^pvd/.test(c.escalao || "") ? '<span class="pill-at">Distribuidor</span>' : c.parceria === "influencer" ? '<span class="pill-at">Influencer</span>' : c.parceria === "embaixador" ? '<span class="pill-at">Embaixador</span>' : "") + (c.codigo_multixop ? '<span class="mono">Multixop ' + esc(c.codigo_multixop) + "</span>" : "") + "</div>";
    h += ctx.extraCliente ? ctx.extraCliente(c) : "";
    if (s) h += '<div class="dados">' + dado("Total no período", eur(s.total)) + dado("Faturas", num(s.docs.size)) + dado("Última compra", esc(rotData(s.ultima)), "", "há " + s.dias + " dias") +
      dado("Encomenda a cada", s.ritmo ? s.ritmo + " dias" : "—", "", s.ritmo ? "mediana entre compras" : "precisa de 3 compras") + (s.nc ? dado("Devoluções", eur(-s.nc), "at") : "") + "</div>";
    const pessoas = ativos();
    const campo = (id, rot, val, tipo = "text", extra = "") => '<label for="' + id + '">' + rot + '</label><input id="' + id + '" type="' + tipo + '" value="' + esc(val || "") + '"' + extra + ">";
    h += '<div class="props">' +
      '<label for="cf-etapa">Etapa</label><select id="cf-etapa">' + Object.entries(ETAPAS).map(([k, r]) => '<option value="' + k + '"' + (c.etapa === k ? " selected" : "") + ">" + r + "</option>").join("") + "</select>" +
      '<label for="cf-resp">Responsável</label><select id="cf-resp"><option value="">Sem responsável</option>' + pessoas.map((p) => '<option value="' + p.id + '"' + (c.responsavel_id === p.id ? " selected" : "") + ">" + esc(p.nome) + "</option>").join("") + "</select>" +
      '<label for="cf-tipo">Tipo</label><select id="cf-tipo">' + Object.entries(TIPOS).map(([k, r]) => '<option value="' + k + '"' + (c.tipo === k ? " selected" : "") + ">" + r + "</option>").join("") + "</select>" +
      '<label for="cf-marca">Marca</label><select id="cf-marca">' + [["", "Automática (pelas compras)"], ["twentysix", "TwentySix"], ["tech", "26 Tech"], ["grooms", "Grooms"]].map(([k, r]) => '<option value="' + k + '"' + ((c.marca || "") === k ? " selected" : "") + ">" + r + "</option>").join("") + "</select>" +
      campo("cf-aniv", "Aniversário", c.data_aniversario, "date") +
      campo("cf-tel", "Telefone", c.telefone, "tel", ' autocomplete="off"') + campo("cf-email", "Email", c.email, "email", ' autocomplete="off"') +
      campo("cf-ig", "Instagram", c.instagram, "url", ' placeholder="https://instagram.com/…"') + campo("cf-web", "Site", c.website, "url", ' placeholder="https://…"') +
      campo("cf-morada", "Morada", c.morada) + campo("cf-cp", "Código postal", c.codigo_postal, "text", ' inputmode="numeric" placeholder="4400-000"') +
      campo("cf-freg", "Freguesia", c.freguesia) + campo("cf-conc", "Concelho", c.concelho) +
      '<label for="cf-dist">Distrito</label><select id="cf-dist"><option value="">—</option>' + DISTRITOS.map((d) => '<option' + (c.distrito === d ? " selected" : "") + ">" + d + "</option>").join("") + "</select>" +
      campo("cf-nif", "NIF", c.nif, "text", ' inputmode="numeric"') +
      (c.origem === "multixop" ? "" : campo("cf-cod", "Código no Multixop", c.codigo_multixop, "text", ' placeholder="Quando passar a cliente"') + '<span class="ajuda">Preenche quando este lead for criado no Multixop: as compras passam a aparecer aqui.</span>') +
      "</div>";
    const links = [c.telefone && '<span>' + I.tel + esc(c.telefone) + "</span>", c.email && "<span>" + I.mail + esc(c.email) + "</span>",
      c.instagram && /^https?:/.test(c.instagram) && '<a href="' + esc(c.instagram) + '" target="_blank" rel="noopener">Instagram ' + I.out + "</a>", c.website && /^https?:/.test(c.website) && '<a href="' + esc(c.website) + '" target="_blank" rel="noopener">Site ' + I.out + "</a>"].filter(Boolean);
    if (links.length) h += '<div class="contactos">' + links.join("") + "</div>";
    h += '<section class="p-sec"><h3>Notas</h3><textarea id="cf-notas" class="notas" placeholder="O que é preciso saber sobre este cliente…">' + esc(c.notas) + "</textarea></section>";
    // contactos
    const cont = C.contactos.filter((x) => x.cliente_id === c.id);
    h += '<section class="p-sec"><h3>Contactos <span class="mono">' + cont.length + "</span></h3>" +
      rapido({ chave: "p-" + c.id, clienteId: c.id, titulo: "Registo rápido: como correu?" }) +
      '<details class="ct-completo"' + (C.formAberto ? " open" : "") + '><summary>Registo completo (com notas e próximo passo)</summary>' +
      '<form class="form-contacto" id="form-contacto" data-id="' + c.id + '"><div class="linha-form"><label class="sr" for="ct-tipo">Tipo</label><select id="ct-tipo" class="sel">' + Object.entries(TIPOS_CONTACTO).map(([k, r]) => '<option value="' + k + '">' + r + "</option>").join("") + "</select>" +
      '<label class="sr" for="ct-res">Como correu</label><select id="ct-res" class="sel"><option value="">Como correu? (opcional)</option>' + Object.entries(RESULTADOS).map(([k, o]) => '<option value="' + k + '">' + o.r + "</option>").join("") + "</select>" +
      '<label class="sr" for="ct-texto">O que aconteceu</label><input id="ct-texto" class="inp" placeholder="O que aconteceu? Ex.: pediu catálogo das cadeiras" autocomplete="off"></div>' +
      '<div class="linha-form"><label class="sr" for="ct-prox">Próximo passo</label><input id="ct-prox" class="inp" placeholder="Próximo passo (opcional)" autocomplete="off"><label class="sr" for="ct-data">Data do próximo passo</label><input id="ct-data" class="inp" type="date"></div>' +
      '<div class="linha-form"><label class="chk-txt"><input type="checkbox" id="ct-tarefa" checked> Criar tarefa com o próximo passo</label><button class="btn pri" type="submit">Registar contacto</button></div></form></details>';
    h += cont.length ? '<div class="feed">' + cont.map((x) => '<div class="feed-item">' + av(x.autor_id) + '<span class="txt"><b>' + esc(TIPOS_CONTACTO[x.tipo] || x.tipo) + "</b>" +
      (RESULTADOS[x.resultado] ? ' <span class="ct-res-pill r-' + x.resultado + '">' + RESULTADOS[x.resultado].r + "</span>" : "") + " · " + esc(nomeDe(x.autor_id) || "Alguém") +
      (x.texto ? "<br>" + esc(x.texto) : "") + (x.proximo_passo ? '<br><span class="muted">Próximo passo: ' + esc(x.proximo_passo) + (x.data_proximo ? " · " + esc(rotData(x.data_proximo)) : "") + "</span>" : "") + '</span><span class="q">' + haQuanto(x.criado_em) + "</span></div>").join("") + "</div>" : '<p class="muted" style="margin:0">Ainda sem contactos registados.</p>';
    h += "</section>";
    if (ctx.chamadas && c.tipo !== "interno") h += ctx.chamadas.seccao(c);
    if (ctx.abordar && c.tipo !== "interno") h += ctx.abordar.seccao(c);
    if (s) {
      const prefs = [...s.produtos.entries()].sort((a, b) => b[1].qtd - a[1].qtd).slice(0, 8);
      h += '<section class="p-sec"><h3>O que compra</h3><div class="barras-h">' + prefs.map(([d, x]) => '<div class="bh"><span class="bh-r">' + esc(d) + '</span><span class="bh-v">' + num(x.qtd) + " un. <small>" + eur(x.valor) + '</small></span><div class="barra-p"><i style="width:' + Math.max(2, (x.qtd / prefs[0][1].qtd) * 100) + '%"></i></div></div>').join("") + "</div></section>";
      const docs = [...s.docs.values()].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 12);
      h += '<section class="p-sec"><h3>Faturas recentes</h3><div class="hist">' + docs.map((d) => '<div><span>' + esc(rotData(d.data)) + " · " + esc(d.documento) + " · " + d.itens + (d.itens === 1 ? " linha" : " linhas") + '</span><span class="mono">' + eur(d.valor, 2) + "</span></div>").join("") + "</div></section>";
    }
    const pe = "<span>" + (c.origem === "base_leads" ? "Veio das bases de barbearias" : c.origem === "multixop" ? "Veio do Multixop" : "Criado à mão") + (c.atualizado_por ? " · alterado por " + esc(nomeDe(c.atualizado_por) || "—") + " " + haQuanto(c.atualizado_em) : "") + "</span>";
    return moldura(h, pe);
  }

  function painelNovo() {
    const c = '<div class="p-topo"><span class="migalha"><i></i>Comercial</span><button class="ib" data-acao="fechar" aria-label="Fechar">' + I.x + '</button></div><h2 style="margin:0">Novo cliente ou lead</h2>' +
      '<form class="form" id="form-crm-novo" novalidate><div class="campo"><label for="cn-nome">Nome</label><input id="cn-nome" required autocomplete="off" placeholder="Ex.: Barbearia do Zé"></div>' +
      '<div class="campos-2"><div class="campo"><label for="cn-etapa">Etapa</label><select id="cn-etapa">' + Object.entries(ETAPAS).map(([k, r]) => '<option value="' + k + '"' + (k === "lead" ? " selected" : "") + ">" + r + "</option>").join("") + "</select></div>" +
      '<div class="campo"><label for="cn-dist">Distrito</label><select id="cn-dist"><option value="">—</option>' + DISTRITOS.map((d) => "<option>" + d + "</option>").join("") + "</select></div></div>" +
      '<div class="campos-2"><div class="campo"><label for="cn-tel">Telefone</label><input id="cn-tel" type="tel" autocomplete="off"></div><div class="campo"><label for="cn-email">Email</label><input id="cn-email" type="email" autocomplete="off" placeholder="Para a fatura"></div></div>' +
      '<div class="campo"><label for="cn-morada">Morada (rua e número)</label><input id="cn-morada" autocomplete="off" placeholder="Ex.: Rua de Santa Catarina, 100"></div>' +
      '<div class="campos-2"><div class="campo"><label for="cn-cp">Código postal</label><input id="cn-cp" inputmode="numeric" autocomplete="off" placeholder="4400-000"></div><div class="campo"><label for="cn-conc">Localidade (concelho)</label><input id="cn-conc" autocomplete="off"></div></div>' +
      '<div class="campos-2"><div class="campo"><label for="cn-nif">NIF</label><input id="cn-nif" inputmode="numeric" autocomplete="off"></div><div class="campo"><label for="cn-tipocli">Tipo de cliente</label><select id="cn-tipocli">' +
        [["barbearia", "Barbearia"], ["distribuidor", "Distribuidor"], ["influencer", "Influencer"], ["embaixador", "Embaixador"]].map(([k, r]) => '<option value="' + k + '">' + r + "</option>").join("") + "</select></div></div>" +
      '<div class="acts"><button class="btn pri" type="submit">Criar</button><button class="btn sec" type="button" data-acao="fechar">Cancelar</button></div></form>';
    return '<div class="veu" data-acao="fechar"></div><aside class="painel" role="dialog" aria-label="Novo cliente" data-marca="twentysix"><div class="p-scroll">' + c + "</div></aside>";
  }

  /* ============================== Eventos ============================== */
  const CAMPOS = { "cf-tel": "telefone", "cf-email": "email", "cf-ig": "instagram", "cf-web": "website", "cf-morada": "morada", "cf-cp": "codigo_postal",
    "cf-freg": "freguesia", "cf-conc": "concelho", "cf-nif": "nif", "cf-notas": "notas", "cf-nome": "nome" };

  function clique(acao, el) {
    if (MAPA.clique(acao, el)) return true;
    const id = el.dataset.id;
    switch (acao) {
      case "crm-tab": C.tab = el.dataset.tab; if (!["proformas", "loja", "credito", "importar", "precos"].includes(C.tab)) C.maisAberto = false; render(); return true;
      case "sp-repor": C.simP = null; render(); return true;
      case "crm-mais": C.maisAberto = !C.maisAberto; render(); return true;
      case "crm-hoje-reg": { const k = el.dataset.chave; C.rapAberto.has(k) ? C.rapAberto.delete(k) : C.rapAberto.add(k); if (C.rapData?.chave === k) C.rapData = null; render(); return true; }
      case "crm-hoje-wa": { const k = el.dataset.chave; C.rapAberto.add(k); C.rapCanal[k] = el.dataset.canal || "whatsapp"; setTimeout(render, 400); return true; } // o link abre o WhatsApp ou a chamada
      case "crm-res": {
        const k = el.dataset.chave, res = el.dataset.res, R = RESULTADOS[res]; if (!R || !id) return true;
        const canal = el.dataset.canal || document.getElementById("ct-r-canal-" + k)?.value || "nota";
        if (R.data) { C.rapData = { chave: k, res, canal }; C.rapCanal[k] = canal; refazer(el); setTimeout(() => document.getElementById("ct-r-data-" + k)?.focus(), 30); return true; }
        concluirRes(id, res, canal, null, el); return true;
      }
      case "crm-res-ok": {
        const k = el.dataset.chave, data = document.getElementById("ct-r-data-" + k)?.value;
        if (!data) { toast("Escolhe a data.", true); document.getElementById("ct-r-data-" + k)?.focus(); return true; }
        concluirRes(id, el.dataset.res, el.dataset.canal || C.rapData?.canal || "nota", data, el); return true;
      }
      case "crm-prs-comecar": ctx.prospecao?.()?.comecar?.(); return true;
      case "crm-marca": C.marca = el.dataset.m; C.pag = 1; if (C.marca === "grooms" && C.vista === "clientes") C.vista = "leads"; // a Grooms só tem pedidos do site try { localStorage.setItem("central26-crm-marca", C.marca); } catch { /* */ } render(); return true;
      case "crm-recarregar": carregar(); return true;
      case "crm-ver-margens": C.verMargens = !C.verMargens; render(); return true;
      case "crm-vista": C.vista = el.dataset.v; C.fEstado = ""; C.pag = 1; if (C.tab !== "clientes") C.tab = "clientes"; render(); return true;
      case "crm-fest": C.fEstado = C.fEstado === el.dataset.v ? "" : el.dataset.v; if (C.fEstado) C.vista = "clientes"; C.pag = 1; render(); return true;
      case "crm-pag": C.pag = +el.dataset.p; render(); document.querySelector(".crm-tabela")?.scrollIntoView({ block: "start", behavior: "smooth" }); return true;
      case "crm-ir": C.tab = "clientes"; C.fEtapa = ""; C.q = ""; C.pag = 1;
        if (el.dataset.v === "leads") { C.vista = "leads"; C.fEstado = ""; } else { C.vista = "clientes"; C.fEstado = el.dataset.v; }
        location.hash = "comercial-clientes"; return true;
      case "crm-abrir": abrir({ tipo: "cliente", id }); return true;
      case "crm-novo": abrir({ tipo: "crm-novo" }); return true;
      case "crm-ver-etapa": C.tab = "clientes"; C.vista = "todos"; C.fEtapa = el.dataset.v; C.fEstado = ""; render(); return true;
      case "crm-distrito": C.tab = "clientes"; C.vista = "todos"; C.fDistrito = el.dataset.v; render(); return true;
      case "crm-imp-cancelar": C.importacao = null; render(); return true;
      case "crm-importar": importar(); return true;
      case "crm-apagar": S.aberto = { ...S.aberto, confirmarApagar: true }; renderPainel(true); return true;
      case "crm-apagar-nao": S.aberto = { ...S.aberto, confirmarApagar: false }; renderPainel(true); return true;
      case "crm-apagar-sim": {
        const antes = C.clientes[id]; delete C.clientes[id]; C.versao++;
        S.aberto = null; renderPainel(true); render();
        api.crm.apagar(id).then(() => toast("Cliente eliminado")).catch((e) => { C.clientes[id] = antes; C.versao++; render(); falha(e); });
        return true;
      }
      case "crm-wa": waAbertos.add(id); setTimeout(render, 400); return true; // o link abre o WhatsApp; aqui só fica o botão para confirmar
      case "crm-tel-guardar": {
        const inp = document.getElementById("crm-tel-" + id), v = (inp?.value || "").trim();
        if (!numeroWa({ telefone: v })) { toast("Escreve um número válido, por exemplo 912 345 678.", true); inp?.focus(); return true; }
        gravar(id, { telefone: v }); toast("Telemóvel guardado"); return true;
      }
      case "crm-wa-feito": {
        const c = C.clientes[id]; if (!c) return true;
        api.crm.contacto({ cliente_id: id, tipo: "whatsapp", texto: "Mensagem de reposição pelo WhatsApp", proximo_passo: "", data_proximo: null })
          .then((r) => { if (r && !C.contactos.some((x) => x.id === r.id)) C.contactos.unshift(r); waAbertos.delete(id); C.versao++;
            if (c.etapa === "lead") gravar(id, { etapa: "contactado" }); toast("Contacto registado: sai da lista durante 30 dias"); render(); })
          .catch(falha);
        return true;
      }
      case "crm-semana-agora": {
        if (!eGestor(S.eu)) return true;
        api.crm.semanaAgora().then((tid) => toast(tid ? "Tarefa da semana pronta para " + (nomeDe(semanaResp()) || "o responsável") : "Ninguém a contactar esta semana", !tid)).catch(falha);
        return true;
      }
      case "crm-tarefa": {
        const c = C.clientes[id]; if (!c) return true;
        const s = statsDe(c, "todas");
        criarTarefa({ titulo: "Contactar " + c.nome, marca: c.marca === "grooms" || c.marca === "twentysix" || c.marca === "tech" ? c.marca : s?.tech ? "tech" : "twentysix", freq: "unica", prioridade: s?.aContactar ? "alta" : "media",
          responsavel_id: c.responsavel_id || S.eu.id, departamento_id: "comercial",
          notas: "Cliente do CRM: " + c.nome + (c.telefone ? "\nTelefone: " + c.telefone : "") + (s ? "\nÚltima compra: " + rotData(s.ultima) + " (há " + s.dias + " dias)" : "") })
          .then((t) => toast("Tarefa criada para " + (nomeDe(t.responsavel_id) || "ti"))).catch(falha);
        return true;
      }
    }
    return false;
  }

  function mudar(e) {
    if (MAPA.mudar(e)) return true;
    const t = e.target, id = S.aberto?.tipo === "cliente" ? S.aberto.id : null;
    // v1.70: simulador de preços dos produtos
    if (t.id === "sp-meses") { simP().meses = +t.value || 12; render(); return true; }
    if (/^sp-(preco|perda|custo)$/.test(t.id)) {
      const v = lerPct(t.value);
      if (v == null || (t.id === "sp-perda" && (v < -90 || v > 90)) || (t.id !== "sp-perda" && (v < -90 || v > 300))) { toast("Escreve uma percentagem válida (ex.: 5 ou −5).", true); render(); return true; }
      simP()[t.id.slice(3)] = v; render(); return true;
    }
    if (t.dataset.spPreco) {
      const cod = t.dataset.spPreco, v = t.value.trim() === "" ? null : lerPct(t.value);
      if (v != null && (isNaN(v) || v <= 0)) { toast("Escreve um preço válido.", true); render(); return true; }
      if (v == null) delete simP().novos[cod]; else simP().novos[cod] = v;
      render(); return true;
    }
    const filtros = { "crm-fetapa": "fEtapa", "crm-festado": "fEstado", "crm-fdist": "fDistrito", "crm-fresp": "fResp", "crm-ordem": "ordem", "crm-fundist": "funilDistrito", "crm-funresp": "funilResp", "crm-periodo": "periodo" };
    if (filtros[t.id]) { C[filtros[t.id]] = t.value; C.pag = 1; render(); return true; }
    if (t.id === "crm-msg-repor" && eGestor(S.eu)) {
      const v = t.value.trim(), guardar = v === MSG_REPOR ? "" : v.slice(0, 600);
      S.config = { ...(S.config || {}), crm_msg_reposicao: guardar };
      api.definirConfig("crm_msg_reposicao", guardar).then(() => toast(guardar ? "Mensagem guardada" : "Mensagem de origem reposta")).catch(falha);
      render(); return true;
    }
    if (t.id === "crm-semana-resp" && eGestor(S.eu)) {
      const v = t.value, antes = S.config?.crm_semana_resp || "";
      S.config = { ...(S.config || {}), crm_semana_resp: v }; render();
      api.definirConfig("crm_semana_resp", v)
        .then(() => toast(v ? "Todas as segundas, a tarefa vai para " + (nomeDe(v) || "a pessoa escolhida") : "Tarefa semanal desligada"))
        .catch((e2) => { S.config.crm_semana_resp = antes; render(); falha(e2); });
      return true;
    }
    if (t.id === "crm-dias-repor" && eGestor(S.eu)) {
      const n = parseInt(t.value, 10);
      if (!(n >= 15 && n <= 365)) { toast("O prazo tem de estar entre 15 e 365 dias.", true); render(); return true; }
      const antes = S.config?.crm_dias_repor;
      S.config = { ...(S.config || {}), crm_dias_repor: String(n) }; C.versao++; render();
      api.definirConfig("crm_dias_repor", n).then(() => toast("Prazo da reposição: " + n + " dias")).catch((e2) => { S.config.crm_dias_repor = antes; C.versao++; render(); falha(e2); });
      return true;
    }
    if (t.dataset?.crmCusto) {
      const cod = t.dataset.crmCusto, txt = t.value.trim().replace(/\s|€/g, "").replace(",", "."), v = txt === "" ? null : Number(txt);
      if (v != null && (!Number.isFinite(v) || v < 0)) { toast("Escreve o custo em euros, por exemplo 3,20.", true); return true; }
      const antes = C.custos?.[cod];
      if ((antes ?? null) === v) return true;
      C.custos = { ...(C.custos || {}) }; if (v == null) delete C.custos[cod]; else C.custos[cod] = v;
      render();
      api.crm.custo(cod, v).then(() => toast(v == null ? "Custo apagado" : "Custo guardado: " + eur(v, 2))).catch((err) => { if (antes == null) delete C.custos[cod]; else C.custos[cod] = antes; render(); falha(err); });
      return true;
    }
    if (t.id === "crm-ficheiro") { if (t.files?.[0]) lerFicheiro(t.files[0]); t.value = ""; return true; }
    if (!id) return false;
    if (t.id === "cf-etapa") { gravar(id, { etapa: t.value }); return true; }
    if (t.id === "cf-resp") { gravar(id, { responsavel_id: t.value || null }); return true; }
    if (t.id === "cf-tipo") { gravar(id, { tipo: t.value }); return true; }
    if (t.id === "cf-marca") { gravar(id, { marca: t.value || null }); return true; }
    if (t.id === "cf-dist") { gravar(id, { distrito: t.value }); return true; }
    if (t.id === "cf-aniv") { gravar(id, { data_aniversario: t.value || null }); return true; }
    if (t.id === "cf-cod") { gravar(id, { codigo_multixop: t.value.trim() || null }); return true; }
    if (CAMPOS[t.id]) { clearTimeout(timers[t.id]); gravar(id, { [CAMPOS[t.id]]: t.id === "cf-nome" ? t.value.trim() || C.clientes[id].nome : t.value.trim() }, true); return true; }
    return false;
  }
  function escrever(e) {
    const t = e.target;
    if (t.id === "crm-q") { C.q = t.value; C.pag = 1; render(); return true; }
    const id = S.aberto?.tipo === "cliente" ? S.aberto.id : null;
    if (id && CAMPOS[t.id]) {
      if (t.id === "cf-nome") { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; }
      adiar(t.id, () => gravar(id, { [CAMPOS[t.id]]: t.id === "cf-nome" ? t.value.trim() || C.clientes[id].nome : t.value.trim() }, true), 900);
      return true;
    }
    return false;
  }
  async function submeter(f) {
    if (f.id === "form-contacto") {
      const id = f.dataset.id, c = C.clientes[id];
      const texto = $("#ct-texto").value.trim(), prox = $("#ct-prox").value.trim(), data = $("#ct-data").value || null, tipo = $("#ct-tipo").value, res = $("#ct-res")?.value || "";
      if (!texto && !prox && !res) { toast("Escolhe como correu, escreve o que aconteceu ou o próximo passo.", true); return true; }
      try {
        await registarResultado(id, { tipo, resultado: res || null, texto, prox: prox || undefined, data: data || undefined });
        if (prox && $("#ct-tarefa").checked) {
          await criarTarefa({ titulo: prox + " · " + c.nome, marca: c.marca === "grooms" || c.marca === "twentysix" || c.marca === "tech" ? c.marca : statsDe(c, "todas")?.tech ? "tech" : "twentysix", freq: "unica", prioridade: "media", prazo: data,
            responsavel_id: c.responsavel_id || S.eu.id, departamento_id: "comercial", notas: "Cliente do CRM: " + c.nome + (c.telefone ? "\nTelefone: " + c.telefone : "") + (texto ? "\nÚltimo contacto: " + texto : "") });
          toast("Contacto registado e tarefa criada");
        } else toast("Contacto registado");
        C.formAberto = false;
        if (res === "encomenda") abrirEncomenda(id); else renderPainel(true);
      } catch (e) { falha(e); }
      return true;
    }
    if (f.id === "form-crm-novo") {
      const nome = $("#cn-nome").value.trim();
      if (!nome) { toast("Indica o nome.", true); return true; }
      try {
        const email = $("#cn-email").value.trim(), tc = $("#cn-tipocli").value;
        if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast("O email não parece certo.", true); $("#cn-email").focus(); return true; }
        const cp = $("#cn-cp").value.trim(), mcp = cp.match(/(\d{4})\s?[-–]?\s?(\d{3})/);
        const r = await api.crm.criar({ nome, etapa: $("#cn-etapa").value, distrito: $("#cn-dist").value, concelho: $("#cn-conc").value.trim(), telefone: $("#cn-tel").value.trim(),
          email, morada: $("#cn-morada").value.trim(), codigo_postal: mcp ? mcp[1] + "-" + mcp[2] : cp, nif: $("#cn-nif").value.replace(/\s/g, ""),
          escalao: tc === "distribuidor" ? "pvd30" : "base", parceria: ["influencer", "embaixador"].includes(tc) ? tc : "",
          tipo: $("#cn-etapa").value === "cliente" ? "particular" : "lead", origem: "manual", responsavel_id: S.eu.id });
        C.clientes[r.id] = r; C.versao++; abrir({ tipo: "cliente", id: r.id }); render(); toast("Criado");
      } catch (e) { falha(e); }
      return true;
    }
    return false;
  }
  function mudarEtapa(id, etapa) { if (C.clientes[id] && C.clientes[id].etapa !== etapa) gravar(id, { etapa }); }

  function reiniciar() { MAPA.reiniciar(); if (desligar) { desligar(); desligar = null; } Object.assign(C, { estado: "por-carregar", clientes: {}, produtos: {}, vendas: [], contactos: [], importacoes: [], importacao: null, tab: "hoje", rapAberto: new Set(), rapCanal: {}, rapData: null, maisAberto: false }); for (const k in caches) delete caches[k]; }
  return { vista, painel, clique, mudar, escrever, submeter, mudarEtapa, carregar, aplicar, reiniciar, blocoInicio, contagem, estado: () => C.estado, rapido };
}
