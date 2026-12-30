import { assert, assertEquals, assertNotEquals } from "jsr:@std/assert@1";
import { dataValida, gerarCodigo, gerarToken, iguais, sha256, telemovelPt } from "./util.ts";

Deno.test("telemóvel", () => {
  assertEquals(telemovelPt("912 345 678"), "912345678");
  assertEquals(telemovelPt("+351 932 345 678"), "932345678");
  assertEquals(telemovelPt("00351962345678"), "962345678");
  assertEquals(telemovelPt("223456789"), null);
  assertEquals(telemovelPt("94123456"), null);
  assertEquals(telemovelPt(undefined), null);
});
Deno.test("código e sessão", async () => {
  for (let i = 0; i < 200; i++) assert(/^\d{6}$/.test(gerarCodigo()));
  const t = gerarToken();
  assertEquals(t.length, 43);
  assertNotEquals(t, gerarToken());
  assertEquals((await sha256("abc")).slice(0, 8), "ba7816bf");
  assert(iguais("123456", "123456"));
  assert(!iguais("123456", "123457"));
  assert(!iguais("12345", "123456"));
});
Deno.test("datas", () => {
  assert(dataValida("2027-01-04"));
  assert(!dataValida("2027-13-40"));
  assert(!dataValida("amanhã"));
});
