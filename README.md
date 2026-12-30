# Central 26

Espaço de trabalho interno do Grupo TwentySix: tarefas por marca e por período, equipa com cargos e hierarquia, registo de quem fez o quê e notificações no telemóvel.

- **App:** https://centraaal26.github.io/central26/
- **Demonstração** (dados fictícios, ficam só no aparelho): https://centraaal26.github.io/central26/?demo

## O que já faz (fase 1)

- **Entrada com email e palavra-passe.** As contas são criadas pela administração na página Equipa. A pessoa recebe uma palavra-passe temporária e escolhe a sua no primeiro acesso.
- **Equipa:** departamentos, cargos e papéis.
  - **CEO:** vê e faz tudo.
  - **Administração:** gere a equipa e vê tudo.
  - **Chefe de departamento:** dá tarefas e vê o trabalho do seu departamento.
  - **Colaborador:** vê as suas tarefas e as tarefas sem responsável do seu departamento.
- **Tarefas por marca:** TwentySix, Barbearia 26 de Junho, 26 Academy, 26 Tech, Grooms e Grupo 26 (interno).
  - Separadores Diárias, Semanais, Mensais, Anuais e Pontuais. As tarefas repetidas voltam sozinhas a «Por fazer».
  - Vistas Lista e Quadro, responsável, prazo, prioridade, checklist e notas.
- **Quem fez o quê:** tarefas concluídas por pessoa (hoje, semana, mês), tarefas em atraso e registo de todas as ações.
- **Eliminar, anular e selecionar várias:** menu ⋯ em cada tarefa, botão «Anular» durante 7 segundos depois de eliminar, e modo «Selecionar» para concluir, atribuir ou eliminar várias tarefas de uma vez.
- **Notificações:** dentro da app e no telemóvel, quando alguém te atribui uma tarefa ou quando concluem uma tarefa que criaste.
- **Comercial (CRM):** clientes do Multixop e barbearias das bases de leads.
  - Ficha editável: aniversário, contactos, morada, distrito, responsável e notas.
  - Registo de contactos, que pode criar uma tarefa com o próximo passo.
  - Funil de vendas.
  - Análise: vendas por mês e por linha de negócio, mais e menos vendidos, ofertas, devoluções, clientes a contactar, aniversários e clientes e leads por distrito.
  - Mapa: clientes, clientes ativos, leads e vendas por distrito, concelho e freguesia (limites oficiais CAOP 2025). Toca num distrito para ver os concelhos e num concelho para ver as freguesias e cada cliente no mapa. O botão «Localizar moradas» procura as moradas no mapa e preenche a freguesia.
  - Importação do SAF-T do Multixop. Só a administração, o CEO e o departamento Comercial veem o CRM.
- **Mensagens:** canal Geral, um canal por departamento (o departamento e a direção), conversas diretas, grupos com nome e mensagens de voz.
  - Menções com @nome, que avisam a pessoa mencionada.
  - Editar e apagar as próprias mensagens, com «Anular».
  - Contagem das mensagens por ler. Uma conversa direta gera um só aviso até ser lida.
  - Ninguém lê conversas diretas dos outros, nem a administração.
- **Agenda do CEO:** vista do mês e dos próximos eventos, com as tuas tarefas com prazo.
  - Só o CEO e quem tiver a permissão «Pode gerir a agenda do CEO» criam e mudam eventos.
  - Cada evento pode ter participantes (veem-no e recebem convite e lembrete) ou ser visível para toda a equipa.
  - O CEO é avisado quando outra pessoa lhe marca, muda ou cancela algo.
- **Logística:** encomendas, entregas de máquinas, recolhas e reposições das barbearias.
  - O Comercial e a direção enviam a encomenda com os artigos, a morada, o número da fatura e o ficheiro da fatura (PDF ou fotografia). A Logística recebe um aviso.
  - A Logística marca os artigos à medida que os prepara e muda o estado: Nova, Em preparação, Pronta, Em rota, Entregue. Quem pediu é avisado quando fica pronta e quando é entregue.
  - O Comercial só altera ou elimina as suas encomendas enquanto estão «Nova». Depois disso, só a pode cancelar.
  - O Comercial também faz entregas: vê e planeia rotas, junta encomendas prontas e marca-as como entregues. Preparar os artigos continua a ser da Logística.
  - Rotas: escolhes as encomendas e os locais (barbearias, armazém, outras moradas) e a app põe as paragens pela ordem mais curta, com mapa, quilómetros e tempo. Abre a navegação no Google Maps (todas as paragens) ou no Waze (uma a uma). Ao marcar uma paragem como feita, a encomenda passa a «Entregue».
  - Locais fixos: sede, 26 Tech, Avenida da República e as barbearias. Falta preencher a morada das barbearias em Logística → Locais.
- **Auditoria dos sites (Tecnológico):** registo dos problemas encontrados nas auditorias, com marca, prioridade (P0 a P3), responsável, estado e semana do plano.
  - Estados: Novo, Confirmado, Em correção, A aguardar informação, Resolvido, Validado e Aceite pela administração.
  - Quem tem um item atribuído recebe um aviso, vê o item e avança o estado até «Resolvido». O Tecnológico é avisado para validar.
  - Nada fecha sem evidência: validar exige descrever a verificação feita. Só a administração aceita um risco, com o motivo registado.
  - Plano semanal com o progresso de cada semana e aviso quando um P0 passa da semana prevista.
  - Importação e exportação da folha de acompanhamento em Excel. Os achados de segurança ficam só na base de dados, nunca no GitHub.
- **Fornecedores (Operacional):** lista de fornecedores com categoria, estado, marcas que servem, contactos, condições e avaliação.
  - Registo de cada contacto (chamada, email, reunião, visita) e data para voltar a contactar, que aparece no início.
  - Pedidos de orçamento: juntas os fornecedores, registas as propostas (preço, prazo de entrega, condições, validade) e comparas lado a lado. A app assinala a mais barata e o texto do pedido já vem escrito para enviar por email.
  - Só a direção e o Operacional veem os fornecedores.
- **Financeiro (só a direção):** faturação das barbearias e custos de cada mês, a partir das folhas mensais da Ondina & Maia.
- **Marketing (Marketing e direção):** calendário de publicações por marca, ideias, texto das publicações e documentos (guiões, datas importantes). Importa o calendário do Notion.
- **Stocks TwentySix (direção, Logística e Comercial):** produtos por categoria, retirar e dar entrada, mínimos com lembretes no telemóvel até ser reposto, histórico e importação de Excel.
- **Prospeção de barbearias (direção e Comercial):** base de prospeção importada do Excel (estado, prioridade, zonas e plano de rua, guiões), pesquisa automática de barbearias novas todas as semanas, balanço semanal, e um agente que prepara a primeira abordagem a cada barbearia (mensagem para o contacto principal e questões a definir). Quem aprova revê, decide e envia: o email sai da app; o WhatsApp e o Instagram abrem com a mensagem pronta. Cada envio fica registado no CRM, com o seguimento da visita com amostras. Se a barbearia não responder, a Central prepara os seguimentos dos guiões (também por aprovar).
- **Seguros e viaturas (direção, Administrativo e Logística):** datas dos seguros, das revisões, das inspeções e do IUC de cada viatura, com avisos no telemóvel antes de cada data e até alguém a marcar como tratada; ao renovar, a data seguinte fica logo criada.
- **Pesquisa global:** Ctrl/⌘ + K (ou o botão «Procurar…») procura em tarefas, pessoas, clientes, encomendas, produtos, fornecedores, publicações, auditoria, agenda e conversas.
- **Assistente (IA):** cada pessoa pede ajuda para escrever (descrições, legendas, emails, resumos) ou pergunta sobre o seu trabalho; o assistente consulta os dados da Central com as permissões dessa pessoa.
- **Cópia de segurança (direção):** todos os dados num ficheiro .json (para recuperar) ou em Excel (para consultar).
  - Resumo do ano com o estado de cada mês (importado, em falta, custos copiados de outro mês), médias e gráfico de faturação e custos.
  - Barbearias: faturação, pagamentos aos barbeiros, custos fixos e resultado de cada espaço, e a evolução mês a mês.
  - Despesas partilhadas, impostos, Hairshopping, Tech e Formação por rubrica e por mês, agrupadas por categoria (editável), com os valores fora do normal destacados.
  - A folha RH (vencimentos de cada pessoa) não é lida: só entra o total pago aos barbeiros de cada espaço.
- **Modelos sugeridos:** rotinas de cada marca e rotinas da Logística.
- **Fiabilidade:** funciona sem rede (os dados ficam no aparelho e as alterações seguem quando a rede volta), avisa quando outra pessoa mudou o mesmo campo, reciclagem de 30 dias, histórico e comentários em cada ficha, pesquisa nas mensagens e notas, horas de sossego e resumo diário dos avisos, e cópia de segurança automática semanal.
- **Segurança:** as permissões são aplicadas na própria base de dados, não só no ecrã. O site tem uma política de segurança de conteúdo (só carrega código e dados dos serviços que usa) e o agente de prospeção só lê sites públicos e não copia links nem contactos estranhos das páginas para as mensagens.

## Instalação (uma única vez)

### 1. Base de dados
1. Supabase → **SQL Editor** → **New query**.
2. Cola o conteúdo de `supabase/schema.sql` e carrega em **Run**. Deve terminar com «Success».

### 2. Fechar os registos públicos
Supabase → **Authentication** → **Sign In / Providers**: desliga **Allow new users to sign up**. As contas passam a ser criadas só pela administração.

### 3. Gestão da equipa
SQL Editor → **New query** → cola o conteúdo de `supabase/02-equipa.sql` → **Run**. É isto que permite criar empregados, repor palavras-passe e desativar contas a partir da app.

### 3b. Notificações no telemóvel (opcional)
Só é preciso para os avisos chegarem ao telemóvel; dentro da app funcionam sem isto. Enquanto esta função não estiver instalada, o botão «Ativar neste aparelho» avisa que falta este passo. Instala esta função:

1. Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Dá-lhe o nome exato da tabela abaixo, cola o código do ficheiro indicado e carrega em **Deploy**.
3. Na página da função, desliga **Verify JWT** (ou «Enforce JWT verification»). A função valida a sessão no próprio código.

| Nome (tem de ser exatamente este) | Ficheiro |
|---|---|
| `enviar-push` | `supabase/functions/enviar-push/index.ts` |
| `assistente` (passo 3n, opcional) | `supabase/functions/assistente/index.ts` |
| `prospecao` (passo 3p) | `supabase/functions/prospecao/index.ts` |
| `copia-seguranca` (passo 3q) | `supabase/functions/copia-seguranca/index.ts` |

O editor do Supabase sugere um nome automático (por exemplo «hyper-function»). Apaga-o e escreve `enviar-push` antes de carregar em **Deploy**.

O editor abre já com um código de exemplo («Hello …»): apaga-o todo antes de colar o nosso. Se a função já existir com esse exemplo, abre-a, separador **Code**, substitui todo o conteúdo pelo do ficheiro e carrega em **Deploy** outra vez. Sempre que este ficheiro mudar no GitHub, repete este passo.

### 3c. CRM comercial
1. SQL Editor → **New query** → cola o conteúdo de `supabase/03-crm.sql` → **Run**.
2. Na app: **Comercial** → **Importar** → escolhe o ficheiro `central26-dados-iniciais.json` (enviado à parte, **nunca** o carregues para o GitHub) → **Importar agora**.
3. Todos os meses, exporta o SAF-T no Multixop e importa-o da mesma forma. O que foi preenchido no CRM não é apagado.

### 3d. Mensagens e agenda
1. SQL Editor → **New query** → cola o conteúdo de `supabase/04-chat-agenda.sql` → **Run**.
2. Se aparecer o aviso «pg_cron indisponível», vai a **Database → Extensions**, ativa **pg_cron** e corre o script outra vez. É o que envia os lembretes da agenda.
3. Na app: **Equipa** → **Samuel Maia** → marca «Pode gerir a agenda do CEO» → **Guardar alterações**.

### 3e. Logística
1. SQL Editor → **New query** → cola o conteúdo de `supabase/05-logistica.sql` → **Run**.
2. O script cria também o espaço privado «faturas» no Storage (até 10 MB por ficheiro). Se aparecer um aviso sobre o Storage, confirma em **Storage** que o espaço «faturas» existe e é privado.
3. Na app: **Logística** → **Locais** → escreve a morada de cada barbearia, com código postal.

As moradas são procuradas no mapa com o OpenStreetMap e os trajetos são calculados pelo serviço público OSRM. Ambos são gratuitos e não precisam de conta.

### 3f. Mapa de clientes
1. SQL Editor → **New query** → cola o conteúdo de `supabase/06-mapa.sql` → **Run**.
2. Corre também outra vez o `supabase/05-logistica.sql`, para o Comercial passar a ver e fazer rotas.
3. Na app: **Comercial** → **Mapa** → **Localizar moradas**. Deixa a página aberta até terminar (cerca de um segundo por morada). Fica guardado para toda a equipa.

Os clientes vindos do Multixop só aparecem no mapa depois de terem código postal ou concelho na ficha, porque o SAF-T exportado não traz a localidade.

### 3g. Auditoria dos sites
1. SQL Editor → **New query** → cola o conteúdo de `supabase/07-auditoria.sql` → **Run**.
2. Na app: **Auditoria dos sites** → **Importar** → escolhe a folha de acompanhamento (`Central-Grupo26.xlsx`).
3. Em **Plano semanal**, indica a data em que começa a semana 1.

A folha da auditoria tem informação de segurança dos sites: guarda-a fora do GitHub (o `.gitignore` já exclui ficheiros `.xlsx`).

### 3h. Fornecedores
1. SQL Editor → **New query** → cola o conteúdo de `supabase/08-operacional.sql` → **Run**.
2. Na app: **Fornecedores** → **Importar** → escolhe a lista inicial (`central26-fornecedores-iniciais.xlsx`, feita a partir do SAF-T e das folhas de despesas). Também há um modelo em branco para descarregar.

### 3i. Financeiro
1. SQL Editor → **New query** → cola o conteúdo de `supabase/09-financeiro.sql` → **Run**.
2. Na app: **Financeiro** → **Importar** → escolhe todas as folhas mensais de uma vez. Um mês que já existe é substituído pela versão nova.

### 3j. Marketing
1. SQL Editor → **New query** → cola o conteúdo de `supabase/10-marketing.sql` → **Run**.
2. Na app: **Marketing** → **Importar** → escolhe o ficheiro `central26-marketing-notion.json` (preparado a partir da exportação do Notion). Voltar a importar não duplica nada.

### 3k. Mensagens de voz, grupos e revisão de segurança
SQL Editor → **New query** → cola o conteúdo de `supabase/11-mensagens-e-seguranca.sql` → **Run**. Corre-se depois de todos os anteriores. Liga os grupos com nome e as mensagens de voz nas Mensagens, e fecha o acesso às funções da base de dados a quem não tem sessão iniciada.

### 3l. Foto de perfil, avisos por email e Stocks da TwentySix
1. SQL Editor → **New query** → cola o conteúdo de `supabase/12-perfil-email-stocks.sql` → **Run**. Liga a foto e a cor de perfil, as preferências de email e os Stocks (já com a lista de produtos da TwentySix, sem quantidades).
2. Se aparecer o aviso «pg_cron indisponível», ativa **pg_cron** em **Database → Extensions** e corre o script outra vez: é o que envia os lembretes de stock de 15 em 15 minutos.
3. **Emails (opcional).** Os avisos por email usam o serviço Resend (gratuito até 3000 emails por mês e 100 por dia). Saem emails das tarefas atribuídas, da agenda, das datas dos seguros e viaturas e das mensagens (um por conversa até ser lida); cada pessoa escolhe em **Mais** quais quer receber:
   1. Cria uma conta em resend.com, vai a **Domains → Add domain** e adiciona `avisos.twentysix.pt` (um subdomínio, para não mexer no email normal da empresa).
   2. Copia os registos DNS que o Resend mostra para o painel de DNS do domínio `twentysix.pt` e espera que fiquem verificados.
   3. Em **API Keys**, cria uma chave com permissão de envio (**Sending access**) só para esse domínio. Sem domínio verificado, o Resend só deixa enviar para o email de quem criou a conta.
   4. No Supabase: **Edge Functions → Secrets** → adiciona `RESEND_API_KEY` com a chave e `EMAIL_REMETENTE` com `Central 26 <central@avisos.twentysix.pt>`.
   5. Volta a instalar a função `enviar-push` com o código atual (passo 3b). Na app, **Mais → Avisos por email → Enviar email de teste**.
4. Stocks: preenche as quantidades produto a produto («Acertar contagem») ou em **Stocks → Importar → Descarregar modelo**, preenche o Excel e importa-o. Em **Stocks → Avisos** (direção) escolhes quem recebe os lembretes e o horário.

### 3m. Encomendas ligadas aos Stocks e cópias de segurança
SQL Editor → **New query** → cola o conteúdo de `supabase/13-encomendas-stocks-copias.sql` → **Run**.
- Os artigos das encomendas ligam-se aos produtos dos Stocks (a app reconhece «6 SPARK», «Shampoo Hack 1000ML»…; a Logística pode corrigir a ligação em cada artigo). Quando a encomenda fica **Pronta**, o stock desce; se for cancelada ou voltar atrás, volta a entrar.
- **Mais → Cópia de segurança** (direção): descarrega todos os dados num ficheiro. Se passar uma semana sem cópia, a direção recebe um lembrete à segunda-feira às 9h.

### 3n. Assistente (IA)
1. SQL Editor → **New query** → cola o conteúdo de `supabase/14-assistente.sql` → **Run**.
2. Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor** → nome `assistente` → apaga o exemplo e cola o código de `supabase/functions/assistente/index.ts` → **Deploy**.
3. Escolhe o serviço de IA e cria a chave:
   - **Gratuito — Groq:** cria uma conta em **console.groq.com** → **API Keys** → **Create API Key**. Usa modelos abertos (por defeito `openai/gpt-oss-120b`). Tem limites diários para toda a equipa (cerca de 1000 pedidos e 200 mil tokens por dia, o que dá algumas dezenas de conversas) e escreve pior do que o Claude.
   - **Pago — Claude:** cria uma conta em **console.anthropic.com** (é diferente da subscrição do Claude ou do ChatGPT: paga-se pelo uso). Em **Billing** carrega créditos e em **Limits** põe um teto de gasto mensal. Em **API Keys** cria uma chave.
4. Supabase → **Edge Functions** → **Secrets** → adiciona `GROQ_API_KEY` (gratuito) ou `ANTHROPIC_API_KEY` (pago) com a chave. Se tiveres as duas, usa o Claude. Para mudar de serviço mais tarde basta trocar a chave: a app não muda.
5. Na app: **Assistente**. A direção define em **Assistente → Utilização da equipa** se está ligado e quantos pedidos por mês cada pessoa pode fazer (400 por defeito).

O assistente só consulta o que a pessoa que pergunta já pode ver na app (as mesmas regras de acesso) e não altera nada. As conversas são privadas: nem a direção as lê, só vê quantos pedidos cada pessoa fez. Os dados consultados para responder são enviados ao serviço de IA escolhido.

### 3p. Prospeção de barbearias
1. SQL Editor → **New query** → cola o conteúdo de `supabase/16-prospecao.sql` → **Run**.
2. Edge Functions → **Deploy a new function** → **Via Editor** → nome `prospecao` → apaga o exemplo, cola o código de `supabase/functions/prospecao/index.ts` → **Deploy**. Na página da função, desliga **Verify JWT** (a função valida a sessão no código e aceita o relógio da base de dados).
3. Usa os mesmos segredos do assistente (`GROQ_API_KEY` ou `ANTHROPIC_API_KEY`) e dos emails (`RESEND_API_KEY`). Opcionais: `PROSPECAO_REMETENTE` (ex.: `Wembley Costa · TwentySix <comercial@avisos.twentysix.pt>`) e `GOOGLE_PLACES_KEY` (pesquisa também no Google Maps; sem ela usa o OpenStreetMap, gratuito).
4. Na app: **Prospeção → Importar** → escolhe o Excel da base de barbearias → **Importar**.
5. **Prospeção → Definições**: escolhe quem aprova (ex.: Marcos, Wembley, Samuel), quem faz a visita com amostras, a assinatura e o email para as respostas; revê a oferta e as questões. Em **Rotas** confirma a data de início do plano de rua.
6. Todas as semanas (por defeito à segunda às 8h) a Central procura barbearias novas, escolhe 25 para abordar e o agente prepara as propostas; quem aprova recebe um aviso. Para começar já: **Definições → Preparar as propostas agora**.

7. **Seguimentos** (opcional, recomendado): SQL Editor → cola `supabase/17-seguimentos.sql` → **Run**. Quando uma barbearia não responde, a Central prepara o «Follow-up 1» (4 dias depois) e o «Follow-up 2» (5 dias depois do primeiro) a partir dos guiões do Excel; ficam por aprovar como as propostas. Param quando alguém marca **A barbearia respondeu** na proposta enviada ou regista um contacto novo no CRM. Os dias mudam-se em **Definições → Seguimentos**.

**Google Maps (opcional).** Sem chave, a pesquisa usa o OpenStreetMap. Com a chave, encontra mais barbearias e quase sempre com telefone e site:
1. https://console.cloud.google.com → cria um projeto (ex.: «Central 26»).
2. **APIs e serviços → Biblioteca** → ativa **Places API (New)**.
3. **Faturação**: associa uma conta de faturação (pede um cartão). A pesquisa da Central usa o escalão «Text Search Enterprise», que tem 1000 pedidos grátis por mês; a Central faz cerca de 10 por semana (3 distritos × até 3 páginas), por isso fica dentro do grátis.
4. **APIs e serviços → Credenciais → Criar credenciais → Chave de API**. Em **Restrições da API**, escolhe só **Places API (New)**. Em restrições de aplicação deixa **Nenhuma** (a chave só é usada no servidor, nunca vai para o site).
5. **APIs e serviços → Places API (New) → Quotas**: limita «SearchTextRequest per day» a 100, e em **Faturação → Orçamentos e alertas** cria um orçamento de 1 € com alerta, para nunca haver surpresas.
6. Supabase → **Edge Functions → Secrets** → `GOOGLE_PLACES_KEY` = a chave. Não é preciso voltar a publicar a função.
7. Na app: **Prospeção → Definições → Procurar barbearias agora**. O balanço mostra quantas vieram do Google e do OpenStreetMap.

O WhatsApp e o Instagram não deixam enviar mensagens automáticas a quem nunca falou connosco sem a API paga do WhatsApp Business (e o Instagram não deixa de todo): a app abre a conversa com a mensagem pronta e quem aprova só carrega em enviar. O email sai da própria app quando o domínio estiver verificado no Resend.

### 3q. Fiabilidade: histórico, reciclagem, comentários, avisos e cópias automáticas
1. SQL Editor → **New query** → cola o conteúdo de `supabase/18-fiabilidade.sql` → **Run**.
2. Edge Functions → **Deploy a new function** → **Via Editor** → nome `copia-seguranca` → apaga o exemplo, cola o código de `supabase/functions/copia-seguranca/index.ts` → **Deploy**. Na página da função, desliga **Verify JWT**.
3. Edge Functions → `enviar-push` → cola outra vez o código de `supabase/functions/enviar-push/index.ts` → **Deploy** (passa a enviar por email os avisos importantes que ficam por ler).
4. Na app (direção): **Mais → Definições → Cópia de segurança → Fazer uma cópia agora**, para confirmar que fica guardada.

O que passa a existir:
- **Sem rede:** a app abre com os últimos dados guardados no aparelho. Tarefas, fichas de clientes, encomendas e contactos feitos sem rede ficam «por enviar» e seguem sozinhos quando a rede volta.
- **Alterações de outras pessoas:** antes de gravar, a app confirma se alguém mudou o mesmo campo entretanto e pergunta com que versão ficar, em vez de apagar a alteração do outro sem aviso.
- **Reciclagem** (Mais → Reciclagem): o que é apagado fica 30 dias e pode ser recuperado, com o que foi apagado junto (ex.: os contactos de um cliente). A direção vê tudo; cada pessoa vê o que apagou.
- **Histórico** em cada ficha: quem mudou o quê e quando.
- **Comentários** em tarefas, clientes, encomendas, eventos, fornecedores, pedidos, publicações, produtos, prazos e viaturas, com @menções (quem é mencionado e o responsável recebem um aviso).
- **Pesquisa** também nas mensagens, nas notas dos clientes e nos comentários.
- **Avisos** (Mais → Definições → Quando recebo avisos): horas de sossego, resumo diário e email quando um aviso importante fica 4 horas por ler.
- **Mensagem → tarefa:** em cada mensagem do chat há um botão para criar uma tarefa com o texto e a ligação à conversa.
- **Cópia automática** todos os domingos às 3h, guardada num armazenamento privado do Supabase (ficam as 12 últimas). Se falhar, a direção recebe um aviso. Continua a ser boa ideia descarregar uma cópia de vez em quando para fora do Supabase.

### 3r. 26 Academy: formandos, formações e estatística regional
1. SQL Editor → **New query** → cola o conteúdo de `supabase/19-academy.sql` → **Run** (pode ser corrido outra vez).
2. Edge Functions → **Secrets** → acrescenta `FORINSIA_UTILIZADOR` e `FORINSIA_PALAVRA_PASSE` com o utilizador e a palavra-passe da Secretaria Online. Quando a palavra-passe mudar na Secretaria Online, muda-a também aqui.
3. Edge Functions → **Deploy a new function** → **Via Editor** → nome `academy-sincronizar` → apaga o exemplo, cola o código de `supabase/functions/academy-sincronizar/index.ts` → **Deploy**. Na página da função, desliga **Verify JWT**.
4. Edge Functions → `copia-seguranca` → cola outra vez o código de `supabase/functions/copia-seguranca/index.ts` → **Deploy** (a cópia automática passa a incluir a Academy).
5. Na app: **26 Academy → Secretaria Online → Ler tudo outra vez**. A primeira leitura demora alguns minutos (a app vai pedindo o resto sozinha). Em alternativa, importa o ficheiro `.json` na mesma página.

Depois disto, a Central lê a Secretaria Online sozinha às 7h e às 19h (hora de inverno; 8h e 20h no verão): ações novas, as que estão a decorrer ou em avaliação e as que mudaram de estado, com os formandos de cada uma. Só lê, nunca altera nada lá. Se a leitura falhar (por exemplo, por a palavra-passe ter mudado), a direção recebe um aviso.

Quem vê: a direção e o Administrativo e Operacional. Os dados dos formandos nunca vão para o GitHub: entram só pela importação na app.

O que passa a existir:
- **Formações e formandos**, com as inscrições de cada formando em cada formação (e quem desistiu). Também se registam à mão.
- **De onde vêm os formandos:** a região de cada formando sai do concelho de residência (com o distrito ou o código postal como último recurso). Percentagem e número de formandos do Norte, do Centro, do Sul, dos Açores, da Madeira e do estrangeiro, as regiões oficiais (NUTS II de 2024), um mapa por concelho e os concelhos com mais formandos.
- **Comparação entre formações** e a estatística de cada formação no painel dela.
- **Atualização automática:** quando alguém importa ou acrescenta formandos ou formações, os números mudam logo no ecrã de toda a gente.
- **Evolução no tempo:** inscrições por semestre, por zona, e o peso de quem vem de fora do Norte em cada ano.
- **Distância até à formação** (do concelho onde o formando vive ao concelho da formação) e os concelhos perto com poucos formandos, para o Marketing.
- **Idade** no início de cada formação (a data de nascimento não é guardada), **desistências** por zona e por distância, e **assiduidade** de cada ação (do relatório de assiduidade da Secretaria Online). Aparecem depois de «Ler tudo outra vez».
- **No Comercial:** a Central sugere que ex-formandos já estão no Comercial (pelo nome da barbearia, email ou Instagram). Depois de confirmados, aparecem na ficha do cliente.
- **Definições** (direção): em que zona (Norte, Centro ou Sul) conta cada região. Por defeito, o Oeste e Vale do Tejo conta no Centro, e a Grande Lisboa, a Península de Setúbal, o Alentejo e o Algarve contam no Sul.

### 3s. Margens, encomendas ao laboratório e relatório mensal
1. SQL Editor → **New query** → cola o conteúdo de `supabase/20-margens-encomendas-relatorio.sql` → **Run**.
2. Edge Functions → **Deploy a new function** → **Via Editor** → nome `relatorio-mensal` → cola o código de `supabase/functions/relatorio-mensal/index.ts` → **Deploy**. Na página da função, desliga **Verify JWT**. Usa o mesmo segredo `RESEND_API_KEY` dos avisos por email.
3. Edge Functions → `copia-seguranca` → cola outra vez o código atual → **Deploy** (a cópia passa a incluir os custos).
4. Na app (direção): **Comercial → Análise → Margens**: escreve o custo de cada produto (sem IVA, por unidade). Em **Stocks**, abre cada produto e liga-o ao produto do Multixop e ao prazo de fabrico.

O que passa a existir:
- **Margens** no Comercial: margem por produto, margem total e os clientes com mais e menos margem. O custo só a direção o muda.
- **Encomendar ao laboratório** nos Stocks e no Início: quantos dias de stock faltam, pela venda dos últimos 90 dias, e quanto encomendar para cobrir o fabrico e mais 60 dias (muda-se em Stocks → Avisos).
- **Relatório mensal** (Mais → Relatório mensal, só a direção): vendas e margem, clientes novos e parados, barbearias, stock, Academy, prazos e tarefas. No dia 1 de cada mês chega por email à direção, com o mês anterior.

### 3t. Resultados por área e por barbeiro (Financeiro)
1. SQL Editor → **New query** → cola o conteúdo de `supabase/21-resultados.sql` → **Run**.
2. Edge Functions → `copia-seguranca` → cola outra vez o código atual → **Deploy** (a cópia passa a incluir os barbeiros, o pessoal e as regras).
3. Na app (direção): **Financeiro → Importar** → escolhe outra vez todas as folhas mensais da Ondina & Maia. A app passa a ler o quadro dos barbeiros e os responsáveis de loja (folha Faturação) e o pessoal com a divisão pelas áreas (folha RH).
4. **Financeiro → Despesas**: na coluna **Vai para**, escolhe para onde vai cada despesa partilhada (por exemplo, as compras ao laboratório para os Produtos; empréstimos e IVA como «Não é custo»).
5. **Financeiro → Resultados**: escreve, mês a mês, a receita da Academia e os produtos gastos nas barbearias (a preço de custo), e escolhe como se dividem os custos gerais.

O que passa a existir:
- **Resultados**: rendimentos, gastos e resultado das Barbearias, Produtos, Academia e 26 Tech, e das barbearias loja a loja, por mês ou no ano, com o IRC no total. Botão **Exportar Excel** para o contabilista.
- **Barbeiros**: serviços (cabelos, barbas e combos), faturado, comissão, extras, total pago e quanto fica para a empresa, por barbeiro e por loja, e a evolução mês a mês.
- Só a direção vê. As faturas das comissões da folha RH não são guardadas, só o total de cada pessoa.

### 3u. Preço das formações e receita da Academia
1. SQL Editor → **New query** → cola o conteúdo de `supabase/22-precos-formacao.sql` → **Run**.
2. Edge Functions → `copia-seguranca` → cola outra vez o código atual → **Deploy** (a cópia passa a incluir os preços).
3. Na app (direção): **Academy → Formações** → abre cada formação e escreve o **preço por formando**. O botão «Usar … nas outras formações do curso» põe o mesmo preço nas formações do mesmo curso que ainda não têm.

O que passa a existir:
- Na Academy (só a direção vê): receita de cada formação (preço × formandos que não desistiram) e o valor de cada formando.
- No **Financeiro → Resultados**, a receita da Academia passa a vir destes preços, dividida em partes iguais pelos meses de cada formação. Um valor escrito à mão nos Resultados continua a ter prioridade.

### 3v. Caixa, simulador, previsão de tesouraria e desempenho dos barbeiros
1. SQL Editor → **New query** → cola o conteúdo de `supabase/23-caixa-simulador-previsao.sql` → **Run**.
2. Edge Functions → `copia-seguranca` → cola outra vez o código atual → **Deploy** (a cópia passa a incluir as faltas de caixa).
3. Na app (direção): **Financeiro → Importar** → volta a importar as folhas mensais (para entrarem as faltas de caixa e os preços).

O que passa a existir no Financeiro:
- **Caixa**: faltas e sobras escritas na folha Faturação, por loja e por mês, com aviso quando uma loja passa o limite escolhido.
- **Simulador**: muda preços (corte, barba, combo), o desconto por serviço, as comissões e os serviços perdidos, e vê o efeito por mês e por ano, por loja e por barbeiro, e quantos serviços se podem perder sem a empresa ganhar menos.
- **Previsão**: saldo previsto no fim deste mês e dos 3 seguintes, pela média dos últimos meses e pelos prazos com valor (seguros, inspeções…), com aviso abaixo do mínimo.
- **Barbeiros**: desempenho do mês (valor por serviço, cabelo/barba/combo, comparação com os meses anteriores, avisos de quedas) e resumos para cada barbeiro (copiar para WhatsApp ou imprimir/guardar em PDF).

### 3w. Proformas da TwentySix e envios pela Nacex
1. SQL Editor → **New query** → cola o conteúdo de `supabase/24-proformas-nacex.sql` → **Run** (depois do 20).
2. Edge Functions → `copia-seguranca` → cola outra vez o código atual → **Deploy** (a cópia passa a incluir as proformas e a tabela de preços).
3. Na app (direção): **Comercial → Proformas → Definições** → escolhe **quem fatura** e preenche os dados da empresa. Depois, em **Tabela de preços**, cola a tabela (ou escreve os preços à mão).

Como funciona:
- Na ficha do cliente escolhes o **escalão** (Base, PRO, distribuidor PVD30/40/50) e se é **embaixador**. O botão **Proforma** abre a lista dos produtos com o preço do escalão e a margem do cliente; escreves as quantidades.
- A proforma mostra quanto falta para o próximo patamar e quanto o cliente pouparia. **Imprimir** abre a proforma para imprimir ou guardar em PDF.
- **Cliente aceitou** cria uma tarefa para quem fatura, com os artigos e o total. Quem fatura cria a fatura no Multixop e escreve o número na proforma: a encomenda passa sozinha para a Logística, com os artigos ligados ao stock (o stock desce quando fica **Pronta**).
- **Envio pela Nacex**: a encomenda mostra os dados para copiar para o portal (serviço 27). Quando se escreve o tracking, quem fatura recebe o aviso para imprimir a etiqueta.
- As credenciais do portal da Nacex **não** entram na Central.
- **Margem da proforma**: a direção vê, por baixo dos totais, a margem (total sem IVA menos o custo dos produtos). Os custos são os mesmos de **CRM → Margens** (tabela `crm_custos`) e nunca vão para o GitHub.

### 3x. Lojas e parcerias (embaixador / influencer)
1. SQL Editor → **New query** → cola o conteúdo de `supabase/25-lojas-parcerias.sql` → **Run** (depois do 24).
2. Edge Functions → `copia-seguranca` → cola outra vez o código atual → **Deploy**.
3. Cria em **Equipa** a conta de cada responsável de loja. Depois, em **Lojas → Definições**, escolhe o responsável de cada loja e quem recebe os pedidos.
4. Em **Comercial → Proformas → Definições**, escreve o desconto de embaixador (o de influencer vem a 5%).

O que passa a existir:
- **Lojas → Stock**: o responsável conta os consumíveis e produtos da sua loja e define o mínimo; o que fica abaixo do mínimo aparece a vermelho.
- **Pedidos**: pedido da semana (já vem com o que falta), trocos (moedas de 2 €, 1 € e 0,50 €) e manutenção. Quem trata recebe o aviso; quando o pedido da semana fica **Feito**, os artigos entram no stock da loja.
- **Aluguer de cadeiras** (direção): valor fixo + percentagem da faturação bruta de cada barbeiro, com o número da fatura do Multixop.
- **Parcerias**: cada cliente pode ser embaixador ou influencer (um ou outro). O desconto não acumula com os escalões: só conta no preço Base.

### 3y. Estatísticas das barbearias (marcações do Booknetic)
1. SQL Editor → **New query** → cola o conteúdo de `supabase/26-estatisticas-barbearias.sql` → **Run**.
2. Edge Functions → `copia-seguranca` → cola outra vez o código atual → **Deploy**.
3. No WordPress da barbearia: **Booknetic → Settings → Export & Import data** → exportar. Na app (direção, num computador): **Lojas → Marcações** → **Escolher ficheiro** → o ficheiro `.Booknetic`.

O ficheiro é lido no computador de quem importa e só os números ficam na Central (por mês, loja, barbeiro e serviço): marcações, canceladas, clientes diferentes, clientes novos, clientes ativos, habituais e os que deixaram de vir, e os dias e horas com mais movimento. Nomes, contactos e notas de clientes nunca saem do computador. Para atualizar, exporta outra vez e importa o ficheiro novo.

### 3z. Contas com acesso limitado e propostas de tarefas do assistente
1. SQL Editor → **New query** → cola o conteúdo de `supabase/27-acessos-propostas.sql` → **Run**.
2. Edge Functions → `assistente` → cola outra vez o código atual → **Deploy**.
3. Na app (direção): **Equipa** → a pessoa → **Gerir conta**:
   - **Responsável direto**: quem responde por esta pessoa. Vê as tarefas dela, pode dar-lhe tarefas e aprova o que o assistente propuser.
   - **Acesso limitado**: a pessoa só vê as suas tarefas, as mensagens e o módulo do seu departamento. Tudo o que tiver valores em euros (€, EUR, euros) nas tarefas, publicações e documentos fica escondido para ela, na base de dados e não só no ecrã, e não consegue escrever valores em euros.
4. O responsável direto abre **Propostas de tarefas** → **Pedir propostas**. O assistente analisa as tarefas pendentes e as publicações sem responsável e propõe tarefas. Nada chega à pessoa até o responsável carregar em **Aprovar e atribuir** em cada proposta (ou **Aprovar todas**).

### 3z-b. Proteção de ecrã nas contas dos barbeiros
Automática para as contas do departamento Barbearias (nunca para a direção). Nenhuma aplicação web consegue impedir a 100% uma captura de ecrã, por isso a Central:
1. mostra uma marca de água com o nome da pessoa e a hora em todo o ecrã, para qualquer captura ficar identificada;
2. tapa o ecrã quando a app sai de primeiro plano (mudar de aplicação, outra janela, tecla Print Screen); para voltar carrega-se em **Continuar**;
3. esconde os valores até a pessoa tocar neles, e voltam a esconder-se ao fim de 6 segundos;
4. não deixa copiar, abrir o menu de contexto, arrastar nem imprimir.

### 3z-c. Envios pela Nacex (webservice)
1. SQL Editor → **New query** → cola o conteúdo de `supabase/28-nacex-webservice.sql` → **Run**.
2. Edge Functions → **Deploy a new function** → nome `nacex` → cola `supabase/functions/nacex/index.ts` → **Deploy**.
3. Edge Functions → **Secrets** → acrescenta (os valores vêm da Nacex e nunca vão para o GitHub):
   - `NACEX_UTILIZADOR`: o utilizador do webservice (começa pelo de testes);
   - `NACEX_CHAVE`: a palavra-passe em MD5, tal como a Nacex a envia;
   - `NACEX_DELEGACAO`: a agência do cliente;
   - `NACEX_CLIENTE`: o código de cliente (n.º de abonado).
4. Na app: encomenda com transporte **Nacex** → **Criar envio Nacex** (volumes e peso). A Central devolve a etiqueta em PDF e guarda a carta de porte como tracking. **Etiqueta (PDF)** volta a imprimi-la; **Atualizar estado** pergunta à Nacex (também é feito sozinho quando a Logística abre as encomendas, de 30 em 30 minutos): em trânsito passa a «em rota», entregue passa a «entregue».
5. A Nacex começa em modo de testes (envios fictícios, carta de porte com 9s). Quando os testes estiverem bem, pede a ativação do modo real a atencion.informatica@nacex.es; a Central mostra os envios de teste com um aviso.
6. Cancelar uma encomenda que já tem envio na Nacex cancela também o envio na Nacex (corre `supabase/31-nacex-cancelar-auto.sql`; a função `nacex` é publicada com «Verify JWT» desligado porque faz a sua própria verificação: sessão com `pode_encomendas`, ou o `segredo_webhook` no aviso da base de dados). Se a Nacex recusar (por exemplo, já foi recolhido), a encomenda mostra o motivo para se tratar à mão.

### 3z-d. Método Mackay 66 e clientes a abordar
1. SQL Editor → **New query** → cola o conteúdo de `supabase/29-mackay-abordagens.sql` → **Run**.
2. Edge Functions → **Deploy a new function** → nome `crm-abordar` → cola `supabase/functions/crm-abordar/index.ts` → **Deploy**. Usa a mesma chave do assistente; a pesquisa na web só funciona com o Claude (ANTHROPIC_API_KEY) e tem de estar ativa na consola da Anthropic.
3. Na app: **Comercial → Abordar hoje**. Todos os dias (o primeiro a abrir o Comercial gera a lista) o assistente escolhe até 5 clientes: seguimentos marcados, clientes que já deviam ter encomendado, clientes em risco e leads prometedores. Quem já foi sugerido nos últimos 14 dias ou contactado nesta semana fica de fora. **Preparar abordagem** pesquisa a barbearia e devolve o que sabemos, como abordar, a primeira mensagem (copiar ou abrir no WhatsApp) e o que descobrir na conversa.
4. **Primeiro contacto de venda:** além dos clientes, a lista do dia traz até 3 barbearias que ainda não são clientes (com pontuação, com um contacto e sem proposta na Prospeção). **Analisar e preparar** estima as cadeiras e os barbeiros, a avaliação no Google, as necessidades e o que propor, e escreve a mensagem de apresentação. Corre também `supabase/30-abordagens-analise.sql`. Com a chave `GOOGLE_PLACES_KEY` nos Secrets (a mesma da Prospeção), o assistente vê até 3 fotos da barbearia no Google Maps para contar as cadeiras.
5. Na ficha de cada cliente: **Perfil Mackay 66**, com as 66 perguntas adaptadas a barbearias. O assistente só pesquisa informação pública da loja e deixa sugestões com a fonte, que só ficam guardadas depois de alguém as aceitar. Não se guardam dados sensíveis (saúde, religião, política, vida familiar).

### 3z-e. Loja online da TwentySix (WooCommerce)
1. No Supabase, SQL Editor: corre `supabase/33-loja-online.sql` (e o `32-comissao-barbeiros.sql`, se ainda não correu).
2. No WordPress: **WooCommerce → Definições → Avançado → API REST → Adicionar chave**. Descrição `Central 26`, permissões **Leitura/Escrita**. Copia a chave (ck_…) e o segredo (cs_…), que só aparecem uma vez.
3. Edge Functions → **Secrets**: `WOO_URL` (https://twentysix.pt), `WOO_CHAVE` (ck_…) e `WOO_SEGREDO` (cs_…). Nunca no GitHub nem por WhatsApp.
4. Publica a função `supabase/functions/woo` com «Verify JWT» **desligado** (faz a sua própria verificação: sessão da direção ou de quem trata de encomendas, ou o `segredo_webhook` do relógio).
5. Na app: **Comercial → Loja online**. A direção carrega em **Testar ligação**, **Atualizar produtos** (e diz a que produto da Central corresponde cada produto do site), **Importar** o histórico e, por fim, liga **Passar as encomendas pagas para a Logística**.
- De 10 em 10 minutos a Central lê o site. Cada encomenda paga a partir do momento em que se ligou entra na Logística com a Nacex como transporte e quem fatura recebe a tarefa de faturar no Multixop; ao escrever o número da fatura na encomenda, a tarefa fica concluída.
- Com o envio criado na Nacex, a encomenda passa a «Concluída» no site e o cliente recebe a nota com o link de seguimento. Se o site cancelar ou reembolsar uma encomenda ainda não enviada, a Central cancela-a e avisa a Logística.
- As vendas do site ficam em `woo_encomendas` sem nomes nem contactos (só código postal e localidade), para o separador Loja online.

### 3z-f. Comercial por marca (TwentySix e 26 Tech)
- Corre `supabase/34-crm-marcas.sql`. Em **Clientes e leads**, **Funil**, **Mapa** e **Análise** há o seletor **Tudo · TwentySix · 26 Tech** (fica lembrado no aparelho).
- As vendas da 26 Tech são as dos produtos da linha «26 Tech» (lasers, Emsculpt, aluguer de equipamentos); o resto é da TwentySix. Um cliente aparece na marca a que comprou.
- Os leads sem compras são da TwentySix, a não ser que na ficha se escolha **Marca: 26 Tech** (por exemplo, clínicas). A ficha do cliente mostra sempre todas as compras.

### 3z-g. Clínicas para a 26 Tech
- Em **Comercial → Abordar hoje**, no fim, **Procurar clínicas para a 26 Tech**: escolhe o distrito e os tipos (estética e medicina estética, depilação a laser, dermatologia, ginásios e spas). A Central pesquisa no Google Maps (precisa da `GOOGLE_PLACES_KEY`) e junta as clínicas que ainda não estão no CRM como leads da 26 Tech, sem repetir.
- Todos os dias entram até 2 clínicas no **Primeiro contacto 26 Tech**. «Analisar e preparar» vê o que a clínica já faz, cabines, equipa e avaliação, e escreve a mensagem de apresentação para a venda dos equipamentos (laser de díodo, Emsculpt/EMS, limpeza de pele), sem preços nem promessas de resultados.
- Publica a função `crm-abordar` de novo depois de atualizar.

### 3z-h. Leitura de caixa e «Os meus números» (barbeiros)
1. Corre `supabase/35-leituras-caixa.sql` e publica a função `supabase/functions/leitura-caixa` (usa a `ANTHROPIC_API_KEY` do assistente; «Verify JWT» ligado).
2. O responsável de cada loja (Lojas → Definições) tem o separador **Leitura de caixa**: no fecho, **Fotografar a leitura de caixa**. A Central lê os serviços e valores de cada barbeiro (secção «Entradas»), o total faturado e os pagamentos; o responsável confirma e guarda. Também dá para escrever à mão ou corrigir um dia.
3. Em **Barbeiros da leitura**, liga cada nome da leitura (ex.: «JOAO») à conta do barbeiro.
4. Cada barbeiro vê em **Os meus números** só os seus serviços e entradas, dia a dia e por serviço, comparados com a média da loja (sem nomes). Os valores ficam escondidos até tocar. O total faturado só o veem a direção e o responsável da loja.
- Metas e prémios: aparecem quando a direção os definir.

### 3z-i. Impressão automática das etiquetas da Nacex
1. Corre `supabase/36-impressao-etiquetas.sql`.
2. No computador ao lado da impressora de etiquetas: Logística → Encomendas → **Impressão automática das etiquetas** → **Ligar neste computador**. Deixa essa janela da Central aberta (pode ficar por trás de outras).
3. A partir daí, cada envio criado na Nacex, em qualquer aparelho, entra numa fila e esse computador imprime a etiqueta sozinho. No telemóvel aparece também **Mandar para a impressora** para voltar a imprimir.
4. Para imprimir sem a janela de impressão: impressora de etiquetas como predefinida e o Chrome aberto por um atalho com `--kiosk-printing`. Papel 100 × 150 mm.
- **Etiqueta de teste**: no fundo de Logística → Encomendas, «Enviar etiqueta de teste» (de qualquer aparelho) ou «Imprimir etiqueta de teste» (na própria estação). Corre `supabase/37-impressao-teste.sql`. A estação atualiza-se sozinha quando sai uma versão nova da Central.
- Só entram na fila envios criados enquanto há uma estação ligada (visto nos últimos 3 minutos). Pedidos com mais de 2 horas são ignorados, para não sair uma pilha de etiquetas antigas.

### 3z-j. Avaliação das empresas (só a direção)
1. Corre `supabase/38-avaliacao-chamadas.sql` (cria as empresas: uma barbearia por loja, TwentySix, 26 Academy e 26 Tech).
2. Direção → **Avaliação**: para cada empresa, os números dos últimos 12 meses. Quando o Financeiro tem os Resultados, o botão **Preencher com estes números** traz vendas e gastos (com a parte dos custos gerais pela regra do Financeiro). Para a TwentySix e a 26 Tech aparece também o total do SAF-T.
3. A direção escolhe o **múltiplo**. Valor da empresa = resultado antes de amortizações (EBITDA) × múltiplo; valor das quotas = valor da empresa − dívida + dinheiro disponível. A tabela mostra o valor com 2× a 6×.
4. **Simular a entrada de alguém**: comprar parte de uma quota (cessão, com desconto até oferecer) ou pôr dinheiro novo (aumento de capital). Mostra quanto paga, quanto recebe por ano e em quantos anos recupera.
- IRC estimado com as taxas de 2026 para PME (15% até 50 000 € e 19% acima). É uma estimativa para decidir: o negócio real passa pelo contabilista e por um advogado.

### 3z-k. Assistente de chamadas (Comercial)
1. Publica a função `supabase/functions/chamada-assistente` (usa a `ANTHROPIC_API_KEY`; «Verify JWT» ligado). Opcional: `CHAMADA_MODELO_RAPIDO` (por omissão `claude-haiku-5-5`) para as sugestões em direto.
2. Na ficha do cliente → **Assistente de chamada**. Antes de ligar: objetivo, primeira frase e perguntas.
3. Durante: o telemóvel em alta-voz ao lado do computador (Chrome ou Edge). O comercial avisa o cliente e carrega em **Começar a ouvir**; a cada poucos segundos aparece o que dizer a seguir.
4. No fim: resumo, objeções, o que correu bem, o que faltou e o próximo passo. **Guardar no CRM** regista a chamada, um contacto e, se quiseres, a tarefa de seguimento.
- O áudio não é gravado e a transcrição não é guardada (só o resumo). A transcrição em direto é feita pelo serviço de voz do navegador. O cliente tem de ser avisado no início da chamada; a equipa também tem de saber como a ferramenta funciona.
- Sem computador por perto: **Só escrever notas** (ou ditar com o teclado do telemóvel) e pedir o resumo no fim.

### 3z-l. Reposição e indicadores do plano de crescimento (Comercial → Análise)
- **A contactar** passou a incluir a reposição: além de quem encomenda com regularidade e passou 1,5 vezes o seu ritmo, entram todos os clientes ao fim de N dias sem comprar (por omissão 45; a direção muda o prazo na própria secção, guardado em `configuracao.crm_dias_repor`). Primeiro os que valem mais. Quem teve um contacto registado depois da última compra sai da lista durante 30 dias.
- **Indicadores do plano de crescimento**: clientes que já compraram, quantos estão sem comprar há mais de 90 dias, encomenda mediana dos últimos 90 dias e, mês a mês, quantos compraram, quantos são novos e quantos novos repetiram em 60 dias.
- Os números contam a partir da última fatura importada: importar o SAF-T todos os meses.
- **WhatsApp com um toque**: cada cliente da lista «A contactar» tem um botão que abre o WhatsApp de quem está a usar a Central com a mensagem de reposição já escrita (enviada à mão, sem a API da Meta). Depois de enviar, «Contactado» regista o contacto e o cliente sai da lista durante 30 dias. Sem número, o telemóvel escreve-se ali mesmo. A direção muda o texto em «Mensagem do WhatsApp» ({eu}, {marca}, {semanas}, {produtos}); fica em `configuracao.crm_msg_reposicao`.

### 3z-m. Produtos ao balcão, semáforo, simulador 26 Tech e ocupação das cadeiras
- **Produtos vendidos ao balcão** (`supabase/39-produtos-balcao.sql`): ao confirmar a leitura de caixa, cada linha pode ser marcada como **Produto** (a Central já marca sozinha as que têm nomes de produtos, como CLAY, MIST ou SHAMPOO; o responsável corrige). Os produtos não contam para os serviços nem para a média da loja. Na leitura de caixa aparece o ranking do mês por barbeiro, com a comissão estimada; em **Os meus números** cada barbeiro vê as suas unidades, o valor, a comissão estimada (a percentagem de `com_config.comissao_barbeiros`, 15% por omissão) e a sua posição na loja, sem ver os números dos colegas.
- **Estado do plano** (`supabase/40-semaforo-direcao.sql`, só a direção, no Início): cinco luzes que comparam com o próprio passado, sem metas inventadas: faturação importada em dia (verde até 35 dias, amarelo até 45), leituras de caixa da última semana por loja (5 dias ou mais), contactos a clientes nesta semana contra a anterior, clientes ativos (90 dias) e clientes parados (mais de 90 dias) contra um mês antes. Só números agregados. Quando a faturação tem mais de 35 dias, as luzes de clientes ficam a cinzento («Desatualizado»), porque já não mostram a situação atual.
- **Simulador 26 Tech** (Comercial → Simulador 26 Tech): preço sem IVA, entrada, prazo (12 a 60 meses) e a taxa da entidade financeira; com os números da clínica (preço e custo de cada tratamento, tratamentos por mês) mostra a prestação, quantos tratamentos por mês a pagam e quanto fica à clínica. **Copiar resumo** prepara o texto para o WhatsApp ou o email. Sem taxa, a conta é feita sem juros e o ecrã avisa.
- **Ocupação das cadeiras** (Lojas → Marcações → Dias e horas → Ocupação): marcações do Booknetic por hora ÷ (cadeiras × serviços que cabem numa hora). A direção indica as cadeiras de cada loja e a duração média de um serviço (por omissão 30 minutos), guardado em `configuracao.bar_ocupacao`.
- **Lembrete de corte aos clientes**: faz-se no Booknetic (Workflows → evento «Booking ends» → «After» N dias), para os dados dos clientes não saírem do Booknetic. A Central não guarda nem envia nada aos clientes finais.

### 3z-o. Segurança (relatório de 2 de dezembro de 2026)
- `supabase/42-seguranca.sql`: barreira global (política restritiva em todas as tabelas): uma conta desativada deixa de ler e escrever no mesmo instante, mesmo com sessão aberta; verificações de prazos e tarefas sem responsável já não deixam passar; aprovar propostas da IA volta a confirmar a autoridade; responsável de loja e «Os meus números» exigem conta ativa.
- `supabase/43-conta-limitada.sql`: conta limitada vê os euros do seu departamento e nunca os dos outros; o histórico não lhe mostra versões com euros.
- Leitor de Excel 0.20.3 guardado na Central (`vendor/`), em vez da 0.18.5 do jsDelivr.
- «Sair» apaga a cópia dos dados do aparelho e não deixa leituras atrasadas voltarem a gravá-la; com alterações por enviar e sem rede, avisa e só apaga se a pessoa escolher «Sair e apagar». Ao entrar, «Aparelho partilhado» não guarda cópia nenhuma no aparelho.
- No Supabase (à mão): desligar o registo público em Authentication → Sign In / Providers → «Allow new users to sign up».
- `supabase/46-seguranca-2.sql` (2.ª análise, sobre a 1.48.0): os barbeiros deixam de aceder diretamente às fichas e visitas; leem e gravam só pela função `booknetic` (ações `dia` e `guardar`), que confirma no Booknetic que a marcação é do seu dia de hoje e define no servidor o cliente, a marcação, o barbeiro e o dia. A direção continua a ler tudo. Um faturador com a conta desativada deixa de o ser, e as funções das proformas recusam contas desativadas. No histórico, a conta limitada deixa de ver versões com euros de outros departamentos mesmo quando foi a autora. Exceção assumida: quem está designado como faturador vê as proformas e os preços de todos os departamentos, porque é isso que fatura, mesmo que a sua conta seja limitada.
- Respostas atrasadas de uma sessão anterior já não chegam ao ecrã da conta seguinte (cada resposta leva a conta e a sessão a que pertence). Em «Aparelho partilhado», a sessão só dura enquanto a app estiver aberta e, sem rede, as alterações não ficam em fila no aparelho: a Central pede para tentar quando houver ligação.

### 3z-n. Arquivo da contabilidade e ligação ao Booknetic
- **Arquivo da contabilidade** (`supabase/41-arquivo-contabilidade.sql`, função `arquivo-extrair`, menu «Contabilidade», só a direção): os documentos lançados pela contabilidade no Bizdocs entram por um ficheiro JSON exportado do Bizdocs. A IA lê cada documento (emitente, data, total, IVA, categoria e marca). Se a base mais o IVA não der o total, ou se o total não aparecer no documento, relê com o modelo principal; se ainda assim não bater, o documento fica «a rever» e não entra nos totais. Tem dados pessoais (salários, NIF, rendas): fica só na base de dados, nunca no repositório.
- **Booknetic** (função `booknetic`): liga ao Booknetic do site pela API (`/wp-json/booknetic/v1`) com uma palavra-passe de aplicação do WordPress guardada nos segredos `BOOKNETIC_URL`, `BOOKNETIC_USER` e `BOOKNETIC_APP_PASSWORD`. A ação `explorar` (direção) testa a ligação sem mostrar dados de clientes.
- **Contas dos barbeiros** (`supabase/44-barbeiros-booknetic.sql`): Equipa → «Criar várias contas» → «Trazer os barbeiros do Booknetic» lê os barbeiros ativos (email e loja) pela ação `barbeiros` da função `booknetic`. As contas novas ficam ligadas ao barbeiro do Booknetic (`perfis.booknetic_staff_id`) e, por omissão, com acesso limitado. Contas que já existem só se ligam sozinhas pelo mesmo email; com o mesmo nome e outro email, a Central avisa e não cria.
- **O meu dia e fichas de clientes** (`supabase/45-fichas-clientes.sql` e `46-seguranca-2.sql`, ações `dia` e `guardar` da função `booknetic`): cada barbeiro com conta ligada vê as marcações de hoje (hora, cliente, telefone, serviço, loja e nota da marcação) e, em cada uma, as visitas anteriores, as observações da visita, se comprou produto e a ficha do cliente. Dados de saúde só com o consentimento explícito do cliente registado (a base de dados recusa sem ele). A direção vê o dia de qualquer barbeiro e todas as fichas. Fichas sem visita há mais de 2 anos: `select public.bk_limpar_antigas();`.

### 3z-o-ter. Limpeza das fichas
`supabase/48-limpeza-fichas.sql`: todas as noites (03:23 UTC) apaga as fichas de clientes sem visita há mais de 2 anos, com as respetivas visitas (regra da direção). Trabalho agendado `central26-fichas`.

### 3z-o-bis. Testes de permissões
`supabase/testes/46.test.sql` (fichas, faturador desativado, histórico na conta limitada) e `supabase/testes/47.test.sql` (regras e prémios). Correm no SQL Editor e terminam sempre com «RESULTADO: …», que desfaz tudo. Resultado esperado do 46: barb_fichas=0, barb_visitas=0, barb_insert e barb_update recusados, barb_hist_autor=0, gest_fichas=1, gest_visitas=1, gest_hist=1, fatInativo_e_faturador=false e as duas funções das proformas com «A tua conta está desativada.». Do 47: barbeiro lê as regras mas não as muda, não regista descontos nem abertura/fecho, não aceita antes de publicado; responsável de loja regista; mudar os prémios volta a pô-los por aprovar; a versão publicada não muda de texto; não se encerra uma reclamação sem resultado.

### 3z-p. Regras e prémios das barbearias
`supabase/47-regras-premios.sql`, menu «Regras e prémios». Vem dos documentos da direção de dezembro de 2026 («Funções, direitos e deveres» e os objetivos da reunião anual).
- **Painel do mês** (direção): por loja, a faturação, a meta, a comparação com o mesmo mês do ano anterior, os serviços, o ticket médio, a divisão entre cabelo, barba e combo, os cancelamentos e os clientes que voltaram. Por barbeiro, a faturação, o ticket médio e o escalão. Mostra também o prémio de loja do último trimestre completo. Os dados vêm das folhas mensais do Financeiro e das estatísticas do Booknetic. Nas folhas, «Avenida» corresponde ao Jardim do Morro e «Porto» à Praça da República.
- **Prémios e metas** (direção): escalões individuais, prémio de loja trimestral, condições, metas mensais por loja, listas de abertura e fecho e regra de descontos. Os valores iniciais são a proposta do documento da reunião. Só contam, e só aparecem aos barbeiros em «Os meus números», depois de a direção carregar em «Aprovar». Qualquer alteração volta a pô-los por aprovar. A sugestão de metas é a média dos últimos 12 meses mais 10%, e só fica guardada se a direção a guardar.
- **Rotina da loja** (responsável da loja e direção): abertura e fecho de cada dia, com os últimos 14 dias à vista. Os descontos ficam registados com o motivo e com quem autorizou. Fora da regra (por omissão, produto até 10% e no máximo 15 €), ficam à espera da administração.
- **Reclamações**: qualquer pessoa das barbearias regista; o responsável da loja e a direção tratam o seguimento. Para encerrar, é preciso escrever o resultado.
- **Regulamento**: a direção revê e publica; cada pessoa das barbearias lê e aceita, e a direção vê quem já aceitou. Uma versão publicada não muda de texto: alterar o texto exige uma versão nova. A disciplina (atrasos, faltas e ocorrências) não entrou, à espera da decisão da direção e do advogado sobre os barbeiros em cedência de espaço.

### 3z-q. Mudança de endereço (endereço próprio)
Preparado na v1.51.0; falta só o nome, que a direção escolhe. Com o endereço próprio fecham as duas verificações de cabeçalhos do relatório de segurança (`_headers`: frame-ancestors, X-Frame-Options, nosniff, HSTS).
1. **Alojamento:** Cloudflare Workers com ficheiros estáticos (gratuito), ligado a este repositório, sem compilação. A configuração está em `wrangler.jsonc` e o que não se publica (README, `supabase/`) em `.assetsignore`. O ficheiro `_headers` é lido automaticamente. A ligação ao GitHub e a conta Cloudflare são autorizadas pela direção.
2. **Endereço:** `central26.online` (comprado na Hostinger, com os nameservers na Cloudflare). No Worker `central26` → Settings → Domains & Routes → Custom domain.
3. **Supabase:**
   - Authentication → URL Configuration: Site URL e Redirect URLs com o endereço novo, mantendo o antigo enquanto houver quem o use;
   - segredo `APP_URL` com o endereço novo (links do relatório mensal e das notificações).
4. **Ponte:** em `js/config.js`, preencher `NOVO_ENDERECO` e publicar. A cópia antiga passa a abrir o endereço novo, mas só depois de enviar as alterações feitas sem rede. Até lá, mostra um aviso.
5. **Pessoas:** no endereço novo, cada pessoa entra outra vez com a sua conta, reinstala a app no telemóvel e volta a ligar as notificações. O armazenamento do browser é por endereço. Convém fazer isto antes de entregar a Central aos barbeiros.
6. **Verificar:**
   - o relatório do Manus com o endereço novo;
   - o login, as notificações e a app instalada no telemóvel.

### 3z-r. Verificação em 2 passos dos administradores e página de entrada (v1.52)
`supabase/49-verificacao-2-passos.sql`. As contas de CEO e de administração passam a entrar em dois passos: palavra-passe, e depois um código de 6 dígitos de uma app de autenticação (Google Authenticator, Microsoft Authenticator ou outra).
- **Primeira vez:** a Central mostra um código QR. Para ativar a partir do próprio telemóvel, há o link «Abrir na app de autenticação» e a chave para escrever à mão.
- **Depois:** pede só o código, que se envia sozinho ao sexto dígito. A sessão fica confirmada até a pessoa sair.
- **Proteção no servidor:** sem o código, a base de dados trata a conta de administrador como uma conta sem acesso (`mfa_ok()` em `meu_papel()` e `meu_departamento()`). Só fica visível o próprio perfil. As funções do servidor que leem o perfil com a chave de serviço também recusam: academy-sincronizar, assistente, booknetic, copia-seguranca, gerir-empregados, prospecao e relatorio-mensal (`aalDe`). As outras contas não mudam.
- **Telemóvel perdido:** no SQL Editor, `delete from auth.mfa_factors where user_id = (select id from public.perfis where email = '…');` e a pessoa volta a ativar na entrada seguinte.
- **Página de entrada:** a marca ao lado e o formulário num cartão (empilhados no telemóvel), mostrar e ocultar a palavra-passe, aviso de maiúsculas ligadas, aviso sem rede e o email lembrado (exceto em aparelho partilhado). O mesmo desenho serve a primeira palavra-passe e os passos do código.
- **Painel do mês:** dividido em «Faturação por loja» e «Clientes e cadeiras». O segundo junta a ocupação das cadeiras (marcações feitas × duração média, a dividir pelas horas habituais de marcações × cadeiras, com as cadeiras definidas em Estatísticas) e os produtos por cada 100 serviços, das leituras de caixa.

### 3z-s. Eventos e bilhetes com QR (v1.53)
`supabase/50-eventos-bilhetes.sql` e a função `woo` atualizada. Primeiro evento: The Real Cut (TwentySix).
- **Que produtos são bilhetes:** os artigos do site cujo nome começa pelo prefixo do evento (Eventos → Definições; por omissão «The Real Cut»). Deixam de ir para a Logística. A tarefa de faturar mantém-se: se a encomenda só tiver bilhetes, a tarefa diz para concluir à mão depois de faturar.
- **Um bilhete por unidade**, com um código aleatório no QR (`C26-…`). Não se guardam nomes nem contactos: o bilhete identifica-se pelo número da encomenda. Encomenda cancelada ou reembolsada no site → os bilhetes por usar deixam de valer.
- **Envio ao cliente (v1.53.1, script 51):** Eventos → **Enviar aos clientes** (só a direção, com confirmação) manda um email da TwentySix pelo Resend (`RESEND_BILHETES_KEY` liga só os bilhetes; `RESEND_API_KEY` liga também os avisos da equipa por email; opcionais `BILHETES_REMETENTE`, por omissão `TwentySix <bilhetes@avisos.twentysix.pt>`, e `BILHETES_RESPONDER_PARA`) com um QR por bilhete, o PDF dos bilhetes (A6, um por página) e o link `bilhete.html#<token>`. O email do cliente é lido da encomenda do site no momento e não fica guardado. Fica uma nota interna na encomenda do site e as encomendas só com bilhetes ficam concluídas. «Enviar um email de exemplo para mim» testa o envio com um código fictício. Com «Enviar sozinho…» ligado, cada compra nova recebe o email no relógio de 10 minutos. O link usa `APP_URL` (ou o GitHub Pages enquanto não houver endereço próprio).
- **Carteiras:** Google Wallet a ligar quando houver a conta de emissor da Google; Apple Wallet precisa de uma conta Apple Developer (Pass Type ID e certificado).
- **Bilhetes nominais (v1.54, scripts 52 e 53):** cada bilhete tem um titular. No envio, o primeiro fica com o nome do comprador; os outros, o cliente escreve-os uma vez na página do bilhete (`ev_titular_publico`, bloqueado depois). O leitor à porta mostra o nome para comparar com um documento. A direção corrige o nome ou troca o código de um bilhete (`ev_gerir_bilhete`: o QR antigo deixa de valer). Os nomes são apagados 30 dias depois do evento (trabalho `central26-bilhetes-nomes`).
- **Imagem, cor e horário do evento** (Eventos → Definições) aparecem no email e na página do bilhete. O email da TwentySix tem a imagem do evento, os dados do evento, um cartão por bilhete com o nome e o QR, e os passos para entrar.
- **Imagens do email:** o logótipo e a imagem do evento vão dentro do próprio email (como os QR), para não dependerem de outro domínio. O segredo opcional `BILHETES_PAGINA` (ex.: `https://bilhetes.twentysix.pt/`) muda o endereço da página dos bilhetes nos emails; sem ele, é a página da Central.
- **Leitor:** um bilhete de outro evento mostra de que evento é e um botão para passar a ler esse evento; um código que não existe mostra o início do que foi lido.
- **Avisos por email dos barbeiros** ficam desligados por omissão (também para contas novas do departamento); cada pessoa pode ligá-los em Mais.
- **Página do bilhete** (`bilhete.html`, pública): o token vai no «#», por isso nunca chega a servidores. Mostra o evento, a data, o local, o número da encomenda e um QR por bilhete (gerado no navegador, `vendor/qrcode-generator`), com «Já utilizado» depois da entrada.
- **À porta:** Eventos → **Ler bilhetes** abre a câmara (BarcodeDetector ou `vendor/jsQR`). A base de dados regista a entrada uma só vez (`ev_entrada`), mesmo com vários telemóveis. Também dá para escrever o código ou procurar pelo número da encomenda e carregar em **Dar entrada**. Quem deu uma entrada (ou a direção) pode anulá-la.
- **Quem lê:** a direção e as pessoas escolhidas em Eventos → Definições → «Quem lê os bilhetes à porta». Os códigos e os tokens nunca se leem diretamente das tabelas, só pelas funções.
- Teste de permissões: `supabase/testes/50.test.sql`. Esperado: barb eventos=0, entrada e codigo_lido recusados; porteiro eventos=1, 1a=ok, 2a=ja_entrou, falso=invalido; gestor anular=anulada, update_direto=recusado; anon tabela e entrada recusadas.

### 3z-t. Registo de erros (Sentry) (v1.58)
`js/erros.js` carrega-se antes da app e só liga quando `SENTRY_DSN` está preenchido em `js/config.js` (vazio = desligado). Fica desligado no modo de demonstração e em `localhost`.
- **Biblioteca:** `vendor/sentry-11.23.0.min.js`, construída a partir de `@sentry/browser` 11.23.0 (licença MIT em `vendor/sentry-LICENSE.txt`). É servida pela própria Central e carregada depois de a página abrir.
- **Privacidade:**
  - a pessoa vai só pelo identificador interno (uuid) e pelo papel;
  - emails, telefones e códigos de bilhete são trocados por marcadores;
  - os endereços seguem sem `?…`;
  - não se enviam as mensagens da consola;
  - sem gravação de ecrã nem medição de desempenho.
- **Ruído ignorado:** falhas de rede, extensões do navegador e pedidos cancelados.
- **Versão:** `release` = `central26@<VERSAO>`. O ambiente é `github-pages` no endereço antigo e `producao` no próprio.
- **Projeto:** `central26` na organização `ondina-maia`, com os dados na Europa (`de.sentry.io`). Só aceita erros vindos de `centraaal26.github.io` e `central26.online` (Allowed Domains), e os IPs são apagados.
- **CSP:** `connect-src` aceita só o endereço de receção desse projeto (`o4512617190326272.ingest.de.sentry.io`). Se o DSN mudar, muda também aqui.

### 3z-v. Tarefa semanal «Clientes a contactar» (v1.60, script 65)
- **Comercial → Análise → A contactar**: a direção escolhe para quem vai a tarefa semanal. Começa desligada; enquanto ninguém for escolhido, não se cria nada.
- Todas as segundas às 08:35 (UTC), `crm_semana_criar()` cria uma tarefa «Clientes a contactar · semana de DD/MM», com prazo na sexta e uma lista com os 10 clientes que mais valem (`crm_semana_n`, 5 a 20).
- As regras são as mesmas da lista «A contactar»: primeiro quem compra com regularidade e já passou 1,5 vezes o seu ritmo, depois os outros ao fim do prazo da reposição. Fica de fora quem foi contactado depois da última compra, nos últimos 30 dias. Conta só a TwentySix (sem tech nem equipamento).
- Só se cria uma por semana. O botão «Criar a desta semana» (só a direção, `crm_semana_agora`) cria-a já, ou devolve a que existe. As funções da lista e da criação não estão abertas a ninguém de fora da base de dados.
- Teste: `supabase/testes/65.test.sql`.

### 3z-ze. Marca do cliente escolhida à mão (CRM, v1.69)
1. Corre `supabase/71-crm-marca-escolhida.sql`.
- Na ficha do cliente, **Marca** tem «Automática (pelas compras)», «TwentySix», «26 Tech» e «Grooms». Na automática, quem comprou um equipamento da linha 26 Tech aparece também na 26 Tech. Uma marca escolhida à mão manda: o cliente só aparece nessa marca, e as tarefas e a mensagem de reposição usam-na.
- 29/12: Rogério Parente e Joel Jesus Gomes Ramalho passaram a TwentySix (tinham comprado uma máquina de espuma e por isso apareciam na 26 Tech).


### 3z-zf. Simulador de preços dos produtos (Comercial, v1.70)

Comercial → Mais → **Simulador de preços** (só gestores). Faz para os produtos TwentySix e 26 Tech o que o simulador da barbearia faz com o preço do corte.

- Base: vendas do MultiXop (`crm_vendas`) dos últimos 3, 6 ou 12 meses, a dividir pelos meses. Notas de crédito descontam unidades. Serviços e portes ficam de fora.
- Preço de hoje = preço médio de venda (sem IVA, já com descontos). Custo = `crm_custos` (escrito em Análise → Margens).
- Entradas: mudança de preço em todos (%), unidades perdidas (%), mudança no custo (%) e preço novo por produto (fica fixo).
- Saídas: vendas e margem por mês com a diferença, margem sobre as vendas, diferença num ano e quantas unidades se podem perder (ou é preciso ganhar) para a margem ficar igual.
- Os filtros de marca (Tudo, TwentySix, 26 Tech) aplicam-se. Não altera preços em lado nenhum.


### 3z-zg. «De onde vem?», registos e glossário (v1.71)

Pedido do Marcos: perceber de onde vêm os valores. Módulo novo `js/origem.js`.

- **Botão ⓘ** ao lado de cada número (Financeiro: Resumo, Resultados, Barbeiros, Simulador; Comercial: Análise, Margens, Indicadores, Simulador de preços; Lojas → Marcações). Abre um painel com:
  - **De onde vem:** a fonte (folhas mensais, SAF-T do MultiXop, exportação do Booknetic) e a data, o ficheiro e a pessoa da última importação.
  - **Como se calcula:** a conta em português simples e, quando dá, a conta com os números (ex.: «Total 118 500 € ÷ 3 = 39 500 €»).
  - **Os registos:** as linhas que entram na conta (faturas, linhas da folha, barbeiros, produtos, clientes), com total igual ao número. Mostra 80 linhas e o botão «Mostrar as N linhas».
  - **Palavras usadas:** termos do glossário, abertos ali mesmo.
- Cada módulo regista o número ao desenhar: `origem.i(chave, () => ({ valor, periodo, atualizado, conta, reg: { colunas, linhas, total, intro } }))`. A função só corre quando se toca no ⓘ. Textos fixos (título, fonte, conta, termos) em `ORIGENS`.
- **Glossário:** página `#glossario` (Mais → Glossário e ligação no Financeiro), com os termos de `GLOSSARIO`.


### 3z-zh. Financeiro → Empresa: ficha e contas oficiais (v1.72)

Separador novo no Financeiro (só a direção), em `js/empresa.js`. Mostra a ficha oficial da empresa e as contas anuais declaradas (IES), lado a lado com a Central.

- **Base de dados:** `supabase/72-empresa-contas-oficiais.sql` cria `emp_empresas` (NIF, nome, `dados` em JSON, fonte) e `emp_contas` (vendas e compras por mercado, resultado líquido e empregados, por ano). RLS igual ao Financeiro (`pode_financeiro()` + `membro_ativo`).
- **Dados:** vêm de relatórios oficiais (ex.: Relatório do Próprio da Informa D&B) e entram só na base de dados, nunca no repositório.
- **Ecrã:** ficha (sede, CAE, capital, gerência, marcas, certificações), sócios e participações, contas oficiais por ano com variação, «Ao lado da Central» (vendas oficiais vs. rendimentos e «Total vendas» das barbearias nos meses importados), situação (incidentes, consultas), atos registados e o que falta corrigir na Informa D&B.
- O ⓘ das contas explica que a Central não calcula estes valores: só os mostra.


### 3z-zi. Resultados: cada valor mostra de onde vem cada euro (v1.73)

Pedido do Marcos: ver de onde vem cada gasto, não só o total.

- `calcular(meses, razao)` em `js/resultados.js`: com uma lista em `razao`, regista cada movimento que entra nas contas: mês, área, tipo, a parte de cada loja, o que é (rubrica, barbeiro, pessoa), de onde vem (ficheiro e folha: Faturação, quadro dos barbeiros, Despesas, RH; MultiXop; escrito à mão) e como entra (ex.: «88,7 % de 1800 € para Barbearias, pelas vendas de cada área; dividido pelas lojas pela faturação: Madalena 24 %…»). Usa as mesmas contas que os totais, por isso a soma bate sempre.
- Nas tabelas «Por área» e «Barbearias, loja a loja», cada valor tem sublinhado pontilhado e abre os movimentos (`origem.valor("res-cel", "cat|a|área" | "cat|l|loja" | "cat|t|")`). O ⓘ de cada coluna e de cada cartão de área mostra o resultado com todos os grupos.
- Os ⓘ de Rendimentos e Gastos passam a mostrar os movimentos agrupados (por área e por tipo de gasto). Os Gastos mostram também, à parte, o que não entra (IVA, IRC).
- `js/origem.js`: os registos podem vir em grupos (`reg.grupos`, abrem e fecham) e no formato de movimento (`reg.formato = "mov"`); `origem.i(k, fn, p)` e `origem.valor(...)` passam um parâmetro ao painel.

### 3z-zm. App da barbearia: horário das lojas (v1.77)

- Terça a sábado, 9:30 às 19:45, almoço 13:15 às 14:30 (confirmado a 30/12). Domingo e segunda fechadas. Está em `supabase/75-app-api.sql` (tabela `app_horario`, para a app) e em `js/appbar.js` (grelha e horas livres ao marcar por telefone). Se o 75 já tiver corrido com o horário antigo: `delete from app_horario;` e correr o 75 outra vez.

### 3z-zl. App da barbearia: API para a app dos clientes (v1.76)

A app do iPhone e do Android fala com a Central só pela função `app-api`. Os clientes **não** têm conta no Supabase da Central (as funções da equipa ficavam ao alcance de qualquer sessão); a função faz a sua própria sessão e chama funções `app_api_*` que só a chave de serviço pode correr.

1. Corre `supabase/75-app-api.sql` (precisa do 73 e do 74). Teste: `supabase/testes/75.test.sql` (acaba com `RESULTADO: …`, nada fica gravado).
2. Publica `supabase/functions/app-api` com «Verify JWT» **desligado**.
3. Segredos: os da Twilio (iguais aos da `app-mensagens`) e `SMS_MODO=real` para os códigos saírem a sério. Até lá só os números em `TELEFONES_TESTE` (separados por vírgulas) recebem código, e o código vem na resposta (`codigo_teste`). Para Apple e Google: `APPLE_CLIENT_IDS` (o identificador da app iOS) e `GOOGLE_CLIENT_IDS` (os identificadores OAuth da app), separados por vírgulas.

- **Entrar** (decisão de 30/12: as duas formas): telemóvel + código de 6 algarismos por SMS (10 minutos, 5 tentativas, 3 códigos por telemóvel e 10 por endereço por hora); ou conta Apple/Google, que na primeira vez pede o telemóvel uma vez (código por SMS) para ligar à ficha do cliente (`app_identidades`). A sessão dura 90 dias e renova-se com o uso; na base de dados só fica a impressão digital (`app_sessoes.token_hash`).
- **Pedidos** (`POST`, corpo JSON com `acao`; a sessão vai no cabeçalho `x-sessao`): sem sessão `catalogo`, `horas`, `pedir_codigo`, `entrar`, `entrar_apple`, `entrar_google`; com sessão `eu`, `perfil`, `marcar`, `desmarcar`, `espera`, `avaliar`, `reservar`, `pedido` (exportar/apagar), `dispositivo` (token do push) e `sair`.
- **Regras na base de dados:** horas livres de 15 em 15 minutos pelo horário de cada loja (`app_horario`: terça a sábado, 9:30 às 19:45, almoço 13:15 às 14:30; domingo e segunda fechadas), horas bloqueadas e marcações; pelo menos 15 minutos de antecedência; até 30 dias (`dias_marcar`); no máximo 2 marcações futuras (`max_marcacoes`); à 3.ª falta o cliente não marca pela app; desmarcar a menos de 1 h conta como falta e a vaga vai para a lista de espera; corte concluído dá os pontos de «corte»; cada corte pode ser avaliado uma vez.

### 3z-zk. App da barbearia: envio das mensagens aos clientes (v1.75)

As mensagens que o back office põe na fila (`app_mensagens`) passam a sair: lembrete na véspera, desmarcações, mudanças de hora, vagas da lista de espera e parabéns.

1. Corre `supabase/74-app-mensagens-envio.sql` (precisa do 73). Teste: `supabase/testes/74.test.sql`. Cria `app_mensagens_reservar` (só a chave de serviço) e `app_relogio`, agendado com pg_cron a cada 10 minutos: chama `app_tique()` (lembretes e parabéns na hora configurada) e, se houver mensagens por enviar, chama a função.
2. Publica `supabase/functions/app-mensagens` com «Verify JWT» **desligado** (verifica ela própria: `segredo_webhook` da base de dados, ou sessão de CEO/administração para `estado` e `teste`).
3. Segredos da função: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` e `TWILIO_FROM` (remetente) ou `TWILIO_MESSAGING_SERVICE_SID`. **`SMS_MODO=real` liga o envio a sério**; sem ele nada sai (as mensagens ficam «enviadas» com ref `teste`). `SMS_MAX_DIA` (por omissão 400) limita os SMS por dia.
- Regras (`regras.ts`, testes em `regras.test.ts` com `deno test`): SMS só das 9:00 às 21:00 de Lisboa (o resto fica para as 9:00); sem acentos e no máximo 160 caracteres (1 segmento); só telemóveis; quem não tem a app recebe por SMS só o que é serviço (novidades e respostas não vão por SMS); 3 tentativas.
- Push na app: entra quando a app existir (registo dos telemóveis em `app_dispositivos`).
- Na Central, Avisos → «Mensagens aos clientes» mostra o que está por enviar, o que saiu e o que falhou.

### 3z-zj. App da barbearia: back office (v1.74)

Área nova «App da barbearia» (`#appbar`), só para a equipa da empresa (CEO e administração, `e_gestor()`). O responsável de loja não a vê: continua com funcionários e stock em Lojas. É a parte da Central que vai gerir a app dos clientes; até a app sair, serve para marcar por telefone.

- **Base de dados:** `supabase/73-app-barbearia.sql` cria as tabelas `app_*` (barbeiros, serviços e preços por loja, cortes, prémios, pontos, destaques, configuração, clientes, marcações, horas bloqueadas, lista de espera, avaliações, reservas, pedidos de dados, avisos, mensagens por enviar e registo). Duas marcações do mesmo barbeiro não se sobrepõem (restrição `exclude using gist`). RLS: só `e_gestor()` + `membro_ativo`; nada para `anon`. As ações (marcar por telefone, desmarcar, desmarcar o dia, mudar a hora, faltas, perdoar, pontos, responder, avisos, reservas) são funções `app_*` SECURITY DEFINER que verificam `e_gestor()` e escrevem em `app_registo`.
- **Correr:** colar o script no SQL Editor do Supabase. Pode correr outra vez sem estragar nada. Teste: `supabase/testes/73.test.sql` (acaba com `RESULTADO: …`, nada fica gravado).
- **Mensagens aos clientes:** as funções só põem mensagens em `app_mensagens` (canal `app` para quem tem a app, `sms` para quem não tem). O envio (push e SMS) e o agendamento de hora a hora de `app_tique()` (lembrete na véspera e parabéns no aniversário) ficam para uma função do servidor seguinte.
- **Regras:** falta = não aparecer ou cancelar a menos de 1 h; contam 12 meses; à 3.ª o cliente paga antes. No máximo 2 novidades por semana. Aniversário só com dia e mês, opcional.
- **Ecrãs** (`js/appbar.js`): Marcações (grelha do dia por barbeiro, todas as lojas, lista de espera, horas bloqueadas), Clientes (ficha, faltas, pontos, aniversário, pedidos RGPD), Avaliações, Avisos (com os automáticos), Conteúdo da app, Reservas, Números e Quem fez o quê. Modo `?demo`: `js/appbar-demo.js` (dados inventados, no navegador).

### 3z-zd. Código do colega e sorteio (eventos, v1.68)
1. Corre `supabase/70-eventos-codigo-colega.sql` e publica a função `woo` atualizada.
- Num evento com o código do colega ligado (`ev_eventos.colega_ativo`, desconto em `colega_pct`, 5 % no The Real Cut), cada encomenda de bilhetes do site recebe um código próprio (ex.: `COLEGA-7K2QX`). A função `woo` cria-o no site como cupão (só para os bilhetes do evento, não junta com outros códigos, acaba no dia a seguir ao evento), no relógio de 10 em 10 minutos, antes de enviar os bilhetes.
- O código aparece no email dos bilhetes e na página do bilhete («Venha com um colega», com botão para copiar e quantos colegas já o usaram).
- A função guarda os códigos usados em cada encomenda (`ev_pedidos.cupoes`). **Eventos → Sorteio** (direção): cada encomenda com os titulares, o código, os colegas que trouxe e as entradas no sorteio (bilhetes válidos + colegas).
- Cupões do The Real Cut criados à mão no site (28/12): RUBEN10, HELDER10, RICKY10, DIOGO10, DANIEL10, ACADEMY10 (10 %) e GRUPO4 (4 bilhetes pelo preço de 3; a regra dos 4 bilhetes está em `wp-content/mu-plugins/central26-trc-cupoes.php`).

### 3z-zc. «Confirmado» para partilhar (página do bilhete, v1.67)
- Cada bilhete com nome tem o botão **Partilhar que vou**: a página cria no próprio telemóvel uma imagem de story (1080 × 1920) com a imagem do evento, «CONFIRMADO», o nome do titular, a fase (com a cor da fase), o número do bilhete, a data, a hora e o local. No telemóvel abre a partilha (Instagram, WhatsApp…); no computador descarrega o PNG.
- A imagem **não leva o QR nem o código**, que só servem para a entrada. Nada sai do aparelho: a imagem é feita no navegador.
- Os posts do evento (aviso da subida de preço e contagem decrescente) estão no canvas «The Real Cut: Barbeiro confirmado».

### 3z-zb. Comercial mais simples: Hoje, registo rápido e aprovar em sequência (v1.66)
1. Corre `supabase/69-crm-resultado-contacto.sql` (coluna `resultado` nos contactos do CRM).
- **Hoje** é o primeiro separador do Comercial: seguimentos com data de hoje ou atrasados, propostas da Prospeção por aprovar, clientes a contactar (reposição) e o «Abordar hoje», tudo numa página. Proformas, Loja online, Simulador 26 Tech e Importar passaram para **Mais**.
- **Como correu?** Em cada contacto escolhe-se o resultado com um toque: Fez encomenda, Interessado, Pediu catálogo ou preços, Sem resposta, Voltar a contactar, Marcou visita ou Não interessado. Aparece na ficha do cliente, depois de enviar um WhatsApp na lista «Clientes a contactar», em «Registar» nos seguimentos e em «Feita» no «Abordar hoje».
  - **Fez encomenda** regista o contacto, passa o cliente a «Cliente» e abre logo a encomenda nova com o cliente preenchido.
  - Sem resposta marca «Tentar outra vez» daqui a 2 dias úteis; Interessado, «Voltar a falar» daqui a 3; Pediu catálogo, «Enviar catálogo ou preços» hoje; Voltar a contactar e Marcou visita pedem a data.
  - O registo completo (notas, próximo passo e tarefa) continua na ficha, em «Registo completo».
- **Prospeção:** a proposta aberta mostra «Proposta X de N por aprovar». Depois de rejeitar, de enviar o email ou de carregar em «Já enviei», abre logo a seguinte. «Saltar para a seguinte» passa à frente sem decidir.

### 3z-za. WhatsApp no computador (v1.65)
- No computador, o primeiro clique num botão «WhatsApp» pergunta como se abre: **App do WhatsApp** (abre a app do computador, mesmo que esteja fechada, sem abrir separadores) ou **WhatsApp Web** (abre sempre no mesmo separador, em vez de um novo por cada envio). A escolha fica guardada nesse computador e muda-se em **Mais → WhatsApp neste computador**.
- No telemóvel nada muda: abre a app do WhatsApp.
- Uma página web não consegue ver se a app do WhatsApp está aberta no computador; por isso a Central pergunta uma vez em vez de adivinhar.

### 3z-z. Aviso das pendências e resumo da semana (v1.64)
1. Corre `supabase/68-avisos-pendentes-resumo-semana.sql`.
- **Toda a gente:** nos dias úteis, às 9h, uma notificação no telemóvel e no computador com as tarefas em atraso e as de hoje, e a mais atrasada pelo nome. Na Logística conta também as encomendas por preparar. Só chega quando há alguma coisa. Em **Mais → Quando recebo avisos** cada pessoa desliga o aviso ou muda a hora.
- **CEO:** à segunda-feira, às 8h, o resumo da semana anterior: tarefas concluídas e em atraso (por pessoa), encomendas novas e entregues, loja online, leituras de caixa das barbearias e stock a repor.
- As notificações só chegam aos aparelhos onde a pessoa tocou em **Ativar**. Enquanto não o fizer, o Início mostra um convite para ativar nesse aparelho (pode adiar 7 dias).
- Para testar com uma pessoa, no SQL Editor: `select public.avisos_pendentes('<id do perfil>');` ou `select public.resumo_semanal('<id do perfil>');`.

### 3z-y. Ler caixas com a câmara (Stocks, v1.63)
1. Corre `supabase/67-stocks-codigos-barras.sql` (colunas `ean`, `codigo_caixa` e `unidades_caixa` nos produtos do stock).
- Em cada produto do stock: **Código de barras** (do produto), **Código da caixa** (se a etiqueta da caixa tiver outro) e **Unidades por caixa**.
- **Stocks → Ler caixa** abre a câmara: lê códigos de barras (EAN, Code 128, ITF) e QR. Ao ler, mostra o produto, quantas caixas e quantas unidades por caixa; carregas em **Dar entrada** e o stock sobe. Se a etiqueta for GS1 com a quantidade (37), a quantidade vem da própria etiqueta.
- Também funciona com um leitor de mão (USB ou Bluetooth): escreve o código no campo em baixo e carrega em Enter.
- No Android usa o leitor do próprio Chrome; no iPhone usa a ZXing guardada na Central (`vendor/zxing-library-0.21.3.min.js`, licença Apache 2.0).

### 3z-x. Destaques na página inicial e secções de tarefas (v1.62)
1. Corre `supabase/66-destaques-secoes.sql` no SQL Editor (cria a tabela `ini_destaques`, o espaço privado de imagens `destaques` e a coluna `secao` das tarefas).
- **Destaques:** a direção publica na página inicial uma imagem (JPG ou PNG, reduzida para 1600 px) com título, texto, link e data até quando aparece. Toda a equipa vê, incluindo as contas com acesso limitado. Botão **Tirar** para retirar.
- **Secções:** cada tarefa pode pertencer a uma secção (ex.: «The Real Cut»), que junta tarefas de várias marcas e pessoas. A secção escolhe-se no painel da tarefa ou ao criar; a página inicial mostra as secções com o progresso e o link `#secao-the-real-cut` abre a lista da secção.

### 3z-w. Grooms no Comercial (v1.61)

- No Comercial, o seletor de marca tem **Grooms**, ao lado de TwentySix e 26 Tech. Mostra só as fichas marcadas como Grooms (os pedidos do site grooms.pt entram assim, pela função `grooms-pedido`) e abre na lista de leads.
- Os leads da Grooms deixam de aparecer na vista TwentySix. Na ficha do cliente, a marca pode ser Grooms, e as tarefas criadas a partir dessas fichas ficam com a cor da Grooms.
- Responsável de loja com acesso limitado (v1.61.1): continua a ter **Loja** no menu (stock, pedidos e leitura de caixa da sua loja) e a Rotina da loja em Regras e prémios; não vê o Assistente, a Agenda, a Equipa nem «Quem fez o quê». É assim que ficam as contas dos responsáveis das barbearias.
- Encomendas: o preço da tabela aparece também quando o artigo é escolhido pelo nome do stock (ex.: «Mist · Cera 100 ml»), pelo código do MultiXop do produto (v1.60.1).

### 3z-u. Totais como na fatura e encomendas por chegar (v1.59)
- **Totais iguais aos do MultiXop** (`supabase/63-totais-como-fatura.sql` e `js/proformas.js`, `linhaFatura`). O MultiXop parte do preço com IVA arredondado ao cêntimo (9,97 → 12,26). Cada linha é a quantidade vezes esse preço; os descontos aplicam-se à linha com IVA, arredondada ao cêntimo; o valor sem IVA de cada linha sai dividindo pelo IVA. A soma das linhas dá o total.
  - Exemplo real: 17 ceras a 9,97 € davam 208,47 € na Central e 208,42 € na fatura. Agora dão 208,42 € (169,44 € + 38,98 € de IVA).
  - O desconto de influencer bate com o SAF-T, por exemplo 85,2195 € na linha de 9 unidades.
  - Vale para as proformas, a Nova encomenda e o detalhe da venda. As proformas já faturadas ficam como estavam.
- **Stocks → Por chegar** (`supabase/64-stocks-por-chegar.sql`, tabela `stk_encomendas`), pedido do Samuel.
  - Quando se encomenda ao fornecedor ou ao laboratório, regista-se no produto a quantidade e o dia previsto de chegada. Por omissão, esse dia é o prazo de fabrico do produto.
  - Não conta como stock: aparece à parte («+N por chegar»), numa secção na página e no cartão de cada produto.
  - «Chegou tudo» ou «Chegou só parte» dá entrada no stock com um movimento normal. A parte que falta fica a caminho.
  - A sugestão «Encomendar ao laboratório» conta com o que já vem a caminho, por isso não sugere a mesma encomenda duas vezes.
  - Escrita só pelas funções `stk_encomenda_*`, para quem vê os Stocks.
  - Teste: `supabase/testes/64.test.sql`. Resultado esperado: criada chega+30d stock_igual=true | parcial: estado=a_caminho falta=30 stock+20 | resto: estado=recebida recebidas=50 stock+50 | cancelar_fechada=recusado | insert_direto=recusado | logistica_le=1 | outro_le=0 | outro_cria=recusado | anon=recusado.

### 3o. Seguros e viaturas
1. SQL Editor → **New query** → cola o conteúdo de `supabase/15-seguros-viaturas.sql` → **Run**.
2. Na app: **Seguros e viaturas** → **Viaturas** → **Nova viatura** (com as datas que já souberes) e **Prazos** → **Novo prazo** para os seguros da empresa (multirriscos, acidentes de trabalho…).
3. A Central avisa no telemóvel quando faltam os dias escolhidos em cada prazo (30 por defeito nos seguros), na última semana, na véspera, no próprio dia e, se passar, uma vez por semana até ser marcado como **Renovado** ou **Feito**. Recebem o responsável do prazo e o da viatura; em **Avisos** (direção) escolhes quem recebe também todos os avisos e a hora.

### 4. Primeira conta
1. Supabase → **Authentication** → **Users** → **Add user** → **Create new user**. Usa o teu email e uma palavra-passe forte, com **Auto Confirm User** ligado.
2. **SQL Editor**: cola `supabase/primeiro-acesso.sql`, troca `COLOCA-AQUI-O-TEU-EMAIL` pelo teu email e carrega em **Run**.

### 5. Publicar o site
GitHub → repositório → **Settings** → **Pages** → **Source: Deploy from a branch** → **main** / **(root)** → **Save**. Passados 1 a 2 minutos fica em https://centraaal26.github.io/central26/.

### 6. Criar a equipa
1. Entra na app → **Equipa** → **Adicionar empregado**.
2. Começa pelo Marcos Maia, com o papel **CEO**. Depois adiciona o Samuel (Administração) e os restantes.
3. A app mostra uma palavra-passe temporária. Entrega-a pessoalmente a cada pessoa.

### 7. Instalar nos telemóveis
- **Android (Chrome):** menu ⋮ → **Instalar app**.
- **iPhone (Safari, iOS 16.4 ou mais recente):** Partilhar → **Adicionar ao ecrã principal**.

Depois, em cada telemóvel: **Mais** → **Ativar neste aparelho** → **Enviar notificação de teste**.

## Estrutura

```
index.html · manifest.webmanifest · sw.js   página, instalação e notificações
css/app.css                                 aspeto
js/app.js                                   ecrãs e interações
js/api.js                                   ligação ao Supabase
js/demo.js                                  modo de demonstração (?demo)
js/crm.js · js/chat.js · js/agenda.js       Comercial, Mensagens e Agenda
js/logistica.js · js/geo.js                 Logística, moradas no mapa e rotas
js/mapa.js · geo/                           mapa do Comercial e limites CAOP 2025 (DGT), simplificados
js/auditoria.js                             registo da auditoria aos sites e plano semanal
js/fornecedores.js · js/xlsx.js             fornecedores, pedidos de orçamento e leitura de Excel
js/financeiro.js                            faturação e custos por mês (folhas da Ondina & Maia)
js/marketing.js                             calendário de publicações, ideias e documentos do Marketing
js/stocks.js                                stocks da TwentySix: quantidades, movimentos e avisos de reposição
js/prazos.js                                seguros e viaturas: datas, avisos antes do dia e histórico
js/academy.js · js/academy-regioes.js      26 Academy: formandos, formações e estatística por região (concelhos e NUTS II)
supabase/functions/academy-sincronizar/     leitura automática da Secretaria Online da 26 Academy (só leitura)
js/relatorio.js · supabase/functions/relatorio-mensal/  relatório mensal da direção (na app e por email no dia 1)
js/vida.js                                  ilustrações de cada área, números que contam e gráficos que crescem ao abrir uma página
js/resultados.js                            Financeiro: resultados por área, loja e barbeiro, divisão dos custos gerais e exportação para Excel
js/estatisticas-bar.js · js/booknetic.js    estatísticas das barbearias a partir da exportação do Booknetic (lida no navegador, só números)
js/lojas.js                                 lojas: stock de consumíveis, pedidos da semana, trocos, manutenção e aluguer de cadeiras
js/appbar.js · js/appbar-demo.js            app da barbearia: back office das marcações, clientes, avisos e conteúdo da app (e a versão de demonstração)
supabase/functions/app-mensagens/          envio das mensagens da app aos clientes (SMS pela Twilio; push quando houver app)
js/proformas.js                             Comercial: proformas, escalões de preço, tarefa para faturar e passagem à Logística
js/ferramentas.js                           Financeiro: caixa, simulador de preços e comissões, previsão de tesouraria, desempenho e resumos dos barbeiros
js/prospecao.js                             prospeção: propostas do agente, aprovação e envio, barbearias, rotas, balanços
js/prospecao-importar.js                    leitura do Excel da base de prospeção
supabase/functions/prospecao/index.ts       agente de prospeção (pesquisa semanal, propostas com IA, envio de emails)
js/pesquisa.js                              pesquisa global (Ctrl/⌘ + K), também no servidor
js/offline.js                               sem rede: dados guardados no aparelho, alterações por enviar, conflitos
js/fiabilidade.js                           comentários e histórico nas fichas, reciclagem, avisos e cópias automáticas
supabase/functions/copia-seguranca/index.ts cópia de segurança automática semanal
js/assistente.js                            assistente de IA (conversas, sugestões por departamento, utilização)
js/dados.js · js/modelos.js                 marcas, períodos, regras e modelos
supabase/schema.sql                         tabelas, permissões e automatismos
supabase/functions/                         funções de servidor
```

A chave em `js/config.js` é a chave **publishable**, pública por natureza. **Nunca** coloques neste repositório a chave secret / service_role nem a palavra-passe da base de dados.

### Eventos: porta, vendas e inquérito (v1.55, script 56)

- **Como chegar:** morada, link do mapa, estacionamento e contacto (Eventos → Definições) aparecem no email, no lembrete e na página dos bilhetes.
- **Lembrete na véspera** (a partir das 10h) e **inquérito no dia seguinte** (a partir das 11h, só a quem entrou): seguem sozinhos pelo relógio da função «woo» (`ev_por_avisar`), só para encomendas do site; o email do cliente é lido da encomenda no momento. Desligam-se por evento.
- **Convites** (direção): bilhetes sem custo com nome, enviados por email (o endereço não fica guardado) ou pelo link.
- **Venda à porta** (direção e porteiros): bilhetes na hora, com entrada já dada se se quiser, QR com o link para o cliente guardar, e a tarefa de faturar para quem fatura.
- **Porta sem internet:** o leitor guarda no telemóvel a lista do evento com o resumo SHA-256 de cada código (nunca o código), valida sem rede e envia as entradas quando a rede volta (`ev_sincronizar`); entradas repetidas noutro telemóvel aparecem como conflito. A lista é apagada 2 dias depois do evento.
- **Ao vivo:** entradas por hora, por fase e as últimas entradas, atualizadas em tempo real (`ev_entradas_log`) em todos os telemóveis.
- **Vendas** (direção): receita, vendas por dia, por fase e origem, por forma de pagamento (`ev_vendas`; a equipa não lê os valores).
- **Aviso de venda:** cada compra no site manda uma notificação à direção.
- **Códigos curtos (script 57):** 8 caracteres sem símbolos que se confundem (2-9 e A-Z sem I, L, O, U), mostrados como «7K4M 9QXD»; à porta aceita minúsculas, espaços e hífenes (`ev_codigo_lido`). O QR leva «C26-» + o código.
- **Desenho dos bilhetes (script 58):** segue o cartaz do Gonçalo (PSD): imagem de topo com o logótipo e a cadeira, linhas de data, hora e local em maiúsculas, nome da fase na cor do cartaz (`ev_eventos.cores_fases`), logótipo do evento em preto no PDF (`ev_eventos.logo`). Letra PT Sans Narrow e PT Sans (licença OFL, em `fonts/`): o cartaz usa Myriad Pro Condensed, que é da Adobe e não se pode publicar num site; a PT Sans Narrow é quase igual. Cantos vivos e QR com módulos redondos (correção de erros Q), igual na página, no email, no PDF e na Central.
- **Página dos bilhetes noutro endereço:** `PAGINA_BILHETES` em `js/config.js` e o segredo `BILHETES_PAGINA` da função «woo».

### Acesso de programador (script 55)

`perfis.dev` (só se muda na base de dados) dá a quem mantém a Central, com a sessão confirmada pelo código, o que só o CEO podia na gestão de contas: repor a palavra-passe e mudar o perfil do CEO, dar o papel de CEO, desativar ou reativar a conta do CEO. Em Equipa → pessoa, aparece ainda «Repor verificação em 2 passos» para contas da direção (telemóvel perdido). O CEO continua a poder gerir a conta do programador. O script 54 deixa qualquer pessoa guardar a palavra-passe nova na primeira entrada, antes do código.

### Encomendas do Comercial com preços, ofertas e entrega (v1.56, script 59)
- **Nova encomenda** (Logística ou ficha do cliente): morada em campos separados (rua e número, código postal, localidade) e email.
  Um cliente que ainda não existe fica guardado no Comercial com estes dados; num cliente que já existe, a Central só preenche o que lhe falta.
- **Tipo de cliente** (barbearia, distribuidor, influencer, embaixador) e **preço** (escalão): os preços vêm da tabela das proformas
  (Comercial → Proformas → Tabela de preços) e a encomenda mostra o total como numa fatura (subtotal, desconto, IVA e total).
  O preço de cada artigo pode ser mudado à mão. Os preços ficam guardados nos artigos (`itens[].preco`) e o resumo em `log_encomendas.venda`.
- **Ofertas**: artigos que vão de oferta (`itens[].oferta`), preparados pela Logística com o resto.
- **Quem entrega**: a Logística, o próprio comercial («Entrego eu»), a Nacex ou o cliente levanta. O comercial pode pôr-se a si próprio
  como quem entrega (ou tirar-se) em qualquer altura; a Logística recebe sempre o aviso de encomenda nova.
- **Novo cliente ou lead** (Comercial): email, morada, código postal, NIF e tipo de cliente.
