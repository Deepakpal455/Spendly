import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyB5K1mUeSJgFTMlWEx-xhEWhWQjab7Q-N4",
  authDomain: "spendly-c1b96.firebaseapp.com",
  projectId: "spendly-c1b96",
  storageBucket: "spendly-c1b96.firebasestorage.app",
  messagingSenderId: "60627311078",
  appId: "1:60627311078:web:a62eb190a796775882de27"
};

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);


function getStorageKey(key) {
  const user = auth.currentUser;

  if (!user) return null;

  return `${key}_${user.uid}`;
}

const STORAGE_KEY = "spendly_transactions";
const BUDGET_STORAGE_KEY = "spendly_monthly_budget";
const DEFAULT_MONTHLY_BUDGET = 25000;

function loadMonthlyBudget() {
  try {
    const userKey = getStorageKey(BUDGET_STORAGE_KEY);
if (!userKey) return DEFAULT_MONTHLY_BUDGET;

const savedBudget = Number(localStorage.getItem(userKey));
    return Number.isFinite(savedBudget) && savedBudget > 0
      ? savedBudget
      : DEFAULT_MONTHLY_BUDGET;
  } catch (error) {
    console.error("Could not load the saved budget:", error);
    return DEFAULT_MONTHLY_BUDGET;
  }
}

let monthlyBudget = loadMonthlyBudget();

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2
});

const categoryColors = {
  Food: "#f0a45d",
  Shopping: "#8d83df",
  Travel: "#56b5a4",
  Bills: "#e47f8b",
  Education: "#679cda",
  Entertainment: "#bd8bd4",
  Salary: "#45b58a",
  Other: "#9a9aab"
};

const form = document.getElementById("transaction-form");
const titleInput = document.getElementById("transaction-title");
const typeInput = document.getElementById("transaction-type");
const amountInput = document.getElementById("transaction-amount");
const categoryInput = document.getElementById("transaction-category");
const dateInput = document.getElementById("transaction-date");
const transactionList = document.getElementById("transaction-list");
const chartPeriod = document.getElementById("chart-period");

// Stage 7: add a budget editor without requiring extra HTML markup.
const budgetPanel = document.querySelector(".budget-page-panel");
const budgetEditor = document.createElement("form");
budgetEditor.className = "budget-editor";
budgetEditor.id = "budget-editor";
budgetEditor.innerHTML = `
  <div class="budget-editor-copy">
    <label for="monthly-budget-input">Set your monthly spending limit</label>
    <p>Choose an amount that works for your monthly plan.</p>
  </div>
  <div class="budget-editor-controls">
    <div class="budget-input-wrap">
      <span aria-hidden="true">₹</span>
      <input
        id="monthly-budget-input"
        type="number"
        min="0.01"
        step="0.01"
        inputmode="decimal"
        required
        aria-label="Monthly budget amount in rupees"
      >
    </div>
    <button class="primary-button budget-save-button" type="submit">
      Save Budget
    </button>
  </div>
  <p class="budget-form-message" id="budget-form-message" role="status" aria-live="polite"></p>
`;
budgetPanel.insertBefore(budgetEditor, budgetPanel.querySelector(".budget-numbers"));

const budgetInput = document.getElementById("monthly-budget-input");
const budgetFormMessage = document.getElementById("budget-form-message");
budgetInput.value = String(monthlyBudget);

budgetEditor.addEventListener("submit", (event) => {
  event.preventDefault();

  const newBudget = Number(budgetInput.value);

  if (!Number.isFinite(newBudget) || newBudget <= 0) {
    budgetFormMessage.textContent = "Please enter a budget greater than zero.";
    budgetFormMessage.classList.add("is-error");
    return;
  }

  monthlyBudget = newBudget;

  try {
    const userKey = getStorageKey(BUDGET_STORAGE_KEY);
if (!userKey) throw new Error("No authenticated user");

localStorage.setItem(userKey, String(monthlyBudget));
    budgetFormMessage.textContent = "Your monthly budget has been saved.";
    budgetFormMessage.classList.remove("is-error");
  } catch (error) {
    console.error("Could not save the monthly budget:", error);
    budgetFormMessage.textContent = "Budget updated for this session, but could not be saved in this browser.";
    budgetFormMessage.classList.add("is-error");
  }

  updateBudget();
});

// Stage 4.2 filter elements
const searchInput = document.getElementById("search-transactions");
const filterType = document.getElementById("filter-type");
const filterCategory = document.getElementById("filter-category");
const filterFrom = document.getElementById("filter-from");
const filterTo = document.getElementById("filter-to");
const clearFiltersButton = document.getElementById("clear-filters");

let transactions = loadTransactions();

let nextId = transactions.reduce((highest, transaction) => {
  return Math.max(highest, Number(transaction.id) || 0);
}, 0) + 1;

// ---------- GENERAL HELPERS ----------

function formatCurrency(amount) {
  return currencyFormatter.format(Number(amount) || 0);
}

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDate(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  const date = new Date(year, month - 1, day);

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function getMonthKey(dateString) {
  return dateString.slice(0, 7);
}

function showFormMessage(message, isError = false) {
  const messageElement = document.getElementById("form-message");
  messageElement.textContent = message;
  messageElement.style.color = isError ? "#d36b73" : "#20a779";
}

// ---------- LOCAL STORAGE ----------

function loadTransactions() {
  try {
    const userKey = getStorageKey(STORAGE_KEY);
if (!userKey) return [];

const savedData = localStorage.getItem(userKey);

    if (!savedData) return [];

    const parsedData = JSON.parse(savedData);

    if (!Array.isArray(parsedData)) return [];

    return parsedData.filter((item) => {
      return (
        item &&
        item.id !== undefined &&
        typeof item.title === "string" &&
        typeof item.category === "string" &&
        Number.isFinite(Number(item.amount)) &&
        Number(item.amount) > 0 &&
        (item.type === "income" || item.type === "expense") &&
        typeof item.date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(item.date)
      );
    }).map((item) => ({
      ...item,
      amount: Number(item.amount)
    }));
  } catch (error) {
    console.error("Could not load saved transactions:", error);
    return [];
  }
}

function saveTransactions() {
  try {
   const userKey = getStorageKey(STORAGE_KEY);
if (!userKey) return false;

localStorage.setItem(userKey, JSON.stringify(transactions));
    return true;
  } catch (error) {
    console.error("Could not save transactions:", error);
    return false;
  }
}

// ---------- DASHBOARD TOTALS ----------

function calculateTotals() {
  let income = 0;
  let expenses = 0;

  transactions.forEach((transaction) => {
    if (transaction.type === "income") {
      income += transaction.amount;
    } else {
      expenses += transaction.amount;
    }
  });

  const balance = income - expenses;

  document.getElementById("total-balance").textContent =
    formatCurrency(balance);

  document.getElementById("total-income").textContent =
    formatCurrency(income);

  document.getElementById("total-expenses").textContent =
    formatCurrency(expenses);

  document.getElementById("total-savings").textContent =
    formatCurrency(balance);
}

// ---------- MONTHLY BUDGET ----------

function getMonthlyExpenses() {
  const currentMonth = getLocalDateString().slice(0, 7);

  return transactions
    .filter((transaction) => {
      return (
        transaction.type === "expense" &&
        getMonthKey(transaction.date) === currentMonth
      );
    })
    .reduce((total, transaction) => total + transaction.amount, 0);
}

function updateBudget() {
  if (budgetInput && document.activeElement !== budgetInput) {
    budgetInput.value = String(monthlyBudget);
  }
  const spent = getMonthlyExpenses();
  const percentage = (spent / monthlyBudget) * 100;
  const remaining = monthlyBudget - spent;

  document.getElementById("budget-spent").textContent =
    formatCurrency(spent);

  document.getElementById("budget-limit-text").textContent =
    formatCurrency(monthlyBudget);

  document.getElementById("budget-percentage").textContent =
    `${Math.round(percentage)}% used`;

  document.getElementById("budget-remaining").textContent =
    remaining >= 0
      ? `${formatCurrency(remaining)} remaining`
      : `${formatCurrency(Math.abs(remaining))} over budget`;

  const progress = document.getElementById("budget-progress");

  progress.style.width = `${Math.min(percentage, 100)}%`;
  progress.classList.toggle("over-budget", percentage > 100);

  const tip = document.getElementById("budget-tip");

  if (percentage > 100) {
    tip.textContent =
      "You've gone over your monthly budget. Review your spending to plan ahead.";
  } else if (percentage >= 80) {
    tip.textContent =
      "You're getting close to your budget limit. Keep an eye on your spending.";
  } else {
    tip.textContent =
      "You're within your monthly budget. Keep it up!";
  }
}

// ---------- MONTHLY EXPENSE CHART ----------

function getLastMonths(numberOfMonths) {
  const months = [];
  const now = new Date();

  for (let offset = numberOfMonths - 1; offset >= 0; offset--) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);

    months.push({
      key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
      label: date.toLocaleDateString("en-IN", { month: "short" }),
      year: date.getFullYear(),
      isCurrent: offset === 0,
      amount: 0
    });
  }

  return months;
}

function updateExpenseChart() {
  const numberOfMonths = Number(chartPeriod.value) || 7;
  const months = getLastMonths(numberOfMonths);
  const monthlyTotals = {};

  months.forEach((month) => {
    monthlyTotals[month.key] = 0;
  });

  transactions.forEach((transaction) => {
    if (transaction.type !== "expense") return;

    const monthKey = getMonthKey(transaction.date);

    if (Object.prototype.hasOwnProperty.call(monthlyTotals, monthKey)) {
      monthlyTotals[monthKey] += transaction.amount;
    }
  });

  months.forEach((month) => {
    month.amount = monthlyTotals[month.key];
  });

  const total = months.reduce((sum, month) => sum + month.amount, 0);

  document.getElementById("chart-total").textContent =
    formatCurrency(total);

  const chart = document.getElementById("expense-chart");
  chart.replaceChildren();

  const maximum = Math.max(...months.map((month) => month.amount), 0);
  const chartMaximum = maximum === 0 ? 1 : maximum;

  months.forEach((month) => {
    const column = document.createElement("div");
    column.className = "chart-column";

    const barSpace = document.createElement("div");
    barSpace.className = "bar-space";

    const bar = document.createElement("div");
    bar.className = "chart-bar";

    if (month.isCurrent) {
      bar.classList.add("current-month");
    }

    if (month.amount === 0) {
      bar.classList.add("zero-bar");
    } else {
      bar.style.height = `${(month.amount / chartMaximum) * 100}%`;
    }

    bar.dataset.value = formatCurrency(month.amount);
    bar.title = `${month.label} ${month.year}: ${formatCurrency(month.amount)}`;

    const label = document.createElement("span");
    label.className = "chart-month";
    label.textContent = month.label;

    if (month.key.endsWith("-01")) {
      label.textContent = `${month.label} '${String(month.year).slice(-2)}`;
    }

    barSpace.appendChild(bar);
    column.append(barSpace, label);
    chart.appendChild(column);
  });
}

// ---------- CATEGORY BREAKDOWN ----------

function updateCategoryBreakdown() {
  const categoryTotals = {};

  transactions.forEach((transaction) => {
    if (transaction.type !== "expense") return;

    const category = transaction.category;
    categoryTotals[category] =
      (categoryTotals[category] || 0) + transaction.amount;
  });

  const totalExpenses = Object.values(categoryTotals)
    .reduce((sum, amount) => sum + amount, 0);

  document.getElementById("category-total").textContent =
    formatCurrency(totalExpenses);

  const container = document.getElementById("category-breakdown");
  container.replaceChildren();

  const sortedCategories = Object.entries(categoryTotals)
    .sort((a, b) => b[1] - a[1]);

  if (sortedCategories.length === 0) {
    const message = document.createElement("p");
    message.className = "empty-message";
    message.textContent = "Add expenses to see your category breakdown.";
    container.appendChild(message);
    return;
  }

  sortedCategories.forEach(([category, amount]) => {
    const percentage = totalExpenses > 0
      ? (amount / totalExpenses) * 100
      : 0;

    const item = document.createElement("div");
    item.className = "category-item";

    const top = document.createElement("div");
    top.className = "category-item-top";

    const name = document.createElement("span");
    name.className = "category-name";
    name.textContent = `${category} · ${percentage.toFixed(1)}%`;

    const value = document.createElement("span");
    value.className = "category-amount";
    value.textContent = formatCurrency(amount);

    const track = document.createElement("div");
    track.className = "category-track";

    const fill = document.createElement("div");
    fill.className = "category-fill";
    fill.style.width = `${percentage}%`;
    fill.style.backgroundColor =
      categoryColors[category] || categoryColors.Other;

    top.append(name, value);
    track.appendChild(fill);
    item.append(top, track);
    container.appendChild(item);
  });
}

// ---------- STAGE 4.2: FILTER TRANSACTIONS ----------

function getFilteredTransactions() {
  const searchTerm = searchInput.value.trim().toLowerCase();
  const selectedType = filterType.value;
  const selectedCategory = filterCategory.value;
  const fromDate = filterFrom.value;
  const toDate = filterTo.value;

  return transactions.filter((transaction) => {
    const matchesTitle =
      transaction.title.toLowerCase().includes(searchTerm);

    const matchesType =
      selectedType === "all" || transaction.type === selectedType;

    const matchesCategory =
      selectedCategory === "all" ||
      transaction.category === selectedCategory;

    // ISO date strings (YYYY-MM-DD) can be compared directly.
    const matchesFromDate =
      !fromDate || transaction.date >= fromDate;

    const matchesToDate =
      !toDate || transaction.date <= toDate;

    return (
      matchesTitle &&
      matchesType &&
      matchesCategory &&
      matchesFromDate &&
      matchesToDate
    );
  });
}

function clearFilters() {
  searchInput.value = "";
  filterType.value = "all";
  filterCategory.value = "all";
  filterFrom.value = "";
  filterTo.value = "";

  displayTransactions();
}

// ---------- TRANSACTION TABLE ----------

function displayTransactions() {
  transactionList.replaceChildren();

  const filteredTransactions = getFilteredTransactions();

  const sortedTransactions = [...filteredTransactions].sort((a, b) => {
    if (a.date !== b.date) {
      return b.date.localeCompare(a.date);
    }

    return Number(b.id) - Number(a.id);
  });

  const countElement = document.getElementById("transaction-count");
  countElement.textContent =
    `Showing ${filteredTransactions.length} of ${transactions.length} transactions`;

  if (sortedTransactions.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.colSpan = 6;
    cell.className = "empty-table";

    cell.textContent = transactions.length === 0
      ? "No transactions yet. Add one above to get started."
      : "No matching transactions. Try changing or clearing your filters.";

    row.appendChild(cell);
    transactionList.appendChild(row);
    return;
  }

  sortedTransactions.forEach((transaction) => {
    const row = document.createElement("tr");

    const titleCell = document.createElement("td");
    const title = document.createElement("span");
    title.className = "transaction-title";
    title.textContent = transaction.title;
    titleCell.appendChild(title);

    const categoryCell = document.createElement("td");
    const category = document.createElement("span");
    category.className = "category-pill";
    category.textContent = transaction.category;
    categoryCell.appendChild(category);

    const dateCell = document.createElement("td");
    dateCell.textContent = formatDate(transaction.date);

    const amountCell = document.createElement("td");
    amountCell.className = transaction.type === "income"
      ? "amount-income"
      : "amount-expense";

    const sign = transaction.type === "income" ? "+" : "−";
    amountCell.textContent =
      `${sign}${formatCurrency(transaction.amount)}`;

    const typeCell = document.createElement("td");
    const type = document.createElement("span");
    type.className = `type-pill type-${transaction.type}`;
    type.textContent =
      transaction.type.charAt(0).toUpperCase() +
      transaction.type.slice(1);
    typeCell.appendChild(type);

    const actionCell = document.createElement("td");
    const actionButtons = document.createElement("div");
    actionButtons.className = "transaction-actions";

    const editButton = document.createElement("button");
    editButton.className = "edit-button";
    editButton.type = "button";
    editButton.textContent = "Edit";
    editButton.dataset.id = String(transaction.id);
    editButton.setAttribute(
      "aria-label",
      `Edit transaction ${transaction.title}`
    );

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-button";
    deleteButton.type = "button";
    deleteButton.textContent = "Delete";
    deleteButton.dataset.id = String(transaction.id);
    deleteButton.setAttribute(
      "aria-label",
      `Delete transaction ${transaction.title}`
    );

    actionButtons.append(editButton, deleteButton);
    actionCell.appendChild(actionButtons);

    row.append(
      titleCell,
      categoryCell,
      dateCell,
      amountCell,
      typeCell,
      actionCell
    );

    transactionList.appendChild(row);
  });
}

// ---------- UPDATE DASHBOARD ----------

function updateDashboard() {
  calculateTotals();
  updateBudget();
  updateExpenseChart();
  updateCategoryBreakdown();
  displayTransactions();
}

// ---------- ADD TRANSACTION ----------

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const title = titleInput.value.trim();
  const type = typeInput.value;
  const amount = Number(amountInput.value);
  const category = categoryInput.value;
  const date = dateInput.value;

  if (!title) {
    showFormMessage("Please enter a transaction title.", true);
    return;
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    showFormMessage("Please enter an amount greater than zero.", true);
    return;
  }

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    showFormMessage("Please choose a valid date.", true);
    return;
  }

  const transaction = {
    id: nextId++,
    title,
    category,
    amount,
    date,
    type
  };

  transactions.push(transaction);

  const saved = saveTransactions();
  updateDashboard();

  form.reset();
  setTodayDate();

  showFormMessage(
    saved
      ? "Transaction added successfully!"
      : "Added for this session, but could not save to this browser."
  );
});

// ---------- EDIT TRANSACTION ----------

let editingTransactionId = null;

// The edit dialog is created here, so index.html does not need extra markup.
const editModal = document.createElement("div");
editModal.className = "edit-modal";
editModal.id = "edit-transaction-modal";
editModal.hidden = true;
editModal.innerHTML = `
  <section class="edit-modal-card" role="dialog" aria-modal="true" aria-labelledby="edit-modal-title">
    <div class="edit-modal-header">
      <div>
        <h2 id="edit-modal-title">Edit Transaction</h2>
        <p>Update the details of this transaction.</p>
      </div>
      <button class="modal-close-button" id="close-edit-modal" type="button" aria-label="Close edit form">×</button>
    </div>
    <form id="edit-transaction-form">
      <div class="form-group">
        <label for="edit-transaction-title">Title</label>
        <input id="edit-transaction-title" type="text" maxlength="60" required>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="edit-transaction-type">Type</label>
          <select id="edit-transaction-type" required>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        </div>
        <div class="form-group">
          <label for="edit-transaction-amount">Amount (₹)</label>
          <input id="edit-transaction-amount" type="number" min="0.01" step="0.01" required>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="edit-transaction-category">Category</label>
          <select id="edit-transaction-category" required>
            <option value="Food">Food</option>
            <option value="Shopping">Shopping</option>
            <option value="Travel">Travel</option>
            <option value="Bills">Bills</option>
            <option value="Education">Education</option>
            <option value="Entertainment">Entertainment</option>
            <option value="Salary">Salary</option>
            <option value="Other">Other</option>
          </select>
        </div>
        <div class="form-group">
          <label for="edit-transaction-date">Date</label>
          <input id="edit-transaction-date" type="date" required>
        </div>
      </div>
      <p class="edit-form-message" id="edit-form-message" role="status" aria-live="polite"></p>
      <div class="edit-modal-actions">
        <button class="secondary-button" id="cancel-edit-modal" type="button">Cancel</button>
        <button class="primary-button" type="submit">Save Changes</button>
      </div>
    </form>
  </section>
`;
document.body.appendChild(editModal);

const editForm = document.getElementById("edit-transaction-form");
const editTitleInput = document.getElementById("edit-transaction-title");
const editTypeInput = document.getElementById("edit-transaction-type");
const editAmountInput = document.getElementById("edit-transaction-amount");
const editCategoryInput = document.getElementById("edit-transaction-category");
const editDateInput = document.getElementById("edit-transaction-date");
const editFormMessage = document.getElementById("edit-form-message");

function closeEditModal() {
  editModal.hidden = true;
  editingTransactionId = null;
  editForm.reset();
  editFormMessage.textContent = "";
}

function openEditModal(transactionId) {
  const transaction = transactions.find((item) => {
    return String(item.id) === String(transactionId);
  });

  if (!transaction) return;

  editingTransactionId = transaction.id;
  editTitleInput.value = transaction.title;
  editTypeInput.value = transaction.type;
  editAmountInput.value = String(transaction.amount);
  editCategoryInput.value = transaction.category;
  editDateInput.value = transaction.date;
  editFormMessage.textContent = "";
  editModal.hidden = false;
  editTitleInput.focus();
}

transactionList.addEventListener("click", (event) => {
  const editButton = event.target.closest(".edit-button");
  const deleteButton = event.target.closest(".delete-button");

  if (editButton) {
    openEditModal(editButton.dataset.id);
    return;
  }

  if (!deleteButton) return;

  const transactionId = deleteButton.dataset.id;

  transactions = transactions.filter((transaction) => {
    return String(transaction.id) !== transactionId;
  });

  saveTransactions();
  updateDashboard();
});

editForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const title = editTitleInput.value.trim();
  const amount = Number(editAmountInput.value);
  const date = editDateInput.value;

  if (!title) {
    editFormMessage.textContent = "Please enter a transaction title.";
    return;
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    editFormMessage.textContent = "Please enter an amount greater than zero.";
    return;
  }

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    editFormMessage.textContent = "Please choose a valid date.";
    return;
  }

  transactions = transactions.map((transaction) => {
    if (String(transaction.id) !== String(editingTransactionId)) {
      return transaction;
    }

    return {
      ...transaction,
      title,
      type: editTypeInput.value,
      amount,
      category: editCategoryInput.value,
      date
    };
  });

  const saved = saveTransactions();
  updateDashboard();
  closeEditModal();
  showFormMessage(
    saved
      ? "Transaction updated successfully!"
      : "Updated for this session, but could not save to this browser."
  );
});

document.getElementById("close-edit-modal").addEventListener("click", closeEditModal);
document.getElementById("cancel-edit-modal").addEventListener("click", closeEditModal);

editModal.addEventListener("click", (event) => {
  if (event.target === editModal) closeEditModal();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !editModal.hidden) closeEditModal();
});

// ---------- FILTER EVENT LISTENERS ----------

// Search updates as the user types.
searchInput.addEventListener("input", displayTransactions);

// Dropdown and date filters update when changed.
filterType.addEventListener("change", displayTransactions);
filterCategory.addEventListener("change", displayTransactions);
filterFrom.addEventListener("change", displayTransactions);
filterTo.addEventListener("change", displayTransactions);

// Remove all active filters.
clearFiltersButton.addEventListener("click", clearFilters);


// ---------- STAGE 8: EXPORT FILTERED TRANSACTIONS ----------

const exportCsvButton = document.getElementById("export-csv");

function escapeCsvCell(value) {
  let text = String(value ?? "");

  // Prevent spreadsheet applications from treating user-entered text as a formula.
  if (/^[\t\r ]*[=+\-@]/.test(text)) {
    text = "'" + text;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

function exportTransactionsToCsv() {
  const rows = getFilteredTransactions();

  if (rows.length === 0) {
    alert("There are no transactions to export with the current filters.");
    return;
  }

  const headers = ["Title", "Category", "Date", "Amount", "Type"];
  const csvRows = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((transaction) => [
      transaction.title,
      transaction.category,
      transaction.date,
      Number(transaction.amount).toFixed(2),
      transaction.type
    ].map(escapeCsvCell).join(","))
  ];

  // BOM helps spreadsheet applications open the UTF-8 file correctly.
  const csvContent = "\uFEFF" + csvRows.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const downloadUrl = URL.createObjectURL(blob);
  const downloadLink = document.createElement("a");
  const today = getLocalDateString();

  downloadLink.href = downloadUrl;
  downloadLink.download = `spendly-transactions-${today}.csv`;
  downloadLink.style.display = "none";

  document.body.appendChild(downloadLink);
  downloadLink.click();
  downloadLink.remove();
  URL.revokeObjectURL(downloadUrl);
}

exportCsvButton.addEventListener("click", exportTransactionsToCsv);

// ---------- CHART PERIOD SELECTOR ----------

chartPeriod.addEventListener("change", updateExpenseChart);

// ---------- DATE AND NAVIGATION ----------

function setTodayDate() {
  dateInput.value = getLocalDateString();
}

function updateCurrentDate() {
  document.getElementById("current-date").textContent =
    new Date().toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric"
    });
}

// ---------- PAGE NAVIGATION ----------
const navLinks = document.querySelectorAll(".nav-link");
const pages = document.querySelectorAll(".page");

function showPage(pageId) {
  const targetId = document.getElementById(pageId) ? pageId : "dashboard";
  pages.forEach((page) => {
    page.hidden = page.id !== targetId;
  });
  navLinks.forEach((link) => {
    const isActive = link.dataset.page === targetId;
    link.classList.toggle("active", isActive);
    if (isActive) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  const heading = document.querySelector(`#${targetId} h1`);
  if (heading) document.title = `${heading.textContent} | Spendly`;
}

navLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    const pageId = link.dataset.page;
    history.replaceState(null, "", `#${pageId}`);
    showPage(pageId);
  });
});

window.addEventListener("hashchange", () => {
  showPage(location.hash.slice(1) || "dashboard");
});

// ---------- INITIALIZE APP ----------

showPage(location.hash.slice(1) || "dashboard");
setTodayDate();
updateCurrentDate();
updateDashboard();


// ---------- FIREBASE AUTHENTICATION ----------
const authScreen = document.getElementById("auth-screen");
const appContainer = document.getElementById("app-container");
const authForm = document.getElementById("auth-form");
const authNameGroup = document.getElementById("auth-name-group");
const authNameInput = document.getElementById("auth-name");
const authEmailInput = document.getElementById("auth-email");
const authPasswordInput = document.getElementById("auth-password");
const authTitle = document.getElementById("auth-title");
const authEyebrow = document.getElementById("auth-eyebrow");
const authIntro = document.getElementById("auth-intro");
const authSubmit = document.getElementById("auth-submit");
const authMessage = document.getElementById("auth-message");
const authSwitch = document.getElementById("auth-switch");
const authSwitchCopy = document.getElementById("auth-switch-copy");
const logoutButton = document.getElementById("logout-button");
const accountEmail = document.getElementById("account-email");

let authMode = "login";

function setAuthMessage(message, isError = false) {
  authMessage.textContent = message;
  authMessage.classList.toggle("is-error", isError);
}

function setAuthMode(mode) {
  authMode = mode;
  const isSignup = mode === "signup";

  authEyebrow.textContent = isSignup ? "GET STARTED" : "WELCOME BACK";
  authTitle.textContent = isSignup ? "Create your account" : "Sign in to Spendly";
  authIntro.textContent = isSignup
    ? "Create an account to access your personal finance dashboard."
    : "Your personal money overview, all in one place.";
  authSubmit.textContent = isSignup ? "Create account" : "Sign in";
  authNameGroup.hidden = !isSignup;
  authPasswordInput.autocomplete = isSignup ? "new-password" : "current-password";
  authSwitchCopy.firstChild.textContent = isSignup
    ? "Already have an account? "
    : "Don't have an account? ";
  authSwitch.textContent = isSignup ? "Sign in" : "Create one";
  setAuthMessage("");
}

authSwitch.addEventListener("click", () => {
  setAuthMode(authMode === "login" ? "signup" : "login");
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = authEmailInput.value.trim();
  const password = authPasswordInput.value;
  const displayName = authNameInput.value.trim();

  if (password.length < 6) {
    setAuthMessage("Your password must be at least 6 characters.", true);
    return;
  }

  authSubmit.disabled = true;
  authSubmit.textContent = authMode === "signup" ? "Creating account..." : "Signing in...";
  setAuthMessage("");

  try {
    if (authMode === "signup") {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      if (displayName) {
        await updateProfile(credential.user, { displayName });
      }
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
  } catch (error) {
    const messages = {
      "auth/email-already-in-use": "An account already exists with this email. Try signing in.",
      "auth/invalid-email": "Please enter a valid email address.",
      "auth/invalid-credential": "Email or password is incorrect. Please try again.",
      "auth/weak-password": "Choose a stronger password with at least 6 characters.",
      "auth/network-request-failed": "Network error. Check your internet connection and try again.",
      "auth/too-many-requests": "Too many attempts. Please wait a little and try again."
    };
    setAuthMessage(messages[error.code] || "We couldn't complete that request. Please try again.", true);
  } finally {
    authSubmit.disabled = false;
    authSubmit.textContent = authMode === "signup" ? "Create account" : "Sign in";
  }
});

logoutButton.addEventListener("click", async () => {
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Sign out failed:", error);
    alert("Could not sign out. Please try again.");
  }
});

onAuthStateChanged(auth, (user) => {
  const isSignedIn = Boolean(user);

  authScreen.hidden = isSignedIn;
  appContainer.hidden = !isSignedIn;

  if (user) {
    // Load this user's transactions
    transactions = loadTransactions();

    // Reset transaction ID
    nextId = transactions.reduce((highest, transaction) => {
      return Math.max(highest, Number(transaction.id) || 0);
    }, 0) + 1;

    // Load this user's budget
    monthlyBudget = loadMonthlyBudget();

    // Refresh dashboard
    updateDashboard();

    accountEmail.textContent =
      user.displayName || user.email || "Signed in";

    setAuthMode("login");
    authForm.reset();

  } else {
    // Clear previous account data from memory
    transactions = [];
    nextId = 1;
    monthlyBudget = DEFAULT_MONTHLY_BUDGET;

    updateDashboard();

    accountEmail.textContent = "";
    authForm.reset();
    setAuthMode("login");
  }
});
