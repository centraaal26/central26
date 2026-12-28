// Central 26 — página pública dos bilhetes (bilhete.html#<token>).
// O token do link é o único acesso: vai no «#», por isso nunca chega ao servidor das páginas nem a outros sites.
// Só mostra o evento, o número da encomenda e os códigos; não há nomes nem contactos.
(function () {
  "use strict";
  var URL_SB = "https://rpnahccsdxhzraoerhvq.supabase.co";
  var CHAVE = "sb_publishable_yD67K8ThXl4-GKUqvnWpXQ_MNCYYxQn";
  var raiz = document.getElementById("bilhetes");
  var logo = '<img class="logo" src="img/twentysix-selo-branco.png" alt="TwentySix" width="480" height="299">';

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function quando(iso) {
    if (!iso) return "";
    var d = new Date(iso), tz = { timeZone: "Europe/Lisbon" };
    try {
      var dia = d.toLocaleDateString("pt-PT", Object.assign({ weekday: "long", day: "numeric", month: "long", year: "numeric" }, tz));
      var hora = d.toLocaleTimeString("pt-PT", Object.assign({ hour: "2-digit", minute: "2-digit" }, tz));
      var p = d.toLocaleDateString("pt-PT", Object.assign({ day: "numeric", month: "numeric", year: "numeric" }, tz)).split(/\D+/);
      var curta = p.length >= 3 ? Number(p[0]) + " " + ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"][Number(p[1]) - 1] + " " + p[2] : "";
      var sem = d.toLocaleDateString("pt-PT", Object.assign({ weekday: "long" }, tz)).replace(/-feira/, "");
      return { dia: dia.charAt(0).toUpperCase() + dia.slice(1), hora: hora, curta: curta, sem: sem };
    } catch (e) { return ""; }
  }
  // QR desenhado: módulos redondos e olhos arredondados (o mesmo desenho do email e do PDF); correção de erros Q
  function rr(x, y, w, h, r) {
    return "M" + (x + r) + " " + y + "h" + (w - 2 * r) + "a" + r + " " + r + " 0 0 1 " + r + " " + r + "v" + (h - 2 * r) + "a" + r + " " + r + " 0 0 1 " + (-r) + " " + r +
      "h" + (2 * r - w) + "a" + r + " " + r + " 0 0 1 " + (-r) + " " + (-r) + "v" + (2 * r - h) + "a" + r + " " + r + " 0 0 1 " + r + " " + (-r) + "z";
  }
  function qr(texto) {
    var q = qrcode(0, "Q");
    q.addData(texto, /^[0-9A-Z $%*+\-.\/:]+$/.test(texto) ? "Alphanumeric" : "Byte");
    q.make();
    var n = q.getModuleCount(), m = 1, d = "", olhos = [[0, 0], [n - 7, 0], [0, n - 7]];
    function emOlho(x, y) { for (var i = 0; i < 3; i++) if (x >= olhos[i][0] && x < olhos[i][0] + 7 && y >= olhos[i][1] && y < olhos[i][1] + 7) return true; return false; }
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.isDark(y, x) && !emOlho(x, y)) d += rr(x + m + 0.05, y + m + 0.05, 0.9, 0.9, 0.4);
    var o = "";
    for (var i = 0; i < 3; i++) { var ox = olhos[i][0] + m, oy = olhos[i][1] + m; o += rr(ox, oy, 7, 7, 2.1) + rr(ox + 1, oy + 1, 5, 5, 1.3) + rr(ox + 2, oy + 2, 3, 3, 0.85); }
    var t = n + 2 * m;
    return '<svg viewBox="0 0 ' + t + " " + t + '" role="img" aria-label="Código QR do bilhete"><path fill="#000" d="' + d + '"/><path fill="#000" fill-rule="evenodd" d="' + o + '"/></svg>';
  }
  function codigoVisivel(c) { var x = String(c || "").replace(/^C26-/, ""); return x.length === 8 ? x.slice(0, 4) + " " + x.slice(4) : x; }
  function mensagem(titulo, texto, repetir) {
    raiz.innerHTML = logo + '<div><p class="eyebrow">Bilhetes</p><h1>' + esc(titulo) + "</h1></div>" +
      '<div class="aviso">' + texto + "</div>" + (repetir ? '<div class="acoes"><button type="button" id="repetir">Tentar outra vez</button></div>' : "");
    var b = document.getElementById("repetir");
    if (b) b.addEventListener("click", carregar);
  }

  var atual = null, token = "";
  function linhaInfo(rot, val) { return val ? '<div class="info-l"><span>' + esc(rot) + "</span><b>" + val + "</b></div>" : ""; }
  function mostrar(d) {
    atual = d;
    var n = d.bilhetes.length, q = quando(d.inicio);
    if (/^#[0-9A-Fa-f]{6}$/.test(d.cor || "")) {
      // cor de destaque do evento e a cor do texto por cima dela (escuro em cores claras, como o branco)
      var r = parseInt(d.cor.slice(1, 3), 16), g = parseInt(d.cor.slice(3, 5), 16), bl = parseInt(d.cor.slice(5, 7), 16);
      document.documentElement.style.setProperty("--accent", d.cor);
      document.documentElement.style.setProperty("--accent-ink", 0.299 * r + 0.587 * g + 0.114 * bl > 160 ? "#0b0b0b" : "#ffffff");
    }
    var faltam = d.bilhetes.filter(function (b) { return !b.titular && b.estado !== "cancelado"; }).length;
    var img = d.imagem ? (/^https:\/\//.test(d.imagem) ? d.imagem : d.imagem.replace(/^\/+/, "")) : "";
    var cores = d.cores || {};
    var corFase = function (f) { var c = cores[f]; return /^#[0-9A-Fa-f]{6}$/.test(c || "") ? c : ""; };
    var mapa = /^https:\/\//.test(d.mapa || "") ? d.mapa : (d.morada || d.local) ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(d.morada || d.local) : "";
    var hh = function (x) { return String(x || "").replace(":", "H"); };
    // topo como o cartaz: imagem do evento e as linhas de data, hora e local em maiúsculas
    var h = (img ? '<img class="hero" src="' + esc(img) + '" alt="' + esc(d.evento) + '">' : '<h1>' + esc(d.evento) + "</h1>") +
      '<div class="cartaz">' + (q ? '<p class="c-data">' + esc(q.sem) + " · " + esc(q.curta) + "</p>" : "") +
      (q ? "<p>" + esc(d.inicio_texto || "Início") + " " + esc(hh(q.hora)) + "</p>" : "") + (d.detalhe ? "<p>" + esc(d.detalhe) + "</p>" : "") +
      (d.local ? '<p class="c-local">' + esc(d.local) + "</p>" : "") + (d.morada ? "<p>" + esc(d.morada) + "</p>" : "") +
      (mapa ? '<a class="mapa" href="' + esc(mapa) + '" target="_blank" rel="noopener noreferrer">Abrir no mapa</a>' : "") + "</div>" +
      (d.inquerito && d.estado !== "cancelado" ? inquerito(d) : "") +
      (d.estacionamento || d.contacto || d.origem === "site" ? '<div class="info">' + linhaInfo("Estacionamento", esc(d.estacionamento || "").replace(/\n/g, "<br>")) +
        linhaInfo("Contacto", esc(d.contacto || "")) + (d.origem === "site" ? linhaInfo("Encomenda", "n.º " + esc(d.numero)) : "") + "</div>" : "") +
      '<p class="eyebrow">' + (n === 1 ? "O seu bilhete" : "Os seus " + n + " bilhetes") + "</p>";
    if (d.estado === "cancelado") h += '<div class="aviso mau"><b>Esta encomenda foi cancelada.</b> Os bilhetes já não dão entrada.</div>';
    else if (faltam) h += '<div class="aviso destaque"><b>' + (faltam === 1 ? "Falta o nome de 1 bilhete." : "Faltam os nomes de " + faltam + " bilhetes.") + "</b> Cada bilhete é pessoal: escreva o nome de quem o vai usar. O nome é confirmado à entrada com um documento e não pode ser mudado depois.</div>";
    h += '<div class="bilhetes">' + d.bilhetes.map(function (b) {
      var classe = b.estado === "cancelado" ? " cancelado" : b.usado ? " usado" : "";
      var selo = b.estado === "cancelado" ? "Cancelado" : b.usado ? "Já utilizado" : "";
      var nome = b.titular ? '<div class="b-nome">' + esc(b.titular) + "</div>"
        : b.estado === "cancelado" ? "" : '<form class="b-form" data-n="' + b.n + '"><label for="nome-' + b.n + '">Nome de quem usa este bilhete</label>' +
          '<div class="b-linha"><input id="nome-' + b.n + '" name="nome" autocomplete="name" maxlength="80" placeholder="Nome e apelido" required><button type="submit">Guardar</button></div><p class="b-erro" role="alert"></p></form>';
      var cf = corFase(b.fase);
      return '<section class="bilhete' + classe + '" aria-label="Bilhete ' + b.n + " de " + b.de + '"' + (cf ? ' style="--fase:' + cf + '"' : "") + ">" +
        '<div class="b-topo"><span class="b-fase">' + esc(b.fase || "Bilhete") + '</span><span class="b-n">' + b.n + " / " + b.de + "</span></div>" +
        '<div class="b-tit">' + (b.titular ? '<span class="b-rot">Nome</span>' : "") + nome + "</div>" +
        '<div class="b-qr">' + qr(b.codigo) + (selo ? '<div class="b-selo"><span>' + selo + "</span></div>" : "") + "</div>" +
        '<div class="b-codl">Código</div><div class="b-cod">' + esc(codigoVisivel(b.codigo)) + "</div>" +
        (b.titular && b.estado !== "cancelado" && !b.usado ? '<div class="b-partilha"><button type="button" class="b-conf" data-n="' + b.n + '">Partilhar que vou</button>' +
          '<p class="b-conf-nota">Cria uma imagem «Confirmado» com o seu nome, para partilhar nas redes. A imagem não leva o código QR.</p></div>' : "") +
        '<img class="b-carimbo" src="img/twentysix-selo-branco.png" alt="" width="480" height="299"></section>';
    }).join("") + "</div>";
    if (d.colega && d.colega.codigo) h += '<div class="aviso colega"><p class="dicas-t">Venha com um colega</p>' +
      "<p>Com este código, o seu colega tem " + esc(d.colega.pct) + " % de desconto no bilhete. Por cada colega que o usar, ganha uma entrada extra no sorteio.</p>" +
      '<p class="colega-cod">' + esc(d.colega.codigo) + '</p><div class="acoes"><button type="button" id="copiar-colega">Copiar o código</button></div>' +
      (d.colega.colegas ? '<p class="pe">' + (d.colega.colegas === 1 ? "1 colega já usou o seu código." : d.colega.colegas + " colegas já usaram o seu código.") + "</p>" : "") + "</div>";
    h += '<div class="aviso dicas-bloco"><p class="dicas-t">Como entrar</p><ol class="dicas">' +
      "<li>Cada bilhete é pessoal e fica em nome de quem o vai usar.</li>" +
      "<li>Leve o documento de identificação: o nome é confirmado à entrada.</li>" +
      "<li>Mostre o código QR no telemóvel ou impresso. Cada código só dá uma entrada: não o partilhe nem publique.</li></ol></div>" +
      '<div class="acoes"><button type="button" id="imprimir">Imprimir ou guardar em PDF</button></div>' +
      '<p class="pe">O nome serve só para a entrada e é apagado 30 dias depois do evento. Guarde o email com este link: é por ele que volta a abrir os bilhetes.</p>' + logo;
    raiz.innerHTML = h;
    document.getElementById("imprimir").addEventListener("click", function () { window.print(); });
    Array.prototype.forEach.call(document.querySelectorAll(".b-form"), function (f) { f.addEventListener("submit", guardarNome); });
    Array.prototype.forEach.call(document.querySelectorAll(".b-conf"), function (bt) { bt.addEventListener("click", partilhar); });
    var cc = document.getElementById("copiar-colega");
    if (cc) cc.addEventListener("click", function () {
      var t = d.colega.codigo, feito = function () { cc.textContent = "Código copiado"; setTimeout(function () { cc.textContent = "Copiar o código"; }, 2500); };
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(feito, function () { window.prompt("Copie o código:", t); });
      else window.prompt("Copie o código:", t);
    });
    var fi = document.getElementById("inq"); if (fi) fi.addEventListener("submit", enviarInquerito);
    document.title = d.evento + " · Bilhetes";
  }

  function inquerito(d) {
    if (d.inquerito_feito) return '<div class="aviso destaque"><b>Obrigado pela sua resposta!</b> Vamos usá-la para que o próximo seja ainda melhor.</div>';
    var notas = ""; for (var i = 0; i <= 10; i++) notas += '<label class="nota"><input type="radio" name="nota" value="' + i + '" required><span>' + i + "</span></label>";
    return '<form class="inq" id="inq"><p class="dicas-t">O que achou?</p>' +
      '<fieldset><legend>De 0 a 10, recomendaria o ' + esc(d.evento) + " a um amigo?</legend><div class=\"notas\">" + notas + '</div><div class="notas-leg"><span>Nada provável</span><span>Muito provável</span></div></fieldset>' +
      '<label for="inq-g">O que gostou mais?</label><textarea id="inq-g" maxlength="1000" rows="3"></textarea>' +
      '<label for="inq-m">O que podemos melhorar?</label><textarea id="inq-m" maxlength="1000" rows="3"></textarea>' +
      '<p class="b-erro" role="alert"></p><button type="submit">Enviar resposta</button><p class="pe">As respostas são anónimas. Leva menos de um minuto.</p></form>';
  }
  function enviarInquerito(e) {
    e.preventDefault();
    var f = e.currentTarget, btn = f.querySelector("button[type=submit]"), err = f.querySelector(".b-erro");
    var nota = f.querySelector("input[name=nota]:checked");
    if (!nota) { err.textContent = "Escolha uma nota de 0 a 10."; return; }
    btn.disabled = true; btn.textContent = "A enviar…"; err.textContent = "";
    fetch(URL_SB + "/rest/v1/rpc/ev_inquerito_publico", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: CHAVE, Authorization: "Bearer " + CHAVE },
      body: JSON.stringify({ p_token: token, p_nota: Number(nota.value), p_gostou: f.querySelector("#inq-g").value, p_melhorar: f.querySelector("#inq-m").value }),
      referrerPolicy: "no-referrer",
    }).then(function (r) { return r.json(); }).then(function (r) {
      if (!r || r.erro) { err.textContent = (r && r.erro) || "Não foi possível enviar. Tente outra vez."; btn.disabled = false; btn.textContent = "Enviar resposta"; return; }
      atual.inquerito_feito = true; mostrar(atual);
    }).catch(function () { err.textContent = "Sem ligação. Tente outra vez."; btn.disabled = false; btn.textContent = "Enviar resposta"; });
  }

  function guardarNome(e) {
    e.preventDefault();
    var f = e.currentTarget, inp = f.querySelector("input"), btn = f.querySelector("button"), err = f.querySelector(".b-erro");
    var nome = inp.value.replace(/\s+/g, " ").trim();
    err.textContent = "";
    if (nome.length < 2 || !/[A-Za-zÀ-ÿ]/.test(nome)) { err.textContent = "Escreva o nome e o apelido da pessoa."; return; }
    if (f.dataset.confirmar !== nome) {
      f.dataset.confirmar = nome; btn.textContent = "Confirmar";
      err.textContent = "Confirme o nome «" + nome + "». Depois de guardado, não pode ser mudado.";
      return;
    }
    btn.disabled = true; btn.textContent = "A guardar…";
    fetch(URL_SB + "/rest/v1/rpc/ev_titular_publico", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: CHAVE, Authorization: "Bearer " + CHAVE },
      body: JSON.stringify({ p_token: token, p_n: Number(f.dataset.n), p_nome: nome }),
      referrerPolicy: "no-referrer",
    }).then(function (r) { return r.json(); }).then(function (r) {
      if (!r || r.erro) { err.textContent = (r && r.erro) || "Não foi possível guardar. Tente outra vez."; btn.disabled = false; btn.textContent = "Guardar"; delete f.dataset.confirmar; return; }
      atual.bilhetes.forEach(function (b) { if (String(b.n) === f.dataset.n) b.titular = r.titular; });
      mostrar(atual);
    }).catch(function () { err.textContent = "Sem ligação. Tente outra vez."; btn.disabled = false; btn.textContent = "Confirmar"; });
  }

  /* ---- v1.67 · imagem «Confirmado» para partilhar (story 1080×1920, sem o QR) ---- */
  function carregarImg(src) {
    return new Promise(function (ok) {
      if (!src) { ok(null); return; }
      var i = new Image(); i.crossOrigin = "anonymous";
      i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = src;
    });
  }
  function caber(ctx, txt, peso, max, larg) { // maior letra (até max) em que o texto cabe numa linha
    var s = max;
    for (; s > 36; s -= 4) { ctx.font = peso + " " + s + 'px "PT Sans Narrow", sans-serif'; if (ctx.measureText(txt).width <= larg) break; }
    return s;
  }
  function linhas(ctx, txt, larg) {
    var pal = String(txt).split(/\s+/), r = [], l = "";
    pal.forEach(function (p) { var t = l ? l + " " + p : p; if (ctx.measureText(t).width > larg && l) { r.push(l); l = p; } else l = t; });
    if (l) r.push(l);
    return r;
  }
  function espacado(ctx, txt, x, y, esp) { // texto com espaço entre letras (o canvas nem sempre o tem)
    if ("letterSpacing" in ctx) { ctx.letterSpacing = esp + "px"; ctx.fillText(txt, x, y); ctx.letterSpacing = "0px"; return ctx.measureText(txt).width + esp * txt.length; }
    var w = 0; for (var i = 0; i < txt.length; i++) { ctx.fillText(txt[i], x + w, y); w += ctx.measureText(txt[i]).width + esp; }
    return w;
  }
  function imagemConfirmado(d, b) {
    var W = 1080, H = 1920, M = 90;
    var cores = d.cores || {}, cor = /^#[0-9A-Fa-f]{6}$/.test(cores[b.fase] || "") ? cores[b.fase] : "#BA3A84";
    var cr = parseInt(cor.slice(1, 3), 16), cg = parseInt(cor.slice(3, 5), 16), cb = parseInt(cor.slice(5, 7), 16);
    var tintaFase = 0.299 * cr + 0.587 * cg + 0.114 * cb > 160 ? "#0A0A0A" : "#FFFFFF";
    var src = d.imagem ? (/^https:\/\//.test(d.imagem) ? d.imagem : d.imagem.replace(/^\/+/, "")) : "";
    var fontes = document.fonts ? Promise.all(['700 100px "PT Sans Narrow"', '400 40px "PT Sans"'].map(function (f) { return document.fonts.load(f); })).catch(function () {}) : Promise.resolve();
    return Promise.all([carregarImg(src), fontes]).then(function (r) {
      var img = r[0], cv = document.createElement("canvas"); cv.width = W; cv.height = H;
      var ctx = cv.getContext("2d");
      ctx.fillStyle = "#0A0A0A"; ctx.fillRect(0, 0, W, H);
      if (img) { // a imagem do evento em cima, a desvanecer para o fundo
        var ih = 1100, esc2 = Math.max(W / img.width, ih / img.height), dw = img.width * esc2, dh = img.height * esc2;
        ctx.drawImage(img, (W - dw) / 2, (ih - dh) * 0.35, dw, dh);
        var g = ctx.createLinearGradient(0, 740, 0, ih); g.addColorStop(0, "rgba(10,10,10,0)"); g.addColorStop(1, "rgba(10,10,10,1)");
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, ih + 2);
      } else {
        ctx.fillStyle = "#F2F2F2"; ctx.font = '700 ' + caber(ctx, d.evento.toUpperCase(), "700", 150, W - 2 * M) + 'px "PT Sans Narrow", sans-serif';
        ctx.textBaseline = "alphabetic"; ctx.fillText(d.evento.toUpperCase(), M, 760);
      }
      ctx.textBaseline = "top";
      var y = 1000;
      // fase e número
      var fase = String(b.fase || "Bilhete").toUpperCase();
      ctx.font = '700 30px "PT Sans Narrow", sans-serif';
      var wf = ctx.measureText(fase).width + 4 * fase.length + 44;
      ctx.fillStyle = cor; ctx.fillRect(M, y, wf, 54);
      ctx.fillStyle = tintaFase; espacado(ctx, fase, M + 22, y + 11, 4);
      ctx.fillStyle = "#BDBDBD"; espacado(ctx, "BILHETE Nº " + String(b.n).padStart(2, "0") + " / " + b.de, M + wf + 20, y + 11, 4);
      y += 90;
      ctx.fillStyle = "#FFFFFF"; ctx.font = '700 ' + caber(ctx, "CONFIRMADO", "700", 176, W - 2 * M) + 'px "PT Sans Narrow", sans-serif';
      ctx.fillText("CONFIRMADO", M - 4, y); y += 172;
      // nome (até 2 linhas)
      var nome = String(b.titular || "").toUpperCase(), sn = caber(ctx, nome, "700", 84, W - 2 * M);
      ctx.font = '700 ' + Math.max(sn, 60) + 'px "PT Sans Narrow", sans-serif';
      linhas(ctx, nome, W - 2 * M).slice(0, 2).forEach(function (l) { ctx.fillText(l, M, y); y += Math.max(sn, 60) * 1.05; });
      y += 46;
      // picotado do bilhete
      ctx.strokeStyle = "#3A3A3A"; ctx.lineWidth = 3; ctx.setLineDash([12, 10]);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = cor; [0, W].forEach(function (x) { ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.fill(); });
      y += 48;
      // data, portas e local
      var q = quando(d.inicio) || {};
      var col = function (x, rot, val) { ctx.fillStyle = "#9A9A9A"; ctx.font = '400 24px "PT Sans", sans-serif'; espacado(ctx, rot, x, y, 3);
        ctx.fillStyle = "#FFFFFF"; ctx.font = '700 46px "PT Sans Narrow", sans-serif'; ctx.fillText(val, x, y + 36); };
      if (q.curta) col(M, "DATA", q.curta);
      if (q.hora) col(M + 470, String(d.inicio_texto || "Início").toUpperCase(), q.hora.replace(":", "H"));
      y += 120;
      if (d.local) {
        ctx.fillStyle = "#9A9A9A"; ctx.font = '400 24px "PT Sans", sans-serif'; espacado(ctx, "LOCAL", M, y, 3); y += 36;
        ctx.fillStyle = "#FFFFFF"; ctx.font = '700 42px "PT Sans Narrow", sans-serif';
        linhas(ctx, String(d.local).toUpperCase(), W - 2 * M).slice(0, 3).forEach(function (l) { ctx.fillText(l, M, y); y += 48; });
      }
      ctx.fillStyle = "#FFFFFF"; ctx.font = '700 34px "PT Sans Narrow", sans-serif';
      espacado(ctx, "@TWENTYSIX.PT", M, H - 150, 3);
      return new Promise(function (ok) { cv.toBlob(function (bl) { ok(bl); }, "image/png"); });
    });
  }
  function partilhar(e) {
    var bt = e.currentTarget, b = (atual.bilhetes || []).filter(function (x) { return String(x.n) === bt.dataset.n; })[0];
    if (!b) return;
    var rot = bt.textContent; bt.disabled = true; bt.textContent = "A preparar a imagem…";
    imagemConfirmado(atual, b).then(function (bl) {
      if (!bl) throw new Error("sem imagem");
      var nomeF = "confirmado-" + String(atual.evento || "evento").toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + b.n + ".png";
      var f = null; try { f = new File([bl], nomeF, { type: "image/png" }); } catch (x) { f = null; }
      if (f && navigator.canShare && navigator.canShare({ files: [f] })) {
        return navigator.share({ files: [f], title: atual.evento + " · Confirmado" }).catch(function () {});
      }
      var u = URL.createObjectURL(bl), a = document.createElement("a"); a.href = u; a.download = nomeF;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    }).catch(function () { alert("Não foi possível criar a imagem neste aparelho."); })
      .then(function () { bt.disabled = false; bt.textContent = rot; });
  }

  function carregar() {
    token = decodeURIComponent((location.hash || "").replace(/^#/, "")).trim();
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
