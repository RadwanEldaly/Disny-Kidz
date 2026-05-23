/* ══════════════════════════════════════════════
   KIDS ORDER SYSTEM — FRONTEND JS
   ══════════════════════════════════════════════ */

const API = '';  // same origin
let allOrders = [];
let currentFilter = 'all';
let currentFilter2 = 'all';
let currentEditId = null;
let pendingImages = [];    // files not yet uploaded (new order)
let existingImages = [];   // already-saved images (edit mode)
let imagesToDelete = [];   // ids to delete on save
const sizeOptions = [
  '50cm (First Size)',
  '3-6 Months (62-68cm)',
  '12-18 Months (80-86cm)',
  'Up to 1 Month (56cm)',
  '6-9 Months (68-74cm)',
  '1.5-2 Years (86-92cm)',
  'Up to 3 Months (62cm)',
  '9-12 Months (74-80cm)',
  '2-3 Years (92-98cm)',
  '3-4 Years (98-104cm)',
  '6-7 Years (116-122cm)',
  '4-5 Years (104-110cm)',
  '5-6 Years (110-116cm)'
];
// ─── LANGUAGE ────────────────────────────────────────────────────────────────

function toggleLang() {
  const html = document.documentElement;
  const cur = html.getAttribute('data-lang');
  html.setAttribute('data-lang', cur === 'ar' ? 'en' : 'ar');
  html.setAttribute('dir', cur === 'ar' ? 'ltr' : 'rtl');
  html.setAttribute('lang', cur === 'ar' ? 'en' : 'ar');
  localStorage.setItem('lang', cur === 'ar' ? 'en' : 'ar');
}

function initLang() {
  const saved = localStorage.getItem('lang') || 'ar';
  document.documentElement.setAttribute('data-lang', saved);
  document.documentElement.setAttribute('dir', saved === 'ar' ? 'rtl' : 'ltr');
  document.documentElement.setAttribute('lang', saved);
}

// ─── NAVIGATION ───────────────────────────────────────────────────────────────

function navigate(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-' + page).classList.add('active');
  document.querySelector(`[data-page="${page}"]`).classList.add('active');

  const titles = { dashboard: ['لوحة التحكم', 'Dashboard'], orders: ['الطلبات', 'Orders'] };
  document.getElementById('pageTitleAr').textContent = titles[page][0];
  document.getElementById('pageTitleEn').textContent = titles[page][1];

  if (page === 'orders') renderOrdersPage();
  closeSidebar();
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}
function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
}

// ─── API HELPERS ──────────────────────────────────────────────────────────────

async function apiFetch(path, opts = {}) {
  const res = await fetch(API + path, {
    headers: { 'Content-Type': 'application/json', ...opts.headers },
    ...opts
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}
function importCSV() {
  document.getElementById('csvImportInput').click();
}

async function handleCSVSelected(event) {
  const file = event.target.files[0];
  if (!file) return;
  if (!file.name.toLowerCase().endsWith('.csv')) {
    alert('Please select a CSV file.');
    event.target.value = '';
    return;
  }

  const form = new FormData();
  form.append('file', file);

  try {
    const res = await fetch(API + '/api/orders/import-csv', {
      method: 'POST',
      body: form
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || JSON.stringify(data));
    }

    await loadOrders();
    await loadStats();
    renderOrdersPage();

    const message = data.errors && data.errors.length
      ? `Imported ${data.imported_count} orders.\nErrors:\n${data.errors.join('\n')}`
      : `Imported ${data.imported_count} orders successfully.`;
    alert(message);
  } catch (e) {
    alert('CSV import failed: ' + e.message);
  } finally {
    event.target.value = '';
  }
}

function downloadCsvTemplate() {
  window.location.href = API + '/api/orders/csv-template';
}
// ─── STATS ────────────────────────────────────────────────────────────────────

async function loadStats() {
  try {
    const s = await apiFetch('/api/stats/monthly');
    document.getElementById('monthlyIncome').innerHTML =
      `${s.monthly_income.toLocaleString()} <span>جنيه</span>`;
    document.getElementById('monthlyOrders').textContent = s.monthly_orders;
    document.getElementById('paidCount').textContent = s.paid_count;
    document.getElementById('pendingCount').textContent = s.pending_count;
  } catch (e) { console.error('Stats error', e); }
}

// ─── ORDERS ───────────────────────────────────────────────────────────────────

async function loadOrders() {
  try {
    allOrders = await apiFetch('/api/orders');
    renderDashboard();
  } catch (e) {
    document.getElementById('ordersGrid').innerHTML =
      `<div class="empty-state"><p class="ar">خطأ في تحميل البيانات</p><p class="en">Error loading data</p></div>`;
  }
}

function filterOrders(f, btn) {
  currentFilter = f;
  document.querySelectorAll('#page-dashboard .filter-tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderDashboard();
}

function filterOrders2(f, btn) {
  currentFilter2 = f;
  document.querySelectorAll('#page-orders .filter-tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderOrdersPage();
}

function getFiltered(filter) {
  if (filter === 'all') return allOrders;
  return allOrders.filter(o => o.payment_status === filter);
}

function renderDashboard() {
  const grid = document.getElementById('ordersGrid');
  const orders = getFiltered(currentFilter);
  grid.innerHTML = orders.length
    ? orders.map((o, i) => orderCardHTML(o, i)).join('')
    : emptyStateHTML();
}

function renderOrdersPage() {
  const grid = document.getElementById('ordersGrid2');
  const orders = getFiltered(currentFilter2);
  grid.innerHTML = orders.length
    ? orders.map((o, i) => orderCardHTML(o, i)).join('')
    : emptyStateHTML();
}

function emptyStateHTML() {
  return `<div class="empty-state">
    <div class="empty-icon">📭</div>
    <p class="ar">لا توجد طلبات</p>
    <p class="en">No orders found</p>
  </div>`;
}

function orderCardHTML(o, i) {
  const initials = o.customer_name.trim().charAt(0).toUpperCase();
  const date = new Date(o.created_at).toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' });
  const dateEn = new Date(o.created_at).toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' });
  const statusAr = o.payment_status === 'paid' ? 'مدفوع' : 'معلق';
  const statusEn = o.payment_status === 'paid' ? 'Paid' : 'Pending';

  const productsHTML = o.items.slice(0, 4).map(item => `
    <div class="card-product-row">
      <div>
        <div class="product-name">${escHtml(item.product_name)}</div>
        <div class="product-details">
          <span class="ar">الكمية: ${item.quantity}${item.size ? ` | المقاس: ${escHtml(item.size)}` : ''}</span>
          <span class="en">Qty: ${item.quantity}${item.size ? ` | Size: ${escHtml(item.size)}` : ''}</span>
        </div>
      </div>
      <div class="product-price">${(item.unit_price * item.quantity).toLocaleString()} <span class="ar">ج</span><span class="en">E£</span></div>
    </div>`).join('');

  const moreItems = o.items.length > 4 ? `<div class="card-product-row" style="color:var(--gray-400);font-size:0.82rem">
    <span class="ar">+ ${o.items.length - 4} منتجات أخرى</span>
    <span class="en">+ ${o.items.length - 4} more items</span>
  </div>` : '';

  const imagesHTML = o.images.slice(0, 4).map(img =>
    `<img src="${img.url}" alt="" class="card-thumb" onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2256%22 height=%2256%22><rect width=%2256%22 height=%2256%22 fill=%22%23f3e8ff%22/></svg>'" />`
  ).join('');
  const moreImgs = o.images.length > 4 ? `<div class="more-images">+${o.images.length - 4}</div>` : '';
  const imagesSection = o.images.length ? `<div class="card-images">${imagesHTML}${moreImgs}</div>` : '';

  return `<div class="order-card" style="animation-delay:${i * 0.05}s" onclick="openDetail(${o.id})">
    <div class="card-header">
      <div class="card-customer">
        <div class="customer-avatar">${initials}</div>
        <div>
          <div class="customer-name">${escHtml(o.customer_name)}</div>
          <div class="customer-subtext">
            <span class="ar">رقم العميل: ${o.id}</span>
            <span class="en">Cust #: ${o.id}</span>
          </div>
          <div class="card-date ar">${date}</div>
          <div class="card-date en">${dateEn}</div>
        </div>
      </div>
      <span class="status-badge ${o.payment_status}">
        <span class="ar">${statusAr}</span>
        <span class="en">${statusEn}</span>
      </span>
    </div>
    <div class="card-body">
      <div class="card-products">
        ${productsHTML}${moreItems}
      </div>
      ${imagesSection}
    </div>
    <div class="card-footer">
      <div>
        <div class="card-total-label"><span class="ar">الإجمالي</span><span class="en">Total</span></div>
        <div class="card-total">${o.total_price.toLocaleString()} <span class="ar">جنيه</span><span class="en">EGP</span></div>
      </div>
      <div class="card-actions" onclick="event.stopPropagation()">
        <button class="card-action-btn btn-edit-card" onclick="openEditModal(${o.id})">
          <span class="ar">✏️ تعديل</span><span class="en">✏️ Edit</span>
        </button>
        <button class="card-action-btn btn-delete-card" onclick="deleteOrder(${o.id})">
          <span class="ar">🗑️</span><span class="en">🗑️</span>
        </button>
      </div>
    </div>
  </div>`;
}

// ─── DETAIL MODAL ─────────────────────────────────────────────────────────────

let detailOrderId = null;

async function openDetail(id) {
  detailOrderId = id;
  const o = allOrders.find(x => x.id === id);
  if (!o) return;
  document.getElementById('detailCustomerName').textContent = o.customer_name;

  const statusAr = o.payment_status === 'paid' ? '✅ تم الدفع' : '⏳ لم يتم الدفع';
  const statusEn = o.payment_status === 'paid' ? '✅ Paid' : '⏳ Pending';

  const itemsRowsAr = o.items.map(item =>
    `<tr><td>${escHtml(item.product_name)}</td><td>${item.quantity}</td><td>${escHtml(item.size) || '—'}</td><td>${item.unit_price.toLocaleString()} ج</td><td>${(item.unit_price * item.quantity).toLocaleString()} ج</td></tr>`
  ).join('');
  const itemsRowsEn = o.items.map(item =>
    `<tr><td>${escHtml(item.product_name)}</td><td>${item.quantity}</td><td>${escHtml(item.size) || '—'}</td><td>E£${item.unit_price.toLocaleString()}</td><td>E£${(item.unit_price * item.quantity).toLocaleString()}</td></tr>`
  ).join('');

  const imagesHTML = o.images.map(img =>
    `<img src="${img.url}" class="detail-img" onclick="openImage('${img.url}')" />`
  ).join('') || '<span style="color:var(--gray-400);font-size:0.9rem" class="ar">لا توجد صور</span><span style="color:var(--gray-400);font-size:0.9rem" class="en">No images</span>';

  document.getElementById('detailBody').innerHTML = `
    <div class="detail-section">
      <h4 class="ar">بيانات الطلب</h4><h4 class="en">Order Info</h4>
      <p style="font-size:0.92rem;color:var(--gray-600);margin-bottom:6px">
        <strong class="ar">حالة الدفع:</strong><strong class="en">Payment:</strong>
        <span class="ar" style="margin-right:8px">${statusAr}</span>
        <span class="en" style="margin-left:8px">${statusEn}</span>
      </p>
      ${o.notes ? `<p style="font-size:0.92rem;color:var(--gray-600)"><strong class="ar">ملاحظات:</strong><strong class="en">Notes:</strong> ${escHtml(o.notes)}</p>` : ''}
    </div>
    <div class="detail-section">
      <h4 class="ar">المنتجات</h4><h4 class="en">Products</h4>
      <div class="ar">
        <table class="detail-table">
          <thead><tr><th>المنتج</th><th>الكمية</th><th>المقاس</th><th>سعر الوحدة</th><th>الإجمالي</th></tr></thead>
          <tbody>${itemsRowsAr}</tbody>
        </table>
      </div>
      <div class="en">
        <table class="detail-table">
          <thead><tr><th>Product</th><th>Qty</th><th>Size</th><th>Unit Price</th><th>Total</th></tr></thead>
          <tbody>${itemsRowsEn}</tbody>
        </table>
      </div>
    </div>
    <div class="detail-section">
      <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 18px;background:linear-gradient(135deg,var(--primary-dark),var(--primary));border-radius:var(--radius-sm);color:white">
        <span class="ar" style="font-weight:700">الإجمالي الكلي</span>
        <span class="en" style="font-weight:700">Grand Total</span>
        <strong style="font-size:1.4rem">${o.total_price.toLocaleString()} <span class="ar">جنيه</span><span class="en">EGP</span></strong>
      </div>
    </div>
    <div class="detail-section">
      <h4 class="ar">صور المنتجات</h4><h4 class="en">Product Images</h4>
      <div class="detail-images">${imagesHTML}</div>
    </div>`;

  document.getElementById('detailOverlay').classList.add('open');
}

function closeDetail(e) {
  if (e.target === document.getElementById('detailOverlay')) closeDetailNow();
}
function closeDetailNow() {
  document.getElementById('detailOverlay').classList.remove('open');
}
function editFromDetail() {
  closeDetailNow();
  if (detailOrderId) openEditModal(detailOrderId);
}

function openImage(url) {
  window.open(url, '_blank');
}

// ─── ADD / EDIT MODAL ─────────────────────────────────────────────────────────

function openAddModal() {
  currentEditId = null;
  pendingImages = [];
  existingImages = [];
  imagesToDelete = [];
  document.getElementById('editOrderId').value = '';
  document.getElementById('customerName').value = '';
  document.getElementById('orderNotes').value = '';
  document.getElementById('paymentStatus').value = 'pending';
  document.getElementById('imagesPreview').innerHTML = '';
  document.getElementById('itemsContainer').innerHTML = '';
  document.getElementById('modalTotal').textContent = '0';
  document.getElementById('modalTitleAr').textContent = 'إضافة طلب جديد';
  document.getElementById('modalTitleEn').textContent = 'New Order';

  document.querySelectorAll('.status-btn').forEach(b => b.classList.remove('active'));
  document.querySelector('[data-status="pending"]').classList.add('active');

  addItemRow();
  document.getElementById('modalOverlay').classList.add('open');
}

async function openEditModal(id) {
  const o = allOrders.find(x => x.id === id);
  if (!o) return;

  currentEditId = id;
  pendingImages = [];
  existingImages = [...o.images];
  imagesToDelete = [];

  document.getElementById('editOrderId').value = id;
  document.getElementById('customerName').value = o.customer_name;
  document.getElementById('orderNotes').value = o.notes || '';
  document.getElementById('paymentStatus').value = o.payment_status;
  document.getElementById('modalTitleAr').textContent = 'تعديل الطلب';
  document.getElementById('modalTitleEn').textContent = 'Edit Order';

  document.querySelectorAll('.status-btn').forEach(b => b.classList.remove('active'));
  document.querySelector(`[data-status="${o.payment_status}"]`).classList.add('active');

  document.getElementById('itemsContainer').innerHTML = '';
  o.items.forEach(item => addItemRow(item));
  calcTotal();

  renderExistingImages();
  document.getElementById('modalOverlay').classList.add('open');
}

function renderExistingImages() {
  const preview = document.getElementById('imagesPreview');
  const existHTML = existingImages.map(img => `
    <div class="preview-item" id="prev-ex-${img.id}">
      <img src="${img.url}" />
      <button class="preview-remove" onclick="removeExistingImage(${img.id})">✕</button>
    </div>`).join('');

  const pendHTML = pendingImages.map((f, i) => {
    const url = URL.createObjectURL(f);
    return `<div class="preview-item" id="prev-new-${i}">
      <img src="${url}" />
      <button class="preview-remove" onclick="removePendingImage(${i})">✕</button>
    </div>`;
  }).join('');

  preview.innerHTML = existHTML + pendHTML;
}

function removeExistingImage(id) {
  imagesToDelete.push(id);
  existingImages = existingImages.filter(img => img.id !== id);
  renderExistingImages();
}

function removePendingImage(i) {
  pendingImages.splice(i, 1);
  renderExistingImages();
}

function closeModal(e) {
  if (e.target === document.getElementById('modalOverlay')) closeModalNow();
}
function closeModalNow() {
  document.getElementById('modalOverlay').classList.remove('open');
}

// ─── ITEM ROWS ────────────────────────────────────────────────────────────────

function addItemRow(item = null) {
  const currentSize = item ? item.size : '';
  const sizeOptionsHTML = sizeOptions.map(option => {
    const safe = escHtml(option);
    const selected = option === currentSize ? 'selected' : '';
    return `<option value="${safe}" ${selected}>${safe}</option>`;
  }).join('');
  const customOption = currentSize && !sizeOptions.includes(currentSize)
    ? `<option value="${escHtml(currentSize)}" selected>${escHtml(currentSize)}</option>`
    : '';

  const row = document.createElement('div');
  row.className = 'item-row';
  row.innerHTML = `
    <input type="text" placeholder="اسم المنتج / Product" value="${item ? escHtml(item.product_name) : ''}" class="item-name" oninput="calcTotal()" />
    <input type="number" placeholder="الكمية" min="1" value="${item ? item.quantity : 1}" class="item-qty" oninput="calcTotal()" />
    <select class="item-size">
      <option value="">اختر المقاس / Select size</option>
      ${sizeOptionsHTML}
    </select>
    <input type="number" placeholder="السعر / Price" min="0" step="1" value="${item ? item.unit_price : ''}" class="item-price" oninput="calcTotal()" />
    <button class="remove-item-btn" onclick="this.parentElement.remove(); calcTotal()">✕</button>`;
  document.getElementById('itemsContainer').appendChild(row);
  calcTotal();
}

function calcTotal() {
  let total = 0;
  document.querySelectorAll('.item-row').forEach(row => {
    const price = parseInt(row.querySelector('.item-price').value) || 0;
    const qty   = parseInt(row.querySelector('.item-qty').value)   || 0;
    total += price * qty;
  });
  document.getElementById('modalTotal').textContent = total.toLocaleString();
}

// ─── STATUS ───────────────────────────────────────────────────────────────────

function selectStatus(status, btn) {
  document.querySelectorAll('.status-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('paymentStatus').value = status;
}

// ─── IMAGE HANDLING ───────────────────────────────────────────────────────────

function handleImageSelect(input) {
  const files = Array.from(input.files);
  pendingImages.push(...files);
  renderExistingImages();
  input.value = '';
}

// ─── SAVE ORDER ───────────────────────────────────────────────────────────────

async function saveOrder() {
  const customerName = document.getElementById('customerName').value.trim();
  if (!customerName) { showToast('⚠️ أدخل اسم العميل', 'error'); return; }

  const items = [];
  document.querySelectorAll('.item-row').forEach(row => {
    const name  = row.querySelector('.item-name').value.trim();
    const qty   = parseInt(row.querySelector('.item-qty').value) || 1;
    const size  = row.querySelector('.item-size').value.trim();
    const price = parseInt(row.querySelector('.item-price').value) || 0;
    if (name) items.push({ product_name: name, quantity: qty, size, unit_price: price });
  });

  const payload = {
    customer_name:  customerName,
    payment_status: document.getElementById('paymentStatus').value,
    notes:          document.getElementById('orderNotes').value.trim(),
    items
  };

  try {
    let order;
    if (currentEditId) {
      order = await apiFetch(`/api/orders/${currentEditId}`, {
        method: 'PUT', body: JSON.stringify(payload)
      });
      // Delete removed images
      for (const imgId of imagesToDelete) {
        await apiFetch(`/api/images/${imgId}`, { method: 'DELETE' });
      }
    } else {
      order = await apiFetch('/api/orders', {
        method: 'POST', body: JSON.stringify(payload)
      });
    }

    // Upload new images
    if (pendingImages.length > 0) {
      const fd = new FormData();
      pendingImages.forEach(f => fd.append('images', f));
      await fetch(`/api/orders/${order.id}/images`, { method: 'POST', body: fd });
    }

    closeModalNow();
    showToast(currentEditId ? '✅ تم التعديل بنجاح' : '✅ تمت الإضافة بنجاح', 'success');
    await loadOrders();
    await loadStats();
  } catch (e) {
    showToast('❌ حدث خطأ، حاول مرة أخرى', 'error');
    console.error(e);
  }
}

// ─── DELETE ───────────────────────────────────────────────────────────────────

async function deleteOrder(id) {
  const lang = document.documentElement.getAttribute('data-lang');
  const msg = lang === 'ar' ? 'هل أنت متأكد من حذف هذا الطلب؟' : 'Are you sure you want to delete this order?';
  if (!confirm(msg)) return;
  try {
    await apiFetch(`/api/orders/${id}`, { method: 'DELETE' });
    showToast('🗑️ تم الحذف', 'success');
    await loadOrders();
    await loadStats();
  } catch (e) {
    showToast('❌ خطأ في الحذف', 'error');
  }
}

// ─── TOAST ────────────────────────────────────────────────────────────────────

function showToast(msg, type = '') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast show ${type}`;
  setTimeout(() => t.classList.remove('show'), 3200);
}

// ─── UTILS ────────────────────────────────────────────────────────────────────

function escHtml(s = '') {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ─── INIT ─────────────────────────────────────────────────────────────────────

async function init() {
  initLang();
  await Promise.all([loadStats(), loadOrders()]);
}

init();
