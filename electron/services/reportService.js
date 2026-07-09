const { getDb } = require("../database/db");

// Sales summary for a given period
async function getSalesSummary(startDate, endDate) {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT 
      COUNT(*) as transaction_count,
      COALESCE(SUM(grand_total), 0) as total_sales,
      COALESCE(SUM(subtotal), 0) as subtotal,
      COALESCE(SUM(vat_total), 0) as total_vat,
      COALESCE(SUM(discount_total), 0) as total_discount
    FROM sales
    WHERE date(created_at) BETWEEN date(?) AND date(?)
  `);
  stmt.bind([startDate, endDate]);
  if (stmt.step()) return stmt.getAsObject();
  return { transaction_count: 0, total_sales: 0, subtotal: 0, total_vat: 0, total_discount: 0 };
}

// Gross profit for a given period
async function getProfitSummary(startDate, endDate) {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT 
      COALESCE(SUM(si.quantity * (si.unit_price - p.cost_price)), 0) as gross_profit
    FROM sale_items si
    JOIN sales s ON si.sale_id = s.id
    JOIN products p ON si.product_id = p.id
    WHERE date(s.created_at) BETWEEN date(?) AND date(?)
  `);
  stmt.bind([startDate, endDate]);
  if (stmt.step()) return stmt.getAsObject();
  return { gross_profit: 0 };
}

// Low stock products
async function getLowStockProducts() {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT id, sku, name, quantity, reorder_level
    FROM products
    WHERE status = 'ACTIVE' AND quantity <= reorder_level
    ORDER BY quantity ASC
  `);
  const items = [];
  while (stmt.step()) items.push(stmt.getAsObject());
  return items;
}

async function getBestSellingProducts(days = 7, limit = 5) {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT p.id, p.name, SUM(si.quantity) as sold_qty
    FROM sale_items si
    JOIN sales s ON si.sale_id = s.id
    JOIN products p ON si.product_id = p.id
    WHERE date(s.created_at) >= date('now', '-' || ? || ' days')
    GROUP BY p.id, p.name
    ORDER BY sold_qty DESC, p.name ASC
    LIMIT ?
  `);
  stmt.bind([days, limit]);
  const items = [];
  while (stmt.step()) items.push(stmt.getAsObject());
  return items;
}

// Z-Report: full end-of-day summary for a specific date
async function getDailyZReport(dateStr) {
  const db = await getDb();

  // 1. Total sales for the day
  const salesStmt = db.prepare(`
    SELECT COUNT(*) as count, COALESCE(SUM(grand_total), 0) as total
    FROM sales
    WHERE DATE(created_at) = ?
  `);
  salesStmt.bind([dateStr]);
  salesStmt.step();
  const sales = salesStmt.getAsObject();

  // 2. Total refunds for the day
  const refundsStmt = db.prepare(`
    SELECT COUNT(*) as count, COALESCE(SUM(s.grand_total), 0) as total
    FROM sale_reversals sr
    JOIN sales s ON sr.sale_id = s.id
    WHERE DATE(sr.reversed_at) = ?
  `);
  refundsStmt.bind([dateStr]);
  refundsStmt.step();
  const refunds = refundsStmt.getAsObject();

  // 3. VAT collected
  const vatStmt = db.prepare(`
    SELECT COALESCE(SUM(vat_total), 0) as vat
    FROM sales
    WHERE DATE(created_at) = ?
  `);
  vatStmt.bind([dateStr]);
  vatStmt.step();
  const tax = vatStmt.getAsObject();

  // 4. Net profit
  const profitStmt = db.prepare(`
    SELECT COALESCE(SUM((si.unit_price - p.cost_price) * si.quantity), 0) as net_profit
    FROM sale_items si
    JOIN sales s ON si.sale_id = s.id
    JOIN products p ON si.product_id = p.id
    WHERE DATE(s.created_at) = ?
  `);
  profitStmt.bind([dateStr]);
  profitStmt.step();
  const profit = profitStmt.getAsObject();

  return {
    date: dateStr,
    transactions: sales.count,
    grossSales: sales.total,
    refundsCount: refunds.count,
    refundsAmount: refunds.total,
    vatCollected: tax.vat,
    netSales: sales.total - refunds.total,
    netProfit: profit.net_profit
  };
}

// Daily profit trend for the last N days (default 30)
async function getProfitTrend(days = 30) {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT 
      DATE(s.created_at) as date,
      COALESCE(SUM((si.unit_price - p.cost_price) * si.quantity), 0) as profit
    FROM sale_items si
    JOIN sales s ON si.sale_id = s.id
    JOIN products p ON si.product_id = p.id
    WHERE DATE(s.created_at) >= date('now', '-' || ? || ' days')
    GROUP BY DATE(s.created_at)
    ORDER BY DATE(s.created_at) ASC
  `);
  stmt.bind([days - 1]);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());

  // Fill in missing days with 0 profit so the chart has a continuous 30-day axis
  const result = [];
  const rowMap = new Map(rows.map(r => [r.date, r.profit]));
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10); // YYYY-MM-DD
    result.push({ date: dateStr, profit: rowMap.get(dateStr) || 0 });
  }
  return result;
}

module.exports = { getSalesSummary, getProfitSummary, getLowStockProducts, getDailyZReport, getBestSellingProducts, getProfitTrend };