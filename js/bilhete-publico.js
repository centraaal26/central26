// Central 26 — página pública dos bilhetes (bilhete.html#<token>).
// O token do link é o único acesso: vai no «#», por isso nunca chega ao servidor das páginas nem a outros sites.
// Só mostra o evento, o número da encomenda e os códigos; não há nomes nem contactos.
(function () {
  "use strict";
  var URL_SB = "https://rpnahccsdxhzraoerhvq.supabase.co";
  var CHAVE = "sb_publishable_yD67K8ThXl4-GKUqvnWpXQ_MNCYYxQn";
  var raiz = document.getElementById("bilhetes");
  var logo = '<img class="logo" src="img/logo-twentysix.webp" alt="TwentySix" width="231" height="110">';

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function quando(iso) {
    if (!iso) return "";
    var d = new Date(iso), tz = { timeZone: "Europe/Lisbon" };
    try {
      var dia = d.toLocaleDateString("pt-PT", Object.assign({ weekday: "long", day: "numeric", month: "long", year: "numeric" }, tz));
      var hora = d.toLocaleTimeString("pt-PT", Object.assign({ hour: "2-digit", minute: "2-digit" }, tz));
      return { dia: dia.charAt(0).toUpperCase() + dia.slice(1), hora: hora };
    } catch (e) { return ""; }
  }
  function qr(texto) {
    var q = qrcode(0, "M");
    q.addData(texto);
    q.make();
    return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true, alt: "Código QR do bilhete" });
  }
  function mensagem(titulo, texto, repetir) {
    raiz.innerHTML = logo + '<div><p class="eyebrow">Bilhetes</p><h1>' + esc(titulo) + "</h1></div>" +
      '<div class="aviso">' + texto + "</div>" + (repetir ? '<div class="acoes"><button type="button" id="repetir">Tentar outra vez</button></div>' : "");
    var b = document.getElementById("repetir");
    if (b) b.addEventListener("click", carregar);
  }

  function mostrar(d) {
    var n = d.bilhetes.length, q = quando(d.inicio);
    var h = logo + '<div><p class="eyebrow">' + (n === 1 ? "O seu bilhete" : "Os seus " + n + " bilhetes") + "</p>" +
      "<h1>" + esc(d.evento) + "</h1>" +
      '<div class="meta">' + (q ? "<span><b>" + esc(q.dia) + "</b></span><span><b>" + esc(d.inicio_texto || "Início") + " às " + esc(q.hora) + "</b></span>" : "") + (d.local ? "<span>" + esc(d.local) + "</span>" : "") +
      "<span>Encomenda n.º " + esc(d.numero) + "</span></div></div>";
    if (d.estado === "cancelado") h += '<div class="aviso mau"><b>Esta encomenda foi cancelada.</b> Os bilhetes já não dão entrada.</div>';
    h += '<div class="bilhetes">' + d.bilhetes.map(function (b) {
      var classe = b.estado === "cancelado" ? " cancelado" : b.usado ? " usado" : "";
      var selo = b.estado === "cancelado" ? "Cancelado" : b.usado ? "Já utilizado" : "";
      return '<section class="bilhete' + classe + '" aria-label="Bilhete ' + b.n + " de " + b.de + '">' +
        '<div class="b-topo"><span class="b-fase">' + esc(b.fase || "Bilhete") + '</span><span class="b-n">Bilhete ' + b.n + " de " + b.de + "</span></div>" +
        '<div class="b-corte"></div>' +
        '<div class="b-qr">' + qr(b.codigo) + (selo ? '<div class="b-selo"><span>' + selo + "</span></div>" : "") + "</div>" +
        '<div class="b-cod">' + esc(b.codigo) + "</div></section>";
    }).join("") + "</div>";
    h += '<div class="aviso dicas-bloco"><ul class="dicas">' +
      "<li>Mostre o código QR à entrada, no telemóvel ou impresso.</li>" +
      "<li>Aumente o brilho do ecrã para a leitura ser mais rápida.</li>" +
      "<li>Cada código só dá uma entrada: não o partilhe nem publique.</li>" +
      (n > 1 ? "<li>Cada pessoa precisa do seu próprio código.</li>" : "") + "</ul></div>" +
      '<div class="acoes"><button type="button" id="imprimir">Imprimir ou guardar em PDF</button></div>' +
      '<p class="pe">Guarde o email com este link: é por ele que volta a abrir os bilhetes.</p>';
    raiz.innerHTML = h;
    document.getElementById("imprimir").addEventListener("click", function () { window.print(); });
    document.title = d.evento + " · Bilhetes";
  }

  function carregar() {
    var token = decodeURIComponent((location.hash || "").replace(/^#/, "")).trim();
    if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) {
      mensagem("Link incompleto", "Este link não tem o código dos bilhetes. Abra-o outra vez a partir do email da encomenda, sem cortar nenhuma parte.");
      return;
    }
    raiz.innerHTML = logo + '<p class="carregar">A carregar os bilhetes…</p>';
    fetch(URL_SB + "/rest/v1/rpc/ev_bilhete_publico", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: CHAVE, Authorization: "Bearer " + CHAVE },
      body: JSON.stringify({ p_token: token }),
      referrerPolicy: "no-referrer",
    }).then(function (r) {
      if (!r.ok) throw new Error("http " + r.status);
      return r.json();
    }).then(function (d) {
      if (!d || !d.bilhetes || !d.bilhetes.length) {
        mensagem("Bilhetes não encontrados", "Não encontrámos bilhetes com este link. Confirme que abriu o link completo do email da encomenda. Se o problema continuar, responda a esse email.");
        return;
      }
      mostrar(d);
    }).catch(function () {
      mensagem("Sem ligação", "Não foi possível carregar os bilhetes. Confirme a ligação à internet e tente outra vez.", true);
    });
  }

  window.addEventListener("hashchange", carregar);
  carregar();
})();
