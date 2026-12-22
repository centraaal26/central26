// Central 26 — leitor de códigos de barras e QR pela câmara (ou por um leitor USB/Bluetooth, que escreve o código e carrega em Enter).
// Usa o leitor do próprio browser quando existe (Chrome no Android); no iPhone e no resto usa a ZXing guardada na Central (vendor/).
let zxing = null;
function carregarZXing() {
  if (window.ZXing) return Promise.resolve(window.ZXing);
  if (zxing) return zxing;
  zxing = new Promise((ok, ko) => {
    const s = document.createElement("script"); s.src = "vendor/zxing-library-0.21.3.min.js";
    s.onload = () => ok(window.ZXing); s.onerror = () => { zxing = null; ko(new Error("Não foi possível carregar o leitor de códigos. Verifica a ligação à Internet.")); };
    document.head.appendChild(s);
  });
  return zxing;
}

const FORMATOS_NAT = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "qr_code", "data_matrix"];

// Lê os campos GS1 de um código de caixa (ex.: GS1-128 «(01)05601234567893(37)12»): artigo e quantidade
export function lerGS1(texto) {
  const t = String(texto || "").replace(/^\]C1|^\]e0|^\]d2/, "").replace(/[()]/g, "");
  if (!/^0[12]\d{14}/.test(t)) return null;
  const gtin = t.slice(2, 16);
  let resto = t.slice(16), qtd = null;
  const fixos = { "11": 6, "13": 6, "15": 6, "17": 6 };
  for (let i = 0; i < 6 && resto; i++) {
    resto = resto.replace(/^\u001d/, "");
    const ai = resto.slice(0, 2);
    if (fixos[ai]) { resto = resto.slice(2 + fixos[ai]); continue; }
    if (ai === "37" || ai === "10" || ai === "21") {
      const fim = resto.indexOf("\u001d"), v = fim < 0 ? resto.slice(2) : resto.slice(2, fim);
      if (ai === "37" && /^\d{1,8}$/.test(v)) qtd = +v;
      resto = fim < 0 ? "" : resto.slice(fim + 1);
      continue;
    }
    break;
  }
  return { gtin, qtd };
}

// Compara códigos sem ligar a zeros à esquerda (um EAN-13 dentro de um GTIN-14 começa por 0)
export const chaveCodigo = (s) => { const v = String(s || "").trim(); return /^\d+$/.test(v) ? v.replace(/^0+/, "") : v.toUpperCase(); };

/**
 * Abre o leitor em ecrã inteiro.
 * o = { titulo, dica, aoLer(texto, leitor) } — aoLer pode chamar leitor.pausar(), leitor.resultado(...), leitor.retomar()
 */
export async function abrirLeitorCodigos(o) {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const L = { pausado: false, ultimo: "", quando: 0, stream: null, timer: null, det: null, leitor: null, canvas: null };
  const el = document.createElement("div");
  el.className = "evl"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", o.titulo || "Ler código");
  el.innerHTML = '<div class="evl-topo"><div><b>' + esc(o.titulo || "Ler código") + '</b></div><button class="btn sec" data-lc="fechar">Fechar</button></div>' +
    '<div class="evl-video"><video playsinline muted autoplay></video><div class="evl-mira lc-mira" aria-hidden="true"></div></div>' +
    '<div class="evl-res evl-espera"><b>Aponta a câmara ao código de barras</b><span>' + esc(o.dica || "") + "</span></div>" +
    '<div class="lc-extra"></div>' +
    '<form class="evl-man" data-lc="manual"><input name="cod" autocomplete="off" inputmode="numeric" placeholder="Ou escreve o código (ou usa o leitor de mão)" aria-label="Código" autocorrect="off" spellcheck="false" maxlength="80"><button class="btn sec" type="submit">OK</button></form>';
  document.body.appendChild(el);
  const ctl = {
    el,
    pausar() { L.pausado = true; },
    retomar(atraso = 0) { setTimeout(() => { L.pausado = false; L.ultimo = ""; }, atraso); },
    resultado(tipo, titulo, linha, html) {
      const r = el.querySelector(".evl-res"); if (!r) return;
      r.className = "evl-res evl-" + tipo; r.innerHTML = "<b>" + esc(titulo) + "</b>" + (linha ? "<span>" + esc(linha) + "</span>" : "") + (html || "");
      if (tipo !== "espera") { try { navigator.vibrate?.(tipo === "ok" ? 80 : [60, 60, 60]); } catch { /* */ } }
    },
    extra(html) { const x = el.querySelector(".lc-extra"); if (x) x.innerHTML = html || ""; },
    fechar,
  };
  function lido(txt) {
    const t = String(txt || "").trim(); if (!t || L.pausado) return;
    if (t === L.ultimo && Date.now() - L.quando < 2500) return; // o mesmo código seguido na câmara conta uma vez
    L.ultimo = t; L.quando = Date.now();
    try { o.aoLer(t, ctl); } catch (e) { ctl.resultado("mau", "Não foi possível ler", e.message || ""); }
  }
  async function ciclo() {
    const v = el.querySelector("video");
    if (!v || !L.stream) return;
    try {
      if (v.readyState >= 2 && !L.pausado) {
        let txt = "";
        if (L.det) { const r = await L.det.detect(v); txt = r[0]?.rawValue || ""; }
        else if (L.leitor && window.ZXing) {
          const Z = window.ZXing, w = v.videoWidth, h = v.videoHeight, k = Math.min(1, 1024 / Math.max(w, h));
          const c = L.canvas || (L.canvas = document.createElement("canvas")); c.width = Math.round(w * k); c.height = Math.round(h * k);
          c.getContext("2d", { willReadFrequently: true }).drawImage(v, 0, 0, c.width, c.height);
          try { txt = L.leitor.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(c)))).getText(); }
          catch { txt = ""; } // nenhum código neste fotograma
        }
        if (txt) lido(txt);
      }
    } catch { /* fotograma ilegível */ }
    L.timer = setTimeout(ciclo, L.det ? 150 : 220);
  }
  function tecla(e) { if (e.key === "Escape") fechar(); }
  function fechar() {
    clearTimeout(L.timer); L.timer = null;
    L.stream?.getTracks().forEach((t) => t.stop()); L.stream = null;
    el.remove(); document.removeEventListener("keydown", tecla);
    o.aoFechar?.();
  }
  el.addEventListener("click", (e) => { if (e.target.closest('[data-lc="fechar"]')) fechar(); });
  el.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); const i = e.target.cod; const v = i.value.trim(); i.value = ""; if (v) { L.ultimo = ""; L.pausado = false; lido(v); } });
  document.addEventListener("keydown", tecla);
  if (window.matchMedia("(pointer:fine)").matches) el.querySelector("input").focus(); // computador: pronto para o leitor de mão
  try {
    if ("BarcodeDetector" in window) {
      try { const f = await window.BarcodeDetector.getSupportedFormats(); const usar = FORMATOS_NAT.filter((x) => f.includes(x)); if (usar.includes("ean_13") && usar.includes("code_128")) L.det = new window.BarcodeDetector({ formats: usar }); } catch { L.det = null; }
    }
    if (!L.det) {
      const Z = await carregarZXing();
      const hints = new Map();
      hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.ITF, Z.BarcodeFormat.QR_CODE, Z.BarcodeFormat.DATA_MATRIX]);
      hints.set(Z.DecodeHintType.TRY_HARDER, true);
      L.leitor = new Z.MultiFormatReader(); L.leitor.setHints(hints);
    }
    L.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    if (!el.isConnected) { L.stream.getTracks().forEach((t) => t.stop()); L.stream = null; return ctl; }
    const v = el.querySelector("video"); v.srcObject = L.stream; await v.play().catch(() => {});
    ciclo();
  } catch (e) {
    const negado = /NotAllowed|Permission/i.test(e?.name || e?.message || "");
    ctl.resultado("mau", negado ? "Sem acesso à câmara" : "Câmara indisponível", negado ? "Autoriza a câmara para este site nas definições do navegador. Entretanto, escreve o código no campo em baixo." : (e.message || "Usa o campo em baixo para escrever o código."));
  }
  return ctl;
}
