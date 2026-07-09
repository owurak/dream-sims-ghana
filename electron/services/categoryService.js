const { getDb, saveDb } = require("../database/db");
const { randomUUID } = require("crypto");

async function getAllCategories() {
  const db = await getDb();
  const stmt = db.prepare("SELECT * FROM categories");
  const categories = [];
  while (stmt.step()) categories.push(stmt.getAsObject());
  return categories;
}

async function addCategory(name, description) {
  const db = await getDb();
  const id = randomUUID();
  db.run(`INSERT INTO categories (id, name, description) VALUES (?, ?, ?)`, [id, name, description || '']);
  saveDb(db);
  return { id };
}

async function deleteCategory(id) {
  const db = await getDb();
  const check = db.prepare(
    "SELECT COUNT(*) as cnt FROM products WHERE category_id = ? AND status = 'ACTIVE'"
  );
  check.bind([id]);
  check.step();
  if (check.getAsObject().cnt > 0) {
    throw new Error("Cannot delete category that has active products");
  }
  db.run("DELETE FROM categories WHERE id = ?", [id]);
  saveDb(db);
  return { success: true };
}

module.exports = { getAllCategories, addCategory, deleteCategory };