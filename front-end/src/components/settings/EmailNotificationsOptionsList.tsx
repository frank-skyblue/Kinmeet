import NotificationOptionsList, { type NotificationOptionItem } from './NotificationOptionsList';

const emailNotificationsList: readonly NotificationOptionItem[] = [
	{
		key: 'newMessages',
		heading: 'New messages',
		description: 'When someone sends you a message',
		icon: (
			<>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					className="h-5 w-5"
					aria-hidden
				>
					<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
				</svg>
			</>
		),
	},
	{
		key: 'connectionRequests',
		heading: 'Connection requests',
		description: 'When someone wants to connect',
		icon: (
			<>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					className="h-5 w-5"
					aria-hidden
				>
					<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
					<circle cx="8.5" cy="7" r="4"></circle>
					<line x1="20" y1="8" x2="20" y2="14"></line>
					<line x1="23" y1="11" x2="17" y2="11"></line>
				</svg>
			</>
		),
	},
	{
		key: 'acceptedRequests',
		heading: 'Accepted connection requests',
		description: 'When someone accepts your request',
		icon: (
			<>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					className="h-5 w-5"
					aria-hidden
				>
					<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
					<circle cx="8.5" cy="7" r="4"></circle>
					<polyline points="17 11 19 13 23 9"></polyline>
				</svg>
			</>
		),
	},
	{
		key: 'newPeopleNearby',
		heading: 'New people nearby',
		description: 'When someone from your home country joins near you',
		icon: (
			<>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					className="h-5 w-5"
					aria-hidden
				>
					<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
					<circle cx="9" cy="7" r="4"></circle>
					<path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
					<path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
				</svg>
			</>
		),
	},
	{
		key: 'communityUpdates',
		heading: 'Community updates',
		description: 'Community news and KinMeet announcements',
		icon: (
			<>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					className="h-5 w-5"
					aria-hidden
				>
					<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
					<path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
				</svg>
			</>
		),
	},
];

const securityAlertsItem = (
	<li className="px-2 py-5 border-t border-border first:mt-0 first:border-none first:pt-2 last:pb-2">
		<div className="flex items-center justify-between">
			<div>
				<h3 className="font-bold">Essential security alerts</h3>
				<p className="inline-block pt-1 text-foreground text-sm">
					Important account and sign-in alerts
				</p>
			</div>

			<div>
				<span className="text-sm font-semibold">Always on</span>
			</div>
		</div>
	</li>
);

export default function EmailNotificationsOptionsList() {
	return (
		<NotificationOptionsList
			channel="email"
			items={emailNotificationsList}
			footerItem={securityAlertsItem}
		/>
	);
}
