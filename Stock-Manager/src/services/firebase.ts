import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  getDocs,
  getDoc,
  getDocFromServer,
  setDoc,
  deleteDoc,
  writeBatch,
  onSnapshot,
  Firestore,
  Unsubscribe,
} from 'firebase/firestore';
import firebaseConfigJson from '../../firebase-applet-config.json';
import { AppDatabase } from '../types';

export const firebaseConfig = {
  apiKey: firebaseConfigJson.apiKey,
  authDomain: firebaseConfigJson.authDomain,
  projectId: firebaseConfigJson.projectId,
  storageBucket: firebaseConfigJson.storageBucket,
  messagingSenderId: firebaseConfigJson.messagingSenderId,
  appId: firebaseConfigJson.appId,
  firestoreDatabaseId: firebaseConfigJson.firestoreDatabaseId || '(default)',
};

// Initialize Firebase App instance singleton
export const firebaseApp = !getApps().length
  ? initializeApp(firebaseConfig)
  : getApp();

// Initialize Firestore with specific database ID if configured
export const firestore: Firestore = firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)'
  ? getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId)
  : getFirestore(firebaseApp);

export class FirebaseDatabaseService {
  /**
   * Ping Firestore server to verify connectivity
   */
  static async testConnection(): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
    const start = performance.now();
    try {
      // Test server read/write to test collection
      const testDocRef = doc(firestore, 'test', 'connection');
      await setDoc(testDocRef, {
        lastPing: new Date().toISOString(),
        client: 'KANGI Stock Manager Web',
      }, { merge: true });
      await getDocFromServer(testDocRef);
      const latencyMs = Math.round(performance.now() - start);
      return { ok: true, latencyMs };
    } catch (err: any) {
      console.warn('Firestore connection test warning:', err);
      // Even if offline cache responds, measure latency
      const latencyMs = Math.round(performance.now() - start);
      return {
        ok: false,
        latencyMs,
        error: err?.message || 'Could not reach Firestore backend server.',
      };
    }
  }

  /**
   * Fetch all collections from Firestore
   */
  static async fetchFullDatabase(): Promise<AppDatabase | null> {
    try {
      const [
        productsSnap,
        salesSnap,
        purchasesSnap,
        customersSnap,
        suppliersSnap,
        followUpsSnap,
        shoppingListSnap,
        stockMovementsSnap,
        settingsSnap,
        categoriesSnap,
      ] = await Promise.all([
        getDocs(collection(firestore, 'products')),
        getDocs(collection(firestore, 'sales')),
        getDocs(collection(firestore, 'purchases')),
        getDocs(collection(firestore, 'customers')),
        getDocs(collection(firestore, 'suppliers')),
        getDocs(collection(firestore, 'followUps')),
        getDocs(collection(firestore, 'shoppingList')),
        getDocs(collection(firestore, 'stockMovements')),
        getDoc(doc(firestore, 'settings', 'config')),
        getDoc(doc(firestore, 'categories', 'list')),
      ]);

      // If all core collections are completely empty, return null so caller can seed from initial data
      if (productsSnap.empty && salesSnap.empty && !settingsSnap.exists()) {
        return null;
      }

      const products = productsSnap.docs.map((d) => ({ ...d.data(), id: d.id })) as any[];
      const sales = salesSnap.docs.map((d) => ({ ...d.data(), id: d.id })) as any[];
      const purchases = purchasesSnap.docs.map((d) => ({ ...d.data(), id: d.id })) as any[];
      const customers = customersSnap.docs.map((d) => ({ ...d.data(), id: d.id })) as any[];
      const suppliers = suppliersSnap.docs.map((d) => ({ ...d.data(), id: d.id })) as any[];
      const followUps = followUpsSnap.docs.map((d) => ({ ...d.data(), id: d.id })) as any[];
      const shoppingList = shoppingListSnap.docs.map((d) => ({ ...d.data(), id: d.id })) as any[];
      const stockMovements = stockMovementsSnap.docs.map((d) => ({ ...d.data(), id: d.id })) as any[];
      
      const settings = settingsSnap.exists()
        ? (settingsSnap.data() as any)
        : undefined;

      const categoriesData = categoriesSnap.exists()
        ? (categoriesSnap.data() as { items?: string[] })
        : undefined;

      return {
        products,
        sales,
        purchases,
        customers,
        suppliers,
        followUps,
        shoppingList,
        shoppingHistory: [],
        stockMovements,
        priorityLabels: [
          { id: 'p-urgent', name: 'URGENT', color: 'red', level: 1 },
          { id: 'p-bucket', name: 'BUCKET LIST', color: 'purple', level: 2 },
          { id: 'p-normal', name: 'NORMAL', color: 'blue', level: 3 },
        ],
        categories: categoriesData?.items || [
          'Electrical Cables',
          'Switches & Sockets',
          'Lighting & Bulbs',
          'Circuit Breakers & DBs',
          'Solar & Inverters',
          'Piping & Conduits',
        ],
        settings: settings || {
          businessName: 'KANGI ELECTRICALS & HARDWARE',
          ownerName: 'James Kangi',
          phone: '+254 712 345 678',
          location: 'Nairobi, Kenya',
          currency: 'KES',
          lowStockThresholdDefault: 5,
          receiptFooter: 'Thank you for your business! Goods once sold cannot be returned.',
        },
      };
    } catch (error) {
      console.error('Error fetching Firestore database:', error);
      throw error;
    }
  }

  /**
   * Sync complete AppDatabase state to Firestore
   */
  static async syncFullDatabase(db: AppDatabase): Promise<void> {
    try {
      const batch = writeBatch(firestore);

      // 1. Settings
      const settingsRef = doc(firestore, 'settings', 'config');
      batch.set(settingsRef, db.settings, { merge: true });

      // 2. Categories
      const categoriesRef = doc(firestore, 'categories', 'list');
      batch.set(categoriesRef, { items: db.categories }, { merge: true });

      // 3. Products (up to 400 in batch limit)
      for (const prod of db.products.slice(0, 100)) {
        const pRef = doc(firestore, 'products', prod.id);
        batch.set(pRef, prod, { merge: true });
      }

      // 4. Sales
      for (const sale of db.sales.slice(0, 100)) {
        const sRef = doc(firestore, 'sales', sale.id);
        batch.set(sRef, sale, { merge: true });
      }

      // 5. Purchases
      for (const purchase of db.purchases.slice(0, 100)) {
        const purRef = doc(firestore, 'purchases', purchase.id);
        batch.set(purRef, purchase, { merge: true });
      }

      // 6. Customers
      for (const cust of db.customers.slice(0, 100)) {
        const cRef = doc(firestore, 'customers', cust.id);
        batch.set(cRef, cust, { merge: true });
      }

      // 7. Suppliers
      for (const supp of db.suppliers.slice(0, 100)) {
        const supRef = doc(firestore, 'suppliers', supp.id);
        batch.set(supRef, supp, { merge: true });
      }

      // 8. Follow-ups
      for (const fu of db.followUps.slice(0, 100)) {
        const fuRef = doc(firestore, 'followUps', fu.id);
        batch.set(fuRef, fu, { merge: true });
      }

      // 9. Shopping List
      for (const item of db.shoppingList.slice(0, 100)) {
        const itemRef = doc(firestore, 'shoppingList', item.id);
        batch.set(itemRef, item, { merge: true });
      }

      // 10. Stock Movements
      for (const mov of db.stockMovements.slice(0, 100)) {
        const movRef = doc(firestore, 'stockMovements', mov.id);
        batch.set(movRef, mov, { merge: true });
      }

      await batch.commit();
    } catch (err) {
      console.error('Firestore batch sync error:', err);
      throw err;
    }
  }

  /**
   * Save individual entities to Firestore in real-time
   */
  static async saveProduct(product: any): Promise<void> {
    await setDoc(doc(firestore, 'products', product.id), product, { merge: true });
  }

  static async deleteProduct(productId: string): Promise<void> {
    await deleteDoc(doc(firestore, 'products', productId));
  }

  static async saveSale(sale: any): Promise<void> {
    await setDoc(doc(firestore, 'sales', sale.id), sale, { merge: true });
  }

  static async savePurchase(purchase: any): Promise<void> {
    await setDoc(doc(firestore, 'purchases', purchase.id), purchase, { merge: true });
  }

  static async saveCustomer(customer: any): Promise<void> {
    await setDoc(doc(firestore, 'customers', customer.id), customer, { merge: true });
  }

  static async saveFollowUp(followUp: any): Promise<void> {
    await setDoc(doc(firestore, 'followUps', followUp.id), followUp, { merge: true });
  }

  static async saveShoppingListItem(item: any): Promise<void> {
    await setDoc(doc(firestore, 'shoppingList', item.id), item, { merge: true });
  }

  static async deleteShoppingListItem(itemId: string): Promise<void> {
    await deleteDoc(doc(firestore, 'shoppingList', itemId));
  }
}
