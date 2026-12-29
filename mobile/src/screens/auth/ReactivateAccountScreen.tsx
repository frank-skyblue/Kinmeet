import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { Button } from '../../components/common/Button';
import { PasswordField } from '../../components/common/PasswordField';
import { useAuth } from '../../contexts/useAuth';
import { getErrorMessage } from '../../utils/error';

/**
 * Port of the web ReactivateAccount page. Shown by the root navigator in two cases:
 * - Signed in to a deactivated account (after login): reactivate with the current session.
 * - This device's session ended because the account was deactivated, possibly on another
 *   device. That token is revoked, so the password is needed to sign in again first.
 */
export const ReactivateAccountScreen = () => {
  const { user, deactivatedEmail, login, reactivateAccount, logout, dismissDeactivated } = useAuth();
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState<'reactivate' | 'stay' | null>(null);
  const [error, setError] = useState('');

  const needsPassword = !user && deactivatedEmail !== null;

  const handleReactivate = async () => {
    if (pending) return;
    setPending('reactivate');
    setError('');
    try {
      if (needsPassword) {
        const signedInUser = await login(deactivatedEmail, password);
        // Reactivated elsewhere in the meantime: signing in was enough, and the navigator
        // has already moved on to the app.
        if (signedInUser.accountStatus !== 'deactivated') return;
      }
      await reactivateAccount();
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Failed to reactivate account. Please try again.'));
      setPending(null);
    }
  };

  const handleStayDeactivated = async () => {
    if (pending) return;
    setPending('stay');
    if (needsPassword) {
      dismissDeactivated();
    } else {
      await logout();
    }
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-kin-beige" behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="flex-grow justify-center px-4 py-8">
        <View className="rounded-3xl bg-white px-6 py-8">
          <Text accessibilityRole="header" className="text-center text-3xl font-bold text-kin-navy">
            {user ? `Welcome back, ${user.firstName}` : 'Welcome back'}
          </Text>
          <Text className="mb-6 mt-3 text-center text-base text-kin-navy">
            Your account is currently deactivated. Would you like to reactivate it?
          </Text>

          {error ? (
            <Text
              accessibilityRole="alert"
              className="mb-6 rounded-2xl border border-kin-coral-200 bg-kin-coral-50 px-4 py-3 text-kin-coral-700"
            >
              {error}
            </Text>
          ) : null}

          {needsPassword ? (
            <>
              <Text className="mb-3 text-sm text-kin-navy">
                For your security, enter the password for{' '}
                <Text className="font-bold">{deactivatedEmail}</Text> to continue.
              </Text>
              <PasswordField label="Password" value={password} onChangeText={setPassword} />
            </>
          ) : null}

          <Button
            label="Reactivate Account"
            onPress={() => void handleReactivate()}
            isLoading={pending === 'reactivate'}
            disabled={pending !== null || (needsPassword && !password)}
            className="mt-2"
          />
          <Button
            label="Stay Deactivated"
            variant="secondary"
            onPress={() => void handleStayDeactivated()}
            disabled={pending !== null}
            className="mt-3"
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};
