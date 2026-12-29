import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SettingsLayout } from '../../components/settings/SettingsLayout';
import { SettingsLinkList } from '../../components/settings/SettingsLinkList';
import type { SettingsStackParamList } from '../../navigation/types';

type PrivacyScreenProps = NativeStackScreenProps<SettingsStackParamList, 'Privacy'>;

export const PrivacyScreen = ({ navigation }: PrivacyScreenProps) => (
  <SettingsLayout
    title="Privacy"
    description="Control your privacy setting on KinMeet."
    backLabel="Settings & Privacy"
    onBack={() => navigation.goBack()}
  >
    <SettingsLinkList
      links={[
        {
          title: 'Blocked Accounts',
          description: 'View and unblock the people you’ve blocked',
          onPress: () => navigation.navigate('BlockedAccounts'),
        },
      ]}
    />
  </SettingsLayout>
);
