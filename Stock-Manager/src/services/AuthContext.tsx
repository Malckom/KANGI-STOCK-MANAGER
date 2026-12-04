import React, { createContext, useContext, useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import { auth, AuthService, getRolePermissions, DEMO_STAFF_ACCOUNTS } from './authService';
import { onAuthStateChanged } from 'firebase/auth';
import { UserProfile, UserRole, UserRolePermissions, UserSession, SessionLog } from '../types';

interface AuthContextType {
  user: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  session: UserSession | null;
  isLocked: boolean;
  sessionLogs: SessionLog[];
  loading: boolean;
  error: string | null;
  permissions: UserRolePermissions;
  isAuthenticated: boolean;
  isAuthModalOpen: boolean;
  authModalMode: 'signin' | 'pin' | 'signup' | 'forgot';
  isSessionModalOpen: boolean;
  openAuthModal: (mode?: 'signin' | 'pin' | 'signup' | 'forgot') => void;
  closeAuthModal: () => void;
  openSessionModal: () => void;
  closeSessionModal: () => void;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  loginWithPin: (pin: string) => Promise<void>;
  registerWithEmail: (
    email: string,
    pass: string,
    displayName: string,
    role?: UserRole,
    phone?: string,
    pin?: string,
    storeLocation?: string
  ) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithDemoRole: (role: UserRole) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  lockSession: () => void;
  unlockSession: (pinOrPassword: string) => boolean;
  updateSessionSettings: (settings: { idleTimeoutMinutes: number; autoLockEnabled: boolean }) => void;
  refreshLogs: () => void;
  clearLogs: () => void;
  updateUserProfile: (data: Partial<UserProfile>) => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [session, setSession] = useState<UserSession | null>(() => AuthService.getActiveSession());
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    const s = AuthService.getActiveSession();
    return s?.isLocked || false;
  });
  const [sessionLogs, setSessionLogs] = useState<SessionLog[]>(() => AuthService.getSessionLogs());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'pin' | 'signup' | 'forgot'>('signin');
  const [isSessionModalOpen, setIsSessionModalOpen] = useState(false);

  const lastActivityRef = useRef<number>(Date.now());

  // Listen to Firebase Auth state & initial user hydration
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        try {
          const profile = await AuthService.fetchUserProfile(fbUser.uid, fbUser);
          setUser(profile);
          const currentSess = AuthService.getActiveSession() || AuthService.createSession(profile);
          setSession(currentSess);
          setIsLocked(currentSess.isLocked);
        } catch (err: any) {
          console.error('Error fetching user profile in auth state change:', err);
        }
      } else {
        // If not logged into Firebase, check cached session
        try {
          const cached = localStorage.getItem('kangi_active_user_session');
          if (cached) {
            const parsed = JSON.parse(cached) as UserProfile;
            setUser(parsed);
            const currentSess = AuthService.getActiveSession() || AuthService.createSession(parsed);
            setSession(currentSess);
            setIsLocked(currentSess.isLocked);
          } else {
            // Default to James Kangi (Store Owner) for instant demo usability
            const defaultOwner = DEMO_STAFF_ACCOUNTS[0];
            const defaultProfile: UserProfile = {
              uid: 'demo-owner-01',
              email: defaultOwner.email,
              displayName: defaultOwner.name,
              photoURL: defaultOwner.avatar,
              role: 'admin',
              phone: defaultOwner.phone,
              pin: defaultOwner.pin,
              storeLocation: 'Nairobi Main Store',
              isActive: true,
              createdAt: new Date().toISOString(),
              lastLoginAt: new Date().toISOString(),
            };
            setUser(defaultProfile);
            localStorage.setItem('kangi_active_user_session', JSON.stringify(defaultProfile));
            const newSess = AuthService.createSession(defaultProfile);
            setSession(newSess);
            setIsLocked(false);
          }
        } catch {
          setUser(null);
          setSession(null);
        }
      }
      setLoading(false);
      setSessionLogs(AuthService.getSessionLogs());
    });

    return () => unsubscribe();
  }, []);

  // Idle Activity Tracking & Auto-Lock Listener
  useEffect(() => {
    const handleUserActivity = () => {
      lastActivityRef.current = Date.now();
      AuthService.updateSessionActivity();
    };

    const events = ['mousedown', 'mousemove', 'keydown', 'touchstart', 'scroll'];
    let throttleTimeout: NodeJS.Timeout | null = null;

    const throttledHandler = () => {
      if (!throttleTimeout) {
        throttleTimeout = setTimeout(() => {
          handleUserActivity();
          throttleTimeout = null;
        }, 3000);
      }
    };

    events.forEach((ev) => window.addEventListener(ev, throttledHandler, { passive: true }));

    // Idle timer check loop every 15 seconds
    const interval = setInterval(() => {
      const sess = AuthService.getActiveSession();
      if (sess && !sess.isLocked && sess.autoLockEnabled && sess.idleTimeoutMinutes > 0) {
        const idleMs = Date.now() - lastActivityRef.current;
        const maxIdleMs = sess.idleTimeoutMinutes * 60 * 1000;
        if (idleMs >= maxIdleMs) {
          const lockedSess = AuthService.lockSession();
          if (lockedSess) {
            setSession(lockedSess);
            setIsLocked(true);
            setSessionLogs(AuthService.getSessionLogs());
          }
        }
      }
    }, 15000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, throttledHandler));
      clearInterval(interval);
      if (throttleTimeout) clearTimeout(throttleTimeout);
    };
  }, []);

  const permissions = useMemo(() => {
    const role = user?.role || 'admin';
    return getRolePermissions(role);
  }, [user?.role]);

  const openAuthModal = useCallback((mode: 'signin' | 'pin' | 'signup' | 'forgot' = 'signin') => {
    setAuthModalMode(mode);
    setError(null);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
    setError(null);
  }, []);

  const openSessionModal = useCallback(() => {
    setSessionLogs(AuthService.getSessionLogs());
    setIsSessionModalOpen(true);
  }, []);

  const closeSessionModal = useCallback(() => {
    setIsSessionModalOpen(false);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const refreshLogs = useCallback(() => {
    setSessionLogs(AuthService.getSessionLogs());
  }, []);

  const clearLogs = useCallback(() => {
    AuthService.clearSessionLogs();
    setSessionLogs([]);
  }, []);

  const loginWithEmail = async (email: string, pass: string) => {
    setLoading(true);
    setError(null);
    try {
      const profile = await AuthService.loginWithEmail(email, pass);
      setUser(profile);
      const newSess = AuthService.getActiveSession();
      setSession(newSess);
      setIsLocked(false);
      setIsAuthModalOpen(false);
      setSessionLogs(AuthService.getSessionLogs());
    } catch (err: any) {
      console.error('Login error:', err);
      let msg = 'Failed to sign in. Please check your email and password.';
      if (err?.code === 'auth/user-not-found' || err?.code === 'auth/invalid-credential') {
        msg = 'Invalid email or password. Please try again or create an account.';
      } else if (err?.code === 'auth/wrong-password') {
        msg = 'Incorrect password. Click "Forgot Password" to reset it.';
      } else if (err?.code === 'auth/too-many-requests') {
        msg = 'Too many failed login attempts. Please try again in a few moments.';
      } else if (err?.message) {
        msg = err.message;
      }
      setError(msg);
      throw new Error(msg);
    } finally {
      setLoading(false);
    }
  };

  const loginWithPin = async (pin: string) => {
    setLoading(true);
    setError(null);
    try {
      const profile = await AuthService.loginWithPin(pin);
      setUser(profile);
      const newSess = AuthService.getActiveSession();
      setSession(newSess);
      setIsLocked(false);
      setIsAuthModalOpen(false);
      setSessionLogs(AuthService.getSessionLogs());
    } catch (err: any) {
      console.error('PIN Login error:', err);
      const msg = err?.message || 'Invalid staff PIN code.';
      setError(msg);
      throw new Error(msg);
    } finally {
      setLoading(false);
    }
  };

  const registerWithEmail = async (
    email: string,
    pass: string,
    displayName: string,
    role: UserRole = 'cashier',
    phone?: string,
    pin?: string,
    storeLocation?: string
  ) => {
    setLoading(true);
    setError(null);
    try {
      const profile = await AuthService.registerWithEmail(
        email,
        pass,
        displayName,
        role,
        phone,
        pin,
        storeLocation
      );
      setUser(profile);
      const newSess = AuthService.getActiveSession();
      setSession(newSess);
      setIsLocked(false);
      setIsAuthModalOpen(false);
      setSessionLogs(AuthService.getSessionLogs());
    } catch (err: any) {
      console.error('Registration error:', err);
      let msg = 'Failed to create account.';
      if (err?.code === 'auth/email-already-in-use') {
        msg = 'An account with this email address already exists. Please sign in instead.';
      } else if (err?.code === 'auth/weak-password') {
        msg = 'Password is too weak. Please use at least 6 characters.';
      } else if (err?.code === 'auth/invalid-email') {
        msg = 'Please enter a valid email address.';
      } else if (err?.message) {
        msg = err.message;
      }
      setError(msg);
      throw new Error(msg);
    } finally {
      setLoading(false);
    }
  };

  const loginWithGoogle = async () => {
    setLoading(true);
    setError(null);
    try {
      const profile = await AuthService.loginWithGoogle();
      setUser(profile);
      const newSess = AuthService.getActiveSession();
      setSession(newSess);
      setIsLocked(false);
      setIsAuthModalOpen(false);
      setSessionLogs(AuthService.getSessionLogs());
    } catch (err: any) {
      console.error('Google login error:', err);
      setError(err?.message || 'Google Sign-in failed.');
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const loginWithDemoRole = async (role: UserRole) => {
    setLoading(true);
    setError(null);
    try {
      const profile = await AuthService.loginWithDemoRole(role);
      setUser(profile);
      const newSess = AuthService.getActiveSession();
      setSession(newSess);
      setIsLocked(false);
      setIsAuthModalOpen(false);
      setSessionLogs(AuthService.getSessionLogs());
    } catch (err: any) {
      console.error('Demo switch error:', err);
      setError('Could not switch demo role.');
    } finally {
      setLoading(false);
    }
  };

  const sendPasswordReset = async (email: string) => {
    setError(null);
    try {
      await AuthService.sendPasswordReset(email);
    } catch (err: any) {
      console.error('Password reset error:', err);
      let msg = 'Failed to send password reset email.';
      if (err?.code === 'auth/user-not-found') {
        msg = 'No registered user found with this email address.';
      } else if (err?.message) {
        msg = err.message;
      }
      setError(msg);
      throw new Error(msg);
    }
  };

  const logout = async () => {
    setLoading(true);
    try {
      await AuthService.logout();
      setUser(null);
      setFirebaseUser(null);
      setSession(null);
      setIsLocked(false);
      setSessionLogs(AuthService.getSessionLogs());
    } finally {
      setLoading(false);
    }
  };

  const lockSession = () => {
    const locked = AuthService.lockSession();
    if (locked) {
      setSession(locked);
      setIsLocked(true);
      setSessionLogs(AuthService.getSessionLogs());
    }
  };

  const unlockSession = (pinOrPassword: string): boolean => {
    const success = AuthService.unlockSession(pinOrPassword, user);
    if (success) {
      const sess = AuthService.getActiveSession();
      setSession(sess);
      setIsLocked(false);
      lastActivityRef.current = Date.now();
      setSessionLogs(AuthService.getSessionLogs());
      return true;
    }
    return false;
  };

  const updateSessionSettings = (settings: { idleTimeoutMinutes: number; autoLockEnabled: boolean }) => {
    AuthService.saveSessionSettings(settings);
    const updatedSess = AuthService.getActiveSession();
    setSession(updatedSess);
  };

  const updateUserProfile = async (data: Partial<UserProfile>) => {
    if (!user) return;
    const updated: UserProfile = { ...user, ...data };
    setUser(updated);
    await AuthService.saveUserProfile(updated);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        session,
        isLocked,
        sessionLogs,
        loading,
        error,
        permissions,
        isAuthenticated: !!user,
        isAuthModalOpen,
        authModalMode,
        isSessionModalOpen,
        openAuthModal,
        closeAuthModal,
        openSessionModal,
        closeSessionModal,
        loginWithEmail,
        loginWithPin,
        registerWithEmail,
        loginWithGoogle,
        loginWithDemoRole,
        sendPasswordReset,
        logout,
        lockSession,
        unlockSession,
        updateSessionSettings,
        refreshLogs,
        clearLogs,
        updateUserProfile,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

