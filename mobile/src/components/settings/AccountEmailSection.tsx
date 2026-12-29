import { useState } from 'react';
import { FormField } from '../common/FormField';
import { PasswordField } from '../common/PasswordField';
import { useAuth } from '../../contexts/useAuth';
import { settingsAPI } from '../../services/api';
import { getErrorMessage } from '../../utils/error';
import { AccountSection } from './AccountSection';

/** Port of the web AccountEmailSection: needs the current password. */
export const AccountEmailSection = () => {
  const { user, updateUser } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');

  const reset = () => {
    setNewEmail('');
    setCurrentPassword('');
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
    setIsSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await settingsAPI.changeEmail({ newEmail, currentPassword });
      // The server answers with the normalized address; keep the stored session in step.
      if (response.email) await updateUser({ email: response.email });
      reset();
      setIsEditing(false);
      setSuccess('Email updated successfully.');
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Failed to update email'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AccountSection
      title="Email Address"
      summary={user?.email ?? '—'}
      actionLabel="Edit"
      actionAccessibilityLabel="Edit email address"
      isEditing={isEditing}
      onEdit={handleEdit}
      onCancel={handleCancel}
      onSave={() => void handleSave()}
      isSaving={isSaving}
      canSave={newEmail.trim().length > 0 && currentPassword.length > 0}
      success={success}
      error={error}
    >
      <FormField
        label="New email address"
        value={newEmail}
        onChangeText={setNewEmail}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
      />
      <PasswordField label="Current password" value={currentPassword} onChangeText={setCurrentPassword} />
    </AccountSection>
  );
};
