const { getDb, saveDb } = require("../database/db");
const { randomUUID } = require("crypto");

async function getAllCustomers() {
  const db = await getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
  const stmt = db.prepare("SELECT * FROM customers ORDER BY created_at DESC");
  const customers = [];
  while (stmt.step()) customers.push(stmt.getAsObject());
  return customers;
}

async function addCustomer(customer) {
  const db = await getDb();
  const id = randomUUID();
  const name = (customer?.name || "").trim();
  const phone = (customer?.phone || "").trim();
  db.run(
    "INSERT INTO customers (id, name, phone) VALUES (?, ?, ?)",
    [id, name, phone]
  );
  saveDb(db);
  return { id };
}

async function updateCustomer(id, customer) {
  const db = await getDb();
  db.run(
    "UPDATE customers SET name = ?, phone = ? WHERE id = ?",
    [(customer?.name || "").trim(), (customer?.phone || "").trim(), id]
  );
  saveDb(db);
  return true;
}

async function deleteCustomer(id) {
  const db = await getDb();
  db.run("DELETE FROM customers WHERE id = ?", [id]);
  saveDb(db);
  return true;
}

async function upsertCustomer(customer) {
  const name = (customer?.name || "").trim();
  const phone = (customer?.phone || "").trim();
  if (!name && !phone) return null;

  const db = await getDb();
  let existing = null;

  if (phone) {
    const phoneStmt = db.prepare("SELECT * FROM customers WHERE phone = ? LIMIT 1");
    phoneStmt.bind([phone]);
    if (phoneStmt.step()) {
      existing = phoneStmt.getAsObject();
    }
  }

  if (!existing && name) {
    const nameStmt = db.prepare("SELECT * FROM customers WHERE name = ? LIMIT 1");
    nameStmt.bind([name]);
    if (nameStmt.step()) {
      existing = nameStmt.getAsObject();
    }
  }

  if (existing) {
    db.run("UPDATE customers SET name = ?, phone = ? WHERE id = ?", [name || existing.name || "", phone || existing.phone || "", existing.id]);
    saveDb(db);
    return { id: existing.id, name: name || existing.name || "", phone: phone || existing.phone || "" };
  }

  const id = randomUUID();
  db.run("INSERT INTO customers (id, name, phone) VALUES (?, ?, ?)", [id, name, phone]);
  saveDb(db);
  return { id, name, phone };
}

module.exports = { getAllCustomers, addCustomer, updateCustomer, deleteCustomer, upsertCustomer };
