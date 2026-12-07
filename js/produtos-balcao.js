// Central 26 — o que é um produto vendido ao balcão numa leitura de caixa (e não um serviço).
// Usado em «Os meus números» (barbeiros.js) e no painel do mês (regras.js).
export const RE_PRODUTO = /\b(CLAY|MIST|SPARK|FOG|BLAZE|DUST|RIVER|SALT|BOOSTER|BALM|BALSAMO|BÁLSAMO|OIL|OLEO|ÓLEO|SHAMPOO|CHAMPO|CHAMPÔ|HACK|UNITY|XSCALP|POMADA|CERA|LACA|TONIC|TÓNICO|TONICO|AFTER ?SHAVE|PRE ?SHAVE|SHAVE CREAM|PRODUTO|PRODUTOS|REVENDA)\b/;
export const eProduto = (e) => (e?.tipo ? e.tipo === "produto" : RE_PRODUTO.test(String(e?.servico || "").toUpperCase()));
