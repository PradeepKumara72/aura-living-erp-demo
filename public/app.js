let activeSofaCatalog = [];
let customerList = [];
let rawMaterialCatalog = [];
let activeProductionJobs = [];
let activeDeliveryJobs = [];
let activeSINJobs = [];

// XSS Sanitization Helper
function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// Initialize Dashboard on Page Load
document.addEventListener('DOMContentLoaded', () => {
    resetDates();
    loadCatalogAndCustomers();
    loadRawMaterialCatalog();
    loadJobs();
    loadPOHistory();
    loadDeliveryNotes();
    loadSINHistory();

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeModal('invoice-modal');
            closeModal('po-modal');
            closeModal('dn-modal');
            closeModal('sin-modal');
            closeModal('customer-modal');
            closeModal('edit-prod-modal');
            closeModal('edit-po-modal');
            closeModal('edit-dn-modal');
            closeModal('edit-inv-modal');
            closeModal('edit-sin-modal');
        }
    });
});

function resetDates() {
    const today = new Date().toISOString().split('T')[0];
    if (document.getElementById('po-date')) document.getElementById('po-date').value = today;
    if (document.getElementById('stock-invoice-date')) document.getElementById('stock-invoice-date').value = today;
    if (document.getElementById('dn-date')) document.getElementById('dn-date').value = today;
    if (document.getElementById('sin-date')) document.getElementById('sin-date').value = today;
}

function onModalOverlayClick(event, modalId) {
    if (event.target.id === modalId) {
        closeModal(modalId);
    }
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.style.display = 'none';
}

function printModal(contentId) {
    window.print();
}

async function switchTab(tabId) {
    document.querySelectorAll('.view-section').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(el => el.classList.remove('active'));

    document.getElementById(`view-${tabId}`).classList.add('active');

    const navButtons = document.querySelectorAll('.nav-btn');
    if (tabId === 'dashboard') {
        navButtons[0].classList.add('active');
        document.getElementById('page-title').innerText = 'Production & Order Tracking';
        loadJobs();
    } else if (tabId === 'create-po') {
        navButtons[1].classList.add('active');
        document.getElementById('page-title').innerText = 'Enter New Purchase Order';
        resetDates();
        if (document.querySelectorAll('#po-items-body tr').length === 0) addNewItemRow();
        loadPOHistory();
    } else if (tabId === 'catalog') {
        navButtons[2].classList.add('active');
        document.getElementById('page-title').innerText = 'Sofa Models Catalog';
        loadCatalogAndCustomers();
    } else if (tabId === 'material-issue') {
        navButtons[3].classList.add('active');
        document.getElementById('page-title').innerText = 'Material Issuance Note (SIN)';
        resetDates();
        await loadRawMaterialCatalog();
        await loadSINActiveJobs();
        loadSINHistory();
    } else if (tabId === 'production-entry') {
        navButtons[4].classList.add('active');
        document.getElementById('page-title').innerText = 'Record Finished Sofa Output';
        await loadProductionActiveJobs();
        if (document.querySelectorAll('#prod-entry-body tr').length === 0) {
            addProductionEntryRow();
        }
        loadProductionLogs();
    } else if (tabId === 'delivery-notes') {
        navButtons[5].classList.add('active');
        document.getElementById('page-title').innerText = 'Delivery Notes (Dispatch Gate Pass)';
        resetDates();
        loadDeliveryActiveJobs();
        loadDeliveryNotes();
    } else if (tabId === 'stock-balances') {
        navButtons[6].classList.add('active');
        document.getElementById('page-title').innerText = 'Raw Material Stock Balances';
        loadStockBalances();
    } else if (tabId === 'stock-in') {
        navButtons[7].classList.add('active');
        document.getElementById('page-title').innerText = 'Stock In - Supplier Invoices';
        resetDates();
        if (document.querySelectorAll('#stock-items-body tr').length === 0) addNewMaterialRow();
        loadMaterialInvoices();
    } else if (tabId === 'material-catalog') {
        navButtons[8].classList.add('active');
        document.getElementById('page-title').innerText = 'Raw Materials Catalog';
        loadRawMaterialCatalog();
    }
}

// ==========================================
// 1. SOFA CATALOG & PURCHASE ORDER LOGIC
// ==========================================
async function loadCatalogAndCustomers(selectedCustomerId = null) {
    try {
        const response = await fetch('/api/orders/catalog');
        const result = await response.json();

        if (result.success) {
            activeSofaCatalog = result.data.catalogs;
            customerList = result.data.customers;
            const allCatalogs = result.data.allCatalogs;

            const custSelect = document.getElementById('po-customer');
            custSelect.innerHTML = '<option value="">Select Customer</option>';
            customerList.forEach((c, idx) => {
                const isSelected = selectedCustomerId ? (c.id === selectedCustomerId) : (idx === 0);
                custSelect.innerHTML += `<option value="${c.id}" ${isSelected ? 'selected' : ''}>${escapeHtml(c.name)}</option>`;
            });

            const catalogBody = document.getElementById('catalog-table-body');
            document.getElementById('catalog-count-badge').innerText = `${allCatalogs.length} Models`;
            catalogBody.innerHTML = '';

            if (allCatalogs.length === 0) {
                catalogBody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-secondary); padding: 20px;">No sofa models in catalog.</td></tr>`;
            } else {
                allCatalogs.forEach(item => {
                    const statusBadge = item.is_active === 1 
                        ? `<span style="color: var(--success); font-weight: 600;">● Active</span>` 
                        : `<span style="color: var(--text-secondary); font-weight: 600;">○ Archived</span>`;

                    catalogBody.innerHTML += `
                        <tr>
                            <td><strong>${escapeHtml(item.item_code)}</strong></td>
                            <td>${escapeHtml(item.description)}</td>
                            <td>${statusBadge}</td>
                            <td style="text-align: center;">
                                <button class="btn btn-danger" onclick="deleteSofaModel(${item.id})">Delete</button>
                            </td>
                        </tr>
                    `;
                });
            }
        }
    } catch (error) {
        console.error('Failed to load sofa catalog:', error);
    }
}

function toggleNewCustomerModal() {
    const modal = document.getElementById('customer-modal');
    modal.style.display = (modal.style.display === 'none' || modal.style.display === '') ? 'flex' : 'none';
}

async function handleQuickAddCustomer(event) {
    event.preventDefault();
    const name = document.getElementById('modal-cust-name').value;
    const address = document.getElementById('modal-cust-address').value;
    const phone = document.getElementById('modal-cust-phone').value;

    try {
        const response = await fetch('/api/orders/customers/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, address, phone })
        });
        const result = await response.json();
        if (result.success) {
            toggleNewCustomerModal();
            document.getElementById('modal-cust-name').value = '';
            document.getElementById('modal-cust-address').value = '';
            document.getElementById('modal-cust-phone').value = '';
            await loadCatalogAndCustomers(result.data.id);
            alert(`✅ Customer "${name}" registered!`);
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert('Server connection error.');
    }
}

async function handleAddSofa(event) {
    event.preventDefault();
    const item_code = document.getElementById('new-item-code').value;
    const description = document.getElementById('new-item-desc').value;

    try {
        const response = await fetch('/api/orders/catalog/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ item_code, description })
        });
        const result = await response.json();
        if (result.success) {
            alert('✅ Sofa Model Added!');
            document.getElementById('add-sofa-form').reset();
            loadCatalogAndCustomers();
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert('Server connection error.');
    }
}

async function deleteSofaModel(id) {
    if (!confirm('Are you sure you want to delete/archive this sofa model?')) return;
    try {
        const response = await fetch(`/api/orders/catalog/${id}`, { method: 'DELETE' });
        const result = await response.json();
        if (result.success) {
            alert(result.message);
            loadCatalogAndCustomers();
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert('Server communication error.');
    }
}

function addNewItemRow() {
    const tbody = document.getElementById('po-items-body');
    const rowIndex = Date.now();

    if (activeSofaCatalog.length === 0) {
        alert('Sofa Catalog is empty. Please add sofa models first.');
        switchTab('catalog');
        return;
    }

    let catalogOptions = '<option value="">-- Choose Sofa Model --</option>';
    activeSofaCatalog.forEach(sofa => {
        catalogOptions += `<option value="${sofa.id}">${escapeHtml(sofa.item_code)} - ${escapeHtml(sofa.description)}</option>`;
    });

    const tr = document.createElement('tr');
    tr.id = `po-row-${rowIndex}`;
    tr.innerHTML = `
        <td><select class="item-select" style="width: 100%;" required>${catalogOptions}</select></td>
        <td><input type="number" min="1" value="1" class="item-qty" style="width: 100%;" oninput="calculatePORowTotal('${rowIndex}')" required></td>
        <td><input type="number" step="0.01" value="0.00" class="item-price" style="width: 100%;" placeholder="0.00" oninput="calculatePORowTotal('${rowIndex}')" required></td>
        <td><input type="text" class="item-total" value="0.00" readonly style="width: 100%; background: transparent; border: none; font-weight: bold; color: var(--success);"></td>
        <td><button type="button" class="btn btn-danger" onclick="removePORow('${rowIndex}')">✕</button></td>
    `;
    tbody.appendChild(tr);
    calculatePOGrandTotal();
}

function calculatePORowTotal(index) {
    const row = document.getElementById(`po-row-${index}`);
    if (!row) return;
    const qty = parseFloat(row.querySelector('.item-qty').value) || 0;
    const price = parseFloat(row.querySelector('.item-price').value) || 0;
    row.querySelector('.item-total').value = (qty * price).toLocaleString('en-US', { minimumFractionDigits: 2 });
    calculatePOGrandTotal();
}

function calculatePOGrandTotal() {
    let grandTotal = 0;
    document.querySelectorAll('#po-items-body tr').forEach(row => {
        const qty = parseFloat(row.querySelector('.item-qty').value) || 0;
        const price = parseFloat(row.querySelector('.item-price').value) || 0;
        grandTotal += (qty * price);
    });
    document.getElementById('po-grand-total').innerText = `USD ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
}

function removePORow(index) {
    const row = document.getElementById(`po-row-${index}`);
    if (row) {
        row.remove();
        calculatePOGrandTotal();
    }
}

async function handlePOSubmit(event) {
    event.preventDefault();
    const items = [];
    document.querySelectorAll('#po-items-body tr').forEach(row => {
        const sofa_model_id = parseInt(row.querySelector('.item-select').value);
        const ordered_qty = parseInt(row.querySelector('.item-qty').value);
        const unit_price = parseFloat(row.querySelector('.item-price').value);
        if (sofa_model_id && ordered_qty > 0 && unit_price > 0) {
            items.push({ sofa_model_id, ordered_qty, unit_price });
        }
    });

    if (items.length === 0) {
        alert('Please add at least one sofa item with price and quantity.');
        return;
    }

    const payload = {
        customer_id: parseInt(document.getElementById('po-customer').value),
        po_no: document.getElementById('po-no').value,
        ho_po_no: document.getElementById('ho-po-no').value,
        order_date: document.getElementById('po-date').value,
        delivery_date: document.getElementById('po-delivery-date').value,
        delivery_location: document.getElementById('po-location').value,
        items
    };

    try {
        const response = await fetch('/api/orders/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await response.json();
        if (result.success) {
            alert(`✅ Job Created! Auto Job No: ${result.data.job_no}`);
            document.getElementById('po-form').reset();
            document.getElementById('po-items-body').innerHTML = '';
            document.getElementById('po-grand-total').innerText = 'USD 0.00';
            resetDates();
            loadPOHistory();
            switchTab('dashboard');
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert('Server communication error.');
    }
}

async function cancelJob(jobId) {
    if (!confirm('Are you sure you want to CANCEL this Purchase Order Job?')) return;
    try {
        const response = await fetch(`/api/orders/cancel/${jobId}`, { method: 'POST' });
        const result = await response.json();
        if (result.success) {
            alert('Job Cancelled.');
            loadJobs();
            loadPOHistory();
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert('Server connection error.');
    }
}

async function deletePO(poId, jobNoLabel = '') {
    const label = jobNoLabel ? ` (${jobNoLabel})` : '';
    if (!confirm(`⚠️ Are you sure you want to PERMANENTLY DELETE this Purchase Order${label}?\n\nNote: Orders with active material issues, production logs, or delivery notes cannot be deleted.`)) {
        return;
    }

    try {
        const response = await fetch(`/api/orders/delete/${poId}`, { method: 'DELETE' });
        const result = await response.json();
        if (result.success) {
            alert(`✅ ${result.message}`);
            closeModal('edit-po-modal');
            closeModal('po-modal');
            loadPOHistory();
            loadJobs();
        } else {
            alert(`❌ ${result.error}`);
        }
    } catch (error) {
        alert('Server connection error.');
    }
}

async function loadPOHistory() {
    const container = document.getElementById('po-history-container');
    if (!container) return;

    const search = document.getElementById('filter-po-search').value;
    const month = document.getElementById('filter-po-month').value;

    try {
        let url = '/api/orders/history?';
        if (search) url += `search=${encodeURIComponent(search)}&`;
        if (month) url += `month=${encodeURIComponent(month)}&`;

        const response = await fetch(url);
        const result = await response.json();

        if (result.success && result.data.length > 0) {
            container.innerHTML = '';
            result.data.forEach(po => {
                container.innerHTML += `
                    <div class="invoice-card" onclick="viewPODetails(${po.id})">
                        <div class="invoice-card-header">
                            <span class="invoice-card-no">${escapeHtml(po.job_no)}</span>
                            <div style="display: flex; align-items: center; gap: 6px;">
                                <span style="font-size: 12px; color: var(--text-secondary); margin-right: 4px;">${escapeHtml(po.order_date)}</span>
                                <button type="button" class="btn btn-secondary" style="padding: 2px 8px; font-size: 11px;" onclick="event.stopPropagation(); openEditPOModal(${po.id});">✏️ Edit</button>
                                <button type="button" class="btn btn-danger" style="padding: 2px 7px; font-size: 11px;" title="Delete PO" onclick="event.stopPropagation(); deletePO(${po.id}, '${escapeHtml(po.job_no)}');">🗑️</button>
                            </div>
                        </div>
                        <div class="invoice-card-supplier">🏢 ${escapeHtml(po.customer_name)}</div>
                        <div style="font-size: 13px; color: var(--primary); font-weight: 600;">PO: ${escapeHtml(po.po_no)} ${po.ho_po_no ? `| HO: ${escapeHtml(po.ho_po_no)}` : ''}</div>
                        <div style="font-size: 12px; color: var(--text-secondary); margin-top: 4px;">${po.total_sofas_count} Sofas (${po.items.length} Models)</div>
                        <div class="invoice-card-amount">USD ${Number(po.total_order_value).toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
                    </div>
                `;
            });
        } else {
            container.innerHTML = '<div style="color:var(--text-secondary); padding: 20px;">No purchase orders matching criteria.</div>';
        }
    } catch (error) {
        console.error('Failed to load PO history:', error);
    }
}

async function viewPODetails(poId) {
    try {
        const response = await fetch(`/api/orders/details/${poId}`);
        const result = await response.json();
        if (result.success) {
            const po = result.data;
            let rowsHtml = '';
            po.items.forEach((item, index) => {
                rowsHtml += `
                    <tr>
                        <td style="text-align:center;">${index + 1}</td>
                        <td><strong>${escapeHtml(item.item_code)}</strong></td>
                        <td>${escapeHtml(item.description)}</td>
                        <td style="text-align:center; font-weight:bold;">${item.ordered_qty}</td>
                        <td style="text-align:right;">${item.unit_price.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                        <td style="text-align:right; font-weight:bold;">${item.total_value.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                    </tr>
                `;
            });

            const editBtn = document.getElementById('btn-open-edit-po');
            if (editBtn) {
                editBtn.onclick = () => {
                    closeModal('po-modal');
                    openEditPOModal(po.id);
                };
            }

            const deleteBtn = document.getElementById('btn-open-delete-po');
            if (deleteBtn) {
                deleteBtn.onclick = () => deletePO(po.id, po.job_no);
            }

            const content = document.getElementById('printable-po-content');
            content.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom: 2px solid #000; padding-bottom: 12px; margin-bottom: 15px;">
                    <div>
                        <h2 style="margin:0; font-size: 20px;">CUSTOMER PURCHASE ORDER & JOB CARD</h2>
                        <span style="font-size: 13px; color: #555;">AURA LIVING MANUFACTURING - PRODUCTION ORDER</span>
                    </div>
                    <div style="text-align:right;">
                        <h3 style="margin:0; color:#0284c7;">JOB NO: ${escapeHtml(po.job_no)}</h3>
                        <span style="font-size: 13px;">Order Date: ${escapeHtml(po.order_date)}</span>
                    </div>
                </div>

                <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 15px; font-size: 13px;">
                    <div>
                        <strong>Customer / Company:</strong> ${escapeHtml(po.customer_name)}<br>
                        <strong>Billing Address:</strong> ${escapeHtml(po.customer_address || 'N/A')}<br>
                        <strong>Phone:</strong> ${escapeHtml(po.customer_phone || 'N/A')}
                    </div>
                    <div style="text-align:right;">
                        <strong>Customer PO No:</strong> ${escapeHtml(po.po_no)}<br>
                        <strong>Head Office PO No:</strong> ${escapeHtml(po.ho_po_no || 'N/A')}<br>
                        <strong>Delivery Due Date:</strong> ${escapeHtml(po.delivery_date || 'N/A')}<br>
                        <strong>Delivery Location:</strong> ${escapeHtml(po.delivery_location || 'N/A')}
                    </div>
                </div>

                <table class="print-table">
                    <thead>
                        <tr>
                            <th style="width: 5%;">#</th>
                            <th style="width: 25%;">Item Code</th>
                            <th style="width: 40%;">Description</th>
                            <th style="width: 10%;">Qty (PCS)</th>
                            <th style="width: 10%;">Unit Price (USD)</th>
                            <th style="width: 10%;">Total (USD)</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                    <tfoot>
                        <tr>
                            <td colspan="5" style="text-align:right; font-weight:bold; font-size:14px;">Total Order Value:</td>
                            <td style="text-align:right; font-weight:bold; font-size:14px;">USD ${Number(po.total_order_value).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                        </tr>
                    </tfoot>
                </table>

                <div style="margin-top: 40px; display:flex; justify-content:space-between;">
                    <div style="border-top: 1px dashed #333; width: 180px; text-align:center; padding-top: 5px; font-size: 12px;">Order Entered By</div>
                    <div style="border-top: 1px dashed #333; width: 180px; text-align:center; padding-top: 5px; font-size: 12px;">Production Manager</div>
                    <div style="border-top: 1px dashed #333; width: 180px; text-align:center; padding-top: 5px; font-size: 12px;">Authorized Signature</div>
                </div>
            `;

            document.getElementById('po-modal').style.display = 'flex';
        }
    } catch (error) {
        alert('Failed to load purchase order details.');
    }
}

async function openEditPOModal(poId) {
    try {
        if (customerList.length === 0 || activeSofaCatalog.length === 0) {
            await loadCatalogAndCustomers();
        }

        const response = await fetch(`/api/orders/details/${poId}`);
        const result = await response.json();
        if (!result.success) {
            alert('Failed to load purchase order details.');
            return;
        }

        const po = result.data;
        document.getElementById('edit-po-id').value = po.id;
        document.getElementById('edit-po-job-title').innerText = po.job_no;
        document.getElementById('edit-po-no').value = po.po_no || '';
        document.getElementById('edit-ho-po-no').value = po.ho_po_no || '';
        document.getElementById('edit-po-date').value = po.order_date || '';
        document.getElementById('edit-po-delivery-date').value = po.delivery_date || '';
        document.getElementById('edit-po-location').value = po.delivery_location || '';

        const modalDeleteBtn = document.getElementById('btn-modal-delete-po');
        if (modalDeleteBtn) {
            modalDeleteBtn.onclick = () => deletePO(po.id, po.job_no);
        }

        const custSelect = document.getElementById('edit-po-customer');
        custSelect.innerHTML = '';
        customerList.forEach(c => {
            const selected = c.id === po.customer_id ? 'selected' : '';
            custSelect.innerHTML += `<option value="${c.id}" ${selected}>${escapeHtml(c.name)}</option>`;
        });

        const tbody = document.getElementById('edit-po-items-body');
        tbody.innerHTML = '';
        po.items.forEach(item => {
            addEditPOItemRow(item);
        });

        calculateEditPOGrandTotal();
        document.getElementById('edit-po-modal').style.display = 'flex';
    } catch (error) {
        alert('Error loading purchase order for editing.');
    }
}

function addEditPOItemRow(existingItem = null) {
    const tbody = document.getElementById('edit-po-items-body');
    const rowIndex = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    const minQty = existingItem ? Math.max(1, existingItem.produced_qty || 0, existingItem.delivered_qty || 0) : 1;
    const isLockedModel = existingItem && ((existingItem.produced_qty || 0) > 0 || (existingItem.delivered_qty || 0) > 0);

    let catalogOptions = '<option value="">-- Choose Sofa Model --</option>';
    activeSofaCatalog.forEach(sofa => {
        const selected = existingItem && sofa.id === existingItem.sofa_model_id ? 'selected' : '';
        catalogOptions += `<option value="${sofa.id}" ${selected}>${escapeHtml(sofa.item_code)} - ${escapeHtml(sofa.description)}</option>`;
    });

    if (existingItem && !activeSofaCatalog.some(s => s.id === existingItem.sofa_model_id)) {
        catalogOptions += `<option value="${existingItem.sofa_model_id}" selected>${escapeHtml(existingItem.item_code)} - ${escapeHtml(existingItem.description)}</option>`;
    }

    const qtyVal = existingItem ? existingItem.ordered_qty : 1;
    const priceVal = existingItem ? existingItem.unit_price : 0;
    const totalVal = (qtyVal * priceVal).toLocaleString('en-US', { minimumFractionDigits: 2 });

    const tr = document.createElement('tr');
    tr.id = `edit-po-row-${rowIndex}`;
    if (existingItem && existingItem.item_id) {
        tr.setAttribute('data-item-id', existingItem.item_id);
    }

    tr.innerHTML = `
        <td>
            <select class="edit-item-select" style="width: 100%; box-sizing: border-box;" ${isLockedModel ? 'disabled' : ''} required>${catalogOptions}</select>
            ${isLockedModel ? `<div style="color: var(--warning); font-size: 11px; margin-top: 3px;">Produced: ${existingItem.produced_qty} | Delivered: ${existingItem.delivered_qty}</div>` : ''}
        </td>
        <td>
            <input type="number" min="${minQty}" value="${qtyVal}" class="edit-item-qty" style="width: 100%; box-sizing: border-box;" oninput="calculateEditPORowTotal('${rowIndex}')" required>
        </td>
        <td>
            <input type="number" step="0.01" min="0.01" value="${priceVal}" class="edit-item-price" style="width: 100%; box-sizing: border-box;" oninput="calculateEditPORowTotal('${rowIndex}')" required>
        </td>
        <td style="text-align: right;">
            <input type="text" class="edit-item-total" value="${totalVal}" readonly style="width: 100%; box-sizing: border-box; text-align: right; background: transparent; border: none; font-weight: bold; color: var(--success); padding-right: 4px;">
        </td>
        <td style="text-align: center;">
            ${isLockedModel ? '<span title="Cannot delete item with production/delivery history" style="color: var(--text-secondary);">🔒</span>' : `<button type="button" class="btn btn-danger" style="padding: 5px 9px;" onclick="removeEditPORow('${rowIndex}')">✕</button>`}
        </td>
    `;
    tbody.appendChild(tr);
    calculateEditPOGrandTotal();
}

function calculateEditPORowTotal(index) {
    const row = document.getElementById(`edit-po-row-${index}`);
    if (!row) return;
    const qty = parseFloat(row.querySelector('.edit-item-qty').value) || 0;
    const price = parseFloat(row.querySelector('.edit-item-price').value) || 0;
    row.querySelector('.edit-item-total').value = (qty * price).toLocaleString('en-US', { minimumFractionDigits: 2 });
    calculateEditPOGrandTotal();
}

function calculateEditPOGrandTotal() {
    let grandTotal = 0;
    document.querySelectorAll('#edit-po-items-body tr').forEach(row => {
        const qty = parseFloat(row.querySelector('.edit-item-qty').value) || 0;
        const price = parseFloat(row.querySelector('.edit-item-price').value) || 0;
        grandTotal += qty * price;
    });
    document.getElementById('edit-po-grand-total').innerText = `USD ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
}

function removeEditPORow(index) {
    const row = document.getElementById(`edit-po-row-${index}`);
    if (row) {
        row.remove();
        calculateEditPOGrandTotal();
    }
}

async function handleUpdatePO(event) {
    event.preventDefault();
    const poId = document.getElementById('edit-po-id').value;
    const items = [];

    document.querySelectorAll('#edit-po-items-body tr').forEach(row => {
        const itemIdAttr = row.getAttribute('data-item-id');
        const sofa_model_id = parseInt(row.querySelector('.edit-item-select').value);
        const ordered_qty = parseInt(row.querySelector('.edit-item-qty').value);
        const unit_price = parseFloat(row.querySelector('.edit-item-price').value);

        if (sofa_model_id && ordered_qty > 0 && unit_price > 0) {
            items.push({
                item_id: itemIdAttr ? parseInt(itemIdAttr) : undefined,
                sofa_model_id,
                ordered_qty,
                unit_price
            });
        }
    });

    if (items.length === 0) {
        alert('Please keep at least one valid sofa item.');
        return;
    }

    const payload = {
        customer_id: parseInt(document.getElementById('edit-po-customer').value),
        po_no: document.getElementById('edit-po-no').value,
        ho_po_no: document.getElementById('edit-ho-po-no').value,
        order_date: document.getElementById('edit-po-date').value,
        delivery_date: document.getElementById('edit-po-delivery-date').value,
        delivery_location: document.getElementById('edit-po-location').value,
        items
    };

    try {
        const response = await fetch(`/api/orders/update/${poId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await response.json();
        if (result.success) {
            alert('✅ Purchase Order updated successfully!');
            closeModal('edit-po-modal');
            loadPOHistory();
            loadJobs();
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert('Server communication error.');
    }
}

async function loadJobs() {
    const container = document.getElementById('jobs-container');
    const statusFilter = document.getElementById('filter-job-status') ? document.getElementById('filter-job-status').value : 'ALL';

    try {
        const response = await fetch(`/api/orders/jobs?status=${statusFilter}`);
        const result = await response.json();

        if (result.success && result.data.length > 0) {
            container.innerHTML = '';
            document.getElementById('stat-total-jobs').innerText = result.data.filter(j => j.status !== 'CANCELLED').length;
            let totalPendingMake = 0;
            let totalReadyDispatch = 0;
            let totalCompleted = 0;

            result.data.forEach(job => {
                let itemsHtml = '';
                job.items.forEach(item => {
                    if (job.status !== 'CANCELLED') {
                        totalPendingMake += item.balance_to_produce;
                        totalReadyDispatch += item.balance_to_deliver;
                    }

                    itemsHtml += `
                        <tr>
                            <td><strong>${escapeHtml(item.item_code)}</strong> - ${escapeHtml(item.description)}</td>
                            <td><span style="color:#38bdf8; font-weight:bold;">${item.ordered_qty}</span></td>
                            <td><span style="color:#22c55e; font-weight:bold;">${item.produced_qty}</span></td>
                            <td><span style="color:#f59e0b; font-weight:bold;">${item.balance_to_produce}</span></td>
                            <td><span style="color:#a855f7; font-weight:bold;">${item.delivered_qty}</span></td>
                            <td><span style="color:#ec4899; font-weight:bold;">${item.balance_to_deliver}</span></td>
                        </tr>
                    `;
                });

                if (job.status === 'COMPLETED') totalCompleted++;

                let badgeClass = 'job-badge';
                let badgeText = job.status;
                if (job.status === 'COMPLETED') badgeClass += ' completed';
                else if (job.status === 'CANCELLED') badgeClass += ' cancelled';
                else if (job.is_overdue) {
                    badgeClass += ' overdue';
                    badgeText = '⚠️ OVERDUE';
                }

                container.innerHTML += `
                    <div class="job-card">
                        <div class="job-card-header">
                            <div>
                                <span class="job-title">${escapeHtml(job.job_no)}</span> 
                                <strong style="margin-left: 10px;">PO: ${escapeHtml(job.po_no)}</strong> 
                                ${job.ho_po_no ? `<span style="color:var(--text-secondary); font-size:12px;">(HO: ${escapeHtml(job.ho_po_no)})</span>` : ''}
                                <span style="margin-left: 15px; color: var(--text-secondary); font-size: 13px;">Customer: ${escapeHtml(job.customer_name)}</span>
                                ${job.delivery_date ? `<span style="margin-left: 15px; font-size: 12px; color:${job.is_overdue ? '#ef4444; font-weight:bold;' : 'var(--text-secondary)'}">Due: ${escapeHtml(job.delivery_date)}</span>` : ''}
                            </div>
                            <div style="display:flex; align-items:center; gap:8px;">
                                <span class="${badgeClass}">${escapeHtml(badgeText)}</span>
                                ${job.status !== 'CANCELLED' ? `<button class="btn btn-secondary" style="font-size:11px; padding:3px 8px;" onclick="openEditPOModal(${job.job_id})">✏️ Edit PO</button>` : ''}
                                ${job.status !== 'COMPLETED' && job.status !== 'CANCELLED' ? `<button class="btn btn-danger" style="font-size:11px; padding:3px 8px;" onclick="cancelJob(${job.job_id})">Cancel Job</button>` : ''}
                            </div>
                        </div>
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th>Item Model</th>
                                    <th>Ordered</th>
                                    <th>Produced</th>
                                    <th>Balance to Make</th>
                                    <th>Delivered</th>
                                    <th>Ready to Dispatch</th>
                                </tr>
                            </thead>
                            <tbody>${itemsHtml}</tbody>
                        </table>
                    </div>
                `;
            });

            document.getElementById('stat-pending-prod').innerText = totalPendingMake;
            document.getElementById('stat-ready-dispatch').innerText = totalReadyDispatch;
            document.getElementById('stat-completed').innerText = totalCompleted;
        } else {
            document.getElementById('stat-total-jobs').innerText = '0';
            document.getElementById('stat-pending-prod').innerText = '0';
            document.getElementById('stat-ready-dispatch').innerText = '0';
            document.getElementById('stat-completed').innerText = '0';
            container.innerHTML = '<div class="loading-state">No jobs found matching criteria.</div>';
        }
    } catch (error) {
        container.innerHTML = '<div class="loading-state">Failed to connect to database.</div>';
    }
}

// ==========================================
// 2. MATERIAL ISSUE (SIN) — IN-STOCK FILTER, EDIT & DELETE
// ==========================================
async function loadSINActiveJobs() {
    try {
        const response = await fetch('/api/production/active-jobs');
        const result = await response.json();
        if (result.success) {
            activeSINJobs = result.data;
            const jobSelect = document.getElementById('sin-job-select');
            jobSelect.innerHTML = '<option value="">-- Choose Job --</option>';

            activeSINJobs.forEach(j => {
                jobSelect.innerHTML += `<option value="${j.id}">${escapeHtml(j.job_no)} | PO: ${escapeHtml(j.po_no)} (${escapeHtml(j.customer_name)})</option>`;
            });

            document.getElementById('sin-item-select').innerHTML = '<option value="">-- Choose Job First --</option>';
            document.getElementById('sin-items-body').innerHTML = '';
        }
    } catch (error) {
        console.error('Failed to load active jobs for SIN:', error);
    }
}

async function onSINJobSelect() {
    const jobId = parseInt(document.getElementById('sin-job-select').value);
    const itemSelect = document.getElementById('sin-item-select');
    document.getElementById('sin-items-body').innerHTML = '';

    if (!jobId) {
        itemSelect.innerHTML = '<option value="">-- Choose Job First --</option>';
        return;
    }

    const job = activeSINJobs.find(j => j.id === jobId);
    if (job) {
        itemSelect.innerHTML = '<option value="">-- Choose Sofa Model --</option>';
        job.items.forEach(item => {
            itemSelect.innerHTML += `
                <option value="${item.po_item_id}">
                    ${escapeHtml(item.item_code)} - ${escapeHtml(item.description)} (Ordered: ${item.ordered_qty})
                </option>
            `;
        });
    }
}

async function onSINItemSelect() {
    const po_item_id = parseInt(document.getElementById('sin-item-select').value);
    if (!po_item_id) return;

    try {
        const response = await fetch(`/api/issues/lot-ref/${po_item_id}`);
        const result = await response.json();
        if (result.success) {
            document.getElementById('sin-lot-ref').value = result.data.lot_ref;
        }
    } catch (error) {
        console.error('Failed to fetch lot reference:', error);
    }

    if (document.querySelectorAll('#sin-items-body tr').length === 0) {
        addSINItemRow();
    }
}

function addSINItemRow() {
    const tbody = document.getElementById('sin-items-body');
    const rowIndex = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    // Filter ONLY materials that have available stock (> 0)
    const inStockMaterials = rawMaterialCatalog.filter(mat => Number(mat.current_stock) > 0);

    if (inStockMaterials.length === 0) {
        alert('⚠️ No raw materials currently have available stock in store.\nPlease record a "Stock In (Supplier Invoice)" first.');
        return;
    }

    let matOptions = '<option value="">-- Choose In-Stock Material --</option>';
    inStockMaterials.forEach(mat => {
        matOptions += `<option value="${mat.id}" data-stock="${mat.current_stock}" data-unit="${escapeHtml(mat.unit)}">${escapeHtml(mat.name)} - ${escapeHtml(mat.description)} (Available: ${mat.current_stock} ${escapeHtml(mat.unit)})</option>`;
    });

    const tr = document.createElement('tr');
    tr.id = `sin-row-${rowIndex}`;
    tr.innerHTML = `
        <td><select class="sin-mat-select" onchange="onSINMatSelect('${rowIndex}')" required>${matOptions}</select></td>
        <td><input type="text" class="sin-stock-display" readonly style="background:transparent; border:none; font-weight:bold; color:var(--primary);"></td>
        <td><input type="number" step="0.01" min="0.01" value="1" class="sin-qty" required></td>
        <td><input type="text" class="sin-unit-display" readonly style="background:transparent; border:none; color:var(--text-secondary);"></td>
        <td><button type="button" class="btn btn-danger" onclick="removeSINRow('${rowIndex}')">✕</button></td>
    `;
    tbody.appendChild(tr);
}

function onSINMatSelect(index) {
    const row = document.getElementById(`sin-row-${index}`);
    const select = row.querySelector('.sin-mat-select');
    const selectedOption = select.options[select.selectedIndex];
    const stock = parseFloat(selectedOption.getAttribute('data-stock')) || 0;
    const unit = selectedOption.getAttribute('data-unit') || '';

    row.querySelector('.sin-stock-display').value = stock > 0 ? `${stock} ${unit}` : '';
    row.querySelector('.sin-unit-display').value = unit;
    const qtyInput = row.querySelector('.sin-qty');
    qtyInput.max = stock;
    if (parseFloat(qtyInput.value) > stock) {
        qtyInput.value = stock;
    }
}

function removeSINRow(index) {
    const row = document.getElementById(`sin-row-${index}`);
    if (row) row.remove();
}

async function handleSINSubmit(event) {
    event.preventDefault();
    const po_id = parseInt(document.getElementById('sin-job-select').value);
    const po_item_id = parseInt(document.getElementById('sin-item-select').value);
    const worker_name = document.getElementById('sin-worker').value;
    const lot_batch_ref = document.getElementById('sin-lot-ref').value;
    const issue_date = document.getElementById('sin-date').value;

    const items = [];
    let isValid = true;

    document.querySelectorAll('#sin-items-body tr').forEach(row => {
        const material_id = parseInt(row.querySelector('.sin-mat-select').value);
        const quantity = parseFloat(row.querySelector('.sin-qty').value);
        const selectedOpt = row.querySelector('.sin-mat-select').options[row.querySelector('.sin-mat-select').selectedIndex];
        const maxStock = parseFloat(selectedOpt.getAttribute('data-stock')) || 0;

        if (material_id && quantity > 0) {
            if (quantity > maxStock) {
                alert(`Error: Issue quantity exceeds available stock (${maxStock})!`);
                isValid = false;
                return;
            }
            items.push({ material_id, quantity });
        }
    });

    if (!isValid || items.length === 0) {
        alert('Please add valid material items to issue.');
        return;
    }

    try {
        const response = await fetch('/api/issues/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ po_id, po_item_id, worker_name, lot_batch_ref, issue_date, items })
        });
        const result = await response.json();
        if (result.success) {
            alert(`✅ Store Issue Note ${result.data.sin_number} created & stock deducted!`);
            document.getElementById('sin-form').reset();
            document.getElementById('sin-items-body').innerHTML = '';
            resetDates();
            await loadRawMaterialCatalog();
            loadSINHistory();
            viewSINDetails(result.data.sin_id);
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert('Server communication error.');
    }
}

async function deleteSIN(sinId, sinNumberLabel = '') {
    const label = sinNumberLabel ? ` (SIN: ${sinNumberLabel})` : '';
    if (!confirm(`⚠️ Are you sure you want to PERMANENTLY DELETE this Store Issue Note${label}?\n\nThe issued raw materials will be automatically returned to store stock.`)) {
        return;
    }

    try {
        const response = await fetch(`/api/issues/delete/${sinId}`, { method: 'DELETE' });
        const result = await response.json();
        if (result.success) {
            alert(`✅ ${result.message}`);
            closeModal('edit-sin-modal');
            closeModal('sin-modal');
            await loadRawMaterialCatalog();
            loadSINHistory();
            loadStockBalances();
        } else {
            alert(`❌ ${result.error}`);
        }
    } catch (error) {
        alert('Server communication error.');
    }
}

async function openEditSINModal(sinId) {
    try {
        await loadRawMaterialCatalog();
        const response = await fetch(`/api/issues/details/${sinId}`);
        const result = await response.json();
        if (!result.success) {
            alert('Failed to load Store Issue Note details.');
            return;
        }

        const sin = result.data;
        document.getElementById('edit-sin-id').value = sin.id;
        document.getElementById('edit-sin-po-id').value = sin.po_id;
        document.getElementById('edit-sin-po-item-id').value = sin.po_item_id;
        document.getElementById('edit-sin-title').innerText = `${sin.sin_number} (${sin.job_no})`;
        document.getElementById('edit-sin-date').value = sin.issue_date || '';
        document.getElementById('edit-sin-worker').value = sin.worker_name || '';
        document.getElementById('edit-sin-lot-ref').value = sin.lot_batch_ref || '';

        const delBtn = document.getElementById('btn-modal-delete-sin');
        if (delBtn) delBtn.onclick = () => deleteSIN(sin.id, sin.sin_number);

        const tbody = document.getElementById('edit-sin-items-body');
        tbody.innerHTML = '';
        sin.items.forEach(item => {
            addEditSINItemRow(item);
        });

        document.getElementById('edit-sin-modal').style.display = 'flex';
    } catch (error) {
        alert('Error loading Store Issue Note for editing.');
    }
}

function addEditSINItemRow(existingItem = null) {
    const tbody = document.getElementById('edit-sin-items-body');
    const rowIndex = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    const existingMatId = existingItem ? existingItem.material_id : null;
    const existingQty = existingItem ? Number(existingItem.quantity) : 0;

    let matOptions = '<option value="">-- Choose Material --</option>';
    rawMaterialCatalog.forEach(mat => {
        const maxAvail = Number(mat.current_stock) + (mat.id === existingMatId ? existingQty : 0);
        if (maxAvail > 0 || mat.id === existingMatId) {
            const selected = mat.id === existingMatId ? 'selected' : '';
            matOptions += `<option value="${mat.id}" data-max="${maxAvail}" data-unit="${escapeHtml(mat.unit)}" ${selected}>${escapeHtml(mat.name)} - ${escapeHtml(mat.description)} (Max: ${maxAvail} ${escapeHtml(mat.unit)})</option>`;
        }
    });

    const initialMax = existingItem ? Number(existingItem.current_stock || 0) + existingQty : 0;
    const initialUnit = existingItem ? existingItem.unit : '';
    const initialQty = existingItem ? existingQty : 1;

    const tr = document.createElement('tr');
    tr.id = `edit-sin-row-${rowIndex}`;
    tr.innerHTML = `
        <td>
            <select class="edit-sin-mat-select" style="width: 100%; box-sizing: border-box;" onchange="onEditSINMatSelect('${rowIndex}')" required>${matOptions}</select>
        </td>
        <td>
            <input type="text" class="edit-sin-max-display" value="${initialMax > 0 ? `${initialMax} ${escapeHtml(initialUnit)}` : ''}" readonly style="width: 100%; background: transparent; border: none; font-weight: bold; color: var(--primary);">
        </td>
        <td>
            <input type="number" step="0.01" min="0.01" ${initialMax > 0 ? `max="${initialMax}"` : ''} value="${initialQty}" class="edit-sin-qty" style="width: 100%; box-sizing: border-box;" required>
        </td>
        <td>
            <input type="text" class="edit-sin-unit-display" value="${escapeHtml(initialUnit)}" readonly style="width: 100%; background: transparent; border: none; color: var(--text-secondary);">
        </td>
        <td style="text-align: center;">
            <button type="button" class="btn btn-danger" style="padding: 5px 9px;" onclick="removeEditSINRow('${rowIndex}')">✕</button>
        </td>
    `;
    tbody.appendChild(tr);
}

function onEditSINMatSelect(index) {
    const row = document.getElementById(`edit-sin-row-${index}`);
    const select = row.querySelector('.edit-sin-mat-select');
    const selectedOption = select.options[select.selectedIndex];
    const maxAvail = parseFloat(selectedOption.getAttribute('data-max')) || 0;
    const unit = selectedOption.getAttribute('data-unit') || '';

    row.querySelector('.edit-sin-max-display').value = maxAvail > 0 ? `${maxAvail} ${unit}` : '';
    row.querySelector('.edit-sin-unit-display').value = unit;
    const qtyInput = row.querySelector('.edit-sin-qty');
    qtyInput.max = maxAvail;
}

function removeEditSINRow(index) {
    const row = document.getElementById(`edit-sin-row-${index}`);
    if (row) row.remove();
}

async function handleUpdateSIN(event) {
    event.preventDefault();
    const sinId = document.getElementById('edit-sin-id').value;
    const items = [];

    document.querySelectorAll('#edit-sin-items-body tr').forEach(row => {
        const material_id = parseInt(row.querySelector('.edit-sin-mat-select').value);
        const quantity = parseFloat(row.querySelector('.edit-sin-qty').value);
        if (material_id && quantity > 0) {
            items.push({ material_id, quantity });
        }
    });

    if (items.length === 0) {
        alert('Please keep at least one valid raw material item.');
        return;
    }

    const payload = {
        po_id: parseInt(document.getElementById('edit-sin-po-id').value),
        po_item_id: parseInt(document.getElementById('edit-sin-po-item-id').value),
        issue_date: document.getElementById('edit-sin-date').value,
        worker_name: document.getElementById('edit-sin-worker').value,
        lot_batch_ref: document.getElementById('edit-sin-lot-ref').value,
        items
    };

    try {
        const response = await fetch(`/api/issues/update/${sinId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await response.json();
        if (result.success) {
            alert(`✅ ${result.message}`);
            closeModal('edit-sin-modal');
            await loadRawMaterialCatalog();
            loadSINHistory();
            loadStockBalances();
        } else {
            alert(`❌ ${result.error}`);
        }
    } catch (error) {
        alert('Server communication error.');
    }
}

async function loadSINHistory() {
    const container = document.getElementById('sin-history-container');
    if (!container) return;

    const search = document.getElementById('filter-sin-search').value;
    const month = document.getElementById('filter-sin-month').value;

    try {
        let url = '/api/issues/history?';
        if (search) url += `search=${encodeURIComponent(search)}&`;
        if (month) url += `month=${encodeURIComponent(month)}&`;

        const response = await fetch(url);
        const result = await response.json();

        if (result.success && result.data.length > 0) {
            container.innerHTML = '';
            result.data.forEach(sin => {
                container.innerHTML += `
                    <div class="invoice-card" onclick="viewSINDetails(${sin.id})">
                        <div class="invoice-card-header">
                            <span class="invoice-card-no">SIN: ${escapeHtml(sin.sin_number)}</span>
                            <div style="display: flex; align-items: center; gap: 6px;">
                                <span style="font-size: 12px; color: var(--text-secondary); margin-right: 4px;">${escapeHtml(sin.issue_date)}</span>
                                <button type="button" class="btn btn-secondary" style="padding: 2px 8px; font-size: 11px;" onclick="event.stopPropagation(); openEditSINModal(${sin.id});">✏️ Edit</button>
                                <button type="button" class="btn btn-danger" style="padding: 2px 7px; font-size: 11px;" title="Delete SIN" onclick="event.stopPropagation(); deleteSIN(${sin.id}, '${escapeHtml(sin.sin_number)}');">🗑️</button>
                            </div>
                        </div>
                        <div class="invoice-card-supplier">👷 Worker: ${escapeHtml(sin.worker_name)}</div>
                        <div style="font-size: 13px; color: var(--primary); font-weight: 600;">Job: ${escapeHtml(sin.job_no)} | Lot: ${escapeHtml(sin.lot_batch_ref)}</div>
                        <div style="font-size: 12px; color: var(--text-secondary); margin-top: 4px;">Model: ${escapeHtml(sin.item_code)}</div>
                        <div class="invoice-card-amount" style="color: var(--warning); font-size: 15px;">${sin.items.length} Materials Issued</div>
                    </div>
                `;
            });
        } else {
            container.innerHTML = '<div style="color:var(--text-secondary); padding: 20px;">No material issue notes found matching criteria.</div>';
        }
    } catch (error) {
        console.error('Failed to load SIN history:', error);
    }
}

async function viewSINDetails(sinId) {
    try {
        const response = await fetch(`/api/issues/details/${sinId}`);
        const result = await response.json();
        if (result.success) {
            const sin = result.data;

            const editSinBtn = document.getElementById('btn-open-edit-sin');
            if (editSinBtn) {
                editSinBtn.onclick = () => {
                    closeModal('sin-modal');
                    openEditSINModal(sin.id);
                };
            }

            const deleteSinBtn = document.getElementById('btn-open-delete-sin');
            if (deleteSinBtn) {
                deleteSinBtn.onclick = () => deleteSIN(sin.id, sin.sin_number);
            }

            let rowsHtml = '';
            sin.items.forEach((item, index) => {
                rowsHtml += `
                    <tr>
                        <td style="text-align:center;">${index + 1}</td>
                        <td><strong>${escapeHtml(item.material_name)}</strong></td>
                        <td>${escapeHtml(item.material_description)}</td>
                        <td style="text-align:center;">${escapeHtml(item.unit)}</td>
                        <td style="text-align:right; font-weight:bold;">${item.quantity.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                    </tr>
                `;
            });

            const content = document.getElementById('printable-sin-content');
            content.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom: 2px solid #000; padding-bottom: 12px; margin-bottom: 15px;">
                    <div>
                        <h2 style="margin:0; font-size: 20px;">STORE ISSUE NOTE (SIN) - MATERIAL REQUISITION</h2>
                        <span style="font-size: 13px; color: #555;">AURA LIVING MANUFACTURING - STORE ISSUANCE</span>
                    </div>
                    <div style="text-align:right;">
                        <h3 style="margin:0; color:#0284c7;">SIN NO: ${escapeHtml(sin.sin_number)}</h3>
                        <span style="font-size: 13px;">Date: ${escapeHtml(sin.issue_date)}</span>
                    </div>
                </div>

                <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 15px; font-size: 13px;">
                    <div>
                        <strong>Job No:</strong> ${escapeHtml(sin.job_no)} (PO: ${escapeHtml(sin.po_no)})<br>
                        <strong>Customer:</strong> ${escapeHtml(sin.customer_name)}<br>
                        <strong>Sofa Model:</strong> ${escapeHtml(sin.item_code)} - ${escapeHtml(sin.sofa_description)}
                    </div>
                    <div style="text-align:right;">
                        <strong>Worker / Supervisor:</strong> ${escapeHtml(sin.worker_name)}<br>
                        <strong>Lot / Batch Ref:</strong> <span style="color:var(--primary); font-weight:bold;">${escapeHtml(sin.lot_batch_ref)}</span>
                    </div>
                </div>

                <table class="print-table">
                    <thead>
                        <tr>
                            <th style="width: 5%;">#</th>
                            <th style="width: 30%;">Material Name</th>
                            <th style="width: 40%;">Description</th>
                            <th style="width: 10%;">Unit</th>
                            <th style="width: 15%;">Issued Qty</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                </table>

                <div style="margin-top: 40px; display:flex; justify-content:space-between;">
                    <div style="border-top: 1px dashed #333; width: 180px; text-align:center; padding-top: 5px; font-size: 12px;">Store Keeper Signature</div>
                    <div style="border-top: 1px dashed #333; width: 180px; text-align:center; padding-top: 5px; font-size: 12px;">Worker / Receiver Signature</div>
                </div>
            `;

            document.getElementById('sin-modal').style.display = 'flex';
        }
    } catch (error) {
        alert('Failed to load store issue note details.');
    }
}

// ==========================================
// 3. PRODUCTION ENTRY (MULTI-ROW WITH DYNAMIC BALANCE TRACKING)
// ==========================================
async function loadProductionActiveJobs() {
    try {
        const response = await fetch('/api/production/active-jobs');
        const result = await response.json();
        if (result.success) {
            activeProductionJobs = result.data;
            refreshAllProductionRows();
        }
    } catch (error) {
        console.error('Failed to load active jobs for production:', error);
    }
}

// Calculate how many units of each po_item_id have already been allocated in OTHER rows
function getAllocatedQtyByOtherRows(excludeRowId = null) {
    const map = new Map();
    document.querySelectorAll('#prod-entry-body tr').forEach(tr => {
        if (excludeRowId && tr.id === excludeRowId) return;
        const itemId = parseInt(tr.querySelector('.prod-row-item')?.value);
        const qty = parseInt(tr.querySelector('.prod-row-qty')?.value) || 0;
        if (itemId && qty > 0) {
            map.set(itemId, (map.get(itemId) || 0) + qty);
        }
    });
    return map;
}

function getEffectiveJobsForRow(rowId) {
    const allocatedMap = getAllocatedQtyByOtherRows(rowId);
    return activeProductionJobs
        .map(job => {
            const items = job.items
                .map(item => {
                    const alreadyAllocated = allocatedMap.get(item.po_item_id) || 0;
                    const effectiveBalance = Math.max(0, item.balance_to_produce - alreadyAllocated);
                    return { ...item, effectiveBalance };
                })
                .filter(item => item.effectiveBalance > 0);
            return { ...job, items };
        })
        .filter(job => job.items.length > 0);
}

function addProductionEntryRow() {
    const tbody = document.getElementById('prod-entry-body');
    const rowId = `prod-row-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    const availableJobs = getEffectiveJobsForRow(rowId);
    if (availableJobs.length === 0) {
        alert('⚠️ No remaining sofa balances available to record across active jobs.');
        return;
    }

    let jobOptions = '<option value="">-- Choose Job --</option>';
    availableJobs.forEach(j => {
        jobOptions += `<option value="${j.id}">${escapeHtml(j.job_no)} | PO: ${escapeHtml(j.po_no)} (${escapeHtml(j.customer_name)})</option>`;
    });

    const tr = document.createElement('tr');
    tr.id = rowId;
    tr.innerHTML = `
        <td>
            <select class="prod-row-job" style="width: 100%;" onchange="onProdRowJobChange('${rowId}')" required>
                ${jobOptions}
            </select>
        </td>
        <td>
            <select class="prod-row-item" style="width: 100%;" onchange="onProdRowItemChange('${rowId}')" required>
                <option value="">-- Choose Job First --</option>
            </select>
        </td>
        <td>
            <input type="number" min="1" value="1" class="prod-row-qty" style="width: 100%; font-weight: bold; color: var(--success);" oninput="onProdRowQtyChange('${rowId}')" required>
        </td>
        <td>
            <input type="text" class="prod-row-barcode" placeholder="Scan / Serial" style="width: 100%;" autocomplete="off">
        </td>
        <td>
            <input type="text" class="prod-row-notes" placeholder="Optional notes" style="width: 100%;" autocomplete="off">
        </td>
        <td style="text-align: center;">
            <button type="button" class="btn btn-danger" style="padding: 5px 9px;" onclick="removeProductionEntryRow('${rowId}')">✕</button>
        </td>
    `;
    tbody.appendChild(tr);

    // Handle barcode scanner Enter key smoothly without premature form submission
    const barcodeInput = tr.querySelector('.prod-row-barcode');
    barcodeInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const availableAfter = getEffectiveJobsForRow(null);
            if (availableAfter.length > 0) {
                addProductionEntryRow();
                const allBarcodeInputs = document.querySelectorAll('.prod-row-barcode');
                if (allBarcodeInputs.length > 0) {
                    allBarcodeInputs[allBarcodeInputs.length - 1].focus();
                }
            }
        }
    });
}

function onProdRowJobChange(rowId) {
    const tr = document.getElementById(rowId);
    if (!tr) return;

    const jobId = parseInt(tr.querySelector('.prod-row-job').value);
    const itemSelect = tr.querySelector('.prod-row-item');
    const qtyInput = tr.querySelector('.prod-row-qty');

    if (!jobId) {
        itemSelect.innerHTML = '<option value="">-- Choose Job First --</option>';
        qtyInput.value = 1;
        refreshAllProductionRows(rowId);
        return;
    }

    const effectiveJobs = getEffectiveJobsForRow(rowId);
    const job = effectiveJobs.find(j => j.id === jobId);

    itemSelect.innerHTML = '<option value="">-- Choose Sofa Model --</option>';
    if (job) {
        job.items.forEach(item => {
            itemSelect.innerHTML += `
                <option value="${item.po_item_id}" data-balance="${item.effectiveBalance}">
                    ${escapeHtml(item.item_code)} - ${escapeHtml(item.description)} (Bal: ${item.effectiveBalance})
                </option>
            `;
        });
    }
    refreshAllProductionRows(rowId);
}

function onProdRowItemChange(rowId) {
    const tr = document.getElementById(rowId);
    if (!tr) return;

    const itemSelect = tr.querySelector('.prod-row-item');
    const qtyInput = tr.querySelector('.prod-row-qty');
    const selectedOpt = itemSelect.options[itemSelect.selectedIndex];

    if (selectedOpt && selectedOpt.value) {
        const maxBal = parseInt(selectedOpt.getAttribute('data-balance')) || 1;
        qtyInput.max = maxBal;
        if (parseInt(qtyInput.value) > maxBal || parseInt(qtyInput.value) <= 0) {
            qtyInput.value = 1;
        }
    }
    refreshAllProductionRows(rowId);
}

function onProdRowQtyChange(rowId) {
    const tr = document.getElementById(rowId);
    if (!tr) return;

    const itemSelect = tr.querySelector('.prod-row-item');
    const qtyInput = tr.querySelector('.prod-row-qty');
    const selectedOpt = itemSelect.options[itemSelect.selectedIndex];

    if (selectedOpt && selectedOpt.value) {
        const maxBal = parseInt(selectedOpt.getAttribute('data-balance')) || 1;
        let val = parseInt(qtyInput.value) || 0;
        if (val > maxBal) {
            qtyInput.value = maxBal;
        }
    }
    refreshAllProductionRows(rowId);
}

function removeProductionEntryRow(rowId) {
    const tr = document.getElementById(rowId);
    if (tr) {
        tr.remove();
        refreshAllProductionRows();
    }
}

// Re-sync job & model dropdown balances across all rows whenever any row changes
function refreshAllProductionRows(changedRowId = null) {
    document.querySelectorAll('#prod-entry-body tr').forEach(tr => {
        if (changedRowId && tr.id === changedRowId) return;

        const jobSelect = tr.querySelector('.prod-row-job');
        const itemSelect = tr.querySelector('.prod-row-item');
        const qtyInput = tr.querySelector('.prod-row-qty');

        const selectedJobId = parseInt(jobSelect.value) || 0;
        const selectedItemId = parseInt(itemSelect.value) || 0;

        const effectiveJobs = getEffectiveJobsForRow(tr.id);

        let jobOptions = '<option value="">-- Choose Job --</option>';
        effectiveJobs.forEach(j => {
            const sel = j.id === selectedJobId ? 'selected' : '';
            jobOptions += `<option value="${j.id}" ${sel}>${escapeHtml(j.job_no)} | PO: ${escapeHtml(j.po_no)} (${escapeHtml(j.customer_name)})</option>`;
        });
        jobSelect.innerHTML = jobOptions;

        const matchedJob = effectiveJobs.find(j => j.id === selectedJobId);
        if (matchedJob) {
            let itemOptions = '<option value="">-- Choose Sofa Model --</option>';
            matchedJob.items.forEach(item => {
                const sel = item.po_item_id === selectedItemId ? 'selected' : '';
                itemOptions += `
                    <option value="${item.po_item_id}" data-balance="${item.effectiveBalance}" ${sel}>
                        ${escapeHtml(item.item_code)} - ${escapeHtml(item.description)} (Bal: ${item.effectiveBalance})
                    </option>
                `;
            });
            itemSelect.innerHTML = itemOptions;

            const matchedItem = matchedJob.items.find(i => i.po_item_id === selectedItemId);
            if (matchedItem) {
                qtyInput.max = matchedItem.effectiveBalance;
                if ((parseInt(qtyInput.value) || 0) > matchedItem.effectiveBalance) {
                    qtyInput.value = matchedItem.effectiveBalance;
                }
            }
        } else {
            itemSelect.innerHTML = '<option value="">-- Choose Job First --</option>';
        }
    });
}

async function handleProductionSubmit(event) {
    if (event) event.preventDefault();

    const entries = [];
    document.querySelectorAll('#prod-entry-body tr').forEach(tr => {
        const po_id = parseInt(tr.querySelector('.prod-row-job').value);
        const po_item_id = parseInt(tr.querySelector('.prod-row-item').value);
        const quantity_produced = parseInt(tr.querySelector('.prod-row-qty').value);
        const barcode_serial = tr.querySelector('.prod-row-barcode').value;
        const notes = tr.querySelector('.prod-row-notes').value;

        if (po_id && po_item_id && quantity_produced > 0) {
            entries.push({ po_id, po_item_id, quantity_produced, barcode_serial, notes });
        }
    });

    if (entries.length === 0) {
        alert('Please fill at least one valid production row.');
        return;
    }

    try {
        const response = await fetch('/api/production/record', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ entries })
        });
        const result = await response.json();
        if (result.success) {
            alert(`✅ ${result.message}`);
            document.getElementById('prod-entry-body').innerHTML = '';
            await loadProductionActiveJobs();
            if (activeProductionJobs.length > 0) {
                addProductionEntryRow();
            }
            loadProductionLogs();
            loadJobs();
        } else {
            alert(`❌ ${result.error}`);
        }
    } catch (error) {
        alert('Server communication error.');
    }
}

async function loadProductionLogs() {
    const tbody = document.getElementById('production-logs-body');
    const search = document.getElementById('filter-prod-search').value;

    try {
        let url = '/api/production/logs?';
        if (search) url += `search=${encodeURIComponent(search)}`;

        const response = await fetch(url);
        const result = await response.json();

        if (result.success && result.data.length > 0) {
            tbody.innerHTML = '';
            result.data.forEach(log => {
                tbody.innerHTML += `
                    <tr>
                        <td style="font-size:12px; color:var(--text-secondary);">${escapeHtml(log.entry_date)}</td>
                        <td><strong>${escapeHtml(log.job_no)}</strong><br><small style="color:var(--text-secondary);">PO: ${escapeHtml(log.po_no)}</small></td>
                        <td>${escapeHtml(log.customer_name)}</td>
                        <td><strong>${escapeHtml(log.item_code)}</strong><br><small style="color:var(--text-secondary);">${escapeHtml(log.description)}</small></td>
                        <td><span style="background: rgba(56, 189, 248, 0.15); color: var(--primary); padding: 2px 6px; border-radius: 4px; font-weight: 600; font-family: monospace;">${escapeHtml(log.barcode_serial)}</span></td>
                        <td style="text-align: right; font-weight: bold; color: var(--success); font-size: 14px;">+${log.quantity_produced}</td>
                        <td style="font-size: 12px; color: var(--text-secondary);">${escapeHtml(log.notes || '-')}</td>
                        <td style="text-align: center; white-space: nowrap;">
                            <button class="btn btn-secondary" style="padding: 3px 8px; font-size: 11px;" onclick="openEditProdModal(${log.id})">✏️ Edit</button>
                            <button class="btn btn-danger" style="padding: 3px 8px; font-size: 11px;" onclick="deleteProductionLog(${log.id})">🗑️</button>
                        </td>
                    </tr>
                `;
            });
        } else {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:20px; color:var(--text-secondary);">No production output logs recorded yet.</td></tr>';
        }
    } catch (error) {
        console.error('Failed to load production logs:', error);
    }
}

async function openEditProdModal(logId) {
    try {
        const response = await fetch(`/api/production/logs/${logId}`);
        const result = await response.json();
        if (result.success) {
            const log = result.data;
            document.getElementById('edit-log-id').value = log.id;
            document.getElementById('edit-log-qty').value = log.quantity_produced;
            document.getElementById('edit-log-barcode').value = log.barcode_serial || '';
            document.getElementById('edit-log-notes').value = log.notes || '';
            document.getElementById('edit-prod-modal').style.display = 'flex';
        }
    } catch (error) {
        alert('Failed to fetch production log details.');
    }
}

async function handleUpdateProductionLog(event) {
    event.preventDefault();
    const id = document.getElementById('edit-log-id').value;
    const quantity_produced = parseInt(document.getElementById('edit-log-qty').value);
    const barcode_serial = document.getElementById('edit-log-barcode').value;
    const notes = document.getElementById('edit-log-notes').value;

    try {
        const response = await fetch(`/api/production/logs/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ quantity_produced, barcode_serial, notes })
        });
        const result = await response.json();
        if (result.success) {
            alert('✅ Production log updated successfully.');
            closeModal('edit-prod-modal');
            loadProductionLogs();
            loadJobs();
            await loadProductionActiveJobs();
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert('Server communication error.');
    }
}

async function deleteProductionLog(logId) {
    if (!confirm('⚠️ Are you sure you want to delete this production log? This will automatically reduce the produced quantity in the job progress.')) return;
    try {
        const response = await fetch(`/api/production/logs/${logId}`, { method: 'DELETE' });
        const result = await response.json();
        if (result.success) {
            alert('✅ Production log deleted and stock adjusted.');
            loadProductionLogs();
            loadJobs();
            await loadProductionActiveJobs();
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert('Server communication error.');
    }
}

// ==========================================
// 4. DELIVERY NOTES & DISPATCH LOGIC
// ==========================================
async function loadDeliveryActiveJobs() {
    try {
        const response = await fetch('/api/delivery/ready-jobs');
        const result = await response.json();
        if (result.success) {
            activeDeliveryJobs = result.data;
            const select = document.getElementById('dn-job-select');
            select.innerHTML = '<option value="">-- Choose Job --</option>';

            activeDeliveryJobs.forEach(job => {
                select.innerHTML += `<option value="${job.id}">${escapeHtml(job.job_no)} | PO: ${escapeHtml(job.po_no)} (${escapeHtml(job.customer_name)})</option>`;
            });

            document.getElementById('dn-items-body').innerHTML = '<tr><td colspan="3" style="text-align:center; padding: 20px; color:var(--text-secondary);">Please select a job above.</td></tr>';
        }
    } catch (error) {
        console.error('Failed to load jobs ready for dispatch:', error);
    }
}

function onDeliveryJobSelect() {
    const jobId = parseInt(document.getElementById('dn-job-select').value);
    const tbody = document.getElementById('dn-items-body');

    if (!jobId) {
        tbody.innerHTML = '<tr><td colspan="3" style="text-align:center; padding: 20px; color:var(--text-secondary);">Please select a job above.</td></tr>';
        return;
    }

    const job = activeDeliveryJobs.find(j => j.id === jobId);
    if (job) {
        document.getElementById('dn-address').value = job.delivery_location || 'Central Distribution Hub';
        tbody.innerHTML = '';

        job.items.forEach(item => {
            tbody.innerHTML += `
                <tr data-po-item-id="${item.po_item_id}">
                    <td><strong>${escapeHtml(item.item_code)}</strong> - ${escapeHtml(item.description)}</td>
                    <td><strong style="color: var(--primary); font-size: 14px;">${item.available_to_deliver}</strong> PCS Ready</td>
                    <td>
                        <input type="number" min="0" max="${item.available_to_deliver}" value="${item.available_to_deliver}" class="dn-dispatch-qty" style="width: 100px; font-weight: bold; color: var(--success);" required>
                    </td>
                </tr>
            `;
        });
    }
}

async function handleDNSubmit(event) {
    event.preventDefault();
    const po_id = parseInt(document.getElementById('dn-job-select').value);
    const dn_number = document.getElementById('dn-number').value;
    const delivery_date = document.getElementById('dn-date').value;
    const delivery_address = document.getElementById('dn-address').value;
    const vehicle_no = document.getElementById('dn-vehicle').value;
    const invoice_no = document.getElementById('dn-invoice-ref').value;

    const items = [];
    document.querySelectorAll('#dn-items-body tr').forEach(tr => {
        const po_item_id = parseInt(tr.getAttribute('data-po-item-id'));
        const qtyInput = tr.querySelector('.dn-dispatch-qty');
        if (po_item_id && qtyInput) {
            const quantity = parseInt(qtyInput.value) || 0;
            if (quantity > 0) {
                items.push({ po_item_id, quantity });
            }
        }
    });

    if (items.length === 0) {
        alert('Please enter dispatch quantity for at least one sofa item.');
        return;
    }

    try {
        const response = await fetch('/api/delivery/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dn_number, po_id, delivery_date, delivery_address, vehicle_no, invoice_no, items })
        });
        const result = await response.json();
        if (result.success) {
            alert(`✅ Delivery Note ${dn_number} Created Successfully!`);
            document.getElementById('dn-form').reset();
            document.getElementById('dn-items-body').innerHTML = '<tr><td colspan="3" style="text-align:center; padding: 20px; color:var(--text-secondary);">Please select a job above.</td></tr>';
            resetDates();
            
            await loadDeliveryActiveJobs();
            loadDeliveryNotes();
            loadJobs();
            viewDNDetails(result.data.dn_id);
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert('Server communication error.');
    }
}

async function deleteDN(dnId, dnNumberLabel = '') {
    const label = dnNumberLabel ? ` (DN: ${dnNumberLabel})` : '';
    if (!confirm(`⚠️ Are you sure you want to PERMANENTLY DELETE this Delivery Note${label}?\n\nThe dispatched sofa quantities will be automatically restored to "Ready for Dispatch".`)) {
        return;
    }

    try {
        const response = await fetch(`/api/delivery/delete/${dnId}`, { method: 'DELETE' });
        const result = await response.json();
        if (result.success) {
            alert(`✅ ${result.message}`);
            closeModal('edit-dn-modal');
            closeModal('dn-modal');
            await loadDeliveryActiveJobs();
            loadDeliveryNotes();
            loadJobs();
        } else {
            alert(`❌ ${result.error}`);
        }
    } catch (error) {
        alert('Server communication error.');
    }
}

async function openEditDNModal(dnId) {
    try {
        const response = await fetch(`/api/delivery/notes/${dnId}`);
        const result = await response.json();
        if (!result.success) {
            alert('Failed to load delivery note details.');
            return;
        }

        const dn = result.data;
        document.getElementById('edit-dn-id').value = dn.id;
        document.getElementById('edit-dn-title').innerText = `DN: ${dn.dn_number} (${dn.job_no})`;
        document.getElementById('edit-dn-number').value = dn.dn_number || '';
        document.getElementById('edit-dn-date').value = dn.delivery_date || '';
        document.getElementById('edit-dn-vehicle').value = dn.vehicle_no || '';
        document.getElementById('edit-dn-invoice-ref').value = dn.invoice_no || '';
        document.getElementById('edit-dn-address').value = dn.delivery_address || '';

        const delBtn = document.getElementById('btn-modal-delete-dn');
        if (delBtn) delBtn.onclick = () => deleteDN(dn.id, dn.dn_number);

        const tbody = document.getElementById('edit-dn-items-body');
        tbody.innerHTML = '';

        (dn.editableItems || []).forEach(item => {
            tbody.innerHTML += `
                <tr data-po-item-id="${item.po_item_id}">
                    <td><strong>${escapeHtml(item.item_code)}</strong> - ${escapeHtml(item.description)}</td>
                    <td><strong style="color: var(--primary);">${item.max_available}</strong> PCS Available</td>
                    <td>
                        <input type="number" min="0" max="${item.max_available}" value="${item.quantity}" class="edit-dn-qty" style="width: 110px; font-weight: bold; color: var(--success);" required>
                    </td>
                </tr>
            `;
        });

        document.getElementById('edit-dn-modal').style.display = 'flex';
    } catch (error) {
        alert('Failed to load delivery note for editing.');
    }
}

async function handleUpdateDN(event) {
    event.preventDefault();
    const dnId = document.getElementById('edit-dn-id').value;
    const items = [];

    document.querySelectorAll('#edit-dn-items-body tr').forEach(tr => {
        const po_item_id = parseInt(tr.getAttribute('data-po-item-id'));
        const quantity = parseInt(tr.querySelector('.edit-dn-qty').value) || 0;
        if (po_item_id && quantity > 0) {
            items.push({ po_item_id, quantity });
        }
    });

    if (items.length === 0) {
        alert('Please keep at least one item with dispatch quantity greater than 0.');
        return;
    }

    const payload = {
        dn_number: document.getElementById('edit-dn-number').value,
        delivery_date: document.getElementById('edit-dn-date').value,
        vehicle_no: document.getElementById('edit-dn-vehicle').value,
        invoice_no: document.getElementById('edit-dn-invoice-ref').value,
        delivery_address: document.getElementById('edit-dn-address').value,
        items
    };

    try {
        const response = await fetch(`/api/delivery/update/${dnId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await response.json();
        if (result.success) {
            alert(`✅ ${result.message}`);
            closeModal('edit-dn-modal');
            await loadDeliveryActiveJobs();
            loadDeliveryNotes();
            loadJobs();
        } else {
            alert(`❌ ${result.error}`);
        }
    } catch (error) {
        alert('Server communication error.');
    }
}

async function loadDeliveryNotes() {
    const container = document.getElementById('dn-history-container');
    if (!container) return;

    const search = document.getElementById('filter-dn-search').value;
    const month = document.getElementById('filter-dn-month').value;

    try {
        let url = '/api/delivery/notes?';
        if (search) url += `search=${encodeURIComponent(search)}&`;
        if (month) url += `month=${encodeURIComponent(month)}&`;

        const response = await fetch(url);
        const result = await response.json();

        if (result.success && result.data.length > 0) {
            container.innerHTML = '';
            result.data.forEach(dn => {
                container.innerHTML += `
                    <div class="invoice-card" onclick="viewDNDetails(${dn.id})">
                        <div class="invoice-card-header">
                            <span class="invoice-card-no">DN: ${escapeHtml(dn.dn_number)}</span>
                            <div style="display: flex; align-items: center; gap: 6px;">
                                <span style="font-size: 12px; color: var(--text-secondary); margin-right: 4px;">${escapeHtml(dn.delivery_date)}</span>
                                <button type="button" class="btn btn-secondary" style="padding: 2px 8px; font-size: 11px;" onclick="event.stopPropagation(); openEditDNModal(${dn.id});">✏️ Edit</button>
                                <button type="button" class="btn btn-danger" style="padding: 2px 7px; font-size: 11px;" title="Delete Delivery Note" onclick="event.stopPropagation(); deleteDN(${dn.id}, '${escapeHtml(dn.dn_number)}');">🗑️</button>
                            </div>
                        </div>
                        <div class="invoice-card-supplier">🏢 ${escapeHtml(dn.customer_name)}</div>
                        <div style="font-size: 13px; color: var(--primary); font-weight: 600;">Job: ${escapeHtml(dn.job_no)} | PO: ${escapeHtml(dn.po_no)}</div>
                        <div style="font-size: 12px; color: var(--text-secondary); margin-top: 4px;">🚚 Vehicle: ${escapeHtml(dn.vehicle_no)} ${dn.invoice_no !== 'N/A' ? `| Inv: ${escapeHtml(dn.invoice_no)}` : ''}</div>
                        <div class="invoice-card-amount" style="color: var(--primary);">${dn.total_sofas} Sofas Dispatched</div>
                    </div>
                `;
            });
        } else {
            container.innerHTML = '<div style="color:var(--text-secondary); padding: 20px;">No delivery notes found matching criteria.</div>';
        }
    } catch (error) {
        console.error('Failed to load delivery notes:', error);
    }
}

async function viewDNDetails(dnId) {
    try {
        const response = await fetch(`/api/delivery/notes/${dnId}`);
        const result = await response.json();
        if (result.success) {
            const dn = result.data;

            const editDnBtn = document.getElementById('btn-open-edit-dn');
            if (editDnBtn) {
                editDnBtn.onclick = () => {
                    closeModal('dn-modal');
                    openEditDNModal(dn.id);
                };
            }

            const deleteDnBtn = document.getElementById('btn-open-delete-dn');
            if (deleteDnBtn) {
                deleteDnBtn.onclick = () => deleteDN(dn.id, dn.dn_number);
            }

            let colLeftHtml = '';
            let colRightHtml = '';

            for (let i = 1; i <= 5; i++) {
                const item = dn.items[i - 1];
                colLeftHtml += `
                    <tr>
                        <td style="text-align:center; font-weight:bold;">${String(i).padStart(2, '0')}</td>
                        <td>${item ? `<strong>${escapeHtml(item.item_code)}</strong> - ${escapeHtml(item.description)}` : ''}</td>
                        <td style="text-align:center; font-weight:bold;">${item ? item.quantity : ''}</td>
                    </tr>
                `;
            }

            for (let i = 6; i <= 10; i++) {
                const item = dn.items[i - 1];
                colRightHtml += `
                    <tr>
                        <td style="text-align:center; font-weight:bold;">${String(i).padStart(2, '0')}</td>
                        <td>${item ? `<strong>${escapeHtml(item.item_code)}</strong> - ${escapeHtml(item.description)}` : ''}</td>
                        <td style="text-align:center; font-weight:bold;">${item ? item.quantity : ''}</td>
                    </tr>
                `;
            }

            const content = document.getElementById('printable-dn-content');
            content.innerHTML = `
                <div class="sandil-dn-container">
                    <div class="sandil-dn-header">
                        <div class="sandil-dn-logo-box">
                            <div style="font-size: 20px;">🛋️</div>
                            <strong style="font-size: 14px; letter-spacing: 0.5px;">Aura Living</strong><br>
                            <small style="font-size: 9px;">Reg No: ENT-2026-884</small>
                        </div>
                        <div class="sandil-dn-center-info">
                            <h1>AURA LIVING MANUFACTURING</h1>
                            <p>450 Industrial Design Park, West Wing.</p>
                            <p>DISPATCH & LOGISTICS DIVISION &nbsp;&bull;&nbsp; GATE PASS</p>
                        </div>
                    </div>

                    <div class="sandil-dn-title-bar">
                        <span></span>
                        <span>DELIVERY NOTE</span>
                        <span style="font-size: 24px; color: #b91c1c; font-family: monospace;">${escapeHtml(dn.dn_number)}</span>
                    </div>

                    <div class="sandil-dn-meta-grid">
                        <div>
                            <div class="sandil-dn-meta-line"><strong>CUSTOMER NAME:</strong> ${escapeHtml(dn.customer_name)}</div>
                            <div class="sandil-dn-meta-line"><strong>DELIVERY ADDRESS:</strong> ${escapeHtml(dn.delivery_address)}</div>
                            <div class="sandil-dn-meta-line"><strong>VEHICLE NO:</strong> ${escapeHtml(dn.vehicle_no || '................................')}</div>
                        </div>
                        <div style="text-align: right;">
                            <div class="sandil-dn-meta-line"><strong>DATE:</strong> ${escapeHtml(dn.delivery_date)}</div>
                            <div class="sandil-dn-meta-line"><strong>P/O NO:</strong> ${escapeHtml(dn.po_no)} ${dn.ho_po_no ? `(HO: ${escapeHtml(dn.ho_po_no)})` : ''}</div>
                            <div class="sandil-dn-meta-line"><strong>INVOICE NO:</strong> ${escapeHtml(dn.invoice_no || '........................')}</div>
                        </div>
                    </div>

                    <div class="sandil-dn-items-grid">
                        <div>
                            <table class="sandil-dn-col-table">
                                <thead>
                                    <tr>
                                        <th style="width: 10%;">No</th>
                                        <th style="width: 70%;">DESCRIPTION OF GOODS</th>
                                        <th style="width: 20%;">QUANTITY</th>
                                    </tr>
                                </thead>
                                <tbody>${colLeftHtml}</tbody>
                            </table>
                        </div>
                        <div>
                            <table class="sandil-dn-col-table">
                                <thead>
                                    <tr>
                                        <th style="width: 10%;">No</th>
                                        <th style="width: 70%;">DESCRIPTION OF GOODS</th>
                                        <th style="width: 20%;">QUANTITY</th>
                                    </tr>
                                </thead>
                                <tbody>${colRightHtml}</tbody>
                            </table>
                        </div>
                    </div>

                    <div class="sandil-dn-footer">
                        <div style="text-align: center; border-top: 1px dotted #000; width: 220px; padding-top: 4px; font-weight: bold; font-size: 12px;">
                            RECEIVED BY
                        </div>
                        <div style="border: 2px solid #000; padding: 6px 14px; text-align: center; border-radius: 4px; font-size: 11px;">
                            <strong>AURA LIVING</strong><br>
                            450 Industrial Design Park,<br>
                            Logistics & Dispatch Unit.
                        </div>
                    </div>
                </div>
            `;

            document.getElementById('dn-modal').style.display = 'flex';
        }
    } catch (error) {
        alert('Failed to load delivery note details.');
    }
}

// ==========================================
// 5. RAW MATERIAL CATALOG & INVENTORY LOGIC
// ==========================================
async function loadRawMaterialCatalog() {
    try {
        const response = await fetch('/api/materials/catalog');
        const result = await response.json();
        if (result.success) {
            rawMaterialCatalog = result.data.materials;
            const allMaterials = result.data.allMaterials || [];

            const datalist = document.getElementById('supplier-datalist');
            datalist.innerHTML = '';
            result.data.suppliers.forEach(s => {
                datalist.innerHTML += `<option value="${escapeHtml(s)}">`;
            });

            const unitDatalist = document.getElementById('unit-suggestions');
            const existingUnits = new Set(['Feet', 'Square Feet', 'Meters', 'Sheets', 'Kg', 'Gram (G)', 'Pcs', 'Bottles', 'Can', 'Packets', 'Rolls', 'Tubes', 'Liters']);
            allMaterials.forEach(m => {
                if (m.unit && !existingUnits.has(m.unit)) {
                    existingUnits.add(m.unit);
                    unitDatalist.innerHTML += `<option value="${escapeHtml(m.unit)}">`;
                }
            });

            const tbody = document.getElementById('material-table-body');
            document.getElementById('material-count-badge').innerText = `${allMaterials.length} Items`;
            tbody.innerHTML = '';

            if (allMaterials.length === 0) {
                tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:20px; color:var(--text-secondary);">No raw materials in catalog. Add items above.</td></tr>`;
            } else {
                allMaterials.forEach(item => {
                    const statusBadge = item.is_active === 1 
                        ? `<span style="color: var(--success); font-weight: 600;">● Active</span>` 
                        : `<span style="color: var(--text-secondary); font-weight: 600;">○ Archived</span>`;

                    tbody.innerHTML += `
                        <tr>
                            <td><strong>${escapeHtml(item.name)}</strong></td>
                            <td>${escapeHtml(item.description)}</td>
                            <td><span style="background: rgba(56, 189, 248, 0.1); color: var(--primary); padding: 3px 8px; border-radius: 4px; font-weight: 500;">${escapeHtml(item.unit)}</span> ${statusBadge}</td>
                            <td style="text-align:center;">
                                <button class="btn btn-danger" onclick="deleteMaterial(${item.id})">Delete</button>
                            </td>
                        </tr>
                    `;
                });
            }
        }
    } catch (error) {
        console.error('Failed to load materials:', error);
    }
}

async function handleAddMaterial(event) {
    event.preventDefault();
    const name = document.getElementById('mat-name').value;
    const description = document.getElementById('mat-desc').value;
    const unit = document.getElementById('mat-unit').value;

    try {
        const response = await fetch('/api/materials/catalog/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, description, unit })
        });
        const result = await response.json();
        if (result.success) {
            alert('✅ Material Added to Catalog!');
            document.getElementById('add-material-form').reset();
            loadRawMaterialCatalog();
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert('Server connection error.');
    }
}

async function deleteMaterial(id) {
    if (!confirm('Are you sure you want to delete/archive this raw material?')) return;
    try {
        const response = await fetch(`/api/materials/catalog/${id}`, { method: 'DELETE' });
        const result = await response.json();
        if (result.success) {
            alert(result.message);
            loadRawMaterialCatalog();
            loadStockBalances();
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert('Server communication error.');
    }
}

async function loadStockBalances() {
    try {
        const response = await fetch('/api/materials/catalog');
        const result = await response.json();
        if (result.success) {
            const tbody = document.getElementById('stock-balance-body');
            tbody.innerHTML = '';
            if (result.data.materials.length === 0) {
                tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:20px; color:var(--text-secondary);">No raw materials recorded yet.</td></tr>`;
            } else {
                result.data.materials.forEach(mat => {
                    tbody.innerHTML += `
                        <tr>
                            <td><strong>${escapeHtml(mat.name)}</strong></td>
                            <td>${escapeHtml(mat.description)}</td>
                            <td>${escapeHtml(mat.unit)}</td>
                            <td style="text-align: right; font-weight: bold; font-size: 15px; color: ${mat.current_stock > 0 ? 'var(--success)' : 'var(--danger)'};">
                                ${mat.current_stock.toLocaleString('en-US', { minimumFractionDigits: 2 })} ${escapeHtml(mat.unit)}
                            </td>
                        </tr>
                    `;
                });
            }
        }
    } catch (error) {
        console.error('Failed to load stock balances:', error);
    }
}

// ==========================================
// 6. STOCK IN (SUPPLIER INVOICE ENTRY, EDIT & DELETE)
// ==========================================
function addNewMaterialRow() {
    const tbody = document.getElementById('stock-items-body');
    const rowIndex = Date.now();

    if (rawMaterialCatalog.length === 0) {
        alert('Raw Materials Catalog is empty. Please add raw materials in the "Raw Materials Catalog" tab first.');
        switchTab('material-catalog');
        return;
    }

    let materialOptions = '<option value="">-- Choose Raw Material --</option>';
    rawMaterialCatalog.forEach(mat => {
        materialOptions += `<option value="${mat.id}" data-unit="${escapeHtml(mat.unit)}">${escapeHtml(mat.name)} - ${escapeHtml(mat.description)}</option>`;
    });

    const tr = document.createElement('tr');
    tr.id = `mat-row-${rowIndex}`;
    tr.innerHTML = `
        <td>
            <select class="mat-select" onchange="onMaterialSelect('${rowIndex}')" required>
                ${materialOptions}
            </select>
        </td>
        <td>
            <input type="text" class="mat-unit-display" placeholder="Unit" readonly style="background: transparent; border: none; color: var(--text-secondary);">
        </td>
        <td>
            <input type="number" step="0.01" min="0.01" value="1" class="mat-qty" oninput="calculateMaterialRowTotal('${rowIndex}')" required>
        </td>
        <td>
            <input type="number" step="0.01" min="0.01" value="0.00" class="mat-price" oninput="calculateMaterialRowTotal('${rowIndex}')" required>
        </td>
        <td>
            <input type="text" class="mat-total" value="0.00" readonly style="background: transparent; border: none; font-weight: bold; color: var(--success);">
        </td>
        <td>
            <button type="button" class="btn btn-danger" onclick="removeMaterialRow('${rowIndex}')">✕</button>
        </td>
    `;
    tbody.appendChild(tr);
}

function onMaterialSelect(index) {
    const row = document.getElementById(`mat-row-${index}`);
    const select = row.querySelector('.mat-select');
    const selectedOption = select.options[select.selectedIndex];
    const unit = selectedOption.getAttribute('data-unit') || '';
    row.querySelector('.mat-unit-display').value = unit;
    calculateMaterialRowTotal(index);
}

function calculateMaterialRowTotal(index) {
    const row = document.getElementById(`mat-row-${index}`);
    if (!row) return;

    const select = row.querySelector('.mat-select');
    const selectedOption = select.options[select.selectedIndex];
    const unit = selectedOption ? selectedOption.getAttribute('data-unit') : '';

    const qty = parseFloat(row.querySelector('.mat-qty').value) || 0;
    const priceInput = parseFloat(row.querySelector('.mat-price').value) || 0;

    let total = 0;
    if (unit === 'Gram (G)' || unit === 'G') {
        total = priceInput;
    } else {
        total = qty * priceInput;
    }

    row.querySelector('.mat-total').value = total.toLocaleString('en-US', { minimumFractionDigits: 2 });
    calculateStockGrandTotal();
}

function calculateStockGrandTotal() {
    let grandTotal = 0;
    document.querySelectorAll('#stock-items-body tr').forEach(row => {
        const select = row.querySelector('.mat-select');
        const selectedOption = select.options[select.selectedIndex];
        const unit = selectedOption ? selectedOption.getAttribute('data-unit') : '';

        const qty = parseFloat(row.querySelector('.mat-qty').value) || 0;
        const priceInput = parseFloat(row.querySelector('.mat-price').value) || 0;

        let total = 0;
        if (unit === 'Gram (G)' || unit === 'G') {
            total = priceInput;
        } else {
            total = qty * priceInput;
        }
        grandTotal += total;
    });
    document.getElementById('stock-grand-total').innerText = `USD ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
}

function removeMaterialRow(index) {
    const row = document.getElementById(`mat-row-${index}`);
    if (row) {
        row.remove();
        calculateStockGrandTotal();
    }
}

async function handleStockInSubmit(event) {
    event.preventDefault();
    const items = [];
    document.querySelectorAll('#stock-items-body tr').forEach(row => {
        const material_id = parseInt(row.querySelector('.mat-select').value);
        const quantity = parseFloat(row.querySelector('.mat-qty').value);
        const unit_price = parseFloat(row.querySelector('.mat-price').value);

        if (material_id && quantity > 0 && unit_price > 0) {
            items.push({ material_id, quantity, unit_price });
        }
    });

    if (items.length === 0) {
        alert('Please add at least one material item with quantity and price.');
        return;
    }

    const payload = {
        supplier_name: document.getElementById('stock-supplier').value,
        invoice_no: document.getElementById('stock-invoice-no').value,
        invoice_date: document.getElementById('stock-invoice-date').value,
        items
    };

    try {
        const response = await fetch('/api/materials/stock-in', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await response.json();
        if (result.success) {
            alert('✅ Stock In Invoice Saved & Stock Balance Updated!');
            document.getElementById('stock-in-form').reset();
            document.getElementById('stock-items-body').innerHTML = '';
            document.getElementById('stock-grand-total').innerText = 'USD 0.00';
            resetDates();
            loadMaterialInvoices();
            loadStockBalances();
            await loadRawMaterialCatalog();
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert('Server communication error.');
    }
}

async function deleteSupplierInvoice(invoiceId, invNoLabel = '') {
    const label = invNoLabel ? ` (INV: ${invNoLabel})` : '';
    if (!confirm(`⚠️ Are you sure you want to PERMANENTLY DELETE this Supplier Invoice${label}?\n\nThe received material quantities will be deducted from current raw material stock.`)) {
        return;
    }

    try {
        const response = await fetch(`/api/materials/invoices/${invoiceId}`, { method: 'DELETE' });
        const result = await response.json();
        if (result.success) {
            alert(`✅ ${result.message}`);
            closeModal('edit-inv-modal');
            closeModal('invoice-modal');
            loadMaterialInvoices();
            loadStockBalances();
            await loadRawMaterialCatalog();
        } else {
            alert(`❌ ${result.error}`);
        }
    } catch (error) {
        alert('Server communication error.');
    }
}

async function openEditInvoiceModal(invoiceId) {
    try {
        if (rawMaterialCatalog.length === 0) {
            await loadRawMaterialCatalog();
        }

        const response = await fetch(`/api/materials/invoices/${invoiceId}`);
        const result = await response.json();
        if (!result.success) {
            alert('Failed to load invoice details.');
            return;
        }

        const inv = result.data;
        document.getElementById('edit-inv-id').value = inv.id;
        document.getElementById('edit-inv-title').innerText = `INV: ${inv.invoice_no}`;
        document.getElementById('edit-inv-supplier').value = inv.supplier_name || '';
        document.getElementById('edit-inv-no').value = inv.invoice_no || '';
        document.getElementById('edit-inv-date').value = inv.invoice_date || '';

        const delBtn = document.getElementById('btn-modal-delete-inv');
        if (delBtn) delBtn.onclick = () => deleteSupplierInvoice(inv.id, inv.invoice_no);

        const tbody = document.getElementById('edit-inv-items-body');
        tbody.innerHTML = '';
        inv.items.forEach(item => {
            addEditInvoiceItemRow(item);
        });

        calculateEditInvGrandTotal();
        document.getElementById('edit-inv-modal').style.display = 'flex';
    } catch (error) {
        alert('Error loading invoice for editing.');
    }
}

function addEditInvoiceItemRow(existingItem = null) {
    const tbody = document.getElementById('edit-inv-items-body');
    const rowIndex = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    let materialOptions = '<option value="">-- Choose Raw Material --</option>';
    rawMaterialCatalog.forEach(mat => {
        const selected = existingItem && mat.id === existingItem.material_id ? 'selected' : '';
        materialOptions += `<option value="${mat.id}" data-unit="${escapeHtml(mat.unit)}" ${selected}>${escapeHtml(mat.name)} - ${escapeHtml(mat.description)}</option>`;
    });

    if (existingItem && !rawMaterialCatalog.some(m => m.id === existingItem.material_id)) {
        materialOptions += `<option value="${existingItem.material_id}" data-unit="${escapeHtml(existingItem.unit)}" selected>${escapeHtml(existingItem.material_name)} - ${escapeHtml(existingItem.material_description)}</option>`;
    }

    const unitVal = existingItem ? existingItem.unit : '';
    const qtyVal = existingItem ? existingItem.quantity : 1;
    const priceVal = existingItem ? existingItem.unit_price : 0;
    const totalVal = (qtyVal * priceVal).toLocaleString('en-US', { minimumFractionDigits: 2 });

    const tr = document.createElement('tr');
    tr.id = `edit-inv-row-${rowIndex}`;
    tr.innerHTML = `
        <td>
            <select class="edit-inv-mat-select" style="width: 100%; box-sizing: border-box;" onchange="onEditInvMatSelect('${rowIndex}')" required>${materialOptions}</select>
        </td>
        <td>
            <input type="text" class="edit-inv-unit-display" value="${escapeHtml(unitVal)}" readonly style="width: 100%; background: transparent; border: none; color: var(--text-secondary);">
        </td>
        <td>
            <input type="number" step="0.01" min="0.01" value="${qtyVal}" class="edit-inv-qty" style="width: 100%; box-sizing: border-box;" oninput="calculateEditInvRowTotal('${rowIndex}')" required>
        </td>
        <td>
            <input type="number" step="0.01" min="0.01" value="${priceVal}" class="edit-inv-price" style="width: 100%; box-sizing: border-box;" oninput="calculateEditInvRowTotal('${rowIndex}')" required>
        </td>
        <td style="text-align: right;">
            <input type="text" class="edit-inv-total" value="${totalVal}" readonly style="width: 100%; text-align: right; background: transparent; border: none; font-weight: bold; color: var(--success);">
        </td>
        <td style="text-align: center;">
            <button type="button" class="btn btn-danger" style="padding: 5px 9px;" onclick="removeEditInvRow('${rowIndex}')">✕</button>
        </td>
    `;
    tbody.appendChild(tr);
    calculateEditInvGrandTotal();
}

function onEditInvMatSelect(index) {
    const row = document.getElementById(`edit-inv-row-${index}`);
    const select = row.querySelector('.edit-inv-mat-select');
    const selectedOption = select.options[select.selectedIndex];
    const unit = selectedOption.getAttribute('data-unit') || '';
    row.querySelector('.edit-inv-unit-display').value = unit;
    calculateEditInvRowTotal(index);
}

function calculateEditInvRowTotal(index) {
    const row = document.getElementById(`edit-inv-row-${index}`);
    if (!row) return;
    const qty = parseFloat(row.querySelector('.edit-inv-qty').value) || 0;
    const price = parseFloat(row.querySelector('.edit-inv-price').value) || 0;
    row.querySelector('.edit-inv-total').value = (qty * price).toLocaleString('en-US', { minimumFractionDigits: 2 });
    calculateEditInvGrandTotal();
}

function calculateEditInvGrandTotal() {
    let grandTotal = 0;
    document.querySelectorAll('#edit-inv-items-body tr').forEach(row => {
        const qty = parseFloat(row.querySelector('.edit-inv-qty').value) || 0;
        const price = parseFloat(row.querySelector('.edit-inv-price').value) || 0;
        grandTotal += qty * price;
    });
    document.getElementById('edit-inv-grand-total').innerText = `USD ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
}

function removeEditInvRow(index) {
    const row = document.getElementById(`edit-inv-row-${index}`);
    if (row) {
        row.remove();
        calculateEditInvGrandTotal();
    }
}

async function handleUpdateInvoice(event) {
    event.preventDefault();
    const invoiceId = document.getElementById('edit-inv-id').value;
    const items = [];

    document.querySelectorAll('#edit-inv-items-body tr').forEach(row => {
        const material_id = parseInt(row.querySelector('.edit-inv-mat-select').value);
        const quantity = parseFloat(row.querySelector('.edit-inv-qty').value);
        const unit_price = parseFloat(row.querySelector('.edit-inv-price').value);
        if (material_id && quantity > 0 && unit_price > 0) {
            items.push({ material_id, quantity, unit_price });
        }
    });

    if (items.length === 0) {
        alert('Please keep at least one valid material item.');
        return;
    }

    const payload = {
        supplier_name: document.getElementById('edit-inv-supplier').value,
        invoice_no: document.getElementById('edit-inv-no').value,
        invoice_date: document.getElementById('edit-inv-date').value,
        items
    };

    try {
        const response = await fetch(`/api/materials/invoices/${invoiceId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await response.json();
        if (result.success) {
            alert(`✅ ${result.message}`);
            closeModal('edit-inv-modal');
            loadMaterialInvoices();
            loadStockBalances();
            await loadRawMaterialCatalog();
        } else {
            alert(`❌ ${result.error}`);
        }
    } catch (error) {
        alert('Server communication error.');
    }
}

async function loadMaterialInvoices() {
    const container = document.getElementById('supplier-invoices-container');
    const search = document.getElementById('filter-invoice-search').value;
    const month = document.getElementById('filter-invoice-month').value;

    try {
        let url = '/api/materials/invoices?';
        if (search) url += `search=${encodeURIComponent(search)}&`;
        if (month) url += `month=${encodeURIComponent(month)}&`;

        const response = await fetch(url);
        const result = await response.json();

        if (result.success && result.data.length > 0) {
            container.innerHTML = '';
            result.data.forEach(inv => {
                container.innerHTML += `
                    <div class="invoice-card" onclick="viewInvoiceDetails(${inv.id})">
                        <div class="invoice-card-header">
                            <span class="invoice-card-no">INV: ${escapeHtml(inv.invoice_no)}</span>
                            <div style="display: flex; align-items: center; gap: 6px;">
                                <span style="font-size: 12px; color: var(--text-secondary); margin-right: 4px;">${escapeHtml(inv.invoice_date)}</span>
                                <button type="button" class="btn btn-secondary" style="padding: 2px 8px; font-size: 11px;" onclick="event.stopPropagation(); openEditInvoiceModal(${inv.id});">✏️ Edit</button>
                                <button type="button" class="btn btn-danger" style="padding: 2px 7px; font-size: 11px;" title="Delete Invoice" onclick="event.stopPropagation(); deleteSupplierInvoice(${inv.id}, '${escapeHtml(inv.invoice_no)}');">🗑️</button>
                            </div>
                        </div>
                        <div class="invoice-card-supplier">🏢 ${escapeHtml(inv.supplier_name)}</div>
                        <div style="font-size: 13px; color: var(--text-secondary);">${inv.items.length} Material Items Received</div>
                        <div class="invoice-card-amount">USD ${Number(inv.total_amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
                    </div>
                `;
            });
        } else {
            container.innerHTML = '<div style="color:var(--text-secondary); padding: 20px;">No purchase invoices matching criteria.</div>';
        }
    } catch (error) {
        console.error('Failed to load supplier invoices:', error);
    }
}

async function viewInvoiceDetails(invoiceId) {
    try {
        const response = await fetch(`/api/materials/invoices/${invoiceId}`);
        const result = await response.json();
        if (result.success) {
            const inv = result.data;

            const editInvBtn = document.getElementById('btn-open-edit-inv');
            if (editInvBtn) {
                editInvBtn.onclick = () => {
                    closeModal('invoice-modal');
                    openEditInvoiceModal(inv.id);
                };
            }

            const deleteInvBtn = document.getElementById('btn-open-delete-inv');
            if (deleteInvBtn) {
                deleteInvBtn.onclick = () => deleteSupplierInvoice(inv.id, inv.invoice_no);
            }

            let rowsHtml = '';
            inv.items.forEach((item, index) => {
                rowsHtml += `
                    <tr>
                        <td style="text-align:center;">${index + 1}</td>
                        <td><strong>${escapeHtml(item.material_name)}</strong></td>
                        <td>${escapeHtml(item.material_description)}</td>
                        <td style="text-align:center;">${escapeHtml(item.unit)}</td>
                        <td style="text-align:right;">${item.quantity.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                        <td style="text-align:right;">${item.unit_price.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                        <td style="text-align:right;">${item.total_price.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                    </tr>
                `;
            });

            const content = document.getElementById('printable-invoice-content');
            content.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom: 2px solid #000; padding-bottom: 12px; margin-bottom: 15px;">
                    <div>
                        <h2 style="margin:0; font-size: 20px;">GOODS RECEIVED NOTE (GRN) / PURCHASE INVOICE</h2>
                        <span style="font-size: 13px; color: #555;">AURA LIVING MANUFACTURING - MATERIAL INWARD</span>
                    </div>
                    <div style="text-align:right;">
                        <h3 style="margin:0; color:#0284c7;">INVOICE NO: ${escapeHtml(inv.invoice_no)}</h3>
                        <span style="font-size: 13px;">Date: ${escapeHtml(inv.invoice_date)}</span>
                    </div>
                </div>

                <div style="margin-bottom: 15px; font-size: 14px;">
                    <strong>Supplier / Company:</strong> ${escapeHtml(inv.supplier_name)}
                </div>

                <table class="print-table">
                    <thead>
                        <tr>
                            <th style="width: 5%;">#</th>
                            <th style="width: 25%;">Item Name</th>
                            <th style="width: 30%;">Description</th>
                            <th style="width: 10%;">Unit</th>
                            <th style="width: 10%;">Qty</th>
                            <th style="width: 10%;">Unit Price (USD)</th>
                            <th style="width: 10%;">Total (USD)</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                    <tfoot>
                        <tr>
                            <td colspan="6" style="text-align:right; font-weight:bold; font-size:14px;">Grand Total:</td>
                            <td style="text-align:right; font-weight:bold; font-size:14px;">USD ${Number(inv.total_amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                        </tr>
                    </tfoot>
                </table>

                <div style="margin-top: 40px; display:flex; justify-content:space-between;">
                    <div style="border-top: 1px dashed #333; width: 180px; text-align:center; padding-top: 5px; font-size: 12px;">Store Keeper Signature</div>
                    <div style="border-top: 1px dashed #333; width: 180px; text-align:center; padding-top: 5px; font-size: 12px;">Checked / Received By</div>
                </div>
            `;

            document.getElementById('invoice-modal').style.display = 'flex';
        }
    } catch (error) {
        alert('Failed to load invoice details.');
    }
}

// ==========================================
// 7. CLEAR ALL TRANSACTION DATA (KEEP CATALOGS)
// ==========================================
async function handleResetDemoData() {
    const userInput = prompt(
        '⚠️ CLEAR ALL TRANSACTION DATA\n\n' +
        'This will permanently clear all Purchase Orders, Material Issues (SIN), Production Logs, Delivery Notes, and reset Raw Material Stock balances to 0.\n\n' +
        '✅ Your Sofa Models Catalog, Raw Materials Catalog, and Customers will be KEPT.\n\n' +
        'Type RESET below to confirm:'
    );

    if (userInput === null) return;
    if (userInput.trim() !== 'RESET') {
        alert('❌ Cancelled: You must type RESET in capital letters to clear data.');
        return;
    }

    try {
        const response = await fetch('/api/orders/reset-demo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ confirmToken: 'RESET' })
        });
        const result = await response.json();
        if (result.success) {
            alert(`✅ ${result.message}`);
            document.getElementById('stat-total-jobs').innerText = '0';
            document.getElementById('stat-pending-prod').innerText = '0';
            document.getElementById('stat-ready-dispatch').innerText = '0';
            document.getElementById('stat-completed').innerText = '0';
            await loadCatalogAndCustomers();
            await loadRawMaterialCatalog();
            loadJobs();
            loadPOHistory();
            loadDeliveryNotes();
            loadSINHistory();
            loadStockBalances();
            loadMaterialInvoices();
            loadProductionLogs();
            switchTab('dashboard');
        } else {
            alert(`❌ Error: ${result.error}`);
        }
    } catch (error) {
        alert('Server connection error.');
    }
}