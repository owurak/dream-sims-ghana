const { getDb, saveDb } = require("./db");
const bcrypt = require("bcryptjs");
const { randomUUID } = require("crypto");

async function initDatabase() {
  const db = await getDb();

  // Core tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      status TEXT DEFAULT 'ACTIVE',
      failed_attempts INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      contact_person TEXT,
      phone TEXT,
      email TEXT,
      address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      sku TEXT UNIQUE,
      name TEXT NOT NULL,
      category_id TEXT,
      supplier_id TEXT,
      description TEXT,
      cost_price REAL,
      selling_price REAL,
      quantity INTEGER DEFAULT 0,
      reorder_level INTEGER DEFAULT 10,
      barcode TEXT,
      vat_applicable INTEGER DEFAULT 1,
      status TEXT DEFAULT 'ACTIVE',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sales (
      id TEXT PRIMARY KEY,
      invoice_number TEXT UNIQUE,
      user_id TEXT,
      customer_name TEXT,
      customer_phone TEXT,
      subtotal REAL,
      vat_total REAL,
      discount_total REAL,
      grand_total REAL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sale_items (
      id TEXT PRIMARY KEY,
      sale_id TEXT,
      product_id TEXT,
      quantity INTEGER,
      unit_price REAL,
      vat_rate REAL,
      discount_percent REAL,
      line_total REAL
    );

    CREATE TABLE IF NOT EXISTS stock_transactions (
      id TEXT PRIMARY KEY,
      product_id TEXT,
      transaction_type TEXT,
      quantity INTEGER,
      reference_type TEXT,
      reference_id TEXT,
      user_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      action_type TEXT,
      record_type TEXT,
      record_id TEXT,
      previous_value TEXT,
      new_value TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS purchases (
      id TEXT PRIMARY KEY,
      invoice_number TEXT UNIQUE,
      product_id TEXT,
      supplier_id TEXT,
      quantity INTEGER,
      cost_price REAL,
      total_cost REAL,
      notes TEXT,
      user_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id TEXT PRIMARY KEY,
      po_number TEXT UNIQUE,
      supplier_id TEXT,
      user_id TEXT,
      status TEXT DEFAULT 'Draft',
      total REAL,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS purchase_order_items (
      id TEXT PRIMARY KEY,
      po_id TEXT,
      product_id TEXT,
      quantity INTEGER,
      unit_price REAL,
      line_total REAL
    );

    CREATE TABLE IF NOT EXISTS inventory_adjustments (
      id TEXT PRIMARY KEY,
      product_id TEXT,
      adjustment_type TEXT,
      reason TEXT,
      quantity INTEGER,
      notes TEXT,
      user_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      role_filter TEXT DEFAULT 'ALL',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL,
      related_id TEXT,
      is_read INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sale_reversals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL,
      reversed_by INTEGER NOT NULL,
      reason TEXT NOT NULL,
      reversed_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY(sale_id) REFERENCES sales(id)
    );

    CREATE TABLE IF NOT EXISTS shifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      opened_at TEXT NOT NULL,
      closed_at TEXT,
      starting_cash REAL NOT NULL DEFAULT 0,
      ending_cash REAL,
      expected_cash REAL,
      variance REAL
    );

    CREATE TABLE IF NOT EXISTS active_sessions (
      user_id TEXT PRIMARY KEY,
      shift_id INTEGER NOT NULL
    );
  `);

  // Seed default admin (sql.js-correct API — no .get()/.run(), use bind()/step())
  const check = db.prepare("SELECT id FROM users WHERE email = ?");
  check.bind(["admin@sims.local"]);
  const adminExists = check.step();
  check.free();

  if (!adminExists) {
    const hash = bcrypt.hashSync("Admin@2026!", 12);
    db.run(
      "INSERT INTO users (id, full_name, email, password_hash, role, status, failed_attempts, created_at) VALUES (?, ?, ?, ?, 'ADMIN', 'ACTIVE', 0, datetime('now'))",
      [randomUUID(), "System Administrator", "admin@sims.local", hash]
    );
    console.log("✅ Default admin user created (admin@sims.local).");
  } else {
    console.log("✅ Admin user already exists.");
  }

  await saveDb(db);
  console.log("✅ Schema & seeds initialized");

  // Column migration — safe to run every startup, no-ops if column already exists
  try {
    db.exec("ALTER TABLE sales ADD COLUMN customer_phone TEXT");
  } catch (err) {
    // Ignore if the column already exists.
  }

  // Audit log immutability (PRD 6.2) — once written, entries can never be changed or removed
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS prevent_audit_update
    BEFORE UPDATE ON audit_logs
    BEGIN
      SELECT RAISE(ABORT, 'Audit log entries cannot be modified');
    END;

    CREATE TRIGGER IF NOT EXISTS prevent_audit_delete
    BEFORE DELETE ON audit_logs
    BEGIN
      SELECT RAISE(ABORT, 'Audit log entries cannot be deleted');
    END;
  `);

  await saveDb(db);
  console.log("✅ Shift tables & audit log immutability initialized");
}

module.exports = { initDatabase };