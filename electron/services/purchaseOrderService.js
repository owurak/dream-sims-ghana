const { getDb, saveDb } = require("../database/db");
const { randomUUID } = require("crypto");
const { createNotification } = require("./notificationService");

async function createPurchaseOrder(poData) {
  const db = await getDb();
  const poId = randomUUID();
  const poNumber = `PO-${Date.now()}`;
  let total = 0;

  if (!poData.items || !poData.items.length) {
    throw new Error('Purchase order must contain at least one item');
  }

  // Calculate total
  poData.items.forEach(item => {
    total += item.quantity * item.unitPrice;
  });

  const initialStatus = total > 5000 ? 'Pending' : 'Draft';

  // Insert PO header
  db.run(`
    INSERT INTO purchase_orders (id, po_number, supplier_id, user_id, status, total, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [poId, poNumber, poData.supplierId, poData.userId, initialStatus, total, poData.notes || '']);

  // Insert items
  const insertItem = db.prepare(`
    INSERT INTO purchase_order_items (id, po_id, product_id, quantity, unit_price, line_total)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const item of poData.items) {
    const lineTotal = item.quantity * item.unitPrice;
    insertItem.run([randomUUID(), poId, item.productId, item.quantity, item.unitPrice, lineTotal]);
  }

  saveDb(db);
  return { poId, poNumber };
}

async function getAllPurchaseOrders() {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT po.*, s.name as supplier_name, u.full_name as user_name
    FROM purchase_orders po
    LEFT JOIN suppliers s ON po.supplier_id = s.id
    LEFT JOIN users u ON po.user_id = u.id
    ORDER BY po.created_at DESC
  `);
  const orders = [];
  while (stmt.step()) orders.push(stmt.getAsObject());
  return orders;
}

async function updatePOStatus(poId, newStatus, userId, reason) {
  const db = await getDb();
  const allowedStatuses = ['Draft', 'Pending', 'Approved', 'Ordered', 'Received', 'Cancelled', 'Rejected'];
  if (!allowedStatuses.includes(newStatus)) {
    throw new Error('Invalid status');
  }

  const poStmt = db.prepare("SELECT * FROM purchase_orders WHERE id = ?");
  poStmt.bind([poId]);
  if (!poStmt.step()) {
    throw new Error('Purchase order not found');
  }
  const po = poStmt.getAsObject();

  if (newStatus === 'Rejected' && !reason) {
    throw new Error('Rejection reason is required');
  }

  const allowedTransitions = {
    Draft: ['Pending', 'Cancelled', 'Rejected'],
    Pending: ['Approved', 'Cancelled', 'Rejected'],
    Approved: ['Ordered', 'Cancelled', 'Rejected'],
    Ordered: ['Received', 'Cancelled'],
    Received: [],
    Cancelled: [],
    Rejected: []
  };

  if (po.status && !allowedTransitions[po.status]?.includes(newStatus)) {
    throw new Error(`Invalid status transition from ${po.status} to ${newStatus}`);
  }

  if (newStatus === 'Approved' && po.status === 'Pending' && po.total > 5000 && userId) {
    const userStmt = db.prepare("SELECT role FROM users WHERE id = ?");
    userStmt.bind([userId]);
    if (userStmt.step()) {
      const user = userStmt.getAsObject();
      if (user.role !== 'ADMIN') {
        throw new Error('Admin approval is required for purchase orders above GHS 5,000');
      }
    }
  }

  if (newStatus === 'Received' && po.status !== 'Received') {
    const itemsStmt = db.prepare("SELECT * FROM purchase_order_items WHERE po_id = ?");
    itemsStmt.bind([poId]);
    const items = [];
    while (itemsStmt.step()) items.push(itemsStmt.getAsObject());

    for (const item of items) {
      const prodStmt = db.prepare("SELECT * FROM products WHERE id = ?");
      prodStmt.bind([item.product_id]);
      if (!prodStmt.step()) continue;
      const product = prodStmt.getAsObject();

      const qty = item.quantity;
      const costPrice = item.unit_price;
      const totalCost = qty * costPrice;
      const newQty = product.quantity + qty;
      const totalCostBefore = product.cost_price * product.quantity;
      const newCostPrice = newQty > 0 ? (totalCostBefore + totalCost) / newQty : costPrice;

      db.run("UPDATE products SET quantity = ?, cost_price = ? WHERE id = ?",
        [newQty, newCostPrice, item.product_id]);

      db.run(`
        INSERT INTO stock_transactions (id, product_id, transaction_type, quantity, reference_type, reference_id, user_id)
        VALUES (?, ?, 'IN', ?, 'purchase_order', ?, ?)
      `, [randomUUID(), item.product_id, qty, poId, userId]);
    }
  }

  db.run(`UPDATE purchase_orders SET status = ?, updated_at = datetime('now') WHERE id = ?`, [newStatus, poId]);
  if (newStatus === 'Rejected' && reason) {
    db.run(`UPDATE purchase_orders SET notes = ? WHERE id = ?`, [reason, poId]);
  }
  await createNotification(po.user_id, null, 'PO Status Updated', `Purchase Order #${po.po_number} is now ${newStatus}.`, 'PO_STATUS', poId);
  saveDb(db);
  return true;
}

module.exports = { createPurchaseOrder, getAllPurchaseOrders, updatePOStatus };