// Central 26 — Os meus clientes: para quem não é do Comercial nem da direção, mas é responsável por clientes.
// Caso concreto: os pedidos de orçamento da Grooms, que ficam com o Bruno (Operacional). Script 61.
// Vê só os clientes de que é responsável; regista contactos; muda a etapa, os contactos e as notas.
import { MARCA, haQuanto, normalizar } from "./dados.js";

const ETAPAS = { lead: "Por responder", contactado: "Contactado", proposta: "Proposta enviada", cliente: "Fechado", perdido: "Perdido" };
const TIPOS = { chamada: "Chamada", whatsapp: "WhatsApp", email: "Email", reuniao: "Reunião", proposta: "Proposta enviada", nota: "Nota" };
const dataCurta = (s) => { if (!s) return ""; const [y, m, d] = String(s).slice(0, 10).split("-"); return d + "/" + m + (y !== String(new Date().getFullYear()) ? "/" + y : ""); };
const hoje = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const soDigitos = (t) => String(t || "").replace(/[^0-9]/g, "");

export function criarMeusClientes(ctx) {
  const { S, api, esc, I, toast, falha, agendarRender, renderPainel, abrir, nomeDe, podeCrm } = ctx;
  const M = { estado: "por-carregar", clientes: {}, contactos: [], aGravar: false };
  const usa = () => !!S.eu && !podeCrm(S.eu);

  async function carregar() {
    if (!usa() || M.estado === "a-carregar") return;
    M.estado = "a-carregar";
    try {
      const d = await api.crm.meus.carregar(S.eu.id);
      M.clientes = Object.fromEntries(d.clientes.map((c) => [c.id, c]));
      M.contactos = d.contactos;
      M.estado = "pronto";
    } catch (e) { M.estado = "erro"; M.erro = e.message; }
    agendarRender();
    if (S.aberto?.tipo === "cliente") renderPainel(true);
  }
  const lista = () => Object.values(M.clientes).sort((a, b) => Number(a.etapa !== "lead") - Number(b.etapa !== "lead") || String(b.criado_em).localeCompare(String(a.criado_em)));
  const ativos = () => lista().filter((c) => !["cliente", "perdido"].includes(c.etapa));
  const contactosDe = (id) => M.contactos.filter((x) => x.cliente_id === id);
  const proximoDe = (id) => contactosDe(id).find((x) => x.data_proximo && x.proximo_passo);
  function visivel() {
    if (!usa()) return false;
    if (M.estado === "por-carregar") carregar();
    return M.estado === "pronto" && lista().length > 0;
  }
  const contagem = () => (M.estado === "pronto" ? lista().filter((c) => c.etapa === "lead").length : 0);

  const chipEtapa = (e) => '<span class="mc-etapa" data-e="' + esc(e) + '">' + esc(ETAPAS[e] || e) + "</span>";
  const chipMarca = (m) => (MARCA[m] ? '<span class="tag-marca" data-marca="' + esc(m) + '">' + esc(MARCA[m].nome) + "</span>" : "");
  function linha(c) {
    const p = proximoDe(c.id), atr = p && p.data_proximo < hoje() && !["cliente", "perdido"].includes(c.etapa);
    const linhas = String(c.notas || "").split("\n");
    const casam = linhas.find((l) => l.startsWith("Data do casamento: ")), opc = linhas.find((l) => l.startsWith("Opção: "));
    const resumo = [casam && !/não indicada/.test(casam) ? "Casamento a " + casam.slice(19) : "", opc ? opc.slice(7) : ""].filter(Boolean).join(" · ");
    return '<button class="op-linha" data-acao="mc-abrir" data-id="' + c.id + '"><span class="aud-t"><b>' + esc(c.nome) + "</b><small>" +
      [chipMarca(c.marca), esc(resumo)].filter(Boolean).join(" ") + "</small></span>" +
      '<span class="aud-m">' + chipEtapa(c.etapa) + "</span>" +
      '<span class="aud-r"><small>Pedido ' + esc(haQuanto(c.criado_em)) + "</small>" +
      (p && !["cliente", "perdido"].includes(c.etapa) ? '<small class="' + (atr ? "at" : "") + '">' + (atr ? "Atrasado · " : "") + esc(p.proximo_passo) + " · " + esc(dataCurta(p.data_proximo)) + "</small>" : "") + "</span></button>";
  }

  function vista() {
    let h = '<div class="cab"><div><div class="eyebrow neutro">Pedidos de orçamento</div><h1>Os meus clientes</h1><p class="sub-cab">Os clientes de que és responsável. Responde, regista o contacto e marca o próximo passo.</p></div></div>';
    if (M.estado === "por-carregar") carregar();
    if (M.estado !== "pronto") return h + (M.estado === "erro" ? '<div class="vazio"><h3>Não foi possível carregar</h3><p>' + esc(M.erro || "") + '</p><div class="acts"><button class="btn sec" data-acao="mc-recarregar">Tentar outra vez</button></div></div>' : '<div class="esqueleto"><i style="width:70%"></i><i style="width:50%"></i></div>');
    const l = lista();
    if (!l.length) return h + '<div class="vazio"><h3>Ainda não tens clientes atribuídos</h3><p>Quando chegar um pedido para ti (por exemplo, do site da Grooms), recebes um aviso e ele aparece aqui.</p></div>';
    const abertos = ativos(), fechados = l.filter((c) => !abertos.includes(c));
    h += '<div class="aud-lista">' + abertos.map(linha).join("") + "</div>";
    if (fechados.length) h += '<h2 class="mc-sub">Fechados e perdidos <span class="n">' + fechados.length + "</span></h2>" + '<div class="aud-lista">' + fechados.map(linha).join("") + "</div>";
    return h;
  }

  function blocoInicio() {
    if (!visivel()) return "";
    const a = ativos(); if (!a.length) return "";
    const por = a.filter((c) => c.etapa === "lead").length;
    return '<section class="mc-inicio"><div class="mc-inicio-cab"><h2>Os meus clientes</h2><a class="btn sec" href="#meusclientes">Ver todos</a></div>' +
      (por ? '<p class="mc-alerta">' + (por === 1 ? "1 pedido por responder" : por + " pedidos por responder") + ". O site promete resposta em 1 a 2 dias.</p>" : "") +
      '<div class="aud-lista">' + a.slice(0, 3).map(linha).join("") + "</div></section>";
  }

  function painel(a) {
    const c = M.clientes[a.id];
    const mold = (corpo) => '<div class="veu" data-acao="fechar"></div><aside class="painel largo" role="dialog" aria-label="Cliente" data-marca="' + esc(c?.marca || "grupo") + '"><div class="p-scroll">' +
      '<div class="p-topo"><span class="migalha"><i></i>Os meus clientes</span><button class="ib" data-acao="fechar" aria-label="Fechar">' + I.x + "</button></div>" + corpo + "</div></aside>";
    if (M.estado !== "pronto") { if (M.estado === "por-carregar") carregar(); return mold('<div class="esqueleto"><i style="width:60%"></i></div>'); }
    if (!c) return mold('<div class="vazio"><h3>Não tens acesso a este cliente</h3><p>Só vês os clientes de que és responsável. Se devia ser teu, fala com o Comercial.</p></div>');
    const tel = soDigitos(c.whatsapp || c.telefone), tel9 = tel.length === 9 ? "351" + tel : tel;
    let h = '<h2 class="mc-nome">' + esc(c.nome) + '</h2><div class="chips">' + chipMarca(c.marca) + chipEtapa(c.etapa) + "<span>Pedido " + esc(haQuanto(c.criado_em)) + "</span></div>";
    h += '<div class="props"><label for="mc-etapa">Etapa</label><select id="mc-etapa" data-id="' + c.id + '">' + Object.entries(ETAPAS).map(([k, r]) => '<option value="' + k + '"' + (c.etapa === k ? " selected" : "") + ">" + r + "</option>").join("") + "</select>" +
      '<label for="mc-tel">Telefone</label><input id="mc-tel" data-id="' + c.id + '" type="tel" value="' + esc(c.telefone || "") + '" autocomplete="off">' +
      '<label for="mc-email">Email</label><input id="mc-email" data-id="' + c.id + '" type="email" value="' + esc(c.email || "") + '" autocomplete="off"></div>';
    const atalhos = [];
    if (c.telefone) atalhos.push('<a class="btn sec" href="tel:' + esc(soDigitos(c.telefone)) + '">' + I.tel + "Ligar</a>");
    if (tel) atalhos.push('<a class="btn sec" href="https://wa.me/' + esc(tel9) + '" target="_blank" rel="noopener">' + I.balao + "WhatsApp</a>");
    if (c.email) atalhos.push('<a class="btn sec" href="mailto:' + esc(c.email) + '">' + I.mail + "Email</a>");
    if (atalhos.length) h += '<div class="acts mc-atalhos">' + atalhos.join("") + "</div>";
    if (c.notas) h += '<section class="p-sec"><h3>O pedido</h3><p class="mc-notas">' + esc(c.notas) + "</p></section>";
    h += '<section class="p-sec"><h3>Registar contacto</h3><form class="form" id="form-mc-contacto" data-id="' + c.id + '" novalidate>' +
      '<div class="campos-2"><div class="campo"><label for="mc-tipo">Como</label><select id="mc-tipo">' + Object.entries(TIPOS).map(([k, r]) => '<option value="' + k + '">' + r + "</option>").join("") + "</select></div>" +
      '<div class="campo"><label for="mc-data">Próximo passo a</label><input id="mc-data" type="date"></div></div>' +
      '<div class="campo"><label for="mc-texto">O que ficou combinado</label><textarea id="mc-texto" rows="2" placeholder="Ex.: Liguei, quer a opção Ouro. Envio a proposta amanhã."></textarea></div>' +
      '<div class="campo"><label for="mc-prox">Próximo passo</label><input id="mc-prox" placeholder="Ex.: Enviar proposta" autocomplete="off"></div>' +
      '<div class="acts"><button class="btn pri" type="submit"' + (M.aGravar ? " disabled" : "") + ">" + (M.aGravar ? "A gravar…" : "Registar") + "</button></div></form></section>";
    const hist = contactosDe(c.id);
    h += '<section class="p-sec"><h3>Histórico</h3>' + (hist.length ? '<ul class="mc-hist">' + hist.map((x) => "<li><span><b>" + esc(TIPOS[x.tipo] || x.tipo) + "</b> · " + esc(x.autor_id ? nomeDe(x.autor_id) || "—" : "Site") + " · " + esc(haQuanto(x.criado_em)) + "</span>" +
      (x.texto ? '<span class="mc-t">' + esc(x.texto) + "</span>" : "") + (x.proximo_passo ? '<small>Próximo: ' + esc(x.proximo_passo) + (x.data_proximo ? " · " + esc(dataCurta(x.data_proximo)) : "") + "</small>" : "") + "</li>").join("") + "</ul>"
      : '<p class="muted">Ainda sem contactos registados.</p>') + "</section>";
    return mold(h);
  }

  async function gravar(id, campos) {
    const antes = M.clientes[id]; if (!antes) return;
    M.clientes[id] = { ...antes, ...campos }; agendarRender();
    try { const r = await api.crm.atualizar(id, campos); M.clientes[id] = { ...M.clientes[id], ...r }; agendarRender(); renderPainel(); }
    catch (e) { M.clientes[id] = antes; agendarRender(); renderPainel(true); falha(e); }
  }

  function clique(acao, el) {
    if (acao === "mc-abrir") { abrir({ tipo: "cliente", id: el.dataset.id }); return true; }
    if (acao === "mc-recarregar") { M.estado = "por-carregar"; carregar(); return true; }
    return false;
  }
  const timers = {};
  function escrever(e) {
    const t = e.target;
    if ((t.id === "mc-tel" || t.id === "mc-email") && t.dataset.id) {
      clearTimeout(timers[t.id]);
      timers[t.id] = setTimeout(() => gravar(t.dataset.id, { [t.id === "mc-tel" ? "telefone" : "email"]: t.value.trim() }), 900);
      return true;
    }
    return false;
  }
  function mudar(e) {
    const t = e.target;
    if (t.id === "mc-etapa" && t.dataset.id) { gravar(t.dataset.id, { etapa: t.value }); return true; }
    return false;
  }
  async function submeter(f) {
    if (f.id !== "form-mc-contacto") return false;
    const id = f.dataset.id, v = (x) => f.querySelector(x)?.value?.trim() || "";
    const texto = v("#mc-texto"), prox = v("#mc-prox"), data = v("#mc-data");
    if (!texto && !prox) { toast("Escreve o que ficou combinado ou o próximo passo.", true); return true; }
    if (data && !prox) { toast("Escreve qual é o próximo passo dessa data.", true); return true; }
    M.aGravar = true; renderPainel(true);
    try {
      const r = await api.crm.contacto({ cliente_id: id, autor_id: S.eu.id, tipo: v("#mc-tipo") || "nota", texto, proximo_passo: prox, data_proximo: data || null });
      M.contactos.unshift(r);
      // o primeiro contacto tira o pedido de «por responder»
      if (M.clientes[id]?.etapa === "lead") await gravar(id, { etapa: "contactado" });
      toast("Contacto registado");
    } catch (e) { falha(e); }
    M.aGravar = false; renderPainel(true); agendarRender();
    return true;
  }
  function reiniciar() { M.estado = "por-carregar"; M.clientes = {}; M.contactos = []; }
  // procura feita pelo assistente de pesquisa da app
  const procurar = (q) => { const n = normalizar(q); return lista().filter((c) => normalizar(c.nome).includes(n)); };

  return { usa, visivel, contagem, vista, blocoInicio, painel, clique, escrever, mudar, submeter, reiniciar, carregar, procurar };
}
