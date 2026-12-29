import type { ChatMessage, ChatScrollAnchor, GetConversationResponse } from '../../types';

export function visibleAnchor(list: HTMLElement): ChatScrollAnchor | undefined {
  // The follow-new-messages threshold is wider than the actual bottom.
  if (list.scrollHeight - list.scrollTop - list.clientHeight <= 1) return;
  const viewport = list.getBoundingClientRect();
  for (const row of list.querySelectorAll<HTMLElement>('[data-message-id]')) {
    const messageId = row.dataset.messageId;
    // Optimistic messages have temporary IDs that cannot be found after navigation.
    if (!messageId || !/^[a-f0-9]{24}$/.test(messageId)) continue;
    const rect = row.getBoundingClientRect();
    if (rect.bottom > viewport.top && rect.top < viewport.bottom) {
      return { messageId, offset: rect.top - viewport.top };
    }
  }
}

/** Collect only the gap between the latest page and the previously visible message. */
export async function loadHistoryToAnchor(
  firstCursor: string,
  anchorId: string,
  getPage: (cursor: string) => Promise<GetConversationResponse>,
  isActive: () => boolean,
) {
  const pages: ChatMessage[][] = [];
  let cursor: string | null = firstCursor;
  // The exclusive cursor is the oldest ObjectId. Once it reaches or passes the
  // anchor, another page cannot contain it, even if messages arrived while away.
  while (cursor && cursor > anchorId && isActive()) {
    try {
      const page: GetConversationResponse = await getPage(cursor);
      if (!isActive()) return;
      const oldest = page.messages[0]?._id;
      if (!page.success || !oldest || oldest >= cursor) break;
      pages.push(page.messages);
      cursor = page.nextCursor ?? null;
      if (cursor !== oldest) break;
    } catch {
      // Keep the last good cursor so manual pagination can retry the failed page.
      break;
    }
  }
  return { messages: pages.reverse().flat(), nextCursor: cursor };
}
