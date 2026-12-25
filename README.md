# CashBuilder

Gestão financeira pessoal que roda inteira no navegador: contas, cartões e faturas, lançamentos, orçamento e relatórios. Funciona offline, sem servidor, instalação ou bibliotecas externas.

## Como usar

Abra o `index.html` com duplo clique. Para gravar os dados direto em um arquivo do computador, use Chrome, Edge ou outro navegador Chromium.

## Onde ficam os dados

- **No navegador**, automaticamente. Limpar os dados do navegador apaga essa cópia.
- **Em um arquivo `.json`**, se você vincular um em Ajustes. É a opção recomendada.
- **Em backups**, que você baixa e importa em Ajustes.

Dá para proteger tudo com senha. Se ela for esquecida, os dados não podem ser recuperados.

## Desenvolvimento

O `index.html` é gerado: edite os arquivos em `app/` e monte de novo com Python 3.

```bash
python build.py
```

| Caminho | Conteúdo |
|---|---|
| `app/template.html` | Estrutura da página e ordem dos arquivos |
| `app/css/` | Estilos |
| `app/js/` | Dados, cálculos, telas e formulários |
| `build.py` | Junta tudo em `index.html` |
| `CLAUDE.md` | Especificação: regras de negócio, modelo de dados e convenções |
