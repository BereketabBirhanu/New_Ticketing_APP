import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  exchangeAdAuthCode,
  fetchAdConfig,
  logoutAdSession,
  requestAdAuthUrl,
  setAdSessionToken,
} from '../lib/api';
import { DEFAULT_MANAGED_USERS } from '../data/seedTickets';
import { USER_ROLES, type UserRole } from '../types';

export type AuthProviderKind = 'google' | 'active-directory' | 'workspace';

export interface ActiveSessionUser {
  uid: string;
  displayName: string;
  email: string;
  avatarUrl: string;
  role: UserRole;
  authProvider: AuthProviderKind;
  isDemo: boolean;
}

export interface WorkspaceRoleAccount {
  uid: string;
  displayName: string;
  email: string;
  title: string;
  department: string;
  avatarUrl: string;
  role: UserRole;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrator',
  assigner: 'Ticket Assigner',
  officer: 'Officer',
  client: 'Client',
  auditor: 'Auditor',
};

const ACCOUNT_EMAILS: Record<string, string> = {
  admin_bereketab_birhanu: 'bereketab.birhanu@deskline.local',
  assigner_mulualem: 'mulualem@deskline.local',
  officer_task_performer: 'officer@deskline.local',
  agent_elena_vance: 'elena.vance@deskline.local',
  agent_marcus_chen: 'marcus.chen@deskline.local',
  agent_priya_patel: 'priya.patel@deskline.local',
  auditor_sophia_ramirez: 'sophia.ramirez@deskline.local',
  demo_user_jordan: 'jordan.mercer@acme.local',
  cust_hannah_lind: 'hannah.lindqvist@nordik.local',
};

export const WORKSPACE_ACCOUNTS: WorkspaceRoleAccount[] = DEFAULT_MANAGED_USERS.map((u) => ({
  uid: u.uid,
  displayName: u.displayName,
  email: ACCOUNT_EMAILS[u.uid] || `${u.uid}@deskline.local`,
  title: u.title,
  department: u.department,
  avatarUrl: u.avatarUrl,
  role: u.role,
}));

const WORKSPACE_SESSION_KEY = 'deskline_role_session_v1';

function loadStoredWorkspaceSession(): ActiveSessionUser | null {
  try {
    const raw = window.sessionStorage.getItem(WORKSPACE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveSessionUser>;
    if (
      typeof parsed.uid === 'string' &&
      typeof parsed.displayName === 'string' &&
      typeof parsed.role === 'string' &&
      (USER_ROLES as readonly string[]).includes(parsed.role)
    ) {
      return {
        uid: parsed.uid,
        displayName: parsed.displayName,
        email: typeof parsed.email === 'string' ? parsed.email : '',
        avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : '',
        role: parsed.role as UserRole,
        authProvider: 'workspace',
        isDemo: true,
      };
    }
  } catch {
    // Ignore storage read issues
  }
  return null;
}

function saveWorkspaceSession(user: ActiveSessionUser | null): void {
  try {
    if (!user) {
      window.sessionStorage.removeItem(WORKSPACE_SESSION_KEY);
    } else {
      window.sessionStorage.setItem(WORKSPACE_SESSION_KEY, JSON.stringify(user));
    }
  } catch {
    // Ignore storage write issues
  }
}

interface AuthContextValue {
  firebaseUser: User | null;
  sessionUser: ActiveSessionUser | null;
  authReady: boolean;
  authLoading: boolean;
  adLoading: boolean;
  adConfigured: boolean;
  adCallbackUrl: string;
  authError: string | null;
  signInWithGoogle: (expectedRole: UserRole) => Promise<void>;
  signInWithActiveDirectory: (expectedRole: UserRole) => Promise<void>;
  signInWithWorkspaceAccount: (role: UserRole, accountUid: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [verifiedRole, setVerifiedRole] = useState<UserRole>('client');
  const [adSessionUser, setAdSessionUser] = useState<ActiveSessionUser | null>(null);
  const [workspaceSession, setWorkspaceSession] = useState<ActiveSessionUser | null>(() =>
    loadStoredWorkspaceSession()
  );
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [adLoading, setAdLoading] = useState(false);
  const [adConfigured, setAdConfigured] = useState(false);
  const [adCallbackUrl, setAdCallbackUrl] = useState(() =>
    typeof window !== 'undefined' ? `${window.location.origin}/auth/ad/callback` : ''
  );
  const [authError, setAuthError] = useState<string | null>(null);

  // Tracks the portal role the user selected right before launching Google Sign-In
  const expectedPortalRoleRef = useRef<UserRole | null>(null);
  const adPopupRef = useRef<Window | null>(null);

  // Check Active Directory (Entra ID) server integration availability
  useEffect(() => {
    let active = true;
    fetchAdConfig()
      .then((cfg) => {
        if (!active) return;
        setAdConfigured(cfg.configured);
        if (cfg.callbackUrl) {
          setAdCallbackUrl(cfg.callbackUrl);
        }
      })
      .catch(() => {
        // Keep defaults if config check fails
      });
    return () => {
      active = false;
    };
  }, []);

  // Listen for cross-origin postMessage from Microsoft Active Directory OAuth popup
  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      const origin = event.origin || '';
      const isAllowedOrigin =
        origin === window.location.origin ||
        origin.endsWith('.run.app') ||
        origin.includes('localhost');
      if (!isAllowedOrigin) return;

      const data = event.data as {
        type?: string;
        code?: string;
        error?: string;
      } | null;
      if (!data || typeof data.type !== 'string') return;

      if (data.type === 'AD_OAUTH_ERROR') {
        setAdLoading(false);
        setAuthError(
          typeof data.error === 'string' && data.error.trim()
            ? data.error
            : 'Active Directory authentication failed.'
        );
        return;
      }

      if (data.type === 'AD_OAUTH_CODE' && typeof data.code === 'string' && data.code) {
        try {
          const { token, user } = await exchangeAdAuthCode(data.code);
          // Store AD Bearer token strictly in memory (never localStorage/sessionStorage)
          setAdSessionToken(token);
          if (auth.currentUser) {
            try {
              await signOut(auth);
            } catch {
              // Ignore secondary Firebase cleanup error
            }
          }
          setWorkspaceSession(null);
          saveWorkspaceSession(null);
          setAdSessionUser({
            uid: user.uid,
            displayName: user.displayName,
            email: user.email,
            avatarUrl: '',
            role: user.role,
            authProvider: 'active-directory',
            isDemo: false,
          });
          setAuthError(null);
        } catch (err) {
          setAdSessionToken(null);
          setAuthError(
            err instanceof Error
              ? err.message
              : 'Could not finalize Active Directory sign-in.'
          );
        } finally {
          setAdLoading(false);
          adPopupRef.current = null;
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setFirebaseUser(null);
        setVerifiedRole('client');
        setAuthReady(true);
        return;
      }

      try {
        // Resolve RBAC role strictly from bootstrapped admin email, /roles/{uid}, or /admins/{uid}
        let resolvedRole: UserRole = 'client';
        if (
          user.emailVerified === true &&
          user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
        ) {
          resolvedRole = 'admin';
        } else {
          try {
            const roleSnap = await getDoc(doc(db, 'roles', user.uid));
            if (roleSnap.exists()) {
              const r = roleSnap.data().role;
              if (typeof r === 'string' && (USER_ROLES as readonly string[]).includes(r)) {
                resolvedRole = r as UserRole;
              }
            } else {
              const adminSnap = await getDoc(doc(db, 'admins', user.uid));
              if (adminSnap.exists()) {
                resolvedRole = 'admin';
              }
            }
          } catch (err) {
            handleFirestoreError(err, OperationType.GET, `roles/${user.uid}`);
          }
        }

        // Enforce strict per-role portal match when signing in through a specific role portal
        const expectedRole = expectedPortalRoleRef.current;
        expectedPortalRoleRef.current = null;
        if (expectedRole && resolvedRole !== expectedRole) {
          setAuthError(
            `This Google account (${user.email || 'signed-in user'}) is assigned the ${ROLE_LABELS[resolvedRole]} role, not ${ROLE_LABELS[expectedRole]}. Please open the ${ROLE_LABELS[resolvedRole]} login portal to sign in.`
          );
          setFirebaseUser(null);
          setVerifiedRole('client');
          try {
            await signOut(auth);
          } catch {
            // Ignore secondary signOut failure
          }
          setAuthReady(true);
          return;
        }

        setVerifiedRole(resolvedRole);
        setFirebaseUser(user);
        setAdSessionUser(null);
        void logoutAdSession();
        setWorkspaceSession(null);
        saveWorkspaceSession(null);

        // Sync non-PII /directory/{uid} and strict owner-only /users/{uid}/private/info
        const safeName = (user.displayName || user.email?.split('@')[0] || 'Deskline User').slice(
          0,
          100
        );
        const safeAvatar =
          user.photoURL && user.photoURL.startsWith('https://')
            ? user.photoURL.slice(0, 500)
            : '';
        const deptLabel =
          resolvedRole === 'admin'
            ? 'System Administration'
            : resolvedRole === 'assigner'
              ? 'Triage & Dispatch'
              : resolvedRole === 'officer'
                ? 'Support Operations'
                : resolvedRole === 'auditor'
                  ? 'Risk & Audit'
                  : 'Client';

        const dirRef = doc(db, 'directory', user.uid);
        try {
          const dirSnap = await getDoc(dirRef);
          if (dirSnap.exists()) {
            await updateDoc(dirRef, {
              displayName: safeName,
              avatarUrl: safeAvatar,
              department: deptLabel,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(dirRef, {
              uid: user.uid,
              displayName: safeName,
              avatarUrl: safeAvatar,
              department: deptLabel,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `directory/${user.uid}`);
        }

        if (user.email) {
          const privateRef = doc(db, 'users', user.uid, 'private', 'info');
          try {
            const privateSnap = await getDoc(privateRef);
            if (privateSnap.exists()) {
              await updateDoc(privateRef, {
                email: user.email.slice(0, 254),
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(privateRef, {
                uid: user.uid,
                email: user.email.slice(0, 254),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/info`);
          }
        }
      } catch (err) {
        console.error('Role/profile sync error:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async (expectedRole: UserRole) => {
    setAuthError(null);
    setAuthLoading(true);
    expectedPortalRoleRef.current = expectedRole;
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err) {
      expectedPortalRoleRef.current = null;
      const msg =
        err instanceof Error
          ? err.message.replace('Firebase: ', '')
          : 'Google sign-in could not be completed.';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const signInWithActiveDirectory = async (expectedRole: UserRole) => {
    setAuthError(null);
    setAdLoading(true);
    try {
      const { url, callbackUrl } = await requestAdAuthUrl(expectedRole);
      if (callbackUrl) setAdCallbackUrl(callbackUrl);

      const width = 580;
      const height = 700;
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
      const popup = window.open(
        url,
        'deskline_ad_oauth',
        `width=${width},height=${height},left=${left},top=${top},noopener=no,noreferrer=no`
      );

      if (!popup) {
        setAdLoading(false);
        setAuthError(
          'Your browser blocked the Active Directory sign-in popup. Please allow popups for this site and try again.'
        );
        return;
      }

      adPopupRef.current = popup;
      const pollTimer = window.setInterval(() => {
        if (!adPopupRef.current || adPopupRef.current.closed) {
          window.clearInterval(pollTimer);
          adPopupRef.current = null;
          setAdLoading(false);
        }
      }, 600);
    } catch (err) {
      setAdLoading(false);
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Unable to connect to Microsoft Active Directory.'
      );
    }
  };

  const signInWithWorkspaceAccount = async (role: UserRole, accountUid: string) => {
    setAuthError(null);
    const match = WORKSPACE_ACCOUNTS.find((a) => a.uid === accountUid && a.role === role);
    if (!match) {
      setAuthError(
        `Selected account is not authorized for the ${ROLE_LABELS[role]} login portal.`
      );
      return;
    }

    if (adSessionUser) {
      setAdSessionUser(null);
      await logoutAdSession();
    }

    if (firebaseUser) {
      try {
        await signOut(auth);
      } catch {
        // Ignore sign-out cleanup failure
      }
    }

    const nextSession: ActiveSessionUser = {
      uid: match.uid,
      displayName: match.displayName,
      email: match.email,
      avatarUrl: match.avatarUrl,
      role: match.role,
      authProvider: 'workspace',
      isDemo: true,
    };
    setWorkspaceSession(nextSession);
    saveWorkspaceSession(nextSession);
  };

  const signOutUser = async () => {
    setAuthError(null);
    expectedPortalRoleRef.current = null;
    setWorkspaceSession(null);
    saveWorkspaceSession(null);
    setAdSessionUser(null);
    await logoutAdSession();
    if (firebaseUser) {
      try {
        await signOut(auth);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Sign-out failed.');
      }
    }
  };

  const sessionUser: ActiveSessionUser | null = firebaseUser
    ? {
        uid: firebaseUser.uid,
        displayName:
          firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Deskline User',
        email: firebaseUser.email || '',
        avatarUrl: firebaseUser.photoURL || '',
        role: verifiedRole,
        authProvider: 'google',
        isDemo: false,
      }
    : adSessionUser
      ? adSessionUser
      : workspaceSession;

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        sessionUser,
        authReady,
        authLoading,
        adLoading,
        adConfigured,
        adCallbackUrl,
        authError,
        signInWithGoogle,
        signInWithActiveDirectory,
        signInWithWorkspaceAccount,
        signOutUser,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
