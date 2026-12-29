import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { COLORS } from '../../constants/colors';

export type SettingsLink = {
  title: string;
  description: string;
  onPress: () => void;
};

/** A list of rows that each open a settings page (web SettingsPrivacy / Support / Privacy nav). */
export const SettingsLinkList = ({ links }: { links: SettingsLink[] }) => (
  <View className="overflow-hidden rounded-2xl border border-kin-stone-300/70">
    {links.map((link, index) => (
      <Pressable
        key={link.title}
        accessibilityRole="button"
        accessibilityLabel={`${link.title}: ${link.description}`}
        onPress={link.onPress}
        className={`flex-row items-center gap-4 px-4 py-4 active:bg-kin-beige ${
          index > 0 ? 'border-t border-kin-stone-300/70' : ''
        }`}
      >
        <View className="flex-1">
          <Text className="text-lg font-semibold text-kin-navy">{link.title}</Text>
          <Text className="mt-1 text-sm text-kin-navy/80">{link.description}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={COLORS.navy} />
      </Pressable>
    ))}
  </View>
);
