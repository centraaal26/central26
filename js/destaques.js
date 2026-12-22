// Central 26 — Destaques da página inicial: imagens com título, texto e link, publicados pela direção para toda a equipa.
import { eGestor, ymd } from "./dados.js";

export function criarDestaques(ctx) {
  const { S, api, esc, I, toast, falha, agendarRender, renderPainel, abrir, fechar, $ } = ctx;
  const D = (S.dst = { estado: "por-carregar", lista: [], urls: {}, aGuardar: false, erro: "" });

  async function carregar() {
    if (D.estado === "a-carregar") return;
    D.estado = "a-carregar";
    try {
      if (!api.dst) throw new Error("A app foi atualizada a meio. Recarrega a página.");
      D.lista = await api.dst.listar();
      const caminhos = D.lista.map((d) => d.imagem).filter(Boolean);
      D.urls = caminhos.length ? await api.dst.urls(caminhos) : {};
      D.estado = "pronto";
    } catch (e) { D.estado = /ini_destaques|PGRST20|does not exist|Could not find/i.test(String(e?.message)) ? "falta-script" : "erro"; D.erro = e.message; }
    agendarRender();
  }

  const visiveis = () => D.lista.filter((d) => d.ativo && (!d.ate || d.ate >= ymd(new Date())));

  function cartao(d) {
    const url = d.imagem ? D.urls[d.imagem] : null, ext = d.link && /^https:/.test(d.link);
    return '<article class="dst-cartao">' +
      (url ? '<div class="dst-img"><img src="' + esc(url) + '" alt="' + esc(d.titulo) + '" loading="lazy"></div>' : "") +
      '<div class="dst-corpo"><h3>' + esc(d.titulo) + "</h3>" + (d.texto ? "<p>" + esc(d.texto) + "</p>" : "") +
      '<div class="dst-pe">' + (d.link ? '<a class="btn sec" href="' + esc(d.link) + '"' + (ext ? ' target="_blank" rel="noopener"' : "") + ">Abrir" + (ext ? I.out : I.seta) + "</a>" : "<span></span>") +
      (eGestor(S.eu) ? '<button class="ib perigo" data-acao="dst-tirar" data-id="' + esc(d.id) + '">' + I.lixo + "Tirar</button>" : "") + "</div></div></article>";
  }

  function blocoInicio() {
    if (D.estado === "por-carregar") carregar();
    if (D.estado === "falta-script") return eGestor(S.eu) ? '<div class="aviso">Os destaques precisam do script <b>supabase/66-destaques-secoes.sql</b> no Supabase.</div>' : "";
    if (D.estado !== "pronto") return "";
    const l = visiveis(), g = eGestor(S.eu);
    if (!l.length && !g) return "";
    let h = '<section class="dst-sec" aria-label="Destaques"><h2>Destaques' + (l.length ? ' <span class="n">' + l.length + "</span>" : "") +
      (g ? '<button class="btn sec" style="margin-left:auto" data-acao="dst-novo">' + I.plus + "Adicionar destaque</button>" : "") + "</h2>";
    if (!l.length) return h + '<p class="muted dst-vazio">Põe aqui uma imagem para toda a equipa ver na página inicial: um cartaz, um quadro, uma novidade.</p></section>';
    return h + '<div class="dst-grelha">' + l.map(cartao).join("") + "</div></section>";
  }

  function painel(a) {
    const top = '<div class="p-topo"><span class="migalha"><i></i>Destaques</span><button class="ib" data-acao="fechar" aria-label="Fechar">' + I.x + "</button></div>";
    const c = top + '<h2 style="margin:0">Adicionar destaque</h2><p class="muted" style="margin:0">Aparece na página inicial de toda a equipa, incluindo os barbeiros.</p>' +
      '<form class="form" id="form-dst" novalidate>' +
      '<div class="campo"><label for="ds-img">Imagem (JPG ou PNG)</label><input id="ds-img" type="file" accept="image/jpeg,image/png,image/webp"></div>' +
      '<div class="campo"><label for="ds-titulo">Título</label><input id="ds-titulo" required maxlength="120" autocomplete="off" placeholder="Ex.: The Real Cut · 25 de janeiro"></div>' +
      '<div class="campo"><label for="ds-texto">Texto (opcional)</label><textarea id="ds-texto" maxlength="600" placeholder="Uma ou duas frases"></textarea></div>' +
      '<div class="campos-2"><div class="campo"><label for="ds-link">Link (opcional)</label><input id="ds-link" inputmode="url" autocomplete="off" placeholder="https://… ou #secao-the-real-cut"></div>' +
      '<div class="campo"><label for="ds-ate">Mostrar até (opcional)</label><input id="ds-ate" type="date"></div></div>' +
      (a.erro ? '<div class="aviso">' + esc(a.erro) + "</div>" : "") +
      '<div class="acts"><button class="btn pri" type="submit"' + (a.aGuardar ? " disabled" : "") + ">" + (a.aGuardar ? "A publicar…" : "Publicar") + '</button><button class="btn sec" type="button" data-acao="fechar">Cancelar</button></div></form>';
    return '<div class="veu" data-acao="fechar"></div><aside class="painel" role="dialog" aria-label="Adicionar destaque" data-marca="grupo"><div class="p-scroll">' + c + "</div></aside>";
  }

  // Reduz a imagem para no máximo 1600 px de lado e grava em JPEG (mantém a proporção)
  async function reduzir(ficheiro) {
    if (!/^image\//.test(ficheiro.type)) throw new Error("Escolhe uma imagem (JPG ou PNG).");
    if (ficheiro.size > 20 * 1024 * 1024) throw new Error("A imagem é demasiado grande (máximo 20 MB).");
    const url = URL.createObjectURL(ficheiro);
    try {
      const img = await new Promise((ok, f) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => f(new Error("Não foi possível abrir esta imagem. Experimenta outra (JPG ou PNG).")); i.src = url; });
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((ok, f) => c.toBlob((b) => (b ? ok(b) : f(new Error("Não foi possível preparar a imagem."))), "image/jpeg", 0.85));
    } finally { URL.revokeObjectURL(url); }
  }

  async function submeter(f) {
    if (f.id !== "form-dst") return false;
    const titulo = $("#ds-titulo").value.trim(), link = $("#ds-link").value.trim(), ficheiro = $("#ds-img").files?.[0];
    const erro = (m) => { S.aberto.erro = m; S.aberto.aGuardar = false; renderPainel(true); };
    if (!titulo) return erro("Escreve um título."), true;
    if (link && !/^(https:\/\/|#)/.test(link)) return erro("O link tem de começar por https:// (ou # para uma página da Central)."), true;
    if (!ficheiro && !$("#ds-texto").value.trim()) return erro("Junta uma imagem ou escreve um texto."), true;
    S.aberto.aGuardar = true; S.aberto.erro = ""; renderPainel(true);
    try {
      const blob = ficheiro ? await reduzir(ficheiro) : null;
      await api.dst.criar({ titulo, texto: $("#ds-texto").value.trim(), link: link || null, ate: $("#ds-ate").value || null }, blob);
      fechar(); toast("Destaque publicado"); D.estado = "por-carregar"; carregar();
    } catch (e) { erro(e.message || "Não foi possível publicar."); }
    return true;
  }

  function clique(acao, el) {
    if (acao === "dst-novo") { abrir({ tipo: "dst-novo" }); return true; }
    if (acao === "dst-tirar") {
      const d = D.lista.find((x) => x.id === el.dataset.id); if (!d) return true;
      const antes = D.lista; D.lista = D.lista.filter((x) => x.id !== d.id); agendarRender();
      api.dst.apagar(d).then(() => toast("Destaque retirado")).catch((e) => { D.lista = antes; agendarRender(); falha(e); });
      return true;
    }
    return false;
  }

  function reiniciar() { Object.assign(D, { estado: "por-carregar", lista: [], urls: {}, aGuardar: false, erro: "" }); }

  return { blocoInicio, painel, submeter, clique, carregar, reiniciar, estado: () => D.estado };
}
