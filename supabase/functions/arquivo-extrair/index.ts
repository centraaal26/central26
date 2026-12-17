// Central 26 · arquivo-extrair
// Lê com a IA os documentos do arquivo da contabilidade (tabela arq_documentos, estado «por_ler») e guarda os dados estruturados.
// Primeira leitura com o modelo rápido; se as contas não baterem (base + IVA ≠ total) ou faltar o essencial, relê com o modelo principal;
// se ainda assim não bater, o documento fica «rever» para uma pessoa confirmar. Só a direção.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corpo: unknown, estado = 200) => new Response(JSON.stringify(corpo), { status: estado, headers: { ...cors, "Content-Type": "application/json" } });
const URL_SB = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(URL_SB, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const MODELO = Deno.env.get("ASSISTENTE_MODELO") || "claude-sonnet-5-5";
const MODELO_RAPIDO = Deno.env.get("CHAMADA_MODELO_RAPIDO") || "claude-haiku-5-5";

export const CATEGORIAS = [
  "mercadoria", "materiais_consumo", "rendas", "pessoal", "seguranca_social", "impostos", "publicidade", "viaturas_combustivel_portagens",
  "energia_agua", "telecomunicacoes_software", "contabilidade_servicos_profissionais", "seguros", "transportes_envios", "equipamento_obras",
  "formacao_eventos", "restauracao_deslocacoes", "bancos_comissoes_juros", "financiamentos_leasing", "venda", "extrato_bancario",
  "documento_fiscal_declaracao", "outros",
];
const MARCAS = ["barbearia", "twentysix", "academy", "tech", "grooms", "grupo", "desconhecida"];

const SISTEMA = `Extrais dados de documentos contabilísticos portugueses (faturas, recibos, extratos, declarações) da empresa ONDINA & MAIA, LDA (NIF 515061840), que gere as barbearias «Barbearia 26 de Junho», a marca de produtos TwentySix, a 26 Academy (formação), a 26 Tech (equipamentos estéticos) e a Grooms.
Recebes o nome do ficheiro e o texto extraído do PDF (pode ter ruído de OCR). Respondes SÓ com um objeto JSON, sem texto à volta, com estes campos:
{"tipo": "fatura|fatura_recibo|recibo|nota_credito|fatura_simplificada|extrato_bancario|aviso_bancario|declaracao_fiscal|guia_pagamento|recibo_renda|seguranca_social|outro",
 "emitente": "nome de quem emitiu o documento (o fornecedor; num extrato, o banco)",
 "nif_emitente": "9 dígitos ou null",
 "data_doc": "AAAA-MM-DD ou null",
 "numero_doc": "número do documento ou null",
 "base": número sem IVA ou null, "iva": número ou null, "total": número com IVA ou null,
 "categoria": uma de [${CATEGORIAS.join(", ")}],
 "marca": uma de [${MARCAS.join(", ")}] (a que o custo diz respeito; anúncios «Barbearia26deJunhoAds» → barbearia, «TwentySixAds» → twentysix, «26 AcademyAds» → academy; rendas e lojas → barbearia; se não der para saber → desconhecida),
 "descricao": "o que foi comprado ou pago, em 3 a 8 palavras, em português de Portugal",
 "confianca": número de 0 a 1}
Regras: números em formato JSON (ponto decimal, sem símbolo €). O total é o valor final do documento (com IVA), nunca um subtotal, saldo bancário ou valor de uma linha.
Num extrato bancário, total = null e categoria = extrato_bancario. Numa declaração de IVA ou guia da AT/Segurança Social, total = valor a pagar se existir.
Se o documento for emitido pela própria ONDINA & MAIA (venda), categoria = venda. Não inventes: se um valor não estiver no texto, usa null.`;

async function perguntar(modelo: string, texto: string) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    // O Haiku 5.5 pensa antes de responder, por omissão: o pensamento gastava os 500 tokens e não sobrava resposta
    // («resposta inválida» em 2141 documentos a 17/12). Aqui não é preciso pensar: desligado no modelo rápido e margem no principal.
    body: JSON.stringify({ model: modelo, max_tokens: /haiku/i.test(modelo) ? 800 : 4000, ...(/haiku/i.test(modelo) ? { thinking: { type: "disabled" } } : {}), system: SISTEMA, messages: [{ role: "user", content: texto }] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = j?.error?.message || r.statusText;
    if (r.status === 429) throw new Error("limite");
    throw new Error("IA " + r.status + ": " + msg);
  }
  const t = (j.content || []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
  const m = t.match(/\{[\s\S]*\}/);
  if (!m) throw new Error(j.stop_reason === "max_tokens" ? "resposta cortada (limite de tokens)" : "resposta inválida");
  return JSON.parse(m[0]);
}

const nifOk = (n: unknown) => {
  const s = String(n ?? "");
  if (!/^\d{9}$/.test(s)) return false;
  let t = 0; for (let i = 0; i < 8; i++) t += +s[i] * (9 - i);
  const c = 11 - (t % 11); return (c >= 10 ? 0 : c) === +s[8];
};
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number.isFinite(+v) ? Math.round(+v * 100) / 100 : null);

// problemas que obrigam a reler ou a pedir revisão
function problemas(d: any, texto: string) {
  const p: string[] = [];
  if (!CATEGORIAS.includes(d.categoria)) p.push("categoria");
  if (!MARCAS.includes(d.marca)) d.marca = "desconhecida";
  d.base = num(d.base); d.iva = num(d.iva); d.total = num(d.total);
  if (d.nif_emitente && !nifOk(d.nif_emitente)) p.push("nif");
  const documental = !["extrato_bancario", "documento_fiscal_declaracao"].includes(d.categoria) && !["extrato_bancario", "aviso_bancario", "declaracao_fiscal"].includes(d.tipo);
  if (documental && d.total === null) p.push("sem total");
  if (d.base !== null && d.iva !== null && d.total !== null && Math.abs(d.base + d.iva - d.total) > Math.max(0.05, Math.abs(d.total) * 0.01)) p.push("base+iva≠total");
  if (d.total !== null && Math.abs(d.total) >= 0.01) {
    // o total tem de aparecer no texto (formato português ou com ponto)
    const a = Math.abs(d.total).toFixed(2), pt = a.replace(".", ","), milhar = pt.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    const limpo = texto.replace(/\s/g, "");
    if (!limpo.includes(pt) && !limpo.includes(milhar) && !limpo.includes(a)) p.push("total não aparece no documento");
  }
  if (d.data_doc && !/^\d{4}-\d{2}-\d{2}$/.test(d.data_doc)) { d.data_doc = null; }
  return p;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não suportado." }, 405);
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: sessao } = await admin.auth.getUser(token);
    if (!sessao?.user) return json({ erro: "A sessão expirou. Volta a entrar." }, 401);
    const sb = createClient(URL_SB, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: gestor } = await sb.rpc("e_gestor");
    if (!gestor) return json({ erro: "Só a direção." }, 403);
    if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ erro: "Falta a chave do assistente (ANTHROPIC_API_KEY)." }, 400);

    const corpo = await req.json().catch(() => ({}));
    const n = Math.min(Math.max(+corpo.n || 6, 1), 10);
    const { data: docs, error } = await admin.from("arq_documentos").select("id, nome, texto").eq("estado", "por_ler").order("data_contab", { ascending: false }).limit(n);
    if (error) throw error;
    const feitos = await Promise.all((docs || []).map(async (doc) => {
      const texto = String(doc.texto || "");
      if (texto.replace(/\s/g, "").length < 30) {
        await admin.from("arq_documentos").update({ estado: "rever", erro: "PDF sem texto legível", lido_em: new Date().toISOString() }).eq("id", doc.id);
        return "rever";
      }
      const entrada = "FICHEIRO: " + doc.nome + "\n\nTEXTO:\n" + texto.slice(0, 9000);
      try {
        let d = await perguntar(MODELO_RAPIDO, entrada), p = problemas(d, texto), modelo = MODELO_RAPIDO;
        if (p.length) { d = await perguntar(MODELO, entrada); p = problemas(d, texto); modelo = MODELO; }
        d.modelo = modelo;
        await admin.from("arq_documentos").update({ estado: p.length ? "rever" : "lido", dados: d, erro: p.length ? p.join("; ") : null, lido_em: new Date().toISOString() }).eq("id", doc.id);
        return p.length ? "rever" : "lido";
      } catch (e) {
        const msg = String((e as Error)?.message || e);
        if (msg === "limite") return "limite"; // fica por ler; a app tenta de novo
        await admin.from("arq_documentos").update({ estado: "erro", erro: msg.slice(0, 300) }).eq("id", doc.id);
        return "erro";
      }
    }));
    const { count } = await admin.from("arq_documentos").select("id", { count: "exact", head: true }).eq("estado", "por_ler");
    return json({ ok: true, feitos, faltam: count ?? 0 });
  } catch (e) {
    return json({ erro: String((e as Error)?.message || e) }, 500);
  }
});
