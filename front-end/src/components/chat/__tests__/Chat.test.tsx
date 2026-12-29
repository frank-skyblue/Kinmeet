import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { render } from '@testing-library/react';
import Chat from '../Chat';
import { CHAT_SOCKET_EVENTS } from '../../../constants/chatSocketEvents';
import { ChatInboxProvider } from '../../../contexts/ChatInboxProvider';
import type { ChatMessage, ChatSendMessagePayload, GetConversationsResponse, UserProfile } from '../../../types';
import { CHAT_THREAD_INBOUND_EVENTS } from './chatSocketTestConstants';

const today = new Date();
const yesterday = new Date(today);
yesterday.setDate(today.getDate() - 1);

const mockMessages: ChatMessage[] = [
  {
    _id: 'msg-1',
    sender: { _id: 'user-1', firstName: 'Test', lastName: 'User' },
    receiver: { _id: 'other-1', firstName: 'Marie', lastName: 'Dupont' },
    content: 'Hello Marie!',
    read: true,
    createdAt: yesterday.toISOString(),
  },
  {
    _id: 'msg-2',
    sender: { _id: 'other-1', firstName: 'Marie', lastName: 'Dupont' },
    receiver: { _id: 'user-1', firstName: 'Test', lastName: 'User' },
    content: 'Hi there!',
    read: false,
    createdAt: today.toISOString(),
  },
];

const mockUserProfile: Pick<
  UserProfile,
  '_id' | 'firstName' | 'lastName' | 'homeCountry' | 'currentProvince' | 'currentCountry'
> = {
  _id: 'other-1',
  firstName: 'Marie',
  lastName: 'Dupont',
  homeCountry: 'France',
  currentProvince: 'Ontario',
  currentCountry: 'Canada',
};

const mockInboxResponse: GetConversationsResponse = {
  success: true,
  conversations: [
    {
      user: {
        _id: 'other-1',
        firstName: 'Marie',
        lastName: 'Dupont',
        homeCountry: 'France',
        currentProvince: 'Ontario',
        currentCountry: 'Canada',
      },
      lastMessage: mockMessages[1],
      unreadCount: 0,
    },
  ],
  unreadConversationCount: 0,
};

vi.mock('../../../services/api', () => ({
  chatAPI: {
    getConversation: vi.fn(),
    getConversations: vi.fn(),
    markAsRead: vi.fn(),
  },
  profileAPI: {
    getUserProfile: vi.fn(),
  },
  getPhotoUrl: (p: string) => p,
}));

const mockSocket = {
  on: vi.fn(),
  off: vi.fn(),
  emit: vi.fn(),
  timeout: vi.fn(),
  connected: true,
};

vi.mock('../../../services/chatMedia', () => ({
  uploadChatMedia: vi.fn(),
}));

const mockAuth = { user: { id: 'user-1', firstName: 'Test', lastName: 'User' }, isLoading: false };
vi.mock('../../../contexts/useAuth', () => ({ useAuth: () => mockAuth }));

vi.mock('../../../contexts/useSocket', () => ({
  useSocket: () => ({
    socket: mockSocket,
    isConnected: true,
  }),
}));

import { chatAPI, profileAPI } from '../../../services/api';
import { uploadChatMedia } from '../../../services/chatMedia';
import { ThemeProvider } from '../../../contexts/ThemeProvider';

const ProfileStub = () => {
  const navigate = useNavigate();
  return (
    <>
      <button onClick={() => navigate(-1)}>Back</button>
      <Link to="/chat/other-1">New chat entry</Link>
    </>
  );
};

const renderChat = (strict = false) =>
  render(
    <ThemeProvider>
      <MemoryRouter initialEntries={['/chat/other-1']}>
        <ChatInboxProvider>
          <Routes>
            <Route path="/chat/:userId" element={<Chat />} />
            <Route path="/profile/:userId" element={<ProfileStub />} />
          </Routes>
        </ChatInboxProvider>
      </MemoryRouter>
    </ThemeProvider>,
    { reactStrictMode: strict },
  );

describe('Chat', () => {
  beforeEach(() => {
    mockAuth.user = { ...mockAuth.user, id: 'user-1' };
    vi.mocked(chatAPI.getConversation).mockReset().mockResolvedValue({
      success: true,
      messages: mockMessages,
    });
    vi.mocked(chatAPI.getConversations).mockResolvedValue(mockInboxResponse);
    vi.mocked(profileAPI.getUserProfile).mockResolvedValue({
      success: true,
      user: mockUserProfile,
    });
    mockSocket.on.mockClear();
    mockSocket.off.mockClear();
    mockSocket.emit.mockClear();
  });

  it('renders conversation messages', async () => {
    renderChat();
    await waitFor(() => {
      expect(screen.getByText('Hello Marie!')).toBeInTheDocument();
    });
    // "Hi there!" appears in the inbox sidebar preview and in the thread; allow multiple.
    expect(screen.getAllByText('Hi there!').length).toBeGreaterThanOrEqual(1);
  });

  it('applies hover highlight classes to message bubbles', async () => {
    renderChat();
    await waitFor(() => {
      expect(screen.getByText('Hello Marie!')).toBeInTheDocument();
    });

    const bubbles = screen.getAllByTestId('chat-message-bubble');
    expect(bubbles).toHaveLength(2);
    for (const bubble of bubbles) {
      expect(bubble).toHaveClass('hover:shadow-kin-medium');
      expect(bubble).toHaveClass('transition');
    }
  });

  it('distinguishes the home flag from the current location without losing the unread label', async () => {
    vi.mocked(chatAPI.getConversations).mockResolvedValue({
      ...mockInboxResponse,
      conversations: [{ ...mockInboxResponse.conversations[0], unreadCount: 1 }],
    });
    renderChat();
    const row = await screen.findByRole('button', { name: 'Open chat with Marie Dupont, unread messages' });
    expect(row).toHaveAccessibleDescription('Home country: France');
    expect(row.querySelector('.fi-fr')).toBeInTheDocument();
    expect(row.querySelector('.fi-ca')).toBeNull();
    expect(row).not.toHaveTextContent('Canada');
    const link = await screen.findByRole('link', { name: "View Marie Dupont's profile" });
    expect(link.querySelector('h2 .fi-fr')).toBeInTheDocument();
    expect(link.querySelector('p .fi-ca')).toBeInTheDocument();
    expect(link).toHaveAccessibleDescription('Home country: France Currently living in Ontario, Canada');
    expect(screen.getByText('Ontario, Canada')).toBeInTheDocument();
  });

  it('omits missing flags and empty location details for legacy data', async () => {
    vi.mocked(profileAPI.getUserProfile).mockResolvedValue({
      success: true,
      user: { ...mockUserProfile, homeCountry: ' N/A ', currentProvince: 'N/A', currentCountry: '  ' },
    });
    vi.mocked(chatAPI.getConversations).mockResolvedValue({
      ...mockInboxResponse,
      conversations: [{ ...mockInboxResponse.conversations[0], user: {
        _id: 'other-1', firstName: 'Marie', lastName: 'Dupont', homeCountry: ' N/A ', currentCountry: 'Canada',
      } }],
    });
    renderChat();
    const link = await screen.findByRole('link', { name: /view marie/i });
    expect(link.querySelector('p, .fi')).toBeNull();
    const row = screen.getByRole('button', { name: /open chat/i });
    expect(row.querySelector('.fi')).toBeNull();
    expect(row).not.toHaveAccessibleDescription();
    expect(link).not.toHaveAccessibleDescription();
    expect(screen.queryByText(/Home country:/)).toBeNull();
  });

  it('links chat header to the other user profile', async () => {
    renderChat();
    await waitFor(() => {
      const link = screen.getByRole('link', { name: /view marie dupont.*profile/i });
      expect(link).toHaveAttribute('href', '/profile/other-1');
    });
  });

  it('shows connection status indicator', async () => {
    renderChat();
    await waitFor(() => {
      expect(screen.getByText('Connected')).toBeInTheDocument();
    });
  });

  it('shows empty conversation state', async () => {
    vi.mocked(chatAPI.getConversation).mockResolvedValue({
      success: true,
      messages: [],
    });
    renderChat();
    await waitFor(() => {
      expect(screen.getByText('Start the conversation')).toBeInTheDocument();
    });
  });

  it('registers socket event listeners', async () => {
    renderChat();
    await waitFor(() => {
      for (const event of CHAT_THREAD_INBOUND_EVENTS) {
        expect(mockSocket.on).toHaveBeenCalledWith(event, expect.any(Function));
      }
    });
  });

  it('sends message via socket on form submit', async () => {
    const user = userEvent.setup();
    renderChat();
    await waitFor(() => expect(screen.getByText('Hello Marie!')).toBeInTheDocument());

    const input = screen.getByPlaceholderText('Type a message...');
    await user.type(input, 'New message');
    await user.click(screen.getByRole('button', { name: /send message/i }));

    const expectedSendPayload: ChatSendMessagePayload = {
      receiverId: 'other-1',
      content: 'New message',
    };

    expect(mockSocket.emit).toHaveBeenCalledWith(
      CHAT_SOCKET_EVENTS.SEND_MESSAGE,
      expectedSendPayload,
      expect.any(Function),
    );
  });

  it('shows one date separator per calendar day', async () => {
    renderChat();
    await waitFor(() => {
      expect(screen.getByText('Hello Marie!')).toBeInTheDocument();
    });

    const separators = screen.getAllByTestId('chat-date-separator');
    expect(separators).toHaveLength(2);
    expect(separators[0]).toHaveTextContent('Yesterday');
    expect(separators[1]).toHaveTextContent('Today');
  });

  it('reveals exact time only after clicking a message', async () => {
    const user = userEvent.setup();
    renderChat();
    await waitFor(() => {
      expect(screen.getByText('Hello Marie!')).toBeInTheDocument();
    });

    expect(screen.queryByTestId('chat-message-timestamp')).not.toBeInTheDocument();

    await user.click(screen.getByText('Hello Marie!'));
    expect(screen.getByTestId('chat-message-timestamp')).toHaveTextContent(/\d/);
  });

  describe('returning from a profile', () => {
    const anchor = { ...mockMessages[0], _id: '000000000000000000000010', content: 'Reading here' };
    const latest = { ...mockMessages[1], _id: '000000000000000000000020' };

    const openFromHistory = async () => {
      vi.mocked(chatAPI.getConversation).mockImplementation(async (_, cursor) => cursor
        ? { success: true, messages: [anchor], nextCursor: anchor._id }
        : { success: true, messages: [latest], nextCursor: latest._id });
      renderChat(true);
      fireEvent.click(await screen.findByText('Load earlier messages'));
      await screen.findByText('Reading here');
      const list = screen.getByTestId('chat-messages-scroll');
      Object.defineProperty(list, 'scrollHeight', { value: 2000 });
      Object.defineProperty(list, 'clientHeight', { value: 500 });
      list.scrollTop = 80;
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        if (this.dataset.messageId === anchor._id) {
          const scrollTop = this.closest('[data-testid="chat-messages-scroll"]')?.scrollTop ?? 0;
          return new DOMRect(0, 100 - scrollTop, 100, 40);
        }
        return new DOMRect(0, 0, 400, 500);
      });
      fireEvent.change(screen.getByLabelText('Type a message'), { target: { value: 'Unsent' } });
      fireEvent.click(screen.getByRole('link', { name: /view marie/i }));
      await screen.findByText('Back');
      vi.mocked(chatAPI.getConversation).mockClear();
      vi.mocked(HTMLElement.prototype.scrollIntoView).mockClear();
    };

    it('restores the draft and older message offset once under StrictMode', async () => {
      await openFromHistory();
      fireEvent.click(screen.getByText('Back'));
      await screen.findByText('Reading here');
      expect(screen.getByLabelText('Type a message')).toHaveValue('Unsent');
      const list = screen.getByTestId('chat-messages-scroll');
      expect(list.scrollTop).toBe(80);
      fireEvent.scroll(list);
      expect(HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled();
      expect(vi.mocked(chatAPI.getConversation).mock.calls).toEqual([['other-1', null], ['other-1', latest._id]]);
    });

    it('reaches the 217th message from the end after new arrivals, without gaps or extra pages', async () => {
      await openFromHistory();
      const arrivals = Array.from({ length: 215 }, (_, i) => ({
        ...latest, _id: String(100 + i).padStart(24, '0'), content: `New ${i}`,
      }));
      const history = [anchor, latest, ...arrivals];
      vi.mocked(chatAPI.getConversation).mockImplementation(async (_, cursor) => {
        const end = cursor ? history.findIndex((message) => message._id === cursor) : history.length;
        const messages = history.slice(Math.max(0, end - 36), end);
        return { success: true, messages, nextCursor: messages.length === 36 ? messages[0]._id : null };
      });
      fireEvent.click(screen.getByText('Back'));
      await screen.findByText('Reading here');
      expect(chatAPI.getConversation).toHaveBeenCalledTimes(7);
      const rows = screen.getAllByTestId('chat-message-bubble');
      expect(rows.map((row) => row.textContent)).toEqual(history.map((message) => message.content));
      expect(screen.getByTestId('chat-messages-scroll').scrollTop).toBe(80);
    });

    const returnWithSlowHistory = async () => {
      await openFromHistory();
      let release!: () => void;
      const delay = new Promise<void>((resolve) => { release = resolve; });
      vi.mocked(chatAPI.getConversations).mockImplementation(async () => {
        await delay;
        return mockInboxResponse;
      });
      vi.mocked(chatAPI.getConversation)
        .mockResolvedValueOnce({ success: true, messages: [latest], nextCursor: latest._id })
        .mockImplementationOnce(async () => {
          await delay;
          return { success: true, messages: [anchor], nextCursor: anchor._id };
        });
      fireEvent.click(screen.getByText('Back'));
      const input = await screen.findByLabelText('Type a message');
      expect(input).toHaveValue('Unsent');
      expect(input).toBeEnabled();
      fireEvent.change(input, { target: { value: 'Edited' } });
      expect(HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled();
      return () => act(async () => { release(); });
    };

    it('lets the user edit the draft while history and the inbox are still loading', async () => {
      const finish = await returnWithSlowHistory();
      await finish();
      expect(await screen.findByText('Reading here')).toBeInTheDocument();
      expect(screen.getByLabelText('Type a message')).toHaveValue('Edited');
      expect(screen.getByTestId('chat-messages-scroll').scrollTop).toBe(80);
    });

    it.each(['scroll', 'send'])('ignores late restoration after a user %s', async (action) => {
      const finish = await returnWithSlowHistory();
      const list = screen.getByTestId('chat-messages-scroll');
      if (action === 'scroll') fireEvent.scroll(list, { target: { scrollTop: 300 } });
      else fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
      await finish();
      expect(screen.queryByText('Reading here')).toBeNull();
      if (action === 'scroll') expect(list.scrollTop).toBe(300);
      else expect(screen.getByLabelText('Type a message')).toHaveValue('');
    });

    it('reuses the in-flight page when manual pagination takes over', async () => {
      const finish = await returnWithSlowHistory();
      fireEvent.click(screen.getByText('Load earlier messages'));
      await finish();
      expect(await screen.findByText('Reading here')).toBeInTheDocument();
      expect(chatAPI.getConversation).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId('chat-messages-scroll').scrollTop).toBe(0);
    });

    it('reuses a pending page after scrolling away from the top and back', async () => {
      const finish = await returnWithSlowHistory();
      const list = screen.getByTestId('chat-messages-scroll');
      fireEvent.scroll(list, { target: { scrollTop: 300 } });
      fireEvent.scroll(list, { target: { scrollTop: 80 } });
      await finish();

      expect(vi.mocked(chatAPI.getConversation).mock.calls).toEqual([['other-1', null], ['other-1', latest._id]]);
      expect(screen.getAllByText('Reading here')).toHaveLength(1);
    });

    it('shares a later pending cursor when manual pagination catches up', async () => {
      await openFromHistory();
      const middle = { ...latest, _id: '000000000000000000000015', content: 'Middle page' };
      let release!: () => void;
      const delay = new Promise<void>((resolve) => { release = resolve; });
      vi.mocked(chatAPI.getConversation).mockImplementation(async (_, cursor) => {
        if (!cursor) return { success: true, messages: [latest], nextCursor: latest._id };
        if (cursor === latest._id) return { success: true, messages: [middle], nextCursor: middle._id };
        await delay;
        return { success: true, messages: [anchor], nextCursor: null };
      });
      fireEvent.click(screen.getByText('Back'));
      await waitFor(() => expect(chatAPI.getConversation).toHaveBeenCalledWith('other-1', middle._id));
      fireEvent.click(screen.getByText('Load earlier messages'));
      await screen.findByText('Middle page');
      fireEvent.click(screen.getByText('Load earlier messages'));
      await act(async () => { release(); });

      const calls = vi.mocked(chatAPI.getConversation).mock.calls;
      expect(calls.filter(([, cursor]) => cursor === middle._id)).toHaveLength(1);
      expect(screen.getAllByTestId('chat-message-bubble').map((row) => row.textContent))
        .toEqual([anchor.content, middle.content, latest.content]);
    });

    it('keeps the draft and allows manual retry if an earlier page fails', async () => {
      await openFromHistory();
      vi.mocked(chatAPI.getConversation)
        .mockResolvedValueOnce({ success: true, messages: [latest], nextCursor: latest._id })
        .mockRejectedValueOnce(new Error('Offline'));
      fireEvent.click(screen.getByText('Back'));
      expect(await screen.findByLabelText('Type a message')).toHaveValue('Unsent');
      expect(chatAPI.getConversation).toHaveBeenCalledTimes(2);
      fireEvent.click(screen.getByText('Load earlier messages'));
      expect(await screen.findByText('Reading here')).toBeInTheDocument();
    });

    it('keeps the draft and stops when pagination has passed the anchor', async () => {
      await openFromHistory();
      const earlier = { ...anchor, _id: '000000000000000000000001' };
      vi.mocked(chatAPI.getConversation).mockResolvedValueOnce({
        success: true, messages: [earlier, latest], nextCursor: earlier._id,
      });
      fireEvent.click(screen.getByText('Back'));
      expect(await screen.findByLabelText('Type a message')).toHaveValue('Unsent');
      expect(chatAPI.getConversation).toHaveBeenCalledTimes(1);
      expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalled();
    });

    it.each(['new entry', 'different account'])('does not restore into a %s', async (destination) => {
      await openFromHistory();
      if (destination === 'different account') mockAuth.user = { ...mockAuth.user, id: 'user-2' };
      fireEvent.click(screen.getByText(destination === 'new entry' ? 'New chat entry' : 'Back'));
      expect(await screen.findByLabelText('Type a message')).toHaveValue('');
      expect(chatAPI.getConversation).toHaveBeenCalledTimes(1);
    });

    it('does not carry a draft into a different conversation', async () => {
      vi.mocked(chatAPI.getConversations).mockResolvedValue({
        ...mockInboxResponse,
        conversations: [...mockInboxResponse.conversations, {
          user: { _id: 'other-2', firstName: 'Sam', lastName: 'Lee' }, lastMessage: null, unreadCount: 0,
        }],
      });
      renderChat();
      fireEvent.change(await screen.findByLabelText('Type a message'), { target: { value: 'Unsent' } });
      fireEvent.click(screen.getByRole('button', { name: 'Open chat with Sam Lee' }));
      await waitFor(() => expect(chatAPI.getConversation).toHaveBeenCalledWith('other-2', null));
      expect(await screen.findByLabelText('Type a message')).toHaveValue('');
    });
  });

  describe('earlier messages', () => {
    const olderMessage: ChatMessage = {
      _id: 'msg-0',
      sender: { _id: 'other-1', firstName: 'Marie', lastName: 'Dupont' },
      receiver: { _id: 'user-1', firstName: 'Test', lastName: 'User' },
      content: 'An older message',
      read: true,
      createdAt: new Date(yesterday.getTime() - 60_000).toISOString(),
    };

    beforeEach(() => {
      vi.mocked(chatAPI.getConversation)
        .mockResolvedValueOnce({ success: true, messages: mockMessages, nextCursor: 'cursor-1' })
        .mockResolvedValueOnce({ success: true, messages: [olderMessage], nextCursor: null });
    });

    it('opens on the newest page', async () => {
      renderChat();

      await screen.findByText('Hello Marie!');
      expect(chatAPI.getConversation).toHaveBeenCalledWith('other-1', null);
    });

    it('adds the page before the oldest message above it, and stops at the start', async () => {
      const user = userEvent.setup();
      renderChat();

      await user.click(await screen.findByRole('button', { name: 'Load earlier messages' }));

      const older = await screen.findByText('An older message');
      expect(chatAPI.getConversation).toHaveBeenLastCalledWith('other-1', 'cursor-1');
      expect(
        older.compareDocumentPosition(screen.getByText('Hello Marie!')) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(screen.queryByRole('button', { name: /earlier messages/i })).not.toBeInTheDocument();
    });

    it('loads earlier messages when scrolled near the top, once', async () => {
      renderChat();
      await screen.findByRole('button', { name: 'Load earlier messages' });

      const list = screen.getByTestId('chat-messages-scroll');
      fireEvent.scroll(list, { target: { scrollTop: 0 } });
      fireEvent.scroll(list, { target: { scrollTop: 0 } });

      expect(await screen.findByText('An older message')).toBeInTheDocument();
      expect(chatAPI.getConversation).toHaveBeenCalledTimes(2);
    });

    it('offers nothing earlier when the whole conversation is loaded', async () => {
      vi.mocked(chatAPI.getConversation).mockReset();
      vi.mocked(chatAPI.getConversation).mockResolvedValue({ success: true, messages: mockMessages });
      renderChat();

      await screen.findByText('Hello Marie!');
      expect(screen.queryByRole('button', { name: /earlier messages/i })).not.toBeInTheDocument();
    });
  });

  describe('following new messages', () => {
    const incoming = (content: string, senderId = 'other-1'): ChatMessage => ({
      _id: `new-${content}`,
      sender: { _id: senderId, firstName: senderId === 'other-1' ? 'Marie' : 'Test', lastName: 'X' },
      receiver: { _id: senderId === 'other-1' ? 'user-1' : 'other-1', firstName: 'Y', lastName: 'Z' },
      content,
      read: false,
      createdAt: new Date().toISOString(),
    });

    const receive = (message: ChatMessage) => {
      const [, handler] = mockSocket.on.mock.calls.find(([event]) => event === CHAT_SOCKET_EVENTS.NEW_MESSAGE)!;
      act(() => (handler as (m: ChatMessage) => void)(message));
    };

    /** Puts the reader `fromBottom` px above the bottom of a 2000px conversation. */
    const scrollTo = (fromBottom: number) => {
      const list = screen.getByTestId('chat-messages-scroll');
      Object.defineProperty(list, 'scrollHeight', { value: 2000, configurable: true });
      Object.defineProperty(list, 'clientHeight', { value: 500, configurable: true });
      fireEvent.scroll(list, { target: { scrollTop: 2000 - 500 - fromBottom } });
    };

    it('keeps someone reading older messages in place when a message arrives', async () => {
      renderChat();
      await screen.findByText('Hello Marie!');
      scrollTo(800);
      vi.mocked(HTMLElement.prototype.scrollIntoView).mockClear();

      receive(incoming('New while reading'));

      expect(await screen.findByText('New while reading')).toBeInTheDocument();
      expect(HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled();
    });

    it('follows a new message when the reader is already at the bottom', async () => {
      renderChat();
      await screen.findByText('Hello Marie!');
      scrollTo(20);
      vi.mocked(HTMLElement.prototype.scrollIntoView).mockClear();

      receive(incoming('New at bottom'));

      await screen.findByText('New at bottom');
      expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalled();
    });

    it("always brings the reader down to their own message", async () => {
      renderChat();
      await screen.findByText('Hello Marie!');
      scrollTo(800);
      vi.mocked(HTMLElement.prototype.scrollIntoView).mockClear();

      receive(incoming('Sent from my other tab', 'user-1'));

      await screen.findByText('Sent from my other tab');
      expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalled();
    });
  });

  describe('images and voice messages', () => {
    const photoMessage: ChatMessage = {
      _id: 'msg-photo',
      sender: { _id: 'other-1', firstName: 'Marie', lastName: 'Dupont' },
      receiver: { _id: 'user-1', firstName: 'Test', lastName: 'User' },
      type: 'image',
      content: 'Sunset in Lyon',
      attachment: {
        width: 1600,
        height: 1200,
        urls: { display: 'https://cdn.test/display.jpg', full: 'https://cdn.test/full.jpg' },
      },
      read: true,
      createdAt: today.toISOString(),
    };

    beforeEach(() => {
      vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:local-preview'), revokeObjectURL: vi.fn() }));
      vi.mocked(uploadChatMedia).mockReset();
      // The shared setup restores all mocks after each test, which clears this implementation.
      mockSocket.timeout.mockImplementation(() => mockSocket);
    });

    afterEach(() => {
      mockSocket.emit.mockReset();
    });

    const renderWithMessages = async (messages: ChatMessage[]) => {
      vi.mocked(chatAPI.getConversation).mockResolvedValue({ success: true, messages });
      renderChat();
      await waitFor(() => expect(screen.queryByText('Loading conversation...')).not.toBeInTheDocument());
    };

    it('shows a photo with its caption, and opens it full size', async () => {
      const user = userEvent.setup();
      await renderWithMessages([photoMessage]);

      expect(screen.getByRole('img', { name: 'Photo' })).toHaveAttribute('src', 'https://cdn.test/display.jpg');
      expect(screen.getByText('Sunset in Lyon')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Open photo' }));

      expect(screen.getByRole('dialog', { name: 'Photo' })).toBeInTheDocument();
      expect(screen.getByRole('img', { name: 'Shared in chat' })).toHaveAttribute('src', 'https://cdn.test/full.jpg');
    });

    it('shows a voice message with a play button and its length', async () => {
      await renderWithMessages([{
        ...photoMessage,
        _id: 'msg-voice',
        type: 'voice',
        content: undefined,
        attachment: { durationMs: 12_400, waveform: [10, 200, 90], urls: { audio: 'https://cdn.test/voice.mp3' } },
      }]);

      expect(screen.getByRole('button', { name: 'Play voice message' })).toBeInTheDocument();
      expect(screen.getByText('0:12')).toBeInTheDocument();
    });

    it('shows removed media as unavailable', async () => {
      await renderWithMessages([{ ...photoMessage, attachment: { removed: true } }]);

      expect(screen.getByText('Photo unavailable')).toBeInTheDocument();
      expect(screen.queryByRole('img', { name: 'Photo' })).not.toBeInTheDocument();
    });

    const choosePhoto = (user: ReturnType<typeof userEvent.setup>) =>
      user.upload(screen.getByTestId('chat-image-input'), new File(['png'], 'beach.png', { type: 'image/png' }));

    it('stages a chosen photo without sending it until Send is pressed', async () => {
      const user = userEvent.setup();
      await renderWithMessages([]);

      await choosePhoto(user);

      expect(screen.getByRole('img', { name: 'Selected photo: beach.png' })).toBeInTheDocument();
      expect(screen.getByLabelText('Add a caption')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Send message' })).toBeEnabled();
      expect(uploadChatMedia).not.toHaveBeenCalled();
      expect(mockSocket.emit).not.toHaveBeenCalledWith(CHAT_SOCKET_EVENTS.SEND_MESSAGE, expect.anything(), expect.anything());
    });

    it('removes a staged photo without sending anything', async () => {
      const user = userEvent.setup();
      await renderWithMessages([]);

      await choosePhoto(user);
      await user.click(screen.getByRole('button', { name: 'Remove selected photo' }));

      expect(screen.queryByTestId('chat-staged-photo')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled();
      expect(uploadChatMedia).not.toHaveBeenCalled();
    });

    it('keeps the staged photo and caption together across a StrictMode profile round trip and send', async () => {
      vi.mocked(URL.createObjectURL).mockReturnValueOnce('blob:original').mockReturnValueOnce('blob:restored');
      vi.mocked(uploadChatMedia).mockResolvedValue({ id: 'att-3', version: 9, signature: 'sig3' });
      mockSocket.emit.mockImplementation((event: string, _payload: unknown, ack?: (err: Error | null, res: unknown) => void) => {
        if (event === CHAT_SOCKET_EVENTS.SEND_MESSAGE) ack?.(null, { success: true, message: { ...photoMessage, _id: 'msg-captioned', content: 'Beach day' } });
      });
      const user = userEvent.setup();
      renderChat(true);
      await screen.findByLabelText('Type a message');

      await choosePhoto(user);
      await user.type(screen.getByLabelText('Add a caption'), 'Beach day');
      await user.click(screen.getByRole('link', { name: /view marie/i }));
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:original');
      await user.click(screen.getByText('Back'));
      expect(await screen.findByLabelText('Add a caption')).toHaveValue('Beach day');
      expect(screen.getByAltText('Selected photo: beach.png')).toHaveAttribute('src', 'blob:restored');
      expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:restored');
      await user.click(screen.getByRole('button', { name: 'Send message' }));
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:restored');

      await waitFor(() => {
        expect(mockSocket.emit).toHaveBeenCalledWith(
          CHAT_SOCKET_EVENTS.SEND_MESSAGE,
          expect.objectContaining({ content: 'Beach day', attachment: expect.objectContaining({ id: 'att-3' }) }),
          expect.any(Function),
        );
      });
      expect(screen.queryByTestId('chat-staged-photo')).not.toBeInTheDocument();
      expect(await screen.findByText('Beach day')).toBeInTheDocument();
    });

    it('uploads a photo straight to storage, then sends it with the upload receipt', async () => {
      const sent: ChatMessage = { ...photoMessage, _id: 'msg-sent', sender: photoMessage.receiver, receiver: photoMessage.sender, content: undefined };
      vi.mocked(uploadChatMedia).mockResolvedValue({ id: 'att-1', version: 7, signature: 'sig' });
      mockSocket.emit.mockImplementation((event: string, _payload: unknown, ack?: (err: Error | null, res: unknown) => void) => {
        if (event === CHAT_SOCKET_EVENTS.SEND_MESSAGE) ack?.(null, { success: true, message: sent });
      });
      const user = userEvent.setup();
      await renderWithMessages([]);

      await choosePhoto(user);
      await user.click(screen.getByRole('button', { name: 'Send message' }));

      await waitFor(() => {
        expect(mockSocket.emit).toHaveBeenCalledWith(
          CHAT_SOCKET_EVENTS.SEND_MESSAGE,
          expect.objectContaining({
            receiverId: 'other-1',
            clientMessageId: expect.stringMatching(/^temp-/),
            attachment: expect.objectContaining({ id: 'att-1', version: 7, signature: 'sig' }),
          }),
          expect.any(Function),
        );
      });
      expect(uploadChatMedia).toHaveBeenCalledWith('other-1', 'image', expect.any(File), 'beach.png', expect.any(Function));
      expect(mockSocket.emit).toHaveBeenCalledWith(
        CHAT_SOCKET_EVENTS.SEND_MESSAGE,
        expect.not.objectContaining({ content: expect.anything() }),
        expect.any(Function),
      );
      await waitFor(() => {
        expect(screen.getByRole('img', { name: 'Photo' })).toHaveAttribute('src', 'https://cdn.test/display.jpg');
      });
    });

    it('rejects photos over 5 MB with an error, without staging or uploading them', async () => {
      const user = userEvent.setup();
      await renderWithMessages([]);
      const tooBig = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'huge.jpg', { type: 'image/jpeg' });

      await user.upload(screen.getByTestId('chat-image-input'), tooBig);

      expect(await screen.findByText('Photos must be under 5 MB')).toBeInTheDocument();
      expect(screen.queryByTestId('chat-staged-photo')).not.toBeInTheDocument();
      expect(uploadChatMedia).not.toHaveBeenCalled();
    });

    it('shows errors right above the message box, where they stay visible, and lets you dismiss them', async () => {
      const user = userEvent.setup();
      await renderWithMessages(mockMessages);
      const tooBig = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'huge.jpg', { type: 'image/jpeg' });

      await user.upload(screen.getByTestId('chat-image-input'), tooBig);

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('Photos must be under 5 MB');
      // Directly before the composer form, outside the scrolling message list.
      expect(alert.nextElementSibling?.tagName).toBe('FORM');
      expect(alert.closest('.overflow-y-auto')).toBeNull();

      await user.click(screen.getByRole('button', { name: 'Dismiss error' }));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('accepts a photo right at the 5 MB limit', async () => {
      const user = userEvent.setup();
      await renderWithMessages([]);
      const atLimit = new File([new Uint8Array(5 * 1024 * 1024)], 'big.jpg', { type: 'image/jpeg' });

      await user.upload(screen.getByTestId('chat-image-input'), atLimit);

      expect(screen.getByTestId('chat-staged-photo')).toBeInTheDocument();
      expect(screen.queryByText(/Photos must be under/)).not.toBeInTheDocument();
    });

    it('rejects files that are not images before uploading', async () => {
      const user = userEvent.setup({ applyAccept: false });
      await renderWithMessages([]);

      await user.upload(screen.getByTestId('chat-image-input'), new File(['pdf'], 'doc.pdf', { type: 'application/pdf' }));

      expect(await screen.findByText('Please choose an image file')).toBeInTheDocument();
      expect(uploadChatMedia).not.toHaveBeenCalled();
    });

    it('offers a retry when the upload fails, and sends on retry', async () => {
      vi.mocked(uploadChatMedia)
        .mockRejectedValueOnce(new Error('Network Error'))
        .mockResolvedValueOnce({ id: 'att-2', version: 8, signature: 'sig2' });
      mockSocket.emit.mockImplementation((event: string, _payload: unknown, ack?: (err: Error | null, res: unknown) => void) => {
        if (event === CHAT_SOCKET_EVENTS.SEND_MESSAGE) ack?.(null, { success: true, message: { ...photoMessage, _id: 'msg-retried' } });
      });
      const user = userEvent.setup();
      await renderWithMessages([]);

      await choosePhoto(user);
      await user.click(screen.getByRole('button', { name: 'Send message' }));
      await user.click(await screen.findByRole('button', { name: 'Retry' }));

      await waitFor(() => expect(uploadChatMedia).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument());
      expect(mockSocket.emit).toHaveBeenCalledWith(
        CHAT_SOCKET_EVENTS.SEND_MESSAGE,
        expect.objectContaining({ attachment: expect.objectContaining({ id: 'att-2' }) }),
        expect.any(Function),
      );
    });
  });

  it.each(['active', 'deactivated'])('guards messaging until the inbox confirms an %s peer', async (status) => {
    let resolveInbox!: (result: GetConversationsResponse) => void;
    const inbox = new Promise<GetConversationsResponse>((resolve) => { resolveInbox = resolve; });
    vi.mocked(chatAPI.getConversations).mockReturnValue(inbox);
    vi.mocked(profileAPI.getUserProfile).mockResolvedValue({ success: false });
    renderChat(true);

    const input = await screen.findByLabelText('Type a message');
    const send = screen.getByRole('button', { name: 'Send message' });
    const photo = screen.getByRole('button', { name: 'Choose a photo' });
    const recordButton = screen.queryByRole('button', { name: 'Record a voice message' });
    expect(screen.getByText('Hello Marie!')).toBeInTheDocument();
    expect(input).toBeEnabled();
    fireEvent.change(input, { target: { value: 'Draft' } });
    expect(send).toBeDisabled();
    expect(photo).toBeDisabled();
    if (recordButton) expect(recordButton).toBeDisabled();
    fireEvent.submit(input.closest('form')!);
    expect(mockSocket.emit).not.toHaveBeenCalledWith(CHAT_SOCKET_EVENTS.SEND_MESSAGE, expect.anything(), expect.anything());

    await act(async () => {
      resolveInbox(status === 'active' ? mockInboxResponse : {
        ...mockInboxResponse,
        conversations: [{
          ...mockInboxResponse.conversations[0],
          user: { _id: 'other-1', firstName: 'Unavailable', lastName: '', unavailable: true },
        }],
      });
    });
    expect(input).toHaveValue('Draft');
    if (status === 'active') {
      expect(send).toBeEnabled();
      expect(photo).toBeEnabled();
      fireEvent.click(send);
      expect(mockSocket.emit).toHaveBeenCalledWith(
        CHAT_SOCKET_EVENTS.SEND_MESSAGE, { receiverId: 'other-1', content: 'Draft' }, expect.any(Function),
      );
      return;
    }

    expect(screen.getByRole('heading', { level: 2, name: 'Unavailable' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /profile/i })).not.toBeInTheDocument();
    expect(input).toBeDisabled();
    expect(screen.getByPlaceholderText('This account is unavailable')).toBeInTheDocument();
    expect(send).toBeDisabled();
    expect(photo).toBeDisabled();
    if (recordButton) expect(recordButton).toBeDisabled();
  });
});
