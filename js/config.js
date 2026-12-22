// Ligação ao Supabase do projeto Central 26.
// A chave "publishable" é pública por natureza: os dados estão protegidos pelas regras da base de dados.
// NUNCA colocar aqui a chave "secret" / "service_role".
export const SUPABASE_URL = "https://rpnahccsdxhzraoerhvq.supabase.co";
export const SUPABASE_CHAVE = "sb_publishable_yD67K8ThXl4-GKUqvnWpXQ_MNCYYxQn";
export const VERSAO = "1.62.0";
// Endereço próprio da Central (ex.: "https://central.exemplo.pt/"). Vazio = continua aqui. Ver README, «Mudança de endereço».
export const NOVO_ENDERECO = "";
// página pública dos bilhetes (ex.: "https://twentysix.pt/bilhetes/"); vazio = a página bilhete.html da própria Central
export const PAGINA_BILHETES = "https://twentysix.pt/bilhetes/";
// Sentry (registo de erros). O DSN é público por natureza: vai no código do navegador e só permite enviar erros.
// Vazio = desligado. Ver README, «Registo de erros (Sentry)».
export const SENTRY_DSN = "https://ffa50adc959bff0779d22873c1a42d6e@o4512617190326272.ingest.de.sentry.io/4512617379856464";
