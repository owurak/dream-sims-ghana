const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
const fs = require("fs");


app.disableHardwareAcceleration();

const { getDb, saveDb, dbPath } = require("./database/db");
const { initDatabase } = require("./database/schema");
const { login } = require("./services/authService");
const { getAllProducts, addProduct, updateProduct, deleteProduct } = require("./services/productService");
const { getAllCategories, addCategory, deleteCategory } = require("./services/categoryService");
const { createSale, getAllSales, getSaleById, getTodaySales } = require("./services/salesService");
const { createPurchase, getAllPurchases } = require("./services/purchaseService");
const { createPurchaseOrder, getAllPurchaseOrders, updatePOStatus } = require("./services/purchaseOrderService");
const { getSalesSummary, getProfitSummary, getLowStockProducts, getDailyZReport, getBestSellingProducts, getProfitTrend } = require("./services/reportService");
const { createAdjustment, getAllAdjustments } = require("./services/adjustmentService");
const { getAuditLogs, logAudit } = require("./services/auditService");
const { getSetting, setSetting, getAllSettings } = require("./services/settingsService");
const { getNotificationCounts } = require("./services/notificationService");
const { getAllUsers, createUser, updateUser, deleteUser } = require("./services/userService");
const { exportCSV, exportExcel, exportPDF } = require("./services/exportService");
const { getAllSuppliers, addSupplier, deleteSupplier, updateSupplier } = require("./services/supplierService");
const { getAllCustomers, addCustomer, deleteCustomer, updateCustomer, upsertCustomer } = require("./services/customerService");


let currentSession = null;
let mainWindow = null;
let sessionTimer = null;

const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

function resetSessionTimer() {
  if (sessionTimer) clearTimeout(sessionTimer);
  if (!currentSession) return;
  sessionTimer = setTimeout(() => {
    currentSession = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('session:expired');
    }
  }, SESSION_TIMEOUT_MS);
}

function requireAuth() {
  if (!currentSession) {
    throw new Error("Not authenticated");
  }
  resetSessionTimer(); // any authenticated action extends the session
  return currentSession;
}

function requireAdmin() {
  const session = requireAuth();
  if (session.role !== "ADMIN") {
    throw new Error("Admin access required");
  }
  return session;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    icon: path.join(__dirname, "../src/assets/brand-icon.ico"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, "../src/index.html"));
}

// Auth
ipcMain.handle("auth:login", async (event, email, password) => {
  try {
    const user = await login(email, password);
    if (user) {
      currentSession = { id: user.id, role: user.role, full_name: user.full_name };
      resetSessionTimer();
      const db = await require("./database/db").getDb();
      const { randomUUID } = require("crypto");
      db.run(`
        INSERT INTO audit_logs (id, user_id, action_type, record_type, record_id, previous_value, new_value, created_at)
        VALUES (?, ?, 'LOGIN', 'user', ?, '', '', datetime('now'))
      `, [randomUUID(), user.id, user.id]);
      require("./database/db").saveDb(db);
      return { success: true, user };
    } else {
      return { success: false, error: "Invalid credentials" };
    }
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle("auth:logout", async () => {
  currentSession = null;
  return { success: true };
});

// Products
ipcMain.handle("products:getAll", async () => {
  requireAuth();
  return await getAllProducts();
});

ipcMain.handle("products:add", async (event, product) => {
  try {
    requireAuth();
    const result = await addProduct(product);
    if (product.userId) {
      logAudit(product.userId, "CREATE", "product", result.id, null, { name: product.name, sku: result.sku });
    }
    return result;
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("products:update", async (event, id, product) => {
  try {
    requireAuth();
    return await updateProduct(id, product);
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("products:delete", async (event, id) => {
  try {
    requireAuth();
    return await deleteProduct(id);
  } catch (err) {
    return { error: err.message };
  }
});

// Categories
ipcMain.handle("categories:getAll", async () => {
  requireAuth();
  return await getAllCategories();
});

ipcMain.handle("categories:add", async (event, name, description, userId) => {
  try {
    requireAuth();
    const result = await addCategory(name, description);
    if (userId) {
      logAudit(userId, "CREATE", "category", result.id, null, { name, description });
    }
    return result;
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("categories:delete", async (event, id) => {
  try {
    requireAuth();
    return await deleteCategory(id);
  } catch (err) {
    return { error: err.message };
  }
});

// Suppliers
ipcMain.handle("suppliers:getAll", async () => {
  requireAuth();
  return await getAllSuppliers();
});

ipcMain.handle("suppliers:add", async (event, supplier) => {
  try {
    requireAuth();
    const result = await addSupplier(supplier);
    if (supplier.userId) {
      logAudit(supplier.userId, "CREATE", "supplier", result.id, null, { name: supplier.name });
    }
    return result;
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("suppliers:delete", async (event, id) => {
  try {
    requireAuth();
    const db = await require("./database/db").getDb();
    db.run("DELETE FROM suppliers WHERE id = ?", [id]);
    require("./database/db").saveDb(db);
    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("suppliers:update", async (event, id, supplier) => {
  try {
    requireAuth();
    return await updateSupplier(id, supplier);
  } catch (err) {
    return { error: err.message };
  }
});

// Customers
ipcMain.handle("customers:getAll", async () => {
  requireAuth();
  return await getAllCustomers();
});

ipcMain.handle("customers:add", async (event, customer) => {
  try {
    requireAuth();
    return await addCustomer(customer);
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("customers:update", async (event, id, customer) => {
  try {
    requireAuth();
    return await updateCustomer(id, customer);
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("customers:delete", async (event, id) => {
  try {
    requireAuth();
    return await deleteCustomer(id);
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("customers:upsert", async (event, customer) => {
  try {
    requireAuth();
    return await upsertCustomer(customer);
  } catch (err) {
    return { error: err.message };
  }
});

// Sales
ipcMain.handle("sales:create", async (event, saleData) => {
  try {
    requireAuth();
    const result = await createSale(saleData);
    if (saleData.userId) {
      logAudit(saleData.userId, "CREATE", "sale", result.saleId, null, { invoice: result.invoiceNumber, total: result.grandTotal });
    }
    return result;
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("sales:getAll", async () => {
  requireAuth();
  return await getAllSales();
});

ipcMain.handle("sales:getById", async (event, saleId) => {
  requireAuth();
  return await getSaleById(saleId);
});

ipcMain.handle("sales:getTodaySummary", async () => {
  requireAuth();
  return await getTodaySales();
});

// Purchases
ipcMain.handle("purchases:create", async (event, purchaseData) => {
  try {
    requireAuth();
    const result = await createPurchase(purchaseData);
    if (purchaseData.userId) {
      logAudit(purchaseData.userId, "CREATE", "purchase", result.id, null, { invoice: result.invoiceNumber, qty: purchaseData.quantity });
    }
    return result;
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("purchases:getAll", async () => {
  requireAuth();
  return await getAllPurchases();
});

// Purchase Orders
ipcMain.handle("po:create", async (event, poData) => {
  try {
    requireAuth();
    return await createPurchaseOrder(poData);
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("po:getAll", async () => {
  requireAuth();
  return await getAllPurchaseOrders();
});

ipcMain.handle("po:updateStatus", async (event, poId, status, userId, reason) => {
  try {
    requireAuth();
    return await updatePOStatus(poId, status, userId, reason);
  } catch (err) {
    return { error: err.message };
  }
});

// Reports
ipcMain.handle("reports:salesSummary", async (event, startDate, endDate) => {
  try {
    requireAuth();
    return await getSalesSummary(startDate, endDate);
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("reports:profitSummary", async (event, startDate, endDate) => {
  try {
    requireAuth();
    return await getProfitSummary(startDate, endDate);
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("reports:lowStock", async () => {
  requireAuth();
  return await getLowStockProducts();
});

ipcMain.handle("reports:getData", async (event, startDate, endDate) => {
  try {
    requireAuth();
    const [sales, profit, lowStock] = await Promise.all([
      getSalesSummary(startDate, endDate),
      getProfitSummary(startDate, endDate),
      getLowStockProducts()
    ]);
    return { sales, profit, lowStock, start: startDate, end: endDate };
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("reports:getDailyZ", async (event, dateStr) => {
  try {
    requireAuth();
    const data = await getDailyZReport(dateStr);
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle("reports:bestSellers", async (event, days = 7, limit = 5) => {
  try {
    requireAuth();
    return await getBestSellingProducts(days, limit);
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("reports:profitTrend", async (event, days = 30) => {
  return await getProfitTrend(days);
});

ipcMain.handle("printers:getAll", async () => {
  try {
    if (mainWindow && mainWindow.webContents) {
      return mainWindow.webContents.getPrinters();
    }
    return [];
  } catch (err) {
    return { error: err.message };
  }
});

// FIX: wrapped printWindow creation in try/finally so it always closes,
// even if loadURL or print() throws.
ipcMain.handle("receipt:print", async (event, html, format, printerName) => {
  let printWindow;
  try {
    requireAuth();
    printWindow = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: false, contextIsolation: false } });
    await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    await new Promise(resolve => setTimeout(resolve, 600));
    const result = await printWindow.webContents.print({
      silent: true,
      printBackground: true,
      deviceName: printerName || undefined,
      margins: { marginType: 'none' }
    });
    return { success: result };
  } catch (err) {
    return { error: err.message };
  } finally {
    if (printWindow && !printWindow.isDestroyed()) {
      printWindow.close();
    }
  }
});

// Inventory Adjustments
ipcMain.handle("adjustments:create", async (event, adjData) => {
  try {
    requireAuth();
    const result = await createAdjustment(adjData);
    if (adjData.userId) {
      logAudit(adjData.userId, "CREATE", "adjustment", result.id, null, { type: adjData.type, qty: adjData.quantity, reason: adjData.reason });
    }
    return result;
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("adjustments:getAll", async () => {
  requireAuth();
  return await getAllAdjustments();
});

// Audit Log
ipcMain.handle("audit:getAll", async (event, limit) => {
  requireAdmin();
  return await getAuditLogs(limit);
});

// Settings
ipcMain.handle("settings:getAll", async () => {
  requireAuth();
  return await getAllSettings();
});

ipcMain.handle("settings:set", async (event, key, value) => {
  try {
    requireAdmin();
    return await setSetting(key, value);
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("app:deleteEverything", async () => {
  try {
    requireAdmin();
    const db = await require("./database/db").getDb();
    const tables = [
      "sale_items",
      "sale_reversals",
      "sales",
      "stock_transactions",
      "purchases",
      "purchase_order_items",
      "purchase_orders",
      "inventory_adjustments",
      "notifications",
      "customers",
      "suppliers",
      "products",
      "categories",
      "shifts",
      "active_sessions"
    ];

    db.exec("BEGIN TRANSACTION;");
    for (const table of tables) {
      db.run(`DELETE FROM ${table};`);
    }
    db.run(`DELETE FROM users WHERE role != 'ADMIN';`);
    db.exec("COMMIT;");
    require("./database/db").saveDb(db);
    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
});

// Notifications
ipcMain.handle("notifications:getCounts", async () => {
  requireAuth();
  return await getNotificationCounts();
});

// User Management
ipcMain.handle("users:getAll", async () => {
  requireAdmin();
  return await getAllUsers();
});

ipcMain.handle("users:create", async (event, userData) => {
  try {
    requireAdmin();
    return await createUser(userData);
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("users:update", async (event, userId, updates) => {
  try {
    requireAdmin();
    return await updateUser(userId, updates);
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("users:delete", async (event, userId) => {
  try {
    requireAdmin();
    return await deleteUser(userId);
  } catch (err) {
    return { error: err.message };
  }
});

// Export
ipcMain.handle("export:csv", async (event, data, columns, fileName) => {
  try {
    requireAuth();
    const filePath = await exportCSV(data, columns, fileName);
    return { success: !!filePath, path: filePath };
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("export:excel", async (event, data, columns, fileName, sheetTitle) => {
  try {
    requireAuth();
    const filePath = await exportExcel(data, columns, fileName, sheetTitle);
    return { success: !!filePath, path: filePath };
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle("export:pdf", async (event, data, columns, fileName, reportTitle) => {
  try {
    requireAuth();
    const filePath = await exportPDF(data, columns, fileName, reportTitle);
    return { success: !!filePath, path: filePath };
  } catch (err) {
    return { error: err.message };
  }
});

app.whenReady().then(async () => {
  await initDatabase();
  createWindow();

  const { randomUUID } = require('crypto');

  // 🔔 NOTIFICATION HANDLERS (Safe version for sql.js)

  // Helper: Create a notification
  async function createNotification(userId, roleFilter, title, message, type, relatedId) {
    const db = await getDb();
    const stmt = db.prepare(`
      INSERT INTO notifications (user_id, role_filter, title, message, type, related_id, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, datetime('now'))
    `);
    // Convert undefined to null to prevent sql.js errors
    stmt.bind([
      userId !== undefined ? userId : null,
      roleFilter || 'ALL',
      title,
      message,
      type,
      relatedId !== undefined ? relatedId : null
    ]);
    stmt.step();
    await saveDb(db);
  }

  // IPC: Unread count
  ipcMain.handle('notifications:getUnreadCount', async (event, userId, userRole) => {
    const db = await getDb();
    const stmt = db.prepare(`
      SELECT COUNT(*) as count FROM notifications
      WHERE is_read = 0 AND (user_id = ? OR role_filter = 'ALL' OR role_filter = ?)
    `);
    stmt.bind([
      userId !== undefined ? userId : null,
      userRole !== undefined ? userRole : null
    ]);
    stmt.step();
    return stmt.getAsObject().count || 0;
  });

  // IPC: Get recent notifications
  ipcMain.handle('notifications:getAll', async (event, userId, userRole) => {
    const db = await getDb();

    // Fetch notifications
    const stmt = db.prepare(`
      SELECT * FROM notifications
      WHERE user_id = ? OR role_filter = 'ALL' OR role_filter = ?
      ORDER BY created_at DESC LIMIT 20
    `);
    stmt.bind([
      userId !== undefined ? userId : null,
      userRole !== undefined ? userRole : null
    ]);

    const notifications = [];
    while (stmt.step()) notifications.push(stmt.getAsObject());

    // Fetch unread count
    const countStmt = db.prepare(`
      SELECT COUNT(*) as count FROM notifications
      WHERE is_read = 0 AND (user_id = ? OR role_filter = 'ALL' OR role_filter = ?)
    `);
    countStmt.bind([
      userId !== undefined ? userId : null,
      userRole !== undefined ? userRole : null
    ]);
    countStmt.step();
    const count = countStmt.getAsObject().count || 0;

    return { success: true, data: notifications, count };
  });

  // IPC: Mark as read
  ipcMain.handle('notifications:markRead', async (event, notifId) => {
    const db = await getDb();
    const stmt = db.prepare("UPDATE notifications SET is_read = 1 WHERE id = ?");
    stmt.bind([notifId]);
    stmt.step();
    await saveDb(db);
    return { success: true };
  });

  // 🔄 SALES REVERSAL LOGIC
  // FIX: sql.js getAsObject() returns {} (not null) when no row is found,
  // so `if (!sale)` never caught a missing sale. Now checks stmt.step() directly,
  // and the whole handler is wrapped in try/catch so DB errors don't fail silently
  // on the renderer side.
  ipcMain.handle('sales:reverse', async (event, saleId, userId, reason) => {
    try {
      const db = await getDb();

      // 1. Verify sale exists
      const saleStmt = db.prepare("SELECT * FROM sales WHERE id = ?");
      saleStmt.bind([saleId]);
      if (!saleStmt.step()) {
        return { success: false, error: "Sale not found" };
      }
      const sale = saleStmt.getAsObject();

      // 2. Get items to restore stock
      const itemsStmt = db.prepare("SELECT * FROM sale_items WHERE sale_id = ?");
      itemsStmt.bind([saleId]);
      const items = [];
      while (itemsStmt.step()) items.push(itemsStmt.getAsObject());

      // 3. Restore stock for each item
      const updateStockStmt = db.prepare("UPDATE products SET quantity = quantity + ? WHERE id = ?");
      for (const item of items) {
        updateStockStmt.bind([item.quantity, item.product_id]);
        updateStockStmt.step();
      }

      // 4. Record reversal in audit table
      const logStmt = db.prepare(`
        INSERT INTO sale_reversals (sale_id, reversed_by, reason, reversed_at)
        VALUES (?, ?, ?, datetime('now'))
      `);
      logStmt.bind([saleId, userId, reason]);
      logStmt.step();

      await saveDb(db);
      return { success: true, totalRefunded: sale.grand_total };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // 1. Open a new shift
  ipcMain.handle('shift:open', async (event, { userId, startingCash }) => {
      try {
          const db = await getDb();

          const insertStmt = db.prepare(`
              INSERT INTO shifts (user_id, opened_at, starting_cash)
              VALUES (?, ?, ?)
          `);
          insertStmt.bind([userId, new Date().toISOString(), startingCash]);
          insertStmt.step();

          const idResult = db.exec("SELECT last_insert_rowid() as id");
          const shiftId = idResult[0].values[0][0];

          const sessionStmt = db.prepare(
              "INSERT OR REPLACE INTO active_sessions (user_id, shift_id) VALUES (?, ?)"
          );
          sessionStmt.bind([userId, shiftId]);
          sessionStmt.step();

          await saveDb(db);
          return { success: true, shiftId };
      } catch (err) {
          return { success: false, error: err.message };
      }
  });

  // 2. Close a shift (Calculates variance)
  ipcMain.handle('shift:close', async (event, { userId, actualCash }) => {
      try {
          const db = await getDb();

          const sessionStmt = db.prepare("SELECT shift_id FROM active_sessions WHERE user_id = ?");
          sessionStmt.bind([userId]);
          if (!sessionStmt.step()) {
              return { success: false, error: "No active shift found." };
          }
          const session = sessionStmt.getAsObject();

          // Calculate total cash sales during this shift
          const salesStmt = db.prepare(`
              SELECT SUM(grand_total) as total
              FROM sales
              WHERE user_id = ? AND created_at >= (SELECT opened_at FROM shifts WHERE id = ?)
          `);
          salesStmt.bind([userId, session.shift_id]);
          salesStmt.step();
          const salesRow = salesStmt.getAsObject();

          const expected = salesRow.total || 0;
          const variance = parseFloat(actualCash) - expected;

          const updateStmt = db.prepare(`
              UPDATE shifts
              SET closed_at = ?, ending_cash = ?, expected_cash = ?, variance = ?
              WHERE id = ?
          `);
          updateStmt.bind([
              new Date().toISOString(),
              parseFloat(actualCash),
              expected,
              variance,
              session.shift_id
          ]);
          updateStmt.step();

          const deleteStmt = db.prepare("DELETE FROM active_sessions WHERE user_id = ?");
          deleteStmt.bind([userId]);
          deleteStmt.step();

          await saveDb(db);
          return { success: true, expected, variance };
      } catch (err) {
          return { success: false, error: err.message };
      }
  });

  // 3. Check if user has an open shift
  ipcMain.handle('shift:check', async (event, userId) => {
      try {
          const db = await getDb();
          const stmt = db.prepare(`
              SELECT s.* FROM shifts s
              JOIN active_sessions a ON s.id = a.shift_id
              WHERE a.user_id = ? AND s.closed_at IS NULL
          `);
          stmt.bind([userId]);
          const row = stmt.step() ? stmt.getAsObject() : null;
          return row;
      } catch (err) {
          console.error('shift:check failed:', err);
          return null;
      }
  });

  ipcMain.handle("vendor:getBarcodeLibs", async () => {
    const jsbarcode = fs.readFileSync(path.join(__dirname, "../src/vendor/jsbarcode.min.js"), "utf-8");
    const qrcode = fs.readFileSync(path.join(__dirname, "../src/vendor/qrcode.min.js"), "utf-8");
    return { jsbarcode, qrcode };
  });

  ipcMain.handle("backup:database", async () => {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const defaultName = `sims_backup_${timestamp}.db`;
      const documentsPath = app.getPath("documents");

      const { canceled, filePath } = await dialog.showSaveDialog({
        title: "Save Database Backup",
        defaultPath: path.join(documentsPath, "SIMS Backups", defaultName),
        filters: [{ name: "SQLite Database", extensions: ["db"] }]
      });

      if (canceled || !filePath) {
        return { success: false, canceled: true };
      }

      // Ensure destination folder exists (e.g. first-time "SIMS Backups" folder)
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.copyFileSync(dbPath, filePath);

      return { success: true, filePath };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
});