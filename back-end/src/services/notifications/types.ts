import type { MessageType } from '../../models/Message';

export interface ChatNotificationEnvelope {
    receiverUserId: string;
    senderUserId: string;
    messageId: string;
    senderDisplayName: string;
    /** Decides the notification text; text when absent. */
    messageType?: MessageType;
}

export interface NotificationChannel {
    readonly id: string;
    sendToUser(userId: string, envelope: ChatNotificationEnvelope): Promise<void>;
}

/** Names what a chat message holds, for notification text (email and push). */
export const CHAT_MESSAGE_SUBJECTS: Record<MessageType, string> = {
    text: 'a message',
    image: 'a photo',
    voice: 'a voice message',
};

export const describeChatMessage = (
    senderDisplayName: string,
    messageType: MessageType = 'text',
): string => `${senderDisplayName} sent you ${CHAT_MESSAGE_SUBJECTS[messageType]}`;
