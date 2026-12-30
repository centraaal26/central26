// Central 26 — service worker: abre a app sem rede e mostra as notificações.
const VERSAO = "central26-v1.74.0";
const BASE = [
  "./", "index.html", "manifest.webmanifest", "css/app.css",
  "js/app.js", "js/api.js", "js/crm.js", "js/chat.js", "js/agenda.js", "js/logistica.js", "js/geo.js", "js/mapa.js", "js/auditoria.js", "js/fornecedores.js", "js/financeiro.js", "js/marketing.js", "js/stocks.js", "js/stocks-catalogo.js", "js/prazos.js", "js/destaques.js", "js/leitor-codigos.js", "js/whatsapp.js", "js/origem.js", "js/empresa.js", "js/contacto-rapido.js", "js/academy.js", "js/academy-regioes.js", "js/relatorio.js", "js/vida.js", "js/resultados.js", "js/ferramentas.js", "js/proformas.js", "js/lojas.js", "js/appbar.js", "js/appbar-demo.js", "js/equipa-lote.js", "js/estatisticas-bar.js", "js/propostas.js", "js/protecao.js", "js/mackay.js", "js/lojaonline.js", "js/barbeiros.js", "js/avaliacao.js", "js/chamadas.js", "js/credito.js", "js/semaforo.js", "js/arquivo.js", "js/dia.js", "js/regras.js", "js/eventos.js", "vendor/jsQR-1.4.0.min.js", "js/moldura.js", "js/mudanca.js", "js/produtos-balcao.js", "js/booknetic.js", "js/offline.js", "js/fiabilidade.js", "js/prospecao.js", "js/prospecao-importar.js", "js/pesquisa.js", "js/assistente.js", "js/xlsx.js", "geo/portugal.json", "js/demo.js", "js/dados.js", "js/modelos.js", "js/config.js", "js/erros.js", "vendor/sentry-11.23.0.min.js",
  "img/icone-192.png", "img/icone-512.png", "img/badge-96.png",
  "img/logo-twentysix.webp", "img/logo-barbearia.webp", "img/logo-academy.webp", "img/logo-tech.webp",
];

self.addEventListener("install", (e) => {
  // «reload» ignora a cache do browser: a versão nova fica completa, sem ficheiros antigos misturados
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(BASE.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO && k !== "central26-ext").map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// Ficheiros da app: primeiro a rede (para receber atualizações), depois a cópia guardada.
// «no-cache» obriga a confirmar com o servidor (o GitHub Pages deixa os ficheiros 10 minutos na cache do browser).
// Pedidos à base de dados e a outros sites passam diretamente.
// Bibliotecas e letras de outros sites (versões fixas, nunca mudam): primeiro a cópia guardada, para a app abrir sem rede.
const EXTERNOS = ["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (EXTERNOS.includes(url.host)) {
    e.respondWith(caches.open("central26-ext").then(async (c) => {
      const guardado = await c.match(e.request);
      if (guardado) return guardado;
      const r = await fetch(e.request);
      if (r.ok || r.type === "opaque") c.put(e.request, r.clone());
      return r;
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  const pedido = e.request.mode === "navigate" ? fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" }) : fetch(e.request, { cache: "no-cache" });
  e.respondWith(
    pedido
      .then((r) => { if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(e.request, copia)); } return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html"))),
  );
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { corpo: e.data ? e.data.text() : "" }; }
  const titulo = d.titulo || "Central 26";
  e.waitUntil(self.registration.showNotification(titulo, {
    body: d.corpo || "",
    icon: "img/icone-192.png",
    badge: "img/badge-96.png",
    tag: d.id ? "n" + d.id : undefined,
    data: { link: d.link || "#notificacoes" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const destino = new URL("./" + (e.notification.data?.link || ""), self.registration.scope).href;
  e.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const j of janelas) {
      if (j.url.startsWith(self.registration.scope)) { await j.focus(); j.navigate ? j.navigate(destino) : null; return; }
    }
    await self.clients.openWindow(destino);
  })());
});
