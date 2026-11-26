// HomeLedger — the whole household budget app in one module:
// hash routing, six views, and every control wired to the stored state.
import { CATEGORIES, CATEGORY_COLORS } from './data.js';
import { barChart, donutChart, monthlyBars } from './charts.js';
import {
  loadState, saveState, money, signedMoney, monthLabel, monthShort,
  shiftMonth, todayKey, formatDate, escapeHtml, monthTransactions,
  monthTotals, spendingByCategory, budgetStatus, monthlySeries, nextId,
} from './store.js';

const state = loadState();
const view = document.getElementById('view');
const monthLabelEl = document.getElementById('month-label');

let editingId = null; // transaction being edited in the form, if any

function render() {
  monthLabelEl.textContent = monthLabel(state.month);
  const hash = location.hash || '#/dashboard';
  const route = hash.replace(/^#\//, '').split('/')[0] || 'dashboard';
  document.querySelectorAll('.mainnav a').forEach((a) => {
    a.classList.toggle('active', a.dataset.route === route);
  });
  const pages = { dashboard, transactions, budgets, goals, bills, reports };
  view.innerHTML = (pages[route] ?? dashboard)();
  bindCommon();
  ({ transactions: bindTransactions, budgets: bindBudgets, goals: bindGoals, bills: bindBills }[route] ?? (() => {}))();
}

function pageHead(title, intro) {
  return `<div class="page-head"><h1>${title}</h1><p>${intro}</p></div>`;
}

function barClass(pct) {
  if (pct > 1) return 'bar over';
  if (pct > 0.85) return 'bar warn';
  return 'bar';
}

function budgetRow(row, withButton) {
  const pct = Math.min(row.pct, 1) * 100;
  return `<div class="budget-row">
    <div class="row-top"><span>${escapeHtml(row.category)}</span>
      <span class="amt${row.left < 0 ? ' over' : ''}">${money(row.used)} of ${money(row.budget)}</span></div>
    <div class="${barClass(row.pct)}"><span style="width:${pct.toFixed(1)}%"></span></div>
    <div class="row-sub"><span>${row.left >= 0 ? `${money(row.left)} left` : `${money(-row.left)} over budget`}</span>
      ${withButton ? `<button type="button" class="ghost" data-set-budget="${escapeHtml(row.category)}">Set budget</button>` : ''}</div>
  </div>`;
}

function transactionRows(list) {
  if (list.length === 0) return '<p class="empty">No transactions match this view yet — add one below and it will show up here.</p>';
  return `<div class="scroll-x"><table>
    <thead><tr><th>Date</th><th>Description</th><th>Category</th><th class="num">Amount</th><th></th></tr></thead>
    <tbody>${list.map((t) => `<tr>
      <td>${formatDate(t.date)}</td>
      <td>${escapeHtml(t.description)}</td>
      <td><span class="cat${t.category === 'Income' ? ' income' : ''}">${escapeHtml(t.category)}</span></td>
      <td class="num ${t.amount >= 0 ? 'amount-in' : 'amount-out'}">${signedMoney(t.amount)}</td>
      <td class="num"><button type="button" class="ghost" data-edit-tx="${t.id}">Edit</button>
        <button type="button" class="danger" data-delete-tx="${t.id}">Delete</button></td>
    </tr>`).join('')}</tbody></table></div>`;
}

// --- Dashboard -------------------------------------------------------------

function dashboard() {
  const totals = monthTotals(state, state.month);
  const byCat = spendingByCategory(state, state.month);
  const budgets = budgetStatus(state, state.month).slice(0, 4);
  const recent = [...monthTransactions(state, state.month)]
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).slice(0, 6);
  const unpaidBills = state.bills
    .filter((b) => !b.paidMonths.includes(state.month))
    .sort((a, b) => a.dueDay - b.dueDay);
  const upcoming = unpaidBills.slice(0, 4);
  const totalBudget = Object.values(state.budgets).reduce((s, v) => s + v, 0);
  const spent = totals.spending;
  const savingsRate = totals.income > 0 ? Math.max(0, totals.saved / totals.income) : 0;
  const callout = totals.saved >= 0
    ? `<div class="callout"><p><b>${monthLabel(state.month)} is on track.</b> After ${money(totals.spending)} of spending, the household kept ${money(totals.saved)} — a ${Math.round(savingsRate * 100)}% savings rate. The biggest cost so far is ${byCat[0]?.category ?? 'spending'} at ${money(byCat[0]?.amount ?? 0)}.</p></div>`
    : `<div class="callout"><p><b>${monthLabel(state.month)} is over income by ${money(-totals.saved)}.</b> Spending of ${money(totals.spending)} passed income of ${money(totals.income)} — the biggest lever is ${byCat[0]?.category ?? 'spending'} at ${money(byCat[0]?.amount ?? 0)}.</p></div>`;

  return `${pageHead('Dashboard', `How the Rivera household's money is doing in ${monthLabel(state.month)} — income, spending, budgets, goals and bills at a glance.`)}
  ${callout}
  <div class="grid grid-4" style="margin-bottom:16px">
    <div class="card stat"><div class="label">Income</div><div class="value positive">${money(totals.income)}</div><div class="sub">Salary + freelance</div></div>
    <div class="card stat"><div class="label">Spending</div><div class="value">${money(totals.spending)}</div><div class="sub">of ${money(totalBudget)} budgeted</div></div>
    <div class="card stat"><div class="label">Left to save</div><div class="value ${totals.saved >= 0 ? 'positive' : 'negative'}">${money(totals.saved)}</div><div class="sub">${Math.round(savingsRate * 100)}% savings rate</div></div>
    <div class="card stat"><div class="label">Bills still to pay</div><div class="value">${unpaidBills.length}</div><div class="sub">${upcoming.length ? `Next: ${escapeHtml(upcoming[0].name)} — ${money(upcoming[0].amount)}` : 'All paid for this month'}</div></div>
  </div>
  <div class="grid grid-2">
    <section class="card"><h2>Spending by category</h2>
      <p class="hint">Where ${monthLabel(state.month)}'s money went, biggest first.</p>
      ${barChart(byCat)}
      <div class="legend">${byCat.map((r) => `<span><span class="swatch" style="background:${CATEGORY_COLORS[r.category] ?? '#57534e'}"></span>${escapeHtml(r.category)}</span>`).join('')}</div>
      <p style="margin:14px 0 0"><a href="#/reports">See the full reports →</a></p>
    </section>
    <section class="card"><h2>Budgets to watch</h2>
      <p class="hint">The four categories closest to — or over — their limit.</p>
      ${budgets.map((b) => budgetRow(b, false)).join('')}
      <p style="margin:14px 0 0"><a href="#/budgets">Adjust budgets →</a></p>
    </section>
  </div>
  <div class="grid grid-2">
    <section class="card"><h2>Upcoming bills</h2>
      <p class="hint">Still unpaid in ${monthLabel(state.month)}.</p>
      ${upcoming.length ? upcoming.map((b) => `<div class="bill-row"><div class="grow"><div class="name">${escapeHtml(b.name)}</div><div class="meta">Due on the ${b.dueDay}${ordinal(b.dueDay)} · ${b.autopay ? 'Autopay on' : 'Pay manually'}</div></div><span class="goal-amount">${money(b.amount)}</span></div>`).join('') : '<p class="empty">Every bill is paid for this month. Nicely done.</p>'}
      <p style="margin:14px 0 0"><a href="#/bills">All bills →</a></p>
    </section>
    <section class="card"><h2>Savings goals</h2>
      <p class="hint">What the household is setting money aside for.</p>
      ${state.goals.map((g) => goalRow(g, false)).join('')}
      <p style="margin:14px 0 0"><a href="#/goals">Add money to a goal →</a></p>
    </section>
  </div>
  <section class="card"><h2>Recent transactions</h2>
    <p class="hint">The latest money in and out in ${monthLabel(state.month)}.</p>
    ${transactionRows(recent)}
    <p style="margin:14px 0 0"><a href="#/transactions">All transactions →</a></p>
  </section>`;
}

function ordinal(day) {
  if (day === 1 || day === 21 || day === 31) return 'st';
  if (day === 2 || day === 22) return 'nd';
  if (day === 3 || day === 23) return 'rd';
  return 'th';
}

// --- Transactions ----------------------------------------------------------

function transactions() {
  const filter = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const category = filter.get('cat') ?? 'All';
  const type = filter.get('type') ?? 'All';
  let list = [...monthTransactions(state, state.month)]
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  if (category !== 'All') list = list.filter((t) => t.category === category);
  if (type === 'Income') list = list.filter((t) => t.amount >= 0);
  if (type === 'Spending') list = list.filter((t) => t.amount < 0);
  const totals = monthTotals(state, state.month);
  const edit = editingId ? state.transactions.find((t) => t.id === editingId) : null;

  return `${pageHead('Transactions', `Every dollar in and out in ${monthLabel(state.month)} — ${list.length} shown, ${money(totals.income)} in and ${money(totals.spending)} out. Add, edit or delete any of them.`)}
  <div class="toolbar">
    <label class="field">Category
      <select id="filter-cat">${['All', ...CATEGORIES].map((c) => `<option${c === category ? ' selected' : ''}>${c}</option>`).join('')}</select>
    </label>
    <label class="field">Type
      <select id="filter-type">${['All', 'Income', 'Spending'].map((c) => `<option${c === type ? ' selected' : ''}>${c}</option>`).join('')}</select>
    </label>
  </div>
  <section class="card">${transactionRows(list)}</section>
  <section class="card"><h2>${edit ? 'Edit transaction' : 'Add a transaction'}</h2>
    <p class="hint">${edit ? `Editing “${escapeHtml(edit.description)}” — save to keep the change, or cancel to leave it as it is.` : 'Record money in or out. Expenses are stored as spending; income as money in.'}</p>
    <form id="tx-form" class="inline-form">
      <label class="field">Date<input type="date" name="date" required value="${edit?.date ?? todayKey()}"></label>
      <label class="field">Description<input type="text" name="description" required maxlength="80" placeholder="e.g. GreenMart weekly shop" value="${edit ? escapeHtml(edit.description) : ''}" style="min-width:220px"></label>
      <label class="field">Category<select name="category">${CATEGORIES.map((c) => `<option${edit?.category === c ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
      <label class="field">Type<select name="kind"><option value="expense"${edit && edit.amount < 0 ? ' selected' : ''}>Expense</option><option value="income"${edit && edit.amount >= 0 ? ' selected' : ''}>Income</option></select></label>
      <label class="field">Amount ($)<input type="number" name="amount" required min="0.01" step="0.01" placeholder="0.00" value="${edit ? Math.abs(edit.amount).toFixed(2) : ''}"></label>
      <button type="submit">${edit ? 'Save changes' : 'Add transaction'}</button>
      ${edit ? '<button type="button" class="secondary" id="cancel-edit">Cancel</button>' : ''}
    </form>
  </section>`;
}

// --- Budgets ---------------------------------------------------------------

function budgets() {
  const rows = budgetStatus(state, state.month);
  const totalBudget = Object.values(state.budgets).reduce((s, v) => s + v, 0);
  const totalSpent = rows.reduce((s, r) => s + r.used, 0);
  const over = rows.filter((r) => r.left < 0);
  return `${pageHead('Budgets', `A spending limit for every category in ${monthLabel(state.month)} — ${money(totalSpent)} of ${money(totalBudget)} used so far${over.length ? `, and ${over.length} categor${over.length === 1 ? 'y is' : 'ies are'} over.` : '.'}`)}
  <section class="card"><h2>Set or adjust a budget</h2>
    <p class="hint">Pick a category and a monthly limit. The change applies to this month and the months after it.</p>
    <form id="budget-form" class="inline-form">
      <label class="field">Category<select name="category">${CATEGORIES.filter((c) => c !== 'Income').map((c) => `<option>${c}</option>`).join('')}</select></label>
      <label class="field">Monthly limit ($)<input type="number" name="amount" required min="0" step="1" placeholder="e.g. 650"></label>
      <button type="submit">Save budget</button>
    </form>
  </section>
  <div class="grid grid-2">
    <section class="card"><h2>All categories</h2>${rows.map((r) => budgetRow(r, true)).join('')}</section>
    <section class="card"><h2>How to read this</h2>
      <p class="hint">A green bar is inside its limit, amber is past 85%, red is over. Categories are listed by how much of their limit is used, most-used first.</p>
      <div class="kv"><span>Total budgeted</span><b>${money(totalBudget)}</b></div>
      <div class="kv"><span>Total spent</span><b>${money(totalSpent)}</b></div>
      <div class="kv"><span>Still available</span><b>${money(totalBudget - totalSpent)}</b></div>
      <div class="kv"><span>Categories over budget</span><b>${over.length}</b></div>
      <p class="hint" style="margin-top:14px">Tip: when a category runs over, move money from one with room left instead of raising the total — the household's overall limit stays honest that way.</p>
    </section>
  </div>`;
}

// --- Savings goals ---------------------------------------------------------

function goalRow(goal, withActions) {
  const pct = goal.target > 0 ? Math.min(goal.saved / goal.target, 1) : 0;
  return `<div class="goal-row"><div class="grow">
      <div class="name">${escapeHtml(goal.name)}</div>
      <div class="meta">${escapeHtml(goal.note)}</div>
      <div class="bar"><span style="width:${(pct * 100).toFixed(1)}%"></span></div>
      <div class="meta">${Math.round(pct * 100)}% saved · ${money(goal.target - goal.saved)} to go</div>
    </div>
    <span class="goal-amount">${money(goal.saved)} <small>of ${money(goal.target)}</small></span>
    ${withActions ? `<button type="button" class="secondary" data-contribute="${goal.id}">Add money</button>` : ''}
  </div>`;
}

function goals() {
  const totalSaved = state.goals.reduce((s, g) => s + g.saved, 0);
  const totalTarget = state.goals.reduce((s, g) => s + g.target, 0);
  return `${pageHead('Savings goals', `The things the household is saving for — ${money(totalSaved)} of ${money(totalTarget)} set aside so far. Add money whenever there is some to spare.`)}
  <section class="card"><h2>Goals</h2>${state.goals.map((g) => goalRow(g, true)).join('')}</section>
  <div class="grid grid-2">
    <section class="card"><h2>Add money to a goal</h2>
      <p class="hint">Move money from this month's leftover into a goal.</p>
      <form id="contribute-form" class="inline-form">
        <label class="field">Goal<select name="goal">${state.goals.map((g) => `<option value="${g.id}">${escapeHtml(g.name)}</option>`).join('')}</select></label>
        <label class="field">Amount ($)<input type="number" name="amount" required min="0.01" step="0.01" placeholder="e.g. 50"></label>
        <button type="submit">Add to goal</button>
      </form>
    </section>
    <section class="card"><h2>Start a new goal</h2>
      <p class="hint">Name it, set the target, and it joins the list above.</p>
      <form id="goal-form" class="inline-form">
        <label class="field">Goal name<input type="text" name="name" required maxlength="60" placeholder="e.g. New washing machine"></label>
        <label class="field">Target ($)<input type="number" name="target" required min="1" step="1" placeholder="e.g. 800"></label>
        <button type="submit">Create goal</button>
      </form>
    </section>
  </div>`;
}

// --- Bills -----------------------------------------------------------------

function bills() {
  const paid = state.bills.filter((b) => b.paidMonths.includes(state.month));
  const unpaid = state.bills.filter((b) => !b.paidMonths.includes(state.month));
  const dueTotal = unpaid.reduce((s, b) => s + b.amount, 0);
  const today = new Date();
  const inCurrentMonth = state.month === `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  function statusOf(bill) {
    if (bill.paidMonths.includes(state.month)) return '<span class="pill paid">Paid</span>';
    if (inCurrentMonth && bill.dueDay < today.getDate()) return '<span class="pill overdue">Overdue</span>';
    return '<span class="pill due">Due soon</span>';
  }
  function billRow(bill) {
    const isPaid = bill.paidMonths.includes(state.month);
    return `<div class="bill-row"><div class="grow">
        <div class="name">${escapeHtml(bill.name)}</div>
        <div class="meta">Due on the ${bill.dueDay}${ordinal(bill.dueDay)} of each month · ${bill.autopay ? 'Autopay on' : 'Pay manually'}</div>
      </div>
      ${statusOf(bill)}
      <span class="goal-amount">${money(bill.amount)}</span>
      ${isPaid
        ? `<button type="button" class="ghost" data-unpay-bill="${bill.id}">Mark unpaid</button>`
        : `<button type="button" data-pay-bill="${bill.id}">Mark paid</button>`}
    </div>`;
  }
  return `${pageHead('Bills & recurring', `The household's regular bills for ${monthLabel(state.month)} — ${paid.length} of ${state.bills.length} paid, ${money(dueTotal)} still to go out.`)}
  <section class="card"><h2>Still to pay — ${money(dueTotal)}</h2>
    ${unpaid.length ? unpaid.sort((a, b) => a.dueDay - b.dueDay).map(billRow).join('') : '<p class="empty">Nothing left to pay this month.</p>'}
  </section>
  <section class="card"><h2>Paid this month</h2>
    ${paid.length ? paid.sort((a, b) => a.dueDay - b.dueDay).map(billRow).join('') : '<p class="empty">No bills marked paid yet this month.</p>'}
  </section>
  <section class="card"><h2>Add a recurring bill</h2>
    <p class="hint">It will appear in every month, due on the day you pick.</p>
    <form id="bill-form" class="inline-form">
      <label class="field">Bill name<input type="text" name="name" required maxlength="60" placeholder="e.g. Water"></label>
      <label class="field">Amount ($)<input type="number" name="amount" required min="0.01" step="0.01" placeholder="e.g. 48"></label>
      <label class="field">Due day<input type="number" name="dueDay" required min="1" max="28" step="1" placeholder="e.g. 15"></label>
      <label class="field">Autopay<select name="autopay"><option value="yes">Yes</option><option value="no">No</option></select></label>
      <button type="submit">Add bill</button>
    </form>
  </section>`;
}

// --- Reports ---------------------------------------------------------------

function reports() {
  const series = monthlySeries(state).slice(-6);
  const labelled = series.map((m) => ({ ...m, label: monthShort(m.month) }));
  const byCat = spendingByCategory(state, state.month);
  const totals = monthTotals(state, state.month);
  const prev = monthTotals(state, shiftMonth(state.month, -1));
  const change = totals.spending - prev.spending;
  const totalBudget = Object.values(state.budgets).reduce((s, v) => s + v, 0);
  const top = byCat[0];
  return `${pageHead('Reports', `Six months of the household's money, side by side — income against spending, and where ${monthLabel(state.month)}'s spending actually went.`)}
  <div class="grid grid-4" style="margin-bottom:16px">
    <div class="card stat"><div class="label">Spending vs last month</div><div class="value ${change <= 0 ? 'positive' : 'negative'}">${change <= 0 ? '−' : '+'}${money(Math.abs(change))}</div><div class="sub">${change <= 0 ? 'Less than last month' : 'More than last month'}</div></div>
    <div class="card stat"><div class="label">Savings rate</div><div class="value positive">${totals.income > 0 ? Math.round((totals.saved / totals.income) * 100) : 0}%</div><div class="sub">${money(totals.saved)} kept of ${money(totals.income)}</div></div>
    <div class="card stat"><div class="label">Biggest category</div><div class="value" style="font-size:24px">${escapeHtml(top?.category ?? '—')}</div><div class="sub">${top ? `${money(top.amount)} · ${Math.round((top.amount / Math.max(totals.spending, 1)) * 100)}% of spending` : 'No spending yet'}</div></div>
    <div class="card stat"><div class="label">Budget used</div><div class="value">${totalBudget > 0 ? Math.round((totals.spending / totalBudget) * 100) : 0}%</div><div class="sub">${money(totals.spending)} of ${money(totalBudget)}</div></div>
  </div>
  <section class="card"><h2>Income vs spending — last 6 months</h2>
    <p class="hint">Green is money in, amber is money out. July's spike was the summer holiday; spending has stayed below income every month since.</p>
    ${monthlyBars(labelled)}
    <div class="legend"><span><span class="swatch" style="background:#166534"></span>Income</span><span><span class="swatch" style="background:#d97706"></span>Spending</span></div>
    <div class="scroll-x"><table style="margin-top:14px">
      <thead><tr><th>Month</th><th class="num">Income</th><th class="num">Spending</th><th class="num">Saved</th><th class="num">Savings rate</th></tr></thead>
      <tbody>${[...labelled].reverse().map((m) => `<tr><td>${monthLabel(m.month)}</td><td class="num amount-in">${money(m.income)}</td><td class="num">${money(m.spending)}</td><td class="num">${money(m.income - m.spending)}</td><td class="num">${m.income > 0 ? Math.round(((m.income - m.spending) / m.income) * 100) : 0}%</td></tr>`).join('')}</tbody>
    </table></div>
  </section>
  <div class="grid grid-2">
    <section class="card"><h2>Where ${monthLabel(state.month)} went</h2>
      <p class="hint">Share of this month's spending by category.</p>
      ${donutChart(byCat)}
      <div class="legend">${byCat.map((r) => `<span><span class="swatch" style="background:${CATEGORY_COLORS[r.category] ?? '#57534e'}"></span>${escapeHtml(r.category)} — ${money(r.amount)}</span>`).join('')}</div>
    </section>
    <section class="card"><h2>Category breakdown</h2>
      <p class="hint">Every category's spending against its budget this month.</p>
      ${budgetStatus(state, state.month).map((r) => budgetRow(r, false)).join('')}
    </section>
  </div>`;
}

// --- Wiring: every button and form on the page -----------------------------

function bindCommon() {
  view.querySelectorAll('[data-delete-tx]').forEach((button) => {
    button.addEventListener('click', () => {
      const tx = state.transactions.find((t) => t.id === button.dataset.deleteTx);
      if (tx && window.confirm(`Delete “${tx.description}” (${signedMoney(tx.amount)})?`)) {
        state.transactions = state.transactions.filter((t) => t.id !== tx.id);
        if (editingId === tx.id) editingId = null;
        saveState(state);
        render();
      }
    });
  });
  view.querySelectorAll('[data-edit-tx]').forEach((button) => {
    button.addEventListener('click', () => {
      editingId = button.dataset.editTx;
      render();
      document.getElementById('tx-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });
}

function bindTransactions() {
  const catFilter = document.getElementById('filter-cat');
  const typeFilter = document.getElementById('filter-type');
  const applyFilters = () => {
    const params = new URLSearchParams();
    if (catFilter.value !== 'All') params.set('cat', catFilter.value);
    if (typeFilter.value !== 'All') params.set('type', typeFilter.value);
    const query = params.toString();
    location.hash = `#/transactions${query ? `?${query}` : ''}`;
    if (!query && location.hash === '#/transactions') render();
  };
  catFilter?.addEventListener('change', applyFilters);
  typeFilter?.addEventListener('change', applyFilters);

  document.getElementById('cancel-edit')?.addEventListener('click', () => {
    editingId = null;
    render();
  });

  document.getElementById('tx-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    const amount = Number(form.get('amount'));
    if (!Number.isFinite(amount) || amount <= 0) return;
    const signed = form.get('kind') === 'income' ? amount : -amount;
    const description = String(form.get('description')).trim();
    const date = String(form.get('date'));
    const category = form.get('kind') === 'income' ? 'Income' : String(form.get('category'));
    if (editingId) {
      const tx = state.transactions.find((t) => t.id === editingId);
      if (tx) {
        tx.date = date;
        tx.description = description;
        tx.category = category;
        tx.amount = signed;
      }
      editingId = null;
    } else {
      state.transactions.push({
        id: nextId('t', state.transactions),
        date, description, category, amount: signed,
      });
    }
    saveState(state);
    render();
  });
}

function bindBudgets() {
  document.getElementById('budget-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    const category = String(form.get('category'));
    const amount = Number(form.get('amount'));
    if (!Number.isFinite(amount) || amount < 0) return;
    state.budgets[category] = amount;
    saveState(state);
    render();
  });
  view.querySelectorAll('[data-set-budget]').forEach((button) => {
    button.addEventListener('click', () => {
      const select = document.querySelector('#budget-form select[name="category"]');
      const input = document.querySelector('#budget-form input[name="amount"]');
      if (select) select.value = button.dataset.setBudget;
      if (input) {
        input.value = String(state.budgets[button.dataset.setBudget] ?? '');
        input.focus();
      }
      document.getElementById('budget-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });
}

function bindGoals() {
  document.getElementById('contribute-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    const goal = state.goals.find((g) => g.id === String(form.get('goal')));
    const amount = Number(form.get('amount'));
    if (goal && Number.isFinite(amount) && amount > 0) {
      goal.saved = Math.min(goal.target, goal.saved + amount);
      saveState(state);
      render();
    }
  });
  document.getElementById('goal-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    const name = String(form.get('name')).trim();
    const target = Number(form.get('target'));
    if (name && Number.isFinite(target) && target > 0) {
      state.goals.push({ id: nextId('g', state.goals), name, target, saved: 0, note: 'A new goal — add money whenever there is some to spare.' });
      saveState(state);
      render();
    }
  });
  view.querySelectorAll('[data-contribute]').forEach((button) => {
    button.addEventListener('click', () => {
      const select = document.querySelector('#contribute-form select[name="goal"]');
      if (select) select.value = button.dataset.contribute;
      document.getElementById('contribute-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.querySelector('#contribute-form input[name="amount"]')?.focus();
    });
  });
}

function bindBills() {
  view.querySelectorAll('[data-pay-bill]').forEach((button) => {
    button.addEventListener('click', () => {
      const bill = state.bills.find((b) => b.id === button.dataset.payBill);
      if (bill && !bill.paidMonths.includes(state.month)) {
        bill.paidMonths.push(state.month);
        saveState(state);
        render();
      }
    });
  });
  view.querySelectorAll('[data-unpay-bill]').forEach((button) => {
    button.addEventListener('click', () => {
      const bill = state.bills.find((b) => b.id === button.dataset.unpayBill);
      if (bill) {
        bill.paidMonths = bill.paidMonths.filter((m) => m !== state.month);
        saveState(state);
        render();
      }
    });
  });
  document.getElementById('bill-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    const name = String(form.get('name')).trim();
    const amount = Number(form.get('amount'));
    const dueDay = Number(form.get('dueDay'));
    if (name && Number.isFinite(amount) && amount > 0 && Number.isInteger(dueDay) && dueDay >= 1 && dueDay <= 28) {
      state.bills.push({
        id: nextId('b', state.bills), name, amount, dueDay,
        autopay: form.get('autopay') === 'yes', paidMonths: [],
      });
      saveState(state);
      render();
    }
  });
}

// --- Boot ------------------------------------------------------------------

document.getElementById('month-prev')?.addEventListener('click', () => {
  state.month = shiftMonth(state.month, -1);
  saveState(state);
  render();
});
document.getElementById('month-next')?.addEventListener('click', () => {
  state.month = shiftMonth(state.month, 1);
  saveState(state);
  render();
});
window.addEventListener('hashchange', () => {
  editingId = null;
  render();
});
if (!location.hash) location.hash = '#/dashboard';
render();
