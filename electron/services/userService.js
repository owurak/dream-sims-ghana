const { getDb, saveDb } = require("../database/db");
const bcrypt = require("bcryptjs");
const { randomUUID } = require("crypto");

async function getAllUsers() {
  const db = await getDb();
  const stmt = db.prepare("SELECT id, full_name, email, role, status, failed_attempts, created_at FROM users ORDER BY created_at DESC");
  const users = [];
  while (stmt.step()) users.push(stmt.getAsObject());
  return users;
}

async function createUser(userData) {
  const db = await getDb();

  // Basic input validation
  if (!userData.email || !userData.password || !userData.full_name || !userData.role) {
    throw new Error("Missing required user fields");
  }
  if (userData.password.length < 8) {
    throw new Error("Password must be at least 8 characters");
  }

  const email = userData.email.trim().toLowerCase();

  // Guard against duplicate emails (case-insensitive)
  const checkStmt = db.prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(?)");
  checkStmt.bind([email]);
  const exists = checkStmt.step();
  checkStmt.free();
  if (exists) {
    throw new Error("A user with this email already exists");
  }

  const id = randomUUID();
  const hash = bcrypt.hashSync(userData.password, 12);
  db.run(`
    INSERT INTO users (id, full_name, email, password_hash, role, status, failed_attempts, created_at)
    VALUES (?, ?, ?, ?, ?, 'ACTIVE', 0, datetime('now'))
  `, [id, userData.full_name, email, hash, userData.role]);
  await saveDb(db);
  return { id, email };
}

async function updateUser(userId, updates) {
  const db = await getDb();
  let anyUpdate = false;

  if (updates.full_name !== undefined) {
    db.run("UPDATE users SET full_name = ? WHERE id = ?", [updates.full_name, userId]);
    anyUpdate = true;
  }
  if (updates.role !== undefined) {
    db.run("UPDATE users SET role = ? WHERE id = ?", [updates.role, userId]);
    anyUpdate = true;
  }
  if (updates.status !== undefined) {
    db.run("UPDATE users SET status = ? WHERE id = ?", [updates.status, userId]);
    anyUpdate = true;
  }
  if (updates.password) {
    if (updates.password.length < 8) {
      throw new Error("Password must be at least 8 characters");
    }
    const hash = bcrypt.hashSync(updates.password, 12);
    db.run("UPDATE users SET password_hash = ? WHERE id = ?", [hash, userId]);
    anyUpdate = true;
  }

  if (!anyUpdate) {
    // Nothing was provided to update
    return false;
  }

  // Check whether the *last* write actually matched a row (catches bad userId)
  const rowsAffected = db.getRowsModified();
  await saveDb(db);

  return rowsAffected > 0;
}

async function deleteUser(userId) {
  const db = await getDb();
  db.run("DELETE FROM users WHERE id = ? AND status = 'INACTIVE'", [userId]);

  // db.run doesn't tell us rows affected directly in sql.js — check via getRowsModified()
  const rowsDeleted = db.getRowsModified();
  await saveDb(db);

  if (rowsDeleted === 0) {
    // Either the user doesn't exist, or they're still ACTIVE and must be
    // deactivated first — caller should surface this to the UI.
    return false;
  }
  return true;
}

module.exports = { getAllUsers, createUser, updateUser, deleteUser };