import { AppError } from '../middleware/errorHandler';
import { DeviceSubscription, WEB_PUSH_CHANNEL } from '../models/DeviceSubscription';
import { User, type ChannelPreferences, type NotificationPreferences } from '../models/User';

export const NO_PUSH_DEVICE_MESSAGE = 'Turn on notifications on this device first.';

/** Every notification type a user can switch on or off. */
export const NOTIFICATION_TYPES = [
    'newPeopleNearby',
    'newMessages',
    'connectionRequests',
    'acceptedRequests',
    'communityUpdates',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export type NotificationPreferencesView = Record<NotificationType, ChannelPreferences>;

type ChannelChanges = Partial<ChannelPreferences>;

/** Only the types and channels named are changed. */
export type NotificationPreferenceChanges = Partial<Record<NotificationType, ChannelChanges>>;

const channelsOf = (prefs: Partial<ChannelPreferences> | undefined): ChannelPreferences => ({
    email: Boolean(prefs?.email),
    push: Boolean(prefs?.push),
});

const toView = (prefs: NotificationPreferences | undefined): NotificationPreferencesView => ({
    newPeopleNearby: channelsOf(prefs?.newPeopleNearby),
    newMessages: channelsOf(prefs?.newMessages),
    connectionRequests: channelsOf(prefs?.connectionRequests),
    acceptedRequests: channelsOf(prefs?.acceptedRequests),
    communityUpdates: channelsOf(prefs?.communityUpdates),
});

const loadPreferences = async (userId: string): Promise<NotificationPreferences | undefined> => {
    const user = await User.findById(userId).select('notificationPreferences');
    if (!user) throw new AppError(404, 'User not found');
    return user.notificationPreferences;
};

export const notificationPreferencesService = {
    get: async (userId: string): Promise<NotificationPreferencesView> =>
        toView(await loadPreferences(userId)),

    /**
     * Saves only the types and channels named in `changes`, so two places editing at once
     * (Discover and Settings, or two tabs) never overwrite each other's choice.
     */
    update: async (
        userId: string,
        changes: NotificationPreferenceChanges,
    ): Promise<NotificationPreferencesView> => {
        const named = NOTIFICATION_TYPES.filter((type) => changes[type] !== undefined);

        // Push is only "on" when something can receive it: the browser registers a device first.
        const pushesOn = named.some((type) => changes[type]?.push === true);
        const hasDevice = pushesOn
            ? await DeviceSubscription.exists({ userId, channel: WEB_PUSH_CHANNEL })
            : true;
        if (!hasDevice) throw new AppError(409, NO_PUSH_DEVICE_MESSAGE);

        const current = await loadPreferences(userId);
        const $set: Record<string, unknown> = {};

        for (const type of named) {
            const change = changes[type]!;
            for (const channel of ['email', 'push'] as const) {
                if (change[channel] !== undefined) {
                    $set[`notificationPreferences.${type}.${channel}`] = change[channel];
                }
            }

            // New people alerts skip arrivals from before alerts were turned on; record it
            // once per type, when it goes from fully off to on.
            const before = current?.[type];
            const wasOff = !before?.email && !before?.push;
            const turnsOn = change.email === true || change.push === true;
            if (wasOff && turnsOn) {
                $set[`notificationPreferences.${type}.since`] = new Date();
            }
        }

        const updated = await User.findByIdAndUpdate(userId, { $set }, { new: true })
            .select('notificationPreferences');
        if (!updated) throw new AppError(404, 'User not found');
        return toView(updated.notificationPreferences);
    },
};
