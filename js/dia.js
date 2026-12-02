// Central 26 — «O meu dia» (barbeiros): as marcações de hoje no Booknetic e a ficha de cada cliente.
// O barbeiro escreve observações da visita, marca se o cliente comprou produto e mantém a ficha (preferências).
// Dados sensíveis (por exemplo, alergias ou problemas de pele) só com o consentimento explícito do cliente registado: a base de dados recusa sem ele.
// A direção vê o dia de qualquer barbeiro e todas as fichas, para análise.
import { eGestor } from "./dados.js";

export function criarDia(ctx) {
  const { S, api, esc, I, toast, falha, render } = ctx;
  const D = (S.dia = { estado: null, dados: null, aberto: null, staff: null, barbeiros: null, raw: {} });
  const visivel = () => !!S.eu && (eGestor(S.eu) || (S.eu.departamento_id === "barbearias" && !!S.eu.booknetic_staff_id));

  async function carregar() {
    D.estado = "a-carregar"; render();
    try {
      if (eGestor(S.eu) && !D.barbeiros) {
        const r = await api.booknetic.barbeiros();
        D.barbeiros = (r.barbeiros || []).filter((b) => b.ativo).sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
        if (!D.staff) D.staff = S.eu.booknetic_staff_id || D.barbeiros[0]?.id || null;
      }
      D.dados = await api.booknetic.dia(eGestor(S.eu) ? D.staff : null);
      D.estado = "pronto";
    } catch (e) { D.estado = "erro"; D.erro = e.message; }
    render();
  }

  const ficha = (id) => D.dados?.fichas.find((f) => f.cliente_id === id) || null;
  const visita = (id) => D.dados?.visitas.find((v) => v.marcacao_id === id) || null;
  const val = (k, v) => esc(k in D.raw ? D.raw[k] : v ?? "");

  function vista() {
    if (!visivel()) return '<div class="vazio"><h3>Sem acesso</h3><p>A tua conta ainda não está ligada ao Booknetic. Pede à direção para a ligar.</p></div>';
    let h = '<div class="cab"><div><div class="eyebrow neutro">Barbearias</div><h1>O meu dia</h1><p class="sub-cab">As tuas marcações de hoje no Booknetic. Toca num cliente para ver a ficha e escrever as observações.</p></div></div>';
    if (!D.estado) carregar();
    if (eGestor(S.eu) && D.barbeiros?.length) {
      h += '<div class="campo dia-barb"><label for="dia-staff">Barbeiro</label><select id="dia-staff" class="sel">' +
        D.barbeiros.map((b) => '<option value="' + b.id + '"' + (+D.staff === b.id ? " selected" : "") + ">" + esc(b.nome) + (b.lojas?.length ? " · " + esc(b.lojas.join(", ")) : "") + "</option>").join("") + "</select></div>";
    }
    if (D.estado === "a-carregar" || !D.estado) return h + '<div class="esqueleto"><i style="width:60%"></i><i style="width:45%"></i><i style="width:50%"></i></div>';
    if (D.estado === "erro") return h + '<div class="aviso erro">' + esc(D.erro || "Não foi possível ler as marcações.") + '</div><div class="acts"><button class="btn sec" data-acao="dia-recarregar">Tentar outra vez</button></div>';
    const M = D.dados.marcacoes || [];
    if (!M.length) return h + '<div class="vazio"><h3>Sem marcações hoje</h3><p>Quando houver marcações no Booknetic para hoje, aparecem aqui.</p></div>';
    const vendidos = M.filter((m) => visita(m.marcacao_id)?.produto).length;
    h += '<p class="dia-res"><b>' + M.length + "</b> " + (M.length === 1 ? "marcação" : "marcações") + " hoje" + (vendidos ? " · <b>" + vendidos + "</b> com produto vendido" : "") +
      '<button class="lnk" data-acao="dia-recarregar">Atualizar</button></p>';
    h += '<ul class="dia-lista">' + M.map((m) => cartao(m)).join("") + "</ul>";
    return h;
  }

  function cartao(m) {
    const f = m.cliente_id ? ficha(m.cliente_id) : null, v = visita(m.marcacao_id), aberto = D.aberto === m.marcacao_id;
    const cancel = /cancel|reject|no.?show/i.test(m.estado_slug || m.estado);
    let h = '<li class="dia-item' + (aberto ? " aberto" : "") + (cancel ? " cancelada" : "") + '"><button class="dia-topo" data-acao="dia-abrir" data-id="' + m.marcacao_id + '" aria-expanded="' + aberto + '">' +
      '<span class="dia-hora">' + esc(m.inicio || "") + "<small>" + esc(m.fim || "") + "</small></span>" +
      '<span class="dia-cli"><b>' + esc(m.cliente || "Cliente") + "</b><small>" + esc(m.servico || "") + (m.loja ? " · " + esc(m.loja) : "") + "</small></span>" +
      '<span class="dia-marcas">' + (v?.produto ? '<span class="chip-ok">Produto</span>' : "") + (f?.notas || v?.observacao ? '<span class="chip-n">Ficha</span>' : "") + (cancel ? '<span class="chip-c">' + esc(m.estado) + "</span>" : "") + "</span></button>";
    if (!aberto) return h + "</li>";
    const id = m.marcacao_id, cid = m.cliente_id;
    h += '<div class="dia-corpo">';
    if (m.telefone) h += '<p class="dia-tel">' + I.tel + ' <span class="mono">' + esc(m.telefone) + "</span></p>";
    if (m.nota) h += '<p class="dia-nota"><span>Nota da marcação</span>' + esc(m.nota) + "</p>";
    const hist = (D.dados.historico || []).filter((x) => x.cliente_id === cid).slice(0, 5);
    if (hist.length) h += '<div class="dia-hist"><span>Visitas anteriores</span><ul>' + hist.map((x) => "<li><b>" + esc(x.dia.split("-").reverse().join("/")) + "</b> " + esc(x.servico || "") + (x.produto ? " · produto" + (x.produto_desc ? ": " + esc(x.produto_desc) : "") : "") + (x.observacao ? "<small>" + esc(x.observacao) + "</small>" : "") + "</li>").join("") + "</ul></div>";
    h += '<label class="campo" for="dia-obs-' + id + '"><span>Observações desta visita</span><textarea id="dia-obs-' + id + '" rows="2" maxlength="1000" placeholder="Ex.: máquina 2 dos lados, risca à esquerda">' + val("obs" + id, v?.observacao) + "</textarea></label>";
    h += '<label class="chk-txt"><input type="checkbox" id="dia-prod-' + id + '"' + (v?.produto ? " checked" : "") + "> Comprou produto ao balcão</label>" +
      '<input id="dia-pdesc-' + id + '" class="inp" maxlength="120" placeholder="Qual? (ex.: Clay, Mist)" value="' + val("pdesc" + id, v?.produto_desc) + '">';
    if (cid) {
      h += '<label class="campo" for="dia-notas-' + id + '"><span>Ficha do cliente: preferências</span><textarea id="dia-notas-' + id + '" rows="2" maxlength="2000" placeholder="O que vale a pena saber da próxima vez">' + val("notas" + id, f?.notas) + "</textarea></label>";
      const consent = !!f?.consentimento_em;
      h += '<div class="dia-sens"><label class="chk-txt"><input type="checkbox" id="dia-cons-' + id + '"' + (consent ? " checked disabled" : "") + "> O cliente deu consentimento explícito para registar dados de saúde (alergias, pele, couro cabeludo)</label>" +
        (consent ? '<small class="muted">Consentimento registado a ' + esc(new Date(f.consentimento_em).toLocaleDateString("pt-PT")) + "</small>" : "") +
        '<textarea id="dia-sens-' + id + '" rows="2" maxlength="1000" placeholder="Só depois do consentimento"' + (consent ? "" : " disabled") + ">" + val("sens" + id, f?.sensiveis) + "</textarea></div>";
    } else h += '<p class="muted">Esta marcação não tem cliente associado no Booknetic, por isso não há ficha.</p>';
    h += '<div class="acts"><button class="btn pri" data-acao="dia-guardar" data-id="' + id + '">' + I.check + "Guardar</button></div></div></li>";
    return h;
  }

  async function guardar(id) {
    const m = D.dados.marcacoes.find((x) => x.marcacao_id === id); if (!m) return;
    const g = (k) => document.getElementById(k);
    const obs = g("dia-obs-" + id)?.value.trim() || "", prod = !!g("dia-prod-" + id)?.checked, pdesc = g("dia-pdesc-" + id)?.value.trim() || "";
    const notas = g("dia-notas-" + id)?.value.trim() ?? null, cons = !!g("dia-cons-" + id)?.checked, sens = g("dia-sens-" + id)?.value.trim() || "";
    try {
      const f = m.cliente_id ? ficha(m.cliente_id) : null;
      if (m.cliente_id) {
        const consent = f?.consentimento_em || (cons ? new Date().toISOString() : null);
        if (sens && !consent) { toast("Para guardar dados de saúde, marca primeiro o consentimento do cliente.", true); return; }
        const nova = await api.fichas.guardarFicha({ cliente_id: m.cliente_id, nome: m.cliente, telefone: m.telefone || null, notas: notas ?? f?.notas ?? "", sensiveis: consent ? sens : "",
          consentimento_em: consent, consentimento_por: f?.consentimento_por || (cons ? S.eu.id : null), ultima_visita: D.dados.dia });
        D.dados.fichas = D.dados.fichas.filter((x) => x.cliente_id !== m.cliente_id).concat(nova);
      }
      const v = await api.fichas.guardarVisita({ marcacao_id: id, cliente_id: m.cliente_id, staff_id: D.dados.staff_id, perfil_id: S.eu.id, dia: D.dados.dia, servico: m.servico, loja: m.loja, observacao: obs, produto: prod, produto_desc: prod ? pdesc : "" });
      D.dados.visitas = D.dados.visitas.filter((x) => x.marcacao_id !== id).concat(v);
      Object.keys(D.raw).filter((k) => k.endsWith(String(id))).forEach((k) => delete D.raw[k]);
      D.aberto = null; render(); toast("Guardado");
    } catch (e) { falha(e); }
  }

  function clique(acao, el) {
    if (acao === "dia-abrir") { const id = +el.dataset.id; D.aberto = D.aberto === id ? null : id; render(); return true; }
    if (acao === "dia-guardar") { guardar(+el.dataset.id); return true; }
    if (acao === "dia-recarregar") { carregar(); return true; }
    return false;
  }
  function mudar(e) {
    const t = e.target;
    if (t.id === "dia-staff") { D.staff = +t.value; D.aberto = null; carregar(); return true; }
    if (t.id?.startsWith("dia-cons-")) { const s = document.getElementById("dia-sens-" + t.id.slice(9)); if (s) s.disabled = !t.checked; return true; }
    return false;
  }
  function escrever(e) {
    const t = e.target, m = t.id?.match(/^dia-(obs|pdesc|notas|sens)-(\d+)$/);
    if (!m) return false;
    D.raw[m[1] + m[2]] = t.value; return true;
  }
  function reiniciar() { Object.assign(D, { estado: null, dados: null, aberto: null, staff: null, barbeiros: null, raw: {} }); }
  return { vista, visivel, clique, mudar, escrever, reiniciar };
}
