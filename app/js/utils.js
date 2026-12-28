/* ==========================================================================
   Constants and utilities
   ========================================================================== */
const APP_VERSION = '1.1.0';
const STORAGE_KEY = 'cashbuilder:v2';
const PREFS_KEY = 'cashbuilder:prefs';
const PAGE_SIZE = 20;
const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const MES_AB = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
/* Ícones de categoria, por tema. São emojis Unicode, desenhados pela fonte do sistema. */
const EMOJIS = [
  ['Finanças', '💰 💵 💸 🏦 💳 📈 📉 📊 💎 🪙 🐷 🧾 🧮'],
  ['Financiamento e contratos', '🔑 📝 🤝 📆 🏘️ 🏗️ ⚖️ 🛡️ 🏛️'],
  ['Trabalho e estudo', '💼 💻 🖥️ 🖨️ 📚 🎓 ✏️ 🏫 🏆'],
  ['Casa e contas', '🏠 🏢 💡 💧 🔥 📶 📱 📺 🛋️ 🛏️ 🚿 🧺 🧹 🔧 🔨 🪴 🔒'],
  ['Alimentação', '🛒 🍽️ ☕ 🍕 🍔 🍣 🥩 🥖 🥦 🍎 🍰 🍦 🍺 🍷'],
  ['Transporte', '🚗 🏍️ 🚲 ⛽ 🚌 🚇 🚕 🅿️ 🚚 ✈️'],
  ['Saúde e beleza', '🩺 💊 🦷 👓 🏥 🧠 🏋️ 🧘 💇 💄 🧴'],
  ['Lazer', '🎉 🎬 🎮 🎵 🎸 🎨 📷 ⚽ 🎣 🏕️ 🏖️ 🏨 🎟️'],
  ['Compras e presentes', '🛍️ 👕 👟 👜 💍 ⌚ 🎁 📦 💐'],
  ['Família e outros', '👶 🧸 👵 👪 🐾 🐶 🐱 🎂 💒 ⛪ 🙏 ❤️ ⭐ 🌎 🚨 📌'],
].map(([nome, icones]) => ({ nome, icones: icones.split(' ') }));
const CARD_COLORS = ['#6a4ce2','#257de0','#0f5b4a','#d0451b','#1c1b18','#c2185b','#8a6d1f'];

const NAV = [
  ['painel', 'Painel', 'i-home'],
  ['lancamentos', 'Lançamentos', 'i-list'],
  ['contas', 'Contas', 'i-bank'],
  ['cartoes', 'Cartões', 'i-card'],
  ['orcamento', 'Orçamento', 'i-target'],
  ['relatorios', 'Relatórios', 'i-chart'],
  ['ajustes', 'Ajustes', 'i-gear'],
];

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC_MAP[c]);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
const pad = (n) => String(n).padStart(2, '0');
const nowISO = () => new Date().toISOString();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sum = (arr, f = (x) => x) => arr.reduce((s, x) => s + f(x), 0);

/* Datas são sempre strings locais "YYYY-MM-DD": nunca passam por new Date(string),
   o que evita o deslocamento de fuso (UTC x GMT-3) que jogava o dia 01 para o mês anterior. */
function todayISO() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
const ymOf = (iso) => iso.slice(0, 7);
const daysIn = (y, m) => new Date(y, m, 0).getDate();
function addYM(ym, n) {
  let [y, m] = ym.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`;
}
function setDay(ym, d) { const [y, m] = ym.split('-').map(Number); return `${ym}-${pad(Math.min(d, daysIn(y, m)))}`; }
function addMonthsISO(iso, n) { return setDay(addYM(ymOf(iso), n), Number(iso.slice(8, 10))); }
function addDaysISO(iso, n) { const [y, m, d] = iso.split('-').map(Number); const t = new Date(y, m - 1, d + n); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; }
const endOfMonth = (ym) => setDay(ym, 31);
const fmtDate = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '';
/** Converte "dd/mm/aaaa" em "YYYY-MM-DD", ou null se a data não existir. */
function parseDateBR(s) {
  const [, d, m, y] = (/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s) || []).map(Number);
  return y >= 1900 && m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m) ? `${y}-${pad(m)}-${pad(d)}` : null;
}
const fmtDay = (iso) => `${iso.slice(8, 10)} ${MES_AB[Number(iso.slice(5, 7)) - 1]}`;
function ymLabel(ym, short = false) {
  const [y, m] = ym.split('-').map(Number);
  return short ? `${MES_AB[m - 1]}/${String(y).slice(2)}` : `${MESES[m - 1]} ${y}`;
}

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const BRL_COMPACT = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 });
const money = (c) => BRL.format((c || 0) / 100);
const moneyCompact = (c) => BRL_COMPACT.format((c || 0) / 100);
const moneyPlain = (c) => ((c || 0) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (c, tipo) => (tipo === 'receita' ? '+ ' : tipo === 'despesa' ? '− ' : tipo === 'transferencia' ? '⇄ ' : '') + money(c);
/** Classe de cor do valor: receita verde, despesa vermelha, movimentos internos neutros. */
const valClass = (tipo) => (tipo === 'receita' ? 'pos' : tipo === 'despesa' ? 'neg' : '');

/** Converte texto digitado em centavos (inteiro). Aceita "1.234,56", "1234.56", "R$ 50". */
function parseMoney(input) {
  let s = String(input ?? '').trim().replace(/[^\d,.-]/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const v = parseFloat(s);
  return Number.isFinite(v) ? Math.round(v * 100) : 0;
}
const parseTags = (s) => [...new Set(String(s || '').split(',').map((t) => t.trim().toLowerCase().replace(/^#/, '')).filter(Boolean))];
