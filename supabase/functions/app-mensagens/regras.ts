// Regras do envio das mensagens da app (sem rede, para se poderem testar à parte).

// Tipos que são serviço (o cliente precisa de saber). Os outros (aviso, resposta, pronto) são da app e nunca vão por SMS.
export const TIPOS_SERVICO = ["confirmacao", "lembrete", "desmarcacao", "mudanca", "vaga", "parabens"];

export const ASSINATURA = "26 de Junho";
export const MAX_SMS = 160; // 1 segmento GSM-7

// Telemóvel português (9 algarismos) ou já com indicativo → formato E.164. Devolve null se não for válido.
export function telefoneE164(t: string | null | undefined): string | null {
  let d = String(t || "").replace(/[^\d+]/g, "");
  if (d.startsWith("00")) d = "+" + d.slice(2);
  if (/^\+\d{8,15}$/.test(d)) return d;
  d = d.replace(/\D/g, "");
  if (/^9\d{8}$/.test(d)) return "+351" + d; // telemóvel PT
  if (/^351(9\d{8})$/.test(d)) return "+" + d;
  return null;
}

// Tira acentos e troca o que não existe no alfabeto GSM-7, para cada SMS pagar 1 segmento (160 caracteres) e não 70.
export function paraGsm(texto: string): string {
  return texto
    .replace(/[«»“”„]/g, '"').replace(/[‘’‚]/g, "'").replace(/[–—]/g, "-").replace(/…/g, "...")
    .replace(/ç/g, "c").replace(/Ç/g, "C")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E\n]/g, "")
    .replace(/\s+/g, " ").trim();
}

// Texto final do SMS: assinatura + mensagem, sem acentos, cortado a 160 caracteres.
export function textoSms(texto: string): string {
  const t = paraGsm(ASSINATURA + ": " + texto);
  return t.length <= MAX_SMS ? t : t.slice(0, MAX_SMS - 3).replace(/\s+\S*$/, "") + "...";
}

// Hora em Lisboa (0-23) e data AAAA-MM-DD em Lisboa.
export function horaLisboa(d: Date): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", hour: "2-digit", hour12: false }).format(d)) % 24;
}
export function diaLisboa(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

// Não se mandam SMS de noite: só das 9:00 às 21:00 (hora de Lisboa).
export const ABRE = 9, FECHA = 21;
export function podeSmsAgora(d: Date): boolean {
  const h = horaLisboa(d);
  return h >= ABRE && h < FECHA;
}

// Próximas 9:00 de Lisboa a partir de agora (hoje se ainda não passou, senão amanhã).
export function proximaAbertura(d: Date): Date {
  const alvo = (dia: string) => {
    // 09:00 em Lisboa = 09:00 UTC menos o desvio de Lisboa nesse dia (0 no inverno, 1 h no verão)
    const utc = new Date(dia + "T09:00:00Z");
    const hl = horaLisboa(utc);
    return new Date(utc.getTime() - (hl - 9) * 3600e3);
  };
  const hoje = alvo(diaLisboa(d));
  if (hoje > d) return hoje;
  return alvo(diaLisboa(new Date(d.getTime() + 24 * 3600e3)));
}

export type Mensagem = { id: string; canal: string; tipo: string; texto: string; telefone: string | null; tem_app: boolean; tentativas: number };
export type Decisao =
  | { faz: "sms"; para: string; texto: string }
  | { faz: "push" }
  | { faz: "adiar"; ate: Date; motivo: string }
  | { faz: "cancelar"; motivo: string }
  | { faz: "falhou"; motivo: string };

// O que fazer com cada mensagem. temDispositivo: se o cliente tem a app instalada com notificações ligadas.
export function decidir(m: Mensagem, agora: Date, temDispositivo: boolean, smsHoje: number, maxDia: number): Decisao {
  if (m.canal === "app" && temDispositivo) return { faz: "push" };
  // Sem app (ou sem notificações): só o que é serviço segue por SMS; novidades e respostas ficam por aqui.
  if (!TIPOS_SERVICO.includes(m.tipo)) return { faz: "cancelar", motivo: "Sem app instalada: este tipo de mensagem não vai por SMS." };
  const para = telefoneE164(m.telefone);
  if (!para) return { faz: "falhou", motivo: "Telemóvel inválido." };
  if (!podeSmsAgora(agora)) return { faz: "adiar", ate: proximaAbertura(agora), motivo: "Fora de horas: segue às 9:00." };
  if (smsHoje >= maxDia) return { faz: "adiar", ate: proximaAbertura(new Date(agora.getTime() + 12 * 3600e3)), motivo: "Limite diário de SMS atingido." };
  return { faz: "sms", para, texto: textoSms(m.texto) };
}
