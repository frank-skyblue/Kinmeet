import { createContext, useContext, type RefObject } from 'react';
import type { ChatConversationSummary, ChatProfileReturn } from '../types';

export interface ChatInboxContextValue {
  conversations: ChatConversationSummary[];
  unreadConversationCount: number;
  isLoadingInbox: boolean;
  inboxError: string;
  refetchInbox: () => Promise<void>;
  profileReturnRef: RefObject<ChatProfileReturn | null>;
}

export const ChatInboxContext = createContext<ChatInboxContextValue | undefined>(
  undefined,
);

export const useChatInbox = () => {
  const ctx = useContext(ChatInboxContext);
  if (ctx === undefined) {
    throw new Error('useChatInbox must be used within ChatInboxProvider');
  }
  return ctx;
};
