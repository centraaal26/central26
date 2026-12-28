// Registo rápido do resultado de um contacto comercial (v1.66): «Como correu?» com um toque.
// Usado na ficha do cliente, no separador Hoje do Comercial, na lista «A contactar» e no «Abordar hoje».
// Os cliques (data-acao="crm-res" / "crm-res-ok") são tratados no Comercial (crm.js).

export const RESULTADOS = {
  encomenda:       { r: "Fez encomenda" },
  interessado:     { r: "Interessado", prox: "Voltar a falar", dias: 3 },
  pediu_info:      { r: "Pediu catálogo ou preços", prox: "Enviar catálogo ou preços", dias: 0 },
  sem_resposta:    { r: "Sem resposta", prox: "Tentar outra vez", dias: 2 },
  voltar:          { r: "Voltar a contactar", prox: "Voltar a contactar", data: true },
  visita:          { r: "Marcou visita", prox: "Visita", data: true },
  nao_interessado: { r: "Não interessado" },
};
export const CANAIS_RAPIDO = { whatsapp: "WhatsApp", chamada: "Chamada", visita: "Visita", email: "Email" };

const escH = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// chave: identifica este bloco (o mesmo cliente pode aparecer em sítios diferentes).
// canal: canal já conhecido (ex.: «whatsapp» depois de abrir o WhatsApp); sem canal mostra a escolha.
// extra: atributos data-* a levar no clique (ex.: data-mk="<id da abordagem>").
// pedirData: { res } quando o resultado escolhido precisa de data (mostra o campo da data).
export function rapidoHtml({ chave, clienteId, canal, extra = "", pedirData = null, titulo = "Como correu?" }) {
  const k = escH(chave);
  let h = '<div class="ct-rapido" data-chave="' + k + '"><div class="ct-r-cab"><span class="ct-r-t">' + escH(titulo) + "</span>" +
    (canal ? "" : '<label class="sr" for="ct-r-canal-' + k + '">Por onde</label><select id="ct-r-canal-' + k + '" class="sel mini">' +
      Object.entries(CANAIS_RAPIDO).map(([v, r]) => '<option value="' + v + '">' + r + "</option>").join("") + "</select>") + "</div>" +
    '<div class="ct-r-chips">' + Object.entries(RESULTADOS).map(([v, o]) =>
      '<button type="button" class="ct-chip r-' + v + '" data-acao="crm-res" data-id="' + escH(clienteId) + '" data-res="' + v + '" data-chave="' + k + '"' +
      (canal ? ' data-canal="' + escH(canal) + '"' : "") + " " + extra + (pedirData?.res === v ? ' aria-pressed="true"' : "") + ">" + o.r + "</button>").join("") + "</div>";
  if (pedirData) {
    const hoje = new Date(), ymd = new Date(hoje.getTime() - hoje.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    h += '<div class="ct-r-data"><label for="ct-r-data-' + k + '">' + (pedirData.res === "visita" ? "Dia da visita" : "Quando voltar a contactar") + "</label>" +
      '<input id="ct-r-data-' + k + '" class="inp" type="date" min="' + ymd + '" value="' + escH(pedirData.data || "") + '">' +
      '<button type="button" class="btn pri" data-acao="crm-res-ok" data-id="' + escH(clienteId) + '" data-res="' + escH(pedirData.res) + '" data-chave="' + k + '"' +
      (canal ? ' data-canal="' + escH(canal) + '"' : "") + " " + extra + ">Guardar</button></div>";
  }
  return h + "</div>";
}
