import { createContext } from 'react';
import type { RegisterPayload, User } from '../types';

export const ACCOUNT_DEACTIVATED_MESSAGE =
  "Your account has been deactivated. Sign in whenever you're ready to reactivate it.";

export interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (data: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (changes: Partial<User>) => Promise<void>;
  reactivateAccount: () => Promise<void>;
  deactivatedEmail: string | null;
  dismissDeactivated: () => void;
  endSessionAfterDeactivation: () => Promise<void>;
  authNotice: string | null;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
