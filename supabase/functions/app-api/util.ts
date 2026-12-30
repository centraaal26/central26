// Peças da API da app sem rede, para se poderem testar à parte.

// Telemóvel português: devolve os 9 algarismos (9xxxxxxxx) ou null.
export function telemovelPt(t: unknown): string | null {
  const d = String(t ?? "").replace(/\D/g, "");
  const n = d.length > 9 && d.startsWith("351") ? d.slice(3) : d.length > 9 && d.startsWith("00351") ? d.slice(5) : d;
  return /^9[1236]\d{7}$/.test(n) ? n : null;
}

export async function sha256(texto: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

// Código de 6 algarismos, sem viés.
export function gerarCodigo(): string {
  const a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= 4_294_000_000); // 4_294_000_000 é múltiplo de 1_000_000
  return String(a[0] % 1_000_000).padStart(6, "0");
}

// Sessão: 32 bytes aleatórios em base64url. Na base de dados só fica a impressão digital (sha256).
export function gerarToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// Comparação em tempo constante (para os códigos)
export function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export const dataValida = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T12:00:00Z"));
export const instanteValido = (s: unknown): s is string => typeof s === "string" && !isNaN(Date.parse(s));
export const texto = (s: unknown, max: number): string | null => (typeof s === "string" && s.trim() ? s.trim().slice(0, max) : null);
