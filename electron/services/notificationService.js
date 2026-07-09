const { getDb, saveDb } = require("../database/db");

async function getNotificationCounts() {
  const db = await getDb();
  const low = db.prepare("SELECT COUNT(*) as cnt FROM products WHERE status = 'ACTIVE' AND quantity <= reorder_level AND quantity > 0");
  low.step();
  const lowStock = low.getAsObject().cnt;

  const out = db.prepare("SELECT COUNT(*) as cnt FROM products WHERE status = 'ACTIVE' AND quantity = 0");
  out.step();
  const outOfStock = out.getAsObject().cnt;

  return { lowStock, outOfStock, total: lowStock + outOfStock };
}

async function createNotification(userId, roleFilter, title, message, type, relatedId) {
  const db = await getDb();
  db.run(`
    INSERT INTO notifications (user_id, role_filter, title, message, type, related_id, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, datetime('now'))
  `, [userId || null, roleFilter || 'ALL', title, message, type, relatedId || null]);
  saveDb(db);
}

module.exports = { getNotificationCounts, createNotification };