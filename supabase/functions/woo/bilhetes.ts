// Central 26 · bilhetes por email (usado pela função «woo»)
// Gera o QR de cada bilhete (PNG), o PDF dos bilhetes e o email da TwentySix, enviado pelo Resend.
// O email do cliente é lido do site no momento do envio e não fica guardado na Central.
import QRCode from "npm:qrcode@1.5.4";
import { PDFDocument, StandardFonts, rgb } from "npm:pdf-lib@1.17.1";

export type Bilhete = { fase: string; n: number; de: number; codigo: string; estado?: string };
export type Pedido = { evento: string; inicio: string | null; inicio_texto?: string; local: string; numero: string; bilhetes: Bilhete[] };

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

export async function qrPng(texto: string, largura = 600): Promise<Uint8Array> {
  const buf = await QRCode.toBuffer(texto, { type: "png", errorCorrectionLevel: "M", margin: 2, width: largura, color: { dark: "#000000", light: "#ffffff" } });
  return new Uint8Array(buf);
}

// ---------- PDF: um bilhete por página (A6) ----------
export async function pdfBilhetes(p: Pedido, qrs: Uint8Array[], logo: Uint8Array | null): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(p.evento + " · Bilhetes · encomenda " + p.numero);
  doc.setAuthor("TwentySix");
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold), normal = await doc.embedFont(StandardFonts.Helvetica);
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
    pg.drawText(p.evento.toUpperCase(), { x: 22, y, size: 22, font: negrito, color: tinta });
    y -= 18;
    for (const l of quando) { pg.drawText(l, { x: 22, y, size: 9.5, font: normal, color: tinta }); y -= 13; }
    if (p.local) { pg.drawText(p.local, { x: 22, y, size: 9.5, font: normal, color: tinta }); y -= 13; }
    y -= 4;
    pg.drawText(b.fase || "Bilhete", { x: 22, y, size: 11, font: negrito, color: tinta });
    const qr = await doc.embedPng(qrs[i]);
    const lado = 190, qx = (W - lado) / 2, qy = 70;
    pg.drawImage(qr, { x: qx, y: qy, width: lado, height: lado });
    const cod = b.codigo;
    pg.drawText(cod, { x: (W - normal.widthOfTextAtSize(cod, 9)) / 2, y: qy - 14, size: 9, font: normal, color: cinza });
    const pe = "Encomenda n.º " + p.numero + " · cada código só dá uma entrada";
    pg.drawText(pe, { x: (W - normal.widthOfTextAtSize(pe, 7.5)) / 2, y: 26, size: 7.5, font: normal, color: cinza });
  }
  return await doc.save();
}

// ---------- email ----------
export function htmlEmail(p: Pedido, o: { nome?: string; link: string; logoUrl: string; google?: string | null }) {
  const n = p.bilhetes.length;
  const quando = [dataLonga(p.inicio), p.inicio ? (p.inicio_texto || "Início") + " às " + hora(p.inicio) : ""].filter(Boolean).join(" · ");
  const card = (b: Bilhete, i: number) =>
    '<tr><td style="padding:0 0 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f4ef;border-radius:14px">' +
    '<tr><td style="padding:16px 20px 10px;font:700 16px Helvetica,Arial,sans-serif;color:#151413">' + esc(b.fase || "Bilhete") +
    '<span style="float:right;font:400 13px Helvetica,Arial,sans-serif;color:#6b655e">Bilhete ' + b.n + " de " + b.de + "</span></td></tr>" +
    '<tr><td align="center" style="padding:6px 20px 4px"><img src="cid:qr' + i + '" width="240" height="240" alt="Código QR do bilhete ' + b.n + '" style="display:block;width:240px;height:240px;border:0"></td></tr>' +
    '<tr><td align="center" style="padding:4px 20px 16px;font:500 12px Menlo,Consolas,monospace;color:#6b655e;letter-spacing:.04em">' + esc(b.codigo) + "</td></tr></table></td></tr>";
  const botao = (href: string, texto: string, escuro: boolean) =>
    '<a href="' + esc(href) + '" style="display:inline-block;padding:13px 22px;border-radius:999px;font:700 15px Helvetica,Arial,sans-serif;text-decoration:none;' +
    (escuro ? "background:#151413;color:#ffffff" : "background:#ffffff;color:#151413;border:1px solid #151413") + '">' + texto + "</a>";
  return '<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>' + esc(p.evento) + "</title></head>" +
    '<body style="margin:0;padding:0;background:#ece8e1">' +
    '<div style="display:none;max-height:0;overflow:hidden">' + (n === 1 ? "O seu bilhete" : "Os seus " + n + " bilhetes") + " para " + esc(p.evento) + (quando ? " · " + esc(quando) : "") + "</div>" +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ece8e1"><tr><td align="center" style="padding:24px 12px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:18px;overflow:hidden">' +
    '<tr><td style="background:#0e0d0c;padding:22px 24px"><img src="' + esc(o.logoUrl) + '" width="96" alt="TwentySix" style="display:block;width:96px;height:auto;border:0"></td></tr>' +
    '<tr><td style="background:#0e0d0c;padding:4px 24px 26px">' +
    '<div style="font:700 12px Helvetica,Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#c8a46a">' + (n === 1 ? "O seu bilhete" : "Os seus " + n + " bilhetes") + "</div>" +
    '<div style="font:800 34px/1.05 Helvetica,Arial,sans-serif;text-transform:uppercase;color:#f4f1ec;margin:6px 0 10px">' + esc(p.evento) + "</div>" +
    (quando ? '<div style="font:600 15px Helvetica,Arial,sans-serif;color:#f4f1ec">' + esc(quando) + "</div>" : "") +
    (p.local ? '<div style="font:400 15px Helvetica,Arial,sans-serif;color:#a8a29a">' + esc(p.local) + "</div>" : "") +
    '<div style="font:400 13px Helvetica,Arial,sans-serif;color:#a8a29a;margin-top:2px">Encomenda n.º ' + esc(p.numero) + "</div></td></tr>" +
    '<tr><td style="padding:24px 24px 4px;font:400 15px/1.5 Helvetica,Arial,sans-serif;color:#151413">' + (o.nome ? "Olá " + esc(o.nome) + "," : "Olá,") +
    "<br>obrigado pela sua compra. " + (n === 1 ? "Aqui está o seu bilhete." : "Aqui estão os seus bilhetes, um código por pessoa.") + "</td></tr>" +
    '<tr><td style="padding:16px 24px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + p.bilhetes.map(card).join("") + "</table></td></tr>" +
    '<tr><td align="center" style="padding:4px 24px 8px">' + botao(o.link, "Abrir os bilhetes no telemóvel", true) + "</td></tr>" +
    (o.google ? '<tr><td align="center" style="padding:6px 24px 8px">' + botao(o.google, "Guardar no Google Wallet", false) + "</td></tr>" : "") +
    '<tr><td style="padding:16px 24px 24px;font:400 13.5px/1.55 Helvetica,Arial,sans-serif;color:#6b655e">' +
    "Apresente o código QR à entrada, no telemóvel ou impresso. Os bilhetes também seguem em PDF, em anexo.<br>" +
    "Cada código só dá uma entrada: não o partilhe nem publique.</td></tr>" +
    '<tr><td style="background:#f7f4ef;padding:16px 24px;font:400 12px Helvetica,Arial,sans-serif;color:#8a847b">TwentySix · <a href="https://twentysix.pt" style="color:#8a847b">twentysix.pt</a><br>Recebeu este email porque comprou bilhetes na loja online da TwentySix.</td></tr>' +
    "</table></td></tr></table></body></html>";
}

export function textoEmail(p: Pedido, o: { nome?: string; link: string }) {
  const quando = [dataLonga(p.inicio), p.inicio ? (p.inicio_texto || "Início") + " às " + hora(p.inicio) : ""].filter(Boolean).join(" · ");
  return (o.nome ? "Olá " + o.nome + "," : "Olá,") + "\n\nObrigado pela sua compra. " + p.evento + (quando ? " · " + quando : "") + (p.local ? " · " + p.local : "") + ".\n\n" +
    "Os seus bilhetes (encomenda n.º " + p.numero + "): " + o.link + "\n\n" + p.bilhetes.map((b) => "Bilhete " + b.n + " de " + b.de + " · " + (b.fase || "") + " · " + b.codigo).join("\n") +
    "\n\nApresente o código QR à entrada, no telemóvel ou impresso. Cada código só dá uma entrada.\n\nTwentySix · twentysix.pt";
}

// RESEND_BILHETES_KEY liga só os bilhetes; RESEND_API_KEY liga também os avisos da equipa por email (função enviar-push)
export const chaveEmail = () => (Deno.env.get("RESEND_BILHETES_KEY") || Deno.env.get("RESEND_API_KEY") || "").trim();

export async function enviarEmail(p: Pedido, o: { para: string; nome?: string; link: string; base: string; google?: string | null }) {
  const chave = chaveEmail();
  if (!chave) throw new Error("Os emails ainda não estão ligados: falta o segredo RESEND_BILHETES_KEY (ou RESEND_API_KEY) no Supabase.");
  const validos = p.bilhetes.filter((b) => b.estado !== "cancelado");
  const P = { ...p, bilhetes: validos };
  const qrs = await Promise.all(validos.map((b) => qrPng(b.codigo)));
  let logo: Uint8Array | null = null;
  try { const r = await fetch(o.base + "img/logo-twentysix-preto.png"); if (r.ok) logo = new Uint8Array(await r.arrayBuffer()); } catch { /* sem logótipo no PDF */ }
  const pdf = await pdfBilhetes(P, qrs, logo);
  const remetente = (Deno.env.get("BILHETES_REMETENTE") || "").trim() || "TwentySix <bilhetes@avisos.twentysix.pt>";
  const responder = (Deno.env.get("BILHETES_RESPONDER_PARA") || "").trim();
  const n = validos.length;
  const corpo: Record<string, unknown> = {
    from: remetente, to: [o.para],
    subject: (n === 1 ? "O seu bilhete" : "Os seus bilhetes") + " · " + p.evento,
    html: htmlEmail(P, { nome: o.nome, link: o.link, logoUrl: o.base + "img/logo-twentysix-branco.png", google: o.google }),
    text: textoEmail(P, { nome: o.nome, link: o.link }),
    attachments: [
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
