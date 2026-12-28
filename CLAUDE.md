# CashBuilder: especificação para o Claude

App de finanças pessoais em pt-BR, 100% offline, em JavaScript puro e sem dependências. O código-fonte fica em `app/`, e `python build.py` gera o arquivo único `index.html` na raiz, que abre com duplo clique.

**Este arquivo é a única especificação.** Toda mudança de comportamento atualiza a seção correspondente daqui. Mantenha-o curto: ele entra em toda conversa.

## Fluxo de trabalho

1. Edite somente em `app/`. Nunca edite o `index.html` da raiz: é gerado. Ele é versionado, então deve ir no commit junto com `app/`.
2. Incremente a versão em toda alteração do app, sem esperar o usuário pedir (regra abaixo).
3. Rode `python build.py` depois de cada mudança.
4. Leia só os arquivos da área alterada (mapa abaixo), não o HTML gerado.
5. Arquivo novo em `app/css` ou `app/js` precisa de uma linha `/* @include caminho */` em `app/template.html`. O build falha se faltar.

O app Vue antigo e a pasta `prototipo/` foram removidos em 2026-12-25 e existem só no histórico do Git.

**Versão atual: 1.1.0.** Fica em `APP_VERSION` (`js/utils.js`) e aparece no rodapé do menu lateral e em Ajustes. É a versão do app, independente do `meta.schema` dos dados. Ao mudá-la, atualize também esta linha.

Como incrementar (X.Y.Z), uma vez por alteração pedida, no mesmo commit dela:
- **Z**: correção ou ajuste sem função nova (1.1.0 → 1.1.1).
- **Y**: função nova ou mudança de comportamento compatível; zera o Z (1.1.1 → 1.2.0).
- **X**: mudança incompatível com os dados existentes; zera Y e Z.
- Mudança só de documentação, que não altera o `index.html`, não muda a versão.

## Mapa de `app/`

Todos os scripts são concatenados em um único `<script>` com escopo global compartilhado: não use `import`/`export` nem repita nomes de topo. A ordem é a do `template.html`.

| Arquivo | Conteúdo |
|---|---|
| `template.html` | HTML base, ícones SVG (`#i-*`), barra superior, diálogos `#dlg` e `#cfm`, ordem dos includes |
| `css/tokens.css` | Cores (claro e escuro), raios, sombras, fontes |
| `css/` demais | `base`, `layout`, `componentes`, `tabela-lancamentos`, `listas-graficos`, `contas-cartoes`, `orcamento`, `dialogos` |
| `js/utils.js` | Constantes, menu `NAV`, `$`, `esc`, datas, dinheiro |
| `js/modelo.js` | Categorias padrão, `emptyDb`, `newTx`, `normalizeDb`, `migrateV1` |
| `js/estado.js` | `db`, `prefs`, `ui`, `session`, `undoStack` |
| `js/calculos.js` | Saldos, faturas, competência, totais |
| `js/persistencia.js` | `mutate`, `undo`, `commit`, `persist`, arquivo vinculado |
| `js/criptografia-backup.js` | Senha, `parseAny`, backup, importação, CSV |
| `js/ui.js` | `toast`, `ask`, `askPassword`, `openForm`, máscaras de dinheiro e data (`dateField`), tooltip |
| `js/bancos.js` | Logos dos bancos em SVG (`BANCOS`), `acharBanco`, `contaIcon` |
| `js/graficos.js` | Gráficos em SVG e barras por categoria |
| `js/views/` | Uma tela por arquivo; `base` tem `VIEWS` e `summaryTiles`; `resumos` tem o selo da fatura e o resumo do orçamento |
| `js/forms/` | `lancamento` (modal, salvar, excluir), `conta`, `cartao`, `fatura`, `categoria-orcamento` |
| `js/exemplo.js` | Dados de exemplo |
| `js/render.js` | Tema, menu, status de gravação, `render`, rotas por hash |
| `js/eventos.js` | `ACTIONS`, filtros, atalhos de teclado, sincronização entre abas |
| `js/boot.js` | Tela de senha e inicialização |

## Convenções obrigatórias

- **Dinheiro**: sempre inteiro em centavos. Entrada com `parseMoney`, saída com `money` ou `moneyPlain`.
- **Campos de dinheiro**: `data-money` no input aplica a máscara de centavos (`data-money="neg"` aceita negativo).
- **Campos de data**: `dateField(nome, iso)`, nunca `type="date"` direto, que segue o idioma do navegador.
- **Datas**: strings locais `YYYY-MM-DD`; meses `YYYY-MM`. Use `todayISO`, `addMonthsISO`, `addYM`, `setDay`. Nunca `new Date(string)` nem `toISOString()` para data de lançamento (causa erro de fuso).
- **Alterar dados**: sempre com `mutate(fn, mensagem)`, que registra o desfazer, grava e renderiza de novo.
- **HTML**: as telas retornam strings. Todo texto do usuário passa por `esc()`.
- **Cliques**: `data-act="nome"` no elemento e a função em `ACTIONS`.
- **Somar receitas ou despesas**: use `totaisMes` e `porCategoria`, ou exclua `isInterno(t)`. Pagamento de fatura e transferência não são receita nem despesa.
- **Mês de um lançamento**: use `compOf(t)`, não o mês da data.
- **Interface**: cores só por tokens, com tema claro e escuro; de 320 px a telas largas; navegação por teclado, foco visível e contraste AA.
- **Rede**: nenhuma requisição, CDN ou fonte externa.

## Modelo de dados (schema 2)

```ts
{ meta: { app, schema: 2, criadoEm, atualizadoEm }, contas, cartoes, categorias, transacoes, orcamentos }

Conta     { id, nome, tipo: 'corrente'|'poupanca'|'investimento'|'carteira'|'outro', instituicao, saldoInicial }
Cartao    { id, nome, bandeira, limite, fechamento /*1-31*/, vencimento /*1-31*/, cor, contaId /*conta que paga*/ }
Categoria { id, nome, tipo: 'receita'|'despesa', icone }
Orcamento { id, categoriaId, mes: 'YYYY-MM', valor }   // um por categoria e mês
Transacao { id, tipo: 'despesa'|'receita'|'transferencia'|'pagamento', descricao, valor /*sempre positivo*/, data,
            categoriaId, contaId, contaDestinoId, cartaoId, fatura: 'YYYY-MM'|null, pago, tags: string[], obs,
            grupo: { id, i, n, modo: 'parcelada'|'repetir'|'fixa' } | null, criadoEm }
```

| Tipo | Campos de origem |
|---|---|
| Despesa ou receita em conta | `contaId` |
| Compra no cartão | `cartaoId` + `fatura`, `contaId` nulo, `pago` sempre `true` |
| Transferência | `contaId` → `contaDestinoId`, sem categoria |
| Pagamento de fatura | `contaId` + `cartaoId` + `fatura`, sem categoria |

Mudança incompatível no schema exige migração em `normalizeDb`.

## Regras de negócio

**Saldos**
- Saldo hoje: saldo inicial + movimentos pagos com data até hoje.
- Saldo previsto no mês: inclui pendentes até o fim do mês e desconta o que falta pagar das faturas (até aquele mês) dos cartões ligados à conta.

**Competência**: em conta vale o mês da data; no cartão, o mês da fatura.

**Faturas**
- São identificadas pelo mês de **vencimento**.
- Compra no dia do fechamento ou depois vai para a fatura seguinte. Se `vencimento <= fechamento`, soma mais um mês. O usuário pode escolher outra fatura.
- Status: vazia, paga, vencida, parcial, fechada, aberta (nessa precedência).
- Pagar quita o restante; abater paga uma parte e libera limite na hora. O valor não pode passar do que falta. Estornar remove o pagamento.
- As compras da fatura usam a tabela de Lançamentos: data, descrição, categoria, valor e ações (editar, excluir), com ordenação por coluna (não é gravada; padrão: mais recentes primeiro). No celular, sem cabeçalho, um botão ordena por data e tocar na linha edita.
- Limite usado: todas as compras do cartão, inclusive parcelas futuras, menos os pagamentos.

**Lançamentos**
- Pago vem marcado por padrão; com data futura, desmarcado, até o usuário mexer.
- Modal: valor, pago, data, descrição, conta e categoria. A data tem os atalhos Hoje e Ontem à direita (o que corresponde à data fica destacado) e a descrição ocupa a linha inteira abaixo. "Mais campos" mostra tags, repetição e observação.
- Valores são digitados a partir dos centavos (1234 → 12,34). Colar aceita valor formatado; colar "50" vale 50,00.
- Datas em dd/mm/aaaa, digitadas ou pelo calendário; ↑ ↓ mudam o dia e ano com 2 dígitos vira 20xx.
- Repetição: parcelada divide o valor (resto dos centavos na 1ª); repetir mantém o valor; fixa cria 12 meses. De 2 a 72 vezes, uma por mês. Em conta, só a 1ª pode nascer paga.
- Editar série: só este, ou este e os próximos (as datas dos próximos não mudam). Excluir: só este, este e os próximos, ou a série.
- Repetir uma descrição já usada sugere a categoria e as tags anteriores.
- Transferência exige duas contas diferentes. Pagamento de fatura só é gerenciado em Cartões.
- Lista: filtros por tipo, origem, status, tag e busca; ordenação por coluna; 20 por página; exportação CSV.

**Ícone da conta**: logo do banco reconhecido em `instituicao` ou, se vazia, no nome da conta (exceto tipo carteira), por palavra inteira, sem diferenciar maiúsculas e acentos. Sem correspondência, usa 🏦. O campo continua livre, com sugestões e prévia do ícone. Nada é gravado: o ícone é derivado do texto. Banco novo entra em `BANCOS`.

**Ícone da categoria**: emoji escolhido em uma lista agrupada por tema (`EMOJIS`, em `js/utils.js`). São caracteres Unicode desenhados pela fonte do sistema, sem arquivos de imagem. Não repita um emoji entre grupos.

**Exclusões**
- Conta: exclui os lançamentos dela, inclusive transferências e pagamentos de fatura; cartões ligados passam para a primeira conta.
- Cartão: exclui as compras e os pagamentos dele.
- Categoria: move os lançamentos para "Outras" (ou a primeira do mesmo tipo) e remove os orçamentos. Deve restar uma de cada tipo. Nome único por tipo, sem diferenciar maiúsculas. O tipo não muda na edição.

**Orçamento**: só despesas. Atenção a partir de 80%, estourado acima de 100%. Copia o mês anterior ou sugere pela média dos 3 anteriores, arredondada para cima em múltiplos de R$ 10.

**Telas** (hash): `painel`, `lancamentos`, `contas`, `cartoes`, `orcamento`, `relatorios`, `ajustes`. O resumo do mês aparece em Painel e Lançamentos.

**Atalhos**: D, R, T (despesa, receita, transferência), ← → (mês), / (busca), Ctrl+Z (desfazer, até 40 passos).

## Persistência

- Grava 350 ms após cada mudança em `localStorage` (`cashbuilder:v2`; preferências em `cashbuilder:prefs`) e no arquivo vinculado, se houver (File System Access API, só Chromium).
- O handle do arquivo fica no IndexedDB. Ao abrir, vale a versão com `meta.atualizadoEm` mais recente.
- Senha opcional: AES-GCM com PBKDF2 protege navegador, arquivo e backup. Sem a senha, não há recuperação.
- Importa schema 2, schema 2 criptografado e schema 1.0.0 (app Vue).
- Não renomeie as chaves de armazenamento: o usuário perderia o acesso aos dados.

## Problemas conhecidos

- `migrateV1` ignora `pagamentoFatura` do app Vue: o pagamento é importado como despesa comum, conta em dobro com as compras do cartão, e a fatura aparece em aberto.
- Não há testes automatizados.
