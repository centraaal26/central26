// Central 26 · app-api
// A única porta da app dos clientes da barbearia para a Central (script 75). Publicar com «Verify JWT» desligado:
// os clientes não têm conta no Supabase da Central; a função faz a sua própria verificação.
//
// Entrar (duas formas, decisão do isaac):
//  - telemóvel + código de 6 algarismos por SMS: pedir_codigo { telefone } → entrar { telefone, codigo }
//  - conta Apple ou Google: entrar_apple / entrar_google { id_token }. Na primeira vez devolve { ligar } e a app pede o
//    telemóvel: pedir_codigo → entrar { telefone, codigo, ligar } liga a conta à ficha do cliente.
// Cada entrada devolve uma sessão (90 dias, renova-se com o uso). A app manda-a no cabeçalho «x-sessao».
//
// Sem sessão: catalogo, horas, pedir_codigo, entrar, entrar_apple, entrar_google
// Com sessão: eu, perfil, marcar, desmarcar, espera, avaliar, reservar, pedido (exportar/apagar), dispositivo, sair
//
// Segredos: os da Twilio (iguais aos da app-mensagens) e SMS_MODO=real para enviar códigos a sério. Sem isso só os números em
// TELEFONES_TESTE (separados por vírgulas) recebem código, e o código vem na resposta («codigo_teste»).
// APPLE_CLIENT_IDS e GOOGLE_CLIENT_IDS: identificadores da app (separados por vírgulas) aceites nos tokens Apple e Google.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";
import { dataValida, gerarCodigo, gerarToken, iguais, instanteValido, sha256, telemovelPt, texto } from "./util.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sessao",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corpo: unknown, estado = 200) =>
  new Response(JSON.stringify(corpo), { status: estado, headers: { ...cors, "Content-Type": "application/json" } });
class Recusa extends Error { constructor(msg: string, public estado = 400) { super(msg); } }

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const PIMENTA = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!; // para os códigos não se poderem adivinhar a partir da base de dados
const modoReal = () => Deno.env.get("SMS_MODO") === "real";
const lista = (k: string) => (Deno.env.get(k) || "").split(",").map((x) => x.trim()).filter(Boolean);

// Chama uma função app_api_*; as mensagens de erro da base de dados já estão escritas para o cliente.
async function rpc<T = unknown>(nome: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await admin.rpc(nome, args);
  if (error) throw new Recusa(error.message.replace(/^.*?ERROR:\s*/, ""));
  return data as T;
}

async function enviarSms(para9: string, msg: string) {
  if (!modoReal()) return;
  const sid = Deno.env.get("TWILIO_ACCOUNT_SID"), token = Deno.env.get("TWILIO_AUTH_TOKEN");
  const de = Deno.env.get("TWILIO_FROM"), servico = Deno.env.get("TWILIO_MESSAGING_SERVICE_SID");
  if (!sid || !token || (!de && !servico)) throw new Recusa("O envio de códigos ainda não está ligado.", 503);
  const corpo = new URLSearchParams({ To: "+351" + para9, Body: msg });
  if (servico) corpo.set("MessagingServiceSid", servico); else corpo.set("From", de!);
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST", headers: { Authorization: "Basic " + btoa(sid + ":" + token), "Content-Type": "application/x-www-form-urlencoded" }, body: corpo,
  });
  if (!r.ok) throw new Recusa("Não foi possível enviar o código. Tenta daqui a pouco.", 502);
}

/* ---------------------------------------------------------------- entrar */
async function pedirCodigo(c: Record<string, unknown>, ip: string) {
  const tel = telemovelPt(c.telefone);
  if (!tel) throw new Recusa("Escreve um telemóvel português válido.");
  if (!modoReal() && !lista("TELEFONES_TESTE").map((x) => telemovelPt(x)).includes(tel)) throw new Recusa("A app ainda está em testes.", 403);
  const hora = new Date(Date.now() - 3600e3).toISOString();
  const [{ count: porTel }, { count: porIp }] = await Promise.all([
    admin.from("app_codigos").select("id", { count: "exact", head: true }).eq("telefone", tel).gte("criado_em", hora),
    admin.from("app_codigos").select("id", { count: "exact", head: true }).eq("ip", ip).gte("criado_em", hora),
  ]);
  if ((porTel || 0) >= 3 || (porIp || 0) >= 10) throw new Recusa("Já pediste vários códigos. Espera uma hora e tenta outra vez.", 429);
  const codigo = gerarCodigo();
  await admin.from("app_codigos").insert({ telefone: tel, codigo_hash: await sha256(PIMENTA + tel + codigo), ip });
  await enviarSms(tel, `26 de Junho: o teu codigo e ${codigo}. Nao o partilhes com ninguem.`);
  return modoReal() ? { ok: true } : { ok: true, codigo_teste: codigo };
}

async function novaSessao(clienteId: string, aparelho: unknown) {
  const token = gerarToken();
  const expira = new Date(Date.now() + 90 * 864e5).toISOString();
  await admin.from("app_sessoes").insert({ cliente_id: clienteId, token_hash: await sha256(token), aparelho: texto(aparelho, 80), expira_em: expira });
  return { sessao: token, expira_em: expira };
}

async function entrar(c: Record<string, unknown>) {
  const tel = telemovelPt(c.telefone);
  const cod = String(c.codigo ?? "").replace(/\D/g, "");
  if (!tel || cod.length !== 6) throw new Recusa("Escreve o telemóvel e o código de 6 algarismos.");
  const { data: ult } = await admin.from("app_codigos").select("id, codigo_hash, tentativas, usado, expira_em")
    .eq("telefone", tel).order("criado_em", { ascending: false }).limit(1).maybeSingle();
  if (!ult || ult.usado || new Date(ult.expira_em) < new Date()) throw new Recusa("O código expirou. Pede um novo.");
  if (ult.tentativas >= 5) throw new Recusa("Demasiadas tentativas. Pede um código novo.", 429);
  if (!iguais(await sha256(PIMENTA + tel + cod), ult.codigo_hash)) {
    await admin.from("app_codigos").update({ tentativas: ult.tentativas + 1 }).eq("id", ult.id);
    throw new Recusa("Código errado.");
  }
  await admin.from("app_codigos").update({ usado: true }).eq("id", ult.id);
  const r = (await rpc<{ cliente_id: string; novo: boolean }[]>("app_api_entrar", { p_telefone: tel }))[0];
  // Ligar a conta Apple ou Google pendente a esta ficha
  if (typeof c.ligar === "string" && c.ligar) {
    const h = await sha256(c.ligar);
    const { data: idt } = await admin.from("app_identidades").select("fornecedor, sub, nome, ligacao_expira").eq("ligacao_hash", h).maybeSingle();
    if (idt && new Date(idt.ligacao_expira) > new Date()) {
      await admin.from("app_identidades").update({ cliente_id: r.cliente_id, ligacao_hash: null, ligacao_expira: null }).eq("fornecedor", idt.fornecedor).eq("sub", idt.sub);
      if (r.novo && idt.nome) { await rpc("app_api_perfil", { p_cliente: r.cliente_id, p: { nome: idt.nome } }).catch(() => {}); r.novo = false; }
    }
  }
  return { ...(await novaSessao(r.cliente_id, c.aparelho)), novo: r.novo };
}

const JWKS = {
  apple: createRemoteJWKSet(new URL("https://appleid.apple.com/auth/keys")),
  google: createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs")),
};
async function entrarConta(fornecedor: "apple" | "google", c: Record<string, unknown>) {
  const aud = lista(fornecedor === "apple" ? "APPLE_CLIENT_IDS" : "GOOGLE_CLIENT_IDS");
  if (!aud.length) throw new Recusa("Esta forma de entrar ainda não está ligada.", 503);
  if (typeof c.id_token !== "string") throw new Recusa("Falta o token da conta.");
  let p;
  try {
    ({ payload: p } = await jwtVerify(c.id_token, JWKS[fornecedor], {
      issuer: fornecedor === "apple" ? "https://appleid.apple.com" : ["https://accounts.google.com", "accounts.google.com"], audience: aud,
    }));
  } catch { throw new Recusa("Não foi possível confirmar a conta. Tenta outra vez.", 401); }
  const sub = String(p.sub);
  const nome = texto(c.nome, 80) || texto((p as Record<string, unknown>).name, 80); // a Apple só manda o nome à app, na 1.ª vez
  const email = texto((p as Record<string, unknown>).email, 120);
  const { data: idt } = await admin.from("app_identidades").select("cliente_id").eq("fornecedor", fornecedor).eq("sub", sub).maybeSingle();
  if (idt?.cliente_id) {
    const { data: cli } = await admin.from("app_clientes").select("id").eq("id", idt.cliente_id).is("apagado_em", null).maybeSingle();
    if (cli) return { ...(await novaSessao(cli.id, c.aparelho)), novo: false };
  }
  const ligar = gerarToken();
  await admin.from("app_identidades").upsert({ fornecedor, sub, cliente_id: null, email, nome, ligacao_hash: await sha256(ligar), ligacao_expira: new Date(Date.now() + 30 * 60e3).toISOString() });
  return { precisa_telefone: true, ligar };
}

async function sessao(req: Request): Promise<string> {
  const t = req.headers.get("x-sessao") || "";
  if (t.length < 40) throw new Recusa("Entra outra vez na app.", 401);
  const h = await sha256(t);
  const { data: s } = await admin.from("app_sessoes").select("id, cliente_id, usada_em, expira_em").eq("token_hash", h).maybeSingle();
  if (!s || new Date(s.expira_em) < new Date()) throw new Recusa("A sessão expirou. Entra outra vez.", 401);
  if (Date.now() - new Date(s.usada_em).getTime() > 864e5) {
    await admin.from("app_sessoes").update({ usada_em: new Date().toISOString(), expira_em: new Date(Date.now() + 90 * 864e5).toISOString() }).eq("id", s.id);
  }
  return s.cliente_id;
}

/* ---------------------------------------------------------------- pedidos */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não suportado." }, 405);
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
  try {
    const c = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    switch (c.acao) {
      case "catalogo": return json(await rpc("app_api_catalogo", {}));
      case "horas": {
        if (!dataValida(c.dia) || typeof c.loja !== "string" || typeof c.servico !== "string") throw new Recusa("Escolhe a loja, o serviço e o dia.");
        const h = await rpc<{ inicio: string; barbeiro_id: string }[]>("app_api_horas", { p_loja: c.loja, p_servico: c.servico, p_barbeiro: texto(c.barbeiro, 40), p_dia: c.dia });
        return json({ horas: h.map((x) => ({ inicio: x.inicio, barbeiro: x.barbeiro_id })) });
      }
      case "pedir_codigo": return json(await pedirCodigo(c, ip));
      case "entrar": return json(await entrar(c));
      case "entrar_apple": return json(await entrarConta("apple", c));
      case "entrar_google": return json(await entrarConta("google", c));
    }

    const cliente = await sessao(req);
    switch (c.acao) {
      case "eu": return json(await rpc("app_api_eu", { p_cliente: cliente }));
      case "perfil": {
        const p: Record<string, unknown> = {};
        for (const k of ["nome", "email", "aniv_dia", "aniv_mes", "aceita_parabens", "aceita_novidades", "loja", "barbeiro"]) if (k in c) p[k] = c[k];
        await rpc("app_api_perfil", { p_cliente: cliente, p });
        return json(await rpc("app_api_eu", { p_cliente: cliente }));
      }
      case "marcar": {
        if (!instanteValido(c.inicio) || typeof c.loja !== "string" || typeof c.servico !== "string") throw new Recusa("Escolhe a loja, o serviço e a hora.");
        const id = await rpc<string>("app_api_marcar", { p_cliente: cliente, p_loja: c.loja, p_servico: c.servico, p_barbeiro: texto(c.barbeiro, 40), p_inicio: c.inicio, p_corte: texto(c.corte, 60) });
        return json({ ok: true, id });
      }
      case "desmarcar": {
        if (typeof c.id !== "string") throw new Recusa("Falta a marcação.");
        const r = await rpc<string>("app_api_desmarcar", { p_cliente: cliente, p_id: c.id });
        return json({ ok: true, falta: r === "falta" });
      }
      case "espera": {
        if (!dataValida(c.dia) || typeof c.loja !== "string") throw new Recusa("Escolhe a loja e o dia.");
        return json({ ok: true, id: await rpc("app_api_espera", { p_cliente: cliente, p_loja: c.loja, p_barbeiro: texto(c.barbeiro, 40), p_dia: c.dia, p_janela: texto(c.janela, 30) }) });
      }
      case "avaliar": {
        if (typeof c.marcacao !== "string") throw new Recusa("Falta o corte a avaliar.");
        await rpc("app_api_avaliar", { p_cliente: cliente, p_marcacao: c.marcacao, p_nota: Number(c.nota), p_texto: texto(c.texto, 1000), p_abriu_google: c.abriu_google === true });
        return json({ ok: true });
      }
      case "reservar": {
        if (typeof c.loja !== "string") throw new Recusa("Escolhe a loja.");
        return json({ ok: true, id: await rpc("app_api_reservar", { p_cliente: cliente, p_produto: texto(c.produto, 120), p_quantidade: Number(c.quantidade || 1), p_loja: c.loja, p_junto_corte: c.junto_corte === true }) });
      }
      case "pedido": {
        await rpc("app_api_pedido", { p_cliente: cliente, p_tipo: c.tipo });
        return json({ ok: true });
      }
      case "dispositivo": {
        if (!["ios", "android"].includes(String(c.plataforma)) || !texto(c.token, 400)) throw new Recusa("Dados do telemóvel em falta.");
        await admin.from("app_dispositivos").upsert({ cliente_id: cliente, plataforma: c.plataforma, token: texto(c.token, 400), atualizado_em: new Date().toISOString() }, { onConflict: "token" });
        return json({ ok: true });
      }
      case "sair": {
        await admin.from("app_sessoes").delete().eq("token_hash", await sha256(req.headers.get("x-sessao") || ""));
        if (texto(c.token_push, 400)) await admin.from("app_dispositivos").delete().eq("token", texto(c.token_push, 400)).eq("cliente_id", cliente);
        return json({ ok: true });
      }
    }
    throw new Recusa("Ação desconhecida.");
  } catch (e) {
    if (e instanceof Recusa) return json({ erro: e.message }, e.estado);
    console.error(e);
    return json({ erro: "Algo correu mal. Tenta outra vez." }, 500);
  }
});
