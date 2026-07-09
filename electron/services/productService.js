const { getDb, saveDb } = require("../database/db");
const { randomUUID } = require("crypto");

async function getAllProducts() {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT p.*, c.name as category_name, s.name as supplier_name
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    LEFT JOIN suppliers s ON p.supplier_id = s.id
    WHERE p.status = 'ACTIVE'
  `);
  const products = [];
  while (stmt.step()) {
    products.push(stmt.getAsObject());
  }
  return products;
}

async function addProduct(product) {
  const db = await getDb();
  const id = randomUUID();
  const sku = product.sku || `SKU-${Date.now()}`;
  db.run(`
    INSERT INTO products (id, sku, name, category_id, supplier_id, description, cost_price, selling_price, quantity, reorder_level, barcode, vat_applicable)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    id, sku, product.name, product.category_id, product.supplier_id,
    product.description || '', product.cost_price, product.selling_price,
    product.quantity || 0, product.reorder_level || 10,
    product.barcode || '', product.vat_applicable ? 1 : 0
  ]);
  saveDb(db);
  return { id, sku };
}

async function updateProduct(id, product) {
  const db = await getDb();
  db.run(`
    UPDATE products
    SET name=?, category_id=?, supplier_id=?, description=?,
        cost_price=?, selling_price=?, quantity=?, reorder_level=?,
        barcode=?, vat_applicable=?
    WHERE id=?
  `, [
    product.name, product.category_id, product.supplier_id,
    product.description, product.cost_price, product.selling_price,
    product.quantity, product.reorder_level,
    product.barcode, product.vat_applicable ? 1 : 0,
    id
  ]);
  saveDb(db);
  return true;
}

async function deleteProduct(id) {
  const db = await getDb();
  db.run(`UPDATE products SET status='INACTIVE' WHERE id=?`, [id]);
  saveDb(db);
  return true;
}

module.exports = { getAllProducts, addProduct, updateProduct, deleteProduct };