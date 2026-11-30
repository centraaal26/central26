// Central 26 — Avaliação das empresas e simulador de venda de quotas (só a direção).
// A direção introduz os números dos últimos 12 meses de cada empresa (aval_empresas, script 38) e escolhe o múltiplo.
// Valor da empresa = resultado antes de amortizações (EBITDA) × múltiplo; valor das quotas = valor da empresa − dívida + caixa.
// O simulador mostra duas formas de alguém entrar: comprar parte de uma quota que já existe (cessão de quotas)
// ou pôr dinheiro novo na empresa (aumento de capital). Tudo é estimativa para decidir; o negócio real passa pelo contabilista e por um advogado.
import { eGestor } from "./dados.js";

const n = (v) => Number(v) || 0;
const eur = (v) => (v == null ? "—" : Math.round(n(v)).toLocaleString("pt-PT") + " €");
const pct = (v, d = 1) => (v == null ? "—" : (n(v) * 100).toLocaleString("pt-PT", { maximumFractionDigits: d }) + "%");
const lerNum = (t) => { const s = String(t ?? "").replace(/\s|€|%/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); if (s === "") return null; const x = Number(s); return Number.isFinite(x) ? x : null; };
const mostrarNum = (v) => (v == null || v === "" ? "" : n(v).toLocaleString("pt-PT", { maximumFractionDigits: 2 }));

// IRC de 2026 para PME: 15% nos primeiros 50 000 € de lucro tributável e 19% no resto (sem derrama nem tributações autónomas)
export const IRC = { reduzida: 0.15, limite: 50000, normal: 0.19, ano: 2026 };
export function calcular(e) {
  const fat = n(e.faturacao);
  const custos = n(e.custos_pessoal) + n(e.custos_espaco) + n(e.custos_mercadoria) + n(e.custos_outros);
  const ebitda = fat - custos, rai = ebitda - n(e.amortizacoes);
  const irc = rai > 0 ? Math.min(rai, IRC.limite) * IRC.reduzida + Math.max(0, rai - IRC.limite) * IRC.normal : 0;
  const liquido = rai - irc, mult = n(e.multiplo);
  const ev = ebitda > 0 && mult > 0 ? ebitda * mult : null;
  const quotas = ev == null ? null : ev - n(e.divida) + n(e.caixa);
  return { fat, custos, ebitda, rai, irc, liquido, mult, ev, quotas, margem: fat ? ebitda / fat : null, preenchido: fat > 0 };
}
// Simulação: modo «cessao» (compra parte de uma quota existente) ou «aumento» (dinheiro novo na empresa)
export function simular(c, s) {
  const p = Math.min(0.99, Math.max(0, n(s.pct) / 100)), dist = Math.min(1, Math.max(0, n(s.payout) / 100));
  if (c.quotas == null || c.quotas <= 0 || !p) return null;
  const divAno = c.liquido > 0 ? c.liquido * dist * p : 0;
  if (s.modo === "aumento") {
    const inv = (c.quotas * p) / (1 - p), depois = c.quotas + inv;
    return { p, valorParte: inv, paga: inv, divAno, anos: divAno > 0 ? inv / divAno : null, entraEmpresa: inv, depois, ficamSocios: 1 - p, valorSocios: depois * (1 - p) };
  }
  const desc = Math.min(1, Math.max(0, n(s.desconto) / 100)), valorParte = c.quotas * p, paga = valorParte * (1 - desc);
  return { p, valorParte, paga, divAno, anos: divAno > 0 && paga > 0 ? paga / divAno : null, recebeVendedor: paga, ofertaValor: valorParte - paga, ficamSocios: 1 - p };
}

const CAMPOS = [
  ["faturacao", "Faturação", "sem IVA, últimos 12 meses"],
  ["custos_pessoal", "Pessoal", "salários, Segurança Social, comissões"],
  ["custos_espaco", "Espaço", "renda, água, luz, condomínio"],
  ["custos_mercadoria", "Mercadoria", "produtos e materiais comprados"],
  ["custos_outros", "Outros custos", "contabilidade, software, publicidade, seguros"],
  ["amortizacoes", "Amortizações", "desgaste de equipamentos e obras"],
  ["divida", "Dívida financeira", "empréstimos e leasings por pagar"],
  ["caixa", "Dinheiro disponível", "caixa e contas bancárias"],
];
const TIPOS = { barbearia: "Barbearia", produtos: "Produtos", academia: "Formação", tech: "Equipamentos", outra: "Outra" };

export function criarAvaliacao(ctx) {
  const { S, api, esc, I, toast, falha, render, agendarRender } = ctx;
  const A = (S.aval = { estado: null, lista: [], aberta: null, rasc: {}, saft: undefined, fin: undefined, sim: { modo: "cessao", pct: 3, desconto: 0, payout: 50 }, raw: {}, aGuardar: false, nova: false });
  // o texto escrito em cada caixa fica tal como está (vírgulas, espaços) até se mudar de empresa ou guardar
  const val = (id, v) => esc(id in A.raw ? A.raw[id] : mostrarNum(v));
  const visivel = () => eGestor(S.eu);

  async function carregar(forcar) {
    if (A.estado === "a-carregar" || (A.estado === "pronto" && !forcar)) return;
    A.estado = "a-carregar";
    try {
      A.lista = await api.aval.carregar();
      if (!A.aberta || !A.lista.some((e) => e.id === A.aberta)) A.aberta = (A.lista.find((e) => n(e.faturacao) > 0) || A.lista[0])?.id || null;
      A.estado = "pronto";
      if (A.saft === undefined) api.aval.vendasSaft().then((v) => { A.saft = v; render(); }).catch(() => { A.saft = null; });
      if (A.fin === undefined && ctx.financeiro) { A.fin = null; ctx.financeiro().then((f) => { A.fin = f; render(); }).catch(() => { A.fin = null; }); }
    } catch (e) { A.estado = /aval_empresas|PGRST205|does not exist/i.test(String(e?.message)) ? "falta" : "erro"; A.erro = e.message; }
    render();
  }
  const atual = (e) => ({ ...e, ...(A.rasc[e.id] || {}) });
  // números do Financeiro (Resultados) para esta empresa: a área (Produtos, Academia, 26 Tech) ou a loja
  const AREA = { produtos: "produtos", academia: "academia", tech: "tech" };
  const semAcento = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/^barbearia\s+/, "").trim();
  function doFinanceiro(e) {
    const f = A.fin; if (!f) return null;
    if (AREA[e.tipo]) return { x: f.areas[AREA[e.tipo]], loja: false };
    if (e.tipo !== "barbearia") return null;
    const k = Object.keys(f.lojas).find((l) => semAcento(l) === semAcento(e.nome));
    return k ? { x: f.lojas[k], loja: true, nome: k } : null;
  }
  // com menos de 12 meses de dados, os valores passam a um ano (média mensal × 12)
  function camposFin(d) {
    const x = d.x, k = A.fin && A.fin.n < 12 ? 12 / A.fin.n : 1, r = (v) => Math.round(v * k);
    return { faturacao: r(x.vendas + x.autoconsumo), custos_pessoal: r(x.barbeiros + x.responsaveis + x.pessoal), custos_mercadoria: r(x.mercadorias),
      custos_espaco: d.loja ? r(x.fse) : 0, custos_outros: r((d.loja ? 0 : x.fse) + x.comuns + x.gerais) };
  }
  const mesAno = (m) => m.slice(5) + "/" + m.slice(0, 4);

  function vista() {
    if (!visivel()) return '<div class="vazio"><h3>Só a direção</h3></div>';
    let h = '<div class="cab"><div><div class="eyebrow neutro">Direção</div><h1>Avaliação das empresas</h1><p class="sub-cab">Quanto vale cada empresa do grupo e o que acontece se vender ou der uma parte a alguém. Só a direção vê esta página.</p></div></div>';
    if (!A.estado) carregar();
    if (!A.estado || A.estado === "a-carregar") return h + '<div class="esqueleto"><i style="width:60%"></i><i style="width:40%"></i></div>';
    if (A.estado === "falta") return h + '<div class="vazio"><h3>Falta instalar a avaliação</h3><p>No Supabase, corre <b>supabase/38-avaliacao-chamadas.sql</b>.</p></div>';
    if (A.estado === "erro") return h + '<div class="aviso erro">Não foi possível carregar: ' + esc(A.erro || "") + "</div>";

    // empresas
    h += '<div class="av-lista" role="list">' + A.lista.map((e0) => {
      const e = atual(e0), c = calcular(e);
      return '<button class="av-emp' + (e.id === A.aberta ? " on" : "") + '" role="listitem" data-acao="av-abrir" data-id="' + e.id + '"><span class="av-tipo">' + esc(TIPOS[e.tipo] || "") + "</span><b>" + esc(e.nome) + "</b>" +
        (c.quotas != null ? '<span class="av-v">' + eur(c.quotas) + "</span><small>valor das quotas</small>" : c.preenchido ? '<span class="av-v muted">Falta o múltiplo</span><small>ou o resultado é negativo</small>' : '<span class="av-v muted">Por preencher</span><small>números dos últimos 12 meses</small>') + "</button>";
    }).join("") + (A.nova
      ? '<form class="av-emp av-nova" id="av-nova"><label class="sr" for="av-nova-nome">Nome da empresa</label><input id="av-nova-nome" class="inp" placeholder="Nome da empresa" maxlength="60" required><select id="av-nova-tipo" class="inp">' + Object.entries(TIPOS).map(([k, v]) => '<option value="' + k + '"' + (k === "outra" ? " selected" : "") + ">" + v + "</option>").join("") + '</select><div class="acts"><button class="btn pri" type="submit">Acrescentar</button><button class="btn sec" type="button" data-acao="av-nova-nao">Cancelar</button></div></form>'
      : '<button class="av-emp av-mais" data-acao="av-nova">' + I.plus + "<b>Outra empresa</b><small>por exemplo, a holding do grupo</small></button>") + "</div>";

    const e0 = A.lista.find((x) => x.id === A.aberta);
    if (!e0) return h;
    const e = atual(e0), c = calcular(e), sujo = !!A.rasc[e.id];
    // números
    h += '<div class="av-grelha"><section class="cartao-sec av-num"><h3>' + esc(e.nome) + ' <span class="muted av-h-sub">números dos últimos 12 meses</span></h3>';
    const fin = doFinanceiro(e);
    if (fin && (fin.x.vendas || fin.x.autoconsumo)) {
      const cf = camposFin(fin), g = cf.custos_pessoal + cf.custos_mercadoria + cf.custos_espaco + cf.custos_outros;
      h += '<p class="av-dica">No Financeiro (Resultados, ' + mesAno(A.fin.de) + " a " + mesAno(A.fin.ate) + (A.fin.n < 12 ? ", só " + A.fin.n + " meses, passados a um ano" : "") + "): vendas de <b>" + eur(cf.faturacao) + "</b> e gastos de <b>" + eur(g) +
        "</b>, já com a parte dos custos gerais pela regra do Financeiro. " + '<button class="link" data-acao="av-usar-fin">Preencher com estes números</button></p>';
    } else if (A.saft && (e.tipo === "produtos" || e.tipo === "tech")) {
      const v = e.tipo === "tech" ? A.saft.tech : A.saft.produtos;
      h += '<p class="av-dica">No SAF-T importado (' + esc(A.saft.de.split("-").reverse().join("/")) + " a " + esc(A.saft.ate.split("-").reverse().join("/")) + "), as vendas " + (e.tipo === "tech" ? "da linha 26 Tech" : "sem a linha 26 Tech") + " somam <b>" + eur(v) + '</b> sem IVA. <button class="link" data-acao="av-usar-saft" data-v="' + n(v) + '">Usar como faturação</button></p>';
    }
    h += '<div class="av-campos">' + CAMPOS.map(([k, r, ajuda]) =>
      '<label class="av-campo" for="av-' + k + '"><span>' + r + "<small>" + ajuda + '</small></span><span class="av-inp"><input id="av-' + k + '" class="inp" inputmode="decimal" data-av="' + k + '" value="' + val("av-" + k, e[k]) + '" placeholder="0"><i>€</i></span></label>').join("") +
      '<label class="av-campo av-mult" for="av-multiplo"><span>Múltiplo<small>quantas vezes o resultado anual vale a empresa: decisão da direção</small></span><span class="av-inp"><input id="av-multiplo" class="inp" inputmode="decimal" data-av="multiplo" value="' + val("av-multiplo", e.multiplo) + '" placeholder="ex.: 3"><i>×</i></span></label></div>' +
      '<label class="av-notas" for="av-notas">Notas<textarea id="av-notas" class="inp" data-av="notas" rows="2" placeholder="De onde vêm estes números (balancete de outubro, contabilista…)">' + esc(e.notas || "") + "</textarea></label>" +
      '<div class="acts"><button class="btn pri" data-acao="av-guardar"' + (!sujo || A.aGuardar ? " disabled" : "") + ">" + (A.aGuardar ? "A guardar…" : sujo ? "Guardar" : "Guardado") + "</button>" +
      (sujo ? '<button class="btn sec" data-acao="av-desfazer">Desfazer</button>' : "") +
      (e.tipo === "outra" ? '<button class="btn perigo-sec" data-acao="av-apagar">Apagar empresa</button>' : "") + "</div></section>";

    // resultado
    const linha = (r, v, cls = "") => '<div class="av-l ' + cls + '"><span>' + r + "</span><b>" + v + "</b></div>";
    h += '<section class="cartao-sec av-res"><h3>Quanto vale</h3>';
    if (!c.preenchido) h += '<p class="muted">Preenche a faturação e os custos para ver o valor.</p>';
    else {
      h += linha("Faturação", eur(c.fat)) + linha("Custos (sem amortizações)", "− " + eur(c.custos)) +
        linha("Resultado antes de amortizações (EBITDA)", eur(c.ebitda) + (c.margem != null ? ' <small class="muted">' + pct(c.margem) + " da faturação</small>" : ""), "forte") +
        linha("Lucro antes de impostos", eur(c.rai)) + linha("IRC estimado (" + IRC.ano + ")", "− " + eur(c.irc)) + linha("Lucro depois de impostos", eur(c.liquido), "forte");
      if (c.ebitda <= 0) h += '<div class="aviso">Com o resultado negativo, o método do múltiplo não dá valor. Neste caso, a empresa vale sobretudo pelo que tem (equipamentos, clientes, marca), e isso tem de ser avaliado à parte.</div>';
      else if (!c.mult) h += '<div class="aviso">Escolhe o múltiplo para calcular o valor. A tabela abaixo mostra o valor com vários múltiplos, para ajudar a decidir.</div>';
      else h += '<div class="av-total"><div><span>Valor da empresa</span><b>' + eur(c.ev) + "</b><small>EBITDA × " + mostrarNum(c.mult) + '</small></div><div><span>Valor das quotas</span><b>' + eur(c.quotas) + "</b><small>menos a dívida, mais o dinheiro disponível</small></div></div>";
      if (c.ebitda > 0) {
        const ms = [2, 3, 4, 5, 6];
        h += '<div class="av-sens"><table class="crm-tabela"><caption class="sr">Valor das quotas com vários múltiplos</caption><thead><tr><th>Múltiplo</th>' + ms.map((m) => '<th class="n">' + m + "×</th>").join("") + "</tr></thead><tbody><tr><td>Valor das quotas</td>" +
          ms.map((m) => '<td class="n' + (Math.abs(m - c.mult) < 0.01 ? " on" : "") + '">' + eur(c.ebitda * m - n(e.divida) + n(e.caixa)) + "</td>").join("") + "</tr></tbody></table></div>";
      }
    }
    h += "</section></div>";

    // simulador
    const s = A.sim, r = simular(c, s);
    h += '<section class="cartao-sec av-sim"><h3>Simular a entrada de alguém</h3>' +
      '<div class="seg" role="group" aria-label="Forma de entrada"><button data-acao="av-modo" data-modo="cessao" aria-pressed="' + (s.modo === "cessao") + '">Comprar parte de uma quota</button><button data-acao="av-modo" data-modo="aumento" aria-pressed="' + (s.modo === "aumento") + '">Pôr dinheiro novo na empresa</button></div>' +
      '<p class="muted av-expl">' + (s.modo === "cessao"
        ? "Um sócio atual vende (ou oferece) parte da sua quota. O dinheiro vai para esse sócio; a empresa não recebe nada. É o caso típico de dar uma parte a um gerente ou barbeiro."
        : "A pessoa põe dinheiro na empresa em troca de uma parte (aumento de capital). O dinheiro fica na empresa para investir; os sócios atuais ficam com uma percentagem menor. É o caso típico de um investidor.") + "</p>" +
      '<div class="av-sim-in">' +
      '<label for="av-s-pct">Parte<span class="av-inp"><input id="av-s-pct" class="inp" inputmode="decimal" data-sim="pct" value="' + val("av-s-pct", s.pct) + '"><i>%</i></span></label>' +
      (s.modo === "cessao" ? '<label for="av-s-desc">Desconto no preço<span class="av-inp"><input id="av-s-desc" class="inp" inputmode="decimal" data-sim="desconto" value="' + val("av-s-desc", s.desconto) + '"><i>%</i></span><small>100% = oferecida</small></label>' : "") +
      '<label for="av-s-pay">Lucro distribuído por ano<span class="av-inp"><input id="av-s-pay" class="inp" inputmode="decimal" data-sim="payout" value="' + val("av-s-pay", s.payout) + '"><i>%</i></span><small>parte do lucro paga aos sócios</small></label></div>';
    if (!r) h += '<p class="muted">' + (c.quotas == null ? "Para simular, a empresa precisa de ter valor: preenche os números e o múltiplo." : "Escolhe a parte (em %).") + "</p>";
    else {
      const card = (r1, v, nota) => '<div class="dado"><span>' + r1 + "</span><b>" + v + "</b>" + (nota ? "<small>" + nota + "</small>" : "") + "</div>";
      h += '<div class="dados av-sim-out">' + (s.modo === "cessao"
        ? card("Valor da parte", eur(r.valorParte), pct(r.p) + " de " + eur(c.quotas)) + card("Paga", eur(r.paga), r.ofertaValor > 0.5 ? "oferta de " + eur(r.ofertaValor) : "") +
          card("Recebe por ano", eur(r.divAno), "em lucros distribuídos, antes do IRS dele") + card("Recupera em", r.anos == null ? (r.paga ? "—" : "logo") : r.anos.toLocaleString("pt-PT", { maximumFractionDigits: 1 }) + " anos", r.anos == null && r.paga ? "sem lucro distribuído" : "")
        : card("Investe", eur(r.paga), "para ficar com " + pct(r.p)) + card("A empresa passa a valer", eur(r.depois), "antes " + eur(c.quotas)) +
          card("Recebe por ano", eur(r.divAno), "em lucros distribuídos, antes do IRS dele") + card("Recupera em", r.anos == null ? "—" : r.anos.toLocaleString("pt-PT", { maximumFractionDigits: 1 }) + " anos", "")) + "</div>";
      h += '<ul class="av-conta">' + (s.modo === "cessao"
        ? "<li>O sócio que vende recebe <b>" + eur(r.recebeVendedor) + "</b> e os sócios atuais ficam com <b>" + pct(r.ficamSocios) + "</b>.</li><li>A empresa não muda de valor: só muda quem é dono de quê.</li>" +
          (r.ofertaValor > 0.5 ? "<li>Dar uma parte com desconto pode ter impostos para quem recebe (é um rendimento). Confirmar com o contabilista.</li>" : "")
        : "<li>Entram <b>" + eur(r.entraEmpresa) + "</b> na empresa.</li><li>Os sócios atuais passam a ter <b>" + pct(r.ficamSocios) + "</b>, que continua a valer <b>" + eur(r.valorSocios) + "</b>: a percentagem baixa, mas o valor da parte deles mantém-se.</li>") +
        "<li>O lucro por ano é o de hoje. Se a empresa crescer, a parte vale mais e o retorno chega mais depressa.</li></ul>";
    }
    h += '<p class="nota-tab">Estimativa para ajudar a decidir. O IRC usa as taxas de ' + IRC.ano + " para PME (15% até 50 000 € e 19% acima), sem derrama nem tributações autónomas. Antes de um negócio real, a cessão de quotas ou o aumento de capital devem ser validados pelo contabilista e por um advogado.</p></section>";
    return h;
  }

  // só as caixas da empresa; as do simulador ficam
  const limparRaw = () => { for (const k of Object.keys(A.raw)) if (!k.startsWith("av-s-")) delete A.raw[k]; };
  function lerCampo(el) {
    const k = el.dataset.av, e = A.lista.find((x) => x.id === A.aberta); if (!e) return;
    const r = (A.rasc[e.id] = A.rasc[e.id] || {});
    r[k] = k === "notas" ? el.value : lerNum(el.value);
  }
  function escrever(ev) {
    const el = ev.target;
    if (el.dataset?.av) { if (el.dataset.av !== "notas") A.raw[el.id] = el.value; lerCampo(el); agendarRender(); return true; }
    if (el.dataset?.sim) { A.raw[el.id] = el.value; A.sim[el.dataset.sim] = lerNum(el.value) ?? 0; agendarRender(); return true; }
    return false;
  }
  async function guardar() {
    const id = A.aberta, r = A.rasc[id]; if (!r) return;
    A.aGuardar = true; render();
    try {
      const novo = await api.aval.guardar(id, r);
      A.lista = A.lista.map((e) => (e.id === id ? novo : e)); delete A.rasc[id]; limparRaw(); toast("Números guardados");
    } catch (e) { falha(e); }
    A.aGuardar = false; render();
  }
  function clique(acao, el) {
    switch (acao) {
      case "av-abrir": A.aberta = el.dataset.id; limparRaw(); render(); return true;
      case "av-guardar": guardar(); return true;
      case "av-desfazer": delete A.rasc[A.aberta]; limparRaw(); render(); return true;
      case "av-modo": A.sim.modo = el.dataset.modo; render(); return true;
      case "av-usar-fin": {
        const e = A.lista.find((x) => x.id === A.aberta), d = e && doFinanceiro(atual(e)); if (!d) return true;
        A.rasc[A.aberta] = { ...(A.rasc[A.aberta] || {}), ...camposFin(d) }; limparRaw(); render(); toast("Números do Financeiro preenchidos. Confirma e guarda."); return true;
      }
      case "av-usar-saft": { const r = (A.rasc[A.aberta] = A.rasc[A.aberta] || {}); r.faturacao = Math.round(n(el.dataset.v)); delete A.raw["av-faturacao"]; render(); return true; }
      case "av-nova": A.nova = true; render(); setTimeout(() => document.getElementById("av-nova-nome")?.focus(), 30); return true;
      case "av-nova-nao": A.nova = false; render(); return true;
      case "av-apagar": {
        const e = A.lista.find((x) => x.id === A.aberta); if (!e) return true;
        if (!el.dataset.certeza) { el.dataset.certeza = "1"; el.textContent = "Carrega outra vez para apagar"; return true; }
        api.aval.apagar(e.id).then(() => { A.lista = A.lista.filter((x) => x.id !== e.id); A.aberta = A.lista[0]?.id || null; toast("Empresa apagada"); render(); }).catch(falha);
        return true;
      }
    }
    return false;
  }
  async function submeter(f) {
    if (f.id !== "av-nova") return false;
    const nome = document.getElementById("av-nova-nome").value.trim(), tipo = document.getElementById("av-nova-tipo").value;
    if (!nome) return true;
    try { const e = await api.aval.criar(nome, tipo); A.lista.push(e); A.aberta = e.id; A.nova = false; render(); } catch (e) { falha(e); }
    return true;
  }
  function reiniciar() { Object.assign(A, { estado: null, lista: [], aberta: null, rasc: {}, raw: {}, saft: undefined, fin: undefined, aGuardar: false, nova: false }); }
  return { vista, visivel, clique, escrever, submeter, reiniciar, carregar };
}
