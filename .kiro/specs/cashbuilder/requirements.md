# Documento de Requisitos — CashBuilder

## Introduction

O CashBuilder é um sistema de gestão financeira pessoal implementado como uma Single Page Application (SPA) que funciona completamente offline no navegador. Todos os dados são persistidos em um arquivo JSON externo gerenciado pelo usuário por meio da File System Access API do navegador. O sistema permite ao usuário planejar orçamentos, registrar transações de receitas e despesas, gerenciar contas bancárias, controlar gastos de cartão de crédito, categorizar movimentações e visualizar relatórios e gráficos financeiros — tudo sem necessidade de backend, servidor ou banco de dados.

---

## Glossary

- **Aplicação**: A SPA CashBuilder executada no navegador do usuário.
- **Arquivo de Dados**: O arquivo JSON externo selecionado pelo usuário via File System Access API, onde todos os dados são lidos e gravados.
- **Orçamento**: Um plano financeiro que define valores esperados de receitas e despesas por categoria em um período (mês/ano).
- **Transação**: Um registro individual de movimentação financeira, podendo ser uma receita ou uma despesa.
- **Conta Bancária**: Um registro representando uma conta financeira real do usuário (corrente, poupança, investimento etc.).
- **Cartão de Crédito**: Um registro representando um cartão de crédito do usuário, com limite e data de fechamento de fatura.
- **Fatura**: O conjunto de despesas lançadas em um cartão de crédito em um determinado período de faturamento.
- **Categoria**: Uma classificação atribuída a transações e orçamentos para agrupar receitas e despesas por natureza (ex.: Alimentação, Transporte, Salário).
- **Relatório**: Uma visualização agregada de dados financeiros em um período selecionado.
- **Gráfico**: Uma representação visual de dados financeiros (barras, pizza, linha etc.).
- **File System Access API**: API nativa do navegador que permite ler e gravar arquivos no sistema de arquivos local do usuário com permissão explícita.
- **Período**: Um intervalo de tempo definido por mês e ano, usado para filtrar e agrupar dados.
- **Status da Transação**: Indica se uma Transação foi efetivada (confirmada no extrato bancário ou paga) ou está pendente (registrada mas ainda não confirmada).
- **Transação Pendente**: Uma Transação registrada pelo usuário que ainda não foi efetivada. Entra no cálculo do balanço (receitas − despesas) mas não altera o saldo da Conta Bancária associada.
- **Transação Efetivada**: Uma Transação confirmada que altera o saldo da Conta Bancária associada.
- **Pagamento de Fatura**: A operação de quitação de uma Fatura de Cartão de Crédito, que efetivar em lote todas as despesas pendentes daquele período de faturamento e registra uma despesa correspondente na Conta Bancária de pagamento.

---

## Requirements

---

### Requirement 1: Gerenciamento do Arquivo de Dados

**User Story:** Como usuário, quero selecionar e gerenciar um arquivo JSON local para armazenar meus dados financeiros, para que eu tenha controle total sobre onde meus dados ficam salvos.

#### Acceptance Criteria

1. WHEN o usuário abre a Aplicação sem um arquivo de dados associado na sessão atual, THE Aplicação SHALL exibir uma tela de boas-vindas com as opções de criar um novo arquivo de dados ou abrir um arquivo de dados existente, antes de exibir qualquer outra tela.
2. WHEN o usuário escolhe criar um novo arquivo de dados, THE Aplicação SHALL invocar a File System Access API para que o usuário defina o nome e o local do arquivo, e SHALL inicializar o arquivo com a estrutura JSON do schema da Aplicação contendo arrays vazios para cada entidade (contas, cartões, transações, categorias, orçamentos).
3. WHEN o usuário escolhe abrir um arquivo de dados existente e confirma a seleção no diálogo do sistema operacional, THE Aplicação SHALL invocar a File System Access API, carregar os dados do arquivo na memória e navegar para o Dashboard.
4. IF o arquivo selecionado não contiver um JSON válido ou não conformar ao schema esperado pela Aplicação, THEN THE Aplicação SHALL exibir uma mensagem de erro descritiva identificando o problema (JSON inválido ou schema incompatível) e SHALL retornar à tela de boas-vindas para que o usuário selecione outro arquivo.
5. WHEN o usuário realiza qualquer operação de criação, edição ou exclusão de dados, THE Aplicação SHALL gravar o estado atualizado no Arquivo de Dados em até 2 segundos após a operação.
6. IF a gravação no Arquivo de Dados falhar por qualquer motivo, THEN THE Aplicação SHALL exibir uma notificação de erro informando que os dados não foram salvos e SHALL manter os dados na memória sem descartar as alterações.
7. THE Aplicação SHALL funcionar completamente offline, sem realizar nenhuma requisição de rede para persistência ou sincronização de dados.
8. WHEN o usuário fecha ou recarrega a Aplicação sem um arquivo de dados aberto na sessão atual, THE Aplicação SHALL retornar à tela de boas-vindas sem perder dados já gravados no Arquivo de Dados.
9. WHEN o usuário cancela o diálogo do sistema operacional ao criar ou abrir um arquivo de dados, THE Aplicação SHALL permanecer na tela de boas-vindas sem exibir erro e sem alterar o estado atual.

---

### Requirement 2: Cadastro de Contas Bancárias

**User Story:** Como usuário, quero cadastrar e gerenciar minhas contas bancárias, para que eu possa associar transações a contas específicas e acompanhar o saldo de cada uma.

#### Acceptance Criteria

1. THE Aplicação SHALL permitir que o usuário cadastre uma Conta Bancária com os campos: nome da conta (obrigatório, máximo 100 caracteres), tipo (corrente, poupança, investimento ou outro — obrigatório), instituição financeira (opcional, máximo 100 caracteres) e saldo inicial (obrigatório, valor numérico entre -9.999.999,99 e 9.999.999,99 com duas casas decimais, podendo ser negativo para contas com saldo devedor).
2. WHEN o usuário submete o formulário de cadastro de Conta Bancária com todos os campos obrigatórios preenchidos, THE Aplicação SHALL salvar a conta no Arquivo de Dados e SHALL exibir a conta na lista de contas.
3. IF o usuário submete o formulário de cadastro de Conta Bancária sem preencher um campo obrigatório, THEN THE Aplicação SHALL exibir uma mensagem de validação indicando o campo ausente e SHALL impedir o salvamento.
4. THE Aplicação SHALL calcular e exibir o saldo atual de cada Conta Bancária como o saldo inicial somado ao valor de todas as Transações de receita efetivadas associadas, subtraído o valor de todas as Transações de despesa efetivadas associadas àquela conta; Transações pendentes não devem ser incluídas nesse cálculo.
5. WHEN o usuário edita uma Conta Bancária existente, THE Aplicação SHALL atualizar os dados no Arquivo de Dados e SHALL recalcular o saldo atual da conta com base no novo saldo inicial e nas Transações efetivadas existentes.
6. WHEN o usuário exclui uma Conta Bancária, THE Aplicação SHALL exibir uma confirmação antes de excluir e SHALL remover a conta e todas as Transações associadas a ela do Arquivo de Dados.
7. THE Aplicação SHALL exibir a lista de Contas Bancárias com nome, tipo, instituição (exibindo "—" quando não informada) e saldo atual de cada conta.

---

### Requirement 3: Cadastro de Cartões de Crédito

**User Story:** Como usuário, quero cadastrar e gerenciar meus cartões de crédito, para que eu possa registrar despesas no cartão e acompanhar o valor da fatura de cada período.

#### Acceptance Criteria

1. THE Aplicação SHALL permitir que o usuário cadastre um Cartão de Crédito com os campos: nome do cartão (obrigatório, máximo 100 caracteres), bandeira (opcional), limite de crédito (obrigatório, valor numérico entre 0,01 e 9.999.999,99 com duas casas decimais) e dia de fechamento da fatura (obrigatório, número inteiro entre 1 e 31).
2. WHEN o usuário submete o formulário de cadastro de Cartão de Crédito com todos os campos obrigatórios preenchidos, THE Aplicação SHALL salvar o cartão no Arquivo de Dados.
3. WHEN o cartão é salvo com sucesso, THE Aplicação SHALL exibir o cartão na lista de cartões imediatamente.
4. IF o usuário submete o formulário de cadastro de Cartão de Crédito sem preencher um campo obrigatório, THEN THE Aplicação SHALL exibir uma mensagem de validação indicando o campo ausente e SHALL impedir o salvamento.
5. WHEN a Aplicação exibe o total de despesas de um Cartão de Crédito, THE Aplicação SHALL calcular o Período de faturamento como o intervalo que começa no dia seguinte ao dia de fechamento do mês anterior e termina no dia de fechamento do mês corrente, agrupando as Transações desse intervalo.
6. WHEN a Aplicação exibe o limite disponível de um Cartão de Crédito, THE Aplicação SHALL calcular o Período corrente como o período de faturamento aberto que contém a data atual e SHALL exibir o limite disponível como a diferença entre o limite de crédito e o total de despesas (pendentes e efetivadas) desse período.
7. WHEN o usuário edita um Cartão de Crédito existente, THE Aplicação SHALL atualizar os dados no Arquivo de Dados e SHALL recalcular os totais de fatura de todos os períodos associados ao cartão.
8. WHEN o usuário exclui um Cartão de Crédito, THE Aplicação SHALL exibir uma confirmação antes de excluir e SHALL remover o cartão e todas as Transações associadas a ele do Arquivo de Dados.
9. THE Aplicação SHALL exibir a lista de Cartões de Crédito com nome, bandeira (exibindo "—" quando não informada), limite de crédito, total da fatura do período corrente e limite disponível de cada cartão.

---

### Requirement 4: Categorização de Receitas e Despesas

**User Story:** Como usuário, quero criar e gerenciar categorias para classificar minhas receitas e despesas, para que eu possa organizar e analisar minha vida financeira por tipo de gasto ou renda.

#### Acceptance Criteria

1. THE Aplicação SHALL fornecer um conjunto de categorias padrão pré-cadastradas e imutáveis, separadas por tipo: receitas (Salário, Freelance, Investimentos, Outros) e despesas (Alimentação, Transporte, Moradia, Saúde, Educação, Lazer, Outros).
2. THE Aplicação SHALL permitir que o usuário crie categorias personalizadas informando: nome (obrigatório, máximo 50 caracteres) e tipo (receita ou despesa — obrigatório).
3. IF o usuário tenta criar uma Categoria com um nome idêntico (comparação sem distinção de maiúsculas/minúsculas) a uma categoria já existente para o mesmo tipo, THEN THE Aplicação SHALL exibir uma mensagem de erro indicando duplicidade e SHALL impedir o salvamento.
4. THE Aplicação SHALL permitir que o usuário edite o nome de uma Categoria personalizada existente, aplicando a mesma regra de unicidade do critério 3 ao novo nome.
5. WHEN o usuário solicita a exclusão de uma Categoria personalizada, THE Aplicação SHALL exibir uma confirmação.
6. IF o usuário confirma a exclusão de uma Categoria personalizada que não possui Transações ou Orçamentos associados, THEN THE Aplicação SHALL remover a Categoria do Arquivo de Dados.
7. IF o usuário confirma a exclusão de uma Categoria personalizada que possui Transações ou Orçamentos associados, THEN THE Aplicação SHALL impedir a exclusão e SHALL exibir uma mensagem informando a quantidade de registros vinculados.
8. IF o usuário cancela a confirmação de exclusão de uma Categoria personalizada, THEN THE Aplicação SHALL fechar o diálogo de confirmação sem realizar nenhuma alteração.
9. THE Aplicação SHALL impedir qualquer tentativa de exclusão ou edição de categorias padrão, exibindo uma mensagem informativa caso o usuário tente fazê-lo.
10. THE Aplicação SHALL exibir a lista de categorias agrupadas por tipo (receitas e despesas), listando primeiro as categorias padrão e depois as personalizadas em ordem alfabética.

---

### Requirement 5: Cadastro de Transações

**User Story:** Como usuário, quero registrar minhas receitas e despesas com detalhes suficientes, para que eu possa acompanhar meu fluxo de caixa com precisão.

#### Acceptance Criteria

1. THE Aplicação SHALL permitir que o usuário cadastre uma Transação com os campos: descrição (obrigatório, máximo 200 caracteres), valor (obrigatório, numérico positivo entre 0,01 e 9.999.999,99 com duas casas decimais), data (obrigatório, no formato DD/MM/AAAA), tipo (receita ou despesa — obrigatório), Categoria (obrigatório, selecionada da lista de categorias do tipo correspondente), origem (obrigatório: Conta Bancária ou Cartão de Crédito, selecionada da lista de contas/cartões cadastrados) e status (obrigatório: pendente ou efetivada — padrão: pendente para Conta Bancária; sempre pendente para Cartão de Crédito).
2. IF o usuário informa uma data semanticamente inválida (ex.: 31/02/2024 ou 30/02/2024), THEN THE Aplicação SHALL exibir uma mensagem de validação indicando que a data é inválida e SHALL impedir o salvamento.
3. WHEN o usuário submete o formulário de cadastro de Transação com todos os campos obrigatórios preenchidos e válidos, THE Aplicação SHALL salvar a Transação no Arquivo de Dados; IF a Transação for efetivada e a origem for uma Conta Bancária, THEN THE Aplicação SHALL atualizar o saldo da Conta Bancária associada; IF a Transação for de Cartão de Crédito (sempre pendente), THEN THE Aplicação SHALL atualizar o total da Fatura do período correspondente.
4. IF o usuário submete o formulário de cadastro de Transação sem preencher um campo obrigatório, THEN THE Aplicação SHALL exibir uma mensagem de validação indicando o campo ausente e SHALL impedir o salvamento.
5. IF o usuário tenta registrar uma despesa em um Cartão de Crédito cujo valor ultrapasse o limite disponível da Fatura corrente, THEN THE Aplicação SHALL exibir um aviso informando o valor do limite excedido (diferença entre o valor da transação e o limite disponível) e SHALL permitir que o usuário confirme ou cancele o lançamento.
6. WHEN o usuário edita uma Transação existente, THE Aplicação SHALL atualizar os dados no Arquivo de Dados e SHALL recalcular o saldo da conta ou o total da fatura afetados, incluindo a conta/cartão de origem anterior caso a origem tenha sido alterada.
7. WHEN o usuário exclui uma Transação, THE Aplicação SHALL exibir uma confirmação antes de excluir e SHALL recalcular o saldo da conta ou o total da fatura afetados após a exclusão.
8. THE Aplicação SHALL exibir a lista de Transações com filtros por Período (padrão: mês e ano correntes), tipo (receita/despesa, padrão: todos), Categoria (padrão: todas), origem (conta/cartão, padrão: todas) e status (pendente/efetivada, padrão: todos).
9. THE Aplicação SHALL exibir o total de receitas, o total de despesas e o saldo líquido (receitas menos despesas) para o conjunto de Transações resultante dos filtros aplicados, incluindo tanto transações pendentes quanto efetivadas.
10. THE Aplicação SHALL distinguir visualmente as Transações pendentes das efetivadas na lista de Transações, utilizando um indicador visual (ícone ou estilo diferenciado) para cada status.

---

### Requirement 6: Planejamento de Orçamento

**User Story:** Como usuário, quero criar orçamentos mensais por categoria, para que eu possa planejar meus gastos e receitas e comparar o planejado com o realizado.

#### Acceptance Criteria

1. THE Aplicação SHALL permitir que o usuário crie um Orçamento para um Período (mês e ano) informando: Categoria (obrigatório), tipo (receita ou despesa — obrigatório, deve corresponder ao tipo da Categoria selecionada) e valor planejado (obrigatório, numérico positivo entre 0,01 e 9.999.999,99 com duas casas decimais).
2. IF o usuário tenta criar um Orçamento para uma Categoria e Período que já possuem um Orçamento cadastrado, THEN THE Aplicação SHALL exibir uma mensagem de erro identificando a duplicidade (Categoria + Período) e SHALL impedir o salvamento.
3. THE Aplicação SHALL calcular e exibir, para cada item de Orçamento de um Período, o valor planejado, o valor realizado (soma dos valores de todas as Transações — pendentes e efetivadas — da mesma Categoria cujas datas pertençam ao mesmo Período) e a diferença (valor planejado menos valor realizado).
4. WHEN o usuário edita um Orçamento existente, THE Aplicação SHALL atualizar o valor planejado no Arquivo de Dados e SHALL recalcular a diferença entre planejado e realizado imediatamente.
5. WHEN o usuário exclui um Orçamento, THE Aplicação SHALL exibir uma confirmação antes de excluir e SHALL remover apenas o registro de planejamento, sem afetar as Transações associadas à mesma Categoria e Período.
6. THE Aplicação SHALL exibir o resumo do Orçamento de um Período com: total planejado de receitas, total planejado de despesas, total realizado de receitas, total realizado de despesas, saldo líquido planejado (receitas planejadas menos despesas planejadas) e saldo líquido realizado (receitas realizadas menos despesas realizadas).
7. WHERE o valor realizado de uma categoria de despesa ultrapassar o valor planejado para aquela categoria no Período, THE Aplicação SHALL destacar visualmente o item de Orçamento correspondente com cor vermelha ou ícone de alerta, distinguindo-o dos itens dentro do orçamento.

---

### Requirement 7: Relatórios e Gráficos

**User Story:** Como usuário, quero visualizar relatórios e gráficos sobre minha situação financeira, para que eu possa tomar decisões informadas sobre meus gastos e investimentos.

#### Acceptance Criteria

1. THE Aplicação SHALL disponibilizar um relatório de fluxo de caixa que exibe, para um Período selecionado pelo usuário, o total de receitas, o total de despesas e o saldo líquido agrupados por Categoria.
2. THE Aplicação SHALL disponibilizar um relatório de evolução patrimonial que exibe o saldo total de todas as Contas Bancárias calculado ao final de cada um dos últimos 12 meses, independentemente do Período selecionado nos filtros gerais.
3. THE Aplicação SHALL disponibilizar um relatório de comparativo orçado versus realizado que exibe, para um Período selecionado pelo usuário, o valor planejado e o valor realizado de cada Categoria, com destaque visual em vermelho para categorias de despesa onde o realizado supera o planejado e em verde onde o realizado é inferior ao planejado.
4. THE Aplicação SHALL disponibilizar um relatório de despesas por Cartão de Crédito que exibe, para um Período selecionado pelo usuário, o total de despesas agrupado por Cartão de Crédito.
5. THE Aplicação SHALL renderizar um gráfico de pizza exibindo a distribuição percentual das despesas por Categoria para o Período selecionado pelo usuário.
6. THE Aplicação SHALL renderizar um gráfico de barras exibindo a comparação entre receitas totais e despesas totais de cada um dos últimos 12 meses, independentemente do Período selecionado nos filtros gerais.
7. THE Aplicação SHALL renderizar um gráfico de linha exibindo a evolução do saldo líquido mensal (receitas menos despesas) de cada um dos últimos 12 meses, independentemente do Período selecionado nos filtros gerais.
8. WHEN o usuário seleciona um Período diferente nos filtros de relatório, THE Aplicação SHALL atualizar os relatórios e gráficos que dependem do Período selecionado (critérios 1, 3, 4 e 5) para refletir o novo Período em até 1 segundo, mantendo inalterados os relatórios e gráficos de janela fixa de 12 meses (critérios 2, 6 e 7).
9. IF não houver Transações registradas para o Período selecionado, THEN THE Aplicação SHALL substituir cada componente de relatório ou gráfico dependente do Período por uma mensagem informativa indicando a ausência de dados para aquele período, em vez de exibir componentes vazios ou com valores zerados.

---

### Requirement 8: Interface e Navegação

**User Story:** Como usuário, quero navegar entre as seções do sistema de forma intuitiva em uma única página, para que eu tenha uma experiência fluida sem recarregamentos de página.

#### Acceptance Criteria

1. THE Aplicação SHALL implementar navegação entre seções (Dashboard, Contas, Cartões, Transações, Orçamento, Relatórios, Configurações) sem recarregar a página, utilizando roteamento client-side, onde cada seção possui uma URL distinta e diretamente acessível.
2. WHEN o usuário acessa o Dashboard e já possui Contas Bancárias ou Transações cadastradas, THE Aplicação SHALL exibir um resumo financeiro contendo: saldo total de todas as Contas Bancárias, total de receitas do mês corrente, total de despesas do mês corrente e saldo líquido do mês corrente.
3. WHEN o usuário acessa o Dashboard sem nenhuma Conta Bancária ou Transação cadastrada, THE Aplicação SHALL exibir um conteúdo de onboarding contendo pelo menos um elemento de navegação para a seção Contas e pelo menos um elemento de navegação para a seção Transações.
4. THE Aplicação SHALL ser responsiva de forma que, em qualquer largura de tela entre 320px e 1920px, nenhum elemento de conteúdo principal se sobreponha a outro e não haja barra de rolagem horizontal; acima de 1920px, o conteúdo SHALL ser centralizado dentro de uma largura máxima de 1920px.
5. WHEN o usuário realiza uma operação de criação, edição ou exclusão com sucesso, THE Aplicação SHALL exibir uma notificação de confirmação visível na interface, não sobreposta por outros elementos interativos, por um período entre 3 e 10 segundos.
6. THE Aplicação SHALL suportar o idioma português do Brasil em todos os textos, rótulos, mensagens de erro e notificações.
7. THE Aplicação SHALL formatar todos os valores monetários no padrão brasileiro (R$ 1.234,56) e todas as datas no formato DD/MM/AAAA.
8. WHEN o usuário utiliza os botões de voltar ou avançar do navegador, THE Aplicação SHALL navegar para a seção correspondente à URL do histórico sem recarregar a página.

---

### Requirement 9: Integridade e Consistência dos Dados

**User Story:** Como usuário, quero que meus dados financeiros sejam sempre consistentes e íntegros, para que eu possa confiar nas informações exibidas pelo sistema.

#### Acceptance Criteria

1. WHEN o usuário abre um Arquivo de Dados, THE Aplicação SHALL validar a estrutura e os tipos de dados do arquivo, garantindo que todos os campos obrigatórios de cada entidade estejam presentes e com tipos corretos, antes de exibir qualquer dado na interface.
2. IF a validação do Arquivo de Dados falhar ao abrir (estrutura inválida ou campos obrigatórios ausentes), THEN THE Aplicação SHALL bloquear o acesso à interface principal, exibir uma mensagem de erro descritiva identificando a entidade e o campo problemático, e retornar à tela de boas-vindas.
3. WHEN o usuário altera o tipo, a Categoria ou a origem de uma Transação existente, THE Aplicação SHALL recalcular o saldo da Conta Bancária de origem anterior (se aplicável), o saldo da Conta Bancária de origem nova (se aplicável), o total da Fatura do Cartão de Crédito de origem anterior (se aplicável), o total da Fatura do Cartão de Crédito de origem nova (se aplicável), e os valores realizados de Orçamento das Categorias anterior e nova envolvidas na alteração.
4. THE Aplicação SHALL garantir que o identificador único (UUID) de cada registro (Conta Bancária, Cartão de Crédito, Transação, Categoria, Orçamento) seja gerado no momento da criação e nunca alterado; IF uma operação de edição tentar modificar o identificador de um registro, THEN THE Aplicação SHALL ignorar a alteração do identificador e preservar o valor original.
5. WHEN o usuário exclui uma Conta Bancária ou Cartão de Crédito, THE Aplicação SHALL remover em cascata todas as Transações associadas àquela conta ou cartão e SHALL recalcular os valores realizados de todos os Orçamentos cujas Categorias e Períodos sejam afetados pelas Transações removidas.
6. THE Aplicação SHALL garantir que o Arquivo de Dados contém sempre um JSON sintaticamente válido após cada operação de gravação; IF a serialização do estado em memória produzir um JSON inválido, THEN THE Aplicação SHALL abortar a gravação, manter o arquivo anterior intacto e notificar o usuário sobre a falha.

---

### Requirement 10: Efetivação de Transações Pendentes

**User Story:** Como usuário, quero registrar transações como pendentes e efetivá-las manualmente ou via pagamento de fatura, para que eu possa acompanhar compromissos futuros sem distorcer o saldo real das minhas contas.

#### Acceptance Criteria

1. WHEN o usuário cadastra uma Transação com origem em Conta Bancária, THE Aplicação SHALL permitir que o usuário defina o status como "pendente" ou "efetivada"; IF o status não for informado, THEN THE Aplicação SHALL assumir "pendente" como valor padrão.
2. WHEN o usuário cadastra uma Transação com origem em Cartão de Crédito, THE Aplicação SHALL definir o status como "pendente" automaticamente e SHALL impedir que o usuário altere o status diretamente, pois a efetivação ocorre apenas via pagamento de fatura.
3. WHILE uma Transação de Conta Bancária estiver com status "pendente", THE Aplicação SHALL incluir seu valor no cálculo do balanço (receitas − despesas) do Período correspondente e SHALL excluí-la do cálculo do saldo atual da Conta Bancária.
4. WHEN o usuário efetivar manualmente uma Transação pendente de Conta Bancária, THE Aplicação SHALL alterar o status da Transação para "efetivada", SHALL atualizar o saldo da Conta Bancária associada e SHALL gravar a alteração no Arquivo de Dados.
5. WHEN o usuário registra o pagamento de uma Fatura de Cartão de Crédito informando a Conta Bancária de débito e o valor pago, THE Aplicação SHALL marcar todas as Transações pendentes daquele Cartão de Crédito no Período de faturamento correspondente como "efetivadas" e SHALL registrar uma Transação de despesa efetivada na Conta Bancária de débito com o valor pago.
6. IF o valor informado no pagamento da Fatura for diferente do total da Fatura calculado pela Aplicação, THEN THE Aplicação SHALL exibir um aviso indicando a diferença (valor pago versus total da fatura) e SHALL permitir que o usuário confirme ou cancele o pagamento.
7. THE Aplicação SHALL exibir, na tela de detalhes de cada Conta Bancária, o saldo efetivado (considerando apenas Transações efetivadas) e o saldo projetado (considerando também as Transações pendentes), de forma claramente distinguível.
8. THE Aplicação SHALL incluir Transações pendentes e efetivadas no cálculo do valor realizado dos Orçamentos e em todos os relatórios e gráficos, identificando visualmente nos relatórios a parcela correspondente a transações pendentes quando aplicável.
9. WHEN o usuário edita o status de uma Transação de Conta Bancária de "efetivada" para "pendente", THE Aplicação SHALL reverter o impacto dessa Transação no saldo da Conta Bancária e SHALL manter o impacto no balanço do Período.
10. THE Aplicação SHALL exibir na tela de Cartões de Crédito, para cada Fatura, o total de despesas pendentes e um botão de ação para registrar o pagamento da Fatura.
