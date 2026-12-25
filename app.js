import { createApp } from './src/core/vue.js'
import App from './src/App.js'

import CurrencyInput from './src/components/CurrencyInput.js'
import DateInput from './src/components/DateInput.js'
import ChartWrapper from './src/components/ChartWrapper.js'

import AccountForm from './src/features/contas/AccountForm.js'
import CardForm from './src/features/cartoes/CardForm.js'
import InvoicePaymentModal from './src/features/cartoes/InvoicePaymentModal.js'
import TransactionForm from './src/features/transacoes/TransactionForm.js'
import BudgetForm from './src/features/orcamento/BudgetForm.js'
import CategoryForm from './src/features/configuracao/CategoryForm.js'

import WelcomeView from './src/views/WelcomeView.js'
import DashboardView from './src/views/DashboardView.js'
import AccountsView from './src/features/contas/AccountsView.js'
import CardsView from './src/features/cartoes/CardsView.js'
import TransactionsView from './src/features/transacoes/TransactionsView.js'
import BudgetView from './src/features/orcamento/BudgetView.js'
import ReportsView from './src/features/relatorios/ReportsView.js'
import SettingsView from './src/features/configuracao/SettingsView.js'

const app = createApp(App)

app.component('CurrencyInput', CurrencyInput)
app.component('DateInput', DateInput)
app.component('AccountForm', AccountForm)
app.component('BudgetForm', BudgetForm)
app.component('CardForm', CardForm)
app.component('CategoryForm', CategoryForm)
app.component('InvoicePaymentModal', InvoicePaymentModal)
app.component('TransactionForm', TransactionForm)
app.component('ChartWrapper', ChartWrapper)

app.component('WelcomeView', WelcomeView)
app.component('DashboardView', DashboardView)
app.component('AccountsView', AccountsView)
app.component('CardsView', CardsView)
app.component('TransactionsView', TransactionsView)
app.component('BudgetView', BudgetView)
app.component('ReportsView', ReportsView)
app.component('SettingsView', SettingsView)

app.mount('#app')