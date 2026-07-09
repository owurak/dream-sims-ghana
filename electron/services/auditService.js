const { getDb, saveDb } = require("../database/db");
const { randomUUID } = require("crypto");

// Get audit logs
async function getAuditLogs(limit = 100) {
  const db = await getDb();
  const stmt = db.prepare(`
    SELECT a.*, u.full_name as user_name
    FROM audit_logs a
    LEFT JOIN users u ON a.user_id = u.id
    ORDER BY a.created_at DESC
    LIMIT ?
  `);
  stmt.bind([limit]);
  const logs = [];
  while (stmt.step()) logs.push(stmt.getAsObject());
  return logs;
}

// Log an audit event
async function logAudit(userId, actionType, recordType, recordId, previousValue, newValue) {
  const db = await getDb();
  db.run(`
    INSERT INTO audit_logs (id, user_id, action_type, record_type, record_id, previous_value, new_value, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `, [
    randomUUID(),
    userId,
    actionType,
    recordType,
    recordId,
    JSON.stringify(previousValue),
    JSON.stringify(newValue)
  ]);
  saveDb(db);
}

module.exports = { getAuditLogs, logAudit };