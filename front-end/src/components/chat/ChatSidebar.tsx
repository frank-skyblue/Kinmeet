import React from "react";
import { useNavigate } from "react-router-dom";
import { getPhotoUrl } from "../../services/api";
import { useChatInbox } from "../../contexts/chatInboxContext";
import type { ChatMessage } from "../../types";
import { describeMessagePreview } from "../../utils/chatMedia";
import useTheme from "../../contexts/useTheme";
import CountryFlag from "../common/CountryFlag";

const CHAT_BUBBLE_ICON =
  "M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z";

interface ChatSidebarProps {
  activeUserId?: string;
}

const formatPreview = (msg: ChatMessage | null) => describeMessagePreview(msg);

const formatSidebarTime = (dateString: string | undefined) => {
  if (!dateString) return "";
  const date = new Date(dateString);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));

  if (days === 0) {
    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
  }
  if (days === 1) return "Yesterday";
  if (days < 7) return date.toLocaleDateString("en-US", { weekday: "short" });
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

const ChatSidebar: React.FC<ChatSidebarProps> = ({ activeUserId }) => {
  const { conversations, isLoadingInbox, inboxError } = useChatInbox();
  const navigate = useNavigate();
	const {isDark} = useTheme();

  const handleSelectConversation = (peerId: string) => {
    navigate(`/chat/${peerId}`);
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface md:border-0 md:bg-canvas">
      <div className="shrink-0 border-b border-border bg-surface px-4 py-3 shadow-kin-soft md:rounded-none">
        <h1 className="font-montserrat text-lg font-bold text-foreground">
          Messages
        </h1>
        <p className="font-inter text-xs text-muted">Your kins</p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto bg-surface md:bg-transparent">
        {inboxError && (
          <div className="m-3 rounded-kin border border-kin-coral-200 bg-kin-coral-50 px-3 py-2 font-inter text-sm text-kin-coral-700">
            {inboxError}
          </div>
        )}

        {isLoadingInbox && conversations.length === 0 && !inboxError && (
          <div className="flex flex-col items-center justify-center py-16">
            <div className="mb-3 h-12 w-12 animate-spin rounded-full border-b-2 border-kin-coral" />
            <p className="font-inter text-sm text-foreground">Loading inbox…</p>
          </div>
        )}

        {!isLoadingInbox && conversations.length === 0 && !inboxError && (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <svg
              className="mb-3 h-12 w-12 text-muted"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d={CHAT_BUBBLE_ICON}
              />
            </svg>
            <p className="font-inter text-foreground">No conversations yet</p>
            <p className="mt-1 text-sm text-muted font-inter">
              Connect with people from Discover to chat.
            </p>
          </div>
        )}

        <ul className="divide-y divide-border" role="list">
          {conversations.map((row) => {
            if (!row.user) return null;
            const peerId = row.user._id;
            const isActive = activeUserId === peerId;
            const unread = row.unreadCount > 0;
            const homeCountry = row.user.homeCountry?.trim();
            const home = row.user.unavailable || homeCountry === "N/A" ? undefined : homeCountry || undefined;
            const homeId = `chat-home-${peerId}`;

            return (
              <li key={peerId}>
                <button
                  type="button"
                  onClick={() => handleSelectConversation(peerId)}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface-hover cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    isActive ? (isDark() ? 'bg-kin-coral-900' : 'bg-kin-coral-50') : ""
                  }`}
                  aria-current={isActive ? "true" : undefined}
                  aria-describedby={home ? homeId : undefined}
                  aria-label={`Open chat with ${row.user.firstName} ${row.user.lastName}${
                    unread ? ", unread messages" : ""
                  }`}
                >
                  {row.user.photo ? (
                    <img
                      src={getPhotoUrl(row.user.photo)}
                      alt=""
                      className="h-12 w-12 shrink-0 rounded-full object-cover shadow-kin-soft"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-kin-coral to-kin-teal text-lg font-bold text-white font-montserrat shadow-kin-soft">
                      {row.user.firstName.charAt(0)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1">
                        <span
                          className={`truncate font-inter text-foreground ${unread ? "font-bold" : "font-medium"}`}
                        >
                          {row.user.firstName} {row.user.lastName}
                        </span>
                        <CountryFlag country={home} className="text-sm" />
                        {home && <span id={homeId} hidden>Home country: {home}</span>}
                      </span>
                      {row.lastMessage?.createdAt && (
                        <span className="shrink-0 text-xs text-muted font-inter">
                          {formatSidebarTime(row.lastMessage.createdAt)}
                        </span>
                      )}
                    </div>
                    <p
                      className={`mt-0.5 truncate text-sm font-inter text-muted ${unread ? "font-semibold text-foreground" : ""}`}
                    >
                      {formatPreview(row.lastMessage)}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};

export default ChatSidebar;
