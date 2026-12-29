import { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Text, View } from 'react-native';
import { Button } from '../../components/common/Button';
import { AccountEmailSection } from '../../components/settings/AccountEmailSection';
import { AccountPasswordSection } from '../../components/settings/AccountPasswordSection';
import { AccountUsernameSection } from '../../components/settings/AccountUsernameSection';
import { DeactivateAccountSheet } from '../../components/settings/DeactivateAccountSheet';
import { DeleteAccountSheet } from '../../components/settings/DeleteAccountSheet';
import { SettingsLayout } from '../../components/settings/SettingsLayout';
import type { SettingsStackParamList } from '../../navigation/types';

type AccountSettingsScreenProps = NativeStackScreenProps<SettingsStackParamList, 'Account'>;

/** Port of the web AccountSettings page. */
export const AccountSettingsScreen = ({ navigation }: AccountSettingsScreenProps) => {
  const [showDeactivate, setShowDeactivate] = useState(false);
  const [showDelete, setShowDelete] = useState(false);

  return (
    <SettingsLayout
      title="Account"
      description="Manage your account settings, take a break, or permanently remove your KinMeet profile."
      backLabel="Settings & Privacy"
      onBack={() => navigation.goBack()}
    >
      <View className="-mt-5">
        <AccountEmailSection />
        <View className="border-t border-kin-stone-300/70" />
        <AccountUsernameSection />
        <View className="border-t border-kin-stone-300/70" />
        <AccountPasswordSection />
      </View>

      <View className="mt-2 border-t border-kin-stone-300/70 pt-5">
        <Text accessibilityRole="header" className="mb-2 text-sm font-semibold text-kin-navy">
          Deactivate Account
        </Text>
        <Text className="mb-4 text-base text-kin-navy">
          Temporarily hide your profile and pause notifications. Your kins, messages, and profile are
          saved, and you can reactivate by signing in.
        </Text>
        <Button label="Deactivate Account" variant="secondary" onPress={() => setShowDeactivate(true)} />
      </View>

      <View className="mt-6">
        <Text accessibilityRole="header" className="mb-2 text-sm font-semibold text-kin-navy">
          Delete Account
        </Text>
        <Text className="mb-4 text-base text-kin-navy">
          Permanently delete your account, kins, and messages. This action cannot be undone.
        </Text>
        <Button label="Delete Account" variant="danger" onPress={() => setShowDelete(true)} />
      </View>

      <DeactivateAccountSheet isOpen={showDeactivate} onClose={() => setShowDeactivate(false)} />
      <DeleteAccountSheet isOpen={showDelete} onClose={() => setShowDelete(false)} />
    </SettingsLayout>
  );
};
