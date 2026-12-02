// Central 26 — Semáforo do plano (Início da direção).
// Cada luz compara com o próprio passado ou com a frescura dos dados; não há metas definidas aqui
// (as metas são da direção). Números agregados, sem dados de clientes.
const DIA = 86400000;
const dataPt = (s) => { const [a, m, d] = String(s).split("-"); return d + "/" + m + "/" + a; };
const num = (v) => Number(v || 0).toLocaleString("pt-PT");

// verde = em dia ou a melhorar · amarelo = a abrandar · vermelho = parado ou a piorar · cinza = dados antigos, sem leitura possível
export function luzes(d, hoje = new Date()) {
  const L = [];
  let atrasada = !d.ultima_venda; // com a faturação desatualizada, as tendências de clientes ficam a cinzento (não são a situação atual)
  // 1. faturação na Central (SAF-T importado)
  if (!d.ultima_venda) L.push({ cor: "vermelho", nome: "Faturação na Central", valor: "Sem dados", nota: "Ainda não foi importado nenhum SAF-T.", href: "#comercial-importar" });
  else {
    const dias = Math.floor((new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()) - new Date(d.ultima_venda + "T00:00:00")) / DIA);
    atrasada = dias > 35;
    L.push({ cor: dias <= 35 ? "verde" : dias <= 45 ? "amarelo" : "vermelho", nome: "Faturação na Central", valor: "até " + dataPt(d.ultima_venda),
      nota: dias <= 35 ? "Em dia." : "Há " + dias + " dias sem faturas novas: falta importar o SAF-T do último mês.", href: "#comercial-importar" });
  }
  // 2. leituras de caixa nos últimos 7 dias
  const lj = d.leituras || [], emDia = lj.filter((l) => l.dias >= 5).length, alguma = lj.some((l) => l.dias > 0);
  if (lj.length) {
    const faltam = lj.filter((l) => l.dias < 5).map((l) => l.nome);
    L.push({ cor: emDia === lj.length ? "verde" : alguma ? "amarelo" : "vermelho", nome: "Leituras de caixa", valor: emDia + " de " + lj.length + " lojas",
      nota: emDia === lj.length ? "Todas as lojas registaram pelo menos 5 dias na última semana." : !alguma ? "Nenhuma loja registou a leitura na última semana." : "Por registar: " + faltam.join(", ") + ".", href: "#lojas" });
  }
  // 3. contactos comerciais: últimos 7 dias contra os 7 anteriores
  const c7 = +d.contactos_7 || 0, ca = +d.contactos_ant || 0;
  L.push({ cor: c7 === 0 ? "vermelho" : c7 >= ca ? "verde" : "amarelo", nome: "Contactos a clientes", valor: num(c7) + " esta semana",
    nota: c7 === 0 ? "Nenhum contacto registado no CRM nos últimos 7 dias." : "Na semana anterior: " + num(ca) + ".", href: "#comercial" });
  if (d.ultima_venda) {
    const ref = " (até " + dataPt(d.ultima_venda) + ")";
    const velho = atrasada ? " Faturação desatualizada: importa o SAF-T para ver a situação atual." : "";
    // 4. clientes ativos (compraram nos últimos 90 dias) contra um mês antes
    const a = +d.ativos || 0, aa = +d.ativos_antes || 0, va = aa ? (a - aa) / aa : 0;
    L.push({ cor: atrasada ? "cinza" : va >= 0 ? "verde" : va >= -0.1 ? "amarelo" : "vermelho", nome: "Clientes ativos", valor: num(a),
      nota: "Compraram nos últimos 90 dias" + ref + ". Um mês antes: " + num(aa) + "." + velho, href: "#comercial-analise" });
    // 5. clientes parados há mais de 90 dias contra um mês antes (menos é melhor)
    const p = +d.parados || 0, pa = +d.parados_antes || 0, vp = pa ? (p - pa) / pa : p ? 1 : 0;
    L.push({ cor: atrasada ? "cinza" : vp <= 0 ? "verde" : vp <= 0.1 ? "amarelo" : "vermelho", nome: "Clientes parados", valor: num(p),
      nota: "Sem comprar há mais de 90 dias" + ref + ". Um mês antes: " + num(pa) + "." + velho, href: "#comercial-analise" });
  }
  return L;
}

export function criarSemaforo({ S, api, esc, render }) {
  const Z = (S.semaforo = { estado: "por-carregar", dados: null, em: 0 });
  function carregar() {
    Z.estado = "a-carregar";
    api.semaforo().then((d) => { Object.assign(Z, { estado: "pronto", dados: d, em: Date.now() }); render(); })
      .catch(() => { Object.assign(Z, { estado: "erro", em: Date.now() }); render(); });
  }
  function bloco() {
    if (Z.estado !== "a-carregar" && Date.now() - Z.em > 5 * 60000) carregar();
    if (Z.estado === "erro") return "";
    let h = '<section class="semaforo" aria-label="Estado do plano"><h2>Estado do plano <span class="n">compara com o próprio passado, não com metas</span></h2>';
    if (!Z.dados) return h + '<div class="esqueleto"><i style="width:55%"></i><i style="width:35%"></i></div></section>';
    const L = luzes(Z.dados), rot = { verde: "Bem", amarelo: "Atenção", vermelho: "Agir", cinza: "Desatualizado" };
    h += '<ul class="sem-lista">' + L.map((l) =>
      '<li><a href="' + l.href + '" class="sem-l sem-' + l.cor + '"><span class="sem-luz" aria-hidden="true"></span><span class="sem-t"><b>' + esc(l.nome) + '</b><small>' + esc(l.nota) + '</small></span><span class="sem-v">' + esc(l.valor) + '<span class="sem-r">' + rot[l.cor] + "</span></span></a></li>").join("") + "</ul>";
    return h + "</section>";
  }
  function reiniciar() { Object.assign(Z, { estado: "por-carregar", dados: null, em: 0 }); }
  return { bloco, reiniciar };
}
