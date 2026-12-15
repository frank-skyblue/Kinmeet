import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from 'vitest';
import mongoose from 'mongoose';
import { notificationService, notifyInBackground } from '../../services/notificationService';
import { webPushChannel, type WebPushMessage } from '../../services/notifications/webPushChannel';
import { EMAIL_BATCH_LIMIT, emailService, type EmailPayload } from '../../services/emailService';
import { User, type IUser } from '../../models/User';
import { createTestUser } from '../helpers';

type Channels = { email?: boolean; push?: boolean };
type PrefType =
    | 'newPeopleNearby'
    | 'newMessages'
    | 'connectionRequests'
    | 'acceptedRequests'
    | 'communityUpdates';

const setPrefs = async (user: IUser, type: PrefType, channels: Channels) => {
    await User.updateOne({ _id: user._id }, {
        $set: {
            [`notificationPreferences.${type}`]: {
                email: Boolean(channels.email),
                push: Boolean(channels.push),
            },
        },
    });
};

const objectId = () => new mongoose.Types.ObjectId().toString();

const chatEnvelope = (receiverUserId: string) => ({
    receiverUserId,
    senderUserId: objectId(),
    messageId: objectId(),
    senderDisplayName: 'Ada Lovelace',
    messageType: 'text' as const,
});

const pushesSent = (): WebPushMessage[] =>
    sendPush.mock.calls.map(([, message]) => message);

let sendToUser: MockInstance<typeof webPushChannel.sendToUser>;
let sendPush: MockInstance<typeof webPushChannel.sendPush>;
let sendNewMessageEmail: MockInstance<typeof emailService.sendNewMessageEmail>;
let sendConnectionRequestEmail: MockInstance<typeof emailService.sendConnectionRequestEmail>;
let sendAcceptedRequestEmail: MockInstance<typeof emailService.sendAcceptedRequestEmail>;
let sendBatch: MockInstance<typeof emailService.sendBatch>;

describe('notificationService', () => {
    beforeEach(() => {
        sendToUser = vi.spyOn(webPushChannel, 'sendToUser').mockResolvedValue();
        sendPush = vi.spyOn(webPushChannel, 'sendPush').mockResolvedValue(1);
        sendNewMessageEmail = vi.spyOn(emailService, 'sendNewMessageEmail').mockResolvedValue();
        sendConnectionRequestEmail = vi.spyOn(emailService, 'sendConnectionRequestEmail').mockResolvedValue();
        sendAcceptedRequestEmail = vi.spyOn(emailService, 'sendAcceptedRequestEmail').mockResolvedValue();
        sendBatch = vi.spyOn(emailService, 'sendBatch').mockResolvedValue();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('chat messages', () => {
        it('pushes when new message push is on, and does not email', async () => {
            const receiver = await createTestUser({ email: 'push@test.com' });
            await setPrefs(receiver, 'newMessages', { push: true });
            const envelope = chatEnvelope(receiver._id.toString());

            await notificationService.notifyChatMessage(envelope);

            expect(sendToUser).toHaveBeenCalledWith(receiver._id.toString(), envelope);
            expect(sendNewMessageEmail).not.toHaveBeenCalled();
        });

        it('emails when new message email is on, with a link to the chat', async () => {
            const receiver = await createTestUser({ email: 'mail@test.com' });
            await setPrefs(receiver, 'newMessages', { email: true });
            const envelope = chatEnvelope(receiver._id.toString());

            await notificationService.notifyChatMessage(envelope);

            expect(sendNewMessageEmail).toHaveBeenCalledWith({
                to: 'mail@test.com',
                firstName: receiver.firstName,
                senderName: 'Ada Lovelace',
                messageType: 'text',
                chatLink: `http://localhost:5173/chat/${envelope.senderUserId}`,
            });
            expect(sendToUser).not.toHaveBeenCalled();
        });

        it('uses both channels when both are on', async () => {
            const receiver = await createTestUser({ email: 'both@test.com' });
            await setPrefs(receiver, 'newMessages', { email: true, push: true });

            await notificationService.notifyChatMessage(chatEnvelope(receiver._id.toString()));

            expect(sendToUser).toHaveBeenCalledTimes(1);
            expect(sendNewMessageEmail).toHaveBeenCalledTimes(1);
        });

        it('sends nothing when both channels are off', async () => {
            const receiver = await createTestUser({ email: 'off@test.com' });

            await notificationService.notifyChatMessage(chatEnvelope(receiver._id.toString()));

            expect(sendToUser).not.toHaveBeenCalled();
            expect(sendNewMessageEmail).not.toHaveBeenCalled();
        });

        it('skips a deactivated receiver', async () => {
            const receiver = await createTestUser({ email: 'gone@test.com' });
            await setPrefs(receiver, 'newMessages', { email: true, push: true });
            await User.updateOne({ _id: receiver._id }, { accountStatus: 'deactivated' });

            await notificationService.notifyChatMessage(chatEnvelope(receiver._id.toString()));

            expect(sendToUser).not.toHaveBeenCalled();
            expect(sendNewMessageEmail).not.toHaveBeenCalled();
        });

        it('still emails when the push channel fails', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            const receiver = await createTestUser({ email: 'failpush@test.com' });
            await setPrefs(receiver, 'newMessages', { email: true, push: true });
            sendToUser.mockRejectedValueOnce(new Error('FCM down'));

            await notificationService.notifyChatMessage(chatEnvelope(receiver._id.toString()));

            expect(sendNewMessageEmail).toHaveBeenCalledTimes(1);
        });

        it('still pushes when the email channel fails', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            const receiver = await createTestUser({ email: 'failemail@test.com' });
            await setPrefs(receiver, 'newMessages', { email: true, push: true });
            sendNewMessageEmail.mockRejectedValueOnce(new Error('Resend down'));

            await notificationService.notifyChatMessage(chatEnvelope(receiver._id.toString()));

            expect(sendToUser).toHaveBeenCalledTimes(1);
        });

        it('ignores a receiver who no longer exists', async () => {
            await notificationService.notifyChatMessage(chatEnvelope(objectId()));

            expect(sendToUser).not.toHaveBeenCalled();
            expect(sendNewMessageEmail).not.toHaveBeenCalled();
        });
    });

    describe('connection requests', () => {
        const event = (receiverUserId: string) => ({
            receiverUserId,
            senderUserId: objectId(),
            senderDisplayName: 'Grace Hopper',
        });

        it('pushes a tap that opens the connections page', async () => {
            const receiver = await createTestUser({ email: 'req@test.com' });
            await setPrefs(receiver, 'connectionRequests', { push: true });

            await notificationService.notifyConnectionRequest(event(receiver._id.toString()));

            expect(pushesSent()[0]).toMatchObject({
                title: 'KinMeet',
                body: 'Grace Hopper wants to connect with you',
                clickPath: '/connections',
                tag: 'kinmeet-connection-request',
            });
            expect(sendConnectionRequestEmail).not.toHaveBeenCalled();
        });

        it('emails a link to the connections page', async () => {
            const receiver = await createTestUser({ email: 'reqmail@test.com' });
            await setPrefs(receiver, 'connectionRequests', { email: true });

            await notificationService.notifyConnectionRequest(event(receiver._id.toString()));

            expect(sendConnectionRequestEmail).toHaveBeenCalledWith({
                to: 'reqmail@test.com',
                firstName: receiver.firstName,
                senderName: 'Grace Hopper',
                connectionsLink: 'http://localhost:5173/connections',
            });
            expect(sendPush).not.toHaveBeenCalled();
        });

        it('sends nothing when both channels are off', async () => {
            const receiver = await createTestUser({ email: 'reqoff@test.com' });

            await notificationService.notifyConnectionRequest(event(receiver._id.toString()));

            expect(sendPush).not.toHaveBeenCalled();
            expect(sendConnectionRequestEmail).not.toHaveBeenCalled();
        });

        it('uses both channels when both are on', async () => {
            const receiver = await createTestUser({ email: 'reqboth@test.com' });
            await setPrefs(receiver, 'connectionRequests', { email: true, push: true });

            await notificationService.notifyConnectionRequest(event(receiver._id.toString()));

            expect(sendPush).toHaveBeenCalledTimes(1);
            expect(sendConnectionRequestEmail).toHaveBeenCalledTimes(1);
        });

        it('skips a deactivated receiver', async () => {
            const receiver = await createTestUser({ email: 'reqgone@test.com' });
            await setPrefs(receiver, 'connectionRequests', { email: true, push: true });
            await User.updateOne({ _id: receiver._id }, { accountStatus: 'deactivated' });

            await notificationService.notifyConnectionRequest(event(receiver._id.toString()));

            expect(sendPush).not.toHaveBeenCalled();
            expect(sendConnectionRequestEmail).not.toHaveBeenCalled();
        });

        it('still emails when the push channel fails', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            const receiver = await createTestUser({ email: 'reqfailpush@test.com' });
            await setPrefs(receiver, 'connectionRequests', { email: true, push: true });
            sendPush.mockRejectedValueOnce(new Error('FCM down'));

            await notificationService.notifyConnectionRequest(event(receiver._id.toString()));

            expect(sendConnectionRequestEmail).toHaveBeenCalledTimes(1);
        });

        it('ignores a receiver who no longer exists', async () => {
            await notificationService.notifyConnectionRequest(event(objectId()));

            expect(sendPush).not.toHaveBeenCalled();
            expect(sendConnectionRequestEmail).not.toHaveBeenCalled();
        });
    });

    describe('accepted requests', () => {
        const event = (senderUserId: string, accepterUserId: string) => ({
            senderUserId,
            accepterUserId,
            accepterDisplayName: 'Ben Ito',
        });

        it('pushes a tap that opens the new chat', async () => {
            const sender = await createTestUser({ email: 'sender@test.com' });
            const accepter = await createTestUser({ email: 'accepter@test.com' });
            await setPrefs(sender, 'acceptedRequests', { push: true });

            await notificationService.notifyAcceptedRequest(
                event(sender._id.toString(), accepter._id.toString()),
            );

            expect(pushesSent()[0]).toMatchObject({
                body: 'Ben Ito accepted your connection request',
                clickPath: `/chat/${accepter._id.toString()}`,
                tag: 'kinmeet-accepted-request',
            });
            expect(sendAcceptedRequestEmail).not.toHaveBeenCalled();
        });

        it('emails a link to the new chat', async () => {
            const sender = await createTestUser({ email: 'sender2@test.com' });
            const accepter = await createTestUser({ email: 'accepter2@test.com' });
            await setPrefs(sender, 'acceptedRequests', { email: true });

            await notificationService.notifyAcceptedRequest(
                event(sender._id.toString(), accepter._id.toString()),
            );

            expect(sendAcceptedRequestEmail).toHaveBeenCalledWith({
                to: 'sender2@test.com',
                firstName: sender.firstName,
                accepterName: 'Ben Ito',
                chatLink: `http://localhost:5173/chat/${accepter._id.toString()}`,
            });
        });

        it('uses both channels when both are on', async () => {
            const sender = await createTestUser({ email: 'senderboth@test.com' });
            const accepter = await createTestUser({ email: 'accepterboth@test.com' });
            await setPrefs(sender, 'acceptedRequests', { email: true, push: true });

            await notificationService.notifyAcceptedRequest(
                event(sender._id.toString(), accepter._id.toString()),
            );

            expect(sendPush).toHaveBeenCalledTimes(1);
            expect(sendAcceptedRequestEmail).toHaveBeenCalledTimes(1);
        });

        it('skips a deactivated sender', async () => {
            const sender = await createTestUser({ email: 'sendergone@test.com' });
            const accepter = await createTestUser({ email: 'accepterok@test.com' });
            await setPrefs(sender, 'acceptedRequests', { email: true, push: true });
            await User.updateOne({ _id: sender._id }, { accountStatus: 'deactivated' });

            await notificationService.notifyAcceptedRequest(
                event(sender._id.toString(), accepter._id.toString()),
            );

            expect(sendPush).not.toHaveBeenCalled();
            expect(sendAcceptedRequestEmail).not.toHaveBeenCalled();
        });

        it('still pushes when the email channel fails', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            const sender = await createTestUser({ email: 'senderfailmail@test.com' });
            const accepter = await createTestUser({ email: 'accepterfine@test.com' });
            await setPrefs(sender, 'acceptedRequests', { email: true, push: true });
            sendAcceptedRequestEmail.mockRejectedValueOnce(new Error('Resend down'));

            await notificationService.notifyAcceptedRequest(
                event(sender._id.toString(), accepter._id.toString()),
            );

            expect(sendPush).toHaveBeenCalledTimes(1);
        });

        it('ignores a sender who no longer exists', async () => {
            const accepter = await createTestUser({ email: 'accepteronly@test.com' });

            await notificationService.notifyAcceptedRequest(
                event(objectId(), accepter._id.toString()),
            );

            expect(sendPush).not.toHaveBeenCalled();
            expect(sendAcceptedRequestEmail).not.toHaveBeenCalled();
        });
    });

    describe('community updates', () => {
        const update = {
            subject: 'KinMeet turns one',
            message: 'Thanks for being part of the community.',
            link: '/discover',
        };

        it('reaches only the accounts that turned community updates on', async () => {
            const emailSub = await createTestUser({ email: 'mail-sub@test.com' });
            await setPrefs(emailSub, 'communityUpdates', { email: true });
            const pushSub = await createTestUser({ email: 'push-sub@test.com' });
            await setPrefs(pushSub, 'communityUpdates', { push: true });
            const off = await createTestUser({ email: 'off@test.com' });
            const deactivated = await createTestUser({ email: 'gone@test.com' });
            await setPrefs(deactivated, 'communityUpdates', { email: true, push: true });
            await User.updateOne({ _id: deactivated._id }, { accountStatus: 'deactivated' });

            const result = await notificationService.notifyCommunityUpdate(update);

            expect(result).toEqual({ emails: 1, pushes: 1 });

            const [payloads] = sendBatch.mock.calls[0]! as [EmailPayload[]];
            expect(payloads).toHaveLength(1);
            expect(payloads[0]).toMatchObject({
                to: 'mail-sub@test.com',
                subject: 'KinMeet turns one',
            });
            expect(payloads[0]!.html).toContain('Thanks for being part of the community.');

            expect(sendPush).toHaveBeenCalledTimes(1);
            expect(sendPush).toHaveBeenCalledWith(
                pushSub._id.toString(),
                expect.objectContaining({
                    body: 'KinMeet turns one',
                    clickPath: '/discover',
                    tag: 'kinmeet-community-update',
                }),
            );
            expect(JSON.stringify(sendBatch.mock.calls)).not.toContain(off.email);
        });

        it('opens the app root when no link is given', async () => {
            const pushSub = await createTestUser({ email: 'root-push@test.com' });
            await setPrefs(pushSub, 'communityUpdates', { push: true });

            await notificationService.notifyCommunityUpdate({ subject: 'Hello', message: 'News' });

            expect(pushesSent()[0]!.clickPath).toBe('/');
        });

        it('emails an update with no link to the app root', async () => {
            const emailSub = await createTestUser({ email: 'root-mail@test.com' });
            await setPrefs(emailSub, 'communityUpdates', { email: true });

            await notificationService.notifyCommunityUpdate({ subject: 'Hello', message: 'News' });

            const [payloads] = sendBatch.mock.calls[0]! as [EmailPayload[]];
            expect(payloads[0]!.html).toContain('http://localhost:5173/');
        });

        it('does nothing when nobody subscribed', async () => {
            await createTestUser({ email: 'nobody@test.com' });

            const result = await notificationService.notifyCommunityUpdate(update);

            expect(result).toEqual({ emails: 0, pushes: 0 });
            expect(sendBatch).not.toHaveBeenCalled();
            expect(sendPush).not.toHaveBeenCalled();
        });

        it('still pushes when one email batch fails', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            const emailSub = await createTestUser({ email: 'updfailmail@test.com' });
            await setPrefs(emailSub, 'communityUpdates', { email: true });
            const pushSub = await createTestUser({ email: 'updpushok@test.com' });
            await setPrefs(pushSub, 'communityUpdates', { push: true });
            sendBatch.mockRejectedValueOnce(new Error('Resend down'));

            const result = await notificationService.notifyCommunityUpdate(update);

            expect(result).toEqual({ emails: 0, pushes: 1 });
        });

        it('counts only the subscribers whose push was accepted', async () => {
            const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
            const reached = await createTestUser({ email: 'reached@test.com' });
            await setPrefs(reached, 'communityUpdates', { push: true });
            const noDevice = await createTestUser({ email: 'nodevice@test.com' });
            await setPrefs(noDevice, 'communityUpdates', { push: true });
            const failing = await createTestUser({ email: 'pushfails@test.com' });
            await setPrefs(failing, 'communityUpdates', { push: true });
            sendPush.mockImplementation(async (userId: string) => {
                if (userId === failing._id.toString()) throw new Error('FCM down');
                return userId === reached._id.toString() ? 2 : 0;
            });

            const result = await notificationService.notifyCommunityUpdate(update);

            expect(result).toEqual({ emails: 0, pushes: 1 });
            expect(errors).toHaveBeenCalledWith(
                '[notificationService] community update push failed:',
                expect.any(Error),
            );
        });

        it('splits a large audience into Resend batches', async () => {
            const recipients = Array.from({ length: EMAIL_BATCH_LIMIT + 1 }, (_, index) => ({
                email: `batch-${index}@test.com`,
                firstName: 'Sub',
                lastName: 'Scriber',
                accountStatus: 'active',
                notificationPreferences: { communityUpdates: { email: true, push: false } },
            }));
            await User.collection.insertMany(recipients as unknown as never[]);

            const result = await notificationService.notifyCommunityUpdate(update);

            expect(result).toEqual({ emails: EMAIL_BATCH_LIMIT + 1, pushes: 0 });
            const sizes = sendBatch.mock.calls.map(
                ([payloads]) => (payloads as EmailPayload[]).length,
            );
            expect(sizes).toEqual([EMAIL_BATCH_LIMIT, 1]);
        });

        it('pushes to every subscriber past one concurrency chunk', async () => {
            const recipients = Array.from({ length: 21 }, (_, index) => ({
                email: `manypush-${index}@test.com`,
                firstName: 'Sub',
                lastName: 'Scriber',
                accountStatus: 'active',
                notificationPreferences: { communityUpdates: { email: false, push: true } },
            }));
            await User.collection.insertMany(recipients as unknown as never[]);

            const result = await notificationService.notifyCommunityUpdate(update);

            expect(result).toEqual({ emails: 0, pushes: 21 });
            expect(sendPush).toHaveBeenCalledTimes(21);
        });
    });

    describe('notifyInBackground', () => {
        it('logs a failed notification instead of throwing', async () => {
            const error = vi.spyOn(console, 'error').mockImplementation(() => {});

            notifyInBackground('test job', () => Promise.reject(new Error('boom')));
            await new Promise((resolve) => setTimeout(resolve, 0));

            expect(error).toHaveBeenCalledWith(
                '[notificationService] test job failed:',
                expect.any(Error),
            );
        });
    });
});
