// Central 26 · bilhetes por email (usado pela função «woo»)
// Gera o QR de cada bilhete (PNG), o PDF dos bilhetes e o email da TwentySix, enviado pelo Resend.
// O email do cliente é lido do site no momento do envio e não fica guardado na Central.
import QRCode from "npm:qrcode@1.5.4";
import { PDFDocument, StandardFonts, rgb } from "npm:pdf-lib@1.17.1";
import fontkit from "npm:@pdf-lib/fontkit@1.1.1";

export type Bilhete = { fase: string; n: number; de: number; codigo: string; estado?: string; titular?: string | null };
export type Pedido = { evento: string; inicio: string | null; inicio_texto?: string; local: string; numero: string; bilhetes: Bilhete[]; imagem?: string; cor?: string; detalhe?: string;
  morada?: string; mapa?: string; estacionamento?: string; contacto?: string; origem?: string };
export type TipoEmail = "bilhetes" | "lembrete" | "convite";
// link do mapa: o que a direção definiu, ou uma pesquisa no Google Maps pela morada (ou pelo local)
export const linkMapa = (p: Pedido) => /^https:\/\//.test(p.mapa || "") ? String(p.mapa) : (p.morada || p.local) ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p.morada || p.local) : "";

const LISBOA = { timeZone: "Europe/Lisbon" } as const;
export function dataLonga(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const t = new Intl.DateTimeFormat("pt-PT", { ...LISBOA, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d);
  return t.charAt(0).toUpperCase() + t.slice(1);
}
export function hora(iso: string | null) {
  return iso ? new Intl.DateTimeFormat("pt-PT", { ...LISBOA, hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : "";
}
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

// ---------- QR desenhado (módulos arredondados e olhos redondos), em PNG de tons de cinzento ----------
// O mesmo desenho da página dos bilhetes e da Central. Correção de erros Q (25 %): aguenta os cantos arredondados.
export const codigoVisivel = (c: string) => { const x = String(c || "").replace(/^C26-/, ""); return x.length === 8 ? x.slice(0, 4) + " " + x.slice(4) : x; };
const sdRR = (px: number, py: number, cx: number, cy: number, hw: number, hh: number, r: number) => {
  const qx = Math.abs(px - cx) - hw + r, qy = Math.abs(py - cy) - hh + r;
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
};
let CRC: Uint32Array | null = null;
const crc32 = (b: Uint8Array) => {
  if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
  let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0;
};
async function zlib(dados: Uint8Array) {
  const cs = new CompressionStream("deflate"); const w = cs.writable.getWriter(); w.write(dados as Uint8Array<ArrayBuffer>); w.close();
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}
async function png(w: number, h: number, cinza: Uint8Array) {
  const linhas = new Uint8Array((w + 1) * h);
  for (let y = 0; y < h; y++) { linhas[y * (w + 1)] = 0; linhas.set(cinza.subarray(y * w, y * w + w), y * (w + 1) + 1); }
  const bloco = (tipo: string, d: Uint8Array) => {
    const out = new Uint8Array(12 + d.length), v = new DataView(out.buffer);
    v.setUint32(0, d.length); out.set(new TextEncoder().encode(tipo), 4); out.set(d, 8); v.setUint32(8 + d.length, crc32(out.subarray(4, 8 + d.length))); return out;
  };
  const ihdr = new Uint8Array(13), v = new DataView(ihdr.buffer); v.setUint32(0, w); v.setUint32(4, h); ihdr[8] = 8; ihdr[9] = 0;
  const partes = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), bloco("IHDR", ihdr), bloco("IDAT", await zlib(linhas)), bloco("IEND", new Uint8Array(0))];
  const tot = new Uint8Array(partes.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of partes) { tot.set(x, o); o += x.length; } return tot;
}
export async function qrPng(texto: string, largura = 600): Promise<Uint8Array> {
  const q = QRCode.create(texto, { errorCorrectionLevel: "Q" });
  const n: number = q.modules.size, m = 2, tot = n + 2 * m, esc = largura / tot;
  const escuro = (r: number, c: number) => r >= 0 && c >= 0 && r < n && c < n && !!q.modules.get(r, c);
  const olhos = [[0, 0], [n - 7, 0], [0, n - 7]];
  const px = new Uint8Array(largura * largura);
  for (let y = 0; y < largura; y++) for (let x = 0; x < largura; x++) {
    const u = (x + 0.5) / esc - m, v = (y + 0.5) / esc - m;
    let d = 9;
    const olho = olhos.find(([ox, oy]) => u >= ox - 0.5 && u < ox + 7.5 && v >= oy - 0.5 && v < oy + 7.5);
    if (olho) {
      const cx = olho[0] + 3.5, cy = olho[1] + 3.5;
      const anel = Math.max(sdRR(u, v, cx, cy, 3.5, 3.5, 2.1), -sdRR(u, v, cx, cy, 2.5, 2.5, 1.3));
      d = Math.min(anel, sdRR(u, v, cx, cy, 1.5, 1.5, 0.85));
    } else {
      const c = Math.floor(u), r = Math.floor(v);
      if (escuro(r, c)) d = sdRR(u, v, c + 0.5, r + 0.5, 0.45, 0.45, 0.4);
    }
    const cobre = Math.min(1, Math.max(0, 0.5 - d * esc));
    px[y * largura + x] = Math.round(255 * (1 - cobre));
  }
  return await png(largura, largura, px);
}

// ---------- PDF: um bilhete por página (A6) ----------
export type Fontes = { normal?: Uint8Array | null; negrito?: Uint8Array | null; preto?: Uint8Array | null };
export async function pdfBilhetes(p: Pedido, qrs: Uint8Array[], logo: Uint8Array | null, fontes: Fontes = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(p.evento + " · Bilhetes · encomenda " + p.numero);
  doc.setAuthor("TwentySix");
  doc.registerFontkit(fontkit);
  const emb = async (b: Uint8Array | null | undefined, alt: StandardFonts) => (b ? await doc.embedFont(b, { subset: true }).catch(() => null) : null) || await doc.embedFont(alt);
  const negrito = await emb(fontes.negrito, StandardFonts.HelveticaBold), normal = await emb(fontes.normal, StandardFonts.Helvetica), preto = await emb(fontes.preto, StandardFonts.HelveticaBold);
  const corEv = (() => { const c = corOk(p.cor); return rgb(parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255); })();
  const imgLogo = logo ? await doc.embedPng(logo).catch(() => null) : null;
  const W = 297.64, H = 419.53; // A6
  const tinta = rgb(0.08, 0.075, 0.07), cinza = rgb(0.42, 0.4, 0.37);
  const quando = [dataLonga(p.inicio), p.inicio ? (p.inicio_texto || "Início") + ": " + hora(p.inicio) : ""].filter(Boolean);
  for (let i = 0; i < p.bilhetes.length; i++) {
    const b = p.bilhetes[i];
    const pg = doc.addPage([W, H]);
    let y = H - 28;
    if (imgLogo) { const w = 64, h = (imgLogo.height / imgLogo.width) * w; pg.drawImage(imgLogo, { x: 22, y: y - h + 6, width: w, height: h }); }
    pg.drawText("Bilhete " + b.n + " de " + b.de, { x: W - 22 - normal.widthOfTextAtSize("Bilhete " + b.n + " de " + b.de, 9), y: y - 8, size: 9, font: normal, color: cinza });
    y -= 52;
    pg.drawText(p.evento.toUpperCase(), { x: 22, y, size: 22, font: preto, color: tinta });
    y -= 18;
    for (const l of quando) { pg.drawText(l, { x: 22, y, size: 9.5, font: normal, color: tinta }); y -= 13; }
    if (p.local) {
      // parte o local em linhas que caibam na página (no máximo 2)
      const pal = p.local.split(/\s+/), linhas: string[] = []; let l = "";
      for (const w of pal) { const t = l ? l + " " + w : w; if (normal.widthOfTextAtSize(t, 9.5) > W - 44 && l) { linhas.push(l); l = w; } else l = t; }
      if (l) linhas.push(l);
      for (const t of linhas.slice(0, 2)) { pg.drawText(t, { x: 22, y, size: 9.5, font: normal, color: tinta }); y -= 13; }
    }
    y -= 4;
    pg.drawRectangle({ x: 22, y: y - 3, width: 3, height: 13, color: corEv });
    pg.drawText((b.fase || "Bilhete").toUpperCase(), { x: 30, y, size: 9.5, font: preto, color: tinta });
    y -= 16;
    const tit = b.titular ? b.titular.toUpperCase() : "Nome por atribuir na página dos bilhetes";
    pg.drawText(tit, { x: 22, y, size: b.titular ? 12 : 9, font: b.titular ? preto : normal, color: b.titular ? tinta : cinza, maxWidth: W - 44 });
    const qr = await doc.embedPng(qrs[i]);
    const lado = 160, qx = (W - lado) / 2, qy = 72;
    pg.drawImage(qr, { x: qx, y: qy, width: lado, height: lado });
    const cod = codigoVisivel(b.codigo);
    pg.drawText("CÓDIGO", { x: (W - normal.widthOfTextAtSize("CÓDIGO", 6.5)) / 2, y: qy - 10, size: 6.5, font: normal, color: cinza });
    const tam = 15, esp = 3.2, larg = [...cod].reduce((s2, ch) => s2 + preto.widthOfTextAtSize(ch, tam) + esp, -esp);
    let cx = (W - larg) / 2;
    for (const ch of cod) { pg.drawText(ch, { x: cx, y: qy - 28, size: tam, font: preto, color: tinta }); cx += preto.widthOfTextAtSize(ch, tam) + esp; }
    const pe = "Encomenda n.º " + p.numero + " · cada código só dá uma entrada";
    pg.drawText(pe, { x: (W - normal.widthOfTextAtSize(pe, 7.5)) / 2, y: 26, size: 7.5, font: normal, color: cinza });
  }
  return await doc.save();
}

// ---------- email ----------
const corOk = (c?: string) => (/^#[0-9A-Fa-f]{6}$/.test(String(c || "")) ? String(c) : "#C8A46A");
export function htmlEmail(p: Pedido, o: { nome?: string; link: string; logoUrl: string; imagemUrl?: string; google?: string | null; tipo?: TipoEmail }) {
  const n = p.bilhetes.length, cor = corOk(p.cor), tipo = o.tipo || "bilhetes", mapa = linkMapa(p);
  const F = "Montserrat,Helvetica,Arial,sans-serif";
  const faltam = p.bilhetes.filter((b) => !b.titular).length;
  const linha = (rot: string, val: string) => val ? '<tr><td style="padding:7px 0;border-top:1px solid #2a2725;font:700 11px ' + F + ';letter-spacing:.1em;text-transform:uppercase;color:#8f8981;width:124px;padding-right:12px;vertical-align:top">' + rot + '</td>' +
    '<td style="padding:7px 0;border-top:1px solid #2a2725;font:400 15px/1.4 ' + F + ';color:#f4f1ec">' + val + "</td></tr>" : "";
  const card = (b: Bilhete, i: number) =>
    '<tr><td style="padding:0 0 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#1d1b19;border-top:4px solid ' + cor + '">' +
    '<tr><td style="padding:18px 22px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
    '<td style="font:800 13px ' + F + ';color:' + cor + ';text-transform:uppercase;letter-spacing:.16em">' + esc(b.fase || "Bilhete") + "</td>" +
    '<td align="right" style="font:600 12px ' + F + ';color:#8f8981;white-space:nowrap;letter-spacing:.06em">' + b.n + " / " + b.de + "</td></tr></table></td></tr>" +
    '<tr><td style="padding:8px 22px 0;font:' + (b.titular ? "800 22px/1.2" : "600 15px/1.4") + " " + F + ';color:' + (b.titular ? "#ffffff" : "#e58bb5") + ';text-transform:' + (b.titular ? "uppercase" : "none") + '">' + (b.titular ? esc(b.titular) : "Nome por atribuir") + "</td></tr>" +
    '<tr><td align="center" style="padding:18px 22px 0"><table role="presentation" cellpadding="0" cellspacing="0" style="background:#ffffff"><tr><td style="padding:12px"><img src="cid:qr' + i + '" width="196" height="196" alt="Código QR do bilhete ' + b.n + '" style="display:block;width:196px;height:196px;border:0"></td></tr></table></td></tr>' +
    '<tr><td align="center" style="padding:14px 22px 2px;font:600 11px ' + F + ';color:#8f8981;letter-spacing:.18em;text-transform:uppercase">Código</td></tr>' +
    '<tr><td align="center" style="padding:0 22px 20px;font:800 24px ' + F + ';color:#ffffff;letter-spacing:.24em">' + esc(codigoVisivel(b.codigo)) + "</td></tr></table></td></tr>";
  const passo = (num: string, txt: string) => '<tr><td style="padding:6px 12px 6px 0;vertical-align:top;width:28px"><div style="width:24px;height:24px;background:' + cor + ';color:#ffffff;font:800 13px/24px ' + F + ';text-align:center">' + num + "</div></td>" +
    '<td style="padding:8px 0 6px;font:400 14.5px/1.5 ' + F + ';color:#d9d4cc">' + txt + "</td></tr>";
  return '<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700;800&display=swap" rel="stylesheet"><title>' + esc(p.evento) + "</title></head>" +
    '<body style="margin:0;padding:0;background:#0b0a09">' +
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0">' + (tipo === "lembrete" ? "É amanhã: " + esc(p.evento) + ". Os seus bilhetes e como chegar." : (n === 1 ? "O seu bilhete" : "Os seus " + n + " bilhetes") + " para " + esc(p.evento) + " · " + esc(dataLonga(p.inicio))) + "</div>" +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0a09"><tr><td align="center" style="padding:28px 12px 36px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">' +
    '<tr><td align="center" style="padding:0 0 22px"><img src="' + esc(o.logoUrl) + '" width="104" alt="TwentySix" style="display:block;width:104px;height:auto;border:0"></td></tr>' +
    '<tr><td style="background:#151413">' +
    (o.imagemUrl ? '<img src="' + esc(o.imagemUrl) + '" width="560" alt="' + esc(p.evento) + '" style="display:block;width:100%;max-width:560px;height:auto;border:0">' : "") +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' +
    '<tr><td style="padding:26px 28px 6px">' +
    '<div style="font:800 12px ' + F + ';letter-spacing:.18em;text-transform:uppercase;color:' + cor + '">' + (tipo === "lembrete" ? "É amanhã" : tipo === "convite" ? (n === 1 ? "Convite" : n + " convites") : n === 1 ? "Bilhete confirmado" : n + " bilhetes confirmados") + "</div>" +
    '<div style="font:800 30px/1.1 ' + F + ';color:#ffffff;margin:8px 0 6px;text-transform:uppercase;letter-spacing:.04em">' + esc(p.evento) + "</div>" +
    '<div style="font:400 15px/1.5 ' + F + ';color:#bdb6ad">' + (tipo === "lembrete" ? (o.nome ? "Olá " + esc(o.nome) + ", está" : "Está") + " quase! Amanhã é dia de " + esc(p.evento) + ". Deixamos aqui os bilhetes e o caminho, para chegar sem pressas."
      : tipo === "convite" ? (o.nome ? "Olá " + esc(o.nome) + ", a" : "A") + " TwentySix tem o prazer de o convidar para o " + esc(p.evento) + "."
      : o.nome ? "Olá " + esc(o.nome) + ", obrigado pela sua compra." : "Obrigado pela sua compra.") + "</div></td></tr>" +
    '<tr><td style="padding:14px 28px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' +
    linha("Data", esc(dataLonga(p.inicio))) + linha("Horário", p.inicio ? esc((p.inicio_texto || "Início") + " às " + hora(p.inicio)) + (p.detalhe ? "<br>" + esc(p.detalhe) : "") : esc(p.detalhe || "")) +
    linha("Local", esc(p.local) + (p.morada ? "<br>" + esc(p.morada) : "")) + linha("Estacionamento", esc(p.estacionamento || "").replace(/\n/g, "<br>")) + linha("Contacto", esc(p.contacto || "")) +
    (tipo === "convite" ? "" : linha("Encomenda", "n.º " + esc(p.numero))) + "</table></td></tr>" +
    (mapa ? '<tr><td style="padding:4px 28px 0"><a href="' + esc(mapa) + '" style="font:700 14px ' + F + ';color:' + cor + ';text-decoration:none">Abrir no mapa &rsaquo;</a></td></tr>' : "") +
    '<tr><td style="padding:18px 28px 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + p.bilhetes.map(card).join("") + "</table></td></tr>" +
    '<tr><td align="center" style="padding:6px 28px 6px"><a href="' + esc(o.link) + '" style="display:inline-block;padding:16px 28px;background:' + cor + ';color:#ffffff;font:800 13px ' + F + ';text-decoration:none;letter-spacing:.16em;text-transform:uppercase">' + (faltam ? "Atribuir nomes e ver os bilhetes" : "Abrir os bilhetes") + "</a></td></tr>" +
    (o.google ? '<tr><td align="center" style="padding:8px 28px 4px"><a href="' + esc(o.google) + '" style="font:600 14px ' + F + ';color:#ffffff">Guardar no Google Wallet</a></td></tr>' : "") +
    '<tr><td style="padding:22px 28px 6px;font:800 12px ' + F + ';letter-spacing:.16em;text-transform:uppercase;color:#8f8981">Como entrar</td></tr>' +
    '<tr><td style="padding:0 28px 22px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' +
    passo("1", faltam ? "Atribua o nome de cada pessoa na página dos bilhetes. Cada bilhete é pessoal e o nome não pode ser mudado depois." : "Cada bilhete é pessoal e está em nome de quem o vai usar.") +
    passo("2", "Leve o documento de identificação: o nome é confirmado à entrada.") +
    passo("3", "Mostre o código QR no telemóvel ou impresso (o PDF segue em anexo). Se o QR não ler, a equipa escreve o código de 8 caracteres. Cada código só dá uma entrada.") +
    "</table></td></tr></table></td></tr>" +
    '<tr><td align="center" style="padding:22px 20px 0;font:400 12px/1.6 ' + F + ';color:#77706a">Não partilhe este email nem os códigos: quem chegar primeiro com um código usa a entrada.<br>TwentySix · <a href="https://twentysix.pt" style="color:#77706a">twentysix.pt</a></td></tr>' +
    "</table></td></tr></table></body></html>";
}

export function textoEmail(p: Pedido, o: { nome?: string; link: string; tipo?: TipoEmail }) {
  const quando = [dataLonga(p.inicio), p.inicio ? (p.inicio_texto || "Início") + " às " + hora(p.inicio) : ""].filter(Boolean).join(" · ");
  const abre = o.tipo === "lembrete" ? "Está quase! Amanhã é dia de " : o.tipo === "convite" ? "A TwentySix tem o prazer de o convidar para o " : "Obrigado pela sua compra. ";
  const mapa = linkMapa(p);
  return (o.nome ? "Olá " + o.nome + "," : "Olá,") + "\n\n" + abre + p.evento + (quando ? " · " + quando : "") + (p.local ? " · " + p.local : "") + (p.morada ? " (" + p.morada + ")" : "") + ".\n\n" +
    (mapa ? "Mapa: " + mapa + "\n" : "") + (p.estacionamento ? "Estacionamento: " + p.estacionamento + "\n" : "") + (p.contacto ? "Contacto: " + p.contacto + "\n" : "") + (mapa || p.estacionamento || p.contacto ? "\n" : "") +
    "Os seus bilhetes (encomenda n.º " + p.numero + "): " + o.link + "\n\n" + p.bilhetes.map((b) => "Bilhete " + b.n + " de " + b.de + " · " + (b.fase || "") + " · " + (b.titular || "nome por atribuir") + " · código " + codigoVisivel(b.codigo)).join("\n") +
    "\n\nApresente o código QR à entrada, no telemóvel ou impresso. Cada código só dá uma entrada.\n\nTwentySix · twentysix.pt";
}

// RESEND_BILHETES_KEY liga só os bilhetes; RESEND_API_KEY liga também os avisos da equipa por email (função enviar-push)
export const chaveEmail = () => (Deno.env.get("RESEND_BILHETES_KEY") || Deno.env.get("RESEND_API_KEY") || "").trim();

// endereço da página dos bilhetes: BILHETES_PAGINA (ex.: https://bilhetes.twentysix.pt/) ou a página da Central
export function paginaBilhetes(base: string) {
  const p = (Deno.env.get("BILHETES_PAGINA") || "").trim();
  return /^https:\/\/[^\s#?]+$/.test(p) ? p : base + "bilhete.html";
}

// imagem dentro do próprio email (cid:), para não depender de outro domínio; se falhar, fica o endereço
async function imagemInline(url: string, id: string) {
  if (!url) return null;
  try {
    const r = await fetch(url);
    const tipo = r.headers.get("content-type") || "";
    if (!r.ok || !/^image\/(png|jpe?g)/.test(tipo)) return null;
    const b = new Uint8Array(await r.arrayBuffer());
    if (b.length > 400_000) return null;
    return { filename: id + (tipo.includes("png") ? ".png" : ".jpg"), content: b64(b), content_id: id };
  } catch { return null; }
}

export async function enviarEmail(p: Pedido, o: { para: string; nome?: string; link: string; base: string; google?: string | null; tipo?: TipoEmail }) {
  const chave = chaveEmail();
  if (!chave) throw new Error("Os emails ainda não estão ligados: falta o segredo RESEND_BILHETES_KEY (ou RESEND_API_KEY) no Supabase.");
  const validos = p.bilhetes.filter((b) => b.estado !== "cancelado");
  const P = { ...p, bilhetes: validos };
  const qrs = await Promise.all(validos.map((b) => qrPng(b.codigo)));
  const buscar = async (url: string) => { try { const r = await fetch(url); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; } catch { return null; } };
  const [logo, fN, fB, fP] = await Promise.all([buscar(o.base + "img/logo-twentysix-preto.png"), buscar(o.base + "fonts/montserrat-400.ttf"), buscar(o.base + "fonts/montserrat-700.ttf"), buscar(o.base + "fonts/montserrat-800.ttf")]);
  const pdf = await pdfBilhetes(P, qrs, logo, { normal: fN, negrito: fB, preto: fP });
  const remetente = (Deno.env.get("BILHETES_REMETENTE") || "").trim() || "TwentySix <bilhetes@avisos.twentysix.pt>";
  const responder = (Deno.env.get("BILHETES_RESPONDER_PARA") || "").trim();
  const n = validos.length;
  const urlLogo = o.base + "img/logo-twentysix-branco.png";
  const urlImagem = p.imagem ? (/^https:\/\//.test(p.imagem) ? p.imagem : o.base + p.imagem.replace(/^\/+/, "")) : "";
  const [aLogo, aImagem] = await Promise.all([imagemInline(urlLogo, "logo"), imagemInline(urlImagem, "evento")]);
  const corpo: Record<string, unknown> = {
    from: remetente, to: [o.para],
    subject: o.tipo === "lembrete" ? "É amanhã: " + p.evento + " · os seus bilhetes e como chegar"
      : o.tipo === "convite" ? "Convite para " + p.evento + (p.inicio ? " · " + dataLonga(p.inicio).replace(/^[^,]+, /, "") : "")
      : (n === 1 ? "O seu bilhete" : "Os seus bilhetes") + " para " + p.evento + (p.inicio ? " · " + dataLonga(p.inicio).replace(/^[^,]+, /, "") : ""),
    html: htmlEmail(P, { nome: o.nome, link: o.link, logoUrl: aLogo ? "cid:logo" : urlLogo, imagemUrl: aImagem ? "cid:evento" : urlImagem, google: o.google, tipo: o.tipo }),
    text: textoEmail(P, { nome: o.nome, link: o.link, tipo: o.tipo }),
    attachments: [
      ...(aLogo ? [aLogo] : []), ...(aImagem ? [aImagem] : []),
      ...qrs.map((q, i) => ({ filename: "qr-" + (i + 1) + ".png", content: b64(q), content_id: "qr" + i })),
      { filename: "Bilhetes " + p.evento + " " + p.numero + ".pdf", content: b64(pdf) },
    ],
  };
  if (responder) corpo.reply_to = responder;
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + chave, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  if (!r.ok) {
    const t = await r.text(); let m = t; try { m = JSON.parse(t).message || t; } catch { /* */ }
    if (/domain/i.test(m) && /verif/i.test(m)) throw new Error("O Resend recusou o remetente: o domínio do email ainda não está verificado no Resend.");
    throw new Error("O serviço de email recusou o envio: " + String(m).slice(0, 200));
  }
  return (await r.json())?.id || "";
}

// ---------- inquérito no dia seguinte (sem QR nem PDF) ----------
export async function enviarInquerito(p: Pedido, o: { para: string; nome?: string; link: string; base: string }) {
  const chave = chaveEmail();
  if (!chave) throw new Error("Os emails ainda não estão ligados.");
  const cor = corOk(p.cor), F = "Helvetica,Arial,sans-serif";
  const urlLogo = o.base + "img/logo-twentysix-branco.png";
  const aLogo = await imagemInline(urlLogo, "logo");
  const html = '<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>' + esc(p.evento) + "</title></head>" +
    '<body style="margin:0;padding:0;background:#0b0a09"><div style="display:none;max-height:0;overflow:hidden;opacity:0">Obrigado por ter vindo. Diga-nos o que achou: demora um minuto.</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0a09"><tr><td align="center" style="padding:28px 12px 36px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">' +
    '<tr><td align="center" style="padding:0 0 22px"><img src="' + (aLogo ? "cid:logo" : esc(urlLogo)) + '" width="104" alt="TwentySix" style="display:block;width:104px;height:auto;border:0"></td></tr>' +
    '<tr><td style="background:#151413;padding:28px">' +
    '<div style="font:800 12px ' + F + ';letter-spacing:.18em;text-transform:uppercase;color:' + cor + '">Obrigado por ter vindo</div>' +
    '<div style="font:800 28px/1.1 ' + F + ';color:#ffffff;margin:8px 0 12px;text-transform:uppercase">' + esc(p.evento) + "</div>" +
    '<div style="font:400 15px/1.6 ' + F + ';color:#d9d4cc">' + (o.nome ? "Olá " + esc(o.nome) + ", o" : "O") + "brigado por ter estado connosco. Queremos que o próximo seja ainda melhor: diga-nos o que achou. São três perguntas e demora um minuto.</div>" +
    '<div style="padding:22px 0 4px;text-align:center"><a href="' + esc(o.link) + '" style="display:inline-block;padding:16px 28px;background:' + cor + ';color:#ffffff;font:800 13px ' + F + ';text-decoration:none;letter-spacing:.16em;text-transform:uppercase">Responder ao inquérito</a></div>' +
    "</td></tr>" +
    '<tr><td align="center" style="padding:22px 20px 0;font:400 12px/1.6 ' + F + ';color:#77706a">As respostas são anónimas.<br>TwentySix · <a href="https://twentysix.pt" style="color:#77706a">twentysix.pt</a></td></tr>' +
    "</table></td></tr></table></body></html>";
  const remetente = (Deno.env.get("BILHETES_REMETENTE") || "").trim() || "TwentySix <bilhetes@avisos.twentysix.pt>";
  const responder = (Deno.env.get("BILHETES_RESPONDER_PARA") || "").trim();
  const corpo: Record<string, unknown> = {
    from: remetente, to: [o.para], subject: "Obrigado por ter vindo ao " + p.evento + " · o que achou?", html,
    text: (o.nome ? "Olá " + o.nome + "," : "Olá,") + "\n\nObrigado por ter estado connosco no " + p.evento + ". Diga-nos o que achou (três perguntas, um minuto): " + o.link + "\n\nAs respostas são anónimas.\n\nTwentySix · twentysix.pt",
    attachments: aLogo ? [aLogo] : [],
  };
  if (responder) corpo.reply_to = responder;
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + chave, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  if (!r.ok) { const t = await r.text(); let m = t; try { m = JSON.parse(t).message || t; } catch { /* */ } throw new Error("O serviço de email recusou o envio: " + String(m).slice(0, 200)); }
  return (await r.json())?.id || "";
}
