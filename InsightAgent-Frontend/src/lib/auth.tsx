'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useClerk, useAuth as useClerkAuth } from '@clerk/nextjs';
import api, { setAuthTokenGetter } from './api';

interface User {
  id: string;
  email: string;
  name?: string;
  role: string;
  creditsBalance: number;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: () => void;
  register: () => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { user: clerkUser, isLoaded: clerkLoaded } = useUser();
  const { getToken } = useClerkAuth();
  const { signOut } = useClerk();
  const [localUser, setLocalUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  // Keep Axios token getter wired to Clerk's fresh async JWT fetcher
  useEffect(() => {
    setAuthTokenGetter(() => getToken());
    return () => {
      setAuthTokenGetter(null);
    };
  }, [getToken]);

  const fetchLocalUser = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      setLocalUser(data.user);
    } catch (error) {
      console.error('Failed to fetch local user details from backend:', error);
      setLocalUser(null);
    }
  }, []);

  // Sync with Clerk session
  useEffect(() => {
    const syncUser = async () => {
      if (!clerkLoaded) return;

      if (clerkUser) {
        setIsLoading(true);
        setAuthTokenGetter(() => getToken());
        await fetchLocalUser();
      } else {
        setLocalUser(null);
      }
      setIsLoading(false);
    };

    syncUser();
  }, [clerkUser, clerkLoaded, getToken, fetchLocalUser]);

  // Redirect authenticated users away from auth pages (client-side)
  useEffect(() => {
    if (!isLoading && localUser && (pathname?.startsWith('/login') || pathname?.startsWith('/register'))) {
      router.push('/');
    }
  }, [localUser, isLoading, pathname, router]);

  const login = () => {
    router.push('/login');
  };

  const register = () => {
    router.push('/register');
  };

  const logout = async () => {
    setIsLoading(true);
    setAuthTokenGetter(null);
    await signOut();
    setLocalUser(null);
    setIsLoading(false);
    router.push('/login');
  };

  const refreshUser = useCallback(async () => {
    if (clerkUser) {
      setAuthTokenGetter(() => getToken());
      await fetchLocalUser();
    }
  }, [clerkUser, getToken, fetchLocalUser]);

  return (
    <AuthContext.Provider
      value={{
        user: localUser,
        isLoading: isLoading || !clerkLoaded,
        login,
        register,
        logout,
        refreshUser,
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
