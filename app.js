const STORAGE_KEY = "tiKarolDemoV2";
const todayStr = () => new Date().toISOString().slice(0, 10);
const shiftDate = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};
const fmt = (n) => Math.round(Number(n || 0)).toLocaleString("fr-FR");
const money = (n) => `${fmt(n)} HTG`;

const demoData = () => ({
  settings: { businessName: "Atelier principal", currency: "HTG", goal: 1500, price: 14, costPerUnit: 7.5, stockAlert: 300 },
  resellers: [
    { id: 1, name: "Boutique Nadege", phone: "+509 36 22 18 70", address: "Rue Lamarre", zone: "Port-au-Prince" },
    { id: 2, name: "Marché Drouillard", phone: "+509 38 14 90 21", address: "Grand'rue", zone: "Drouillard" },
    { id: 3, name: "Épicerie Carole", phone: "+509 31 45 67 10", address: "Rue des Miracles", zone: "Pétion-Ville" },
    { id: 4, name: "Kiosque Junior", phone: "+509 37 90 12 44", address: "Place Boyer", zone: "Pétion-Ville" },
    { id: 5, name: "Dépot Madisson", phone: "+509 34 51 28 63", address: "Delmas 31", zone: "Delmas" }
  ],
  sales: [
    { id: 101, date: shiftDate(0), resellerId: 1, quantity: 180, price: 14, paid: 2520, paymentMethod: "MonCash" },
    { id: 102, date: shiftDate(0), resellerId: 2, quantity: 240, price: 14, paid: 2100, paymentMethod: "Espèces" },
    { id: 103, date: shiftDate(-1), resellerId: 3, quantity: 160, price: 14, paid: 2240, paymentMethod: "Espèces" },
    { id: 104, date: shiftDate(-2), resellerId: 4, quantity: 210, price: 14, paid: 1800, paymentMethod: "NatCash" },
    { id: 105, date: shiftDate(-3), resellerId: 5, quantity: 195, price: 14, paid: 2730, paymentMethod: "Banque" },
    { id: 106, date: shiftDate(-5), resellerId: 1, quantity: 220, price: 14, paid: 3080, paymentMethod: "MonCash" },
    { id: 107, date: shiftDate(-8), resellerId: 2, quantity: 175, price: 14, paid: 2450, paymentMethod: "Espèces" }
  ],
  deliveries: [
    { id: 201, date: shiftDate(0), resellerId: 1, quantity: 180, price: 14, paid: 2520 },
    { id: 202, date: shiftDate(0), resellerId: 2, quantity: 240, price: 14, paid: 2100 },
    { id: 203, date: shiftDate(-1), resellerId: 3, quantity: 160, price: 14, paid: 2240 },
    { id: 204, date: shiftDate(-2), resellerId: 4, quantity: 210, price: 14, paid: 1800 },
    { id: 205, date: shiftDate(-3), resellerId: 5, quantity: 195, price: 14, paid: 2730 }
  ],
  production: [
    { id: 301, date: shiftDate(0), quantity: 1320, expense: 9900 },
    { id: 302, date: shiftDate(-1), quantity: 1460, expense: 10950 },
    { id: 303, date: shiftDate(-2), quantity: 1280, expense: 9600 },
    { id: 304, date: shiftDate(-3), quantity: 1540, expense: 11550 },
    { id: 305, date: shiftDate(-4), quantity: 1410, expense: 10575 }
  ],
  stockMovements: [
    { id: 401, date: shiftDate(0), type: "out", quantity: 420, reason: "Livraisons du jour" },
    { id: 402, date: shiftDate(0), type: "in", quantity: 1320, reason: "Production du jour" },
    { id: 403, date: shiftDate(-1), type: "out", quantity: 380, reason: "Livraisons" },
    { id: 404, date: shiftDate(-2), type: "adjustment", quantity: 20, reason: "Inventaire physique" }
  ]
});

let state = loadState();
let salesChart, productionChart, financeChart, reportChart;
let activePeriod = "today";
let salesChartMode = "revenue";
let salesStatusFilter = "all";
let deliveryStatusFilter = "all";

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved) return saved;
  } catch (_) {}
  const data = demoData();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  return data;
}
function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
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
  populateResellerOptions();
  bindNavigation();
  bindModals();
  bindForms();
  bindSearch();
  bindFilters();
  bindGlobalActions();
  setInitialDates();
  renderAll();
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
  document.querySelectorAll(".nav-item").forEach(btn => btn.addEventListener("click", () => document.getElementById("sidebar").classList.remove("open")));
}
function navigate(view) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById(view)?.classList.add("active");
  document.querySelectorAll(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.view === view));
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
    if (map[active]) openModal(map[active]);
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
    state.sales.unshift({ id: Date.now(), date: fd.get("date"), resellerId: Number(fd.get("resellerId")), quantity, price, paid, paymentMethod: fd.get("paymentMethod") });
    state.deliveries.unshift({ id: Date.now(), date: fd.get("date"), resellerId: Number(fd.get("resellerId")), quantity, price, paid });
    adjustStock(-quantity, "Sortie pour vente");
    saveAndRefresh("Vente enregistrée");
    e.target.reset();
    closeModals();
  });
  document.getElementById("deliveryForm").addEventListener("submit", e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const quantity = Number(fd.get("quantity")), price = Number(fd.get("price")), paid = Math.min(Number(fd.get("paid")), quantity * price);
    state.deliveries.unshift({ id: Date.now(), date: fd.get("date"), resellerId: Number(fd.get("resellerId")), quantity, price, paid });
    adjustStock(-quantity, "Livraison enregistrée");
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
    adjustStock(quantity, "Production enregistrée");
    saveAndRefresh("Production enregistrée");
    e.target.reset();
    closeModals();
  });
  document.getElementById("stockForm").addEventListener("submit", e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    let quantity = Number(fd.get("quantity"));
    if (fd.get("type") === "out") quantity = -quantity;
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
  document.querySelectorAll(".switch").forEach(sw => sw.addEventListener("click", () => sw.classList.toggle("on")));
}
function closeModals() { document.querySelectorAll(".modal-backdrop").forEach(m => m.classList.remove("open")); }
function adjustStock(delta, reason) {
  state.stockMovements.unshift({ id: Date.now(), date: todayStr(), type: delta >= 0 ? "in" : "out", quantity: Math.abs(delta), reason });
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
  document.querySelectorAll("#saleForm select[name=resellerId], #deliveryForm select[name=resellerId]").forEach(select => {
    select.innerHTML = state.resellers.map(r => `<option value="${r.id}">${r.name}</option>`).join("");
  });
  document.querySelector('#saleForm input[name="price"]').value = state.settings.price;
  document.querySelector('#deliveryForm input[name="price"]').value = state.settings.price;
}

function saveAndRefresh(message) {
  saveState();
  setInitialDates();
  populateResellerOptions();
  renderAll();
  toast(message);
  if (window.lucide) lucide.createIcons();
}
function populateResellerOptions() {
  document.querySelectorAll("#saleForm select[name=resellerId], #deliveryForm select[name=resellerId]").forEach(select => {
    select.innerHTML = state.resellers.map(r => `<option value="${r.id}">${r.name}</option>`).join("");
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
  const profit = collected - expense;
  document.getElementById("kpiGrid").innerHTML = `
    ${kpi("Chiffre d'affaires", money(revenue), "12,4 %", "positive", "circle-dollar-sign")}
    ${kpi("Encaissements", money(collected), "8,1 %", "positive", "banknote")}
    ${kpi("Créances", money(debt), "À recouvrer", "negative", "hand-coins")}
    ${kpi("Bénéfice net estimé", money(profit), "Après dépenses", "", "chart-no-axes-combined")}`;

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
    ["truck", "Nouvelle livraison enregistrée", "Boutique Nadege", "Aujourd'hui"],
    ["banknote", "Paiement reçu", "Marché Drouillard", "Hier"],
    ["users", "Nouveau revendeur ajouté", "Épicerie Carole", "Il y a 2j"],
    ["factory", "Production mise à jour", `${fmt(produced)} unités`, "Aujourd'hui"]
  ];
  document.getElementById("activityFeed").innerHTML = activities.map(a => `<div class="activity-item"><div class="activity-icon"><i data-lucide="${a[0]}"></i></div><div><strong>${a[1]}</strong><span>${a[2]}</span></div><time>${a[3]}</time></div>`).join("");

  const rankings = state.resellers.map(r => {
    const sales = state.sales.filter(s => s.resellerId === r.id);
    return { ...r, qty: sales.reduce((sum,s)=>sum+s.quantity,0), paid: sales.reduce((sum,s)=>sum+s.paid,0) };
  }).sort((a,b) => b.qty-a.qty).slice(0,4);
  document.getElementById("topResellers").innerHTML = rankings.map((r,i) => `<div class="rank-item"><div class="rank-num">${i+1}</div><div><strong>${r.name}</strong><span>${fmt(r.qty)} unités</span></div><div class="rank-value"><strong>${money(r.paid)}</strong></div></div>`).join("");

  const stock = getStock();
  document.getElementById("stockOverview").innerHTML = `
    <div class="objective-stats"><div class="objective-stat"><strong>${fmt(stock)} unités</strong><span>Stock disponible</span></div><div class="objective-stat"><strong class="${stock < state.settings.stockAlert ? "negative":""}">${stock < state.settings.stockAlert ? "Alerte" : "Stable"}</strong><span>Niveau actuel</span></div><div class="objective-stat"><strong>${fmt(state.settings.stockAlert)} unités</strong><span>Seuil d'alerte</span></div></div>`;

  document.getElementById("recentTransactions").innerHTML = state.sales.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5).map(s => `<tr><td>${formatDate(s.date)}</td><td>Vente Tikawol</td><td>${resellerName(s.resellerId)}</td><td><strong>${money(s.quantity*s.price)}</strong></td><td>${statusBadge(saleStatus(s))}</td></tr>`).join("");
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
  document.getElementById("salesBody").innerHTML = sales.map(s => `<tr><td>${formatDate(s.date)}</td><td>Tikawol</td><td>${resellerName(s.resellerId)}</td><td>${fmt(s.quantity)}</td><td><strong>${money(s.quantity*s.price)}</strong></td><td>${money(s.paid)}</td><td>${statusBadge(saleStatus(s))}</td><td>${saleStatus(s)!=="paid"?`<button class="btn btn-secondary" onclick="receiveSalePayment(${s.id})">Encaisser</button>`:""}</td></tr>`).join("") || emptyRow(8);
  renderDeliveriesTable();
  renderResellers();
  if (window.lucide) lucide.createIcons();
}
function summaryCards(items) { return items.map(i=>`<div class="summary-card"><span>${i[0]}</span><strong>${i[1]}</strong></div>`).join(""); }
function emptyRow(cols) { return `<tr><td colspan="${cols}" class="empty-state">Aucune donnée trouvée.</td></tr>`; }

function renderProduction() {
  const quantity = state.production.reduce((sum,p)=>sum+p.quantity,0);
  const expense = state.production.reduce((sum,p)=>sum+p.expense,0);
  const today = state.production.find(p=>p.date===todayStr())?.quantity || 0;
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
  document.getElementById("stockBody").innerHTML = state.stockMovements.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(m => `<tr><td>${formatDate(m.date)}</td><td><span class="badge ${m.type==="out"?"badge-pending":m.type==="in"?"badge-paid":"badge-warning"}">${labels[m.type]}</span></td><td>Tikawol</td><td>${fmt(m.quantity)}</td><td>${m.reason}</td></tr>`).join("") || emptyRow(5);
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
    return `<tr><td>${formatDate(d.date)}</td><td>${resellerName(d.resellerId)}</td><td>${fmt(d.quantity)}</td><td>${money(total)}</td><td>${money(d.paid)}</td><td><strong>${money(rest)}</strong></td><td>${statusBadge(deliveryStatus(d))}</td><td>${rest>0?`<button class="btn btn-secondary" onclick="receiveDeliveryPayment(${d.id})">Encaisser</button>`:""}</td></tr>`;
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
    return `<tr><td><strong>${r.name}</strong><br><span style="color:#71717a">${r.zone||"—"}</span></td><td>${r.phone}</td><td>${fmt(b.qty)}</td><td>${money(b.total)}</td><td>${money(b.paid)}</td><td><strong>${money(b.balance)}</strong></td><td><button class="btn btn-secondary" onclick="editReseller(${r.id})">Modifier</button></td></tr>`;
  }).join("") || emptyRow(7);
}
function resellerBalance(id) {
  const sales = state.sales.filter(s=>s.resellerId===id);
  const deliveries = state.deliveries.filter(d=>d.resellerId===id);
  const qty=sales.length?sales.reduce((s,x)=>s+x.quantity,0):deliveries.reduce((s,x)=>s+x.quantity,0);
  const total=sales.length?sales.reduce((s,x)=>s+x.quantity*x.price,0):deliveries.reduce((s,x)=>s+deliveryTotal(x),0);
  const paid=sales.length?sales.reduce((s,x)=>s+x.paid,0):deliveries.reduce((s,x)=>s+x.paid,0);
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
  const operatingExpense=productionExpense*0.18;
  const profit=collected-productionExpense-operatingExpense;
  document.getElementById("financeSummary").innerHTML=summaryCards([["Revenu total",money(revenue)],["Encaissements",money(collected)],["Créances",money(debt)],["Bénéfice net",money(profit)]]);
  document.getElementById("financeBreakdown").innerHTML=`
    <div class="objective-stats"><div class="objective-stat"><strong>${money(productionExpense)}</strong><span>Dépenses de production</span></div><div class="objective-stat"><strong>${money(operatingExpense)}</strong><span>Dépenses opérationnelles</span></div><div class="objective-stat"><strong>${money(debt)}</strong><span>Créances clients</span></div><div class="objective-stat"><strong>${money(profit)}</strong><span>Bénéfice net estimé</span></div></div>`;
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
    <div class="toggle-row"><div><strong>Rapport quotidien</strong><br><span style="color:#71717a">Performance du jour</span></div><button class="btn btn-secondary" onclick="exportCSV('journalier')">Exporter</button></div>
    <div class="toggle-row"><div><strong>Rapport hebdomadaire</strong><br><span style="color:#71717a">7 derniers jours</span></div><button class="btn btn-secondary" onclick="exportCSV('hebdomadaire')">Exporter</button></div>
    <div class="toggle-row"><div><strong>Rapport mensuel</strong><br><span style="color:#71717a">30 derniers jours</span></div><button class="btn btn-secondary" onclick="exportCSV('mensuel')">Exporter</button></div>`;
  const canvas=chartBase("reportChart");
  if(canvas&&window.Chart){
    if(reportChart)reportChart.destroy();
    const recent=[-6,-5,-4,-3,-2,-1,0];
    reportChart=new Chart(canvas,{type:"line",data:{labels:recent.map(d=>formatDate(shiftDate(d),{weekday:"short"})),datasets:[{label:"Ventes",data:recent.map(d=>state.sales.filter(s=>s.date===shiftDate(d)).reduce((s,x)=>s+x.quantity*x.price,0)),borderColor:"#4c1d95",backgroundColor:"rgba(76,29,149,.07)",fill:true,tension:.35},{label:"Production",data:recent.map(d=>state.production.filter(p=>p.date===shiftDate(d)).reduce((s,x)=>s+x.quantity*state.settings.price*.7,0)),borderColor:"#f59e0b",tension:.35}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"bottom"}},scales:{x:{grid:{display:false},border:{display:false}},y:{beginAtZero:true,grid:{color:"#efefed"},border:{display:false}}}}});
  }
}

window.receiveSalePayment=id=>{
  const s=state.sales.find(x=>x.id===id);if(!s)return;
  s.paid=s.quantity*s.price;
  const d=state.deliveries.find(x=>x.resellerId===s.resellerId&&x.date===s.date);
  if(d)d.paid=Math.max(d.paid,s.paid);
  saveAndRefresh("Paiement encaissé");
};
window.receiveDeliveryPayment=id=>{
  const d=state.deliveries.find(x=>x.id===id);if(!d)return;
  d.paid=deliveryTotal(d);
  const s=state.sales.find(x=>x.resellerId===d.resellerId&&x.date===d.date);
  if(s)s.paid=Math.max(s.paid,d.paid);
  saveAndRefresh("Paiement encaissé");
};

function formatDate(date, options) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", options||{day:"2-digit",month:"short",year:"numeric"});
}
function exportCSV(scope) {
  let rows=[["Date","Description","Revendeur","Quantité","Montant HTG","Payé HTG","Statut"]];
  state.sales.forEach(s=>rows.push([s.date,"Vente Tikawol",resellerName(s.resellerId),s.quantity,s.quantity*s.price,s.paid,saleStatus(s)]));
  const csv=rows.map(r=>r.map(v=>`"${String(v).replaceAll('"','""')}"`).join(",")).join("\n");
  const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=`ti-karol-${scope}-${todayStr()}.csv`;a.click();URL.revokeObjectURL(url);
  toast("Rapport exporté");
}
window.exportCSV=exportCSV;
function toast(message) {
  const el=document.createElement("div");el.className="toast";el.textContent=message;
  document.getElementById("toastStack").appendChild(el);
  setTimeout(()=>el.remove(),3200);
}

window.addEventListener("DOMContentLoaded", init);
