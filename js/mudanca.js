// Central 26 — mudança para o endereço próprio.
// Quando NOVO_ENDERECO estiver preenchido (config.js), a cópia no endereço antigo passa a abrir o novo, mas só
// depois de enviar as alterações feitas sem rede: essa fila fica guardada neste endereço e não passa para o outro.
// Vazio, não faz nada.
import { NOVO_ENDERECO } from "./config.js";
import { aoEvento } from "./offline.js";

function porEnviar() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k?.startsWith("central26-fila-")) continue;
      const v = JSON.parse(localStorage.getItem(k) || "[]");
      if (Array.isArray(v) && v.length) return v.length;
    }
  } catch { /* sem armazenamento: nada guardado */ }
  return 0;
}

function aviso(host, n) {
  let el = document.getElementById("mudanca-aviso");
  if (!el) { el = document.createElement("div"); el.id = "mudanca-aviso"; el.className = "mudanca-aviso"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.textContent = "A Central mudou-se para " + host + ". Tens " + n + (n === 1 ? " alteração feita" : " alterações feitas") +
    " sem rede por enviar: assim que seguirem, abrimos o novo endereço. Se não seguirem, entra com a tua conta e liga-te à rede.";
}

export function verificarMudanca() {
  if (!NOVO_ENDERECO) return;
  let destino; try { destino = new URL(NOVO_ENDERECO); } catch { return; }
  if (location.origin === destino.origin) return;
  const ir = () => {
    const n = porEnviar();
    if (n) { aviso(destino.host, n); return; }
    location.replace(destino.origin + destino.pathname.replace(/\/?$/, "/") + location.hash);
  };
  ir();
  aoEvento("sincronizado", ir);
  aoEvento("rede", ir);
}
