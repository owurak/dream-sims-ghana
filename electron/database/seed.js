const bcrypt = require("bcrypt");
const { randomUUID } = require("crypto");

const db = require("./db");

const passwordHash = bcrypt.hashSync(
  "Admin@12345",
  12
);

db.prepare(`
INSERT INTO users (
  id,
  full_name,
  email,
  password_hash,
  role
)
VALUES (?, ?, ?, ?, ?)
`).run(
  randomUUID(),
  "System Administrator",
  "admin@sims.local",
  passwordHash,
  "ADMIN"
);

console.log("Admin user created.");