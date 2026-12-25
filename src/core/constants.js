/**
 * Categorias padrão imutáveis da aplicação.
 * 4 receitas + 7 despesas = 11 categorias no total.
 * Req 4.1: categorias padrão pré-cadastradas e imutáveis.
 */
export const CATEGORIAS_PADRAO = Object.freeze([
    // Receitas
    { id: 'cat-salario', nome: 'Salário', tipo: 'receita', isPadrao: true },
    { id: 'cat-freelance', nome: 'Freelance', tipo: 'receita', isPadrao: true },
    { id: 'cat-investimentos', nome: 'Investimentos', tipo: 'receita', isPadrao: true },
    { id: 'cat-outros-rec', nome: 'Outros', tipo: 'receita', isPadrao: true },
    // Despesas
    { id: 'cat-alimentacao', nome: 'Alimentação', tipo: 'despesa', isPadrao: true },
    { id: 'cat-transporte', nome: 'Transporte', tipo: 'despesa', isPadrao: true },
    { id: 'cat-moradia', nome: 'Moradia', tipo: 'despesa', isPadrao: true },
    { id: 'cat-saude', nome: 'Saúde', tipo: 'despesa', isPadrao: true },
    { id: 'cat-educacao', nome: 'Educação', tipo: 'despesa', isPadrao: true },
    { id: 'cat-lazer', nome: 'Lazer', tipo: 'despesa', isPadrao: true },
    { id: 'cat-outros-desp', nome: 'Outros', tipo: 'despesa', isPadrao: true },
])

/**
 * Mapa de rotas da aplicação.
 * Chave: nome da rota (usado na hash da URL, ex.: #dashboard)
 * Valor: nome do componente Vue a ser renderizado (registrado globalmente no app)
 *
 * Req 8.1: navegação client-side sem recarregar a página.
 * Req 8.8: suporte aos botões voltar/avançar do navegador via hashchange.
 */
export const ROUTES = Object.freeze({
    welcome: 'WelcomeView',
    dashboard: 'DashboardView',
    accounts: 'AccountsView',
    cards: 'CardsView',
    transactions: 'TransactionsView',
    budget: 'BudgetView',
    reports: 'ReportsView',
    settings: 'SettingsView',
})

/**
 * Rotas que exigem um arquivo de dados aberto.
 * Req 8.1: bloquear acesso a rotas protegidas quando não há arquivo aberto.
 */
export const PROTECTED_ROUTES = new Set([
    'dashboard',
    'accounts',
    'cards',
    'transactions',
    'budget',
    'reports',
    'settings',
])
