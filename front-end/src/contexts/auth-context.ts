import { createContext } from 'react';
import type { RegisterPayload, User } from '../types';

export interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (data: RegisterPayload) => Promise<string>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  syncProfile: (
    changes: Partial<Pick<User, 'firstName' | 'lastName' | 'profileComplete' | 'photo'>>,
    signupToken?: string,
  ) => void;
  reactivateAccount: () => Promise<void>;
  /** Set when this device's session ended because the account was deactivated. */
  deactivatedEmail: string | null;
  dismissDeactivated: () => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
