// Central 26 · app-mensagens
// Envia a fila app_mensagens (script 73) aos clientes da barbearia: lembretes na véspera, desmarcações, mudanças de hora,
// vagas da lista de espera e parabéns.
// - Chamada pela base de dados a cada 10 minutos (app_relogio, script 74) com o segredo partilhado (acao "enviar").
// - Chamada pela Central (equipa da empresa) para ver o estado (acao "estado") ou mandar um SMS de teste para um número escrito por quem testa (acao "teste").
// SMS pela Twilio. Segredos: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN e TWILIO_FROM (nome do remetente, ex.: «26deJunho», ou número)
// ou TWILIO_MESSAGING_SERVICE_SID. SMS_MODO=real para enviar a sério; sem isso, fica em modo de teste (nada sai, a mensagem
// fica marcada como enviada com ref «teste»). SMS_MAX_DIA limita os SMS por dia (por omissão 400).
// Push na app: ainda não há app; quando houver, entra aqui (app_dispositivos). Até lá, quem tem canal «app» recebe por SMS
// só o que é serviço; novidades e respostas são canceladas.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { decidir, diaLisboa, type Mensagem, telefoneE164, textoSms } from "./regras.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-segredo",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corpo: unknown, estado = 200) =>
  new Response(JSON.stringify(corpo), { status: estado, headers: { ...cors, "Content-Type": "application/json" } });

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const modoReal = () => Deno.env.get("SMS_MODO") === "real";
const maxDia = () => Number(Deno.env.get("SMS_MAX_DIA") || 400);

async function enviarSms(para: string, texto: string): Promise<{ ok: true; ref: string } | { ok: false; motivo: string }> {
  if (!modoReal()) return { ok: true, ref: "teste" };
  const sid = Deno.env.get("TWILIO_ACCOUNT_SID"), token = Deno.env.get("TWILIO_AUTH_TOKEN");
  const de = Deno.env.get("TWILIO_FROM"), servico = Deno.env.get("TWILIO_MESSAGING_SERVICE_SID");
  if (!sid || !token || (!de && !servico)) return { ok: false, motivo: "Faltam os segredos da Twilio na função app-mensagens." };
  const corpo = new URLSearchParams({ To: para, Body: texto });
  if (servico) corpo.set("MessagingServiceSid", servico); else corpo.set("From", de!);
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(sid + ":" + token), "Content-Type": "application/x-www-form-urlencoded" },
    body: corpo,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, motivo: `Twilio ${r.status}: ${d?.message || "erro"}`.slice(0, 300) };
  return { ok: true, ref: String(d.sid || "") };
}

async function smsHoje(): Promise<number> {
  const inicio = new Date(diaLisboa(new Date()) + "T00:00:00Z"); // aproximação: meia-noite UTC do dia de Lisboa
  const { count } = await admin.from("app_mensagens").select("id", { count: "exact", head: true })
    .eq("canal_usado", "sms").eq("estado", "enviada").gte("enviada_em", inicio.toISOString());
  return count || 0;
}

async function enviarFila() {
  const { data: lote, error } = await admin.rpc("app_mensagens_reservar", { p_max: 100 });
  if (error) throw new Error(error.message);
  const conta = { enviadas: 0, adiadas: 0, canceladas: 0, falharam: 0, teste: !modoReal() };
  let hoje = await smsHoje();
  for (const m of (lote || []) as Mensagem[]) {
    const agora = new Date();
    const d = decidir(m, agora, false, hoje, maxDia());
    const fim = (campos: Record<string, unknown>) => admin.from("app_mensagens").update(campos).eq("id", m.id);
    if (d.faz === "sms") {
      const r = await enviarSms(d.para, d.texto);
      if (r.ok) { await fim({ estado: "enviada", enviada_em: agora.toISOString(), canal_usado: "sms", ref: r.ref, erro: null }); conta.enviadas++; hoje++; }
      else if (m.tentativas >= 3) { await fim({ estado: "falhou", erro: r.motivo }); conta.falharam++; }
      else { await fim({ estado: "por_enviar", erro: r.motivo, enviar_em: new Date(agora.getTime() + 15 * 60e3).toISOString() }); conta.adiadas++; }
    } else if (d.faz === "adiar") {
      await fim({ estado: "por_enviar", enviar_em: d.ate.toISOString(), erro: d.motivo, tentativas: Math.max(0, m.tentativas - 1) }); conta.adiadas++;
    } else if (d.faz === "cancelar") {
      await fim({ estado: "cancelada", erro: d.motivo }); conta.canceladas++;
    } else if (d.faz === "falhou") {
      await fim({ estado: "falhou", erro: d.motivo }); conta.falharam++;
    } else {
      // push: ainda sem app (nunca acontece enquanto temDispositivo for sempre false)
      await fim({ estado: "por_enviar", erro: "Push ainda por ligar." }); conta.adiadas++;
    }
  }
  return conta;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não suportado." }, 405);
  try {
    const corpo = await req.json().catch(() => ({}));

    if (corpo.acao === "enviar") {
      const { data } = await admin.from("configuracao_privada").select("valor").eq("chave", "segredo_webhook").maybeSingle();
      if (!data || req.headers.get("x-segredo") !== data.valor) return json({ erro: "Não autorizado." }, 401);
      return json({ ok: true, ...(await enviarFila()) });
    }

    // Pedidos da Central: só a equipa da empresa (CEO e administração)
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: sessao } = await admin.auth.getUser(token);
    if (!sessao?.user) return json({ erro: "A sessão expirou. Volta a entrar." }, 401);
    const { data: eu } = await admin.from("perfis").select("id, ativo, papel").eq("id", sessao.user.id).maybeSingle();
    if (!eu?.ativo || !["ceo", "admin"].includes(eu.papel)) return json({ erro: "Só a equipa da empresa." }, 403);

    if (corpo.acao === "estado") {
      return json({ modo: modoReal() ? "real" : "teste", twilio: !!(Deno.env.get("TWILIO_ACCOUNT_SID") && Deno.env.get("TWILIO_AUTH_TOKEN")), sms_hoje: await smsHoje(), max_dia: maxDia() });
    }
    if (corpo.acao === "teste") {
      const e164 = telefoneE164(String(corpo.telefone || ""));
      if (!e164) return json({ erro: "Escreve um telemóvel válido para o teste." }, 400);
      const r = await enviarSms(e164, textoSms("Teste da Central. Se recebeste isto, os SMS da app estao ligados."));
      return r.ok ? json({ ok: true, modo: modoReal() ? "real" : "teste" }) : json({ erro: r.motivo }, 502);
    }
    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    return json({ erro: `Erro inesperado: ${(e as Error)?.message || e}` }, 500);
  }
});
