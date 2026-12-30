import { assertEquals } from "jsr:@std/assert@1";
import { decidir, paraGsm, podeSmsAgora, proximaAbertura, telefoneE164, textoSms } from "./regras.ts";

Deno.test("telefone", () => {
  assertEquals(telefoneE164("912 345 678"), "+351912345678");
  assertEquals(telefoneE164("+351 912345678"), "+351912345678");
  assertEquals(telefoneE164("00351912345678"), "+351912345678");
  assertEquals(telefoneE164("223456789"), null); // fixo: não recebe SMS
  assertEquals(telefoneE164(""), null);
});
Deno.test("texto sem acentos e com 160 no máximo", () => {
  assertEquals(paraGsm("Amanhã às 10:00, Barba & Corte com João na Madalena — «até já»"), 'Amanha as 10:00, Barba & Corte com Joao na Madalena - "ate ja"');
  assertEquals(textoSms("Parabéns, Rui!"), "26 de Junho: Parabens, Rui!");
  const longo = textoSms("palavra ".repeat(40));
  assertEquals(longo.length <= 160, true);
  assertEquals(longo.endsWith("..."), true);
});
Deno.test("horas de Lisboa (inverno e verão)", () => {
  assertEquals(podeSmsAgora(new Date("2026-12-30T08:59:00Z")), false);
  assertEquals(podeSmsAgora(new Date("2026-12-30T09:00:00Z")), true);
  assertEquals(podeSmsAgora(new Date("2026-12-30T20:59:00Z")), true);
  assertEquals(podeSmsAgora(new Date("2026-12-30T21:00:00Z")), false);
  assertEquals(podeSmsAgora(new Date("2026-07-15T08:30:00Z")), true); // 9:30 em Lisboa
  assertEquals(proximaAbertura(new Date("2026-12-30T22:00:00Z")).toISOString(), "2026-12-31T09:00:00.000Z");
  assertEquals(proximaAbertura(new Date("2026-12-31T03:00:00Z")).toISOString(), "2026-12-31T09:00:00.000Z");
  assertEquals(proximaAbertura(new Date("2026-07-15T21:00:00Z")).toISOString(), "2026-07-16T08:00:00.000Z");
});
Deno.test("decidir", () => {
  const base = { id: "1", canal: "sms", tipo: "lembrete", texto: "Amanhã às 10:00", telefone: "912345678", tem_app: false, tentativas: 1 };
  const dia = new Date("2026-12-30T17:00:00Z"), noite = new Date("2026-12-30T23:00:00Z");
  assertEquals(decidir(base, dia, false, 0, 400), { faz: "sms", para: "+351912345678", texto: "26 de Junho: Amanha as 10:00" });
  assertEquals(decidir(base, noite, false, 0, 400).faz, "adiar");
  assertEquals(decidir(base, dia, false, 400, 400).faz, "adiar");
  assertEquals(decidir({ ...base, telefone: "123" }, dia, false, 0, 400).faz, "falhou");
  assertEquals(decidir({ ...base, canal: "app", tipo: "aviso" }, dia, false, 0, 400).faz, "cancelar");
  assertEquals(decidir({ ...base, canal: "app", tipo: "desmarcacao" }, dia, false, 0, 400).faz, "sms");
  assertEquals(decidir({ ...base, canal: "app", tipo: "aviso" }, dia, true, 0, 400).faz, "push");
});
