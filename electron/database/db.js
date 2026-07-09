const initSqlJs = require("sql.js");
const path = require("path");
const fs = require("fs");

const dbPath = process.env.SIMS_DB_PATH || path.join(__dirname, "sims.db");

async function getDb() {
  const SQL = await initSqlJs();
  // If the database file doesn't exist yet, create an empty one
  if (!fs.existsSync(dbPath)) {
    const db = new SQL.Database();
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
    return db;
  }
  // Load existing file
  const buffer = fs.readFileSync(dbPath);
  return new SQL.Database(buffer);
}

// Helper to export changes back to disk
function saveDb(db) {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(dbPath, buffer);
}

module.exports = { getDb, saveDb, dbPath };