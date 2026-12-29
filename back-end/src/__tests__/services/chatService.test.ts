import { describe, it, expect } from 'vitest';
import { MESSAGE_PER_PAGINATION, chatService } from '../../services/chatService';
import { createTestUser } from '../helpers';
import { Block } from '../../models/Block';
import { Connection } from '../../models/Connection';
import { Message } from '../../models/Message';

describe('chatService', () => {
  const connectUsers = async () => {
    const userA = await createTestUser({ email: 'a@test.com', firstName: 'Alice' });
    const userB = await createTestUser({ email: 'b@test.com', firstName: 'Bob' });
    await Connection.create({ user1: userA._id, user2: userB._id });
    return { userA, userB };
  };

  describe('sendMessage', () => {
    it('saves a message between connected users', async () => {
      const { userA, userB } = await connectUsers();
      const msg = await chatService.sendMessage(
        userA._id.toString(),
        userB._id.toString(),
        'Hello!',
      );

      expect(msg.content).toBe('Hello!');
      expect(msg.read).toBe(false);
    });

    it('rejects messages between unconnected users', async () => {
      const userA = await createTestUser({ email: 'a@test.com' });
      const userB = await createTestUser({ email: 'b@test.com' });

      await expect(
        chatService.sendMessage(userA._id.toString(), userB._id.toString(), 'Hi'),
      ).rejects.toThrow('Can only message connected users');
    });

    it('rejects a message when a block exists, even with a live connection', async () => {
      // Blocking tears the connection down, but not atomically — the guard must
      // hold on its own rather than relying on that cleanup.
      const { userA, userB } = await connectUsers();
      await Block.create({ blocker: userA._id, blocked: userB._id });

      await expect(
        chatService.sendMessage(userA._id.toString(), userB._id.toString(), 'Hi'),
      ).rejects.toThrow('Can only message connected users');
    });

    it('rejects a message from the blocked side too', async () => {
      const { userA, userB } = await connectUsers();
      await Block.create({ blocker: userA._id, blocked: userB._id });

      await expect(
        chatService.sendMessage(userB._id.toString(), userA._id.toString(), 'Hi'),
      ).rejects.toThrow('Can only message connected users');
    });

    it('rejects empty content', async () =>{
      const { userA, userB } = await connectUsers();
      await expect(
        chatService.sendMessage(userA._id.toString(), userB._id.toString(), ''),
      ).rejects.toThrow('Receiver ID and content are required');
    });
  });

  describe('getConversation', () => {
    it('returns messages in chronological order', async () => {
      const { userA, userB } = await connectUsers();
      await chatService.sendMessage(userA._id.toString(), userB._id.toString(), 'First');
      await chatService.sendMessage(userB._id.toString(), userA._id.toString(), 'Second');

      const { messages, nextCursor } = await chatService.getConversation(
        userA._id.toString(),
        userB._id.toString(),
      );

      expect(messages).toHaveLength(2);
      expect(messages[0]!.content).toBe('First');
      expect(messages[1]!.content).toBe('Second');
      // Fewer than a page: this is the whole conversation, so there is nothing earlier to load.
      expect(nextCursor).toBeNull();
    });

    it('pages back from the newest messages until the start of the conversation', async () => {
      const { userA, userB } = await connectUsers();
      const total = MESSAGE_PER_PAGINATION + 5;
      const start = Date.now() - total * 60_000;
      await Message.insertMany(
        Array.from({ length: total }, (_, i) => ({
          sender: i % 2 === 0 ? userA._id : userB._id,
          receiver: i % 2 === 0 ? userB._id : userA._id,
          content: `m${i}`,
          createdAt: new Date(start + i * 60_000),
        })),
      );
      const a = userA._id.toString();
      const b = userB._id.toString();

      const newest = await chatService.getConversation(a, b);
      expect(newest.messages).toHaveLength(MESSAGE_PER_PAGINATION);
      expect(newest.messages[0]!.content).toBe('m5');
      expect(newest.messages.at(-1)!.content).toBe(`m${total - 1}`);
      expect(newest.nextCursor).toEqual(expect.any(String));

      const older = await chatService.getConversation(a, b, newest.nextCursor!);
      expect(older.messages.map((m) => m.content)).toEqual(['m0', 'm1', 'm2', 'm3', 'm4']);
      expect(older.nextCursor).toBeNull();
    });

    it('neither skips nor repeats messages when createdAt is out of order with their ids', async () => {
      // e.g. seeded or imported messages whose createdAt was set by hand.
      const { userA, userB } = await connectUsers();
      const total = MESSAGE_PER_PAGINATION + 5;
      await Message.insertMany(
        Array.from({ length: total }, (_, i) => ({
          sender: userA._id,
          receiver: userB._id,
          content: `m${i}`,
          createdAt: new Date(Date.now() - i * 60_000),
        })),
      );
      const a = userA._id.toString();
      const b = userB._id.toString();

      const newest = await chatService.getConversation(a, b);
      const older = await chatService.getConversation(a, b, newest.nextCursor!);
      const seen = [...older.messages, ...newest.messages].map((m) => m.content);

      expect(seen).toHaveLength(total);
      expect(new Set(seen).size).toBe(total);
    });

    it('marks unread messages as read when fetching conversation', async () => {
      const { userA, userB } = await connectUsers();
      await chatService.sendMessage(userB._id.toString(), userA._id.toString(), 'Read me');

      await chatService.getConversation(userA._id.toString(), userB._id.toString());

      const unread = await Message.countDocuments({
        sender: userB._id,
        receiver: userA._id,
        read: false,
      });
      expect(unread).toBe(0);
    });

    it('rejects conversation between unconnected users', async () => {
      const userA = await createTestUser({ email: 'a@test.com' });
      const userB = await createTestUser({ email: 'b@test.com' });

      await expect(
        chatService.getConversation(userA._id.toString(), userB._id.toString()),
      ).rejects.toThrow('Can only view conversations with connected users');
    });
  });

  describe('getConversations', () => {
    it('returns conversation list with last message, unread count, and unreadConversationCount', async () => {
      const { userA, userB } = await connectUsers();
      await chatService.sendMessage(userB._id.toString(), userA._id.toString(), 'Hey');

      const { conversations, unreadConversationCount } = await chatService.getConversations(
        userA._id.toString(),
      );

      expect(conversations).toHaveLength(1);
      expect(conversations[0].lastMessage?.content).toBe('Hey');
      expect(conversations[0].unreadCount).toBe(1);
      expect(conversations[0].user).toMatchObject({
        firstName: 'Bob',
        homeCountry: userB.homeCountry,
        currentCountry: userB.currentCountry,
      });
      expect(unreadConversationCount).toBe(1);
    });

    it('keeps both countries private for a deactivated peer', async () => {
      const { userA, userB } = await connectUsers();
      userB.accountStatus = 'deactivated';
      await userB.save();

      const { conversations } = await chatService.getConversations(userA._id.toString());
      const peer = conversations[0].user;
      expect(peer).toMatchObject({ unavailable: true });
      expect(peer).not.toHaveProperty('homeCountry');
      expect(peer).not.toHaveProperty('currentCountry');
    });

    it('returns empty for user with no connections', async () => {
      const user = await createTestUser({ email: 'alone@test.com' });
      const { conversations, unreadConversationCount } = await chatService.getConversations(
        user._id.toString(),
      );
      expect(conversations).toHaveLength(0);
      expect(unreadConversationCount).toBe(0);
    });

    it('within unread conversations, sorts by most recent last message', async () => {
      const userA = await createTestUser({ email: 'alice3@test.com', firstName: 'Alice' });
      const userB = await createTestUser({ email: 'bob3@test.com', firstName: 'Bob' });
      const userC = await createTestUser({ email: 'carol3@test.com', firstName: 'Carol' });
      await Connection.create({ user1: userA._id, user2: userB._id });
      await Connection.create({ user1: userA._id, user2: userC._id });

      await chatService.sendMessage(userC._id.toString(), userA._id.toString(), 'From Carol');
      await chatService.sendMessage(userB._id.toString(), userA._id.toString(), 'From Bob');

      const { conversations, unreadConversationCount } = await chatService.getConversations(
        userA._id.toString(),
      );

      expect(unreadConversationCount).toBe(2);
      expect(conversations[0].user?.firstName).toBe('Bob');
      expect(conversations[1].user?.firstName).toBe('Carol');
    });

    it('lists conversations with inbound unread before those with no inbound unread', async () => {
      const userA = await createTestUser({ email: 'alice5@test.com', firstName: 'Alice' });
      const userB = await createTestUser({ email: 'bob5@test.com', firstName: 'Bob' });
      const userC = await createTestUser({ email: 'carol5@test.com', firstName: 'Carol' });
      await Connection.create({ user1: userA._id, user2: userB._id });
      await Connection.create({ user1: userA._id, user2: userC._id });

      await chatService.sendMessage(userC._id.toString(), userA._id.toString(), 'From Carol');
      await chatService.sendMessage(userB._id.toString(), userA._id.toString(), 'From Bob');

      await chatService.getConversation(userA._id.toString(), userC._id.toString());

      const { conversations, unreadConversationCount } = await chatService.getConversations(
        userA._id.toString(),
      );

      expect(unreadConversationCount).toBe(1);
      expect(conversations[0].user?.firstName).toBe('Bob');
      expect(conversations[0].unreadCount).toBeGreaterThan(0);
      expect(conversations[1].user?.firstName).toBe('Carol');
      expect(conversations[1].unreadCount).toBe(0);
    });

    it('within read conversations, sorts by most recent last message', async () => {
      const userA = await createTestUser({ email: 'alice4@test.com', firstName: 'Alice' });
      const userB = await createTestUser({ email: 'bob4@test.com', firstName: 'Bob' });
      const userC = await createTestUser({ email: 'carol4@test.com', firstName: 'Carol' });
      await Connection.create({ user1: userA._id, user2: userB._id });
      await Connection.create({ user1: userA._id, user2: userC._id });

      await chatService.sendMessage(userA._id.toString(), userB._id.toString(), 'To Bob first');
      await chatService.sendMessage(userA._id.toString(), userC._id.toString(), 'To Carol later');

      const { conversations, unreadConversationCount } = await chatService.getConversations(
        userA._id.toString(),
      );

      expect(unreadConversationCount).toBe(0);
      expect(conversations).toHaveLength(2);
      expect(conversations[0].user?.firstName).toBe('Carol');
      expect(conversations[1].user?.firstName).toBe('Bob');
    });
  });

  describe('markAsRead', () => {
    it('marks unread messages from a sender as read', async () => {
      const { userA, userB } = await connectUsers();
      await chatService.sendMessage(userB._id.toString(), userA._id.toString(), 'Msg 1');
      await chatService.sendMessage(userB._id.toString(), userA._id.toString(), 'Msg 2');

      const count = await chatService.markAsRead(userA._id.toString(), userB._id.toString());
      expect(count).toBe(2);

      const unread = await Message.countDocuments({
        sender: userB._id,
        receiver: userA._id,
        read: false,
      });
      expect(unread).toBe(0);
    });

    it('returns 0 when no unread messages', async () => {
      const { userA, userB } = await connectUsers();
      const count = await chatService.markAsRead(userA._id.toString(), userB._id.toString());
      expect(count).toBe(0);
    });
  });
});
