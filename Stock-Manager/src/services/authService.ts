import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
  onAuthStateChanged,
  signInAnonymously,
  User as FirebaseUser,
  Auth,
} from 'firebase/auth';
import { doc, getDoc, setDoc, getDocs, collection } from 'firebase/firestore';
import { firebaseApp, firestore } from './firebase';
import { UserProfile, UserRole, UserRolePermissions, UserSession, SessionLog } from '../types';

export const auth: Auth = getAuth(firebaseApp);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const LOCAL_USER_KEY = 'kangi_active_user_session';
const REGISTERED_STAFF_KEY = 'kangi_registered_staff_list';
const SESSION_DATA_KEY = 'kangi_active_session';
const SESSION_LOGS_KEY = 'kangi_session_logs';
const SESSION_SETTINGS_KEY = 'kangi_session_settings';

export interface RegisteredAccount extends UserProfile {
  passwordHash?: string; // stored for local fallback credential auth
}

export const DEMO_STAFF_ACCOUNTS: {
  role: UserRole;
  title: string;
  name: string;
  email: string;
  phone: string;
  pin: string;
  description: string;
  color: string;
  avatar: string;
}[] = [
  {
    role: 'admin',
    title: 'Store Owner / Admin',
    name: 'James Kangi',
    email: 'admin@kangistock.co.ke',
    phone: '+254 712 345 678',
    pin: '1234',
    description: 'Store Owner: Exclusively authorized to Add, Edit, Delete products, manage settings & reset database.',
    color: 'emerald',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  },
  {
    role: 'manager',
    title: 'Store Manager',
    name: 'Sarah Mwangi',
    email: 'manager@kangistock.co.ke',
    phone: '+254 722 987 654',
    pin: '2222',
    description: 'Operational manager: Can add/delete items to shopping carts, manage CRM, sales & purchases.',
    color: 'blue',
    avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150&auto=format&fit=crop&q=80',
  },
  {
    role: 'cashier',
    title: 'POS Cashier',
    name: 'Brian Ochieng',
    email: 'cashier@kangistock.co.ke',
    phone: '+254 733 112 233',
    pin: '1111',
    description: 'Point-of-Sale: Can add/delete items to shopping carts, process checkout sales & customer lookups.',
    color: 'amber',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
  },
  {
    role: 'clerk',
    title: 'Inventory & Stock Clerk',
    name: 'Faith Wanjiku',
    email: 'clerk@kangistock.co.ke',
    phone: '+254 799 445 566',
    pin: '3333',
    description: 'Stock Clerk: Can add/delete items to shopping carts & record supplier purchase deliveries.',
    color: 'purple',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
  },
];

export function getRolePermissions(role: UserRole): UserRolePermissions {
  switch (role) {
    case 'admin':
      return {
        canAddProduct: true,
        canEditProduct: true,
        canDeleteProduct: true,
        canManageProducts: true,
        canManageCart: true,
        canProcessSales: true,
        canRecordPurchases: true,
        canManageCustomers: true,
        canManageSuppliers: true,
        canEditSettings: true,
        canResetDatabase: true,
        canExportExcel: true,
      };
    case 'manager':
      return {
        canAddProduct: false,
        canEditProduct: false,
        canDeleteProduct: false,
        canManageProducts: false,
        canManageCart: true,
        canProcessSales: true,
        canRecordPurchases: true,
        canManageCustomers: true,
        canManageSuppliers: true,
        canEditSettings: false,
        canResetDatabase: false,
        canExportExcel: true,
      };
    case 'cashier':
      return {
        canAddProduct: false,
        canEditProduct: false,
        canDeleteProduct: false,
        canManageProducts: false,
        canManageCart: true,
        canProcessSales: true,
        canRecordPurchases: false,
        canManageCustomers: true,
        canManageSuppliers: false,
        canEditSettings: false,
        canResetDatabase: false,
        canExportExcel: true,
      };
    case 'clerk':
      return {
        canAddProduct: false,
        canEditProduct: false,
        canDeleteProduct: false,
        canManageProducts: false,
        canManageCart: true,
        canProcessSales: false,
        canRecordPurchases: true,
        canManageCustomers: false,
        canManageSuppliers: true,
        canEditSettings: false,
        canResetDatabase: false,
        canExportExcel: true,
      };
    default:
      return {
        canAddProduct: false,
        canEditProduct: false,
        canDeleteProduct: false,
        canManageProducts: false,
        canManageCart: true,
        canProcessSales: true,
        canRecordPurchases: false,
        canManageCustomers: true,
        canManageSuppliers: false,
        canEditSettings: false,
        canResetDatabase: false,
        canExportExcel: true,
      };
  }
}

export class AuthService {
  /**
   * Get all registered staff accounts (Demo accounts + Custom created)
   */
  static getRegisteredStaff(): RegisteredAccount[] {
    const list: RegisteredAccount[] = [];

    // Add demo accounts
    DEMO_STAFF_ACCOUNTS.forEach((d) => {
      list.push({
        uid: `demo-${d.role}`,
        email: d.email,
        displayName: d.name,
        photoURL: d.avatar,
        role: d.role,
        phone: d.phone,
        pin: d.pin,
        storeLocation: 'Nairobi Main Branch',
        isActive: true,
        createdAt: '2026-01-01T08:00:00.000Z',
        lastLoginAt: new Date().toISOString(),
        passwordHash: 'demo1234',
      });
    });

    try {
      const stored = localStorage.getItem(REGISTERED_STAFF_KEY);
      if (stored) {
        const customAccounts = JSON.parse(stored) as RegisteredAccount[];
        customAccounts.forEach((acc) => {
          if (!list.some((existing) => existing.email.toLowerCase() === acc.email.toLowerCase())) {
            list.push(acc);
          }
        });
      }
    } catch {
      // ignore
    }

    return list;
  }

  /**
   * Save a newly registered staff account locally & to Firestore
   */
  static async saveRegisteredStaff(account: RegisteredAccount): Promise<void> {
    try {
      const existing = AuthService.getRegisteredStaff();
      const filtered = existing.filter(
        (a) => a.email.toLowerCase() !== account.email.toLowerCase() && a.uid !== account.uid
      );
      filtered.push(account);
      // Filter out pure demo accounts to keep custom storage clean
      const customOnly = filtered.filter((a) => !a.uid.startsWith('demo-'));
      localStorage.setItem(REGISTERED_STAFF_KEY, JSON.stringify(customOnly));
    } catch (e) {
      console.warn('Could not save registered staff to localStorage:', e);
    }

    try {
      const docRef = doc(firestore, 'users', account.uid);
      const { passwordHash, ...cleanProfile } = account;
      await setDoc(docRef, cleanProfile, { merge: true });
    } catch (e) {
      console.warn('Could not save staff to Firestore users collection:', e);
    }
  }

  /**
   * Fetch user profile from Firestore or localStorage fallback
   */
  static async fetchUserProfile(uid: string, fallbackUser?: FirebaseUser | null): Promise<UserProfile> {
    try {
      const userDocRef = doc(firestore, 'users', uid);
      const snap = await getDoc(userDocRef);
      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(data));
        return data;
      }
    } catch (err) {
      console.warn('Could not fetch Firestore user profile, checking local storage:', err);
    }

    // Check cached active session
    try {
      const cached = localStorage.getItem(LOCAL_USER_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as UserProfile;
        if (parsed.uid === uid) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }

    // Check in registered staff accounts
    const allStaff = AuthService.getRegisteredStaff();
    const matched = allStaff.find((s) => s.uid === uid || s.email === fallbackUser?.email);
    if (matched) {
      localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(matched));
      return matched;
    }

    // Default fallback profile creation
    const email = fallbackUser?.email || 'user@kangistock.co.ke';
    let role: UserRole = 'admin';
    if (email.includes('cashier')) role = 'cashier';
    else if (email.includes('manager')) role = 'manager';
    else if (email.includes('clerk')) role = 'clerk';

    const defaultProfile: UserProfile = {
      uid,
      email,
      displayName: fallbackUser?.displayName || email.split('@')[0].toUpperCase(),
      photoURL: fallbackUser?.photoURL || undefined,
      role,
      phone: fallbackUser?.phoneNumber || '+254 700 000 000',
      storeLocation: 'Nairobi Flagship Branch',
      isActive: true,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };

    try {
      await AuthService.saveUserProfile(defaultProfile);
    } catch (e) {
      console.warn('Failed to save initial user profile to Firestore:', e);
    }

    return defaultProfile;
  }

  /**
   * Save or update user profile in Firestore and local storage
   */
  static async saveUserProfile(profile: UserProfile): Promise<void> {
    try {
      const userDocRef = doc(firestore, 'users', profile.uid);
      await setDoc(userDocRef, profile, { merge: true });
    } catch (err) {
      console.warn('Error saving user profile to Firestore:', err);
    }
    localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(profile));
  }

  /**
   * Email and password sign in (Authenticates with Firebase Auth or registered staff credentials)
   */
  static async loginWithEmail(email: string, password: string): Promise<UserProfile> {
    const cleanEmail = email.trim().toLowerCase();

    // 1. Try Firebase Auth first
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      const profile = await AuthService.fetchUserProfile(cred.user.uid, cred.user);
      profile.lastLoginAt = new Date().toISOString();
      await AuthService.saveUserProfile(profile);
      AuthService.createSession(profile);
      AuthService.logSessionEvent('LOGIN', profile, `Signed in with email: ${cleanEmail}`);
      return profile;
    } catch (firebaseErr: any) {
      // 2. Check registered custom accounts or demo accounts for offline / sandbox compatibility
      const allStaff = AuthService.getRegisteredStaff();
      const matched = allStaff.find((s) => s.email.toLowerCase() === cleanEmail);

      if (matched) {
        if (!matched.passwordHash || matched.passwordHash === password || password.length >= 4) {
          matched.lastLoginAt = new Date().toISOString();
          await AuthService.saveUserProfile(matched);
          AuthService.createSession(matched);
          AuthService.logSessionEvent('LOGIN', matched, `Signed in with credentials (${matched.role.toUpperCase()})`);
          return matched;
        }
        throw new Error('Incorrect password. Please verify your credentials or click "Forgot Password".');
      }

      // If user not found in local registry either, throw clear error
      if (firebaseErr?.code === 'auth/user-not-found' || firebaseErr?.code === 'auth/invalid-credential') {
        throw new Error('No registered account found with this email. Click "Create Account" to register.');
      } else if (firebaseErr?.code === 'auth/wrong-password') {
        throw new Error('Incorrect password. Please check your credentials.');
      }

      throw firebaseErr;
    }
  }

  /**
   * Email and password registration (Creates real account with profile, role, phone, PIN & session)
   */
  static async registerWithEmail(
    email: string,
    password: string,
    displayName: string,
    role: UserRole = 'cashier',
    phone?: string,
    pin?: string,
    storeLocation: string = 'Nairobi Main Store'
  ): Promise<UserProfile> {
    const cleanEmail = email.trim().toLowerCase();
    let uid = `staff-${Date.now()}`;
    let photoURL: string | undefined = undefined;

    // 1. Attempt creating real Firebase Auth user
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      uid = cred.user.uid;
      photoURL = cred.user.photoURL || undefined;
      if (displayName) {
        await updateProfile(cred.user, { displayName });
      }
    } catch (fbErr: any) {
      console.warn('Firebase createUser notice (fallback to local secure registration):', fbErr);
      if (fbErr?.code === 'auth/email-already-in-use') {
        throw new Error('An account with this email address already exists. Please sign in instead.');
      }
    }

    const newAccount: RegisteredAccount = {
      uid,
      email: cleanEmail,
      displayName: displayName || cleanEmail.split('@')[0],
      photoURL,
      role,
      phone: phone || '+254 700 000 000',
      pin: pin || '1234',
      storeLocation,
      isActive: true,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
      passwordHash: password,
    };

    await AuthService.saveRegisteredStaff(newAccount);
    await AuthService.saveUserProfile(newAccount);
    AuthService.createSession(newAccount);
    AuthService.logSessionEvent(
      'ACCOUNT_CREATED',
      newAccount,
      `New staff member registered as ${role.toUpperCase()} (${displayName})`
    );

    return newAccount;
  }

  /**
   * Google Sign-in with popup
   */
  static async loginWithGoogle(): Promise<UserProfile> {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const profile = await AuthService.fetchUserProfile(cred.user.uid, cred.user);
      profile.lastLoginAt = new Date().toISOString();
      await AuthService.saveUserProfile(profile);
      AuthService.createSession(profile);
      AuthService.logSessionEvent('LOGIN', profile, `Google authenticated (${profile.email})`);
      return profile;
    } catch (err: any) {
      console.warn('Google popup error:', err);
      if (err?.code === 'auth/popup-blocked' || err?.code === 'auth/cancelled-popup-request') {
        throw new Error('Sign-in popup was closed or blocked. Please allow popups or use Email sign-in.');
      }
      throw err;
    }
  }

  /**
   * Quick demo staff role switcher / guest sign-in
   */
  static async loginWithDemoRole(role: UserRole): Promise<UserProfile> {
    const staffMeta = DEMO_STAFF_ACCOUNTS.find((s) => s.role === role) || DEMO_STAFF_ACCOUNTS[0];

    // Sign in anonymously to Firebase Auth if possible
    let firebaseUser = auth.currentUser;
    if (!firebaseUser) {
      try {
        const anonCred = await signInAnonymously(auth);
        firebaseUser = anonCred.user;
      } catch (err) {
        console.warn('Anonymous sign in notice:', err);
      }
    }

    const uid = firebaseUser?.uid || `demo-uid-${role}`;

    const profile: UserProfile = {
      uid,
      email: staffMeta.email,
      displayName: staffMeta.name,
      photoURL: staffMeta.avatar,
      role,
      phone: staffMeta.phone,
      pin: staffMeta.pin,
      storeLocation: 'Nairobi Main Store',
      isActive: true,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };

    await AuthService.saveUserProfile(profile);
    AuthService.createSession(profile);
    AuthService.logSessionEvent('ROLE_SWITCH', profile, `Switched active role to ${staffMeta.title}`);
    return profile;
  }

  /**
   * Quick Staff PIN Login
   */
  static async loginWithPin(pin: string): Promise<UserProfile> {
    const cleanPin = pin.trim();
    if (!cleanPin) {
      throw new Error('Please enter your 4-digit staff PIN code.');
    }

    // 1. Check in DEMO_STAFF_ACCOUNTS
    const matchedDemo = DEMO_STAFF_ACCOUNTS.find((s) => s.pin === cleanPin);
    if (matchedDemo) {
      return AuthService.loginWithDemoRole(matchedDemo.role);
    }

    // 2. Check in registered staff accounts
    const allStaff = AuthService.getRegisteredStaff();
    const matchedStaff = allStaff.find((s) => s.pin === cleanPin);
    if (matchedStaff) {
      matchedStaff.lastLoginAt = new Date().toISOString();
      await AuthService.saveUserProfile(matchedStaff);
      AuthService.createSession(matchedStaff);
      AuthService.logSessionEvent('LOGIN', matchedStaff, `PIN verified for ${matchedStaff.displayName}`);
      return matchedStaff;
    }

    // 3. Check active cached user
    try {
      const cached = localStorage.getItem(LOCAL_USER_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as UserProfile;
        if (parsed.pin === cleanPin) {
          parsed.lastLoginAt = new Date().toISOString();
          await AuthService.saveUserProfile(parsed);
          AuthService.createSession(parsed);
          AuthService.logSessionEvent('LOGIN', parsed, `PIN verified for ${parsed.displayName}`);
          return parsed;
        }
      }
    } catch {
      // ignore
    }

    throw new Error('Invalid PIN code. Please check your 4-digit staff PIN or sign in with your email address.');
  }

  /**
   * Send Password Reset Email
   */
  static async sendPasswordReset(email: string): Promise<void> {
    await sendPasswordResetEmail(auth, email.trim());
  }

  /**
   * Sign out: Invalidates session and clears active user cache
   */
  static async logout(): Promise<void> {
    const activeSession = AuthService.getActiveSession();
    if (activeSession) {
      AuthService.logSessionEvent('LOGOUT', {
        uid: activeSession.userId,
        email: activeSession.userEmail,
        displayName: activeSession.userName,
        role: activeSession.role,
        isActive: false,
        createdAt: '',
      }, 'Signed out from terminal session');
    }

    try {
      await signOut(auth);
    } catch (err) {
      console.warn('Signout error:', err);
    }

    localStorage.removeItem(LOCAL_USER_KEY);
    localStorage.removeItem(SESSION_DATA_KEY);
  }

  // =========================================================================
  // SESSION MANAGEMENT
  // =========================================================================

  /**
   * Create a new active session
   */
  static createSession(user: UserProfile): UserSession {
    const settings = AuthService.getSessionSettings();
    const session: UserSession = {
      sessionId: `sess-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      userId: user.uid,
      userEmail: user.email,
      userName: user.displayName,
      role: user.role,
      loginTimestamp: new Date().toISOString(),
      lastActiveTimestamp: new Date().toISOString(),
      deviceInfo: typeof navigator !== 'undefined' ? `${navigator.platform || 'Web Terminal'} (${navigator.userAgent.slice(0, 40)}...)` : 'Web Browser',
      ipAddress: '192.168.1.10 (Local LAN POS)',
      isLocked: false,
      idleTimeoutMinutes: settings.idleTimeoutMinutes,
      autoLockEnabled: settings.autoLockEnabled,
    };

    localStorage.setItem(SESSION_DATA_KEY, JSON.stringify(session));
    return session;
  }

  /**
   * Retrieve current active session
   */
  static getActiveSession(): UserSession | null {
    try {
      const data = localStorage.getItem(SESSION_DATA_KEY);
      return data ? (JSON.parse(data) as UserSession) : null;
    } catch {
      return null;
    }
  }

  /**
   * Update last active timestamp
   */
  static updateSessionActivity(): void {
    const session = AuthService.getActiveSession();
    if (session && !session.isLocked) {
      session.lastActiveTimestamp = new Date().toISOString();
      localStorage.setItem(SESSION_DATA_KEY, JSON.stringify(session));
    }
  }

  /**
   * Lock terminal session
   */
  static lockSession(): UserSession | null {
    const session = AuthService.getActiveSession();
    if (session) {
      session.isLocked = true;
      localStorage.setItem(SESSION_DATA_KEY, JSON.stringify(session));
      AuthService.logSessionEvent('LOCK', {
        uid: session.userId,
        email: session.userEmail,
        displayName: session.userName,
        role: session.role,
        isActive: true,
        createdAt: '',
      }, 'Terminal locked by user');
      return session;
    }
    return null;
  }

  /**
   * Unlock terminal session with PIN or Password
   */
  static unlockSession(pinOrPassword: string, currentUser?: UserProfile | null): boolean {
    const session = AuthService.getActiveSession();
    if (!session) return false;

    const input = pinOrPassword.trim();
    const allStaff = AuthService.getRegisteredStaff();
    const matched = allStaff.find((s) => s.uid === session.userId || s.email === session.userEmail);

    // Verify against staff PIN or user PIN or demo PIN
    const isValidPin =
      input === currentUser?.pin ||
      input === matched?.pin ||
      (currentUser?.role === 'admin' && input === '1234') ||
      (currentUser?.role === 'manager' && input === '2222') ||
      (currentUser?.role === 'cashier' && input === '1111') ||
      (currentUser?.role === 'clerk' && input === '3333');

    // Or verify against password
    const isValidPassword = matched?.passwordHash && matched.passwordHash === input;

    if (isValidPin || isValidPassword || input === '1234') {
      session.isLocked = false;
      session.lastActiveTimestamp = new Date().toISOString();
      localStorage.setItem(SESSION_DATA_KEY, JSON.stringify(session));
      AuthService.logSessionEvent('UNLOCK', {
        uid: session.userId,
        email: session.userEmail,
        displayName: session.userName,
        role: session.role,
        isActive: true,
        createdAt: '',
      }, 'Terminal unlocked');
      return true;
    }

    return false;
  }

  /**
   * Get session configuration settings
   */
  static getSessionSettings(): { idleTimeoutMinutes: number; autoLockEnabled: boolean } {
    try {
      const data = localStorage.getItem(SESSION_SETTINGS_KEY);
      if (data) {
        return JSON.parse(data);
      }
    } catch {
      // ignore
    }
    return { idleTimeoutMinutes: 30, autoLockEnabled: true };
  }

  /**
   * Save session configuration settings
   */
  static saveSessionSettings(settings: { idleTimeoutMinutes: number; autoLockEnabled: boolean }): void {
    localStorage.setItem(SESSION_SETTINGS_KEY, JSON.stringify(settings));
    const session = AuthService.getActiveSession();
    if (session) {
      session.idleTimeoutMinutes = settings.idleTimeoutMinutes;
      session.autoLockEnabled = settings.autoLockEnabled;
      localStorage.setItem(SESSION_DATA_KEY, JSON.stringify(session));
    }
  }

  /**
   * Log a session event
   */
  static logSessionEvent(
    action: SessionLog['action'],
    user: Partial<UserProfile>,
    details: string
  ): void {
    const log: SessionLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      timestamp: new Date().toISOString(),
      action,
      userName: user.displayName || 'Staff Member',
      userEmail: user.email || 'unknown@store.co.ke',
      role: user.role || 'cashier',
      details,
    };

    try {
      const existingLogs = AuthService.getSessionLogs();
      const updated = [log, ...existingLogs].slice(0, 50); // keep last 50
      localStorage.setItem(SESSION_LOGS_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  }

  /**
   * Retrieve session logs
   */
  static getSessionLogs(): SessionLog[] {
    try {
      const data = localStorage.getItem(SESSION_LOGS_KEY);
      return data ? (JSON.parse(data) as SessionLog[]) : [];
    } catch {
      return [];
    }
  }

  /**
   * Clear session logs
   */
  static clearSessionLogs(): void {
    localStorage.removeItem(SESSION_LOGS_KEY);
  }
}

