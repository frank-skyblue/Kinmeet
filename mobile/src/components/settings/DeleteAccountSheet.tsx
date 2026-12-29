import { useState } from 'react';
import { Text } from 'react-native';
import { FormField } from '../common/FormField';
import { useAuth } from '../../contexts/useAuth';
import { profileAPI } from '../../services/api';
import { getErrorMessage } from '../../utils/error';
import { ConfirmSheet } from './ConfirmSheet';

type DeleteAccountSheetProps = {
  isOpen: boolean;
  onClose: () => void;
};

const CONFIRM_WORD = 'delete';

/** Port of the web DeleteAccountModal: type "delete" to confirm. */
export const DeleteAccountSheet = ({ isOpen, onClose }: DeleteAccountSheetProps) => {
  const { logout } = useAuth();
  const [confirmText, setConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState('');

  const isConfirmed = confirmText.trim().toLowerCase() === CONFIRM_WORD;

  const handleClose = () => {
    setConfirmText('');
    setError('');
    onClose();
  };

  const handleDelete = async () => {
    if (!isConfirmed || isDeleting) return;
    setIsDeleting(true);
    setError('');
    try {
      const response = await profileAPI.deleteProfile();
      if (!response.success) {
        setError(response.message || 'Failed to delete account');
        setIsDeleting(false);
        return;
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Failed to delete account'));
      setIsDeleting(false);
      return;
    }
    await logout();
  };

  return (
    <ConfirmSheet
      isOpen={isOpen}
      title="Delete Account"
      onClose={handleClose}
      confirmLabel="Delete"
      confirmLoadingLabel="Deleting..."
      confirmVariant="danger"
      onConfirm={() => void handleDelete()}
      isBusy={isDeleting}
      canConfirm={isConfirmed}
      error={error}
    >
      <Text className="mb-4 text-base text-kin-navy">
        This action cannot be undone. All your data, kins, and messages will be permanently deleted.
      </Text>
      <FormField
        label="Type delete to confirm"
        value={confirmText}
        onChangeText={setConfirmText}
        placeholder={CONFIRM_WORD}
        autoCapitalize="none"
        autoCorrect={false}
      />
    </ConfirmSheet>
  );
};
