// Modo de demonstração do back office da app (imita o script 73 dentro do navegador). Clientes e marcações inventados.
import { eGestor, ymd } from "./dados.js";

const K = "central26-demo-abo-v1";
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export function criarAboDemo({ eu, euId, uid, agora }) {
  let d = null;
  const guardar = () => { try { localStorage.setItem(K, JSON.stringify(d)); } catch { /* sem espaço: fica em memória */ } };
  const gestor = () => eGestor(eu());
  const exigir = () => { if (!gestor()) throw new Error("Só a equipa da empresa (direção) usa o back office da app."); };
  const lx = (iso) => new Date(iso);
  const diaDe = (iso) => ymd(lx(iso));
  const hm = (iso) => { const x = lx(iso); return String(x.getHours()).padStart(2, "0") + ":" + String(x.getMinutes()).padStart(2, "0"); };
  const nomeC = (id) => d.clientes.find((c) => c.id === id)?.nome || "cliente";
  const canal = (id) => (d.clientes.find((c) => c.id === id)?.tem_app ? "app" : "sms");
  const msg = (cliente_id, tipo, texto) => d.mensagens.push({ id: uid(), cliente_id, canal: canal(cliente_id), tipo, texto, estado: "por_enviar", criado_em: agora() });
  const reg = (acao) => d.registo.unshift({ id: d.seq++, quem: euId(), acao, criado_em: agora() });
  const ativa = (m) => ["marcada", "chegou"].includes(m.estado);
  const sobrepoe = (b, ini, fim, ignorar) => d.marcacoes.some((m) => m.id !== ignorar && m.barbeiro_id === b && ativa(m) && lx(m.inicio) < fim && ini < lx(m.fim));

  function semear() {
    let s = 11; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280, pick = (a) => a[Math.floor(r() * a.length)];
    const lojas = [["morro", "Jardim do Morro"], ["santo-ovidio", "Santo Ovídio"], ["porto", "Porto"], ["arcozelo", "Arcozelo"], ["madalena", "Madalena"]];
    const BARB = { madalena: ["Marcos", "João", "Samuel", "Nuno B."], morro: ["Bruno", "Diogo", "Luís", "Nuno C."], porto: ["Cláudio", "Rúben", "Íris"], arcozelo: ["André", "Bruna", "Manuela"], "santo-ovidio": ["Aurora", "Tiago"] };
    const barbeiros = []; let o = 0;
    for (const [l] of lojas) for (const n of BARB[l]) barbeiros.push({ id: n.toLowerCase().normalize("NFD").replace(/[^a-z]/g, ""), nome: n, loja_id: l, perfil_id: null, foto_path: null, ativo: true, ordem: ++o });
    const servicos = [["cc", "Corte Curto", 30, 16], ["bc", "Barba & Corte", 45, 24], ["ba", "Barba", 30, 16], ["cl", "Corte Longo", 45, 25]];
    const PN = ["Rui", "Tiago", "Pedro", "Miguel", "André", "João", "Diogo", "Hugo", "Ricardo", "Bruno", "Filipe", "Gonçalo", "Daniel", "Luís", "Vasco", "Rafael", "Francisco", "Tomás", "Nelson", "Sérgio", "Carlos", "Jorge", "Paulo", "Henrique", "Fábio", "Leandro", "Marco", "Simão", "Duarte", "Afonso"];
    const AP = ["Almeida", "Sousa", "Costa", "Rocha", "Pinto", "Ferreira", "Martins", "Carvalho", "Gomes", "Lopes", "Moreira", "Ribeiro", "Teixeira", "Correia", "Mendes", "Nunes", "Silva", "Antunes", "Faria", "Vieira", "Freitas", "Matos", "Branco", "Lima", "Cardoso"];
    const clientes = [];
    for (let i = 0; i < 220; i++) {
      const loja = lojas[i % 5][0], bs = barbeiros.filter((b) => b.loja_id === loja);
      const aniv = i % 10 < 7;
      clientes.push({ id: uid(), nome: PN[i % PN.length] + " " + AP[(i * 3 + Math.floor(i / PN.length) * 7) % AP.length], telefone: "9" + pick(["1", "2", "3", "6"]) + String(Math.floor(r() * 1e7)).padStart(7, "0"),
        email: null, tem_app: i % 4 !== 3, loja_id: loja, barbeiro_id: pick(bs).id, aniv_dia: aniv ? 1 + Math.floor(r() * 28) : null, aniv_mes: aniv ? 1 + Math.floor(r() * 12) : null,
        aceita_parabens: aniv && i % 13 !== 5, aceita_novidades: i % 4 !== 3 && i % 5 !== 2, criado_em: new Date(Date.now() - (30 + i) * 864e5).toISOString(), apagado_em: null });
    }
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const marcacoes = [];
    for (let dd = -30; dd < 8; dd++) {
      const dia = new Date(hoje); dia.setDate(dia.getDate() + dd); if (dia.getDay() < 2) continue; // domingo e segunda fechadas
      const usados = new Set();
      for (const b of barbeiros) {
        let t = 9 * 60 + (r() < 0.5 ? 30 : 45);
        while (t < 19 * 60 + 15) {
          if (t >= 12 * 60 + 45 && t < 14 * 60 + 30) { t = 14 * 60 + 30; continue; }
          if (r() < (dd < 1 ? 0.7 : dd === 1 ? 0.5 : 0.38)) {
            const livres = clientes.filter((c) => c.loja_id === b.loja_id && !usados.has(c.id)); if (!livres.length) break;
            const c = r() < 0.5 && livres.some((x) => x.barbeiro_id === b.id) ? pick(livres.filter((x) => x.barbeiro_id === b.id)) : pick(livres); usados.add(c.id);
            const s = pick(r() < 0.55 ? ["cc"] : ["bc", "ba", "cl"]), min = servicos.find((x) => x[0] === s)[2];
            const ini = new Date(dia); ini.setMinutes(t); const fim = new Date(ini.getTime() + min * 6e4);
            const passado = fim < new Date();
            marcacoes.push({ id: uid(), cliente_id: c.id, barbeiro_id: b.id, loja_id: b.loja_id, servico_id: s, inicio: ini.toISOString(), fim: fim.toISOString(), preco: servicos.find((x) => x[0] === s)[3],
              origem: c.tem_app ? "app" : "telefone", estado: passado ? (r() < 0.05 ? "faltou" : "concluida") : "marcada", corte: c.tem_app && r() < 0.4 ? pick(["Low fade", "Skin fade", "Crop texturizado", "Taper clássico", "Mullet moderno"]) : null,
              motivo: null, desmarcada_por: null, falta_perdoada: false, pago_antes: false, criado_em: agora() });
            t += min;
          } else t += 15;
        }
      }
    }
    const ddia = (n) => { const x = new Date(hoje); x.setDate(x.getDate() + n); return ymd(x); };
    const cl = (i) => clientes[i].id;
    d = { seq: 1, barbeiros, servicos: servicos.map(([id, nome], i) => ({ id, nome, ordem: i + 1 })),
      precos: lojas.flatMap(([l]) => servicos.map(([id, , min, p]) => ({ loja_id: l, servico_id: id, minutos: min, preco: p, visivel: true }))),
      cortes: [["Low fade", "Fade", 14, 36], ["Skin fade", "Fade", 14, 36], ["Crop com fade", "Fade", 21, 24], ["Taper clássico", "Fade", 21, 36], ["Crop texturizado", "Texturizado", 28, 12], ["Caracóis definidos", "Texturizado", 35, 36], ["Pompadour", "Clássico", 28, 36], ["Risca ao lado", "Clássico", 28, 0], ["Médio para trás", "Médio", 35, 36], ["Mullet moderno", "Médio", 28, 18]]
        .map(([nome, tendencia, dias, fotos], i) => ({ id: uid(), nome, tendencia, dias_lembrete: dias, fotos, visivel: fotos >= 36, ordem: i + 1 })),
      premios: [["Porta-chaves Twenty-Six", 20], ["Barba oferta", 30], ["Cera Twenty-Six 100 ml", 35], ["Corte oferta", 50], ["T-shirt Fear the Buffalo", 80]].map(([nome, pontos], i) => ({ id: uid(), nome, pontos, ativo: true, ordem: i + 1 })),
      ganhar: [["corte", "Cada corte", 1], ["amigo", "Trazer um amigo (quando ele vier)", 5], ["avaliar", "Avaliar o corte na app", 2], ["instagram", "Seguir a 26 no Instagram (uma vez)", 10]].map(([id, nome, pontos], i) => ({ id, nome, pontos, ordem: i + 1 })),
      destaques: [["Novas ceras Twenty-Six", "Reserva na app e levanta na loja"], ["26 Academy: workshop de fades", "Sábado, 18 de janeiro"], ["Raspadinha de janeiro", "Barba oferta à 5.ª visita"]].map(([titulo, subtitulo], i) => ({ id: uid(), titulo, subtitulo, desde: null, ate: null, ativo: i < 2, ordem: i + 1 })),
      config: { id: 1, premio_raspadinha: "Barba oferta", visitas_raspadinha: 5, validade_pontos_meses: 12, max_avisos_semana: 2, faltas_pagar_antes: 3, cancelar_ate_min: 60,
        lembrete_ligado: true, lembrete_hora: "18:00", parabens_ligado: true, parabens_hora: "10:00", parabens_oferta: "Barba oferta", parabens_validade_dias: 30 },
      clientes, marcacoes,
      bloqueios: [{ id: uid(), barbeiro_id: "nunoc", loja_id: null, de: ddia(2), ate: ddia(3), hora_ini: null, hora_fim: null, motivo: "Férias" },
        { id: uid(), barbeiro_id: "samuel", loja_id: null, de: ddia(1), ate: ddia(1), hora_ini: "17:00", hora_fim: "20:00", motivo: "Formação na 26 Academy" }],
      espera: [[3, "madalena", "samuel", 1, "Tarde"], [8, "morro", null, 2, "Qualquer hora"], [17, "madalena", "marcos", 1, "Manhã"], [21, "arcozelo", "andre", 3, "Tarde"]]
        .map(([i, l, b, n, janela]) => ({ id: uid(), cliente_id: cl(i), loja_id: l, barbeiro_id: b, dia: ddia(n), janela, estado: "espera", criado_em: new Date(Date.now() - (i + 1) * 36e5).toISOString() })),
      pontos: clientes.slice(0, 160).map((c, i) => ({ id: uid(), cliente_id: c.id, pontos: 3 + ((i * 7) % 40), motivo: "Cortes", criado_em: agora() })),
      avaliacoes: [[2, "samuel", "madalena", 2, "Esperei 20 minutos para além da hora marcada e o corte ficou mais curto do que pedi.", 0.2],
        [9, "bruno", "morro", 5, "Impecável como sempre. O Bruno percebe logo o que quero.", 0.4], [14, "claudio", "porto", 3, "Bom corte, mas a loja estava muito cheia e barulhenta.", 1],
        [5, "andre", "arcozelo", 4, "", 1.2], [26, "aurora", "santo-ovidio", 5, "A Aurora é a melhor. Volto sempre.", 3]]
        .map(([i, b, l, nota, texto, dias]) => ({ id: uid(), marcacao_id: null, cliente_id: cl(i), barbeiro_id: b, loja_id: l, nota, texto, abriu_google: nota >= 4 && i % 2 === 1, resposta: null, respondido_por: null, respondido_em: null, criado_em: new Date(Date.now() - dias * 864e5).toISOString() })),
      reservas: [[1, "Spark · Cera 100 ml", "madalena", 1, "reservado", true], [6, "Bravo · Óleo de barba 30 ml", "morro", 1, "pronto", false], [12, "Unity · Shampoo 300 ml", "porto", 2, "reservado", true], [18, "Clay · Cera 100 ml", "arcozelo", 1, "levantado", false]]
        .map(([i, produto, l, q, estado, junto], k) => ({ id: uid(), cliente_id: cl(i), produto, quantidade: q, loja_id: l, junto_corte: junto, estado, criado_em: new Date(Date.now() - k * 864e5).toISOString() })),
      pedidos: [{ id: uid(), cliente_id: cl(13), tipo: "exportar", estado: "por_tratar", criado_em: new Date(Date.now() - 864e5).toISOString() }, { id: uid(), cliente_id: cl(27), tipo: "apagar", estado: "por_tratar", criado_em: new Date(Date.now() - 4 * 864e5).toISOString() }],
      avisos: [{ id: uid(), titulo: "Novas ceras Twenty-Six", texto: "Já podes reservar na app e levantar na loja.", segmento: "todos", alcance: 152, enviado_em: new Date(Date.now() - 2 * 864e5).toISOString(), enviado_por: "p-samuel" }],
      mensagens: [[2, "lembrete", "Amanhã às 10:30, Corte Curto com Samuel na barbearia Madalena.", "enviada", 20], [5, "lembrete", "Amanhã às 15:00, Barba com Marcos na barbearia Madalena.", "enviada", 20],
        [9, "desmarcacao", "A tua marcação de 02/01 às 11:00 foi desmarcada: Barbeiro doente. Escolhe outra hora na app.", "enviada", 6], [14, "parabens", "Parabéns, " + clientes[14].nome.split(" ")[0] + "! Hoje tens barba oferta. Válido 30 dias.", "enviada", 7],
        [3, "aviso", "Novas ceras Twenty-Six: Já podes reservar na app e levantar na loja.", "cancelada", 48]]
        .map(([n, tipo, texto, estado, h]) => ({ id: uid(), cliente_id: cl(n), canal: "sms", tipo, texto, estado, canal_usado: estado === "enviada" ? "sms" : null, erro: estado === "cancelada" ? "Sem app instalada: este tipo de mensagem não vai por SMS." : null,
          criado_em: new Date(Date.now() - h * 36e5).toISOString(), enviada_em: estado === "enviada" ? new Date(Date.now() - h * 36e5 + 6e5).toISOString() : null })),
      registo: [] };
    guardar();
  }
  const ler = () => { if (d) return d; try { d = JSON.parse(localStorage.getItem(K) || "null"); } catch { d = null; } if (!d) semear(); return d; };
  const faltas = (cid) => {
    const lim = Date.now() - 365 * 864e5, pago = Math.max(-Infinity, ...d.marcacoes.filter((m) => m.cliente_id === cid && m.estado === "concluida" && m.pago_antes).map((m) => +lx(m.inicio)));
    return d.marcacoes.filter((m) => m.cliente_id === cid && m.estado === "faltou" && !m.falta_perdoada && +lx(m.inicio) > lim && +lx(m.inicio) > pago).length;
  };

  const ACOES = {
    marcar_telefone({ p_cliente, p_nome, p_telefone, p_aniv_dia, p_aniv_mes, p_barbeiro, p_servico, p_inicio }) {
      const b = d.barbeiros.find((x) => x.id === p_barbeiro && x.ativo); if (!b) throw new Error("Barbeiro desconhecido.");
      const pr = d.precos.find((x) => x.loja_id === b.loja_id && x.servico_id === p_servico); if (!pr) throw new Error("Este serviço não existe nesta loja.");
      let c = p_cliente ? d.clientes.find((x) => x.id === p_cliente) : null;
      if (!c) {
        const tel = String(p_telefone || "").replace(/\D/g, "");
        if (!String(p_nome || "").trim() || tel.length < 9) throw new Error("Escreve o nome e o telemóvel do cliente.");
        c = { id: uid(), nome: p_nome.trim(), telefone: tel, email: null, tem_app: false, loja_id: b.loja_id, barbeiro_id: b.id, aniv_dia: p_aniv_dia || null, aniv_mes: p_aniv_mes || null,
          aceita_parabens: !!p_aniv_dia, aceita_novidades: false, criado_em: agora(), apagado_em: null };
        d.clientes.push(c);
      }
      const ini = lx(p_inicio), fim = new Date(+ini + pr.minutos * 6e4);
      if (sobrepoe(b.id, ini, fim)) throw new Error("Essa hora acabou de ser ocupada. Escolhe outra.");
      const m = { id: uid(), cliente_id: c.id, barbeiro_id: b.id, loja_id: b.loja_id, servico_id: p_servico, inicio: ini.toISOString(), fim: fim.toISOString(), preco: pr.preco, origem: "telefone", estado: "marcada",
        corte: null, motivo: null, desmarcada_por: null, falta_perdoada: false, pago_antes: false, criado_em: agora() };
      d.marcacoes.push(m); reg("Marcou por telefone: " + c.nome + ", " + diaDe(m.inicio).slice(8) + "/" + diaDe(m.inicio).slice(5, 7) + " " + hm(m.inicio) + " com " + b.nome);
      return m.id;
    },
    desmarcar({ p_id, p_motivo, p_propor }) {
      const m = d.marcacoes.find((x) => x.id === p_id); if (!m || !ativa(m)) throw new Error("Esta marcação já não está ativa.");
      if (!String(p_motivo || "").trim()) throw new Error("Escolhe o motivo.");
      Object.assign(m, { estado: "desmarcada", motivo: p_motivo, desmarcada_por: "empresa" });
      msg(m.cliente_id, "desmarcacao", "A tua marcação de " + hm(m.inicio) + " foi desmarcada: " + p_motivo + (p_propor ? ". Escolhe outra hora na app." : "."));
      const w = d.espera.find((x) => x.estado === "espera" && x.loja_id === m.loja_id && x.dia === diaDe(m.inicio) && (!x.barbeiro_id || x.barbeiro_id === m.barbeiro_id)); if (w) w.estado = "oferecida";
      reg("Desmarcou " + nomeC(m.cliente_id) + " (" + hm(m.inicio) + "). Motivo: " + p_motivo);
    },
    desmarcar_dia({ p_barbeiro, p_dia, p_motivo, p_bloquear }) {
      const l = d.marcacoes.filter((m) => m.barbeiro_id === p_barbeiro && m.estado === "marcada" && diaDe(m.inicio) === p_dia);
      l.forEach((m) => ACOES.desmarcar({ p_id: m.id, p_motivo, p_propor: true }));
      if (p_bloquear) d.bloqueios.push({ id: uid(), barbeiro_id: p_barbeiro, loja_id: null, de: p_dia, ate: p_dia, hora_ini: null, hora_fim: null, motivo: p_motivo });
      reg("Desmarcou o dia de " + (d.barbeiros.find((b) => b.id === p_barbeiro)?.nome || "") + " (" + l.length + " marcações). Motivo: " + p_motivo);
      return l.length;
    },
    mudar_hora({ p_id, p_inicio }) {
      const m = d.marcacoes.find((x) => x.id === p_id); if (!m || m.estado !== "marcada") throw new Error("Esta marcação já não está ativa.");
      const dur = lx(m.fim) - lx(m.inicio), ini = lx(p_inicio), fim = new Date(+ini + dur);
      if (sobrepoe(m.barbeiro_id, ini, fim, m.id)) throw new Error("Essa hora já está ocupada.");
      m.inicio = ini.toISOString(); m.fim = fim.toISOString();
      msg(m.cliente_id, "mudanca", "A tua marcação passou para as " + hm(m.inicio) + ".");
      reg("Mudou a hora de " + nomeC(m.cliente_id) + " para " + hm(m.inicio));
    },
    faltas({ p_cliente }) { return faltas(p_cliente); },
    marcar_falta({ p_id }) {
      const m = d.marcacoes.find((x) => x.id === p_id); if (!m || !ativa(m)) throw new Error("Esta marcação já não está ativa.");
      m.estado = "faltou"; reg("Marcou falta a " + nomeC(m.cliente_id)); return faltas(m.cliente_id);
    },
    perdoar_falta({ p_cliente, p_motivo }) {
      const f = d.marcacoes.filter((m) => m.cliente_id === p_cliente && m.estado === "faltou" && !m.falta_perdoada).sort((a, b) => lx(b.inicio) - lx(a.inicio))[0];
      if (!f) throw new Error("Este cliente não tem faltas por perdoar.");
      f.falta_perdoada = true; reg("Perdoou 1 falta a " + nomeC(p_cliente) + (p_motivo ? ". Motivo: " + p_motivo : "")); return faltas(p_cliente);
    },
    ajustar_pontos({ p_cliente, p_pontos, p_motivo }) {
      if (!p_pontos || !String(p_motivo || "").trim()) throw new Error("Escreve os pontos e o motivo.");
      d.pontos.push({ id: uid(), cliente_id: p_cliente, pontos: p_pontos, motivo: p_motivo.trim(), criado_em: agora(), criado_por: euId() });
      reg((p_pontos > 0 ? "Deu " + p_pontos : "Tirou " + -p_pontos) + " pontos a " + nomeC(p_cliente) + ". Motivo: " + p_motivo.trim());
    },
    responder({ p_avaliacao, p_texto }) {
      if (String(p_texto || "").trim().length < 10) throw new Error("Escreve uma resposta ao cliente.");
      const a = d.avaliacoes.find((x) => x.id === p_avaliacao); Object.assign(a, { resposta: p_texto.trim(), respondido_por: euId(), respondido_em: agora() });
      msg(a.cliente_id, "resposta", "A loja respondeu à tua avaliação."); reg("Respondeu à avaliação de " + nomeC(a.cliente_id) + " (nota " + a.nota + ")");
    },
    enviar_aviso({ p_titulo, p_texto, p_segmento, p_loja }) {
      const seg = new Date(); seg.setHours(0, 0, 0, 0); seg.setDate(seg.getDate() - ((seg.getDay() + 6) % 7));
      if (d.avisos.filter((a) => lx(a.enviado_em) >= seg).length >= d.config.max_avisos_semana) throw new Error("Já foram " + d.config.max_avisos_semana + " avisos esta semana. O próximo pode sair na segunda.");
      const mes = new Date().getMonth() + 1, lim = Date.now() - 30 * 864e5;
      const alvo = d.clientes.filter((c) => !c.apagado_em && c.tem_app && c.aceita_novidades && (p_segmento !== "loja" || c.loja_id === p_loja)
        && (p_segmento !== "ausentes" || !d.marcacoes.some((m) => m.cliente_id === c.id && +lx(m.inicio) > lim)) && (p_segmento !== "anos" || c.aniv_mes === mes));
      alvo.forEach((c) => msg(c.id, "aviso", p_titulo + ": " + p_texto));
      d.avisos.unshift({ id: uid(), titulo: p_titulo, texto: p_texto, segmento: p_segmento + (p_loja ? ":" + p_loja : ""), alcance: alvo.length, enviado_em: agora(), enviado_por: euId() });
      reg("Enviou o aviso «" + p_titulo + "» a " + alvo.length + " clientes"); return alvo.length;
    },
    reserva_estado({ p_id, p_estado }) {
      const r = d.reservas.find((x) => x.id === p_id); r.estado = p_estado;
      if (p_estado === "pronto") msg(r.cliente_id, "pronto", r.produto + " já está pronto para levantar.");
      reg("Reserva de " + nomeC(r.cliente_id) + ": " + p_estado);
    },
  };
  const TAB = { app_barbeiros: "barbeiros", app_precos: "precos", app_cortes: "cortes", app_premios: "premios", app_ganhar: "ganhar", app_destaques: "destaques", app_config: "config",
    app_clientes: "clientes", app_bloqueios: "bloqueios", app_espera: "espera", app_pedidos_dados: "pedidos" };
  const ROTULO = { app_precos: "serviços e preços", app_cortes: "cortes", app_premios: "prémios", app_ganhar: "pontos por ação", app_destaques: "destaques", app_config: "regras da app", app_bloqueios: "horas bloqueadas" };
  const copia = (x) => structuredClone(x);

  return {
    async carregar(desde, ate) {
      exigir(); ler();
      const resto = { ...d, mensagens: d.mensagens.slice().sort((a, b) => b.criado_em.localeCompare(a.criado_em)).slice(0, 100) };
      const resumo = d.clientes.map((c) => { const ms = d.marcacoes.filter((m) => m.cliente_id === c.id && m.estado === "concluida");
        return { id: c.id, visitas: ms.length, faltas: faltas(c.id), pontos: d.pontos.filter((p) => p.cliente_id === c.id).reduce((s, p) => s + p.pontos, 0), ultima: ms.reduce((a, m) => (m.inicio > (a || "") ? m.inicio : a), null) }; });
      return copia({ ...resto, resumo, marcacoes: d.marcacoes.filter((m) => m.inicio >= desde && m.inicio < ate), bloqueios: d.bloqueios.filter((b) => b.ate >= desde.slice(0, 10)), espera: d.espera.filter((w) => w.estado === "espera") });
    },
    async historico(cid) { exigir(); ler(); return copia(d.marcacoes.filter((m) => m.cliente_id === cid).sort((a, b) => lx(b.inicio) - lx(a.inicio)).slice(0, 20)); },
    async faltas(cid) { exigir(); ler(); return faltas(cid); },
    async acao(nome, args) { exigir(); ler(); const f = ACOES[nome]; if (!f) throw new Error("Ação desconhecida."); const r = f(args || {}); guardar(); return copia(r ?? null); },
    async guardar(tabela, linha, chave = "id") {
      exigir(); ler(); const k = TAB[tabela]; if (!k) throw new Error("Tabela desconhecida.");
      if (k === "config") { Object.assign(d.config, linha); reg("Mudou " + ROTULO[tabela]); guardar(); return copia(d.config); }
      const ks = chave.split(","), igual = (x) => ks.every((c) => x[c] === linha[c]);
      let r = linha.id || ks.length > 1 || ks[0] !== "id" ? d[k].find(igual) : null;
      if (r) Object.assign(r, linha); else { r = { id: uid(), ...linha }; d[k].push(r); }
      if (tabela === "app_clientes" && linha.aniv_dia !== undefined) reg("Mudou o aniversário de " + r.nome); else if (ROTULO[tabela]) reg("Mudou " + ROTULO[tabela]);
      guardar(); return copia(r);
    },
    async mudar(tabela, id, campos) { return this.guardar(tabela, { id, ...campos }); },
    async apagar(tabela, id) {
      exigir(); ler(); const k = TAB[tabela]; const i = d[k].findIndex((x) => x.id === id); if (i < 0) return;
      const x = d[k].splice(i, 1)[0]; if (tabela === "app_bloqueios") reg("Tirou o bloqueio: " + x.motivo); else if (tabela === "app_espera") reg("Tirou " + nomeC(x.cliente_id) + " da lista de espera");
      guardar();
    },
    reiniciar() { d = null; try { localStorage.removeItem(K); } catch { /* */ } },
    MESES,
  };
}
