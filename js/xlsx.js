// Central 26 — leitura e escrita de ficheiros Excel (SheetJS), carregado só quando é preciso.
// Versão 0.20.3 guardada na própria Central (vendor/): a 0.18.5 do jsDelivr tinha vulnerabilidades conhecidas (CVE-2023-30533 e CVE-2024-22363).
let sheetjs = null;
export function carregarXlsx() {
  if (sheetjs) return sheetjs;
  sheetjs = new Promise((ok, falha) => {
    const s = document.createElement("script"); s.src = "vendor/xlsx-0.20.3.full.min.js";
    s.onload = () => ok(window.XLSX); s.onerror = () => { sheetjs = null; falha(new Error("Não foi possível carregar o leitor de Excel. Verifica a ligação à Internet.")); };
    document.head.appendChild(s);
  });
  return sheetjs;
}
