import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import * as SecureStore from 'expo-secure-store';
import { TOKEN_KEY, USER_KEY } from '../constants/storage';
import { authAPI, settingsAPI } from '../services/api';
import { setSessionEndedHandler, type SessionEndReason } from '../services/sessionEvents';
import type { RegisterPayload, User } from '../types';
import { getErrorMessage } from '../utils/error';
import { ACCOUNT_DEACTIVATED_MESSAGE, AuthContext } from './auth-context';

type AuthProviderProps = {
  children: ReactNode;
};

const safeParse = <T,>(json: string | null): T | null => {
  if (!json) return null;
  try {
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
};

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const [user, setUserState] = useState<User | null>(null);
  const [token, setTokenState] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [deactivatedEmail, setDeactivatedEmail] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  // Read by callbacks that run outside a render (the session-ended handler, and
  // reactivateAccount right after login, before login's state update has landed).
  const userRef = useRef<User | null>(null);
  const tokenRef = useRef<string | null>(null);
  // True between deactivating on this device and the next sign-in. Requests still in flight
  // then fail as "deactivated"; that's expected and mustn't open the reactivate screen.
  const deactivatedHereRef = useRef(false);

  const setUser = (next: User | null) => {
    userRef.current = next;
    setUserState(next);
  };

  const setToken = (next: string | null) => {
    tokenRef.current = next;
    setTokenState(next);
  };

  useEffect(() => {
    const hydrate = async () => {
      try {
        const storedToken = await SecureStore.getItemAsync(TOKEN_KEY);
        const storedUser = safeParse<User>(await SecureStore.getItemAsync(USER_KEY));
        if (storedToken && storedUser) {
          setToken(storedToken);
          setUser(storedUser);
        }
      } catch (error: unknown) {
        console.error('Failed to read stored session:', getErrorMessage(error));
      } finally {
        setIsLoading(false);
      }
    };

    void hydrate();
  }, []);

  const clearSession = useCallback(async () => {
    setUser(null);
    setToken(null);
    try {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      await SecureStore.deleteItemAsync(USER_KEY);
    } catch (error: unknown) {
      console.error('Failed to clear stored session:', getErrorMessage(error));
    }
  }, []);

  // The API rejected this device's session: sign out. When the account was deactivated
  // (possibly on another device), the navigator then shows the reactivate screen, which asks
  // for the password again; otherwise the login screen.
  useEffect(() => {
    const handleSessionEnded = (reason: SessionEndReason) => {
      if (!tokenRef.current) return;
      if (reason === 'deactivated' && !deactivatedHereRef.current) {
        setDeactivatedEmail(userRef.current?.email ?? null);
      }
      void clearSession();
    };
    setSessionEndedHandler(handleSessionEnded);
    return () => setSessionEndedHandler(null);
  }, [clearSession]);

  const persistSession = async (nextToken: string, nextUser: User) => {
    await SecureStore.setItemAsync(TOKEN_KEY, nextToken);
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  };

  const startSession = async (nextToken: string, nextUser: User) => {
    deactivatedHereRef.current = false;
    setDeactivatedEmail(null);
    setAuthNotice(null);
    await persistSession(nextToken, nextUser);
  };

  const login = async (email: string, password: string) => {
    try {
      const response = await authAPI.login(email, password);
      if (!response.success || !response.token || !response.user) {
        throw new Error(response.message ?? 'Login failed');
      }
      await startSession(response.token, response.user);
      return response.user;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'Login failed'));
    }
  };

  const register = async (data: RegisterPayload) => {
    try {
      const response = await authAPI.register(data);
      if (!response.success || !response.token || !response.user) {
        throw new Error(response.message ?? 'Registration failed');
      }
      await startSession(response.token, response.user);
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'Registration failed'));
    }
  };

  const logout = async () => {
    try {
      await authAPI.logout();
    } catch (error: unknown) {
      console.error('Logout API call failed:', getErrorMessage(error));
    } finally {
      await clearSession();
    }
  };

  const updateUser = async (changes: Partial<User>) => {
    const current = userRef.current;
    if (!current) return;
    const nextUser = { ...current, ...changes };
    setUser(nextUser);
    try {
      await SecureStore.setItemAsync(USER_KEY, JSON.stringify(nextUser));
    } catch (error: unknown) {
      console.error('Failed to store the updated user:', getErrorMessage(error));
    }
  };

  const reactivateAccount = async () => {
    const response = await settingsAPI.reactivateAccount();
    setDeactivatedEmail(null);
    await updateUser({ accountStatus: response.accountStatus });
  };

  const dismissDeactivated = () => {
    setDeactivatedEmail(null);
  };

  const endSessionAfterDeactivation = async () => {
    deactivatedHereRef.current = true;
    setAuthNotice(ACCOUNT_DEACTIVATED_MESSAGE);
    // The server already revoked this device's token; logout only tidies up locally.
    await logout();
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
        updateUser,
        reactivateAccount,
        deactivatedEmail,
        dismissDeactivated,
        endSessionAfterDeactivation,
        authNotice,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
