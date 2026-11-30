// Central 26 — Simulador de financiamento 26 Tech (Comercial → Simulador 26 Tech).
// Mostra à clínica quanto paga por mês por um equipamento e quantos tratamentos por mês pagam essa prestação.
// A taxa de juro é a da entidade financeira (não é inventada aqui): sem taxa, a conta é feita sem juros e o ecrã diz isso.
const n = (v) => Number(v) || 0;
const eur = (v) => n(v).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
const eur0 = (v) => Math.round(n(v)).toLocaleString("pt-PT") + " €";
const lerNum = (t) => { const s = String(t ?? "").replace(/\s|€|%/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); if (s === "") return null; const x = Number(s); return Number.isFinite(x) ? x : null; };
const PRAZOS = [12, 24, 36, 48, 60];

// prestação mensal (sistema francês): P × i / (1 − (1 + i)^−n); sem juros, P / n
export function prestacao(capital, taxaAnual, meses) {
  const i = n(taxaAnual) / 100 / 12;
  if (!(capital > 0) || !(meses > 0)) return 0;
  return i > 0 ? (capital * i) / (1 - Math.pow(1 + i, -meses)) : capital / meses;
}
export function simularCredito(d) {
  const capital = Math.max(0, n(d.preco) - n(d.entrada)), p = prestacao(capital, d.taxa, n(d.meses));
  const margemTrat = n(d.precoTrat) - n(d.custoTrat), lucroMes = margemTrat * n(d.tratamentos) - p;
  return {
    capital, prestacao: p, totalPago: p * n(d.meses) + n(d.entrada), juros: p * n(d.meses) - capital, margemTrat,
    tratParaPagar: margemTrat > 0 ? Math.ceil(p / margemTrat) : null, lucroMes,
    lucroPrazo: lucroMes * n(d.meses) - n(d.entrada),
    mesesEntrada: n(d.entrada) > 0 && lucroMes > 0 ? Math.ceil(n(d.entrada) / lucroMes) : null,
  };
}

export function criarCredito(ctx) {
  const { S, esc, toast } = ctx;
  const K = (S.credito = { equipamento: "", preco: null, entrada: null, meses: 36, taxa: null, precoTrat: null, custoTrat: null, tratamentos: null, raw: {} });
  const val = (id, v) => esc(id in K.raw ? K.raw[id] : v == null ? "" : String(v).replace(".", ","));
  const campo = (id, chave, rot, ajuda, uni, ph = "") =>
    '<label class="cr-campo" for="' + id + '"><span>' + rot + (ajuda ? "<small>" + ajuda + "</small>" : "") + '</span><span class="av-inp"><input id="' + id + '" class="inp" inputmode="decimal" data-cr="' + chave + '" value="' + val(id, K[chave]) + '" placeholder="' + esc(ph) + '"><i>' + uni + "</i></span></label>";

  function vista() {
    const r = simularCredito(K), pronto = n(K.preco) > 0;
    let h = '<div class="cr-intro"><p>Para mostrar a uma clínica quanto custa por mês um equipamento da 26 Tech e quantos tratamentos por mês o pagam. As condições finais são sempre as da entidade financeira.</p></div>';
    h += '<div class="cr-grelha"><section class="cartao-sec"><h3>Equipamento e financiamento</h3>' +
      '<label class="cr-campo cr-nome" for="cr-eq"><span>Equipamento</span><input id="cr-eq" class="inp cr-txt" data-cr="equipamento" value="' + esc(K.equipamento) + '" placeholder="Ex.: laser de díodo" maxlength="80"></label>' +
      '<div class="cr-campos">' + campo("cr-preco", "preco", "Preço", "sem IVA", "€") + campo("cr-entrada", "entrada", "Entrada", "paga no início", "€", "0") +
      '<label class="cr-campo" for="cr-meses"><span>Prazo</span><select id="cr-meses" class="sel" data-cr="meses">' + PRAZOS.map((m) => '<option value="' + m + '"' + (m === n(K.meses) ? " selected" : "") + ">" + m + " meses</option>").join("") + "</select></label>" +
      campo("cr-taxa", "taxa", "Taxa de juro anual (TAN)", "a da entidade financeira", "%", "0") + "</div>" +
      (n(K.taxa) ? "" : '<p class="cr-nota">Sem taxa, a conta é feita sem juros. Pede a taxa à entidade financeira para ver a prestação real.</p>') + "</section>";
    h += '<section class="cartao-sec"><h3>Os números da clínica</h3><div class="cr-campos">' +
      campo("cr-ptrat", "precoTrat", "Preço por tratamento", "o que a clínica cobra", "€") + campo("cr-ctrat", "custoTrat", "Custo por tratamento", "consumíveis, energia", "€", "0") +
      campo("cr-ntrat", "tratamentos", "Tratamentos por mês", "o que a clínica espera fazer", "", "ex.: 20") + "</div>" +
      '<p class="cr-nota">Estes números são da clínica: pergunta-lhos na conversa.</p></section></div>';

    if (!pronto) return h + '<p class="muted">Escreve o preço do equipamento para ver a simulação.</p>';
    const card = (rot, v, nota, cls = "") => '<div class="dado ' + cls + '"><span>' + rot + "</span><b>" + v + "</b>" + (nota ? "<small>" + nota + "</small>" : "") + "</div>";
    h += '<section class="cartao-sec cr-res"><h3>Simulação' + (K.equipamento ? " · " + esc(K.equipamento) : "") + "</h3>" +
      '<div class="dados">' + card("Prestação mensal", eur(r.prestacao), K.meses + " meses" + (n(K.taxa) ? " · TAN " + String(K.taxa).replace(".", ",") + "%" : " · sem juros")) +
      card("Total pago", eur0(r.totalPago), n(K.taxa) ? "dos quais " + eur0(r.juros) + " de juros" : "") +
      (r.tratParaPagar != null ? card("Tratamentos que pagam a prestação", r.tratParaPagar + " por mês", "a " + eur(r.margemTrat) + " de margem cada") : "") +
      (n(K.tratamentos) && r.margemTrat > 0 ? card("Fica à clínica por mês", eur0(r.lucroMes), "com " + n(K.tratamentos) + " tratamentos, já depois da prestação", r.lucroMes < 0 ? "neg" : "") : "") + "</div>";
    if (n(K.tratamentos) && r.margemTrat > 0) {
      h += '<ul class="av-conta">' +
        "<li>Ao fim de " + K.meses + " meses, o equipamento deixa à clínica <b>" + eur0(r.lucroPrazo) + "</b>" + (n(K.entrada) ? ", já descontada a entrada" : "") + ", e continua a trabalhar depois de pago.</li>" +
        (r.mesesEntrada ? "<li>A entrada recupera-se em <b>" + r.mesesEntrada + (r.mesesEntrada === 1 ? " mês" : " meses") + "</b>.</li>" : "") +
        (r.lucroMes < 0 ? "<li>Com estes números a prestação é maior do que o que o equipamento rende: experimenta um prazo maior ou mais tratamentos por mês.</li>" : "") + "</ul>";
    }
    h += '<div class="acts"><button class="btn pri" data-acao="cr-copiar">Copiar resumo para enviar</button><button class="btn sec" data-acao="cr-limpar">Limpar</button></div>' +
      '<p class="nota-tab">Simulação indicativa. Não inclui IVA, seguros nem comissões da entidade financeira; as condições finais são as da proposta de financiamento.</p></section>';
    return h;
  }

  function resumo() {
    const r = simularCredito(K);
    const l = ["Simulação de financiamento" + (K.equipamento ? " · " + K.equipamento : ""), "",
      "Preço do equipamento: " + eur(K.preco) + " (sem IVA)" + (n(K.entrada) ? " · entrada de " + eur(K.entrada) : ""),
      "Prestação: " + eur(r.prestacao) + " por mês durante " + K.meses + " meses" + (n(K.taxa) ? " (TAN " + String(K.taxa).replace(".", ",") + "%)" : " (sem juros)")];
    if (r.tratParaPagar != null) l.push(r.tratParaPagar + " tratamentos por mês pagam a prestação.");
    if (n(K.tratamentos) && r.margemTrat > 0) l.push("Com " + n(K.tratamentos) + " tratamentos por mês, ficam " + eur0(r.lucroMes) + " por mês para a clínica, já depois da prestação.");
    l.push("", "Simulação indicativa: as condições finais são as da entidade financeira.");
    return l.join("\n");
  }

  function escrever(e) {
    const t = e.target, k = t.dataset?.cr; if (!k || t.tagName === "SELECT") return false;
    if (k === "equipamento") K.equipamento = t.value.slice(0, 80);
    else { K.raw[t.id] = t.value; K[k] = lerNum(t.value); }
    ctx.agendarRender(); return true;
  }
  function mudar(e) {
    if (e.target.id !== "cr-meses") return false;
    K.meses = n(e.target.value) || 36; ctx.render(); return true;
  }
  function clique(acao) {
    if (acao === "cr-copiar") {
      const txt = resumo();
      (navigator.clipboard?.writeText(txt) || Promise.reject()).then(() => toast("Resumo copiado: cola-o no WhatsApp ou no email")).catch(() => toast("Não foi possível copiar. Seleciona o texto à mão.", true));
      return true;
    }
    if (acao === "cr-limpar") { Object.assign(K, { equipamento: "", preco: null, entrada: null, meses: 36, taxa: null, precoTrat: null, custoTrat: null, tratamentos: null, raw: {} }); ctx.render(); return true; }
    return false;
  }
  return { vista, escrever, mudar, clique };
}
