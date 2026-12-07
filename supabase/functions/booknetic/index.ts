// Central 26 · booknetic
// Liga a Central ao Booknetic do site da barbearia (REST /wp-json/booknetic/v1, autenticação por palavra-passe de aplicação do WordPress).
// As credenciais ficam só nos segredos do Supabase: BOOKNETIC_URL, BOOKNETIC_USER, BOOKNETIC_APP_PASSWORD.
//   explorar → (direção) verifica a ligação e mostra a estrutura das respostas, sem dados de clientes: serve para afinar a integração
//   dia      → marcações de hoje do barbeiro da conta (a direção escolhe o barbeiro), com as fichas desses clientes
//   guardar  → grava a ficha e a visita de uma marcação de hoje desse barbeiro (confirmada no Booknetic)
//   barbeiros→ (direção) barbeiros e lojas, para criar e ligar as contas
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
// verificação em 2 passos: uma conta de administrador só passa com a sessão confirmada pelo código (aal2)
const aalDe = (t: string) => { try { const b = t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return JSON.parse(atob(b + "=".repeat((4 - b.length % 4) % 4))).aal || ""; } catch { return ""; } };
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
const PESSOAL = /name|nome|email|phone|tel|mobile|birth|address|morada|note|nota|comment|first|last|^customer$|customer_(?!id)/i;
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
    if (aalDe(token) !== "aal2") { const { data: pp } = await admin.from("perfis").select("papel").eq("id", sessao.user.id).maybeSingle(); if (["ceo", "admin"].includes(pp?.papel || "")) return json({ erro: "Confirma primeiro o código da verificação em 2 passos: sai e volta a entrar na Central." }, 403); }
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
    // «O meu dia» e «guardar»: o barbeiro da conta (a direção pode escolher outro) e as suas marcações de hoje no Booknetic
    const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });
    const quemDia = async () => {
      const { data: eu } = await admin.from("perfis").select("id, ativo, papel, departamento_id, booknetic_staff_id").eq("id", sessao.user.id).maybeSingle();
      if (!eu?.ativo) return { erro: json({ erro: "A tua conta está desativada." }, 403) };
      const gestorDia = ["ceo", "admin"].includes(eu.papel);
      const staff = gestorDia && corpo.staff_id ? +corpo.staff_id : +eu.booknetic_staff_id || 0;
      if (!staff) return { erro: json({ erro: gestorDia ? "Escolhe um barbeiro." : "A tua conta ainda não está ligada ao Booknetic. Pede à direção para a ligar." }, 400) };
      return { eu, staff };
    };
    const marcacoesDeHoje = async (staff: number) => {
      const cal = await bk("calendar", { start: hoje + "T00:00:00", end: hoje + "T23:59:59" });
      if (cal.estado !== 200) throw new Error("O Booknetic não respondeu (" + cal.estado + ").");
      return (((cal.corpo as any)?.data?.data) || []).filter((x: any) => +x.staff_id === staff);
    };
    // detalhe de uma marcação, para saber o cliente (id e telefone)
    const detalhe = async (x: any) => {
      const d = await bk("appointments/" + x.appointment_id).catch(() => null);
      const a: any = (d?.corpo as any)?.data?.info || (d?.corpo as any)?.data?.data || {};
      const c: any = a.customer || (a.customers && a.customers[0]) || {};
      const clienteId = +(a.customerId || a.customer_id || c.id || c.customerId || 0) || null;
      const nome = String(x.customer || [a.customerFirstName, a.customerLastName].filter(Boolean).join(" ") || [c.firstName, c.lastName].filter(Boolean).join(" ") || "").trim();
      const telefone = String(a.customerPhoneNumber || a.customerPhone || c.phoneNumber || c.phone || "").trim();
      return { marcacao_id: +x.appointment_id, inicio: x.start_time, fim: x.end_time, servico: x.title || x.service_name || "", loja: x.location_name || "",
        estado: x.status?.title || "", estado_slug: x.status?.slug || "", cliente_id: clienteId, cliente: nome, telefone, nota: String(a.note || "").trim() };
    };

    // Gravar a ficha do cliente e a visita: só para uma marcação de hoje do próprio barbeiro, confirmada no Booknetic.
    // O cliente, a marcação, o barbeiro e o dia vêm do Booknetic e da sessão, nunca do pedido.
    if (acao === "guardar") {
      const q = await quemDia(); if (q.erro) return q.erro;
      const id = +corpo.marcacao_id || 0;
      const x = (await marcacoesDeHoje(q.staff)).find((m: any) => +m.appointment_id === id);
      if (!x) return json({ erro: "Esta marcação não está no teu dia de hoje." }, 403);
      const m = await detalhe(x);
      const txt = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
      let ficha = null;
      if (m.cliente_id) {
        const { data: f } = await admin.from("bk_fichas").select("*").eq("cliente_id", m.cliente_id).maybeSingle();
        const novoConsent = !f?.consentimento_em && corpo.consentimento === true;
        const consentEm = f?.consentimento_em || (novoConsent ? new Date().toISOString() : null);
        const sens = corpo.sensiveis === undefined ? (f?.sensiveis || "") : txt(corpo.sensiveis, 1000);
        if (sens && !consentEm) return json({ erro: "Para guardar dados de saúde, marca primeiro o consentimento do cliente." }, 400);
        const r = await admin.from("bk_fichas").upsert({
          cliente_id: m.cliente_id, nome: m.cliente || f?.nome || null, telefone: m.telefone || f?.telefone || null,
          notas: corpo.notas === undefined || corpo.notas === null ? (f?.notas || "") : txt(corpo.notas, 2000), sensiveis: consentEm ? sens : "",
          consentimento_em: consentEm, consentimento_por: f?.consentimento_por || (novoConsent ? q.eu.id : null),
          ultima_visita: hoje, atualizado_por: q.eu.id,
        }, { onConflict: "cliente_id" }).select().single();
        if (r.error) throw new Error(r.error.message);
        ficha = r.data;
      }
      const prod = corpo.produto === true;
      const v = await admin.from("bk_visitas").upsert({
        marcacao_id: m.marcacao_id, cliente_id: m.cliente_id, staff_id: q.staff, perfil_id: q.eu.id, dia: hoje, servico: m.servico, loja: m.loja,
        observacao: txt(corpo.observacao, 1000), produto: prod, produto_desc: prod ? txt(corpo.produto_desc, 300) : "",
      }, { onConflict: "marcacao_id" }).select().single();
      if (v.error) throw new Error(v.error.message);
      return json({ ok: true, ficha, visita: v.data });
    }

    if (acao === "dia") {
      const q = await quemDia(); if (q.erro) return q.erro;
      const staff = q.staff;
      const itens = await marcacoesDeHoje(staff).catch((e) => e as Error);
      if (itens instanceof Error) return json({ erro: itens.message }, 502);
      const marcacoes = await Promise.all(itens.map(detalhe));
      marcacoes.sort((p, q) => String(p.inicio).localeCompare(String(q.inicio)));
      const ids = marcacoes.map((m) => m.cliente_id).filter(Boolean) as number[];
      const [{ data: fichas }, { data: visitas }, { data: hist }] = await Promise.all([
        ids.length ? admin.from("bk_fichas").select("*").in("cliente_id", ids) : Promise.resolve({ data: [] as any[] }),
        admin.from("bk_visitas").select("*").in("marcacao_id", marcacoes.map((m) => m.marcacao_id).length ? marcacoes.map((m) => m.marcacao_id) : [0]),
        ids.length ? admin.from("bk_visitas").select("cliente_id, dia, servico, observacao, produto, produto_desc").in("cliente_id", ids).lt("dia", hoje).order("dia", { ascending: false }).limit(200) : Promise.resolve({ data: [] as any[] }),
      ]);
      return json({ ok: true, dia: hoje, staff_id: staff, marcacoes, fichas: fichas || [], visitas: visitas || [], historico: hist || [] });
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
