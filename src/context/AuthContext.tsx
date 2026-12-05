import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  signOut,
  sendPasswordResetEmail,
  updateProfile as updateFirebaseProfile,
  onAuthStateChanged,
  User as FirebaseUser
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { getCustomerAuthHeaders } from '../lib/authHeaders';
import { UserAccount, AdminPermissions, WalletTransactionRecord } from '../types';

interface AuthContextType {
  user: UserAccount | null;
  loading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  walletBalanceGhs: number;
  walletTransactions: WalletTransactionRecord[];
  walletLoading: boolean;
  canUseAdminPurchase: boolean;
  adminPurchaseCodeConfigured: boolean;
  refreshWallet: () => Promise<void>;
  hasPermission: (permission: keyof AdminPermissions) => boolean;
  login: (email: string, password?: string) => Promise<{ success: boolean; requiresMfa?: boolean; error?: string }>;
  register: (name: string, email: string, phone: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  signInWithGoogle: () => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
  updateProfile: (name: string, phone: string) => Promise<void>;
  authenticateAdminViaLink: (token?: string) => Promise<{ success: boolean; user?: UserAccount; error?: string }>;
  authenticateAdminWithFirebase: () => Promise<{ success: boolean; user?: UserAccount; error?: string }>;
  setAdminSession: (adminUser: UserAccount, token: string) => void;
  verifySensitivePassword: (password: string) => boolean;
  verifyMfa: (code: string) => boolean;
  pendingMfaEmail: string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const SUPER_ADMIN_PERMISSIONS: AdminPermissions = {
  canViewOrders: true,
  canManageOrders: true,
  canCancelOrders: true,
  canViewCustomers: true,
  canManageCustomers: true,
  canManageProducts: true,
  canViewTransactions: true,
  canReviewFailed: true,
  canManageSupport: true,
  canViewAnalytics: true,
  canManageNotifications: true,
  canManageSettings: true,
  canManageAdmins: true
};

const STANDARD_ADMIN_PERMISSIONS: AdminPermissions = {
  canViewOrders: true,
  canManageOrders: true,
  canCancelOrders: false,
  canViewCustomers: true,
  canManageCustomers: false,
  canManageProducts: true,
  canViewTransactions: true,
  canReviewFailed: true,
  canManageSupport: true,
  canViewAnalytics: true,
  canManageNotifications: false,
  canManageSettings: false,
  canManageAdmins: false
};

function formatFirebaseAuthError(err: any, flow: 'login' | 'register' | 'google' | 'reset'): string {
  const code = String(err?.code || '');
  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  if (code === 'auth/unauthorized-domain') {
    return `Domain "${hostname}" is not authorized for Firebase sign-in. Add "${hostname}" in Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/operation-not-allowed') {
    if (flow === 'google') {
      return 'Google Sign-In is not enabled in Firebase Console → Authentication → Sign-in method.';
    }
    return 'Email/Password sign-in is not enabled in Firebase Console (Authentication → Sign-in method). Use "Sign in with Google" above, or enable Email/Password in Firebase Console.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in window was closed before completion.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Browser blocked the sign-in popup. Please allow popups for this site and try again.';
  }
  if (code === 'auth/user-not-found' || code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
    return flow === 'reset'
      ? 'No account found with this email address.'
      : 'Invalid email or password. Please check your credentials.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'This email address is already registered. Please sign in instead.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/weak-password') {
    return 'Password is too weak. Please use at least 6 characters.';
  }
  if (code === 'auth/user-disabled') {
    return 'This account has been disabled. Please contact support.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many failed attempts. Please wait a moment and try again.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email using a different sign-in method.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error contacting Firebase Authentication. Please check your internet connection and try again.';
  }
  if (code === 'auth/invalid-api-key' || code === 'auth/app-not-authorized') {
    return 'Firebase project configuration could not be verified. Check API key restrictions in Google Cloud Console.';
  }
  if (err?.message) {
    return String(err.message);
  }
  return flow === 'google' ? 'Failed to sign in with Google.' : 'Authentication failed. Please try again.';
}

async function syncGoogleUserProfile(fbUser: FirebaseUser): Promise<void> {
  const customerRef = doc(db, 'customers', fbUser.uid);
  let customerPayload: Record<string, unknown> = {
    uid: fbUser.uid,
    email: fbUser.email || '',
    displayName: fbUser.displayName || 'Customer',
    phone: fbUser.phoneNumber || '',
    role: 'customer',
    status: 'active',
    updatedAt: new Date().toISOString()
  };

  try {
    const existingSnap = await getDoc(customerRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      const patch: Record<string, unknown> = {
        displayName: fbUser.displayName || existingData.displayName || 'Customer',
        updatedAt: new Date().toISOString()
      };
      if (!existingData.phone && fbUser.phoneNumber) {
        patch.phone = fbUser.phoneNumber;
      }
      await setDoc(customerRef, patch, { merge: true });
      customerPayload = {
        ...customerPayload,
        displayName: patch.displayName,
        phone: existingData.phone || fbUser.phoneNumber || ''
      };
    } else {
      const createdAt = new Date().toISOString();
      await setDoc(customerRef, {
        ...customerPayload,
        createdAt
      });
    }
  } catch (firestoreErr) {
    console.warn('Google sign-in firestore profile save deferred:', firestoreErr);
  }

  try {
    const authHeaders = await getCustomerAuthHeaders();
    await fetch('/api/customers/sync', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify(customerPayload)
    });
  } catch {
    // Non-blocking
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingMfaEmail, setPendingMfaEmail] = useState<string | null>(null);
  const [walletBalanceGhs, setWalletBalanceGhs] = useState<number>(0);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransactionRecord[]>([]);
  const [walletLoading, setWalletLoading] = useState<boolean>(false);
  const [canUseAdminPurchase, setCanUseAdminPurchase] = useState<boolean>(false);
  const [adminPurchaseCodeConfigured, setAdminPurchaseCodeConfigured] = useState<boolean>(false);

  const refreshWallet = useCallback(async () => {
    if (!auth.currentUser) {
      setWalletBalanceGhs(0);
      setWalletTransactions([]);
      setCanUseAdminPurchase(false);
      setAdminPurchaseCodeConfigured(false);
      return;
    }
    setWalletLoading(true);
    try {
      const headers = await getCustomerAuthHeaders();
      const res = await fetch('/api/wallet/me', { headers });
      if (res.ok) {
        const data = await res.json();
        const nextBal = Number(data?.walletBalanceGhs ?? 0);
        setWalletBalanceGhs(Number.isFinite(nextBal) ? Number(nextBal.toFixed(2)) : 0);
        setWalletTransactions(Array.isArray(data?.transactions) ? data.transactions : []);
        setCanUseAdminPurchase(Boolean(data?.canUseAdminPurchase));
        setAdminPurchaseCodeConfigured(Boolean(data?.adminPurchaseCodeConfigured));
      } else {
        setCanUseAdminPurchase(false);
        setAdminPurchaseCodeConfigured(false);
      }
    } catch {
      // Non-blocking fallback
    } finally {
      setWalletLoading(false);
    }
  }, []);

  // Complete any pending Google Sign-In redirect (e.g. popup-blocked fallback)
  useEffect(() => {
    getRedirectResult(auth)
      .then(async (result) => {
        if (result?.user) {
          await syncGoogleUserProfile(result.user);
        }
      })
      .catch((err) => {
        console.warn('Redirect sign-in notice:', err?.code || err?.message);
      });
  }, []);

  // Sync Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser: FirebaseUser | null) => {
      if (!fbUser) {
        // If an admin link session exists in localStorage, preserve it
        const savedSession = localStorage.getItem('bundlebay_admin_session');
        if (savedSession) {
          try {
            const parsed = JSON.parse(savedSession);
            setUser(parsed);
          } catch {
            setUser(null);
          }
        } else {
          setUser(null);
        }
        setLoading(false);
        return;
      }

      try {
        // Preserve verified admin session if present for matching account
        const savedAdminRaw = localStorage.getItem('bundlebay_admin_session');
        const savedAdminToken = localStorage.getItem('bundlebay_admin_token');
        if (savedAdminRaw && savedAdminToken) {
          try {
            const parsedAdmin = JSON.parse(savedAdminRaw);
            if (
              parsedAdmin &&
              (parsedAdmin.role === 'admin' || parsedAdmin.role === 'super_admin') &&
              parsedAdmin.email?.toLowerCase() === fbUser.email?.toLowerCase()
            ) {
              setUser(parsedAdmin);
              setLoading(false);
              return;
            }
          } catch {
            // Fall through to standard Firestore lookup
          }
        }

        // Check Firestore for Customer or Admin document
        const customerRef = doc(db, 'customers', fbUser.uid);
        let customerSnap;
        try {
          customerSnap = await getDoc(customerRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `customers/${fbUser.uid}`);
        }

        // Check if admin document exists in /admins
        let adminSnap;
        try {
          const adminRef = doc(db, 'admins', fbUser.uid);
          adminSnap = await getDoc(adminRef);
        } catch {
          // If unauthenticated or no admin doc, ignore
        }

        if (adminSnap && adminSnap.exists()) {
          const adminData = adminSnap.data();
          const isSuper = adminData.role === 'super_admin';
          setUser({
            uid: fbUser.uid,
            email: fbUser.email || '',
            displayName: fbUser.displayName || adminData.displayName || 'Administrator',
            phone: adminData.phone || '',
            role: isSuper ? 'super_admin' : 'admin',
            isEmailVerified: fbUser.emailVerified,
            createdAt: adminData.createdAt || new Date().toISOString(),
            permissions: isSuper ? SUPER_ADMIN_PERMISSIONS : STANDARD_ADMIN_PERMISSIONS,
            status: 'active'
          });
        } else if (customerSnap && customerSnap.exists()) {
          const cData = customerSnap.data();
          setUser({
            uid: fbUser.uid,
            email: fbUser.email || cData.email || '',
            displayName: fbUser.displayName || cData.displayName || 'Customer',
            phone: cData.phone || '',
            role: (cData.role as any) || 'customer',
            isEmailVerified: fbUser.emailVerified,
            createdAt: cData.createdAt || new Date().toISOString(),
            status: cData.status || 'active'
          });
        } else {
          // Newly authenticated user profile fallback
          const newAccount: UserAccount = {
            uid: fbUser.uid,
            email: fbUser.email || '',
            displayName: fbUser.displayName || 'Customer',
            phone: '',
            role: 'customer',
            isEmailVerified: fbUser.emailVerified,
            createdAt: new Date().toISOString(),
            status: 'active'
          };
          setUser(newAccount);

          // Save customer profile to Firestore
          try {
            await setDoc(doc(db, 'customers', fbUser.uid), {
              uid: fbUser.uid,
              email: fbUser.email || '',
              displayName: fbUser.displayName || 'Customer',
              phone: '',
              role: 'customer',
              status: 'active',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            });
          } catch (writeErr) {
            console.warn('Initial profile doc write deferred:', writeErr);
          }
        }
      } catch (err) {
        console.error('Error synchronizing user session from Firestore:', err);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (user && auth.currentUser) {
      refreshWallet();
    } else if (!user) {
      setWalletBalanceGhs(0);
      setWalletTransactions([]);
      setCanUseAdminPurchase(false);
      setAdminPurchaseCodeConfigured(false);
    }
  }, [user, refreshWallet]);

  useEffect(() => {
    const onFocus = () => {
      if (auth.currentUser) {
        refreshWallet();
      }
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshWallet]);

  const login = async (
    email: string,
    password?: string
  ): Promise<{ success: boolean; requiresMfa?: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      return { success: false, error: 'Email address is required.' };
    }

    if (!password) {
      return { success: false, error: 'Password is required to sign in.' };
    }

    try {
      // Real Firebase Authentication call
      const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, password);
      const fbUser = userCredential.user;

      // Check if user is an admin that requires MFA
      try {
        const adminDoc = await getDoc(doc(db, 'admins', fbUser.uid));
        if (adminDoc.exists() && adminDoc.data()?.mfaEnabled) {
          setPendingMfaEmail(cleanEmail);
          return { success: true, requiresMfa: true };
        }
      } catch {
        // Proceed normally
      }

      return { success: true, requiresMfa: false };
    } catch (err: any) {
      console.error('Firebase Auth sign-in error:', err.code, err.message);
      return { success: false, error: formatFirebaseAuthError(err, 'login') };
    }
  };

  const register = async (
    name: string,
    email: string,
    phone: string,
    password?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();

    if (!cleanEmail || !cleanPhone || !cleanName) {
      return { success: false, error: 'Please fill in all registration fields.' };
    }

    if (!password || password.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters long.' };
    }

    try {
      // 1. Create user in Firebase Auth
      const userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      const fbUser = userCredential.user;

      // 2. Set Firebase Auth display name
      await updateFirebaseProfile(fbUser, {
        displayName: cleanName
      });

      // 3. Save customer record directly to Firestore database
      const customerDocData = {
        uid: fbUser.uid,
        email: cleanEmail,
        displayName: cleanName,
        phone: cleanPhone,
        role: 'customer',
        status: 'active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      try {
        await setDoc(doc(db, 'customers', fbUser.uid), customerDocData);
      } catch (firestoreErr) {
        handleFirestoreError(firestoreErr, OperationType.CREATE, `customers/${fbUser.uid}`);
      }

      // Also sync to backend customer store using verified Firebase Bearer token
      try {
        const authHeaders = await getCustomerAuthHeaders();
        await fetch('/api/customers/sync', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify(customerDocData)
        });
      } catch {
        // Non-blocking
      }

      const newAccount: UserAccount = {
        uid: fbUser.uid,
        email: cleanEmail,
        displayName: cleanName,
        phone: cleanPhone,
        role: 'customer',
        isEmailVerified: fbUser.emailVerified,
        createdAt: customerDocData.createdAt,
        status: 'active'
      };
      setUser(newAccount);

      return { success: true };
    } catch (err: any) {
      console.error('Firebase Auth registration error:', err.code, err.message);
      return { success: false, error: formatFirebaseAuthError(err, 'register') };
    }
  };

  const signInWithGoogle = async (): Promise<{ success: boolean; error?: string }> => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      const userCredential = await signInWithPopup(auth, provider);
      await syncGoogleUserProfile(userCredential.user);
      return { success: true };
    } catch (err: any) {
      console.error('Google Sign-In error:', err.code, err.message);
      if (err?.code === 'auth/popup-blocked') {
        try {
          await signInWithRedirect(auth, provider);
          return { success: true };
        } catch (redirectErr: any) {
          return { success: false, error: formatFirebaseAuthError(redirectErr, 'google') };
        }
      }
      return { success: false, error: formatFirebaseAuthError(err, 'google') };
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Sign-out error:', err);
    }
    setUser(null);
    setPendingMfaEmail(null);
    setWalletBalanceGhs(0);
    setWalletTransactions([]);
    localStorage.removeItem('bundlebay_admin_session');
    localStorage.removeItem('bundlebay_admin_token');
  };

  const resetPassword = async (email: string): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      return { success: false, error: 'Email address is required.' };
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      return { success: true };
    } catch (err: any) {
      console.error('Password reset error:', err);
      return { success: false, error: formatFirebaseAuthError(err, 'reset') };
    }
  };

  const updateProfile = async (name: string, phone: string) => {
    if (!user) return;
    const cleanName = name.trim();
    const cleanPhone = phone.trim();

    if (auth.currentUser) {
      try {
        await updateFirebaseProfile(auth.currentUser, { displayName: cleanName });
      } catch (e) {
        console.warn('Profile name update in auth failed:', e);
      }
    }

    try {
      await setDoc(doc(db, 'customers', user.uid), {
        displayName: cleanName,
        phone: cleanPhone,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (err) {
      console.warn('Profile update in firestore failed:', err);
    }

    setUser(prev => prev ? ({ ...prev, displayName: cleanName, phone: cleanPhone }) : null);
  };

  const verifyMfa = (_code: string): boolean => {
    // Hardcoded client-side MFA bypasses removed; server validates sensitive admin operations
    return false;
  };

  const verifySensitivePassword = (_password: string): boolean => {
    // Sensitive password checks must execute exclusively against /api/admin/re-auth on the server
    return false;
  };

  const authenticateAdminViaLink = async (token?: string): Promise<{ success: boolean; user?: UserAccount; error?: string }> => {
    const cleanToken = (token || '').trim();
    if (!cleanToken) {
      return { success: false, error: 'Administrative access key is required.' };
    }
    try {
      const res = await fetch('/api/admin/access-link/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: cleanToken })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Invalid or expired administrative access key.' };
      }
      if (data.adminUser) {
        setUser(data.adminUser);
        localStorage.setItem('bundlebay_admin_session', JSON.stringify(data.adminUser));
        const signedToken = data.adminToken || data.token;
        if (signedToken) {
          localStorage.setItem('bundlebay_admin_token', signedToken);
        }
        return { success: true, user: data.adminUser };
      }
      return { success: false, error: 'Administrator account data missing.' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to authenticate administrative link.' };
    }
  };

  const authenticateAdminWithFirebase = async (): Promise<{ success: boolean; user?: UserAccount; error?: string }> => {
    try {
      const fbUser = auth.currentUser;
      if (!fbUser) {
        return { success: false, error: 'Please sign in with an authorized Google account first.' };
      }
      const idToken = await fbUser.getIdToken();
      const res = await fetch('/api/admin/firebase-auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ idToken })
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.adminUser) {
        return { success: false, error: data.error || 'Account is not authorized for Control Centre access.' };
      }
      setUser(data.adminUser);
      localStorage.setItem('bundlebay_admin_session', JSON.stringify(data.adminUser));
      if (data.adminToken || data.token) {
        localStorage.setItem('bundlebay_admin_token', data.adminToken || data.token);
      }
      return { success: true, user: data.adminUser };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to verify administrator account.' };
    }
  };

  const setAdminSession = (adminUser: UserAccount, token: string) => {
    localStorage.setItem('bundlebay_admin_session', JSON.stringify(adminUser));
    localStorage.setItem('bundlebay_admin_token', token);
    setUser(adminUser);
  };

  const isAdmin = (user?.role === 'admin' || user?.role === 'super_admin') && user?.status !== 'suspended';
  const isSuperAdmin = user?.role === 'super_admin' && user?.status !== 'suspended';

  const hasPermission = (permission: keyof AdminPermissions): boolean => {
    if (!user || user.status === 'suspended') return false;
    if (user.role === 'super_admin') return true;
    if (user.role === 'admin' && user.permissions) {
      return Boolean(user.permissions[permission]);
    }
    return false;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: !!user,
        isAdmin,
        isSuperAdmin,
        walletBalanceGhs,
        walletTransactions,
        walletLoading,
        canUseAdminPurchase,
        adminPurchaseCodeConfigured,
        refreshWallet,
        hasPermission,
        login,
        register,
        signInWithGoogle,
        logout,
        resetPassword,
        updateProfile,
        authenticateAdminViaLink,
        authenticateAdminWithFirebase,
        setAdminSession,
        verifySensitivePassword,
        verifyMfa,
        pendingMfaEmail
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
