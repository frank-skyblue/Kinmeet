import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { DeviceSubscription, WEB_PUSH_CHANNEL } from '../../models/DeviceSubscription';

const sendEachMock = vi.fn();

vi.mock('firebase-admin', () => ({
    default: {
        initializeApp: vi.fn(() => ({ name: 'test-app' })),
        credential: { cert: vi.fn() },
        messaging: vi.fn(() => ({
            sendEach: sendEachMock,
        })),
    },
}));

const FIREBASE_ACCOUNT = {
    type: 'service_account',
    project_id: 'test',
    private_key: 'dummy',
    client_email: 'test@test.iam.gserviceaccount.com',
};

// Mutable so a test can turn Firebase off or blank the app URL, as a real deployment might.
const envMock = vi.hoisted(() => ({
    FIREBASE_SERVICE_ACCOUNT_JSON: null as Record<string, unknown> | null,
    WEB_APP_URL: 'https://app.example.com',
}));

vi.mock('../../config/env', () => envMock);

import { webPushChannel } from '../../services/notifications/webPushChannel';

describe('webPushChannel', () => {
    beforeEach(async () => {
        envMock.FIREBASE_SERVICE_ACCOUNT_JSON = FIREBASE_ACCOUNT;
        envMock.WEB_APP_URL = 'https://app.example.com';
        sendEachMock.mockReset();
        sendEachMock.mockResolvedValue({
            successCount: 1,
            failureCount: 0,
            responses: [{ success: true }],
        });

        await DeviceSubscription.deleteMany({});
    });

    it('sends FCM messages for stored web_push tokens', async () => {
        const userId = new mongoose.Types.ObjectId();
        await DeviceSubscription.create({
            userId,
            channel: WEB_PUSH_CHANNEL,
            token: 'fake-fcm-token',
        });

        await webPushChannel.sendToUser(userId.toString(), {
            receiverUserId: userId.toString(),
            senderUserId: '507f1f77bcf86cd799439012',
            messageId: '507f1f77bcf86cd799439013',
            senderDisplayName: 'Test Sender',
        });

        expect(sendEachMock).toHaveBeenCalledTimes(1);
        const payload = sendEachMock.mock.calls[0]![0] as Array<{
            token: string;
            data: Record<string, string>;
        }>;
        expect(payload[0]!.token).toBe('fake-fcm-token');
        expect(payload[0]!.data.type).toBe('chat_message');
        expect(payload[0]!.data.clickPath).toBe('/chat/507f1f77bcf86cd799439012');
    });

    it('removes invalid registration tokens', async () => {
        const userId = new mongoose.Types.ObjectId();
        await DeviceSubscription.create({
            userId,
            channel: WEB_PUSH_CHANNEL,
            token: 'bad-token',
        });

        sendEachMock.mockResolvedValue({
            successCount: 0,
            failureCount: 1,
            responses: [
                {
                    success: false,
                    error: {
                        code: 'messaging/registration-token-not-registered',
                        message: 'not registered',
                    },
                },
            ],
        });

        await webPushChannel.sendToUser(userId.toString(), {
            receiverUserId: userId.toString(),
            senderUserId: '507f1f77bcf86cd799439012',
            messageId: '507f1f77bcf86cd799439013',
            senderDisplayName: 'Test Sender',
        });

        const remaining = await DeviceSubscription.countDocuments();
        expect(remaining).toBe(0);
    });

    it('sends a general push with a replace-in-place tag and click path', async () => {
        const userId = new mongoose.Types.ObjectId();
        await DeviceSubscription.create({ userId, channel: WEB_PUSH_CHANNEL, token: 'fake-fcm-token' });

        const reached = await webPushChannel.sendPush(userId.toString(), {
            title: 'KinMeet',
            body: '2 new people from France joined near you',
            clickPath: '/discover',
            tag: 'kinmeet-new-people',
            data: { type: 'new_people_nearby' },
        });

        expect(reached).toBe(1);

        const [message] = sendEachMock.mock.calls[0]![0] as Array<{
            notification: { body: string };
            data: Record<string, string>;
            webpush: { notification: { tag: string }; fcmOptions: { link: string } };
        }>;
        expect(message!.notification.body).toBe('2 new people from France joined near you');
        expect(message!.data).toEqual({ type: 'new_people_nearby', clickPath: '/discover', tag: 'kinmeet-new-people' });
        expect(message!.webpush.notification.tag).toBe('kinmeet-new-people');
        expect(message!.webpush.fcmOptions.link).toBe('https://app.example.com/discover');
    });

    it('reports 0 devices reached when the user has none', async () => {
        const reached = await webPushChannel.sendPush(new mongoose.Types.ObjectId().toString(), {
            title: 'KinMeet',
            body: '1 new person from France joined near you',
            clickPath: '/discover',
        });

        expect(reached).toBe(0);
        expect(sendEachMock).not.toHaveBeenCalled();
    });

    it('sends nothing and reports 0 when Firebase is not configured', async () => {
        const userId = new mongoose.Types.ObjectId();
        await DeviceSubscription.create({ userId, channel: WEB_PUSH_CHANNEL, token: 'fake-fcm-token' });
        envMock.FIREBASE_SERVICE_ACCOUNT_JSON = null;

        const reached = await webPushChannel.sendPush(userId.toString(), {
            title: 'KinMeet',
            body: 'Hi',
            clickPath: '/discover',
        });

        expect(reached).toBe(0);
        expect(sendEachMock).not.toHaveBeenCalled();
        expect(await DeviceSubscription.countDocuments()).toBe(1);
    });

    it('omits the click link when the app URL is blank', async () => {
        const userId = new mongoose.Types.ObjectId();
        await DeviceSubscription.create({ userId, channel: WEB_PUSH_CHANNEL, token: 'fake-fcm-token' });
        envMock.WEB_APP_URL = '';

        await webPushChannel.sendPush(userId.toString(), {
            title: 'KinMeet',
            body: 'Hi',
            clickPath: '/discover',
        });

        const [message] = sendEachMock.mock.calls[0]![0] as Array<Record<string, unknown>>;
        expect(message).not.toHaveProperty('webpush');
    });

    it('keeps the replace-in-place tag but omits the link when the app URL is blank', async () => {
        const userId = new mongoose.Types.ObjectId();
        await DeviceSubscription.create({ userId, channel: WEB_PUSH_CHANNEL, token: 'fake-fcm-token' });
        envMock.WEB_APP_URL = '';

        await webPushChannel.sendPush(userId.toString(), {
            title: 'KinMeet',
            body: 'Hi',
            clickPath: '/discover',
            tag: 'kinmeet-new-people',
        });

        const [message] = sendEachMock.mock.calls[0]![0] as Array<{
            webpush: { notification: { tag: string }; fcmOptions?: { link: string } };
        }>;
        expect(message!.webpush.notification.tag).toBe('kinmeet-new-people');
        expect(message!.webpush.fcmOptions).toBeUndefined();
    });

    it('keeps the token and logs when FCM fails for another reason', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const userId = new mongoose.Types.ObjectId();
        await DeviceSubscription.create({ userId, channel: WEB_PUSH_CHANNEL, token: 'busy-token' });
        sendEachMock.mockResolvedValue({
            successCount: 0,
            failureCount: 1,
            responses: [{
                success: false,
                error: { code: 'messaging/internal-error', message: 'try again later' },
            }],
        });

        const reached = await webPushChannel.sendPush(userId.toString(), {
            title: 'KinMeet',
            body: 'Hi',
            clickPath: '/discover',
        });

        expect(reached).toBe(0);
        expect(error).toHaveBeenCalledWith(
            '[webPushChannel] FCM send error:',
            'messaging/internal-error',
            'try again later',
        );
        expect(await DeviceSubscription.countDocuments()).toBe(1);
    });

    it('forgets only the rejected device when a user has several', async () => {
        const userId = new mongoose.Types.ObjectId();
        await DeviceSubscription.create({ userId, channel: WEB_PUSH_CHANNEL, token: 'phone-token' });
        await DeviceSubscription.create({ userId, channel: WEB_PUSH_CHANNEL, token: 'laptop-token' });
        sendEachMock.mockResolvedValue({
            successCount: 1,
            failureCount: 1,
            responses: [
                { success: true },
                {
                    success: false,
                    error: { code: 'messaging/invalid-registration-token', message: 'bad token' },
                },
            ],
        });

        const reached = await webPushChannel.sendPush(userId.toString(), {
            title: 'KinMeet',
            body: 'Hi',
            clickPath: '/discover',
        });

        expect(reached).toBe(1);
        const remaining = await DeviceSubscription.find({ userId }).lean();
        expect(remaining.map((sub) => sub.token)).toEqual(['phone-token']);
    });
});
