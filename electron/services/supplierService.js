const { getDb, saveDb } = require("../database/db");
const { randomUUID } = require("crypto");

async function getAllSuppliers() {
  const db = await getDb();
  const stmt = db.prepare("SELECT * FROM suppliers");
  const suppliers = [];
  while (stmt.step()) suppliers.push(stmt.getAsObject());
  return suppliers;
}

async function addSupplier(supplier) {
  const db = await getDb();
  const id = randomUUID();
  db.run(`INSERT INTO suppliers (id, name, contact_person, phone, email, address) VALUES (?, ?, ?, ?, ?, ?)`,
    [id, supplier.name, supplier.contact_person || '', supplier.phone || '', supplier.email || '', supplier.address || '']);
  saveDb(db);
  return { id };
}

async function updateSupplier(id, supplier) {
  const db = await getDb();
  db.run(`
    UPDATE suppliers
    SET name=?, contact_person=?, phone=?, email=?, address=?
    WHERE id=?
  `, [
    supplier.name, supplier.contact_person || '', 
    supplier.phone || '', supplier.email || '', supplier.address || '',
    id
  ]);
  saveDb(db);
  return true;
}

async function deleteSupplier(id) {
  const db = await getDb();
  db.run(`DELETE FROM suppliers WHERE id=?`, [id]);
  saveDb(db);
  return true;
}

module.exports = { getAllSuppliers, addSupplier, deleteSupplier, updateSupplier };