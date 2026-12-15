import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { notificationsAPI } from '../services/api';
import { registerWebPushForCurrentUser } from '../services/pushNotifications';
import type {
	AlertChannel,
	ChannelPreferences,
	NotificationPreferences,
	NotificationPreferenceType,
} from '../types';

export const NOTIFICATION_PREFERENCES_MESSAGES = {
	saved: 'Preferences updated.',
	saveFailed: "Couldn't save your change. Please try again.",
	loadFailed: "Couldn't load your notification settings.",
	pushDenied:
		'Notifications are blocked for KinMeet in this browser. Allow them in your browser settings, then try again.',
	pushUnsupported: "Push notifications aren't available in this browser.",
} as const;

export type SaveResult =
	| { ok: true }
	/** `retryable` is false when trying again can't help (the browser has no push support). */
	| { ok: false; message: string; retryable: boolean };

const OFF: ChannelPreferences = { email: false, push: false };

const DEFAULT_PREFERENCES: NotificationPreferences = {
	newPeopleNearby: OFF,
	newMessages: OFF,
	connectionRequests: OFF,
	acceptedRequests: OFF,
	communityUpdates: OFF,
};

const keyOf = (type: NotificationPreferenceType, channel: AlertChannel) =>
	`${type}.${channel}`;

/**
 * Email and push switches for all five notification categories, stored on the server.
 *
 * `setChannel` shows the change at once and saves it. If the save fails, only that switch goes
 * back to its previous value. Turning push on first asks the browser for permission and
 * registers this device; push is never shown as on when the browser refused.
 */
export const useNotificationPreferences = () => {
	const [preferences, setPreferences] =
		useState<NotificationPreferences>(DEFAULT_PREFERENCES);
	const [isLoading, setIsLoading] = useState(true);
	const [loadError, setLoadError] = useState('');
	const [saving, setSaving] = useState<Record<string, boolean>>({});
	const savedRef = useRef<NotificationPreferences>(DEFAULT_PREFERENCES);

	const load = useCallback(async () => {
		setIsLoading(true);
		setLoadError('');
		try {
			const response = await notificationsAPI.getPreferences();
			savedRef.current = response.preferences;
			setPreferences(response.preferences);
		} catch {
			setLoadError(NOTIFICATION_PREFERENCES_MESSAGES.loadFailed);
		} finally {
			setIsLoading(false);
		}
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	const setChannel = useCallback(
		async (
			type: NotificationPreferenceType,
			channel: AlertChannel,
			enabled: boolean,
		): Promise<SaveResult> => {
			const savingKey = keyOf(type, channel);
			const revert = () =>
				setPreferences((prev) => ({
					...prev,
					[type]: { ...prev[type], [channel]: savedRef.current[type][channel] },
				}));

			setSaving((prev) => ({ ...prev, [savingKey]: true }));
			setPreferences((prev) => ({
				...prev,
				[type]: { ...prev[type], [channel]: enabled },
			}));
			try {
				if (channel === 'push' && enabled) {
					const registration = await registerWebPushForCurrentUser();
					if (registration !== 'registered') {
						revert();
						return registration === 'denied'
							? {
									ok: false,
									message: NOTIFICATION_PREFERENCES_MESSAGES.pushDenied,
									retryable: true,
								}
							: {
									ok: false,
									message: NOTIFICATION_PREFERENCES_MESSAGES.pushUnsupported,
									retryable: false,
								};
					}
				}

				const response = await notificationsAPI.updatePreferences({
					[type]: { [channel]: enabled },
				});
				const saved = response.preferences[type][channel];
				savedRef.current = {
					...savedRef.current,
					[type]: { ...savedRef.current[type], [channel]: saved },
				};
				// Only this switch: another switch may have a save of its own in flight.
				setPreferences((prev) => ({
					...prev,
					[type]: { ...prev[type], [channel]: saved },
				}));
				return { ok: true };
			} catch (err: unknown) {
				revert();
				// 409: the server has no device to push to; its message says what to do.
				const conflict =
					axios.isAxiosError(err) && err.response?.status === 409
						? (err.response.data as { message?: string } | undefined)?.message
						: undefined;
				return {
					ok: false,
					message: conflict ?? NOTIFICATION_PREFERENCES_MESSAGES.saveFailed,
					retryable: true,
				};
			} finally {
				setSaving((prev) => ({ ...prev, [savingKey]: false }));
			}
		},
		[],
	);

	return {
		preferences,
		isLoading,
		loadError,
		reload: load,
		saving,
		setChannel,
	};
};
