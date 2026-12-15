import { WEB_APP_URL } from '../config/env';
import { ACTIVE_ACCOUNT_FILTER, User, type NotificationPreferences } from '../models/User';
import { EMAIL_BATCH_LIMIT, emailService } from './emailService';
import type { NotificationType } from './notificationPreferencesService';
import {
    describeChatMessage,
    type ChatNotificationEnvelope,
} from './notifications/types';
import { webPushChannel } from './notifications/webPushChannel';
import type { Types } from 'mongoose';

const PUSH_CONCURRENCY = 20;

const CONNECTION_REQUEST_TAG = 'kinmeet-connection-request';
const ACCEPTED_REQUEST_TAG = 'kinmeet-accepted-request';
const COMMUNITY_UPDATE_TAG = 'kinmeet-community-update';

interface Recipient {
    _id: Types.ObjectId;
    email: string;
    firstName: string;
    notificationPreferences?: NotificationPreferences;
}

export interface ConnectionRequestNotification {
    receiverUserId: string;
    senderUserId: string;
    senderDisplayName: string;
}

export interface AcceptedRequestNotification {
    /** The user who sent the original request; they are the one told it was accepted. */
    senderUserId: string;
    accepterUserId: string;
    accepterDisplayName: string;
}

export interface CommunityUpdateNotification {
    subject: string;
    message: string;
    /** App path the notification opens, e.g. "/discover". Defaults to the app root. */
    link?: string;
}

export interface CommunityUpdateResult {
    /** Subscribers the announcement was emailed to. */
    emails: number;
    /** Subscribers with at least one device that accepted the push. */
    pushes: number;
}

const loadRecipient = async (userId: string): Promise<Recipient | null> =>
    User.findOne({ _id: userId, ...ACTIVE_ACCOUNT_FILTER })
        .select('email firstName notificationPreferences')
        .lean<Recipient>();

/** A deactivated or missing account is not notified: loadRecipient returns null for it. */
const channelsFor = (recipient: Recipient, type: NotificationType) => {
    const prefs = recipient.notificationPreferences?.[type];
    return { email: Boolean(prefs?.email), push: Boolean(prefs?.push) };
};

/** One channel failing must not stop the other, so errors are logged and swallowed. */
const run = async (label: string, job: () => Promise<unknown>): Promise<void> => {
    try {
        await job();
    } catch (err) {
        console.error(`[notificationService] ${label} failed:`, err);
    }
};

const appLink = (path: string) => `${WEB_APP_URL}${path}`;

export const notificationService = {
    /**
     * A chat message the receiver did not see in the app: email and push, whichever
     * `newMessages` has on. Text never leaves the app.
     */
    notifyChatMessage: async (envelope: ChatNotificationEnvelope): Promise<void> => {
        const recipient = await loadRecipient(envelope.receiverUserId);
        if (!recipient) return;

        const channels = channelsFor(recipient, 'newMessages');
        const jobs: Promise<void>[] = [];
        if (channels.push) {
            jobs.push(run('chat push', () =>
                webPushChannel.sendToUser(envelope.receiverUserId, envelope)));
        }
        if (channels.email) {
            jobs.push(run('chat email', () => emailService.sendNewMessageEmail({
                to: recipient.email,
                firstName: recipient.firstName,
                senderName: envelope.senderDisplayName,
                messageType: envelope.messageType,
                chatLink: appLink(`/chat/${envelope.senderUserId}`),
            })));
        }
        await Promise.all(jobs);
    },

    /** Someone sent the receiver a connection request. */
    notifyConnectionRequest: async (event: ConnectionRequestNotification): Promise<void> => {
        const recipient = await loadRecipient(event.receiverUserId);
        if (!recipient) return;

        const channels = channelsFor(recipient, 'connectionRequests');
        const jobs: Promise<void>[] = [];
        if (channels.push) {
            jobs.push(run('connection request push', async () => {
                await webPushChannel.sendPush(event.receiverUserId, {
                    title: 'KinMeet',
                    body: `${event.senderDisplayName} wants to connect with you`,
                    clickPath: '/connections',
                    tag: CONNECTION_REQUEST_TAG,
                    data: { type: 'connection_request', senderId: event.senderUserId },
                });
            }));
        }
        if (channels.email) {
            jobs.push(run('connection request email', () => emailService.sendConnectionRequestEmail({
                to: recipient.email,
                firstName: recipient.firstName,
                senderName: event.senderDisplayName,
                connectionsLink: appLink('/connections'),
            })));
        }
        await Promise.all(jobs);
    },

    /** The receiver accepted the sender's connection request. */
    notifyAcceptedRequest: async (event: AcceptedRequestNotification): Promise<void> => {
        const recipient = await loadRecipient(event.senderUserId);
        if (!recipient) return;

        const channels = channelsFor(recipient, 'acceptedRequests');
        const jobs: Promise<void>[] = [];
        if (channels.push) {
            jobs.push(run('accepted request push', async () => {
                await webPushChannel.sendPush(event.senderUserId, {
                    title: 'KinMeet',
                    body: `${event.accepterDisplayName} accepted your connection request`,
                    clickPath: `/chat/${event.accepterUserId}`,
                    tag: ACCEPTED_REQUEST_TAG,
                    data: { type: 'accepted_request', senderId: event.accepterUserId },
                });
            }));
        }
        if (channels.email) {
            jobs.push(run('accepted request email', () => emailService.sendAcceptedRequestEmail({
                to: recipient.email,
                firstName: recipient.firstName,
                accepterName: event.accepterDisplayName,
                chatLink: appLink(`/chat/${event.accepterUserId}`),
            })));
        }
        await Promise.all(jobs);
    },

    /**
     * One announcement to every active account that turned community updates on.
     * Email goes in Resend batches; push runs with limited concurrency.
     */
    notifyCommunityUpdate: async (
        update: CommunityUpdateNotification,
    ): Promise<CommunityUpdateResult> => {
        const recipients = await User.find({
            ...ACTIVE_ACCOUNT_FILTER,
            $or: [
                { 'notificationPreferences.communityUpdates.email': true },
                { 'notificationPreferences.communityUpdates.push': true },
            ],
        })
            .select('email firstName notificationPreferences')
            .lean<Recipient[]>();

        const withEmail = recipients.filter(
            (recipient) => recipient.notificationPreferences?.communityUpdates?.email,
        );
        const withPush = recipients.filter(
            (recipient) => recipient.notificationPreferences?.communityUpdates?.push,
        );

        let emails = 0;
        for (let i = 0; i < withEmail.length; i += EMAIL_BATCH_LIMIT) {
            const chunk = withEmail.slice(i, i + EMAIL_BATCH_LIMIT);
            try {
                await emailService.sendBatch(chunk.map((recipient) =>
                    emailService.communityUpdateEmail({
                        to: recipient.email,
                        firstName: recipient.firstName,
                        subject: update.subject,
                        message: update.message,
                        link: appLink(update.link ?? '/'),
                    }),
                ));
                emails += chunk.length;
            } catch (err) {
                console.error('[notificationService] community update email batch failed:', err);
            }
        }

        const clickPath = update.link ?? '/';
        let pushes = 0;
        for (let i = 0; i < withPush.length; i += PUSH_CONCURRENCY) {
            const chunk = withPush.slice(i, i + PUSH_CONCURRENCY);
            const results = await Promise.all(chunk.map(async (recipient) => {
                try {
                    const reached = await webPushChannel.sendPush(recipient._id.toString(), {
                        title: 'KinMeet',
                        body: update.subject,
                        clickPath,
                        tag: COMMUNITY_UPDATE_TAG,
                        data: { type: 'community_update' },
                    });
                    return reached > 0 ? 1 : 0;
                } catch (err) {
                    console.error('[notificationService] community update push failed:', err);
                    return 0;
                }
            }));
            pushes += results.reduce<number>((total, reached) => total + reached, 0);
        }

        return { emails, pushes };
    },
};

/** Fire-and-forget trigger; never slows down or fails the request that caused it. */
export const notifyInBackground = (label: string, run: () => Promise<unknown>): void => {
    void run().catch((err) => {
        console.error(`[notificationService] ${label} failed:`, err);
    });
};

/** Text used by chat push, exported for tests and callers that show it themselves. */
export { describeChatMessage };
