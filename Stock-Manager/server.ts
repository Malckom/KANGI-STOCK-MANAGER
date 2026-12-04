import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import {
  INITIAL_PRODUCTS,
  INITIAL_SUPPLIERS,
  INITIAL_PRIORITY_LABELS,
  INITIAL_CUSTOMERS,
  INITIAL_FOLLOW_UPS,
  INITIAL_SHOPPING_LIST,
  INITIAL_SHOPPING_HISTORY,
  INITIAL_SALES,
  INITIAL_PURCHASES,
  INITIAL_STOCK_MOVEMENTS,
  INITIAL_SETTINGS,
} from './src/data/seedData.js';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

// Path for server-side persistent database JSON file
const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');

const DEFAULT_CATEGORIES = [
  'Electrical',
  'Plumbing',
  'Tools & Accessories',
  'Hardware',
  'Lighting',
  'Cables',
  'Paint & Building',
  'Experimental/New Products',
];

function getInitialDatabase() {
  return {
    products: INITIAL_PRODUCTS,
    categories: DEFAULT_CATEGORIES,
    suppliers: INITIAL_SUPPLIERS,
    priorityLabels: INITIAL_PRIORITY_LABELS,
    customers: INITIAL_CUSTOMERS,
    followUps: INITIAL_FOLLOW_UPS,
    shoppingList: INITIAL_SHOPPING_LIST,
    shoppingHistory: INITIAL_SHOPPING_HISTORY,
    sales: INITIAL_SALES,
    purchases: INITIAL_PURCHASES,
    stockMovements: INITIAL_STOCK_MOVEMENTS,
    settings: INITIAL_SETTINGS,
    lastUpdated: new Date().toISOString(),
  };
}

// In-memory cache synced to disk
let databaseCache: any = null;

function loadDatabaseFromDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const data = fs.readFileSync(DB_FILE, 'utf-8');
      databaseCache = JSON.parse(data);
      console.log('Database loaded from persistent disk storage.');
      return databaseCache;
    }
  } catch (err) {
    console.error('Error reading database file, initializing defaults:', err);
  }

  databaseCache = getInitialDatabase();
  saveDatabaseToDisk(databaseCache);
  return databaseCache;
}

function saveDatabaseToDisk(db: any) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    db.lastUpdated = new Date().toISOString();
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
    databaseCache = db;
  } catch (err) {
    console.error('Error writing database to disk:', err);
  }
}

// Initialize DB on server start
loadDatabaseFromDisk();

// =========================================================================
// API ENDPOINTS - FRONTEND TO BACKEND DATABASE COMMUNICATION
// =========================================================================

// 1. Health & Database Status
app.get('/api/health', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  res.json({
    status: 'ok',
    connected: true,
    serverTime: new Date().toISOString(),
    lastUpdated: db.lastUpdated || new Date().toISOString(),
    metrics: {
      productsCount: db.products?.length || 0,
      salesCount: db.sales?.length || 0,
      purchasesCount: db.purchases?.length || 0,
      customersCount: db.customers?.length || 0,
      followUpsCount: db.followUps?.length || 0,
      shoppingListCount: db.shoppingList?.length || 0,
    },
  });
});

// 2. Full Database Sync (GET & POST)
app.get('/api/database', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  res.json({ success: true, data: db });
});

app.post('/api/database', (req, res) => {
  const newDb = req.body;
  if (!newDb || !Array.isArray(newDb.products)) {
    return res.status(400).json({ success: false, error: 'Invalid database payload structure' });
  }
  saveDatabaseToDisk(newDb);
  res.json({ success: true, message: 'Database saved successfully', lastUpdated: databaseCache.lastUpdated });
});

// 3. Products Endpoints
app.get('/api/products', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  res.json({ success: true, data: db.products });
});

app.post('/api/products', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  const product = {
    ...req.body,
    id: req.body.id || `prod-${Date.now()}`,
    dateAdded: req.body.dateAdded || new Date().toISOString().split('T')[0],
  };
  db.products = [product, ...db.products];
  saveDatabaseToDisk(db);
  res.status(201).json({ success: true, data: product });
});

app.put('/api/products/:id', (req, res) => {
  const { id } = req.params;
  const db = databaseCache || loadDatabaseFromDisk();
  const index = db.products.findIndex((p: any) => p.id === id);
  if (index === -1) {
    return res.status(404).json({ success: false, error: 'Product not found' });
  }
  db.products[index] = { ...db.products[index], ...req.body };
  saveDatabaseToDisk(db);
  res.json({ success: true, data: db.products[index] });
});

app.delete('/api/products/:id', (req, res) => {
  const { id } = req.params;
  const db = databaseCache || loadDatabaseFromDisk();
  db.products = db.products.filter((p: any) => p.id !== id);
  db.shoppingList = db.shoppingList.filter((s: any) => s.productId !== id);
  saveDatabaseToDisk(db);
  res.json({ success: true, message: 'Product deleted' });
});

app.patch('/api/products/:id/stock', (req, res) => {
  const { id } = req.params;
  const { newStock, reason } = req.body;
  const db = databaseCache || loadDatabaseFromDisk();
  const product = db.products.find((p: any) => p.id === id);
  if (!product) {
    return res.status(404).json({ success: false, error: 'Product not found' });
  }
  const stockNum = Math.max(0, Number(newStock));
  product.currentStock = stockNum;
  product.status =
    stockNum === 0 ? 'out-of-stock' : stockNum <= (product.minStockLevel || product.reorderLevel || 5) ? 'low-stock' : 'in-stock';

  // Add stock movement record
  const movement = {
    id: `sm-${Date.now()}`,
    date: new Date().toISOString().split('T')[0],
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    quantity: stockNum,
    movementType: 'ADJUSTMENT',
    unitCost: product.buyingPrice,
    referenceNumber: `ADJ-${Date.now().toString().slice(-4)}`,
    notes: reason || 'Manual stock adjustment',
    createdAt: new Date().toISOString(),
  };
  db.stockMovements = [movement, ...(db.stockMovements || [])];

  saveDatabaseToDisk(db);
  res.json({ success: true, data: product });
});

// 4. Sales Endpoints
app.get('/api/sales', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  res.json({ success: true, data: db.sales });
});

app.post('/api/sales', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  const sale = {
    ...req.body,
    id: req.body.id || `sale-${Date.now()}`,
    createdAt: new Date().toISOString(),
  };

  // 1. Decrement product stock
  if (Array.isArray(sale.items) && sale.items.length > 0) {
    db.products = db.products.map((prod: any) => {
      const sold = sale.items.find((it: any) => it.productId === prod.id);
      if (sold) {
        const newStock = Math.max(0, prod.currentStock - sold.quantity);
        return {
          ...prod,
          currentStock: newStock,
          status:
            newStock === 0
              ? 'out-of-stock'
              : newStock <= (prod.minStockLevel || prod.reorderLevel || 5)
              ? 'low-stock'
              : 'in-stock',
        };
      }
      return prod;
    });
  } else if (sale.productId && sale.quantity) {
    db.products = db.products.map((prod: any) => {
      if (prod.id === sale.productId) {
        const newStock = Math.max(0, prod.currentStock - sale.quantity);
        return {
          ...prod,
          currentStock: newStock,
          status:
            newStock === 0
              ? 'out-of-stock'
              : newStock <= (prod.minStockLevel || prod.reorderLevel || 5)
              ? 'low-stock'
              : 'in-stock',
        };
      }
      return prod;
    });
  }

  // 2. Update customer statistics if linked
  if (sale.customerId) {
    db.customers = db.customers.map((c: any) => {
      if (c.id === sale.customerId) {
        const totalAmount = sale.totalAmount || sale.totalSale || 0;
        const profit = sale.grossProfit || 0;
        return {
          ...c,
          totalPurchases: (c.totalPurchases || 0) + 1,
          totalSpent: (c.totalSpent || 0) + totalAmount,
          totalProfitGenerated: (c.totalProfitGenerated || 0) + profit,
          lastContactDate: sale.date || new Date().toISOString().split('T')[0],
          timeline: [
            {
              id: `time-${Date.now()}`,
              date: new Date().toISOString(),
              type: 'SALE',
              title: `Purchased goods`,
              description: `Receipt: ${sale.receiptNumber || sale.id} • Total: KES ${totalAmount}`,
            },
            ...(c.timeline || []),
          ],
        };
      }
      return c;
    });
  }

  db.sales = [sale, ...db.sales];
  saveDatabaseToDisk(db);
  res.status(201).json({ success: true, data: sale });
});

// 5. Purchases Endpoints
app.get('/api/purchases', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  res.json({ success: true, data: db.purchases });
});

app.post('/api/purchases', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  const purchase = {
    ...req.body,
    id: req.body.id || `po-${Date.now()}`,
    createdAt: new Date().toISOString(),
  };

  // Increment product inventory stock
  db.products = db.products.map((prod: any) => {
    if (prod.id === purchase.productId) {
      const newStock = prod.currentStock + purchase.quantity;
      const unitCost = purchase.unitCost || purchase.buyingPrice || prod.buyingPrice;
      return {
        ...prod,
        currentStock: newStock,
        buyingPrice: unitCost,
        supplierId: purchase.supplierId || prod.supplierId,
        status:
          newStock === 0
            ? 'out-of-stock'
            : newStock <= (prod.minStockLevel || prod.reorderLevel || 5)
            ? 'low-stock'
            : 'in-stock',
      };
    }
    return prod;
  });

  db.purchases = [purchase, ...db.purchases];
  saveDatabaseToDisk(db);
  res.status(201).json({ success: true, data: purchase });
});

// 6. Shopping List Endpoints
app.get('/api/shopping-list', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  res.json({ success: true, data: db.shoppingList });
});

app.post('/api/shopping-list', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  const item = {
    ...req.body,
    id: req.body.id || `shop-${Date.now()}`,
    purchaseStatus: req.body.purchaseStatus || 'pending',
  };
  db.shoppingList = [item, ...db.shoppingList];
  saveDatabaseToDisk(db);
  res.status(201).json({ success: true, data: item });
});

app.put('/api/shopping-list/:id', (req, res) => {
  const { id } = req.params;
  const db = databaseCache || loadDatabaseFromDisk();
  const index = db.shoppingList.findIndex((item: any) => item.id === id);
  if (index === -1) {
    return res.status(404).json({ success: false, error: 'Shopping item not found' });
  }
  db.shoppingList[index] = { ...db.shoppingList[index], ...req.body };
  saveDatabaseToDisk(db);
  res.json({ success: true, data: db.shoppingList[index] });
});

app.delete('/api/shopping-list/:id', (req, res) => {
  const { id } = req.params;
  const db = databaseCache || loadDatabaseFromDisk();
  db.shoppingList = db.shoppingList.filter((item: any) => item.id !== id);
  saveDatabaseToDisk(db);
  res.json({ success: true, message: 'Item removed from shopping list' });
});

app.post('/api/shopping-list/confirm-purchase', (req, res) => {
  const { item, actualQuantity, actualPrice, supplierId, invoiceNumber, notes } = req.body;
  const db = databaseCache || loadDatabaseFromDisk();

  const todayStr = new Date().toISOString().split('T')[0];
  const sup = db.suppliers.find((s: any) => s.id === supplierId);

  // 1. Create real purchase record
  const realPurchase = {
    id: `po-${Date.now()}`,
    productId: item.productId || `custom-${Date.now()}`,
    productName: item.productName,
    sku: item.sku,
    supplierId: supplierId || undefined,
    supplierName: sup?.name || item.supplierName || 'Wholesaler',
    quantity: actualQuantity,
    unitCost: actualPrice,
    buyingPrice: actualPrice,
    totalCost: actualQuantity * actualPrice,
    date: todayStr,
    invoiceNumber: invoiceNumber || `PO-${Date.now().toString().slice(-5)}`,
    paymentStatus: 'paid',
    notes: notes || 'Restocked via Shopping List',
  };

  // 2. Calculate savings and history record
  const estUnitPrice = item.estimatedUnitPrice || item.estimatedBuyingPrice || actualPrice;
  const estTotal = estUnitPrice * actualQuantity;
  const actTotal = actualQuantity * actualPrice;
  const savings = Math.max(0, estTotal - actTotal);

  const historyRecord = {
    id: `shist-${Date.now()}`,
    shoppingListItemId: item.id,
    productName: item.productName,
    sku: item.sku,
    supplierName: sup?.name || item.supplierName || 'Wholesaler',
    datePurchased: todayStr,
    quantityPurchased: actualQuantity,
    estimatedUnitPrice: estUnitPrice,
    actualUnitPrice: actualPrice,
    estimatedTotalCost: estTotal,
    actualTotalCost: actTotal,
    savingsAchieved: savings,
    purchaseRecordId: realPurchase.id,
  };

  // 3. Increment inventory stock
  db.products = db.products.map((prod: any) => {
    if (prod.id === item.productId) {
      const newStock = prod.currentStock + actualQuantity;
      return {
        ...prod,
        currentStock: newStock,
        buyingPrice: actualPrice,
        supplierId: supplierId || prod.supplierId,
        status:
          newStock === 0
            ? 'out-of-stock'
            : newStock <= (prod.minStockLevel || prod.reorderLevel || 5)
            ? 'low-stock'
            : 'in-stock',
      };
    }
    return prod;
  });

  // 4. Update shopping list status
  db.shoppingList = db.shoppingList.map((i: any) => {
    if (i.id === item.id) {
      const totalBought = (i.quantityPurchased || 0) + actualQuantity;
      const isFullyDone = totalBought >= i.quantityRequired;
      return {
        ...i,
        quantityPurchased: totalBought,
        purchaseStatus: isFullyDone ? 'purchased' : 'partial',
      };
    }
    return i;
  });

  db.purchases = [realPurchase, ...db.purchases];
  db.shoppingHistory = [historyRecord, ...(db.shoppingHistory || [])];

  saveDatabaseToDisk(db);
  res.json({
    success: true,
    purchase: realPurchase,
    history: historyRecord,
    shoppingList: db.shoppingList,
  });
});

// 7. Customers & CRM Endpoints
app.get('/api/customers', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  res.json({ success: true, data: db.customers });
});

app.post('/api/customers', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  const customer = {
    ...req.body,
    id: req.body.id || `cust-${Date.now()}`,
    totalPurchases: 0,
    totalSpent: 0,
    totalProfitGenerated: 0,
    dateAdded: new Date().toISOString().split('T')[0],
  };
  db.customers = [customer, ...db.customers];
  saveDatabaseToDisk(db);
  res.status(201).json({ success: true, data: customer });
});

app.put('/api/customers/:id', (req, res) => {
  const { id } = req.params;
  const db = databaseCache || loadDatabaseFromDisk();
  const index = db.customers.findIndex((c: any) => c.id === id);
  if (index === -1) {
    return res.status(404).json({ success: false, error: 'Customer not found' });
  }
  db.customers[index] = { ...db.customers[index], ...req.body };
  saveDatabaseToDisk(db);
  res.json({ success: true, data: db.customers[index] });
});

app.delete('/api/customers/:id', (req, res) => {
  const { id } = req.params;
  const db = databaseCache || loadDatabaseFromDisk();
  db.customers = db.customers.filter((c: any) => c.id !== id);
  saveDatabaseToDisk(db);
  res.json({ success: true, message: 'Customer deleted' });
});

// 8. Follow-ups Endpoints
app.get('/api/follow-ups', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  res.json({ success: true, data: db.followUps });
});

app.post('/api/follow-ups', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  const followUp = {
    ...req.body,
    id: req.body.id || `fu-${Date.now()}`,
    status: req.body.status || 'pending',
    createdAt: new Date().toISOString(),
  };

  if (followUp.customerId) {
    db.customers = db.customers.map((c: any) => {
      if (c.id === followUp.customerId) {
        return {
          ...c,
          lastContactDate: followUp.date,
          timeline: [
            {
              id: `time-${Date.now()}`,
              date: new Date().toISOString(),
              type: 'FOLLOW_UP',
              title: `Scheduled Follow-up: ${followUp.reasonForFollowUp || followUp.productOrService}`,
              description: `${followUp.type || 'Phone Call'} on ${followUp.date}`,
            },
            ...(c.timeline || []),
          ],
        };
      }
      return c;
    });
  }

  db.followUps = [followUp, ...db.followUps];
  saveDatabaseToDisk(db);
  res.status(201).json({ success: true, data: followUp });
});

app.put('/api/follow-ups/:id', (req, res) => {
  const { id } = req.params;
  const db = databaseCache || loadDatabaseFromDisk();
  const index = db.followUps.findIndex((f: any) => f.id === id);
  if (index === -1) {
    return res.status(404).json({ success: false, error: 'Follow-up not found' });
  }
  db.followUps[index] = { ...db.followUps[index], ...req.body };
  saveDatabaseToDisk(db);
  res.json({ success: true, data: db.followUps[index] });
});

app.delete('/api/follow-ups/:id', (req, res) => {
  const { id } = req.params;
  const db = databaseCache || loadDatabaseFromDisk();
  db.followUps = db.followUps.filter((f: any) => f.id !== id);
  saveDatabaseToDisk(db);
  res.json({ success: true, message: 'Follow-up removed' });
});

app.post('/api/follow-ups/:id/complete', (req, res) => {
  const { id } = req.params;
  const { outcome, completionNotes } = req.body;
  const db = databaseCache || loadDatabaseFromDisk();
  const fu = db.followUps.find((f: any) => f.id === id);
  if (!fu) {
    return res.status(404).json({ success: false, error: 'Follow-up not found' });
  }
  fu.status = 'completed';
  fu.outcome = outcome;
  fu.completionNotes = completionNotes;
  fu.completedAt = new Date().toISOString();

  saveDatabaseToDisk(db);
  res.json({ success: true, data: fu });
});

// 9. Suppliers Endpoints
app.get('/api/suppliers', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  res.json({ success: true, data: db.suppliers });
});

app.post('/api/suppliers', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  const supplier = {
    ...req.body,
    id: req.body.id || `sup-${Date.now()}`,
    dateAdded: new Date().toISOString().split('T')[0],
  };
  db.suppliers = [supplier, ...db.suppliers];
  saveDatabaseToDisk(db);
  res.status(201).json({ success: true, data: supplier });
});

app.put('/api/suppliers/:id', (req, res) => {
  const { id } = req.params;
  const db = databaseCache || loadDatabaseFromDisk();
  const index = db.suppliers.findIndex((s: any) => s.id === id);
  if (index === -1) {
    return res.status(404).json({ success: false, error: 'Supplier not found' });
  }
  db.suppliers[index] = { ...db.suppliers[index], ...req.body };
  saveDatabaseToDisk(db);
  res.json({ success: true, data: db.suppliers[index] });
});

app.delete('/api/suppliers/:id', (req, res) => {
  const { id } = req.params;
  const db = databaseCache || loadDatabaseFromDisk();
  db.suppliers = db.suppliers.filter((s: any) => s.id !== id);
  saveDatabaseToDisk(db);
  res.json({ success: true, message: 'Supplier deleted' });
});

// 10. Settings & Reset Endpoints
app.get('/api/settings', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  res.json({ success: true, data: db.settings });
});

app.post('/api/settings', (req, res) => {
  const db = databaseCache || loadDatabaseFromDisk();
  db.settings = { ...db.settings, ...req.body };
  saveDatabaseToDisk(db);
  res.json({ success: true, data: db.settings });
});

app.post('/api/reset-demo', (req, res) => {
  const freshDb = getInitialDatabase();
  saveDatabaseToDisk(freshDb);
  res.json({ success: true, message: 'Database reset to default demo dataset', data: freshDb });
});

// =========================================================================
// VITE MIDDLEWARE & STATIC ASSETS
// =========================================================================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KANGI Stock Manager backend server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
