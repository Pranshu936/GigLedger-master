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
    clients: [],
    projects: [],
    invoices: [],
    goals: [],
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
    ]
  };
  const RECORD_TITLES = { clients: "client", projects: "project", invoices: "invoice", goals: "savings goal" };
  const RECORD_TABLES = { clients: "clients", projects: "projects", invoices: "invoices", goals: "goals" };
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
      is_demo: Boolean(item.is_demo)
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
    const invoices = [...state.invoices].filter((invoice) => !["paid", "cancelled"].includes(invoice.status))
      .sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 2);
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
          ${invoices.length ? invoices.map((invoice) => `<div class="invoice-summary"><span><i class="mini-status"></i>&nbsp; ${escapeHtml(invoice.invoice_number)} · ${escapeHtml(invoice.client_name)}</span><strong>${money(Number(invoice.amount))}</strong></div>`).join("") : `<div class="empty-state">No unpaid invoices. Add one to keep track of what's due.</div>`}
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
          <div class="toolbar-right"><button class="button button-quiet button-small" id="export-csv">↓ Export CSV</button></div>
        </div>
        <div class="table-wrap"><table class="data-table"><thead><tr><th>TRANSACTION</th><th>DATE</th><th>CATEGORY</th><th>TYPE</th><th>AMOUNT</th><th></th></tr></thead><tbody id="transaction-rows"></tbody></table></div>
        <div class="table-footer"><span id="transaction-summary"></span><span>Private to your account</span></div>
      </section>`;
  }

  function collectionView(key) {
    const items = state[key];
    const titles = { clients: "Clients", projects: "Projects", invoices: "Invoices", goals: "Savings goals" };
    const subtitles = {
      clients: "Keep client details and relationships in one place.",
      projects: "Track scope, budgets, progress, and due dates.",
      invoices: "Track what you've billed and what's still due.",
      goals: "Give your savings plans a little momentum."
    };
    const actions = `<button class="button button-primary" data-add-record="${key}">＋ Add ${RECORD_TITLES[key]}</button>`;
    let stats;
    if (key === "invoices") {
      stats = [
        ["Paid", money(items.filter((item) => item.status === "paid").reduce((sum, item) => sum + Number(item.amount), 0))],
        ["Awaiting payment", money(items.filter((item) => ["sent", "overdue"].includes(item.status)).reduce((sum, item) => sum + Number(item.amount), 0))],
        ["Overdue", String(items.filter((item) => item.status === "overdue").length)]
      ];
    } else if (key === "clients") {
      stats = [["Clients", String(items.length)], ["Projects", String(state.projects.length)], ["Invoices", String(state.invoices.length)]];
    } else if (key === "projects") {
      stats = [
        ["In progress", String(items.filter((item) => item.status === "in_progress").length)],
        ["Planned", String(items.filter((item) => item.status === "planned").length)],
        ["Active budget", money(items.filter((item) => item.status !== "completed").reduce((sum, item) => sum + Number(item.budget), 0))]
      ];
    } else {
      stats = [
        ["Saved so far", money(items.reduce((sum, item) => sum + Number(item.current_amount), 0))],
        ["Active goals", String(items.length)],
        ["Target total", money(items.reduce((sum, item) => sum + Number(item.target_amount), 0))]
      ];
    }

    const cards = items.map((item) => {
      const demoBadge = item.is_demo ? `<span class="demo-badge">Demo</span>` : "";
      const controls = `<div class="record-actions"><button class="row-action" data-edit-record="${key}" data-id="${escapeHtml(item.id)}">Edit</button><button class="row-action delete" data-delete-record="${key}" data-id="${escapeHtml(item.id)}">Delete</button></div>`;
      if (key === "invoices") {
        return `<article class="collection-card"><div class="collection-top">${recordStatusControl(key, item)}${demoBadge}</div><h3>${escapeHtml(item.invoice_number)} · ${escapeHtml(item.client_name)}</h3><p>${escapeHtml(item.description)}</p><p>Due ${shortDate(item.due_date)}</p><p class="collection-amount">${money(Number(item.amount))}</p>${controls}</article>`;
      }
      if (key === "clients") {
        const projectCount = state.projects.filter((project) => project.client_name === item.company || project.client_name === item.name).length;
        const details = [item.company, item.email, item.phone, `${projectCount} ${projectCount === 1 ? "project" : "projects"}`].filter(Boolean);
        return `<article class="collection-card"><div class="collection-top"><span class="table-icon">${escapeHtml(initials(item.name))}</span>${demoBadge}</div><h3>${escapeHtml(item.name)}</h3><p>${details.map(escapeHtml).join(" · ") || "No contact details yet"}</p>${item.notes ? `<p class="record-note">${escapeHtml(item.notes)}</p>` : ""}${controls}</article>`;
      }
      if (key === "projects") {
        return `<article class="collection-card"><div class="collection-top">${recordStatusControl(key, item)}${demoBadge}</div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.client_name || "Independent project")}${item.due_date ? ` · Due ${shortDate(item.due_date)}` : ""}</p>${item.description ? `<p class="record-note">${escapeHtml(item.description)}</p>` : ""}<div class="progress-track record-progress"><div class="progress-bar" style="width:${Number(item.progress)}%"></div></div><div class="goal-foot"><span>${money(Number(item.budget))} budget</span><span>${Number(item.progress)}%</span></div>${controls}</article>`;
      }
      const percent = Math.min(100, Math.round(Number(item.current_amount) / Number(item.target_amount) * 100));
      return `<article class="collection-card"><div class="collection-top"><span class="table-icon">◎</span>${demoBadge}</div><h3>${escapeHtml(item.name)}</h3><p>${escapeHtml(item.description || "A goal worth working toward")}</p><div class="progress-track record-progress"><div class="progress-bar" style="width:${percent}%"></div></div><div class="goal-foot"><span>${money(Number(item.current_amount))} saved</span><span>${percent}%</span></div><p>${money(Number(item.target_amount))} target${item.target_date ? ` · ${shortDate(item.target_date)}` : ""}</p>${controls}</article>`;
    }).join("");
    const emptyMessage = `No ${key === "goals" ? "savings goals" : key} yet. Add one to get started.`;
    return `${appHeader(titles[key], subtitles[key], actions)}
      <div class="stat-strip">${stats.map(([label, value]) => `<div class="stat-box"><span>${label}</span><strong>${value}</strong></div>`).join("")}</div>
      ${cards ? `<div class="collection-grid">${cards}</div>` : `<section class="panel"><div class="empty-state">${emptyMessage}</div></section>`}`;
  }

  function recordStatusControl(type, item) {
    const options = type === "invoices"
      ? [["draft", "Draft"], ["sent", "Sent"], ["paid", "Paid"], ["overdue", "Overdue"], ["cancelled", "Cancelled"]]
      : [["planned", "Planned"], ["in_progress", "In progress"], ["completed", "Completed"]];
    return `<select class="control status-select" aria-label="Update ${escapeHtml(type === "invoices" ? "invoice" : "project")} status" data-record-status="${type}" data-id="${escapeHtml(item.id)}">${options.map(([value, label]) => `<option value="${value}" ${item.status === value ? "selected" : ""}>${label}</option>`).join("")}</select>`;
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
          <div class="setting-inline"><div><strong>Appearance</strong><small>Choose a light or dark workspace.</small></div><button class="button button-quiet button-small" id="settings-theme-toggle">${state.theme === "dark" ? "Use light" : "Use dark"}</button></div>
        </section>
        <section class="settings-card"><h2>About this estimate</h2><p>The tax planner is a simplified planning tool. It does not account for every tax rule, deduction, or jurisdiction.</p><div class="setting-inline"><div><strong>Take the estimate as a guide</strong><small>Talk to a tax professional for advice tailored to you.</small></div><span class="metric-icon gold">i</span></div></section>
        ${showcaseCard}
      </div>`;
  }

  function render() {
    $$(".nav-item").forEach((button) => button.classList.toggle("is-active", button.dataset.view === activeView));
    $("#breadcrumb-current").textContent = ({
      overview: "Overview", transactions: "Transactions", invoices: "Invoices", clients: "Clients",
      projects: "Projects", goals: "Savings goals", taxes: "Tax planner", settings: "Settings"
    })[activeView] || "Overview";
    if (activeView === "overview") page.innerHTML = overviewView();
    else if (activeView === "transactions") page.innerHTML = transactionView();
    else if (["invoices", "clients", "projects", "goals"].includes(activeView)) page.innerHTML = collectionView(activeView);
    else if (activeView === "taxes") page.innerHTML = taxesView();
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
      <td><div class="table-description"><span class="table-icon ${item.type === "expense" ? "expense" : ""}">${item.type === "income" ? "↗" : "↘"}</span><span><strong>${escapeHtml(item.description)}${item.is_demo ? ` <span class="demo-badge">Demo</span>` : ""}</strong><small>${item.deductible ? "Tax deductible" : "—"}</small></span></div></td>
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
    $("#settings-theme-toggle")?.addEventListener("click", toggleTheme);
    $("#overview-period")?.addEventListener("change", (event) => {
      state.overviewPeriod = event.currentTarget.value;
      render();
    });
    $("#tax-year")?.addEventListener("change", (event) => {
      state.taxYear = Number(event.currentTarget.value);
      render();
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
    form.elements.description.value = item.description;
    form.elements.amount.value = item.amount;
    form.elements.date.value = item.date;
    form.elements.type.value = item.type;
    form.elements.category.value = item.category;
    form.elements.deductible.checked = Boolean(item.deductible);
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
    } else {
      const maxLength = field.maxLength ? ` maxlength="${field.maxLength}"` : "";
      const min = field.min !== undefined ? ` min="${field.min}"` : "";
      const max = field.max !== undefined ? ` max="${field.max}"` : "";
      const step = field.step ? ` step="${field.step}"` : "";
      control = `<input class="form-control" id="${id}" name="${field.key}" type="${field.type}" value="${escapeHtml(value ?? "")}"${maxLength}${min}${max}${step}${required}>`;
    }
    return `<div class="record-field"><label class="field-label" for="${id}">${escapeHtml(field.label)}</label>${control}</div>`;
  }

  function openRecordDialog(type, id = null) {
    if (!RECORD_FIELDS[type]) return;
    const items = state[type];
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
      const value = String(values.get(field.key) ?? "").trim();
      record[field.key] = field.type === "number"
        ? Number(value)
        : field.type === "date" ? (value || null) : value;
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
        : request.insert({ ...record, user_id: currentUser.id, is_demo: false });
      const { data, error } = await request.select("*").single();
      if (error) throw error;
      state[type] = id
        ? state[type].map((item) => item.id === id ? data : item)
        : [data, ...state[type]];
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
    const item = state[type].find((record) => record.id === id);
    if (!item || !window.confirm(`Delete "${item.name || item.title || item.invoice_number}"? This cannot be undone.`)) return;
    try {
      const { error } = await supabase.from(RECORD_TABLES[type]).delete()
        .eq("user_id", currentUser.id).eq("id", id);
      if (error) throw error;
      state[type] = state[type].filter((record) => record.id !== id);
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

  async function reloadWorkspaceRecords() {
    const [transactionResult, clientsResult, projectsResult, invoicesResult, goalsResult] = await Promise.all([
      supabase.from("transactions").select("id,description,amount,type,category,date,deductible,is_demo").eq("user_id", currentUser.id).order("date", { ascending: false }),
      supabase.from("clients").select("*").eq("user_id", currentUser.id).order("created_at", { ascending: false }),
      supabase.from("projects").select("*").eq("user_id", currentUser.id).order("created_at", { ascending: false }),
      supabase.from("invoices").select("*").eq("user_id", currentUser.id).order("due_date", { ascending: true }),
      supabase.from("goals").select("*").eq("user_id", currentUser.id).order("created_at", { ascending: false })
    ]);
    const failed = [transactionResult, clientsResult, projectsResult, invoicesResult, goalsResult].find((result) => result.error);
    if (failed) throw failed.error;
    state.transactions = transactionResult.data.map(normalizeTransaction);
    state.clients = clientsResult.data;
    state.projects = projectsResult.data;
    state.invoices = invoicesResult.data;
    state.goals = goalsResult.data;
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
    if (!transaction.description || !Number.isFinite(transaction.amount) || transaction.amount <= 0) {
      showToast("Add a description and a valid amount to continue.", true);
      return;
    }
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
          .select("id,description,amount,type,category,date,deductible,is_demo")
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
          .select("id,description,amount,type,category,date,deductible,is_demo")
          .single();
      }
      if (result.error) throw result.error;
      const saved = normalizeTransaction(result.data);
      state.transactions = editingId
        ? state.transactions.map((item) => item.id === editingId ? saved : item)
        : [saved, ...state.transactions];
      dialog.close();
      activeView = "transactions";
      render();
      showToast(editingId ? "Transaction updated." : "Transaction saved.");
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
      render();
      showToast("Transaction deleted.");
    } catch (error) {
      showToast(`Could not delete this transaction: ${error.message}`, true);
      return;
    }
  }

  function exportCsv() {
    const header = ["Description", "Type", "Category", "Date", "Amount", "Tax deductible", "Demo data"];
    const lines = state.transactions.map((item) => [
      item.description, item.type, item.category, item.date, Number(item.amount).toFixed(2), item.deductible ? "Yes" : "No", item.is_demo ? "Yes" : "No"
    ]);
    downloadCsv(`gigledger-transactions-${dateOffset(0)}.csv`, [header, ...lines], "Your CSV export is ready.");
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
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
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
        .select("id,full_name,currency,tax_rate,terms_accepted_at")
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
        .select("id,full_name,currency,tax_rate")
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
      const [profileResult, transactionResult, clientsResult, projectsResult, invoicesResult, goalsResult] = await Promise.all([
        supabase.from("profiles").select("id,full_name,currency,tax_rate,terms_accepted_at").eq("id", user.id).single(),
        supabase.from("transactions").select("id,description,amount,type,category,date,deductible,is_demo").eq("user_id", user.id).order("date", { ascending: false }).order("created_at", { ascending: false }),
        supabase.from("clients").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
        supabase.from("projects").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
        supabase.from("invoices").select("*").eq("user_id", user.id).order("due_date", { ascending: true }),
        supabase.from("goals").select("*").eq("user_id", user.id).order("created_at", { ascending: false })
      ]);
      if (currentUser?.id !== user.id) return;
      if (profileResult.error) throw new Error(`Could not load your account profile: ${profileResult.error.message}`);
      const recordsError = [transactionResult, clientsResult, projectsResult, invoicesResult, goalsResult].find((result) => result.error);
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
          .select("id,full_name,currency,tax_rate,terms_accepted_at")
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
        clients: clientsResult.data,
        projects: projectsResult.data,
        invoices: invoicesResult.data,
        goals: goalsResult.data,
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
      ? "<p>Use GigLedger only for lawful purposes and keep your sign-in details secure. Financial figures are for personal planning and are not tax, legal, or accounting advice. You are responsible for the accuracy of entries and for consulting a qualified professional where needed.</p><p>Account access is provided through Supabase authentication. You may stop using the service and request account deletion through the project administrator.</p>"
      : "<p>GigLedger stores your account profile and finance records in the configured Supabase project. Row-level security policies restrict records to their owner. Authentication is handled by Supabase; email and password credentials are not stored by this static website.</p><p>Do not enter payment card, bank login, or other highly sensitive credentials. The app does not connect to banks. You may export your transaction list as a CSV from the Transactions page.</p>";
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
        activeView = viewButton.dataset.view;
        render();
      }
    });
    page.addEventListener("change", (event) => {
      const statusSelect = event.target.closest("[data-record-status]");
      if (statusSelect) updateRecordStatus(statusSelect.dataset.recordStatus, statusSelect.dataset.id, statusSelect.value);
    });
    document.addEventListener("click", (event) => {
      if (event.target.closest("[data-open-modal]")) openModal();
      if (event.target.closest("[data-close-modal]")) dialog.close();
      if (event.target.closest("[data-close-record]")) recordDialog.close();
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
    recordDialog.addEventListener("click", (event) => {
      if (event.target === recordDialog) recordDialog.close();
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
