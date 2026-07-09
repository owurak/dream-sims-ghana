const { getDb, saveDb } = require("../database/db");
const { randomUUID } = require("crypto");
const { createNotification } = require("./notificationService");

// Record a stock-in (purchase)
async function createPurchase(purchaseData) {
  const db = await getDb();
  const id = randomUUID();
  const invoiceNumber = `STIN-${Date.now()}`;
  const totalCost = purchaseData.quantity * purchaseData.costPrice;

  // Insert purchase record
  db.run(`
    INSERT INTO purchases (id, invoice_number, product_id, supplier_id, quantity, cost_price, total_cost, notes, user_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    id, invoiceNumber, purchaseData.productId, purchaseData.supplierId,
    purchaseData.quantity, purchaseData.costPrice, totalCost,
    purchaseData.notes || '', purchaseData.userId
  ]);

  // Update product quantity and cost price (weighted average)
  const prodStmt = db.prepare("SELECT * FROM products WHERE id = ?");
  prodStmt.bind([purchaseData.productId]);
  let product = null;
  if (prodStmt.step()) {
    product = prodStmt.getAsObject();
  }
  if (product) {
    const newQty = product.quantity + purchaseData.quantity;
    // Weighted average cost price
    const totalCostBefore = product.cost_price * product.quantity;
    const newCostPrice = (totalCostBefore + totalCost) / newQty;
    db.run("UPDATE products SET quantity = ?, cost_price = ? WHERE id = ?",
      [newQty, newCostPrice, purchaseData.productId]);

    const supplierStmt = db.prepare("SELECT name FROM suppliers WHERE id = ?");
    supplierStmt.bind([purchaseData.supplierId]);
    let supplierName = 'supplier';
    if (supplierStmt.step()) {
      supplierName = supplierStmt.getAsObject().name || supplierName;
    }

    await createNotification(null, 'INVENTORY_MANAGER', 'Stock Received',
      `${purchaseData.quantity} units of ${product.name} received from ${supplierName}.`,
      'STOCK_RECEIVED', id);
  }

  // Log stock transaction
  db.run(`
    INSERT INTO stock_transactions (id, product_id, transaction_type, quantity, reference_type, reference_id, user_id)
    VALUES (?, ?, 'IN', ?, 'purchase', ?, ?)
  `, [randomUUID(), purchaseData.productId, purchaseData.quantity, id, purchaseData.userId]);

  saveDb(db);
  return { id, invoiceNumber };
}

// Get all purchases
async function getAllPurchases() {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT p.*, pr.name as product_name, s.name as supplier_name, u.full_name as user_name
    FROM purchases p
    LEFT JOIN products pr ON p.product_id = pr.id
    LEFT JOIN suppliers s ON p.supplier_id = s.id
    LEFT JOIN users u ON p.user_id = u.id
    ORDER BY p.created_at DESC
  `);
  const purchases = [];
  while (stmt.step()) purchases.push(stmt.getAsObject());
  return purchases;
}

module.exports = { createPurchase, getAllPurchases };