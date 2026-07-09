const {
  login
} = require("./authService");

const result = login(
  "admin@sims.local",
  "WrongPassword"
);

console.log(result);