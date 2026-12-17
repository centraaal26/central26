// Central 26 · chamada-assistente
// Ajuda o comercial durante e depois de uma chamada a um cliente do CRM:
//   preparar  → objetivo, frase de abertura e perguntas, a partir da ficha do cliente
//   sugerir   → a próxima coisa a dizer, a partir do que já se disse (transcrição em direto feita no navegador)
//   resumir   → resumo, objeções, o que correu bem, o que faltou e o próximo passo
// Não guarda áudio nem transcrição: quem guarda o resumo é a app (tabela crm_chamadas), depois de o comercial confirmar.
// Usa a chave do assistente (ANTHROPIC_API_KEY). Só quem tem acesso ao CRM (pode_crm) a pode usar.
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
const hojeLisboa = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });
const corta = (t: unknown, n: number) => { const s = String(t ?? ""); return s.length > n ? s.slice(s.length - n) : s; };

const BASE = `Ajudas os comerciais do Grupo 26 (Vila Nova de Gaia, Portugal) em chamadas de venda a barbearias e clínicas.
Marcas: TwentySix (produtos profissionais para barbeiros: pomadas Clay, Mist, Spark, Fog, Blaze, Dust em pó, River Salt, óleos, champôs Hack, Unity e Xscalp, Booster, Balm, after shave, pre-shave, shave cream) e 26 Tech (equipamentos para estética e clínicas).
Escreves SEMPRE em português de Portugal (nunca do Brasil): «tu/você» como um comercial português trata um barbeiro (por norma «tu» com barbeiros, «o senhor/a senhora» se o cliente tratar assim), «telemóvel», «encomenda», «montra», «fatura».
Regras: não inventes preços, promoções, prazos, stocks nem características que não estejam nos dados; se não souberes, sugere confirmar e voltar a ligar. Não prometas resultados de saúde. Sê concreto e curto: uma pessoa vai ler isto a meio de uma conversa.`;

async function contexto(cliente: string) {
  const [{ data: c }, { data: mk }, { data: ch }] = await Promise.all([
    admin.from("crm_clientes").select("id, nome, tipo, tipo_negocio, etapa, marca, concelho, distrito, escalao, embaixador, notas, codigo_multixop, proximo_passo, motivo").eq("id", cliente).maybeSingle(),
    admin.from("crm_mackay").select("respostas").eq("cliente_id", cliente).maybeSingle(),
    admin.from("crm_chamadas").select("criado_em, resumo, proximo_passo").eq("cliente_id", cliente).order("criado_em", { ascending: false }).limit(3),
  ]);
  if (!c) return null;
  let vendas = "Sem compras registadas no SAF-T.";
  if (c.codigo_multixop) {
    const { data: v } = await admin.from("crm_vendas").select("data, descricao, qtd, valor, tipo").eq("cliente_codigo", c.codigo_multixop).order("data", { ascending: false }).limit(400);
    if (v?.length) {
      const docs = new Set(v.filter((x) => x.tipo === "FT").map((x) => x.data));
      const porP = new Map<string, { q: number; v: number }>();
      for (const x of v) { const k = String(x.descricao || "").trim(); const z = porP.get(k) || { q: 0, v: 0 }; z.q += +x.qtd || 0; z.v += +x.valor || 0; porP.set(k, z); }
      const top = [...porP.entries()].sort((a, b) => b[1].v - a[1].v).slice(0, 6).map(([k, z]) => k + " (" + Math.round(z.q) + " un.)").join(", ");
      const dias = Math.round((Date.now() - new Date(v[0].data + "T12:00:00").getTime()) / 86400000);
      vendas = "Última compra: " + v[0].data + " (há " + dias + " dias). Dias com faturas: " + docs.size + ". Total: " + Math.round(v.reduce((s, x) => s + (+x.valor || 0), 0)) + " € sem IVA. Mais comprados: " + top + ".";
    }
  }
  const { data: pr } = await admin.from("com_precos").select("produto_codigo, base, prvp").limit(200);
  const { data: prods } = await admin.from("crm_produtos").select("codigo, descricao").in("codigo", (pr || []).map((p) => p.produto_codigo));
  const nomeP = new Map((prods || []).map((p) => [p.codigo, p.descricao]));
  const precos = (pr || []).filter((p) => nomeP.has(p.produto_codigo)).slice(0, 60)
    .map((p) => nomeP.get(p.produto_codigo) + ": " + Number(p.base).toFixed(2) + " € ao profissional (preço Base), PVP recomendado " + Number(p.prvp).toFixed(2) + " € (sem IVA)").join("\n");
  const respostas = mk?.respostas && Object.keys(mk.respostas).length ? JSON.stringify(mk.respostas).slice(0, 2500) : "";
  return [
    "CLIENTE: " + c.nome + (c.tipo_negocio ? " · " + c.tipo_negocio : "") + " · " + [c.concelho, c.distrito].filter(Boolean).join(", ") +
      " · etapa: " + (c.etapa || "-") + (c.marca === "tech" ? " · cliente 26 Tech" : "") + (c.escalao ? " · escalão " + c.escalao : "") + (c.embaixador ? " · embaixador" : ""),
    c.notas ? "NOTAS DA FICHA: " + String(c.notas).slice(0, 800) : "",
    c.proximo_passo ? "PRÓXIMO PASSO REGISTADO: " + c.proximo_passo : "",
    "COMPRAS: " + vendas,
    respostas ? "FICHA MACKAY 66 (respostas confirmadas): " + respostas : "",
    ch?.length ? "CHAMADAS ANTERIORES: " + ch.map((x) => x.criado_em.slice(0, 10) + ": " + String(x.resumo?.resumo || "").slice(0, 300) + (x.proximo_passo ? " (próximo passo: " + x.proximo_passo + ")" : "")).join(" | ") : "",
    precos ? "TABELA DE PREÇOS (só estes valores podem ser ditos):\n" + precos : "",
  ].filter(Boolean).join("\n");
}

async function perguntar(modelo: string, sistema: string, texto: string, maxTokens: number) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    // O Haiku 5.5 pensa por omissão e gastava os tokens todos antes de responder: aqui (sugestões em direto) não é preciso
    body: JSON.stringify({ model: modelo, max_tokens: maxTokens, ...(/haiku/i.test(modelo) ? { thinking: { type: "disabled" } } : {}), system: sistema, messages: [{ role: "user", content: texto }] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = j?.error?.message || r.statusText;
    if (r.status === 429) throw new Error("A IA está com muitos pedidos. Tenta daqui a um minuto.");
    if (/credit|billing/i.test(msg)) throw new Error("A conta da Anthropic está sem saldo.");
    throw new Error("A IA respondeu com um erro (" + r.status + "): " + msg);
  }
  const t = (j.content || []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
  const m = t.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("A IA não devolveu uma resposta válida. Tenta outra vez.");
  return { dados: JSON.parse(m[0]), uso: j.usage || {} };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não suportado." }, 405);
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: sessao } = await admin.auth.getUser(token);
    if (!sessao?.user) return json({ erro: "A sessão expirou. Volta a entrar." }, 401);
    const sb = createClient(URL_SB, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: pode } = await sb.rpc("pode_crm");
    if (!pode) return json({ erro: "Só o Comercial e a direção usam o assistente de chamadas." }, 403);
    if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ erro: "Falta a chave do assistente (ANTHROPIC_API_KEY)." }, 400);

    const corpo = await req.json().catch(() => ({}));
    const acao = String(corpo.acao || "");
    const cliente = String(corpo.cliente_id || "");
    if (!["preparar", "sugerir", "resumir"].includes(acao)) return json({ erro: "Ação desconhecida." }, 400);

    // limite mensal do assistente: a preparação e o resumo contam como pedidos; as sugestões em direto só contam os tokens
    const mes = hojeLisboa().slice(0, 7);
    const [{ data: u }, { data: cfg }] = await Promise.all([
      admin.from("ia_uso").select("pedidos").eq("perfil_id", sessao.user.id).eq("mes", mes).maybeSingle(),
      admin.from("ia_config").select("ativo, limite_mensal").eq("id", 1).maybeSingle(),
    ]);
    if (cfg && !cfg.ativo) return json({ erro: "O assistente está desligado pela direção." }, 403);
    if (cfg && (u?.pedidos || 0) >= cfg.limite_mensal) return json({ erro: "Chegaste ao limite mensal de pedidos ao assistente." }, 429);

    const ctx = await contexto(cliente);
    if (!ctx) return json({ erro: "Cliente não encontrado." }, 404);

    let res;
    if (acao === "preparar") {
      res = await perguntar(MODELO, BASE + "\nRespondes só com JSON válido.", ctx + `

Prepara a chamada de hoje a este cliente. Responde só com este JSON:
{"objetivo":"o que esta chamada deve conseguir, numa frase","abertura":"a primeira frase a dizer, natural, em português de Portugal","perguntas":["3 perguntas abertas, curtas, para perceber a situação dele"],"atencao":"um cuidado a ter com este cliente, ou \\"\\""}`, 700);
    } else if (acao === "sugerir") {
      const texto = corta(corpo.texto, 4000).trim();
      if (texto.length < 20) return json({ ok: true, sugestao: null });
      const anteriores = (Array.isArray(corpo.anteriores) ? corpo.anteriores : []).slice(-3).map((x: unknown) => String(x).slice(0, 200));
      res = await perguntar(MODELO_RAPIDO, BASE + "\nEstás a ouvir uma chamada em direto. A transcrição é automática (pode ter erros e não separa quem fala: deduz pelo contexto). Respondes só com JSON válido.", ctx + `

TRANSCRIÇÃO ATÉ AGORA (o fim é o mais recente):
${texto}

${anteriores.length ? "Sugestões que já deste (não repitas): " + anteriores.join(" | ") : ""}
Diz ao comercial o que dizer a seguir. Responde só com este JSON:
{"dizer":"uma ou duas frases para dizer agora, prontas a usar","porque":"porquê, em poucas palavras","sinal":"um destes: objecao_preco, objecao_stock, objecao_tempo, interesse, pronto_a_comprar, sem_interesse, duvida, nenhum","nota":"um dado útil da ficha ou da tabela de preços para este momento, ou \\"\\""}`, 350);
    } else {
      const texto = corta(corpo.texto, 30000).trim();
      const notas = String(corpo.notas || "").slice(0, 4000).trim();
      if (texto.length + notas.length < 30) return json({ erro: "Não há conversa suficiente para resumir. Escreve umas notas da chamada." }, 400);
      res = await perguntar(MODELO, BASE + "\nRespondes só com JSON válido.", ctx + `

${texto ? "TRANSCRIÇÃO AUTOMÁTICA DA CHAMADA (pode ter erros; não separa quem fala):\n" + texto : ""}
${notas ? "NOTAS DO COMERCIAL:\n" + notas : ""}
Hoje é ${hojeLisboa()}. Resume a chamada para a ficha do cliente e para o comercial melhorar. Responde só com este JSON:
{"resumo":"3 a 5 frases","interesse":"alto, medio ou baixo","resultado":"um destes: venda, encomenda_prometida, proposta, voltar_a_ligar, sem_interesse, outro","produtos":["produtos falados"],"objecoes":["objeções do cliente"],"correu_bem":["até 3 pontos"],"faltou":["até 3 coisas que podiam ter sido ditas ou perguntadas"],"proximo_passo":"ação concreta","data_proximo":"AAAA-MM-DD ou null"}`, 1200);
    }
    await admin.rpc("ia_registar_uso", { p_perfil: sessao.user.id, p_mes: mes, p_in: res.uso.input_tokens || 0, p_out: res.uso.output_tokens || 0 });
    if (acao === "sugerir") {
      // as sugestões em direto não gastam pedidos do limite mensal (só tokens)
      await admin.from("ia_uso").update({ pedidos: Math.max(0, (u?.pedidos || 0)) }).eq("perfil_id", sessao.user.id).eq("mes", mes);
      return json({ ok: true, sugestao: res.dados });
    }
    return json({ ok: true, [acao === "preparar" ? "preparacao" : "resumo"]: res.dados });
  } catch (err) {
    return json({ erro: (err as Error)?.message || String(err) }, 500);
  }
});
