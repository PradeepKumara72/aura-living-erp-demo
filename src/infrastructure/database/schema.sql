-- SQLite Database Schema for Factory Complex ERP

PRAGMA foreign_keys = ON;

-- 1. User & Roles
CREATE TABLE IF NOT EXISTS roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role_name TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role_id INTEGER NOT NULL,
    full_name TEXT NOT NULL,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (role_id) REFERENCES roles(id)
);

-- 2. Material Catalog & Raw Materials
CREATE TABLE IF NOT EXISTS raw_materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    unit TEXT NOT NULL,
    current_stock REAL DEFAULT 0.0,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. Suppliers
CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    phone TEXT,
    address TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 4. Material Stock In Invoices
CREATE TABLE IF NOT EXISTS material_invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    supplier_name TEXT NOT NULL,
    invoice_no TEXT NOT NULL,
    invoice_date DATE NOT NULL,
    total_amount REAL NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 5. Material Stock In Line Items
CREATE TABLE IF NOT EXISTS material_invoice_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    material_invoice_id INTEGER NOT NULL,
    material_id INTEGER NOT NULL,
    unit TEXT NOT NULL,
    quantity REAL NOT NULL,
    unit_price REAL NOT NULL,
    total_price REAL NOT NULL,
    FOREIGN KEY (material_invoice_id) REFERENCES material_invoices(id) ON DELETE CASCADE,
    FOREIGN KEY (material_id) REFERENCES raw_materials(id)
);

-- 6. Store Issue Notes (SIN / Material Issuance to Factory Workers)
CREATE TABLE IF NOT EXISTS store_issue_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sin_number TEXT UNIQUE NOT NULL,
    po_id INTEGER NOT NULL,
    po_item_id INTEGER NOT NULL,
    worker_name TEXT NOT NULL,
    lot_batch_ref TEXT NOT NULL,
    issue_date DATE NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (po_id) REFERENCES purchase_orders(id),
    FOREIGN KEY (po_item_id) REFERENCES po_items(id)
);

-- 7. Store Issue Note Line Items (Issued Raw Materials)
CREATE TABLE IF NOT EXISTS store_issue_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    store_issue_id INTEGER NOT NULL,
    material_id INTEGER NOT NULL,
    unit TEXT NOT NULL,
    quantity REAL NOT NULL,
    FOREIGN KEY (store_issue_id) REFERENCES store_issue_notes(id) ON DELETE CASCADE,
    FOREIGN KEY (material_id) REFERENCES raw_materials(id)
);

-- 8. Sofa Catalog
CREATE TABLE IF NOT EXISTS sofa_models (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_code TEXT UNIQUE NOT NULL,
    description TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 9. Bill of Materials (BOM)
CREATE TABLE IF NOT EXISTS sofa_bom (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sofa_model_id INTEGER NOT NULL,
    raw_material_id INTEGER NOT NULL,
    required_qty REAL NOT NULL,
    FOREIGN KEY (sofa_model_id) REFERENCES sofa_models(id) ON DELETE CASCADE,
    FOREIGN KEY (raw_material_id) REFERENCES raw_materials(id)
);

-- 10. Customers
CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    address TEXT,
    phone TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 11. Jobs (Purchase Orders)
CREATE TABLE IF NOT EXISTS purchase_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_no TEXT UNIQUE NOT NULL,
    po_no TEXT NOT NULL,
    ho_po_no TEXT,
    customer_id INTEGER NOT NULL,
    order_date DATE NOT NULL,
    delivery_date DATE,
    delivery_location TEXT,
    status TEXT DEFAULT 'PENDING',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(id)
);

-- 12. Purchase Order Line Items
CREATE TABLE IF NOT EXISTS po_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    po_id INTEGER NOT NULL,
    sofa_model_id INTEGER NOT NULL,
    ordered_qty INTEGER NOT NULL,
    produced_qty INTEGER DEFAULT 0,
    delivered_qty INTEGER DEFAULT 0,
    unit_price REAL NOT NULL,
    total_value REAL NOT NULL,
    FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE CASCADE,
    FOREIGN KEY (sofa_model_id) REFERENCES sofa_models(id)
);

-- 13. Finished Goods Production Log
CREATE TABLE IF NOT EXISTS production_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    po_id INTEGER NOT NULL,
    po_item_id INTEGER NOT NULL,
    barcode_serial TEXT,
    quantity_produced INTEGER NOT NULL,
    notes TEXT,
    entry_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER,
    FOREIGN KEY (po_id) REFERENCES purchase_orders(id),
    FOREIGN KEY (po_item_id) REFERENCES po_items(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
);

-- 14. Delivery Notes
CREATE TABLE IF NOT EXISTS delivery_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dn_number TEXT UNIQUE NOT NULL,
    po_id INTEGER NOT NULL,
    delivery_date DATE NOT NULL,
    delivery_address TEXT NOT NULL,
    vehicle_no TEXT,
    invoice_no TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (po_id) REFERENCES purchase_orders(id)
);

-- 15. Delivery Note Items
CREATE TABLE IF NOT EXISTS delivery_note_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    delivery_note_id INTEGER NOT NULL,
    po_item_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    FOREIGN KEY (delivery_note_id) REFERENCES delivery_notes(id) ON DELETE CASCADE,
    FOREIGN KEY (po_item_id) REFERENCES po_items(id)
);

-- 16. Invoices
CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_number TEXT UNIQUE NOT NULL,
    po_id INTEGER NOT NULL,
    delivery_note_id INTEGER,
    invoice_date DATE NOT NULL,
    sub_total REAL NOT NULL,
    advance_paid REAL DEFAULT 0.0,
    balance_to_be_paid REAL NOT NULL,
    status TEXT DEFAULT 'UNPAID',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (po_id) REFERENCES purchase_orders(id),
    FOREIGN KEY (delivery_note_id) REFERENCES delivery_notes(id)
);

-- 17. Petty Cash
CREATE TABLE IF NOT EXISTS petty_cash (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    transaction_type TEXT NOT NULL,
    category TEXT NOT NULL,
    amount REAL NOT NULL,
    description TEXT,
    voucher_no TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);