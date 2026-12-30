// Central 26 — back office da app da barbearia (script 73). Só a equipa da empresa (CEO e administração):
// marcações de todas as lojas, marcar por telefone, desmarcar, faltas, pontos, avaliações, avisos aos clientes,
// conteúdo da app (serviços e preços, cortes, prémios, destaques), reservas de produtos, números e registo.
// O responsável de loja não vê esta área: continua com funcionários e stock (Lojas).
import { eGestor, ymd } from "./dados.js";

const MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const TABS = [["marcacoes", "Marcações"], ["clientes", "Clientes"], ["avaliacoes", "Avaliações"], ["avisos", "Avisos"], ["conteudo", "Conteúdo da app"], ["reservas", "Reservas"], ["numeros", "Números"], ["registo", "Quem fez o quê"]];
const ESTADO = { marcada: ["Marcada", ""], chegou: ["Chegou", "ok"], concluida: ["Concluída", "feito"], faltou: ["Faltou", "mau"], desmarcada: ["Desmarcada", "mau"] };
const RESERVA = { reservado: ["Reservado", ""], pronto: ["Pronto", "ok"], levantado: ["Levantado", "feito"], cancelado: ["Cancelado", "mau"] };
const SEGMENTOS = [["todos", "Todos os que aceitaram novidades"], ["loja", "Clientes de uma loja"], ["ausentes", "Sem vir há mais de 30 dias"], ["anos", "Fazem anos este mês"]];
const MOTIVOS = ["Pedido do cliente por telefone", "Barbeiro doente", "Imprevisto do barbeiro", "Loja fechada", "Outro"];
// Horário das lojas (confirmado pelo isaac a 30/12): terça a sábado, 9:30 às 19:45, almoço 13:15 às 14:30. A grelha mostra das 9:00 às 20:00.
const ABRE = 9 * 60, FECHA = 20 * 60, ABERTA = [9 * 60 + 30, 19 * 60 + 45], ALMOCO = [13 * 60 + 15, 14 * 60 + 30], PX = 1.6;
const fechado = (x) => x.getDay() === 0 || x.getDay() === 1;

const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const dataDe = (s) => new Date(s + "T12:00:00");
const diaTxt = (s) => { const x = typeof s === "string" ? dataDe(s.slice(0, 10)) : s; return DIAS[x.getDay()] + ", " + x.getDate() + " de " + MES[x.getMonth()]; };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const min2h = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
const minDe = (iso) => { const x = new Date(iso); return x.getHours() * 60 + x.getMinutes(); };
const isoDe = (dia, min) => { const x = new Date(dia + "T00:00:00"); x.setMinutes(min); return x.toISOString(); };
const telTxt = (t) => String(t || "").replace(/\D/g, "").replace(/^(\d{3})(\d{3})(\d+)$/, "$1 $2 $3");
const iniciais = (n) => String(n || "?").split(" ").map((x) => x[0]).slice(0, 2).join("");
const haQuanto = (iso) => { const m = Math.round((Date.now() - new Date(iso)) / 6e4); if (m < 1) return "agora"; if (m < 60) return "há " + m + " min"; const h = Math.round(m / 60); if (h < 24) return "há " + h + " h"; const d = Math.round(h / 24); return d === 1 ? "ontem" : "há " + d + " dias"; };

export function criarAppBar(ctx) {
  const { S, api, esc, I, toast, falha, render, renderPainel, abrir } = ctx;
  const A = (S.abo = novoEstado());
  function novoEstado() { return { estado: "por-carregar", tab: "marcacoes", sub: "dia", subC: "todos", subT: "servicos", filtroAval: "responder", loja: "madalena", dia: ymd(new Date()), q: "", d: null, desde: null, ate: null }; }

  const eu = () => S.eu;
  const visivel = () => !!eu() && eGestor(eu()) && !eu().restrito;
  const d = () => A.d;
  const lojas = () => (S.loj?.lojas && Object.keys(S.loj.lojas).length ? Object.values(S.loj.lojas).filter((l) => l.ativo !== false).sort((a, b) => (a.ordem || 0) - (b.ordem || 0))
    : [["morro", "Jardim do Morro"], ["santo-ovidio", "Santo Ovídio"], ["porto", "Porto"], ["arcozelo", "Arcozelo"], ["madalena", "Madalena"]].map(([id, nome]) => ({ id, nome })));
  const lojaN = (id) => lojas().find((l) => l.id === id)?.nome || id || "";
  const barb = (id) => d().barbeiros.find((b) => b.id === id);
  const barbN = (id) => barb(id)?.nome || "—";
  const barbDe = (l) => d().barbeiros.filter((b) => b.ativo && b.loja_id === l);
  const cli = (id) => d().clientes.find((c) => c.id === id);
  const cliN = (id) => cli(id)?.nome || "Cliente apagado";
  const res = (id) => d().resumo.find((r) => r.id === id) || { visitas: 0, faltas: 0, pontos: 0, ultima: null };
  const serv = (id) => d().servicos.find((s) => s.id === id);
  const preco = (l, s) => d().precos.find((p) => p.loja_id === l && p.servico_id === s);
  const marc = (id) => d().marcacoes.find((m) => m.id === id);
  const porResponder = () => d().avaliacoes.filter((a) => a.nota <= 3 && !a.resposta);
  const contagem = () => (A.estado === "pronto" ? porResponder().length + d().espera.length + d().pedidos.filter((p) => p.estado === "por_tratar").length : 0);

  async function carregar() {
    if (A.estado === "a-carregar" || !visivel()) return;
    A.estado = "a-carregar";
    const base = dataDe(A.dia); A.desde = ymd(addD(base, -35)); A.ate = ymd(addD(base, 31));
    try { A.d = await api.abo.carregar(new Date(A.desde + "T00:00:00").toISOString(), new Date(A.ate + "T00:00:00").toISOString()); A.estado = "pronto"; }
    catch (e) { A.estado = "erro"; A.erro = /PGRST205|Could not find|app_|does not exist/i.test(String(e?.message)) ? "falta-script" : e.message; }
    render(); if (S.aberto?.tipo?.startsWith("abo-")) renderPainel(true);
  }
  const recarregar = () => { A.estado = "por-carregar"; return carregar(); };
  async function fazer(nome, args, ok) {
    try { const r = await api.abo.acao(nome, args); await recarregar(); if (ok) toast(typeof ok === "function" ? ok(r) : ok); return r; }
    catch (e) { falha(e); return undefined; }
  }

  /* ------------------------------------------------------------ peças */
  const chip = (txt, cls) => '<span class="abo-chip ' + (cls || "") + '">' + esc(txt) + "</span>";
  const estChip = (e) => chip(ESTADO[e][0], ESTADO[e][1]);
  const faltasChip = (n) => (!n ? '<span class="muted">0</span>' : chip(n + " de 3" + (n >= 3 ? " · paga antes" : ""), n >= 3 ? "mau" : n === 2 ? "aviso" : ""));
  const estrelas = (n) => '<span class="abo-est" aria-label="' + n + ' de 5">' + "★".repeat(n) + "<i>" + "★".repeat(5 - n) + "</i></span>";
  const seg = (acao, atual, itens) => '<div class="seg" role="group">' + itens.map(([k, n]) => '<button data-acao="' + acao + '" data-v="' + k + '" aria-pressed="' + (atual === k) + '">' + esc(n) + "</button>").join("") + "</div>";
  const kpi = (r, v, s, alerta) => '<div class="kpi' + (alerta ? " alerta-kpi" : "") + '"><span>' + r + "</span><b>" + v + "</b>" + (s ? "<small>" + s + "</small>" : "") + "</div>";
  const fotoB = (b, cls = "") => '<span class="av ' + cls + '">' + esc(iniciais(barbN(b))) + "</span>";
  const opDias = (atual) => Array.from({ length: 14 }, (_, i) => addD(new Date(), i)).filter((x) => !fechado(x)).map((x) => '<option value="' + ymd(x) + '"' + (ymd(x) === atual ? " selected" : "") + ">" + cap(diaTxt(x)) + "</option>").join("");
  const opAniv = (pre, dd, mm) => '<div class="campos-2"><div class="campo"><label for="' + pre + '-d">Aniversário: dia</label><select id="' + pre + '-d"><option value="">Dia</option>' +
    Array.from({ length: 31 }, (_, i) => "<option" + (dd === i + 1 ? " selected" : "") + ">" + (i + 1) + "</option>").join("") + '</select></div><div class="campo"><label for="' + pre + '-m">Mês</label><select id="' + pre + '-m"><option value="">Mês</option>' +
    MES.map((m, i) => '<option value="' + (i + 1) + '"' + (mm === i + 1 ? " selected" : "") + ">" + m + "</option>").join("") + "</select></div></div>";
  const anivTxt = (c) => (c.aniv_dia ? c.aniv_dia + " de " + MES[c.aniv_mes - 1] : "");

  function bloqueado(b, dia, m) {
    const l = barb(b)?.loja_id;
    return d().bloqueios.find((x) => (x.barbeiro_id === b || (!x.barbeiro_id && x.loja_id === l)) && dia >= x.de && dia <= x.ate && (!x.hora_ini || (m >= minDe("2000-01-01T" + x.hora_ini) && m < minDe("2000-01-01T" + x.hora_fim))));
  }
  function livres(b, dia, dur, ignorar) {
    const ocup = d().marcacoes.filter((m) => m.barbeiro_id === b && m.id !== ignorar && ["marcada", "chegou"].includes(m.estado) && ymd(new Date(m.inicio)) === dia);
    const agora = dia === ymd(new Date()) ? new Date().getHours() * 60 + new Date().getMinutes() : 0, r = [];
    for (let t = ABERTA[0]; t + dur <= ABERTA[1]; t += 15) {
      if (t < agora || (t < ALMOCO[1] && t + dur > ALMOCO[0]) || bloqueado(b, dia, t)) continue;
      if (ocup.some((m) => t < minDe(m.fim) && minDe(m.inicio) < t + dur)) continue;
      r.push(t);
    }
    return r;
  }

  /* ------------------------------------------------------------ vista */
  function vista(param) {
    if (param && TABS.some(([k]) => k === param)) A.tab = param;
    if (!visivel()) return '<div class="vazio"><h3>Sem acesso</h3><p>O back office da app é só para a equipa da empresa.</p></div>';
    if (A.estado === "por-carregar") carregar();
    let h = '<div class="cab"><div><div class="eyebrow neutro">Barbearias · App</div><h1>App da barbearia</h1><p class="sub-cab">Marcações das cinco lojas, clientes, avaliações, avisos e o que a app mostra.</p></div>' +
      (A.tab === "marcacoes" && A.estado === "pronto" ? '<div class="acts"><button class="btn pri" data-acao="abo-telefone">' + I.plus + "Marcar por telefone</button></div>" : "") + "</div>";
    const n = A.estado === "pronto" ? { marcacoes: d().espera.length, clientes: d().pedidos.filter((p) => p.estado === "por_tratar").length, avaliacoes: porResponder().length, reservas: d().reservas.filter((r) => r.estado === "reservado").length } : {};
    h += '<div class="tabs" role="tablist">' + TABS.map(([k, t]) => '<button class="tab" role="tab" data-acao="abo-tab" data-v="' + k + '" aria-selected="' + (A.tab === k) + '">' + t + (n[k] ? ' <span class="pill-at">' + n[k] + "</span>" : "") + "</button>").join("") + "</div>";
    if (A.estado === "erro") return h + (A.erro === "falta-script" ? '<div class="vazio"><h3>Falta preparar a base de dados</h3><p>Corre o script <code>supabase/73-app-barbearia.sql</code> no SQL Editor do Supabase.</p></div>'
      : '<div class="vazio"><h3>Não foi possível carregar</h3><p>' + esc(A.erro) + '</p><button class="btn sec" data-acao="abo-recarregar">Tentar outra vez</button></div>');
    if (A.estado !== "pronto") return h + '<div class="vazio"><p>A carregar…</p></div>';
    return h + '<div class="abo-v">' + ({ marcacoes: vMarcacoes, clientes: vClientes, avaliacoes: vAvaliacoes, avisos: vAvisos, conteudo: vConteudo, reservas: vReservas, numeros: vNumeros, registo: vRegisto }[A.tab] || vMarcacoes)() + "</div>";
  }

  function vMarcacoes() {
    let h = seg("abo-sub", A.sub, [["dia", "Dia"], ["espera", "Lista de espera" + (d().espera.length ? " (" + d().espera.length + ")" : "")], ["bloq", "Horas bloqueadas"]]);
    if (A.sub === "espera") return h + vEspera();
    if (A.sub === "bloq") return h + vBloq();
    const dt = dataDe(A.dia), hoje = A.dia === ymd(new Date());
    const doDia = d().marcacoes.filter((m) => ymd(new Date(m.inicio)) === A.dia && (A.loja === "todas" || m.loja_id === A.loja));
    const ativas = doDia.filter((m) => m.estado !== "desmarcada"), tel = ativas.filter((m) => m.origem === "telefone").length, fal = ativas.filter((m) => m.estado === "faltou").length;
    h += '<div class="abo-barra">' + seg("abo-loja", A.loja, [["todas", "Todas"], ...lojas().map((l) => [l.id, l.nome])]) +
      '<div class="abo-dia"><button class="btn sec" data-acao="abo-dia" data-v="-1" aria-label="Dia anterior">‹</button><b>' + (hoje ? "Hoje, " : "") + cap(diaTxt(dt)) + '</b><button class="btn sec" data-acao="abo-dia" data-v="1" aria-label="Dia seguinte">›</button>' + (hoje ? "" : '<button class="lnk" data-acao="abo-hoje">Hoje</button>') + "</div></div>";
    h += '<div class="kpis-mapa">' + kpi("Marcações", ativas.length) + kpi("Pela app", ativas.length - tel) + kpi("Por telefone", tel) + kpi("Faltas", fal, "", fal > 0) + "</div>";
    if (fechado(dt)) return h + '<div class="vazio"><h3>' + cap(DIAS[dt.getDay()]) + ': lojas fechadas</h3><p>Escolhe outro dia.</p></div>';
    if (A.loja === "todas") {
      if (!doDia.length) return h + '<div class="vazio"><h3>Sem marcações neste dia</h3></div>';
      return h + '<div class="tabela-scroll"><table class="crm-tabela"><thead><tr><th>Hora</th><th>Cliente</th><th>Serviço</th><th>Barbeiro</th><th>Loja</th><th>Origem</th><th>Estado</th></tr></thead><tbody>' +
        doDia.sort((a, b) => a.inicio.localeCompare(b.inicio)).map((m) => '<tr class="abo-linha" data-acao="abo-m" data-id="' + m.id + '"><td class="mono">' + min2h(minDe(m.inicio)) + "</td><td>" + esc(cliN(m.cliente_id)) + "</td><td>" + esc(serv(m.servico_id)?.nome || "") + (m.corte ? "<small>" + esc(m.corte) + "</small>" : "") +
          "</td><td>" + esc(barbN(m.barbeiro_id)) + "</td><td>" + esc(lojaN(m.loja_id)) + "</td><td>" + (m.origem === "app" ? "App" : "Telefone") + "</td><td>" + estChip(m.estado) + "</td></tr>").join("") + "</tbody></table></div>";
    }
    const bs = barbDe(A.loja);
    if (!bs.length) return h + '<div class="vazio"><h3>Sem barbeiros nesta loja</h3><p>Junta-os em Conteúdo da app.</p></div>';
    h += '<div class="abo-grade" style="--cols:' + bs.length + '"><div class="abo-horas">' + Array.from({ length: (FECHA - ABRE) / 60 + 1 }, (_, i) => '<span style="top:' + i * 60 * PX + 'px">' + min2h(ABRE + i * 60) + "</span>").join("") + "</div>";
    for (const b of bs) {
      const doB = doDia.filter((m) => m.barbeiro_id === b.id);
      h += '<div class="abo-col"><button class="abo-cb" data-acao="abo-barbeiro" data-b="' + b.id + '">' + fotoB(b.id) + "<span><b>" + esc(b.nome) + "</b><small>" + doB.filter((m) => m.estado !== "desmarcada").length + ' marcações</small></span></button><div class="abo-corpo" style="height:' + (FECHA - ABRE) * PX + 'px">';
      h += '<div class="abo-almoco" style="top:' + (ALMOCO[0] - ABRE) * PX + "px;height:" + (ALMOCO[1] - ALMOCO[0]) * PX + 'px">Almoço</div>';
      for (const x of d().bloqueios.filter((x) => (x.barbeiro_id === b.id || (!x.barbeiro_id && x.loja_id === A.loja)) && A.dia >= x.de && A.dia <= x.ate)) {
        const a = x.hora_ini ? minDe("2000-01-01T" + x.hora_ini) : ABRE, z = x.hora_fim ? minDe("2000-01-01T" + x.hora_fim) : FECHA;
        h += '<div class="abo-bloq" style="top:' + (a - ABRE) * PX + "px;height:" + (z - a) * PX + 'px">' + esc(x.motivo) + "</div>";
      }
      for (const m of doB) {
        const c = cli(m.cliente_id), f = res(m.cliente_id).faltas, ini = minDe(m.inicio), dur = minDe(m.fim) - ini;
        h += '<button class="abo-m ' + m.estado + (m.origem === "telefone" ? " tel" : "") + '" data-acao="abo-m" data-id="' + m.id + '" style="top:' + (ini - ABRE) * PX + "px;height:" + (dur * PX - 3) + 'px"><b>' + min2h(ini) + " " + esc(c?.nome || "") + "</b><small>" + esc(serv(m.servico_id)?.nome || "") +
          (m.corte ? " · " + esc(m.corte) : "") + (m.estado === "faltou" ? " · <em>Faltou</em>" : m.estado === "desmarcada" ? " · <em>Desmarcada</em>" : f >= 2 ? " · <em>" + f + " faltas</em>" : "") + "</small></button>";
      }
      h += "</div></div>";
    }
    return h + '</div><p class="muted abo-leg"><span class="abo-sw"></span>App <span class="abo-sw tel"></span>Telefone <span class="abo-sw feito"></span>Concluída <span class="abo-sw mau"></span>Faltou ou desmarcada. Toca no nome do barbeiro para desmarcar o dia todo.</p>';
  }
  function vEspera() {
    const l = d().espera;
    if (!l.length) return '<div class="vazio"><h3>Ninguém à espera</h3><p>Quando um cliente não encontra hora, entra aqui. Se alguém desmarcar, a app avisa o primeiro da lista.</p></div>';
    return '<p class="muted" style="margin:0">Quando uma hora fica livre, a app avisa sozinha o primeiro da lista para aquele barbeiro e dia. Aqui podes oferecer uma hora à mão.</p><div class="tabela-scroll"><table class="crm-tabela"><thead><tr><th>Cliente</th><th>Loja</th><th>Barbeiro</th><th>Dia</th><th>Quando</th><th>Na lista</th><th></th></tr></thead><tbody>' +
      l.map((w) => "<tr><td>" + esc(cliN(w.cliente_id)) + "<small>" + telTxt(cli(w.cliente_id)?.telefone) + "</small></td><td>" + esc(lojaN(w.loja_id)) + "</td><td>" + (w.barbeiro_id ? esc(barbN(w.barbeiro_id)) : "Qualquer") + "</td><td>" + cap(diaTxt(w.dia)) + "</td><td>" + esc(w.janela) + "</td><td>" + haQuanto(w.criado_em) +
        '</td><td class="abo-acts"><button class="btn sec" data-acao="abo-oferecer" data-id="' + w.id + '">Marcar</button><button class="lnk" data-acao="abo-tirar-espera" data-id="' + w.id + '">Tirar</button></td></tr>').join("") + "</tbody></table></div>";
  }
  function vBloq() {
    const l = d().bloqueios.slice().sort((a, b) => a.de.localeCompare(b.de));
    return '<div class="abo-linha-acts"><p class="muted" style="margin:0">Folgas, férias, formação e dias em que a loja fecha. Nessas horas a app não deixa marcar.</p><button class="btn pri" data-acao="abo-novo-bloq">' + I.plus + "Bloquear horas</button></div>" +
      (l.length ? '<div class="tabela-scroll"><table class="crm-tabela"><thead><tr><th>Quem</th><th>De</th><th>Até</th><th>Horas</th><th>Motivo</th><th></th></tr></thead><tbody>' +
        l.map((x) => "<tr><td>" + (x.barbeiro_id ? esc(barbN(x.barbeiro_id)) + "<small>" + esc(lojaN(barb(x.barbeiro_id)?.loja_id)) + "</small>" : "Loja inteira<small>" + esc(lojaN(x.loja_id)) + "</small>") + "</td><td>" + cap(diaTxt(x.de)) + "</td><td>" + cap(diaTxt(x.ate)) + "</td><td>" +
          (x.hora_ini ? x.hora_ini.slice(0, 5) + " às " + x.hora_fim.slice(0, 5) : "Dia todo") + "</td><td>" + esc(x.motivo) + '</td><td class="abo-acts"><button class="lnk" data-acao="abo-tirar-bloq" data-id="' + x.id + '">Tirar</button></td></tr>').join("") + "</tbody></table></div>"
        : '<div class="vazio"><h3>Nada bloqueado</h3></div>');
  }

  function vClientes() {
    const ped = d().pedidos.filter((p) => p.estado === "por_tratar").length;
    let h = seg("abo-subc", A.subC, [["todos", "Todos"], ["faltas", "Com faltas"], ["pedidos", "Pedidos de dados" + (ped ? " (" + ped + ")" : "")]]);
    if (A.subC === "pedidos") {
      if (!d().pedidos.length) return h + '<div class="vazio"><h3>Sem pedidos</h3><p>Os pedidos de exportar ou apagar dados feitos na app aparecem aqui.</p></div>';
      return h + '<p class="muted" style="margin:0">Pedidos feitos pelos clientes na app (RGPD). Tens de responder no prazo de 1 mês.</p><div class="tabela-scroll"><table class="crm-tabela"><thead><tr><th>Cliente</th><th>Pedido</th><th>Feito</th><th>Estado</th><th></th></tr></thead><tbody>' +
        d().pedidos.map((p) => "<tr><td>" + esc(cliN(p.cliente_id)) + "</td><td>" + (p.tipo === "apagar" ? "Apagar a conta" : "Exportar os meus dados") + "</td><td>" + haQuanto(p.criado_em) + "</td><td>" + (p.estado === "por_tratar" ? chip("Por tratar", "mau") : chip("Tratado", "feito")) +
          '</td><td class="abo-acts">' + (p.estado === "por_tratar" ? '<button class="btn sec" data-acao="abo-pedido" data-id="' + p.id + '">Marcar como tratado</button>' : "") + "</td></tr>").join("") + "</tbody></table></div>";
    }
    h += '<div class="abo-pq"><span>' + I.lupa + '</span><input id="abo-q" placeholder="Procurar por nome ou telemóvel" value="' + esc(A.q) + '" autocomplete="off"></div>';
    const q = A.q.toLowerCase().replace(/\s/g, "");
    let l = d().clientes.filter((c) => !q || c.nome.toLowerCase().replace(/\s/g, "").includes(q) || String(c.telefone).includes(q));
    if (A.subC === "faltas") l = l.filter((c) => res(c.id).faltas > 0).sort((a, b) => res(b.id).faltas - res(a.id).faltas);
    const total = l.length; l = l.slice(0, 50);
    if (!total) return h + '<div class="vazio"><h3>Nenhum cliente encontrado</h3><p>Confirma o nome ou o número. Para um cliente novo, usa «Marcar por telefone».</p></div>';
    return h + '<p class="muted" style="margin:0">' + (total > 50 ? "A mostrar 50 de " + total + ". Procura pelo nome ou pelo telemóvel." : total + (total === 1 ? " cliente" : " clientes")) + "</p>" +
      '<div class="tabela-scroll"><table class="crm-tabela"><thead><tr><th>Cliente</th><th>Loja e barbeiro</th><th>Última visita</th><th class="n">Visitas</th><th class="n">Pontos</th><th>Faltas</th><th>App</th></tr></thead><tbody>' +
      l.map((c) => { const r = res(c.id); return '<tr class="abo-linha" data-acao="abo-c" data-id="' + c.id + '"><td>' + esc(c.nome) + "<small>" + telTxt(c.telefone) + "</small></td><td>" + esc(lojaN(c.loja_id)) + "<small>" + esc(barbN(c.barbeiro_id)) + "</small></td><td>" + (r.ultima ? cap(diaTxt(ymd(new Date(r.ultima)))) : '<span class="muted">—</span>') +
        '</td><td class="n mono">' + r.visitas + '</td><td class="n mono">' + r.pontos + "</td><td>" + faltasChip(r.faltas) + "</td><td>" + (c.tem_app ? "Sim" : '<span class="muted">Só telefone</span>') + "</td></tr>"; }).join("") + "</tbody></table></div>";
  }

  function vAvaliacoes() {
    const todas = d().avaliacoes, por = porResponder(), mes = todas.filter((a) => Date.now() - new Date(a.criado_em) < 30 * 864e5);
    const media = mes.length ? (mes.reduce((s, a) => s + a.nota, 0) / mes.length).toFixed(1).replace(".", ",") : "—";
    let h = '<div class="kpis-mapa">' + kpi("Nota média (30 dias)", media) + kpi("Por responder", por.length, "notas de 1 a 3", por.length > 0) + kpi("Avaliações (30 dias)", mes.length) + kpi("Foram ao Google", mes.filter((a) => a.abriu_google).length, "depois de nota 4 ou 5") + "</div>";
    h += seg("abo-filtro-aval", A.filtroAval, [["responder", "Por responder"], ["todas", "Todas"]]);
    const l = A.filtroAval === "responder" ? por : todas;
    if (!l.length) return h + '<div class="vazio"><h3>Tudo respondido</h3><p>Quando um cliente der nota de 1 a 3, aparece aqui.</p></div>';
    return h + '<div class="abo-avals">' + l.map((a) => {
      const c = cli(a.cliente_id);
      return '<article class="cartao-sec abo-aval"><div class="abo-aval-cab">' + estrelas(a.nota) + "<span><b>" + esc(c?.nome || "") + "</b><small>" + esc(barbN(a.barbeiro_id)) + " · " + esc(lojaN(a.loja_id)) + " · " + haQuanto(a.criado_em) + "</small></span>" + (a.abriu_google ? chip("Abriu o Google", "feito") : "") + "</div>" +
        (a.texto ? "<p>" + esc(a.texto) + "</p>" : '<p class="muted">Sem comentário.</p>') +
        (a.resposta ? '<div class="abo-resp"><small>Resposta da loja · o cliente vê na app</small>' + esc(a.resposta) + "</div>"
          : a.nota <= 3 ? '<div class="campo"><label for="abo-r-' + a.id + '">Resposta ao cliente (vê na app)</label><textarea id="abo-r-' + a.id + '" rows="2" placeholder="Ex.: Pedimos desculpa pela espera, ' + esc((c?.nome || "").split(" ")[0]) + '. Na próxima…"></textarea></div><div class="acts"><button class="btn pri" data-acao="abo-responder" data-id="' + a.id + '">Enviar resposta</button><button class="btn sec" data-acao="abo-c" data-id="' + a.cliente_id + '">Ver ficha</button></div>' : "") +
        "</article>";
    }).join("") + "</div>";
  }

  function vAvisos() {
    const cfg = d().config, s0 = new Date(); s0.setHours(0, 0, 0, 0); s0.setDate(s0.getDate() - ((s0.getDay() + 6) % 7));
    const semana = d().avisos.filter((a) => new Date(a.enviado_em) >= s0).length, pode = semana < cfg.max_avisos_semana;
    let h = '<p class="muted" style="margin:0">Novidades para o telemóvel, só para quem aceitou receber. No máximo ' + cfg.max_avisos_semana + " por semana, além dos lembretes e avisos de serviço.</p>";
    h += '<div class="abo-av"><form class="cartao-sec form" id="form-abo-aviso" novalidate><h3>Novo aviso ' + chip("Esta semana: " + semana + " de " + cfg.max_avisos_semana, pode ? "" : "mau") + "</h3>" +
      '<div class="campo"><label for="abo-av-seg">Para quem</label><select id="abo-av-seg">' + SEGMENTOS.map(([k, n]) => '<option value="' + k + '">' + n + "</option>").join("") + "</select></div>" +
      '<div class="campo" id="abo-av-loja-c" hidden><label for="abo-av-loja">Loja</label><select id="abo-av-loja">' + lojas().map((l) => '<option value="' + l.id + '">' + esc(l.nome) + "</option>").join("") + "</select></div>" +
      '<div class="campo"><label for="abo-av-tit">Título</label><input id="abo-av-tit" maxlength="40" placeholder="Ex.: Vagas amanhã de manhã" autocomplete="off"></div>' +
      '<div class="campo"><label for="abo-av-txt">Texto <span class="muted" id="abo-av-cont">0 de 120</span></label><textarea id="abo-av-txt" maxlength="120" rows="3" placeholder="Ex.: A Madalena tem horas livres amanhã entre as 10:00 e as 12:00. Marca na app."></textarea></div>' +
      '<div class="acts"><button class="btn pri" type="submit"' + (pode ? "" : " disabled") + ">Enviar aviso</button>" + (pode ? "" : '<span class="muted">O próximo pode sair na segunda.</span>') + "</div></form>" +
      '<div class="abo-tel"><div class="abo-tel-ecra"><span class="abo-tel-h">9:41</span><div class="abo-noti"><span class="abo-noti-i">26</span><div><span><b>26 de Junho</b><small>agora</small></span><b id="abo-pv-tit">Título do aviso</b><p id="abo-pv-txt">O texto aparece aqui.</p></div></div></div><small class="muted">Assim aparece no ecrã bloqueado.</small></div></div>';
    h += '<h3 class="abo-h3">Automáticos</h3><form class="cartao-sec form" id="form-abo-auto" novalidate>' +
      '<label class="chk-txt"><input type="checkbox" id="abo-lemb"' + (cfg.lembrete_ligado ? " checked" : "") + '> <span><b>Lembrete da marcação</b> na véspera, às <input class="inp mini" id="abo-lemb-h" type="time" value="' + esc(String(cfg.lembrete_hora).slice(0, 5)) + '">. Pela app, ou por SMS para quem não tem a app.</span></label>' +
      '<label class="chk-txt"><input type="checkbox" id="abo-par"' + (cfg.parabens_ligado ? " checked" : "") + '> <span><b>Parabéns</b> no dia de anos, às <input class="inp mini" id="abo-par-h" type="time" value="' + esc(String(cfg.parabens_hora).slice(0, 5)) + '">, a quem indicou o aniversário e aceitou (' + d().clientes.filter((c) => c.aceita_parabens && c.aniv_mes === new Date().getMonth() + 1).length + " este mês).</span></label>" +
      '<div class="campos-2"><div class="campo"><label for="abo-par-of">Oferta de aniversário</label><select id="abo-par-of">' + [...d().premios.map((p) => p.nome), "10% no corte", "Sem oferta, só os parabéns"].map((o) => "<option" + (o === cfg.parabens_oferta ? " selected" : "") + ">" + esc(o) + "</option>").join("") +
      '</select></div><div class="campo"><label for="abo-par-val">Válida durante (dias)</label><input id="abo-par-val" inputmode="numeric" value="' + cfg.parabens_validade_dias + '"></div></div>' +
      '<p class="muted" style="margin:0" id="abo-par-pv">' + esc(textoParabens(cfg.parabens_oferta, cfg.parabens_validade_dias)) + "</p>" +
      '<div class="acts"><button class="btn pri" type="submit">Guardar</button><span class="muted">Não contam para o limite semanal. Cada SMS tem custo.</span></div></form>';
    h += '<h3 class="abo-h3">Enviados</h3>' + (d().avisos.length ? '<div class="tabela-scroll"><table class="crm-tabela"><thead><tr><th>Quando</th><th>Aviso</th><th>Para</th><th class="n">Chegou a</th></tr></thead><tbody>' +
      d().avisos.map((a) => { const [sg, lj] = a.segmento.split(":"); return "<tr><td>" + haQuanto(a.enviado_em) + "</td><td><b>" + esc(a.titulo) + "</b><small>" + esc(a.texto) + "</small></td><td>" + esc((SEGMENTOS.find(([k]) => k === sg) || [, sg])[1]) + (lj ? " · " + esc(lojaN(lj)) : "") + '</td><td class="n mono">' + a.alcance + "</td></tr>"; }).join("") + "</tbody></table></div>"
      : '<div class="vazio"><p>Ainda nenhum aviso enviado.</p></div>');
    return h + vMensagens();
  }
  const TIPO_MSG = { confirmacao: "Confirmação", lembrete: "Lembrete", desmarcacao: "Desmarcação", mudanca: "Mudança de hora", vaga: "Vaga", parabens: "Parabéns", aviso: "Aviso", resposta: "Resposta", pronto: "Reserva pronta" };
  const ESTADO_MSG = { por_enviar: ["Por enviar", ""], a_enviar: ["A enviar", ""], enviada: ["Enviada", "ok"], falhou: ["Falhou", "mau"], cancelada: ["Não enviada", "feito"] };
  function vMensagens() {
    const l = d().mensagens || [], hoje = ymd(new Date());
    const sms = l.filter((m) => m.estado === "enviada" && m.ref !== "teste" && m.canal_usado === "sms" && m.enviada_em && ymd(new Date(m.enviada_em)) === hoje).length;
    const fila = l.filter((m) => m.estado === "por_enviar" || m.estado === "a_enviar").length, falhas = l.filter((m) => m.estado === "falhou").length;
    let h = '<h3 class="abo-h3">Mensagens aos clientes</h3><p class="muted" style="margin:0">Lembretes, desmarcações, mudanças de hora e parabéns. Saem a cada 10 minutos, por SMS para quem não tem a app, só entre as 9:00 e as 21:00.</p>' +
      '<div class="kpis-mapa">' + kpi("Por enviar", fila) + kpi("SMS hoje", sms) + kpi("Falharam", falhas, "nas últimas 100", falhas > 0) + "</div>";
    if (!l.length) return h + '<div class="vazio"><p>Ainda nenhuma mensagem.</p></div>';
    return h + '<div class="tabela-scroll"><table class="crm-tabela"><thead><tr><th>Quando</th><th>Cliente</th><th>Mensagem</th><th>Canal</th><th>Estado</th></tr></thead><tbody>' +
      l.slice(0, 30).map((m) => { const e = m.estado === "enviada" && m.ref === "teste" ? ["Teste: não saiu", "aviso"] : ESTADO_MSG[m.estado] || [m.estado, ""];
        return "<tr><td>" + haQuanto(m.enviada_em || m.criado_em) + "</td><td>" + esc(cliN(m.cliente_id)) + "</td><td><b>" + esc(TIPO_MSG[m.tipo] || m.tipo) + "</b><small>" + esc(m.texto) + "</small></td><td>" + ((m.canal_usado || m.canal) === "app" ? "App" : "SMS") +
          "</td><td>" + chip(e[0], e[1]) + (m.erro && m.estado !== "enviada" ? "<small>" + esc(m.erro) + "</small>" : "") + "</td></tr>"; }).join("") + "</tbody></table></div>";
  }
  const textoParabens = (of, dias) => "«Parabéns, Rui! " + (/^sem oferta/i.test(of) ? "Um abraço de toda a equipa.»" : "Hoje tens " + of.toLowerCase() + ". Válido " + dias + " dias.»");

  function vConteudo() {
    let h = seg("abo-subt", A.subT, [["servicos", "Serviços e preços"], ["cortes", "Cortes"], ["pontos", "Pontos e prémios"], ["destaques", "Destaques do Início"], ["barbeiros", "Barbeiros"]]);
    const lj = A.loja === "todas" ? lojas()[0].id : A.loja;
    if (A.subT === "servicos") {
      return h + '<div class="abo-barra">' + seg("abo-loja", lj, lojas().map((l) => [l.id, l.nome])) + "</div>" +
        '<form id="form-abo-precos" data-loja="' + lj + '" novalidate><div class="tabela-scroll"><table class="crm-tabela abo-curta"><thead><tr><th>Serviço</th><th class="n">Duração (min)</th><th class="n">Preço (€)</th><th>Na app</th></tr></thead><tbody>' +
        d().servicos.map((s) => { const p = preco(lj, s.id) || { minutos: 30, preco: 0, visivel: false };
          return "<tr><td>" + esc(s.nome) + '</td><td class="n"><input class="inp mini n" name="min-' + s.id + '" value="' + p.minutos + '" inputmode="numeric"></td><td class="n"><input class="inp mini n" name="eur-' + s.id + '" value="' + String(p.preco).replace(".", ",") + '" inputmode="decimal"></td><td><label class="chk-txt"><input type="checkbox" name="vis-' + s.id + '"' + (p.visivel ? " checked" : "") + "> Visível</label></td></tr>"; }).join("") +
        '</tbody></table></div><div class="acts"><button class="btn pri" type="submit">Guardar ' + esc(lojaN(lj)) + "</button></div></form>";
    }
    if (A.subT === "cortes") {
      return h + '<p class="muted" style="margin:0">Cada corte tem a tendência, as fotos a 360° (36 à volta) e quantos dias aguenta, para o lembrete do próximo corte. Só aparece na app com as 36 fotos.</p>' +
        '<form id="form-abo-cortes" novalidate><div class="tabela-scroll"><table class="crm-tabela"><thead><tr><th>Corte</th><th>Tendência</th><th class="n">Lembrete (dias)</th><th>Fotos 360°</th><th>Na app</th></tr></thead><tbody>' +
        d().cortes.map((c) => '<tr><td><input class="inp" name="nome-' + c.id + '" value="' + esc(c.nome) + '"></td><td><select class="sel mini" name="tend-' + c.id + '">' + ["Fade", "Texturizado", "Clássico", "Médio"].map((t) => "<option" + (t === c.tendencia ? " selected" : "") + ">" + t + "</option>").join("") +
          '</select></td><td class="n"><input class="inp mini n" name="dias-' + c.id + '" value="' + c.dias_lembrete + '" inputmode="numeric"></td><td>' + (c.fotos >= 36 ? chip("36 de 36", "feito") : c.fotos ? chip(c.fotos + " de 36", "aviso") : chip("Sem fotos", "mau")) +
          '</td><td><label class="chk-txt"><input type="checkbox" name="vis-' + c.id + '"' + (c.visivel ? " checked" : "") + (c.fotos >= 36 ? "" : " disabled") + "> Visível</label></td></tr>").join("") +
        '</tbody></table></div><div class="acts"><button class="btn pri" type="submit">Guardar</button><button class="btn sec" type="button" data-acao="abo-novo-corte">' + I.plus + "Novo corte</button></div></form>";
    }
    if (A.subT === "pontos") {
      const cfg = d().config;
      return h + '<form id="form-abo-pontos" novalidate><div class="abo-2"><section class="cartao-sec"><h3>Prémios</h3><table class="crm-tabela abo-curta"><thead><tr><th>Prémio</th><th class="n">Pontos</th></tr></thead><tbody>' +
        d().premios.map((p) => "<tr><td>" + esc(p.nome) + '</td><td class="n"><input class="inp mini n" name="pr-' + p.id + '" value="' + p.pontos + '" inputmode="numeric"></td></tr>').join("") + "</tbody></table></section>" +
        '<section class="cartao-sec"><h3>Como se ganham pontos</h3><table class="crm-tabela abo-curta"><thead><tr><th>Ação</th><th class="n">Pontos</th></tr></thead><tbody>' +
        d().ganhar.map((g) => "<tr><td>" + esc(g.nome) + '</td><td class="n"><input class="inp mini n" name="ga-' + g.id + '" value="' + g.pontos + '" inputmode="numeric"></td></tr>').join("") + "</tbody></table><p>Os pontos valem " + cfg.validade_pontos_meses + " meses.</p></section></div>" +
        '<section class="cartao-sec"><h3>Raspadinha</h3><p>A cada ' + cfg.visitas_raspadinha + ' visitas o cliente raspa na app. O prémio é o mesmo para todos (não é um jogo de sorte).</p><div class="campo" style="max-width:320px"><label for="abo-rasp">Prémio da raspadinha</label><select id="abo-rasp">' +
        d().premios.map((p) => "<option" + (p.nome === cfg.premio_raspadinha ? " selected" : "") + ">" + esc(p.nome) + "</option>").join("") + '</select></div></section><div class="acts"><button class="btn pri" type="submit">Guardar</button></div></form>';
    }
    if (A.subT === "barbeiros") {
      return h + '<p class="muted" style="margin:0">Os barbeiros que aparecem na app e na grelha das marcações.</p><div class="tabela-scroll"><table class="crm-tabela abo-curta"><thead><tr><th>Barbeiro</th><th>Loja</th><th>Na app</th></tr></thead><tbody>' +
        d().barbeiros.map((b) => "<tr><td>" + esc(b.nome) + "</td><td>" + esc(lojaN(b.loja_id)) + '</td><td><label class="chk-txt"><input type="checkbox" data-abo-barb="' + b.id + '"' + (b.ativo ? " checked" : "") + "> Ativo</label></td></tr>").join("") + "</tbody></table></div>" +
        '<form class="cartao-sec form" id="form-abo-barb" novalidate><h3>Juntar barbeiro</h3><div class="campos-2"><div class="campo"><label for="abo-nb">Nome</label><input id="abo-nb" autocomplete="off"></div><div class="campo"><label for="abo-nbl">Loja</label><select id="abo-nbl">' +
        lojas().map((l) => '<option value="' + l.id + '">' + esc(l.nome) + "</option>").join("") + '</select></div></div><div class="acts"><button class="btn pri" type="submit">Juntar</button></div></form>';
    }
    return h + '<p class="muted" style="margin:0">Os cartões que aparecem no Início da app, por esta ordem.</p><div class="abo-dest">' +
      d().destaques.map((x, i) => '<div class="cartao-sec abo-dest-i"><span class="mono muted">' + (i + 1) + "</span><span><b>" + esc(x.titulo) + "</b><small>" + esc(x.subtitulo || "") + "</small></span>" + chip(x.ativo ? "Ativo" : "Desligado", x.ativo ? "feito" : "") +
        '<span class="abo-acts"><button class="lnk" data-acao="abo-dest-lig" data-id="' + x.id + '">' + (x.ativo ? "Desligar" : "Ligar") + '</button><button class="lnk" data-acao="abo-dest-apagar" data-id="' + x.id + '">Apagar</button></span></div>').join("") +
      '</div><form class="cartao-sec form" id="form-abo-dest" novalidate><h3>Novo destaque</h3><div class="campos-2"><div class="campo"><label for="abo-dt">Título</label><input id="abo-dt" maxlength="40" autocomplete="off"></div><div class="campo"><label for="abo-ds">Subtítulo</label><input id="abo-ds" maxlength="60" autocomplete="off"></div></div><div class="acts"><button class="btn pri" type="submit">Juntar</button></div></form>';
  }

  function vReservas() {
    const l = d().reservas;
    if (!l.length) return '<div class="vazio"><h3>Sem reservas</h3><p>Os produtos reservados na app para levantar na loja aparecem aqui.</p></div>';
    return '<div class="tabela-scroll"><table class="crm-tabela"><thead><tr><th>Cliente</th><th>Produto</th><th>Loja</th><th>Feita</th><th>Pagamento</th><th>Estado</th><th></th></tr></thead><tbody>' +
      l.map((r) => "<tr><td>" + esc(cliN(r.cliente_id)) + "</td><td>" + r.quantidade + " × " + esc(r.produto) + "</td><td>" + esc(lojaN(r.loja_id)) + "</td><td>" + haQuanto(r.criado_em) + "</td><td>" + (r.junto_corte ? "Junto com o corte" : "Na loja") + "</td><td>" + chip(RESERVA[r.estado][0], RESERVA[r.estado][1]) + '</td><td class="abo-acts">' +
        (r.estado === "reservado" ? '<button class="btn sec" data-acao="abo-reserva" data-id="' + r.id + '" data-v="pronto">Está pronto</button>' : r.estado === "pronto" ? '<button class="btn sec" data-acao="abo-reserva" data-id="' + r.id + '" data-v="levantado">Levantou</button>' : "") + "</td></tr>").join("") +
      '</tbody></table></div><p class="muted" style="margin:0">«Está pronto» avisa o cliente na app. O stock da loja continua a ser contado em Lojas.</p>';
  }

  function vNumeros() {
    const desde = Date.now() - 30 * 864e5, l = d().marcacoes.filter((m) => new Date(m.inicio) >= desde && new Date(m.inicio) <= Date.now() && m.estado !== "desmarcada");
    const app = l.filter((m) => m.origem === "app").length, fal = l.filter((m) => m.estado === "faltou").length, novos = d().clientes.filter((c) => new Date(c.criado_em) >= desde).length;
    const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
    let h = '<p class="muted" style="margin:0">Últimos 30 dias, todas as lojas.</p><div class="kpis-mapa">' + kpi("Marcações", l.length) + kpi("Pela app", pct(app, l.length) + "%", "o resto por telefone") + kpi("Faltas", fal, pct(fal, l.length) + "% das marcações", fal > 0) + kpi("Clientes novos", novos) + "</div>";
    const horasAbertas = 21 * ((ABERTA[1] - ABERTA[0] - (ALMOCO[1] - ALMOCO[0])) / 60); // ~21 dias abertos em 30 (terça a sábado)
    const occ = d().barbeiros.filter((b) => b.ativo).map((b) => [b, Math.min(100, Math.round(l.filter((m) => m.barbeiro_id === b.id).reduce((s, m) => s + (new Date(m.fim) - new Date(m.inicio)) / 36e5, 0) / horasAbertas * 100))]).sort((a, b) => b[1] - a[1]);
    h += '<section class="cartao-sec"><h3>Ocupação por barbeiro</h3><p>Horas marcadas sobre as horas abertas (cerca de 21 dias abertos).</p><div class="abo-barras">' +
      occ.map(([b, v]) => '<div class="abo-bar"><span>' + esc(b.nome) + "<small>" + esc(lojaN(b.loja_id)) + '</small></span><i><b style="width:' + v + '%"></b></i><span class="mono">' + v + "%</span></div>").join("") + "</div></section>";
    const cortes = {}; l.forEach((m) => { if (m.corte) cortes[m.corte] = (cortes[m.corte] || 0) + 1; });
    h += '<div class="abo-2"><section class="cartao-sec"><h3>Por loja</h3><table class="crm-tabela abo-curta"><thead><tr><th>Loja</th><th class="n">Marcações</th><th class="n">Faltas</th><th class="n">Nota</th></tr></thead><tbody>' +
      lojas().map((lj) => { const x = l.filter((m) => m.loja_id === lj.id), av = d().avaliacoes.filter((a) => a.loja_id === lj.id);
        return "<tr><td>" + esc(lj.nome) + '</td><td class="n mono">' + x.length + '</td><td class="n mono">' + pct(x.filter((m) => m.estado === "faltou").length, x.length) + '%</td><td class="n mono">' + (av.length ? (av.reduce((s, a) => s + a.nota, 0) / av.length).toFixed(1).replace(".", ",") : "—") + "</td></tr>"; }).join("") +
      '</tbody></table></section><section class="cartao-sec"><h3>Cortes mais escolhidos na app</h3>' + (Object.keys(cortes).length ? '<table class="crm-tabela abo-curta"><tbody>' + Object.entries(cortes).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, v]) => "<tr><td>" + esc(n) + '</td><td class="n mono">' + v + "</td></tr>").join("") + "</tbody></table>" : "<p>Ainda sem cortes escolhidos.</p>") + "</section></div>";
    return h;
  }
  function vRegisto() {
    const l = d().registo;
    if (!l.length) return '<div class="vazio"><h3>Ainda nada</h3><p>Cada desmarcação, falta perdoada, ponto ajustado e aviso enviado fica aqui, com quem fez.</p></div>';
    return '<div class="tabela-scroll"><table class="crm-tabela"><thead><tr><th>Quando</th><th>Quem</th><th>O quê</th></tr></thead><tbody>' +
      l.map((r) => "<tr><td>" + haQuanto(r.criado_em) + "</td><td>" + esc(ctx.nomeDe(r.quem) || "—") + "</td><td>" + esc(r.acao) + "</td></tr>").join("") + "</tbody></table></div>";
  }

  /* ------------------------------------------------------------ painéis */
  const mold = (c, pe, largo) => '<div class="veu" data-acao="fechar"></div><aside class="painel' + (largo ? " largo" : "") + '" role="dialog" aria-label="App da barbearia" data-marca="barbearia"><div class="p-scroll abo-p">' + c + "</div>" + (pe ? '<div class="p-pe">' + pe + "</div>" : "") + "</aside>";
  const topo = (m) => '<div class="p-topo"><span class="migalha"><i></i>' + m + '</span><button class="ib" data-acao="fechar" aria-label="Fechar">' + I.x + "</button></div>";
  function painel(a) {
    if (A.estado !== "pronto") return mold(topo("App da barbearia") + '<div class="vazio"><p>A carregar…</p></div>');
    if (a.tipo === "abo-m") return pMarcacao(a);
    if (a.tipo === "abo-c") return pCliente(a);
    if (a.tipo === "abo-tel") return pTelefone(a);
    if (a.tipo === "abo-barb") return pBarbeiro(a);
    if (a.tipo === "abo-bloq") return pBloq();
    return "";
  }
  function pMarcacao(a) {
    const m = marc(a.id); if (!m) return mold(topo("Marcações") + '<div class="vazio"><h3>Marcação indisponível</h3></div>');
    const c = cli(m.cliente_id), s = serv(m.servico_id), f = res(m.cliente_id).faltas, ativa = ["marcada", "chegou"].includes(m.estado);
    let h = topo("Marcações / " + esc(lojaN(m.loja_id))) + '<div class="abo-pm">' + fotoB(m.barbeiro_id, "g") + "<div><h2>" + esc(c?.nome || "") + "</h2><p>" + cap(diaTxt(ymd(new Date(m.inicio)))) + ", " + min2h(minDe(m.inicio)) + " às " + min2h(minDe(m.fim)) + "</p></div>" + estChip(m.estado) + "</div>";
    h += '<dl class="abo-dl"><dt>Serviço</dt><dd>' + esc(s?.nome || "") + (m.preco != null ? ", " + String(m.preco).replace(".", ",") + " €" : "") + "</dd><dt>Corte escolhido</dt><dd>" + (m.corte ? esc(m.corte) : '<span class="muted">Nenhum</span>') + "</dd><dt>Barbeiro</dt><dd>" + esc(barbN(m.barbeiro_id)) +
      "</dd><dt>Feita</dt><dd>" + (m.origem === "app" ? "Na app" : "Por telefone, pela equipa") + "</dd><dt>Telemóvel</dt><dd>" + telTxt(c?.telefone) + (c?.tem_app ? "" : " · sem app: avisos por SMS") + "</dd><dt>Faltas</dt><dd>" + faltasChip(f) + '</dd><dt>Observações</dt><dd class="muted">Só o barbeiro do cliente as vê.</dd></dl>';
    if (m.estado === "desmarcada" && m.motivo) h += '<div class="abo-resp"><small>Desmarcada ' + (m.desmarcada_por === "cliente" ? "pelo cliente" : "pela empresa") + "</small>" + esc(m.motivo) + "</div>";
    if (a.desmarcar && ativa) {
      h += '<form class="cartao-sec form" id="form-abo-desm" data-id="' + m.id + '" novalidate><h3>Desmarcar</h3><div class="campo"><label for="abo-dm-mot">Motivo (o cliente vê)</label><select id="abo-dm-mot">' + MOTIVOS.map((x) => "<option>" + x + "</option>").join("") + "</select></div>" +
        '<label class="chk-txt"><input type="checkbox" id="abo-dm-prop" checked> Propor ao cliente outras horas com ' + esc(barbN(m.barbeiro_id)) + "</label><p>" + (c?.tem_app ? "O cliente recebe o aviso na app." : "Este cliente não tem a app: recebe o aviso por SMS.") + " Desmarcar pela empresa nunca conta como falta.</p>" +
        '<div class="acts"><button class="btn pri abo-perigo" type="submit">Desmarcar</button><button class="btn sec" type="button" data-acao="abo-nao">Voltar</button></div></form>';
      return mold(h);
    }
    if (a.mudar && m.estado === "marcada") {
      const dia = a.mdia || ymd(new Date(m.inicio)), l = livres(m.barbeiro_id, dia, minDe(m.fim) - minDe(m.inicio), m.id);
      h += '<section class="cartao-sec"><h3>Mudar para</h3><div class="campo"><label for="abo-md">Dia</label><select id="abo-md">' + opDias(dia) + "</select></div>" +
        (l.length ? '<div class="abo-horasl">' + l.slice(0, 30).map((t) => '<button class="btn sec" data-acao="abo-mudar-para" data-t="' + t + '">' + min2h(t) + "</button>").join("") + "</div>" : '<p class="muted">Sem horas livres neste dia.</p>') + "</section>";
    }
    const pe = ativa ? '<div class="acts">' + (m.estado === "marcada" ? '<button class="btn sec" data-acao="abo-mudar">Mudar hora</button>' : "") + '<button class="btn sec" data-acao="abo-falta">Faltou</button><button class="btn sec abo-perigo-t" data-acao="abo-desmarcar">Desmarcar</button><button class="lnk" data-acao="abo-c" data-id="' + m.cliente_id + '">Ficha do cliente</button></div>'
      : '<div class="acts">' + (m.estado === "faltou" && !m.falta_perdoada ? '<button class="btn sec" data-acao="abo-perdoar" data-id="' + m.cliente_id + '">Perdoar a falta</button>' : "") + '<button class="lnk" data-acao="abo-c" data-id="' + m.cliente_id + '">Ficha do cliente</button></div>';
    return mold(h, pe);
  }
  function pCliente(a) {
    const c = cli(a.id); if (!c) return mold(topo("Clientes") + '<div class="vazio"><h3>Cliente indisponível</h3></div>');
    const r = res(c.id), hist = a.hist || [], agora = new Date().toISOString();
    const futuras = hist.filter((m) => m.inicio >= agora && m.estado === "marcada").sort((x, y) => x.inicio.localeCompare(y.inicio)).slice(0, 3);
    const passadas = hist.filter((m) => m.inicio < agora || ["concluida", "faltou"].includes(m.estado)).slice(0, 5);
    let h = topo("Clientes") + '<div class="abo-pm"><span class="av xg">' + esc(iniciais(c.nome)) + "</span><div><h2>" + esc(c.nome) + "</h2><p>" + telTxt(c.telefone) + (c.tem_app ? " · tem a app" : " · só telefone") + "</p></div></div>";
    h += '<div class="kpis-mapa">' + kpi("Visitas", r.visitas) + kpi("Pontos", r.pontos, "válidos " + d().config.validade_pontos_meses + " meses") + kpi("Faltas", r.faltas, "de " + d().config.faltas_pagar_antes + ", nos últimos 12 meses", r.faltas >= 2) + kpi("Raspadinha", r.visitas % d().config.visitas_raspadinha, "de " + d().config.visitas_raspadinha + " visitas") + "</div>";
    if (r.faltas >= d().config.faltas_pagar_antes) h += '<div class="abo-alerta">Chegou às ' + d().config.faltas_pagar_antes + " faltas: só marca com o serviço pago antes. Volta ao normal depois de 1 visita cumprida.</div>";
    else if (r.faltas === d().config.faltas_pagar_antes - 1) h += '<div class="abo-alerta aviso">Tem ' + r.faltas + " faltas. À próxima, passa a pagar antes.</div>";
    h += '<dl class="abo-dl"><dt>Loja e barbeiro</dt><dd>' + esc(lojaN(c.loja_id)) + " · " + esc(barbN(c.barbeiro_id)) + "</dd><dt>Aniversário</dt><dd>" + (c.aniv_dia ? esc(anivTxt(c)) + " " + (c.aceita_parabens ? chip("Recebe os parabéns", "feito") : '<span class="muted">· não quer mensagem</span>') : '<span class="muted">Não indicou</span>') +
      ' <button class="lnk" data-acao="abo-aniv">' + (c.aniv_dia ? "Mudar" : "Pôr") + "</button></dd><dt>Lembretes</dt><dd>" + (c.tem_app ? "Na app" : "Por SMS na véspera") + "</dd><dt>Novidades</dt><dd>" + (c.tem_app ? (c.aceita_novidades ? "Aceitou (até " + d().config.max_avisos_semana + " por semana)" : "Não aceitou") : '<span class="muted">Sem app</span>') + "</dd></dl>";
    if (a.aniv) h += '<form class="cartao-sec form" id="form-abo-aniv" data-id="' + c.id + '" novalidate><h3>Aniversário</h3>' + opAniv("abo-an", c.aniv_dia, c.aniv_mes) + '<p>Só dia e mês, sem ano. Pergunta ao cliente se quer receber os parabéns.</p><label class="chk-txt"><input type="checkbox" id="abo-an-ok"' + (c.aceita_parabens || !c.aniv_dia ? " checked" : "") + '> O cliente quer receber a mensagem de parabéns</label><div class="acts"><button class="btn pri" type="submit">Guardar</button><button class="btn sec" type="button" data-acao="abo-nao">Cancelar</button></div></form>';
    if (a.pontos) h += '<form class="cartao-sec form" id="form-abo-pts" data-id="' + c.id + '" novalidate><h3>Ajustar pontos</h3><div class="campos-2"><div class="campo"><label for="abo-pt-n">Pontos (com - para tirar)</label><input id="abo-pt-n" inputmode="numeric" placeholder="Ex.: 5 ou -5"></div><div class="campo"><label for="abo-pt-m">Motivo (obrigatório)</label><input id="abo-pt-m" placeholder="Ex.: visita não registada" autocomplete="off"></div></div><div class="acts"><button class="btn pri" type="submit">Guardar</button><button class="btn sec" type="button" data-acao="abo-nao">Cancelar</button></div><p class="muted" style="margin:0">Fica registado em «Quem fez o quê».</p></form>';
    if (a.perdoar) h += '<form class="cartao-sec form" id="form-abo-perdoar" data-id="' + c.id + '" novalidate><h3>Perdoar 1 falta</h3><div class="campo"><label for="abo-pf-m">Motivo</label><input id="abo-pf-m" placeholder="Ex.: avisou com trânsito na ponte" autocomplete="off"></div><div class="acts"><button class="btn pri" type="submit">Perdoar</button><button class="btn sec" type="button" data-acao="abo-nao">Cancelar</button></div></form>';
    h += '<section><h3 class="abo-h3">Próximas marcações</h3>' + (a.hist ? (futuras.length ? futuras.map((m) => '<button class="abo-mini" data-acao="abo-m" data-id="' + m.id + '"><b>' + cap(diaTxt(ymd(new Date(m.inicio)))) + ", " + min2h(minDe(m.inicio)) + "</b><small>" + esc(serv(m.servico_id)?.nome || "") + " · " + esc(barbN(m.barbeiro_id)) + " · " + esc(lojaN(m.loja_id)) + "</small></button>").join("") : '<p class="muted">Nenhuma.</p>') : '<p class="muted">A carregar…</p>') + "</section>";
    h += '<section><h3 class="abo-h3">Últimas visitas</h3>' + (a.hist ? (passadas.length ? passadas.map((m) => '<div class="abo-mini"><b>' + cap(diaTxt(ymd(new Date(m.inicio)))) + "</b>" + estChip(m.estado) + "<small>" + esc(serv(m.servico_id)?.nome || "") + (m.corte ? " · " + esc(m.corte) : "") + " · " + esc(barbN(m.barbeiro_id)) + "</small></div>").join("") : '<p class="muted">Ainda nenhuma.</p>') : "") + "</section>";
    const pe = '<div class="acts"><button class="btn sec" data-acao="abo-ajpts">Ajustar pontos</button>' + (r.faltas ? '<button class="btn sec" data-acao="abo-perdoar" data-id="' + c.id + '">Perdoar 1 falta</button>' : "") + '<button class="btn sec" data-acao="abo-tel-c" data-id="' + c.id + '">Marcar</button></div>';
    return mold(h, pe, true);
  }
  function resultadosTel(q) {
    const t = q.replace(/\s/g, ""), l = t.length >= 3 ? d().clientes.filter((k) => String(k.telefone).includes(t) || k.nome.toLowerCase().includes(q.toLowerCase().trim())).slice(0, 5) : [];
    if (t.length < 3) return '<p class="muted" style="margin:0">Escreve pelo menos 3 letras ou números.</p>';
    return (l.length ? l.map((k) => '<button type="button" class="abo-mini" data-acao="abo-escolher" data-id="' + k.id + '"><b>' + esc(k.nome) + "</b>" + faltasChip(res(k.id).faltas) + "<small>" + telTxt(k.telefone) + " · " + esc(lojaN(k.loja_id)) + " · " + esc(barbN(k.barbeiro_id)) + "</small></button>").join("") : "") +
      '<button type="button" class="btn sec" data-acao="abo-novo-cli">' + I.plus + "Cliente novo" + (l.length ? "" : ": não encontrei ninguém") + "</button>";
  }
  function pTelefone(a) {
    const c = a.c ? cli(a.c) : null;
    let h = topo("Marcações") + '<h2 style="margin:0">Marcar por telefone</h2>';
    if (!c && !a.novo) return mold(h + '<div class="campo"><label for="abo-tq">Telemóvel ou nome do cliente</label><input id="abo-tq" value="' + esc(a.q || "") + '" placeholder="Ex.: 912 345 678" autocomplete="off" inputmode="search"></div><div id="abo-tres" class="abo-res">' + resultadosTel(a.q || "") + "</div>");
    const l = a.l || c?.loja_id || "madalena", sv = a.s || "cc", bs = barbDe(l), b = a.b || (c && barb(c.barbeiro_id)?.loja_id === l ? c.barbeiro_id : "any"), dia = a.dia || ymd(new Date());
    if (c) {
      h += '<div class="abo-mini sel-c"><b>' + esc(c.nome) + '</b><button type="button" class="lnk" data-acao="abo-trocar">Trocar</button><small>' + telTxt(c.telefone) + (c.tem_app ? " · tem a app: recebe a confirmação" : " · sem app: lembrete por SMS na véspera") + "</small></div>";
      if (res(c.id).faltas >= d().config.faltas_pagar_antes) h += '<div class="abo-alerta">Tem ' + res(c.id).faltas + " faltas: só marca com o serviço pago antes.</div>";
    } else {
      h += '<section class="cartao-sec"><h3>Cliente novo</h3><div class="campos-2"><div class="campo"><label for="abo-tn">Nome</label><input id="abo-tn" value="' + esc(a.nn || "") + '" autocomplete="off"></div><div class="campo"><label for="abo-tt">Telemóvel</label><input id="abo-tt" value="' + esc(a.nt ?? (/^[\d\s]+$/.test(a.q || "") ? a.q : "")) + '" inputmode="tel"></div></div>' +
        opAniv("abo-ta", +a.ad || null, +a.am || null) + '<p>Opcional. Pergunta o aniversário (dia e mês) e se quer receber os parabéns por SMS. Sem app, recebe o lembrete por SMS na véspera.</p><button type="button" class="lnk" data-acao="abo-trocar">Procurar outra vez</button></section>';
    }
    h += '<form class="form" id="form-abo-tel" novalidate><div class="campos-2"><div class="campo"><label for="abo-tl">Loja</label><select id="abo-tl" data-k="l">' + lojas().map((x) => '<option value="' + x.id + '"' + (x.id === l ? " selected" : "") + ">" + esc(x.nome) + "</option>").join("") + "</select></div>" +
      '<div class="campo"><label for="abo-ts">Serviço</label><select id="abo-ts" data-k="s">' + d().servicos.filter((x) => preco(l, x.id)?.visivel !== false).map((x) => { const p = preco(l, x.id); return '<option value="' + x.id + '"' + (x.id === sv ? " selected" : "") + ">" + esc(x.nome) + (p ? " · " + p.minutos + " min · " + String(p.preco).replace(".", ",") + " €" : "") + "</option>"; }).join("") + "</select></div>" +
      '<div class="campo"><label for="abo-tb">Barbeiro</label><select id="abo-tb" data-k="b"><option value="any">Aleatório (o primeiro livre)</option>' + bs.map((x) => '<option value="' + x.id + '"' + (x.id === b ? " selected" : "") + ">" + esc(x.nome) + "</option>").join("") + "</select></div>" +
      '<div class="campo"><label for="abo-td">Dia</label><select id="abo-td" data-k="dia">' + opDias(dia) + "</select></div></div>";
    const dur = preco(l, sv)?.minutos || 30, cand = b === "any" ? bs.map((x) => x.id) : [b], horas = {};
    for (const x of cand) for (const t of livres(x, dia, dur)) if (!(t in horas)) horas[t] = x;
    const ts = Object.keys(horas).map(Number).sort((x, y) => x - y);
    h += '<div class="campo"><span class="rot">Horas livres</span>' + (ts.length ? '<div class="abo-horasl">' + ts.slice(0, 32).map((t) => '<button type="button" class="btn sec' + (a.t === t ? " on" : "") + '" data-acao="abo-hora" data-t="' + t + '" data-b="' + horas[t] + '" aria-pressed="' + (a.t === t) + '">' + min2h(t) + "</button>").join("") + "</div>"
      : '<p class="muted">Sem horas livres neste dia. Experimenta outro dia ou outro barbeiro.</p>') + "</div></form>";
    const pe = '<div class="acts"><button class="btn pri" data-acao="abo-conf-tel"' + (a.t != null ? "" : " disabled") + ">" + (a.t != null ? "Marcar " + min2h(a.t) + " com " + esc(barbN(a.tb)) : "Escolhe uma hora") + '</button><button class="btn sec" data-acao="fechar">Cancelar</button></div>';
    return mold(h, pe);
  }
  function pBarbeiro(a) {
    const l = d().marcacoes.filter((m) => m.barbeiro_id === a.id && ymd(new Date(m.inicio)) === A.dia && m.estado === "marcada");
    let h = topo("Marcações / " + esc(lojaN(barb(a.id)?.loja_id))) + '<div class="abo-pm">' + fotoB(a.id, "g") + "<div><h2>" + esc(barbN(a.id)) + "</h2><p>" + cap(diaTxt(A.dia)) + " · " + l.length + " marcações por fazer</p></div></div>";
    h += '<form class="cartao-sec form" id="form-abo-dia" data-b="' + a.id + '" novalidate><h3>Desmarcar o dia todo</h3><p>Para quando o barbeiro fica doente ou falta. Cada cliente recebe o motivo e o convite para escolher outra hora (na app, ou por SMS).</p><div class="campo"><label for="abo-dd-mot">Motivo (o cliente vê)</label><select id="abo-dd-mot"><option>Barbeiro doente</option><option>Imprevisto do barbeiro</option><option>Loja fechada</option></select></div>' +
      '<label class="chk-txt"><input type="checkbox" id="abo-dd-bloq" checked> Bloquear também as horas, para ninguém marcar</label><div class="acts"><button class="btn pri abo-perigo" type="submit"' + (l.length ? "" : " disabled") + ">Desmarcar " + l.length + (l.length === 1 ? " marcação" : " marcações") + "</button></div></form>";
    h += '<section><h3 class="abo-h3">Quem vai ser avisado</h3>' + (l.map((m) => '<div class="abo-mini"><b>' + min2h(minDe(m.inicio)) + " · " + esc(cliN(m.cliente_id)) + "</b><small>" + esc(serv(m.servico_id)?.nome || "") + (cli(m.cliente_id)?.tem_app ? " · aviso na app" : " · SMS") + "</small></div>").join("") || '<p class="muted">Ninguém.</p>') + "</section>";
    return mold(h);
  }
  function pBloq() {
    return mold(topo("Marcações / Horas bloqueadas") + '<h2 style="margin:0">Bloquear horas</h2><form class="form" id="form-abo-bloq" novalidate><div class="campo"><label for="abo-bq-b">Quem</label><select id="abo-bq-b"><option value="">Loja inteira (escolhe a loja)</option>' +
      d().barbeiros.filter((b) => b.ativo).map((b) => '<option value="' + b.id + '">' + esc(b.nome) + " · " + esc(lojaN(b.loja_id)) + "</option>").join("") + '</select></div><div class="campo"><label for="abo-bq-l">Loja (se for a loja inteira)</label><select id="abo-bq-l">' + lojas().map((l) => '<option value="' + l.id + '">' + esc(l.nome) + "</option>").join("") + "</select></div>" +
      '<div class="campos-2"><div class="campo"><label for="abo-bq-de">De</label><input id="abo-bq-de" type="date" value="' + ymd(addD(new Date(), 1)) + '"></div><div class="campo"><label for="abo-bq-ate">Até</label><input id="abo-bq-ate" type="date" value="' + ymd(addD(new Date(), 1)) + '"></div>' +
      '<div class="campo"><label for="abo-bq-hi">Das (vazio = dia todo)</label><input id="abo-bq-hi" type="time" step="900"></div><div class="campo"><label for="abo-bq-hf">Às</label><input id="abo-bq-hf" type="time" step="900"></div></div>' +
      '<div class="campo"><label for="abo-bq-m">Motivo</label><select id="abo-bq-m"><option>Folga</option><option>Férias</option><option>Formação na 26 Academy</option><option>Consulta médica</option><option>Feriado: loja fechada</option></select></div>' +
      '<p class="muted" style="margin:0">As marcações que já existam nessas horas não são desmarcadas: trata delas na grelha.</p><div class="acts"><button class="btn pri" type="submit">Bloquear</button><button class="btn sec" type="button" data-acao="fechar">Cancelar</button></div></form>');
  }

  /* ------------------------------------------------------------ ações */
  const reabrir = (o) => { S.aberto = { ...S.aberto, ...o }; renderPainel(true); };
  async function abrirCliente(id) {
    abrir({ tipo: "abo-c", id });
    try { const hist = await api.abo.historico(id); if (S.aberto?.tipo === "abo-c" && S.aberto.id === id) reabrir({ hist }); } catch (e) { falha(e); }
  }
  function clique(acao, el) {
    if (!acao.startsWith("abo-")) return false;
    const a = S.aberto || {};
    switch (acao) {
      case "abo-tab": location.hash = "appbar-" + el.dataset.v; return true;
      case "abo-recarregar": recarregar(); return true;
      case "abo-sub": A.sub = el.dataset.v; render(); return true;
      case "abo-subc": A.subC = el.dataset.v; render(); return true;
      case "abo-subt": A.subT = el.dataset.v; render(); return true;
      case "abo-filtro-aval": A.filtroAval = el.dataset.v; render(); return true;
      case "abo-loja": A.loja = el.dataset.v; render(); return true;
      case "abo-dia": { let x = addD(dataDe(A.dia), +el.dataset.v); while (fechado(x)) x = addD(x, +el.dataset.v); A.dia = ymd(x); if (A.dia < A.desde || A.dia >= A.ate) recarregar(); else render(); return true; }
      case "abo-hoje": A.dia = ymd(new Date()); recarregar(); return true;
      case "abo-m": abrir({ tipo: "abo-m", id: el.dataset.id }); return true;
      case "abo-c": abrirCliente(el.dataset.id); return true;
      case "abo-barbeiro": abrir({ tipo: "abo-barb", id: el.dataset.b }); return true;
      case "abo-telefone": abrir({ tipo: "abo-tel" }); return true;
      case "abo-tel-c": abrir({ tipo: "abo-tel", c: el.dataset.id }); return true;
      case "abo-escolher": reabrir({ c: el.dataset.id, l: cli(el.dataset.id)?.loja_id, novo: false, t: null }); return true;
      case "abo-novo-cli": reabrir({ novo: true, c: null }); return true;
      case "abo-trocar": S.aberto = { tipo: "abo-tel", q: a.q || "" }; renderPainel(true); return true;
      case "abo-hora": reabrir({ t: +el.dataset.t, tb: el.dataset.b }); return true;
      case "abo-conf-tel": confirmarTel(); return true;
      case "abo-oferecer": { const w = d().espera.find((x) => x.id === el.dataset.id); if (w) abrir({ tipo: "abo-tel", c: w.cliente_id, l: w.loja_id, b: w.barbeiro_id || "any", dia: w.dia, espera: w.id }); return true; }
      case "abo-tirar-espera": api.abo.apagar("app_espera", el.dataset.id).then(recarregar).then(() => toast("Tirado da lista de espera")).catch(falha); return true;
      case "abo-novo-bloq": abrir({ tipo: "abo-bloq" }); return true;
      case "abo-tirar-bloq": api.abo.apagar("app_bloqueios", el.dataset.id).then(recarregar).then(() => toast("Horas abertas outra vez na app")).catch(falha); return true;
      case "abo-desmarcar": reabrir({ desmarcar: true, mudar: false }); return true;
      case "abo-mudar": reabrir({ mudar: !a.mudar, desmarcar: false }); return true;
      case "abo-nao": reabrir({ desmarcar: false, pontos: false, perdoar: false, aniv: false }); return true;
      case "abo-mudar-para": { const m = marc(a.id), dia = a.mdia || ymd(new Date(m.inicio)); fazer("mudar_hora", { p_id: m.id, p_inicio: isoDe(dia, +el.dataset.t) }, "Mudado para as " + min2h(+el.dataset.t) + ". O cliente é avisado.").then(() => reabrir({ mudar: false })); return true; }
      case "abo-falta": fazer("marcar_falta", { p_id: a.id }, (n) => "Falta registada (" + n + " de " + d().config.faltas_pagar_antes + ")."); return true;
      case "abo-perdoar": if (a.tipo === "abo-c") reabrir({ perdoar: true, pontos: false, aniv: false }); else abrirCliente(el.dataset.id).then(() => reabrir({ perdoar: true })); return true;
      case "abo-ajpts": reabrir({ pontos: true, perdoar: false, aniv: false }); return true;
      case "abo-aniv": reabrir({ aniv: true, pontos: false, perdoar: false }); return true;
      case "abo-responder": { const t = document.getElementById("abo-r-" + el.dataset.id)?.value || ""; fazer("responder", { p_avaliacao: el.dataset.id, p_texto: t }, "Resposta enviada. O cliente vê-a na app."); return true; }
      case "abo-reserva": fazer("reserva_estado", { p_id: el.dataset.id, p_estado: el.dataset.v }, el.dataset.v === "pronto" ? "O cliente é avisado na app: já pode levantar." : "Marcado como levantado."); return true;
      case "abo-pedido": api.abo.mudar("app_pedidos_dados", el.dataset.id, { estado: "tratado", tratado_por: eu().id, tratado_em: new Date().toISOString() }).then(recarregar).then(() => toast("Pedido marcado como tratado")).catch(falha); return true;
      case "abo-dest-lig": { const x = d().destaques.find((y) => y.id === el.dataset.id); api.abo.mudar("app_destaques", x.id, { ativo: !x.ativo }).then(recarregar).catch(falha); return true; }
      case "abo-dest-apagar": api.abo.apagar("app_destaques", el.dataset.id).then(recarregar).then(() => toast("Destaque apagado")).catch(falha); return true;
      case "abo-novo-corte": api.abo.guardar("app_cortes", { nome: "Corte novo", tendencia: "Fade", dias_lembrete: 21, fotos: 0, visivel: false, ordem: d().cortes.length + 1 }).then(recarregar).catch(falha); return true;
    }
    return false;
  }
  async function confirmarTel() {
    const a = S.aberto; if (a.t == null) return;
    const ad = a.ad ? +a.ad : null, am = a.am ? +a.am : null;
    if (!a.c && (!!ad !== !!am)) { toast("Escolhe o dia e o mês do aniversário, ou deixa os dois em branco.", true); return; }
    const dia = a.dia || ymd(new Date());
    const id = await fazer("marcar_telefone", { p_cliente: a.c || null, p_nome: a.c ? null : a.nn || "", p_telefone: a.c ? null : a.nt ?? a.q ?? "", p_aniv_dia: ad, p_aniv_mes: am, p_barbeiro: a.tb, p_servico: a.s || "cc", p_inicio: isoDe(dia, a.t) },
      "Marcado: " + min2h(a.t) + " com " + barbN(a.tb) + ".");
    if (id === undefined) return;
    if (a.espera) await api.abo.mudar("app_espera", a.espera, { estado: "marcou" }).catch(() => {});
    S.aberto = null; renderPainel(true); A.tab = "marcacoes"; A.sub = "dia"; A.dia = dia; A.loja = barb(a.tb)?.loja_id || A.loja; if (location.hash !== "#appbar-marcacoes") location.hash = "appbar-marcacoes"; else render();
  }

  function escrever(e) {
    const t = e.target;
    if (t.id === "abo-q") { A.q = t.value; render(); return true; }
    if (t.id === "abo-tq") { S.aberto.q = t.value; const r = document.getElementById("abo-tres"); if (r) r.innerHTML = resultadosTel(t.value); return true; }
    if (t.id === "abo-tn") { S.aberto.nn = t.value; return true; }
    if (t.id === "abo-tt") { S.aberto.nt = t.value; return true; }
    if (t.id === "abo-av-tit") { const p = document.getElementById("abo-pv-tit"); if (p) p.textContent = t.value || "Título do aviso"; return true; }
    if (t.id === "abo-av-txt") { const p = document.getElementById("abo-pv-txt"); if (p) p.textContent = t.value || "O texto aparece aqui."; const c = document.getElementById("abo-av-cont"); if (c) c.textContent = t.value.length + " de 120"; return true; }
    if (t.id === "abo-par-val") { previewParabens(); return true; }
    return false;
  }
  const previewParabens = () => { const p = document.getElementById("abo-par-pv"); if (p) p.textContent = textoParabens(document.getElementById("abo-par-of").value, +document.getElementById("abo-par-val").value || 30); };
  function mudar(e) {
    const t = e.target;
    if (t.closest?.("#form-abo-tel") && t.dataset.k) { const o = { [t.dataset.k]: t.value, t: null }; if (t.dataset.k === "l") o.b = "any"; reabrir(o); return true; }
    if (t.id === "abo-ta-d") { S.aberto.ad = t.value; return true; }
    if (t.id === "abo-ta-m") { S.aberto.am = t.value; return true; }
    if (t.id === "abo-md") { reabrir({ mdia: t.value }); return true; }
    if (t.id === "abo-av-seg") { const c = document.getElementById("abo-av-loja-c"); if (c) c.hidden = t.value !== "loja"; return true; }
    if (t.id === "abo-par-of") { previewParabens(); return true; }
    if (t.dataset?.aboBarb) { api.abo.mudar("app_barbeiros", t.dataset.aboBarb, { ativo: t.checked }).then(recarregar).catch(falha); return true; }
    return false;
  }
  const num = (v) => { const n = Number(String(v ?? "").replace(/\s|€/g, "").replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
  async function submeter(f) {
    if (!f.id?.startsWith("form-abo-")) return false;
    const v = (id) => document.getElementById(id)?.value ?? "", c = (id) => !!document.getElementById(id)?.checked;
    switch (f.id) {
      case "form-abo-desm": await fazer("desmarcar", { p_id: f.dataset.id, p_motivo: v("abo-dm-mot"), p_propor: c("abo-dm-prop") }, (r) => "Desmarcada. " + (cli(marc(f.dataset.id)?.cliente_id)?.tem_app ? "O cliente é avisado na app." : "O cliente recebe um SMS.")); reabrir({ desmarcar: false }); return true;
      case "form-abo-dia": { const n = await fazer("desmarcar_dia", { p_barbeiro: f.dataset.b, p_dia: A.dia, p_motivo: v("abo-dd-mot"), p_bloquear: c("abo-dd-bloq") }, (n) => n + " clientes avisados."); if (n !== undefined) { S.aberto = null; renderPainel(true); } return true; }
      case "form-abo-pts": { const n = parseInt(v("abo-pt-n"), 10); if (!n || !v("abo-pt-m").trim()) { toast("Escreve os pontos e o motivo.", true); return true; } await fazer("ajustar_pontos", { p_cliente: f.dataset.id, p_pontos: n, p_motivo: v("abo-pt-m") }, "Pontos atualizados."); reabrir({ pontos: false }); return true; }
      case "form-abo-perdoar": { const n = await fazer("perdoar_falta", { p_cliente: f.dataset.id, p_motivo: v("abo-pf-m") }, (n) => "Falta perdoada. Fica com " + n + "."); if (n !== undefined) reabrir({ perdoar: false }); return true; }
      case "form-abo-aniv": {
        const dd = v("abo-an-d"), mm = v("abo-an-m"); if (!!dd !== !!mm) { toast("Escolhe o dia e o mês, ou deixa os dois em branco.", true); return true; }
        try { await api.abo.mudar("app_clientes", f.dataset.id, { aniv_dia: dd ? +dd : null, aniv_mes: mm ? +mm : null, aceita_parabens: !!dd && c("abo-an-ok") }); await recarregar(); reabrir({ aniv: false }); toast("Aniversário guardado."); } catch (e) { falha(e); }
        return true;
      }
      case "form-abo-bloq": {
        const b = v("abo-bq-b") || null, hi = v("abo-bq-hi") || null, hf = v("abo-bq-hf") || null;
        if (!!hi !== !!hf) { toast("Escreve as duas horas, ou deixa as duas vazias para o dia todo.", true); return true; }
        if (!v("abo-bq-de") || v("abo-bq-ate") < v("abo-bq-de")) { toast("Confirma as datas.", true); return true; }
        try { await api.abo.guardar("app_bloqueios", { barbeiro_id: b, loja_id: b ? null : v("abo-bq-l"), de: v("abo-bq-de"), ate: v("abo-bq-ate"), hora_ini: hi, hora_fim: hf, motivo: v("abo-bq-m"), criado_por: eu().id });
          S.aberto = null; renderPainel(true); A.sub = "bloq"; await recarregar(); toast("Horas bloqueadas. A app já não deixa marcar."); } catch (e) { falha(e); }
        return true;
      }
      case "form-abo-aviso": {
        const tit = v("abo-av-tit").trim(), txt = v("abo-av-txt").trim(), sg = v("abo-av-seg");
        if (!tit || !txt) { toast("Escreve o título e o texto.", true); return true; }
        await fazer("enviar_aviso", { p_titulo: tit, p_texto: txt, p_segmento: sg, p_loja: sg === "loja" ? v("abo-av-loja") : null }, (n) => "Aviso enviado a " + n + " clientes.");
        return true;
      }
      case "form-abo-auto": {
        const dias = parseInt(v("abo-par-val"), 10); if (!(dias > 0)) { toast("Escreve quantos dias vale a oferta.", true); return true; }
        try { await api.abo.guardar("app_config", { id: 1, lembrete_ligado: c("abo-lemb"), lembrete_hora: v("abo-lemb-h") || "18:00", parabens_ligado: c("abo-par"), parabens_hora: v("abo-par-h") || "10:00", parabens_oferta: v("abo-par-of"), parabens_validade_dias: dias });
          await recarregar(); toast("Guardado."); } catch (e) { falha(e); }
        return true;
      }
      case "form-abo-precos": {
        const lj = f.dataset.loja, linhas = d().servicos.map((s) => ({ loja_id: lj, servico_id: s.id, minutos: Math.round(num(f.elements["min-" + s.id].value)), preco: num(f.elements["eur-" + s.id].value), visivel: f.elements["vis-" + s.id].checked }));
        if (linhas.some((x) => !(x.minutos >= 5 && x.minutos <= 240) || !(x.preco >= 0))) { toast("Confirma as durações (5 a 240 min) e os preços.", true); return true; }
        try { for (const x of linhas) await api.abo.guardar("app_precos", x, "loja_id,servico_id"); await recarregar(); toast("Preços de " + lojaN(lj) + " guardados. A app mostra-os em poucos minutos."); } catch (e) { falha(e); }
        return true;
      }
      case "form-abo-cortes": {
        try { for (const x of d().cortes) { const n = f.elements["nome-" + x.id].value.trim(), dias = Math.round(num(f.elements["dias-" + x.id].value));
            if (!n || !(dias >= 7 && dias <= 90)) { toast("Cada corte precisa de nome e de 7 a 90 dias.", true); return true; }
            await api.abo.mudar("app_cortes", x.id, { nome: n, tendencia: f.elements["tend-" + x.id].value, dias_lembrete: dias, visivel: x.fotos >= 36 && f.elements["vis-" + x.id].checked }); }
          await recarregar(); toast("Cortes guardados."); } catch (e) { falha(e); }
        return true;
      }
      case "form-abo-pontos": {
        try { for (const p of d().premios) { const n = Math.round(num(f.elements["pr-" + p.id].value)); if (!(n > 0)) { toast("Os prémios precisam de pontos.", true); return true; } if (n !== p.pontos) await api.abo.mudar("app_premios", p.id, { pontos: n }); }
          for (const g of d().ganhar) { const n = Math.round(num(f.elements["ga-" + g.id].value)); if (!(n >= 0)) { toast("Confirma os pontos.", true); return true; } if (n !== g.pontos) await api.abo.guardar("app_ganhar", { ...g, pontos: n }); }
          if (v("abo-rasp") !== d().config.premio_raspadinha) await api.abo.guardar("app_config", { id: 1, premio_raspadinha: v("abo-rasp") });
          await recarregar(); toast("Pontos e prémios guardados."); } catch (e) { falha(e); }
        return true;
      }
      case "form-abo-dest": {
        const t = v("abo-dt").trim(); if (!t) { toast("Escreve o título.", true); return true; }
        try { await api.abo.guardar("app_destaques", { titulo: t, subtitulo: v("abo-ds").trim() || null, ativo: true, ordem: d().destaques.length + 1 }); await recarregar(); toast("Destaque juntado."); } catch (e) { falha(e); }
        return true;
      }
      case "form-abo-barb": {
        const n = v("abo-nb").trim(); if (!n) { toast("Escreve o nome.", true); return true; }
        const id = n.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "") || "barbeiro";
        if (d().barbeiros.some((b) => b.id === id)) { toast("Já existe um barbeiro com este nome. Junta a inicial do apelido.", true); return true; }
        try { await api.abo.guardar("app_barbeiros", { id, nome: n, loja_id: v("abo-nbl"), ativo: true, ordem: d().barbeiros.length + 1 }); await recarregar(); toast(n + " juntado."); } catch (e) { falha(e); }
        return true;
      }
    }
    return false;
  }
  function reiniciar() { Object.assign(A, novoEstado()); }
  return { vista, painel, clique, mudar, escrever, submeter, reiniciar, visivel, contagem, carregar };
}
