import React, { useCallback, useEffect, useLayoutEffect, useState, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { chatAPI, profileAPI, getPhotoUrl } from '../../services/api';
import { useAuth } from '../../contexts/useAuth';
import { useSocket } from '../../contexts/useSocket';
import { useChatInbox } from '../../contexts/chatInboxContext';
import { CHAT_SOCKET_EVENTS } from '../../constants/chatSocketEvents';
import type {
  ChatAttachmentReceipt,
  ChatMarkReadPayload,
  ChatMediaKind,
  ChatMessage,
  ChatMessagesReadPayload,
  ChatScrollAnchor,
  ChatSendMessageAck,
  ChatSendMessagePayload,
  ChatTypingPayload,
  ChatUserTypingPayload,
  GetConversationResponse,
  UserProfile,
} from '../../types';
import { primaryActionClass } from '../../constants/ui';
import {
  formatMessageTime,
  groupMessagesByDate,
} from '../../utils/chatMessageDates';
import { CHAT_IMAGE_MAX_BYTES, computeWaveform, prepareImage } from '../../utils/chatMedia';
import { uploadChatMedia } from '../../services/chatMedia';
import { getErrorMessage } from '../../utils/error';
import CountryFlag from '../common/CountryFlag';
import { PinIcon } from '../profile/profilePageIcons';
import { loadHistoryToAnchor, visibleAnchor } from './chatHistory';
import ChatComposer, { type StagedImage } from './ChatComposer';
import { ImageAttachment, VoiceAttachment } from './ChatMessageMedia';
import type { VoiceRecording } from './useVoiceRecorder';

const SEND_ACK_TIMEOUT_MS = 15_000;
/** Load earlier messages once the reader scrolls this close to the top. */
const LOAD_OLDER_THRESHOLD_PX = 120;
/** Within this distance of the bottom, the reader is following the latest messages. */
const NEAR_BOTTOM_PX = 150;

/** A media message waiting to be uploaded and sent; kept so a failed send can be retried. */
interface PendingMedia {
  kind: ChatMediaKind;
  blob: Blob;
  fileName: string;
  previewUrl: string;
  caption?: string;
  details: Omit<ChatAttachmentReceipt, 'id' | 'version' | 'signature'>;
}

const extensionForAudio = (mimeType: string) => {
  if (mimeType.includes('mp4')) return 'm4a';
  if (mimeType.includes('ogg')) return 'ogg';
  return 'webm';
};

const locationPart = (value?: string) => {
  const part = value?.trim();
  return part && part !== 'N/A' ? part : undefined;
};

interface ChatThreadProps {
  userId: string;
}

const ChatThread: React.FC<ChatThreadProps> = ({ userId }) => {
  const { user } = useAuth();
  const { socket, isConnected } = useSocket();
  const { conversations, refetchInbox, profileReturnRef } = useChatInbox();
  const { key: locationKey } = useLocation();
  const navigate = useNavigate();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [otherUser, setOtherUser] = useState<
    Pick<UserProfile, '_id' | 'firstName' | 'lastName' | 'photo' | 'homeCountry' | 'currentProvince' | 'currentCountry'> | null
  >(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [error, setError] = useState('');
  // Cursor for the page before the oldest loaded message; null once the start is loaded.
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(false);
  const startedRef = useRef(false);
  const returnAnchorRef = useRef<ChatScrollAnchor | undefined>(undefined);
  // This thread is keyed by account and peer. Cancelling a scroll does not cancel its requests.
  const pendingPagesRef = useRef(new Map<string, Promise<GetConversationResponse>>());
  const restoredTopRef = useRef<number | null>(null);
  const loadingOlderRef = useRef(false);
  const scrollRestoreRef = useRef<{ height: number; top: number } | null>(null);
  const lastMessageIdRef = useRef<string | undefined>(undefined);
  const isNearBottomRef = useRef(true);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingMediaRef = useRef(new Map<string, PendingMedia>());
  const [stagedImage, setStagedImage] = useState<(StagedImage & { file: File }) | null>(null);

  const stageImage = (file: File) => {
    setStagedImage({ file, name: file.name, previewUrl: URL.createObjectURL(file) });
  };

  // Each preview belongs to the render that displays it, not to the saved File.
  useEffect(() => {
    if (stagedImage) return () => URL.revokeObjectURL(stagedImage.previewUrl);
  }, [stagedImage]);

  const messageDateGroups = groupMessagesByDate(messages);
  const inboxPeer = conversations.find((conversation) => conversation.user?._id === userId)?.user;
  // History is readable even for deactivated peers. Only active peers have a profile.
  const peerAvailability = inboxPeer?.unavailable
    ? 'unavailable'
    : inboxPeer || otherUser?._id === userId ? 'available' : 'unknown';

  // Free the local preview copies of any unsent media when leaving the conversation.
  useEffect(() => {
    const pendingMedia = pendingMediaRef.current;
    return () => {
      pendingMedia.forEach((pending) => URL.revokeObjectURL(pending.previewUrl));
      pendingMedia.clear();
    };
  }, [userId]);

  useEffect(() => {
    mountedRef.current = true;
    // Chat keys this thread by account and peer. StrictMode may replay the mount effect.
    if (!startedRef.current) {
      startedRef.current = true;
      const saved = profileReturnRef.current;
      profileReturnRef.current = null;
      if (saved && saved.accountId === user?.id && saved.peerId === userId && saved.locationKey === locationKey) {
        setNewMessage(saved.draft);
        if (saved.stagedFile) stageImage(saved.stagedFile);
        returnAnchorRef.current = saved.anchor;
      }
      void loadConversation();
      void loadUserProfile();
    }
    return () => { mountedRef.current = false; };
  }, [userId, user?.id, locationKey, profileReturnRef]);

  useEffect(() => {
    if (!socket || !userId) return;

    const handleNewMessage = (message: ChatMessage) => {
      if (message.sender._id === userId || message.receiver._id === userId) {
        setMessages((prev) => {
          const exists = prev.some((m) => m._id === message._id);
          if (exists) return prev;
          return [...prev, message];
        });
      }
    };

    const handleUserTyping = (data: ChatUserTypingPayload) => {
      if (data.userId === userId) {
        setIsTyping(data.isTyping);
      }
    };

    const handleMessagesRead = (data: ChatMessagesReadPayload) => {
      if (data.readBy === userId) {
        setMessages((prev) =>
          prev.map((msg) => (msg.receiver._id === userId ? { ...msg, read: true } : msg)),
        );
      }
    };

    socket.on(CHAT_SOCKET_EVENTS.NEW_MESSAGE, handleNewMessage);
    socket.on(CHAT_SOCKET_EVENTS.USER_TYPING, handleUserTyping);
    socket.on(CHAT_SOCKET_EVENTS.MESSAGES_READ, handleMessagesRead);

    if (socket.connected) {
      const markReadPayload: ChatMarkReadPayload = { senderId: userId };
      socket.emit(CHAT_SOCKET_EVENTS.MARK_READ, markReadPayload);
    }

    return () => {
      socket.off(CHAT_SOCKET_EVENTS.NEW_MESSAGE, handleNewMessage);
      socket.off(CHAT_SOCKET_EVENTS.USER_TYPING, handleUserTyping);
      socket.off(CHAT_SOCKET_EVENTS.MESSAGES_READ, handleMessagesRead);
    };
  }, [socket, userId]);

  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const lastMessage = messages[messages.length - 1];
    const anchor = returnAnchorRef.current;
    if (anchor) {
      lastMessageIdRef.current = lastMessage?._id;
      if (pendingPagesRef.current.size > 0) return;

      returnAnchorRef.current = undefined;
      const row = container.querySelector(`[data-message-id="${anchor.messageId}"]`);
      if (row) {
        container.scrollTop += row.getBoundingClientRect().top - container.getBoundingClientRect().top - anchor.offset;
        restoredTopRef.current = container.scrollTop;
        isNearBottomRef.current = false;
      } else {
        scrollToBottom();
      }
      return;
    }

    const restore = scrollRestoreRef.current;
    if (restore) {
      scrollRestoreRef.current = null;
      container.scrollTop = container.scrollHeight - restore.height + restore.top;
      return;
    }

    if (lastMessage?._id !== lastMessageIdRef.current) {
      const isFirstLoad = lastMessageIdRef.current === undefined;
      lastMessageIdRef.current = lastMessage?._id;
      // Someone reading older messages stays where they are when a message arrives;
      // their own message always brings them down to it.
      if (isFirstLoad || isNearBottomRef.current || lastMessage?.sender._id === user?.id) {
        scrollToBottom();
      }
    }
  }, [messages, isLoading, user?.id]);

  const loadConversation = async () => {
    try {
      const response = await chatAPI.getConversation(userId, null);
      if (!mountedRef.current) return;
      setIsLoading(false);
      if (response.success) {
        // Keep socket messages that arrived while the latest page was loading.
        const loaded = new Set(response.messages.map((message) => message._id));
        setMessages((prev) => [...response.messages, ...prev.filter((message) => !loaded.has(message._id))]);
        setOlderCursor(response.nextCursor ?? null);

        const anchor = returnAnchorRef.current;
        const cursor = response.nextCursor;
        if (anchor && cursor && cursor === response.messages[0]?._id && cursor > anchor.messageId) {
          void restoreHistory(anchor, cursor);
        }
      }
      void refetchInbox();
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setError('Failed to load conversation');
      console.error(err);
      setIsLoading(false);
    }
  };

  const prependHistory = (older: ChatMessage[], nextCursor: string | null) => {
    setMessages((prev) => {
      const shown = new Set(prev.map((message) => message._id));
      return [...older.filter((message) => !shown.has(message._id)), ...prev];
    });
    setOlderCursor(nextCursor);
  };

  const getHistoryPage = (cursor: string) => {
    const pending = pendingPagesRef.current;
    const existing = pending.get(cursor);
    if (existing) return existing;

    const request = chatAPI.getConversation(userId, cursor).finally(() => {
      pending.delete(cursor);
    });
    pending.set(cursor, request);
    return request;
  };

  const restoreHistory = async (anchor: ChatScrollAnchor, cursor: string) => {
    const isActive = () => mountedRef.current && returnAnchorRef.current === anchor;
    const history = await loadHistoryToAnchor(cursor, anchor.messageId, getHistoryPage, isActive);
    if (!history || !isActive()) return;
    // Leave the anchor for the layout effect, once all the rows are rendered.
    prependHistory(history.messages, history.nextCursor);
  };

  const cancelRestoration = () => {
    returnAnchorRef.current = undefined;
  };

  const loadOlderMessages = async () => {
    if (!olderCursor || loadingOlderRef.current) return;
    cancelRestoration();
    loadingOlderRef.current = true;
    setIsLoadingOlder(true);
    try {
      const response = await getHistoryPage(olderCursor);
      if (!mountedRef.current || !response.success) return;

      const container = scrollContainerRef.current;
      if (container) {
        scrollRestoreRef.current = { height: container.scrollHeight, top: container.scrollTop };
      }
      prependHistory(response.messages, response.nextCursor ?? null);
    } catch (err: unknown) {
      setError('Failed to load earlier messages');
      console.error(err);
    } finally {
      loadingOlderRef.current = false;
      setIsLoadingOlder(false);
    }
  };

  const handleMessagesScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const list = event.currentTarget;
    isNearBottomRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < NEAR_BOTTOM_PX;
    // Restoring a row near the top is not a request to load another page.
    const restored = list.scrollTop === restoredTopRef.current;
    restoredTopRef.current = null;
    if (restored) return;
    if (list.scrollTop < LOAD_OLDER_THRESHOLD_PX && olderCursor) {
      void loadOlderMessages();
    } else {
      cancelRestoration();
    }
  };

  const loadUserProfile = async () => {
    try {
      const response = await profileAPI.getUserProfile(userId);
      if (response.success) {
        setOtherUser(response.user);
      }
    } catch (err: unknown) {
      console.error('Failed to load user profile:', err);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'instant' });
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();

    if (peerAvailability !== 'available') return;

    if (stagedImage && userId && socket) {
      cancelRestoration();
      const caption = newMessage.trim();
      const { file } = stagedImage;
      setStagedImage(null);
      setNewMessage('');
      const typingStop: ChatTypingPayload = { receiverId: userId };
      socket.emit(CHAT_SOCKET_EVENTS.TYPING_STOP, typingStop);
      await sendImage(file, caption);
      return;
    }

    if (!newMessage.trim() || !userId || !user || !socket) return;

    cancelRestoration();
    const messageContent = newMessage.trim();
    const tempId = `temp-${Date.now()}`;

    const optimisticMessage: ChatMessage = {
      _id: tempId,
      sender: {
        _id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
      },
      receiver: {
        _id: userId,
        firstName: otherUser?.firstName || '',
        lastName: otherUser?.lastName || '',
      },
      content: messageContent,
      read: false,
      createdAt: new Date().toISOString(),
    };

    setMessages((prevMessages) => [...prevMessages, optimisticMessage]);
    setNewMessage('');
    setIsSending(true);

    const typingStopPayload: ChatTypingPayload = { receiverId: userId };
    socket.emit(CHAT_SOCKET_EVENTS.TYPING_STOP, typingStopPayload);

    try {
      const sendPayload: ChatSendMessagePayload = { receiverId: userId, content: messageContent };
      socket.emit(
        CHAT_SOCKET_EVENTS.SEND_MESSAGE,
        sendPayload,
        (response: ChatSendMessageAck) => {
          if (response.success) {
            setMessages((prevMessages) =>
              prevMessages.map((msg) => (msg._id === tempId ? response.message : msg)),
            );
            void refetchInbox();
          } else {
            setMessages((prevMessages) => prevMessages.filter((msg) => msg._id !== tempId));
            setError(response.message);
            setNewMessage(messageContent);
          }
          setIsSending(false);
        },
      );
    } catch {
      setMessages((prevMessages) => prevMessages.filter((msg) => msg._id !== tempId));
      setError('Failed to send message');
      setNewMessage(messageContent);
      setIsSending(false);
    }
  };

  const updateMessage = useCallback((messageId: string, update: (message: ChatMessage) => ChatMessage) => {
    setMessages((prev) => prev.map((msg) => (msg._id === messageId ? update(msg) : msg)));
  }, []);

  const emitSendMessage = (payload: ChatSendMessagePayload) =>
    new Promise<ChatSendMessageAck>((resolve) => {
      if (!socket) {
        resolve({ success: false, message: 'Not connected' });
        return;
      }
      socket.timeout(SEND_ACK_TIMEOUT_MS).emit(
        CHAT_SOCKET_EVENTS.SEND_MESSAGE,
        payload,
        (err: Error | null, ack: ChatSendMessageAck) => {
          resolve(err ? { success: false, message: 'No response from the server' } : ack);
        },
      );
    });

  /** Uploads straight to Cloudinary, then sends the message with Cloudinary's receipt. */
  const sendPendingMedia = async (tempId: string) => {
    if (peerAvailability !== 'available') return;
    const pending = pendingMediaRef.current.get(tempId);
    if (!pending) return;

    updateMessage(tempId, (msg) => ({ ...msg, upload: { status: 'uploading', progress: 0 } }));
    try {
      const receipt = await uploadChatMedia(userId, pending.kind, pending.blob, pending.fileName, (progress) =>
        updateMessage(tempId, (msg) => ({ ...msg, upload: { status: 'uploading', progress } })),
      );
      // The temp id doubles as clientMessageId, so a retry after a lost acknowledgement
      // returns the original message instead of sending it twice.
      const ack = await emitSendMessage({
        receiverId: userId,
        clientMessageId: tempId,
        content: pending.caption || undefined,
        attachment: { ...receipt, ...pending.details },
      });
      if (!ack.success) throw new Error(ack.message);

      URL.revokeObjectURL(pending.previewUrl);
      pendingMediaRef.current.delete(tempId);
      setMessages((prev) => prev.map((msg) => (msg._id === tempId ? ack.message : msg)));
      void refetchInbox();
    } catch (err: unknown) {
      updateMessage(tempId, (msg) => ({
        ...msg,
        upload: { status: 'failed', progress: 0, error: getErrorMessage(err, 'Failed to send') },
      }));
    }
  };

  const discardPendingMedia = (tempId: string) => {
    const pending = pendingMediaRef.current.get(tempId);
    if (pending) URL.revokeObjectURL(pending.previewUrl);
    pendingMediaRef.current.delete(tempId);
    setMessages((prev) => prev.filter((msg) => msg._id !== tempId));
  };

  const queueMedia = (pending: PendingMedia, attachment: ChatMessage['attachment']) => {
    if (!user) return;
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    pendingMediaRef.current.set(tempId, pending);
    setMessages((prev) => [
      ...prev,
      {
        _id: tempId,
        sender: { _id: user.id, firstName: user.firstName, lastName: user.lastName },
        receiver: { _id: userId, firstName: otherUser?.firstName || '', lastName: otherUser?.lastName || '' },
        type: pending.kind,
        content: pending.caption || undefined,
        attachment,
        read: false,
        createdAt: new Date().toISOString(),
        upload: { status: 'uploading', progress: 0 },
      },
    ]);
    void sendPendingMedia(tempId);
  };

  /** Checks the chosen file and stages it; it's only sent when the user presses Send. */
  const handlePickImage = (file: File) => {
    if (peerAvailability !== 'available') return;
    setError('');
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file');
      return;
    }
    if (file.size > CHAT_IMAGE_MAX_BYTES) {
      setError('Photos must be under 5 MB');
      return;
    }
    stageImage(file);
  };

  const sendImage = async (file: File, caption: string) => {
    const image = await prepareImage(file);
    const previewUrl = URL.createObjectURL(image.blob);
    const isJpeg = image.blob.type === 'image/jpeg';
    queueMedia(
      {
        kind: 'image',
        blob: image.blob,
        fileName: isJpeg ? 'photo.jpg' : file.name,
        previewUrl,
        caption,
        details: { width: image.width, height: image.height, thumbnail: image.thumbnail },
      },
      {
        urls: { display: previewUrl, full: previewUrl },
        width: image.width,
        height: image.height,
        thumbnail: image.thumbnail,
      },
    );
  };

  const handleVoiceRecorded = async (recording: VoiceRecording) => {
    if (peerAvailability !== 'available') return;
    cancelRestoration();
    setError('');
    const waveform = await computeWaveform(recording.blob);
    const previewUrl = URL.createObjectURL(recording.blob);
    const durationMs = Math.round(recording.durationMs);
    queueMedia(
      {
        kind: 'voice',
        blob: recording.blob,
        fileName: `voice.${extensionForAudio(recording.mimeType)}`,
        previewUrl,
        details: { durationMs, waveform },
      },
      { urls: { audio: previewUrl }, durationMs, waveform },
    );
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setNewMessage(e.target.value);

    if (!socket || !userId) return;

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    const typingPayload: ChatTypingPayload = { receiverId: userId };

    if (e.target.value.trim()) {
      socket.emit(CHAT_SOCKET_EVENTS.TYPING_START, typingPayload);

      typingTimeoutRef.current = setTimeout(() => {
        socket.emit(CHAT_SOCKET_EVENTS.TYPING_STOP, typingPayload);
      }, 2000);
    } else {
      socket.emit(CHAT_SOCKET_EVENTS.TYPING_STOP, typingPayload);
    }
  };

  const handleMessageClick = (messageId: string) => {
    setSelectedMessageId((current) => (current === messageId ? null : messageId));
  };

  const handleMessageKeyDown = (event: React.KeyboardEvent, messageId: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleMessageClick(messageId);
    }
  };

  const handleBackToInbox = () => {
    navigate('/chat');
  };

  const handleOpenProfile = (event: React.MouseEvent<HTMLAnchorElement>) => {
    const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (!user || event.defaultPrevented || event.button !== 0 || modified) return;
    const list = scrollContainerRef.current;
    profileReturnRef.current = {
      accountId: user.id,
      peerId: userId,
      locationKey,
      draft: newMessage,
      stagedFile: stagedImage?.file,
      anchor: returnAnchorRef.current ?? (list ? visibleAnchor(list) : undefined),
    };
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] flex-1 items-center justify-center bg-canvas">
        <div className="text-center">
          <div className="mx-auto mb-4 h-16 w-16 animate-spin rounded-full border-b-2 border-kin-coral" />
          <p className="font-inter text-foreground">Loading conversation...</p>
        </div>
      </div>
    );
  }

  const fullName = [otherUser?.firstName, otherUser?.lastName].filter(Boolean).join(' ');
  const home = locationPart(otherUser?.homeCountry);
  const country = locationPart(otherUser?.currentCountry);
  const place = [locationPart(otherUser?.currentProvince), country].filter(Boolean).join(', ');
  const description = [home && 'chat-peer-home', place && 'chat-peer-place'].filter(Boolean).join(' ');

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-canvas">
      <div className="shrink-0 border-b border-border bg-surface px-4 py-4 shadow-kin-soft md:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3 md:gap-4">
            <button
              type="button"
              onClick={handleBackToInbox}
              className="shrink-0 text-foreground transition hover:text-kin-coral md:hidden"
              aria-label="Back to inbox"
            >
              <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>

            {peerAvailability === 'unavailable' ? (
              <div className="flex min-w-0 items-center gap-3 md:gap-4">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-kin-stone-300 shadow-kin-soft md:h-12 md:w-12"
                  aria-hidden
                >
                  <svg className="h-6 w-6 text-white" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 12a5 5 0 100-10 5 5 0 000 10zm0 2c-4.42 0-8 2.24-8 5v1h16v-1c0-2.76-3.58-5-8-5z" />
                  </svg>
                </div>
                <h2 className="truncate font-montserrat text-base font-bold text-kin-stone-500 md:text-lg">
                  Unavailable
                </h2>
              </div>
            ) : otherUser && (
              <Link
                to={`/profile/${userId}`}
                onClick={handleOpenProfile}
                className="flex min-w-0 items-center gap-3 rounded-kin-sm outline-none transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:gap-4"
                aria-label={`View ${fullName}'s profile`}
                aria-describedby={description || undefined}
              >
                {otherUser.photo ? (
                  <img
                    src={getPhotoUrl(otherUser.photo)}
                    alt=""
                    className="h-10 w-10 shrink-0 rounded-full object-cover shadow-kin-soft md:h-12 md:w-12"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-kin-coral to-kin-teal text-lg font-bold font-montserrat text-white shadow-kin-soft md:h-12 md:w-12 md:text-xl">
                    {otherUser.firstName.charAt(0)}
                  </div>
                )}

                <div className="min-w-0 text-left [overflow-wrap:anywhere]">
                  <h2 className="font-montserrat text-base font-bold text-foreground md:text-lg">
                    {fullName}
                    <CountryFlag country={home} className="ml-1 align-middle" />
                  </h2>
                  {home && <span id="chat-peer-home" hidden>Home country: {home}</span>}
                  {place && (
                    <p id="chat-peer-place" className="font-inter text-xs text-muted md:text-sm">
                      <PinIcon className="mr-1 inline-block h-3.5 w-3.5 align-middle" />
                      <span className="sr-only">Currently living in </span>
                      <span>{place}</span>
                      <CountryFlag country={country} className="ml-1 align-middle" />
                    </p>
                  )}
                </div>
              </Link>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {!isConnected && (
              <div className="flex items-center gap-2 font-inter text-sm text-kin-coral">
                <div className="h-2 w-2 animate-pulse rounded-full bg-primary" />
                Reconnecting...
              </div>
            )}
            {isConnected && (
              <div className="flex items-center gap-2 font-inter text-sm text-green-600">
                <div className="h-2 w-2 rounded-full bg-green-600" />
                Connected
              </div>
            )}
          </div>
        </div>
      </div>

      <div
        ref={scrollContainerRef}
        onScroll={handleMessagesScroll}
        data-testid="chat-messages-scroll"
        className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-6 md:py-6"
      >
        <div className="mx-auto max-w-3xl space-y-4">
          {/* Scrolling up loads these too; the button is for keyboards, and for short pages that can't scroll. */}
          {olderCursor && messages.length > 0 && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => void loadOlderMessages()}
                disabled={isLoadingOlder}
                className="cursor-pointer rounded-full bg-surface px-4 py-1.5 font-inter text-xs font-medium text-muted shadow-kin-soft transition hover:text-foreground disabled:cursor-default disabled:opacity-70"
              >
                {isLoadingOlder ? 'Loading earlier messages…' : 'Load earlier messages'}
              </button>
            </div>
          )}

          {messages.length === 0 ? (
            <div className="py-12 text-center md:py-16">
              <div className="mb-4 text-5xl md:text-6xl">💬</div>
              <h3 className="mb-2 font-montserrat text-lg font-bold text-foreground md:text-xl">
                Start the conversation
              </h3>
              <p className="font-inter text-muted">Send a message to begin chatting!</p>
            </div>
          ) : (
            messageDateGroups.map((group) => (
              <div key={group.dateKey} className="space-y-4">
                <div
                  className="sticky top-0 z-10 flex justify-center py-2"
                  data-testid="chat-date-separator"
                >
                  <span className="rounded-full bg-surface px-4 py-1 font-inter text-xs font-medium text-muted shadow-kin-soft">
                    {group.dateLabel}
                  </span>
                </div>

                {group.messages.map((message) => {
                  const isOwn = message.sender._id === user?.id;
                  const isSelected = selectedMessageId === message._id;

                  if (message.type === 'image' || message.type === 'voice') {
                    const Media = message.type === 'image' ? ImageAttachment : VoiceAttachment;
                    return (
                      <div
                        key={message._id}
                        data-message-id={message._id}
                        className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          data-testid="chat-message-bubble"
                          aria-label={`${message.type === 'image' ? 'Photo' : 'Voice message'} from ${message.sender.firstName}`}
                          className={`max-w-xs overflow-hidden rounded-kin-lg font-inter shadow-kin-soft lg:max-w-md ${
                            isOwn ? 'bg-primary text-primary-foreground' : 'bg-surface text-foreground'
                          }`}
                        >
                          <Media
                            attachment={message.attachment}
                            upload={message.upload}
                            isOwn={isOwn}
                            onRetry={() => void sendPendingMedia(message._id)}
                            onDiscard={() => discardPendingMedia(message._id)}
                          />
                          {message.content && (
                            <p className="wrap-break-word whitespace-pre-wrap px-4 py-2">{message.content}</p>
                          )}
                        </div>
                        <p className="mt-1 px-1 font-inter text-xs text-muted">
                          {formatMessageTime(message.createdAt)}
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={message._id}
                      data-message-id={message._id}
                      className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        data-testid="chat-message-bubble"
                        role="button"
                        tabIndex={0}
                        aria-label={`Message from ${message.sender.firstName}. Click to ${isSelected ? 'hide' : 'show'} sent time.`}
                        aria-pressed={isSelected}
                        onClick={() => handleMessageClick(message._id)}
                        onKeyDown={(event) => handleMessageKeyDown(event, message._id)}
                        className={`max-w-xs cursor-pointer rounded-kin-lg px-4 py-3 font-inter transition duration-200 hover:shadow-kin-medium lg:max-w-md ${
                          isOwn
                            ? `${primaryActionClass} shadow-kin-soft`
                            : 'bg-surface text-foreground shadow-kin-soft hover:bg-surface-muted'
                        }`}
                      >
                        <p className="wrap-break-word whitespace-pre-wrap">{message.content}</p>
                      </div>
                      {isSelected && (
                        <p
                          data-testid="chat-message-timestamp"
                          className={`mt-1 px-1 font-inter text-xs ${isOwn ? 'text-muted' : 'text-muted'}`}
                        >
                          {formatMessageTime(message.createdAt)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ))
          )}

          {isTyping && (
            <div className="flex justify-start">
              <div className="rounded-kin-lg bg-surface px-4 py-3 shadow-kin-soft">
                <div className="flex gap-1">
                  <div className="h-2 w-2 animate-bounce rounded-full bg-kin-teal" />
                  <div className="h-2 w-2 animate-bounce rounded-full bg-kin-teal delay-150" />
                  <div className="h-2 w-2 animate-bounce rounded-full bg-kin-teal delay-300" />
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      <div className="shrink-0 border-t border-border bg-surface px-4 py-4 shadow-kin-soft md:px-6">
        {/* Next to the message box, not in the message list, so it's visible however far
            the conversation is scrolled. */}
        {error && (
          <div
            role="alert"
            className="mx-auto mb-3 flex max-w-3xl items-start gap-3 rounded-kin border border-kin-coral-200 bg-kin-coral-50 px-4 py-3 font-inter text-sm text-kin-coral-700"
          >
            <p className="flex-1">{error}</p>
            <button
              type="button"
              onClick={() => setError('')}
              className="shrink-0 cursor-pointer text-lg leading-none hover:opacity-70"
              aria-label="Dismiss error"
            >
              &times;
            </button>
          </div>
        )}
        <ChatComposer
          value={newMessage}
          onChange={handleInputChange}
          onSubmit={handleSendMessage}
          onPickImage={handlePickImage}
          stagedImage={stagedImage}
          onRemoveStagedImage={() => setStagedImage(null)}
          onVoiceRecorded={(recording) => void handleVoiceRecorded(recording)}
          onError={setError}
          isSending={isSending}
          isConnected={isConnected}
          peerAvailability={peerAvailability}
        />
      </div>
    </div>
  );
};

export default ChatThread;
