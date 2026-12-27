const STORAGE_KEY = "tiKarolV3";
const LEGACY_STORAGE_KEY = "tiKarolDemoV2";
const todayStr = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const shiftDate = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const fmt = (n) => Math.round(Number(n || 0)).toLocaleString("fr-FR");
const money = (n) => `${fmt(n)} HTG`;
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);

const emptyData = () => ({
  settings: { businessName: "Atelier principal", currency: "HTG", goal: 1500, price: 14, costPerUnit: 7.5, stockAlert: 300 },
  resellers: [],
  sales: [],
  deliveries: [],
  production: [],
  stockMovements: []
});

function isValidData(data) {
  if (!data || typeof data !== "object" || !data.settings || typeof data.settings !== "object") return false;
  if (!["sales", "deliveries", "production", "stockMovements", "resellers"].every(key => Array.isArray(data[key]))) return false;
  const settings = data.settings;
  if (typeof settings.businessName !== "string" ||
      typeof settings.goal !== "number" || !Number.isFinite(settings.goal) || settings.goal <= 0 ||
      typeof settings.price !== "number" || !Number.isFinite(settings.price) || settings.price <= 0 ||
      typeof settings.costPerUnit !== "number" || !Number.isFinite(settings.costPerUnit) || settings.costPerUnit < 0 ||
      typeof settings.stockAlert !== "number" || !Number.isFinite(settings.stockAlert) || settings.stockAlert <= 0) return false;
  const validDate = value => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  };
  const validId = value => Number.isSafeInteger(value) && value > 0;
  const validAmount = (value, allowZero = false) => typeof value === "number" && Number.isFinite(value) && (allowZero ? value >= 0 : value > 0);
  const validRecords = {
    sales: item => validId(item.id) && validDate(item.date) && validAmount(item.quantity) && validAmount(item.price) && validAmount(item.paid, true),
    deliveries: item => validId(item.id) && validDate(item.date) && validAmount(item.quantity) && validAmount(item.price) && validAmount(item.paid, true),
    production: item => validId(item.id) && validDate(item.date) && validAmount(item.quantity) && validAmount(item.expense, true),
    stockMovements: item => validId(item.id) && validDate(item.date) && ["in", "out", "adjustment"].includes(item.type) && validAmount(item.quantity) && typeof item.reason === "string",
    resellers: item => validId(item.id) && typeof item.name === "string" && typeof item.phone === "string"
  };
  return Object.entries(validRecords).every(([key, validate]) => data[key].every(item => item && typeof item === "object" && validate(item)));
}

function loadState() {
  const removeLegacyStorage = () => {
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch (error) {
      alert(`Impossible de supprimer l'ancien stockage de démonstration : ${error.message}.`);
    }
  };
  const initializeEmptyState = () => {
    const data = emptyData();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      alert(`Impossible d'initialiser le stockage local : ${error.message}.`);
    }
    return data;
  };
  let raw;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    alert(`Impossible de lire les données locales : ${error.message}. L'application démarre avec des données vides.`);
    return emptyData();
  }
  if (raw !== null) {
    try {
      const saved = JSON.parse(raw);
      if (isValidData(saved)) {
        removeLegacyStorage();
        return saved;
      }
    } catch (_) {
      // The raw value is preserved below before starting with an empty state.
    }
    try {
      localStorage.setItem(`${STORAGE_KEY}.backup-${Date.now()}`, raw);
      alert("Les données enregistrées sont illisibles ou invalides. Une copie de sauvegarde a été conservée; l'application démarre avec des chiffres à zéro.");
    } catch (error) {
      alert(`Les données enregistrées sont illisibles ou invalides et leur copie de sauvegarde a échoué : ${error.message}. L'application démarre avec des chiffres à zéro.`);
    }
  }
  removeLegacyStorage();
  return initializeEmptyState();
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    toast(`Échec de l'enregistrement local : ${error.message}`);
    return false;
  }
}

let state = loadState();
let salesChart, productionChart, financeChart, reportChart;
let activePeriod = "today";
let salesChartMode = "revenue";
let salesStatusFilter = "all";
let deliveryStatusFilter = "all";

function resellerName(id) {
  return state.resellers.find(r => r.id === Number(id))?.name || "Client particulier";
}
function deliveryTotal(d) { return d.quantity * d.price; }
function saleStatus(s) {
  const total = s.quantity * s.price;
  if (s.paid >= total) return "paid";
  if (s.paid > 0) return "partial";
  return "pending";
}
function statusBadge(status) {
  const labels = { paid: ["Payé", "badge-paid"], partial: ["Partiel", "badge-partial"], pending: ["À payer", "badge-pending"] };
  const item = labels[status] || labels.pending;
  return `<span class="badge ${item[1]}">${item[0]}</span>`;
}
function periodDates(period) {
  if (period === "7d") return 7;
  if (period === "30d") return 30;
  if (period === "year") return 365;
  return 1;
}
function filteredByPeriod(items, period, dateField = "date") {
  const days = periodDates(period);
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - days + (period === "today" ? 0 : 1));
  return items.filter(item => new Date(`${item[dateField]}T12:00:00`) >= cutoff);
}

function init() {
  document.querySelectorAll('input[type="number"]').forEach(input => {
    input.inputMode = ["goal", "stockAlert", "quantity"].includes(input.name) ? "numeric" : "decimal";
    if (input.inputMode === "decimal") input.step = "any";
  });
  populateResellerOptions();
  bindNavigation();
  bindModals();
  bindForms();
  bindSearch();
  bindFilters();
  bindGlobalActions();
  setInitialDates();
  renderAll();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(error => toast(`Installation hors ligne indisponible : ${error.message}`));
  }
  if (window.lucide) lucide.createIcons();
  window.setTimeout(() => {
    const loadingScreen = document.getElementById("loadingScreen");
    loadingScreen.classList.add("is-done");
    loadingScreen.setAttribute("aria-hidden", "true");
  }, 850);
}

function bindNavigation() {
  document.querySelectorAll(".nav-item[data-view]").forEach(btn => btn.addEventListener("click", () => navigate(btn.dataset.view)));
  document.querySelectorAll("[data-go]").forEach(btn => btn.addEventListener("click", () => navigate(btn.dataset.go)));
  document.getElementById("mobileMenu").addEventListener("click", () => document.getElementById("sidebar").classList.toggle("open"));
  document.getElementById("sidebarOverlay").addEventListener("click", () => document.getElementById("sidebar").classList.remove("open"));
  document.querySelectorAll(".mobile-nav-item[data-view]").forEach(btn => btn.addEventListener("click", () => navigate(btn.dataset.view)));
  document.getElementById("mobileMore").addEventListener("click", () => document.getElementById("sidebar").classList.add("open"));
  document.querySelectorAll(".nav-item").forEach(btn => btn.addEventListener("click", () => document.getElementById("sidebar").classList.remove("open")));
}
function navigate(view) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById(view)?.classList.add("active");
  document.querySelectorAll(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.view === view));
  document.querySelectorAll(".mobile-nav-item[data-view]").forEach(b => b.classList.toggle("active", b.dataset.view === view));
  document.getElementById("mobileMore").classList.toggle("active", !["overview", "sales", "production", "stock"].includes(view));
  document.getElementById("sidebar").classList.remove("open");
  const names = { overview:"Vue d'ensemble", sales:"Ventes", production:"Production", stock:"Stocks", deliveries:"Livraisons", resellers:"Revendeurs", finances:"Finances", reports:"Rapports", settings:"Paramètres" };
  document.getElementById("pageTitle").textContent = names[view] || view;
  document.querySelector(".breadcrumb").childNodes[2] && (document.querySelector(".breadcrumb").childNodes[2].textContent = " " + (names[view] || view));
  const action = document.getElementById("primaryAction");
  const actionMap = { overview:["plus","Nouvelle vente","saleModal"], sales:["plus","Nouvelle vente","saleModal"], production:["plus","Nouvelle production","productionModal"], stock:["plus","Ajuster stock","stockModal"], deliveries:["plus","Nouvelle livraison","deliveryModal"], resellers:["plus","Ajouter revendeur","resellerModal"], finances:["download","Exporter","exportFinanceBtn"], reports:["download","Exporter","exportReportBtn"] };
  const item = actionMap[view] || ["plus","Nouvelle vente","saleModal"];
  action.innerHTML = `<i data-lucide="${item[0]}"></i><span>${item[1]}</span>`;
  action.dataset.modal = item[2].replace("Btn","");
  if (window.lucide) lucide.createIcons();
  if (view === "finances") renderFinance();
  if (view === "reports") renderReports();
}

function bindModals() {
  document.querySelectorAll("[data-modal]").forEach(el => el.addEventListener("click", () => openModal(el.dataset.modal)));
  document.querySelectorAll("[data-close]").forEach(el => el.addEventListener("click", () => el.closest(".modal-backdrop").classList.remove("open")));
  document.querySelectorAll(".modal-backdrop").forEach(backdrop => backdrop.addEventListener("click", e => { if (e.target === backdrop) backdrop.classList.remove("open"); }));
  document.getElementById("primaryAction").addEventListener("click", () => {
    const active = document.querySelector(".view.active").id;
    const map = { overview:"saleModal", sales:"saleModal", production:"productionModal", stock:"stockModal", deliveries:"deliveryModal", resellers:"resellerModal" };
    if (active === "finances") exportCSV("finances");
    else if (active === "reports") exportCSV("rapports");
    else if (map[active]) openModal(map[active]);
  });
}
function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) {
    if (id === "exportFinanceBtn") exportCSV("finances");
    if (id === "exportReportBtn") exportCSV("rapports");
    return;
  }
  modal.classList.add("open");
  modal.querySelectorAll('input[type="date"]').forEach(input => { if (!input.value) input.value = todayStr(); });
  if (window.lucide) lucide.createIcons();
}

function bindForms() {
  document.getElementById("saleForm").addEventListener("submit", e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const quantity = Number(fd.get("quantity"));
    const price = Number(fd.get("price"));
    const paid = Math.min(Number(fd.get("paid")), quantity * price);
    if (!hasStockForOutput(quantity)) return;
    const id = Date.now();
    state.sales.unshift({ id, deliveryId: id, date: fd.get("date"), resellerId: Number(fd.get("resellerId")) || null, quantity, price, paid, paymentMethod: fd.get("paymentMethod") });
    state.deliveries.unshift({ id, saleId: id, date: fd.get("date"), resellerId: Number(fd.get("resellerId")) || null, quantity, price, paid });
    adjustStock(-quantity, "Sortie pour vente", fd.get("date"));
    saveAndRefresh("Vente enregistrée");
    e.target.reset();
    closeModals();
  });
  document.getElementById("deliveryForm").addEventListener("submit", e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const quantity = Number(fd.get("quantity")), price = Number(fd.get("price")), paid = Math.min(Number(fd.get("paid")), quantity * price);
    if (!hasStockForOutput(quantity)) return;
    state.deliveries.unshift({ id: Date.now(), date: fd.get("date"), resellerId: Number(fd.get("resellerId")) || null, quantity, price, paid });
    adjustStock(-quantity, "Livraison enregistrée", fd.get("date"));
    saveAndRefresh("Livraison enregistrée");
    e.target.reset();
    closeModals();
  });
  document.getElementById("resellerForm").addEventListener("submit", e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const id = fd.get("id");
    const record = { id: id ? Number(id) : Date.now(), name: fd.get("name").trim(), phone: fd.get("phone").trim(), address: fd.get("address").trim(), zone: fd.get("zone").trim() };
    if (id) state.resellers = state.resellers.map(r => r.id === Number(id) ? record : r);
    else state.resellers.push(record);
    saveAndRefresh(id ? "Revendeur modifié" : "Revendeur ajouté");
    e.target.reset();
    document.getElementById("resellerModalTitle").textContent = "Ajouter un revendeur";
    closeModals();
  });
  document.getElementById("productionForm").addEventListener("submit", e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const quantity = Number(fd.get("quantity")), expense = Number(fd.get("expense"));
    state.production.unshift({ id: Date.now(), date: fd.get("date"), quantity, expense });
    adjustStock(quantity, "Production enregistrée", fd.get("date"));
    saveAndRefresh("Production enregistrée");
    e.target.reset();
    closeModals();
  });
  document.getElementById("stockForm").addEventListener("submit", e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    let quantity = Number(fd.get("quantity"));
    if (fd.get("type") === "out") quantity = -quantity;
    if (fd.get("type") === "out" && !hasStockForOutput(Math.abs(quantity))) return;
    state.stockMovements.unshift({ id: Date.now(), date: fd.get("date"), type: fd.get("type"), quantity: Math.abs(quantity), reason: fd.get("reason").trim() });
    saveAndRefresh("Stock ajusté");
    e.target.reset();
    closeModals();
  });
  document.getElementById("settingsForm").addEventListener("submit", e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    ["goal","price","costPerUnit","stockAlert"].forEach(k => state.settings[k] = Number(fd.get(k)));
    state.settings.businessName = fd.get("businessName").trim();
    saveAndRefresh("Paramètres enregistrés");
  });
  document.getElementById("resetFiguresBtn").addEventListener("click", () => {
    if (!confirm("Remettre à zéro les ventes, livraisons, la production et les mouvements de stock? Les revendeurs et réglages seront conservés. Exportez une sauvegarde JSON depuis cette page avant de continuer si nécessaire.")) return;
    const previousState = JSON.parse(JSON.stringify(state));
    state.sales = [];
    state.deliveries = [];
    state.production = [];
    state.stockMovements = [];
    if (!saveAndRefresh("Les chiffres ont été remis à zéro")) {
      state = previousState;
      renderAll();
    }
  });
  document.getElementById("clearAllBtn").addEventListener("click", () => {
    if (!confirm("Tout effacer, y compris les revendeurs et les réglages, et revenir à l'état initial? Exportez une sauvegarde JSON depuis cette page avant de continuer si nécessaire.")) return;
    try {
      Object.keys(localStorage).filter(key => key.startsWith(`${STORAGE_KEY}.backup-`)).forEach(key => localStorage.removeItem(key));
    } catch (error) {
      toast(`Impossible d'effacer les copies de sauvegarde : ${error.message}`);
      return;
    }
    const previousState = JSON.parse(JSON.stringify(state));
    state = emptyData();
    if (!saveAndRefresh("Toutes les données ont été effacées")) {
      state = previousState;
      renderAll();
    }
  });
  document.getElementById("exportBackupBtn").addEventListener("click", exportBackup);
  document.getElementById("importBackupInput").addEventListener("change", importBackup);
  document.querySelectorAll(".switch").forEach(sw => sw.addEventListener("click", () => sw.classList.toggle("on")));
}
function closeModals() { document.querySelectorAll(".modal-backdrop").forEach(m => m.classList.remove("open")); }
function hasStockForOutput(quantity) {
  if (quantity > getStock()) {
    toast(`Stock insuffisant : ${fmt(getStock())} unités disponibles.`);
    return false;
  }
  return true;
}
function adjustStock(delta, reason, date = todayStr()) {
  state.stockMovements.unshift({ id: Date.now(), date, type: delta >= 0 ? "in" : "out", quantity: Math.abs(delta), reason });
}

function bindSearch() {
  document.getElementById("globalSearch").addEventListener("input", e => {
    const value = e.target.value.toLowerCase().trim();
    if (!value) return;
    const resellers = state.resellers.find(r => r.name.toLowerCase().includes(value));
    if (resellers) navigate("resellers");
  });
  document.querySelectorAll(".table-search").forEach(input => input.addEventListener("input", () => filterTables()));
}
function filterTables() {
  document.querySelectorAll(".table-search").forEach(input => {
    const table = document.getElementById(input.dataset.table);
    if (!table) return;
    const term = input.value.toLowerCase();
    table.querySelectorAll("tbody tr").forEach(row => row.style.display = row.textContent.toLowerCase().includes(term) ? "" : "none");
  });
}
function bindFilters() {
  document.querySelectorAll("#periodTabs button").forEach(btn => btn.addEventListener("click", () => {
    document.querySelectorAll("#periodTabs button").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    activePeriod = btn.dataset.period;
    renderOverview();
  }));
  document.querySelectorAll("#chartTabs button").forEach(btn => btn.addEventListener("click", () => {
    document.querySelectorAll("#chartTabs button").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    salesChartMode = btn.dataset.chart;
    renderSalesChart();
  }));
  document.querySelectorAll("[data-filter-group]").forEach(group => group.querySelectorAll("button").forEach(btn => btn.addEventListener("click", () => {
    group.querySelectorAll("button").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    if (group.dataset.filterGroup === "salesStatus") salesStatusFilter = btn.dataset.filter;
    if (group.dataset.filterGroup === "deliveryStatus") deliveryStatusFilter = btn.dataset.filter;
    renderTables();
  })));
  document.getElementById("reportPeriod").addEventListener("change", renderReports);
  document.getElementById("dashboardDate").addEventListener("change", renderOverview);
}
function bindGlobalActions() {
  document.getElementById("notificationBtn").addEventListener("click", () => toast("Aucune nouvelle alerte critique."));
  document.getElementById("helpBtn").addEventListener("click", () => toast("Support Ti Karol : utilisez les formulaires pour gérer vos opérations."));
  document.getElementById("exportFinanceBtn").addEventListener("click", () => exportCSV("finances"));
  document.getElementById("exportReportBtn").addEventListener("click", () => exportCSV("rapports"));
}
function setInitialDates() {
  document.getElementById("dashboardDate").value = todayStr();
  document.querySelectorAll('input[type="date"]').forEach(input => { if (!input.value) input.value = todayStr(); });
  const form = document.getElementById("settingsForm");
  form.elements.businessName.value = state.settings.businessName;
  form.elements.goal.value = state.settings.goal;
  form.elements.price.value = state.settings.price;
  form.elements.costPerUnit.value = state.settings.costPerUnit;
  form.elements.stockAlert.value = state.settings.stockAlert;
  document.getElementById("businessName").textContent = state.settings.businessName;
  populateResellerOptions();
  document.querySelector('#saleForm input[name="price"]').value = state.settings.price;
  document.querySelector('#deliveryForm input[name="price"]').value = state.settings.price;
}

function saveAndRefresh(message) {
  const saved = saveState();
  setInitialDates();
  populateResellerOptions();
  renderAll();
  if (saved) toast(message);
  if (window.lucide) lucide.createIcons();
  return saved;
}
function populateResellerOptions() {
  document.querySelectorAll("#saleForm select[name=resellerId], #deliveryForm select[name=resellerId]").forEach(select => {
    select.innerHTML = `${state.resellers.length ? "" : '<option value="individual">Client particulier</option>'}${state.resellers.map(r => `<option value="${r.id}">${escapeHTML(r.name)}</option>`).join("")}`;
  });
}
function closeModalAndRefresh() { closeModals(); renderAll(); }

function renderAll() {
  document.getElementById("businessName").textContent = state.settings.businessName;
  renderOverview();
  renderSales();
  renderProduction();
  renderStock();
  renderDeliveries();
  renderResellers();
  renderFinance();
  renderReports();
  labelTableCells();
  if (window.lucide) lucide.createIcons();
}

function getPeriodSales() {
  const date = document.getElementById("dashboardDate")?.value || todayStr();
  if (activePeriod === "today") return state.sales.filter(s => s.date === date);
  return filteredByPeriod(state.sales, activePeriod);
}
function getPeriodProduction() {
  const date = document.getElementById("dashboardDate")?.value || todayStr();
  if (activePeriod === "today") return state.production.filter(p => p.date === date);
  return filteredByPeriod(state.production, activePeriod);
}
function renderOverview() {
  const date = document.getElementById("dashboardDate")?.value || todayStr();
  const periodItems = activePeriod === "today" ? state.sales.filter(s => s.date === date) : filteredByPeriod(state.sales, activePeriod);
  const productionItems = activePeriod === "today" ? state.production.filter(p => p.date === date) : filteredByPeriod(state.production, activePeriod);
  const revenue = periodItems.reduce((sum, s) => sum + s.quantity * s.price, 0);
  const collected = periodItems.reduce((sum, s) => sum + s.paid, 0);
  const debt = revenue - collected;
  const expense = productionItems.reduce((sum, p) => sum + p.expense, 0);
  document.getElementById("kpiGrid").innerHTML = `
    ${kpi("Chiffre d'affaires", money(revenue), "Période sélectionnée", "", "circle-dollar-sign")}
    ${kpi("Encaissements", money(collected), "Période sélectionnée", "", "banknote")}
    ${kpi("Créances", money(debt), "À recouvrer", "negative", "hand-coins")}
    ${kpi("Dépenses de production", money(expense), "Période sélectionnée", "", "chart-no-axes-combined")}`;

  const produced = productionItems.reduce((sum, p) => sum + p.quantity, 0);
  const pct = Math.min(100, Math.round(produced / state.settings.goal * 100));
  document.getElementById("progressRing").style.setProperty("--progress", `${pct}%`);
  document.getElementById("progressPct").textContent = `${pct}%`;
  document.getElementById("producedUnits").textContent = fmt(produced);
  document.getElementById("remainingUnits").textContent = fmt(Math.max(0, state.settings.goal - produced));
  document.getElementById("objectiveTarget").textContent = fmt(state.settings.goal);
  document.getElementById("objectiveStatus").textContent = pct >= 100 ? "Objectif atteint" : "En cours";
  document.getElementById("objectiveStatus").className = pct >= 100 ? "badge badge-success" : "badge badge-partial";

  const activities = [
    ...state.sales.map(item => ({ icon: "shopping-bag", title: "Vente enregistrée", detail: `${escapeHTML(resellerName(item.resellerId))} · ${fmt(item.quantity)} unités`, date: item.date })),
    ...state.deliveries.filter(item => !item.saleId).map(item => ({ icon: "truck", title: "Livraison enregistrée", detail: `${escapeHTML(resellerName(item.resellerId))} · ${fmt(item.quantity)} unités`, date: item.date })),
    ...state.production.map(item => ({ icon: "factory", title: "Production enregistrée", detail: `${fmt(item.quantity)} unités`, date: item.date })),
    ...state.stockMovements.filter(item => item.type === "adjustment").map(item => ({ icon: "package", title: "Stock ajusté", detail: `${fmt(item.quantity)} unités · ${escapeHTML(item.reason)}`, date: item.date }))
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  document.getElementById("activityFeed").innerHTML = activities.length
    ? activities.map(a => `<div class="activity-item"><div class="activity-icon"><i data-lucide="${a.icon}"></i></div><div><strong>${a.title}</strong><span>${a.detail}</span></div><time>${formatDate(a.date,{day:"2-digit",month:"short"})}</time></div>`).join("")
    : '<div class="empty-state">Aucune activité pour le moment.</div>';

  const rankings = state.resellers.map(r => {
    const sales = state.sales.filter(s => s.resellerId === r.id);
    return { ...r, qty: sales.reduce((sum,s)=>sum+s.quantity,0), paid: sales.reduce((sum,s)=>sum+s.paid,0) };
  }).filter(r => r.qty > 0).sort((a,b) => b.qty-a.qty).slice(0,4);
  document.getElementById("topResellers").innerHTML = rankings.map((r,i) => `<div class="rank-item"><div class="rank-num">${i+1}</div><div><strong>${escapeHTML(r.name)}</strong><span>${fmt(r.qty)} unités</span></div><div class="rank-value"><strong>${money(r.paid)}</strong></div></div>`).join("") || '<div class="empty-state">Aucun revendeur avec des ventes.</div>';

  const stock = getStock();
  document.getElementById("stockOverview").innerHTML = `
    <div class="objective-stats"><div class="objective-stat"><strong>${fmt(stock)} unités</strong><span>Stock disponible</span></div><div class="objective-stat"><strong class="${stock < state.settings.stockAlert ? "negative":""}">${stock < state.settings.stockAlert ? "Alerte" : "Stable"}</strong><span>Niveau actuel</span></div><div class="objective-stat"><strong>${fmt(state.settings.stockAlert)} unités</strong><span>Seuil d'alerte</span></div></div>`;

  document.getElementById("recentTransactions").innerHTML = state.sales.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5).map(s => `<tr><td>${formatDate(s.date)}</td><td>Vente Ti Karol</td><td>${escapeHTML(resellerName(s.resellerId))}</td><td><strong>${money(s.quantity*s.price)}</strong></td><td>${statusBadge(saleStatus(s))}</td></tr>`).join("") || emptyRow(5);
  renderSalesChart();
  if (window.lucide) lucide.createIcons();
}
function kpi(label, value, meta, metaClass, icon) {
  return `<article class="kpi"><div class="kpi-head"><span>${label}</span><div class="kpi-icon"><i data-lucide="${icon}"></i></div></div><div class="kpi-value">${value}</div><div class="kpi-meta ${metaClass}">${meta}</div></article>`;
}

function chartBase(canvasId) {
  if (!window.Chart) return null;
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;
  return canvas;
}
function renderSalesChart() {
  const canvas = chartBase("salesChart");
  if (!canvas) return;
  const labels = [], values = [];
  for (let i=6;i>=0;i--) {
    const date = shiftDate(-i);
    labels.push(new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", { weekday:"short" }));
    const sales = state.sales.filter(s=>s.date===date);
    values.push(sales.reduce((sum,s)=>sum+(salesChartMode==="revenue"?s.quantity*s.price:s.quantity),0));
  }
  if (salesChart) salesChart.destroy();
  salesChart = new Chart(canvas, { type:"line", data:{ labels,datasets:[{data:values,borderColor:"#4c1d95",backgroundColor:"rgba(76,29,149,.08)",fill:true,borderWidth:2,pointRadius:3,pointBackgroundColor:"#fff",pointBorderColor:"#4c1d95",tension:.35}]}, options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:(ctx)=>salesChartMode==="revenue"?money(ctx.raw):`${fmt(ctx.raw)} unités`}}},scales:{x:{grid:{display:false},border:{display:false},ticks:{color:"#71717a",font:{size:11}}},y:{beginAtZero:true,grid:{color:"#efefed"},border:{display:false},ticks:{color:"#71717a",font:{size:11},callback:v=>salesChartMode==="revenue"?`${v/1000}k`:`${v}`}}}}});
}

function renderSales() {
  const revenue = state.sales.reduce((sum,s)=>sum+s.quantity*s.price,0);
  const collected = state.sales.reduce((sum,s)=>sum+s.paid,0);
  const debt = revenue-collected;
  document.getElementById("salesSummary").innerHTML = summaryCards([["Chiffre d'affaires",money(revenue)],["Encaissements",money(collected)],["Créances",money(debt)],["Nombre de ventes",fmt(state.sales.length)]]);
  renderTables();
}
function renderTables() {
  const sales = state.sales.slice().sort((a,b)=>b.date.localeCompare(a.date)).filter(s => salesStatusFilter==="all" || saleStatus(s)===salesStatusFilter);
  document.getElementById("salesBody").innerHTML = sales.map(s => `<tr><td>${formatDate(s.date)}</td><td>Ti Karol</td><td>${escapeHTML(resellerName(s.resellerId))}</td><td>${fmt(s.quantity)}</td><td><strong>${money(s.quantity*s.price)}</strong></td><td>${money(s.paid)}</td><td>${statusBadge(saleStatus(s))}</td><td>${saleStatus(s)!=="paid"?`<button class="btn btn-secondary" onclick="receiveSalePayment(${s.id})">Encaisser</button>`:""}</td></tr>`).join("") || emptyRow(8);
  renderDeliveriesTable();
  renderResellers();
  labelTableCells();
  if (window.lucide) lucide.createIcons();
}
function summaryCards(items) { return items.map(i=>`<div class="summary-card"><span>${i[0]}</span><strong>${i[1]}</strong></div>`).join(""); }
function emptyRow(cols) { return `<tr><td colspan="${cols}" class="empty-state">Aucune donnée trouvée.</td></tr>`; }

function renderProduction() {
  const quantity = state.production.reduce((sum,p)=>sum+p.quantity,0);
  const expense = state.production.reduce((sum,p)=>sum+p.expense,0);
  const today = state.production.filter(p=>p.date===todayStr()).reduce((sum,p)=>sum+p.quantity,0);
  document.getElementById("productionSummary").innerHTML = summaryCards([["Produit aujourd'hui",`${fmt(today)} unités`],["Objectif",`${fmt(state.settings.goal)} unités`],["Dépenses totales",money(expense)],["Coût moyen/unité",money(quantity?expense/quantity:0)]]);
  document.getElementById("productionBody").innerHTML = state.production.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(p => `<tr><td>${formatDate(p.date)}</td><td>${fmt(p.quantity)}</td><td>${money(p.expense)}</td><td>${money(p.expense/p.quantity)}</td></tr>`).join("") || emptyRow(4);
  const canvas = chartBase("productionChart");
  if (canvas && window.Chart) {
    if (productionChart) productionChart.destroy();
    const recent = state.production.slice().sort((a,b)=>a.date.localeCompare(b.date)).slice(-7);
    productionChart = new Chart(canvas,{type:"bar",data:{labels:recent.map(p=>formatDate(p.date,{month:"short",day:"numeric"})),datasets:[{data:recent.map(p=>p.quantity),backgroundColor:"#ded7ed",borderRadius:5,borderSkipped:false},{data:recent.map(()=>state.settings.goal),type:"line",borderColor:"#f59e0b",borderWidth:2,pointRadius:0}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{grid:{display:false},border:{display:false}},y:{beginAtZero:true,grid:{color:"#efefed"},border:{display:false}}}}});
  }
}

function getStock() {
  return state.stockMovements.reduce((sum,m)=>sum+(m.type==="out"?-m.quantity:m.quantity),0);
}
function renderStock() {
  const stock = getStock();
  const incoming = state.stockMovements.filter(m=>m.type==="in").reduce((sum,m)=>sum+m.quantity,0);
  const outgoing = state.stockMovements.filter(m=>m.type==="out").reduce((sum,m)=>sum+m.quantity,0);
  document.getElementById("stockSummary").innerHTML = summaryCards([["Stock disponible",`${fmt(stock)} unités`],["Entrées",`${fmt(incoming)} unités`],["Sorties",`${fmt(outgoing)} unités`],["Seuil d'alerte",`${fmt(state.settings.stockAlert)} unités`]]);
  const labels = {in:"Entrée",out:"Sortie",adjustment:"Ajustement"};
  document.getElementById("stockBody").innerHTML = state.stockMovements.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(m => `<tr><td>${formatDate(m.date)}</td><td><span class="badge ${m.type==="out"?"badge-pending":m.type==="in"?"badge-paid":"badge-warning"}">${labels[m.type]}</span></td><td>Ti Karol</td><td>${fmt(m.quantity)}</td><td>${escapeHTML(m.reason)}</td></tr>`).join("") || emptyRow(5);
}

function renderDeliveries() {
  const total = state.deliveries.reduce((sum,d)=>sum+deliveryTotal(d),0);
  const paid = state.deliveries.reduce((sum,d)=>sum+d.paid,0);
  document.getElementById("deliverySummary").innerHTML = summaryCards([["Livraisons",fmt(state.deliveries.length)],["Valeur totale",money(total)],["Montants encaissés",money(paid)],["Solde restant",money(total-paid)]]);
  renderDeliveriesTable();
}
function renderDeliveriesTable() {
  const rows = state.deliveries.slice().sort((a,b)=>b.date.localeCompare(a.date)).filter(d=>{
    const status = deliveryStatus(d);
    return deliveryStatusFilter==="all" || status===deliveryStatusFilter;
  });
  document.getElementById("deliveryBody").innerHTML = rows.map(d=>{
    const total=deliveryTotal(d), rest=total-d.paid;
    return `<tr><td>${formatDate(d.date)}</td><td>${escapeHTML(resellerName(d.resellerId))}</td><td>${fmt(d.quantity)}</td><td>${money(total)}</td><td>${money(d.paid)}</td><td><strong>${money(rest)}</strong></td><td>${statusBadge(deliveryStatus(d))}</td><td>${rest>0?`<button class="btn btn-secondary" onclick="receiveDeliveryPayment(${d.id})">Encaisser</button>`:""}</td></tr>`;
  }).join("") || emptyRow(8);
}
function deliveryStatus(d) {
  if (d.paid >= deliveryTotal(d)) return "paid";
  if (d.paid > 0) return "partial";
  return "pending";
}

function renderResellers() {
  const balances = state.resellers.map(r=>resellerBalance(r.id));
  document.getElementById("resellerSummary").innerHTML = summaryCards([["Revendeurs actifs",fmt(state.resellers.length)],["Unités achetées",fmt(balances.reduce((s,b)=>s+b.qty,0))],["Montant facturé",money(balances.reduce((s,b)=>s+b.total,0))],["Solde à recouvrer",money(balances.reduce((s,b)=>s+b.balance,0))]]);
  document.getElementById("resellerBody").innerHTML = state.resellers.map(r=>{
    const b=resellerBalance(r.id);
    return `<tr><td><strong>${escapeHTML(r.name)}</strong><br><span style="color:#71717a">${escapeHTML(r.zone||"—")}</span></td><td>${escapeHTML(r.phone)}</td><td>${fmt(b.qty)}</td><td>${money(b.total)}</td><td>${money(b.paid)}</td><td><strong>${money(b.balance)}</strong></td><td><button class="btn btn-secondary" onclick="editReseller(${r.id})">Modifier</button></td></tr>`;
  }).join("") || emptyRow(7);
}
function resellerBalance(id) {
  const sales = state.sales.filter(s=>s.resellerId===id);
  const saleIds = new Set(sales.map(s => s.id));
  const deliveries = state.deliveries.filter(d => d.resellerId === id && !saleIds.has(d.saleId));
  const qty=sales.reduce((sum,x)=>sum+x.quantity,0)+deliveries.reduce((sum,x)=>sum+x.quantity,0);
  const total=sales.reduce((sum,x)=>sum+x.quantity*x.price,0)+deliveries.reduce((sum,x)=>sum+deliveryTotal(x),0);
  const paid=sales.reduce((sum,x)=>sum+x.paid,0)+deliveries.reduce((sum,x)=>sum+x.paid,0);
  return {qty,total,paid,balance:Math.max(0,total-paid)};
}
window.editReseller = id => {
  const r=state.resellers.find(x=>x.id===id); if(!r)return;
  const form=document.getElementById("resellerForm");
  form.elements.id.value=r.id; form.elements.name.value=r.name; form.elements.phone.value=r.phone; form.elements.address.value=r.address||""; form.elements.zone.value=r.zone||"";
  document.getElementById("resellerModalTitle").textContent="Modifier le revendeur";
  openModal("resellerModal");
};

function renderFinance() {
  const revenue=state.sales.reduce((s,x)=>s+x.quantity*x.price,0);
  const collected=state.sales.reduce((s,x)=>s+x.paid,0);
  const debt=revenue-collected;
  const productionExpense=state.production.reduce((s,p)=>s+p.expense,0);
  const balanceAfterProduction=collected-productionExpense;
  document.getElementById("financeSummary").innerHTML=summaryCards([["Revenu total",money(revenue)],["Encaissements",money(collected)],["Créances",money(debt)],["Solde après production",money(balanceAfterProduction)]]);
  document.getElementById("financeBreakdown").innerHTML=`
    <div class="objective-stats"><div class="objective-stat"><strong>${money(productionExpense)}</strong><span>Dépenses de production</span></div><div class="objective-stat"><strong>Non saisies</strong><span>Dépenses opérationnelles</span></div><div class="objective-stat"><strong>${money(debt)}</strong><span>Créances clients</span></div><div class="objective-stat"><strong>${money(balanceAfterProduction)}</strong><span>Solde après dépenses de production</span></div></div>`;
  const canvas=chartBase("financeChart");
  if(canvas&&window.Chart){
    if(financeChart)financeChart.destroy();
    const days=[-6,-5,-4,-3,-2,-1,0];
    financeChart=new Chart(canvas,{type:"bar",data:{labels:days.map(d=>formatDate(shiftDate(d),{weekday:"short"})),datasets:[{label:"Encaissements",data:days.map(d=>state.sales.filter(s=>s.date===shiftDate(d)).reduce((s,x)=>s+x.paid,0)),backgroundColor:"#4c1d95",borderRadius:5},{label:"Créances",data:days.map(d=>{const ss=state.sales.filter(s=>s.date===shiftDate(d));return ss.reduce((s,x)=>s+(x.quantity*x.price-x.paid),0)}),backgroundColor:"#f59e0b",borderRadius:5}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"bottom"}},scales:{x:{grid:{display:false},border:{display:false}},y:{beginAtZero:true,grid:{color:"#efefed"},border:{display:false}}}}});
  }
}

function renderReports() {
  const period=document.getElementById("reportPeriod")?.value||"30d";
  const sales=filteredByPeriod(state.sales,period);
  const production=filteredByPeriod(state.production,period);
  const revenue=sales.reduce((s,x)=>s+x.quantity*x.price,0);
  const expense=production.reduce((s,p)=>s+p.expense,0);
  const qty=production.reduce((s,p)=>s+p.quantity,0);
  document.getElementById("reportSummary").innerHTML=summaryCards([["Ventes analysées",fmt(sales.length)],["Revenu",money(revenue)],["Unités produites",`${fmt(qty)} unités`],["Dépenses",money(expense)]]);
  document.getElementById("reportList").innerHTML=`
    <div class="toggle-row"><div><strong>Rapport quotidien</strong><br><span style="color:#71717a">Performance du jour</span></div><button class="btn btn-secondary" onclick="exportCSV('journalier')">Exporter toutes les ventes</button></div>
    <div class="toggle-row"><div><strong>Rapport hebdomadaire</strong><br><span style="color:#71717a">7 derniers jours</span></div><button class="btn btn-secondary" onclick="exportCSV('hebdomadaire')">Exporter toutes les ventes</button></div>
    <div class="toggle-row"><div><strong>Rapport mensuel</strong><br><span style="color:#71717a">30 derniers jours</span></div><button class="btn btn-secondary" onclick="exportCSV('mensuel')">Exporter toutes les ventes</button></div>`;
  const canvas=chartBase("reportChart");
  if(canvas&&window.Chart){
    if(reportChart)reportChart.destroy();
    const recent=[-6,-5,-4,-3,-2,-1,0];
    reportChart=new Chart(canvas,{type:"line",data:{labels:recent.map(d=>formatDate(shiftDate(d),{weekday:"short"})),datasets:[{label:"Ventes (HTG)",data:recent.map(d=>state.sales.filter(s=>s.date===shiftDate(d)).reduce((s,x)=>s+x.quantity*x.price,0)),borderColor:"#4c1d95",backgroundColor:"rgba(76,29,149,.07)",fill:true,tension:.35},{label:"Dépenses de production (HTG)",data:recent.map(d=>state.production.filter(p=>p.date===shiftDate(d)).reduce((s,x)=>s+x.expense,0)),borderColor:"#f59e0b",tension:.35}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"bottom"}},scales:{x:{grid:{display:false},border:{display:false}},y:{beginAtZero:true,grid:{color:"#efefed"},border:{display:false}}}}});
  }
}

window.receiveSalePayment=id=>{
  const s=state.sales.find(x=>x.id===id);if(!s)return;
  s.paid=s.quantity*s.price;
  const d=state.deliveries.find(x=>x.saleId===s.id);
  if(d)d.paid=Math.max(d.paid,s.paid);
  saveAndRefresh("Paiement encaissé");
};
window.receiveDeliveryPayment=id=>{
  const d=state.deliveries.find(x=>x.id===id);if(!d)return;
  d.paid=deliveryTotal(d);
  const s=state.sales.find(x=>x.id===d.saleId);
  if(s)s.paid=Math.max(s.paid,d.paid);
  saveAndRefresh("Paiement encaissé");
};

function formatDate(date, options) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", options||{day:"2-digit",month:"short",year:"numeric"});
}
function exportCSV(scope) {
  let rows=[["Date","Description","Revendeur","Quantité","Montant HTG","Payé HTG","Statut"]];
  state.sales.forEach(s=>rows.push([s.date,"Vente Ti Karol",resellerName(s.resellerId),s.quantity,s.quantity*s.price,s.paid,saleStatus(s)]));
  const csv=rows.map(r=>r.map(v=>`"${String(v).replaceAll('"','""')}"`).join(",")).join("\n");
  const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=`ti-karol-${scope}-${todayStr()}.csv`;a.click();URL.revokeObjectURL(url);
  toast("Rapport exporté");
}
window.exportCSV=exportCSV;

function exportBackup() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json;charset=utf-8" });
  downloadBlob(blob, `ti-karol-sauvegarde-${todayStr()}.json`);
  toast("Sauvegarde JSON exportée");
}
function importBackup(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    let imported;
    try {
      imported = JSON.parse(reader.result);
    } catch (error) {
      toast(`Fichier JSON illisible : ${error.message}`);
      event.target.value = "";
      return;
    }
    if (!isValidData(imported)) {
      toast("Ce fichier ne contient pas une sauvegarde Ti Karol valide.");
      event.target.value = "";
      return;
    }
    if (!confirm("Importer cette sauvegarde et remplacer toutes les données actuelles? Exportez d'abord une sauvegarde JSON depuis Paramètres si vous souhaitez conserver les données actuelles.")) {
      event.target.value = "";
      return;
    }
    const previousState = state;
    state = imported;
    if (!saveAndRefresh("Sauvegarde importée")) {
      state = previousState;
      renderAll();
    }
    event.target.value = "";
  });
  reader.addEventListener("error", () => {
    toast("Impossible de lire le fichier de sauvegarde.");
    event.target.value = "";
  });
  reader.readAsText(file);
}
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
function labelTableCells() {
  document.querySelectorAll(".table-wrap table").forEach(table => {
    const labels = [...table.querySelectorAll("thead th")].map(th => th.textContent.trim());
    table.querySelectorAll("tbody tr").forEach(row => {
      [...row.cells].forEach((cell, index) => {
        if (labels[index]) cell.dataset.label = labels[index];
      });
    });
  });
}
function toast(message) {
  const el=document.createElement("div");el.className="toast";el.textContent=message;
  document.getElementById("toastStack").appendChild(el);
  setTimeout(()=>el.remove(),3200);
}

window.addEventListener("DOMContentLoaded", init);
