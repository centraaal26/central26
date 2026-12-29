// Central 26 — «De onde vem?» (v1.71): explica de onde vem cada número, mostra os registos que o compõem e liga ao glossário.
// Cada módulo regista, ao desenhar, uma função que devolve os dados do número (valor, período, registos); o botão «i» abre o painel.

// Glossário: termos curtos, em português simples
export const GLOSSARIO = {
  faturacao: ["Faturação", "O valor das faturas emitidas num período, quer o cliente já tenha pago quer não. Não é o mesmo que o dinheiro recebido."],
  recebido: ["Recebido", "O dinheiro que entrou de facto (numerário, Multibanco, transferência). Pode ser diferente da faturação do mesmo mês."],
  "sem-iva": ["Sem IVA", "O valor antes do IVA. As vendas e as despesas aparecem sem IVA porque o IVA não é da empresa: o que se cobra aos clientes entrega-se ao Estado, e o que se paga nas faturas dos fornecedores desconta-se."],
  iva: ["IVA", "Imposto sobre o valor acrescentado (23 % na maior parte dos produtos e serviços). A empresa cobra-o nas vendas, desconta o que pagou nas compras e entrega a diferença ao Estado."],
  nc: ["Nota de crédito", "Documento que anula, no todo ou em parte, uma fatura já emitida: devoluções, enganos ou descontos dados depois da venda. Desconta nas vendas do mês em que é emitida."],
  saft: ["SAF-T", "Ficheiro que o MultiXop exporta com todas as faturas e notas de crédito de um período. É daqui que vêm as vendas de produtos e da 26 Tech."],
  multixop: ["MultiXop", "O programa de faturação da TwentySix e da 26 Tech. Cada fatura emitida lá entra na Central quando se importa o SAF-T no Comercial."],
  folha: ["Folha mensal", "O Excel de gestão da Ondina & Maia, Lda. de cada mês («Ondina & Maia - MÊS AA.xlsx»), com as vendas de cada barbearia, o quadro dos barbeiros e os custos. Importa-se em Financeiro → Importar. É um registo interno: não é o mesmo que as contas oficiais."],
  contas: ["Contas oficiais (IES)", "As contas anuais que a contabilidade entrega e que ficam públicas (por exemplo, nos relatórios da Informa D&B). Vêm da faturação declarada, não das folhas mensais, por isso os números podem ser diferentes dos da Central."],
  booknetic: ["Booknetic", "O sistema de marcações do site da barbearia. As estatísticas das marcações vêm de uma exportação do Booknetic importada na Central."],
  media: ["Média por mês", "A soma dos meses dividida pelo número de meses. Só entram os meses com dados fiáveis, por isso o número de meses aparece sempre ao lado."],
  mediana: ["Mediana", "O valor do meio: metade fica abaixo e metade acima. Ao contrário da média, uma encomenda muito grande não a puxa para cima."],
  margem: ["Margem bruta", "Vendas menos o custo dos produtos vendidos. Ainda não desconta rendas, pessoal nem outras despesas."],
  "margem-pct": ["Margem (%)", "A margem dividida pelas vendas. 40 % quer dizer que de cada 100 € vendidos ficam 40 € depois de pagar o produto."],
  custo: ["Custo do produto", "Quanto a empresa paga por cada unidade, sem IVA. Escreve-se à mão em Comercial → Análise → Margens e só a direção o pode mudar."],
  "custos-fixos": ["Custos fixos", "Custos que não mudam com o que se vende: renda, luz, água, comunicações. Pagam-se mesmo num mês fraco."],
  partilhadas: ["Despesas partilhadas", "Custos que servem várias áreas e não uma loja só: contabilidade, software, viaturas, publicidade geral."],
  imputacao: ["Custos gerais imputados", "As despesas partilhadas divididas pelas áreas (barbearias, produtos, Academia, 26 Tech) segundo a regra escolhida em Resultados: pela faturação de cada área ou por percentagens fixas."],
  autoconsumo: ["Produtos gastos nas barbearias", "Produtos da TwentySix usados nos serviços das barbearias. Conta como venda dos Produtos e como custo das barbearias, por isso no total do grupo anula-se."],
  rendimentos: ["Rendimentos", "Tudo o que a empresa faturou no período: barbearias, produtos, Academia e 26 Tech."],
  gastos: ["Gastos", "Tudo o que a empresa gastou no período: barbeiros, pessoal, rendas, fornecedores e restantes despesas, sem IVA."],
  resultado: ["Resultado", "Rendimentos menos gastos. Positivo é lucro, negativo é prejuízo."],
  irc: ["IRC", "O imposto sobre o lucro das empresas. O resultado líquido é o que fica depois de o pagar."],
  comissao: ["Comissão", "A parte do valor dos serviços que fica para o barbeiro. O resto fica para a empresa e paga a loja, os produtos e as despesas."],
  copia: ["Custos copiados", "Quando os custos de um mês são iguais, ao cêntimo, aos de outro mês, a folha foi copiada e não foi atualizada. Esses meses ficam fora das médias até chegar a folha certa."],
  oferta: ["Oferta", "Linha de fatura com preço zero: produto dado ao cliente. Não entra nas vendas, mas custa dinheiro."],
  ativo: ["Cliente ativo", "Na barbearia: veio pelo menos uma vez nos últimos 90 dias."],
  habitual: ["Cliente habitual", "Na barbearia: veio 3 ou mais vezes no último ano."],
  simulacao: ["Simulação", "Conta feita com valores hipotéticos para ver o efeito de uma decisão. Não muda nenhum preço nem nenhum dado real."],
  equilibrio: ["Ponto de equilíbrio", "Até onde se pode perder (ou quanto é preciso ganhar) para a empresa ficar a ganhar o mesmo que hoje."],
};

// Fontes: de onde vêm os dados
const F_FOLHA = "Folhas mensais da Ondina & Maia, importadas em Financeiro → Importar.";
const F_SAFT = "Faturas do MultiXop (ficheiro SAF-T), importadas em Comercial → Mais → Importar.";
const F_BOOK = "Exportação de marcações do Booknetic, importada em Lojas → Marcações.";

// Cada número: título, fonte, conta e termos do glossário
export const ORIGENS = {
  "fin-fat": ["Faturação das barbearias", F_FOLHA + " De cada folha lê-se a coluna «Total vendas» de cada barbearia.", "Soma do «Total vendas» de todas as barbearias em cada mês e média dos meses que o têm. A 26 Academy, a Hairshop e a 26 Tech não entram. Não é o mesmo número que as vendas das contas oficiais.", ["folha", "contas", "media"]],
  "fin-venc": ["Pagamentos aos barbeiros", F_FOLHA + " Lê-se a coluna dos vencimentos de cada barbearia.", "Soma do que se pagou aos barbeiros em cada mês e média dos meses em que a folha traz esse valor.", ["comissao", "media", "folha"]],
  "fin-custos": ["Custos fixos das barbearias", F_FOLHA + " Lê-se a parte dos custos de cada barbearia (renda, luz, água, comunicações…).", "Soma dos custos das barbearias em cada mês, sem IVA, e média dos meses com custos fiáveis. Os meses com custos copiados de outro mês ficam de fora.", ["custos-fixos", "sem-iva", "copia", "media"]],
  "fin-partilhadas": ["Despesas partilhadas", F_FOLHA + " Lê-se a parte das despesas comuns a todo o grupo.", "Soma das despesas partilhadas em cada mês, sem IVA, e média dos meses com custos fiáveis.", ["partilhadas", "sem-iva", "copia", "media"]],
  "res-rend": ["Rendimentos", "Barbearias: " + F_FOLHA + " Produtos e 26 Tech: " + F_SAFT + " Academia: o valor escrito em Resultados ou, se não houver, o calculado pelos preços das formações.", "Barbearias + Produtos + Academia + 26 Tech, no período escolhido. As barbearias usam o «Total vendas» das folhas, por isso este valor não é o das contas oficiais.", ["rendimentos", "folha", "contas", "saft", "sem-iva"]],
  "res-gastos": ["Gastos", F_FOLHA, "Barbeiros + responsáveis de loja + outro pessoal + custos de cada área + despesas comuns, sem IVA. Não entram o IRC nem os produtos gastos nas barbearias (movimento interno).", ["gastos", "sem-iva", "imputacao", "autoconsumo"]],
  "res-cel": ["De onde vem este valor", "Folhas mensais da Ondina & Maia (vendas das barbearias, barbeiros, despesas e pessoal) e faturas do MultiXop (produtos e 26 Tech).", "Cada linha abaixo é um movimento que entra neste valor. Quando um custo é de várias lojas ou áreas, aparece só a parte que cabe aqui e a regra usada para dividir.", ["folha", "imputacao", "comissao", "sem-iva"]],
  "res-rai": ["Resultado antes do IRC", "Rendimentos e gastos desta página.", "Rendimentos − Gastos. A margem é o resultado a dividir pelas vendas.", ["resultado", "margem-pct", "irc"]],
  "res-liq": ["Resultado líquido", "Rendimentos e gastos desta página e a rubrica IRC das folhas mensais.", "Resultado antes do IRC − IRC pago no período.", ["resultado", "irc"]],
  "bar-serv": ["Serviços", F_FOLHA + " Lê-se o quadro dos barbeiros da folha Faturação.", "Soma dos cortes, barbas e combos de todos os barbeiros no período.", ["folha"]],
  "bar-fat": ["Faturado pelos barbeiros", F_FOLHA + " Lê-se o quadro dos barbeiros da folha Faturação.", "Soma do valor total dos serviços de cada barbeiro. O valor por serviço é este total a dividir pelo número de serviços.", ["faturacao", "folha"]],
  "bar-pago": ["Pago aos barbeiros", F_FOLHA + " Lê-se o quadro dos barbeiros da folha Faturação.", "Soma do total pago a cada barbeiro: comissão e extras.", ["comissao"]],
  "bar-emp": ["Fica para a empresa", F_FOLHA + " Lê-se o quadro dos barbeiros da folha Faturação.", "Faturado − Pago aos barbeiros. Ainda falta pagar a renda e as outras despesas das lojas.", ["comissao", "custos-fixos"]],
  "sim-fat": ["Faturação das barbearias (simulada)", "Quadro dos barbeiros das folhas mensais (último mês ou média dos últimos 3, como escolhido em «Base»).", "Serviços de cada barbeiro × preços novos, menos os serviços perdidos e o desconto escrito.", ["simulacao", "faturacao"]],
  "sim-pago": ["Pago aos barbeiros (simulado)", "Quadro dos barbeiros das folhas mensais e as comissões de cada barbeiro.", "Faturação simulada de cada barbeiro × a sua comissão, com o ajuste de pontos escrito.", ["simulacao", "comissao"]],
  "sim-emp": ["Fica para a empresa (simulado)", "As duas contas anteriores.", "Faturação simulada − Pago aos barbeiros simulado. A diferença por mês compara com a base de hoje.", ["simulacao", "equilibrio"]],
  "sim-ano": ["Diferença num ano", "A conta anterior.", "Diferença por mês em «Fica para a empresa» × 12.", ["simulacao"]],
  "crm-vendas": ["Vendas", F_SAFT, "Soma das linhas de todas as faturas do período, sem IVA, menos as notas de crédito.", ["saft", "sem-iva", "nc"]],
  "crm-faturas": ["Faturas", F_SAFT, "Número de faturas diferentes no período (as notas de crédito não contam).", ["saft"]],
  "crm-compradores": ["Clientes que compraram", F_SAFT, "Número de clientes diferentes com pelo menos uma fatura no período.", ["saft"]],
  "crm-medio": ["Valor médio por fatura", F_SAFT, "Vendas sem as notas de crédito, a dividir pelo número de faturas.", ["sem-iva", "nc"]],
  "crm-devol": ["Devoluções (notas de crédito)", F_SAFT, "Soma das notas de crédito do período, sem IVA.", ["nc"]],
  "crm-ofertas": ["Ofertas", F_SAFT, "Unidades em linhas de fatura com preço zero. O valor aproximado usa o preço médio a que esse produto foi vendido no mesmo período.", ["oferta"]],
  "crm-cli": ["Clientes que já compraram", F_SAFT, "Número de clientes com pelo menos uma fatura em todas as importações feitas.", ["saft"]],
  "crm-parados": ["Sem comprar há mais de 90 dias", F_SAFT, "Clientes cuja última fatura tem mais de 90 dias, contados até à data da última fatura importada.", ["saft"]],
  "crm-mediana": ["Encomenda mediana", F_SAFT, "A mediana do valor das faturas dos últimos 90 dias (sem as de valor zero ou negativo).", ["mediana", "sem-iva"]],
  "crm-margem": ["Margem bruta", F_SAFT + " Custos: escritos em Comercial → Análise → Margens.", "Vendas dos produtos com custo − (unidades vendidas × custo por unidade). Os produtos sem custo ficam de fora.", ["margem", "margem-pct", "custo"]],
  "crm-comcusto": ["Vendas com custo conhecido", F_SAFT + " Custos: escritos em Comercial → Análise → Margens.", "Vendas dos produtos que têm custo escrito, a dividir pelas vendas totais. Quanto mais perto de 100 %, mais fiável é a margem.", ["custo"]],
  "crm-semcusto": ["Produtos sem custo", "Produtos com vendas no período que ainda não têm o custo escrito em Margens.", "Número de produtos vendidos no período sem custo escrito.", ["custo"]],
  "sp-vendas": ["Vendas por mês (simuladas)", F_SAFT, "Para cada produto: unidades por mês × preço novo, menos as unidades perdidas. As unidades por mês são as vendidas no período da base a dividir pelos meses.", ["simulacao", "sem-iva"]],
  "sp-margem": ["Margem por mês (simulada)", F_SAFT + " Custos: escritos em Comercial → Análise → Margens.", "Para cada produto com custo: unidades por mês × (preço novo − custo novo).", ["simulacao", "margem", "custo"]],
  "sp-pct": ["Margem sobre as vendas (simulada)", "As duas contas anteriores.", "Margem por mês ÷ vendas por mês dos produtos com custo.", ["margem-pct"]],
  "sp-ano": ["Diferença num ano", "A margem por mês simulada.", "Diferença por mês na margem × 12.", ["simulacao"]],
  "emp-contas": ["Contas oficiais", "Relatório do Próprio da Informa D&B, que junta as contas anuais (IES) e os registos públicos da empresa.", "Valores tal como a empresa os declarou nas contas anuais, sem IVA. A Central não os calcula: só os mostra ao lado dos seus.", ["contas", "sem-iva"]],
  "bk-marc": ["Marcações", F_BOOK, "Marcações feitas no mês escolhido (sem as canceladas). As percentagens comparam com o mês anterior e com o mesmo mês do ano anterior.", ["booknetic"]],
  "bk-canc": ["Canceladas", F_BOOK, "Marcações canceladas no mês. A percentagem é sobre todas as marcações (feitas + canceladas).", ["booknetic"]],
  "bk-cli": ["Clientes diferentes", F_BOOK, "Pessoas diferentes que marcaram no mês. «Primeira vez» são as que nunca tinham marcado antes.", ["booknetic"]],
  "bk-ativos": ["Clientes ativos", F_BOOK, "Clientes que vieram pelo menos uma vez nos 90 dias antes da exportação.", ["ativo", "booknetic"]],
  "bk-habituais": ["Clientes habituais", F_BOOK, "Clientes com 3 ou mais visitas no último ano. «Voltam a cada» é o intervalo mediano entre visitas.", ["habitual", "mediana"]],
  "bk-perdidos": ["Deixaram de vir", F_BOOK, "Clientes habituais que não vêm há 90 dias ou mais.", ["habitual"]],
  "bk-futuras": ["Marcadas nos próximos 7 dias", F_BOOK, "Marcações já feitas para os 7 dias seguintes à data da exportação.", ["booknetic"]],
};

const ICONE_I = '<svg viewBox="0 0 16 16" aria-hidden="true" width="14" height="14"><circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 7.2v4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="4.9" r="0.95" fill="currentColor"/></svg>';
const LIMITE = 80;

export function criarOrigem({ S, esc, I, renderPainel }) {
  const fontes = new Map();
  // Regista a função que dá os dados do número (chamada só quando se abre o painel) e devolve o botão «i»
  function i(k, fn, p, rotulo) {
    if (fn) fontes.set(k, fn);
    const o = ORIGENS[k]; if (!o) return "";
    return '<button type="button" class="orig" data-acao="origem" data-k="' + k + '"' + (p != null ? ' data-p="' + esc(p) + '"' : "") + ' aria-label="De onde vem: ' + esc(rotulo || o[0]) + '" title="De onde vem?">' + ICONE_I + "</button>";
  }
  // um valor que se pode tocar para ver de onde vem (ex.: uma célula de tabela)
  function valor(k, p, texto, rotulo) {
    return '<button type="button" class="org-val" data-acao="origem" data-k="' + k + '" data-p="' + esc(p) + '" aria-label="' + esc(rotulo || "De onde vem") + '" title="Ver de onde vem">' + esc(texto) + "</button>";
  }
  function registar(k, fn) { fontes.set(k, fn); }
  function abrir(k, p) {
    let d = {};
    try { d = fontes.get(k)?.(p) || {}; } catch (e) { console.error(e); d = {}; }
    S.aberto = { tipo: "origem", k, d, todos: false, todosG: {} };
    renderPainel(true);
  }
  function tabela(reg, todos) {
    const ls = todos ? reg.linhas : reg.linhas.slice(0, LIMITE);
    const th = reg.colunas.map(([t, n]) => "<th" + (n ? ' class="n"' : "") + ">" + esc(t) + "</th>").join("");
    const td = (l) => "<tr>" + l.map((c, j) => "<td" + (reg.colunas[j]?.[1] ? ' class="n"' : "") + ">" + esc(c ?? "—") + "</td>").join("") + "</tr>";
    return '<div class="tabela-scroll org-reg"><table class="crm-tabela fin-tab"><thead><tr>' + th + "</tr></thead><tbody>" + ls.map(td).join("") + "</tbody>" +
      (reg.total ? "<tfoot><tr>" + reg.total.map((c, j) => "<td" + (reg.colunas[j]?.[1] ? ' class="n"' : "") + "><b>" + esc(c ?? "") + "</b></td>").join("") + "</tr></tfoot>" : "") + "</table></div>" +
      (!todos && reg.linhas.length > LIMITE ? '<button class="btn sec" data-acao="org-todas">Mostrar as ' + reg.linhas.length.toLocaleString("pt-PT") + " linhas</button>" : "");
  }
  function grupos(reg, a) {
    const gs = reg.grupos.filter((g) => g.linhas.length);
    const th = reg.colunas.map(([t, n]) => "<th" + (n ? ' class="n"' : "") + ">" + esc(t) + "</th>").join("");
    const td = (l) => "<tr>" + l.map((c, j) => "<td" + (reg.colunas[j]?.[1] ? ' class="n"' : "") + ">" + esc(c ?? "—") + "</td>").join("") + "</tr>";
    return '<div class="org-grupos">' + gs.map((g, gi) => {
      const todas = a.todos || a.todosG?.[gi], ls = todas ? g.linhas : g.linhas.slice(0, LIMITE);
      return "<details class=\"org-grupo\"" + (gs.length === 1 || g.aberto ? " open" : "") + "><summary><span class=\"org-g-t\">" + esc(g.titulo) + '</span><span class="org-g-n mono">' + g.linhas.length + '</span><b class="org-g-v">' + esc(g.total) + "</b></summary>" +
        (g.nota ? '<p class="org-g-nota">' + esc(g.nota) + "</p>" : "") +
        (reg.formato === "mov" ? '<ul class="org-movs">' + ls.map(([mes, oque, origem, nota, v]) => '<li><div class="org-m1"><b>' + esc(oque) + '</b><span class="mono">' + esc(v) + '</span></div><div class="org-m2">' + esc(mes) + " · " + esc(origem) + "</div>" + (nota ? '<div class="org-m3">' + esc(nota) + "</div>" : "") + "</li>").join("") + "</ul>"
          : '<div class="tabela-scroll org-reg"><table class="crm-tabela fin-tab"><thead><tr>' + th + "</tr></thead><tbody>" + ls.map(td).join("") + "</tbody></table></div>") +
        (!todas && g.linhas.length > LIMITE ? '<button class="btn sec" data-acao="org-todas" data-g="' + gi + '">Mostrar as ' + g.linhas.length.toLocaleString("pt-PT") + " linhas</button>" : "") + "</details>";
    }).join("") + "</div>" + (reg.totalTexto ? '<p class="org-total"><span>' + esc(reg.totalTexto[0]) + "</span><b>" + esc(reg.totalTexto[1]) + "</b></p>" : "");
  }
  function painel(a) {
    const o = ORIGENS[a.k]; if (!o) return "";
    const d = a.d || {}, titulo = d.titulo || o[0], fonte = d.fonte || o[1], conta = d.contaTexto || o[2], termos = d.termos || o[3];
    let c = '<div class="p-topo"><span class="migalha">De onde vem este número?</span><button class="ib" data-acao="fechar" aria-label="Fechar">' + I.x + "</button></div>";
    c += '<div class="org-cab"><h2>' + esc(titulo) + "</h2>" + (d.valor != null ? '<b class="org-valor">' + esc(d.valor) + "</b>" : "") + (d.periodo ? '<span class="muted">' + esc(d.periodo) + "</span>" : "") + "</div>";
    c += '<section class="p-sec"><h3>De onde vem</h3><p>' + esc(fonte) + "</p>" + (d.atualizado ? '<p class="org-atual">' + esc(d.atualizado) + "</p>" : "") + "</section>";
    c += '<section class="p-sec"><h3>Como se calcula</h3><p>' + esc(conta) + "</p>" + (d.conta ? '<p class="org-conta mono">' + esc(d.conta) + "</p>" : "") + (d.nota ? '<p class="muted">' + esc(d.nota) + "</p>" : "") + "</section>";
    if (d.reg?.grupos) c += '<section class="p-sec"><h3>Os registos <span class="mono">' + d.reg.grupos.reduce((s, g) => s + g.linhas.length, 0).toLocaleString("pt-PT") + "</span></h3>" + (d.reg.intro ? "<p>" + esc(d.reg.intro) + "</p>" : "") + grupos(d.reg, a) + "</section>";
    else if (d.reg && d.reg.linhas.length) c += '<section class="p-sec"><h3>Os registos <span class="mono">' + d.reg.linhas.length.toLocaleString("pt-PT") + "</span></h3>" + (d.reg.intro ? "<p>" + esc(d.reg.intro) + "</p>" : "") + tabela(d.reg, a.todos) + "</section>";
    else if (d.reg && !d.reg.grupos) c += '<section class="p-sec"><h3>Os registos</h3><p class="muted">Não há registos neste período.</p></section>';
    if (termos?.length) c += '<section class="p-sec"><h3>Palavras usadas</h3><div class="org-termos">' + termos.filter((t) => GLOSSARIO[t]).map((t) => '<details><summary>' + esc(GLOSSARIO[t][0]) + "</summary><p>" + esc(GLOSSARIO[t][1]) + "</p></details>").join("") +
      '</div><a class="c-link" href="#glossario">Ver o glossário completo' + I.seta + "</a></section>";
    return c;
  }
  function vistaGlossario() {
    const ts = Object.values(GLOSSARIO).slice().sort((a, b) => a[0].localeCompare(b[0], "pt"));
    return '<div class="cab"><div><div class="eyebrow neutro">Central 26</div><h1>Glossário</h1><p class="sub-cab">O que quer dizer cada palavra que aparece nos números da Central.</p></div></div>' +
      '<section class="cartao-sec"><p class="muted" style="margin-top:0">Ao lado de cada número há um <span class="org-i-txt">' + ICONE_I + '</span>: toca nele para ver de onde vem, como se calcula e os registos que o compõem.</p>' +
      '<dl class="org-gloss">' + ts.map(([t, def]) => "<dt>" + esc(t) + "</dt><dd>" + esc(def) + "</dd>").join("") + "</dl></section>";
  }
  function clique(acao, el) {
    if (acao === "origem") { abrir(el.dataset.k, el.dataset.p); return true; }
    if (acao === "org-todas" && S.aberto?.tipo === "origem") { if (el.dataset.g != null) (S.aberto.todosG ||= {})[el.dataset.g] = true; else S.aberto.todos = true; renderPainel(true); return true; }
    return false;
  }
  return { i, valor, registar, abrir, painel, vistaGlossario, clique };
}

// Texto da última atualização, a partir de uma data e (opcional) ficheiro e pessoa
export function textoAtualizado(data, ficheiro, quem) {
  if (!data) return "";
  const d = new Date(data);
  return "Última importação: " + d.toLocaleString("pt-PT", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) + (ficheiro ? " · " + ficheiro : "") + (quem ? " · por " + quem : "") + ".";
}
