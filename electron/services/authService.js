const bcrypt = require("bcryptjs");
const { getDb, saveDb } = require("../database/db");

async function login(email, password) {
  const db = await getDb();
  const stmt = db.prepare("SELECT * FROM users WHERE email = ?");
  stmt.bind([email]);

  let user = null;
  while (stmt.step()) {
    user = stmt.getAsObject();
  }

  if (!user) return null;

  if (user.status && user.status !== "ACTIVE") {
    return null;
  }

  const valid = bcrypt.compareSync(password, user.password_hash);
  if (!valid) return null;

  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: user.role
  };
}

module.exports = { login };