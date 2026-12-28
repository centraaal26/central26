// Central 26 · bilhetes por email (usado pela função «woo»)
// Gera o QR de cada bilhete (PNG), o PDF dos bilhetes e o email da TwentySix, enviado pelo Resend.
// O email do cliente é lido do site no momento do envio e não fica guardado na Central.
import QRCode from "npm:qrcode@1.5.4";
import { PDFDocument, StandardFonts, rgb } from "npm:pdf-lib@1.17.1";
import fontkit from "npm:@pdf-lib/fontkit@1.1.1";

export type Bilhete = { fase: string; n: number; de: number; codigo: string; estado?: string; titular?: string | null };
export type Pedido = { evento: string; inicio: string | null; inicio_texto?: string; local: string; numero: string; bilhetes: Bilhete[]; imagem?: string; cor?: string; detalhe?: string;
  morada?: string; mapa?: string; estacionamento?: string; contacto?: string; origem?: string; cores?: Record<string, string>; logo?: string;
  colega?: { codigo: string; pct: number; colegas: number } | null };
const MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
// «SEGUNDA · 25 JAN 2027», como no cartaz
export function dataCartaz(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso), tz = { timeZone: "Europe/Lisbon" } as const;
  const [dia, mes, ano] = d.toLocaleDateString("pt-PT", { ...tz, day: "numeric", month: "numeric", year: "numeric" }).split(/\D+/).map(Number);
  const sem = d.toLocaleDateString("pt-PT", { ...tz, weekday: "long" }).replace(/-feira/, "").toUpperCase();
  return sem + " · " + dia + " " + MESES[mes - 1] + " " + ano;
}
const corDaFase = (p: Pedido, fase: string, alt: string) => { const c = p.cores?.[fase]; return /^#[0-9A-Fa-f]{6}$/.test(c || "") ? String(c) : alt; };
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
export async function pdfBilhetes(p: Pedido, qrs: Uint8Array[], logo: Uint8Array | null, fontes: Fontes = {}, logoEvento: Uint8Array | null = null): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(p.evento + " · Bilhetes · encomenda " + p.numero);
  doc.setAuthor("TwentySix");
  doc.registerFontkit(fontkit);
  const emb = async (b: Uint8Array | null | undefined, alt: StandardFonts) => (b ? await doc.embedFont(b, { subset: false }).catch(() => null) : null) || await doc.embedFont(alt);
  const normal = await emb(fontes.normal, StandardFonts.Helvetica), forte = await emb(fontes.negrito, StandardFonts.HelveticaBold);
  const rgbDe = (c: string) => rgb(parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255);
  // cor da fase no papel branco: as muito claras (ex.: branco) passam a preto
  const corPapel = (c: string) => { const r = parseInt(c.slice(1, 3), 16), g = parseInt(c.slice(3, 5), 16), b = parseInt(c.slice(5, 7), 16); return (0.299 * r + 0.587 * g + 0.114 * b) > 200 ? rgb(0.08, 0.08, 0.08) : rgbDe(c); };
  const imgLogo = logo ? await doc.embedPng(logo).catch(() => null) : null;
  const imgEvento = logoEvento ? await doc.embedPng(logoEvento).catch(() => null) : null;
  const W = 297.64, H = 419.53; // A6
  const tinta = rgb(0.07, 0.07, 0.07), cinza = rgb(0.45, 0.43, 0.4);
  const centro = (pg: ReturnType<typeof doc.addPage>, t: string, y: number, tam: number, f = normal, cor = tinta, esp = 0) => {
    const larg = [...t].reduce((s2, ch) => s2 + f.widthOfTextAtSize(ch, tam) + esp, -esp); let x = (W - larg) / 2;
    if (!esp) { pg.drawText(t, { x, y, size: tam, font: f, color: cor }); return; }
    for (const ch of t) { pg.drawText(ch, { x, y, size: tam, font: f, color: cor }); x += f.widthOfTextAtSize(ch, tam) + esp; }
  };
  const partir = (t: string, tam: number, max: number) => { const out: string[] = []; let l = ""; for (const w of t.split(/\s+/)) { const c = l ? l + " " + w : w; if (normal.widthOfTextAtSize(c, tam) > max && l) { out.push(l); l = w; } else l = c; } if (l) out.push(l); return out; };
  for (let i = 0; i < p.bilhetes.length; i++) {
    const b = p.bilhetes[i];
    const pg = doc.addPage([W, H]);
    let y = H - 24;
    if (imgLogo) { const w = 58, h = (imgLogo.height / imgLogo.width) * w; pg.drawImage(imgLogo, { x: 18, y: y - h + 8, width: w, height: h }); }
    const nn = b.n + " / " + b.de; pg.drawText(nn, { x: W - 20 - normal.widthOfTextAtSize(nn, 11), y: y - 8, size: 11, font: normal, color: cinza });
    // logótipo do evento (ou o nome) e as linhas do cartaz
    if (imgEvento) { const w = 150, h = (imgEvento.height / imgEvento.width) * w; y -= 14 + h; pg.drawImage(imgEvento, { x: (W - w) / 2, y, width: w, height: h }); y -= 16; }
    else { y -= 46; centro(pg, p.evento.toUpperCase(), y, 26, forte); y -= 18; }
    if (p.inicio) { centro(pg, dataCartaz(p.inicio), y, 12.5, forte, tinta, 0.4); y -= 14; centro(pg, ((p.inicio_texto || "Início") + " " + hora(p.inicio).replace(":", "H")).toUpperCase(), y, 10.5); y -= 12.5; }
    if (p.detalhe) { centro(pg, p.detalhe.toUpperCase(), y, 10.5); y -= 12.5; }
    for (const t of partir((p.local || "").toUpperCase(), 10.5, W - 50).slice(0, 2)) { centro(pg, t, y, 10.5); y -= 12.5; }
    // fase na cor do cartaz e o nome
    y -= 12;
    const corF = corPapel(corDaFase(p, b.fase, corOk(p.cor)));
    centro(pg, (b.fase || "Bilhete").toUpperCase(), y, 24, normal, corF); y -= 16;
    centro(pg, b.titular ? b.titular.toUpperCase() : "Nome por atribuir na página dos bilhetes", y, b.titular ? 14 : 9.5, b.titular ? forte : normal, b.titular ? tinta : cinza);
    // QR e código
    const qr = await doc.embedPng(qrs[i]);
    const lado = Math.min(150, y - 82), qx = (W - lado) / 2, qy = 66;
    pg.drawImage(qr, { x: qx, y: qy, width: lado, height: lado });
    centro(pg, "CÓDIGO", qy - 10, 7, forte, cinza, 1.2);
    centro(pg, codigoVisivel(b.codigo), qy - 30, 19, forte, tinta, 3.2);
    const pe = (p.origem && p.origem !== "site" ? "" : "Encomenda n.º " + p.numero + " · ") + "cada código só dá uma entrada";
    centro(pg, pe, 18, 8, normal, cinza);
  }
  return await doc.save();
}

// ---------- email ----------
const corOk = (c?: string) => (/^#[0-9A-Fa-f]{6}$/.test(String(c || "")) ? String(c) : "#C8A46A");
// cor do texto por cima de uma cor de fundo (escuro nas cores claras, como o branco)
const sobre = (c: string) => { const r = parseInt(c.slice(1, 3), 16), g = parseInt(c.slice(3, 5), 16), b = parseInt(c.slice(5, 7), 16); return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? "#0b0b0b" : "#ffffff"; };
export function htmlEmail(p: Pedido, o: { nome?: string; link: string; logoUrl: string; imagemUrl?: string; carimboUrl?: string; google?: string | null; tipo?: TipoEmail }) {
  const n = p.bilhetes.length, cor = corOk(p.cor), tipo = o.tipo || "bilhetes", mapa = linkMapa(p);
  const F = "'PT Sans Narrow','Arial Narrow',Arial,sans-serif", B = "'PT Sans',Arial,sans-serif";
  const faltam = p.bilhetes.filter((b) => !b.titular).length;
  const linha = (rot: string, val: string) => val ? '<tr><td style="padding:8px 0;border-top:1px solid #262422;font:700 13px ' + F + ';letter-spacing:.1em;text-transform:uppercase;color:#8f8981;width:124px;padding-right:12px;vertical-align:top">' + rot + '</td>' +
    '<td style="padding:8px 0;border-top:1px solid #262422;font:400 15px/1.4 ' + B + ';color:#f4f1ec">' + val + "</td></tr>" : "";
  const centro = (txt: string, estilo: string) => txt ? '<tr><td align="center" style="padding:0 24px;font:' + estilo + " " + F + ';color:#f5f3f0;text-transform:uppercase;letter-spacing:.05em">' + txt + "</td></tr>" : "";
  const card = (b: Bilhete, i: number) =>
    '<tr><td style="padding:0 0 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#141312;border:1px solid #262422">' +
    '<tr><td style="padding:20px 22px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
    '<td style="font:400 40px/1 ' + F + ';color:' + corDaFase(p, b.fase, cor) + ';text-transform:uppercase">' + esc(b.fase || "Bilhete") + "</td>" +
    '<td align="right" style="font:400 17px ' + F + ';color:#8f8981;white-space:nowrap;letter-spacing:.06em">' + b.n + " / " + b.de + "</td></tr></table></td></tr>" +
    '<tr><td style="padding:10px 22px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="vertical-align:bottom">' +
    (b.titular ? '<div style="font:700 12px ' + F + ';color:#8f8981;letter-spacing:.16em;text-transform:uppercase">Nome</div>' : "") +
    '<div style="font:' + (b.titular ? "700 26px/1.15 " + F : "400 15px/1.4 " + B) + ';color:' + (b.titular ? "#ffffff" : "#cfc9c1") + ';text-transform:' + (b.titular ? "uppercase" : "none") + '">' + (b.titular ? esc(b.titular) : "Nome por atribuir") + "</div></td>" +
    (o.carimboUrl ? '<td align="right" style="width:96px;vertical-align:top"><img src="' + esc(o.carimboUrl) + '" width="96" alt="" style="display:block;width:96px;height:auto;border:0"></td>' : "") +
    "</tr></table></td></tr>" +
    '<tr><td align="center" style="padding:20px 22px 0"><table role="presentation" cellpadding="0" cellspacing="0" style="background:#ffffff"><tr><td style="padding:12px"><img src="cid:qr' + i + '" width="196" height="196" alt="Código QR do bilhete ' + b.n + '" style="display:block;width:196px;height:196px;border:0"></td></tr></table></td></tr>' +
    '<tr><td align="center" style="padding:16px 22px 0;font:700 12px ' + F + ';color:#8f8981;letter-spacing:.2em;text-transform:uppercase">Código</td></tr>' +
    '<tr><td align="center" style="padding:0 22px 22px;font:700 30px ' + F + ';color:#ffffff;letter-spacing:.22em">' + esc(codigoVisivel(b.codigo)) + "</td></tr></table></td></tr>";
  const passo = (num: string, txt: string) => '<tr><td style="padding:6px 12px 6px 0;vertical-align:top;width:28px"><div style="width:24px;height:24px;background:' + cor + ';color:' + sobre(cor) + ';font:700 15px/24px ' + F + ';text-align:center">' + num + "</div></td>" +
    '<td style="padding:8px 0 6px;font:400 15px/1.5 ' + B + ';color:#d9d4cc">' + txt + "</td></tr>";
  return '<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><link href="https://fonts.googleapis.com/css2?family=PT+Sans+Narrow:wght@400;700&family=PT+Sans&display=swap" rel="stylesheet"><title>' + esc(p.evento) + "</title></head>" +
    '<body style="margin:0;padding:0;background:#0b0b0b">' +
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0">' + (tipo === "lembrete" ? "É amanhã: " + esc(p.evento) + ". Os seus bilhetes e como chegar." : (n === 1 ? "O seu bilhete" : "Os seus " + n + " bilhetes") + " para " + esc(p.evento) + " · " + esc(dataLonga(p.inicio))) + "</div>" +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0b0b"><tr><td align="center" style="padding:28px 12px 36px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">' +
    '<tr><td>' +
    (o.imagemUrl ? '<img src="' + esc(o.imagemUrl) + '" width="560" alt="' + esc(p.evento) + '" style="display:block;width:100%;max-width:560px;height:auto;border:0">'
      : '<div style="padding:24px 0 8px;text-align:center;font:700 40px ' + F + ';color:#ffffff;text-transform:uppercase">' + esc(p.evento) + "</div>") +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' +
    centro(esc(dataCartaz(p.inicio)), "700 22px/1.3") + centro(p.inicio ? esc((p.inicio_texto || "Início") + " " + hora(p.inicio).replace(":", "H")) : "", "400 17px/1.35") +
    centro(esc(p.detalhe || ""), "400 17px/1.35") + centro(esc(p.local || ""), "400 17px/1.35") + centro(esc(p.morada || ""), "400 15px/1.35") +
    (mapa ? '<tr><td align="center" style="padding:12px 24px 0"><a href="' + esc(mapa) + '" style="font:700 14px ' + F + ';color:#ffffff;text-decoration:none;letter-spacing:.14em;text-transform:uppercase;border-bottom:2px solid ' + cor + ';padding-bottom:2px">Abrir no mapa</a></td></tr>' : "") +
    '<tr><td style="padding:30px 28px 6px">' +
    '<div style="font:700 14px ' + F + ';letter-spacing:.16em;text-transform:uppercase;color:' + cor + '">' + (tipo === "lembrete" ? "É amanhã" : tipo === "convite" ? (n === 1 ? "Convite" : n + " convites") : n === 1 ? "Bilhete confirmado" : n + " bilhetes confirmados") + "</div>" +
    '<div style="font:400 16px/1.5 ' + B + ';color:#d6d1ca;margin-top:6px">' + (tipo === "lembrete" ? (o.nome ? "Olá " + esc(o.nome) + ", está" : "Está") + " quase! Amanhã é dia de " + esc(p.evento) + ". Deixamos aqui os bilhetes e o caminho, para chegar sem pressas."
      : tipo === "convite" ? (o.nome ? "Olá " + esc(o.nome) + ", a" : "A") + " TwentySix tem o prazer de o convidar para o " + esc(p.evento) + "."
      : o.nome ? "Olá " + esc(o.nome) + ", obrigado pela sua compra." : "Obrigado pela sua compra.") + "</div></td></tr>" +
    '<tr><td style="padding:14px 28px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' +
    linha("Estacionamento", esc(p.estacionamento || "").replace(/\n/g, "<br>")) + linha("Contacto", esc(p.contacto || "")) +
    (tipo === "convite" ? "" : linha("Encomenda", "n.º " + esc(p.numero))) + "</table></td></tr>" +
    '<tr><td style="padding:18px 28px 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + p.bilhetes.map(card).join("") + "</table></td></tr>" +
    '<tr><td align="center" style="padding:6px 28px 6px"><a href="' + esc(o.link) + '" style="display:inline-block;padding:16px 28px;background:' + cor + ';color:' + sobre(cor) + ';font:700 16px ' + F + ';text-decoration:none;letter-spacing:.14em;text-transform:uppercase">' + (faltam ? "Atribuir nomes e ver os bilhetes" : "Abrir os bilhetes") + "</a></td></tr>" +
    (o.google ? '<tr><td align="center" style="padding:8px 28px 4px"><a href="' + esc(o.google) + '" style="font:600 14px ' + F + ';color:#ffffff">Guardar no Google Wallet</a></td></tr>' : "") +
    (p.colega?.codigo && tipo !== "convite" ? '<tr><td style="padding:22px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px dashed #55504a"><tr><td style="padding:16px 18px">' +
      '<div style="font:700 14px ' + F + ';letter-spacing:.16em;text-transform:uppercase;color:' + cor + '">Venha com um colega</div>' +
      '<div style="font:400 15px/1.5 ' + B + ';color:#d6d1ca;margin-top:6px">Com este código, o seu colega tem ' + esc(String(p.colega.pct)) + ' % de desconto no bilhete. Por cada colega que o usar, ganha uma entrada extra no sorteio.</div>' +
      '<div style="font:700 28px ' + F + ';letter-spacing:.12em;color:#ffffff;margin-top:10px">' + esc(p.colega.codigo) + "</div></td></tr></table></td></tr>" : "") +
    '<tr><td style="padding:22px 28px 6px;font:700 14px ' + F + ';letter-spacing:.16em;text-transform:uppercase;color:#8f8981">Como entrar</td></tr>' +
    '<tr><td style="padding:0 28px 22px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' +
    passo("1", faltam ? "Atribua o nome de cada pessoa na página dos bilhetes. Cada bilhete é pessoal e o nome não pode ser mudado depois." : "Cada bilhete é pessoal e está em nome de quem o vai usar.") +
    passo("2", "Leve o documento de identificação: o nome é confirmado à entrada.") +
    passo("3", "Mostre o código QR no telemóvel ou impresso (o PDF segue em anexo). Se o QR não ler, a equipa escreve o código de 8 caracteres. Cada código só dá uma entrada.") +
    "</table></td></tr></table></td></tr>" +
    '<tr><td align="center" style="padding:22px 20px 0;font:400 12px/1.6 ' + B + ';color:#77706a">Não partilhe este email nem os códigos: quem chegar primeiro com um código usa a entrada.</td></tr>' +
    '<tr><td align="center" style="padding:18px 20px 0"><img src="' + esc(o.logoUrl) + '" width="112" alt="TwentySix" style="display:block;width:112px;height:auto;border:0;opacity:.85"></td></tr>' +
    '<tr><td align="center" style="padding:8px 20px 0;font:400 12px ' + B + ';color:#77706a"><a href="https://twentysix.pt" style="color:#77706a">twentysix.pt</a></td></tr>' +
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

// endereço da página dos bilhetes: twentysix.pt/bilhetes (carregada na Hostinger a 15/12/2026);
// o segredo BILHETES_PAGINA pode mudá-lo, e «central» volta a usar a página da própria Central
export function paginaBilhetes(base: string) {
  const p = (Deno.env.get("BILHETES_PAGINA") || "https://twentysix.pt/bilhetes/").trim();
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
  const logoEv = p.logo ? (/^https:\/\//.test(p.logo) ? p.logo : o.base + p.logo.replace(/^\/+/, "")) : "";
  const [logo, fN, fB, lEv] = await Promise.all([buscar(o.base + "img/twentysix-selo-preto.png"), buscar(o.base + "fonts/pt-sans-narrow-400.ttf"), buscar(o.base + "fonts/pt-sans-narrow-700.ttf"), logoEv ? buscar(logoEv) : Promise.resolve(null)]);
  const pdf = await pdfBilhetes(P, qrs, logo, { normal: fN, negrito: fB }, lEv);
  const remetente = (Deno.env.get("BILHETES_REMETENTE") || "").trim() || "TwentySix <bilhetes@avisos.twentysix.pt>";
  const responder = (Deno.env.get("BILHETES_RESPONDER_PARA") || "").trim();
  const n = validos.length;
  const urlLogo = o.base + "img/twentysix-selo-branco.png";
  const urlImagem = p.imagem ? (/^https:\/\//.test(p.imagem) ? p.imagem : o.base + p.imagem.replace(/^\/+/, "")) : "";
  const urlCarimbo = o.base + "img/twentysix-selo-cartao.png";
  const [aLogo, aImagem, aCarimbo] = await Promise.all([imagemInline(urlLogo, "logo"), imagemInline(urlImagem, "evento"), imagemInline(urlCarimbo, "carimbo")]);
  const corpo: Record<string, unknown> = {
    from: remetente, to: [o.para],
    subject: o.tipo === "lembrete" ? "É amanhã: " + p.evento + " · os seus bilhetes e como chegar"
      : o.tipo === "convite" ? "Convite para " + p.evento + (p.inicio ? " · " + dataLonga(p.inicio).replace(/^[^,]+, /, "") : "")
      : (n === 1 ? "O seu bilhete" : "Os seus bilhetes") + " para " + p.evento + (p.inicio ? " · " + dataLonga(p.inicio).replace(/^[^,]+, /, "") : ""),
    html: htmlEmail(P, { nome: o.nome, link: o.link, logoUrl: aLogo ? "cid:logo" : urlLogo, imagemUrl: aImagem ? "cid:evento" : urlImagem, carimboUrl: aCarimbo ? "cid:carimbo" : urlCarimbo, google: o.google, tipo: o.tipo }),
    text: textoEmail(P, { nome: o.nome, link: o.link, tipo: o.tipo }),
    attachments: [
      ...(aLogo ? [aLogo] : []), ...(aImagem ? [aImagem] : []), ...(aCarimbo ? [aCarimbo] : []),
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
  const urlLogo = o.base + "img/twentysix-selo-branco.png";
  const aLogo = await imagemInline(urlLogo, "logo");
  const html = '<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>' + esc(p.evento) + "</title></head>" +
    '<body style="margin:0;padding:0;background:#0b0b0b"><div style="display:none;max-height:0;overflow:hidden;opacity:0">Obrigado por ter vindo. Diga-nos o que achou: demora um minuto.</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0b0b"><tr><td align="center" style="padding:28px 12px 36px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">' +
    '<tr><td align="center" style="padding:0 0 22px"><img src="' + (aLogo ? "cid:logo" : esc(urlLogo)) + '" width="104" alt="TwentySix" style="display:block;width:104px;height:auto;border:0"></td></tr>' +
    '<tr><td style="background:#151413;padding:28px">' +
    '<div style="font:800 12px ' + F + ';letter-spacing:.18em;text-transform:uppercase;color:' + cor + '">Obrigado por ter vindo</div>' +
    '<div style="font:800 28px/1.1 ' + F + ';color:#ffffff;margin:8px 0 12px;text-transform:uppercase">' + esc(p.evento) + "</div>" +
    '<div style="font:400 15px/1.6 ' + F + ';color:#d9d4cc">' + (o.nome ? "Olá " + esc(o.nome) + ", o" : "O") + "brigado por ter estado connosco. Queremos que o próximo seja ainda melhor: diga-nos o que achou. São três perguntas e demora um minuto.</div>" +
    '<div style="padding:22px 0 4px;text-align:center"><a href="' + esc(o.link) + '" style="display:inline-block;padding:16px 28px;background:' + cor + ';color:' + sobre(cor) + ';font:700 16px ' + F + ';text-decoration:none;letter-spacing:.14em;text-transform:uppercase">Responder ao inquérito</a></div>' +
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
