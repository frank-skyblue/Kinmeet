import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SettingsLayout } from '../../components/settings/SettingsLayout';
import { SettingsLinkList } from '../../components/settings/SettingsLinkList';
import type { SettingsStackParamList } from '../../navigation/types';

type SupportScreenProps = NativeStackScreenProps<SettingsStackParamList, 'Support'>;

export const SupportScreen = ({ navigation }: SupportScreenProps) => (
  <SettingsLayout
    title="Support"
    description="Get help and share feedback with KinMeet."
    backLabel="Settings & Privacy"
    onBack={() => navigation.goBack()}
  >
    <SettingsLinkList
      links={[
        {
          title: 'Contact Support',
          description: 'Get help with your account or a technical issue',
          onPress: () => navigation.navigate('ContactSupport'),
        },
        {
          title: 'Give Feedback',
          description: 'Share feedback about your KinMeet experience',
          onPress: () => navigation.navigate('Feedback'),
        },
      ]}
    />
  </SettingsLayout>
);
