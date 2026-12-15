import { useState, type ReactNode } from 'react';
import NotificationOption from './NotificationOption';
import {
	NOTIFICATION_PREFERENCES_MESSAGES,
	useNotificationPreferences,
} from '../../hooks/useNotificationPreferences';
import type { AlertChannel, NotificationPreferenceType } from '../../types';

export interface NotificationOptionItem {
	key: NotificationPreferenceType;
	heading: string;
	description: string;
	icon: ReactNode;
}

interface NotificationOptionsListProps {
	channel: AlertChannel;
	items: readonly NotificationOptionItem[];
	/** Extra rows shown after the switches, such as the always-on security alerts. */
	footerItem?: ReactNode;
}

type Status =
	| { kind: 'saved' }
	| { kind: 'error'; message: string; retry?: () => void };

export default function NotificationOptionsList({
	channel,
	items,
	footerItem,
}: NotificationOptionsListProps) {
	const { preferences, isLoading, loadError, reload, saving, setChannel } =
		useNotificationPreferences();
	const [status, setStatus] = useState<Status | null>(null);

	async function change(type: NotificationPreferenceType, enabled: boolean) {
		setStatus(null);
		const result = await setChannel(type, channel, enabled);
		if (result.ok) {
			setStatus({ kind: 'saved' });
		} else {
			setStatus({
				kind: 'error',
				message: result.message,
				retry: result.retryable ? () => void change(type, enabled) : undefined,
			});
		}
	}

	if (loadError) {
		return (
			<div className="border border-border rounded-kin-sm shadow-kin-soft px-4 py-5">
				<div role="alert" className="text-sm text-foreground">
					{loadError}{' '}
					<button
						type="button"
						onClick={() => void reload()}
						className="font-semibold text-primary underline cursor-pointer"
					>
						Try again
					</button>
				</div>
			</div>
		);
	}

	return (
		<>
			<div className="border border-border rounded-kin-sm shadow-kin-soft px-4 py-5">
				<ul>
					{items.map((item) => (
						<li
							key={item.key}
							className="px-2 py-5 border-t border-border first:mt-0 first:border-none first:pt-2 last:pb-2"
						>
							<NotificationOption
								heading={item.heading}
								description={item.description}
								icon={item.icon}
								checked={preferences[item.key][channel]}
								disabled={
									isLoading || Boolean(saving[`${item.key}.${channel}`])
								}
								onChange={(checked) => void change(item.key, checked)}
							/>
						</li>
					))}
					{footerItem}
				</ul>
			</div>

			<p className="mt-2 text-sm text-muted">
				Changes save automatically to your account.
			</p>

			<div role="status" aria-live="polite" className="mt-2 min-h-5 text-sm">
				{isLoading && (
					<span className="text-muted">Loading your settings…</span>
				)}
				{status?.kind === 'saved' && (
					<span className="text-muted">
						{NOTIFICATION_PREFERENCES_MESSAGES.saved}
					</span>
				)}
			</div>
			{status?.kind === 'error' && (
				<div
					role="alert"
					className="bg-kin-coral-50 border border-kin-coral-200 text-kin-coral-700 px-3 py-2 rounded-kin text-sm"
				>
					{status.message}{' '}
					{status.retry && (
						<button
							type="button"
							onClick={status.retry}
							className="font-semibold underline cursor-pointer"
						>
							Retry
						</button>
					)}
				</div>
			)}
		</>
	);
}
