const { getDb, saveDb } = require("../database/db");
const { randomUUID } = require("crypto");
const { createNotification } = require("./notificationService");

async function createAdjustment(adjData) {
  const db = await getDb();
  const id = randomUUID();

  // Validate product exists
  const prodStmt = db.prepare("SELECT * FROM products WHERE id = ?");
  prodStmt.bind([adjData.productId]);
  if (!prodStmt.step()) throw new Error("Product not found");
  const product = prodStmt.getAsObject();

  // For decrease, check sufficient stock
  if (adjData.type === 'decrease' && product.quantity < adjData.quantity) {
    throw new Error(`Insufficient stock. Available: ${product.quantity}, requested decrease: ${adjData.quantity}`);
  }

  // Record adjustment
  db.run(`
    INSERT INTO inventory_adjustments (id, product_id, adjustment_type, reason, quantity, notes, user_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [id, adjData.productId, adjData.type, adjData.reason, adjData.quantity, adjData.notes || '', adjData.userId]);

  // Update product quantity
  const newQty = adjData.type === 'increase'
    ? product.quantity + adjData.quantity
    : product.quantity - adjData.quantity;
  db.run("UPDATE products SET quantity = ? WHERE id = ?", [newQty, adjData.productId]);

  // Log in stock_transactions
  db.run(`
    INSERT INTO stock_transactions (id, product_id, transaction_type, quantity, reference_type, reference_id, user_id)
    VALUES (?, ?, 'ADJ', ?, 'adjustment', ?, ?)
  `, [randomUUID(), adjData.productId, adjData.quantity, id, adjData.userId]);

  if (newQty <= 0) {
    await createNotification(null, 'ALL', 'Out of Stock', `${product.name} is now out of stock.`, 'OUT_OF_STOCK', adjData.productId);
  } else if (newQty <= product.reorder_level) {
    await createNotification(null, 'INVENTORY_MANAGER', 'Low Stock', `${product.name} stock is below reorder level (${newQty}/${product.reorder_level}).`, 'LOW_STOCK', adjData.productId);
  }

  saveDb(db);
  return { id };
}

async function getAllAdjustments() {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT a.*, p.name as product_name, u.full_name as user_name
    FROM inventory_adjustments a
    LEFT JOIN products p ON a.product_id = p.id
    LEFT JOIN users u ON a.user_id = u.id
    ORDER BY a.created_at DESC
  `);
  const adjustments = [];
  while (stmt.step()) adjustments.push(stmt.getAsObject());
  return adjustments;
}

module.exports = { createAdjustment, getAllAdjustments };