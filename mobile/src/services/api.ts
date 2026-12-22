import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { TOKEN_KEY } from '../constants/storage';
import type {
  AuthResponse,
  GetConnectionRequestsResponse,
  GetConnectionsResponse,
  GetMatchesResponse,
  AvailabilityResponse,
  GetConversationResponse,
  GetConversationsResponse,
  GetProfileResponse,
  GetUserProfileResponse,
  MessageResponse,
  RegisterPayload,
  UpdateProfilePayload,
  UploadPhotoResponse,
} from '../types';

export type LocalPhoto = {
  uri: string;
  name: string;
  type: string;
};

const INVISIBLE_CHARS = /[\u200B-\u200D\uFEFF]/g;

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080/api';

export const API_ORIGIN = API_URL.replace(/\/api$/, '');

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

const SKIP_SANITIZE_KEYS = new Set(['password', 'confirmPassword', 'token', 'accessToken', 'refreshToken']);

const normalizeEmail = (email: string): string =>
  email.normalize('NFKC').replace(INVISIBLE_CHARS, '').trim().toLowerCase();

const removeControlCharacters = (value: string) =>
  Array.from(value)
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code > 0x1f && code !== 0x7f;
    })
    .join('');

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

const shouldSkipSanitizeValue = (value: unknown) =>
  (typeof FormData !== 'undefined' && value instanceof FormData)
  || (typeof File !== 'undefined' && value instanceof File)
  || (typeof Blob !== 'undefined' && value instanceof Blob);

const sanitizeString = (value: string, key?: string) => {
  const cleaned = removeControlCharacters(value);
  if (key === 'email') return normalizeEmail(cleaned);
  return cleaned.trim();
};

const sanitizeRequestData = (value: unknown, key?: string): unknown => {
  if (shouldSkipSanitizeValue(value)) return value;
  if (typeof value === 'string') return sanitizeString(value, key);
  if (Array.isArray(value)) return value.map((item) => sanitizeRequestData(item));
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([entryKey, item]) => [
        entryKey,
        SKIP_SANITIZE_KEYS.has(entryKey) ? item : sanitizeRequestData(item, entryKey),
      ]),
    );
  }
  return value;
};

api.interceptors.request.use(async (config) => {
  if (config.data !== undefined) {
    config.data = sanitizeRequestData(config.data);
  }
  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const authAPI = {
  login: async (email: string, password: string) => {
    const response = await api.post<AuthResponse>('/auth/login', { email, password });
    return response.data;
  },

  checkEmail: async (email: string) => {
    const response = await api.post<AvailabilityResponse>('/auth/check-email', { email });
    return response.data;
  },

  checkUsername: async (username: string) => {
    const response = await api.post<AvailabilityResponse>('/auth/check-username', { username });
    return response.data;
  },

  register: async (data: RegisterPayload) => {
    const response = await api.post<AuthResponse>('/auth/register', data);
    return response.data;
  },

  logout: async () => {
    const response = await api.post<MessageResponse>('/auth/logout');
    return response.data;
  },

  forgotPassword: async (email: string) => {
    const response = await api.post<MessageResponse>('/auth/forgot-password', { email });
    return response.data;
  },

  resetPassword: async (token: string, newPassword: string) => {
    const response = await api.post<MessageResponse>('/auth/reset-password', { token, newPassword });
    return response.data;
  },
};

export const profileAPI = {
  getProfile: async () => {
    const response = await api.get<GetProfileResponse>('/profile/me');
    return response.data;
  },

  getUserProfile: async (username: string) => {
    const response = await api.get<GetUserProfileResponse>(`/profile/${username}`);
    return response.data;
  },

  updateProfile: async (data: UpdateProfilePayload) => {
    const response = await api.put<GetProfileResponse>('/profile/me', data);
    return response.data;
  },

  uploadPhoto: async (photo: LocalPhoto) => {
    const formData = new FormData();
    // React Native's FormData takes { uri, name, type } for a file; the DOM types don't know that.
    formData.append('photo', { uri: photo.uri, name: photo.name, type: photo.type } as unknown as Blob);
    const response = await api.post<UploadPhotoResponse>('/profile/photo', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  deletePhoto: async () => {
    const response = await api.delete<MessageResponse>('/profile/photo');
    return response.data;
  },
};

export const matchingAPI = {
  getMatches: async () => {
    const response = await api.get<GetMatchesResponse>('/matching');
    return response.data;
  },

  sendMeetRequest: async (receiverId: string) => {
    const response = await api.post<MessageResponse>('/matching/meet', { receiverId });
    return response.data;
  },

  passUser: async (userId: string) => {
    const response = await api.post<MessageResponse>('/matching/pass', { userId });
    return response.data;
  },
};

export const connectionsAPI = {
  getConnections: async () => {
    const response = await api.get<GetConnectionsResponse>('/connections');
    return response.data;
  },

  getConnectionRequests: async () => {
    const response = await api.get<GetConnectionRequestsResponse>('/connections/requests');
    return response.data;
  },

  acceptRequest: async (requestId: string) => {
    const response = await api.post<MessageResponse>(`/connections/requests/${requestId}/accept`);
    return response.data;
  },

  ignoreRequest: async (requestId: string) => {
    const response = await api.post<MessageResponse>(`/connections/requests/${requestId}/ignore`);
    return response.data;
  },

  removeConnection: async (otherUserId: string) => {
    const response = await api.delete<MessageResponse>(`/connections/${otherUserId}`);
    return response.data;
  },
};

export const chatAPI = {
  getConversations: async () => {
    const response = await api.get<GetConversationsResponse>('/chat/conversations');
    return response.data;
  },

  /** With no cursor, the newest page; with the previous page's `nextCursor`, the page before it. */
  getConversation: async (userId: string, cursor: string | null) => {
    const response = await api.get<GetConversationResponse>(`/chat/conversations/${userId}`, {
      params: cursor ? { cursor } : {},
    });
    return response.data;
  },

  /** Marks the messages `senderId` sent this user as read (clears that conversation's unread count). */
  markAsRead: async (senderId: string) => {
    const response = await api.post<MessageResponse>('/chat/messages/read', { senderId });
    return response.data;
  },
};

export const blockAPI = {
  blockUser: async (userId: string) => {
    const response = await api.post<MessageResponse>('/block/block', { userId });
    return response.data;
  },

  reportUser: async (userId: string, reason: string, details?: string) => {
    const response = await api.post<MessageResponse>('/block/report', { userId, reason, details });
    return response.data;
  },
};

export const getPhotoUrl = (photoPath: string) => {
  if (photoPath.startsWith('http')) return photoPath;
  return `${API_ORIGIN}${photoPath}`;
};

export default api;
