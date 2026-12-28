// Abrir conversas do WhatsApp a partir da Central (v1.65).
// No telemóvel fica o link normal (abre a app). No computador, a Central pergunta uma vez por aparelho como se abre:
//  • «App do WhatsApp»: abre a app do computador (se estiver fechada, o computador abre-a), sem abrir separadores;
//  • «WhatsApp Web»: abre sempre no MESMO separador do navegador, em vez de um separador novo por cada envio.
// Uma página web não consegue ver que programas estão abertos no computador; por isso a escolha é guardada
// neste aparelho e pode ser mudada em Mais → WhatsApp neste computador.

const CHAVE = "central26-whatsapp";
const SEPARADOR = "central26-whatsapp";

export const eComputador = () =>
  matchMedia("(pointer: fine)").matches && !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) && !(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function modoWa() { try { return localStorage.getItem(CHAVE) || ""; } catch { return ""; } }
export function definirModoWa(m) { try { m ? localStorage.setItem(CHAVE, m) : localStorage.removeItem(CHAVE); } catch { /* sem armazenamento */ } }

function partes(href) {
  const u = new URL(href);
  return { phone: u.pathname.replace(/\D/g, ""), text: u.searchParams.get("text") || "" };
}
const consulta = ({ phone, text }) => (phone ? "phone=" + phone + "&" : "") + "text=" + encodeURIComponent(text);

function abrirApp(p) { location.href = "whatsapp://send?" + consulta(p); }
function abrirWeb(p) {
  const url = "https://web.whatsapp.com/send?" + consulta(p);
  const w = window.open(url, SEPARADOR); // o nome faz o navegador reaproveitar o separador já aberto
  if (!w) { location.href = url; return; }
  try { w.opener = null; } catch { /* já noutro domínio */ }
  try { w.focus(); } catch { /* */ }
}

const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function perguntar() {
  return new Promise((resolver) => {
    const div = document.createElement("div");
    div.className = "conflito";
    div.innerHTML = '<div class="conflito-caixa wa-escolha" role="dialog" aria-modal="true" aria-labelledby="wa-t">' +
      '<h2 id="wa-t">Como abres o WhatsApp neste computador?</h2>' +
      "<p>A Central guarda a escolha neste computador. Podes mudá-la quando quiseres em Mais → WhatsApp neste computador.</p>" +
      '<div class="wa-opcoes">' +
      '<button class="wa-op" data-c="app"><b>App do WhatsApp</b><span>Abre a conversa na app do computador. Se estiver fechada, o computador abre-a.</span></button>' +
      '<button class="wa-op" data-c="web"><b>WhatsApp Web</b><span>Abre no navegador, sempre no mesmo separador.</span></button>' +
      "</div>" +
      '<div class="conflito-acoes"><button class="btn sec" data-c="">Cancelar</button></div></div>';
    const fechar = (v) => { div.remove(); removeEventListener("keydown", tecla, true); resolver(v); };
    const tecla = (e) => { if (e.key === "Escape") { e.stopPropagation(); fechar(""); } };
    div.addEventListener("click", (e) => { const b = e.target.closest("[data-c]"); if (b) fechar(b.dataset.c); else if (e.target === div) fechar(""); });
    addEventListener("keydown", tecla, true);
    document.body.append(div);
    div.querySelector('[data-c="app"]').focus();
  });
}

// Todos os botões de WhatsApp da Central são links https://wa.me/…: no computador, trata-os aqui.
// Não para o clique: as ações próprias de cada botão (ex.: marcar o cliente como contactado) continuam a correr.
export function ligarWhatsapp() {
  document.addEventListener("click", async (e) => {
    const a = e.target.closest?.('a[href^="https://wa.me/"]');
    if (!a || !eComputador() || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    const p = partes(a.href);
    let m = modoWa();
    if (!m) { m = await perguntar(); if (!m) return; definirModoWa(m); }
    if (m === "app") abrirApp(p); else abrirWeb(p);
  }, true);
}

// Cartão em Mais (só no computador)
export function secaoWa() {
  if (!eComputador()) return "";
  const m = modoWa();
  const op = (v, t) => '<option value="' + v + '"' + (m === v ? " selected" : "") + ">" + escH(t) + "</option>";
  return '<section class="cartao-sec"><h3>WhatsApp neste computador</h3><p>Como se abrem os botões «WhatsApp» da Central neste computador.</p>' +
    '<div class="campo"><label for="wa-modo">Abrir com</label><select id="wa-modo">' +
    op("", "Perguntar da próxima vez") + op("app", "App do WhatsApp") + op("web", "WhatsApp Web, sempre no mesmo separador") + "</select></div></section>";
}
