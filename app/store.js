// HomeLedger state: loads the seed on first visit, then keeps every change
// in localStorage so the household's edits survive a reload.
import { SEED } from './data.js';

const STORAGE_KEY = 'homeledger-v1';

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.transactions) && parsed.budgets) return parsed;
    }
  } catch {
    // A damaged stored copy falls back to the seed.
  }
  return clone(SEED);
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable: the page still works for this visit.
  }
}

export function resetState() {
  localStorage.removeItem(STORAGE_KEY);
  return clone(SEED);
}

// --- Money and dates -------------------------------------------------------

const moneyFormat = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD',
});

export function money(amount) {
  return moneyFormat.format(amount);
}

export function signedMoney(amount) {
  return (amount < 0 ? '−' : '+') + moneyFormat.format(Math.abs(amount));
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December',
];

export function monthLabel(monthKey) {
  const [year, month] = monthKey.split('-').map(Number);
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

export function monthShort(monthKey) {
  const [year, month] = monthKey.split('-').map(Number);
  return `${MONTH_NAMES[month - 1].slice(0, 3)} ${String(year).slice(2)}`;
}

export function shiftMonth(monthKey, delta) {
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, month - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function formatDate(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return `${MONTH_NAMES[month - 1].slice(0, 3)} ${day}, ${year}`;
}

export function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// --- Summaries -------------------------------------------------------------

export function monthTransactions(state, monthKey) {
  return state.transactions.filter((t) => t.date.startsWith(monthKey));
}

export function monthTotals(state, monthKey) {
  let income = 0;
  let spending = 0;
  for (const t of monthTransactions(state, monthKey)) {
    if (t.amount >= 0) income += t.amount;
    else spending += -t.amount;
  }
  return { income, spending, saved: income - spending };
}

export function spendingByCategory(state, monthKey) {
  const totals = new Map();
  for (const t of monthTransactions(state, monthKey)) {
    if (t.amount < 0 && t.category !== 'Income') {
      totals.set(t.category, (totals.get(t.category) ?? 0) + -t.amount);
    }
  }
  return [...totals.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
}

export function budgetStatus(state, monthKey) {
  const spent = new Map(spendingByCategory(state, monthKey).map((row) => [row.category, row.amount]));
  return Object.entries(state.budgets)
    .map(([category, budget]) => {
      const used = spent.get(category) ?? 0;
      return { category, budget, used, left: budget - used, pct: budget > 0 ? used / budget : 0 };
    })
    .sort((a, b) => b.pct - a.pct);
}

export function monthlySeries(state) {
  const months = [...state.history];
  const keys = [...new Set(state.transactions.map((t) => t.date.slice(0, 7)))].sort();
  for (const key of keys) {
    const { income, spending } = monthTotals(state, key);
    if (!months.some((m) => m.month === key)) months.push({ month: key, income, spending });
  }
  return months.sort((a, b) => a.month.localeCompare(b.month));
}

export function nextId(prefix, items) {
  let max = 0;
  for (const item of items) {
    const n = Number(String(item.id).replace(prefix, ''));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}${max + 1}`;
}
