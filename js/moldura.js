// Central 26 — não deixa a Central abrir dentro de outro site (proteção contra «clickjacking»).
// O GitHub Pages não permite enviar os cabeçalhos frame-ancestors / X-Frame-Options; isto cobre o caso até haver
// um endereço próprio. Corre antes de tudo o resto (é o primeiro import da app).
if (window.top !== window.self) {
  document.documentElement.style.display = "none";
  try { window.top.location.replace(window.self.location.href); } catch { /* o outro site bloqueia: a página fica em branco */ }
  throw new Error("A Central não pode ser aberta dentro de outro site.");
}
