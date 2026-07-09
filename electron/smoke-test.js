/**
 * Backend smoke test — run: node electron/smoke-test.js
 */
const path = require("path");
const fs = require("fs");

const testDbPath = path.join(__dirname, "database", "sims-smoke-test.db");
process.env.SIMS_DB_PATH = testDbPath;
if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);

async function run() {
  const { initDatabase } = require("./database/schema");
  const { login } = require("./services/authService");
  const { addProduct, getAllProducts } = require("./services/productService");
  const { addCategory } = require("./services/categoryService");
  const { addSupplier } = require("./services/supplierService");
  const { createSale, getSaleById } = require("./services/salesService");
  const { getSalesSummary, getProfitSummary } = require("./services/reportService");
  const { createPurchaseOrder, updatePOStatus, getAllPurchaseOrders } = require("./services/purchaseOrderService");
  const { createUser } = require("./services/userService");
  const { deleteCategory } = require("./services/categoryService");

  console.log("1. Init database...");
  await initDatabase();

  console.log("2. Login as admin...");
  const admin = await login("admin@sims.local", "Admin@12345");
  if (!admin) throw new Error("Admin login failed");
  console.log("   OK:", admin.full_name, admin.role);

  console.log("3. Create user...");
  const testEmail = `smoke-${Date.now()}@test.local`;
  await createUser({
    full_name: "Smoke Tester",
    email: testEmail,
    password: "Test@12345",
    role: "SALES_STAFF"
  });
  const loggedInUser = await login(testEmail, "Test@12345");
  if (!loggedInUser || loggedInUser.role !== "SALES_STAFF") {
    throw new Error("New user login/role failed: " + JSON.stringify(loggedInUser));
  }
  console.log("   OK: user created with role", loggedInUser.role);

  console.log("4. Seed product...");
  const cat = await addCategory("Test Cat", "smoke");
  const sup = await addSupplier({ name: "Test Supplier", contact_person: "A" });
  const product = await addProduct({
    name: "Smoke Widget",
    category_id: cat.id,
    supplier_id: sup.id,
    cost_price: 10,
    selling_price: 15,
    quantity: 20,
    reorder_level: 5,
    vat_applicable: 1
  });
  console.log("   OK: product", product.sku);

  console.log("5. Create sale...");
  const sale = await createSale({
    userId: admin.id,
    items: [{
      productId: product.id,
      quantity: 2,
      unitPrice: 15,
      vatRate: 0.125,
      discountPercent: 0
    }]
  });
  if (sale.error) throw new Error(sale.error);
  console.log("   OK: invoice", sale.invoiceNumber);

  console.log("6. Verify receipt items...");
  const receipt = await getSaleById(sale.saleId);
  if (!receipt || !receipt.items || receipt.items.length !== 1) {
    throw new Error("Receipt items wrong: " + JSON.stringify(receipt));
  }
  if (receipt.items[0].product_name !== "Smoke Widget") {
    throw new Error("Wrong product on receipt");
  }
  console.log("   OK: receipt has", receipt.items.length, "item(s)");

  console.log("7. Reports...");
  const today = new Date().toISOString().slice(0, 10);
  const salesSummary = await getSalesSummary(today, today);
  const profitSummary = await getProfitSummary(today, today);
  if (salesSummary.transaction_count < 1) throw new Error("No sales in report");
  console.log("   OK: sales", salesSummary.total_sales, "profit", profitSummary.gross_profit);

  console.log("8. PO receive adds stock...");
  const before = (await getAllProducts()).find(p => p.id === product.id);
  const po = await createPurchaseOrder({
    supplierId: sup.id,
    userId: admin.id,
    items: [{ productId: product.id, quantity: 5, unitPrice: 10 }],
    notes: "smoke PO"
  });
  await updatePOStatus(po.poId, "Received", admin.id);
  const after = (await getAllProducts()).find(p => p.id === product.id);
  const expectedQty = before.quantity + 5;
  if (after.quantity !== expectedQty) {
    throw new Error(`Stock wrong: expected ${expectedQty}, got ${after.quantity}`);
  }
  const orders = await getAllPurchaseOrders();
  const received = orders.find(o => o.id === po.poId);
  if (received.status !== "Received") throw new Error("PO status not Received");
  console.log("   OK: stock", before.quantity, "->", after.quantity);

  console.log("9. Delete empty category...");
  const emptyCat = await addCategory("Empty Cat", "");
  await deleteCategory(emptyCat.id);
  console.log("   OK");

  console.log("\nAll smoke tests passed.");
  fs.unlinkSync(testDbPath);
}

run().catch(err => {
  console.error("\nSMOKE TEST FAILED:", err.message);
  process.exit(1);
});
