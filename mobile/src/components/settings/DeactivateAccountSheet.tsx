import { useState } from 'react';
import { Text } from 'react-native';
import { PasswordField } from '../common/PasswordField';
import { useAuth } from '../../contexts/useAuth';
import { settingsAPI } from '../../services/api';
import { getErrorMessage } from '../../utils/error';
import { ConfirmSheet } from './ConfirmSheet';

type DeactivateAccountSheetProps = {
  isOpen: boolean;
  onClose: () => void;
};

/** Port of the web DeactivateAccountModal. On success this device is signed out. */
export const DeactivateAccountSheet = ({ isOpen, onClose }: DeactivateAccountSheetProps) => {
  const { endSessionAfterDeactivation } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [error, setError] = useState('');

  const handleClose = () => {
    setCurrentPassword('');
    setError('');
    onClose();
  };

  const handleDeactivate = async () => {
    if (!currentPassword || isDeactivating) return;
    setIsDeactivating(true);
    setError('');
    try {
      await settingsAPI.deactivateAccount(currentPassword);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Failed to deactivate account'));
      setIsDeactivating(false);
      return;
    }
    // Every device's token is now revoked. Signing out unmounts this sheet with the app, and
    // the login screen shows how to come back.
    await endSessionAfterDeactivation();
  };

  return (
    <ConfirmSheet
      isOpen={isOpen}
      title="Deactivate Account"
      onClose={handleClose}
      confirmLabel="Deactivate"
      confirmLoadingLabel="Deactivating..."
      onConfirm={() => void handleDeactivate()}
      isBusy={isDeactivating}
      canConfirm={currentPassword.length > 0}
      error={error}
    >
      <Text className="mb-3 text-base text-kin-navy">
        Taking a break? Deactivating your account hides your profile and pauses notifications. Your
        information will be saved, and you can reactivate your account whenever you’re ready.
      </Text>
      <Text className="mb-4 text-sm text-kin-navy">
        Deactivation is temporary and is not the same as deleting your account. Your kins, messages,
        and profile stay saved. To permanently remove your data, use Delete Account instead.
      </Text>
      <PasswordField label="Current password" value={currentPassword} onChangeText={setCurrentPassword} />
    </ConfirmSheet>
  );
};
