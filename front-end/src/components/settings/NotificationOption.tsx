import { type ReactNode } from 'react';
import ToggleSwitch from '../common/ToggleSwitch';

interface NotificationOptionProps {
	heading: string;
	description: string;
	icon: ReactNode;
	checked: boolean;
	onChange: (checked: boolean) => void;
	disabled?: boolean;
}

export default function NotificationOption({
	heading,
	description,
	icon,
	checked,
	onChange,
	disabled,
}: NotificationOptionProps) {

	return (
		<>
			<div className="flex items-center justify-between">
				<div className="flex items-center justify-start">
					<div className="flex">{icon}</div>
					<div className="ml-4">
						<h3 className="font-bold">{heading}</h3>
						<p className="inline-block pt-1 text-foreground text-sm">
							{description}
						</p>
					</div>
				</div>

				<div>
					<ToggleSwitch
						checked={checked}
						onChange={onChange}
						label={heading}
						describedBy={description}
						disabled={disabled}
					/>
				</div>
			</div>
		</>
	);
}
