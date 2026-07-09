const { getDb, saveDb } = require("../database/db");

async function getSetting(key) {
  const db = await getDb();
  const stmt = db.prepare("SELECT value FROM settings WHERE key = ?");
  stmt.bind([key]);
  if (stmt.step()) {
    return stmt.getAsObject().value;
  }
  return null;
}

async function setSetting(key, value) {
  const db = await getDb();
  db.run(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `, [key, value]);
  saveDb(db);
  return true;
}

async function getAllSettings() {
  const db = await getDb();
  const stmt = db.prepare("SELECT key, value FROM settings");
  const settings = {};
  while (stmt.step()) {
    const row = stmt.getAsObject();
    settings[row.key] = row.value;
  }
  return settings;
}

// Seed default settings if not exist
async function seedSettings() {
  const db = await getDb();
  const defaults = {
    vat_rate: "12.5",
    company_name: "Smart Inventory System",
    business_address: "Accra, Ghana"
  };
  for (const [key, value] of Object.entries(defaults)) {
    const stmt = db.prepare("SELECT value FROM settings WHERE key = ?");
    stmt.bind([key]);
    if (!stmt.step()) {
      db.run("INSERT INTO settings (key, value) VALUES (?, ?)", [key, value]);
    }
  }
  saveDb(db);
}

module.exports = { getSetting, setSetting, getAllSettings, seedSettings };