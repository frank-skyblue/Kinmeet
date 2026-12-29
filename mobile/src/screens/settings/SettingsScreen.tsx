import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SettingsLayout } from '../../components/settings/SettingsLayout';
import { SettingsLinkList } from '../../components/settings/SettingsLinkList';
import type { SettingsStackParamList } from '../../navigation/types';

type SettingsScreenProps = NativeStackScreenProps<SettingsStackParamList, 'SettingsHome'>;

/** Port of the web SettingsPrivacy page. */
export const SettingsScreen = ({ navigation }: SettingsScreenProps) => (
  <SettingsLayout
    title="Settings & Privacy"
    description="Manage your account preferences and privacy options."
    backLabel="Profile"
    onBack={() => navigation.getParent()?.goBack()}
  >
    <SettingsLinkList
      links={[
        {
          title: 'Account',
          description: 'Manage, deactivate, or delete your account',
          onPress: () => navigation.navigate('Account'),
        },
        {
          title: 'Community & Safety',
          description: 'Community guidelines and safety information',
          onPress: () => navigation.navigate('CommunitySafety'),
        },
        {
          title: 'Support',
          description: 'Get help and share feedback',
          onPress: () => navigation.navigate('Support'),
        },
        {
          title: 'Privacy',
          description: 'Manage your privacy setting',
          onPress: () => navigation.navigate('Privacy'),
        },
      ]}
    />
  </SettingsLayout>
);
