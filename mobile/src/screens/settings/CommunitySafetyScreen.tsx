import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Text, View } from 'react-native';
import { SettingsLayout } from '../../components/settings/SettingsLayout';
import type { SettingsStackParamList } from '../../navigation/types';

type CommunitySafetyScreenProps = NativeStackScreenProps<SettingsStackParamList, 'CommunitySafety'>;

/** Same list as the web CommunitySafety page. */
export const COMMUNITY_GUIDELINES = [
  'Treat all members with respect and kindness',
  'Celebrate cultural diversity and inclusivity',
  'Be mindful of cultural sensitivities',
  'Report inappropriate behavior or content',
  'Last names are only visible to accepted kins',
  'City-level details are not shared for privacy',
];

export const CommunitySafetyScreen = ({ navigation }: CommunitySafetyScreenProps) => (
  <SettingsLayout
    title="Community & Safety"
    description="Learn how KinMeet keeps our community respectful, safe, and inclusive."
    backLabel="Settings & Privacy"
    onBack={() => navigation.goBack()}
  >
    <Text accessibilityRole="header" className="mb-3 text-sm font-semibold text-kin-navy">
      Community Guidelines
    </Text>
    <View accessibilityLabel="Community guidelines list" className="gap-3">
      {COMMUNITY_GUIDELINES.map((guideline) => (
        <View key={guideline} className="flex-row items-start gap-2">
          <Text aria-hidden className="text-kin-stone-500">
            •
          </Text>
          <Text className="flex-1 text-base text-kin-navy">{guideline}</Text>
        </View>
      ))}
    </View>
  </SettingsLayout>
);
