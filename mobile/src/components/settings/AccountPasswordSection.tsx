import { useState } from 'react';
import { PasswordField } from '../common/PasswordField';
import { PASSWORD_HINT } from '../../constants/validation';
import { settingsAPI } from '../../services/api';
import { getErrorMessage } from '../../utils/error';
import { AccountSection } from './AccountSection';

/** Port of the web AccountPasswordSection. The server checks the password rules. */
export const AccountPasswordSection = () => {
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const reset = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError(null);
  };

  const handleEdit = () => {
    reset();
    setSuccess(null);
    setIsEditing(true);
  };

  const handleCancel = () => {
    reset();
    setIsEditing(false);
  };

  const handleSave = async () => {
    if (isSaving) return;
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match');
      return;
    }
    setIsSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await settingsAPI.changePassword({ currentPassword, newPassword });
      reset();
      setIsEditing(false);
      setSuccess('Password updated successfully.');
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Failed to update password'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AccountSection
      title="Change Password"
      summary="Update the password for your KinMeet account."
      actionLabel="Change"
      actionAccessibilityLabel="Change password"
      isEditing={isEditing}
      onEdit={handleEdit}
      onCancel={handleCancel}
      onSave={() => void handleSave()}
      isSaving={isSaving}
      canSave={currentPassword.length > 0 && newPassword.length > 0 && confirmPassword.length > 0}
      success={success}
      error={error}
    >
      <PasswordField label="Current password" value={currentPassword} onChangeText={setCurrentPassword} />
      <PasswordField
        label="New password"
        value={newPassword}
        onChangeText={setNewPassword}
        autoComplete="new-password"
        helperText={PASSWORD_HINT}
      />
      <PasswordField
        label="Confirm new password"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        autoComplete="new-password"
      />
    </AccountSection>
  );
};
