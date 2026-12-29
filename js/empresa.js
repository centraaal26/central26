// Central 26 — Financeiro → Empresa (v1.72): ficha oficial da empresa e contas anuais oficiais (IES), lado a lado com a Central.
// Os dados vivem só na base de dados (emp_empresas, emp_contas); a fonte é o Relatório do Próprio da Informa D&B.
export function criarEmpresa(ctx, F, u) {
  const { api, esc, render } = ctx;
  const { mesesCom, RES } = u;
  const oi = ctx.oi || (() => "");
  const eur = (v, c = 0) => (v == null ? "—" : (Math.round(Number(v) * 10 ** c) / 10 ** c).toLocaleString("pt-PT", { minimumFractionDigits: c, maximumFractionDigits: c }) + " €");
  const pct = (v) => (v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(Math.round(v * 1000) / 10).toLocaleString("pt-PT") + " %");
  const data = (d) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "—");
  const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

  function carregar() {
    F.emp = { estado: "a-carregar" };
    api.fin.empresa()
      .then((d) => { F.emp = d ? { estado: "pronto", ...d } : { estado: "falta-script" }; render(); })
      .catch((e) => { F.emp = { estado: "erro", erro: e?.message || String(e) }; render(); });
  }

  const linha = (rot, val) => (val == null || val === "" ? "" : "<tr><th scope=\"row\">" + esc(rot) + "</th><td>" + val + "</td></tr>");

  function vista() {
    if (!F.emp) carregar();
    const E = F.emp || {};
    if (E.estado === "a-carregar") return '<div class="tabela"><div class="esqueleto"><i style="width:50%"></i></div></div>';
    if (E.estado === "falta-script") return '<div class="vazio"><h3>Falta instalar a ficha da empresa</h3><p>Corre o ficheiro <b>supabase/72-empresa-contas-oficiais.sql</b> no Supabase e recarrega esta página.</p></div>';
    if (E.estado === "erro") return '<div class="aviso erro">Não foi possível abrir a ficha da empresa: ' + esc(E.erro || "") + "</div>";
    if (!E.empresas?.length) return '<div class="vazio"><h3>Ainda não há dados oficiais da empresa</h3><p>Os dados entram a partir de um relatório oficial (por exemplo, o Relatório do Próprio da Informa D&amp;B).</p></div>';
    return E.empresas.map((e) => ficha(e, (E.contas || []).filter((c) => c.nif === e.nif).sort((a, b) => b.ano - a.ano))).join("");
  }

  // valores da Central para o mesmo ano (para comparar com as contas oficiais)
  function central(ano) {
    const ms = mesesCom().filter((m) => m.startsWith(String(ano)));
    if (!ms.length) return null;
    const r = RES.calcular(ms);
    const barb = F.faturacao.filter((f) => ms.includes(f.mes) && !RES.NAO_LOJA?.has?.(f.espaco)).reduce((s, f) => s + (+f.total || 0), 0);
    return { ms, rend: r.total.vendas, barb };
  }

  function ficha(e, contas) {
    const d = e.dados || {};
    let h = '<section class="cartao-sec emp-cab"><div class="emp-tit"><div><h2>' + esc(e.nome) + "</h2><p class=\"muted\">NIF " + esc(e.nif) + (d.duns ? " · DUNS " + esc(d.duns) : "") + (d.forma_juridica ? " · " + esc(d.forma_juridica) : "") + "</p></div>" +
      (e.fonte ? '<p class="emp-fonte">Fonte: ' + esc(e.fonte) + (e.fonte_data ? ", " + data(e.fonte_data) : "") + "</p>" : "") + "</div>";
    h += '<div class="emp-grelha"><table class="emp-ficha"><tbody>' +
      linha("Sede", esc(d.morada || "")) + linha("Constituição", d.constituicao ? data(d.constituicao) : "") + linha("Capital social", d.capital != null ? eur(d.capital, 2) : "") +
      linha("Gerência", esc((d.gerencia || []).join(", "))) + linha("Forma de obrigar", esc(d.forma_obrigar || "")) +
      linha("Empregados", d.empregados ? esc(d.empregados.n + " em " + data(d.empregados.data)) : "") +
      "</tbody></table><table class=\"emp-ficha\"><tbody>" +
      linha("Atividade principal", esc(d.cae_principal || "")) + linha("Outras atividades", (d.cae_secundarias || []).map(esc).join("<br>")) +
      linha("Marcas registadas", esc((d.marcas || []).join(", "))) + linha("Certificações", (d.certificacoes || []).map(esc).join("<br>")) +
      "</tbody></table></div></section>";

    // sócios e participações
    if (d.socios?.length || d.participacoes?.length) {
      h += '<section class="cartao-sec"><h3>Sócios e participações</h3>';
      if (d.socios?.length) h += '<div class="tabela-scroll"><table class="crm-tabela fin-tab emp-tab"><thead><tr><th>Sócio</th><th class="n">Quota</th><th class="n">%</th></tr></thead><tbody>' +
        d.socios.map((s) => "<tr><td>" + esc(s.nome) + '</td><td class="n">' + eur(s.valor, 2) + '</td><td class="n">' + esc(String(s.pct).replace(".", ",")) + " %</td></tr>").join("") + "</tbody></table></div>";
      if (d.participacoes?.length) h += '<p class="emp-nota">A empresa tem participação em: ' + d.participacoes.map((p) => "<b>" + esc(p.nome) + "</b> (" + esc(String(p.pct)) + " %" + (p.morada ? ", " + esc(p.morada) : "") + ")").join("; ") + ".</p>";
      h += "</section>";
    }

    // contas oficiais
    if (contas.length) {
      const ord = contas.slice().sort((a, b) => a.ano - b.ano), ant = (c) => ord.find((x) => x.ano === c.ano - 1);
      const cols = contas.map((c) => c.ano);
      const lin = (rot, f, cls = "") => "<tr" + (cls ? ' class="' + cls + '"' : "") + "><td>" + rot + "</td>" + contas.map((c) => '<td class="n">' + f(c) + "</td>").join("") + "</tr>";
      const o = (c) => oi("emp-contas", () => ({ valor: eur(c.vendas, 2), periodo: "Ano de " + c.ano, atualizado: e.fonte ? "Fonte: " + e.fonte + (e.fonte_data ? ", " + data(e.fonte_data) : "") + "." : "",
        reg: { colunas: [["Parcela"], ["Valor", 1]], linhas: [["Vendas e serviços prestados", eur(c.vendas, 2)], ["… no mercado nacional", eur(c.vendas_nacional, 2)], ["… no mercado internacional", eur(c.vendas_internacional, 2)],
          ["Compras e fornecimentos (FSE)", eur(c.compras_fse, 2)], ["Resultado líquido", eur(c.resultado_liquido, 2)]] } }));
      h += '<section class="cartao-sec"><h3>Contas oficiais' + '</h3><p class="muted" style="margin-top:0">O que a empresa declarou nas contas anuais (IES). Sem IVA.</p>' +
        '<div class="tabela-scroll"><table class="crm-tabela fin-tab emp-tab"><thead><tr><th></th>' + cols.map((a, i) => '<th class="n">' + a + (i === 0 ? o(contas[0]) : "") + "</th>").join("") + "</tr></thead><tbody>" +
        lin("<b>Vendas e serviços prestados</b>", (c) => "<b>" + eur(c.vendas) + "</b>") +
        lin("Variação face ao ano anterior", (c) => { const a = ant(c); return a?.vendas ? pct(c.vendas / a.vendas - 1) : "—"; }, "sub") +
        lin("Mercado nacional", (c) => eur(c.vendas_nacional)) + lin("Mercado internacional", (c) => eur(c.vendas_internacional)) +
        lin("… para a União Europeia", (c) => eur(c.vendas_ue), "sub") + lin("… para fora da UE", (c) => eur(c.vendas_fora_ue), "sub") +
        lin("<b>Compras e fornecimentos (FSE)</b>", (c) => "<b>" + eur(c.compras_fse) + "</b>") +
        lin("Do mercado nacional", (c) => eur(c.compras_nacional)) + lin("Do mercado internacional", (c) => eur(c.compras_internacional)) +
        lin("… da União Europeia", (c) => eur(c.compras_ue), "sub") + lin("… de fora da UE", (c) => eur(c.compras_fora_ue), "sub") +
        lin("<b>Resultado líquido</b>", (c) => "<b>" + eur(c.resultado_liquido) + "</b>") +
        lin("Empregados", (c) => (c.empregados == null ? "—" : String(c.empregados))) +
        "</tbody></table></div>" + (d.notas_contas ? '<p class="emp-nota">' + esc(d.notas_contas) + "</p>" : "");
      // comparação com a Central
      const comp = contas.map((c) => ({ c, x: central(c.ano) })).filter((z) => z.x);
      if (comp.length) {
        h += '<h4 class="emp-sub">Ao lado da Central</h4><p class="muted">A Central usa as folhas mensais de gestão, por isso os números não são os mesmos. Servem para ver a diferença, não para corrigir uns com os outros.</p>' +
          '<div class="tabela-scroll"><table class="crm-tabela fin-tab emp-tab"><thead><tr><th>Ano</th><th class="n">Vendas oficiais</th><th>Meses na Central</th><th class="n">Rendimentos na Central</th><th class="n">Só barbearias («Total vendas»)</th></tr></thead><tbody>' +
          comp.map(({ c, x }) => "<tr><td>" + c.ano + '</td><td class="n">' + eur(c.vendas) + "</td><td>" + x.ms.length + (x.ms.length === 12 ? " (ano inteiro)" : " (" + MESES[+x.ms[0].slice(5) - 1] + "–" + MESES[+x.ms[x.ms.length - 1].slice(5) - 1] + ")") +
            '</td><td class="n">' + eur(x.rend) + '</td><td class="n">' + eur(x.barb) + "</td></tr>").join("") + "</tbody></table></div>";
        if (d.notas_comparacao) h += '<p class="emp-nota">' + esc(d.notas_comparacao) + "</p>";
      }
      h += "</section>";
    }

    // situação e registos
    const inc = d.incidentes || {};
    h += '<section class="cartao-sec"><h3>Situação</h3><ul class="emp-lista">' +
      ["Processos de insolvência", "Processo de revitalização", "Ações judiciais em aberto", "Lista pública de execuções"].map((k) => inc[k] != null ? "<li><span>" + esc(k) + "</span><b>" + esc(inc[k]) + "</b></li>" : "").join("") +
      (inc["Situação contributiva"] ? "<li><span>Situação contributiva (Finanças e Segurança Social)</span><b>" + esc(inc["Situação contributiva"]) + "</b></li>" : "") +
      (d.consultas ? "<li><span>Consultas a esta empresa na Informa D&amp;B (12 meses)</span><b>" + esc(String(d.consultas.n)) + " · última " + data(d.consultas.ultima) + "</b></li>" : "") + "</ul>";
    if (d.atos?.length) h += '<h4 class="emp-sub">Atos registados</h4><div class="tabela-scroll"><table class="crm-tabela fin-tab emp-tab"><thead><tr><th>Data</th><th>Ato</th></tr></thead><tbody>' +
      d.atos.map((a) => "<tr><td>" + data(a.data) + "</td><td>" + esc(a.ato) + "</td></tr>").join("") + "</tbody></table></div>";
    h += "</section>";

    if (d.a_corrigir?.length) h += '<section class="cartao-sec emp-corrigir"><h3>A confirmar ou corrigir na Informa D&amp;B</h3><p class="muted" style="margin-top:0">O Relatório do Próprio é gratuito e tem um botão para atualizar os dados. A empresa é consultada por fornecedores e bancos, por isso convém estar certo.</p><ul>' +
      d.a_corrigir.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul></section>";
    return h;
  }

  return { vista, carregar };
}
