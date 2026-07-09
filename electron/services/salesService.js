const { getDb, saveDb } = require("../database/db");
const { randomUUID } = require("crypto");
const { createNotification } = require("./notificationService");

// Create a new sale with multiple items
async function createSale(saleData) {
  const db = await getDb();

  if (!saleData.items || !saleData.items.length) {
    throw new Error('Cart is empty');
  }

  const saleId = randomUUID();
  const invoiceNumber = `INV-${Date.now()}`;

  // Validate stock for each item
  const productCache = {};
  for (const item of saleData.items) {
    if (!item.quantity || item.quantity < 1) {
      throw new Error('Each sale item must have a quantity greater than zero');
    }
    const prodStmt = db.prepare("SELECT * FROM products WHERE id = ?");
    prodStmt.bind([item.productId]);
    if (!prodStmt.step()) throw new Error(`Product ${item.productId} not found`);
    const product = prodStmt.getAsObject();
    if (product.quantity < item.quantity) {
      throw new Error(`Insufficient stock for ${product.name}. Available: ${product.quantity}, requested: ${item.quantity}`);
    }
    productCache[item.productId] = product;
  }

  // Calculate totals
  let subtotal = 0;
  const processedItems = saleData.items.map(item => {
    const discountPercent = Number(item.discountPercent || 0);
    if (discountPercent > 10 && !saleData.managerApproved) {
      throw new Error('Discounts above 10% require manager approval');
    }
    const lineTotal = item.quantity * item.unitPrice;
    const discountAmount = lineTotal * discountPercent / 100;
    const lineAfterDiscount = lineTotal - discountAmount;
    const vatRate = item.vatRate === undefined ? 0.125 : Number(item.vatRate);
    const vatAmount = lineAfterDiscount * vatRate;
    const grandLineTotal = lineAfterDiscount + vatAmount;
    subtotal += lineTotal; // pre-discount subtotal for receipt
    return {
      id: randomUUID(),
      saleId,
      productId: item.productId,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      vatRate,
      discountPercent: item.discountPercent || 0,
      lineTotal: grandLineTotal
    };
  });

  const discountTotal = saleData.items.reduce((sum, item) => {
    return sum + (item.quantity * item.unitPrice * (item.discountPercent || 0) / 100);
  }, 0);
  const vatTotal = processedItems.reduce((sum, item) => {
    const lineBeforeVat = item.quantity * item.unitPrice - (item.quantity * item.unitPrice * item.discountPercent / 100);
    return sum + (lineBeforeVat * item.vatRate);
  }, 0);
  const grandTotal = processedItems.reduce((sum, item) => sum + item.lineTotal, 0);

  // Insert sale header
  db.run(`
    INSERT INTO sales (id, invoice_number, user_id, customer_name, customer_phone, subtotal, vat_total, discount_total, grand_total)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [saleId, invoiceNumber, saleData.userId, saleData.customerName || '', saleData.customerPhone || '', subtotal, vatTotal, discountTotal, grandTotal]);

  // Insert sale items
  const insertItem = db.prepare(`
    INSERT INTO sale_items (id, sale_id, product_id, quantity, unit_price, vat_rate, discount_percent, line_total)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const item of processedItems) {
    insertItem.run([item.id, item.saleId, item.productId, item.quantity, item.unitPrice, item.vatRate, item.discountPercent, item.lineTotal]);
  }

  // Deduct stock and log transactions
  const updateProduct = db.prepare("UPDATE products SET quantity = quantity - ? WHERE id = ?");
  const insertTransaction = db.prepare(`
    INSERT INTO stock_transactions (id, product_id, transaction_type, quantity, reference_type, reference_id, user_id)
    VALUES (?, ?, 'OUT', ?, 'sale', ?, ?)
  `);
  for (const item of saleData.items) {
    const product = productCache[item.productId];
    const newQty = product.quantity - item.quantity;
    updateProduct.run([item.quantity, item.productId]);
    insertTransaction.run([randomUUID(), item.productId, item.quantity, saleId, saleData.userId]);

    if (newQty <= 0) {
      await createNotification(null, 'ALL', 'Out of Stock', `${product.name} is now out of stock.`, 'OUT_OF_STOCK', item.productId);
    } else if (newQty <= product.reorder_level) {
      await createNotification(null, 'INVENTORY_MANAGER', 'Low Stock', `${product.name} stock is below reorder level (${newQty}/${product.reorder_level}).`, 'LOW_STOCK', item.productId);
    }
  }

  saveDb(db);
  return { saleId, invoiceNumber, grandTotal };
}

// Get all sales
async function getAllSales() {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT s.*, u.full_name as cashier_name
    FROM sales s
    LEFT JOIN users u ON s.user_id = u.id
    ORDER BY s.created_at DESC
  `);
  const sales = [];
  while (stmt.step()) sales.push(stmt.getAsObject());
  return sales;
}

// Get sale details with items
async function getSaleById(saleId) {
  const db = await getDb();
  const saleStmt = db.prepare(`
    SELECT s.*, u.full_name as cashier_name
    FROM sales s
    LEFT JOIN users u ON s.user_id = u.id
    WHERE s.id = ?
  `);
  saleStmt.bind([saleId]);
  if (!saleStmt.step()) return null;
  const sale = saleStmt.getAsObject();

  const itemsStmt = db.prepare(`
    SELECT si.*, p.name as product_name, p.sku
    FROM sale_items si
    JOIN products p ON si.product_id = p.id
    WHERE si.sale_id = ?
  `);
  itemsStmt.bind([saleId]);
  const items = [];
  while (itemsStmt.step()) items.push(itemsStmt.getAsObject());
  sale.items = items;
  return sale;
}

// Get today's sales summary
async function getTodaySales() {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT COALESCE(SUM(grand_total), 0) as total_sales, COUNT(*) as count
    FROM sales
    WHERE date(created_at) = date('now')
  `);
  stmt.step();
  return stmt.getAsObject();
}

async function reverseSale(saleId, userId, reason) {
  const db = await getDb();

  // 1. Verify sale exists
  const saleStmt = db.prepare("SELECT * FROM sales WHERE id = ?");
  saleStmt.bind([saleId]);
  saleStmt.step();
  const sale = saleStmt.getAsObject();
  if (!sale) throw new Error("Sale not found");

  // 2. Get items to restore
  const itemsStmt = db.prepare("SELECT * FROM sale_items WHERE sale_id = ?");
  itemsStmt.bind([saleId]);
  const items = [];
  while (itemsStmt.step()) items.push(itemsStmt.getAsObject());

  // 3. Restore stock
  const updateStock = db.prepare("UPDATE products SET quantity = quantity + ? WHERE id = ?");
  for (const item of items) {
    updateStock.bind([item.quantity, item.product_id]);
    updateStock.step();
  }

  // 4. Log reversal
  const logStmt = db.prepare("INSERT INTO sale_reversals (sale_id, reversed_by, reason, reversed_at) VALUES (?, ?, ?, datetime('now'))");
  logStmt.bind([saleId, userId, reason]);
  logStmt.step();

  await saveDb(db);
  return { success: true, totalRefunded: sale.grand_total, itemCount: items.length };
}

module.exports = { createSale, getAllSales, getSaleById, getTodaySales,  reverseSale };