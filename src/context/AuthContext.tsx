import React, { createContext, useContext, useEffect, useState } from 'react';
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
  DEMO_AGENT_USER,
  DEMO_ASSIGNER_USER,
  DEMO_AUDITOR_USER,
  DEMO_END_USER,
  DEMO_OFFICER_USER,
} from '../data/seedTickets';
import { USER_ROLES, type UserRole } from '../types';

export interface ActiveSessionUser {
  uid: string;
  displayName: string;
  email: string;
  avatarUrl: string;
  role: UserRole;
  isDemo: boolean;
}

interface AuthContextValue {
  firebaseUser: User | null;
  sessionUser: ActiveSessionUser;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  switchDemoRole: (role: UserRole) => void;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [verifiedRole, setVerifiedRole] = useState<UserRole>('client');
  const [demoRole, setDemoRole] = useState<UserRole>('admin');
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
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
        setVerifiedRole(resolvedRole);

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

  const signInWithGoogle = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message.replace('Firebase: ', '')
          : 'Google sign-in could not be completed.';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const signOutUser = async () => {
    setAuthError(null);
    try {
      await signOut(auth);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-out failed.');
    }
  };

  const sessionUser: ActiveSessionUser = firebaseUser
    ? {
        uid: firebaseUser.uid,
        displayName:
          firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Deskline User',
        email: firebaseUser.email || '',
        avatarUrl: firebaseUser.photoURL || '',
        role: verifiedRole,
        isDemo: false,
      }
    : demoRole === 'admin'
      ? {
          uid: DEMO_AGENT_USER.uid,
          displayName: DEMO_AGENT_USER.displayName,
          email: 'bereketab@deskline.local',
          avatarUrl: '',
          role: 'admin',
          isDemo: true,
        }
      : demoRole === 'assigner'
        ? {
            uid: DEMO_ASSIGNER_USER.uid,
            displayName: DEMO_ASSIGNER_USER.displayName,
            email: 'mulualem@deskline.local',
            avatarUrl: '',
            role: 'assigner',
            isDemo: true,
          }
        : demoRole === 'officer'
          ? {
              uid: DEMO_OFFICER_USER.uid,
              displayName: DEMO_OFFICER_USER.displayName,
              email: 'officer@deskline.local',
              avatarUrl: '',
              role: 'officer',
              isDemo: true,
            }
          : demoRole === 'auditor'
            ? {
                uid: DEMO_AUDITOR_USER.uid,
                displayName: DEMO_AUDITOR_USER.displayName,
                email: 'auditor@deskline.local',
                avatarUrl: '',
                role: 'auditor',
                isDemo: true,
              }
            : {
                uid: DEMO_END_USER.uid,
                displayName: DEMO_END_USER.displayName,
                email: 'jordan@acme.local',
                avatarUrl: '',
                role: 'client',
                isDemo: true,
              };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        sessionUser,
        authReady,
        authLoading,
        authError,
        signInWithGoogle,
        signOutUser,
        switchDemoRole: setDemoRole,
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
