const db = require("./db");

const user = db
  .prepare("SELECT * FROM users")
  .all();

console.log(user);