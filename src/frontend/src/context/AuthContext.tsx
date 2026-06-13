import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import { isAuthenticated, clearTokens } from '../api';
import { authApi } from '../api/auth';
import type { LoginDTO, RegisterDTO } from '../types';

interface AuthContextType {
  isLoggedIn: boolean;
  login: (data: LoginDTO) => Promise<void>;
  register: (data: RegisterDTO) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isLoggedIn, setIsLoggedIn] = useState(isAuthenticated());

  const login = useCallback(async (data: LoginDTO) => {
    await authApi.login(data);
    setIsLoggedIn(true);
  }, []);

  const register = useCallback(async (data: RegisterDTO) => {
    await authApi.register(data);
    setIsLoggedIn(true);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Even if logout fails on backend, clear local state
      clearTokens();
    }
    setIsLoggedIn(false);
  }, []);

  return (
    <AuthContext.Provider value={{ isLoggedIn, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}


