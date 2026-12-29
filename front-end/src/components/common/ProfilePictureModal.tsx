import { useLayoutEffect, useRef } from 'react';

interface FunctionProps {
	imageSource?: string;
	initial: string;
	onClose: () => void;
}

export default function ProfilePictureModal({
	imageSource,
	initial,
	onClose,
}: FunctionProps) {
	const dialog = useRef<HTMLDialogElement>(null);
	useLayoutEffect(() => {
		const element = dialog.current!;
		element.showModal();
		return () => element.close();
	}, []);

	return (
		<dialog
			ref={dialog}
			aria-label="Profile picture"
			className="m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-4 pt-18 open:flex items-center justify-center backdrop:bg-overlay"
			onCancel={onClose}
			onClick={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
		>
			<button
				type="button"
				aria-label="Close profile picture"
				className="absolute right-4 top-4 size-11 cursor-pointer rounded-full bg-surface text-4xl text-foreground focus-visible:ring-2 focus-visible:ring-ring"
				onClick={onClose}
			>
				&times;
			</button>
			{imageSource ? (
				<img
					src={imageSource}
					className="max-h-full max-w-full rounded-md bg-surface object-contain"
					alt="Profile Picture"
				/>
			) : (
				<div className="flex size-80 max-h-full max-w-full items-center justify-center rounded-md bg-linear-to-br from-kin-coral to-kin-teal text-[10rem] text-white">
					{initial}
				</div>
			)}
		</dialog>
	);
}
