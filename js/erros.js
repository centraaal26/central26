// Central 26 — registo de erros no Sentry (só quando SENTRY_DSN está preenchido em config.js).
// Carrega-se à parte, antes da app, para apanhar também os erros que impedem a app de arrancar.
// Privacidade: não envia nomes, emails, telefones nem o conteúdo do que se escreve. A pessoa vai só
// pelo identificador interno (uuid) e pelo papel. Sem gravação de ecrã e sem medição de desempenho.
import { SENTRY_DSN, VERSAO } from "./config.js";

const DEMO = new URLSearchParams(location.search).has("demo");
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const ativo = !!SENTRY_DSN && !DEMO && !LOCAL;

// Erros que não são da Central: rede em baixo, extensões do navegador, pedidos cancelados.
const RUIDO = [
  /Failed to fetch/i, /Load failed/i, /NetworkError/i, /network error/i, /The network connection was lost/i,
  /ResizeObserver loop/i, /AbortError/i, /The operation was aborted/i, /Non-Error promise rejection captured/i,
  /chrome-extension:|moz-extension:|safari-extension:|safari-web-extension:/i,
];
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const TELEFONE = /(?:\+?351\s?)?9\d{2}\s?\d{3}\s?\d{3}/g;
const CODIGO = /\bC26-[A-Z0-9-]+/gi;

const limparTexto = (t) => (typeof t === "string" ? t.replace(EMAIL, "[email]").replace(TELEFONE, "[telefone]").replace(CODIGO, "[código]") : t);
// endereços sem ?pesquisa (filtros da base de dados podem levar nomes ou emails); da Central fica só o ecrã (#…)
const limparUrl = (u) => {
  if (typeof u !== "string") return u;
  try {
    const x = new URL(u, location.href);
    const ecra = x.origin === location.origin ? x.hash.replace(/[^#a-z0-9_-].*$/i, "") : "";
    return x.origin + x.pathname + ecra;
  } catch { return u.split(/[?#]/)[0]; }
};

let sentry = null;
let pessoa = null;
const pendentes = [];

function guardar(e) {
  if (!ativo || sentry || pendentes.length >= 10) return;
  pendentes.push(e);
}
if (ativo) {
  window.addEventListener("error", (ev) => guardar(ev.error || new Error(ev.message)));
  window.addEventListener("unhandledrejection", (ev) => guardar(ev.reason));
}

function antesDeEnviar(evento) {
  const msg = evento.message || evento.exception?.values?.map((v) => v.value).join(" ") || "";
  if (RUIDO.some((r) => r.test(msg))) return null;
  if (evento.message) evento.message = limparTexto(evento.message);
  for (const v of evento.exception?.values || []) v.value = limparTexto(v.value);
  if (evento.request) { evento.request.url = limparUrl(evento.request.url); delete evento.request.cookies; delete evento.request.headers?.Referer; delete evento.request.headers?.referer; }
  delete evento.user?.email; delete evento.user?.ip_address; delete evento.user?.username;
  return evento;
}

function antesDoRasto(r) {
  if (r.category === "console") return null; // a consola pode ter dados das fichas
  if (r.data?.url) r.data.url = limparUrl(r.data.url);
  if (r.data?.from) r.data.from = limparUrl(r.data.from);
  if (r.data?.to) r.data.to = limparUrl(r.data.to);
  if (r.message) r.message = limparTexto(r.message);
  return r;
}

async function arrancar() {
  try {
    const S = await import("../vendor/sentry-11.23.0.min.js");
    S.init({
      dsn: SENTRY_DSN,
      release: "central26@" + VERSAO,
      environment: location.hostname.endsWith("github.io") ? "github-pages" : "producao",
      sendDefaultPii: false,
      defaultIntegrations: false,
      integrations: [
        S.browserApiErrorsIntegration(), S.globalHandlersIntegration(), S.linkedErrorsIntegration(), S.dedupeIntegration(),
        S.httpContextIntegration(), S.breadcrumbsIntegration({ console: false, dom: true, fetch: true, xhr: true, history: true }),
      ],
      maxBreadcrumbs: 40,
      beforeSend: antesDeEnviar,
      beforeBreadcrumb: antesDoRasto,
    });
    S.setTag("modo", window.matchMedia?.("(display-mode: standalone)").matches ? "app-instalada" : "navegador");
    sentry = S;
    if (pessoa) aplicarPessoa();
    for (const e of pendentes.splice(0)) S.captureException(e);
  } catch { /* sem Sentry a Central continua igual */ }
}

function aplicarPessoa() {
  sentry.setUser(pessoa ? { id: pessoa.id } : null);
  sentry.setTag("papel", pessoa?.papel || "sem-sessao");
}

// chamada pela app ao entrar (perfil) e ao sair (null)
export function identificar(eu) {
  pessoa = eu ? { id: eu.id, papel: eu.papel || "" } : null;
  if (sentry) aplicarPessoa();
}

// para erros apanhados pela própria app que valha a pena registar
export function registarErro(e, contexto) {
  if (!sentry) return;
  sentry.withScope((sc) => { if (contexto) sc.setContext("central", contexto); sentry.captureException(e); });
}

if (ativo) {
  // depois de a página carregar, para não atrasar o arranque
  if (document.readyState === "complete") setTimeout(arrancar, 0);
  else window.addEventListener("load", () => setTimeout(arrancar, 0), { once: true });
}
