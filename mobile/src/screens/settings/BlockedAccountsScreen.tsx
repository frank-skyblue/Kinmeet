import { useEffect, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { SettingsLayout } from '../../components/settings/SettingsLayout';
import { COLORS } from '../../constants/colors';
import type { SettingsStackParamList } from '../../navigation/types';
import { blockAPI } from '../../services/api';
import type { BlockedAccount, BlockedAccountUser } from '../../types';
import { getErrorMessage } from '../../utils/error';

type BlockedAccountsScreenProps = NativeStackScreenProps<SettingsStackParamList, 'BlockedAccounts'>;

const formatBlockedDate = (iso?: string): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
};

const formatLocation = (user: BlockedAccountUser): string =>
  [user.currentProvince, user.currentCountry].filter(Boolean).join(', ');

/** Port of the web BlockedAccounts page. */
export const BlockedAccountsScreen = ({ navigation }: BlockedAccountsScreenProps) => {
  const [blockedAccounts, setBlockedAccounts] = useState<BlockedAccount[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [unblockingUserId, setUnblockingUserId] = useState<string | null>(null);

  const loadBlockedAccounts = async () => {
    setIsLoading(true);
    setError('');
    try {
      const response = await blockAPI.getBlockedUsers();
      if (response.success) setBlockedAccounts(response.blockedUsers ?? []);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Unable to load blocked accounts'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadBlockedAccounts();
  }, []);

  const handleUnblock = async (userId: string, firstName: string) => {
    if (unblockingUserId) return;
    setUnblockingUserId(userId);
    setError('');
    setSuccessMessage('');
    try {
      await blockAPI.unblockUser(userId);
      setBlockedAccounts((prev) => prev.filter((row) => row.blocked?._id !== userId));
      setSuccessMessage(`${firstName} has been unblocked.`);
    } catch (err: unknown) {
      setError(getErrorMessage(err, `Unable to unblock ${firstName}`));
    } finally {
      setUnblockingUserId(null);
    }
  };

  // A row whose blocked account has since been deleted has nobody to show or unblock.
  const visibleAccounts = blockedAccounts.filter(
    (row): row is BlockedAccount & { blocked: BlockedAccountUser } => row.blocked !== null,
  );

  return (
    <SettingsLayout
      title="Blocked Accounts"
      description="Blocked people can’t message you or see you in Discover. Unblocking someone does not restore a previous connection — you’ll both need to send a new Meet request."
      backLabel="Privacy"
      onBack={() => navigation.goBack()}
    >
      {!isLoading && visibleAccounts.length > 0 ? (
        <Text className="mb-3 text-xs text-kin-navy/60">
          {visibleAccounts.length} {visibleAccounts.length === 1 ? 'account' : 'accounts'}
        </Text>
      ) : null}

      {successMessage ? (
        <Text accessibilityLiveRegion="polite" className="mb-4 text-sm text-green-700">
          {successMessage}
        </Text>
      ) : null}

      {error ? (
        <Text accessibilityRole="alert" className="mb-4 text-sm text-kin-coral-700">
          {error}
        </Text>
      ) : null}

      {isLoading ? (
        <View className="items-center py-12">
          <ActivityIndicator color={COLORS.coral} accessibilityLabel="Loading blocked accounts" />
          <Text className="mt-3 text-sm text-kin-navy">Loading blocked accounts…</Text>
        </View>
      ) : visibleAccounts.length === 0 ? (
        error ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Try again"
            onPress={() => void loadBlockedAccounts()}
            className="self-start rounded-xl border border-kin-stone-300 px-4 py-2 active:opacity-70"
          >
            <Text className="font-semibold text-kin-navy">Try again</Text>
          </Pressable>
        ) : (
          <View className="items-center rounded-2xl border border-kin-stone-300/70 bg-kin-beige/60 px-5 py-8">
            <Text className="text-center text-kin-navy">You haven’t blocked anyone.</Text>
            <Text className="mt-1 text-center text-sm text-kin-navy/60">
              You can block someone from their profile or from the menu beside them in My Kins.
            </Text>
          </View>
        )
      ) : (
        <View accessibilityLabel="Blocked accounts">
          {visibleAccounts.map((row, index) => {
            const blockedUser = row.blocked;
            const location = formatLocation(blockedUser);
            const blockedOn = formatBlockedDate(row.createdAt);
            const isUnblocking = unblockingUserId === blockedUser._id;

            return (
              <View
                key={row._id}
                className={`flex-row items-center gap-4 py-4 ${index > 0 ? 'border-t border-kin-stone-300/70' : ''}`}
              >
                <View
                  aria-hidden
                  className="h-12 w-12 items-center justify-center rounded-full bg-kin-teal"
                >
                  <Text className="text-lg font-bold text-white">{blockedUser.firstName.charAt(0)}</Text>
                </View>
                <View className="min-w-0 flex-1">
                  <Text numberOfLines={1} className="text-sm font-semibold text-kin-navy">
                    {blockedUser.firstName}
                  </Text>
                  {location ? (
                    <Text numberOfLines={1} className="text-sm text-kin-stone-500">
                      {location}
                    </Text>
                  ) : null}
                  {blockedOn ? <Text className="mt-0.5 text-xs text-kin-navy/60">Blocked on {blockedOn}</Text> : null}
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Unblock ${blockedUser.firstName}`}
                  accessibilityState={{ disabled: unblockingUserId !== null, busy: isUnblocking }}
                  disabled={unblockingUserId !== null}
                  hitSlop={8}
                  onPress={() => void handleUnblock(blockedUser._id, blockedUser.firstName)}
                  className={`rounded-xl border border-kin-stone-300 px-3 py-2 active:opacity-70 ${
                    unblockingUserId !== null ? 'opacity-50' : ''
                  }`}
                >
                  <Text className="text-sm font-semibold text-kin-teal">
                    {isUnblocking ? 'Unblocking…' : 'Unblock'}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}
    </SettingsLayout>
  );
};
