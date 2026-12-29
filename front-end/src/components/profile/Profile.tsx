import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { blockAPI, getPhotoUrl, profileAPI } from '../../services/api';
import { useAuth } from '../../contexts/useAuth';
import { getErrorMessage } from '../../utils/error';
import type { UserProfile } from '../../types';
import ReportUserModal from '../common/ReportUserModal';
import FullProfileView from './FullProfileView';
import ProfileEditForm from './ProfileEditForm';
import ProfilePictureModal from '../common/ProfilePictureModal';

const Profile: React.FC = () => {
	const { userId: routeUserId } = useParams<{ userId: string }>();
	const { user, isLoading: authLoading } = useAuth();
	const [profile, setProfile] = useState<UserProfile | null>(null);
	const [isLoading, setIsLoading] = useState(true);
	const [error, setError] = useState('');
	const [isEditing, setIsEditing] = useState(false);
	const [isReportOpen, setIsReportOpen] = useState(false);
	const navigate = useNavigate();
	const showManageActions =
		routeUserId === undefined ||
		(user?.id !== undefined && routeUserId === user.id);

	const [isProfilePictureOpen, setIsProfilePictureOpen] = useState(false);

	function onProfilePictureClick() {
		setIsProfilePictureOpen((current) => !current);
	}

	useEffect(() => {
		setIsEditing(false);
	}, [routeUserId]);

	useEffect(() => {
		if (authLoading) return;
		void loadProfile();
	}, [authLoading, routeUserId, user?.id]);

	const loadProfile = async () => {
		try {
			setIsLoading(true);
			setError('');
			const loadOwn =
				routeUserId === undefined ||
				(user?.id !== undefined && routeUserId === user.id);
			const response = loadOwn
				? await profileAPI.getProfile()
				: await profileAPI.getUserProfile(routeUserId!);
			if (response.success) {
				setProfile(response.user);
			}
		} catch (err: unknown) {
			setError(getErrorMessage(err, 'Failed to load profile'));
		} finally {
			setIsLoading(false);
		}
	};

	const handleBlock = async () => {
		if (!profile) return;

		const ok = window.confirm(
			`Block ${profile.firstName}? They won’t be able to message you or see you in Discover, ` +
				'and they’ll be removed from your kins. You can unblock them in Settings & Privacy.',
		);
		if (!ok) return;

		setError('');
		try {
			await blockAPI.blockUser(profile._id);
			navigate('/discover');
		} catch (err: unknown) {
			setError(getErrorMessage(err, `Failed to block ${profile.firstName}`));
		}
	};

	if (authLoading || isLoading) {
		return (
			<div className="h-full flex items-center justify-center bg-canvas">
				<div className="text-center">
					<div className="animate-spin rounded-full h-16 w-16 border-b-2 border-kin-coral mx-auto mb-4"></div>
					<p className="text-foreground font-inter">Loading profile...</p>
				</div>
			</div>
		);
	}

	if (error && !profile) {
		return (
			<div className="h-full flex items-center justify-center bg-canvas">
				<div className="text-center">
					<p className="text-kin-coral-700 font-inter">{error}</p>
				</div>
			</div>
		);
	}

	if (!profile) {
		return null;
	}

	if (isEditing && showManageActions) {
		return (
			<ProfileEditForm
				profile={profile}
				onSave={(updated) => {
					setProfile(updated);
					setIsEditing(false);
				}}
				onCancel={() => setIsEditing(false)}
			/>
		);
	}

	const expandedPhoto = profile.photoFull || profile.photo;
	return (
		<>
			{error && (
				<div className="bg-canvas px-4 pt-4">
					<div className="max-w-3xl mx-auto">
						<p
							role="alert"
							className="rounded-kin border border-kin-coral-200 bg-kin-coral-50 px-4 py-2 font-inter text-sm text-kin-coral-700"
						>
							{error}
						</p>
					</div>
				</div>
			)}

			{isProfilePictureOpen && (
				<ProfilePictureModal
					imageSource={expandedPhoto ? getPhotoUrl(expandedPhoto) : undefined}
					initial={profile.firstName.charAt(0)}
					onClose={() => setIsProfilePictureOpen(false)}
				/>
			)}

			<FullProfileView
				profile={profile}
				onEdit={() => setIsEditing(true)}
				showManageActions={showManageActions}
				onBlock={showManageActions ? undefined : () => void handleBlock()}
				onReport={showManageActions ? undefined : () => setIsReportOpen(true)}
				onProfileOpen={onProfilePictureClick}
			/>

			<ReportUserModal
				isOpen={isReportOpen}
				userId={profile._id}
				displayName={profile.firstName}
				onClose={() => setIsReportOpen(false)}
				onBlocked={() => navigate('/discover')}
			/>
		</>
	);
};

export default Profile;
