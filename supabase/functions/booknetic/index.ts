// Central 26 · booknetic
// Liga a Central ao Booknetic do site da barbearia (REST /wp-json/booknetic/v1, autenticação por palavra-passe de aplicação do WordPress).
// As credenciais ficam só nos segredos do Supabase: BOOKNETIC_URL, BOOKNETIC_USER, BOOKNETIC_APP_PASSWORD.
//   explorar → (direção) verifica a ligação e mostra a estrutura das respostas, sem dados de clientes: serve para afinar a integração
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corpo: unknown, estado = 200) => new Response(JSON.stringify(corpo), { status: estado, headers: { ...cors, "Content-Type": "application/json" } });
const URL_SB = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(URL_SB, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });

const BK = (Deno.env.get("BOOKNETIC_URL") || "").replace(/\/+$/, "");
const AUTH = "Basic " + btoa((Deno.env.get("BOOKNETIC_USER") || "") + ":" + (Deno.env.get("BOOKNETIC_APP_PASSWORD") || "").replace(/\s+/g, ""));

async function bk(caminho: string, q: Record<string, string> = {}) {
  const u = new URL(BK + "/wp-json/booknetic/v1/" + caminho.replace(/^\/+/, ""));
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { Authorization: AUTH, Accept: "application/json" } });
  const texto = await r.text();
  let corpo: unknown = texto;
  try { corpo = JSON.parse(texto); } catch { /* resposta não JSON */ }
  return { estado: r.status, corpo };
}

// estrutura sem valores pessoais: chaves, tipos e, para campos não pessoais, um exemplo curto
const PESSOAL = /name|nome|email|phone|tel|mobile|birth|address|morada|note|nota|comment|first|last|customer_(?!id)/i;
function forma(v: unknown, chave = "", nivel = 0): unknown {
  if (nivel > 4) return "…";
  if (Array.isArray(v)) return { lista: v.length, item: v.length ? forma(v[0], chave, nivel + 1) : null };
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).slice(0, 60).map(([k, x]) => [k, forma(x, k, nivel + 1)]));
  if (PESSOAL.test(chave)) return typeof v + " (oculto)";
  return typeof v === "string" ? (v.length > 40 ? v.slice(0, 40) + "…" : v) : v;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não suportado." }, 405);
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: sessao } = await admin.auth.getUser(token);
    if (!sessao?.user) return json({ erro: "A sessão expirou. Volta a entrar." }, 401);
    const sb = createClient(URL_SB, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false, autoRefreshToken: false } });
    if (!BK || !Deno.env.get("BOOKNETIC_APP_PASSWORD")) return json({ erro: "Faltam os segredos do Booknetic (BOOKNETIC_URL, BOOKNETIC_USER, BOOKNETIC_APP_PASSWORD)." }, 400);
    const corpo = await req.json().catch(() => ({}));
    const acao = String(corpo.acao || "");

    if (acao === "explorar") {
      const { data: gestor } = await sb.rpc("e_gestor");
      if (!gestor) return json({ erro: "Só a direção." }, 403);
      const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });
      const pedidos: [string, Record<string, string>][] = [
        ["health", {}], ["staffs", {}], ["locations", {}], ["services", {}],
        ["appointments", {}], ["appointments", { date: hoje }], ["appointments", { start_date: hoje, end_date: hoje }],
        ["calendar", { start: hoje, end: hoje }], ["calendar", { startTime: hoje, endTime: hoje }], ["customers", {}],
      ];
      const extra = Array.isArray(corpo.pedidos) ? corpo.pedidos.slice(0, 10) : [];
      const res = [];
      // quem é o utilizador da palavra-passe de aplicação para o WordPress (só o código de erro ou os papéis)
      const eu = await fetch(BK + "/wp-json/wp/v2/users/me?context=edit", { headers: { Authorization: AUTH } });
      const ej = await eu.json().catch(() => ({}));
      res.push({ caminho: "wp/v2/users/me", estado: eu.status, forma: ej.code ? { code: ej.code, message: ej.message } : { roles: ej.roles, capacidades_booknetic: Object.keys(ej.capabilities || {}).filter((k) => /booknetic|manage_options/.test(k)) } });
      for (const [c, q] of [...pedidos, ...extra]) {
        const r = await bk(c, q);
        res.push({ caminho: c, q, estado: r.estado, forma: forma(r.corpo) });
      }
      return json({ ok: true, res });
    }
    // barbeiros (staff) do Booknetic, com a loja de cada um: para criar e ligar as contas na Central (só a direção)
    if (acao === "barbeiros") {
      const { data: gestor } = await sb.rpc("e_gestor");
      if (!gestor) return json({ erro: "Só a direção." }, 403);
      const todos = async (caminho: string) => {
        const out: any[] = [];
        for (let skip = 0; skip < 2000;) {
          const r = await bk(caminho, { limit: "100", skip: String(skip) });
          if (r.estado !== 200) throw new Error("O Booknetic respondeu " + r.estado + " em " + caminho + ".");
          const d = (r.corpo as any)?.data?.data || [];
          out.push(...d);
          const total = +((r.corpo as any)?.data?.meta?.total || 0);
          if (!d.length || out.length >= total) break;
          skip += d.length;
        }
        return out;
      };
      const [staffs, locais] = await Promise.all([todos("staffs"), todos("locations")]);
      const nomeLocal = new Map(locais.map((l: any) => [String(l.id), String(l.name || "")]));
      return json({
        ok: true,
        lojas: locais.map((l: any) => ({ id: l.id, nome: l.name, ativo: !!+l.isActive })),
        barbeiros: staffs.map((s: any) => ({
          id: s.id, nome: String(s.name || "").trim(), email: String(s.email || "").trim().toLowerCase(), telefone: String(s.phoneNumber || "").trim(),
          ativo: !!s.isActive && s.isActive !== "0", profissao: s.profession || "",
          lojas: (s.locations || []).map((l: any) => nomeLocal.get(String(l?.id ?? l)) || String(l?.name || "")).filter(Boolean),
        })),
      });
    }
    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    return json({ erro: String((e as Error)?.message || e) }, 500);
  }
});
