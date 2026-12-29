import { useState } from 'react';
import { Text } from 'react-native';
import { FormField } from '../common/FormField';
import { useAuth } from '../../contexts/useAuth';
import { useUsernameAvailability } from '../../hooks/useUsernameAvailability';
import { settingsAPI } from '../../services/api';
import { getErrorMessage } from '../../utils/error';
import { AccountSection } from './AccountSection';

const STATUS_CLASS = {
  available: 'text-green-700',
  checking: 'text-kin-stone-500',
  current: 'text-kin-stone-500',
} as const;

/** Port of the web AccountUsernameSection, with the same live availability check. */
export const AccountUsernameSection = () => {
  const { user, updateUser } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [newUsername, setNewUsername] = useState('');
  // Only checks while editing; the user's current username is recognised as their own.
  const availability = useUsernameAvailability(isEditing ? newUsername : '', user?.username);
  const canSave = availability.status === 'available';

  const handleEdit = () => {
    setNewUsername(user?.username ?? '');
    setError(null);
    setSuccess(null);
    setIsEditing(true);
  };

  const handleCancel = () => {
    setNewUsername('');
    setError(null);
    setIsEditing(false);
  };

  const handleSave = async () => {
    if (!canSave || isSaving) return;
    setIsSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await settingsAPI.changeUsername({ newUsername });
      await updateUser({ username: response.username ?? newUsername });
      setNewUsername('');
      setIsEditing(false);
      setSuccess('Username updated successfully.');
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Failed to update username'));
    } finally {
      setIsSaving(false);
    }
  };

  const statusClass =
    STATUS_CLASS[availability.status as keyof typeof STATUS_CLASS] ?? 'text-kin-coral-700';

  return (
    <AccountSection
      title="Username"
      summary={user?.username ? `@${user.username}` : '—'}
      actionLabel="Edit"
      actionAccessibilityLabel="Edit username"
      isEditing={isEditing}
      onEdit={handleEdit}
      onCancel={handleCancel}
      onSave={() => void handleSave()}
      isSaving={isSaving}
      canSave={canSave}
      success={success}
      error={error}
    >
      <FormField
        label="New username"
        value={newUsername}
        // Usernames are stored lowercase; show them that way as they're typed.
        onChangeText={(value) => setNewUsername(value.toLowerCase())}
        placeholder="3–30 characters: a–z, 0–9, _"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        maxLength={30}
      />
      {availability.message ? (
        <Text testID="username-status" accessibilityLiveRegion="polite" className={`-mt-2 mb-4 text-sm ${statusClass}`}>
          {availability.message}
        </Text>
      ) : null}
    </AccountSection>
  );
};
