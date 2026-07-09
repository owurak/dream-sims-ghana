let currentUser = null;
let currentPage = 'dashboard';
let categories = [];
let suppliers = [];
let _currentReportData = null;
let productFilterCategory = 'all';




function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ========== TOAST NOTIFICATIONS (TOP-CENTER) ==========
function toast(message, type) {
  type = type || 'info';
  const stack = document.getElementById('toast-stack');
  if (!stack) { window.__nativeAlert ? window.__nativeAlert(message) : console.log(message); return; }
  const icons = { success: '✅', error: '⛔', warn: '⚠️', info: 'ℹ️' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span class="toast-icon">${icons[type] || icons.info}</span><span class="toast-msg"></span><span class="toast-close">✕</span>`;
  el.querySelector('.toast-msg').innerText = message;
  const remove = () => { el.classList.add('hide'); setTimeout(() => el.remove(), 200); };
  el.querySelector('.toast-close').onclick = remove;
  stack.appendChild(el);
  setTimeout(remove, 4500);
}

// Safety net only: every call site in this file now calls toast(msg, type) explicitly
// with an intentional type. This override just catches any stray alert() calls we
// missed (or future ones), so they don't fall back to a native browser dialog.
// Since we can't know the intent of an unclassified message, it defaults to 'info'
// rather than guessing from keywords.
window.__nativeAlert = window.alert;
window.alert = function (message) {
  toast(String(message), 'info');
};

function getModalBody() {
  return document.getElementById('modalBody');
}

function formatDate(d) {
  if (!d) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth()+1).padStart(2,'0');
  const dd = String(d.getDate()).padStart(2,'0');
  return `${yyyy}-${mm}-${dd}`;
}

// ========== PAGINATION HELPERS ==========
function paginateArray(array, page, pageSize) {
  const start = (page - 1) * pageSize;
  return array.slice(start, start + pageSize);
}

function renderPaginationBar(currentPage, totalItems, pageSize, gotoFnName) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalPages <= 1) return '';
  const from = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const to = Math.min(currentPage * pageSize, totalItems);
  return `
    <div class="pagination-bar" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 4px;flex-wrap:wrap;">
      <span style="color:#76829b;font-size:13px;">Showing ${from}–${to} of ${totalItems}</span>
      <div style="display:flex;align-items:center;gap:8px;">
        <button ${currentPage <= 1 ? 'disabled' : ''} onclick="${gotoFnName}(${currentPage - 1})"
          style="padding:6px 12px;border-radius:6px;border:1px solid #dfe4ee;background:${currentPage <= 1 ? '#f2f4f8' : 'white'};cursor:${currentPage <= 1 ? 'not-allowed' : 'pointer'};">‹ Prev</button>
        <span style="font-size:13px;color:#1F3864;font-weight:600;">Page ${currentPage} of ${totalPages}</span>
        <button ${currentPage >= totalPages ? 'disabled' : ''} onclick="${gotoFnName}(${currentPage + 1})"
          style="padding:6px 12px;border-radius:6px;border:1px solid #dfe4ee;background:${currentPage >= totalPages ? '#f2f4f8' : 'white'};cursor:${currentPage >= totalPages ? 'not-allowed' : 'pointer'};">Next ›</button>
      </div>
    </div>`;
}

// ========== LOGIN ==========
const REMEMBERED_EMAILS_KEY = 'sims_remembered_emails';

function getRememberedEmails() {
  try {
    return JSON.parse(localStorage.getItem(REMEMBERED_EMAILS_KEY) || '[]');
  } catch (e) { return []; }
}

function saveRememberedEmail(email) {
  if (!email) return;
  let emails = getRememberedEmails().filter(e => e.toLowerCase() !== email.toLowerCase());
  emails.unshift(email);
  emails = emails.slice(0, 6);
  localStorage.setItem(REMEMBERED_EMAILS_KEY, JSON.stringify(emails));
}

function removeRememberedEmail(email, evt) {
  if (evt) evt.stopPropagation();
  const emails = getRememberedEmails().filter(e => e.toLowerCase() !== email.toLowerCase());
  localStorage.setItem(REMEMBERED_EMAILS_KEY, JSON.stringify(emails));
  renderEmailDropdown();
}

function getInitials(email) {
  const name = email.split('@')[0];
  return name.slice(0, 2).toUpperCase();
}

function renderEmailDropdown() {
  const dropdown = document.getElementById('emailDropdown');
  if (!dropdown) return;
  const emails = getRememberedEmails();
  if (!emails.length) { dropdown.classList.remove('show'); dropdown.innerHTML = ''; return; }
  dropdown.innerHTML = `
    <div class="email-dropdown-hint">Recent accounts</div>
    ${emails.map(e => `
      <div class="email-dropdown-item" onmousedown="event.preventDefault(); selectRememberedEmail('${e.replace(/'/g, "\\'")}')">
        <div class="avatar">${getInitials(e)}</div>
        <span class="email-text">${e}</span>
        <span class="remove-email" onmousedown="event.preventDefault(); event.stopPropagation();" onclick="removeRememberedEmail('${e.replace(/'/g, "\\'")}', event)">&times;</span>
      </div>`).join('')}`;
}

function selectRememberedEmail(email) {
  document.getElementById('email').value = email;
  document.getElementById('emailDropdown').classList.remove('show');
  document.getElementById('password').focus();
}

function togglePasswordVisibility() {
  const pwInput = document.getElementById('password');
  const btn = document.getElementById('togglePasswordBtn');
  if (pwInput.type === 'password') {
    pwInput.type = 'text';
    btn.textContent = '🙈';
  } else {
    pwInput.type = 'password';
    btn.textContent = '👁️';
  }
}

function toggleEmailDropdown(show) {
  const dropdown = document.getElementById('emailDropdown');
  if (!dropdown) return;
  if (show && getRememberedEmails().length) {
    renderEmailDropdown();
    dropdown.classList.add('show');
  } else if (!show) {
    setTimeout(() => dropdown.classList.remove('show'), 150);
  }
}

function login() {
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  const loginBtn = document.getElementById('loginBtn');
  const msgEl = document.getElementById('loginMessage');
  if (loginBtn) { loginBtn.disabled = true; loginBtn.innerText = 'Signing in...'; }
  if (msgEl) msgEl.innerText = '';
  window.electronAPI.login(email, password).then(result => {
    if (result.success) {
      currentUser = result.user;
      saveRememberedEmail(email);
      sessionStorage.setItem('currentUser', JSON.stringify(result.user));
      window.currentUserId = result.user.id;
      document.getElementById('sidebar-user').innerText = `${result.user.full_name} (${result.user.role})`;
      document.getElementById('sidebar').style.display = 'flex';
      document.getElementById('topbar-header').style.display = 'flex';
      if (result.user.role === 'ADMIN') {
        document.getElementById('nav-users').style.display = 'block';
        document.getElementById('nav-settings').style.display = 'block';
        document.getElementById('nav-audit').style.display = 'block';
      } else {
        document.getElementById('nav-users').style.display = 'none';
        document.getElementById('nav-settings').style.display = 'none';
        document.getElementById('nav-audit').style.display = 'none';
      }
      loadNotifications();
      checkShiftStatus();
    } else {
      if (loginBtn) { loginBtn.disabled = false; loginBtn.innerText = 'Sign In'; }
      if (msgEl) msgEl.innerText = result.error;
    }
  }).catch(() => {
    if (loginBtn) { loginBtn.disabled = false; loginBtn.innerText = 'Sign In'; }
    if (msgEl) msgEl.innerText = 'Something went wrong. Please try again.';
  });
}

function logout() {
  sessionStorage.removeItem('currentUser');
  window.electronAPI.logout().finally(() => window.location.reload());
}

window.electronAPI.onSessionExpired(() => {
  sessionStorage.clear();
  toast('Your session expired due to inactivity. Please sign in again.', 'warn');
  window.location.reload();
});

function showPage(page) {
  currentPage = page;
  const titleEl = document.getElementById('view-title');
  if (titleEl) titleEl.innerText = page.replace(/([A-Z])/g, ' $1').toUpperCase();
  document.querySelectorAll('.sidebar a').forEach(a => a.classList.remove('active'));
  const navEl = document.getElementById('nav-' + page);
  if (navEl) navEl.classList.add('active');
  const renderers = {
    dashboard: renderDashboard, products: renderProducts, categories: renderCategories,
    suppliers: renderSuppliers, customers: renderCustomers, purchases: renderPurchases, purchaseOrders: renderPurchaseOrders,
    sales: renderSales, reports: renderReports, zReport: renderZReport, users: renderUsers,
    adjustments: renderAdjustments, audit: renderAudit, settings: renderSettings,
    salesHistory: renderSalesHistory
  };
  const renderFn = renderers[page];
  if (renderFn) {
    Promise.resolve(renderFn()).catch(err => {
      console.error(`Error rendering page "${page}":`, err);
      toast('Error loading page: ' + (err.message || err), 'error');
    });
  }
}

// ========== DASHBOARD ==========
async function renderDashboard() {
  const content = document.getElementById('content');
  content.innerHTML = `
    <div class="page-shell">
      <div class="page-header"><h2>Dashboard</h2></div>
      <div class="loading-state"><div class="loading-spinner"></div><div>Loading dashboard insights…</div></div>
    </div>`;

  try {
    const todayDateStr = formatDate(new Date());

    const [products, sales, purchases, lowStock, bestSellers, todayZReport] = await Promise.all([
      window.electronAPI.getProducts(),
      window.electronAPI.getSales(),
      window.electronAPI.getPurchases(),
      window.electronAPI.getLowStock(),
      window.electronAPI.getBestSellers(7, 5),
      window.electronAPI.getDailyZReport(todayDateStr)
    ]);

    const totalValue = products.reduce((sum, p) => sum + (Number(p.cost_price || 0) * Number(p.quantity || 0)), 0);
    const todayProfit = Number(todayZReport?.data?.netProfit || 0);
    const recentTransactions = [...sales.slice(0, 5), ...purchases.slice(0, 5)]
      .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
      .slice(0, 10);

    content.innerHTML = `
      <div class="page-shell">
        <div class="page-header"><h2>Dashboard</h2></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin-bottom:20px;">
          <div class="panel-card"><h3 style="color:#2E5FAC;">GHS ${todayProfit.toFixed(2)}</h3><p style="color:#76829b;">Today's Profit</p></div>
          <div class="panel-card"><h3 style="color:#2E5FAC;">${products.length}</h3><p style="color:#76829b;">Total Products</p></div>
          <div class="panel-card"><h3 style="color:#2E5FAC;">GHS ${totalValue.toFixed(2)}</h3><p style="color:#76829b;">Inventory Value</p></div>
          <div class="panel-card"><h3 style="color:#2E5FAC;">${lowStock.length}</h3><p style="color:#76829b;">Low Stock Items</p></div>
        </div>
        <div style="display:grid;grid-template-columns:1.2fr 0.8fr;gap:16px;">
          <div class="panel-card">
            <h3 style="margin-bottom:10px;">Best-Selling Products</h3>
            <ul style="padding-left:18px; line-height:1.8;">
              ${bestSellers.length ? bestSellers.map(item => `<li>${item.name} — ${item.sold_qty} sold</li>`).join('') : '<li>No sales yet</li>'}
            </ul>
          </div>
          <div class="panel-card">
            <h3 style="margin-bottom:10px;">Recent Transactions</h3>
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${recentTransactions.length ? recentTransactions.map(item => `<div style="padding:8px 10px;background:#f8fbff;border-radius:8px;">${item.invoice_number ? `Sale ${item.invoice_number}` : `Stock-in ${item.invoice_number || item.id}`} • ${new Date(item.created_at).toLocaleString()}</div>`).join('') : '<div class="empty-state" style="min-height:auto;padding:16px;">No transactions yet</div>'}
            </div>
          </div>
        </div>
        <div class="dashboard-card profit-trend-card" style="margin-top:16px;">
          <h3 style="margin-bottom:10px;">Profit Trend (Last 30 Days)</h3>
          <div class="chart-container">
            <canvas id="profitTrendChart"></canvas>
          </div>
        </div>
      </div>`;

    renderProfitTrendChart();
  } catch (err) {
    content.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><strong>Unable to load dashboard</strong><div>${err.message || 'Please try again.'}</div></div>`;
  }
}

async function renderProfitTrendChart() {
  const canvas = document.getElementById('profitTrendChart');
  if (!canvas) return; // dashboard may have been navigated away from before this resolved

  if (typeof Chart === 'undefined') {
    console.error('Chart.js is not loaded — cannot render profit trend chart.');
    return;
  }

  const data = await window.electronAPI.getProfitTrend(30);

  const labels = data.map(d => {
    const dt = new Date(d.date);
    return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  });
  const profits = data.map(d => d.profit);

  const ctx = canvas.getContext('2d');

  if (window.profitChartInstance) {
    window.profitChartInstance.destroy();
  }

  window.profitChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Daily Profit',
        data: profits,
        backgroundColor: '#2E5FAC'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { beginAtZero: true }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });
}

// ========== PRODUCTS ==========
let productsPage = 1;
const PRODUCTS_PAGE_SIZE = 20;

async function renderProducts() {
  const content = document.getElementById('content');
  content.innerHTML = `
    <div class="page-shell">
      <div class="page-header"><h2>Products</h2><button onclick="showAddProductForm()">+ Add Product</button></div>
      <div class="loading-state"><div class="loading-spinner"></div><div>Preparing inventory…</div></div>
    </div>`;

  try {
    const products = await window.electronAPI.getProducts();
    categories = await window.electronAPI.getCategories();
    suppliers = await window.electronAPI.getSuppliers();
    const filteredProducts = productFilterCategory === 'all'
      ? products
      : products.filter(p => String(p.category_id || '') === String(productFilterCategory));

    const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PRODUCTS_PAGE_SIZE));
    if (productsPage > totalPages) productsPage = totalPages;
    const pageProducts = paginateArray(filteredProducts, productsPage, PRODUCTS_PAGE_SIZE);

    content.innerHTML = `
      <div class="page-shell">
        <div class="page-header"><h2>Products</h2><button onclick="showAddProductForm()">+ Add Product</button></div>
        <div style="display:flex; gap:12px; align-items:center; margin-bottom:16px; flex-wrap:wrap;">
          <label for="productCategoryFilter" style="font-weight:600; color:#1F3864;">Filter by Category</label>
          <select id="productCategoryFilter" onchange="applyProductCategoryFilter(this.value)" style="padding:8px 10px; border-radius:8px; border:1px solid #ccc; min-width:220px;">
            <option value="all" ${productFilterCategory === 'all' ? 'selected' : ''}>All Categories</option>
            ${categories.map(c => `<option value="${c.id}" ${String(productFilterCategory) === String(c.id) ? 'selected' : ''}>${c.name}</option>`).join('')}
          </select>
        </div>
        ${filteredProducts.length ? `
          <table>
            <thead><tr><th>SKU</th><th>Name</th><th>Category</th><th>Supplier</th><th>Cost (GHS)</th><th>Sell (GHS)</th><th>Qty</th><th>Reorder</th><th>Actions</th></tr></thead>
            <tbody>${pageProducts.map(p => `
              <tr><td>${p.sku}</td><td>${p.name}</td><td>${p.category_name || '-'}</td><td>${p.supplier_name || '-'}</td>
              <td>${p.cost_price?.toFixed(2)}</td><td>${p.selling_price?.toFixed(2)}</td><td>${p.quantity}</td><td>${p.reorder_level}</td>
              <td class="actions">
                <button class="btn-edit" onclick="showEditProductForm('${p.id}')">Edit</button>
                <button class="btn-delete" onclick="deleteProduct('${p.id}')">Delete</button>
                <button class="btn-print" onclick="printBarcode('${p.id}','${p.name.replace(/'/g,"\\'")}', '${p.sku}')">Barcode</button>
              </td></tr>`).join('')}
            </tbody></table>
          ${renderPaginationBar(productsPage, filteredProducts.length, PRODUCTS_PAGE_SIZE, 'gotoProductsPage')}
          ` : `<div class="empty-state"><div class="empty-icon">📦</div><strong>No products found</strong><div>Try changing the category filter or add a new product.</div></div>`}
      </div>`;
  } catch (err) {
    content.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><strong>Unable to load products</strong><div>${err.message || 'Please try again.'}</div></div>`;
  }
}

function gotoProductsPage(page) {
  productsPage = page;
  renderProducts();
}

function applyProductCategoryFilter(categoryId) {
  productFilterCategory = categoryId || 'all';
  productsPage = 1;
  renderProducts();
}

async function printBarcode(productId, productName, sku) {
  const { jsbarcode, qrcode } = await window.electronAPI.getBarcodeLibs();
  const printWindow = window.open('', '', 'width=400,height=300');
  printWindow.document.write(`
    <html><head><style>body{text-align:center;font-family:Arial;padding:20px;}button{margin-top:10px;padding:8px 16px;cursor:pointer;}@media print{button{display:none;}}</style></head><body>
      <h3>${escapeHtml(productName)}</h3><p>SKU: ${escapeHtml(sku)}</p>
      <div><svg id="barcodeSvg"></svg></div>
      <div id="qrDiv"></div>
      <button onclick="window.print()">Print Label</button>
      <script>${jsbarcode}<\/script>
      <script>${qrcode}<\/script>
      <script>JsBarcode("#barcodeSvg","${sku}",{width:2,height:60,displayValue:true});new QRCode(document.getElementById("qrDiv"),{text:"${productId}",width:100,height:100});<\/script>
    </body></html>
  `);
  printWindow.document.close();
}

function showAddProductForm() {
  const modal = document.getElementById('modal');
  const modalBody = getModalBody();
  const defaultBarcode = 'BC' + Date.now().toString().slice(-8);
  modalBody.innerHTML = `
    <h3>Add Product</h3>
    <label>SKU</label><input id="pSku">
    <label>Name*</label><input id="pName" required>
    <label>Category</label><select id="pCategory"><option value="">Select</option>${categories.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}</select>
    <label>Supplier</label><select id="pSupplier"><option value="">Select</option>${suppliers.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}</select>
    <label>Description</label><textarea id="pDesc"></textarea>
    <label>Cost Price (GHS)*</label><input id="pCost" type="number" step="0.01" required>
    <label>Selling Price (GHS)*</label><input id="pSell" type="number" step="0.01" required>
    <label>Quantity*</label><input id="pQty" type="number" value="0">
    <label>Reorder Level</label><input id="pReorder" type="number" value="10">
    <label>Barcode</label><input id="pBarcode" placeholder="Auto-generate or enter" value="${defaultBarcode}">
    <label>VAT Applicable</label><select id="pVat"><option value="1">Yes</option><option value="0">No</option></select>
    <div class="form-actions"><button class="btn-secondary" onclick="closeModal()">Cancel</button><button class="btn-primary" onclick="saveProduct()">Save</button></div>`;
  modal.classList.add('active');
  modal.offsetHeight;
}

async function showEditProductForm(productId) {
  const products = await window.electronAPI.getProducts();
  const product = products.find(p => p.id === productId);
  if (!product) { toast('Product not found', 'warn'); return; }

  const modal = document.getElementById('modal');
  const modalBody = getModalBody();
  modalBody.innerHTML = `
    <h3>Edit Product</h3>
    <label>SKU</label><input id="eSku" value="${product.sku || ''}">
    <label>Name*</label><input id="eName" value="${product.name}" required>
    <label>Category</label>
    <select id="eCategory">
      <option value="">Select</option>
      ${categories.map(c => `<option value="${c.id}" ${c.id === product.category_id ? 'selected' : ''}>${c.name}</option>`).join('')}
    </select>
    <label>Supplier</label>
    <select id="eSupplier">
      <option value="">Select</option>
      ${suppliers.map(s => `<option value="${s.id}" ${s.id === product.supplier_id ? 'selected' : ''}>${s.name}</option>`).join('')}
    </select>
    <label>Description</label><textarea id="eDesc">${product.description || ''}</textarea>
    <label>Cost Price (GHS)*</label><input id="eCost" type="number" step="0.01" value="${product.cost_price}" required>
    <label>Selling Price (GHS)*</label><input id="eSell" type="number" step="0.01" value="${product.selling_price}" required>
    <label>Quantity*</label><input id="eQty" type="number" value="${product.quantity}">
    <label>Reorder Level</label><input id="eReorder" type="number" value="${product.reorder_level}">
    <label>Barcode</label><input id="eBarcode" value="${product.barcode || ''}">
    <label>VAT Applicable</label>
    <select id="eVat">
      <option value="1" ${product.vat_applicable ? 'selected' : ''}>Yes</option>
      <option value="0" ${!product.vat_applicable ? 'selected' : ''}>No</option>
    </select>
    <div class="form-actions">
      <button class="btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn-primary" onclick="saveEditProduct('${productId}')">Save Changes</button>
    </div>`;
  modal.classList.add('active');
}

async function saveProduct() {
  const product = {
    sku: document.getElementById('pSku').value, name: document.getElementById('pName').value,
    category_id: document.getElementById('pCategory').value, supplier_id: document.getElementById('pSupplier').value,
    description: document.getElementById('pDesc').value, cost_price: parseFloat(document.getElementById('pCost').value),
    selling_price: parseFloat(document.getElementById('pSell').value), quantity: parseInt(document.getElementById('pQty').value),
    reorder_level: parseInt(document.getElementById('pReorder').value),
    barcode: document.getElementById('pBarcode').value || '', vat_applicable: parseInt(document.getElementById('pVat').value),
    userId: window.currentUserId
  };
  await window.electronAPI.addProduct(product);
  closeModal(); renderProducts();
}

async function saveEditProduct(productId) {
  const updatedProduct = {
    sku: document.getElementById('eSku').value,
    name: document.getElementById('eName').value,
    category_id: document.getElementById('eCategory').value,
    supplier_id: document.getElementById('eSupplier').value,
    description: document.getElementById('eDesc').value,
    cost_price: parseFloat(document.getElementById('eCost').value),
    selling_price: parseFloat(document.getElementById('eSell').value),
    quantity: parseInt(document.getElementById('eQty').value),
    reorder_level: parseInt(document.getElementById('eReorder').value),
    barcode: document.getElementById('eBarcode').value || '',
    vat_applicable: parseInt(document.getElementById('eVat').value)
  };

  const result = await window.electronAPI.updateProduct(productId, updatedProduct);
  if (result.error) {
    toast('Error: ' + result.error, 'error');
    return;
  }
  toast('Product updated successfully', 'success');
  closeModal();
  renderProducts();
}

async function deleteProduct(id) { if (confirm('Are you sure?')) { await window.electronAPI.deleteProduct(id); renderProducts(); } }

// ========== CATEGORIES ==========
async function renderCategories() {
  const list = await window.electronAPI.getCategories();
  document.getElementById('content').innerHTML = `
    <div class="page-header"><h2>Categories</h2><button class="btn-primary" onclick="showAddCategoryForm()">+ Add Category</button></div>
    <table><thead><tr><th>Name</th><th>Description</th><th>Actions</th></tr></thead>
    <tbody>${list.map(c => `<tr><td>${c.name}</td><td>${c.description || '-'}</td><td class="actions"><button class="btn-delete" onclick="deleteCategory('${c.id}')">🗑️ Delete</button></td></tr>`).join('')}</tbody></table>`;
}

function showAddCategoryForm() {
  const modal = document.getElementById('modal');
  const modalBody = getModalBody();
  modalBody.innerHTML = `<h3>Add Category</h3><label>Name*</label><input id="catName"><label>Description</label><textarea id="catDesc"></textarea>
    <div class="form-actions"><button class="btn-secondary" onclick="closeModal()">Cancel</button><button class="btn-primary" onclick="saveCategory()">Save</button></div>`;
  modal.classList.add('active');
  modal.offsetHeight;
}

async function saveCategory() {
  const name = document.getElementById('catName').value, desc = document.getElementById('catDesc').value;
  await window.electronAPI.addCategory(name, desc, window.currentUserId);
  closeModal(); renderCategories();
}

async function deleteCategory(id) {
  if (!confirm('Delete this category?')) return;
  const result = await window.electronAPI.deleteCategory(id);
  if (result.error) { toast('Error: '+result.error, 'error'); return; }
  renderCategories();
}

// ========== CUSTOMERS ==========
async function renderCustomers() {
  const content = document.getElementById('content');
  content.innerHTML = `
    <div class="page-shell">
      <div class="page-header"><h2>Customers</h2><button onclick="showAddCustomerForm()">+ Add Customer</button></div>
      <div class="loading-state"><div class="loading-spinner"></div><div>Loading customers…</div></div>
    </div>`;

  try {
    const list = await window.electronAPI.getCustomers();
    content.innerHTML = `
      <div class="page-shell">
        <div class="page-header"><h2>Customers</h2><button onclick="showAddCustomerForm()">+ Add Customer</button></div>
        ${list.length ? `
          <table><thead><tr><th>Name</th><th>Phone</th><th>Created</th><th>Actions</th></tr></thead>
          <tbody>${list.map(c => `<tr><td>${c.name}</td><td>${c.phone || '-'}</td><td>${c.created_at ? new Date(c.created_at).toLocaleDateString() : '-'}</td><td class="actions"><button class="btn-edit" onclick="showEditCustomerForm('${c.id}')">Edit</button><button class="btn-delete" onclick="deleteCustomer('${c.id}')">Delete</button></td></tr>`).join('')}</tbody></table>` : `<div class="empty-state"><div class="empty-icon">👤</div><strong>No customers yet</strong><div>Add your first customer to start building your CRM.</div></div>`}
      </div>`;
  } catch (err) {
    content.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><strong>Unable to load customers</strong><div>${err.message || 'Please try again.'}</div></div>`;
  }
}

function showAddCustomerForm() {
  const modal = document.getElementById('modal');
  const modalBody = getModalBody();
  modalBody.innerHTML = `<h3>Add Customer</h3><label>Name*</label><input id="custName"><label>Phone</label><input id="custPhone" type="tel">
    <div class="form-actions"><button class="btn-secondary" onclick="closeModal()">Cancel</button><button class="btn-primary" onclick="saveCustomer()">Save</button></div>`;
  modal.classList.add('active');
  modal.offsetHeight;
}

async function saveCustomer() {
  const customer = { name: document.getElementById('custName').value, phone: document.getElementById('custPhone').value, userId: window.currentUserId };
  await window.electronAPI.addCustomer(customer);
  closeModal(); renderCustomers();
}

async function showEditCustomerForm(customerId) {
  const customers = await window.electronAPI.getCustomers();
  const customer = customers.find(c => c.id === customerId);
  if (!customer) { toast('Customer not found', 'error'); return; }

  const modal = document.getElementById('modal');
  const modalBody = getModalBody();
  modalBody.innerHTML = `
    <h3>Edit Customer</h3>
    <label>Name*</label><input id="eCustName" value="${customer.name}" required>
    <label>Phone</label><input id="eCustPhone" type="tel" value="${customer.phone || ''}">
    <div class="form-actions">
      <button class="btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn-primary" onclick="saveEditCustomer('${customerId}')">Save Changes</button>
    </div>`;
  modal.classList.add('active');
}

async function saveEditCustomer(customerId) {
  const customer = { name: document.getElementById('eCustName').value, phone: document.getElementById('eCustPhone').value };
  await window.electronAPI.updateCustomer(customerId, customer);
  closeModal(); renderCustomers();
}

async function deleteCustomer(id) {
  if (!confirm('Delete this customer?')) return;
  await window.electronAPI.deleteCustomer(id);
  renderCustomers();
}

// ========== SUPPLIERS ==========
async function renderSuppliers() {
  const list = await window.electronAPI.getSuppliers();
  document.getElementById('content').innerHTML = `
    <div class="page-header"><h2>Suppliers</h2><button onclick="showAddSupplierForm()">+ Add Supplier</button></div>
    <table><thead><tr><th>Name</th><th>Contact</th><th>Phone</th><th>Email</th><th>Actions</th></tr></thead>
    <tbody>${list.map(s => `<tr><td>${s.name}</td><td>${s.contact_person || '-'}</td><td>${s.phone || '-'}</td><td>${s.email || '-'}</td><td class="actions"><button class="btn-edit" onclick="showEditSupplierForm('${s.id}')">Edit</button><button class="btn-delete" onclick="deleteSupplier('${s.id}')">Delete</button></td></tr>`).join('')}</tbody></table>`;
}

function showAddSupplierForm() {
  const modal = document.getElementById('modal');
  const modalBody = getModalBody();
  modalBody.innerHTML = `<h3>Add Supplier</h3><label>Name*</label><input id="supName"><label>Contact Person</label><input id="supContact"><label>Phone</label><input id="supPhone"><label>Email</label><input id="supEmail" type="email"><label>Address</label><textarea id="supAddress"></textarea>
    <div class="form-actions"><button class="btn-secondary" onclick="closeModal()">Cancel</button><button class="btn-primary" onclick="saveSupplier()">Save</button></div>`;
  modal.classList.add('active');
  modal.offsetHeight;
}

async function saveSupplier() {
  const supplier = { name: document.getElementById('supName').value, contact_person: document.getElementById('supContact').value, phone: document.getElementById('supPhone').value, email: document.getElementById('supEmail').value, address: document.getElementById('supAddress').value, userId: window.currentUserId };
  await window.electronAPI.addSupplier(supplier);
  closeModal(); renderSuppliers();
}

async function showEditSupplierForm(supplierId) {
  const suppliers = await window.electronAPI.getSuppliers();
  const supplier = suppliers.find(s => s.id === supplierId);
  if (!supplier) { toast('Supplier not found', 'error'); return; }

  const modal = document.getElementById('modal');
  const modalBody = getModalBody();
  modalBody.innerHTML = `
    <h3>Edit Supplier</h3>
    <label>Name*</label><input id="eSupName" value="${supplier.name}" required>
    <label>Contact Person</label><input id="eSupContact" value="${supplier.contact_person || ''}">
    <label>Phone</label><input id="eSupPhone" value="${supplier.phone || ''}">
    <label>Email</label><input id="eSupEmail" type="email" value="${supplier.email || ''}">
    <label>Address</label><textarea id="eSupAddress">${supplier.address || ''}</textarea>
    <div class="form-actions">
      <button class="btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn-primary" onclick="saveEditSupplier('${supplierId}')">Save Changes</button>
    </div>`;
  modal.classList.add('active');
  modal.offsetHeight;
}

async function saveEditSupplier(supplierId) {
  const supplier = {
    name: document.getElementById('eSupName').value,
    contact_person: document.getElementById('eSupContact').value,
    phone: document.getElementById('eSupPhone').value,
    email: document.getElementById('eSupEmail').value,
    address: document.getElementById('eSupAddress').value
  };

  const result = await window.electronAPI.updateSupplier(supplierId, supplier);
  if (result.error) {
    toast('Error: ' + result.error, 'error');
    return;
  }
  toast('Supplier updated successfully', 'success');
  closeModal();
  renderSuppliers();
}

async function deleteSupplier(id) {
  if (!confirm('Delete this supplier?')) return;
  const result = await window.electronAPI.deleteSupplier(id);
  if (result.error) { toast('Error: '+result.error, 'error'); return; }
  renderSuppliers();
}

// ========== PURCHASES ==========
async function renderPurchases() {
  const purchases = await window.electronAPI.getPurchases();
  const products = await window.electronAPI.getProducts();
  const suppliers = await window.electronAPI.getSuppliers();
  window._products = products; window._suppliers = suppliers;
  document.getElementById('content').innerHTML = `
    <div class="page-header"><h2>Stock-In (Purchases)</h2><button onclick="showAddPurchaseForm()">+ Record Stock-In</button></div>
    <table><thead><tr><th>Invoice</th><th>Product</th><th>Supplier</th><th>Qty</th><th>Cost (GHS)</th><th>Total (GHS)</th><th>Date</th><th>User</th></tr></thead>
    <tbody>${purchases.map(p => `<tr><td>${p.invoice_number}</td><td>${p.product_name}</td><td>${p.supplier_name || '-'}</td><td>${p.quantity}</td><td>${p.cost_price?.toFixed(2)}</td><td>${p.total_cost?.toFixed(2)}</td><td>${new Date(p.created_at).toLocaleDateString()}</td><td>${p.user_name || '-'}</td></tr>`).join('')}</tbody></table>`;
}

function showAddPurchaseForm() {
  const products = window._products || []; const suppliers = window._suppliers || [];
  const modal = document.getElementById('modal');
  const modalBody = getModalBody();
  modalBody.innerHTML = `<h3>Record Stock-In</h3>
    <label>Product*</label><select id="purchaseProduct"><option value="">Select</option>${products.map(p => `<option value="${p.id}">${p.name} (Qty: ${p.quantity})</option>`).join('')}</select>
    <label>Supplier*</label><select id="purchaseSupplier"><option value="">Select</option>${suppliers.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}</select>
    <label>Quantity*</label><input id="purchaseQty" type="number" min="1" value="1"><label>Cost Price (GHS)*</label><input id="purchaseCost" type="number" step="0.01">
    <label>Notes</label><textarea id="purchaseNotes"></textarea>
    <div class="form-actions"><button class="btn-secondary" onclick="closeModal()">Cancel</button><button class="btn-primary" onclick="savePurchase()">Record</button></div>`;
  modal.classList.add('active');
  modal.offsetHeight;
}

async function savePurchase() {
  const productId = document.getElementById('purchaseProduct').value;
  const supplierId = document.getElementById('purchaseSupplier').value;
  const quantity = parseInt(document.getElementById('purchaseQty').value);
  const costPrice = parseFloat(document.getElementById('purchaseCost').value);
  if (!productId || !supplierId || !quantity || !costPrice) { toast('Fill all fields', 'warn'); return; }
  const result = await window.electronAPI.createPurchase({ productId, supplierId, quantity, costPrice, notes: document.getElementById('purchaseNotes').value, userId: window.currentUserId });
  if (result.error) { toast('Error: '+result.error, 'error'); return; }
  toast('Stock-In recorded: '+result.invoiceNumber, 'success'); closeModal(); renderPurchases();
}

// ========== PURCHASE ORDERS ==========
async function renderPurchaseOrders() {
  const content = document.getElementById('content');
  content.innerHTML = `<div class="page-shell"><div class="page-header"><h2>Purchase Orders</h2><button onclick="showCreatePOForm()">+ New PO</button></div><div class="loading-state"><div class="loading-spinner"></div><div>Loading purchase orders…</div></div></div>`;
  try {
    const orders = await window.electronAPI.getPOs();
    const suppliers = await window.electronAPI.getSuppliers();
    const products = await window.electronAPI.getProducts();
    window._suppliers = suppliers; window._products = products;
    content.innerHTML = `
      <div class="page-shell">
        <div class="page-header"><h2>Purchase Orders</h2><button onclick="showCreatePOForm()">+ New PO</button></div>
        <div class="info-callout"><span class="info-badge">🧭</span><div><strong>Workflow note</strong><div>Orders above GHS 5,000 need admin approval, and rejections require a reason before they are saved.</div></div></div>
        ${orders.length ? `<table><thead><tr><th>PO#</th><th>Supplier</th><th>Total (GHS)</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead><tbody>${orders.map(po => `<tr><td>${po.po_number}</td><td>${po.supplier_name}</td><td>${po.total?.toFixed(2)}</td><td><span class="status-chip ${po.status === 'Approved' ? 'approved' : po.status === 'Rejected' ? 'rejected' : po.status === 'Received' ? 'received' : po.status === 'Ordered' ? 'ordered' : po.status === 'Pending' ? 'pending' : 'draft'}">${po.status}</span></td><td>${new Date(po.created_at).toLocaleDateString()}</td><td class="actions"><button class="btn-edit" onclick="changePOStatus('${po.id}','Pending')">Submit</button><button class="btn-print" onclick="changePOStatus('${po.id}','Approved')">Approve</button><button class="btn-print" onclick="changePOStatus('${po.id}','Ordered')">Order</button><button class="btn-print" onclick="changePOStatus('${po.id}','Received')">Receive</button><button class="btn-delete" onclick="rejectPO('${po.id}')">Reject</button></td></tr>`).join('')}</tbody></table>` : `<div class="empty-state"><div class="empty-icon">📋</div><strong>No purchase orders yet</strong><div>Create a purchase order to track approvals and deliveries.</div></div>`}
      </div>`;
  } catch (err) {
    content.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><strong>Unable to load purchase orders</strong><div>${err.message || 'Please try again.'}</div></div>`;
  }
}

function showCreatePOForm() {
  const suppliers = window._suppliers || []; const products = window._products || [];
  const modal = document.getElementById('modal');
  const modalBody = getModalBody();
  modalBody.innerHTML = `<h3>Create Purchase Order</h3>
    <label>Supplier*</label><select id="poSupplier"><option value="">Select</option>${suppliers.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}</select>
    <div id="poItems"><div style="display:flex;gap:10px;margin-bottom:10px;"><select style="flex:3" id="poProduct0"><option value="">Product</option>${products.map(p => `<option value="${p.id}">${p.name}</option>`).join('')}</select><input style="flex:1" type="number" id="poQty0" placeholder="Qty" min="1"><input style="flex:1" type="number" step="0.01" id="poPrice0" placeholder="Price"></div></div>
    <button onclick="addPOItemRow()" style="background:#6c757d;color:white;border:none;padding:5px 10px;cursor:pointer;">+ Add Item</button>
    <label>Notes</label><textarea id="poNotes"></textarea>
    <div class="form-actions"><button class="btn-secondary" onclick="closeModal()">Cancel</button><button class="btn-primary" onclick="savePO()">Create</button></div>`;
  modal.classList.add('active'); window.poItemCount = 1;
  modal.offsetHeight;
}

function addPOItemRow() {
  const products = window._products || []; const count = window.poItemCount++;
  const div = document.createElement('div'); div.style.cssText = 'display:flex;gap:10px;margin-bottom:10px;';
  div.innerHTML = `<select style="flex:3" id="poProduct${count}"><option value="">Product</option>${products.map(p => `<option value="${p.id}">${p.name}</option>`).join('')}</select><input style="flex:1" type="number" id="poQty${count}" placeholder="Qty" min="1"><input style="flex:1" type="number" step="0.01" id="poPrice${count}" placeholder="Price">`;
  document.getElementById('poItems').appendChild(div);
}

async function savePO() {
  const supplierId = document.getElementById('poSupplier').value;
  if (!supplierId) { toast('Select supplier', 'warn'); return; }
  const items = []; const count = window.poItemCount || 1;
  for (let i=0; i<count; i++) {
    const pid = document.getElementById(`poProduct${i}`)?.value, qty = parseInt(document.getElementById(`poQty${i}`)?.value), price = parseFloat(document.getElementById(`poPrice${i}`)?.value);
    if (pid && qty>0 && price>0) items.push({ productId: pid, quantity: qty, unitPrice: price });
  }
  if (!items.length) { toast('Add at least one item', 'warn'); return; }
  const result = await window.electronAPI.createPO({ supplierId, items, notes: document.getElementById('poNotes').value, userId: window.currentUserId });
  if (result.error) { toast('Error: '+result.error, 'error'); return; }
  toast('Purchase order created successfully.', 'success'); closeModal(); renderPurchaseOrders();
}

async function rejectPO(poId) {
  const reason = prompt('Please enter the rejection reason:');
  if (!reason) { toast('Rejection reason is required', 'warn'); return; }
  const result = await window.electronAPI.updatePOStatus(poId, 'Rejected', window.currentUserId, reason);
  if (result.error) { toast('Error: '+result.error, 'error'); return; }
  toast('Purchase order rejected.', 'success'); renderPurchaseOrders();
}

async function changePOStatus(poId, newStatus) {
  if (!confirm(`Change status to ${newStatus}?`)) return;
  const result = await window.electronAPI.updatePOStatus(poId, newStatus, window.currentUserId);
  if (result.error) { toast('Error: '+result.error, 'error'); return; }
  toast(`Purchase order marked ${newStatus}.`, 'success'); renderPurchaseOrders();
}

// ========== SALES ==========
async function renderSales() {
  const user = JSON.parse(sessionStorage.getItem("currentUser") || "null");
  if (!user) { return checkShiftStatus(); }

  let activeShift;
  try {
    activeShift = await window.electronAPI.checkShift(user.id);
  } catch (err) {
    console.error('checkShift failed:', err);
    toast('Error: Could not verify shift status. ' + (err.message || err), 'error');
    return;
  }

  if (!activeShift) {
    toast("You must open a shift before making sales!", 'error');
    return checkShiftStatus();
  }

  const products = await window.electronAPI.getProducts();
  const settings = await window.electronAPI.getSettings();
  const vatPercent = parseFloat(settings.vat_rate || 12.5);
  window._vatRate = vatPercent / 100;
  window._products = products;
  window._productsForSale = products.filter(p => p.quantity > 0);
  const todaySummary = await window.electronAPI.getTodaySales();
  const content = document.getElementById('content');
  content.innerHTML = `
    <div class="page-header"><h2>Sales Counter</h2>
      <div style="display:flex;gap:20px;align-items:center;">
        <span>Today's Sales: <strong>GHS ${todaySummary.total_sales?.toFixed(2)||'0.00'}</strong></span>
        <span>Transactions: <strong>${todaySummary.count||0}</strong></span></div></div>
    <div style="display:flex;gap:20px;">
      <div style="flex:1;background:white;padding:20px;border-radius:8px;box-shadow:0 0 5px rgba(0,0,0,0.1);">
        <h3>Select Product</h3>
        <div style="margin-bottom:10px;">
          <label><strong>Customer Name</strong></label>
          <input id="customerNameInput" placeholder="Walk-in customer" style="width:100%;padding:8px;margin-top:5px;">
        </div>
        <div style="margin-bottom:10px;">
          <label><strong>Customer Phone</strong></label>
          <input id="customerPhoneInput" placeholder="Phone number" style="width:100%;padding:8px;margin-top:5px;">
        </div>
        <div class="info-callout">
          <span class="info-badge">⚡</span>
          <div><strong>Sales rules</strong><div>Discounts above 10% need manager approval, and VAT can be toggled per item in the cart.</div></div>
        </div>
        <div style="margin-bottom:10px;">
          <label><strong>Scan Barcode:</strong></label>
          <input id="barcodeScan" placeholder="Scan or type barcode..." style="width:100%;padding:8px;" onkeypress="if(event.key==='Enter') scanBarcode(this.value)">
        </div>
        <input id="saleSearch" placeholder="Search product..." style="width:100%;padding:8px;margin-bottom:10px;">
        <div id="productGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;max-height:300px;overflow-y:auto;"></div></div>
      <div style="flex:1;background:white;padding:20px;border-radius:8px;box-shadow:0 0 5px rgba(0,0,0,0.1);">
        <h3>Cart</h3><div id="cartItems"></div><div id="cartApprovalNotice" style="margin-top:8px;"></div><hr>
        <p>Subtotal: <strong id="cartSubtotal">GHS 0.00</strong></p><p>VAT (${vatPercent}%): <strong id="cartVAT">GHS 0.00</strong></p>
        <p>Discount: <strong id="cartDiscount">GHS 0.00</strong></p><p style="font-size:1.2em;">Total: <strong id="cartTotal">GHS 0.00</strong></p>
        <button onclick="completeSale()" style="width:100%;padding:12px;background:#28a745;color:white;border:none;cursor:pointer;margin-top:10px;">Complete Sale</button>
        <button onclick="clearCart()" style="width:100%;padding:8px;background:#6c757d;color:white;border:none;cursor:pointer;margin-top:5px;">Clear</button></div></div>
    <div id="receiptModal" style="display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);justify-content:center;align-items:center;">
      <div style="background:white;padding:30px;border-radius:8px;width:460px;max-height:85vh;overflow-y:auto;">
        <div id="receiptContent"></div>
        <div style="margin-top:16px; display:flex; flex-direction:column; gap:8px;">
          <label><strong>Printer</strong></label>
          <select id="receiptPrinterSelect" style="padding:8px; border-radius:6px; border:1px solid #ccc;"></select>
          <div style="display:flex; gap:8px;">
            <button onclick="printSelectedReceipt('a4')" style="flex:1;padding:10px;background:#2E5FAC;color:white;border:none;cursor:pointer;">Print A4</button>
            <button onclick="printSelectedReceipt('thermal')" style="flex:1;padding:10px;background:#1fae6a;color:white;border:none;cursor:pointer;">Print 80mm</button>
          </div>
          <button onclick="closeReceipt()" style="padding:10px;background:#6c757d;color:white;border:none;cursor:pointer;">Close</button>
        </div>
      </div>
    </div>`;
  renderProductGrid(window._productsForSale);
  document.getElementById('saleSearch').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    const filtered = window._productsForSale.filter(p =>
      p.name.toLowerCase().includes(q) ||
      (p.sku && p.sku.toLowerCase().includes(q)) ||
      (p.barcode && p.barcode.toLowerCase().includes(q))
    );
    renderProductGrid(filtered);
  });
  updateCartUI();
}

function renderProductGrid(products) {
  const grid = document.getElementById('productGrid');
  if (!grid) return;
  grid.innerHTML = products.map(p => `
    <div onclick="addToCart('${p.id}','${p.name.replace(/'/g,"\\'")}',${p.selling_price},${p.quantity},${p.vat_applicable})" style="border:1px solid #ddd;padding:10px;border-radius:5px;cursor:pointer;background:#f8f9fa;">
      <strong>${p.name}</strong><br><small>GHS ${p.selling_price?.toFixed(2)} | Stock: ${p.quantity}</small></div>`).join('') ||
    '<p style="color:#888;">No products found</p>';
}

let cart = [];
function scanBarcode(barcode) {
  if (!barcode) return;
  const product = window._products ? window._products.find(p => p.barcode === barcode || p.sku === barcode) : null;
  if (!product) { toast('Product not found', 'warn'); document.getElementById('barcodeScan').value = ''; return; }
  addToCart(product.id, product.name, product.selling_price, product.quantity, product.vat_applicable);
  document.getElementById('barcodeScan').value = '';
  document.getElementById('barcodeScan').focus();
}

function addToCart(productId, productName, unitPrice, availableStock, vatApplicable) {
  const existing = cart.find(item => item.productId === productId);
  if (existing) { if (existing.quantity >= availableStock) { toast('No more stock', 'warn'); return; } existing.quantity++; }
  else { cart.push({ productId, productName, unitPrice, quantity: 1, vatRate: vatApplicable ? (window._vatRate || 0.125) : 0, discountPercent: 0, vatApplicable: !!vatApplicable }); }
  updateCartUI();
}

function removeFromCart(productId) { cart = cart.filter(i => i.productId !== productId); updateCartUI(); }
function updateQuantity(productId, newQty) { const item = cart.find(i => i.productId === productId); if (!item) return; if (newQty < 1) { removeFromCart(productId); return; } item.quantity = parseInt(newQty); updateCartUI(); }
function updateItemVat(productId, vatValue) { const item = cart.find(i => i.productId === productId); if (!item) return; item.vatApplicable = vatValue === '1'; item.vatRate = item.vatApplicable ? (window._vatRate || 0.125) : 0; updateCartUI(); }
function updateItemDiscount(productId, pct) { const item = cart.find(i => i.productId === productId); if (!item) return; item.discountPercent = Math.max(0, Math.min(100, parseFloat(pct) || 0)); updateCartUI(); }

function updateCartUI() {
  const cartDiv = document.getElementById('cartItems');
  const approvalNotice = document.getElementById('cartApprovalNotice');
  if (!cartDiv) return;
  if (!cart.length) { cartDiv.innerHTML = '<p style="color:#888;">Cart is empty</p>'; if (approvalNotice) approvalNotice.innerHTML = ''; }
  else { cartDiv.innerHTML = cart.map(item => `<div style="border-bottom:1px solid #eee;padding:8px 0;display:flex;justify-content:space-between;align-items:center;"><div><strong>${item.productName}</strong><br><small>GHS ${item.unitPrice.toFixed(2)} × </small><input type="number" value="${item.quantity}" min="1" onchange="updateQuantity('${item.productId}',this.value)" style="width:50px;padding:4px;"></div><div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;"><span>GHS ${(item.unitPrice*item.quantity).toFixed(2)}</span><div style="display:flex;gap:6px;align-items:center;"><label style="font-size:12px;">VAT</label><select onchange="updateItemVat('${item.productId}', this.value)" style="padding:4px;border-radius:4px;"><option value="1" ${item.vatApplicable ? 'selected' : ''}>Yes</option><option value="0" ${!item.vatApplicable ? 'selected' : ''}>No</option></select><input type="number" value="${item.discountPercent}" min="0" max="100" step="1" onchange="updateItemDiscount('${item.productId}', this.value)" style="width:48px;padding:4px;" title="Discount %"><button onclick="removeFromCart('${item.productId}')" style="background:#dc3545;color:white;border:none;padding:2px 6px;cursor:pointer;">✕</button></div></div></div>`).join(''); }
  const subtotal = cart.reduce((s,i) => s + i.unitPrice*i.quantity,0);
  const discountTotal = cart.reduce((s,i) => s + (i.unitPrice*i.quantity*i.discountPercent/100),0);
  const taxable = cart.reduce((s,i) => { const line = i.unitPrice*i.quantity; return s + (line - line*i.discountPercent/100)*i.vatRate; },0);
  const total = subtotal - discountTotal + taxable;
  const needsApproval = cart.some(item => Number(item.discountPercent || 0) > 10);
  if (approvalNotice) {
    approvalNotice.innerHTML = needsApproval ? '<div style="padding:8px 10px;border-radius:8px;background:#fff7e6;color:#8a6800;border:1px solid #ffe7a8;font-size:12px;font-weight:600;">⚠️ Manager approval required for discounts above 10%</div>' : '';
  }
  document.getElementById('cartSubtotal').innerText = `GHS ${subtotal.toFixed(2)}`;
  document.getElementById('cartVAT').innerText = `GHS ${taxable.toFixed(2)}`;
  document.getElementById('cartDiscount').innerText = `GHS ${discountTotal.toFixed(2)}`;
  document.getElementById('cartTotal').innerText = `GHS ${total.toFixed(2)}`;
}

function clearCart() { cart = []; updateCartUI(); }

async function completeSale() {
  if (!cart.length) { toast('Cart empty', 'warn'); return; }
  if (!window.currentUserId) { toast('Not logged in', 'error'); return; }

  const customerName = document.getElementById('customerNameInput')?.value?.trim() || '';
  const customerPhone = document.getElementById('customerPhoneInput')?.value?.trim() || '';
  const needsApproval = cart.some(item => Number(item.discountPercent || 0) > 10);
  const managerApproval = needsApproval ? confirm('Apply manager approval for discounts above 10%?') : true;

  let customerRecord = null;
  if (customerName || customerPhone) {
    customerRecord = await window.electronAPI.upsertCustomer({ name: customerName, phone: customerPhone });
  }

  const result = await window.electronAPI.createSale({
    userId: window.currentUserId,
    managerApproved: managerApproval,
    customerName: customerName || (customerRecord?.name || ''),
    customerPhone: customerPhone || (customerRecord?.phone || ''),
    items: cart.map(item => ({ productId: item.productId, quantity: item.quantity, unitPrice: item.unitPrice, vatRate: item.vatApplicable ? item.vatRate : 0, discountPercent: item.discountPercent }))
  });
  if (result.error) { toast('Error: '+result.error, 'error'); return; }
  toast('Sale completed successfully.', 'success');
  const receipt = await window.electronAPI.getSaleById(result.saleId);
  showReceipt(receipt);
  cart = [];
  updateCartUI();

  try {
    const products = await window.electronAPI.getProducts();
    const settings = await window.electronAPI.getSettings();
    const vatPercent = parseFloat(settings.vat_rate || 12.5);
    window._vatRate = vatPercent / 100;
    window._products = products;
    window._productsForSale = products.filter(p => p.quantity > 0);
    renderProductGrid(window._productsForSale);
  } catch (err) {
    console.error('Failed to refresh sales counter after sale:', err);
  }
}

async function showReceipt(sale) {
  const settings = await window.electronAPI.getSettings();
  const bizName = settings.company_name || 'Smart Inventory System';
  const bizAddress = settings.business_address || 'Accra, Ghana';
  const logoHtml = settings.receipt_logo
    ? `<img src="${settings.receipt_logo}" style="max-width:120px;max-height:70px;object-fit:contain;margin-bottom:8px;">`
    : '';

  const modal = document.getElementById('receiptModal');
  const receiptContent = document.getElementById('receiptContent');
  receiptContent.innerHTML = `
    <div style="text-align:center; font-family: 'Courier New', Courier, monospace;">
        ${logoHtml}
        <h2 style="margin:0;">${bizName}</h2>
        <small>${bizAddress}</small>
        <p style="border-top:1px dashed #000; border-bottom:1px dashed #000; padding:5px 0;">
            RECEIPT #${sale.invoice_number}
        </p>
        <p style="margin-top:6px; font-size:12px;">Customer: ${sale.customer_name || 'Walk-in'}${sale.customer_phone ? ` • ${sale.customer_phone}` : ''}</p>
    </div>
    <table style="width:100%; font-family: monospace; font-size:12px; margin-top:10px;">
      ${sale.items.map(item => `
        <tr>
          <td>${item.product_name} x${item.quantity}</td>
          <td style="text-align:right;">GHS ${(item.quantity * item.unit_price).toFixed(2)}</td>
        </tr>
      `).join('')}
    </table>
    <div style="border-top:1px solid #000; margin-top:10px; padding-top:5px; font-family: monospace;">
        <div style="display:flex; justify-content:space-between;"><span>Subtotal:</span><span>GHS ${sale.subtotal.toFixed(2)}</span></div>
        <div style="display:flex; justify-content:space-between;"><span>VAT:</span><span>GHS ${sale.vat_total.toFixed(2)}</span></div>
        <div style="display:flex; justify-content:space-between;"><span>Discount:</span><span>GHS ${sale.discount_total?.toFixed(2) || '0.00'}</span></div>
        <div style="display:flex; justify-content:space-between; font-weight:bold; font-size:1.2em;"><span>TOTAL:</span><span>GHS ${sale.grand_total.toFixed(2)}</span></div>
    </div>
   <p style="text-align:center; font-size:10px; margin-top:20px;">Cashier: ${sale.cashier_name || 'System'}</p>
    <p style="text-align:center; font-size:10px; margin-top:6px; color:#888;">Powered by Dream</p>
  `;

  modal.style.display = 'flex';
  const printerSelect = document.getElementById('receiptPrinterSelect');
  if (printerSelect) {
    const printers = await window.electronAPI.getPrinters();
    printerSelect.innerHTML = '<option value="">Default Printer</option>' + printers.map(p => `<option value="${p.name}">${p.name}</option>`).join('');
  }
}

async function printSelectedReceipt(format = 'a4') {
  const receiptContent = document.getElementById('receiptContent');
  if (!receiptContent) return;
  const printerName = document.getElementById('receiptPrinterSelect')?.value || '';
  const html = `<!doctype html><html><head><style>body{font-family:Arial, sans-serif; padding:20px; line-height:1.4;} table{width:100%; border-collapse:collapse;} td{padding:3px 0;} @page{size:${format === 'thermal' ? '80mm auto' : 'A4'}; margin:8mm;}</style></head><body>${receiptContent.innerHTML}</body></html>`;
  await window.electronAPI.printReceipt(html, format, printerName);
  toast('Receipt sent to printer', 'success');
}

// ========== DAILY Z-REPORT ==========
async function renderZReport(selectedDate = null) {
  const content = document.getElementById('content');
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const defaultDate = formatDate(yesterday);
  const activeDate = selectedDate || document.getElementById('zDate')?.value || defaultDate;

  content.innerHTML = `
    <div class="page-header" style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
      <h2>📊 Daily Z-Report</h2>
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        <label for="zDate" style="font-weight:600; color:#1F3864;">Report Date:</label>
        <input type="date" id="zDate" value="${activeDate}" onchange="renderZReport(document.getElementById('zDate')?.value)" style="padding:8px; border-radius:5px; border:1px solid #ccc;">
      </div>
    </div>
    <div id="zReportContent" class="card" style="max-width: 660px; margin: 0 auto; padding: 36px; border-top: 5px solid #1F3864; background:white; border-radius:14px; box-shadow:0 12px 30px rgba(0,0,0,0.06);">
      <p style="text-align:center;">Loading summary...</p>
    </div>`;

  try {
    const result = await window.electronAPI.getDailyZReport(activeDate);
    if (!result.success) throw new Error(result.error);

    const data = result.data || {};
    const reportDiv = document.getElementById('zReportContent');
    const reportDate = new Date(`${data.date || defaultDate}T00:00:00`);

    reportDiv.innerHTML = `
      <div style="text-align:center; border-bottom: 2px dashed #ccc; padding-bottom: 20px; margin-bottom: 20px;">
        <small style="color:#888; text-transform: uppercase; letter-spacing: 2px;">End of Day Summary</small>
        <h2 style="margin: 5px 0; color: #1F3864;">${reportDate.toDateString()}</h2>
      </div>

      <div style="display:flex; justify-content:space-between; padding: 10px 0; border-bottom: 1px solid #eee;">
        <span>Total Transactions:</span>
        <strong>${Number(data.transactions || 0)}</strong>
      </div>
      <div style="display:flex; justify-content:space-between; padding: 10px 0; border-bottom: 1px solid #eee; color: green;">
        <span>Gross Sales:</span>
        <strong>GHS ${(Number(data.grossSales || 0)).toFixed(2)}</strong>
      </div>
      <div style="display:flex; justify-content:space-between; padding: 10px 0; border-bottom: 1px solid #eee; color: #9E1B1B;">
        <span>Refunds (${Number(data.refundsCount || 0)}):</span>
        <strong>- GHS ${(Number(data.refundsAmount || 0)).toFixed(2)}</strong>
      </div>
      <div style="display:flex; justify-content:space-between; padding: 10px 0; border-bottom: 1px solid #eee;">
        <span>VAT Collected:</span>
        <strong>GHS ${(Number(data.vatCollected || 0)).toFixed(2)}</strong>
      </div>
      <div style="display:flex; justify-content:space-between; padding: 10px 0; border-bottom: 1px solid #eee; color: #2E5FAC; font-size: 1.1em;">
        <span>Net Sales:</span>
        <strong>GHS ${(Number(data.netSales || 0)).toFixed(2)}</strong>
      </div>

      <div style="display:flex; justify-content:space-between; padding: 20px 0 0 0; font-size: 1.4em; color: #1F3864; font-weight: bold; border-top: 2px solid #1F3864; margin-top: 15px;">
        <span>NET PROFIT:</span>
        <span>GHS ${(Number(data.netProfit || 0)).toFixed(2)}</span>
      </div>

      <div style="margin-top: 30px; display:flex; gap: 10px; flex-wrap:wrap;">
        <button class="btn-primary" onclick="window.print()" style="flex:1; min-width:180px;">🖨️ Print Report</button>
        <button onclick="renderZReport(document.getElementById('zDate')?.value)" style="flex:1; min-width:180px; background:#eee; color:#333; border:none; border-radius:5px; padding:10px; cursor:pointer;">🔄 Refresh</button>
      </div>`;
  } catch (err) {
    document.getElementById('zReportContent').innerHTML = `<p style="color:red;">Error loading report: ${err.message}</p>`;
  }
}

// ========== REPORTS ==========
async function renderReports() {
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastDay = now;
  const content = document.getElementById('content');
  content.innerHTML = `
    <div class="page-header"><h2>Reports</h2>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;position:relative;">
        <label>From: <input type="date" id="reportStart" value="${formatDate(firstDay)}" style="padding:6px;"></label>
        <label>To: <input type="date" id="reportEnd" value="${formatDate(lastDay)}" style="padding:6px;"></label>
        <button id="applyBtn" style="padding:10px 18px;background:#2E5FAC;color:white;border:none;border-radius:6px;cursor:pointer;font-weight:700;box-shadow:0 4px 12px rgba(46,95,172,0.25);transition:transform .2s ease;">Apply</button>
        <span id="applyMessage" style="color:#1F3864;font-weight:600;min-width:160px;display:inline-block;opacity:0.85;">Select range and click Apply</span>
        <button onclick="exportCurrentReport('csv')" style="padding:8px 16px;background:#28a745;color:white;border:none;border-radius:4px;cursor:pointer;">📥 CSV</button>
<button onclick="exportCurrentReport('excel')" style="padding:8px 16px;background:#1fae6a;color:white;border:none;border-radius:4px;cursor:pointer;">📊 Excel</button>
<button onclick="exportCurrentReport('pdf')" style="padding:8px 16px;background:#9E1B1B;color:white;border:none;border-radius:4px;cursor:pointer;">📄 PDF</button>
      </div>
    </div>
    <div id="reportToast" style="display:none;position:fixed;top:100px;right:30px;z-index:1000;background:#1F3864;color:white;padding:14px 18px;border-radius:10px;box-shadow:0 14px 30px rgba(31,56,100,0.18);font-weight:600;min-width:220px;text-align:center;">Applied ✓</div>
    <div id="reportResults"><p>Loading...</p></div>`;

  const applyBtn = document.getElementById('applyBtn');
  if (applyBtn) {
    applyBtn.addEventListener('click', async () => {
      applyBtn.style.transform = 'translateY(-1px)';
      applyBtn.disabled = true;
      await loadReports();
      applyBtn.disabled = false;
      applyBtn.style.transform = 'none';
      const toast = document.getElementById('reportToast');
      if (toast) {
        toast.style.display = 'block';
        toast.style.opacity = '1';
        toast.innerText = 'Report applied successfully';
        setTimeout(() => {
          if (toast) {
            toast.style.transition = 'opacity 0.3s ease';
            toast.style.opacity = '0';
            setTimeout(() => { if (toast) toast.style.display = 'none'; }, 300);
          }
        }, 2000);
      }
    });
  }
  await loadReports();
}

async function loadReports() {
  try {
    const start = document.getElementById('reportStart')?.value;
    const end = document.getElementById('reportEnd')?.value;
    const resultsDiv = document.getElementById('reportResults');
    if (!resultsDiv) return;
    resultsDiv.innerHTML = '<p>Loading...</p>';

    const data = await window.electronAPI.getReportData(start, end);
    if (data.error) {
      toast('Error: ' + data.error, 'error');
      resultsDiv.innerHTML = '<p>Failed to load reports.</p>';
      return;
    }
    _currentReportData = data;
    resultsDiv.innerHTML = `<div style="padding:18px 20px;background:white;border-radius:10px;box-shadow:0 12px 30px rgba(0,0,0,0.06);border:1px solid #e8edf7;"><h3 style="margin-bottom:12px;color:#2E5FAC;">Report Summary (${start} to ${end})</h3><p style="margin:4px 0;">Total Sales: <strong>GHS ${(data.sales?.total_sales||0).toFixed(2)}</strong></p><p style="margin:4px 0;">Gross Profit: <strong>GHS ${(data.profit?.gross_profit||0).toFixed(2)}</strong></p><p style="margin:4px 0;">Transactions: <strong>${data.sales?.transaction_count||0}</strong></p><p style="margin:4px 0;">Subtotal: <strong>GHS ${(data.sales?.subtotal||0).toFixed(2)}</strong></p><p style="margin:4px 0;">VAT: <strong>GHS ${(data.sales?.total_vat||0).toFixed(2)}</strong></p><p style="margin:4px 0;">Discount: <strong>GHS ${(data.sales?.total_discount||0).toFixed(2)}</strong></p><p style="margin:4px 0;">Low Stock Items: <strong>${data.lowStock?.length||0}</strong></p></div>`;
  } catch (e) { console.error(e); toast('Failed to load reports', 'error'); }
}

async function exportCurrentReport(format = 'csv') {
  if (!_currentReportData) { toast("No data", 'warn'); return; }
  const { sales, profit, lowStock, start, end } = _currentReportData;
  const periodLabel = `${start}_to_${end}`;
  const summaryData = [
    {metric:"Total Sales",value:sales.total_sales?.toFixed(2)},
    {metric:"Gross Profit",value:profit.gross_profit?.toFixed(2)},
    {metric:"Transactions",value:sales.transaction_count},
    {metric:"Subtotal",value:sales.subtotal?.toFixed(2)},
    {metric:"VAT",value:sales.total_vat?.toFixed(2)},
    {metric:"Discount",value:sales.total_discount?.toFixed(2)}
  ];
  const summaryCols = [{label:"Metric",key:"metric"},{label:"Value",key:"value"}];
  const lowStockCols = [{label:"SKU",key:"sku"},{label:"Name",key:"name"},{label:"Quantity",key:"quantity"},{label:"Reorder Level",key:"reorder_level"}];

  const exporters = {
    csv: (data, cols, name) => window.electronAPI.exportCSV(data, cols, name),
    excel: (data, cols, name, title) => window.electronAPI.exportExcel(data, cols, name, title),
    pdf: (data, cols, name, title) => window.electronAPI.exportPDF(data, cols, name, title)
  };
  const ext = format === 'excel' ? 'xlsx' : format;
  const exporter = exporters[format];

  await exporter(summaryData, summaryCols, `sales_summary_${periodLabel}.${ext}`, "Sales Summary");
  await exporter(lowStock, lowStockCols, `low_stock_${periodLabel}.${ext}`, "Low Stock Items");
  toast(`Exported as ${format.toUpperCase()}`, 'success');
}

// ========== USERS ==========
async function renderUsers() {
  const users = await window.electronAPI.getUsers(); const content = document.getElementById('content');
  const isAdmin = currentUser?.role === 'ADMIN';
  content.innerHTML = `<div class="page-header"><h2>User Management</h2>${isAdmin ? '<button onclick="showAddUserForm()">+ Add User</button>' : ''}</div><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead><tbody>${users.map(u => `<tr><td>${u.full_name}</td><td>${u.email}</td><td>${u.role}</td><td style="color:${u.status==='ACTIVE'?'green':'red'}">${u.status}</td><td>${new Date(u.created_at).toLocaleDateString()}</td><td class="actions">${isAdmin ? `<button class="btn-edit" onclick="showEditUserForm('${u.id}','${u.full_name.replace(/'/g,"\\'")}','${u.role}')">Edit</button>${u.status==='ACTIVE' ? `<button class="btn-delete" onclick="deactivateUser('${u.id}')">Deactivate</button>` : `<button class="btn-delete" onclick="deleteUser('${u.id}')">Delete</button>`}` : ''}</td></tr>`).join('')}</tbody></table>`;
}

async function deleteUser(userId) {
  if (!confirm('Delete this inactive user permanently?')) return;
  const result = await window.electronAPI.deleteUser(userId);
  if (result.error) { toast('Error: ' + result.error, 'error'); return; }
  toast('User deleted successfully.', 'success');
  renderUsers();
}

function showAddUserForm() {
  const modal = document.getElementById('modal');
  const modalBody = getModalBody();
  modalBody.innerHTML = `<h3>Add New User</h3><label>Full Name*</label><input id="userName" required><label>Email*</label><input id="userEmail" type="email" required><label>Password*</label><input id="userPassword" type="password" required minlength="8"><label>Role*</label><select id="userRole"><option value="ADMIN">Admin</option><option value="INVENTORY_MANAGER">Inventory Manager</option><option value="SALES_STAFF">Sales Staff</option></select><div class="form-actions"><button class="btn-secondary" onclick="closeModal()">Cancel</button><button class="btn-primary" onclick="saveNewUser()">Create</button></div>`;
  modal.classList.add('active');
  modal.offsetHeight;
}

async function saveNewUser() {
  const full_name = document.getElementById('userName').value, email = document.getElementById('userEmail').value, password = document.getElementById('userPassword').value, role = document.getElementById('userRole').value;
  if (!full_name || !email || !password) { toast('Fill all', 'warn'); return; }
  const result = await window.electronAPI.createUser({ full_name, email, password, role, createdBy: window.currentUserId });
  if (result.error) { toast('Error: '+result.error, 'error'); return; }
  toast('User created', 'success'); closeModal(); renderUsers();
}

function showEditUserForm(id, name, role) {
  const modal = document.getElementById('modal');
  const modalBody = getModalBody();
  modalBody.innerHTML = `<h3>Edit User</h3><label>Full Name</label><input id="editUserName" value="${name}"><label>Role</label><select id="editUserRole"><option value="ADMIN" ${role==='ADMIN'?'selected':''}>Admin</option><option value="INVENTORY_MANAGER" ${role==='INVENTORY_MANAGER'?'selected':''}>Inventory Manager</option><option value="SALES_STAFF" ${role==='SALES_STAFF'?'selected':''}>Sales Staff</option></select><label>New Password</label><input id="editUserPassword" type="password"><div class="form-actions"><button class="btn-secondary" onclick="closeModal()">Cancel</button><button class="btn-primary" onclick="saveEditUser('${id}')">Update</button></div>`;
  modal.classList.add('active');
  modal.offsetHeight;
}

async function saveEditUser(userId) {
  const updates = {}; if (document.getElementById('editUserName').value) updates.full_name = document.getElementById('editUserName').value;
  if (document.getElementById('editUserRole').value) updates.role = document.getElementById('editUserRole').value;
  if (document.getElementById('editUserPassword').value) updates.password = document.getElementById('editUserPassword').value;
  updates.modifiedBy = window.currentUserId;
  const result = await window.electronAPI.updateUser(userId, updates);
  if (result.error) { toast('Error: '+result.error, 'error'); return; }
  toast('User updated', 'success'); closeModal(); renderUsers();
}

async function deactivateUser(userId) {
  if (!confirm('Deactivate?')) return; const result = await window.electronAPI.updateUser(userId, { status: 'INACTIVE', modifiedBy: window.currentUserId });
  if (result.error) { toast('Error: '+result.error, 'error'); return; } renderUsers();
}

// ========== ADJUSTMENTS ==========
async function renderAdjustments() {
  const adjustments = await window.electronAPI.getAdjustments(), products = await window.electronAPI.getProducts(); window._adjProducts = products;
  document.getElementById('content').innerHTML = `<div class="page-header"><h2>Inventory Adjustments</h2><button onclick="showAddAdjustmentForm()">+ New Adjustment</button></div><table><thead><tr><th>Date</th><th>Product</th><th>Type</th><th>Qty</th><th>Reason</th><th>Notes</th><th>User</th></tr></thead><tbody>${adjustments.map(a => `<tr><td>${new Date(a.created_at).toLocaleString()}</td><td>${a.product_name}</td><td style="color:${a.adjustment_type==='increase'?'green':'red'}">${a.adjustment_type.toUpperCase()}</td><td>${a.quantity}</td><td>${a.reason}</td><td>${a.notes||'-'}</td><td>${a.user_name||'-'}</td></tr>`).join('')}</tbody></table>`;
}

function showAddAdjustmentForm() {
  const products = window._adjProducts || [], modal = document.getElementById('modal');
  const modalBody = getModalBody();
  modalBody.innerHTML = `<h3>New Adjustment</h3><label>Product*</label><select id="adjProduct"><option value="">Select</option>${products.map(p => `<option value="${p.id}">${p.name} (Qty: ${p.quantity})</option>`).join('')}</select><label>Type*</label><select id="adjType"><option value="increase">Increase</option><option value="decrease">Decrease</option></select><label>Quantity*</label><input id="adjQty" type="number" min="1" value="1"><label>Reason*</label><select id="adjReason"><option value="damaged">Damaged</option><option value="lost">Lost</option><option value="found">Found</option><option value="counting_error">Counting Error</option><option value="other">Other</option></select><label>Notes</label><textarea id="adjNotes"></textarea><div class="form-actions"><button class="btn-secondary" onclick="closeModal()">Cancel</button><button class="btn-primary" onclick="saveAdjustment()">Record</button></div>`;
  modal.classList.add('active');
  modal.offsetHeight;
}

async function saveAdjustment() {
  const productId = document.getElementById('adjProduct').value, type = document.getElementById('adjType').value, quantity = parseInt(document.getElementById('adjQty').value), reason = document.getElementById('adjReason').value, notes = document.getElementById('adjNotes').value;
  if (!productId || !quantity) { toast('Fill fields', 'warn'); return; }
  const result = await window.electronAPI.createAdjustment({ productId, type, quantity, reason, notes, userId: window.currentUserId });
  if (result.error) { toast('Error: '+result.error, 'error'); return; }
  toast('Adjustment recorded', 'success'); closeModal(); renderAdjustments();
}

// ========== AUDIT ==========
let auditPage = 1;
const AUDIT_PAGE_SIZE = 25;
let _auditLogsCache = [];

async function renderAudit() {
  try {
    const logs = await window.electronAPI.getAuditLogs(200);
    _auditLogsCache = logs;
    const content = document.getElementById('content');

    const totalPages = Math.max(1, Math.ceil(logs.length / AUDIT_PAGE_SIZE));
    if (auditPage > totalPages) auditPage = totalPages;
    const pageLogs = paginateArray(logs, auditPage, AUDIT_PAGE_SIZE);

    content.innerHTML = `<div class="page-header"><h2>Audit Log</h2></div><div style="max-height:70vh;overflow-y:auto;"><table><thead><tr><th>Date</th><th>User</th><th>Action</th><th>Record</th><th>Previous</th><th>New</th></tr></thead><tbody>${pageLogs.map(l => {
      const pv = l.previous_value ? (JSON.parse(l.previous_value) || {}) : {};
      const nv = l.new_value ? (JSON.parse(l.new_value) || {}) : {};
      return `<tr><td>${new Date(l.created_at).toLocaleString()}</td><td>${l.user_name || '-'}</td><td>${l.action_type || '-'}</td><td>${(l.record_type||'')}:${(l.record_id||'').slice(0,8)}</td><td style="max-width:150px;overflow:hidden;text-overflow:ellipsis;">${pv.name || '-'}</td><td style="max-width:150px;overflow:hidden;text-overflow:ellipsis;">${nv.name || '-'}</td></tr>`;
    }).join('')}</tbody></table></div>${renderPaginationBar(auditPage, logs.length, AUDIT_PAGE_SIZE, 'gotoAuditPage')}`;
  } catch(e) { console.error(e); }
}

function gotoAuditPage(page) {
  auditPage = page;
  renderAudit();
}

// ========== SETTINGS ==========
async function renderSettings() {
  const settings = await window.electronAPI.getSettings();
  const content = document.getElementById('content');
  content.innerHTML = `
    <div class="page-header"><h2>System Settings</h2></div>
    <div style="display:grid; gap:18px; max-width:780px;">
      <div style="background:white;padding:24px;border-radius:16px;box-shadow:0 14px 30px rgba(20,30,60,0.08);">
        <div style="display:grid; gap:14px;">
          <div>
            <label>Company Name</label>
            <input id="setCompanyName" value="${settings.company_name || ''}" style="width:100%;padding:10px;margin-top:8px;border-radius:10px;border:1px solid #dfe4ee;">
          </div>
          <div>
            <label>Business Address</label>
            <textarea id="setBusinessAddress" style="width:100%;padding:10px;margin-top:8px;border-radius:10px;border:1px solid #dfe4ee;height:80px;">${settings.business_address || ''}</textarea>
          </div>
        <div>
            <label>VAT Rate (%)</label>
            <input id="setVatRate" type="number" step="0.1" value="${settings.vat_rate || 12.5}" style="width:100%;padding:10px;margin-top:8px;border-radius:10px;border:1px solid #dfe4ee;">
          </div>
          <div>
            <label>Receipt Logo</label>
            <div style="display:flex; align-items:center; gap:16px; margin-top:8px;">
              <div id="logoPreviewWrap" style="width:70px;height:70px;border-radius:12px;border:1px dashed #cfd7e6;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#f8fafd;">
                <img id="logoPreviewImg" src="${settings.receipt_logo || ''}" style="max-width:100%;max-height:100%;display:${settings.receipt_logo ? 'block' : 'none'};">
                <span id="logoPreviewPlaceholder" style="font-size:11px;color:#a4adc2;display:${settings.receipt_logo ? 'none' : 'block'};">No logo</span>
              </div>
              <div style="display:flex; flex-direction:column; gap:6px;">
                <input type="file" id="logoFileInput" accept="image/png,image/jpeg" style="display:none" onchange="handleLogoUpload(event)">
                <button type="button" onclick="document.getElementById('logoFileInput').click()" style="padding:8px 14px;background:#2E5FAC;color:white;border:none;border-radius:8px;cursor:pointer;">Upload Logo</button>
                <button type="button" onclick="removeReceiptLogo()" style="padding:8px 14px;background:#eee;color:#333;border:none;border-radius:8px;cursor:pointer;">Remove</button>
              </div>
            </div>
            <p style="color:#888; font-size:12px; margin-top:6px;">Appears at the top of printed receipts. "Powered by Dream" always stays at the bottom.</p>
          </div>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:12px; margin-top:22px;">
          <button onclick="saveSettings()" style="padding:12px 24px;background:#2E5FAC;color:white;border:none;border-radius:12px;cursor:pointer;">Save Settings</button>
          <button onclick="deleteEverything()" style="padding:12px 24px;background:#d93025;color:white;border:none;border-radius:12px;cursor:pointer;">Delete Everything</button>
        </div>
        <p id="settingsMessage" style="color:green;margin-top:16px;"></p>
      </div>
      <div style="background:#eef4ff;padding:20px;border-radius:16px;border:1px solid #d6e4ff;">
        <strong style="display:block;margin-bottom:10px;color:#1f436e;">Admin tools</strong>
        <p style="margin:0;line-height:1.6;color:#4a5f7f;">Use these settings to keep the app branding and tax settings up to date. The delete action is reserved for admins and removes all data except admin user accounts.</p>
      </div>
    </div>`;
}

async function deleteEverything() {
  if (!confirm('This will remove all application data except admin users. Continue?')) return;
  const result = await window.electronAPI.deleteEverything();
  if (result.error) {
    toast('Error: ' + result.error, 'error');
    return;
  }
  toast('All application data has been cleared.', 'success');
  renderSettings();
}

async function saveSettings() {
  const companyName = document.getElementById('setCompanyName').value;
  const businessAddress = document.getElementById('setBusinessAddress').value;
  const vatRate = document.getElementById('setVatRate').value;
  const nameResult = await window.electronAPI.setSetting('company_name', companyName);
  const addressResult = await window.electronAPI.setSetting('business_address', businessAddress);
  const vatResult = await window.electronAPI.setSetting('vat_rate', vatRate.toString());
  if (nameResult?.error || addressResult?.error || vatResult?.error) {
    document.getElementById('settingsMessage').style.color = 'red';
    document.getElementById('settingsMessage').innerText = nameResult?.error || addressResult?.error || vatResult?.error;
    return;
  }
  document.getElementById('settingsMessage').style.color = 'green';
  document.getElementById('settingsMessage').innerText = 'Settings saved successfully!';
  setTimeout(() => {
    document.getElementById('settingsMessage').innerText = '';
  }, 3000);
}

function handleLogoUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) { toast('Please choose an image file', 'warn'); return; }

  const reader = new FileReader();
  reader.onload = function (e) {
    const img = new Image();
    img.onload = async function () {
      // Downscale so the stored logo stays small and prints cleanly
      const maxWidth = 240;
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/png');

      const result = await window.electronAPI.setSetting('receipt_logo', dataUrl);
      if (result?.error) { toast('Error: ' + result.error, 'error'); return; }

      document.getElementById('logoPreviewImg').src = dataUrl;
      document.getElementById('logoPreviewImg').style.display = 'block';
      document.getElementById('logoPreviewPlaceholder').style.display = 'none';
      toast('Receipt logo updated', 'success');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

async function removeReceiptLogo() {
  if (!confirm('Remove the receipt logo?')) return;
  const result = await window.electronAPI.setSetting('receipt_logo', '');
  if (result?.error) { toast('Error: ' + result.error, 'error'); return; }
  document.getElementById('logoPreviewImg').style.display = 'none';
  document.getElementById('logoPreviewImg').src = '';
  document.getElementById('logoPreviewPlaceholder').style.display = 'block';
  toast('Receipt logo removed', 'success');
}

function closeModal() {
  document.getElementById('modal').classList.remove('active');
}

function printReceipt() {
  window.print();
}

function closeReceipt() {
  document.getElementById('receiptModal').style.display = 'none';
}

// ========== SALES HISTORY & REFUNDS ==========
let salesHistoryPage = 1;
const SALES_HISTORY_PAGE_SIZE = 20;

async function renderSalesHistory() {
  const content = document.getElementById('content');
  content.innerHTML = `<div class="card">⏳ Loading transaction history...</div>`;

  try {
    const today = await window.electronAPI.getTodaySales();
    const sales = await window.electronAPI.getSales();

    const totalPages = Math.max(1, Math.ceil(sales.length / SALES_HISTORY_PAGE_SIZE));
    if (salesHistoryPage > totalPages) salesHistoryPage = totalPages;
    const pageSales = paginateArray(sales, salesHistoryPage, SALES_HISTORY_PAGE_SIZE);

    let tableRows = '';
    if (!sales || sales.length === 0) {
      tableRows = `<tr><td colspan="5" style="text-align:center; padding:40px; color:#888;">
        <div style="font-size:40px;">📜</div>
        <strong>No sales recorded yet.</strong><br>
        <small>Complete a sale in the "Sales Counter" to see it here.</small>
      </td></tr>`;
    } else {
      tableRows = pageSales.map(s => `
        <tr style="border-bottom:1px solid #eee;">
          <td style="padding:12px;"><strong>${s.invoice_number || '#' + s.id}</strong></td>
          <td>${s.created_at ? new Date(s.created_at).toLocaleString() : 'N/A'}</td>
          <td>${s.cashier_name || 'System'}</td>
          <td style="color:green; font-weight:bold;">GHS ${(s.grand_total || 0).toFixed(2)}</td>
          <td>
            <button class="btn-primary" style="padding:5px 10px; font-size:12px; background:#1F3864;"
              onclick="window.viewSaleDetails('${s.id}')">
              View / Refund
            </button>
          </td>
        </tr>
      `).join('');
    }

    content.innerHTML = `
      <div class="page-header" style="display:flex; justify-content:space-between; align-items:center;">
        <h2>📜 Sales History</h2>
        <div class="card" style="padding:10px 20px; background:#D6E4F7; color:#1F3864; margin:0; box-shadow:none;">
          <strong>Today:</strong> GHS ${(today?.total_sales || 0).toFixed(2)}
          <small>(${today?.count || 0} transactions)</small>
        </div>
      </div>
      <div class="card">
        <table style="width:100%; border-collapse:collapse; text-align:left;">
          <thead style="background:#f8f9fa;">
            <tr>
              <th style="padding:12px;">Invoice #</th>
              <th>Date</th>
              <th>Cashier</th>
              <th>Total</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>${tableRows}</tbody>
        </table>
        ${sales.length ? renderPaginationBar(salesHistoryPage, sales.length, SALES_HISTORY_PAGE_SIZE, 'gotoSalesHistoryPage') : ''}
      </div>`;
  } catch (err) {
    console.error('Sales History Crash:', err);
    content.innerHTML = `<div class="card" style="color:red; padding:20px;">
      <strong>⚠️ Could not load history.</strong><br>
      <small>${err.message}</small>
    </div>`;
  }
}

function gotoSalesHistoryPage(page) {
  salesHistoryPage = page;
  renderSalesHistory();
}

window.viewSaleDetails = async function(saleId) {
  try {
    const sale = await window.electronAPI.getSaleById(saleId);
    if (!sale) return toast('Could not fetch receipt details.', 'error');

    const itemsHtml = (sale.items || []).map(i => `
      <tr>
        <td style="padding:5px;">${i.product_name || 'Item'}</td>
        <td style="text-align:center;">x${i.quantity}</td>
        <td style="text-align:right;">GHS ${(i.quantity * i.unit_price).toFixed(2)}</td>
      </tr>
    `).join('');

    const existing = document.getElementById('saleModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'saleModal';
    modal.style.cssText = `position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.6); display:flex; align-items:center; justify-content:center; z-index:9999;`;
    modal.innerHTML = `
      <div style="background:white; padding:30px; border-radius:10px; width:400px; font-family:monospace; max-height:90vh; overflow-y:auto; box-shadow:0 10px 30px rgba(0,0,0,0.2);">
        <h3 style="margin-top:0; border-bottom:1px dashed #000; padding-bottom:5px;">
          Receipt: ${sale.invoice_number || '#' + sale.id}
        </h3>
        <p style="color:#666; font-size:12px;">Date: ${new Date(sale.created_at).toLocaleString()}</p>
        <table style="width:100%; border-collapse:collapse; margin:15px 0; font-size:13px;">
          ${itemsHtml || '<tr><td colspan="3" style="text-align:center;">No items</td></tr>'}
        </table>
        <hr style="border-top:1px dashed #000;">
        <div style="display:flex; justify-content:space-between; font-weight:bold; font-size:1.3em; color:#1F3864; margin-top:10px;">
          <span>TOTAL:</span>
          <span>GHS ${(sale.grand_total || 0).toFixed(2)}</span>
        </div>
        <div style="display:flex; gap:10px; margin-top:25px;">
          <button onclick="document.getElementById('saleModal').remove()"
            style="flex:1; padding:10px; cursor:pointer; border-radius:5px; border:1px solid #ccc; background:#f8f9fa;">
            Close
          </button>
          <button onclick="window.initiateRefund('${sale.id}', ${sale.grand_total})"
            style="flex:1; background:#9E1B1B; color:white; border:none; padding:10px; cursor:pointer; border-radius:5px; font-weight:bold;">
            🔄 Refund
          </button>
        </div>
      </div>`;
    document.body.appendChild(modal);
  } catch (err) {
    toast('Error opening receipt: ' + err.message, 'error');
  }
};

window.initiateRefund = function(saleId, total) {
  const modalBody = getModalBody();
  modalBody.innerHTML = `
    <h3>🔄 Refund Sale</h3>
    <p style="color:#666; margin-bottom:6px;">
      Refunding <strong>GHS ${parseFloat(total).toFixed(2)}</strong> for Sale <strong>#${saleId}</strong>.
    </p>
    <p style="color:#666; margin-bottom:14px;">This will mark the sale as reversed and return stock to inventory.</p>
    <input type="text" id="refund_reason" placeholder="Reason (e.g. Customer returned item)"
           autofocus style="width:100%; padding:10px; margin-bottom:16px; box-sizing:border-box;"
           onkeydown="if(event.key==='Enter') window.confirmRefund('${saleId}')">
    <div style="display:flex; gap:10px; justify-content:flex-end;">
      <button onclick="closeModal()" style="padding:10px 18px; background:#eee; border:none; border-radius:6px; cursor:pointer;">Cancel</button>
      <button onclick="window.confirmRefund('${saleId}')" style="padding:10px 18px; background:#9E1B1B; color:white; border:none; border-radius:6px; cursor:pointer; font-weight:bold;">Confirm Refund</button>
    </div>`;
  document.getElementById('modal').classList.add('active');
};

window.confirmRefund = async function(saleId) {
  const reason = document.getElementById('refund_reason').value.trim();
  if (!reason) { toast('Please enter a reason for the refund.', 'warn'); return; }

  const user = JSON.parse(sessionStorage.getItem('currentUser') || '{}');
  const result = await window.electronAPI.reverseSale(saleId, user.id, reason);
  closeModal();
  const saleModal = document.getElementById('saleModal');
  if (saleModal) saleModal.remove();

  if (result.success) {
    toast(`✅ Refund processed!\nTotal Refunded: GHS ${result.totalRefunded.toFixed(2)}\nStock has been returned to inventory.`, 'success');
    renderSalesHistory();
  } else {
    toast('❌ Refund failed: ' + result.error, 'error');
  }
};

// ========== NOTIFICATIONS ==========
window.toggleNotifDropdown = () => {
  const dd = document.getElementById('notif-dropdown');
  dd.classList.toggle('show');
};

document.addEventListener('click', (e) => {
  const dd = document.getElementById('notif-dropdown');
  const bell = document.getElementById('notif-container');
  if (dd && dd.classList.contains('show') && !dd.contains(e.target) && bell && !bell.contains(e.target)) {
    dd.classList.remove('show');
  }
});

window.loadNotifications = async () => {
  const user = JSON.parse(sessionStorage.getItem('currentUser') || '{}');
  if (!user.id) return;
  const { success, data, count } = await window.electronAPI.getNotifications(user.id, user.role);

  const badge = document.getElementById('notif-badge');
  if (badge) {
    badge.style.display = count > 0 ? 'inline' : 'none';
    badge.innerText = count > 9 ? '9+' : count;
  }

  const list = document.getElementById('notif-list');
  if (list) {
    list.innerHTML = data.length === 0
      ? `<div style="padding:15px; text-align:center; color:#888;">No notifications</div>`
      : data.map(n => `
          <div class="notif-item ${n.is_read ? '' : 'unread'}" onclick="markNotifRead(${n.id})">
            <strong>${n.type.replace('_', ' ')}:</strong> ${n.title}
            <p style="margin:5px 0; font-size:13px; color:#333;">${n.message}</p>
            <small>${new Date(n.created_at).toLocaleString()}</small>
          </div>
        `).join('');
  }
};

window.markNotifRead = async (id) => {
  await window.electronAPI.markNotifRead(id);
  loadNotifications();
};

// Auto-refresh badge every 10s
setInterval(async () => {
  const user = JSON.parse(sessionStorage.getItem('currentUser') || '{}');
  if (user.id) {
    const { count } = await window.electronAPI.getNotifications(user.id, user.role);
    const badge = document.getElementById('notif-badge');
    if (badge) {
      badge.style.display = count > 0 ? 'inline' : 'none';
      badge.innerText = count > 9 ? '9+' : count;
    }
  }
}, 10000);

// ========== INIT ==========
document.getElementById('content').innerHTML = `
  <div class="login-wrapper">
    <div class="bg-shapes"><div class="circle"></div><div class="circle"></div><div class="circle"></div><div class="square"></div></div>
    <div class="login-card">
    <div class="login-logo">
  <img src="./assets/brand-mark-512.png" alt="Logo" style="width:72px;height:72px;object-fit:contain;" />
</div>
<h2 style="text-transform:lowercase; letter-spacing:0.5px;">dream</h2>
<p class="subtitle" style="text-transform:uppercase; letter-spacing:2px;">Inventory App</p>

      <div class="field-group">
        <label>Email Address</label>
        <input id="email" type="email" placeholder="you@company.com" autocomplete="off"
          onfocus="toggleEmailDropdown(true)" onblur="toggleEmailDropdown(false)"
          onkeydown="if(event.key==='Enter') document.getElementById('password').focus()">
        <div class="email-dropdown" id="emailDropdown"></div>
      </div>

    <div class="field-group">
  <label>Password</label>
  <div class="password-input-wrap">
    <input id="password" type="password" placeholder="Enter your password" autocomplete="off"
      onkeydown="if(event.key==='Enter') login()">
    <button type="button" class="password-toggle" id="togglePasswordBtn" onclick="togglePasswordVisibility()">👁️</button>
  </div>
</div>

      <button id="loginBtn" class="login-btn">Sign In</button>
      <p id="loginMessage"></p>
      <div class="login-footer">SIMS &middot; Secure Inventory Management</div>
    </div>
  </div>`;

document.getElementById('loginBtn').addEventListener('click', login);
renderEmailDropdown();

const lastEmails = getRememberedEmails();
if (lastEmails.length) {
  document.getElementById('email').value = lastEmails[0];
  setTimeout(() => document.getElementById('password').focus(), 100);
}

setTimeout(loadNotifications, 1500);

// ========== SHIFT MANAGEMENT ==========
// Called after a successful login
async function checkShiftStatus() {
  const user = JSON.parse(sessionStorage.getItem("currentUser") || "null");
  if (!user) { return; }

  let activeShift;
  try {
    activeShift = await window.electronAPI.checkShift(user.id);
  } catch (err) {
    console.error('checkShift failed:', err);
    toast('Error: Could not verify shift status. ' + (err.message || err), 'error');
    return;
  }

  if (!activeShift) {
    // --- SHOW "OPEN SHIFT" SCREEN ---
    document.getElementById('content').innerHTML = `
      <div class="card" style="max-width:450px; margin: 50px auto; text-align:center; padding: 40px;">
        <h2 style="color:#1F3864; margin-top:0;">🌅 Start Your Shift</h2>
        <p style="color:#666;">Enter the cash currently in your drawer to begin tracking sales.</p>
        <input type="number" id="start_cash" placeholder="Starting Cash (GHS)" autofocus
                style="font-size:18px; text-align:center; margin: 20px 0; padding: 12px;"
                onkeydown="if(event.key==='Enter') window.startShift()">
        <br>
        <button class="btn-primary" onclick="window.startShift()" style="width:100%; padding:15px; font-size:16px;">
          Open Shift
        </button>
      </div>
    `;
  } else {
    // Shift is open, show dashboard
    showPage('dashboard');
  }
}

// Start shift function (attached to window so onclick works)
window.startShift = async function() {
  const user = JSON.parse(sessionStorage.getItem('currentUser'));
  const startingCash = parseFloat(document.getElementById('start_cash').value) || 0;

  const result = await window.electronAPI.openShift({
    userId: user.id,
    startingCash: startingCash
  });

  if (result.success) {
    toast('Shift opened successfully! Good luck. 💪', 'success');
    checkShiftStatus();
  } else {
    toast('Error: ' + result.error, 'error');
  }
};

// Close shift function
window.closeShift = function() {
  const modalBody = getModalBody();
  modalBody.innerHTML = `
    <h3>🔒 Close Shift</h3>
    <p style="color:#666; margin-bottom:14px;">How much physical cash is in the drawer right now?</p>
    <input type="number" id="actual_cash" placeholder="Actual Cash (GHS)" autofocus
           style="width:100%; font-size:16px; padding:10px; margin-bottom:16px; box-sizing:border-box;"
           onkeydown="if(event.key==='Enter') window.confirmCloseShift()">
    <div style="display:flex; gap:10px; justify-content:flex-end;">
      <button onclick="closeModal()" style="padding:10px 18px; background:#eee; border:none; border-radius:6px; cursor:pointer;">Cancel</button>
      <button onclick="window.confirmCloseShift()" style="padding:10px 18px; background:#9E1B1B; color:white; border:none; border-radius:6px; cursor:pointer;">Confirm Close</button>
    </div>
  `;
  document.getElementById('modal').classList.add('active');
};

window.confirmCloseShift = async function() {
  const actualCashStr = document.getElementById('actual_cash').value;
  if (actualCashStr === '') { toast('Please enter the cash amount.', 'warn'); return; }

  const user = JSON.parse(sessionStorage.getItem('currentUser'));
  const result = await window.electronAPI.closeShift({
    userId: user.id,
    actualCash: parseFloat(actualCashStr)
  });

  closeModal();

  if (result.success) {
    toast(`✅ Shift Closed!\nExpected Cash: GHS ${result.expected.toFixed(2)}\nVariance: GHS ${result.variance.toFixed(2)}`, 'success');
    // Force logout after closing shift
    sessionStorage.clear();
    window.electronAPI.logout().finally(() => window.location.reload());
  } else {
    toast('Error closing shift: ' + result.error, 'error');
  }
};