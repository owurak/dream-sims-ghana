const { getDb, saveDb } = require('./electron/database/db');
const { randomUUID } = require('crypto');

(async () => {
  const db = await getDb();
  db.run(
    "INSERT INTO products (id, sku, name, cost_price, selling_price, quantity, reorder_level, barcode, vat_applicable, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'ACTIVE')",
    [randomUUID(), 'TEST001', 'Test Product', 10.00, 15.00, 100, 10, 'BC12345678']
  );
  saveDb(db);
  console.log('Product added!');
})();