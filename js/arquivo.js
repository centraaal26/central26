// Central 26 — Arquivo da contabilidade (Bizdocs): documentos lidos pela IA e o resumo dos custos. Só a direção.
// Os documentos entram por um ficheiro JSON exportado do Bizdocs; a IA (função arquivo-extrair) tira de cada um o emitente,
// a data, o total, o IVA, a categoria e a marca. Quando as contas não batem, o documento fica «a rever».
import { eGestor } from "./dados.js";

const CAT = {
  mercadoria: "Mercadoria", materiais_consumo: "Materiais de consumo", rendas: "Rendas", pessoal: "Pessoal", seguranca_social: "Segurança Social",
  impostos: "Impostos", publicidade: "Publicidade", viaturas_combustivel_portagens: "Viaturas, combustível e portagens", energia_agua: "Energia e água",
  telecomunicacoes_software: "Telecomunicações e software", contabilidade_servicos_profissionais: "Contabilidade e serviços profissionais", seguros: "Seguros",
  transportes_envios: "Transportes e envios", equipamento_obras: "Equipamento e obras", formacao_eventos: "Formação e eventos",
  restauracao_deslocacoes: "Restauração e deslocações", bancos_comissoes_juros: "Comissões e juros bancários", financiamentos_leasing: "Financiamentos e leasing",
  venda: "Vendas (emitidas pela empresa)", extrato_bancario: "Extratos bancários", documento_fiscal_declaracao: "Declarações fiscais", outros: "Outros",
};
const MARCA = { barbearia: "Barbearia 26 de Junho", twentysix: "TwentySix", academy: "26 Academy", tech: "26 Tech", grooms: "Grooms", grupo: "Grupo", desconhecida: "Sem marca" };
const FORA_CUSTOS = new Set(["venda", "extrato_bancario", "documento_fiscal_declaracao"]);
const eur = (v) => (Number(v) || 0).toLocaleString("pt-PT", { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + " €";
const num = (v) => (Number(v) || 0).toLocaleString("pt-PT");

export function criarArquivo(ctx) {
  const { S, api, esc, toast, falha, render } = ctx;
  const A = (S.arquivo = { estado: null, docs: [], lendo: false, parar: false, importar: "", ano: "" });
  const visivel = () => eGestor(S.eu);

  async function carregar() {
    A.estado = "a-carregar";
    try { A.docs = await api.arquivo.carregar(); A.estado = "pronto"; }
    catch (e) { A.estado = /arq_documentos|PGRST205/.test(String(e?.message)) ? "falta" : "erro"; A.erro = e.message; }
    render();
  }

  // custos: só documentos lidos, sem extratos, declarações nem vendas; uma nota de crédito conta a negativo
  function custos(ano) {
    return A.docs.filter((d) => d.estado === "lido" && d.dados && !FORA_CUSTOS.has(d.dados.categoria) && d.dados.total != null)
      .map((d) => ({ ...d, dia: d.dados.data_doc || d.data_contab || "", v: (d.dados.tipo === "nota_credito" ? -1 : 1) * Math.abs(+d.dados.total) }))
      .filter((d) => !ano || d.dia.startsWith(ano));
  }

  function vista() {
    if (!visivel()) return '<div class="vazio"><h3>Só a direção</h3></div>';
    let h = '<div class="cab"><div><div class="eyebrow neutro">Direção</div><h1>Arquivo da contabilidade</h1><p class="sub-cab">Os documentos que a contabilidade lançou no Bizdocs, lidos pela IA: para onde vai o dinheiro, por categoria, marca e fornecedor. Só a direção vê esta página.</p></div></div>';
    if (!A.estado) carregar();
    if (!A.estado || A.estado === "a-carregar") return h + '<div class="esqueleto"><i style="width:60%"></i><i style="width:40%"></i></div>';
    if (A.estado === "falta") return h + '<div class="vazio"><h3>Falta instalar o arquivo</h3><p>No Supabase, corre <b>supabase/41-arquivo-contabilidade.sql</b>.</p></div>';
    if (A.estado === "erro") return h + '<div class="aviso erro">Não foi possível carregar: ' + esc(A.erro || "") + "</div>";

    const cont = { por_ler: 0, lido: 0, rever: 0, erro: 0 };
    A.docs.forEach((d) => { cont[d.estado] = (cont[d.estado] || 0) + 1; });
    h += '<div class="dados arq-cont">' +
      '<div class="dado"><span>Documentos</span><b>' + num(A.docs.length) + "</b></div>" +
      '<div class="dado"><span>Lidos</span><b>' + num(cont.lido) + "</b></div>" +
      '<div class="dado"><span>A rever</span><b' + (cont.rever + cont.erro ? ' class="at"' : "") + ">" + num(cont.rever + cont.erro) + "</b><small>as contas não batem ou falta o total</small></div>" +
      '<div class="dado"><span>Por ler</span><b>' + num(cont.por_ler) + "</b></div></div>";
    h += '<div class="acts arq-acts">' +
      (cont.por_ler ? (A.lendo
        ? '<button class="btn sec" data-acao="arq-parar">Parar a leitura</button><span class="muted">A ler… faltam ' + num(cont.por_ler) + "</span>"
        : '<button class="btn pri" data-acao="arq-ler">Ler ' + num(cont.por_ler) + " documentos com a IA</button>") : "") +
      '<label class="btn sec" for="arq-fich">Importar ficheiro do Bizdocs</label><input id="arq-fich" type="file" accept=".json,application/json" hidden>' +
      (A.importar ? '<span class="muted">' + esc(A.importar) + "</span>" : "") + "</div>" +
      (A.erroLer ? '<div class="aviso erro">A leitura parou: ' + esc(A.erroLer) + "</div>" : "");
    if (!cont.lido) return h + '<p class="muted">Quando os documentos estiverem lidos, aparece aqui o resumo dos custos.</p>';

    const anos = [...new Set(custos().map((d) => d.dia.slice(0, 4)).filter(Boolean))].sort().reverse();
    if (!A.ano || !anos.includes(A.ano)) A.ano = anos[0] || "";
    const L = custos(A.ano), total = L.reduce((s, d) => s + d.v, 0), meses = new Set(L.map((d) => d.dia.slice(0, 7))).size || 1;
    h += '<div class="seg arq-anos" role="group" aria-label="Ano">' + anos.map((a) => '<button data-acao="arq-ano" data-v="' + a + '" aria-pressed="' + (a === A.ano) + '">' + a + "</button>").join("") + "</div>";
    h += '<p class="arq-tot"><b>' + eur(total) + "</b> em custos documentados em " + esc(A.ano) + " · " + meses + (meses === 1 ? " mês" : " meses") + " · média de " + eur(total / meses) + " por mês</p>";

    const tabela = (titulo, linhas, nota) => '<section class="cartao-sec"><h3>' + titulo + "</h3>" + (nota ? '<p class="muted">' + nota + "</p>" : "") +
      '<div class="tabela-scroll"><table class="crm-tabela fin-tab"><thead><tr><th></th><th class="n">Documentos</th><th class="n">Total</th><th class="n">% dos custos</th></tr></thead><tbody>' +
      linhas.map(([n, q, v]) => "<tr><td>" + esc(n) + '</td><td class="n">' + num(q) + '</td><td class="n">' + eur(v) + '</td><td class="n">' + (total ? ((v / total) * 100).toFixed(1).replace(".", ",") : "0") + "%</td></tr>").join("") +
      "</tbody></table></div></section>";
    const agrupar = (f) => { const m = new Map(); L.forEach((d) => { const k = f(d); const z = m.get(k) || [k, 0, 0]; z[1]++; z[2] += d.v; m.set(k, z); }); return [...m.values()].sort((a, b) => b[2] - a[2]); };
    h += tabela("Por categoria", agrupar((d) => CAT[d.dados.categoria] || d.dados.categoria));
    h += tabela("Por marca", agrupar((d) => MARCA[d.dados.marca] || "Sem marca"), "A marca vem do próprio documento (por exemplo, a conta de anúncios ou a loja da renda). Os custos comuns ficam em «Grupo» ou «Sem marca».");
    h += tabela("Principais fornecedores", agrupar((d) => (d.dados.emitente || "Sem nome").slice(0, 60)).slice(0, 20));

    const rever = A.docs.filter((d) => d.estado === "rever" || d.estado === "erro");
    if (rever.length) {
      h += '<section class="cartao-sec"><h3>A rever (' + num(rever.length) + ')</h3><p class="muted">Documentos em que a IA não conseguiu confirmar o total ou em que as contas não batem. Não entram nos totais acima até alguém os confirmar.</p>' +
        '<div class="tabela-scroll"><table class="crm-tabela fin-tab"><thead><tr><th>Data</th><th>Ficheiro</th><th>Motivo</th><th class="n">Total lido</th></tr></thead><tbody>' +
        rever.slice(0, 60).map((d) => "<tr><td>" + esc(d.data_contab || "") + "</td><td>" + esc((d.nome || "").slice(0, 50)) + "</td><td>" + esc(d.erro || "") + '</td><td class="n">' + (d.dados?.total != null ? eur(d.dados.total) : "—") + "</td></tr>").join("") +
        "</tbody></table></div>" + (rever.length > 60 ? '<p class="muted">E mais ' + num(rever.length - 60) + ".</p>" : "") + "</section>";
    }
    return h;
  }

  async function lerTodos() {
    A.lendo = true; A.parar = false; A.erroLer = ""; render();
    let falhas = 0;
    while (!A.parar) {
      try {
        const r = await api.arquivo.ler(8);
        falhas = 0;
        if (r.feitos?.includes("limite")) await new Promise((z) => setTimeout(z, 20000));
        A.docs = await api.arquivo.carregar(); render();
        if (!r.faltam) break;
      } catch (e) {
        if (++falhas >= 3) { A.erroLer = e.message; falha(e); break; }
        await new Promise((z) => setTimeout(z, 5000));
      }
    }
    A.lendo = false; render();
    if (!A.parar && !A.erroLer) toast("Leitura concluída");
  }

  async function importarFicheiro(f) {
    try {
      const d = JSON.parse(await f.text());
      if (d.formato !== "central26-arquivo" || !Array.isArray(d.docs)) throw new Error("Este ficheiro não é uma exportação do arquivo da contabilidade.");
      const lista = d.docs.filter((x) => /^[0-9a-f-]{36}$/i.test(x.id)).map((x) => ({ id: x.id, nome: String(x.nome || "").slice(0, 200), data_contab: /^\d{4}-\d{2}-\d{2}$/.test(x.data_contab) ? x.data_contab : null,
        diario: x.diario ? String(x.diario) : null, numero: x.numero ? String(x.numero) : null, paginas: +x.paginas || null, texto: String(x.texto || "").slice(0, 60000), estado: "por_ler" }));
      for (let i = 0; i < lista.length; i += 100) { A.importar = "A importar " + num(Math.min(i + 100, lista.length)) + " de " + num(lista.length) + "…"; render(); await api.arquivo.importar(lista.slice(i, i + 100)); }
      A.importar = ""; toast(num(lista.length) + " documentos importados (os que já existiam ficaram como estavam)");
      await carregar();
    } catch (e) { A.importar = ""; render(); falha(e); }
  }

  function clique(acao, el) {
    if (acao === "arq-ler") { lerTodos(); return true; }
    if (acao === "arq-parar") { A.parar = true; render(); return true; }
    if (acao === "arq-ano") { A.ano = el.dataset.v; render(); return true; }
    return false;
  }
  function mudar(e) {
    if (e.target.id !== "arq-fich") return false;
    const f = e.target.files?.[0]; if (f) importarFicheiro(f);
    return true;
  }
  function reiniciar() { Object.assign(A, { estado: null, docs: [], lendo: false, parar: true, importar: "", ano: "" }); }
  return { vista, visivel, clique, mudar, reiniciar };
}
