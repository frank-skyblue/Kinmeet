import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { COLORS } from '../../constants/colors';

type SettingsLayoutProps = {
  title: string;
  description?: string;
  /** Where the back button goes, e.g. "Settings & Privacy"; also its accessibility label. */
  backLabel: string;
  onBack: () => void;
  children?: ReactNode;
};

/** Page frame for the settings screens: back link, title and description, then a scrolling card. */
export const SettingsLayout = ({ title, description, backLabel, onBack, children }: SettingsLayoutProps) => {
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView className="flex-1 bg-kin-beige" behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="px-4"
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32 }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Back to ${backLabel}`}
          onPress={onBack}
          hitSlop={8}
          className="mb-3 flex-row items-center gap-1 self-start py-2 active:opacity-60"
        >
          <Ionicons name="chevron-back" size={18} color={COLORS.teal} />
          <Text className="text-sm text-kin-teal">{backLabel}</Text>
        </Pressable>

        <Text accessibilityRole="header" className="text-3xl font-bold text-kin-navy">
          {title}
        </Text>
        {description ? <Text className="mb-6 mt-2 text-base text-kin-navy">{description}</Text> : null}

        <View className="rounded-3xl bg-white px-5 py-5">{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};
