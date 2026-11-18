'use client';

import React, { createContext, useContext, useState, useEffect, useRef, useCallback, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { User, Role } from '@/lib/types';
import { authApi } from '@/lib/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string, redirectUrl?: string) => Promise<void>;
  register: (data: { email: string; password: string; full_name: string; phone?: string; invite_token?: string }) => Promise<void>;
  logout: () => void;
  isAdmin: boolean;
  isDeptHead: boolean;
  isOfficer: boolean;
  isInitiator: boolean;
  isImplementationOfficer: boolean;
  isFinanceController: boolean;
  isComplaintOfficer: boolean;
  isAssetOfficer: boolean;
  hasAssetRole: boolean;
  hasComplaintAccess: boolean;
  hasProjectRole: boolean;
  hasRole: (...roles: Role[]) => boolean;
  hasStaffRole: (...staffRoles: string[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const userRef = useRef<User | null>(null);
  const router = useRouter();

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const forceLogout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
    router.push('/login');
  }, [router]);

  useEffect(() => {
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    if (storedToken) setToken(storedToken);
    if (storedUser) {
      try {
        const parsed = JSON.parse(storedUser) as User;
        setUser(parsed);
      } catch {
        // ignore corrupted data
      }
    }
    setIsLoading(false);

    // Fires when another tab changes localStorage
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key !== 'token' && e.key !== 'user' && e.key !== null) return;

      const newToken = localStorage.getItem('token');
      const newUserStr = localStorage.getItem('user');

      // Token or user cleared = someone logged out
      if (!newToken || !newUserStr) {
        forceLogout();
        return;
      }

      try {
        const newUser = JSON.parse(newUserStr) as User;
        const currentUser = userRef.current;

        // Different user logged in from another tab → kick this tab out
        if (currentUser && newUser.id !== currentUser.id) {
          forceLogout();
          return;
        }

        setToken(newToken);
        setUser(newUser);
      } catch {
        forceLogout();
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [forceLogout]);

  // When user switches back to this tab, check if session changed
  useEffect(() => {
    const handleFocus = () => {
      const currentUser = userRef.current;
      if (!currentUser) return;

      const storedToken = localStorage.getItem('token');
      const storedUserStr = localStorage.getItem('user');

      // Session cleared while this tab was in background
      if (!storedToken || !storedUserStr) {
        forceLogout();
        return;
      }

      try {
        const storedUser = JSON.parse(storedUserStr) as User;
        // Different user now in localStorage → another login happened
        if (storedUser.id !== currentUser.id) {
          forceLogout();
          return;
        }
      } catch {
        forceLogout();
      }
    };

    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [forceLogout]);

  const login = async (email: string, password: string, redirectUrl?: string) => {
    const response = await authApi.login(email, password);
    const { token: newToken, user: newUser } = response;

    localStorage.setItem('token', newToken);
    localStorage.setItem('user', JSON.stringify(newUser));

    setToken(newToken);

    try {
      const meResponse = await authApi.getMe();
      const updatedUser = meResponse.user;
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setUser(updatedUser);
    } catch {
      setUser(newUser);
    }

    if (redirectUrl && redirectUrl.startsWith('/')) {
      router.push(redirectUrl);
    } else if (newUser.role === 'admin') {
      router.push('/dashboard/admin');
    } else {
      router.push('/dashboard/user');
    }
  };

  const register = async (data: { email: string; password: string; full_name: string; phone?: string; invite_token?: string }) => {
    const response = await authApi.register(data);
    const { token: newToken, user: newUser } = response;

    localStorage.setItem('token', newToken);
    localStorage.setItem('user', JSON.stringify(newUser));

    setToken(newToken);

    try {
      const meResponse = await authApi.getMe();
      const updatedUser = meResponse.user;
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setUser(updatedUser);
    } catch {
      setUser(newUser);
    }

    if (newUser.role === 'admin') {
      router.push('/dashboard/admin');
    } else {
      router.push('/dashboard/user');
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
    router.push('/login');
  };

  const isAdmin = user?.role === 'admin';
  const isDeptHead = user?.isDeptHead || user?.role === 'dept_head';
  const isOfficer = user?.staffRoles?.includes('OFFICER') ?? false;
  const isInitiator = user?.staffRoles?.includes('INITIATOR') ?? false;
  const isImplementationOfficer = user?.staffRoles?.includes('IMPLEMENTATION_OFFICER') ?? false;
  const isFinanceController = user?.staffRoles?.includes('FINANCE_CONTROLLER') ?? false;
  const isComplaintOfficer = user?.staffRoles?.includes('COMPLAINT_OFFICER') ?? false;
  const isAssetOfficer = user?.staffRoles?.includes('ASSET_OFFICER') ?? false;
  const hasAssetRole = isAssetOfficer || isDeptHead || isAdmin;
  const hasComplaintAccess = isComplaintOfficer || isAdmin;
  const hasProjectRole = isInitiator || isImplementationOfficer || isFinanceController || isOfficer || isAdmin || user?.role === 'officer';

  const hasRole = (...roles: Role[]) => {
    return user ? roles.includes(user.role) : false;
  };

  const hasStaffRole = (...staffRoles: string[]) => {
    return user?.staffRoles?.some(role => staffRoles.includes(role)) ?? false;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        register,
        logout,
        isAdmin,
        isDeptHead,
        isOfficer,
        isInitiator,
        isImplementationOfficer,
        isFinanceController,
        isComplaintOfficer,
        isAssetOfficer,
        hasAssetRole,
        hasComplaintAccess,
        hasProjectRole,
        hasRole,
        hasStaffRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}