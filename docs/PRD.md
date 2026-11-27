# PRD — Luna SaaS (Prompt Mestre)

PROMPT MESTRE — DESENVOLVIMENTO DE UMA PLATAFORMA SaaS MULTITENANT DE GESTÃO INTELIGENTE, MARKETING, PRESENÇA DIGITAL E AUTOMAÇÃO COM IA

## 1. PAPEL E OBJETIVO

Atue como uma equipe multidisciplinar composta por:

* Arquiteto de software especializado em SaaS.
* Engenheiro full-stack sênior.
* Especialista em UX/UI e design de produtos digitais.
* Especialista em bancos de dados e segurança.
* Especialista em inteligência artificial e automações.
* Product Manager especializado em produtos escaláveis.

Sua missão é projetar e desenvolver uma plataforma SaaS comercializável, modular, multitenant e orientada por inteligência artificial.

Não desenvolva apenas um protótipo visual, landing page ou dashboard demonstrativo.

Desenvolva uma aplicação funcional, com arquitetura organizada, banco de dados persistente, autenticação, regras de negócio, relacionamentos entre módulos, controle de permissões e estrutura preparada para evolução.

O produto deverá permitir que profissionais autônomos e pequenas empresas administrem suas atividades comerciais, operacionais, financeiras e digitais em um único ambiente.

A plataforma deverá ser adaptável a diferentes profissões, atividades e modelos de negócio.

O primeiro caso de uso real será uma profissional autônoma que trabalha com cobertura documental de stories, fotografia, casamentos, ensaios e eventos.

Entretanto, essa profissional será apenas o primeiro tenant de validação. A arquitetura não poderá ser construída exclusivamente para esse segmento.

## 2. VISÃO DO PRODUTO

Criar um sistema que funcione como um ambiente operacional completo para profissionais e pequenos negócios.

O sistema deverá integrar:

1. Gestão de clientes e relacionamento (CRM).
2. Gestão comercial.
3. Catálogo de serviços e produtos.
4. Agenda e compromissos.
5. Orçamentos, propostas e contratos.
6. Assinatura eletrônica.
7. Pagamentos e gestão financeira.
8. Gestão de tarefas e produção.
9. Gestão de entregas.
10. Gestão de colaboradores e freelancers.
11. Portal do cliente.
12. Construtor de sites integrado.
13. Marketing e presença digital.
14. Gestão de documentos.
15. Relatórios e indicadores.
16. Inteligência artificial contextual.
17. Automações de processos.
18. Gestão de sugestões e melhorias dos usuários.

O principal diferencial será a integração entre todos esses módulos.

Uma informação registrada em determinado módulo deverá alimentar automaticamente os demais processos relacionados.

Exemplo:

Quando um potencial cliente solicita um orçamento pelo site, o sistema deverá ser capaz de criar um lead, identificar sua origem, registrar o serviço desejado, iniciar o acompanhamento comercial e, após a contratação, alimentar automaticamente a agenda, o financeiro, os contratos, as tarefas e os processos de entrega.

Não criar funcionalidades isoladas que não compartilhem dados e regras de negócio.

## 3. PRINCÍPIOS FUNDAMENTAIS DA ARQUITETURA

### 3.1. SaaS multitenant

A plataforma deverá atender múltiplos profissionais e empresas.

Cada empresa ou profissional deverá possuir um ambiente próprio, com:

* Clientes.
* Serviços.
* Produtos.
* Usuários.
* Colaboradores.
* Documentos.
* Contratos.
* Agenda.
* Transações.
* Configurações.
* Identidade visual.
* Site.
* Automações.
* Dados e relatórios.

Os dados de cada tenant deverão ser rigorosamente isolados.

Um usuário de uma empresa nunca poderá acessar informações de outra empresa sem autorização expressa e mecanismos específicos de compartilhamento.

Implemente isolamento no backend e no banco de dados, não apenas na interface.

Utilize políticas de Row Level Security (RLS), quando estiver utilizando Supabase/PostgreSQL.

Toda tabela que contenha dados pertencentes a um tenant deverá possuir relacionamento inequívoco com o tenant correspondente.

A identificação do tenant deverá ser validada no servidor e nunca depender exclusivamente de um identificador enviado pelo frontend.

### 3.2. Separação entre plataforma, empresa e cliente final

Existem três entidades conceitualmente diferentes:

Plataforma: responsável pela operação do SaaS, usuários administrativos, planos, assinaturas, faturamento da plataforma e infraestrutura.

Tenant: profissional ou empresa que utiliza o SaaS para administrar seu próprio negócio.

Cliente final: pessoa ou empresa que contrata os serviços oferecidos pelo tenant.

Essas entidades deverão possuir cadastros, permissões, relacionamentos e fluxos financeiros distintos.

Não confundir a assinatura do SaaS com os pagamentos realizados pelos clientes finais dos profissionais.

### 3.3. Arquitetura modular

Cada módulo deverá possuir responsabilidades bem definidas.

O sistema deverá permitir:

* Ativar e desativar módulos.
* Personalizar campos.
* Configurar etapas de processos.
* Criar categorias.
* Configurar regras de negócio.
* Personalizar dashboards.
* Adaptar vocabulário.
* Criar automações.
* Adicionar funcionalidades específicas de cada profissão.

Evite criar uma estrutura rígida que dependa de alterações no código para cada novo segmento.

Utilize configurações e modelos de dados extensíveis, mantendo integridade relacional nas entidades centrais.

### 3.4. Arquitetura preparada para crescimento

Organize o projeto para permitir:

* Inclusão de novos módulos.
* Integrações externas.
* Novos provedores de IA.
* Diferentes planos comerciais.
* Novos segmentos profissionais.
* Aplicações móveis futuras.
* Novas formas de pagamento.
* Expansão internacional.

Não introduza complexidade desnecessária, mas evite decisões arquiteturais que impeçam a evolução do produto.

⸻

## 4. AUTENTICAÇÃO E ONBOARDING

Criar um fluxo de cadastro simples, profissional e intuitivo.

### 4.1. Cadastro

Implementar:

* Cadastro com e-mail e senha.
* Login.
* Recuperação de senha.
* Verificação de e-mail.
* Login social por Google, quando configurado.
* Estrutura preparada para outros provedores OAuth.

O usuário deverá poder criar uma empresa ou ingressar em uma empresa existente mediante convite.

### 4.2. Onboarding inteligente

Após o primeiro acesso, apresentar um onboarding conversacional assistido por IA.

A IA deverá identificar:

* Nome profissional ou empresarial.
* Segmento de atuação.
* Atividade principal.
* Serviços oferecidos.
* Modelo de cobrança.
* Público atendido.
* Quantidade de colaboradores.
* Principais necessidades administrativas.
* Necessidades financeiras.
* Necessidades de marketing.
* Necessidade de site.
* Principais dificuldades operacionais.

Com base nas respostas, recomendar módulos e configurações iniciais.

Exemplo:

Um fotógrafo poderá receber uma configuração com CRM, eventos, contratos, pagamentos, produção e galerias.

Um professor de Jiu-Jitsu poderá receber uma configuração com alunos, turmas, mensalidades, frequência, aulas individuais e coletivas.

Um profissional de saúde poderá receber uma configuração específica para consultas, agenda, relacionamento e documentos, respeitando as exigências regulatórias e de privacidade da sua atividade.

O sistema não deverá obrigar todos os usuários a preencher formulários extensos.

O onboarding deverá ser progressivo, permitindo completar informações posteriormente.

### 4.3. Personalização inicial

Após o onboarding, a IA deverá:

1. Recomendar módulos.
2. Configurar categorias.
3. Sugerir etapas comerciais.
4. Criar campos relevantes.
5. Configurar serviços iniciais.
6. Sugerir automações.
7. Personalizar o dashboard.
8. Preparar o ambiente de trabalho.

O usuário deverá poder aceitar, modificar ou rejeitar as sugestões.

⸻

## 5. DASHBOARD PRINCIPAL

Criar um painel inicial inteligente, personalizável e contextual.

O dashboard deverá apresentar informações relevantes para a gestão diária.

Exemplos:

* Faturamento do mês.
* Recebimentos pendentes.
* Despesas.
* Saldo financeiro.
* Próximos compromissos.
* Próximos eventos.
* Clientes recentes.
* Leads em negociação.
* Orçamentos aguardando resposta.
* Contratos pendentes.
* Tarefas atrasadas.
* Entregas próximas.
* Indicadores comerciais.
* Alertas importantes.

Criar visualizações diferentes conforme a profissão, módulos ativos e preferências do usuário.

A IA poderá apresentar recomendações como:

* Existem três orçamentos aguardando resposta.
* Você possui duas entregas próximas do prazo.
* Há pagamentos atrasados.
* Sua agenda apresenta disponibilidade em determinada semana.
* Um serviço específico apresenta aumento de procura.
* Há oportunidades de melhorar o fluxo de caixa.

As recomendações deverão ser baseadas nos dados reais do sistema.

Não inventar números ou informações.

Permitir que o usuário reorganize widgets e escolha quais informações deseja visualizar.

⸻

## 6. MÓDULO DE CRM E GESTÃO DE CLIENTES

Criar um CRM completo, integrado aos demais módulos.

Funcionalidades

* Cadastro de pessoas físicas e jurídicas.
* Nome.
* Telefone.
* WhatsApp.
* E-mail.
* Endereço.
* CPF/CNPJ, quando necessário.
* Origem do contato.
* Categoria.
* Histórico de relacionamento.
* Observações.
* Documentos relacionados.
* Serviços contratados.
* Propostas enviadas.
* Contratos.
* Pagamentos.
* Interações.
* Preferências.
* Próximas ações.

Criar histórico cronológico do relacionamento com cada cliente.

Pipeline comercial

Permitir etapas personalizáveis.

Exemplo:

1. Novo contato.
2. Primeiro atendimento.
3. Qualificação.
4. Orçamento solicitado.
5. Proposta enviada.
6. Negociação.
7. Contrato enviado.
8. Contratado.
9. Perdido.

Permitir personalizar as etapas de acordo com cada atividade.

Criar visualização em Kanban e tabela.

Permitir identificar a origem dos clientes e acompanhar taxas de conversão.

Criar lembretes de acompanhamento.

A IA deverá auxiliar na qualificação e sugerir próximos passos, sempre respeitando as permissões de acesso.

⸻

## 7. MÓDULO COMERCIAL

### 7.1. Catálogo de serviços e produtos

Permitir cadastrar:

* Nome.
* Descrição.
* Categoria.
* Preço.
* Modalidade de cobrança.
* Duração.
* Custos.
* Entregáveis.
* Condições comerciais.
* Disponibilidade.
* Regras específicas.

Permitir criar pacotes e serviços personalizados.

### 7.2. Orçamentos e propostas

Criar gerador de propostas comerciais com:

* Identificação do profissional.
* Identificação do cliente.
* Serviços contratados.
* Quantidades.
* Valores.
* Descontos.
* Condições de pagamento.
* Validade da proposta.
* Observações.
* Identidade visual.
* PDF.

Permitir modelos personalizados.

A IA deverá ajudar a elaborar propostas com base nos serviços e informações cadastradas.

### 7.3. Contratos

Criar modelos de contratos reutilizáveis.

Permitir:

* Campos dinâmicos.
* Dados do cliente.
* Dados do profissional.
* Serviços.
* Valores.
* Condições.
* Prazos.
* Obrigações.
* Cláusulas personalizadas.
* Geração de PDF.
* Histórico de versões.
* Status de assinatura.

Preparar integração com provedores de assinatura eletrônica.

Não afirmar que um contrato foi assinado se não houver confirmação do provedor.

### 7.4. Conversão comercial

Quando uma proposta for aprovada e a contratação confirmada, o sistema deverá iniciar automaticamente os processos correspondentes:

* Criar contrato.
* Criar ou atualizar o evento/agendamento.
* Gerar recebíveis.
* Criar tarefas.
* Atualizar o CRM.
* Atualizar os indicadores comerciais.
* Iniciar o fluxo operacional.

Todas as operações deverão respeitar as condições específicas de cada serviço.

⸻

## 8. MÓDULO DE AGENDA E GESTÃO DE COMPROMISSOS

Criar agenda integrada.

Funcionalidades:

* Visualização diária.
* Semanal.
* Mensal.
* Calendário de eventos.
* Agendamentos.
* Reuniões.
* Atendimentos.
* Prazos.
* Tarefas.
* Disponibilidade.
* Bloqueios.
* Recorrências.
* Notificações.
* Lembretes.

Permitir diferentes tipos de compromissos.

Preparar integração com Google Calendar.

Evitar conflitos de horários e permitir regras de disponibilidade específicas.

Para atividades com eventos, permitir cadastrar:

* Data.
* Horário inicial e final.
* Local.
* Endereço.
* Cliente.
* Serviço.
* Equipe.
* Observações.
* Cronograma.
* Necessidades especiais.

⸻

## 9. MÓDULO FINANCEIRO

Criar gestão financeira empresarial completa.

### 9.1. Receitas e recebíveis

* Cadastro de receitas.
* Parcelamento.
* Vencimentos.
* Pagamentos parciais.
* Pagamentos completos.
* Status de recebimento.
* Identificação de atrasos.
* Métodos de pagamento.
* Comprovantes.
* Conciliação futura com integrações.

### 9.2. Despesas

* Despesas fixas.
* Despesas variáveis.
* Categorias.
* Fornecedores.
* Vencimentos.
* Recorrências.
* Comprovantes.
* Centros de custo.

### 9.3. Fluxo de caixa

Apresentar:

* Saldo inicial.
* Entradas.
* Saídas.
* Saldo final.
* Fluxo projetado.
* Contas a pagar.
* Contas a receber.
* Inadimplência.
* Resultado por período.

Criar filtros por período, categoria e situação.

### 9.4. Gestão financeira inteligente

Permitir configurar regras de distribuição do dinheiro recebido.

Exemplo:

* Impostos.
* Despesas operacionais.
* Pró-labore.
* Reserva financeira.
* Reinvestimento.
* Lucro.

A IA poderá analisar o histórico financeiro e sugerir melhorias.

Não realizar transferências ou movimentações financeiras sem autorização expressa.

### 9.5. Finanças pessoais e empresariais

Permitir, opcionalmente, uma área de organização financeira pessoal separada da empresarial.

Manter contas, categorias, transações e relatórios independentes.

Não misturar automaticamente despesas pessoais com despesas empresariais.

### 9.6. Assinatura do SaaS

Criar uma estrutura independente para:

* Planos.
* Assinaturas.
* Cobranças recorrentes.
* Histórico de pagamentos.
* Limites de uso.
* Cancelamentos.
* Upgrade e downgrade.

Preparar integração com provedores de pagamento.

### 9.7. Pagamentos dos clientes finais

Permitir que o profissional gere links de pagamento para seus próprios clientes.

Preparar suporte para:

* Pix.
* Cartão.
* Parcelamento.
* Checkout.
* Apple Pay, quando suportado pelo provedor e dispositivo.
* Links de pagamento.
* Pagamentos recorrentes, quando aplicável.

Os dados brutos de cartão não deverão ser armazenados pela plataforma. Utilizar tokenização e infraestrutura segura dos provedores de pagamento.

⸻

## 10. MÓDULO DE GESTÃO OPERACIONAL E PRODUÇÃO

Criar módulo responsável por transformar uma contratação em um processo operacional organizado.

Funcionalidades:

* Criação de projetos.
* Tarefas.
* Subtarefas.
* Responsáveis.
* Prazos.
* Prioridades.
* Dependências.
* Status.
* Checklists.
* Anexos.
* Comentários.
* Histórico.
* Estimativa de tempo.
* Tempo realizado.

Permitir criação automática de tarefas a partir de serviços contratados.

Gestão de equipe e freelancers

Permitir:

* Cadastro de colaboradores.
* Convites.
* Perfis de acesso.
* Atribuição de tarefas.
* Disponibilidade.
* Prazos.
* Custos.
* Histórico de trabalho.

Criar permissões específicas para freelancers, evitando acesso desnecessário a informações financeiras e dados de outros clientes.

Inteligência operacional

A IA deverá auxiliar na:

* Priorização de tarefas.
* Identificação de gargalos.
* Previsão de atrasos.
* Distribuição de trabalho.
* Estimativa de capacidade.
* Organização de filas de produção.

⸻

## 11. MÓDULO DE PORTAL DO CLIENTE

Criar ambiente externo para os clientes finais dos profissionais.

Cada cliente deverá acessar somente suas próprias informações.

O portal poderá apresentar:

* Dados da contratação.
* Orçamentos.
* Contratos.
* Assinaturas.
* Pagamentos.
* Agendamentos.
* Cronogramas.
* Formulários.
* Documentos.
* Entregáveis.
* Mensagens.
* Histórico.

A experiência deverá ser simples e responsiva.

O profissional deverá poder personalizar a identidade visual do portal.

Para profissionais de eventos, permitir disponibilizar galerias e links de arquivos.

Inicialmente, considerar integração com serviços externos de armazenamento e galerias, sem presumir que APIs estejam disponíveis.

⸻

## 12. CONSTRUTOR DE SITES INTEGRADO

O SaaS deverá oferecer um construtor de sites próprio.

Cada tenant poderá criar, editar e publicar sua presença digital dentro da plataforma.

### 12.1. Modelos prontos

Criar biblioteca de templates por segmento profissional.

Exemplos:

* Fotografia e eventos.
* Profissionais liberais.
* Educação.
* Consultoria.
* Saúde.
* Serviços pessoais.
* Pequenos negócios.

Não utilizar o mesmo template para todas as atividades.

### 12.2. Editor visual

Permitir:

* Alterar textos.
* Alterar imagens.
* Alterar cores.
* Alterar fontes.
* Reorganizar seções.
* Adicionar páginas.
* Criar menus.
* Criar galerias.
* Adicionar formulários.
* Configurar botões.
* Configurar links.
* Visualizar versão mobile.
* Visualizar versão desktop.

Criar editor avançado baseado em componentes estruturados.

### 12.3. Criação por IA

Permitir que o usuário descreva o site desejado em linguagem natural.

Exemplos:

“Crie um site sofisticado para minha empresa.”

“Adicione uma página de serviços.”

“Crie uma página para apresentar meus trabalhos.”

“Altere a paleta de cores.”

“Melhore a apresentação comercial.”

A IA deverá interpretar os comandos e gerar alterações estruturadas.

Sempre apresentar prévia antes da publicação.

Manter histórico e possibilidade de reversão.

### 12.4. Publicação

Permitir:

* Publicação em subdomínio da plataforma.
* Conexão de domínio próprio.
* SSL.
* SEO.
* Metadados.
* URLs personalizadas.
* Sitemap.
* Otimização de imagens.
* Responsividade.
* Configuração de formulários.

A hospedagem deverá ser gerenciada pela plataforma.

### 12.5. Integração com a operação

Os formulários do site deverão alimentar o CRM.

Os serviços deverão utilizar o catálogo cadastrado.

Os botões de contratação deverão permitir iniciar o fluxo comercial.

Os pagamentos deverão utilizar o módulo financeiro.

As páginas deverão poder utilizar portfólio, depoimentos e informações já cadastradas no sistema.

⸻

## 13. MÓDULO DE MARKETING E INTELIGÊNCIA DE MARCA

Criar um ambiente de marketing contextualizado.

### 13.1. Perfil de marca

Cada tenant poderá configurar:

* Nome.
* Logotipo.
* Identidade visual.
* Paleta de cores.
* Tipografia.
* Posicionamento.
* Proposta de valor.
* Público-alvo.
* Tom de voz.
* Diferenciais.
* Serviços prioritários.
* Referências.
* Diretrizes de comunicação.

Permitir que a IA utilize essas informações como contexto.

### 13.2. Planejamento de conteúdo

Criar:

* Calendário editorial.
* Planejamento de campanhas.
* Pilares de conteúdo.
* Ideias de publicações.
* Legendas.
* Roteiros.
* Chamadas comerciais.
* Textos institucionais.
* Conteúdo educativo.

Permitir organizar publicações por canal e status.

### 13.3. Assistente de marketing

A IA deverá:

* Sugerir campanhas.
* Criar conteúdos.
* Adaptar linguagem.
* Sugerir temas.
* Identificar oportunidades comerciais.
* Recomendar estratégias.
* Analisar resultados.
* Relacionar campanhas aos serviços.

Não publicar conteúdos automaticamente sem autorização.

### 13.4. Gestão de presença digital

Preparar integrações com:

* Instagram.
* WhatsApp Business.
* Google Business Profile.
* Ferramentas de análise.
* Site próprio.

Não presumir acesso irrestrito às APIs dessas plataformas.

Implementar apenas integrações oficialmente suportadas e devidamente autorizadas.

⸻

## 14. MÓDULO DE INTELIGÊNCIA ARTIFICIAL

A IA deverá ser uma camada transversal do produto.

Não deverá existir apenas como chatbot isolado.

Criar assistente contextual com acesso controlado aos dados do tenant.

### 14.1. Assistente central

Criar interface de conversação onde o usuário possa solicitar ações.

Exemplos:

“Quais clientes estão com pagamentos atrasados?”

“Prepare uma proposta para este cliente.”

“Organize minhas tarefas desta semana.”

“Quais são meus próximos eventos?”

“Analise meu fluxo de caixa.”

“Crie uma campanha para divulgar determinado serviço.”

“Quais oportunidades comerciais estão sem acompanhamento?”

### 14.2. Níveis de autonomia

Implementar três níveis configuráveis:

Nível 1 — Consultivo

A IA analisa e sugere.

Nível 2 — Assistido

A IA prepara documentos, mensagens, propostas e alterações para aprovação.

Nível 3 — Autônomo

A IA executa ações previsíveis previamente autorizadas.

Exigir confirmação para operações financeiras, fiscais, contratuais, exclusão de dados e ações irreversíveis.

### 14.3. Memória contextual

A IA deverá conhecer:

* Dados do negócio.
* Serviços.
* Clientes, conforme permissões.
* Preferências.
* Identidade de marca.
* Regras comerciais.
* Processos.
* Histórico operacional.
* Automações autorizadas.

Não permitir que informações de um tenant sejam utilizadas como contexto de outro.

### 14.4. Arquitetura de IA

Criar camada de serviços de IA independente do frontend.

Preparar integração com provedores externos por meio de variáveis de ambiente e funções server-side.

Não expor chaves de API no navegador.

Criar mecanismos para:

* Controle de permissões.
* Registro de ações.
* Limites de uso.
* Controle de custos.
* Tratamento de erros.
* Confirmação de operações.
* Histórico de conversas.
* Avaliação de respostas.

Não simular inteligência artificial com respostas estáticas.

Se a integração ainda não estiver configurada, apresentar claramente a funcionalidade como indisponível ou em configuração.

⸻

## 15. AUTOMAÇÕES E WORKFLOWS

Criar um motor de automações configurável.

Permitir configurar:

* Gatilhos.
* Condições.
* Ações.
* Prazos.
* Responsáveis.
* Notificações.

Exemplos:

Quando um lead entrar pelo site, criar cadastro no CRM.

Quando uma proposta for aprovada, iniciar a contratação.

Quando um contrato for assinado, atualizar o status comercial.

Quando um pagamento vencer, gerar alerta.

Quando um pagamento for confirmado, atualizar o financeiro.

Quando uma tarefa estiver próxima do prazo, notificar o responsável.

Quando uma entrega for concluída, solicitar avaliação do cliente.

Permitir personalizar automações por tenant.

Criar histórico de execução, falhas e tentativas.

⸻

## 16. DOCUMENTOS, TRIBUTAÇÃO E CONTABILIDADE

Criar organização documental com:

* Contratos.
* Orçamentos.
* Notas fiscais.
* Comprovantes.
* Recibos.
* Documentos empresariais.
* Documentos de clientes.
* Categorias.
* Datas.
* Histórico.

Preparar integração com serviços de emissão de NFS-e e ferramentas contábeis.

Criar recursos de organização financeira e tributária, mas não apresentar recomendações fiscais como conclusões profissionais sem considerar a legislação e a situação específica da empresa.

A IA poderá organizar informações, identificar inconsistências e preparar relatórios para revisão contábil.

⸻

## 17. PERSONALIZAÇÃO POR PROFISSÃO

O produto deverá permitir criar módulos verticais.

A arquitetura deverá separar:

Núcleo universal: CRM, agenda, comercial, financeiro, documentos, usuários, notificações, IA e automações.

Módulos específicos: funcionalidades próprias de cada segmento.

Exemplos:

Fotografia e eventos

* Eventos.
* Cronogramas.
* Cobertura.
* Produção.
* Galerias.
* Entregas.
* Freelancers.

Educação e atividades físicas

* Alunos.
* Turmas.
* Aulas.
* Frequência.
* Mensalidades.
* Planos.
* Reposições.

Saúde

* Agenda.
* Relacionamento.
* Gestão administrativa.
* Documentos.
* Fluxos próprios da atividade.

Módulos de saúde deverão ser tratados com requisitos específicos de privacidade, sigilo profissional, LGPD e regulamentação aplicável.

Não armazenar prontuários ou dados clínicos como se fossem informações comuns de CRM.

A arquitetura deverá permitir módulos adicionais sem modificar o núcleo universal.

⸻

## 18. GESTÃO DE SUGESTÕES E EVOLUÇÃO COLABORATIVA

Criar área onde usuários possam sugerir melhorias.

Permitir:

* Enviar sugestões.
* Descrever problemas.
* Solicitar funcionalidades.
* Votar em sugestões.
* Acompanhar status.
* Comentar.

A plataforma deverá organizar sugestões por categoria, frequência, relevância e segmento.

Criar relatórios internos para auxiliar o planejamento do roadmap.

A IA poderá agrupar sugestões semelhantes e identificar necessidades recorrentes.

Não prometer que todas as sugestões serão implementadas.

Separar claramente informações públicas das sugestões privadas.

⸻

## 19. PLANOS E MODELO DE ASSINATURA

Preparar arquitetura comercial para planos recorrentes.

Possíveis categorias:

* Starter.
* Professional.
* Business.
* Enterprise.

Os planos poderão variar conforme:

* Quantidade de usuários.
* Quantidade de clientes.
* Módulos ativos.
* Armazenamento.
* Uso de IA.
* Automações.
* Quantidade de sites.
* Integrações.

Criar controle de limites e permissões conforme o plano.

Não fixar preços definitivos sem validação comercial.

⸻

## 20. SEGURANÇA, PRIVACIDADE E LGPD

Implementar:

* Autenticação segura.
* Controle de acesso por função.
* Isolamento entre tenants.
* RLS.
* Proteção de rotas.
* Validação server-side.
* Registro de operações sensíveis.
* Proteção de documentos.
* URLs assinadas para arquivos privados.
* Controle de sessões.
* Recuperação de senha.
* Logs de auditoria.
* Política de retenção.
* Mecanismos de exportação e exclusão de dados.

Criar papéis de acesso:

* Proprietário.
* Administrador.
* Gestor.
* Colaborador.
* Freelancer.
* Cliente final.

As permissões deverão ser configuráveis e limitadas ao necessário.

Observar os princípios da LGPD, especialmente finalidade, necessidade, transparência e segurança.

Não disponibilizar dados sensíveis em logs ou informações públicas.

⸻

## 21. DESIGN E EXPERIÊNCIA DO USUÁRIO

A interface deverá ser moderna, elegante, minimalista e profissional.

Não utilizar aparência genérica de dashboard administrativo.

Priorizar:

* Hierarquia visual.
* Navegação intuitiva.
* Consistência.
* Responsividade.
* Acessibilidade.
* Boa legibilidade.
* Feedback de ações.
* Estados de carregamento.
* Estados vazios.
* Mensagens de erro compreensíveis.

Criar navegação lateral com módulos.

Criar cabeçalho com:

* Busca global.
* Notificações.
* Assistente de IA.
* Perfil do usuário.
* Alternância de empresa, quando aplicável.

A interface deverá permitir personalização de cores e identidade visual por tenant, sem comprometer a consistência e usabilidade.

O sistema deverá funcionar bem em desktop, tablet e celular.

Referência visual inicial: Luna Bahia

O primeiro tenant de validação possui identidade visual com:

* Preto.
* Branco.
* Vinho.
* Bordô.
* Tons neutros.
* Fotografia editorial e documental.
* Linguagem sofisticada, sensível e emocional.

O negócio oferece cobertura de stories para casamentos, ensaios pré-wedding, ensaios de noivas e eventualmente projetos para marcas.

A interface administrativa poderá ser funcional e minimalista, enquanto o site público deverá preservar a identidade editorial da marca.

Não utilizar essa estética como identidade visual obrigatória da plataforma.

⸻

## 22. MODELO DE DADOS

Projetar banco de dados relacional com integridade referencial.

Considerar, no mínimo, as seguintes entidades:

* users
* profiles
* organizations
* organization_members
* roles
* permissions
* plans
* subscriptions
* modules
* organization_modules
* clients
* leads
* lead_sources
* services
* products
* proposals
* proposal_items
* contracts
* contract_versions
* signatures
* appointments
* events
* projects
* tasks
* task_assignments
* employees
* freelancers
* transactions
* accounts
* expenses
* invoices
* payment_links
* payment_records
* documents
* notifications
* conversations
* ai_interactions
* ai_action_logs
* automations
* automation_executions
* websites
* website_pages
* website_components
* website_publications
* brand_profiles
* marketing_campaigns
* content_calendar
* testimonials
* client_portal_access
* feedback_suggestions
* audit_logs

A lista é uma referência inicial e poderá ser refinada durante a implementação.

Cada entidade deverá possuir relacionamentos adequados, validações e índices.

Utilizar migrations versionadas.

Não armazenar informações relacionais críticas exclusivamente em JSON.

Utilizar JSONB quando fizer sentido para configurações flexíveis, preferências, componentes e metadados.

Definir regras de exclusão, arquivamento e retenção.

Criar dados de demonstração claramente identificados e separados dos dados reais.

⸻

## 23. PRIMEIRO CASO DE USO: LUNA BAHIA

Utilizar o negócio da Luna como primeiro ambiente de validação.

Configurar inicialmente:

Perfil

Nome: Luna Bahia.

Instagram: @lunabahiaofc.

Atividade principal: cobertura documental de stories para casamentos.

Serviços complementares: pré-wedding, ensaios de noivas e projetos para marcas.

Identidade

Estética editorial, documental, sofisticada e sensível.

Paleta: preto, branco, vinho, bordô e tons neutros.

Tom de voz: elegante, natural, emocional e narrativo.

Serviços de referência

MADELEINE

* 6 horas.
* Making of e cerimônia.
* Stories editados.
* Galeria digital.
* Valor de referência: R$ 1.500 + deslocamento.
* Hora adicional: R$ 300.

ÉLOISE

* 8 horas.
* Making of, cerimônia, recepção e festa.
* Stories editados.
* Galeria digital.
* Valor de referência: R$ 1.950 + deslocamento.
* Hora adicional: R$ 300.

BLANCHE

* 10 horas.
* Making of, cerimônia, recepção e festa.
* Stories editados.
* Galeria digital.
* Valor de referência: R$ 2.500 + deslocamento.
* Hora adicional: R$ 300.

Condições de referência:

* Reserva mediante 30% do valor total e assinatura do contrato.
* Desconto de 5% para pagamento à vista.
* Saldo parcelável via Pix ou transferência até a data do evento.
* Alinhamento aproximadamente 15 dias antes.
* Stories entregues no dia seguinte.
* Galeria digital em até 7 dias.

Esses dados deverão ser cadastrados como configurações iniciais editáveis, e não como regras fixas do sistema.

Criar fluxo operacional específico para esse tipo de contratação.

Não inventar dados de clientes, contratos reais, depoimentos ou informações financeiras.

⸻

## 24. INTEGRAÇÕES FUTURAS

Preparar arquitetura para integração com:

* Google Calendar.
* Google OAuth.
* WhatsApp Business Platform.
* Instagram Graph API.
* Provedores de pagamento.
* Serviços de assinatura eletrônica.
* Emissão de NFS-e.
* Serviços de e-mail.
* Armazenamento de arquivos.
* Plataformas de galerias.
* Ferramentas de análise de tráfego.
* Provedores de IA.

Não simular integrações como se fossem funcionais.

Quando uma integração depender de credenciais, autorização ou API externa, criar a estrutura necessária, identificar a dependência e apresentar seu status.

⸻

## 25. TECNOLOGIA E IMPLEMENTAÇÃO

Utilizar preferencialmente a infraestrutura suportada pelo ambiente Lovable.

Considerar:

* React.
* TypeScript.
* Componentes reutilizáveis.
* Tailwind CSS.
* Design system.
* Supabase para autenticação, banco de dados, armazenamento e funções server-side, se disponível e adequado.
* PostgreSQL.
* Row Level Security.
* Edge Functions.
* Integrações server-side.

Manter separação entre:

* Interface.
* Regras de negócio.
* Serviços.
* Acesso aos dados.
* Integrações.
* IA.
* Automações.

Evitar componentes excessivamente grandes.

Evitar duplicação de código.

Não utilizar dados estáticos como substitutos de funcionalidades que deveriam consultar o banco.

Criar validações, tratamento de erros e feedback de operações.

Manter tipagem consistente.

⸻

## 26. ESTRATÉGIA DE IMPLEMENTAÇÃO

Não tente construir todos os módulos simultaneamente de forma superficial.

Desenvolva o produto em fases integradas.

### FASE 1 — FUNDAÇÃO

* Estrutura do projeto.
* Design system.
* Autenticação.
* Cadastro de organizações.
* Multitenancy.
* Permissões.
* Onboarding.
* Dashboard.
* Banco de dados.
* RLS.

### FASE 2 — OPERAÇÃO COMERCIAL

* CRM.
* Clientes.
* Serviços.
* Orçamentos.
* Contratos.
* Agenda.
* Gestão de eventos.
* Notificações.

### FASE 3 — FINANCEIRO E PRODUÇÃO

* Recebíveis.
* Despesas.
* Fluxo de caixa.
* Parcelamentos.
* Tarefas.
* Projetos.
* Equipe.
* Freelancers.

### FASE 4 — PORTAL E PRESENÇA DIGITAL

* Portal do cliente.
* Construtor de sites.
* Templates.
* Editor visual.
* Publicação.
* Formulários integrados ao CRM.

### FASE 5 — MARKETING E IA

* Perfil de marca.
* Planejamento editorial.
* Assistente contextual.
* Geração de documentos.
* Automações.
* Relatórios inteligentes.

### FASE 6 — ESCALA E COMERCIALIZAÇÃO

* Planos.
* Assinaturas.
* Controle de limites.
* Integrações externas.
* Analytics.
* Sugestões dos usuários.
* Melhorias de segurança e desempenho.

⸻

## 27. CRITÉRIOS DE ACEITAÇÃO

A primeira versão não deverá ser considerada funcional apenas porque as telas estão visualmente prontas.

É necessário validar:

1. Um usuário consegue criar uma conta.
2. Consegue criar uma organização.
3. Consegue completar o onboarding.
4. Consegue acessar seu ambiente.
5. Consegue cadastrar clientes.
6. Consegue cadastrar serviços.
7. Consegue criar um orçamento.
8. Consegue registrar uma contratação.
9. A contratação gera registros relacionados.
10. Consegue visualizar compromissos.
11. Consegue registrar receitas e despesas.
12. Consegue criar e acompanhar tarefas.
13. Consegue visualizar indicadores.
14. Consegue acessar as informações pelo celular.
15. Um tenant não consegue acessar dados de outro.
16. As permissões são respeitadas no backend.
17. As funcionalidades ainda não integradas são identificadas como pendentes.
18. Os dados permanecem persistidos após recarregar a aplicação.

Criar testes para os fluxos críticos, especialmente autenticação, isolamento de dados, permissões e operações financeiras.

⸻

## 28. INSTRUÇÕES FINAIS AO LOVABLE

Antes de iniciar a implementação:

1. Analise integralmente esta especificação.
2. Identifique os requisitos funcionais e não funcionais.
3. Organize a arquitetura.
4. Identifique dependências externas.
5. Planeje o modelo de dados.
6. Identifique riscos técnicos.
7. Defina uma sequência de implementação.
8. Evite decisões que comprometam a escalabilidade.

Se houver funcionalidades que não possam ser implementadas com as ferramentas disponíveis, informe claramente a limitação e proponha uma alternativa técnica.

Não invente APIs, credenciais ou integrações.

Não crie botões sem funcionamento.

Não utilize dados fictícios como se fossem informações reais.

Não considere uma funcionalidade concluída apenas porque existe uma tela para ela.

Não comprometa a segurança para acelerar a implementação.

Não transforme a plataforma em um sistema exclusivo de fotografia.

O produto deve nascer com uma arquitetura universal, modular e extensível, utilizando Luna Bahia como primeiro ambiente de validação.

PRIORIDADE ABSOLUTA: construir uma plataforma funcional, integrada, segura e evolutiva, e não apenas uma interface visualmente atraente.

Ao finalizar cada fase, apresentar:

* Funcionalidades implementadas.
* Estrutura de banco de dados criada.
* Integrações realizadas.
* Testes executados.
* Problemas identificados.
* Funcionalidades pendentes.
* Próxima etapa recomendada.

Comece pela análise arquitetural e pela Fase 1. Não avance para a construção indiscriminada de todos os módulos antes de validar a fundação do produto.
