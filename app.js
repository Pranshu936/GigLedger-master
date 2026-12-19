import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./supabase-config.js";

(() => {
  "use strict";

  const CURRENCIES = {
    USD: { symbol: "$", locale: "en-US" },
    EUR: { symbol: "€", locale: "de-DE" },
    GBP: { symbol: "£", locale: "en-GB" },
    CAD: { symbol: "CA$", locale: "en-CA" },
    AUD: { symbol: "A$", locale: "en-AU" },
    INR: { symbol: "₹", locale: "en-IN" },
    JPY: { symbol: "¥", locale: "ja-JP" }
  };
  const SHOWCASE_ACCOUNT_EMAIL = "93.6pranshukumar@gmail.com";
  const today = new Date();
  const dateOffset = (days) => {
    const date = new Date(today);
    date.setDate(date.getDate() + days);
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
  };
  const initialState = () => ({
    taxRate: 0.3,
    currency: "USD",
    theme: "light",
    transactions: [],
    recurringTransactions: [],
    clients: [],
    projects: [],
    invoices: [],
    goals: [],
    goalContributions: [],
    taxChecklist: [],
    taxReserveContributions: [],
    onboardingComplete: false,
    collectionSearch: "",
    reportsYear: today.getFullYear(),
    overviewPeriod: "month",
    taxYear: today.getFullYear(),
    transactionSearch: "",
    transactionType: "all",
    transactionCategory: "all",
    deductibleOnly: false
  });
  const RECORD_FIELDS = {
    clients: [
      { key: "name", label: "Client name", type: "text", required: true, maxLength: 120 },
      { key: "company", label: "Company", type: "text", maxLength: 120 },
      { key: "email", label: "Email", type: "email", maxLength: 254 },
      { key: "phone", label: "Phone", type: "tel", maxLength: 40 },
      { key: "notes", label: "Notes", type: "textarea", maxLength: 1000 }
    ],
    projects: [
      { key: "title", label: "Project name", type: "text", required: true, maxLength: 120 },
      { key: "client_name", label: "Client", type: "text", maxLength: 120 },
      { key: "description", label: "Description", type: "textarea", maxLength: 1000 },
      { key: "status", label: "Status", type: "select", options: [["planned", "Planned"], ["in_progress", "In progress"], ["completed", "Completed"]] },
      { key: "due_date", label: "Due date", type: "date" },
      { key: "budget", label: "Budget", type: "number", min: 0, step: 0.01, required: true },
      { key: "progress", label: "Progress (%)", type: "number", min: 0, max: 100, step: 1, required: true }
    ],
    invoices: [
      { key: "invoice_number", label: "Invoice number", type: "text", required: true, maxLength: 32 },
      { key: "client_name", label: "Client", type: "text", required: true, maxLength: 120 },
      { key: "description", label: "Description", type: "text", required: true, maxLength: 240 },
      { key: "amount", label: "Amount", type: "number", min: 0.01, step: 0.01, required: true },
      { key: "status", label: "Status", type: "select", options: [["draft", "Draft"], ["sent", "Sent"], ["paid", "Paid"], ["overdue", "Overdue"], ["cancelled", "Cancelled"]] },
      { key: "issue_date", label: "Issue date", type: "date", required: true },
      { key: "due_date", label: "Due date", type: "date", required: true }
    ],
    goals: [
      { key: "name", label: "Goal name", type: "text", required: true, maxLength: 120 },
      { key: "description", label: "Description", type: "textarea", maxLength: 1000 },
      { key: "current_amount", label: "Saved so far", type: "number", min: 0, step: 0.01, required: true },
      { key: "target_amount", label: "Target amount", type: "number", min: 0.01, step: 0.01, required: true },
      { key: "target_date", label: "Target date", type: "date" }
    ],
    recurring: [
      { key: "description", label: "Description", type: "text", required: true, maxLength: 80 },
      { key: "amount", label: "Amount", type: "number", min: 0.01, step: 0.01, required: true },
      { key: "type", label: "Type", type: "select", options: [["income", "Income"], ["expense", "Expense"]] },
      { key: "category", label: "Category", type: "text", required: true, maxLength: 80 },
      { key: "frequency", label: "Repeats", type: "select", options: [["weekly", "Weekly"], ["monthly", "Monthly"], ["yearly", "Yearly"]] },
      { key: "next_date", label: "Next occurrence", type: "date", required: true },
      { key: "end_date", label: "Stop after (optional)", type: "date" },
      { key: "deductible", label: "Tax deductible (expense only)", type: "checkbox" },
      { key: "active", label: "Schedule active", type: "checkbox" }
    ]
  };
  const RECORD_TITLES = { clients: "client", projects: "project", invoices: "invoice", goals: "savings goal", recurring: "recurring transaction" };
  const RECORD_TABLES = { clients: "clients", projects: "projects", invoices: "invoices", goals: "goals", recurring: "recurring_transactions" };
  const canManageShowcaseData = () => currentUser?.email?.trim().toLowerCase() === SHOWCASE_ACCOUNT_EMAIL;

  function jwtRole(key) {
    try {
      const payload = key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, "="))).role;
    } catch {
      return null;
    }
  }

  const publicKeyIsSafe = /^sb_publishable_[A-Za-z0-9_-]+$/.test(SUPABASE_ANON_KEY) ||
    (SUPABASE_ANON_KEY.startsWith("eyJ") && jwtRole(SUPABASE_ANON_KEY) === "anon");
  const isSupabaseConfigured = (() => {
    try {
      const url = new URL(SUPABASE_URL);
      return url.protocol === "https:" && !url.hostname.includes("YOUR_") &&
        publicKeyIsSafe && !SUPABASE_ANON_KEY.includes("YOUR_");
    } catch {
      return false;
    }
  })();
  const hasServiceKey = SUPABASE_ANON_KEY.startsWith("sb_secret_") ||
    (SUPABASE_ANON_KEY.startsWith("eyJ") && jwtRole(SUPABASE_ANON_KEY) === "service_role");
  const supabase = isSupabaseConfigured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true, flowType: "pkce" }
  }) : null;
  let state = initialState();
  let currentUser = null;
  let currentProfile = null;
  let loadedUserId = null;
  const userLoads = new Map();
  let authMode = "signin";
  let isAuthBusy = false;
  let activeView = "overview";
  let editingId = null;
  let chartResizeObserver;
  let toastTimer;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const page = $("#page-content");
  const dialog = $("#transaction-dialog");
  const form = $("#transaction-form");
  const recordDialog = $("#record-dialog");
  const recordForm = $("#record-form");

  const initials = (value) => String(value || "").trim().split(/\s+/).filter(Boolean).slice(0, 2)
    .map((part) => part[0].toUpperCase()).join("") || "GL";
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const money = (amount) => {
    const currency = CURRENCIES[state.currency] || CURRENCIES.USD;
    return new Intl.NumberFormat(currency.locale, {
      style: "currency", currency: state.currency,
      maximumFractionDigits: state.currency === "JPY" ? 0 : 2
    }).format(amount);
  };
  const shortDate = (value) => new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(`${value}T12:00:00`));
  const monthLabel = (date) => new Intl.DateTimeFormat(undefined, { month: "short" }).format(date);
  const periodTransactions = () => state.transactions.filter((item) => {
    const date = new Date(`${item.date}T12:00:00`);
    if (state.overviewPeriod === "year") return date.getFullYear() === today.getFullYear();
    if (state.overviewPeriod === "quarter") {
      return date >= new Date(today.getFullYear(), today.getMonth() - 2, 1) &&
        date < new Date(today.getFullYear(), today.getMonth() + 1, 1);
    }
    return date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth();
  });
  const totals = (items) => items.reduce((result, item) => {
    result[item.type] += Number(item.amount);
    if (item.type === "expense" && item.deductible) result.deductions += Number(item.amount);
    return result;
  }, { income: 0, expense: 0, deductions: 0 });

  function loadTheme(userId) {
    try {
      return localStorage.getItem(`gigledger.theme.${userId}`) === "dark" ? "dark" : "light";
    } catch (error) {
      console.error("Could not read the saved theme preference.", error);
      return "light";
    }
  }

  function loadAuthTheme() {
    try {
      return localStorage.getItem("gigledger.auth-theme") === "dark" ? "dark" : "light";
    } catch (error) {
      console.error("Could not read the saved sign-in theme preference.", error);
      return "light";
    }
  }

  function saveTheme() {
    try {
      localStorage.setItem(`gigledger.theme.${currentUser.id}`, state.theme);
      return true;
    } catch (error) {
      console.error("Could not save the theme preference.", error);
      showToast("Your theme could not be saved in this browser.", true);
      return false;
    }
  }

  function normalizeTransaction(item) {
    return {
      id: item.id,
      description: item.description,
      amount: Number(item.amount),
      type: item.type,
      category: item.category,
      date: item.date,
      deductible: Boolean(item.deductible),
      is_demo: Boolean(item.is_demo),
      receipt_path: item.receipt_path || null,
      receipt_name: item.receipt_name || null
    };
  }

  function showToast(message, isError = false) {
    const region = $("#toast-region");
    const toast = document.createElement("div");
    toast.className = `toast${isError ? " error" : ""}`;
    toast.textContent = message;
    region.append(toast);
    window.setTimeout(() => toast.remove(), 3500);
  }

  function appHeader(title, subtitle, action = "") {
    return `<div class="page-heading">
      <div><span class="eyebrow">YOUR FREELANCE FINANCES</span><h1>${title}</h1><p>${subtitle}</p></div>
      ${action}
    </div>`;
  }

  function overviewView() {
    const periodItems = periodTransactions();
    const monthly = totals(periodItems);
    const allTime = totals(state.transactions);
    const currentYear = state.transactions.filter((item) => new Date(`${item.date}T12:00:00`).getFullYear() === today.getFullYear());
    const year = totals(currentYear);
    const reserve = Math.max(0, (year.income - year.deductions) * state.taxRate);
    const safeToSpend = allTime.income - allTime.expense - reserve;
    const averageExpenses = monthly.expense || allTime.expense / Math.max(1, new Set(state.transactions.map((item) => item.date.slice(0, 7))).size);
    const runway = averageExpenses > 0 ? Math.max(0, safeToSpend / averageExpenses) : Infinity;
    const recent = [...state.transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
    const taxPercent = Math.round(state.taxRate * 100);
    const periodLabel = state.overviewPeriod === "year" ? "this year" : state.overviewPeriod === "quarter" ? "the last 3 months" : "this month";
    const goals = state.goals.slice(0, 2);
    const invoices = [...state.invoices].filter((invoice) => ["sent", "overdue"].includes(invoice.status))
      .sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 2);
    const onboarding = state.onboardingComplete ? "" : `<section class="panel onboarding-panel"><div><span class="eyebrow">A QUICK START</span><h2>Make this workspace yours</h2><p>Add a transaction, create a savings goal, and keep an eye on invoices. You can do each step whenever you're ready.</p></div><div class="onboarding-actions"><button class="button button-primary button-small" data-open-modal>Add a transaction</button><button class="button button-quiet button-small" data-view="goals">Create a savings goal</button><button class="text-link" data-dismiss-onboarding>Dismiss</button></div></section>`;
    return `${appHeader("A clearer picture starts here.", "Your freelance money, thoughtfully organised.", `<label class="period-select">Showing <select id="overview-period" aria-label="Dashboard period"><option value="month" ${state.overviewPeriod === "month" ? "selected" : ""}>This month</option><option value="quarter" ${state.overviewPeriod === "quarter" ? "selected" : ""}>Last 3 months</option><option value="year" ${state.overviewPeriod === "year" ? "selected" : ""}>This year</option></select></label>`)}
      <section class="hero-panel" aria-label="Safe to spend">
        <div class="hero-copy"><div class="hero-topline"><span class="live-dot"></span> SAFE TO SPEND · AFTER ${taxPercent}% TAX RESERVE</div>
          <p class="hero-value">${money(safeToSpend)}</p><p class="hero-note">A little breathing room, built right into your balance.</p>
        </div>
        <div class="hero-art" aria-hidden="true">
          <svg class="hero-chart" viewBox="0 0 190 105" preserveAspectRatio="none">
            <defs><linearGradient id="hero-gradient" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#b9d8bd" stop-opacity=".28"/><stop offset="1" stop-color="#b9d8bd" stop-opacity="0"/></linearGradient></defs>
            <path class="area" d="M0 81 20 70 42 73 64 54 87 61 108 39 130 45 150 26 170 31 190 8V105H0Z"/>
            <path class="line" d="M0 81 20 70 42 73 64 54 87 61 108 39 130 45 150 26 170 31 190 8"/>
            <circle cx="190" cy="8" r="4"/>
          </svg><span class="hero-caption">A steady rhythm looks good on you</span>
        </div>
      </section>
      ${onboarding}
      <section class="metric-grid" aria-label="Monthly financial summary">
        ${metricCard("↗", `Income ${periodLabel}`, money(monthly.income), `<span class="trend-up">↑ From your work</span>`)}
        ${metricCard("↘", `Expenses ${periodLabel}`, money(monthly.expense), `<span>${periodItems.filter((item) => item.type === "expense").length} recorded</span>`, "coral")}
        ${metricCard("⌁", "Tax set-aside", money(reserve), `<span>${taxPercent}% estimated rate</span>`, "gold")}
        ${metricCard("◷", "Financial runway", Number.isFinite(runway) ? `${runway.toFixed(1)} mo` : "∞", `<span>based on current spending</span>`)}
      </section>
      <div class="dashboard-grid">
        <section class="panel">
          <div class="panel-heading"><div><h2>Money in, money out</h2><p>A six-month view of your cash flow</p></div><div class="chart-legend"><span><i></i>Income</span><span><i class="expense-dot"></i>Expenses</span></div></div>
          <div class="chart-wrap"><canvas id="cashflow-chart" role="img" aria-label="Bar chart showing monthly income and expenses"></canvas></div>
        </section>
        <section class="panel">
          <div class="panel-heading"><div><h2>Latest activity</h2><p>Your recent money moves</p></div><button class="text-link" data-view="transactions">See all →</button></div>
          <div class="activity-list">${recent.length ? recent.map(activityRow).join("") : `<div class="empty-state">Your first transaction will show up here.</div>`}</div>
        </section>
      </div>
      <div class="lower-grid">
        <section class="panel">
          <div class="panel-heading"><div><h2>Savings, with a plan</h2><p>Small steps add up to big things</p></div><button class="text-link" data-view="goals">Manage goals →</button></div>
          ${goals.length ? goals.map((goal) => goalRow(goal.name, Number(goal.current_amount), Number(goal.target_amount), goal.target_date ? `Target ${shortDate(goal.target_date)}` : "Keep building your buffer")).join("") : `<div class="empty-state">Add a savings goal to see your progress here.</div>`}
        </section>
        <section class="panel">
          <div class="panel-heading"><div><h2>On your radar</h2><p>Keep the next few things in view</p></div><button class="text-link" data-view="invoices">Manage invoices →</button></div>
          ${invoices.length ? invoices.map((invoice) => {
            const late = invoice.due_date < dateOffset(0);
            const soon = !late && invoice.due_date <= dateOffset(7);
            return `<div class="invoice-summary"><span><i class="mini-status${late ? " overdue" : ""}"></i>&nbsp; ${escapeHtml(invoice.invoice_number)} · ${escapeHtml(invoice.client_name)} <small>${late ? "Overdue" : soon ? "Due soon" : `Due ${shortDate(invoice.due_date)}`}</small></span><strong>${money(Number(invoice.amount))}</strong></div>`;
          }).join("") : `<div class="empty-state">No unpaid invoices. Add one to keep track of what's due.</div>`}
          <div class="invoice-summary"><span>Next quarterly tax check-in</span><strong>${new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3 + 3, 15))}</strong></div>
        </section>
      </div>`;
  }

  function metricCard(icon, label, value, foot, tone = "") {
    return `<article class="metric-card"><div class="metric-top"><span>${label}</span><span class="metric-icon ${tone}">${icon}</span></div><p class="metric-value">${value}</p><div class="metric-foot">${foot}</div></article>`;
  }

  function goalRow(name, current, target, note) {
    const percent = target > 0 ? Math.min(100, Math.round(current / target * 100)) : 0;
    return `<div class="goal-row"><div class="goal-meta"><strong>${escapeHtml(name)}</strong><span>${percent}%</span></div><div class="progress-track"><div class="progress-bar" style="width:${percent}%"></div></div><div class="goal-foot"><span>${escapeHtml(note)}</span><span>${money(current)} / ${money(target)}</span></div></div>`;
  }

  function activityRow(item) {
    const positive = item.type === "income";
    return `<div class="activity-item"><span class="activity-symbol ${positive ? "" : "expense"}">${positive ? "↗" : "↘"}</span><div class="activity-info"><strong>${escapeHtml(item.description)}${item.is_demo ? ` <span class="demo-badge">Demo</span>` : ""}</strong><small>${escapeHtml(item.category)} · ${shortDate(item.date)}</small></div><span class="activity-amount ${positive ? "positive" : ""}">${positive ? "+" : "−"}${money(Number(item.amount))}</span></div>`;
  }

  function transactionView() {
    const items = [...state.transactions].sort((a, b) => b.date.localeCompare(a.date));
    const sum = totals(items);
    return `${appHeader("Transactions", "Every dollar has a story. Keep yours in one place.", `<button class="button button-primary" data-open-modal>＋ Add transaction</button>`)}
      <div class="stat-strip">
        <div class="stat-box"><span>Total income</span><strong class="trend-up">${money(sum.income)}</strong></div>
        <div class="stat-box"><span>Total expenses</span><strong>${money(sum.expense)}</strong></div>
        <div class="stat-box"><span>Net cash flow</span><strong>${money(sum.income - sum.expense)}</strong></div>
      </div>
      <section class="panel">
        <div class="toolbar">
          <div class="toolbar-left"><label class="search-box"><input class="control" id="transaction-search" type="search" value="${escapeHtml(state.transactionSearch)}" placeholder="Search transactions" aria-label="Search transactions"></label>
            <select class="control" id="type-filter" aria-label="Filter by transaction type"><option value="all" ${state.transactionType === "all" ? "selected" : ""}>All activity</option><option value="income" ${state.transactionType === "income" ? "selected" : ""}>Income</option><option value="expense" ${state.transactionType === "expense" ? "selected" : ""}>Expenses</option></select>
            <select class="control" id="category-filter" aria-label="Filter by category"><option value="all" ${state.transactionCategory === "all" ? "selected" : ""}>All categories</option>${[...new Set(items.map((item) => item.category))].sort().map((category) => `<option value="${escapeHtml(category)}" ${state.transactionCategory === category ? "selected" : ""}>${escapeHtml(category)}</option>`).join("")}</select>
            <label class="check-label deductible-filter"><input type="checkbox" id="deductible-filter" ${state.deductibleOnly ? "checked" : ""}><span>Tax deductible only</span></label>
          </div>
          <div class="toolbar-right"><button class="button button-quiet button-small" id="export-csv">↓ Export CSV</button><label class="button button-quiet button-small import-button">↑ Import CSV<input id="import-csv" type="file" accept=".csv,text/csv" aria-label="Import transaction CSV"></label></div>
        </div>
        <div class="table-wrap"><table class="data-table"><thead><tr><th>TRANSACTION</th><th>DATE</th><th>CATEGORY</th><th>TYPE</th><th>AMOUNT</th><th></th></tr></thead><tbody id="transaction-rows"></tbody></table></div>
        <div class="table-footer"><span id="transaction-summary"></span><span>Private to your account</span></div>
      </section>`;
  }

  function collectionView(key) {
    const stateKey = key === "recurring" ? "recurringTransactions" : key;
    const items = state[stateKey];
    const titles = { clients: "Clients", projects: "Projects", invoices: "Invoices", goals: "Savings goals", recurring: "Recurring transactions" };
    const subtitles = {
      clients: "Keep client details and relationships in one place.",
      projects: "Track scope, budgets, progress, and due dates.",
      invoices: "Track what you've billed and what's still due.",
      goals: "Give your savings plans a little momentum.",
      recurring: "Set a schedule once; due entries are safely generated when you open GigLedger."
    };
    const actions = key === "recurring"
      ? `<button class="button button-quiet" data-process-recurring>Process due now</button><button class="button button-primary" data-add-record="${key}">＋ Add ${RECORD_TITLES[key]}</button>`
      : `<button class="button button-primary" data-add-record="${key}">＋ Add ${RECORD_TITLES[key]}</button>`;
    const search = state.collectionSearch.trim().toLowerCase();
    const visibleItems = items.filter((item) => !search || Object.values(item)
      .filter((value) => ["string", "number"].includes(typeof value))
      .join(" ").toLowerCase().includes(search));
    let stats;
    if (key === "invoices") {
      const overdue = items.filter((item) => ["sent", "overdue"].includes(item.status) && item.due_date < dateOffset(0));
      stats = [
        ["Paid", money(items.filter((item) => item.status === "paid").reduce((sum, item) => sum + Number(item.amount), 0))],
        ["Awaiting payment", money(items.filter((item) => ["sent", "overdue"].includes(item.status)).reduce((sum, item) => sum + Number(item.amount), 0))],
        ["Overdue", String(overdue.length)]
      ];
    } else if (key === "clients") {
      stats = [["Clients", String(items.length)], ["Projects", String(state.projects.length)], ["Invoices", String(state.invoices.length)]];
    } else if (key === "projects") {
      stats = [
        ["In progress", String(items.filter((item) => item.status === "in_progress").length)],
        ["Planned", String(items.filter((item) => item.status === "planned").length)],
        ["Active budget", money(items.filter((item) => item.status !== "completed").reduce((sum, item) => sum + Number(item.budget), 0))]
      ];
    } else if (key === "goals") {
      stats = [
        ["Saved so far", money(items.reduce((sum, item) => sum + Number(item.current_amount), 0))],
        ["Active goals", String(items.length)],
        ["Target total", money(items.reduce((sum, item) => sum + Number(item.target_amount), 0))]
      ];
    } else {
      stats = [
        ["Active schedules", String(items.filter((item) => item.active).length)],
        ["Paused schedules", String(items.filter((item) => !item.active).length)],
        ["Due entries", String(items.filter((item) => item.active && item.next_date <= dateOffset(0)).length)]
      ];
    }

    const cards = visibleItems.map((item) => {
      const demoBadge = item.is_demo ? `<span class="demo-badge">Demo</span>` : "";
      const controls = `<div class="record-actions"><button class="row-action" data-edit-record="${key}" data-id="${escapeHtml(item.id)}">Edit</button><button class="row-action delete" data-delete-record="${key}" data-id="${escapeHtml(item.id)}">Delete</button></div>`;
      if (key === "invoices") {
        const isOverdue = ["sent", "overdue"].includes(item.status) && item.due_date < dateOffset(0);
        const dueSoon = !isOverdue && ["sent", "overdue"].includes(item.status) &&
          item.due_date <= dateOffset(7);
        return `<article class="collection-card"><div class="collection-top">${recordStatusControl(key, item)}${demoBadge}</div><h3>${escapeHtml(item.invoice_number)} · ${escapeHtml(item.client_name)}</h3><p>${escapeHtml(item.description)}</p><p>${isOverdue ? `<span class="status-pill overdue">Overdue</span>` : dueSoon ? `<span class="status-pill pending">Due soon</span>` : "Due"} ${shortDate(item.due_date)}</p><p class="collection-amount">${money(Number(item.amount))}</p><div class="record-actions"><button class="row-action" data-print-invoice="${escapeHtml(item.id)}">Print / PDF</button><button class="row-action" data-edit-record="${key}" data-id="${escapeHtml(item.id)}">Edit</button><button class="row-action delete" data-delete-record="${key}" data-id="${escapeHtml(item.id)}">Delete</button></div></article>`;
      }
      if (key === "clients") {
        const projectCount = state.projects.filter((project) => project.client_name === item.company || project.client_name === item.name).length;
        const details = [item.company, item.email, item.phone, `${projectCount} ${projectCount === 1 ? "project" : "projects"}`].filter(Boolean);
        return `<article class="collection-card"><div class="collection-top"><span class="table-icon">${escapeHtml(initials(item.name))}</span>${demoBadge}</div><h3>${escapeHtml(item.name)}</h3><p>${details.map(escapeHtml).join(" · ") || "No contact details yet"}</p>${item.notes ? `<p class="record-note">${escapeHtml(item.notes)}</p>` : ""}${controls}</article>`;
      }
      if (key === "projects") {
        return `<article class="collection-card"><div class="collection-top">${recordStatusControl(key, item)}${demoBadge}</div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.client_name || "Independent project")}${item.due_date ? ` · Due ${shortDate(item.due_date)}` : ""}</p>${item.description ? `<p class="record-note">${escapeHtml(item.description)}</p>` : ""}<div class="progress-track record-progress"><div class="progress-bar" style="width:${Number(item.progress)}%"></div></div><div class="goal-foot"><span>${money(Number(item.budget))} budget</span><span>${Number(item.progress)}%</span></div>${controls}</article>`;
      }
      if (key === "recurring") {
        const status = item.active ? (item.next_date <= dateOffset(0) ? "Due on next open" : "Active") : "Paused";
        const pauseAction = `<button class="row-action" data-toggle-recurring="${escapeHtml(item.id)}" data-active="${String(item.active)}">${item.active ? "Pause" : "Resume"}</button>`;
        return `<article class="collection-card"><div class="collection-top"><span class="status-pill ${item.active ? "" : "pending"}">${status}</span>${demoBadge}</div><h3>${escapeHtml(item.description)}</h3><p>${escapeHtml(item.category)} · ${item.type === "income" ? "Income" : "Expense"}</p><p>${money(Number(item.amount))} · ${escapeHtml(item.frequency)} · Next ${shortDate(item.next_date)}</p>${item.end_date ? `<p>Ends ${shortDate(item.end_date)}</p>` : ""}${controls}<div class="record-actions">${pauseAction}</div></article>`;
      }
      const percent = Math.min(100, Math.round(Number(item.current_amount) / Number(item.target_amount) * 100));
      const contributions = state.goalContributions.filter((entry) => entry.goal_id === item.id).slice(0, 2);
      return `<article class="collection-card"><div class="collection-top"><span class="table-icon">◎</span>${demoBadge}</div><h3>${escapeHtml(item.name)}</h3><p>${escapeHtml(item.description || "A goal worth working toward")}</p><div class="progress-track record-progress"><div class="progress-bar" style="width:${percent}%"></div></div><div class="goal-foot"><span>${money(Number(item.current_amount))} saved</span><span>${percent}%</span></div><p>${money(Number(item.target_amount))} target${item.target_date ? ` · ${shortDate(item.target_date)}` : ""}</p>${contributions.length ? `<div class="contribution-history">${contributions.map((entry) => `<small>${shortDate(entry.contributed_on)} · ${money(Number(entry.amount))}${entry.note ? ` · ${escapeHtml(entry.note)}` : ""}</small>`).join("")}</div>` : ""}<button class="button button-quiet button-small contribution-button" data-add-contribution="${escapeHtml(item.id)}">＋ Add contribution</button>${controls}</article>`;
    }).join("");
    const emptyMessage = search ? "No records match this search." : `No ${key === "goals" ? "savings goals" : key === "recurring" ? "recurring transactions" : key} yet. Add one to get started.`;
    const searchBar = `<div class="toolbar"><label class="search-box"><input class="control" id="collection-search" type="search" value="${escapeHtml(state.collectionSearch)}" placeholder="Search ${escapeHtml(titles[key].toLowerCase())}" aria-label="Search ${escapeHtml(titles[key].toLowerCase())}"></label><span class="collection-count">${visibleItems.length} of ${items.length}</span></div>`;
    return `${appHeader(titles[key], subtitles[key], actions)}
      <div class="stat-strip">${stats.map(([label, value]) => `<div class="stat-box"><span>${label}</span><strong>${value}</strong></div>`).join("")}</div>
      ${searchBar}${cards ? `<div class="collection-grid">${cards}</div>` : `<section class="panel"><div class="empty-state">${emptyMessage}</div></section>`}`;
  }

  function recordStatusControl(type, item) {
    const options = type === "invoices"
      ? [["draft", "Draft"], ["sent", "Sent"], ["paid", "Paid"], ["overdue", "Overdue"], ["cancelled", "Cancelled"]]
      : [["planned", "Planned"], ["in_progress", "In progress"], ["completed", "Completed"]];
    return `<select class="control status-select" aria-label="Update ${escapeHtml(type === "invoices" ? "invoice" : "project")} status" data-record-status="${type}" data-id="${escapeHtml(item.id)}">${options.map(([value, label]) => `<option value="${value}" ${item.status === value ? "selected" : ""}>${label}</option>`).join("")}</select>`;
  }

  function reportsView() {
    const yearItems = state.transactions.filter((item) => new Date(`${item.date}T12:00:00`).getFullYear() === state.reportsYear);
    const total = totals(yearItems);
    const monthly = Array.from({ length: 12 }, (_, index) => {
      const month = String(index + 1).padStart(2, "0");
      const values = totals(yearItems.filter((item) => item.date.slice(5, 7) === month));
      return { label: new Intl.DateTimeFormat(undefined, { month: "long" }).format(new Date(state.reportsYear, index, 1)), ...values };
    });
    const expenses = yearItems.filter((item) => item.type === "expense").reduce((groups, item) => {
      groups.set(item.category, (groups.get(item.category) || 0) + Number(item.amount));
      return groups;
    }, new Map());
    const invoiceTotals = state.invoices.filter((invoice) => new Date(`${invoice.issue_date}T12:00:00`).getFullYear() === state.reportsYear)
      .reduce((groups, invoice) => {
        const group = groups.get(invoice.client_name) || { amount: 0, count: 0 };
        group.amount += Number(invoice.amount);
        group.count += 1;
        groups.set(invoice.client_name, group);
        return groups;
      }, new Map());
    const years = new Set([
      today.getFullYear(),
      ...state.transactions.map((item) => new Date(`${item.date}T12:00:00`).getFullYear()),
      ...state.invoices.map((item) => new Date(`${item.issue_date}T12:00:00`).getFullYear())
    ]);
    const options = [...years].sort((a, b) => b - a)
      .map((year) => `<option value="${year}" ${state.reportsYear === year ? "selected" : ""}>${year}</option>`).join("");
    const categoryRows = [...expenses.entries()].sort((a, b) => b[1] - a[1])
      .map(([category, amount]) => `<div class="report-row"><strong>${escapeHtml(category)}</strong><span>${money(amount)}</span></div>`).join("");
    const clientRows = [...invoiceTotals.entries()].sort((a, b) => b[1].amount - a[1].amount)
      .map(([client, value]) => `<div class="report-row"><strong>${escapeHtml(client)} <small>${value.count} ${value.count === 1 ? "invoice" : "invoices"}</small></strong><span>${money(value.amount)}</span></div>`).join("");
    return `${appHeader("Reports", "Understand cash flow, spending patterns, and billed work.", `<div class="tax-header-actions"><label class="period-select">Year <select id="reports-year">${options}</select></label><button class="button button-quiet button-small" id="export-report">↓ Export report</button></div>`)}
      <div class="stat-strip"><div class="stat-box"><span>Income</span><strong class="trend-up">${money(total.income)}</strong></div><div class="stat-box"><span>Expenses</span><strong>${money(total.expense)}</strong></div><div class="stat-box"><span>Net cash flow</span><strong>${money(total.income - total.expense)}</strong></div></div>
      <div class="tax-detail-grid">
        <section class="panel"><div class="panel-heading"><div><h2>Monthly cash flow</h2><p>Recorded transactions in ${state.reportsYear}.</p></div></div>
          <div class="table-wrap"><table class="data-table"><thead><tr><th>MONTH</th><th>INCOME</th><th>EXPENSES</th><th>NET</th></tr></thead><tbody>${monthly.map((month) => `<tr><td>${month.label}</td><td class="trend-up">${money(month.income)}</td><td>${money(month.expense)}</td><td>${money(month.income - month.expense)}</td></tr>`).join("")}</tbody></table></div>
        </section>
        <section class="panel"><div class="panel-heading"><div><h2>Expenses by category</h2><p>All recorded expenses, not only deductible ones.</p></div></div>${categoryRows || `<div class="empty-state">No expenses recorded for this year.</div>`}</section>
        <section class="panel"><div class="panel-heading"><div><h2>Invoices by client</h2><p>Invoice totals by issue date; not necessarily collected revenue.</p></div></div>${clientRows || `<div class="empty-state">No invoices issued for this year.</div>`}</section>
      </div>`;
  }

  function taxesView() {
    const yearItems = state.transactions.filter((item) => new Date(`${item.date}T12:00:00`).getFullYear() === state.taxYear);
    const total = totals(yearItems);
    const taxableIncome = Math.max(0, total.income - total.deductions);
    const estimated = taxableIncome * state.taxRate;
    const quarterlyTarget = estimated / 4;
    const deductibleByCategory = yearItems.reduce((groups, item) => {
      if (item.type === "expense" && item.deductible) {
        const group = groups.get(item.category) || { amount: 0, count: 0 };
        group.amount += Number(item.amount);
        group.count += 1;
        groups.set(item.category, group);
      }
      return groups;
    }, new Map());
    const deductions = [...deductibleByCategory.entries()].sort((a, b) => b[1].amount - a[1].amount);
    const maxDeduction = Math.max(1, ...deductions.map(([, group]) => group.amount));
    const savedReserve = state.taxReserveContributions
      .filter((entry) => new Date(`${entry.contributed_on}T12:00:00`).getFullYear() === state.taxYear)
      .reduce((sum, entry) => sum + Number(entry.amount), 0);
    const recentReserveEntries = state.taxReserveContributions
      .filter((entry) => new Date(`${entry.contributed_on}T12:00:00`).getFullYear() === state.taxYear)
      .slice(0, 3);
    const reserveProgress = estimated > 0 ? Math.min(100, Math.round(savedReserve / estimated * 100)) : 0;
    const checklistItems = [
      ["records", "Record all income and business expenses"],
      ["categories", "Review categories and deductible flags"],
      ["receipts", "Attach receipts for deductible expenses"],
      ["professional", "Review this estimate with a tax professional"]
    ];
    const checkedItems = new Set(state.taxChecklist
      .filter((item) => item.tax_year === state.taxYear && item.completed)
      .map((item) => item.item_key));
    const deductionRows = deductions.map(([category, group]) => `
      <button class="tax-category-row" type="button" data-tax-category="${escapeHtml(category)}">
        <span class="tax-category-copy"><strong>${escapeHtml(category)}</strong><small>${group.count} deductible ${group.count === 1 ? "expense" : "expenses"}</small></span>
        <span class="tax-category-amount">${money(group.amount)}<i class="tax-category-bar"><i style="width:${Math.max(4, group.amount / maxDeduction * 100)}%"></i></i></span>
      </button>`).join("");
    const availableYears = new Set([today.getFullYear(), today.getFullYear() - 1, today.getFullYear() - 2,
      ...state.transactions.map((item) => new Date(`${item.date}T12:00:00`).getFullYear())]);
    const yearOptions = [...availableYears].sort((a, b) => b - a)
      .map((year) => `<option value="${year}" ${state.taxYear === year ? "selected" : ""}>${year}</option>`).join("");
    const headerActions = `<div class="tax-header-actions"><label class="period-select">Tax year <select id="tax-year">${yearOptions}</select></label><button class="button button-quiet button-small" id="export-tax-summary">↓ Export estimate</button></div>`;
    return `${appHeader("Tax planner", "Turn your transaction history into a clearer tax-planning checklist.", headerActions)}
      <section class="hero-panel tax-hero"><div class="hero-copy"><div class="hero-topline"><span class="live-dot"></span> ESTIMATED RESERVE · ${state.taxYear}</div><p class="hero-value" data-tax-estimate>${money(estimated)}</p><p class="hero-note">Planning estimate using ${money(total.income)} income, ${money(total.deductions)} deductible expenses, and a <span data-tax-rate-label>${Math.round(state.taxRate * 100)}%</span> rate.</p></div><div class="hero-art"><span class="hero-caption">A plan today is peace of mind tomorrow.</span></div></section>
      <div class="stat-strip"><div class="stat-box"><span>Income in ${state.taxYear}</span><strong>${money(total.income)}</strong></div><div class="stat-box"><span>Deductible expenses</span><strong>${money(total.deductions)}</strong></div><div class="stat-box"><span>Estimated taxable income</span><strong>${money(taxableIncome)}</strong></div></div>
      <div class="tax-detail-grid">
        <section class="panel">
          <div class="panel-heading"><div><h2>Deductible expenses</h2><p>Only expenses marked tax deductible are included.</p></div><span class="metric-icon gold">⌁</span></div>
          ${deductionRows || `<div class="empty-state">No deductible expenses recorded for ${state.taxYear}. Add an expense and mark it tax deductible to include it here.</div>`}
          <div class="tax-panel-actions"><button class="button button-primary button-small" type="button" data-open-deductible-expense>＋ Add deductible expense</button><button class="button button-quiet button-small" type="button" data-tax-category="all">Review transactions</button></div>
        </section>
        <section class="panel">
          <div class="panel-heading"><div><h2>Quarterly set-aside plan</h2><p>A simple savings target, not a payment schedule.</p></div><span class="metric-icon">◷</span></div>
          <div class="quarter-grid">${[1, 2, 3, 4].map((quarter) => `<article class="quarter-card"><span>Q${quarter}</span><strong data-quarter-estimate>${money(quarterlyTarget)}</strong><small>25% of estimate</small></article>`).join("")}</div>
          <p class="tax-helper">This divides your current estimate evenly. It does not track payments or determine legal due dates.</p>
        </section>
      </div>
      <div class="tax-detail-grid">
        <section class="panel tax-reserve-panel">
          <div class="panel-heading"><div><h2>Tax savings tracker</h2><p>Track real contributions separately from the estimate.</p></div><span class="metric-icon gold">↗</span></div>
          <div class="reserve-summary"><div><span>Saved so far</span><strong>${money(savedReserve)}</strong></div><div><span>Remaining to estimate</span><strong>${money(Math.max(0, estimated - savedReserve))}</strong></div></div>
          <div class="progress-track reserve-progress"><div class="progress-bar" style="width:${reserveProgress}%"></div></div>
          <p class="tax-helper">${reserveProgress}% of the current planning estimate recorded for ${state.taxYear}.</p>
          ${recentReserveEntries.length ? `<div class="reserve-history">${recentReserveEntries.map((entry) => `<div><span>${shortDate(entry.contributed_on)}${entry.note ? ` · ${escapeHtml(entry.note)}` : ""}</span><strong>${money(Number(entry.amount))}</strong><button class="row-action delete" data-delete-reserve-contribution="${escapeHtml(entry.id)}" aria-label="Remove contribution">Remove</button></div>`).join("")}</div>` : ""}
          <button class="button button-quiet button-small" type="button" data-add-tax-contribution>＋ Record tax savings</button>
        </section>
        <section class="panel">
          <div class="panel-heading"><div><h2>Planning checklist</h2><p>Keep track of what you've reviewed for ${state.taxYear}.</p></div><span class="metric-icon">✓</span></div>
          <div class="tax-checklist">${checklistItems.map(([key, label]) => `<label class="tax-check-item"><input type="checkbox" data-tax-checklist="${key}" ${checkedItems.has(key) ? "checked" : ""}><span>${label}</span></label>`).join("")}</div>
        </section>
      </div>
      <form class="tax-rate-card" id="tax-rate-form">
        <div><span class="eyebrow">YOUR PLANNING ASSUMPTION</span><h2>Adjust your estimated rate</h2><p>Choose a rate to model a reserve. This is your planning input, not a recommendation.</p></div>
        <div class="tax-rate-control"><label class="field-label" for="tax-rate-input">Estimated rate</label><div class="tax-range-row"><input id="tax-rate-input" type="range" min="0" max="100" step="1" value="${Math.round(state.taxRate * 100)}" aria-describedby="tax-rate-help"><output id="tax-rate-output" for="tax-rate-input">${Math.round(state.taxRate * 100)}%</output></div><small id="tax-rate-help">Preview: <strong data-tax-estimate>${money(estimated)}</strong> estimated reserve</small></div>
        <button class="button button-primary" type="submit" id="save-tax-rate">Save rate to account</button>
      </form>
      <section class="panel tax-about">
        <div class="panel-heading"><div><h2>About this estimate</h2><p>A more transparent guide to what this number includes—and what it leaves out.</p></div><span class="metric-icon gold">i</span></div>
        <p class="tax-about-lead">GigLedger is a planning aid, not tax-preparation software. It uses only the income and deductible expenses recorded in your account for ${state.taxYear}.</p>
        <details class="tax-details"><summary>How the estimate is calculated</summary><div class="tax-detail-copy"><p><strong>Estimated taxable income</strong> = max(0, recorded income − expenses you marked tax deductible).</p><p><strong>Estimated reserve</strong> = estimated taxable income × your saved planning rate (<span data-tax-rate-label>${Math.round(state.taxRate * 100)}%</span>). The quarterly targets above split that estimate into four equal savings amounts.</p><p>It does not account for tax brackets, credits, other income, deductions not entered here, self-employment rules, local taxes, or payments already made. Actual rules and deadlines depend on your location and circumstances.</p></div></details>
        <div class="tax-disclaimer"><strong>Use this as a starting point.</strong><span>Review your entries and supporting records, and ask a qualified tax professional to check what applies to you.</span></div>
      </section>`;
  }

  function settingsView() {
    const showcaseCard = canManageShowcaseData()
      ? `<section class="settings-card"><h2>Showcase data</h2><p>Load 110 clearly marked fictional records into this account for a product walkthrough. Your existing records are left unchanged.</p>
          <div class="setting-inline"><div><strong>Load sample records</strong><small>Adds demo transactions, clients, projects, invoices, and savings goals.</small></div><button class="button button-quiet button-small" id="seed-showcase">Load demo data</button></div>
          <div class="setting-inline"><div><strong>Remove sample records</strong><small>Deletes only records marked Demo; your own records remain.</small></div><button class="button button-quiet button-small" id="remove-showcase">Remove demo data</button></div>
          <small class="migration-note">Showcase data is available only to ${SHOWCASE_ACCOUNT_EMAIL}. Run the latest supabase-setup.sql in the Supabase SQL Editor first.</small>
        </section>`
      : "";
    return `${appHeader("Settings", "Make GigLedger feel a little more like your business.", "")}
      <div class="settings-grid">
        <form class="settings-card" id="preferences-form"><h2>Business preferences</h2><p>These choices are saved securely to your account.</p>
          <label class="field-label" for="currency-setting">Display currency</label><select class="form-control" id="currency-setting" name="currency">${Object.keys(CURRENCIES).map((code) => `<option value="${code}" ${state.currency === code ? "selected" : ""}>${code} (${CURRENCIES[code].symbol})</option>`).join("")}</select>
          <label class="field-label" for="tax-setting">Estimated tax rate (%)</label><input class="form-control" id="tax-setting" name="taxRate" type="number" min="0" max="100" step="1" value="${Math.round(state.taxRate * 100)}" required>
          <button class="button button-primary" type="submit">Save preferences</button>
        </form>
        <section class="settings-card"><h2>Your privacy comes first</h2><p>Your financial data is stored in your Supabase account and protected by database row-level security.</p>
          <div class="setting-inline"><div><strong>Account-secured storage</strong><small>Database policies restrict each account to its own data.</small></div><span class="status-pill">Protected</span></div>
          <div class="setting-inline"><div><strong>Export your data</strong><small>Download a copy of your transactions as a CSV file.</small></div><button class="button button-quiet button-small" id="export-csv">Export</button></div>
          <div class="setting-inline"><div><strong>Appearance</strong><small>Choose a light or dark workspace.</small></div>          <button class="button button-quiet button-small" id="settings-theme-toggle">${state.theme === "dark" ? "Use light" : "Use dark"}</button></div>
        </section>
        <section class="settings-card"><h2>Account access</h2><p>Changes to email may require confirmation from your inbox.</p>
          <form id="account-email-form"><label class="field-label" for="account-new-email">Change email</label><input class="form-control" id="account-new-email" type="email" placeholder="${escapeHtml(currentUser?.email || "new@example.com")}" required><button class="button button-quiet button-small" type="submit">Update email</button></form>
          <form id="account-password-form"><label class="field-label" for="account-new-password">New password</label><input class="form-control" id="account-new-password" type="password" minlength="10" autocomplete="new-password" required><label class="field-label" for="account-confirm-password">Confirm new password</label><input class="form-control" id="account-confirm-password" type="password" minlength="10" autocomplete="new-password" required><button class="button button-quiet button-small" type="submit">Update password</button></form>
          <div class="account-delete"><label class="field-label" for="delete-account-email">Delete account permanently</label><p>This removes your Supabase Auth account and account-owned records. Type your email to enable the request.</p><input class="form-control" id="delete-account-email" type="email" placeholder="${escapeHtml(currentUser?.email || "")}" autocomplete="off"><button class="button button-danger button-small" id="delete-account-button" type="button" disabled>Delete account</button></div>
        </section>
        <section class="settings-card"><h2>Backup and recovery</h2><p>Export your account records as JSON or import transaction CSV rows.</p><div class="setting-inline"><div><strong>Download account backup</strong><small>Includes financial records and schedules; receipt files can be opened from their transaction.</small></div><button class="button button-quiet button-small" id="export-account-backup">Export JSON</button></div></section>
        <section class="settings-card"><h2>About this estimate</h2><p>The tax planner is a simplified planning tool. It does not account for every tax rule, deduction, or jurisdiction.</p><div class="setting-inline"><div><strong>Take the estimate as a guide</strong><small>Talk to a tax professional for advice tailored to you.</small></div><span class="metric-icon gold">i</span></div></section>
        ${showcaseCard}
      </div>`;
  }

  function render() {
    $$(".nav-item").forEach((button) => {
      const active = button.dataset.view === activeView;
      button.classList.toggle("is-active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    $("#breadcrumb-current").textContent = ({
      overview: "Overview", transactions: "Transactions", invoices: "Invoices", clients: "Clients",
      projects: "Projects", recurring: "Recurring", goals: "Savings goals", taxes: "Tax planner",
      reports: "Reports", settings: "Settings"
    })[activeView] || "Overview";
    if (activeView === "overview") page.innerHTML = overviewView();
    else if (activeView === "transactions") page.innerHTML = transactionView();
    else if (["invoices", "clients", "projects", "goals", "recurring"].includes(activeView)) page.innerHTML = collectionView(activeView);
    else if (activeView === "taxes") page.innerHTML = taxesView();
    else if (activeView === "reports") page.innerHTML = reportsView();
    else if (activeView === "settings") page.innerHTML = settingsView();
    $("#transaction-count").textContent = state.transactions.length;
    bindViewEvents();
    if (activeView === "overview") drawChart();
    if (activeView === "transactions") updateTransactionRows();
  }

  function drawChart() {
    const canvas = $("#cashflow-chart");
    if (!canvas) return;
    if (chartResizeObserver) chartResizeObserver.disconnect();
    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(rect.width * ratio);
      canvas.height = Math.round(rect.height * ratio);
      const context = canvas.getContext("2d");
      context.scale(ratio, ratio);
      const width = rect.width;
      const height = rect.height;
      const styles = getComputedStyle(document.documentElement);
      const gridColor = styles.getPropertyValue("--line").trim();
      const textColor = styles.getPropertyValue("--muted").trim();
      const accentColor = styles.getPropertyValue("--accent").trim();
      const expenseColor = "#d99a8f";
      const months = [];
      for (let offset = 5; offset >= 0; offset--) {
        const month = new Date(today.getFullYear(), today.getMonth() - offset, 1);
        const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
        const values = totals(state.transactions.filter((item) => item.date.startsWith(key)));
        months.push({ label: monthLabel(month), income: values.income, expense: values.expense });
      }
      const max = Math.max(100, ...months.flatMap((month) => [month.income, month.expense])) * 1.15;
      const pad = { top: 10, right: 8, bottom: 25, left: 9 };
      const plotHeight = height - pad.top - pad.bottom;
      const plotWidth = width - pad.left - pad.right;
      context.clearRect(0, 0, width, height);
      context.font = "9px 'DM Sans', sans-serif";
      context.textAlign = "center";
      context.textBaseline = "top";
      months.forEach((month, index) => {
        const x = pad.left + plotWidth * (index + .5) / months.length;
        const groupWidth = Math.min(35, plotWidth / months.length * .55);
        const barWidth = (groupWidth - 4) / 2;
        const incomeHeight = plotHeight * month.income / max;
        const expenseHeight = plotHeight * month.expense / max;
        const radius = 4;
        context.fillStyle = accentColor;
        roundRect(context, x - groupWidth / 2, pad.top + plotHeight - incomeHeight, barWidth, incomeHeight, radius);
        context.fillStyle = expenseColor;
        roundRect(context, x - groupWidth / 2 + barWidth + 4, pad.top + plotHeight - expenseHeight, barWidth, expenseHeight, radius);
        context.fillStyle = textColor;
        context.fillText(month.label, x, height - 15);
      });
      context.beginPath();
      context.strokeStyle = gridColor;
      context.lineWidth = 1;
      context.moveTo(pad.left, pad.top + plotHeight + .5);
      context.lineTo(width - pad.right, pad.top + plotHeight + .5);
      context.stroke();
    };
    chartResizeObserver = new ResizeObserver(draw);
    chartResizeObserver.observe(canvas);
    draw();
  }

  function roundRect(context, x, y, width, height, radius) {
    if (height <= 0 || width <= 0) return;
    const r = Math.min(radius, width / 2, height);
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + width, y, x + width, y + height, r);
    context.arcTo(x + width, y + height, x, y + height, r);
    context.arcTo(x, y + height, x, y, r);
    context.arcTo(x, y, x + width, y, r);
    context.closePath();
    context.fill();
  }

  function updateTransactionRows() {
    const rows = $("#transaction-rows");
    if (!rows) return;
    const search = ($("#transaction-search")?.value || "").trim().toLowerCase();
    const type = $("#type-filter")?.value || "all";
    const category = $("#category-filter")?.value || "all";
    const deductibleOnly = $("#deductible-filter")?.checked || false;
    state.transactionSearch = $("#transaction-search")?.value || "";
    state.transactionType = type;
    state.transactionCategory = category;
    state.deductibleOnly = deductibleOnly;
    const filtered = [...state.transactions].filter((item) =>
      (type === "all" || item.type === type) &&
      (category === "all" || item.category === category) &&
      (!deductibleOnly || (item.type === "expense" && item.deductible)) &&
      (!search || `${item.description} ${item.category}`.toLowerCase().includes(search))
    ).sort((a, b) => b.date.localeCompare(a.date));
    rows.innerHTML = filtered.length ? filtered.map((item) => `<tr>
      <td><div class="table-description"><span class="table-icon ${item.type === "expense" ? "expense" : ""}">${item.type === "income" ? "↗" : "↘"}</span><span><strong>${escapeHtml(item.description)}${item.is_demo ? ` <span class="demo-badge">Demo</span>` : ""}</strong><small>${item.deductible ? "Tax deductible" : "—"}</small>${item.receipt_path ? `<button class="row-action receipt-link" data-open-receipt="${escapeHtml(item.id)}">View receipt</button>` : ""}</span></div></td>
      <td>${shortDate(item.date)}</td><td>${escapeHtml(item.category)}</td>
      <td><span class="status-pill ${item.type === "expense" ? "pending" : ""}">${item.type === "income" ? "Income" : "Expense"}</span></td>
      <td class="${item.type === "income" ? "trend-up" : ""}">${item.type === "income" ? "+" : "−"}${money(Number(item.amount))}</td>
      <td><div class="row-actions"><button class="row-action" data-edit="${escapeHtml(item.id)}" aria-label="Edit ${escapeHtml(item.description)}">Edit</button><button class="row-action delete" data-delete="${escapeHtml(item.id)}" aria-label="Delete ${escapeHtml(item.description)}">Delete</button></div></td>
    </tr>`).join("") : `<tr><td colspan="6"><div class="empty-state">No transactions match. Try a different search or add one.</div></td></tr>`;
    $("#transaction-summary").textContent = `Showing ${filtered.length} of ${state.transactions.length} transactions`;
  }

  function bindViewEvents() {
    $("#transaction-search")?.addEventListener("input", updateTransactionRows);
    $("#type-filter")?.addEventListener("change", updateTransactionRows);
    $("#category-filter")?.addEventListener("change", updateTransactionRows);
    $("#deductible-filter")?.addEventListener("change", updateTransactionRows);
    $("#export-csv")?.addEventListener("click", exportCsv);
    $("#preferences-form")?.addEventListener("submit", savePreferences);
    $("#tax-rate-form")?.addEventListener("submit", saveTaxRate);
    $("#tax-rate-input")?.addEventListener("input", updateTaxRatePreview);
    $("#export-tax-summary")?.addEventListener("click", exportTaxSummary);
    $("#import-csv")?.addEventListener("change", (event) => importTransactionsCsv(event.currentTarget.files[0]));
    $("#export-report")?.addEventListener("click", exportReportCsv);
    $("#export-account-backup")?.addEventListener("click", exportAccountBackup);
    $("#reports-year")?.addEventListener("change", (event) => {
      state.reportsYear = Number(event.currentTarget.value);
      render();
    });
    $("#collection-search")?.addEventListener("input", (event) => updateCollectionSearch(event.currentTarget));
    $("#account-email-form")?.addEventListener("submit", updateAccountEmail);
    $("#account-password-form")?.addEventListener("submit", updateAccountPassword);
    $("#delete-account-email")?.addEventListener("input", (event) => {
      $("#delete-account-button").disabled =
        event.currentTarget.value.trim().toLowerCase() !== currentUser.email?.trim().toLowerCase();
    });
    $("#delete-account-button")?.addEventListener("click", deleteAccount);
    $("#settings-theme-toggle")?.addEventListener("click", toggleTheme);
    $("#overview-period")?.addEventListener("change", (event) => {
      state.overviewPeriod = event.currentTarget.value;
      render();
    });
    $("#tax-year")?.addEventListener("change", (event) => {
      changeTaxYear(Number(event.currentTarget.value));
    });
    $("#seed-showcase")?.addEventListener("click", seedShowcaseData);
    $("#remove-showcase")?.addEventListener("click", removeShowcaseData);
  }

  function openModal() {
    editingId = null;
    form.reset();
    $("#modal-title").textContent = "Add a transaction";
    $("#save-transaction").textContent = "Save transaction";
    $("#transaction-date").value = dateOffset(0);
    $("#receipt-current").hidden = true;
    $("#receipt-current").textContent = "";
    updateTypeFields();
    $("#currency-prefix").textContent = CURRENCIES[state.currency].symbol;
    dialog.showModal();
    $("#transaction-description").focus();
  }

  function openDeductibleExpense() {
    state.transactionSearch = "";
    state.transactionType = "all";
    state.transactionCategory = "all";
    state.deductibleOnly = false;
    openModal();
    form.elements.type.value = "expense";
    updateTypeFields();
    form.elements.deductible.checked = true;
  }

  function openEdit(id) {
    const item = state.transactions.find((transaction) => transaction.id === id);
    if (!item) return;
    editingId = id;
    form.reset();
    form.elements.description.value = item.description;
    form.elements.amount.value = item.amount;
    form.elements.date.value = item.date;
    form.elements.type.value = item.type;
    form.elements.category.value = item.category;
    form.elements.deductible.checked = Boolean(item.deductible);
    const receipt = $("#receipt-current");
    receipt.hidden = !item.receipt_path;
    receipt.innerHTML = item.receipt_path
      ? `Current file: <button class="text-link" type="button" data-open-receipt="${escapeHtml(item.id)}">${escapeHtml(item.receipt_name || "View receipt")}</button> <button class="row-action delete" type="button" data-remove-receipt="${escapeHtml(item.id)}">Remove</button>`
      : "";
    $("#modal-title").textContent = "Edit transaction";
    $("#save-transaction").textContent = "Save changes";
    updateTypeFields();
    dialog.showModal();
    $("#transaction-description").focus();
  }

  function updateTypeFields() {
    const type = form.elements.type.value;
    const category = $("#transaction-category");
    const previous = category.value;
    const options = type === "income"
      ? ["Client work", "Consulting", "Other income"]
      : ["Software", "Workspace", "Utilities", "Travel", "Supplies", "Other expense"];
    if (previous && !options.includes(previous)) options.push(previous);
    category.innerHTML = options.map((value) => `<option>${value}</option>`).join("");
    if (options.includes(previous)) category.value = previous;
    $("#deductible-field").hidden = type !== "expense";
    if (type !== "expense") form.elements.deductible.checked = false;
  }

  function nextInvoiceNumber() {
    const prefix = `GL-${today.getFullYear()}-`;
    const used = new Set(state.invoices.map((invoice) => invoice.invoice_number));
    let sequence = 1;
    while (used.has(`${prefix}${String(sequence).padStart(3, "0")}`)) sequence += 1;
    return `${prefix}${String(sequence).padStart(3, "0")}`;
  }

  function recordDefaults(type) {
    if (type === "projects") return { status: "planned", due_date: "", budget: 0, progress: 0 };
    if (type === "invoices") return { invoice_number: nextInvoiceNumber(), amount: "", status: "draft", issue_date: dateOffset(0), due_date: dateOffset(14) };
    if (type === "goals") return { current_amount: 0, target_amount: 1000, target_date: "" };
    if (type === "recurring") return { type: "expense", frequency: "monthly", next_date: dateOffset(0), end_date: "", deductible: false, active: true };
    return {};
  }

  function recordFieldMarkup(field, value) {
    const id = `record-${field.key}`;
    const required = field.required ? " required" : "";
    let control;
    if (field.type === "select") {
      control = `<select class="form-control" id="${id}" name="${field.key}">${field.options.map(([option, label]) => `<option value="${escapeHtml(option)}" ${value === option ? "selected" : ""}>${escapeHtml(label)}</option>`).join("")}</select>`;
    } else if (field.type === "textarea") {
      control = `<textarea class="form-control record-textarea" id="${id}" name="${field.key}" maxlength="${field.maxLength}"${required}>${escapeHtml(value || "")}</textarea>`;
    } else if (field.type === "checkbox") {
      control = `<label class="check-label record-check"><input id="${id}" name="${field.key}" type="checkbox" value="true" ${value ? "checked" : ""}><span>${escapeHtml(field.label)}</span></label>`;
    } else {
      const maxLength = field.maxLength ? ` maxlength="${field.maxLength}"` : "";
      const min = field.min !== undefined ? ` min="${field.min}"` : "";
      const max = field.max !== undefined ? ` max="${field.max}"` : "";
      const step = field.step ? ` step="${field.step}"` : "";
      control = `<input class="form-control" id="${id}" name="${field.key}" type="${field.type}" value="${escapeHtml(value ?? "")}"${maxLength}${min}${max}${step}${required}>`;
    }
    const label = field.type === "checkbox" ? "" : `<label class="field-label" for="${id}">${escapeHtml(field.label)}</label>`;
    return `<div class="record-field">${label}${control}</div>`;
  }

  function openRecordDialog(type, id = null) {
    if (!RECORD_FIELDS[type]) return;
    const stateKey = type === "recurring" ? "recurringTransactions" : type;
    const items = state[stateKey];
    const existing = id ? items.find((item) => item.id === id) : null;
    if (id && !existing) {
      showToast(`That ${RECORD_TITLES[type]} could not be found.`, true);
      return;
    }
    const values = { ...recordDefaults(type), ...(existing || {}) };
    $("#record-modal-title").textContent = `${id ? "Edit" : "Add"} ${RECORD_TITLES[type]}`;
    $("#record-save").textContent = id ? "Save changes" : `Save ${RECORD_TITLES[type]}`;
    recordForm.dataset.entity = type;
    recordForm.dataset.id = id || "";
    $("#record-fields").innerHTML = RECORD_FIELDS[type].map((field) => recordFieldMarkup(field, values[field.key])).join("");
    recordDialog.showModal();
    $("#record-fields input, #record-fields textarea, #record-fields select")?.focus();
  }

  async function saveRecord(event) {
    event.preventDefault();
    if (!currentUser || !supabase || !recordForm.reportValidity()) return;
    const type = recordForm.dataset.entity;
    const id = recordForm.dataset.id;
    const values = new FormData(recordForm);
    const record = {};
    for (const field of RECORD_FIELDS[type]) {
      if (field.type === "checkbox") {
        record[field.key] = values.get(field.key) === "true";
        continue;
      }
      const value = String(values.get(field.key) ?? "").trim();
      record[field.key] = field.type === "number"
        ? Number(value)
        : field.type === "date" ? (value || null) : value;
    }
    if (type === "recurring" && record.type !== "expense") record.deductible = false;
    if (type === "recurring" && record.end_date && record.end_date < record.next_date) {
      showToast("The schedule end date cannot be before its next occurrence.", true);
      return;
    }
    if (type === "invoices" && state.invoices.some((invoice) => invoice.invoice_number === record.invoice_number && invoice.id !== id)) {
      showToast("That invoice number is already in use.", true);
      return;
    }
    const submit = $("#record-save");
    setButtonBusy(submit, true, "Saving…");
    try {
      let request = supabase.from(RECORD_TABLES[type]);
      request = id
        ? request.update(record).eq("id", id).eq("user_id", currentUser.id)
        : request.insert(type === "recurring"
          ? { ...record, user_id: currentUser.id }
          : { ...record, user_id: currentUser.id, is_demo: false });
      const { data, error } = await request.select("*").single();
      if (error) throw error;
      const stateKey = type === "recurring" ? "recurringTransactions" : type;
      state[stateKey] = id
        ? state[stateKey].map((item) => item.id === id ? data : item)
        : [data, ...state[stateKey]];
      recordDialog.close();
      render();
      showToast(`${RECORD_TITLES[type][0].toUpperCase()}${RECORD_TITLES[type].slice(1)} saved.`);
    } catch (error) {
      showToast(`Could not save this ${RECORD_TITLES[type]}: ${error.message}`, true);
    } finally {
      if (submit.isConnected) setButtonBusy(submit, false);
    }
  }

  async function deleteRecord(type, id) {
    const stateKey = type === "recurring" ? "recurringTransactions" : type;
    const item = state[stateKey].find((record) => record.id === id);
    if (!item || !window.confirm(`Delete "${item.name || item.title || item.description || item.invoice_number}"? This cannot be undone.`)) return;
    try {
      const { error } = await supabase.from(RECORD_TABLES[type]).delete()
        .eq("user_id", currentUser.id).eq("id", id);
      if (error) throw error;
      state[stateKey] = state[stateKey].filter((record) => record.id !== id);
      render();
      showToast(`${RECORD_TITLES[type][0].toUpperCase()}${RECORD_TITLES[type].slice(1)} deleted.`);
    } catch (error) {
      showToast(`Could not delete this ${RECORD_TITLES[type]}: ${error.message}`, true);
    }
  }

  async function updateRecordStatus(type, id, status) {
    if (!currentUser || !["projects", "invoices"].includes(type)) return;
    const item = state[type].find((record) => record.id === id);
    if (!item || item.status === status) return;
    try {
      const { data, error } = await supabase.from(RECORD_TABLES[type]).update({ status })
        .eq("user_id", currentUser.id).eq("id", id).select("*").single();
      if (error) throw error;
      state[type] = state[type].map((record) => record.id === id ? data : record);
      render();
      showToast("Status updated.");
    } catch (error) {
      showToast(`Could not update the status: ${error.message}`, true);
      render();
    }
  }

  async function toggleRecurringTransaction(id) {
    const item = state.recurringTransactions.find((record) => record.id === id);
    if (!item) return;
    try {
      const { data, error } = await supabase.from("recurring_transactions")
        .update({ active: !item.active }).eq("user_id", currentUser.id).eq("id", id).select("*").single();
      if (error) throw error;
      state.recurringTransactions = state.recurringTransactions.map((record) => record.id === id ? data : record);
      render();
      showToast(data.active ? "Recurring schedule resumed." : "Recurring schedule paused.");
    } catch (error) {
      showToast(`Could not update this schedule: ${error.message}`, true);
    }
  }

  async function processDueRecurring() {
    const button = $("[data-process-recurring]");
    setButtonBusy(button, true, "Processing…");
    let generated = null;
    try {
      const { data, error } = await supabase.rpc("generate_due_recurring_transactions");
      if (error) throw error;
      generated = Number(data) || 0;
      try {
        await reloadWorkspaceRecords();
      } catch (error) {
        showToast(`${generated} due transactions were processed, but the latest list could not be refreshed: ${error.message}`, true);
        return;
      }
      showToast(`${generated} due transaction${generated === 1 ? "" : "s"} created.`);
    } catch (error) {
      showToast(generated === null
        ? `Could not process recurring transactions: ${error.message}`
        : `Recurring transactions processed, but refresh failed: ${error.message}`, true);
    } finally {
      if (button.isConnected) setButtonBusy(button, false);
    }
  }

  function printInvoice(id) {
    const invoice = state.invoices.find((item) => item.id === id);
    if (!invoice) return;
    const popup = window.open("", "_blank");
    if (!popup) {
      showToast("Allow pop-ups to print or save this invoice as a PDF.", true);
      return;
    }
    const issuer = escapeHtml(currentProfile?.full_name || "Freelance professional");
    const email = escapeHtml(currentUser?.email || "");
    popup.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(invoice.invoice_number)}</title><style>body{font:16px/1.5 Arial,sans-serif;color:#17221b;max-width:760px;margin:48px auto;padding:24px}header{display:flex;justify-content:space-between;border-bottom:2px solid #477a60;padding-bottom:24px}h1{font-size:30px;margin:0}small{color:#647068}.row{display:flex;justify-content:space-between;border-bottom:1px solid #ddd;padding:16px 0}.total{font-size:22px;font-weight:bold}.print{padding:10px 18px;margin:18px 0;border:0;border-radius:6px;background:#477a60;color:#fff;cursor:pointer}@media print{body{margin:0}.print{display:none}}</style></head><body><header><div><h1>INVOICE</h1><p>${issuer}<br>${email}</p></div><div><strong>${escapeHtml(invoice.invoice_number)}</strong><br><small>Issued ${shortDate(invoice.issue_date)} · Due ${shortDate(invoice.due_date)}</small></div></header><p><strong>Bill to</strong><br>${escapeHtml(invoice.client_name)}</p><div class="row"><span>${escapeHtml(invoice.description)}</span><strong>${money(Number(invoice.amount))}</strong></div><div class="row total"><span>Total</span><span>${money(Number(invoice.amount))}</span></div><p><small>Generated with GigLedger. Add your business address and payment instructions before sending this invoice.</small></p><button class="print" onclick="window.print()">Print / Save PDF</button></body></html>`);
    popup.document.close();
  }

  function openContribution(kind, goalId = "") {
    const formElement = $("#contribution-form");
    formElement.dataset.kind = kind;
    $("#contribution-goal-id").value = goalId;
    $("#contribution-title").textContent = kind === "goal" ? "Add savings goal contribution" : "Record tax savings";
    $("#contribution-date").value = dateOffset(0);
    $("#contribution-date").max = dateOffset(0);
    formElement.reset();
    $("#contribution-goal-id").value = goalId;
    $("#contribution-date").value = dateOffset(0);
    $("#contribution-dialog").showModal();
    $("#contribution-amount").focus();
  }

  async function saveContribution(event) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    const values = new FormData(event.currentTarget);
    const amount = Number(values.get("amount"));
    const contributedOn = String(values.get("contributed_on"));
    if (!Number.isFinite(amount) || amount <= 0 || contributedOn > dateOffset(0)) {
      showToast("Enter a positive amount and a date no later than today.", true);
      return;
    }
    const kind = event.currentTarget.dataset.kind;
    const button = $("#save-contribution");
    setButtonBusy(button, true, "Saving…");
    let contributionSaved = false;
    try {
      if (kind === "goal") {
        const { error } = await supabase.rpc("add_goal_contribution", {
          p_goal_id: String(values.get("goal_id")),
          p_amount: amount,
          p_note: String(values.get("note") || "").trim(),
          p_contributed_on: contributedOn
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.from("tax_reserve_contributions").insert({
          user_id: currentUser.id,
          amount,
          note: String(values.get("note") || "").trim(),
          contributed_on: contributedOn
        });
        if (error) throw error;
      }
      contributionSaved = true;
      $("#contribution-dialog").close();
      try {
        await reloadWorkspaceRecords();
      } catch (error) {
        showToast(`Contribution saved, but the latest totals could not be refreshed: ${error.message}`, true);
        return;
      }
      showToast(kind === "goal" ? "Savings contribution recorded." : "Tax savings recorded.");
    } catch (error) {
      showToast(contributionSaved
        ? `Contribution saved, but an app update failed: ${error.message}`
        : `Could not save this contribution: ${error.message}`, true);
    } finally {
      if (button.isConnected) setButtonBusy(button, false);
    }
  }

  async function deleteTaxReserveContribution(id) {
    const contribution = state.taxReserveContributions.find((item) => item.id === id);
    if (!contribution || !window.confirm(`Remove the ${money(Number(contribution.amount))} tax-savings entry?`)) return;
    try {
      const { error } = await supabase.from("tax_reserve_contributions")
        .delete().eq("user_id", currentUser.id).eq("id", id);
      if (error) throw error;
      state.taxReserveContributions = state.taxReserveContributions.filter((item) => item.id !== id);
      render();
      showToast("Tax-savings entry removed.");
    } catch (error) {
      showToast(`Could not remove this tax-savings entry: ${error.message}`, true);
    }
  }

  async function updateTaxChecklist(key, completed) {
    const checklistItem = { user_id: currentUser.id, tax_year: state.taxYear, item_key: key, completed, updated_at: new Date().toISOString() };
    try {
      const { data, error } = await supabase.from("tax_checklist")
        .upsert(checklistItem, { onConflict: "user_id,tax_year,item_key" }).select("*").single();
      if (error) throw error;
      state.taxChecklist = [...state.taxChecklist.filter((item) => item.tax_year !== state.taxYear || item.item_key !== key), data];
      showToast(completed ? "Checklist item marked complete." : "Checklist item reopened.");
    } catch (error) {
      showToast(`Could not save this checklist item: ${error.message}`, true);
      render();
    }
  }

  async function changeTaxYear(year) {
    const previousYear = state.taxYear;
    state.taxYear = year;
    try {
      const { data, error } = await supabase.from("tax_checklist").select("*")
        .eq("user_id", currentUser.id).eq("tax_year", year);
      if (error) throw error;
      state.taxChecklist = [...state.taxChecklist.filter((item) => item.tax_year !== year), ...data];
      render();
    } catch (error) {
      state.taxYear = previousYear;
      showToast(`Could not load the checklist for ${year}: ${error.message}`, true);
      render();
    }
  }

  async function reloadWorkspaceRecords() {
    const [transactionResult, clientsResult, projectsResult, invoicesResult, goalsResult, recurringResult, contributionsResult, checklistResult, reserveResult] = await Promise.all([
      supabase.from("transactions").select("id,description,amount,type,category,date,deductible,is_demo,receipt_path,receipt_name").eq("user_id", currentUser.id).order("date", { ascending: false }),
      supabase.from("clients").select("*").eq("user_id", currentUser.id).order("created_at", { ascending: false }),
      supabase.from("projects").select("*").eq("user_id", currentUser.id).order("created_at", { ascending: false }),
      supabase.from("invoices").select("*").eq("user_id", currentUser.id).order("due_date", { ascending: true }),
      supabase.from("goals").select("*").eq("user_id", currentUser.id).order("created_at", { ascending: false }),
      supabase.from("recurring_transactions").select("*").eq("user_id", currentUser.id).order("next_date", { ascending: true }),
      supabase.from("goal_contributions").select("*").eq("user_id", currentUser.id).order("contributed_on", { ascending: false }),
      supabase.from("tax_checklist").select("*").eq("user_id", currentUser.id),
      supabase.from("tax_reserve_contributions").select("*").eq("user_id", currentUser.id).order("contributed_on", { ascending: false })
    ]);
    const failed = [transactionResult, clientsResult, projectsResult, invoicesResult, goalsResult, recurringResult, contributionsResult, checklistResult, reserveResult].find((result) => result.error);
    if (failed) throw failed.error;
    state.transactions = transactionResult.data.map(normalizeTransaction);
    state.clients = clientsResult.data;
    state.projects = projectsResult.data;
    state.invoices = invoicesResult.data;
    state.goals = goalsResult.data;
    state.recurringTransactions = recurringResult.data;
    state.goalContributions = contributionsResult.data;
    state.taxChecklist = checklistResult.data;
    state.taxReserveContributions = reserveResult.data;
    render();
  }

  async function seedShowcaseData() {
    if (!canManageShowcaseData()) {
      showToast("Showcase data is available only to the designated account.", true);
      return;
    }
    if (!window.confirm("Add clearly labeled fictional sample transactions, clients, projects, invoices, and goals to this account? Your existing records will not be changed.")) return;
    const button = $("#seed-showcase");
    setButtonBusy(button, true, "Loading…");
    try {
      const { data, error } = await supabase.rpc("seed_showcase_data");
      if (error) throw error;
      if (!data) {
        showToast("Showcase data already exists. Remove it first if you want to reload.", true);
        return;
      }
      await reloadWorkspaceRecords();
      showToast("Showcase data added to your account.");
    } catch (error) {
      showToast(`Could not load showcase data. Apply the latest supabase-setup.sql first. ${error.message}`, true);
    } finally {
      if (button.isConnected) setButtonBusy(button, false);
    }
  }

  async function removeShowcaseData() {
    if (!canManageShowcaseData()) {
      showToast("Showcase data is available only to the designated account.", true);
      return;
    }
    if (!window.confirm("Remove only the records marked Demo from this account? Your other records will stay untouched.")) return;
    const button = $("#remove-showcase");
    setButtonBusy(button, true, "Removing…");
    try {
      const { data, error } = await supabase.rpc("remove_showcase_data");
      if (error) throw error;
      await reloadWorkspaceRecords();
      showToast(`${Number(data) || 0} showcase records removed.`);
    } catch (error) {
      showToast(`Could not remove showcase data. Apply the latest supabase-setup.sql first. ${error.message}`, true);
    } finally {
      if (button.isConnected) setButtonBusy(button, false);
    }
  }

  async function handleTransactionSubmit(event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const transaction = {
      id: editingId || (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `tx-${Date.now()}-${Math.random().toString(16).slice(2)}`),
      description: String(values.get("description")).trim(),
      amount: Number(values.get("amount")),
      type: String(values.get("type")),
      category: String(values.get("category")),
      date: String(values.get("date")),
      deductible: values.get("type") === "expense" && values.get("deductible") === "on"
    };
    const receiptFile = $("#transaction-receipt").files[0] || null;
    const allowedReceiptTypes = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
    if (!transaction.description || !Number.isFinite(transaction.amount) || transaction.amount <= 0) {
      showToast("Add a description and a valid amount to continue.", true);
      return;
    }
    if (receiptFile && (!allowedReceiptTypes.includes(receiptFile.type) || receiptFile.size > 10 * 1024 * 1024)) {
      showToast("Choose a PDF, JPEG, PNG, or WebP receipt no larger than 10 MB.", true);
      return;
    }
    const previous = editingId ? state.transactions.find((item) => item.id === editingId) : null;
    setButtonBusy($("#save-transaction"), true, editingId ? "Saving…" : "Adding…");
    try {
      let result;
      if (editingId) {
        result = await supabase.from("transactions")
          .update({
            description: transaction.description,
            amount: transaction.amount,
            type: transaction.type,
            category: transaction.category,
            date: transaction.date,
            deductible: transaction.deductible
          })
          .eq("user_id", currentUser.id)
          .eq("id", editingId)
          .select("*")
          .single();
      } else {
        result = await supabase.from("transactions")
          .insert({
            user_id: currentUser.id,
            description: transaction.description,
            amount: transaction.amount,
            type: transaction.type,
            category: transaction.category,
            date: transaction.date,
            deductible: transaction.deductible
          })
          .select("*")
          .single();
      }
      if (result.error) throw result.error;
      let saved = normalizeTransaction(result.data);
      let cleanupWarning = "";
      if (receiptFile) {
        const safeName = receiptFile.name.replace(/[^A-Za-z0-9._-]/g, "_").slice(-120) || "receipt";
        const receiptId = globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
        const receiptPath = `${currentUser.id}/${saved.id}/${receiptId}-${safeName}`;
        const { error: uploadError } = await supabase.storage.from("gigledger-receipts")
          .upload(receiptPath, receiptFile, { contentType: receiptFile.type, upsert: false });
        if (uploadError) {
          state.transactions = editingId
            ? state.transactions.map((item) => item.id === editingId ? saved : item)
            : [saved, ...state.transactions];
          dialog.close();
          activeView = "transactions";
          render();
          showToast(`Transaction saved, but its receipt could not be uploaded: ${uploadError.message}`, true);
          return;
        }
        const { data: receiptUpdate, error: receiptUpdateError } = await supabase.from("transactions")
          .update({ receipt_path: receiptPath, receipt_name: receiptFile.name })
          .eq("user_id", currentUser.id).eq("id", saved.id).select("*").single();
        if (receiptUpdateError) {
          const { error: cleanupError } = await supabase.storage.from("gigledger-receipts").remove([receiptPath]);
          if (cleanupError) console.error("Could not clean up an unlinked receipt upload.", cleanupError);
          state.transactions = editingId
            ? state.transactions.map((item) => item.id === editingId ? saved : item)
            : [saved, ...state.transactions];
          dialog.close();
          activeView = "transactions";
          render();
          showToast(`Transaction saved, but receipt details could not be attached: ${receiptUpdateError.message}`, true);
          return;
        }
        saved = normalizeTransaction(receiptUpdate);
        if (previous?.receipt_path) {
          const { error: removeError } = await supabase.storage.from("gigledger-receipts").remove([previous.receipt_path]);
          if (removeError) cleanupWarning = `New receipt attached, but old file cleanup failed: ${removeError.message}`;
        }
      }
      state.transactions = editingId
        ? state.transactions.map((item) => item.id === editingId ? saved : item)
        : [saved, ...state.transactions];
      dialog.close();
      activeView = "transactions";
      render();
      showToast(cleanupWarning || (receiptFile
        ? `Transaction ${editingId ? "updated" : "saved"} with its receipt.`
        : editingId ? "Transaction updated." : "Transaction saved."), Boolean(cleanupWarning));
    } catch (error) {
      showToast(`Could not save this transaction: ${error.message}`, true);
    } finally {
      setButtonBusy($("#save-transaction"), false);
    }
  }

  async function deleteTransaction(id) {
    const item = state.transactions.find((transaction) => transaction.id === id);
    if (!item || !window.confirm(`Delete "${item.description}"? This cannot be undone.`)) return;
    try {
      const { error } = await supabase.from("transactions")
        .delete()
        .eq("user_id", currentUser.id)
        .eq("id", id)
        .select("id")
        .single();
      if (error) throw error;
      state.transactions = state.transactions.filter((transaction) => transaction.id !== id);
      let cleanupWarning = "";
      if (item.receipt_path) {
        const { error: receiptError } = await supabase.storage.from("gigledger-receipts").remove([item.receipt_path]);
        if (receiptError) cleanupWarning = `Transaction deleted, but its receipt file could not be removed: ${receiptError.message}`;
      }
      render();
      showToast(cleanupWarning || "Transaction deleted.", Boolean(cleanupWarning));
    } catch (error) {
      showToast(`Could not delete this transaction: ${error.message}`, true);
      return;
    }
  }

  async function openReceipt(id) {
    const item = state.transactions.find((transaction) => transaction.id === id);
    if (!item?.receipt_path) return;
    const popup = window.open("about:blank", "_blank");
    if (!popup) {
      showToast("Allow pop-ups to open the private receipt.", true);
      return;
    }
    popup.opener = null;
    try {
      const { data, error } = await supabase.storage.from("gigledger-receipts")
        .createSignedUrl(item.receipt_path, 60);
      if (error) throw error;
      popup.location.href = data.signedUrl;
    } catch (error) {
      popup.close();
      showToast(`Could not open this receipt: ${error.message}`, true);
    }
  }

  async function removeReceipt(id) {
    const item = state.transactions.find((transaction) => transaction.id === id);
    if (!item?.receipt_path || !window.confirm("Remove the attached receipt from this transaction?")) return;
    try {
      const { data, error } = await supabase.from("transactions")
        .update({ receipt_path: null, receipt_name: null })
        .eq("user_id", currentUser.id).eq("id", id).select("*").single();
      if (error) throw error;
      state.transactions = state.transactions.map((transaction) => transaction.id === id ? normalizeTransaction(data) : transaction);
      $("#receipt-current").hidden = true;
      $("#receipt-current").textContent = "";
      const { error: removeError } = await supabase.storage.from("gigledger-receipts").remove([item.receipt_path]);
      render();
      if (removeError) showToast(`Receipt link removed, but the file could not be deleted: ${removeError.message}`, true);
      else showToast("Receipt removed.");
    } catch (error) {
      showToast(`Could not remove this receipt: ${error.message}`, true);
    }
  }

  function exportCsv() {
    const header = ["Description", "Type", "Category", "Date", "Amount", "Tax deductible", "Demo data", "Receipt file"];
    const lines = state.transactions.map((item) => [
      item.description, item.type, item.category, item.date, Number(item.amount).toFixed(2), item.deductible ? "Yes" : "No", item.is_demo ? "Yes" : "No", item.receipt_name || ""
    ]);
    downloadCsv(`gigledger-transactions-${dateOffset(0)}.csv`, [header, ...lines], "Your CSV export is ready.");
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;
    for (let index = 0; index < text.length; index += 1) {
      const character = text[index];
      if (character === '"' && quoted && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = !quoted;
      } else if (character === "," && !quoted) {
        row.push(field);
        field = "";
      } else if ((character === "\n" || character === "\r") && !quoted) {
        if (character === "\r" && text[index + 1] === "\n") index += 1;
        row.push(field);
        if (row.some((cell) => cell.trim())) rows.push(row);
        row = [];
        field = "";
      } else {
        field += character;
      }
    }
    if (quoted) throw new Error("The CSV contains an unclosed quoted field.");
    row.push(field);
    if (row.some((cell) => cell.trim())) rows.push(row);
    return rows;
  }

  async function importTransactionsCsv(file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast("CSV files must be 2 MB or smaller.", true);
      return;
    }
    try {
      const rows = parseCsv(await file.text());
      if (rows.length < 2) throw new Error("The CSV has no transaction rows.");
      const headers = rows[0].map((cell, index) => (index === 0 ? cell.replace(/^\uFEFF/, "") : cell).trim().toLowerCase());
      const required = ["description", "type", "category", "date", "amount"];
      const columns = Object.fromEntries(required.map((name) => [name, headers.indexOf(name)]));
      const missing = required.filter((name) => columns[name] < 0);
      if (missing.length) throw new Error(`CSV is missing required columns: ${missing.join(", ")}.`);
      const deductibleColumn = headers.indexOf("tax deductible");
      const records = rows.slice(1).map((cells, index) => {
        const get = (column) => String(cells[column] ?? "").trim();
        const type = get(columns.type).toLowerCase();
        const date = get(columns.date);
        const amount = Number(get(columns.amount).replace(/[$€£,\s]/g, ""));
        const [year, month, day] = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split("-").map(Number) : [];
        const parsedDate = new Date(Date.UTC(year, month - 1, day));
        if (!get(columns.description) || get(columns.description).length > 80 ||
          !get(columns.category) || get(columns.category).length > 80 ||
          !["income", "expense"].includes(type) || !Number.isFinite(amount) || amount <= 0 ||
          Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
          throw new Error(`CSV row ${index + 2} has an invalid description, type, category, date, or amount.`);
        }
        return {
          user_id: currentUser.id,
          description: get(columns.description),
          type,
          category: get(columns.category),
          date,
          amount,
          deductible: type === "expense" && deductibleColumn >= 0 && ["yes", "true", "1"].includes(get(deductibleColumn).toLowerCase())
        };
      });
      if (records.length > 500) throw new Error("Import up to 500 transactions at a time.");
      const { data, error } = await supabase.from("transactions").insert(records)
        .select("id,description,amount,type,category,date,deductible,is_demo,receipt_path,receipt_name");
      if (error) throw error;
      state.transactions = [...data.map(normalizeTransaction), ...state.transactions];
      render();
      showToast(`${data.length} transaction${data.length === 1 ? "" : "s"} imported.`);
    } catch (error) {
      showToast(`Could not import CSV: ${error.message}`, true);
    } finally {
      const input = $("#import-csv");
      if (input) input.value = "";
    }
  }

  function exportAccountBackup() {
    const backup = {
      format: "gigledger-account-backup",
      version: 1,
      exported_at: new Date().toISOString(),
      account: currentUser.email || "",
      preferences: { currency: state.currency, tax_rate: state.taxRate },
      records: {
        transactions: state.transactions,
        clients: state.clients,
        projects: state.projects,
        invoices: state.invoices,
        goals: state.goals,
        goal_contributions: state.goalContributions,
        recurring_transactions: state.recurringTransactions,
        tax_checklist: state.taxChecklist,
        tax_reserve_contributions: state.taxReserveContributions
      }
    };
    downloadFile(`gigledger-backup-${dateOffset(0)}.json`, JSON.stringify(backup, null, 2), "application/json", "Account records exported. Receipt files remain available from Transactions.");
  }

  function exportReportCsv() {
    const yearItems = state.transactions.filter((item) => new Date(`${item.date}T12:00:00`).getFullYear() === state.reportsYear);
    const rows = [["GigLedger annual report", state.reportsYear], ["Month", "Income", "Expenses", "Net"]];
    for (let month = 1; month <= 12; month += 1) {
      const values = totals(yearItems.filter((item) => Number(item.date.slice(5, 7)) === month));
      rows.push([new Intl.DateTimeFormat(undefined, { month: "long" }).format(new Date(state.reportsYear, month - 1, 1)), values.income.toFixed(2), values.expense.toFixed(2), (values.income - values.expense).toFixed(2)]);
    }
    rows.push([], ["Expense category", "Total"]);
    const categories = yearItems.filter((item) => item.type === "expense").reduce((groups, item) => {
      groups.set(item.category, (groups.get(item.category) || 0) + Number(item.amount));
      return groups;
    }, new Map());
    [...categories.entries()].sort((a, b) => b[1] - a[1]).forEach(([name, amount]) => rows.push([name, amount.toFixed(2)]));
    downloadCsv(`gigledger-report-${state.reportsYear}.csv`, rows, "Your annual report is ready.");
  }

  function exportTaxSummary() {
    const items = state.transactions.filter((item) => new Date(`${item.date}T12:00:00`).getFullYear() === state.taxYear);
    const total = totals(items);
    const taxableIncome = Math.max(0, total.income - total.deductions);
    const estimated = taxableIncome * state.taxRate;
    const categories = items.filter((item) => item.type === "expense" && item.deductible)
      .reduce((groups, item) => {
        groups.set(item.category, (groups.get(item.category) || 0) + Number(item.amount));
        return groups;
      }, new Map());
    const rows = [
      ["GigLedger tax planning estimate", state.taxYear],
      ["Estimated rate", `${Math.round(state.taxRate * 100)}%`],
      ["Recorded income", total.income.toFixed(2)],
      ["Deductible expenses", total.deductions.toFixed(2)],
      ["Estimated taxable income", taxableIncome.toFixed(2)],
      ["Estimated reserve", estimated.toFixed(2)],
      ["Quarterly set-aside target", (estimated / 4).toFixed(2)],
      [],
      ["Deductible expense category", "Amount"],
      ...[...categories.entries()].sort((a, b) => b[1] - a[1]).map(([category, amount]) => [category, amount.toFixed(2)]),
      [],
      ["Planning estimate only", "Not tax advice or a filing document"]
    ];
    downloadCsv(`gigledger-tax-estimate-${state.taxYear}.csv`, rows, "Your tax-planning summary is ready.");
  }

  function downloadCsv(filename, rows, message) {
    const csv = rows.map((row) => row.map((field) => `"${String(field ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    downloadFile(filename, csv, "text/csv;charset=utf-8", message);
  }

  function downloadFile(filename, contents, type, message) {
    const url = URL.createObjectURL(new Blob([contents], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(message);
  }

  function updateTaxRatePreview() {
    const input = $("#tax-rate-input");
    if (!input) return;
    const percent = Number(input.value);
    const rate = percent / 100;
    const items = state.transactions.filter((item) => new Date(`${item.date}T12:00:00`).getFullYear() === state.taxYear);
    const total = totals(items);
    const estimated = Math.max(0, total.income - total.deductions) * rate;
    $("#tax-rate-output").textContent = `${percent}%`;
    $$("[data-tax-estimate]").forEach((element) => { element.textContent = money(estimated); });
    $$("[data-quarter-estimate]").forEach((element) => { element.textContent = money(estimated / 4); });
    $$("[data-tax-rate-label]").forEach((element) => { element.textContent = `${percent}%`; });
  }

  async function saveTaxRate(event) {
    event.preventDefault();
    const rate = Number($("#tax-rate-input").value);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      showToast("Tax rate must be between 0 and 100.", true);
      return;
    }
    const submit = $("#save-tax-rate");
    setButtonBusy(submit, true, "Saving…");
    try {
      const { data, error } = await supabase.from("profiles")
        .update({ tax_rate: rate / 100 })
        .eq("id", currentUser.id)
        .select("id,full_name,currency,tax_rate,terms_accepted_at,onboarding_completed_at")
        .single();
      if (error) throw error;
      currentProfile = data;
      state.taxRate = Number(data.tax_rate);
      render();
      showToast("Your planning rate has been saved to your account.");
    } catch (error) {
      showToast(`Could not save your planning rate: ${error.message}`, true);
    } finally {
      if (submit.isConnected) setButtonBusy(submit, false);
    }
  }

  async function savePreferences(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const rate = Number(values.get("taxRate"));
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      showToast("Tax rate must be between 0 and 100.", true);
      return;
    }
    const currency = String(values.get("currency"));
    const submit = event.currentTarget.querySelector('button[type="submit"]');
    setButtonBusy(submit, true, "Saving…");
    try {
      const { data, error } = await supabase.from("profiles")
        .update({ currency, tax_rate: rate / 100 })
        .eq("id", currentUser.id)
        .select("id,full_name,currency,tax_rate,terms_accepted_at,onboarding_completed_at")
        .single();
      if (error) throw error;
      currentProfile = data;
      state.currency = data.currency;
      state.taxRate = Number(data.tax_rate);
      $("#currency-prefix").textContent = CURRENCIES[state.currency].symbol;
      render();
      showToast("Your preferences have been saved to your account.");
    } catch (error) {
      showToast(`Could not save your preferences: ${error.message}`, true);
    } finally {
      if (submit.isConnected) setButtonBusy(submit, false);
    }
  }

  async function updateAccountEmail(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const email = $("#account-new-email").value.trim();
    if (!email || email.toLowerCase() === currentUser.email?.toLowerCase()) {
      showToast("Enter a new email address.", true);
      return;
    }
    const button = event.currentTarget.querySelector('button[type="submit"]');
    setButtonBusy(button, true, "Sending…");
    try {
      const { error } = await supabase.auth.updateUser({ email });
      if (error) throw error;
      showToast("Email change requested. Follow the confirmation instructions from Supabase.");
      formElement.reset();
    } catch (error) {
      showToast(`Could not update your email: ${error.message}`, true);
    } finally {
      if (button.isConnected) setButtonBusy(button, false);
    }
  }

  async function updateAccountPassword(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const password = $("#account-new-password").value;
    if (password.length < 10 || password !== $("#account-confirm-password").value) {
      showToast("Passwords must match and be at least 10 characters long.", true);
      return;
    }
    const button = event.currentTarget.querySelector('button[type="submit"]');
    setButtonBusy(button, true, "Updating…");
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      formElement.reset();
      showToast("Password updated.");
    } catch (error) {
      showToast(`Could not update your password: ${error.message}`, true);
    } finally {
      if (button.isConnected) setButtonBusy(button, false);
    }
  }

  async function deleteAccount() {
    const confirmation = $("#delete-account-email").value.trim().toLowerCase();
    if (confirmation !== currentUser.email?.trim().toLowerCase()) {
      showToast("Type your account email exactly to confirm deletion.", true);
      return;
    }
    if (!window.confirm("Permanently delete your account and its data? This cannot be undone.")) return;
    const button = $("#delete-account-button");
    setButtonBusy(button, true, "Deleting…");
    try {
      const { error } = await supabase.functions.invoke("delete-account", { body: { confirm: true } });
      if (error) throw error;
      await supabase.auth.signOut({ scope: "local" });
      window.location.reload();
    } catch (error) {
      showToast(`Could not delete the account. Deploy the delete-account Edge Function and verify its secrets: ${error.message}`, true);
    } finally {
      if (button.isConnected) setButtonBusy(button, false);
    }
  }

  async function dismissOnboarding() {
    try {
      const { data, error } = await supabase.from("profiles")
        .update({ onboarding_completed_at: new Date().toISOString() })
        .eq("id", currentUser.id)
        .select("id,full_name,currency,tax_rate,terms_accepted_at,onboarding_completed_at")
        .single();
      if (error) throw error;
      currentProfile = data;
      state.onboardingComplete = true;
      render();
    } catch (error) {
      showToast(`Could not save your onboarding preference: ${error.message}`, true);
    }
  }

  function updateCollectionSearch(input) {
    const cursor = input.selectionStart;
    state.collectionSearch = input.value;
    render();
    const nextInput = $("#collection-search");
    nextInput?.focus();
    if (nextInput && cursor !== null) nextInput.setSelectionRange(cursor, cursor);
  }

  function toggleTheme() {
    state.theme = state.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = state.theme;
    updateThemeButtons();
    if (!saveTheme()) return;
    if (activeView === "overview") drawChart();
    if (activeView === "settings") render();
  }

  function updateThemeButtons() {
    const dark = document.documentElement.dataset.theme === "dark";
    const label = dark ? "Switch to light theme" : "Switch to dark theme";
    const icon = dark
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.1A8.3 8.3 0 0 1 8.9 3.8 8.4 8.4 0 1 0 20.2 15.1Z"/></svg>';
    ["theme-toggle", "auth-theme-toggle", "legal-theme-toggle"].forEach((id) => {
      const button = $(`#${id}`);
      if (!button) return;
      button.setAttribute("aria-label", label);
      button.title = dark ? "Use light mode" : "Use dark mode";
      button.innerHTML = icon;
    });
  }

  function toggleAuthTheme() {
    const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    if (currentUser) {
      state.theme = theme;
      if (!saveTheme()) return;
    } else {
      try {
        localStorage.setItem("gigledger.auth-theme", theme);
      } catch (error) {
        console.error("Could not save the sign-in theme preference.", error);
        showToast("Your theme could not be saved in this browser.", true);
      }
    }
    updateThemeButtons();
    if (activeView === "overview" && !$("#app-shell").hidden) drawChart();
  }

  function setButtonBusy(button, busy, label = "Please wait…") {
    if (!button) return;
    if (busy) {
      button.dataset.originalLabel = button.textContent;
      button.textContent = label;
    } else if (button.dataset.originalLabel) {
      button.textContent = button.dataset.originalLabel;
      delete button.dataset.originalLabel;
    }
    button.disabled = busy;
    button.setAttribute("aria-busy", String(busy));
  }

  function setAuthMessage(message = "", kind = "info") {
    const element = $("#auth-message");
    element.textContent = message;
    element.className = `auth-message ${kind}`;
    element.hidden = !message;
  }

  function setAuthMode(mode, message = "") {
    authMode = mode;
    const signup = mode === "signup";
    const recovery = mode === "recovery";
    const updatePassword = mode === "update_password";
    const verify = mode === "verify_notice";
    const signingIn = mode === "signin";
    const fields = {
      "name-field": signup,
      "email-field": !updatePassword && !verify,
      "password-field": !recovery && !verify,
      "confirm-password-field": updatePassword,
      "terms-field": signup,
      "forgot-password": signingIn,
      "auth-divider": !verify,
      "oauth-actions": !recovery && !updatePassword && !verify,
      "oauth-terms": signingIn,
      "auth-switch": !updatePassword,
      "auth-form": !verify,
      "auth-submit": !verify
    };
    for (const [id, visible] of Object.entries(fields)) {
      const element = $(`#${id}`);
      if (element) element.hidden = !visible;
    }
    const email = $("#auth-email");
    const password = $("#auth-password");
    const name = $("#auth-name");
    const terms = $("#terms-accepted");
    const confirmPassword = $("#auth-confirm-password");
    email.required = !updatePassword && !verify;
    password.required = !recovery && !verify;
    password.autocomplete = signup || updatePassword ? "new-password" : "current-password";
    password.minLength = signup || updatePassword ? 10 : 1;
    name.required = signup;
    terms.required = signup;
    confirmPassword.required = updatePassword;

    const copy = {
      signin: ["WELCOME BACK", "Sign in to your space", "A good day to feel on top of things.", "Sign in"],
      signup: ["A SPACE OF YOUR OWN", "Create your account", "Start with a secure, private workspace.", "Create account"],
      recovery: ["NO WORRIES", "Reset your password", "We’ll send a secure link to your inbox.", "Send reset link"],
      update_password: ["ONE LAST STEP", "Choose a new password", "Make it unique and at least 10 characters.", "Save new password"],
      verify_notice: ["CHECK YOUR INBOX", "Verify your email", "Open the verification link to finish creating your account.", "Create account"]
    }[mode];
    $("#auth-eyebrow").textContent = copy[0];
    $("#auth-title").textContent = copy[1];
    $("#auth-subtitle").textContent = copy[2];
    $("#auth-submit").textContent = copy[3];
    $("#auth-switch").innerHTML = mode === "signup"
      ? 'Already have an account? <button class="auth-inline-link" type="button" data-auth-mode="signin">Sign in</button>'
      : mode === "recovery"
        ? 'Remembered it? <button class="auth-inline-link" type="button" data-auth-mode="signin">Back to sign in</button>'
        : verify
          ? 'Already verified? <button class="auth-inline-link" type="button" data-auth-mode="signin">Sign in</button>'
          : 'New to GigLedger? <button class="auth-inline-link" type="button" data-auth-mode="signup">Create an account</button>';
    setAuthMessage(message);
  }

  function showAuthScreen() {
    $("#app-shell").hidden = true;
    $("#auth-screen").hidden = false;
  }

  function setProfileIdentity(user, profile) {
    const fullName = profile?.full_name || user.user_metadata?.full_name || user.user_metadata?.name || "Your workspace";
    const initials = fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("") || "GL";
    $("#profile-name").textContent = fullName;
    $("#profile-email").textContent = user.email || "";
    $("#profile-avatar").textContent = initials;
    $("#profile-button")?.setAttribute("aria-label", `${fullName} account settings`);
  }

  async function activateUser(user) {
    if (!user || currentUser?.id !== user.id) return;
    if (loadedUserId === user.id) {
      $("#auth-screen").hidden = true;
      $("#app-shell").hidden = false;
      return;
    }
    if (userLoads.has(user.id)) return userLoads.get(user.id);
    const loading = loadUserData(user);
    userLoads.set(user.id, loading);
    try {
      await loading;
    } finally {
      if (userLoads.get(user.id) === loading) userLoads.delete(user.id);
    }
  }

  async function loadUserData(user) {
    setAuthMessage("");
    $("#retry-auth").hidden = true;
    try {
      const { error: recurringError } = await supabase.rpc("generate_due_recurring_transactions");
      if (recurringError) throw new Error(`Could not process due recurring transactions: ${recurringError.message}. Check that the latest supabase-setup.sql has been applied.`);
      const [profileResult, transactionResult, clientsResult, projectsResult, invoicesResult, goalsResult, recurringResult, contributionsResult, checklistResult, reserveResult] = await Promise.all([
        supabase.from("profiles").select("id,full_name,currency,tax_rate,terms_accepted_at,onboarding_completed_at").eq("id", user.id).single(),
        supabase.from("transactions").select("id,description,amount,type,category,date,deductible,is_demo,receipt_path,receipt_name").eq("user_id", user.id).order("date", { ascending: false }).order("created_at", { ascending: false }),
        supabase.from("clients").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
        supabase.from("projects").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
        supabase.from("invoices").select("*").eq("user_id", user.id).order("due_date", { ascending: true }),
        supabase.from("goals").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
        supabase.from("recurring_transactions").select("*").eq("user_id", user.id).order("next_date", { ascending: true }),
        supabase.from("goal_contributions").select("*").eq("user_id", user.id).order("contributed_on", { ascending: false }),
        supabase.from("tax_checklist").select("*").eq("user_id", user.id),
        supabase.from("tax_reserve_contributions").select("*").eq("user_id", user.id).order("contributed_on", { ascending: false })
      ]);
      if (currentUser?.id !== user.id) return;
      if (profileResult.error) throw new Error(`Could not load your account profile: ${profileResult.error.message}`);
      const recordsError = [transactionResult, clientsResult, projectsResult, invoicesResult, goalsResult, recurringResult, contributionsResult, checklistResult, reserveResult].find((result) => result.error);
      if (recordsError) {
        const message = recordsError.error.message || "Database request failed.";
        const missingTable = recordsError.error.code === "42P01" || recordsError.error.code === "PGRST205" ||
          /does not exist|could not find the table|schema cache/i.test(message);
        throw new Error(missingTable
          ? "The database needs the latest setup. Run supabase-setup.sql in the Supabase SQL Editor, then reload this page."
          : `Could not load your account data: ${message}`);
      }
      let profile = profileResult.data;
      if (!profile.terms_accepted_at) {
        let acceptedTerms = false;
        try {
          acceptedTerms = sessionStorage.getItem("gigledger.oauth_terms") === "accepted";
        } catch (error) {
          console.error("Could not verify the OAuth terms acceptance.", error);
        }
        if (!acceptedTerms) throw new Error("Please sign in again and accept the Terms and Privacy Policy before continuing.");
        const { data, error } = await supabase.from("profiles")
          .update({ terms_accepted_at: new Date().toISOString() })
          .eq("id", user.id)
          .select("id,full_name,currency,tax_rate,terms_accepted_at,onboarding_completed_at")
          .single();
        if (error) throw new Error(`Could not save your terms acceptance: ${error.message}`);
        profile = data;
        sessionStorage.removeItem("gigledger.oauth_terms");
      }
      if (currentUser?.id !== user.id) return;
      state = {
        taxRate: Number(profile.tax_rate),
        currency: CURRENCIES[profile.currency] ? profile.currency : "USD",
        theme: loadTheme(user.id),
        transactions: transactionResult.data.map(normalizeTransaction),
        recurringTransactions: recurringResult.data,
        clients: clientsResult.data,
        projects: projectsResult.data,
        invoices: invoicesResult.data,
        goals: goalsResult.data,
        goalContributions: contributionsResult.data,
        taxChecklist: checklistResult.data,
        taxReserveContributions: reserveResult.data,
        onboardingComplete: Boolean(profile.onboarding_completed_at),
        collectionSearch: "",
        reportsYear: today.getFullYear(),
        overviewPeriod: "month",
        taxYear: today.getFullYear(),
        transactionSearch: "",
        transactionType: "all",
        transactionCategory: "all",
        deductibleOnly: false
      };
      currentProfile = profile;
      loadedUserId = user.id;
      document.documentElement.dataset.theme = state.theme;
      updateThemeButtons();
      $("#currency-prefix").textContent = CURRENCIES[state.currency].symbol;
      setProfileIdentity(user, currentProfile);
      $("#auth-screen").hidden = true;
      $("#app-shell").hidden = false;
      activeView = "overview";
      render();
    } catch (error) {
      if (currentUser?.id !== user.id) return;
      console.error("Could not load the signed-in user's data.", error);
      showAuthScreen();
      $("#auth-config-note").hidden = true;
      setAuthMode("signin", error.message);
      $("#auth-message").classList.add("error");
      $("#retry-auth").hidden = false;
      $("#auth-signout").hidden = false;
    }
  }

  async function handleAuthState(event, session) {
    currentUser = session?.user || null;
    if (!currentUser) {
      currentProfile = null;
      loadedUserId = null;
      state = initialState();
      state.theme = loadAuthTheme();
      document.documentElement.dataset.theme = state.theme;
      updateThemeButtons();
      showAuthScreen();
      $("#auth-config-note").hidden = isSupabaseConfigured;
      $("#auth-signout").hidden = true;
      setAuthMode("signin");
      return;
    }
    if (event === "PASSWORD_RECOVERY") {
      showAuthScreen();
      $("#app-shell").hidden = true;
      $("#auth-screen").hidden = false;
      setAuthMode("update_password");
      $("#auth-password").focus();
      return;
    }
    await activateUser(currentUser);
  }

  function callbackUrl() {
    return `${window.location.origin}${window.location.pathname}`;
  }

  async function handleAuthSubmit(event) {
    event.preventDefault();
    if (!supabase || isAuthBusy) {
      setAuthMessage("Authentication is not configured yet. Follow the Supabase setup in README.", "error");
      return;
    }
    const email = $("#auth-email").value.trim();
    const password = $("#auth-password").value;
    const name = $("#auth-name").value.trim();
    if (!$("#auth-form").reportValidity()) return;
    if (!email || (authMode !== "recovery" && authMode !== "update_password" && !password)) {
      setAuthMessage("Enter the required information to continue.", "error");
      return;
    }
    if (authMode === "signup" && (!name || password.length < 10 || !$("#terms-accepted").checked)) {
      setAuthMessage("Add your name, use a password with at least 10 characters, and accept the terms to continue.", "error");
      return;
    }
    if (authMode === "update_password" && (password.length < 10 || password !== $("#auth-confirm-password").value)) {
      setAuthMessage("Passwords must match and be at least 10 characters long.", "error");
      return;
    }

    const submit = $("#auth-submit");
    isAuthBusy = true;
    setButtonBusy(submit, true);
    setAuthMessage("");
    try {
      if (authMode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: callbackUrl(),
            data: { full_name: name, accepted_terms: true }
          }
        });
        if (error) throw error;
        if (!data.session) {
          setAuthMode("verify_notice", `We sent a verification link to ${email}. Please verify your email before signing in.`);
        }
      } else if (authMode === "recovery") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: callbackUrl() });
        if (error) throw error;
        setAuthMode("signin", `If an account exists for ${email}, a secure password reset link is on its way.`);
      } else if (authMode === "update_password") {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        $("#auth-password").value = "";
        $("#auth-confirm-password").value = "";
        if (currentUser) await activateUser(currentUser);
        showToast("Your password has been updated.");
      }
    } catch (error) {
      setAuthMessage(error.message || "Authentication failed. Please try again.", "error");
    } finally {
      isAuthBusy = false;
      if (submit.isConnected) setButtonBusy(submit, false);
    }
  }

  async function startOAuth(provider) {
    if (!supabase) {
      setAuthMessage("Authentication is not configured yet. Follow the Supabase setup in README.", "error");
      return;
    }
    try {
      const accepted = authMode === "signup"
        ? $("#terms-accepted").checked
        : $("#oauth-terms-accepted").checked;
      if (!accepted) {
        setAuthMessage("Please accept the Terms and Privacy Policy before continuing.", "error");
        return;
      }
      sessionStorage.setItem("gigledger.oauth_terms", "accepted");
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: callbackUrl() }
      });
      if (error) throw error;
    } catch (error) {
      try { sessionStorage.removeItem("gigledger.oauth_terms"); } catch (storageError) {
        console.error("Could not clear the OAuth terms marker.", storageError);
      }
      const providerName = provider === "google" ? "Google" : "GitHub";
      const message = /unsupported provider|provider is not enabled/i.test(error.message)
        ? `${providerName} sign-in is not enabled in Supabase yet. Enable it under Authentication → Sign In / Providers and add its OAuth client ID and secret there.`
        : `Could not start ${providerName} sign-in: ${error.message}`;
      setAuthMessage(message, "error");
    }
  }

  function showLegal(kind) {
    const dialog = $("#legal-dialog");
    const isTerms = kind === "terms";
    $("#legal-title").textContent = isTerms ? "Terms of Service" : "Privacy Policy";
    $("#legal-copy").innerHTML = isTerms
      ? "<p>Use GigLedger only for lawful purposes and keep your sign-in details secure. Financial figures are for personal planning and are not tax, legal, or accounting advice. You are responsible for the accuracy of entries and for consulting a qualified professional where needed.</p><p>Account access is provided through Supabase authentication. If the account deletion function is enabled, you can permanently remove your account and its stored records from Settings.</p>"
      : "<p>GigLedger stores your account profile, finance records, tax-planning checklist, and any receipt files in the configured Supabase project. Row-level security policies restrict records and private receipt files to their owner. Authentication is handled by Supabase; email and password credentials are not stored by this static website.</p><p>Do not enter payment card, bank login, or other highly sensitive credentials. The app does not connect to banks. You may export finance records as JSON or transactions as CSV from Settings and Transactions.</p>";
    dialog.showModal();
  }

  function closeMobileNav() {
    $("#sidebar").classList.remove("is-open");
    $("#sidebar-scrim").classList.remove("is-visible");
    $("#menu-button").setAttribute("aria-expanded", "false");
  }

  function init() {
    state.theme = loadAuthTheme();
    document.documentElement.dataset.theme = state.theme;
    updateThemeButtons();
    $("#today-label").textContent = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" }).format(today);
    $("#footer-year").textContent = today.getFullYear();
    $("#transaction-date").value = dateOffset(0);

    $(".sidebar").addEventListener("click", (event) => {
      const button = event.target.closest("[data-view]");
      if (!button) return;
      if (activeView !== button.dataset.view) state.collectionSearch = "";
      activeView = button.dataset.view;
      closeMobileNav();
      render();
    });
    $(".sidebar .brand").addEventListener("click", (event) => {
      event.preventDefault();
      activeView = "overview";
      closeMobileNav();
      render();
      window.history.replaceState(null, "", "#overview");
    });
    page.addEventListener("click", (event) => {
      const taxCategoryButton = event.target.closest("[data-tax-category]");
      if (taxCategoryButton) {
        const category = taxCategoryButton.dataset.taxCategory;
        state.transactionSearch = "";
        state.transactionType = category === "all" ? "all" : "expense";
        state.transactionCategory = category;
        state.deductibleOnly = category !== "all";
        activeView = "transactions";
        render();
        return;
      }
      if (event.target.closest("[data-open-deductible-expense]")) {
        openDeductibleExpense();
        return;
      }
      const printButton = event.target.closest("[data-print-invoice]");
      if (printButton) {
        printInvoice(printButton.dataset.printInvoice);
        return;
      }
      const recurringToggle = event.target.closest("[data-toggle-recurring]");
      if (recurringToggle) {
        toggleRecurringTransaction(recurringToggle.dataset.toggleRecurring);
        return;
      }
      if (event.target.closest("[data-process-recurring]")) {
        processDueRecurring();
        return;
      }
      const goalContributionButton = event.target.closest("[data-add-contribution]");
      if (goalContributionButton) {
        openContribution("goal", goalContributionButton.dataset.addContribution);
        return;
      }
      if (event.target.closest("[data-add-tax-contribution]")) {
        openContribution("tax");
        return;
      }
      const removeReserveButton = event.target.closest("[data-delete-reserve-contribution]");
      if (removeReserveButton) {
        deleteTaxReserveContribution(removeReserveButton.dataset.deleteReserveContribution);
        return;
      }
      if (event.target.closest("[data-dismiss-onboarding]")) {
        dismissOnboarding();
        return;
      }
      const addRecordButton = event.target.closest("[data-add-record]");
      if (addRecordButton) {
        openRecordDialog(addRecordButton.dataset.addRecord);
        return;
      }
      const editRecordButton = event.target.closest("[data-edit-record]");
      if (editRecordButton) {
        openRecordDialog(editRecordButton.dataset.editRecord, editRecordButton.dataset.id);
        return;
      }
      const deleteRecordButton = event.target.closest("[data-delete-record]");
      if (deleteRecordButton) {
        deleteRecord(deleteRecordButton.dataset.deleteRecord, deleteRecordButton.dataset.id);
        return;
      }
      const editButton = event.target.closest("[data-edit]");
      if (editButton) {
        openEdit(editButton.dataset.edit);
        return;
      }
      const deleteButton = event.target.closest("[data-delete]");
      if (deleteButton) {
        deleteTransaction(deleteButton.dataset.delete);
        return;
      }
      const viewButton = event.target.closest("[data-view]");
      if (viewButton) {
        if (activeView !== viewButton.dataset.view) state.collectionSearch = "";
        activeView = viewButton.dataset.view;
        render();
      }
    });
    page.addEventListener("change", (event) => {
      const statusSelect = event.target.closest("[data-record-status]");
      if (statusSelect) updateRecordStatus(statusSelect.dataset.recordStatus, statusSelect.dataset.id, statusSelect.value);
      const checklistInput = event.target.closest("[data-tax-checklist]");
      if (checklistInput) updateTaxChecklist(checklistInput.dataset.taxChecklist, checklistInput.checked);
    });
    document.addEventListener("click", (event) => {
      if (event.target.closest("[data-open-modal]")) openModal();
      if (event.target.closest("[data-close-modal]")) dialog.close();
      if (event.target.closest("[data-close-record]")) recordDialog.close();
      if (event.target.closest("[data-close-contribution]")) $("#contribution-dialog").close();
      const receiptButton = event.target.closest("[data-open-receipt]");
      if (receiptButton) openReceipt(receiptButton.dataset.openReceipt);
      const removeReceiptButton = event.target.closest("[data-remove-receipt]");
      if (removeReceiptButton) removeReceipt(removeReceiptButton.dataset.removeReceipt);
    });
    $("#menu-button").addEventListener("click", () => {
      const isOpen = $("#sidebar").classList.toggle("is-open");
      $("#sidebar-scrim").classList.toggle("is-visible", isOpen);
      $("#menu-button").setAttribute("aria-expanded", String(isOpen));
    });
    $("#sidebar-scrim").addEventListener("click", closeMobileNav);
    $("#theme-toggle").addEventListener("click", toggleTheme);
    $("#auth-theme-toggle").addEventListener("click", toggleAuthTheme);
    $("#legal-theme-toggle").addEventListener("click", toggleAuthTheme);
    form.addEventListener("submit", handleTransactionSubmit);
    $$('input[name="type"]').forEach((input) => input.addEventListener("change", updateTypeFields));
    $("#auth-form").addEventListener("submit", handleAuthSubmit);
    $("#auth-brand").addEventListener("click", (event) => {
      event.preventDefault();
      setAuthMode("signin");
    });
    $("#auth-screen").addEventListener("click", (event) => {
      const modeButton = event.target.closest("[data-auth-mode]");
      if (modeButton) {
        setAuthMode(modeButton.dataset.authMode);
        if (modeButton.dataset.authMode === "signup") $("#auth-name").focus();
        else $("#auth-email").focus();
      }
      const legalLink = event.target.closest("[data-legal]");
      if (legalLink) {
        event.preventDefault();
        showLegal(legalLink.dataset.legal);
      }
      const oauthButton = event.target.closest("[data-oauth]");
      if (oauthButton) startOAuth(oauthButton.dataset.oauth);
    });
    $("#forgot-password").addEventListener("click", () => {
      setAuthMode("recovery");
      $("#auth-email").focus();
    });
    $("#password-toggle").addEventListener("click", () => {
      const password = $("#auth-password");
      const visible = password.type === "password";
      password.type = visible ? "text" : "password";
      $("#password-toggle").textContent = visible ? "Hide" : "Show";
      $("#password-toggle").setAttribute("aria-label", visible ? "Hide password" : "Show password");
    });
    $("#sign-out-button").addEventListener("click", async () => {
      if (!supabase) return;
      const button = $("#sign-out-button");
      button.disabled = true;
      try {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
      } catch (error) {
        showToast(`Could not sign out: ${error.message}`, true);
      } finally {
        button.disabled = false;
      }
    });
    $("#retry-auth").addEventListener("click", () => {
      if (currentUser) activateUser(currentUser);
      else if (supabase) supabase.auth.getSession().then(({ data, error }) => {
        if (error) setAuthMessage(error.message, "error");
        else handleAuthState("INITIAL_SESSION", data.session);
      }).catch((error) => setAuthMessage(error.message, "error"));
    });
    $("#auth-signout").addEventListener("click", async () => {
      if (!supabase) return;
      try {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
      } catch (error) {
        setAuthMessage(`Could not sign out: ${error.message}`, "error");
      }
    });
    $("#legal-close").addEventListener("click", () => $("#legal-dialog").close());
    recordForm.addEventListener("submit", saveRecord);
    $("#contribution-form").addEventListener("submit", saveContribution);
    recordDialog.addEventListener("click", (event) => {
      if (event.target === recordDialog) recordDialog.close();
    });
    $("#contribution-dialog").addEventListener("click", (event) => {
      if (event.target === $("#contribution-dialog")) $("#contribution-dialog").close();
    });
    $("#legal-dialog").addEventListener("click", (event) => {
      if (event.target === $("#legal-dialog")) $("#legal-dialog").close();
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    window.addEventListener("resize", () => {
      if (activeView === "overview") drawChart();
    });
    setAuthMode("signin");
    showAuthScreen();
    if (!supabase) {
      $("#auth-config-note").hidden = false;
      $$("#auth-form input, #auth-submit, [data-oauth]").forEach((control) => { control.disabled = true; });
      const configMessage = hasServiceKey
        ? "A Supabase service-role/secret key must never be exposed in a browser. Replace it with the publishable or anon key."
        : "Secure sign-in is ready to connect. Add your Supabase project URL and publishable key, then apply the database setup in README.";
      setAuthMessage(configMessage, "error");
      return;
    }

    supabase.auth.onAuthStateChange((event, session) => {
      window.setTimeout(() => { void handleAuthState(event, session); }, 0);
    });
    supabase.auth.getSession().then(({ error }) => {
      if (error) {
        console.error("Could not check the current sign-in session.", error);
        setAuthMessage(`Could not check your sign-in: ${error.message}`, "error");
      }
    }).catch((error) => setAuthMessage(`Could not check your sign-in: ${error.message}`, "error"));
  }

  init();
})();
