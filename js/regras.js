// Central 26 — Regras e prémios das barbearias (documentos da direção de dezembro de 2026).
// • Painel do mês (direção): indicadores por loja e por barbeiro a partir das folhas mensais (Financeiro) e do Booknetic.
// • Prémios e metas (direção): escalões individuais, prémio de loja trimestral, condições e metas mensais por loja.
//   Só contam e só aparecem aos barbeiros depois de aprovados; qualquer alteração volta a pô-los por aprovar (base de dados).
// • Rotina da loja (responsável e direção): abertura e fecho do dia e descontos com motivo.
// • Reclamações: registo com o seguimento até ao fecho.
// • Regulamento: a versão publicada pela direção e quem a leu e aceitou.
// Os valores dos escalões e das metas são os da direção: a Central não inventa metas.
import { eGestor, ymd, MES_L } from "./dados.js";
import { eProduto } from "./produtos-balcao.js";

const eur = (v) => (Number(v) || 0).toLocaleString("pt-PT", { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + " €";
const eur2 = (v) => (Number(v) || 0).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
const num = (v, d = 1) => (Number(v) || 0).toLocaleString("pt-PT", { maximumFractionDigits: d });
const pct = (v) => (v == null || !Number.isFinite(v) ? "—" : (v > 0 ? "+" : "") + num(v, 1) + "%");
// visto com o tamanho dos outros ícones (o I.check da Central é o das caixas de seleção)
const OK = '<svg class="i" viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg>';
const virg = (v) => (v === "" || v == null ? "" : String(v).replace(".", ","));
const lerNum = (t) => { const s = String(t ?? "").replace(/\s|€|%/g, "").replace(",", "."); if (s === "") return NaN; return Number(s); };
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const diaPt = (d) => (d ? String(d).slice(8, 10) + "/" + String(d).slice(5, 7) + "/" + String(d).slice(0, 4) : "");
const mesNome = (m) => { const [y, n] = m.split("-").map(Number); return MES_L[n - 1] + " de " + y; };
const mesAntes = (m, k) => { const [y, n] = m.split("-").map(Number); const d = new Date(y, n - 1 - k, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
// nomes das lojas nas folhas mensais e no Booknetic → lojas da Central
const LOJA_FIN = { avenida: "morro", "jardim do morro": "morro", porto: "porto", "praca da republica": "porto", madalena: "madalena", arcozelo: "arcozelo", "santo ovidio": "santo-ovidio", "sto ovidio": "santo-ovidio" };
const lojaDe = (nome) => LOJA_FIN[norm(nome)] || "x:" + nome;
const ESTADOS_R = { aberta: "Aberta", em_curso: "Em curso", encerrada: "Encerrada" };
const TIPOS_D = { produto: "Produto", servico: "Serviço", compensacao: "Compensação" };

// escalão de uma faturação mensal: o mais alto cujo mínimo foi atingido; e o seguinte
export function escalaoDe(valor, escaloes) {
  const L = (escaloes || []).filter((e) => Number.isFinite(+e.min) && Number.isFinite(+e.pct)).sort((a, b) => a.min - b.min);
  let atual = null, prox = null;
  for (const e of L) { if (valor >= +e.min) atual = e; else { prox = e; break; } }
  return { atual, prox };
}

// regulamento em texto simples: «## Título» e «- ponto»
export function regulamentoHtml(texto, esc) {
  let h = "", lista = false;
  for (const l of String(texto || "").split("\n")) {
    const t = l.trim(); if (!t) continue;
    if (t.startsWith("## ")) { if (lista) { h += "</ul>"; lista = false; } h += "<h3>" + esc(t.slice(3)) + "</h3>"; }
    else if (t.startsWith("- ")) { if (!lista) { h += "<ul>"; lista = true; } h += "<li>" + esc(t.slice(2)) + "</li>"; }
    else { if (lista) { h += "</ul>"; lista = false; } h += "<p>" + esc(t) + "</p>"; }
  }
  return h + (lista ? "</ul>" : "");
}

export function criarRegras(ctx) {
  const { S, api, esc, I, toast, falha, render, ativos, nomeDe } = ctx;
  const R = (S.regras = { estado: null, tab: null, raw: {}, rasc: null, painel: null, mes: null, loja: null, dia: ymd(new Date()), cl: {}, desc: {}, recl: null, aberta: null, novaRecl: false, aceit: null, aGuardar: false });

  const g = () => eGestor(S.eu);
  const lojasResp = () => (R.lojas || []).filter((l) => g() || l.responsavel_id === S.eu?.id);
  const eResp = () => lojasResp().length > 0;
  const visivel = () => !!S.eu && (g() || S.eu.departamento_id === "barbearias" || (R.lojas ? eResp() : false));
  const tabs = () => [
    ...(g() ? [["painel", "Painel do mês"], ["premios", "Prémios e metas"]] : []),
    ...(g() || eResp() ? [["rotina", "Rotina da loja"]] : []),
    ...(g() || eResp() ? [["reclamacoes", "Reclamações"], ["regulamento", "Regulamento"]] : [["regulamento", "Regulamento"], ["reclamacoes", "Reclamações"]]),
  ];
  const val = (id, v) => esc(id in R.raw ? R.raw[id] : v ?? "");
  const valor = (id) => { const el = document.getElementById(id); return el ? el.value : R.raw[id]; };
  const limpar = (prefixo) => Object.keys(R.raw).filter((k) => k.startsWith(prefixo)).forEach((k) => delete R.raw[k]);
  const nomeLoja = (id) => (R.lojas || []).find((l) => l.id === id)?.nome || id;

  async function carregar() {
    R.estado = "a-carregar"; render();
    try {
      const d = await api.regras.carregar();
      Object.assign(R, { estado: "pronto", cfg: d.regras, lojas: d.lojas, aceit: d.aceitacoes });
      if (!R.loja) R.loja = lojasResp()[0]?.id || null;
    } catch (e) { R.estado = /bar_regras|PGRST205|does not exist/i.test(String(e?.message)) ? "falta" : "erro"; R.erro = e.message; }
    render();
  }

  /* ================================ vista ================================ */
  function vista() {
    let h = '<div class="cab"><div><div class="eyebrow neutro">Barbearias</div><h1>Regras e prémios</h1><p class="sub-cab">O que a direção definiu para as barbearias: indicadores, escalões, metas, rotina das lojas, reclamações e regulamento.</p></div></div>';
    if (!R.estado) carregar();
    if (R.estado === "a-carregar" || !R.estado) return h + '<div class="esqueleto"><i style="width:55%"></i><i style="width:40%"></i></div>';
    if (R.estado === "falta") return h + '<div class="vazio"><h3>Falta instalar esta área</h3><p>No Supabase, corre <b>supabase/47-regras-premios.sql</b>.</p></div>';
    if (R.estado === "erro") return h + '<div class="aviso erro">Não foi possível carregar: ' + esc(R.erro || "") + '</div><div class="acts"><button class="btn sec" data-acao="rg-recarregar">Tentar outra vez</button></div>';
    const T = tabs(); if (!T.some(([k]) => k === R.tab)) R.tab = T[0][0];
    h += '<div class="tabs" role="tablist">' + T.map(([k, r]) => '<button class="tab" role="tab" data-acao="rg-tab" data-tab="' + k + '" aria-selected="' + (R.tab === k) + '">' + r + "</button>").join("") + "</div>";
    h += '<div class="rg-corpo">';
    if (R.tab === "painel") h += vistaPainel();
    else if (R.tab === "premios") h += vistaPremios();
    else if (R.tab === "rotina") h += vistaRotina();
    else if (R.tab === "reclamacoes") h += vistaReclamacoes();
    else h += vistaRegulamento();
    return h + "</div>";
  }

  /* ---------------------------- painel do mês ---------------------------- */
  async function carregarPainel() {
    R.painel = { estado: "a-carregar" };
    try {
      const d = await api.regras.painel();
      const meses = [...new Set(d.fin.map((r) => r.mes))].sort();
      R.painel = { estado: "pronto", ...d, meses, cedencia: new Set((d.cadeiras || []).map((c) => norm(c.nome))) };
      if (!R.mes || !meses.includes(R.mes)) R.mes = meses[meses.length - 1] || null;
    } catch (e) { R.painel = { estado: "erro", erro: e.message }; }
    render();
  }
  // faturação, serviços e barbeiros de cada loja num mês (folhas mensais)
  function porLoja(mes) {
    const M = new Map();
    for (const r of R.painel.fin.filter((x) => x.mes === mes)) {
      const k = lojaDe(r.loja), z = M.get(k) || { receita: 0, cab: 0, bar: 0, comb: 0, barbeiros: new Set() };
      z.receita += +r.valor_total || 0; z.cab += Math.max(0, +r.cabelos || 0); z.bar += Math.max(0, +r.barbas || 0); z.comb += Math.max(0, +r.combos || 0);
      z.barbeiros.add(norm(r.barbeiro)); M.set(k, z);
    }
    return M;
  }
  function trimestre(mes, loja) {
    const [y, m] = mes.split("-").map(Number), q = Math.ceil(m / 3), meses = [1, 2, 3].map((i) => y + "-" + String((q - 1) * 3 + i).padStart(2, "0"));
    const somaQ = (ms) => { let t = 0, n = 0; const b = new Set(); for (const x of ms) { const z = porLoja(x).get(loja); if (z) { t += z.receita; n++; z.barbeiros.forEach((k) => b.add(k)); } } return { t, n, b }; };
    const atual = somaQ(meses), ant = somaQ(meses.map((x) => (+x.slice(0, 4) - 1) + x.slice(4)));
    return { q, y, completo: atual.n === 3 && ant.n === 3, atual: atual.t, ant: ant.t, barbeiros: atual.b.size, cresc: ant.t ? ((atual.t - ant.t) / ant.t) * 100 : null };
  }
  function vistaPainel() {
    if (!R.painel) carregarPainel();
    const P = R.painel;
    if (!P || P.estado === "a-carregar") return '<div class="esqueleto"><i style="width:60%"></i><i style="width:45%"></i></div>';
    if (P.estado === "erro") return '<div class="aviso erro">Não foi possível carregar o painel: ' + esc(P.erro || "") + "</div>";
    if (!P.meses.length) return '<div class="vazio"><h3>Sem folhas mensais</h3><p>O painel usa as folhas mensais das barbearias importadas no Financeiro.</p></div>';
    const cfg = R.cfg, mes = R.mes, L = porLoja(mes), A = porLoja(mesAntes(mes, 12)), aprovado = !!cfg.premios_aprovados_em;
    const st = new Map(); for (const s of P.stats.filter((x) => x.mes === mes)) { const k = lojaDe(s.loja), z = st.get(k) || { marc: 0, canc: 0, cli: 0, novos: 0 }; z.marc += +s.marcacoes || 0; z.canc += +s.canceladas || 0; z.cli += +s.clientes || 0; z.novos += +s.novos || 0; st.set(k, z); }
    let h = '<div class="barra"><div class="linha-form"><label for="rg-mes" class="muted">Mês</label><select id="rg-mes" class="sel">' +
      [...P.meses].reverse().map((m) => '<option value="' + m + '"' + (m === mes ? " selected" : "") + ">" + esc(mesNome(m)) + "</option>").join("") + "</select></div>" +
      '<span class="muted">Folhas mensais (Financeiro) e Booknetic' + (P.meses.length ? " · última folha: " + esc(mesNome(P.meses[P.meses.length - 1])) : "") + "</span></div>";
    if (!aprovado) h += '<div class="aviso"><span>Os escalões e as metas ainda estão <b>por aprovar</b>: este painel usa a proposta que está em «Prémios e metas».</span></div>';
    // totais
    let tR = 0, tS = 0, tA = 0; L.forEach((z) => { tR += z.receita; tS += z.cab + z.bar + z.comb; }); A.forEach((z) => { tA += z.receita; });
    const dado = (r, v, nota) => '<div class="dado"><span>' + r + "</span><b>" + v + "</b>" + (nota ? "<small>" + nota + "</small>" : "") + "</div>";
    h += '<div class="dados">' + dado("Faturação das barbearias", eur(tR), tA ? pct(((tR - tA) / tA) * 100) + " que em " + esc(mesNome(mesAntes(mes, 12))) : "sem o mesmo mês do ano anterior") +
      dado("Serviços", num(tS, 0), "cabelos, barbas e combos") + dado("Ticket médio", eur2(tS ? tR / tS : 0), "faturação a dividir pelos serviços") + "</div>";
    // por loja: faturação
    const ordem = [...new Set([...(R.lojas || []).map((l) => l.id), ...L.keys()])].filter((k) => L.has(k));
    const nomeK = (k) => esc(k.startsWith("x:") ? k.slice(2) : nomeLoja(k));
    h += '<section class="cartao-sec"><h3>Faturação por loja</h3><div class="tabela-scroll"><table class="crm-tabela fin-tab"><thead><tr><th>Loja</th><th class="n">Faturação</th><th class="n">Meta</th><th class="n">Vs. ano anterior</th><th class="n">Serviços</th><th class="n">Ticket médio</th></tr></thead><tbody>' +
      ordem.map((k) => {
        const z = L.get(k), a = A.get(k), s = z.cab + z.bar + z.comb, meta = +cfg.metas?.[k] || 0;
        return '<tr><td class="c-nome">' + nomeK(k) + '</td><td class="n">' + eur(z.receita) + '</td><td class="n">' + (meta ? eur(meta) + "<small>" + num((z.receita / meta) * 100, 0) + "% atingido</small>" : '<span class="muted">sem meta</span>') +
          '</td><td class="n">' + (a ? pct(((z.receita - a.receita) / a.receita) * 100) : "—") + '</td><td class="n">' + num(s, 0) + '</td><td class="n">' + eur2(s ? z.receita / s : 0) + "</td></tr>";
      }).join("") + "</tbody></table></div></section>";
    // por loja: clientes e cadeiras
    const oc = (() => { try { const o = JSON.parse(P.ocupacao || S.config?.bar_ocupacao || "{}"); return { dur: +o.duracao > 0 ? +o.duracao : 30, postos: o.postos || {} }; } catch { return { dur: 30, postos: {} }; } })();
    const cadeiras = {}; for (const [n, v] of Object.entries(oc.postos)) cadeiras[lojaDe(n)] = (cadeiras[lojaDe(n)] || 0) + (+v || 0);
    const abertas = {}; for (const x of P.horas || []) (abertas[lojaDe(x.loja)] ||= new Set()).add(x.dow + "|" + x.hora);
    const [ay, am] = mes.split("-").map(Number), semanas = new Date(ay, am, 0).getDate() / 7;
    const prod = {}; for (const l of (P.leituras || []).filter((x) => String(x.dia).startsWith(mes))) {
      const z = (prod[l.loja_id] ||= { p: 0, s: 0 });
      for (const e of l.entradas || []) { const q = +e.qtd || (+e.valor ? 1 : 0); eProduto(e) ? (z.p += q) : (z.s += q); }
    }
    let semCad = false;
    h += '<section class="cartao-sec"><h3>Clientes e cadeiras</h3><div class="tabela-scroll"><table class="crm-tabela fin-tab"><thead><tr><th>Loja</th><th class="n">Cabelo · barba · combo</th><th class="n">Ocupação</th><th class="n">Cancelamentos</th><th class="n">Clientes que voltaram</th><th class="n">Produtos</th></tr></thead><tbody>' +
      ordem.map((k) => {
        const z = L.get(k), s = z.cab + z.bar + z.comb, b = st.get(k), pr = prod[k];
        const mix = s ? Math.round((z.cab / s) * 100) + "% · " + Math.round((z.bar / s) * 100) + "% · " + Math.round((z.comb / s) * 100) + "%" : "—";
        const cap = (cadeiras[k] || 0) * (abertas[k]?.size || 0) * 60 * semanas, feitas = b ? b.marc - b.canc : 0;
        if (b && !cap) semCad = true;
        const ocup = b && cap ? '<td class="n">' + num(Math.min(100, (feitas * oc.dur * 100) / cap), 0) + "%<small>" + num(cadeiras[k], 0) + " cadeiras</small></td>" : '<td class="n">—</td>';
        return '<tr><td class="c-nome">' + nomeK(k) + '</td><td class="n">' + mix + "</td>" + ocup +
          '<td class="n">' + (b?.marc ? num((b.canc / b.marc) * 100, 1) + "%<small>" + num(b.canc, 0) + " de " + num(b.marc, 0) + "</small>" : "—") +
          '</td><td class="n">' + (b?.cli ? num(((b.cli - b.novos) / b.cli) * 100, 0) + "%<small>" + num(b.cli - b.novos, 0) + " de " + num(b.cli, 0) + "</small>" : "—") +
          '</td><td class="n">' + (pr?.s ? num((pr.p / pr.s) * 100, 0) + "%<small>" + num(pr.p, 0) + " em " + num(pr.s, 0) + "</small>" : '<span class="muted">sem leituras</span>') + "</td></tr>";
      }).join("") + '</tbody></table></div><p class="nota-tab">Ocupação: marcações feitas no Booknetic × ' + num(oc.dur, 0) + " minutos, a dividir pelas horas em que a loja costuma ter marcações (últimas 12 semanas) × cadeiras." +
      (semCad ? " Falta o número de cadeiras de alguma loja: define-o em Estatísticas das barbearias." : "") +
      " Produtos: produtos vendidos por cada 100 serviços, das leituras de caixa; começa a aparecer com o piloto. Clientes que voltaram: clientes do mês que não eram novos.</p></section>";
    // prémio de loja do trimestre
    const C = [...(cfg.coletivo || [])].sort((a, b) => a.crescimento - b.crescimento);
    // o último trimestre completo até ao mês escolhido (com as três folhas nos dois anos)
    let mq = mes; for (let i = 0; i < 4 && !ordem.some((k) => trimestre(mq, k).completo); i++) mq = mesAntes(mq, 3);
    if (!ordem.some((k) => trimestre(mq, k).completo)) mq = mes;
    const linhasQ = ordem.map((k) => {
      const t = trimestre(mq, k); let nivel = null; if (t.completo && t.cresc != null) for (const c of C) if (t.cresc >= +c.crescimento) nivel = c;
      const pool = nivel ? (t.atual * nivel.pct) / 100 : 0;
      return "<tr><td class=\"c-nome\">" + esc(k.startsWith("x:") ? k.slice(2) : nomeLoja(k)) + '</td><td class="n">' + (t.completo ? eur(t.atual) : '<span class="muted">incompleto</span>') + '</td><td class="n">' + (t.completo ? eur(t.ant) : "—") +
        '</td><td class="n">' + (t.completo ? pct(t.cresc) : "—") + "</td><td>" + (nivel ? esc(nivel.nivel) + " · " + num(nivel.pct, 2) + "%" : t.completo ? '<span class="muted">abaixo do primeiro escalão</span>' : "—") +
        '</td><td class="n">' + (nivel ? eur(pool) + "<small>" + eur(t.barbeiros ? pool / t.barbeiros : 0) + " por barbeiro (" + t.barbeiros + ")</small>" : "—") + "</td></tr>";
    }).join("");
    const t0 = trimestre(mq, ordem[0] || "");
    h += '<section class="cartao-sec"><h3>Prémio de loja · ' + t0.q + ".º trimestre de " + t0.y + '</h3><p>Crescimento da faturação do trimestre contra o mesmo trimestre do ano anterior, com distribuição igual pelos barbeiros. Só conta com os três meses das folhas nos dois anos.</p>' +
      '<div class="tabela-scroll"><table class="crm-tabela fin-tab"><thead><tr><th>Loja</th><th class="n">Trimestre</th><th class="n">Ano anterior</th><th class="n">Crescimento</th><th>Escalão</th><th class="n">Prémio</th></tr></thead><tbody>' + linhasQ + "</tbody></table></div>" +
      '<p class="nota-tab">Sujeito às condições: ' + esc((cfg.gates || []).join("; ")) + ".</p></section>";
    // por barbeiro
    const linhas = R.painel.fin.filter((x) => x.mes === mes).map((r) => ({ ...r, s: Math.max(0, +r.cabelos || 0) + Math.max(0, +r.barbas || 0) + Math.max(0, +r.combos || 0), v: +r.valor_total || 0 })).sort((a, b) => b.v - a.v);
    h += '<section class="cartao-sec"><h3>Por barbeiro</h3><div class="tabela-scroll"><table class="crm-tabela fin-tab"><thead><tr><th>Barbeiro</th><th>Loja</th><th class="n">Faturação</th><th class="n">Serviços</th><th class="n">Ticket médio</th><th>Escalão</th><th class="n">Para o seguinte</th></tr></thead><tbody>' +
      linhas.map((r) => {
        const ced = P.cedencia.has(norm(r.barbeiro)), e = escalaoDe(r.v, cfg.escaloes);
        return '<tr><td class="c-nome">' + esc(r.barbeiro) + (ced ? ' <span class="chip-n rg-chip">Cedência</span>' : "") + "</td><td>" + esc(nomeLoja(lojaDe(r.loja)).replace(/^x:/, "")) + '</td><td class="n">' + eur(r.v) + '</td><td class="n">' + num(r.s, 0) +
          '</td><td class="n">' + eur2(r.s ? r.v / r.s : 0) + "</td><td>" + (ced ? '<span class="muted">aluguer de cadeira</span>' : e.atual ? esc(e.atual.nivel) + " · " + num(e.atual.pct, 1) + "%" : "—") +
          '</td><td class="n">' + (ced || !e.prox ? "—" : eur(e.prox.min - r.v) + "<small>para " + num(e.prox.pct, 1) + "%</small>") + "</td></tr>";
      }).join("") + "</tbody></table></div></section>";
    return h;
  }

  /* --------------------------- prémios e metas --------------------------- */
  function rascunho() {
    if (!R.rasc) {
      const c = R.cfg;
      R.rasc = { escaloes: structuredClone(c.escaloes || []), coletivo: structuredClone(c.coletivo || []) };
    }
    return R.rasc;
  }
  function vistaPremios() {
    const c = R.cfg, X = rascunho();
    let h = c.premios_aprovados_em
      ? '<div class="aviso ok">' + OK + "<span>Aprovado por " + esc(nomeDe(c.premios_aprovados_por) || "direção") + " a " + esc(diaPt(c.premios_aprovados_em.slice(0, 10))) + ". Os barbeiros veem o seu escalão em «Os meus números». Qualquer alteração volta a pôr tudo por aprovar.</span></div>"
      : '<div class="aviso aviso-acao"><span><b>Por aprovar.</b> Os valores iniciais são a proposta do documento «Objetivos» da reunião anual. Revê, guarda e aprova: só então aparecem aos barbeiros.</span><button class="btn pri" data-acao="rg-aprovar">' + OK + "Aprovar</button></div>";
    // escalões individuais
    h += '<section class="cartao-sec"><h3>Escalões individuais <span class="mono muted">faturação mensal do barbeiro</span></h3><div class="rg-linhas">' +
      '<div class="rg-l rg-cab"><span>Nível</span><span>A partir de (€)</span><span>Percentagem</span><span></span></div>' +
      X.escaloes.map((e, i) => '<div class="rg-l"><input class="inp" id="rg-esc-n-' + i + '" aria-label="Nível" value="' + val("rg-esc-n-" + i, e.nivel) + '"><input class="inp" id="rg-esc-m-' + i + '" inputmode="decimal" aria-label="A partir de" value="' + val("rg-esc-m-" + i, virg(e.min)) +
        '"><input class="inp" id="rg-esc-p-' + i + '" inputmode="decimal" aria-label="Percentagem" value="' + val("rg-esc-p-" + i, virg(e.pct)) + '"><button class="btn sec rg-x" data-acao="rg-esc-x" data-i="' + i + '" aria-label="Tirar este escalão">' + I.x + "</button></div>").join("") +
      '</div><div class="acts"><button class="btn sec" data-acao="rg-esc-mais">' + I.plus + "Escalão</button></div></section>";
    // prémio de loja
    h += '<section class="cartao-sec"><h3>Prémio de loja <span class="mono muted">crescimento do trimestre contra o ano anterior</span></h3><div class="rg-linhas">' +
      '<div class="rg-l rg-cab"><span>Nível</span><span>Crescimento a partir de (%)</span><span>% da faturação</span><span></span></div>' +
      X.coletivo.map((e, i) => '<div class="rg-l"><input class="inp" id="rg-col-n-' + i + '" aria-label="Nível" value="' + val("rg-col-n-" + i, e.nivel) + '"><input class="inp" id="rg-col-c-' + i + '" inputmode="decimal" aria-label="Crescimento" value="' + val("rg-col-c-" + i, virg(e.crescimento)) +
        '"><input class="inp" id="rg-col-p-' + i + '" inputmode="decimal" aria-label="Percentagem da faturação" value="' + val("rg-col-p-" + i, virg(e.pct)) + '"><button class="btn sec rg-x" data-acao="rg-col-x" data-i="' + i + '" aria-label="Tirar este nível">' + I.x + "</button></div>").join("") +
      '</div><div class="acts"><button class="btn sec" data-acao="rg-col-mais">' + I.plus + "Nível</button></div></section>";
    // condições
    h += '<section class="cartao-sec"><h3>Condições <span class="mono muted">sem elas não há prémio</span></h3><label class="campo"><span class="rot">Uma por linha</span><textarea id="rg-gates" rows="4">' + val("rg-gates", (c.gates || []).join("\n")) + "</textarea></label></section>";
    // metas por loja
    h += '<section class="cartao-sec"><h3>Metas mensais por loja</h3><p>O documento da reunião usa como referência a média do ano anterior mais 10%. A Central pode sugerir esse valor a partir das folhas mensais; a meta é a que a direção guardar.</p><div class="rg-metas">' +
      (R.lojas || []).map((l) => '<label class="campo"><span class="rot">' + esc(l.nome) + '</span><input id="rg-meta-' + esc(l.id) + '" inputmode="decimal" placeholder="sem meta" value="' + val("rg-meta-" + l.id, c.metas?.[l.id] ?? "") + '"></label>').join("") +
      '</div><div class="acts"><button class="btn sec" data-acao="rg-sugerir-metas">Sugerir: média dos últimos 12 meses + 10%</button></div></section>';
    // rotina e descontos
    const ch = c.checklist || {};
    h += '<section class="cartao-sec"><h3>Rotina da loja e descontos</h3><div class="campos-2">' +
      '<label class="campo"><span class="rot">Abertura (um ponto por linha)</span><textarea id="rg-cl-abertura" rows="5">' + val("rg-cl-abertura", (ch.abertura || []).join("\n")) + "</textarea></label>" +
      '<label class="campo"><span class="rot">Fecho (um ponto por linha)</span><textarea id="rg-cl-fecho" rows="5">' + val("rg-cl-fecho", (ch.fecho || []).join("\n")) + "</textarea></label>" +
      '<label class="campo"><span class="rot">Desconto em produto que o responsável pode autorizar (%)</span><input id="rg-d-pct" inputmode="decimal" value="' + val("rg-d-pct", virg(c.descontos?.produto_pct ?? 10)) + '"></label>' +
      '<label class="campo"><span class="rot">Valor máximo desse desconto (€)</span><input id="rg-d-max" inputmode="decimal" value="' + val("rg-d-max", virg(c.descontos?.produto_max ?? 15)) + '"></label></div>' +
      '<p class="nota-tab">Acima disto, e em serviços e compensações, o desconto fica registado à espera da administração.</p></section>';
    h += '<div class="acts"><button class="btn pri" data-acao="rg-guardar-premios"' + (R.aGuardar ? " disabled" : "") + ">" + OK + (R.aGuardar ? "A guardar…" : "Guardar") + "</button>" +
      '<button class="btn sec" data-acao="rg-descartar">Descartar alterações</button></div>';
    return h;
  }
  function lerRascunhoDoEcra() {
    const X = rascunho();
    X.escaloes = X.escaloes.map((e, i) => ({ nivel: (valor("rg-esc-n-" + i) ?? e.nivel).trim(), min: lerNum(valor("rg-esc-m-" + i) ?? e.min), pct: lerNum(valor("rg-esc-p-" + i) ?? e.pct) }));
    X.coletivo = X.coletivo.map((e, i) => ({ nivel: (valor("rg-col-n-" + i) ?? e.nivel).trim(), crescimento: lerNum(valor("rg-col-c-" + i) ?? e.crescimento), pct: lerNum(valor("rg-col-p-" + i) ?? e.pct) }));
    limpar("rg-esc-"); limpar("rg-col-");
  }
  async function guardarPremios() {
    lerRascunhoDoEcra();
    const X = R.rasc, linhas = (id) => String(valor(id) ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
    const mau = X.escaloes.find((e) => !e.nivel || !Number.isFinite(e.min) || e.min < 0 || !Number.isFinite(e.pct) || e.pct < 0 || e.pct > 100) ||
      X.coletivo.find((e) => !e.nivel || !Number.isFinite(e.crescimento) || !Number.isFinite(e.pct) || e.pct < 0 || e.pct > 100);
    if (mau) { toast("Há um escalão incompleto: cada linha precisa de nível, valor e percentagem entre 0 e 100.", true); render(); return; }
    const metas = {};
    for (const l of R.lojas || []) { const t = String(valor("rg-meta-" + l.id) ?? "").trim(); if (!t) continue; const v = lerNum(t); if (!Number.isFinite(v) || v < 0) { toast("A meta de " + l.nome + " não é um valor válido.", true); return; } metas[l.id] = Math.round(v); }
    const dp = lerNum(valor("rg-d-pct")), dm = lerNum(valor("rg-d-max"));
    if (!Number.isFinite(dp) || dp < 0 || dp > 100 || !Number.isFinite(dm) || dm < 0) { toast("A regra de descontos precisa de uma percentagem entre 0 e 100 e de um valor máximo.", true); return; }
    const campos = {
      escaloes: [...X.escaloes].sort((a, b) => a.min - b.min), coletivo: [...X.coletivo].sort((a, b) => a.crescimento - b.crescimento), gates: linhas("rg-gates"), metas,
      checklist: { abertura: linhas("rg-cl-abertura"), fecho: linhas("rg-cl-fecho") }, descontos: { produto_pct: dp, produto_max: dm },
    };
    R.aGuardar = true; render();
    try { R.cfg = await api.regras.guardar(campos); R.rasc = null; R.sujo = false; limpar("rg-"); toast(R.cfg.premios_aprovados_em ? "Guardado" : "Guardado. Fica por aprovar até carregares em «Aprovar»."); }
    catch (e) { falha(e); }
    R.aGuardar = false; render();
  }
  function sugerirMetas() {
    const fazer = () => {
      const P = R.painel; if (!P?.meses?.length) { toast("Sem folhas mensais para calcular a sugestão.", true); return; }
      const ult = P.meses.slice(-12), soma = {}, n = {};
      for (const m of ult) porLoja(m).forEach((z, k) => { soma[k] = (soma[k] || 0) + z.receita; n[k] = (n[k] || 0) + 1; });
      let feitas = 0;
      for (const l of R.lojas || []) if (n[l.id]) { R.raw["rg-meta-" + l.id] = String(Math.round(((soma[l.id] / n[l.id]) * 1.1) / 10) * 10); feitas++; }
      render(); toast(feitas ? "Sugestão preenchida (média de " + ult.length + " meses + 10%). Revê e guarda." : "Não há folhas para estas lojas.", !feitas);
    };
    if (R.painel?.estado === "pronto") fazer(); else { carregarPainel().then(fazer); }
  }

  /* ---------------------------- rotina da loja ---------------------------- */
  async function carregarRotina(loja) {
    R.cl[loja] = { estado: "a-carregar" }; R.desc[loja] = { estado: "a-carregar" };
    try {
      const [cl, ds] = await Promise.all([api.regras.checklists(loja, ymd(new Date(Date.now() - 13 * 864e5))), api.regras.descontos.listar(loja)]);
      R.cl[loja] = { estado: "pronto", linhas: cl }; R.desc[loja] = { estado: "pronto", linhas: ds };
    } catch (e) { R.cl[loja] = { estado: "erro", erro: e.message }; R.desc[loja] = { estado: "erro", erro: e.message }; }
    render();
  }
  function vistaRotina() {
    const L = lojasResp(); if (!L.length) return '<div class="vazio"><h3>Sem lojas</h3><p>Não és responsável de nenhuma loja.</p></div>';
    if (!L.some((l) => l.id === R.loja)) R.loja = L[0].id;
    const loja = R.loja, X = R.cl[loja], D = R.desc[loja], c = R.cfg;
    if (!X) carregarRotina(loja);
    let h = '<div class="barra"><div class="linha-form">' + (L.length > 1 ? '<label for="rg-loja" class="muted">Loja</label><select id="rg-loja" class="sel">' + L.map((l) => '<option value="' + esc(l.id) + '"' + (l.id === loja ? " selected" : "") + ">" + esc(l.nome) + "</option>").join("") + "</select>" : "<b>" + esc(L[0].nome) + "</b>") +
      '<label for="rg-dia" class="muted">Dia</label><input id="rg-dia" class="inp" type="date" value="' + R.dia + '" max="' + ymd(new Date()) + '"></div></div>';
    if (!X || X.estado === "a-carregar") return h + '<div class="esqueleto"><i style="width:50%"></i></div>';
    if (X.estado === "erro") return h + '<div class="aviso erro">' + esc(X.erro || "Não foi possível carregar.") + "</div>";
    h += '<div class="rg-cl">' + ["abertura", "fecho"].map((tipo) => {
      const itens = c.checklist?.[tipo] || [], feito = X.linhas.find((x) => x.dia === R.dia && x.tipo === tipo), marcados = new Set(feito?.feitos || []);
      const n = itens.filter((t) => marcados.has(t)).length;
      return '<section class="cartao-sec"><h3>' + (tipo === "abertura" ? "Abertura" : "Fecho") + ' <span class="mono muted">' + n + " de " + itens.length + "</span></h3>" +
        (feito ? '<p class="muted">Guardado por ' + esc(nomeDe(feito.feito_por) || "—") + " às " + esc(new Date(feito.atualizado_em).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })) + "</p>" : "") +
        '<div class="rg-chk">' + itens.map((t, i) => '<label class="chk-txt"><input type="checkbox" id="rg-ck-' + tipo + "-" + i + '"' + (("rg-ck-" + tipo + "-" + i) in R.raw ? (R.raw["rg-ck-" + tipo + "-" + i] ? " checked" : "") : marcados.has(t) ? " checked" : "") + "> " + esc(t) + "</label>").join("") + "</div>" +
        '<label class="campo"><span class="rot">Notas</span><input id="rg-cn-' + tipo + '" maxlength="300" placeholder="Opcional" value="' + val("rg-cn-" + tipo, feito?.notas) + '"></label>' +
        '<div class="acts"><button class="btn pri" data-acao="rg-cl-guardar" data-tipo="' + tipo + '">' + OK + "Guardar " + (tipo === "abertura" ? "abertura" : "fecho") + "</button></div></section>";
    }).join("") + "</div>";
    // últimos 14 dias
    const dias = [...Array(14)].map((_, i) => ymd(new Date(Date.now() - i * 864e5)));
    h += '<section class="cartao-sec"><h3>Últimos 14 dias</h3><div class="rg-dias">' + dias.map((d) => {
      const a = X.linhas.find((x) => x.dia === d && x.tipo === "abertura"), f = X.linhas.find((x) => x.dia === d && x.tipo === "fecho");
      const marca = (z) => (z ? (z.feitos.length >= z.total && z.total ? "rg-ok" : "rg-meio") : "rg-nada");
      return '<button class="rg-dia" data-acao="rg-dia-ir" data-dia="' + d + '"' + (d === R.dia ? ' aria-current="true"' : "") + "><span>" + esc(d.slice(8, 10) + "/" + d.slice(5, 7)) + '</span><i class="' + marca(a) + '" title="Abertura"></i><i class="' + marca(f) + '" title="Fecho"></i></button>';
    }).join("") + '</div><p class="nota-tab">Primeiro ponto: abertura; segundo: fecho. Cheio quando todos os pontos ficaram feitos.</p></section>';
    // descontos
    const lim = c.descontos || {};
    h += '<section class="cartao-sec"><h3>Descontos</h3><p>Produto: o responsável pode autorizar até ' + num(lim.produto_pct ?? 10) + "% (máximo " + eur2(lim.produto_max ?? 15) + "). Fora disto, e em serviços ou compensações, fica à espera da administração. Descontos de amizade não são permitidos.</p>" +
      '<div class="campos-2 rg-desc"><label class="campo"><span class="rot">Tipo</span><select id="rg-d-tipo">' + Object.entries(TIPOS_D).map(([k, r]) => '<option value="' + k + '"' + ((R.raw["rg-d-tipo"] || "produto") === k ? " selected" : "") + ">" + r + "</option>").join("") + "</select></label>" +
      '<label class="campo"><span class="rot">Valor sem desconto (€)</span><input id="rg-d-valor" inputmode="decimal" value="' + val("rg-d-valor", "") + '"></label>' +
      '<label class="campo"><span class="rot">Desconto (€)</span><input id="rg-d-desc" inputmode="decimal" value="' + val("rg-d-desc", "") + '"></label>' +
      '<label class="campo"><span class="rot">Quem autorizou</span><input id="rg-d-aut" maxlength="80" value="' + val("rg-d-aut", S.eu?.nome || "") + '"></label>' +
      '<label class="campo rg-largo"><span class="rot">Motivo</span><input id="rg-d-motivo" maxlength="200" placeholder="Ex.: produto com a embalagem danificada" value="' + val("rg-d-motivo", "") + '"></label></div>' +
      '<p class="rg-dica" id="rg-d-dica">' + esc(dicaDesconto()) + "</p>" +
      '<div class="acts"><button class="btn pri" data-acao="rg-d-guardar">' + OK + "Registar desconto</button></div>";
    if (D?.estado === "pronto" && D.linhas.length) {
      h += '<div class="tabela-scroll"><table class="crm-tabela fin-tab"><thead><tr><th>Dia</th><th>Tipo</th><th class="n">Valor</th><th class="n">Desconto</th><th>Motivo</th><th>Estado</th></tr></thead><tbody>' +
        D.linhas.map((x) => "<tr><td>" + esc(diaPt(x.dia)) + "</td><td>" + esc(TIPOS_D[x.tipo] || x.tipo) + '</td><td class="n">' + eur2(x.valor) + '</td><td class="n">' + eur2(x.desconto) + "<small>" + num((x.desconto / x.valor) * 100, 1) + "%</small></td><td>" + esc(x.motivo) + "<small>" + esc(x.autorizado_por || "") + "</small></td><td>" +
          (!x.fora_regra ? '<span class="chip-ok rg-chip">Dentro da regra</span>' : x.admin_em ? '<span class="chip-ok rg-chip">Autorizado pela administração</span>' : '<span class="chip-c rg-chip">À espera da administração</span>' + (g() ? ' <button class="lnk" data-acao="rg-d-autorizar" data-id="' + x.id + '">Autorizar</button>' : "")) + "</td></tr>").join("") + "</tbody></table></div>";
    } else if (D?.estado === "pronto") h += '<p class="muted">Sem descontos registados nesta loja.</p>';
    return h + "</section>";
  }
  function dicaDesconto() {
    const tipo = R.raw["rg-d-tipo"] || "produto", v = lerNum(R.raw["rg-d-valor"]), d = lerNum(R.raw["rg-d-desc"]), lim = R.cfg?.descontos || {};
    if (!(v > 0) || !(d > 0)) return "";
    if (d > v) return "O desconto não pode ser maior do que o valor.";
    const dentro = tipo === "produto" && d <= (v * (+lim.produto_pct || 10)) / 100 && d <= (+lim.produto_max || 15);
    return num((d / v) * 100, 1) + "% · " + (dentro ? "dentro da regra do responsável." : "fora da regra: fica registado à espera da administração.");
  }
  async function guardarChecklist(tipo) {
    const itens = R.cfg.checklist?.[tipo] || [], feitos = itens.filter((_, i) => document.getElementById("rg-ck-" + tipo + "-" + i)?.checked);
    try {
      const r = await api.regras.guardarChecklist({ loja_id: R.loja, dia: R.dia, tipo, feitos, total: itens.length, notas: String(valor("rg-cn-" + tipo) ?? "").trim() });
      const X = R.cl[R.loja]; X.linhas = X.linhas.filter((x) => !(x.dia === r.dia && x.tipo === r.tipo)).concat(r);
      limpar("rg-ck-" + tipo); limpar("rg-cn-" + tipo); render(); toast(feitos.length === itens.length ? "Guardado: " + tipo + " completo" : "Guardado: " + feitos.length + " de " + itens.length);
    } catch (e) { falha(e); }
  }
  async function guardarDesconto() {
    const tipo = valor("rg-d-tipo") || "produto", v = lerNum(valor("rg-d-valor")), d = lerNum(valor("rg-d-desc")), motivo = String(valor("rg-d-motivo") ?? "").trim(), aut = String(valor("rg-d-aut") ?? "").trim();
    if (!(v > 0) || !(d > 0)) { toast("Indica o valor e o desconto.", true); return; }
    if (d > v) { toast("O desconto não pode ser maior do que o valor.", true); return; }
    if (motivo.length < 3) { toast("Escreve o motivo do desconto.", true); return; }
    if (!aut) { toast("Indica quem autorizou.", true); return; }
    try {
      const r = await api.regras.descontos.criar({ loja_id: R.loja, dia: R.dia, tipo, valor: v, desconto: d, motivo, autorizado_por: aut });
      R.desc[R.loja].linhas.unshift(r); limpar("rg-d-"); render(); toast(r.fora_regra ? "Registado. Fica à espera da administração." : "Desconto registado");
    } catch (e) { falha(e); }
  }

  /* ------------------------------ reclamações ------------------------------ */
  async function carregarRecl() {
    R.recl = { estado: "a-carregar", linhas: [] };
    try { R.recl = { estado: "pronto", linhas: await api.regras.reclamacoes.listar() }; }
    catch (e) { R.recl = { estado: "erro", erro: e.message, linhas: [] }; }
    render();
  }
  const podeTratar = (x) => g() || lojasResp().some((l) => l.id === x.loja_id);
  function vistaReclamacoes() {
    if (!R.recl) carregarRecl();
    const X = R.recl;
    let h = '<div class="barra"><p class="muted rg-sub">Acolher, clarificar, assumir, informar, oferecer (dentro da regra) e registar. Cada reclamação fica aqui até ao fecho.</p>' +
      (R.novaRecl ? "" : '<button class="btn pri" data-acao="rg-r-nova">' + I.plus + "Nova reclamação</button>") + "</div>";
    if (R.novaRecl) {
      const barbs = ativos().filter((p) => p.departamento_id === "barbearias").sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
      const lojas = R.lojas || [];
      h += '<section class="cartao-sec"><h3>Nova reclamação</h3><div class="campos-2">' +
        '<label class="campo"><span class="rot">Loja</span><select id="rg-r-loja">' + lojas.map((l) => '<option value="' + esc(l.id) + '"' + ((R.raw["rg-r-loja"] || R.loja || lojas[0]?.id) === l.id ? " selected" : "") + ">" + esc(l.nome) + "</option>").join("") + "</select></label>" +
        '<label class="campo"><span class="rot">Quando</span><input id="rg-r-quando" type="datetime-local" value="' + val("rg-r-quando", new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16)) + '"></label>' +
        '<label class="campo"><span class="rot">Cliente</span><input id="rg-r-cliente" maxlength="120" value="' + val("rg-r-cliente", "") + '"></label>' +
        '<label class="campo"><span class="rot">Contacto do cliente</span><input id="rg-r-contacto" maxlength="120" placeholder="Telefone ou email" value="' + val("rg-r-contacto", "") + '"></label>' +
        '<label class="campo"><span class="rot">Serviço</span><input id="rg-r-servico" maxlength="120" value="' + val("rg-r-servico", "") + '"></label>' +
        '<label class="campo"><span class="rot">Profissional envolvido</span><select id="rg-r-prof"><option value="">—</option>' + barbs.map((p) => '<option value="' + p.id + '"' + (R.raw["rg-r-prof"] === p.id ? " selected" : "") + ">" + esc(p.nome) + "</option>").join("") + "</select></label>" +
        '<label class="campo rg-largo"><span class="rot">O que aconteceu</span><textarea id="rg-r-desc" rows="3" maxlength="2000">' + val("rg-r-desc", "") + "</textarea></label></div>" +
        '<div class="acts"><button class="btn pri" data-acao="rg-r-criar">' + OK + 'Registar</button><button class="btn sec" data-acao="rg-r-cancelar">Cancelar</button></div></section>';
    }
    if (!X || X.estado === "a-carregar") return h + '<div class="esqueleto"><i style="width:50%"></i></div>';
    if (X.estado === "erro") return h + '<div class="aviso erro">' + esc(X.erro || "") + "</div>";
    if (!X.linhas.length) return h + '<div class="vazio"><h3>Sem reclamações registadas</h3><p>Quando houver uma reclamação, regista-a aqui para ficar o seguimento até ao fecho.</p></div>';
    const ordem = [...X.linhas].sort((a, b) => (a.estado === "encerrada") - (b.estado === "encerrada") || (a.ocorreu_em < b.ocorreu_em ? 1 : -1));
    h += '<ul class="dia-lista">' + ordem.map((x) => {
      const aberto = R.aberta === x.id, cls = x.estado === "encerrada" ? "chip-ok" : x.estado === "em_curso" ? "chip-n" : "chip-c";
      let li = '<li class="dia-item' + (aberto ? " aberto" : "") + '"><button class="dia-topo rg-topo" data-acao="rg-r-abrir" data-id="' + x.id + '" aria-expanded="' + aberto + '"><span class="dia-hora">' + esc(diaPt(x.ocorreu_em.slice(0, 10))) + "<small>" + esc(nomeLoja(x.loja_id)) + "</small></span>" +
        '<span class="dia-cli"><b>' + esc(x.cliente || "Cliente") + (x.servico ? " · " + esc(x.servico) : "") + "</b><small>" + esc(x.descricao) + '</small></span><span class="dia-marcas"><span class="' + cls + '">' + ESTADOS_R[x.estado] + "</span>" + (x.prazo && x.estado !== "encerrada" && x.prazo < ymd(new Date()) ? '<span class="chip-c">Prazo passou</span>' : "") + "</span></button>";
      if (!aberto) return li + "</li>";
      const p = "rg-re-" + x.id + "-", ro = !podeTratar(x);
      li += '<div class="dia-corpo"><p class="dia-nota"><span>Registado por ' + esc(nomeDe(x.registado_por) || "—") + (x.profissional_id ? " · profissional: " + esc(nomeDe(x.profissional_id) || "—") : "") + (x.contacto ? " · contacto: " + esc(x.contacto) : "") + "</span>" + esc(x.descricao) + "</p>";
      if (ro) {
        li += [["Ação tomada", x.acao], ["Seguimento", x.seguimento], ["Resultado", x.resultado]].filter(([, v]) => v).map(([r, v]) => '<p class="dia-nota"><span>' + r + "</span>" + esc(v) + "</p>").join("") || '<p class="muted">O responsável da loja trata o seguimento.</p>';
        return li + "</div></li>";
      }
      li += '<div class="campos-2"><label class="campo"><span>Ação tomada e responsável</span><textarea id="' + p + 'acao" rows="2" maxlength="1000">' + val(p + "acao", x.acao) + "</textarea></label>" +
        '<label class="campo"><span>Compensação (dentro da regra)</span><textarea id="' + p + 'comp" rows="2" maxlength="500">' + val(p + "comp", x.compensacao) + "</textarea></label>" +
        '<label class="campo"><span>Prazo</span><input id="' + p + 'prazo" class="inp" type="date" value="' + val(p + "prazo", x.prazo || "") + '"></label>' +
        '<label class="campo"><span>Estado</span><select id="' + p + 'estado" class="sel">' + Object.entries(ESTADOS_R).map(([k, r]) => '<option value="' + k + '"' + ((R.raw[p + "estado"] || x.estado) === k ? " selected" : "") + ">" + r + "</option>").join("") + "</select></label>" +
        '<label class="campo"><span>Seguimento</span><textarea id="' + p + 'seg" rows="2" maxlength="1000">' + val(p + "seg", x.seguimento) + "</textarea></label>" +
        '<label class="campo"><span>Resultado (obrigatório para encerrar)</span><textarea id="' + p + 'res" rows="2" maxlength="1000">' + val(p + "res", x.resultado) + "</textarea></label></div>" +
        '<div class="acts"><button class="btn pri" data-acao="rg-r-guardar" data-id="' + x.id + '">' + OK + "Guardar</button></div></div></li>";
      return li;
    }).join("") + "</ul>";
    return h;
  }
  async function criarRecl() {
    const desc = String(valor("rg-r-desc") ?? "").trim(), quando = valor("rg-r-quando");
    if (desc.length < 5) { toast("Descreve o que aconteceu.", true); return; }
    const d = quando ? new Date(quando) : new Date();
    if (Number.isNaN(d.getTime())) { toast("A data não é válida.", true); return; }
    try {
      const r = await api.regras.reclamacoes.criar({ loja_id: valor("rg-r-loja"), ocorreu_em: d.toISOString(), cliente: String(valor("rg-r-cliente") ?? "").trim(), contacto: String(valor("rg-r-contacto") ?? "").trim(),
        servico: String(valor("rg-r-servico") ?? "").trim(), profissional_id: valor("rg-r-prof") || null, descricao: desc });
      R.recl.linhas.unshift(r); R.novaRecl = false; limpar("rg-r-"); render(); toast("Reclamação registada");
    } catch (e) { falha(e); }
  }
  async function guardarRecl(id) {
    const p = "rg-re-" + id + "-", t = (k) => String(valor(p + k) ?? "").trim();
    const estado = valor(p + "estado");
    if (estado === "encerrada" && !t("res")) { toast("Para encerrar, escreve o resultado.", true); return; }
    try {
      const r = await api.regras.reclamacoes.atualizar(id, { acao: t("acao"), compensacao: t("comp"), prazo: t("prazo") || null, estado, seguimento: t("seg"), resultado: t("res") });
      R.recl.linhas = R.recl.linhas.map((x) => (x.id === id ? r : x)); limpar(p); R.aberta = null; render(); toast("Guardado");
    } catch (e) { falha(e); }
  }

  /* ------------------------------ regulamento ------------------------------ */
  function vistaRegulamento() {
    const c = R.cfg, reg = c.regulamento || {}, pub = !!c.regulamento_publicado_em, eu = S.eu?.id;
    const minha = (R.aceit || []).find((a) => a.perfil_id === eu && a.versao === reg.versao);
    let h = "";
    if (!pub && !g()) return '<div class="vazio"><h3>Ainda não publicado</h3><p>A direção está a preparar o regulamento. Quando for publicado, aparece aqui para leres e aceitares.</p></div>';
    if (g()) {
      h += pub ? '<div class="aviso ok">' + OK + "<span>Versão " + esc(reg.versao) + " publicada a " + esc(diaPt(c.regulamento_publicado_em.slice(0, 10))) + " por " + esc(nomeDe(c.regulamento_publicado_por) || "direção") + ".</span></div>"
        : '<div class="aviso aviso-acao"><span><b>Por publicar.</b> O texto inicial resume o documento «Funções, direitos e deveres», já em português de Portugal. Revê, guarda e publica.</span><button class="btn pri" data-acao="rg-publicar">' + OK + "Publicar a versão " + esc(reg.versao) + "</button></div>";
    }
    h += '<section class="cartao-sec rg-reg"><h3>Regulamento das barbearias <span class="mono muted">versão ' + esc(reg.versao || "—") + "</span></h3>" + regulamentoHtml(reg.texto, esc) + "</section>";
    if (pub) {
      h += minha ? '<div class="aviso ok">' + OK + "<span>Leste e aceitaste a versão " + esc(reg.versao) + " a " + esc(diaPt(String(minha.aceite_em).slice(0, 10))) + ".</span></div>"
        : '<div class="aviso aviso-acao"><span>Confirmo que li e me comprometo a cumprir estas regras. Em caso de dúvida, peço orientação ao responsável da loja ou à direção antes de decidir.</span><button class="btn pri" data-acao="rg-aceitar">' + OK + "Li e aceito</button></div>";
    }
    if (g()) {
      if (pub) {
        const barbs = ativos().filter((p) => p.departamento_id === "barbearias").sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
        const ac = new Map((R.aceit || []).filter((a) => a.versao === reg.versao).map((a) => [a.perfil_id, a]));
        h += '<section class="cartao-sec"><h3>Quem já aceitou <span class="mono muted">' + barbs.filter((p) => ac.has(p.id)).length + " de " + barbs.length + '</span></h3><ul class="rg-aceit">' +
          barbs.map((p) => "<li><span>" + esc(p.nome) + "</span>" + (ac.has(p.id) ? '<span class="chip-ok rg-chip">' + esc(diaPt(String(ac.get(p.id).aceite_em).slice(0, 10))) + "</span>" : '<span class="chip-n rg-chip">Por aceitar</span>') + "</li>").join("") + "</ul></section>";
      }
      h += '<section class="cartao-sec"><h3>Editar</h3><p>Títulos começam por «## » e pontos por «- ». Depois de publicada, uma versão não muda: para alterar o texto, dá-lhe uma versão nova e volta a publicar.</p>' +
        '<label class="campo rg-versao"><span class="rot">Versão</span><input id="rg-reg-versao" maxlength="12" value="' + val("rg-reg-versao", reg.versao) + '"></label>' +
        '<label class="campo"><span class="rot">Texto</span><textarea id="rg-reg-texto" rows="16">' + val("rg-reg-texto", reg.texto) + "</textarea></label>" +
        '<div class="acts"><button class="btn sec" data-acao="rg-reg-guardar">' + OK + "Guardar o texto</button></div></section>";
    }
    return h;
  }
  async function guardarRegulamento() {
    const versao = String(valor("rg-reg-versao") ?? "").trim(), texto = String(valor("rg-reg-texto") ?? "").trim(), c = R.cfg;
    if (!versao || !texto) { toast("Indica a versão e o texto.", true); return; }
    if (c.regulamento_publicado_em && versao === c.regulamento?.versao && texto !== c.regulamento?.texto) { toast("Esta versão já foi publicada: dá-lhe uma versão nova para mudar o texto.", true); return; }
    try { R.cfg = await api.regras.guardar({ regulamento: { versao, texto } }); limpar("rg-reg-"); render(); toast("Guardado. Fica por publicar."); } catch (e) { falha(e); }
  }

  /* ================================ eventos ================================ */
  function clique(acao, el) {
    if (!acao?.startsWith("rg-")) return false;
    switch (acao) {
      case "rg-tab": R.tab = el.dataset.tab; render(); return true;
      case "rg-recarregar": carregar(); return true;
      case "rg-esc-mais": lerRascunhoDoEcra(); R.sujo = true; R.rasc.escaloes.push({ nivel: "", min: "", pct: "" }); render(); return true;
      case "rg-esc-x": lerRascunhoDoEcra(); R.sujo = true; R.rasc.escaloes.splice(+el.dataset.i, 1); render(); return true;
      case "rg-col-mais": lerRascunhoDoEcra(); R.sujo = true; R.rasc.coletivo.push({ nivel: "", crescimento: "", pct: "" }); render(); return true;
      case "rg-col-x": lerRascunhoDoEcra(); R.sujo = true; R.rasc.coletivo.splice(+el.dataset.i, 1); render(); return true;
      case "rg-guardar-premios": guardarPremios(); return true;
      case "rg-descartar": R.rasc = null; R.sujo = false; limpar("rg-"); render(); return true;
      case "rg-sugerir-metas": sugerirMetas(); return true;
      case "rg-aprovar": {
        if (R.sujo || Object.keys(R.raw).some((k) => /^rg-(esc|col|meta|gates|cl-|d-pct|d-max)/.test(k))) { toast("Guarda primeiro as alterações e depois aprova.", true); return true; }
        api.regras.guardar({ premios_aprovados_em: new Date().toISOString() }).then((r) => { R.cfg = r; render(); toast("Aprovado. Os barbeiros já veem o seu escalão."); }).catch(falha);
        return true;
      }
      case "rg-publicar": {
        if ("rg-reg-texto" in R.raw || "rg-reg-versao" in R.raw) { toast("Guarda primeiro o texto e depois publica.", true); return true; }
        api.regras.guardar({ regulamento_publicado_em: new Date().toISOString() }).then((r) => { R.cfg = r; render(); toast("Publicado"); }).catch(falha);
        return true;
      }
      case "rg-reg-guardar": guardarRegulamento(); return true;
      case "rg-aceitar": {
        const v = R.cfg.regulamento?.versao;
        api.regras.aceitar(v).then((a) => { R.aceit = (R.aceit || []).concat(a); render(); toast("Obrigado. Ficou registado."); }).catch(falha);
        return true;
      }
      case "rg-cl-guardar": guardarChecklist(el.dataset.tipo); return true;
      case "rg-dia-ir": R.dia = el.dataset.dia; limpar("rg-ck-"); limpar("rg-cn-"); render(); return true;
      case "rg-d-guardar": guardarDesconto(); return true;
      case "rg-d-autorizar": {
        const id = el.dataset.id;
        api.regras.descontos.autorizar(id).then((r) => { const D = R.desc[R.loja]; D.linhas = D.linhas.map((x) => (x.id === id ? r : x)); render(); toast("Autorizado"); }).catch(falha);
        return true;
      }
      case "rg-r-nova": R.novaRecl = true; render(); return true;
      case "rg-r-cancelar": R.novaRecl = false; limpar("rg-r-"); render(); return true;
      case "rg-r-criar": criarRecl(); return true;
      case "rg-r-abrir": R.aberta = R.aberta === el.dataset.id ? null : el.dataset.id; render(); return true;
      case "rg-r-guardar": guardarRecl(el.dataset.id); return true;
    }
    return false;
  }
  function mudar(e) {
    const t = e.target; if (!t.id?.startsWith("rg-")) return false;
    if (t.id === "rg-mes") { R.mes = t.value; setTimeout(render); return true; }
    if (t.id === "rg-loja") { R.loja = t.value; limpar("rg-ck-"); limpar("rg-cn-"); setTimeout(render); return true; }
    if (t.id === "rg-dia") { if (t.value && t.value <= ymd(new Date())) { R.dia = t.value; limpar("rg-ck-"); limpar("rg-cn-"); setTimeout(render); } return true; }
    if (t.type === "checkbox") { R.raw[t.id] = t.checked; return true; }
    R.raw[t.id] = t.value;
    if (t.id === "rg-d-tipo") { const d = document.getElementById("rg-d-dica"); if (d) d.textContent = dicaDesconto(); }
    return true;
  }
  function escrever(e) {
    const t = e.target; if (!t.id?.startsWith("rg-") || t.type === "checkbox") return false;
    R.raw[t.id] = t.value;
    if (t.id === "rg-d-valor" || t.id === "rg-d-desc") { const d = document.getElementById("rg-d-dica"); if (d) d.textContent = dicaDesconto(); }
    return true;
  }
  function reiniciar() { Object.assign(R, { estado: null, tab: null, raw: {}, rasc: null, painel: null, mes: null, loja: null, dia: ymd(new Date()), cl: {}, desc: {}, recl: null, aberta: null, novaRecl: false, aceit: null, aGuardar: false, lojas: null, cfg: null, sujo: false }); }
  // as lojas (para saber quem é responsável) carregam-se logo, para o menu
  function preparar() { if (S.eu && !R.lojas && !R.aPreparar) { R.aPreparar = true; api.regras.lojas().then((l) => { R.lojas = l; R.aPreparar = false; render(); }).catch(() => { R.aPreparar = false; }); } }
  return { vista, visivel, clique, mudar, escrever, reiniciar, preparar };
}
